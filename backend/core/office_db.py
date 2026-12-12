from datetime import datetime, timezone
import json
import os
import sqlite3
import threading
from typing import Any, Dict, List, Optional

from core.gemini_client import ARTIFACTS_DIR

DB_PATH = os.path.join(ARTIFACTS_DIR, "office_harness.db")
CHECKPOINT_DB_PATH = os.path.join(ARTIFACTS_DIR, "langgraph_checkpoints.db")
LEGACY_LEDGER_PATH = os.path.join(ARTIFACTS_DIR, "usage_ledger.json")
LEGACY_MISSIONS_PATH = os.path.join(ARTIFACTS_DIR, "missions_index.json")

_db_lock = threading.Lock()

DEFAULT_STYLE_KITS: List[Dict[str, Any]] = [
    {
        "id": "tech_review_fast",
        "name": "Review Công Cụ & AI (Nhịp nhanh)",
        "description": "Phong cách Shorts/TikTok công nghệ: vào thẳng vấn đề trong 3s, tốc độ đọc gọn, hình ảnh hiện đại.",
        "tone_of_voice": "Sắc bén, thực chiến, ngắn gọn, xưng 'mình - anh em' hoặc 'bạn', tránh lý thuyết dài dòng.",
        "visual_style": "Clean modern tech studio aesthetic, sharp rim lighting, sleek UI hologram accents, high contrast, ultra crisp 9:16 vertical composition, no text overlay",
        "aspect_ratio": "9:16",
        "tts_voice": "vi-VN-NamMinhNeural",
        "tts_rate": "+8%",
        "hook_rule": "3 giây đầu phải nêu 1 lợi ích gây tò mò hoặc 1 nỗi đau cụ thể khiến người xem dừng lướt.",
        "cta_template": "Lưu lại ngay để dùng khi cần, và comment từ khóa bên dưới nếu bạn muốn nhận link hướng dẫn chi tiết!",
        "is_default": 1,
    },
    {
        "id": "storytelling_warm",
        "name": "Kể Chuyện & Kiến Thức (Ấm áp)",
        "description": "Kể chuyện, chia sẻ bài học, tâm lý hoặc tóm tắt kiến thức với nhịp điệu truyền cảm.",
        "tone_of_voice": "Gần gũi, sâu sắc, dẫn dắt theo cảm xúc, câu ngắn dễ nghe khi đọc thành tiếng.",
        "visual_style": "Warm cinematic editorial illustration, soft golden hour lighting, expressive characters, consistent color palette, 9:16 vertical framing, no watermark or text",
        "aspect_ratio": "9:16",
        "tts_voice": "vi-VN-HoaiMyNeural",
        "tts_rate": "+0%",
        "hook_rule": "Mở đầu bằng 1 câu hỏi chạm đúng tâm lý hoặc 1 nghịch lý ít ai để ý.",
        "cta_template": "Nếu thấy góc nhìn này hữu ích, hãy follow kênh để đón xem phần tiếp theo vào ngày mai nhé.",
        "is_default": 0,
    },
    {
        "id": "affiliate_sales",
        "name": "Review Sản Phẩm / Chốt Đơn",
        "description": "Cấu trúc PAS (Nỗi đau -> Giải pháp -> Bằng chứng -> Chốt đơn) tối ưu cho TikTok Shop / Affiliate.",
        "tone_of_voice": "Nhiệt tình, đáng tin, nhấn mạnh trải nghiệm thực tế và điểm khác biệt rõ ràng.",
        "visual_style": "Bright commercial lifestyle product photography, clean minimal background, soft studio key light, crisp detail, 9:16 vertical frame, no embedded text",
        "aspect_ratio": "9:16",
        "tts_voice": "vi-VN-HoaiMyNeural",
        "tts_rate": "+10%",
        "hook_rule": "Giây đầu tiên chỉ thẳng vấn đề thường gặp và hé lộ giải pháp gọn trong 1 câu.",
        "cta_template": "Link sản phẩm chính hãng mình ghim ngay ở góc trái màn hình, đang có ưu đãi nên anh em tranh thủ nhé!",
        "is_default": 0,
    },
    {
        "id": "youtube_landscape",
        "name": "Video Phân Tích Ngang (16:9)",
        "description": "Định dạng ngang 16:9 cho YouTube hoặc video hướng dẫn chuyên sâu.",
        "tone_of_voice": "Chuyên nghiệp, mạch lạc, có cấu trúc rõ ràng từng phần.",
        "visual_style": "Clean wide-angle cinematic 16:9 composition, architectural daylight studio, rich depth of field, high clarity, no text",
        "aspect_ratio": "16:9",
        "tts_voice": "vi-VN-NamMinhNeural",
        "tts_rate": "+3%",
        "hook_rule": "Giới thiệu rõ giá trị người xem sẽ nhận được sau khi xem hết video này.",
        "cta_template": "Đừng quên bấm Đăng ký kênh và bật chuông để không bỏ lỡ các video thực chiến tiếp theo.",
        "is_default": 0,
    },
]


