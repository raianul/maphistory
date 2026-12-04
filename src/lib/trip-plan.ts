/**
 * "ঘুরে দেখুন": a district's places turned into a visit plan. Client-safe and pure.
 *
 * The AI judges each place once (must see / nice to see / extra time, how long to stay, why go;
 * see trip-ai.ts). Everything about where things are is worked out here from the pins' own
 * coordinates, never guessed: the order of the stops (shortest path), the legs between them (on
 * foot when close, else by road), which leftover places sit right next to a stop (a short detour
 * "if you have 20 minutes more"), and how a two-day plan splits. Times are rough on purpose.
 */
import { haversine } from "./format";

export type Tier = "must" | "nice" | "extra";

/** One place of the district with the AI's judgement. */
export type TripPlace = {
  slug: string;
  /** What the story is saved under (opening it finds the saved story). */
  name: string;
  /** The story's own Bangla name, shown. */
  label: string;
  lat: number;
  lng: number;
  kind?: string;
  tier: Tier;
  /** 1 = the most important in the district. */
  rank: number;
  /** About how long a visit takes, in minutes. */
  visit_min: number;
  why_bn: string;
  thumb?: string;
};

export type TripData = { district: string; places: TripPlace[]; generated_at: string };

export type Budget = "short" | "half" | "day" | "two";

/** "How much time do you have?": minutes in all, and over how many days. */
export const BUDGETS: { id: Budget; bn: string; min: number; days: number }[] = [
  { id: "short", bn: "২–৩ ঘণ্টা", min: 150, days: 1 },
  { id: "half", bn: "অর্ধেক দিন", min: 240, days: 1 },
  { id: "day", bn: "পুরো দিন", min: 480, days: 1 },
  { id: "two", bn: "২ দিন", min: 960, days: 2 },
];
export const isBudget = (v: unknown): v is Budget => BUDGETS.some((b) => b.id === v);
const budgetOf = (id: Budget) => BUDGETS.find((b) => b.id === id)!;

export const TIER_BN: Record<Tier, string> = { must: "অবশ্যই দেখুন", nice: "দেখার মতো", extra: "সময় থাকলে" };

type Point = { lat: number; lng: number };

/** Getting from one place to the next. */
export type Leg = { meters: number; minutes: number; walk: boolean };

/** Roads are longer than a straight line. */
const ROAD = 1.3;
/** Closer than this (by road), people walk. */
const WALK_MAX_M = 900;
/** A leftover place this close to a stop is offered as a detour from it. */
const DETOUR_MAX_M = 2000;
/** At most this many detours under one stop. */
const DETOURS_PER_STOP = 3;
/** A day of sightseeing, for splitting a two-day plan. */
const DAY_MIN = 480;

const round5 = (m: number) => Math.max(5, Math.ceil(m / 5) * 5);

/** A rough leg: walking (4.5 km/h) when close, else by road (about 25 km/h in town, 35 beyond), plus a few minutes to find a ride. */
export function legBetween(a: Point, b: Point): Leg {
  const meters = haversine(a, b) * ROAD;
  if (meters <= WALK_MAX_M) return { meters, minutes: round5(meters / 75), walk: true };
  const ride = meters <= 10_000 ? meters / 417 : 10_000 / 417 + (meters - 10_000) / 583;
  return { meters, minutes: round5(5 + ride), walk: false };
}

/** Total travel along an open path (from `start`, when given, to the first place). */
function pathMinutes(route: Point[], start?: Point): number {
  let t = start && route.length ? legBetween(start, route[0]).minutes : 0;
  for (let i = 1; i < route.length; i++) t += legBetween(route[i - 1], route[i]).minutes;
  return t;
}

/**
 * The shortest open path through the places (a handful, so this is cheap): nearest neighbour from
 * every possible first place (or from `start`), the best of those, then 2-opt until no swap helps.
 */
export function orderStops<T extends Point>(places: T[], start?: Point): T[] {
  if (places.length <= 1) return [...places];
  const dist = (a: Point, b: Point) => haversine(a, b);
  const len = (r: T[]) => (start ? dist(start, r[0]) : 0) + r.slice(1).reduce((s, p, i) => s + dist(r[i], p), 0);
  const greedy = (first: T) => {
    const route = [first];
    const left = places.filter((p) => p !== first);
    while (left.length) {
      const last = route[route.length - 1];
      let k = 0;
      for (let i = 1; i < left.length; i++) if (dist(last, left[i]) < dist(last, left[k])) k = i;
      route.push(left.splice(k, 1)[0]);
    }
    return route;
  };
  const firsts = start ? [places.reduce((a, b) => (dist(start, b) < dist(start, a) ? b : a))] : places;
  let best = firsts.map(greedy).reduce((a, b) => (len(b) < len(a) ? b : a));
  // 2-opt on an open path: reverse any stretch that makes it shorter (the first place stays first when there is a start).
  for (let improved = true; improved; ) {
    improved = false;
    for (let i = start ? 1 : 0; i < best.length - 1; i++) {
      for (let j = i + 1; j < best.length; j++) {
        const next = [...best.slice(0, i), ...best.slice(i, j + 1).reverse(), ...best.slice(j + 1)];
        if (len(next) < len(best) - 1) {
          best = next;
          improved = true;
        }
      }
    }
  }
  return best;
}

export type Detour = { place: TripPlace; leg: Leg; /** Its visit plus there and back. */ extra_min: number };
export type Stop = { place: TripPlace; day: number; /** From the previous stop (or the start); null for the very first with no start. */ legIn: Leg | null; detours: Detour[] };
export type TripPlanT = {
  stops: Stop[];
  /** Places left for another time, each with the stop it is nearest to. */
  more: { place: TripPlace; near: TripPlace | null; meters: number }[];
  /** Must-see places that didn't fit the time chosen. */
  dropped: TripPlace[];
  total_min: number;
  days: number;
};

