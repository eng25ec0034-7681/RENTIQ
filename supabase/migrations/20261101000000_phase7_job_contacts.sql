-- Phase 7: Job Contacts (Customer & Partner Contact Information)

-- 1. Add phone to public.profiles
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS phone text
  CHECK (phone IS NULL OR phone ~ '^[6-9][0-9]{9}$');

-- 2. Add contact_phone to public.print_orders and public.parcel_orders
ALTER TABLE public.print_orders ADD COLUMN IF NOT EXISTS contact_phone text
  CHECK (contact_phone IS NULL OR contact_phone ~ '^[6-9][0-9]{9}$');

ALTER TABLE public.parcel_orders ADD COLUMN IF NOT EXISTS contact_phone text
  CHECK (contact_phone IS NULL OR contact_phone ~ '^[6-9][0-9]{9}$');

-- 3. Recreate public.get_my_active_jobs() with customer_name and customer_phone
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
      AND pj.status NOT IN ('COMPLETED', 'CANCELLED')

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
      AND pj.status NOT IN ('COMPLETED', 'CANCELLED')
  ) sub
  ORDER BY sub.created_at DESC;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.get_my_active_jobs() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_active_jobs() TO authenticated;

-- 4. Create public.get_order_partner_contact(p_kind text, p_order_id uuid)
DROP FUNCTION IF EXISTS public.get_order_partner_contact(text, uuid);

CREATE OR REPLACE FUNCTION public.get_order_partner_contact(
  p_kind text,
  p_order_id uuid
)
RETURNS TABLE (
  partner_name text,
  partner_phone text,
  partner_status text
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
      pj.status::text AS partner_status
    FROM public.print_jobs pj
    JOIN public.profiles p ON p.id = pj.partner_id
    WHERE pj.order_id = p_order_id
      AND pj.partner_id IS NOT NULL;
  ELSE
    RETURN QUERY
    SELECT
      p.name AS partner_name,
      p.phone AS partner_phone,
      pj.status::text AS partner_status
    FROM public.parcel_jobs pj
    JOIN public.profiles p ON p.id = pj.partner_id
    WHERE pj.order_id = p_order_id
      AND pj.partner_id IS NOT NULL;
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.get_order_partner_contact(text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_order_partner_contact(text, uuid) TO authenticated;

-- 5. Notify PostgREST to reload schema cache
NOTIFY pgrst, 'reload schema';
