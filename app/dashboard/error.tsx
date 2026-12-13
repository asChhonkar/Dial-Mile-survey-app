"use client";

import { RotateCcw, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Route-segment error boundary for dashboard pages (Next 16: `retry` re-fetches and re-renders). */
export default function DashboardError({ error, retry }: { error: unknown; retry: () => void }) {
  const message = error instanceof Error ? error.message : "Unexpected error";
  return (
    <div role="alert" className="glass flex flex-col items-center gap-3 px-6 py-14 text-center">
      <TriangleAlert className="size-6 text-maybe" aria-hidden="true" />
      <h2 className="text-base font-semibold text-fg">This page hit an error</h2>
      <p className="max-w-md text-sm text-muted">{message}</p>
      <Button onClick={() => retry()}>
        <RotateCcw aria-hidden="true" /> Retry
      </Button>
    </div>
  );
}
