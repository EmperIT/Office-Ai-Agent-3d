from langgraph.graph import StateGraph, END
from langgraph.checkpoint.memory import MemorySaver
from state import OfficeState
from agents import run_ceo_agent, run_rnd_agent, run_media_agent, run_dev_agent

# Bảng giá ước tính (USD / 1,000 tokens)
PRICING = {
    "flash": (0.00015, 0.0006),
    "pro": (0.00125, 0.01)
}

def track_usage(state: OfficeState, agent_id: str, in_tok: int, out_tok: int, tier: str = "flash"):
    in_rate, out_rate = PRICING[tier]
    cost = (in_tok / 1000) * in_rate + (out_tok / 1000) * out_rate
    state["total_tokens_used"] += (in_tok + out_tok)
    state["estimated_cost_usd"] += cost
    state["ui_agents"][agent_id]["context_tokens"] = in_tok
    return state

def ceo_dispatch_node(state: OfficeState) -> OfficeState:
    agent = state["ui_agents"]["ceo"]
    agent["status"] = "WORKING"
    agent["current_task"] = "Phân tích chỉ thị & lập kế hoạch"
    
    plan_json, in_tok, out_tok = run_ceo_agent(state["user_prompt"], agent["current_model"])
    state["artifacts"]["project_plan.json"] = plan_json
    
    state = track_usage(state, "ceo", in_tok, out_tok, tier="flash")
    agent["active_artifacts"] = ["project_plan.json"]
    agent["status"] = "IDLE"
    agent["current_task"] = "Đã giao việc xong"
    return state

def rnd_research_node(state: OfficeState) -> OfficeState:
    agent = state["ui_agents"]["trend_hunter"]
    agent["status"] = "WORKING"
    agent["current_task"] = "Đang tìm kiếm Google & tổng hợp Insight..."
    
    plan = state["artifacts"].get("project_plan.json", "")
    brief_md, in_tok, out_tok = run_rnd_agent(state["user_prompt"], plan, agent["current_model"])
    
    # Chỉ lưu bản nén ngắn gọn vào Artifacts, xóa sạch nháp tìm kiếm
    state["artifacts"]["market_brief.md"] = brief_md
    state["rnd_scratchpad"] = []
    
    state = track_usage(state, "trend_hunter", in_tok, out_tok, tier="flash")
    agent["active_artifacts"] = ["market_brief.md"]
    agent["status"] = "IDLE"
    agent["current_task"] = "Hoàn tất báo cáo thị trường"
    return state

def media_storyboard_node(state: OfficeState) -> OfficeState:
    agent = state["ui_agents"]["media_director"]
    agent["status"] = "WORKING"
    agent["current_task"] = "Đang viết kịch bản & Prompt video..."
    
    brief = state["artifacts"].get("market_brief.md", "")
    storyboard_json, in_tok, out_tok = run_media_agent(brief, agent["current_model"])
    
    state["artifacts"]["storyboard.json"] = storyboard_json
    state = track_usage(state, "media_director", in_tok, out_tok, tier="flash")
    
    agent["active_artifacts"] = ["market_brief.md", "storyboard.json"]
    agent["status"] = "WAITING_APPROVAL"
    agent["current_task"] = "Chờ Giám đốc duyệt kịch bản"
    
    state["pending_approval"] = {
        "department": "MEDIA_STUDIO",
        "artifact": "storyboard.json",
        "message": "Kiểm tra & chỉnh sửa kịch bản phân cảnh trước khi chuyển sang Gemini 2.5 Pro viết code:"
    }
    return state

def dev_studio_node(state: OfficeState) -> OfficeState:
    agent = state["ui_agents"]["fullstack_dev"]
    agent["status"] = "WORKING"
    agent["current_task"] = "Gemini 2.5 Pro đang viết mã nguồn..."
    
    brief = state["artifacts"].get("market_brief.md", "")
    storyboard = state["artifacts"].get("storyboard.json", "")
    
    code_html, in_tok, out_tok = run_dev_agent(state["user_prompt"], brief, storyboard, agent["current_model"])
    state["artifacts"]["index.html"] = code_html
    
    state = track_usage(state, "fullstack_dev", in_tok, out_tok, tier="pro")
    agent["active_artifacts"] = ["market_brief.md", "index.html"]
    agent["status"] = "IDLE"
    agent["current_task"] = "Đã xuất file index.html"
    return state

def build_office_graph():
    workflow = StateGraph(OfficeState)
    workflow.add_node("ceo_dispatch", ceo_dispatch_node)
    workflow.add_node("rnd_research", rnd_research_node)
    workflow.add_node("media_storyboard", media_storyboard_node)
    workflow.add_node("dev_studio", dev_studio_node)
    
    workflow.set_entry_point("ceo_dispatch")
    workflow.add_edge("ceo_dispatch", "rnd_research")
    workflow.add_edge("rnd_research", "media_storyboard")
    workflow.add_edge("media_storyboard", "dev_studio")
    workflow.add_edge("dev_studio", END)
    
    memory = MemorySaver()
    return workflow.compile(
        checkpointer=memory,
        interrupt_before=["dev_studio"]
    )