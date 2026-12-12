from typing import Any, Dict, List, Optional, TypedDict
from pydantic import BaseModel


class AgentStateUI(BaseModel):
    zone: str                        # AI_CORE, STRATEGY_ROOM, CREATIVE_STUDIO, VOICE_LAB, PUBLISH_CENTER, QA_STATION
    target_zone: Optional[str] = None
    status: str                      # IDLE, WORKING, MOVING, WAITING_APPROVAL, WARNING
    current_model: str
    thinking_level: str = "LOW"      # MINIMAL, LOW, MEDIUM, HIGH
    context_tokens: int
    max_context_limit: int = 16000
    current_task: str
    active_artifacts: List[str]


class OfficeState(TypedDict):
    # Unique mission identifier for isolated artifact storage
    mission_id: str

    # Original directive from user
    user_prompt: str

    # Selected Brand / Style Kit configuration
    style_kit_id: str
    style_kit: Dict[str, Any]
    control_mode: str  # "strict" (approve strategy + storyboard) | "standard" (approve storyboard)
    dispatch_mode: str  # "discuss" (Master CEO pauses at Gate 0 for discussion) | "direct_video"
    target_floors: List[str]  # ["video_floor", "dev_floor"]

    # Dynamic department pipeline chosen by CEO router
    pipeline: List[str]

    # Approved artifact store (compact summaries or generated outputs)
    artifacts: Dict[str, str]

    # Per-department isolated scratchpads (cleared on handoff)
    rnd_scratchpad: List[str]
    media_scratchpad: List[str]

    # Live state synced to 3D frontend
    ui_agents: Dict[str, Dict[str, Any]]
    total_tokens_used: int
    estimated_cost_usd: float

    # QA & Warnings summary
    qa_score: int
    warnings: List[str]

    # Human-in-the-loop approval gate
    pending_approval: Optional[Dict[str, Any]]
    is_approved: bool
    is_mission_complete: bool
