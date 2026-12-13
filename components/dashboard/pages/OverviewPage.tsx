"use client";

import { AiSummaryPanel } from "@/components/dashboard/ai/AiSummaryPanel";
import { useDashboard } from "@/lib/dashboard/dashboard-context";
import { KpiTiles } from "../overview/KpiTiles";
import { GoalTracker } from "../overview/GoalTracker";
import { FunnelCard } from "../overview/FunnelCard";
import { PerDayCard } from "../charts/PerDayCard";
import { DistributionCard } from "../charts/DistributionCard";

export function OverviewPage() {
  const { filters } = useDashboard();
  return (
    <div className="space-y-4">
      <KpiTiles />
      <div className="grid gap-4 lg:grid-cols-3">
        <GoalTracker />
        <PerDayCard className="lg:col-span-2" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <FunnelCard />
        <DistributionCard title="Responses by channel (src)" pick={(s) => s.srcChannel} sortDesc baseLabel="completed" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <DistributionCard title="Device" pick={(s) => s.device} sortDesc baseLabel="completed" />
        <DistributionCard title="City" pick={(s) => s.city} baseLabel="completed" />
      </div>
      <AiSummaryPanel filters={filters} />
    </div>
  );
}
