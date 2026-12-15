import { useSyncExternalStore } from "react";
import { defaultData, normalizeData, STORAGE_KEY } from "./repository";
import * as M from "./mutations";
import * as G from "./goals";
import type { AppData, ProgressSettings } from "./types";
import type { StravaSessionInput } from "./strava";
import * as P from "./progress";

import { pullCloud, pushCloud } from "./cloud";
import { setCustomCategories } from "./categories";

/**
 * Data lives in the cloud per account; a local copy (per user) makes the app start instantly
 * and keeps working offline. Every change is saved locally right away and pushed to the cloud
 * shortly after; other devices pick it up when the app comes back into focus.
 */
let userId: string | null = null;
let state: AppData | null = null;
let pushTimer: number | null = null;
let pushing: Promise<void> | null = null;
const listeners = new Set<() => void>();
const localKey = (id: string) => `${STORAGE_KEY}:${id}`;

function emit() {
  setCustomCategories(state?.customCategories ?? [], state?.deletedCategories ?? []);
  listeners.forEach((l) => l());
}

function readLocal(key: string): AppData | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? normalizeData(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

function writeLocal(data: AppData) {
  if (!userId) return;
  try {
    window.localStorage.setItem(localKey(userId), JSON.stringify(data));
  } catch (e) {
    console.error("MindTrack: lokales Speichern fehlgeschlagen", e);
  }
}

function current(): AppData {
  if (!state) throw new Error("Daten werden noch geladen.");
  return state;
}

async function flush() {
  if (pushTimer) window.clearTimeout(pushTimer);
  pushTimer = null;
  if (!userId || !state) return;
  const id = userId,
    data = state;
  pushing = pushCloud(id, data).catch((e) => console.error("MindTrack: Cloud-Speichern fehlgeschlagen", e));
  await pushing;
  pushing = null;
}

function commit(next: AppData) {
  const synced = P.ensureProgress(next, Date.now());
  state = synced;
  writeLocal(synced);
  emit();
  if (pushTimer) window.clearTimeout(pushTimer);
  pushTimer = window.setTimeout(() => void flush(), 600);
}

async function refresh() {
  if (!userId || pushTimer || pushing) return;
  try {
    const remote = await pullCloud(userId);
    if (remote && !pushTimer && JSON.stringify(remote.data) !== JSON.stringify(state)) {
      const synced = P.ensureProgress(remote.data, Date.now());
      if (synced !== remote.data) commit(synced);
      else {
        state = remote.data;
        writeLocal(remote.data);
        emit();
      }
    }
  } catch (e) {
    console.error("MindTrack: Cloud-Laden fehlgeschlagen", e);
  }
}

/** Load the signed-in user's data: cloud wins; on first sign-in this device's existing data is uploaded. */
export async function connectUser(id: string) {
  if (userId === id && state) return;
  userId = id;
  state = readLocal(localKey(id));
  if (state) emit();
  try {
    const remote = await pullCloud(id);
    if (userId !== id) return;
    if (remote) {
      state = remote.data;
    } else {
      // First time in the cloud: take what this device already had (also data from before accounts existed).
      state = state ?? readLocal(STORAGE_KEY) ?? defaultData();
      await pushCloud(id, state);
    }
    const synced = P.ensureProgress(state, Date.now());
    if (synced !== state) {
      state = synced;
      await pushCloud(id, state);
    }
    writeLocal(state);
  } catch (e) {
    console.error("MindTrack: Cloud-Laden fehlgeschlagen", e);
    state = state ?? defaultData();
  }
  emit();
}

export async function disconnectUser() {
  await flush();
  userId = null;
  state = null;
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onVisible = () => {
    if (document.visibilityState === "visible") void refresh();
    else void flush();
  };
  document.addEventListener("visibilitychange", onVisible);
  window.addEventListener("focus", onVisible);
  return () => {
    listeners.delete(listener);
    document.removeEventListener("visibilitychange", onVisible);
    window.removeEventListener("focus", onVisible);
  };
}

const getSnapshot = () => state;
const getServerSnapshot = () => null;

/** Returns null until the account's data is loaded. */
export function useAppDataOrNull(): AppData | null {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

/** For pages rendered inside the ready app shell. */
export function useAppData(): AppData {
  return useSyncExternalStore(subscribe, current, current);
}

const now = () => Date.now();

export const actions = {
  updateProfile: (p: Parameters<typeof M.updateProfile>[1]) => commit(M.updateProfile(current(), p)),
  addBook: (input: M.BookInput) => {
    const r = M.addBook(current(), input, now());
    commit(r.data);
    return r.id;
  },
  updateBook: (id: string, patch: Partial<M.BookInput>) => commit(M.updateBook(current(), id, patch, now())),
  setBookWishlisted: (id: string, wishlisted: boolean) => commit(M.setBookWishlisted(current(), id, wishlisted)),
  markBookCompleted: (id: string) => commit(M.markBookCompleted(current(), id, now())),
  deleteBook: (id: string) => commit(M.deleteBook(current(), id)),
  startSession: (input: M.StartInput) => commit(M.startSession(current(), input, now())),
  pauseSession: () => commit(M.pauseSession(current(), now())),
  resumeSession: () => commit(M.resumeSession(current(), now())),
  cancelSession: () => commit(M.cancelSession(current())),
  finishSession: (input: M.FinishInput) => {
    const r = M.finishSession(current(), input, now());
    commit(r.data);
    return r.session;
  },
  addManualSession: (input: M.ManualInput) => {
    const r = M.addManualSession(current(), input, now());
    commit(r.data);
    return r.session;
  },
  /** Stores imported Strava activities; anything that breaks the session rules is skipped. */
  importStravaSessions: (inputs: StravaSessionInput[]) => {
    let next = current();
    let added = 0;
    for (const input of inputs) {
      try {
        next = M.addManualSession(next, { ...input, bookId: null, startPage: null, endPage: null }, now()).data;
        added++;
      } catch {
        // One unusable activity must not block the rest of the import.
      }
    }
    if (added > 0) commit(next);
    return added;
  },
  updateSession: (id: string, patch: M.SessionPatch) => {
    const before = current();
    const previous = before.sessions.find((s) => s.id === id) ?? null;
    const updated = M.updateSession(before, id, patch, now());
    const session = updated.sessions.find((s) => s.id === id) ?? null;
    commit(P.syncSessionProgress(updated, previous, session, now()));
  },
  deleteSession: (id: string) => {
    const before = current();
    const previous = before.sessions.find((s) => s.id === id) ?? null;
    commit(P.syncSessionProgress(M.deleteSession(before, id, now()), previous, null, now()));
  },
  addCategory: (input: G.CategoryInput) => {
    const r = G.addCategory(current(), input, now());
    commit(r.data);
    return r.id;
  },
  updateCategory: (id: string, input: G.CategoryInput) => commit(G.updateCategory(current(), id, input)),
  deleteCategory: (id: string) => commit(G.deleteCategory(current(), id)),
  restoreCategory: (id: string) => commit(G.restoreDeletedCategory(current(), id)),
  addGoal: (input: G.GoalInput) => {
    const r = G.addGoal(current(), input, now());
    commit(r.data);
    return r.id;
  },
  updateGoal: (id: string, input: G.GoalInput) => commit(G.updateGoal(current(), id, input, now())),
  deleteGoal: (id: string) => commit(G.deleteGoal(current(), id)),
  setGoalPaused: (id: string, paused: boolean) => commit(G.setGoalPaused(current(), id, paused, now())),
  updateProgressSettings: (settings: ProgressSettings) => {
    // Settle everything pending with the old values before new settings can apply.
    const settled = P.ensureProgress(current(), now());
    commit(P.updateProgressSettings(settled, settings));
  },
  syncProgress: () => {
    const synced = P.ensureProgress(current(), now());
    if (synced !== current()) commit(synced);
  },
  exportJson: () => JSON.stringify(current(), null, 2),
  importJson: (json: string) => commit(normalizeData(JSON.parse(json))),
  resetAll: () => commit(defaultData()),
};

export function sessionReward(sessionId: string) {
  return P.rewardForSession(current(), sessionId);
}

export { MindTrackError } from "./mutations";
