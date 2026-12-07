import { supabase } from '@/lib/supabase';
import { MlApprovalRecommendation, MlCategory, Reservation, RoomType } from '@/types';
import trainedWeights from '@/lib/mlTrainedWeights.json';

export interface NaiveBayesResult {
  predictedCategory: MlCategory;
  confidence: number;
  isSpam: boolean;
  spamProbability: number;
  filterMessage: string;
}

export interface RoomCompatibilityResult {
  isMismatch: boolean;
  mismatchType:
    | 'COMPATIBLE'
    | 'INDOOR_SPORTS'
    | 'NON_ACADEMIC_RECREATION'
    | 'ARTS_IN_WRONG_ROOM'
    | 'COMPUTING_IN_MEETING_ROOM';
  mismatchScore: number;
  reason: string;
}

export interface SvmResult {
  recommendation: MlApprovalRecommendation;
  hasConflictRisk: boolean;
  isRoomMismatch: boolean;
  roomMismatchReason?: string;
  marginConfidence: number;
  reasons: string[];
}

export interface LogisticRegressionResult {
  noShowProbability: number; // Persentase 0 - 100 (e.g. 12.4)
  noShowScore: number;       // Probabilitas 0.000 - 1.000 (parity Supabase & Flutter)
  isHighRisk: boolean;
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
  formulaBreakdown: string;
}

export interface LinearRegressionResult {
  estimatedEnergyKwh: number;
  predictedOccupancyHours: number;
  breakdown: {
    coolingKwh: number;
    lightingKwh: number;
    deviceKwh: number;
  };
}

export interface GuildSpaceMlBundle {
  naiveBayes: NaiveBayesResult;
  svm: SvmResult;
  logisticRegression: LogisticRegressionResult;
  linearRegression: LinearRegressionResult;
  evaluatedAt: string;
  source: 'EDGE_FUNCTION' | 'LOCAL_FALLBACK';
}

export interface MlEvaluationParams {
  roomId?: string;
  roomName?: string;
  roomType?: RoomType | string;
  purpose: string;
  participantCount: number;
  capacity: number;
  durationHours: number;
  userRole: string;
  pastNoShowCount?: number;
  roomFacilities?: string[];
  hasScheduleConflict?: boolean;
  notes?: string;
}

interface NbModelWeights {
  classes: string[];
  logPriors: Record<string, number>;
  unkLogProbs: Record<string, number>;
  logLikelihoods: Record<string, Record<string, number>>;
}

const KNOWN_CAMPUS_WORDS = new Set([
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
]);

const QWERTY_CLUSTERS = [
  'asdf', 'sdfg', 'dfgh', 'fghj', 'ghjk', 'hjkl', 'qwer', 'wert', 'erty', 'rtyu',
  'tyui', 'yuio', 'uiop', 'zxcv', 'xcvb', 'cvbn', 'vbnm', 'jkl', 'fgh', 'fdsa',
  'rewq', 'vcxz', 'mnbv', 'qaz', 'wsx', 'edc', 'rfv', 'tgb', 'yhn', 'ujm',
];

const EXPLICIT_SPAM_WORDS = new Set([
  'asdf', 'qwer', 'qwerty', 'zxcv', 'zxcvbn', 'test', 'testing', 'tes', 'halo',
  'hello', 'coba', 'coba-coba', 'ngasal', 'asal', 'gabut', 'mabar', 'random',
  'zzzz', 'xxxx', 'aaaa', 'wkwk', 'wkwkwk', 'haha', 'hahaha', 'hehe', 'xixi',
  'peminjaman biasa', 'biasa', 'apa aja', 'bebas', 'terserah', 'kosong', 'null',
  'none', 'spam', 'anjay', 'bosen', 'hehehe',
]);

const ADMIN_MEETING_RE =
  /\b(rapat|koordinasi|musyawarah|pelantikan|evaluasi|briefing|persiapan|mubes|pleno|seminar|workshop|sosialisasi)\b/i;

