import { describe, expect, it } from "vitest";
import { addDays, startOfDay } from "date-fns";
import { defaultData } from "@/lib/mindtrack/repository";
import { ensureProgress, levelFromXp, syncGoalProgress, syncSessionProgress, totalProgressPercent, totalXp, updateProgressSettings } from "@/lib/mindtrack/progress";
import type { AppData, Goal, Session } from "@/lib/mindtrack/types";

const MIN = 60_000;
const now = new Date(2026, 11, 12, 12, 0).getTime();

function session(overrides: Partial<Session> = {}): Session {
  return {
    id: "s1", category: "lesen", title: "Atomic Habits", note: "", startedAt: now - 30 * MIN, endedAt: now,
    durationMs: 30 * MIN, status: "completed", bookId: null, bookTitle: null, startPage: null, endPage: null, pagesRead: null, manual: false,
    ...overrides,
  };
}

function withSession(data: AppData, session: Session): AppData {
  return syncSessionProgress({ ...data, sessions: [...data.sessions, session] }, null, session, now);
}

function bindingGoal(overrides: Partial<Goal> = {}): Goal {
  return {
    id: "g1", name: "Täglich lesen", metric: "time", target: 60, timeUnit: "min", period: "daily",
    startDate: startOfDay(new Date(now)).getTime(), endDate: null, category: "all", description: "",
    createdAt: startOfDay(new Date(now)).getTime(), binding: true, paused: false, pauseRanges: [],
    ...overrides,
  };
}

describe("Aktivitäts-Belohnungen", () => {
  it("belohnt eine Session genau einmal, auch bei mehrfachem Abgleich", () => {
    const base = defaultData(now);
    const once = withSession(base, session());
    const twice = ensureProgress(once, now);
    expect(twice.progress.events.length).toBe(1);
    expect(totalXp(twice.progress.events)).toBe(15);
  });

  it("berechnet die Belohnung proportional zur Dauer", () => {
    const base = defaultData(now);
    const rewarded = withSession(base, session({ id: "s2", durationMs: 60 * MIN }));
    expect(totalXp(rewarded.progress.events)).toBe(30);
    expect(totalProgressPercent(rewarded.progress.events)).toBeCloseTo(0.8, 3);
  });

  it("hält das tägliche XP- und Progress-Limit ein", () => {
    const base = defaultData(now);
    const capped = updateProgressSettings(base, { ...base.progress.settings, dailyXpCap: 20, dailyProgressCap: 0.5 });
    const first = withSession(capped, session({ id: "s1", startedAt: now - 60 * MIN, durationMs: 60 * MIN }));
    const second = withSession(first, session({ id: "s2", startedAt: now - 30 * MIN, durationMs: 30 * MIN }));
    expect(totalXp(second.progress.events)).toBe(20);
    expect(totalProgressPercent(second.progress.events)).toBeCloseTo(0.5, 3);
  });

  it("rechnet bei der nächsten Session dieselben Tagesgrenzen neu, wenn der Tag wechselt", () => {
    const base = defaultData(now);
    const capped = updateProgressSettings(base, { ...base.progress.settings, dailyXpCap: 20 });
    const first = withSession(capped, session({ id: "s1" }));
    const tomorrow = now + 24 * 60 * MIN;
    const nextDay = syncSessionProgress(
      { ...first, sessions: [...first.sessions, session({ id: "s2", startedAt: tomorrow - 30 * MIN, endedAt: tomorrow, durationMs: 30 * MIN })] },
      null, session({ id: "s2", startedAt: tomorrow - 30 * MIN, endedAt: tomorrow, durationMs: 30 * MIN }), now,
    );
    expect(totalXp(nextDay.progress.events)).toBe(30);
  });
});

describe("Bearbeiten und Löschen", () => {
  it("hängt bei einer Änderung eine Korrektur an, statt die Historie umzuschreiben", () => {
    const base = withSession(defaultData(now), session());
    const eventsBefore = base.progress.events.length;
    const next = session({ durationMs: 60 * MIN });
    const edited = syncSessionProgress({ ...base, sessions: [next] }, session(), next, now);
    expect(edited.progress.events.length).toBe(eventsBefore + 2);
    expect(totalXp(edited.progress.events)).toBe(30);
  });

  it("zieht bei einer gelöschten Session die Belohnung per Korrektur zurück", () => {
    const base = withSession(defaultData(now), session());
    const deleted = syncSessionProgress({ ...base, sessions: [] }, session(), null, now);
    expect(totalXp(deleted.progress.events)).toBe(0);
    expect(totalProgressPercent(deleted.progress.events)).toBe(0);
    expect(deleted.progress.events.length).toBe(2);
  });
});

