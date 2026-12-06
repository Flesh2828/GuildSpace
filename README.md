# GuildSpace — Platform Terpadu Manajemen Komunitas & Reservasi Ruang Kampus

> **Evolusi Proyek:** RoomBook (Reservasi Ruang Kampus) → **GuildSpace**  
> **Pengembang:** Hafidz Taufiqurrahman (`25523049`)  
> **Mata Kuliah:** Fundamen Sains Data — Proyek Besar (Tahap Implementasi)  
> **Platform:** Web Application (Next.js 14) & Mobile Application (Flutter Android/Desktop) tersinkronisasi via Supabase

---

## 1. Ringkasan Proyek

**GuildSpace** adalah platform terpadu manajemen komunitas (*Guild Hub*) dan reservasi ruang fisik kampus (*Space Catalog & Smart Booking*) yang dirancang untuk mengatasi koordinasi kegiatan yang terpecah, bentrok jadwal kuliah reguler maupun antar-organisasi, serta masalah *ghost-booking* (ruangan dipesan tetapi tidak digunakan).

Aplikasi Web (Next.js) dan Mobile (Flutter) terhubung ke satu proyek **Supabase** bersama dengan sinkronisasi *real-time*, autentikasi **Google OAuth 2.0 (PKCE)** berbasis peran otomatis (*Role-Based Access Control*), validasi presensi **Dynamic QR Code + Geofencing + Auto-Release 15 menit**, serta **4 model Machine Learning (Non-AI API)** yang berjalan secara *Cloud Edge Function* dengan *Local On-Device Fallback*.

---

## 2. Arsitektur Sistem

```text
+-----------------------------------+       +-----------------------------------+
|      Web Client (Next.js 14)      |       |     Mobile Client (Flutter)       |
|  TypeScript • Tailwind • Vitest   |       |  Dart • supabase_flutter • QR     |
|  src/app/ • src/components/       |       |  mobile_flutter/lib/              |
+-----------------+-----------------+       +-----------------+-----------------+
                  |                                           |
                  +---------------------+---------------------+
                                        |
                                        v
+-------------------------------------------------------------------------------+
|                        SUPABASE BACKEND & REALTIME HUB                        |
|  1. Auth (Google OAuth 2.0 PKCE + Trigger handle_new_user + role_whitelist)   |
|  2. PostgreSQL + Realtime (rooms, reservations, academic_schedules,           |
|     bot_integrations, external_notification_logs, profiles, role_whitelist)   |
|  3. Storage Buckets (room-images, booking-documents)                          |
|  4. Edge Functions (ml-inference, ai-smart-booking, create-reservation,       |
|     approve-reservation)                                                      |
+---------------------------------------+---------------------------------------+
                                        |
                                        v
+-------------------------------------------------------------------------------+
|                          INTEGRASI EKSTERNAL, AI & ML                         |
|  • Google Gemini API (/api/ai/smart-booking & Edge Function ai-smart-booking) |
|  • Discord Webhook API (/api/integrations/notify & Flutter HTTP Client)       |
|  • 4 Model ML (Naive Bayes, Logistic Regression, SVM, Linear Regression)      |
+-------------------------------------------------------------------------------+
```

### Rincian Stack Teknologi
- **Web Application (`src/`):** Next.js 14 (`14.2.35`, App Router), React 18, TypeScript 5, Tailwind CSS 3.4, `lucide-react`, `qrcode`, `@supabase/supabase-js`, dan **Vitest** (24 unit test terverifikasi).
- **Mobile Application (`mobile_flutter/`):** Flutter / Dart (`sdk >= 3.0.0`), `supabase_flutter`, `qr_flutter`, `file_picker`, `http`, `google_fonts`, `cached_network_image`.
- **Database & Serverless (`supabase/`):** PostgreSQL, Supabase Auth (Google OAuth PKCE), Supabase Realtime (`postgres_changes`), Supabase Storage, serta Deno Edge Functions (`ml-inference`, `create-reservation`, `approve-reservation`).

---

## 3. Fitur Utama & Status Implementasi

