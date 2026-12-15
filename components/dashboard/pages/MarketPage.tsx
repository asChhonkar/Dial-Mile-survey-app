"use client";

import { fmtInt, fmtRupeesCompact } from "@/lib/dashboard/format";
import { DistributionCard } from "../charts/DistributionCard";
import { HistogramCard } from "../charts/HistogramCard";
import { BrandsCard } from "../market/BrandsCard";

function rupeeTick(key: string, label: string): string {
  const n = Number(key);
  return Number.isFinite(n) && key.trim() !== "" ? fmtRupeesCompact(n) : label;
}

export function MarketPage() {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <DistributionCard title="Budget for the next watch" pick={(s) => s.budget} />
        <DistributionCard title="Interest: early access as a…" pick={(s) => s.interest} baseLabel="who answered" />
      </div>
      <BrandsCard />
      <div className="grid gap-4 lg:grid-cols-2">
        <HistogramCard
          title="Price paid for their most valuable watch"
          subtitle={(d) => (
            <>
              Each bar starts at the amount shown · owners · n = <span className="num">{fmtInt(d.base)}</span>
            </>
          )}
          pick={(s) => s.paid}
          baseLabel="owners"
          tickLabel={(r) => rupeeTick(r.key, r.label)}
        />
        <DistributionCard title="Still have the box and papers" pick={(s) => s.boxPapers} baseLabel="owners" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <DistributionCard title="Have sold a used watch before" pick={(s) => s.soldBefore} baseLabel="owners" />
        <DistributionCard title="Have bought a pre-owned watch before" pick={(s) => s.boughtUsedBefore} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <DistributionCard title="At the offer shown: sell, trade in or keep" pick={(s) => s.sellAnswer} baseLabel="owners" />
        <DistributionCard title="Preferred way to sell" pick={(s) => s.sellMode} baseLabel="owners" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <DistributionCard title="What would stop them buying or selling used" pick={(s) => s.barriers} sortDesc multi />
        <DistributionCard title="What would make them trust it" pick={(s) => s.convince} sortDesc multi />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <DistributionCard title="Where they’d prefer to deal" pick={(s) => s.channelPref} sortDesc />
      </div>
    </div>
  );
}
