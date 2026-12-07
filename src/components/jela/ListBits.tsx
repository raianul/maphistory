import Link from "next/link";
import { bn, categoryOf, CATEGORY_KEYS, listPath, possessive, type JelaItems, type JelaList } from "@/lib/jela/shared";

/** "রাকিবের কুমিল্লা", "Place & Past টিমের কুমিল্লা", or "একজন পাঠকের কুমিল্লা". */
export function listTitle(list: Pick<JelaList, "nickname" | "team">, districtBn: string): string {
  if (list.team && !list.nickname) return `Place & Past টিমের ${districtBn}`;
  return list.nickname ? `${possessive(list.nickname)} ${districtBn}` : `একজন পাঠকের ${districtBn}`;
}

/** The first pick of each filled category: "শালবন বিহার · রসমালাই · খাদি". */
export const firstPicks = (items: JelaItems) =>
  CATEGORY_KEYS.map((k) => items[k]?.[0]?.name)
    .filter(Boolean)
    .join(" · ");

export function TeamBadge() {
  return <span className="rounded-full border border-accent/40 bg-accent-soft px-2 py-0.5 text-micro font-semibold text-accent">Place &amp; Past টিমের তালিকা</span>;
}

/** A list in a district's feed. */
export function ListRow({ list, districtBn }: { list: JelaList; districtBn: string }) {
  const title = listTitle(list, districtBn);
  return (
    <li>
      <Link href={listPath(list.district, list.id)} className="flex items-center gap-3 rounded-2xl border border-line bg-card p-3 transition-colors hover:border-accent">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-accent-soft font-bold text-accent" aria-hidden>
          {(list.nickname ?? "প").slice(0, 1)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 font-semibold">
            {title}
            {list.team && <TeamBadge />}
          </span>
          <span className="block truncate text-meta text-ink-2">{firstPicks(list.items)}</span>
        </span>
      </Link>
    </li>
  );
}

/** A list's categories, each with its 1 · 2 · 3. */
export function ListBody({ items }: { items: JelaItems }) {
  return (
    <ol className="grid gap-2">
      {CATEGORY_KEYS.filter((k) => items[k]?.length).map((k) => (
        <li key={k} className="rounded-2xl bg-card p-4">
          <h3 className="text-meta font-semibold text-muted">
            <span aria-hidden>{categoryOf(k)!.icon} </span>
            {categoryOf(k)!.label}
          </h3>
          <ol className="mt-1.5 grid gap-1">
            {items[k]!.map((p, i) => (
              <li key={p.name} className="flex items-baseline gap-2">
                <span className="w-5 shrink-0 font-bold text-[#b27a10]">{bn(i + 1)}</span>
                {p.place ? (
                  <Link href={`/place/${p.place}`} className="font-semibold text-ink underline decoration-line-strong underline-offset-4 hover:text-accent">
                    {p.name}
                  </Link>
                ) : (
                  <span className="font-semibold">{p.name}</span>
                )}
              </li>
            ))}
          </ol>
        </li>
      ))}
    </ol>
  );
}
