import 'dart:io';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:file_picker/file_picker.dart';
import 'package:qr_flutter/qr_flutter.dart';
import '../theme/app_theme.dart';
import '../utils/date_formatter.dart';
import '../utils/qr_geofence_helper.dart';
import '../models/room_model.dart';
import '../services/supabase_service.dart';
import '../services/ai_booking_service.dart';
import '../services/ml_service.dart';
import '../controllers/booking_ml_controller.dart';
import '../widgets/ml_smart_approval_badge.dart';
import '../widgets/ml_energy_occupancy_card.dart';
import '../widgets/ml_no_show_banner.dart';

class BookingFormScreen extends StatefulWidget {
  final RoomModel? preselectedRoom;
  final DateTime? initialDate;
  final String? initialStartHour;
  final String? initialEndHour;
  final String? initialPurpose;
  final String? initialOrganization;
  final String? guildId;
  final String? linkAgendaId;

  const BookingFormScreen({
    super.key,
    this.preselectedRoom,
    this.initialDate,
    this.initialStartHour,
    this.initialEndHour,
    this.initialPurpose,
    this.initialOrganization,
    this.guildId,
    this.linkAgendaId,
  });

  @override
  State<BookingFormScreen> createState() => _BookingFormScreenState();
}

class _BookingFormScreenState extends State<BookingFormScreen> {
  final _formKey = GlobalKey<FormState>();

  // 1. Identitas Pemesan
  late TextEditingController _nameController;
  late TextEditingController _organizationController;

  // 2. Ruangan & Waktu
  List<RoomModel> _rooms = [];
  String? _selectedRoomId;
  late DateTime _selectedDate;
  TimeOfDay _startTime = const TimeOfDay(hour: 9, minute: 0);
  TimeOfDay _endTime = const TimeOfDay(hour: 12, minute: 0);

  // 3. Rincian Kegiatan
  final _purposeController = TextEditingController();
  int? _selectedParticipantCount;
  final _additionalFacilitiesController = TextEditingController();
  final _notesController = TextEditingController();

  // 4. Machine Learning Real-Time Controller
  late final BookingMlController _mlController;

  // 4b. AI Smart Booking Assistant (Google Gemini API)
  final _aiPromptController = TextEditingController();
  bool _isAiParsing = false;
  AiSmartBookingSuggestion? _aiSuggestion;
  String? _aiError;

  // Helper untuk mendapatkan opsi jumlah peserta berdasarkan kapasitas ruangan
  List<int> _getParticipantOptions(int maxCapacity) {
    if (maxCapacity <= 0) return [10];

    final List<int> candidates;
    if (maxCapacity <= 20) {
      candidates = [5, 10, 15];
    } else if (maxCapacity <= 40) {
      candidates = [5, 10, 15, 20, 25, 30, 35];
    } else if (maxCapacity <= 70) {
      candidates = [10, 15, 20, 25, 30, 40, 50, 60];
    } else if (maxCapacity <= 120) {
      candidates = [15, 25, 30, 40, 50, 60, 75, 80, 100];
    } else {
      candidates = [25, 50, 75, 100, 125, 150, 175, 200, 225];
    }

    final options = candidates.where((c) => c < maxCapacity).toList();
    if (!options.contains(maxCapacity)) {
      options.add(maxCapacity);
    }
    return options;
  }

  // 5. Lampiran Dokumen (file_picker)
  PlatformFile? _pickedFile;

  bool _isLoadingRooms = true;
  bool _isSubmitting = false;
  String _submitStatusText = 'Mengirim pengajuan...';

  @override
  void initState() {
    super.initState();
    final user = SupabaseService.currentUser;
    _nameController = TextEditingController(text: user.name);
    _organizationController = TextEditingController(
      text: widget.initialOrganization ??
          user.department ??
          'Badan Eksekutif Mahasiswa (BEM)',
    );
    if (widget.initialPurpose != null && widget.initialPurpose!.isNotEmpty) {
      _purposeController.text = widget.initialPurpose!;
    }

    final now = DateTime.now();
    if (now.hour < 17) {
      final startH = (now.hour + 1) < 8 ? 8 : (now.hour + 1);
      final endH = (startH + 2) > 18 ? 18 : (startH + 2);
      _selectedDate = widget.initialDate ?? DateTime(now.year, now.month, now.day);
      _startTime = TimeOfDay(hour: startH, minute: 0);
      _endTime = TimeOfDay(hour: endH, minute: 0);
    } else {
      final tmr = now.add(const Duration(days: 1));
      _selectedDate = widget.initialDate ?? DateTime(tmr.year, tmr.month, tmr.day);
      _startTime = const TimeOfDay(hour: 8, minute: 0);
      _endTime = const TimeOfDay(hour: 10, minute: 0);
    }

    if (widget.initialStartHour != null) {
      final parts = widget.initialStartHour!.split(':');
      if (parts.length >= 2) {
        _startTime = TimeOfDay(
          hour: int.tryParse(parts[0]) ?? 9,
          minute: int.tryParse(parts[1]) ?? 0,
        );
      }
    }

    if (widget.initialEndHour != null) {
      final parts = widget.initialEndHour!.split(':');
      if (parts.length >= 2) {
        _endTime = TimeOfDay(
          hour: int.tryParse(parts[0]) ?? 12,
          minute: int.tryParse(parts[1]) ?? 0,
        );
      }
    }

    _mlController = BookingMlController();
    _purposeController.addListener(_triggerMlEvaluation);
    _notesController.addListener(_triggerMlEvaluation);

    _fetchRooms();
  }

