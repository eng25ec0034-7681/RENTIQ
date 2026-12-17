-- Read-only check: Count reports by target_type and null target_id
-- Run this in your Supabase SQL editor to get the counts

SELECT 
  target_type,
  COUNT(*) as count
FROM public.reports
GROUP BY target_type
ORDER BY target_type;

SELECT 
  COUNT(*) as null_target_count
FROM public.reports
WHERE target_id IS NULL;
