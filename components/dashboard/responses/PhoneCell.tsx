"use client";

import { Eye, EyeOff, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

interface PhoneCellProps {
  masked: string | null;
  revealed: string | null;
  isRevealed: boolean;
  pending: boolean;
  error: string | null;
  onReveal: () => void;
  onHide: () => void;
}

/**
 * WhatsApp number, masked by default, with an explicit Reveal (personal data).
 * One toggle button (not two swapped buttons) so keyboard focus stays put.
 */
export function PhoneCell({ masked, revealed, isRevealed, pending, error, onReveal, onHide }: PhoneCellProps) {
  if (!masked) return <span className="text-muted">—</span>;
  return (
    <span className="inline-flex items-center gap-2">
      <span className="num text-fg" aria-live="polite">
        {isRevealed ? (revealed ?? masked) : masked}
      </span>
      <Button
        size="sm"
        variant={isRevealed ? "ghost" : "outline"}
        className="h-7 px-2"
        aria-pressed={isRevealed}
        aria-label={isRevealed ? "Hide number" : `Reveal number ${masked}`}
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
