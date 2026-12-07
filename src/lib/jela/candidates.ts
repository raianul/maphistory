/**
 * The AI-prepared suggestions for "আমার জেলা" (labelled "✦ AI-প্রস্তাব"): 10–15 per category per
 * district, each with a one-line reason and a source where possible. Made once per district by
 * `pnpm fill-jela` (a developer job, not the admin's daily AI limit); visitors never wait for AI.
 * Server-side only.
 */
import { z } from "zod";
import { db } from "../db";
import { CATEGORY_KEYS, cleanText, type JelaCategory } from "./shared";
import { ruleCheck } from "./moderation";
import { extractJson } from "../research/discover";

/** Historical figures must have died before this year: a simple cutoff that keeps today's politics out. */
export const PEOPLE_DIED_BEFORE = 2000;

export function candidatesPrompt(districtBn: string, districtEn: string, ourPlaces: string[]): string {
  return `You prepare suggestions for "Place & Past", a Bangla website about the history and places of Bangladesh. Visitors pick the best 3 things of their district in six categories. Prepare the suggestions for ${districtBn} district (${districtEn}), Bangladesh. Use Google Search to get them right: each must really belong to THIS district (not a neighbouring one).

Categories (key: what):
- place: places to visit: historical sites, monuments, mosques, temples, rajbaris, museums, and famous natural places (rivers, hills, lakes, beaches, forests).
- food: foods and sweets the district is known for (e.g. Cumilla's rasmalai, Bogura's doi), and very famous traditional shops for them.
- festival: festivals, fairs (mela), boat races and local celebrations held in the district.
- craft: handicrafts and products (e.g. khadi, shital pati, jamdani, pottery, local fruit or produce it is famous for).
- people: historical figures born in or strongly tied to the district who DIED BEFORE ${PEOPLE_DIED_BEFORE}: poets, writers, reformers, scientists, saints, freedom fighters of 1971 who died before ${PEOPLE_DIED_BEFORE}, rulers of the past. NO living people. NO politicians whose fame is party politics after 1971. Give the year of death.
- dialect: words or short phrases of the district's own dialect (আঞ্চলিক ভাষা), with their meaning in standard Bangla. Only clean words, nothing vulgar.

Give 10 to 15 per category, the best known first. For each: "name_bn" (the Bangla name, short, at most 40 characters; for dialect the word itself), "reason_bn" (one short modern Bangla line, at most 15 words: why it is famous; for dialect: its meaning, e.g. "মানে: কী করছ"), "source_url" (a page that confirms it, if you have one, else ""), and for people "died" (year of death).
${ourPlaces.length ? `\nThese places are already on our map in this district (do not repeat them under "place"): ${ourPlaces.join(", ")}.\n` : ""}
Reply with ONLY this JSON, nothing else:
{"place":[{"name_bn":"...","reason_bn":"...","source_url":""}],"food":[...],"festival":[...],"craft":[...],"people":[{"name_bn":"...","reason_bn":"...","source_url":"","died":1941}],"dialect":[...]}`;
}

const Item = z.object({
  name_bn: z.string(),
  reason_bn: z.string().catch(""),
  source_url: z.string().catch(""),
  died: z.number().int().nullable().optional().catch(null),
});

export type CandidateRow = { district: string; category: JelaCategory; name_bn: string; reason_bn: string; source_url: string | null; origin: "ai"; rank: number };

/**
 * The AI's answer as rows to save: at most 15 per category, short names, no duplicates, nothing the
 * moderation rules reject, and people only with a year of death before the cutoff.
 */
export function parseCandidates(district: string, answer: string, skip: string[] = []): CandidateRow[] {
  const raw = extractJson(answer) as Record<string, unknown> | null;
  if (!raw || typeof raw !== "object") throw new Error("Could not read the AI's answer.");
  const skipKeys = new Set(skip.map((s) => s.toLowerCase().replace(/\s+/g, "")));
  const rows: CandidateRow[] = [];
  for (const category of CATEGORY_KEYS) {
    const list = Array.isArray(raw[category]) ? (raw[category] as unknown[]) : [];
    const seen = new Set<string>();
    for (const x of list) {
      const p = Item.safeParse(x);
      if (!p.success) continue;
      const name = cleanText(p.data.name_bn).slice(0, 60);
      const key = name.toLowerCase().replace(/\s+/g, "");
      if (!name || [...name].length > 40 || seen.has(key) || (category === "place" && skipKeys.has(key))) continue;
      if (category === "people" && !(p.data.died && p.data.died < PEOPLE_DIED_BEFORE)) continue;
      if (!ruleCheck(name).ok) continue;
      const url = cleanText(p.data.source_url);
      seen.add(key);
      rows.push({
        district,
        category,
        name_bn: name,
        reason_bn: cleanText(p.data.reason_bn).slice(0, 200),
        source_url: /^https?:\/\/\S+$/.test(url) ? url.slice(0, 500) : null,
        origin: "ai",
        rank: seen.size,
      });
      if (seen.size >= 15) break;
    }
  }
  return rows;
}

/** Districts that already have AI suggestions (the script leaves them alone unless asked). */
export async function districtsWithCandidates(): Promise<Set<string>> {
  const { data, error } = await db().from("jela_candidates").select("district").eq("origin", "ai").limit(10000);
  if (error) throw new Error(`Database: ${error.message}`);
  return new Set((data ?? []).map((r) => r.district as string));
}

/**
 * Saves a district's AI suggestions: new ones added, known ones updated (same id, so lists that
 * picked them keep working), ones the AI no longer gives hidden.
 */
export async function saveCandidates(district: string, rows: CandidateRow[]): Promise<void> {
  if (rows.length) {
    const { error } = await db().from("jela_candidates").upsert(rows.map((r) => ({ ...r, status: "active" })), { onConflict: "district,category,name_bn" });
    if (error) throw new Error(`Database: ${error.message}`);
  }
  const { data, error } = await db().from("jela_candidates").select("id,category,name_bn").eq("district", district).eq("origin", "ai");
  if (error) throw new Error(`Database: ${error.message}`);
  const keep = new Set(rows.map((r) => `${r.category}:${r.name_bn}`));
  const gone = (data ?? []).filter((r) => !keep.has(`${r.category}:${r.name_bn}`)).map((r) => r.id as number);
  if (gone.length) {
    const hide = await db().from("jela_candidates").update({ status: "hidden" }).in("id", gone);
    if (hide.error) throw new Error(`Database: ${hide.error.message}`);
  }
}
