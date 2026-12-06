-- ==============================================================================
-- GUILDSPACE FULL SYNC MIGRATION (WEB <-> FLUTTER REALTIME SUPABASE)
-- Aman dijalankan berulang kali (idempotent, TIDAK menghapus data yang sudah ada)
-- Jalankan di: https://supabase.com/dashboard/project/wmtdckxqsgjmuwvikleb/sql
-- ==============================================================================

-- 1. Pastikan kolom tambahan di tabel `rooms` lengkap
ALTER TABLE public.rooms
    ADD COLUMN IF NOT EXISTS room_type TEXT NOT NULL DEFAULT 'KELAS',
    ADD COLUMN IF NOT EXISTS base_kwh_per_hour DOUBLE PRECISION NOT NULL DEFAULT 1.5;

-- 2. Pastikan kolom tambahan (Check-In, Lampiran, Guild, & ML) di tabel `reservations` lengkap
ALTER TABLE public.reservations
    ADD COLUMN IF NOT EXISTS checked_in_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS auto_release_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS check_in_lat DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS check_in_lng DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS guild_id TEXT,
    ADD COLUMN IF NOT EXISTS attachment_name TEXT,
    ADD COLUMN IF NOT EXISTS attachment_url TEXT,
    ADD COLUMN IF NOT EXISTS rejection_reason TEXT,
    ADD COLUMN IF NOT EXISTS no_show_probability DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS no_show_risk_level TEXT,
    ADD COLUMN IF NOT EXISTS recommended_action TEXT,
    ADD COLUMN IF NOT EXISTS estimated_energy_kwh DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS predicted_occupancy_pct DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS approval_priority_score DOUBLE PRECISION,
    ADD COLUMN IF NOT EXISTS recommended_room_id TEXT,
    ADD COLUMN IF NOT EXISTS ml_explanation TEXT;

-- 3. Tabel `guilds` (Komunitas / Ormawa & Agenda Bersama)
CREATE TABLE IF NOT EXISTS public.guilds (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    short_code TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'UKM',
    description TEXT NOT NULL DEFAULT '',
    leader_name TEXT NOT NULL DEFAULT '',
    member_count INT NOT NULL DEFAULT 1,
    accent_color TEXT NOT NULL DEFAULT '#0d9488',
    whatsapp_group_name TEXT,
    discord_channel_name TEXT,
    agendas JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- 4. Tabel `academic_schedules` (Sinkron SIAKAD & Blokir Jadwal Sarpras)
CREATE TABLE IF NOT EXISTS public.academic_schedules (
    id TEXT PRIMARY KEY,
    room_id TEXT NOT NULL,
    start_time TIMESTAMPTZ NOT NULL,
    end_time TIMESTAMPTZ NOT NULL,
    reason TEXT NOT NULL,
    source TEXT NOT NULL DEFAULT 'ACADEMIC_SYNC',
    course_code TEXT,
    course_name TEXT,
    lecturer TEXT,
    semester TEXT,
    synced_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- 5. Tabel `bot_integrations` (Konfigurasi Bot Discord & WhatsApp/WAHA)
CREATE TABLE IF NOT EXISTS public.bot_integrations (
    id TEXT PRIMARY KEY,
    channel TEXT NOT NULL,
    guild_id TEXT,
    label TEXT NOT NULL,
    webhook_url TEXT NOT NULL DEFAULT '',
    target_group TEXT NOT NULL DEFAULT '',
    api_key TEXT,
    waha_session TEXT DEFAULT 'default',
    enabled BOOLEAN NOT NULL DEFAULT true,
    events JSONB NOT NULL DEFAULT '[]'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- 6. Tabel `external_notification_logs` (Riwayat Pengiriman Bot WA & Discord)
CREATE TABLE IF NOT EXISTS public.external_notification_logs (
    id TEXT PRIMARY KEY,
    channel TEXT NOT NULL,
    event_type TEXT NOT NULL,
    recipient TEXT NOT NULL,
    title TEXT NOT NULL,
    payload_preview TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'SIMULATED',
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- 7. Buka akses RLS agar Web & Flutter bisa sinkron baca-tulis tanpa terblokir
ALTER TABLE public.rooms DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.reservations DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.guilds DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.academic_schedules DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.bot_integrations DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.external_notification_logs DISABLE ROW LEVEL SECURITY;

-- 8. Aktifkan Supabase Realtime untuk semua tabel utama
DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY ARRAY[
        'rooms',
        'reservations',
        'guilds',
        'academic_schedules',
        'bot_integrations',
        'external_notification_logs'
    ]
    LOOP
        IF NOT EXISTS (
            SELECT 1 FROM pg_publication_tables
            WHERE pubname = 'supabase_realtime'
              AND schemaname = 'public'
              AND tablename = tbl
        ) THEN
            EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
        END IF;
    END LOOP;
END $$;

-- 9. Buat Storage Buckets Publik untuk Foto Ruangan & Lampiran Dokumen
INSERT INTO storage.buckets (id, name, public)
VALUES
    ('room-images', 'room-images', true),
    ('booking-documents', 'booking-documents', true)
ON CONFLICT (id) DO UPDATE SET public = true;

-- Policy akses publik untuk upload & baca foto ruangan dan lampiran
DROP POLICY IF EXISTS "Public read room-images" ON storage.objects;
CREATE POLICY "Public read room-images"
    ON storage.objects FOR SELECT
    USING (bucket_id IN ('room-images', 'booking-documents'));

DROP POLICY IF EXISTS "Public upload room-images" ON storage.objects;
CREATE POLICY "Public upload room-images"
    ON storage.objects FOR INSERT
    WITH CHECK (bucket_id IN ('room-images', 'booking-documents'));

DROP POLICY IF EXISTS "Public update room-images" ON storage.objects;
CREATE POLICY "Public update room-images"
    ON storage.objects FOR UPDATE
    USING (bucket_id IN ('room-images', 'booking-documents'));
