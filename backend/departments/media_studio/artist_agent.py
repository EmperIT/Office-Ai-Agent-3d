import base64
from typing import Optional
from google.genai import types
from core.gemini_client import (
    client,
    extract_tokens,
    save_binary_artifact_file,
)

IMAGE_FALLBACK_MODELS = ["gemini-2.5-flash-image", "imagen-3.0-generate-002"]


def _extract_image_bytes(response) -> Optional[bytes]:
    candidates = getattr(response, "candidates", None) or []
    for cand in candidates:
        content = getattr(cand, "content", None)
        parts = getattr(content, "parts", None) or []
        for part in parts:
            inline = getattr(part, "inline_data", None)
            if inline and getattr(inline, "data", None):
                raw = inline.data
                return base64.b64decode(raw) if isinstance(raw, str) else bytes(raw)
    return None


def run_image_artist_agent(
    visual_prompt: str,
    scene_number: int,
    model_name: str = "gemini-2.5-flash-image",
    mission_id: Optional[str] = None,
) -> tuple[Optional[str], int, int]:
    """Generate raw scene image scene_{n}_raw.png with automatic image-model fallback."""
    if not (visual_prompt or "").strip():
        return None, 0, 0

    clean_model = model_name.split(" ")[0].strip()
    candidates = [clean_model] + [m for m in IMAGE_FALLBACK_MODELS if m != clean_model]
    filename = f"scene_{scene_number}_raw.png"

    for candidate in candidates:
        try:
            if candidate.startswith("imagen-"):
                resp = client.models.generate_images(
                    model=candidate,
                    prompt=visual_prompt,
                    config=types.GenerateImagesConfig(
                        number_of_images=1,
                        aspect_ratio="9:16",
                        output_mime_type="image/png",
                    ),
                )
                generated = getattr(resp, "generated_images", None) or []
                if generated and getattr(generated[0], "image", None) and generated[0].image.image_bytes:
                    save_binary_artifact_file(filename, generated[0].image.image_bytes, mission_id=mission_id)
                    return filename, 0, 0
            else:
                resp = client.models.generate_content(
                    model=candidate,
                    contents=visual_prompt,
                    config=types.GenerateContentConfig(
                        response_modalities=["IMAGE"],
                    ),
                )
                img_bytes = _extract_image_bytes(resp)
                if img_bytes:
                    save_binary_artifact_file(filename, img_bytes, mission_id=mission_id)
                    in_tok, out_tok = extract_tokens(resp)
                    return filename, in_tok, out_tok
        except Exception as e:
            print(f"[Visual Artist] Image generation failed on {candidate} (scene {scene_number}): {e}")

    return None, 0, 0
