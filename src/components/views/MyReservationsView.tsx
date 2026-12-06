'use client';

import React, { useState, useMemo } from 'react';
import { useApp } from '@/context/AppContext';
import { Reservation } from '@/types';
import { QrCodeCanvas } from '@/components/QrCodeCanvas';
import { MlReservationInsightsStrip } from '@/components/MlWidgets';
import { ReservationActionModal } from '@/components/ReservationActionModal';
import {
  generateDynamicQrToken,
  validateGeofence,
  DEFAULT_CAMPUS_LAT,
  DEFAULT_CAMPUS_LNG,
  QR_ROTATION_SECONDS,
} from '@/lib/qrGeofence';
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
  ScanLine,
  MapPin,
  RefreshCw,
} from 'lucide-react';

export const MyReservationsView = () => {
  const {
    currentUser,
    rooms,
    reservations,
    logs,
    cancelReservation,
    checkInReservation,
    expireGhostBooking,
    runAutoReleaseNow,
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
  const [qrNowMs, setQrNowMs] = useState<number>(() => Date.now());
  const [geoMode, setGeoMode] = useState<'INSIDE' | 'OUTSIDE' | 'REAL_GPS'>('INSIDE');
  const [realCoords, setRealCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [geoStatusMsg, setGeoStatusMsg] = useState<string>('');
  const [isScanningSimulated, setIsScanningSimulated] = useState(false);

  // 15-minute Anti Ghost-Booking countdown timer + 1s Dynamic QR Rotation ticker
  React.useEffect(() => {
    if (!selectedQrReservation) return;
    const interval = setInterval(() => {
      setQrNowMs(Date.now());
      setCountdownSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          expireGhostBooking(selectedQrReservation.id);
          setSelectedQrReservation(null);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [selectedQrReservation, expireGhostBooking]);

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
    const room = rooms.find((r) => r.id === res.roomId);
    return generateDynamicQrToken(res, room, qrNowMs).payloadJson;
  };

  const selectedQrRoom = useMemo(
    () => (selectedQrReservation ? rooms.find((r) => r.id === selectedQrReservation.roomId) : undefined),
    [rooms, selectedQrReservation]
  );

  const activeDynamicQr = useMemo(() => {
    if (!selectedQrReservation) return null;
    return generateDynamicQrToken(selectedQrReservation, selectedQrRoom, qrNowMs);
  }, [selectedQrReservation, selectedQrRoom, qrNowMs]);

  const effectiveUserCoords = useMemo(() => {
    const baseLat = selectedQrRoom?.latitude ?? DEFAULT_CAMPUS_LAT;
    const baseLng = selectedQrRoom?.longitude ?? DEFAULT_CAMPUS_LNG;
    if (geoMode === 'REAL_GPS' && realCoords) {
      return realCoords;
    }
    if (geoMode === 'OUTSIDE') {
      // ~420 meters away from room (outside geofence radius)
      return { lat: baseLat + 0.0038, lng: baseLng + 0.0004 };
    }
    // ~12 meters inside room geofence
    return { lat: baseLat + 0.00009, lng: baseLng + 0.00006 };
  }, [geoMode, realCoords, selectedQrRoom]);

  const liveGeoValidation = useMemo(() => {
    if (!selectedQrReservation) return null;
    return validateGeofence(
      effectiveUserCoords.lat,
      effectiveUserCoords.lng,
      selectedQrRoom
    );
  }, [selectedQrReservation, effectiveUserCoords, selectedQrRoom]);

  const handleRequestRealGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoStatusMsg('Browser tidak mendukung Geolocation API.');
      return;
    }
    setGeoStatusMsg('Mengambil koordinat GPS perangkat...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setRealCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setGeoMode('REAL_GPS');
        setGeoStatusMsg(
          `GPS Aktif: ${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`
        );
      },
      () => {
        setGeoStatusMsg('Izin GPS ditolak browser; gunakan simulasi radius lokasi di bawah.');
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  };

  const handleSimulateQrCheckIn = () => {
    if (!selectedQrReservation || !activeDynamicQr) return;
    setIsScanningSimulated(true);
    setTimeout(() => {
      const result = checkInReservation(selectedQrReservation.id, {
        dynamicQrToken: activeDynamicQr.token,
        userLat: effectiveUserCoords.lat,
        userLng: effectiveUserCoords.lng,
      });
      setIsScanningSimulated(false);
      if (result.success) {
        setSelectedQrReservation(null);
      }
    }, 450);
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

                    {res.status === 'IN_USE' && (
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-emerald-500/15 text-emerald-900 text-xs font-bold border border-emerald-300/80">
                        <span className="w-2 h-2 rounded-full bg-emerald-500" />
                        QR Dinamis &amp; Geofencing terverifikasi
                        {res.checkInDistanceMeters != null
                          ? ` (${res.checkInDistanceMeters}m)`
                          : ''}
                        . Ruangan aktif digunakan.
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
                    {res.status === 'APPROVED' && (
                      <>
                        <button
                          onClick={() => {
                            setCountdownSeconds(14 * 60 + 58);
                            setSelectedQrReservation(res);
                          }}
                          className="px-4 py-2 rounded-xl btn-teal text-xs font-bold flex items-center gap-1.5"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                          <span>Smart QR Pass</span>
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

      {/* SMART CHECK-IN DYNAMIC QR PASS + GEOFENCING MODAL */}
      {selectedQrReservation && activeDynamicQr && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-md">
          <div className="glass-dock rounded-[28px] max-w-md w-full p-6 space-y-4 relative text-center max-h-[92vh] overflow-y-auto">
            <button
              onClick={() => setSelectedQrReservation(null)}
              className="absolute top-4 right-4 p-2 rounded-full glass-pill text-slate-500 hover:text-slate-900"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="space-y-1">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-mint text-brand-tealDark text-[10px] font-extrabold uppercase tracking-wider">
                <QrCode className="w-3.5 h-3.5" />
                Dynamic QR Pass + Geofencing Anti-Cheat
              </span>
              <h3 className="text-base font-extrabold text-slate-900 pt-1">
                {selectedQrReservation.purpose}
              </h3>
              <p className="text-xs text-slate-600 font-mono">
                {selectedQrReservation.id} • {selectedQrRoom?.name}
              </p>
            </div>

            {/* Real Scannable Rotating QR Code */}
            <div className="flex flex-col items-center gap-2.5 p-4 rounded-3xl bg-white/90 border border-white shadow-inner">
              <QrCodeCanvas value={activeDynamicQr.payloadJson} size={172} />

              {/* Rotating Token Strip */}
              <div className="w-full space-y-1">
                <div className="flex items-center justify-between text-[10px] font-mono font-bold text-slate-600 px-1">
                  <span>Token: {activeDynamicQr.token}</span>
                  <span className="text-brand-tealDark">
                    Rotasi: {activeDynamicQr.secondsRemaining}d
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className="h-full bg-brand-teal transition-all duration-1000"
                    style={{
                      width: `${Math.round(
                        (activeDynamicQr.secondsRemaining / QR_ROTATION_SECONDS) * 100
                      )}%`,
                    }}
                  />
                </div>
              </div>

              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/15 text-amber-900 border border-amber-300 text-xs font-mono font-extrabold tabular-nums">
                <Timer className="w-3.5 h-3.5 text-amber-600" />
                Auto-Release 15m: {formatCountdown(countdownSeconds)}
              </div>
            </div>

            {/* GPS / Geofencing Radius Validator */}
            <div className="p-3.5 rounded-2xl bg-white/75 border border-slate-200/80 text-left space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-slate-800 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-brand-teal" />
                  Validasi Radius GPS (Geofencing)
                </span>
                <button
                  type="button"
                  onClick={handleRequestRealGps}
                  className="text-[10px] font-bold text-brand-teal hover:underline"
                >
                  Pakai GPS Asli
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setGeoMode('INSIDE')}
                  className={`py-1.5 px-2 rounded-xl text-[10px] font-bold border ${
                    geoMode === 'INSIDE'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  Dalam Ruangan (~12m)
                </button>
                <button
                  type="button"
                  onClick={() => setGeoMode('OUTSIDE')}
                  className={`py-1.5 px-2 rounded-xl text-[10px] font-bold border ${
                    geoMode === 'OUTSIDE'
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  Luar Kampus (~420m)
                </button>
              </div>

              {geoStatusMsg && (
                <p className="text-[10px] text-slate-500 font-mono">{geoStatusMsg}</p>
              )}

              {liveGeoValidation && (
                <div
                  className={`p-2.5 rounded-xl text-[11px] font-semibold border ${
                    liveGeoValidation.valid
                      ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                      : 'bg-rose-50 text-rose-900 border-rose-200'
                  }`}
                >
                  {liveGeoValidation.message}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  expireGhostBooking(selectedQrReservation.id);
                  setSelectedQrReservation(null);
                }}
                className="py-2.5 px-3 rounded-2xl bg-white/80 hover:bg-rose-50 border border-rose-200 text-rose-700 font-bold text-xs transition-colors"
              >
                Simulasi Timeout
              </button>
              <button
                type="button"
                disabled={isScanningSimulated}
                onClick={handleSimulateQrCheckIn}
                className="py-2.5 px-3 rounded-2xl btn-teal font-bold text-xs flex items-center justify-center gap-1.5"
              >
                <ScanLine className="w-3.5 h-3.5" />
                <span>{isScanningSimulated ? 'Memverifikasi...' : 'Verifikasi Check-In'}</span>
              </button>
            </div>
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
