"use client";

import type { ReactNode } from "react";
import { CheckCircle2, Clock, MessageCircle, MousePointerClick, Percent, RotateCcw, ShieldCheck, Tag, TriangleAlert, Watch } from "lucide-react";
import type { Kpis } from "@/lib/analytics/types";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { fmtDuration, fmtInt, fmtPct } from "@/lib/dashboard/format";
import { cn } from "@/lib/utils";
import { useSummaryView } from "../charts/use-summary-view";
import { ShareDial } from "../charts/dial/Dial";

interface Tile {
  key: string;
  label: string;
  value: string;
  sub: ReactNode;
  icon: ReactNode;
  /** Single rate 0..1: drawn as a small chronograph dial beside the value. */
  rate?: number | null;
}

function tiles(k: Kpis): Tile[] {
  return [
    { key: "completed", label: "Completed", value: fmtInt(k.completed), sub: "responses submitted", icon: <CheckCircle2 /> },
    { key: "started", label: "Started", value: fmtInt(k.started), sub: "sessions that reached step 1", icon: <MousePointerClick /> },
    { key: "rate", label: "Completion", value: fmtPct(k.completionRate, 1), sub: "completed ÷ started", icon: <Percent />, rate: k.completionRate },
    { key: "median", label: "Median time", value: fmtDuration(k.medianDurationSec), sub: "to complete", icon: <Clock /> },
    {
      key: "owners",
      label: "Watch owners",
      value: fmtPct(k.ownersPct, 1),
      rate: k.ownersPct,
      sub: (
        <>
          <span className="num">{fmtInt(k.owners)}</span> of <span className="num">{fmtInt(k.completed)}</span>
        </>
      ),
      icon: <Watch />,
    },
    {
      key: "sell",
      label: "Offer accepted",
      value: fmtPct(k.sellAcceptRate, 1),
      rate: k.sellAcceptRate,
      sub: (
        <>
          <span className="num">{fmtInt(k.sellAccepted)}</span> of <span className="num">{fmtInt(k.sellOffered)}</span> sell or trade
        </>
      ),
      icon: <Tag />,
    },
    {
      key: "consent",
      label: "Consent given",
      value: fmtInt(k.consented),
      sub: k.completed ? `${fmtPct(k.consented / k.completed, 1)} of completed` : "of completed",
      icon: <ShieldCheck />,
    },
    {
      key: "optins",
      label: "Left contact details",
      value: fmtInt(k.optins),
      sub: k.completed ? `${fmtPct(k.optins / k.completed, 1)} of completed` : "of completed",
      icon: <MessageCircle />,
    },
  ];
}

export function KpiTiles() {
  const { s, common } = useSummaryView();
  const grid = "grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-8";

  if (!s && common.error) {
    return (
      <div role="alert" className="glass flex flex-wrap items-center gap-3 p-4 text-sm">
        <TriangleAlert className="size-4 text-maybe" aria-hidden="true" />
        <span className="text-fg">Couldn’t load the headline numbers.</span>
        <span className="text-xs text-muted">{common.error}</span>
        <Button size="sm" onClick={common.onRetry} className="ml-auto">
          <RotateCcw aria-hidden="true" /> Retry
        </Button>
      </div>
    );
  }

  if (!s) {
    return (
      <div className={grid} aria-busy="true">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="glass p-4">
            <Skeleton className="mb-3 h-3 w-20" />
            <Skeleton className="mb-2 h-7 w-16" />
            <Skeleton className="h-3 w-24" />
          </div>
        ))}
        <span className="sr-only">Loading headline numbers</span>
      </div>
    );
  }

  return (
    <ul className={cn(grid, "transition-opacity duration-200", common.dimmed && "opacity-55")} aria-label="Headline numbers">
      {tiles(s.kpis).map((t) => (
        <li key={t.key} className="glass animate-dash-rise min-w-0 p-4">
          <div className="flex items-center justify-between gap-2 text-xs text-muted">
            <span className="truncate">{t.label}</span>
            <span aria-hidden="true" className="text-gold/80 [&_svg]:size-3.5">
              {t.icon}
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="num text-2xl font-semibold leading-8 tracking-tight text-fg">{t.value}</span>
            {t.rate !== undefined && t.rate !== null ? <ShareDial value={t.rate} size={30} detailed={false} className="shrink-0" /> : null}
          </div>
          <div className="mt-0.5 truncate text-[11px] text-muted">{t.sub}</div>
        </li>
      ))}
    </ul>
  );
}
