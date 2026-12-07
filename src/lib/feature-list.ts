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
} as const satisfies Record<string, { label: string; description: string }>;

export type FeatureKey = keyof typeof FEATURES;
export type FeatureFlags = Record<FeatureKey, boolean>;

export const FEATURE_KEYS = Object.keys(FEATURES) as FeatureKey[];

/** Every feature is on until the admin turns it off. */
export const ALL_ON: FeatureFlags = Object.fromEntries(FEATURE_KEYS.map((k) => [k, true])) as FeatureFlags;

export const isFeatureKey = (k: unknown): k is FeatureKey => typeof k === "string" && k in FEATURES;
