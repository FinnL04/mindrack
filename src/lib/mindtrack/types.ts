export type CategoryId = "lesen" | "lernen" | "skills" | "hoeren" | "praxis";

export type BookStatus = "not_started" | "reading" | "completed";

export interface Book {
  id: string;
  title: string;
  author: string;
  /** Image URL or data URL; empty string means "use generated cover". */
  cover: string;
  totalPages: number;
  /** Current reading position (last page read). */
  currentPage: number;
  status: BookStatus;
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
  /** Actual active duration in milliseconds (pauses excluded). */
  durationMs: number;
  status: "completed";
  bookId: string | null;
  /** Kept so the session stays readable after its book is deleted. */
  bookTitle: string | null;
  startPage: number | null;
  endPage: number | null;
  pagesRead: number | null;
  manual: boolean;
}

/** A running or paused session. Duration is derived from timestamps, never from UI ticks. */
export interface ActiveSession {
  category: CategoryId;
  title: string;
  bookId: string | null;
  startPage: number | null;
  startedAt: number;
  /** Active milliseconds accumulated before the current run segment. */
  accumulatedMs: number;
  /** Timestamp when the current run segment began; null while paused. */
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
  active: ActiveSession | null;
}
