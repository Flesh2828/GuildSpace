import 'dart:convert';
import 'dart:math' as math;
import '../models/reservation_model.dart';
import '../models/room_model.dart';

class DynamicQrTokenResult {
  final String token;
  final int windowIndex;
  final int secondsRemaining;
  final String payloadJson;

  DynamicQrTokenResult({
    required this.token,
    required this.windowIndex,
    required this.secondsRemaining,
    required this.payloadJson,
  });
}

class GeofenceCheckResult {
  final bool valid;
  final double distanceMeters;
  final int radiusMeters;
  final String message;

  GeofenceCheckResult({
    required this.valid,
    required this.distanceMeters,
    required this.radiusMeters,
    required this.message,
  });
}

class QrGeofenceHelper {
  static const int qrRotationSeconds = 30;
  static const int autoReleaseGraceMinutes = 15;
  static const double defaultCampusLat = -7.770717;
  static const double defaultCampusLng = 110.377724;
  static const int defaultGeofenceRadiusMeters = 75;

  static String _fnv1aHash(String input) {
    int hash = 2166136261;
    for (int i = 0; i < input.length; i++) {
      hash ^= input.codeUnitAt(i);
      hash = (hash * 16777619) & 0xFFFFFFFF;
    }
    return hash.toRadixString(16).toUpperCase().padLeft(8, '0');
  }

  /// Menghasilkan token QR dinamis yang berotasi setiap 30 detik (anti-screenshot)
  static DynamicQrTokenResult generateDynamicToken(
    ReservationModel reservation, {
    RoomModel? room,
    DateTime? now,
  }) {
    final currentTime = now ?? DateTime.now();
    final nowMs = currentTime.millisecondsSinceEpoch;
    const windowMs = qrRotationSeconds * 1000;
    final windowIndex = nowMs ~/ windowMs;
    final windowEndMs = (windowIndex + 1) * windowMs;
    final secondsRemaining = math.max(1, ((windowEndMs - nowMs) / 1000).ceil());

    final secretMaterial =
        'GUILDSPACE-DYN-V2|${reservation.id}|${reservation.roomId}|$windowIndex';
    final sig = _fnv1aHash(secretMaterial);
    final token = 'GS-DYN-$windowIndex-$sig';

    final rLat = room?.latitude ?? reservation.room?.latitude ?? defaultCampusLat;
    final rLng = room?.longitude ?? reservation.room?.longitude ?? defaultCampusLng;
    final radiusM = room?.geofenceRadiusMeters ??
        reservation.room?.geofenceRadiusMeters ??
        defaultGeofenceRadiusMeters;

    final payloadJson = jsonEncode({
      'app': 'GuildSpace-SmartHub-v2',
      'mode': 'DYNAMIC_GEOFENCED_QR',
      'id': reservation.id,
      'roomId': reservation.roomId,
      'room': room?.name ?? reservation.roomDisplayName,
      'user': reservation.userName,
      'token': token,
      'window': windowIndex,
      'exp': DateTime.fromMillisecondsSinceEpoch(windowEndMs, isUtc: true)
          .toIso8601String(),
      'geo': {
        'lat': rLat,
        'lng': rLng,
        'radiusM': radiusM,
      },
    });

    return DynamicQrTokenResult(
      token: token,
      windowIndex: windowIndex,
      secondsRemaining: secondsRemaining,
      payloadJson: payloadJson,
    );
  }

  /// Validasi token QR dinamis (mengizinkan window saat ini atau 1 window sebelumnya)
  static bool verifyDynamicToken(
    ReservationModel reservation,
    String token, {
    DateTime? now,
  }) {
    final clean = token.trim();
    if (clean.isEmpty) return false;
    final currentTime = now ?? DateTime.now();
    final current = generateDynamicToken(reservation, now: currentTime);
    final previous = generateDynamicToken(
      reservation,
      now: currentTime.subtract(const Duration(seconds: qrRotationSeconds)),
    );
    return clean == current.token || clean == previous.token;
  }

  /// Menghitung jarak Haversine (meter) antara 2 koordinat WGS84
  static double calculateDistanceMeters(
    double lat1,
    double lng1,
    double lat2,
    double lng2,
  ) {
    const double earthRadiusM = 6371000.0;
    final dLat = _toRad(lat2 - lat1);
    final dLng = _toRad(lng2 - lng1);

    final a = math.sin(dLat / 2) * math.sin(dLat / 2) +
        math.cos(_toRad(lat1)) *
            math.cos(_toRad(lat2)) *
            math.sin(dLng / 2) *
            math.sin(dLng / 2);
    final c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a));
    return (earthRadiusM * c * 10).round() / 10.0;
  }

  static double _toRad(double deg) => deg * math.pi / 180.0;

  static GeofenceCheckResult validateGeofence({
    required double userLat,
    required double userLng,
    RoomModel? room,
  }) {
    final targetLat = room?.latitude ?? defaultCampusLat;
    final targetLng = room?.longitude ?? defaultCampusLng;
    final radius = room?.geofenceRadiusMeters ?? defaultGeofenceRadiusMeters;
    final distance = calculateDistanceMeters(userLat, userLng, targetLat, targetLng);
    final valid = distance <= radius;

    return GeofenceCheckResult(
      valid: valid,
      distanceMeters: distance,
      radiusMeters: radius,
      message: valid
          ? 'Lokasi GPS terverifikasi di dalam radius ruangan (${distance}m ≤ ${radius}m).'
          : 'Check-in ditolak (Anti-Cheat Geofencing): jarak ${distance}m melebihi radius ${radius}m.',
    );
  }

  static bool isEligibleForAutoRelease(
    ReservationModel reservation, {
    DateTime? now,
    int graceMinutes = autoReleaseGraceMinutes,
  }) {
    if (reservation.status.toUpperCase() != 'APPROVED' ||
        reservation.checkedInAt != null) {
      return false;
    }
    final checkTime = now ?? DateTime.now();
    final deadline = reservation.startTime.add(Duration(minutes: graceMinutes));
    return !checkTime.isBefore(deadline) &&
        checkTime.isBefore(reservation.endTime.add(const Duration(hours: 24)));
  }
}
