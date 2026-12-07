/**
 * Prepares "আমার জেলা"'s AI suggestions (10–15 per category) for every district, once:
 *   pnpm fill-jela                 districts that have none yet
 *   pnpm fill-jela cumilla bogura  only these districts (asked again even if they have some)
 *   pnpm fill-jela --all           every district, again
 * One Gemini call (with Google Search) per district, a pause between calls; stops cleanly when the
 * quota runs out, so it can be run again to carry on. Run supabase/migrations/20261210000000_amar_jela.sql first.
 */
import { DISTRICTS } from "../src/lib/bd-areas";
import { candidatesPrompt, districtsWithCandidates, parseCandidates, saveCandidates } from "../src/lib/jela/candidates";
import { districtPlaces } from "../src/lib/jela/db";
import { askGemini } from "../src/lib/research/discover";

if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.GEMINI_API_KEY) {
  console.error("Needs NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and GEMINI_API_KEY: in .env.local (vercel env pull .env.local), or before the command.");
  process.exit(1);
}

const GAP_MS = 4000;
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const args = process.argv.slice(2);
  const every = args.includes("--all");
  const only = args.filter((a) => !a.startsWith("-"));
  const done = only.length || every ? new Set<string>() : await districtsWithCandidates();
  const list = (only.length ? DISTRICTS.filter((d) => only.includes(d.slug)) : DISTRICTS).filter((d) => !done.has(d.slug));
  if (only.length && list.length !== only.length) console.warn(`Unknown district(s): ${only.filter((s) => !DISTRICTS.some((d) => d.slug === s)).join(", ")}`);
  console.log(`${list.length} district(s) to prepare${done.size ? ` (${done.size} already have suggestions)` : ""}.`);
  const n = { ok: 0, failed: 0 };
  for (const d of list) {
    try {
      const ours = (await districtPlaces(d.slug, 200)).map((p) => p.name);
      const answer = await askGemini(candidatesPrompt(d.name_bn, d.name_en, ours), { timeoutMs: 120_000 });
      const rows = parseCandidates(d.slug, answer, ours);
      if (rows.length < 12) throw new Error(`only ${rows.length} usable suggestions`);
      await saveCandidates(d.slug, rows);
      const per = Object.entries(rows.reduce<Record<string, number>>((m, r) => ((m[r.category] = (m[r.category] ?? 0) + 1), m), {}))
        .map(([k, v]) => `${k} ${v}`)
        .join(", ");
      console.log(`  ✓  ${d.name_en.padEnd(16)} ${String(rows.length).padStart(3)}: ${per}`);
      n.ok++;
    } catch (e) {
      n.failed++;
      const msg = (e as Error).message ?? String(e);
      console.log(`  ✗  ${d.name_en}: ${msg.slice(0, 160)}`);
      if (/RESOURCE_EXHAUSTED|429|quota/i.test(msg)) {
        console.log("Gemini's quota is used up. Run `pnpm fill-jela` again later: it carries on where it stopped.");
        break;
      }
    }
    await pause(GAP_MS);
  }
  console.log(`\n${n.ok} prepared, ${n.failed} failed.`);
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e.message ?? e);
    process.exit(1);
  });
