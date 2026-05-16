/**
 * Hugging Face Router chat client for Next.js (server-only).
 *
 * HF Router is OpenAI-compatible, so we make plain fetch POSTs to
 * https://router.huggingface.co/v1/chat/completions.
 */

const HF_ROUTER_URL = "https://router.huggingface.co/v1/chat/completions";

export const HF_MODEL = process.env.HF_MODEL || "meta-llama/Llama-3.3-70B-Instruct";

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

export async function hfChat(opts: {
  messages: ChatMessage[];
  model?: string;
  maxTokens?: number;
  temperature?: number;
}): Promise<string> {
  const token = process.env.HF_TOKEN;
  if (!token || token === "REPLACE_ME") {
    throw new Error("HF_TOKEN is not configured");
  }

  const body = {
    model: opts.model || HF_MODEL,
    messages: opts.messages,
    max_tokens: opts.maxTokens ?? 1024,
    temperature: opts.temperature ?? 0.2,
    stream: false,
  };

  // Manual retry with backoff for 503 (model warming) and 5xx
  const maxAttempts = 3;
  let lastErr: any = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    let resp: Response;
    try {
      resp = await fetch(HF_ROUTER_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });
    } catch (e: any) {
      lastErr = e;
      if (attempt < maxAttempts) {
        await sleep(2000 * attempt);
        continue;
      }
      throw e;
    }

    if (resp.status === 503 || (resp.status >= 500 && resp.status < 600)) {
      const text = await resp.text();
      lastErr = new Error(`HF ${resp.status}: ${text.slice(0, 200)}`);
      if (attempt < maxAttempts) {
        await sleep(3000 * attempt);
        continue;
      }
      throw lastErr;
    }

    if (!resp.ok) {
      const text = await resp.text();
      throw new Error(`HF ${resp.status}: ${text.slice(0, 400)}`);
    }

    const data: any = await resp.json();
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content !== "string") {
      throw new Error(`Unexpected HF response shape: ${JSON.stringify(data).slice(0, 300)}`);
    }
    return content.trim();
  }

  throw lastErr ?? new Error("HF call failed");
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}
