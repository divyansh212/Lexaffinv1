import { NextRequest, NextResponse } from "next/server";

import { verifyJwt } from "@/lib/supabase-server";
import { workerJson } from "@/lib/worker";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const user = await verifyJwt(req.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let body: { ticker?: string };
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (!body.ticker) return NextResponse.json({ error: "ticker required" }, { status: 400 });

  try {
    const data = await workerJson("/worker/ingest/ticker", {
      user_id: user.id,
      ticker: body.ticker,
    });
    return NextResponse.json(data);
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 502 });
  }
}
