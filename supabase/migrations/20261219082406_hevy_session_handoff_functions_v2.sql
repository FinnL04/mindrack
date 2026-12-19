/*
# Hevy session handoff functions v2 (user_id parameter)

1. Plain-English explanation
   Fixes the previous version: the Hevy edge functions run with the server's
   service key, which has no signed-in user, so `auth.uid()` was null inside the
   functions and every insert failed. The functions now take the target user
   explicitly, but only accept it from a caller that is either that very user
   (auth.uid() = p_user_id) or the server itself (JWT role claim "service_role",
   which clients cannot forge because they do not hold that key).

2. Modified Functions
   - `insert_hevy_session(p_user_id uuid, p_session_id uuid, p_session jsonb)`:
     appends a completed session to that user's `user_data` document, idempotent
     per session id. Returns true when inserted, false when it already existed.
   - `delete_hevy_session(p_user_id uuid, p_session_id text)`: removes that
     session again by id (cleanup path when dedup registration fails).

3. Security
   - Still SECURITY DEFINER with fixed search_path.
   - Authorization check inside the function: caller must be the target user or
     the service role. EXECUTE stays revoked from PUBLIC/anon.
*/

CREATE OR REPLACE FUNCTION public.insert_hevy_session(p_user_id uuid, p_session_id uuid, p_session jsonb)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  caller uuid;
  caller_role text;
BEGIN
  caller := auth.uid();
  caller_role := auth.jwt()::json->>'role';
  IF caller IS NULL OR (caller <> p_user_id AND caller_role <> 'service_role') THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  IF EXISTS (
    SELECT 1 FROM user_data
    WHERE user_id = p_user_id
      AND EXISTS (
        SELECT 1
        FROM jsonb_array_elements(data->'sessions') s
        WHERE s->>'id' = p_session_id::text
      )
  ) THEN
    RETURN false;
  END IF;

  UPDATE user_data
  SET data = jsonb_set(
        data,
        '{sessions}',
        (data->'sessions') || jsonb_build_object(
          'id', p_session_id::text,
          'category', p_session->>'category',
          'title', p_session->>'title',
          'note', p_session->>'note',
          'startedAt', (p_session->>'startedAt')::bigint,
          'endedAt', (p_session->>'startedAt')::bigint + (p_session->>'durationMs')::bigint,
          'durationMs', (p_session->>'durationMs')::bigint,
          'status', 'completed',
          'bookId', NULL,
          'bookTitle', NULL,
          'startPage', NULL,
          'endPage', NULL,
          'pagesRead', NULL,
          'manual', true
        )::jsonb
      ),
      updated_at = now()
  WHERE user_id = p_user_id;
  RETURN found;
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_hevy_session(p_user_id uuid, p_session_id text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  caller uuid;
  caller_role text;
BEGIN
  caller := auth.uid();
  caller_role := auth.jwt()::json->>'role';
  IF caller IS NULL OR (caller <> p_user_id AND caller_role <> 'service_role') THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  UPDATE user_data
  SET data = jsonb_set(
        data,
        '{sessions}',
        COALESCE((
          SELECT jsonb_agg(s)
          FROM jsonb_array_elements(data->'sessions') s
          WHERE s->>'id' <> p_session_id
        ), '[]'::jsonb)
      ),
      updated_at = now()
  WHERE user_id = p_user_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.insert_hevy_session(uuid, uuid, jsonb) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.delete_hevy_session(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.insert_hevy_session(uuid, uuid, jsonb) TO service_role, authenticated;
GRANT EXECUTE ON FUNCTION public.delete_hevy_session(uuid, text) TO service_role, authenticated;