import 'dart:async';
import 'dart:typed_data';
import 'package:cached_network_image/cached_network_image.dart';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import '../models/room_model.dart';
import '../services/supabase_service.dart';
import '../theme/app_theme.dart';

/// Halaman penuh Tambah / Sunting Ruangan yang ringan (bebas BackdropFilter & rebuild berlebih saat mengetik).
class RoomFormScreen extends StatefulWidget {
  final RoomModel? existingRoom;

  const RoomFormScreen({super.key, this.existingRoom});

  @override
  State<RoomFormScreen> createState() => _RoomFormScreenState();
}

class _RoomFormScreenState extends State<RoomFormScreen> {
  static const String _defaultImageUrl =
      'https://images.unsplash.com/photo-1577495508048-b635879837f1?auto=format&fit=crop&w=800&q=80';
  static const String _fallbackImageUrl =
      'https://images.unsplash.com/photo-1517457373958-b7bdd4587205?auto=format&fit=crop&w=800&q=80';

  late final TextEditingController _nameCtrl;
  late final TextEditingController _buildingCtrl;
  late final TextEditingController _floorCtrl;
  late final TextEditingController _capacityCtrl;
  late final TextEditingController _openCtrl;
  late final TextEditingController _closeCtrl;
  late final TextEditingController _facilitiesCtrl;
  late final TextEditingController _imageUrlCtrl;
  late final TextEditingController _descCtrl;

  late final ValueNotifier<String> _previewUrlNotifier;
  Timer? _urlDebounce;

  String _selectedRoomType = 'KELAS';
  late String _selectedStatus;
  bool _isUploading = false;
  bool _isSaving = false;
  Uint8List? _pickedPreviewBytes;

  bool get _isEdit => widget.existingRoom != null;

  @override
  void initState() {
    super.initState();
    final existing = widget.existingRoom;
    _nameCtrl = TextEditingController(text: existing?.name ?? '');
    _buildingCtrl = TextEditingController(
      text: existing?.building ?? 'Gedung Perkuliahan Bersama Lt. 2',
    );
    _floorCtrl = TextEditingController(text: (existing?.floor ?? 2).toString());
    _capacityCtrl = TextEditingController(
      text: (existing?.capacity ?? 40).toString(),
    );
    _openCtrl = TextEditingController(text: existing?.openingHour ?? '08:00');
    _closeCtrl = TextEditingController(text: existing?.closingHour ?? '17:00');
    _facilitiesCtrl = TextEditingController(
      text: existing != null
          ? existing.facilities.join(', ')
          : 'Proyektor HD, AC Split, Whiteboard, Sound Standar',
    );
    final initialUrl = existing?.imageUrl ?? _defaultImageUrl;
    _imageUrlCtrl = TextEditingController(text: initialUrl);
    _descCtrl = TextEditingController(
      text: existing?.description ??
          'Ruangan kelas dan presentasi yang nyaman dan siap pakai.',
    );

    _selectedStatus = existing?.status ?? 'ACTIVE';
    _previewUrlNotifier = ValueNotifier<String>(initialUrl);
  }

  @override
  void dispose() {
    _urlDebounce?.cancel();
    _previewUrlNotifier.dispose();
    _nameCtrl.dispose();
    _buildingCtrl.dispose();
    _floorCtrl.dispose();
    _capacityCtrl.dispose();
    _openCtrl.dispose();
    _closeCtrl.dispose();
    _facilitiesCtrl.dispose();
    _imageUrlCtrl.dispose();
    _descCtrl.dispose();
    super.dispose();
  }

  void _schedulePreviewUpdate(String value) {
    _urlDebounce?.cancel();
    _urlDebounce = Timer(const Duration(milliseconds: 500), () {
      if (!mounted) return;
      final trimmed = value.trim();
      if (_previewUrlNotifier.value != trimmed) {
        _previewUrlNotifier.value = trimmed;
      }
    });
  }

  void _commitPreviewImmediately(String value) {
    _urlDebounce?.cancel();
    final trimmed = value.trim();
    if (_previewUrlNotifier.value != trimmed) {
      _previewUrlNotifier.value = trimmed;
    }
  }

