"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import type { ResponseListRow, ResponseSort } from "@/lib/analytics/types";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { Table, TableScroll, TD, TH, THead, TR } from "@/components/ui/table";
import { PAGE_SIZE, usePagedResponses } from "@/lib/dashboard/use-paged-responses";
import { SELL_ANSWER_LABEL, fmtDateTime, fmtDuration } from "@/lib/dashboard/format";
import { cn } from "@/lib/utils";
import { FlagChips } from "../responses/FlagChips";
import { ResponseDrawer } from "../responses/ResponseDrawer";
import { Pagination, SearchBox, TableMessage, TableSkeleton } from "../responses/TableParts";

const SORT_OPTIONS: { value: ResponseSort; label: string }[] = [
  { value: "received_desc", label: "Newest first" },
  { value: "received_asc", label: "Oldest first" },
  { value: "city", label: "City (A–Z)" },
  { value: "budget", label: "Budget" },
  { value: "src", label: "Source (A–Z)" },
  { value: "duration_asc", label: "Fastest first" },
  { value: "duration_desc", label: "Slowest first" },
];

const sellTone = { yes: "yes", trade: "yes", either: "yes", low: "maybe", never: "no" } as const;

interface SortHeaderProps {
  label: string;
  sort: ResponseSort;
  onSort: (s: ResponseSort) => void;
  asc?: ResponseSort;
  desc?: ResponseSort;
  className?: string;
}

/** Column header that sorts. aria-sort reflects the current state. */
function SortHeader({ label, sort, onSort, asc, desc, className }: SortHeaderProps) {
  const isAsc = sort === asc;
  const isDesc = sort === desc;
  const next: ResponseSort = isDesc && asc ? asc : isAsc && desc ? desc : (desc ?? asc ?? sort);
  const Icon = isAsc ? ArrowUp : isDesc ? ArrowDown : ArrowUpDown;
  return (
    <TH aria-sort={isAsc ? "ascending" : isDesc ? "descending" : "none"} className={className}>
      <button
        type="button"
        onClick={() => onSort(next)}
        className={cn(
          "-mx-1 inline-flex cursor-pointer items-center gap-1 rounded px-1 hover:text-fg focus-visible:outline-2 focus-visible:outline-cyan",
          (isAsc || isDesc) && "text-fg",
        )}
      >
        {label}
        <Icon className="size-3" aria-hidden="true" />
      </button>
    </TH>
  );
}

function Row({ r, onOpen }: { r: ResponseListRow; onOpen: (id: string) => void }) {
  return (
    <TR
      tabIndex={0}
      aria-label={`Response from ${fmtDateTime(r.receivedAt)}, ${r.city ?? "unknown city"}. Press Enter to open.`}
      onClick={() => onOpen(r.id)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen(r.id);
        }
      }}
      className="cursor-pointer transition-colors hover:bg-tint/[0.04] focus-visible:bg-tint/[0.06] light:hover:bg-tint/[0.05] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-cyan"
    >
      <TD className="num text-xs text-fg">{fmtDateTime(r.receivedAt)}</TD>
      <TD className="text-fg">{r.src}</TD>
      <TD className="text-muted">{r.design}</TD>
      <TD className="text-fg">{r.city ?? "—"}</TD>
      <TD className="text-muted">{r.age ?? "—"}</TD>
      <TD>{r.owner ? <Badge tone="cyan">Owner</Badge> : <span className="text-muted">No</span>}</TD>
      <TD className="text-fg">{r.budget ?? "—"}</TD>
      <TD>{r.sellAnswer ? <Badge tone={sellTone[r.sellAnswer]}>{SELL_ANSWER_LABEL[r.sellAnswer]}</Badge> : <span className="text-muted">—</span>}</TD>
      <TD title={r.consentAt ? `Consent ticked ${fmtDateTime(r.consentAt)}` : undefined}>
        {r.consent ? <Badge tone="yes">Given</Badge> : <span className="text-muted">No</span>}
      </TD>
      <TD>{r.hasContact ? <Badge tone="gold">Left details</Badge> : <span className="text-muted">None</span>}</TD>
      <TD className="num text-xs text-muted">{fmtDuration(r.durationSec)}</TD>
      <TD>
        <FlagChips flags={r.flags} isDemo={r.isDemo} />
      </TD>
    </TR>
  );
}

export function ResponsesPage() {
  const p = usePagedResponses();
  const [openId, setOpenId] = useState<string | null>(null);
  const rows = p.data?.rows ?? [];

  return (
    <Card className="p-3 sm:p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <SearchBox value={p.search} onChange={p.setSearch} placeholder="Search city, brand or source" />
        <label className="flex items-center gap-2 text-xs text-muted">
          Sort
          <Select value={p.sort} onChange={(e) => p.setSort(e.target.value as ResponseSort)} className="w-44">
            {SORT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </label>
      </div>

      {p.isBlockingError ? (
        <TableMessage kind="error" message={p.error?.message} onRetry={p.retry} />
      ) : p.isLoading ? (
        <TableSkeleton />
      ) : rows.length === 0 ? (
        <TableMessage kind="empty" message={p.q ? `Nothing found for “${p.q}”.` : undefined} />
      ) : (
        <>
          <TableScroll tabIndex={0} aria-label="Responses table (scrolls sideways)" className={cn("transition-opacity", (p.isRefreshing || p.isStale) && "opacity-55")}>
            <Table className="min-w-[1140px]">
              <caption className="sr-only">Completed responses. Select a row to see every answer.</caption>
              <THead>
                <tr>
                  <SortHeader label="Received" sort={p.sort} onSort={p.setSort} asc="received_asc" desc="received_desc" />
                  <SortHeader label="Source" sort={p.sort} onSort={p.setSort} asc="src" />
                  <TH>Design</TH>
                  <SortHeader label="City" sort={p.sort} onSort={p.setSort} asc="city" />
                  <TH>Age</TH>
                  <TH>Owner?</TH>
                  <SortHeader label="Budget" sort={p.sort} onSort={p.setSort} asc="budget" />
                  <TH>Sell answer</TH>
                  <TH>Consent</TH>
                  <TH>Contact</TH>
                  <SortHeader label="Time" sort={p.sort} onSort={p.setSort} asc="duration_asc" desc="duration_desc" />
                  <TH>Quality</TH>
                </tr>
              </THead>
              <tbody>
                {rows.map((r) => (
                  <Row key={r.id} r={r} onOpen={setOpenId} />
                ))}
              </tbody>
            </Table>
          </TableScroll>
          <Pagination page={p.page} pageCount={p.pageCount} total={p.total} pageSize={PAGE_SIZE} onPage={p.setPage} busy={p.isRefreshing && p.isStale} />
        </>
      )}

      <ResponseDrawer id={openId} onClose={() => setOpenId(null)} />
    </Card>
  );
}
