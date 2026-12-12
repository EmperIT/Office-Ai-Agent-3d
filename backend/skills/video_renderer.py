import os
import subprocess
from typing import Any, Dict, List, Optional

import imageio_ffmpeg


def _resolve_scene_video(mission_dir: str, scene_num: int) -> Optional[str]:
    name = f"scene_{scene_num}.mp4"
    path = os.path.join(mission_dir, name)
    if os.path.isfile(path) and os.path.getsize(path) > 1024:
        return name
    return None


def _resolve_scene_image(mission_dir: str, scene_num: int) -> Optional[str]:
    for name in (f"scene_{scene_num}_clean.png", f"scene_{scene_num}_raw.png"):
        path = os.path.join(mission_dir, name)
        if os.path.isfile(path) and os.path.getsize(path) > 0:
            return name
    return None


def _resolve_scene_audio(mission_dir: str, scene_num: int) -> Optional[str]:
    name = f"scene_{scene_num}_voice.mp3"
    path = os.path.join(mission_dir, name)
    if os.path.isfile(path) and os.path.getsize(path) > 0:
        return name
    return None


def _build_motion_vf(camera_motion: str, frames: int, width: int, height: int, fps: int) -> str:
    """Build varied camera motion filters (zoom_in, punch_in, zoom_out, pan_left, pan_right) matching editor pacing."""
    motion = (camera_motion or "zoom_in").strip().lower()
    pre = (
        f"scale={width * 2}:{height * 2}:force_original_aspect_ratio=increase,"
        f"crop={width * 2}:{height * 2},"
    )
    if motion == "punch_in":
        zp = (
            f"zoompan=z='if(lte(on,1),1.10,min(zoom+0.0005,1.15))':"
            f"x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'"
        )
    elif motion == "zoom_out":
        zp = (
            f"zoompan=z='if(lte(on,1),1.14,max(1.00,zoom-0.0008))':"
            f"x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'"
        )
    elif motion == "pan_left":
        zp = (
            f"zoompan=z='1.12':"
            f"x='max(0,(iw-iw/zoom)*(1-on/{frames}))':y='ih/2-(ih/zoom/2)'"
        )
    elif motion == "pan_right":
        zp = (
            f"zoompan=z='1.12':"
            f"x='min(iw-iw/zoom,(iw-iw/zoom)*(on/{frames}))':y='ih/2-(ih/zoom/2)'"
        )
    else:
        zp = (
            f"zoompan=z='min(zoom+0.0008,1.14)':"
            f"x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'"
        )
    return f"{pre}{zp}:d={frames}:s={width}x{height}:fps={fps},format=yuv420p"


