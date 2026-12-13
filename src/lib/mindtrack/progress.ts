import { addDays, endOfDay, startOfDay, startOfMonth, startOfWeek, startOfYear } from "date-fns";
import { goalWindow, type GoalWindow } from "./goals";
import type { ActivityRewardSettings, RewardUnit, AppData, Goal, ProgressEvent, ProgressSettings, ProgressState, Session } from "./types";

export const PROGRESS_BASE_PERCENT = 0;
export const DEFAULT_LEVEL_COSTS = [100, 1_000, 3_000, 6_000, 10_000, 15_000, 22_000, 30_000, 40_000];
export const DEFAULT_CUSTOM_ACTIVITY: ActivityRewardSettings = { unit: "minutes", referenceMinutes: 30, xp: 15, progressPercent: 0.4 };

export function defaultProgressSettings(): ProgressSettings {
  return {
    activityRewards: {
      lesen: { unit: "minutes", referenceMinutes: 30, xp: 15, progressPercent: 0.4 },
      lernen: { unit: "minutes", referenceMinutes: 45, xp: 25, progressPercent: 0.7 },
      skills: { unit: "minutes", referenceMinutes: 60, xp: 30, progressPercent: 0.8 },
      hoeren: { unit: "minutes", referenceMinutes: 30, xp: 10, progressPercent: 0.2 },
      praxis: { unit: "minutes", referenceMinutes: 60, xp: 25, progressPercent: 0.6 },
      fitness: { unit: "units", referenceMinutes: 1, xp: 20, progressPercent: 0.5 },
    },
    levelCosts: [...DEFAULT_LEVEL_COSTS],
    levelGrowthPercent: 35,
    dailyXpCap: 300,
    dailyProgressCap: 3,
    goalSuccessXp: 50,
    goalSuccessProgressPercent: 1,
    goalMissPenaltyPercent: 0.5,
  };
}

export function defaultProgress(): ProgressState {
  return { settings: defaultProgressSettings(), events: [] };
}

const finite = (value: unknown, fallback: number) => typeof value === "number" && Number.isFinite(value) ? value : fallback;
const nonNegative = (value: unknown, fallback: number) => Math.max(0, finite(value, fallback));

export const REWARD_UNITS: RewardUnit[] = ["minutes", "pages", "books", "units"];
/** Pages and books can only be measured for reading sessions. */
export function unitsFor(category: string): RewardUnit[] {
  return category === "lesen" ? REWARD_UNITS : ["minutes", "units"];
}

function normalizeActivity(raw: unknown, fallback: ActivityRewardSettings): ActivityRewardSettings {
  const r = raw && typeof raw === "object" ? raw as Partial<ActivityRewardSettings> : {};
  const unit = REWARD_UNITS.includes(r.unit as RewardUnit) ? r.unit as RewardUnit : r.referenceMinutes != null ? "minutes" : fallback.unit;
  return {
    unit,
    referenceMinutes: Math.max(1, finite(r.referenceMinutes, fallback.referenceMinutes)),
    xp: nonNegative(r.xp, fallback.xp),
    progressPercent: nonNegative(r.progressPercent, fallback.progressPercent),
  };
}

