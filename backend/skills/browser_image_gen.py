import asyncio
import base64
import json
import os
import sys
from typing import Awaitable, Callable, Dict, List, Optional
import urllib.parse
import urllib.request

BROWSER_PROFILE_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "browser_profile")
os.makedirs(BROWSER_PROFILE_DIR, exist_ok=True)


def _http_post_json(url: str, payload: dict, timeout: int = 20) -> dict:
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=data,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _http_get_bytes(url: str, timeout: int = 30) -> bytes:
    req = urllib.request.Request(
        url,
        headers={"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"},
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


def generate_image_tier2_fallback(visual_prompt: str, dest_path: str) -> bool:
    """Tier 2 lightweight fallback for ASUS VivoBook 15:
    1) Local Stable Diffusion WebUI (7860) / ComfyUI (8188)
    2) Free Pollinations.ai endpoint
    """
    # 1. Try local Stable Diffusion WebUI (low-VRAM config)
    try:
        res = _http_post_json(
            "http://127.0.0.1:7860/sdapi/v1/txt2img",
            {
                "prompt": visual_prompt,
                "negative_prompt": "blurry, low quality, watermark, text",
                "steps": 18,
                "width": 512,
                "height": 768,
                "cfg_scale": 7,
            },
            timeout=25,
        )
        images = res.get("images") or []
        if images:
            img_bytes = base64.b64decode(images[0].split(",")[-1])
            with open(dest_path, "wb") as f:
                f.write(img_bytes)
            return True
    except Exception:
        pass

    # 2. Check local ComfyUI availability (8188)
    try:
        _http_get_bytes("http://127.0.0.1:8188/system_stats", timeout=2)
    except Exception:
        pass

    # 3. Final fallback: Pollinations.ai free endpoint
    try:
        encoded = urllib.parse.quote(visual_prompt.strip()[:450])
        url = f"https://image.pollinations.ai/prompt/{encoded}?width=512&height=768&nologo=true"
        img_bytes = _http_get_bytes(url, timeout=35)
        if img_bytes and len(img_bytes) > 512:
            with open(dest_path, "wb") as f:
                f.write(img_bytes)
            return True
    except Exception as e:
        print(f"[Tier 2 Fallback] Pollinations failed: {e}")

    return False


def make_threadsafe_callback(cb: Optional[Callable], main_loop: asyncio.AbstractEventLoop):
    """Wrap an async callback so it executes safely on main_loop even from a Proactor worker thread."""
    if not cb:
        return None

    async def _wrapped(*args, **kwargs):
        curr_loop = asyncio.get_running_loop()
        if curr_loop is main_loop:
            return await cb(*args, **kwargs)
        fut = asyncio.run_coroutine_threadsafe(cb(*args, **kwargs), main_loop)
        return await asyncio.wrap_future(fut)

    return _wrapped


async def run_playwright_coro(coro_fn):
    """Run an async Playwright coroutine on a Windows ProactorEventLoop (safe under uvicorn --reload)."""
    main_loop = asyncio.get_running_loop()
    if sys.platform == "win32" and isinstance(main_loop, asyncio.SelectorEventLoop):
        def _runner():
            proactor_loop = asyncio.ProactorEventLoop()
            asyncio.set_event_loop(proactor_loop)
            try:
                return proactor_loop.run_until_complete(coro_fn(main_loop))
            finally:
                proactor_loop.close()

        return await asyncio.to_thread(_runner)
    return await coro_fn(main_loop)


async def launch_office_browser_context(playwright, viewport: Optional[Dict[str, int]] = None):
    """Launch persistent Chrome (preferred so Google Sign-In works) with Chromium fallback."""
    vp = viewport or {"width": 1366, "height": 840}
    launch_kwargs = {
        "user_data_dir": BROWSER_PROFILE_DIR,
        "headless": False,
        "viewport": vp,
        "ignore_default_args": ["--enable-automation"],
        "args": ["--disable-blink-features=AutomationControlled"],
    }
    try:
        return await playwright.chromium.launch_persistent_context(channel="chrome", **launch_kwargs)
    except Exception:
        return await playwright.chromium.launch_persistent_context(**launch_kwargs)


async def generate_scenes_with_browser(
    scenes: List[Dict],
    output_dir: str,
    on_screenshot: Optional[Callable[[str], Awaitable[None]]] = None,
    on_status: Optional[Callable[[str], Awaitable[None]]] = None,
) -> List[str]:
    """Tier 1: Playwright persistent profile on Gemini Web, with Tier 2 fallback."""
    os.makedirs(output_dir, exist_ok=True)
    generated_raw_files: List[str] = []
    remaining_scenes = list(scenes)

    try:
        from playwright.async_api import async_playwright

        async def _playwright_run(main_loop: asyncio.AbstractEventLoop) -> None:
            safe_shot = make_threadsafe_callback(on_screenshot, main_loop)
            safe_status = make_threadsafe_callback(on_status, main_loop)

            async with async_playwright() as p:
                context = await launch_office_browser_context(p, viewport={"width": 1280, "height": 800})
                page = context.pages[0] if context.pages else await context.new_page()
                stop_event = asyncio.Event()

                async def _screenshot_loop():
                    while not stop_event.is_set():
                        try:
                            raw_jpg = await page.screenshot(type="jpeg", quality=55)
                            if safe_shot:
                                await safe_shot(base64.b64encode(raw_jpg).decode("ascii"))
                        except Exception:
                            pass
                        try:
                            await asyncio.wait_for(stop_event.wait(), timeout=1.5)
                        except asyncio.TimeoutError:
                            pass

                shot_task = asyncio.create_task(_screenshot_loop())
                try:
                    await page.goto("https://gemini.google.com/app", wait_until="domcontentloaded", timeout=25000)
                    await asyncio.sleep(2.0)

                    # Verify prompt input exists (indicates logged-in session)
                    prompt_box = page.locator('div[contenteditable="true"], textarea').first
                    await prompt_box.wait_for(state="visible", timeout=10000)

                    seen_srcs = set()
                    existing_imgs = page.locator("img")
                    for e_idx in range(await existing_imgs.count()):
                        e_src = await existing_imgs.nth(e_idx).get_attribute("src")
                        if e_src:
                            seen_srcs.add(e_src)

                    for idx_s, scene in enumerate(list(remaining_scenes)):
                        scene_num = scene["scene_number"]
                        visual_prompt = (scene.get("visual_prompt") or "").strip()
                        if not visual_prompt:
                            remaining_scenes.remove(scene)
                            continue

                        try:
                            if idx_s > 0:
                                await asyncio.sleep(3.5)

                            if safe_status:
                                await safe_status(f"[Playwright] Drawing scene #{scene_num} on Gemini Web...")

                            prompt_box = page.locator('div[contenteditable="true"], textarea').first
                            await prompt_box.wait_for(state="visible", timeout=10000)
                            await prompt_box.click()
                            await prompt_box.fill(f"Generate an image: {visual_prompt}")
                            await page.keyboard.press("Enter")

                            # Wait up to 45s for a genuinely new generated image
                            saved = False
                            for _ in range(45):
                                await asyncio.sleep(1.0)
                                imgs = page.locator("img")
                                curr_count = await imgs.count()
                                for idx in range(curr_count - 1, -1, -1):
                                    img_loc = imgs.nth(idx)
                                    src = await img_loc.get_attribute("src")
                                    if not src or src in seen_srcs:
                                        continue
                                    box = await img_loc.bounding_box()
                                    if not box or box.get("width", 0) < 220 or box.get("height", 0) < 220:
                                        continue
                                    if (
                                        src.startswith("https://lh3.googleusercontent.com")
                                        or src.startswith("data:image")
                                    ):
                                        dest = os.path.join(output_dir, f"scene_{scene_num}_raw.png")
                                        if src.startswith("data:image"):
                                            b64_part = src.split(",", 1)[1]
                                            with open(dest, "wb") as f:
                                                f.write(base64.b64decode(b64_part))
                                            seen_srcs.add(src)
                                            saved = True
                                            break
                                        else:
                                            resp = await context.request.get(src)
                                            if resp.ok:
                                                with open(dest, "wb") as f:
                                                    f.write(await resp.body())
                                                seen_srcs.add(src)
                                                saved = True
                                                break
                                if saved:
                                    break

                            if saved:
                                generated_raw_files.append(f"scene_{scene_num}_raw.png")
                                remaining_scenes.remove(scene)
                        except Exception as scene_err:
                            print(f"[Tier 1 Playwright] Scene #{scene_num} failed ({scene_err}); continuing...")
                finally:
                    stop_event.set()
                    await shot_task
                    await context.close()

        await run_playwright_coro(_playwright_run)
    except Exception as e:
        print(f"[Tier 1 Playwright] Falling back to Tier 2 ({e!r})")

    # Tier 2 fallback for any scenes not generated via Playwright
    for idx_f, scene in enumerate(remaining_scenes):
        scene_num = scene["scene_number"]
        visual_prompt = (scene.get("visual_prompt") or "").strip()
        if not visual_prompt:
            continue
        try:
            if idx_f > 0:
                await asyncio.sleep(3.0)
            if on_status:
                await on_status(f"[Tier 2 Fallback] Generating scene #{scene_num} via local/Pollinations...")
            dest = os.path.join(output_dir, f"scene_{scene_num}_raw.png")
            ok = await asyncio.to_thread(generate_image_tier2_fallback, visual_prompt, dest)
            if ok:
                generated_raw_files.append(f"scene_{scene_num}_raw.png")
        except Exception as err:
            print(f"[Tier 2 Fallback] Scene #{scene_num} failed ({err}); continuing...")

    return sorted(generated_raw_files)
