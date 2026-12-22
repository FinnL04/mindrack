import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { format, startOfMonth, startOfWeek, startOfYear } from "date-fns";
import { de } from "date-fns/locale";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowRight, ChevronRight, History, Settings2, Sparkles, Star, Target, TrendingDown, TrendingUp, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { actions, useAppData } from "@/lib/mindtrack/store";
import { getCategory } from "@/lib/mindtrack/categories";
import { formatDuration } from "@/lib/mindtrack/format";
import { goalSuccessRate, levelFromXp, periodStarts, progressChart, progressDelta, totalProgressPercent, totalXp } from "@/lib/mindtrack/progress";
import { Card, CategoryIcon, EmptyState, PageHeader, ProgressBar, SectionTitle, Stat } from "@/components/mt/primitives";
import { cn } from "@/lib/utils";
import type { ProgressEvent } from "@/lib/mindtrack/types";

export const Route = createFileRoute("/_authenticated/progress/")({
  head: () => ({
    meta: [
      { title: "Personal Progress – MindTrack" },
      { name: "description", content: "Dein persönlicher Fortschritt, XP, Level und eine nachvollziehbare Historie aller Veränderungen." },
      { property: "og:title", content: "Personal Progress – MindTrack" },
      { property: "og:description", content: "Dein persönlicher Fortschritt, XP, Level und eine nachvollziehbare Historie aller Veränderungen." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ProgressPage,
});

const percent = new Intl.NumberFormat("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 2 });
const integer = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 0 });
const signed = (value: number) => `${value > 0 ? "+" : value < 0 ? "−" : ""}${percent.format(Math.abs(value))} %`;
type ProgressPeriod = "week" | "month" | "year" | "all";
const PROGRESS_PERIODS: { id: ProgressPeriod; label: string }[] = [
  { id: "week", label: "Woche" },
  { id: "month", label: "Monat" },
  { id: "year", label: "Jahr" },
  { id: "all", label: "Gesamt" },
];

function progressPeriodRange(period: ProgressPeriod, now: Date, createdAt: number): { start: number; end: number } {
  const end = now.getTime() + 1;
  if (period === "week") return { start: startOfWeek(now, { weekStartsOn: 1 }).getTime(), end };
  if (period === "month") return { start: startOfMonth(now).getTime(), end };
  if (period === "year") return { start: startOfYear(now).getTime(), end };
  return { start: Math.min(createdAt, now.getTime()), end };
}

function ProgressTooltip({ active, payload, label }: { active?: boolean; payload?: Array<{ value: number }>; label?: string }) {
  if (!active || !payload?.length) return null;
  return <div className="rounded-xl border border-border bg-popover px-3 py-2 text-xs shadow-lg"><p className="text-muted-foreground">{label}</p><p className="mt-1 font-semibold tabular text-foreground">{percent.format(payload[0]?.value ?? 0)} %</p></div>;
}

function ProgressPage() {
  const data = useAppData();
  const [days, setDays] = useState(30);
  const [statsPeriod, setStatsPeriod] = useState<ProgressPeriod>("month");
  const [showAll, setShowAll] = useState(false);
  useEffect(() => { actions.syncProgress(); }, []);

  const summary = useMemo(() => {
    const now = new Date();
    const starts = periodStarts(now);
    const events = data.progress.events;
    const xp = totalXp(events);
    return {
      now,
      total: totalProgressPercent(events),
      level: levelFromXp(xp, data.progress.settings),
      week: progressDelta(events, starts.week, now.getTime() + 1),
      month: progressDelta(events, starts.month, now.getTime() + 1),
      year: progressDelta(events, starts.year, now.getTime() + 1),
      goals: goalSuccessRate(events),
    };
  }, [data.progress.events, data.progress.settings]);
  const chart = useMemo(() => progressChart(data.progress.events, summary.now, days), [data.progress.events, summary.now, days]);
  const events = useMemo(() => [...data.progress.events].sort((a, b) => b.occurredAt - a.occurredAt), [data.progress.events]);
  const periodStats = useMemo(() => {
    const range = progressPeriodRange(statsPeriod, summary.now, data.profile.createdAt);
    const periodEvents = data.progress.events.filter((event) => event.occurredAt >= range.start && event.occurredAt < range.end);
    const periodSessions = data.sessions.filter((session) => session.startedAt >= range.start && session.startedAt < range.end);
    const categoryIds = new Set<string>([
      ...periodSessions.map((session) => session.category),
      ...periodEvents.flatMap((event) => event.category ? [event.category] : []),
    ]);
    const categories = [...categoryIds].map((id) => {
      const sessions = periodSessions.filter((session) => session.category === id);
      const events = periodEvents.filter((event) => event.category === id);
      return {
        id,
        progress: events.reduce((sum, event) => sum + event.progressPercent, 0),
        xp: events.reduce((sum, event) => sum + event.xp, 0),
        sessions: sessions.length,
        durationMs: sessions.reduce((sum, session) => sum + session.durationMs, 0),
      };
    }).sort((a, b) => b.progress - a.progress || b.xp - a.xp);
    return {
      progress: periodEvents.reduce((sum, event) => sum + event.progressPercent, 0),
      xp: periodEvents.reduce((sum, event) => sum + event.xp, 0),
      sessions: periodSessions.length,
      durationMs: periodSessions.reduce((sum, session) => sum + session.durationMs, 0),
      activeDays: new Set(periodSessions.map((session) => new Date(session.startedAt).toDateString())).size,
      goals: goalSuccessRate(periodEvents),
      categories,
    };
  }, [data.profile.createdAt, data.progress.events, data.sessions, statsPeriod, summary.now]);
  const positiveProgressTotal = Math.max(0, periodStats.categories.reduce((sum, category) => sum + Math.max(0, category.progress), 0));
  const overallDelta = summary.total;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Personal Progress"
        subtitle="Dein langfristiger Fortschritt – nachvollziehbar und unabhängig von deinem Level."
        action={<Button asChild variant="soft"><Link to="/progress/settings"><Settings2 /> <span className="hidden sm:inline">Progress </span>Settings</Link></Button>}
      />

      <section className="hero-surface animate-fade-up relative overflow-hidden p-5 sm:p-7">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-4">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-primary-glow"><Star className="size-4" /> Personal Progress</p>
            <p className="mt-4 font-display text-5xl font-semibold tabular text-foreground sm:text-6xl">
              {percent.format(summary.total)}
              <span className="ml-1 text-2xl font-semibold text-muted-foreground sm:text-3xl">%</span>
            </p>
            <p className={cn("mt-3 flex items-center gap-1.5 text-sm font-semibold", overallDelta >= 0 ? "text-success" : "text-destructive")}>
              {overallDelta >= 0 ? <TrendingUp className="size-4" /> : <TrendingDown className="size-4" />}
              {signed(overallDelta)} <span className="font-normal text-muted-foreground">seit Beginn</span>
            </p>
          </div>
          <div className="flex size-12 items-center justify-center rounded-2xl bg-primary/15 text-primary-glow sm:size-16"><Sparkles className="size-6 sm:size-8" /></div>
        </div>
        <p className="mt-5 max-w-xl text-xs leading-relaxed text-muted-foreground">Startwert: 0 %. Jede gespeicherte Aktivität und Zielabrechnung bleibt als eigener Eintrag erhalten.</p>
      </section>

      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        <Stat label="Diese Woche" value={<span className={summary.week >= 0 ? "text-success" : "text-destructive"}>{signed(summary.week)}</span>} />
        <Stat label="Dieser Monat" value={<span className={summary.month >= 0 ? "text-success" : "text-destructive"}>{signed(summary.month)}</span>} />
        <Stat label="Dieses Jahr" value={<span className={summary.year >= 0 ? "text-success" : "text-destructive"}>{signed(summary.year)}</span>} />
      </div>

      <Card className="animate-fade-up">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Aktuelles Level</p>
            <p className="mt-1 font-display text-3xl font-semibold text-foreground">Level {summary.level.level}</p>
            <p className="mt-1 text-sm text-muted-foreground">{integer.format(summary.level.totalXp)} XP insgesamt</p>
          </div>
          <div className="flex size-12 items-center justify-center rounded-2xl bg-primary/15 text-primary-glow"><Trophy className="size-6" /></div>
        </div>
        <div className="mt-5 flex items-end justify-between gap-3 text-sm">
          <span className="font-semibold tabular text-foreground">{integer.format(summary.level.currentLevelXp)} / {integer.format(summary.level.nextLevelCost)} XP</span>
          <span className="text-right text-xs text-muted-foreground">Noch {integer.format(summary.level.xpToNext)} XP</span>
        </div>
        <ProgressBar value={summary.level.percent} className="mt-2 h-3" />
        <p className="mt-2 text-xs text-muted-foreground">Deine XP bleiben über Wochen-, Monats- und Jahreswechsel erhalten. Verfehlte Ziele ziehen keine XP ab.</p>
      </Card>

      <Card>
        <SectionTitle action={<Link to="/goals" className="inline-flex items-center gap-1 text-sm font-semibold text-primary-glow hover:underline">Ziele verwalten <ArrowRight className="size-4" /></Link>}>Zielbilanz</SectionTitle>
        <div className="grid grid-cols-3 gap-2 text-center sm:gap-4">
          <div className="rounded-2xl bg-surface-2 p-3"><p className="font-display text-2xl font-semibold text-success">{summary.goals.achieved}</p><p className="mt-1 text-xs text-muted-foreground">Erreicht</p></div>
          <div className="rounded-2xl bg-surface-2 p-3"><p className="font-display text-2xl font-semibold text-destructive">{summary.goals.missed}</p><p className="mt-1 text-xs text-muted-foreground">Verfehlt</p></div>
          <div className="rounded-2xl bg-surface-2 p-3"><p className="font-display text-2xl font-semibold text-foreground">{summary.goals.rate == null ? "–" : `${summary.goals.rate} %`}</p><p className="mt-1 text-xs text-muted-foreground">Erfolgsquote</p></div>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">Nur ausdrücklich verbindliche Ziele können Prozent abziehen. Pausierte Zeiträume werden nicht bestraft.</p>
      </Card>

      <Card>
        <SectionTitle>Fortschrittsverlauf</SectionTitle>
        <div className="mb-4 inline-flex max-w-full rounded-xl bg-surface-2 p-1">
          {([7, 30, 365] as const).map((value) => <button key={value} type="button" aria-pressed={days === value} onClick={() => setDays(value)} className={cn("rounded-lg px-3 py-2 text-xs font-semibold", days === value ? "bg-card text-foreground" : "text-muted-foreground")}>{value === 7 ? "Woche" : value === 30 ? "Monat" : "Jahr"}</button>)}
        </div>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chart} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <defs><linearGradient id="progress-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--primary)" stopOpacity={0.35} /><stop offset="100%" stopColor="var(--primary)" stopOpacity={0} /></linearGradient></defs>
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 10 }} interval="preserveStartEnd" minTickGap={35} />
              <YAxis width={44} domain={[0, "auto"]} tickLine={false} axisLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 10 }} tickFormatter={(v: number) => `${v}%`} />
              <Tooltip content={<ProgressTooltip />} />
              <Area type="monotone" dataKey="value" stroke="var(--primary-glow)" strokeWidth={2.5} fill="url(#progress-fill)" isAnimationActive />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card>
        <SectionTitle
          action={<div className="inline-flex max-w-full rounded-xl bg-surface-2 p-1">{PROGRESS_PERIODS.map((period) => <button key={period.id} type="button" aria-pressed={statsPeriod === period.id} onClick={() => setStatsPeriod(period.id)} className={cn("rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors sm:px-3", statsPeriod === period.id ? "bg-card text-foreground" : "text-muted-foreground hover:text-foreground")}>{period.label}</button>)}</div>}
        >
          Progress-Statistiken
        </SectionTitle>
        <p className="mb-4 text-sm text-muted-foreground">Was in diesem Zeitraum wirklich dazugekommen ist – mit einem fairen Vergleich zwischen deinen Kategorien.</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
          <div className="rounded-2xl bg-surface-2 p-3"><p className="text-xs text-muted-foreground">Progress</p><p className={cn("mt-1 text-lg font-semibold tabular", periodStats.progress >= 0 ? "text-success" : "text-destructive")}>{signed(periodStats.progress)}</p><p className="mt-1 text-[11px] text-muted-foreground">Netto im Zeitraum</p></div>
          <div className="rounded-2xl bg-surface-2 p-3"><p className="text-xs text-muted-foreground">XP gesammelt</p><p className="mt-1 text-lg font-semibold tabular text-primary-glow">{periodStats.xp > 0 ? "+" : ""}{integer.format(periodStats.xp)} XP</p><p className="mt-1 text-[11px] text-muted-foreground">aus Aktivitäten und Zielen</p></div>
          <div className="rounded-2xl bg-surface-2 p-3"><p className="text-xs text-muted-foreground">Sessions</p><p className="mt-1 text-lg font-semibold tabular text-foreground">{integer.format(periodStats.sessions)}</p><p className="mt-1 text-[11px] text-muted-foreground">abgeschlossene Einheiten</p></div>
          <div className="rounded-2xl bg-surface-2 p-3"><p className="text-xs text-muted-foreground">Aktive Tage</p><p className="mt-1 text-lg font-semibold tabular text-foreground">{integer.format(periodStats.activeDays)}</p><p className="mt-1 text-[11px] text-muted-foreground">mit mindestens einer Session</p></div>
        </div>
        <div className="mt-5 space-y-3">
          {periodStats.categories.length === 0 ? <p className="rounded-2xl border border-dashed border-border p-5 text-center text-sm text-muted-foreground">In diesem Zeitraum gibt es noch keine Kategorie-Daten.</p> : periodStats.categories.map((category) => {
            const definition = getCategory(category.id);
            const share = positiveProgressTotal > 0 && category.progress > 0 ? category.progress / positiveProgressTotal * 100 : 0;
            return <div key={category.id} className="rounded-2xl bg-surface p-3 sm:p-4">
              <div className="flex items-start gap-3">
                <CategoryIcon id={category.id} size="sm" />
                <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-foreground">{definition.label}</p><p className="mt-0.5 text-xs text-muted-foreground">{category.sessions} {category.sessions === 1 ? "Session" : "Sessions"} · {formatDuration(category.durationMs, { short: true })}</p></div>
                <div className="text-right"><p className={cn("text-sm font-semibold tabular", category.progress >= 0 ? "text-success" : "text-destructive")}>{signed(category.progress)}</p><p className="mt-0.5 text-xs tabular text-muted-foreground">{category.xp > 0 ? "+" : ""}{integer.format(category.xp)} XP</p></div>
              </div>
              {category.progress > 0 ? <div className="mt-3"><div className="mb-1.5 flex items-center justify-between text-[11px] text-muted-foreground"><span>Anteil am Progress-Plus</span><span className="tabular">{percent.format(share)} %</span></div><ProgressBar value={share} color={definition.colorVar} className="h-1.5" /></div> : <p className="mt-3 text-[11px] text-destructive">In diesem Zeitraum ein negativer Beitrag</p>}
            </div>;
          })}
        </div>
      </Card>

      <Card>
        <SectionTitle>Weitere Kennzahlen</SectionTitle>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl bg-surface p-4"><p className="text-xs text-muted-foreground">Investierte Zeit</p><p className="mt-1 font-display text-xl font-semibold tabular text-foreground">{formatDuration(periodStats.durationMs, { short: true })}</p><p className="mt-1 text-xs text-muted-foreground">{PROGRESS_PERIODS.find((period) => period.id === statsPeriod)?.label}</p></div>
          <div className="rounded-2xl bg-surface p-4"><p className="text-xs text-muted-foreground">Ø pro Session</p><p className="mt-1 font-display text-xl font-semibold tabular text-foreground">{periodStats.sessions ? formatDuration(periodStats.durationMs / periodStats.sessions, { short: true }) : "–"}</p><p className="mt-1 text-xs text-muted-foreground">Durchschnittliche Dauer</p></div>
          <div className="rounded-2xl bg-surface p-4"><p className="text-xs text-muted-foreground">Zielquote</p><p className="mt-1 font-display text-xl font-semibold tabular text-foreground">{periodStats.goals.rate == null ? "–" : `${periodStats.goals.rate} %`}</p><p className="mt-1 text-xs text-muted-foreground">{periodStats.goals.achieved} erreicht · {periodStats.goals.missed} verfehlt</p></div>
        </div>
      </Card>

      <section>
        <SectionTitle action={events.length > 12 ? <Button variant="ghost" size="sm" onClick={() => setShowAll((v) => !v)}>{showAll ? "Weniger" : "Alle anzeigen"}<ChevronRight className={cn("transition-transform", showAll && "rotate-90")} /></Button> : undefined}><span className="inline-flex items-center gap-2"><History className="size-4" /> Fortschrittshistorie</span></SectionTitle>
        {events.length === 0 ? <EmptyState icon={<Star className="size-6" />} title="Noch keine Fortschrittseinträge" text="Beende oder nachtrage eine Session. XP und Prozentänderung erscheinen hier automatisch." action={<Button asChild variant="hero"><Link to="/session">Session starten</Link></Button>} /> : <Card className="p-2 sm:p-3">{(showAll ? events : events.slice(0, 12)).map((event) => <HistoryRow key={event.id} event={event} />)}</Card>}
      </section>
    </div>
  );
}

function HistoryRow({ event }: { event: ProgressEvent }) {
  const positive = event.progressPercent >= 0;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-2xl px-2 py-3 hover:bg-surface-2">
      <div className="flex min-w-0 items-center gap-3">
        {event.category ? <CategoryIcon id={event.category} size="sm" /> : <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent text-primary-glow"><Target className="size-4" /></span>}
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-foreground">{event.title}</p>
          <p className="truncate text-xs text-muted-foreground">{format(new Date(event.occurredAt), "d. MMM yyyy · HH:mm", { locale: de })} Uhr{event.category ? ` · ${getCategory(event.category).label}` : ""}</p>
        </div>
      </div>
      <div className="text-right">
        <p className={cn("text-sm font-semibold tabular", positive ? "text-success" : "text-destructive")}>{signed(event.progressPercent)}</p>
        <p className="text-xs tabular text-muted-foreground">{event.xp > 0 ? "+" : event.xp < 0 ? "−" : ""}{integer.format(Math.abs(event.xp))} XP</p>
      </div>
    </div>
  );
}
