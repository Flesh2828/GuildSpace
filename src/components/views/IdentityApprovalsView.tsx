'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { User } from '@/types';
import { detectUiiEmailBadge, UII_INSTITUTION_NAME } from '@/lib/uiiDirectory';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Eye,
  GraduationCap,
  Hourglass,
  RefreshCw,
  Search,
  ShieldCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';

type FilterTab = 'PENDING' | 'APPROVED' | 'REJECTED' | 'ALL';

export const IdentityApprovalsView = () => {
  const {
    verificationRequests,
    fetchVerificationRequests,
    reviewIdentityVerification,
  } = useApp();

  const [filterTab, setFilterTab] = useState<FilterTab>('PENDING');
  const [searchQuery, setSearchQuery] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [lightboxUser, setLightboxUser] = useState<User | null>(null);
  const [rejectTarget, setRejectTarget] = useState<User | null>(null);
  const [rejectReason, setRejectReason] = useState(
    'Foto KTM/KTD buram atau identitas UII tidak terbaca. Mohon unggah foto ulang.'
  );

  useEffect(() => {
    void fetchVerificationRequests();
  }, [fetchVerificationRequests]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await fetchVerificationRequests();
    } finally {
      setIsRefreshing(false);
    }
  };

  const counts = useMemo(() => {
    return {
      PENDING: verificationRequests.filter((u) => u.verificationStatus === 'PENDING')
        .length,
      APPROVED: verificationRequests.filter(
        (u) => u.verificationStatus === 'APPROVED'
      ).length,
      REJECTED: verificationRequests.filter(
        (u) => u.verificationStatus === 'REJECTED'
      ).length,
      ALL: verificationRequests.length,
    };
  }, [verificationRequests]);

  const filteredList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return verificationRequests.filter((u) => {
      const status = u.verificationStatus || 'UNVERIFIED';
      if (filterTab !== 'ALL' && status !== filterTab) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.nimNip || '').toLowerCase().includes(q) ||
        (u.studyProgram || '').toLowerCase().includes(q) ||
        (u.faculty || '').toLowerCase().includes(q)
      );
    });
  }, [verificationRequests, filterTab, searchQuery]);

  const handleApprove = async (user: User) => {
    setProcessingId(user.id);
    try {
      await reviewIdentityVerification(user.id, 'APPROVED');
    } finally {
      setProcessingId(null);
    }
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    setProcessingId(rejectTarget.id);
    try {
      await reviewIdentityVerification(
        rejectTarget.id,
        'REJECTED',
        rejectReason
      );
      setRejectTarget(null);
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-brand-teal" />
            <span>Verifikasi Akun &amp; KTM/KTD UII</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            Periksa kesesuaian Nama, NIM/NIDN, Program Studi, dan lampiran kartu mahasiswa/dosen {UII_INSTITUTION_NAME} sebelum mengaktifkan akses reservasi.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          disabled={isRefreshing}
          className="px-4 py-2.5 rounded-2xl glass-pill hover:bg-white text-xs font-extrabold text-slate-700 inline-flex items-center gap-2 self-start sm:self-auto"
        >
          <RefreshCw
            className={`w-4 h-4 text-brand-teal ${
              isRefreshing ? 'animate-spin' : ''
            }`}
          />
          <span>Segarkan Data</span>
        </button>
      </div>

      {/* Filter Tabs & Search */}
      <div className="glass-card rounded-[24px] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { key: 'PENDING', label: `Menunggu (${counts.PENDING})` },
              { key: 'APPROVED', label: `Terverifikasi (${counts.APPROVED})` },
              { key: 'REJECTED', label: `Ditolak (${counts.REJECTED})` },
              { key: 'ALL', label: `Semua (${counts.ALL})` },
            ] as { key: FilterTab; label: string }[]
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilterTab(tab.key)}
              className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition-all ${
                filterTab === tab.key
                  ? 'bg-brand-teal text-white shadow-sm'
                  : 'glass-pill text-slate-700 hover:bg-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama, NIM/NIDN, email..."
            className="w-full pl-9 pr-3 py-2 rounded-xl glass-input text-xs text-slate-900"
          />
        </div>
      </div>

      {/* Applicants Grid */}
      {filteredList.length === 0 ? (
        <div className="glass-card rounded-[24px] p-10 text-center space-y-2">
          <ShieldCheck className="w-10 h-10 mx-auto text-slate-300" />
          <div className="text-sm font-extrabold text-slate-700">
            Tidak ada pengajuan verifikasi pada kategori ini
          </div>
          <p className="text-xs text-slate-500">
            Pengguna baru yang mendaftar lewat Google OAuth dan mengirim foto KTM/KTD akan otomatis muncul di antrean ini.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {filteredList.map((applicant) => {
            const status = applicant.verificationStatus || 'UNVERIFIED';
            const reqRole = applicant.requestedRole || applicant.role;
            const emailInfo = detectUiiEmailBadge(applicant.email);
            const isBusy = processingId === applicant.id;

            return (
              <div
                key={applicant.id}
                className="glass-card rounded-[24px] p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  {/* Top Row */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {applicant.avatarUrl ? (
                        <img
                          src={applicant.avatarUrl}
                          alt={applicant.name}
                          className="w-11 h-11 rounded-2xl object-cover border border-white shadow-sm flex-shrink-0"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-2xl bg-brand-teal text-white font-extrabold flex items-center justify-center flex-shrink-0">
                          {applicant.name.charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <h3 className="text-sm font-extrabold text-slate-900 truncate">
                          {applicant.name}
                        </h3>
                        <p className="text-[11px] text-slate-600 truncate">
                          {applicant.email}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold inline-flex items-center gap-1 flex-shrink-0 ${
                        status === 'APPROVED'
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                          : status === 'REJECTED'
                          ? 'bg-rose-100 text-rose-800 border border-rose-200'
                          : status === 'PENDING'
                          ? 'bg-amber-100 text-amber-900 border border-amber-200'
                          : 'bg-slate-100 text-slate-700 border border-slate-200'
                      }`}
                    >
                      {status === 'APPROVED' ? (
                        <CheckCircle2 className="w-3 h-3" />
                      ) : status === 'REJECTED' ? (
                        <XCircle className="w-3 h-3" />
                      ) : (
                        <Hourglass className="w-3 h-3" />
                      )}
                      {status}
                    </span>
                  </div>

                  {/* Role & Email Domain Verification Indicator */}
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-bold inline-flex items-center gap-1 ${
                        reqRole === 'DOSEN'
                          ? 'bg-indigo-50 text-indigo-800 border border-indigo-200'
                          : 'bg-teal-50 text-teal-800 border border-teal-200'
                      }`}
                    >
                      {reqRole === 'DOSEN' ? (
                        <GraduationCap className="w-3 h-3" />
                      ) : (
                        <Users className="w-3 h-3" />
                      )}
                      {reqRole === 'DOSEN' ? 'Pengajuan Dosen' : 'Pengajuan Mahasiswa'}
                    </span>

                    <span
                      className={`px-2.5 py-0.5 rounded-full font-bold inline-flex items-center gap-1 ${
                        emailInfo.isOfficialUiiDomain
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : 'bg-amber-50 text-amber-900 border border-amber-200'
                      }`}
                    >
                      {!emailInfo.isOfficialUiiDomain && (
                        <AlertTriangle className="w-3 h-3" />
                      )}
                      {emailInfo.label}
                    </span>
                  </div>

                  {/* Academic Info Grid */}
                  <div className="grid grid-cols-2 gap-2 p-3 rounded-2xl bg-white/60 border border-slate-200/70 text-xs">
                    <div>
                      <span className="text-[10px] font-bold text-slate-400 uppercase block">
                        {reqRole === 'DOSEN' ? 'NIDN / NIP' : 'NIM UII'}
                      </span>
                      <span className="font-mono font-bold text-slate-900">
                        {applicant.nimNip || '-'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] font-bold text-slate-400 uppercase block">
                        Angkatan / WA
                      </span>
                      <span className="font-semibold text-slate-800">
                        {applicant.cohortYear || applicant.phone || '-'}
                      </span>
                    </div>
                    <div className="col-span-2">
                      <span className="text-[10px] font-bold text-slate-400 uppercase block">
                        Fakultas &amp; Prodi
                      </span>
                      <span className="font-semibold text-slate-900">
                        {applicant.studyProgram || '-'} — {applicant.faculty || '-'}
                      </span>
                    </div>
                  </div>

                  {/* KTM / KTD Preview */}
                  {applicant.idCardUrl ? (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
                        <span>
                          Lampiran {applicant.idCardType || 'KTM/KTD'}:
                        </span>
                        <button
                          type="button"
                          onClick={() => setLightboxUser(applicant)}
                          className="text-brand-tealDark hover:underline inline-flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Perbesar Foto
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => setLightboxUser(applicant)}
                        className="w-full rounded-2xl overflow-hidden border border-slate-200 bg-white hover:ring-2 hover:ring-brand-teal/40 transition-all"
                      >
                        <img
                          src={applicant.idCardUrl}
                          alt={`Kartu ${applicant.name}`}
                          className="w-full h-40 object-contain"
                        />
                      </button>
                    </div>
                  ) : (
                    <div className="p-3 rounded-xl bg-slate-100 text-[11px] text-slate-500 text-center">
                      Pengguna belum mengunggah foto KTM / KTD.
                    </div>
                  )}
                </div>

                {/* Action Buttons */}
                {(status === 'PENDING' || status === 'REJECTED') &&
                  applicant.idCardUrl && (
                    <div className="flex items-center gap-2.5 pt-2 border-t border-slate-200/70">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleApprove(applicant)}
                        className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Setujui &amp; Aktifkan</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setRejectTarget(applicant);
                          setRejectReason(
                            'Foto KTM/KTD buram atau identitas UII tidak terbaca. Mohon unggah foto ulang.'
                          );
                        }}
                        className="py-2.5 px-4 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                      >
                        <XCircle className="w-4 h-4" />
                        <span>Tolak</span>
                      </button>
                    </div>
                  )}
              </div>
            );
          })}
        </div>
      )}

      {/* Lightbox Modal untuk Inspeksi Detail KTM / KTD */}
      {lightboxUser && lightboxUser.idCardUrl && (
        <div
          onClick={() => setLightboxUser(null)}
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-3xl w-full glass-dock rounded-[26px] p-4 sm:p-6 space-y-3"
          >
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-extrabold text-slate-900">
                  {lightboxUser.idCardType || 'Kartu Identitas'} —{' '}
                  {lightboxUser.name}
                </h4>
                <p className="text-xs text-slate-600 font-mono">
                  NIM/NIDN: {lightboxUser.nimNip || '-'} • {lightboxUser.email}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={lightboxUser.idCardUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2 rounded-xl glass-pill hover:bg-white text-slate-700"
                  title="Buka di tab baru"
                >
                  <ExternalLink className="w-4 h-4" />
                </a>
                <button
                  type="button"
                  onClick={() => setLightboxUser(null)}
                  className="p-2 rounded-xl glass-pill hover:bg-white text-slate-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <img
              src={lightboxUser.idCardUrl}
              alt="Detail Kartu Identitas UII"
              className="w-full max-h-[70vh] object-contain rounded-2xl bg-white border border-slate-200"
            />
          </div>
        </div>
      )}

      {/* Rejection Reason Modal */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmReject}
            className="max-w-md w-full bg-white rounded-[24px] p-6 space-y-4 shadow-2xl border border-slate-200"
          >
            <h4 className="text-base font-extrabold text-rose-700">
              Tolak Verifikasi Identitas?
            </h4>
            <p className="text-xs text-slate-600">
              Pengajuan atas nama <strong>{rejectTarget.name}</strong> (
              {rejectTarget.nimNip || rejectTarget.email}) akan dikembalikan agar pengguna memperbaiki data atau foto kartunya.
            </p>
            <div>
              <label className="text-xs font-bold text-slate-700 block mb-1.5">
                Alasan Penolakan *
              </label>
              <textarea
                required
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                className="w-full p-3 rounded-xl glass-input text-xs text-slate-900"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={processingId === rejectTarget.id}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold"
              >
                Tolak Pengajuan
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
