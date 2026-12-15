/** Built-in ids ("lesen", "lernen", "skills", "hoeren", "praxis", "fitness") or the id of a custom category. */
export type CategoryId = string;

export interface CustomCategory {
  id: string;
  name: string;
  emoji: string;
  color: string;
  description: string;
  createdAt: number;
  /** Deleted by the user – kept so past sessions keep their name in history and stats. */
  archived: boolean;
}

export type GoalMetric = "time" | "pages" | "sessions" | "streak" | "books";
export type GoalPeriod = "daily" | "weekly" | "monthly" | "yearly" | "once" | "open";

export interface GoalPauseRange {
  start: number;
  end: number | null;
}

export interface Goal {
  id: string;
  name: string;
  metric: GoalMetric;
  /** Base units: minutes for time, otherwise a count (pages, sessions, days, books). */
  target: number;
  /** Display unit for time goals. */
  timeUnit: "min" | "h";
  period: GoalPeriod;
  /** Local day start (ms). Optional for periodic goals. */
  startDate: number | null;
  /** Local day start (ms) of the last day included. Required for "once". */
  endDate: number | null;
  /** Category id or "all". */
  category: string;
  description: string;
  createdAt: number;
  /** Only binding goals can cause a progress penalty when missed. */
  binding: boolean;
  paused: boolean;
  pauseRanges: GoalPauseRange[];
}
export type BookStatus = "not_started" | "reading" | "completed";

export interface Book {
  id: string;
  title: string;
  author: string;
  cover: string;
  totalPages: number;
  currentPage: number;
  status: BookStatus;
  wishlisted?: boolean;
  createdAt: number;
  completedAt: number | null;
}

export interface Session {
  id: string;
  category: CategoryId;
  title: string;
  note: string;
  startedAt: number;
  endedAt: number;
  durationMs: number;
  status: "completed";
  bookId: string | null;
  bookTitle: string | null;
  startPage: number | null;
  endPage: number | null;
  pagesRead: number | null;
  manual: boolean;
  /** Where the session came from; absent for anything tracked in MindTrack itself. */
  source?: "strava";
  /** The provider's own id, so importing the same range twice never duplicates a session. */
  sourceId?: string;
}

export interface ActiveSession {
  category: CategoryId;
  title: string;
  bookId: string | null;
  startPage: number | null;
  startedAt: number;
  accumulatedMs: number;
  runningSince: number | null;
}

export interface Profile {
  name: string;
  avatar: string;
  weeklyGoalMinutes: number;
  createdAt: number;
}

/** What a reward is measured in: minutes, read pages, finished books or units (one per session). */
export type RewardUnit = "minutes" | "pages" | "books" | "units";

export interface ActivityRewardSettings {
  unit: RewardUnit;
  /** Amount of `unit` to which the configured XP and progress values refer (name kept for stored data). */
  referenceMinutes: number;
  xp: number;
  progressPercent: number;
}

export interface ProgressSettings {
  activityRewards: Record<string, ActivityRewardSettings>;
  /** XP cost for level 1→2, 2→3, … (not cumulative XP). */
  levelCosts: number[];
  /** Automatic cost increase after the configured levels. */
  levelGrowthPercent: number;
  dailyXpCap: number;
  dailyProgressCap: number;
  goalSuccessXp: number;
  goalSuccessProgressPercent: number;
  /** Positive setting; a missed binding goal stores its negative value. */
  goalMissPenaltyPercent: number;
}

export type ProgressEventKind = "activity" | "activity_adjustment" | "goal_success" | "goal_missed";

/** Immutable reward/penalty transaction. Settings snapshots are materialized as xp/progressPercent. */
export interface ProgressEvent {
  id: string;
  /** session:<id> or goal:<id>:<window-start>; prevents duplicate rewards. */
  sourceId: string;
  kind: ProgressEventKind;
  category: string | null;
  title: string;
  occurredAt: number;
  createdAt: number;
  xp: number;
  progressPercent: number;
}

export interface ProgressState {
  settings: ProgressSettings;
  events: ProgressEvent[];
}

export interface AppData {
  version: 1;
  profile: Profile;
  books: Book[];
  sessions: Session[];
  customCategories: CustomCategory[];
  /** Built-in category ids the user deleted; kept so past sessions keep their label. */
  deletedCategories: string[];
  goals: Goal[];
  active: ActiveSession | null;
  progress: ProgressState;
}
