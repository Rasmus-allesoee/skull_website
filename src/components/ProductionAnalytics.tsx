"use client";

import { usePathname } from "next/navigation";
import { Analytics } from "@vercel/analytics/next";

import { redactAnalyticsUrl } from "@/config/analytics";

export function ProductionAnalytics() {
  const pathname = usePathname();
  if (pathname?.endsWith("/3d/embed")) return null;
  return <Analytics mode="production" beforeSend={redactAnalyticsUrl} />;
}
