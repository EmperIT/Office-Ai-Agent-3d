import asyncio
import copy
import json
import os
import threading
from typing import Any, Dict, List, Optional

from langgraph.checkpoint.memory import MemorySaver
from langgraph.config import get_stream_writer
from langgraph.graph import END, StateGraph

from agents import (
    ARTIFACTS_DIR,
    get_mission_artifacts_dir,
    run_ceo_agent,
    run_ceo_discuss_agent,
    run_capcut_instruction_agent,
    run_image_artist_agent,
    run_media_agent,
    run_patch_agent,
    run_qa_publisher_agent,
    run_rnd_agent,
    save_artifact_file,
)
from core.office_db import (
    get_ledger_db,
    get_mission_db,
    get_style_kit,
    init_db,
    list_dev_tasks_db,
    list_missions_db,
    record_ledger_mission_complete_db,
    record_ledger_usage_db,
    upsert_dev_task_db,
    upsert_mission_db,
)
from state import OfficeState

init_db()

# Pricing in USD per 1,000 tokens: (input_rate, output_rate)
MODEL_PRICING: Dict[str, tuple[float, float]] = {
    "gemini-4-hydrogen":       (0.0003,  0.0015),
    "gemini-4-neon":           (0.0006,  0.0025),
    "gemini-4-carbon":         (0.00125, 0.01),
    "gemini-4-argon":          (0.0004,  0.0018),
    "gemini-2.5-flash-image":  (0.0003,  0.03),
    "imagen-3.0-generate-002": (0.0,     0.03),
}
DEFAULT_PRICING = (0.0003, 0.0015)

CANONICAL_PIPELINE = [
    "rnd_research",
    "media_storyboard",
    "parallel_production",
    "video_assembly",
    "qa_publish",
]

STEP_TO_ZONE = {
    "rnd_research": "STRATEGY_ROOM",
    "media_storyboard": "CREATIVE_STUDIO",
    "parallel_production": "CREATIVE_STUDIO",
    "voice_production": "VOICE_LAB",
    "visual_production": "CREATIVE_STUDIO",
    "video_assembly": "PUBLISH_CENTER",
    "capcut_sync": "PUBLISH_CENTER",
    "qa_publish": "QA_STATION",
}

ZONE_LABELS = {
    "AI_CORE": "Phòng điều phối AI",
    "STRATEGY_ROOM": "Phòng chiến lược",
    "CREATIVE_STUDIO": "Studio sáng tạo",
    "VOICE_LAB": "Phòng thu Voice",
    "PUBLISH_CENTER": "Trung tâm dựng & đăng bài",
    "QA_STATION": "Trạm cảnh báo & QA",
}

_missions_lock = threading.Lock()


def list_missions_index() -> List[Dict[str, Any]]:
    return list_missions_db()


def upsert_mission_record(state: OfficeState, status: str) -> None:
    mission_id = state.get("mission_id")
    if not mission_id:
        return

    mission_dir = get_mission_artifacts_dir(mission_id)
    disk_files = [
        f for f in os.listdir(mission_dir)
        if os.path.isfile(os.path.join(mission_dir, f))
    ] if os.path.isdir(mission_dir) else []
    all_files = sorted(set(list(state.get("artifacts", {}).keys()) + disk_files))

    with _missions_lock:
        upsert_mission_db(
            mission_id=mission_id,
            prompt=state.get("user_prompt", ""),
            style_kit_id=state.get("style_kit_id", "tech_review_fast"),
            status=status,
            pipeline=list(state.get("pipeline", [])),
            total_tokens=int(state.get("total_tokens_used", 0)),
            cost_usd=round(float(state.get("estimated_cost_usd", 0.0)), 5),
            files=all_files,
            qa_score=int(state.get("qa_score", 0)),
            warnings_count=len(state.get("warnings", []) or []),
        )


def get_mission_file_path(mission_id: str, filename: str) -> Optional[str]:
    safe_id = os.path.basename((mission_id or "").strip())
    safe_name = os.path.basename((filename or "").strip())
    if not safe_id or not safe_name:
        return None
    mission_dir = os.path.join(ARTIFACTS_DIR, "missions", safe_id)
    return os.path.join(mission_dir, safe_name)


def get_mission_details(mission_id: str) -> Optional[Dict[str, Any]]:
    safe_id = os.path.basename(mission_id.strip())
    if not safe_id:
        return None

    record = get_mission_db(safe_id)
    mission_dir = os.path.join(ARTIFACTS_DIR, "missions", safe_id)
    if not record and not os.path.isdir(mission_dir):
        return None

    binary_exts = (".png", ".jpg", ".jpeg", ".webp", ".gif", ".mp4", ".mov", ".webm", ".mp3", ".wav", ".zip")
    artifacts: Dict[str, str] = {}
    disk_files: List[str] = []
    if os.path.isdir(mission_dir):
        for fname in sorted(os.listdir(mission_dir)):
            fpath = os.path.join(mission_dir, fname)
            if os.path.isfile(fpath):
                disk_files.append(fname)
                if fname.lower().endswith(binary_exts):
                    continue
                try:
                    with open(fpath, "r", encoding="utf-8") as f:
                        artifacts[fname] = f.read()
                except Exception:
                    pass

    return {
        "mission": record or {
            "mission_id": safe_id,
            "prompt": "",
            "style_kit_id": "tech_review_fast",
            "created_at": "",
            "status": "COMPLETED",
            "pipeline": [],
            "total_tokens": 0,
            "cost_usd": 0.0,
            "qa_score": 0,
            "warnings_count": 0,
            "files": disk_files,
        },
        "artifacts": artifacts,
        "files": disk_files,
    }


def get_ledger_summary() -> Dict[str, Any]:
    return get_ledger_db()


def record_ledger_usage(tokens: int, cost_usd: float) -> Dict[str, Any]:
    return record_ledger_usage_db(tokens, cost_usd)


def record_ledger_mission_complete() -> Dict[str, Any]:
    return record_ledger_mission_complete_db()


def build_ui_payload(state: OfficeState) -> Dict[str, Any]:
    return {
        "mission_id": state.get("mission_id", ""),
        "style_kit_id": state.get("style_kit_id", "tech_review_fast"),
        "control_mode": state.get("control_mode", "strict"),
        "dispatch_mode": state.get("dispatch_mode", "discuss"),
        "target_floors": list(state.get("target_floors", ["video_floor"])),
        "ui_agents": copy.deepcopy(state["ui_agents"]),
        "artifacts": dict(state["artifacts"]),
        "pipeline": list(state.get("pipeline", [])),
        "total_tokens": state["total_tokens_used"],
        "cost_usd": round(state["estimated_cost_usd"], 5),
        "qa_score": int(state.get("qa_score", 0)),
        "warnings": list(state.get("warnings", []) or []),
        "pending_approval": state.get("pending_approval"),
        "is_mission_complete": bool(state.get("is_mission_complete", False)),
        "ledger": get_ledger_summary(),
        "dev_tasks": list_dev_tasks_db(),
    }


def emit_ui_state(state: OfficeState) -> None:
    try:
        writer = get_stream_writer()
        if writer:
            writer({"type": "STATE_UPDATE", "payload": build_ui_payload(state)})
    except Exception:
        pass


def emit_screen_update(agent_id: str, mode: str, content: str) -> None:
    try:
        writer = get_stream_writer()
        if writer:
            writer({
                "type": "AGENT_SCREEN_UPDATE",
                "agent_id": agent_id,
                "mode": mode,
                "content": content,
            })
    except Exception:
        pass


def track_usage(state: OfficeState, agent_id: str, in_tok: int, out_tok: int) -> OfficeState:
    model_name = state["ui_agents"][agent_id]["current_model"].split(" ")[0].strip()
    in_rate, out_rate = MODEL_PRICING.get(model_name, DEFAULT_PRICING)
    cost = (in_tok / 1000.0) * in_rate + (out_tok / 1000.0) * out_rate
    step_tokens = in_tok + out_tok
    state["total_tokens_used"] += step_tokens
    state["estimated_cost_usd"] += cost
    state["ui_agents"][agent_id]["context_tokens"] = in_tok
    record_ledger_usage(step_tokens, cost)
    return state


