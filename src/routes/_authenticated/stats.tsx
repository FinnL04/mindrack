import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { format } from "date-fns";
import { de } from "date-fns/locale";
import { ChevronLeft, ChevronRight, Flame } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useAppData } from "@/lib/mindtrack/store";
import { getCategory } from "@/lib/mindtrack/categories";
import { formatDuration, formatHours, formatNumber } from "@/lib/mindtrack/format";
import {
  activeDayKeys,
  booksCompletedIn,
  byCategory,
  dailyBuckets,
  daysInMonth,
  elapsedDays,
  inRange,
  monthlyBuckets,
  percentChange,
  periodRange,
  streaks,
  topCategory,
  totalMs,
  totalPages,
  type Period,
} from "@/lib/mindtrack/stats";
import { Card, Delta, PageHeader, SectionTitle, Stat } from "@/components/mt/primitives";
import { ActivityHeatmap } from "@/components/mt/ActivityHeatmap";
import { CategoryBreakdown } from "@/components/mt/CategoryBreakdown";
import { CategoryDonut, CategoryLegend, StackedBars } from "@/components/mt/Charts";

export const Route = createFileRoute("/_authenticated/stats")({
  head: () => ({
    meta: [
      { title: "Statistiken – MindTrack" },
      { name: "description", content: "Analysiere deine investierte Zeit nach Woche, Monat, Jahr und gesamt." },
      { property: "og:title", content: "Statistiken – MindTrack" },
      { property: "og:description", content: "Analysiere deine investierte Zeit nach Woche, Monat, Jahr und gesamt." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: StatsPage,
});

const PERIODS: { id: Period; label: string }[] = [
  { id: "week", label: "Woche" },
  { id: "month", label: "Monat" },
  { id: "year", label: "Jahr" },
  { id: "all", label: "Gesamt" },
];

function rangeLabel(period: Period, start: number, end: number) {
  const s = new Date(start);
  if (period === "week") return `${format(s, "d. MMM", { locale: de })} – ${format(new Date(end - 1), "d. MMM yyyy", { locale: de })}`;
  if (period === "month") return format(s, "MMMM yyyy", { locale: de });
  if (period === "year") return format(s, "yyyy");
  return "Seit Beginn";
}

function StatsPage() {
  const [period, setPeriod] = useState<Period>("week");
  const [offset, setOffset] = useState(0);

  return (
    <div>
      <PageHeader title="Statistiken" subtitle="Wie viel du in dich investiert hast." />
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex rounded-2xl bg-card p-1">
          {PERIODS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setPeriod(p.id);
                setOffset(0);
              }}
              className={cn(
                "rounded-xl px-4 py-2 text-sm font-semibold transition-colors",
                period === p.id ? "bg-surface-2 text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {p.label}
            </button>
          ))}
        </div>
        {period !== "all" && <PeriodNav period={period} offset={offset} setOffset={setOffset} />}
      </div>
      {period === "week" && <WeekStats offset={offset} />}
      {period === "month" && <MonthStats offset={offset} />}
      {period === "year" && <YearStats offset={offset} />}
      {period === "all" && <AllStats />}
      <div className="mt-6">
        <ActivityHeatmap />
      </div>
    </div>
  );
}

function PeriodNav({ period, offset, setOffset }: { period: Period; offset: number; setOffset: (n: number) => void }) {
  const r = periodRange(period, new Date(), offset);
  return (
    <div className="flex items-center gap-2">
      <Button variant="soft" size="icon" onClick={() => setOffset(offset - 1)} aria-label="Vorheriger Zeitraum">
        <ChevronLeft />
      </Button>
      <span className="min-w-40 text-center text-sm font-semibold text-foreground">{rangeLabel(period, r.start, r.end)}</span>
      <Button variant="soft" size="icon" onClick={() => setOffset(offset + 1)} disabled={offset >= 0} aria-label="Nächster Zeitraum">
        <ChevronRight />
      </Button>
    </div>
  );
}

function usePeriod(period: Period, offset: number) {
  const data = useAppData();
  return useMemo(() => {
    const now = new Date();
    const range = periodRange(period, now, offset);
    const prevRange = periodRange(period, now, offset - 1);
    const sessions = inRange(data.sessions, range);
    const prev = inRange(data.sessions, prevRange);
    const total = totalMs(sessions);
    return { now, range, sessions, prev, total, delta: percentChange(total, totalMs(prev)), byCat: byCategory(sessions), pages: totalPages(sessions), books: data.books };
  }, [data.sessions, data.books, period, offset]);
}

function TopCat({ id }: { id: ReturnType<typeof topCategory> }) {
  if (!id) return <>–</>;
  const c = getCategory(id);
  return <span style={{ color: c.colorVar }}>{c.label}</span>;
}

function CategoryCard({ byCat }: { byCat: ReturnType<typeof byCategory> }) {
  return (
    <Card>
      <SectionTitle>Zeit pro Kategorie</SectionTitle>
      <div className="flex flex-col items-center gap-6 sm:flex-row">
        <CategoryDonut values={byCat} />
        <div className="w-full flex-1">
          <CategoryBreakdown values={byCat} />
        </div>
      </div>
    </Card>
  );
}

function WeekStats({ offset }: { offset: number }) {
  const p = usePeriod("week", offset);
  const days = dailyBuckets(p.sessions, p.range.start, 7, "weekday");
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Lernzeit" value={formatDuration(p.total, { short: true })} hint={<Delta value={p.delta} suffix="Vorwoche" />} />
        <Stat label="Sessions" value={formatNumber(p.sessions.length)} hint={`Vorwoche: ${p.prev.length}`} />
        <Stat label="Gelesene Seiten" value={formatNumber(p.pages)} hint={`Vorwoche: ${formatNumber(totalPages(p.prev))}`} />
        <Stat label="Aktivste Kategorie" value={<TopCat id={topCategory(p.sessions)} />} />
      </div>
      <Card>
        <SectionTitle action={<CategoryLegend values={p.byCat} />}>Lernzeit pro Wochentag</SectionTitle>
        <StackedBars data={days} unit="min" height={260} />
      </Card>
      <CategoryCard byCat={p.byCat} />
    </div>
  );
}

function MonthStats({ offset }: { offset: number }) {
  const p = usePeriod("month", offset);
  const nDays = daysInMonth(p.range.start);
  const days = dailyBuckets(p.sessions, p.range.start, nDays, "dayOfMonth");
  const passed = elapsedDays(p.range, p.now);
  const avg = passed > 0 ? p.total / passed : 0;
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat label="Lernzeit im Monat" value={formatDuration(p.total, { short: true })} hint={<Delta value={p.delta} suffix="Vormonat" />} />
        <Stat label="Ø pro Tag" value={formatDuration(avg, { short: true })} hint={`über ${passed} ${passed === 1 ? "Tag" : "Tage"}`} />
        <Stat label="Aktivste Kategorie" value={<TopCat id={topCategory(p.sessions)} />} />
        <Stat label="Sessions" value={formatNumber(p.sessions.length)} hint={`Vormonat: ${p.prev.length}`} />
        <Stat label="Gelesene Seiten" value={formatNumber(p.pages)} hint={`Vormonat: ${formatNumber(totalPages(p.prev))}`} />
        <Stat label="Bücher beendet" value={formatNumber(booksCompletedIn(p.books, p.range).length)} />
      </div>
      <Card>
        <SectionTitle action={<CategoryLegend values={p.byCat} />}>Lernzeit pro Tag</SectionTitle>
        <StackedBars data={days} unit="min" height={240} />
      </Card>
      <CategoryCard byCat={p.byCat} />
    </div>
  );
}

