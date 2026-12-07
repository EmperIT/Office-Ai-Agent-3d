import asyncio
import copy
from datetime import datetime, timezone
import json
import os
import tempfile
import threading
from typing import Any, Dict, List, Optional

from langgraph.checkpoint.memory import MemorySaver
from langgraph.config import get_stream_writer
from langgraph.graph import END, StateGraph

from agents import (
    ARTIFACTS_DIR,
    get_mission_artifacts_dir,
    run_ceo_agent,
    run_dev_agent,
    run_image_artist_agent,
    run_media_agent,
    run_patch_agent,
    run_rnd_agent,
    save_artifact_file,
)
from state import OfficeState

# Pricing in USD per 1,000 tokens: (input_rate, output_rate)
MODEL_PRICING: Dict[str, tuple[float, float]] = {
    "gemini-4-hydrogen":      (0.0003,  0.0015),
    "gemini-4-neon":          (0.0006,  0.0025),
    "gemini-4-carbon":        (0.00125, 0.01),
    "gemini-4-argon":         (0.0004,  0.0018),
    "gemini-2.5-flash-image": (0.0003,  0.03),
    "imagen-3.0-generate-002": (0.0,    0.03),
}
DEFAULT_PRICING = (0.0003, 0.0015)

CANONICAL_PIPELINE = ["rnd_research", "media_storyboard", "dev_studio"]
STEP_TO_ZONE = {
    "rnd_research": "RND_LAB",
    "media_storyboard": "MEDIA_STUDIO",
    "dev_studio": "DEV_STUDIO",
}
ZONE_LABELS = {
    "RND_LAB": "Phòng R&D",
    "MEDIA_STUDIO": "Xưởng Video",
    "DEV_STUDIO": "Phòng Dev",
}


LEDGER_PATH = os.path.join(ARTIFACTS_DIR, "usage_ledger.json")
MISSIONS_INDEX_PATH = os.path.join(ARTIFACTS_DIR, "missions_index.json")
_ledger_lock = threading.Lock()
_missions_lock = threading.Lock()


def _write_json_atomic_unlocked(target_path: str, payload: Any, prefix: str) -> None:
    os.makedirs(ARTIFACTS_DIR, exist_ok=True)
    tmp_path = None
    try:
        with tempfile.NamedTemporaryFile(
            mode="w",
            encoding="utf-8",
            dir=ARTIFACTS_DIR,
            prefix=prefix,
            suffix=".tmp",
            delete=False,
        ) as tmp_file:
            tmp_path = tmp_file.name
            json.dump(payload, tmp_file, ensure_ascii=False, indent=2)
            tmp_file.flush()
            os.fsync(tmp_file.fileno())
        os.replace(tmp_path, target_path)
    except Exception:
        if tmp_path and os.path.exists(tmp_path):
            try:
                os.remove(tmp_path)
            except OSError:
                pass
        raise


def _default_ledger() -> Dict[str, Any]:
    return {
        "all_time_tokens": 0,
        "all_time_cost_usd": 0.0,
        "total_missions_completed": 0,
        "daily_stats": {},
    }


def _read_ledger_unlocked() -> Dict[str, Any]:
    if not os.path.exists(LEDGER_PATH):
        return _default_ledger()
    try:
        with open(LEDGER_PATH, "r", encoding="utf-8") as f:
            data = json.load(f)
        if not isinstance(data, dict):
            return _default_ledger()
        return {
            "all_time_tokens": int(data.get("all_time_tokens", 0)),
            "all_time_cost_usd": float(data.get("all_time_cost_usd", 0.0)),
            "total_missions_completed": int(data.get("total_missions_completed", 0)),
            "daily_stats": data.get("daily_stats", {}) if isinstance(data.get("daily_stats"), dict) else {},
        }
    except Exception:
        return _default_ledger()


def _write_ledger_atomic_unlocked(ledger: Dict[str, Any]) -> None:
    _write_json_atomic_unlocked(LEDGER_PATH, ledger, "usage_ledger_")


