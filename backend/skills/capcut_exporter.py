from datetime import datetime, timezone
import json
import os
from typing import Any, Dict, List


def format_srt_timestamp(total_ms: int) -> str:
    """Convert milliseconds into standard SRT timestamp format (HH:MM:SS,mmm)."""
    clamped = max(0, int(total_ms))
    hours, rem = divmod(clamped, 3_600_000)
    minutes, rem = divmod(rem, 60_000)
    seconds, millis = divmod(rem, 1000)
    return f"{hours:02d}:{minutes:02d}:{seconds:02d},{millis:03d}"


def parse_storyboard_scenes(raw_storyboard: str) -> List[Dict[str, Any]]:
    """Parse storyboard JSON supporting both {'scenes': [...]} and [...] payloads."""
    cleaned = (raw_storyboard or "").strip()
    if cleaned.startswith("```"):
        cleaned = cleaned.replace("```json", "").replace("```", "").strip()
    if not cleaned:
        return []

    data = json.loads(cleaned)
    if isinstance(data, dict):
        scenes = data.get("scenes", [])
    elif isinstance(data, list):
        scenes = data
    else:
        scenes = []

    normalized: List[Dict[str, Any]] = []
    for idx, item in enumerate(scenes, start=1):
        if not isinstance(item, dict):
            continue
        try:
            duration = float(item.get("duration_sec", 5))
        except (TypeError, ValueError):
            duration = 5.0
        duration = max(0.5, duration)
        normalized.append({
            "scene_number": int(item.get("scene_number", idx)),
            "duration_sec": duration,
            "visual_prompt": str(item.get("visual_prompt", "")).strip(),
            "voiceover_vi": str(item.get("voiceover_vi", "")).strip(),
        })
    return normalized


def _resolve_scene_image(artifacts_dir: str, scene_number: int) -> str | None:
    clean_name = f"scene_{scene_number}_clean.png"
    if os.path.isfile(os.path.join(artifacts_dir, clean_name)):
        return clean_name
    raw_name = f"scene_{scene_number}_raw.png"
    if os.path.isfile(os.path.join(artifacts_dir, raw_name)):
        return raw_name
    return None


def export_capcut_package(raw_storyboard: str, artifacts_dir: str) -> tuple[str, str]:
    """Generate subtitles.srt and capcut_package_manifest.json referencing clean scene images."""
    os.makedirs(artifacts_dir, exist_ok=True)
    scenes = parse_storyboard_scenes(raw_storyboard)

    srt_blocks: List[str] = []
    timeline_tracks: List[Dict[str, Any]] = []
    cursor_ms = 0

    for idx, scene in enumerate(scenes, start=1):
        duration_ms = int(round(scene["duration_sec"] * 1000))
        start_ms = cursor_ms
        end_ms = cursor_ms + duration_ms
        cursor_ms = end_ms

        start_tc = format_srt_timestamp(start_ms)
        end_tc = format_srt_timestamp(end_ms)
        voiceover = scene["voiceover_vi"] or f"Scene {scene['scene_number']}"
        image_file = _resolve_scene_image(artifacts_dir, scene["scene_number"])

        srt_blocks.append(f"{idx}\n{start_tc} --> {end_tc}\n{voiceover}")
        track: Dict[str, Any] = {
            "scene_number": scene["scene_number"],
            "start_sec": round(start_ms / 1000.0, 3),
            "end_sec": round(end_ms / 1000.0, 3),
            "duration_sec": scene["duration_sec"],
            "start_srt": start_tc,
            "end_srt": end_tc,
            "visual_prompt": scene["visual_prompt"],
            "voiceover_vi": voiceover,
            "image_file": image_file,
        }
        if image_file:
            track["image_path"] = os.path.abspath(os.path.join(artifacts_dir, image_file))
        timeline_tracks.append(track)

    srt_content = "\n\n".join(srt_blocks) + ("\n" if srt_blocks else "")
    manifest = {
        "package_name": "ai_virtual_office_capcut_bundle",
        "version": "1.1",
        "created_at": datetime.now(timezone.utc).isoformat(),
        "total_duration_sec": round(cursor_ms / 1000.0, 3),
        "scene_count": len(timeline_tracks),
        "subtitles_file": "subtitles.srt",
        "storyboard_file": "storyboard.json",
        "visual_assets": [t["image_file"] for t in timeline_tracks if t.get("image_file")],
        "assets_directory": os.path.abspath(artifacts_dir),
        "timeline_tracks": timeline_tracks,
        "capcut_import_steps": [
            "Open CapCut PC and create a new 9:16 or 16:9 project.",
            "Drag the watermark-free scene_*_clean.png images onto the main track matching each track duration.",
            "Drag subtitles.srt directly onto the timeline or import via Text -> Local Captions.",
        ],
    }
    manifest_json = json.dumps(manifest, ensure_ascii=False, indent=2)

    with open(os.path.join(artifacts_dir, "subtitles.srt"), "w", encoding="utf-8") as f:
        f.write(srt_content)
    with open(os.path.join(artifacts_dir, "capcut_package_manifest.json"), "w", encoding="utf-8") as f:
        f.write(manifest_json)

    return srt_content, manifest_json
