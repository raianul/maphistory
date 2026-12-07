import type { NextRequest } from "next/server";
import { deleteList } from "@/lib/jela/db";
import { requestVisitor } from "@/lib/jela/request";
import { isListId } from "@/lib/jela/shared";

/** "মুছে ফেলুন": the visitor deletes their own list (only from the phone that made it). */
export async function DELETE(req: NextRequest, { params }: RouteContext<"/api/jela/lists/[id]">) {
  const { id } = await params;
  if (!isListId(id)) return Response.json({ error: "Not found" }, { status: 404 });
  const v = requestVisitor(req);
  if (v.isNew) return Response.json({ error: "শুধু যে ফোন থেকে বানানো হয়েছে, সেখান থেকেই মোছা যায়।" }, { status: 403 });
  try {
    const done = await deleteList(id, v.visitor);
    return done ? Response.json({ ok: true }) : Response.json({ error: "শুধু যে ফোন থেকে বানানো হয়েছে, সেখান থেকেই মোছা যায়।" }, { status: 403 });
  } catch (e) {
    console.error(e);
    return Response.json({ error: "মোছা গেল না, একটু পরে আবার চেষ্টা করুন।" }, { status: 503 });
  }
}
