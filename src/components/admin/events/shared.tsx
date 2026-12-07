import { CHECK_EN, STATUS_EN, type CheckLevel, type EventStatus, type HistoricalEvent } from "@/lib/events/schema";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** An event's date for the admin (English), at the precision it is known: "16 November 1971", "March 1971", "500 BC". */
export function dateBn(e: Pick<HistoricalEvent, "date_precision" | "event_year" | "event_month" | "event_day" | "date_label">): string {
  if (e.date_precision === "approximate") return e.date_label ?? "Approximate";
  const y = e.event_year !== null && e.event_year !== undefined ? (e.event_year < 0 ? `${-e.event_year} BC` : String(e.event_year)) : "";
  if (e.date_precision === "year") return y;
  const m = e.event_month ? MONTHS[e.event_month - 1] : "";
  if (e.date_precision === "month") return `${m} ${y}`.trim();
  return `${e.event_day ?? ""} ${m} ${y}`.trim();
}

const STATUS_STYLE: Record<EventStatus, string> = {
  draft: "bg-pressed/60 text-ink-2",
  research: "bg-accent-soft text-accent",
  review: "bg-warning-soft text-warning",
  published: "bg-success-soft text-success",
  archived: "bg-hover text-muted",
};

const CHECK_STYLE: Record<CheckLevel, string> = {
  unchecked: "bg-warning-soft text-warning",
  ai_checked: "border border-dashed border-accent/50 text-accent",
  verified: "bg-success-soft text-success",
};
const CHECK_TITLE: Record<CheckLevel, string> = {
  unchecked: "Nobody has checked this yet",
  ai_checked: "Published as AI-checked: the AI matched it against the sources, but no person has verified it",
  verified: "A person opened the source and checked it",
};

/** How checked a source, step or story is (see storyCheck): only a person's own tick makes it "Verified". */
export function CheckBadge({ level }: { level: CheckLevel }) {
  return (
    <span title={CHECK_TITLE[level]} className={`shrink-0 rounded-full px-2 py-0.5 text-micro ${CHECK_STYLE[level]}`}>
      {CHECK_EN[level]}
    </span>
  );
}

export function StatusBadge({ status }: { status: EventStatus }) {
  return <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-micro font-semibold ${STATUS_STYLE[status]}`}>{STATUS_EN[status]}</span>;
}
