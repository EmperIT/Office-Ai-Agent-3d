from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
import asyncio
import json
import traceback
from orchestrator import build_office_graph
from agents import client

app = FastAPI(title="AI 3D Virtual Office Core")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

office_graph = build_office_graph()

DEFAULT_MODELS = {
    "ceo": "gemini-3.5-flash-lite",
    "trend_hunter": "gemini-3.5-flash-lite",
    "media_director": "gemini-3.5-flash-lite",
    "fullstack_dev": "gemini-3.5-flash-lite",
}

# Khởi tạo trạng thái mặc định cho 4 nhân sự trong văn phòng 3D
def get_initial_state(prompt: str):
    return {
        "user_prompt": prompt,
        "artifacts": {},
        "rnd_scratchpad": [],
        "dev_scratchpad": [],
        "media_scratchpad": [],
        "total_tokens_used": 0,
        "estimated_cost_usd": 0.0,
        "pending_approval": None,
        "is_approved": False,
        "ui_agents": {
            "ceo": {"zone": "CEO_OFFICE", "status": "IDLE", "current_model": DEFAULT_MODELS["ceo"], "context_tokens": 0, "current_task": "Sẵn sàng", "active_artifacts": []},
            "trend_hunter": {"zone": "RND_LAB", "status": "IDLE", "current_model": DEFAULT_MODELS["trend_hunter"], "context_tokens": 0, "current_task": "Chờ lệnh", "active_artifacts": []},
            "media_director": {"zone": "MEDIA_STUDIO", "status": "IDLE", "current_model": DEFAULT_MODELS["media_director"], "context_tokens": 0, "current_task": "Chờ lệnh", "active_artifacts": []},
            "fullstack_dev": {"zone": "DEV_STUDIO", "status": "IDLE", "current_model": DEFAULT_MODELS["fullstack_dev"], "context_tokens": 0, "current_task": "Chờ lệnh", "active_artifacts": []}
        }
    }

@app.websocket("/ws/office/{session_id}")
async def office_websocket(websocket: WebSocket, session_id: str):
    await websocket.accept()
    config = {"configurable": {"thread_id": session_id}}
    
    try:
        while True:
            data = await websocket.receive_text()
            command = json.loads(data)
            action = command.get("action")

            try:
                # Lệnh 1: Giám đốc giao nhiệm vụ mới
                if action == "START_MISSION":
                    initial_state = get_initial_state(command["prompt"])
                    # Chạy từng bước và bắn trạng thái sang 3D ngay lập tức
                    for event in office_graph.stream(initial_state, config, stream_mode="values"):
                        await websocket.send_json({
                            "type": "STATE_UPDATE",
                            "payload": {
                                "ui_agents": event["ui_agents"],
                                "artifacts": event["artifacts"],
                                "total_tokens": event["total_tokens_used"],
                                "cost_usd": round(event["estimated_cost_usd"], 5),
                                "pending_approval": event["pending_approval"]
                            }
                        })
                        await asyncio.sleep(0.8) # Độ trễ nhẹ để mắt người kịp thấy nhân vật 3D di chuyển

                # Lệnh 2: Giám đốc sửa trực tiếp Artifact (Ngữ cảnh) và bấm Duyệt tiếp tục
                elif action == "APPROVE_AND_RESUME":
                    updated_artifacts = command.get("edited_artifacts", {})
                    # Cập nhật lại bộ nhớ của Graph với nội dung bạn vừa sửa
                    office_graph.update_state(config, {
                        "artifacts": updated_artifacts,
                        "pending_approval": None,
                        "is_approved": True
                    })
                    # Chạy tiếp các phòng ban còn lại
                    for event in office_graph.stream(None, config, stream_mode="values"):
                        await websocket.send_json({
                            "type": "STATE_UPDATE",
                            "payload": {
                                "ui_agents": event["ui_agents"],
                                "artifacts": event["artifacts"],
                                "total_tokens": event["total_tokens_used"],
                                "cost_usd": round(event["estimated_cost_usd"], 5),
                                "pending_approval": event["pending_approval"]
                            }
                        })
                        await asyncio.sleep(0.8)
                elif command["action"] == "SET_AGENT_MODEL":
                    agent_id = command["agent_id"]
                    new_model = command["model"]
                    # Lưu cấu hình model mới vào biến toàn cục hoặc session
                    DEFAULT_MODELS[agent_id] = new_model
                    await websocket.send_json({
                        "type": "MODEL_UPDATED",
                        "agent_id": agent_id,
                        "model": new_model
                })
            except Exception as e:
                traceback.print_exc()
                await websocket.send_json({
                    "type": "ERROR",
                    "message": str(e)
                })

    except WebSocketDisconnect:
        print(f"Client {session_id} đã ngắt kết nối khỏi văn phòng 3D.")

@app.get("/api/models")
def list_available_models():
    models = []
    for m in client.models.list():
        if "generateContent" in (m.supported_actions or []):
            name = m.name.replace("models/", "")
            if not name.endswith("-image") and "nano-banana" not in name:
                models.append(name)
    return {"models": models}