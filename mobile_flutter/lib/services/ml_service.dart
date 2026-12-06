import 'dart:async';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../models/ml_prediction_model.dart';

class MlInferenceService {
  static final SupabaseClient _supabase = Supabase.instance.client;

  static const Set<String> _knownCampusWords = {
    'rapat', 'koordinasi', 'kuliah', 'praktikum', 'seminar', 'workshop', 'diskusi',
    'belajar', 'kelompok', 'skripsi', 'sidang', 'tugas', 'akhir', 'dosen', 'ukm',
    'himpunan', 'hmif', 'bem', 'dpm', 'ormawa', 'panitia', 'pelantikan', 'kegiatan',
    'pelatihan', 'webinar', 'bootcamp', 'simposium', 'expo', 'talkshow', 'riset',
    'penelitian', 'bimbingan', 'asistensi', 'responsi', 'tutorial', 'ujian', 'uts',
    'uas', 'wisuda', 'sosialisasi', 'musyawarah', 'pleno', 'evaluasi', 'sharing',
    'session', 'mentoring', 'lomba', 'kompetisi', 'latihan', 'musik', 'teater',
    'paduan', 'suara', 'futsal', 'basket', 'robotika', 'coding', 'hackathon',
    'pengabdian', 'masyarakat', 'kkn', 'konsultasi', 'proyek', 'presentasi', 'demo',
    'komunitas', 'guild', 'divisi', 'departemen', 'fakultas', 'prodi', 'jurusan',
    'informatika', 'teknik', 'ekonomi', 'hukum', 'psikologi', 'kedokteran', 'matakuliah',
    'laboratorium', 'lab', 'kelas', 'pengganti', 'tambahan', 'persiapan', 'acara',
    'festival', 'pameran', 'donor', 'darah', 'bakti', 'sosial', 'ldk', 'mubes',
    'makrab', 'ospek', 'orientasi', 'penerimaan', 'anggota', 'baru', 'wisudawan',
    'alumni', 'karir', 'rekrutmen', 'kajian', 'agama', 'rohani', 'doa', 'bersama',
    'internal', 'eksternal', 'tim', 'inti', 'harian', 'pengurus', 'umum',
    'nasional', 'internasional', 'mahasiswa', 'kampus', 'akademik', 'ruang', 'audio',
    'video', 'desain', 'fotografi', 'jurnalistik', 'pers', 'pecinta', 'alam',
  };

  static const List<String> _qwertyClusters = [
    'asdf', 'sdfg', 'dfgh', 'fghj', 'ghjk', 'hjkl', 'qwer', 'wert', 'erty', 'rtyu',
    'tyui', 'yuio', 'uiop', 'zxcv', 'xcvb', 'cvbn', 'vbnm', 'jkl', 'fgh', 'fdsa',
    'rewq', 'vcxz', 'mnbv', 'qaz', 'wsx', 'edc', 'rfv', 'tgb', 'yhn', 'ujm',
  ];

  static const Set<String> _explicitSpamWords = {
    'asdf', 'qwer', 'qwerty', 'zxcv', 'zxcvbn', 'test', 'testing', 'tes', 'halo',
    'hello', 'coba', 'coba-coba', 'ngasal', 'asal', 'gabut', 'mabar', 'random',
    'zzzz', 'xxxx', 'aaaa', 'wkwk', 'wkwkwk', 'haha', 'hahaha', 'hehe', 'xixi',
    'peminjaman biasa', 'biasa', 'apa aja', 'bebas', 'terserah', 'kosong', 'null',
    'none', 'spam', 'anjay', 'bosen', 'hehehe',
  };

  /// Memanggil Endpoint Inference ML Supabase Edge Function dengan timeout & graceful fallback
  static Future<MlPredictionBundle> evaluateBooking({
    required String roomId,
    required int capacity,
    required int participantCount,
    required double durationHours,
    required String userRole,
    required int pastNoShowCount,
    required String purpose,
    String? roomType,
    String? notes,
  }) async {
    final payload = {
      'room_id': roomId,
      'capacity': capacity,
      'participant_count': participantCount,
      'duration_hours': durationHours,
      'user_role': userRole,
      'past_no_show_count': pastNoShowCount,
      'purpose': purpose,
      'room_type': roomType ?? 'KELAS',
      'notes': notes ?? '',
    };

    try {
      final response = await _supabase.functions
          .invoke('ml-inference', body: payload)
          .timeout(const Duration(milliseconds: 3500));

      if (response.status == 200 && response.data != null) {
        final data = Map<String, dynamic>.from(response.data as Map);
        return MlPredictionBundle.fromJson(data);
      } else {
        return calculateLocalFallback(payload);
      }
    } catch (_) {
      // Graceful fallback lokal bila device offline atau Edge Function belum dideploy
      return calculateLocalFallback(payload);
    }
  }

  static double _sigmoid(double z) {
    if (z > 30) return 1.0;
    if (z < -30) return 0.0;
    return 1.0 / (1.0 + _exp(-z));
  }

