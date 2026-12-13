"use client";

import { useEffect, useId, useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

interface SheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  className?: string;
}

/**
 * Right-side drawer (modal dialog).
 * - Esc closes; focus is trapped inside and returned to the opener on close.
 * - Rendered in a portal so ancestors with backdrop-filter can't trap position: fixed.
 * - Closes itself when Next.js hides the route with <Activity> (preserving-ui-state guide).
 */
export function Sheet({ open, onOpenChange, title, description, children, className }: SheetProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const onOpenChangeRef = useRef(onOpenChange);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    onOpenChangeRef.current = onOpenChange;
  }, [onOpenChange]);

  // Reset to closed when the route is hidden by Activity (or unmounted).
  useLayoutEffect(() => () => onOpenChangeRef.current(false), []);

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    // Esc works wherever focus is (e.g. after a button inside re-renders and focus drops to <body>).
    const onDocKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onOpenChangeRef.current(false);
      } else if (e.key === "Tab" && !panelRef.current?.contains(document.activeElement)) {
        e.preventDefault();
        closeRef.current?.focus();
      }
    };
    // Keep focus inside the dialog.
    const onFocusIn = (e: FocusEvent) => {
      if (panelRef.current && e.target instanceof Node && !panelRef.current.contains(e.target)) closeRef.current?.focus();
    };
    document.addEventListener("keydown", onDocKeyDown);
    document.addEventListener("focusin", onFocusIn);
    return () => {
      document.removeEventListener("keydown", onDocKeyDown);
      document.removeEventListener("focusin", onFocusIn);
      document.body.style.overflow = prevOverflow;
      if (opener?.isConnected) opener.focus();
    };
  }, [open]);

  if (!open) return null;

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== "Tab" || !panelRef.current) return;
    const items = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
      (el) => el.offsetParent !== null || el === document.activeElement,
    );
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-50" onKeyDown={onKeyDown}>
      <div aria-hidden="true" className="animate-dash-fade absolute inset-0 bg-scrim" onClick={() => onOpenChange(false)} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        className={cn(
          "animate-sheet-in absolute inset-y-0 right-0 flex w-full max-w-xl flex-col border-l border-line-strong bg-ink-900/95 shadow-2xl backdrop-blur-xl light:bg-ink-900",
          className,
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <h2 id={titleId} className="text-base font-semibold text-fg">
              {title}
            </h2>
            {description ? (
              <div id={descId} className="mt-0.5 text-xs text-muted">
                {description}
              </div>
            ) : null}
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={() => onOpenChange(false)}
            aria-label="Close (Esc)"
            className="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted hover:bg-tint/[0.06] hover:text-fg focus-visible:outline-2 focus-visible:outline-cyan pointer-coarse:size-11"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
