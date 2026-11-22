import type { ActiveSession, Book, BookStatus } from "./types";

/** Active elapsed time from timestamps — independent of how often the UI re-renders. */
export function elapsedMs(active: Pick<ActiveSession, "accumulatedMs" | "runningSince">, now: number): number {
  const running = active.runningSince != null ? Math.max(0, now - active.runningSince) : 0;
  return active.accumulatedMs + running;
}

export function pauseActive(active: ActiveSession, now: number): ActiveSession {
  if (active.runningSince == null) return active;
  return { ...active, accumulatedMs: elapsedMs(active, now), runningSince: null };
}

export function resumeActive(active: ActiveSession, now: number): ActiveSession {
  if (active.runningSince != null) return active;
  return { ...active, runningSince: now };
}

/** Pages read is always end − start; never negative. */
export function computePagesRead(startPage: number, endPage: number): number {
  return Math.max(0, Math.floor(endPage) - Math.floor(startPage));
}

export type PageValidation = { ok: true } | { ok: false; error: string };

export function validatePages(startPage: number, endPage: number, totalPages: number): PageValidation {
  if (!Number.isFinite(startPage) || !Number.isFinite(endPage)) return { ok: false, error: "Bitte gültige Seitenzahlen eingeben." };
  if (startPage < 0) return { ok: false, error: "Die Startseite darf nicht negativ sein." };
  if (endPage < startPage) return { ok: false, error: "Die Endseite muss größer oder gleich der Startseite sein." };
  if (totalPages > 0 && endPage > totalPages) return { ok: false, error: `Das Buch hat nur ${totalPages} Seiten.` };
  return { ok: true };
}

export function statusForPage(currentPage: number, totalPages: number): BookStatus {
  if (totalPages > 0 && currentPage >= totalPages) return "completed";
  if (currentPage > 0) return "reading";
  return "not_started";
}

/** Apply a new reading position to a book, keeping status and completion date consistent. */
export function applyReadingPosition(book: Book, page: number, now: number): Book {
  const clamped = Math.max(0, Math.min(Math.floor(page), book.totalPages || Math.floor(page)));
  const status = statusForPage(clamped, book.totalPages);
  return {
    ...book,
    currentPage: clamped,
    status,
    wishlisted: clamped > 0 ? false : (book.wishlisted ?? false),
    completedAt: status === "completed" ? (book.completedAt ?? now) : null,
  };
}

export function bookProgress(book: Pick<Book, "currentPage" | "totalPages">): number {
  if (!book.totalPages) return 0;
  return Math.min(100, Math.round((book.currentPage / book.totalPages) * 100));
}

/**
 * Topic suggestions for a category: the user's most recent distinct titles first
 * (newest first), then the category's defaults, without duplicates (case-insensitive).
 */
export function topicSuggestions(
  sessions: ReadonlyArray<{ category: string; title: string; startedAt: number }>,
  category: string,
  defaults: readonly string[],
  limit = 6,
  maxRecent = 4,
): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const add = (t: string) => {
    const key = t.trim().toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    out.push(t.trim());
    return true;
  };
  const recent = [...sessions].filter((s) => s.category === category).sort((a, b) => b.startedAt - a.startedAt);
  let recentCount = 0;
  for (const s of recent) {
    if (recentCount >= maxRecent || out.length >= limit) break;
    if (add(s.title)) recentCount++;
  }
  for (const d of defaults) {
    if (out.length >= limit) break;
    add(d);
  }
  return out;
}

/** Combine a local calendar day (yyyy-MM-dd) and a time (HH:mm) into a timestamp. */
export function combineDayAndTime(day: string, time: string): number {
  const [y, mo, d] = day.split("-").map(Number);
  const [h, mi] = time.split(":").map(Number);
  if (!y || !mo || !d || h == null || mi == null || Number.isNaN(h) || Number.isNaN(mi)) return Number.NaN;
  return new Date(y, mo - 1, d, h, mi, 0, 0).getTime();
}
