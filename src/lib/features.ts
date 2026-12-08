/**
 * Which features are on (Admin → Settings), read through Next's server cache and dropped at once
 * when the admin flips a switch. A missing table (migration not run) or an unreachable database
 * means the defaults: everything on except a feature marked defaultOn: false (feature-list.ts).
 * Server-side only.
 */
import { revalidateTag, unstable_cache } from "next/cache";
import { db } from "./db";
import { DEFAULT_FLAGS, isFeatureKey, type FeatureFlags, type FeatureKey } from "./feature-list";

export const FEATURES_CACHE_TAG = "site-features";
const TABLE = "site_features";
const missing = (code?: string) => code === "42P01" || code === "PGRST205";

async function load(): Promise<FeatureFlags> {
  const flags = { ...DEFAULT_FLAGS };
  const { data, error } = await db().from(TABLE).select("key, enabled");
  if (error) {
    if (!missing(error.code)) console.error("features:", error.message);
    return flags;
  }
  for (const r of data ?? []) if (isFeatureKey(r.key)) flags[r.key] = !!r.enabled;
  return flags;
}

const cached = unstable_cache(load, ["site-features-v1"], { tags: [FEATURES_CACHE_TAG], revalidate: 300 });

/** Every feature's switch. Never throws. */
export async function getFeatures(): Promise<FeatureFlags> {
  try {
    return await cached();
  } catch (e) {
    console.error("features:", (e as Error).message);
    return { ...DEFAULT_FLAGS };
  }
}

export const featureOn = async (key: FeatureKey) => (await getFeatures())[key];

/** Flips a switch and drops the cache, so the next request sees it. */
export async function setFeature(key: FeatureKey, enabled: boolean, by?: string): Promise<void> {
  const { error } = await db().from(TABLE).upsert({ key, enabled, updated_at: new Date().toISOString(), updated_by: by ?? null });
  if (error) {
    if (missing(error.code)) throw new Error("The site_features table doesn't exist yet: run supabase/migrations/20261129000000_site_features.sql in Supabase.");
    throw new Error(`Database: ${error.message}`);
  }
  revalidateTag(FEATURES_CACHE_TAG, { expire: 0 });
}

/** The switches with who changed them last, for the admin. Reads the database, not the cache. */
export async function listFeatureRows(): Promise<{ flags: FeatureFlags; rows: Record<string, { updated_at: string; updated_by: string | null }>; ready: boolean }> {
  const flags = { ...DEFAULT_FLAGS };
  const rows: Record<string, { updated_at: string; updated_by: string | null }> = {};
  const { data, error } = await db().from(TABLE).select("key, enabled, updated_at, updated_by");
  if (error) {
    if (missing(error.code)) return { flags, rows, ready: false };
    throw new Error(`Database: ${error.message}`);
  }
  for (const r of data ?? []) {
    if (!isFeatureKey(r.key)) continue;
    flags[r.key] = !!r.enabled;
    rows[r.key] = { updated_at: r.updated_at, updated_by: r.updated_by };
  }
  return { flags, rows, ready: true };
}