def parse_json_safe(raw: str) -> Dict[str, Any]:
    cleaned = (raw or "").strip()
    if cleaned.startswith("```"):
        cleaned = cleaned.replace("```json", "").replace("```", "").strip()
    try:
        parsed = json.loads(cleaned)
        return parsed if isinstance(parsed, dict) else {}
    except Exception:
        return {}


def resolve_target_floors(plan_dict: Dict[str, Any], dispatch_mode: str = "discuss") -> List[str]:
    if dispatch_mode == "direct_video":
        return ["video_floor"]
    raw_floors = plan_dict.get("target_floors")
    if isinstance(raw_floors, list):
        valid = [f for f in ("video_floor", "dev_floor") if f in raw_floors]
        if valid:
            return valid
    return ["video_floor"]


def resolve_pipeline(plan_dict: Dict[str, Any], target_floors: List[str]) -> List[str]:
    if "video_floor" not in target_floors:
        return []
    raw_pipeline = plan_dict.get("pipeline")
    steps: List[str] = []
    if isinstance(raw_pipeline, list) and "rnd_research" in raw_pipeline:
        steps.append("rnd_research")
    elif not isinstance(raw_pipeline, list):
        steps.append("rnd_research")
    steps.extend(["media_storyboard", "parallel_production", "video_assembly", "qa_publish"])
    return steps


def get_next_step(pipeline: List[str], current_step: str) -> Optional[str]:
    if current_step == "ceo_dispatch":
        return pipeline[0] if pipeline else None
    if current_step in pipeline:
        idx = pipeline.index(current_step)
        if idx + 1 < len(pipeline):
            return pipeline[idx + 1]
    return None


async def perform_handoff(
    state: OfficeState,
    agent_id: str,
    next_step: Optional[str],
    done_task: str,
) -> None:
    agent = state["ui_agents"][agent_id]
    target_zone = STEP_TO_ZONE.get(next_step or "")
    if target_zone and target_zone != agent.get("zone"):
        agent["status"] = "MOVING"
        agent["target_zone"] = target_zone
        agent["current_task"] = f"Bàn giao hồ sơ sang {ZONE_LABELS.get(target_zone, target_zone)}"
        emit_ui_state(state)
        await asyncio.sleep(1.0)

    agent["status"] = "IDLE"
    agent["target_zone"] = None
    agent["current_task"] = done_task


def _enrich_scenes_with_style(scenes: List[Dict[str, Any]], storyboard_raw: str, style_kit: Dict[str, Any]) -> List[Dict[str, Any]]:
    sb_dict = parse_json_safe(storyboard_raw)
    style_bible = str(sb_dict.get("style_bible", "")).strip()
    kit_visual = str(style_kit.get("visual_style", "")).strip()
    suffix = ", ".join(p for p in (style_bible, kit_visual) if p)
    enriched: List[Dict[str, Any]] = []
    for s in scenes:
        item = dict(s)
        base_prompt = str(item.get("visual_prompt", "")).strip()
        if suffix and suffix.lower() not in base_prompt.lower():
            item["visual_prompt"] = f"{base_prompt}. Style consistency: {suffix}" if base_prompt else suffix
        enriched.append(item)
    return enriched


async def ceo_dispatch_node(state: OfficeState) -> OfficeState:
    agent = state["ui_agents"]["ceo"]
    style_kit = state.get("style_kit") or get_style_kit(state.get("style_kit_id"))
    state["style_kit"] = style_kit
    state["style_kit_id"] = style_kit.get("id", "tech_review_fast")
    state["control_mode"] = state.get("control_mode") or "strict"
    state["dispatch_mode"] = state.get("dispatch_mode") or "discuss"
    state["is_mission_complete"] = False
    state["warnings"] = []
    state["qa_score"] = 0

    agent["status"] = "WORKING"
    agent["target_zone"] = None
    agent["current_task"] = "Lập Kế hoạch Điều phối trình Chủ tịch duyệt..."
    emit_ui_state(state)
    emit_screen_update(
        "ceo",
        "TERMINAL",
        f"$ master-dispatch --mode {state['dispatch_mode']}\n> Prompt: {state['user_prompt']}\n> Style Kit: {style_kit.get('name')}\n[Status] Preparing floor coordination plan...",
    )

    plan_json, in_tok, out_tok = await asyncio.to_thread(
        run_ceo_agent,
        state["user_prompt"],
        agent["current_model"],
        agent.get("thinking_level", "MINIMAL"),
        state.get("mission_id"),
        style_kit,
    )
    emit_screen_update("ceo", "TERMINAL", f"$ master-dispatch --plan\n{plan_json[:900]}")

    plan_dict = parse_json_safe(plan_json)
    target_floors = resolve_target_floors(plan_dict, state["dispatch_mode"])
    pipeline = resolve_pipeline(plan_dict, target_floors)

    state["target_floors"] = target_floors
    state["pipeline"] = pipeline
    state["artifacts"]["project_plan.json"] = plan_json
    state = track_usage(state, "ceo", in_tok, out_tok)
    agent["active_artifacts"] = ["project_plan.json"]
    upsert_mission_record(state, "RUNNING")

    if state["dispatch_mode"] == "direct_video":
        next_step = get_next_step(pipeline, "ceo_dispatch")
        await perform_handoff(state, "ceo", next_step, "Đã đưa thẳng xuống Tầng 1 Video")
    else:
        agent["status"] = "WAITING_APPROVAL"
        agent["current_task"] = "Đang trình Kế hoạch điều phối chờ bạn chốt"
    return state


async def dispatch_gate_node(state: OfficeState) -> OfficeState:
    """Gate 0: Pause after Master CEO proposes coordination plan so Founder can discuss & confirm floors."""
    agent = state["ui_agents"]["ceo"]
    agent["status"] = "WAITING_APPROVAL"
    agent["target_zone"] = None
    agent["current_task"] = "Chờ Chủ tịch bàn luận & chốt Điều phối"

    style_kit = state.get("style_kit") or get_style_kit(state.get("style_kit_id"))
    state["pending_approval"] = {
        "gate_type": "DISPATCH",
        "department": "AI_CORE",
        "artifact": "project_plan.json",
        "style_kit": style_kit,
        "message": (
            "Tổng Điều Phối đề xuất kế hoạch phân bổ xuống các Tầng như bên dưới. "
            "Bạn có thể nhắn góp ý để Điều phối sửa lại kế hoạch, hoặc bấm Chốt để giao xuống Tầng:"
        ),
        "action_label": "✓ Chốt Kế hoạch & Điều phối xuống Tầng",
    }
    upsert_mission_record(state, "WAITING_APPROVAL")
    return state


async def dev_handoff_node(state: OfficeState) -> OfficeState:
    """Complete a Dev-only dispatch after queuing the task ticket onto Floor 2."""
    agent = state["ui_agents"]["ceo"]
    agent["status"] = "IDLE"
    agent["target_zone"] = None
    agent["current_task"] = "Đã chuyển nhiệm vụ sang Tầng 2 (Dev Studio)"
    state["is_mission_complete"] = True
    record_ledger_mission_complete()
    upsert_mission_record(state, "COMPLETED")
    return state


