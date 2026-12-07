/**
 * Checks the AI-prepared বুলি (dialect words) of every district that has them: corrects wrong
 * meanings, adds a short example for the বুলি card, and marks words to hide. One Gemini call (with
 * Google Search) per district.
 *   pnpm check-buli                    report only (writes buli-check.json), changes nothing
 *   pnpm check-buli bagerhat sylhet    only these districts
 *   pnpm check-buli --apply            also writes the meanings and examples, and hides dropped words
 *   pnpm check-buli --apply-report     writes the last report (buli-check.json) as it is: no Gemini calls
 */
import { readFileSync } from "node:fs";
import { writeFileSync } from "node:fs";
import { DISTRICTS } from "../src/lib/bd-areas";
import { db } from "../src/lib/db";
import { buliPrompt, buliReasonText, parseBuli, type BuliCheck, type BuliRow } from "../src/lib/jela/buli";
import { askGemini } from "../src/lib/research/discover";

if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.GEMINI_API_KEY) {
  console.error("Needs NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and GEMINI_API_KEY in .env.local.");
  process.exit(1);
}
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function write(checks: BuliCheck[]) {
  for (const c of checks) {
    const { error: e } = await db().from("jela_candidates").update({ reason_bn: buliReasonText(c.meaning, c.example), ...(c.keep ? {} : { status: "hidden" }) }).eq("id", c.id);
    if (e) throw new Error(e.message);
  }
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes("--apply-report")) {
    const report = JSON.parse(readFileSync("buli-check.json", "utf8")) as Record<string, BuliCheck[]>;
    for (const [slug, checks] of Object.entries(report)) {
      await write(checks);
      console.log(`  ✓  ${slug}: ${checks.length} words written, ${checks.filter((c) => !c.keep).length} hidden`);
    }
    return;
  }
  const apply = args.includes("--apply");
  const only = args.filter((a) => !a.startsWith("-"));
  const { data, error } = await db().from("jela_candidates").select("id,district,name_bn,reason_bn").eq("category", "dialect").eq("status", "active").order("rank");
  if (error) throw new Error(error.message);
  const by = new Map<string, BuliRow[]>();
  for (const r of data ?? []) {
    if (only.length && !only.includes(r.district)) continue;
    by.set(r.district, [...(by.get(r.district) ?? []), { id: r.id, name: r.name_bn, reason: r.reason_bn ?? "" }]);
  }
  console.log(`${by.size} district(s), ${[...by.values()].flat().length} words${apply ? "" : " (report only)"}.`);
  // Carries on an earlier report (a run stopped by the quota keeps what it checked).
  let report: Record<string, BuliCheck[]> = {};
  try {
    report = JSON.parse(readFileSync("buli-check.json", "utf8"));
  } catch {
    // none yet
  }
  for (const [slug, rows] of by) {
    const d = DISTRICTS.find((x) => x.slug === slug)!;
    if (report[slug] && !only.includes(slug)) continue; // checked in an earlier run
    try {
      const checks = parseBuli(rows, await askGemini(buliPrompt(d.name_bn, d.name_en, rows), { timeoutMs: 120_000 }));
      report[slug] = checks;
      const fixed = checks.filter((c) => c.changed);
      const dropped = checks.filter((c) => !c.keep);
      console.log(`  ✓  ${d.name_en.padEnd(16)} ${checks.length}/${rows.length} checked, ${fixed.length} meaning(s) fixed, ${dropped.length} to hide`);
      for (const c of fixed) console.log(`       ${c.name}: ${c.before} → ${c.meaning}`);
      for (const c of dropped) console.log(`       hide ${c.name} (${c.meaning})`);
      if (apply) await write(checks);
    } catch (e) {
      const msg = (e as Error).message ?? String(e);
      console.log(`  ✗  ${d.name_en}: ${msg.slice(0, 160)}`);
      if (/RESOURCE_EXHAUSTED|429|quota/i.test(msg)) break;
    }
    await pause(4000);
  }
  writeFileSync("buli-check.json", JSON.stringify(report, null, 1));
  console.log(`\nReport: buli-check.json${apply ? "" : ". Nothing was changed; run with --apply to write it."}`);
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e.message ?? e);
    process.exit(1);
  });
