import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';
import 'package:http/http.dart' as http;
import 'package:supabase_flutter/supabase_flutter.dart';
import '../config/uii_directory.dart';
import '../models/room_model.dart';
import 'oauth_platform_helper.dart';
import '../models/reservation_model.dart';
import '../models/user_model.dart';
import '../models/ml_prediction_model.dart';
import '../models/guild_model.dart';
import '../models/academic_schedule_model.dart';
import '../models/integration_model.dart';
import '../utils/qr_geofence_helper.dart';
import 'mock_data.dart';

class AdminQrVerifyResult {
  final bool success;
  final String action; // 'APPROVED' | 'CHECKED_IN' | 'ALREADY_VERIFIED' | 'ERROR'
  final String message;
  final ReservationModel? reservation;
  final String? roomName;
  final String? requesterRoleLabel;

  const AdminQrVerifyResult({
    required this.success,
    required this.action,
    required this.message,
    this.reservation,
    this.roomName,
    this.requesterRoleLabel,
  });
}

class SupabaseService {
  static final SupabaseClient client = Supabase.instance.client;

  // Active user session state (Supabase Auth Google OAuth + Profiles RBAC)
  static UserModel _currentUser = UserModel(
    id: '',
    name: 'Tamu GuildSpace',
    email: '',
    role: 'MAHASISWA',
    authProvider: 'GCP_GOOGLE',
    ssoVerified: false,
  );
  static bool _isAuthenticated = false;
  static final StreamController<UserModel> _userStreamController =
      StreamController<UserModel>.broadcast();

  // In-memory cache synced with Web parity
  static List<RoomModel> _cachedRooms = List.from(SeedData.initialRooms);
  static List<ReservationModel> _cachedReservations = SeedData.getInitialReservations();
  static List<GuildModel> _cachedGuilds = SeedData.getInitialGuilds();
  static List<AcademicScheduleBlock> _cachedAcademicBlocks =
      SeedData.getInitialAcademicBlocks();
  static List<IntegrationWebhookModel> _cachedIntegrations =
      SeedData.getInitialIntegrations();
  static List<ExternalNotificationLogModel> _cachedExternalLogs =
      SeedData.getInitialExternalLogs();
  static ReportAutoScheduleModel _reportSchedule = ReportAutoScheduleModel(
    enabled: true,
    frequency: 'WEEKLY',
    format: 'PDF',
    lastExportedAt: DateTime.now().subtract(const Duration(days: 1)),
  );

  static List<RoomModel> get cachedRooms => _cachedRooms;
  static List<ReservationModel> get cachedReservations => _cachedReservations;
  static List<GuildModel> get cachedGuilds => _cachedGuilds;
  static List<AcademicScheduleBlock> get cachedAcademicBlocks => _cachedAcademicBlocks;
  static List<IntegrationWebhookModel> get cachedIntegrations => _cachedIntegrations;
  static List<ExternalNotificationLogModel> get cachedExternalLogs => _cachedExternalLogs;
  static ReportAutoScheduleModel get reportSchedule => _reportSchedule;

  static final StreamController<List<RoomModel>> _roomsStreamController =
      StreamController<List<RoomModel>>.broadcast();
  static final StreamController<List<ReservationModel>> _reservationsStreamController =
      StreamController<List<ReservationModel>>.broadcast();
  static final StreamController<List<GuildModel>> _guildsStreamController =
      StreamController<List<GuildModel>>.broadcast();

  static Stream<List<GuildModel>> get guildsStream => _guildsStreamController.stream;

  static int _pendingVerificationCount = 0;
  static final StreamController<int> _pendingVerificationCountController =
      StreamController<int>.broadcast();
  static int get pendingVerificationCount => _pendingVerificationCount;
  static Stream<int> get pendingVerificationCountStream =>
      _pendingVerificationCountController.stream;

  // ==========================================
  // AUTHENTICATION & PROFILES
  // ==========================================

  static UserModel get currentUser => _currentUser;
  static bool get isAuthenticated => _isAuthenticated;
  static Stream<UserModel> get userStream => _userStreamController.stream;

  static void setCurrentUser(UserModel user) {
    _currentUser = user;
    _isAuthenticated = user.id.isNotEmpty;
    _userStreamController.add(_currentUser);
    _notifyReservationsChanged();
  }

  /// Login nyata menggunakan Google OAuth melalui Supabase Auth
  /// (Android/iOS deep link, Desktop loopback server, atau Web origin)
  static Future<bool> signInWithGoogle() async {
    return signInWithGooglePlatform(client);
  }

  /// Sinkronisasi profil & role dari tabel public.profiles setelah sesi OAuth aktif
  static Future<UserModel?> syncCurrentUserFromSession() async {
    final profile = await getCurrentUserProfile();
    if (profile == null) {
      _isAuthenticated = false;
      return null;
    }
    _currentUser = profile;
    _isAuthenticated = true;
    _userStreamController.add(_currentUser);
    initRealtime();
    unawaited(getRooms());
    unawaited(getAllReservations());
    unawaited(syncExtrasFromSupabase());
    if (profile.isAdmin) {
      unawaited(refreshPendingVerificationCount());
    } else {
      _pendingVerificationCount = 0;
      _pendingVerificationCountController.add(0);
    }
    return profile;
  }

  static Future<int> refreshPendingVerificationCount() async {
    if (!_currentUser.isAdmin) {
      _pendingVerificationCount = 0;
      _pendingVerificationCountController.add(0);
      return 0;
    }
    try {
      final rows = await client
          .from('profiles')
          .select('id')
          .neq('role', 'admin')
          .eq('verification_status', 'PENDING');
      final count = (rows as List).length;
      _pendingVerificationCount = count;
      _pendingVerificationCountController.add(count);
      return count;
    } catch (_) {
      return _pendingVerificationCount;
    }
  }

  static Future<void> signOut() async {
    try {
      await client.auth.signOut();
    } catch (_) {}
    _currentUser = UserModel(
      id: '',
      name: 'Tamu GuildSpace',
      email: '',
      role: 'MAHASISWA',
      authProvider: 'GCP_GOOGLE',
      ssoVerified: false,
    );
    _isAuthenticated = false;
    _userStreamController.add(_currentUser);
  }

  static Future<UserModel?> getCurrentUserProfile() async {
    final sbUser = client.auth.currentUser;
    if (sbUser == null) {
      _isAuthenticated = false;
      return null;
    }

    // Retry singkat bila trigger handle_new_user baru selesai insert saat login Google pertama
    for (int attempt = 0; attempt < 3; attempt++) {
      try {
        final res = await client
            .from('profiles')
            .select()
            .eq('id', sbUser.id)
            .maybeSingle()
            .timeout(const Duration(seconds: 3));

        if (res != null) {
          final profile = UserModel.fromJson(res);
          _currentUser = profile;
          _isAuthenticated = true;
          return profile;
        }
      } catch (_) {}

      if (attempt < 2) {
        await Future.delayed(const Duration(milliseconds: 350));
      }
    }

    final meta = sbUser.userMetadata ?? <String, dynamic>{};
    final metaName = (meta['full_name'] as String?) ??
        (meta['name'] as String?) ??
        sbUser.email?.split('@').first ??
        'Pengguna GuildSpace';
    final metaAvatar =
        (meta['avatar_url'] as String?) ?? (meta['picture'] as String?);

    final fallback = UserModel(
      id: sbUser.id,
      name: metaName,
      email: sbUser.email ?? '',
      role: 'MAHASISWA',
      department: 'Civitas Akademika Terverifikasi Google',
      avatarUrl: metaAvatar,
      authProvider: 'GCP_GOOGLE',
      ssoVerified: true,
    );
    _currentUser = fallback;
    _isAuthenticated = true;
    return fallback;
  }

  // ==========================================
  // ROOMS (FETCH & REALTIME STREAM)
  // ==========================================

  static Future<List<RoomModel>> getRooms() async {
    try {
      final response = await client
          .from('rooms')
          .select()
          .order('name', ascending: true)
          .timeout(const Duration(seconds: 2));

      final list = (response as List).map((e) => RoomModel.fromJson(e)).toList();
      if (list.isNotEmpty) {
        _cachedRooms = list;
        _roomsStreamController.add(_cachedRooms);
        return list;
      }
    } catch (_) {}

    // Fallback data identik dengan web jika data Supabase kosong / anon RLS / offline
    _roomsStreamController.add(_cachedRooms);
    return _cachedRooms;
  }

  static Stream<List<RoomModel>> getRoomsRealtimeStream() {
    getRooms(); // Trigger initial fetch
    return _roomsStreamController.stream;
  }

  // ==========================================
  // RESERVATIONS (FETCH, FILTER & ACTIONS)
  // ==========================================

  static bool _realtimeInitialized = false;

  static void initRealtime() {
    if (_realtimeInitialized) return;
    _realtimeInitialized = true;
    try {
      client
          .channel('public:reservations')
          .onPostgresChanges(
            event: PostgresChangeEvent.all,
            schema: 'public',
            table: 'reservations',
            callback: (payload) {
              getAllReservations();
            },
          )
          .subscribe();
      client
          .channel('public:rooms')
          .onPostgresChanges(
            event: PostgresChangeEvent.all,
            schema: 'public',
            table: 'rooms',
            callback: (payload) {
              getRooms();
            },
          )
          .subscribe();
      client
          .channel('public:guilds')
          .onPostgresChanges(
            event: PostgresChangeEvent.all,
            schema: 'public',
            table: 'guilds',
            callback: (payload) {
              getGuilds();
            },
          )
          .subscribe();
      client
          .channel('public:profiles')
          .onPostgresChanges(
            event: PostgresChangeEvent.all,
            schema: 'public',
            table: 'profiles',
            callback: (payload) {
              final updatedId = payload.newRecord['id']?.toString() ?? '';
              if (updatedId.isNotEmpty && updatedId == _currentUser.id) {
                unawaited(() async {
                  final refreshed = await getCurrentUserProfile();
                  if (refreshed != null) {
                    _currentUser = refreshed;
                    _userStreamController.add(_currentUser);
                  }
                }());
              }
              if (_currentUser.isAdmin) {
                unawaited(refreshPendingVerificationCount());
              }
            },
          )
          .subscribe();
    } catch (_) {}
  }

