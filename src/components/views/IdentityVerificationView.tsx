'use client';

import React, { useMemo, useRef, useState } from 'react';
import { useApp } from '@/context/AppContext';
import {
  UII_COHORT_YEARS,
  UII_FACULTIES,
  UII_INSTITUTION_NAME,
  detectUiiEmailBadge,
} from '@/lib/uiiDirectory';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  GraduationCap,
  Hourglass,
  ImagePlus,
  Loader2,
  Lock,
  LogOut,
  RefreshCw,
  Send,
  ShieldCheck,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { LogoutConfirmModal } from '@/components/LogoutConfirmModal';

export const IdentityVerificationView = () => {
  const {
    currentUser,
    submitIdentityVerification,
    refreshProfile,
    addToast,
  } = useApp();

  const status = currentUser.verificationStatus || 'UNVERIFIED';
  const [isEditingForm, setIsEditingForm] = useState(
    status === 'UNVERIFIED'
  );
  const [isCheckingStatus, setIsCheckingStatus] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);

  const emailHintIsDosen =
    currentUser.email.endsWith('@uii.ac.id') &&
    !currentUser.email.endsWith('@students.uii.ac.id');

  const [requestedRole, setRequestedRole] = useState<'MAHASISWA' | 'DOSEN'>(
    currentUser.requestedRole ||
      (currentUser.role === 'DOSEN' || emailHintIsDosen ? 'DOSEN' : 'MAHASISWA')
  );
  const [fullName, setFullName] = useState(currentUser.name || '');
  const [nimNip, setNimNip] = useState(currentUser.nimNip || '');
  const [facultyName, setFacultyName] = useState(() => {
    const matched = UII_FACULTIES.find((f) => f.name === currentUser.faculty);
    return matched ? matched.name : UII_FACULTIES[0].name;
  });
  const availablePrograms = useMemo(() => {
    return (
      UII_FACULTIES.find((f) => f.name === facultyName)?.programs ||
      UII_FACULTIES[0].programs
    );
  }, [facultyName]);
  const [studyProgram, setStudyProgram] = useState(() => {
    if (
      currentUser.studyProgram &&
      availablePrograms.includes(currentUser.studyProgram)
    ) {
      return currentUser.studyProgram;
    }
    return availablePrograms[0];
  });
  const [cohortYear, setCohortYear] = useState(
    currentUser.cohortYear || UII_COHORT_YEARS[0]
  );
  const [phone, setPhone] = useState(currentUser.phone || '');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const emailInfo = useMemo(
    () => detectUiiEmailBadge(currentUser.email),
    [currentUser.email]
  );

  const handleFacultyChange = (nextFaculty: string) => {
    setFacultyName(nextFaculty);
    const programs =
      UII_FACULTIES.find((f) => f.name === nextFaculty)?.programs || [];
    if (programs.length > 0) {
      setStudyProgram(programs[0]);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) {
      setFormError('Format foto harus JPG, PNG, atau WEBP.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setFormError('Ukuran foto KTM / Kartu Dosen maksimal 5 MB.');
      return;
    }

    setFormError(null);
    setSelectedFile(file);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPreviewUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!fullName.trim()) {
      setFormError('Nama lengkap sesuai kartu wajib diisi.');
      return;
    }
    if (!nimNip.trim()) {
      setFormError(
        requestedRole === 'DOSEN'
          ? 'NIDN / NIP Dosen UII wajib diisi.'
          : 'NIM UII wajib diisi.'
      );
      return;
    }
    if (!selectedFile) {
      setFormError(
        requestedRole === 'DOSEN'
          ? 'Foto Kartu Dosen UII / Surat Tugas Mengajar wajib dilampirkan.'
          : 'Foto KTM UII wajib dilampirkan.'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await submitIdentityVerification({
        requestedRole,
        fullName,
        nimNip,
        faculty: facultyName,
        studyProgram,
        cohortYear: requestedRole === 'MAHASISWA' ? cohortYear : undefined,
        phone,
        idCardFile: selectedFile,
      });

      if (!res.success) {
        setFormError(res.error || 'Gagal mengirim pengajuan verifikasi.');
        addToast(res.error || 'Gagal mengirim pengajuan verifikasi.', 'error');
      } else {
        setIsEditingForm(false);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCheckStatus = async () => {
    setIsCheckingStatus(true);
    try {
      await refreshProfile();
      addToast('Status verifikasi terbaru berhasil diperiksa.', 'info');
    } finally {
      setIsCheckingStatus(false);
    }
  };

  const showFormMode = status === 'UNVERIFIED' || isEditingForm;

  return (
    <div className="min-h-screen roombook-mesh-bg font-sans relative overflow-x-hidden py-6 px-4 sm:px-6">
      {/* Ambient Orbs */}
      <div
        className="fixed -top-24 -left-24 w-96 h-96 rounded-full blur-3xl pointer-events-none"
        style={{
          background:
            'radial-gradient(circle, rgba(13,148,136,0.22) 0%, transparent 70%)',
        }}
      />
      <div
        className="fixed -bottom-24 -right-24 w-96 h-96 rounded-full blur-3xl pointer-events-none"
        style={{
          background:
            'radial-gradient(circle, rgba(14,165,233,0.20) 0%, transparent 70%)',
        }}
      />

      <div className="max-w-2xl mx-auto space-y-5 relative z-10">
        {/* Top Header */}
        <div className="glass-dock rounded-[24px] px-5 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/guildspace-logo.png"
              alt="GuildSpace UII"
              className="w-9 h-9 rounded-xl object-cover border border-white/60 shadow-sm flex-shrink-0"
            />
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
                {showFormMode
                  ? 'Daftar & Verifikasi Identitas'
                  : 'Status Verifikasi Akun'}
              </h1>
              <p className="text-[11px] text-slate-500 truncate">
                Portal Khusus Civitas {UII_INSTITUTION_NAME}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsLogoutModalOpen(true)}
            className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold inline-flex items-center gap-1.5 transition-colors flex-shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Keluar</span>
          </button>
        </div>

        {showFormMode ? (
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Role Switcher Cards */}
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setRequestedRole('MAHASISWA')}
                className={`p-4 rounded-[22px] text-left transition-all border ${
                  requestedRole === 'MAHASISWA'
                    ? 'bg-white/95 border-brand-teal ring-2 ring-brand-teal/25 shadow-md'
                    : 'glass-card border-white/80 hover:bg-white/80'
                }`}
              >
                <div className="flex items-center justify-between">
                  <Users
                    className={`w-5 h-5 ${
                      requestedRole === 'MAHASISWA'
                        ? 'text-brand-teal'
                        : 'text-slate-400'
                    }`}
                  />
                  {requestedRole === 'MAHASISWA' && (
                    <CheckCircle2 className="w-4 h-4 text-brand-teal" />
                  )}
                </div>
                <div className="mt-2 font-extrabold text-sm text-slate-900">
                  Mahasiswa
                </div>
                <div className="text-[11px] text-slate-500">
                  Verifikasi NIM &amp; KTM
                </div>
              </button>

              <button
                type="button"
                onClick={() => setRequestedRole('DOSEN')}
                className={`p-4 rounded-[22px] text-left transition-all border ${
                  requestedRole === 'DOSEN'
                    ? 'bg-white/95 border-indigo-600 ring-2 ring-indigo-500/25 shadow-md'
                    : 'glass-card border-white/80 hover:bg-white/80'
                }`}
              >
                <div className="flex items-center justify-between">
                  <GraduationCap
                    className={`w-5 h-5 ${
                      requestedRole === 'DOSEN'
                        ? 'text-indigo-600'
                        : 'text-slate-400'
                    }`}
                  />
                  {requestedRole === 'DOSEN' && (
                    <CheckCircle2 className="w-4 h-4 text-indigo-600" />
                  )}
                </div>
                <div className="mt-2 font-extrabold text-sm text-slate-900">
                  Dosen
                </div>
                <div className="text-[11px] text-slate-500">
                  Verifikasi NIDN &amp; Kartu
                </div>
              </button>
            </div>

            {/* Form Card */}
            <div className="glass-card rounded-[26px] p-5 sm:p-6 space-y-4">
              {/* Google Email Banner */}
              <div className="p-3 rounded-2xl bg-slate-50/90 border border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="text-slate-500">Akun Google login: </span>
                  <span className="font-bold text-slate-900">
                    {currentUser.email}
                  </span>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                    emailInfo.isOfficialUiiDomain
                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                      : 'bg-sky-100 text-sky-800 border border-sky-200'
                  }`}
                >
                  {emailInfo.label}
                </span>
              </div>

              {status === 'REJECTED' && currentUser.verificationRejectionReason && (
                <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-xs flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
                  <div>
                    <div className="font-extrabold">
                      Alasan Penolakan Sebelumnya:
                    </div>
                    <div className="mt-0.5">
                      {currentUser.verificationRejectionReason}
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1.5">
                  Nama Lengkap (sesuai kartu) *
                </label>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Nama lengkap sesuai KTM / Kartu Dosen"
                  className="w-full px-3.5 py-2.5 rounded-xl glass-input text-sm text-slate-900"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1.5">
                  {requestedRole === 'DOSEN'
                    ? 'NIDN / NIP (Dosen UII) *'
                    : 'NIM (UII) *'}
                </label>
                <input
                  required
                  value={nimNip}
                  onChange={(e) => setNimNip(e.target.value)}
                  placeholder={
                    requestedRole === 'DOSEN'
                      ? 'Contoh: 0515088201'
                      : 'Contoh: 25523027'
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl glass-input text-sm font-mono text-slate-900"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1.5">
                  Institusi / Universitas
                </label>
                <div className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100/90 border border-slate-200 text-sm font-bold text-slate-800 flex items-center justify-between">
                  <span className="inline-flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-brand-teal" />
                    {UII_INSTITUTION_NAME}
                  </span>
                  <Lock className="w-4 h-4 text-slate-400" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1.5">
                    Fakultas (UII)
                  </label>
                  <select
                    value={facultyName}
                    onChange={(e) => handleFacultyChange(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl glass-input text-xs font-semibold text-slate-900"
                  >
                    {UII_FACULTIES.map((f) => (
                      <option key={f.id} value={f.name}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 block mb-1.5">
                    {requestedRole === 'DOSEN'
                      ? 'Departemen / Program Studi (UII)'
                      : 'Program Studi (UII)'}
                  </label>
                  <select
                    value={studyProgram}
                    onChange={(e) => setStudyProgram(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl glass-input text-xs font-semibold text-slate-900"
                  >
                    {availablePrograms.map((prog) => (
                      <option key={prog} value={prog}>
                        {prog}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {requestedRole === 'MAHASISWA' && (
                  <div>
                    <label className="text-xs font-bold text-slate-700 block mb-1.5">
                      Tahun Angkatan
                    </label>
                    <select
                      value={cohortYear}
                      onChange={(e) => setCohortYear(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl glass-input text-xs font-semibold text-slate-900"
                    >
                      {UII_COHORT_YEARS.map((yr) => (
                        <option key={yr} value={yr}>
                          {yr}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className={requestedRole === 'DOSEN' ? 'sm:col-span-2' : ''}>
                  <label className="text-xs font-bold text-slate-700 block mb-1.5">
                    Nomor WhatsApp (Opsional)
                  </label>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="08xxxxxxxxxx"
                    className="w-full px-3.5 py-2.5 rounded-xl glass-input text-sm font-mono text-slate-900"
                  />
                </div>
              </div>

              {/* Photo Upload */}
              <div className="space-y-2 pt-1">
                <label className="text-xs font-extrabold text-slate-800 block">
                  {requestedRole === 'DOSEN'
                    ? 'Foto Kartu Dosen UII / Surat Tugas Mengajar *'
                    : 'Foto KTM UII (Kartu Tanda Mahasiswa) *'}
                </label>
                <p className="text-[11px] text-slate-500">
                  {requestedRole === 'DOSEN'
                    ? 'Pastikan Nama, NIDN/NIP, dan identitas Dosen Universitas Islam Indonesia terlihat jelas (maks. 5 MB).'
                    : 'Pastikan Nama, NIM, dan identitas Universitas Islam Indonesia pada KTM terlihat jelas (maks. 5 MB).'}
                </p>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                />

                {previewUrl ? (
                  <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-slate-900/5">
                    <img
                      src={previewUrl}
                      alt="Pratinjau Kartu Identitas"
                      className="w-full max-h-60 object-contain bg-white"
                    />
                    <div className="p-2.5 bg-white/90 border-t border-slate-200 flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-700 truncate">
                        {selectedFile?.name}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="text-brand-teal font-bold hover:underline"
                        >
                          Ganti Foto
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedFile(null);
                            setPreviewUrl(null);
                          }}
                          className="text-rose-600 hover:text-rose-700"
                          title="Hapus foto"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full py-7 px-4 rounded-2xl border-2 border-dashed border-slate-300 hover:border-brand-teal bg-white/60 hover:bg-teal-50/40 transition-all flex flex-col items-center justify-center gap-1.5 text-center"
                  >
                    <ImagePlus className="w-7 h-7 text-brand-teal" />
                    <span className="text-xs font-extrabold text-brand-tealDark">
                      {requestedRole === 'DOSEN'
                        ? 'Pilih Foto Kartu Dosen'
                        : 'Pilih Foto KTM'}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Format JPG, PNG, atau WEBP
                    </span>
                  </button>
                )}
              </div>

              {formError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                {isEditingForm && status !== 'UNVERIFIED' && (
                  <button
                    type="button"
                    onClick={() => setIsEditingForm(false)}
                    className="px-4 py-3 rounded-2xl glass-pill text-xs font-bold text-slate-700"
                  >
                    Batal
                  </button>
                )}
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 py-3 px-5 rounded-2xl btn-teal text-sm font-extrabold flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {isSubmitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  <span>
                    {isSubmitting
                      ? 'Mengunggah & Mengirim...'
                      : 'Kirim Pengajuan ke Admin'}
                  </span>
                </button>
              </div>
            </div>
          </form>
        ) : (
          /* Status Mode: PENDING or REJECTED */
          <div className="space-y-4">
            <div className="glass-card rounded-[26px] p-6 sm:p-8 text-center space-y-3">
              <div
                className={`w-16 h-16 mx-auto rounded-full flex items-center justify-center ${
                  status === 'REJECTED'
                    ? 'bg-rose-100 text-rose-600'
                    : 'bg-amber-100 text-amber-600'
                }`}
              >
                {status === 'REJECTED' ? (
                  <AlertTriangle className="w-8 h-8" />
                ) : (
                  <Hourglass className="w-8 h-8" />
                )}
              </div>

              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
                {status === 'REJECTED'
                  ? 'Pengajuan Verifikasi Ditolak'
                  : 'Menunggu Persetujuan Admin'}
              </h2>

              <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
                {status === 'REJECTED'
                  ? currentUser.verificationRejectionReason ||
                    'Data atau foto KTM/KTD belum memenuhi kriteria civitas UII. Silakan perbaiki dan kirim ulang.'
                  : `Admin Sarpras UII sedang memeriksa Nama, ${
                      currentUser.requestedRole === 'DOSEN' ? 'NIDN/NIP' : 'NIM'
                    }, dan foto ${
                      currentUser.idCardType || 'KTM/KTD'
                    } Anda untuk memastikan status keaktifan di Universitas Islam Indonesia.`}
              </p>
            </div>

            {/* Ringkasan Data Pengajuan */}
            <div className="glass-card rounded-[24px] p-5 sm:p-6 space-y-4">
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-brand-teal" />
                Ringkasan Data Pengajuan
              </h3>

              <div className="divide-y divide-slate-200/70 text-xs">
                <div className="py-2 flex justify-between gap-4">
                  <span className="text-slate-500">Peran Diajukan</span>
                  <span className="font-extrabold text-slate-900">
                    {currentUser.requestedRole === 'DOSEN'
                      ? 'Dosen'
                      : 'Mahasiswa'}
                  </span>
                </div>
                <div className="py-2 flex justify-between gap-4">
                  <span className="text-slate-500">Nama Lengkap</span>
                  <span className="font-bold text-slate-900 text-right">
                    {currentUser.name}
                  </span>
                </div>
                <div className="py-2 flex justify-between gap-4">
                  <span className="text-slate-500">
                    {currentUser.requestedRole === 'DOSEN' ? 'NIDN / NIP' : 'NIM'}
                  </span>
                  <span className="font-mono font-bold text-slate-900">
                    {currentUser.nimNip || '-'}
                  </span>
                </div>
                <div className="py-2 flex justify-between gap-4">
                  <span className="text-slate-500">Email Google</span>
                  <span className="font-semibold text-slate-900 text-right break-all">
                    {currentUser.email}
                  </span>
                </div>
                <div className="py-2 flex justify-between gap-4">
                  <span className="text-slate-500">Universitas</span>
                  <span className="font-bold text-slate-900 text-right">
                    {currentUser.institution || UII_INSTITUTION_NAME}
                  </span>
                </div>
                <div className="py-2 flex justify-between gap-4">
                  <span className="text-slate-500">Fakultas</span>
                  <span className="font-semibold text-slate-900 text-right">
                    {currentUser.faculty || '-'}
                  </span>
                </div>
                <div className="py-2 flex justify-between gap-4">
                  <span className="text-slate-500">Program Studi</span>
                  <span className="font-bold text-slate-900 text-right">
                    {currentUser.studyProgram || '-'}
                  </span>
                </div>
                {currentUser.cohortYear && (
                  <div className="py-2 flex justify-between gap-4">
                    <span className="text-slate-500">Angkatan</span>
                    <span className="font-semibold text-slate-900">
                      {currentUser.cohortYear}
                    </span>
                  </div>
                )}
              </div>

              {currentUser.idCardUrl && (
                <div className="pt-2 space-y-1.5">
                  <div className="text-[11px] font-bold text-slate-500 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-brand-teal" />
                    Lampiran {currentUser.idCardType || 'KTM/KTD'} Terunggah:
                  </div>
                  <img
                    src={currentUser.idCardUrl}
                    alt="Kartu Identitas Terunggah"
                    className="w-full max-h-52 object-contain rounded-2xl border border-slate-200 bg-white"
                  />
                </div>
              )}
            </div>

            {/* Action Buttons */}
            <div className="space-y-2.5">
              {status === 'REJECTED' ? (
                <button
                  type="button"
                  onClick={() => setIsEditingForm(true)}
                  className="w-full py-3.5 px-5 rounded-2xl btn-teal text-sm font-extrabold flex items-center justify-center gap-2"
                >
                  <Send className="w-4 h-4" />
                  <span>Perbaiki &amp; Ajukan Ulang Verifikasi</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isCheckingStatus}
                  onClick={handleCheckStatus}
                  className="w-full py-3.5 px-5 rounded-2xl btn-teal text-sm font-extrabold flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <RefreshCw
                    className={`w-4 h-4 ${isCheckingStatus ? 'animate-spin' : ''}`}
                  />
                  <span>Cek Status Persetujuan</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setIsLogoutModalOpen(true)}
                className="w-full py-3 px-5 rounded-2xl glass-card hover:bg-white text-xs font-extrabold text-slate-700 border border-slate-200/80 transition-colors"
              >
                Gunakan Akun Google Lain
              </button>
            </div>
          </div>
        )}
      </div>

      <LogoutConfirmModal
        isOpen={isLogoutModalOpen}
        onClose={() => setIsLogoutModalOpen(false)}
      />
    </div>
  );
};
