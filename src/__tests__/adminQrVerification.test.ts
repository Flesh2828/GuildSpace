import { describe, it, expect, beforeEach } from 'vitest';
import { StorageService } from '@/lib/storage';
import { INITIAL_ROOMS, INITIAL_USERS } from '@/lib/data';
import {
  generateDynamicQrToken,
  generateReservationProofQr,
  parseReservationQrPayload,
  verifyReservationProofToken,
} from '@/lib/qrGeofence';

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

describe('Admin QR Scanner Verification (Mahasiswa & Dosen)', () => {
  beforeEach(() => {
    (globalThis as Record<string, unknown>).window = {};
    (globalThis as Record<string, unknown>).localStorage = new MemoryStorage();
    (globalThis as Record<string, unknown>).sessionStorage = new MemoryStorage();
    StorageService.resetAll();
  });

  it('generates and verifies static proof QR tokens, rejecting wrong room or tampered tokens', () => {
    const reservation = { id: 'GS-QR-101', roomId: 'room-lab-ai' };
    const { proofToken, qrPayload } = generateReservationProofQr(reservation);

    expect(proofToken).toMatch(/^GS-PROOF-[A-F0-9]{8}$/);
    expect(qrPayload).toBe(`GS2|GS-QR-101|room-lab-ai|${proofToken}`);

    expect(verifyReservationProofToken(reservation, proofToken).valid).toBe(true);
    expect(verifyReservationProofToken(reservation, proofToken.toLowerCase()).valid).toBe(true);
    expect(
      verifyReservationProofToken({ id: 'GS-QR-101', roomId: 'room-auditorium' }, proofToken).valid
    ).toBe(false);
    expect(verifyReservationProofToken(reservation, 'GS-PROOF-00000000').valid).toBe(false);
    expect(verifyReservationProofToken(reservation, '').valid).toBe(false);
  });

  it('parses COMPACT_V2, JSON_V2 (Web/Flutter), URL, and MANUAL_ID QR payloads', () => {
    const sample = {
      id: 'GS-202',
      roomId: 'room-auditorium',
      userName: 'Dr. Maya Anggraini, S.T., M.T.',
      startTime: '2026-12-26T08:00:00.000Z',
      status: 'PENDING' as const,
    };
    const proof = generateReservationProofQr(sample);
    const dyn = generateDynamicQrToken(sample, INITIAL_ROOMS[0], Date.now());

    // 1. COMPACT_V2
    const pCompact = parseReservationQrPayload(proof.qrPayload);
    expect(pCompact.valid).toBe(true);
    expect(pCompact.source).toBe('COMPACT_V2');
    expect(pCompact.reservationId).toBe('GS-202');
    expect(pCompact.roomId).toBe('room-auditorium');
    expect(pCompact.proofToken).toBe(proof.proofToken);

    // 2. JSON_V2 (Web/Flutter)
    const pJson = parseReservationQrPayload(dyn.payloadJson);
    expect(pJson.valid).toBe(true);
    expect(pJson.source).toBe('JSON_V2');
    expect(pJson.reservationId).toBe('GS-202');
    expect(pJson.proofToken).toBe(proof.proofToken);
    expect(pJson.dynamicToken).toBe(dyn.token);

    // 3. URL
    const pUrl = parseReservationQrPayload(
      `https://guildspace.ac.id/checkin/verify?id=GS-202&roomId=room-auditorium&proofToken=${proof.proofToken}`
    );
    expect(pUrl.valid).toBe(true);
    expect(pUrl.source).toBe('URL');
    expect(pUrl.reservationId).toBe('GS-202');
    expect(pUrl.proofToken).toBe(proof.proofToken);

    // 4. MANUAL_ID
    const pManual = parseReservationQrPayload('gs-202');
    expect(pManual.valid).toBe(true);
    expect(pManual.source).toBe('MANUAL_ID');
    expect(pManual.reservationId).toBe('GS-202');

    // Invalid inputs
    expect(parseReservationQrPayload('').valid).toBe(false);
    expect(parseReservationQrPayload('random-invalid-text').valid).toBe(false);
    expect(parseReservationQrPayload('GS2|missing-fields').valid).toBe(false);
  });

  it('supports end-to-end Mahasiswa & Dosen PENDING -> Admin QR Scan APPROVED -> conflict block -> IN_USE', () => {
    const admin = INITIAL_USERS[0];
    const dosen = INITIAL_USERS[1];
    const mahasiswa = INITIAL_USERS[2];
    const room = INITIAL_ROOMS[1];

    // 1. Mahasiswa creates PENDING reservation
    const mhsCreate = StorageService.createReservation({
      userId: mahasiswa.id,
      roomId: room.id,
      userName: mahasiswa.name,
      organization: mahasiswa.department,
      startTime: '2026-12-27T09:00:00.000Z',
      endTime: '2026-12-27T11:00:00.000Z',
      purpose: 'Diskusi Riset Mahasiswa',
      participantCount: 15,
    });
    expect(mhsCreate.success).toBe(true);
    const mhsRes = mhsCreate.reservation!;
    expect(mhsRes.status).toBe('PENDING');

    // Overlapping PENDING reservation submitted before either is approved
    const conflictCreate = StorageService.createReservation({
      userId: dosen.id,
      roomId: room.id,
      userName: dosen.name,
      organization: dosen.department,
      startTime: '2026-12-27T10:00:00.000Z',
      endTime: '2026-12-27T12:00:00.000Z',
      purpose: 'Kuliah Pengganti Bentrok',
      participantCount: 20,
    });
    expect(conflictCreate.success).toBe(true);

    // Mahasiswa gets QR Proof while still PENDING
    const mhsProof = generateReservationProofQr(mhsRes);
    const mhsParsed = parseReservationQrPayload(mhsProof.qrPayload);
    expect(mhsParsed.valid).toBe(true);
    expect(verifyReservationProofToken(mhsRes, mhsParsed.proofToken!).valid).toBe(true);

    // Admin scans Mahasiswa QR -> automatically APPROVED
    const approveMhs = StorageService.updateReservationStatus(
      mhsRes.id,
      'APPROVED',
      admin,
      'Bukti QR Reservasi valid — otomatis disetujui melalui Scan QR Admin.'
    );
    expect(approveMhs.success).toBe(true);
    expect(
      StorageService.getReservations().find((r) => r.id === mhsRes.id)?.status
    ).toBe('APPROVED');

    // Overlapping PENDING booking must be blocked from approval when scanned
    const approveConflict = StorageService.updateReservationStatus(
      conflictCreate.reservation!.id,
      'APPROVED',
      admin,
      'Scan QR Admin'
    );
    expect(approveConflict.success).toBe(false);
    expect(approveConflict.error).toContain('bentrok jadwal');

    // Second Admin scan on Mahasiswa's APPROVED booking checks in to IN_USE
    const checkInMhs = StorageService.checkInReservation(mhsRes.id, admin, {
      dynamicQrToken: mhsProof.proofToken,
    });
    expect(checkInMhs.success).toBe(true);
    expect(
      StorageService.getReservations().find((r) => r.id === mhsRes.id)?.status
    ).toBe('IN_USE');

    // 2. Dosen creates PENDING reservation on a non-conflicting slot
    const dosenCreate = StorageService.createReservation({
      userId: dosen.id,
      roomId: room.id,
      userName: dosen.name,
      organization: dosen.department,
      startTime: '2026-12-28T13:00:00.000Z',
      endTime: '2026-12-28T15:00:00.000Z',
      purpose: 'Bimbingan Tugas Akhir Dosen',
      participantCount: 12,
    });
    expect(dosenCreate.success).toBe(true);
    const dosenRes = dosenCreate.reservation!;
    expect(dosenRes.status).toBe('PENDING');

    const dosenProof = generateReservationProofQr(dosenRes);
    const dosenParsed = parseReservationQrPayload(dosenProof.qrPayload);
    expect(dosenParsed.valid).toBe(true);
    expect(verifyReservationProofToken(dosenRes, dosenParsed.proofToken!).valid).toBe(true);

    // Admin scans Dosen QR -> automatically APPROVED
    const approveDosen = StorageService.updateReservationStatus(
      dosenRes.id,
      'APPROVED',
      admin,
      'Bukti QR Reservasi valid — otomatis disetujui melalui Scan QR Admin.'
    );
    expect(approveDosen.success).toBe(true);
    expect(
      StorageService.getReservations().find((r) => r.id === dosenRes.id)?.status
    ).toBe('APPROVED');
  });

  it('validates ADMIN_QR_VERIFY mode on /api/reservations/checkin route', async () => {
    const { POST } = await import('@/app/api/reservations/checkin/route');
    const reservation = { id: 'GS-API-1', roomId: 'room-lab-ai' };
    const { proofToken } = generateReservationProofQr(reservation);

    const okReq = new Request('http://localhost/api/reservations/checkin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'ADMIN_QR_VERIFY',
        reservation,
        proofToken,
      }),
    });
    const okRes = await POST(okReq as never);
    expect(okRes.status).toBe(200);
    const okJson = await okRes.json();
    expect(okJson.success).toBe(true);

    const badReq = new Request('http://localhost/api/reservations/checkin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'ADMIN_QR_VERIFY',
        reservation,
        proofToken: 'GS-PROOF-INVALID',
      }),
    });
    const badRes = await POST(badReq as never);
    expect(badRes.status).toBe(403);
  });
});
