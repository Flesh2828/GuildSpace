import { supabase } from '@/lib/supabase';
import { MlApprovalRecommendation, MlCategory, Reservation, RoomType } from '@/types';

export interface NaiveBayesResult {
  predictedCategory: MlCategory;
  confidence: number;
  isSpam: boolean;
  filterMessage: string;
}

export interface SvmResult {
  recommendation: MlApprovalRecommendation;
  hasConflictRisk: boolean;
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

  const cleanPurpose = purpose.trim().toLowerCase();
  const resolvedRoomType = inferRoomType(roomName, roomType);

  // ========================================================
  // 1. NAIVE BAYES: Kategorisasi Otomatis & Filter Anti-Spam
  // ========================================================
  const spamKeywords = /(asdf|qwer|test|halo|zzzz|peminjaman biasa|random|coba-coba)/i;
  const isTooShort = cleanPurpose.length < 5;
  const isSpam = isTooShort || spamKeywords.test(cleanPurpose);

  let predictedCategory: MlCategory = 'UMUM';
  let categoryConfidence = 0.85;

  if (/(sidang\s+pleno|bem|hima|hmif|rapat|ormawa|kegiatan|panitia|pelantikan|himpunan|dpm|guild|pleno|koordinasi|musyawarah|ldk)/i.test(cleanPurpose) && !/(kuliah|praktikum|dosen|skripsi|matakuliah|responsi|laboratorium|tutorial)/i.test(cleanPurpose)) {
    predictedCategory = 'ORMAWA';
    categoryConfidence = 0.94;
  } else if (/(praktikum|kuliah|dosen|tugas|skripsi|sidang|matakuliah|responsi|laboratorium|tutorial)/i.test(cleanPurpose)) {
    predictedCategory = 'AKADEMIK';
    categoryConfidence = 0.96;
  } else if (/(seminar|workshop|webinar|pelatihan|narasumber|talkshow|simposium|bootcamp|expo)/i.test(cleanPurpose)) {
    predictedCategory = 'SEMINAR';
    categoryConfidence = 0.97;
  }

  const naiveBayes: NaiveBayesResult = {
    predictedCategory,
    confidence: categoryConfidence,
    isSpam,
    filterMessage: isSpam
      ? 'Terdeteksi karakter acak atau deskripsi terlalu ringkas (< 5 karakter)'
      : 'Lolos filter NLP validitas tujuan kegiatan',
  };

  // ========================================================
  // 2. LOGISTIC REGRESSION: Probabilitas Risiko No-Show
  // ========================================================
  const isMahasiswa = userRole.toUpperCase() === 'MAHASISWA';
  const roleBias = isMahasiswa ? 0.35 : -0.25;
  const z = -1.85 + pastNoShowCount * 1.15 + roleBias + (durationHours > 4 ? 0.45 : 0.0);
  const probScore = Number((1 / (1 + Math.exp(-z))).toFixed(3));
  const noShowPercent = Number((probScore * 100).toFixed(1));
  const isHighRisk = probScore >= 0.5;

  const logisticRegression: LogisticRegressionResult = {
    noShowProbability: noShowPercent,
    noShowScore: probScore,
    isHighRisk,
    riskLevel: noShowPercent < 20 ? 'LOW' : noShowPercent < 50 ? 'MEDIUM' : 'HIGH',
    formulaBreakdown: `Sigmoid: 1 / (1 + e^-z), z = ${z.toFixed(2)} (Rekam jejak: ${pastNoShowCount} no-show, peran: ${userRole})`,
  };

  // ========================================================
  // 3. SVM: Smart Approval & Deteksi Risiko Konflik Slot Jadwal
  // ========================================================
  const fillRatio = participantCount / (capacity > 0 ? capacity : 1);
  let recommendation: MlApprovalRecommendation = 'MANUAL_REVIEW';
  const reasons: string[] = [];

  const hasConflictRisk = hasScheduleConflict || durationHours > 8;

