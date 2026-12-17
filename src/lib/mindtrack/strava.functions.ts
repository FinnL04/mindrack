import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";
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
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    setResponseHeader("Cache-Control", "no-store");
    const { data, error } = await supabaseAdmin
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
  .inputValidator((input) => z.object({ state: z.string().min(1).max(100) }).parse(input))
  .handler(async ({ data, context }) => {
    const { clientId } = credentials();
    const { signState } = await import("./stravaCrypto.server");
    const state = await signState(context.userId, data.state);
    return { state, authorizationUrl: buildStravaAuthUrl({ clientId, redirectUri: `https://mindrack.lovable.app${STRAVA_CALLBACK_PATH}`, state }) };
  });

/** Swaps the one-time code from Strava for tokens and stores them on this account's row. */
export const completeStravaConnect = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ code: z.string().min(1).max(2048), state: z.string().min(1).max(2048) }).parse(input))
  .handler(async ({ data, context }) => {
    const { encryptToken, verifyState } = await import("./stravaCrypto.server");
    await verifyState(data.state, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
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
    const { error } = await supabaseAdmin.from("strava_connections").upsert(
      {
        user_id: context.userId,
        access_token: await encryptToken(token.access_token),
        refresh_token: await encryptToken(token.refresh_token),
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
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("strava_connections").delete().eq("user_id", context.userId);
    if (error) throw error;
    return { ok: true as const };
  });

/**
 * Reads the athlete's activities of the last `days` days and returns them as session inputs.
 * Nothing is written here: the caller decides which ones are new and stores them locally.
 */
export const importStravaActivities = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ days: z.number().int().min(1).max(365) }).parse(input))
  .handler(async ({ data, context }): Promise<{ connected: boolean; activities: StravaSessionInput[] }> => {
    const { encryptToken, decryptToken } = await import("./stravaCrypto.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const days = Math.max(1, Math.min(365, Math.floor(data.days)));
    const { data: conn, error } = await supabaseAdmin
      .from("strava_connections")
      .select("access_token, refresh_token, expires_at")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (error) throw error;
    if (!conn) return { connected: false, activities: [] };

    let accessToken = await decryptToken(conn.access_token);
    if (new Date(conn.expires_at).getTime() <= Date.now() + 60_000) {
      const { clientId, clientSecret } = credentials();
      const refreshed = await fetch(TOKEN_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ client_id: clientId, client_secret: clientSecret, grant_type: "refresh_token", refresh_token: await decryptToken(conn.refresh_token) }),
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
      const { error: saveError } = await supabaseAdmin
        .from("strava_connections")
        .update({
          access_token: await encryptToken(token.access_token),
          refresh_token: await encryptToken(token.refresh_token),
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
      if (page === 5) throw new Error("Dieser Zeitraum enthält zu viele Aktivitäten. Bitte wähle einen kürzeren Zeitraum.");
    }

    return {
      connected: true,
      activities: collected.map(stravaActivityToSession).filter((a): a is StravaSessionInput => a !== null),
    };
  });
