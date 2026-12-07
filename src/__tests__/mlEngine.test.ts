import { describe, it, expect, vi } from 'vitest';
import {
  evaluateGuildSpaceMl,
  evaluateGuildSpaceMlAsync,
  extractMlReservationFields,
  inferRoomType,
} from '@/lib/mlEngine';

describe('GuildSpace ML Engine (Web Parity with Flutter)', () => {

  describe('inferRoomType', () => {
    it('detects LAB, AUDITORIUM, RAPAT, and default KELAS', () => {
      expect(inferRoomType('Laboratorium Riset AI')).toBe('LAB');
      expect(inferRoomType('Auditorium Utama Graha Wiyata')).toBe('AUDITORIUM');
      expect(inferRoomType('Ruang Rapat Senat')).toBe('RAPAT');
      expect(inferRoomType('Smart Classroom 101')).toBe('KELAS');
      expect(inferRoomType('Ruangan Umum', 'LAB')).toBe('LAB');
    });
  });

  describe('evaluateGuildSpaceMl (Local Heuristic Engine)', () => {
    it('classifies AKADEMIK, ORMAWA, SEMINAR, and detects spam via Naive Bayes', () => {
      const akademik = evaluateGuildSpaceMl({
        purpose: 'Praktikum Algoritma dan Kuliah Dosen Informatika',
        participantCount: 30,
        capacity: 45,
        durationHours: 2,
        userRole: 'DOSEN',
      });
      expect(akademik.naiveBayes.predictedCategory).toBe('AKADEMIK');
      expect(akademik.naiveBayes.isSpam).toBe(false);

      const ormawa = evaluateGuildSpaceMl({
        purpose: 'Rapat Koordinasi BEM & Sidang Pleno Himpunan',
        participantCount: 40,
        capacity: 60,
        durationHours: 2,
        userRole: 'MAHASISWA',
      });
      expect(ormawa.naiveBayes.predictedCategory).toBe('ORMAWA');
      expect(ormawa.naiveBayes.isSpam).toBe(false);

      const seminar = evaluateGuildSpaceMl({
        purpose: 'Seminar Nasional & Workshop Cloud Computing',
        participantCount: 150,
        capacity: 250,
        durationHours: 3,
        userRole: 'MAHASISWA',
      });
      expect(seminar.naiveBayes.predictedCategory).toBe('SEMINAR');

      const spam = evaluateGuildSpaceMl({
        purpose: 'asdf',
        participantCount: 20,
        capacity: 40,
        durationHours: 2,
        userRole: 'MAHASISWA',
      });
      expect(spam.naiveBayes.isSpam).toBe(true);
      expect(spam.svm.recommendation).toBe('AUTO_REJECT');
      expect(spam.logisticRegression.isHighRisk).toBe(true);
    });

    it('detects keyboard-mash and cyclic gibberish strings (asdasdasdada, jkjkjkjkjk, sdsdsdsdsd) as SPAM + HIGH no-show + AUTO_REJECT', () => {
      const gibberishInputs = [
        'asdasdasdada',
        'jkjkjkjkjk',
        'sdsdsdsdsd',
        'qwertyuiop',
        'mabar gabut',
        'djsfhksdfh',
      ];
      for (const txt of gibberishInputs) {
        const res = evaluateGuildSpaceMl({
          purpose: txt,
          participantCount: 30,
          capacity: 40,
          durationHours: 2,
          userRole: 'MAHASISWA',
          pastNoShowCount: 0,
        });
        expect(res.naiveBayes.isSpam, `Expected "${txt}" to be SPAM`).toBe(true);
        expect(res.svm.recommendation, `Expected "${txt}" to be AUTO_REJECT`).toBe('AUTO_REJECT');
        expect(res.logisticRegression.isHighRisk, `Expected "${txt}" to be HIGH no-show risk`).toBe(true);
      }

      const validShort = evaluateGuildSpaceMl({
        purpose: 'Rapat UKM',
        participantCount: 25,
        capacity: 40,
        durationHours: 2,
        userRole: 'MAHASISWA',
        pastNoShowCount: 0,
      });
      expect(validShort.naiveBayes.isSpam).toBe(false);
      expect(validShort.naiveBayes.predictedCategory).toBe('ORMAWA');
      expect(validShort.svm.recommendation).toBe('AUTO_APPROVE');
      expect(validShort.logisticRegression.isHighRisk).toBe(false);
    });

    it('rejects indoor physical sports & recreation ("main futsal", "tidur siang") while allowing "Rapat UKM Futsal"', () => {
      const futsalPlay = evaluateGuildSpaceMl({
        roomName: 'Smart Classroom 101',
        roomType: 'KELAS',
        purpose: 'main futsal',
        participantCount: 25,
        capacity: 40,
        durationHours: 2,
        userRole: 'MAHASISWA',
      });
      expect(futsalPlay.svm.isRoomMismatch).toBe(true);
      expect(futsalPlay.svm.recommendation).toBe('AUTO_REJECT');
      expect(futsalPlay.logisticRegression.isHighRisk).toBe(true);

      const tidur = evaluateGuildSpaceMl({
        roomName: 'Ruang Rapat Senat & Eksekutif',
        roomType: 'RAPAT',
        purpose: 'tidur siang',
        participantCount: 10,
        capacity: 30,
        durationHours: 2,
        userRole: 'MAHASISWA',
      });
      expect(tidur.svm.isRoomMismatch).toBe(true);
      expect(tidur.svm.recommendation).toBe('AUTO_REJECT');

      const bandInLab = evaluateGuildSpaceMl({
        roomName: 'Laboratorium Riset AI & Komputer Terpadu',
        roomType: 'LAB',
        purpose: 'Latihan Band & Musik Akustik',
        participantCount: 20,
        capacity: 45,
        durationHours: 2,
        userRole: 'MAHASISWA',
      });
      expect(bandInLab.svm.isRoomMismatch).toBe(true);
      expect(bandInLab.svm.recommendation).toBe('AUTO_REJECT');

      const bandInAula = evaluateGuildSpaceMl({
        roomName: 'Aula Kemahasiswaan & Seni',
        roomType: 'AUDITORIUM',
        purpose: 'Latihan Band & Musik Akustik',
        participantCount: 60,
        capacity: 120,
        durationHours: 2,
        userRole: 'MAHASISWA',
      });
      expect(bandInAula.svm.isRoomMismatch).toBe(false);
      expect(bandInAula.svm.recommendation).toBe('AUTO_APPROVE');

      const rapatFutsal = evaluateGuildSpaceMl({
        roomName: 'Ruang Rapat Senat & Eksekutif',
        roomType: 'RAPAT',
        purpose: 'Rapat UKM Futsal',
        participantCount: 18,
        capacity: 30,
        durationHours: 2,
        userRole: 'MAHASISWA',
      });
      expect(rapatFutsal.naiveBayes.isSpam).toBe(false);
      expect(rapatFutsal.naiveBayes.predictedCategory).toBe('ORMAWA');
      expect(rapatFutsal.svm.isRoomMismatch).toBe(false);
      expect(rapatFutsal.svm.recommendation).toBe('AUTO_APPROVE');
    });

    it('recommends AUTO_APPROVE for optimal fill ratio with zero no-show & no conflict', () => {
      const result = evaluateGuildSpaceMl({
        purpose: 'Workshop Pengembangan Aplikasi Mobile Flutter',
        participantCount: 35,
        capacity: 45,
        durationHours: 2,
        userRole: 'DOSEN',
        pastNoShowCount: 0,
        hasScheduleConflict: false,
      });
      expect(result.svm.recommendation).toBe('AUTO_APPROVE');
      expect(result.logisticRegression.isHighRisk).toBe(false);
    });

    it('recommends AUTO_REJECT on schedule conflict or >120% capacity overload', () => {
      const conflict = evaluateGuildSpaceMl({
        purpose: 'Kuliah Umum Kecerdasan Buatan',
        participantCount: 30,
        capacity: 45,
        durationHours: 2,
        userRole: 'DOSEN',
        hasScheduleConflict: true,
      });
      expect(conflict.svm.recommendation).toBe('AUTO_REJECT');
      expect(conflict.svm.hasConflictRisk).toBe(true);

      const overload = evaluateGuildSpaceMl({
        purpose: 'Seminar Terbuka Mahasiswa Baru',
        participantCount: 70,
        capacity: 50,
        durationHours: 2,
        userRole: 'MAHASISWA',
      });
      expect(overload.svm.recommendation).toBe('AUTO_REJECT');
    });

    it('flags high no-show risk via Logistic Regression when pastNoShowCount >= 2', () => {
      const result = evaluateGuildSpaceMl({
        purpose: 'Rapat Panitia Kegiatan Tahunan',
        participantCount: 25,
        capacity: 40,
        durationHours: 5,
        userRole: 'MAHASISWA',
        pastNoShowCount: 2,
      });
      expect(result.logisticRegression.noShowScore).toBeGreaterThanOrEqual(0.5);
      expect(result.logisticRegression.isHighRisk).toBe(true);
      expect(result.logisticRegression.riskLevel).toBe('HIGH');
    });

    it('estimates higher energy kWh for LAB / AC Central rooms via Linear Regression', () => {
      const lab = evaluateGuildSpaceMl({
        roomName: 'Laboratorium Riset AI',
        purpose: 'Praktikum Machine Learning',
        participantCount: 40,
        capacity: 45,
        durationHours: 3,
        userRole: 'DOSEN',
        roomFacilities: ['AC Central', '45 PC Workstation i7 RTX 4070'],
      });
      const small = evaluateGuildSpaceMl({
        roomName: 'Ruang Diskusi 2B',
        purpose: 'Diskusi Kelompok Tugas Akhir',
        participantCount: 10,
        capacity: 20,
        durationHours: 1,
        userRole: 'MAHASISWA',
        roomFacilities: ['AC Split'],
      });
      expect(lab.linearRegression.estimatedEnergyKwh).toBeGreaterThan(
        small.linearRegression.estimatedEnergyKwh
      );
      expect(lab.linearRegression.predictedOccupancyHours).toBeGreaterThan(0);
    });
  });

  describe('evaluateGuildSpaceMlAsync (Supabase Edge Function + Fallback)', () => {
    it('parses remote Edge Function ml-inference predictions when available', async () => {
      const mockInvoke = vi.fn().mockResolvedValueOnce({
        data: {
          status: 'success',
          evaluated_at: '2026-12-04T00:00:00.000Z',
          predictions: {
            linear_regression: {
              predicted_weekly_occupancy_hours: 12.5,
              estimated_energy_kwh: 9.8,
            },
            logistic_regression: {
              no_show_probability: 0.142,
              is_high_risk: false,
              risk_level: 'LOW',
            },
            naive_bayes: {
              predicted_category: 'SEMINAR',
              confidence: 0.96,
              is_spam: false,
            },
            svm: {
              recommendation: 'AUTO_APPROVE',
              margin_confidence: 0.92,
              decision_reasons: ['Kapasitas proporsional (75%)'],
            },
          },
        },
        error: null,
      });

      const bundle = await evaluateGuildSpaceMlAsync(
        {
          roomId: 'room-auditorium',
          roomName: 'Auditorium Utama',
          purpose: 'Seminar Nasional AI',
          participantCount: 180,
          capacity: 250,
          durationHours: 3,
          userRole: 'DOSEN',
        },
        3500,
        mockInvoke
      );

      expect(mockInvoke).toHaveBeenCalledWith('ml-inference', expect.any(Object));
      expect(bundle.source).toBe('EDGE_FUNCTION');
      expect(bundle.svm.recommendation).toBe('AUTO_APPROVE');
      expect(bundle.linearRegression.estimatedEnergyKwh).toBe(9.8);
      expect(bundle.logisticRegression.noShowScore).toBe(0.142);

      const dbFields = extractMlReservationFields(bundle);
      expect(dbFields.autoCategory).toBe('SEMINAR');
      expect(dbFields.approvalRecommendation).toBe('AUTO_APPROVE');
      expect(dbFields.estimatedEnergyKwh).toBe(9.8);
      expect(dbFields.noShowRiskScore).toBe(0.142);
    });

    it('gracefully falls back to local ML engine when Edge Function errors', async () => {
      const mockInvoke = vi.fn().mockRejectedValueOnce(new Error('Network offline'));

      const bundle = await evaluateGuildSpaceMlAsync(
        {
          roomId: 'room-lab-ai',
          roomName: 'Laboratorium Riset AI',
          purpose: 'Praktikum Basis Data Lanjut',
          participantCount: 30,
          capacity: 45,
          durationHours: 2,
          userRole: 'DOSEN',
        },
        3500,
        mockInvoke
      );

      expect(bundle.source).toBe('LOCAL_FALLBACK');
      expect(bundle.naiveBayes.predictedCategory).toBe('AKADEMIK');
      expect(bundle.svm.recommendation).toBe('AUTO_APPROVE');
    });
  });
});
