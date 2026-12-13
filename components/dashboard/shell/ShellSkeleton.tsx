import { Skeleton } from "@/components/ui/skeleton";

/** Static fallback for the shell while URL data (filters) resolves. Mirrors the real layout so nothing jumps. */
export function ShellSkeleton() {
  return (
    <div className="dash-glow flex min-h-dvh w-full flex-col min-[769px]:flex-row" aria-busy="true">
      <aside className="hidden h-dvh w-60 shrink-0 border-r border-line px-3 py-5 min-[769px]:block">
        <Skeleton className="mx-2 h-8 w-36" />
        <div className="mt-8 space-y-2">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </div>
      </aside>
      <div className="h-14 border-b border-line min-[769px]:hidden" />
      <div className="min-w-0 flex-1">
        <div className="mx-auto w-full max-w-[1400px] px-4 py-5 sm:px-6 lg:px-8 lg:py-7">
          <Skeleton className="h-7 w-40" />
          <Skeleton className="mt-2 h-3 w-64" />
          <div className="mt-5 flex flex-wrap gap-3 border-b border-line pb-5">
            {Array.from({ length: 5 }, (_, i) => (
              <Skeleton key={i} className="h-14 w-36" />
            ))}
          </div>
          <PageSkeleton />
        </div>
      </div>
      <span className="sr-only">Loading dashboard</span>
    </div>
  );
}

/** Generic page-body skeleton (Suspense fallback for each page). */
export function PageSkeleton({ tiles = true }: { tiles?: boolean }) {
  return (
    <div className="space-y-4 pt-6" aria-hidden="true">
      {tiles ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
          {Array.from({ length: 7 }, (_, i) => (
            <Skeleton key={i} className="h-24 rounded-2xl" />
          ))}
        </div>
      ) : null}
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-72 rounded-2xl" />
        <Skeleton className="h-72 rounded-2xl" />
      </div>
    </div>
  );
}
