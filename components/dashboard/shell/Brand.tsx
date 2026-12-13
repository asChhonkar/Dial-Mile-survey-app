import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * Brand marks. The images are built from the supplied logo by scripts/build-brand.mjs
 * and copied into public/brand/ by scripts/sync-survey.mjs (predev / prebuild).
 */
export const BRAND = {
  name: "Mile & Dial",
  tagline: "New wrist. New miles.",
  parent: "VyaptIX Technologies",
} as const;

/** The Mile & Dial wordmark (cream ink, transparent) for the sidebar and the mobile top bar. */
export function BrandLogo({ compact, preview = false }: { compact?: boolean; preview?: boolean }) {
  return (
    <div className="leading-tight">
      <Image
        src="/brand/mile-dial-wordmark-cream.png"
        alt={BRAND.name}
        width={900}
        height={234}
        unoptimized
        priority
        className={cn("w-auto", compact ? "h-8" : "h-10")}
      />
      <span className={cn("mt-1 text-[11px] text-muted", compact ? "sr-only" : "block")}>Survey dashboard · {preview ? "preview" : "local"}</span>
    </div>
  );
}

/** Page footer: the full logo with its tagline, and the VyaptIX Technologies credit. */
export function ProductFooter() {
  return (
    <footer className="mt-12 flex flex-wrap items-center justify-between gap-x-10 gap-y-6 border-t border-line pb-2 pt-6">
      <Image
        src="/brand/mile-dial-lockup-cream.png"
        alt={`${BRAND.name}. ${BRAND.tagline}`}
        width={900}
        height={289}
        unoptimized
        loading="eager"
        className="h-auto w-[190px]"
      />
      <p className="flex items-center gap-3.5">
        <Image src="/brand/vyaptix-logo.png" alt="" width={480} height={487} unoptimized className="h-auto w-[84px] shrink-0" />
        <span>
          <span className="block text-[11px] uppercase tracking-[0.2em] text-muted">A product of</span>
          <span className="mt-0.5 block text-base font-medium text-fg">{BRAND.parent}</span>
        </span>
      </p>
    </footer>
  );
}
