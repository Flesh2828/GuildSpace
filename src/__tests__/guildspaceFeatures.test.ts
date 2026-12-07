import { describe, it, expect, beforeEach } from 'vitest';
import { StorageService } from '@/lib/storage';
import { INITIAL_ROOMS, INITIAL_USERS } from '@/lib/data';
import {
  generateDynamicQrToken,
  verifyDynamicQrToken,
  calculateDistanceMeters,
  validateGeofence,
  isEligibleForAutoRelease,
} from '@/lib/qrGeofence';
import {
  computeSarprasAnalytics,
  generateSarprasCsv,
  generateSarprasExcelXml,
  generateSarprasPdfHtml,
} from '@/lib/reportExporter';

class MemoryStorage {
  private store = new Map<string, string>();
  getItem(key: string) {
    return this.store.has(key) ? this.store.get(key)! : null;
  }
  setItem(key: string, value: string) {
    this.store.set(key, String(value));
  }
  removeItem(key: string) {
    this.store.delete(key);
  }
  clear() {
    this.store.clear();
  }
}

describe('GuildSpace 6 MVP Features Suite', () => {
  beforeEach(() => {
    (globalThis as Record<string, unknown>).window = {};
    (globalThis as Record<string, unknown>).localStorage = new MemoryStorage();
    (globalThis as Record<string, unknown>).sessionStorage = new MemoryStorage();
    StorageService.resetAll();
  });

  it('1. Guild Hub: creates guild, joins by invite code, updates role, and adds agenda', () => {
    const mhs = INITIAL_USERS[2];
    const dosen = INITIAL_USERS[1];

    const created = StorageService.createGuild(
      {
        name: 'Tim Proyek Sains Data',
        category: 'TIM_PROYEK',
        description: 'Kolaborasi riset data kampus',
        whatsappGroupId: 'WA Tim Sains Data',
      },
      mhs
    );
    expect(created.success).toBe(true);
    expect(created.guild?.members).toHaveLength(1);

    const joined = StorageService.joinGuild(created.guild!.inviteCode, dosen);
    expect(joined.success).toBe(true);
    expect(joined.guild?.members).toHaveLength(2);

    const promoted = StorageService.updateGuildMemberRole(created.guild!.id, dosen.id, 'ADMIN');
    expect(promoted.success).toBe(true);

    const agenda = StorageService.addGuildAgenda(created.guild!.id, {
      title: 'Sprint Review Model No-Show',
      description: 'Evaluasi akurasi klasifikasi',
      startTime: '2026-12-22T09:00:00.000Z',
      endTime: '2026-12-22T11:00:00.000Z',
      notifyExternal: true,
      createdBy: mhs.id,
    });
    expect(agenda.success).toBe(true);
    expect(agenda.agenda?.title).toBe('Sprint Review Model No-Show');
  });

  it('2. Dynamic QR + Geofencing + 15m Auto-Release: validates rotation, radius, and timeout', () => {
    const room = INITIAL_ROOMS[0];
    const res = {
      id: 'GS-TEST-99',
      roomId: room.id,
      userName: 'Hafidz',
      startTime: '2026-12-10T09:00:00.000Z',
      endTime: '2026-12-10T11:00:00.000Z',
      status: 'APPROVED' as const,
    };

    const nowMs = new Date('2026-12-10T09:05:00.000Z').getTime();
    const qr = generateDynamicQrToken(res, room, nowMs);
    expect(qr.token).toMatch(/^GS-DYN-/);
    expect(verifyDynamicQrToken(res, qr.token, nowMs).valid).toBe(true);
    // Token 2 minutes old must be rejected (anti-screenshot)
    expect(verifyDynamicQrToken(res, qr.token, nowMs + 120_000).valid).toBe(false);

    // Geofence inside (~10m) vs outside (~420m)
    const distInside = calculateDistanceMeters(
      room.latitude!,
      room.longitude!,
      room.latitude! + 0.00008,
      room.longitude! + 0.00005
    );
    expect(distInside).toBeLessThan(20);
    expect(validateGeofence(room.latitude! + 0.00008, room.longitude! + 0.00005, room).valid).toBe(
      true
    );
    expect(validateGeofence(room.latitude! + 0.004, room.longitude! + 0.0005, room).valid).toBe(
      false
    );

    // Auto-release after 15 minutes
    const before15m = new Date('2026-12-10T09:10:00.000Z').getTime();
    const after15m = new Date('2026-12-10T09:16:00.000Z').getTime();
    expect(isEligibleForAutoRelease(res, before15m)).toBe(false);
    expect(isEligibleForAutoRelease(res, after15m)).toBe(true);
  });

  it('4. Academic Schedule Sync: blocks conflicting community bookings automatically', () => {
    StorageService.addUnavailability({
      roomId: 'room-lab-ai',
      startTime: '2026-12-25T09:00:00.000Z',
      endTime: '2026-12-25T11:00:00.000Z',
      reason: 'Kuliah Reguler: IF201 Fundamen Sains Data',
      source: 'ACADEMIC_SYNC',
      courseCode: 'IF201',
    });

    const bookingAttempt = StorageService.createReservation({
      userId: 'usr-mhs1',
      roomId: 'room-lab-ai',
      userName: 'Xiao Xiu',
      organization: 'DPM',
      startTime: '2026-12-25T09:30:00.000Z',
      endTime: '2026-12-25T10:30:00.000Z',
      purpose: 'Rapat Komunitas',
      participantCount: 20,
    });

    expect(bookingAttempt.success).toBe(false);
    expect(bookingAttempt.error).toContain('jadwal akademik/Sarpras');
  });

  it('5 & 6. Integrations & Automated Sarpras Report Export (CSV, Excel XML, PDF HTML)', () => {
    const log = StorageService.appendExternalLog({
      channel: 'DISCORD',
      eventType: 'BOOKING_APPROVED',
      recipient: '#pengumuman-ruang',
      title: 'Test Dispatch',
      payloadPreview: 'Hello Discord',
      status: 'SIMULATED',
    });
    expect(log.id).toContain('ext-log-');

    const rooms = StorageService.getRooms();
    const reservations = StorageService.getReservations();
    const logs = StorageService.getLogs();
    const unavail = StorageService.getUnavailabilities();

    const summary = computeSarprasAnalytics(rooms, reservations, unavail);
    expect(summary.documentNumber).toContain('SARPRAS/GS/');
    expect(summary.roomMetrics.length).toBe(rooms.length);

    const csv = generateSarprasCsv(rooms, reservations, unavail);
    expect(csv).toContain('LAPORAN RESMI UTILISASI RUANG');

    const excelXml = generateSarprasExcelXml(rooms, reservations, logs, unavail);
    expect(excelXml).toContain('<Workbook');
    expect(excelXml).toContain('Utilisasi_Ruang');

    const pdfHtml = generateSarprasPdfHtml(rooms, reservations, logs, unavail, 'Admin Sarpras');
    expect(pdfHtml).toContain('Kepala Bagian Sarana');
  });

  it('7. SIAKAD API uses exact WIB (UTC+7) timestamps and syncUnavailabilitiesFromRemote handles empty array', async () => {
    const { GET, POST } = await import('@/app/api/academic-sync/route');
    const getRes = await GET();
    expect(getRes.status).toBe(200);
    const getBody = await getRes.json();
    expect(getBody.schedules.map((s: { id: string }) => s.id)).toEqual([
      'acad-sync-1',
      'acad-sync-2',
      'acad-sync-3',
      'acad-sync-4',
    ]);
    // 08:00 WIB = 01:00 UTC
    const firstStartUtc = new Date(getBody.schedules[0].startTime);
    expect(firstStartUtc.getUTCHours()).toBe(1);
    expect(firstStartUtc.getUTCMinutes()).toBe(0);

    // Valid CSV import parses WIB (+07:00)
    const csvReq = {
      json: async () => ({
        csv: 'roomId,date,startHour,endHour,courseCode,courseName,lecturer\nroom-smart-class,2026-12-08,08:00,10:00,IF210,Basis Data,Dr. Maya',
      }),
    } as unknown as import('next/server').NextRequest;
    const csvRes = await POST(csvReq);
    expect(csvRes.status).toBe(200);
    const csvBody = await csvRes.json();
    expect(csvBody.schedules[0].startTime).toBe('2026-12-08T01:00:00.000Z');
    expect(csvBody.schedules[0].endTime).toBe('2026-12-08T03:00:00.000Z');

    // Invalid time range returns 400
    const badReq = {
      json: async () => ({
        csv: 'room-smart-class,2026-12-08,10:00,08:00,IF210,Basis Data,Dr. Maya',
      }),
    } as unknown as import('next/server').NextRequest;
    const badRes = await POST(badReq);
    expect(badRes.status).toBe(400);

    // Empty remote sync persists cleanly
    StorageService.syncUnavailabilitiesFromRemote([]);
    expect(StorageService.getUnavailabilities()).toEqual([]);
  });
});
