import { useSyncExternalStore } from "react";
import { localRepository, defaultData, normalizeData, STORAGE_KEY, type MindTrackRepository } from "./repository";
import * as M from "./mutations";
import type { AppData } from "./types";

const repo: MindTrackRepository = localRepository;
let state: AppData | null = null;
const listeners = new Set<() => void>();

function current(): AppData {
  if (!state) state = repo.load();
  return state;
}

function commit(next: AppData) {
  repo.save(next);
  state = next;
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) {
      state = repo.load();
      listeners.forEach((l) => l());
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

const getServerSnapshot = () => null;

/** Returns null during SSR/hydration, then the persisted data. */
export function useAppDataOrNull(): AppData | null {
  return useSyncExternalStore(subscribe, current, getServerSnapshot);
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
  updateSession: (id: string, patch: M.SessionPatch) => commit(M.updateSession(current(), id, patch, now())),
  deleteSession: (id: string) => commit(M.deleteSession(current(), id, now())),
  exportJson: () => JSON.stringify(current(), null, 2),
  importJson: (json: string) => commit(normalizeData(JSON.parse(json))),
  resetAll: () => commit(defaultData()),
};

export { MindTrackError } from "./mutations";
