import 'package:flutter_test/flutter_test.dart';
import 'package:mobile_flutter/services/ml_service.dart';

void main() {
  group('MlInferenceService - Linear Regression Tests', () {
    test('calculates correct occupancy hours and baseline energy for KELAS', () {
      final payload = {
        'duration_hours': 2.0,
        'capacity': 36,
        'participant_count': 20,
        'room_type': 'KELAS',
        'user_role': 'DOSEN',
        'past_no_show_count': 0,
        'purpose': 'Kuliah Pemrograman Mobile',
      };

      final result = MlInferenceService.calculateLocalFallback(payload);

      // predOccupancy = 0.001372 + 2.0 * 1.149113 + 36 * 0.083321 = 5.3
      expect(result.linearRegression.predictedWeeklyOccupancyHours, equals(5.3));
      // Trained OLS energy for KELAS (dur=2, p=20)
      expect(result.linearRegression.estimatedEnergyKwh, equals(4.4));
    });

    test('applies LAB multiplier and high participant load for LAB rooms', () {
      final payload = {
        'duration_hours': 2.0,
        'capacity': 40,
        'participant_count': 30,
        'room_type': 'LAB',
        'user_role': 'DOSEN',
        'past_no_show_count': 0,
        'purpose': 'Praktikum Jaringan Komputer',
      };

      final result = MlInferenceService.calculateLocalFallback(payload);

      expect(result.linearRegression.estimatedEnergyKwh, greaterThan(9.0));
    });
  });

  group('MlInferenceService - Logistic Regression (No-Show Risk) Tests', () {
    test('predicts LOW risk for Dosen with 0 past no-show and short duration', () {
      final payload = {
        'duration_hours': 2.0,
        'capacity': 30,
        'participant_count': 20,
        'user_role': 'DOSEN', // bias = -0.25
        'past_no_show_count': 0,
        'purpose': 'Kuliah Umum',
      };

      final result = MlInferenceService.calculateLocalFallback(payload);

      expect(result.logisticRegression.isHighRisk, isFalse);
      expect(result.logisticRegression.riskLevel, equals('LOW'));
      expect(result.logisticRegression.noShowProbability, lessThan(0.50));
    });

    test('predicts HIGH risk for Mahasiswa with past no-shows', () {
      final payload = {
        'duration_hours': 3.0,
        'capacity': 30,
        'participant_count': 15,
        'user_role': 'MAHASISWA', // bias = +0.35
        'past_no_show_count': 2,    // + 2 * 1.15 = 2.30
        'purpose': 'Rapat Panitia',
      };

      final result = MlInferenceService.calculateLocalFallback(payload);

      expect(result.logisticRegression.isHighRisk, isTrue);
      expect(result.logisticRegression.riskLevel, equals('HIGH'));
      expect(result.logisticRegression.noShowProbability, greaterThanOrEqualTo(0.50));
    });

    test('long duration (> 4 hours) increases risk score', () {
      final normalPayload = {
        'duration_hours': 3.0,
        'capacity': 30,
        'participant_count': 15,
        'user_role': 'MAHASISWA',
        'past_no_show_count': 1,
        'purpose': 'Belajar Kelompok',
      };
      final longPayload = {
        'duration_hours': 5.0, // > 4 hours adds +0.45 to z
        'capacity': 30,
        'participant_count': 15,
        'user_role': 'MAHASISWA',
        'past_no_show_count': 1,
        'purpose': 'Belajar Kelompok',
      };

      final normalResult = MlInferenceService.calculateLocalFallback(normalPayload);
      final longResult = MlInferenceService.calculateLocalFallback(longPayload);

      expect(longResult.logisticRegression.noShowProbability,
          greaterThan(normalResult.logisticRegression.noShowProbability));
    });
  });

  group('MlInferenceService - Naive Bayes (NLP & Spam Classification) Tests', () {
    test('classifies AKADEMIK keywords correctly', () {
      final payload = {
        'duration_hours': 2.0,
        'capacity': 30,
        'participant_count': 20,
        'user_role': 'DOSEN',
        'past_no_show_count': 0,
        'purpose': 'Pelaksanaan Sidang Skripsi Mahasiswa',
      };

      final result = MlInferenceService.calculateLocalFallback(payload);

      expect(result.naiveBayes.predictedCategory, equals('AKADEMIK'));
      expect(result.naiveBayes.confidence, greaterThanOrEqualTo(0.90));
      expect(result.naiveBayes.isSpam, isFalse);
    });

    test('classifies ORMAWA keywords correctly', () {
      final payload = {
        'duration_hours': 2.0,
        'capacity': 30,
        'participant_count': 20,
        'user_role': 'MAHASISWA',
        'past_no_show_count': 0,
        'purpose': 'Rapat Pleno BEM Fakultas Teknik',
      };

      final result = MlInferenceService.calculateLocalFallback(payload);

      expect(result.naiveBayes.predictedCategory, equals('ORMAWA'));
      expect(result.naiveBayes.confidence, greaterThanOrEqualTo(0.90));
      expect(result.naiveBayes.isSpam, isFalse);
    });

    test('classifies SEMINAR keywords correctly', () {
      final payload = {
        'duration_hours': 3.0,
        'capacity': 50,
        'participant_count': 40,
        'user_role': 'DOSEN',
        'past_no_show_count': 0,
        'purpose': 'Workshop Artificial Intelligence & Big Data',
      };

      final result = MlInferenceService.calculateLocalFallback(payload);

      expect(result.naiveBayes.predictedCategory, equals('SEMINAR'));
      expect(result.naiveBayes.confidence, greaterThanOrEqualTo(0.90));
      expect(result.naiveBayes.isSpam, isFalse);
    });

    test('defaults to UMUM category when no specialized keyword matches', () {
      final payload = {
        'duration_hours': 1.0,
        'capacity': 30,
        'participant_count': 15,
        'user_role': 'DOSEN',
        'past_no_show_count': 0,
        'purpose': 'Diskusi Internal Koordinasi Tim Riset',
      };

      final result = MlInferenceService.calculateLocalFallback(payload);

      expect(result.naiveBayes.predictedCategory, equals('UMUM'));
      expect(result.naiveBayes.confidence, greaterThanOrEqualTo(0.80));
      expect(result.naiveBayes.isSpam, isFalse);
    });

    test('detects gibberish/keyboard-mash strings as spam + high risk + AUTO_REJECT', () {
      final gibberish = [
        'tes',
        'asdf testing ruangan halo',
        'asdasdasdada',
        'jkjkjkjkjk',
        'sdsdsdsdsd',
      ];
      for (final txt in gibberish) {
        final res = MlInferenceService.calculateLocalFallback({
          'duration_hours': 2.0,
          'capacity': 40,
          'participant_count': 30,
          'user_role': 'MAHASISWA',
          'past_no_show_count': 0,
          'purpose': txt,
        });
        expect(res.naiveBayes.isSpam, isTrue, reason: 'Failed spam check for $txt');
        expect(res.svm.recommendation, equals('AUTO_REJECT'));
        expect(res.logisticRegression.isHighRisk, isTrue);
      }
    });

    test('rejects "main futsal" and room mismatches while allowing "Rapat UKM Futsal"', () {
      final futsal = MlInferenceService.calculateLocalFallback({
        'duration_hours': 2.0,
        'capacity': 60,
        'participant_count': 25,
        'room_type': 'KELAS',
        'room_name': 'Smart Classroom 101',
        'user_role': 'MAHASISWA',
        'past_no_show_count': 0,
        'purpose': 'main futsal',
      });
      expect(futsal.svm.recommendation, equals('AUTO_REJECT'));
      expect(futsal.logisticRegression.isHighRisk, isTrue);

      final bandInLab = MlInferenceService.calculateLocalFallback({
        'duration_hours': 2.0,
        'capacity': 45,
        'participant_count': 20,
        'room_type': 'LAB',
        'room_name': 'Laboratorium Riset AI',
        'user_role': 'MAHASISWA',
        'past_no_show_count': 0,
        'purpose': 'Latihan Band & Musik',
      });
      expect(bandInLab.svm.recommendation, equals('AUTO_REJECT'));

      final rapatFutsal = MlInferenceService.calculateLocalFallback({
        'duration_hours': 2.0,
        'capacity': 30,
        'participant_count': 18,
        'room_type': 'RAPAT',
        'room_name': 'Ruang Rapat Senat',
        'user_role': 'MAHASISWA',
        'past_no_show_count': 0,
        'purpose': 'Rapat UKM Futsal',
      });
      expect(rapatFutsal.naiveBayes.isSpam, isFalse);
      expect(rapatFutsal.naiveBayes.predictedCategory, equals('ORMAWA'));
      expect(rapatFutsal.svm.recommendation, equals('AUTO_APPROVE'));
    });
  });

  group('MlInferenceService - SVM Recommendation Boundary Tests', () {
    test('recommends AUTO_APPROVE when conditions are optimal', () {
      final payload = {
        'duration_hours': 2.0,
        'capacity': 40,
        'participant_count': 25, // fill ratio = 25/40 = 62.5% (between 35% and 100%)
        'user_role': 'DOSEN',
        'past_no_show_count': 0,
        'purpose': 'Kuliah Pengantar Basis Data',
      };

      final result = MlInferenceService.calculateLocalFallback(payload);

      expect(result.svm.recommendation, equals('AUTO_APPROVE'));
      expect(result.svm.decisionReasons, anyElement(contains('Kapasitas proporsional')));
      expect(result.svm.decisionReasons, anyElement(contains('bebas catatan no-show')));
    });

    test('recommends AUTO_REJECT when capacity is exceeded (> 120%)', () {
      final payload = {
        'duration_hours': 2.0,
        'capacity': 30,
        'participant_count': 45, // fill ratio = 150% > 120%
        'user_role': 'MAHASISWA',
        'past_no_show_count': 0,
        'purpose': 'Seminar Nasional Teknologi',
      };

      final result = MlInferenceService.calculateLocalFallback(payload);

      expect(result.svm.recommendation, equals('AUTO_REJECT'));
      expect(result.svm.decisionReasons, anyElement(contains('melebihi kapasitas ruangan')));
    });

    test('recommends AUTO_REJECT when participant count is too small (< 10%)', () {
      final payload = {
        'duration_hours': 2.0,
        'capacity': 50,
        'participant_count': 2, // fill ratio = 4% < 10%
        'user_role': 'MAHASISWA',
        'past_no_show_count': 0,
        'purpose': 'Rapat Tim Inti',
      };

      final result = MlInferenceService.calculateLocalFallback(payload);

      expect(result.svm.recommendation, equals('AUTO_REJECT'));
      expect(result.svm.decisionReasons, anyElement(contains('Peserta terlalu sedikit')));
    });

    test('recommends AUTO_REJECT when text is identified as spam', () {
      final payload = {
        'duration_hours': 2.0,
        'capacity': 40,
        'participant_count': 25,
        'user_role': 'MAHASISWA',
        'past_no_show_count': 0,
        'purpose': 'asdf',
      };

      final result = MlInferenceService.calculateLocalFallback(payload);

      expect(result.svm.recommendation, equals('AUTO_REJECT'));
      expect(result.svm.decisionReasons, anyElement(contains('terdeteksi acak/gibberish/spam')));
    });

    test('recommends MANUAL_REVIEW for intermediate borderline cases', () {
      final payload = {
        'duration_hours': 2.0,
        'capacity': 40,
        'participant_count': 10, // fill ratio = 25% (between 10% and 35%)
        'user_role': 'MAHASISWA',
        'past_no_show_count': 0,
        'purpose': 'Rapat Persiapan Acara Divisi',
      };

      final result = MlInferenceService.calculateLocalFallback(payload);

      expect(result.svm.recommendation, equals('MANUAL_REVIEW'));
      expect(result.svm.decisionReasons, anyElement(contains('Memerlukan verifikasi jadwal')));
    });
  });

  group('MlInferenceService - evaluateBooking Fallback Resilience', () {
    test('gracefully falls back to local algorithm when Supabase is not configured', () async {
      final bundle = await MlInferenceService.evaluateBooking(
        roomId: 'room-123',
        capacity: 30,
        participantCount: 20,
        durationHours: 2.0,
        userRole: 'DOSEN',
        pastNoShowCount: 0,
        purpose: 'Praktikum Pemrograman Web',
      );

      expect(bundle, isNotNull);
      expect(bundle.naiveBayes.predictedCategory, equals('AKADEMIK'));
      expect(bundle.svm.recommendation, equals('AUTO_APPROVE'));
    });
  });
}