def _read_missions_index_unlocked() -> List[Dict[str, Any]]:
    if not os.path.exists(MISSIONS_INDEX_PATH):
        return []
    try:
        with open(MISSIONS_INDEX_PATH, "r", encoding="utf-8") as f:
            data = json.load(f)
        return [item for item in data if isinstance(item, dict)] if isinstance(data, list) else []
    except Exception:
        return []


def list_missions_index() -> List[Dict[str, Any]]:
    with _missions_lock:
        return list(_read_missions_index_unlocked())


def upsert_mission_record(state: OfficeState, status: str) -> None:
    """Create or update a mission entry in backend/artifacts/missions_index.json."""
    mission_id = state.get("mission_id")
    if not mission_id:
        return

    mission_dir = get_mission_artifacts_dir(mission_id)
    disk_files = [
        f for f in os.listdir(mission_dir)
        if os.path.isfile(os.path.join(mission_dir, f))
    ] if os.path.isdir(mission_dir) else []
    all_files = sorted(set(list(state.get("artifacts", {}).keys()) + disk_files))

    now_iso = datetime.now(timezone.utc).isoformat()
    with _missions_lock:
        missions = _read_missions_index_unlocked()
        existing = next((m for m in missions if m.get("mission_id") == mission_id), None)
        created_at = existing.get("created_at", now_iso) if existing else now_iso

        record = {
            "mission_id": mission_id,
            "prompt": state.get("user_prompt", ""),
            "created_at": created_at,
            "updated_at": now_iso,
            "status": status,
            "pipeline": list(state.get("pipeline", [])),
            "total_tokens": int(state.get("total_tokens_used", 0)),
            "cost_usd": round(float(state.get("estimated_cost_usd", 0.0)), 5),
            "files": all_files,
        }

        filtered = [m for m in missions if m.get("mission_id") != mission_id]
        filtered.insert(0, record)
        _write_json_atomic_unlocked(MISSIONS_INDEX_PATH, filtered, "missions_index_")


def get_mission_file_path(mission_id: str, filename: str) -> Optional[str]:
    """Safely resolve a file path inside a mission's artifacts directory."""
    safe_id = os.path.basename((mission_id or "").strip())
    safe_name = os.path.basename((filename or "").strip())
    if not safe_id or not safe_name:
        return None
    mission_dir = os.path.join(ARTIFACTS_DIR, "missions", safe_id)
    return os.path.join(mission_dir, safe_name)


def get_mission_details(mission_id: str) -> Optional[Dict[str, Any]]:
    """Return mission metadata and all saved text artifact contents from disk."""
    safe_id = os.path.basename(mission_id.strip())
    if not safe_id:
        return None

    with _missions_lock:
        missions = _read_missions_index_unlocked()
        record = next((m for m in missions if m.get("mission_id") == safe_id), None)

    mission_dir = os.path.join(ARTIFACTS_DIR, "missions", safe_id)
    if not record and not os.path.isdir(mission_dir):
        return None

    binary_exts = (".png", ".jpg", ".jpeg", ".webp", ".gif", ".mp4", ".mov", ".webm")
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
            "created_at": "",
            "status": "COMPLETED",
            "pipeline": [],
            "total_tokens": 0,
            "cost_usd": 0.0,
            "files": disk_files,
        },
        "artifacts": artifacts,
    }


def get_ledger_summary() -> Dict[str, Any]:
    with _ledger_lock:
        ledger = _read_ledger_unlocked()
        return {
            "all_time_tokens": ledger["all_time_tokens"],
            "all_time_cost_usd": round(ledger["all_time_cost_usd"], 5),
            "total_missions_completed": ledger["total_missions_completed"],
            "daily_stats": ledger["daily_stats"],
        }


