import 'dart:typed_data';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import '../../theme/app_theme.dart';
import '../../models/user_model.dart';
import '../../services/supabase_service.dart';
import '../guild_hub_screen.dart';
import '../integrations_screen.dart';
import '../academic_sync_screen.dart';
import '../admin_reports_screen.dart';
import '../identity_approvals_screen.dart';

class ProfileTab extends StatelessWidget {
  final UserModel? userProfile;
  final VoidCallback? onProfileUpdated;

  const ProfileTab({
    super.key,
    required this.userProfile,
    this.onProfileUpdated,
  });

  Future<void> _showEditProfileSheet(BuildContext context, UserModel user) async {
    final nameCtrl = TextEditingController(text: user.name);
    final phoneCtrl = TextEditingController(text: user.phone ?? '');
    Uint8List? pickedBytes;
    String? pickedFileName;
    bool resetToGoogle = false;
    bool isSaving = false;
    String? errorMessage;

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setModalState) {
          final currentInitial = (nameCtrl.text.trim().isNotEmpty
                  ? nameCtrl.text.trim()[0]
                  : (user.name.isNotEmpty ? user.name[0] : 'U'))
              .toUpperCase();

          ImageProvider? previewImage;
          if (pickedBytes != null) {
            previewImage = MemoryImage(pickedBytes!);
          } else if (!resetToGoogle &&
              user.avatarUrl != null &&
              user.avatarUrl!.isNotEmpty) {
            previewImage = NetworkImage(user.avatarUrl!);
          }

          Future<void> pickPhoto() async {
            try {
              final result = await FilePicker.platform.pickFiles(
                type: FileType.image,
                withData: true,
              );
              if (result == null || result.files.isEmpty) return;
              final file = result.files.first;
              final bytes = file.bytes;
              if (bytes == null) {
                setModalState(() {
                  errorMessage = 'Gagal membaca file gambar yang dipilih.';
                });
                return;
              }
              if (bytes.lengthInBytes > 2 * 1024 * 1024) {
                setModalState(() {
                  errorMessage = 'Ukuran foto profil maksimal 2MB.';
                });
                return;
              }
              final lower = file.name.toLowerCase();
              if (!lower.endsWith('.jpg') &&
                  !lower.endsWith('.jpeg') &&
                  !lower.endsWith('.png') &&
                  !lower.endsWith('.webp')) {
                setModalState(() {
                  errorMessage = 'Format foto harus JPG, PNG, atau WebP.';
                });
                return;
              }
              setModalState(() {
                pickedBytes = bytes;
                pickedFileName = file.name;
                resetToGoogle = false;
                errorMessage = null;
              });
            } catch (e) {
              setModalState(() {
                errorMessage = 'Gagal membuka galeri: $e';
              });
            }
          }

          return Padding(
            padding: EdgeInsets.fromLTRB(
              22,
              14,
              22,
              MediaQuery.of(ctx).viewInsets.bottom + 24,
            ),
            child: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Center(
                    child: Container(
                      width: 44,
                      height: 4,
                      decoration: BoxDecoration(
                        color: AppColors.borderHighlight,
                        borderRadius: BorderRadius.circular(2),
                      ),
                    ),
                  ),
                  const SizedBox(height: 16),
                  const Text(
                    'Edit Profil Akun',
                    style: TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.w800,
                      color: AppColors.textPrimary,
                    ),
                  ),
                  const SizedBox(height: 4),
                  const Text(
                    'Nama & foto profil langsung tersinkronisasi antara Mobile Flutter dan Web.',
                    style: TextStyle(
                      fontSize: 12,
                      color: AppColors.textSecondary,
                    ),
                  ),
                  const SizedBox(height: 18),

                  // Avatar Preview
                  Center(
                    child: Stack(
                      children: [
                        Container(
                          width: 92,
                          height: 92,
                          decoration: BoxDecoration(
                            gradient: AppColors.welcomeGradient,
                            shape: BoxShape.circle,
                            image: previewImage != null
                                ? DecorationImage(
                                    image: previewImage,
                                    fit: BoxFit.cover,
                                  )
                                : null,
                            boxShadow: [
                              BoxShadow(
                                color: AppColors.primary.withValues(alpha: 0.25),
                                blurRadius: 16,
                                offset: const Offset(0, 4),
                              ),
                            ],
                          ),
                          child: previewImage != null
                              ? null
                              : Center(
                                  child: Text(
                                    currentInitial,
                                    style: const TextStyle(
                                      fontSize: 34,
                                      fontWeight: FontWeight.bold,
                                      color: Colors.white,
                                    ),
                                  ),
                                ),
                        ),
                        Positioned(
                          right: 0,
                          bottom: 0,
                          child: InkWell(
                            onTap: isSaving ? null : pickPhoto,
                            borderRadius: BorderRadius.circular(20),
                            child: Container(
                              width: 32,
                              height: 32,
                              decoration: BoxDecoration(
                                color: AppColors.primary,
                                shape: BoxShape.circle,
                                border: Border.all(color: Colors.white, width: 2),
                              ),
                              child: const Icon(
                                Icons.camera_alt_rounded,
                                size: 16,
                                color: Colors.white,
                              ),
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 12),

                  Wrap(
                    alignment: WrapAlignment.center,
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      OutlinedButton.icon(
                        onPressed: isSaving ? null : pickPhoto,
                        icon: const Icon(Icons.photo_library_rounded, size: 16),
                        label: Text(
                          pickedBytes != null
                              ? 'Ganti Foto Terpilih'
                              : 'Pilih Foto dari Galeri',
                          style: const TextStyle(fontSize: 12),
                        ),
                      ),
                      if (pickedBytes != null ||
                          (user.avatarUrl != null && user.avatarUrl!.isNotEmpty))
                        TextButton.icon(
                          onPressed: isSaving
                              ? null
                              : () {
                                  setModalState(() {
                                    pickedBytes = null;
                                    pickedFileName = null;
                                    resetToGoogle = true;
                                    errorMessage = null;
                                  });
                                },
                          icon: const Icon(Icons.restore_rounded, size: 16),
                          label: const Text(
                            'Foto Google Bawaan',
                            style: TextStyle(fontSize: 12),
                          ),
                        ),
                    ],
                  ),
                  const SizedBox(height: 4),
                  Text(
                    pickedFileName != null
                        ? 'Terpilih: $pickedFileName (${(pickedBytes!.lengthInBytes / 1024).round()} KB)'
                        : resetToGoogle
                            ? 'Akan dikembalikan ke foto akun Google bawaan saat disimpan.'
                            : 'Format JPG, PNG, WebP • Maksimal 2MB',
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      fontSize: 11,
                      color: AppColors.textMuted,
                    ),
                  ),
                  const SizedBox(height: 16),

                  TextField(
                    controller: nameCtrl,
                    enabled: !isSaving,
                    maxLength: 100,
                    style: const TextStyle(color: AppColors.textPrimary),
                    decoration: const InputDecoration(
                      labelText: 'Nama Tampilan *',
                      hintText: 'Masukkan nama lengkap Anda',
                      prefixIcon: Icon(Icons.person_rounded),
                    ),
                    onChanged: (_) {
                      if (errorMessage != null) {
                        setModalState(() => errorMessage = null);
                      }
                    },
                  ),
                  const SizedBox(height: 8),

                  TextField(
                    controller: phoneCtrl,
                    enabled: !isSaving,
                    maxLength: 20,
                    keyboardType: TextInputType.phone,
                    style: const TextStyle(color: AppColors.textPrimary),
                    decoration: const InputDecoration(
                      labelText: 'Nomor WhatsApp / Telepon',
                      hintText: 'Contoh: 081234567890',
                      prefixIcon: Icon(Icons.phone_rounded),
                    ),
                    onChanged: (_) {
                      if (errorMessage != null) {
                        setModalState(() => errorMessage = null);
                      }
                    },
                  ),
                  const SizedBox(height: 8),

                  Container(
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: AppColors.background,
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(color: AppColors.borderSubtle),
                    ),
                    child: Row(
                      children: [
                        const Icon(
                          Icons.verified_user_rounded,
                          size: 16,
                          color: AppColors.primary,
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            '${user.email} • Peran: ${user.roleLabel} (Terkunci RLS)',
                            style: const TextStyle(
                              fontSize: 11,
                              color: AppColors.textSecondary,
                              fontWeight: FontWeight.w600,
                            ),
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                      ],
                    ),
                  ),

                  if (errorMessage != null) ...[
                    const SizedBox(height: 12),
                    Container(
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(
                        color: AppColors.statusRejectedBg,
                        borderRadius: BorderRadius.circular(10),
                        border: Border.all(color: AppColors.statusRejected),
                      ),
                      child: Text(
                        errorMessage!,
                        style: const TextStyle(
                          fontSize: 12,
                          color: AppColors.statusRejected,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                  ],

                  const SizedBox(height: 18),
                  Row(
                    children: [
                      Expanded(
                        child: OutlinedButton(
                          onPressed: isSaving ? null : () => Navigator.pop(ctx),
                          style: OutlinedButton.styleFrom(
                            padding: const EdgeInsets.symmetric(vertical: 13),
                          ),
                          child: const Text('Batal'),
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: ElevatedButton(
                          onPressed: isSaving
                              ? null
                              : () async {
                                  final cleanName = nameCtrl.text.trim();
                                  if (cleanName.isEmpty) {
                                    setModalState(() {
                                      errorMessage = 'Nama tampilan wajib diisi.';
                                    });
                                    return;
                                  }
                                  setModalState(() {
                                    isSaving = true;
                                    errorMessage = null;
                                  });
                                  try {
                                    await SupabaseService.updateCurrentUserProfile(
                                      fullName: cleanName,
                                      phone: phoneCtrl.text.trim(),
                                      avatarBytes: pickedBytes,
                                      avatarFileName: pickedFileName,
                                      resetToGoogleAvatar: resetToGoogle,
                                    );
                                    onProfileUpdated?.call();
                                    if (ctx.mounted) Navigator.pop(ctx);
                                    if (context.mounted) {
                                      ScaffoldMessenger.of(context).showSnackBar(
                                        const SnackBar(
                                          content: Text(
                                              'Profil berhasil diperbarui & tersinkronisasi!'),
                                          backgroundColor:
                                              AppColors.statusAvailable,
                                        ),
                                      );
                                    }
                                  } catch (e) {
                                    setModalState(() {
                                      isSaving = false;
                                      errorMessage = e
                                          .toString()
                                          .replaceFirst('Exception: ', '');
                                    });
                                  }
                                },
                          style: ElevatedButton.styleFrom(
                            backgroundColor: AppColors.primary,
                            foregroundColor: Colors.white,
                            padding: const EdgeInsets.symmetric(vertical: 13),
                          ),
                          child: isSaving
                              ? const SizedBox(
                                  width: 18,
                                  height: 18,
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2,
                                    color: Colors.white,
                                  ),
                                )
                              : const Text('Simpan Profil'),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          );
        },
      ),
    );
  }

  Future<void> _showEditPhoneDialog(BuildContext context, UserModel user) async {
    final phoneCtrl = TextEditingController(text: user.phone ?? '');
    bool isSaving = false;
    String? errorMsg;

    await showDialog<void>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDialogState) => AlertDialog(
          backgroundColor: AppColors.surface,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(18),
            side: const BorderSide(color: AppColors.borderSubtle),
          ),
          title: const Text(
            'Ubah Nomor WhatsApp / Telepon',
            style: TextStyle(
              fontSize: 16,
              fontWeight: FontWeight.w800,
              color: AppColors.textPrimary,
            ),
          ),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Text(
                'Nomor kontak ini tersinkronisasi antara Mobile Flutter dan Web.',
                style: TextStyle(fontSize: 12, color: AppColors.textSecondary),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: phoneCtrl,
                enabled: !isSaving,
                maxLength: 20,
                keyboardType: TextInputType.phone,
                autofocus: true,
                style: const TextStyle(color: AppColors.textPrimary),
                decoration: const InputDecoration(
                  labelText: 'Nomor WhatsApp / Telepon',
                  hintText: 'Contoh: 081234567890',
                  prefixIcon: Icon(Icons.phone_rounded),
                ),
                onChanged: (_) {
                  if (errorMsg != null) {
                    setDialogState(() => errorMsg = null);
                  }
                },
              ),
              if (errorMsg != null) ...[
                const SizedBox(height: 6),
                Text(
                  errorMsg!,
                  style: const TextStyle(
                    fontSize: 11.5,
                    color: AppColors.statusRejected,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ],
            ],
          ),
          actions: [
            TextButton(
              onPressed: isSaving ? null : () => Navigator.pop(ctx),
              child: const Text('Batal'),
            ),
            ElevatedButton(
              onPressed: isSaving
                  ? null
                  : () async {
                      setDialogState(() {
                        isSaving = true;
                        errorMsg = null;
                      });
                      try {
                        await SupabaseService.updateCurrentUserProfile(
                          fullName: user.name,
                          phone: phoneCtrl.text.trim(),
                        );
                        onProfileUpdated?.call();
                        if (ctx.mounted) Navigator.pop(ctx);
                        if (context.mounted) {
                          ScaffoldMessenger.of(context).showSnackBar(
                            const SnackBar(
                              content: Text(
                                  'Nomor kontak berhasil diperbarui!'),
                              backgroundColor: AppColors.statusAvailable,
                            ),
                          );
                        }
                      } catch (e) {
                        setDialogState(() {
                          isSaving = false;
                          errorMsg =
                              e.toString().replaceFirst('Exception: ', '');
                        });
                      }
                    },
              style: ElevatedButton.styleFrom(
                backgroundColor: AppColors.primary,
                foregroundColor: Colors.white,
              ),
              child: isSaving
                  ? const SizedBox(
                      width: 16,
                      height: 16,
                      child: CircularProgressIndicator(
                        strokeWidth: 2,
                        color: Colors.white,
                      ),
                    )
                  : const Text('Simpan'),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _handleLogout(BuildContext context) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: AppColors.surface,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(18),
          side: const BorderSide(color: AppColors.borderSubtle),
        ),
        title: const Text(
          'Konfirmasi Keluar',
          style: TextStyle(color: AppColors.textPrimary),
        ),
        content: const Text(
          'Apakah Anda yakin ingin keluar dari akun ini?',
          style: TextStyle(color: AppColors.textSecondary, fontSize: 13),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Batal'),
          ),
          ElevatedButton(
            onPressed: () => Navigator.pop(ctx, true),
            style: ElevatedButton.styleFrom(
              backgroundColor: AppColors.statusRejected,
            ),
            child: const Text('Keluar'),
          ),
        ],
      ),
    );

    if (confirmed == true) {
      await SupabaseService.signOut();
      if (context.mounted) {
        Navigator.of(context)
            .pushNamedAndRemoveUntil('/login', (route) => false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final user = userProfile ?? SupabaseService.currentUser;
    final name = user.name;
    final email = user.email;
    final role = user.roleLabel;
    final dept = user.department ?? 'Fakultas / Unit Kampus';
    final phone = (user.phone != null && user.phone!.trim().isNotEmpty)
        ? user.phone!.trim()
        : 'Belum diisi';

    return Scaffold(
      backgroundColor: AppColors.background,
      body: SingleChildScrollView(
        padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 20),
        child: Column(
          children: [
            // Avatar & Name Card
            Container(
              padding: const EdgeInsets.all(22),
              decoration: BoxDecoration(
                color: AppColors.surface,
                borderRadius: BorderRadius.circular(22),
                border: Border.all(color: AppColors.borderSubtle),
              ),
              child: Column(
                children: [
                  GestureDetector(
                    onTap: () => _showEditProfileSheet(context, user),
                    child: Stack(
                      children: [
                        Container(
                          width: 80,
                          height: 80,
                          decoration: BoxDecoration(
                            gradient: AppColors.welcomeGradient,
                            shape: BoxShape.circle,
                            image: (user.avatarUrl != null &&
                                    user.avatarUrl!.isNotEmpty)
                                ? DecorationImage(
                                    image: NetworkImage(user.avatarUrl!),
                                    fit: BoxFit.cover,
                                  )
                                : null,
                            boxShadow: [
                              BoxShadow(
                                color: AppColors.primary.withValues(alpha: 0.3),
                                blurRadius: 16,
                                offset: const Offset(0, 4),
                              ),
                            ],
                          ),
                          child: (user.avatarUrl != null &&
                                  user.avatarUrl!.isNotEmpty)
                              ? null
                              : Center(
                                  child: Text(
                                    name.isNotEmpty
                                        ? name[0].toUpperCase()
                                        : 'U',
                                    style: const TextStyle(
                                      fontSize: 32,
                                      fontWeight: FontWeight.bold,
                                      color: Colors.white,
                                    ),
                                  ),
                                ),
                        ),
                        Positioned(
                          right: 0,
                          bottom: 0,
                          child: Container(
                            width: 26,
                            height: 26,
                            decoration: BoxDecoration(
                              color: AppColors.primary,
                              shape: BoxShape.circle,
                              border:
                                  Border.all(color: Colors.white, width: 2),
                            ),
                            child: const Icon(
                              Icons.edit_rounded,
                              size: 13,
                              color: Colors.white,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 14),
                  Text(
                    name,
                    style: const TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.bold,
                      color: AppColors.textPrimary,
                    ),
                    textAlign: TextAlign.center,
                  ),
                  const SizedBox(height: 4),
                  Text(
                    email,
                    style: const TextStyle(
                      color: AppColors.textSecondary,
                      fontSize: 12,
                    ),
                  ),
                  const SizedBox(height: 10),
                  Container(
                    padding: const EdgeInsets.symmetric(
                        horizontal: 12, vertical: 4),
                    decoration: BoxDecoration(
                      color: AppColors.primary.withValues(alpha: 0.15),
                      borderRadius: BorderRadius.circular(16),
                      border: Border.all(
                        color: AppColors.primaryLight.withValues(alpha: 0.4),
                      ),
                    ),
                    child: Text(
                      role,
                      style: const TextStyle(
                        color: AppColors.primaryLight,
                        fontWeight: FontWeight.bold,
                        fontSize: 11,
                      ),
                    ),
                  ),
                  const SizedBox(height: 14),
                  OutlinedButton.icon(
                    onPressed: () => _showEditProfileSheet(context, user),
                    icon: const Icon(Icons.edit_rounded, size: 15),
                    label: const Text(
                      'Edit Profil, Foto & Nomor',
                      style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700),
                    ),
                    style: OutlinedButton.styleFrom(
                      foregroundColor: AppColors.primary,
                      side: BorderSide(
                        color: AppColors.primary.withValues(alpha: 0.45),
                      ),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(14),
                      ),
                      padding: const EdgeInsets.symmetric(
                        horizontal: 16,
                        vertical: 8,
                      ),
                    ),
                  ),
                ],
              ),
            ),

            const SizedBox(height: 20),

            // Detail User Strip
            Container(
              padding: const EdgeInsets.all(18),
              decoration: BoxDecoration(
                color: AppColors.surface,
                borderRadius: BorderRadius.circular(18),
                border: Border.all(color: AppColors.borderSubtle),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Informasi Civitas Akademika',
                    style: TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.bold,
                      color: AppColors.textPrimary,
                    ),
                  ),
                  const SizedBox(height: 14),
                  _buildInfoRow(Icons.business_rounded, 'Unit / Fakultas', dept),
                  const Divider(height: 20),
                  _buildInfoRow(
                    Icons.phone_rounded,
                    'Nomor Kontak',
                    phone,
                    trailing: InkWell(
                      onTap: () => _showEditPhoneDialog(context, user),
                      borderRadius: BorderRadius.circular(10),
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 10,
                          vertical: 5,
                        ),
                        decoration: BoxDecoration(
                          color: AppColors.brandMint,
                          borderRadius: BorderRadius.circular(10),
                          border: Border.all(
                            color: AppColors.brandTeal.withValues(alpha: 0.35),
                          ),
                        ),
                        child: const Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Icon(
                              Icons.edit_rounded,
                              size: 13,
                              color: AppColors.brandTealDark,
                            ),
                            SizedBox(width: 4),
                            Text(
                              'Edit',
                              style: TextStyle(
                                fontSize: 11,
                                fontWeight: FontWeight.w800,
                                color: AppColors.brandTealDark,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                  const Divider(height: 20),
                  _buildInfoRow(
                    Icons.security_rounded,
                    'Tipe Otentikasi',
                    'Google OAuth • Supabase Auth (${user.roleLabel})',
                  ),
                ],
              ),
            ),

            const SizedBox(height: 16),

            // Modul GuildSpace (Akses Cepat 6 Fitur Terpadu)
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: AppColors.surface,
                borderRadius: BorderRadius.circular(18),
                border: Border.all(color: AppColors.borderSubtle),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Ekosistem & Modul GuildSpace',
                    style: TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.bold,
                      color: AppColors.textPrimary,
                    ),
                  ),
                  const SizedBox(height: 10),
                  _buildModuleTile(
                    context,
                    icon: Icons.groups_rounded,
                    title: 'Guild Hub (Komunitas & Agenda)',
                    subtitle: 'Kelola anggota, peran, dan agenda terhubung booking',
                    onTap: () => Navigator.of(context).push(
                      MaterialPageRoute(builder: (_) => const GuildHubScreen()),
                    ),
                  ),
                  _buildModuleTile(
                    context,
                    icon: Icons.forum_rounded,
                    title: 'Bot Discord',
                    subtitle: 'Atur webhook Discord notifikasi otomatis & log pengiriman',
                    onTap: () => Navigator.of(context).push(
                      MaterialPageRoute(builder: (_) => const IntegrationsScreen()),
                    ),
                  ),
                  if (user.isPengelola)
                    _buildModuleTile(
                      context,
                      icon: Icons.sync_rounded,
                      title: 'Sinkronisasi Jadwal SIAKAD / Sarpras',
                      subtitle: 'Kunci slot kuliah reguler agar anti-bentrok',
                      onTap: () => Navigator.of(context).push(
                        MaterialPageRoute(builder: (_) => const AcademicSyncScreen()),
                      ),
                    ),
                  if (user.isAdmin) ...[
                    StreamBuilder<int>(
                      stream: SupabaseService.pendingVerificationCountStream,
                      initialData: SupabaseService.pendingVerificationCount,
                      builder: (context, snapshot) {
                        final pendingCount = snapshot.data ?? 0;
                        return _buildModuleTile(
                          context,
                          icon: Icons.verified_user_rounded,
                          title: 'Verifikasi Akun & KTM/KTD UII',
                          subtitle:
                              'Tinjau foto KTM Mahasiswa & KTD Dosen UII',
                          badgeCount: pendingCount,
                          onTap: () async {
                            await Navigator.of(context).push(
                              MaterialPageRoute(
                                  builder: (_) =>
                                      const IdentityApprovalsScreen()),
                            );
                            await SupabaseService
                                .refreshPendingVerificationCount();
                          },
                        );
                      },
                    ),
                    _buildModuleTile(
                      context,
                      icon: Icons.assessment_rounded,
                      title: 'Dashboard Pengelola & Export Report',
                      subtitle: 'Utilisasi ruang, jam sibuk, no-show & export CSV/Excel',
                      onTap: () => Navigator.of(context).push(
                        MaterialPageRoute(builder: (_) => const AdminReportsScreen()),
                      ),
                    ),
                  ],
                ],
              ),
            ),

            const SizedBox(height: 20),

            // Informasi Keamanan Role Otomatis
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: AppColors.surface,
                borderRadius: BorderRadius.circular(18),
                border: Border.all(color: AppColors.borderSubtle),
              ),
              child: const Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Icon(Icons.verified_user_rounded,
                      size: 20, color: AppColors.brandTeal),
                  SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Hak Akses Terproteksi Supabase RLS',
                          style: TextStyle(
                            fontSize: 13,
                            fontWeight: FontWeight.bold,
                            color: AppColors.textPrimary,
                          ),
                        ),
                        SizedBox(height: 4),
                        Text(
                          'Role Anda ditetapkan otomatis oleh server Supabase berdasarkan domain Google atau tabel whitelist dan tidak dapat diubah dari sisi aplikasi.',
                          style: TextStyle(
                            fontSize: 11.5,
                            color: AppColors.textSecondary,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),

            const SizedBox(height: 24),

            // Logout Button
            OutlinedButton.icon(
              onPressed: () => _handleLogout(context),
              icon: const Icon(Icons.logout_rounded,
                  size: 18, color: AppColors.statusRejected),
              label: const Text(
                'Keluar dari Aplikasi',
                style: TextStyle(
                  color: AppColors.statusRejected,
                  fontWeight: FontWeight.bold,
                ),
              ),
              style: OutlinedButton.styleFrom(
                side: const BorderSide(color: AppColors.statusRejected),
                minimumSize: const Size(double.infinity, 48),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(14),
                ),
              ),
            ),
            const SizedBox(height: 28),
          ],
        ),
      ),
    );
  }

