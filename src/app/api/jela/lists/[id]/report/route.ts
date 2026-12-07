import { NextResponse, type NextRequest } from "next/server";
import { reportList } from "@/lib/jela/db";
import { keepVisitor, requestVisitor } from "@/lib/jela/request";
import { cleanText, isListId } from "@/lib/jela/shared";

/** "রিপোর্ট" on a list: { reason? }. One per visitor per list; three hide it. */
export async function POST(req: NextRequest, { params }: RouteContext<"/api/jela/lists/[id]/report">) {
  const { id } = await params;
  if (!isListId(id)) return Response.json({ error: "Not found" }, { status: 404 });
  const body = (await req.json().catch(() => null)) as { reason?: unknown } | null;
  const reason = typeof body?.reason === "string" ? cleanText(body.reason).slice(0, 200) || null : null;
  const v = requestVisitor(req);
  try {
    const r = await reportList(id, v.visitor, reason);
    if (r === "missing") return Response.json({ error: "Not found" }, { status: 404 });
    if (r === "own") return Response.json({ error: "নিজের তালিকা রিপোর্ট করা যায় না।" }, { status: 400 });
    return keepVisitor(NextResponse.json({ ok: true }), v);
  } catch (e) {
    console.error(e);
    return Response.json({ error: "পাঠানো গেল না, একটু পরে আবার চেষ্টা করুন।" }, { status: 503 });
  }
}
