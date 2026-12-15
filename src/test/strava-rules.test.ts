import { describe, expect, it } from "vitest";
import { buildStravaAuthUrl, filterNewActivities, formatKilometres, stravaActivityToSession, STRAVA_SCOPES, type StravaActivity, type StravaSessionInput } from "@/lib/mindtrack/strava";
import type { Session } from "@/lib/mindtrack/types";

const activity = (over: Partial<StravaActivity> = {}): StravaActivity => ({
  id: 42,
  name: "Morgenlauf",
  type: "Run",
  description: "Locker",
  start_date: "2026-12-15T07:30:00Z",
  elapsed_time: 1800,
  distance: 5200,
  ...over,
});

const session = (sourceId?: string): Session =>
  ({
    id: `s-${sourceId ?? "none"}`,
    category: "fitness",
    title: "alt",
    note: "",
    startedAt: 0,
    endedAt: 1,
    durationMs: 1,
    status: "completed",
    bookId: null,
    bookTitle: null,
    startPage: null,
    endPage: null,
    pagesRead: null,
    manual: true,
    ...(sourceId ? { sourceId } : {}),
  }) as Session;

const input = (sourceId: string): StravaSessionInput => ({
  category: "fitness",
  title: sourceId,
  note: "",
  startedAt: 0,
  durationMs: 1000,
  source: "strava",
  sourceId,
});

describe("Strava-Verbindung", () => {
  it("baut die Einwilligungsseite mit Client, Rückkehrort, Zustand und Leserechten", () => {
    const url = new URL(buildStravaAuthUrl({ clientId: "12345", redirectUri: "https://mindrack.lovable.app/strava-callback", state: "abc" }));
    expect(url.origin + url.pathname).toBe("https://www.strava.com/oauth/authorize");
    expect(url.searchParams.get("client_id")).toBe("12345");
    expect(url.searchParams.get("response_type")).toBe("code");
    expect(url.searchParams.get("redirect_uri")).toBe("https://mindrack.lovable.app/strava-callback");
    expect(url.searchParams.get("state")).toBe("abc");
    expect(url.searchParams.get("scope")).toBe(STRAVA_SCOPES);
  });

  it("macht aus einer Aktivität eine Fitness-Session mit Dauer, Zeitpunkt und Strava-Kennung", () => {
    const s = stravaActivityToSession(activity());
    expect(s).not.toBeNull();
    expect(s?.category).toBe("fitness");
    expect(s?.title).toBe("Morgenlauf");
    expect(s?.durationMs).toBe(1_800_000);
    expect(s?.startedAt).toBe(Date.parse("2026-12-15T07:30:00Z"));
    expect(s?.sourceId).toBe("42");
    expect(s?.note).toBe("Locker · 5,2 km");
  });

  it("lehnt Aktivitäten ohne Dauer oder ohne Zeitpunkt ab", () => {
    expect(stravaActivityToSession(activity({ elapsed_time: 0 }))).toBeNull();
    expect(stravaActivityToSession(activity({ elapsed_time: undefined }))).toBeNull();
    expect(stravaActivityToSession(activity({ start_date: undefined, start_date_local: undefined }))).toBeNull();
    expect(stravaActivityToSession(activity({ start_date: "kein datum" }))).toBeNull();
  });

  it("nimmt den Typ als Namen, wenn die Aktivität keinen hat", () => {
    expect(stravaActivityToSession(activity({ name: "  " }))?.title).toBe("Run");
    expect(stravaActivityToSession(activity({ name: "", type: "" }))?.title).toBe("Strava-Aktivität");
  });

  it("importiert eine Aktivität nur einmal", () => {
    const existing = [session("42")];
    const fresh = filterNewActivities([input("42"), input("43"), input("43"), input("44")], existing);
    expect(fresh.map((a) => a.sourceId)).toEqual(["43", "44"]);
  });

  it("lässt Sessions ohne Strava-Kennung in Ruhe", () => {
    expect(filterNewActivities([input("1")], [session()]).map((a) => a.sourceId)).toEqual(["1"]);
  });

  it("zeigt Entfernungen in Kilometern an", () => {
    expect(formatKilometres(5200)).toBe("5,2 km");
    expect(formatKilometres(12340)).toBe("12 km");
    expect(formatKilometres(0)).toBe("");
    expect(formatKilometres(undefined)).toBe("");
  });
});
