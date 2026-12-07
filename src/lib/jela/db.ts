/**
 * "আমার জেলা" on the server: the suggestions a district's builder offers, saving, reading, deleting
 * and reporting lists, and the feature's settings. Server-side only (the secret key).
 */
import { createHash, randomBytes } from "node:crypto";
import { getDistrict } from "../bd-areas";
import { db, listMapPins } from "../db";
import { visitorKey } from "../reactions";
import { moderate, type Verdict } from "./moderation";
import { CATEGORY_KEYS, DEFAULT_OPEN_CATEGORIES, DEFAULT_RANK_THRESHOLD, meaningOf, type JelaCandidate, type JelaCategory, type JelaItems, type JelaList, type JelaPick, type JelaStatus, type OpenDistricts } from "./shared";

const missing = (code?: string) => code === "42P01" || code === "PGRST205";
const LIST_COLUMNS = "id,district,nickname,items,status,team,created_at,updated_at";

/** For comparing names: no spaces or punctuation, lowercase. */
export const nameKey = (s: string) => s.normalize("NFC").toLowerCase().replace(/[\s\p{P}]+/gu, "");

/** A new list id: 8 lowercase letters and digits. */
export function newListId(): string {
  const abc = "abcdefghijklmnopqrstuvwxyz0123456789";
  return [...randomBytes(8)].map((b) => abc[b % abc.length]).join("");
}

/** The second anti-spam signal: the network and browser, hashed, changing every day. */
export function ipDayHash(ip: string | null | undefined, ua: string | null | undefined, day = new Date().toISOString().slice(0, 10)): string {
  const salt = process.env.VISITOR_SALT || process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  return createHash("sha256").update(`jela:${salt}:${day}:${ip ?? ""}:${ua ?? ""}`).digest("hex").slice(0, 32);
}

export { visitorKey };

/** Our places on the map in the district (the most opened first), with where they are. */
export async function districtPlaces(district: string, limit = 60) {
  const pins = await listMapPins({ district }, limit).catch((e) => {
    console.error("jela places:", (e as Error).message);
    return [];
  });
  return pins.filter((p) => p.slug).map((p) => ({ slug: p.slug!, name: p.label, line: p.line ?? "", lat: p.lat, lng: p.lng }));
}

/**
 * The AI-prepared (and later visitor) suggestions of a district. Empty before the migration.
 * `all`: hidden ones too (a saved list may have picked one the AI later dropped).
 */
export async function storedCandidates(district: string, all = false): Promise<JelaCandidate[]> {
  let q = db().from("jela_candidates").select("id,category,name_bn,reason_bn,source_url,place_slug,origin").eq("district", district);
  if (!all) q = q.eq("status", "active");
  const { data, error } = await q.order("rank", { ascending: true }).limit(all ? 2000 : 400);
  if (error) {
    if (!missing(error.code)) console.error("jela_candidates:", error.message);
    return [];
  }
  return (data ?? []).map((r) => ({
    id: r.id as number,
    category: r.category as JelaCategory,
    name: r.name_bn as string,
    reason: (r.reason_bn as string) ?? "",
    ...(r.place_slug ? { place: r.place_slug as string } : {}),
    ...(r.source_url ? { source: r.source_url as string } : {}),
    origin: r.origin as "ai" | "visitor",
  }));
}

/**
 * Everything the builder offers for a district: in "ঘুরে দেখার জায়গা" our own places first, then
 * the AI's (those that are already our places left out); the other categories the AI's.
 */
export async function suggestionsFor(district: string): Promise<JelaCandidate[]> {
  const [places, stored] = await Promise.all([districtPlaces(district), storedCandidates(district)]);
  const ours: JelaCandidate[] = places.map((p) => ({ category: "place", name: p.name, reason: p.line, place: p.slug, origin: "place" }));
  const known = new Set(places.map((p) => nameKey(p.name)));
  const rest = stored.filter((c) => !(c.category === "place" && known.has(nameKey(c.name))));
  return [...ours, ...rest];
}

