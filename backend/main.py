import copy
from datetime import datetime, timezone
import json
import os
import traceback
import uuid
from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

from agents import client, normalize_thinking_level
from orchestrator import (
    build_office_graph,
    build_ui_payload,
    get_ledger_summary,
    get_mission_details,
    get_mission_file_path,
    list_missions_index,
    run_mission_image_generation,
    run_patch_agent_artifact,
)

app = FastAPI(title="AI 3D Virtual Office Core")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

office_graph = build_office_graph()

DEFAULT_AGENT_CONFIGS = {
    "ceo": {"model": "gemini-4-hydrogen", "thinking_level": "MINIMAL"},
    "trend_hunter": {"model": "gemini-4-hydrogen", "thinking_level": "LOW"},
    "media_director": {"model": "gemini-4-hydrogen", "thinking_level": "MEDIUM"},
    "visual_artist": {"model": "gemini-2.5-flash-image", "thinking_level": "MINIMAL"},
    "fullstack_dev": {"model": "gemini-4-hydrogen", "thinking_level": "HIGH"},
}
AGENT_CONFIGS = DEFAULT_AGENT_CONFIGS


def get_initial_state(prompt: str):
    mission_id = f"mission_{datetime.now(timezone.utc).strftime('%Y%m%d_%H%M%S')}_{uuid.uuid4().hex[:6]}"
    return {
        "mission_id": mission_id,
        "user_prompt": prompt,
        "pipeline": [],
        "artifacts": {},
        "rnd_scratchpad": [],
        "dev_scratchpad": [],
        "media_scratchpad": [],
        "total_tokens_used": 0,
        "estimated_cost_usd": 0.0,
        "pending_approval": None,
        "is_approved": False,
        "is_mission_complete": False,
        "ui_agents": {
            "ceo": {
                "zone": "CEO_OFFICE",
                "target_zone": None,
                "status": "IDLE",
                "current_model": DEFAULT_AGENT_CONFIGS["ceo"]["model"],
                "thinking_level": DEFAULT_AGENT_CONFIGS["ceo"]["thinking_level"],
                "context_tokens": 0,
                "current_task": "Sẵn sàng",
                "active_artifacts": [],
            },
            "trend_hunter": {
                "zone": "RND_LAB",
                "target_zone": None,
                "status": "IDLE",
                "current_model": DEFAULT_AGENT_CONFIGS["trend_hunter"]["model"],
                "thinking_level": DEFAULT_AGENT_CONFIGS["trend_hunter"]["thinking_level"],
                "context_tokens": 0,
                "current_task": "Chờ lệnh",
                "active_artifacts": [],
            },
            "media_director": {
                "zone": "MEDIA_STUDIO",
                "target_zone": None,
                "status": "IDLE",
                "current_model": DEFAULT_AGENT_CONFIGS["media_director"]["model"],
                "thinking_level": DEFAULT_AGENT_CONFIGS["media_director"]["thinking_level"],
                "context_tokens": 0,
                "current_task": "Chờ lệnh",
                "active_artifacts": [],
            },
            "visual_artist": {
                "zone": "MEDIA_STUDIO",
                "target_zone": None,
                "status": "IDLE",
                "current_model": DEFAULT_AGENT_CONFIGS["visual_artist"]["model"],
                "thinking_level": DEFAULT_AGENT_CONFIGS["visual_artist"]["thinking_level"],
                "context_tokens": 0,
                "current_task": "Chờ duyệt kịch bản",
                "active_artifacts": [],
            },
            "fullstack_dev": {
                "zone": "DEV_STUDIO",
                "target_zone": None,
                "status": "IDLE",
                "current_model": DEFAULT_AGENT_CONFIGS["fullstack_dev"]["model"],
                "thinking_level": DEFAULT_AGENT_CONFIGS["fullstack_dev"]["thinking_level"],
                "context_tokens": 0,
                "current_task": "Chờ lệnh",
                "active_artifacts": [],
            },
        },
    }


async def stream_graph_events(websocket: WebSocket, initial_input, config: dict) -> None:
    """Stream both node outputs and custom real-time WORKING/MOVING updates."""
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
    })

    try:
        while True:
            data = await websocket.receive_text()
            command = json.loads(data)
            action = command.get("action")

            try:
                if action == "START_MISSION":
                    initial_state = get_initial_state(command["prompt"])
                    await stream_graph_events(websocket, initial_state, config)

                elif action == "APPROVE_AND_RESUME":
                    updated_artifacts = command.get("edited_artifacts", {})
                    await office_graph.aupdate_state(config, {
                        "artifacts": updated_artifacts,
                        "pending_approval": None,
                        "is_approved": True,
                    })
                    await stream_graph_events(websocket, None, config)

                elif action == "GENERATE_MISSION_IMAGES":
                    target_mission_id = command.get("mission_id", "")
                    base_agents = get_initial_state("")["ui_agents"]
                    await run_mission_image_generation(
                        target_mission_id,
                        base_agents,
                        websocket.send_json,
                    )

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

                        # Sync active paused session if present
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
                await websocket.send_json({
                    "type": "ERROR",
                    "message": str(e),
                })

    except WebSocketDisconnect:
        print(f"Client {session_id} disconnected from 3D office.")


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
