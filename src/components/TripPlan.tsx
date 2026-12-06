"use client";

import { getDistrict } from "@/lib/bd-areas";
import { BUDGETS, bnMeters, bnMinutes, directionsUrl, legHow, legText, TIER_BN, type Budget, type TripPlace, type TripPlanT } from "@/lib/trip-plan";
import { SidePanel } from "./SidePanel";

/*
 * "ঘুরে দেখুন": a district's visit plan in the side panel (phones: the sheet). The time the visitor
 * has, where they start, the stops in order with the way between them, short detours under each
 * stop, and what is left for more time. The same plan is drawn on the map (PlaceMap).
 */

const bn = (n: number) => n.toLocaleString("bn-BD", { useGrouping: false });

export type TripState = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; places: TripPlace[] };

export function TripPanel({
  district,
  state,
  plan,
  budget,
  onBudget,
  start,
  onStart,
  locating,
  startNote,
  onPick,
  onRetry,
  onBack,
  onClose,
}: {
  district: string;
  state: TripState;
  plan: TripPlanT | null;
  budget: Budget;
  onBudget: (b: Budget) => void;
  /** The visitor's own position, when they start from it. */
  start: { lat: number; lng: number } | null;
  /** "আমার অবস্থান থেকে" (true) or back to starting at the first place (false). */
  onStart: (fromMe: boolean) => void;
  locating: boolean;
  /** Why the start isn't the visitor's position (too far away, no permission). */
  startNote: string | null;
  onPick: (p: TripPlace) => void;
  onRetry: () => void;
  /** Back to the district's own panel. */
  onBack: () => void;
  onClose: () => void;
}) {
  const d = getDistrict(district);
  const name = d?.name_bn ?? district;
  const maps = plan ? directionsUrl(plan.stops.map((s) => s.place), start ?? undefined) : null;
  return (
    <SidePanel title={`${name} ঘুরে দেখা`} onClose={onClose}>
      <div className="pb-10">
        <header>
          <button type="button" onClick={onBack} className="text-meta font-semibold text-accent hover:underline">
            ← {name} জেলা
          </button>
          <h1 className="mt-1 text-display font-bold tracking-tight">{name} ঘুরে দেখা</h1>
          <p className="mt-1 text-meta text-ink-2">হাতে যতটুকু সময়, তাতে কোন জায়গাগুলো আর কোন পথে।</p>
        </header>

        <div className="mt-4">
          <p className="mb-1.5 text-micro font-semibold text-muted">আপনার হাতে কত সময়?</p>
          <div role="radiogroup" aria-label="হাতে কত সময়" className="flex gap-0.5 rounded-full bg-hover p-0.5">
            {BUDGETS.map((b) => (
              <button
                key={b.id}
                type="button"
                role="radio"
                aria-checked={budget === b.id}
                onClick={() => onBudget(b.id)}
                className={`h-10 flex-1 rounded-full px-1 text-meta transition-colors ${budget === b.id ? "bg-card font-semibold shadow-sm" : "text-ink-2 hover:text-ink"}`}
              >
                {b.bn}
              </button>
            ))}
          </div>
          <p className="mt-2 text-meta text-muted">
            শুরু: <span className="font-semibold text-ink">{start ? "আপনার অবস্থান" : "প্রথম জায়গা"}</span> ·{" "}
            <button type="button" onClick={() => onStart(!start)} disabled={locating} className="font-semibold text-accent hover:underline disabled:opacity-60">
              {locating ? "অবস্থান খোঁজা হচ্ছে…" : start ? "প্রথম জায়গা থেকে" : "আমার অবস্থান থেকে"}
            </button>
            {plan && plan.stops.length > 0 && <> · মোট ~{bnMinutes(plan.total_min)}, যাতায়াতসহ</>}
          </p>
          {startNote && <p className="mt-1 text-micro text-warning">{startNote}</p>}
        </div>

        {state.status === "loading" ? (
          <div className="mt-6" aria-live="polite">
            <p className="text-meta text-muted">AI জায়গাগুলো বাছাই করছে… প্রথমবার আধা মিনিটের মতো লাগতে পারে।</p>
            <div className="mt-3 flex flex-col gap-2" aria-hidden>
              {[0, 1, 2].map((i) => (
                <span key={i} className="skeleton h-16 rounded-2xl" />
              ))}
            </div>
          </div>
        ) : state.status === "error" ? (
          <div role="alert" className="mt-6 rounded-2xl bg-warning-soft px-4 py-3 text-meta text-warning">
            <p>{state.message}</p>
            <button type="button" onClick={onRetry} className="mt-2 font-semibold underline">
              আবার চেষ্টা করুন
            </button>
          </div>
        ) : !plan || plan.stops.length === 0 ? (
          <p className="mt-6 rounded-2xl bg-hover px-4 py-3 text-meta text-muted">এই জেলার কোনো জায়গা এখনো মানচিত্রে যোগ হয়নি।</p>
        ) : (
          <>
            <ol className="mt-5 flex flex-col">
              {plan.stops.map((s, i) => (
                <li key={s.place.slug}>
                  {plan.days > 1 && (i === 0 || plan.stops[i - 1].day !== s.day) && <p className={`text-micro font-bold text-accent ${i ? "mt-4" : ""} mb-2`}>দিন {bn(s.day)}</p>}
                  {/* The way here (not across a night: day 2 starts fresh). */}
                  {s.legIn && (i === 0 || plan.stops[i - 1].day === s.day) && (
                    <div className="flex items-center gap-3 py-1.5">
                      <span className="flex w-8 justify-center" aria-hidden>
                        <span className="h-6 w-0.5 rounded bg-accent/60" />
                      </span>
                      <span className="text-meta text-muted">{legText(s.legIn)}</span>
                    </div>
                  )}
                  <div className="flex gap-3">
                    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent text-meta font-bold text-on-accent">{bn(i + 1)}</span>
                    <div className="min-w-0 flex-1">
                      <button type="button" onClick={() => onPick(s.place)} className="block w-full text-start">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className="font-bold leading-snug hover:text-accent">{s.place.label}</span>
                          <span className={`shrink-0 text-micro font-semibold ${s.place.tier === "must" ? "text-accent" : "text-muted"}`}>{TIER_BN[s.place.tier]}</span>
                        </span>
                        <span className="block text-meta text-muted">
                          থাকুন ~{bnMinutes(s.place.visit_min)}
                          {s.place.why_bn && ` · ${s.place.why_bn}`}
                        </span>
                      </button>
                      {s.detours.length > 0 && (
                        <div className="mt-2 rounded-2xl border border-dashed border-accent/40 bg-card px-3 py-2">
                          <p className="text-micro font-semibold text-accent-hover">আরও একটু সময় থাকলে, কাছেই:</p>
                          <ul className="mt-1 flex flex-col gap-0.5">
                            {s.detours.map((t) => (
                              <li key={t.place.slug}>
                                <button type="button" onClick={() => onPick(t.place)} className="flex w-full items-baseline justify-between gap-2 rounded-lg py-1 text-start text-meta hover:text-accent">
                                  <span>
                                    {t.place.label}
                                    <span className="text-muted"> · {legHow(t.leg)}</span>
                                  </span>
                                  <span className="shrink-0 font-semibold text-ink-2">+{bnMinutes(t.extra_min)}</span>
                                </button>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ol>

            {plan.dropped.length > 0 && (
              <p className="mt-4 rounded-2xl bg-warning-soft px-3 py-2 text-meta text-warning">
                এত কম সময়ে হলো না: {plan.dropped.map((p) => p.label).join(", ")}। বেশি সময় বেছে নিলে এগুলোও থাকবে।
              </p>
            )}

            {plan.more.length > 0 && (
              <section className="mt-6 border-t border-line pt-4">
                <h2 className="mb-1 text-body font-bold">আরও সময় থাকলে</h2>
                <ul className="flex flex-col">
                  {plan.more.map((m) => (
                    <li key={m.place.slug}>
                      <button type="button" onClick={() => onPick(m.place)} className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl px-2 text-start transition-colors hover:bg-hover">
                        <span className="min-w-0">
                          <span className="block truncate">{m.place.label}</span>
                          {m.place.why_bn && <span className="block truncate text-micro text-muted">{m.place.why_bn}</span>}
                        </span>
                        <span className="shrink-0 text-micro text-muted">{m.near ? `${m.near.label} থেকে ${bnMeters(m.meters)}` : ""}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <div className="mt-6 flex flex-wrap items-center gap-2">
              {maps && (
                <a href={maps} target="_blank" rel="noreferrer" className="flex h-11 items-center rounded-full bg-accent px-5 text-meta font-semibold text-on-accent transition-colors hover:bg-accent-hover">
                  Google Maps-এ পুরো পথ ↗
                </a>
              )}
              <ShareButton />
            </div>
            <p className="mt-4 text-micro text-muted">
              <span className="rounded-full border border-accent/40 bg-accent-soft px-1.5 font-semibold text-accent">✦ AI</span> কোনটা অবশ্যই দেখবেন তা AI-এর পরামর্শ; পথ আর সময় মানচিত্র থেকে মোটামুটি হিসাব।
            </p>
          </>
        )}
      </div>
    </SidePanel>
  );
}

function ShareButton() {
  async function share() {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ url });
      else await navigator.clipboard.writeText(url);
    } catch {
      // cancelled
    }
  }
  return (
    <button type="button" onClick={share} className="flex h-11 items-center rounded-full border border-line-strong bg-card px-4 text-meta font-semibold text-ink transition-colors hover:bg-hover">
      শেয়ার
    </button>
  );
}

/** In the district's panel: the way into its visit plan. */
export function TripEntry({ name, href, onOpen }: { name: string; /** The plan's own page, for search engines and new tabs. */ href: string; onOpen: () => void }) {
  return (
    <a
      href={href}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        onOpen();
      }}
      className="mt-6 flex w-full items-center gap-3 rounded-2xl bg-accent-soft px-4 py-3 text-start transition-colors hover:bg-accent-soft-hover"
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent text-on-accent" aria-hidden>
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="6" cy="18" r="2" />
          <circle cx="18" cy="6" r="2" />
          <path d="M8 18h6a3 3 0 0 0 0-6h-4a3 3 0 0 1 0-6h6" />
        </svg>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-bold text-accent-hover">{name} ঘুরে দেখুন</span>
        <span className="block text-meta text-ink-2">কোনটা অবশ্যই দেখবেন, কোন পথে, হাতে যতটুকু সময়</span>
      </span>
      <span className="text-accent" aria-hidden>
        →
      </span>
    </a>
  );
}
