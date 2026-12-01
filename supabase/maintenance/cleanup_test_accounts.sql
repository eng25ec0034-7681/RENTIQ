-- Run in the LIVE project only after reviewing the preview. Keep ROLLBACK until the counts are correct.
--
-- Storage note:
-- storage.objects is NOT modified by this script. Any uploaded files (such as
-- print-files, parcel photos, listing photos, or avatars) must be cleared
-- manually from the Supabase Storage dashboard.

-- ==============================================================================
-- PART 0: CONSTANTS
-- ==============================================================================

DROP TABLE IF EXISTS test_accounts;

CREATE TEMP TABLE test_accounts AS
SELECT id
FROM auth.users
WHERE email IN ('REPLACE_TEST_EMAIL_1', 'REPLACE_TEST_EMAIL_2')
  AND id <> '5b8b30f9-e5b5-4ade-ab07-ef4f8bf84b6e'::uuid;

CREATE INDEX IF NOT EXISTS idx_temp_test_accounts_id ON test_accounts(id);

-- ==============================================================================
-- PART 1: PREVIEW (read-only)
-- ==============================================================================

SELECT 'print_orders (customer_id)' AS entity, COUNT(*) AS count
FROM public.print_orders
WHERE customer_id IN (SELECT id FROM test_accounts)
UNION ALL
SELECT 'parcel_orders (customer_id)', COUNT(*)
FROM public.parcel_orders
WHERE customer_id IN (SELECT id FROM test_accounts)
UNION ALL
SELECT 'print_jobs (order customer_id or partner_id)', COUNT(*)
FROM public.print_jobs
WHERE partner_id IN (SELECT id FROM test_accounts)
   OR order_id IN (SELECT id FROM public.print_orders WHERE customer_id IN (SELECT id FROM test_accounts))
UNION ALL
SELECT 'parcel_jobs (order customer_id or partner_id)', COUNT(*)
FROM public.parcel_jobs
WHERE partner_id IN (SELECT id FROM test_accounts)
   OR order_id IN (SELECT id FROM public.parcel_orders WHERE customer_id IN (SELECT id FROM test_accounts))
UNION ALL
SELECT 'print_job_offers (partner_id or related job)', COUNT(*)
FROM public.print_job_offers
WHERE partner_id IN (SELECT id FROM test_accounts)
   OR job_id IN (
     SELECT id FROM public.print_jobs
     WHERE partner_id IN (SELECT id FROM test_accounts)
        OR order_id IN (SELECT id FROM public.print_orders WHERE customer_id IN (SELECT id FROM test_accounts))
   )
UNION ALL
SELECT 'parcel_job_offers (partner_id or related job)', COUNT(*)
FROM public.parcel_job_offers
WHERE partner_id IN (SELECT id FROM test_accounts)
   OR job_id IN (
     SELECT id FROM public.parcel_jobs
     WHERE partner_id IN (SELECT id FROM test_accounts)
        OR order_id IN (SELECT id FROM public.parcel_orders WHERE customer_id IN (SELECT id FROM test_accounts))
   )
UNION ALL
SELECT 'handover_codes (via related jobs)', COUNT(*)
FROM public.handover_codes
WHERE (
  job_kind = 'PRINT' AND job_id IN (
    SELECT id FROM public.print_jobs
    WHERE partner_id IN (SELECT id FROM test_accounts)
       OR order_id IN (SELECT id FROM public.print_orders WHERE customer_id IN (SELECT id FROM test_accounts))
  )
) OR (
  job_kind = 'PARCEL' AND job_id IN (
    SELECT id FROM public.parcel_jobs
    WHERE partner_id IN (SELECT id FROM test_accounts)
       OR order_id IN (SELECT id FROM public.parcel_orders WHERE customer_id IN (SELECT id FROM test_accounts))
  )
)
UNION ALL
SELECT 'rental_evidence (via rental or created_by)', COUNT(*)
FROM public.rental_evidence
WHERE rental_id IN (
  SELECT id FROM public.rentals
  WHERE renter_id IN (SELECT id FROM test_accounts)
     OR owner_id IN (SELECT id FROM test_accounts)
) OR created_by IN (SELECT id FROM test_accounts)
UNION ALL
SELECT 'rental_status_events (via rental or changed_by)', COUNT(*)
FROM public.rental_status_events
WHERE rental_id IN (
  SELECT id FROM public.rentals
  WHERE renter_id IN (SELECT id FROM test_accounts)
     OR owner_id IN (SELECT id FROM test_accounts)
) OR changed_by IN (SELECT id FROM test_accounts)
UNION ALL
SELECT 'messages (sender_id or via conversation)', COUNT(*)
FROM public.messages
WHERE sender_id IN (SELECT id FROM test_accounts)
   OR conversation_id IN (
     SELECT id FROM public.conversations
     WHERE renter_id IN (SELECT id FROM test_accounts)
        OR owner_id IN (SELECT id FROM test_accounts)
   )
