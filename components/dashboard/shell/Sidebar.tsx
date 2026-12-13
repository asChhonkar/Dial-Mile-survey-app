"use client";

import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, Watch, X } from "lucide-react";
import { useDashboard } from "@/lib/dashboard/dashboard-context";
import { cn } from "@/lib/utils";
import { NAV_ITEMS, isActive } from "./nav";

/** Arrow keys move between nav links (Tab still works as usual). */
function onNavKeyDown(e: KeyboardEvent<HTMLElement>) {
  if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
  const links = Array.from(e.currentTarget.querySelectorAll<HTMLAnchorElement>("a[data-nav]"));
  const i = links.indexOf(document.activeElement as HTMLAnchorElement);
  if (i === -1) return;
  e.preventDefault();
  const next =
    e.key === "Home" ? 0 : e.key === "End" ? links.length - 1 : (i + (e.key === "ArrowDown" ? 1 : -1) + links.length) % links.length;
  links[next]?.focus();
}

function NavLinks({ onNavigate, compact }: { onNavigate?: () => void; compact?: boolean }) {
  const pathname = usePathname();
  const { filterQuery } = useDashboard();
  return (
    <ul className="space-y-1">
      {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
        const active = isActive(pathname, href);
        return (
          <li key={href}>
            <Link
              data-nav
              href={filterQuery ? `${href}?${filterQuery}` : href}
              aria-current={active ? "page" : undefined}
              onNavigate={onNavigate}
              className={cn(
                "group flex items-center gap-3 rounded-lg px-3 text-sm transition-colors duration-150",
                compact ? "h-11" : "h-10",
                "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-cyan",
                active
                  ? "bg-white/[0.07] font-medium text-fg shadow-[inset_2px_0_0_var(--color-gold)]"
                  : "text-muted hover:bg-white/[0.04] hover:text-fg",
              )}
            >
              <Icon aria-hidden="true" className={cn("size-4 shrink-0", active ? "text-gold" : "text-muted group-hover:text-fg")} />
              {label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function Brand() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex size-8 items-center justify-center rounded-lg border border-gold/30 bg-gold/10">
        <Watch className="size-4 text-gold" aria-hidden="true" />
      </span>
      <span className="leading-tight">
        <span className="block text-sm font-semibold text-fg">Watch survey</span>
        <span className="block text-[11px] text-muted">Local dashboard</span>
      </span>
    </div>
  );
}

/** Desktop sidebar (> 768 px). */
export function Sidebar() {
  return (
    <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-line bg-ink-950/60 px-3 py-5 backdrop-blur min-[769px]:flex">
      <div className="px-2">
        <Brand />
      </div>
      <nav aria-label="Dashboard" className="mt-8" onKeyDown={onNavKeyDown}>
        <NavLinks />
      </nav>
      <p className="mt-auto px-2 text-[11px] leading-4 text-muted">Local only · no login. Never deploy this dashboard as is.</p>
    </aside>
  );
}

/** Top menu (≤ 768 px). */
export function MobileNav() {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  // Close when Next.js hides the route with <Activity>.
  useLayoutEffect(() => () => setOpen(false), []);

  return (
    <div className="sticky top-0 z-40 border-b border-line bg-ink-950/85 backdrop-blur min-[769px]:hidden">
      <div className="flex h-14 items-center justify-between px-4">
        <Brand />
        <button
          ref={buttonRef}
          type="button"
          aria-expanded={open}
          aria-controls="mobile-nav"
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen((v) => !v)}
          className="inline-flex size-11 cursor-pointer items-center justify-center rounded-lg text-fg hover:bg-white/[0.06] focus-visible:outline-2 focus-visible:outline-cyan"
        >
          {open ? <X className="size-5" aria-hidden="true" /> : <Menu className="size-5" aria-hidden="true" />}
        </button>
      </div>
      {open ? (
        <nav
          id="mobile-nav"
          aria-label="Dashboard"
          className="animate-dash-fade border-t border-line px-3 pb-3 pt-2"
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setOpen(false);
              buttonRef.current?.focus();
            } else onNavKeyDown(e);
          }}
        >
          <NavLinks compact onNavigate={() => setOpen(false)} />
        </nav>
      ) : null}
    </div>
  );
}