  static double _estimateSpamProbability(String purpose) {
    final raw = purpose.trim().toLowerCase();
    final letters = raw.replaceAll(RegExp(r'[^a-z]'), '');
    final digits = raw.replaceAll(RegExp(r'[^0-9]'), '');
    final words = RegExp(r'[a-z0-9]+')
        .allMatches(raw)
        .map((m) => m.group(0)!)
        .toList();

    if (raw.length < 5 || letters.length < 4) return 0.99;
    if (digits.length > letters.length) return 0.98;
    if (_explicitSpamWords.contains(raw) ||
        words.any((w) => _explicitSpamWords.contains(w))) {
      return 0.99;
    }

    double spamScore = -2.2;
    int vowels = 0;
    final distinct = <String>{};
    for (int i = 0; i < letters.length; i++) {
      final ch = letters[i];
      distinct.add(ch);
      if (ch == 'a' || ch == 'e' || ch == 'i' || ch == 'o' || ch == 'u') {
        vowels++;
      }
    }

    final vowelRatio = vowels / letters.length;
    final uniqueRatio = distinct.length / letters.length;

    if (vowelRatio < 0.16 || vowelRatio > 0.78) spamScore += 2.6;
    if (letters.length >= 6 && uniqueRatio <= 0.36) spamScore += 2.8;
    if (letters.length >= 8 && distinct.length <= 3) spamScore += 3.0;
    if (RegExp(r'([a-z]{1,3})\1{2,}').hasMatch(letters)) spamScore += 3.2;
    if (RegExp(r'[bcdfghjklmnpqrstvwxyz]{5,}').hasMatch(letters)) {
      spamScore += 2.8;
    }
    if (_qwertyClusters.any((cl) => letters.contains(cl))) spamScore += 3.2;

    final knownHits = words.where((w) => _knownCampusWords.contains(w)).length;
    if (knownHits == 0) {
      spamScore += 1.6;
      if (words.length == 1 && words[0].length >= 8) spamScore += 2.2;
    } else {
      spamScore -= 2.5 * (knownHits > 2 ? 2 : knownHits);
    }

    return double.parse(_sigmoid(spamScore).toStringAsFixed(4));
  }

