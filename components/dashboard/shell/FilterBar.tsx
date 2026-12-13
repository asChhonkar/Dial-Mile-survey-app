"use client";

import { useId } from "react";
import { RotateCcw } from "lucide-react";
import type { DemoMode } from "@/lib/analytics/types";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { useDashboard } from "@/lib/dashboard/dashboard-context";
import { DATE_PRESETS, activePreset, presetRange, type DatePreset } from "@/lib/dashboard/filters";
import { cn } from "@/lib/utils";

const DEMO_OPTIONS: { value: DemoMode; label: string }[] = [
  { value: "include", label: "Include" },
  { value: "exclude", label: "Exclude" },
  { value: "only", label: "Only" },
];

function FieldLabel({ htmlFor, children }: { htmlFor?: string; children: string }) {
  return (
    <label htmlFor={htmlFor} className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-muted">
      {children}
    </label>
  );
}

const dateInput =
  "h-9 rounded-lg border border-line bg-ink-800 px-2.5 text-sm text-fg [color-scheme:dark] light:[color-scheme:light] hover:border-line-strong " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan pointer-coarse:min-h-11 w-[9.5rem]";

/** One filter row above everything it scopes. All state lives in the URL. */
export function FilterBar() {
  const { filters, setFilters, resetFilters, isFiltered, summary } = useDashboard();
  const id = useId();
  const preset = activePreset(filters);
  const srcs = summary.data?.options.srcs ?? [];
  const designs = summary.data?.options.designs ?? [];
  const srcOptions = filters.src && !srcs.includes(filters.src) ? [filters.src, ...srcs] : srcs;
  const designOptions = filters.design && !designs.includes(filters.design) ? [filters.design, ...designs] : designs;

  return (
    <div role="search" aria-label="Dashboard filters" className="flex flex-wrap items-end gap-x-3 gap-y-3">
      <div>
        <FieldLabel>Date range (IST)</FieldLabel>
        <SegmentedControl<DatePreset>
          label="Date range preset"
          options={DATE_PRESETS.map((p) => ({ value: p.id, label: p.label }))}
          value={preset}
          onChange={(p) => {
            const r = presetRange(p);
            setFilters({ from: r.from, to: r.to });
          }}
        />
      </div>

      <div className="flex items-end gap-2">
        <div>
          <FieldLabel htmlFor={`${id}-from`}>From</FieldLabel>
          <input
            id={`${id}-from`}
            type="date"
            className={dateInput}
            value={filters.from ?? ""}
            max={filters.to}
            onChange={(e) => setFilters({ from: e.target.value || undefined })}
          />
        </div>
        <div>
          <FieldLabel htmlFor={`${id}-to`}>To</FieldLabel>
          <input
            id={`${id}-to`}
            type="date"
            className={dateInput}
            value={filters.to ?? ""}
            min={filters.from}
            onChange={(e) => setFilters({ to: e.target.value || undefined })}
          />
        </div>
      </div>

      <div className="min-w-[9rem]">
        <FieldLabel htmlFor={`${id}-src`}>Source</FieldLabel>
        <Select
          id={`${id}-src`}
          className="w-full"
          value={filters.src ?? ""}
          onChange={(e) => setFilters({ src: e.target.value || undefined })}
        >
          <option value="">All sources</option>
          {srcOptions.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </Select>
      </div>

      <div className="min-w-[8rem]">
        <FieldLabel htmlFor={`${id}-design`}>Design</FieldLabel>
        <Select
          id={`${id}-design`}
          className="w-full"
          value={filters.design ?? ""}
          onChange={(e) => setFilters({ design: e.target.value || undefined })}
        >
          <option value="">All designs</option>
          {designOptions.map((d) => (
            <option key={d} value={d}>
              Design {d}
            </option>
          ))}
        </Select>
      </div>

      <div>
        <FieldLabel>Demo data</FieldLabel>
        <SegmentedControl<DemoMode>
          label="Demo data"
          options={DEMO_OPTIONS}
          value={filters.demo}
          onChange={(demo) => setFilters({ demo })}
        />
      </div>

      <Button
        variant="ghost"
        onClick={resetFilters}
        disabled={!isFiltered}
        className={cn("mb-px", isFiltered && "text-fg")}
        aria-label="Reset all filters"
      >
        <RotateCcw aria-hidden="true" /> Reset
      </Button>
    </div>
  );
}