/** Tolerates cloud documents and exports created before Personal Progress existed. */
export function normalizeProgress(raw: unknown): ProgressState {
  const defaults = defaultProgress();
  if (!raw || typeof raw !== "object") return defaults;
  const p = raw as Partial<ProgressState>;
  const s = p.settings && typeof p.settings === "object" ? p.settings : defaults.settings;
  const rawRewards = s.activityRewards && typeof s.activityRewards === "object" ? s.activityRewards : {};
  const activityRewards: Record<string, ActivityRewardSettings> = {};
  for (const [id, fallback] of Object.entries(defaults.settings.activityRewards)) {
    activityRewards[id] = normalizeActivity(rawRewards[id], fallback);
  }
  for (const [id, value] of Object.entries(rawRewards)) {
    if (!activityRewards[id]) activityRewards[id] = normalizeActivity(value, DEFAULT_CUSTOM_ACTIVITY);
  }
  return {
    settings: {
      activityRewards,
      levelCosts: Array.isArray(s.levelCosts) && s.levelCosts.length > 0
        ? s.levelCosts.map((n) => Math.max(1, Math.round(finite(n, 100))))
        : [...DEFAULT_LEVEL_COSTS],
      levelGrowthPercent: nonNegative(s.levelGrowthPercent, defaults.settings.levelGrowthPercent),
      dailyXpCap: nonNegative(s.dailyXpCap, defaults.settings.dailyXpCap),
      dailyProgressCap: nonNegative(s.dailyProgressCap, defaults.settings.dailyProgressCap),
      goalSuccessXp: nonNegative(s.goalSuccessXp, defaults.settings.goalSuccessXp),
      goalSuccessProgressPercent: nonNegative(s.goalSuccessProgressPercent, defaults.settings.goalSuccessProgressPercent),
      goalMissPenaltyPercent: nonNegative(s.goalMissPenaltyPercent, defaults.settings.goalMissPenaltyPercent),
    },
    events: Array.isArray(p.events) ? p.events.filter((e): e is ProgressEvent => !!e && typeof e === "object" && typeof e.id === "string" && typeof e.sourceId === "string") : [],
  };
}

export function activityReward(settings: ProgressSettings, category: string): ActivityRewardSettings {
  return settings.activityRewards[category] ?? DEFAULT_CUSTOM_ACTIVITY;
}

export function updateProgressSettings(data: AppData, settings: ProgressSettings): AppData {
  validateProgressSettings(settings);
  return { ...data, progress: { ...data.progress, settings } };
}

export function validateProgressSettings(settings: ProgressSettings): void {
  for (const reward of Object.values(settings.activityRewards)) {
    if (!REWARD_UNITS.includes(reward.unit)) throw new Error("Bitte wähle eine gültige Einheit.");
    if (!Number.isFinite(reward.referenceMinutes) || reward.referenceMinutes < 1 || reward.referenceMinutes > 100_000) throw new Error("Der Bezugswert muss mindestens 1 sein.");
    if (reward.unit === "minutes" && reward.referenceMinutes > 1_440) throw new Error("Die Bezugsdauer darf höchstens 1.440 Minuten betragen.");
    if (!Number.isFinite(reward.xp) || reward.xp < 0 || reward.xp > 100_000) throw new Error("XP pro Aktivität müssen zwischen 0 und 100.000 liegen.");
    if (!Number.isFinite(reward.progressPercent) || reward.progressPercent < 0 || reward.progressPercent > 100) throw new Error("Der Aktivitäts-Fortschritt muss zwischen 0 und 100 % liegen.");
  }
  if (settings.levelCosts.length === 0 || settings.levelCosts.some((n) => !Number.isInteger(n) || n < 1 || n > 100_000_000)) throw new Error("Jede Level-Kostenstufe braucht eine ganze Zahl ab 1 XP.");
  const nonNegativeFields: [number, string][] = [
    [settings.levelGrowthPercent, "Level-Steigerung"], [settings.dailyXpCap, "Tägliches XP-Limit"],
    [settings.dailyProgressCap, "Tägliches Progress-Limit"], [settings.goalSuccessXp, "Ziel-Bonus-XP"],
    [settings.goalSuccessProgressPercent, "Ziel-Bonus"], [settings.goalMissPenaltyPercent, "Ziel-Abzug"],
  ];
  if (nonNegativeFields.some(([n]) => !Number.isFinite(n) || n < 0 || n > 100_000_000)) throw new Error("Limits, Boni und Abzüge dürfen nicht negativ oder leer sein.");
}

function eventId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

const roundProgress = (n: number) => Math.round(n * 1_000) / 1_000;
const sessionSource = (id: string) => `session:${id}`;

