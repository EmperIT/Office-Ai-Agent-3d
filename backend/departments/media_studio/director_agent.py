from typing import Optional
from core.gemini_client import (
    build_generate_config,
    call_gemini_smart,
    extract_tokens,
    save_artifact_file,
)


def run_media_agent(
    user_prompt: str,
    video_angle: str = "",
    market_brief: str = "",
    model_name: str = "gemini-4-hydrogen",
    thinking_level: str = "MEDIUM",
    mission_id: Optional[str] = None,
) -> tuple[str, int, int]:
    sys_instruct = (
        "You are an AI Video Director. Write a 60s video storyboard (4-5 scenes) as pure JSON "
        'with top-level key "scenes". Each item in "scenes" must contain: '
        '"scene_number" (int), "duration_sec" (int, total ~60), '
        '"visual_prompt" (concise English cinematic prompt), '
        '"voiceover_vi" (natural Vietnamese voiceover).'
    )
    parts = [f"Request: {user_prompt}"]
    if video_angle:
        parts.append(f"Video Angle: {video_angle}")
    if market_brief:
        parts.append(f"Market Brief:\n{market_brief}")
    prompt = "\n\n".join(parts)

    config = build_generate_config(
        system_instruction=sys_instruct,
        thinking_level=thinking_level,
        temperature=0.7,
        response_mime_type="application/json",
    )
    response = call_gemini_smart(model_name, prompt, config)
    in_tok, out_tok = extract_tokens(response)
    text = response.text or '{"scenes": []}'
    save_artifact_file("storyboard.json", text, mission_id=mission_id)
    return text, in_tok, out_tok