const SPORTS_PHYSICAL_RE =
  /\b(futsal|futsalan|basket|sepak\s*bola|main\s+bola|badminton|bulutangkis|voli|renang|senam|jogging|lari|sparring|silat|karate|taekwondo|gym|fitness|tenis\s+meja|olahraga\s+lapangan)\b/i;

const RECREATION_PRIVATE_RE =
  /\b(tidur(\s+siang)?|rebahan|nongkrong|nongki|ngopi\s+santai|makan\s+siang|masak|bakar\s*bakar|bbq|karaoke|pesta\s+ulang\s+tahun|party|main\s+game|main\s+ml|mobile\s+legends|valorant|push\s+rank|main\s+ps|nonton\s+bola|nobar|pacaran|jualan|bazar\s+makanan)\b/i;

const PERFORMING_ARTS_RE =
  /\b(band|drum|musik|konser|teater|pentas\s+seni|tari|paduan\s+suara|drama|akustik|orkestra)\b/i;

const HEAVY_COMPUTING_RE =
  /\b(praktikum\s+(komputer|jaringan|ai|coding|pemrograman|basis\s+data|sains\s+data)|deep\s+learning\s+gpu|training\s+gpu|sertifikasi\s+(it|komputer)|instalasi\s+server|coding\s+lab)\b/i;

export function evaluateRoomCompatibility(
  purpose: string,
  roomType: RoomType | string,
  roomName: string = ''
): RoomCompatibilityResult {
  const clean = purpose.trim().toLowerCase();
  const rtype = String(roomType || 'KELAS').toUpperCase();
  const rnameLower = roomName.toLowerCase();
  const isAdminMeeting = ADMIN_MEETING_RE.test(clean);

  if (SPORTS_PHYSICAL_RE.test(clean) && !isAdminMeeting) {
    return {
      isMismatch: true,
      mismatchType: 'INDOOR_SPORTS',
      mismatchScore: 1.0,
      reason: `Aktivitas olahraga fisik tidak sesuai untuk ruang indoor (${
        roomName || rtype
      }); gunakan GOR atau lapangan olahraga kampus.`,
    };
  }

  if (RECREATION_PRIVATE_RE.test(clean) && !isAdminMeeting) {
    return {
      isMismatch: true,
      mismatchType: 'NON_ACADEMIC_RECREATION',
      mismatchScore: 1.0,
      reason:
        'Aktivitas rekreasi pribadi atau non-akademik tidak diperbolehkan untuk reservasi ruang fasilitas kampus.',
    };
  }

  const isArtsVenue =
    rtype === 'AUDITORIUM' || rnameLower.includes('aula') || rnameLower.includes('seni');
  if (PERFORMING_ARTS_RE.test(clean) && !isAdminMeeting && !isArtsVenue) {
    return {
      isMismatch: true,
      mismatchType: 'ARTS_IN_WRONG_ROOM',
      mismatchScore: 1.0,
      reason: `Latihan musik/seni tidak sesuai untuk ruang ${rtype} (${
        roomName || 'ruang ini'
      }); gunakan Auditorium atau Aula Kemahasiswaan & Seni.`,
    };
  }

  if (HEAVY_COMPUTING_RE.test(clean) && rtype === 'RAPAT') {
    return {
      isMismatch: true,
      mismatchType: 'COMPUTING_IN_MEETING_ROOM',
      mismatchScore: 0.85,
      reason:
        'Praktikum komputasi/PC membutuhkan Lab Komputer dan tidak tersedia pada Ruang Rapat.',
    };
  }

  return {
    isMismatch: false,
    mismatchType: 'COMPATIBLE',
    mismatchScore: 0.0,
    reason: '',
  };
}

function sigmoid(z: number): number {
  if (z > 30) return 1;
  if (z < -30) return 0;
  return 1 / (1 + Math.exp(-z));
}

function dot(weights: number[], features: number[]): number {
  let s = 0;
  for (let i = 0; i < weights.length; i++) {
    s += weights[i] * (features[i] ?? 0);
  }
  return s;
}

