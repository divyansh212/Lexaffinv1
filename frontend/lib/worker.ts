/**
 * Server-side wrapper for calling the FastAPI worker.
 * Always attaches X-Worker-Secret.
 */
const WORKER_URL = process.env.WORKER_URL || "http://localhost:8000";
const WORKER_SECRET = process.env.WORKER_SECRET || "";

async function workerFetch(path: string, init: RequestInit = {}) {
  const resp = await fetch(`${WORKER_URL}${path}`, {
    ...init,
    headers: {
      ...(init.headers || {}),
      "X-Worker-Secret": WORKER_SECRET,
    },
  });
  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`Worker ${resp.status}: ${text.slice(0, 400)}`);
  }
  return resp;
}

export async function workerJson(path: string, body: any) {
  const resp = await workerFetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return resp.json();
}

export async function workerFormData(path: string, fd: FormData) {
  const resp = await workerFetch(path, { method: "POST", body: fd });
  return resp.json();
}

export async function embedQuery(text: string): Promise<number[]> {
  const data = await workerJson("/worker/embed", { text });
  return data.embedding;
}
