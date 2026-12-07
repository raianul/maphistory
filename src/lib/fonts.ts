import { Noto_Serif_Bengali } from "next/font/google";

/** Headings on the home page and /buli (Bangla serif); the body stays Hind Siliguri from the layout. */
export const serifBn = Noto_Serif_Bengali({ variable: "--font-serif-bn", subsets: ["bengali"], weight: ["600", "700", "800"], display: "swap" });
