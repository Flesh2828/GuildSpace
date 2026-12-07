import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import '../config/uii_directory.dart';
import '../models/user_model.dart';
import '../services/supabase_service.dart';
import '../theme/app_theme.dart';
import '../widgets/glass_surface.dart';

class IdentityApprovalsScreen extends StatefulWidget {
  const IdentityApprovalsScreen({super.key});

  @override
  State<IdentityApprovalsScreen> createState() =>
      _IdentityApprovalsScreenState();
}

class _IdentityApprovalsScreenState extends State<IdentityApprovalsScreen> {
  List<UserModel> _requests = [];
  bool _isLoading = true;
  String _filter = 'PENDING'; // PENDING, APPROVED, REJECTED, ALL
  String? _busyUserId;

  @override
  void initState() {
    super.initState();
    _loadRequests();
  }

  Future<void> _loadRequests() async {
    setState(() => _isLoading = true);
    try {
      final list = await SupabaseService.getVerificationRequests();
      if (mounted) {
        setState(() {
          _requests = list;
          _isLoading = false;
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() => _isLoading = false);
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('Gagal memuat antrean verifikasi: $e'),
            backgroundColor: AppColors.statusRejected,
          ),
        );
      }
    }
  }

  Future<void> _handleApprove(UserModel user) async {
    setState(() => _busyUserId = user.id);
    try {
      await SupabaseService.reviewIdentityVerification(
        targetUserId: user.id,
        decision: 'APPROVED',
      );
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text('Akun ${user.name} resmi diverifikasi sebagai civitas UII!'),
          backgroundColor: AppColors.statusAvailable,
        ),
      );
      await _loadRequests();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text('Gagal menyetujui: $e'),
          backgroundColor: AppColors.statusRejected,
        ),
      );
    } finally {
      if (mounted) setState(() => _busyUserId = null);
    }
  }

  Future<void> _handleReject(UserModel user) async {
    final reasonCtrl = TextEditingController(
      text: 'Foto KTM/KTD buram atau identitas UII tidak terbaca. Mohon unggah ulang.',
    );

    final confirm = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: Colors.white,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        title: Text(
          'Tolak Verifikasi ${user.name}?',
          style: const TextStyle(
            fontWeight: FontWeight.w800,
            fontSize: 15,
            color: AppColors.statusRejected,
          ),
        ),
        content: TextField(
          controller: reasonCtrl,
          maxLines: 3,
          decoration: const InputDecoration(
            labelText: 'Alasan Penolakan *',
          ),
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
            child: const Text('Tolak Pengajuan'),
          ),
        ],
      ),
    );

    if (confirm != true) return;
    setState(() => _busyUserId = user.id);
    try {
      await SupabaseService.reviewIdentityVerification(
        targetUserId: user.id,
        decision: 'REJECTED',
        rejectionReason: reasonCtrl.text.trim(),
      );
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Pengajuan dikembalikan ke pengguna untuk diperbaiki.'),
          backgroundColor: AppColors.statusPending,
        ),
      );
      await _loadRequests();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text('Gagal menolak: $e'),
          backgroundColor: AppColors.statusRejected,
        ),
      );
    } finally {
      if (mounted) setState(() => _busyUserId = null);
    }
  }

  void _openFullImage(UserModel user) {
    if (user.idCardUrl == null || user.idCardUrl!.isEmpty) return;
    showDialog<void>(
      context: context,
      builder: (ctx) => Dialog(
        backgroundColor: Colors.black87,
        insetPadding: const EdgeInsets.all(14),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 12, 8, 8),
              child: Row(
                children: [
                  Expanded(
                    child: Text(
                      '${user.idCardType ?? 'KTM/KTD'} • ${user.name} (${user.nimNip ?? '-'})',
                      style: const TextStyle(
                        color: Colors.white,
                        fontWeight: FontWeight.w700,
                        fontSize: 13,
                      ),
                    ),
                  ),
                  IconButton(
                    onPressed: () => Navigator.pop(ctx),
                    icon: const Icon(Icons.close, color: Colors.white),
                  ),
                ],
              ),
            ),
            SizedBox(
              height: MediaQuery.of(ctx).size.height * 0.65,
              child: InteractiveViewer(
                child: Image.network(
                  user.idCardUrl!,
                  fit: BoxFit.contain,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final filtered = _requests.where((u) {
      if (_filter == 'ALL') return true;
      return u.verificationStatus == _filter;
    }).toList();

    return Scaffold(
      backgroundColor: AppColors.canvasMeshStart,
      appBar: AppBar(
        title: Text(
          'Verifikasi Akun & KTM/KTD UII',
          style: GoogleFonts.plusJakartaSans(
            fontWeight: FontWeight.w800,
            fontSize: 15,
          ),
        ),
        actions: [
          IconButton(
            onPressed: _loadRequests,
            icon: const Icon(Icons.refresh_rounded),
          ),
        ],
      ),
      body: MeshCanvasBackground(
        child: Column(
          children: [
            SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.fromLTRB(16, 10, 16, 8),
              child: Row(
                children: [
                  _chip('PENDING', 'Menunggu'),
                  const SizedBox(width: 8),
                  _chip('APPROVED', 'Terverifikasi'),
                  const SizedBox(width: 8),
                  _chip('REJECTED', 'Ditolak'),
                  const SizedBox(width: 8),
                  _chip('ALL', 'Semua'),
                ],
              ),
            ),
            Expanded(
              child: _isLoading
                  ? const Center(
                      child:
                          CircularProgressIndicator(color: AppColors.brandTeal),
                    )
                  : RefreshIndicator(
                      onRefresh: _loadRequests,
                      child: filtered.isEmpty
                          ? ListView(
                              children: const [
                                SizedBox(height: 80),
                                Center(
                                  child: Text(
                                    'Tidak ada pengajuan verifikasi di tab ini.',
                                    style: TextStyle(
                                      fontSize: 13,
                                      color: AppColors.textSecondary,
                                    ),
                                  ),
                                ),
                              ],
                            )
                          : ListView.builder(
                              padding: const EdgeInsets.fromLTRB(16, 6, 16, 28),
                              itemCount: filtered.length,
                              itemBuilder: (ctx, idx) =>
                                  _buildApplicantCard(filtered[idx]),
                            ),
                    ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _chip(String key, String label) {
    final count = key == 'ALL'
        ? _requests.length
        : _requests.where((u) => u.verificationStatus == key).length;
    final selected = _filter == key;
    return ChoiceChip(
      label: Text('$label ($count)'),
      selected: selected,
      onSelected: (_) => setState(() => _filter = key),
    );
  }

  Widget _buildApplicantCard(UserModel u) {
    final reqRole = u.requestedRole ?? u.role;
    final emailInfo = UiiDirectory.classifyEmail(u.email);
    final isBusy = _busyUserId == u.id;

    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: GlassCard(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                CircleAvatar(
                  radius: 20,
                  backgroundColor: AppColors.brandIndigo,
                  child: Text(
                    u.name.isNotEmpty ? u.name[0].toUpperCase() : 'U',
                    style: const TextStyle(
                      color: Colors.white,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        u.name,
                        style: const TextStyle(
                          fontSize: 13.5,
                          fontWeight: FontWeight.w800,
                          color: AppColors.textPrimary,
                        ),
                      ),
                      Text(
                        u.email,
                        style: const TextStyle(
                          fontSize: 11,
                          color: AppColors.textSecondary,
                        ),
                      ),
                    ],
                  ),
                ),
                Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                  decoration: BoxDecoration(
                    color: AppColors.brandMint,
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: Text(
                    u.verificationStatus,
                    style: const TextStyle(
                      fontSize: 10,
                      fontWeight: FontWeight.w800,
                      color: AppColors.brandTealDark,
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 10),
            Text(
              'Peran: ${reqRole == 'DOSEN' ? 'Dosen' : 'Mahasiswa'} • NIM/NIDN: ${u.nimNip ?? '-'}',
              style: const TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w700,
                color: AppColors.textPrimary,
              ),
            ),
            const SizedBox(height: 2),
            Text(
              '${u.studyProgram ?? '-'} (${u.faculty ?? '-'})',
              style: const TextStyle(
                fontSize: 11.5,
                color: AppColors.textSecondary,
              ),
            ),
            const SizedBox(height: 2),
            Text(
              emailInfo.label,
              style: TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.w700,
                color: emailInfo.isOfficial
                    ? AppColors.statusAvailable
                    : AppColors.statusPending,
              ),
            ),
            if (u.idCardUrl != null && u.idCardUrl!.isNotEmpty) ...[
              const SizedBox(height: 10),
              InkWell(
                onTap: () => _openFullImage(u),
                borderRadius: BorderRadius.circular(12),
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(12),
                  child: Image.network(
                    u.idCardUrl!,
                    height: 150,
                    width: double.infinity,
                    fit: BoxFit.contain,
                    errorBuilder: (_, __, ___) => const Padding(
                      padding: EdgeInsets.all(12),
                      child: Text('Gagal memuat foto kartu.'),
                    ),
                  ),
                ),
              ),
            ],
            if (u.verificationStatus == 'PENDING' ||
                u.verificationStatus == 'REJECTED') ...[
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(
                    child: ElevatedButton.icon(
                      onPressed: isBusy ? null : () => _handleApprove(u),
                      style: ElevatedButton.styleFrom(
                        backgroundColor: AppColors.statusAvailable,
                      ),
                      icon: const Icon(Icons.check_circle_outline, size: 17),
                      label: const Text('Setujui'),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: OutlinedButton.icon(
                      onPressed: isBusy ? null : () => _handleReject(u),
                      style: OutlinedButton.styleFrom(
                        foregroundColor: AppColors.statusRejected,
                        side: const BorderSide(color: AppColors.statusRejected),
                      ),
                      icon: const Icon(Icons.cancel_outlined, size: 17),
                      label: const Text('Tolak'),
                    ),
                  ),
                ],
              ),
            ],
          ],
        ),
      ),
    );
  }
}
