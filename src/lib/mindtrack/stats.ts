import {
  addDays,
  addMonths,
  addWeeks,
  addYears,
  differenceInCalendarDays,
  getDaysInMonth,
  startOfDay,
  startOfMonth,
  startOfWeek,
  startOfYear,
} from "date-fns";
import { CATEGORIES } from "./categories";
import type { Book, CategoryId, Session } from "./types";

export type Period = "week" | "month" | "year" | "all";

export interface Range {
  start: number;
  /** Exclusive. */
  end: number;
}

const WEEK_OPTS = { weekStartsOn: 1 as const };

/** Range for a period, shifted by `offset` periods (0 = current, -1 = previous, …). */
export function periodRange(period: Period, ref: Date, offset = 0): Range {
  switch (period) {
    case "week": {
      const s = addWeeks(startOfWeek(ref, WEEK_OPTS), offset);
      return { start: s.getTime(), end: addWeeks(s, 1).getTime() };
    }
    case "month": {
      const s = addMonths(startOfMonth(ref), offset);
      return { start: s.getTime(), end: addMonths(s, 1).getTime() };
    }
    case "year": {
      const s = addYears(startOfYear(ref), offset);
      return { start: s.getTime(), end: addYears(s, 1).getTime() };
    }
    case "all":
      return { start: 0, end: Number.POSITIVE_INFINITY };
  }
}

export function inRange(sessions: Session[], range: Range): Session[] {
  return sessions.filter((s) => s.startedAt >= range.start && s.startedAt < range.end);
}

export function totalMs(sessions: Session[]): number {
  return sessions.reduce((sum, s) => sum + s.durationMs, 0);
}

export function totalPages(sessions: Session[]): number {
  return sessions.reduce((sum, s) => sum + (s.pagesRead ?? 0), 0);
}

export function emptyByCategory(): Record<CategoryId, number> {
  return Object.fromEntries(CATEGORIES.map((c) => [c.id, 0]));
}

export function byCategory(sessions: Session[]): Record<CategoryId, number> {
  const out = emptyByCategory();
  for (const s of sessions) out[s.category] = (out[s.category] ?? 0) + s.durationMs;
  return out;
}

export function topCategory(sessions: Session[]): CategoryId | null {
  const by = byCategory(sessions);
  let best: CategoryId | null = null;
  let bestMs = 0;
  for (const c of CATEGORIES) {
    const v = by[c.id] ?? 0;
    if (v > bestMs) {
      best = c.id;
      bestMs = v;
    }
  }
  return best;
}

/** Percentage change, or null when there is no previous value to compare against. */
export function percentChange(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}

/** Category minutes/hours live under the category id; `key`/`label` are strings. */
export type DayBucket = { key: string; label: string; date: number; total: number; [category: string]: number | string };

const WEEKDAY_SHORT = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
const MONTH_SHORT = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];

/** One bucket per calendar day from range.start for `days` days. Values in minutes. */
export function dailyBuckets(sessions: Session[], startMs: number, days: number, labelStyle: "weekday" | "dayOfMonth"): DayBucket[] {
  const start = startOfDay(new Date(startMs));
  const buckets: DayBucket[] = Array.from({ length: days }, (_, i) => {
    const d = addDays(start, i);
    const label = labelStyle === "weekday" ? WEEKDAY_SHORT[(d.getDay() + 6) % 7]! : String(d.getDate());
    return { key: d.toISOString(), label, date: d.getTime(), total: 0, ...emptyByCategory() };
  });
  for (const s of sessions) {
    const idx = differenceInCalendarDays(new Date(s.startedAt), start);
    const b = buckets[idx];
    if (!b) continue;
    const min = s.durationMs / 60_000;
    b[s.category] = (Number(b[s.category]) || 0) + min;
    b.total += min;
  }
  return buckets;
}

/** 12 monthly buckets for the year beginning at yearStart. Values in hours. */
export function monthlyBuckets(sessions: Session[], yearStart: number): DayBucket[] {
  const start = new Date(yearStart);
  const buckets: DayBucket[] = MONTH_SHORT.map((label, i) => {
    const d = addMonths(start, i);
    return { key: d.toISOString(), label, date: d.getTime(), total: 0, ...emptyByCategory() };
  });
  for (const s of sessions) {
    const d = new Date(s.startedAt);
    if (d.getFullYear() !== start.getFullYear()) continue;
    const b = buckets[d.getMonth()];
    if (!b) continue;
    const h = s.durationMs / 3_600_000;
    b[s.category] = (Number(b[s.category]) || 0) + h;
    b.total += h;
  }
  return buckets;
}

export function daysInMonth(ms: number): number {
  return getDaysInMonth(new Date(ms));
}

/** Days of the range that have already started (for averages in the current period). */
export function elapsedDays(range: Range, now: Date): number {
  if (!Number.isFinite(range.end)) return 0;
  const end = Math.min(range.end, startOfDay(addDays(now, 1)).getTime());
  if (end <= range.start) return 0;
  return Math.max(1, differenceInCalendarDays(new Date(end), new Date(range.start)));
}

export function booksCompletedIn(books: Book[], range: Range): Book[] {
  return books.filter((b) => b.status === "completed" && b.completedAt != null && b.completedAt >= range.start && b.completedAt < range.end);
}

export function activeDayKeys(sessions: Session[]): Set<number> {
  const set = new Set<number>();
  for (const s of sessions) set.add(startOfDay(new Date(s.startedAt)).getTime());
  return set;
}

/** Current streak counts consecutive active days ending today (or yesterday if today is still open). */
export function streaks(sessions: Session[], now: Date): { current: number; longest: number } {
  const days = activeDayKeys(sessions);
  if (days.size === 0) return { current: 0, longest: 0 };
  let cursor = startOfDay(now);
  if (!days.has(cursor.getTime())) cursor = addDays(cursor, -1);
  let current = 0;
  while (days.has(cursor.getTime())) {
    current++;
    cursor = addDays(cursor, -1);
  }
  const sorted = [...days].sort((a, b) => a - b);
  let longest = 0;
  let run = 0;
  let prev: number | null = null;
  for (const d of sorted) {
    run = prev != null && differenceInCalendarDays(new Date(d), new Date(prev)) === 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = d;
  }
  return { current, longest };
}
