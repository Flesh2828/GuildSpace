'use client';

import React, { useState, useMemo } from 'react';
import { useApp } from '@/context/AppContext';
import { checkIntervalOverlap } from '@/lib/storage';
import {
  RefreshCw,
  CalendarX2,
  Upload,
  Plus,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  BookOpen,
} from 'lucide-react';

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

function getWibDateString(daysOffset = 0): string {
  const wib = new Date(Date.now() + WIB_OFFSET_MS);
  wib.setUTCDate(wib.getUTCDate() + daysOffset);
  const yyyy = wib.getUTCFullYear();
  const mm = String(wib.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(wib.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function getRealtimeManualSlot(): { date: string; start: string; end: string } {
  const wibNow = new Date(Date.now() + WIB_OFFSET_MS);
  const wibHour = wibNow.getUTCHours();
  if (wibHour < 17) {
    const startH = Math.max(8, wibHour + 1);
    const endH = Math.min(startH + 2, 18);
    return {
      date: getWibDateString(0),
      start: `${String(startH).padStart(2, '0')}:00`,
      end: `${String(endH).padStart(2, '0')}:00`,
    };
  }
  return {
    date: getWibDateString(1),
    start: '08:00',
    end: '10:00',
  };
}

export const AcademicSyncView = () => {
  const {
    rooms,
    reservations,
    unavailabilities,
    syncAcademicSchedulesFromSiakad,
    importAcademicSchedulesCsv,
    addUnavailability,
    removeUnavailability,
  } = useApp();

  const [isSyncing, setIsSyncing] = useState(false);
  const [csvInput, setCsvInput] = useState(() => {
    const dStr = getWibDateString(1);
    return `roomId,date,startHour,endHour,courseCode,courseName,lecturer\nroom-smart-class,${dStr},08:00,10:00,IF210,Basis Data Lanjut,Dr. Maya Anggraini\nroom-lab-ai,${dStr},13:30,15:30,IF312,Komputasi Awan,Sarah Wijaya`;
  });

  // Manual block state
  const defaultManualSlot = useMemo(() => getRealtimeManualSlot(), []);
  const [manualRoomId, setManualRoomId] = useState(rooms[0]?.id || 'room-smart-class');
  const [manualDate, setManualDate] = useState(() => defaultManualSlot.date);
  const [manualStart, setManualStart] = useState(() => defaultManualSlot.start);
  const [manualEnd, setManualEnd] = useState(() => defaultManualSlot.end);
  const [manualCourseCode, setManualCourseCode] = useState('IF202');
  const [manualReason, setManualReason] = useState('Kuliah Reguler / Blokir Sarpras');
  const [manualError, setManualError] = useState<string | null>(null);

  const handleSiakadSync = async () => {
    setIsSyncing(true);
    try {
      await syncAcademicSchedulesFromSiakad();
    } finally {
      setIsSyncing(false);
    }
  };

  const handleCsvImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSyncing(true);
    try {
      await importAcademicSchedulesCsv(csvInput);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleManualAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setManualError(null);
    const startDt = new Date(`${manualDate}T${manualStart}:00+07:00`);
    const endDt = new Date(`${manualDate}T${manualEnd}:00+07:00`);
    if (Number.isNaN(startDt.getTime()) || Number.isNaN(endDt.getTime())) {
      setManualError('Tanggal atau jam mulai/selesai tidak valid.');
      return;
    }
    if (endDt.getTime() <= startDt.getTime()) {
      setManualError('Jam selesai harus lebih besar dari jam mulai.');
      return;
    }
    setIsSyncing(true);
    try {
      await addUnavailability({
        roomId: manualRoomId,
        startTime: startDt.toISOString(),
        endTime: endDt.toISOString(),
        reason: manualReason.trim() || 'Jadwal Sarpras / Kuliah Reguler',
        source: 'SARPRAS_MANUAL',
        courseCode: manualCourseCode.trim() || undefined,
        semester: 'Ganjil 2026/2027',
        syncedAt: new Date().toISOString(),
      });
    } finally {
      setIsSyncing(false);
    }
  };

  // Detect any PENDING community reservations that clash with synced academic blocks
  const clashWarnings = useMemo(() => {
    const pending = reservations.filter((r) => r.status === 'PENDING');
    const clashes: Array<{ reservationId: string; purpose: string; blockReason: string }> = [];
    pending.forEach((res) => {
      const hit = unavailabilities.find(
        (u) =>
          u.roomId === res.roomId &&
          checkIntervalOverlap(res.startTime, res.endTime, u.startTime, u.endTime)
      );
      if (hit) {
        clashes.push({
          reservationId: res.id,
          purpose: res.purpose,
          blockReason: hit.reason,
        });
      }
    });
    return clashes;
  }, [reservations, unavailabilities]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
            Sinkronisasi Jadwal Akademik &amp; Sarpras
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            Blokir otomatis jadwal perkuliahan reguler dari SIAKAD / Sarpras agar peminjaman komunitas tidak pernah bertabrakan dengan kelas.
          </p>
        </div>

        <button
          onClick={handleSiakadSync}
          disabled={isSyncing}
          className="px-4 py-2.5 rounded-2xl btn-teal font-bold text-xs flex items-center gap-2 self-start sm:self-auto"
        >
          <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
          <span>{isSyncing ? 'Menyinkronkan...' : 'Sinkronkan Feed SIAKAD Sekarang'}</span>
        </button>
      </div>

      {/* Clash Detection Alert */}
      {clashWarnings.length > 0 ? (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 text-xs space-y-1.5">
          <div className="font-extrabold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            Terdeteksi {clashWarnings.length} Pengajuan Pending Bentrok dengan Jadwal Kuliah!
          </div>
          {clashWarnings.map((c) => (
            <div key={c.reservationId} className="pl-6">
              • <strong>{c.reservationId}</strong> ({c.purpose}) beririsan dengan{' '}
              <em>{c.blockReason}</em>
            </div>
          ))}
        </div>
      ) : (
        <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-300/80 text-emerald-900 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
          Anti-Bentrok Aktif: Seluruh {unavailabilities.length} slot jadwal kuliah/Sarpras terkunci otomatis pada formulir pemesanan komunitas.
        </div>
      )}

      {/* Forms Grid: CSV Importer + Manual Sarpras Block */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleCsvImport} className="p-5 rounded-[24px] glass-card space-y-3">
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <Upload className="w-4 h-4 text-brand-teal" />
            Impor Massal CSV Jadwal Perkuliahan (SIAKAD)
          </h3>
          <p className="text-[11px] text-slate-500">
            Format kolom: <code className="font-mono">roomId,YYYY-MM-DD,HH:mm,HH:mm,kodeMK,namaMK,dosen</code>
          </p>
          <textarea
            rows={4}
            value={csvInput}
            onChange={(e) => setCsvInput(e.target.value)}
            className="w-full p-3 rounded-xl glass-input font-mono text-[11px] text-slate-800"
          />
          <button
            type="submit"
            disabled={isSyncing}
            className="px-4 py-2 rounded-xl btn-teal text-xs font-bold"
          >
            Impor &amp; Kunci Jadwal CSV
          </button>
        </form>

        <form onSubmit={handleManualAdd} className="p-5 rounded-[24px] glass-card space-y-3 text-xs">
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <Plus className="w-4 h-4 text-brand-teal" />
            Tambah Blokir Manual Sarpras / Ujian
          </h3>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="font-bold text-slate-700 block mb-1">Ruangan</label>
              <select
                value={manualRoomId}
                onChange={(e) => setManualRoomId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl glass-input"
              >
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="font-bold text-slate-700 block mb-1">Kode MK / Kegiatan</label>
              <input
                value={manualCourseCode}
                onChange={(e) => setManualCourseCode(e.target.value)}
                className="w-full px-3 py-2 rounded-xl glass-input font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="font-bold text-slate-700 block mb-1">Tanggal</label>
              <input
                type="date"
                value={manualDate}
                onChange={(e) => setManualDate(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl glass-input"
              />
            </div>
            <div>
              <label className="font-bold text-slate-700 block mb-1">Mulai</label>
              <input
                type="time"
                value={manualStart}
                onChange={(e) => setManualStart(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl glass-input"
              />
            </div>
            <div>
              <label className="font-bold text-slate-700 block mb-1">Selesai</label>
              <input
                type="time"
                value={manualEnd}
                onChange={(e) => setManualEnd(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl glass-input"
              />
            </div>
          </div>

          <div>
            <label className="font-bold text-slate-700 block mb-1">Keterangan / Mata Kuliah</label>
            <input
              required
              value={manualReason}
              onChange={(e) => setManualReason(e.target.value)}
              className="w-full px-3 py-2 rounded-xl glass-input"
            />
          </div>

          {manualError && (
            <p className="text-[11px] font-bold text-rose-600">{manualError}</p>
          )}

          <button
            type="submit"
            disabled={isSyncing}
            className="px-4 py-2 rounded-xl btn-teal text-xs font-bold disabled:opacity-60"
          >
            Kunci Slot Ruangan
          </button>
        </form>
      </div>

      {/* Synced Schedules Table */}
      <div className="p-6 rounded-[24px] glass-card space-y-4">
        <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
          <CalendarX2 className="w-4 h-4 text-brand-teal" />
          Daftar Jadwal Kuliah &amp; Blokir Sarpras Aktif ({unavailabilities.length})
        </h3>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200/80 text-slate-500 text-[10px] uppercase font-extrabold">
                <th className="py-2.5 px-3">Sumber</th>
                <th className="py-2.5 px-3">Ruangan</th>
                <th className="py-2.5 px-3">Waktu Terkunci</th>
                <th className="py-2.5 px-3">Mata Kuliah / Alasan</th>
                <th className="py-2.5 px-3">Dosen / PJ</th>
                <th className="py-2.5 px-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/60">
              {unavailabilities.map((u) => {
                const room = rooms.find((r) => r.id === u.roomId);
                return (
                  <tr key={u.id} className="hover:bg-white/60">
                    <td className="py-2.5 px-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold inline-flex items-center gap-1 ${
                          u.source === 'ACADEMIC_SYNC'
                            ? 'bg-sky-500/15 text-sky-800 border border-sky-300'
                            : 'bg-amber-500/15 text-amber-900 border border-amber-300'
                        }`}
                      >
                        <BookOpen className="w-3 h-3" />
                        {u.source === 'ACADEMIC_SYNC' ? 'SIAKAD Sync' : 'Manual Sarpras'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-bold text-slate-900">
                      {room?.name || u.roomId}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600">
                      {new Date(u.startTime).toLocaleString('id-ID', {
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}{' '}
                      –{' '}
                      {new Date(u.endTime).toLocaleTimeString('id-ID', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-slate-800">{u.reason}</td>
                    <td className="py-2.5 px-3 text-slate-600">{u.lecturer || 'Bagian Sarpras'}</td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        onClick={() => removeUnavailability(u.id)}
                        className="p-1.5 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600"
                        title="Hapus blok jadwal"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
