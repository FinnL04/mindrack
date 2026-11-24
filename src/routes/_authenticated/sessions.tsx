import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { format, startOfDay } from "date-fns";
import { de } from "date-fns/locale";
import { ArrowLeft, History } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAppData } from "@/lib/mindtrack/store";
import { CATEGORIES } from "@/lib/mindtrack/categories";
import { formatDuration } from "@/lib/mindtrack/format";
import { totalMs } from "@/lib/mindtrack/stats";
import { Card, EmptyState, PageHeader } from "@/components/mt/primitives";
import { SessionRow } from "@/components/mt/SessionRow";
import { SessionDetailDialog } from "@/components/mt/SessionDetailDialog";
import type { CategoryId, Session } from "@/lib/mindtrack/types";

export const Route = createFileRoute("/_authenticated/sessions")({
  head: () => ({
    meta: [
      { title: "Alle Sessions – MindTrack" },
      { name: "description", content: "Alle erfassten Lernsessions nach Tagen sortiert – bearbeiten oder löschen." },
      { property: "og:title", content: "Alle Sessions – MindTrack" },
      { property: "og:description", content: "Alle erfassten Lernsessions nach Tagen sortiert – bearbeiten oder löschen." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: SessionsPage,
});

const PAGE = 60;

function SessionsPage() {
  const data = useAppData();
  const [filter, setFilter] = useState<CategoryId | "all">("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const [limit, setLimit] = useState(PAGE);

  const filtered = useMemo(
    () => data.sessions.filter((s) => filter === "all" || s.category === filter).sort((a, b) => b.startedAt - a.startedAt),
    [data.sessions, filter],
  );

  const groups = useMemo(() => {
    const out: { day: number; items: Session[] }[] = [];
    for (const s of filtered.slice(0, limit)) {
      const day = startOfDay(new Date(s.startedAt)).getTime();
      const last = out[out.length - 1];
      if (last && last.day === day) last.items.push(s);
      else out.push({ day, items: [s] });
    }
    return out;
  }, [filtered, limit]);

  return (
    <div>
      <Link to="/" className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Dashboard
      </Link>
      <PageHeader title="Alle Sessions" subtitle={`${filtered.length} Sessions · ${formatDuration(totalMs(filtered), { short: true })}`} />

      <div className="-mx-1 mb-6 flex gap-2 overflow-x-auto px-1 pb-1">
        {[{ id: "all" as const, label: "Alle" }, ...CATEGORIES].map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => {
              setFilter(c.id);
              setLimit(PAGE);
            }}
            className={cn(
              "shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors",
              filter === c.id ? "border-primary bg-accent text-foreground" : "border-border text-muted-foreground hover:text-foreground",
            )}
          >
            {c.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon={<History className="size-6" />} title="Keine Sessions" text="Hier erscheinen alle abgeschlossenen Sessions." />
      ) : (
        <div className="space-y-6">
          {groups.map((g) => (
            <div key={g.day}>
              <div className="mb-2 flex items-baseline justify-between px-1">
                <p className="text-sm font-semibold text-foreground">{format(new Date(g.day), "EEEE, d. MMMM yyyy", { locale: de })}</p>
                <p className="text-xs tabular text-muted-foreground">{formatDuration(totalMs(g.items), { short: true })}</p>
              </div>
              <Card className="p-2">
                {g.items.map((s) => (
                  <SessionRow key={s.id} session={s} onClick={() => setOpenId(s.id)} />
                ))}
              </Card>
            </div>
          ))}
          {filtered.length > limit && (
            <button type="button" onClick={() => setLimit((l) => l + PAGE)} className="w-full rounded-2xl border border-border py-3 text-sm font-semibold text-muted-foreground hover:bg-surface-2">
              Mehr laden
            </button>
          )}
        </div>
      )}

      <SessionDetailDialog sessionId={openId} onClose={() => setOpenId(null)} />
    </div>
  );
}
