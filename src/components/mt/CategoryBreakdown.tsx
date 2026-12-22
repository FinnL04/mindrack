import { CATEGORIES } from "@/lib/mindtrack/categories";
import { formatDuration } from "@/lib/mindtrack/format";
import type { CategoryId } from "@/lib/mindtrack/types";
import { CategoryIcon, ProgressBar } from "./primitives";

export function CategoryBreakdown({ values }: { values: Record<CategoryId, number> }) {
  const list = CATEGORIES.filter((c) => (values[c.id] ?? 0) > 0);
  const total = list.reduce((s, c) => s + (values[c.id] ?? 0), 0);
  if (list.length === 0) return <p className="rounded-2xl border border-dashed border-border p-5 text-center text-sm text-muted-foreground">In diesem Zeitraum noch keine Kategorien genutzt.</p>;
  return (
    <ul className="space-y-4">
      {list.map((c) => {
        const ms = values[c.id] ?? 0;
        const pct = total > 0 ? Math.round((ms / total) * 100) : 0;
        return (
          <li key={c.id} className="flex items-center gap-3">
            <CategoryIcon id={c.id} />
            <div className="min-w-0 flex-1">
              <div className="mb-1.5 flex items-baseline justify-between gap-2">
                <span className="text-sm font-semibold text-foreground">{c.label}</span>
                <span className="text-sm tabular text-foreground">
                  {formatDuration(ms, { short: true })}
                  <span className="ml-2 text-xs text-muted-foreground">{pct} %</span>
                </span>
              </div>
              <ProgressBar value={pct} color={c.colorVar} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
