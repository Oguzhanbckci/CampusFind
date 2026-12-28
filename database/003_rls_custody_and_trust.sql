-- CampusFind — Guvenlik (RLS), Teslim/Emanet Noktasi ve Kullanici Guvenilirlik Skoru
-- Dosya: 003_rls_custody_and_trust.sql
-- Calistirma: Supabase Dashboard -> SQL Editor -> yapistir ve Run.
-- Idempotenttir: birden fazla kez guvenle calistirilabilir.

-- =========================================================
-- 0. Yetki Duzeltmesi (42501 permission denied cozumu)
-- =========================================================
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

-- =========================================================
-- 1. B1: BULUNDU ilanlarinda emanet / teslim konumu alanlari
-- =========================================================
ALTER TABLE public.items
    ADD COLUMN IF NOT EXISTS custody_type TEXT NOT NULL DEFAULT 'WITH_FINDER',
    ADD COLUMN IF NOT EXISTS custody_note TEXT;

DO $$
BEGIN
    ALTER TABLE public.items
        DROP CONSTRAINT IF EXISTS items_custody_type_check;
    ALTER TABLE public.items
        ADD CONSTRAINT items_custody_type_check
        CHECK (custody_type IN ('WITH_FINDER', 'BUILDING_DESK', 'CAMPUS_SECURITY'));
END $$;

-- =========================================================
-- 2. C2: Anti-Abuse / Kullanici guvenilirlik skoru alanlari
-- =========================================================
ALTER TABLE public.users
    ADD COLUMN IF NOT EXISTS trust_score INTEGER NOT NULL DEFAULT 100,
    ADD COLUMN IF NOT EXISTS flag_status TEXT NOT NULL DEFAULT 'NONE',
    ADD COLUMN IF NOT EXISTS claims_total INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS claims_rejected INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS claims_successful INTEGER NOT NULL DEFAULT 0;

DO $$
BEGIN
    ALTER TABLE public.users
        DROP CONSTRAINT IF EXISTS users_trust_score_check;
    ALTER TABLE public.users
        ADD CONSTRAINT users_trust_score_check
        CHECK (trust_score >= 0 AND trust_score <= 100);

    ALTER TABLE public.users
        DROP CONSTRAINT IF EXISTS users_flag_status_check;
    ALTER TABLE public.users
        ADD CONSTRAINT users_flag_status_check
        CHECK (flag_status IN ('NONE', 'WATCH', 'RESTRICTED'));
END $$;

-- =========================================================
-- 2.5. A2: 15 Kastamonu Universitesi Kuzeykent koordinati (002 ile senkron)
-- =========================================================
INSERT INTO public.campus_locations (name, zone_code, latitude, longitude)
VALUES
    ('Rektörlük ve Öğrenci İşleri', 'REKTOR', 41.43420, 33.76524),
    ('Bilgehan Bilgili Merkez Kütüphanesi', 'KUTUP', 41.43591, 33.76432),
    ('Mühendislik ve Mimarlık Fakültesi', 'MUHMIM', 41.43835, 33.76360),
    ('Fen Fakültesi', 'FEN', 41.43685, 33.76395),
    ('Eğitim Fakültesi', 'EGITIM', 41.42457, 33.77141),
    ('İktisadi ve İdari Bilimler Fakültesi (İİBF)', 'IIBF', 41.43499, 33.76695),
    ('Orman Fakültesi', 'ORMAN', 41.43719, 33.76657),
    ('Sağlık Bilimleri Fakültesi', 'SAGLIK', 41.43298, 33.76530),
    ('İlahiyat Fakültesi', 'ILAHIYAT', 41.43175, 33.76640),
    ('Turizm Fakültesi', 'TURIZM', 41.43055, 33.76755),
    ('Merkezi Yemekhane ve Sosyal Tesisler', 'YEMEK', 41.43585, 33.76605),
    ('Ay Yıldız Spor ve Yaşam Merkezi', 'SPOR', 41.43815, 33.76545),
    ('Kastamonu Meslek Yüksekokulu (MYO)', 'MYO', 41.43350, 33.76715),
    ('Kastamonu Teknokent', 'TEKNO', 41.44077, 33.76022),
    ('Kuzeykent Kampüs Ana Ring Durağı', 'RING', 41.43435, 33.76355)
ON CONFLICT (name) DO UPDATE
SET
    zone_code = EXCLUDED.zone_code,
    latitude = EXCLUDED.latitude,
    longitude = EXCLUDED.longitude;

