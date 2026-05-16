import { NextRequest, NextResponse } from "next/server";

import { hfChat } from "@/lib/llm";
import {
  ASSISTANT_SYSTEM_PROMPT,
  GUARDRAIL_PROMPT,
  MARKET_RISK_DISCLAIMER,
  REJECTION_MESSAGE,
  isInScope,
  shouldAttachDisclaimer,
} from "@/lib/prompts";
import { createSupabaseService, verifyJwt } from "@/lib/supabase-server";
import { embedQuery } from "@/lib/worker";

export const runtime = "nodejs";
export const maxDuration = 60; // HF can have cold starts

type Citation = {
  source_id: string;
  source_title: string;
  domain: string;
  snippet: string;
  similarity: number;
};

const TOP_K = parseInt(process.env.TOP_K_RETRIEVAL || "5", 10);

async function llmGuardrail(query: string): Promise<boolean> {
  if (isInScope(query)) return true;
  try {
    const verdict = await hfChat({
      messages: [{ role: "user", content: GUARDRAIL_PROMPT(query) }],
      maxTokens: 5,
      temperature: 0,
    });
    return verdict.trim().toUpperCase().startsWith("YES");
  } catch {
    return false;
  }
}

async function ensureChat(
  supabase: ReturnType<typeof createSupabaseService>,
  userId: string,
  chatId: string | null,
  firstQuery: string
): Promise<string> {
  if (chatId) {
    const { data } = await supabase
      .from("chats")
      .select("id")
      .eq("id", chatId)
      .eq("user_id", userId)
      .maybeSingle();
    if (data) return data.id;
  }
  const title = firstQuery.slice(0, 60) + (firstQuery.length > 60 ? "…" : "");
  const { data, error } = await supabase
    .from("chats")
    .insert({ user_id: userId, title })
    .select("id")
    .single();
  if (error) throw error;
  return data!.id;
}

export async function POST(req: NextRequest) {
  // 1. Authn
  const user = await verifyJwt(req.headers.get("authorization"));
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // 2. Parse body
  let body: { query?: string; chat_id?: string | null };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const query = (body.query || "").trim();
  if (!query) return NextResponse.json({ error: "Empty query" }, { status: 400 });

  const supabase = createSupabaseService();

  // 3. Guardrail
  const inScope = await llmGuardrail(query);
  if (!inScope) {
    const chatId = await ensureChat(supabase, user.id, body.chat_id ?? null, query);
    await supabase.from("messages").insert([
      { chat_id: chatId, user_id: user.id, role: "user", content: query },
      {
        chat_id: chatId,
        user_id: user.id,
        role: "assistant",
        content: REJECTION_MESSAGE,
      },
    ]);
    await supabase.from("chats").update({ updated_at: new Date().toISOString() }).eq("id", chatId);
    return NextResponse.json({
      chat_id: chatId,
      answer: REJECTION_MESSAGE,
      citations: [],
      disclaimer_added: false,
      rejected: true,
    });
  }

  // 4. Retrieve from Supabase via worker-generated embedding
  let citations: Citation[] = [];
  let contextBlock = "";

  try {
    const qVec = await embedQuery(query);
    const { data: rows, error } = await supabase.rpc("match_documents", {
      query_embedding: qVec,
      match_count: TOP_K,
      filter_user_id: user.id,
      filter_domain: null,
    });
    if (error) throw error;

    if (rows && rows.length > 0) {
      // Pull source titles in a single query
      const sourceIds = Array.from(new Set(rows.map((r: any) => r.source_id).filter(Boolean)));
      let titleMap: Record<string, { title: string; domain: string }> = {};
      if (sourceIds.length > 0) {
        const { data: srcs } = await supabase
          .from("sources")
          .select("id, title, domain")
          .in("id", sourceIds);
        for (const s of srcs || []) {
          titleMap[s.id] = { title: s.title, domain: s.domain };
        }
      }

      citations = rows.map((r: any) => ({
        source_id: r.source_id || "",
        source_title: titleMap[r.source_id]?.title || "Unknown source",
        domain: titleMap[r.source_id]?.domain || "other",
        snippet: (r.content as string).slice(0, 280) + ((r.content as string).length > 280 ? "…" : ""),
        similarity: Number(r.similarity?.toFixed?.(4) ?? r.similarity ?? 0),
      }));

      contextBlock = rows
        .map((r: any, i: number) => {
          const title = titleMap[r.source_id]?.title || "Unknown source";
          return `[Source ${i + 1}: ${title}]\n${r.content}`;
        })
        .join("\n\n---\n\n");
    }
  } catch (e: any) {
    console.warn("[chat] retrieval failed:", e?.message);
    // continue without RAG context — the model will rely on its own knowledge
  }

  // 5. Build user prompt and call the LLM
  const userPrompt = contextBlock
    ? `Context:\n${contextBlock}\n\nQuestion: ${query}\n\nAnswer:`
    : `(No documents in your knowledge base matched this query. Answer from general knowledge and clearly say so.)\n\nQuestion: ${query}\n\nAnswer:`;

  let rawAnswer = "";
  try {
    rawAnswer = await hfChat({
      messages: [
        { role: "system", content: ASSISTANT_SYSTEM_PROMPT },
        { role: "user", content: userPrompt },
      ],
      maxTokens: 1500,
      temperature: 0.2,
    });
  } catch (e: any) {
    console.error("[chat] LLM call failed:", e?.message);
    return NextResponse.json(
      { error: "LLM call failed", detail: e?.message },
      { status: 502 }
    );
  }

  // 6. Disclaimer
  const addDisclaimer = shouldAttachDisclaimer(query, rawAnswer);
  const finalAnswer = addDisclaimer ? rawAnswer + MARKET_RISK_DISCLAIMER : rawAnswer;

  // 7. Persist
  const chatId = await ensureChat(supabase, user.id, body.chat_id ?? null, query);
  await supabase.from("messages").insert([
    { chat_id: chatId, user_id: user.id, role: "user", content: query },
    {
      chat_id: chatId,
      user_id: user.id,
      role: "assistant",
      content: finalAnswer,
      sources: citations,
      disclaimer_added: addDisclaimer,
    },
  ]);
  await supabase.from("chats").update({ updated_at: new Date().toISOString() }).eq("id", chatId);

  return NextResponse.json({
    chat_id: chatId,
    answer: finalAnswer,
    citations,
    disclaimer_added: addDisclaimer,
    rejected: false,
  });
}