def _connect() -> sqlite3.Connection:
    os.makedirs(ARTIFACTS_DIR, exist_ok=True)
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    """Create SQLite tables, seed default Style Kits, and import legacy JSON if present."""
    now_iso = datetime.now(timezone.utc).isoformat()
    with _db_lock:
        conn = _connect()
        try:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS style_kits (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    description TEXT NOT NULL DEFAULT '',
                    tone_of_voice TEXT NOT NULL DEFAULT '',
                    visual_style TEXT NOT NULL DEFAULT '',
                    aspect_ratio TEXT NOT NULL DEFAULT '9:16',
                    tts_voice TEXT NOT NULL DEFAULT 'vi-VN-NamMinhNeural',
                    tts_rate TEXT NOT NULL DEFAULT '+0%',
                    hook_rule TEXT NOT NULL DEFAULT '',
                    cta_template TEXT NOT NULL DEFAULT '',
                    is_default INTEGER NOT NULL DEFAULT 0,
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS missions (
                    mission_id TEXT PRIMARY KEY,
                    prompt TEXT NOT NULL DEFAULT '',
                    style_kit_id TEXT NOT NULL DEFAULT 'tech_review_fast',
                    status TEXT NOT NULL DEFAULT 'RUNNING',
                    pipeline_json TEXT NOT NULL DEFAULT '[]',
                    total_tokens INTEGER NOT NULL DEFAULT 0,
                    cost_usd REAL NOT NULL DEFAULT 0.0,
                    qa_score INTEGER NOT NULL DEFAULT 0,
                    warnings_count INTEGER NOT NULL DEFAULT 0,
                    files_json TEXT NOT NULL DEFAULT '[]',
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS ledger_stats (
                    id INTEGER PRIMARY KEY CHECK (id = 1),
                    all_time_tokens INTEGER NOT NULL DEFAULT 0,
                    all_time_cost_usd REAL NOT NULL DEFAULT 0.0,
                    total_missions_completed INTEGER NOT NULL DEFAULT 0,
                    daily_stats_json TEXT NOT NULL DEFAULT '{}'
                );

                CREATE TABLE IF NOT EXISTS dev_tasks (
                    task_id TEXT PRIMARY KEY,
                    mission_id TEXT NOT NULL,
                    title TEXT NOT NULL DEFAULT '',
                    dev_brief TEXT NOT NULL DEFAULT '',
                    status TEXT NOT NULL DEFAULT 'QUEUED',
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );
                """
            )

            kit_count = conn.execute("SELECT COUNT(*) FROM style_kits").fetchone()[0]
            if kit_count == 0:
                for kit in DEFAULT_STYLE_KITS:
                    conn.execute(
                        """
                        INSERT INTO style_kits (
                            id, name, description, tone_of_voice, visual_style,
                            aspect_ratio, tts_voice, tts_rate, hook_rule, cta_template,
                            is_default, created_at
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            kit["id"],
                            kit["name"],
                            kit["description"],
                            kit["tone_of_voice"],
                            kit["visual_style"],
                            kit["aspect_ratio"],
                            kit["tts_voice"],
                            kit["tts_rate"],
                            kit["hook_rule"],
                            kit["cta_template"],
                            kit["is_default"],
                            now_iso,
                        ),
                    )

            ledger_row = conn.execute("SELECT id FROM ledger_stats WHERE id = 1").fetchone()
            if not ledger_row:
                legacy_tokens = 0
                legacy_cost = 0.0
                legacy_completed = 0
                legacy_daily: Dict[str, Any] = {}
                if os.path.isfile(LEGACY_LEDGER_PATH):
                    try:
                        with open(LEGACY_LEDGER_PATH, "r", encoding="utf-8") as f:
                            raw = json.load(f)
                        legacy_tokens = int(raw.get("all_time_tokens", 0))
                        legacy_cost = float(raw.get("all_time_cost_usd", 0.0))
                        legacy_completed = int(raw.get("total_missions_completed", 0))
                        if isinstance(raw.get("daily_stats"), dict):
                            legacy_daily = raw["daily_stats"]
                    except Exception:
                        pass
                conn.execute(
                    """
                    INSERT INTO ledger_stats (id, all_time_tokens, all_time_cost_usd, total_missions_completed, daily_stats_json)
                    VALUES (1, ?, ?, ?, ?)
                    """,
                    (legacy_tokens, legacy_cost, legacy_completed, json.dumps(legacy_daily, ensure_ascii=False)),
                )

            missions_count = conn.execute("SELECT COUNT(*) FROM missions").fetchone()[0]
            if missions_count == 0 and os.path.isfile(LEGACY_MISSIONS_PATH):
                try:
                    with open(LEGACY_MISSIONS_PATH, "r", encoding="utf-8") as f:
                        old_missions = json.load(f)
                    if isinstance(old_missions, list):
                        for item in old_missions:
                            if not isinstance(item, dict) or not item.get("mission_id"):
                                continue
                            conn.execute(
                                """
                                INSERT OR IGNORE INTO missions (
                                    mission_id, prompt, style_kit_id, status, pipeline_json,
                                    total_tokens, cost_usd, qa_score, warnings_count, files_json,
                                    created_at, updated_at
                                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                                """,
                                (
                                    str(item["mission_id"]),
                                    str(item.get("prompt", "")),
                                    str(item.get("style_kit_id", "tech_review_fast")),
                                    str(item.get("status", "COMPLETED")),
                                    json.dumps(item.get("pipeline", []), ensure_ascii=False),
                                    int(item.get("total_tokens", 0)),
                                    float(item.get("cost_usd", 0.0)),
                                    int(item.get("qa_score", 0)),
                                    int(item.get("warnings_count", 0)),
                                    json.dumps(item.get("files", []), ensure_ascii=False),
                                    str(item.get("created_at") or now_iso),
                                    str(item.get("updated_at") or now_iso),
                                ),
                            )
                except Exception:
                    pass

            conn.commit()
        finally:
            conn.close()


def _row_to_kit(row: sqlite3.Row) -> Dict[str, Any]:
    return {
        "id": row["id"],
        "name": row["name"],
        "description": row["description"],
        "tone_of_voice": row["tone_of_voice"],
        "visual_style": row["visual_style"],
        "aspect_ratio": row["aspect_ratio"],
        "tts_voice": row["tts_voice"],
        "tts_rate": row["tts_rate"],
        "hook_rule": row["hook_rule"],
        "cta_template": row["cta_template"],
        "is_default": bool(row["is_default"]),
        "created_at": row["created_at"],
    }


def list_style_kits() -> List[Dict[str, Any]]:
    init_db()
    with _db_lock:
        conn = _connect()
        try:
            rows = conn.execute("SELECT * FROM style_kits ORDER BY is_default DESC, created_at ASC").fetchall()
            return [_row_to_kit(r) for r in rows]
        finally:
            conn.close()


def get_style_kit(kit_id: Optional[str]) -> Dict[str, Any]:
    kits = list_style_kits()
    if kit_id:
        for k in kits:
            if k["id"] == kit_id:
                return k
    for k in kits:
        if k.get("is_default"):
            return k
    return kits[0] if kits else DEFAULT_STYLE_KITS[0]


def upsert_style_kit(payload: Dict[str, Any]) -> Dict[str, Any]:
    init_db()
    now_iso = datetime.now(timezone.utc).isoformat()
    raw_id = str(payload.get("id") or "").strip()
    if not raw_id:
        slug = "".join(c.lower() if c.isalnum() else "_" for c in str(payload.get("name", "custom_kit"))).strip("_")
        raw_id = f"{slug[:28]}_{int(datetime.now(timezone.utc).timestamp())}"

    is_default = 1 if payload.get("is_default") else 0
    with _db_lock:
        conn = _connect()
        try:
            if is_default:
                conn.execute("UPDATE style_kits SET is_default = 0")
            existing = conn.execute("SELECT created_at FROM style_kits WHERE id = ?", (raw_id,)).fetchone()
            created_at = existing["created_at"] if existing else now_iso
            conn.execute(
                """
                INSERT INTO style_kits (
                    id, name, description, tone_of_voice, visual_style,
                    aspect_ratio, tts_voice, tts_rate, hook_rule, cta_template,
                    is_default, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                    name = excluded.name,
                    description = excluded.description,
                    tone_of_voice = excluded.tone_of_voice,
                    visual_style = excluded.visual_style,
                    aspect_ratio = excluded.aspect_ratio,
                    tts_voice = excluded.tts_voice,
                    tts_rate = excluded.tts_rate,
                    hook_rule = excluded.hook_rule,
                    cta_template = excluded.cta_template,
                    is_default = excluded.is_default
                """,
                (
                    raw_id,
                    str(payload.get("name", "Custom Style Kit")),
                    str(payload.get("description", "")),
                    str(payload.get("tone_of_voice", "")),
                    str(payload.get("visual_style", "")),
                    str(payload.get("aspect_ratio", "9:16")),
                    str(payload.get("tts_voice", "vi-VN-NamMinhNeural")),
                    str(payload.get("tts_rate", "+0%")),
                    str(payload.get("hook_rule", "")),
                    str(payload.get("cta_template", "")),
                    is_default,
                    created_at,
                ),
            )
            conn.commit()
            row = conn.execute("SELECT * FROM style_kits WHERE id = ?", (raw_id,)).fetchone()
            return _row_to_kit(row)
        finally:
            conn.close()


def delete_style_kit(kit_id: str) -> bool:
    init_db()
    with _db_lock:
        conn = _connect()
        try:
            count = conn.execute("SELECT COUNT(*) FROM style_kits").fetchone()[0]
            if count <= 1:
                return False
            cur = conn.execute("DELETE FROM style_kits WHERE id = ?", (kit_id,))
            conn.commit()
            return cur.rowcount > 0
        finally:
            conn.close()


def upsert_mission_db(
    mission_id: str,
    prompt: str,
    style_kit_id: str,
    status: str,
    pipeline: List[str],
    total_tokens: int,
    cost_usd: float,
    files: List[str],
    qa_score: int = 0,
    warnings_count: int = 0,
) -> None:
    init_db()
    now_iso = datetime.now(timezone.utc).isoformat()
    with _db_lock:
        conn = _connect()
        try:
            existing = conn.execute("SELECT created_at, qa_score, warnings_count FROM missions WHERE mission_id = ?", (mission_id,)).fetchone()
            created_at = existing["created_at"] if existing else now_iso
            final_qa = qa_score if qa_score > 0 else (existing["qa_score"] if existing else 0)
            final_warn = warnings_count if warnings_count > 0 else (existing["warnings_count"] if existing else 0)
            conn.execute(
                """
                INSERT INTO missions (
                    mission_id, prompt, style_kit_id, status, pipeline_json,
                    total_tokens, cost_usd, qa_score, warnings_count, files_json,
                    created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(mission_id) DO UPDATE SET
                    prompt = excluded.prompt,
                    style_kit_id = excluded.style_kit_id,
                    status = excluded.status,
                    pipeline_json = excluded.pipeline_json,
                    total_tokens = excluded.total_tokens,
                    cost_usd = excluded.cost_usd,
                    qa_score = excluded.qa_score,
                    warnings_count = excluded.warnings_count,
                    files_json = excluded.files_json,
                    updated_at = excluded.updated_at
                """,
                (
                    mission_id,
                    prompt,
                    style_kit_id or "tech_review_fast",
                    status,
                    json.dumps(pipeline, ensure_ascii=False),
                    int(total_tokens),
                    round(float(cost_usd), 5),
                    int(final_qa),
                    int(final_warn),
                    json.dumps(files, ensure_ascii=False),
                    created_at,
                    now_iso,
                ),
            )
            conn.commit()
        finally:
            conn.close()


def _row_to_mission(row: sqlite3.Row) -> Dict[str, Any]:
    return {
        "mission_id": row["mission_id"],
        "prompt": row["prompt"],
        "style_kit_id": row["style_kit_id"],
        "status": row["status"],
        "pipeline": json.loads(row["pipeline_json"] or "[]"),
        "total_tokens": int(row["total_tokens"]),
        "cost_usd": round(float(row["cost_usd"]), 5),
        "qa_score": int(row["qa_score"]),
        "warnings_count": int(row["warnings_count"]),
        "files": json.loads(row["files_json"] or "[]"),
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


def list_missions_db() -> List[Dict[str, Any]]:
    init_db()
    with _db_lock:
        conn = _connect()
        try:
            rows = conn.execute("SELECT * FROM missions ORDER BY updated_at DESC").fetchall()
            return [_row_to_mission(r) for r in rows]
        finally:
            conn.close()


def get_mission_db(mission_id: str) -> Optional[Dict[str, Any]]:
    init_db()
    with _db_lock:
        conn = _connect()
        try:
            row = conn.execute("SELECT * FROM missions WHERE mission_id = ?", (mission_id,)).fetchone()
            return _row_to_mission(row) if row else None
        finally:
            conn.close()


def get_ledger_db() -> Dict[str, Any]:
    init_db()
    with _db_lock:
        conn = _connect()
        try:
            row = conn.execute("SELECT * FROM ledger_stats WHERE id = 1").fetchone()
            if not row:
                return {"all_time_tokens": 0, "all_time_cost_usd": 0.0, "total_missions_completed": 0, "daily_stats": {}}
            return {
                "all_time_tokens": int(row["all_time_tokens"]),
                "all_time_cost_usd": round(float(row["all_time_cost_usd"]), 5),
                "total_missions_completed": int(row["total_missions_completed"]),
                "daily_stats": json.loads(row["daily_stats_json"] or "{}"),
            }
        finally:
            conn.close()


def record_ledger_usage_db(tokens: int, cost_usd: float) -> Dict[str, Any]:
    init_db()
    today_key = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    with _db_lock:
        conn = _connect()
        try:
            row = conn.execute("SELECT * FROM ledger_stats WHERE id = 1").fetchone()
            all_tok = int(row["all_time_tokens"]) + max(0, int(tokens))
            all_cost = round(float(row["all_time_cost_usd"]) + max(0.0, float(cost_usd)), 8)
            daily = json.loads(row["daily_stats_json"] or "{}")
            day_entry = daily.get(today_key, {"tokens": 0, "cost_usd": 0.0, "missions_completed": 0})
            day_entry["tokens"] = int(day_entry.get("tokens", 0)) + max(0, int(tokens))
            day_entry["cost_usd"] = round(float(day_entry.get("cost_usd", 0.0)) + max(0.0, float(cost_usd)), 8)
            daily[today_key] = day_entry
            conn.execute(
                "UPDATE ledger_stats SET all_time_tokens = ?, all_time_cost_usd = ?, daily_stats_json = ? WHERE id = 1",
                (all_tok, all_cost, json.dumps(daily, ensure_ascii=False)),
            )
            conn.commit()
            return {
                "all_time_tokens": all_tok,
                "all_time_cost_usd": round(all_cost, 5),
                "total_missions_completed": int(row["total_missions_completed"]),
                "daily_stats": daily,
            }
        finally:
            conn.close()


def record_ledger_mission_complete_db() -> Dict[str, Any]:
    init_db()
    today_key = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    with _db_lock:
        conn = _connect()
        try:
            row = conn.execute("SELECT * FROM ledger_stats WHERE id = 1").fetchone()
            completed = int(row["total_missions_completed"]) + 1
            daily = json.loads(row["daily_stats_json"] or "{}")
            day_entry = daily.get(today_key, {"tokens": 0, "cost_usd": 0.0, "missions_completed": 0})
            day_entry["missions_completed"] = int(day_entry.get("missions_completed", 0)) + 1
            daily[today_key] = day_entry
            conn.execute(
                "UPDATE ledger_stats SET total_missions_completed = ?, daily_stats_json = ? WHERE id = 1",
                (completed, json.dumps(daily, ensure_ascii=False)),
            )
            conn.commit()
            return {
                "all_time_tokens": int(row["all_time_tokens"]),
                "all_time_cost_usd": round(float(row["all_time_cost_usd"]), 5),
                "total_missions_completed": completed,
                "daily_stats": daily,
            }
        finally:
            conn.close()


def upsert_dev_task_db(
    task_id: str,
    mission_id: str,
    title: str,
    dev_brief: str,
    status: str = "QUEUED",
) -> Dict[str, Any]:
    init_db()
    now_iso = datetime.now(timezone.utc).isoformat()
    with _db_lock:
        conn = _connect()
        try:
            existing = conn.execute("SELECT created_at FROM dev_tasks WHERE task_id = ?", (task_id,)).fetchone()
            created_at = existing["created_at"] if existing else now_iso
            conn.execute(
                """
                INSERT INTO dev_tasks (task_id, mission_id, title, dev_brief, status, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(task_id) DO UPDATE SET
                    title = excluded.title,
                    dev_brief = excluded.dev_brief,
                    status = excluded.status,
                    updated_at = excluded.updated_at
                """,
                (task_id, mission_id, title, dev_brief, status, created_at, now_iso),
            )
            conn.commit()
            row = conn.execute("SELECT * FROM dev_tasks WHERE task_id = ?", (task_id,)).fetchone()
            return dict(row)
        finally:
            conn.close()


def list_dev_tasks_db() -> List[Dict[str, Any]]:
    init_db()
    with _db_lock:
        conn = _connect()
        try:
            rows = conn.execute("SELECT * FROM dev_tasks ORDER BY updated_at DESC").fetchall()
            return [dict(r) for r in rows]
        finally:
            conn.close()


def update_dev_task_status_db(task_id: str, status: str) -> Optional[Dict[str, Any]]:
    init_db()
    now_iso = datetime.now(timezone.utc).isoformat()
    with _db_lock:
        conn = _connect()
        try:
            conn.execute(
                "UPDATE dev_tasks SET status = ?, updated_at = ? WHERE task_id = ?",
                (status, now_iso, task_id),
            )
            conn.commit()
            row = conn.execute("SELECT * FROM dev_tasks WHERE task_id = ?", (task_id,)).fetchone()
            return dict(row) if row else None
        finally:
            conn.close()

