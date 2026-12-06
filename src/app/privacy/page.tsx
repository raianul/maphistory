import type { Metadata } from "next";
import Link from "next/link";
import { SITE } from "@/lib/places";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: `How ${SITE.name} handles your data: no visitor accounts, Google Analytics for visit statistics, hashed IP addresses for rate limits.`,
};

const h2 = "mt-8 text-lead font-bold";
const p = "mt-2 text-body text-ink-2";
const li = "mt-2 grid list-disc gap-2 ps-5 text-body text-ink-2";

/** What Place & Past collects (very little) and why. Written to match what the code actually does. */
export default function PrivacyPage() {
  return (
    <article className="mx-auto max-w-2xl px-4 py-8 pb-16 md:py-12">
      <Link href="/map" className="text-meta font-semibold text-accent hover:text-accent-hover">
        ← মানচিত্রে ফিরুন
      </Link>
      <h1 className="mt-4 text-display font-bold tracking-tight">Privacy Policy</h1>
      <p className="mt-1 text-meta text-muted">{SITE.name} · {SITE.domain}</p>

      <p className={p}>
        {SITE.name} দেখতে কোনো অ্যাকাউন্ট লাগে না। আমরা বিজ্ঞাপন দেখাই না এবং কারও তথ্য বিক্রি করি না। সাইটটি কতজন দেখছেন ও কোন পাতা বেশি পড়া হচ্ছে, তা বুঝতে Google Analytics ব্যবহার করি (নিচে বিস্তারিত)।
      </p>

      <h2 className={h2}>যা সংরক্ষিত হয়</h2>
      <ul className={li}>
        <li>
          <span className="font-semibold">IP ঠিকানা (হ্যাশ করে):</span> কোনো শেয়ার করা লিংক বা জন্মদিনের খোঁজে AI নতুন লেখা তৈরি করতে পারে। অপব্যবহার ঠেকাতে প্রতি ঘণ্টায় ও দিনে কয়টি লেখা তৈরি হবে, তার একটি সীমা আছে।
          সেজন্য আপনার IP ঠিকানা একটি গোপন চাবি দিয়ে একমুখী হ্যাশ করে রাখা হয়, সঙ্গে কোন জায়গার গল্প ও কখন। আসল IP ঠিকানা কখনো সংরক্ষিত হয় না, আর হ্যাশ থেকে আপনাকে চেনা যায় না।
        </li>
        <li>
          <span className="font-semibold">&ldquo;ভুল জানান&rdquo;:</span> আপনি যে বার্তা লেখেন, শুধু সেটুকু, সংশ্লিষ্ট গল্পের সঙ্গে। নাম বা ইমেইল চাওয়া হয় না; বার্তায় ব্যক্তিগত তথ্য না লেখাই ভালো।
        </li>
        <li>
          <span className="font-semibold">জন্মদিনে কী ঘটেছিল:</span> আপনি যে দিন ও মাস বেছে নেন, শুধু সেটুকু সেই দিনের ঘটনা খুঁজতে পাঠানো হয়; জন্মসাল চাওয়া হয় না, আর আপনার সঙ্গে জুড়ে কিছু রাখা হয় না। প্রথমবার দেখানোর পর এই প্রশ্ন আর দেখাবে কি না, তা মনে রাখতে আপনার ব্রাউজারে একটি ছোট চিহ্ন রাখা হয় (আমাদের কাছে পাঠানো হয় না)।
        </li>
        <li>
          <span className="font-semibold">পছন্দ / অপছন্দ:</span> কোনো জায়গায় 👍 বা 👎 ক্লিক করলে আপনার ব্রাউজারে একটি এলোমেলো, বেনামি আইডি (কুকি) রাখা হয়, যাতে একজন একটি জায়গায় একবারই ভোট দিতে
          পারেন। আমাদের কাছে সেই আইডি হ্যাশ করে রাখা হয়, সঙ্গে কোন জায়গায় কী ভোট দিয়েছেন। এতে আপনার নাম, ইমেইল বা IP ঠিকানা থাকে না। পছন্দের সংখ্যা সবাই দেখে; অপছন্দের সংখ্যা শুধু
          সাইট পরিচালক।
        </li>
        <li>
          <span className="font-semibold">গল্প ও ঘটনা:</span> AI-এর লেখা গল্প সবার জন্য সংরক্ষিত থাকে, যাতে পরের জন আবার অপেক্ষা না করে। এতে কোনো দর্শকের তথ্য থাকে না।
        </li>
      </ul>

      <h2 className={h2}>যা শুধু আপনার ডিভাইসে থাকে</h2>
      <ul className={li}>
        <li>সাম্প্রতিক খোঁজা জায়গার তালিকা ও &ldquo;টিপ দেখেছি&rdquo; চিহ্ন, আপনার ব্রাউজারের localStorage-এ। আমাদের সার্ভারে যায় না; ব্রাউজারের ডেটা মুছলে মুছে যায়।</li>
        <li>
          <span className="font-semibold">&ldquo;আমার কাছাকাছি&rdquo;:</span> অনুমতি দিলে আপনার অবস্থান শুধু আপনার ব্রাউজারেই ব্যবহার হয়, কাছের জায়গা দেখাতে। আমাদের সার্ভারে পাঠানো বা সংরক্ষণ করা হয় না।
        </li>
      </ul>

      <h2 className={h2}>Google Analytics ও কুকি</h2>
      <p className={p}>
        দর্শকসংখ্যা ও ব্যবহারের ধরন বুঝতে আমরা Google Analytics ব্যবহার করি। এটি আপনার ব্রাউজারে কুকি রাখে এবং Google-কে পাঠায়: কোন পাতা দেখা হলো, কতক্ষণ, কোন দেশ বা শহর থেকে (আনুমানিক), কোন ডিভাইস ও
        ব্রাউজার, এবং কোন সাইট থেকে এসেছেন। আমরা এই তথ্য শুধু সামগ্রিক পরিসংখ্যান হিসেবে দেখি; আপনার নাম, ইমেইল বা এই সাইটে লেখা কিছু পাঠানো হয় না। সম্পাদকদের অ্যাডমিন পাতায় Google Analytics নেই।
      </p>
      <p className={p}>
        না চাইলে ব্রাউজারের সেটিংসে কুকি বন্ধ করতে পারেন, বা Google-এর{" "}
        <a href="https://tools.google.com/dlpage/gaoptout" target="_blank" rel="noreferrer" className="underline hover:text-ink">
          Google Analytics Opt-out
        </a>{" "}
        ব্যবহার করতে পারেন। Google কীভাবে এই তথ্য ব্যবহার করে:{" "}
        <a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noreferrer" className="underline hover:text-ink">
          policies.google.com
        </a>
        ।
      </p>

      <h2 className={h2}>Meta (Facebook) Pixel</h2>
      <p className={p}>
        Facebook-এ আমাদের বিজ্ঞাপন কতটা কাজ করছে তা মাপতে, আর যাঁরা সাইটটি দেখেছেন তাঁদের Facebook-এ আবার বিজ্ঞাপন দেখাতে, আমরা Meta Pixel ব্যবহার করি। এটি Meta-কে জানায় কোন পাতা দেখা হয়েছে,
        কোন জায়গা খোলা হয়েছে, আর জন্মদিনের কার্ড দেখা বা শেয়ার হয়েছে কি না; সঙ্গে আপনার ব্রাউজারের সাধারণ তথ্য ও Meta-র নিজস্ব কুকি। আপনি Facebook-এ লগইন করা থাকলে Meta এই তথ্য আপনার
        অ্যাকাউন্টের সঙ্গে মেলাতে পারে। আমরা আপনার নাম, ইমেইল বা ফোন নম্বর পাঠাই না। বিজ্ঞাপনের পছন্দ বদলাতে বা বন্ধ করতে:{" "}
        <a href="https://www.facebook.com/adpreferences" target="_blank" rel="noreferrer" className="underline hover:text-ink">
          Facebook বিজ্ঞাপন সেটিংস
        </a>
        । ব্রাউজারে তৃতীয় পক্ষের কুকি বন্ধ রাখলেও এটি সীমিত হয়।
      </p>

      <h2 className={h2}>যেসব সেবা ব্যবহার হয়</h2>
      <p className={p}>সাইটটি চালাতে কিছু বাইরের সেবা লাগে; আপনার ব্রাউজার বা আমাদের সার্ভার তাদের সঙ্গে যোগাযোগ করে, তাই তারা নিজেদের নীতিমালা অনুযায়ী সাধারণ প্রযুক্তিগত তথ্য (যেমন IP ঠিকানা) দেখতে পারে:</p>
      <ul className={li}>
        <li>
          <span className="font-semibold">Google Gemini:</span> গল্প লিখতে। শুধু জায়গার নাম ও প্রসঙ্গ পাঠানো হয়, আপনার কোনো তথ্য নয়।
        </li>
        <li>
          <span className="font-semibold">OpenFreeMap ও OpenStreetMap (Photon, Nominatim):</span> মানচিত্রের ছবি ও জায়গা খোঁজা।
        </li>
        <li>
          <span className="font-semibold">Wikipedia ও Wikimedia Commons:</span> সূত্র ও ছবি।
        </li>
        <li>
          <span className="font-semibold">Supabase:</span> আমাদের ডেটাবেস (ওপরের তথ্য এখানেই থাকে); <span className="font-semibold">Vercel:</span> সাইট চালানো;{" "}
          <span className="font-semibold">Google Analytics:</span> দর্শক-পরিসংখ্যান।
        </li>
      </ul>

      <h2 className={h2}>সাইট পরিচালকের লগইন</h2>
      <p className={p}>শুধু সাইট পরিচালক ইমেইল দিয়ে লগইন করেন (Supabase-এর মাধ্যমে)। সাধারণ দর্শকদের লগইন বা অ্যাকাউন্ট নেই।</p>

      <h2 className={h2}>পরিবর্তন</h2>
      <p className={p}>এই নীতিমালা বদলালে এই পাতায় জানানো হবে। সর্বশেষ হালনাগাদ: ২৬ নভেম্বর ২০২৬।</p>
    </article>
  );
}
