import { Suspense } from "react";
import type { Metadata } from "next";
import { assertLocalOnly } from "@/lib/local-only";
import { PageSkeleton } from "@/components/dashboard/shell/ShellSkeleton";
import { ExperimentsPage } from "@/components/dashboard/pages/ExperimentsPage";

export const metadata: Metadata = { title: "Experiments · Mile & Dial survey dashboard (local)" };

export default function Page() {
  assertLocalOnly();
  return (
    <Suspense fallback={<PageSkeleton tiles={false} />}>
      <ExperimentsPage />
    </Suspense>
  );
}
