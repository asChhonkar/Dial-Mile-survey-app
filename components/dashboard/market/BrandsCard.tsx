"use client";

import { fmtInt, fmtPct } from "@/lib/dashboard/format";
import { ChartCard } from "../charts/ChartCard";
import { niceScale } from "@/lib/dashboard/chart-geometry";
import { TrackList } from "../charts/dial/TrackList";
import { Legend } from "../charts/TooltipBox";
import { VIZ } from "../charts/chart-theme";
import { useSummaryView } from "../charts/use-summary-view";

interface BrandRow {
  key: string;
  label: string;
  owned: { n: number; pct: number | null };
  wanted: { n: number; pct: number | null };
}

/** Brands owned (most valuable watch, owners) against brands wanted (consider buying, up to 3). */
export function BrandsCard({ className }: { className?: string }) {
  const { s, stateFor, common } = useSummaryView();
  const owned = s?.brandsOwned;
  const wanted = s?.brandsWanted;

  const map = new Map<string, BrandRow>();
  for (const r of owned?.rows ?? []) {
    map.set(r.key, { key: r.key, label: r.label, owned: { n: r.n, pct: r.pct }, wanted: { n: 0, pct: 0 } });
  }
  for (const r of wanted?.rows ?? []) {
    const row = map.get(r.key) ?? { key: r.key, label: r.label, owned: { n: 0, pct: 0 }, wanted: { n: 0, pct: 0 } };
    row.wanted = { n: r.n, pct: r.pct };
    map.set(r.key, row);
  }
  const rows = [...map.values()]
    .filter((r) => r.owned.n + r.wanted.n > 0)
    .sort((a, b) => (b.owned.pct ?? 0) + (b.wanted.pct ?? 0) - ((a.owned.pct ?? 0) + (a.wanted.pct ?? 0)));

  return (
    <ChartCard
      title="Brands owned vs brands wanted"
      subtitle={
        owned && wanted ? (
          <>
            Owned: % of <span className="num">{fmtInt(owned.base)}</span> owners (most valuable watch) · Wanted: % of{" "}
            <span className="num">{fmtInt(wanted.base)}</span> who were asked (up to 3 each)
          </>
        ) : null
      }
      state={stateFor((d) => d.brandsOwned.base === 0 && d.brandsWanted.base === 0)}
      {...common}
      height={260}
      className={className}
      summary={`Paired minute-track bars per brand. ${rows
        .slice(0, 5)
        .map((r) => `${r.label}: owned ${fmtPct(r.owned.pct)}, wanted ${fmtPct(r.wanted.pct)}`)
        .join("; ")}.`}
      table={{
        columns: ["Brand", "Owned n", "Owned %", "Wanted n", "Wanted %"],
        rows: rows.map((r) => [r.label, fmtInt(r.owned.n), fmtPct(r.owned.pct, 1), fmtInt(r.wanted.n), fmtPct(r.wanted.pct, 1)]),
      }}
    >
      <Legend
        items={[
          { label: "Owned", color: VIZ.s1 },
          { label: "Wanted", color: VIZ.s2 },
        ]}
      />
      <TrackList
        twoColumns
        scale={niceScale(Math.max(0, ...rows.flatMap((r) => [r.owned.pct ?? 0, r.wanted.pct ?? 0])), { fraction: true })}
        format={(v) => fmtPct(v)}
        items={rows.map((r) => ({
          key: r.key,
          label: r.label,
          tracks: [
            { value: r.owned.pct ?? 0, display: fmtPct(r.owned.pct), color: VIZ.s1, series: "Owned" },
            { value: r.wanted.pct ?? 0, display: fmtPct(r.wanted.pct), color: VIZ.s2, series: "Wanted" },
          ],
          tooltip: [
            { key: "o", color: VIZ.s1, label: `owned (${fmtInt(r.owned.n)})`, value: fmtPct(r.owned.pct, 1) },
            { key: "w", color: VIZ.s2, label: `wanted (${fmtInt(r.wanted.n)})`, value: fmtPct(r.wanted.pct, 1) },
          ],
        }))}
      />
    </ChartCard>
  );
}
