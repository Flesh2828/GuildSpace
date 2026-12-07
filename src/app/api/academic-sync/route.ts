import { NextRequest, NextResponse } from 'next/server';

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

function getWibDateString(daysOffset = 0): string {
  const wib = new Date(Date.now() + WIB_OFFSET_MS);
  wib.setUTCDate(wib.getUTCDate() + daysOffset);
  const yyyy = wib.getUTCFullYear();
  const mm = String(wib.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(wib.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function makeIsoOffset(daysOffset: number, hour: number, minute = 0): string {
  const dateStr = getWibDateString(daysOffset);
  const hh = String(hour).padStart(2, '0');
  const mi = String(minute).padStart(2, '0');
  return new Date(`${dateStr}T${hh}:${mi}:00+07:00`).toISOString();
}

function normalizeTimeHHmm(raw: string): string {
  const [hRaw = '08', mRaw = '00'] = raw.trim().split(':');
  return `${hRaw.padStart(2, '0')}:${mRaw.padStart(2, '0')}`;
}

export async function GET() {
  const nowIso = new Date().toISOString();
  const sampleFeed = [
    {
      id: `acad-sync-1`,
      roomId: 'room-smart-class',
      startTime: makeIsoOffset(0, 8, 0),
      endTime: makeIsoOffset(0, 10, 30),
      reason: 'Kuliah Reguler: IF201 - Fundamen Sains Data (Kelas A)',
      source: 'ACADEMIC_SYNC',
      courseCode: 'IF201',
      courseName: 'Fundamen Sains Data',
      lecturer: 'Dr. Maya Anggraini, S.T., M.T.',
      semester: 'Ganjil 2026/2027',
      syncedAt: nowIso,
      createdAt: nowIso,
    },
    {
      id: `acad-sync-2`,
      roomId: 'room-lab-ai',
      startTime: makeIsoOffset(0, 13, 0),
      endTime: makeIsoOffset(0, 15, 30),
      reason: 'Praktikum Reguler: IF304 - Pembelajaran Mesin Terapan',
      source: 'ACADEMIC_SYNC',
      courseCode: 'IF304',
      courseName: 'Pembelajaran Mesin Terapan',
      lecturer: 'Dr. Xiao Xiu, M.Kom',
      semester: 'Ganjil 2026/2027',
      syncedAt: nowIso,
      createdAt: nowIso,
    },
    {
      id: `acad-sync-3`,
      roomId: 'room-smart-class',
      startTime: makeIsoOffset(1, 10, 0),
      endTime: makeIsoOffset(1, 12, 0),
      reason: 'Kuliah Reguler: IF205 - Rekayasa Perangkat Lunak',
      source: 'ACADEMIC_SYNC',
      courseCode: 'IF205',
      courseName: 'Rekayasa Perangkat Lunak',
      lecturer: 'Sarah Wijaya, S.Kom',
      semester: 'Ganjil 2026/2027',
      syncedAt: nowIso,
      createdAt: nowIso,
    },
    {
      id: `acad-sync-4`,
      roomId: 'room-auditorium',
      startTime: makeIsoOffset(2, 9, 0),
      endTime: makeIsoOffset(2, 11, 30),
      reason: 'Kuliah Umum Wajib Fakultas & Pengarahan Akademik',
      source: 'ACADEMIC_SYNC',
      courseCode: 'UNV100',
      courseName: 'Kuliah Umum Fakultas',
      lecturer: 'Wakil Dekan Bidang Akademik',
      semester: 'Ganjil 2026/2027',
      syncedAt: nowIso,
      createdAt: nowIso,
    },
  ];

  return NextResponse.json({
    provider: 'SIAKAD_SARPRAS_FEED_V1',
    syncedAt: nowIso,
    count: sampleFeed.length,
    schedules: sampleFeed,
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const csvText: string = typeof body.csv === 'string' ? body.csv : '';
    const nowIso = new Date().toISOString();

    if (!csvText.trim()) {
      return NextResponse.json(
        { success: false, error: 'Payload CSV jadwal akademik kosong.' },
        { status: 400 }
      );
    }

    // Expected CSV columns: roomId,date(YYYY-MM-DD),startHour(HH:mm),endHour(HH:mm),courseCode,courseName,lecturer
    const rows: string[] = csvText
      .split(/\r?\n/)
      .map((l: string) => l.trim())
      .filter((l: string) => Boolean(l) && !l.toLowerCase().startsWith('roomid,'));

    const parsed = rows.map((row: string, idx: number) => {
      const cols = row.split(',').map((c: string) => c.trim());
      const [roomId, dateStr, startH, endH, courseCode, courseName, lecturer] = cols;
      if (!dateStr || !startH || !endH) {
        throw new Error(`Baris ${idx + 1} tidak lengkap.`);
      }
      const startDate = new Date(`${dateStr}T${normalizeTimeHHmm(startH)}:00+07:00`);
      const endDate = new Date(`${dateStr}T${normalizeTimeHHmm(endH)}:00+07:00`);
      if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
        throw new Error(`Format tanggal/jam pada baris ${idx + 1} tidak valid.`);
      }
      if (endDate.getTime() <= startDate.getTime()) {
        throw new Error(`Jam selesai harus lebih besar dari jam mulai pada baris ${idx + 1}.`);
      }
      return {
        id: `acad-csv-${Date.now()}-${idx}`,
        roomId: roomId || 'room-smart-class',
        startTime: startDate.toISOString(),
        endTime: endDate.toISOString(),
        reason: `Kuliah Reguler: ${courseCode || 'MK'} - ${courseName || 'Perkuliahan SIAKAD'}`,
        source: 'ACADEMIC_SYNC',
        courseCode: courseCode || 'MK-SYNC',
        courseName: courseName || 'Perkuliahan Reguler',
        lecturer: lecturer || 'Tim Pengajar Fakultas',
        semester: 'Ganjil 2026/2027',
        syncedAt: nowIso,
        createdAt: nowIso,
      };
    });

    return NextResponse.json({
      success: true,
      importedCount: parsed.length,
      schedules: parsed,
    });
  } catch {
    return NextResponse.json(
      { success: false, error: 'Format CSV tidak valid. Gunakan format: roomId,YYYY-MM-DD,HH:mm,HH:mm,kodeMK,namaMK,dosen' },
      { status: 400 }
    );
  }
}
