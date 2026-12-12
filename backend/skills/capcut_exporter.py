from datetime import datetime, timezone
import json
import os
import uuid
import zipfile
from typing import Any, Dict, List, Optional


def format_srt_timestamp(total_ms: int) -> str:
    """Convert milliseconds into standard SRT timestamp format (HH:MM:SS,mmm)."""
    clamped = max(0, int(total_ms))
    hours, rem = divmod(clamped, 3_600_000)
    minutes, rem = divmod(rem, 60_000)
    seconds, millis = divmod(rem, 1000)
    return f"{hours:02d}:{minutes:02d}:{seconds:02d},{millis:03d}"


_VALID_CAMERA_MOTIONS = ("zoom_in", "punch_in", "zoom_out", "pan_left", "pan_right")


def _split_caption_phrases(text: str, start_ms: int, end_ms: int, max_chars: int = 34) -> List[tuple[int, int, str]]:
    """Split a scene voiceover into punchy short-form caption beats (<= max_chars per overlay)."""
    clean = " ".join((text or "").split()).strip()
    if not clean:
        return []

    words = clean.split(" ")
    chunks: List[str] = []
    buf: List[str] = []
    for w in words:
        candidate = " ".join([*buf, w])
        if buf and len(candidate) > max_chars:
            chunks.append(" ".join(buf))
            buf = [w]
        else:
            buf.append(w)
        if len(buf) >= 2 and w.endswith((".", "!", "?", ";", ",")):
            chunks.append(" ".join(buf))
            buf = []
    if buf:
        chunks.append(" ".join(buf))

    if len(chunks) <= 1 or end_ms <= start_ms:
        return [(start_ms, end_ms, clean)]

    total_chars = sum(max(1, len(c)) for c in chunks)
    total_ms = end_ms - start_ms
    cur = start_ms
    timed: List[tuple[int, int, str]] = []
    for idx, chunk in enumerate(chunks):
        if idx == len(chunks) - 1:
            c_end = end_ms
        else:
            share = int(round(total_ms * (max(1, len(chunk)) / total_chars)))
            c_end = min(end_ms, max(cur + 450, cur + share))
        if c_end > cur:
            timed.append((cur, c_end, chunk))
            cur = c_end
    return timed or [(start_ms, end_ms, clean)]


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
        raw_media_type = str(item.get("media_type", "")).strip().lower()
        media_type = raw_media_type if raw_media_type in ("video", "image") else "image"
        raw_motion = str(item.get("camera_motion", "")).strip().lower()
        default_motion = _VALID_CAMERA_MOTIONS[(idx - 1) % len(_VALID_CAMERA_MOTIONS)]
        camera_motion = raw_motion if raw_motion in _VALID_CAMERA_MOTIONS else default_motion
        entry: Dict[str, Any] = {
            "scene_number": int(item.get("scene_number", idx)),
            "duration_sec": duration,
            "media_type": media_type,
            "camera_motion": camera_motion,
            "visual_prompt": str(item.get("visual_prompt", "")).strip(),
            "voiceover_vi": str(item.get("voiceover_vi", "")).strip(),
        }
        if item.get("voice_file"):
            entry["voice_file"] = str(item["voice_file"]).strip()
        normalized.append(entry)
    return normalized


def _resolve_scene_video(artifacts_dir: str, scene_number: int) -> Optional[str]:
    video_name = f"scene_{scene_number}.mp4"
    if os.path.isfile(os.path.join(artifacts_dir, video_name)):
        return video_name
    return None


def _resolve_scene_image(artifacts_dir: str, scene_number: int) -> Optional[str]:
    clean_name = f"scene_{scene_number}_clean.png"
    if os.path.isfile(os.path.join(artifacts_dir, clean_name)):
        return clean_name
    raw_name = f"scene_{scene_number}_raw.png"
    if os.path.isfile(os.path.join(artifacts_dir, raw_name)):
        return raw_name
    return None


def _resolve_scene_voice(artifacts_dir: str, scene_number: int) -> Optional[str]:
    voice_name = f"scene_{scene_number}_voice.mp3"
    if os.path.isfile(os.path.join(artifacts_dir, voice_name)):
        return voice_name
    return None


