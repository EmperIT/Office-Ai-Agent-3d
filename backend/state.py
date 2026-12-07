from typing import TypedDict, Dict, List, Optional, Any
from pydantic import BaseModel

class AgentStateUI(BaseModel):
    zone: str                       # CEO_OFFICE, RND_LAB, DEV_STUDIO, MEDIA_STUDIO
    status: str                     # IDLE, WORKING, MOVING, WAITING_APPROVAL
    current_model: str              # Model đang sử dụng (để tối ưu chi phí)
    context_tokens: int             # Số token đang nạp trong đầu Agent này
    max_context_limit: int = 16000  # Ngưỡng cảnh báo phình ngữ cảnh
    current_task: str
    active_artifacts: List[str]     # Các file đang mở trên bàn làm việc

class OfficeState(TypedDict):
    # Prompt gốc từ Giám đốc (Bạn)
    user_prompt: str
    
    # Kho lưu trữ hồ sơ đã chốt (Artifacts) - Chỉ lưu đường dẫn hoặc nội dung đã tóm tắt
    artifacts: Dict[str, str] 
    
    # Ngữ cảnh cục bộ của từng phòng (Tự động dọn dẹp khi chuyển giao)
    rnd_scratchpad: List[str]
    dev_scratchpad: List[str]
    media_scratchpad: List[str]
    
    # Dữ liệu đồng bộ trực tiếp lên giao diện 3D
    ui_agents: Dict[str, Dict[str, Any]]
    total_tokens_used: int
    estimated_cost_usd: float
    
    # Cờ kiểm soát Human-in-the-loop (Tạm dừng chờ bạn duyệt)
    pending_approval: Optional[Dict[str, Any]]
    is_approved: bool