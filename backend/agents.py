import os
import json
import time
from dotenv import load_dotenv
from google import genai
from google.genai import types

load_dotenv(os.path.join(os.path.dirname(__file__), ".env"))

# Khởi tạo client Gemini chính thức
api_key = os.getenv("GEMINI_API_KEY")
if not api_key:
    raise RuntimeError("Thiếu GEMINI_API_KEY trong backend/.env")
client = genai.Client(api_key=api_key)

ARTIFACTS_DIR = os.path.join(os.path.dirname(__file__), "artifacts")
os.makedirs(ARTIFACTS_DIR, exist_ok=True)

def save_artifact_file(filename: str, content: str):
    with open(os.path.join(ARTIFACTS_DIR, filename), "w", encoding="utf-8") as f:
        f.write(content)

def extract_tokens(response) -> tuple[int, int]:
    usage = getattr(response, "usage_metadata", None)
    if not usage:
        return 0, 0
    return (usage.prompt_token_count or 0), (usage.candidates_token_count or 0)

FALLBACK_MODELS = ["gemini-3.5-flash-lite", "gemini-3.8-flash", "gemini-3.7-flash"]

def call_gemini_smart(model_name: str, contents: str, config: types.GenerateContentConfig):
    clean_model = model_name.split(" ")[0].strip()
    candidates = [clean_model] + [m for m in FALLBACK_MODELS if m != clean_model]
    last_err = None

    for candidate in candidates:
        for attempt in range(3):
            try:
                return client.models.generate_content(model=candidate, contents=contents, config=config)
            except Exception as e:
                last_err = e
                err_str = str(e)
                is_transient = any(code in err_str for code in ("503", "UNAVAILABLE", "504", "DEADLINE_EXCEEDED", "429", "RESOURCE_EXHAUSTED"))
                if is_transient and attempt < 2:
                    wait_sec = 2 * (attempt + 1)
                    print(f"[Retry] {candidate} gặp lỗi tạm thời, đợi {wait_sec}s thử lại (lần {attempt + 1}/2)...")
                    time.sleep(wait_sec)
                    continue
                print(f"[Auto-Fallback] Model {candidate} gặp lỗi ({e}), chuyển model tiếp theo...")
                break

    raise last_err

def run_ceo_agent(user_prompt: str, model_name: str = "gemini-3.5-flash-lite") -> tuple[str, int, int]:
    sys_instruct = (
        "Bạn là Giám đốc điều hành (CEO) của một Studio AI. "
        "Phân tích yêu cầu và xuất ra kế hoạch hành động ngắn gọn dạng JSON gồm 3 trường: "
        "'research_focus', 'video_angle', 'web_goal'. Chỉ trả về JSON thuần."
    )
    response = call_gemini_smart(
        model_name,
        user_prompt,
        types.GenerateContentConfig(system_instruction=sys_instruct, response_mime_type="application/json", temperature=0.3)
    )
    in_tok, out_tok = extract_tokens(response)
    text = response.text or ""
    save_artifact_file("project_plan.json", text)
    return text, in_tok, out_tok

def run_rnd_agent(user_prompt: str, project_plan: str, model_name: str = "gemini-3.8-flash") -> tuple[str, int, int]:
    sys_instruct = (
        "Bạn là Chuyên gia Nghiên cứu Thị trường & Xu hướng. Hãy dùng Google Search tìm thông tin mới nhất. "
        "QUAN TRỌNG: Cô đọng toàn bộ kết quả thành báo cáo Markdown dưới 450 từ gồm: "
        "1) Bối cảnh/Xu hướng chính, 2) 3 Insight đắt giá, 3) Đề xuất giải pháp."
    )
    prompt = f"Yêu cầu gốc: {user_prompt}\nKế hoạch từ CEO: {project_plan}"
    try:
        response = call_gemini_smart(
            model_name,
            prompt,
            types.GenerateContentConfig(system_instruction=sys_instruct, tools=[{"google_search": {}}], temperature=0.4)
        )
    except Exception as e:
        if "RESOURCE_EXHAUSTED" in str(e) or "429" in str(e):
            print("[R&D Fallback] Google Search Grounding hết quota (429), chạy không kèm Google Search...")
            response = call_gemini_smart(
                model_name,
                prompt,
                types.GenerateContentConfig(system_instruction=sys_instruct, temperature=0.4)
            )
        else:
            raise
    in_tok, out_tok = extract_tokens(response)
    text = response.text or ""
    save_artifact_file("market_brief.md", text)
    return text, in_tok, out_tok

def run_media_agent(market_brief: str, model_name: str = "gemini-3.8-flash") -> tuple[str, int, int]:
    sys_instruct = (
        "Bạn là Đạo diễn Sản xuất Video AI. Dựa trên bản tóm tắt thị trường, viết kịch bản video 60s (4-5 cảnh) dạng JSON. "
        "Mỗi cảnh trong mảng 'scenes' gồm: 'scene_number', 'duration_sec', 'visual_prompt' (tiếng Anh chi tiết), 'voiceover_vi' (tiếng Việt)."
    )
    response = call_gemini_smart(
        model_name,
        f"Hồ sơ nghiên cứu thị trường:\n{market_brief}",
        types.GenerateContentConfig(system_instruction=sys_instruct, response_mime_type="application/json", temperature=0.7)
    )
    in_tok, out_tok = extract_tokens(response)
    text = response.text or ""
    save_artifact_file("storyboard.json", text)
    return text, in_tok, out_tok

def run_dev_agent(user_prompt: str, market_brief: str, approved_storyboard: str, model_name: str = "gemini-4-hydrogen") -> tuple[str, int, int]:
    sys_instruct = (
        "Bạn là Senior Fullstack Developer. Dựa trên yêu cầu gốc và báo cáo thị trường, "
        "hãy code một trang Landing Page / Web App hoàn chỉnh, giao diện Dark Mode hiện đại "
        "(gộp HTML, Tailwind CSS CDN và JS vào 1 file index.html duy nhất). Chỉ trả về mã HTML thuần bắt đầu bằng <!DOCTYPE html>."
    )
    prompt = f"Yêu cầu gốc: {user_prompt}\n\nTóm tắt thị trường:\n{market_brief}\n\nKịch bản:\n{approved_storyboard}"
    response = call_gemini_smart(
        model_name,
        prompt,
        types.GenerateContentConfig(system_instruction=sys_instruct, temperature=0.2)
    )
    clean_code = (response.text or "").replace("```html", "").replace("```", "").strip()
    in_tok, out_tok = extract_tokens(response)
    save_artifact_file("index.html", clean_code)
    return clean_code, in_tok, out_tok