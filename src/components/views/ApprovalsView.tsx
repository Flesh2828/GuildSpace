'use client';

import React, { useState, useMemo } from 'react';
import { useApp } from '@/context/AppContext';
import { getRoleDisplayLabel } from '@/lib/authHelpers';
import { Reservation } from '@/types';
import { MlReservationInsightsStrip } from '@/components/MlWidgets';
import { ReservationActionModal } from '@/components/ReservationActionModal';
import { AdminQrScannerModal } from '@/components/AdminQrScannerModal';
import {
  CheckCircle2,
  XCircle,
  Clock,
  Search,
  Eye,
  FileCheck,
  History,
  X,
  ShieldCheck,
  Paperclip,
  ScanLine,
} from 'lucide-react';

export const ApprovalsView = () => {
  const { currentUser, rooms, reservations, logs, approveReservation, rejectReservation } = useApp();

  const [activeFilter, setActiveFilter] = useState<
    'PENDING' | 'APPROVED' | 'IN_USE' | 'REJECTED' | 'ALL'
  >('PENDING');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedReservation, setSelectedReservation] = useState<Reservation | null>(null);
  const [isQrScannerOpen, setIsQrScannerOpen] = useState(false);
  const [actionModal, setActionModal] = useState<{
    mode: 'APPROVE' | 'REJECT';
    reservation: Reservation;
  } | null>(null);

  const filteredReservations = useMemo(() => {
    return reservations.filter((r) => {
      const matchesFilter = activeFilter === 'ALL' || r.status === activeFilter;
      const room = rooms.find((rm) => rm.id === r.roomId);
      const matchesSearch =
        r.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
        r.userName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        r.organization.toLowerCase().includes(searchQuery.toLowerCase()) ||
        r.purpose.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (room && room.name.toLowerCase().includes(searchQuery.toLowerCase()));

      return matchesFilter && matchesSearch;
    });
  }, [reservations, activeFilter, searchQuery, rooms]);

  const pendingCount = reservations.filter((r) => r.status === 'PENDING').length;
  const approvedCount = reservations.filter((r) => r.status === 'APPROVED').length;
  const inUseCount = reservations.filter((r) => r.status === 'IN_USE').length;
  const rejectedCount = reservations.filter((r) => r.status === 'REJECTED').length;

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
      return `${dateStr} (${sH}:${sM} - ${eH}:${eM} WIB)`;
    } catch {
      return '';
    }
  };

  const handleApprove = (reservation: Reservation) => {
    setActionModal({ mode: 'APPROVE', reservation });
  };

  const handleOpenReject = (reservation: Reservation) => {
    setActionModal({ mode: 'REJECT', reservation });
  };

  const handleConfirmAction = (reason: string) => {
    if (!actionModal) return;
    const { mode, reservation } = actionModal;
    const res =
      mode === 'APPROVE'
        ? approveReservation(reservation.id, reason)
        : rejectReservation(reservation.id, reason);

    if (res.success) {
      setActionModal(null);
      if (selectedReservation?.id === reservation.id) {
        setSelectedReservation(null);
      }
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Admin Sarpras Portal (DESIGN.md Section 5.7) */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-brand-mint text-brand-tealDark text-[10px] font-extrabold uppercase tracking-wider border border-teal-200">
              <ShieldCheck className="w-3 h-3" />
              ADMIN SARPRAS PORTAL
            </span>
            {pendingCount > 0 && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-900 text-[10px] font-extrabold border border-amber-300">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-ping" />
                {pendingCount} Antrean Aktif
              </span>
            )}
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
            Persetujuan &amp; Verifikasi Reservasi
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            Evaluasi kelayakan proposal dengan dukungan rekomendasi SVM, risiko No-Show, dan estimasi daya kWh.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-3 self-start lg:self-auto">
          <button
            type="button"
            onClick={() => setIsQrScannerOpen(true)}
            className="px-4 py-2.5 rounded-2xl btn-teal font-extrabold text-xs flex items-center justify-center gap-2 shadow-sm whitespace-nowrap"
          >
            <ScanLine className="w-4 h-4" />
            <span>Scan QR Pemesan</span>
          </button>

          {/* Segmented Glass Filter Tabs */}
          <div className="flex items-center gap-1.5 p-1.5 rounded-2xl glass-card text-xs font-bold overflow-x-auto">
            <button
              onClick={() => setActiveFilter('PENDING')}
              className={`px-3 py-1.5 rounded-xl transition-all flex items-center gap-1.5 whitespace-nowrap ${
                activeFilter === 'PENDING'
                  ? 'bg-amber-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <span>Menunggu</span>
              <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-black/15 font-mono">
                {pendingCount}
              </span>
            </button>

            <button
              onClick={() => setActiveFilter('APPROVED')}
              className={`px-3 py-1.5 rounded-xl transition-all flex items-center gap-1.5 whitespace-nowrap ${
                activeFilter === 'APPROVED'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <span>Disetujui</span>
              <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-black/15 font-mono">
                {approvedCount}
              </span>
            </button>

            <button
              onClick={() => setActiveFilter('IN_USE')}
              className={`px-3 py-1.5 rounded-xl transition-all flex items-center gap-1.5 whitespace-nowrap ${
                activeFilter === 'IN_USE'
                  ? 'bg-teal-700 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <span>Aktif</span>
              <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-black/15 font-mono">
                {inUseCount}
              </span>
            </button>

            <button
              onClick={() => setActiveFilter('REJECTED')}
              className={`px-3 py-1.5 rounded-xl transition-all flex items-center gap-1.5 whitespace-nowrap ${
                activeFilter === 'REJECTED'
                  ? 'bg-rose-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <span>Ditolak</span>
              <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-black/15 font-mono">
                {rejectedCount}
              </span>
            </button>

            <button
              onClick={() => setActiveFilter('ALL')}
              className={`px-3 py-1.5 rounded-xl transition-all whitespace-nowrap ${
                activeFilter === 'ALL'
                  ? 'btn-teal text-white'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              Semua
            </button>
          </div>
        </div>
      </div>

      {/* Glass Search Bar */}
      <div className="p-3.5 rounded-2xl glass-input flex items-center gap-3">
        <Search className="w-4 h-4 text-slate-400" />
        <input
          type="text"
          placeholder="Cari ID pengajuan, pemesan, organisasi, ruangan, atau tujuan..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="flex-1 text-xs bg-transparent focus:outline-none text-slate-900"
        />
        {searchQuery && (
          <button
            onClick={() => setSearchQuery('')}
            className="text-xs font-bold text-slate-500 hover:text-slate-900"
          >
            Bersihkan
          </button>
        )}
      </div>

      {/* Queue List with Embedded ML Insights */}
      <div className="glass-card rounded-[26px] overflow-hidden">
        {filteredReservations.length === 0 ? (
          <div className="p-12 text-center text-slate-500 text-xs space-y-2">
            <FileCheck className="w-10 h-10 mx-auto text-brand-teal opacity-50" />
            <p className="font-bold text-slate-800">
              Semua pengajuan pada kategori ini telah ditinjau.
            </p>
            <p>Tidak ada antrean yang cocok dengan filter saat ini.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200/70">
            {filteredReservations.map((res) => {
              const targetRoom = rooms.find((r) => r.id === res.roomId);

              return (
                <div
                  key={res.id}
                  className="p-5 hover:bg-white/60 transition-colors space-y-3.5"
                >
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div className="space-y-1.5 flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-extrabold px-2 py-0.5 rounded-md bg-brand-mint text-brand-tealDark">
                          {res.id}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 text-[10px] font-extrabold rounded-full inline-flex items-center gap-1 border ${
                            res.status === 'IN_USE'
                              ? 'bg-emerald-600 text-white border-emerald-500'
                              : res.status === 'APPROVED'
                              ? 'bg-emerald-500/15 text-emerald-800 border-emerald-300'
                              : res.status === 'PENDING'
                              ? 'bg-amber-500/15 text-amber-900 border-amber-300'
                              : res.status === 'REJECTED' || res.status === 'CANCELLED_GHOST'
                              ? 'bg-rose-500/15 text-rose-800 border-rose-300'
                              : 'bg-slate-500/10 text-slate-700 border-slate-300'
                          }`}
                        >
                          {res.status === 'APPROVED' && <CheckCircle2 className="w-3 h-3" />}
                          {res.status === 'PENDING' && <Clock className="w-3 h-3" />}
                          {res.status === 'REJECTED' && <XCircle className="w-3 h-3" />}
                          {res.status}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {res.userName} • {res.organization}
                        </span>
                      </div>

                      <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                        {res.purpose}
                      </h3>

                      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                        <span className="font-bold text-slate-800">
                          {targetRoom?.name || res.roomId}
                        </span>
                        <span className="font-mono text-[11px] tabular-nums">
                          {formatDateTime(res.startTime, res.endTime)}
                        </span>
                        <span className="font-mono text-[11px] font-bold">
                          {res.participantCount} Orang
                        </span>
                        {res.attachmentFileName && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-tealDark">
                            <Paperclip className="w-3 h-3" />
                            {res.attachmentFileName}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Dual Action Button Bar (DESIGN.md Section 5.7) */}
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <button
                        onClick={() => setSelectedReservation(res)}
                        className="p-2.5 rounded-xl glass-pill hover:bg-white text-slate-700 transition-colors"
                        title="Tinjau Detail & Analitik ML"
                      >
                        <Eye className="w-4 h-4" />
                      </button>

                      {res.status === 'PENDING' && (
                        <>
                          <button
                            onClick={() => handleOpenReject(res)}
                            className="px-4 py-2 rounded-xl bg-white/85 hover:bg-rose-50 border border-rose-300 text-rose-700 font-extrabold text-xs transition-all"
                          >
                            Tolak
                          </button>
                          <button
                            onClick={() => handleApprove(res)}
                            className="px-4 py-2 rounded-xl btn-teal font-extrabold text-xs"
                          >
                            Setujui
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Embedded ML Analytics Summary */}
                  <MlReservationInsightsStrip reservation={res} room={targetRoom} compact />
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Detail Review Modal with Full ML Breakdown */}
      {selectedReservation && !actionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-md">
          <div className="glass-dock rounded-[28px] max-w-2xl w-full p-6 space-y-5 relative max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setSelectedReservation(null)}
              className="absolute top-4 right-4 p-2 rounded-full glass-pill text-slate-600 hover:text-slate-900"
            >
              <X className="w-4 h-4" />
            </button>

            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-extrabold text-brand-tealDark bg-brand-mint px-2.5 py-0.5 rounded-md">
                  {selectedReservation.id}
                </span>
                <span className="px-2.5 py-0.5 text-[10px] font-extrabold rounded-full bg-slate-900/10 text-slate-800">
                  {selectedReservation.status}
                </span>
              </div>
              <h2 className="text-lg font-extrabold text-slate-900 mt-1.5">
                {selectedReservation.purpose}
              </h2>
            </div>

            {/* 3-Card ML Insights Grid */}
            <MlReservationInsightsStrip
              reservation={selectedReservation}
              room={rooms.find((r) => r.id === selectedReservation.roomId)}
            />

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-2xl glass-pill">
                <span className="text-slate-500 block mb-0.5">Nama Pemesan</span>
                <span className="font-bold text-slate-900">{selectedReservation.userName}</span>
              </div>
              <div className="p-3 rounded-2xl glass-pill">
                <span className="text-slate-500 block mb-0.5">Unit / Lembaga</span>
                <span className="font-bold text-slate-900">{selectedReservation.organization}</span>
              </div>
              <div className="p-3 rounded-2xl glass-pill">
                <span className="text-slate-500 block mb-0.5">Ruangan</span>
                <span className="font-bold text-slate-900">
                  {rooms.find((r) => r.id === selectedReservation.roomId)?.name}
                </span>
              </div>
              <div className="p-3 rounded-2xl glass-pill">
                <span className="text-slate-500 block mb-0.5">Estimasi Hadir</span>
                <span className="font-mono font-bold text-slate-900">
                  {selectedReservation.participantCount} Orang
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-brand-mint/50 border border-teal-200 text-xs">
              <span className="text-brand-tealDark font-bold block mb-0.5">Jadwal Waktu</span>
              <span className="font-mono font-extrabold text-slate-900">
                {formatDateTime(selectedReservation.startTime, selectedReservation.endTime)}
              </span>
            </div>

            {selectedReservation.attachmentFileName && (() => {
              const attUrl = selectedReservation.attachmentUrl;
              const isViewable = Boolean(attUrl && /^(https?:|data:|blob:)/.test(attUrl));
              const isImage = Boolean(
                isViewable &&
                  (attUrl!.startsWith('data:image/') ||
                    /\.(jpg|jpeg|png|gif|webp)$/i.test(selectedReservation.attachmentFileName))
              );

              return (
                <div className="p-3.5 rounded-2xl glass-pill space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-800 flex items-center gap-2 min-w-0 truncate">
                      <Paperclip className="w-4 h-4 text-brand-teal flex-shrink-0" />
                      <span className="truncate">{selectedReservation.attachmentFileName}</span>
                    </span>
                    {isViewable ? (
                      <div className="flex items-center gap-2 flex-shrink-0">
                        <a
                          href={attUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="px-3 py-1.5 rounded-xl bg-brand-mint text-brand-tealDark font-extrabold hover:brightness-95 transition-all"
                        >
                          Lihat Berkas
                        </a>
                        <a
                          href={attUrl}
                          download={selectedReservation.attachmentFileName}
                          className="px-3 py-1.5 rounded-xl btn-teal text-white font-extrabold"
                        >
                          Unduh
                        </a>
                      </div>
                    ) : (
                      <span className="text-[11px] text-amber-700 font-semibold">
                        Berkas belum tersinkron ke cloud
                      </span>
                    )}
                  </div>

                  {isImage && attUrl && (
                    <div className="rounded-xl overflow-hidden border border-white/90 bg-white/60">
                      <img
                        src={attUrl}
                        alt={selectedReservation.attachmentFileName}
                        className="w-full max-h-56 object-contain bg-slate-100/70"
                      />
                    </div>
                  )}
                </div>
              );
            })()}

            {selectedReservation.notes && (
              <div className="text-xs">
                <span className="font-bold text-slate-700 block mb-1">Catatan Pemohon:</span>
                <p className="p-3 rounded-2xl glass-pill text-slate-700">
                  {selectedReservation.notes}
                </p>
              </div>
            )}

            {/* Audit Logs */}
            {logs.filter((l) => l.reservationId === selectedReservation.id).length > 0 && (
              <div className="border-t border-slate-200/70 pt-3">
                <h4 className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5 mb-2">
                  <History className="w-3.5 h-3.5 text-brand-teal" />
                  Rekam Jejak Persetujuan (Audit Trail)
                </h4>
                <div className="space-y-1.5">
                  {logs
                    .filter((l) => l.reservationId === selectedReservation.id)
                    .map((log) => (
                      <div key={log.id} className="p-2.5 rounded-xl glass-pill text-[11px]">
                        <div className="flex items-center justify-between text-slate-500">
                          <span>Oleh: {log.adminName}</span>
                          <span className="font-mono">
                            {new Date(log.createdAt).toLocaleString('id-ID')}
                          </span>
                        </div>
                        <div className="font-bold text-slate-900 mt-0.5">
                          {log.previousStatus} &rarr; {log.newStatus}
                        </div>
                        {log.reason && (
                          <div className="text-slate-600 italic">&ldquo;{log.reason}&rdquo;</div>
                        )}
                      </div>
                    ))}
                </div>
              </div>
            )}

            {selectedReservation.status === 'PENDING' && (
              <div className="grid grid-cols-2 gap-3 pt-2">
                <button
                  onClick={() => handleOpenReject(selectedReservation)}
                  className="py-3 rounded-2xl bg-white border border-rose-300 text-rose-700 hover:bg-rose-50 font-extrabold text-xs"
                >
                  Tolak Pengajuan
                </button>
                <button
                  onClick={() => handleApprove(selectedReservation)}
                  className="py-3 rounded-2xl btn-teal font-extrabold text-xs"
                >
                  Setujui Reservasi
                </button>
              </div>
            )}
          </div>
        </div>
      )}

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
        defaultNote={`Disetujui oleh ${getRoleDisplayLabel(currentUser.role)}.`}
        onClose={() => setActionModal(null)}
        onConfirm={handleConfirmAction}
      />

      {/* Admin QR Scanner Modal */}
      <AdminQrScannerModal
        isOpen={isQrScannerOpen}
        onClose={() => setIsQrScannerOpen(false)}
      />
    </div>
  );
};
