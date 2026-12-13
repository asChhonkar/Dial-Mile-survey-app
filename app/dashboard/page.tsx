import { Suspense } from "react";
import { assertLocalOnly } from "@/lib/local-only";
import { PageSkeleton } from "@/components/dashboard/shell/ShellSkeleton";
import { OverviewPage } from "@/components/dashboard/pages/OverviewPage";

export default function Page() {
  assertLocalOnly();
  return (
    <Suspense fallback={<PageSkeleton />}>
      <OverviewPage />
    </Suspense>
  );
}
