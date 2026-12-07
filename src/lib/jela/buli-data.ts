/**
 * What the বুলি home page and the /buli map show: each district's card count, whether it is open,
 * and its top words (readers' votes first, else the AI-prepared words in their order). Server-only:
 * three queries for the whole country, never one per district.
 */
import { DISTRICTS } from "../bd-areas";
import { db } from "../db";
import { listCounts } from "./db";
import { meaningOf } from "./shared";

export type BuliWord = { name: string; meaning: string };
export type BuliDistrict = { slug: string; bn: string; en: string; division: string; cards: number; open: boolean; words: BuliWord[]; voted: boolean };
export type BuliData = { districts: BuliDistrict[]; total: number; openCount: number };

/** The top `n` words of each district: by readers' points when it has any, else by the AI's order. */
export function topWords(
  candidates: { district: string; name: string; reason: string }[],
  votes: { district: string; name: string; points: number }[],
  n = 3,
): Map<string, { words: BuliWord[]; voted: boolean }> {
  const meaning = new Map(candidates.map((c) => [`${c.district}|${c.name}`, meaningOf(c.reason)]));
  const out = new Map<string, { words: BuliWord[]; voted: boolean }>();
  const byPoints = [...votes].sort((a, b) => b.points - a.points);
  for (const v of byPoints) {
    const e = out.get(v.district) ?? { words: [], voted: true };
    if (e.words.length < n) e.words.push({ name: v.name, meaning: meaning.get(`${v.district}|${v.name}`) ?? "" });
    out.set(v.district, e);
  }
  for (const c of candidates) {
    if (out.get(c.district)?.voted) continue;
    const e = out.get(c.district) ?? { words: [], voted: false };
    if (e.words.length < n) e.words.push({ name: c.name, meaning: meaningOf(c.reason) });
    out.set(c.district, e);
  }
  return out;
}

export async function buliData(): Promise<BuliData> {
  const [counts, cands, votes] = await Promise.all([
    listCounts().catch(() => new Map<string, number>()),
    db().from("jela_candidates").select("district,name_bn,reason_bn").eq("category", "dialect").eq("status", "active").order("rank").limit(3000),
    db().from("jela_rankings").select("district,name,points").eq("category", "dialect").order("points", { ascending: false }).limit(3000),
  ]);
  const tops = topWords(
    (cands.data ?? []).map((r) => ({ district: r.district as string, name: r.name_bn as string, reason: (r.reason_bn as string) ?? "" })),
    (votes.data ?? []).map((r) => ({ district: r.district as string, name: r.name as string, points: Number(r.points) || 0 })),
  );
  const districts = DISTRICTS.map((d) => ({
    slug: d.slug,
    bn: d.name_bn,
    en: d.name_en,
    division: d.division,
    cards: counts.get(d.slug) ?? 0,
    // বুলি is open in every district (the area lock is the history map's, not বুলি's).
    open: true,
    words: tops.get(d.slug)?.words ?? [],
    voted: tops.get(d.slug)?.voted ?? false,
  }));
  return { districts, total: districts.reduce((n, d) => n + d.cards, 0), openCount: districts.filter((d) => d.open).length };
}