  static Future<List<ReservationModel>> getAllReservations() async {
    initRealtime();
    try {
      dynamic response;
      try {
        response = await client
            .from('reservations')
            .select('*, rooms(*)')
            .order('start_time', ascending: false)
            .timeout(const Duration(seconds: 2));
      } catch (_) {
        response = await client
            .from('reservations')
            .select('*')
            .order('start_time', ascending: false)
            .timeout(const Duration(seconds: 2));
      }

      final list = (response as List).map((e) {
        final res = ReservationModel.fromJson(e);
        if (res.room == null) {
          final roomMatch = _cachedRooms.firstWhere(
            (r) => r.id == res.roomId,
            orElse: () => _cachedRooms.first,
          );
          return ReservationModel(
            id: res.id,
            userId: res.userId,
            roomId: res.roomId,
            userName: res.userName,
            organization: res.organization,
            startTime: res.startTime,
            endTime: res.endTime,
            purpose: res.purpose,
            participantCount: res.participantCount,
            additionalFacilities: res.additionalFacilities,
            notes: res.notes,
            status: res.status,
            createdAt: res.createdAt,
            room: roomMatch,
          );
        }
        return res;
      }).toList();

      if (list.isNotEmpty) {
        // Merge list remote dengan _cachedReservations lokal agar pengajuan lokal tidak hilang
        final map = <String, ReservationModel>{};
        for (final r in _cachedReservations) {
          map[r.id] = r;
        }
        for (final r in list) {
          final local = map[r.id];
          if (local != null) {
            map[r.id] = r.copyWith(
              notes: (r.notes != null && r.notes!.isNotEmpty) ? r.notes : local.notes,
            );
          } else {
            map[r.id] = r;
          }
        }
        _cachedReservations = map.values.toList()
          ..sort((a, b) => b.createdAt.compareTo(a.createdAt));
        _reservationsStreamController.add(_cachedReservations);
        return _cachedReservations;
      }
    } catch (_) {}

    _reservationsStreamController.add(_cachedReservations);
    return _cachedReservations;
  }

  static Future<List<ReservationModel>> getUserReservations() async {
    final all = await getAllReservations();
    final user = _currentUser;
    return all.where((r) {
      // 1. Cocokkan ID Pengguna (UUID Supabase atau ID Demo)
      if (r.userId.isNotEmpty && r.userId == user.id) return true;
      // 2. Cocokkan Email jika user_id menyimpan email
      if (user.email.isNotEmpty &&
          r.userId.toLowerCase().trim() == user.email.toLowerCase().trim()) {
        return true;
      }
      // 3. Cocokkan Nama Lengkap Pemesan jika ID akun demo cocok
      if (r.userName.isNotEmpty &&
          r.userName.toLowerCase().trim() == user.name.toLowerCase().trim()) {
        return true;
      }
      return false;
    }).toList();
  }

  static Stream<List<ReservationModel>> getReservationsStream() {
    getAllReservations();
    return _reservationsStreamController.stream;
  }

  static void _notifyReservationsChanged() {
    _reservationsStreamController.add(List.from(_cachedReservations));
  }

  /// Membuat reservasi baru dengan validasi anti bentrok jadwal & penanaman hasil inferensi ML
  static Future<ReservationModel> createReservation({
    required String roomId,
    required DateTime startTime,
    required DateTime endTime,
    required String purpose,
    required String organization,
    required int participantCount,
    String? additionalFacilities,
    String? notes,
    String? attachmentFileName,
    String? guildId,
    String? linkAgendaId,
    MlPredictionBundle? mlPrediction,
  }) async {
    // 1a. Cek bentrok jadwal kuliah reguler / Sarpras tersinkronisasi
    final academicClash = _cachedAcademicBlocks.where(
      (b) => b.roomId == roomId && b.overlaps(startTime, endTime),
    );
    if (academicClash.isNotEmpty) {
      throw Exception(
        'Jadwal bentrok dengan jadwal akademik/Sarpras: "${academicClash.first.reason}".',
      );
    }

    // 1b. Cek bentrok jadwal lokal/server
    final conflict = _cachedReservations.any((r) {
      if (r.roomId != roomId || (r.status != 'APPROVED' && r.status != 'IN_USE')) {
        return false;
      }
      return startTime.isBefore(r.endTime) && endTime.isAfter(r.startTime);
    });

    if (conflict) {
      throw Exception('Jadwal bentrok dengan kegiatan lain yang telah disetujui pada ruangan ini.');
    }

    final targetRoom = _cachedRooms.firstWhere(
      (r) => r.id == roomId,
      orElse: () => _cachedRooms.first,
    );

    int maxNum = 100;
    for (final r in _cachedReservations) {
      final match = RegExp(r'^GS-(\d+)').firstMatch(r.id);
      if (match != null) {
        final parsed = int.tryParse(match.group(1) ?? '');
        if (parsed != null && parsed > maxNum) {
          maxNum = parsed;
        }
      }
    }
    final newId = 'GS-${maxNum + 1}';

    final isAttachmentHttp = attachmentFileName != null &&
        (attachmentFileName.startsWith('http://') ||
            attachmentFileName.startsWith('https://'));

    final newReservation = ReservationModel(
      id: newId,
      userId: _currentUser.id,
      roomId: roomId,
      userName: _currentUser.name,
      organization: organization,
      startTime: startTime,
      endTime: endTime,
      purpose: purpose,
      participantCount: participantCount,
      additionalFacilities: additionalFacilities,
      notes: notes != null && attachmentFileName != null
          ? '$notes [Lampiran: $attachmentFileName]'
          : notes ?? (attachmentFileName != null ? '[Lampiran: $attachmentFileName]' : null),
      attachmentUrl: isAttachmentHttp ? attachmentFileName : null,
      attachmentName: isAttachmentHttp
          ? _extractDisplayNameFromUrl(attachmentFileName)
          : attachmentFileName,
      status: 'PENDING',
      createdAt: DateTime.now(),
      room: targetRoom,
      guildId: guildId,
      autoCategory: mlPrediction?.naiveBayes.predictedCategory,
      isSpam: mlPrediction?.naiveBayes.isSpam,
      noShowRiskScore: mlPrediction?.logisticRegression.noShowProbability,
      isHighRiskNoShow: mlPrediction?.logisticRegression.isHighRisk,
      approvalRecommendation: mlPrediction?.svm.recommendation,
      estimatedOccupancyHours: mlPrediction?.linearRegression.predictedWeeklyOccupancyHours,
      estimatedEnergyKwh: mlPrediction?.linearRegression.estimatedEnergyKwh,
      mlInferredAt: mlPrediction != null ? DateTime.now() : null,
    );

    if (attachmentFileName != null) {
      final existingBytes = _attachmentBytesCache[attachmentFileName];
      if (existingBytes != null) {
        _attachmentBytesCache[newId] = existingBytes;
      }
    }

    // 2. Simpan ke local cache
    _cachedReservations.insert(0, newReservation);
    if (guildId != null && linkAgendaId != null) {
      linkAgendaReservation(guildId, linkAgendaId, newId, roomId);
    }
    _notifyReservationsChanged();
    dispatchExternalNotification(
      eventType: 'BOOKING_CREATED',
      title: 'Pengajuan Baru $newId',
      message:
          '${_currentUser.name} ($organization) mengajukan ${targetRoom.name} untuk "$purpose".',
    );

    // 3. Sync ke Supabase Database secara aman & cepat (dengan timeout agar tidak pernah hang)
    final fullPayload = {
      'id': newId,
      'user_id': _currentUser.id,
      'room_id': roomId,
      'user_name': _currentUser.name,
      'organization': organization,
      'start_time': startTime.toUtc().toIso8601String(),
      'end_time': endTime.toUtc().toIso8601String(),
      'purpose': purpose,
      'participant_count': participantCount,
      'additional_facilities': additionalFacilities,
      'notes': newReservation.notes,
      'attachment_url': newReservation.attachmentUrl,
      'attachment_name': newReservation.attachmentName,
      'status': 'PENDING',
      'auto_category': mlPrediction?.naiveBayes.predictedCategory,
      'is_spam': mlPrediction?.naiveBayes.isSpam ?? false,
      'no_show_risk_score': mlPrediction?.logisticRegression.noShowProbability,
      'is_high_risk_noshow': mlPrediction?.logisticRegression.isHighRisk ?? false,
      'approval_recommendation': mlPrediction?.svm.recommendation,
      'estimated_occupancy_hours': mlPrediction?.linearRegression.predictedWeeklyOccupancyHours,
      'estimated_energy_kwh': mlPrediction?.linearRegression.estimatedEnergyKwh,
      'ml_inferred_at': mlPrediction != null ? DateTime.now().toUtc().toIso8601String() : null,
    };

    try {
      await client
          .from('reservations')
          .upsert(fullPayload, onConflict: 'id')
          .timeout(const Duration(seconds: 6));
    } catch (e) {
      final errLower = e.toString().toLowerCase();
      final isTimeoutOrNetwork = errLower.contains('timeout') ||
          errLower.contains('socket') ||
          errLower.contains('failed host lookup');
      if (!isTimeoutOrNetwork) {
        try {
          await client.from('reservations').upsert({
            'id': newId,
            'user_id': _currentUser.id,
            'room_id': roomId,
            'user_name': _currentUser.name,
            'organization': organization,
            'start_time': startTime.toUtc().toIso8601String(),
            'end_time': endTime.toUtc().toIso8601String(),
            'purpose': purpose,
            'participant_count': participantCount,
            'additional_facilities': additionalFacilities,
            'notes': newReservation.notes,
            'status': 'PENDING',
          }, onConflict: 'id').timeout(const Duration(seconds: 5));
        } catch (_) {
          // Local cache tetap aman dan konsisten
        }
      }
    }

    return newReservation;
  }

