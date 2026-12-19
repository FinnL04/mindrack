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

/**
 * Hevy webhook endpoint. Hevy POSTs `{ type, workoutId }` when a connected user
 * saves a workout. Authentication is the shared secret in the Authorization
 * header (set as the edge function secret HEVY_WEBHOOK_SECRET and configured
 * the same way in the Hevy webhook subscription).
 *
 * The webhook only carries an id; the workout is fetched here with the stored
 * Hevy API key, so no credentials are ever in the browser.
 */
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: corsHeaders });
  try {
    const secret = Deno.env.get("HEVY_WEBHOOK_SECRET");
    if (!secret) return json({ error: "Webhook nicht konfiguriert." }, 500);
    const auth = req.headers.get("Authorization") ?? "";
    const expected = `Bearer ${secret}`;
    if (auth !== expected) return json({ error: "Nicht autorisiert." }, 401);

    const body = await req.json().catch(() => null);
    const workoutId = typeof body?.workoutId === "string" ? body.workoutId : "";
    if (!workoutId) return json({ error: "Ungültige Anfrage." }, 400);

    const service = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    );

    // Every connection that could own this workout is checked; only the key that
    // successfully reads the workout is the right account.
    const { data: connections } = await service.from("hevy_connections").select("user_id, hevy_api_key");
    if (!connections || connections.length === 0) return json({ ok: true, imported: 0 }, 200);

    for (const connection of connections) {
      const res = await fetch(`https://api.hevyapp.com/v1/workouts/${encodeURIComponent(workoutId)}`, {
        headers: { "api-key": connection.hevy_api_key, accept: "application/json" },
      });
      if (!res.ok) continue;
      const workout = await res.json().catch(() => null);
      if (!workout?.id || !workout?.start_time || !workout?.end_time) continue;

      // Duplicate protection: same workout id never imports twice.
      const existing = await service.from("hevy_imported_workouts").select("id").eq("hevy_workout_id", workout.id).maybeSingle();
      if (existing.data) return json({ ok: true, imported: 0, duplicate: true }, 200);

      const sessionId = crypto.randomUUID();
      const rpc = await service.rpc("insert_hevy_session", {
        p_user_id: connection.user_id,
        p_session_id: sessionId,
        p_session: {
          category: "fitness",
          title: (workout.title ?? "").trim() || "Workout",
          note: "Importiert aus Hevy",
          startedAt: new Date(workout.start_time).getTime(),
          durationMs: Math.max(60_000, new Date(workout.end_time).getTime() - new Date(workout.start_time).getTime()),
          manual: true,
        },
      });
      if (rpc.error) {
        console.error("hevy-webhook: session insert failed", rpc.error);
        continue;
      }
      const ins = await service.from("hevy_imported_workouts").insert({
        user_id: connection.user_id,
        hevy_workout_id: workout.id,
        session_id: sessionId,
        workout_title: (workout.title ?? "").trim() || "Workout",
        start_time: new Date(workout.start_time).toISOString(),
        end_time: new Date(workout.end_time).toISOString(),
      });
      if (ins.error) {
        console.error("hevy-webhook: dedup insert failed, cleaning up session", ins.error);
        await service.rpc("delete_hevy_session", { p_user_id: connection.user_id, p_session_id: sessionId });
        continue;
      }
      const { data: conn } = await service.from("hevy_connections").select("imported_count, last_synced_at").eq("user_id", connection.user_id).maybeSingle();
      await service.from("hevy_connections").update({
        imported_count: (conn?.imported_count ?? 0) + 1,
        last_synced_at: new Date().toISOString(),
      }).eq("user_id", connection.user_id);
      return json({ ok: true, imported: 1 }, 200);
    }
    // No connection's key could read this workout: not ours, ack anyway so Hevy stops retrying.
    return json({ ok: true, imported: 0 }, 200);
  } catch (err) {
    console.error("hevy-webhook:", err);
    return json({ error: "Unerwarteter Fehler." }, 500);
  }
});
