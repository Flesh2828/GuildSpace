'use client';

import React from 'react';
import {
  GuildSpaceMlBundle,
  evaluateGuildSpaceMl,
} from '@/lib/mlEngine';
import { Reservation, Room } from '@/types';
import {
  Sparkles,
  Zap,
  TrendingUp,
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  Brain,
  Tag,
  Cloud,
  Cpu,
} from 'lucide-react';

export const MlSmartApprovalBadge = ({
  bundle,
  isLoading = false,
}: {
  bundle: GuildSpaceMlBundle;
  isLoading?: boolean;
}) => {
  const { svm, naiveBayes, source } = bundle;
  const pct = Math.round(svm.marginConfidence * 100);

  const badgeStyle =
    svm.recommendation === 'AUTO_APPROVE'
      ? 'bg-emerald-500/15 text-emerald-800 border-emerald-300/80'
      : svm.recommendation === 'AUTO_REJECT'
      ? 'bg-rose-500/15 text-rose-800 border-rose-300/80'
      : 'bg-amber-500/15 text-amber-900 border-amber-300/80';

  const label =
    svm.recommendation === 'AUTO_APPROVE'
      ? `${pct}% Auto-Approve Match`
      : svm.recommendation === 'AUTO_REJECT'
      ? 'Auto-Reject Risk'
      : 'Manual Review Required';

  return (
    <div className="glass-card rounded-2xl p-4 border-l-4 border-l-brand-teal space-y-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-teal-500/15 text-teal-700 flex items-center justify-center flex-shrink-0">
            <Brain className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs font-extrabold text-slate-900">
                Smart Approval (SVM + Naive Bayes)
              </span>
              <span
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-white/80 text-slate-500 border border-slate-200/80"
                title={source === 'EDGE_FUNCTION' ? 'Supabase Edge Function ml-inference' : 'Local ML Fallback Engine'}
              >
                {source === 'EDGE_FUNCTION' ? (
                  <>
                    <Cloud className="w-2.5 h-2.5 text-teal-600" />
                    Edge ML
                  </>
                ) : (
                  <>
                    <Cpu className="w-2.5 h-2.5 text-slate-500" />
                    Local ML
                  </>
                )}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {isLoading ? 'Mengevaluasi via Edge Function...' : naiveBayes.filterMessage}
            </p>
          </div>
        </div>

        <span
          className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold border font-mono tabular-nums whitespace-nowrap ${badgeStyle}`}
        >
          {label}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
        <span className="glass-pill px-2.5 py-1 rounded-lg text-[10px] font-bold text-teal-800 inline-flex items-center gap-1">
          <Tag className="w-3 h-3 text-teal-600" />
          Kategori: {naiveBayes.predictedCategory} ({Math.round(naiveBayes.confidence * 100)}%)
        </span>
        {naiveBayes.isSpam && (
          <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-rose-500/15 text-rose-800 border border-rose-200 inline-flex items-center gap-1">
            <ShieldAlert className="w-3 h-3" />
            Spam / Deskripsi Kurang Valid
          </span>
        )}
        {svm.isRoomMismatch && (
          <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-rose-500/15 text-rose-800 border border-rose-200 inline-flex items-center gap-1">
            <AlertTriangle className="w-3 h-3" />
            Tidak Sesuai Ruangan
          </span>
        )}
      </div>

      {svm.reasons.length > 0 && (
        <ul className="space-y-1 pt-1 text-[11px] text-slate-600">
          {svm.reasons.map((reason, idx) => (
            <li key={idx} className="flex items-start gap-1.5 leading-snug">
              <Sparkles className="w-3 h-3 text-teal-600 mt-0.5 flex-shrink-0" />
              <span>{reason}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export const MlEnergyOccupancyCard = ({ bundle }: { bundle: GuildSpaceMlBundle }) => {
  const { linearRegression } = bundle;
  return (
    <div className="glass-card rounded-2xl p-4 border-l-4 border-l-emerald-500 space-y-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-700 flex items-center justify-center flex-shrink-0">
            <Zap className="w-4 h-4" />
          </div>
          <div>
            <span className="text-xs font-extrabold text-slate-900 block">
              Energi & Okupansi (Linear Regression)
            </span>
            <p className="text-[11px] text-slate-500">
              Estimasi beban AC, pencahayaan & proyeksi utilisasi mingguan
            </p>
          </div>
        </div>
        <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-emerald-500/15 text-emerald-800 border border-emerald-300/80 font-mono tabular-nums whitespace-nowrap">
          ~{linearRegression.estimatedEnergyKwh} kWh
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2 pt-1">
        <div className="glass-pill rounded-xl p-2 text-center">
          <span className="text-[10px] text-slate-500 block">Pendingin/AC</span>
          <span className="font-mono text-xs font-bold text-slate-900 tabular-nums">
            {linearRegression.breakdown.coolingKwh} kWh
          </span>
        </div>
        <div className="glass-pill rounded-xl p-2 text-center">
          <span className="text-[10px] text-slate-500 block">Lampu & Audio</span>
          <span className="font-mono text-xs font-bold text-slate-900 tabular-nums">
            {(linearRegression.breakdown.lightingKwh + linearRegression.breakdown.deviceKwh).toFixed(2)} kWh
          </span>
        </div>
        <div className="glass-pill rounded-xl p-2 text-center">
          <span className="text-[10px] text-slate-500 block">Okupansi/Mgg</span>
          <span className="font-mono text-xs font-bold text-emerald-700 tabular-nums">
            {linearRegression.predictedOccupancyHours} Jam
          </span>
        </div>
      </div>
    </div>
  );
};

export const MlNoShowBanner = ({ bundle }: { bundle: GuildSpaceMlBundle }) => {
  const { logisticRegression } = bundle;

  const pillClass =
    logisticRegression.riskLevel === 'HIGH'
      ? 'bg-rose-500/15 text-rose-800 border-rose-300/80'
      : logisticRegression.riskLevel === 'MEDIUM'
      ? 'bg-amber-500/15 text-amber-900 border-amber-300/80'
      : 'bg-indigo-500/15 text-indigo-800 border-indigo-300/80';

  const riskLabel =
    logisticRegression.riskLevel === 'HIGH'
      ? `${logisticRegression.noShowProbability}% (Risiko Tinggi)`
      : logisticRegression.riskLevel === 'MEDIUM'
      ? `${logisticRegression.noShowProbability}% (Risiko Sedang)`
      : `${logisticRegression.noShowProbability}% (Risiko Rendah)`;

  return (
    <div className="glass-card rounded-2xl p-4 border-l-4 border-l-indigo-500 space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-indigo-500/15 text-indigo-700 flex items-center justify-center flex-shrink-0">
            <TrendingUp className="w-4 h-4" />
          </div>
          <div>
            <span className="text-xs font-extrabold text-slate-900 block">
              Prediksi Risiko No-Show (Logistic Regression)
            </span>
            <p className="text-[11px] text-slate-500">
              {logisticRegression.isHighRisk
                ? 'Disarankan wajib konfirmasi ulang & aktifkan Smart QR 15 menit.'
                : 'Track record profil baik — risiko pembatalan sepihak terkendali.'}
            </p>
          </div>
        </div>
        <span
          className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold border font-mono tabular-nums whitespace-nowrap ${pillClass}`}
        >
          {riskLabel}
        </span>
      </div>
      <p className="text-[10px] font-mono text-slate-500 bg-white/50 rounded-lg px-2.5 py-1.5 border border-white/80">
        {logisticRegression.formulaBreakdown}
      </p>
    </div>
  );
};

