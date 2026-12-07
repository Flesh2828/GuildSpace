-- ==============================================================================
-- GuildSpace Migration: UII Single-Campus Scope + Identity Verification (KTM/KTD)
-- Target: Supabase Dashboard -> SQL Editor (Idempotent)
-- Catatan:
--   1. Mengunci cakupan kampus ke Universitas Islam Indonesia (UII).
--   2. Semua pengguna non-admin (@students.uii.ac.id, @uii.ac.id, maupun @gmail.com)
--      wajib mengisi form verifikasi identitas & mengunggah foto KTM (Mahasiswa)
--      atau KTD/Surat Tugas (Dosen), lalu menunggu persetujuan Admin UII.
-- ==============================================================================

-- 1. Tambahkan kolom verifikasi identitas pada public.profiles
ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS verification_status TEXT NOT NULL DEFAULT 'UNVERIFIED',
    ADD COLUMN IF NOT EXISTS requested_role TEXT,
    ADD COLUMN IF NOT EXISTS institution TEXT NOT NULL DEFAULT 'Universitas Islam Indonesia',
    ADD COLUMN IF NOT EXISTS faculty TEXT,
    ADD COLUMN IF NOT EXISTS study_program TEXT,
    ADD COLUMN IF NOT EXISTS cohort_year TEXT,
    ADD COLUMN IF NOT EXISTS id_card_url TEXT,
    ADD COLUMN IF NOT EXISTS id_card_type TEXT,
    ADD COLUMN IF NOT EXISTS verification_submitted_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS verified_by UUID REFERENCES auth.users(id),
    ADD COLUMN IF NOT EXISTS verification_rejection_reason TEXT;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'profiles_verification_status_check'
          AND conrelid = 'public.profiles'::regclass
    ) THEN
        ALTER TABLE public.profiles
            ADD CONSTRAINT profiles_verification_status_check
            CHECK (verification_status IN ('UNVERIFIED', 'PENDING', 'APPROVED', 'REJECTED'));
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'profiles_requested_role_check'
          AND conrelid = 'public.profiles'::regclass
    ) THEN
        ALTER TABLE public.profiles
            ADD CONSTRAINT profiles_requested_role_check
            CHECK (requested_role IS NULL OR requested_role IN ('mahasiswa', 'dosen'));
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'profiles_id_card_type_check'
          AND conrelid = 'public.profiles'::regclass
    ) THEN
        ALTER TABLE public.profiles
            ADD CONSTRAINT profiles_id_card_type_check
            CHECK (id_card_type IS NULL OR id_card_type IN ('KTM', 'KTD'));
    END IF;
END $$;

-- 2. Pastikan Admin yang sudah ada otomatis APPROVED agar tidak terkunci oleh gate verifikasi
UPDATE public.profiles
   SET verification_status = 'APPROVED',
       verified_at = COALESCE(verified_at, now()),
       institution = COALESCE(NULLIF(trim(institution), ''), 'Universitas Islam Indonesia')
 WHERE role = 'admin';

-- 3. Helper bebas rekursi RLS untuk mengambil status verifikasi pengguna aktif
CREATE OR REPLACE FUNCTION public.get_my_verification_status()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT verification_status FROM public.profiles WHERE id = auth.uid();
$$;

-- 4. Perbarui trigger handle_new_user() dan sync_role_whitelist_to_profiles()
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
    v_verification_status TEXT;
    v_verified_at TIMESTAMPTZ;
    v_full_name TEXT;
    v_avatar_url TEXT;
