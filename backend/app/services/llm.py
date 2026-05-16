"""Hugging Face Router LLM client for worker-side use (red-flag analysis).

We use HF Router (https://router.huggingface.co/v1/chat/completions) instead
of the legacy Inference API because it's OpenAI-compatible: messages with
roles, structured responses, no manual [INST]/<s> templating.

The Router automatically picks the best provider (Cerebras, Together, HF
Inference, Fireworks) for the requested model.
"""
from typing import List, Optional

import httpx
from tenacity import retry, stop_after_attempt, wait_exponential

from app.core.config import settings


HF_ROUTER_URL = "https://router.huggingface.co/v1/chat/completions"


@retry(
    stop=stop_after_attempt(3),
    wait=wait_exponential(multiplier=1, min=2, max=15),
    reraise=True,
)
def chat_completion(
    user_prompt: str,
    system_prompt: Optional[str] = None,
    model: Optional[str] = None,
    max_tokens: int = 1024,
    temperature: float = 0.1,
) -> str:
    """Single-shot chat completion against HF Router."""
    if not settings.hf_token or settings.hf_token == "REPLACE_ME":
        raise RuntimeError("HF_TOKEN is not configured")

    messages: List[dict] = []
    if system_prompt:
        messages.append({"role": "system", "content": system_prompt})
    messages.append({"role": "user", "content": user_prompt})

    payload = {
        "model": model or settings.hf_model,
        "messages": messages,
        "max_tokens": max_tokens,
        "temperature": temperature,
        "stream": False,
    }
    headers = {
        "Authorization": f"Bearer {settings.hf_token}",
        "Content-Type": "application/json",
    }

    with httpx.Client(timeout=120.0) as client:
        resp = client.post(HF_ROUTER_URL, json=payload, headers=headers)
        if resp.status_code == 503:
            # Model loading — tenacity will retry
            raise RuntimeError(f"Model warming up (503): {resp.text[:200]}")
        resp.raise_for_status()
        data = resp.json()

    try:
        return data["choices"][0]["message"]["content"].strip()
    except (KeyError, IndexError) as e:
        raise RuntimeError(f"Unexpected HF response shape: {str(data)[:300]}") from e