async def rnd_research_node(state: OfficeState) -> OfficeState:
    if "ceo" in state["ui_agents"]:
        state["ui_agents"]["ceo"]["status"] = "IDLE"
        if state["ui_agents"]["ceo"]["current_task"].startswith("Chờ"):
            state["ui_agents"]["ceo"]["current_task"] = "Đã chốt & giao việc xuống Tầng 1"

    agent = state["ui_agents"]["trend_hunter"]
    agent["status"] = "WORKING"
    agent["target_zone"] = None
    agent["current_task"] = "Phân tích nỗi đau & 3 Hook Viral..."
    emit_ui_state(state)

    plan = parse_json_safe(state["artifacts"].get("project_plan.json", ""))
    research_focus = str(plan.get("research_focus", "")).strip()
    style_kit = state.get("style_kit") or get_style_kit(state.get("style_kit_id"))
    emit_screen_update("trend_hunter", "TERMINAL", f"$ strategy-lab --focus\n> {research_focus or state['user_prompt']}\n[Status] Extracting viral hooks & monetization angle...")

    brief_md, in_tok, out_tok = await asyncio.to_thread(
        run_rnd_agent,
        state["user_prompt"],
        research_focus,
        agent["current_model"],
        agent.get("thinking_level", "LOW"),
        state.get("mission_id"),
        style_kit,
    )
    emit_screen_update("trend_hunter", "TERMINAL", f"$ strategy-lab --output market_brief.md\n{brief_md[:1000]}")

    state["artifacts"]["market_brief.md"] = brief_md
    state["rnd_scratchpad"] = []
    state = track_usage(state, "trend_hunter", in_tok, out_tok)
    agent["active_artifacts"] = ["market_brief.md"]
    upsert_mission_record(state, "RUNNING")

    if state.get("control_mode") != "strict":
        await perform_handoff(state, "trend_hunter", "media_storyboard", "Hoàn tất chiến lược & Hook")
    else:
        agent["status"] = "WAITING_APPROVAL"
        agent["current_task"] = "Chờ duyệt Chiến lược trước khi viết kịch bản"
    return state


async def strategy_gate_node(state: OfficeState) -> OfficeState:
    agent = state["ui_agents"]["trend_hunter"]
    agent["status"] = "WAITING_APPROVAL"
    agent["target_zone"] = None
    agent["current_task"] = "Chờ Giám đốc duyệt Kế hoạch & Hook"

    style_kit = state.get("style_kit") or get_style_kit(state.get("style_kit_id"))
    state["pending_approval"] = {
        "gate_type": "STRATEGY",
        "department": "STRATEGY_ROOM",
        "artifact": "market_brief.md",
        "style_kit": style_kit,
        "message": (
            "Cổng #1 (Tầng 1 - Chiến lược): Kiểm tra & chỉnh sửa báo cáo Hook trước khi Đạo diễn viết kịch bản:"
        ),
        "action_label": "✓ Duyệt Chiến lược & Chuyển Đạo diễn viết kịch bản",
    }
    upsert_mission_record(state, "WAITING_APPROVAL")
    return state


async def media_storyboard_node(state: OfficeState) -> OfficeState:
    if "ceo" in state["ui_agents"]:
        state["ui_agents"]["ceo"]["status"] = "IDLE"
    if "trend_hunter" in state["ui_agents"]:
        state["ui_agents"]["trend_hunter"]["status"] = "IDLE"
        if state["ui_agents"]["trend_hunter"]["current_task"].startswith("Chờ"):
            state["ui_agents"]["trend_hunter"]["current_task"] = "Chiến lược đã được duyệt"

    agent = state["ui_agents"]["media_director"]
    agent["status"] = "WORKING"
    agent["target_zone"] = None
    agent["current_task"] = "Viết kịch bản phân cảnh & Style Bible..."
    emit_ui_state(state)

    plan = parse_json_safe(state["artifacts"].get("project_plan.json", ""))
    video_angle = str(plan.get("video_angle", "")).strip()
    brief = state["artifacts"].get("market_brief.md", "")
    style_kit = state.get("style_kit") or get_style_kit(state.get("style_kit_id"))
    emit_screen_update("media_director", "TERMINAL", f"$ creative-studio --kit {style_kit.get('id')}\n> {video_angle or state['user_prompt']}\n[Status] Writing high-retention storyboard...")

    storyboard_json, in_tok, out_tok = await asyncio.to_thread(
        run_media_agent,
        state["user_prompt"],
        video_angle,
        brief,
        agent["current_model"],
        agent.get("thinking_level", "MEDIUM"),
        state.get("mission_id"),
        style_kit,
    )
    emit_screen_update("media_director", "TERMINAL", f"$ creative-studio --output storyboard.json\n{storyboard_json[:1000]}")

    state["artifacts"]["storyboard.json"] = storyboard_json
    state["media_scratchpad"] = []
    state = track_usage(state, "media_director", in_tok, out_tok)

    agent["active_artifacts"] = [
        name for name in ("market_brief.md", "storyboard.json") if name in state["artifacts"]
    ]
    agent["status"] = "WAITING_APPROVAL"
    agent["target_zone"] = None
    agent["current_task"] = "Chờ Giám đốc duyệt kịch bản & giọng đọc"

    state["pending_approval"] = {
        "gate_type": "STORYBOARD",
        "department": "CREATIVE_STUDIO",
        "artifact": "storyboard.json",
        "style_kit": style_kit,
        "message": (
            f"Cổng Duyệt Kịch Bản Tầng 1 ({style_kit.get('name', '')}) trước khi Voice Lab & Họa sĩ AI chạy song song:"
        ),
        "action_label": "✓ Duyệt Kịch bản & Chạy song song Voice + Họa sĩ AI",
    }
    upsert_mission_record(state, "WAITING_APPROVAL")
    return state