### Sudah Diimplementasikan
1. **Autentikasi Google OAuth 2.0 & RBAC Otomatis:**
   - Login Google nyata dengan PKCE flow di Web (`/auth/callback`) dan Flutter (`com.guildspace.app://login-callback` untuk Android/iOS & loopback HTTP server `localhost:43823/auth-callback` untuk Desktop).
   - Penentuan *role* otomatis di level database melalui trigger `handle_new_user()` (`supabase/migrations/20261206_google_oauth_profiles_rbac.sql`):
     - Prioritas 1: Tabel `public.role_whitelist` (`admin` / `dosen`).
     - Prioritas 2: Domain `@uii.ac.id` (bukan `@students.uii.ac.id`) → `dosen`.
     - Prioritas 3: Default (`@students.uii.ac.id`, `@gmail.com` umum) → `mahasiswa`.
   - Proteksi *anti-privilege escalation* dengan Row Level Security (RLS) pada `public.profiles` dan `public.role_whitelist`, serta trigger `trg_prevent_profile_role_escalation`.
2. **Sinkronisasi Real-Time Web ↔ Mobile:**
   - Perubahan data pada `reservations`, `rooms`, `academic_schedules`, `bot_integrations`, dan `external_notification_logs` langsung tersinkronisasi lintas perangkat melalui Supabase Realtime.
3. **Anti Ghost-Booking (Dynamic QR 30 Detik + Geofencing + Auto-Release 15 Menit):**
   - Token QR berotasi setiap 30 detik berbasis hash FNV-1a (`GS-DYN-<window>-<sig>`) untuk mencegah penyalahgunaan tangkapan layar (*screenshot*) jarak jauh (`src/lib/qrGeofence.ts` & `mobile_flutter/lib/utils/qr_geofence_helper.dart`).
   - Validasi radius lokasi dengan rumus Haversine (default 75 meter). *Catatan: Web mendukung Browser Geolocation API + mode simulasi, sedangkan Mobile Flutter saat ini masih menggunakan simulasi koordinat.*
   - Penyapuan otomatis (*auto-release*) mengubah status `APPROVED` menjadi `CANCELLED_GHOST` apabila melewati batas 15 menit tanpa check-in.
4. **4 Algoritma Machine Learning Real-Time (Non-AI API):**
   - **Naive Bayes:** Klasifikasi kategori kegiatan (`AKADEMIK`, `ORMAWA`, `SEMINAR`, `UMUM`) dan deteksi teks *spam* / tidak valid.
   - **Logistic Regression:** Prediksi probabilitas risiko *no-show* menggunakan fungsi Sigmoid (`noShowProbability` 0–100% dan level risiko `LOW`/`MEDIUM`/`HIGH`).
   - **Support Vector Machine (SVM):** Rekomendasi keputusan persetujuan (`AUTO_APPROVE`, `MANUAL_REVIEW`, `AUTO_REJECT`) berdasarkan rasio kapasitas, *spam*, riwayat *no-show*, dan konflik jadwal.
   - **Linear Regression:** Estimasi konsumsi energi listrik (`kWh`, termasuk rincian pendingin/AC, lampu, perangkat) dan proyeksi okupansi mingguan ruangan.
   - Berjalan lewat Supabase Edge Function `ml-inference` dengan **Local On-Device Fallback** (`src/lib/mlEngine.ts` & `mobile_flutter/lib/services/ml_service.dart`), sehingga tetap aktif meskipun perangkat sedang *offline*.
5. **Sinkronisasi Jadwal Kuliah (SIAKAD/Sarpras) & Validasi Anti-Bentrok:**
   - Impor jadwal kuliah via endpoint `/api/academic-sync` (GET feed & POST CSV) dan pemblokiran jadwal manual oleh Admin/Dosen agar tidak bertabrakan dengan kegiatan komunitas.
6. **AI Smart Booking Assistant (Google Gemini API):**
   - Ekstraksi bahasa alami (*NLP Smart Booking Parser*) menggunakan **Google Gemini API** (`gemini-3.1-flash-lite` dengan *fallback* `gemini-3-flash-preview`) melalui endpoint server `/api/ai/smart-booking` (Web) dan Supabase Edge Function `ai-smart-booking` (Mobile Flutter).
   - Pengguna cukup mengetik kalimat seperti *"Rapat panitia BEM 25 orang besok jam 14:00-16:00 butuh proyektor"* → Gemini AI merekomendasikan ruangan terbaik dari katalog aktif dan langsung mengisi (*auto-fill*) formulir reservasi, yang otomatis memicu evaluasi 4 model ML.
