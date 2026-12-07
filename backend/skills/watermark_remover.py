import os
import shutil
import subprocess
import tempfile
from typing import List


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


def remove_watermarks_batch(input_dir: str, output_dir: str) -> List[str]:
    """Run local watermark remover CLI on *_raw.png files and output *_clean.png.

    Falls back to copying raw files as *_clean.png if the CLI is unavailable or
    an image has no detectable watermark, keeping the pipeline resilient.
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

    clean_outputs: List[str] = []
    with tempfile.TemporaryDirectory(prefix="gwr_batch_") as tmp_root:
        staging_dir = os.path.join(tmp_root, "raw")
        cli_out_dir = os.path.join(tmp_root, "clean")
        os.makedirs(staging_dir, exist_ok=True)
        os.makedirs(cli_out_dir, exist_ok=True)

        for fname in raw_files:
            shutil.copy2(os.path.join(input_dir, fname), os.path.join(staging_dir, fname))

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
                        "falling back to raw copies for missing outputs."
                    )
            except Exception as e:
                print(f"[Watermark Remover] CLI execution failed ({e}); falling back to raw copies.")
        else:
            print("[Watermark Remover] Neither gwr nor npx found; falling back to raw copies.")

        for raw_name in raw_files:
            clean_name = f"{raw_name[:-8]}_clean.png"
            raw_path = os.path.join(input_dir, raw_name)
            cli_result_path = os.path.join(cli_out_dir, raw_name)
            dest_clean_path = os.path.join(output_dir, clean_name)

            if os.path.isfile(cli_result_path) and os.path.getsize(cli_result_path) > 0:
                shutil.copy2(cli_result_path, dest_clean_path)
            else:
                shutil.copy2(raw_path, dest_clean_path)

            clean_outputs.append(clean_name)

    return clean_outputs
