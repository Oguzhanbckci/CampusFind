-- CampusFind — Sikayet/Moderasyon Tablosu ve RLS Politikalari
-- Dosya: 005_reports_and_lifecycle.sql
-- Calistirma: Supabase Dashboard -> SQL Editor -> yapistir ve Run.
-- Idempotenttir: birden fazla kez guvenle calistirilabilir.

-- =========================================================
-- 1. public.reports (Uygunsuz ilan / talep / mesaj sikayeti)
-- =========================================================
CREATE TABLE IF NOT EXISTS public.reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reporter_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    target_type TEXT NOT NULL CHECK (target_type IN ('ITEM', 'CLAIM', 'MESSAGE')),
    target_id TEXT NOT NULL,
    reason TEXT NOT NULL CHECK (reason IN ('SPAM_FAKE', 'INAPPROPRIATE', 'ABUSE_HARASSMENT', 'WRONG_INFO', 'OTHER')),
    details TEXT,
    status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'RESOLVED', 'DISMISSED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reports_status_time
    ON public.reports (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_reports_reporter_id
    ON public.reports (reporter_id);

-- =========================================================
-- 2. Yetkiler ve Row Level Security (RLS)
-- =========================================================
GRANT ALL ON public.reports TO service_role;
GRANT SELECT, INSERT ON public.reports TO authenticated;

ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS reports_insert_own ON public.reports;
CREATE POLICY reports_insert_own
    ON public.reports
    FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = reporter_id);

DROP POLICY IF EXISTS reports_select_own ON public.reports;
CREATE POLICY reports_select_own
    ON public.reports
    FOR SELECT
    TO authenticated
    USING (auth.uid() = reporter_id);
