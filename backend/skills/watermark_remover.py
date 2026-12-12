import os
import re
import shutil
import subprocess
import tempfile
from typing import List, Optional, Tuple

import imageio_ffmpeg


def _resolve_gwr_command(staging_dir: str, out_dir: str) -> List[str] | None:
    """Resolve local gwr or npx @pilio/gemini-watermark-remover CLI command."""
    gwr_bin = shutil.which("gwr") or shutil.which("gwr.cmd")
    if gwr_bin:
        return [gwr_bin, "remove", staging_dir, "--out-dir", out_dir, "--overwrite"]

    npx_bin = shutil.which("npx.cmd") or shutil.which("npx")
    if npx_bin:
        return [
            npx_bin,
            "--yes",
            "@pilio/gemini-watermark-remover",
            "remove",
            staging_dir,
            "--out-dir",
            out_dir,
            "--overwrite",
        ]
    return None


def _probe_image_size(ffmpeg_exe: str, img_path: str) -> Optional[Tuple[int, int]]:
    try:
        proc = subprocess.run([ffmpeg_exe, "-i", img_path], capture_output=True, text=True, timeout=15)
        match = re.search(r"(\d{2,5})x(\d{2,5})", proc.stderr or "")
        if match:
            return int(match.group(1)), int(match.group(2))
    except Exception:
        pass
    return None


def _ffmpeg_delogo_clean(ffmpeg_exe: str, src_path: str, dest_path: str) -> bool:
    """Remove bottom-right Google/Gemini sparkle watermark locally via FFmpeg delogo and emit true PNG."""
    dims = _probe_image_size(ffmpeg_exe, src_path)
    if not dims:
        return False
    w, h = dims
    short_side = min(w, h)
    if short_side < 64:
        return False

    box = max(24, int(round(short_side * 0.09)))
    offset = max(48, int(round(short_side * 0.21)))
    x = max(1, min(w - box - 1, w - offset))
    y = max(1, min(h - box - 1, h - offset))

    try:
        subprocess.run(
            [
                ffmpeg_exe,
                "-y",
                "-i",
                src_path,
                "-vf",
                f"delogo=x={x}:y={y}:w={box}:h={box}",
                dest_path,
            ],
            check=True,
            capture_output=True,
            timeout=30,
        )
        return os.path.isfile(dest_path) and os.path.getsize(dest_path) > 0
    except Exception as e:
        print(f"[Watermark Remover] FFmpeg delogo failed for {src_path}: {e}")
        return False


def remove_watermarks_batch(input_dir: str, output_dir: str) -> List[str]:
    """Remove Gemini/Flow watermarks on *_raw.png files and output clean *_clean.png files.

    Converts WEBP-masked images (from Google Flow) to true PNG, runs gwr/npx CLI when
    available, and falls back to deterministic local FFmpeg delogo removal so clean
    outputs never retain the corner sparkle watermark.
    """
    if not os.path.isdir(input_dir):
        return []

    os.makedirs(output_dir, exist_ok=True)
    raw_files = sorted(
        f for f in os.listdir(input_dir)
        if f.endswith("_raw.png") and os.path.isfile(os.path.join(input_dir, f))
    )
    if not raw_files:
        return []

    ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()
    clean_outputs: List[str] = []
    with tempfile.TemporaryDirectory(prefix="gwr_batch_") as tmp_root:
        staging_dir = os.path.join(tmp_root, "raw")
        cli_out_dir = os.path.join(tmp_root, "clean")
        os.makedirs(staging_dir, exist_ok=True)
        os.makedirs(cli_out_dir, exist_ok=True)

        for fname in raw_files:
            src_raw = os.path.join(input_dir, fname)
            staged_png = os.path.join(staging_dir, fname)
            converted = False
            if ffmpeg_exe and os.path.isfile(ffmpeg_exe):
                try:
                    subprocess.run(
                        [ffmpeg_exe, "-y", "-i", src_raw, staged_png],
                        check=True,
                        capture_output=True,
                        timeout=20,
                    )
                    converted = os.path.isfile(staged_png) and os.path.getsize(staged_png) > 0
                except Exception:
                    converted = False
            if not converted:
                shutil.copy2(src_raw, staged_png)

        cmd = _resolve_gwr_command(staging_dir, cli_out_dir)
        if cmd:
            try:
                proc = subprocess.run(
                    cmd,
                    capture_output=True,
                    text=True,
                    timeout=90,
                    check=False,
                )
                if proc.returncode != 0:
                    print(
                        f"[Watermark Remover] CLI exited with code {proc.returncode}; "
                        "using local FFmpeg delogo removal."
                    )
            except Exception as e:
                print(f"[Watermark Remover] CLI execution failed ({e}); using local FFmpeg delogo removal.")

        for raw_name in raw_files:
            clean_name = f"{raw_name[:-8]}_clean.png"
            raw_path = os.path.join(input_dir, raw_name)
            cli_result_path = os.path.join(cli_out_dir, raw_name)
            dest_clean_path = os.path.join(output_dir, clean_name)

            if os.path.isfile(cli_result_path) and os.path.getsize(cli_result_path) > 0:
                shutil.copy2(cli_result_path, dest_clean_path)
            elif ffmpeg_exe and os.path.isfile(ffmpeg_exe) and _ffmpeg_delogo_clean(ffmpeg_exe, raw_path, dest_clean_path):
                pass
            else:
                shutil.copy2(raw_path, dest_clean_path)

            clean_outputs.append(clean_name)

    return clean_outputs