def export_capcut_draft(
    scenes: List[Dict[str, Any]],
    artifacts_dir: str,
    aspect_ratio: str = "9:16",
) -> str:
    """Create a CapCut PC compatible draft directory (draft_content.json & draft_meta_info.json)."""
    draft_dir = os.path.join(artifacts_dir, "capcut_draft")
    os.makedirs(draft_dir, exist_ok=True)

    is_landscape = (aspect_ratio or "").strip() == "16:9"
    canvas_w, canvas_h = (1920, 1080) if is_landscape else (1080, 1920)
    draft_id = str(uuid.uuid4()).upper()

    video_materials: List[Dict[str, Any]] = []
    audio_materials: List[Dict[str, Any]] = []
    text_materials: List[Dict[str, Any]] = []

    video_segments: List[Dict[str, Any]] = []
    audio_segments: List[Dict[str, Any]] = []
    text_segments: List[Dict[str, Any]] = []

    cursor_us = 0
    for idx, scene in enumerate(scenes, start=1):
        scene_num = int(scene.get("scene_number", idx))
        dur_us = max(500_000, int(round(float(scene.get("duration_sec", 4.0)) * 1_000_000)))
        video_clip_file = _resolve_scene_video(artifacts_dir, scene_num)
        img_file = _resolve_scene_image(artifacts_dir, scene_num)
        voice_file = _resolve_scene_voice(artifacts_dir, scene_num)
        voiceover = str(scene.get("voiceover_vi", "")).strip() or f"Cảnh {scene_num}"

        visual_file = video_clip_file or img_file
        if visual_file:
            mat_id = str(uuid.uuid4()).upper()
            visual_path = os.path.abspath(os.path.join(artifacts_dir, visual_file))
            video_materials.append({
                "id": mat_id,
                "type": "video" if video_clip_file else "photo",
                "path": visual_path,
                "material_name": visual_file,
                "width": canvas_w,
                "height": canvas_h,
                "duration": dur_us,
            })
            video_segments.append({
                "id": str(uuid.uuid4()).upper(),
                "material_id": mat_id,
                "source_timerange": {"start": 0, "duration": dur_us},
                "target_timerange": {"start": cursor_us, "duration": dur_us},
                "render_index": 0,
                "volume": 1.0,
            })

        if voice_file:
            aud_id = str(uuid.uuid4()).upper()
            aud_path = os.path.abspath(os.path.join(artifacts_dir, voice_file))
            audio_materials.append({
                "id": aud_id,
                "type": "extract_music",
                "path": aud_path,
                "name": voice_file,
                "duration": dur_us,
            })
            audio_segments.append({
                "id": str(uuid.uuid4()).upper(),
                "material_id": aud_id,
                "source_timerange": {"start": 0, "duration": dur_us},
                "target_timerange": {"start": cursor_us, "duration": dur_us},
                "volume": 1.0,
            })

        txt_id = str(uuid.uuid4()).upper()
        text_materials.append({
            "id": txt_id,
            "type": "subtitle",
            "content": json.dumps({"text": voiceover}, ensure_ascii=False),
            "font_size": 8.0,
            "alignment": 1,
        })
        text_segments.append({
            "id": str(uuid.uuid4()).upper(),
            "material_id": txt_id,
            "target_timerange": {"start": cursor_us, "duration": dur_us},
            "render_index": 14000,
        })

        cursor_us += dur_us

    draft_content = {
        "id": draft_id,
        "version": 360000,
        "duration": cursor_us,
        "fps": 30.0,
        "canvas_config": {"width": canvas_w, "height": canvas_h, "ratio": "original"},
        "materials": {
            "videos": video_materials,
            "audios": audio_materials,
            "texts": text_materials,
        },
        "tracks": [
            {"id": str(uuid.uuid4()).upper(), "type": "video", "segments": video_segments},
            {"id": str(uuid.uuid4()).upper(), "type": "audio", "segments": audio_segments},
            {"id": str(uuid.uuid4()).upper(), "type": "text", "segments": text_segments},
        ],
    }

    draft_meta = {
        "draft_id": draft_id,
        "draft_name": os.path.basename(artifacts_dir) or "AI_Virtual_Office_Draft",
        "tm_duration": cursor_us,
        "draft_fold_path": os.path.abspath(draft_dir),
        "tm_draft_create": int(datetime.now(timezone.utc).timestamp() * 1_000_000),
    }

    with open(os.path.join(draft_dir, "draft_content.json"), "w", encoding="utf-8") as f:
        json.dump(draft_content, f, ensure_ascii=False, indent=2)
    with open(os.path.join(draft_dir, "draft_meta_info.json"), "w", encoding="utf-8") as f:
        json.dump(draft_meta, f, ensure_ascii=False, indent=2)

    return draft_dir


def build_capcut_draft_zip(artifacts_dir: str) -> str:
    """Package capcut_draft/ plus clean media assets and SRT into a downloadable zip."""
    zip_path = os.path.join(artifacts_dir, "capcut_draft_bundle.zip")
    draft_dir = os.path.join(artifacts_dir, "capcut_draft")

    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        if os.path.isdir(draft_dir):
            for fname in sorted(os.listdir(draft_dir)):
                fpath = os.path.join(draft_dir, fname)
                if os.path.isfile(fpath):
                    zf.write(fpath, arcname=os.path.join("capcut_draft", fname))

        for fname in sorted(os.listdir(artifacts_dir)):
            fpath = os.path.join(artifacts_dir, fname)
            if not os.path.isfile(fpath):
                continue
            if (
                fname.endswith("_clean.png")
                or (fname.startswith("scene_") and fname.endswith(".mp4"))
                or fname.endswith("_voice.mp3")
                or fname in ("subtitles.srt", "capcut_package_manifest.json", "storyboard.json")
            ):
                zf.write(fpath, arcname=os.path.join("assets", fname))

    return zip_path


