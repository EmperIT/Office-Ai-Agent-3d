import os
from dotenv import load_dotenv
from google import genai

load_dotenv()
client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))

print("=== DANH SÁCH MODEL HỖ TRỢ TẠO NỘI DUNG ===")
for m in client.models.list():
    # Chỉ lọc các model hỗ trợ sinh văn bản/code (generateContent)
    if "generateContent" in (m.supported_actions or []):
        print(f"- {m.name.replace('models/', '')}  ({m.display_name})")