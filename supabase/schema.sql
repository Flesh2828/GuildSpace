-- ==============================================================================
-- Schema Supabase PostgreSQL untuk APKFleshBooking (RoomBook)
-- Mendukung: RLS (Row Level Security), Supabase Auth, Realtime, & Edge Functions
-- ==============================================================================

-- 1. ENUM DEFINITIONS
CREATE TYPE user_role AS ENUM ('ADMIN', 'MAHASISWA', 'DOSEN', 'STAF');
CREATE TYPE reservation_status AS ENUM ('PENDING', 'APPROVED', 'IN_USE', 'REJECTED', 'CANCELLED', 'CANCELLED_GHOST', 'COMPLETED');
CREATE TYPE room_status AS ENUM ('ACTIVE', 'INACTIVE', 'MAINTENANCE');
CREATE TYPE notification_type AS ENUM ('INFO', 'SUCCESS', 'WARNING', 'DANGER');

-- 2. USER PROFILES TABLE (Terkoneksi dengan Supabase Auth)
CREATE TABLE public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    role user_role NOT NULL DEFAULT 'MAHASISWA',
    department TEXT,
    phone TEXT,
    avatar_url TEXT,
    nim_nip TEXT UNIQUE,
    auth_provider TEXT NOT NULL DEFAULT 'EMAIL',
    sso_verified BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- Trigger untuk sinkronisasi otomatis dari auth.users ke public.profiles saat sign up
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.profiles (id, name, email, role, department, avatar_url)
    VALUES (
        new.id,
        COALESCE(new.raw_user_meta_data->>'name', 'Pengguna Baru'),
        new.email,
        COALESCE((new.raw_user_meta_data->>'role')::user_role, 'MAHASISWA'),
        new.raw_user_meta_data->>'department',
        new.raw_user_meta_data->>'avatar_url'
    );
    RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 3. ROOMS TABLE
