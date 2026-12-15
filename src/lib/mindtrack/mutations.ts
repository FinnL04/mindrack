/**
 * Pure state transitions. Every change to MindTrack data goes through here,
 * so the rules (page counting, book position, deletion handling) live in one place.
 */
import { applyReadingPosition, computePagesRead, elapsedMs, pauseActive, resumeActive, validatePages } from "./logic";
import type { AppData, Book, CategoryId, Profile, Session } from "./types";

export class MindTrackError extends Error {}

export function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function latestSessionForBook(sessions: Session[], bookId: string, excludeId?: string): Session | null {
  let latest: Session | null = null;
  for (const s of sessions) {
    if (s.bookId !== bookId || s.id === excludeId || s.endPage == null) continue;
    if (!latest || s.startedAt > latest.startedAt) latest = s;
  }
  return latest;
}

function replaceBook(data: AppData, book: Book): AppData {
  return { ...data, books: data.books.map((b) => (b.id === book.id ? book : b)) };
}

// ---------- Profile ----------
export function updateProfile(data: AppData, patch: Partial<Profile>): AppData {
  return { ...data, profile: { ...data.profile, ...patch } };
}

// ---------- Books ----------
export interface BookInput {
  title: string;
  author: string;
  cover: string;
  totalPages: number;
  currentPage: number;
  /** "Will ich noch lesen" – Merkliste. */
  wishlisted?: boolean;
}

export function addBook(data: AppData, input: BookInput, now: number): { data: AppData; id: string } {
  const title = input.title.trim();
  if (!title) throw new MindTrackError("Bitte einen Titel eingeben.");
  if (!(input.totalPages > 0)) throw new MindTrackError("Bitte eine gültige Seitenzahl eingeben.");
  const id = newId();
  const book = applyReadingPosition(
    {
      id,
      title,
      author: input.author.trim(),
      cover: input.cover,
      totalPages: Math.floor(input.totalPages),
      currentPage: 0,
      status: "not_started",
      wishlisted: input.wishlisted === true,
      createdAt: now,
      completedAt: null,
    },
    input.currentPage,
    now,
  );
  return { data: { ...data, books: [book, ...data.books] }, id };
}

export function updateBook(data: AppData, id: string, patch: Partial<BookInput>, now: number): AppData {
  const book = data.books.find((b) => b.id === id);
  if (!book) throw new MindTrackError("Buch nicht gefunden.");
  const totalPages = patch.totalPages != null ? Math.floor(patch.totalPages) : book.totalPages;
  if (!(totalPages > 0)) throw new MindTrackError("Bitte eine gültige Seitenzahl eingeben.");
  const merged: Book = {
    ...book,
    title: patch.title != null ? patch.title.trim() || book.title : book.title,
    author: patch.author != null ? patch.author.trim() : book.author,
    cover: patch.cover ?? book.cover,
    wishlisted: patch.wishlisted ?? book.wishlisted ?? false,
    totalPages,
  };
  const updated = applyReadingPosition(merged, patch.currentPage ?? book.currentPage, now);
  // Keep the denormalized title on sessions in sync.
  const sessions = data.sessions.map((s) => (s.bookId === id ? { ...s, bookTitle: updated.title } : s));
  return { ...replaceBook(data, updated), sessions };
}

/** Put a book on / take it off the "Will ich lesen" list. Books already in progress can't be wishlisted. */
export function setBookWishlisted(data: AppData, id: string, wishlisted: boolean): AppData {
  const book = data.books.find((b) => b.id === id);
  if (!book) throw new MindTrackError("Buch nicht gefunden.");
  if (wishlisted && book.currentPage > 0) throw new MindTrackError("Dieses Buch liest du bereits.");
  return replaceBook(data, { ...book, wishlisted });
}

export function markBookCompleted(data: AppData, id: string, now: number): AppData {
  const book = data.books.find((b) => b.id === id);
  if (!book) throw new MindTrackError("Buch nicht gefunden.");
  return replaceBook(data, applyReadingPosition(book, book.totalPages, now));
}

