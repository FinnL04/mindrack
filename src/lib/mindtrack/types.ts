export type CategoryId = "lesen" | "lernen" | "skills" | "hoeren" | "praxis";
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
  active: ActiveSession | null;
}
