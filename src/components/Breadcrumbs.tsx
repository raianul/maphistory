import Link from "next/link";
import { SITE } from "@/lib/places";
import { jsonLdText } from "@/lib/seo";

export type Crumb = { name: string; href: string };

/** Where a page sits: বাংলাদেশ › খুলনা বিভাগ › বাগেরহাট জেলা. Links, and the same for search engines (BreadcrumbList). */
export function Breadcrumbs({ trail, className = "" }: { trail: Crumb[]; className?: string }) {
  const data = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: trail.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: `${SITE.url}${c.href}` })),
  };
  return (
    <nav aria-label="অবস্থান" className={className}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(data) }} />
      <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-meta text-muted">
        {trail.map((c, i) => (
          <li key={c.href} className="flex items-center gap-1.5">
            {i > 0 && <span aria-hidden>›</span>}
            {i === trail.length - 1 ? (
              <span aria-current="page" className="text-ink-2">
                {c.name}
              </span>
            ) : (
              <Link href={c.href} className="hover:text-accent hover:underline">
                {c.name}
              </Link>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
