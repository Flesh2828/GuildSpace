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

  const payloadJson = JSON.stringify({
    app: 'GuildSpace-SmartHub-v2',
    mode: 'DYNAMIC_GEOFENCED_QR',
    id: reservation.id,
    roomId: reservation.roomId,
    room: room?.name || reservation.roomId,
    user: reservation.userName,
    token,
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
