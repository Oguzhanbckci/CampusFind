-- Kampus Kayip Esya Eslestirme ve Akilli Bildirim Sistemi
-- Supabase PostgreSQL Semasi (001_schema.sql)
-- Calistirma: Supabase Dashboard -> SQL Editor -> yapistir ve Run.

-- 1. Gerekli eklentiler
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "vector"; -- V2 CLIP 512-boyutlu gorsel/metin embedding icin

-- 2. Kullanicilar
CREATE TABLE IF NOT EXISTS public.users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    is_campus_verified BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Kampus Binalari / Lokasyonlari
CREATE TABLE IF NOT EXISTS public.campus_locations (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    zone_code TEXT NOT NULL,
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Kayip / Bulundu Ilanlari
CREATE TABLE IF NOT EXISTS public.items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    type TEXT NOT NULL CHECK (type IN ('LOST', 'FOUND')),
    status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'CLAIMED', 'RESOLVED')),
    title TEXT NOT NULL,
    description TEXT,
    main_category TEXT NOT NULL,
    sub_category TEXT,
    color TEXT,
    brand TEXT,
    location_id INTEGER REFERENCES public.campus_locations(id) ON DELETE SET NULL,
    event_date DATE NOT NULL,
    photo_url TEXT,
    verification_question TEXT, -- Sadece FOUND ilanlarda istege bagli gizli dogrulama sorusu
    image_embedding VECTOR(512), -- V2 CLIP embedding (Faz 4)
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_items_matching_lookup
    ON public.items (type, status, main_category, event_date DESC);

CREATE INDEX IF NOT EXISTS idx_items_user_id
    ON public.items (user_id);

-- 5. Otomatik Eslestirmeler
CREATE TABLE IF NOT EXISTS public.matches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    lost_item_id UUID NOT NULL REFERENCES public.items(id) ON DELETE CASCADE,
    found_item_id UUID NOT NULL REFERENCES public.items(id) ON DELETE CASCADE,
    total_score DOUBLE PRECISION NOT NULL CHECK (total_score >= 0.0 AND total_score <= 1.0),
    confidence_ratio DOUBLE PRECISION NOT NULL CHECK (confidence_ratio >= 0.0 AND confidence_ratio <= 1.0),
    score_breakdown JSONB NOT NULL DEFAULT '{}'::jsonb,
    algorithm_version TEXT NOT NULL DEFAULT 'v1_rule',
    status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'DISMISSED', 'CONFIRMED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (lost_item_id, found_item_id)
);

CREATE INDEX IF NOT EXISTS idx_matches_score
    ON public.matches (total_score DESC);

-- 6. Sahiplik Dogrulama ve Teslim Talepleri (Anti-Fraud)
CREATE TABLE IF NOT EXISTS public.claims (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
    claimer_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    verification_answer TEXT,
    status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
    handover_code CHAR(6), -- Onaylandiginda uretilen 6 haneli teslim kodu / QR icerigi
    resolved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Bildirimler (Supabase Realtime ile canli duser)
CREATE TABLE IF NOT EXISTS public.notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    match_id UUID REFERENCES public.matches(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread
    ON public.notifications (user_id, is_read, created_at DESC);

-- 8. Guvenli Sohbet Mesajlari (yalnizca claim APPROVED oldugunda)
CREATE TABLE IF NOT EXISTS public.messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    claim_id UUID NOT NULL REFERENCES public.claims(id) ON DELETE CASCADE,
    sender_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_messages_claim_time
    ON public.messages (claim_id, created_at ASC);

-- 9. Supabase Realtime Yayinlari (bildirim ve mesajlarin anlik dusmesi icin)
-- Not: Tablo zaten yayindaysa hata vermemesi icin guvenli sekilde calistirin.
DO $$
BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 10. Supabase API rolleri icin tablo/sequence yetkileri (42501 hatasini onler)
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT ALL ON ALL ROUTINES IN SCHEMA public TO service_role;
GRANT SELECT ON public.campus_locations, public.items TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
    GRANT ALL ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
    GRANT ALL ON SEQUENCES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
    GRANT USAGE, SELECT ON SEQUENCES TO authenticated;

-- 11. Row Level Security (RLS) - 003_rls_custody_and_trust.sql ile etkinlestirilir
--   Backend (service_role / secret key) RLS'yi asar; mobil istemci (anon / publishable key) kullanici JWT'si ile calisir.