function activityEventsOn(events: ProgressEvent[], day: number): ProgressEvent[] {
  return events.filter((e) => (e.kind === "activity" || e.kind === "activity_adjustment") && startOfDay(new Date(e.occurredAt)).getTime() === startOfDay(new Date(day)).getTime());
}

/** How much of a reward unit one session produced. A book counts when this session read up to its last page. */
export function sessionAmount(data: AppData, session: Session, unit: RewardUnit): number {
  switch (unit) {
    case "minutes": return session.durationMs / 60_000;
    case "pages": return Math.max(0, session.pagesRead ?? 0);
    case "units": return 1;
    case "books": {
      const book = session.bookId ? data.books.find((b) => b.id === session.bookId) : undefined;
      return book && book.totalPages > 0 && session.endPage != null && session.endPage >= book.totalPages && (session.startPage ?? 0) < book.totalPages ? 1 : 0;
    }
  }
}

/** Calculates and stores a session reward once. Both caps apply per local calendar day. */
export function rewardSession(data: AppData, session: Session, now: number): AppData {
  const reward = activityReward(data.progress.settings, session.category);
  const amount = sessionAmount(data, session, reward.unit);
  const rawXp = Math.round(reward.xp * amount / reward.referenceMinutes);
  const rawProgress = reward.progressPercent * amount / reward.referenceMinutes;
  const sameDay = activityEventsOn(data.progress.events, session.startedAt);
  const usedXp = sameDay.reduce((sum, e) => sum + e.xp, 0);
  const usedProgress = sameDay.reduce((sum, e) => sum + e.progressPercent, 0);
  const xp = Math.max(0, Math.min(rawXp, Math.floor(data.progress.settings.dailyXpCap - Math.max(0, usedXp))));
  const progressPercent = roundProgress(Math.max(0, Math.min(rawProgress, data.progress.settings.dailyProgressCap - Math.max(0, usedProgress))));
  const event: ProgressEvent = {
    id: eventId(), sourceId: sessionSource(session.id), kind: "activity", category: session.category,
    title: session.title || "Aktivität", occurredAt: session.startedAt, createdAt: now, xp, progressPercent,
  };
  return { ...data, progress: { ...data.progress, events: [...data.progress.events, event] } };
}

function netSessionReward(events: ProgressEvent[], sessionId: string): { xp: number; progressPercent: number } {
  return events.filter((e) => e.sourceId === sessionSource(sessionId)).reduce((sum, e) => ({ xp: sum.xp + e.xp, progressPercent: sum.progressPercent + e.progressPercent }), { xp: 0, progressPercent: 0 });
}

function rewardRelevantSame(a: Session, b: Session): boolean {
  return a.category === b.category && a.startedAt === b.startedAt && a.durationMs === b.durationMs && a.pagesRead === b.pagesRead && a.endPage === b.endPage;
}

/** Editing or deleting a session appends a reversal; no old transaction is rewritten. */
export function syncSessionProgress(data: AppData, previous: Session | null, next: Session | null, now: number): AppData {
  const session = previous ?? next;
  if (!session) return data;
  const source = sessionSource(session.id);
  const existing = data.progress.events.some((e) => e.sourceId === source);
  let nextData = data;
  if (previous && (!next || !rewardRelevantSame(previous, next))) {
    const net = netSessionReward(nextData.progress.events, previous.id);
    if (net.xp !== 0 || net.progressPercent !== 0) {
      const reversal: ProgressEvent = {
        id: eventId(), sourceId: source, kind: "activity_adjustment", category: previous.category,
        title: next ? `Korrektur: ${previous.title || "Aktivität"}` : `Gelöscht: ${previous.title || "Aktivität"}`,
        occurredAt: previous.startedAt, createdAt: now, xp: -net.xp, progressPercent: roundProgress(-net.progressPercent),
      };
      nextData = { ...nextData, progress: { ...nextData.progress, events: [...nextData.progress.events, reversal] } };
    }
  }
  if (next && (!previous || !rewardRelevantSame(previous, next)) && (!existing || !!previous)) return rewardSession(nextData, next, now);
  if (next && !existing) return rewardSession(nextData, next, now);
  return nextData;
}

