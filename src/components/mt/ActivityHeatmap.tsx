import { useMemo, useRef, useState } from "react";
import { format, isSameDay } from "date-fns";
import { de } from "date-fns/locale";
import { Flame, CalendarCheck, Trophy } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAppData } from "@/lib/mindtrack/store";
import { getCategory } from "@/lib/mindtrack/categories";
import { formatDuration, formatNumber } from "@/lib/mindtrack/format";
import { aggregateDays, buildGrid, heatStats, rangeStart, type HeatDay, type HeatRange } from "@/lib/mindtrack/heatmap";
import { Card, SectionTitle } from "./primitives";

const RANGES: { id: HeatRange; label: string }[] = [
  { id: "3m", label: "3 Monate" },
  { id: "6m", label: "6 Monate" },
  { id: "12m", label: "12 Monate" },
  { id: "all", label: "Gesamt" },
];
const LEVEL_BG = ["var(--surface-2)", "color-mix(in oklab, var(--primary) 30%, var(--surface-2))", "color-mix(in oklab, var(--primary) 55%, var(--surface-2))", "color-mix(in oklab, var(--primary) 80%, var(--surface-2))", "var(--primary-glow)"];
const DAY_LABELS = ["Mo", "", "Mi", "", "Fr", "", "So"];
const CELL = 13,
  GAP = 3;
