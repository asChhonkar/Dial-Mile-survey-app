import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

type Tone = "neutral" | "gold" | "cyan" | "yes" | "maybe" | "no";

const tones: Record<Tone, string> = {
  neutral: "border-line-strong bg-white/[0.04] text-muted",
  gold: "border-gold/35 bg-gold/10 text-gold",
  cyan: "border-cyan/35 bg-cyan/10 text-cyan",
  yes: "border-yes/35 bg-yes/10 text-yes",
  maybe: "border-maybe/35 bg-maybe/10 text-maybe",
  no: "border-no/35 bg-no/10 text-no",
};

export function Badge({ tone = "neutral", className, ...props }: ComponentProps<"span"> & { tone?: Tone }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium leading-4",
        tones[tone],
        className,
      )}
      {...props}
    />
  );
}
