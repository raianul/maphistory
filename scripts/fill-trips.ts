/**
 * Prepares every district's "ঘুরে দেখুন" plan now, instead of on its first visitor's request:
 *   pnpm fill-trips              districts not judged yet (or whose places changed)
 *   pnpm fill-trips gazipur …    only these districts
 * Districts already judged for the same places are left alone (no AI call), so it can be run again
 * any time, e.g. after adding many places, or to carry on after Gemini's quota ran out.
 * Run supabase/migrations/20261204000000_district_trips.sql in Supabase first.
 */
import { DISTRICTS } from "../src/lib/bd-areas";
import { askGemini } from "../src/lib/research/discover";
import { tripData } from "../src/lib/trip-ai";

if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.GEMINI_API_KEY) {
  console.error("Needs NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and GEMINI_API_KEY: in .env.local (vercel env pull .env.local), or before the command.");
  process.exit(1);
}

/** A pause between AI calls, to stay under the per-minute limit. */
const GAP_MS = 4000;
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const only = process.argv.slice(2).filter((a) => !a.startsWith("-"));
  const list = only.length ? DISTRICTS.filter((d) => only.includes(d.slug)) : DISTRICTS;
  if (only.length && list.length !== only.length) console.warn(`Unknown district(s): ${only.filter((s) => !list.some((d) => d.slug === s)).join(", ")}`);
  const n = { judged: 0, kept: 0, few: 0, failed: 0 };
  for (const d of list) {
    let asked = false;
    try {
      const data = await tripData(d.slug, {
        ask: (prompt) => {
          asked = true;
          return askGemini(prompt, { timeoutMs: 60_000 });
        },
      });
      const label = `${d.name_en.padEnd(16)} ${String(data.places.length).padStart(3)} place(s)`;
      if (data.places.length < 2) {
        n.few++;
        console.log(`  –  ${label}: too few for a plan`);
      } else if (asked) {
        n.judged++;
        const must = data.places.filter((p) => p.tier === "must").map((p) => p.label);
        console.log(`  ✓  ${label}: must see ${must.join(", ")}`);
        await pause(GAP_MS);
      } else {
        n.kept++;
        console.log(`  =  ${label}: already judged`);
      }
    } catch (e) {
      n.failed++;
      const msg = (e as Error).message ?? String(e);
      console.log(`  ✗  ${d.name_en}: ${msg.slice(0, 160)}`);
      // Out of quota: every next call fails too. What was done is saved; run again later.
      if (/RESOURCE_EXHAUSTED|429|quota|ফ্রি সীমা/i.test(msg)) {
        console.log("Gemini's quota is used up. Run `pnpm fill-trips` again later: it carries on where it stopped.");
        break;
      }
    }
  }
  console.log(`\n${n.judged} judged now, ${n.kept} already judged, ${n.few} with fewer than 2 places, ${n.failed} failed.`);
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e.message ?? e);
    process.exit(1);
  });