def export_capcut_package(
    raw_storyboard: str,
    artifacts_dir: str,
    aspect_ratio: str = "9:16",
) -> tuple[str, str]:
    """Generate subtitles.srt, capcut_package_manifest.json, and CapCut PC Draft folder."""
    os.makedirs(artifacts_dir, exist_ok=True)
    scenes = parse_storyboard_scenes(raw_storyboard)

    srt_blocks: List[str] = []
    srt_index = 1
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
        video_clip_file = _resolve_scene_video(artifacts_dir, scene["scene_number"])
        image_file = _resolve_scene_image(artifacts_dir, scene["scene_number"])
        voice_file = _resolve_scene_voice(artifacts_dir, scene["scene_number"])
        media_type = scene.get("media_type") or ("video" if video_clip_file else "image")
        camera_motion = scene.get("camera_motion") or _VALID_CAMERA_MOTIONS[(idx - 1) % len(_VALID_CAMERA_MOTIONS)]

        for c_start, c_end, c_text in _split_caption_phrases(voiceover, start_ms, end_ms):
            srt_blocks.append(f"{srt_index}\n{format_srt_timestamp(c_start)} --> {format_srt_timestamp(c_end)}\n{c_text}")
            srt_index += 1

        track: Dict[str, Any] = {
            "scene_number": scene["scene_number"],
            "start_sec": round(start_ms / 1000.0, 3),
            "end_sec": round(end_ms / 1000.0, 3),
            "duration_sec": scene["duration_sec"],
            "media_type": media_type,
            "camera_motion": camera_motion,
            "start_srt": start_tc,
            "end_srt": end_tc,
            "visual_prompt": scene["visual_prompt"],
            "voiceover_vi": voiceover,
            "video_clip_file": video_clip_file,
            "image_file": image_file,
            "voice_file": voice_file,
        }
        if video_clip_file:
            track["video_clip_path"] = os.path.abspath(os.path.join(artifacts_dir, video_clip_file))
        if image_file:
            track["image_path"] = os.path.abspath(os.path.join(artifacts_dir, image_file))
        if voice_file:
            track["voice_path"] = os.path.abspath(os.path.join(artifacts_dir, voice_file))
        timeline_tracks.append(track)

    export_capcut_draft(scenes, artifacts_dir, aspect_ratio=aspect_ratio)
    video_file = "final_video.mp4" if os.path.isfile(os.path.join(artifacts_dir, "final_video.mp4")) else None

    srt_content = "\n\n".join(srt_blocks) + ("\n" if srt_blocks else "")
    manifest = {
        "package_name": "ai_virtual_office_capcut_bundle",
        "version": "2.0",
        "created_at": datetime.now(timezone.utc).isoformat(),
        "aspect_ratio": aspect_ratio,
        "total_duration_sec": round(cursor_ms / 1000.0, 3),
        "scene_count": len(timeline_tracks),
        "subtitles_file": "subtitles.srt",
        "storyboard_file": "storyboard.json",
        "capcut_draft_dir": "capcut_draft",
        "video_file": video_file,
        "visual_assets": [
            t.get("video_clip_file") or t.get("image_file")
            for t in timeline_tracks
            if t.get("video_clip_file") or t.get("image_file")
        ],
        "audio_assets": [t["voice_file"] for t in timeline_tracks if t.get("voice_file")],
        "assets_directory": os.path.abspath(artifacts_dir),
        "timeline_tracks": timeline_tracks,
        "capcut_import_steps": [
            "Cách 1 (Nhanh nhất): Xem & tải trực tiếp final_video.mp4 đã dựng sẵn.",
            "Cách 2 (Chỉnh sửa sâu trên CapCut PC): Giải nén capcut_draft_bundle.zip và copy thư mục capcut_draft vào thư mục CapCut Drafts.",
            "Cách 3 (Thủ công): Kéo các file scene_*_clean.png, scene_*_voice.mp3 và subtitles.srt vào timeline.",
        ],
    }
    manifest_json = json.dumps(manifest, ensure_ascii=False, indent=2)

    with open(os.path.join(artifacts_dir, "subtitles.srt"), "w", encoding="utf-8") as f:
        f.write(srt_content)
    with open(os.path.join(artifacts_dir, "capcut_package_manifest.json"), "w", encoding="utf-8") as f:
        f.write(manifest_json)

    return srt_content, manifest_json
