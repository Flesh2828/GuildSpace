'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AdminQrVerifyResult, useApp } from '@/context/AppContext';
import {
  Camera,
  CheckCircle2,
  FileImage,
  Keyboard,
  Loader2,
  QrCode,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  Upload,
  X,
  XCircle,
} from 'lucide-react';

interface AdminQrScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type ScannerTab = 'CAMERA' | 'UPLOAD' | 'MANUAL';

interface CameraOption {
  id: string;
  label: string;
}

interface Html5QrcodeInstance {
  isScanning: boolean;
  start: (
    cameraIdOrConfig: string | MediaTrackConstraints,
    configuration: { fps: number; qrbox?: { width: number; height: number }; aspectRatio?: number },
    qrCodeSuccessCallback: (decodedText: string) => void,
    qrCodeErrorCallback: () => void
  ) => Promise<null>;
  stop: () => Promise<void>;
  clear: () => void;
  scanFile: (imageFile: File, showImage?: boolean) => Promise<string>;
}

const LIVE_READER_ID = 'admin-qr-live-reader';
const FILE_READER_ID = 'admin-qr-file-reader';

export const AdminQrScannerModal = ({ isOpen, onClose }: AdminQrScannerModalProps) => {
  const { verifyAdminQrScan } = useApp();

  const [activeTab, setActiveTab] = useState<ScannerTab>('CAMERA');
  const [cameras, setCameras] = useState<CameraOption[]>([]);
  const [selectedCameraIndex, setSelectedCameraIndex] = useState(0);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isCameraStarting, setIsCameraStarting] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [manualInput, setManualInput] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<AdminQrVerifyResult | null>(null);

  const scannerRef = useRef<Html5QrcodeInstance | null>(null);
  const isProcessingRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopLiveScanner = useCallback(async () => {
    const instance = scannerRef.current;
    scannerRef.current = null;
    if (!instance) return;
    try {
      if (instance.isScanning) {
        await instance.stop();
      }
    } catch {
      // Abaikan error saat menghentikan stream kamera yang sudah berhenti
    }
    try {
      instance.clear();
    } catch {
      // Abaikan error pembersihan DOM container
    }
  }, []);

  const handleDecodedPayload = useCallback(
    async (decodedText: string) => {
      if (isProcessingRef.current) return;
      isProcessingRef.current = true;
      setIsVerifying(true);
      try {
        await stopLiveScanner();
        const result = await verifyAdminQrScan(decodedText);
        setScanResult(result);
      } finally {
        setIsVerifying(false);
        isProcessingRef.current = false;
      }
    },
    [stopLiveScanner, verifyAdminQrScan]
  );

  // Reset modal state saat ditutup
  useEffect(() => {
    if (!isOpen) {
      setScanResult(null);
      setCameraError(null);
      setUploadError(null);
      setManualInput('');
      setIsVerifying(false);
      isProcessingRef.current = false;
      void stopLiveScanner();
    }
  }, [isOpen, stopLiveScanner]);

  // Lifecycle kamera live saat tab CAMERA aktif dan belum ada hasil
  useEffect(() => {
    if (!isOpen || activeTab !== 'CAMERA' || scanResult) {
      void stopLiveScanner();
      return;
    }

    let cancelled = false;

    const startCamera = async () => {
      setCameraError(null);
      setIsCameraStarting(true);

      if (typeof window === 'undefined' || !navigator?.mediaDevices?.getUserMedia) {
        if (!cancelled) {
          setIsCameraStarting(false);
          setCameraError(
            'Browser atau koneksi saat ini tidak mengizinkan akses kamera (pastikan HTTPS/localhost), atau silakan gunakan tab "Upload Gambar QR" / "Input Kode".'
          );
        }
        return;
      }

      try {
        const { Html5Qrcode } = await import('html5-qrcode');
        if (cancelled) return;

        let availableCameras: CameraOption[] = [];
        try {
          const devices = await Html5Qrcode.getCameras();
          availableCameras = devices.map((d, idx) => ({
            id: d.id,
            label: d.label || `Kamera ${idx + 1}`,
          }));
        } catch {
          availableCameras = [];
        }

        if (cancelled) return;
        setCameras(availableCameras);

        // Pastikan element mount tersedia sebelum inisialisasi
        const mountEl = document.getElementById(LIVE_READER_ID);
        if (!mountEl) {
          setIsCameraStarting(false);
          return;
        }

        const instance = new Html5Qrcode(LIVE_READER_ID, false) as unknown as Html5QrcodeInstance;
        scannerRef.current = instance;

        // Pilih kamera belakang jika tersedia, atau gunakan index yang dipilih user
        let cameraTarget: string | MediaTrackConstraints = { facingMode: 'environment' };
        if (availableCameras.length > 0) {
          const safeIdx = selectedCameraIndex % availableCameras.length;
          if (selectedCameraIndex === 0) {
            const rearCam = availableCameras.find((c) =>
              /back|rear|environment|belakang/i.test(c.label)
            );
            cameraTarget = rearCam ? rearCam.id : availableCameras[0].id;
          } else {
            cameraTarget = availableCameras[safeIdx].id;
          }
        }

        await instance.start(
          cameraTarget,
          {
            fps: 10,
            qrbox: { width: 220, height: 220 },
            aspectRatio: 1.0,
          },
          (decodedText) => {
            if (!cancelled) {
              void handleDecodedPayload(decodedText);
            }
          },
          () => {
            // Frame gagal decode diabaikan sampai frame QR terbaca
          }
        );

        if (cancelled) {
          await stopLiveScanner();
          return;
        }
        setIsCameraStarting(false);
      } catch (err) {
        if (cancelled) return;
        setIsCameraStarting(false);
        const msg = err instanceof Error ? err.message : '';
        if (/notallowed|permission|denied/i.test(msg)) {
          setCameraError(
            'Izin kamera ditolak oleh browser. Izinkan akses kamera di pengaturan browser, atau gunakan tab "Upload Gambar QR" / "Input Kode".'
          );
        } else {
          setCameraError(
            'Kamera tidak tersedia atau terblokir (non-HTTPS). Anda tetap dapat memverifikasi lewat tab "Upload Gambar QR" atau "Input Kode".'
          );
        }
        await stopLiveScanner();
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      void stopLiveScanner();
    };
  }, [isOpen, activeTab, scanResult, selectedCameraIndex, handleDecodedPayload, stopLiveScanner]);

  const handleUploadQrImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadError(null);
    setIsVerifying(true);
    try {
      const { Html5Qrcode } = await import('html5-qrcode');
      const fileScanner = new Html5Qrcode(FILE_READER_ID, false) as unknown as Html5QrcodeInstance;
      const decodedText = await fileScanner.scanFile(file, false);
      try {
        fileScanner.clear();
      } catch {
        // abaikan
      }
      const result = await verifyAdminQrScan(decodedText);
      setScanResult(result);
    } catch {
      setUploadError(
        'QR Code tidak terbaca pada gambar tersebut. Pastikan gambar jelas dan tidak terpotong.'
      );
    } finally {
      setIsVerifying(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualInput.trim() || isVerifying) return;
    setIsVerifying(true);
    try {
      const result = await verifyAdminQrScan(manualInput.trim());
      setScanResult(result);
    } finally {
      setIsVerifying(false);
    }
  };

  const handleResetScan = () => {
    setScanResult(null);
    setUploadError(null);
    setCameraError(null);
    setManualInput('');
    isProcessingRef.current = false;
  };

  const formatSchedule = (startIso?: string, endIso?: string) => {
    if (!startIso || !endIso) return '-';
    try {
      const s = new Date(startIso);
      const e = new Date(endIso);
      const dateStr = s.toLocaleDateString('id-ID', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
      const sH = String(s.getHours()).padStart(2, '0');
      const sM = String(s.getMinutes()).padStart(2, '0');
      const eH = String(e.getHours()).padStart(2, '0');
      const eM = String(e.getMinutes()).padStart(2, '0');
      return `${dateStr} (${sH}:${sM} - ${eH}:${eM} WIB)`;
    } catch {
      return `${startIso} - ${endIso}`;
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-md">
      <div className="glass-dock rounded-[28px] max-w-lg w-full p-6 space-y-5 relative max-h-[92vh] overflow-y-auto">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-full glass-pill text-slate-500 hover:text-slate-900"
          aria-label="Tutup scanner QR"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Header */}
        <div className="space-y-1 pr-8">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-mint text-brand-tealDark text-[10px] font-extrabold uppercase tracking-wider border border-teal-200">
            <ShieldCheck className="w-3.5 h-3.5" />
            Admin QR Verifier • Mahasiswa &amp; Dosen
          </span>
          <h2 className="text-lg font-extrabold text-slate-900 pt-1">
            Scan QR Bukti Reservasi Ruangan
          </h2>
          <p className="text-xs text-slate-600">
            Arahkan kamera ke QR milik Mahasiswa/Dosen. Jika bukti valid dan tidak bentrok,
            reservasi langsung disetujui &amp; terverifikasi otomatis.
          </p>
        </div>

        {/* Hidden container khusus untuk Html5Qrcode.scanFile */}
        <div id={FILE_READER_ID} className="hidden" />

        {scanResult ? (
          /* Result View */
          <div className="space-y-4">
            <div
              className={`p-5 rounded-3xl border text-center space-y-2 ${
                scanResult.success
                  ? 'bg-emerald-50/90 border-emerald-300 text-emerald-950'
                  : 'bg-rose-50/90 border-rose-300 text-rose-950'
              }`}
            >
              {scanResult.success ? (
                <CheckCircle2 className="w-11 h-11 text-emerald-600 mx-auto" />
              ) : (
                <XCircle className="w-11 h-11 text-rose-600 mx-auto" />
              )}

              <div className="text-xs font-extrabold uppercase tracking-wider">
                {scanResult.action === 'APPROVED'
                  ? 'RESERVASI DISETUJUI & TERVERIFIKASI ADMIN'
                  : scanResult.action === 'CHECKED_IN'
                  ? 'CHECK-IN TERVERIFIKASI — RUANGAN AKTIF'
                  : scanResult.action === 'ALREADY_VERIFIED'
                  ? 'RESERVASI SUDAH TERVERIFIKASI ADMIN'
                  : 'VERIFIKASI QR GAGAL'}
              </div>
              <p className="text-xs font-medium leading-relaxed">{scanResult.message}</p>
            </div>

            {scanResult.reservation && (
              <div className="p-4 rounded-2xl bg-white/80 border border-slate-200/80 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-dashed border-slate-200">
                  <span className="font-mono font-extrabold text-brand-tealDark bg-brand-mint px-2.5 py-0.5 rounded-lg">
                    {scanResult.reservation.id}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {scanResult.requesterRoleLabel && (
                      <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 font-bold text-[10px]">
                        {scanResult.requesterRoleLabel}
                      </span>
                    )}
                    <span
                      className={`px-2.5 py-0.5 rounded-full font-extrabold text-[10px] ${
                        scanResult.reservation.status === 'IN_USE'
                          ? 'bg-emerald-600 text-white'
                          : scanResult.reservation.status === 'APPROVED'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {scanResult.reservation.status}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span className="text-slate-500 block text-[11px]">Pemesan</span>
                    <span className="font-bold text-slate-900">
                      {scanResult.reservation.userName}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">Unit / Lembaga</span>
                    <span className="font-bold text-slate-900">
                      {scanResult.reservation.organization}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">Ruangan</span>
                    <span className="font-bold text-slate-900">
                      {scanResult.roomName || scanResult.reservation.roomId}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block text-[11px]">Jumlah Peserta</span>
                    <span className="font-mono font-bold text-slate-900">
                      {scanResult.reservation.participantCount} Orang
                    </span>
                  </div>
                </div>

                <div className="pt-1 border-t border-dashed border-slate-200">
                  <span className="text-slate-500 block text-[11px]">Kegiatan</span>
                  <span className="font-bold text-slate-900">
                    {scanResult.reservation.purpose}
                  </span>
                </div>

                <div>
                  <span className="text-slate-500 block text-[11px]">Jadwal</span>
                  <span className="font-mono font-bold text-slate-800">
                    {formatSchedule(
                      scanResult.reservation.startTime,
                      scanResult.reservation.endTime
                    )}
                  </span>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleResetScan}
                className="py-2.5 px-4 rounded-2xl btn-teal font-bold text-xs flex items-center justify-center gap-1.5"
              >
                <ScanLine className="w-4 h-4" />
                <span>Scan QR Berikutnya</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="py-2.5 px-4 rounded-2xl glass-pill hover:bg-white text-slate-800 font-bold text-xs"
              >
                Tutup
              </button>
            </div>
          </div>
        ) : (
          /* Scanner Tabs + Body */
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-1.5 p-1.5 rounded-2xl bg-white/70 border border-slate-200/80 text-xs font-bold">
              <button
                type="button"
                onClick={() => setActiveTab('CAMERA')}
                className={`py-2 px-2 rounded-xl flex items-center justify-center gap-1.5 transition-all ${
                  activeTab === 'CAMERA'
                    ? 'btn-teal text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Kamera Live</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('UPLOAD')}
                className={`py-2 px-2 rounded-xl flex items-center justify-center gap-1.5 transition-all ${
                  activeTab === 'UPLOAD'
                    ? 'btn-teal text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <FileImage className="w-3.5 h-3.5" />
                <span>Upload QR</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('MANUAL')}
                className={`py-2 px-2 rounded-xl flex items-center justify-center gap-1.5 transition-all ${
                  activeTab === 'MANUAL'
                    ? 'btn-teal text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Keyboard className="w-3.5 h-3.5" />
                <span>Input Kode</span>
              </button>
            </div>

            {activeTab === 'CAMERA' && (
              <div className="space-y-3">
                <div className="relative rounded-2xl overflow-hidden bg-slate-950 border border-slate-800 min-h-[260px] flex items-center justify-center">
                  <div id={LIVE_READER_ID} className="w-full" />

                  {(isCameraStarting || isVerifying) && (
                    <div className="absolute inset-0 bg-slate-950/75 flex flex-col items-center justify-center gap-2 text-white text-xs font-bold">
                      <Loader2 className="w-7 h-7 animate-spin text-teal-400" />
                      <span>
                        {isVerifying
                          ? 'Memverifikasi bukti QR ke database...'
                          : 'Mengaktifkan kamera scanner...'}
                      </span>
                    </div>
                  )}
                </div>

                {cameras.length > 1 && !cameraError && (
                  <button
                    type="button"
                    onClick={() => setSelectedCameraIndex((prev) => prev + 1)}
                    className="w-full py-2 px-3 rounded-xl glass-pill hover:bg-white text-slate-700 text-xs font-bold flex items-center justify-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-brand-teal" />
                    <span>Ganti Kamera ({cameras.length} tersedia)</span>
                  </button>
                )}

                {cameraError && (
                  <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-2">
                    <p className="font-semibold leading-relaxed">{cameraError}</p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveTab('UPLOAD')}
                        className="px-3 py-1.5 rounded-xl bg-white border border-amber-300 font-bold text-[11px] hover:bg-amber-100"
                      >
                        Upload Gambar QR
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('MANUAL')}
                        className="px-3 py-1.5 rounded-xl bg-white border border-amber-300 font-bold text-[11px] hover:bg-amber-100"
                      >
                        Input Kode / ID
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'UPLOAD' && (
              <div className="space-y-3">
                <label className="block p-6 rounded-3xl border-2 border-dashed border-teal-300 bg-white/75 hover:bg-white text-center cursor-pointer transition-colors space-y-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleUploadQrImage}
                    className="hidden"
                  />
                  <div className="w-11 h-11 rounded-2xl bg-brand-mint text-brand-tealDark flex items-center justify-center mx-auto">
                    {isVerifying ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      <Upload className="w-5 h-5" />
                    )}
                  </div>
                  <div className="text-xs font-extrabold text-slate-900">
                    {isVerifying
                      ? 'Membaca & memverifikasi gambar QR...'
                      : 'Pilih Screenshot / Foto QR Pemesan'}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Mendukung PNG, JPG, WEBP dari QR Bukti Reservasi Mahasiswa maupun Dosen.
                  </p>
                </label>

                {uploadError && (
                  <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
                    {uploadError}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'MANUAL' && (
              <form onSubmit={handleManualSubmit} className="space-y-3">
                <div className="p-4 rounded-2xl bg-white/80 border border-slate-200/80 space-y-2">
                  <label className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                    <QrCode className="w-4 h-4 text-brand-teal" />
                    <span>Tempel Kode QR (GS2|...) atau ID Reservasi</span>
                  </label>
                  <input
                    type="text"
                    value={manualInput}
                    onChange={(e) => setManualInput(e.target.value)}
                    placeholder="Contoh: GS2|GS-101|room-lab-ai|GS-PROOF-... atau GS-101"
                    className="w-full px-3.5 py-2.5 rounded-xl glass-input text-xs font-mono text-slate-900 focus:outline-none"
                  />
                  <p className="text-[11px] text-slate-500">
                    Cocok digunakan saat scanner kamera belum tersedia atau untuk verifikasi cepat
                    berdasarkan nomor registrasi.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={!manualInput.trim() || isVerifying}
                  className="w-full py-3 rounded-2xl btn-teal font-bold text-xs flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {isVerifying ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  <span>{isVerifying ? 'Memverifikasi...' : 'Verifikasi & Setujui'}</span>
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
