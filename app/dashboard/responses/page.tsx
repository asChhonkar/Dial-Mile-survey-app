import { Suspense } from "react";
import type { Metadata } from "next";
import { assertLocalOnly } from "@/lib/local-only";
import { PageSkeleton } from "@/components/dashboard/shell/ShellSkeleton";
import { ResponsesPage } from "@/components/dashboard/pages/ResponsesPage";

export const metadata: Metadata = { title: "Responses · Mile & Dial survey dashboard (local)" };

export default function Page() {
  assertLocalOnly();
  return (
    <Suspense fallback={<PageSkeleton tiles={false} />}>
      <ResponsesPage />
    </Suspense>
  );
}
