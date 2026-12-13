import type { ComponentProps } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

/** Styled native <select>: keyboard, screen-reader and mobile friendly by default. */
export function Select({ className, children, ...props }: ComponentProps<"select">) {
  return (
    <span className={cn("relative inline-flex", className)}>
      <select
        className={cn(
          "h-9 w-full cursor-pointer appearance-none rounded-lg border border-line bg-ink-800 pl-3 pr-8 text-sm text-fg",
          "hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan",
          "pointer-coarse:min-h-11 disabled:cursor-not-allowed disabled:opacity-45",
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
    </span>
  );
}
