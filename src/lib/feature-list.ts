/**
 * The site's features that the admin can turn off (Admin → Settings). Client-safe: just the list.
 * Whether each is on is in features.ts (server) and useFeature (browser).
 */
export const FEATURES = {
  birthday: {
    label: "Birthday history",
    description:
      "“আপনার জন্মদিনে কী ঘটেছিল”: the /birthday page, its pop-up on a first visit to the map, and the link in the menu. Each day not searched yet asks Gemini (with Google Search) once. Off: all of it is hidden and no new searches run.",
  },
} as const satisfies Record<string, { label: string; description: string }>;

export type FeatureKey = keyof typeof FEATURES;
export type FeatureFlags = Record<FeatureKey, boolean>;

export const FEATURE_KEYS = Object.keys(FEATURES) as FeatureKey[];

/** Every feature is on until the admin turns it off. */
export const ALL_ON: FeatureFlags = Object.fromEntries(FEATURE_KEYS.map((k) => [k, true])) as FeatureFlags;

export const isFeatureKey = (k: unknown): k is FeatureKey => typeof k === "string" && k in FEATURES;
