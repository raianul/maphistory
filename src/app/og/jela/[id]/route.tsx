import type { NextRequest } from "next/server";
import { districtPlaces, getList } from "@/lib/jela/db";
import { isCategory, isListId } from "@/lib/jela/shared";
import { VISITOR_COOKIE, visitorKey } from "@/lib/reactions";
import { jelaCard } from "@/lib/og/jela-card";

/**
 * A list's card: /og/jela/<id> (the list page's link preview, 1200×630) or ?format=post
 * (1080×1350, to download for a Facebook post or story); &only=<category> draws that category alone
 * ("বাগেরহাটের সেরা ৩টি বুলি"). A list that isn't public shows its picks
 * only to its maker (their card still works); everyone else gets the district's invitation card.
 */
export async function GET(req: NextRequest, { params }: RouteContext<"/og/jela/[id]">) {
  const { id: raw } = await params;
  const id = raw.replace(/\.(png|jpg)$/, "");
  if (!isListId(id)) return new Response("Not found", { status: 404 });
  const token = req.cookies.get(VISITOR_COOKIE)?.value;
  const found = await getList(id, token ? visitorKey(token) : undefined);
  if (!found) return new Response("Not found", { status: 404 });
  const { list, mine } = found;
  const open = list.status === "public" || mine;
  const pins = await districtPlaces(list.district, 40);
  const q = new URL(req.url).searchParams;
  const format = q.get("format") === "post" ? "post" : "link";
  const only = q.get("only");
  const res = await jelaCard({ district: list.district, nickname: open ? list.nickname : null, items: open ? list.items : null, team: list.team, pins, format, only: isCategory(only) ? only : undefined });
  // Edits change the card: its address carries ?v=<updated_at>. A private list's card is never shared caches' business.
  if (list.status !== "public") res.headers.set("Cache-Control", "private, no-store");
  return res;
}
