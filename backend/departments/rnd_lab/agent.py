from typing import Optional
from core.gemini_client import (
    ENABLE_GOOGLE_SEARCH,
    build_generate_config,
    call_gemini_smart,
    client,
    extract_tokens,
    save_artifact_file,
)

_search_grounding_disabled = False


def run_rnd_agent(
    user_prompt: str,
    research_focus: str,
    model_name: str = "gemini-4-hydrogen",
    thinking_level: str = "LOW",
    mission_id: Optional[str] = None,
) -> tuple[str, int, int]:
    global _search_grounding_disabled

    prompt = f"Request: {user_prompt}\nFocus: {research_focus}" if research_focus else f"Request: {user_prompt}"
    clean_model = model_name.split(" ")[0].strip()
    use_search = ENABLE_GOOGLE_SEARCH and not _search_grounding_disabled

    sys_instruct_search = (
        "You are a Market Research & Trend Analyst. Use Google Search for current facts. "
        "Keep the Markdown report concise (<380 words) with: "
        "1) Context & Trends, 2) 3 Key Insights, 3) Recommended Direction. "
        "Match the language of the user request."
    )
    sys_instruct_base = (
        "You are a Market Research & Trend Analyst. Synthesize current market trends and insights. "
        "Keep the Markdown report concise (<380 words) with: "
        "1) Context & Trends, 2) 3 Key Insights, 3) Recommended Direction. "
        "Match the language of the user request."
    )

    response = None
    if use_search:
        search_config = build_generate_config(
            system_instruction=sys_instruct_search,
            thinking_level=thinking_level,
            temperature=0.4,
            tools=[{"google_search": {}}],
        )
        try:
            response = client.models.generate_content(
                model=clean_model,
                contents=prompt,
                config=search_config,
            )
        except Exception as e:
            err_str = str(e)
            if "429" in err_str or "RESOURCE_EXHAUSTED" in err_str:
                _search_grounding_disabled = True
            print(f"[R&D Fallback] Google Search disabled for session ({e}); running without search tool...")

    if response is None:
        fallback_config = build_generate_config(
            system_instruction=sys_instruct_base,
            thinking_level=thinking_level,
            temperature=0.4,
        )
        response = call_gemini_smart(model_name, prompt, fallback_config)

    in_tok, out_tok = extract_tokens(response)
    text = response.text or ""
    save_artifact_file("market_brief.md", text, mission_id=mission_id)
    return text, in_tok, out_tok
