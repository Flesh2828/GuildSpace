-- ==============================================================================
-- GuildSpace Migration: Storage Bucket `booking-documents` untuk Lampiran Reservasi
-- Target: Supabase Dashboard -> SQL Editor (Idempotent)
-- Mendukung gambar (JPG/PNG/WebP), PDF, dan dokumen Word (DOC/DOCX) hingga 10 MB.
-- ==============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'booking-documents',
    'booking-documents',
    true,
    10485760,
    ARRAY[
        'image/jpeg',
        'image/png',
        'image/webp',
        'application/pdf',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ]
)
ON CONFLICT (id) DO UPDATE SET
    public = true,
    file_size_limit = 10485760,
    allowed_mime_types = ARRAY[
        'image/jpeg',
        'image/png',
        'image/webp',
        'application/pdf',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ];

DROP POLICY IF EXISTS "Public read booking documents" ON storage.objects;
CREATE POLICY "Public read booking documents"
    ON storage.objects FOR SELECT
    USING (bucket_id = 'booking-documents');

DROP POLICY IF EXISTS "Authenticated upload booking documents" ON storage.objects;
CREATE POLICY "Authenticated upload booking documents"
    ON storage.objects FOR INSERT
    TO authenticated
    WITH CHECK (bucket_id = 'booking-documents');

DROP POLICY IF EXISTS "Authenticated update booking documents" ON storage.objects;
CREATE POLICY "Authenticated update booking documents"
    ON storage.objects FOR UPDATE
    TO authenticated
    USING (bucket_id = 'booking-documents')
    WITH CHECK (bucket_id = 'booking-documents');

DROP POLICY IF EXISTS "Authenticated delete booking documents" ON storage.objects;
CREATE POLICY "Authenticated delete booking documents"
    ON storage.objects FOR DELETE
    TO authenticated
    USING (bucket_id = 'booking-documents');
