"use client";

import { useEffect, useState } from "react";
import { FEATURE_KEYS, FEATURES, type FeatureFlags, type FeatureKey } from "@/lib/feature-list";
import { ago } from "@/lib/format";
import { adminFetch } from "@/lib/supabase-browser";
import { AdminApp } from "./AdminApp";
import { MapAreas } from "./MapAreas";

type Data = { flags: FeatureFlags; rows: Record<string, { updated_at: string; updated_by: string | null }>; ready: boolean };

/** /admin/settings behind the usual login: a switch for each feature visitors see. */
export function SettingsAdmin() {
  return <AdminApp>{() => <Settings />}</AdminApp>;
}

function Settings() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<FeatureKey | null>(null);

  useEffect(() => {
    adminFetch("/api/admin/features").then(async (r) => {
      const d = await r.json().catch(() => ({}));
      if (r.ok) setData(d as Data);
      else setError(d.error ?? `HTTP ${r.status}`);
    });
  }, []);

  async function flip(key: FeatureKey, enabled: boolean) {
    setBusy(key);
    setError(null);
    const r = await adminFetch("/api/admin/features", { method: "PUT", body: JSON.stringify({ key, enabled }) });
    const d = await r.json().catch(() => ({}));
    setBusy(null);
    if (r.ok) setData(d as Data);
    else setError(d.error ?? `HTTP ${r.status}`);
  }

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-6 md:px-10 md:py-7">
      <header>
        <h1 className="text-display font-bold tracking-tight">Settings</h1>
        <p className="mt-1 text-meta text-muted">Turn features on or off for visitors. A change shows on the site within a few seconds.</p>
      </header>

      {error && <p className="rounded-2xl bg-red-50 px-4 py-3 text-meta text-red-800">{error}</p>}
      {data && !data.ready && (
        <p className="rounded-2xl bg-accent-soft px-4 py-3 text-meta text-ink">
          The switches can&apos;t be saved yet: run <code className="rounded bg-card px-1">supabase/migrations/20261129000000_site_features.sql</code> in Supabase (SQL Editor). Until
          then every feature stays on.
        </p>
      )}

      <section aria-label="Features" className="overflow-hidden rounded-2xl border border-line bg-card">
        {FEATURE_KEYS.map((key, i) => {
          const f = FEATURES[key];
          const on = data?.flags[key] ?? true;
          const row = data?.rows[key];
          return (
            <div key={key} className={`flex items-start gap-4 px-5 py-4 ${i ? "border-t border-line" : ""}`}>
              <div className="min-w-0 flex-1">
                <h2 className="font-semibold">{f.label}</h2>
                <p className="mt-1 text-meta text-ink-2">{f.description}</p>
                {row && (
                  <p className="mt-1.5 text-micro text-muted">
                    Turned {on ? "on" : "off"} {ago(row.updated_at).toLowerCase()}
                    {row.updated_by ? ` by ${row.updated_by}` : ""}
                  </p>
                )}
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={on}
                aria-label={f.label}
                disabled={!data || !data.ready || busy === key}
                onClick={() => flip(key, !on)}
                className={`relative mt-0.5 h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-50 ${on ? "bg-accent" : "bg-line-strong"}`}
              >
                <span className={`absolute top-0.5 size-6 rounded-full bg-white shadow transition-all ${on ? "start-[calc(100%-1.625rem)]" : "start-0.5"}`} />
              </button>
            </div>
          );
        })}
      </section>

      <MapAreas />

      <a href="/admin/jela" className="flex items-center justify-between rounded-2xl border border-line bg-card px-5 py-4 transition-colors hover:border-accent">
        <span>
          <span className="block font-semibold">আমার জেলা lists</span>
          <span className="mt-1 block text-meta text-ink-2">The “জেলার সেরা” threshold, hiding lists, and marking Place &amp; Past team lists.</span>
        </span>
        <span aria-hidden>→</span>
      </a>
    </main>
  );
}
