'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '@/context/AppContext';
import { getRoleDisplayLabel } from '@/lib/authHelpers';
import { LogOut, ShieldCheck, Loader2, X } from 'lucide-react';

interface LogoutConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const LogoutConfirmModal: React.FC<LogoutConfirmModalProps> = ({ isOpen, onClose }) => {
  const { currentUser, logout } = useApp();
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setIsLoggingOut(false);
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isLoggingOut) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isLoggingOut, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  const handleConfirmLogout = async () => {
    setIsLoggingOut(true);
    try {
      await logout();
      onClose();
    } finally {
      setIsLoggingOut(false);
    }
  };

  const initials = (currentUser.name || 'U').trim().charAt(0).toUpperCase();

  return createPortal(
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-md flex items-center justify-center p-4"
      onClick={() => {
        if (!isLoggingOut) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="logout-modal-title"
    >
      <div
        className="glass-dock rounded-[28px] max-w-md w-full p-6 space-y-5 relative shadow-2xl border border-white/80"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          disabled={isLoggingOut}
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-full glass-pill text-slate-600 hover:text-slate-900 disabled:opacity-50 transition-colors"
          aria-label="Tutup dialog keluar akun"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Header */}
        <div className="flex items-start gap-3.5 pr-8">
          <div className="w-11 h-11 rounded-2xl bg-rose-500/15 text-rose-600 border border-rose-200 flex items-center justify-center flex-shrink-0">
            <LogOut className="w-5 h-5" />
          </div>
          <div>
            <h3
              id="logout-modal-title"
              className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight"
            >
              Keluar dari Akun GuildSpace?
            </h3>
            <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
              Sesi Google OAuth pada perangkat ini akan diakhiri. Seluruh data reservasi dan riwayat Anda tetap tersimpan aman di Supabase.
            </p>
          </div>
        </div>

        {/* Active Account Summary Card */}
        <div className="p-4 rounded-2xl glass-card border border-white/85 flex items-center gap-3.5">
          {currentUser.avatarUrl ? (
            <img
              src={currentUser.avatarUrl}
              alt={currentUser.name}
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-full object-cover ring-2 ring-teal-500/30 flex-shrink-0"
            />
          ) : (
            <div className="w-12 h-12 rounded-full btn-teal text-white font-extrabold text-base flex items-center justify-center ring-2 ring-teal-500/30 flex-shrink-0">
              {initials}
            </div>
          )}

          <div className="min-w-0 flex-1">
            <div className="text-sm font-extrabold text-slate-900 truncate">
              {currentUser.name}
            </div>
            <div className="text-xs text-slate-500 truncate mt-0.5">{currentUser.email}</div>
            <div className="mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-brand-mint text-brand-tealDark border border-teal-200/80 text-[10px] font-extrabold">
              <ShieldCheck className="w-3 h-3" />
              <span>{getRoleDisplayLabel(currentUser.role)}</span>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            disabled={isLoggingOut}
            onClick={onClose}
            className="px-4 py-2.5 rounded-2xl glass-pill text-xs font-bold text-slate-700 hover:text-slate-950 hover:bg-white/90 transition-all disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={isLoggingOut}
            onClick={() => void handleConfirmLogout()}
            className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-700 hover:to-red-700 text-white text-xs font-extrabold shadow-md shadow-rose-500/20 transition-all inline-flex items-center gap-2 disabled:opacity-70"
          >
            {isLoggingOut ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Mengeluarkan...</span>
              </>
            ) : (
              <>
                <LogOut className="w-4 h-4" />
                <span>Ya, Keluar Akun</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