function YearStats({ offset }: { offset: number }) {
  const p = usePeriod("year", offset);
  const months = monthlyBuckets(p.sessions, p.range.start);
  const best = months.reduce((a, b) => (b.total > a.total ? b : a), months[0]!);
  const activeMonths = months.filter((m) => m.total > 0).length;
  const books = booksCompletedIn(p.books, p.range);
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat label="Investierte Zeit" value={formatHours(p.total)} hint={<Delta value={p.delta} suffix="Vorjahr" />} />
        <Stat label="Bücher gelesen" value={formatNumber(books.length)} />
        <Stat label="Gelesene Seiten" value={formatNumber(p.pages)} />
        <Stat label="Sessions" value={formatNumber(p.sessions.length)} />
        <Stat label="Bester Monat" value={best.total > 0 ? best.label : "–"} hint={best.total > 0 ? formatDuration(best.total * 3_600_000, { short: true }) : undefined} />
        <Stat label="Ø pro aktivem Monat" value={activeMonths ? formatDuration(p.total / activeMonths, { short: true }) : "–"} />
      </div>
      <Card>
        <SectionTitle action={<CategoryLegend values={p.byCat} />}>Monatliche Entwicklung</SectionTitle>
        <StackedBars data={months} unit="h" height={260} />
      </Card>
      <CategoryCard byCat={p.byCat} />
      {books.length > 0 && (
        <Card>
          <SectionTitle>Abgeschlossene Bücher</SectionTitle>
          <ul className="divide-y divide-border">
            {books.map((b) => (
              <li key={b.id} className="flex justify-between py-2.5 text-sm">
                <span className="font-semibold text-foreground">{b.title}</span>
                <span className="text-muted-foreground">{b.completedAt ? format(new Date(b.completedAt), "d. MMM", { locale: de }) : ""}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

function AllStats() {
  const data = useAppData();
  const s = useMemo(() => {
    const now = new Date();
    const total = totalMs(data.sessions);
    const first = data.sessions.reduce((m, x) => Math.min(m, x.startedAt), Number.POSITIVE_INFINITY);
    return {
      total,
      first: Number.isFinite(first) ? first : null,
      byCat: byCategory(data.sessions),
      pages: totalPages(data.sessions),
      books: data.books.filter((b) => b.status === "completed").length,
      streak: streaks(data.sessions, now),
      activeDays: activeDayKeys(data.sessions).size,
      thisYear: monthlyBuckets(inRange(data.sessions, periodRange("year", now)), periodRange("year", now).start),
    };
  }, [data.sessions, data.books]);

  return (
    <div className="space-y-6">
      <section className="hero-surface p-6 md:p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary-glow">Gesamt investierte Zeit</p>
        <p className="mt-3 font-display text-5xl font-semibold tabular md:text-6xl">{formatHours(s.total)}</p>
        <p className="mt-2 text-sm text-muted-foreground">
          {s.first ? `Seit ${format(new Date(s.first), "d. MMMM yyyy", { locale: de })} · an ${s.activeDays} Tagen aktiv` : "Noch keine Sessions erfasst"}
        </p>
      </section>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Gelesene Bücher" value={formatNumber(s.books)} />
        <Stat label="Gelesene Seiten" value={formatNumber(s.pages)} />
        <Stat label="Sessions" value={formatNumber(data.sessions.length)} />
        <Stat
          label="Serie"
          value={
            <span className="inline-flex items-center gap-1.5">
              <Flame className="size-5 text-cat-lesen" /> {s.streak.current} {s.streak.current === 1 ? "Tag" : "Tage"}
            </span>
          }
          hint={`Längste Serie: ${s.streak.longest} ${s.streak.longest === 1 ? "Tag" : "Tage"}`}
        />
      </div>
      <CategoryCard byCat={s.byCat} />
      <Card>
        <SectionTitle action={<CategoryLegend values={s.byCat} />}>Dieses Jahr</SectionTitle>
        <StackedBars data={s.thisYear} unit="h" height={220} />
      </Card>
    </div>
  );
}