def record_ledger_usage(tokens: int, cost_usd: float) -> Dict[str, Any]:
    today_key = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    with _ledger_lock:
        ledger = _read_ledger_unlocked()
        ledger["all_time_tokens"] += max(0, int(tokens))
        ledger["all_time_cost_usd"] = round(ledger["all_time_cost_usd"] + max(0.0, float(cost_usd)), 8)

        day_entry = ledger["daily_stats"].get(today_key, {"tokens": 0, "cost_usd": 0.0, "missions_completed": 0})
        day_entry["tokens"] = int(day_entry.get("tokens", 0)) + max(0, int(tokens))
        day_entry["cost_usd"] = round(float(day_entry.get("cost_usd", 0.0)) + max(0.0, float(cost_usd)), 8)
        day_entry["missions_completed"] = int(day_entry.get("missions_completed", 0))
        ledger["daily_stats"][today_key] = day_entry

        _write_ledger_atomic_unlocked(ledger)
        return ledger


def record_ledger_mission_complete() -> Dict[str, Any]:
    today_key = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    with _ledger_lock:
        ledger = _read_ledger_unlocked()
        ledger["total_missions_completed"] += 1

        day_entry = ledger["daily_stats"].get(today_key, {"tokens": 0, "cost_usd": 0.0, "missions_completed": 0})
        day_entry["missions_completed"] = int(day_entry.get("missions_completed", 0)) + 1
        ledger["daily_stats"][today_key] = day_entry

        _write_ledger_atomic_unlocked(ledger)
        return ledger


def build_ui_payload(state: OfficeState) -> Dict[str, Any]:
    return {
        "mission_id": state.get("mission_id", ""),
        "ui_agents": copy.deepcopy(state["ui_agents"]),
        "artifacts": dict(state["artifacts"]),
        "pipeline": list(state.get("pipeline", [])),
        "total_tokens": state["total_tokens_used"],
        "cost_usd": round(state["estimated_cost_usd"], 5),
        "pending_approval": state.get("pending_approval"),
        "is_mission_complete": bool(state.get("is_mission_complete", False)),
        "ledger": get_ledger_summary(),
    }


def emit_ui_state(state: OfficeState) -> None:
    """Push intermediate WORKING / MOVING states over LangGraph custom stream."""
    try:
        writer = get_stream_writer()
        if writer:
            writer({"type": "STATE_UPDATE", "payload": build_ui_payload(state)})
    except Exception:
        pass


def emit_screen_update(agent_id: str, mode: str, content: str) -> None:
    """Push live terminal/browser screen frames over LangGraph custom stream."""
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


def resolve_pipeline(plan_dict: Dict[str, Any]) -> List[str]:
    raw_pipeline = plan_dict.get("pipeline")
    if isinstance(raw_pipeline, list):
        filtered = [step for step in CANONICAL_PIPELINE if step in raw_pipeline]
        if filtered:
            return filtered
    return list(CANONICAL_PIPELINE)


def get_next_step(pipeline: List[str], current_step: str) -> Optional[str]:
    if current_step == "ceo_dispatch":
        return pipeline[0] if pipeline else None
    if current_step in pipeline:
        idx = pipeline.index(current_step)
        if idx + 1 < len(pipeline):
            return pipeline[idx + 1]
    return None


def summarize_storyboard_for_dev(raw_storyboard: str) -> str:
    """Extract only scene timing and voiceover to minimize tokens passed to Dev."""
    cleaned = (raw_storyboard or "").strip()
    if cleaned.startswith("```"):
        cleaned = cleaned.replace("```json", "").replace("```", "").strip()
    try:
        data = json.loads(cleaned)
        scenes = data.get("scenes", []) if isinstance(data, dict) else data
        if not isinstance(scenes, list):
            return ""
        lines = []
        for s in scenes:
            if isinstance(s, dict):
                lines.append(
                    f"- Scene {s.get('scene_number', '?')} ({s.get('duration_sec', '?')}s): {s.get('voiceover_vi', '')}"
                )
        return "\n".join(lines)
    except Exception:
        return ""


