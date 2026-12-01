-- Migration: 20261029000000_phase6_razorpay_split.sql

-- 1. Add columns to public.print_orders and public.parcel_orders
ALTER TABLE public.print_orders
    ADD COLUMN IF NOT EXISTS razorpay_order_id text,
    ADD COLUMN IF NOT EXISTS razorpay_payment_id text,
    ADD COLUMN IF NOT EXISTS transfer_attempts int NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS transfer_last_error text;

ALTER TABLE public.parcel_orders
    ADD COLUMN IF NOT EXISTS razorpay_order_id text,
    ADD COLUMN IF NOT EXISTS razorpay_payment_id text,
    ADD COLUMN IF NOT EXISTS transfer_attempts int NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS transfer_last_error text;

-- 2. Unique indexes on razorpay_order_id and razorpay_payment_id
CREATE UNIQUE INDEX IF NOT EXISTS idx_print_orders_razorpay_order_id
    ON public.print_orders (razorpay_order_id)
    WHERE razorpay_order_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_print_orders_razorpay_payment_id
    ON public.print_orders (razorpay_payment_id)
    WHERE razorpay_payment_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_parcel_orders_razorpay_order_id
    ON public.parcel_orders (razorpay_order_id)
    WHERE razorpay_order_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_parcel_orders_razorpay_payment_id
    ON public.parcel_orders (razorpay_payment_id)
    WHERE razorpay_payment_id IS NOT NULL;

-- 3. Allow ONLINE as a payment method
DO $$
BEGIN
    -- Update print_orders check constraint
    IF EXISTS (
        SELECT 1
        FROM information_schema.table_constraints
        WHERE table_schema = 'public'
          AND table_name = 'print_orders'
          AND constraint_name = 'print_orders_payment_method_check'
    ) THEN
        ALTER TABLE public.print_orders DROP CONSTRAINT print_orders_payment_method_check;
    END IF;

    ALTER TABLE public.print_orders
        ADD CONSTRAINT print_orders_payment_method_check
        CHECK (payment_method IN ('CASH', 'UPI', 'ONLINE'));

    -- Update parcel_orders check constraint
    IF EXISTS (
        SELECT 1
        FROM information_schema.table_constraints
        WHERE table_schema = 'public'
          AND table_name = 'parcel_orders'
          AND constraint_name = 'parcel_orders_payment_method_check'
    ) THEN
        ALTER TABLE public.parcel_orders DROP CONSTRAINT parcel_orders_payment_method_check;
    END IF;

    ALTER TABLE public.parcel_orders
        ADD CONSTRAINT parcel_orders_payment_method_check
        CHECK (payment_method IN ('CASH', 'UPI', 'ONLINE'));
END $$;

-- 5. Notify PostgREST schema cache reload
NOTIFY pgrst, 'reload schema';