async def parallel_production_node(state: OfficeState) -> OfficeState:
    from skills.browser_image_gen import generate_scenes_with_browser
    from skills.capcut_exporter import parse_storyboard_scenes
    from skills.google_flow import generate_scenes_with_google_flow
    from skills.voice_tts import generate_voiceovers_batch
    from skills.watermark_remover import remove_watermarks_batch

    director = state["ui_agents"]["media_director"]
    director["status"] = "IDLE"
    director["target_zone"] = None
    director["current_task"] = "Kịch bản đã duyệt — đang sản xuất song song"

    voice_agent = state["ui_agents"]["voice_producer"]
    artist = state["ui_agents"]["visual_artist"]

    voice_agent["status"] = "WORKING"
    voice_agent["target_zone"] = None
    voice_agent["current_task"] = "[Song song] Đang thu âm Edge-TTS..."

    artist["status"] = "WORKING"
    artist["target_zone"] = None
    artist["current_task"] = "[Song song] Đang khởi động vẽ ảnh..."
    emit_ui_state(state)

    mission_id = state.get("mission_id")
    mission_dir = get_mission_artifacts_dir(mission_id)
    style_kit = state.get("style_kit") or get_style_kit(state.get("style_kit_id"))
    approved_storyboard = state["artifacts"].get("storyboard.json", "")
    save_artifact_file("storyboard.json", approved_storyboard, mission_id=mission_id)

    base_scenes = parse_storyboard_scenes(approved_storyboard)
    visual_scenes = _enrich_scenes_with_style(base_scenes, approved_storyboard, style_kit)
    aspect_ratio = str(style_kit.get("aspect_ratio", "9:16"))
    tts_voice = str(style_kit.get("tts_voice", "vi-VN-NamMinhNeural"))
    tts_rate = str(style_kit.get("tts_rate", "+0%"))

    state_lock = asyncio.Lock()

    async def _run_voice_branch() -> Dict[str, Any]:
        async def _on_voice_status(msg: str) -> None:
            async with state_lock:
                voice_agent["current_task"] = f"[Song song] {msg}"
                emit_ui_state(state)
                emit_screen_update("voice_producer", "TERMINAL", f"$ edge-tts --voice {tts_voice} --rate {tts_rate}\n{msg}")

        res = await generate_voiceovers_batch(
            base_scenes,
            mission_dir,
            voice=tts_voice,
            rate=tts_rate,
            on_status=_on_voice_status,
        )
        async with state_lock:
            sb_dict = parse_json_safe(approved_storyboard)
            merged_sb = {"style_bible": sb_dict.get("style_bible", ""), "scenes": res["scenes"]}
            merged_sb_json = json.dumps(merged_sb, ensure_ascii=False, indent=2)
            save_artifact_file("storyboard.json", merged_sb_json, mission_id=mission_id)
            state["artifacts"]["storyboard.json"] = merged_sb_json
            state["artifacts"]["voice_manifest.json"] = res["voice_manifest_json"]
            if res["warnings"]:
                state["warnings"] = list(state.get("warnings", []) or []) + res["warnings"]
            voice_agent["active_artifacts"] = [*res["voice_files"], "voice_manifest.json"]
            voice_agent["current_task"] = f"Xong {len(res['voice_files'])} file Voice ({res['total_duration_sec']}s)"
            emit_screen_update(
                "voice_producer",
                "TERMINAL",
                f"$ edge-tts --done\nFiles: {len(res['voice_files'])}/{len(base_scenes)}\nDuration: {res['total_duration_sec']}s",
            )
            emit_ui_state(state)
        return res

    async def _run_visual_branch() -> List[str]:
        async def _on_shot(b64_jpg: str) -> None:
            emit_screen_update("visual_artist", "IMAGE", b64_jpg)

        async def _on_visual_status(msg: str) -> None:
            async with state_lock:
                artist["current_task"] = f"[Song song] {msg}"
                emit_ui_state(state)

        flow_res = await generate_scenes_with_google_flow(
            visual_scenes,
            mission_dir,
            aspect_ratio=aspect_ratio,
            on_screenshot=_on_shot,
            on_status=_on_visual_status,
        )
        flow_videos = flow_res.get("videos", [])
        remaining_scenes = flow_res.get("remaining_scenes", [])
        if remaining_scenes:
            await generate_scenes_with_browser(
                remaining_scenes,
                mission_dir,
                on_screenshot=_on_shot,
                on_status=_on_visual_status,
            )

        for s in visual_scenes:
            s_num = s["scene_number"]
            flow_video_path = os.path.join(mission_dir, f"scene_{s_num}.mp4")
            raw_path = os.path.join(mission_dir, f"scene_{s_num}_raw.png")
            if not os.path.isfile(flow_video_path) and not os.path.isfile(raw_path):
                async with state_lock:
                    artist["current_task"] = f"[Song song] Fallback API vẽ cảnh #{s_num}..."
                    emit_ui_state(state)
                fname, in_tok, out_tok = await asyncio.to_thread(
                    run_image_artist_agent,
                    s.get("visual_prompt", ""),
                    s_num,
                    artist.get("current_model", "gemini-2.5-flash-image"),
                    mission_id,
                )
                if fname and (in_tok or out_tok):
                    async with state_lock:
                        track_usage(state, "visual_artist", in_tok, out_tok)

        async with state_lock:
            artist["current_task"] = "[Song song] Đang xóa watermark cục bộ..."
            emit_ui_state(state)

        clean_images = await asyncio.to_thread(remove_watermarks_batch, mission_dir, mission_dir)
        visual_artifacts = [*flow_videos, *clean_images]
        async with state_lock:
            artist["active_artifacts"] = visual_artifacts
            artist["current_task"] = f"Xong {len(flow_videos)} Flow Video + {len(clean_images)} ảnh sạch"
            emit_ui_state(state)
        return visual_artifacts

    voice_res, clean_images = await asyncio.gather(_run_voice_branch(), _run_visual_branch())

    voice_agent["status"] = "MOVING"
    voice_agent["target_zone"] = "PUBLISH_CENTER"
    voice_agent["current_task"] = "Bàn giao Voice sang Trung tâm dựng"
    artist["status"] = "MOVING"
    artist["target_zone"] = "PUBLISH_CENTER"
    artist["current_task"] = "Bàn giao Ảnh sạch sang Trung tâm dựng"
    emit_ui_state(state)
    await asyncio.sleep(1.1)

    voice_agent["status"] = "IDLE"
    voice_agent["target_zone"] = None
    voice_agent["current_task"] = f"Hoàn tất {len(voice_res['voice_files'])} Voice ({voice_res['total_duration_sec']}s)"

    artist["status"] = "IDLE"
    artist["target_zone"] = None
    artist["current_task"] = f"Hoàn tất {len(clean_images)} media cảnh"

    upsert_mission_record(state, "RUNNING")
    return state


async def video_assembly_node(state: OfficeState) -> OfficeState:
    from skills.capcut_exporter import export_capcut_package, parse_storyboard_scenes
    from skills.video_renderer import render_final_video

    editor = state["ui_agents"]["video_editor"]
    editor["status"] = "WORKING"
    editor["target_zone"] = None
    editor["current_task"] = "Đang xuất CapCut Draft & phụ đề SRT..."
    emit_ui_state(state)

    mission_id = state.get("mission_id")
    mission_dir = get_mission_artifacts_dir(mission_id)
    style_kit = state.get("style_kit") or get_style_kit(state.get("style_kit_id"))
    aspect_ratio = str(style_kit.get("aspect_ratio", "9:16"))
    storyboard_raw = state["artifacts"].get("storyboard.json", "")
    scenes = parse_storyboard_scenes(storyboard_raw)

    srt_content, manifest_json = await asyncio.to_thread(
        export_capcut_package, storyboard_raw, mission_dir, aspect_ratio
    )
    emit_screen_update(
        "video_editor",
        "TERMINAL",
        f"$ capcut-draft --ratio {aspect_ratio}\n> Generated subtitles.srt & capcut_draft/draft_content.json\n[Status] Rendering final_video.mp4 via FFmpeg...",
    )

    editor["current_task"] = "Đang render video hoàn chỉnh (.mp4) bằng FFmpeg..."
    emit_ui_state(state)
    render_res = await asyncio.to_thread(
        render_final_video, scenes, mission_dir, aspect_ratio, True
    )

    if render_res.get("ok"):
        srt_content, manifest_json = await asyncio.to_thread(
            export_capcut_package, storyboard_raw, mission_dir, aspect_ratio
        )
        emit_screen_update(
            "video_editor",
            "TERMINAL",
            f"$ ffmpeg --done\n> Output: final_video.mp4 ({render_res.get('resolution')}, {round(render_res.get('size_bytes', 0) / 1024, 1)} KB)",
        )
    else:
        err_msg = render_res.get("error", "Không thể render video MP4")
        state["warnings"] = list(state.get("warnings", []) or []) + [err_msg]
        emit_screen_update("video_editor", "TERMINAL", f"$ ffmpeg --warning\n> {err_msg}")

    if render_res.get("warnings"):
        state["warnings"] = list(state.get("warnings", []) or []) + list(render_res["warnings"])

    state["artifacts"]["subtitles.srt"] = srt_content
    state["artifacts"]["capcut_package_manifest.json"] = manifest_json
    active_list = ["subtitles.srt", "capcut_package_manifest.json"]
    if render_res.get("ok"):
        active_list.insert(0, "final_video.mp4")
    editor["active_artifacts"] = active_list
    editor["status"] = "IDLE"
    editor["target_zone"] = None
    editor["current_task"] = "Đã xuất MP4 & phụ đề SRT"

    upsert_mission_record(state, "RUNNING")
    return state


