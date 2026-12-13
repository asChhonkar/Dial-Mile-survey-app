import { Suspense } from "react";
import type { Metadata } from "next";
import { assertLocalOnly } from "@/lib/local-only";
import { dashboardTitle } from "@/lib/dashboard/title";
import { PageSkeleton } from "@/components/dashboard/shell/ShellSkeleton";
import { MarketPage } from "@/components/dashboard/pages/MarketPage";

export const metadata: Metadata = { title: dashboardTitle("Market") };

export default function Page() {
  assertLocalOnly();
  return (
    <Suspense fallback={<PageSkeleton tiles={false} />}>
      <MarketPage />
    </Suspense>
  );
}
