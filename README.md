# AI 3D Virtual Office (Agent HQ)

Hệ thống văn phòng AI 3D đa tác tử (Multi-Agent) xây dựng trên **FastAPI**, **LangGraph**, **Google GenAI SDK (`gemini-4-hydrogen`)** và **React Three Fiber**.

---

## 1. Cấu trúc thư mục

```text
ai-virtual-office/
├── backend/
│   ├── core/                    # Hạ tầng dùng chung (Gemini client, cấu hình, lưu trữ)
│   ├── departments/             # Tách riêng từng phòng ban để phát triển song song
│   │   ├── ceo_office/          # CEO Router (phân tích & định tuyến pipeline)
│   │   ├── rnd_lab/             # Nghiên cứu thị trường (R&D)
│   │   ├── media_studio/        # Xưởng Video AI (Đạo diễn + Họa sĩ AI)
│   │   └── dev_studio/          # Phòng Dev (Giải pháp thương mại & Web)
│   ├── skills/                  # CapCut exporter, Watermark remover, Playwright image gen
│   ├── artifacts/               # Kết quả theo từng mission (đã bỏ qua trong .gitignore)
│   ├── browser_profile/         # Session đăng nhập Google cho Playwright (đã bỏ qua trong .gitignore)
│   ├── main.py                  # FastAPI + WebSocket server
│   ├── orchestrator.py          # LangGraph Dynamic Router & Stateful Patching
│   └── .env                     # Chứa GEMINI_API_KEY
├── frontend/
│   └── src/
│       ├── departments/         # Giao diện tách riêng cho Media Studio & Dev Studio
│       ├── components/          # Layout, 3D Scene (OfficeScene, AgentAvatar, WallMonitor), Modals
│       ├── hooks/               # useOfficeSocket.ts (WebSocket & state)
│       └── types/               # office.ts
└── requirements.txt
```

---

## 2. Yêu cầu môi trường

- **Python** 3.10+
- **Node.js** 18+ (khuyến nghị Node 20+)
- **Gemini API Key** (tạo tại Google AI Studio)

---

## 3. Cài đặt lần đầu

### Bước 1: Cài đặt Backend (Python)
Mở terminal tại thư mục gốc `ai-virtual-office/`:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
playwright install chromium
```

Tạo file `backend/.env` với nội dung:

```env
GEMINI_API_KEY=your_gemini_api_key_here
# Bật true nếu dùng gói trả phí muốn dùng Google Search Grounding:
ENABLE_GOOGLE_SEARCH=false
```

### Bước 2: Đăng nhập Browser Profile cho Họa sĩ AI (chỉ làm 1 lần)
Để `visual_artist` tự động sinh ảnh trên Gemini Web qua Playwright, chạy lệnh sau để đăng nhập Google vào `backend/browser_profile/`:

```powershell
.\.venv\Scripts\python.exe -c "from playwright.sync_api import sync_playwright; p = sync_playwright().start(); ctx = p.chromium.launch_persistent_context('backend/browser_profile', headless=False); page = ctx.pages[0]; page.goto('https://gemini.google.com/app'); input('Dang nhap Google xong thi nhan Enter de dong...'); ctx.close(); p.stop()"
```

*(Nếu chưa đăng nhập hoặc gặp lỗi trình duyệt, hệ thống sẽ tự động fallback sang Local Stable Diffusion / Pollinations.ai).*

### Bước 3: Cài đặt Frontend (React + Vite)

```powershell
cd frontend
npm install
```

---

## 4. Chạy dự án

Mở **2 terminal** song song:

**Terminal 1 — Backend (FastAPI):**
```powershell
.\.venv\Scripts\Activate.ps1
cd backend
uvicorn main:app --reload --port 8000
```

**Terminal 2 — Frontend (Vite):**
```powershell
cd frontend
npm run dev
```

Truy cập giao diện tại địa chỉ hiển thị trên terminal Vite (mặc định `http://localhost:5173`).

---

## 5. Các tính năng chính

- **Dynamic Router:** CEO tự động chọn đúng các phòng ban cần chạy (`rnd_research`, `media_storyboard`, `dev_studio`) để tối ưu token.
- **Hot-Swap Model & Thinking Level:** Click vào từng nhân vật để đổi model (`gemini-4-hydrogen`, `gemini-4-neon`, `gemini-4-carbon`) và độ sâu suy luận (`MINIMAL`, `LOW`, `MEDIUM`, `HIGH`).
- **Live View & Stateful Patching:** Xem trực tiếp màn hình trình duyệt / terminal của từng Agent và yêu cầu sửa cục bộ từng file hoặc vẽ lại từng cảnh mà không phải chạy lại từ đầu.
- **Chế độ 3D / 2D Lite:** Nút chuyển đổi trên thanh header giúp tắt WebGL Canvas để tiết kiệm GPU/Pin khi chạy tác vụ dài.
- **Kết quả & Kho lưu trữ:** Xem kế hoạch, báo cáo nghiên cứu, tải `subtitles.srt` + ảnh sạch watermark cho CapCut, và xem trước trực tiếp `index.html`.
