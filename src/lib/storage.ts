import {
  User,
  UserRole,
  Room,
  Reservation,
  ReservationLog,
  InAppNotification,
  ReservationStatus,
  Guild,
  GuildCategory,
  GuildMemberRole,
  GuildAgenda,
  RoomUnavailability,
  IntegrationWebhookConfig,
  ExternalNotificationLog,
  ReportAutoSchedule,
} from '@/types';
import {
  INITIAL_USERS,
  INITIAL_ROOMS,
  INITIAL_RESERVATIONS,
  INITIAL_LOGS,
  INITIAL_NOTIFICATIONS,
  INITIAL_GUILDS,
  INITIAL_UNAVAILABILITIES,
  INITIAL_INTEGRATIONS,
  INITIAL_EXTERNAL_LOGS,
  INITIAL_REPORT_SCHEDULE,
} from './data';
import { isEligibleForAutoRelease } from './qrGeofence';

const STORAGE_KEYS = {
  USERS: 'guildspace_users_v2',
  ROOMS: 'guildspace_rooms_v2',
  RESERVATIONS: 'guildspace_reservations_v2',
  LOGS: 'guildspace_logs_v2',
  NOTIFICATIONS: 'guildspace_notifications_v2',
  CURRENT_USER: 'guildspace_current_user_v2',
  AUTH_SESSION: 'guildspace_auth_session_v2',
  GUILDS: 'guildspace_guilds_v1',
  UNAVAILABILITIES: 'guildspace_unavailabilities_v1',
  INTEGRATIONS: 'guildspace_integrations_v1',
  EXTERNAL_LOGS: 'guildspace_external_logs_v1',
  REPORT_SCHEDULE: 'guildspace_report_schedule_v1',
};

function safeGet<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const item = localStorage.getItem(key);
    if (!item) {
      localStorage.setItem(key, JSON.stringify(fallback));
      return fallback;
    }
    return JSON.parse(item);
  } catch (err) {
    console.error(`Error reading ${key} from localStorage:`, err);
    return fallback;
  }
}

function safeSet<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.error(`Error writing ${key} to localStorage:`, err);
  }
}

// Conflict checking algorithm
export function checkIntervalOverlap(
  start1: Date | string,
  end1: Date | string,
  start2: Date | string,
  end2: Date | string
): boolean {
  const s1 = new Date(start1).getTime();
  const e1 = new Date(end1).getTime();
  const s2 = new Date(start2).getTime();
  const e2 = new Date(end2).getTime();

  return s1 < e2 && e1 > s2;
}