async def capcut_sync_node(state: OfficeState) -> OfficeState:
    from skills.capcut_pc_sync import load_capcut_spec, save_capcut_spec, sync_mission_to_capcut_pc

    producer = state["ui_agents"].get("capcut_producer")
    if not producer:
        return state

    producer["status"] = "WORKING"
    producer["target_zone"] = None
    producer["current_task"] = "Đang tạo dự án thật trong thư mục CapCut PC..."
    emit_ui_state(state)

    mission_id = state.get("mission_id") or ""
    mission_dir = get_mission_artifacts_dir(mission_id)
    style_kit = state.get("style_kit") or get_style_kit(state.get("style_kit_id"))
    aspect_ratio = str(style_kit.get("aspect_ratio", "9:16"))
    storyboard_raw = state["artifacts"].get("storyboard.json", "")

    spec = load_capcut_spec(mission_dir)
    spec_json = save_capcut_spec(mission_dir, spec)
    sync_res = await asyncio.to_thread(
        sync_mission_to_capcut_pc,
        mission_id,
        mission_dir,
        storyboard_raw,
        aspect_ratio,
        spec,
    )
    status_json = json.dumps(sync_res, ensure_ascii=False, indent=2)
    save_artifact_file("capcut_pc_status.json", status_json, mission_id=mission_id)
    state["artifacts"]["capcut_edit_spec.json"] = spec_json
    state["artifacts"]["capcut_pc_status.json"] = status_json

    if sync_res.get("ok"):
        emit_screen_update(
            "capcut_producer",
            "TERMINAL",
            f"$ capcut-pc --project {sync_res.get('project_name')}\n"
            f"> Path: {sync_res.get('project_dir')}\n"
            f"> Clips: {sync_res.get('video_clips_count')} | Keyframes: {sync_res.get('keyframes_count')} | Captions: {sync_res.get('caption_beats_count')}\n"
            f"> BGM: {sync_res.get('bgm_file') or 'Không'} (vol {sync_res.get('bgm_volume')})",
        )
        producer["active_artifacts"] = ["capcut_pc_status.json", "capcut_edit_spec.json"]
        await perform_handoff(
            state,
            "capcut_producer",
            "qa_publish",
            f"Đã đồng bộ CapCut PC: {sync_res.get('project_name')}",
        )
    else:
        err = sync_res.get("error", "Không thể ghi thư mục CapCut Draft.")
        state["warnings"] = list(state.get("warnings", []) or []) + [err]
        emit_screen_update("capcut_producer", "TERMINAL", f"$ capcut-pc --warning\n> {err}")
        await perform_handoff(state, "capcut_producer", "qa_publish", "Bỏ qua đồng bộ CapCut PC")

    upsert_mission_record(state, "RUNNING")
    return state


async def qa_publish_node(state: OfficeState) -> OfficeState:
    qa = state["ui_agents"]["qa_publisher"]
    qa["status"] = "WORKING"
    qa["target_zone"] = None
    qa["current_task"] = "Đang kiểm duyệt QA & soạn gói SEO đăng bài..."
    emit_ui_state(state)

    mission_id = state.get("mission_id")
    mission_dir = get_mission_artifacts_dir(mission_id)
    style_kit = state.get("style_kit") or get_style_kit(state.get("style_kit_id"))
    storyboard_raw = state["artifacts"].get("storyboard.json", "")

    emit_screen_update("qa_publisher", "TERMINAL", "$ qa-station --audit\n> Checking audio sync, clean images, CapCut draft & MP4...")

    pub_md, qa_score, qa_warnings, in_tok, out_tok = await asyncio.to_thread(
        run_qa_publisher_agent,
        state["user_prompt"],
        storyboard_raw,
        mission_dir,
        style_kit,
        qa["current_model"],
        qa.get("thinking_level", "LOW"),
        mission_id,
    )

    all_warnings = list(dict.fromkeys([*(state.get("warnings", []) or []), *qa_warnings]))
    state["qa_score"] = qa_score
    state["warnings"] = all_warnings
    state["artifacts"]["publish_package.md"] = pub_md
    state = track_usage(state, "qa_publisher", in_tok, out_tok)

    emit_screen_update("qa_publisher", "TERMINAL", f"$ qa-station --score {qa_score}/100\n{pub_md[:900]}")

    qa["active_artifacts"] = ["publish_package.md"]
    qa["status"] = "IDLE"
    qa["target_zone"] = None
    qa["current_task"] = f"QA đạt {qa_score}/100 ({len(all_warnings)} cảnh báo)"
    state["is_mission_complete"] = True
    record_ledger_mission_complete()
    upsert_mission_record(state, "COMPLETED")
    return state


async def revise_dispatch_plan(
    state: OfficeState,
    feedback: str,
) -> OfficeState:
    """Handle multi-turn discussion between Founder and Master CEO before locking floors."""
    new_state = copy.deepcopy(state)
    ceo = new_state["ui_agents"]["ceo"]
    style_kit = new_state.get("style_kit") or get_style_kit(new_state.get("style_kit_id"))
    current_plan = new_state["artifacts"].get("project_plan.json", "{}")

    revised_json, in_tok, out_tok = await asyncio.to_thread(
        run_ceo_discuss_agent,
        new_state["user_prompt"],
        current_plan,
        feedback,
        ceo["current_model"],
        ceo.get("thinking_level", "MINIMAL"),
        new_state.get("mission_id"),
        style_kit,
    )
    plan_dict = parse_json_safe(revised_json)
    target_floors = resolve_target_floors(plan_dict, "discuss")
    pipeline = resolve_pipeline(plan_dict, target_floors)

    new_state["artifacts"]["project_plan.json"] = revised_json
    new_state["target_floors"] = target_floors
    new_state["pipeline"] = pipeline
    new_state = track_usage(new_state, "ceo", in_tok, out_tok)
    ceo["status"] = "WAITING_APPROVAL"
    ceo["current_task"] = "Đã cập nhật Kế hoạch theo góp ý của bạn"
    return new_state


def queue_dev_task_from_plan(state: Dict[str, Any]) -> None:
    """Create a Floor 2 Dev Studio backlog ticket when 'dev_floor' is approved in Master Dispatch."""
    mission_id = str(state.get("mission_id") or "")
    if not mission_id:
        return
    plan = parse_json_safe(state.get("artifacts", {}).get("project_plan.json", ""))
    dev_brief = str(plan.get("dev_brief") or state.get("user_prompt") or "").strip()
    if not dev_brief:
        return
    upsert_dev_task_db(
        task_id=f"dev_{mission_id}",
        mission_id=mission_id,
        title=str(state.get("user_prompt") or "Nhiệm vụ từ Điều phối")[:120],
        dev_brief=dev_brief,
        status="QUEUED",
    )


def _hydrate_saved_mission_state(
    mission_id: str,
    ui_agents: Dict[str, Any],
) -> tuple[OfficeState, Dict[str, Any], str]:
    details = get_mission_details(mission_id)
    if not details or "storyboard.json" not in details.get("artifacts", {}):
        raise ValueError(f"Storyboard not found for mission '{mission_id}'")

    mission_meta = details["mission"]
    artifacts = dict(details["artifacts"])
    style_kit_id = str(mission_meta.get("style_kit_id") or "tech_review_fast")
    style_kit = get_style_kit(style_kit_id)

    state: OfficeState = {
        "mission_id": mission_id,
        "user_prompt": mission_meta.get("prompt", ""),
        "style_kit_id": style_kit_id,
        "style_kit": style_kit,
        "control_mode": "strict",
        "dispatch_mode": "discuss",
        "target_floors": ["video_floor"],
        "pipeline": list(mission_meta.get("pipeline", CANONICAL_PIPELINE)),
        "artifacts": artifacts,
        "rnd_scratchpad": [],
        "media_scratchpad": [],
        "ui_agents": copy.deepcopy(ui_agents),
        "total_tokens_used": int(mission_meta.get("total_tokens", 0)),
        "estimated_cost_usd": float(mission_meta.get("cost_usd", 0.0)),
        "qa_score": int(mission_meta.get("qa_score", 0)),
        "warnings": [],
        "pending_approval": None,
        "is_approved": True,
        "is_mission_complete": False,
    }
    return state, style_kit, get_mission_artifacts_dir(mission_id)


