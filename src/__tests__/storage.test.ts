import { describe, it, expect, beforeEach } from 'vitest';
import { StorageService, checkIntervalOverlap } from '@/lib/storage';
import { INITIAL_USERS } from '@/lib/data';
import { Reservation, Room } from '@/types';

// Minimal in-memory Web Storage polyfill for Node Vitest environment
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

describe('StorageService & Booking Business Logic', () => {
  beforeEach(() => {
    const ls = new MemoryStorage();
    const ss = new MemoryStorage();
    (globalThis as Record<string, unknown>).window = {};
    (globalThis as Record<string, unknown>).localStorage = ls;
    (globalThis as Record<string, unknown>).sessionStorage = ss;
    StorageService.resetAll();
  });

  describe('checkIntervalOverlap', () => {
    it('detects overlapping intervals and allows adjacent non-overlapping slots', () => {
      expect(
        checkIntervalOverlap(
          '2026-12-10T09:00:00.000Z',
          '2026-12-10T11:00:00.000Z',
          '2026-12-10T10:00:00.000Z',
          '2026-12-10T12:00:00.000Z'
        )
      ).toBe(true);

      // Adjacent slot (11:00 end vs 11:00 start) should NOT overlap
      expect(
        checkIntervalOverlap(
          '2026-12-10T09:00:00.000Z',
          '2026-12-10T11:00:00.000Z',
          '2026-12-10T11:00:00.000Z',
          '2026-12-10T13:00:00.000Z'
        )
      ).toBe(false);
    });
  });

  describe('Authentication & User Provisioning', () => {
    it('logs in demo user, rejects wrong password, and registers new users', () => {
      const ok = StorageService.loginWithEmail('admin@guildspace.ac.id', 'admin123');
      expect(ok.success).toBe(true);
      expect(ok.user?.role).toBe('ADMIN');
      expect(StorageService.isAuthenticated()).toBe(true);

      const bad = StorageService.loginWithEmail('admin@guildspace.ac.id', 'salah');
      expect(bad.success).toBe(false);

      const reg = StorageService.registerUser({
        name: 'Budi Santoso',
        email: 'budi@campus.ac.id',
        password: 'password123',
        role: 'MAHASISWA',
        department: 'Teknik Elektro',
      });
      expect(reg.success).toBe(true);
      expect(StorageService.getCurrentUser().email).toBe('budi@campus.ac.id');
    });

    it('upserts authenticated Supabase Auth user cleanly', () => {
      StorageService.upsertAuthenticatedUser({
        id: 'sb-uuid-123',
        name: 'Nadia Putri',
        email: 'nadia@campus.ac.id',
        role: 'DOSEN',
        department: 'Sistem Informasi',
        authProvider: 'SUPABASE_AUTH',
      });
      expect(StorageService.isAuthenticated()).toBe(true);
      expect(StorageService.getCurrentUser().id).toBe('sb-uuid-123');
    });
  });

  describe('Room Management & Supabase Sync', () => {
    it('creates, updates, toggles status, and merges remote rooms', () => {
      const newRoom: Room = {
        id: 'room-test-1',
        name: 'Studio Kreatif Multimedia',
        building: 'Gedung Desain Lt. 3',
        floor: 3,
        capacity: 35,
        facilities: ['Green Screen', 'AC Central'],
        status: 'ACTIVE',
        openingHour: '08:00',
        closingHour: '17:00',
        imageUrl: 'https://example.com/studio.jpg',
        description: 'Ruang produksi konten kampus',
        roomType: 'LAB',
      };

      StorageService.saveRoom(newRoom);
      expect(StorageService.getRooms().some((r) => r.id === 'room-test-1')).toBe(true);

      StorageService.toggleRoomStatus('room-test-1', 'MAINTENANCE');
      const updated = StorageService.getRooms().find((r) => r.id === 'room-test-1');
      expect(updated?.status).toBe('MAINTENANCE');

      StorageService.syncRoomsFromRemote([
        { ...newRoom, status: 'ACTIVE', capacity: 50 },
      ]);
      const synced = StorageService.getRooms().find((r) => r.id === 'room-test-1');
      expect(synced?.status).toBe('ACTIVE');
      expect(synced?.capacity).toBe(50);
    });
  });

  describe('Reservations, ML Persistence, Conflict Validation & Lifecycle', () => {
    it('creates reservation with ML fields and attachment, approves, and blocks conflicts', () => {
      const admin = INITIAL_USERS[0];
      const dateStr = '2026-12-20';

      const created = StorageService.createReservation({
        userId: 'usr-mhs1',
        roomId: 'room-lab-ai',
        userName: 'Xiao Xiu',
        organization: 'HMIF',
        startTime: `${dateStr}T09:00:00.000Z`,
        endTime: `${dateStr}T11:00:00.000Z`,
        purpose: 'Workshop Machine Learning HMIF',
        participantCount: 30,
        attachmentFileName: 'surat_izin.pdf',
        attachmentUrl: 'https://storage.example/surat_izin.pdf',
        autoCategory: 'SEMINAR',
        isSpam: false,
        noShowRiskScore: 0.18,
        isHighRiskNoShow: false,
        approvalRecommendation: 'AUTO_APPROVE',
        estimatedOccupancyHours: 6.1,
        estimatedEnergyKwh: 8.4,
        mlInferredAt: '2026-12-04T00:00:00.000Z',
      });

      expect(created.success).toBe(true);
      expect(created.reservation?.autoCategory).toBe('SEMINAR');
      expect(created.reservation?.attachmentFileName).toBe('surat_izin.pdf');

      // Approve it
      const approved = StorageService.updateReservationStatus(
        created.reservation!.id,
        'APPROVED',
        admin,
        'Sesuai jadwal'
      );
      expect(approved.success).toBe(true);

      // Overlapping booking should fail
      const overlap = StorageService.createReservation({
        userId: 'usr-dosen',
        roomId: 'room-lab-ai',
        userName: 'Dr. Maya',
        organization: 'Informatika',
        startTime: `${dateStr}T10:00:00.000Z`,
        endTime: `${dateStr}T12:00:00.000Z`,
        purpose: 'Praktikum Bentrok',
        participantCount: 25,
      });
      expect(overlap.success).toBe(false);

      // Progressive Conflict Validation should suggest alternative free slots
      const alternatives = StorageService.findAlternativeSlots(
        'room-lab-ai',
        dateStr,
        120,
        '08:00',
        '17:00'
      );
      expect(alternatives.length).toBeGreaterThan(0);
      expect(alternatives.some((s) => s.startTime === '11:00' && s.endTime === '13:00')).toBe(true);

      // Smart Check-In QR -> IN_USE
      const checkIn = StorageService.checkInReservation(created.reservation!.id, admin);
      expect(checkIn.success).toBe(true);
      const checked = StorageService.getReservations().find(
        (r) => r.id === created.reservation!.id
      );
      expect(checked?.status).toBe('IN_USE');
    });

    it('requires mandatory rejection reason and preserves local ML fields on remote sync', () => {
      const admin = INITIAL_USERS[0];
      const created = StorageService.createReservation({
        userId: 'usr-mhs1',
        roomId: 'room-smart-class',
        userName: 'Xiao Xiu',
        organization: 'DPM',
        startTime: '2026-12-22T13:00:00.000Z',
        endTime: '2026-12-22T15:00:00.000Z',
        purpose: 'Rapat Koordinasi DPM',
        participantCount: 25,
        autoCategory: 'ORMAWA',
        estimatedEnergyKwh: 5.5,
        attachmentFileName: 'proposal.pdf',
      });
      expect(created.success).toBe(true);
      const id = created.reservation!.id;

      // Reject without reason must fail
      const noReason = StorageService.updateReservationStatus(id, 'REJECTED', admin, '   ');
      expect(noReason.success).toBe(false);

      // Remote sync lacking ML columns must preserve local ML & attachment metadata
      const remoteCopy: Reservation = {
        ...created.reservation!,
        autoCategory: undefined,
        estimatedEnergyKwh: undefined,
        attachmentFileName: undefined,
        status: 'APPROVED',
      };
      StorageService.syncFromRemote([remoteCopy]);

      const merged = StorageService.getReservations().find((r) => r.id === id);
      expect(merged?.status).toBe('APPROVED');
      expect(merged?.autoCategory).toBe('ORMAWA');
      expect(merged?.estimatedEnergyKwh).toBe(5.5);
      expect(merged?.attachmentFileName).toBe('proposal.pdf');
    });

    it('routes Ghost-Booking alerts exclusively to Admin without duplicates', () => {
      const admin = INITIAL_USERS[0];
      const created = StorageService.createReservation({
        userId: 'usr-mhs1',
        roomId: 'room-auditorium',
        userName: 'Mahasiswa Uji',
        organization: 'BEM',
        startTime: '2026-12-23T09:00:00.000Z',
        endTime: '2026-12-23T11:00:00.000Z',
        purpose: 'Seminar Uji Ghost Booking',
        participantCount: 50,
      });
      expect(created.success).toBe(true);
      const id = created.reservation!.id;

      StorageService.updateReservationStatus(id, 'APPROVED', admin);
      StorageService.expireGhostBooking(id, admin);
      // Repeated expire call should not generate duplicate ghost notifications
      StorageService.expireGhostBooking(id, admin);

      const mhsNotifs = StorageService.getNotifications('usr-mhs1', 'MAHASISWA');
      expect(mhsNotifs.some((n) => n.title.includes('Ghost-Booking'))).toBe(false);

      const adminNotifs = StorageService.getNotifications(admin.id, 'ADMIN');
      const matchingGhost = adminNotifs.filter(
        (n) => n.reservationId === id && n.title.includes('Ghost-Booking')
      );
      expect(matchingGhost).toHaveLength(1);
      expect(matchingGhost[0].userId).toBe('ROLE_ADMIN');
    });
  });
});