export function ActivityHeatmap() {
  const data = useAppData();
  const [range, setRange] = useState<HeatRange>("12m");
  const [hover, setHover] = useState<{ day: HeatDay; x: number; y: number } | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const today = new Date();
  const todayKey = today.toDateString();

  const { grid, stats, months } = useMemo(() => {
    const t = new Date();
    const days = aggregateDays(data.sessions);
    const start = rangeStart(range, t, days);
    const grid = buildGrid(days, start, t);
    const months: { col: number; label: string }[] = [];
    let last = -1;
    grid.forEach((col, i) => {
      const first = col.find((d) => d && new Date(d.date).getDate() <= 7) ?? null;
      if (!first) return;
      const m = new Date(first.date).getMonth();
      if (m !== last) {
        months.push({ col: i, label: format(new Date(first.date), "MMM", { locale: de }) });
        last = m;
      }
    });
    return { grid, stats: heatStats(days, start, t), months };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.sessions, range, todayKey]);

  function show(day: HeatDay, el: HTMLElement) {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const a = el.getBoundingClientRect(),
      b = wrap.getBoundingClientRect();
    setHover({ day, x: a.left - b.left + a.width / 2, y: a.top - b.top });
  }

  return (
    <Card>
      <SectionTitle
        action={
          <div className="inline-flex rounded-xl bg-surface p-0.5">
            {RANGES.map((r) => (
              <button key={r.id} type="button" onClick={() => { setRange(r.id); setHover(null); }} className={cn("rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors", range === r.id ? "bg-surface-2 text-foreground" : "text-muted-foreground hover:text-foreground")}>
                {r.label}
              </button>
            ))}
          </div>
        }
      >
        Aktivität
      </SectionTitle>
      <div className="mb-5 grid grid-cols-3 gap-3">
        <MiniStat icon={<CalendarCheck className="size-4" />} label="Aktive Tage" value={formatNumber(stats.activeDays)} />
        <MiniStat icon={<Flame className="size-4" />} label="Aktuelle Serie" value={`${stats.current} ${stats.current === 1 ? "Tag" : "Tage"}`} />
        <MiniStat icon={<Trophy className="size-4" />} label="Längste Serie" value={`${stats.longest} ${stats.longest === 1 ? "Tag" : "Tage"}`} />
      </div>
      <div ref={wrapRef} className="relative" onMouseLeave={() => setHover(null)}>
        {/* Full width on phones: columns flex-shrink so the whole range fits without scrolling. */}
        <div className="pb-2">
          <div className="flex justify-center gap-2">
            <div className="flex flex-col pt-5 text-[10px] text-muted-foreground" style={{ gap: GAP }}>
              {DAY_LABELS.map((l, i) => (
                <span key={i} style={{ height: CELL, lineHeight: `${CELL}px` }}>{l}</span>
              ))}
            </div>
            <div className="min-w-0 flex-1 max-w-[720px]">
              <div className="relative h-5 text-[10px] text-muted-foreground">
                {months.map((m) => (
                  <span key={`${m.col}-${m.label}`} className="absolute top-0" style={{ left: `${(m.col / Math.max(1, grid.length - 1)) * 100}%` }}>{m.label}</span>
                ))}
              </div>
              <div className="flex" style={{ gap: GAP }} role="grid" aria-label="Aktivitätskalender">
                {grid.map((col, i) => (
                  <div key={i} className="flex min-w-0 flex-1 flex-col" style={{ gap: GAP }}>
                    {col.map((d, j) =>
                      d ? (
                        <button
                          key={j}
                          type="button"
                          aria-label={`${format(new Date(d.date), "EEEE, d. MMMM yyyy", { locale: de })}: ${d.totalMs ? formatDuration(d.totalMs) : "keine Aktivität"}`}
                          onMouseEnter={(e) => show(d, e.currentTarget)}
                          onFocus={(e) => show(d, e.currentTarget)}
                          onClick={(e) => show(d, e.currentTarget)}
                          className={cn("aspect-square w-full rounded-[3px] transition-transform hover:scale-125", isSameDay(new Date(d.date), today) && "ring-2 ring-foreground/70 ring-offset-1 ring-offset-card")}
                          style={{ backgroundColor: LEVEL_BG[d.level] }}
                        />
                      ) : (
                        <span key={j} className="aspect-square w-full" />
                      ),
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
        {hover && <DayTip day={hover.day} x={hover.x} y={hover.y} width={wrapRef.current?.clientWidth ?? 0} />}
      </div>
      <div className="mt-3 flex items-center justify-end gap-1.5 text-[10px] text-muted-foreground">
        Weniger
        {LEVEL_BG.map((c, i) => (
          <span key={i} className="rounded-[3px]" style={{ width: 11, height: 11, backgroundColor: c }} />
        ))}
        Mehr
      </div>
    </Card>
  );
}

function MiniStat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-surface p-3">
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><span className="text-primary-glow">{icon}</span>{label}</p>
      <p className="mt-1 font-display text-lg font-semibold tabular text-foreground">{value}</p>
    </div>
  );
}

function DayTip({ day, x, y, width }: { day: HeatDay; x: number; y: number; width: number }) {
  const W = 220;
  const left = Math.max(0, Math.min(width - W, x - W / 2));
  const cats = Object.entries(day.byCategory).filter(([, ms]) => ms > 0).sort((a, b) => b[1] - a[1]);
  return (
    <div className="pointer-events-none absolute z-20 rounded-xl border border-border bg-popover p-3 text-xs shadow-glow" style={{ left, top: y - 8, width: W, transform: "translateY(-100%)" }}>
      <p className="mb-1.5 font-semibold text-foreground">{format(new Date(day.date), "EEEE, d. MMMM yyyy", { locale: de })}</p>
      {day.totalMs === 0 ? (
        <p className="text-muted-foreground">Keine Aktivität</p>
      ) : (
        <ul className="space-y-0.5 text-muted-foreground">
          <li>Gesamt: <span className="text-foreground">{formatDuration(day.totalMs)}</span></li>
          {cats.map(([id, ms]) => {
            const c = getCategory(id);
            return <li key={id}><span style={{ color: c.colorVar }}>{c.emoji ? `${c.emoji} ` : ""}{c.label}</span>: <span className="text-foreground">{formatDuration(ms)}</span></li>;
          })}
          <li>Sessions: <span className="text-foreground">{day.sessions}</span></li>
          {day.pages > 0 && <li>Gelesene Seiten: <span className="text-foreground">{day.pages}</span></li>}
        </ul>
      )}
    </div>
  );
}
