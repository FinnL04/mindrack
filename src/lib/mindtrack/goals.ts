import { addDays, endOfMonth, endOfWeek, endOfYear, startOfDay, startOfMonth, startOfWeek, startOfYear } from "date-fns";
import { MindTrackError, newId } from "./mutations";
import { aggregateDays, heatStats } from "./heatmap";
import type { AppData, CustomCategory, Goal, GoalMetric, GoalPeriod } from "./types";
import { isBuiltinCategory, getCategory } from "./categories";

/* ---------- Custom categories ---------- */

export interface CategoryInput {
  name: string;
  emoji: string;
  color: string;
  description: string;
}

function checkCategory(data: AppData, input: CategoryInput, ignoreId?: string) {
  const name = input.name.trim();
  if (!name) throw new MindTrackError("Bitte gib einen Namen ein.");
  if (name.length > 40) throw new MindTrackError("Der Name darf höchstens 40 Zeichen lang sein.");
  if (!input.emoji.trim()) throw new MindTrackError("Bitte wähle ein Emoji.");
  const deletedBuiltins = data.deletedCategories.map((id) => getCategory(id).label.toLowerCase());
  const builtin = ["lesen", "lernen", "skills", "hören", "hoeren", "praxis", "fitness"];
  const lower = name.toLowerCase();
  if (builtin.includes(lower) || deletedBuiltins.includes(lower) || data.customCategories.some((c) => c.id !== ignoreId && !c.archived && c.name.trim().toLowerCase() === lower))
    throw new MindTrackError(`Eine Kategorie „${name}“ gibt es schon.`);
}

export function addCategory(data: AppData, input: CategoryInput, now: number): { data: AppData; id: string } {
  checkCategory(data, input);
  const c: CustomCategory = { id: `c_${newId()}`, name: input.name.trim(), emoji: input.emoji.trim(), color: input.color, description: input.description.trim(), createdAt: now, archived: false };
  return { data: { ...data, customCategories: [...data.customCategories, c] }, id: c.id };
}

export function updateCategory(data: AppData, id: string, input: CategoryInput): AppData {
  if (isBuiltinCategory(id)) throw new MindTrackError("Standardkategorien können nicht geändert werden.");
  if (!data.customCategories.some((c) => c.id === id)) throw new MindTrackError("Kategorie nicht gefunden.");
  checkCategory(data, input, id);
  return { ...data, customCategories: data.customCategories.map((c) => (c.id === id ? { ...c, name: input.name.trim(), emoji: input.emoji.trim(), color: input.color, description: input.description.trim() } : c)) };
}

/** Deleting a built-in marks it deleted (history keeps its label); restoring brings it back. */
export function deleteCategory(data: AppData, id: string): AppData {
  if (data.active?.category === id) throw new MindTrackError("Beende zuerst die laufende Session in dieser Kategorie.");
  if (isBuiltinCategory(id)) {
    if (data.deletedCategories.includes(id)) return data;
    return { ...data, deletedCategories: [...data.deletedCategories, id] };
  }
  if (!data.customCategories.some((c) => c.id === id)) throw new MindTrackError("Kategorie nicht gefunden.");
  const used = data.sessions.some((s) => s.category === id) || data.goals.some((g) => g.category === id);
  return {
    ...data,
    customCategories: used ? data.customCategories.map((c) => (c.id === id ? { ...c, archived: true } : c)) : data.customCategories.filter((c) => c.id !== id),
  };
}

/** Brings a deleted built-in category back. */
export function restoreDeletedCategory(data: AppData, id: string): AppData {
  if (!isBuiltinCategory(id) || !data.deletedCategories.includes(id)) throw new MindTrackError("Kategorie nicht gefunden.");
  return { ...data, deletedCategories: data.deletedCategories.filter((x) => x !== id) };
}

/* ---------- Goals ---------- */

export type GoalInput = Omit<Goal, "id" | "createdAt" | "pauseRanges">;

/** Which measures exist for a category: pages and finished books are only tracked for reading. */
export function metricsFor(category: string): GoalMetric[] {
  return category === "lesen" || category === "all" ? ["time", "pages", "sessions", "streak", "books"] : ["time", "sessions", "streak"];
}

/** Periods that make sense: streak and finished books need a fixed window or none, not "daily". */
export function periodsFor(metric: GoalMetric): GoalPeriod[] {
  if (metric === "streak") return ["once", "open"];
  if (metric === "books") return ["monthly", "yearly", "once", "open"];
  return ["daily", "weekly", "monthly", "yearly", "once", "open"];
}

function checkGoal(input: GoalInput) {
  if (!input.name.trim()) throw new MindTrackError("Bitte gib dem Ziel einen Namen.");
  if (!Number.isFinite(input.target) || input.target <= 0) throw new MindTrackError("Der Zielwert muss größer als 0 sein.");
  if (input.metric !== "time" && !Number.isInteger(input.target)) throw new MindTrackError("Der Zielwert muss eine ganze Zahl sein.");
  if (!metricsFor(input.category).includes(input.metric)) throw new MindTrackError("Dieser Zieltyp passt nicht zur gewählten Kategorie.");
  if (!periodsFor(input.metric).includes(input.period)) throw new MindTrackError("Dieser Zeitraum passt nicht zum Zieltyp.");
  if (input.period === "once" && input.endDate == null) throw new MindTrackError("Bitte wähle ein Enddatum.");
  if (input.startDate != null && input.endDate != null && input.endDate < input.startDate) throw new MindTrackError("Das Enddatum liegt vor dem Startdatum.");
}

