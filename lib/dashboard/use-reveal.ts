"use client";

import { useCallback, useState } from "react";
import type { ResponseDetail } from "@/lib/analytics/types";

interface RevealState {
  numbers: Record<string, string | null>;
  pending: Record<string, boolean>;
  errors: Record<string, string>;
}

/** Reveals one WhatsApp number on demand (GET /api/dashboard/responses/{id}?reveal=1). Nothing is fetched until clicked. */
export function useReveal() {
  const [state, setState] = useState<RevealState>({ numbers: {}, pending: {}, errors: {} });

  const reveal = useCallback(async (id: string) => {
    setState((s) => ({ ...s, pending: { ...s.pending, [id]: true }, errors: { ...s.errors, [id]: "" } }));
    try {
      const res = await fetch(`/api/dashboard/responses/${encodeURIComponent(id)}?reveal=1`, { cache: "no-store" });
      if (!res.ok) throw new Error(`Reveal failed (${res.status})`);
      const detail = (await res.json()) as ResponseDetail;
      setState((s) => ({
        numbers: { ...s.numbers, [id]: detail.whatsapp },
        pending: { ...s.pending, [id]: false },
        errors: s.errors,
      }));
    } catch (e) {
      const message = e instanceof Error ? e.message : "Reveal failed";
      setState((s) => ({ ...s, pending: { ...s.pending, [id]: false }, errors: { ...s.errors, [id]: message } }));
    }
  }, []);

  const hide = useCallback((id: string) => {
    setState((s) => {
      const numbers = { ...s.numbers };
      delete numbers[id];
      return { ...s, numbers };
    });
  }, []);

  return {
    reveal,
    hide,
    isRevealed: (id: string) => id in state.numbers,
    numberFor: (id: string) => state.numbers[id] ?? null,
    isPending: (id: string) => Boolean(state.pending[id]),
    errorFor: (id: string) => state.errors[id] || null,
  };
}
