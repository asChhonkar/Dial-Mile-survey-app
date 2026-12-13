import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * Brand marks. The images are built from the supplied logo by scripts/build-brand.mjs
 * and copied into public/brand/ by scripts/sync-survey.mjs (predev / prebuild).
 */
export const BRAND = {
  name: "Dial&Mile",
  tagline: "New wrist. New miles.",
  parent: "VyaptIX Technologies",
} as const;

/** Navy panel behind the cream footer lockup (same in both themes: cream ink would vanish on a light page). */
const LOCKUP_NAVY = "#06182C";

/**
 * The blue Dial&Mile wordmark for the sidebar and the mobile top bar: one file per theme.
 * Both are in the markup and CSS shows the one for <html data-theme>, which is set before
 * first paint, so there is no flash. Both load eagerly (two small PNGs): the visible one is
 * the page's largest above-the-fold image, and the other is then ready the moment the theme
 * is switched.
 */
export function BrandLogo({ compact, preview = false }: { compact?: boolean; preview?: boolean }) {
  const size = cn("w-auto", compact ? "h-8" : "h-10");
  return (
    <div className="leading-tight">
      <Image
        src="/brand/dial-mile-wordmark-blue-on-dark.png"
        alt={BRAND.name}
        width={900}
        height={258}
        unoptimized
        loading="eager"
        data-logo="dark"
        className={cn(size, "block light:hidden")}
      />
      <Image
        src="/brand/dial-mile-wordmark-blue.png"
        alt={BRAND.name}
        width={900}
        height={258}
        unoptimized
        loading="eager"
        data-logo="light"
        className={cn(size, "hidden light:block")}
      />
      <span className={cn("mt-1 text-[11px] text-muted", compact ? "sr-only" : "block")}>Survey dashboard · {preview ? "preview" : "local"}</span>
    </div>
  );
}

/** Page footer: the full logo with its tagline (cream on navy), and the VyaptIX Technologies credit. */
export function ProductFooter() {
  return (
    <footer className="mt-12 flex flex-wrap items-center justify-between gap-x-10 gap-y-6 border-t border-line pb-2 pt-6">
      <div className="rounded-xl px-5 py-4" style={{ backgroundColor: LOCKUP_NAVY }} data-testid="footer-lockup">
        <Image
          src="/brand/dial-mile-lockup-cream.png"
          alt={`${BRAND.name}. ${BRAND.tagline}`}
          width={900}
          height={317}
          unoptimized
          loading="eager"
          className="block h-auto w-[190px]"
        />
      </div>
      <p>
        <span className="block text-[11px] uppercase tracking-[0.2em] text-muted">A product of</span>
        <span className="mt-0.5 block text-base font-medium text-fg">{BRAND.parent}</span>
      </p>
    </footer>
  );
}
