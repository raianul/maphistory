import type { NextRequest } from "next/server";
import { districtPlaces, getList, storedCandidates } from "@/lib/jela/db";
import { pickVotes } from "@/lib/jela/rank";
import { buliReason, isCategory, isListId, wordParts } from "@/lib/jela/shared";
import { VISITOR_COOKIE, visitorKey } from "@/lib/reactions";
import { buliCard } from "@/lib/og/buli-card";
import { jelaCard } from "@/lib/og/jela-card";

/**
 * A list's card: /og/jela/<id> (the list page's link preview, 1200×630) or ?format=post
 * (1080×1350, to download for a Facebook post or story); &only=<category> draws that category alone
 * ("বাগেরহাটের সেরা ৩টি বুলি"); বুলি gets its own poster (buli-card.tsx), also as &format=story. A list that isn't public shows its picks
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
  const only = q.get("only");
  const words = open ? list.items.dialect : undefined;
  if (only === "dialect" && words?.length) {
    // Meanings and examples as they are now (the বুলি check may have corrected them).
    const byId = new Map((await storedCandidates(list.district, true)).map((c) => [c.id, c]));
    const shown = words.map((p) => {
      const c = p.cid != null ? byId.get(p.cid) : undefined;
      if (c?.reason) return { word: p.name, ...buliReason(c.reason) };
      const w = wordParts(p);
      return { word: w.word, meaning: w.meaning, example: null };
    });
    const votes = list.status === "public" ? await pickVotes(list.district, "dialect", words[0].name) : null;
    const f = q.get("format");
    const res = await buliCard({ district: list.district, nickname: list.nickname, words: shown, votes: votes && votes.n >= 3 ? votes : null, format: f === "post" || f === "story" ? f : "link" });
    if (list.status !== "public") res.headers.set("Cache-Control", "private, no-store");
    return res;
  }
  const format = q.get("format") === "post" ? "post" : "link";
  const res = await jelaCard({ district: list.district, nickname: open ? list.nickname : null, items: open ? list.items : null, team: list.team, pins, format, only: isCategory(only) ? only : undefined });
  // Edits change the card: its address carries ?v=<updated_at>. A private list's card is never shared caches' business.
  if (list.status !== "public") res.headers.set("Cache-Control", "private, no-store");
  return res;
}
