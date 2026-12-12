import copy
import json
import os
import re
import shutil
import subprocess
import time
import uuid
from typing import Any, Dict, List, Optional

import imageio_ffmpeg

from skills.capcut_exporter import (
    _resolve_scene_image,
    _resolve_scene_video,
    _resolve_scene_voice,
    _split_caption_phrases,
    parse_storyboard_scenes,
)

DEFAULT_CAPCUT_DRAFT_ROOT = os.getenv(
    "CAPCUT_DRAFT_ROOT",
    r"C:\Users\ASuS\AppData\Local\CapCut\User Data\Projects\com.lveditor.draft",
).strip()

DEFAULT_CAPCUT_SPEC: Dict[str, Any] = {
    "bgm_enabled": True,
    "bgm_volume": 0.16,
    "bgm_file": "",
    "voice_volume": 1.0,
    "subtitle_color": "#FFFFFF",
    "subtitle_outline_color": "#000000",
    "subtitle_size": 7.5,
    "subtitle_y": -0.74,
    "default_zoom_intensity": 1.14,
    "scene_overrides": {},
    "status": "DRAFT",
    "last_instruction": "",
}


def _default_spec_copy() -> Dict[str, Any]:
    return copy.deepcopy(DEFAULT_CAPCUT_SPEC)


def load_capcut_spec(mission_dir: str) -> Dict[str, Any]:
    """Load persisted CapCut edit specification for a mission."""
    spec_path = os.path.join(mission_dir, "capcut_edit_spec.json")
    spec = _default_spec_copy()
    if os.path.isfile(spec_path):
        try:
            with open(spec_path, "r", encoding="utf-8") as f:
                loaded = json.load(f)
            if isinstance(loaded, dict):
                spec.update(loaded)
        except Exception:
            pass
    return spec


def save_capcut_spec(mission_dir: str, spec: Dict[str, Any]) -> str:
    """Save CapCut edit specification into mission artifacts directory."""
    os.makedirs(mission_dir, exist_ok=True)
    spec_path = os.path.join(mission_dir, "capcut_edit_spec.json")
    merged = _default_spec_copy()
    merged.update(spec or {})
    with open(spec_path, "w", encoding="utf-8") as f:
        json.dump(merged, f, ensure_ascii=False, indent=2)
    return json.dumps(merged, ensure_ascii=False, indent=2)


def _discover_local_bgm(capcut_root: str, preferred_path: str = "") -> Optional[str]:
    """Find an existing local MP3/WAV track from preferred path or CapCut's local cache."""
    if preferred_path and os.path.isfile(preferred_path):
        return preferred_path

    user_data_dir = os.path.dirname(os.path.dirname(os.path.normpath(capcut_root)))
    cache_music_dir = os.path.join(user_data_dir, "Cache", "music")
    if os.path.isdir(cache_music_dir):
        candidates = []
        for fname in sorted(os.listdir(cache_music_dir)):
            if fname.lower().endswith((".mp3", ".wav", ".m4a")):
                fpath = os.path.join(cache_music_dir, fname)
                if os.path.isfile(fpath) and os.path.getsize(fpath) > 4096:
                    candidates.append(fpath)
        if candidates:
            return candidates[0]
    return None


def _probe_duration_us(file_path: str, fallback_us: int) -> int:
    """Probe real media duration in microseconds via bundled FFmpeg stderr."""
    ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()
    if not ffmpeg_exe or not os.path.isfile(ffmpeg_exe):
        return fallback_us
    try:
        proc = subprocess.run([ffmpeg_exe, "-i", file_path], capture_output=True, text=True, timeout=15)
        m = re.search(r"Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)", proc.stderr or "")
        if m:
            hrs, mins, secs = int(m.group(1)), int(m.group(2)), float(m.group(3))
            sec_total = hrs * 3600 + mins * 60 + secs
            if sec_total > 0.1:
                return int(round(sec_total * 1_000_000))
    except Exception:
        pass
    return fallback_us


