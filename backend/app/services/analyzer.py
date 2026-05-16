"""Red-flag forensic analyzer for legal, tax, and financial documents."""
import json
from typing import List

from app.core.prompts import RED_FLAG_ANALYST_PROMPT
from app.services.llm import chat_completion

MAX_EXCERPT_CHARS = 12_000


def analyze_text(text: str) -> List[dict]:
    if not text or not text.strip():
        return []

    excerpt = text[:MAX_EXCERPT_CHARS]
    prompt = RED_FLAG_ANALYST_PROMPT.format(text=excerpt)

    try:
        raw = chat_completion(user_prompt=prompt, max_tokens=1024, temperature=0.0)
    except Exception:
        return []

    cleaned = raw.strip()
    if cleaned.startswith("```"):
        cleaned = cleaned.strip("`")
        if cleaned.lower().startswith("json"):
            cleaned = cleaned[4:].strip()

    try:
        parsed = json.loads(cleaned)
    except json.JSONDecodeError:
        return []

    flags = parsed.get("flags", []) if isinstance(parsed, dict) else []
    normalized: List[dict] = []
    for f in flags:
        if not isinstance(f, dict):
            continue
        normalized.append(
            {
                "category": str(f.get("category", "unknown"))[:120],
                "domain": str(f.get("domain", "other")).lower(),
                "severity": str(f.get("severity", "low")).lower(),
                "evidence": str(f.get("evidence", ""))[:300],
                "note": str(f.get("note", ""))[:300],
            }
        )
    return normalized
