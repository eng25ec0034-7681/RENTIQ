-- Phase 7b: Active-only order contacts & partner rating on get_order_partner_contact
-- Ensures partner/customer contact details are only returned while a job is accepted
-- and not COMPLETED, CANCELLED, EXPIRED, or NO_PARTNER_FOUND.

-- 1. Update public.get_my_active_jobs() to also exclude EXPIRED and NO_PARTNER_FOUND
DROP FUNCTION IF EXISTS public.get_my_active_jobs();

CREATE OR REPLACE FUNCTION public.get_my_active_jobs()
RETURNS TABLE (
  kind TEXT,
  job_id UUID,
  order_id UUID,
  job_status TEXT,
  pickup_zone TEXT,
  drop_point TEXT,
  item_description TEXT,
  file_path TEXT,
  payment_status TEXT,
  total_amount INT,
  created_at TIMESTAMPTZ,
  customer_name TEXT,
  customer_phone TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  RETURN QUERY
  SELECT * FROM (
    SELECT
      'PRINT'::TEXT AS kind,
      pj.id AS job_id,
      pj.order_id,
      pj.status::TEXT AS job_status,
      po.pickup_zone,
      NULL::TEXT AS drop_point,
      NULL::TEXT AS item_description,
      po.file_path,
      po.payment_status,
      po.total_amount,
      pj.created_at,
      p.name AS customer_name,
      COALESCE(po.contact_phone, p.phone) AS customer_phone
    FROM public.print_jobs pj
    JOIN public.print_orders po ON po.id = pj.order_id
    JOIN public.profiles p ON p.id = po.customer_id
    WHERE pj.partner_id = auth.uid()
      AND pj.status NOT IN ('SEARCHING_PARTNER', 'COMPLETED', 'CANCELLED', 'EXPIRED', 'NO_PARTNER_FOUND')

    UNION ALL

    SELECT
      'PARCEL'::TEXT AS kind,
      pj.id AS job_id,
      pj.order_id,
      pj.status::TEXT AS job_status,
      po.pickup_zone,
      po.drop_point,
      po.item_description,
      NULL::TEXT AS file_path,
      po.payment_status,
      po.total_amount,
      pj.created_at,
      p.name AS customer_name,
      COALESCE(po.contact_phone, p.phone) AS customer_phone
    FROM public.parcel_jobs pj
    JOIN public.parcel_orders po ON po.id = pj.order_id
    JOIN public.profiles p ON p.id = po.customer_id
    WHERE pj.partner_id = auth.uid()
      AND pj.status NOT IN ('SEARCHING_PARTNER', 'COMPLETED', 'CANCELLED', 'EXPIRED', 'NO_PARTNER_FOUND')
  ) sub
  ORDER BY sub.created_at DESC;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.get_my_active_jobs() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_active_jobs() TO authenticated;

-- 2. Extend public.get_order_partner_contact(p_kind text, p_order_id uuid)
--    - Only return contact when partner is assigned and job is active
--      (not SEARCHING_PARTNER, COMPLETED, CANCELLED, EXPIRED, NO_PARTNER_FOUND)
--    - Include partner_avg_rating and partner_review_count from public.partner_ratings
DROP FUNCTION IF EXISTS public.get_order_partner_contact(text, uuid);

CREATE OR REPLACE FUNCTION public.get_order_partner_contact(
  p_kind text,
  p_order_id uuid
)
RETURNS TABLE (
  partner_name text,
  partner_phone text,
  partner_status text,
  partner_avg_rating float8,
  partner_review_count int
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_customer_id uuid;
  v_upper_kind text := UPPER(TRIM(p_kind));
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF v_upper_kind = 'PRINT' THEN
    SELECT po.customer_id INTO v_customer_id
    FROM public.print_orders po
    WHERE po.id = p_order_id;
  ELSIF v_upper_kind = 'PARCEL' THEN
    SELECT po.customer_id INTO v_customer_id
    FROM public.parcel_orders po
    WHERE po.id = p_order_id;
  ELSE
    RAISE EXCEPTION 'Invalid order kind: %', p_kind;
  END IF;

  IF v_customer_id IS NULL THEN
    RETURN;
  END IF;

  IF v_customer_id <> auth.uid() THEN
    RAISE EXCEPTION 'Not allowed';
  END IF;

  IF v_upper_kind = 'PRINT' THEN
    RETURN QUERY
    SELECT
      p.name AS partner_name,
      p.phone AS partner_phone,
      pj.status::text AS partner_status,
      pr.avg_rating AS partner_avg_rating,
      COALESCE(pr.review_count, 0)::int AS partner_review_count
    FROM public.print_jobs pj
    JOIN public.profiles p ON p.id = pj.partner_id
    LEFT JOIN public.partner_ratings pr ON pr.partner_id = pj.partner_id
    WHERE pj.order_id = p_order_id
      AND pj.partner_id IS NOT NULL
      AND pj.status NOT IN ('SEARCHING_PARTNER', 'COMPLETED', 'CANCELLED', 'EXPIRED', 'NO_PARTNER_FOUND');
  ELSE
    RETURN QUERY
    SELECT
      p.name AS partner_name,
      p.phone AS partner_phone,
      pj.status::text AS partner_status,
      pr.avg_rating AS partner_avg_rating,
      COALESCE(pr.review_count, 0)::int AS partner_review_count
    FROM public.parcel_jobs pj
    JOIN public.profiles p ON p.id = pj.partner_id
    LEFT JOIN public.partner_ratings pr ON pr.partner_id = pj.partner_id
    WHERE pj.order_id = p_order_id
      AND pj.partner_id IS NOT NULL
      AND pj.status NOT IN ('SEARCHING_PARTNER', 'COMPLETED', 'CANCELLED', 'EXPIRED', 'NO_PARTNER_FOUND');
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.get_order_partner_contact(text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_order_partner_contact(text, uuid) TO authenticated;

-- 3. Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';