def _hex_to_capcut_rgb(hex_color: str) -> List[float]:
    cleaned = (hex_color or "#FFFFFF").strip().lstrip("#")
    if len(cleaned) != 6:
        return [1.0, 1.0, 1.0]
    try:
        r = int(cleaned[0:2], 16) / 255.0
        g = int(cleaned[2:4], 16) / 255.0
        b = int(cleaned[4:6], 16) / 255.0
        return [round(r, 4), round(g, 4), round(b, 4)]
    except ValueError:
        return [1.0, 1.0, 1.0]


def _kf_point(time_offset_us: int, value: float) -> Dict[str, Any]:
    return {
        "id": str(uuid.uuid4()).upper(),
        "curveType": "Line",
        "time_offset": max(0, int(time_offset_us)),
        "left_control": {"x": 0.0, "y": 0.0},
        "right_control": {"x": 0.0, "y": 0.0},
        "values": [float(value)],
        "string_value": "",
        "graphID": "",
    }


def _build_keyframes(camera_motion: str, dur_us: int, zoom_peak: float = 1.14) -> List[Dict[str, Any]]:
    """Build CapCut 9.9.0 common_keyframes (KFTypeScaleX / KFTypePositionX) from motion directive."""
    motion = (camera_motion or "zoom_in").strip().lower()
    peak = max(1.02, min(1.8, float(zoom_peak)))
    keyframes: List[Dict[str, Any]] = []

    if motion == "punch_in":
        keyframes.append({
            "id": str(uuid.uuid4()).upper(),
            "material_id": "",
            "property_type": "KFTypeScaleX",
            "keyframe_list": [
                _kf_point(0, 1.08),
                _kf_point(dur_us, round(max(1.12, peak), 3)),
            ],
        })
    elif motion == "zoom_out":
        keyframes.append({
            "id": str(uuid.uuid4()).upper(),
            "material_id": "",
            "property_type": "KFTypeScaleX",
            "keyframe_list": [
                _kf_point(0, round(peak, 3)),
                _kf_point(dur_us, 1.0),
            ],
        })
    elif motion in ("pan_left", "pan_right"):
        keyframes.append({
            "id": str(uuid.uuid4()).upper(),
            "material_id": "",
            "property_type": "KFTypeScaleX",
            "keyframe_list": [_kf_point(0, round(max(1.10, peak * 0.96), 3))],
        })
        start_x = 0.05 if motion == "pan_left" else -0.05
        end_x = -start_x
        keyframes.append({
            "id": str(uuid.uuid4()).upper(),
            "material_id": "",
            "property_type": "KFTypePositionX",
            "keyframe_list": [_kf_point(0, start_x), _kf_point(dur_us, end_x)],
        })
    else:
        keyframes.append({
            "id": str(uuid.uuid4()).upper(),
            "material_id": "",
            "property_type": "KFTypeScaleX",
            "keyframe_list": [_kf_point(0, 1.0), _kf_point(dur_us, round(peak, 3))],
        })
    return keyframes


def _create_draft_cover(project_dir: str, visual_files: List[str]) -> str:
    """Create draft_cover.jpg for CapCut home card preview."""
    cover_path = os.path.join(project_dir, "draft_cover.jpg")
    ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()
    if ffmpeg_exe and os.path.isfile(ffmpeg_exe) and visual_files:
        first_src = visual_files[0]
        try:
            subprocess.run(
                [ffmpeg_exe, "-y", "-i", first_src, "-frames:v", "1", "-q:v", "4", cover_path],
                check=True,
                capture_output=True,
                timeout=20,
            )
            if os.path.isfile(cover_path):
                return cover_path
        except Exception:
            pass
    return cover_path


