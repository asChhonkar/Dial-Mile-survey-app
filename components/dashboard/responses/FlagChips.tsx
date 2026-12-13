import { Badge } from "@/components/ui/badge";
import type { QualityFlag } from "@/lib/analytics/types";

const FLAG_LABEL: Record<QualityFlag, { label: string; title: string }> = {
  speeder: { label: "Speeder", title: "Finished in under 45 seconds" },
  dup_ip: { label: "Dup IP", title: "More than 3 responses from one IP on the same day" },
};

/** Quality flags are shown, never auto-deleted (LOCAL-BUILD-PLAN.md §7.4). */
export function FlagChips({ flags, isDemo }: { flags: QualityFlag[]; isDemo?: boolean }) {
  if (!flags.length && !isDemo) return <span className="text-muted">—</span>;
  return (
    <span className="inline-flex flex-wrap gap-1">
      {flags.map((f) => (
        <Badge key={f} tone="maybe" title={FLAG_LABEL[f]?.title}>
          {FLAG_LABEL[f]?.label ?? f}
        </Badge>
      ))}
      {isDemo ? <Badge tone="neutral">Demo</Badge> : null}
    </span>
  );
}