describe("Ziel-Abrechnung", () => {
  it("belohnt ein erreichtes Ziel mit Bonus-XP und Bonus-Prozent", () => {
    const base = withSession(defaultData(now), session({ id: "s1", durationMs: 60 * MIN, category: "lernen", title: "Mathe" }));
    base.goals.push(bindingGoal({ target: 45 }));
    const settled = syncGoalProgress(base, now);
    const goalEvents = settled.progress.events.filter((e) => e.kind === "goal_success");
    expect(goalEvents.length).toBe(1);
    expect(goalEvents[0]?.xp).toBe(50);
    expect(goalEvents[0]?.progressPercent).toBe(1);
  });

  it("zieht bei verfehltem verbindlichem Ziel Prozent, aber nie XP ab", () => {
    const base = defaultData(now);
    base.goals.push(bindingGoal());
    const yesterday = startOfDay(new Date(now)).getTime() - 24 * 60 * MIN;
    const settled = syncGoalProgress({ ...base, goals: [bindingGoal({ startDate: yesterday, createdAt: yesterday })] }, now);
    const missed = settled.progress.events.filter((e) => e.kind === "goal_missed");
    expect(missed.length).toBe(1);
    expect(missed[0]?.progressPercent).toBe(-0.5);
    expect(missed[0]?.xp).toBe(0);
    expect(totalXp(settled.progress.events)).toBe(0);
  });

  it("bestraft nicht verbindliche Ziele nicht", () => {
    const base = defaultData(now);
    base.goals.push(bindingGoal({ binding: false, startDate: now - 3 * 24 * 60 * MIN, createdAt: now - 3 * 24 * 60 * MIN }));
    const settled = syncGoalProgress(base, now);
    expect(settled.progress.events.length).toBe(0);
  });

  it("bestraft pausierte Ziele nicht", () => {
    const base = defaultData(now);
    base.goals.push(bindingGoal({ paused: true, pauseRanges: [{ start: now - 3 * 24 * 60 * MIN, end: null }], startDate: now - 3 * 24 * 60 * MIN, createdAt: now - 3 * 24 * 60 * MIN }));
    const settled = syncGoalProgress(base, now);
    expect(settled.progress.events.length).toBe(0);
  });

  it("rechnet jedes Zeitfenster nur einmal ab", () => {
    const base = defaultData(now);
    base.goals.push(bindingGoal({ target: 1 }));
    const once = syncGoalProgress(base, now);
    const twice = syncGoalProgress(once, now);
    expect(twice.progress.events.length).toBe(once.progress.events.length);
  });
});

describe("Level und Stabilität der Historie", () => {
  it("stuft an den Level-Grenzen korrekt hoch", () => {
    const settings = defaultData(now).progress.settings;
    expect(levelFromXp(0, settings).level).toBe(1);
    expect(levelFromXp(99, settings).level).toBe(1);
    expect(levelFromXp(100, settings).level).toBe(2);
    expect(levelFromXp(1_099, settings).level).toBe(2);
    expect(levelFromXp(1_100, settings).level).toBe(3);
  });

  it("ändert eine Settings-Anpassung keine historischen Werte", () => {
    const base = withSession(defaultData(now), session());
    const before = base.progress.events;
    const updated = updateProgressSettings(base, { ...base.progress.settings, goalSuccessXp: 999, dailyXpCap: 5 });
    expect(updated.progress.events).toEqual(before);
  });

  it("bleibt über viele Sessions stabil und lässt XP nie schrumpfen", () => {
    let data = defaultData(now);
    for (let i = 0; i < 120; i++) {
      const startedAt = startOfDay(new Date(now)).getTime() - (i % 5) * 24 * 60 * MIN - 60 * MIN;
      data = withSession(data, session({ id: `s${i}`, startedAt, durationMs: 45 * MIN }));
    }
    expect(totalXp(data.progress.events)).toBeGreaterThan(0);
    expect(totalProgressPercent(data.progress.events)).toBeGreaterThanOrEqual(0);
    expect(levelFromXp(totalXp(data.progress.events), data.progress.settings).level).toBeGreaterThan(1);
  });
});

describe("reward units", () => {
  function withUnit(unit: "pages" | "units" | "books", category = "lesen"): AppData {
    const d = defaultData();
    const s = d.progress.settings;
    return { ...d, progress: { ...d.progress, settings: { ...s, activityRewards: { ...s.activityRewards, [category]: { unit, referenceMinutes: unit === "pages" ? 10 : 1, xp: 10, progressPercent: 0.1 } } } } };
  }
  it("rewards reading per page", () => {
    expect(totalXp(withSession(withUnit("pages"), session({ pagesRead: 25 })).progress.events)).toBe(25);
  });
  it("rewards one unit per session regardless of duration", () => {
    expect(totalXp(withSession(withUnit("units", "fitness"), session({ category: "fitness", durationMs: 90 * MIN })).progress.events)).toBe(10);
  });
  it("rewards a book only when the session reaches its last page", () => {
    const base = withUnit("books");
    const data = { ...base, books: [{ id: "b1", title: "B", author: "", cover: "", totalPages: 200, currentPage: 200, status: "completed" as const, createdAt: now, completedAt: now }] };
    expect(totalXp(withSession(data, session({ bookId: "b1", startPage: 150, endPage: 200, pagesRead: 50 })).progress.events)).toBe(10);
    expect(totalXp(withSession(data, session({ bookId: "b1", startPage: 100, endPage: 150, pagesRead: 50 })).progress.events)).toBe(0);
  });
});