const toList = (r: Record<string, unknown>): JelaList => ({
  id: r.id as string,
  district: r.district as string,
  nickname: (r.nickname as string | null) ?? null,
  items: (r.items as JelaItems) ?? {},
  status: r.status as JelaStatus,
  team: !!r.team,
  created_at: r.created_at as string,
  updated_at: r.updated_at as string,
});

/** A list with whether this visitor made it. Null when there is none (or before the migration). */
export async function getList(id: string, visitor?: string): Promise<{ list: JelaList; mine: boolean } | null> {
  const { data, error } = await db().from("jela_lists").select(`${LIST_COLUMNS},visitor_hash`).eq("id", id).maybeSingle();
  if (error) {
    if (!missing(error.code)) console.error("jela_lists:", error.message);
    return null;
  }
  if (!data) return null;
  return { list: toList(data), mine: !!visitor && data.visitor_hash === visitor };
}

/** This visitor's list in a district, if they made one. */
export async function visitorList(district: string, visitor: string): Promise<JelaList | null> {
  const { data, error } = await db().from("jela_lists").select(LIST_COLUMNS).eq("district", district).eq("visitor_hash", visitor).maybeSingle();
  if (error) {
    if (!missing(error.code)) console.error("jela_lists:", error.message);
    return null;
  }
  return data ? toList(data) : null;
}

/** A district's newest public lists, and how many public lists by visitors (not the team) it has. */
export async function districtLists(district: string, limit = 12): Promise<{ lists: JelaList[]; count: number }> {
  const [recent, count] = await Promise.all([
    db().from("jela_lists").select(LIST_COLUMNS).eq("district", district).eq("status", "public").order("created_at", { ascending: false }).limit(limit),
    db().from("jela_lists").select("id", { count: "exact", head: true }).eq("district", district).eq("status", "public").eq("team", false),
  ]);
  if (recent.error) {
    if (!missing(recent.error.code)) console.error("jela_lists:", recent.error.message);
    return { lists: [], count: 0 };
  }
  return { lists: (recent.data ?? []).map(toList), count: count.count ?? 0 };
}

/**
 * Picks as they are saved: a suggestion keeps the suggestion's own name (whatever the browser sent),
 * a place must be one of our places in the district, a people pick must be a suggestion.
 */
export async function resolvePicks(district: string, items: JelaItems): Promise<{ ok: true; items: JelaItems } | { ok: false; error: string }> {
  const [stored, places] = await Promise.all([storedCandidates(district, true), districtPlaces(district, 2000)]);
  const byId = new Map(stored.map((c) => [c.id!, c]));
  const placeName = new Map(places.map((p) => [p.slug, p.name]));
  const out: JelaItems = {};
  for (const key of CATEGORY_KEYS) {
    const picks = items[key];
    if (!picks?.length) continue;
    const resolved: JelaPick[] = [];
    for (const p of picks) {
      if (p.own) resolved.push(p);
      else if (p.cid != null) {
        const c = byId.get(p.cid);
        if (!c || c.category !== key) return { ok: false, error: "একটি প্রস্তাব আর পাওয়া যাচ্ছে না। পাতাটি আবার খুলুন।" };
        resolved.push({ name: c.name, cid: c.id, ...(c.place ? { place: c.place } : {}), ...(key === "dialect" && c.reason ? { note: meaningOf(c.reason) } : {}) });
      } else if (p.place) {
        const name = placeName.get(p.place);
        if (key !== "place" || !name) return { ok: false, error: "একটি জায়গা এই জেলায় পাওয়া যায়নি।" };
        resolved.push({ name, place: p.place });
      }
    }
    out[key] = resolved;
  }
  return { ok: true, items: out };
}

/** The texts a visitor wrote themselves (their own picks and nickname): what moderation checks. */
export function ownTexts(items: JelaItems, nickname: string | null) {
  const texts: { kind: "nickname" | "pick"; category?: string; text: string }[] = [];
  if (nickname) texts.push({ kind: "nickname", text: nickname });
  for (const key of CATEGORY_KEYS) for (const p of items[key] ?? []) if (p.own) texts.push({ kind: "pick", category: key, text: p.name });
  return texts;
}

export type SaveResult = { list: JelaList; verdict: Verdict };