  @override
  void dispose() {
    _purposeController.removeListener(_triggerMlEvaluation);
    _notesController.removeListener(_triggerMlEvaluation);
    _mlController.dispose();

    _nameController.dispose();
    _organizationController.dispose();
    _purposeController.dispose();
    _additionalFacilitiesController.dispose();
    _notesController.dispose();
    _aiPromptController.dispose();
    super.dispose();
  }

  Future<void> _handleAiSmartBooking([String? presetPrompt]) async {
    final query = (presetPrompt ?? _aiPromptController.text).trim();
    if (query.length < 5) {
      setState(() {
        _aiError = 'Ketik minimal 5 karakter kebutuhan ruangan Anda.';
      });
      return;
    }
    if (presetPrompt != null) {
      _aiPromptController.text = presetPrompt;
    }

    setState(() {
      _isAiParsing = true;
      _aiError = null;
    });

    try {
      final result = await AiBookingService.parseNaturalBooking(
        prompt: query,
        rooms: _rooms,
      );
      if (!mounted) return;

      setState(() {
        if (result.roomId != null &&
            _rooms.any((r) => r.id == result.roomId)) {
          _selectedRoomId = result.roomId;
        }
        final parsedDate = DateTime.tryParse(result.date);
        if (parsedDate != null) {
          _selectedDate = parsedDate;
        }
        final sParts = result.startTime.split(':');
        if (sParts.length >= 2) {
          _startTime = TimeOfDay(
            hour: int.tryParse(sParts[0]) ?? _startTime.hour,
            minute: int.tryParse(sParts[1]) ?? _startTime.minute,
          );
        }
        final eParts = result.endTime.split(':');
        if (eParts.length >= 2) {
          _endTime = TimeOfDay(
            hour: int.tryParse(eParts[0]) ?? _endTime.hour,
            minute: int.tryParse(eParts[1]) ?? _endTime.minute,
          );
        }
        final room = _rooms.where((r) => r.id == _selectedRoomId).firstOrNull;
        if (room != null) {
          final opts = _getParticipantOptions(room.capacity);
          _selectedParticipantCount = opts.firstWhere(
            (o) => o >= result.participantCount,
            orElse: () => opts.last,
          );
        }
        if (result.purpose.isNotEmpty) {
          _purposeController.text = result.purpose;
        }
        if (result.additionalFacilities.isNotEmpty) {
          _additionalFacilitiesController.text = result.additionalFacilities;
        }
        _aiSuggestion = result;
      });

      _triggerMlEvaluation();

      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            'Gemini AI mengisi otomatis (${result.roomName ?? 'Ruangan terbaik'})!',
          ),
          backgroundColor: AppColors.statusAvailable,
        ),
      );
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _aiError = e.toString().replaceFirst('Exception: ', '');
      });
    } finally {
      if (mounted) {
        setState(() => _isAiParsing = false);
      }
    }
  }

  void _triggerMlEvaluation() {
    final currentRoom = _rooms.where((r) => r.id == _selectedRoomId).firstOrNull ??
        widget.preselectedRoom;
    if (currentRoom == null) return;

    final startMinutes = _startTime.hour * 60 + _startTime.minute;
    final endMinutes = _endTime.hour * 60 + _endTime.minute;
    final diffHours = (endMinutes - startMinutes) / 60.0;
    final validDuration = diffHours > 0 ? diffHours : 1.0;

    final participantCount = _selectedParticipantCount ??
        (currentRoom.capacity > 30 ? 30 : currentRoom.capacity);

    final roomType = MlInferenceService.inferRoomTypeFromName(currentRoom.name);

    _mlController.onFormParametersChanged(
      roomId: currentRoom.id,
      capacity: currentRoom.capacity,
      participantCount: participantCount,
      durationHours: validDuration,
      userRole: SupabaseService.currentUser.role,
      pastNoShowCount: 0,
      purpose: _purposeController.text,
      roomType: roomType,
      roomName: currentRoom.name,
      notes: _notesController.text,
    );
  }

  Future<void> _fetchRooms() async {
    final list = await SupabaseService.getRooms();
    if (mounted) {
      setState(() {
        _rooms = list;
        if (widget.preselectedRoom != null) {
          _selectedRoomId = widget.preselectedRoom!.id;
        } else if (list.isNotEmpty) {
          _selectedRoomId = list.first.id;
        }

        final currentRoom = _rooms.where((r) => r.id == _selectedRoomId).firstOrNull ??
            widget.preselectedRoom;
        if (currentRoom != null) {
          final options = _getParticipantOptions(currentRoom.capacity);
          _selectedParticipantCount = options.contains(30)
              ? 30
              : (options.length > 1 ? options[options.length ~/ 2] : options.first);
        }
        _isLoadingRooms = false;
      });
      _triggerMlEvaluation();
    }
  }

  Future<void> _pickAttachment() async {
    try {
      final result = await FilePicker.platform.pickFiles(
        type: FileType.custom,
        allowedExtensions: ['pdf', 'doc', 'docx', 'jpg', 'jpeg', 'png', 'webp'],
        withData: true,
      );

      if (result != null && result.files.isNotEmpty) {
        final file = result.files.first;
        if (file.bytes != null) {
          SupabaseService.cacheAttachmentBytes(file.name, file.bytes!);
        }
        setState(() {
          _pickedFile = file;
        });
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(
              content: Text('Lampiran terpilih: ${file.name}'),
              backgroundColor: AppColors.statusAvailable,
            ),
          );
        }
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('Gagal memilih file: $e'),
            backgroundColor: AppColors.statusRejected,
          ),
        );
      }
    }
  }

  Future<void> _pickDate() async {
    final picked = await showDatePicker(
      context: context,
      initialDate: _selectedDate,
      firstDate: DateTime.now(),
      lastDate: DateTime.now().add(const Duration(days: 90)),
      builder: (context, child) {
        return Theme(
          data: AppTheme.darkTheme.copyWith(
            colorScheme: const ColorScheme.dark(
              primary: AppColors.primary,
              onPrimary: Colors.white,
              surface: AppColors.surface,
              onSurface: AppColors.textPrimary,
            ),
          ),
          child: child!,
        );
      },
    );

    if (picked != null) {
      setState(() => _selectedDate = picked);
      _triggerMlEvaluation();
    }
  }

  Future<void> _pickTime({required bool isStart}) async {
    final picked = await showTimePicker(
      context: context,
      initialTime: isStart ? _startTime : _endTime,
      builder: (context, child) {
        return Theme(
          data: AppTheme.darkTheme.copyWith(
            colorScheme: const ColorScheme.dark(
              primary: AppColors.primary,
              onPrimary: Colors.white,
              surface: AppColors.surface,
              onSurface: AppColors.textPrimary,
            ),
          ),
          child: child!,
        );
      },
    );

    if (picked != null) {
      setState(() {
        if (isStart) {
          _startTime = picked;
        } else {
          _endTime = picked;
        }
      });
      _triggerMlEvaluation();
    }
  }

  Future<void> _submitForm() async {
    if (!_formKey.currentState!.validate()) return;
    if (_selectedRoomId == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Silakan pilih ruangan terlebih dahulu'),
          backgroundColor: AppColors.statusPending,
        ),
      );
      return;
    }

    final startDateTime = DateTime(
      _selectedDate.year,
      _selectedDate.month,
      _selectedDate.day,
      _startTime.hour,
      _startTime.minute,
    );

    final endDateTime = DateTime(
      _selectedDate.year,
      _selectedDate.month,
      _selectedDate.day,
      _endTime.hour,
      _endTime.minute,
    );

    if (!endDateTime.isAfter(startDateTime)) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Jam selesai harus lebih akhir dari jam mulai'),
          backgroundColor: AppColors.statusPending,
        ),
      );
      return;
    }

    final checkRoom = _rooms.where((r) => r.id == _selectedRoomId).firstOrNull ??
        widget.preselectedRoom;
    if (checkRoom != null) {
      final checkCap = checkRoom.capacity;
      final checkCount = _selectedParticipantCount ??
          (checkCap < 30 ? checkCap : 30);
      final durHours =
          endDateTime.difference(startDateTime).inMinutes / 60.0;
      final compat = MlInferenceService.evaluateRoomCompatibility(
        purpose: _purposeController.text.trim(),
        roomType: MlInferenceService.inferRoomTypeFromName(checkRoom.name),
        roomName: checkRoom.name,
      );
      final mlGuard = MlInferenceService.calculateLocalFallback({
        'room_id': checkRoom.id,
        'room_name': checkRoom.name,
        'room_type': MlInferenceService.inferRoomTypeFromName(checkRoom.name),
        'capacity': checkCap,
        'participant_count': checkCount,
        'duration_hours': durHours > 0 ? durHours : 1.0,
        'user_role': SupabaseService.currentUser.role,
        'past_no_show_count': 0,
        'purpose': _purposeController.text.trim(),
      });

      if (compat.isMismatch ||
          mlGuard.naiveBayes.isSpam ||
          mlGuard.svm.recommendation == 'AUTO_REJECT') {
        final msg = compat.isMismatch
            ? compat.reason
            : (mlGuard.svm.decisionReasons.isNotEmpty
                ? mlGuard.svm.decisionReasons.first
                : 'Tujuan pengajuan tidak valid atau tidak sesuai ruangan.');
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('Ditolak Validasi ML: $msg'),
            backgroundColor: AppColors.statusRejected,
          ),
        );
        return;
      }
    }

    setState(() {
      _isSubmitting = true;
      _submitStatusText = _pickedFile != null
          ? 'Mengunggah lampiran...'
          : 'Menyimpan reservasi...';
    });

    try {
      // 1. Upload dokumen jika ada (dengan batas waktu agar tidak pernah hang)
      String? attachmentUrl;
      if (_pickedFile != null) {
        List<int>? fileBytes = _pickedFile!.bytes;
        if (fileBytes == null && !kIsWeb && _pickedFile!.path != null) {
          try {
            fileBytes = await File(_pickedFile!.path!)
                .readAsBytes()
                .timeout(const Duration(seconds: 5));
          } catch (_) {}
        }
        if (fileBytes != null && fileBytes.isNotEmpty) {
          SupabaseService.cacheAttachmentBytes(_pickedFile!.name, fileBytes);
          attachmentUrl = await SupabaseService.uploadBookingDocument(
            fileName: _pickedFile!.name,
            fileBytes: fileBytes,
          ).timeout(const Duration(seconds: 12), onTimeout: () => null);
          if (attachmentUrl != null) {
            SupabaseService.cacheAttachmentBytes(attachmentUrl, fileBytes);
          }
          if ((attachmentUrl == null || !attachmentUrl.startsWith('http')) &&
              mounted) {
            ScaffoldMessenger.of(context).showSnackBar(
              const SnackBar(
                content: Text(
                  'Lampiran tidak sempat terunggah ke cloud (jaringan lambat). Pengajuan tetap dilanjutkan.',
                ),
                backgroundColor: AppColors.statusPending,
              ),
            );
          }
        }
      }

      if (mounted) {
        setState(() => _submitStatusText = 'Menyimpan reservasi...');
      }

      // 2. Buat reservasi (dengan timeout maksimal 12 detik agar selalu responsif)
      final currentRoom = _rooms.where((r) => r.id == _selectedRoomId).firstOrNull ??
          widget.preselectedRoom;
      final roomCap = currentRoom?.capacity ?? 50;
      final count = _selectedParticipantCount ??
          (roomCap < 30 ? roomCap : 30);
      final newRes = await SupabaseService.createReservation(
        roomId: _selectedRoomId!,
        startTime: startDateTime,
        endTime: endDateTime,
        purpose: _purposeController.text.trim(),
        organization: _organizationController.text.trim(),
        participantCount: count,
        additionalFacilities:
            _additionalFacilitiesController.text.trim().isNotEmpty
                ? _additionalFacilitiesController.text.trim()
                : null,
        notes: _notesController.text.trim().isNotEmpty
            ? _notesController.text.trim()
            : null,
        attachmentFileName: attachmentUrl ?? _pickedFile?.name,
        guildId: widget.guildId,
        linkAgendaId: widget.linkAgendaId,
        mlPrediction: _mlController.prediction,
      ).timeout(const Duration(seconds: 12));

      if (!mounted) return;
      setState(() => _isSubmitting = false);

      final proofQr = QrGeofenceHelper.generateProofQr(newRes);

      // Show Success Dialog with QR Bukti Reservasi
      // Gunakan Dialog (bukan AlertDialog) agar terhindar dari konflik IntrinsicWidth vs LayoutBuilder internal QrImageView
      await showDialog<void>(
        context: context,
        barrierDismissible: false,
        builder: (ctx) => Dialog(
          backgroundColor: AppColors.surface,
          insetPadding: const EdgeInsets.symmetric(horizontal: 24, vertical: 24),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(22),
            side: const BorderSide(color: AppColors.borderSubtle),
          ),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 360),
            child: SingleChildScrollView(
              padding: const EdgeInsets.fromLTRB(22, 24, 22, 20),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.center,
                children: [
                  Container(
                    width: 60,
                    height: 60,
                    decoration: BoxDecoration(
                      color: AppColors.statusAvailable.withValues(alpha: 0.14),
                      shape: BoxShape.circle,
                    ),
                    child: const Icon(
                      Icons.check_circle_rounded,
                      color: AppColors.statusAvailable,
                      size: 40,
                    ),
                  ),
                  const SizedBox(height: 14),
                  const Text(
                    'Pengajuan Berhasil!',
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      fontSize: 19,
                      fontWeight: FontWeight.bold,
                      color: AppColors.textPrimary,
                    ),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    'Kode Reservasi: ${newRes.id}',
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      fontWeight: FontWeight.bold,
                      color: AppColors.primaryLight,
                      fontSize: 14,
                    ),
                  ),
                  const SizedBox(height: 12),
                  Container(
                    width: double.infinity,
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: AppColors.surfaceVariant,
                      borderRadius: BorderRadius.circular(14),
                      border: Border.all(color: AppColors.borderSubtle),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          newRes.roomDisplayName,
                          style: const TextStyle(
                            fontSize: 13.5,
                            fontWeight: FontWeight.bold,
                            color: AppColors.textPrimary,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          '${DateFormatterIndo.formatShort(newRes.startTime)} • ${DateFormatterIndo.formatTime(newRes.startTime)} - ${DateFormatterIndo.formatTime(newRes.endTime)} WIB',
                          style: const TextStyle(
                            fontSize: 12,
                            color: AppColors.textSecondary,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          newRes.purpose,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontSize: 12,
                            color: AppColors.textSecondary,
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 14),
                  Container(
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(16),
                      border: Border.all(color: AppColors.border),
                    ),
                    child: SizedBox(
                      width: 172,
                      height: 172,
                      child: QrImageView(
                        data: proofQr.qrPayload,
                        version: QrVersions.auto,
                        size: 172.0,
                        backgroundColor: Colors.white,
                      ),
                    ),
                  ),
                  const SizedBox(height: 12),
                  const Text(
                    'Tunjukkan QR Bukti Reservasi ini kepada Admin Sarpras agar reservasi langsung diverifikasi & disetujui.',
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      fontSize: 12.5,
                      height: 1.4,
                      color: AppColors.textSecondary,
                    ),
                  ),
                  const SizedBox(height: 18),
                  SizedBox(
                    width: double.infinity,
                    height: 46,
                    child: ElevatedButton(
                      onPressed: () {
                        Navigator.of(ctx).pop();
                        Navigator.of(context).pop(true);
                      },
                      style: ElevatedButton.styleFrom(
                        backgroundColor: AppColors.primary,
                        foregroundColor: Colors.white,
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(12),
                        ),
                      ),
                      child: const Text(
                        'Buka Reservasi Saya',
                        style: TextStyle(
                          fontWeight: FontWeight.bold,
                          fontSize: 14,
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      );
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('Gagal membuat reservasi: ${e.toString()}'),
            backgroundColor: AppColors.statusRejected,
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _isSubmitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        title: const Text('Formulir Reservasi Ruangan'),
      ),
      body: _isLoadingRooms
          ? const Center(child: CircularProgressIndicator())
          : Form(
              key: _formKey,
              child: ListView(
                padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 20),
                children: [
                  // AI SMART BOOKING ASSISTANT (Google Gemini API)
                  Container(
                    padding: const EdgeInsets.all(16),
                    decoration: BoxDecoration(
                      color: AppColors.surface,
                      borderRadius: BorderRadius.circular(18),
                      border: Border.all(
                        color: AppColors.brandTeal.withValues(alpha: 0.45),
                      ),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Container(
                              width: 34,
                              height: 34,
                              decoration: BoxDecoration(
                                gradient: AppColors.brandGradient,
                                borderRadius: BorderRadius.circular(10),
                              ),
                              child: const Icon(
                                Icons.auto_awesome_rounded,
                                color: Colors.white,
                                size: 18,
                              ),
                            ),
                            const SizedBox(width: 10),
                            const Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    'AI Smart Booking (Gemini AI)',
                                    style: TextStyle(
                                      fontSize: 14,
                                      fontWeight: FontWeight.w800,
                                      color: AppColors.textPrimary,
                                    ),
                                  ),
                                  Text(
                                    'Ketik kebutuhan ruang dengan bahasa alami untuk isi otomatis',
                                    style: TextStyle(
                                      fontSize: 11,
                                      color: AppColors.textSecondary,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 12),
                        TextField(
                          controller: _aiPromptController,
                          style: const TextStyle(
                            fontSize: 12.5,
                            color: AppColors.textPrimary,
                          ),
                          decoration: const InputDecoration(
                            hintText:
                                'Misal: Rapat BEM 25 org besok 14:00-16:00 butuh proyektor',
                            prefixIcon: Icon(Icons.chat_bubble_outline, size: 18),
                          ),
                        ),
                        const SizedBox(height: 10),
                        SizedBox(
                          width: double.infinity,
                          child: ElevatedButton.icon(
                            onPressed:
                                _isAiParsing ? null : () => _handleAiSmartBooking(),
                            icon: _isAiParsing
                                ? const SizedBox(
                                    width: 15,
                                    height: 15,
                                    child: CircularProgressIndicator(
                                      strokeWidth: 2,
                                      color: Colors.white,
                                    ),
                                  )
                                : const Icon(Icons.auto_awesome, size: 16),
                            label: Text(
                              _isAiParsing
                                  ? 'Menganalisis dengan Gemini AI...'
                                  : 'Isi Formulir Otomatis (Gemini AI)',
                            ),
                            style: ElevatedButton.styleFrom(
                              backgroundColor: AppColors.brandTeal,
                              foregroundColor: Colors.white,
                            ),
                          ),
                        ),
                        if (_aiError != null) ...[
                          const SizedBox(height: 8),
                          Text(
                            _aiError!,
                            style: const TextStyle(
                              fontSize: 11.5,
                              color: AppColors.statusRejected,
                            ),
                          ),
                        ],
                        if (_aiSuggestion != null && _aiError == null) ...[
                          const SizedBox(height: 8),
                          Container(
                            padding: const EdgeInsets.all(10),
                            decoration: BoxDecoration(
                              color: AppColors.statusAvailable.withValues(alpha: 0.12),
                              borderRadius: BorderRadius.circular(10),
                            ),
                            child: Text(
                              'Gemini (${_aiSuggestion!.model}): ${_aiSuggestion!.reasoning}',
                              style: const TextStyle(
                                fontSize: 11.5,
                                color: AppColors.textPrimary,
                              ),
                            ),
                          ),
                        ],
                      ],
                    ),
                  ),
                  const SizedBox(height: 18),

                  // SECTION 1: Identitas Pemesan
                  _buildSectionCard(
                    stepNumber: '1',
                    title: 'Identitas Pemesan',
                    subtitle: 'Data diri penanggung jawab kegiatan',
                    children: [
                      TextFormField(
                        controller: _nameController,
                        style: const TextStyle(color: AppColors.textPrimary),
                        decoration: const InputDecoration(
                          labelText: 'Nama Lengkap Pemesan *',
                          prefixIcon: Icon(Icons.person_outline),
                        ),
                        validator: (v) =>
                            v == null || v.isEmpty ? 'Nama wajib diisi' : null,
                      ),
                      const SizedBox(height: 12),
                      TextFormField(
                        controller: _organizationController,
                        style: const TextStyle(color: AppColors.textPrimary),
                        decoration: const InputDecoration(
                          labelText: 'Unit / Lembaga / Ormawa *',
                          prefixIcon: Icon(Icons.corporate_fare_outlined),
                        ),
                        validator: (v) => v == null || v.isEmpty
                            ? 'Organisasi wajib diisi'
                            : null,
                      ),
                    ],
                  ),

                  const SizedBox(height: 18),

                  // SECTION 2: Ruangan & Waktu Penggunaan
                  _buildSectionCard(
                    stepNumber: '2',
                    title: 'Ruangan & Waktu Penggunaan',
                    subtitle: 'Pilih fasilitas dan jadwal pemakaian',
                    children: [
                      DropdownButtonFormField<String>(
                        isExpanded: true,
                        initialValue: _selectedRoomId,
                        dropdownColor: AppColors.surfaceVariant,
                        decoration: const InputDecoration(
                          labelText: 'Pilih Ruangan Fasilitas *',
                          prefixIcon: Icon(Icons.meeting_room_outlined),
                        ),
                        items: _rooms.map((r) {
                          return DropdownMenuItem<String>(
                            value: r.id,
                            child: Text(
                              '${r.name} (Kap: ${r.capacity})',
                              style: const TextStyle(
                                fontSize: 13,
                                color: AppColors.textPrimary,
                              ),
                              overflow: TextOverflow.ellipsis,
                            ),
                          );
                        }).toList(),
                        onChanged: (val) {
                          if (val != null) {
                            setState(() {
                              _selectedRoomId = val;
                              final room = _rooms.where((r) => r.id == val).firstOrNull;
                              if (room != null) {
                                final options = _getParticipantOptions(room.capacity);
                                if (_selectedParticipantCount == null ||
                                    _selectedParticipantCount! > room.capacity) {
                                  _selectedParticipantCount = options.last;
                                } else if (!options.contains(_selectedParticipantCount)) {
                                  _selectedParticipantCount = options.lastWhere(
                                    (o) => o <= _selectedParticipantCount!,
                                    orElse: () => options.first,
                                  );
                                }
                              }
                            });
                            _triggerMlEvaluation();
                          }
                        },
                      ),
                      const SizedBox(height: 14),

                      // Tanggal Pemakaian
                      InkWell(
                        onTap: _pickDate,
                        borderRadius: BorderRadius.circular(12),
                        child: Container(
                          padding: const EdgeInsets.symmetric(
                              horizontal: 16, vertical: 14),
                          decoration: BoxDecoration(
                            color: AppColors.surfaceVariant,
                            borderRadius: BorderRadius.circular(12),
                            border: Border.all(color: AppColors.border),
                          ),
                          child: Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Expanded(
                                child: Row(
                                  children: [
                                    const Icon(Icons.calendar_today_outlined,
                                        size: 18, color: AppColors.textMuted),
                                    const SizedBox(width: 12),
                                    Expanded(
                                      child: Text(
                                        DateFormatterIndo.formatFull(_selectedDate),
                                        style: const TextStyle(
                                          color: AppColors.textPrimary,
                                          fontSize: 14,
                                          fontWeight: FontWeight.w600,
                                        ),
                                        overflow: TextOverflow.ellipsis,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              const Icon(Icons.arrow_drop_down,
                                  color: AppColors.textSecondary),
                            ],
                          ),
                        ),
                      ),
                      const SizedBox(height: 14),

                      // Jam Mulai & Selesai
                      Row(
                        children: [
                          Expanded(
                            child: InkWell(
                              onTap: () => _pickTime(isStart: true),
                              borderRadius: BorderRadius.circular(12),
                              child: Container(
                                padding: const EdgeInsets.symmetric(
                                    horizontal: 14, vertical: 12),
                                decoration: BoxDecoration(
                                  color: AppColors.surfaceVariant,
                                  borderRadius: BorderRadius.circular(12),
                                  border: Border.all(color: AppColors.border),
                                ),
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    const Text(
                                      'Jam Mulai',
                                      style: TextStyle(
                                        fontSize: 11,
                                        color: AppColors.textMuted,
                                      ),
                                    ),
                                    const SizedBox(height: 4),
                                    Text(
                                      '${_startTime.hour.toString().padLeft(2, '0')}:${_startTime.minute.toString().padLeft(2, '0')} WIB',
                                      style: const TextStyle(
                                        fontSize: 14,
                                        fontWeight: FontWeight.bold,
                                        color: AppColors.textPrimary,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: InkWell(
                              onTap: () => _pickTime(isStart: false),
                              borderRadius: BorderRadius.circular(12),
                              child: Container(
                                padding: const EdgeInsets.symmetric(
                                    horizontal: 14, vertical: 12),
                                decoration: BoxDecoration(
                                  color: AppColors.surfaceVariant,
                                  borderRadius: BorderRadius.circular(12),
                                  border: Border.all(color: AppColors.border),
                                ),
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    const Text(
                                      'Jam Selesai',
                                      style: TextStyle(
                                        fontSize: 11,
                                        color: AppColors.textMuted,
                                      ),
                                    ),
                                    const SizedBox(height: 4),
                                    Text(
                                      '${_endTime.hour.toString().padLeft(2, '0')}:${_endTime.minute.toString().padLeft(2, '0')} WIB',
                                      style: const TextStyle(
                                        fontSize: 14,
                                        fontWeight: FontWeight.bold,
                                        color: AppColors.textPrimary,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),

                  const SizedBox(height: 18),

                  // SECTION 3: Rincian Kegiatan & Kapasitas
                  _buildSectionCard(
                    stepNumber: '3',
                    title: 'Rincian Kegiatan & Fasilitas',
                    subtitle: 'Detail agenda dan kebutuhan pendukung',
                    children: [
                      TextFormField(
                        controller: _purposeController,
                        maxLines: 2,
                        style: const TextStyle(color: AppColors.textPrimary),
                        decoration: const InputDecoration(
                          labelText: 'Tujuan & Nama Kegiatan *',
                          hintText: 'Misal: Seminar Nasional AI & Data Science 2026',
                          prefixIcon: Icon(Icons.event_note_outlined),
                        ),
                        validator: (v) => v == null || v.isEmpty
                            ? 'Tujuan kegiatan wajib diisi'
                            : null,
                      ),
                      const SizedBox(height: 12),
                      // Kapasitas Berdasarkan Ruangan
                      Builder(
                        builder: (context) {
                          final currentRoom = _rooms.where((r) => r.id == _selectedRoomId).firstOrNull ??
                              widget.preselectedRoom;
                          final roomCapacity = currentRoom?.capacity ?? 50;
                          final participantOptions = _getParticipantOptions(roomCapacity);
                          final currentValue = participantOptions.contains(_selectedParticipantCount)
                              ? _selectedParticipantCount
                              : participantOptions.last;

                          return DropdownButtonFormField<int>(
                            key: ValueKey('participant_${_selectedRoomId}_$currentValue'),
                            isExpanded: true,
                            initialValue: currentValue,
                            dropdownColor: AppColors.surfaceVariant,
                            decoration: InputDecoration(
                              labelText: 'Estimasi Jumlah Peserta *',
                              helperText:
                                  'Maksimal kapasitas ruangan ini: $roomCapacity orang',
                              helperStyle: const TextStyle(
                                color: AppColors.primaryLight,
                                fontSize: 11,
                                fontWeight: FontWeight.w500,
                              ),
                              prefixIcon: const Icon(Icons.groups_outlined),
                            ),
                            items: participantOptions.map((count) {
                              final isMax = count == roomCapacity;
                              return DropdownMenuItem<int>(
                                value: count,
                                child: Text(
                                  isMax
                                      ? '$count Orang (Maksimal Kapasitas Ruangan)'
                                      : '$count Orang',
                                  style: TextStyle(
                                    fontSize: 13,
                                    fontWeight:
                                        isMax ? FontWeight.bold : FontWeight.normal,
                                    color: isMax
                                        ? AppColors.primaryLight
                                        : AppColors.textPrimary,
                                  ),
                                  overflow: TextOverflow.ellipsis,
                                ),
                              );
                            }).toList(),
                            onChanged: (val) {
                              if (val != null) {
                                setState(() => _selectedParticipantCount = val);
                                _triggerMlEvaluation();
                              }
                            },
                            validator: (v) =>
                                v == null ? 'Silakan pilih jumlah peserta' : null,
                          );
                        },
                      ),
                      const SizedBox(height: 12),
                      TextFormField(
                        controller: _additionalFacilitiesController,
                        style: const TextStyle(color: AppColors.textPrimary),
                        decoration: const InputDecoration(
                          labelText: 'Kebutuhan Tambahan (Opsional)',
                          hintText: 'Misal: 2 Mic Wireless, Meja Registrasi, dsb',
                          prefixIcon: Icon(Icons.playlist_add_check_rounded),
                        ),
                      ),
                      const SizedBox(height: 12),
                      TextFormField(
                        controller: _notesController,
                        style: const TextStyle(color: AppColors.textPrimary),
                        decoration: const InputDecoration(
                          labelText: 'Catatan Khusus Pengelola (Opsional)',
                          hintText: 'Instruksi gladi bersih / teknis lainnya',
                          prefixIcon: Icon(Icons.notes_rounded),
                        ),
                      ),
                    ],
                  ),

                  const SizedBox(height: 18),

                  // MACHINE LEARNING INSIGHTS & REAL-TIME EVALUATION
                  ListenableBuilder(
                    listenable: _mlController,
                    builder: (context, _) {
                      final pred = _mlController.prediction;
                      final isLoading = _mlController.isLoading;

                      if (pred == null && !isLoading) {
                        return const SizedBox.shrink();
                      }

                      return Container(
                        margin: const EdgeInsets.only(bottom: 18),
                        padding: const EdgeInsets.all(16),
                        decoration: BoxDecoration(
                          color: AppColors.surfaceCard,
                          borderRadius: BorderRadius.circular(16),
                          border: Border.all(
                            color: AppColors.primaryLight.withValues(alpha: 0.35),
                          ),
                          boxShadow: [
                            BoxShadow(
                              color: Colors.black.withValues(alpha: 0.25),
                              blurRadius: 10,
                              offset: const Offset(0, 4),
                            ),
                          ],
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                Container(
                                  padding: const EdgeInsets.all(6),
                                  decoration: BoxDecoration(
                                    color: AppColors.primary.withValues(alpha: 0.2),
                                    borderRadius: BorderRadius.circular(8),
                                  ),
                                  child: const Icon(
                                    Icons.psychology_rounded,
                                    size: 18,
                                    color: AppColors.primaryLight,
                                  ),
                                ),
                                const SizedBox(width: 8),
                                const Expanded(
                                  child: Text(
                                    'GuildSpace AI Engine (4-Model Terpadu)',
                                    style: TextStyle(
                                      fontSize: 13,
                                      fontWeight: FontWeight.bold,
                                      color: AppColors.textPrimary,
                                    ),
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                  ),
                                ),
                                const SizedBox(width: 8),
                                if (isLoading)
                                  const SizedBox(
                                    width: 14,
                                    height: 14,
                                    child: CircularProgressIndicator(
                                      strokeWidth: 2,
                                      color: AppColors.primaryLight,
                                    ),
                                  )
                                else
                                  Container(
                                    padding: const EdgeInsets.symmetric(
                                        horizontal: 7, vertical: 2),
                                    decoration: BoxDecoration(
                                      color: AppColors.statusAvailableBg
                                          .withValues(alpha: 0.4),
                                      borderRadius: BorderRadius.circular(6),
                                    ),
                                    child: const Text(
                                      'Active Engine',
                                      style: TextStyle(
                                        fontSize: 9,
                                        fontWeight: FontWeight.bold,
                                        color: AppColors.statusAvailable,
                                      ),
                                    ),
                                  ),
                              ],
                            ),
                            if (pred != null) ...[
                              const SizedBox(height: 10),
                              MlSmartApprovalBadge(
                                svmResult: pred.svm,
                                naiveBayesResult: pred.naiveBayes,
                              ),
                              MlEnergyOccupancyCard(
                                linearResult: pred.linearRegression,
                              ),
                              MlNoShowBanner(
                                logisticResult: pred.logisticRegression,
                              ),
                            ],
                          ],
                        ),
                      );
                    },
                  ),

                  // SECTION 4: Lampiran Dokumen (file_picker)
                  _buildSectionCard(
                    stepNumber: '4',
                    title: 'Lampiran Dokumen Izin',
                    subtitle: 'Upload surat permohonan / proposal kegiatan',
                    children: [
                      if (_pickedFile == null)
                        InkWell(
                          onTap: _pickAttachment,
                          borderRadius: BorderRadius.circular(14),
                          child: Container(
                            padding: const EdgeInsets.symmetric(
                                vertical: 22, horizontal: 16),
                            decoration: BoxDecoration(
                              color: AppColors.surfaceVariant.withValues(alpha: 0.5),
                              borderRadius: BorderRadius.circular(14),
                              border: Border.all(
                                color: AppColors.primaryLight.withValues(alpha: 0.4),
                                style: BorderStyle.solid,
                              ),
                            ),
                            child: const Column(
                              children: [
                                Icon(
                                  Icons.cloud_upload_outlined,
                                  size: 36,
                                  color: AppColors.primaryLight,
                                ),
                                SizedBox(height: 8),
                                Text(
                                  'Pilih Berkas Lampiran (PDF / Gambar)',
                                  style: TextStyle(
                                    fontSize: 13,
                                    fontWeight: FontWeight.bold,
                                    color: AppColors.textPrimary,
                                  ),
                                ),
                                SizedBox(height: 4),
                                Text(
                                  'Surat izin dekanat / proposal UKM (Maks. 5 MB)',
                                  style: TextStyle(
                                    fontSize: 11,
                                    color: AppColors.textMuted,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        )
                      else
                        Container(
                          padding: const EdgeInsets.all(14),
                          decoration: BoxDecoration(
                            color: AppColors.surfaceVariant,
                            borderRadius: BorderRadius.circular(12),
                            border: Border.all(
                              color: AppColors.statusAvailable.withValues(alpha: 0.5),
                            ),
                          ),
                          child: Row(
                            children: [
                              Container(
                                padding: const EdgeInsets.all(8),
                                decoration: BoxDecoration(
                                  color: AppColors.statusAvailableBg.withValues(alpha: 0.4),
                                  borderRadius: BorderRadius.circular(8),
                                ),
                                child: const Icon(
                                  Icons.picture_as_pdf_rounded,
                                  color: AppColors.statusAvailable,
                                  size: 22,
                                ),
                              ),
                              const SizedBox(width: 12),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      _pickedFile!.name,
                                      style: const TextStyle(
                                        fontSize: 13,
                                        fontWeight: FontWeight.bold,
                                        color: AppColors.textPrimary,
                                      ),
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                    ),
                                    Text(
                                      '${(_pickedFile!.size / 1024).toStringAsFixed(1)} KB • Siap Diunggah',
                                      style: const TextStyle(
                                        fontSize: 11,
                                        color: AppColors.textSecondary,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              IconButton(
                                icon: const Icon(Icons.close_rounded,
                                    color: AppColors.statusRejected, size: 20),
                                onPressed: () {
                                  setState(() => _pickedFile = null);
                                },
                              ),
                            ],
                          ),
                        ),
                    ],
                  ),

                  const SizedBox(height: 28),

                  // Submit CTA
                  ElevatedButton(
                    onPressed: _isSubmitting ? null : _submitForm,
                    style: ElevatedButton.styleFrom(
                      padding: const EdgeInsets.symmetric(vertical: 16),
                      backgroundColor: AppColors.primary,
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(14),
                      ),
                    ),
                    child: _isSubmitting
                        ? Row(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              const SizedBox(
                                height: 18,
                                width: 18,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                  color: Colors.white,
                                ),
                              ),
                              const SizedBox(width: 10),
                              Text(
                                _submitStatusText,
                                style: const TextStyle(
                                  fontSize: 14,
                                  fontWeight: FontWeight.w600,
                                  color: Colors.white,
                                ),
                              ),
                            ],
                          )
                        : const Row(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              Icon(Icons.send_rounded, size: 18, color: Colors.white),
                              SizedBox(width: 8),
                              Text(
                                'Kirim Pengajuan Reservasi',
                                style: TextStyle(
                                  fontSize: 15,
                                  fontWeight: FontWeight.bold,
                                  color: Colors.white,
                                ),
                              ),
                            ],
                          ),
                  ),
                  const SizedBox(height: 30),
                ],
              ),
            ),
    );
  }

  Widget _buildSectionCard({
    required String stepNumber,
    required String title,
    required String subtitle,
    required List<Widget> children,
  }) {
    return Container(
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: AppColors.borderSubtle),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 26,
                height: 26,
                decoration: const BoxDecoration(
                  color: AppColors.primary,
                  shape: BoxShape.circle,
                ),
                child: Center(
                  child: Text(
                    stepNumber,
                    style: const TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.bold,
                      color: Colors.white,
                    ),
                  ),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      style: const TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.bold,
                        color: AppColors.textPrimary,
                      ),
                    ),
                    Text(
                      subtitle,
                      style: const TextStyle(
                        fontSize: 11,
                        color: AppColors.textSecondary,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 16),
          ...children,
        ],
      ),
    );
  }
}