BEGIN
    PERFORM set_config('app.bypass_profile_guard', 'on', true);

    v_email := lower(trim(COALESCE(new.email, '')));

    SELECT assigned_role
      INTO v_whitelist_role
      FROM public.role_whitelist
     WHERE lower(trim(email)) = v_email
     LIMIT 1;

    IF v_whitelist_role IS NOT NULL THEN
        v_role := v_whitelist_role;
    ELSIF v_email LIKE '%@uii.ac.id' AND v_email NOT LIKE '%@students.uii.ac.id' THEN
        v_role := 'dosen';
    ELSE
        v_role := 'mahasiswa';
    END IF;

    IF v_role = 'admin' THEN
        v_verification_status := 'APPROVED';
        v_verified_at := now();
    ELSE
        v_verification_status := 'UNVERIFIED';
        v_verified_at := NULL;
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

    INSERT INTO public.profiles (
        id,
        email,
        full_name,
        avatar_url,
        role,
        requested_role,
        institution,
        verification_status,
        verified_at
    )
    VALUES (
        new.id,
        v_email,
        v_full_name,
        v_avatar_url,
        v_role,
        CASE WHEN v_role IN ('mahasiswa', 'dosen') THEN v_role ELSE NULL END,
        'Universitas Islam Indonesia',
        v_verification_status,
        v_verified_at
    )
    ON CONFLICT (id) DO UPDATE SET
        email = EXCLUDED.email,
        full_name = COALESCE(EXCLUDED.full_name, public.profiles.full_name),
        avatar_url = COALESCE(EXCLUDED.avatar_url, public.profiles.avatar_url),
        updated_at = now();

    RETURN new;
END;
$$;

CREATE OR REPLACE FUNCTION public.sync_role_whitelist_to_profiles()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    PERFORM set_config('app.bypass_profile_guard', 'on', true);

    UPDATE public.profiles
       SET role = NEW.assigned_role,
           verification_status = CASE
               WHEN NEW.assigned_role = 'admin' THEN 'APPROVED'
               ELSE verification_status
           END,
           verified_at = CASE
               WHEN NEW.assigned_role = 'admin' THEN COALESCE(verified_at, now())
               ELSE verified_at
           END,
           updated_at = now()
     WHERE lower(trim(email)) = lower(trim(NEW.email));
    RETURN NEW;
END;
$$;

-- 5. Perketat trigger anti-escalation agar client tidak bisa approve dirinya sendiri
CREATE OR REPLACE FUNCTION public.prevent_profile_role_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF COALESCE(current_setting('app.bypass_profile_guard', true), '') <> 'on'
       AND pg_trigger_depth() = 0
       AND current_user IN ('authenticated', 'anon') THEN
        IF NEW.role IS DISTINCT FROM OLD.role THEN
            RAISE EXCEPTION 'Forbidden: role column cannot be modified from client'
                USING ERRCODE = '42501';
        END IF;

        IF NEW.verified_at IS DISTINCT FROM OLD.verified_at
           OR NEW.verified_by IS DISTINCT FROM OLD.verified_by THEN
            RAISE EXCEPTION 'Forbidden: verification audit columns are admin-only'
                USING ERRCODE = '42501';
        END IF;

        IF NEW.verification_status IS DISTINCT FROM OLD.verification_status
           AND NEW.verification_status NOT IN ('PENDING', 'UNVERIFIED') THEN
            RAISE EXCEPTION 'Forbidden: verification_status can only be approved or rejected by Admin'
                USING ERRCODE = '42501';
        END IF;
    END IF;

    NEW.updated_at := now();
    RETURN NEW;
END;
$$;

-- 6. RLS Policies pada public.profiles
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
CREATE POLICY "Users can view own profile"
    ON public.profiles
    FOR SELECT
    TO authenticated
    USING (auth.uid() = id);

DROP POLICY IF EXISTS "Admins can view all profiles" ON public.profiles;
CREATE POLICY "Admins can view all profiles"
    ON public.profiles
    FOR SELECT
    TO authenticated
    USING (public.get_my_role() = 'admin');

DROP POLICY IF EXISTS "Users can update own profile except role" ON public.profiles;
CREATE POLICY "Users can update own profile except role"
    ON public.profiles
    FOR UPDATE
    TO authenticated
    USING (auth.uid() = id)
    WITH CHECK (
        auth.uid() = id
        AND role = public.get_my_role()
        AND (
            verification_status IN ('UNVERIFIED', 'PENDING')
            OR verification_status = public.get_my_verification_status()
        )
    );