/**
 * Saves a visitor's list for a district (their one list there: a second save edits it, keeping its
 * address). Own texts are checked first; a list that fails is saved private. A list the admin or
 * three reports hid stays hidden.
 */
export async function saveList(
  input: { district: string; nickname: string | null; items: JelaItems; visitor: string; ipDay: string },
  check: typeof moderate = moderate,
): Promise<SaveResult> {
  const d = getDistrict(input.district)!;
  const verdict = await check(d.name_bn, ownTexts(input.items, input.nickname));
  const existing = await db().from("jela_lists").select("id,status").eq("district", input.district).eq("visitor_hash", input.visitor).maybeSingle();
  if (existing.error) throw new Error(`Database: ${existing.error.message}`);
  const status: JelaStatus = existing.data?.status === "hidden" ? "hidden" : verdict.ok ? "public" : "private";
  const row = {
    district: input.district,
    nickname: input.nickname,
    items: input.items,
    visitor_hash: input.visitor,
    ip_day_hash: input.ipDay,
    status,
    moderation: verdict.ok ? null : { reason: verdict.reason, text: verdict.text ?? null, at: new Date().toISOString() },
  };
  const q = existing.data
    ? db().from("jela_lists").update(row).eq("id", existing.data.id).select(LIST_COLUMNS).single()
    : db().from("jela_lists").insert({ id: newListId(), ...row }).select(LIST_COLUMNS).single();
  const { data, error } = await q;
  if (error) throw new Error(`Database: ${error.message}`);
  return { list: toList(data), verdict };
}

/** Deletes a visitor's own list. False when it isn't theirs (or is gone). */
export async function deleteList(id: string, visitor: string): Promise<boolean> {
  const { data, error } = await db().from("jela_lists").delete().eq("id", id).eq("visitor_hash", visitor).select("id");
  if (error) throw new Error(`Database: ${error.message}`);
  return (data?.length ?? 0) > 0;
}

/** Reports that hide a list until the daily run (or the admin) looks at it. */
export const REPORTS_TO_HIDE = 3;

/** "রিপোর্ট": once per visitor per list; the third hides it. */
export async function reportList(id: string, visitor: string, reason: string | null): Promise<"ok" | "own" | "missing"> {
  const found = await getList(id, visitor);
  if (!found) return "missing";
  if (found.mine) return "own";
  const { error } = await db().from("jela_reports").upsert({ list_id: id, visitor_hash: visitor, reason }, { onConflict: "list_id,visitor_hash", ignoreDuplicates: true });
  if (error) throw new Error(`Database: ${error.message}`);
  const { count } = await db().from("jela_reports").select("list_id", { count: "exact", head: true }).eq("list_id", id);
  const n = count ?? 0;
  const hide = n >= REPORTS_TO_HIDE && found.list.status === "public" && !found.list.team;
  await db()
    .from("jela_lists")
    .update({ reports: n, ...(hide ? { status: "hidden", moderation: { reason: "reports", at: new Date().toISOString() } } : {}) })
    .eq("id", id);
  return "ok";
}

// ── Settings ──────────────────────────────────────────────────────────────────────────────

/** Lists a district needs before its "জেলার সেরা" ranking shows (Admin → আমার জেলা). */
export async function rankThreshold(): Promise<number> {
  const { data, error } = await db().from("jela_settings").select("value").eq("key", "rank_threshold").maybeSingle();
  if (error || data == null) return DEFAULT_RANK_THRESHOLD;
  const n = Number(data.value);
  return Number.isInteger(n) && n >= 1 && n <= 100 ? n : DEFAULT_RANK_THRESHOLD;
}

/** The categories visitors can make a card for now (Admin → আমার জেলা). */
export async function openCategories(): Promise<JelaCategory[]> {
  const { data, error } = await db().from("jela_settings").select("value").eq("key", "open_categories").maybeSingle();
  if (error || !Array.isArray(data?.value)) return DEFAULT_OPEN_CATEGORIES;
  const open = CATEGORY_KEYS.filter((k) => (data.value as unknown[]).includes(k));
  return open.length ? open : DEFAULT_OPEN_CATEGORIES;
}