  /// Persetujuan Reservasi (Khusus Admin Sarpras)
  static Future<void> approveReservation(String id, {String? reason}) async {
    if (!_currentUser.isAdmin) {
      throw Exception(
          'Hanya Admin Sarpras yang berwenang menyetujui reservasi.');
    }

    final index = _cachedReservations.indexWhere((r) => r.id == id);
    if (index != -1) {
      final old = _cachedReservations[index];
      _cachedReservations[index] = ReservationModel(
        id: old.id,
        userId: old.userId,
        roomId: old.roomId,
        userName: old.userName,
        organization: old.organization,
        startTime: old.startTime,
        endTime: old.endTime,
        purpose: old.purpose,
        participantCount: old.participantCount,
        additionalFacilities: old.additionalFacilities,
        notes: reason != null ? '${old.notes ?? ''} [Disetujui: $reason]' : old.notes,
        status: 'APPROVED',
        createdAt: old.createdAt,
        room: old.room,
        autoCategory: old.autoCategory,
        isSpam: old.isSpam,
        noShowRiskScore: old.noShowRiskScore,
        isHighRiskNoShow: old.isHighRiskNoShow,
        approvalRecommendation: old.approvalRecommendation,
        estimatedOccupancyHours: old.estimatedOccupancyHours,
        estimatedEnergyKwh: old.estimatedEnergyKwh,
        mlInferredAt: old.mlInferredAt,
      );
      _notifyReservationsChanged();
      dispatchExternalNotification(
        eventType: 'BOOKING_APPROVED',
        title: 'Reservasi $id Disetujui',
        message:
            'Ruangan ${old.roomDisplayName} untuk "${old.purpose}" resmi disetujui. Wajib QR Check-In < 15 menit.',
      );
    }

    try {
      await client
          .from('reservations')
          .update({'status': 'APPROVED'})
          .eq('id', id);
    } catch (_) {}
  }

  /// Penolakan Reservasi (Khusus Admin Sarpras)
  static Future<void> rejectReservation(String id, {required String reason}) async {
    if (!_currentUser.isAdmin) {
      throw Exception(
          'Hanya Admin Sarpras yang berwenang menolak reservasi.');
    }

    final index = _cachedReservations.indexWhere((r) => r.id == id);
    if (index != -1) {
      final old = _cachedReservations[index];
      _cachedReservations[index] = ReservationModel(
        id: old.id,
        userId: old.userId,
        roomId: old.roomId,
        userName: old.userName,
        organization: old.organization,
        startTime: old.startTime,
        endTime: old.endTime,
        purpose: old.purpose,
        participantCount: old.participantCount,
        additionalFacilities: old.additionalFacilities,
        notes: '[Alasan Ditolak: $reason]',
        status: 'REJECTED',
        createdAt: old.createdAt,
        room: old.room,
        autoCategory: old.autoCategory,
        isSpam: old.isSpam,
        noShowRiskScore: old.noShowRiskScore,
        isHighRiskNoShow: old.isHighRiskNoShow,
        approvalRecommendation: old.approvalRecommendation,
        estimatedOccupancyHours: old.estimatedOccupancyHours,
        estimatedEnergyKwh: old.estimatedEnergyKwh,
        mlInferredAt: old.mlInferredAt,
      );
      _notifyReservationsChanged();
      dispatchExternalNotification(
        eventType: 'BOOKING_REJECTED',
        title: 'Reservasi $id Ditolak',
        message: 'Pengajuan ${old.roomDisplayName} ditolak Admin. Alasan: $reason',
      );
    }

    try {
      await client
          .from('reservations')
          .update({'status': 'REJECTED', 'notes': reason})
          .eq('id', id);
    } catch (_) {}
  }

  /// Pembatalan Reservasi
  static Future<void> cancelReservation(String id) async {
    final index = _cachedReservations.indexWhere((r) => r.id == id);
    if (index != -1) {
      final old = _cachedReservations[index];
      _cachedReservations[index] = ReservationModel(
        id: old.id,
        userId: old.userId,
        roomId: old.roomId,
        userName: old.userName,
        organization: old.organization,
        startTime: old.startTime,
        endTime: old.endTime,
        purpose: old.purpose,
        participantCount: old.participantCount,
        additionalFacilities: old.additionalFacilities,
        notes: old.notes,
        status: 'CANCELLED',
        createdAt: old.createdAt,
        room: old.room,
        autoCategory: old.autoCategory,
        isSpam: old.isSpam,
        noShowRiskScore: old.noShowRiskScore,
        isHighRiskNoShow: old.isHighRiskNoShow,
        approvalRecommendation: old.approvalRecommendation,
        estimatedOccupancyHours: old.estimatedOccupancyHours,
        estimatedEnergyKwh: old.estimatedEnergyKwh,
        mlInferredAt: old.mlInferredAt,
      );
      _notifyReservationsChanged();
    }

    try {
      await client
          .from('reservations')
          .update({'status': 'CANCELLED'})
          .eq('id', id);
    } catch (_) {}
  }

  /// Smart Check-In Presensi Fisik (< 15 menit) dengan Dynamic QR & Geofencing
  static Future<GeofenceCheckResult> checkInWithGeofenceAndQr({
    required String reservationId,
    required String dynamicQrToken,
    required double userLat,
    required double userLng,
  }) async {
    final index = _cachedReservations.indexWhere((r) => r.id == reservationId);
    if (index == -1) {
      throw Exception('Reservasi tidak ditemukan.');
    }
    final old = _cachedReservations[index];

    if (!QrGeofenceHelper.verifyDynamicToken(old, dynamicQrToken)) {
      throw Exception(
        'Token QR dinamis tidak valid atau sudah kedaluwarsa (anti-screenshot).',
      );
    }

    final room = old.room ??
        _cachedRooms.firstWhere(
          (rm) => rm.id == old.roomId,
          orElse: () => _cachedRooms.first,
        );
    final geo = QrGeofenceHelper.validateGeofence(
      userLat: userLat,
      userLng: userLng,
      room: room,
    );

    if (!geo.valid) {
      throw Exception(geo.message);
    }

    _cachedReservations[index] = old.copyWith(
      status: 'IN_USE',
      checkedInAt: DateTime.now(),
      checkInDistanceMeters: geo.distanceMeters,
      dynamicQrToken: dynamicQrToken,
      notes: old.notes != null
          ? '${old.notes} [QR Dinamis + Geofencing ${geo.distanceMeters}m Terverifikasi]'
          : '[QR Dinamis + Geofencing ${geo.distanceMeters}m Terverifikasi]',
    );
    _notifyReservationsChanged();

    dispatchExternalNotification(
      eventType: 'CHECK_IN',
      title: 'QR Check-In Berhasil ($reservationId)',
      message:
          '${_currentUser.name} berhasil presensi di ${room.name} (radius ${geo.distanceMeters}m terverifikasi).',
    );

    try {
      await client
          .from('reservations')
          .update({'status': 'IN_USE'})
          .eq('id', reservationId);
    } catch (_) {}

    return geo;
  }

  /// Smart Check-In Presensi Fisik (< 15 menit)
  /// Mengubah status menjadi 'IN_USE' (Aktif Digunakan)
  static Future<void> checkInReservation(String id) async {
    final index = _cachedReservations.indexWhere((r) => r.id == id);
    if (index != -1) {
      final old = _cachedReservations[index];
      _cachedReservations[index] = old.copyWith(
        status: 'IN_USE',
        checkedInAt: DateTime.now(),
        notes: old.notes != null
            ? '${old.notes} [Presensi Terverifikasi via Smart QR]'
            : '[Presensi Terverifikasi via Smart QR]',
      );
      _notifyReservationsChanged();
    }

    try {
      await client
          .from('reservations')
          .update({'status': 'IN_USE'})
          .eq('id', id);
    } catch (_) {}
  }

