export interface AiRoomCandidate {
  id: string;
  name: string;
  building: string;
  capacity: number;
  facilities: string[];
  status?: string;
  openingHour?: string;
  closingHour?: string;
}

export interface AiSmartBookingResult {
  roomId: string | null;
  roomName: string | null;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  participantCount: number;
  purpose: string;
  additionalFacilities: string;
  reasoning: string;
  model: string;
}

export function buildSmartBookingPrompt(
  userPrompt: string,
  rooms: AiRoomCandidate[],
  todayDateIso: string
): string {
  const activeRooms = rooms
    .filter((r) => !r.status || r.status.toUpperCase() === 'ACTIVE')
    .map((r) => ({
      id: r.id,
      name: r.name,
      building: r.building,
      capacity: r.capacity,
      facilities: r.facilities,
      hours: `${r.openingHour || '08:00'}-${r.closingHour || '17:00'}`,
    }));

  return [
    'Anda adalah AI Smart Booking Assistant untuk platform kampus GuildSpace.',
    `Tanggal hari ini (WIB): ${todayDateIso}.`,
    'Tugas Anda adalah mengekstrak kebutuhan reservasi ruangan dari kalimat bahasa alami pengguna, lalu merekomendasikan 1 ruangan terbaik dari daftar katalog yang tersedia.',
    '',
    'Daftar ruangan tersedia (JSON):',
    JSON.stringify(activeRooms),
    '',
    `Permintaan pengguna: "${userPrompt.trim()}"`,
    '',
    'Balas HANYA dalam format JSON valid tanpa markdown fence dengan struktur persis berikut:',
    '{',
    '  "roomId": "id ruangan terbaik dari daftar atau null jika daftar kosong",',
    '  "date": "YYYY-MM-DD (hitung relatif dari tanggal hari ini jika user menyebut besok/lusa/hari ini)",',
    '  "startTime": "HH:mm (format 24 jam, misal 14:00, default 09:00 jika tidak disebut)",',
    '  "endTime": "HH:mm (format 24 jam, harus setelah startTime, default 2 jam setelah startTime)",',
    '  "participantCount": 20,',
    '  "purpose": "Judul/tujuan kegiatan yang rapi dan jelas dalam Bahasa Indonesia",',
    '  "additionalFacilities": "Fasilitas tambahan yang diminta dipisahkan koma, atau string kosong",',
    '  "reasoning": "Alasan singkat (1-2 kalimat Bahasa Indonesia) mengapa ruangan dan jadwal ini direkomendasikan"',
    '}',
  ].join('\n');
}

function isValidDateString(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function isValidTimeString(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function addTwoHours(timeStr: string): string {
  const [h, m] = timeStr.split(':').map(Number);
  const nextH = Math.min(21, h + 2);
  return `${String(nextH).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function extractJsonFromModelText(rawText: string): Record<string, unknown> {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
    }
    throw new Error('Respons AI tidak mengandung JSON yang valid.');
  }
}

export function sanitizeSmartBookingResult(
  raw: Record<string, unknown>,
  rooms: AiRoomCandidate[],
  fallbackDateIso: string,
  originalPrompt: string,
  modelName: string
): AiSmartBookingResult {
  const activeRooms = rooms.filter((r) => !r.status || r.status.toUpperCase() === 'ACTIVE');

  const rawParticipants = Number(raw.participantCount);
  const participantCount =
    Number.isFinite(rawParticipants) && rawParticipants >= 1
      ? Math.min(1000, Math.round(rawParticipants))
      : 20;

  let matchedRoom =
    typeof raw.roomId === 'string'
      ? activeRooms.find((r) => r.id === raw.roomId) ||
        activeRooms.find((r) => r.name.toLowerCase() === raw.roomId?.toString().toLowerCase())
      : undefined;

  if (!matchedRoom && activeRooms.length > 0) {
    // Pilih ruangan aktif terkecil yang masih muat menampung participantCount
    const fitting = [...activeRooms]
      .filter((r) => r.capacity >= participantCount)
      .sort((a, b) => a.capacity - b.capacity);
    matchedRoom = fitting[0] || activeRooms[0];
  }

  const rawDate = typeof raw.date === 'string' ? raw.date.trim() : '';
  const date = isValidDateString(rawDate) ? rawDate : fallbackDateIso;

  const rawStart = typeof raw.startTime === 'string' ? raw.startTime.trim() : '';
  const startTime = isValidTimeString(rawStart) ? rawStart : '09:00';

  const rawEnd = typeof raw.endTime === 'string' ? raw.endTime.trim() : '';
  let endTime = isValidTimeString(rawEnd) ? rawEnd : addTwoHours(startTime);
  if (endTime <= startTime) {
    endTime = addTwoHours(startTime);
  }

  const purpose =
    typeof raw.purpose === 'string' && raw.purpose.trim().length >= 3
      ? raw.purpose.trim()
      : originalPrompt.trim().slice(0, 120);

  const additionalFacilities =
    typeof raw.additionalFacilities === 'string' ? raw.additionalFacilities.trim() : '';

  const reasoning =
    typeof raw.reasoning === 'string' && raw.reasoning.trim().length > 0
      ? raw.reasoning.trim()
      : matchedRoom
      ? `Direkomendasikan ${matchedRoom.name} (kapasitas ${matchedRoom.capacity} orang) sesuai kebutuhan ${participantCount} peserta.`
      : 'Parameter jadwal berhasil diekstrak dari kalimat permintaan Anda.';

  return {
    roomId: matchedRoom?.id ?? null,
    roomName: matchedRoom?.name ?? null,
    date,
    startTime,
    endTime,
    participantCount,
    purpose,
    additionalFacilities,
    reasoning,
    model: modelName,
  };
}
