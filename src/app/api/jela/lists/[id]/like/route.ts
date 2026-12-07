import { NextResponse, type NextRequest } from "next/server";
import { likesOf, setLike } from "@/lib/jela/rank";
import { keepVisitor, requestVisitor } from "@/lib/jela/request";
import { isListId } from "@/lib/jela/shared";
import { verifyTurnstile } from "@/lib/jela/turnstile";

/*
 * ❤ on a list: POST { like: true | false, token } → { likes, mine }. One per visitor per list, not on
 * one's own. `token` is the Turnstile bot check's (needed to like, not to take it back). Likes count
 * after a few minutes (see lib/jela/rank.ts).
 */
const noStore = { "Cache-Control": "no-store" };

export async function POST(req: NextRequest, { params }: RouteContext<"/api/jela/lists/[id]/like">) {
  const { id } = await params;
  if (!isListId(id)) return Response.json({ error: "Not found" }, { status: 404, headers: noStore });
  const body = (await req.json().catch(() => null)) as { like?: unknown; token?: unknown } | null;
  if (typeof body?.like !== "boolean") return Response.json({ error: "Bad request" }, { status: 400, headers: noStore });
  const v = requestVisitor(req);
  if (body.like && !(await verifyTurnstile(body.token, v.ip))) return Response.json({ error: "যাচাই করা গেল না, আবার চেষ্টা করুন।" }, { status: 403, headers: noStore });
  try {
    const r = await setLike(id, v.visitor, v.ipDay, body.like);
    if (r === "missing") return Response.json({ error: "Not found" }, { status: 404, headers: noStore });
    if (r === "own") return Response.json({ error: "নিজের তালিকায় ভোট দেওয়া যায় না।" }, { status: 400, headers: noStore });
    const state = (await likesOf([id], v.visitor)).get(id)!;
    return keepVisitor(NextResponse.json(state, { headers: noStore }), v);
  } catch (e) {
    console.error(e);
    return Response.json({ error: "এখন ভোট দেওয়া গেল না, একটু পরে চেষ্টা করুন।" }, { status: 503, headers: noStore });
  }
}