async def run_mission_image_generation(
    mission_id: str,
    ui_agents: Dict[str, Any],
    send_json,
) -> None:
    from skills.browser_image_gen import generate_scenes_with_browser
    from skills.capcut_exporter import export_capcut_package, parse_storyboard_scenes
    from skills.google_flow import generate_scenes_with_google_flow
    from skills.video_renderer import render_final_video
    from skills.watermark_remover import remove_watermarks_batch

    state, style_kit, mission_dir = _hydrate_saved_mission_state(mission_id, ui_agents)
    storyboard_json = state["artifacts"]["storyboard.json"]
    aspect_ratio = str(style_kit.get("aspect_ratio", "9:16"))

    artist = state["ui_agents"]["visual_artist"]
    artist["status"] = "WORKING"
    artist["current_task"] = "Đang khởi động trình duyệt / vẽ lại ảnh..."
    await send_json({"type": "STATE_UPDATE", "payload": build_ui_payload(state)})

    scenes = _enrich_scenes_with_style(parse_storyboard_scenes(storyboard_json), storyboard_json, style_kit)

    async def _on_shot(b64_jpg: str) -> None:
        await send_json({"type": "AGENT_SCREEN_UPDATE", "agent_id": "visual_artist", "mode": "IMAGE", "content": b64_jpg})

    async def _on_status(msg: str) -> None:
        artist["current_task"] = msg
        await send_json({"type": "STATE_UPDATE", "payload": build_ui_payload(state)})

    flow_res = await generate_scenes_with_google_flow(
        scenes,
        mission_dir,
        aspect_ratio=aspect_ratio,
        on_screenshot=_on_shot,
        on_status=_on_status,
    )
    flow_videos = flow_res.get("videos", [])
    remaining_scenes = flow_res.get("remaining_scenes", [])
    if remaining_scenes:
        await generate_scenes_with_browser(remaining_scenes, mission_dir, on_screenshot=_on_shot, on_status=_on_status)

    artist["current_task"] = "Đang xóa watermark & cập nhật video..."
    await send_json({"type": "STATE_UPDATE", "payload": build_ui_payload(state)})
    clean_images = await asyncio.to_thread(remove_watermarks_batch, mission_dir, mission_dir)
    visual_artifacts = [*flow_videos, *clean_images]

    raw_scenes = parse_storyboard_scenes(storyboard_json)
    await asyncio.to_thread(render_final_video, raw_scenes, mission_dir, aspect_ratio, True)
    srt_content, manifest_json = await asyncio.to_thread(export_capcut_package, storyboard_json, mission_dir, aspect_ratio)

    state["artifacts"]["subtitles.srt"] = srt_content
    state["artifacts"]["capcut_package_manifest.json"] = manifest_json
    artist["status"] = "IDLE"
    artist["current_task"] = f"Hoàn tất {len(flow_videos)} Flow Video + {len(clean_images)} ảnh sạch"
    artist["active_artifacts"] = [*visual_artifacts, "subtitles.srt", "capcut_package_manifest.json"]

    upsert_mission_record(state, "COMPLETED")
    await send_json({"type": "STATE_UPDATE", "payload": build_ui_payload(state)})
    await send_json({
        "type": "MISSION_IMAGES_UPDATED",
        "mission_id": mission_id,
        "files": visual_artifacts,
        "artifacts": state["artifacts"],
    })


async def run_mission_voice_generation(
    mission_id: str,
    ui_agents: Dict[str, Any],
    send_json,
    voice_override: Optional[str] = None,
) -> None:
    from skills.capcut_exporter import export_capcut_package, parse_storyboard_scenes
    from skills.video_renderer import render_final_video
    from skills.voice_tts import generate_voiceovers_batch

    state, style_kit, mission_dir = _hydrate_saved_mission_state(mission_id, ui_agents)
    storyboard_json = state["artifacts"]["storyboard.json"]
    aspect_ratio = str(style_kit.get("aspect_ratio", "9:16"))
    tts_voice = voice_override or str(style_kit.get("tts_voice", "vi-VN-NamMinhNeural"))
    tts_rate = str(style_kit.get("tts_rate", "+0%"))

    vp = state["ui_agents"]["voice_producer"]
    vp["status"] = "WORKING"
    vp["current_task"] = f"Đang thu âm lại bằng giọng {tts_voice}..."
    await send_json({"type": "STATE_UPDATE", "payload": build_ui_payload(state)})

    scenes = parse_storyboard_scenes(storyboard_json)

    async def _on_status(msg: str) -> None:
        vp["current_task"] = msg
        await send_json({"type": "STATE_UPDATE", "payload": build_ui_payload(state)})

    res = await generate_voiceovers_batch(scenes, mission_dir, voice=tts_voice, rate=tts_rate, on_status=_on_status)

    sb_dict = parse_json_safe(storyboard_json)
    merged_sb_json = json.dumps({"style_bible": sb_dict.get("style_bible", ""), "scenes": res["scenes"]}, ensure_ascii=False, indent=2)
    save_artifact_file("storyboard.json", merged_sb_json, mission_id=mission_id)

    vp["status"] = "IDLE"
    vp["current_task"] = f"Đã thu {len(res['voice_files'])} file Voice ({res['total_duration_sec']}s)"
    vp["active_artifacts"] = [*res["voice_files"], "voice_manifest.json"]

    editor = state["ui_agents"]["video_editor"]
    editor["status"] = "WORKING"
    editor["current_task"] = "Đang dựng lại MP4 theo nhịp Voice mới..."
    await send_json({"type": "STATE_UPDATE", "payload": build_ui_payload(state)})

    await asyncio.to_thread(export_capcut_package, merged_sb_json, mission_dir, aspect_ratio)
    await asyncio.to_thread(render_final_video, res["scenes"], mission_dir, aspect_ratio, True)
    srt_content, manifest_json = await asyncio.to_thread(export_capcut_package, merged_sb_json, mission_dir, aspect_ratio)

    editor["status"] = "IDLE"
    editor["current_task"] = "Đã cập nhật MP4 & CapCut Draft"
    state["artifacts"]["storyboard.json"] = merged_sb_json
    state["artifacts"]["voice_manifest.json"] = res["voice_manifest_json"]
    state["artifacts"]["subtitles.srt"] = srt_content
    state["artifacts"]["capcut_package_manifest.json"] = manifest_json

    upsert_mission_record(state, "COMPLETED")
    await send_json({"type": "STATE_UPDATE", "payload": build_ui_payload(state)})
    await send_json({
        "type": "MISSION_IMAGES_UPDATED",
        "mission_id": mission_id,
        "files": res["voice_files"],
        "artifacts": state["artifacts"],
    })


async def run_mission_video_render(
    mission_id: str,
    ui_agents: Dict[str, Any],
    send_json,
) -> None:
    from skills.capcut_exporter import export_capcut_package, parse_storyboard_scenes
    from skills.video_renderer import render_final_video

    state, style_kit, mission_dir = _hydrate_saved_mission_state(mission_id, ui_agents)
    storyboard_json = state["artifacts"]["storyboard.json"]
    aspect_ratio = str(style_kit.get("aspect_ratio", "9:16"))
    scenes = parse_storyboard_scenes(storyboard_json)

    editor = state["ui_agents"]["video_editor"]
    editor["status"] = "WORKING"
    editor["current_task"] = "Đang render lại final_video.mp4 & CapCut Draft..."
    await send_json({"type": "STATE_UPDATE", "payload": build_ui_payload(state)})

    await asyncio.to_thread(export_capcut_package, storyboard_json, mission_dir, aspect_ratio)
    render_res = await asyncio.to_thread(render_final_video, scenes, mission_dir, aspect_ratio, True)
    srt_content, manifest_json = await asyncio.to_thread(export_capcut_package, storyboard_json, mission_dir, aspect_ratio)

    editor["status"] = "IDLE"
    editor["current_task"] = "Render hoàn tất final_video.mp4" if render_res.get("ok") else "Render lỗi, kiểm tra log"
    state["artifacts"]["subtitles.srt"] = srt_content
    state["artifacts"]["capcut_package_manifest.json"] = manifest_json

    upsert_mission_record(state, "COMPLETED")
    await send_json({"type": "STATE_UPDATE", "payload": build_ui_payload(state)})
    await send_json({
        "type": "MISSION_IMAGES_UPDATED",
        "mission_id": mission_id,
        "files": ["final_video.mp4"] if render_res.get("ok") else [],
        "artifacts": state["artifacts"],
    })


