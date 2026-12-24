-- ========================================================
-- AI Wardrobe - Supabase PostgreSQL Schema
-- ========================================================
-- Run this script in your Supabase SQL Editor (https://supabase.com/dashboard/project/_/sql)

-- 1. Create items table (with user_id column)
CREATE TABLE IF NOT EXISTS public.items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id TEXT,
    name TEXT NOT NULL,
    category TEXT NOT NULL CHECK (category IN ('tops', 'bottoms', 'outerwear', 'shoes', 'accessories')),
    color TEXT NOT NULL,
    image_url TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Ensure user_id exists if the table was created earlier without it
ALTER TABLE public.items ADD COLUMN IF NOT EXISTS user_id TEXT;

-- 2. Create saved outfits table (for lookbook history)
CREATE TABLE IF NOT EXISTS public.outfits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id TEXT,
    occasion TEXT NOT NULL,
    style TEXT NOT NULL,
    styling_reason TEXT,
    item_ids UUID[] DEFAULT '{}',
    tryon_image_url TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Ensure user_id exists on outfits table
ALTER TABLE public.outfits ADD COLUMN IF NOT EXISTS user_id TEXT;

-- 3. Enable Row Level Security (RLS)
ALTER TABLE public.items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.outfits ENABLE ROW LEVEL SECURITY;

-- 4. Create public access policies (allows reading and writing for the app)
CREATE POLICY "Public Read Items" ON public.items FOR SELECT USING (true);
CREATE POLICY "Public Insert Items" ON public.items FOR INSERT WITH CHECK (true);
CREATE POLICY "Public Update Items" ON public.items FOR UPDATE USING (true);
CREATE POLICY "Public Delete Items" ON public.items FOR DELETE USING (true);

CREATE POLICY "Public Read Outfits" ON public.outfits FOR SELECT USING (true);
CREATE POLICY "Public Insert Outfits" ON public.outfits FOR INSERT WITH CHECK (true);
CREATE POLICY "Public Delete Outfits" ON public.outfits FOR DELETE USING (true);

-- 5. Create user_entitlements table (Pro subscriptions & Virtual Try-On credits)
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

-- 6. Create payment_transactions table (Razorpay order & payment audit log)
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

-- 7. Enable RLS on payment tables (backend uses SUPABASE_SERVICE_ROLE_KEY)
ALTER TABLE public.user_entitlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_transactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users Read Own Entitlements" ON public.user_entitlements
    FOR SELECT USING (auth.uid()::text = user_id);

CREATE POLICY "Users Read Own Transactions" ON public.payment_transactions
    FOR SELECT USING (auth.uid()::text = user_id);
