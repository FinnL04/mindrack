import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, BookOpen, Play, Sparkles, Target } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAppData } from "@/lib/mindtrack/store";
import { byCategory, dailyBuckets, inRange, percentChange, periodRange, totalMs } from "@/lib/mindtrack/stats";
import { formatDuration, greeting } from "@/lib/mindtrack/format";
import { bookProgress } from "@/lib/mindtrack/logic";
import { Card, Delta, EmptyState, ProgressBar, SectionTitle } from "@/components/mt/primitives";
import { CategoryBreakdown } from "@/components/mt/CategoryBreakdown";
import { CategoryLegend, StackedBars } from "@/components/mt/Charts";
import { SessionRow } from "@/components/mt/SessionRow";
import { SessionDetailDialog } from "@/components/mt/SessionDetailDialog";
import { BookCover } from "@/components/mt/BookCover";

export const Route = createFileRoute("/_authenticated/")({
  head: () => ({
    meta: [
      { title: "Dashboard – MindTrack" },
      { name: "description", content: "Deine Woche auf einen Blick: investierte Lernzeit, Kategorien und letzte Aktivitäten." },
      { property: "og:title", content: "Dashboard – MindTrack" },
      { property: "og:description", content: "Deine Woche auf einen Blick: investierte Lernzeit, Kategorien und letzte Aktivitäten." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const data = useAppData();
  const [openId, setOpenId] = useState<string | null>(null);
  const now = new Date();

  const stats = useMemo(() => {
    const week = periodRange("week", now, 0);
    const prev = periodRange("week", now, -1);
    const thisWeek = inRange(data.sessions, week);
    const lastWeek = inRange(data.sessions, prev);
    const total = totalMs(thisWeek);
    return {
      total,
      delta: percentChange(total, totalMs(lastWeek)),
      byCat: byCategory(thisWeek),
      days: dailyBuckets(thisWeek, week.start, 7, "weekday"),
      count: thisWeek.length,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.sessions]);

  const recent = useMemo(() => [...data.sessions].sort((a, b) => b.startedAt - a.startedAt).slice(0, 6), [data.sessions]);
  const reading = data.books.filter((b) => b.status === "reading").slice(0, 3);
  const goalMs = data.profile.weeklyGoalMinutes * 60_000;
  const goalPct = goalMs > 0 ? Math.round((stats.total / goalMs) * 100) : 0;
  const name = data.profile.name.trim();

  return (
    <div className="space-y-8">
      <section className="animate-fade-up">
        <h1 className="font-display text-3xl font-semibold text-foreground md:text-4xl">
          {greeting(now)}
          {name ? `, ${name}` : ""}!
        </h1>
        <p className="mt-1.5 text-muted-foreground">Jede Minute, die du in dich investierst, bringt dich weiter.</p>
      </section>

      <section className="hero-surface animate-fade-up relative overflow-hidden p-6 md:p-8">
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary-glow">Investiert diese Woche</p>
            <p className="mt-3 font-display text-5xl font-semibold tabular text-foreground md:text-6xl">
              {formatDuration(stats.total, { short: true })}
            </p>
            <p className="mt-3 text-sm">
              <Delta value={stats.delta} suffix="letzter Woche" />
            </p>
          </div>
          <div className="flex flex-col gap-3 md:items-end">
            <Button asChild variant="hero" size="xl">
              <Link to="/session">
                <Play fill="currentColor" /> {data.active ? "Zur laufenden Session" : "Session starten"}
              </Link>
            </Button>
          </div>
        </div>
        {goalMs > 0 && (
          <div className="mt-6 border-t border-border pt-5">
            <div className="mb-2 flex items-center justify-between text-sm">
              <span className="inline-flex items-center gap-2 text-muted-foreground">
                <Target className="size-4" /> Wochenziel {formatDuration(goalMs, { short: true })}
              </span>
              <span className="font-semibold tabular text-foreground">{Math.min(goalPct, 999)} %</span>
            </div>
            <ProgressBar value={goalPct} />
          </div>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <SectionTitle action={<CategoryLegend values={stats.byCat} />}>Wochenübersicht</SectionTitle>
          <StackedBars data={stats.days} unit="min" />
        </Card>
        <Card className="lg:col-span-2">
          <SectionTitle>Kategorien</SectionTitle>
          <CategoryBreakdown values={stats.byCat} />
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <SectionTitle
            action={
              data.sessions.length > 0 && (
                <Link to="/sessions" className="inline-flex items-center gap-1 text-sm font-semibold text-primary-glow hover:underline">
                  Alle anzeigen <ArrowRight className="size-4" />
                </Link>
              )
            }
          >
            Letzte Aktivitäten
          </SectionTitle>
          {recent.length === 0 ? (
            <EmptyState
              icon={<Sparkles className="size-6" />}
              title="Noch keine Sessions"
              text="Starte deine erste Session – ab dann siehst du hier, wie deine investierte Zeit wächst."
              action={
                <Button asChild variant="hero">
                  <Link to="/session">Erste Session starten</Link>
                </Button>
              }
            />
          ) : (
            <Card className="p-2">
              {recent.map((s) => (
                <SessionRow key={s.id} session={s} onClick={() => setOpenId(s.id)} />
              ))}
            </Card>
          )}
        </div>
        <div className="lg:col-span-2">
          <SectionTitle
            action={
              <Link to="/library" className="inline-flex items-center gap-1 text-sm font-semibold text-primary-glow hover:underline">
                Bibliothek <ArrowRight className="size-4" />
              </Link>
            }
          >
            Aktuell am Lesen
          </SectionTitle>
          {reading.length === 0 ? (
            <EmptyState icon={<BookOpen className="size-6" />} title="Kein Buch in Arbeit" text="Füge ein Buch hinzu und verfolge deinen Lesefortschritt Seite für Seite." />
          ) : (
            <div className="space-y-3">
              {reading.map((b) => (
                <Link key={b.id} to="/library/$bookId" params={{ bookId: b.id }} className="card-surface flex items-center gap-4 p-3 transition-colors hover:bg-surface-2">
                  <BookCover book={b} className="w-12 rounded-lg" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-foreground">{b.title}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      Seite {b.currentPage} von {b.totalPages}
                    </p>
                    <ProgressBar value={bookProgress(b)} color="var(--cat-lesen)" className="mt-2 h-1.5" />
                  </div>
                  <span className="text-sm font-semibold tabular text-foreground">{bookProgress(b)} %</span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      <SessionDetailDialog sessionId={openId} onClose={() => setOpenId(null)} />
    </div>
  );
}
