"use client";

import { useCallback, useState } from "react";
import type { ResponseDetail } from "@/lib/analytics/types";

/** The real (unmasked) contact details of one response. */
export interface RevealedContact {
  name: string | null;
  email: string | null;
  whatsapp: string | null;
}

interface RevealState {
  contacts: Record<string, RevealedContact>;
  pending: Record<string, boolean>;
  errors: Record<string, string>;
}

/** Reveals one person's name, email and WhatsApp number on demand (GET /api/dashboard/responses/{id}?reveal=1). Nothing is fetched until clicked. */
export function useReveal() {
  const [state, setState] = useState<RevealState>({ contacts: {}, pending: {}, errors: {} });

  const reveal = useCallback(async (id: string) => {
    setState((s) => ({ ...s, pending: { ...s.pending, [id]: true }, errors: { ...s.errors, [id]: "" } }));
    try {
      const res = await fetch(`/api/dashboard/responses/${encodeURIComponent(id)}?reveal=1`, { cache: "no-store" });
      if (!res.ok) throw new Error(`Reveal failed (${res.status})`);
      const detail = (await res.json()) as ResponseDetail;
      setState((s) => ({
        contacts: { ...s.contacts, [id]: { name: detail.contactName, email: detail.contactEmail, whatsapp: detail.whatsapp } },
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
      const contacts = { ...s.contacts };
      delete contacts[id];
      return { ...s, contacts };
    });
  }, []);

  return {
    reveal,
    hide,
    isRevealed: (id: string) => id in state.contacts,
    contactFor: (id: string): RevealedContact | null => state.contacts[id] ?? null,
    isPending: (id: string) => Boolean(state.pending[id]),
    errorFor: (id: string) => state.errors[id] || null,
  };
}