-- =========================================================
-- 3. A3: Row Level Security (RLS) ve KVKK politikalari
-- Not: FastAPI backend (service_role / secret key) RLS'yi asar.
--      Mobil istemci (publishable / anon key) sadece asagidaki politikalara gore erisebilir.
-- =========================================================
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campus_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

-- campus_locations: herkes okuyabilir
DROP POLICY IF EXISTS campus_locations_select_all ON public.campus_locations;
CREATE POLICY campus_locations_select_all
    ON public.campus_locations
    FOR SELECT
    TO anon, authenticated
    USING (true);

-- users: KVKK geregi kullanici yalnizca kendi satirini okuyabilir/guncelleyebilir
DROP POLICY IF EXISTS users_select_self ON public.users;
CREATE POLICY users_select_self
    ON public.users
    FOR SELECT
    TO authenticated
    USING (auth.uid() = id);

DROP POLICY IF EXISTS users_update_self ON public.users;
CREATE POLICY users_update_self
    ON public.users
    FOR UPDATE
    TO authenticated
    USING (auth.uid() = id)
    WITH CHECK (auth.uid() = id);

-- items: herkes aktif/cozulmus ilanlari gorebilir; yazma/duzenleme/silme sadece ilan sahibine aittir
DROP POLICY IF EXISTS items_select_public ON public.items;
CREATE POLICY items_select_public
    ON public.items
    FOR SELECT
    TO anon, authenticated
    USING (true);

DROP POLICY IF EXISTS items_insert_own ON public.items;
CREATE POLICY items_insert_own
    ON public.items
    FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS items_update_own ON public.items;
CREATE POLICY items_update_own
    ON public.items
    FOR UPDATE
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS items_delete_own ON public.items;
CREATE POLICY items_delete_own
    ON public.items
    FOR DELETE
    TO authenticated
    USING (auth.uid() = user_id);

-- matches: yalnizca eslesen kayip veya bulundu ilaninin sahipleri gorebilir
DROP POLICY IF EXISTS matches_select_participants ON public.matches;
CREATE POLICY matches_select_participants
    ON public.matches
    FOR SELECT
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.items i
            WHERE (i.id = matches.lost_item_id OR i.id = matches.found_item_id)
              AND i.user_id = auth.uid()
        )
    );

-- claims: yalnizca talep eden veya bulundu ilaninin sahibi gorebilir
DROP POLICY IF EXISTS claims_select_participants ON public.claims;
CREATE POLICY claims_select_participants
    ON public.claims
    FOR SELECT
    TO authenticated
    USING (
        claimer_id = auth.uid()
        OR EXISTS (
            SELECT 1
            FROM public.matches m
            JOIN public.items fi ON fi.id = m.found_item_id
            WHERE m.id = claims.match_id
              AND fi.user_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS claims_insert_self ON public.claims;
CREATE POLICY claims_insert_self
    ON public.claims
    FOR INSERT
    TO authenticated
    WITH CHECK (claimer_id = auth.uid());

-- notifications: yalnizca kullanicinin kendi bildirimleri
DROP POLICY IF EXISTS notifications_select_own ON public.notifications;
CREATE POLICY notifications_select_own
    ON public.notifications
    FOR SELECT
    TO authenticated
    USING (user_id = auth.uid());

DROP POLICY IF EXISTS notifications_update_own ON public.notifications;
CREATE POLICY notifications_update_own
    ON public.notifications
    FOR UPDATE
    TO authenticated
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());

-- messages: yalnizca ilgili claim'in taraflari gorebilir ve APPROVED ise yazabilir
DROP POLICY IF EXISTS messages_select_participants ON public.messages;
CREATE POLICY messages_select_participants
    ON public.messages
    FOR SELECT
    TO authenticated
    USING (
        EXISTS (
            SELECT 1
            FROM public.claims c
            JOIN public.matches m ON m.id = c.match_id
            JOIN public.items fi ON fi.id = m.found_item_id
            WHERE c.id = messages.claim_id
              AND (c.claimer_id = auth.uid() OR fi.user_id = auth.uid())
        )
    );

DROP POLICY IF EXISTS messages_insert_participants ON public.messages;
CREATE POLICY messages_insert_participants
    ON public.messages
    FOR INSERT
    TO authenticated
    WITH CHECK (
        sender_id = auth.uid()
        AND EXISTS (
            SELECT 1
            FROM public.claims c
            JOIN public.matches m ON m.id = c.match_id
            JOIN public.items fi ON fi.id = m.found_item_id
            WHERE c.id = messages.claim_id
              AND c.status = 'APPROVED'
              AND (c.claimer_id = auth.uid() OR fi.user_id = auth.uid())
        )
    );
