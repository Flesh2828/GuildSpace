'use client';

import React, { useEffect, useState } from 'react';
import { Reservation } from '@/types';
import {
  AlertTriangle,
  Ban,
  Building2,
  CalendarClock,
  CalendarX2,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileWarning,
  KeyRound,
  PenLine,
  ShieldCheck,
  Sparkles,
  Users,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';

export type ReservationActionMode = 'CANCEL' | 'APPROVE' | 'REJECT';

interface ReasonCatalogItem {
  id: string;
  title: string;
  subtitle: string;
  text: string;
  icon: React.ReactNode;
  isCustom?: boolean;
}

interface ReservationActionModalProps {
  isOpen: boolean;
  mode: ReservationActionMode;
  reservation: Reservation | null;
  roomName?: string;
  defaultNote?: string;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}

const CANCEL_CATALOG: ReasonCatalogItem[] = [
  {
    id: 'reschedule',
    title: 'Perubahan Jadwal Acara',
    subtitle: 'Kegiatan dipindahkan ke hari atau jam lain.',
    text: 'Kegiatan dijadwalkan ulang ke waktu lain.',
    icon: <CalendarClock className="w-4 h-4" />,
  },
  {
    id: 'event_cancelled',
    title: 'Kegiatan Dibatalkan',
    subtitle: 'Agenda organisasi atau perkuliahan batal dilaksanakan.',
    text: 'Kegiatan batal dilaksanakan oleh panitia/penyelenggara.',
    icon: <CalendarX2 className="w-4 h-4" />,
  },
  {
    id: 'change_room',
    title: 'Pindah ke Ruangan Lain',
    subtitle: 'Memilih ruang lain yang lebih sesuai kapasitas/fasilitas.',
    text: 'Berpindah ke ruangan lain yang lebih sesuai kebutuhan acara.',
    icon: <Building2 className="w-4 h-4" />,
  },
  {
    id: 'wrong_slot',
    title: 'Salah Pilih Tanggal / Jam',
    subtitle: 'Ada kekeliruan saat mengisi slot waktu pengajuan.',
    text: 'Terdapat kekeliruan pemilihan tanggal atau jam reservasi.',
    icon: <Clock className="w-4 h-4" />,
  },
  {
    id: 'speaker_unavailable',
    title: 'Kendala Pemateri / Peserta',
    subtitle: 'Pemateri atau peserta utama berhalangan hadir.',
    text: 'Pemateri atau peserta utama berhalangan hadir.',
    icon: <Users className="w-4 h-4" />,
  },
  {
    id: 'custom_cancel',
    title: 'Alasan Lainnya',
    subtitle: 'Tulis alasan pembatalan secara manual di bawah.',
    text: '',
    icon: <PenLine className="w-4 h-4" />,
    isCustom: true,
  },
];

const APPROVE_CATALOG: ReasonCatalogItem[] = [
  {
    id: 'approve_standard',
    title: 'Disetujui Tanpa Syarat',
    subtitle: 'Pengajuan lengkap & siap digunakan sesuai jadwal.',
    text: 'Disetujui. Pengajuan memenuhi persyaratan, silakan check-in tepat waktu.',
    icon: <CheckCircle2 className="w-4 h-4" />,
  },
  {
    id: 'approve_key',
    title: 'Ambil Kunci di Loket Sarpras',
    subtitle: 'Akses ruangan & remote AC diambil sebelum acara.',
    text: 'Disetujui. Kunci ruangan dan remote AC dapat diambil di loket Sarpras/Pos Keamanan 15 menit sebelum acara.',
    icon: <KeyRound className="w-4 h-4" />,
  },
  {
    id: 'approve_clean',
    title: 'Jaga Kebersihan & Matikan AC',
    subtitle: 'Pastikan ruangan rapi dan listrik dimatikan selesai acara.',
    text: 'Disetujui. Mohon menjaga kebersihan ruangan serta mematikan lampu, proyektor, dan AC setelah kegiatan selesai.',
    icon: <Sparkles className="w-4 h-4" />,
  },
  {
    id: 'approve_sop',
    title: 'Gunakan Peralatan Sesuai SOP',
    subtitle: 'Audio/proyektor didampingi koordinator atau teknisi.',
    text: 'Disetujui. Penggunaan perangkat audio, proyektor, atau alat lab wajib mengikuti SOP dan koordinasi petugas ruang.',
    icon: <ClipboardCheck className="w-4 h-4" />,
  },
  {
    id: 'approve_qr',
    title: 'Wajib Check-in QR ≤ 15 Menit',
    subtitle: 'Scan Dynamic QR di lokasi agar tidak kena auto-release.',
    text: 'Disetujui. Harap melakukan scan Dynamic QR Check-in maksimal 15 menit setelah jam mulai untuk menghindari auto-release.',
    icon: <ShieldCheck className="w-4 h-4" />,
  },
  {
    id: 'custom_approve',
    title: 'Catatan Khusus Lainnya',
    subtitle: 'Tulis instruksi persetujuan secara manual di bawah.',
    text: '',
    icon: <PenLine className="w-4 h-4" />,
    isCustom: true,
  },
];

const REJECT_CATALOG: ReasonCatalogItem[] = [
  {
    id: 'conflict_official',
    title: 'Bentrok Agenda Resmi Kampus',
    subtitle: 'Ruangan dipakai jadwal kuliah, ujian, atau acara rektorat.',
    text: 'Ruangan telah dijadwalkan untuk agenda resmi kampus/perkuliahan pada jam tersebut.',
    icon: <CalendarClock className="w-4 h-4" />,
  },
  {
    id: 'maintenance',
    title: 'Pemeliharaan & Kalibrasi Ruang',
    subtitle: 'Sedang perbaikan fasilitas, AC, listrik, atau alat lab.',
    text: 'Ruangan sedang dalam jadwal pemeliharaan fasilitas atau kalibrasi peralatan.',
    icon: <Wrench className="w-4 h-4" />,
  },
  {
    id: 'capacity_mismatch',
    title: 'Kapasitas Tidak Sesuai',
    subtitle: 'Jumlah peserta melebihi batas aman atau kurang proporsional.',
    text: 'Estimasi jumlah peserta tidak sesuai dengan kapasitas ruangan yang diajukan. Silakan pilih ruangan alternatif.',
    icon: <Users className="w-4 h-4" />,
  },
  {
    id: 'incomplete_docs',
    title: 'Dokumen / Surat Belum Lengkap',
    subtitle: 'Surat izin kegiatan atau proposal belum dilampirkan.',
    text: 'Lampiran surat izin kegiatan atau proposal pendukung belum lengkap/belum disahkan.',
    icon: <FileWarning className="w-4 h-4" />,
  },
  {
    id: 'outside_hours',
    title: 'Di Luar Jam Operasional',
    subtitle: 'Melewati jam layanan gedung atau hari libur kampus.',
    text: 'Waktu pengajuan berada di luar jam operasional gedung atau layanan Sarpras.',
    icon: <Clock className="w-4 h-4" />,
  },
  {
    id: 'custom_reject',
    title: 'Alasan Khusus Lainnya',
    subtitle: 'Tulis alasan penolakan spesifik secara manual.',
    text: '',
    icon: <PenLine className="w-4 h-4" />,
    isCustom: true,
  },
];

export const ReservationActionModal: React.FC<ReservationActionModalProps> = ({
  isOpen,
  mode,
  reservation,
  roomName,
  defaultNote = '',
  onClose,
  onConfirm,
}) => {
  const [selectedCardId, setSelectedCardId] = useState<string>('');
  const [reasonText, setReasonText] = useState<string>('');
  const [validationError, setValidationError] = useState<string>('');

  const catalog =
    mode === 'CANCEL'
      ? CANCEL_CATALOG
      : mode === 'APPROVE'
      ? APPROVE_CATALOG
      : REJECT_CATALOG;

  useEffect(() => {
    if (!isOpen) return;
    if (mode === 'APPROVE') {
      setSelectedCardId(APPROVE_CATALOG[0].id);
      setReasonText(defaultNote || APPROVE_CATALOG[0].text);
    } else {
      setSelectedCardId('');
      setReasonText('');
    }
    setValidationError('');
  }, [isOpen, mode, reservation?.id, defaultNote]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !reservation) return null;

  const isApprove = mode === 'APPROVE';
  const isReject = mode === 'REJECT';
  const isCancel = mode === 'CANCEL';

  const handleSelectCard = (item: ReasonCatalogItem) => {
    setSelectedCardId(item.id);
    setValidationError('');
    if (item.isCustom) {
      setReasonText('');
    } else {
      setReasonText(item.text);
    }
  };

  const handleSubmit = () => {
    const trimmed = reasonText.trim();
    if ((isReject || isCancel) && !trimmed) {
      setValidationError(
        isReject
          ? 'Pilih salah satu kartu alasan atau tulis alasan penolakan terlebih dahulu.'
          : 'Pilih salah satu kartu alasan atau tulis alasan pembatalan terlebih dahulu.'
      );
      return;
    }

    const finalReason =
      trimmed ||
      defaultNote ||
      (isApprove
        ? 'Disetujui oleh pengelola.'
        : isCancel
        ? 'Dibatalkan oleh pemesan.'
        : 'Pengajuan ditolak.');

    onConfirm(finalReason);
  };

  const formatSchedule = (startIso: string, endIso: string) => {
    try {
      const s = new Date(startIso);
      const e = new Date(endIso);
      const d = s.toLocaleDateString('id-ID', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
      });
      const sh = `${String(s.getHours()).padStart(2, '0')}:${String(s.getMinutes()).padStart(2, '0')}`;
      const eh = `${String(e.getHours()).padStart(2, '0')}:${String(e.getMinutes()).padStart(2, '0')}`;
      return `${d}, ${sh} - ${eh} WIB`;
    } catch {
      return '';
    }
  };

  const theme = isApprove
    ? {
        badgeBg: 'bg-emerald-500/15 text-emerald-800 border-emerald-300',
        headerIconBg: 'bg-emerald-500/15 text-emerald-700 border-emerald-200',
        activeCard:
          'bg-emerald-50/95 border-emerald-500 ring-2 ring-emerald-500/20 shadow-sm',
        activeIcon: 'bg-emerald-600 text-white',
        activeCheck: 'bg-emerald-600 text-white',
        confirmBtn: 'btn-teal text-white',
        title: 'Setujui Pengajuan Reservasi',
        subtitle: 'Pilih kartu catatan persetujuan di bawah atau tulis catatan khusus untuk pemohon.',
        catalogLabel: 'Katalog Kartu Catatan Persetujuan',
        textareaLabel: 'Catatan Persetujuan untuk Pemohon (Opsional)',
        placeholder: 'Contoh: Kunci ruangan dapat diambil di loket Sarpras 15 menit sebelum acara.',
        confirmLabel: 'Konfirmasi Setujui',
        headerIcon: <CheckCircle2 className="w-5 h-5" />,
      }
    : isReject
    ? {
        badgeBg: 'bg-rose-500/15 text-rose-800 border-rose-300',
        headerIconBg: 'bg-rose-500/15 text-rose-700 border-rose-200',
        activeCard:
          'bg-rose-50/95 border-rose-500 ring-2 ring-rose-500/20 shadow-sm',
        activeIcon: 'bg-rose-600 text-white',
        activeCheck: 'bg-rose-600 text-white',
        confirmBtn: 'bg-rose-600 hover:bg-rose-700 text-white shadow-md',
        title: 'Tolak Pengajuan Reservasi',
        subtitle: 'Pilih kartu alasan penolakan resmi atau sesuaikan detail catatan untuk pemohon.',
        catalogLabel: 'Katalog Kartu Alasan Penolakan',
        textareaLabel: 'Alasan Penolakan Resmi (Wajib) *',
        placeholder: 'Contoh: Ruangan dijadwalkan untuk kalibrasi peralatan laboratorium pada jam tersebut.',
        confirmLabel: 'Konfirmasi Tolak',
        headerIcon: <XCircle className="w-5 h-5" />,
      }
    : {
        badgeBg: 'bg-amber-500/15 text-amber-900 border-amber-300',
        headerIconBg: 'bg-amber-500/15 text-amber-700 border-amber-200',
        activeCard:
          'bg-amber-50/95 border-amber-500 ring-2 ring-amber-500/20 shadow-sm',
        activeIcon: 'bg-amber-600 text-white',
        activeCheck: 'bg-amber-600 text-white',
        confirmBtn: 'bg-rose-600 hover:bg-rose-700 text-white shadow-md',
        title: 'Batalkan Reservasi Ruangan',
        subtitle: 'Pilih kartu alasan pembatalan agar slot ruangan segera terbuka bagi pengguna lain.',
        catalogLabel: 'Katalog Kartu Alasan Pembatalan',
        textareaLabel: 'Detail Alasan Pembatalan (Wajib) *',
        placeholder: 'Tulis alasan pembatalan reservasi Anda di sini...',
        confirmLabel: 'Ya, Batalkan Reservasi',
        headerIcon: <Ban className="w-5 h-5" />,
      };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="glass-dock rounded-[28px] max-w-2xl w-full p-5 sm:p-6 space-y-5 relative max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-full glass-pill text-slate-600 hover:text-slate-900 transition-colors"
          aria-label="Tutup modal"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Modal Header */}
        <div className="flex items-start gap-3 pr-8">
          <div
            className={`w-11 h-11 rounded-2xl border flex items-center justify-center flex-shrink-0 ${theme.headerIconBg}`}
          >
            {theme.headerIcon}
          </div>
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight">
              {theme.title}
            </h3>
            <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
              {theme.subtitle}
            </p>
          </div>
        </div>

        {/* Reservation Context Summary Strip */}
        <div className="p-3.5 rounded-2xl bg-white/75 border border-white/90 shadow-sm space-y-1.5">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-mono text-[11px] font-extrabold px-2 py-0.5 rounded-md bg-brand-mint text-brand-tealDark">
              {reservation.id}
            </span>
            <span
              className={`px-2 py-0.5 text-[10px] font-extrabold rounded-full border ${theme.badgeBg}`}
            >
              {isApprove ? 'AKAN DISETUJUI' : isReject ? 'AKAN DITOLAK' : 'AKAN DIBATALKAN'}
            </span>
            <span className="text-[11px] text-slate-500 font-medium truncate">
              {reservation.userName} • {reservation.organization}
            </span>
          </div>
          <div className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
            {reservation.purpose}
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
            <span className="font-bold text-slate-800">{roomName || reservation.roomId}</span>
            <span className="font-mono">{formatSchedule(reservation.startTime, reservation.endTime)}</span>
            <span className="font-mono font-semibold">{reservation.participantCount} Orang</span>
          </div>
        </div>

        {/* Card Catalog Grid */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-extrabold text-slate-800">
              {theme.catalogLabel}
            </label>
            <span className="text-[11px] text-slate-500 font-medium">
              Klik kartu untuk mengisi otomatis
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {catalog.map((item) => {
              const isSelected = selectedCardId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectCard(item)}
                  className={`text-left p-3.5 rounded-2xl border transition-all duration-150 flex items-start gap-3 group ${
                    isSelected
                      ? theme.activeCard
                      : 'bg-white/65 hover:bg-white/95 border-slate-200/80 hover:border-slate-300'
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 transition-colors ${
                      isSelected
                        ? theme.activeIcon
                        : 'bg-slate-100 text-slate-600 group-hover:bg-slate-200/80'
                    }`}
                  >
                    {item.icon}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-slate-900 leading-snug">
                        {item.title}
                      </span>
                      {isSelected && (
                        <span
                          className={`w-4 h-4 rounded-full flex items-center justify-center flex-shrink-0 ${theme.activeCheck}`}
                        >
                          <Check className="w-2.5 h-2.5" />
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                      {item.subtitle}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Editable Textarea */}
        <div className="space-y-1.5">
          <label className="text-xs font-extrabold text-slate-800 block">
            {theme.textareaLabel}
          </label>
          <textarea
            rows={3}
            value={reasonText}
            onChange={(e) => {
              setReasonText(e.target.value);
              if (validationError) setValidationError('');
            }}
            placeholder={theme.placeholder}
            className="w-full p-3 text-xs rounded-2xl glass-input text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-teal/30"
          />
          {validationError && (
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-rose-600">
              <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
              <span>{validationError}</span>
            </div>
          )}
        </div>

        {/* Footer Action Buttons */}
        <div className="grid grid-cols-2 gap-3 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="py-3 rounded-2xl glass-pill hover:bg-white text-slate-700 font-bold text-xs transition-all"
          >
            {isCancel ? 'Kembali' : 'Batal'}
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            className={`py-3 rounded-2xl font-extrabold text-xs transition-all ${theme.confirmBtn}`}
          >
            {theme.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