  /// Verifikasi QR Bukti Reservasi oleh Admin Sarpras (Cara A)
  /// - PENDING + valid + bebas bentrok -> otomatis APPROVED
  /// - APPROVED + valid -> otomatis Check-In ke IN_USE
  static Future<AdminQrVerifyResult> verifyAdminQrScan(String rawQrPayload) async {
    if (!_currentUser.isAdmin) {
      return const AdminQrVerifyResult(
        success: false,
        action: 'ERROR',
        message:
            'Akses ditolak: Hanya Admin Sarpras yang berwenang memindai & memverifikasi QR reservasi.',
      );
    }

    final parsed = QrGeofenceHelper.parseQrPayload(rawQrPayload);
    if (!parsed.valid || parsed.reservationId == null) {
      return AdminQrVerifyResult(
        success: false,
        action: 'ERROR',
        message:
            parsed.error ?? 'Format QR tidak dikenali sebagai bukti reservasi GuildSpace.',
      );
    }

    final targetId = parsed.reservationId!;
    var index = _cachedReservations.indexWhere(
      (r) => r.id.toLowerCase() == targetId.toLowerCase(),
    );
    ReservationModel? target = index != -1 ? _cachedReservations[index] : null;

    // Ambil data terbaru dari Supabase agar scan lintas Web <-> Flutter tetap sinkron
    try {
      final remoteRow = await client
          .from('reservations')
          .select('*, rooms(*)')
          .ilike('id', targetId)
          .maybeSingle()
          .timeout(const Duration(seconds: 4));

      if (remoteRow != null) {
        var mapped = ReservationModel.fromJson(Map<String, dynamic>.from(remoteRow));
        if (mapped.room == null && _cachedRooms.isNotEmpty) {
          final matchedRoom = _cachedRooms.cast<RoomModel?>().firstWhere(
                (rm) => rm?.id == mapped.roomId,
                orElse: () => null,
              );
          if (matchedRoom != null) {
            mapped = mapped.copyWith(room: matchedRoom);
          }
        }
        if (index != -1) {
          _cachedReservations[index] = mapped;
        } else {
          _cachedReservations.insert(0, mapped);
          index = 0;
        }
        target = mapped;
        _notifyReservationsChanged();
      }
    } catch (_) {}

    if (target == null) {
      return AdminQrVerifyResult(
        success: false,
        action: 'ERROR',
        message: 'Bukti QR tidak valid: Reservasi $targetId tidak ditemukan di sistem.',
      );
    }

    final matchedRoom = target.room ??
        _cachedRooms.cast<RoomModel?>().firstWhere(
              (rm) => rm?.id == target!.roomId,
              orElse: () => null,
            );
    final roomName = matchedRoom?.name ?? target.roomDisplayName;

    var requesterRoleLabel = 'Mahasiswa / Dosen';
    if (target.userId.isNotEmpty) {
      if (target.userId == _currentUser.id) {
        requesterRoleLabel = _currentUser.roleLabel;
      } else {
        try {
          final profileRow = await client
              .from('profiles')
              .select('role')
              .eq('id', target.userId)
              .maybeSingle()
              .timeout(const Duration(seconds: 3));
          final rawRole = profileRow?['role']?.toString().trim().toUpperCase() ?? '';
          if (rawRole == 'DOSEN') {
            requesterRoleLabel = 'Dosen';
          } else if (rawRole == 'MAHASISWA') {
            requesterRoleLabel = 'Mahasiswa';
          } else if (rawRole == 'STAF') {
            requesterRoleLabel = 'Staf Kampus';
          } else if (rawRole == 'ADMIN') {
            requesterRoleLabel = 'Administrator';
          }
        } catch (_) {}
      }
    }

    if (parsed.roomId != null && parsed.roomId != target.roomId) {
      return AdminQrVerifyResult(
        success: false,
        action: 'ERROR',
        message: 'Bukti QR tidak cocok dengan ruangan pada reservasi ini.',
        reservation: target,
        roomName: roomName,
        requesterRoleLabel: requesterRoleLabel,
      );
    }

    if (parsed.proofToken != null) {
      if (!QrGeofenceHelper.verifyProofToken(target, parsed.proofToken!)) {
        return AdminQrVerifyResult(
          success: false,
          action: 'ERROR',
          message: 'Token bukti QR tidak cocok atau bukan QR reservasi resmi GuildSpace.',
          reservation: target,
          roomName: roomName,
          requesterRoleLabel: requesterRoleLabel,
        );
      }
    } else if (parsed.dynamicToken != null) {
      if (!QrGeofenceHelper.verifyDynamicToken(target, parsed.dynamicToken!)) {
        return AdminQrVerifyResult(
          success: false,
          action: 'ERROR',
          message: 'Token QR dinamis kedaluwarsa atau tidak cocok.',
          reservation: target,
          roomName: roomName,
          requesterRoleLabel: requesterRoleLabel,
        );
      }
    } else if (parsed.source != 'MANUAL_ID') {
      return AdminQrVerifyResult(
        success: false,
        action: 'ERROR',
        message: 'QR tidak menyertakan token verifikasi bukti reservasi.',
        reservation: target,
        roomName: roomName,
        requesterRoleLabel: requesterRoleLabel,
      );
    }

    final tokenUsed = parsed.proofToken ?? parsed.dynamicToken;
    final statusUpper = target.status.toUpperCase();

    if (statusUpper == 'PENDING') {
      // Cek bentrok jadwal akademik/SIAKAD
      final academicConflict = _cachedAcademicBlocks.cast<AcademicScheduleBlock?>().firstWhere(
            (b) => b != null && b.roomId == target!.roomId && b.overlaps(target.startTime, target.endTime),
            orElse: () => null,
          );
      if (academicConflict != null) {
        return AdminQrVerifyResult(
          success: false,
          action: 'ERROR',
          message:
              'Gagal menyetujui: Jadwal bentrok dengan agenda akademik/Sarpras ("${academicConflict.reason}").',
          reservation: target,
          roomName: roomName,
          requesterRoleLabel: requesterRoleLabel,
        );
      }

      // Cek bentrok dengan reservasi APPROVED / IN_USE lain
      final bookingConflict = _cachedReservations.cast<ReservationModel?>().firstWhere(
            (r) =>
                r != null &&
                r.id != target!.id &&
                r.roomId == target.roomId &&
                (r.status.toUpperCase() == 'APPROVED' || r.status.toUpperCase() == 'IN_USE') &&
                target.startTime.isBefore(r.endTime) &&
                target.endTime.isAfter(r.startTime),
            orElse: () => null,
          );
      if (bookingConflict != null) {
        return AdminQrVerifyResult(
          success: false,
          action: 'ERROR',
          message:
              'Gagal menyetujui: Terjadi bentrok jadwal dengan reservasi "${bookingConflict.purpose}".',
          reservation: target,
          roomName: roomName,
          requesterRoleLabel: requesterRoleLabel,
        );
      }

      const approvalNote = '[Disetujui otomatis via Scan QR Admin]';
      final nextNotes = (target.notes != null && target.notes!.trim().isNotEmpty)
          ? '${target.notes} $approvalNote'
          : approvalNote;

      final updated = target.copyWith(
        status: 'APPROVED',
        dynamicQrToken: tokenUsed ?? target.dynamicQrToken,
        notes: nextNotes,
      );
      if (index != -1) {
        _cachedReservations[index] = updated;
      }
      _notifyReservationsChanged();

      dispatchExternalNotification(
        eventType: 'BOOKING_APPROVED',
        title: 'Reservasi ${target.id} Disetujui via QR',
        message:
            'Bukti QR ${target.userName} ($requesterRoleLabel) untuk $roomName terverifikasi dan disetujui langsung oleh Admin.',
      );

      final nowIso = DateTime.now().toUtc().toIso8601String();
      try {
        await client.from('reservations').update({
          'status': 'APPROVED',
          'dynamic_qr_token': tokenUsed,
          'updated_at': nowIso,
        }).eq('id', target.id);
      } catch (_) {
        try {
          await client
              .from('reservations')
              .update({'status': 'APPROVED'})
              .eq('id', target.id);
        } catch (_) {}
      }

      return AdminQrVerifyResult(
        success: true,
        action: 'APPROVED',
        message: 'Bukti QR valid! Reservasi otomatis disetujui oleh Admin.',
        reservation: updated,
        roomName: roomName,
        requesterRoleLabel: requesterRoleLabel,
      );
    }

    if (statusUpper == 'APPROVED') {
      final now = DateTime.now();
      const checkInNote = '[Check-In QR terverifikasi oleh Admin]';
      final nextNotes = (target.notes != null && target.notes!.trim().isNotEmpty)
          ? '${target.notes} $checkInNote'
          : checkInNote;

      final updated = target.copyWith(
        status: 'IN_USE',
        checkedInAt: now,
        dynamicQrToken: tokenUsed ?? target.dynamicQrToken,
        notes: nextNotes,
      );
      if (index != -1) {
        _cachedReservations[index] = updated;
      }
      _notifyReservationsChanged();

      dispatchExternalNotification(
        eventType: 'CHECK_IN',
        title: 'QR Check-In Terverifikasi Admin (${target.id})',
        message:
            '${target.userName} ($requesterRoleLabel) telah diverifikasi hadir oleh Admin di $roomName.',
      );

      final nowIso = now.toUtc().toIso8601String();
      try {
        await client.from('reservations').update({
          'status': 'IN_USE',
          'checked_in_at': nowIso,
          'dynamic_qr_token': tokenUsed,
          'updated_at': nowIso,
        }).eq('id', target.id);
      } catch (_) {
        try {
          await client
              .from('reservations')
              .update({'status': 'IN_USE'})
              .eq('id', target.id);
        } catch (_) {}
      }

      return AdminQrVerifyResult(
        success: true,
        action: 'CHECKED_IN',
        message: 'Check-In QR terverifikasi Admin! Ruangan kini Aktif Digunakan.',
        reservation: updated,
        roomName: roomName,
        requesterRoleLabel: requesterRoleLabel,
      );
    }

    if (statusUpper == 'IN_USE') {
      return AdminQrVerifyResult(
        success: true,
        action: 'ALREADY_VERIFIED',
        message:
            'Reservasi ini sudah diverifikasi sebelumnya dan ruangan sedang Aktif Digunakan.',
        reservation: target,
        roomName: roomName,
        requesterRoleLabel: requesterRoleLabel,
      );
    }

    return AdminQrVerifyResult(
      success: false,
      action: 'ERROR',
      message: 'Reservasi ${target.id} berstatus ${target.status} dan tidak dapat diverifikasi.',
      reservation: target,
      roomName: roomName,
      requesterRoleLabel: requesterRoleLabel,
    );
  }

  /// Otomatis membatalkan pemesanan jika batas waktu 15 menit habis tanpa scan
  /// Label: 'Dibatalkan (Ghost-Booking Terdeteksi)'
  static Future<void> expireGhostBooking(String id) async {
    final index = _cachedReservations.indexWhere((r) => r.id == id);
    if (index != -1) {
      final old = _cachedReservations[index];
      _cachedReservations[index] = old.copyWith(
        status: 'CANCELLED_GHOST',
        autoReleasedAt: DateTime.now(),
        notes: '[Auto-Release 15m: Ghost-Booking Terdeteksi - Slot dilepas untuk komunitas lain]',
      );
      _notifyReservationsChanged();
      dispatchExternalNotification(
        eventType: 'AUTO_RELEASE',
        title: 'Auto-Release Ghost Booking ($id)',
        message:
            'Ruangan ${old.roomDisplayName} dilepas otomatis karena tidak ada QR Check-In dalam 15 menit.',
      );
    }

    try {
      await client
          .from('reservations')
          .update({'status': 'CANCELLED_GHOST'})
          .eq('id', id);
    } catch (_) {}
  }

  static Future<int> runAutoReleaseSweep({DateTime? now}) async {
    final expired = _cachedReservations
        .where((r) => QrGeofenceHelper.isEligibleForAutoRelease(r, now: now))
        .toList();
    for (final r in expired) {
      await expireGhostBooking(r.id);
    }
    return expired.length;
  }

  // ==========================================
  // 1. GUILD HUB (KOMUNITAS, ANGGOTA & AGENDA)
  // ==========================================

  static Future<List<GuildModel>> getGuilds() async {
    initRealtime();
    try {
      final rows = await client
          .from('guilds')
          .select()
          .order('created_at', ascending: false)
          .timeout(const Duration(seconds: 4));

      if (rows.isNotEmpty) {
        final remoteGuilds = rows
            .map((r) => GuildModel.fromSupabaseRow(Map<String, dynamic>.from(r)))
            .toList();
        final map = <String, GuildModel>{};
        for (final g in SeedData.getInitialGuilds()) {
          map[g.id] = g;
        }
        for (final g in remoteGuilds) {
          map[g.id] = g;
        }
        _cachedGuilds = map.values.toList()
          ..sort((a, b) => b.createdAt.compareTo(a.createdAt));
        _guildsStreamController.add(List.from(_cachedGuilds));
        return _cachedGuilds;
      }
    } catch (_) {}

    _guildsStreamController.add(List.from(_cachedGuilds));
    return _cachedGuilds;
  }

