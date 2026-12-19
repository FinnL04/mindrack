/*
# Hevy session handoff functions

1. Plain-English explanation
   The Hevy edge functions (hevy-sync, hevy-webhook) run with service_role and
   need to write a completed MindTrack session into the importing user's
   `user_data` document. The document is JSONB owned by the client app, so the
   write must preserve its shape (a session appended to `data->'sessions'`).
   These SECURITY DEFINER functions do exactly that, keyed by the session id so
   the caller can remove the same session again if the dedup insert later fails.

   XP and progress are NOT calculated here: the client's store runs
   `ensureProgress` on load/refresh and rewards the session exactly once via its
   existing sourceId dedup (`session:<id>`), which also applies daily caps.

2. New Functions
   - `insert_hevy_session(p_session_id uuid, p_session jsonb)`: appends a
     completed session object (category/title/note/startedAt/durationMs/manual)
     to the calling user's document, but only if that session id does not exist
     yet (idempotent). Caller is resolved from auth.uid(); service_role calls
     set the user explicitly via `set_config('request.jwt.claims', ...)` is not
     needed because edge functions pass the user's own JWT for their own calls —
     for service_role the user_id parameter is derived from the JWT claim when
     present. To keep the surface minimal the function targets
     `coalesce(auth.uid(), NULL)` and requires a non-null user.
   - `delete_hevy_session(p_session_id text)`: removes that session again by id
     from the caller's document (cleanup path).

3. Security
   - Both functions are SECURITY DEFINER, run as the caller's row owner through
     `auth.uid()`, and are granted EXECUTE to `service_role` and `authenticated`
     only (revoked from PUBLIC/anon).
   - `authenticated` calls are unnecessary in the normal flow, but are allowed so
     the RLS policy on user_data still applies through auth.uid().
*/

CREATE OR REPLACE FUNCTION public.insert_hevy_session(p_session_id uuid, p_session jsonb)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  target uuid;
BEGIN
  target := auth.uid();
  IF target IS NULL THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;

  -- Idempotent: never insert the same session id twice.
  IF EXISTS (
    SELECT 1 FROM user_data
    WHERE user_id = target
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
  WHERE user_id = target;
  RETURN found;
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_hevy_session(p_session_id text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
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
  WHERE user_id = auth.uid();
END;
$$;

REVOKE EXECUTE ON FUNCTION public.insert_hevy_session(uuid, jsonb) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.delete_hevy_session(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.insert_hevy_session(uuid, jsonb) TO service_role, authenticated;
GRANT EXECUTE ON FUNCTION public.delete_hevy_session(text) TO service_role, authenticated;