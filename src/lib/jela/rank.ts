/**
 * "আমার জেলা" phase 1b on the server: ❤ likes on lists (one per visitor), the "জেলার সেরা"
 * ranking, the week's most-liked lists and the month's best list. What counts is decided in the
 * database views (20261211000000_amar_jela_rankings.sql): public lists by visitors, at most 3 a day
 * from one network/browser; likes older than 5 minutes, at most 20 a day from one signal, not on a
 * held list. Server-side only.
 */
import { db } from "../db";
import { getList } from "./db";
import { CATEGORY_KEYS, type JelaCategory, type JelaList } from "./shared";

const missing = (code?: string) => code === "42P01" || code === "PGRST205";
const LIST_COLUMNS = "id,district,nickname,items,status,team,created_at,updated_at";

/** Likes that arrive this fast on one list, from visitors who made no list themselves, hold it. */
export const BURST = { likes: 30, minutes: 10 };
/** A month's best list needs at least this many likes. */
export const MONTH_BEST_MIN = 3;
/** Shown per category. */
export const RANK_TOP = 5;

export type RankRow = { name: string; place?: string; points: number; lists: number };
export type Ranking = { ready: boolean; lists: number; categories: Partial<Record<JelaCategory, RankRow[]>> };

/** How many lists of a district count (for the threshold). Before the 1b migration: its public visitor lists. */
export async function countedLists(district: string): Promise<number> {
  const r = await db().from("jela_counted_lists").select("id", { count: "exact", head: true }).eq("district", district);
  if (!r.error) return r.count ?? 0;
  if (!missing(r.error.code)) console.error("jela_counted_lists:", r.error.message);
  const f = await db().from("jela_lists").select("id", { count: "exact", head: true }).eq("district", district).eq("status", "public").eq("team", false);
  return f.count ?? 0;
}

/** Ranking rows grouped by category, the top few each, most points first (ties: more lists). */
export function groupRanking(rows: { category: string; name: string; place_slug: string | null; points: number; lists: number }[], top = RANK_TOP): Ranking["categories"] {
  const out: Ranking["categories"] = {};
  for (const key of CATEGORY_KEYS) {
    const r = rows
      .filter((x) => x.category === key)
      .sort((a, b) => b.points - a.points || b.lists - a.lists || a.name.localeCompare(b.name, "bn"))
      .slice(0, top)
      .map((x) => ({ name: x.name, ...(x.place_slug ? { place: x.place_slug } : {}), points: x.points, lists: x.lists }));
    if (r.length) out[key] = r;
  }
  return out;
}

/** A district's "জেলার সেরা": only once it has `threshold` counted lists. */
export async function districtRanking(district: string, threshold: number): Promise<Ranking> {
  const lists = await countedLists(district);
  if (lists < threshold) return { ready: false, lists, categories: {} };
  const { data, error } = await db().from("jela_rankings").select("category,name,place_slug,points,lists").eq("district", district).order("points", { ascending: false }).limit(600);
  if (error) {
    if (!missing(error.code)) console.error("jela_rankings:", error.message);
    return { ready: false, lists, categories: {} };
  }
  return { ready: true, lists, categories: groupRanking(data ?? []) };
}

/** Counted likes per list, for these lists (or a district's, since a time). */
async function likeCounts(filter: { ids?: string[]; district?: string; since?: string }): Promise<Map<string, number>> {
  let q = db().from("jela_counted_likes").select("list_id").limit(20000);
  if (filter.ids) {
    if (!filter.ids.length) return new Map();
    q = q.in("list_id", filter.ids);
  }
  if (filter.district) q = q.eq("district", filter.district);
  if (filter.since) q = q.gte("created_at", filter.since);
  const { data, error } = await q;
  if (error) {
    if (!missing(error.code)) console.error("jela_counted_likes:", error.message);
    return new Map();
  }
  const m = new Map<string, number>();
  for (const r of data ?? []) m.set(r.list_id as string, (m.get(r.list_id as string) ?? 0) + 1);
  return m;
}

export type LikeState = { likes: number; mine: boolean };

/**
 * Likes of these lists as visitors see them: the counted ones, plus the visitor's own like while it
 * is still too new to count (so their tap shows at once).
 */
export async function likesOf(ids: string[], visitor?: string): Promise<Map<string, LikeState>> {
  const counted = await likeCounts({ ids });
  const own = new Map<string, string>();
  if (visitor && ids.length) {
    const { data, error } = await db().from("jela_list_likes").select("list_id,created_at").eq("visitor_hash", visitor).in("list_id", ids);
    if (error && !missing(error.code)) console.error("jela_list_likes:", error.message);
    for (const r of data ?? []) own.set(r.list_id as string, r.created_at as string);
  }
  const fresh = (at: string) => Date.now() - Date.parse(at) < 5 * 60_000;
  return new Map(ids.map((id) => [id, { likes: (counted.get(id) ?? 0) + (own.has(id) && fresh(own.get(id)!) ? 1 : 0), mine: own.has(id) }]));
}

