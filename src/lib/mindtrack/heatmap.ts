import { addDays, differenceInCalendarDays, startOfDay, startOfWeek } from "date-fns";
import type { Session } from "./types";

/** Minutes per day at which a day reaches level 1, 2, 3, 4 (level 0 = no activity). Change here to retune. */
export const HEATMAP_THRESHOLDS_MIN = [1, 16, 31, 61] as const;

export type HeatRange = "3m" | "6m" | "12m" | "all";

export interface HeatDay {
  /** Local midnight (ms). */
  date: number;
  totalMs: number;
  sessions: number;
  pages: number;
  byCategory: Record<string, number>;
  level: 0 | 1 | 2 | 3 | 4;
}

/** Local calendar day of a session = the day its start falls on in the user's time zone. */
export function dayKey(ms: number): number {
  return startOfDay(new Date(ms)).getTime();
}

export function levelFor(totalMs: number): HeatDay["level"] {
  const min = totalMs / 60_000;
  let level: HeatDay["level"] = 0;
  HEATMAP_THRESHOLDS_MIN.forEach((t, i) => {
    if (min >= t) level = (i + 1) as HeatDay["level"];
  });
  // Any recorded activity under a minute still counts as a little.
  if (level === 0 && totalMs > 0) level = 1;
  return level;
}

/** One pass over all sessions: per-day totals. Only completed sessions with a positive duration count; ids dedupe. */
export function aggregateDays(sessions: Session[]): Map<number, HeatDay> {
  const map = new Map<number, HeatDay>();
  const seen = new Set<string>();
  for (const s of sessions) {
    if (s.status !== "completed" || !(s.durationMs > 0) || seen.has(s.id)) continue;
    seen.add(s.id);
    const key = dayKey(s.startedAt);
    let d = map.get(key);
    if (!d) {
      d = { date: key, totalMs: 0, sessions: 0, pages: 0, byCategory: {}, level: 0 };
      map.set(key, d);
    }
    d.totalMs += s.durationMs;
    d.sessions += 1;
    d.pages += s.pagesRead ?? 0;
    d.byCategory[s.category] = (d.byCategory[s.category] ?? 0) + s.durationMs;
  }
  for (const d of map.values()) d.level = levelFor(d.totalMs);
  return map;
}

export function rangeStart(range: HeatRange, today: Date, days: Map<number, HeatDay>): Date {
  const t = startOfDay(today);
  if (range === "all") {
    const first = Math.min(...days.keys(), t.getTime());
    return new Date(first);
  }
  const months = range === "3m" ? 3 : range === "6m" ? 6 : 12;
  const d = new Date(t);
  d.setMonth(d.getMonth() - months);
  return addDays(d, 1);
}

/** Columns of weeks (Mon–Sun) from start to today; days outside the range are null. */
export function buildGrid(days: Map<number, HeatDay>, start: Date, today: Date): (HeatDay | null)[][] {
  const end = startOfDay(today);
  const from = startOfDay(start);
  const cols: (HeatDay | null)[][] = [];
  let cursor = startOfWeek(from, { weekStartsOn: 1 });
  while (cursor <= end) {
    const col: (HeatDay | null)[] = [];
    for (let i = 0; i < 7; i++) {
      const day = addDays(cursor, i);
      const key = day.getTime();
      col.push(day < from || day > end ? null : (days.get(key) ?? { date: key, totalMs: 0, sessions: 0, pages: 0, byCategory: {}, level: 0 }));
    }
    cols.push(col);
    cursor = addDays(cursor, 7);
  }
  return cols;
}

/** Active days in [start, today]; current streak ends today (or yesterday while today is still empty); longest over all time. */
export function heatStats(days: Map<number, HeatDay>, start: Date, today: Date) {
  const from = startOfDay(start).getTime();
  const to = startOfDay(today).getTime();
  let activeDays = 0;
  for (const k of days.keys()) if (k >= from && k <= to) activeDays++;
  let cursor = startOfDay(today);
  if (!days.has(cursor.getTime())) cursor = addDays(cursor, -1);
  let current = 0;
  while (days.has(cursor.getTime())) {
    current++;
    cursor = addDays(cursor, -1);
  }
  const sorted = [...days.keys()].sort((a, b) => a - b);
  let longest = 0,
    run = 0,
    prev: number | null = null;
  for (const k of sorted) {
    run = prev != null && differenceInCalendarDays(new Date(k), new Date(prev)) === 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = k;
  }
  return { activeDays, current, longest };
}
