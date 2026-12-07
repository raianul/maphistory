"use client";

import { useEffect, useState } from "react";
import { DISTRICTS, DIVISIONS, districtsOf } from "@/lib/bd-areas";
import { adminFetch } from "@/lib/supabase-browser";

/**
 * Admin → Settings: which districts of the history map are open, one at a time or a whole
 * division. Saved now; the map itself starts using it in the next step (closed areas will show
 * "শীঘ্রই খুলছে · পেজ ফলো করুন"). বুলি is not affected: its cards are open in all 64 districts.
 */
export function MapAreas() {
  const [open, setOpen] = useState<string[] | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    adminFetch("/api/admin/map-areas").then(async (r) => {
      const d = await r.json().catch(() => ({}));
      if (r.ok) setOpen(d.districts ?? null);
      else setError(d.error ?? `HTTP ${r.status}`);
    });
  }, []);

  async function save(districts: string[] | "all") {
    setBusy(true);
    setError(null);
    const r = await adminFetch("/api/admin/map-areas", { method: "PUT", body: JSON.stringify({ districts }) });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (r.ok) setOpen(d.districts ?? null);
    else setError(d.error ?? `HTTP ${r.status}`);
  }

  function toggle(slugs: string[], on: boolean) {
    const now = new Set(open ?? DISTRICTS.map((d) => d.slug));
    for (const s of slugs) if (on) now.add(s); else now.delete(s);
    save(now.size === DISTRICTS.length ? "all" : [...now]);
  }

  const isOpen = (slug: string) => open === null || !!open?.includes(slug);
  const count = open === null ? DISTRICTS.length : (open?.length ?? 0);
  const off = open === undefined || busy;
  const pill = "h-9 rounded-full border px-3 text-meta disabled:opacity-60";
  return (
    <section className="rounded-2xl border border-line bg-card px-5 py-4">
      <h2 className="font-semibold">History map: open areas</h2>
      <p className="mt-1 text-meta text-ink-2">
        {open === undefined ? "…" : `${count} of ${DISTRICTS.length} districts open.`} For the history map only (বুলি is open in all 64). Closed areas will show “শীঘ্রই খুলছে · পেজ ফলো করুন”
        on the map.
      </p>
      {error && <p className="mt-2 rounded-xl bg-red-50 px-3 py-2 text-meta text-red-800">{error}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={off || open === null} onClick={() => save("all")} className={`${pill} border-line-strong bg-card font-semibold text-ink`}>
          Open all 64
        </button>
        <button type="button" disabled={off} onClick={() => save(["dhaka"])} className={`${pill} border-line-strong bg-card font-semibold text-ink`}>
          Dhaka district only
        </button>
      </div>
      <div className="mt-4 flex flex-col gap-4">
        {DIVISIONS.map((dv) => {
          const ds = districtsOf(dv.slug);
          const opened = ds.filter((d) => isOpen(d.slug)).length;
          return (
            <div key={dv.slug}>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-meta font-semibold">
                  {dv.name_en} division <span className="font-normal text-muted">· {opened}/{ds.length} open</span>
                </h3>
                <button type="button" disabled={off} onClick={() => toggle(ds.map((d) => d.slug), opened < ds.length)} className="text-meta font-semibold text-accent hover:underline disabled:opacity-60">
                  {opened < ds.length ? "Open whole division" : "Close whole division"}
                </button>
              </div>
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {ds.map((d) => {
                  const on = isOpen(d.slug);
                  return (
                    <li key={d.slug}>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={on}
                        disabled={off}
                        onClick={() => toggle([d.slug], !on)}
                        className={`${pill} ${on ? "border-accent bg-accent font-semibold text-on-accent" : "border-line-strong bg-card text-ink-2"}`}
                      >
                        {d.name_en}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}
