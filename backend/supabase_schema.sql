-- ========================================================
-- AI Wardrobe - Supabase PostgreSQL Schema (Single DB)
-- ========================================================
-- Run this script in your Supabase SQL Editor (https://supabase.com/dashboard/project/_/sql)

-- 1. Create items table (strictly scoped by user_id)
CREATE TABLE IF NOT EXISTS public.items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    category TEXT NOT NULL CHECK (category IN ('tops', 'bottoms', 'outerwear', 'shoes', 'accessories')),
    color TEXT NOT NULL,
    image_url TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Ensure user_id exists if the table was created earlier without it
ALTER TABLE public.items ADD COLUMN IF NOT EXISTS user_id TEXT;
CREATE INDEX IF NOT EXISTS idx_items_user_id ON public.items (user_id);

-- 2. Create saved outfits table (for lookbook history)
CREATE TABLE IF NOT EXISTS public.outfits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id TEXT NOT NULL,
    occasion TEXT NOT NULL,
    style TEXT NOT NULL,
    styling_reason TEXT,
    item_ids UUID[] DEFAULT '{}',
    tryon_image_url TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.outfits ADD COLUMN IF NOT EXISTS user_id TEXT;
CREATE INDEX IF NOT EXISTS idx_outfits_user_id ON public.outfits (user_id);

-- 3. Enable Row Level Security (RLS)
ALTER TABLE public.items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.outfits ENABLE ROW LEVEL SECURITY;

-- Replace permissive public policies with per-user policies
DROP POLICY IF EXISTS "Public Read Items" ON public.items;
DROP POLICY IF EXISTS "Public Insert Items" ON public.items;
DROP POLICY IF EXISTS "Public Update Items" ON public.items;
DROP POLICY IF EXISTS "Public Delete Items" ON public.items;

DROP POLICY IF EXISTS "Users Read Own Items" ON public.items;
DROP POLICY IF EXISTS "Users Insert Own Items" ON public.items;
DROP POLICY IF EXISTS "Users Update Own Items" ON public.items;
DROP POLICY IF EXISTS "Users Delete Own Items" ON public.items;

CREATE POLICY "Users Read Own Items" ON public.items
    FOR SELECT USING (auth.uid()::text = user_id);
CREATE POLICY "Users Insert Own Items" ON public.items
    FOR INSERT WITH CHECK (auth.uid()::text = user_id);
CREATE POLICY "Users Update Own Items" ON public.items
    FOR UPDATE USING (auth.uid()::text = user_id);
CREATE POLICY "Users Delete Own Items" ON public.items
    FOR DELETE USING (auth.uid()::text = user_id);

DROP POLICY IF EXISTS "Public Read Outfits" ON public.outfits;
DROP POLICY IF EXISTS "Public Insert Outfits" ON public.outfits;
DROP POLICY IF EXISTS "Public Delete Outfits" ON public.outfits;

DROP POLICY IF EXISTS "Users Read Own Outfits" ON public.outfits;
DROP POLICY IF EXISTS "Users Insert Own Outfits" ON public.outfits;
DROP POLICY IF EXISTS "Users Delete Own Outfits" ON public.outfits;

CREATE POLICY "Users Read Own Outfits" ON public.outfits
    FOR SELECT USING (auth.uid()::text = user_id);
CREATE POLICY "Users Insert Own Outfits" ON public.outfits
    FOR INSERT WITH CHECK (auth.uid()::text = user_id);
CREATE POLICY "Users Delete Own Outfits" ON public.outfits
    FOR DELETE USING (auth.uid()::text = user_id);

-- 4. Create user_entitlements table (Pro subscriptions & Virtual Try-On credits)
CREATE TABLE IF NOT EXISTS public.user_entitlements (
    user_id TEXT PRIMARY KEY,
    credits INTEGER NOT NULL DEFAULT 1 CHECK (credits >= 0),
    plan TEXT NOT NULL DEFAULT 'free' CHECK (plan IN ('free', 'pro')),
    pro_expires_at TIMESTAMPTZ,
    razorpay_customer_id TEXT,
    razorpay_subscription_id TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. Create payment_transactions table (Razorpay order & payment audit log)
CREATE TABLE IF NOT EXISTS public.payment_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id TEXT NOT NULL,
    plan_id TEXT NOT NULL,
    amount_paise INTEGER NOT NULL,
    currency TEXT NOT NULL DEFAULT 'INR',
    credits_added INTEGER NOT NULL DEFAULT 0,
    razorpay_order_id TEXT UNIQUE,
    razorpay_payment_id TEXT,
    razorpay_signature TEXT,
    status TEXT NOT NULL DEFAULT 'created' CHECK (status IN ('created', 'paid', 'failed')),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    paid_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_payment_transactions_user_id ON public.payment_transactions (user_id);

-- 6. Enable RLS on payment tables (backend uses SUPABASE_SERVICE_ROLE_KEY)
ALTER TABLE public.user_entitlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users Read Own Entitlements" ON public.user_entitlements;
DROP POLICY IF EXISTS "Users Read Own Transactions" ON public.payment_transactions;

CREATE POLICY "Users Read Own Entitlements" ON public.user_entitlements
    FOR SELECT USING (auth.uid()::text = user_id);

CREATE POLICY "Users Read Own Transactions" ON public.payment_transactions
    FOR SELECT USING (auth.uid()::text = user_id);
