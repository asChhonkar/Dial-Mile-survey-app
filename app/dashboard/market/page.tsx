import { Suspense } from "react";
import type { Metadata } from "next";
import { assertLocalOnly } from "@/lib/local-only";
import { PageSkeleton } from "@/components/dashboard/shell/ShellSkeleton";
import { MarketPage } from "@/components/dashboard/pages/MarketPage";

export const metadata: Metadata = { title: "Market · Mile & Dial survey dashboard (local)" };

export default function Page() {
  assertLocalOnly();
  return (
    <Suspense fallback={<PageSkeleton tiles={false} />}>
      <MarketPage />
    </Suspense>
  );
}
