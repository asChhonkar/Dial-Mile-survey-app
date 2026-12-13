import { Suspense } from "react";
import type { Metadata } from "next";
import { assertLocalOnly } from "@/lib/local-only";
import { dashboardTitle } from "@/lib/dashboard/title";
import { PageSkeleton } from "@/components/dashboard/shell/ShellSkeleton";
import { LeadsPage } from "@/components/dashboard/pages/LeadsPage";

export const metadata: Metadata = { title: dashboardTitle("Leads") };

export default function Page() {
  assertLocalOnly();
  return (
    <Suspense fallback={<PageSkeleton tiles={false} />}>
      <LeadsPage />
    </Suspense>
  );
}
