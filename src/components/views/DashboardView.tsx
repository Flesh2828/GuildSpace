'use client';

import React, { useState } from 'react';
import { useApp } from '@/context/AppContext';
import { getRoleDisplayLabel, isAdminRole } from '@/lib/authHelpers';
import { Reservation } from '@/types';
import { MlReservationInsightsStrip } from '@/components/MlWidgets';
import { ReservationActionModal } from '@/components/ReservationActionModal';
import { AdminQrScannerModal } from '@/components/AdminQrScannerModal';
import {
  Building2,
  Clock,
  CheckCircle2,
  XCircle,
  Calendar,
  Users,
  ArrowRight,
  Sparkles,
  MapPin,
  CalendarCheck,
  Zap,
  ScanLine,
} from 'lucide-react';

export const DashboardView = () => {
  const {
    currentUser,
    rooms,
    reservations,
    setActiveTab,
    setSelectedRoomForBooking,
    approveReservation,
    rejectReservation,
  } = useApp();

  const isUserAdmin = isAdminRole(currentUser.role);
  const [isQrScannerOpen, setIsQrScannerOpen] = useState(false);
  const [actionModal, setActionModal] = useState<{
    mode: 'APPROVE' | 'REJECT';
    reservation: Reservation;
  } | null>(null);

  // Metrics for Admin
  const activeRoomsCount = rooms.filter((r) => r.status === 'ACTIVE').length;
  const pendingReservations = reservations.filter((r) => r.status === 'PENDING');
  const approvedReservations = reservations.filter(
    (r) => r.status === 'APPROVED' || r.status === 'IN_USE'
  );

  const todayStr = new Date().toISOString().split('T')[0];
  const todayBookings = reservations.filter(
    (r) => r.startTime.startsWith(todayStr) && (r.status === 'APPROVED' || r.status === 'IN_USE')
  );

  // Total estimated ML kWh across active/approved bookings
  const totalEstimatedKwh = approvedReservations.reduce(
    (sum, r) => sum + (r.estimatedEnergyKwh ?? 4.2),
    0
  );

  // Metrics for Regular User
  const myReservations = reservations.filter((r) => r.userId === currentUser.id);
  const myPending = myReservations.filter((r) => r.status === 'PENDING');
  const myApproved = myReservations.filter((r) => r.status === 'APPROVED' || r.status === 'IN_USE');
  const myRejected = myReservations.filter((r) => r.status === 'REJECTED');

  const nowTime = Date.now();
  const nextBooking = myApproved
    .filter((r) => new Date(r.endTime).getTime() >= nowTime)
    .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime())[0];

  const formatTimeRange = (startIso: string, endIso: string) => {
    try {
      const s = new Date(startIso);
      const e = new Date(endIso);
      const sH = String(s.getHours()).padStart(2, '0');
      const sM = String(s.getMinutes()).padStart(2, '0');
      const eH = String(e.getHours()).padStart(2, '0');
      const eM = String(e.getMinutes()).padStart(2, '0');
      return `${sH}:${sM} - ${eH}:${eM} WIB`;
    } catch {
      return '';
    }
  };

  const formatDateDisplay = (iso: string) => {
    try {
      return new Date(iso).toLocaleDateString('id-ID', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
    } catch {
      return iso;
    }
  };

  return (
    <div className="space-y-7">
      {/* Frosted Brand Teal Welcome Hero Banner */}
      <div className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-brand-tealDark via-brand-teal to-sky-600 p-6 sm:p-8 text-white shadow-teal-glow border border-white/30">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2.5 max-w-xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 backdrop-blur-md border border-white/25 text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5 text-brand-mint" />
              {isUserAdmin
                ? `${getRoleDisplayLabel(currentUser.role)} Portal • Realtime Supabase & AI`
                : `Portal ${getRoleDisplayLabel(currentUser.role)} • Sistem Manajemen & Booking Ruangan`}
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Selamat Datang, {currentUser.name}!
            </h1>
            <p className="text-teal-50/90 text-xs sm:text-sm leading-relaxed">
              {isUserAdmin
                ? 'Pantau utilisasi ruangan, evaluasi rekomendasi Machine Learning (SVM, No-Show, Energi kWh), dan proses antrean persetujuan secara real-time.'
                : 'Temukan ruangan ideal untuk perkuliahan, riset, maupun kegiatan organisasi dengan validasi bebas bentrok dan Smart QR Pass.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {isUserAdmin && (
              <button
                type="button"
                onClick={() => setIsQrScannerOpen(true)}
                className="px-5 py-3 rounded-2xl bg-slate-900/90 hover:bg-slate-900 text-white font-extrabold text-xs sm:text-sm shadow-lg transition-all flex items-center gap-2 border border-white/20"
              >
                <ScanLine className="w-4 h-4 text-teal-300" />
                <span>Scan QR Pemesan</span>
              </button>
            )}
            <button
              onClick={() => setActiveTab('new_booking')}
              className="px-5 py-3 rounded-2xl bg-white text-brand-tealDark hover:bg-teal-50 font-extrabold text-xs sm:text-sm shadow-lg transition-all flex items-center gap-2 group"
            >
              <span>Ajukan Booking Sekarang</span>
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
            </button>
            <button
              onClick={() => setActiveTab('availability')}
              className="px-5 py-3 rounded-2xl bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/25 text-white font-bold text-xs sm:text-sm transition-all"
            >
              Cek Kalender Jadwal
            </button>
          </div>
        </div>

        <div className="absolute -right-12 -bottom-12 w-72 h-72 bg-white/15 rounded-full blur-3xl pointer-events-none" />
      </div>

      {/* Glass KPI Stats Grid (DESIGN.md Section 5.2) */}
      {isUserAdmin ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-5 rounded-glass glass-card flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-500">Total Ruangan Aktif</p>
              <h3 className="text-2xl font-extrabold text-slate-900 mt-1 font-mono tabular-nums">
                {activeRoomsCount}
              </h3>
              <span className="inline-flex items-center gap-1.5 mt-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-800">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Siap Digunakan
              </span>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-brand-mint text-brand-tealDark flex items-center justify-center">
              <Building2 className="w-6 h-6" />
            </div>
          </div>

          <div className="p-5 rounded-glass glass-card flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-500">Antrean Pending</p>
              <h3 className="text-2xl font-extrabold text-amber-700 mt-1 font-mono tabular-nums">
                {pendingReservations.length}
              </h3>
              <button
                onClick={() => setActiveTab('approvals')}
                className="text-[11px] text-brand-teal hover:underline font-bold mt-1.5 inline-flex items-center gap-1"
              >
                Tinjau Antrean &rarr;
              </button>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-700 flex items-center justify-center">
              <Clock className="w-6 h-6" />
            </div>
          </div>

          <div className="p-5 rounded-glass glass-card flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-500">Disetujui &amp; Aktif</p>
              <h3 className="text-2xl font-extrabold text-emerald-700 mt-1 font-mono tabular-nums">
                {approvedReservations.length}
              </h3>
              <span className="inline-flex items-center gap-1.5 mt-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-800">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                {todayBookings.length} sesi hari ini
              </span>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 text-emerald-700 flex items-center justify-center">
              <CheckCircle2 className="w-6 h-6" />
            </div>
          </div>

          <div className="p-5 rounded-glass glass-card flex items-center justify-between border-l-4 border-l-emerald-500">
            <div>
              <p className="text-xs font-semibold text-slate-500">Proyeksi Energi (ML)</p>
              <h3 className="text-2xl font-extrabold text-brand-tealDark mt-1 font-mono tabular-nums">
                {totalEstimatedKwh.toFixed(1)}{' '}
                <span className="text-xs font-bold text-slate-500">kWh</span>
              </h3>
              <span className="inline-flex items-center gap-1 mt-1.5 text-[10px] font-bold text-emerald-700">
                Linear Regression Active
              </span>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-sky-500/15 text-sky-700 flex items-center justify-center">
              <Zap className="w-6 h-6" />
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-5 rounded-glass glass-card flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-500">Pengajuan Pending</p>
              <h3 className="text-2xl font-extrabold text-amber-700 mt-1 font-mono tabular-nums">
                {myPending.length}
              </h3>
              <span className="inline-flex items-center gap-1.5 mt-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-900">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                Review
              </span>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-700 flex items-center justify-center">
              <Clock className="w-6 h-6" />
            </div>
          </div>

          <div className="p-5 rounded-glass glass-card flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-500">Reservasi Disetujui</p>
              <h3 className="text-2xl font-extrabold text-emerald-700 mt-1 font-mono tabular-nums">
                {myApproved.length}
              </h3>
              <span className="inline-flex items-center gap-1.5 mt-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-800">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Siap
              </span>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 text-emerald-700 flex items-center justify-center">
              <CheckCircle2 className="w-6 h-6" />
            </div>
          </div>

          <div className="p-5 rounded-glass glass-card flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-slate-500">Pengajuan Ditolak</p>
              <h3 className="text-2xl font-extrabold text-slate-700 mt-1 font-mono tabular-nums">
                {myRejected.length}
              </h3>
              <span className="inline-flex items-center gap-1.5 mt-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-500/10 text-slate-700">
                <span className="w-1.5 h-1.5 rounded-full bg-slate-500" />
                {myRejected.length === 0 ? 'Nihil' : 'Perlu Revisi'}
              </span>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-rose-500/10 text-rose-600 flex items-center justify-center">
              <XCircle className="w-6 h-6" />
            </div>
          </div>
        </div>
      )}

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-7">
        {/* Left 2 Columns */}
        <div className="lg:col-span-2 space-y-6">
          {/* Admin Pending Action Queue with ML Decision Intelligence */}
          {isUserAdmin && pendingReservations.length > 0 && (
            <div className="glass-card rounded-[24px] overflow-hidden">
              <div className="p-5 border-b border-slate-200/70 flex items-center justify-between bg-white/50">
                <div className="flex items-center gap-2.5">
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-500" />
                  </span>
                  <h2 className="text-sm font-extrabold text-slate-900">
                    Perlu Persetujuan Segera ({pendingReservations.length})
                  </h2>
                </div>
                <button
                  onClick={() => setActiveTab('approvals')}
                  className="text-xs font-bold text-brand-teal hover:text-brand-tealDark"
                >
                  Lihat Semua &rarr;
                </button>
              </div>

              <div className="divide-y divide-slate-200/60">
                {pendingReservations.slice(0, 3).map((res) => {
                  const targetRoom = rooms.find((r) => r.id === res.roomId);
                  return (
                    <div
                      key={res.id}
                      className="p-5 space-y-3 hover:bg-white/60 transition-colors"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono text-xs font-bold text-brand-tealDark bg-brand-mint px-2 py-0.5 rounded-md">
                              {res.id}
                            </span>
                            <span className="text-xs font-semibold text-slate-700">
                              {res.userName} • {res.organization}
                            </span>
                          </div>
                          <h4 className="text-sm font-extrabold text-slate-900">{res.purpose}</h4>
                          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                            <span className="flex items-center gap-1">
                              <Building2 className="w-3.5 h-3.5 text-brand-teal" />
                              {targetRoom?.name || 'Ruangan'}
                            </span>
                            <span className="flex items-center gap-1">
                              <Calendar className="w-3.5 h-3.5 text-brand-teal" />
                              {formatDateDisplay(res.startTime)}
                            </span>
                            <span className="flex items-center gap-1 font-mono">
                              <Clock className="w-3.5 h-3.5 text-brand-teal" />
                              {formatTimeRange(res.startTime, res.endTime)}
                            </span>
                            <span className="flex items-center gap-1 font-mono">
                              <Users className="w-3.5 h-3.5 text-brand-teal" />
                              {res.participantCount} org
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 flex-shrink-0">
                          <button
                            onClick={() => setActionModal({ mode: 'REJECT', reservation: res })}
                            className="px-3.5 py-2 rounded-xl bg-white/85 border border-rose-300 text-rose-700 hover:bg-rose-50 text-xs font-bold transition-all"
                          >
                            Tolak
                          </button>
                          <button
                            onClick={() => setActionModal({ mode: 'APPROVE', reservation: res })}
                            className="px-3.5 py-2 rounded-xl btn-teal text-xs font-bold"
                          >
                            Setujui
                          </button>
                        </div>
                      </div>

                      {/* Embedded ML Decision Summary */}
                      <MlReservationInsightsStrip reservation={res} room={targetRoom} compact />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* User Next Booking Card */}
          {!isUserAdmin && nextBooking && (
            <div className="glass-card rounded-[24px] p-6 border-l-4 border-l-brand-teal space-y-4">
              <div className="flex items-center justify-between">
                <span className="px-3 py-1 text-xs font-extrabold rounded-full bg-emerald-500/15 text-emerald-800 border border-emerald-300/80 inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Jadwal Pemakaian Berikutnya
                </span>
                <span className="font-mono text-xs font-bold text-slate-500">{nextBooking.id}</span>
              </div>

              <h3 className="text-lg font-extrabold text-slate-900">{nextBooking.purpose}</h3>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded-xl glass-pill">
                  <span className="text-slate-500 block mb-0.5">Ruangan</span>
                  <span className="font-bold text-slate-900">
                    {rooms.find((r) => r.id === nextBooking.roomId)?.name}
                  </span>
                </div>
                <div className="p-3 rounded-xl glass-pill">
                  <span className="text-slate-500 block mb-0.5">Waktu</span>
                  <span className="font-mono font-bold text-slate-900 tabular-nums">
                    {formatTimeRange(nextBooking.startTime, nextBooking.endTime)}
                  </span>
                </div>
                <div className="p-3 rounded-xl glass-pill">
                  <span className="text-slate-500 block mb-0.5">Tanggal</span>
                  <span className="font-bold text-slate-900">
                    {formatDateDisplay(nextBooking.startTime)}
                  </span>
                </div>
              </div>

              <button
                onClick={() => setActiveTab('my_bookings')}
                className="text-xs font-extrabold text-brand-teal hover:text-brand-tealDark inline-flex items-center gap-1"
              >
                Buka Smart QR Pass &amp; Detail di Reservasi Saya &rarr;
              </button>
            </div>
          )}

          {/* Popular Rooms Spotlight */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-slate-900">
                Katalog Ruangan Populer
              </h2>
              <button
                onClick={() => setActiveTab('catalog')}
                className="text-xs font-bold text-brand-teal hover:text-brand-tealDark"
              >
                Lihat Semua ({rooms.length}) &rarr;
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {rooms.slice(0, 4).map((room) => (
                <div
                  key={room.id}
                  className="glass-card rounded-[22px] overflow-hidden group hover:shadow-lg transition-all flex flex-col justify-between"
                >
                  <div>
                    <div className="relative h-36 overflow-hidden">
                      <img
                        src={room.imageUrl}
                        alt={room.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/65 via-transparent to-transparent" />
                      <span
                        className={`absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold backdrop-blur-md ${
                          room.status === 'ACTIVE'
                            ? 'bg-emerald-500/90 text-white'
                            : 'bg-slate-600/90 text-white'
                        }`}
                      >
                        {room.status}
                      </span>
                      <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-white text-[11px]">
                        <span className="truncate flex items-center gap-1 font-medium">
                          <MapPin className="w-3 h-3 text-brand-mint flex-shrink-0" />
                          {room.building}
                        </span>
                        <span className="font-mono font-bold bg-slate-900/60 backdrop-blur-md px-2 py-0.5 rounded-full flex-shrink-0">
                          {room.capacity} Kursi
                        </span>
                      </div>
                    </div>

                    <div className="p-4 space-y-1.5">
                      <h3 className="text-sm font-bold text-slate-900 line-clamp-1">{room.name}</h3>
                      <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                        {room.openingHour} - {room.closingHour} WIB
                      </p>
                    </div>
                  </div>

                  <div className="px-4 pb-4">
                    <button
                      onClick={() => {
                        setSelectedRoomForBooking(room);
                        setActiveTab('new_booking');
                      }}
                      disabled={room.status !== 'ACTIVE'}
                      className="w-full py-2 rounded-xl btn-teal text-xs font-bold"
                    >
                      Pesan Ruangan Ini
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right 1 Column: Today's Schedule */}
        <div className="space-y-4">
          <div className="glass-card rounded-[24px] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <CalendarCheck className="w-4 h-4 text-brand-teal" />
                Agenda Hari Ini
              </h3>
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-full bg-brand-mint text-brand-tealDark">
                {todayBookings.length}
              </span>
            </div>

            {todayBookings.length === 0 ? (
              <div className="p-6 text-center glass-pill rounded-2xl text-xs text-slate-500">
                Belum ada sesi ruangan aktif yang terjadwal untuk hari ini.
              </div>
            ) : (
              <div className="space-y-3">
                {todayBookings.map((booking) => {
                  const room = rooms.find((r) => r.id === booking.roomId);
                  return (
                    <div
                      key={booking.id}
                      className="p-3.5 rounded-2xl glass-pill border-l-4 border-l-emerald-500 space-y-1"
                    >
                      <div className="flex items-center justify-between text-[10px] font-mono">
                        <span className="font-bold text-brand-tealDark">
                          {formatTimeRange(booking.startTime, booking.endTime)}
                        </span>
                        <span className="text-slate-500">{booking.id}</span>
                      </div>
                      <h4 className="text-xs font-bold text-slate-900 line-clamp-1">
                        {booking.purpose}
                      </h4>
                      <p className="text-[11px] text-slate-600 truncate">
                        {room?.name || booking.roomId} • {booking.organization}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}

            <button
              onClick={() => setActiveTab('availability')}
              className="w-full py-2.5 rounded-xl glass-pill hover:bg-white text-brand-tealDark font-bold text-xs transition-colors"
            >
              Buka Matriks Kalender Lengkap &rarr;
            </button>
          </div>
        </div>
      </div>

      {/* Approve / Reject Modal with Card Catalog */}
      <ReservationActionModal
        isOpen={Boolean(actionModal)}
        mode={actionModal?.mode || 'APPROVE'}
        reservation={actionModal?.reservation || null}
        roomName={
          actionModal
            ? rooms.find((r) => r.id === actionModal.reservation.roomId)?.name
            : undefined
        }
        defaultNote={`Disetujui oleh ${getRoleDisplayLabel(currentUser.role)} dari dashboard.`}
        onClose={() => setActionModal(null)}
        onConfirm={(reason) => {
          if (!actionModal) return;
          if (actionModal.mode === 'APPROVE') {
            approveReservation(actionModal.reservation.id, reason);
          } else {
            rejectReservation(actionModal.reservation.id, reason);
          }
          setActionModal(null);
        }}
      />

      {/* Admin QR Scanner Modal */}
      {isUserAdmin && (
        <AdminQrScannerModal
          isOpen={isQrScannerOpen}
          onClose={() => setIsQrScannerOpen(false)}
        />
      )}
    </div>
  );
};
