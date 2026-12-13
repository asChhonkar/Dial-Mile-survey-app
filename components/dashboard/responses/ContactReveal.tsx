"use client";

import { Eye, EyeOff, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface MaskedValueProps {
  /** Masked text from the server; null when the person did not give this detail. */
  masked: string | null;
  /** The real value, once revealed. */
  revealed: string | null | undefined;
  isRevealed: boolean;
  className?: string;
}

/** One contact detail (name, email or number): masked by default, real value after Reveal. */
export function MaskedValue({ masked, revealed, isRevealed, className }: MaskedValueProps) {
  if (!masked) return <span className="text-muted">—</span>;
  return (
    <span className={cn("text-fg", className)} aria-live="polite">
      {isRevealed ? (revealed ?? masked) : masked}
    </span>
  );
}

interface RevealButtonProps {
  isRevealed: boolean;
  pending: boolean;
  error: string | null;
  onReveal: () => void;
  onHide: () => void;
}

/**
 * Explicit Reveal for one person's contact details (personal data).
 * One toggle button (not two swapped buttons) so keyboard focus stays put.
 */
export function RevealButton({ isRevealed, pending, error, onReveal, onHide }: RevealButtonProps) {
  return (
    <span className="inline-flex items-center gap-2">
      <Button
        size="sm"
        variant={isRevealed ? "ghost" : "outline"}
        className="h-7 px-2"
        aria-pressed={isRevealed}
        aria-label={isRevealed ? "Hide contact details" : "Reveal contact details"}
        aria-busy={pending}
        onClick={(e) => {
          e.stopPropagation();
          if (pending) return;
          if (isRevealed) onHide();
          else onReveal();
        }}
      >
        {pending ? (
          <LoaderCircle className="animate-dash-spin" aria-hidden="true" />
        ) : isRevealed ? (
          <EyeOff aria-hidden="true" />
        ) : (
          <Eye aria-hidden="true" />
        )}
        {isRevealed ? "Hide" : "Reveal"}
      </Button>
      {error ? (
        <span role="alert" className="text-[11px] text-no">
          {error}
        </span>
      ) : null}
    </span>
  );
}
