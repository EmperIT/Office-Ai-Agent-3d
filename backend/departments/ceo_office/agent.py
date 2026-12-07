from typing import Optional
from core.gemini_client import (
    build_generate_config,
    call_gemini_smart,
    extract_tokens,
    save_artifact_file,
)


def run_ceo_agent(
    user_prompt: str,
    model_name: str = "gemini-4-hydrogen",
    thinking_level: str = "MINIMAL",
    mission_id: Optional[str] = None,
) -> tuple[str, int, int]:
    sys_instruct = (
        "You are the CEO & Smart Router of an AI Studio. "
        "Analyze the user request and return ONLY pure JSON with 4 fields:\n"
        '1. "pipeline": ordered non-empty list using ONLY needed steps from '
        '["rnd_research", "media_storyboard", "dev_studio"] '
        '(e.g. ["rnd_research", "media_storyboard"] for video-only, '
        '["rnd_research", "dev_studio"] for web-only, or all 3 for full campaign).\n'
        '2. "research_focus": concise 1-sentence brief for R&D ("" if omitted).\n'
        '3. "video_angle": concise 1-sentence brief for Media Director ("" if omitted).\n'
        '4. "web_goal": concise 1-sentence brief for Fullstack Dev ("" if omitted).'
    )
    config = build_generate_config(
        system_instruction=sys_instruct,
        thinking_level=thinking_level,
        temperature=0.2,
        response_mime_type="application/json",
    )
    response = call_gemini_smart(model_name, user_prompt, config)
    in_tok, out_tok = extract_tokens(response)
    text = response.text or "{}"
    save_artifact_file("project_plan.json", text, mission_id=mission_id)
    return text, in_tok, out_tok
