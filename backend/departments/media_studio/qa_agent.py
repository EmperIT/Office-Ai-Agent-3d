import json
import os
from typing import Any, Dict, List, Optional

from core.gemini_client import (
    build_generate_config,
    call_gemini_smart,
    extract_tokens,
    save_artifact_file,
)


def evaluate_video_assets(mission_dir: str, scenes: List[Dict[str, Any]]) -> tuple[int, List[str]]:
    """Run deterministic QA checks on voice, clean images, SRT, CapCut draft, and final MP4."""
    warnings: List[str] = []
    score = 100

    if not scenes:
        return 20, ["Không tìm thấy phân cảnh nào trong storyboard.json."]

    missing_visuals = 0
    missing_voices = 0
    for idx, s in enumerate(scenes, start=1):
        s_num = int(s.get("scene_number", idx))
        has_video_clip = os.path.isfile(os.path.join(mission_dir, f"scene_{s_num}.mp4"))
        has_clean_img = os.path.isfile(os.path.join(mission_dir, f"scene_{s_num}_clean.png"))
        if not (has_video_clip or has_clean_img):
            missing_visuals += 1
        if not os.path.isfile(os.path.join(mission_dir, f"scene_{s_num}_voice.mp3")):
            missing_voices += 1

    if missing_visuals > 0:
        warnings.append(f"Thiếu {missing_visuals}/{len(scenes)} hình ảnh hoặc video cảnh (scene_*.mp4 / scene_*_clean.png).")
        score -= min(30, missing_visuals * 8)

    if missing_voices > 0:
        warnings.append(f"Thiếu {missing_voices}/{len(scenes)} file giọng đọc (scene_*_voice.mp3).")
        score -= min(25, missing_voices * 7)

    if not os.path.isfile(os.path.join(mission_dir, "subtitles.srt")):
        warnings.append("Thiếu file phụ đề subtitles.srt.")
        score -= 10

    if not os.path.isfile(os.path.join(mission_dir, "capcut_draft", "draft_content.json")):
        warnings.append("Chưa tạo được thư mục CapCut Draft.")
        score -= 10

    mp4_path = os.path.join(mission_dir, "final_video.mp4")
    if not os.path.isfile(mp4_path) or os.path.getsize(mp4_path) < 1024:
        warnings.append("Chưa render được file final_video.mp4 hoàn chỉnh.")
        score -= 20

    total_words = sum(len(str(s.get("voiceover_vi", "")).split()) for s in scenes if isinstance(s, dict))
    total_dur = sum(max(0.5, float(s.get("duration_sec", 4.0) or 4.0)) for s in scenes if isinstance(s, dict))
    if total_dur > 0:
        wpm = (total_words / total_dur) * 60.0
        if wpm > 220:
            warnings.append(f"Nhịp đọc hơi gấp ({int(wpm)} từ/phút > 220), nên giảm bớt từ để khán giả dễ theo dõi.")
            score -= 5

    first_dur = float(scenes[0].get("duration_sec", 0) or 0) if isinstance(scenes[0], dict) else 0
    if first_dur > 13.0:
        warnings.append(f"Cảnh #1 (Hook) dài {first_dur:.1f}s (> 13s); nên giữ Hook gọn trong 4–9s để tăng tỷ lệ giữ chân.")
        score -= 5

    return max(0, score), warnings


def run_qa_publisher_agent(
    user_prompt: str,
    storyboard_json: str,
    mission_dir: str,
    style_kit: Optional[Dict[str, Any]] = None,
    model_name: str = "gemini-4-hydrogen",
    thinking_level: str = "LOW",
    mission_id: Optional[str] = None,
) -> tuple[str, int, List[str], int, int]:
    """Audit rendered video assets and generate SEO Publishing Package (publish_package.md)."""
    try:
        parsed = json.loads((storyboard_json or "").strip())
        scenes = parsed.get("scenes", []) if isinstance(parsed, dict) else (parsed if isinstance(parsed, list) else [])
    except Exception:
        scenes = []

    qa_score, warnings = evaluate_video_assets(mission_dir, scenes)
    kit = style_kit or {}

    voiceover_summary = "\n".join(
        f"- Cảnh {s.get('scene_number', '?')} ({s.get('duration_sec', '?')}s): {s.get('voiceover_vi', '')}"
        for s in scenes
        if isinstance(s, dict)
    )

    sys_instruct = (
        "You are a Video QA Reviewer & Social Publishing Strategist (inspired by multi-agent film review). "
        "Evaluate the storyboard and assets across 4 axes: Adherence to brief, Hook & Pacing variety, "
        "Visual/Audio quality (-14 LUFS & clean framing), and Watchability. "
        "Generate a concise Vietnamese Markdown publishing kit (<360 words) with:\n"
        "1) **Đánh giá nhanh 4 trục (Hook 3s / Nhịp cắt / Âm-Hình / Giữ chân)** (1-2 dòng + điểm yếu cụ thể nếu có)\n"
        "2) **3 Tiêu đề Viral** (TikTok / YouTube Shorts / Reels)\n"
        "3) **Caption & Mô tả chuẩn SEO** + **6-8 Hashtags**\n"
        "4) **Text Thumbnail đề xuất** (3-5 từ nổi bật)."
    )
    prompt = (
        f"Directive: {user_prompt}\n"
        f"Channel Style: {kit.get('name', 'Default')} ({kit.get('aspect_ratio', '9:16')})\n"
        f"QA Score: {qa_score}/100\n"
        f"Technical Warnings: {warnings or ['Không có cảnh báo kỹ thuật']}\n"
        f"Script:\n{voiceover_summary}"
    )

    config = build_generate_config(
        system_instruction=sys_instruct,
        thinking_level=thinking_level,
        temperature=0.5,
    )
    response = call_gemini_smart(model_name, prompt, config)
    in_tok, out_tok = extract_tokens(response)
    seo_body = (response.text or "").strip()

    warn_block = (
        "\n".join(f"- ⚠️ {w}" for w in warnings)
        if warnings
        else "- ✅ Toàn bộ ảnh, giọng đọc, phụ đề, CapCut Draft và MP4 đều hợp lệ."
    )
    full_md = (
        f"# 📦 Hồ sơ Kiểm duyệt QA & Đăng bài\n\n"
        f"**Điểm kỹ thuật QA:** `{qa_score}/100`  \n"
        f"**Phong cách kênh:** {kit.get('name', 'Default')} (`{kit.get('aspect_ratio', '9:16')}`)\n\n"
        f"### 🔍 Kiểm tra tài nguyên sản xuất\n{warn_block}\n\n---\n\n{seo_body}\n"
    )
    save_artifact_file("publish_package.md", full_md, mission_id=mission_id)
    return full_md, qa_score, warnings, in_tok, out_tok