  Future<void> _pickAndUploadPhoto() async {
    try {
      final result = await FilePicker.platform.pickFiles(
        type: FileType.image,
        withData: true,
      );
      if (result == null || result.files.isEmpty) return;
      final file = result.files.first;
      final bytes = file.bytes;
      if (bytes == null || bytes.isEmpty) return;

      if (!mounted) return;
      setState(() {
        _isUploading = true;
        _pickedPreviewBytes = bytes;
      });

      final publicUrl = await SupabaseService.uploadRoomImage(
        fileName: file.name,
        fileBytes: bytes,
      );

      if (!mounted) return;
      setState(() {
        _isUploading = false;
      });

      if (publicUrl != null && publicUrl.isNotEmpty) {
        _imageUrlCtrl.text = publicUrl;
        _commitPreviewImmediately(publicUrl);
      }

      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            publicUrl != null
                ? 'Foto "${file.name}" berhasil diunggah ke Supabase Storage!'
                : 'Gagal upload foto ke Supabase Storage. Periksa koneksi atau bucket room-images.',
          ),
          backgroundColor: publicUrl != null
              ? AppColors.statusAvailable
              : AppColors.statusRejected,
        ),
      );
    } catch (_) {
      if (mounted) {
        setState(() => _isUploading = false);
      }
    }
  }

  Future<void> _submitRoom() async {
    final name = _nameCtrl.text.trim();
    final building = _buildingCtrl.text.trim();
    if (name.isEmpty || building.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Nama ruangan dan gedung wajib diisi!'),
          backgroundColor: AppColors.statusRejected,
        ),
      );
      return;
    }

    setState(() => _isSaving = true);
    final facilities = _facilitiesCtrl.text
        .split(',')
        .map((s) => s.trim())
        .where((s) => s.isNotEmpty)
        .toList();

    final existing = widget.existingRoom;
    final room = RoomModel(
      id: existing?.id ?? 'room-${DateTime.now().millisecondsSinceEpoch}',
      name: name,
      building: building,
      floor: int.tryParse(_floorCtrl.text.trim()) ?? 1,
      capacity: int.tryParse(_capacityCtrl.text.trim()) ?? 30,
      facilities: facilities.isNotEmpty ? facilities : const ['AC', 'Proyektor'],
      status: _selectedStatus,
      openingHour:
          _openCtrl.text.trim().isEmpty ? '08:00' : _openCtrl.text.trim(),
      closingHour:
          _closeCtrl.text.trim().isEmpty ? '17:00' : _closeCtrl.text.trim(),
      imageUrl: _imageUrlCtrl.text.trim().isNotEmpty
          ? _imageUrlCtrl.text.trim()
          : _fallbackImageUrl,
      description: _descCtrl.text.trim(),
      latitude: existing?.latitude ?? -7.770717,
      longitude: existing?.longitude ?? 110.377724,
      geofenceRadiusMeters: existing?.geofenceRadiusMeters ?? 75,
    );

    try {
      await SupabaseService.saveRoom(
        room,
        roomType: _selectedRoomType,
      );
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            _isEdit
                ? 'Data ruangan "${room.name}" berhasil diperbarui & disinkronkan.'
                : 'Ruangan baru "${room.name}" berhasil ditambahkan & disinkronkan!',
          ),
          backgroundColor: AppColors.statusAvailable,
        ),
      );
      Navigator.of(context).pop(true);
    } catch (e) {
      if (!mounted) return;
      setState(() => _isSaving = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text('Gagal menyimpan ruangan: $e'),
          backgroundColor: AppColors.statusRejected,
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.background,
      resizeToAvoidBottomInset: true,
      appBar: AppBar(
        title: Text(
          _isEdit ? 'Sunting Data Ruangan' : 'Tambah Ruangan Baru',
          style: const TextStyle(
            fontSize: 16.5,
            fontWeight: FontWeight.w800,
          ),
        ),
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(18, 14, 18, 28),
          keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
          children: [
            TextField(
              controller: _nameCtrl,
              textInputAction: TextInputAction.next,
              decoration: const InputDecoration(labelText: 'Nama Ruangan *'),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _buildingCtrl,
              textInputAction: TextInputAction.next,
              decoration: const InputDecoration(labelText: 'Gedung / Lokasi *'),
            ),
            const SizedBox(height: 12),
            Row(
              children: [
                Expanded(
                  child: DropdownButtonFormField<String>(
                    initialValue: _selectedRoomType,
                    decoration: const InputDecoration(labelText: 'Tipe ML'),
                    items: const ['KELAS', 'LAB', 'AUDITORIUM', 'RAPAT']
                        .map((t) => DropdownMenuItem(value: t, child: Text(t)))
                        .toList(),
                    onChanged: (val) {
                      if (val != null) {
                        setState(() => _selectedRoomType = val);
                      }
                    },
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: DropdownButtonFormField<String>(
                    initialValue: _selectedStatus,
                    decoration: const InputDecoration(labelText: 'Status'),
                    items: const ['ACTIVE', 'MAINTENANCE', 'INACTIVE']
                        .map((s) => DropdownMenuItem(value: s, child: Text(s)))
                        .toList(),
                    onChanged: (val) {
                      if (val != null) {
                        setState(() => _selectedStatus = val);
                      }
                    },
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: _floorCtrl,
                    keyboardType: TextInputType.number,
                    textInputAction: TextInputAction.next,
                    decoration: const InputDecoration(labelText: 'Lantai'),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: TextField(
                    controller: _capacityCtrl,
                    keyboardType: TextInputType.number,
                    textInputAction: TextInputAction.next,
                    decoration: const InputDecoration(labelText: 'Kapasitas'),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: TextField(
                    controller: _openCtrl,
                    textInputAction: TextInputAction.next,
                    decoration: const InputDecoration(labelText: 'Buka'),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: TextField(
                    controller: _closeCtrl,
                    textInputAction: TextInputAction.next,
                    decoration: const InputDecoration(labelText: 'Tutup'),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _facilitiesCtrl,
              textInputAction: TextInputAction.next,
              decoration: const InputDecoration(
                labelText: 'Daftar Fasilitas (Pisahkan dengan koma)',
              ),
            ),
            const SizedBox(height: 14),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                const Text(
                  'Foto Ruangan',
                  style: TextStyle(
                    fontSize: 12.5,
                    fontWeight: FontWeight.w700,
                    color: AppColors.textPrimary,
                  ),
                ),
                TextButton.icon(
                  onPressed: _isUploading ? null : _pickAndUploadPhoto,
                  icon: _isUploading
                      ? const SizedBox(
                          width: 14,
                          height: 14,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : const Icon(Icons.upload_rounded, size: 16),
                  label: Text(
                    _isUploading ? 'Mengunggah...' : 'Upload Foto dari HP',
                    style: const TextStyle(fontSize: 12),
                  ),
                ),
              ],
            ),
            ClipRRect(
              borderRadius: BorderRadius.circular(14),
              child: SizedBox(
                height: 140,
                width: double.infinity,
                child: _pickedPreviewBytes != null
                    ? Image.memory(
                        _pickedPreviewBytes!,
                        fit: BoxFit.cover,
                        cacheWidth: 720,
                      )
                    : ValueListenableBuilder<String>(
                        valueListenable: _previewUrlNotifier,
                        builder: (context, previewUrl, _) {
                          if (previewUrl.isEmpty) {
                            return Container(
                              color: AppColors.surfaceVariant,
                              child: const Icon(Icons.image_outlined,
                                  size: 36, color: AppColors.textMuted),
                            );
                          }
                          return CachedNetworkImage(
                            imageUrl: previewUrl,
                            fit: BoxFit.cover,
                            memCacheWidth: 720,
                            placeholder: (_, __) => Container(
                              color: AppColors.surfaceVariant,
                              child: const Center(
                                child: CircularProgressIndicator(strokeWidth: 2),
                              ),
                            ),
                            errorWidget: (_, __, ___) => Container(
                              color: AppColors.surfaceVariant,
                              padding: const EdgeInsets.all(12),
                              child: const Center(
                                child: Text(
                                  'URL gambar tidak valid — gunakan Upload Foto dari HP',
                                  textAlign: TextAlign.center,
                                  style: TextStyle(
                                    fontSize: 11,
                                    color: AppColors.textSecondary,
                                  ),
                                ),
                              ),
                            ),
                          );
                        },
                      ),
              ),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: _imageUrlCtrl,
              keyboardType: TextInputType.url,
              textInputAction: TextInputAction.next,
              onChanged: _schedulePreviewUpdate,
              onSubmitted: _commitPreviewImmediately,
              decoration: const InputDecoration(
                labelText: 'URL Foto Ruangan',
                hintText: 'https://...',
              ),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _descCtrl,
              maxLines: 3,
              decoration:
                  const InputDecoration(labelText: 'Deskripsi Ruangan'),
            ),
            const SizedBox(height: 20),
            Row(
              children: [
                Expanded(
                  child: OutlinedButton(
                    onPressed:
                        _isSaving ? null : () => Navigator.of(context).pop(false),
                    child: const Text('Batal'),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  flex: 2,
                  child: ElevatedButton.icon(
                    onPressed: (_isSaving || _isUploading) ? null : _submitRoom,
                    icon: _isSaving
                        ? const SizedBox(
                            width: 14,
                            height: 14,
                            child: CircularProgressIndicator(
                                strokeWidth: 2, color: Colors.white),
                          )
                        : const Icon(Icons.cloud_done_rounded, size: 16),
                    label: Text(
                      _isSaving ? 'Menyimpan...' : 'Simpan & Sync Supabase',
                    ),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
