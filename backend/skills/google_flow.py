import asyncio
import base64
import json
import os
from typing import Awaitable, Callable, Dict, List, Optional

from skills.browser_image_gen import (
    launch_office_browser_context,
    make_threadsafe_callback,
    run_playwright_coro,
)

GOOGLE_FLOW_URL = os.getenv("GOOGLE_FLOW_URL", "https://flow.google.com/").strip()


def _load_mission_flow_url(output_dir: str) -> Optional[str]:
    """Return the saved Google Flow project URL for this mission, if any."""
    meta_path = os.path.join(output_dir, "flow_project.json")
    if not os.path.isfile(meta_path):
        return None
    try:
        with open(meta_path, "r", encoding="utf-8") as f:
            data = json.load(f)
        url = str(data.get("project_url", "")).strip()
        if url.startswith("http") and "/project/" in url:
            return url
    except Exception:
        pass
    return None


def _save_mission_flow_url(output_dir: str, url: str) -> None:
    """Persist the Google Flow project URL so all scenes in this mission reuse the same project."""
    if not url or "/project/" not in url:
        return
    meta_path = os.path.join(output_dir, "flow_project.json")
    try:
        with open(meta_path, "w", encoding="utf-8") as f:
            json.dump({"project_url": url}, f, ensure_ascii=False, indent=2)
    except Exception:
        pass


async def _download_media_from_page(page, context, src: str, dest_path: str) -> bool:
    """Download https://, data:, or blob: media from authenticated Playwright page."""
    try:
        if src.startswith("data:"):
            b64_part = src.split(",", 1)[1]
            with open(dest_path, "wb") as f:
                f.write(base64.b64decode(b64_part))
            return os.path.isfile(dest_path) and os.path.getsize(dest_path) > 512

        if src.startswith("blob:"):
            byte_list = await page.evaluate(
                """async (blobUrl) => {
                    const res = await fetch(blobUrl);
                    const buf = await res.arrayBuffer();
                    return Array.from(new Uint8Array(buf));
                }""",
                src,
            )
            if byte_list and len(byte_list) > 512:
                with open(dest_path, "wb") as f:
                    f.write(bytes(byte_list))
                return True
            return False

        if src.startswith("http://") or src.startswith("https://"):
            resp = await context.request.get(src)
            if resp.ok:
                data = await resp.body()
                if data and len(data) > 512:
                    with open(dest_path, "wb") as f:
                        f.write(data)
                    return True
    except Exception as e:
        print(f"[Google Flow] Download failed for {src[:60]}: {e}")
    return False


async def _collect_seen_media(page) -> set[str]:
    """Snapshot all existing image and video URLs on the Flow canvas."""
    urls = await page.evaluate(
        """() => {
            const seen = new Set();
            document.querySelectorAll('img').forEach(img => {
                if (img.src) seen.add(img.src);
            });
            document.querySelectorAll('video').forEach(v => {
                if (v.src) seen.add(v.src);
                if (v.currentSrc) seen.add(v.currentSrc);
                v.querySelectorAll('source').forEach(s => { if (s.src) seen.add(s.src); });
            });
            return Array.from(seen);
        }"""
    )
    return set(urls or [])


async def _find_new_video_src(page, seen_srcs: set[str]) -> Optional[str]:
    return await page.evaluate(
        """(seenList) => {
            const seen = new Set(seenList);
            const videos = Array.from(document.querySelectorAll('video'));
            for (let i = videos.length - 1; i >= 0; i--) {
                const v = videos[i];
                const candidates = [v.currentSrc, v.src];
                v.querySelectorAll('source').forEach(s => candidates.push(s.src));
                for (const c of candidates) {
                    if (c && !seen.has(c)) {
                        const rect = v.getBoundingClientRect();
                        if (rect.width >= 120 && rect.height >= 120) return c;
                    }
                }
            }
            return null;
        }""",
        list(seen_srcs),
    )


async def _find_new_large_image_src(page, seen_srcs: set[str]) -> Optional[str]:
    return await page.evaluate(
        """(seenList) => {
            const seen = new Set(seenList);
            const imgs = Array.from(document.querySelectorAll('img'));
            for (let i = imgs.length - 1; i >= 0; i--) {
                const img = imgs[i];
                const src = img.currentSrc || img.src;
                if (!src || seen.has(src)) continue;
                const nw = img.naturalWidth || 0;
                const nh = img.naturalHeight || 0;
                const rect = img.getBoundingClientRect();
                if ((nw >= 240 && nh >= 240) || (rect.width >= 220 && rect.height >= 220)) {
                    if (src.startsWith('http') || src.startsWith('data:image') || src.startsWith('blob:')) {
                        return src;
                    }
                }
            }
            return null;
        }""",
        list(seen_srcs),
    )


async def _find_flow_prompt_box(page):
    selectors = [
        'textarea[placeholder*="tạo gì"]',
        'textarea[placeholder*="create"]',
        'textarea[placeholder*="Create"]',
        'div[contenteditable="true"][aria-label*="tạo"]',
        'div[contenteditable="true"]',
        'textarea',
    ]
    for sel in selectors:
        loc = page.locator(sel).last
        try:
            if await loc.is_visible(timeout=1500):
                return loc
        except Exception:
            continue
    return None