/** Deleting a book keeps its reading sessions (time + pages stay in statistics) but unlinks them. */
export function deleteBook(data: AppData, id: string): AppData {
  return {
    ...data,
    books: data.books.filter((b) => b.id !== id),
    sessions: data.sessions.map((s) => (s.bookId === id ? { ...s, bookId: null } : s)),
    active: data.active && data.active.bookId === id ? { ...data.active, bookId: null, startPage: null } : data.active,
  };
}

// ---------- Active session ----------
export interface StartInput {
  category: CategoryId;
  title: string;
  bookId: string | null;
  startPage: number | null;
}

export function startSession(data: AppData, input: StartInput, now: number): AppData {
  if (data.active) throw new MindTrackError("Es läuft bereits eine Session.");
  let { bookId, startPage } = input;
  if (input.category !== "lesen") {
    bookId = null;
    startPage = null;
  }
  if (bookId) {
    const book = data.books.find((b) => b.id === bookId);
    if (!book) throw new MindTrackError("Buch nicht gefunden.");
    const sp = startPage ?? book.currentPage;
    if (sp < 0 || sp > book.totalPages) throw new MindTrackError(`Startseite muss zwischen 0 und ${book.totalPages} liegen.`);
    startPage = Math.floor(sp);
  }
  // Starting to read a wishlisted book takes it off the wishlist.
  const books = bookId ? data.books.map((b) => (b.id === bookId && b.wishlisted ? { ...b, wishlisted: false } : b)) : data.books;
  return {
    ...data,
    books,
    active: {
      category: input.category,
      title: input.title.trim(),
      bookId,
      startPage,
      startedAt: now,
      accumulatedMs: 0,
      runningSince: now,
    },
  };
}

export function pauseSession(data: AppData, now: number): AppData {
  return data.active ? { ...data, active: pauseActive(data.active, now) } : data;
}

export function resumeSession(data: AppData, now: number): AppData {
  return data.active ? { ...data, active: resumeActive(data.active, now) } : data;
}

export function cancelSession(data: AppData): AppData {
  return { ...data, active: null };
}

export interface FinishInput {
  endPage?: number | null;
  title?: string;
  note?: string;
}

export function finishSession(data: AppData, input: FinishInput, now: number): { data: AppData; session: Session } {
  const active = data.active;
  if (!active) throw new MindTrackError("Keine aktive Session.");
  const durationMs = elapsedMs(active, now);
  const book = active.bookId ? data.books.find((b) => b.id === active.bookId) ?? null : null;

  let startPage: number | null = null;
  let endPage: number | null = null;
  let pagesRead: number | null = null;
  if (book && active.startPage != null) {
    const ep = input.endPage;
    if (ep == null) throw new MindTrackError("Bitte die Endseite angeben.");
    const v = validatePages(active.startPage, ep, book.totalPages);
    if (!v.ok) throw new MindTrackError(v.error);
    startPage = active.startPage;
    endPage = Math.floor(ep);
    pagesRead = computePagesRead(startPage, endPage);
  }

  const title = (input.title ?? active.title).trim() || (book ? book.title : "");
  const session: Session = {
    id: newId(),
    category: active.category,
    title,
    note: (input.note ?? "").trim(),
    startedAt: active.startedAt,
    endedAt: now,
    durationMs,
    status: "completed",
    bookId: book?.id ?? null,
    bookTitle: book?.title ?? null,
    startPage,
    endPage,
    pagesRead,
    manual: false,
  };

  let next: AppData = { ...data, active: null, sessions: [session, ...data.sessions] };
  if (book && endPage != null) next = replaceBook(next, applyReadingPosition(book, endPage, now));
  return { data: next, session };
}

// ---------- Completed sessions ----------
export interface ManualInput {
  category: CategoryId;
  title: string;
  note: string;
  startedAt: number;
  durationMs: number;
  bookId: string | null;
  startPage: number | null;
  endPage: number | null;
  /** Set only for sessions brought in from another service. */
  source?: "strava";
  sourceId?: string;
}

