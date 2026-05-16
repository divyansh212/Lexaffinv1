import { NextRequest, NextResponse } from "next/server";

import { verifyJwt } from "@/lib/supabase-server";
import { workerFormData } from "@/lib/worker";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(req: NextRequest) {
  const user = await verifyJwt(req.headers.get("authorization"));
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const incoming = await req.formData();
  const file = incoming.get("file");
  const title = incoming.get("title");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "file required" }, { status: 400 });
  }
  if (typeof title !== "string" || !title) {
    return NextResponse.json({ error: "title required" }, { status: 400 });
  }

  // Re-pack for worker (must include user_id)
  const fd = new FormData();
  fd.append("file", file, file.name);
  fd.append("title", title);
  fd.append("user_id", user.id);

  try {
    const data = await workerFormData("/worker/ingest/pdf", fd);
    return NextResponse.json(data);
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 502 });
  }
}