async def generate_scenes_with_google_flow(
    scenes: List[Dict],
    output_dir: str,
    aspect_ratio: str = "9:16",
    on_screenshot: Optional[Callable[[str], Awaitable[None]]] = None,
    on_status: Optional[Callable[[str], Awaitable[None]]] = None,
) -> Dict[str, List[str]]:
    """Use Playwright persistent session on flow.google.com to generate videos (.mp4) or images (.png)."""
    os.makedirs(output_dir, exist_ok=True)
    generated_videos: List[str] = []
    generated_images: List[str] = []
    missing_scenes: List[Dict] = list(scenes)

    try:
        from playwright.async_api import async_playwright

        async def _flow_run(main_loop: asyncio.AbstractEventLoop) -> None:
            safe_shot = make_threadsafe_callback(on_screenshot, main_loop)
            safe_status = make_threadsafe_callback(on_status, main_loop)

            async with async_playwright() as p:
                context = await launch_office_browser_context(p, viewport={"width": 1366, "height": 840})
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
                    saved_project_url = _load_mission_flow_url(output_dir)
                    target_url = saved_project_url or GOOGLE_FLOW_URL
                    if safe_status:
                        await safe_status(
                            "[Google Flow] Đang mở lại dự án Flow của nhiệm vụ..."
                            if saved_project_url
                            else "[Google Flow] Đang mở flow.google.com..."
                        )
                    await page.goto(target_url, wait_until="domcontentloaded", timeout=30000)
                    await asyncio.sleep(3.0)

                    prompt_box = await _find_flow_prompt_box(page) if "/project/" in page.url else None
                    if saved_project_url and not prompt_box:
                        await page.goto(GOOGLE_FLOW_URL, wait_until="domcontentloaded", timeout=30000)
                        await asyncio.sleep(3.0)

                    if "/project/" not in page.url:
                        for btn_text in ("Dự án mới", "New project", "Create"):
                            try:
                                btn = page.get_by_role("button", name=btn_text).first
                                if await btn.is_visible(timeout=2000):
                                    await btn.click()
                                    await asyncio.sleep(3.0)
                                    break
                            except Exception:
                                pass

                    _save_mission_flow_url(output_dir, page.url)

                    prompt_box = await _find_flow_prompt_box(page)
                    if not prompt_box:
                        raise RuntimeError("Chưa thấy ô nhập prompt trên Google Flow (cần đăng nhập Google vào browser_profile).")

                    seen_srcs = await _collect_seen_media(page)

                    for idx_s, scene in enumerate(list(missing_scenes)):
                        scene_num = int(scene.get("scene_number", idx_s + 1))
                        visual_prompt = (scene.get("visual_prompt") or "").strip()
                        media_type = str(scene.get("media_type") or "image").strip().lower()
                        if not visual_prompt:
                            missing_scenes.remove(scene)
                            continue

                        if idx_s > 0:
                            await asyncio.sleep(2.5)

                        is_video = media_type == "video"
                        action_verb = "video" if is_video else "image"
                        ratio_hint = "vertical 9:16" if aspect_ratio == "9:16" else "widescreen 16:9"
                        full_prompt = f"Create a {ratio_hint} {action_verb}: {visual_prompt}"

                        if safe_status:
                            await safe_status(
                                f"[Google Flow] Đang tạo {'Video Veo' if is_video else 'Ảnh'} cho cảnh #{scene_num}..."
                            )

                        prompt_box = await _find_flow_prompt_box(page)
                        if not prompt_box:
                            break
                        await prompt_box.click()
                        await prompt_box.fill(full_prompt)
                        await page.keyboard.press("Enter")

                        wait_seconds = 140 if is_video else 55
                        saved = False

                        for _ in range(wait_seconds):
                            await asyncio.sleep(1.0)
                            if is_video:
                                vid_src = await _find_new_video_src(page, seen_srcs)
                                if vid_src:
                                    dest = os.path.join(output_dir, f"scene_{scene_num}.mp4")
                                    if await _download_media_from_page(page, context, vid_src, dest):
                                        seen_srcs.add(vid_src)
                                        generated_videos.append(f"scene_{scene_num}.mp4")
                                        saved = True
                                        break
                            else:
                                img_src = await _find_new_large_image_src(page, seen_srcs)
                                if img_src:
                                    dest = os.path.join(output_dir, f"scene_{scene_num}_raw.png")
                                    if await _download_media_from_page(page, context, img_src, dest):
                                        seen_srcs.add(img_src)
                                        generated_images.append(f"scene_{scene_num}_raw.png")
                                        saved = True
                                        break

                        if saved:
                            missing_scenes.remove(scene)
                        else:
                            msg = f"[Google Flow] Cảnh #{scene_num} ({media_type}) quá thời gian chờ {wait_seconds}s."
                            print(msg)
                            if safe_status:
                                await safe_status(msg)

                finally:
                    stop_event.set()
                    await shot_task
                    await context.close()

        await run_playwright_coro(_flow_run)
    except Exception as e:
        err_msg = f"[Google Flow] Lỗi phiên Playwright: {e!r}"
        print(err_msg)
        if on_status:
            try:
                await on_status(err_msg)
            except Exception:
                pass

    return {
        "videos": sorted(generated_videos),
        "images": sorted(generated_images),
        "remaining_scenes": missing_scenes,
    }
