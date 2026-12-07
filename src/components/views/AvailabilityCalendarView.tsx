'use client';

import React, { useState, useMemo } from 'react';
import { useApp } from '@/context/AppContext';
import {
  CalendarDays,
  Clock,
  Building,
  CheckCircle2,
  Hourglass,
  Lock,
  Wrench,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  Plus,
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

export const AvailabilityCalendarView = () => {
  const {
    rooms,
    reservations,
    unavailabilities,
    selectedRoomForBooking,
    setSelectedRoomForBooking,
    setBookingSlotPrefill,
    setActiveTab,
  } = useApp();

  const [selectedRoomId, setSelectedRoomId] = useState<string>(
    selectedRoomForBooking?.id || rooms[0]?.id || ''
  );

  const [selectedDate, setSelectedDate] = useState<string>(() => getWibDateString(0));

  const activeRoom = useMemo(() => {
    return rooms.find((r) => r.id === selectedRoomId) || rooms[0];
  }, [rooms, selectedRoomId]);

  const timeSlots = [
    { startHour: 8, label: '08:00 - 09:00' },
    { startHour: 9, label: '09:00 - 10:00' },
    { startHour: 10, label: '10:00 - 11:00' },
    { startHour: 11, label: '11:00 - 12:00' },
    { startHour: 12, label: '12:00 - 13:00' },
    { startHour: 13, label: '13:00 - 14:00' },
    { startHour: 14, label: '14:00 - 15:00' },
    { startHour: 15, label: '15:00 - 16:00' },
    { startHour: 16, label: '16:00 - 17:00' },
    { startHour: 17, label: '17:00 - 18:00' },
  ];

  const shiftDate = (days: number) => {
    const current = new Date(`${selectedDate}T12:00:00+07:00`);
    current.setUTCDate(current.getUTCDate() + days);
    const yyyy = current.getUTCFullYear();
    const mm = String(current.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(current.getUTCDate()).padStart(2, '0');
    setSelectedDate(`${yyyy}-${mm}-${dd}`);
  };

  // 3-Day Quick Strip (DESIGN.md Section 5.4)
  const quickDates = useMemo(() => {
    return [0, 1, 2].map((offset) => {
      const iso = getWibDateString(offset);
      const d = new Date(`${iso}T12:00:00+07:00`);
      const label = offset === 0 ? 'Hari Ini' : offset === 1 ? 'Besok' : 'Lusa';
      const shortDate = d.toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'short',
        timeZone: 'Asia/Jakarta',
      });
      return { iso, label, shortDate };
    });
  }, []);

  const getSlotDetails = (startHour: number) => {
    if (!activeRoom) return { status: 'AVAILABLE' as const };

    if (activeRoom.status === 'MAINTENANCE') {
      return { status: 'MAINTENANCE' as const, label: 'Jadwal Pemeliharaan Sarpras' };
    }

    if (activeRoom.status === 'INACTIVE') {
      return { status: 'MAINTENANCE' as const, label: 'Ruangan Sedang Non-Aktif' };
    }

    const roomOpen = parseInt(activeRoom.openingHour.split(':')[0], 10);
    const roomClose = parseInt(activeRoom.closingHour.split(':')[0], 10);
    if (startHour < roomOpen || startHour >= roomClose) {
      return { status: 'UNAVAILABLE' as const, label: 'Di Luar Jam Operasional' };
    }

    const wibSlotStart = new Date(
      `${selectedDate}T${String(startHour).padStart(2, '0')}:00:00+07:00`
    ).getTime();
    const wibSlotEnd = new Date(
      `${selectedDate}T${String(startHour + 1).padStart(2, '0')}:00:00+07:00`
    ).getTime();

    const matchesInterval = (rStartIso: string, rEndIso: string) => {
      const bStart = new Date(rStartIso).getTime();
      const bEnd = new Date(rEndIso).getTime();
      return wibSlotStart < bEnd && wibSlotEnd > bStart;
    };

    const academicBlock = unavailabilities.find(
      (u) => u.roomId === activeRoom.id && matchesInterval(u.startTime, u.endTime)
    );

    if (academicBlock) {
      return {
        status: 'ACADEMIC_LOCKED' as const,
        block: academicBlock,
      };
    }

    const approvedBooking = reservations.find(
      (r) =>
        r.roomId === activeRoom.id &&
        (r.status === 'APPROVED' || r.status === 'IN_USE') &&
        matchesInterval(r.startTime, r.endTime)
    );

    if (approvedBooking) {
      return { status: 'BOOKED' as const, booking: approvedBooking };
    }

    const pendingBooking = reservations.find(
      (r) =>
        r.roomId === activeRoom.id &&
        r.status === 'PENDING' &&
        matchesInterval(r.startTime, r.endTime)
    );

    if (pendingBooking) {
      return { status: 'PENDING' as const, booking: pendingBooking };
    }

    return { status: 'AVAILABLE' as const };
  };

  const formattedDateHeader = useMemo(() => {
    try {
      return new Date(`${selectedDate}T12:00:00+07:00`).toLocaleDateString('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'Asia/Jakarta',
      });
    } catch {
      return selectedDate;
    }
  }, [selectedDate]);

  const handleOneTapBookSlot = (startHour: number) => {
    if (!activeRoom) return;
    const roomClose = parseInt(activeRoom.closingHour.split(':')[0], 10);
    const endHour = Math.min(startHour + 2, roomClose);
    setSelectedRoomForBooking(activeRoom);
    setBookingSlotPrefill({
      date: selectedDate,
      startTime: `${String(startHour).padStart(2, '0')}:00`,
      endTime: `${String(Math.max(endHour, startHour + 1)).padStart(2, '0')}:00`,
    });
    setActiveTab('new_booking');
  };

  return (
    <div className="space-y-6">
      {/* Header & Color-Blind Friendly Semantic Legend */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
            Kalender Ketersediaan Ruangan
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            Matriks slot per jam dengan indikator warna semantik kontras tinggi &amp; 1-Tap Booking.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 p-3 rounded-2xl glass-card text-xs font-bold">
          <span className="inline-flex items-center gap-1.5 text-emerald-800">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
            Available
          </span>
          <span className="inline-flex items-center gap-1.5 text-rose-800">
            <Lock className="w-3.5 h-3.5 text-rose-600" />
            Booked
          </span>
          <span className="inline-flex items-center gap-1.5 text-amber-900">
            <Hourglass className="w-3.5 h-3.5 text-amber-600" />
            Pending
          </span>
          <span className="inline-flex items-center gap-1.5 text-sky-800">
            <BookOpen className="w-3.5 h-3.5 text-sky-600" />
            Kuliah / SIAKAD
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-700">
            <Wrench className="w-3.5 h-3.5 text-slate-500" />
            Maintenance
          </span>
        </div>
      </div>

      {/* Selector Controls: Room & Date */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-4 rounded-glass glass-card space-y-2">
          <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
            <Building className="w-3.5 h-3.5 text-brand-teal" />
            Pilih Ruangan
          </label>
          <select
            value={selectedRoomId}
            onChange={(e) => {
              setSelectedRoomId(e.target.value);
              const r = rooms.find((room) => room.id === e.target.value);
              if (r) setSelectedRoomForBooking(r);
            }}
            className="w-full p-2.5 text-xs font-bold rounded-2xl glass-input text-slate-900"
          >
            {rooms.map((room) => (
              <option key={room.id} value={room.id}>
                {room.name} — {room.building} ({room.capacity} Kursi)
              </option>
            ))}
          </select>
        </div>

        <div className="p-4 rounded-glass glass-card space-y-2.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <CalendarDays className="w-3.5 h-3.5 text-brand-teal" />
              Pilih Tanggal
            </label>
            <div className="flex items-center gap-1">
              {quickDates.map((qd) => (
                <button
                  key={qd.iso}
                  type="button"
                  onClick={() => setSelectedDate(qd.iso)}
                  className={`px-2 py-0.5 rounded-lg text-[10px] font-bold transition-all ${
                    selectedDate === qd.iso
                      ? 'bg-brand-teal text-white'
                      : 'glass-pill text-slate-600 hover:bg-white'
                  }`}
                >
                  {qd.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => shiftDate(-1)}
              className="p-2.5 rounded-xl glass-pill hover:bg-white text-slate-700 transition-colors"
              title="Hari Sebelumnya"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="flex-1 p-2 text-xs font-mono font-bold rounded-xl glass-input text-slate-900"
            />
            <button
              onClick={() => shiftDate(1)}
              className="p-2.5 rounded-xl glass-pill hover:bg-white text-slate-700 transition-colors"
              title="Hari Berikutnya"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Selected Room Frosted Summary Banner */}
      {activeRoom && (
        <div className="p-5 rounded-[24px] bg-gradient-to-r from-brand-tealDark via-brand-teal to-sky-700 text-white shadow-teal-glow flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <img
              src={activeRoom.imageUrl}
              alt={activeRoom.name}
              className="w-16 h-16 rounded-2xl object-cover ring-2 ring-white/40 flex-shrink-0"
            />
            <div>
              <span className="text-[10px] uppercase font-bold tracking-wider text-brand-mint">
                {activeRoom.building} (Lantai {activeRoom.floor})
              </span>
              <h3 className="text-base sm:text-lg font-extrabold">{activeRoom.name}</h3>
              <p className="text-xs text-teal-50/90 flex items-center gap-2 mt-0.5 font-mono tabular-nums">
                <span>Maks {activeRoom.capacity} Kursi</span>
                <span>•</span>
                <span>
                  {activeRoom.openingHour} - {activeRoom.closingHour} WIB
                </span>
              </p>
            </div>
          </div>

          <button
            onClick={() => {
              setSelectedRoomForBooking(activeRoom);
              setActiveTab('new_booking');
            }}
            disabled={activeRoom.status !== 'ACTIVE'}
            className="px-5 py-2.5 rounded-2xl bg-white text-brand-tealDark hover:bg-teal-50 font-extrabold text-xs shadow-md transition-all self-start md:self-auto flex items-center gap-2 disabled:opacity-50"
          >
            <span>Pesan Ruangan Ini</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Hourly Matrix Grid (DESIGN.md Section 3 & 5.4: 6px Left Strip + Diagonal Stripes) */}
      <div className="glass-card rounded-[26px] overflow-hidden">
        <div className="p-5 border-b border-slate-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white/50">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-brand-teal" />
            <h3 className="text-sm font-extrabold text-slate-900">
              Slot Jadwal: <span className="text-brand-tealDark">{formattedDateHeader}</span>
            </h3>
          </div>
          <span className="text-xs font-medium text-slate-500">
            Klik slot hijau (Available) untuk 1-Tap Booking otomatis
          </span>
        </div>

        <div className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          {timeSlots.map((slot) => {
            const detail = getSlotDetails(slot.startHour);

            // BOOKED (Rose #E11D48, 6px left strip)
            if (detail.status === 'BOOKED' && detail.booking) {
              return (
                <div
                  key={slot.label}
                  className="p-4 rounded-2xl bg-rose-50/80 backdrop-blur-md border border-rose-200 border-l-[6px] border-l-rose-600 shadow-sm flex flex-col justify-between space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono text-xs font-extrabold text-rose-900 tabular-nums">
                      {slot.label}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-600 text-white inline-flex items-center gap-1">
                      <Lock className="w-2.5 h-2.5" />
                      Booked
                    </span>
                  </div>
                  <div>
                    <span className="font-mono text-[10px] font-bold text-rose-700">
                      {detail.booking.id}
                    </span>
                    <h5 className="text-xs font-extrabold text-slate-900 line-clamp-1 mt-0.5">
                      {detail.booking.purpose}
                    </h5>
                    <p className="text-[11px] text-slate-600 line-clamp-1">
                      {detail.booking.userName} • {detail.booking.organization}
                    </p>
                  </div>
                  <div className="text-[10px] font-bold text-rose-800 font-mono">
                    Terkunci ({detail.booking.participantCount} org)
                  </div>
                </div>
              );
            }

            // PENDING (Amber #D97706, 6px left strip)
            if (detail.status === 'PENDING' && detail.booking) {
              return (
                <div
                  key={slot.label}
                  className="p-4 rounded-2xl bg-amber-50/85 backdrop-blur-md border border-amber-300 border-l-[6px] border-l-amber-600 shadow-sm flex flex-col justify-between space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono text-xs font-extrabold text-amber-950 tabular-nums">
                      {slot.label}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-600 text-white inline-flex items-center gap-1">
                      <Hourglass className="w-2.5 h-2.5" />
                      Pending
                    </span>
                  </div>
                  <div>
                    <span className="font-mono text-[10px] font-bold text-amber-800">
                      {detail.booking.id}
                    </span>
                    <h5 className="text-xs font-extrabold text-slate-900 line-clamp-1 mt-0.5">
                      {detail.booking.purpose}
                    </h5>
                    <p className="text-[11px] text-slate-600 line-clamp-1">
                      Pemohon: {detail.booking.userName}
                    </p>
                  </div>
                  <div className="text-[10px] font-bold text-amber-900">
                    Sedang Ditinjau Admin
                  </div>
                </div>
              );
            }

            // ACADEMIC_LOCKED (Sky/Indigo, 6px left strip — SIAKAD Kuliah Reguler / Blokir Sarpras)
            if (detail.status === 'ACADEMIC_LOCKED' && detail.block) {
              const isSiakad = detail.block.source === 'ACADEMIC_SYNC';
              return (
                <div
                  key={slot.label}
                  className="p-4 rounded-2xl bg-sky-50/85 backdrop-blur-md border border-sky-300 border-l-[6px] border-l-sky-600 shadow-sm flex flex-col justify-between space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono text-xs font-extrabold text-sky-950 tabular-nums">
                      {slot.label}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-sky-600 text-white inline-flex items-center gap-1">
                      <BookOpen className="w-2.5 h-2.5" />
                      {isSiakad ? 'Kuliah SIAKAD' : 'Blokir Sarpras'}
                    </span>
                  </div>
                  <div>
                    <span className="font-mono text-[10px] font-bold text-sky-700">
                      {detail.block.courseCode || (isSiakad ? 'SIAKAD' : 'SARPRAS')}
                    </span>
                    <h5 className="text-xs font-extrabold text-slate-900 line-clamp-2 mt-0.5">
                      {detail.block.reason}
                    </h5>
                    <p className="text-[11px] text-slate-600 line-clamp-1 mt-0.5">
                      {detail.block.lecturer || 'Bagian Sarpras Kampus'}
                    </p>
                  </div>
                  <div className="text-[10px] font-bold text-sky-800 inline-flex items-center gap-1">
                    <Lock className="w-2.5 h-2.5" />
                    Terkunci (Anti-Bentrok)
                  </div>
                </div>
              );
            }

            // MAINTENANCE / UNAVAILABLE (Cool Slate #64748B, 6px left strip + 45deg Diagonal Stripes)
            if (detail.status === 'UNAVAILABLE' || detail.status === 'MAINTENANCE') {
              return (
                <div
                  key={slot.label}
                  className="p-4 rounded-2xl bg-maintenance-stripes border border-slate-300 border-l-[6px] border-l-slate-500 text-slate-700 flex flex-col justify-between space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-slate-700 tabular-nums">
                      {slot.label}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-slate-600 text-white inline-flex items-center gap-1">
                      <Wrench className="w-2.5 h-2.5" />
                      {detail.status === 'MAINTENANCE' ? 'Perawatan' : 'Tutup'}
                    </span>
                  </div>
                  <p className="text-[11px] font-semibold text-slate-600">{detail.label}</p>
                  <span className="text-[10px] font-bold text-slate-500">Slot Tidak Tersedia</span>
                </div>
              );
            }

            // AVAILABLE (Emerald #10B981, 6px left strip + dashed emerald border + 1-Tap Booking)
            return (
              <button
                key={slot.label}
                type="button"
                onClick={() => handleOneTapBookSlot(slot.startHour)}
                className="group p-4 rounded-2xl bg-emerald-50/75 hover:bg-emerald-50 backdrop-blur-md border border-dashed border-emerald-400 border-l-[6px] border-l-emerald-500 shadow-sm flex flex-col justify-between text-left transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md cursor-pointer space-y-2.5"
              >
                <div className="flex items-center justify-between w-full">
                  <span className="font-mono text-xs font-extrabold text-emerald-900 tabular-nums">
                    {slot.label}
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-500/15 text-emerald-800 border border-emerald-300 inline-flex items-center gap-1">
                    <CheckCircle2 className="w-2.5 h-2.5 text-emerald-600" />
                    Available
                  </span>
                </div>
                <p className="text-[11px] text-emerald-900/80 font-medium">
                  Slot bebas bentrok dan siap digunakan.
                </p>
                <div className="w-full py-1.5 px-2.5 rounded-xl bg-white/85 group-hover:bg-brand-teal group-hover:text-white text-emerald-800 font-extrabold text-[11px] flex items-center justify-center gap-1 transition-colors border border-emerald-200 group-hover:border-transparent">
                  <Plus className="w-3 h-3" />
                  <span>Pesan Jam Ini</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
