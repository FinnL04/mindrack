import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { buildStravaAuthUrl, stravaActivityToSession, STRAVA_CALLBACK_PATH, type StravaActivity, type StravaSessionInput } from "./strava";

const TOKEN_URL = "https://www.strava.com/oauth/token";
const ACTIVITIES_URL = "https://www.strava.com/api/v3/athlete/activities";

interface StravaTokenResponse {
  access_token?: string;
  refresh_token?: string;
  /** Unix seconds. */
  expires_at?: number;
  athlete?: { id?: number; firstname?: string; lastname?: string };
}

function credentials(): { clientId: string; clientSecret: string } {
  const clientId = process.env["STRAVA_CLIENT_ID"];
  const clientSecret = process.env["STRAVA_CLIENT_SECRET"];
  if (!clientId || !clientSecret) throw new Error("Strava ist in MindTrack noch nicht eingerichtet.");
  return { clientId, clientSecret };
}

function athleteName(athlete: StravaTokenResponse["athlete"]): string | null {
  if (!athlete) return null;
  const name = [athlete.firstname, athlete.lastname].filter(Boolean).join(" ").trim();
  return name || null;
}

/** Is Strava set up at all, and is this account connected? */
export const getStravaStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const configured = Boolean(process.env["STRAVA_CLIENT_ID"] && process.env["STRAVA_CLIENT_SECRET"]);
    const { data, error } = await context.supabase
      .from("strava_connections")
      .select("athlete_name")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (error) throw error;
    return { configured, connected: Boolean(data), athleteName: data?.athlete_name ?? null };
  });

/** Builds the Strava consent page for this account. The caller keeps the state in sessionStorage. */
export const startStravaConnect = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { state: string }) => input)
  .handler(async ({ data }) => {
    const { clientId } = credentials();
    const request = getRequest();
    if (!request) throw new Error("Die Strava-Anmeldung muss aus der App starten.");
    const origin = new URL(request.url).origin;
    return { authorizationUrl: buildStravaAuthUrl({ clientId, redirectUri: `${origin}${STRAVA_CALLBACK_PATH}`, state: data.state }) };
  });

/** Swaps the one-time code from Strava for tokens and stores them on this account's row. */
export const completeStravaConnect = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { code: string }) => input)
  .handler(async ({ data, context }) => {
    const { clientId, clientSecret } = credentials();
    const res = await fetch(TOKEN_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ client_id: clientId, client_secret: clientSecret, code: data.code, grant_type: "authorization_code" }),
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`Strava konnte die Anmeldung nicht bestätigen (${res.status}).`);

    let token: StravaTokenResponse;
    try {
      token = JSON.parse(text) as StravaTokenResponse;
    } catch {
      throw new Error("Strava hat eine unerwartete Antwort geschickt.");
    }
    if (!token.access_token || !token.refresh_token) throw new Error("Strava hat keinen Zugangsschlüssel zurückgegeben.");

    const name = athleteName(token.athlete);
    const expiresAt = new Date((token.expires_at ?? Math.floor(Date.now() / 1000) + 3600) * 1000).toISOString();
    const { error } = await context.supabase.from("strava_connections").upsert(
      {
        user_id: context.userId,
        access_token: token.access_token,
        refresh_token: token.refresh_token,
        expires_at: expiresAt,
        athlete_id: token.athlete?.id ?? null,
        athlete_name: name,
      },
      { onConflict: "user_id" },
    );
    if (error) throw error;
    return { ok: true as const, athleteName: name };
  });

/** Forgets this account's Strava tokens. */
export const disconnectStrava = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { error } = await context.supabase.from("strava_connections").delete().eq("user_id", context.userId);
    if (error) throw error;
    return { ok: true as const };
  });

/**
 * Reads the athlete's activities of the last `days` days and returns them as session inputs.
 * Nothing is written here: the caller decides which ones are new and stores them locally.
 */
export const importStravaActivities = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { days: number }) => input)
  .handler(async ({ data, context }): Promise<{ connected: boolean; activities: StravaSessionInput[] }> => {
    const days = Math.max(1, Math.min(365, Math.floor(data.days)));
    const { data: conn, error } = await context.supabase
      .from("strava_connections")
      .select("access_token, refresh_token, expires_at")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (error) throw error;
    if (!conn) return { connected: false, activities: [] };

    let accessToken = conn.access_token;
    if (new Date(conn.expires_at).getTime() <= Date.now() + 60_000) {
      const { clientId, clientSecret } = credentials();
      const refreshed = await fetch(TOKEN_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ client_id: clientId, client_secret: clientSecret, grant_type: "refresh_token", refresh_token: conn.refresh_token }),
      });
      const refreshText = await refreshed.text();
      if (!refreshed.ok) throw new Error("Die Strava-Verbindung ist abgelaufen. Bitte verbinde Strava erneut.");
      let token: StravaTokenResponse;
      try {
        token = JSON.parse(refreshText) as StravaTokenResponse;
      } catch {
        throw new Error("Strava hat eine unerwartete Antwort geschickt.");
      }
      if (!token.access_token || !token.refresh_token) throw new Error("Die Strava-Verbindung ist abgelaufen. Bitte verbinde Strava erneut.");
      accessToken = token.access_token;
      const { error: saveError } = await context.supabase
        .from("strava_connections")
        .update({
          access_token: token.access_token,
          refresh_token: token.refresh_token,
          expires_at: new Date((token.expires_at ?? Math.floor(Date.now() / 1000) + 3600) * 1000).toISOString(),
        })
        .eq("user_id", context.userId);
      if (saveError) throw saveError;
    }

    const after = Math.floor((Date.now() - days * 86_400_000) / 1000);
    const collected: StravaActivity[] = [];
    for (let page = 1; page <= 5; page++) {
      const res = await fetch(`${ACTIVITIES_URL}?after=${after}&per_page=100&page=${page}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const text = await res.text();
      if (!res.ok) throw new Error(`Strava konnte die Aktivitäten nicht liefern (${res.status}).`);
      let batch: unknown;
      try {
        batch = JSON.parse(text);
      } catch {
        throw new Error("Strava hat eine unerwartete Antwort geschickt.");
      }
      if (!Array.isArray(batch) || batch.length === 0) break;
      collected.push(...(batch as StravaActivity[]));
      if (batch.length < 100) break;
    }

    return {
      connected: true,
      activities: collected.map(stravaActivityToSession).filter((a): a is StravaSessionInput => a !== null),
    };
  });