export async function setOpenCategories(open: JelaCategory[], by?: string): Promise<void> {
  const { error } = await db().from("jela_settings").upsert({ key: "open_categories", value: open, updated_at: new Date().toISOString(), updated_by: by ?? null });
  if (error) throw new Error(`Database: ${error.message}`);
}

/**
 * The history map's open districts (Admin → Settings → History map: open areas), null = all.
 * Kept in jela_settings (a key/value table, so no migration). বুলি is open everywhere: this is
 * only for the map. Never throws: an unreadable setting keeps all open.
 */
export async function mapOpenDistricts(): Promise<OpenDistricts> {
  const { data, error } = await db().from("jela_settings").select("value").eq("key", "map_open_districts").maybeSingle();
  if (error || !Array.isArray(data?.value)) return null;
  return (data.value as unknown[]).filter((s): s is string => typeof s === "string" && !!getDistrict(s));
}

export async function setMapOpenDistricts(open: OpenDistricts, by?: string): Promise<void> {
  const { error } = await db().from("jela_settings").upsert({ key: "map_open_districts", value: open ?? "all", updated_at: new Date().toISOString(), updated_by: by ?? null });
  if (error) throw new Error(`Database: ${error.message}`);
}

export async function setRankThreshold(n: number, by?: string): Promise<void> {
  const { error } = await db().from("jela_settings").upsert({ key: "rank_threshold", value: n, updated_at: new Date().toISOString(), updated_by: by ?? null });
  if (error) throw new Error(missing(error.code) ? "Run supabase/migrations/20261210000000_amar_jela.sql in Supabase first." : `Database: ${error.message}`);
}

// ── Admin ─────────────────────────────────────────────────────────────────────────────────

export type AdminJelaList = JelaList & { moderation: { reason?: string; text?: string | null } | null; reports: number; likes_held?: boolean };

/** The newest lists (all statuses), for Admin → আমার জেলা. */
export async function adminLists(filter: { district?: string; status?: JelaStatus } = {}, limit = 200): Promise<{ lists: AdminJelaList[]; ready: boolean }> {
  const query = (columns: string) => {
    let q = db().from("jela_lists").select(columns).order("created_at", { ascending: false }).limit(limit);
    if (filter.district) q = q.eq("district", filter.district);
    if (filter.status) q = q.eq("status", filter.status);
    return q;
  };
  let res = await query(`${LIST_COLUMNS},moderation,reports,likes_held`);
  // Before the phase 1b migration there is no likes_held.
  if (res.error?.code === "42703") res = await query(`${LIST_COLUMNS},moderation,reports`);
  const { data, error } = res;
  if (error) {
    if (missing(error.code)) return { lists: [], ready: false };
    throw new Error(`Database: ${error.message}`);
  }
  const rows = (data ?? []) as unknown as Record<string, unknown>[];
  return {
    lists: rows.map((r) => ({ ...toList(r), moderation: (r.moderation as AdminJelaList["moderation"]) ?? null, reports: (r.reports as number) ?? 0, likes_held: !!r.likes_held })),
    ready: true,
  };
}

/** The admin sets a list's status or marks it as the team's. */
export async function updateListAdmin(id: string, change: { status?: JelaStatus; team?: boolean; likes_held?: boolean }): Promise<void> {
  const patch: Record<string, unknown> = {};
  if (typeof change.likes_held === "boolean") patch.likes_held = change.likes_held;
  if (change.status) patch.status = change.status;
  if (typeof change.team === "boolean") patch.team = change.team;
  if (!Object.keys(patch).length) return;
  const { error } = await db().from("jela_lists").update(patch).eq("id", id);
  if (error) throw new Error(`Database: ${error.message}`);
}

/** Lists per district (public, by visitors), for the picker and the admin. */
export async function listCounts(): Promise<Map<string, number>> {
  const { data, error } = await db().from("jela_lists").select("district").eq("status", "public").eq("team", false).limit(20000);
  if (error) return new Map();
  const m = new Map<string, number>();
  for (const r of data ?? []) m.set(r.district as string, (m.get(r.district as string) ?? 0) + 1);
  return m;
}
