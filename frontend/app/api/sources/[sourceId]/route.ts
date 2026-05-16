import { NextRequest, NextResponse } from "next/server";

import { createSupabaseService, verifyJwt } from "@/lib/supabase-server";

export const runtime = "nodejs";

export async function DELETE(
  req: NextRequest,
  ctx: { params: { sourceId: string } }
) {
  const user = await verifyJwt(req.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const supabase = createSupabaseService();
  const { error } = await supabase
    .from("sources")
    .delete()
    .eq("id", ctx.params.sourceId)
    .eq("user_id", user.id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ deleted: ctx.params.sourceId });
}
