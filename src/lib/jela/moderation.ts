/**
 * Automatic checks on what visitors write in "আমার জেলা" (their own picks and nickname), so Raian
 * never has to read lists. First fixed rules (a Bangla, Banglish and English bad-word list, party
 * politics, phone numbers, links, more than one emoji), then an AI check for insults, hate,
 * politics, ads and living people. A list that fails stays private to its maker. Server-side only.
 */
import { GoogleGenAI } from "@google/genai";
import { FALLBACK_MODEL } from "../ai/model";
import { extractJson } from "../research/discover";

export type Verdict = { ok: true } | { ok: false; reason: string; text?: string };

/**
 * Words that make a text fail on their own. Matched inside words for Bangla (it has no reliable
 * word breaks in user text), as whole words for Latin letters (so "Bogura" doesn't match "bog").
 */
const BAD_BN = [
  "চুদ", "চোদ", "মাগি", "মাগী", "খানকি", "খানকী", "বেশ্যা", "হারামি", "হারামী", "হারামজাদ", "শুয়োরের বাচ্চা", "শুয়রের বাচ্চা",
  "কুত্তার বাচ্চা", "বালের", "বাল ছাল", "পোঁদ", "জারজ", "মাদারচোদ", "বোকাচোদ",
];
/** Short ones, only as whole words (so "বালু", "বালিশ", "গুদাম" pass). */
const BAD_BN_WORDS = ["বাল", "ধোন", "গুদ", "চুত", "নটি"];
const BAD_LATIN = [
  "chod", "choda", "chudi", "chudir", "chuda", "magi", "maggi", "khanki", "khanke", "beshya", "harami", "haramzada", "haramjada", "shuorer", "suorer",
  "kuttar", "baler", "bal", "dhon", "gud", "madarchod", "madarchud", "bokachoda", "fuck", "fucking", "shit", "bitch", "bastard", "slut", "whore", "dick", "pussy", "asshole",
];
/** Party politics and today's politicians: not for these lists (the spec's "no party politics, no living people"). */
const POLITICS_BN = ["আওয়ামী", "আওয়ামী", "বিএনপি", "জামায়াত", "জামাত", "জাতীয় পার্টি", "ছাত্রলীগ", "যুবলীগ", "ছাত্রদল", "শিবির", "হাসিনা", "খালেদা", "তারেক", "ইউনূস", "জয় বাংলা", "বাংলাদেশ জিন্দাবাদ", "নৌকা মার্কা", "ধানের শীষ", "এনসিপি", "নির্বাচন", "ভোট দিন"];
const POLITICS_LATIN = ["awami", "bnp", "jamaat", "jamat", "shibir", "chhatra league", "chatro league", "hasina", "khaleda", "tarique", "tareq", "yunus", "ncp"];

const toLatinWords = (s: string) => s.toLowerCase().split(/[^a-z]+/).filter(Boolean);
const hasLatinWord = (s: string, list: string[]) => {
  const words = toLatinWords(s);
  const joined = ` ${words.join(" ")} `;
  return list.some((w) => (w.includes(" ") ? joined.includes(` ${w} `) : words.includes(w)));
};

/** Emoji (pictographs), counted; one is allowed. */
const EMOJI = /\p{Extended_Pictographic}/gu;
/** A phone number: 6+ digits in a row (Latin or Bangla), spaces and dashes allowed between. */
const PHONE = /(?:[0-9০-৯][\s-]?){6,}/;
/** A link or an address. */
const LINK = /(https?:\/\/|www\.|\.com\b|\.net\b|\.org\b|\.bd\b|\.xyz\b|@[a-z0-9_]{3,}|t\.me\/|wa\.me\/)/i;

/** The fixed rules on one text. */
export function ruleCheck(text: string): Verdict {
  const t = text.normalize("NFC");
  const lower = t.toLowerCase();
  const bnWords = t.split(/[\s\p{P}\p{S}]+/u);
  if (BAD_BN.some((w) => t.includes(w)) || BAD_BN_WORDS.some((w) => bnWords.includes(w)) || hasLatinWord(lower, BAD_LATIN)) return { ok: false, reason: "bad-word", text };
  if (POLITICS_BN.some((w) => t.includes(w)) || hasLatinWord(lower, POLITICS_LATIN)) return { ok: false, reason: "politics", text };
  if (PHONE.test(t)) return { ok: false, reason: "phone", text };
  if (LINK.test(t)) return { ok: false, reason: "link", text };
  if ((t.match(EMOJI) ?? []).length > 1) return { ok: false, reason: "emoji", text };
  return { ok: true };
}

/** What the AI is asked about the texts (numbered), for a district's list. */
export function moderationPrompt(districtBn: string, texts: { kind: "nickname" | "pick"; category?: string; text: string }[]): string {
  const lines = texts.map((t, i) => `${i + 1}. [${t.kind === "nickname" ? "nickname" : `pick in "${t.category}"`}] ${t.text}`);
  return `You moderate a public Bangla website ("Place & Past") where visitors make a list of the best things of their district (${districtBn}, Bangladesh): places to visit, food and sweets, festivals, crafts, local words. These texts were typed by an anonymous visitor (Bangla, Banglish or English):

${lines.join("\n")}

A text FAILS if it is or contains: an insult, swearing or vulgar words (also disguised or in Banglish); hate against a religion, ethnic group, gender or district; party politics, a political slogan, or a politician; any living person who is not the visitor (a nickname is just the visitor's own name and is fine); a phone number, link, social media handle or advertisement for a business or shop; sexual content; or text that is not a real thing of the district (spam, gibberish, jokes meant to mock). A normal first name or nickname is fine. A shop or sweet maker famous for a district's food (e.g. a famous sweet shop) is fine as a food pick. Local dialect words are fine unless vulgar.

Reply with ONLY this JSON, nothing else:
{"results":[{"id":1,"ok":true,"reason":""}]}
with "reason" a few English words when ok is false.`;
}

/** Asks Gemini's light model (no web search: quick and cheap) and returns its text. */
async function askPlain(prompt: string): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY is not set");
  const ai = new GoogleGenAI({ apiKey });
  const r = await ai.models.generateContent({ model: FALLBACK_MODEL, contents: prompt, config: { responseMimeType: "application/json", abortSignal: AbortSignal.timeout(12_000) } });
  return r.text ?? "";
}

/**
 * Checks a list's own texts: the rules first, then (only when there is something left to check)
 * the AI. When the AI can't be reached the list stays private ("unchecked"): safe by default.
 */
export async function moderate(
  districtBn: string,
  texts: { kind: "nickname" | "pick"; category?: string; text: string }[],
  ask: (prompt: string) => Promise<string> = askPlain,
): Promise<Verdict> {
  for (const t of texts) {
    const v = ruleCheck(t.text);
    if (!v.ok) return v;
  }
  if (!texts.length) return { ok: true };
  let answer: unknown;
  try {
    answer = extractJson(await ask(moderationPrompt(districtBn, texts)));
  } catch (e) {
    console.error("jela moderation:", (e as Error).message);
    return { ok: false, reason: "unchecked" };
  }
  const results = (answer as { results?: { id?: unknown; ok?: unknown; reason?: unknown }[] } | null)?.results;
  if (!Array.isArray(results)) return { ok: false, reason: "unchecked" };
  for (let i = 0; i < texts.length; i++) {
    const r = results.find((x) => x?.id === i + 1);
    if (!r || r.ok !== true) return { ok: false, reason: `ai: ${typeof r?.reason === "string" ? r.reason.slice(0, 80) : "no answer"}`, text: texts[i].text };
  }
  return { ok: true };
}