const byImportance = (a: TripPlace, b: TripPlace) => tierOrder(a.tier) - tierOrder(b.tier) || a.rank - b.rank;
function tierOrder(t: Tier) {
  return t === "must" ? 0 : t === "nice" ? 1 : 2;
}

/**
 * The plan for the time chosen: the must-see places in the shortest order (the least important
 * left out while they don't fit), then the other places added where they cost least, while time
 * allows. What is left: a detour under the stop it is next to, or "আরও সময় থাকলে".
 */
export function buildPlan(all: TripPlace[], budgetId: Budget, start?: Point): TripPlanT {
  const budget = budgetOf(budgetId);
  const places = [...all].sort(byImportance);
  const cost = (route: TripPlace[]) => route.reduce((s, p) => s + p.visit_min, 0) + pathMinutes(route, start);

  // The must-see places, the least important dropped while they don't fit (one always stays).
  let core = places.filter((p) => p.tier === "must");
  if (!core.length && places.length) core = [places[0]];
  const dropped: TripPlace[] = [];
  let route = orderStops(core, start);
  while (route.length > 1 && cost(route) > budget.min) {
    const least = [...route].sort(byImportance).pop()!;
    dropped.push(least);
    route = orderStops(route.filter((p) => p !== least), start);
  }

  // Then the others, most important first, each where it adds the least, while time allows.
  for (const p of places) {
    if (route.includes(p) || dropped.includes(p)) continue;
    let bestRoute: TripPlace[] | null = null;
    let bestCost = Infinity;
    for (let i = 0; i <= route.length; i++) {
      const tryRoute = [...route.slice(0, i), p, ...route.slice(i)];
      const c = cost(tryRoute);
      if (c < bestCost) {
        bestCost = c;
        bestRoute = tryRoute;
      }
    }
    if (bestRoute && bestCost <= budget.min) route = bestRoute;
  }

  // Days: a new day starts when the day's time is used up (only for plans of more than one day).
  const stops: Stop[] = [];
  let day = 1;
  let used = 0;
  route.forEach((p, i) => {
    const prev = i ? route[i - 1] : start;
    const legIn = prev ? legBetween(prev, p) : null;
    const add = (legIn?.minutes ?? 0) + p.visit_min;
    if (budget.days > 1 && i > 0 && used + add > DAY_MIN && day < budget.days) {
      day++;
      used = 0;
    }
    used += add;
    stops.push({ place: p, day, legIn, detours: [] });
  });

  // What is left: next to a stop → a detour from it; otherwise for another time.
  const more: TripPlanT["more"] = [];
  for (const p of places) {
    if (route.includes(p)) continue;
    const near = stops.map((s) => ({ s, leg: legBetween(s.place, p) })).sort((a, b) => a.leg.meters - b.leg.meters)[0];
    if (near && near.leg.meters <= DETOUR_MAX_M && near.s.detours.length < DETOURS_PER_STOP) {
      near.s.detours.push({ place: p, leg: near.leg, extra_min: p.visit_min + 2 * near.leg.minutes });
    } else {
      more.push({ place: p, near: near?.s.place ?? null, meters: near?.leg.meters ?? 0 });
    }
  }
  for (const s of stops) s.detours.sort((a, b) => byImportance(a.place, b.place));
  return { stops, more, dropped, total_min: cost(route), days: day };
}

const bnNum = (n: number) => n.toLocaleString("bn-BD", { useGrouping: false, maximumFractionDigits: 1 });

/** "৪০ মিনিট", "১ ঘণ্টা", "২.৫ ঘণ্টা". */
export function bnMinutes(m: number): string {
  if (m < 60) return `${bnNum(round5(m))} মিনিট`;
  return `${bnNum(Math.round(m / 30) / 2)} ঘণ্টা`;
}

/** "হেঁটে ~৫ মিনিট · ৪০০ মি", "গাড়ি বা অটোতে ~১০ মিনিট · ৩ কিমি". */
export function legText(l: Leg): string {
  return `${legHow(l)} · ${bnMeters(l.meters)}`;
}

/** "হেঁটে ~৫ মিনিট". */
export const legHow = (l: Leg) => `${l.walk ? "হেঁটে" : "গাড়ি বা অটোতে"} ~${bnMinutes(l.minutes)}`;

/** "৪০০ মি", "৩.২ কিমি". */
export const bnMeters = (m: number) => (m < 1000 ? `${bnNum(Math.max(50, Math.round(m / 50) * 50))} মি` : `${bnNum(Math.round(m / 100) / 10)} কিমি`);

/** The whole route in Google Maps (it allows a handful of stops in between). */
export function directionsUrl(stops: Point[], start?: Point): string | null {
  const pts = start ? [start, ...stops] : stops;
  if (pts.length < 2) return pts.length ? `https://www.google.com/maps/search/?api=1&query=${pts[0].lat},${pts[0].lng}` : null;
  const ll = (p: Point) => `${p.lat.toFixed(6)},${p.lng.toFixed(6)}`;
  const mid = pts.slice(1, -1).slice(0, 8);
  const q = new URLSearchParams({ api: "1", origin: ll(pts[0]), destination: ll(pts[pts.length - 1]), travelmode: "driving" });
  if (mid.length) q.set("waypoints", mid.map(ll).join("|"));
  return `https://www.google.com/maps/dir/?${q}`;
}
