"use client";

import { useEffect, useMemo, useState } from "react";
import { ago } from "@/lib/format";
import type { HomeAdminData } from "@/lib/home-data";
import { HOME_LIMITS, HOME_MODES, HOME_SECTIONS, type HomeMode, type HomeSettings } from "@/lib/home-page";
import { adminFetch } from "@/lib/supabase-browser";
import { AdminApp } from "./AdminApp";
import { DayHeroesAdmin } from "./DayHeroesAdmin";

/** /admin/homepage behind the usual login: what the home page (/) shows, and in what order. */
export function HomePageAdmin() {
  return <AdminApp>{() => <HomePage />}</AdminApp>;
}

const card = "overflow-hidden rounded-2xl border border-line bg-card";
const iconBtn = "grid size-9 place-items-center rounded-lg text-ink-2 transition-colors hover:bg-hover hover:text-ink disabled:opacity-30";

/** Moves item `from` to `to` (a copy). */
function move<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length || from === to) return list;
  const next = [...list];
  const [x] = next.splice(from, 1);
  next.splice(to, 0, x);
  return next;
}

function HomePage() {
  const [data, setData] = useState<HomeAdminData | null>(null);
  const [draft, setDraft] = useState<HomeSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyPlace, setBusyPlace] = useState<string | null>(null);
  const [q, setQ] = useState("");

  useEffect(() => {
    adminFetch("/api/admin/homepage").then(async (r) => {
      const d = await r.json().catch(() => ({}));
      if (!r.ok) return setError(d.error ?? `HTTP ${r.status}`);
      setData(d as HomeAdminData);
      setDraft((d as HomeAdminData).settings);
    });
  }, []);

  const dirty = !!data && !!draft && JSON.stringify(data.settings) !== JSON.stringify(draft);

  async function put(body: unknown) {
    setError(null);
    const r = await adminFetch("/api/admin/homepage", { method: "PUT", body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      setError(d.error ?? `HTTP ${r.status}`);
      return null;
    }
    setData(d as HomeAdminData);
    return d as HomeAdminData;
  }

  async function save() {
    if (!draft) return;
    setSaving(true);
    const d = await put({ settings: draft });
    setSaving(false);
    if (d) setDraft(d.settings);
  }

  async function feature(id: string, on: boolean) {
    setBusyPlace(id);
    await put({ featured: { id, on } });
    setBusyPlace(null);
  }

  const places = useMemo(() => {
    if (!data) return [];
    const t = q.trim().toLowerCase();
    const list = t ? data.places.filter((p) => p.label.toLowerCase().includes(t) || p.slug.includes(t)) : data.places;
    // Featured first, then the most opened.
    return [...list].sort((a, b) => Number(b.featured) - Number(a.featured) || b.views - a.views).slice(0, 40);
  }, [data, q]);

  if (!data || !draft) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-6 md:px-10 md:py-7">
        <h1 className="text-display font-bold tracking-tight">হোম পেজ</h1>
        {error ? <p className="mt-4 rounded-2xl bg-red-50 px-4 py-3 text-meta text-red-800">{error}</p> : <p className="mt-4 text-muted">Loading…</p>}
      </main>
    );
  }

  const featuredCount = data.places.filter((p) => p.featured).length;
  const titleOf = new Map(data.collections.map((c) => [c.slug, c.title_bn]));
  const nameOf = new Map(data.districts.map((d) => [d.slug, d.name]));

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-8 px-4 py-6 pb-28 md:px-10 md:py-7">
      <header>
        <h1 className="text-display font-bold tracking-tight">হোম পেজ</h1>
        <p className="mt-1 text-meta text-muted">
          What the home page (/) shows and in what order. Saved changes show on the site at once.{" "}
          <a href="/" target="_blank" rel="noreferrer" className="font-semibold text-accent">
            Open the home page ↗
          </a>
        </p>
        {data.updated_at && (
          <p className="mt-1 text-micro text-muted">
            Last saved {ago(data.updated_at).toLowerCase()}
            {data.updated_by ? ` by ${data.updated_by}` : ""}
          </p>
        )}
      </header>

      {error && <p className="rounded-2xl bg-red-50 px-4 py-3 text-meta text-red-800">{error}</p>}
      {!data.ready && (
        <p className="rounded-2xl bg-accent-soft px-4 py-3 text-meta text-ink">
          Nothing can be saved yet: run <code className="rounded bg-card px-1">supabase/migrations/20261207000000_home_page.sql</code> in Supabase (SQL Editor). Until then the home page uses
          the defaults shown here.
        </p>
      )}

      {/* Which home page: the বুলি launch page, or the map home page (the backup). */}
      <section aria-labelledby="h-mode">
        <h2 id="h-mode" className="text-lead font-bold">
          Which home page
        </h2>
        <p className="mt-0.5 text-meta text-muted">
          বুলি: the district map and the বুলি card (the sections below don&apos;t apply to it). মানচিত্র: the map home page with the sections below. Save to switch.
        </p>
        <div role="radiogroup" aria-labelledby="h-mode" className="mt-3 flex flex-wrap gap-2">
          {(Object.keys(HOME_MODES) as HomeMode[]).map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={draft.mode === m}
              onClick={() => setDraft({ ...draft, mode: m })}
              className={`flex h-11 items-center rounded-full border px-4 text-meta ${draft.mode === m ? "border-accent bg-accent font-semibold text-on-accent" : "border-line-strong bg-card text-ink-2"}`}
            >
              {HOME_MODES[m]}
            </button>
          ))}
        </div>
      </section>

      {/* The hero: the default, or a special day's on its date. */}
      <DayHeroesAdmin days={draft.days} onChange={(days) => setDraft({ ...draft, days })} places={data.places} />

      {/* Sections: on/off and order. */}
      <section aria-labelledby="h-sections">
        <h2 id="h-sections" className="text-lead font-bold">
          Sections
        </h2>
        <p className="mt-0.5 text-meta text-muted">The hero and the footer always show. Drag a row, or use the arrows, to reorder.</p>
        <OrderList
          className="mt-3"
          items={draft.sections.map((s) => s.id)}
          label={(id) => HOME_SECTIONS[id as keyof typeof HOME_SECTIONS]}
          onMove={(from, to) => setDraft({ ...draft, sections: move(draft.sections, from, to) })}
          extra={(id, i) => {
            const on = draft.sections[i].on;
            return (
              <Switch
                on={on}
                label={`Show ${HOME_SECTIONS[id as keyof typeof HOME_SECTIONS]}`}
                onChange={(v) => setDraft({ ...draft, sections: draft.sections.map((s, j) => (j === i ? { ...s, on: v } : s)) })}
              />
            );
          }}
        />
      </section>

      {/* Collections. */}
      <Picker
        title="বাছাই করা সংগ্রহ"
        help={`Up to ${HOME_LIMITS.collections}. The map's অন্বেষণ panel shows the first two.`}
        defaultText="Default: every published collection, in the Collections page's order."
        all={data.collections.map((c) => ({ slug: c.slug, label: `${c.title_bn} · ${c.count}` }))}
        chosen={draft.collections}
        max={HOME_LIMITS.collections}
        labelOf={(s) => titleOf.get(s) ?? s}
        onChange={(v) => setDraft({ ...draft, collections: v })}
      />

      {/* Districts. */}
      <Picker
        title="ঘুরে দেখুন: districts"
        help={`Up to ${HOME_LIMITS.districts}; the first one's plan is shown. Only districts with a visit plan can be picked.`}
        defaultText={`Default: the most opened districts with a plan (${data.defaults.districts.map((d) => nameOf.get(d) ?? d).join(", ") || "none yet"}).`}
        all={data.districts.map((d) => ({ slug: d.slug, label: d.name }))}
        chosen={draft.districts}
        max={HOME_LIMITS.districts}
        labelOf={(s) => nameOf.get(s) ?? s}
        onChange={(v) => setDraft({ ...draft, districts: v })}
      />

      {/* Featured places. */}
      <section aria-labelledby="h-places">
        <h2 id="h-places" className="text-lead font-bold">
          Featured places (হোম পেজে দেখান)
        </h2>
        <p className="mt-0.5 text-meta text-muted">
          The pins on the home page&apos;s drawn map and on the map at country zoom (up to {HOME_LIMITS.heroPins}). {featuredCount ? `${featuredCount} featured.` : "None featured: the most opened places, spread over the country, are shown."}{" "}
          Each switch saves at once.
        </p>
        {!data.featuredReady && <p className="mt-2 rounded-2xl bg-accent-soft px-4 py-3 text-meta text-ink">Featuring needs the home_page migration (above).</p>}
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Find a place…"
          aria-label="Find a place"
          className="mt-3 h-11 w-full rounded-xl border border-line bg-card px-3 text-body outline-none focus:ring-2 focus:ring-accent-ring"
        />
        <ul className={`${card} mt-3`}>
          {places.map((p, i) => (
            <li key={p.id} className={`flex items-center gap-3 px-4 py-2.5 ${i ? "border-t border-line" : ""}`}>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{p.label}</span>
                <span className="text-micro text-muted">
                  {p.views.toLocaleString()} opens
                  {!featuredCount && data.defaults.pins.includes(p.slug) ? " · shown by default" : ""}
                </span>
              </span>
              <Switch on={p.featured} label={`Feature ${p.label}`} disabled={!data.featuredReady || busyPlace === p.id} onChange={(v) => feature(p.id, v)} />
            </li>
          ))}
          {!places.length && <li className="px-4 py-3 text-meta text-muted">No places match.</li>}
        </ul>
      </section>

      {/* Save bar. */}
      <div className="fixed inset-x-0 bottom-[var(--admin-tabbar)] z-20 border-t border-line bg-card/95 backdrop-blur md:start-60">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-3 md:px-10">
          <p className="me-auto text-meta text-muted">{dirty ? "Unsaved changes" : "All changes saved"}</p>
          <button type="button" disabled={!dirty || saving} onClick={() => setDraft(data.settings)} className="h-10 rounded-full px-4 text-meta font-semibold text-ink-2 hover:bg-hover disabled:opacity-40">
            Undo
          </button>
          <button type="button" disabled={!dirty || saving || !data.ready} onClick={save} className="h-10 rounded-full bg-accent px-5 text-meta font-semibold text-on-accent hover:bg-accent-hover disabled:opacity-40">
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      </div>
    </main>
  );
}

