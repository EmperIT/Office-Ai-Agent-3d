import os
import time
from typing import Optional
from dotenv import load_dotenv
from google import genai
from google.genai import types

BACKEND_DIR = os.path.dirname(os.path.dirname(__file__))
load_dotenv(os.path.join(BACKEND_DIR, ".env"))

api_key = os.getenv("GEMINI_API_KEY")
if not api_key:
    raise RuntimeError("Missing GEMINI_API_KEY in backend/.env")

client = genai.Client(
    api_key=api_key,
    http_options=types.HttpOptions(
        retry_options=types.HttpRetryOptions(attempts=1)
    ),
)

ARTIFACTS_DIR = os.path.join(BACKEND_DIR, "artifacts")
MISSIONS_DIR = os.path.join(ARTIFACTS_DIR, "missions")
os.makedirs(ARTIFACTS_DIR, exist_ok=True)
os.makedirs(MISSIONS_DIR, exist_ok=True)

ENABLE_GOOGLE_SEARCH = os.getenv("ENABLE_GOOGLE_SEARCH", "false").strip().lower() in ("1", "true", "yes")
VALID_THINKING_LEVELS = {"MINIMAL", "LOW", "MEDIUM", "HIGH"}
FALLBACK_MODELS = [
    "gemini-4-hydrogen",
    "gemini-4-neon",
    "gemini-4-carbon",
]


def get_mission_artifacts_dir(mission_id: Optional[str] = None) -> str:
    """Resolve and create the target directory for a mission's artifacts."""
    if not mission_id:
        os.makedirs(ARTIFACTS_DIR, exist_ok=True)
        return ARTIFACTS_DIR
    safe_id = os.path.basename(mission_id.strip())
    mission_dir = os.path.join(MISSIONS_DIR, safe_id)
    os.makedirs(mission_dir, exist_ok=True)
    return mission_dir


def save_artifact_file(filename: str, content: str, mission_id: Optional[str] = None) -> str:
    """Persist a text artifact under backend/artifacts/missions/{mission_id}."""
    target_dir = get_mission_artifacts_dir(mission_id)
    path = os.path.join(target_dir, os.path.basename(filename))
    with open(path, "w", encoding="utf-8") as f:
        f.write(content)
    return path


def save_binary_artifact_file(filename: str, data: bytes, mission_id: Optional[str] = None) -> str:
    """Persist a binary artifact under backend/artifacts/missions/{mission_id}."""
    target_dir = get_mission_artifacts_dir(mission_id)
    path = os.path.join(target_dir, os.path.basename(filename))
    with open(path, "wb") as f:
        f.write(data)
    return path


def extract_tokens(response) -> tuple[int, int]:
    usage = getattr(response, "usage_metadata", None)
    if not usage:
        return 0, 0
    return (usage.prompt_token_count or 0), (usage.candidates_token_count or 0)


def normalize_thinking_level(level: Optional[str], default: str = "LOW") -> str:
    if not level:
        return default
    upper = level.strip().upper()
    return upper if upper in VALID_THINKING_LEVELS else default


def build_generate_config(
    system_instruction: str,
    thinking_level: str,
    temperature: float,
    response_mime_type: Optional[str] = None,
    tools: Optional[list] = None,
) -> types.GenerateContentConfig:
    """Build GenerateContentConfig with explicit ThinkingConfig."""
    level = normalize_thinking_level(thinking_level)
    kwargs = {
        "system_instruction": system_instruction,
        "temperature": temperature,
        "thinking_config": types.ThinkingConfig(thinking_level=level),
    }
    if response_mime_type:
        kwargs["response_mime_type"] = response_mime_type
    if tools:
        kwargs["tools"] = tools
    return types.GenerateContentConfig(**kwargs)


def call_gemini_smart(model_name: str, contents: str, config: types.GenerateContentConfig):
    """Call Gemini with retry on transient 503/504 errors and immediate 429 fallback."""
    clean_model = model_name.split(" ")[0].strip()
    candidates = [clean_model] + [m for m in FALLBACK_MODELS if m != clean_model]
    last_err = None

    for candidate in candidates:
        active_config = config
        for attempt in range(3):
            try:
                return client.models.generate_content(
                    model=candidate,
                    contents=contents,
                    config=active_config,
                )
            except Exception as e:
                last_err = e
                err_str = str(e)
                err_lower = err_str.lower()

                if active_config.thinking_config is not None and (
                    "thinking" in err_lower and ("400" in err_str or "invalid" in err_lower or "unsupported" in err_lower)
                ):
                    active_config = active_config.model_copy(update={"thinking_config": None})
                    continue

                is_transient = any(
                    code in err_str
                    for code in ("503", "UNAVAILABLE", "504", "DEADLINE_EXCEEDED")
                )
                if is_transient and attempt < 2:
                    wait_sec = 2 * (attempt + 1)
                    print(f"[Retry] {candidate} transient error ({err_str}), waiting {wait_sec}s...")
                    time.sleep(wait_sec)
                    continue

                print(f"[Auto-Fallback] {candidate} failed ({e}), switching model...")
                break

    raise last_err
