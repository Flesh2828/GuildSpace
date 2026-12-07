'use client';

import React, { Suspense, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { ShieldCheck, AlertTriangle, ArrowLeft, Loader2 } from 'lucide-react';

function AuthCallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const hasExchangedRef = useRef(false);

  const [statusMessage, setStatusMessage] = useState(
    'Memverifikasi sesi Google OAuth dengan Supabase...'
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (hasExchangedRef.current) return;
    hasExchangedRef.current = true;

    const completeOAuthFlow = async () => {
      const oauthError = searchParams.get('error');
      const oauthErrorDesc = searchParams.get('error_description');
      const code = searchParams.get('code');

      if (oauthError) {
        setErrorMessage(
          oauthErrorDesc || `Autentikasi Google dibatalkan atau ditolak (${oauthError}).`
        );
        return;
      }

      try {
        // 1. Cek apakah session sudah aktif
        const { data: existingData } = await supabase.auth.getSession();
        let activeUser = existingData.session?.user ?? null;

        // 2. Tukar authorization code PKCE menjadi session Supabase
        if (!activeUser && code) {
          setStatusMessage('Menukar kode otorisasi Google menjadi sesi terenkripsi...');
          const { data: exchangeData, error: exchangeError } =
            await supabase.auth.exchangeCodeForSession(code);

          if (exchangeError) {
            setErrorMessage(
              exchangeError.message || 'Gagal menukar kode OAuth menjadi sesi Supabase.'
            );
            return;
          }
          activeUser = exchangeData.session?.user ?? exchangeData.user ?? null;
        }

        if (!activeUser) {
          router.replace('/');
          return;
        }

        // 3. Pastikan trigger database sudah membuat baris di public.profiles
        setStatusMessage('Menyelaraskan hak akses role dari tabel profiles...');
        for (let attempt = 0; attempt < 3; attempt++) {
          const { data: profile } = await supabase
            .from('profiles')
            .select('id, role')
            .eq('id', activeUser.id)
            .maybeSingle();

          if (profile) break;
          await new Promise((resolve) => setTimeout(resolve, 300));
        }

        if (typeof window !== 'undefined') {
          window.sessionStorage.setItem('guildspace_fresh_oauth', '1');
        }
        router.replace('/');
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Terjadi kesalahan saat menyelesaikan login Google.';
        setErrorMessage(msg);
      }
    };

    void completeOAuthFlow();
  }, [router, searchParams]);

  return (
    <div className="min-h-screen roombook-mesh-bg flex items-center justify-center p-6 font-sans">
      <div className="glass-dock rounded-[28px] max-w-md w-full p-8 text-center space-y-5">
        <div className="w-14 h-14 mx-auto rounded-2xl btn-teal text-white flex items-center justify-center shadow-teal-glow">
          {errorMessage ? (
            <AlertTriangle className="w-7 h-7" />
          ) : (
            <ShieldCheck className="w-7 h-7" />
          )}
        </div>

        {errorMessage ? (
          <>
            <div className="space-y-2">
              <h1 className="text-lg font-extrabold text-slate-900">
                Verifikasi Google OAuth Gagal
              </h1>
              <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-2xl p-3 leading-relaxed">
                {errorMessage}
              </p>
            </div>

            <button
              type="button"
              onClick={() => router.replace('/')}
              className="w-full py-3 px-4 rounded-2xl btn-teal font-bold text-xs inline-flex items-center justify-center gap-2"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Kembali ke Halaman Login</span>
            </button>
          </>
        ) : (
          <>
            <div className="space-y-2">
              <h1 className="text-lg font-extrabold text-slate-900">
                Menyelesaikan Login Google
              </h1>
              <p className="text-xs text-slate-600 leading-relaxed">{statusMessage}</p>
            </div>

            <div className="flex items-center justify-center gap-2 text-xs font-bold text-brand-teal">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Mohon tunggu sebentar...</span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default function AuthCallbackPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen roombook-mesh-bg flex items-center justify-center p-6 font-sans">
          <div className="glass-dock rounded-[28px] max-w-md w-full p-8 text-center space-y-4">
            <Loader2 className="w-8 h-8 mx-auto text-brand-teal animate-spin" />
            <p className="text-xs font-bold text-slate-600">
              Menyiapkan sesi autentikasi Supabase...
            </p>
          </div>
        </div>
      }
    >
      <AuthCallbackContent />
    </Suspense>
  );
}
