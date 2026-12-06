-- ==============================================================================
-- GuildSpace Migration: Real Google OAuth (Supabase Auth) + Role Whitelist RBAC
-- Target: Supabase Dashboard -> SQL Editor (Idempotent)
-- Catatan: Memigrasikan public.profiles ke skema role lowercase ('mahasiswa', 'dosen', 'admin')
--          serta menjaga public.rooms & public.reservations tetap utuh untuk sinkronisasi Web & Flutter.
-- ==============================================================================

-- 1. Bersihkan trigger & helper lama agar re-run aman dan bebas konflik
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP FUNCTION IF EXISTS public.handle_new_user() CASCADE;
DROP FUNCTION IF EXISTS public.get_my_role() CASCADE;
DROP FUNCTION IF EXISTS public.prevent_profile_role_escalation() CASCADE;
DROP FUNCTION IF EXISTS public.sync_role_whitelist_to_profiles() CASCADE;

-- 2. Tabel public.profiles (terhubung 1-to-1 ke auth.users)
--    Memigrasikan dari skema lama (enum user_role) ke role TEXT lowercase dengan CHECK constraint
DROP TABLE IF EXISTS public.profiles CASCADE;

CREATE TABLE public.profiles (
    id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
    email TEXT NOT NULL,
    full_name TEXT,
    avatar_url TEXT,
    role TEXT NOT NULL DEFAULT 'mahasiswa' CHECK (role IN ('mahasiswa', 'dosen', 'admin')),
    nim_nip TEXT,
    department TEXT,
    phone TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_profiles_email ON public.profiles (lower(email));

-- 3. Tabel public.role_whitelist untuk mendaftarkan email dosen / admin / akun @gmail.com penguji
CREATE TABLE IF NOT EXISTS public.role_whitelist (
    email TEXT PRIMARY KEY,
    assigned_role TEXT NOT NULL CHECK (assigned_role IN ('dosen', 'admin')),
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Contoh pendaftaran akun testing @gmail.com atau email dosen/admin khusus (silakan uncomment & sesuaikan):
-- INSERT INTO public.role_whitelist (email, assigned_role, notes)
-- VALUES
--     ('admin.penguji@gmail.com', 'admin', 'Akun Gmail Penguji Admin / Sarpras'),
--     ('dosen.penguji@gmail.com', 'dosen', 'Akun Gmail Penguji Dosen')
-- ON CONFLICT (email) DO UPDATE SET
--     assigned_role = EXCLUDED.assigned_role,
--     notes = EXCLUDED.notes;

-- 4. PostgreSQL Function & Trigger: handle_new_user()
--    Prioritas penentuan role otomatis saat user baru login Google:
--    1) Cek apakah email ada di public.role_whitelist -> pakai assigned_role
--    2) Jika tidak ada, cek domain @uii.ac.id (bukan @students.uii.ac.id) -> 'dosen'
--    3) Selain itu (termasuk @students.uii.ac.id dan @gmail.com umum) -> 'mahasiswa'
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_email TEXT;
    v_whitelist_role TEXT;
    v_role TEXT;
    v_full_name TEXT;
    v_avatar_url TEXT;
BEGIN
    v_email := lower(trim(COALESCE(new.email, '')));

    -- Prioritas 1: Cek tabel role_whitelist (case-insensitive)
    SELECT assigned_role
      INTO v_whitelist_role
      FROM public.role_whitelist
     WHERE lower(trim(email)) = v_email
     LIMIT 1;

    IF v_whitelist_role IS NOT NULL THEN
        v_role := v_whitelist_role;
    -- Prioritas 2: Domain dosen/staf resmi @uii.ac.id (kecuali @students.uii.ac.id)
    ELSIF v_email LIKE '%@uii.ac.id' AND v_email NOT LIKE '%@students.uii.ac.id' THEN
        v_role := 'dosen';
    -- Prioritas 3: Default mahasiswa (@students.uii.ac.id, @gmail.com umum, dll)
    ELSE
        v_role := 'mahasiswa';
    END IF;

    v_full_name := COALESCE(
        NULLIF(trim(new.raw_user_meta_data->>'full_name'), ''),
        NULLIF(trim(new.raw_user_meta_data->>'name'), ''),
        NULLIF(split_part(v_email, '@', 1), ''),
        'Pengguna GuildSpace'
    );

    v_avatar_url := COALESCE(
        NULLIF(trim(new.raw_user_meta_data->>'avatar_url'), ''),
        NULLIF(trim(new.raw_user_meta_data->>'picture'), '')
    );

    INSERT INTO public.profiles (id, email, full_name, avatar_url, role)
    VALUES (new.id, v_email, v_full_name, v_avatar_url, v_role)
    ON CONFLICT (id) DO UPDATE SET
        email = EXCLUDED.email,
        full_name = COALESCE(EXCLUDED.full_name, public.profiles.full_name),
        avatar_url = COALESCE(EXCLUDED.avatar_url, public.profiles.avatar_url),
        updated_at = now();

    RETURN new;
END;
$$;

CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 5. Backfill aman untuk akun auth.users yang mungkin sudah pernah login sebelum migrasi ini dijalankan
INSERT INTO public.profiles (id, email, full_name, avatar_url, role)
SELECT
    u.id,
    lower(trim(COALESCE(u.email, ''))),
    COALESCE(
        NULLIF(trim(u.raw_user_meta_data->>'full_name'), ''),
        NULLIF(trim(u.raw_user_meta_data->>'name'), ''),
        NULLIF(split_part(lower(trim(COALESCE(u.email, ''))), '@', 1), ''),
        'Pengguna GuildSpace'
    ),
    COALESCE(
        NULLIF(trim(u.raw_user_meta_data->>'avatar_url'), ''),
        NULLIF(trim(u.raw_user_meta_data->>'picture'), '')
    ),
    COALESCE(
        (SELECT rw.assigned_role
           FROM public.role_whitelist rw
          WHERE lower(trim(rw.email)) = lower(trim(COALESCE(u.email, '')))
          LIMIT 1),
        CASE
            WHEN lower(trim(COALESCE(u.email, ''))) LIKE '%@uii.ac.id'
             AND lower(trim(COALESCE(u.email, ''))) NOT LIKE '%@students.uii.ac.id'
            THEN 'dosen'
            ELSE 'mahasiswa'
        END
    )
FROM auth.users u
ON CONFLICT (id) DO NOTHING;

-- 6. Row Level Security (RLS) & Perlindungan Anti-Privilege Escalation pada public.profiles
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_whitelist ENABLE ROW LEVEL SECURITY;

-- Catatan: public.role_whitelist sengaja tidak diberi policy untuk anon/authenticated
-- sehingga hanya dapat diakses dari SQL Editor / service_role / fungsi SECURITY DEFINER.

-- Helper bebas rekursi untuk mengambil role milik user yang sedang login
CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT role FROM public.profiles WHERE id = auth.uid();
$$;

-- User hanya bisa melihat profilnya sendiri
CREATE POLICY "Users can view own profile"
    ON public.profiles
    FOR SELECT
    TO authenticated
    USING (auth.uid() = id);

-- User hanya bisa update profilnya sendiri dan DILARANG mengubah kolom role
CREATE POLICY "Users can update own profile except role"
    ON public.profiles
    FOR UPDATE
    TO authenticated
    USING (auth.uid() = id)
    WITH CHECK (
        auth.uid() = id
        AND role = public.get_my_role()
    );

-- Defense-in-depth trigger: tolak eksplisit jika client mencoba memodifikasi kolom role
CREATE OR REPLACE FUNCTION public.prevent_profile_role_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF NEW.role IS DISTINCT FROM OLD.role
       AND pg_trigger_depth() = 0
       AND current_user IN ('authenticated', 'anon') THEN
        RAISE EXCEPTION 'Forbidden: role column cannot be modified from client'
            USING ERRCODE = '42501';
    END IF;
    NEW.updated_at := now();
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_prevent_profile_role_escalation
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.prevent_profile_role_escalation();

-- Sinkronisasi otomatis: jika email ditambahkan/diubah di public.role_whitelist,
-- update juga baris public.profiles yang sudah ada untuk email tersebut.
CREATE OR REPLACE FUNCTION public.sync_role_whitelist_to_profiles()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    UPDATE public.profiles
       SET role = NEW.assigned_role,
           updated_at = now()
     WHERE lower(trim(email)) = lower(trim(NEW.email));
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_whitelist_to_profiles ON public.role_whitelist;
CREATE TRIGGER trg_sync_whitelist_to_profiles
    AFTER INSERT OR UPDATE ON public.role_whitelist
    FOR EACH ROW EXECUTE FUNCTION public.sync_role_whitelist_to_profiles();

-- Client tidak boleh INSERT / DELETE langsung ke public.profiles (hanya via trigger auth.users)
REVOKE INSERT, DELETE ON public.profiles FROM anon, authenticated;

-- 7. Pastikan tabel operasional Web & Flutter (rooms & reservations) + Realtime tersedia tanpa menghapus data existing
CREATE TABLE IF NOT EXISTS public.rooms (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    building TEXT NOT NULL,
    floor INT NOT NULL DEFAULT 1,
    capacity INT NOT NULL,
    facilities JSONB NOT NULL DEFAULT '[]'::jsonb,
    status TEXT NOT NULL DEFAULT 'ACTIVE',
    opening_hour TEXT NOT NULL DEFAULT '08:00',
    closing_hour TEXT NOT NULL DEFAULT '17:00',
    image_url TEXT,
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE TABLE IF NOT EXISTS public.reservations (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    room_id TEXT NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
    user_name TEXT NOT NULL,
    organization TEXT NOT NULL,
    start_time TIMESTAMPTZ NOT NULL,
    end_time TIMESTAMPTZ NOT NULL,
    purpose TEXT NOT NULL,
    participant_count INT NOT NULL,
    additional_facilities TEXT,
    notes TEXT,
    status TEXT NOT NULL DEFAULT 'PENDING',
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'rooms'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.rooms;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'reservations'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.reservations;
    END IF;
END $$;