  if (hasScheduleConflict) {
    recommendation = 'AUTO_REJECT';
    reasons.push('Terdeteksi risiko bentrok slot jadwal dengan reservasi lain yang telah disetujui');
  } else if (isSpam) {
    recommendation = 'AUTO_REJECT';
    reasons.push('Tujuan reservasi ditandai spam/tidak memenuhi standar deskripsi kegiatan');
  } else if (fillRatio > 1.2) {
    recommendation = 'AUTO_REJECT';
    reasons.push(`Jumlah peserta (${participantCount}) melebihi 120% batas aman ruangan (${capacity})`);
  } else if (fillRatio < 0.1 && capacity >= 50) {
    recommendation = 'MANUAL_REVIEW';
    reasons.push('Tingkat keterisian ruangan sangat minim (< 10%), disarankan memakai ruang diskusi kecil');
  } else if (fillRatio >= 0.35 && fillRatio <= 1.0 && pastNoShowCount === 0 && !isHighRisk && !hasConflictRisk) {
    recommendation = 'AUTO_APPROVE';
    reasons.push(`Rasio keterisian optimal (${Math.round(fillRatio * 100)}%)`);
    reasons.push('Profil pemohon terverifikasi & slot jadwal terdeteksi bebas konflik');
  } else {
    recommendation = 'MANUAL_REVIEW';
    reasons.push('Memerlukan telaah manual verifikasi ketersediaan dan fasilitas khusus');
  }

  const svm: SvmResult = {
    recommendation,
    hasConflictRisk,
    marginConfidence: recommendation === 'AUTO_APPROVE' ? 0.94 : 0.88,
    reasons,
  };

  // ========================================================
  // 4. LINEAR REGRESSION: Estimasi Konsumsi Daya Listrik (kWh) & Okupansi
  // ========================================================
  const hasAcCentral = roomFacilities.some((f) => /AC Central/i.test(f));
  const hasLabEquipment =
    resolvedRoomType === 'LAB' ||
    roomFacilities.some((f) => /PC|Workstation|RTX|Server/i.test(f));
  const hasProAudio = roomFacilities.some((f) => /Sound System|Lighting|Proyektor 4K/i.test(f));

  const coolingRate = hasAcCentral ? 2.4 : 1.1;
  const lightingRate = capacity > 100 ? 0.95 : 0.45;
  const deviceRate = (hasLabEquipment ? 1.85 : 0.35) + (hasProAudio ? 0.6 : 0) + participantCount * 0.015;

  const coolingKwh = Number((coolingRate * durationHours).toFixed(2));
  const lightingKwh = Number((lightingRate * durationHours).toFixed(2));
  const deviceKwh = Number((deviceRate * durationHours).toFixed(2));
  const estimatedEnergyKwh = Number((coolingKwh + lightingKwh + deviceKwh).toFixed(2));
  const predictedOccupancyHours = Number((durationHours * 1.15 + capacity / 12).toFixed(1));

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
 * dengan timeout 3500ms dan graceful fallback ke kalkulasi lokal.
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

    // Preserve schedule conflict override locally since Edge Function doesn't query browser local overlaps
    const remoteRec = (svmRemote.recommendation as MlApprovalRecommendation) || localBaseline.svm.recommendation;
    const effectiveRec: MlApprovalRecommendation = params.hasScheduleConflict ? 'AUTO_REJECT' : remoteRec;
    const remoteReasons = Array.isArray(svmRemote.decision_reasons)
      ? (svmRemote.decision_reasons as string[])
      : localBaseline.svm.reasons;

    return {
      naiveBayes: {
        predictedCategory: ((nb.predicted_category as MlCategory) || localBaseline.naiveBayes.predictedCategory),
        confidence: Number(nb.confidence ?? localBaseline.naiveBayes.confidence),
        isSpam: Boolean(nb.is_spam ?? localBaseline.naiveBayes.isSpam),
        filterMessage: Boolean(nb.is_spam)
          ? 'Terdeteksi karakter acak atau deskripsi terlalu ringkas (< 5 karakter)'
          : 'Lolos filter NLP validitas tujuan kegiatan (Edge Inference)',
      },
      svm: {
        recommendation: effectiveRec,
        hasConflictRisk: Boolean(params.hasScheduleConflict || params.durationHours > 8),
        marginConfidence: Number(svmRemote.margin_confidence ?? localBaseline.svm.marginConfidence),
        reasons: params.hasScheduleConflict
          ? ['Terdeteksi risiko bentrok slot jadwal dengan reservasi lain yang telah disetujui', ...remoteReasons]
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