export function addGoal(data: AppData, input: GoalInput, now: number): { data: AppData; id: string } {
  checkGoal(input);
  const g: Goal = { ...input, name: input.name.trim(), description: input.description.trim(), id: newId(), createdAt: now, pauseRanges: input.paused ? [{ start: now, end: null }] : [] };
  return { data: { ...data, goals: [...data.goals, g] }, id: g.id };
}

export function updateGoal(data: AppData, id: string, input: GoalInput, now = Date.now()): AppData {
  checkGoal(input);
  if (!data.goals.some((g) => g.id === id)) throw new MindTrackError("Ziel nicht gefunden.");
  return {
    ...data,
    goals: data.goals.map((g) => {
      if (g.id !== id) return g;
      let pauseRanges = g.pauseRanges;
      if (input.paused !== g.paused) pauseRanges = input.paused
        ? [...pauseRanges, { start: now, end: null }]
        : pauseRanges.map((p, index) => index === pauseRanges.length - 1 && p.end == null ? { ...p, end: now } : p);
      return { ...g, ...input, name: input.name.trim(), description: input.description.trim(), pauseRanges };
    }),
  };
}

export function setGoalPaused(data: AppData, id: string, paused: boolean, now: number): AppData {
  return {
    ...data,
    goals: data.goals.map((g) => {
      if (g.id !== id || g.paused === paused) return g;
      const pauseRanges = paused
        ? [...g.pauseRanges, { start: now, end: null }]
        : g.pauseRanges.map((p, index) => index === g.pauseRanges.length - 1 && p.end == null ? { ...p, end: now } : p);
      return { ...g, paused, pauseRanges };
    }),
  };
}

/** Removes only the goal – sessions and books are untouched. */
export function deleteGoal(data: AppData, id: string): AppData {
  return { ...data, goals: data.goals.filter((g) => g.id !== id) };
}

/* ---------- Progress ---------- */

export interface GoalWindow {
  start: number;
  /** Exclusive. */
  end: number;
}

export function goalWindow(g: Goal, now: Date): GoalWindow {
  const opts = { weekStartsOn: 1 as const };
  const start = g.startDate ?? g.createdAt;
  switch (g.period) {
    case "daily":
      return { start: Math.max(start, startOfDay(now).getTime()), end: addDays(startOfDay(now), 1).getTime() };
    case "weekly":
      return { start: Math.max(start, startOfWeek(now, opts).getTime()), end: addDays(endOfWeek(now, opts), 0).getTime() + 1 };
    case "monthly":
      return { start: Math.max(start, startOfMonth(now).getTime()), end: endOfMonth(now).getTime() + 1 };
    case "yearly":
      return { start: Math.max(start, startOfYear(now).getTime()), end: endOfYear(now).getTime() + 1 };
    case "once":
    case "open":
      return { start, end: g.endDate != null ? addDays(new Date(g.endDate), 1).getTime() : Number.POSITIVE_INFINITY };
  }
}

export type GoalStatus = "active" | "achieved" | "expired" | "upcoming";

export interface GoalProgress {
  value: number;
  target: number;
  /** Not capped at 100. */
  percent: number;
  remaining: number;
  status: GoalStatus;
  /** Days left until the end of a dated goal (incl. today), else null. */
  daysLeft: number | null;
}

export function goalProgress(g: Goal, data: AppData, now: Date): GoalProgress {
  const w = goalWindow(g, now);
  const sessions = data.sessions.filter((s) => s.status === "completed" && s.startedAt >= w.start && s.startedAt < w.end && (g.category === "all" || s.category === g.category));
  let value = 0;
  switch (g.metric) {
    case "time":
      value = sessions.reduce((a, s) => a + s.durationMs, 0) / 60_000;
      break;
    case "pages":
      value = sessions.reduce((a, s) => a + (s.pagesRead ?? 0), 0);
      break;
    case "sessions":
      value = sessions.length;
      break;
    case "books":
      value = data.books.filter((b) => b.status === "completed" && b.completedAt != null && b.completedAt >= w.start && b.completedAt < w.end).length;
      break;
    case "streak": {
      const days = aggregateDays(sessions);
      const last = new Date(Math.min(now.getTime(), w.end - 1));
      value = heatStats(days, new Date(w.start), last).longest;
      break;
    }
  }
  const percent = g.target > 0 ? (value / g.target) * 100 : 0;
  const ended = w.end !== Number.POSITIVE_INFINITY && (g.period === "once" || g.period === "open") && now.getTime() >= w.end;
  const upcoming = g.startDate != null && now.getTime() < g.startDate;
  const status: GoalStatus = value >= g.target ? "achieved" : upcoming ? "upcoming" : ended ? "expired" : "active";
  const daysLeft = w.end === Number.POSITIVE_INFINITY || ended ? null : Math.max(0, Math.ceil((w.end - now.getTime()) / 86_400_000));
  return { value, target: g.target, percent, remaining: Math.max(0, g.target - value), status, daysLeft };
}
