/**
 * The site's features that the admin can turn off (Admin → Settings). Client-safe: just the list.
 * Whether each is on is in features.ts (server) and useFeature (browser).
 */
export const FEATURES = {
  map: {
    label: "The map page (/map)",
    description:
      "The full history map at /map. Off: /map goes to the home page and the menu's map link is hidden. Place pages, districts, events and videos still open by direct link.",
  },
  birthday: {
    label: "Birthday history",
    description:
      "“আপনার জন্মদিনে কী ঘটেছিল”: the /birthday page, its pop-up on a first visit to the map, and the link in the menu. Each day not searched yet asks Gemini (with Google Search) once. Off: all of it is hidden and no new searches run.",
  },
  trip: {
    label: "District trip plans",
    description:
      "“ঘুরে দেখুন” in a district's panel: its places as a visit plan (must see, nice to see, extra time) with the route on the map. Gemini (with Google Search) judges each district's places once, and again when they change. Off: the button is hidden and no new judgements run.",
  },
  jela: {
    label: "আমার জেলা (district top-3 lists)",
    description:
      "/jela: visitors make their own top-3 list for their district from our places and the AI-prepared suggestions, and share it as a card. Own words and nicknames are checked by Gemini on save (no web search). Off: the pages and the saving are closed.",
  },
  map1971: {
    label: "মুক্তিযুদ্ধের মানচিত্র (/1971)",
    description:
      "/1971: the Liberation War map (published 1971 events and the 1971 places), with filters for battles, massacres, Bir Sreshtho and liberation days. Separate from the full map's switch. Off until switched on (planned: 16 December, 8 am Dhaka). Off: /1971 goes to the home page and is left out of the sitemap.",
    defaultOn: false,
  },
} as const satisfies Record<string, { label: string; description: string; defaultOn?: boolean }>;

export type FeatureKey = keyof typeof FEATURES;
export type FeatureFlags = Record<FeatureKey, boolean>;

export const FEATURE_KEYS = Object.keys(FEATURES) as FeatureKey[];

/**
 * Each feature's switch before the admin has touched it: on, except a feature marked
 * `defaultOn: false` (a launch that waits for its day), which stays off until switched on.
 */
export const DEFAULT_FLAGS: FeatureFlags = Object.fromEntries(
  FEATURE_KEYS.map((k) => [k, (FEATURES[k] as { defaultOn?: boolean }).defaultOn !== false]),
) as FeatureFlags;

export const isFeatureKey = (k: unknown): k is FeatureKey => typeof k === "string" && k in FEATURES;