  static void _upsertGuildToSupabase(GuildModel guild) {
    unawaited(() async {
      try {
        await client.from('guilds').upsert(guild.toSupabaseRow());
      } catch (_) {}
    }());
  }

  static GuildModel createGuild({
    required String name,
    required String category,
    required String description,
    String? discordWebhookUrl,
    String? whatsappGroupId,
  }) {
    final cleanName = name.trim();
    final id = 'guild-${DateTime.now().millisecondsSinceEpoch}';
    final prefix = cleanName
        .replaceAll(RegExp(r'[^A-Za-z0-9]'), '')
        .toUpperCase()
        .padRight(4, 'X')
        .substring(0, 4);
    final code = '$prefix-${DateTime.now().millisecond.toString().padLeft(3, '0')}';

    final guild = GuildModel(
      id: id,
      name: cleanName,
      category: category,
      description: description.trim(),
      inviteCode: code,
      discordWebhookUrl: discordWebhookUrl?.trim(),
      whatsappGroupId: whatsappGroupId?.trim(),
      createdBy: _currentUser.id,
      createdAt: DateTime.now(),
      members: [
        GuildMemberModel(
          id: 'gm-${DateTime.now().millisecondsSinceEpoch}',
          guildId: id,
          userId: _currentUser.id,
          userName: _currentUser.name,
          userEmail: _currentUser.email,
          role: 'LEADER',
          joinedAt: DateTime.now(),
        ),
      ],
      agendas: [],
    );

    _cachedGuilds = [guild, ..._cachedGuilds];
    _guildsStreamController.add(List.from(_cachedGuilds));
    _upsertGuildToSupabase(guild);
    return guild;
  }

  static GuildModel joinGuild(String guildIdOrCode) {
    final key = guildIdOrCode.trim().toLowerCase();
    final idx = _cachedGuilds.indexWhere(
      (g) => g.id.toLowerCase() == key || g.inviteCode.toLowerCase() == key,
    );
    if (idx == -1) {
      throw Exception('Guild atau kode undangan tidak ditemukan.');
    }

    final target = _cachedGuilds[idx];
    if (target.members.any((m) => m.userId == _currentUser.id)) {
      throw Exception('Anda sudah bergabung di ${target.name}.');
    }

    final updated = target.copyWith(
      members: [
        ...target.members,
        GuildMemberModel(
          id: 'gm-${DateTime.now().millisecondsSinceEpoch}',
          guildId: target.id,
          userId: _currentUser.id,
          userName: _currentUser.name,
          userEmail: _currentUser.email,
          role: 'MEMBER',
          joinedAt: DateTime.now(),
        ),
      ],
    );
    _cachedGuilds[idx] = updated;
    _guildsStreamController.add(List.from(_cachedGuilds));
    _upsertGuildToSupabase(updated);
    return updated;
  }

  static void updateGuildMemberRole(String guildId, String userId, String newRole) {
    final idx = _cachedGuilds.indexWhere((g) => g.id == guildId);
    if (idx == -1) return;
    final updatedMembers = _cachedGuilds[idx].members.map((m) {
      return m.userId == userId ? m.copyWith(role: newRole) : m;
    }).toList();
    _cachedGuilds[idx] = _cachedGuilds[idx].copyWith(members: updatedMembers);
    _guildsStreamController.add(List.from(_cachedGuilds));
    _upsertGuildToSupabase(_cachedGuilds[idx]);
  }

  static GuildAgendaModel addGuildAgenda({
    required String guildId,
    required String title,
    required String description,
    required DateTime startTime,
    required DateTime endTime,
    bool notifyExternal = true,
  }) {
    final idx = _cachedGuilds.indexWhere((g) => g.id == guildId);
    if (idx == -1) throw Exception('Guild tidak ditemukan.');
    final agenda = GuildAgendaModel(
      id: 'ag-${DateTime.now().millisecondsSinceEpoch}',
      guildId: guildId,
      title: title.trim(),
      description: description.trim(),
      startTime: startTime,
      endTime: endTime,
      notifyExternal: notifyExternal,
      createdBy: _currentUser.id,
      createdAt: DateTime.now(),
    );
    _cachedGuilds[idx] = _cachedGuilds[idx].copyWith(
      agendas: [agenda, ..._cachedGuilds[idx].agendas],
    );
    _guildsStreamController.add(List.from(_cachedGuilds));
    _upsertGuildToSupabase(_cachedGuilds[idx]);

    if (notifyExternal) {
      dispatchExternalNotification(
        eventType: 'GUILD_AGENDA',
        title: 'Agenda Guild: ${_cachedGuilds[idx].name}',
        message: '📅 ${agenda.title}\n📝 ${agenda.description}',
      );
    }
    return agenda;
  }

  static void linkAgendaReservation(
    String guildId,
    String agendaId,
    String reservationId,
    String roomId,
  ) {
    final idx = _cachedGuilds.indexWhere((g) => g.id == guildId);
    if (idx == -1) return;
    final updatedAgendas = _cachedGuilds[idx].agendas.map((a) {
      return a.id == agendaId
          ? a.copyWith(reservationId: reservationId, roomId: roomId)
          : a;
    }).toList();
    _cachedGuilds[idx] = _cachedGuilds[idx].copyWith(agendas: updatedAgendas);
    _guildsStreamController.add(List.from(_cachedGuilds));
    _upsertGuildToSupabase(_cachedGuilds[idx]);
  }

  // ==========================================
  // 4. SINKRONISASI JADWAL AKADEMIK / SARPRAS
  // ==========================================

  static Future<int> syncAcademicSchedulesFromSiakad() async {
    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);
    final incoming = [
      AcademicScheduleBlock(
        id: 'acad-sync-1',
        roomId: 'room-smart-class',
        startTime: today.add(const Duration(hours: 8)),
        endTime: today.add(const Duration(hours: 10, minutes: 30)),
        reason: 'Kuliah Reguler: IF201 - Fundamen Sains Data (Kelas A)',
        source: 'ACADEMIC_SYNC',
        courseCode: 'IF201',
        courseName: 'Fundamen Sains Data',
        lecturer: 'Dr. Maya Anggraini, S.T., M.T.',
        semester: 'Ganjil 2026/2027',
        syncedAt: now,
      ),
      AcademicScheduleBlock(
        id: 'acad-sync-2',
        roomId: 'room-lab-ai',
        startTime: today.add(const Duration(hours: 13)),
        endTime: today.add(const Duration(hours: 15, minutes: 30)),
        reason: 'Praktikum Reguler: IF304 - Pembelajaran Mesin Terapan',
        source: 'ACADEMIC_SYNC',
        courseCode: 'IF304',
        courseName: 'Pembelajaran Mesin Terapan',
        lecturer: 'Dr. Xiao Xiu, M.Kom',
        semester: 'Ganjil 2026/2027',
        syncedAt: now,
      ),
      AcademicScheduleBlock(
        id: 'acad-sync-3',
        roomId: 'room-smart-class',
        startTime: today.add(const Duration(days: 1, hours: 10)),
        endTime: today.add(const Duration(days: 1, hours: 12)),
        reason: 'Kuliah Reguler: IF205 - Rekayasa Perangkat Lunak',
        source: 'ACADEMIC_SYNC',
        courseCode: 'IF205',
        courseName: 'Rekayasa Perangkat Lunak',
        lecturer: 'Sarah Wijaya, S.Kom',
        semester: 'Ganjil 2026/2027',
        syncedAt: now,
      ),
      AcademicScheduleBlock(
        id: 'acad-sync-4',
        roomId: 'room-auditorium',
        startTime: today.add(const Duration(days: 2, hours: 9)),
        endTime: today.add(const Duration(days: 2, hours: 11, minutes: 30)),
        reason: 'Kuliah Umum Wajib Fakultas & Pengarahan Akademik',
        source: 'ACADEMIC_SYNC',
        courseCode: 'UNV100',
        courseName: 'Kuliah Umum Fakultas',
        lecturer: 'Wakil Dekan Bidang Akademik',
        semester: 'Ganjil 2026/2027',
        syncedAt: now,
      ),
    ];

    final map = <String, AcademicScheduleBlock>{
      for (final b in _cachedAcademicBlocks) b.id: b,
    };
    for (final b in incoming) {
      map[b.id] = b;
    }
    _cachedAcademicBlocks = map.values.toList()
      ..sort((a, b) => a.startTime.compareTo(b.startTime));

    await _upsertAcademicBlocksRemote(incoming);