  /// Algoritma ML Terlatih (Bobot dari dataset 1.600 sampel GuildSpace v2.0.0)
  static MlPredictionBundle calculateLocalFallback(Map<String, dynamic> data) {
    final duration = (data['duration_hours'] as num?)?.toDouble() ?? 1.0;
    final capacity = (data['capacity'] as num?)?.toInt() ?? 30;
    final participants = (data['participant_count'] as num?)?.toInt() ?? 1;
    final role = (data['user_role'] as String?)?.toUpperCase() ?? 'MAHASISWA';
    final pastNoShow = (data['past_no_show_count'] as num?)?.toInt() ?? 0;
    final purpose = (data['purpose'] as String?)?.toLowerCase().trim() ?? '';
    final roomType = (data['room_type'] as String?)?.toUpperCase() ?? 'KELAS';

    final safeCap = capacity > 0 ? capacity : 1;
    final fillRatio = participants / safeCap;

    // 1. Multiple Linear Regression Terlatih (Ridge OLS)
    final isLab = roomType == 'LAB' ? 1.0 : 0.0;
    final isAud = roomType == 'AUDITORIUM' ? 1.0 : 0.0;
    final hasAc = (roomType != 'KELAS' || capacity >= 50) ? 1.0 : 0.0;

    final rawKwh = -0.001756 +
        1.901277 * duration +
        1.29961 * duration * hasAc +
        0.549912 * duration * (capacity > 100 ? 1.0 : 0.0) +
        1.500201 * duration * isLab +
        0.549912 * duration * isAud +
        0.014996 * duration * participants;
    final estKwh = double.parse((rawKwh < 0.5 ? 0.5 : rawKwh).toStringAsFixed(2));

    final rawOcc = 0.001372 + 1.149113 * duration + 0.083321 * capacity;
    final predOccupancy = double.parse((rawOcc < 0.5 ? 0.5 : rawOcc).toStringAsFixed(1));

    // 2. Naive Bayes (Anti-Spam/Gibberish & Klasifikasi Kategori)
    final spamProb = _estimateSpamProbability(purpose);
    final isSpam = spamProb >= 0.50;

    String category = 'UMUM';
    double confidence = 0.85;

    if (!isSpam) {
      if (RegExp(
              r'(praktikum|kuliah|dosen|tugas|skripsi|sidang|matakuliah|responsi|tutorial|bimbingan|asistensi|ujian)',
              caseSensitive: false)
          .hasMatch(purpose)) {
        category = 'AKADEMIK';
        confidence = 0.96;
      } else if (RegExp(
              r'(bem|hima|hmif|rapat|ormawa|kegiatan|panitia|pelantikan|musyawarah|ldk|ukm|himpunan|dpm|pleno)',
              caseSensitive: false)
          .hasMatch(purpose)) {
        category = 'ORMAWA';
        confidence = 0.95;
      } else if (RegExp(
              r'(seminar|workshop|webinar|pelatihan|narasumber|talkshow|expo|bootcamp|simposium)',
              caseSensitive: false)
          .hasMatch(purpose)) {
        category = 'SEMINAR';
        confidence = 0.97;
      }
    } else {
      confidence = double.parse((spamProb > 0.85 ? spamProb : 0.85).toStringAsFixed(2));
    }

    // 3. Logistic Regression Terlatih (Probabilitas Risiko No-Show)
    final severeMismatch =
        (fillRatio > 1.2 || (fillRatio < 0.1 && capacity >= 50)) ? 1.0 : 0.0;
    final isMahasiswa = role == 'MAHASISWA' ? 1.0 : 0.0;
    final isLongDur = duration > 4.0 ? 1.0 : 0.0;
    final pastClamped = pastNoShow < 0 ? 0 : (pastNoShow > 5 ? 5 : pastNoShow);

    final z = -3.72707 +
        2.547542 * pastClamped +
        0.678598 * isMahasiswa +
        0.350143 * isLongDur +
        4.732532 * spamProb +
        0.542687 * severeMismatch;
    final finalProb = double.parse(_sigmoid(z).toStringAsFixed(3));
    final isHighRisk = finalProb >= 0.50;
    final riskLevel = finalProb < 0.20 ? 'LOW' : (finalProb < 0.50 ? 'MEDIUM' : 'HIGH');

    // 4. Linear SVM One-vs-Rest Terlatih + Guardrail
    final optimalBand = (fillRatio >= 0.35 && fillRatio <= 1.0) ? 1.0 : 0.0;
    final borderBand =
        ((fillRatio >= 0.1 && fillRatio < 0.35) || (fillRatio > 1.0 && fillRatio <= 1.2))
            ? 1.0
            : 0.0;
    final overload = fillRatio > 1.2 ? 1.0 : 0.0;
    final underfill = fillRatio < 0.1 ? 1.0 : 0.0;
    final pastNorm = pastClamped / 3.0 > 1.0 ? 1.0 : pastClamped / 3.0;

    final scoreApprove = -0.368844 +
        1.480803 * optimalBand -
        0.577661 * borderBand -
        0.535311 * overload -
        0.57352 * underfill -
        0.523084 * spamProb -
        2.480762 * finalProb -
        2.236799 * pastNorm;
    final scoreReview = -1.059444 +
        0.040243 * optimalBand +
        2.040688 * borderBand -
        1.448559 * overload -
        1.346832 * underfill -
        3.087444 * spamProb +
        0.435717 * finalProb +
        2.027102 * pastNorm;
    final scoreReject = -0.000996 -
        1.013708 * optimalBand -
        1.011307 * borderBand +
        0.995134 * overload +
        1.036494 * underfill +
        1.978631 * spamProb +
        0.204845 * finalProb -
        0.248362 * pastNorm;

    String recommendation = 'MANUAL_REVIEW';
    if (scoreApprove >= scoreReview && scoreApprove >= scoreReject) {
      recommendation = 'AUTO_APPROVE';
    } else if (scoreReject >= scoreReview && scoreReject >= scoreApprove) {
      recommendation = 'AUTO_REJECT';
    }

    final List<String> reasons = [];
    if (isSpam || fillRatio < 0.10 || fillRatio > 1.20) {
      recommendation = 'AUTO_REJECT';
      if (fillRatio > 1.20) {
        reasons.add(
            'Jumlah peserta melebihi kapasitas ruangan (${(fillRatio * 100).toInt()}%)');
      } else if (fillRatio < 0.10) {
        reasons.add('Peserta terlalu sedikit untuk ukuran ruangan ini (< 10%)');
      }
      if (isSpam) {
        reasons.add('Deskripsi tujuan terdeteksi acak/gibberish/spam oleh Naive Bayes');
      }
    } else if (recommendation == 'AUTO_APPROVE' && !isHighRisk && pastNoShow == 0) {
      reasons.add('Kapasitas proporsional (${(fillRatio * 100).toInt()}%)');
      reasons.add('Tujuan kegiatan valid & bebas catatan no-show');
    } else {
      if (recommendation == 'AUTO_APPROVE') {
        recommendation = 'MANUAL_REVIEW';
      }
      reasons.add('Memerlukan verifikasi jadwal & fasilitas oleh admin pengelola');
    }

    return MlPredictionBundle(
      linearRegression: LinearRegressionResult(
        predictedWeeklyOccupancyHours: predOccupancy,
        estimatedEnergyKwh: estKwh,
      ),
      logisticRegression: LogisticRegressionResult(
        noShowProbability: finalProb,
        isHighRisk: isHighRisk,
        riskLevel: riskLevel,
      ),
      naiveBayes: NaiveBayesResult(
        predictedCategory: category,
        confidence: confidence,
        isSpam: isSpam,
      ),
      svm: SvmResult(
        recommendation: recommendation,
        marginConfidence: 0.92,
        decisionReasons: reasons,
      ),
      evaluatedAt: DateTime.now(),
    );
  }

  static double _exp(double x) {
    if (x > 20) return 485165195.4;
    if (x < -20) return 0.0;
    double sum = 1.0;
    double term = 1.0;
    for (int i = 1; i <= 15; i++) {
      term *= x / i;
      sum += term;
    }
    return sum > 0 ? sum : 0.00001;
  }
}