UNION ALL
SELECT 'conversations (renter_id or owner_id)', COUNT(*)
FROM public.conversations
WHERE renter_id IN (SELECT id FROM test_accounts)
   OR owner_id IN (SELECT id FROM test_accounts)
UNION ALL
SELECT 'rentals (renter_id or owner_id)', COUNT(*)
FROM public.rentals
WHERE renter_id IN (SELECT id FROM test_accounts)
   OR owner_id IN (SELECT id FROM test_accounts)
UNION ALL
SELECT 'favorites (user_id or listing owner)', COUNT(*)
FROM public.favorites
WHERE user_id IN (SELECT id FROM test_accounts)
   OR listing_id IN (SELECT id FROM public.listings WHERE owner_id IN (SELECT id FROM test_accounts))
UNION ALL
SELECT 'listing_photos (via listing owner)', COUNT(*)
FROM public.listing_photos
WHERE listing_id IN (SELECT id FROM public.listings WHERE owner_id IN (SELECT id FROM test_accounts))
UNION ALL
SELECT 'contact_views (viewer_id or listing owner)', COUNT(*)
FROM public.contact_views
WHERE viewer_id IN (SELECT id FROM test_accounts)
   OR listing_id IN (SELECT id FROM public.listings WHERE owner_id IN (SELECT id FROM test_accounts))
UNION ALL
SELECT 'listings (owner_id)', COUNT(*)
FROM public.listings
WHERE owner_id IN (SELECT id FROM test_accounts)
UNION ALL
SELECT 'reports (reporter_id)', COUNT(*)
FROM public.reports
WHERE reporter_id IN (SELECT id FROM test_accounts)
UNION ALL
SELECT 'blocks (blocker_id or blocked_id)', COUNT(*)
FROM public.blocks
WHERE blocker_id IN (SELECT id FROM test_accounts)
   OR blocked_id IN (SELECT id FROM test_accounts)
UNION ALL
SELECT 'notifications (user_id)', COUNT(*)
FROM public.notifications
WHERE user_id IN (SELECT id FROM test_accounts)
UNION ALL
SELECT 'partner_profiles (user_id)', COUNT(*)
FROM public.partner_profiles
WHERE user_id IN (SELECT id FROM test_accounts)
UNION ALL
SELECT 'user_roles (user_id)', COUNT(*)
FROM public.user_roles
WHERE user_id IN (SELECT id FROM test_accounts)
UNION ALL
SELECT 'profiles (id)', COUNT(*)
FROM public.profiles
WHERE id IN (SELECT id FROM test_accounts)
UNION ALL
SELECT 'auth.users (id)', COUNT(*)
FROM auth.users
WHERE id IN (SELECT id FROM test_accounts);

-- ==============================================================================
-- PART 2: DELETE (child-to-parent order inside a transaction)
-- ==============================================================================

BEGIN;

-- 1. Handover codes (depend on print_jobs and parcel_jobs)
DELETE FROM public.handover_codes
WHERE (
  job_kind = 'PRINT' AND job_id IN (
    SELECT pj.id FROM public.print_jobs pj
    WHERE pj.partner_id IN (SELECT id FROM test_accounts)
       OR pj.order_id IN (SELECT po.id FROM public.print_orders po WHERE po.customer_id IN (SELECT id FROM test_accounts))
  )
) OR (
  job_kind = 'PARCEL' AND job_id IN (
    SELECT pj.id FROM public.parcel_jobs pj
    WHERE pj.partner_id IN (SELECT id FROM test_accounts)
       OR pj.order_id IN (SELECT po.id FROM public.parcel_orders po WHERE po.customer_id IN (SELECT id FROM test_accounts))
  )
);

-- 2. Job offers (depend on jobs and profiles)
DELETE FROM public.print_job_offers
WHERE partner_id IN (SELECT id FROM test_accounts)
   OR job_id IN (
     SELECT pj.id FROM public.print_jobs pj
     WHERE pj.partner_id IN (SELECT id FROM test_accounts)
        OR pj.order_id IN (SELECT po.id FROM public.print_orders po WHERE po.customer_id IN (SELECT id FROM test_accounts))
   );

