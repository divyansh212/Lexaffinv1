/**
 * Client-side helpers for calling Lexaffin's internal Next.js API routes.
 * All routes verify the Supabase JWT server-side.
 */
import { createSupabaseBrowser } from "./supabase-browser";

async function authHeaders(): Promise<Record<string, string>> {
  const supabase = createSupabaseBrowser();
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function handle(resp: Response) {
  if (!resp.ok) {
    const text = await resp.text();
    let detail = text;
    try {
      const j = JSON.parse(text);
      detail = j.error || j.detail || text;
    } catch {}
    throw new Error(`${resp.status}: ${detail}`);
  }
  return resp.json();
}

// ----- Types -----
export type Citation = {
  source_id: string;
  source_title: string;
  domain: string;
  snippet: string;
  similarity: number;
};

export type ChatResponse = {
  chat_id: string;
  answer: string;
  citations: Citation[];
  disclaimer_added: boolean;
  rejected: boolean;
};

export type IngestResponse = {
  source_id: string;
  title: string;
  chunks_ingested: number;
  flagged: boolean;
  domain: string;
  flags: Array<{ category: string; domain: string; severity: string; evidence: string; note: string }>;
};

export type SourceRow = {
  id: string;
  title: string;
  source_type: string;
  domain: string;
  source_ref: string | null;
  chunk_count: number;
  flagged: boolean;
  suspicious_flags: Array<{ category: string; domain: string; severity: string; evidence: string; note: string }>;
  created_at: string;
};

export type ChatRow = {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
};

export type MessageRow = {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  sources: Citation[];
  disclaimer_added: boolean;
  created_at: string;
};

// ----- Chat -----
export async function sendChat(query: string, chatId?: string | null): Promise<ChatResponse> {
  const resp = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(await authHeaders()) },
    body: JSON.stringify({ query, chat_id: chatId ?? null }),
  });
  return handle(resp);
}

export async function listChats(): Promise<{ chats: ChatRow[] }> {
  const resp = await fetch("/api/chats", { headers: await authHeaders() });
  return handle(resp);
}

export async function getMessages(chatId: string): Promise<{ messages: MessageRow[] }> {
  const resp = await fetch(`/api/chats/${chatId}`, { headers: await authHeaders() });
  return handle(resp);
}

export async function deleteChat(chatId: string) {
  const resp = await fetch(`/api/chats/${chatId}`, {
    method: "DELETE",
    headers: await authHeaders(),
  });
  return handle(resp);
}

// ----- Ingest -----
export async function ingestText(text: string, title: string): Promise<IngestResponse> {
  const resp = await fetch("/api/ingest/text", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(await authHeaders()) },
    body: JSON.stringify({ text, title }),
  });
  return handle(resp);
}

export async function ingestUrl(url: string, title?: string): Promise<IngestResponse> {
  const resp = await fetch("/api/ingest/url", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(await authHeaders()) },
    body: JSON.stringify({ url, title }),
  });
  return handle(resp);
}

export async function ingestTicker(ticker: string): Promise<IngestResponse> {
  const resp = await fetch("/api/ingest/ticker", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(await authHeaders()) },
    body: JSON.stringify({ ticker }),
  });
  return handle(resp);
}

export async function ingestPdf(file: File, title: string): Promise<IngestResponse> {
  const fd = new FormData();
  fd.append("file", file);
  fd.append("title", title);
  const resp = await fetch("/api/ingest/pdf", {
    method: "POST",
    headers: await authHeaders(),
    body: fd,
  });
  return handle(resp);
}

export async function listSources(): Promise<{ sources: SourceRow[] }> {
  const resp = await fetch("/api/sources", { headers: await authHeaders() });
  return handle(resp);
}

export async function deleteSource(sourceId: string) {
  const resp = await fetch(`/api/sources/${sourceId}`, {
    method: "DELETE",
    headers: await authHeaders(),
  });
  return handle(resp);
}
