# Backend Phạm vi Tầng 2 — Dev & Tool Forge

Thư mục `backend/departments/dev_studio/` là phạm vi làm việc riêng của người phụ trách phần mềm & công cụ tự động hóa (Tầng 2).

## Quy ước tách biệt với Tầng 1 (Xưởng Video)
- **Tầng 1 (Video Studio)** chạy trên `backend/departments/media_studio/`, `backend/departments/rnd_lab/`, và `backend/orchestrator.py`.
- **Tầng 2 (Dev Studio)** tự quản lý agent, prompt, tool sandbox và test loop trong `backend/departments/dev_studio/`.
- Khi muốn cấp thêm công cụ tự động mới cho Tầng 1, hãy đóng gói thành module độc lập trong `backend/skills/` sau khi đã test qua sandbox.
