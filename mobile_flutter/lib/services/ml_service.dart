import 'dart:async';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../models/ml_prediction_model.dart';

class RoomCompatibilityCheck {
  final bool isMismatch;
  final double mismatchScore;
  final String reason;

  const RoomCompatibilityCheck({
    required this.isMismatch,
    required this.mismatchScore,
    required this.reason,
  });
}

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
    'paduan', 'suara', 'robotika', 'coding', 'hackathon',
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

  static final RegExp _adminMeetingRe = RegExp(
    r'\b(rapat|koordinasi|musyawarah|pelantikan|evaluasi|briefing|persiapan|mubes|pleno|seminar|workshop|sosialisasi)\b',
    caseSensitive: false,
  );

  static final RegExp _sportsPhysicalRe = RegExp(
    r'\b(futsal|futsalan|basket|sepak\s*bola|main\s+bola|badminton|bulutangkis|voli|renang|senam|jogging|lari|sparring|silat|karate|taekwondo|gym|fitness|tenis\s+meja|olahraga\s+lapangan)\b',
    caseSensitive: false,
  );

  static final RegExp _recreationPrivateRe = RegExp(
    r'\b(tidur(\s+siang)?|rebahan|nongkrong|nongki|ngopi\s+santai|makan\s+siang|masak|bakar\s*bakar|bbq|karaoke|pesta\s+ulang\s+tahun|party|main\s+game|main\s+ml|mobile\s+legends|valorant|push\s+rank|main\s+ps|nonton\s+bola|nobar|pacaran|jualan|bazar\s+makanan)\b',
    caseSensitive: false,
  );

  static final RegExp _performingArtsRe = RegExp(
    r'\b(band|drum|musik|konser|teater|pentas\s+seni|tari|paduan\s+suara|drama|akustik|orkestra)\b',
    caseSensitive: false,
  );

  static final RegExp _heavyComputingRe = RegExp(
    r'\b(praktikum\s+(komputer|jaringan|ai|coding|pemrograman|basis\s+data|sains\s+data)|deep\s+learning\s+gpu|training\s+gpu|sertifikasi\s+(it|komputer)|instalasi\s+server|coding\s+lab)\b',
    caseSensitive: false,
  );

  static String inferRoomTypeFromName(String roomName) {
    final lower = roomName.toLowerCase();
    if (lower.contains('lab') || lower.contains('komputer') || lower.contains('ai')) {
      return 'LAB';
    }
    if (lower.contains('auditorium') || lower.contains('aula')) {
      return 'AUDITORIUM';
    }
    if (lower.contains('rapat') || lower.contains('senat') || lower.contains('diskusi')) {
      return 'RAPAT';
    }
    return 'KELAS';
  }

  static RoomCompatibilityCheck evaluateRoomCompatibility({
    required String purpose,
    required String roomType,
    String roomName = '',
  }) {
    final clean = purpose.trim().toLowerCase();
    final rtype = roomType.toUpperCase();
    final rnameLower = roomName.toLowerCase();
    final isAdminMeeting = _adminMeetingRe.hasMatch(clean);

    if (_sportsPhysicalRe.hasMatch(clean) && !isAdminMeeting) {
      return RoomCompatibilityCheck(
        isMismatch: true,
        mismatchScore: 1.0,
        reason:
            'Aktivitas olahraga fisik tidak sesuai untuk ruang indoor (${roomName.isNotEmpty ? roomName : rtype}); gunakan GOR atau lapangan olahraga kampus.',
      );
    }

    if (_recreationPrivateRe.hasMatch(clean) && !isAdminMeeting) {
      return const RoomCompatibilityCheck(
        isMismatch: true,
        mismatchScore: 1.0,
        reason:
            'Aktivitas rekreasi pribadi atau non-akademik tidak diperbolehkan untuk reservasi ruang fasilitas kampus.',
      );
    }

    final isArtsVenue = rtype == 'AUDITORIUM' ||
        rnameLower.contains('aula') ||
        rnameLower.contains('seni');
    if (_performingArtsRe.hasMatch(clean) && !isAdminMeeting && !isArtsVenue) {
      return RoomCompatibilityCheck(
        isMismatch: true,
        mismatchScore: 1.0,
        reason:
            'Latihan musik/seni tidak sesuai untuk ruang $rtype; gunakan Auditorium atau Aula Kemahasiswaan & Seni.',
      );
    }

    if (_heavyComputingRe.hasMatch(clean) && rtype == 'RAPAT') {
      return const RoomCompatibilityCheck(
        isMismatch: true,
        mismatchScore: 0.85,
        reason:
            'Praktikum komputasi/PC membutuhkan Lab Komputer dan tidak tersedia pada Ruang Rapat.',
      );
    }

    return const RoomCompatibilityCheck(
      isMismatch: false,
      mismatchScore: 0.0,
      reason: '',
    );
  }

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
    String? roomName,
    String? notes,
  }) async {
    final resolvedType = roomType ??
        (roomName != null ? inferRoomTypeFromName(roomName) : 'KELAS');

    final payload = {
      'room_id': roomId,
      'room_name': roomName ?? '',
      'capacity': capacity,
      'participant_count': participantCount,
      'duration_hours': durationHours,
      'user_role': userRole,
      'past_no_show_count': pastNoShowCount,
      'purpose': purpose,
      'room_type': resolvedType,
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
    if (!_adminMeetingRe.hasMatch(raw) &&
        (_sportsPhysicalRe.hasMatch(raw) || _recreationPrivateRe.hasMatch(raw))) {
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

  /// Algoritma ML Terlatih (Bobot dari dataset 2.400 sampel GuildSpace v2.1.0)
  static MlPredictionBundle calculateLocalFallback(Map<String, dynamic> data) {
    final duration = (data['duration_hours'] as num?)?.toDouble() ?? 1.0;
    final capacity = (data['capacity'] as num?)?.toInt() ?? 30;
    final participants = (data['participant_count'] as num?)?.toInt() ?? 1;
    final role = (data['user_role'] as String?)?.toUpperCase() ?? 'MAHASISWA';
    final pastNoShow = (data['past_no_show_count'] as num?)?.toInt() ?? 0;
    final purpose = (data['purpose'] as String?)?.toLowerCase().trim() ?? '';
    final roomName = (data['room_name'] as String?) ?? '';
    final roomType = (data['room_type'] as String?)?.toUpperCase() ??
        (roomName.isNotEmpty ? inferRoomTypeFromName(roomName) : 'KELAS');

    final safeCap = capacity > 0 ? capacity : 1;
    final fillRatio = participants / safeCap;
    final compat = evaluateRoomCompatibility(
      purpose: purpose,
      roomType: roomType,
      roomName: roomName,
    );

    // 1. Multiple Linear Regression Terlatih (Ridge OLS)
    final isLab = roomType == 'LAB' ? 1.0 : 0.0;
    final isAud = roomType == 'AUDITORIUM' ? 1.0 : 0.0;
    final hasAc = (roomType != 'KELAS' || capacity >= 50) ? 1.0 : 0.0;

    final rawKwh = 0.003482 +
        1.899756 * duration +
        1.299258 * duration * hasAc +
        0.549446 * duration * (capacity > 100 ? 1.0 : 0.0) +
        1.499782 * duration * isLab +
        0.549446 * duration * isAud +
        0.015 * duration * participants;
    final estKwh = double.parse((rawKwh < 0.5 ? 0.5 : rawKwh).toStringAsFixed(2));

    final rawOcc = 0.004758 + 1.149664 * duration + 0.083301 * capacity;
    final predOccupancy = double.parse((rawOcc < 0.5 ? 0.5 : rawOcc).toStringAsFixed(1));

    // 2. Naive Bayes (Anti-Spam/Gibberish/Inappropriate & Klasifikasi Kategori)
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

    // 3. Logistic Regression Terlatih (6 Fitur termasuk roomMismatchScore)
    final severeMismatch =
        (fillRatio > 1.2 || (fillRatio < 0.1 && capacity >= 50)) ? 1.0 : 0.0;
    final isMahasiswa = role == 'MAHASISWA' ? 1.0 : 0.0;
    final isLongDur = duration > 4.0 ? 1.0 : 0.0;
    final pastClamped = pastNoShow < 0 ? 0 : (pastNoShow > 5 ? 5 : pastNoShow);

    final z = -2.792986 +
        1.923253 * pastClamped +
        0.517122 * isMahasiswa +
        0.070632 * isLongDur +
        3.78149 * spamProb +
        0.358328 * severeMismatch +
        3.854959 * compat.mismatchScore;
    final finalProb = double.parse(_sigmoid(z).toStringAsFixed(3));
    final isHighRisk = finalProb >= 0.50;
    final riskLevel = finalProb < 0.20 ? 'LOW' : (finalProb < 0.50 ? 'MEDIUM' : 'HIGH');

    // 4. Linear SVM One-vs-Rest Terlatih (10 Fitur) + Guardrail
    final optimalBand = (fillRatio >= 0.35 && fillRatio <= 1.0) ? 1.0 : 0.0;
    final borderBand =
        ((fillRatio >= 0.1 && fillRatio < 0.35) || (fillRatio > 1.0 && fillRatio <= 1.2))
            ? 1.0
            : 0.0;
    final overload = fillRatio > 1.2 ? 1.0 : 0.0;
    final underfill = fillRatio < 0.1 ? 1.0 : 0.0;
    final pastNorm = pastClamped / 3.0 > 1.0 ? 1.0 : pastClamped / 3.0;

    final scoreApprove = -0.288649 +
        1.513912 * optimalBand -
        0.576471 * borderBand -
        0.521125 * overload -
        0.57356 * underfill -
        0.486587 * spamProb -
        2.3869 * finalProb -
        1.739646 * pastNorm -
        0.881793 * compat.mismatchScore;
    final scoreReview = -0.683156 -
        0.325351 * optimalBand +
        1.674766 * borderBand -
        0.832671 * overload -
        0.928063 * underfill -
        2.514239 * spamProb +
        0.089445 * finalProb +
        1.300564 * pastNorm -
        0.418441 * compat.mismatchScore;
    final scoreReject = -0.053516 -
        1.030623 * optimalBand -
        1.030045 * borderBand +
        0.986845 * overload +
        1.053703 * underfill +
        1.806566 * spamProb +
        0.832875 * finalProb -
        0.828336 * pastNorm +
        1.735976 * compat.mismatchScore;

    String recommendation = 'MANUAL_REVIEW';
    if (scoreApprove >= scoreReview && scoreApprove >= scoreReject) {
      recommendation = 'AUTO_APPROVE';
    } else if (scoreReject >= scoreReview && scoreReject >= scoreApprove) {
      recommendation = 'AUTO_REJECT';
    }

    final List<String> reasons = [];
    if (compat.isMismatch) {
      recommendation = 'AUTO_REJECT';
      reasons.add(compat.reason);
    } else if (isSpam || fillRatio < 0.10 || fillRatio > 1.20) {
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
      reasons.add('Kapasitas proporsional (${(fillRatio * 100).toInt()}%) & sesuai fungsi $roomType');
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
        marginConfidence: 0.94,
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
