/**
 * Hand-written search titles and descriptions (table seo_overrides), for pages that Google shows
 * but people don't click: each answers what people search (who built it, where, when). Keyed by
 * page path. Server-side only. Before the migration, every page keeps its usual title.
 */
import { cache } from "react";
import { db } from "./db";

export type SeoOverride = { title: string; description: string };

const missingTable = (code?: string) => code === "42P01" || code === "PGRST205";

/** The override for a page path ('/place/<slug>', '/division/<slug>'), if there is one. */
export const seoOverride = cache(async (path: string): Promise<SeoOverride | undefined> => {
  const { data, error } = await db().from("seo_overrides").select("title,description").eq("path", path).maybeSingle();
  if (error) {
    if (!missingTable(error.code)) console.error("seo_overrides:", error.message);
    return undefined;
  }
  return data ?? undefined;
});