function tokenizeWords(text: string): string[] {
  return text.toLowerCase().match(/[a-z0-9]+/g) || [];
}

function extractChar3Grams(text: string): string[] {
  const clean = text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  if (!clean) return ['<EMPTY>'];
  const padded = `#${clean}#`;
  if (padded.length < 3) return [padded];
  const grams: string[] = [];
  for (let i = 0; i <= padded.length - 3; i++) {
    grams.push(padded.slice(i, i + 3));
  }
  return grams;
}

function extractSpamStructuralTokens(text: string): string[] {
  const raw = text.trim().toLowerCase();
  const letters = raw.replace(/[^a-z]/g, '');
  const digits = raw.replace(/[^0-9]/g, '');
  const words = tokenizeWords(raw);
  const tokens: string[] = [];

  if (raw.length < 5 || letters.length < 4) {
    tokens.push('__STRUCT_TOO_SHORT__');
  } else {
    tokens.push('__STRUCT_LEN_OK__');
  }

  if (digits.length > letters.length) {
    tokens.push('__STRUCT_MOSTLY_DIGITS__');
  }

  if (letters.length > 0) {
    let vowels = 0;
    const distinct = new Set<string>();
    for (const ch of letters) {
      distinct.add(ch);
      if (ch === 'a' || ch === 'e' || ch === 'i' || ch === 'o' || ch === 'u') {
        vowels++;
      }
    }
    const vowelRatio = vowels / letters.length;
    if (vowelRatio < 0.16) {
      tokens.push('__STRUCT_VERY_LOW_VOWEL__');
    } else if (vowelRatio > 0.78) {
      tokens.push('__STRUCT_VERY_HIGH_VOWEL__');
    } else {
      tokens.push('__STRUCT_NORMAL_VOWEL__');
    }

    const uniqueRatio = distinct.size / letters.length;
    if (letters.length >= 6 && uniqueRatio <= 0.36) {
      tokens.push('__STRUCT_LOW_UNIQUE_CHARS__');
    } else if (letters.length >= 8 && distinct.size <= 3) {
      tokens.push('__STRUCT_FEW_DISTINCT_CHARS__');
    }

    if (/([a-z]{1,3})\1{2,}/.test(letters)) {
      tokens.push('__STRUCT_CYCLIC_REPEAT__');
    }

    if (/[bcdfghjklmnpqrstvwxyz]{5,}/.test(letters)) {
      tokens.push('__STRUCT_CONSONANT_CLUSTER__');
    }

    if (QWERTY_CLUSTERS.some((cl) => letters.includes(cl))) {
      tokens.push('__STRUCT_QWERTY_MASH__');
    }
  }

  const knownHits = words.filter((w) => KNOWN_CAMPUS_WORDS.has(w)).length;
  if (knownHits === 0) {
    tokens.push('__STRUCT_NO_CAMPUS_WORD__');
  } else {
    tokens.push('__STRUCT_HAS_CAMPUS_WORD__');
  }

  if (words.length === 1 && words[0].length >= 8 && knownHits === 0) {
    tokens.push('__STRUCT_LONG_UNKNOWN_SINGLE_TOKEN__');
  }

  if (EXPLICIT_SPAM_WORDS.has(raw) || words.some((w) => EXPLICIT_SPAM_WORDS.has(w))) {
    tokens.push('__STRUCT_EXPLICIT_SPAM_WORD__');
  }

  if (!ADMIN_MEETING_RE.test(raw)) {
    if (SPORTS_PHYSICAL_RE.test(raw)) {
      tokens.push('__STRUCT_SPORTS_INDOOR__');
    }
    if (RECREATION_PRIVATE_RE.test(raw)) {
      tokens.push('__STRUCT_RECREATION_PRIVATE__');
    }
  }

  return tokens;
}