def _upsert_root_meta_info(
    capcut_root: str,
    draft_id: str,
    project_name: str,
    project_dir: str,
    duration_us: int,
    materials_size_bytes: int,
    now_us: int,
) -> None:
    """Register or update project in CapCut root_meta_info.json so CapCut PC lists it immediately."""
    root_meta_path = os.path.join(capcut_root, "root_meta_info.json")
    norm_root = capcut_root.replace("\\", "/")
    norm_dir = project_dir.replace("\\", "/")

    data: Dict[str, Any] = {
        "all_draft_store": [],
        "draft_ids": 1,
        "root_path": norm_root,
    }
    if os.path.isfile(root_meta_path):
        try:
            with open(root_meta_path, "r", encoding="utf-8") as f:
                loaded = json.load(f)
            if isinstance(loaded, dict):
                data.update(loaded)
        except Exception:
            pass

    store = list(data.get("all_draft_store") or [])
    existing = next((d for d in store if d.get("draft_name") == project_name), None)
    create_us = int(existing.get("tm_draft_create", now_us)) if existing else now_us
    if existing:
        draft_id = str(existing.get("draft_id") or draft_id)
        store = [d for d in store if d.get("draft_name") != project_name]

    entry = {
        "cloud_draft_cover": False,
        "cloud_draft_sync": False,
        "draft_cloud_last_action_download": False,
        "draft_cloud_purchase_info": "",
        "draft_cloud_template_id": "",
        "draft_cloud_tutorial_info": "",
        "draft_cloud_videocut_purchase_info": "",
        "draft_cover": f"{norm_dir}\\draft_cover.jpg",
        "draft_fold_path": norm_dir,
        "draft_id": draft_id,
        "draft_is_ai_shorts": False,
        "draft_is_cloud_temp_draft": False,
        "draft_is_infinite_canvas_draft": False,
        "draft_is_invisible": False,
        "draft_is_pippit_draft": False,
        "draft_is_web_article_video": False,
        "draft_json_file": f"{norm_dir}\\draft_content.json",
        "draft_name": project_name,
        "draft_new_version": "",
        "draft_root_path": norm_root,
        "draft_timeline_materials_size": materials_size_bytes,
        "draft_type": "",
        "draft_web_article_video_enter_from": "",
        "pippit_avatar_url": "",
        "pippit_extra_info": "",
        "pippit_id": "",
        "pippit_user_name": "",
        "streaming_edit_draft_ready": True,
        "tm_draft_cloud_completed": "",
        "tm_draft_cloud_entry_id": -1,
        "tm_draft_cloud_modified": 0,
        "tm_draft_cloud_parent_entry_id": -1,
        "tm_draft_cloud_space_id": -1,
        "tm_draft_cloud_user_id": -1,
        "tm_draft_create": create_us,
        "tm_draft_modified": now_us,
        "tm_draft_removed": 0,
        "tm_duration": duration_us,
    }
    store.insert(0, entry)
    data["all_draft_store"] = store
    data["draft_ids"] = max(int(data.get("draft_ids", 0) or 0) + 1, len(store))
    data["root_path"] = norm_root

    with open(root_meta_path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))


