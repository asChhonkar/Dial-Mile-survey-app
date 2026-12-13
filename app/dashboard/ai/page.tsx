import { Suspense } from "react";
import type { Metadata } from "next";
import { assertLocalOnly } from "@/lib/local-only";
import { dashboardTitle } from "@/lib/dashboard/title";
import { PageSkeleton } from "@/components/dashboard/shell/ShellSkeleton";
import { AiHistory } from "@/components/dashboard/ai/AiHistory";

export const metadata: Metadata = { title: dashboardTitle("AI") };

export default function Page() {
  assertLocalOnly();
  return (
    <Suspense fallback={<PageSkeleton tiles={false} />}>
      <AiHistory />
    </Suspense>
  );
}
