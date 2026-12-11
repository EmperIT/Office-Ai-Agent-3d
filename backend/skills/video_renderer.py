import json
import os
import subprocess
from typing import Any, Dict, List, Optional

import imageio_ffmpeg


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


def render_final_video(
    scenes: List[Dict[str, Any]],
    mission_dir: str,
    aspect_ratio: str = "9:16",
    burn_subtitles: bool = True,
) -> Dict[str, Any]:
    """Assemble clean scene images, Edge-TTS MP3s, Ken Burns motion, and subtitles into final_video.mp4."""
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
            img_name = _resolve_scene_image(mission_dir, scene_num)
            aud_name = _resolve_scene_audio(mission_dir, scene_num)
            seg_name = f"_seg_{scene_num}.mp4"
            frames = max(30, int(round(duration * fps)))

            # Subtle Ken Burns slow zoom-in centered on frame
            vf_zoom = (
                f"scale={width * 2}:{height * 2}:force_original_aspect_ratio=increase,"
                f"crop={width * 2}:{height * 2},"
                f"zoompan=z='min(zoom+0.0007,1.12)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'"
                f":d={frames}:s={width}x{height}:fps={fps},format=yuv420p"
            )

            cmd: List[str] = [ffmpeg_exe, "-y"]
            if img_name:
                cmd.extend(["-loop", "1", "-t", f"{duration:.2f}", "-i", img_name])
            else:
                warnings.append(f"Cảnh #{scene_num}: Thiếu ảnh, dùng nền tạm.")
                cmd.extend(["-f", "lavfi", "-t", f"{duration:.2f}", "-i", f"color=c=0x1e293b:s={width}x{height}:r={fps}"])

            if aud_name:
                cmd.extend(["-i", aud_name])
            else:
                cmd.extend(["-f", "lavfi", "-t", f"{duration:.2f}", "-i", "anullsrc=channel_layout=stereo:sample_rate=44100"])

            if img_name:
                cmd.extend(["-vf", vf_zoom])
            else:
                cmd.extend(["-vf", "format=yuv420p"])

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
                "FontName=Arial,FontSize=15,PrimaryColour=&H00FFFFFF,"
                "OutlineColour=&H00000000,BackColour=&H66000000,BorderStyle=3,Outline=1,MarginV=36"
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
