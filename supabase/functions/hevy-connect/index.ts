import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

/** Generic error for the client; detail goes to the console only. */
function fail(status: number, message: string, detail?: unknown): Response {
  if (detail) console.error("hevy-connect:", detail);
  return json({ error: message }, status);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: corsHeaders });
  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? "",
      { global: { headers: { Authorization: authHeader } } },
    );
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData?.user) return fail(401, "Nicht angemeldet.", userError);
    const userId = userData.user.id;

    const service = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    );

    if (req.method === "DELETE") {
      // Client deletes its own app document rows via RLS; the secret row is removed here.
      const { error: delErr } = await service.from("hevy_connections").delete().eq("user_id", userId);
      if (delErr) return fail(500, "Das Trennen ist fehlgeschlagen.", delErr);
      return json({ ok: true }, 200);
    }

    if (req.method !== "POST") return fail(405, "Nicht erlaubt.");

    const body = await req.json().catch(() => null);
    const apiKey = typeof body?.apiKey === "string" ? body.apiKey.trim() : "";
    if (!apiKey || apiKey.length < 8 || apiKey.length > 200) return fail(400, "Bitte einen gültigen Hevy API-Key eingeben.");

    // The key acts as the Hevy account: if it is wrong, Hevy rejects the first call.
    const infoRes = await fetch("https://api.hevyapp.com/v1/user/info", {
      headers: { "api-key": apiKey, accept: "application/json" },
    });
    if (infoRes.status === 401 || infoRes.status === 403) {
      return fail(401, "Hevy hat diesen API-Key abgelehnt. Prüfe den Key in den Hevy-Einstellungen (Hevy Pro erforderlich).");
    }
    if (!infoRes.ok) return fail(502, "Hevy ist gerade nicht erreichbar. Bitte später erneut versuchen.", await infoRes.text());
    const info = await infoRes.json().catch(() => null);
    const username = typeof info?.username === "string" && info.username ? info.username : "Hevy-Konto";

    const now = new Date().toISOString();
    const { error: upsertErr } = await service.from("hevy_connections").upsert({
      user_id: userId,
      hevy_api_key: apiKey,
      webhook_verified: false,
      last_synced_at: null,
      imported_count: 0,
      connected_at: now,
      updated_at: now,
    }, { onConflict: "user_id" });
    if (upsertErr) return fail(500, "Das Speichern der Verbindung ist fehlgeschlagen.", upsertErr);
    return json({ ok: true, username }, 200);
  } catch (err) {
    return fail(500, "Unerwarteter Fehler. Bitte später erneut versuchen.", err);
  }
});
