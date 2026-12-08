'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useApp } from '@/context/AppContext';
import { StorageService } from '@/lib/storage';
import {
  evaluateGuildSpaceMl,
  evaluateGuildSpaceMlAsync,
  extractMlReservationFields,
  GuildSpaceMlBundle,
} from '@/lib/mlEngine';
import {
  MlSmartApprovalBadge,
  MlEnergyOccupancyCard,
  MlNoShowBanner,
} from '@/components/MlWidgets';
import {
  Calendar,
  Clock,
  Building,
  Users,
  FileText,
  CheckCircle2,
  AlertTriangle,
  Send,
  UploadCloud,
  Paperclip,
  X,
  Sparkles,
  MapPin,
  Wand2,
  Loader2,
} from 'lucide-react';
import { AiSmartBookingResult } from '@/lib/aiSmartBooking';

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

function getWibDateString(daysOffset = 0): string {
  const wib = new Date(Date.now() + WIB_OFFSET_MS);
  wib.setUTCDate(wib.getUTCDate() + daysOffset);
  const yyyy = wib.getUTCFullYear();
  const mm = String(wib.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(wib.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function getRealtimeDefaultSlot(): { date: string; startTime: string; endTime: string } {
  const wibNow = new Date(Date.now() + WIB_OFFSET_MS);
  const wibHour = wibNow.getUTCHours();
  if (wibHour < 17) {
    const startH = Math.max(8, wibHour + 1);
    const endH = Math.min(startH + 2, 18);
    return {
      date: getWibDateString(0),
      startTime: `${String(startH).padStart(2, '0')}:00`,
      endTime: `${String(endH).padStart(2, '0')}:00`,
    };
  }
  return {
    date: getWibDateString(1),
    startTime: '08:00',
    endTime: '10:00',
  };
}

export const ReservationFormView = () => {
  const {
    currentUser,
    rooms,
    reservations,
    selectedRoomForBooking,
    setSelectedRoomForBooking,
    bookingSlotPrefill,
    setBookingSlotPrefill,
    uploadBookingDocument,
    createReservation,
    setAutoOpenQrReservationId,
    setActiveTab,
    addToast,
  } = useApp();

  const [roomId, setRoomId] = useState<string>(
    selectedRoomForBooking?.id || rooms.find((r) => r.status === 'ACTIVE')?.id || rooms[0]?.id || ''
  );

  const defaultRealtimeSlot = useMemo(() => getRealtimeDefaultSlot(), []);
  const [userName, setUserName] = useState(currentUser.name || '');
  const [organization, setOrganization] = useState(currentUser.department || '');
  const [date, setDate] = useState(() => bookingSlotPrefill?.date || defaultRealtimeSlot.date);
  const [startTime, setStartTime] = useState(
    bookingSlotPrefill?.startTime || defaultRealtimeSlot.startTime
  );
  const [endTime, setEndTime] = useState(
    bookingSlotPrefill?.endTime || defaultRealtimeSlot.endTime
  );
  const [participantCount, setParticipantCount] = useState<number>(30);
  const [purpose, setPurpose] = useState(bookingSlotPrefill?.purpose || '');
  const [linkedGuildId, setLinkedGuildId] = useState<string | undefined>(bookingSlotPrefill?.guildId);
  const [linkedAgendaId, setLinkedAgendaId] = useState<string | undefined>(bookingSlotPrefill?.agendaId);
  const [additionalFacilities, setAdditionalFacilities] = useState('');
  const [notes, setNotes] = useState('');

  // Document attachment state (Supabase Storage parity with Flutter file_picker)
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [attachedFile, setAttachedFile] = useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // AI Smart Booking Assistant (Google Gemini API)
  const [aiPrompt, setAiPrompt] = useState('');
  const [isAiParsing, setIsAiParsing] = useState(false);
  const [aiSuggestion, setAiSuggestion] = useState<AiSmartBookingResult | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  const handleAiSmartParse = async (customPrompt?: string) => {
    const query = (customPrompt ?? aiPrompt).trim();
    if (query.length < 5) {
      setAiError('Ketik minimal 5 karakter (contoh: "Rapat 20 orang besok jam 14:00 butuh proyektor").');
      return;
    }
    if (customPrompt) setAiPrompt(customPrompt);

    setIsAiParsing(true);
    setAiError(null);
    try {
      const todayIso = getWibDateString(0);
      const res = await fetch('/api/ai/smart-booking', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: query,
          todayIso,
          rooms: rooms.map((r) => ({
            id: r.id,
            name: r.name,
            building: r.building,
            capacity: r.capacity,
            facilities: r.facilities,
            status: r.status,
            openingHour: r.openingHour,
            closingHour: r.closingHour,
          })),
        }),
      });

      const json = (await res.json()) as {
        success?: boolean;
        data?: AiSmartBookingResult;
        error?: string;
      };

      if (!res.ok || !json.success || !json.data) {
        const msg = json.error || 'Gagal memproses permintaan dengan Gemini AI.';
        setAiError(msg);
        addToast(msg, 'error');
        return;
      }

      const parsed = json.data;
      if (parsed.roomId) setRoomId(parsed.roomId);
      setDate(parsed.date);
      setStartTime(parsed.startTime);
      setEndTime(parsed.endTime);
      setParticipantCount(parsed.participantCount);
      setPurpose(parsed.purpose);
      if (parsed.additionalFacilities) {
        setAdditionalFacilities(parsed.additionalFacilities);
      }
      setAiSuggestion(parsed);
      addToast(
        `Gemini AI berhasil mengisi formulir otomatis (${parsed.roomName || 'Ruangan terbaik'})!`,
        'success'
      );
    } catch {
      const msg = 'Koneksi ke endpoint Gemini AI gagal. Periksa jaringan Anda.';
      setAiError(msg);
      addToast(msg, 'error');
    } finally {
      setIsAiParsing(false);
    }
  };

  // Sync user & prefilled room/slot
  useEffect(() => {
    setUserName(currentUser.name);
    setOrganization(currentUser.department);
  }, [currentUser]);

  useEffect(() => {
    if (selectedRoomForBooking) {
      setRoomId(selectedRoomForBooking.id);
    }
  }, [selectedRoomForBooking]);

  useEffect(() => {
    if (bookingSlotPrefill) {
      setDate(bookingSlotPrefill.date);
      setStartTime(bookingSlotPrefill.startTime);
      setEndTime(bookingSlotPrefill.endTime);
      if (bookingSlotPrefill.purpose) setPurpose(bookingSlotPrefill.purpose);
      if (bookingSlotPrefill.organization) setOrganization(bookingSlotPrefill.organization);
      if (bookingSlotPrefill.guildId) setLinkedGuildId(bookingSlotPrefill.guildId);
      if (bookingSlotPrefill.agendaId) setLinkedAgendaId(bookingSlotPrefill.agendaId);
      setBookingSlotPrefill(null);
    }
  }, [bookingSlotPrefill, setBookingSlotPrefill]);

  const selectedRoom = useMemo(() => {
    return rooms.find((r) => r.id === roomId) || rooms[0];
  }, [rooms, roomId]);

  const pastNoShowCount = useMemo(() => {
    return reservations.filter(
      (r) => r.userId === currentUser.id && r.status === 'CANCELLED_GHOST'
    ).length;
  }, [reservations, currentUser.id]);

  const durationMinutes = useMemo(() => {
    try {
      const [sH, sM] = startTime.split(':').map(Number);
      const [eH, eM] = endTime.split(':').map(Number);
      const diff = eH * 60 + eM - (sH * 60 + sM);
      return diff > 0 ? diff : 60;
    } catch {
      return 120;
    }
  }, [startTime, endTime]);

  const durationHours = Number((durationMinutes / 60).toFixed(2));

  // Real-time Progressive Conflict & Capacity Validation (DESIGN.md Section 5.5)
  const validationStatus = useMemo(() => {
    if (!selectedRoom) {
      return {
        isValid: false,
        type: 'ERROR' as const,
        message: 'Pilih ruangan terlebih dahulu.',
        alternativeSlots: [] as { startTime: string; endTime: string }[],
      };
    }

    if (selectedRoom.status !== 'ACTIVE') {
      return {
        isValid: false,
        type: 'ERROR' as const,
        message: `Ruangan sedang berstatus ${selectedRoom.status} dan tidak dapat dipesan.`,
        alternativeSlots: [],
      };
    }

    if (participantCount > selectedRoom.capacity) {
      return {
        isValid: false,
        type: 'CAPACITY' as const,
        message: `Jumlah peserta (${participantCount}) melebihi daya tampung ${selectedRoom.name} (Maksimal: ${selectedRoom.capacity} orang).`,
        alternativeSlots: [],
      };
    }

    if (participantCount <= 0) {
      return {
        isValid: false,
        type: 'ERROR' as const,
        message: 'Jumlah peserta harus minimal 1 orang.',
        alternativeSlots: [],
      };
    }

    const [sH, sM] = startTime.split(':').map(Number);
    const [eH, eM] = endTime.split(':').map(Number);
    const startTotal = sH * 60 + sM;
    const endTotal = eH * 60 + eM;

    if (endTotal <= startTotal) {
      return {
        isValid: false,
        type: 'ERROR' as const,
        message: 'Waktu selesai harus lebih besar dari waktu mulai.',
        alternativeSlots: [],
      };
    }

    const [oH, oM] = selectedRoom.openingHour.split(':').map(Number);
    const [cH, cM] = selectedRoom.closingHour.split(':').map(Number);
    const roomOpenTotal = oH * 60 + oM;
    const roomCloseTotal = cH * 60 + cM;

    if (startTotal < roomOpenTotal || endTotal > roomCloseTotal) {
      return {
        isValid: false,
        type: 'OPERATIONAL' as const,
        message: `Pengajuan harus berada dalam jam operasional ruangan (${selectedRoom.openingHour} - ${selectedRoom.closingHour} WIB).`,
        alternativeSlots: StorageService.findAlternativeSlots(
          selectedRoom.id,
          date,
          Math.max(60, durationMinutes),
          selectedRoom.openingHour,
          selectedRoom.closingHour
        ),
      };
    }

    const startIso = `${date}T${startTime}:00.000Z`;
    const endIso = `${date}T${endTime}:00.000Z`;
    const conflict = StorageService.findConflicts(selectedRoom.id, startIso, endIso);

    if (conflict.hasConflict) {
      const alternatives = StorageService.findAlternativeSlots(
        selectedRoom.id,
        date,
        durationMinutes,
        selectedRoom.openingHour,
        selectedRoom.closingHour
      );
      return {
        isValid: false,
        type: 'CONFLICT' as const,
        message: conflict.conflictingAcademicBlock
          ? `Slot ${startTime} - ${endTime} terkunci jadwal kuliah SIAKAD/Sarpras: "${conflict.conflictingAcademicBlock.reason}".`
          : `Slot ${startTime} - ${endTime} bentrok dengan "${conflict.conflictingBooking?.purpose}" (${conflict.conflictingBooking?.userName}).`,
        alternativeSlots: alternatives,
      };
    }

    return {
      isValid: true,
      type: 'SUCCESS' as const,
      message: 'Jadwal dan kapasitas valid! Slot waktu tersedia dan siap diajukan.',
      alternativeSlots: [],
    };
  }, [selectedRoom, participantCount, date, startTime, endTime, durationMinutes]);

  // Synchronous local baseline + debounced async Edge Function `ml-inference` (450ms, parity with Flutter BookingMlController)
  const localMlBaseline = useMemo(
    () =>
      evaluateGuildSpaceMl({
        roomId: selectedRoom?.id,
        roomName: selectedRoom?.name,
        roomType: selectedRoom?.roomType,
        purpose,
        participantCount,
        capacity: selectedRoom?.capacity || 30,
        durationHours,
        userRole: currentUser.role,
        pastNoShowCount,
        roomFacilities: selectedRoom?.facilities || [],
        hasScheduleConflict: validationStatus.type === 'CONFLICT',
        notes,
      }),
    [
      selectedRoom,
      purpose,
      participantCount,
      durationHours,
      currentUser.role,
      pastNoShowCount,
      validationStatus.type,
      notes,
    ]
  );

  const [mlBundle, setMlBundle] = useState<GuildSpaceMlBundle>(localMlBaseline);
  const [isMlLoading, setIsMlLoading] = useState(false);

  useEffect(() => {
    setMlBundle(localMlBaseline);
    if (!purpose.trim()) {
      setIsMlLoading(false);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setIsMlLoading(true);
      try {
        const result = await evaluateGuildSpaceMlAsync({
          roomId: selectedRoom?.id,
          roomName: selectedRoom?.name,
          roomType: selectedRoom?.roomType,
          purpose,
          participantCount,
          capacity: selectedRoom?.capacity || 30,
          durationHours,
          userRole: currentUser.role,
          pastNoShowCount,
          roomFacilities: selectedRoom?.facilities || [],
          hasScheduleConflict: validationStatus.type === 'CONFLICT',
          notes,
        });
        if (!cancelled) {
          setMlBundle(result);
        }
      } finally {
        if (!cancelled) setIsMlLoading(false);
      }
    }, 450);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    localMlBaseline,
    selectedRoom,
    purpose,
    participantCount,
    durationHours,
    currentUser.role,
    pastNoShowCount,
    validationStatus.type,
    notes,
  ]);

  const mlBlockingReason = useMemo(() => {
    if (!purpose.trim()) return null;
    if (mlBundle.svm.isRoomMismatch) {
      return (
        mlBundle.svm.roomMismatchReason ||
        'Tujuan kegiatan tidak sesuai dengan fungsi ruangan yang dipilih.'
      );
    }
    if (mlBundle.naiveBayes.isSpam) {
      return mlBundle.naiveBayes.filterMessage;
    }
    return null;
  }, [purpose, mlBundle.svm.isRoomMismatch, mlBundle.svm.roomMismatchReason, mlBundle.naiveBayes.isSpam, mlBundle.naiveBayes.filterMessage]);

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      addToast('Ukuran berkas maksimal 10 MB.', 'error');
      return;
    }
    setAttachedFile(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRoom) return;
    if (!purpose.trim()) {
      addToast('Tujuan penggunaan ruangan wajib diisi!', 'error');
      return;
    }
    if (!validationStatus.isValid) {
      addToast(`Validasi gagal: ${validationStatus.message}`, 'error');
      return;
    }
    if (mlBlockingReason) {
      addToast(`Pengajuan diblokir ML: ${mlBlockingReason}`, 'error');
      return;
    }

    setIsSubmitting(true);
    try {
      let attachmentUrl: string | undefined;
      let attachmentFileName: string | undefined;

      if (attachedFile) {
        const uploaded = await uploadBookingDocument(attachedFile);
        attachmentUrl = uploaded.url;
        attachmentFileName = uploaded.fileName;
        if (!uploaded.isRemote) {
          addToast(
            'Lampiran gagal diunggah ke Cloud Storage. Pastikan migrasi SQL 20261207_booking_documents_bucket.sql sudah dijalankan di Supabase.',
            'warning'
          );
        }
      }

      const startIso = `${date}T${startTime}:00.000Z`;
      const endIso = `${date}T${endTime}:00.000Z`;
      const cleanNotes = notes.trim();

      const mlFields = extractMlReservationFields(mlBundle);

      const result = createReservation(
        {
          userId: currentUser.id,
          roomId: selectedRoom.id,
          guildId: linkedGuildId,
          userName,
          organization,
          startTime: startIso,
          endTime: endIso,
          purpose: purpose.trim(),
          participantCount,
          additionalFacilities: additionalFacilities.trim() || undefined,
          notes: cleanNotes || undefined,
          attachmentUrl,
          attachmentFileName,
          ...mlFields,
        },
        linkedGuildId && linkedAgendaId
          ? { guildId: linkedGuildId, agendaId: linkedAgendaId }
          : undefined
      );

      if (result.success) {
        setPurpose('');
        setAdditionalFacilities('');
        setNotes('');
        setAttachedFile(null);
        setSelectedRoomForBooking(null);
        setAutoOpenQrReservationId(result.reservation?.id || null);
        setActiveTab('my_bookings');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
            Formulir Pengajuan Reservasi Ruangan
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            Dilengkapi validasi bentrok progresif, unggah surat izin cloud, dan Decision Intelligence AI.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-brand-mint text-brand-tealDark text-xs font-extrabold border border-teal-200/80 self-start sm:self-auto">
          <Sparkles className="w-3.5 h-3.5" />
          Gemini AI + Edge ML + Supabase Sync
        </span>
      </div>

      {/* AI Smart Booking Assistant Card (Google Gemini API) */}
      <div className="glass-card rounded-[24px] p-5 border border-teal-200/80 bg-gradient-to-br from-teal-50/80 via-white/85 to-sky-50/70 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl btn-teal text-white flex items-center justify-center shadow-sm flex-shrink-0">
              <Wand2 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <span>AI Smart Booking Assistant</span>
                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-brand-mint text-brand-tealDark border border-teal-200">
                  Google Gemini API
                </span>
              </h2>
              <p className="text-[11px] text-slate-600">
                Ketik kebutuhan kegiatan dengan bahasa alami — Gemini AI otomatis memilih ruangan terbaik dan mengisi formulir di bawah.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={aiPrompt}
            onChange={(e) => setAiPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void handleAiSmartParse();
              }
            }}
            placeholder='Contoh: "Rapat panitia HMIF 25 orang besok jam 14:00 sampai 16:00 butuh proyektor"'
            className="flex-1 px-4 py-2.5 text-xs rounded-2xl glass-input text-slate-900 font-medium"
          />
          <button
            type="button"
            disabled={isAiParsing}
            onClick={() => void handleAiSmartParse()}
            className="px-4 py-2.5 rounded-2xl btn-teal text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-70"
          >
            {isAiParsing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Menganalisis...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>Isi Otomatis AI</span>
              </>
            )}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span className="text-slate-500 font-semibold">Coba cepat:</span>
          <button
            type="button"
            onClick={() =>
              void handleAiSmartParse(
                'Rapat koordinasi BEM 25 orang besok jam 14:00 sampai 16:00 butuh proyektor dan AC'
              )
            }
            className="px-2.5 py-1 rounded-full glass-pill text-slate-700 hover:text-brand-tealDark hover:bg-white font-semibold transition-colors"
          >
            &ldquo;Rapat BEM 25 org besok 14:00-16:00&rdquo;
          </button>
          <button
            type="button"
            onClick={() =>
              void handleAiSmartParse(
                'Workshop Machine Learning 35 mahasiswa lusa jam 09:00 sampai 12:00 butuh komputer lab'
              )
            }
            className="px-2.5 py-1 rounded-full glass-pill text-slate-700 hover:text-brand-tealDark hover:bg-white font-semibold transition-colors"
          >
            &ldquo;Workshop ML 35 org di Lab lusa pagi&rdquo;
          </button>
        </div>

        {aiError && (
          <div className="p-3 rounded-2xl bg-rose-50/90 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
            <span>{aiError}</span>
          </div>
        )}

        {aiSuggestion && !aiError && (
          <div className="p-3.5 rounded-2xl bg-emerald-50/85 border border-emerald-200/90 text-emerald-950 text-xs flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="font-extrabold flex items-center gap-2 flex-wrap">
                <span>Rekomendasi AI Diterapkan: {aiSuggestion.roomName || 'Slot Terisi'}</span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/80 text-emerald-800 border border-emerald-200">
                  {aiSuggestion.model}
                </span>
              </div>
              <p className="text-emerald-900/90 leading-relaxed">{aiSuggestion.reasoning}</p>
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 Cols: Glass Booking Form */}
        <form onSubmit={handleSubmit} className="lg:col-span-7 space-y-5">
          {/* Selected Room Compact Glass Preview */}
          {selectedRoom && (
            <div className="glass-card rounded-[22px] p-4 flex items-center gap-4 border-l-4 border-l-brand-teal">
              <img
                src={selectedRoom.imageUrl}
                alt={selectedRoom.name}
                className="w-16 h-16 rounded-2xl object-cover flex-shrink-0 shadow-sm"
              />
              <div className="min-w-0 flex-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-brand-tealDark flex items-center gap-1">
                  <MapPin className="w-3 h-3" />
                  {selectedRoom.building} • Lt. {selectedRoom.floor}
                </span>
                <h3 className="text-sm font-extrabold text-slate-900 truncate">
                  {selectedRoom.name}
                </h3>
                <p className="text-[11px] font-mono text-slate-600 tabular-nums mt-0.5">
                  Kapasitas Maks: {selectedRoom.capacity} Kursi • {selectedRoom.openingHour} -{' '}
                  {selectedRoom.closingHour} WIB
                </p>
              </div>
            </div>
          )}

          {/* Main Form Glass Container */}
          <div className="glass-card rounded-[24px] p-5 sm:p-6 space-y-5">
            {/* Room Picker */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <Building className="w-3.5 h-3.5 text-brand-teal" />
                Pilih Ruangan *
              </label>
              <select
                value={roomId}
                onChange={(e) => setRoomId(e.target.value)}
                className="w-full px-3.5 py-2.5 text-xs font-bold rounded-2xl glass-input text-slate-900"
              >
                {rooms.map((r) => (
                  <option key={r.id} value={r.id} disabled={r.status !== 'ACTIVE'}>
                    {r.name} — {r.building} (Maks {r.capacity} org)
                    {r.status !== 'ACTIVE' ? ` [${r.status}]` : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* Identity */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">Nama Penanggung Jawab *</label>
                <input
                  type="text"
                  required
                  value={userName}
                  onChange={(e) => setUserName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs rounded-2xl glass-input text-slate-900 font-medium"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">
                  Organisasi / Unit / Prodi *
                </label>
                <input
                  type="text"
                  required
                  value={organization}
                  onChange={(e) => setOrganization(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs rounded-2xl glass-input text-slate-900 font-medium"
                />
              </div>
            </div>

            {/* Schedule */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-brand-teal" />
                  Tanggal *
                </label>
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full px-3 py-2.5 text-xs font-mono font-bold rounded-2xl glass-input text-slate-900"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-brand-teal" />
                  Jam Mulai *
                </label>
                <input
                  type="time"
                  required
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full px-3 py-2.5 text-xs font-mono font-bold rounded-2xl glass-input text-slate-900"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-brand-teal" />
                  Jam Selesai *
                </label>
                <input
                  type="time"
                  required
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full px-3 py-2.5 text-xs font-mono font-bold rounded-2xl glass-input text-slate-900"
                />
              </div>
            </div>

            {/* Progressive Conflict Validation Banner (DESIGN.md Section 5.5) */}
            <div
              className={`p-4 rounded-2xl border-l-[6px] text-xs space-y-2.5 transition-all ${
                validationStatus.isValid
                  ? 'bg-emerald-50/85 border border-emerald-200 border-l-emerald-500 text-emerald-900'
                  : validationStatus.type === 'CONFLICT'
                  ? 'bg-rose-50/90 border border-rose-200 border-l-rose-600 text-rose-900'
                  : 'bg-amber-50/90 border border-amber-200 border-l-amber-600 text-amber-950'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {validationStatus.isValid ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 flex-shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-rose-600 mt-0.5 flex-shrink-0" />
                )}
                <div>
                  <p className="font-extrabold">
                    {validationStatus.isValid
                      ? 'Validasi Slot Berhasil'
                      : validationStatus.type === 'CONFLICT'
                      ? 'Interval Bentrok Terdeteksi'
                      : 'Periksa Parameter Pengajuan'}
                  </p>
                  <p className="text-[11px] leading-relaxed mt-0.5">{validationStatus.message}</p>
                </div>
              </div>

              {/* 1-Tap Alternative Slot Suggestions */}
              {validationStatus.alternativeSlots.length > 0 && (
                <div className="pt-1 space-y-1.5">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-600 block">
                    Saran Slot Alternatif Terdekat (1-Klik Pilih):
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {validationStatus.alternativeSlots.map((slot) => (
                      <button
                        key={`${slot.startTime}-${slot.endTime}`}
                        type="button"
                        onClick={() => {
                          setStartTime(slot.startTime);
                          setEndTime(slot.endTime);
                        }}
                        className="px-3 py-1.5 rounded-xl bg-white hover:bg-emerald-600 hover:text-white text-emerald-800 border border-emerald-300 font-mono font-bold text-[11px] transition-colors shadow-sm"
                      >
                        ✓ {slot.startTime} - {slot.endTime} (Tersedia)
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Participants & Purpose */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-brand-teal" />
                  Jumlah Peserta *
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={participantCount}
                  onChange={(e) => setParticipantCount(parseInt(e.target.value, 10) || 1)}
                  className="w-full px-3.5 py-2.5 text-xs font-mono font-bold rounded-2xl glass-input text-slate-900"
                />
                {selectedRoom && (
                  <p className="text-[10px] text-slate-500 font-mono">
                    Rasio isi: {Math.round((participantCount / selectedRoom.capacity) * 100)}% dari{' '}
                    {selectedRoom.capacity}
                  </p>
                )}
              </div>

              <div className="sm:col-span-2 space-y-1.5">
                <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-brand-teal" />
                  Tujuan / Agenda Kegiatan *
                </label>
                <textarea
                  rows={2}
                  required
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  placeholder="Contoh: Seminar Nasional Teknologi AI & Workshop Machine Learning HMIF"
                  className="w-full px-3.5 py-2.5 text-xs rounded-2xl glass-input text-slate-900"
                />
              </div>
            </div>

            {/* Additional Facilities & Notes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">
                  Fasilitas Tambahan (Opsional)
                </label>
                <input
                  type="text"
                  value={additionalFacilities}
                  onChange={(e) => setAdditionalFacilities(e.target.value)}
                  placeholder="Contoh: Tambahan 2 mic wireless, kabel HDMI 10m"
                  className="w-full px-3.5 py-2.5 text-xs rounded-2xl glass-input text-slate-900"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">
                  Catatan Khusus Admin (Opsional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Contoh: Akses masuk 15 menit lebih awal untuk gladi"
                  className="w-full px-3.5 py-2.5 text-xs rounded-2xl glass-input text-slate-900"
                />
              </div>
            </div>

            {/* Document Attachment Uploader (Supabase Storage parity with Flutter file_picker) */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <Paperclip className="w-3.5 h-3.5 text-brand-teal" />
                Lampiran Surat Izin / Proposal Kegiatan (Opsional • Supabase Storage)
              </label>

              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.doc,.docx,.png,.jpg,.jpeg"
                onChange={handleFileSelected}
                className="hidden"
              />

              {attachedFile ? (
                <div className="p-3.5 rounded-2xl bg-teal-50/70 border border-dashed border-brand-teal flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-brand-teal/15 text-brand-tealDark flex items-center justify-center flex-shrink-0">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 truncate">
                        {attachedFile.name}
                      </p>
                      <p className="text-[10px] font-mono text-slate-500">
                        {(attachedFile.size / 1024).toFixed(1)} KB • Siap diunggah ke bucket
                        booking-documents
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAttachedFile(null);
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                    className="p-1.5 rounded-lg hover:bg-white text-slate-500 hover:text-rose-600"
                    title="Hapus lampiran"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full p-4 rounded-2xl glass-pill border border-dashed border-teal-400/80 hover:bg-white/85 transition-colors flex flex-col items-center justify-center gap-1.5 text-center"
                >
                  <UploadCloud className="w-5 h-5 text-brand-teal" />
                  <span className="text-xs font-bold text-slate-800">
                    Pilih Berkas Surat Izin / Proposal (PDF, DOCX, JPG/PNG)
                  </span>
                  <span className="text-[10px] text-slate-500">
                    Maksimal 10 MB • Tersimpan ke Supabase Storage
                  </span>
                </button>
              )}
            </div>

            {mlBlockingReason && (
              <div className="p-3.5 rounded-2xl bg-rose-50/95 border border-rose-300 text-rose-900 text-xs flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
                <div>
                  <div className="font-extrabold">Pengajuan Ditolak Otomatis (Validasi ML)</div>
                  <p className="text-[11px] text-rose-800 mt-0.5 leading-relaxed">
                    {mlBlockingReason}
                  </p>
                </div>
              </div>
            )}

            {/* Submit Button */}
            <button
              type="submit"
              disabled={!validationStatus.isValid || Boolean(mlBlockingReason) || isSubmitting}
              className="w-full py-3.5 rounded-2xl btn-teal font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 disabled:opacity-55 disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                <span>Mengunggah &amp; Menyimpan Pengajuan...</span>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  <span>Kirim Pengajuan Reservasi &amp; Simpan Analitik ML</span>
                </>
              )}
            </button>
          </div>
        </form>

        {/* Right 5 Cols: 3 Decision Intelligence ML Glass Widgets (DESIGN.md Section 5.6) */}
        <div className="lg:col-span-5 space-y-4">
          <div className="glass-card rounded-[22px] p-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-brand-teal" />
                Decision Intelligence (4 Model ML)
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Hasil inferensi otomatis ikut disimpan ke database saat pengajuan dikirim.
              </p>
            </div>
            {isMlLoading && (
              <span className="w-4 h-4 border-2 border-brand-teal border-t-transparent rounded-full animate-spin flex-shrink-0" />
            )}
          </div>

          <MlSmartApprovalBadge bundle={mlBundle} isLoading={isMlLoading} />
          <MlEnergyOccupancyCard bundle={mlBundle} />
          <MlNoShowBanner bundle={mlBundle} />
        </div>
      </div>
    </div>
  );
};