export function rewardForSession(data: AppData, sessionId: string): { xp: number; progressPercent: number } {
  const net = netSessionReward(data.progress.events, sessionId);
  return { xp: net.xp, progressPercent: roundProgress(net.progressPercent) };
}

function pauseOverlaps(g: Goal, window: GoalWindow): boolean {
  return g.pauseRanges.some((p) => p.start < window.end && (p.end == null || p.end > window.start));
}

function addGoalEvent(data: AppData, goal: Goal, window: GoalWindow, kind: "goal_success" | "goal_missed", now: number): AppData {
  const sourceId = `goal:${goal.id}:${Math.round(window.start)}`;
  if (data.progress.events.some((e) => e.sourceId === sourceId)) return data;
  const success = kind === "goal_success";
  const event: ProgressEvent = {
    id: eventId(), sourceId, kind, category: goal.category === "all" ? null : goal.category,
    title: `${success ? "Ziel erreicht" : "Ziel verfehlt"}: ${goal.name}`,
    occurredAt: window.end === Number.POSITIVE_INFINITY ? now : Math.min(now, window.end - 1), createdAt: now,
    xp: success ? data.progress.settings.goalSuccessXp : 0,
    progressPercent: success ? data.progress.settings.goalSuccessProgressPercent : -data.progress.settings.goalMissPenaltyPercent,
  };
  return { ...data, progress: { ...data.progress, events: [...data.progress.events, event] } };
}

function goalValue(goal: Goal, data: AppData, window: GoalWindow, now: number): number {
  const sessions = data.sessions.filter((s) => s.status === "completed" && s.startedAt >= window.start && s.startedAt < window.end && (goal.category === "all" || s.category === goal.category));
  switch (goal.metric) {
    case "time": return sessions.reduce((sum, s) => sum + s.durationMs, 0) / 60_000;
    case "pages": return sessions.reduce((sum, s) => sum + (s.pagesRead ?? 0), 0);
    case "sessions": return sessions.length;
    case "books": return data.books.filter((b) => b.status === "completed" && b.completedAt != null && b.completedAt >= window.start && b.completedAt < window.end).length;
    case "streak": {
      const days = new Set(sessions.map((s) => startOfDay(new Date(s.startedAt)).getTime()));
      let longest = 0, run = 0, previous: number | null = null;
      for (const day of [...days].sort((a, b) => a - b)) {
        run = previous != null && Math.round((day - previous) / 86_400_000) === 1 ? run + 1 : 1;
        longest = Math.max(longest, run);
        previous = day;
      }
      return longest;
    }
  }
}

function firstGoalDate(goal: Goal): Date {
  return new Date(goal.startDate ?? goal.createdAt);
}

function nextGoalDate(goal: Goal, window: GoalWindow): Date | null {
  if (goal.period === "once" || goal.period === "open" || !Number.isFinite(window.end)) return null;
  return new Date(window.end);
}

/** Settles each goal window once. Paused windows and non-binding misses never create penalties. */
export function syncGoalProgress(data: AppData, now: number): AppData {
  let next = data;
  for (const goal of data.goals) {
    let cursor = firstGoalDate(goal);
    let guard = 0;
    while (cursor.getTime() <= now && guard++ < 2_000) {
      const window = goalWindow(goal, cursor);
      if (window.start >= now) break;
      const sourceId = `goal:${goal.id}:${Math.round(window.start)}`;
      if (!pauseOverlaps(goal, window) && !next.progress.events.some((e) => e.sourceId === sourceId)) {
        const value = goalValue(goal, next, window, now);
        const ended = Number.isFinite(window.end) && now >= window.end;
        if (value >= goal.target) next = addGoalEvent(next, goal, window, "goal_success", now);
        else if (ended && goal.binding) next = addGoalEvent(next, goal, window, "goal_missed", now);
      }
      const following = nextGoalDate(goal, window);
      if (!following || following.getTime() <= cursor.getTime()) break;
      cursor = following;
    }
  }
  return next;
}