async def perform_handoff(
    state: OfficeState,
    agent_id: str,
    next_step: Optional[str],
    done_task: str,
) -> None:
    """Animate 3D character walking to next department for 1.2s to hand off artifacts."""
    agent = state["ui_agents"][agent_id]
    target_zone = STEP_TO_ZONE.get(next_step or "")
    if target_zone:
        agent["status"] = "MOVING"
        agent["target_zone"] = target_zone
        agent["current_task"] = f"Bàn giao hồ sơ sang {ZONE_LABELS.get(target_zone, target_zone)}"
        emit_ui_state(state)
        await asyncio.sleep(1.2)

    agent["status"] = "IDLE"
    agent["target_zone"] = None
    agent["current_task"] = done_task


async def ceo_dispatch_node(state: OfficeState) -> OfficeState:
    agent = state["ui_agents"]["ceo"]
    state["is_mission_complete"] = False
    agent["status"] = "WORKING"
    agent["target_zone"] = None
    agent["current_task"] = "Phân tích chỉ thị & định tuyến phòng ban"
    emit_ui_state(state)
    emit_screen_update("ceo", "TERMINAL", f"$ ceo-router --prompt\n> {state['user_prompt']}\n[Thinking] Analyzing required departments...")

    plan_json, in_tok, out_tok = await asyncio.to_thread(
        run_ceo_agent,
        state["user_prompt"],
        agent["current_model"],
        agent.get("thinking_level", "MINIMAL"),
        state.get("mission_id"),
    )
    emit_screen_update("ceo", "TERMINAL", f"$ ceo-router --output project_plan.json\n{plan_json[:900]}")
    plan_dict = parse_json_safe(plan_json)
    pipeline = resolve_pipeline(plan_dict)

    state["pipeline"] = pipeline
    state["artifacts"]["project_plan.json"] = plan_json
    state = track_usage(state, "ceo", in_tok, out_tok)
    agent["active_artifacts"] = ["project_plan.json"]
    upsert_mission_record(state, "RUNNING")

    next_step = get_next_step(pipeline, "ceo_dispatch")
    await perform_handoff(state, "ceo", next_step, f"Đã điều phối: {', '.join(pipeline)}")
    return state


async def rnd_research_node(state: OfficeState) -> OfficeState:
    agent = state["ui_agents"]["trend_hunter"]
    agent["status"] = "WORKING"
    agent["target_zone"] = None
    agent["current_task"] = "Tìm kiếm Google & nén Insight..."
    emit_ui_state(state)

    plan = parse_json_safe(state["artifacts"].get("project_plan.json", ""))
    research_focus = str(plan.get("research_focus", "")).strip()
    emit_screen_update("trend_hunter", "TERMINAL", f"$ rnd-analyst --focus\n> {research_focus or state['user_prompt']}\n[Status] Synthesizing market insights...")

    brief_md, in_tok, out_tok = await asyncio.to_thread(
        run_rnd_agent,
        state["user_prompt"],
        research_focus,
        agent["current_model"],
        agent.get("thinking_level", "LOW"),
        state.get("mission_id"),
    )
    emit_screen_update("trend_hunter", "TERMINAL", f"$ rnd-analyst --output market_brief.md\n{brief_md[:1000]}")

    state["artifacts"]["market_brief.md"] = brief_md
    state["rnd_scratchpad"] = []
    state = track_usage(state, "trend_hunter", in_tok, out_tok)
    agent["active_artifacts"] = ["market_brief.md"]

    next_step = get_next_step(state["pipeline"], "rnd_research")
    await perform_handoff(state, "trend_hunter", next_step, "Hoàn tất báo cáo thị trường")
    if next_step is None:
        state["is_mission_complete"] = True
        record_ledger_mission_complete()
        upsert_mission_record(state, "COMPLETED")
    else:
        upsert_mission_record(state, "RUNNING")
    return state