  Widget _buildModuleTile(
    BuildContext context, {
    required IconData icon,
    required String title,
    required String subtitle,
    required VoidCallback onTap,
    int badgeCount = 0,
  }) {
    return ListTile(
      dense: true,
      contentPadding: EdgeInsets.zero,
      leading: Container(
        padding: const EdgeInsets.all(8),
        decoration: BoxDecoration(
          color: AppColors.brandMint,
          borderRadius: BorderRadius.circular(10),
        ),
        child: Icon(icon, size: 18, color: AppColors.brandTealDark),
      ),
      title: Text(
        title,
        style: const TextStyle(
          fontSize: 12.5,
          fontWeight: FontWeight.w700,
          color: AppColors.textPrimary,
        ),
      ),
      subtitle: Text(
        subtitle,
        style: const TextStyle(fontSize: 11, color: AppColors.textMuted),
      ),
      trailing: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (badgeCount > 0)
            Container(
              margin: const EdgeInsets.only(right: 6),
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
              decoration: BoxDecoration(
                color: AppColors.statusRejected,
                borderRadius: BorderRadius.circular(999),
              ),
              child: Text(
                badgeCount > 99 ? '99+' : '$badgeCount',
                style: const TextStyle(
                  color: Colors.white,
                  fontSize: 11,
                  fontWeight: FontWeight.w800,
                ),
              ),
            ),
          const Icon(Icons.chevron_right_rounded, color: AppColors.textMuted),
        ],
      ),
      onTap: onTap,
    );
  }

  Widget _buildInfoRow(
    IconData icon,
    String label,
    String value, {
    Widget? trailing,
  }) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.center,
      children: [
        Icon(icon, size: 18, color: AppColors.textMuted),
        const SizedBox(width: 12),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                label,
                style: const TextStyle(
                  fontSize: 11,
                  color: AppColors.textMuted,
                ),
              ),
              const SizedBox(height: 2),
              Text(
                value,
                style: const TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w600,
                  color: AppColors.textPrimary,
                ),
              ),
            ],
          ),
        ),
        if (trailing != null) ...[
          const SizedBox(width: 8),
          trailing,
        ],
      ],
    );
  }
}
