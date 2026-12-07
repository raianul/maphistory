/**
 * বুলি (dialect words): checking the AI-prepared meanings and adding a short example to each, for
 * the বুলি card. A suggestion's reason_bn holds both: "মানে: কে · উদাহরণ: কেডা আইছে?".
 */
import { extractJson } from "../research/discover";
import { buliReason, cleanText, FREE_TEXT_MAX } from "./shared";

export { buliReason, buliReasonText } from "./shared";

export type BuliRow = { id: number; name: string; reason: string };
export type BuliCheck = { id: number; name: string; before: string; meaning: string; example: string | null; keep: boolean; changed: boolean };

export function buliPrompt(districtBn: string, districtEn: string, rows: BuliRow[]): string {
  const lines = rows.map((r) => `${r.id}. ${r.name} (${buliReason(r.reason).meaning})`);
  return `These are words and phrases said to be typical of the spoken dialect of ${districtEn} district (${districtBn}), Bangladesh, each with a meaning in standard Bangla. Some meanings may be wrong (for example "ক্যাডা" or "কেডা" means "কে", not "কোথায়"). Search the web where you are unsure.

${lines.join("\n")}

For each one:
- "meaning": the correct meaning in standard Bangla, 1 to 4 words.
- "example": one short, everyday, friendly sentence (at most 6 words) as people in ${districtEn} would say it, using the word. No politics, religion, insults or real people.
- "keep": false only if it is not really used in that region's speech, is vulgar or insulting, or the meaning is too unsure.

Reply with ONLY this JSON:
{"words":[{"id":1,"meaning":"কে","example":"কেডা আইছে?","keep":true}]}`;
}

/** The model's answer, checked: one result per known id, short texts. */
export function parseBuli(rows: BuliRow[], answer: string): BuliCheck[] {
  const words = (extractJson(answer) as { words?: { id?: unknown; meaning?: unknown; example?: unknown; keep?: unknown }[] } | null)?.words;
  if (!Array.isArray(words)) throw new Error("no words in the answer");
  const out: BuliCheck[] = [];
  for (const r of rows) {
    const w = words.find((x) => x?.id === r.id);
    if (!w || typeof w.meaning !== "string" || !cleanText(w.meaning)) continue;
    const meaning = cleanText(w.meaning).slice(0, 30);
    const ex = typeof w.example === "string" ? cleanText(w.example).replace(/^["“”]+|["“”]+$/g, "") : "";
    const example = ex && [...ex].length <= FREE_TEXT_MAX ? ex : null;
    const before = buliReason(r.reason);
    out.push({ id: r.id, name: r.name, before: before.meaning, meaning, example, keep: w.keep !== false, changed: meaning !== before.meaning });
  }
  return out;
}
