import 'dart:convert';
import 'dart:io';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:path_provider/path_provider.dart';
import '../services/supabase_service.dart';
import '../theme/app_theme.dart';
import '../utils/report_exporter.dart';
import '../widgets/glass_surface.dart';

class AdminReportsScreen extends StatefulWidget {
  const AdminReportsScreen({super.key});

  @override
  State<AdminReportsScreen> createState() => _AdminReportsScreenState();
}

class _AdminReportsScreenState extends State<AdminReportsScreen> {
  bool _isSendingBots = false;

  Future<void> _exportCsv() async {
    final csv = SarprasReportExporter.buildCsvReport(
      rooms: SupabaseService.cachedRooms,
      reservations: SupabaseService.cachedReservations,
      academicBlocks: SupabaseService.cachedAcademicBlocks,
    );
    final now = DateTime.now();
    final fileName =
        'Laporan_Sarpras_GuildSpace_${now.year}${now.month.toString().padLeft(2, '0')}${now.day.toString().padLeft(2, '0')}.csv';
    final bytes = Uint8List.fromList(utf8.encode('\uFEFF$csv'));

    String? savedPath;
    if (!kIsWeb) {
      try {
        final picked = await FilePicker.platform.saveFile(
          dialogTitle: 'Simpan Laporan Excel/CSV Sarpras',
          fileName: fileName,
          type: FileType.custom,
          allowedExtensions: const ['csv'],
          bytes: bytes,
        );
        if (picked != null && picked.trim().isNotEmpty) {
          savedPath = picked;
          // Di Windows/macOS/Linux saveFile mengembalikan path tetapi tidak selalu menulis bytes secara otomatis
          if (Platform.isWindows || Platform.isMacOS || Platform.isLinux) {
            final file = File(picked);
            await file.writeAsBytes(bytes, flush: true);
          }
        }
      } catch (_) {
        // fallback ke folder dokumen aplikasi
      }

      if (savedPath == null) {
        try {
          final dir = (await getDownloadsDirectory()) ??
              await getApplicationDocumentsDirectory();
          final file = File('${dir.path}${Platform.pathSeparator}$fileName');
          await file.writeAsBytes(bytes, flush: true);
          savedPath = file.path;
        } catch (_) {}
      }
    }

    await Clipboard.setData(ClipboardData(text: csv));
    SupabaseService.saveReportSchedule(
      SupabaseService.reportSchedule.copyWith(lastExportedAt: DateTime.now()),
    );
    if (!mounted) return;
    setState(() {});
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          savedPath != null
              ? 'File CSV berhasil disimpan di: $savedPath'
              : 'Laporan CSV berhasil disalin ke clipboard (siap ditempel ke Excel).',
        ),
        backgroundColor: AppColors.statusAvailable,
        duration: const Duration(seconds: 5),
      ),
    );
  }

  Future<void> _sendSummaryToBots(SarprasReportSummary s) async {
    setState(() => _isSendingBots = true);
    try {
      final res = await SupabaseService.dispatchExternalNotification(
        eventType: 'REPORT_SUMMARY',
        title: 'Rekap Laporan Sarpras (${s.documentNumber})',
        message:
            'Total Booking: ${s.totalReservations} | Kepatuhan QR: ${s.checkInCompliancePct}% | No-Show/Ghost: ${s.noShowRatePct}% | Jam Sibuk: ${s.busiestHourLabel}',
        channelFilter: 'DISCORD',
      );
      if (!mounted) return;
      final bg = res.status == 'SENT'
          ? AppColors.statusAvailable
          : res.status == 'FAILED'
              ? Colors.red.shade700
              : Colors.orange.shade700;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            res.note ?? 'Ringkasan laporan diproses (status: ${res.status}).',
          ),
          backgroundColor: bg,
        ),
      );
    } finally {
      if (mounted) setState(() => _isSendingBots = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final summary = SarprasReportExporter.computeSummary(
      rooms: SupabaseService.cachedRooms,
      reservations: SupabaseService.cachedReservations,
      academicBlocks: SupabaseService.cachedAcademicBlocks,
    );
    final schedule = SupabaseService.reportSchedule;

    return Scaffold(
      backgroundColor: AppColors.canvasMeshStart,
      appBar: AppBar(
        title: Text(
          'Laporan & Export Sarpras',
          style: GoogleFonts.plusJakartaSans(fontWeight: FontWeight.w800, fontSize: 16),
        ),
      ),
      body: MeshCanvasBackground(
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 32),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              // Document Header & Export Actions
              GlassCard(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      summary.documentNumber,
                      style: GoogleFonts.jetBrainsMono(
                        fontSize: 10.5,
                        fontWeight: FontWeight.w800,
                        color: AppColors.brandTealDark,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      'Export Report Otomatis Standar Sarpras',
                      style: GoogleFonts.plusJakartaSans(
                        fontSize: 15,
                        fontWeight: FontWeight.w800,
                        color: AppColors.textPrimary,
                      ),
                    ),
                    const SizedBox(height: 12),
                    Row(
                      children: [
                        Expanded(
                          child: ElevatedButton.icon(
                            onPressed: _exportCsv,
                            icon: const Icon(Icons.table_view_rounded, size: 16),
                            label: const Text('Export Excel/CSV',
                                style: TextStyle(fontSize: 11.5)),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: OutlinedButton.icon(
                            onPressed: _isSendingBots
                                ? null
                                : () => _sendSummaryToBots(summary),
                            icon: const Icon(Icons.send_rounded, size: 15),
                            label: Text(
                              _isSendingBots ? 'Mengirim...' : 'Kirim Bot Discord',
                              style: const TextStyle(fontSize: 11.5),
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    SwitchListTile(
                      dense: true,
                      contentPadding: EdgeInsets.zero,
                      title: Text(
                        'Auto-Report ${schedule.frequency} (${schedule.format})',
                        style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700),
                      ),
                      value: schedule.enabled,
                      activeThumbColor: AppColors.brandTeal,
                      onChanged: (val) {
                        SupabaseService.saveReportSchedule(
                          schedule.copyWith(enabled: val),
                        );
                        setState(() {});
                      },
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 12),

              // 4 KPI Cards
              GridView.count(
                crossAxisCount: 2,
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                crossAxisSpacing: 10,
                mainAxisSpacing: 10,
                childAspectRatio: 1.55,
                children: [
                  _kpiCard('Total Booking', '${summary.totalReservations}',
                      '+${summary.academicBlocksCount} kuliah', AppColors.brandTeal),
                  _kpiCard('Kepatuhan QR', '${summary.checkInCompliancePct}%',
                      '${summary.checkedInCount} check-in', AppColors.statusAvailable),
                  _kpiCard('No-Show / Ghost', '${summary.noShowRatePct}%',
                      '${summary.ghostBookings} auto-release', AppColors.statusRejected),
                  _kpiCard('Jam Tersibuk', summary.busiestHourLabel,
                      '${summary.totalEstimatedEnergyKwh} kWh', AppColors.brandIndigo),
                ],
              ),
              const SizedBox(height: 16),

              // Room Utilization List
              Text(
                'Utilisasi per Ruangan (Booking + Kuliah SIAKAD)',
                style: GoogleFonts.plusJakartaSans(
                  fontSize: 13,
                  fontWeight: FontWeight.w800,
                  color: AppColors.textPrimary,
                ),
              ),
              const SizedBox(height: 8),
              ...summary.roomStats.map((m) => Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: GlassCard(
                      padding: const EdgeInsets.all(14),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Expanded(
                                child: Text(
                                  m.roomName,
                                  style: const TextStyle(
                                    fontSize: 12.5,
                                    fontWeight: FontWeight.w800,
                                    color: AppColors.textPrimary,
                                  ),
                                ),
                              ),
                              Text(
                                '${m.utilizationRatePct}%',
                                style: GoogleFonts.jetBrainsMono(
                                  fontSize: 13,
                                  fontWeight: FontWeight.w800,
                                  color: AppColors.brandTealDark,
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 6),
                          ClipRRect(
                            borderRadius: BorderRadius.circular(6),
                            child: LinearProgressIndicator(
                              value: (m.utilizationRatePct / 100.0).clamp(0.05, 1.0),
                              minHeight: 7,
                              backgroundColor: Colors.black12,
                              color: AppColors.brandTeal,
                            ),
                          ),
                          const SizedBox(height: 6),
                          Text(
                            '${m.bookedHours}j booking • ${m.academicBlockedHours}j kuliah • ${m.checkedInCount} check-in • ${m.ghostCount} ghost',
                            style: GoogleFonts.jetBrainsMono(
                                fontSize: 10, color: AppColors.textMuted),
                          ),
                        ],
                      ),
                    ),
                  )),
            ],
          ),
        ),
      ),
    );
  }

  Widget _kpiCard(String label, String value, String sub, Color accent) {
    return GlassCard(
      padding: const EdgeInsets.all(12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Text(label,
              style: const TextStyle(
                  fontSize: 10.5, fontWeight: FontWeight.w700, color: AppColors.textMuted)),
          const SizedBox(height: 4),
          Text(
            value,
            style: GoogleFonts.jetBrainsMono(
              fontSize: 18,
              fontWeight: FontWeight.w900,
              color: accent,
            ),
          ),
          Text(sub, style: const TextStyle(fontSize: 10, color: AppColors.textSecondary)),
        ],
      ),
    );
  }
}
