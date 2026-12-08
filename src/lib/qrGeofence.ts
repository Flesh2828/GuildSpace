import { Reservation, Room } from '@/types';

export const QR_ROTATION_SECONDS = 30;
export const AUTO_RELEASE_GRACE_MINUTES = 15;
export const DEFAULT_CAMPUS_LAT = -7.770717;
export const DEFAULT_CAMPUS_LNG = 110.377724;
export const DEFAULT_GEOFENCE_RADIUS_METERS = 75;

function simpleHash(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).toUpperCase().padStart(8, '0');
}

export interface ReservationQrProofData {
  proofToken: string;
  qrPayload: string;
}

/**
 * Generates a compact, low-density proof QR payload (GS2|<id>|<roomId>|<proofToken>)
 * that cameras and Admin scanners can decode reliably across web and mobile.
 */
export function generateReservationProofQr(
  reservation: Pick<Reservation, 'id' | 'roomId'>
): ReservationQrProofData {
  const proofMaterial = `GUILDSPACE-PROOF-V2|${reservation.id}|${reservation.roomId}`;
  const proofToken = `GS-PROOF-${simpleHash(proofMaterial)}`;
  const qrPayload = `GS2|${reservation.id}|${reservation.roomId}|${proofToken}`;
  return { proofToken, qrPayload };
}

/**
 * Validates a static proof token embedded in a reservation's QR pass.
 */
export function verifyReservationProofToken(
  reservation: Pick<Reservation, 'id' | 'roomId'>,
  proofToken: string
): { valid: boolean; reason?: string } {
  const cleanToken = proofToken.trim().toUpperCase();
  if (!cleanToken) {
    return { valid: false, reason: 'Token bukti QR kosong.' };
  }

  const expected = generateReservationProofQr(reservation).proofToken.toUpperCase();
  if (cleanToken === expected) {
    return { valid: true };
  }

  return {
    valid: false,
    reason: 'Token bukti QR tidak cocok atau bukan QR reservasi resmi GuildSpace.',
  };
}

export interface ParsedReservationQr {
  valid: boolean;
  reservationId?: string;
  roomId?: string;
  proofToken?: string;
  dynamicToken?: string;
  source?: 'COMPACT_V2' | 'JSON_V2' | 'URL' | 'MANUAL_ID';
  error?: string;
}

/**
 * Parses QR payloads from COMPACT_V2 (`GS2|...`), JSON_V2 (Web/Flutter JSON),
 * verification URLs, or manual Reservation IDs.
 */
export function parseReservationQrPayload(rawInput: string): ParsedReservationQr {
  const trimmed = String(rawInput || '').trim();
  if (!trimmed) {
    return { valid: false, error: 'Kode QR atau ID reservasi kosong.' };
  }

  // 1. Compact format: GS2|<id>|<roomId>|<proofToken>[|<dynamicToken>]
  if (trimmed.startsWith('GS2|')) {
    const parts = trimmed.split('|');
    const reservationId = parts[1]?.trim();
    const roomId = parts[2]?.trim();
    const proofToken = parts[3]?.trim();
    const dynamicToken = parts[4]?.trim() || undefined;

    if (!reservationId || !roomId || !proofToken) {
      return {
        valid: false,
        error: 'Format QR GuildSpace (GS2) tidak lengkap.',
      };
    }

    return {
      valid: true,
      reservationId,
      roomId,
      proofToken,
      dynamicToken,
      source: 'COMPACT_V2',
    };
  }

  // 2. Legacy / Flutter JSON payload format
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      const reservationId = parsed.id ? String(parsed.id).trim() : '';
      if (!reservationId) {
        return {
          valid: false,
          error: 'Payload JSON QR tidak memiliki ID reservasi.',
        };
      }
      return {
        valid: true,
        reservationId,
        roomId: parsed.roomId ? String(parsed.roomId).trim() : undefined,
        proofToken: parsed.proofToken ? String(parsed.proofToken).trim() : undefined,
        dynamicToken: parsed.token ? String(parsed.token).trim() : undefined,
        source: 'JSON_V2',
      };
    } catch {
      return {
        valid: false,
        error: 'Format JSON pada QR tidak valid.',
      };
    }
  }

  // 3. Verification URL format
  if (/^(https?:\/\/|\/)/i.test(trimmed)) {
    try {
      const urlObj = trimmed.startsWith('/')
        ? new URL(trimmed, 'https://guildspace.local')
        : new URL(trimmed);
      const reservationId = urlObj.searchParams.get('id')?.trim() || '';
      if (!reservationId) {
        return {
          valid: false,
          error: 'URL QR tidak menyertakan parameter ID reservasi.',
        };
      }
      return {
        valid: true,
        reservationId,
        roomId: urlObj.searchParams.get('roomId')?.trim() || undefined,
        proofToken: urlObj.searchParams.get('proofToken')?.trim() || undefined,
        dynamicToken: urlObj.searchParams.get('token')?.trim() || undefined,
        source: 'URL',
      };
    } catch {
      return {
        valid: false,
        error: 'Format URL pada QR tidak valid.',
      };
    }
  }

  // 4. Manual Reservation ID (e.g. GS-101, RB-202609-001)
  if (/^[A-Z]{2,5}-[A-Z0-9-]+$/i.test(trimmed)) {
    return {
      valid: true,
      reservationId: trimmed.toUpperCase(),
      source: 'MANUAL_ID',
    };
  }

  return {
    valid: false,
    error: 'Format QR tidak dikenali sebagai bukti reservasi GuildSpace.',
  };
}

