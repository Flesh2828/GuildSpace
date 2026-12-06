import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_flutter/models/academic_schedule_model.dart';
import 'package:mobile_flutter/models/reservation_model.dart';
import 'package:mobile_flutter/models/room_model.dart';
import 'package:mobile_flutter/models/user_model.dart';
import 'package:mobile_flutter/services/mock_data.dart';
import 'package:mobile_flutter/services/supabase_service.dart';
import 'package:mobile_flutter/utils/qr_geofence_helper.dart';
import 'package:mobile_flutter/utils/report_exporter.dart';

void main() {
  group('GuildSpace 6 MVP Features Tests (Flutter)', () {
    test('Dynamic QR rotates every 30s and rejects stale tokens', () {
      final room = SeedData.initialRooms.first;
      final res = ReservationModel(
        id: 'GS-TEST-01',
        userId: 'usr-mhs1',
        roomId: room.id,
        userName: 'Hafidz',
        organization: 'GuildSpace Core',
        startTime: DateTime(2026, 12, 10, 9, 0),
        endTime: DateTime(2026, 12, 10, 11, 0),
        purpose: 'Rapat Sains Data',
        participantCount: 15,
        status: 'APPROVED',
        createdAt: DateTime(2026, 12, 9, 10, 0),
        room: room,
      );

      final now = DateTime(2026, 12, 10, 9, 5);
      final dynamicQr = QrGeofenceHelper.generateDynamicToken(res, room: room, now: now);

      expect(dynamicQr.token.startsWith('GS-DYN-'), isTrue);
      expect(QrGeofenceHelper.verifyDynamicToken(res, dynamicQr.token, now: now), isTrue);
      expect(
        QrGeofenceHelper.verifyDynamicToken(
          res,
          dynamicQr.token,
          now: now.add(const Duration(minutes: 2)),
        ),
        isFalse,
      );
    });

    test('Geofencing validates inside radius and rejects remote anti-cheat coordinates', () {
      final room = RoomModel(
        id: 'room-geo',
        name: 'Lab AI',
        building: 'Gedung Sains',
        floor: 2,
        capacity: 40,
        facilities: const ['Proyektor'],
        status: 'ACTIVE',
        openingHour: '08:00',
        closingHour: '17:00',
        latitude: -7.77121,
        longitude: 110.37831,
        geofenceRadiusMeters: 60,
      );

      final inside = QrGeofenceHelper.validateGeofence(
        userLat: -7.77121 + 0.00008,
        userLng: 110.37831 + 0.00005,
        room: room,
      );
      expect(inside.valid, isTrue);
      expect(inside.distanceMeters, lessThan(25));

      final outside = QrGeofenceHelper.validateGeofence(
        userLat: -7.77121 + 0.004,
        userLng: 110.37831 + 0.0005,
        room: room,
      );
      expect(outside.valid, isFalse);
      expect(outside.distanceMeters, greaterThan(300));
    });

    test('Auto-release identifies approved bookings past 15 minutes without check-in', () {
      final res = ReservationModel(
        id: 'GS-AUTO-1',
        userId: 'usr-mhs1',
        roomId: 'room-lab-ai',
        userName: 'Xiao Xiu',
        organization: 'DPM',
        startTime: DateTime(2026, 12, 10, 9, 0),
        endTime: DateTime(2026, 12, 10, 11, 0),
        purpose: 'Rapat',
        participantCount: 10,
        status: 'APPROVED',
        createdAt: DateTime(2026, 12, 9, 9, 0),
      );

      expect(
        QrGeofenceHelper.isEligibleForAutoRelease(res, now: DateTime(2026, 12, 10, 9, 10)),
        isFalse,
      );
      expect(
        QrGeofenceHelper.isEligibleForAutoRelease(res, now: DateTime(2026, 12, 10, 9, 16)),
        isTrue,
      );
    });

    test('Google OAuth User Profile, Guild Hub, Academic Sync & Sarpras Report Exporter work end-to-end', () async {
      final oauthUser = UserModel.fromJson({
        'id': 'sb-user-25523049',
        'full_name': 'Hafidz Taufiqurrahman',
        'email': '25523049@students.uii.ac.id',
        'role': 'mahasiswa',
        'nim_nip': '25523049',
      });
      SupabaseService.setCurrentUser(oauthUser);
      expect(SupabaseService.isAuthenticated, isTrue);
      expect(SupabaseService.currentUser.nimNip, equals('25523049'));
      expect(SupabaseService.currentUser.role, equals('MAHASISWA'));

      final guild = SupabaseService.createGuild(
        name: 'Tim Sains Data Flutter',
        category: 'TIM_PROYEK',
        description: 'Riset GuildSpace Mobile',
      );
      expect(guild.members.length, equals(1));

      final agenda = SupabaseService.addGuildAgenda(
        guildId: guild.id,
        title: 'Review Arsitektur Mobile',
        description: 'Sinkronisasi fitur MVP',
        startTime: DateTime(2026, 12, 20, 10, 0),
        endTime: DateTime(2026, 12, 20, 12, 0),
      );
      expect(agenda.title, equals('Review Arsitektur Mobile'));

      final syncedCount = SupabaseService.syncAcademicSchedulesFromSiakad();
      expect(syncedCount, greaterThan(0));

      final blocks = [
        AcademicScheduleBlock(
          id: 'acad-t1',
          roomId: SeedData.initialRooms.first.id,
          startTime: DateTime(2026, 12, 20, 8, 0),
          endTime: DateTime(2026, 12, 20, 10, 0),
          reason: 'Kuliah Reguler IF201',
          syncedAt: DateTime.now(),
        ),
      ];
      final summary = SarprasReportExporter.computeSummary(
        rooms: SeedData.initialRooms,
        reservations: SeedData.getInitialReservations(),
        academicBlocks: blocks,
      );
      expect(summary.documentNumber, contains('SARPRAS/GS/'));
      final csv = SarprasReportExporter.buildCsvReport(
        rooms: SeedData.initialRooms,
        reservations: SeedData.getInitialReservations(),
        academicBlocks: blocks,
      );
      expect(csv, contains('LAPORAN RESMI UTILISASI RUANG GUILDSPACE'));
    });
  });
}
