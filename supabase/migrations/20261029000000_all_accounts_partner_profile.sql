-- ==============================================================================
-- Migration: 20261029000000_all_accounts_partner_profile.sql
-- ==============================================================================

-- 1. Create function to create a partner profile for each new profile
CREATE OR REPLACE FUNCTION public.fn_create_partner_profile()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.partner_profiles (user_id, is_approved, is_online, zones)
  VALUES (NEW.id, false, false, '{}')
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

-- 2. Create trigger on public.profiles
DROP TRIGGER IF EXISTS tr_create_partner_profile ON public.profiles;
CREATE TRIGGER tr_create_partner_profile
  AFTER INSERT ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.fn_create_partner_profile();

-- 3. Backfill existing profiles
INSERT INTO public.partner_profiles (user_id, is_approved, is_online, zones)
SELECT id, false, false, '{}'
FROM public.profiles
ON CONFLICT (user_id) DO NOTHING;

-- 4. Revoke execute privileges from public, anon, authenticated
REVOKE EXECUTE ON FUNCTION public.fn_create_partner_profile() FROM public, anon, authenticated;

-- 5. Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';
