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

function fail(status: number, message: string, detail?: unknown): Response {
  if (detail) console.error("hevy-sync:", detail);
  return json({ error: message }, status);
}

interface HevySet {
  weight_kg?: number | null;
  reps?: number | null;
  distance_kilometers?: number | null;
  duration_seconds?: number | null;
  type?: string | null;
}
interface HevyExercise {
  title?: string | null;
  exercise_template_id?: string | null;
  notes?: string | null;
  sets?: HevySet[];
}
interface HevyWorkout {
  id?: string;
  title?: string | null;
  description?: string | null;
  start_time?: string;
  end_time?: string;
  exercises?: HevyExercise[];
}

/** Formats one exercise with its sets into a compact human-readable summary (kept in German). */
function formatExercises(exercises: HevyExercise[]): string {
  const lines: string[] = [];
  for (const ex of exercises ?? []) {
    const name = ex.title?.trim() || "Übung";
    const sets = (ex.sets ?? []).filter((s) => (s.type ?? "normal") !== "warmup" || s.reps != null);
    if (sets.length === 0) {
      lines.push(`• ${name}`);
      continue;
    }
    const parts = sets.map((s) => {
      const bits: string[] = [];
      if (s.reps != null) bits.push(`${s.reps} Wdh.`);
      if (s.weight_kg != null && s.weight_kg !== 0) bits.push(`${s.weight_kg} kg`);
      if (s.distance_kilometers != null && s.distance_kilometers !== 0) bits.push(`${s.distance_kilometers} km`);
      if (s.duration_seconds != null && s.duration_seconds !== 0) bits.push(`${Math.round(s.duration_seconds / 60)} min`);
      return bits.length > 0 ? bits.join(" × ") : null;
    }).filter((p): p is string => p != null);
    lines.push(parts.length > 0 ? `• ${name}: ${parts.join(", ")}` : `• ${name}`);
  }
  return lines.join("\n");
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

    const { data: connection } = await service.from("hevy_connections").select("hevy_api_key, webhook_verified, last_synced_at, imported_count").eq("user_id", userId).maybeSingle();
    if (!connection) return fail(404, "Kein Hevy-Konto verbunden.");

    // One webhook subscription per Hevy account: (re)register and confirm it.
    const functionBase = `${Deno.env.get("SUPABASE_URL")}/functions/v1/hevy-webhook`;
    let webhookVerified = false;
    const subRes = await fetch("https://api.hevyapp.com/v1/webhook-subscription", {
      method: "POST",
      headers: { "api-key": connection.hevy_api_key, "content-type": "application/json" },
      body: JSON.stringify({ webhook_subscription: { url: functionBase, events: ["workout.created", "workout.updated"] } }),
    });
    if (subRes.ok || subRes.status === 409) webhookVerified = true;
    else console.warn("hevy-sync: webhook subscription failed", subRes.status, await subRes.text().catch(() => ""));

    // Page through recent workouts, newest first, until known ones appear or the page is short.
    const known = new Set<string>(
      (await service.from("hevy_imported_workouts").select("hevy_workout_id").eq("user_id", userId).data ?? [])
        .map((row: { hevy_workout_id: string }) => row.hevy_workout_id),
    );

    let fetched = 0;
    let newCount = 0;
    let latestStart: string | null = null;
    let stopped = false;
    for (let page = 1; page <= 5 && !stopped; page++) {
      const res = await fetch(`https://api.hevyapp.com/v1/workouts?page=${page}&pageSize=10`, {
        headers: { "api-key": connection.hevy_api_key, accept: "application/json" },
      });
      if (!res.ok) return fail(502, "Hevy ist gerade nicht erreichbar. Bitte später erneut versuchen.", await res.text().catch(() => ""));
      const payload = await res.json().catch(() => null);
      const workouts: HevyWorkout[] = Array.isArray(payload?.workouts) ? payload.workouts : [];
      if (workouts.length === 0) break;
      fetched += workouts.length;
      for (const w of workouts) {
        if (!w.id || known.has(w.id)) continue;
        const start = w.start_time ?? null;
        const end = w.end_time ?? start;
        if (!start || !end) continue;
        const startTime = new Date(start);
        const endTime = new Date(end);
        if (Number.isNaN(startTime.getTime()) || Number.isNaN(endTime.getTime())) continue;
        // MindTrack session: fitness category, title from Hevy, details as note.
        const sessionPayload = {
          p_session_id: crypto.randomUUID(),
          p_session: {
            category: "fitness",
            title: (w.title ?? "").trim() || "Workout",
            note: formatExercises(w.exercises ?? []),
            startedAt: startTime.getTime(),
            durationMs: Math.max(60_000, endTime.getTime() - startTime.getTime()),
            manual: true,
          },
        };
        const rpc = await service.rpc("insert_hevy_session", { p_user_id: userId, ...sessionPayload });
        if (rpc.error) return fail(500, "Der Import in dein MindTrack-Konto ist fehlgeschlagen.", rpc.error);
        // Race-safe dedup: the unique index rejects a workout imported twice.
        const ins = await service.from("hevy_imported_workouts").insert({
          user_id: userId,
          hevy_workout_id: w.id,
          session_id: sessionPayload.p_session_id,
          workout_title: (w.title ?? "").trim() || "Workout",
          start_time: startTime.toISOString(),
          end_time: endTime.toISOString(),
        });
        if (ins.error) {
          console.error("hevy-sync: duplicate insert, cleaning up session", ins.error);
          await service.rpc("delete_hevy_session", { p_user_id: userId, p_session_id: sessionPayload.p_session_id });
          continue;
        }
        newCount++;
        if (!latestStart || startTime.getTime() > new Date(latestStart).getTime()) latestStart = startTime.toISOString();
      }
      if (workouts.length < 10) break;
      // Stop once a full page contained no new workouts (everything older is known).
      if (newCount === 0) stopped = true;
      fetched += 0;
    }

    // Honest status: webhook registration result counts as automatic sync only when confirmed.
    const nowIso = new Date().toISOString();
    const nextSynced = webhookVerified ? nowIso : connection.last_synced_at;
    const { error: updErr } = await service.from("hevy_connections").update({
      webhook_verified: webhookVerified,
      last_synced_at: nextSynced,
      imported_count: connection.imported_count + newCount,
      updated_at: nowIso,
    }).eq("user_id", userId);
    if (updErr) return fail(500, "Der Sync-Status konnte nicht gespeichert werden.", updErr);

    return json({
      ok: true,
      imported: newCount,
      webhookVerified,
      lastSyncedAt: nextSynced,
      importedTotal: connection.imported_count + newCount,
    }, 200);
  } catch (err) {
    return fail(500, "Unerwarteter Fehler. Bitte später erneut versuchen.", err);
  }
});
