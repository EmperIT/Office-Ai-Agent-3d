from typing import Any, Dict, Optional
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
    style_kit: Optional[Dict[str, Any]] = None,
) -> tuple[str, int, int]:
    kit_name = (style_kit or {}).get("name", "Default Video Style")
    aspect_ratio = (style_kit or {}).get("aspect_ratio", "9:16")
    tts_voice = (style_kit or {}).get("tts_voice", "vi-VN-NamMinhNeural")

    sys_instruct = (
        "You are the AI Production Coordinator & Smart Router of a Commercial Video Studio. "
        "Analyze the user request and return ONLY pure JSON with 5 fields:\n"
        '1. "pipeline": ordered non-empty list choosing ONLY needed stages from '
        '["rnd_research", "media_storyboard", "voice_production", "visual_production", "video_assembly", "qa_publish"]. '
        'Normally include all 6 stages for a full video production; omit "rnd_research" ONLY if the user already provided a detailed scene-by-scene script.\n'
        '2. "research_focus": concise 1-sentence brief for Strategy/R&D ("" if omitted).\n'
        '3. "video_angle": concise 1-sentence creative & monetization angle for Media Director.\n'
        '4. "hook_strategy": 1-sentence rule for the opening 3 seconds.\n'
        '5. "target_platform": e.g. "TikTok / YouTube Shorts (9:16)" or "YouTube (16:9)".'
    )
    prompt = (
        f"User Directive: {user_prompt}\n"
        f"Active Style Kit: {kit_name} | Aspect Ratio: {aspect_ratio} | Voice: {tts_voice}"
    )
    config = build_generate_config(
        system_instruction=sys_instruct,
        thinking_level=thinking_level,
        temperature=0.2,
        response_mime_type="application/json",
    )
    response = call_gemini_smart(model_name, prompt, config)
    in_tok, out_tok = extract_tokens(response)
    text = response.text or "{}"
    save_artifact_file("project_plan.json", text, mission_id=mission_id)
    return text, in_tok, out_tok
