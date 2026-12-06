'use client';

import React, { useMemo } from 'react';
import { useApp } from '@/context/AppContext';
import {
  computeSarprasAnalytics,
  generateSarprasCsv,
  generateSarprasExcelXml,
  generateSarprasPdfHtml,
} from '@/lib/reportExporter';
import {
  BarChart3,
  TrendingUp,
  CheckCircle2,
  XCircle,
  Clock,
  Printer,
  History,
  Zap,
  FileSpreadsheet,
  FileDown,
  ShieldAlert,
  CalendarClock,
  Send,
} from 'lucide-react';

export const ReportsView = () => {
  const {
    currentUser,
    rooms,
    reservations,
    logs,
    unavailabilities,
    reportSchedule,
    saveReportSchedule,
    dispatchExternalNotification,
    addToast,
  } = useApp();

  const summary = useMemo(
    () => computeSarprasAnalytics(rooms, reservations, unavailabilities),
    [rooms, reservations, unavailabilities]
  );

  const maxPeak = Math.max(...summary.peakHours.map((p) => p.count), 1);

  const downloadFile = (content: string, filename: string, mimeType: string) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportExcel = () => {
    const xml = generateSarprasExcelXml(rooms, reservations, logs, unavailabilities);
    const dateStamp = new Date().toISOString().split('T')[0];
    downloadFile(
      xml,
      `Laporan_Sarpras_GuildSpace_${dateStamp}.xls`,
      'application/vnd.ms-excel;charset=utf-8'
    );
    saveReportSchedule({ ...reportSchedule, lastExportedAt: new Date().toISOString() });
    addToast('Workbook Excel Multi-Sheet (.xls) standar Sarpras berhasil diunduh.', 'success');
  };

  const handleExportCsv = () => {
    const csv = generateSarprasCsv(rooms, reservations, unavailabilities);
    const dateStamp = new Date().toISOString().split('T')[0];
    downloadFile(
      csv,
      `Laporan_Utilisasi_Sarpras_${dateStamp}.csv`,
      'text/csv;charset=utf-8'
    );
    saveReportSchedule({ ...reportSchedule, lastExportedAt: new Date().toISOString() });
    addToast('Laporan CSV UTF-8 berhasil diekspor.', 'success');
  };

  const handleExportPdf = () => {
    const html = generateSarprasPdfHtml(
      rooms,
      reservations,
      logs,
      unavailabilities,
      currentUser.name
    );
    const printWin = window.open('', '_blank', 'width=960,height=760');
    if (printWin) {
      printWin.document.open();
      printWin.document.write(html);
      printWin.document.close();
      printWin.focus();
      setTimeout(() => printWin.print(), 300);
    } else {
      window.print();
    }
    saveReportSchedule({ ...reportSchedule, lastExportedAt: new Date().toISOString() });
    addToast('Dokumen PDF resmi berstandar Sarpras siap dicetak / disimpan.', 'success');
  };

  const handleSendReportSummaryToBots = async () => {
    await dispatchExternalNotification(
      'REPORT_SUMMARY',
      `Rekap Laporan Sarpras (${summary.documentNumber})`,
      `📊 Total Booking: ${summary.totalReservations} | Disetujui/Aktif: ${summary.approvedOrActive} (${summary.approvalRatePct}%)\n✅ Kepatuhan QR Check-In: ${summary.checkInCompliancePct}%\n⚠️ Tingkat No-Show/Ghost: ${summary.noShowRatePct}%\n⏰ Jam Tersibuk: ${summary.busiestHourLabel} | Energi: ${summary.totalEstimatedEnergyKwh} kWh`,
      { channelFilter: 'DISCORD' }
    );
    addToast('Ringkasan laporan otomatis dikirim ke kanal Bot Discord.', 'success');
  };

  return (
    <div className="space-y-6">
      {/* Header + Automated Export Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-brand-mint text-brand-tealDark text-[10px] font-extrabold uppercase tracking-wider mb-1">
            Standar Administrasi Sarpras • {summary.documentNumber}
          </span>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
            Dashboard Pengelola &amp; Export Report Otomatis
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            Statistik utilisasi ruang, analisis jam sibuk, tingkat no-show / ghost-booking, dan ekspor otomatis PDF/Excel.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            onClick={handleExportExcel}
            className="px-3.5 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition-colors"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>Export Excel (.xls)</span>
          </button>

          <button
            onClick={handleExportCsv}
            className="px-3.5 py-2.5 rounded-2xl glass-pill hover:bg-white text-slate-800 font-bold text-xs flex items-center gap-1.5"
          >
            <FileDown className="w-4 h-4 text-brand-teal" />
            <span>CSV</span>
          </button>

          <button
            onClick={handleExportPdf}
            className="px-4 py-2.5 rounded-2xl btn-teal font-bold text-xs flex items-center gap-1.5"
          >
            <Printer className="w-4 h-4" />
            <span>Export PDF Resmi</span>
          </button>
        </div>
      </div>

      {/* Glass KPI Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-glass glass-card">
          <p className="text-xs font-bold text-slate-500">Total Pengajuan &amp; Kuliah</p>
          <h3 className="text-2xl font-extrabold text-slate-900 mt-1 font-mono tabular-nums">
            {summary.totalReservations}
          </h3>
          <p className="text-[11px] text-slate-500 mt-1">
            +{summary.academicBlocksCount} slot kuliah SIAKAD terkunci
          </p>
        </div>

        <div className="p-5 rounded-glass glass-card border-l-4 border-l-emerald-500">
          <p className="text-xs font-bold text-slate-500">Kepatuhan QR Check-In</p>
          <h3 className="text-2xl font-extrabold text-emerald-700 mt-1 font-mono tabular-nums">
            {summary.checkInCompliancePct}%
          </h3>
          <p className="text-[11px] text-slate-500 mt-1">
            {summary.checkedInCount} presensi terverifikasi • {summary.approvalRatePct}% disetujui
          </p>
        </div>

        <div className="p-5 rounded-glass glass-card border-l-4 border-l-rose-500">
          <p className="text-xs font-bold text-slate-500 flex items-center gap-1">
            <ShieldAlert className="w-3.5 h-3.5 text-rose-500" />
            Tingkat No-Show / Ghost
          </p>
          <h3 className="text-2xl font-extrabold text-rose-700 mt-1 font-mono tabular-nums">
            {summary.noShowRatePct}%
          </h3>
          <p className="text-[11px] text-slate-500 mt-1">
            {summary.ghostBookings} auto-release 15m • {summary.pending} pending
          </p>
        </div>

        <div className="p-5 rounded-glass glass-card border-l-4 border-l-brand-teal">
          <p className="text-xs font-bold text-slate-500 flex items-center gap-1">
            <Zap className="w-3.5 h-3.5 text-brand-teal" />
            Jam Tersibuk &amp; Energi
          </p>
          <h3 className="text-2xl font-extrabold text-brand-tealDark mt-1 font-mono tabular-nums">
            {summary.busiestHourLabel}
          </h3>
          <p className="text-[11px] text-slate-500 mt-1">
            Estimasi daya: {summary.totalEstimatedEnergyKwh} kWh
          </p>
        </div>
      </div>

      {/* Automated Sarpras Export Scheduler Panel */}
      <div className="p-5 rounded-[24px] glass-card flex flex-col md:flex-row md:items-center justify-between gap-4 no-print">
        <div className="space-y-1">
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-brand-teal" />
            Jadwal Ekspor Laporan Otomatis Sarpras
          </h3>
          <p className="text-xs text-slate-600">
            Kirim rekap utilisasi rutin secara otomatis sesuai format administrasi kampus.
            {reportSchedule.lastExportedAt && (
              <span className="ml-1 font-mono text-[11px] text-brand-tealDark">
                (Terakhir: {new Date(reportSchedule.lastExportedAt).toLocaleString('id-ID')})
              </span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={reportSchedule.frequency}
            onChange={(e) =>
              saveReportSchedule({
                ...reportSchedule,
                frequency: e.target.value as 'WEEKLY' | 'MONTHLY',
              })
            }
            className="px-3 py-2 rounded-xl glass-input font-bold"
          >
            <option value="WEEKLY">Mingguan (Setiap Jumat)</option>
            <option value="MONTHLY">Bulanan (Akhir Bulan)</option>
          </select>

          <select
            value={reportSchedule.format}
            onChange={(e) =>
              saveReportSchedule({
                ...reportSchedule,
                format: e.target.value as 'PDF' | 'EXCEL',
              })
            }
            className="px-3 py-2 rounded-xl glass-input font-bold"
          >
            <option value="PDF">Format PDF Resmi</option>
            <option value="EXCEL">Format Excel (.xls)</option>
          </select>

          <button
            type="button"
            onClick={handleSendReportSummaryToBots}
            className="px-3.5 py-2 rounded-xl btn-teal font-bold flex items-center gap-1.5"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Kirim Rekap ke Bot Discord</span>
          </button>
        </div>
      </div>

      {/* Grid: Room Utilization Rate + Peak Hours */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 p-6 rounded-[24px] glass-card space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-brand-teal" />
              Tingkat Utilisasi &amp; Kepatuhan per Ruangan
            </h3>
            <span className="text-xs font-semibold text-slate-500">Booking + Kuliah SIAKAD</span>
          </div>

          <div className="space-y-4 pt-1">
            {summary.roomMetrics.map((m) => (
              <div key={m.roomId} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs gap-2">
                  <span className="font-bold text-slate-900 truncate">{m.roomName}</span>
                  <span className="font-mono font-extrabold text-brand-tealDark tabular-nums whitespace-nowrap">
                    {m.utilizationRatePct}% • {m.totalBookings} Booking
                  </span>
                </div>
                <div className="w-full h-3 rounded-full bg-white/80 border border-slate-200/80 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-brand-tealDark via-brand-teal to-sky-400 transition-all duration-500"
                    style={{ width: `${Math.max(m.utilizationRatePct, 6)}%` }}
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between text-[10px] text-slate-500 gap-2">
                  <span>{m.building}</span>
                  <span className="font-mono">
                    {m.bookedHours}j booking • {m.academicBlockedHours}j kuliah • {m.checkedInCount} check-in • {m.ghostCount} ghost
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="p-6 rounded-[24px] glass-card space-y-4">
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-brand-teal" />
            Distribusi Jam Sibuk (Peak Hours)
          </h3>

          <div className="space-y-2">
            {summary.peakHours.map((bucket) => {
              const widthPct = Math.round((bucket.count / maxPeak) * 100);
              return (
                <div key={bucket.hour} className="flex items-center gap-2 text-[11px]">
                  <span className="w-11 font-mono font-bold text-slate-600">{bucket.hourLabel}</span>
                  <div className="flex-1 h-2.5 rounded-full bg-white/80 border border-slate-200/80 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-teal-500 to-sky-500"
                      style={{ width: `${bucket.count > 0 ? Math.max(widthPct, 10) : 0}%` }}
                    />
                  </div>
                  <span className="w-6 text-right font-mono font-extrabold text-slate-700">
                    {bucket.count}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200/70 text-[11px]">
            <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-200 flex items-center justify-between">
              <span className="font-bold text-emerald-900 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                Aktif
              </span>
              <span className="font-mono font-extrabold text-emerald-800">
                {summary.approvedOrActive}
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-200 flex items-center justify-between">
              <span className="font-bold text-rose-900 flex items-center gap-1">
                <XCircle className="w-3.5 h-3.5 text-rose-600" />
                Ditolak
              </span>
              <span className="font-mono font-extrabold text-rose-800">{summary.rejected}</span>
            </div>
            <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-200 flex items-center justify-between">
              <span className="font-bold text-amber-900 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-amber-600" />
                Pending
              </span>
              <span className="font-mono font-extrabold text-amber-900">{summary.pending}</span>
            </div>
            <div className="p-2.5 rounded-xl bg-slate-200/70 border border-slate-300 flex items-center justify-between">
              <span className="font-bold text-slate-700">Ghost</span>
              <span className="font-mono font-extrabold text-slate-800">
                {summary.ghostBookings}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Audit Log Table */}
      <div className="p-6 rounded-[24px] glass-card space-y-4">
        <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
          <History className="w-4 h-4 text-brand-teal" />
          Rekam Jejak Aktivitas Persetujuan, QR Check-In &amp; Auto-Release (Audit Log)
        </h3>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200/80 text-slate-500 text-[10px] uppercase font-extrabold">
                <th className="py-2.5 px-3">Waktu</th>
                <th className="py-2.5 px-3">No. Reservasi</th>
                <th className="py-2.5 px-3">Petugas / Sistem</th>
                <th className="py-2.5 px-3">Perubahan Status</th>
                <th className="py-2.5 px-3">Catatan / Alasan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/60">
              {logs.map((log) => (
                <tr key={log.id} className="hover:bg-white/60 transition-colors">
                  <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500">
                    {new Date(log.createdAt).toLocaleString('id-ID')}
                  </td>
                  <td className="py-2.5 px-3 font-mono font-extrabold text-brand-tealDark">
                    {log.reservationId}
                  </td>
                  <td className="py-2.5 px-3 font-bold text-slate-900">{log.adminName}</td>
                  <td className="py-2.5 px-3 font-semibold text-slate-700">
                    {log.previousStatus} &rarr;{' '}
                    <span className="text-brand-tealDark font-extrabold">{log.newStatus}</span>
                  </td>
                  <td className="py-2.5 px-3 text-slate-600 italic">
                    {log.reason ? `"${log.reason}"` : '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
