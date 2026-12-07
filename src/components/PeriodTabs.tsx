import { PERIOD_LABELS, type PeriodFilter } from "@/lib/period-utils";

export function PeriodTabs({ value, onChange }: { value: PeriodFilter; onChange: (p: PeriodFilter) => void }) {
  return (
    <div className="grid grid-cols-4 gap-1 rounded-lg bg-secondary p-1">
      {(Object.keys(PERIOD_LABELS) as PeriodFilter[]).map((p) => (
        <button key={p} onClick={() => onChange(p)} className={`rounded-md py-1.5 text-sm font-medium ${value === p ? "bg-card shadow-xs" : "text-muted-foreground"}`}>
          {PERIOD_LABELS[p]}
        </button>
      ))}
    </div>
  );
}