export const StorageService = {
  // Reset to default sample data
  resetAll: () => {
    if (typeof window === 'undefined') return;
    localStorage.setItem(STORAGE_KEYS.USERS, JSON.stringify(INITIAL_USERS));
    localStorage.setItem(STORAGE_KEYS.ROOMS, JSON.stringify(INITIAL_ROOMS));
    localStorage.setItem(STORAGE_KEYS.RESERVATIONS, JSON.stringify(INITIAL_RESERVATIONS));
    localStorage.setItem(STORAGE_KEYS.LOGS, JSON.stringify(INITIAL_LOGS));
    localStorage.setItem(STORAGE_KEYS.NOTIFICATIONS, JSON.stringify(INITIAL_NOTIFICATIONS));
    localStorage.setItem(STORAGE_KEYS.GUILDS, JSON.stringify(INITIAL_GUILDS));
    localStorage.setItem(STORAGE_KEYS.UNAVAILABILITIES, JSON.stringify(INITIAL_UNAVAILABILITIES));
    localStorage.setItem(STORAGE_KEYS.INTEGRATIONS, JSON.stringify(INITIAL_INTEGRATIONS));
    localStorage.setItem(STORAGE_KEYS.EXTERNAL_LOGS, JSON.stringify(INITIAL_EXTERNAL_LOGS));
    localStorage.setItem(STORAGE_KEYS.REPORT_SCHEDULE, JSON.stringify(INITIAL_REPORT_SCHEDULE));
    localStorage.setItem(STORAGE_KEYS.CURRENT_USER, JSON.stringify(INITIAL_USERS[0]));
    StorageService.setAuthenticated(false);
  },

  // USERS & AUTH
  getUsers: (): User[] => safeGet(STORAGE_KEYS.USERS, INITIAL_USERS),
  getCurrentUser: (): User => safeGet(STORAGE_KEYS.CURRENT_USER, INITIAL_USERS[0]),
  setCurrentUser: (user: User) => safeSet(STORAGE_KEYS.CURRENT_USER, user),

  // SESSION
  isAuthenticated: (): boolean => {
    if (typeof window === 'undefined') return false;
    try {
      const sessionAuth = sessionStorage.getItem(STORAGE_KEYS.AUTH_SESSION);
      if (sessionAuth !== null) {
        return JSON.parse(sessionAuth) === true;
      }
    } catch {
      // ignore
    }
    return false;
  },
  setAuthenticated: (status: boolean) => {
    safeSet(STORAGE_KEYS.AUTH_SESSION, status);
    if (typeof window !== 'undefined') {
      try {
        sessionStorage.setItem(STORAGE_KEYS.AUTH_SESSION, JSON.stringify(status));
      } catch (err) {
        console.error('Error writing session auth:', err);
      }
    }
  },

  loginWithEmail: (email: string, password: string): { success: boolean; user?: User; error?: string } => {
    const users = safeGet<User[]>(STORAGE_KEYS.USERS, INITIAL_USERS);
    const user = users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());

    if (!user) {
      return { success: false, error: 'Email tidak terdaftar dalam sistem.' };
    }

    if (user.password && user.password !== password) {
      return { success: false, error: 'Kata sandi tidak sesuai. Silakan periksa kembali.' };
    }

    safeSet(STORAGE_KEYS.CURRENT_USER, user);
    StorageService.setAuthenticated(true);
    return { success: true, user };
  },

  loginWithGCP: (gcpProfile?: { name: string; email: string; avatarUrl?: string }): { success: boolean; user: User } => {
    const users = safeGet<User[]>(STORAGE_KEYS.USERS, INITIAL_USERS);
    const email = gcpProfile?.email || 'sarah.wijaya@campus.ac.id';
    let user = users.find((u) => u.email.toLowerCase() === email.toLowerCase());

    if (!user) {
      // Auto-provision user through GCP Workspace / Google Cloud SSO
      user = {
        id: `usr-gcp-${Date.now()}`,
        name: gcpProfile?.name || 'Pengguna GCP Google',
        email: email,
        role: email.includes('admin') ? 'ADMIN' : email.includes('dosen') ? 'DOSEN' : 'MAHASISWA',
        department: 'Fakultas / Unit Terintegrasi Google Cloud',
        avatarUrl: gcpProfile?.avatarUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80',
        authProvider: 'GCP_GOOGLE',
      };
      users.push(user);
      safeSet(STORAGE_KEYS.USERS, users);
    }

    safeSet(STORAGE_KEYS.CURRENT_USER, user);
    StorageService.setAuthenticated(true);
    return { success: true, user };
  },

  registerUser: (newUser: Omit<User, 'id'>): { success: boolean; user?: User; error?: string } => {
    const users = safeGet<User[]>(STORAGE_KEYS.USERS, INITIAL_USERS);
    const existing = users.find((u) => u.email.toLowerCase() === newUser.email.trim().toLowerCase());

    if (existing) {
      return { success: false, error: 'Email tersebut sudah terdaftar. Silakan login.' };
    }

    const created: User = {
      ...newUser,
      id: `usr-${Date.now()}`,
      authProvider: 'EMAIL',
    };
    users.push(created);
    safeSet(STORAGE_KEYS.USERS, users);
    safeSet(STORAGE_KEYS.CURRENT_USER, created);
    StorageService.setAuthenticated(true);

    return { success: true, user: created };
  },

  logout: () => {
    StorageService.setAuthenticated(false);
  },

  upsertAuthenticatedUser: (user: User): void => {
    const users = safeGet<User[]>(STORAGE_KEYS.USERS, INITIAL_USERS);
    const idx = users.findIndex((u) => u.email.toLowerCase() === user.email.toLowerCase());
    if (idx >= 0) {
      users[idx] = { ...users[idx], ...user };
    } else {
      users.push(user);
    }
    safeSet(STORAGE_KEYS.USERS, users);
    safeSet(STORAGE_KEYS.CURRENT_USER, user);
    StorageService.setAuthenticated(true);
  },

  // ROOMS
  getRooms: (): Room[] => safeGet(STORAGE_KEYS.ROOMS, INITIAL_ROOMS),
  syncRoomsFromRemote: (remoteRooms: Room[]): void => {
    if (typeof window === 'undefined' || remoteRooms.length === 0) return;
    const local = safeGet<Room[]>(STORAGE_KEYS.ROOMS, INITIAL_ROOMS);
    const map = new Map<string, Room>();
    local.forEach((r) => map.set(r.id, r));
    remoteRooms.forEach((r) => {
      const existing = map.get(r.id);
      map.set(r.id, {
        ...(existing || {}),
        ...r,
        facilities: r.facilities && r.facilities.length > 0 ? r.facilities : existing?.facilities || [],
        imageUrl: r.imageUrl || existing?.imageUrl || 'https://images.unsplash.com/photo-1517457373958-b7bdd4587205?auto=format&fit=crop&w=800&q=80',
      });
    });
    safeSet(STORAGE_KEYS.ROOMS, Array.from(map.values()));
  },
  saveRoom: (room: Room): void => {
    const rooms = safeGet(STORAGE_KEYS.ROOMS, INITIAL_ROOMS);
    const index = rooms.findIndex((r) => r.id === room.id);
    if (index >= 0) {
      rooms[index] = room;
    } else {
      rooms.unshift(room);
    }
    safeSet(STORAGE_KEYS.ROOMS, rooms);
  },
  toggleRoomStatus: (roomId: string, newStatus: Room['status']): void => {
    const rooms = safeGet(STORAGE_KEYS.ROOMS, INITIAL_ROOMS);
    const room = rooms.find((r) => r.id === roomId);
    if (room) {
      room.status = newStatus;
      safeSet(STORAGE_KEYS.ROOMS, rooms);
    }
  },

  // RESERVATIONS
  getReservations: (): Reservation[] => safeGet(STORAGE_KEYS.RESERVATIONS, INITIAL_RESERVATIONS),
  
  syncFromRemote: (remoteReservations: Reservation[]): void => {
    if (typeof window === 'undefined') return;
    const local = safeGet<Reservation[]>(STORAGE_KEYS.RESERVATIONS, INITIAL_RESERVATIONS);
    const map = new Map<string, Reservation>();
    local.forEach((r) => map.set(r.id, r));
    remoteReservations.forEach((r) => {
      const existing = map.get(r.id);
      if (existing) {
        map.set(r.id, {
          ...existing,
          ...r,
          notes: r.notes && r.notes.trim().length > 0 ? r.notes : existing.notes,
          attachmentUrl: r.attachmentUrl || existing.attachmentUrl,
          attachmentFileName: r.attachmentFileName || existing.attachmentFileName,
          autoCategory: r.autoCategory || existing.autoCategory,
          isSpam: r.isSpam !== undefined ? r.isSpam : existing.isSpam,
          noShowRiskScore: r.noShowRiskScore !== undefined ? r.noShowRiskScore : existing.noShowRiskScore,
          isHighRiskNoShow: r.isHighRiskNoShow !== undefined ? r.isHighRiskNoShow : existing.isHighRiskNoShow,
          approvalRecommendation: r.approvalRecommendation || existing.approvalRecommendation,
          estimatedOccupancyHours:
            r.estimatedOccupancyHours !== undefined ? r.estimatedOccupancyHours : existing.estimatedOccupancyHours,
          estimatedEnergyKwh:
            r.estimatedEnergyKwh !== undefined ? r.estimatedEnergyKwh : existing.estimatedEnergyKwh,
          mlInferredAt: r.mlInferredAt || existing.mlInferredAt,
        });
      } else {
        map.set(r.id, r);
      }
    });
    const merged = Array.from(map.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    safeSet(STORAGE_KEYS.RESERVATIONS, merged);
  },

  findAlternativeSlots: (
    roomId: string,
    dateStr: string,
    durationMinutes: number,
    openingHour: string = '08:00',
    closingHour: string = '17:00',
    maxSuggestions: number = 3
  ): { startTime: string; endTime: string }[] => {
    const safeDuration = Math.max(30, Math.min(durationMinutes, 480));
    const [openH, openM] = openingHour.split(':').map(Number);
    const [closeH, closeM] = closingHour.split(':').map(Number);
    const openTotal = (openH || 8) * 60 + (openM || 0);
    const closeTotal = (closeH || 17) * 60 + (closeM || 0);

    const suggestions: { startTime: string; endTime: string }[] = [];

    for (let cursor = openTotal; cursor + safeDuration <= closeTotal; cursor += 60) {
      const sH = String(Math.floor(cursor / 60)).padStart(2, '0');
      const sM = String(cursor % 60).padStart(2, '0');
      const endCursor = cursor + safeDuration;
      const eH = String(Math.floor(endCursor / 60)).padStart(2, '0');
      const eM = String(endCursor % 60).padStart(2, '0');

      const startIso = `${dateStr}T${sH}:${sM}:00.000Z`;
      const endIso = `${dateStr}T${eH}:${eM}:00.000Z`;
      const check = StorageService.findConflicts(roomId, startIso, endIso);
      if (!check.hasConflict) {
        suggestions.push({ startTime: `${sH}:${sM}`, endTime: `${eH}:${eM}` });
        if (suggestions.length >= maxSuggestions) break;
      }
    }

    return suggestions;
  },
  
  findConflicts: (
    roomId: string,
    startTime: string,
    endTime: string,
    excludeReservationId?: string
  ): {
    hasConflict: boolean;
    conflictingBooking?: Reservation;
    conflictingAcademicBlock?: RoomUnavailability;
  } => {
    const reservations = safeGet(STORAGE_KEYS.RESERVATIONS, INITIAL_RESERVATIONS);
    const unavailabilities = safeGet<RoomUnavailability[]>(
      STORAGE_KEYS.UNAVAILABILITIES,
      INITIAL_UNAVAILABILITIES
    );

    // 1. Check synced academic/Sarpras regular class schedule first
    const academicBlock = unavailabilities.find((u) => {
      if (u.roomId !== roomId) return false;
      return checkIntervalOverlap(startTime, endTime, u.startTime, u.endTime);
    });

    if (academicBlock) {
      return {
        hasConflict: true,
        conflictingAcademicBlock: academicBlock,
      };
    }

    // 2. Look for overlapping APPROVED / IN_USE reservations
    const conflict = reservations.find((r) => {
      if (r.roomId !== roomId) return false;
      if (excludeReservationId && r.id === excludeReservationId) return false;
      if (r.status !== 'APPROVED' && r.status !== 'IN_USE') return false;
      return checkIntervalOverlap(startTime, endTime, r.startTime, r.endTime);
    });

    return {
      hasConflict: !!conflict,
      conflictingBooking: conflict,
    };
  },

  createReservation: (data: Omit<Reservation, 'id' | 'status' | 'createdAt' | 'updatedAt'>): { success: boolean; reservation?: Reservation; error?: string } => {
    const reservations = safeGet(STORAGE_KEYS.RESERVATIONS, INITIAL_RESERVATIONS);
    const rooms = safeGet(STORAGE_KEYS.ROOMS, INITIAL_ROOMS);
    const room = rooms.find((r) => r.id === data.roomId);

    if (!room) {
      return { success: false, error: 'Ruangan tidak ditemukan.' };
    }

    if (room.status !== 'ACTIVE') {
      return { success: false, error: `Ruangan sedang berstatus ${room.status} dan tidak dapat dipesan.` };
    }

    // Capacity validation
    if (data.participantCount > room.capacity) {
      return {
        success: false,
        error: `Jumlah peserta (${data.participantCount} orang) melebihi kapasitas maksimal ruangan (${room.capacity} orang).`,
      };
    }

    // End time must be after start time
    const start = new Date(data.startTime);
    const end = new Date(data.endTime);
    if (end.getTime() <= start.getTime()) {
      return { success: false, error: 'Waktu selesai harus lebih besar dari waktu mulai.' };
    }

    // Check conflict with APPROVED bookings & Academic/Sarpras schedule blocks
    const conflictCheck = StorageService.findConflicts(data.roomId, data.startTime, data.endTime);
    if (conflictCheck.hasConflict) {
      if (conflictCheck.conflictingAcademicBlock) {
        return {
          success: false,
          error: `Jadwal bentrok dengan jadwal akademik/Sarpras tersinkronisasi: "${conflictCheck.conflictingAcademicBlock.reason}". Silakan pilih waktu lain.`,
        };
      }
      return {
        success: false,
        error: `Jadwal bentrok dengan reservasi yang telah disetujui sebelumnya: "${conflictCheck.conflictingBooking?.purpose}". Silakan pilih waktu lain.`,
      };
    }

    // Generate unique ID: GS-XXX (e.g. GS-101, GS-204)
    const now = new Date();
    const count = reservations.length + 1;
    const randomSuffix = String(100 + (count % 899));
    const newId = `GS-${randomSuffix}`;

    const newReservation: Reservation = {
      ...data,
      id: newId,
      status: 'PENDING',
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };

    reservations.unshift(newReservation);
    safeSet(STORAGE_KEYS.RESERVATIONS, reservations);

    // Notify Admins
    const notifications = safeGet(STORAGE_KEYS.NOTIFICATIONS, INITIAL_NOTIFICATIONS);
    notifications.unshift({
      id: `notif-${Date.now()}`,
      userId: 'usr-admin',
      reservationId: newReservation.id,
      title: 'Pengajuan Reservasi Baru',
      message: `${newReservation.userName} (${newReservation.organization}) mengajukan peminjaman ${room.name}.`,
      type: 'INFO',
      isRead: false,
      createdAt: now.toISOString(),
    });
    safeSet(STORAGE_KEYS.NOTIFICATIONS, notifications);

    return { success: true, reservation: newReservation };
  },

  updateReservationStatus: (
    reservationId: string,
    newStatus: ReservationStatus,
    adminUser: User,
    reason?: string
  ): { success: boolean; error?: string } => {
    const reservations = safeGet(STORAGE_KEYS.RESERVATIONS, INITIAL_RESERVATIONS);
    const resIndex = reservations.findIndex((r) => r.id === reservationId);

    if (resIndex === -1) {
      return { success: false, error: 'Reservasi tidak ditemukan.' };
    }

    const currentReservation = reservations[resIndex];

    // If approving, re-validate to ensure no race-condition collision
    if (newStatus === 'APPROVED') {
      const conflictCheck = StorageService.findConflicts(
        currentReservation.roomId,
        currentReservation.startTime,
        currentReservation.endTime,
        currentReservation.id
      );

      if (conflictCheck.hasConflict) {
        const conflictLabel =
          conflictCheck.conflictingBooking?.purpose ||
          conflictCheck.conflictingAcademicBlock?.reason ||
          'jadwal lain';
        return {
          success: false,
          error: `Gagal menyetujui: Terjadi bentrok jadwal dengan reservasi lain yang baru saja disetujui ("${conflictLabel}").`,
        };
      }
    }

    // If rejecting, reason is mandatory (PRD section 8.5)
    if (newStatus === 'REJECTED' && (!reason || reason.trim() === '')) {
      return { success: false, error: 'Penolakan reservasi wajib menyertakan alasan.' };
    }

    const prevStatus = currentReservation.status;
    currentReservation.status = newStatus;
    currentReservation.updatedAt = new Date().toISOString();
    reservations[resIndex] = currentReservation;
    safeSet(STORAGE_KEYS.RESERVATIONS, reservations);

    // Add Audit Log
    const logs = safeGet(STORAGE_KEYS.LOGS, INITIAL_LOGS);
    logs.unshift({
      id: `log-${Date.now()}`,
      reservationId: currentReservation.id,
      adminId: adminUser.id,
      adminName: adminUser.name,
      previousStatus: prevStatus,
      newStatus: newStatus,
      reason: reason || undefined,
      createdAt: new Date().toISOString(),
    });
    safeSet(STORAGE_KEYS.LOGS, logs);

    // Notify Requester
    const rooms = safeGet(STORAGE_KEYS.ROOMS, INITIAL_ROOMS);
    const room = rooms.find((r) => r.id === currentReservation.roomId);
    const notifications = safeGet(STORAGE_KEYS.NOTIFICATIONS, INITIAL_NOTIFICATIONS);

    let notifTitle = '';
    let notifType: InAppNotification['type'] = 'INFO';
    let notifMessage = '';
    let notifTargetUserId = currentReservation.userId;

    if (newStatus === 'APPROVED') {
      notifTitle = 'Reservasi Disetujui! ✅';
      notifType = 'SUCCESS';
      notifMessage = `Pengajuan ruangan ${room?.name || ''} untuk "${currentReservation.purpose}" telah disetujui.`;
    } else if (newStatus === 'IN_USE') {
      notifTitle = 'Presensi Fisik Berhasil (Aktif Digunakan) 🟢';
      notifType = 'SUCCESS';
      notifMessage = `Validasi Smart Check-in QR sukses! Ruangan ${room?.name || ''} saat ini berstatus Aktif Digunakan.`;
    } else if (newStatus === 'CANCELLED_GHOST') {
      notifTitle = 'Ghost-Booking Terdeteksi ⚠️';
      notifType = 'DANGER';
      notifTargetUserId = 'ROLE_ADMIN';
      notifMessage = `Reservasi ${currentReservation.id} (${room?.name || ''} • ${currentReservation.userName}) otomatis dilepas karena batas waktu scan 15 menit telah terlewati.`;
    } else if (newStatus === 'REJECTED') {
      notifTitle = 'Pengajuan Ditolak ❌';
      notifType = 'DANGER';
      notifMessage = `Pengajuan ${room?.name || ''} ditolak oleh Admin. Alasan: ${reason}`;
    } else if (newStatus === 'CANCELLED') {
      notifTitle = 'Reservasi Dibatalkan';
      notifType = 'WARNING';
      notifMessage = `Reservasi ${room?.name || ''} berhasil dibatalkan.`;
    }

    const isDuplicateGhostNotif =
      newStatus === 'CANCELLED_GHOST' &&
      notifications.some(
        (n) =>
          n.reservationId === currentReservation.id &&
          n.title.includes('Ghost-Booking')
      );

    if (!isDuplicateGhostNotif) {
      notifications.unshift({
        id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        userId: notifTargetUserId,
        reservationId: currentReservation.id,
        title: notifTitle,
        message: notifMessage,
        type: notifType,
        isRead: false,
        createdAt: new Date().toISOString(),
      });
      safeSet(STORAGE_KEYS.NOTIFICATIONS, notifications);
    }

    return { success: true };
  },

  checkInReservation: (
    reservationId: string,
    currentUser: User,
    verification?: {
      dynamicQrToken?: string;
      userLat?: number;
      userLng?: number;
      distanceMeters?: number;
    }
  ): { success: boolean; error?: string } => {
    const reservations = safeGet<Reservation[]>(STORAGE_KEYS.RESERVATIONS, INITIAL_RESERVATIONS);
    const idx = reservations.findIndex((r) => r.id === reservationId);
    if (idx !== -1 && verification) {
      reservations[idx] = {
        ...reservations[idx],
        checkedInAt: new Date().toISOString(),
        dynamicQrToken: verification.dynamicQrToken,
        checkInLat: verification.userLat,
        checkInLng: verification.userLng,
        checkInDistanceMeters: verification.distanceMeters,
      };
      safeSet(STORAGE_KEYS.RESERVATIONS, reservations);
    }

    const geoSuffix =
      verification?.distanceMeters != null
        ? ` Radius Geofencing terverifikasi (${verification.distanceMeters}m).`
        : '';

    return StorageService.updateReservationStatus(
      reservationId,
      'IN_USE',
      currentUser,
      `Smart Check-In QR Dinamis Terverifikasi (< 15 menit).${geoSuffix} Ruangan resmi Aktif Digunakan.`
    );
  },

  expireGhostBooking: (reservationId: string, currentUser: User): { success: boolean; error?: string } => {
    const reservations = safeGet<Reservation[]>(STORAGE_KEYS.RESERVATIONS, INITIAL_RESERVATIONS);
    const idx = reservations.findIndex((r) => r.id === reservationId);
    if (idx !== -1) {
      reservations[idx] = {
        ...reservations[idx],
        autoReleasedAt: new Date().toISOString(),
      };
      safeSet(STORAGE_KEYS.RESERVATIONS, reservations);
    }

    return StorageService.updateReservationStatus(
      reservationId,
      'CANCELLED_GHOST',
      currentUser,
      'Auto-Release (Ghost-Booking Terdeteksi): Melewati batas toleransi 15 menit tanpa QR Check-In & Geofencing.'
    );
  },

  runAutoReleaseSweep: (actor: User, nowMs: number = Date.now()): Reservation[] => {
    const reservations = safeGet<Reservation[]>(STORAGE_KEYS.RESERVATIONS, INITIAL_RESERVATIONS);
    const expired = reservations.filter((r) => isEligibleForAutoRelease(r, nowMs));
    expired.forEach((r) => {
      StorageService.expireGhostBooking(r.id, actor);
    });
    return expired;
  },

  // ==========================================
  // GUILD HUB (KOMUNITAS, ANGGOTA & AGENDA)
  // ==========================================
  getGuilds: (): Guild[] => safeGet<Guild[]>(STORAGE_KEYS.GUILDS, INITIAL_GUILDS),

  syncGuildsFromRemote: (remoteGuilds: Guild[]): void => {
    if (remoteGuilds.length === 0) return;
    const map = new Map<string, Guild>();
    INITIAL_GUILDS.forEach((g) => map.set(g.id, g));
    remoteGuilds.forEach((g) => map.set(g.id, g));
    const merged = Array.from(map.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    safeSet(STORAGE_KEYS.GUILDS, merged);
  },

  createGuild: (
    data: {
      name: string;
      category: GuildCategory;
      description: string;
      discordWebhookUrl?: string;
      whatsappGroupId?: string;
    },
    creator: User
  ): { success: boolean; guild?: Guild; error?: string } => {
    const guilds = safeGet<Guild[]>(STORAGE_KEYS.GUILDS, INITIAL_GUILDS);
    const cleanName = data.name.trim();
    if (!cleanName) return { success: false, error: 'Nama Guild wajib diisi.' };

    const now = new Date().toISOString();
    const id = `guild-${Date.now()}`;
    const prefix = cleanName.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 4) || 'GLD';
    const inviteCode = `${prefix}-${String(Math.floor(1000 + Math.random() * 9000))}`;

    const newGuild: Guild = {
      id,
      name: cleanName,
      category: data.category,
      description: data.description.trim() || 'Komunitas resmi kampus di GuildSpace.',
      inviteCode,
      discordWebhookUrl: data.discordWebhookUrl?.trim() || undefined,
      whatsappGroupId: data.whatsappGroupId?.trim() || undefined,
      createdBy: creator.id,
      createdAt: now,
      members: [
        {
          id: `gm-${Date.now()}`,
          guildId: id,
          userId: creator.id,
          userName: creator.name,
          userEmail: creator.email,
          role: 'LEADER',
          joinedAt: now,
        },
      ],
      agendas: [],
    };

    guilds.unshift(newGuild);
    safeSet(STORAGE_KEYS.GUILDS, guilds);
    return { success: true, guild: newGuild };
  },

  joinGuild: (
    guildIdOrCode: string,
    user: User
  ): { success: boolean; guild?: Guild; error?: string } => {
    const guilds = safeGet<Guild[]>(STORAGE_KEYS.GUILDS, INITIAL_GUILDS);
    const key = guildIdOrCode.trim().toLowerCase();
    const idx = guilds.findIndex(
      (g) => g.id.toLowerCase() === key || g.inviteCode.toLowerCase() === key
    );
    if (idx === -1) {
      return { success: false, error: 'Guild atau kode undangan tidak ditemukan.' };
    }

    const guild = guilds[idx];
    if (guild.members.some((m) => m.userId === user.id)) {
      return { success: false, error: `Anda sudah bergabung di ${guild.name}.` };
    }

    guild.members.push({
      id: `gm-${Date.now()}`,
      guildId: guild.id,
      userId: user.id,
      userName: user.name,
      userEmail: user.email,
      role: 'MEMBER',
      joinedAt: new Date().toISOString(),
    });
    guilds[idx] = guild;
    safeSet(STORAGE_KEYS.GUILDS, guilds);
    return { success: true, guild };
  },

  leaveGuild: (guildId: string, userId: string): { success: boolean; error?: string } => {
    const guilds = safeGet<Guild[]>(STORAGE_KEYS.GUILDS, INITIAL_GUILDS);
    const idx = guilds.findIndex((g) => g.id === guildId);
    if (idx === -1) return { success: false, error: 'Guild tidak ditemukan.' };

    const guild = guilds[idx];
    const member = guild.members.find((m) => m.userId === userId);
    if (!member) return { success: false, error: 'Anda bukan anggota Guild ini.' };
    if (member.role === 'LEADER' && guild.members.length > 1) {
      return {
        success: false,
        error: 'Ketua (Leader) harus menunjuk pengganti sebelum keluar dari Guild.',
      };
    }

    guild.members = guild.members.filter((m) => m.userId !== userId);
    guilds[idx] = guild;
    safeSet(STORAGE_KEYS.GUILDS, guilds);
    return { success: true };
  },

  updateGuildMemberRole: (
    guildId: string,
    targetUserId: string,
    newRole: GuildMemberRole
  ): { success: boolean; error?: string } => {
    const guilds = safeGet<Guild[]>(STORAGE_KEYS.GUILDS, INITIAL_GUILDS);
    const idx = guilds.findIndex((g) => g.id === guildId);
    if (idx === -1) return { success: false, error: 'Guild tidak ditemukan.' };

    const memberIdx = guilds[idx].members.findIndex((m) => m.userId === targetUserId);
    if (memberIdx === -1) return { success: false, error: 'Anggota tidak ditemukan.' };

    guilds[idx].members[memberIdx].role = newRole;
    safeSet(STORAGE_KEYS.GUILDS, guilds);
    return { success: true };
  },

  addGuildAgenda: (
    guildId: string,
    agendaData: Omit<GuildAgenda, 'id' | 'guildId' | 'createdAt'>
  ): { success: boolean; agenda?: GuildAgenda; guild?: Guild; error?: string } => {
    const guilds = safeGet<Guild[]>(STORAGE_KEYS.GUILDS, INITIAL_GUILDS);
    const idx = guilds.findIndex((g) => g.id === guildId);
    if (idx === -1) return { success: false, error: 'Guild tidak ditemukan.' };

    const newAgenda: GuildAgenda = {
      ...agendaData,
      id: `ag-${Date.now()}`,
      guildId,
      createdAt: new Date().toISOString(),
    };

    guilds[idx].agendas.unshift(newAgenda);
    safeSet(STORAGE_KEYS.GUILDS, guilds);

    // Notify all guild members in-app
    const notifications = safeGet<InAppNotification[]>(
      STORAGE_KEYS.NOTIFICATIONS,
      INITIAL_NOTIFICATIONS
    );
    guilds[idx].members.forEach((m) => {
      notifications.unshift({
        id: `notif-ag-${Date.now()}-${m.userId}`,
        userId: m.userId,
        title: `Agenda Baru: ${guilds[idx].name}`,
        message: `"${newAgenda.title}" dijadwalkan pada ${new Date(
          newAgenda.startTime
        ).toLocaleString('id-ID')}.`,
        type: 'INFO',
        isRead: false,
        createdAt: new Date().toISOString(),
      });
    });
    safeSet(STORAGE_KEYS.NOTIFICATIONS, notifications);

    return { success: true, agenda: newAgenda, guild: guilds[idx] };
  },

  linkAgendaReservation: (guildId: string, agendaId: string, reservationId: string, roomId: string) => {
    const guilds = safeGet<Guild[]>(STORAGE_KEYS.GUILDS, INITIAL_GUILDS);
    const idx = guilds.findIndex((g) => g.id === guildId);
    if (idx === -1) return;
    const agIdx = guilds[idx].agendas.findIndex((a) => a.id === agendaId);
    if (agIdx === -1) return;
    guilds[idx].agendas[agIdx].reservationId = reservationId;
    guilds[idx].agendas[agIdx].roomId = roomId;
    safeSet(STORAGE_KEYS.GUILDS, guilds);
  },

  // ==========================================
  // SINKRONISASI JADWAL AKADEMIK / SARPRAS
  // ==========================================
  getUnavailabilities: (): RoomUnavailability[] =>
    safeGet<RoomUnavailability[]>(STORAGE_KEYS.UNAVAILABILITIES, INITIAL_UNAVAILABILITIES),

  syncAcademicSchedules: (incoming: RoomUnavailability[]): RoomUnavailability[] => {
    const existing = safeGet<RoomUnavailability[]>(
      STORAGE_KEYS.UNAVAILABILITIES,
      INITIAL_UNAVAILABILITIES
    );
    const map = new Map<string, RoomUnavailability>();
    existing.forEach((u) => map.set(u.id, u));
    incoming.forEach((u) => map.set(u.id, u));
    const merged = Array.from(map.values()).sort(
      (a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
    );
    safeSet(STORAGE_KEYS.UNAVAILABILITIES, merged);
    return merged;
  },

  addUnavailability: (
    block: Omit<RoomUnavailability, 'id' | 'createdAt'>
  ): RoomUnavailability => {
    const existing = safeGet<RoomUnavailability[]>(
      STORAGE_KEYS.UNAVAILABILITIES,
      INITIAL_UNAVAILABILITIES
    );
    const created: RoomUnavailability = {
      ...block,
      id: `unavail-${Date.now()}`,
      createdAt: new Date().toISOString(),
    };
    existing.unshift(created);
    safeSet(STORAGE_KEYS.UNAVAILABILITIES, existing);
    return created;
  },

  removeUnavailability: (id: string): void => {
    const existing = safeGet<RoomUnavailability[]>(
      STORAGE_KEYS.UNAVAILABILITIES,
      INITIAL_UNAVAILABILITIES
    );
    safeSet(
      STORAGE_KEYS.UNAVAILABILITIES,
      existing.filter((u) => u.id !== id)
    );
  },

  syncUnavailabilitiesFromRemote: (blocks: RoomUnavailability[]): void => {
    safeSet(STORAGE_KEYS.UNAVAILABILITIES, blocks);
  },

  // ==========================================
  // INTEGRASI BOT WHATSAPP & DISCORD
  // ==========================================
  getIntegrations: (): IntegrationWebhookConfig[] =>
    safeGet<IntegrationWebhookConfig[]>(STORAGE_KEYS.INTEGRATIONS, INITIAL_INTEGRATIONS),

  syncIntegrationsFromRemote: (configs: IntegrationWebhookConfig[]): void => {
    if (configs.length > 0) {
      safeSet(STORAGE_KEYS.INTEGRATIONS, configs);
    }
  },

  saveIntegration: (config: IntegrationWebhookConfig): void => {
    const list = safeGet<IntegrationWebhookConfig[]>(
      STORAGE_KEYS.INTEGRATIONS,
      INITIAL_INTEGRATIONS
    );
    const idx = list.findIndex((i) => i.id === config.id);
    if (idx >= 0) {
      list[idx] = { ...config, updatedAt: new Date().toISOString() };
    } else {
      list.unshift({ ...config, updatedAt: new Date().toISOString() });
    }
    safeSet(STORAGE_KEYS.INTEGRATIONS, list);
  },

  getExternalLogs: (): ExternalNotificationLog[] =>
    safeGet<ExternalNotificationLog[]>(STORAGE_KEYS.EXTERNAL_LOGS, INITIAL_EXTERNAL_LOGS),

  syncExternalLogsFromRemote: (logs: ExternalNotificationLog[]): void => {
    if (logs.length > 0) {
      safeSet(STORAGE_KEYS.EXTERNAL_LOGS, logs.slice(0, 60));
    }
  },

  appendExternalLog: (log: Omit<ExternalNotificationLog, 'id' | 'createdAt'>): ExternalNotificationLog => {
    const logs = safeGet<ExternalNotificationLog[]>(
      STORAGE_KEYS.EXTERNAL_LOGS,
      INITIAL_EXTERNAL_LOGS
    );
    const created: ExternalNotificationLog = {
      ...log,
      id: `ext-log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    logs.unshift(created);
    safeSet(STORAGE_KEYS.EXTERNAL_LOGS, logs.slice(0, 60));
    return created;
  },

  // ==========================================
  // AUTOMATED REPORT SCHEDULE
  // ==========================================
  getReportSchedule: (): ReportAutoSchedule =>
    safeGet<ReportAutoSchedule>(STORAGE_KEYS.REPORT_SCHEDULE, INITIAL_REPORT_SCHEDULE),

  saveReportSchedule: (schedule: ReportAutoSchedule): void => {
    safeSet(STORAGE_KEYS.REPORT_SCHEDULE, schedule);
  },

  // NOTIFICATIONS
  getNotifications: (userId?: string, userRole?: UserRole): InAppNotification[] => {
    const all = safeGet(STORAGE_KEYS.NOTIFICATIONS, INITIAL_NOTIFICATIONS);
    if (!userId) return all;
    const isAdmin = userRole === 'ADMIN';
    return all.filter((n) => {
      if (isAdmin) {
        return n.userId === userId || n.userId === 'all' || n.userId === 'ROLE_ADMIN';
      }
      if (n.userId === 'ROLE_ADMIN' || n.title.includes('Ghost-Booking')) {
        return false;
      }
      return n.userId === userId || n.userId === 'all';
    });
  },

  markNotificationRead: (id: string): void => {
    const notifs = safeGet(STORAGE_KEYS.NOTIFICATIONS, INITIAL_NOTIFICATIONS);
    const target = notifs.find((n) => n.id === id);
    if (target) {
      target.isRead = true;
      safeSet(STORAGE_KEYS.NOTIFICATIONS, notifs);
    }
  },

  markAllNotificationsRead: (userId: string, userRole?: UserRole): void => {
    const notifs = safeGet(STORAGE_KEYS.NOTIFICATIONS, INITIAL_NOTIFICATIONS);
    const isAdmin = userRole === 'ADMIN';
    notifs.forEach((n) => {
      if (
        n.userId === userId ||
        n.userId === 'all' ||
        (isAdmin && n.userId === 'ROLE_ADMIN')
      ) {
        n.isRead = true;
      }
    });
    safeSet(STORAGE_KEYS.NOTIFICATIONS, notifs);
  },

  // LOGS
  getLogs: (reservationId?: string): ReservationLog[] => {
    const all = safeGet(STORAGE_KEYS.LOGS, INITIAL_LOGS);
    if (!reservationId) return all;
    return all.filter((l) => l.reservationId === reservationId);
  },
};