DELETE FROM public.parcel_job_offers
WHERE partner_id IN (SELECT id FROM test_accounts)
   OR job_id IN (
     SELECT pj.id FROM public.parcel_jobs pj
     WHERE pj.partner_id IN (SELECT id FROM test_accounts)
        OR pj.order_id IN (SELECT po.id FROM public.parcel_orders po WHERE po.customer_id IN (SELECT id FROM test_accounts))
   );

-- 3. Jobs (depend on orders and profiles)
DELETE FROM public.print_jobs
WHERE partner_id IN (SELECT id FROM test_accounts)
   OR order_id IN (SELECT po.id FROM public.print_orders po WHERE po.customer_id IN (SELECT id FROM test_accounts));

DELETE FROM public.parcel_jobs
WHERE partner_id IN (SELECT id FROM test_accounts)
   OR order_id IN (SELECT po.id FROM public.parcel_orders po WHERE po.customer_id IN (SELECT id FROM test_accounts));

-- 4. Orders (depend on profiles)
DELETE FROM public.print_orders
WHERE customer_id IN (SELECT id FROM test_accounts);

DELETE FROM public.parcel_orders
WHERE customer_id IN (SELECT id FROM test_accounts);

-- 5. Rental events and evidence (depend on rentals and profiles)
DELETE FROM public.rental_evidence
WHERE rental_id IN (
  SELECT r.id FROM public.rentals r
  WHERE r.renter_id IN (SELECT id FROM test_accounts)
     OR r.owner_id IN (SELECT id FROM test_accounts)
) OR created_by IN (SELECT id FROM test_accounts);

DELETE FROM public.rental_status_events
WHERE rental_id IN (
  SELECT r.id FROM public.rentals r
  WHERE r.renter_id IN (SELECT id FROM test_accounts)
     OR r.owner_id IN (SELECT id FROM test_accounts)
) OR changed_by IN (SELECT id FROM test_accounts);

-- 6. Messages (depend on conversations and profiles)
DELETE FROM public.messages
WHERE sender_id IN (SELECT id FROM test_accounts)
   OR conversation_id IN (
     SELECT c.id FROM public.conversations c
     WHERE c.renter_id IN (SELECT id FROM test_accounts)
        OR c.owner_id IN (SELECT id FROM test_accounts)
   );

-- 7. Conversations (depend on listings, rentals, profiles)
DELETE FROM public.conversations
WHERE renter_id IN (SELECT id FROM test_accounts)
   OR owner_id IN (SELECT id FROM test_accounts);

-- 8. Rentals (depend on listings and profiles)
DELETE FROM public.rentals
WHERE renter_id IN (SELECT id FROM test_accounts)
   OR owner_id IN (SELECT id FROM test_accounts);

-- 9. Favorites, listing photos, contact views (depend on listings and profiles)
DELETE FROM public.favorites
WHERE user_id IN (SELECT id FROM test_accounts)
   OR listing_id IN (SELECT l.id FROM public.listings l WHERE l.owner_id IN (SELECT id FROM test_accounts));

DELETE FROM public.listing_photos
WHERE listing_id IN (SELECT l.id FROM public.listings l WHERE l.owner_id IN (SELECT id FROM test_accounts));

DELETE FROM public.contact_views
WHERE viewer_id IN (SELECT id FROM test_accounts)
   OR listing_id IN (SELECT l.id FROM public.listings l WHERE l.owner_id IN (SELECT id FROM test_accounts));

-- 10. Listings (depend on profiles)
DELETE FROM public.listings
WHERE owner_id IN (SELECT id FROM test_accounts);

-- 11. Reports and blocks (depend on profiles)
DELETE FROM public.reports
WHERE reporter_id IN (SELECT id FROM test_accounts);

DELETE FROM public.blocks
WHERE blocker_id IN (SELECT id FROM test_accounts)
   OR blocked_id IN (SELECT id FROM test_accounts);

-- 12. Notifications, partner profiles, user roles (depend on profiles / auth.users)
DELETE FROM public.notifications
WHERE user_id IN (SELECT id FROM test_accounts);

DELETE FROM public.partner_profiles
WHERE user_id IN (SELECT id FROM test_accounts);

DELETE FROM public.user_roles
WHERE user_id IN (SELECT id FROM test_accounts);

-- 13. Profiles (depend on auth.users)
DELETE FROM public.profiles
WHERE id IN (SELECT id FROM test_accounts);

ROLLBACK;
-- After reviewing the preview counts, replace ROLLBACK with COMMIT to apply.

-- ==============================================================================
-- PART 3: AUTH USERS
-- ==============================================================================
-- Run only after PART 2 is committed and checked.
--
-- DELETE FROM auth.users
-- WHERE id IN (SELECT id FROM test_accounts);
