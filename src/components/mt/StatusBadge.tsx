import { cn } from "@/lib/utils";
import type { BookStatus } from "@/lib/mindtrack/types";

export const STATUS_LABEL: Record<BookStatus, string> = {
  not_started: "Noch nicht begonnen",
  reading: "Wird gelesen",
  completed: "Abgeschlossen",
};

export function StatusBadge({ status }: { status: BookStatus }) {
  return (
    <span
      className={cn(
        "rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
        status === "completed" && "bg-success/15 text-success",
        status === "reading" && "bg-cat-lesen/15 text-cat-lesen",
        status === "not_started" && "bg-surface-2 text-muted-foreground",
      )}
    >
      {STATUS_LABEL[status]}
    </span>
  );
}