async def media_storyboard_node(state: OfficeState) -> OfficeState:
    agent = state["ui_agents"]["media_director"]
    agent["status"] = "WORKING"
    agent["target_zone"] = None
    agent["current_task"] = "Đang viết kịch bản & Prompt video..."
    emit_ui_state(state)

    plan = parse_json_safe(state["artifacts"].get("project_plan.json", ""))
    video_angle = str(plan.get("video_angle", "")).strip()
    brief = state["artifacts"].get("market_brief.md", "")
    emit_screen_update("media_director", "TERMINAL", f"$ media-director --angle\n> {video_angle or state['user_prompt']}\n[Status] Composing 60s storyboard...")

    storyboard_json, in_tok, out_tok = await asyncio.to_thread(
        run_media_agent,
        state["user_prompt"],
        video_angle,
        brief,
        agent["current_model"],
        agent.get("thinking_level", "MEDIUM"),
        state.get("mission_id"),
    )
    emit_screen_update("media_director", "TERMINAL", f"$ media-director --output storyboard.json\n{storyboard_json[:1000]}")

    state["artifacts"]["storyboard.json"] = storyboard_json
    state["media_scratchpad"] = []
    state = track_usage(state, "media_director", in_tok, out_tok)

    agent["active_artifacts"] = [
        name for name in ("market_brief.md", "storyboard.json") if name in state["artifacts"]
    ]
    agent["status"] = "WAITING_APPROVAL"
    agent["target_zone"] = None
    agent["current_task"] = "Chờ Giám đốc duyệt kịch bản"

    has_dev = "dev_studio" in state["pipeline"]
    state["pending_approval"] = {
        "department": "MEDIA_STUDIO",
        "artifact": "storyboard.json",
        "message": (
            "Kiểm tra & chỉnh sửa kịch bản trước khi xuất CapCut & chuyển sang Dev Studio:"
            if has_dev
            else "Kiểm tra & chỉnh sửa kịch bản trước khi xuất bộ tài nguyên CapCut (SRT + Manifest):"
        ),
        "action_label": (
            "✓ Phê duyệt, sinh ảnh sạch & chạy Dev Studio"
            if has_dev
            else "✓ Phê duyệt, sinh ảnh sạch & Xuất CapCut"
        ),
    }
    upsert_mission_record(state, "WAITING_APPROVAL")
    return state


async def media_production_node(state: OfficeState) -> OfficeState:
    """Generate scene images via Playwright/Tier2, strip watermarks, and export CapCut bundle."""
    from skills.browser_image_gen import generate_scenes_with_browser
    from skills.capcut_exporter import export_capcut_package, parse_storyboard_scenes
    from skills.watermark_remover import remove_watermarks_batch

    director = state["ui_agents"]["media_director"]
    director["status"] = "IDLE"
    director["target_zone"] = None
    director["current_task"] = "Đã chuyển giao sang Họa sĩ AI"

    artist = state["ui_agents"]["visual_artist"]
    artist["status"] = "WORKING"
    artist["target_zone"] = None
    artist["current_task"] = "Đang khởi động trình duyệt / sinh ảnh..."
    emit_ui_state(state)

    mission_id = state.get("mission_id")
    mission_dir = get_mission_artifacts_dir(mission_id)
    approved_storyboard = state["artifacts"].get("storyboard.json", "")
    save_artifact_file("storyboard.json", approved_storyboard, mission_id=mission_id)

    scenes = parse_storyboard_scenes(approved_storyboard)

    async def _on_shot(b64_jpg: str) -> None:
        emit_screen_update("visual_artist", "IMAGE", b64_jpg)

    async def _on_status(msg: str) -> None:
        artist["current_task"] = msg
        emit_ui_state(state)

    await generate_scenes_with_browser(
        scenes,
        mission_dir,
        on_screenshot=_on_shot,
        on_status=_on_status,
    )

    artist["current_task"] = "Đang xóa watermark cục bộ (0 token)..."
    emit_ui_state(state)
    clean_images = await asyncio.to_thread(remove_watermarks_batch, mission_dir, mission_dir)

    artist["current_task"] = "Đang xuất phụ đề SRT & CapCut Manifest..."
    emit_ui_state(state)
    srt_content, manifest_json = await asyncio.to_thread(
        export_capcut_package, approved_storyboard, mission_dir
    )

    state["artifacts"]["subtitles.srt"] = srt_content
    state["artifacts"]["capcut_package_manifest.json"] = manifest_json
    artist["active_artifacts"] = [
        *clean_images,
        "subtitles.srt",
        "capcut_package_manifest.json",
    ]

    next_step = get_next_step(state["pipeline"], "media_storyboard")
    await perform_handoff(
        state,
        "visual_artist",
        next_step,
        f"Hoàn tất {len(clean_images)} ảnh sạch & gói CapCut",
    )
    if next_step is None:
        state["is_mission_complete"] = True
        record_ledger_mission_complete()
        upsert_mission_record(state, "COMPLETED")
    else:
        upsert_mission_record(state, "RUNNING")
    return state


