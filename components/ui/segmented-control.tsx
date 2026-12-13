"use client";

import { cn } from "@/lib/utils";

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
}

interface SegmentedControlProps<T extends string> {
  label: string; // accessible group name
  options: readonly SegmentOption<T>[];
  value: T | null; // null = none selected (e.g. custom date range)
  onChange: (value: T) => void;
  className?: string;
}

/** A row of toggle buttons (aria-pressed). Used for date presets and the demo switch. */
export function SegmentedControl<T extends string>({ label, options, value, onChange, className }: SegmentedControlProps<T>) {
  return (
    <div role="group" aria-label={label} className={cn("inline-flex rounded-lg border border-line bg-ink-800 p-0.5", className)}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(o.value)}
            className={cn(
              "h-8 cursor-pointer rounded-md px-2.5 text-xs font-medium transition-colors duration-150 pointer-coarse:min-h-10",
              "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-cyan",
              active ? "bg-white/[0.1] text-fg shadow-[inset_0_0_0_1px_var(--color-line-strong)]" : "text-muted hover:text-fg",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
