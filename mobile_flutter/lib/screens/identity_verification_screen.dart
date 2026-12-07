import 'dart:typed_data';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import '../config/uii_directory.dart';
import '../models/user_model.dart';
import '../services/supabase_service.dart';
import '../theme/app_theme.dart';
import '../widgets/glass_surface.dart';

class IdentityVerificationScreen extends StatefulWidget {
  final UserModel user;
  final Future<void> Function() onRefreshRequested;

  const IdentityVerificationScreen({
    super.key,
    required this.user,
    required this.onRefreshRequested,
  });

  @override
  State<IdentityVerificationScreen> createState() =>
      _IdentityVerificationScreenState();
}

class _IdentityVerificationScreenState
    extends State<IdentityVerificationScreen> {
  late bool _isEditingForm;
  late String _requestedRole; // 'MAHASISWA' | 'DOSEN'
  late final TextEditingController _nameController;
  late final TextEditingController _nimNipController;
  late final TextEditingController _phoneController;
  late String _selectedFaculty;
  late String _selectedProgram;
  late String _selectedCohort;

  Uint8List? _pickedBytes;
  String? _pickedFileName;
  bool _isSubmitting = false;
  bool _isChecking = false;
  String? _errorMsg;

  @override
  void initState() {
    super.initState();
    final u = widget.user;
    _isEditingForm = u.verificationStatus == 'UNVERIFIED';

    final isEmailDosen = u.email.toLowerCase().endsWith('@uii.ac.id') &&
        !u.email.toLowerCase().endsWith('@students.uii.ac.id');
    _requestedRole =
        u.requestedRole ?? (u.isDosen || isEmailDosen ? 'DOSEN' : 'MAHASISWA');

    _nameController = TextEditingController(text: u.name);
    _nimNipController = TextEditingController(text: u.nimNip ?? '');
    _phoneController = TextEditingController(text: u.phone ?? '');

    final matchedFac = UiiDirectory.faculties.where((f) => f.name == u.faculty);
    final initialFaculty = matchedFac.isNotEmpty
        ? matchedFac.first
        : UiiDirectory.faculties.first;
    _selectedFaculty = initialFaculty.name;

    if (u.studyProgram != null &&
        initialFaculty.programs.contains(u.studyProgram)) {
      _selectedProgram = u.studyProgram!;
    } else {
      _selectedProgram = initialFaculty.programs.first;
    }

    if (u.cohortYear != null &&
        UiiDirectory.cohortYears.contains(u.cohortYear)) {
      _selectedCohort = u.cohortYear!;
    } else {
      _selectedCohort = UiiDirectory.cohortYears.first;
    }
  }

  @override
  void didUpdateWidget(covariant IdentityVerificationScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.user.verificationStatus != widget.user.verificationStatus &&
        widget.user.verificationStatus == 'PENDING') {
      setState(() => _isEditingForm = false);
    }
  }

  @override
  void dispose() {
    _nameController.dispose();
    _nimNipController.dispose();
    _phoneController.dispose();
    super.dispose();
  }

  List<String> get _currentPrograms {
    final fac = UiiDirectory.faculties
        .where((f) => f.name == _selectedFaculty);
    return fac.isNotEmpty
        ? fac.first.programs
        : UiiDirectory.faculties.first.programs;
  }

  Future<void> _pickCardPhoto() async {
    try {
      final result = await FilePicker.platform.pickFiles(
        type: FileType.image,
        withData: true,
      );
      if (result == null || result.files.isEmpty) return;
      final file = result.files.first;
      final bytes = file.bytes;
      if (bytes == null) {
        setState(() => _errorMsg = 'Gagal membaca gambar yang dipilih.');
        return;
      }
      if (bytes.lengthInBytes > 5 * 1024 * 1024) {
        setState(() => _errorMsg = 'Ukuran foto KTM / Kartu Dosen maksimal 5 MB.');
        return;
      }
      final lower = file.name.toLowerCase();
      if (!lower.endsWith('.jpg') &&
          !lower.endsWith('.jpeg') &&
          !lower.endsWith('.png') &&
          !lower.endsWith('.webp')) {
        setState(() => _errorMsg = 'Format foto harus JPG, PNG, atau WEBP.');
        return;
      }
      setState(() {
        _pickedBytes = bytes;
        _pickedFileName = file.name;
        _errorMsg = null;
      });
    } catch (e) {
      setState(() => _errorMsg = 'Gagal memilih foto: $e');
    }
  }

  Future<void> _submitVerification() async {
    final name = _nameController.text.trim();
    final nim = _nimNipController.text.trim();

    if (name.isEmpty) {
      setState(() => _errorMsg = 'Nama lengkap sesuai kartu wajib diisi.');
      return;
    }
    if (nim.isEmpty) {
      setState(() => _errorMsg = _requestedRole == 'DOSEN'
          ? 'NIDN / NIP Dosen UII wajib diisi.'
          : 'NIM (UII) wajib diisi.');
      return;
    }
    if (_pickedBytes == null || _pickedFileName == null) {
      setState(() => _errorMsg = _requestedRole == 'DOSEN'
          ? 'Foto Kartu Dosen UII / Surat Tugas wajib dipilih.'
          : 'Foto KTM UII wajib dipilih.');
      return;
    }

    setState(() {
      _isSubmitting = true;
      _errorMsg = null;
    });

    try {
      await SupabaseService.submitIdentityVerification(
        requestedRole: _requestedRole,
        fullName: name,
        nimNip: nim,
        faculty: _selectedFaculty,
        studyProgram: _selectedProgram,
        cohortYear: _requestedRole == 'MAHASISWA' ? _selectedCohort : null,
        phone: _phoneController.text.trim(),
        fileName: _pickedFileName!,
        fileBytes: _pickedBytes!,
      );
      if (!mounted) return;
      setState(() => _isEditingForm = false);
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'Pengajuan berhasil dikirim! Menunggu persetujuan Admin.',
          ),
          backgroundColor: AppColors.statusAvailable,
        ),
      );
      await widget.onRefreshRequested();
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _errorMsg = e.toString().replaceFirst('Exception: ', '');
      });
    } finally {
      if (mounted) setState(() => _isSubmitting = false);
    }
  }

  Future<void> _checkStatus() async {
    setState(() => _isChecking = true);
    try {
      await widget.onRefreshRequested();
      if (!mounted) return;
      if (!SupabaseService.currentUser.isIdentityVerified) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Status diperiksa: masih menunggu peninjauan Admin.'),
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _isChecking = false);
    }
  }

  Future<void> _confirmSignOut() async {
    final confirm = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: Colors.white,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        title: const Text(
          'Keluar Akun?',
          style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16),
        ),
        content: const Text(
          'Anda dapat masuk kembali dengan akun Google ini atau mengganti akun Google lainnya.',
          style: TextStyle(fontSize: 13),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Batal'),
          ),
          ElevatedButton(
            style: ElevatedButton.styleFrom(
              backgroundColor: AppColors.statusRejected,
            ),
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Keluar'),
          ),
        ],
      ),
    );
    if (confirm == true) {
      await SupabaseService.signOut();
    }
  }

  @override
  Widget build(BuildContext context) {
    final u = widget.user;
    final status = u.verificationStatus;
    final showForm = status == 'UNVERIFIED' || _isEditingForm;

    return Scaffold(
      backgroundColor: AppColors.canvasMeshStart,
      appBar: AppBar(
        backgroundColor: Colors.white.withValues(alpha: 0.85),
        elevation: 0,
        title: Text(
          showForm
              ? 'Daftar & Verifikasi Identitas'
              : 'Status Verifikasi Akun',
          style: GoogleFonts.plusJakartaSans(
            fontSize: 16,
            fontWeight: FontWeight.w800,
            color: AppColors.textPrimary,
          ),
        ),
        actions: [
          TextButton.icon(
            onPressed: _confirmSignOut,
            icon: const Icon(
              Icons.logout_rounded,
              size: 18,
              color: AppColors.statusRejected,
            ),
            label: const Text(
              'Keluar',
              style: TextStyle(
                color: AppColors.statusRejected,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
        ],
      ),
      body: MeshCanvasBackground(
        child: showForm ? _buildFormBody(u) : _buildStatusBody(u),
      ),
    );
  }

  Widget _buildFormBody(UserModel u) {
    final isDosen = _requestedRole == 'DOSEN';
    final emailInfo = UiiDirectory.classifyEmail(u.email);

    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(16, 14, 16, 36),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // Role Switcher
          Row(
            children: [
              Expanded(
                child: _RoleChoiceCard(
                  selected: !isDosen,
                  icon: Icons.school_outlined,
                  title: 'Mahasiswa',
                  subtitle: 'Verifikasi NIM & KTM',
                  onTap: () => setState(() => _requestedRole = 'MAHASISWA'),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: _RoleChoiceCard(
                  selected: isDosen,
                  icon: Icons.menu_book_rounded,
                  title: 'Dosen',
                  subtitle: 'Verifikasi NIDN & Kartu',
                  onTap: () => setState(() => _requestedRole = 'DOSEN'),
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),

          GlassCard(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                // Email info badge
                Container(
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    color: AppColors.surfaceVariant.withValues(alpha: 0.7),
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Email Google: ${u.email}',
                        style: const TextStyle(
                          fontSize: 11.5,
                          fontWeight: FontWeight.w700,
                          color: AppColors.textPrimary,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        emailInfo.label,
                        style: TextStyle(
                          fontSize: 10.5,
                          fontWeight: FontWeight.w700,
                          color: emailInfo.isOfficial
                              ? AppColors.statusAvailable
                              : AppColors.brandIndigo,
                        ),
                      ),
                    ],
                  ),
                ),

                if (u.verificationStatus == 'REJECTED' &&
                    u.verificationRejectionReason != null) ...[
                  const SizedBox(height: 12),
                  Container(
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: AppColors.statusRejectedBg.withValues(alpha: 0.5),
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(
                        color: AppColors.statusRejected.withValues(alpha: 0.4),
                      ),
                    ),
                    child: Text(
                      'Alasan penolakan sebelumnya: ${u.verificationRejectionReason}',
                      style: const TextStyle(
                        fontSize: 11.5,
                        fontWeight: FontWeight.w600,
                        color: AppColors.statusRejected,
                      ),
                    ),
                  ),
                ],

                const SizedBox(height: 14),
                const Text(
                  'Nama Lengkap (sesuai kartu)',
                  style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700),
                ),
                const SizedBox(height: 6),
                TextField(
                  controller: _nameController,
                  decoration: const InputDecoration(
                    hintText: 'Nama lengkap sesuai KTM / KTD',
                  ),
                ),

                const SizedBox(height: 12),
                Text(
                  isDosen ? 'NIDN / NIP (Dosen UII)' : 'NIM (UII)',
                  style: const TextStyle(
                      fontSize: 12, fontWeight: FontWeight.w700),
                ),
                const SizedBox(height: 6),
                TextField(
                  controller: _nimNipController,
                  decoration: InputDecoration(
                    hintText:
                        isDosen ? 'Contoh: 0515088201' : 'Contoh: 25523027',
                  ),
                ),

                const SizedBox(height: 12),
                const Text(
                  'Institusi / Universitas',
                  style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700),
                ),
                const SizedBox(height: 6),
                TextFormField(
                  initialValue: UiiDirectory.institutionName,
                  readOnly: true,
                  decoration: const InputDecoration(
                    prefixIcon: Icon(Icons.account_balance_outlined, size: 18),
                    suffixIcon: Icon(Icons.lock_outline_rounded, size: 18),
                  ),
                ),

                const SizedBox(height: 12),
                const Text(
                  'Fakultas (UII)',
                  style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700),
                ),
                const SizedBox(height: 6),
                DropdownButtonFormField<String>(
                  isExpanded: true,
                  initialValue: _selectedFaculty,
                  items: UiiDirectory.faculties
                      .map((f) => DropdownMenuItem(
                            value: f.name,
                            child: Text(
                              f.name,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                          ))
                      .toList(),
                  onChanged: (val) {
                    if (val == null) return;
                    final fac = UiiDirectory.faculties
                        .firstWhere((f) => f.name == val);
                    setState(() {
                      _selectedFaculty = fac.name;
                      _selectedProgram = fac.programs.first;
                    });
                  },
                ),

                const SizedBox(height: 12),
                Text(
                  isDosen
                      ? 'Departemen / Program Studi (UII)'
                      : 'Program Studi (UII)',
                  style: const TextStyle(
                      fontSize: 12, fontWeight: FontWeight.w700),
                ),
                const SizedBox(height: 6),
                DropdownButtonFormField<String>(
                  key: ValueKey('prog_$_selectedFaculty'),
                  isExpanded: true,
                  initialValue: _currentPrograms.contains(_selectedProgram)
                      ? _selectedProgram
                      : _currentPrograms.first,
                  items: _currentPrograms
                      .map((p) => DropdownMenuItem(
                            value: p,
                            child: Text(
                              p,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                          ))
                      .toList(),
                  onChanged: (val) {
                    if (val != null) {
                      setState(() => _selectedProgram = val);
                    }
                  },
                ),

                if (!isDosen) ...[
                  const SizedBox(height: 12),
                  const Text(
                    'Tahun Angkatan',
                    style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700),
                  ),
                  const SizedBox(height: 6),
                  DropdownButtonFormField<String>(
                    isExpanded: true,
                    initialValue: _selectedCohort,
                    items: UiiDirectory.cohortYears
                        .map((yr) => DropdownMenuItem(
                              value: yr,
                              child: Text(yr),
                            ))
                        .toList(),
                    onChanged: (val) {
                      if (val != null) setState(() => _selectedCohort = val);
                    },
                  ),
                ],

                const SizedBox(height: 12),
                const Text(
                  'Nomor WhatsApp (Opsional)',
                  style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700),
                ),
                const SizedBox(height: 6),
                TextField(
                  controller: _phoneController,
                  keyboardType: TextInputType.phone,
                  decoration: const InputDecoration(hintText: '08xxxxxxxxxx'),
                ),

                const SizedBox(height: 14),
                Text(
                  isDosen
                      ? 'Foto Kartu Dosen UII / Surat Tugas Mengajar'
                      : 'Foto KTM UII (Kartu Tanda Mahasiswa)',
                  style: const TextStyle(
                      fontSize: 12, fontWeight: FontWeight.w800),
                ),
                const SizedBox(height: 3),
                Text(
                  isDosen
                      ? 'Pastikan Nama, NIDN/NIP, dan identitas Dosen Universitas Islam Indonesia terlihat jelas (maks. 5 MB).'
                      : 'Pastikan Nama, NIM, dan identitas Universitas Islam Indonesia pada KTM terlihat jelas (maks. 5 MB).',
                  style: const TextStyle(
                      fontSize: 11, color: AppColors.textSecondary),
                ),
                const SizedBox(height: 8),

                InkWell(
                  onTap: _pickCardPhoto,
                  borderRadius: BorderRadius.circular(16),
                  child: Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: Colors.white.withValues(alpha: 0.75),
                      borderRadius: BorderRadius.circular(16),
                      border: Border.all(
                        color: AppColors.brandIndigo.withValues(alpha: 0.35),
                        width: 1.3,
                      ),
                    ),
                    child: _pickedBytes != null
                        ? Column(
                            children: [
                              ClipRRect(
                                borderRadius: BorderRadius.circular(12),
                                child: Image.memory(
                                  _pickedBytes!,
                                  height: 170,
                                  width: double.infinity,
                                  fit: BoxFit.contain,
                                ),
                              ),
                              const SizedBox(height: 8),
                              Text(
                                '${_pickedFileName ?? 'Kartu'} • Ketuk untuk ganti foto',
                                style: const TextStyle(
                                  fontSize: 11.5,
                                  fontWeight: FontWeight.w700,
                                  color: AppColors.brandIndigo,
                                ),
                              ),
                            ],
                          )
                        : Column(
                            children: [
                              const Icon(
                                Icons.add_photo_alternate_outlined,
                                size: 32,
                                color: AppColors.brandIndigo,
                              ),
                              const SizedBox(height: 6),
                              Text(
                                isDosen
                                    ? 'Pilih Foto Kartu Dosen'
                                    : 'Pilih Foto KTM',
                                style: const TextStyle(
                                  fontSize: 13,
                                  fontWeight: FontWeight.w800,
                                  color: AppColors.brandIndigo,
                                ),
                              ),
                              const SizedBox(height: 2),
                              const Text(
                                'Format JPG, PNG, atau WEBP',
                                style: TextStyle(
                                  fontSize: 11,
                                  color: AppColors.textMuted,
                                ),
                              ),
                            ],
                          ),
                  ),
                ),

                if (_errorMsg != null) ...[
                  const SizedBox(height: 12),
                  Container(
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(
                      color: AppColors.statusRejectedBg,
                      borderRadius: BorderRadius.circular(10),
                    ),
                    child: Text(
                      _errorMsg!,
                      style: const TextStyle(
                        fontSize: 11.5,
                        fontWeight: FontWeight.w700,
                        color: AppColors.statusRejected,
                      ),
                    ),
                  ),
                ],
              ],
            ),
          ),

          const SizedBox(height: 14),
          ElevatedButton.icon(
            onPressed: _isSubmitting ? null : _submitVerification,
            style: ElevatedButton.styleFrom(
              backgroundColor: AppColors.brandIndigo,
              padding: const EdgeInsets.symmetric(vertical: 15),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(16),
              ),
            ),
            icon: _isSubmitting
                ? const SizedBox(
                    width: 18,
                    height: 18,
                    child: CircularProgressIndicator(
                      strokeWidth: 2.2,
                      color: Colors.white,
                    ),
                  )
                : const Icon(Icons.send_rounded, size: 18),
            label: Text(
              _isSubmitting
                  ? 'Mengunggah & Mengirim...'
                  : 'Kirim Pengajuan ke Admin',
              style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildStatusBody(UserModel u) {
    final isRejected = u.verificationStatus == 'REJECTED';
    final isDosen = (u.requestedRole ?? u.role) == 'DOSEN';

    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(16, 20, 16, 36),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          GlassCard(
            padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 24),
            child: Column(
              children: [
                Container(
                  width: 64,
                  height: 64,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: (isRejected
                            ? AppColors.statusRejected
                            : AppColors.statusPending)
                        .withValues(alpha: 0.14),
                  ),
                  child: Icon(
                    isRejected
                        ? Icons.cancel_outlined
                        : Icons.hourglass_bottom_rounded,
                    size: 32,
                    color: isRejected
                        ? AppColors.statusRejected
                        : AppColors.statusPending,
                  ),
                ),
                const SizedBox(height: 14),
                Text(
                  isRejected
                      ? 'Pengajuan Verifikasi Ditolak'
                      : 'Menunggu Persetujuan Admin',
                  textAlign: TextAlign.center,
                  style: GoogleFonts.plusJakartaSans(
                    fontSize: 18,
                    fontWeight: FontWeight.w800,
                    color: AppColors.textPrimary,
                  ),
                ),
                const SizedBox(height: 8),
                Text(
                  isRejected
                      ? (u.verificationRejectionReason ??
                          'Data atau foto kartu identitas UII belum valid. Silakan ajukan ulang.')
                      : 'Admin sedang memeriksa Nama, ${isDosen ? 'NIDN/NIP' : 'NIM'}, dan foto ${u.idCardType ?? 'KTM/KTD'} Anda untuk memastikan status keaktifan di universitas.',
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    fontSize: 12.5,
                    height: 1.5,
                    color: AppColors.textSecondary,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),

          GlassCard(
            padding: const EdgeInsets.all(18),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Ringkasan Data Pengajuan',
                  style: GoogleFonts.plusJakartaSans(
                    fontSize: 14,
                    fontWeight: FontWeight.w800,
                    color: AppColors.textPrimary,
                  ),
                ),
                const SizedBox(height: 12),
                _summaryRow('Role', isDosen ? 'Dosen' : 'Mahasiswa'),
                _summaryRow('Nama Lengkap', u.name),
                _summaryRow(
                    isDosen ? 'NIDN / NIP' : 'NIM', u.nimNip ?? '-'),
                _summaryRow('Email Google', u.email),
                _summaryRow('Universitas', u.institution),
                if (u.faculty != null) _summaryRow('Fakultas', u.faculty!),
                _summaryRow('Program Studi', u.studyProgram ?? '-'),
                if (u.cohortYear != null)
                  _summaryRow('Angkatan', u.cohortYear!),
                if (u.idCardUrl != null && u.idCardUrl!.isNotEmpty) ...[
                  const SizedBox(height: 12),
                  ClipRRect(
                    borderRadius: BorderRadius.circular(12),
                    child: Image.network(
                      u.idCardUrl!,
                      height: 160,
                      width: double.infinity,
                      fit: BoxFit.contain,
                      errorBuilder: (_, __, ___) => const SizedBox.shrink(),
                    ),
                  ),
                ],
              ],
            ),
          ),
          const SizedBox(height: 16),

          ElevatedButton.icon(
            onPressed: isRejected
                ? () => setState(() => _isEditingForm = true)
                : (_isChecking ? null : _checkStatus),
            style: ElevatedButton.styleFrom(
              backgroundColor: AppColors.brandIndigo,
              padding: const EdgeInsets.symmetric(vertical: 14),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(16),
              ),
            ),
            icon: _isChecking
                ? const SizedBox(
                    width: 18,
                    height: 18,
                    child: CircularProgressIndicator(
                      strokeWidth: 2,
                      color: Colors.white,
                    ),
                  )
                : Icon(
                    isRejected ? Icons.edit_rounded : Icons.refresh_rounded,
                    size: 18,
                  ),
            label: Text(
              isRejected
                  ? 'Perbaiki & Ajukan Ulang'
                  : 'Cek Status Persetujuan',
              style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14),
            ),
          ),
          const SizedBox(height: 10),
          OutlinedButton(
            onPressed: _confirmSignOut,
            style: OutlinedButton.styleFrom(
              padding: const EdgeInsets.symmetric(vertical: 14),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(16),
              ),
            ),
            child: const Text(
              'Gunakan Akun Google Lain',
              style: TextStyle(fontWeight: FontWeight.w700),
            ),
          ),
        ],
      ),
    );
  }

  Widget _summaryRow(String label, String value) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 112,
            child: Text(
              label,
              style: const TextStyle(
                fontSize: 12,
                color: AppColors.textMuted,
              ),
            ),
          ),
          Expanded(
            child: Text(
              value,
              style: const TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w700,
                color: AppColors.textPrimary,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _RoleChoiceCard extends StatelessWidget {
  final bool selected;
  final IconData icon;
  final String title;
  final String subtitle;
  final VoidCallback onTap;

  const _RoleChoiceCard({
    required this.selected,
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(18),
      child: Container(
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: Colors.white.withValues(alpha: selected ? 0.95 : 0.72),
          borderRadius: BorderRadius.circular(18),
          border: Border.all(
            color: selected ? AppColors.brandIndigo : AppColors.border,
            width: selected ? 2 : 1,
          ),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Icon(
              icon,
              size: 20,
              color: selected ? AppColors.brandIndigo : AppColors.textMuted,
            ),
            const SizedBox(height: 6),
            Text(
              title,
              style: const TextStyle(
                fontSize: 13.5,
                fontWeight: FontWeight.w800,
                color: AppColors.textPrimary,
              ),
            ),
            const SizedBox(height: 2),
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
    );
  }
}
