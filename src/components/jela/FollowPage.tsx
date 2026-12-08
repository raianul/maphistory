"use client";

import { FacebookIcon } from "@/components/SocialLinks";
import { track } from "@/lib/analytics";
import { FACEBOOK_URL } from "@/lib/links";

/** Under the visitor's own card: the one next step, following the Facebook page (no email or WhatsApp box). */
export function FollowPage({ district }: { district: string }) {
  return (
    <section aria-label="ফেসবুক পেজ ফলো করুন" className="mt-5 flex flex-col gap-2 text-center">
      <a
        href={FACEBOOK_URL}
        target="_blank"
        rel="noreferrer"
        onClick={() => track("buli_follow_click", { district })}
        className="flex h-14 items-center justify-center gap-2 rounded-full bg-[#1877F2] text-lead font-bold text-white shadow-sm transition-colors hover:bg-[#166fe5]"
      >
        <FacebookIcon className="size-6" /> ফেসবুক পেজ ফলো করুন
      </a>
      <p className="text-meta text-muted">১৬ ডিসেম্বর ম্যাপ খুললেই জানবেন</p>
    </section>
  );
}
