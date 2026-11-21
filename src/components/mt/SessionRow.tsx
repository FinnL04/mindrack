import { format, isToday, isYesterday } from "date-fns";
import { de } from "date-fns/locale";
import { ChevronRight } from "lucide-react";
import { getCategory } from "@/lib/mindtrack/categories";
import { formatDuration } from "@/lib/mindtrack/format";
import type { Session } from "@/lib/mindtrack/types";
import { CategoryIcon } from "./primitives";

export function relativeDay(ms: number) {
  const d = new Date(ms);
  if (isToday(d)) return `Heute, ${format(d, "HH:mm")}`;
  if (isYesterday(d)) return `Gestern, ${format(d, "HH:mm")}`;
  return format(d, "EEE, d. MMM · HH:mm", { locale: de });
}

export function SessionRow({ session, onClick }: { session: Session; onClick: () => void }) {
  const c = getCategory(session.category);
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex w-full items-center gap-3 rounded-2xl px-2 py-2.5 text-left transition-colors hover:bg-surface-2"
    >
      <CategoryIcon id={session.category} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-foreground">{session.title || c.label}</p>
        <p className="truncate text-xs text-muted-foreground">
          {c.label} · {relativeDay(session.startedAt)}
          {session.pagesRead != null ? ` · ${session.pagesRead} Seiten` : ""}
        </p>
      </div>
      <span className="text-sm font-semibold tabular text-foreground">{formatDuration(session.durationMs, { short: true })}</span>
      <ChevronRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
    </button>
  );
}