async def dev_studio_node(state: OfficeState) -> OfficeState:
    agent = state["ui_agents"]["fullstack_dev"]
    agent["status"] = "WORKING"
    agent["target_zone"] = None
    agent["current_task"] = "Đang viết mã nguồn index.html..."
    emit_ui_state(state)

    plan = parse_json_safe(state["artifacts"].get("project_plan.json", ""))
    web_goal = str(plan.get("web_goal", "")).strip()
    brief = state["artifacts"].get("market_brief.md", "")
    storyboard_summary = summarize_storyboard_for_dev(state["artifacts"].get("storyboard.json", ""))
    emit_screen_update("fullstack_dev", "TERMINAL", f"$ dev-studio --goal\n> {web_goal or state['user_prompt']}\n[Status] Generating responsive index.html...")

    code_html, in_tok, out_tok = await asyncio.to_thread(
        run_dev_agent,
        state["user_prompt"],
        web_goal,
        brief,
        storyboard_summary,
        agent["current_model"],
        agent.get("thinking_level", "HIGH"),
        state.get("mission_id"),
    )
    emit_screen_update("fullstack_dev", "TERMINAL", f"$ dev-studio --output index.html\n{code_html[:1100]}")

    state["artifacts"]["index.html"] = code_html
    state["dev_scratchpad"] = []
    state = track_usage(state, "fullstack_dev", in_tok, out_tok)
    agent["active_artifacts"] = [
        name for name in ("market_brief.md", "index.html") if name in state["artifacts"]
    ]
    agent["status"] = "IDLE"
    agent["target_zone"] = None
    agent["current_task"] = "Đã xuất file index.html"
    state["is_mission_complete"] = True
    record_ledger_mission_complete()
    upsert_mission_record(state, "COMPLETED")
    return state


