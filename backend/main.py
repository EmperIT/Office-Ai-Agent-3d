from contextlib import asynccontextmanager
import copy
from datetime import datetime, timezone
import json
import os
import traceback
import uuid

import aiosqlite
from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from langgraph.checkpoint.sqlite.aio import AsyncSqliteSaver
from pydantic import BaseModel

from agents import client, get_mission_artifacts_dir, normalize_thinking_level
from core.office_db import (
    CHECKPOINT_DB_PATH,
    delete_style_kit,
    get_style_kit,
    init_db,
    list_dev_tasks_db,
    list_style_kits,
    update_dev_task_status_db,
    upsert_style_kit,
)
from orchestrator import (
    build_office_graph,
    build_ui_payload,
    get_ledger_summary,
    get_mission_details,
    get_mission_file_path,
    list_missions_index,
    parse_json_safe,
    queue_dev_task_from_plan,
    resolve_pipeline,
    revise_dispatch_plan,
    run_mission_capcut_approve,
    run_mission_capcut_instruction,
    run_mission_capcut_sync,
    run_mission_image_generation,
    run_mission_video_render,
    run_mission_voice_generation,
    run_patch_agent_artifact,
)
from skills.capcut_exporter import build_capcut_draft_zip
from skills.voice_tts import VIETNAMESE_VOICES

init_db()
office_graph = build_office_graph()


@asynccontextmanager
async def lifespan(app: FastAPI):
    global office_graph
    conn = None
    try:
        conn = await aiosqlite.connect(CHECKPOINT_DB_PATH)
        checkpointer = AsyncSqliteSaver(conn)
        await checkpointer.setup()
        office_graph = build_office_graph(checkpointer=checkpointer)
        print(f"[Harness] SQLite checkpointer active at {CHECKPOINT_DB_PATH}")
    except Exception as e:
        print(f"[Harness] Fallback to MemorySaver ({e})")
        office_graph = build_office_graph()
    yield
    if conn is not None:
        await conn.close()


