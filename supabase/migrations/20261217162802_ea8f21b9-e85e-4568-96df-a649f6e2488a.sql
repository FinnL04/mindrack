REVOKE ALL ON public.strava_connections FROM authenticated, anon;
ALTER TABLE public.strava_connections DROP CONSTRAINT strava_connections_user_id_fkey;