async def run_mission_image_generation(
    mission_id: str,
    ui_agents: Dict[str, Any],
    send_json,
) -> None:
    """Generate/regenerate scene images for a saved mission without re-running CEO."""
    from skills.browser_image_gen import generate_scenes_with_browser
    from skills.capcut_exporter import export_capcut_package, parse_storyboard_scenes
    from skills.watermark_remover import remove_watermarks_batch

    details = get_mission_details(mission_id)
    if not details or "storyboard.json" not in details.get("artifacts", {}):
        raise ValueError(f"Storyboard not found for mission '{mission_id}'")

    mission_meta = details["mission"]
    artifacts = dict(details["artifacts"])
    storyboard_json = artifacts["storyboard.json"]
    mission_dir = get_mission_artifacts_dir(mission_id)

    state: OfficeState = {
        "mission_id": mission_id,
        "user_prompt": mission_meta.get("prompt", ""),
        "pipeline": list(mission_meta.get("pipeline", ["media_storyboard"])),
        "artifacts": artifacts,
        "rnd_scratchpad": [],
        "dev_scratchpad": [],
        "media_scratchpad": [],
        "ui_agents": copy.deepcopy(ui_agents),
        "total_tokens_used": int(mission_meta.get("total_tokens", 0)),
        "estimated_cost_usd": float(mission_meta.get("cost_usd", 0.0)),
        "pending_approval": None,
        "is_approved": True,
        "is_mission_complete": False,
    }

    artist = state["ui_agents"]["visual_artist"]
    artist["status"] = "WORKING"
    artist["target_zone"] = None
    artist["current_task"] = "Đang khởi động trình duyệt / sinh ảnh..."
    await send_json({"type": "STATE_UPDATE", "payload": build_ui_payload(state)})

    scenes = parse_storyboard_scenes(storyboard_json)

    async def _on_shot(b64_jpg: str) -> None:
        await send_json({
            "type": "AGENT_SCREEN_UPDATE",
            "agent_id": "visual_artist",
            "mode": "IMAGE",
            "content": b64_jpg,
        })

    async def _on_status(msg: str) -> None:
        artist["current_task"] = msg
        await send_json({"type": "STATE_UPDATE", "payload": build_ui_payload(state)})

    await generate_scenes_with_browser(
        scenes,
        mission_dir,
        on_screenshot=_on_shot,
        on_status=_on_status,
    )

    artist["current_task"] = "Đang xóa watermark cục bộ (0 token)..."
    await send_json({"type": "STATE_UPDATE", "payload": build_ui_payload(state)})
    clean_images = await asyncio.to_thread(remove_watermarks_batch, mission_dir, mission_dir)

    artist["current_task"] = "Đang cập nhật CapCut Manifest..."
    await send_json({"type": "STATE_UPDATE", "payload": build_ui_payload(state)})
    srt_content, manifest_json = await asyncio.to_thread(
        export_capcut_package, storyboard_json, mission_dir
    )

    state["artifacts"]["subtitles.srt"] = srt_content
    state["artifacts"]["capcut_package_manifest.json"] = manifest_json
    artist["status"] = "IDLE"
    artist["target_zone"] = None
    artist["current_task"] = f"Hoàn tất {len(clean_images)} ảnh sạch"
    artist["active_artifacts"] = [
        *clean_images,
        "subtitles.srt",
        "capcut_package_manifest.json",
    ]

    upsert_mission_record(state, mission_meta.get("status", "COMPLETED"))
    await send_json({"type": "STATE_UPDATE", "payload": build_ui_payload(state)})
    await send_json({
        "type": "MISSION_IMAGES_UPDATED",
        "mission_id": mission_id,
        "files": clean_images,
        "artifacts": state["artifacts"],
    })


AGENT_PATCH_ARTIFACT_MAP = {
    "ceo": "project_plan.json",
    "trend_hunter": "market_brief.md",
    "media_director": "storyboard.json",
    "fullstack_dev": "index.html",
}


