-- Print Open Offers Migration
-- 1. Ensure public.print_orders.delivery_fee int NOT NULL DEFAULT 0 exists
ALTER TABLE public.print_orders
  ADD COLUMN IF NOT EXISTS delivery_fee int NOT NULL DEFAULT 0;

-- 2. Insert print_delivery_fee into platform_settings
INSERT INTO public.platform_settings (key, value)
VALUES ('print_delivery_fee', '5'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- 3. Make print_orders.pickup_zone nullable
ALTER TABLE public.print_orders
  ALTER COLUMN pickup_zone DROP NOT NULL;

-- 4. Redefine create_print_job so every online, approved partner gets the offer without zone filter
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

  -- Insert one print_job_offers row (status 'OFFERED') for every online, approved partner (no zone filter)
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

-- 5. Redefine accept_print_job keeping all checks (active/unexpired offer, approved online partner, single winner update)
CREATE OR REPLACE FUNCTION public.accept_print_job(p_job_id uuid)
RETURNS public.print_jobs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id uuid;
  v_job public.print_jobs%rowtype;
BEGIN
  v_caller_id := auth.uid();
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.partner_profiles
    WHERE user_id = v_caller_id AND is_approved = true AND is_online = true
  ) THEN
    RAISE EXCEPTION 'Caller must be an approved, online partner';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.print_job_offers
    WHERE job_id = p_job_id AND partner_id = v_caller_id AND status = 'OFFERED'
      AND created_at > now() - interval '5 minutes'
  ) THEN
    RAISE EXCEPTION 'Offer has expired or was not found';
  END IF;

  UPDATE public.print_jobs
  SET partner_id = v_caller_id, status = 'ACCEPTED', updated_at = now()
  WHERE id = p_job_id AND partner_id IS NULL AND status = 'SEARCHING_PARTNER'
  RETURNING * INTO v_job;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Print job is no longer available';
  END IF;

  RETURN v_job;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.accept_print_job(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_print_job(uuid) TO authenticated;

-- 6. Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';
