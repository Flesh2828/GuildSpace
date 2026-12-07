'use client';

import React, { useState } from 'react';
import { useApp } from '@/context/AppContext';
import {
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  Sparkles,
  Lock,
  Users,
  GraduationCap,
  AlertTriangle,
  Loader2,
} from 'lucide-react';

export const LoginView = () => {
  const { signInWithGoogle, authError } = useApp();
  const [isRedirecting, setIsRedirecting] = useState(false);

  const handleGoogleLogin = async () => {
    setIsRedirecting(true);
    try {
      await signInWithGoogle();
    } finally {
      // Reset state jika popup/redirect dibatalkan atau gagal
      setTimeout(() => setIsRedirecting(false), 1500);
    }
  };

  return (
    <div className="min-h-screen roombook-mesh-bg flex items-center justify-center p-4 sm:p-6 lg:p-8 font-sans relative overflow-hidden">
      {/* Ambient Orbs */}
      <div
        className="fixed -top-24 -left-24 w-96 h-96 rounded-full blur-3xl pointer-events-none"
        style={{ background: 'radial-gradient(circle, rgba(13,148,136,0.24) 0%, transparent 70%)' }}
      />
      <div
        className="fixed -bottom-24 -right-24 w-96 h-96 rounded-full blur-3xl pointer-events-none"
        style={{ background: 'radial-gradient(circle, rgba(14,165,233,0.22) 0%, transparent 70%)' }}
      />

      <div className="max-w-5xl w-full glass-dock rounded-[32px] overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[600px] relative z-10">
        {/* Left Side: Brand Teal Frosted Showcase */}
        <div className="lg:col-span-5 bg-gradient-to-br from-brand-tealDark via-brand-teal to-sky-600 p-8 sm:p-10 text-white flex flex-col justify-between relative overflow-hidden">
          <div className="space-y-6 relative z-10">
            <div className="flex items-center gap-3">
              <img
                src="/guildspace-logo.png"
                alt="GuildSpace Logo"
                className="w-12 h-12 rounded-2xl object-cover shadow-lg border border-white/25"
              />
              <div>
                <span className="text-xl font-extrabold tracking-tight block">GuildSpace</span>
                <span className="text-xs text-teal-100">Universitas Islam Indonesia (UII)</span>
              </div>
            </div>

            <div className="space-y-3 pt-3">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 backdrop-blur-md border border-white/25 text-xs font-semibold">
                <Sparkles className="w-3.5 h-3.5 text-brand-mint" />
                Supabase Auth • Google OAuth 2.0
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold leading-tight tracking-tight">
                Reservasi Ruangan Cerdas &amp; Bebas Ghost-Booking.
              </h2>
              <p className="text-xs sm:text-sm text-teal-50/90 leading-relaxed">
                Platform terpadu Web Next.js &amp; Mobile Flutter yang berbagi database Supabase real-time dengan kontrol akses berbasis role otomatis.
              </p>
            </div>

            <div className="space-y-2.5 pt-2 text-xs">
              <div className="flex items-center gap-3 bg-white/12 p-3 rounded-2xl backdrop-blur-md border border-white/20">
                <CheckCircle2 className="w-5 h-5 text-brand-mint flex-shrink-0" />
                <span>Anti Ghost-Booking: Smart QR Check-In 15 Menit</span>
              </div>
              <div className="flex items-center gap-3 bg-white/12 p-3 rounded-2xl backdrop-blur-md border border-white/20">
                <Sparkles className="w-5 h-5 text-sky-200 flex-shrink-0" />
                <span>Machine Learning Real-Time: SVM, Naive Bayes, Logistic &amp; Linear Regression</span>
              </div>
              <div className="flex items-center gap-3 bg-white/12 p-3 rounded-2xl backdrop-blur-md border border-white/20">
                <ShieldCheck className="w-5 h-5 text-amber-200 flex-shrink-0" />
                <span>Autentikasi Google Terverifikasi &amp; Proteksi RLS PostgreSQL</span>
              </div>
            </div>
          </div>

          <div className="pt-8 text-xs text-teal-100/80 relative z-10">
            &copy; 2026 Kampus Terpadu • GuildSpace Glassmorphism v3.5
          </div>

          <div className="absolute -top-12 -right-12 w-64 h-64 rounded-full bg-white/10 blur-3xl pointer-events-none" />
          <div className="absolute -bottom-16 -left-16 w-64 h-64 rounded-full bg-teal-950/25 blur-3xl pointer-events-none" />
        </div>

        {/* Right Side: Real Google OAuth Authentication Panel */}
        <div className="lg:col-span-7 p-6 sm:p-10 flex flex-col justify-between space-y-6 bg-white/45">
          <div className="space-y-6">
            <div className="flex items-center justify-between border-b border-slate-200/70 pb-4">
              <div>
                <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
                  Masuk ke Portal GuildSpace
                </h1>
                <p className="text-xs text-slate-500 mt-1">
                  Portal Khusus <strong>Universitas Islam Indonesia</strong> — Login bebas via Google (@students.uii.ac.id, @uii.ac.id, atau @gmail.com) lalu verifikasi KTM/KTD.
                </p>
              </div>
              <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-brand-mint text-brand-tealDark border border-teal-200/80">
                <Lock className="w-3 h-3" />
                PKCE OAuth
              </span>
            </div>

            {authError && (
              <div className="p-3.5 rounded-2xl bg-rose-50/90 border border-rose-200 text-rose-800 text-xs flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold">Autentikasi Gagal</div>
                  <div className="text-rose-700 mt-0.5">{authError}</div>
                </div>
              </div>
            )}

            {/* Primary Real Google OAuth CTA */}
            <div className="p-6 rounded-[24px] glass-card space-y-5 border border-white/80">
              <div className="space-y-1">
                <div className="text-xs font-extrabold uppercase tracking-wider text-brand-tealDark">
                  Single Sign-On Terverifikasi
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Setelah masuk dengan akun Google (GCP OAuth), <strong>Mahasiswa</strong> dan <strong>Dosen UII</strong> melampirkan foto <strong>KTM</strong> atau <strong>Kartu Dosen (KTD)</strong> untuk verifikasi keamanan oleh Admin sebelum dapat memesan ruangan UII.
                </p>
              </div>

              <button
                type="button"
                disabled={isRedirecting}
                onClick={handleGoogleLogin}
                className="w-full py-3.5 px-5 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200/90 shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-3.5 group disabled:opacity-70"
              >
                {isRedirecting ? (
                  <Loader2 className="w-5 h-5 text-brand-teal animate-spin flex-shrink-0" />
                ) : (
                  <svg className="w-5 h-5 flex-shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.34 24 12 24z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.98 0 12s.45 3.82 1.25 5.42l4.03-3.15z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.34 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
                    />
                  </svg>
                )}

                <span className="text-sm font-extrabold text-slate-900">
                  {isRedirecting ? 'Mengalihkan ke Google...' : 'Masuk dengan Google'}
                </span>

                <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-brand-teal group-hover:translate-x-1 transition-all ml-auto" />
              </button>

              <div className="text-[11px] text-slate-500 text-center">
                Sesi tersinkronisasi otomatis antara Web &amp; Aplikasi Mobile Flutter.
              </div>
            </div>
          </div>

          {/* Automatic RBAC Policy Summary Card */}
          <div className="p-4 rounded-2xl glass-card space-y-3 border border-white/75">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-brand-teal" />
                Pemisahan Role Otomatis (Supabase Trigger &amp; RLS)
              </span>
              <span className="text-[10px] font-bold text-brand-tealDark bg-brand-mint px-2 py-0.5 rounded-full">
                Anti-Escalation
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px]">
              <div className="p-3 rounded-xl glass-pill space-y-1">
                <div className="font-extrabold text-teal-800 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-brand-teal" />
                  <span>Mahasiswa</span>
                </div>
                <p className="text-slate-600 text-[10px] leading-snug">
                  Bebas pakai <code className="font-mono">@students.uii.ac.id</code> atau <code className="font-mono">@gmail.com</code> + Verifikasi KTM UII.
                </p>
              </div>

              <div className="p-3 rounded-xl glass-pill space-y-1">
                <div className="font-extrabold text-indigo-800 flex items-center gap-1.5">
                  <GraduationCap className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Dosen / Pengelola</span>
                </div>
                <p className="text-slate-600 text-[10px] leading-snug">
                  Bebas pakai <code className="font-mono">@uii.ac.id</code> atau email Google lain + Verifikasi KTD UII.
                </p>
              </div>

              <div className="p-3 rounded-xl glass-pill space-y-1">
                <div className="font-extrabold text-rose-800 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-rose-600" />
                  <span>Admin / Sarpras</span>
                </div>
                <p className="text-slate-600 text-[10px] leading-snug">
                  Email terdaftar pada tabel <code className="font-mono">role_whitelist</code> Supabase.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
