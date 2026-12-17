/**
 * Pure Strava helpers: no secrets, no network. Everything here runs in the browser
 * and in tests, so the mapping rules can be checked without a Strava account.
 */
import { addManualSession } from "./mutations";
import type { AppData, Session } from "./types";

/** What MindTrack asks Strava for: read the athlete's own activities and their name. */
export const STRAVA_SCOPES = "activity:read_all,profile:read_all";
export const STRAVA_AUTH_ENDPOINT = "https://www.strava.com/oauth/authorize";
/** Where the user lands back after consenting. Must sit under the registered callback domain. */
export const STRAVA_CALLBACK_PATH = "/strava-callback";
/** Session storage key holding the anti-forgery state while the user is at Strava. */
export const STRAVA_STATE_KEY = "mindtrack:strava-state";

export interface StravaActivity {
  id: number;
  name?: string;
  type?: string;
  description?: string;
  /** UTC, e.g. "2026-12-15T10:30:00Z". */
  start_date?: string;
  /** Local time without zone, e.g. "2026-12-15T11:30:00Z". */
  start_date_local?: string;
  /** Seconds. */
  elapsed_time?: number;
  /** Meters. */
  distance?: number;
}

export interface StravaSessionInput {
  category: "fitness";
  title: string;
  note: string;
  startedAt: number;
  durationMs: number;
  source: "strava";
  sourceId: string;
}

export function buildStravaAuthUrl(params: { clientId: string; redirectUri: string; state: string }): string {
  const url = new URL(STRAVA_AUTH_ENDPOINT);
  url.searchParams.set("client_id", params.clientId);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("redirect_uri", params.redirectUri);
  url.searchParams.set("scope", STRAVA_SCOPES);
  url.searchParams.set("state", params.state);
  return url.toString();
}

/** "12,3 km" – empty string when there is nothing sensible to show. */
export function formatKilometres(meters: number | undefined): string {
  if (meters == null || !(meters > 0)) return "";
  const km = meters / 1000;
  return `${km.toFixed(km < 10 ? 1 : 0).replace(".", ",")} km`;
}

/**
 * Turns one Strava activity into a MindTrack session.
 * Returns null for anything without a usable start time or a duration of zero,
 * so a broken activity can never create an empty session.
 */
export function stravaActivityToSession(activity: StravaActivity): StravaSessionInput | null {
  const seconds = activity.elapsed_time ?? 0;
  if (!Number.isSafeInteger(activity.id) || activity.id <= 0 || !Number.isFinite(seconds) || !(seconds > 0)) return null;

  const raw = activity.start_date ?? activity.start_date_local;
  if (!raw) return null;
  const startedAt = Date.parse(raw);
  if (!Number.isFinite(startedAt)) return null;

  const title = (activity.name ?? "").trim() || (activity.type ?? "").trim() || "Strava-Aktivität";
  const noteParts: string[] = [];
  const description = (activity.description ?? "").trim();
  if (description) noteParts.push(description);
  const km = formatKilometres(activity.distance);
  if (km) noteParts.push(km);

  return {
    category: "fitness",
    title,
    note: noteParts.join(" · "),
    startedAt,
    durationMs: Math.round(seconds * 1000),
    source: "strava",
    sourceId: String(activity.id),
  };
}

/**
 * Keeps only activities MindTrack does not have yet. The Strava activity id is stored on the
 * session, so importing the same range twice never doubles up time or XP.
 */
export function filterNewActivities(activities: StravaSessionInput[], existing: Session[]): StravaSessionInput[] {
  const known = new Set<string>();
  for (const s of existing) {
    if (typeof s.sourceId === "string" && s.sourceId) known.add(s.sourceId);
  }
  const seen = new Set<string>();
  return activities.filter((a) => {
    if (known.has(a.sourceId) || seen.has(a.sourceId)) return false;
    seen.add(a.sourceId);
    return true;
  });
}

/** Apply a batch against the latest data, not a stale screen snapshot. */
export function applyStravaSessions(data: AppData, inputs: StravaSessionInput[], now: number) {
  let next = data;
  let added = 0;
  for (const input of filterNewActivities(inputs, data.sessions)) {
    try {
      next = addManualSession(next, { ...input, bookId: null, startPage: null, endPage: null }, now).data;
      added++;
    } catch { /* Skip unusable activities without blocking the batch. */ }
  }
  return { data: next, added };
}
