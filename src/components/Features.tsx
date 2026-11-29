"use client";

import { createContext, useContext } from "react";
import { ALL_ON, type FeatureFlags, type FeatureKey } from "@/lib/feature-list";

/** The features' switches, read once on the server (root layout) and handed to the browser. */
const FeaturesContext = createContext<FeatureFlags>(ALL_ON);

export function FeaturesProvider({ flags, children }: { flags: FeatureFlags; children: React.ReactNode }) {
  return <FeaturesContext.Provider value={flags}>{children}</FeaturesContext.Provider>;
}

export const useFeature = (key: FeatureKey) => useContext(FeaturesContext)[key];
