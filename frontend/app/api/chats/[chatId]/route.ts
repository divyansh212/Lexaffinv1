import { NextRequest, NextResponse } from "next/server";

import { createSupabaseService, verifyJwt } from "@/lib/supabase-server";

export const runtime = "nodejs";

export async function GET(
  req: NextRequest,
  ctx: { params: { chatId: string } }
) {
  const user = await verifyJwt(req.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const supabase = createSupabaseService();
  const { data, error } = await supabase
    .from("messages")
    .select("*")
    .eq("chat_id", ctx.params.chatId)
    .eq("user_id", user.id)
    .order("created_at", { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ messages: data || [] });
}

export async function DELETE(
  req: NextRequest,
  ctx: { params: { chatId: string } }
) {
  const user = await verifyJwt(req.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const supabase = createSupabaseService();
  const { error } = await supabase
    .from("chats")
    .delete()
    .eq("id", ctx.params.chatId)
    .eq("user_id", user.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ deleted: ctx.params.chatId });
}