def sync_mission_to_capcut_pc(
    mission_id: str,
    mission_dir: str,
    storyboard_raw: str,
    aspect_ratio: str = "9:16",
    spec: Optional[Dict[str, Any]] = None,
    capcut_root: Optional[str] = None,
) -> Dict[str, Any]:
    """Create or update a native CapCut PC 9.9.0 project inside com.lveditor.draft."""
    target_root = (capcut_root or DEFAULT_CAPCUT_DRAFT_ROOT).strip()
    if not os.path.isdir(target_root):
        return {
            "ok": False,
            "error": f"Không tìm thấy thư mục CapCut Draft trên máy: {target_root}",
            "capcut_root": target_root,
        }

    scenes = parse_storyboard_scenes(storyboard_raw)
    if not scenes:
        return {"ok": False, "error": "Chưa có phân cảnh storyboard.json để dựng dự án CapCut."}

    active_spec = spec if isinstance(spec, dict) else load_capcut_spec(mission_dir)
    short_tag = re.sub(r"[^A-Za-z0-9_-]", "", mission_id.replace("mission_", ""))[:20] or "Draft"
    project_name = f"AVO_{short_tag}"
    project_dir = os.path.join(target_root, project_name)
    assets_dir = os.path.join(project_dir, "assets")
    os.makedirs(assets_dir, exist_ok=True)

    meta_file = os.path.join(project_dir, "draft_meta_info.json")
    draft_id = str(uuid.uuid4()).upper()
    timeline_id = str(uuid.uuid4()).upper()
    if os.path.isfile(meta_file):
        try:
            old_meta = json.load(open(meta_file, "r", encoding="utf-8"))
            draft_id = str(old_meta.get("draft_id") or draft_id)
        except Exception:
            pass

    tl_project_file = os.path.join(project_dir, "Timelines", "project.json")
    if os.path.isfile(tl_project_file):
        try:
            old_tl = json.load(open(tl_project_file, "r", encoding="utf-8"))
            timeline_id = str(old_tl.get("main_timeline_id") or timeline_id)
        except Exception:
            pass

    now_sec = int(time.time())
    now_us = int(time.time() * 1_000_000)
    is_landscape = (aspect_ratio or "").strip() == "16:9"
    canvas_w, canvas_h = (1920, 1080) if is_landscape else (1080, 1920)

    video_materials: List[Dict[str, Any]] = []
    audio_materials: List[Dict[str, Any]] = []
    text_materials: List[Dict[str, Any]] = []
    speeds: List[Dict[str, Any]] = []
    canvases: List[Dict[str, Any]] = []
    sound_mappings: List[Dict[str, Any]] = []
    material_colors: List[Dict[str, Any]] = []
    vocal_seps: List[Dict[str, Any]] = []
    placeholder_infos: List[Dict[str, Any]] = []

    video_segments: List[Dict[str, Any]] = []
    voice_segments: List[Dict[str, Any]] = []
    bgm_segments: List[Dict[str, Any]] = []
    text_segments: List[Dict[str, Any]] = []

    meta_media_entries: List[Dict[str, Any]] = []
    meta_audio_entries: List[Dict[str, Any]] = []
    copied_visual_paths: List[str] = []
    materials_size_bytes = 0
    keyframes_count = 0

    scene_overrides = active_spec.get("scene_overrides") or {}
    default_zoom = float(active_spec.get("default_zoom_intensity", 1.14) or 1.14)
    voice_volume = max(0.0, min(2.0, float(active_spec.get("voice_volume", 1.0) or 1.0)))
    sub_rgb = _hex_to_capcut_rgb(str(active_spec.get("subtitle_color", "#FFFFFF")))
    sub_size = max(4.0, min(16.0, float(active_spec.get("subtitle_size", 7.5) or 7.5)))
    sub_y = max(-0.95, min(0.95, float(active_spec.get("subtitle_y", -0.74) or -0.74)))

    cursor_us = 0
    for idx, scene in enumerate(scenes, start=1):
        s_num = int(scene.get("scene_number", idx))
        ov = scene_overrides.get(str(s_num)) or scene_overrides.get(s_num) or {}
        dur_us = max(800_000, int(round(float(ov.get("duration_sec", scene.get("duration_sec", 4.5))) * 1_000_000)))
        camera_motion = str(ov.get("camera_motion") or scene.get("camera_motion") or "zoom_in")
        zoom_peak = float(ov.get("zoom_intensity", default_zoom) or default_zoom)
        seg_speed = max(0.5, min(2.5, float(ov.get("speed", 1.0) or 1.0)))

        vid_name = _resolve_scene_video(mission_dir, s_num)
        img_name = _resolve_scene_image(mission_dir, s_num)
        voice_name = _resolve_scene_voice(mission_dir, s_num)
        voiceover = str(scene.get("voiceover_vi", "")).strip() or f"Cảnh {s_num}"

        src_visual = vid_name or img_name
        if src_visual:
            src_abs = os.path.join(mission_dir, src_visual)
            dst_abs = os.path.join(assets_dir, src_visual)
            shutil.copy2(src_abs, dst_abs)
            copied_visual_paths.append(dst_abs)
            fsize = os.path.getsize(dst_abs)
            materials_size_bytes += fsize
            norm_dst = dst_abs.replace("\\", "/")

            mat_id = str(uuid.uuid4()).upper()
            local_id = str(uuid.uuid4())
            is_vid = bool(vid_name)
            mat_dur = _probe_duration_us(dst_abs, dur_us) if is_vid else max(dur_us, 10_000_000)

            video_materials.append({
                "id": mat_id,
                "unique_id": uuid.uuid4().hex,
                "type": "video" if is_vid else "photo",
                "duration": mat_dur,
                "path": norm_dst,
                "media_path": "",
                "local_id": "",
                "has_audio": is_vid,
                "width": canvas_w,
                "height": canvas_h,
                "category_id": "",
                "category_name": "local",
                "material_id": "",
                "material_name": src_visual,
                "crop": {
                    "upper_left_x": 0.0, "upper_left_y": 0.0,
                    "upper_right_x": 1.0, "upper_right_y": 0.0,
                    "lower_left_x": 0.0, "lower_left_y": 1.0,
                    "lower_right_x": 1.0, "lower_right_y": 1.0,
                },
                "crop_ratio": "free",
                "crop_scale": 1.0,
                "source": 0,
                "source_platform": 0,
                "check_flag": 62978047,
                "local_material_id": local_id,
            })

            spd_id = str(uuid.uuid4()).upper()
            cnv_id = str(uuid.uuid4()).upper()
            snd_id = str(uuid.uuid4()).upper()
            clr_id = str(uuid.uuid4()).upper()
            voc_id = str(uuid.uuid4()).upper()
            plc_id = str(uuid.uuid4()).upper()

            speeds.append({"id": spd_id, "type": "speed", "mode": 0, "speed": seg_speed, "curve_speed": None})
            canvases.append({"id": cnv_id, "type": "canvas_color", "color": "", "blur": 0.0, "image": "", "album_image": ""})
            sound_mappings.append({"id": snd_id, "type": "none", "audio_channel_mapping": 0, "is_config_open": False})
            material_colors.append({"id": clr_id, "is_color_clip": False, "is_gradient": False, "solid_color": "", "gradient_colors": []})
            vocal_seps.append({"id": voc_id, "type": "vocal_separation", "choice": 0, "removed_sounds": []})
            placeholder_infos.append({"id": plc_id, "type": "placeholder_info", "meta_type": "none", "res_path": "", "res_text": ""})

            kfs = _build_keyframes(camera_motion, dur_us, zoom_peak=zoom_peak)
            keyframes_count += sum(len(k["keyframe_list"]) for k in kfs)

            video_segments.append({
                "id": str(uuid.uuid4()).upper(),
                "source_timerange": {"start": 0, "duration": min(dur_us, mat_dur)},
                "target_timerange": {"start": cursor_us, "duration": dur_us},
                "render_timerange": {"start": 0, "duration": 0},
                "desc": f"Cảnh #{s_num} ({camera_motion})",
                "state": 0,
                "speed": seg_speed,
                "is_loop": True,
                "reverse": False,
                "volume": 0.001 if is_vid else 0.0,
                "last_nonzero_volume": 1.0,
                "clip": {
                    "scale": {"x": 1.0, "y": 1.0},
                    "rotation": 0.0,
                    "transform": {"x": 0.0, "y": 0.0},
                    "flip": {"vertical": False, "horizontal": False},
                    "alpha": 1.0,
                },
                "uniform_scale": {"on": True, "value": 1.0},
                "material_id": mat_id,
                "extra_material_refs": [spd_id, plc_id, cnv_id, snd_id, clr_id, voc_id],
                "render_index": 0,
                "track_render_index": 0,
                "visible": True,
                "common_keyframes": kfs,
                "source": "segmentsourcenormal",
            })

            meta_media_entries.append({
                "ai_group_type": "",
                "create_time": now_sec,
                "duration": mat_dur,
                "enter_from": 0,
                "extra_info": src_visual,
                "file_Path": norm_dst,
                "height": canvas_h,
                "id": local_id,
                "import_time": now_sec,
                "import_time_ms": now_us,
                "item_source": 1,
                "md5": "",
                "metetype": "video" if is_vid else "photo",
                "roughcut_time_range": {"duration": mat_dur, "start": 0},
                "sub_time_range": {"duration": -1, "start": -1},
                "type": 0,
                "width": canvas_w,
            })

        if voice_name:
            src_voice_abs = os.path.join(mission_dir, voice_name)
            dst_voice_abs = os.path.join(assets_dir, voice_name)
            shutil.copy2(src_voice_abs, dst_voice_abs)
            materials_size_bytes += os.path.getsize(dst_voice_abs)
            norm_voice = dst_voice_abs.replace("\\", "/")
            voice_dur = _probe_duration_us(dst_voice_abs, dur_us)

            aud_id = str(uuid.uuid4()).upper()
            local_aud_id = str(uuid.uuid4())
            spd_a_id = str(uuid.uuid4()).upper()
            plc_a_id = str(uuid.uuid4()).upper()
            snd_a_id = str(uuid.uuid4()).upper()
            voc_a_id = str(uuid.uuid4()).upper()

            speeds.append({"id": spd_a_id, "type": "speed", "mode": 0, "speed": 1.0, "curve_speed": None})
            placeholder_infos.append({"id": plc_a_id, "type": "placeholder_info", "meta_type": "none", "res_path": "", "res_text": ""})
            sound_mappings.append({"id": snd_a_id, "type": "", "audio_channel_mapping": 0, "is_config_open": False})
            vocal_seps.append({"id": voc_a_id, "type": "vocal_separation", "choice": 0, "removed_sounds": []})

            audio_materials.append({
                "id": aud_id,
                "unique_id": uuid.uuid4().hex,
                "type": "extract_music",
                "name": voice_name,
                "duration": voice_dur,
                "path": norm_voice,
                "category_name": "local",
                "local_material_id": local_aud_id,
                "wave_points": [],
                "check_flag": 1,
            })
            voice_segments.append({
                "id": str(uuid.uuid4()).upper(),
                "source_timerange": {"start": 0, "duration": min(dur_us, voice_dur)},
                "target_timerange": {"start": cursor_us, "duration": dur_us},
                "speed": 1.0,
                "volume": voice_volume,
                "last_nonzero_volume": voice_volume,
                "material_id": aud_id,
                "extra_material_refs": [spd_a_id, plc_a_id, snd_a_id, voc_a_id],
                "render_index": 0,
                "track_render_index": 1,
                "visible": True,
                "common_keyframes": [],
                "source": "segmentsourcenormal",
            })
            meta_audio_entries.append({
                "create_time": now_sec,
                "duration": voice_dur,
                "extra_info": voice_name,
                "file_Path": norm_voice,
                "id": local_aud_id,
                "import_time": now_sec,
                "import_time_ms": now_us,
                "item_source": 1,
                "metetype": "music",
                "type": 2,
            })

        start_ms = int(round(cursor_us / 1000.0))
        end_ms = int(round((cursor_us + dur_us) / 1000.0))
        for c_start_ms, c_end_ms, c_text in _split_caption_phrases(voiceover, start_ms, end_ms):
            c_start_us = c_start_ms * 1000
            c_dur_us = max(400_000, (c_end_ms - c_start_ms) * 1000)
            txt_id = str(uuid.uuid4()).upper()
            text_content = {
                "text": c_text,
                "styles": [
                    {
                        "fill": {"content": {"solid": {"color": sub_rgb}}},
                        "strokes": [{"width": 0.08, "content": {"solid": {"color": [0.0, 0.0, 0.0]}}}],
                        "size": sub_size,
                        "bold": True,
                        "range": [0, len(c_text)],
                    }
                ],
            }
            text_materials.append({
                "id": txt_id,
                "type": "subtitle",
                "content": json.dumps(text_content, ensure_ascii=False),
                "font_size": sub_size,
                "alignment": 1,
                "text_color": str(active_spec.get("subtitle_color", "#FFFFFF")),
                "border_width": 0.08,
                "border_color": "#000000",
                "bold_width": 0.008,
            })
            text_segments.append({
                "id": str(uuid.uuid4()).upper(),
                "material_id": txt_id,
                "target_timerange": {"start": c_start_us, "duration": c_dur_us},
                "clip": {
                    "scale": {"x": 1.0, "y": 1.0},
                    "rotation": 0.0,
                    "transform": {"x": 0.0, "y": sub_y},
                    "flip": {"vertical": False, "horizontal": False},
                    "alpha": 1.0,
                },
                "uniform_scale": {"on": True, "value": 1.0},
                "render_index": 14000,
                "track_render_index": 3,
                "visible": True,
                "common_keyframes": [],
            })

        cursor_us += dur_us

    bgm_attached: Optional[str] = None
    if active_spec.get("bgm_enabled", True) and cursor_us > 0:
        bgm_src = _discover_local_bgm(target_root, str(active_spec.get("bgm_file", "")))
        if bgm_src:
            bgm_name = os.path.basename(bgm_src)
            bgm_dst = os.path.join(assets_dir, bgm_name)
            shutil.copy2(bgm_src, bgm_dst)
            materials_size_bytes += os.path.getsize(bgm_dst)
            bgm_dur = _probe_duration_us(bgm_dst, cursor_us)
            bgm_vol = max(0.0, min(1.0, float(active_spec.get("bgm_volume", 0.16) or 0.16)))

            bgm_id = str(uuid.uuid4()).upper()
            local_bgm_id = str(uuid.uuid4())
            spd_b_id = str(uuid.uuid4()).upper()
            plc_b_id = str(uuid.uuid4()).upper()
            snd_b_id = str(uuid.uuid4()).upper()
            voc_b_id = str(uuid.uuid4()).upper()

            speeds.append({"id": spd_b_id, "type": "speed", "mode": 0, "speed": 1.0, "curve_speed": None})
            placeholder_infos.append({"id": plc_b_id, "type": "placeholder_info", "meta_type": "none", "res_path": "", "res_text": ""})
            sound_mappings.append({"id": snd_b_id, "type": "", "audio_channel_mapping": 0, "is_config_open": False})
            vocal_seps.append({"id": voc_b_id, "type": "vocal_separation", "choice": 0, "removed_sounds": []})

            audio_materials.append({
                "id": bgm_id,
                "unique_id": uuid.uuid4().hex,
                "type": "music",
                "name": bgm_name,
                "duration": bgm_dur,
                "path": bgm_dst.replace("\\", "/"),
                "category_name": "local",
                "local_material_id": local_bgm_id,
                "wave_points": [],
                "check_flag": 1,
            })
            bgm_segments.append({
                "id": str(uuid.uuid4()).upper(),
                "source_timerange": {"start": 0, "duration": min(cursor_us, bgm_dur)},
                "target_timerange": {"start": 0, "duration": min(cursor_us, bgm_dur)},
                "speed": 1.0,
                "volume": bgm_vol,
                "last_nonzero_volume": bgm_vol,
                "material_id": bgm_id,
                "extra_material_refs": [spd_b_id, plc_b_id, snd_b_id, voc_b_id],
                "render_index": 0,
                "track_render_index": 2,
                "visible": True,
                "common_keyframes": [],
                "source": "segmentsourcenormal",
            })
            meta_audio_entries.append({
                "create_time": now_sec,
                "duration": bgm_dur,
                "extra_info": bgm_name,
                "file_Path": bgm_dst.replace("\\", "/"),
                "id": local_bgm_id,
                "import_time": now_sec,
                "import_time_ms": now_us,
                "item_source": 1,
                "metetype": "music",
                "type": 2,
            })
            bgm_attached = bgm_name

    tracks: List[Dict[str, Any]] = [
        {"id": str(uuid.uuid4()).upper(), "type": "video", "segments": video_segments, "flag": 0, "attribute": 0, "name": "", "is_default_name": True},
    ]
    if voice_segments:
        tracks.append({"id": str(uuid.uuid4()).upper(), "type": "audio", "segments": voice_segments, "flag": 0, "attribute": 0, "name": "Voice Edge-TTS", "is_default_name": False})
    if bgm_segments:
        tracks.append({"id": str(uuid.uuid4()).upper(), "type": "audio", "segments": bgm_segments, "flag": 0, "attribute": 0, "name": "BGM Music", "is_default_name": False})
    if text_segments:
        tracks.append({"id": str(uuid.uuid4()).upper(), "type": "text", "segments": text_segments, "flag": 0, "attribute": 0, "name": "Captions", "is_default_name": False})

    draft_content = {
        "id": timeline_id,
        "version": 360000,
        "new_version": "195.0.0",
        "name": project_name,
        "duration": cursor_us,
        "create_time": now_sec,
        "update_time": now_sec,
        "fps": 30.0,
        "is_drop_frame_timecode": False,
        "color_space": 0,
        "config": {
            "video_mute": False,
            "record_audio_last_index": 1,
            "extract_audio_last_index": 1,
            "original_sound_last_index": 1,
            "subtitle_sync": True,
            "lyrics_sync": True,
            "maintrack_adsorb": True,
            "use_float_render": False,
            "hdr_vivid": False,
        },
        "canvas_config": {"ratio": "original", "width": canvas_w, "height": canvas_h, "background": None},
        "tracks": tracks,
        "materials": {
            "videos": video_materials,
            "audios": audio_materials,
            "images": [],
            "texts": text_materials,
            "effects": [],
            "stickers": [],
            "canvases": canvases,
            "transitions": [],
            "audio_effects": [],
            "audio_fades": [],
            "beats": [],
            "material_animations": [],
            "placeholders": [],
            "placeholder_infos": placeholder_infos,
            "speeds": speeds,
            "sound_channel_mappings": sound_mappings,
            "material_colors": material_colors,
            "vocal_separations": vocal_seps,
        },
        "keyframes": {"videos": [], "audios": [], "texts": [], "stickers": [], "filters": [], "adjusts": [], "handwrites": [], "effects": []},
        "render_index_track_mode_on": True,
        "draft_type": "video",
    }

    norm_project_dir = project_dir.replace("\\", "/")
    norm_root = target_root.replace("\\", "/")
    draft_meta = {
        "draft_cover": "draft_cover.jpg",
        "draft_fold_path": norm_project_dir,
        "draft_id": draft_id,
        "draft_materials": [
            {"type": 0, "value": meta_media_entries},
            {"type": 1, "value": []},
            {"type": 2, "value": meta_audio_entries},
            {"type": 3, "value": []},
            {"type": 6, "value": []},
            {"type": 7, "value": []},
            {"type": 8, "value": []},
        ],
        "draft_materials_copied_info": [],
        "draft_name": project_name,
        "draft_need_rename_folder": False,
        "draft_new_version": "",
        "draft_root_path": norm_root,
        "draft_timeline_materials_size_": materials_size_bytes,
        "draft_type": "",
        "tm_draft_create": now_us,
        "tm_draft_modified": now_us,
        "tm_draft_removed": 0,
        "tm_duration": cursor_us,
    }

    tl_dir = os.path.join(project_dir, "Timelines", timeline_id)
    os.makedirs(tl_dir, exist_ok=True)
    tl_project = {
        "config": {"color_space": -1, "hdr_vivid": False, "mixed_track_mode_on": False, "render_index_track_mode_on": False, "use_float_render": False},
        "create_time": now_us,
        "id": str(uuid.uuid4()).upper(),
        "main_timeline_id": timeline_id,
        "timelines": [{"create_time": now_us, "id": timeline_id, "is_marked_delete": False, "name": "Timeline 01", "update_time": now_us}],
        "update_time": now_us,
        "version": 0,
    }

    _create_draft_cover(project_dir, copied_visual_paths)

    for json_path in (
        os.path.join(project_dir, "draft_content.json"),
        os.path.join(project_dir, "draft_content.json.bak"),
        os.path.join(tl_dir, "draft_content.json"),
    ):
        with open(json_path, "w", encoding="utf-8") as f:
            json.dump(draft_content, f, ensure_ascii=False, separators=(",", ":"))

    with open(os.path.join(project_dir, "Timelines", "project.json"), "w", encoding="utf-8") as f:
        json.dump(tl_project, f, ensure_ascii=False, separators=(",", ":"))
    with open(meta_file, "w", encoding="utf-8") as f:
        json.dump(draft_meta, f, ensure_ascii=False, separators=(",", ":"))

    settings_path = os.path.join(project_dir, "draft_settings")
    with open(settings_path, "w", encoding="utf-8") as f:
        f.write(
            f"[General]\ndraft_create_time={now_sec}\ndraft_last_edit_time={now_sec}\n"
            f"real_edit_seconds=12\nreal_edit_keys={max(1, len(video_segments))}\n"
            f"cloud_last_modify_platform=windows\n"
        )

    _upsert_root_meta_info(target_root, draft_id, project_name, project_dir, cursor_us, materials_size_bytes, now_us)

    return {
        "ok": True,
        "project_name": project_name,
        "project_dir": project_dir,
        "capcut_root": target_root,
        "draft_id": draft_id,
        "duration_sec": round(cursor_us / 1_000_000.0, 2),
        "video_clips_count": len(video_segments),
        "voice_clips_count": len(voice_segments),
        "caption_beats_count": len(text_segments),
        "keyframes_count": keyframes_count,
        "bgm_file": bgm_attached,
        "bgm_volume": active_spec.get("bgm_volume", 0.16),
        "status": active_spec.get("status", "DRAFT"),
    }