    unawaited(dispatchExternalNotification(
      eventType: 'ACADEMIC_SYNC',
      title: 'Sinkronisasi SIAKAD/Sarpras Selesai',
      message:
          '${_cachedAcademicBlocks.length} slot kuliah reguler kini aktif mengunci ruangan dari bentrok.',
    ));
    return incoming.length;
  }

  static Future<int> importAcademicSchedulesCsv(String csvText) async {
    final trimmed = csvText.trim();
    if (trimmed.isEmpty) {
      throw const FormatException('Payload CSV jadwal akademik kosong.');
    }

    final rows = trimmed
        .split(RegExp(r'\r?\n'))
        .map((l) => l.trim())
        .where((l) => l.isNotEmpty && !l.toLowerCase().startsWith('roomid,'))
        .toList();

    if (rows.isEmpty) {
      throw const FormatException('Tidak ada baris data jadwal pada CSV.');
    }

    final now = DateTime.now();
    final baseTs = now.millisecondsSinceEpoch;
    final parsed = <AcademicScheduleBlock>[];

    for (var idx = 0; idx < rows.length; idx++) {
      final cols = rows[idx].split(',').map((c) => c.trim()).toList();
      if (cols.length < 4) {
        throw FormatException(
          'Baris ${idx + 1} tidak lengkap. Format: roomId,YYYY-MM-DD,HH:mm,HH:mm,kodeMK,namaMK,dosen',
        );
      }

      final roomId = cols[0].isNotEmpty ? cols[0] : 'room-smart-class';
      final dateParts = cols[1].split('-');
      final startParts = cols[2].split(':');
      final endParts = cols[3].split(':');

      if (dateParts.length != 3 ||
          startParts.length < 2 ||
          endParts.length < 2) {
        throw FormatException(
          'Format tanggal/jam pada baris ${idx + 1} tidak valid.',
        );
      }

      final year = int.tryParse(dateParts[0]);
      final month = int.tryParse(dateParts[1]);
      final day = int.tryParse(dateParts[2]);
      final sh = int.tryParse(startParts[0]);
      final sm = int.tryParse(startParts[1]);
      final eh = int.tryParse(endParts[0]);
      final em = int.tryParse(endParts[1]);

      if (year == null ||
          month == null ||
          day == null ||
          sh == null ||
          sm == null ||
          eh == null ||
          em == null) {
        throw FormatException(
          'Angka tanggal/jam pada baris ${idx + 1} tidak valid.',
        );
      }

      final startDt = DateTime(year, month, day, sh, sm);
      final endDt = DateTime(year, month, day, eh, em);
      if (!endDt.isAfter(startDt)) {
        throw FormatException(
          'Jam selesai harus lebih besar dari jam mulai pada baris ${idx + 1}.',
        );
      }

      final courseCode =
          cols.length > 4 && cols[4].isNotEmpty ? cols[4] : 'MK-SYNC';
      final courseName =
          cols.length > 5 && cols[5].isNotEmpty ? cols[5] : 'Perkuliahan Reguler';
      final lecturer =
          cols.length > 6 && cols[6].isNotEmpty ? cols[6] : 'Tim Pengajar Fakultas';

      parsed.add(
        AcademicScheduleBlock(
          id: 'acad-csv-$baseTs-$idx',
          roomId: roomId,
          startTime: startDt,
          endTime: endDt,
          reason: 'Kuliah Reguler: $courseCode - $courseName',
          source: 'ACADEMIC_SYNC',
          courseCode: courseCode,
          courseName: courseName,
          lecturer: lecturer,
          semester: 'Ganjil 2026/2027',
          syncedAt: now,
        ),
      );
    }

    final map = <String, AcademicScheduleBlock>{
      for (final b in _cachedAcademicBlocks) b.id: b,
    };
    for (final b in parsed) {
      map[b.id] = b;
    }
    _cachedAcademicBlocks = map.values.toList()
      ..sort((a, b) => a.startTime.compareTo(b.startTime));

    await _upsertAcademicBlocksRemote(parsed);
    return parsed.length;
  }

  static Future<void> _upsertAcademicBlocksRemote(
      List<AcademicScheduleBlock> blocks) async {
    if (blocks.isEmpty) return;
    try {
      await client.from('academic_schedules').upsert(
            blocks
                .map((b) => {
                      'id': b.id,
                      'room_id': b.roomId,
                      'start_time': b.startTime.toUtc().toIso8601String(),
                      'end_time': b.endTime.toUtc().toIso8601String(),
                      'reason': b.reason,
                      'source': b.source,
                      'course_code': b.courseCode,
                      'course_name': b.courseName,
                      'lecturer': b.lecturer,
                      'semester': b.semester,
                      'synced_at': b.syncedAt.toUtc().toIso8601String(),
                    })
                .toList(),
            onConflict: 'id',
          );
    } catch (_) {}
  }

  static Future<void> addAcademicBlock(AcademicScheduleBlock block) async {
    _cachedAcademicBlocks = [block, ..._cachedAcademicBlocks]
      ..sort((a, b) => a.startTime.compareTo(b.startTime));
    await _upsertAcademicBlocksRemote([block]);
  }

  static Future<void> removeAcademicBlock(String id) async {
    _cachedAcademicBlocks = _cachedAcademicBlocks.where((b) => b.id != id).toList();
    try {
      await client.from('academic_schedules').delete().eq('id', id);
    } catch (_) {}
  }

  /// Tarik data sinkronisasi tambahan (Guilds, Bot Integrations, Logs, SIAKAD) dari Supabase
  static Future<void> syncExtrasFromSupabase() async {
    await getGuilds();
    try {
      final intRows = await client.from('bot_integrations').select();
      if (intRows.isNotEmpty) {
        final discordInts = intRows
            .map((r) => IntegrationWebhookModel.fromJson(
                Map<String, dynamic>.from(r)))
            .where((c) => c.channel.toUpperCase() == 'DISCORD')
            .toList();
        if (discordInts.isNotEmpty) {
          _cachedIntegrations = discordInts;
        }
      }
    } catch (_) {}

    try {
      final logRows = await client
          .from('external_notification_logs')
          .select()
          .order('created_at', ascending: false)
          .limit(60);
      if (logRows.isNotEmpty) {
        final discordLogs = logRows
            .map((r) => ExternalNotificationLogModel.fromJson(
                Map<String, dynamic>.from(r)))
            .where((l) => l.channel.toUpperCase() == 'DISCORD')
            .toList();
        if (discordLogs.isNotEmpty) {
          _cachedExternalLogs = discordLogs;
        }
      }
    } catch (_) {}

    try {
      final acadRows = await client
          .from('academic_schedules')
          .select()
          .order('start_time', ascending: true);
      _cachedAcademicBlocks = acadRows.map((r) {
        final m = Map<String, dynamic>.from(r);
        return AcademicScheduleBlock(
          id: m['id']?.toString() ?? '',
          roomId: m['room_id']?.toString() ?? '',
          startTime:
              DateTime.tryParse(m['start_time']?.toString() ?? '')?.toLocal() ??
                  DateTime.now(),
          endTime:
              DateTime.tryParse(m['end_time']?.toString() ?? '')?.toLocal() ??
                  DateTime.now().add(const Duration(hours: 2)),
          reason: m['reason']?.toString() ?? '',
          source: m['source']?.toString() ?? 'ACADEMIC_SYNC',
          courseCode: m['course_code']?.toString(),
          courseName: m['course_name']?.toString(),
          lecturer: m['lecturer']?.toString(),
          semester: m['semester']?.toString(),
          syncedAt:
              DateTime.tryParse(m['synced_at']?.toString() ?? '')?.toLocal() ??
                  DateTime.now(),
        );
      }).toList();
    } catch (_) {}
  }

  // ==========================================
  // 5. INTEGRASI BOT WHATSAPP (WAHA) & DISCORD
  // ==========================================

  static void saveIntegration(IntegrationWebhookModel updated) {
    final stamped = updated.copyWith(updatedAt: DateTime.now());
    final idx = _cachedIntegrations.indexWhere((i) => i.id == stamped.id);
    if (idx >= 0) {
      _cachedIntegrations[idx] = stamped;
    } else {
      _cachedIntegrations = [stamped, ..._cachedIntegrations];
    }

    unawaited(() async {
      try {
        await client.from('bot_integrations').upsert(stamped.toJson());
      } catch (_) {}
    }());
  }

  static String _normalizeWahaChatId(String rawTarget) {
    final trimmed = rawTarget.trim();
    if (trimmed.isEmpty) return '';
    if (trimmed.contains('@')) return trimmed;
    final digits = trimmed.replaceAll(RegExp(r'\D'), '');
    if (digits.isEmpty) return trimmed;
    if (digits.startsWith('0')) return '62${digits.substring(1)}@c.us';
    return '$digits@c.us';
  }

  static String _resolveWahaEndpoint(String webhookUrl) {
    final clean = webhookUrl.trim().replaceAll(RegExp(r'/+$'), '');
    if (RegExp(r'/api/sendText$', caseSensitive: false).hasMatch(clean) ||
        RegExp(r'/api/send', caseSensitive: false).hasMatch(clean)) {
      return clean;
    }
    return '$clean/api/sendText';
  }

  static Future<({String status, String? note})> dispatchExternalNotification({
    required String eventType,
    required String title,
    required String message,
    String? channelFilter,
    bool forceTest = false,
    IntegrationWebhookModel? overrideConfig,
  }) async {
    final List<IntegrationWebhookModel> active = overrideConfig != null
        ? [overrideConfig]
        : _cachedIntegrations.where((cfg) {
            if (cfg.channel.toUpperCase() != 'DISCORD') return false;
            if (!forceTest && !cfg.enabled) return false;
            if (channelFilter != null && cfg.channel != channelFilter) {
              return false;
            }
            if (forceTest) return true;
            return cfg.events.contains(eventType);
          }).toList();

    String lastStatus = 'SIMULATED';
    String? lastNote;

    for (final cfg in active) {
      final webhookUrl = cfg.webhookUrl.trim();
      final preview = cfg.channel == 'DISCORD'
          ? '[Discord Embed -> ${cfg.targetGroup}] **$title**\n$message'
          : '[WhatsApp Bot -> ${cfg.targetGroup}] *$title*\n$message';

      String status = 'SIMULATED';
      String? note;

      final isDemoUrl = webhookUrl.isEmpty ||
          webhookUrl.contains('sandbox-demo') ||
          webhookUrl.contains('demo-gateway') ||
          webhookUrl.contains('example.com');

      if (isDemoUrl) {
        status = 'SIMULATED';
        note =
            'Mode SIMULASI (ganti Webhook URL demo dengan URL asli Discord/WAHA untuk kirim live).';
      } else if (cfg.channel == 'DISCORD') {
        final isDiscordUrl = RegExp(
                r'^https://(discord\.com|discordapp\.com)/api/webhooks/')
            .hasMatch(webhookUrl);
        if (!isDiscordUrl) {
          status = 'FAILED';
          note =
              'URL Discord Webhook tidak valid. Harus diawali https://discord.com/api/webhooks/...';
        } else {
          try {
            final res = await http
                .post(
                  Uri.parse(webhookUrl),
                  headers: {'Content-Type': 'application/json'},
                  body: jsonEncode({
                    'username': 'GuildSpace Campus Bot',
                    'embeds': [
                      {
                        'title': title,
                        'description': message,
                        'color': 0x0d9488,
                        'footer': {'text': 'GuildSpace • $eventType'},
                        'timestamp': DateTime.now().toUtc().toIso8601String(),
                      }
                    ],
                  }),
                )
                .timeout(const Duration(seconds: 12));

            if (res.statusCode >= 200 && res.statusCode < 300) {
              status = 'SENT';
              note = 'Berhasil terkirim LIVE ke channel Discord!';
            } else {
              status = 'FAILED';
              note = 'Discord menolak webhook (HTTP ${res.statusCode}).';
            }
          } catch (e) {
            status = 'FAILED';
            note = 'Gagal menghubungi Discord: $e';
          }
        }
      } else {
        // WHATSAPP (WAHA / Gateway HTTP)
        if (!RegExp(r'^https?://.+').hasMatch(webhookUrl)) {
          status = 'FAILED';
          note = 'URL Gateway WA harus diawali http:// atau https://';
        } else {
          final formattedText =
              '*$title*\n$message\n\n_Dikirim otomatis oleh GuildSpace Bot_';
          final isWaha = RegExp(r'/api/sendText', caseSensitive: false)
                  .hasMatch(webhookUrl) ||
              RegExp(r'localhost|127\.0\.0\.1|10\.0\.2\.2|waha',
                      caseSensitive: false)
                  .hasMatch(webhookUrl) ||
              cfg.wahaSession.trim().isNotEmpty;

          final endpoint =
              isWaha ? _resolveWahaEndpoint(webhookUrl) : webhookUrl;
          final headers = <String, String>{
            'Content-Type': 'application/json',
          };
          final key = (cfg.apiKey ?? '').trim();
          if (key.isNotEmpty) {
            if (isWaha) {
              headers['X-Api-Key'] = key;
            } else {
              headers['Authorization'] = key;
            }
          }

          final payload = isWaha
              ? {
                  'session': cfg.wahaSession.trim().isNotEmpty
                      ? cfg.wahaSession.trim()
                      : 'default',
                  'chatId': _normalizeWahaChatId(cfg.targetGroup),
                  'text': formattedText,
                }
              : {
                  'to': cfg.targetGroup,
                  'target': cfg.targetGroup,
                  'event': eventType,
                  'text': formattedText,
                  'message': formattedText,
                };

          try {
            final res = await http
                .post(
                  Uri.parse(endpoint),
                  headers: headers,
                  body: jsonEncode(payload),
                )
                .timeout(const Duration(seconds: 12));

            if (res.statusCode >= 200 && res.statusCode < 300) {
              status = 'SENT';
              note = isWaha
                  ? 'Berhasil terkirim LIVE via WAHA (session: ${cfg.wahaSession})!'
                  : 'Berhasil terkirim LIVE ke WhatsApp Gateway!';
            } else {
              status = 'FAILED';
              note = 'Gateway WA mengembalikan HTTP ${res.statusCode}.';
            }
          } catch (e) {
            status = 'FAILED';
            note =
                'Gagal terhubung ke WAHA/Gateway ($e). Catatan: di HP Android, ganti localhost dengan IP laptop/VPS kamu.';
          }
        }
      }

      lastStatus = status;
      lastNote = note;

      final logEntry = ExternalNotificationLogModel(
        id: 'ext-${DateTime.now().millisecondsSinceEpoch}-${cfg.channel}',
        channel: cfg.channel,
        eventType: eventType,
        recipient: cfg.targetGroup,
        title: title,
        payloadPreview:
            status == 'FAILED' ? '$preview\n\n[Error] $note' : preview,
        status: status,
        createdAt: DateTime.now(),
      );

      _cachedExternalLogs = [logEntry, ..._cachedExternalLogs];
      unawaited(() async {
        try {
          await client
              .from('external_notification_logs')
              .upsert(logEntry.toJson());
        } catch (_) {}
      }());
    }

    return (status: lastStatus, note: lastNote);
  }

  // ==========================================
  // 6. REPORT AUTO SCHEDULE
  // ==========================================

  static void saveReportSchedule(ReportAutoScheduleModel schedule) {
    _reportSchedule = schedule;
  }

  // ==========================================
  // STORAGE (FILE PICKER & UPLOAD SURAT IZIN)
  // ==========================================

  static final Map<String, List<int>> _attachmentBytesCache = {};

  static void cacheAttachmentBytes(String identifier, List<int> bytes) {
    _attachmentBytesCache[identifier] = bytes;
  }

  static List<int>? getAttachmentBytes(String identifier) {
    return _attachmentBytesCache[identifier];
  }

  static Future<String?> uploadRoomImage({
    required String fileName,
    required List<int> fileBytes,
  }) async {
    final safeName = fileName.replaceAll(RegExp(r'[^a-zA-Z0-9._-]'), '_');
    final storagePath = 'rooms/${DateTime.now().millisecondsSinceEpoch}_$safeName';

    for (final bucket in const ['room-images', 'booking-documents']) {
      try {
        await client.storage.from(bucket).uploadBinary(
              storagePath,
              fileBytes as dynamic,
              fileOptions: const FileOptions(upsert: true),
            );
        final publicUrl = client.storage.from(bucket).getPublicUrl(storagePath);
        if (publicUrl.isNotEmpty) {
          return publicUrl;
        }
      } catch (_) {}
    }
    return null;
  }

  /// Tambah / Perbarui Ruangan (Khusus Admin Sarpras)
  static Future<void> saveRoom(
    RoomModel room, {
    String roomType = 'KELAS',
    double baseKwhPerHour = 1.5,
  }) async {
    if (!_currentUser.isAdmin) {
      throw Exception('Hanya Admin Sarpras yang berwenang mengelola ruangan.');
    }

    final idx = _cachedRooms.indexWhere((r) => r.id == room.id);
    if (idx >= 0) {
      _cachedRooms[idx] = room;
    } else {
      _cachedRooms = [room, ..._cachedRooms];
    }
    _roomsStreamController.add(List.from(_cachedRooms));

    final basePayload = {
      'id': room.id,
      'name': room.name,
      'building': room.building,
      'floor': room.floor,
      'capacity': room.capacity,
      'facilities': room.facilities,
      'status': room.status,
      'opening_hour': room.openingHour,
      'closing_hour': room.closingHour,
      'image_url': room.imageUrl,
      'description': room.description,
    };

    try {
      await client.from('rooms').upsert({
        ...basePayload,
        'room_type': roomType,
        'base_kwh_per_hour': baseKwhPerHour,
      });
    } catch (_) {
      try {
        await client.from('rooms').upsert(basePayload);
      } catch (_) {}
    }

    unawaited(getRooms());
  }

  /// Ubah Status Ruangan (ACTIVE / MAINTENANCE / INACTIVE) - Khusus Admin
  static Future<void> toggleRoomStatus(String roomId, String newStatus) async {
    if (!_currentUser.isAdmin) {
      throw Exception(
          'Hanya Admin Sarpras yang berwenang mengubah status ruangan.');
    }

    final idx = _cachedRooms.indexWhere((r) => r.id == roomId);
    if (idx >= 0) {
      final old = _cachedRooms[idx];
      _cachedRooms[idx] = RoomModel(
        id: old.id,
        name: old.name,
        building: old.building,
        floor: old.floor,
        capacity: old.capacity,
        facilities: old.facilities,
        status: newStatus,
        openingHour: old.openingHour,
        closingHour: old.closingHour,
        imageUrl: old.imageUrl,
        description: old.description,
        latitude: old.latitude,
        longitude: old.longitude,
        geofenceRadiusMeters: old.geofenceRadiusMeters,
      );
      _roomsStreamController.add(List.from(_cachedRooms));
    }

    try {
      await client
          .from('rooms')
          .update({'status': newStatus}).eq('id', roomId);
      unawaited(getRooms());
    } catch (_) {}
  }

  static Future<String?> uploadUserAvatar({
    required String fileName,
    required Uint8List fileBytes,
  }) async {
    final sbUser = client.auth.currentUser;
    if (sbUser == null) {
      throw Exception('Sesi login tidak ditemukan. Silakan login kembali.');
    }
    if (fileBytes.lengthInBytes > 2 * 1024 * 1024) {
      throw Exception('Ukuran foto profil maksimal 2MB.');
    }

    final lower = fileName.toLowerCase();
    final String ext;
    final String contentType;
    if (lower.endsWith('.png')) {
      ext = 'png';
      contentType = 'image/png';
    } else if (lower.endsWith('.webp')) {
      ext = 'webp';
      contentType = 'image/webp';
    } else if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) {
      ext = 'jpg';
      contentType = 'image/jpeg';
    } else {
      throw Exception('Format foto harus JPG, PNG, atau WebP.');
    }

    final ts = DateTime.now().millisecondsSinceEpoch;
    final storagePath = '${sbUser.id}/avatar_$ts.$ext';

    await client.storage.from('avatars').uploadBinary(
          storagePath,
          fileBytes,
          fileOptions: FileOptions(
            upsert: true,
            contentType: contentType,
            cacheControl: '3600',
          ),
        );

    final publicUrl = client.storage.from('avatars').getPublicUrl(storagePath);
    if (publicUrl.isEmpty) {
      throw Exception('Gagal mendapatkan URL publik foto profil.');
    }
    return '$publicUrl?t=$ts';
  }

  /// Perbarui nama tampilan (`full_name`), nomor kontak (`phone`), dan/atau foto profil (`avatar_url`) di public.profiles.
  /// Kolom `role` tidak pernah disentuh (dilindungi RLS & trigger).
  static Future<UserModel> updateCurrentUserProfile({
    required String fullName,
    String? phone,
    Uint8List? avatarBytes,
    String? avatarFileName,
    bool resetToGoogleAvatar = false,
  }) async {
    final cleanName = fullName.trim();
    if (cleanName.isEmpty) {
      throw Exception('Nama tampilan tidak boleh kosong.');
    }
    if (cleanName.length > 100) {
      throw Exception('Nama tampilan maksimal 100 karakter.');
    }
    final cleanPhone = (phone ?? '').trim();
    if (cleanPhone.length > 20) {
      throw Exception('Nomor WhatsApp / Telepon maksimal 20 karakter.');
    }

    final sbUser = client.auth.currentUser;
    if (sbUser == null) {
      throw Exception('Sesi login tidak ditemukan. Silakan login kembali.');
    }

    String? nextAvatarUrl = _currentUser.avatarUrl;
    if (avatarBytes != null && avatarFileName != null) {
      nextAvatarUrl = await uploadUserAvatar(
        fileName: avatarFileName,
        fileBytes: avatarBytes,
      );
    } else if (resetToGoogleAvatar) {
      final meta = sbUser.userMetadata ?? const <String, dynamic>{};
      nextAvatarUrl =
          (meta['avatar_url'] as String?) ?? (meta['picture'] as String?);
    }

    await client
        .from('profiles')
        .update({
          'full_name': cleanName,
          'phone': cleanPhone.isEmpty ? null : cleanPhone,
          'avatar_url': nextAvatarUrl,
        })
        .eq('id', sbUser.id);

    final refreshed = await getCurrentUserProfile();
    _currentUser = refreshed ??
        _currentUser.copyWith(
          name: cleanName,
          phone: cleanPhone.isEmpty ? null : cleanPhone,
          clearPhone: cleanPhone.isEmpty,
          avatarUrl: nextAvatarUrl,
          clearAvatar: nextAvatarUrl == null,
        );
    _userStreamController.add(_currentUser);
    return _currentUser;
  }

  /// Unggah foto KTM (Mahasiswa) atau KTD/Surat Tugas (Dosen) & kirim pengajuan ke Admin UII
  static Future<UserModel> submitIdentityVerification({
    required String requestedRole, // 'MAHASISWA' atau 'DOSEN'
    required String fullName,
    required String nimNip,
    required String faculty,
    required String studyProgram,
    String? cohortYear,
    String? phone,
    required String fileName,
    required Uint8List fileBytes,
  }) async {
    final cleanName = fullName.trim();
    final cleanNim = nimNip.trim();
    if (cleanName.isEmpty || cleanNim.isEmpty) {
      throw Exception('Nama lengkap dan NIM/NIDN wajib diisi.');
    }
    if (fileBytes.lengthInBytes > 5 * 1024 * 1024) {
      throw Exception('Ukuran foto KTM/KTD maksimal 5 MB.');
    }

    final lower = fileName.toLowerCase();
    final String ext;
    final String contentType;
    if (lower.endsWith('.png')) {
      ext = 'png';
      contentType = 'image/png';
    } else if (lower.endsWith('.webp')) {
      ext = 'webp';
      contentType = 'image/webp';
    } else if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) {
      ext = 'jpg';
      contentType = 'image/jpeg';
    } else {
      throw Exception('Format foto harus JPG, PNG, atau WebP.');
    }

    final sbUser = client.auth.currentUser;
    if (sbUser == null) {
      throw Exception('Sesi login tidak ditemukan. Silakan masuk ulang.');
    }

    final ts = DateTime.now().millisecondsSinceEpoch;
    final uploadTargets = <({String bucket, String path})>[
      (bucket: 'identity-cards', path: '${sbUser.id}/id_card_$ts.$ext'),
      (bucket: 'avatars', path: '${sbUser.id}/id_card_$ts.$ext'),
      (bucket: 'booking-documents', path: '${sbUser.id}_id_card_$ts.$ext'),
    ];

    String? uploadedPublicUrl;
    String lastUploadError = '';

    for (final target in uploadTargets) {
      try {
        await client.storage.from(target.bucket).uploadBinary(
              target.path,
              fileBytes,
              fileOptions: FileOptions(
                upsert: true,
                contentType: contentType,
                cacheControl: '3600',
              ),
            );
        final publicUrl =
            client.storage.from(target.bucket).getPublicUrl(target.path);
        if (publicUrl.isNotEmpty) {
          uploadedPublicUrl = '$publicUrl?t=$ts';
          break;
        }
      } catch (e) {
        lastUploadError = e.toString();
      }
    }

    if (uploadedPublicUrl == null) {
      throw Exception(
        'Gagal mengunggah foto kartu ($lastUploadError). Pastikan migrasi SQL 20261207_uii_identity_verification.sql sudah dijalankan di Supabase Dashboard -> SQL Editor (atau gunakan foto <= 2 MB).',
      );
    }

    final isDosen = requestedRole.toUpperCase() == 'DOSEN';
    final idCardType = isDosen ? 'KTD' : 'KTM';
    final reqRoleDb = isDosen ? 'dosen' : 'mahasiswa';
    final dept = '$studyProgram - $faculty';

    try {
      await client.from('profiles').update({
        'full_name': cleanName,
        'nim_nip': cleanNim,
        'requested_role': reqRoleDb,
        'institution': UiiDirectory.institutionName,
        'faculty': faculty,
        'study_program': studyProgram,
        'cohort_year': isDosen ? null : cohortYear,
        'department': dept,
        'phone': (phone ?? '').trim().isEmpty ? null : phone!.trim(),
        'id_card_url': uploadedPublicUrl,
        'id_card_type': idCardType,
        'verification_status': 'PENDING',
        'verification_submitted_at': DateTime.now().toUtc().toIso8601String(),
        'verification_rejection_reason': null,
      }).eq('id', sbUser.id);
    } catch (e) {
      final lowerMsg = e.toString().toLowerCase();
      if (lowerMsg.contains('does not exist') ||
          lowerMsg.contains('schema cache') ||
          lowerMsg.contains('column')) {
        throw Exception(
          'Kolom verifikasi pada tabel profiles belum dibuat. Jalankan file SQL 20261207_uii_identity_verification.sql di Supabase Dashboard -> SQL Editor.',
        );
      }
      rethrow;
    }

    final refreshed = await getCurrentUserProfile();
    if (refreshed != null) {
      _currentUser = refreshed;
      _userStreamController.add(_currentUser);
    }
    return _currentUser;
  }

  /// Ambil daftar pengajuan verifikasi identitas (khusus Admin UII)
  static Future<List<UserModel>> getVerificationRequests() async {
    final rows = await client
        .from('profiles')
        .select()
        .neq('role', 'admin')
        .order('verification_submitted_at', ascending: false);

    final list = (rows as List)
        .map((r) => UserModel.fromJson(Map<String, dynamic>.from(r)))
        .toList();
    final pendingCount =
        list.where((u) => u.verificationStatus == 'PENDING').length;
    _pendingVerificationCount = pendingCount;
    _pendingVerificationCountController.add(pendingCount);
    return list;
  }

  /// Admin menyetujui atau menolak pengajuan verifikasi identitas UII
  static Future<void> reviewIdentityVerification({
    required String targetUserId,
    required String decision, // 'APPROVED' atau 'REJECTED'
    String? rejectionReason,
  }) async {
    if (!_currentUser.isAdmin) {
      throw Exception(
          'Hanya Admin UII/Sarpras yang berwenang memverifikasi identitas.');
    }

    await client.rpc(
      'admin_review_identity_verification',
      params: {
        'p_target_user_id': targetUserId,
        'p_decision': decision.toUpperCase(),
        'p_rejection_reason':
            (rejectionReason ?? '').trim().isEmpty ? null : rejectionReason!.trim(),
      },
    );
    await refreshPendingVerificationCount();
  }

  static String _extractDisplayNameFromUrl(String rawUrl) {
    final uri = Uri.tryParse(rawUrl);
    final seg = (uri != null && uri.pathSegments.isNotEmpty)
        ? Uri.decodeComponent(uri.pathSegments.last)
        : rawUrl.split('/').last.split('?').first;
    final cleaned = seg.replaceFirst(RegExp(r'^\d{10,}_'), '');
    return cleaned.isNotEmpty ? cleaned : seg;
  }

  static Future<String?> uploadBookingDocument({
    required String fileName,
    required List<int> fileBytes,
  }) async {
    _attachmentBytesCache[fileName] = fileBytes;
    final bytes = Uint8List.fromList(fileBytes);
    final safeName =
        fileName.replaceAll(RegExp(r'[^a-zA-Z0-9._-]'), '_');
    final lower = safeName.toLowerCase();
    final ts = DateTime.now().millisecondsSinceEpoch;
    final uid = client.auth.currentUser?.id ?? 'shared';

    final String contentType;
    final bool isImage;
    String ext = 'jpg';
    if (lower.endsWith('.png')) {
      contentType = 'image/png';
      isImage = true;
      ext = 'png';
    } else if (lower.endsWith('.webp')) {
      contentType = 'image/webp';
      isImage = true;
      ext = 'webp';
    } else if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) {
      contentType = 'image/jpeg';
      isImage = true;
      ext = 'jpg';
    } else if (lower.endsWith('.pdf')) {
      contentType = 'application/pdf';
      isImage = false;
    } else if (lower.endsWith('.docx')) {
      contentType =
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
      isImage = false;
    } else if (lower.endsWith('.doc')) {
      contentType = 'application/msword';
      isImage = false;
    } else {
      contentType = 'application/octet-stream';
      isImage = false;
    }

    final uploadTargets = <({String bucket, String path})>[
      (bucket: 'booking-documents', path: '$uid/${ts}_$safeName'),
      if (isImage) ...[
        (bucket: 'identity-cards', path: '$uid/doc_$ts.$ext'),
        (bucket: 'avatars', path: '$uid/doc_$ts.$ext'),
      ],
    ];

    for (final target in uploadTargets) {
      try {
        await client.storage
            .from(target.bucket)
            .uploadBinary(
              target.path,
              bytes,
              fileOptions: FileOptions(
                upsert: true,
                contentType: contentType,
                cacheControl: '3600',
              ),
            )
            .timeout(const Duration(seconds: 8));
        final publicUrl =
            client.storage.from(target.bucket).getPublicUrl(target.path);
        if (publicUrl.isNotEmpty) {
          final finalUrl = '$publicUrl?t=$ts';
          _attachmentBytesCache[finalUrl] = fileBytes;
          _attachmentBytesCache[publicUrl] = fileBytes;
          return finalUrl;
        }
      } catch (e) {
        final msg = e.toString().toLowerCase();
        // Jika timeout atau gangguan jaringan, langsung hentikan agar tidak menunggu 3x lipat
        if (msg.contains('timeout') ||
            msg.contains('socket') ||
            msg.contains('failed host lookup') ||
            msg.contains('clientexception')) {
          break;
        }
        // Coba bucket fallback berikutnya jika bucket belum tersedia / ditolak policy
      }
    }

    // Fallback nama file lokal jika seluruh bucket offline / belum dimigrasi
    return fileName;
  }
}
