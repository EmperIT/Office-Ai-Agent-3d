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
        "You are the Master Coordinator (Tổng Điều Phối) of a 2-Floor AI Virtual Office:\n"
        "- Floor 1 ('video_floor'): Commercial Video Production Studio (Strategy R&D -> Script & Style -> Edge-TTS Voice -> Visual Artist -> MP4 & CapCut Draft -> QA SEO).\n"
        "- Floor 2 ('dev_floor'): Software & Automation Tool Engineering Studio (builds automation tools, web apps, plugins, scripts).\n\n"
        "Analyze the Founder's directive and propose an executive coordination plan so the Founder can discuss & approve before any floor starts work.\n"
        "Return ONLY pure JSON with these exact keys:\n"
        '1. "target_floors": non-empty array choosing from ["video_floor", "dev_floor"].\n'
        '2. "coordination_summary_vi": clear 2-4 sentence Vietnamese explanation telling the Founder which floor(s) you propose to assign, why, and what each floor will deliver.\n'
        '3. "pipeline": ordered array for Floor 1 video stages if video_floor is included, from ["rnd_research", "media_storyboard", "parallel_production", "video_assembly", "qa_publish"] (empty [] if video_floor is NOT selected).\n'
        '4. "research_focus": concise 1-sentence brief for Floor 1 R&D ("" if omitted).\n'
        '5. "video_angle": concise 1-sentence creative & monetization brief for Floor 1 Media Director ("" if video_floor not selected).\n'
        '6. "hook_strategy": 1-sentence opening 3s hook guidance ("" if video_floor not selected).\n'
        '7. "target_platform": e.g. "TikTok / YouTube Shorts (9:16)" ("" if video_floor not selected).\n'
        '8. "dev_brief": concise 1-3 sentence technical deliverable brief for Floor 2 Dev Team ("" if dev_floor is NOT selected).'
    )
    prompt = (
        f"Founder Directive: {user_prompt}\n"
        f"Active Floor 1 Style Kit: {kit_name} | Aspect Ratio: {aspect_ratio} | Voice: {tts_voice}"
    )
    config = build_generate_config(
        system_instruction=sys_instruct,
        thinking_level=thinking_level,
        temperature=0.25,
        response_mime_type="application/json",
    )
    response = call_gemini_smart(model_name, prompt, config)
    in_tok, out_tok = extract_tokens(response)
    text = response.text or "{}"
    save_artifact_file("project_plan.json", text, mission_id=mission_id)
    return text, in_tok, out_tok


def run_ceo_discuss_agent(
    user_prompt: str,
    current_plan_json: str,
    user_feedback: str,
    model_name: str = "gemini-4-hydrogen",
    thinking_level: str = "MINIMAL",
    mission_id: Optional[str] = None,
    style_kit: Optional[Dict[str, Any]] = None,
) -> tuple[str, int, int]:
    """Revise the Master Dispatch plan based on the Founder's interactive feedback."""
    kit_name = (style_kit or {}).get("name", "Default Video Style")
    sys_instruct = (
        "You are the Master Coordinator (Tổng Điều Phối) discussing the coordination plan with the Founder. "
        "Update the existing JSON plan strictly according to the Founder's feedback.\n"
        "Preserve the exact JSON schema: "
        '"target_floors" (from ["video_floor", "dev_floor"]), "coordination_summary_vi" (Vietnamese reply addressing their feedback and summarizing the revised plan), '
        '"pipeline", "research_focus", "video_angle", "hook_strategy", "target_platform", "dev_brief".\n'
        "Return ONLY valid pure JSON."
    )
    prompt = (
        f"Original Directive: {user_prompt}\n"
        f"Style Kit: {kit_name}\n\n"
        f"Current Plan JSON:\n{current_plan_json}\n\n"
        f"Founder Feedback / Adjustment Request:\n{user_feedback}"
    )
    config = build_generate_config(
        system_instruction=sys_instruct,
        thinking_level=thinking_level,
        temperature=0.25,
        response_mime_type="application/json",
    )
    response = call_gemini_smart(model_name, prompt, config)
    in_tok, out_tok = extract_tokens(response)
    text = response.text or current_plan_json
    save_artifact_file("project_plan.json", text, mission_id=mission_id)
    return text, in_tok, out_tok