async def run_mission_capcut_sync(
    mission_id: str,
    ui_agents: Dict[str, Any],
    send_json,
) -> None:
    from skills.capcut_pc_sync import load_capcut_spec, save_capcut_spec, sync_mission_to_capcut_pc

    state, style_kit, mission_dir = _hydrate_saved_mission_state(mission_id, ui_agents)
    storyboard_json = state["artifacts"]["storyboard.json"]
    aspect_ratio = str(style_kit.get("aspect_ratio", "9:16"))

    producer = state["ui_agents"].get("capcut_producer")
    if producer:
        producer["status"] = "WORKING"
        producer["current_task"] = "Đang đồng bộ cảnh, keyframes & nhạc sang CapCut PC..."
        await send_json({"type": "STATE_UPDATE", "payload": build_ui_payload(state)})

    spec = load_capcut_spec(mission_dir)
    spec_json = save_capcut_spec(mission_dir, spec)
    sync_res = await asyncio.to_thread(
        sync_mission_to_capcut_pc,
        mission_id,
        mission_dir,
        storyboard_json,
        aspect_ratio,
        spec,
    )
    status_json = json.dumps(sync_res, ensure_ascii=False, indent=2)
    save_artifact_file("capcut_pc_status.json", status_json, mission_id=mission_id)
    state["artifacts"]["capcut_edit_spec.json"] = spec_json
    state["artifacts"]["capcut_pc_status.json"] = status_json

    if producer:
        producer["status"] = "IDLE"
        producer["active_artifacts"] = ["capcut_pc_status.json", "capcut_edit_spec.json"]
        producer["current_task"] = (
            f"Đã đẩy {sync_res.get('project_name')} sang CapCut PC"
            if sync_res.get("ok")
            else sync_res.get("error", "Lỗi đồng bộ CapCut PC")
        )

    await send_json({
        "type": "AGENT_SCREEN_UPDATE",
        "agent_id": "capcut_producer",
        "mode": "TERMINAL",
        "content": (
            f"$ capcut-pc --sync {sync_res.get('project_name', mission_id)}\n"
            f"{status_json[:1000]}"
        ),
    })
    upsert_mission_record(state, "COMPLETED")
    await send_json({"type": "STATE_UPDATE", "payload": build_ui_payload(state)})
    await send_json({
        "type": "MISSION_IMAGES_UPDATED",
        "mission_id": mission_id,
        "files": ["capcut_pc_status.json"],
        "artifacts": state["artifacts"],
    })


async def run_mission_capcut_instruction(
    mission_id: str,
    instruction: str,
    ui_agents: Dict[str, Any],
    send_json,
) -> None:
    from skills.capcut_exporter import parse_storyboard_scenes
    from skills.capcut_pc_sync import load_capcut_spec, save_capcut_spec, sync_mission_to_capcut_pc

    state, style_kit, mission_dir = _hydrate_saved_mission_state(mission_id, ui_agents)
    storyboard_json = state["artifacts"]["storyboard.json"]
    aspect_ratio = str(style_kit.get("aspect_ratio", "9:16"))
    scenes = parse_storyboard_scenes(storyboard_json)

    producer = state["ui_agents"].get("capcut_producer")
    if not producer:
        raise ValueError("Agent 'capcut_producer' not configured")

    producer["status"] = "WORKING"
    producer["current_task"] = "Đang áp dụng thay đổi animation / nhạc / phụ đề vào CapCut..."
    await send_json({"type": "STATE_UPDATE", "payload": build_ui_payload(state)})
    await send_json({
        "type": "AGENT_SCREEN_UPDATE",
        "agent_id": "capcut_producer",
        "mode": "TERMINAL",
        "content": f"$ capcut-pc --edit\n> {instruction}\n[Status] Translating instruction to keyframes & timeline...",
    })

    current_spec = load_capcut_spec(mission_dir)
    updated_spec, summary_vi, in_tok, out_tok = await asyncio.to_thread(
        run_capcut_instruction_agent,
        instruction,
        current_spec,
        scenes,
        producer["current_model"],
        producer.get("thinking_level", "LOW"),
        mission_id,
    )
    spec_json = save_capcut_spec(mission_dir, updated_spec)
    state = track_usage(state, "capcut_producer", in_tok, out_tok)

    sync_res = await asyncio.to_thread(
        sync_mission_to_capcut_pc,
        mission_id,
        mission_dir,
        storyboard_json,
        aspect_ratio,
        updated_spec,
    )
    status_json = json.dumps(sync_res, ensure_ascii=False, indent=2)
    save_artifact_file("capcut_pc_status.json", status_json, mission_id=mission_id)

    state["artifacts"]["capcut_edit_spec.json"] = spec_json
    state["artifacts"]["capcut_pc_status.json"] = status_json
    producer["status"] = "IDLE"
    producer["active_artifacts"] = ["capcut_pc_status.json", "capcut_edit_spec.json"]
    producer["current_task"] = summary_vi

    await send_json({
        "type": "AGENT_SCREEN_UPDATE",
        "agent_id": "capcut_producer",
        "mode": "TERMINAL",
        "content": f"$ capcut-pc --updated ({in_tok + out_tok} tok)\n> {summary_vi}\n{status_json[:800]}",
    })
    upsert_mission_record(state, "COMPLETED")
    await send_json({"type": "STATE_UPDATE", "payload": build_ui_payload(state)})
    await send_json({
        "type": "MISSION_IMAGES_UPDATED",
        "mission_id": mission_id,
        "files": ["capcut_pc_status.json"],
        "artifacts": state["artifacts"],
    })


async def run_mission_capcut_approve(
    mission_id: str,
    ui_agents: Dict[str, Any],
    send_json,
) -> None:
    from skills.capcut_pc_sync import load_capcut_spec, save_capcut_spec, sync_mission_to_capcut_pc

    state, style_kit, mission_dir = _hydrate_saved_mission_state(mission_id, ui_agents)
    storyboard_json = state["artifacts"]["storyboard.json"]
    aspect_ratio = str(style_kit.get("aspect_ratio", "9:16"))

    spec = load_capcut_spec(mission_dir)
    spec["status"] = "APPROVED"
    spec_json = save_capcut_spec(mission_dir, spec)
    sync_res = await asyncio.to_thread(
        sync_mission_to_capcut_pc,
        mission_id,
        mission_dir,
        storyboard_json,
        aspect_ratio,
        spec,
    )
    sync_res["status"] = "APPROVED"
    status_json = json.dumps(sync_res, ensure_ascii=False, indent=2)
    save_artifact_file("capcut_pc_status.json", status_json, mission_id=mission_id)

    state["artifacts"]["capcut_edit_spec.json"] = spec_json
    state["artifacts"]["capcut_pc_status.json"] = status_json
    producer = state["ui_agents"].get("capcut_producer")
    if producer:
        producer["status"] = "IDLE"
        producer["active_artifacts"] = ["capcut_pc_status.json", "capcut_edit_spec.json"]
        producer["current_task"] = f"Đã duyệt chốt bản CapCut cuối: {sync_res.get('project_name', mission_id)}"

    await send_json({
        "type": "AGENT_SCREEN_UPDATE",
        "agent_id": "capcut_producer",
        "mode": "TERMINAL",
        "content": f"$ capcut-pc --approved\n> Đã duyệt chốt bản video cuối cho {sync_res.get('project_name')}",
    })
    upsert_mission_record(state, "COMPLETED")
    await send_json({"type": "STATE_UPDATE", "payload": build_ui_payload(state)})
    await send_json({
        "type": "MISSION_IMAGES_UPDATED",
        "mission_id": mission_id,
        "files": ["capcut_pc_status.json"],
        "artifacts": state["artifacts"],
    })


AGENT_PATCH_ARTIFACT_MAP = {
    "ceo": "project_plan.json",
    "trend_hunter": "market_brief.md",
    "media_director": "storyboard.json",
    "qa_publisher": "publish_package.md",
}