export function addManualSession(data: AppData, input: ManualInput, now: number): { data: AppData; session: Session } {
  if (!(input.durationMs > 0)) throw new MindTrackError("Bitte eine Dauer größer als 0 angeben.");
  if (input.startedAt > now) throw new MindTrackError("Der Zeitpunkt darf nicht in der Zukunft liegen.");
  const book = input.category === "lesen" && input.bookId ? data.books.find((b) => b.id === input.bookId) ?? null : null;
  let startPage: number | null = null;
  let endPage: number | null = null;
  let pagesRead: number | null = null;
  if (book) {
    if (input.startPage == null || input.endPage == null) throw new MindTrackError("Bitte Start- und Endseite angeben.");
    const v = validatePages(input.startPage, input.endPage, book.totalPages);
    if (!v.ok) throw new MindTrackError(v.error);
    startPage = Math.floor(input.startPage);
    endPage = Math.floor(input.endPage);
    pagesRead = computePagesRead(startPage, endPage);
  }
  const session: Session = {
    id: newId(),
    category: input.category,
    title: input.title.trim() || (book ? book.title : ""),
    note: input.note.trim(),
    startedAt: input.startedAt,
    endedAt: input.startedAt + input.durationMs,
    durationMs: input.durationMs,
    status: "completed",
    bookId: book?.id ?? null,
    bookTitle: book?.title ?? null,
    startPage,
    endPage,
    pagesRead,
    manual: true,
    ...(input.source ? { source: input.source } : {}),
    ...(input.sourceId ? { sourceId: input.sourceId } : {}),
  };
  let next: AppData = { ...data, sessions: [session, ...data.sessions] };
  if (book && endPage != null) {
    const latest = latestSessionForBook(next.sessions, book.id);
    if (latest?.id === session.id) next = replaceBook(next, applyReadingPosition(book, endPage, now));
  }
  return { data: next, session };
}

export interface SessionPatch {
  /** Only for non-reading sessions; reading sessions carry book pages. */
  category?: string;
  title?: string;
  note?: string;
  startedAt?: number;
  durationMs?: number;
  startPage?: number | null;
  endPage?: number | null;
}

export function updateSession(data: AppData, id: string, patch: SessionPatch, now: number): AppData {
  const s = data.sessions.find((x) => x.id === id);
  if (!s) throw new MindTrackError("Session nicht gefunden.");
  const durationMs = patch.durationMs ?? s.durationMs;
  if (!(durationMs > 0)) throw new MindTrackError("Bitte eine Dauer größer als 0 angeben.");
  const startedAt = patch.startedAt ?? s.startedAt;
  const updated: Session = {
    ...s,
    category: patch.category && s.category !== "lesen" && patch.category !== "lesen" ? patch.category : s.category,
    title: patch.title != null ? patch.title.trim() : s.title,
    note: patch.note != null ? patch.note.trim() : s.note,
    startedAt,
    durationMs,
    endedAt: startedAt + durationMs,
  };
  if (s.startPage != null && s.endPage != null) {
    const sp = patch.startPage ?? s.startPage;
    const ep = patch.endPage ?? s.endPage;
    const book = s.bookId ? data.books.find((b) => b.id === s.bookId) : undefined;
    const v = validatePages(sp, ep, book?.totalPages ?? 0);
    if (!v.ok) throw new MindTrackError(v.error);
    updated.startPage = Math.floor(sp);
    updated.endPage = Math.floor(ep);
    updated.pagesRead = computePagesRead(sp, ep);
  }
  let next: AppData = { ...data, sessions: data.sessions.map((x) => (x.id === id ? updated : x)) };
  const book = s.bookId ? next.books.find((b) => b.id === s.bookId) : undefined;
  if (book && updated.endPage != null && updated.endPage !== s.endPage) {
    const latest = latestSessionForBook(next.sessions, book.id);
    if (latest?.id === id) next = replaceBook(next, applyReadingPosition(book, updated.endPage, now));
  }
  return next;
}

/**
 * Deleting the most recent reading session of a book rolls its position back
 * to that session's start page (only if the position still matches).
 */
export function deleteSession(data: AppData, id: string, now: number): AppData {
  const s = data.sessions.find((x) => x.id === id);
  if (!s) return data;
  let next: AppData = { ...data, sessions: data.sessions.filter((x) => x.id !== id) };
  const book = s.bookId ? data.books.find((b) => b.id === s.bookId) : undefined;
  if (book && s.startPage != null && s.endPage != null && book.currentPage === s.endPage) {
    const latest = latestSessionForBook(data.sessions, book.id);
    if (latest?.id === id) next = replaceBook(next, applyReadingPosition(book, s.startPage, now));
  }
  return next;
}