function predictNbProba(model: NbModelWeights, tokens: string[]): Record<string, number> {
  const scores: Record<string, number> = {};
  let maxScore = -Infinity;
  for (const cls of model.classes) {
    let s = model.logPriors[cls] ?? 0;
    const ll = model.logLikelihoods[cls] || {};
    const unk = model.unkLogProbs[cls] ?? -10;
    for (const tok of tokens) {
      s += ll[tok] ?? unk;
    }
    scores[cls] = s;
    if (s > maxScore) maxScore = s;
  }

  let sumExp = 0;
  const exps: Record<string, number> = {};
  for (const cls of model.classes) {
    const val = Math.exp(scores[cls] - maxScore);
    exps[cls] = val;
    sumExp += val;
  }

  const probs: Record<string, number> = {};
  for (const cls of model.classes) {
    probs[cls] = sumExp > 0 ? exps[cls] / sumExp : 1 / model.classes.length;
  }
  return probs;
}

export function inferRoomType(roomName?: string, explicitType?: string): RoomType {
  if (explicitType) {
    const upper = explicitType.toUpperCase();
    if (upper === 'LAB' || upper === 'KELAS' || upper === 'AUDITORIUM' || upper === 'RAPAT') {
      return upper;
    }
  }
  const lower = (roomName || '').toLowerCase();
  if (lower.includes('lab') || lower.includes('komputer') || lower.includes('ai')) return 'LAB';
  if (lower.includes('auditorium') || lower.includes('aula')) return 'AUDITORIUM';
  if (lower.includes('rapat') || lower.includes('senat') || lower.includes('diskusi')) return 'RAPAT';
  return 'KELAS';
}

