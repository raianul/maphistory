import { CHECK_BN } from "@/lib/events/schema";

/**
 * A published story's check label for visitors (AI transparency): "✦ AI দিয়ে যাচাই" unless a person
 * has verified every source and step by hand. The note says in plain words what that means.
 */
export function CheckLabel({ check, className = "" }: { check: "ai_checked" | "verified" | undefined; className?: string }) {
  // Anything but an explicit "verified" (an older cached copy included) shows as AI-checked.
  const level = check === "verified" ? "verified" : "ai_checked";
  const { label, note } = CHECK_BN[level];
  const chip =
    level === "verified"
      ? "border-success/40 bg-success-soft text-success"
      : "border-dashed border-accent/50 bg-accent-soft text-accent";
  return (
    <p className={`flex flex-wrap items-baseline gap-x-2 gap-y-1 text-micro text-muted ${className}`}>
      <span className={`shrink-0 rounded-full border px-2 py-0.5 font-semibold ${chip}`}>{label}</span>
      <span>{note}</span>
    </p>
  );
}
