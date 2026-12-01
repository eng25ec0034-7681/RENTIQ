-- Print Open Offers Migration
-- 1. Add drop_point to public.print_orders and ensure pickup_zone is nullable
ALTER TABLE public.print_orders
  ADD COLUMN IF NOT EXISTS drop_point text;

ALTER TABLE public.print_orders
  ALTER COLUMN pickup_zone DROP NOT NULL;

-- 2. Redefine pricing trigger function so every print order gets delivery_fee, platform_fee = 0, and total_amount = printing_cost + delivery_fee
CREATE OR REPLACE FUNCTION public.recompute_print_order_amounts()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_bw_single INT;
  v_bw_double INT;
  v_colour_single INT;
  v_colour_double INT;
  v_binding_fee INT;
  v_stapling_fee INT;
  v_delivery_fee INT;
  v_platform_fee INT;

  v_physical_sheets INT;
  v_printing_cost INT;
BEGIN
  IF NEW.pages IS NULL OR NEW.copies IS NULL THEN
    RAISE EXCEPTION 'pages and copies are required';
  END IF;

  -- Customers can never set these; the server always resets them
  NEW.payment_status := 'PENDING';
  NEW.status := 'PLACED';

  -- Read rates from platform_settings with standard fallback defaults
  SELECT COALESCE((value#>>'{}')::INT, 2) INTO v_bw_single
  FROM public.platform_settings WHERE key = 'bw_single_per_side';
  IF v_bw_single IS NULL THEN v_bw_single := 2; END IF;

  SELECT COALESCE((value#>>'{}')::INT, 4) INTO v_bw_double
  FROM public.platform_settings WHERE key = 'bw_double_per_sheet';
  IF v_bw_double IS NULL THEN v_bw_double := 4; END IF;

  SELECT COALESCE((value#>>'{}')::INT, 10) INTO v_colour_single
  FROM public.platform_settings WHERE key = 'colour_single_per_side';
  IF v_colour_single IS NULL THEN v_colour_single := 10; END IF;

  SELECT COALESCE((value#>>'{}')::INT, 20) INTO v_colour_double
  FROM public.platform_settings WHERE key = 'colour_double_per_sheet';
  IF v_colour_double IS NULL THEN v_colour_double := 20; END IF;

  SELECT COALESCE((value#>>'{}')::INT, 20) INTO v_binding_fee
  FROM public.platform_settings WHERE key = 'binding_fee';
  IF v_binding_fee IS NULL THEN v_binding_fee := 20; END IF;

  SELECT COALESCE((value#>>'{}')::INT, 2) INTO v_stapling_fee
  FROM public.platform_settings WHERE key = 'stapling_fee';
  IF v_stapling_fee IS NULL THEN v_stapling_fee := 2; END IF;

  SELECT COALESCE((value#>>'{}')::INT, 5) INTO v_delivery_fee
  FROM public.platform_settings WHERE key = 'delivery_fee';
  IF v_delivery_fee IS NULL THEN v_delivery_fee := 5; END IF;

  SELECT COALESCE((value#>>'{}')::INT, 0) INTO v_platform_fee
  FROM public.platform_settings WHERE key = 'platform_fee';
  IF v_platform_fee IS NULL THEN v_platform_fee := 0; END IF;

  -- Calculate printing cost: double-sided vs single-sided, colour vs B&W
  IF COALESCE(NEW.double_sided, false) THEN
    v_physical_sheets := CEIL(NEW.pages::NUMERIC / 2.0)::INT;
    IF COALESCE(NEW.colour, false) THEN
      v_printing_cost := v_physical_sheets * v_colour_double * NEW.copies;
    ELSE
      v_printing_cost := v_physical_sheets * v_bw_double * NEW.copies;
    END IF;
  ELSE
    IF COALESCE(NEW.colour, false) THEN
      v_printing_cost := NEW.pages * NEW.copies * v_colour_single;
    ELSE
      v_printing_cost := NEW.pages * NEW.copies * v_bw_single;
    END IF;
  END IF;

  -- Add binding & stapling fees per order
  IF COALESCE(NEW.binding, false) THEN
    v_printing_cost := v_printing_cost + v_binding_fee;
  END IF;

  IF COALESCE(NEW.stapling, false) THEN
    v_printing_cost := v_printing_cost + v_stapling_fee;
  END IF;

  NEW.printing_cost := v_printing_cost;

  -- Delivery fee for every order
  NEW.delivery_fee := v_delivery_fee;

  -- Platform fee
  NEW.platform_fee := 0;

  -- Total amount
  NEW.total_amount := NEW.printing_cost + NEW.delivery_fee;

  RETURN NEW;
END;
$$;

-- 3. Redefine create_print_job without zone filter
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

  -- Insert one print_job_offers row (status 'OFFERED') for each partner in partner_profiles
  -- where is_approved = true AND is_online = true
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

-- 4. Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';
