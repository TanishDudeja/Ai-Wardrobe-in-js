-- =====================================================================
-- One-time migration: Move wardrobe ownership cleanly into Supabase
-- Safe to re-run (idempotent). Run in Supabase SQL Editor.
-- =====================================================================

-- 1. Add missing user_id columns + indexes
ALTER TABLE public.items ADD COLUMN IF NOT EXISTS user_id TEXT;
CREATE INDEX IF NOT EXISTS idx_items_user_id ON public.items (user_id);

ALTER TABLE public.outfits ADD COLUMN IF NOT EXISTS user_id TEXT;
CREATE INDEX IF NOT EXISTS idx_outfits_user_id ON public.outfits (user_id);

-- 2. Backfill user_id for the 8 existing MongoDB items already present in Supabase
UPDATE public.items
SET user_id = 'f9bf9e32-6266-433a-b055-6f6890364b10'
WHERE user_id IS NULL
  AND image_url IN (
    'https://res.cloudinary.com/dxqppwppo/image/upload/v1788441320/ai_wardrobe_items/cctymseom4hgqqbf7nlr.jpg',
    'https://res.cloudinary.com/dxqppwppo/image/upload/v1788441368/ai_wardrobe_items/au0ip1xcgykr8xm1mglj.jpg',
    'https://res.cloudinary.com/dxqppwppo/image/upload/v1788442586/ai_wardrobe_items/jitgfgvcrgq9gwmtol8w.jpg',
    'https://res.cloudinary.com/dxqppwppo/image/upload/v1788457851/ai_wardrobe_items/kvv4inj4slwzzinfcmn4.jpg',
    'https://res.cloudinary.com/dxqppwppo/image/upload/v1788706897/ai_wardrobe_items/ttig9ysainbpmqbblshc.jpg',
    'https://res.cloudinary.com/dxqppwppo/image/upload/v1790437984/ai_wardrobe_items/e4lz2asskave9wpppqeb.jpg',
    'https://res.cloudinary.com/dxqppwppo/image/upload/v1790794713/ai_wardrobe_items/dmiwi3q2kthnhudma8e4.jpg',
    'https://res.cloudinary.com/dxqppwppo/image/upload/v1791737472/ai_wardrobe_items/qqxqio7fusw1wlfinavy.webp'
  );

-- 3. Insert the 1 MongoDB-only item missing from Supabase ("Blue lined shirt")
INSERT INTO public.items (user_id, name, category, color, image_url)
SELECT
  'f9bf9e32-6266-433a-b055-6f6890364b10',
  'Blue lined shirt',
  'tops',
  'Blue',
  'https://res.cloudinary.com/dxqppwppo/image/upload/v1791954161/ai_wardrobe_items/as398vwlagwylxk0uzxy.webp'
WHERE NOT EXISTS (
  SELECT 1
  FROM public.items
  WHERE image_url = 'https://res.cloudinary.com/dxqppwppo/image/upload/v1791954161/ai_wardrobe_items/as398vwlagwylxk0uzxy.webp'
);

-- 4. Tighten RLS policies on items & outfits (replace permissive public policies)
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
