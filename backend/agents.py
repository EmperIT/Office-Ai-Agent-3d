from typing import Optional

from core.gemini_client import (
    ARTIFACTS_DIR,
    ENABLE_GOOGLE_SEARCH,
    FALLBACK_MODELS,
    MISSIONS_DIR,
    VALID_THINKING_LEVELS,
    build_generate_config,
    call_gemini_smart,
    client,
    extract_tokens,
    get_mission_artifacts_dir,
    normalize_thinking_level,
    save_artifact_file,
    save_binary_artifact_file,
)
from departments.ceo_office.agent import run_ceo_agent, run_ceo_discuss_agent
from departments.dev_studio.agent import run_dev_agent
from departments.media_studio.artist_agent import IMAGE_FALLBACK_MODELS, run_image_artist_agent
from departments.media_studio.capcut_agent import run_capcut_instruction_agent
from departments.media_studio.director_agent import run_media_agent
from departments.media_studio.qa_agent import run_qa_publisher_agent
from departments.rnd_lab.agent import run_rnd_agent


def run_patch_agent(
    agent_id: str,
    filename: str,
    current_content: str,
    instruction: str,
    model_name: str = "gemini-4-hydrogen",
    thinking_level: str = "MEDIUM",
    mission_id: Optional[str] = None,
) -> tuple[str, int, int]:
    """Patch a single existing artifact locally using only its current content + user instruction."""
    is_json = filename.endswith(".json")
    is_html = filename.endswith(".html")
    sys_instruct = (
        f"You are {agent_id}. Apply the user's edit instruction to the existing '{filename}' artifact. "
        "Preserve all unaffected sections. "
        + (
            "Return ONLY valid pure JSON."
            if is_json
            else "Return ONLY raw HTML starting with <!DOCTYPE html>."
            if is_html
            else "Return ONLY the updated Markdown document."
        )
    )
    prompt = f"Edit Instruction:\n{instruction}\n\nCurrent {filename}:\n{current_content}"
    config = build_generate_config(
        system_instruction=sys_instruct,
        thinking_level=thinking_level,
        temperature=0.25,
        response_mime_type="application/json" if is_json else None,
    )
    response = call_gemini_smart(model_name, prompt, config)
    text = response.text or current_content
    if is_html:
        text = text.replace("```html", "").replace("```", "").strip()
    in_tok, out_tok = extract_tokens(response)
    save_artifact_file(filename, text, mission_id=mission_id)
    return text, in_tok, out_tok


__all__ = [
    "ARTIFACTS_DIR",
    "ENABLE_GOOGLE_SEARCH",
    "FALLBACK_MODELS",
    "IMAGE_FALLBACK_MODELS",
    "MISSIONS_DIR",
    "VALID_THINKING_LEVELS",
    "build_generate_config",
    "call_gemini_smart",
    "client",
    "extract_tokens",
    "get_mission_artifacts_dir",
    "normalize_thinking_level",
    "run_ceo_agent",
    "run_ceo_discuss_agent",
    "run_dev_agent",
    "run_image_artist_agent",
    "run_media_agent",
    "run_patch_agent",
    "run_qa_publisher_agent",
    "run_rnd_agent",
    "save_artifact_file",
    "save_binary_artifact_file",
]
