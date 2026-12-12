import asyncio
import json
import os
from typing import Any, Awaitable, Callable, Dict, List, Optional

import edge_tts
from mutagen.mp3 import MP3

VIETNAMESE_VOICES = [
    {"id": "vi-VN-NamMinhNeural", "label": "Nam Minh (Nam, rõ ràng, công nghệ/tin tức)"},
    {"id": "vi-VN-HoaiMyNeural", "label": "Hoài My (Nữ, truyền cảm, kể chuyện/bán hàng)"},
]


def _measure_mp3_duration(file_path: str, fallback_sec: float = 4.0) -> float:
    try:
        audio = MP3(file_path)
        dur = float(getattr(audio.info, "length", 0.0) or 0.0)
        if dur > 0.2:
            return round(dur + 0.35, 2)
    except Exception:
        pass
    return max(1.5, float(fallback_sec))


async def generate_voiceovers_batch(
    scenes: List[Dict[str, Any]],
    output_dir: str,
    voice: str = "vi-VN-NamMinhNeural",
    rate: str = "+0%",
    on_status: Optional[Callable[[str], Awaitable[None]]] = None,
) -> Dict[str, Any]:
    """Synthesize Vietnamese Edge-TTS MP3 per scene with retry/backoff and Mutagen duration sync."""
    os.makedirs(output_dir, exist_ok=True)
    voice_name = (voice or "vi-VN-NamMinhNeural").strip()
    rate_str = (rate or "+0%").strip()

    updated_scenes: List[Dict[str, Any]] = []
    voice_files: List[str] = []
    warnings: List[str] = []
    total_duration = 0.0

    for idx_s, scene in enumerate(scenes):
        scene_num = int(scene.get("scene_number", len(updated_scenes) + 1))
        text = str(scene.get("voiceover_vi", "")).strip()
        fallback_dur = max(1.5, float(scene.get("duration_sec", 5.0)))
        filename = f"scene_{scene_num}_voice.mp3"
        dest_path = os.path.join(output_dir, filename)

        if not text:
            updated_scene = dict(scene)
            updated_scene["duration_sec"] = fallback_dur
            updated_scenes.append(updated_scene)
            total_duration += fallback_dur
            continue

        if idx_s > 0:
            await asyncio.sleep(0.75)

        if on_status:
            await on_status(f"[Voice AI] Đang thu âm cảnh #{scene_num} ({voice_name})...")

        real_dur = fallback_dur
        generated_ok = False
        last_err: Optional[Exception] = None

        for attempt in range(3):
            try:
                comm = edge_tts.Communicate(text=text, voice=voice_name, rate=rate_str)
                await asyncio.wait_for(comm.save(dest_path), timeout=20.0)
                if os.path.isfile(dest_path) and os.path.getsize(dest_path) > 256:
                    real_dur = _measure_mp3_duration(dest_path, fallback_dur)
                    voice_files.append(filename)
                    generated_ok = True
                    break
            except Exception as e:
                last_err = e
                if os.path.isfile(dest_path) and os.path.getsize(dest_path) <= 256:
                    try:
                        os.remove(dest_path)
                    except OSError:
                        pass
                if attempt < 2:
                    await asyncio.sleep(1.5 * (attempt + 1))

        if not generated_ok:
            if os.path.isfile(dest_path) and os.path.getsize(dest_path) <= 256:
                try:
                    os.remove(dest_path)
                except OSError:
                    pass
            warnings.append(f"Cảnh #{scene_num}: Edge-TTS lỗi ({last_err}), giữ thời lượng ước tính {fallback_dur}s.")

        updated_scene = dict(scene)
        updated_scene["duration_sec"] = real_dur
        if generated_ok:
            updated_scene["voice_file"] = filename
        updated_scenes.append(updated_scene)
        total_duration += real_dur

    manifest = {
        "voice": voice_name,
        "rate": rate_str,
        "generated_files": voice_files,
        "total_duration_sec": round(total_duration, 2),
        "warnings": warnings,
        "scenes": [
            {
                "scene_number": s.get("scene_number"),
                "voice_file": s.get("voice_file"),
                "duration_sec": s.get("duration_sec"),
            }
            for s in updated_scenes
        ],
    }
    manifest_json = json.dumps(manifest, ensure_ascii=False, indent=2)
    with open(os.path.join(output_dir, "voice_manifest.json"), "w", encoding="utf-8") as f:
        f.write(manifest_json)

    synced_storyboard_json = json.dumps({"scenes": updated_scenes}, ensure_ascii=False, indent=2)
    with open(os.path.join(output_dir, "storyboard.json"), "w", encoding="utf-8") as f:
        f.write(synced_storyboard_json)

    return {
        "scenes": updated_scenes,
        "voice_files": voice_files,
        "warnings": warnings,
        "total_duration_sec": round(total_duration, 2),
        "voice_manifest_json": manifest_json,
        "storyboard_json": synced_storyboard_json,
    }