export interface DynamicQrTokenData {
  token: string;
  windowIndex: number;
  issuedAt: string;
  expiresAt: string;
  secondsRemaining: number;
  payloadJson: string;
}

/**
 * Generates a rotating time-windowed dynamic QR token (every 30 seconds)
 * to prevent remote screenshot/photo sharing cheating.
 */
export function generateDynamicQrToken(
  reservation: Pick<Reservation, 'id' | 'roomId' | 'userName' | 'startTime' | 'status'>,
  room?: Pick<Room, 'name' | 'latitude' | 'longitude' | 'geofenceRadiusMeters'>,
  nowMs: number = Date.now()
): DynamicQrTokenData {
  const windowMs = QR_ROTATION_SECONDS * 1000;
  const windowIndex = Math.floor(nowMs / windowMs);
  const windowStartMs = windowIndex * windowMs;
  const windowEndMs = (windowIndex + 1) * windowMs;
  const secondsRemaining = Math.max(1, Math.ceil((windowEndMs - nowMs) / 1000));

  const secretMaterial = `GUILDSPACE-DYN-V2|${reservation.id}|${reservation.roomId}|${windowIndex}`;
  const signature = simpleHash(secretMaterial);
  const token = `GS-DYN-${windowIndex}-${signature}`;
  const { proofToken } = generateReservationProofQr(reservation);

  const payloadJson = JSON.stringify({
    app: 'GuildSpace-SmartHub-v2',
    mode: 'DYNAMIC_GEOFENCED_QR',
    id: reservation.id,
    roomId: reservation.roomId,
    room: room?.name || reservation.roomId,
    user: reservation.userName,
    token,
    proofToken,
    window: windowIndex,
    exp: new Date(windowEndMs).toISOString(),
    geo: {
      lat: room?.latitude ?? DEFAULT_CAMPUS_LAT,
      lng: room?.longitude ?? DEFAULT_CAMPUS_LNG,
      radiusM: room?.geofenceRadiusMeters ?? DEFAULT_GEOFENCE_RADIUS_METERS,
    },
  });

  return {
    token,
    windowIndex,
    issuedAt: new Date(windowStartMs).toISOString(),
    expiresAt: new Date(windowEndMs).toISOString(),
    secondsRemaining,
    payloadJson,
  };
}

/**
 * Validates that a dynamic QR token matches the current or immediately previous 30s window.
 */
export function verifyDynamicQrToken(
  reservation: Pick<Reservation, 'id' | 'roomId' | 'userName' | 'startTime' | 'status'>,
  token: string,
  nowMs: number = Date.now()
): { valid: boolean; reason?: string } {
  const cleanToken = token.trim();
  if (!cleanToken) {
    return { valid: false, reason: 'Token QR dinamis kosong.' };
  }

  const current = generateDynamicQrToken(reservation, undefined, nowMs);
  const prev = generateDynamicQrToken(
    reservation,
    undefined,
    nowMs - QR_ROTATION_SECONDS * 1000
  );

  if (cleanToken === current.token || cleanToken === prev.token) {
    return { valid: true };
  }

  return {
    valid: false,
    reason:
      'Token QR dinamis sudah kedaluwarsa atau tidak cocok (anti-screenshot). Silakan pindai QR terbaru.',
  };
}

/**
 * Haversine distance in meters between two WGS84 coordinates.
 */
export function calculateDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000; // Earth radius in meters
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export interface GeofenceValidationResult {
  valid: boolean;
  distanceMeters: number;
  radiusMeters: number;
  message: string;
}

export function validateGeofence(
  userLat: number,
  userLng: number,
  room?: Pick<Room, 'name' | 'latitude' | 'longitude' | 'geofenceRadiusMeters'>
): GeofenceValidationResult {
  const roomLat = room?.latitude ?? DEFAULT_CAMPUS_LAT;
  const roomLng = room?.longitude ?? DEFAULT_CAMPUS_LNG;
  const radiusMeters = room?.geofenceRadiusMeters ?? DEFAULT_GEOFENCE_RADIUS_METERS;

  const distanceMeters = calculateDistanceMeters(userLat, userLng, roomLat, roomLng);
  const valid = distanceMeters <= radiusMeters;

  return {
    valid,
    distanceMeters,
    radiusMeters,
    message: valid
      ? `Lokasi terverifikasi di dalam radius ruangan (${distanceMeters}m ≤ ${radiusMeters}m).`
      : `Check-in ditolak (Anti-Cheat Geofencing): jarak Anda ${distanceMeters}m dari ${
          room?.name || 'ruangan'
        } melebihi batas radius ${radiusMeters}m.`,
  };
}

/**
 * Checks whether an APPROVED reservation has exceeded the 15-minute grace period
 * after startTime without check-in and should be auto-released.
 */
export function isEligibleForAutoRelease(
  reservation: Pick<Reservation, 'status' | 'startTime' | 'endTime' | 'checkedInAt'>,
  nowMs: number = Date.now(),
  graceMinutes: number = AUTO_RELEASE_GRACE_MINUTES
): boolean {
  if (reservation.status !== 'APPROVED' || reservation.checkedInAt) {
    return false;
  }
  const startMs = new Date(reservation.startTime).getTime();
  const endMs = new Date(reservation.endTime).getTime();
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) return false;

  const graceDeadlineMs = startMs + graceMinutes * 60 * 1000;
  return nowMs >= graceDeadlineMs && nowMs <= endMs + 24 * 60 * 60 * 1000;
}