export function evaluateGuildSpaceMl(params: MlEvaluationParams): GuildSpaceMlBundle {
  const {
    roomName = '',
    roomType,
    purpose = '',
    participantCount = 1,
    capacity = 30,
    durationHours = 2.0,
    userRole = 'MAHASISWA',
    pastNoShowCount = 0,
    roomFacilities = [],
    hasScheduleConflict = false,
  } = params;

  const cleanPurpose = purpose.trim();
  const resolvedRoomType = inferRoomType(roomName, roomType);
  const compat = evaluateRoomCompatibility(cleanPurpose, resolvedRoomType, roomName);

  // ===========================================================================
  // 1. NAIVE BAYES TERLATIH (Dataset 2.400 sampel):
  //    Head A: Anti-Spam / Gibberish / Aktivitas Tidak Layak
  //    Head B: Klasifikasi Kategori Kegiatan
  // ===========================================================================
  const spamModel = trainedWeights.naiveBayesSpam as NbModelWeights;
  const spamTokens = [
    ...extractChar3Grams(cleanPurpose),
    ...extractSpamStructuralTokens(cleanPurpose),
  ];
  const spamProbaMap = predictNbProba(spamModel, spamTokens);
  const spamProbability = Number((spamProbaMap.SPAM ?? 0).toFixed(4));
  const isSpam = spamProbability >= 0.5;

  const categoryModel = trainedWeights.naiveBayesCategory as NbModelWeights;
  const wordTokens = tokenizeWords(cleanPurpose);
  const catProbaMap = predictNbProba(categoryModel, wordTokens);

  let predictedCategory: MlCategory = 'UMUM';
  let categoryConfidence = 0.85;
  if (!isSpam) {
    let bestCat: MlCategory = 'UMUM';
    let bestProb = -1;
    for (const cls of ['AKADEMIK', 'ORMAWA', 'SEMINAR', 'UMUM'] as MlCategory[]) {
      const p = catProbaMap[cls] ?? 0;
      if (p > bestProb) {
        bestProb = p;
        bestCat = cls;
      }
    }
    predictedCategory = bestCat;
    categoryConfidence = Number(Math.min(0.99, Math.max(0.65, bestProb)).toFixed(2));
  } else {
    predictedCategory = 'UMUM';
    categoryConfidence = Number(Math.max(0.85, spamProbability).toFixed(2));
  }

  const filterMessage = compat.isMismatch
    ? compat.reason
    : isSpam
    ? `Terdeteksi teks acak/tidak valid untuk reservasi ruangan (Skor Anomali: ${Math.round(
        spamProbability * 100
      )}%)`
    : 'Lolos filter Naive Bayes & pemeriksaan kesesuaian ruangan';

  const naiveBayes: NaiveBayesResult = {
    predictedCategory,
    confidence: categoryConfidence,
    isSpam,
    spamProbability,
    filterMessage,
  };

  // ===========================================================================
  // 2. LOGISTIC REGRESSION TERLATIH (6 Fitur termasuk roomMismatchScore):
  // ===========================================================================
  const safeCap = capacity > 0 ? capacity : 1;
  const fillRatio = participantCount / safeCap;
  const severeMismatch = fillRatio > 1.2 || (fillRatio < 0.1 && capacity >= 50) ? 1.0 : 0.0;
  const isMahasiswa = userRole.toUpperCase() === 'MAHASISWA' ? 1.0 : 0.0;
  const isLongDuration = durationHours > 4.0 ? 1.0 : 0.0;
  const pastNoShowClamped = Math.min(Math.max(0, pastNoShowCount), 5);

  const lrModel = trainedWeights.logisticRegression;
  const lrFeatures = [
    pastNoShowClamped,
    isMahasiswa,
    isLongDuration,
    spamProbability,
    severeMismatch,
    compat.mismatchScore,
  ];
  const z = lrModel.bias + dot(lrModel.weights, lrFeatures);
  const probScore = Number(sigmoid(z).toFixed(3));
  const noShowPercent = Number((probScore * 100).toFixed(1));
  const isHighRisk = probScore >= 0.5;

  const logisticRegression: LogisticRegressionResult = {
    noShowProbability: noShowPercent,
    noShowScore: probScore,
    isHighRisk,
    riskLevel: noShowPercent < 20 ? 'LOW' : noShowPercent < 50 ? 'MEDIUM' : 'HIGH',
    formulaBreakdown: `Sigmoid(z = ${z.toFixed(2)}) • Histori: ${pastNoShowCount} no-show, Spam: ${Math.round(
      spamProbability * 100
    )}%, Mismatch Ruang: ${Math.round(compat.mismatchScore * 100)}%`,
  };

  // ===========================================================================
  // 3. LINEAR SVM ONE-VS-REST TERLATIH (10 Fitur termasuk roomMismatchScore):
  // ===========================================================================
  const optimalBand = fillRatio >= 0.35 && fillRatio <= 1.0 ? 1.0 : 0.0;
  const borderBand =
    (fillRatio >= 0.1 && fillRatio < 0.35) || (fillRatio > 1.0 && fillRatio <= 1.2) ? 1.0 : 0.0;
  const overload = fillRatio > 1.2 ? 1.0 : 0.0;
  const underfill = fillRatio < 0.1 ? 1.0 : 0.0;
  const hasConflictFlag = hasScheduleConflict ? 1.0 : 0.0;
  const pastNoShowNorm = Math.min(pastNoShowClamped / 3.0, 1.0);

  const svmFeatures = [
    optimalBand,
    borderBand,
    overload,
    underfill,
    spamProbability,
    probScore,
    hasConflictFlag,
    durationHours > 6.0 ? 1.0 : 0.0,
    pastNoShowNorm,
    compat.mismatchScore,
  ];

  const svmClasses = trainedWeights.svmOneVsRest.classes as Record<
    MlApprovalRecommendation,
    { weights: number[]; bias: number }
  >;
  const svmScores = (['AUTO_APPROVE', 'MANUAL_REVIEW', 'AUTO_REJECT'] as MlApprovalRecommendation[]).map(
    (cls) => ({
      cls,
      score: svmClasses[cls].bias + dot(svmClasses[cls].weights, svmFeatures),
    })
  );
  svmScores.sort((a, b) => b.score - a.score);

  let recommendation: MlApprovalRecommendation = svmScores[0].cls;
  const marginGap = Math.max(0.1, svmScores[0].score - svmScores[1].score);
  const marginConfidence = Number(Math.min(0.99, Math.max(0.75, sigmoid(marginGap * 1.5))).toFixed(2));
  const reasons: string[] = [];
  const hasConflictRisk = hasScheduleConflict || durationHours > 8;

  if (hasScheduleConflict) {
    recommendation = 'AUTO_REJECT';
    reasons.push('Terdeteksi risiko bentrok slot jadwal dengan reservasi lain atau kuliah SIAKAD');
  } else if (compat.isMismatch) {
    recommendation = 'AUTO_REJECT';
    reasons.push(compat.reason);
  } else if (isSpam) {
    recommendation = 'AUTO_REJECT';
    reasons.push(
      'Deskripsi tujuan terdeteksi acak/gibberish/spam (wajib isi agenda kegiatan kampus yang jelas)'
    );
  } else if (fillRatio > 1.2) {
    recommendation = 'AUTO_REJECT';
    reasons.push(`Jumlah peserta (${participantCount}) melebihi 120% batas aman ruangan (${capacity})`);
  } else if (fillRatio < 0.1) {
    recommendation = 'AUTO_REJECT';
    reasons.push(
      `Rasio keterisian terlalu rendah (${Math.round(fillRatio * 100)}% < 10%), disarankan memilih ruang lebih kecil`
    );
  } else if (recommendation === 'AUTO_APPROVE' && !isHighRisk && !hasConflictRisk && pastNoShowCount === 0) {
    reasons.push(`Rasio keterisian optimal (${Math.round(fillRatio * 100)}%) & sesuai fungsi ${resolvedRoomType}`);
    reasons.push('Tujuan kegiatan valid & risiko no-show rendah');
  } else {
    if (recommendation === 'AUTO_APPROVE' && (isHighRisk || hasConflictRisk || pastNoShowCount > 0)) {
      recommendation = 'MANUAL_REVIEW';
    }
    if (isHighRisk) {
      reasons.push(`Risiko no-show tinggi (${noShowPercent}%) — memerlukan konfirmasi manual pengelola`);
    } else {
      reasons.push(
        `Rasio keterisian ${Math.round(fillRatio * 100)}% — memerlukan telaah manual admin Sarpras`
      );
    }
  }

  const svm: SvmResult = {
    recommendation,
    hasConflictRisk,
    isRoomMismatch: compat.isMismatch,
    roomMismatchReason: compat.isMismatch ? compat.reason : undefined,
    marginConfidence,
    reasons,
  };

  // ===========================================================================
  // 4. MULTIPLE LINEAR REGRESSION TERLATIH (Ridge OLS Normal Equation):
  // ===========================================================================
  const hasAcCentral = roomFacilities.some((f) => /AC Central/i.test(f));
  const hasLabEquipment =
    resolvedRoomType === 'LAB' ||
    roomFacilities.some((f) => /PC|Workstation|RTX|Server/i.test(f));
  const hasProAudio = roomFacilities.some((f) => /Sound System|Lighting|Proyektor 4K/i.test(f));

  const energyBeta = trainedWeights.linearRegression.energyBeta;
  const occBeta = trainedWeights.linearRegression.occupancyBeta;

  const coolingRate = hasAcCentral ? energyBeta[1] * 0.55 + energyBeta[2] : energyBeta[1] * 0.55;
  const lightingRate = (capacity > 100 ? energyBeta[3] : 0) + energyBeta[1] * 0.25;
  const deviceRate =
    energyBeta[1] * 0.2 +
    (hasLabEquipment ? energyBeta[4] : 0) +
    (hasProAudio ? energyBeta[5] : 0) +
    participantCount * energyBeta[6];

  const coolingKwh = Number(Math.max(0.1, coolingRate * durationHours).toFixed(2));
  const lightingKwh = Number(Math.max(0.1, lightingRate * durationHours).toFixed(2));
  const deviceKwh = Number(Math.max(0.1, deviceRate * durationHours).toFixed(2));
  const estimatedEnergyKwh = Number(
    Math.max(
      0.5,
      energyBeta[0] +
        energyBeta[1] * durationHours +
        energyBeta[2] * durationHours * (hasAcCentral ? 1 : 0) +
        energyBeta[3] * durationHours * (capacity > 100 ? 1 : 0) +
        energyBeta[4] * durationHours * (hasLabEquipment ? 1 : 0) +
        energyBeta[5] * durationHours * (hasProAudio ? 1 : 0) +
        energyBeta[6] * durationHours * participantCount
    ).toFixed(2)
  );
  const predictedOccupancyHours = Number(
    Math.max(0.5, occBeta[0] + occBeta[1] * durationHours + occBeta[2] * capacity).toFixed(1)
  );

  const linearRegression: LinearRegressionResult = {
    estimatedEnergyKwh,
    predictedOccupancyHours,
    breakdown: {
      coolingKwh,
      lightingKwh,
      deviceKwh,
    },
  };

  return {
    naiveBayes,
    svm,
    logisticRegression,
    linearRegression,
    evaluatedAt: new Date().toISOString(),
    source: 'LOCAL_FALLBACK',
  };
}