/** Backfills pre-XP sessions once, oldest first so daily caps are deterministic. */
export function ensureProgress(data: AppData, now: number): AppData {
  let next = data;
  const sessions = [...data.sessions].sort((a, b) => a.startedAt - b.startedAt);
  for (const session of sessions) {
    if (!next.progress.events.some((e) => e.sourceId === sessionSource(session.id))) next = rewardSession(next, session, now);
  }
  return syncGoalProgress(next, now);
}

export function totalProgressPercent(events: ProgressEvent[]): number {
  // Deliberately uncapped above zero aside from the floor: negative weeks are allowed.
  return Math.max(0, PROGRESS_BASE_PERCENT + events.reduce((sum, e) => sum + e.progressPercent, 0));
}

export function totalXp(events: ProgressEvent[]): number {
  return Math.max(0, events.reduce((sum, e) => sum + e.xp, 0));
}

export function progressDelta(events: ProgressEvent[], start: number, end: number): number {
  return roundProgress(events.filter((e) => e.occurredAt >= start && e.occurredAt < end).reduce((sum, e) => sum + e.progressPercent, 0));
}

export function levelCost(level: number, settings: ProgressSettings): number {
  const configured = settings.levelCosts[level - 1];
  if (configured != null) return configured;
  let cost = settings.levelCosts.at(-1) ?? 100;
  for (let current = settings.levelCosts.length; current < level; current++) {
    cost = Math.max(100, Math.round(cost * (1 + settings.levelGrowthPercent / 100) / 100) * 100);
  }
  return cost;
}

export interface LevelProgress {
  level: number;
  totalXp: number;
  currentLevelXp: number;
  nextLevelCost: number;
  xpToNext: number;
  percent: number;
}

export function levelFromXp(xp: number, settings: ProgressSettings): LevelProgress {
  let remaining = Math.max(0, Math.floor(xp));
  let level = 1;
  let cost = levelCost(level, settings);
  while (remaining >= cost && level < 1_000) {
    remaining -= cost;
    level++;
    cost = levelCost(level, settings);
  }
  return { level, totalXp: Math.max(0, Math.floor(xp)), currentLevelXp: remaining, nextLevelCost: cost, xpToNext: Math.max(0, cost - remaining), percent: Math.min(100, remaining / cost * 100) };
}

export function periodStarts(now: Date): { week: number; month: number; year: number } {
  return { week: startOfWeek(now, { weekStartsOn: 1 }).getTime(), month: startOfMonth(now).getTime(), year: startOfYear(now).getTime() };
}

export interface ProgressChartPoint { key: string; label: string; value: number; }

/** Reconstructs the persisted overall value at each local day's end. */
export function progressChart(events: ProgressEvent[], now: Date, days: number): ProgressChartPoint[] {
  const today = startOfDay(now);
  const first = addDays(today, -(days - 1));
  return Array.from({ length: days }, (_, index) => {
    const day = addDays(first, index);
    const end = Math.min(now.getTime(), endOfDay(day).getTime());
    const value = totalProgressPercent(events.filter((e) => e.occurredAt <= end));
    return { key: day.toISOString(), label: day.toLocaleDateString("de-DE", { day: "2-digit", month: "short" }), value: Math.round(value * 1_000) / 1_000 };
  });
}

export function goalSuccessRate(events: ProgressEvent[]): { achieved: number; missed: number; rate: number | null } {
  const achieved = events.filter((e) => e.kind === "goal_success").length;
  const missed = events.filter((e) => e.kind === "goal_missed").length;
  return { achieved, missed, rate: achieved + missed > 0 ? Math.round(achieved / (achieved + missed) * 100) : null };
}

