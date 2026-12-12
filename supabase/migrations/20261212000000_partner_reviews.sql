-- Partner reviews, aggregated partner ratings view, and job proof photos

-- 1. Partner reviews table
CREATE TABLE IF NOT EXISTS public.partner_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL UNIQUE,
  order_kind TEXT NOT NULL CHECK (order_kind IN ('PRINT', 'PARCEL', 'DELIVERY', 'print', 'parcel', 'delivery')),
  customer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  partner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  rating INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT CHECK (comment IS NULL OR char_length(comment) <= 300),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_partner_reviews_no_self_review CHECK (customer_id <> partner_id)
);

CREATE INDEX IF NOT EXISTS idx_partner_reviews_order_id ON public.partner_reviews(order_id);
CREATE INDEX IF NOT EXISTS idx_partner_reviews_partner_id ON public.partner_reviews(partner_id);
CREATE INDEX IF NOT EXISTS idx_partner_reviews_customer_id ON public.partner_reviews(customer_id);

ALTER TABLE public.partner_reviews ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can read partner reviews" ON public.partner_reviews;
CREATE POLICY "Authenticated users can read partner reviews"
  ON public.partner_reviews
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Customers can insert review for own completed order" ON public.partner_reviews;
CREATE POLICY "Customers can insert review for own completed order"
  ON public.partner_reviews
  FOR INSERT
  TO authenticated
  WITH CHECK (
    customer_id = auth.uid()
    AND customer_id <> partner_id
    AND (
      (
        upper(order_kind) = 'PRINT'
        AND EXISTS (
          SELECT 1
          FROM public.print_orders po
          JOIN public.print_jobs pj ON pj.order_id = po.id
          WHERE po.id = partner_reviews.order_id
            AND po.customer_id = auth.uid()
            AND pj.partner_id = partner_reviews.partner_id
            AND upper(pj.status) = 'COMPLETED'
        )
      )
      OR (
        upper(order_kind) IN ('PARCEL', 'DELIVERY')
        AND EXISTS (
          SELECT 1
          FROM public.parcel_orders po
          JOIN public.parcel_jobs pj ON pj.order_id = po.id
          WHERE po.id = partner_reviews.order_id
            AND po.customer_id = auth.uid()
            AND pj.partner_id = partner_reviews.partner_id
            AND upper(pj.status) = 'COMPLETED'
        )
      )
    )
  );

-- 2. Aggregated partner ratings view
CREATE OR REPLACE VIEW public.partner_ratings AS
SELECT
  partner_id,
  ROUND(AVG(rating)::numeric, 2)::float8 AS avg_rating,
  COUNT(*)::int AS review_count
FROM public.partner_reviews
GROUP BY partner_id;

GRANT SELECT, INSERT ON public.partner_reviews TO authenticated;
GRANT SELECT ON public.partner_ratings TO authenticated, anon;

-- 3. Job proof photos table (references objects in the job-proofs bucket)
CREATE TABLE IF NOT EXISTS public.job_proofs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_kind TEXT NOT NULL CHECK (job_kind IN ('PRINT', 'PARCEL', 'DELIVERY')),
  job_id UUID NOT NULL,
  order_id UUID,
  partner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  storage_path TEXT NOT NULL,
  caption TEXT CHECK (caption IS NULL OR char_length(caption) <= 300),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_job_proofs_job ON public.job_proofs(job_kind, job_id);
CREATE INDEX IF NOT EXISTS idx_job_proofs_order_id ON public.job_proofs(order_id);
CREATE INDEX IF NOT EXISTS idx_job_proofs_partner_id ON public.job_proofs(partner_id);

ALTER TABLE public.job_proofs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "job_proofs_table_select" ON public.job_proofs;
CREATE POLICY "job_proofs_table_select"
  ON public.job_proofs
  FOR SELECT
  TO authenticated
  USING (
    partner_id = auth.uid()
    OR (
      job_kind = 'PRINT'
      AND EXISTS (
        SELECT 1
        FROM public.print_jobs pj
        JOIN public.print_orders po ON po.id = pj.order_id
        WHERE pj.id = job_proofs.job_id
          AND po.customer_id = auth.uid()
      )
    )
    OR (
      job_kind IN ('PARCEL', 'DELIVERY')
      AND EXISTS (
        SELECT 1
        FROM public.parcel_jobs pj
        JOIN public.parcel_orders po ON po.id = pj.order_id
        WHERE pj.id = job_proofs.job_id
          AND po.customer_id = auth.uid()
      )
    )
    OR EXISTS (
      SELECT 1 FROM public.user_roles ur
      WHERE ur.user_id = auth.uid()
        AND ur.role IN ('admin', 'super_admin')
    )
  );

DROP POLICY IF EXISTS "job_proofs_table_insert" ON public.job_proofs;
CREATE POLICY "job_proofs_table_insert"
  ON public.job_proofs
  FOR INSERT
  TO authenticated
  WITH CHECK (
    partner_id = auth.uid()
    AND (
      (
        job_kind = 'PRINT'
        AND EXISTS (
          SELECT 1 FROM public.print_jobs pj
          WHERE pj.id = job_proofs.job_id
            AND pj.partner_id = auth.uid()
        )
      )
      OR (
        job_kind IN ('PARCEL', 'DELIVERY')
        AND EXISTS (
          SELECT 1 FROM public.parcel_jobs pj
          WHERE pj.id = job_proofs.job_id
            AND pj.partner_id = auth.uid()
        )
      )
    )
  );

GRANT SELECT, INSERT ON public.job_proofs TO authenticated;

NOTIFY pgrst, 'reload schema';
