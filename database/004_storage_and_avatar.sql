-- CampusFind — Storage (item-photos) RLS Politikalari ve Profil Fotografi Sutunu
-- Dosya: 004_storage_and_avatar.sql
-- Calistirma: Supabase Dashboard -> SQL Editor -> yapistir ve Run.
-- Idempotenttir: birden fazla kez guvenle calistirilabilir.

-- =========================================================
-- 1. public.users tablosuna avatar_url sutunu ekle
-- =========================================================
ALTER TABLE public.users
    ADD COLUMN IF NOT EXISTS avatar_url TEXT;

-- =========================================================
-- 2. item-photos Storage Bucket kontrolu (herkese acik okuma)
-- =========================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('item-photos', 'item-photos', true)
ON CONFLICT (id) DO UPDATE
SET public = true;

-- =========================================================
-- 3. storage.objects RLS Politikalari
-- Kullanicilar yalnizca kendi klasorlerine ({uid}/...) veya
-- kendi profil resmi yollarina (avatars/{uid}.jpg) yukleme/silme yapabilir.
-- =========================================================
DROP POLICY IF EXISTS item_photos_public_select ON storage.objects;
CREATE POLICY item_photos_public_select
    ON storage.objects
    FOR SELECT
    TO anon, authenticated
    USING (bucket_id = 'item-photos');

DROP POLICY IF EXISTS item_photos_auth_insert ON storage.objects;
CREATE POLICY item_photos_auth_insert
    ON storage.objects
    FOR INSERT
    TO authenticated
    WITH CHECK (
        bucket_id = 'item-photos'
        AND (
            name LIKE (auth.uid()::text || '/%')
            OR name LIKE ('avatars/' || auth.uid()::text || '.%')
        )
    );

DROP POLICY IF EXISTS item_photos_auth_update ON storage.objects;
CREATE POLICY item_photos_auth_update
    ON storage.objects
    FOR UPDATE
    TO authenticated
    USING (
        bucket_id = 'item-photos'
        AND (
            name LIKE (auth.uid()::text || '/%')
            OR name LIKE ('avatars/' || auth.uid()::text || '.%')
        )
    )
    WITH CHECK (
        bucket_id = 'item-photos'
        AND (
            name LIKE (auth.uid()::text || '/%')
            OR name LIKE ('avatars/' || auth.uid()::text || '.%')
        )
    );

DROP POLICY IF EXISTS item_photos_auth_delete ON storage.objects;
CREATE POLICY item_photos_auth_delete
    ON storage.objects
    FOR DELETE
    TO authenticated
    USING (
        bucket_id = 'item-photos'
        AND (
            name LIKE (auth.uid()::text || '/%')
            OR name LIKE ('avatars/' || auth.uid()::text || '.%')
        )
    );
