'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '@/context/AppContext';
import { getRoleDisplayLabel } from '@/lib/authHelpers';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Upload,
  User as UserIcon,
  X,
} from 'lucide-react';

interface EditProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const MAX_FILE_SIZE_BYTES = 2 * 1024 * 1024; // 2MB
const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export const EditProfileModal: React.FC<EditProfileModalProps> = ({ isOpen, onClose }) => {
  const { currentUser, updateProfile } = useApp();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [fullName, setFullName] = useState(currentUser.name);
  const [phone, setPhone] = useState(currentUser.phone || '');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(currentUser.avatarUrl || null);
  const [resetToGoogleAvatar, setResetToGoogleAvatar] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setFullName(currentUser.name);
    setPhone(currentUser.phone || '');
    setSelectedFile(null);
    setPreviewUrl(currentUser.avatarUrl || null);
    setResetToGoogleAvatar(false);
    setErrorMsg('');
    setIsSaving(false);
  }, [isOpen, currentUser.name, currentUser.phone, currentUser.avatarUrl]);

  useEffect(() => {
    return () => {
      if (previewUrl && previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSaving, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
      setErrorMsg('Format foto tidak valid. Gunakan file JPG, PNG, atau WebP.');
      e.target.value = '';
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setErrorMsg('Ukuran foto maksimal 2MB. Pilih gambar yang lebih kecil.');
      e.target.value = '';
      return;
    }

    if (previewUrl && previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(previewUrl);
    }

    setErrorMsg('');
    setSelectedFile(file);
    setResetToGoogleAvatar(false);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleResetToGoogle = () => {
    if (previewUrl && previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(previewUrl);
    }
    setSelectedFile(null);
    setResetToGoogleAvatar(true);
    setPreviewUrl(null);
    setErrorMsg('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = fullName.trim();
    if (!cleanName) {
      setErrorMsg('Nama tampilan wajib diisi.');
      return;
    }

    setIsSaving(true);
    setErrorMsg('');
    try {
      const res = await updateProfile({
        fullName: cleanName,
        phone: phone.trim(),
        avatarFile: selectedFile,
        resetToGoogleAvatar,
      });
      if (res.success) {
        onClose();
      } else {
        setErrorMsg(res.error || 'Gagal menyimpan perubahan profil.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const initials = (fullName.trim() || currentUser.name || 'U').charAt(0).toUpperCase();

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-md"
      onClick={() => !isSaving && onClose()}
    >
      <div
        className="glass-dock rounded-[28px] max-w-md w-full p-6 space-y-5 relative max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          disabled={isSaving}
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-full glass-pill text-slate-600 hover:text-slate-900 disabled:opacity-50"
          aria-label="Tutup modal edit profil"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Header */}
        <div className="flex items-start gap-3 pr-8">
          <div className="w-11 h-11 rounded-2xl bg-brand-mint text-brand-tealDark border border-teal-200 flex items-center justify-center flex-shrink-0">
            <UserIcon className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight">
              Edit Profil Akun
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Perubahan nama &amp; foto otomatis tersinkronisasi antara Web dan aplikasi Mobile Flutter.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Avatar Preview & Upload Controls */}
          <div className="p-4 rounded-2xl bg-white/70 border border-white/90 flex flex-col items-center gap-3">
            <div className="relative group">
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt={fullName || currentUser.name}
                  referrerPolicy="no-referrer"
                  className="w-24 h-24 rounded-full object-cover ring-4 ring-teal-500/25 shadow-md"
                />
              ) : (
                <div className="w-24 h-24 rounded-full btn-teal text-white font-extrabold text-3xl flex items-center justify-center ring-4 ring-teal-500/25 shadow-md">
                  {initials}
                </div>
              )}

              <button
                type="button"
                disabled={isSaving}
                onClick={() => fileInputRef.current?.click()}
                className="absolute bottom-0 right-0 w-8 h-8 rounded-full btn-teal text-white flex items-center justify-center shadow-lg border-2 border-white hover:scale-105 transition-transform"
                title="Pilih foto baru"
              >
                <Camera className="w-4 h-4" />
              </button>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileChange}
              className="hidden"
            />

            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                disabled={isSaving}
                onClick={() => fileInputRef.current?.click()}
                className="px-3.5 py-2 rounded-xl glass-pill hover:bg-white text-brand-tealDark font-extrabold text-xs flex items-center gap-1.5 transition-all"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{selectedFile ? 'Ganti Foto Terpilih' : 'Unggah Foto Profil'}</span>
              </button>

              {(currentUser.avatarUrl || selectedFile) && (
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={handleResetToGoogle}
                  className="px-3 py-2 rounded-xl bg-white/70 hover:bg-slate-100 border border-slate-200/80 text-slate-600 font-bold text-xs flex items-center gap-1.5 transition-all"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Foto Google Bawaan</span>
                </button>
              )}
            </div>

            <p className="text-[11px] text-slate-500 text-center">
              {selectedFile
                ? `Terpilih: ${selectedFile.name} (${(selectedFile.size / 1024).toFixed(0)} KB)`
                : resetToGoogleAvatar
                ? 'Akan dikembalikan ke foto akun Google bawaan saat disimpan.'
                : 'Format JPG, PNG, atau WebP • Ukuran maksimal 2MB'}
            </p>
          </div>

          {/* Full Name Field */}
          <div className="space-y-1.5">
            <label className="text-xs font-extrabold text-slate-800 block">
              Nama Tampilan <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value);
                if (errorMsg) setErrorMsg('');
              }}
              maxLength={100}
              required
              disabled={isSaving}
              placeholder="Masukkan nama lengkap Anda"
              className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-2xl glass-input text-slate-900 font-semibold focus:outline-none focus:ring-2 focus:ring-brand-teal/30"
            />
          </div>

          {/* Phone / WhatsApp Field */}
          <div className="space-y-1.5">
            <label className="text-xs font-extrabold text-slate-800 block">
              Nomor WhatsApp / Telepon
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                if (errorMsg) setErrorMsg('');
              }}
              maxLength={20}
              disabled={isSaving}
              placeholder="Contoh: 081234567890"
              className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-2xl glass-input text-slate-900 font-semibold font-mono focus:outline-none focus:ring-2 focus:ring-brand-teal/30"
            />
          </div>

          {/* Read-only Email & Verified Role */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <div className="p-3 rounded-2xl bg-slate-100/80 border border-slate-200/80">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                Email Akun
              </span>
              <span className="font-semibold text-slate-700 truncate block mt-0.5">
                {currentUser.email}
              </span>
            </div>
            <div className="p-3 rounded-2xl bg-slate-100/80 border border-slate-200/80">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                <ShieldCheck className="w-3 h-3 text-brand-teal" />
                Peran Terkunci (RLS)
              </span>
              <span className="font-extrabold text-slate-800 block mt-0.5">
                {getRoleDisplayLabel(currentUser.role)}
              </span>
            </div>
          </div>

          {/* Inline Error */}
          {errorMsg && (
            <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Footer Buttons */}
          <div className="grid grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              disabled={isSaving}
              onClick={onClose}
              className="py-3 rounded-2xl glass-pill hover:bg-white text-slate-700 font-bold text-xs transition-all disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="py-3 rounded-2xl btn-teal font-extrabold text-xs flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Menyimpan...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Simpan Profil</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