function Switch({ on, label, onChange, disabled }: { on: boolean; label: string; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={`relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-50 ${on ? "bg-accent" : "bg-line-strong"}`}
    >
      <span className={`absolute top-0.5 size-6 rounded-full bg-white shadow transition-all ${on ? "start-[calc(100%-1.625rem)]" : "start-0.5"}`} />
    </button>
  );
}

/** Rows in order: drag one onto another, or use ↑ ↓. */
function OrderList({
  items,
  label,
  onMove,
  extra,
  className = "",
}: {
  items: string[];
  label: (id: string) => string;
  onMove: (from: number, to: number) => void;
  extra?: (id: string, i: number) => React.ReactNode;
  className?: string;
}) {
  const [dragging, setDragging] = useState<number | null>(null);
  return (
    <ol className={`${card} ${className}`}>
      {items.map((id, i) => (
        <li
          key={id}
          draggable
          onDragStart={() => setDragging(i)}
          onDragOver={(e) => e.preventDefault()}
          onDrop={() => {
            if (dragging !== null) onMove(dragging, i);
            setDragging(null);
          }}
          onDragEnd={() => setDragging(null)}
          className={`flex items-center gap-2 px-3 py-2 ${i ? "border-t border-line" : ""} ${dragging === i ? "opacity-50" : ""}`}
        >
          <span className="cursor-grab px-1 text-muted" aria-hidden>
            ⋮⋮
          </span>
          <span className="w-6 text-meta text-muted">{i + 1}</span>
          <span className="min-w-0 flex-1 truncate font-semibold">{label(id)}</span>
          <button type="button" className={iconBtn} disabled={i === 0} onClick={() => onMove(i, i - 1)} aria-label={`Move ${label(id)} up`}>
            ↑
          </button>
          <button type="button" className={iconBtn} disabled={i === items.length - 1} onClick={() => onMove(i, i + 1)} aria-label={`Move ${label(id)} down`}>
            ↓
          </button>
          {extra?.(id, i)}
        </li>
      ))}
    </ol>
  );
}