7. **Guild Hub, Ekspor Laporan Resmi Sarpras & Bot Discord:**
   - Pengelolaan komunitas, kode undangan, peran anggota, dan agenda yang terhubung langsung ke form reservasi (saat ini masih tersimpan di *local cache* masing-masing klien).
   - Ekspor laporan resmi standar Sarpras dalam format **Excel Multi-Sheet (`.xls` SpreadsheetML)**, **CSV UTF-8**, dan **PDF Siap Cetak** beserta penjadwalan laporan.
   - Pengiriman notifikasi *live* ke channel Discord melalui Discord Webhook API (`/api/integrations/notify` & Flutter HTTP client).

### Rencana Pengembangan Lanjutan (Belum Selesai / Tahap Berikutnya)
- **Sinkronisasi Cloud Penuh Modul Guild Hub:** Menyinkronkan `guilds`, anggota, dan agenda ke tabel `public.guilds` secara *real-time* lintas perangkat.
- **Pengerasan RLS Tabel Operasional & Penyelarasan Skema:** Mengaktifkan kembali RLS per-role pada 6 tabel operasional setelah fase uji sinkronisasi selesai.
- **GPS Hardware Asli di Flutter & Skala Besar:** Integrasi plugin `geolocator` pada APK Mobile, *Common Free Time Finder* skala besar, serta *re-training* otomatis model ML berbasis data historis riil.

---

## 4. Petunjuk Menjalankan Aplikasi

### A. Persiapan Database Supabase & Google OAuth
1. Buka **Supabase Dashboard → SQL Editor**, lalu jalankan secara berurutan:
   - `supabase/migrations/20261206_google_oauth_profiles_rbac.sql`
   - `supabase/migrations/20261206_guildspace_full_sync.sql`
2. Daftarkan email penguji (Admin/Dosen) ke tabel `public.role_whitelist`, contoh:
   ```sql
   INSERT INTO public.role_whitelist (email, assigned_role, notes)
   VALUES
     ('admin.penguji@gmail.com', 'admin', 'Akun Penguji Admin Sarpras'),
     ('dosen.penguji@gmail.com', 'dosen', 'Akun Penguji Dosen')
   ON CONFLICT (email) DO UPDATE SET assigned_role = EXCLUDED.assigned_role;
   ```
3. Pada **Supabase Authentication → Providers → Google**, aktifkan Google Provider dengan `Client ID` dan `Client Secret` dari Google Cloud Console (GCP).
4. Pada **Supabase Authentication → URL Configuration → Redirect URLs**, tambahkan:
   - `http://localhost:3000/auth/callback`
   - `https://<domain-vercel-anda>.vercel.app/auth/callback`
   - `com.guildspace.app://login-callback`
   - `http://localhost:43823/auth-callback` (untuk login desktop Flutter)

### B. Menjalankan Aplikasi Web (Next.js)
1. Salin `.env.example` menjadi `.env.local` dan lengkapi kredensial Supabase:
   ```bash
   cp .env.example .env.local
   ```
   Pastikan variabel berikut terisi:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` (atau `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`)
   - `NEXT_PUBLIC_AUTH_REDIRECT_URL`
   - `GEMINI_API_KEY` *(dari Google AI Studio — hanya di sisi server, jangan gunakan prefix `NEXT_PUBLIC_`)*
2. Instal dependensi dan jalankan server pengembangan:
   ```bash
   npm install
   npm run dev
   ```
   Akses aplikasi di **`http://localhost:3000`**.
3. Menjalankan unit test dan build produksi:
   ```bash
   npm run test
   npm run build
   ```

### C. Menjalankan & Build Aplikasi Mobile (Flutter)
Konfigurasi default Supabase tersedia di `mobile_flutter/lib/config/supabase_config.dart` (dapat ditimpa dengan `--dart-define=SUPABASE_URL=...` dan `--dart-define=SUPABASE_ANON_KEY=...`).

```bash
cd mobile_flutter
flutter pub get
flutter run
```

Untuk membuat file **APK Release** Android yang siap didistribusikan:
```bash
cd mobile_flutter
flutter build apk --release
```
Hasil build APK akan tersedia di:
`mobile_flutter/build/app/outputs/flutter-apk/app-release.apk`

---

## 5. Dokumentasi Pendukung

Dokumentasi perancangan awal dan referensi teknis tambahan tersedia pada folder [`docs/`](./docs/):
- [ARCHITECTURE.md](./docs/ARCHITECTURE.md) — Arsitektur sistem & diagram komunikasi
- [DATABASE.md](./docs/DATABASE.md) — Skema database & relasi
- [SECURITY.md](./docs/SECURITY.md) — Keamanan & otorisasi
- [DEPLOYMENT.md](./docs/DEPLOYMENT.md) — Panduan build & deployment produksi