const toList = (r: Record<string, unknown>): JelaList => ({
  id: r.id as string,
  district: r.district as string,
  nickname: (r.nickname as string | null) ?? null,
  items: (r.items as JelaList["items"]) ?? {},
  status: r.status as JelaList["status"],
  team: !!r.team,
  created_at: r.created_at as string,
  updated_at: r.updated_at as string,
});

/** Public lists by id, in the given order. */
async function listsByIds(ids: string[]): Promise<JelaList[]> {
  if (!ids.length) return [];
  const { data, error } = await db().from("jela_lists").select(LIST_COLUMNS).in("id", ids).eq("status", "public");
  if (error) return [];
  const byId = new Map((data ?? []).map((r) => [r.id as string, toList(r)]));
  return ids.map((id) => byId.get(id)).filter((l): l is JelaList => !!l);
}

/** Most likes first; ties: the list that reached it first (older). */
export function topIds(counts: Map<string, number>, n: number, min = 1): string[] {
  return [...counts.entries()]
    .filter(([, c]) => c >= min)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, n)
    .map(([id]) => id);
}

/** "সেরা এই সপ্তাহে": a district's lists with the most likes in the last 7 days. */
export async function weekTop(district: string, n = 12): Promise<JelaList[]> {
  const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
  return listsByIds(topIds(await likeCounts({ district, since }), n));
}

/** The first moment of this month in Dhaka (UTC+6), as an ISO time. */
export function monthStartDhaka(now = new Date()): string {
  const dhaka = new Date(now.getTime() + 6 * 3_600_000);
  return new Date(Date.UTC(dhaka.getUTCFullYear(), dhaka.getUTCMonth(), 1) - 6 * 3_600_000).toISOString();
}

/** "এই মাসের সেরা তালিকা": the district's most-liked list this month (an honour badge, no prize). */
export async function monthBest(district: string): Promise<{ list: JelaList; likes: number } | null> {
  const counts = await likeCounts({ district, since: monthStartDhaka() });
  const [id] = topIds(counts, 1, MONTH_BEST_MIN);
  if (!id) return null;
  const [list] = await listsByIds([id]);
  return list ? { list, likes: counts.get(id)! } : null;
}

/**
 * ❤ or take it back. Not on one's own list, nor on a list that isn't public. A burst of likes
 * from visitors who made no list themselves holds the list's likes for the admin.
 */
export async function setLike(id: string, visitor: string, ipDay: string, like: boolean): Promise<"ok" | "own" | "missing"> {
  const found = await getList(id, visitor);
  if (!found || found.list.status !== "public") return "missing";
  if (found.mine) return "own";
  if (!like) {
    const { error } = await db().from("jela_list_likes").delete().eq("list_id", id).eq("visitor_hash", visitor);
    if (error) throw new Error(`Database: ${error.message}`);
    return "ok";
  }
  const { error } = await db().from("jela_list_likes").upsert({ list_id: id, visitor_hash: visitor, ip_day_hash: ipDay }, { onConflict: "list_id,visitor_hash", ignoreDuplicates: true });
  if (error) throw new Error(`Database: ${error.message}`);
  await checkBurst(id);
  return "ok";
}

async function checkBurst(id: string): Promise<void> {
  const since = new Date(Date.now() - BURST.minutes * 60_000).toISOString();
  const { data } = await db().from("jela_list_likes").select("visitor_hash").eq("list_id", id).gte("created_at", since).limit(500);
  const recent = (data ?? []).map((r) => r.visitor_hash as string);
  if (recent.length < BURST.likes) return;
  const makers = await db().from("jela_lists").select("visitor_hash").in("visitor_hash", recent);
  const known = new Set((makers.data ?? []).map((r) => r.visitor_hash as string));
  if (recent.filter((v) => !known.has(v)).length < BURST.likes) return;
  await db()
    .from("jela_lists")
    .update({ likes_held: true, moderation: { reason: "like-burst", at: new Date().toISOString() } })
    .eq("id", id);
}

/** How many of a district's counted lists chose a word (or pick) in a category, and of how many. */
export async function pickVotes(district: string, category: JelaCategory, name: string): Promise<{ n: number; total: number } | null> {
  const [total, { data, error }] = await Promise.all([
    countedLists(district),
    db().from("jela_rankings").select("name,lists").eq("district", district).eq("category", category).limit(400),
  ]);
  if (error) return null;
  const key = name.normalize("NFC").trim().toLowerCase();
  const row = (data ?? []).find((r) => String(r.name).normalize("NFC").trim().toLowerCase() === key);
  return row ? { n: Number(row.lists), total } : { n: 0, total };
}
