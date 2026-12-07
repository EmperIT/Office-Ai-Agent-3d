from typing import Optional
from core.gemini_client import (
    build_generate_config,
    call_gemini_smart,
    extract_tokens,
    save_artifact_file,
)


def run_dev_agent(
    user_prompt: str,
    web_goal: str = "",
    market_brief: str = "",
    storyboard_summary: str = "",
    model_name: str = "gemini-4-hydrogen",
    thinking_level: str = "HIGH",
    mission_id: Optional[str] = None,
) -> tuple[str, int, int]:
    """Commercial Solutions & Fullstack Web Dev Agent."""
    sys_instruct = (
        "You are a Senior Fullstack Developer building commercial web solutions. "
        "Build a complete modern dark-mode Landing Page / Web App in a single self-contained index.html "
        "(HTML, Tailwind CSS CDN, and JS). Return ONLY raw HTML starting with <!DOCTYPE html>."
    )
    parts = [f"Request: {user_prompt}"]
    if web_goal:
        parts.append(f"Web Goal: {web_goal}")
    if market_brief:
        parts.append(f"Market Brief:\n{market_brief}")
    if storyboard_summary:
        parts.append(f"Video Highlights:\n{storyboard_summary}")
    prompt = "\n\n".join(parts)

    config = build_generate_config(
        system_instruction=sys_instruct,
        thinking_level=thinking_level,
        temperature=0.2,
    )
    response = call_gemini_smart(model_name, prompt, config)
    clean_code = (response.text or "").replace("```html", "").replace("```", "").strip()
    in_tok, out_tok = extract_tokens(response)
    save_artifact_file("index.html", clean_code, mission_id=mission_id)
    return clean_code, in_tok, out_tok
