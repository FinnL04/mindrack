/** Built-in ids ("lesen", "lernen", "skills", "hoeren", "praxis") or the id of a custom category. */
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

export interface AppData {
  version: 1;
  profile: Profile;
  books: Book[];
  sessions: Session[];
  customCategories: CustomCategory[];
  goals: Goal[];
  active: ActiveSession | null;
}
