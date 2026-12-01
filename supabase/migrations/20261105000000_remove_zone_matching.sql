-- Migration: remove zone matching from print and parcel job dispatch
-- Depends on: 20261102000000_print_open_offers.sql, 20261018000000_phase4_parcel_orders.sql

-- 1. Make parcel_orders.pickup_zone nullable (do not drop the column)
ALTER TABLE public.parcel_orders
  ALTER COLUMN pickup_zone DROP NOT NULL;

-- 2. Redefine create_print_job without zone filter
--    (identical to 20261102000000 version; reproduced here to make this migration self-contained)
CREATE OR REPLACE FUNCTION public.create_print_job(p_order_id UUID)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID;
  v_is_service_role BOOLEAN;
  v_order public.print_orders%ROWTYPE;
  v_existing_job_id UUID;
  v_job_id UUID;
BEGIN
  v_caller_id := auth.uid();
  v_is_service_role := (auth.role() = 'service_role');

  -- Fetch order
  SELECT * INTO v_order FROM public.print_orders WHERE id = p_order_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Print order not found';
  END IF;

  -- Only the order's customer or service_role may call it
  IF NOT (v_is_service_role OR (v_caller_id IS NOT NULL AND v_caller_id = v_order.customer_id)) THEN
    RAISE EXCEPTION 'Only the order customer or service_role may create a print job';
  END IF;

  -- If the job already exists, return its id and do nothing
  SELECT id INTO v_existing_job_id FROM public.print_jobs WHERE order_id = p_order_id;
  IF v_existing_job_id IS NOT NULL THEN
    RETURN v_existing_job_id;
  END IF;

  -- Insert print_jobs row (status 'SEARCHING_PARTNER')
  INSERT INTO public.print_jobs (order_id, status)
  VALUES (p_order_id, 'SEARCHING_PARTNER')
  ON CONFLICT (order_id) DO NOTHING
  RETURNING id INTO v_job_id;

  IF v_job_id IS NULL THEN
    SELECT id INTO v_job_id FROM public.print_jobs WHERE order_id = p_order_id;
    RETURN v_job_id;
  END IF;

  -- Offer to every approved, online partner — no zone filter
  INSERT INTO public.print_job_offers (job_id, partner_id, status)
  SELECT v_job_id, pp.user_id, 'OFFERED'
  FROM public.partner_profiles pp
  WHERE pp.is_approved = true
    AND pp.is_online = true
  ON CONFLICT (job_id, partner_id) DO NOTHING;

  RETURN v_job_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.create_print_job(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_print_job(UUID) TO authenticated;

-- 3. Redefine create_parcel_job with the zone condition removed
CREATE OR REPLACE FUNCTION public.create_parcel_job(p_order_id UUID)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id UUID;
  v_is_service_role BOOLEAN;
  v_order public.parcel_orders%ROWTYPE;
  v_existing_job_id UUID;
  v_job_id UUID;
BEGIN
  v_caller_id := auth.uid();
  v_is_service_role := (auth.role() = 'service_role');

  -- Fetch order
  SELECT * INTO v_order FROM public.parcel_orders WHERE id = p_order_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Parcel order not found';
  END IF;

  -- Only the order's customer or service_role may call it
  IF NOT (v_is_service_role OR (v_caller_id IS NOT NULL AND v_caller_id = v_order.customer_id)) THEN
    RAISE EXCEPTION 'Only the order customer or service_role may create a parcel job';
  END IF;

  -- If the job already exists, return its id and do nothing
  SELECT id INTO v_existing_job_id FROM public.parcel_jobs WHERE order_id = p_order_id;
  IF v_existing_job_id IS NOT NULL THEN
    RETURN v_existing_job_id;
  END IF;

  -- Insert parcel_jobs row (status 'SEARCHING_PARTNER')
  INSERT INTO public.parcel_jobs (order_id, status)
  VALUES (p_order_id, 'SEARCHING_PARTNER')
  ON CONFLICT (order_id) DO NOTHING
  RETURNING id INTO v_job_id;

  IF v_job_id IS NULL THEN
    SELECT id INTO v_job_id FROM public.parcel_jobs WHERE order_id = p_order_id;
    RETURN v_job_id;
  END IF;

  -- Offer to every approved, online partner — zone condition removed
  INSERT INTO public.parcel_job_offers (job_id, partner_id, status)
  SELECT v_job_id, pp.user_id, 'OFFERED'
  FROM public.partner_profiles pp
  WHERE pp.is_approved = true
    AND pp.is_online = true
  ON CONFLICT (job_id, partner_id) DO NOTHING;

  RETURN v_job_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.create_parcel_job(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_parcel_job(UUID) TO authenticated;

-- 4. Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';