def render_final_video(
    scenes: List[Dict[str, Any]],
    mission_dir: str,
    aspect_ratio: str = "9:16",
    burn_subtitles: bool = True,
) -> Dict[str, Any]:
    """Assemble Google Flow MP4 clips and/or clean images + Edge-TTS MP3s + subtitles into final_video.mp4."""
    ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()
    if not ffmpeg_exe or not os.path.isfile(ffmpeg_exe):
        return {"ok": False, "error": "FFmpeg binary not available from imageio-ffmpeg."}

    is_landscape = (aspect_ratio or "").strip() == "16:9"
    width, height = (1280, 720) if is_landscape else (720, 1280)
    fps = 25

    os.makedirs(mission_dir, exist_ok=True)
    segment_names: List[str] = []
    warnings: List[str] = []

    try:
        for idx, scene in enumerate(scenes, start=1):
            scene_num = int(scene.get("scene_number", idx))
            duration = max(1.2, float(scene.get("duration_sec", 4.5)))
            vid_name = _resolve_scene_video(mission_dir, scene_num)
            img_name = _resolve_scene_image(mission_dir, scene_num)
            aud_name = _resolve_scene_audio(mission_dir, scene_num)
            seg_name = f"_seg_{scene_num}.mp4"
            frames = max(30, int(round(duration * fps)))

            cmd: List[str] = [ffmpeg_exe, "-y"]

            if vid_name:
                cmd.extend(["-stream_loop", "-1", "-t", f"{duration:.2f}", "-i", vid_name])
                vf_filter = (
                    f"scale={width}:{height}:force_original_aspect_ratio=increase,"
                    f"crop={width}:{height},fps={fps},format=yuv420p"
                )
            elif img_name:
                cmd.extend(["-loop", "1", "-t", f"{duration:.2f}", "-i", img_name])
                camera_motion = str(scene.get("camera_motion") or ("zoom_in" if idx % 2 == 1 else "punch_in"))
                vf_filter = _build_motion_vf(camera_motion, frames, width, height, fps)
            else:
                warnings.append(f"Cảnh #{scene_num}: Thiếu video/ảnh, dùng nền tạm.")
                cmd.extend(["-f", "lavfi", "-t", f"{duration:.2f}", "-i", f"color=c=0x1e293b:s={width}x{height}:r={fps}"])
                vf_filter = "format=yuv420p"

            if aud_name:
                cmd.extend(["-i", aud_name])
                af_filter = (
                    "highpass=f=80,"
                    "acompressor=threshold=-24dB:ratio=3:attack=5:release=120,"
                    "alimiter=limit=0.9,"
                    "loudnorm=I=-14:TP=-1.5:LRA=11"
                )
            else:
                cmd.extend(["-f", "lavfi", "-t", f"{duration:.2f}", "-i", "anullsrc=channel_layout=stereo:sample_rate=44100"])
                af_filter = None

            cmd.extend([
                "-map", "0:v:0",
                "-map", "1:a:0",
                "-vf", vf_filter,
            ])
            if af_filter:
                cmd.extend(["-af", af_filter])
            cmd.extend([
                "-c:v", "libx264",
                "-preset", "veryfast",
                "-crf", "23",
                "-c:a", "aac",
                "-b:a", "128k",
                "-ar", "44100",
                "-ac", "2",
                "-t", f"{duration:.2f}",
                "-shortest",
                seg_name,
            ])

            proc = subprocess.run(cmd, cwd=mission_dir, capture_output=True, text=True, timeout=120)
            if proc.returncode != 0:
                return {"ok": False, "error": f"FFmpeg scene {scene_num} failed: {proc.stderr[-500:]}"}
            segment_names.append(seg_name)

        if not segment_names:
            return {"ok": False, "error": "Không có phân cảnh nào để render video."}

        concat_list_name = "_concat_list.txt"
        with open(os.path.join(mission_dir, concat_list_name), "w", encoding="utf-8") as f:
            for seg in segment_names:
                f.write(f"file '{seg}'\n")

        raw_merged = "_merged_raw.mp4"
        concat_proc = subprocess.run(
            [
                ffmpeg_exe, "-y",
                "-f", "concat", "-safe", "0",
                "-i", concat_list_name,
                "-c", "copy",
                raw_merged,
            ],
            cwd=mission_dir,
            capture_output=True,
            text=True,
            timeout=120,
        )
        if concat_proc.returncode != 0:
            return {"ok": False, "error": f"FFmpeg concat failed: {concat_proc.stderr[-500:]}"}

        final_name = "final_video.mp4"
        final_path = os.path.join(mission_dir, final_name)
        srt_path = os.path.join(mission_dir, "subtitles.srt")

        burned = False
        if burn_subtitles and os.path.isfile(srt_path) and os.path.getsize(srt_path) > 0:
            sub_style = (
                "FontName=Arial,FontSize=15,Bold=1,PrimaryColour=&H00FFFFFF,"
                "OutlineColour=&H00000000,BackColour=&H00000000,BorderStyle=1,Outline=2.5,Shadow=1,MarginV=42"
            )
            sub_proc = subprocess.run(
                [
                    ffmpeg_exe, "-y",
                    "-i", raw_merged,
                    "-vf", f"subtitles=subtitles.srt:force_style='{sub_style}'",
                    "-c:v", "libx264", "-preset", "veryfast", "-crf", "22",
                    "-c:a", "copy",
                    "-movflags", "+faststart",
                    final_name,
                ],
                cwd=mission_dir,
                capture_output=True,
                text=True,
                timeout=180,
            )
            if sub_proc.returncode == 0 and os.path.isfile(final_path):
                burned = True
            else:
                warnings.append("Không thể burn phụ đề cứng trên FFmpeg, đã xuất bản video sạch kèm file .srt rời.")

        if not burned:
            faststart_proc = subprocess.run(
                [
                    ffmpeg_exe, "-y",
                    "-i", raw_merged,
                    "-c", "copy",
                    "-movflags", "+faststart",
                    final_name,
                ],
                cwd=mission_dir,
                capture_output=True,
                text=True,
                timeout=120,
            )
            if faststart_proc.returncode != 0:
                os.replace(os.path.join(mission_dir, raw_merged), final_path)

        return {
            "ok": os.path.isfile(final_path),
            "video_file": final_name,
            "resolution": f"{width}x{height}",
            "burned_subtitles": burned,
            "warnings": warnings,
            "size_bytes": os.path.getsize(final_path) if os.path.isfile(final_path) else 0,
        }
    finally:
        for tmp in [*segment_names, "_concat_list.txt", "_merged_raw.mp4"]:
            p = os.path.join(mission_dir, tmp)
            if os.path.isfile(p):
                try:
                    os.remove(p)
                except OSError:
                    pass
