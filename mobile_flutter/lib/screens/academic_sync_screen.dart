import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import '../models/academic_schedule_model.dart';
import '../services/supabase_service.dart';
import '../theme/app_theme.dart';
import '../utils/date_formatter.dart';
import '../widgets/glass_surface.dart';

class AcademicSyncScreen extends StatefulWidget {
  const AcademicSyncScreen({super.key});

  @override
  State<AcademicSyncScreen> createState() => _AcademicSyncScreenState();
}

class _AcademicSyncScreenState extends State<AcademicSyncScreen> {
  List<AcademicScheduleBlock> _blocks = [];

  @override
  void initState() {
    super.initState();
    _refresh();
  }

  void _refresh() {
    setState(() {
      _blocks = List.from(SupabaseService.cachedAcademicBlocks);
    });
  }

  void _syncSiakad() {
    final added = SupabaseService.syncAcademicSchedulesFromSiakad();
    _refresh();
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          'Sinkronisasi SIAKAD berhasil! $added jadwal kuliah reguler aktif memblokir ruang.',
        ),
        backgroundColor: AppColors.statusAvailable,
      ),
    );
  }

  void _showAddBlockDialog() {
    final rooms = SupabaseService.cachedRooms;
    String selectedRoomId = rooms.isNotEmpty ? rooms.first.id : 'room-smart-class';
    final reasonCtrl = TextEditingController(text: 'Kuliah Reguler / Blokir Sarpras');
    final codeCtrl = TextEditingController(text: 'IF208');

    showDialog(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDialogState) => AlertDialog(
          backgroundColor: Colors.white,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
          title: Text(
            'Tambah Blokir Jadwal Sarpras',
            style: GoogleFonts.plusJakartaSans(fontWeight: FontWeight.w800, fontSize: 15),
          ),
          content: SingleChildScrollView(
            child: SizedBox(
              width: double.maxFinite,
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  DropdownButtonFormField<String>(
                    isExpanded: true,
                    initialValue: rooms.any((r) => r.id == selectedRoomId)
                        ? selectedRoomId
                        : null,
                    decoration: const InputDecoration(labelText: 'Ruangan'),
                    items: rooms
                        .map((r) => DropdownMenuItem(
                              value: r.id,
                              child: Text(
                                r.name,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                              ),
                            ))
                        .toList(),
                    onChanged: (v) =>
                        setDialogState(() => selectedRoomId = v ?? selectedRoomId),
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: codeCtrl,
                    decoration: const InputDecoration(labelText: 'Kode MK / Kegiatan'),
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: reasonCtrl,
                    decoration: const InputDecoration(labelText: 'Keterangan Blokir *'),
                  ),
                ],
              ),
            ),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Batal')),
            ElevatedButton(
              onPressed: () {
                final tmr = DateTime.now().add(const Duration(days: 1));
                SupabaseService.addAcademicBlock(
                  AcademicScheduleBlock(
                    id: 'acad-man-${DateTime.now().millisecondsSinceEpoch}',
                    roomId: selectedRoomId,
                    startTime: DateTime(tmr.year, tmr.month, tmr.day, 8, 0),
                    endTime: DateTime(tmr.year, tmr.month, tmr.day, 10, 0),
                    reason: reasonCtrl.text.trim().isEmpty
                        ? 'Blokir Manual Sarpras'
                        : reasonCtrl.text.trim(),
                    source: 'SARPRAS_MANUAL',
                    courseCode: codeCtrl.text.trim(),
                    lecturer: 'Bagian Sarpras Kampus',
                    semester: 'Ganjil 2026/2027',
                    syncedAt: DateTime.now(),
                  ),
                );
                Navigator.pop(ctx);
                _refresh();
              },
              child: const Text('Kunci Slot'),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final rooms = SupabaseService.cachedRooms;

    return Scaffold(
      backgroundColor: AppColors.canvasMeshStart,
      appBar: AppBar(
        title: Text(
          'Sinkron Jadwal SIAKAD / Sarpras',
          style: GoogleFonts.plusJakartaSans(fontWeight: FontWeight.w800, fontSize: 15),
        ),
        actions: [
          IconButton(
            onPressed: _showAddBlockDialog,
            icon: const Icon(Icons.add_box_outlined),
            tooltip: 'Blokir Manual',
          ),
        ],
      ),
      body: MeshCanvasBackground(
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 32),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              GlassCard(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Anti-Bentrok Kuliah Reguler',
                      style: GoogleFonts.plusJakartaSans(
                        fontSize: 15,
                        fontWeight: FontWeight.w800,
                        color: AppColors.textPrimary,
                      ),
                    ),
                    const SizedBox(height: 4),
                    const Text(
                      'Sinkronkan jadwal perkuliahan resmi SIAKAD & Sarpras agar peminjaman komunitas otomatis ditolak jika beririsan dengan kelas reguler.',
                      style: TextStyle(fontSize: 12, color: AppColors.textSecondary),
                    ),
                    const SizedBox(height: 12),
                    ElevatedButton.icon(
                      onPressed: _syncSiakad,
                      icon: const Icon(Icons.sync_rounded, size: 18),
                      label: const Text('Sinkronkan Feed SIAKAD Sekarang'),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 14),
              Text(
                'Slot Terkunci Aktif (${_blocks.length})',
                style: GoogleFonts.plusJakartaSans(
                  fontSize: 13,
                  fontWeight: FontWeight.w800,
                  color: AppColors.textPrimary,
                ),
              ),
              const SizedBox(height: 8),
              ..._blocks.map((b) {
                final roomName = rooms
                    .firstWhere((r) => r.id == b.roomId, orElse: () => rooms.first)
                    .name;
                return Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: GlassCard(
                    padding: const EdgeInsets.all(14),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Icon(Icons.lock_clock_rounded,
                            color: AppColors.brandTeal, size: 22),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                b.reason,
                                style: const TextStyle(
                                  fontSize: 12.5,
                                  fontWeight: FontWeight.w800,
                                  color: AppColors.textPrimary,
                                ),
                              ),
                              const SizedBox(height: 3),
                              Text(
                                '$roomName • ${b.source}',
                                style: const TextStyle(
                                    fontSize: 11, color: AppColors.textSecondary),
                              ),
                              const SizedBox(height: 3),
                              Text(
                                '${DateFormatterIndo.formatDateTime(b.startTime)} - ${DateFormatterIndo.formatTime(b.endTime)}',
                                style: GoogleFonts.jetBrainsMono(
                                    fontSize: 10.5, color: AppColors.brandTealDark),
                              ),
                            ],
                          ),
                        ),
                        IconButton(
                          onPressed: () {
                            SupabaseService.removeAcademicBlock(b.id);
                            _refresh();
                          },
                          icon: const Icon(Icons.delete_outline_rounded,
                              color: AppColors.statusRejected, size: 20),
                        ),
                      ],
                    ),
                  ),
                );
              }),
            ],
          ),
        ),
      ),
    );
  }
}