/**
 * Ringkasan analitik ML untuk kartu/tabel Persetujuan Admin & Dashboard
 * Memanfaatkan field ML yang tersimpan pada Reservation (dari Web/Flutter/Supabase)
 * dengan fallback evaluasi on-the-fly untuk data lama yang belum memiliki kolom ML.
 */
export const MlReservationInsightsStrip = ({
  reservation,
  room,
  compact = false,
}: {
  reservation: Reservation;
  room?: Room;
  compact?: boolean;
}) => {
  const durationHours = React.useMemo(() => {
    try {
      const diff =
        (new Date(reservation.endTime).getTime() - new Date(reservation.startTime).getTime()) /
        (1000 * 60 * 60);
      return diff > 0 ? Number(diff.toFixed(1)) : 2;
    } catch {
      return 2;
    }
  }, [reservation.startTime, reservation.endTime]);

  const fallback = React.useMemo(() => {
    if (
      reservation.approvalRecommendation &&
      reservation.noShowRiskScore !== undefined &&
      reservation.estimatedEnergyKwh !== undefined
    ) {
      return null;
    }
    return evaluateGuildSpaceMl({
      roomId: reservation.roomId,
      roomName: room?.name,
      roomType: room?.roomType,
      purpose: reservation.purpose,
      participantCount: reservation.participantCount,
      capacity: room?.capacity || 40,
      durationHours,
      userRole: 'MAHASISWA',
      roomFacilities: room?.facilities || [],
    });
  }, [reservation, room, durationHours]);

  const recommendation =
    reservation.approvalRecommendation || fallback?.svm.recommendation || 'MANUAL_REVIEW';
  const category =
    reservation.autoCategory || fallback?.naiveBayes.predictedCategory || 'UMUM';
  const noShowPct =
    reservation.noShowRiskScore !== undefined
      ? Number((reservation.noShowRiskScore * 100).toFixed(1))
      : fallback?.logisticRegression.noShowProbability ?? 14.2;
  const energyKwh =
    reservation.estimatedEnergyKwh ?? fallback?.linearRegression.estimatedEnergyKwh ?? 4.5;
  const isHighRisk =
    reservation.isHighRiskNoShow ?? (noShowPct >= 50);
  const isSpam =
    reservation.isSpam ?? fallback?.naiveBayes.isSpam ?? false;

  const recBadgeClass =
    recommendation === 'AUTO_APPROVE'
      ? 'bg-emerald-500/15 text-emerald-800 border-emerald-300/80'
      : recommendation === 'AUTO_REJECT'
      ? 'bg-rose-500/15 text-rose-800 border-rose-300/80'
      : 'bg-amber-500/15 text-amber-900 border-amber-300/80';

  const recText =
    recommendation === 'AUTO_APPROVE'
      ? 'Auto-Approve'
      : recommendation === 'AUTO_REJECT'
      ? 'Auto-Reject'
      : 'Manual Review';

  if (compact) {
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        <span
          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border inline-flex items-center gap-1 ${recBadgeClass}`}
        >
          {recommendation === 'AUTO_APPROVE' ? (
            <CheckCircle2 className="w-2.5 h-2.5" />
          ) : (
            <AlertTriangle className="w-2.5 h-2.5" />
          )}
          {recText}
        </span>
        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-500/10 text-teal-800 border border-teal-200/80">
          {category}
        </span>
        {isSpam && (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-500/15 text-rose-800 border border-rose-300/80 inline-flex items-center gap-1">
            <ShieldAlert className="w-2.5 h-2.5" />
            Spam / Tidak Valid
          </span>
        )}
        <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-indigo-500/10 text-indigo-800 border border-indigo-200/80 tabular-nums">
          No-Show {noShowPct}%
        </span>
        <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/10 text-emerald-800 border border-emerald-200/80 tabular-nums">
          ~{energyKwh} kWh
        </span>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
      <div className="glass-pill rounded-xl p-3 border-l-4 border-l-brand-teal">
        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
          Rekomendasi SVM
        </span>
        <div className="mt-1 flex items-center justify-between gap-1">
          <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${recBadgeClass}`}>
            {recText}
          </span>
          <span className="text-[10px] font-bold text-teal-700">{category}</span>
        </div>
      </div>

      <div className="glass-pill rounded-xl p-3 border-l-4 border-l-indigo-500">
        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
          Risiko No-Show
        </span>
        <div className="mt-1 flex items-center justify-between">
          <span
            className={`font-mono text-sm font-extrabold tabular-nums ${
              isHighRisk ? 'text-rose-700' : 'text-indigo-700'
            }`}
          >
            {noShowPct}%
          </span>
          <span className="text-[10px] font-semibold text-slate-500">
            {isHighRisk ? 'Risiko Tinggi' : 'Terkendali'}
          </span>
        </div>
      </div>

      <div className="glass-pill rounded-xl p-3 border-l-4 border-l-emerald-500">
        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
          Estimasi Energi
        </span>
        <div className="mt-1 flex items-center justify-between">
          <span className="font-mono text-sm font-extrabold text-emerald-700 tabular-nums">
            ~{energyKwh} kWh
          </span>
          <span className="text-[10px] font-semibold text-slate-500">{durationHours} jam</span>
        </div>
      </div>
    </div>
  );
};
