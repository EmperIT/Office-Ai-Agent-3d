from typing import Any, Dict, Optional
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
    style_kit: Optional[Dict[str, Any]] = None,
) -> tuple[str, int, int]:
    kit = style_kit or {}
    tone = kit.get("tone_of_voice", "Tự nhiên, súc tích, dễ nghe.")
    visual_style = kit.get("visual_style", "Cinematic crisp visual, consistent style, no text overlay")
    aspect_ratio = kit.get("aspect_ratio", "9:16")
    hook_rule = kit.get("hook_rule", "Mở đầu bằng hook ấn tượng trong 3 giây đầu.")
    cta_template = kit.get("cta_template", "Hãy follow kênh để xem thêm nội dung hữu ích.")

    sys_instruct = (
        "You are an AI Video Creative Director applying professional short-form editing rules "
        "(3-second hook discipline, narrative arc Hook -> Problem -> Solution/Proof -> CTA, "
        "and pacing variety — never repeat the same energy or framing across 3 consecutive scenes). "
        "Write a high-retention ~35-55s video storyboard (4-6 scenes) "
        'as pure JSON with top-level keys "style_bible" (1 concise English sentence locking character/palette consistency) '
        'and "scenes" (array). Each item in "scenes" MUST contain:\n'
        '- "scene_number" (int, starting at 1)\n'
        '- "duration_sec" (number, estimated speaking seconds: Scene 1 hook 4-8s, other scenes 6-11s)\n'
        '- "media_type" ("video" or "image"): use "video" ONLY for 1-2 high-impact hook/action scenes needing real dynamic motion (e.g. Scene 1), and "image" for simpler scenes (rendered with kinetic camera motion to save Google Flow credits)\n'
        '- "camera_motion" (one of: "zoom_in", "punch_in", "zoom_out", "pan_left", "pan_right"): vary camera motion across adjacent scenes (use "zoom_in" or "punch_in" for emphasis beats)\n'
        '- "visual_prompt" (concise English cinematic prompt aligned with style_bible, NO text/letters inside image/video)\n'
        '- "voiceover_vi" (natural, punchy spoken Vietnamese script 14-26 words per scene matching the channel tone; Scene 1 MUST follow the Hook Rule in 3s, last scene MUST end with CTA).'
    )

    parts = [
        f"Request: {user_prompt}",
        f"Channel Style Kit: {kit.get('name', 'Default')} ({aspect_ratio})",
        f"Tone of Voice: {tone}",
        f"Visual Style Rule: {visual_style}",
        f"Hook Rule (Scene 1): {hook_rule}",
        f"CTA Guidance (Final Scene): {cta_template}",
    ]
    if video_angle:
        parts.append(f"Video Angle: {video_angle}")
    if market_brief:
        parts.append(f"Strategy Brief:\n{market_brief}")
    prompt = "\n\n".join(parts)

    config = build_generate_config(
        system_instruction=sys_instruct,
        thinking_level=thinking_level,
        temperature=0.65,
        response_mime_type="application/json",
    )
    response = call_gemini_smart(model_name, prompt, config)
    in_tok, out_tok = extract_tokens(response)
    text = response.text or '{"style_bible": "", "scenes": []}'
    save_artifact_file("storyboard.json", text, mission_id=mission_id)
    return text, in_tok, out_tok
