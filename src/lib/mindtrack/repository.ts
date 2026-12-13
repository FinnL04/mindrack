import type { AppData } from "./types";
import { defaultProgress, normalizeProgress } from "./progress";

/**
 * Persistence boundary. The app only talks to this interface, so a cloud
 * implementation (e.g. a database with user accounts) can replace localStorage later.
 */
export interface MindTrackRepository {
  load(): AppData;
  save(data: AppData): void;
}

export const STORAGE_KEY = "mindtrack:v1";

export function defaultData(now = Date.now()): AppData {
  return {
    version: 1,
    profile: { name: "", avatar: "", weeklyGoalMinutes: 300, createdAt: now },
    books: [],
    sessions: [],
    customCategories: [],
    deletedCategories: [],
    goals: [],
    active: null,
    progress: defaultProgress(),
  };
}

/** Accepts unknown JSON and returns a well-formed AppData (used on load and import). */
export function normalizeData(raw: unknown): AppData {
  const base = defaultData();
  if (!raw || typeof raw !== "object") return base;
  const r = raw as Partial<AppData>;
  return {
    version: 1,
    profile: { ...base.profile, ...(r.profile ?? {}) },
    books: Array.isArray(r.books) ? r.books : [],
    sessions: Array.isArray(r.sessions) ? r.sessions : [],
    customCategories: Array.isArray(r.customCategories) ? r.customCategories : [],
    deletedCategories: Array.isArray(r.deletedCategories) ? r.deletedCategories.filter((x): x is string => typeof x === "string") : [],
    goals: Array.isArray(r.goals) ? r.goals.map((g) => ({
      ...g,
      binding: g.binding ?? false,
      paused: g.paused ?? false,
      pauseRanges: Array.isArray(g.pauseRanges) ? g.pauseRanges : [],
    })) : [],
    active: r.active ?? null,
    progress: normalizeProgress(r.progress),
  };
}

export const localRepository: MindTrackRepository = {
  load() {
    if (typeof window === "undefined") return defaultData();
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      return raw ? normalizeData(JSON.parse(raw)) : defaultData();
    } catch {
      return defaultData();
    }
  },
  save(data) {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (e) {
      console.error("MindTrack: Speichern fehlgeschlagen", e);
      throw new Error("Speicher voll – bitte kleinere Coverbilder verwenden.");
    }
  },
};
