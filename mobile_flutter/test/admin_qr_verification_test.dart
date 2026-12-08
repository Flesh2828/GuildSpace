import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_flutter/models/reservation_model.dart';
import 'package:mobile_flutter/services/mock_data.dart';
import 'package:mobile_flutter/utils/qr_geofence_helper.dart';

void main() {
  group('Admin QR Proof & Multi-Format Parser Tests (Flutter)', () {
    test('generateProofQr & verifyProofToken match Web GS2|... and GS-PROOF-... format', () {
      final room = SeedData.initialRooms.first;
      final res = ReservationModel(
        id: 'GS-QR-101',
        userId: 'usr-mhs1',
        roomId: room.id,
        userName: 'Xiao Xiu',
        organization: 'DPM UII',
        startTime: DateTime(2026, 12, 27, 9, 0),
        endTime: DateTime(2026, 12, 27, 11, 0),
        purpose: 'Rapat Koordinasi',
        participantCount: 25,
        status: 'PENDING',
        createdAt: DateTime(2026, 12, 26, 10, 0),
        room: room,
      );

      final proof = QrGeofenceHelper.generateProofQr(res);
      expect(RegExp(r'^GS-PROOF-[A-F0-9]{8}$').hasMatch(proof.proofToken), isTrue);
      expect(proof.qrPayload, 'GS2|GS-QR-101|${room.id}|${proof.proofToken}');

      expect(QrGeofenceHelper.verifyProofToken(res, proof.proofToken), isTrue);
      expect(
        QrGeofenceHelper.verifyProofToken(res, proof.proofToken.toLowerCase()),
        isTrue,
      );
      expect(QrGeofenceHelper.verifyProofToken(res, 'GS-PROOF-00000000'), isFalse);
      expect(QrGeofenceHelper.verifyProofToken(res, ''), isFalse);

      final otherRoomRes = res.copyWith(roomId: 'room-other');
      expect(
        QrGeofenceHelper.verifyProofToken(otherRoomRes, proof.proofToken),
        isFalse,
      );
    });

    test('parseQrPayload handles COMPACT_V2, JSON_V2, URL, MANUAL_ID, and invalid inputs', () {
      final room = SeedData.initialRooms.first;
      final res = ReservationModel(
        id: 'GS-202',
        userId: 'usr-dosen',
        roomId: room.id,
        userName: 'Dr. Maya Anggraini',
        organization: 'Informatika UII',
        startTime: DateTime(2026, 12, 28, 8, 0),
        endTime: DateTime(2026, 12, 28, 10, 0),
        purpose: 'Kuliah Umum AI',
        participantCount: 40,
        status: 'PENDING',
        createdAt: DateTime(2026, 12, 26, 12, 0),
        room: room,
      );

      final proof = QrGeofenceHelper.generateProofQr(res);
      final dyn = QrGeofenceHelper.generateDynamicToken(res, room: room);

      // 1. COMPACT_V2
      final pCompact = QrGeofenceHelper.parseQrPayload(proof.qrPayload);
      expect(pCompact.valid, isTrue);
      expect(pCompact.source, 'COMPACT_V2');
      expect(pCompact.reservationId, 'GS-202');
      expect(pCompact.roomId, room.id);
      expect(pCompact.proofToken, proof.proofToken);

      // 2. JSON_V2 (Web / Flutter)
      final pJson = QrGeofenceHelper.parseQrPayload(dyn.payloadJson);
      expect(pJson.valid, isTrue);
      expect(pJson.source, 'JSON_V2');
      expect(pJson.reservationId, 'GS-202');
      expect(pJson.proofToken, proof.proofToken);
      expect(pJson.dynamicToken, dyn.token);

      // 3. URL
      final pUrl = QrGeofenceHelper.parseQrPayload(
        'https://guildspace.ac.id/checkin/verify?id=GS-202&roomId=${room.id}&proofToken=${proof.proofToken}',
      );
      expect(pUrl.valid, isTrue);
      expect(pUrl.source, 'URL');
      expect(pUrl.reservationId, 'GS-202');
      expect(pUrl.proofToken, proof.proofToken);

      // 4. MANUAL_ID
      final pManual = QrGeofenceHelper.parseQrPayload('gs-202');
      expect(pManual.valid, isTrue);
      expect(pManual.source, 'MANUAL_ID');
      expect(pManual.reservationId, 'GS-202');

      // Invalid
      expect(QrGeofenceHelper.parseQrPayload('').valid, isFalse);
      expect(QrGeofenceHelper.parseQrPayload('random-invalid-text').valid, isFalse);
      expect(QrGeofenceHelper.parseQrPayload('GS2|incomplete').valid, isFalse);
    });
  });
}