/**
 * Memanggil Supabase Edge Function `ml-inference` (parity dengan Flutter MlInferenceService)
 * dengan timeout 3500ms dan graceful fallback ke model lokal terlatih.
 */
export async function evaluateGuildSpaceMlAsync(
  params: MlEvaluationParams,
  timeoutMs: number = 3500,
  invokeEdgeFn?: (
    name: string,
    options: { body: Record<string, unknown> }
  ) => Promise<{ data: Record<string, unknown> | null; error: unknown }>
): Promise<GuildSpaceMlBundle> {
  const localBaseline = evaluateGuildSpaceMl(params);
  const resolvedRoomType = inferRoomType(params.roomName, params.roomType);

  const payload = {
    room_id: params.roomId || '',
    room_name: params.roomName || '',
    room_type: resolvedRoomType,
    capacity: params.capacity,
    participant_count: params.participantCount,
    duration_hours: params.durationHours,
    user_role: params.userRole,
    past_no_show_count: params.pastNoShowCount ?? 0,
    purpose: params.purpose,
    notes: params.notes || '',
  };

  try {
    const invoker =
      invokeEdgeFn ||
      ((name: string, opts: { body: Record<string, unknown> }) =>
        supabase.functions.invoke(name, opts));
    const invokePromise = invoker('ml-inference', {
      body: payload,
    });

    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('ML Edge Function timeout')), timeoutMs)
    );

    const { data, error } = (await Promise.race([invokePromise, timeoutPromise])) as {
      data: Record<string, unknown> | null;
      error: unknown;
    };

    if (error || !data || !data.predictions) {
      return localBaseline;
    }

    const pred = data.predictions as Record<string, Record<string, unknown>>;
    const lr = pred.linear_regression || {};
    const logR = pred.logistic_regression || {};
    const nb = pred.naive_bayes || {};
    const svmRemote = pred.svm || {};

    const remoteNoShowScore = Number(logR.no_show_probability ?? localBaseline.logisticRegression.noShowScore);
    const remoteNoShowPct = Number((remoteNoShowScore * 100).toFixed(1));
    const remoteIsHighRisk = Boolean(logR.is_high_risk ?? remoteNoShowScore >= 0.5);
    const remoteKwh = Number(lr.estimated_energy_kwh ?? localBaseline.linearRegression.estimatedEnergyKwh);
    const remoteOccupancy = Number(
      lr.predicted_weekly_occupancy_hours ?? localBaseline.linearRegression.predictedOccupancyHours
    );

    const remoteRec = (svmRemote.recommendation as MlApprovalRecommendation) || localBaseline.svm.recommendation;
    const isMismatch = localBaseline.svm.isRoomMismatch;
    const effectiveRec: MlApprovalRecommendation =
      params.hasScheduleConflict || isMismatch || localBaseline.naiveBayes.isSpam
        ? 'AUTO_REJECT'
        : remoteRec;
    const remoteReasons = Array.isArray(svmRemote.decision_reasons)
      ? (svmRemote.decision_reasons as string[])
      : localBaseline.svm.reasons;

    const effectiveSpam = Boolean(nb.is_spam ?? localBaseline.naiveBayes.isSpam);

    return {
      naiveBayes: {
        predictedCategory: ((nb.predicted_category as MlCategory) || localBaseline.naiveBayes.predictedCategory),
        confidence: Number(nb.confidence ?? localBaseline.naiveBayes.confidence),
        isSpam: effectiveSpam,
        spamProbability: localBaseline.naiveBayes.spamProbability,
        filterMessage: isMismatch
          ? localBaseline.svm.roomMismatchReason || localBaseline.naiveBayes.filterMessage
          : effectiveSpam
          ? 'Terdeteksi teks acak/tidak layak untuk reservasi ruangan kampus'
          : 'Lolos filter Naive Bayes & kesesuaian ruang (Edge Inference)',
      },
      svm: {
        recommendation: effectiveRec,
        hasConflictRisk: Boolean(params.hasScheduleConflict || params.durationHours > 8),
        isRoomMismatch: isMismatch,
        roomMismatchReason: localBaseline.svm.roomMismatchReason,
        marginConfidence: Number(svmRemote.margin_confidence ?? localBaseline.svm.marginConfidence),
        reasons: params.hasScheduleConflict
          ? ['Terdeteksi risiko bentrok slot jadwal dengan reservasi lain yang telah disetujui', ...remoteReasons]
          : isMismatch
          ? localBaseline.svm.reasons
          : remoteReasons,
      },
      logisticRegression: {
        noShowProbability: remoteNoShowPct,
        noShowScore: remoteNoShowScore,
        isHighRisk: remoteIsHighRisk,
        riskLevel: remoteNoShowPct < 20 ? 'LOW' : remoteNoShowPct < 50 ? 'MEDIUM' : 'HIGH',
        formulaBreakdown: `${localBaseline.logisticRegression.formulaBreakdown} • Edge Verified`,
      },
      linearRegression: {
        estimatedEnergyKwh: remoteKwh,
        predictedOccupancyHours: remoteOccupancy,
        breakdown: {
          coolingKwh: Number((remoteKwh * 0.55).toFixed(2)),
          lightingKwh: Number((remoteKwh * 0.2).toFixed(2)),
          deviceKwh: Number((remoteKwh * 0.25).toFixed(2)),
        },
      },
      evaluatedAt: String(data.evaluated_at || new Date().toISOString()),
      source: 'EDGE_FUNCTION',
    };
  } catch {
    return localBaseline;
  }
}

/**
 * Mengekstrak 8 kolom ML dari GuildSpaceMlBundle ke format field Reservation
 */
export function extractMlReservationFields(
  bundle: GuildSpaceMlBundle
): Pick<
  Reservation,
  | 'autoCategory'
  | 'isSpam'
  | 'noShowRiskScore'
  | 'isHighRiskNoShow'
  | 'approvalRecommendation'
  | 'estimatedOccupancyHours'
  | 'estimatedEnergyKwh'
  | 'mlInferredAt'
> {
  return {
    autoCategory: bundle.naiveBayes.predictedCategory,
    isSpam: bundle.naiveBayes.isSpam,
    noShowRiskScore: bundle.logisticRegression.noShowScore,
    isHighRiskNoShow: bundle.logisticRegression.isHighRisk,
    approvalRecommendation: bundle.svm.recommendation,
    estimatedOccupancyHours: bundle.linearRegression.predictedOccupancyHours,
    estimatedEnergyKwh: bundle.linearRegression.estimatedEnergyKwh,
    mlInferredAt: bundle.evaluatedAt,
  };
}