-- 7. RPC khusus Admin UII untuk menyetujui / menolak verifikasi KTM/KTD
CREATE OR REPLACE FUNCTION public.admin_review_identity_verification(
    p_target_user_id UUID,
    p_decision TEXT,
    p_rejection_reason TEXT DEFAULT NULL
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_caller_role TEXT;
    v_decision TEXT;
    v_updated public.profiles;
BEGIN
    v_caller_role := public.get_my_role();
    IF v_caller_role IS DISTINCT FROM 'admin' THEN
        RAISE EXCEPTION 'Forbidden: Hanya Admin UII/Sarpras yang berwenang memverifikasi identitas.'
            USING ERRCODE = '42501';
    END IF;

    v_decision := upper(trim(COALESCE(p_decision, '')));
    IF v_decision NOT IN ('APPROVED', 'REJECTED') THEN
        RAISE EXCEPTION 'Invalid decision: gunakan APPROVED atau REJECTED.'
            USING ERRCODE = '22023';
    END IF;

    PERFORM set_config('app.bypass_profile_guard', 'on', true);

    IF v_decision = 'APPROVED' THEN
        UPDATE public.profiles
           SET verification_status = 'APPROVED',
               role = CASE
                   WHEN role = 'admin' THEN 'admin'
                   WHEN requested_role IN ('mahasiswa', 'dosen') THEN requested_role
                   ELSE role
               END,
               department = COALESCE(
                   NULLIF(
                       trim(
                           concat_ws(
                               ' - ',
                               NULLIF(trim(study_program), ''),
                               NULLIF(trim(faculty), '')
                           )
                       ),
                       ''
                   ),
                   department
               ),
               verified_at = now(),
               verified_by = auth.uid(),
               verification_rejection_reason = NULL,
               updated_at = now()
         WHERE id = p_target_user_id
         RETURNING * INTO v_updated;
    ELSE
        UPDATE public.profiles
           SET verification_status = 'REJECTED',
               verified_at = NULL,
               verified_by = auth.uid(),
               verification_rejection_reason = COALESCE(
                   NULLIF(trim(p_rejection_reason), ''),
                   'Data atau foto KTM/KTD belum sesuai dengan identitas resmi UII. Silakan perbaiki dan ajukan ulang.'
               ),
               updated_at = now()
         WHERE id = p_target_user_id
         RETURNING * INTO v_updated;
    END IF;

    IF v_updated.id IS NULL THEN
        RAISE EXCEPTION 'Target profil pengguna tidak ditemukan.'
            USING ERRCODE = 'P0002';
    END IF;

    RETURN v_updated;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_review_identity_verification(UUID, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_review_identity_verification(UUID, TEXT, TEXT) TO authenticated;

-- 8. Pastikan public.profiles masuk publikasi Supabase Realtime
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = 'profiles'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.profiles;
    END IF;
END $$;

-- 9. Buat Supabase Storage Bucket `identity-cards` untuk foto KTM (Mahasiswa) & KTD (Dosen), maks 5MB
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'identity-cards',
    'identity-cards',
    true,
    5242880,
    ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
    public = true,
    file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];

DROP POLICY IF EXISTS "Public read identity cards" ON storage.objects;
CREATE POLICY "Public read identity cards"
    ON storage.objects FOR SELECT
    USING (bucket_id = 'identity-cards');

DROP POLICY IF EXISTS "Users can upload own identity card" ON storage.objects;
CREATE POLICY "Users can upload own identity card"
    ON storage.objects FOR INSERT
    TO authenticated
    WITH CHECK (
        bucket_id = 'identity-cards'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

DROP POLICY IF EXISTS "Users can update own identity card" ON storage.objects;
CREATE POLICY "Users can update own identity card"
    ON storage.objects FOR UPDATE
    TO authenticated
    USING (
        bucket_id = 'identity-cards'
        AND (storage.foldername(name))[1] = auth.uid()::text
    )
    WITH CHECK (
        bucket_id = 'identity-cards'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );

DROP POLICY IF EXISTS "Users can delete own identity card" ON storage.objects;
CREATE POLICY "Users can delete own identity card"
    ON storage.objects FOR DELETE
    TO authenticated
    USING (
        bucket_id = 'identity-cards'
        AND (storage.foldername(name))[1] = auth.uid()::text
    );
