/*
# Hevy integration tables

1. Plain-English explanation
   Adds two tables for the Hevy workout integration. MindTrack stores a user's
   whole app document in `user_data`; these tables hold only Hevy-specific data
   that must live server-side and must survive across devices.

2. New Tables
   - `hevy_connections`: one row per connected MindTrack user (if a user connects Hevy).
     Columns: `user_id` (matches `auth.users.id`), `hevy_api_key` (the user's Hevy
     personal API key, only readable by edge functions via service_role),
     `webhook_verified` (whether a webhook subscription was confirmed by Hevy),
     `last_synced_at` (last successful sync), `imported_count` (total workouts imported),
     `connected_at`, `updated_at`.
   - `hevy_imported_workouts`: log of imported workouts, one row per Hevy workout
     (unique key `hevy_workout_id` prevents double imports and double XP).
     Columns: `user_id`, `hevy_workout_id`, `session_id` (the MindTrack session id
     created in `user_data.data.sessions`), `workout_title`, `start_time`, `end_time`,
     `imported_at`.

3. Security
   - RLS enabled on both tables. Policies are scoped `TO authenticated` and
     restricted to `auth.uid() = user_id`, so each user only sees their own rows.
   - The `hevy_api_key` column is revoked from every client-facing role
     (anon, authenticated) via column-level grants: users can INSERT their key
     on connect but never read it back through the Data API. Edge functions use
     `service_role`, which sees everything.
   - Grants: `authenticated` can SELECT own rows (excluding the secret column) and
     DELETE own rows (needed for "disconnect"); INSERT of a connection happens
     through the `hevy-connect` edge function (service_role), not from the client.
   - `service_role` is granted everything both tables need for edge function queries.
*/

CREATE TABLE IF NOT EXISTS hevy_connections (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  hevy_api_key text NOT NULL,
  webhook_verified boolean NOT NULL DEFAULT false,
  last_synced_at timestamptz,
  imported_count integer NOT NULL DEFAULT 0,
  connected_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS hevy_imported_workouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  hevy_workout_id text NOT NULL,
  session_id text,
  workout_title text NOT NULL DEFAULT '',
  start_time timestamptz NOT NULL,
  end_time timestamptz NOT NULL,
  imported_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (hevy_workout_id)
);

CREATE INDEX IF NOT EXISTS hevy_imported_workouts_user_idx ON hevy_imported_workouts (user_id);

ALTER TABLE hevy_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE hevy_imported_workouts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "hevy_connections_select_own" ON hevy_connections;
CREATE POLICY "hevy_connections_select_own"
ON hevy_connections FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "hevy_connections_delete_own" ON hevy_connections;
CREATE POLICY "hevy_connections_delete_own"
ON hevy_connections FOR DELETE
TO authenticated
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "hevy_imported_workouts_select_own" ON hevy_imported_workouts;
CREATE POLICY "hevy_imported_workouts_select_own"
ON hevy_imported_workouts FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "hevy_imported_workouts_delete_own" ON hevy_imported_workouts;
CREATE POLICY "hevy_imported_workouts_delete_own"
ON hevy_imported_workouts FOR DELETE
TO authenticated
USING (auth.uid() = user_id);

-- Clients may read connection metadata but never the stored Hevy API key.
REVOKE ALL ON hevy_connections FROM anon, authenticated;
GRANT SELECT (user_id, webhook_verified, last_synced_at, imported_count, connected_at, updated_at) ON hevy_connections TO authenticated;
GRANT DELETE ON hevy_connections TO authenticated;

REVOKE ALL ON hevy_imported_workouts FROM anon, authenticated;
GRANT SELECT (id, user_id, hevy_workout_id, session_id, workout_title, start_time, end_time, imported_at) ON hevy_imported_workouts TO authenticated;
GRANT DELETE ON hevy_imported_workouts TO authenticated;

GRANT ALL ON hevy_connections TO service_role;
GRANT ALL ON hevy_imported_workouts TO service_role;