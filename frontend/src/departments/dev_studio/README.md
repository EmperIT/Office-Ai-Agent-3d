# Tầng 2: Phòng Kỹ thuật & Tool Forge (Phạm vi riêng)

Thư mục này là **không gian độc lập của Tầng 2 (Dev Studio)**, được tách khỏi Tầng 1 (Xưởng Sản Xuất Video) để người phụ trách kỹ thuật tự thiết kế giao diện 3D, sơ đồ luồng và logic agent riêng.

## Các file bạn toàn quyền sở hữu & tùy biến

### Frontend (`frontend/src/departments/dev_studio/`)
- `DevFloorConfig.ts`: Định nghĩa danh sách phòng ban (`DEV_ZONE_COORDS`), nhân sự (`DEV_AGENT_META`) và trạng thái khởi tạo (`DEV_INITIAL_AGENTS`).
- `DevFloorScene.tsx`: Cảnh 3D của Tầng 2, bảng sơ đồ `DevWallMonitor`, các thiết bị phòng server, và nút hướng dẫn phạm vi.
- `DevPreviewTab.tsx`: Tab xem trước kết quả phần mềm / HTML / output từ team Dev.

### Backend (`backend/departments/dev_studio/`)
- `agent.py`: Logic Agent của phòng Dev (hiện có sẵn hàm `run_dev_agent`).
- Bạn có thể tạo thêm sub-graph LangGraph riêng (ví dụ `dev_orchestrator.py` với vòng lặp `Architect -> Coder -> QA Test -> Release`) và kết nối qua WebSocket/REST API riêng mà không cần sửa code của `media_studio` hay `rnd_lab` ở Tầng 1.

## Cầu nối sang Tầng 1 (Xưởng Video)
Khi bạn làm xong một tool/skill mới phục vụ tự động hóa video (ví dụ: auto-upload, tạo hiệu ứng FFmpeg mới), đặt module Python vào `backend/skills/` và đăng ký qua cổng duyệt để Tầng 1 sử dụng an toàn.