/** Default, or a hand-picked list in order (ticked from all that can be picked). */
function Picker({
  title,
  help,
  defaultText,
  all,
  chosen,
  max,
  labelOf,
  onChange,
}: {
  title: string;
  help: string;
  defaultText: string;
  all: { slug: string; label: string }[];
  chosen: string[] | null;
  max: number;
  labelOf: (slug: string) => string;
  onChange: (v: string[] | null) => void;
}) {
  const custom = chosen !== null;
  return (
    <section>
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <h2 className="text-lead font-bold">{title}</h2>
          <p className="mt-0.5 text-meta text-muted">{help}</p>
        </div>
        <label className="flex shrink-0 items-center gap-2 text-meta font-semibold">
          Choose by hand
          <Switch on={custom} label={`Choose ${title} by hand`} onChange={(v) => onChange(v ? all.slice(0, max).map((x) => x.slug) : null)} />
        </label>
      </div>
      {!custom ? (
        <p className="mt-3 rounded-2xl bg-hover px-4 py-3 text-meta text-ink-2">{defaultText}</p>
      ) : (
        <>
          {chosen.length > 0 ? (
            <OrderList className="mt-3" items={chosen} label={labelOf} onMove={(from, to) => onChange(move(chosen, from, to))} />
          ) : (
            <p className="mt-3 rounded-2xl bg-hover px-4 py-3 text-meta text-ink-2">None ticked: this section shows nothing.</p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            {all.map((x) => {
              const on = chosen.includes(x.slug);
              const full = !on && chosen.length >= max;
              return (
                <button
                  key={x.slug}
                  type="button"
                  aria-pressed={on}
                  disabled={full}
                  onClick={() => onChange(on ? chosen.filter((s) => s !== x.slug) : [...chosen, x.slug])}
                  className={`h-9 rounded-full border px-3 text-meta transition-colors disabled:opacity-40 ${on ? "border-accent bg-accent text-on-accent" : "border-line bg-card text-ink hover:bg-hover"}`}
                >
                  {on ? "✓ " : ""}
                  {x.label}
                </button>
              );
            })}
            {!all.length && <p className="text-meta text-muted">Nothing to pick yet.</p>}
          </div>
        </>
      )}
    </section>
  );
}
