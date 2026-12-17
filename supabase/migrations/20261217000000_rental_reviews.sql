-- Rental reviews and user ratings for both owners and renters

-- 1. Rental reviews table
CREATE TABLE IF NOT EXISTS public.rental_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rental_id UUID NOT NULL UNIQUE REFERENCES public.rentals(id) ON DELETE CASCADE,
  reviewer_role TEXT NOT NULL CHECK (reviewer_role IN ('OWNER', 'RENTER')),
  reviewee_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  rating INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT CHECK (comment IS NULL OR char_length(comment) <= 300),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_rental_reviews_no_self_review CHECK (
    -- Owner cannot review themselves, renter cannot review themselves
    (reviewer_role = 'OWNER' AND reviewee_id <> (SELECT owner_id FROM public.rentals WHERE id = rental_id))
    OR (reviewer_role = 'RENTER' AND reviewee_id <> (SELECT renter_id FROM public.rentals WHERE id = rental_id))
  )
);

CREATE INDEX IF NOT EXISTS idx_rental_reviews_rental_id ON public.rental_reviews(rental_id);
CREATE INDEX IF NOT EXISTS idx_rental_reviews_reviewee_id ON public.rental_reviews(reviewee_id);
CREATE INDEX IF NOT EXISTS idx_rental_reviews_reviewer_role ON public.rental_reviews(reviewer_role);

ALTER TABLE public.rental_reviews ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can read rental reviews" ON public.rental_reviews;
CREATE POLICY "Authenticated users can read rental reviews"
  ON public.rental_reviews
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Participants can insert review for completed rental" ON public.rental_reviews;
CREATE POLICY "Participants can insert review for completed rental"
  ON public.rental_reviews
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() IN (
      SELECT owner_id FROM public.rentals WHERE id = rental_id
      UNION
      SELECT renter_id FROM public.rentals WHERE id = rental_id
    )
    AND (
      -- Owner reviews renter
      (reviewer_role = 'OWNER' AND reviewee_id = (SELECT renter_id FROM public.rentals WHERE id = rental_id))
      OR
      -- Renter reviews owner
      (reviewer_role = 'RENTER' AND reviewee_id = (SELECT owner_id FROM public.rentals WHERE id = rental_id))
    )
    AND EXISTS (
      SELECT 1 FROM public.rentals
      WHERE id = rental_id
        AND status = 'COMPLETED'
    )
    AND NOT EXISTS (
      SELECT 1 FROM public.rental_reviews
      WHERE rental_id = rental_reviews.rental_id
        AND reviewer_role = rental_reviews.reviewer_role
        AND reviewee_id = rental_reviews.reviewee_id
    )
  );

-- 2. Aggregated user ratings view (for both owners and renters)
CREATE OR REPLACE VIEW public.user_ratings AS
SELECT
  reviewee_id AS user_id,
  ROUND(AVG(rating)::numeric, 2)::float8 AS avg_rating,
  COUNT(*)::int AS review_count
FROM public.rental_reviews
GROUP BY reviewee_id;

GRANT SELECT, INSERT ON public.rental_reviews TO authenticated;
GRANT SELECT ON public.user_ratings TO authenticated, anon;

-- 3. User disputes table (counts disputes per user)
CREATE TABLE IF NOT EXISTS public.user_disputes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  dispute_count INT NOT NULL DEFAULT 0,
  last_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_user_disputes_user_id UNIQUE (user_id)
);

CREATE INDEX IF NOT EXISTS idx_user_disputes_user_id ON public.user_disputes(user_id);

-- Function to update dispute count when a rental becomes DISPUTED
CREATE OR REPLACE FUNCTION public.fn_update_user_dispute_count()
RETURNS trigger AS $$
BEGIN
  -- When status changes to DISPUTED, increment dispute count for both parties
  IF NEW.status = 'DISPUTED' AND (OLD.status IS NULL OR OLD.status <> 'DISPUTED') THEN
    INSERT INTO public.user_disputes (user_id, dispute_count, last_updated_at)
    VALUES (NEW.renter_id, 1, NOW())
    ON CONFLICT (user_id) DO UPDATE SET
      dispute_count = user_disputes.dispute_count + 1,
      last_updated_at = NOW();

    INSERT INTO public.user_disputes (user_id, dispute_count, last_updated_at)
    VALUES (NEW.owner_id, 1, NOW())
    ON CONFLICT (user_id) DO UPDATE SET
      dispute_count = user_disputes.dispute_count + 1,
      last_updated_at = NOW();
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_update_user_dispute_count ON public.rentals;
CREATE TRIGGER trg_update_user_dispute_count
AFTER UPDATE OF status ON public.rentals
FOR EACH ROW EXECUTE FUNCTION public.fn_update_user_dispute_count();

-- Initialize user_disputes for existing users who have disputed rentals
INSERT INTO public.user_disputes (user_id, dispute_count, last_updated_at)
SELECT
  renter_id AS user_id,
  COUNT(*) AS dispute_count,
  NOW() AS last_updated_at
FROM public.rentals
WHERE status = 'DISPUTED'
GROUP BY renter_id
ON CONFLICT (user_id) DO UPDATE SET
  dispute_count = EXCLUDED.dispute_count,
  last_updated_at = EXCLUDED.last_updated_at;

INSERT INTO public.user_disputes (user_id, dispute_count, last_updated_at)
SELECT
  owner_id AS user_id,
  COUNT(*) AS dispute_count,
  NOW() AS last_updated_at
FROM public.rentals
WHERE status = 'DISPUTED'
GROUP BY owner_id
ON CONFLICT (user_id) DO UPDATE SET
  dispute_count = user_disputes.dispute_count + EXCLUDED.dispute_count,
  last_updated_at = EXCLUDED.last_updated_at;

ALTER TABLE public.user_disputes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can read user disputes" ON public.user_disputes;
CREATE POLICY "Authenticated users can read user disputes"
  ON public.user_disputes
  FOR SELECT
  TO authenticated
  USING (true);

GRANT SELECT ON public.user_disputes TO authenticated, anon;

NOTIFY pgrst, 'reload schema';
