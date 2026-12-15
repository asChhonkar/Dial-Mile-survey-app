"use client";

import { Download, ShieldAlert } from "lucide-react";
import { Card } from "@/components/ui/card";
import { buttonClasses } from "@/components/ui/button";
import { Table, TableScroll, TD, TH, THead, TR } from "@/components/ui/table";
import { useDashboard } from "@/lib/dashboard/dashboard-context";
import { PAGE_SIZE, usePagedResponses } from "@/lib/dashboard/use-paged-responses";
import { useReveal } from "@/lib/dashboard/use-reveal";
import { withParams } from "@/lib/dashboard/filters";
import { fmtDateTime } from "@/lib/dashboard/format";
import { cn } from "@/lib/utils";
import { MaskedValue, RevealButton } from "../responses/ContactReveal";
import { Pagination, SearchBox, TableMessage, TableSkeleton } from "../responses/TableParts";

export function LeadsPage() {
  const { filters } = useDashboard();
  const p = usePagedResponses({ leadsOnly: true });
  const rv = useReveal();
  const rows = p.data?.rows ?? [];

  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
        <p className="flex items-start gap-2 text-xs text-muted sm:max-w-xl">
          <ShieldAlert className="mt-px size-4 shrink-0 text-gold" aria-hidden="true" />
          People who left contact details and agreed to be contacted. Names, emails and numbers are personal data: reveal only when
          you are about to contact someone, and keep the leads CSV off shared drives. Both exports use the current filters.
        </p>
        <div className="flex flex-wrap gap-2">
          <a href={withParams("/api/dashboard/export", filters)} download className={buttonClasses({ variant: "secondary" })}>
            <Download aria-hidden="true" /> CSV (no contact details)
          </a>
          <a href={withParams("/api/dashboard/export", filters, { pii: 1 })} download className={buttonClasses({ variant: "primary" })}>
            <Download aria-hidden="true" /> Leads CSV (with contact details)
          </a>
        </div>
      </Card>

      <Card className="p-3 sm:p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <SearchBox value={p.search} onChange={p.setSearch} placeholder="Search city, brand or source" />
        </div>
        {p.isBlockingError ? (
          <TableMessage kind="error" message={p.error?.message} onRetry={p.retry} />
        ) : p.isLoading ? (
          <TableSkeleton rows={6} />
        ) : rows.length === 0 ? (
          <TableMessage kind="empty" message={p.q ? `Nothing found for “${p.q}”.` : "No one in this view has left contact details yet."} />
        ) : (
          <>
            <TableScroll tabIndex={0} aria-label="Leads table (scrolls sideways)" className={cn("transition-opacity", (p.isRefreshing || p.isStale) && "opacity-55")}>
              <Table className="min-w-[1080px]">
                <caption className="sr-only">Opted-in leads</caption>
                <THead>
                  <tr>
                    <TH>Name</TH>
                    <TH>Email</TH>
                    <TH>WhatsApp</TH>
                    {/* No visually-hidden text here: an absolutely positioned span inside the sideways
                        scroller made the whole page wider than a phone screen. */}
                    <TH aria-label="Reveal contact details" />
                    <TH>Consent time</TH>
                    <TH>City</TH>
                    <TH>Budget</TH>
                    <TH>Interest</TH>
                    <TH>Source</TH>
                  </tr>
                </THead>
                <tbody>
                  {rows.map((r) => {
                    const shown = rv.isRevealed(r.id);
                    const real = rv.contactFor(r.id);
                    return (
                    <TR key={r.id} className="hover:bg-tint/[0.03] light:hover:bg-tint/[0.05]">
                      <TD>
                        <MaskedValue masked={r.nameMasked} revealed={real?.name} isRevealed={shown} />
                      </TD>
                      <TD>
                        <MaskedValue masked={r.emailMasked} revealed={real?.email} isRevealed={shown} className="break-all" />
                      </TD>
                      <TD>
                        <MaskedValue masked={r.whatsappMasked} revealed={real?.whatsapp} isRevealed={shown} className="num" />
                      </TD>
                      <TD>
                        <RevealButton
                          isRevealed={shown}
                          pending={rv.isPending(r.id)}
                          error={rv.errorFor(r.id)}
                          onReveal={() => void rv.reveal(r.id)}
                          onHide={() => rv.hide(r.id)}
                        />
                      </TD>
                      <TD className="num text-fg">{fmtDateTime(r.consentAt)}</TD>
                      <TD className="text-fg">{r.city ?? "—"}</TD>
                      <TD className="text-fg">{r.budget ?? "—"}</TD>
                      <TD className="text-fg">{r.interest ?? "—"}</TD>
                      <TD className="text-muted">{r.src}</TD>
                    </TR>
                    );
                  })}
                </tbody>
              </Table>
            </TableScroll>
            <Pagination page={p.page} pageCount={p.pageCount} total={p.total} pageSize={PAGE_SIZE} onPage={p.setPage} />
          </>
        )}
      </Card>
    </div>
  );
}