async def run_patch_agent_artifact(
    mission_id: str,
    agent_id: str,
    instruction: str,
    target_scene: Optional[int],
    ui_agents: Dict[str, Any],
    send_json,
) -> None:
    state, style_kit, mission_dir = _hydrate_saved_mission_state(mission_id, ui_agents)
    artifacts = state["artifacts"]
    aspect_ratio = str(style_kit.get("aspect_ratio", "9:16"))

    agent = state["ui_agents"].get(agent_id)
    if not agent:
        raise ValueError(f"Unknown agent '{agent_id}'")

    agent["status"] = "WORKING"
    agent["target_zone"] = None
    agent["current_task"] = "Đang sửa cục bộ theo yêu cầu..."
    await send_json({"type": "STATE_UPDATE", "payload": build_ui_payload(state)})

    if agent_id == "capcut_producer":
        await run_mission_capcut_instruction(mission_id, instruction, ui_agents, send_json)
        return

    if agent_id == "visual_artist":
        from skills.browser_image_gen import generate_scenes_with_browser
        from skills.capcut_exporter import export_capcut_package, parse_storyboard_scenes
        from skills.google_flow import generate_scenes_with_google_flow
        from skills.video_renderer import render_final_video
        from skills.watermark_remover import remove_watermarks_batch

        storyboard_json = artifacts.get("storyboard.json", "")
        scenes = _enrich_scenes_with_style(parse_storyboard_scenes(storyboard_json), storyboard_json, style_kit)
        scene_num = int(target_scene or 1)
        matched = next((s for s in scenes if s["scene_number"] == scene_num), None)
        base_prompt = matched["visual_prompt"] if matched else ""
        media_type = matched.get("media_type", "image") if matched else "image"
        patched_prompt = f"{base_prompt}. Adjustment: {instruction}".strip(". ")

        async def _on_shot(b64_jpg: str) -> None:
            await send_json({"type": "AGENT_SCREEN_UPDATE", "agent_id": "visual_artist", "mode": "IMAGE", "content": b64_jpg})

        async def _on_status(msg: str) -> None:
            agent["current_task"] = msg
            await send_json({"type": "STATE_UPDATE", "payload": build_ui_payload(state)})

        target_list = [{"scene_number": scene_num, "media_type": media_type, "visual_prompt": patched_prompt}]
        flow_res = await generate_scenes_with_google_flow(
            target_list,
            mission_dir,
            aspect_ratio=aspect_ratio,
            on_screenshot=_on_shot,
            on_status=_on_status,
        )
        flow_videos = flow_res.get("videos", [])
        remaining_scenes = flow_res.get("remaining_scenes", [])
        if remaining_scenes:
            await generate_scenes_with_browser(
                remaining_scenes,
                mission_dir,
                on_screenshot=_on_shot,
                on_status=_on_status,
            )

        clean_images = await asyncio.to_thread(remove_watermarks_batch, mission_dir, mission_dir)
        raw_scenes = parse_storyboard_scenes(storyboard_json)
        await asyncio.to_thread(render_final_video, raw_scenes, mission_dir, aspect_ratio, True)
        srt_content, manifest_json = await asyncio.to_thread(export_capcut_package, storyboard_json, mission_dir, aspect_ratio)

        state["artifacts"]["subtitles.srt"] = srt_content
        state["artifacts"]["capcut_package_manifest.json"] = manifest_json
        agent["active_artifacts"] = [*flow_videos, *clean_images, "subtitles.srt", "capcut_package_manifest.json"]
        agent["status"] = "IDLE"
        agent["current_task"] = f"Đã vẽ lại cảnh #{scene_num}"
        upsert_mission_record(state, "COMPLETED")
        await send_json({"type": "STATE_UPDATE", "payload": build_ui_payload(state)})
        await send_json({
            "type": "MISSION_IMAGES_UPDATED",
            "mission_id": mission_id,
            "files": [*flow_videos, *clean_images],
            "artifacts": state["artifacts"],
        })
        return

    filename = AGENT_PATCH_ARTIFACT_MAP.get(agent_id)
    if not filename or filename not in artifacts:
        raise ValueError(f"Artifact '{filename}' not found in mission '{mission_id}'")

    await send_json({
        "type": "AGENT_SCREEN_UPDATE",
        "agent_id": agent_id,
        "mode": "TERMINAL",
        "content": f"$ patch {filename} --instruction\n> {instruction}\n[Status] Patching locally...",
    })

    patched_text, in_tok, out_tok = await asyncio.to_thread(
        run_patch_agent,
        agent_id,
        filename,
        artifacts[filename],
        instruction,
        agent["current_model"],
        agent.get("thinking_level", "MEDIUM"),
        mission_id,
    )
    state["artifacts"][filename] = patched_text
    state = track_usage(state, agent_id, in_tok, out_tok)

    if agent_id == "media_director":
        from skills.capcut_exporter import export_capcut_package
        srt_content, manifest_json = await asyncio.to_thread(export_capcut_package, patched_text, mission_dir, aspect_ratio)
        state["artifacts"]["subtitles.srt"] = srt_content
        state["artifacts"]["capcut_package_manifest.json"] = manifest_json

    await send_json({
        "type": "AGENT_SCREEN_UPDATE",
        "agent_id": agent_id,
        "mode": "TERMINAL",
        "content": f"$ patch {filename} --done ({in_tok + out_tok} tok)\n{patched_text[:1000]}",
    })

    agent["active_artifacts"] = [filename]
    agent["status"] = "IDLE"
    agent["current_task"] = f"Đã cập nhật {filename}"
    upsert_mission_record(state, "COMPLETED")
    await send_json({"type": "STATE_UPDATE", "payload": build_ui_payload(state)})


def route_after_ceo(state: OfficeState) -> str:
    if state.get("dispatch_mode", "discuss") == "discuss":
        return "dispatch_gate"
    return get_next_step(state.get("pipeline", []), "ceo_dispatch") or "media_storyboard"


def route_after_dispatch_gate(state: OfficeState) -> str:
    target_floors = state.get("target_floors", ["video_floor"])
    if "video_floor" not in target_floors:
        return "dev_handoff"
    return get_next_step(state.get("pipeline", []), "ceo_dispatch") or "media_storyboard"


def route_after_rnd(state: OfficeState) -> str:
    return "strategy_gate" if state.get("control_mode", "strict") == "strict" else "media_storyboard"


def build_office_graph(checkpointer=None):
    workflow = StateGraph(OfficeState)
    workflow.add_node("ceo_dispatch", ceo_dispatch_node)
    workflow.add_node("dispatch_gate", dispatch_gate_node)
    workflow.add_node("dev_handoff", dev_handoff_node)
    workflow.add_node("rnd_research", rnd_research_node)
    workflow.add_node("strategy_gate", strategy_gate_node)
    workflow.add_node("media_storyboard", media_storyboard_node)
    workflow.add_node("parallel_production", parallel_production_node)
    workflow.add_node("video_assembly", video_assembly_node)
    workflow.add_node("capcut_sync", capcut_sync_node)
    workflow.add_node("qa_publish", qa_publish_node)

    workflow.set_entry_point("ceo_dispatch")
    workflow.add_conditional_edges(
        "ceo_dispatch",
        route_after_ceo,
        {
            "dispatch_gate": "dispatch_gate",
            "rnd_research": "rnd_research",
            "media_storyboard": "media_storyboard",
        },
    )
    workflow.add_conditional_edges(
        "dispatch_gate",
        route_after_dispatch_gate,
        {
            "dev_handoff": "dev_handoff",
            "rnd_research": "rnd_research",
            "media_storyboard": "media_storyboard",
        },
    )
    workflow.add_edge("dev_handoff", END)
    workflow.add_conditional_edges(
        "rnd_research",
        route_after_rnd,
        {
            "strategy_gate": "strategy_gate",
            "media_storyboard": "media_storyboard",
        },
    )
    workflow.add_edge("strategy_gate", "media_storyboard")
    workflow.add_edge("media_storyboard", "parallel_production")
    workflow.add_edge("parallel_production", "video_assembly")
    workflow.add_edge("video_assembly", "capcut_sync")
    workflow.add_edge("capcut_sync", "qa_publish")
    workflow.add_edge("qa_publish", END)

    return workflow.compile(
        checkpointer=checkpointer or MemorySaver(),
        interrupt_after=["dispatch_gate", "strategy_gate", "media_storyboard"],
    )
