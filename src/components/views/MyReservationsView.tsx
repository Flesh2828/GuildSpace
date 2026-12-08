'use client';

import React, { useState, useMemo } from 'react';
import { useApp } from '@/context/AppContext';
import { Reservation } from '@/types';
import { QrCodeCanvas } from '@/components/QrCodeCanvas';
import { MlReservationInsightsStrip } from '@/components/MlWidgets';
import { ReservationActionModal } from '@/components/ReservationActionModal';
import { getRoleDisplayLabel } from '@/lib/authHelpers';
import { generateReservationProofQr } from '@/lib/qrGeofence';
import {
  Clock,
  Building,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Ban,
  Printer,
  Search,
  Users,
  FileText,
  X,
  PlusCircle,
  QrCode,
  Timer,
  ShieldAlert,
  Paperclip,
  RefreshCw,
  Copy,
  Check,
  ShieldCheck,
} from 'lucide-react';

export const MyReservationsView = () => {
  const {
    currentUser,
    rooms,
    reservations,
    logs,
    cancelReservation,
    expireGhostBooking,
    runAutoReleaseNow,
    refreshReservationsFromCloud,
    autoOpenQrReservationId,
    setAutoOpenQrReservationId,
    setActiveTab,
  } = useApp();

  const [activeFilter, setActiveFilter] = useState<
    'ALL' | 'PENDING' | 'APPROVED' | 'IN_USE' | 'REJECTED' | 'CANCELLED'
  >('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSlipReservation, setSelectedSlipReservation] = useState<Reservation | null>(null);
  const [selectedQrReservation, setSelectedQrReservation] = useState<Reservation | null>(null);
  const [cancelTargetReservation, setCancelTargetReservation] = useState<Reservation | null>(null);
  const [countdownSeconds, setCountdownSeconds] = useState<number>(14 * 60 + 58);
  const [isRefreshingCloud, setIsRefreshingCloud] = useState(false);
  const [copiedQrCode, setCopiedQrCode] = useState(false);

  const liveQrReservation = useMemo(() => {
    if (!selectedQrReservation) return null;
    return reservations.find((r) => r.id === selectedQrReservation.id) || selectedQrReservation;
  }, [selectedQrReservation, reservations]);

  // Auto-open QR Bukti Reservasi setelah Mahasiswa/Dosen mengirim pengajuan baru
  React.useEffect(() => {
    if (!autoOpenQrReservationId) return;
    const match = reservations.find((r) => r.id === autoOpenQrReservationId);
    if (match) {
      setSelectedQrReservation(match);
      setAutoOpenQrReservationId(null);
    }
  }, [autoOpenQrReservationId, reservations, setAutoOpenQrReservationId]);

  // 15-minute Anti Ghost-Booking countdown timer ONLY when status === 'APPROVED' (never on PENDING)
  React.useEffect(() => {
    if (!liveQrReservation || liveQrReservation.status !== 'APPROVED') return;
    const interval = setInterval(() => {
      setCountdownSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          expireGhostBooking(liveQrReservation.id);
          setSelectedQrReservation(null);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [liveQrReservation, expireGhostBooking]);

  const formatCountdown = (totalSec: number) => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const userReservations = useMemo(() => {
    return reservations.filter((r) => {
      const isOwner = r.userId === currentUser.id;
      if (!isOwner) return false;

      const matchesStatus =
        activeFilter === 'ALL' ||
        r.status === activeFilter ||
        (activeFilter === 'CANCELLED' && r.status === 'CANCELLED_GHOST');
      const room = rooms.find((rm) => rm.id === r.roomId);
      const matchesSearch =
        r.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
        r.purpose.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (room && room.name.toLowerCase().includes(searchQuery.toLowerCase()));

      return matchesStatus && matchesSearch;
    });
  }, [reservations, currentUser, activeFilter, searchQuery, rooms]);

  const formatDateTime = (startIso: string, endIso: string) => {
    try {
      const s = new Date(startIso);
      const e = new Date(endIso);
      const dateStr = s.toLocaleDateString('id-ID', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
      const sH = String(s.getHours()).padStart(2, '0');
      const sM = String(s.getMinutes()).padStart(2, '0');
      const eH = String(e.getHours()).padStart(2, '0');
      const eM = String(e.getMinutes()).padStart(2, '0');
      return `${dateStr}, ${sH}:${sM} - ${eH}:${eM} WIB`;
    } catch {
      return '';
    }
  };

  const getRejectionReason = (reservationId: string) => {
    const log = logs.find((l) => l.reservationId === reservationId && l.newStatus === 'REJECTED');
    return log?.reason || 'Tidak ada catatan alasan penolakan dari admin.';
  };

  const handleCancel = (r: Reservation) => {
    setCancelTargetReservation(r);
  };

  const handleConfirmCancel = (reason: string) => {
    if (!cancelTargetReservation) return;
    cancelReservation(cancelTargetReservation.id, reason);
    setCancelTargetReservation(null);
  };

  const buildQrPayload = (res: Reservation) => {
    return generateReservationProofQr(res).qrPayload;
  };

  const selectedQrRoom = useMemo(
    () => (liveQrReservation ? rooms.find((r) => r.id === liveQrReservation.roomId) : undefined),
    [rooms, liveQrReservation]
  );

  const activeProofQr = useMemo(() => {
    if (!liveQrReservation) return null;
    return generateReservationProofQr(liveQrReservation);
  }, [liveQrReservation]);

  const handleCopyQrPayload = async () => {
    if (!activeProofQr) return;
    try {
      await navigator.clipboard.writeText(activeProofQr.qrPayload);
      setCopiedQrCode(true);
      setTimeout(() => setCopiedQrCode(false), 2000);
    } catch {
      // Abaikan jika clipboard diblokir browser
    }
  };

  const handleRefreshCloudStatus = async () => {
    setIsRefreshingCloud(true);
    try {
      await refreshReservationsFromCloud();
    } finally {
      setIsRefreshingCloud(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
            Reservasi &amp; Riwayat Pengajuan Saya
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            Pantau status verifikasi, tampilkan Smart QR Pass digital, cetak slip izin, atau batalkan pengajuan.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            onClick={() => runAutoReleaseNow()}
            className="px-3.5 py-2.5 rounded-2xl glass-pill hover:bg-white text-slate-700 font-bold text-xs flex items-center gap-1.5"
            title="Periksa jadwal yang melewati batas check-in 15 menit"
          >
            <RefreshCw className="w-3.5 h-3.5 text-brand-teal" />
            <span>Cek Auto-Release</span>
          </button>

          <button
            onClick={() => setActiveTab('new_booking')}
            className="px-4 py-2.5 rounded-2xl btn-teal font-bold text-xs flex items-center gap-2"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Buat Pengajuan Baru</span>
          </button>
        </div>
      </div>

      {/* Filter Tabs & Search */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="flex items-center gap-1 p-1.5 rounded-2xl glass-card text-xs font-bold overflow-x-auto">
          {(['ALL', 'PENDING', 'APPROVED', 'IN_USE', 'REJECTED', 'CANCELLED'] as const).map((st) => (
            <button
              key={st}
              onClick={() => setActiveFilter(st)}
              className={`px-3 py-1.5 rounded-xl whitespace-nowrap transition-all ${
                activeFilter === st
                  ? 'btn-teal text-white'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              {st === 'ALL'
                ? 'Semua'
                : st === 'PENDING'
                ? 'Pending'
                : st === 'APPROVED'
                ? 'Disetujui'
                : st === 'IN_USE'
                ? 'Aktif'
                : st === 'REJECTED'
                ? 'Ditolak'
                : 'Dibatalkan'}
            </button>
          ))}
        </div>

        <div className="flex-1 px-3.5 py-2 rounded-2xl glass-input flex items-center gap-2">
          <Search className="w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Cari nomor ID, nama kegiatan, ruangan..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full text-xs bg-transparent focus:outline-none text-slate-900"
          />
        </div>
      </div>

      {/* Cards List */}
      {userReservations.length === 0 ? (
        <div className="p-12 text-center glass-card rounded-[24px] space-y-3">
          <FileText className="w-10 h-10 text-slate-400 mx-auto" />
          <h3 className="text-base font-extrabold text-slate-900">Belum ada data reservasi</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Anda belum memiliki riwayat reservasi pada kategori filter ini. Silakan buat pengajuan baru.
          </p>
          <button
            onClick={() => setActiveTab('new_booking')}
            className="px-4 py-2 rounded-xl btn-teal text-xs font-bold"
          >
            Ajukan Peminjaman Ruangan &rarr;
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {userReservations.map((res) => {
            const room = rooms.find((r) => r.id === res.roomId);

            return (
              <div
                key={res.id}
                className="p-5 rounded-[24px] glass-card hover:shadow-lg transition-all space-y-4"
              >
                {/* Header Row */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200/70 pb-3">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="font-mono text-xs font-extrabold px-2.5 py-1 rounded-lg bg-brand-mint text-brand-tealDark border border-teal-200/80">
                      {res.id}
                    </span>
                    <span className="text-xs text-slate-500">
                      Diajukan {new Date(res.createdAt).toLocaleDateString('id-ID')}
                    </span>
                  </div>

                  {/* Status Badge */}
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 border self-start sm:self-auto ${
                      res.status === 'IN_USE'
                        ? 'bg-emerald-600 text-white border-emerald-500 shadow-sm'
                        : res.status === 'APPROVED'
                        ? 'bg-emerald-500/15 text-emerald-800 border-emerald-300'
                        : res.status === 'PENDING'
                        ? 'bg-amber-500/15 text-amber-900 border-amber-300'
                        : res.status === 'CANCELLED_GHOST'
                        ? 'bg-rose-500/15 text-rose-800 border-rose-300'
                        : res.status === 'REJECTED'
                        ? 'bg-rose-500/15 text-rose-800 border-rose-300'
                        : 'bg-slate-500/10 text-slate-700 border-slate-300'
                    }`}
                  >
                    {res.status === 'IN_USE' && (
                      <span className="w-2 h-2 rounded-full bg-white animate-ping" />
                    )}
                    {res.status === 'APPROVED' && <CheckCircle2 className="w-3.5 h-3.5" />}
                    {res.status === 'PENDING' && <Clock className="w-3.5 h-3.5" />}
                    {res.status === 'CANCELLED_GHOST' && <ShieldAlert className="w-3.5 h-3.5" />}
                    {res.status === 'REJECTED' && <XCircle className="w-3.5 h-3.5" />}
                    {res.status === 'CANCELLED' && <Ban className="w-3.5 h-3.5" />}
                    <span>
                      {res.status === 'IN_USE'
                        ? 'Aktif Digunakan'
                        : res.status === 'APPROVED'
                        ? 'Disetujui'
                        : res.status === 'PENDING'
                        ? 'Menunggu Persetujuan'
                        : res.status === 'CANCELLED_GHOST'
                        ? 'Dibatalkan (Ghost-Booking)'
                        : res.status === 'REJECTED'
                        ? 'Ditolak'
                        : 'Dibatalkan'}
                    </span>
                  </span>
                </div>

                {/* Content */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="md:col-span-2 space-y-2.5">
                    <h3 className="text-base font-extrabold text-slate-900">{res.purpose}</h3>
                    <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
                      <span className="flex items-center gap-1 font-bold text-slate-800">
                        <Building className="w-3.5 h-3.5 text-brand-teal" />
                        {room?.name} ({room?.building})
                      </span>
                      <span className="flex items-center gap-1 font-mono tabular-nums">
                        <Clock className="w-3.5 h-3.5 text-brand-teal" />
                        {formatDateTime(res.startTime, res.endTime)}
                      </span>
                      <span className="flex items-center gap-1 font-mono tabular-nums">
                        <Users className="w-3.5 h-3.5 text-brand-teal" />
                        {res.participantCount} Orang
                      </span>
                    </div>

                    {/* ML Analytics Compact Pills */}
                    <MlReservationInsightsStrip reservation={res} room={room} compact />

                    {/* Attachment Badge */}
                    {res.attachmentFileName && (
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl glass-pill text-[11px] font-bold text-brand-tealDark">
                        <Paperclip className="w-3.5 h-3.5" />
                        {res.attachmentUrl &&
                        /^(https?:|data:|blob:)/.test(res.attachmentUrl) ? (
                          <a
                            href={res.attachmentUrl}
                            download={res.attachmentFileName}
                            target="_blank"
                            rel="noreferrer"
                            className="hover:underline"
                          >
                            Lampiran: {res.attachmentFileName}
                          </a>
                        ) : (
                          <span>Lampiran: {res.attachmentFileName}</span>
                        )}
                      </div>
                    )}

                    {res.additionalFacilities && (
                      <p className="text-xs text-slate-600">
                        <span className="font-bold text-slate-800">Fasilitas Ekstra:</span>{' '}
                        {res.additionalFacilities}
                      </p>
                    )}

                    {res.status === 'PENDING' && (
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-amber-500/15 text-amber-900 text-xs font-bold border border-amber-300/80">
                        <QrCode className="w-3.5 h-3.5 text-amber-700" />
                        Tunjukkan QR ke Admin untuk verifikasi &amp; persetujuan otomatis.
                      </div>
                    )}

                    {res.status === 'IN_USE' && (
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-emerald-500/15 text-emerald-900 text-xs font-bold border border-emerald-300/80">
                        <span className="w-2 h-2 rounded-full bg-emerald-500" />
                        Terverifikasi oleh Admin — Ruangan Aktif Digunakan
                        {res.checkInDistanceMeters != null
                          ? ` (${res.checkInDistanceMeters}m)`
                          : ''}
                        .
                      </div>
                    )}

                    {res.status === 'CANCELLED_GHOST' && (
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-rose-500/10 text-rose-800 text-xs font-bold border border-rose-200">
                        <ShieldAlert className="w-3.5 h-3.5" />
                        Dibatalkan otomatis: tidak ada scan QR presensi dalam batas 15 menit.
                      </div>
                    )}
                  </div>

                  {/* Actions Column */}
                  <div className="flex flex-wrap md:flex-col justify-end md:justify-center items-end gap-2">
                    {res.status === 'PENDING' && (
                      <button
                        onClick={() => {
                          setCopiedQrCode(false);
                          setSelectedQrReservation(res);
                        }}
                        className="px-4 py-2 rounded-xl btn-teal text-xs font-bold flex items-center gap-1.5"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        <span>QR Bukti Reservasi</span>
                      </button>
                    )}

                    {res.status === 'APPROVED' && (
                      <>
                        <button
                          onClick={() => {
                            setCopiedQrCode(false);
                            setCountdownSeconds(14 * 60 + 58);
                            setSelectedQrReservation(res);
                          }}
                          className="px-4 py-2 rounded-xl btn-teal text-xs font-bold flex items-center gap-1.5"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                          <span>QR Check-In (Admin)</span>
                        </button>

                        <button
                          onClick={() => setSelectedSlipReservation(res)}
                          className="px-3.5 py-2 rounded-xl glass-pill hover:bg-white text-slate-800 text-xs font-bold transition-colors flex items-center gap-1.5"
                        >
                          <Printer className="w-3.5 h-3.5 text-brand-teal" />
                          <span>Cetak Slip Izin</span>
                        </button>
                      </>
                    )}

                    {res.status === 'IN_USE' && (
                      <button
                        onClick={() => setSelectedSlipReservation(res)}
                        className="px-3.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-900 text-xs font-bold transition-colors flex items-center gap-1.5 border border-emerald-300"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Slip Izin Aktif</span>
                      </button>
                    )}

                    {(res.status === 'PENDING' || res.status === 'APPROVED') && (
                      <button
                        onClick={() => handleCancel(res)}
                        className="px-3.5 py-2 rounded-xl bg-white/80 hover:bg-rose-50 text-slate-600 hover:text-rose-700 border border-slate-200/80 hover:border-rose-200 text-xs font-bold transition-colors"
                      >
                        Batalkan Reservasi
                      </button>
                    )}
                  </div>
                </div>

                {/* Rejection Reason Alert */}
                {res.status === 'REJECTED' && (
                  <div className="p-3.5 rounded-2xl bg-rose-50/90 border border-rose-200 border-l-4 border-l-rose-600 text-xs text-rose-900 space-y-1">
                    <div className="font-extrabold flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                      Alasan Penolakan dari Administrator:
                    </div>
                    <p className="leading-relaxed pl-5">&ldquo;{getRejectionReason(res.id)}&rdquo;</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Printable Booking Slip Modal with Real QR Code */}
      {selectedSlipReservation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-md">
          <div className="bg-white text-slate-900 rounded-[28px] max-w-lg w-full p-6 sm:p-8 space-y-5 shadow-2xl relative border border-white max-h-[92vh] overflow-y-auto">
            <button
              onClick={() => setSelectedSlipReservation(null)}
              className="absolute top-4 right-4 p-2 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-800 no-print"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="text-center border-b border-slate-200 pb-4 space-y-1">
              <span className="text-[10px] uppercase font-extrabold tracking-widest text-brand-teal">
                Surat Izin Pemakaian Ruangan Resmi
              </span>
              <h2 className="text-xl font-extrabold tracking-tight">GUILDSPACE CAMPUS SMART HUB</h2>
              <p className="text-xs text-slate-500">
                Bagian Sarana &amp; Prasarana Kampus • Validasi Digital Terpusat
              </p>
            </div>

            <div className="flex justify-center">
              <QrCodeCanvas value={buildQrPayload(selectedSlipReservation)} size={148} />
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="flex justify-between py-1 border-b border-dashed border-slate-200">
                <span className="text-slate-500">Nomor Registrasi</span>
                <span className="font-mono font-extrabold text-brand-tealDark">
                  {selectedSlipReservation.id}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-dashed border-slate-200">
                <span className="text-slate-500">Nama Pemesan</span>
                <span className="font-bold">{selectedSlipReservation.userName}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-dashed border-slate-200">
                <span className="text-slate-500">Unit / Lembaga</span>
                <span className="font-bold">{selectedSlipReservation.organization}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-dashed border-slate-200">
                <span className="text-slate-500">Ruangan Disetujui</span>
                <span className="font-bold">
                  {rooms.find((r) => r.id === selectedSlipReservation.roomId)?.name}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-dashed border-slate-200">
                <span className="text-slate-500">Waktu Pelaksanaan</span>
                <span className="font-mono font-bold">
                  {formatDateTime(
                    selectedSlipReservation.startTime,
                    selectedSlipReservation.endTime
                  )}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-dashed border-slate-200">
                <span className="text-slate-500">Agenda</span>
                <span className="font-bold text-right max-w-[60%]">
                  {selectedSlipReservation.purpose}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-dashed border-slate-200">
                <span className="text-slate-500">Estimasi Hadir</span>
                <span className="font-mono font-bold">
                  {selectedSlipReservation.participantCount} Orang
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-center space-y-1">
              <span className="text-xs font-extrabold text-emerald-800 inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                APPROVED — DIVERIFIKASI RESMI
              </span>
              <p className="text-[10px] text-emerald-700">
                Tunjukkan QR Code atau bukti cetak ini kepada petugas sarpras saat serah terima kunci.
              </p>
            </div>

            <button
              onClick={() => window.print()}
              className="w-full py-3 rounded-2xl btn-teal font-bold text-xs flex items-center justify-center gap-2 no-print"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak / Simpan PDF</span>
            </button>
          </div>
        </div>
      )}

      {/* SMART QR PROOF & ADMIN VERIFICATION MODAL */}
      {liveQrReservation && activeProofQr && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-md">
          <div className="glass-dock rounded-[28px] max-w-md w-full p-6 space-y-4 relative text-center max-h-[92vh] overflow-y-auto">
            <button
              onClick={() => setSelectedQrReservation(null)}
              className="absolute top-4 right-4 p-2 rounded-full glass-pill text-slate-500 hover:text-slate-900"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="space-y-1.5">
              <div className="flex items-center justify-center gap-1.5 flex-wrap">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-mint text-brand-tealDark text-[10px] font-extrabold uppercase tracking-wider">
                  <QrCode className="w-3.5 h-3.5" />
                  QR Bukti Reservasi Resmi
                </span>
                <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-[10px] font-extrabold uppercase tracking-wider">
                  {getRoleDisplayLabel(currentUser.role)}
                </span>
              </div>
              <h3 className="text-base font-extrabold text-slate-900 pt-1">
                {liveQrReservation.purpose}
              </h3>
              <p className="text-xs text-slate-600 font-mono">
                {liveQrReservation.id} • {selectedQrRoom?.name || liveQrReservation.roomId}
              </p>
              <p className="text-[11px] font-mono text-slate-500">
                {formatDateTime(liveQrReservation.startTime, liveQrReservation.endTime)}
              </p>
            </div>

            {/* Real Scannable Proof QR Code */}
            <div className="flex flex-col items-center gap-3 p-4 rounded-3xl bg-white/95 border border-white shadow-inner">
              <QrCodeCanvas value={activeProofQr.qrPayload} size={216} />

              {/* Copyable QR Proof Code */}
              <div className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/80 text-[11px] font-mono text-slate-700">
                <span className="truncate select-all">{activeProofQr.qrPayload}</span>
                <button
                  type="button"
                  onClick={handleCopyQrPayload}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-[10px] font-bold text-slate-700 flex-shrink-0"
                >
                  {copiedQrCode ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-600" />
                      <span>Disalin</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Salin</span>
                    </>
                  )}
                </button>
              </div>

              {liveQrReservation.status === 'APPROVED' && (
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/15 text-amber-900 border border-amber-300 text-xs font-mono font-extrabold tabular-nums">
                  <Timer className="w-3.5 h-3.5 text-amber-600" />
                  Auto-Release 15m: {formatCountdown(countdownSeconds)}
                </div>
              )}
            </div>

            {/* Live Admin Verification Status Banner */}
            {liveQrReservation.status === 'PENDING' && (
              <div className="p-4 rounded-2xl bg-amber-50/90 border border-amber-200 text-left space-y-2.5 text-xs">
                <div className="flex items-center gap-2 font-extrabold text-amber-900">
                  <Clock className="w-4 h-4 text-amber-600 flex-shrink-0" />
                  <span>Menunggu Scan Verifikasi Admin</span>
                </div>
                <p className="text-[11px] text-amber-800 leading-relaxed">
                  Tunjukkan QR ini kepada <strong>Admin Sarpras</strong>. Begitu Admin memindai
                  lewat menu <em>Scan QR Pemesan</em>, reservasi Anda otomatis disetujui tanpa
                  proses manual.
                </p>
                <button
                  type="button"
                  disabled={isRefreshingCloud}
                  onClick={handleRefreshCloudStatus}
                  className="w-full py-2 px-3 rounded-xl bg-white hover:bg-amber-100/60 border border-amber-300 text-amber-900 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${isRefreshingCloud ? 'animate-spin' : ''}`}
                  />
                  <span>{isRefreshingCloud ? 'Memeriksa status...' : 'Cek Status Terbaru'}</span>
                </button>
              </div>
            )}

            {liveQrReservation.status === 'APPROVED' && (
              <div className="p-4 rounded-2xl bg-emerald-50/90 border border-emerald-200 text-left space-y-2.5 text-xs">
                <div className="flex items-center gap-2 font-extrabold text-emerald-900">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                  <span>TERVERIFIKASI &amp; DISETUJUI OLEH ADMIN</span>
                </div>
                <p className="text-[11px] text-emerald-800 leading-relaxed">
                  Reservasi resmi disetujui. Tunjukkan kembali QR ini ke Admin saat tiba di lokasi
                  ruangan untuk verifikasi Check-In (Aktif Digunakan).
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSlipReservation(liveQrReservation);
                    setSelectedQrReservation(null);
                  }}
                  className="w-full py-2.5 px-3 rounded-xl btn-teal font-bold text-xs flex items-center justify-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Cetak Slip Izin</span>
                </button>
              </div>
            )}

            {liveQrReservation.status === 'IN_USE' && (
              <div className="p-4 rounded-2xl bg-emerald-600/15 border border-emerald-300 text-left space-y-2.5 text-xs">
                <div className="flex items-center gap-2 font-extrabold text-emerald-950">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                  <span>CHECK-IN TERVERIFIKASI ADMIN — RUANGAN AKTIF DIGUNAKAN</span>
                </div>
                <p className="text-[11px] text-emerald-900 leading-relaxed">
                  Kehadiran Anda telah diverifikasi oleh Admin Sarpras. Ruangan saat ini aktif
                  digunakan.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSlipReservation(liveQrReservation);
                    setSelectedQrReservation(null);
                  }}
                  className="w-full py-2.5 px-3 rounded-xl btn-teal font-bold text-xs flex items-center justify-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Slip Izin Aktif</span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setSelectedQrReservation(null)}
              className="w-full py-2.5 px-3 rounded-2xl glass-pill hover:bg-white text-slate-700 font-bold text-xs transition-colors"
            >
              Tutup QR
            </button>
          </div>
        </div>
      )}

      {/* Cancel Reservation Modal with Card Catalog */}
      <ReservationActionModal
        isOpen={Boolean(cancelTargetReservation)}
        mode="CANCEL"
        reservation={cancelTargetReservation}
        roomName={
          cancelTargetReservation
            ? rooms.find((r) => r.id === cancelTargetReservation.roomId)?.name
            : undefined
        }
        onClose={() => setCancelTargetReservation(null)}
        onConfirm={handleConfirmCancel}
      />
    </div>
  );
};
