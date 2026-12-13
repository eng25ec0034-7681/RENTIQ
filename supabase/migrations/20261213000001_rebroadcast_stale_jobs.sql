-- Re-broadcast jobs nobody accepted, give up after 5 attempts

ALTER TABLE public.print_jobs  ADD COLUMN IF NOT EXISTS broadcast_count int NOT NULL DEFAULT 0;
ALTER TABLE public.parcel_jobs ADD COLUMN IF NOT EXISTS broadcast_count int NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION public.rebroadcast_stale_jobs()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT j.id AS job_id, 'PRINT' AS kind, j.broadcast_count
    FROM public.print_jobs j
    WHERE upper(j.status) = 'SEARCHING_PARTNER'
      AND j.created_at < now() - interval '2 minutes'
    UNION ALL
    SELECT j.id, 'PARCEL', j.broadcast_count
    FROM public.parcel_jobs j
    WHERE upper(j.status) = 'SEARCHING_PARTNER'
      AND j.created_at < now() - interval '2 minutes'
  LOOP
    IF r.broadcast_count >= 5 THEN
      IF r.kind = 'PRINT' THEN
        UPDATE public.print_jobs SET status = 'NO_PARTNER_FOUND' WHERE id = r.job_id;
      ELSE
        UPDATE public.parcel_jobs SET status = 'NO_PARTNER_FOUND' WHERE id = r.job_id;
      END IF;
    ELSE
      IF r.kind = 'PRINT' THEN
        INSERT INTO public.print_job_offers (job_id, partner_id, status)
        SELECT r.job_id, pp.user_id, 'OFFERED'
        FROM public.partner_profiles pp
        WHERE pp.is_approved AND pp.is_online
          AND NOT EXISTS (
            SELECT 1 FROM public.print_job_offers o
            WHERE o.job_id = r.job_id AND o.partner_id = pp.user_id)
        ON CONFLICT DO NOTHING;

        UPDATE public.print_jobs SET broadcast_count = broadcast_count + 1 WHERE id = r.job_id;
      ELSE
        INSERT INTO public.parcel_job_offers (job_id, partner_id, status)
        SELECT r.job_id, pp.user_id, 'OFFERED'
        FROM public.partner_profiles pp
        WHERE pp.is_approved AND pp.is_online
          AND NOT EXISTS (
            SELECT 1 FROM public.parcel_job_offers o
            WHERE o.job_id = r.job_id AND o.partner_id = pp.user_id)
        ON CONFLICT DO NOTHING;

        UPDATE public.parcel_jobs SET broadcast_count = broadcast_count + 1 WHERE id = r.job_id;
      END IF;
    END IF;
  END LOOP;
END;
$$;

CREATE EXTENSION IF NOT EXISTS pg_cron;

SELECT cron.unschedule('rebroadcast-stale-jobs')
WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'rebroadcast-stale-jobs');

SELECT cron.schedule(
  'rebroadcast-stale-jobs',
  '* * * * *',
  $$SELECT public.rebroadcast_stale_jobs();$$
);
