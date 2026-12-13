"use client";

import { fmtInt } from "@/lib/dashboard/format";
import { SellArmsCard } from "../charts/SellArmsCard";
import { HistogramCard } from "../charts/HistogramCard";
import { BuyTestCard } from "../charts/BuyTestCard";

export function ExperimentsPage() {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <SellArmsCard />
        <HistogramCard
          title="Lowest they’d accept, when the offer was too low"
          subtitle={(d) => (
            <>
              % of what they paid · owners who said “Not at this price” · n = <span className="num">{fmtInt(d.base)}</span>
            </>
          )}
          pick={(s) => s.sellMinPct}
          baseLabel="owners"
          tickLabel={(r) => (/^\d+$/.test(r.key) ? `${r.key}%` : r.label)}
        />
      </div>
      <BuyTestCard />
    </div>
  );
}
