import json
from typing import Any, Dict, List, Optional

from core.gemini_client import (
    build_generate_config,
    call_gemini_smart,
    extract_tokens,
    save_artifact_file,
)


def run_capcut_instruction_agent(
    instruction: str,
    current_spec: Dict[str, Any],
    scenes: List[Dict[str, Any]],
    model_name: str = "gemini-4-hydrogen",
    thinking_level: str = "LOW",
    mission_id: Optional[str] = None,
) -> tuple[Dict[str, Any], str, int, int]:
    """Translate a natural-language Vietnamese/English edit request into CapCut PC project spec."""
    sys_instruct = (
        "You are a dedicated CapCut PC Draft Specialist Agent (Chuyên viên CapCut PC). "
        "Your ONLY job is to translate the user's editing instruction into a JSON patch over "
        "the CapCut project edit spec, applying short-form pacing, keyframes, BGM ducking, and crisp captions. "
        "Return pure JSON with:\n"
        '- "summary_vi": 1 concise Vietnamese sentence summarizing what changed in CapCut PC.\n'
        '- "bgm_enabled": boolean\n'
        '- "bgm_volume": float (0.0 to 1.0; keep 0.10-0.22 when voiceover plays)\n'
        '- "voice_volume": float (0.5 to 2.0)\n'
        '- "subtitle_color": hex color string (e.g. "#FFFFFF", "#FFE14A", "#38BDF8")\n'
        '- "subtitle_size": float (5.0 to 12.0)\n'
        '- "subtitle_y": float (-0.95 bottom to 0.95 top; default -0.74)\n'
        '- "default_zoom_intensity": float (1.02 to 1.45)\n'
        '- "scene_overrides": object keyed by scene number string ("1", "2", ...), each value may contain:\n'
        '    {"camera_motion": "zoom_in|punch_in|zoom_out|pan_left|pan_right", '
        '"zoom_intensity": float, "speed": float, "duration_sec": float}\n'
        "Preserve untouched fields from current_spec."
    )

    scene_brief = [
        {
            "scene_number": s.get("scene_number"),
            "duration_sec": s.get("duration_sec"),
            "camera_motion": s.get("camera_motion"),
            "voiceover_vi": s.get("voiceover_vi", "")[:80],
        }
        for s in scenes
    ]
    prompt = (
        f"User CapCut Edit Instruction: {instruction}\n\n"
        f"Current CapCut Spec:\n{json.dumps(current_spec, ensure_ascii=False, indent=2)}\n\n"
        f"Current Storyboard Scenes:\n{json.dumps(scene_brief, ensure_ascii=False, indent=2)}"
    )

    config = build_generate_config(
        system_instruction=sys_instruct,
        thinking_level=thinking_level,
        temperature=0.3,
        response_mime_type="application/json",
    )
    response = call_gemini_smart(model_name, prompt, config)
    in_tok, out_tok = extract_tokens(response)

    updated = dict(current_spec)
    summary_vi = f"Đã cập nhật cấu hình CapCut theo yêu cầu: {instruction}"
    raw_text = (response.text or "").strip()
    try:
        parsed = json.loads(raw_text)
        if isinstance(parsed, dict):
            summary_vi = str(parsed.pop("summary_vi", summary_vi)).strip() or summary_vi
            for k in (
                "bgm_enabled",
                "bgm_volume",
                "voice_volume",
                "subtitle_color",
                "subtitle_size",
                "subtitle_y",
                "default_zoom_intensity",
            ):
                if k in parsed and parsed[k] is not None:
                    updated[k] = parsed[k]
            if isinstance(parsed.get("scene_overrides"), dict):
                merged_ov = dict(updated.get("scene_overrides") or {})
                for sk, sv in parsed["scene_overrides"].items():
                    if isinstance(sv, dict):
                        prev_s = dict(merged_ov.get(str(sk)) or {})
                        prev_s.update(sv)
                        merged_ov[str(sk)] = prev_s
                updated["scene_overrides"] = merged_ov
    except Exception:
        pass

    updated["last_instruction"] = instruction
    updated["status"] = "DRAFT"
    save_artifact_file(
        "capcut_edit_spec.json",
        json.dumps(updated, ensure_ascii=False, indent=2),
        mission_id=mission_id,
    )
    return updated, summary_vi, in_tok, out_tok