async def run_patch_agent_artifact(
    mission_id: str,
    agent_id: str,
    instruction: str,
    target_scene: Optional[int],
    ui_agents: Dict[str, Any],
    send_json,
) -> None:
    """Stateful local patch: edit only the target agent's artifact without re-running prior steps."""
    details = get_mission_details(mission_id)
    if not details:
        raise ValueError(f"Mission '{mission_id}' not found")

    mission_meta = details["mission"]
    artifacts = dict(details["artifacts"])
    mission_dir = get_mission_artifacts_dir(mission_id)

    state: OfficeState = {
        "mission_id": mission_id,
        "user_prompt": mission_meta.get("prompt", ""),
        "pipeline": list(mission_meta.get("pipeline", [])),
        "artifacts": artifacts,
        "rnd_scratchpad": [],
        "dev_scratchpad": [],
        "media_scratchpad": [],
        "ui_agents": copy.deepcopy(ui_agents),
        "total_tokens_used": int(mission_meta.get("total_tokens", 0)),
        "estimated_cost_usd": float(mission_meta.get("cost_usd", 0.0)),
        "pending_approval": None,
        "is_approved": True,
        "is_mission_complete": False,
    }

    agent = state["ui_agents"].get(agent_id)
    if not agent:
        raise ValueError(f"Unknown agent '{agent_id}'")

    agent["status"] = "WORKING"
    agent["target_zone"] = None
    agent["current_task"] = "Đang sửa cục bộ theo yêu cầu..."
    await send_json({"type": "STATE_UPDATE", "payload": build_ui_payload(state)})

    if agent_id == "visual_artist":
        from skills.browser_image_gen import generate_scenes_with_browser
        from skills.capcut_exporter import export_capcut_package, parse_storyboard_scenes
        from skills.watermark_remover import remove_watermarks_batch

        storyboard_json = artifacts.get("storyboard.json", "")
        scenes = parse_storyboard_scenes(storyboard_json)
        scene_num = int(target_scene or 1)
        matched = next((s for s in scenes if s["scene_number"] == scene_num), None)
        base_prompt = matched["visual_prompt"] if matched else ""
        patched_prompt = f"{base_prompt}. Adjustment: {instruction}".strip(". ")

        async def _on_shot(b64_jpg: str) -> None:
            await send_json({
                "type": "AGENT_SCREEN_UPDATE",
                "agent_id": "visual_artist",
                "mode": "IMAGE",
                "content": b64_jpg,
            })

        await generate_scenes_with_browser(
            [{"scene_number": scene_num, "visual_prompt": patched_prompt}],
            mission_dir,
            on_screenshot=_on_shot,
        )
        clean_images = await asyncio.to_thread(remove_watermarks_batch, mission_dir, mission_dir)
        srt_content, manifest_json = await asyncio.to_thread(
            export_capcut_package, storyboard_json, mission_dir
        )
        state["artifacts"]["subtitles.srt"] = srt_content
        state["artifacts"]["capcut_package_manifest.json"] = manifest_json
        agent["active_artifacts"] = [*clean_images, "subtitles.srt", "capcut_package_manifest.json"]
        agent["status"] = "IDLE"
        agent["current_task"] = f"Đã vẽ lại cảnh #{scene_num}"
        upsert_mission_record(state, mission_meta.get("status", "COMPLETED"))
        await send_json({"type": "STATE_UPDATE", "payload": build_ui_payload(state)})
        await send_json({
            "type": "MISSION_IMAGES_UPDATED",
            "mission_id": mission_id,
            "files": clean_images,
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
        srt_content, manifest_json = await asyncio.to_thread(
            export_capcut_package, patched_text, mission_dir
        )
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
    upsert_mission_record(state, mission_meta.get("status", "COMPLETED"))
    await send_json({"type": "STATE_UPDATE", "payload": build_ui_payload(state)})


def route_after_ceo(state: OfficeState) -> str:
    return get_next_step(state.get("pipeline", []), "ceo_dispatch") or END


def route_after_rnd(state: OfficeState) -> str:
    return get_next_step(state.get("pipeline", []), "rnd_research") or END


def route_after_capcut(state: OfficeState) -> str:
    return get_next_step(state.get("pipeline", []), "media_storyboard") or END


def build_office_graph():
    workflow = StateGraph(OfficeState)
    workflow.add_node("ceo_dispatch", ceo_dispatch_node)
    workflow.add_node("rnd_research", rnd_research_node)
    workflow.add_node("media_storyboard", media_storyboard_node)
    workflow.add_node("media_production", media_production_node)
    workflow.add_node("dev_studio", dev_studio_node)

    workflow.set_entry_point("ceo_dispatch")
    workflow.add_conditional_edges(
        "ceo_dispatch",
        route_after_ceo,
        {
            "rnd_research": "rnd_research",
            "media_storyboard": "media_storyboard",
            "dev_studio": "dev_studio",
            END: END,
        },
    )
    workflow.add_conditional_edges(
        "rnd_research",
        route_after_rnd,
        {
            "media_storyboard": "media_storyboard",
            "dev_studio": "dev_studio",
            END: END,
        },
    )
    workflow.add_edge("media_storyboard", "media_production")
    workflow.add_conditional_edges(
        "media_production",
        route_after_capcut,
        {
            "dev_studio": "dev_studio",
            END: END,
        },
    )
    workflow.add_edge("dev_studio", END)

    memory = MemorySaver()
    return workflow.compile(
        checkpointer=memory,
        interrupt_after=["media_storyboard"],
    )
