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
  bool _isSyncing = false;
  late final TextEditingController _csvController;

  @override
  void initState() {
    super.initState();
    final tmr = DateTime.now().add(const Duration(days: 1));
    final dStr =
        '${tmr.year}-${tmr.month.toString().padLeft(2, '0')}-${tmr.day.toString().padLeft(2, '0')}';
    _csvController = TextEditingController(
      text:
          'roomId,date,startHour,endHour,courseCode,courseName,lecturer\n'
          'room-smart-class,$dStr,08:00,10:00,IF210,Basis Data Lanjut,Dr. Maya Anggraini\n'
          'room-lab-ai,$dStr,13:30,15:30,IF312,Komputasi Awan,Sarah Wijaya',
    );
    _blocks = List.from(SupabaseService.cachedAcademicBlocks);
    _pullRefresh();
  }

  @override
  void dispose() {
    _csvController.dispose();
    super.dispose();
  }

  void _refresh() {
    if (!mounted) return;
    setState(() {
      _blocks = List.from(SupabaseService.cachedAcademicBlocks);
    });
  }

  Future<void> _pullRefresh() async {
    await SupabaseService.syncExtrasFromSupabase();
    _refresh();
  }

  Future<void> _syncSiakad() async {
    if (_isSyncing) return;
    setState(() => _isSyncing = true);
    try {
      final added = await SupabaseService.syncAcademicSchedulesFromSiakad();
      _refresh();
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            'Sinkronisasi SIAKAD berhasil! $added jadwal kuliah reguler aktif memblokir ruang.',
          ),
          backgroundColor: AppColors.statusAvailable,
        ),
      );
    } finally {
      if (mounted) setState(() => _isSyncing = false);
    }
  }

  Future<void> _importCsv() async {
    if (_isSyncing) return;
    setState(() => _isSyncing = true);
    try {
      final imported =
          await SupabaseService.importAcademicSchedulesCsv(_csvController.text);
      _refresh();
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            'Berhasil mengimpor & mengunci $imported slot jadwal kuliah CSV.',
          ),
          backgroundColor: AppColors.statusAvailable,
        ),
      );
    } catch (e) {
      if (!mounted) return;
      final msg = e is FormatException
          ? e.message
          : 'Gagal mengimpor CSV jadwal akademik.';
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(msg),
          backgroundColor: AppColors.statusRejected,
        ),
      );
    } finally {
      if (mounted) setState(() => _isSyncing = false);
    }
  }

  String _formatTimeOfDay(TimeOfDay t) {
    final hh = t.hour.toString().padLeft(2, '0');
    final mm = t.minute.toString().padLeft(2, '0');
    return '$hh:$mm';
  }

  void _showAddBlockDialog() {
    final rooms = SupabaseService.cachedRooms;
    String selectedRoomId =
        rooms.isNotEmpty ? rooms.first.id : 'room-smart-class';
    final now = DateTime.now();
    late DateTime selectedDate;
    late TimeOfDay startTime;
    late TimeOfDay endTime;
    if (now.hour < 17) {
      final startH = (now.hour + 1) < 8 ? 8 : (now.hour + 1);
      final endH = (startH + 2) > 18 ? 18 : (startH + 2);
      selectedDate = DateTime(now.year, now.month, now.day);
      startTime = TimeOfDay(hour: startH, minute: 0);
      endTime = TimeOfDay(hour: endH, minute: 0);
    } else {
      final tmr = now.add(const Duration(days: 1));
      selectedDate = DateTime(tmr.year, tmr.month, tmr.day);
      startTime = const TimeOfDay(hour: 8, minute: 0);
      endTime = const TimeOfDay(hour: 10, minute: 0);
    }
    final reasonCtrl =
        TextEditingController(text: 'Kuliah Reguler / Blokir Sarpras');
    final codeCtrl = TextEditingController(text: 'IF208');
    String? validationError;

    showDialog(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDialogState) {
          final startDt = DateTime(
            selectedDate.year,
            selectedDate.month,
            selectedDate.day,
            startTime.hour,
            startTime.minute,
          );
          final endDt = DateTime(
            selectedDate.year,
            selectedDate.month,
            selectedDate.day,
            endTime.hour,
            endTime.minute,
          );

          return AlertDialog(
            backgroundColor: Colors.white,
            shape:
                RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
            title: Text(
              'Tambah Blokir Jadwal Sarpras',
              style: GoogleFonts.plusJakartaSans(
                  fontWeight: FontWeight.w800, fontSize: 15),
            ),
            content: SingleChildScrollView(
              child: SizedBox(
                width: double.maxFinite,
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.stretch,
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
                      onChanged: (v) => setDialogState(
                          () => selectedRoomId = v ?? selectedRoomId),
                    ),
                    const SizedBox(height: 10),
                    InkWell(
                      borderRadius: BorderRadius.circular(12),
                      onTap: () async {
                        final picked = await showDatePicker(
                          context: ctx,
                          initialDate: selectedDate,
                          firstDate:
                              DateTime.now().subtract(const Duration(days: 1)),
                          lastDate:
                              DateTime.now().add(const Duration(days: 180)),
                        );
                        if (picked != null) {
                          setDialogState(() {
                            selectedDate = picked;
                            validationError = null;
                          });
                        }
                      },
                      child: InputDecorator(
                        decoration: const InputDecoration(
                          labelText: 'Tanggal',
                          prefixIcon: Icon(Icons.calendar_today_rounded, size: 18),
                        ),
                        child: Text(
                          DateFormatterIndo.formatShort(selectedDate),
                          style: const TextStyle(fontSize: 13),
                        ),
                      ),
                    ),
                    const SizedBox(height: 10),
                    Row(
                      children: [
                        Expanded(
                          child: InkWell(
                            borderRadius: BorderRadius.circular(12),
                            onTap: () async {
                              final picked = await showTimePicker(
                                context: ctx,
                                initialTime: startTime,
                              );
                              if (picked != null) {
                                setDialogState(() {
                                  startTime = picked;
                                  validationError = null;
                                });
                              }
                            },
                            child: InputDecorator(
                              decoration: const InputDecoration(
                                labelText: 'Jam Mulai',
                                prefixIcon: Icon(Icons.access_time, size: 18),
                              ),
                              child: Text(
                                _formatTimeOfDay(startTime),
                                style: const TextStyle(fontSize: 13),
                              ),
                            ),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: InkWell(
                            borderRadius: BorderRadius.circular(12),
                            onTap: () async {
                              final picked = await showTimePicker(
                                context: ctx,
                                initialTime: endTime,
                              );
                              if (picked != null) {
                                setDialogState(() {
                                  endTime = picked;
                                  validationError = null;
                                });
                              }
                            },
                            child: InputDecorator(
                              decoration: const InputDecoration(
                                labelText: 'Jam Selesai',
                                prefixIcon: Icon(Icons.schedule, size: 18),
                              ),
                              child: Text(
                                _formatTimeOfDay(endTime),
                                style: const TextStyle(fontSize: 13),
                              ),
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 10),
                    TextField(
                      controller: codeCtrl,
                      decoration: const InputDecoration(
                          labelText: 'Kode MK / Kegiatan'),
                    ),
                    const SizedBox(height: 10),
                    TextField(
                      controller: reasonCtrl,
                      decoration: const InputDecoration(
                          labelText: 'Keterangan Blokir *'),
                    ),
                    if (validationError != null) ...[
                      const SizedBox(height: 8),
                      Text(
                        validationError!,
                        style: const TextStyle(
                          fontSize: 11.5,
                          fontWeight: FontWeight.w700,
                          color: AppColors.statusRejected,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ),
            actions: [
              TextButton(
                  onPressed: () => Navigator.pop(ctx),
                  child: const Text('Batal')),
              ElevatedButton(
                onPressed: () async {
                  if (!endDt.isAfter(startDt)) {
                    setDialogState(() {
                      validationError =
                          'Jam selesai harus lebih besar dari jam mulai.';
                    });
                    return;
                  }
                  final cleanReason = reasonCtrl.text.trim().isEmpty
                      ? 'Blokir Manual Sarpras'
                      : reasonCtrl.text.trim();
                  final cleanCode = codeCtrl.text.trim();
                  Navigator.pop(ctx);
                  await SupabaseService.addAcademicBlock(
                    AcademicScheduleBlock(
                      id: 'acad-man-${DateTime.now().millisecondsSinceEpoch}',
                      roomId: selectedRoomId,
                      startTime: startDt,
                      endTime: endDt,
                      reason: cleanReason,
                      source: 'SARPRAS_MANUAL',
                      courseCode: cleanCode,
                      lecturer: 'Bagian Sarpras Kampus',
                      semester: 'Ganjil 2026/2027',
                      syncedAt: DateTime.now(),
                    ),
                  );
                  _refresh();
                  if (!mounted) return;
                  ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(
                      content: Text(
                          'Slot blokir manual Sarpras berhasil dikunci & disinkronkan.'),
                      backgroundColor: AppColors.statusAvailable,
                    ),
                  );
                },
                child: const Text('Kunci Slot'),
              ),
            ],
          );
        },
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
          style: GoogleFonts.plusJakartaSans(
              fontWeight: FontWeight.w800, fontSize: 15),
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
        child: RefreshIndicator(
          onRefresh: _pullRefresh,
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 32),
            children: [
              GlassCard(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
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
                      style: TextStyle(
                          fontSize: 12, color: AppColors.textSecondary),
                    ),
                    const SizedBox(height: 12),
                    ElevatedButton.icon(
                      onPressed: _isSyncing ? null : _syncSiakad,
                      icon: const Icon(Icons.sync_rounded, size: 18),
                      label: Text(_isSyncing
                          ? 'Menyinkronkan...'
                          : 'Sinkronkan Feed SIAKAD Sekarang'),
                    ),
                    const SizedBox(height: 8),
                    OutlinedButton.icon(
                      onPressed: _showAddBlockDialog,
                      icon: const Icon(Icons.lock_clock_outlined, size: 18),
                      label: const Text('Tambah Blokir Manual Sarpras'),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 12),
              GlassCard(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      children: [
                        const Icon(Icons.upload_file_rounded,
                            color: AppColors.brandTeal, size: 20),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            'Impor Massal CSV Jadwal SIAKAD',
                            style: GoogleFonts.plusJakartaSans(
                              fontSize: 14,
                              fontWeight: FontWeight.w800,
                              color: AppColors.textPrimary,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 4),
                    Text(
                      'Format: roomId,YYYY-MM-DD,HH:mm,HH:mm,kodeMK,namaMK,dosen',
                      style: GoogleFonts.jetBrainsMono(
                        fontSize: 10.5,
                        color: AppColors.textSecondary,
                      ),
                    ),
                    const SizedBox(height: 10),
                    TextField(
                      controller: _csvController,
                      maxLines: 4,
                      style: GoogleFonts.jetBrainsMono(
                        fontSize: 11,
                        color: AppColors.textPrimary,
                      ),
                      decoration: const InputDecoration(
                        border: OutlineInputBorder(),
                        hintText:
                            'roomId,date,startHour,endHour,courseCode,courseName,lecturer',
                      ),
                    ),
                    const SizedBox(height: 10),
                    ElevatedButton.icon(
                      onPressed: _isSyncing ? null : _importCsv,
                      icon: const Icon(Icons.publish_rounded, size: 18),
                      label: const Text('Impor & Kunci Jadwal CSV'),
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
                final matchingRooms = rooms.where((r) => r.id == b.roomId);
                final roomName =
                    matchingRooms.isNotEmpty ? matchingRooms.first.name : b.roomId;
                final isSiakad = b.source == 'ACADEMIC_SYNC';
                return Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: GlassCard(
                    padding: const EdgeInsets.all(14),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Icon(
                          isSiakad
                              ? Icons.menu_book_rounded
                              : Icons.lock_clock_rounded,
                          color: AppColors.brandTeal,
                          size: 22,
                        ),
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
                                '$roomName • ${isSiakad ? 'SIAKAD Sync' : 'Manual Sarpras'}',
                                style: const TextStyle(
                                    fontSize: 11,
                                    color: AppColors.textSecondary),
                              ),
                              const SizedBox(height: 3),
                              Text(
                                '${DateFormatterIndo.formatDateTime(b.startTime)} - ${DateFormatterIndo.formatTime(b.endTime)} WIB',
                                style: GoogleFonts.jetBrainsMono(
                                    fontSize: 10.5,
                                    color: AppColors.brandTealDark),
                              ),
                            ],
                          ),
                        ),
                        IconButton(
                          onPressed: () async {
                            await SupabaseService.removeAcademicBlock(b.id);
                            _refresh();
                            if (!mounted) return;
                            ScaffoldMessenger.of(context).showSnackBar(
                              const SnackBar(
                                content: Text('Blok jadwal dihapus.'),
                              ),
                            );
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