CREATE TABLE public.rooms (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    building TEXT NOT NULL,
    floor INT NOT NULL DEFAULT 1,
    capacity INT NOT NULL,
    facilities JSONB NOT NULL DEFAULT '[]'::jsonb,
    status room_status NOT NULL DEFAULT 'ACTIVE',
    opening_hour TIME NOT NULL DEFAULT '08:00',
    closing_hour TIME NOT NULL DEFAULT '17:00',
    image_url TEXT,
    description TEXT,
    base_kwh_per_hour NUMERIC(6, 2) DEFAULT 1.50, -- Linear Reg: Daya rata-rata kWh/jam
    room_type TEXT DEFAULT 'KELAS',               -- SVM/Linear Reg: 'LAB', 'KELAS', 'AUDITORIUM'
    latitude DOUBLE PRECISION DEFAULT -7.770717,
    longitude DOUBLE PRECISION DEFAULT 110.377724,
    geofence_radius_meters INT NOT NULL DEFAULT 75,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- 4. RESERVATIONS TABLE
CREATE TABLE public.reservations (
    id TEXT PRIMARY KEY, -- Kode unik misal: RB-202609-001
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
    user_name TEXT NOT NULL,
    organization TEXT NOT NULL,
    start_time TIMESTAMPTZ NOT NULL,
    end_time TIMESTAMPTZ NOT NULL,
    purpose TEXT NOT NULL,
    participant_count INT NOT NULL,
    additional_facilities TEXT,
    notes TEXT,
    status reservation_status NOT NULL DEFAULT 'PENDING',
    guild_id TEXT,
    checked_in_at TIMESTAMPTZ,
    check_in_lat DOUBLE PRECISION,
    check_in_lng DOUBLE PRECISION,
    check_in_distance_meters DOUBLE PRECISION,
    dynamic_qr_token TEXT,
    auto_released_at TIMESTAMPTZ,
    -- Machine Learning (ML) Inference Analytics & Recommendation Columns:
    auto_category TEXT,                      -- Naive Bayes: 'AKADEMIK', 'ORMAWA', 'SEMINAR', 'UMUM'
    is_spam BOOLEAN DEFAULT false,           -- Naive Bayes: Flag deteksi teks spam/tidak layak
    no_show_risk_score NUMERIC(4,3),         -- Logistic Regression: Probabilitas No-Show (0.000 - 1.000)
    is_high_risk_noshow BOOLEAN,             -- Logistic Regression: Flag risiko tinggi (score >= 0.50)
    approval_recommendation TEXT,            -- SVM: 'AUTO_APPROVE', 'MANUAL_REVIEW', 'AUTO_REJECT'
    estimated_occupancy_hours NUMERIC(4,2),  -- Linear Regression: Prediksi jam pemakaian mingguan
    estimated_energy_kwh NUMERIC(6,2),       -- Linear Regression: Estimasi konsumsi energi listrik (kWh)
    ml_inferred_at TIMESTAMPTZ,              -- Waktu inferensi dijalankan
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX idx_reservations_room_time ON public.reservations (room_id, start_time, end_time);
CREATE INDEX idx_reservations_user ON public.reservations (user_id);
CREATE INDEX idx_reservations_status ON public.reservations (status);
CREATE INDEX idx_reservations_ml_risk ON public.reservations (is_high_risk_noshow);
CREATE INDEX idx_reservations_approval_rec ON public.reservations (approval_recommendation);

-- 5. RESERVATION LOGS TABLE (Audit Trail)
CREATE TABLE public.reservation_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reservation_id TEXT NOT NULL REFERENCES public.reservations(id) ON DELETE CASCADE,
    admin_id UUID NOT NULL REFERENCES public.profiles(id),
    previous_status reservation_status NOT NULL,
    new_status reservation_status NOT NULL,
    reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- 6. IN-APP NOTIFICATIONS TABLE
CREATE TABLE public.notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    reservation_id TEXT REFERENCES public.reservations(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    type notification_type NOT NULL DEFAULT 'INFO',
    is_read BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- 6B. GUILD HUB (KOMUNITAS, ANGGOTA, AGENDA)
CREATE TABLE public.guilds (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'KOMUNITAS',
    description TEXT NOT NULL,
    invite_code TEXT NOT NULL UNIQUE,
    discord_webhook_url TEXT,
    whatsapp_group_id TEXT,
    created_by TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE public.guild_members (
    id TEXT PRIMARY KEY,
    guild_id TEXT NOT NULL REFERENCES public.guilds(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL,
    user_name TEXT NOT NULL,
    user_email TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'MEMBER', -- 'LEADER', 'ADMIN', 'MEMBER'
    joined_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    UNIQUE (guild_id, user_id)
);

CREATE TABLE public.guild_agendas (
    id TEXT PRIMARY KEY,
    guild_id TEXT NOT NULL REFERENCES public.guilds(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT,
    start_time TIMESTAMPTZ NOT NULL,
    end_time TIMESTAMPTZ NOT NULL,
    room_id TEXT,
    reservation_id TEXT,
    notify_external BOOLEAN NOT NULL DEFAULT true,
    created_by TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- 6C. SINKRONISASI JADWAL AKADEMIK / SARPRAS
CREATE TABLE public.room_unavailability (
    id TEXT PRIMARY KEY,
    room_id UUID NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
    start_time TIMESTAMPTZ NOT NULL,
    end_time TIMESTAMPTZ NOT NULL,
    reason TEXT NOT NULL,
    source TEXT NOT NULL DEFAULT 'ACADEMIC_SYNC', -- 'ACADEMIC_SYNC', 'SARPRAS_MANUAL'
    course_code TEXT,
    course_name TEXT,
    lecturer TEXT,
    semester TEXT,
    synced_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX idx_room_unavailability_time ON public.room_unavailability (room_id, start_time, end_time);

-- 6D. INTEGRASI BOT WHATSAPP & DISCORD
CREATE TABLE public.integration_webhooks (
    id TEXT PRIMARY KEY,
    channel TEXT NOT NULL, -- 'WHATSAPP', 'DISCORD'
    guild_id TEXT,
    label TEXT NOT NULL,
    webhook_url TEXT NOT NULL,
    target_group TEXT NOT NULL,
    enabled BOOLEAN NOT NULL DEFAULT true,
    events JSONB NOT NULL DEFAULT '[]'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE public.external_notification_logs (
    id TEXT PRIMARY KEY,
    channel TEXT NOT NULL,
    event_type TEXT NOT NULL,
    recipient TEXT NOT NULL,
    payload_preview TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'SIMULATED',
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- ==============================================================================
-- 7. ROW LEVEL SECURITY (RLS) POLICIES
-- ==============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reservation_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- Helper function: Cek apakah user adalah ADMIN
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid() AND role = 'ADMIN'
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Profiles: Siapapun yg login bisa baca, hanya pemilik yg bisa update
CREATE POLICY "Public read profiles" ON public.profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "User update own profile" ON public.profiles FOR UPDATE TO authenticated USING (id = auth.uid());

-- Rooms: Semua user terotentikasi bisa melihat ruangan, hanya Admin yang bisa kelola
CREATE POLICY "All users can view active rooms" ON public.rooms FOR SELECT TO authenticated USING (true);
CREATE POLICY "Only admin manage rooms" ON public.rooms FOR ALL TO authenticated USING (public.is_admin());

-- Reservations:
-- 1. Mahasiswa/Dosen/Staf bisa melihat reservasinya sendiri
-- 2. Admin bisa melihat semua reservasi
CREATE POLICY "Users view own or admin view all" ON public.reservations
FOR SELECT TO authenticated
USING (user_id = auth.uid() OR public.is_admin());

-- User bisa membuat reservasi via Edge Function / RLS
CREATE POLICY "Users can insert reservation" ON public.reservations
FOR INSERT TO authenticated
WITH CHECK (user_id = auth.uid());

-- User bisa membatalkan reservasinya sendiri selama status PENDING, Admin bisa ubah status apapun
CREATE POLICY "Update reservation policy" ON public.reservations
FOR UPDATE TO authenticated
USING (
    public.is_admin() OR 
    (user_id = auth.uid() AND status = 'PENDING')
);

-- Notifications: User hanya melihat notifikasinya sendiri
CREATE POLICY "User view own notifications" ON public.notifications
FOR SELECT TO authenticated
USING (user_id = auth.uid());

CREATE POLICY "User update own notifications read state" ON public.notifications
FOR UPDATE TO authenticated
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());

-- ==============================================================================
-- 8. AKTIFKAN SUPABASE REALTIME
-- ==============================================================================
ALTER PUBLICATION supabase_realtime ADD TABLE public.rooms;
ALTER PUBLICATION supabase_realtime ADD TABLE public.reservations;
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