app = FastAPI(title="AI 3D Video Studio Harness", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

DEFAULT_AGENT_CONFIGS = {
    "ceo": {"model": "gemini-4-hydrogen", "thinking_level": "MINIMAL"},
    "trend_hunter": {"model": "gemini-4-hydrogen", "thinking_level": "LOW"},
    "media_director": {"model": "gemini-4-hydrogen", "thinking_level": "MEDIUM"},
    "voice_producer": {"model": "edge-tts-vi", "thinking_level": "MINIMAL"},
    "visual_artist": {"model": "gemini-2.5-flash-image", "thinking_level": "MINIMAL"},
    "video_editor": {"model": "ffmpeg-capcut-local", "thinking_level": "MINIMAL"},
    "capcut_producer": {"model": "gemini-4-hydrogen", "thinking_level": "LOW"},
    "qa_publisher": {"model": "gemini-4-hydrogen", "thinking_level": "LOW"},
}


def get_initial_state(
    prompt: str,
    style_kit_id: str = "tech_review_fast",
    control_mode: str = "strict",
    dispatch_mode: str = "discuss",
):
    mission_id = f"mission_{datetime.now(timezone.utc).strftime('%Y%m%d_%H%M%S')}_{uuid.uuid4().hex[:6]}"
    style_kit = get_style_kit(style_kit_id)
    return {
        "mission_id": mission_id,
        "user_prompt": prompt,
        "style_kit_id": style_kit["id"],
        "style_kit": style_kit,
        "control_mode": control_mode if control_mode in ("strict", "standard") else "strict",
        "dispatch_mode": dispatch_mode if dispatch_mode in ("discuss", "direct_video") else "discuss",
        "target_floors": ["video_floor"],
        "pipeline": [],
        "artifacts": {},
        "rnd_scratchpad": [],
        "media_scratchpad": [],
        "total_tokens_used": 0,
        "estimated_cost_usd": 0.0,
        "qa_score": 0,
        "warnings": [],
        "pending_approval": None,
        "is_approved": False,
        "is_mission_complete": False,
        "ui_agents": {
            "ceo": {
                "zone": "AI_CORE",
                "target_zone": None,
                "status": "IDLE",
                "current_model": DEFAULT_AGENT_CONFIGS["ceo"]["model"],
                "thinking_level": DEFAULT_AGENT_CONFIGS["ceo"]["thinking_level"],
                "context_tokens": 0,
                "current_task": "Sẵn sàng điều phối",
                "active_artifacts": [],
            },
            "trend_hunter": {
                "zone": "STRATEGY_ROOM",
                "target_zone": None,
                "status": "IDLE",
                "current_model": DEFAULT_AGENT_CONFIGS["trend_hunter"]["model"],
                "thinking_level": DEFAULT_AGENT_CONFIGS["trend_hunter"]["thinking_level"],
                "context_tokens": 0,
                "current_task": "Chờ lệnh nghiên cứu",
                "active_artifacts": [],
            },
            "media_director": {
                "zone": "CREATIVE_STUDIO",
                "target_zone": None,
                "status": "IDLE",
                "current_model": DEFAULT_AGENT_CONFIGS["media_director"]["model"],
                "thinking_level": DEFAULT_AGENT_CONFIGS["media_director"]["thinking_level"],
                "context_tokens": 0,
                "current_task": "Chờ brief kịch bản",
                "active_artifacts": [],
            },
            "visual_artist": {
                "zone": "CREATIVE_STUDIO",
                "target_zone": None,
                "status": "IDLE",
                "current_model": DEFAULT_AGENT_CONFIGS["visual_artist"]["model"],
                "thinking_level": DEFAULT_AGENT_CONFIGS["visual_artist"]["thinking_level"],
                "context_tokens": 0,
                "current_task": "Chờ duyệt kịch bản",
                "active_artifacts": [],
            },
            "voice_producer": {
                "zone": "VOICE_LAB",
                "target_zone": None,
                "status": "IDLE",
                "current_model": DEFAULT_AGENT_CONFIGS["voice_producer"]["model"],
                "thinking_level": DEFAULT_AGENT_CONFIGS["voice_producer"]["thinking_level"],
                "context_tokens": 0,
                "current_task": "Sẵn sàng thu âm TTS",
                "active_artifacts": [],
            },
            "video_editor": {
                "zone": "PUBLISH_CENTER",
                "target_zone": None,
                "status": "IDLE",
                "current_model": DEFAULT_AGENT_CONFIGS["video_editor"]["model"],
                "thinking_level": DEFAULT_AGENT_CONFIGS["video_editor"]["thinking_level"],
                "context_tokens": 0,
                "current_task": "Chờ dựng MP4 & SRT",
                "active_artifacts": [],
            },
            "capcut_producer": {
                "zone": "PUBLISH_CENTER",
                "target_zone": None,
                "status": "IDLE",
                "current_model": DEFAULT_AGENT_CONFIGS["capcut_producer"]["model"],
                "thinking_level": DEFAULT_AGENT_CONFIGS["capcut_producer"]["thinking_level"],
                "context_tokens": 0,
                "current_task": "Sẵn sàng đồng bộ CapCut PC",
                "active_artifacts": [],
            },
            "qa_publisher": {
                "zone": "QA_STATION",
                "target_zone": None,
                "status": "IDLE",
                "current_model": DEFAULT_AGENT_CONFIGS["qa_publisher"]["model"],
                "thinking_level": DEFAULT_AGENT_CONFIGS["qa_publisher"]["thinking_level"],
                "context_tokens": 0,
                "current_task": "Chờ kiểm duyệt & SEO",
                "active_artifacts": [],
            },
        },
    }


async def stream_graph_events(websocket: WebSocket, initial_input, config: dict) -> None:
    async for mode, chunk in office_graph.astream(
        initial_input, config, stream_mode=["values", "custom"]
    ):
        if mode == "custom":
            await websocket.send_json(chunk)
        elif mode == "values":
            await websocket.send_json({
                "type": "STATE_UPDATE",
                "payload": build_ui_payload(chunk),
            })


@app.websocket("/ws/office/{session_id}")
async def office_websocket(websocket: WebSocket, session_id: str):
    await websocket.accept()
    config = {"configurable": {"thread_id": session_id}}

    await websocket.send_json({
        "type": "CONFIG_SYNC",
        "configs": DEFAULT_AGENT_CONFIGS,
        "ledger": get_ledger_summary(),
        "style_kits": list_style_kits(),
        "voices": VIETNAMESE_VOICES,
        "dev_tasks": list_dev_tasks_db(),
    })

    # Restore paused / active session state from SQLite checkpointer on reconnect
    try:
        snapshot = await office_graph.aget_state(config)
        if snapshot and snapshot.values and "ui_agents" in snapshot.values:
            await websocket.send_json({
                "type": "STATE_UPDATE",
                "payload": build_ui_payload(snapshot.values),
            })
    except Exception:
        pass

    try:
        while True:
            data = await websocket.receive_text()
            command = json.loads(data)
            action = command.get("action")

            try:
                if action == "START_MISSION":
                    style_kit_id = command.get("style_kit_id") or "tech_review_fast"
                    control_mode = command.get("control_mode") or "strict"
                    dispatch_mode = command.get("dispatch_mode") or "discuss"
                    initial_state = get_initial_state(
                        command["prompt"],
                        style_kit_id=style_kit_id,
                        control_mode=control_mode,
                        dispatch_mode=dispatch_mode,
                    )
                    await stream_graph_events(websocket, initial_state, config)

                elif action == "DISCUSS_DISPATCH":
                    feedback = str(command.get("feedback") or "").strip()
                    if not feedback:
                        continue
                    snap = await office_graph.aget_state(config)
                    if snap and snap.values:
                        revised_state = await revise_dispatch_plan(snap.values, feedback)
                        await office_graph.aupdate_state(config, {
                            "artifacts": revised_state["artifacts"],
                            "target_floors": revised_state["target_floors"],
                            "pipeline": revised_state["pipeline"],
                            "ui_agents": revised_state["ui_agents"],
                            "total_tokens_used": revised_state["total_tokens_used"],
                            "estimated_cost_usd": revised_state["estimated_cost_usd"],
                        })
                        snap_after = await office_graph.aget_state(config)
                        if snap_after and snap_after.values:
                            await websocket.send_json({
                                "type": "STATE_UPDATE",
                                "payload": build_ui_payload(snap_after.values),
                            })

                elif action == "APPROVE_AND_RESUME":
                    updated_artifacts = command.get("edited_artifacts", {})
                    snap = await office_graph.aget_state(config)
                    current_values = snap.values if snap and snap.values else {}
                    pending = current_values.get("pending_approval") or {}

                    update_patch = {
                        "artifacts": updated_artifacts,
                        "pending_approval": None,
                        "is_approved": True,
                    }

                    if pending.get("gate_type") == "DISPATCH":
                        raw_floors = command.get("target_floors")
                        plan_dict = parse_json_safe(updated_artifacts.get("project_plan.json", ""))
                        if isinstance(raw_floors, list):
                            floors = [f for f in ("video_floor", "dev_floor") if f in raw_floors] or ["video_floor"]
                        else:
                            floors = current_values.get("target_floors", ["video_floor"])
                        update_patch["target_floors"] = floors
                        update_patch["pipeline"] = resolve_pipeline(plan_dict, floors)

                        if "dev_floor" in floors:
                            merged_for_dev = copy.deepcopy(current_values)
                            merged_for_dev["artifacts"] = updated_artifacts
                            queue_dev_task_from_plan(merged_for_dev)

                    if command.get("style_kit_id"):
                        kit = get_style_kit(command.get("style_kit_id"))
                        if command.get("tts_voice"):
                            kit["tts_voice"] = command["tts_voice"]
                        update_patch["style_kit_id"] = kit["id"]
                        update_patch["style_kit"] = kit
                    elif command.get("tts_voice") and current_values.get("style_kit"):
                        kit = copy.deepcopy(current_values["style_kit"])
                        kit["tts_voice"] = command["tts_voice"]
                        update_patch["style_kit"] = kit

                    await office_graph.aupdate_state(config, update_patch)
                    await stream_graph_events(websocket, None, config)

                elif action == "GENERATE_MISSION_IMAGES":
                    target_mission_id = command.get("mission_id", "")
                    base_agents = get_initial_state("")["ui_agents"]
                    await run_mission_image_generation(target_mission_id, base_agents, websocket.send_json)

                elif action == "GENERATE_MISSION_VOICE":
                    target_mission_id = command.get("mission_id", "")
                    voice_override = command.get("tts_voice")
                    base_agents = get_initial_state("")["ui_agents"]
                    await run_mission_voice_generation(
                        target_mission_id,
                        base_agents,
                        websocket.send_json,
                        voice_override=voice_override,
                    )

                elif action == "RENDER_MISSION_VIDEO":
                    target_mission_id = command.get("mission_id", "")
                    base_agents = get_initial_state("")["ui_agents"]
                    await run_mission_video_render(target_mission_id, base_agents, websocket.send_json)

                elif action == "SYNC_TO_CAPCUT":
                    target_mission_id = command.get("mission_id", "")
                    base_agents = get_initial_state("")["ui_agents"]
                    await run_mission_capcut_sync(target_mission_id, base_agents, websocket.send_json)

                elif action == "UPDATE_CAPCUT_PROJECT":
                    target_mission_id = command.get("mission_id", "")
                    instruction = command.get("instruction", "")
                    base_agents = get_initial_state("")["ui_agents"]
                    await run_mission_capcut_instruction(
                        target_mission_id,
                        instruction,
                        base_agents,
                        websocket.send_json,
                    )

                elif action == "APPROVE_CAPCUT_FINAL":
                    target_mission_id = command.get("mission_id", "")
                    base_agents = get_initial_state("")["ui_agents"]
                    await run_mission_capcut_approve(target_mission_id, base_agents, websocket.send_json)

                elif action == "PATCH_AGENT_ARTIFACT":
                    target_mission_id = command.get("mission_id", "")
                    agent_id = command.get("agent_id", "")
                    instruction = command.get("instruction", "")
                    target_scene = command.get("target_scene")
                    base_agents = get_initial_state("")["ui_agents"]
                    await run_patch_agent_artifact(
                        target_mission_id,
                        agent_id,
                        instruction,
                        target_scene,
                        base_agents,
                        websocket.send_json,
                    )

                elif action in ("SET_AGENT_CONFIG", "SET_AGENT_MODEL"):
                    agent_id = command.get("agent_id")
                    if agent_id in DEFAULT_AGENT_CONFIGS:
                        if command.get("model"):
                            DEFAULT_AGENT_CONFIGS[agent_id]["model"] = command["model"]
                        if command.get("thinking_level"):
                            DEFAULT_AGENT_CONFIGS[agent_id]["thinking_level"] = normalize_thinking_level(
                                command["thinking_level"],
                                DEFAULT_AGENT_CONFIGS[agent_id]["thinking_level"],
                            )

                        snapshot = await office_graph.aget_state(config)
                        if snapshot and snapshot.values and "ui_agents" in snapshot.values:
                            ui_agents = copy.deepcopy(snapshot.values["ui_agents"])
                            if agent_id in ui_agents:
                                ui_agents[agent_id]["current_model"] = DEFAULT_AGENT_CONFIGS[agent_id]["model"]
                                ui_agents[agent_id]["thinking_level"] = DEFAULT_AGENT_CONFIGS[agent_id]["thinking_level"]
                                await office_graph.aupdate_state(config, {"ui_agents": ui_agents})

                        await websocket.send_json({
                            "type": "AGENT_CONFIG_UPDATED",
                            "agent_id": agent_id,
                            "model": DEFAULT_AGENT_CONFIGS[agent_id]["model"],
                            "thinking_level": DEFAULT_AGENT_CONFIGS[agent_id]["thinking_level"],
                        })
            except Exception as e:
                traceback.print_exc()
                await websocket.send_json({"type": "ERROR", "message": str(e)})

    except WebSocketDisconnect:
        print(f"Client {session_id} disconnected from 3D office.")


class StyleKitPayload(BaseModel):
    id: str = ""
    name: str
    description: str = ""
    tone_of_voice: str = ""
    visual_style: str = ""
    aspect_ratio: str = "9:16"
    tts_voice: str = "vi-VN-NamMinhNeural"
    tts_rate: str = "+0%"
    hook_rule: str = ""
    cta_template: str = ""
    is_default: bool = False


@app.get("/api/style-kits")
def api_list_style_kits():
    return {"style_kits": list_style_kits(), "voices": VIETNAMESE_VOICES}


@app.post("/api/style-kits")
def api_upsert_style_kit(payload: StyleKitPayload):
    saved = upsert_style_kit(payload.model_dump())
    return {"style_kit": saved, "style_kits": list_style_kits()}


@app.delete("/api/style-kits/{kit_id}")
def api_delete_style_kit(kit_id: str):
    if not delete_style_kit(kit_id):
        raise HTTPException(status_code=400, detail="Cannot delete default or last style kit")
    return {"ok": True, "style_kits": list_style_kits()}


@app.get("/api/voices")
def api_list_voices():
    return {"voices": VIETNAMESE_VOICES}


@app.get("/api/models")
def list_available_models():
    priority_models = ["gemini-4-hydrogen", "gemini-4-neon", "gemini-4-carbon"]
    discovered = []
    try:
        for m in client.models.list():
            if "generateContent" in (m.supported_actions or []):
                name = m.name.replace("models/", "")
                if (
                    name.startswith("gemini-4") or name.startswith("gemini-5")
                ) and not name.endswith("-image") and "nano-banana" not in name:
                    discovered.append(name)
    except Exception:
        pass

    ordered = [m for m in priority_models if not discovered or m in discovered]
    for m in discovered:
        if m not in ordered:
            ordered.append(m)
    return {"models": ordered or priority_models}


@app.get("/api/missions")
def list_missions():
    return {"missions": list_missions_index()}


@app.get("/api/missions/{mission_id}")
def get_mission(mission_id: str):
    details = get_mission_details(mission_id)
    if not details:
        raise HTTPException(status_code=404, detail="Mission not found")
    return details


@app.get("/api/missions/{mission_id}/files/{filename}")
def get_mission_file(mission_id: str, filename: str):
    file_path = get_mission_file_path(mission_id, filename)
    if not file_path or not os.path.isfile(file_path):
        raise HTTPException(status_code=404, detail="Artifact file not found")
    return FileResponse(file_path)


@app.get("/api/missions/{mission_id}/capcut-draft.zip")
def download_capcut_draft_zip(mission_id: str):
    safe_id = os.path.basename((mission_id or "").strip())
    mission_dir = get_mission_artifacts_dir(safe_id)
    if not os.path.isdir(mission_dir):
        raise HTTPException(status_code=404, detail="Mission not found")
    zip_path = build_capcut_draft_zip(mission_dir)
    if not os.path.isfile(zip_path):
        raise HTTPException(status_code=404, detail="CapCut Draft not generated yet")
    return FileResponse(
        zip_path,
        media_type="application/zip",
        filename=f"{safe_id}_capcut_draft.zip",
    )


class DevTaskStatusPayload(BaseModel):
    status: str


@app.get("/api/dev-tasks")
def api_list_dev_tasks():
    return {"dev_tasks": list_dev_tasks_db()}


@app.post("/api/dev-tasks/{task_id}/status")
def api_update_dev_task_status(task_id: str, payload: DevTaskStatusPayload):
    updated = update_dev_task_status_db(task_id, payload.status)
    if not updated:
        raise HTTPException(status_code=404, detail="Dev task not found")
    return {"dev_task": updated, "dev_tasks": list_dev_tasks_db()}

