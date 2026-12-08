import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:google_fonts/google_fonts.dart';
import '../services/supabase_service.dart';
import '../theme/app_theme.dart';
import '../utils/date_formatter.dart';

enum _ScannerMode { camera, manual }

class AdminQrScannerScreen extends StatefulWidget {
  const AdminQrScannerScreen({super.key});

  @override
  State<AdminQrScannerScreen> createState() => _AdminQrScannerScreenState();
}

class _AdminQrScannerScreenState extends State<AdminQrScannerScreen> {
  static const MethodChannel _qrChannel =
      MethodChannel('com.guildspace.app/qr_scanner');

  _ScannerMode _mode = _ScannerMode.camera;
  final TextEditingController _codeController = TextEditingController();
  bool _isScanning = false;
  bool _isVerifying = false;
  String? _cameraError;
  AdminQrVerifyResult? _result;

  @override
  void dispose() {
    _codeController.dispose();
    super.dispose();
  }

  Future<void> _startNativeCameraScan() async {
    if (_isScanning || _isVerifying) return;
    setState(() {
      _isScanning = true;
      _cameraError = null;
    });

    try {
      final raw = await _qrChannel.invokeMethod<String>('scanQr');
      if (!mounted) return;
      if (raw == null || raw.trim().isEmpty) {
        setState(() => _isScanning = false);
        return;
      }

      setState(() {
        _isScanning = false;
        _isVerifying = true;
      });
      final verifyRes = await SupabaseService.verifyAdminQrScan(raw);
      if (!mounted) return;
      setState(() {
        _isVerifying = false;
        _result = verifyRes;
      });
    } on MissingPluginException {
      if (!mounted) return;
      setState(() {
        _isScanning = false;
        _cameraError =
            'Scanner kamera native hanya tersedia di perangkat Android dengan Google Play Services. Gunakan mode "Input Kode / ID" di bawah ini.';
      });
    } on PlatformException catch (e) {
      if (!mounted) return;
      setState(() {
        _isScanning = false;
        _cameraError = e.message?.trim().isNotEmpty == true
            ? e.message!
            : 'Kamera QR scanner tidak tersedia di perangkat ini. Silakan gunakan mode "Input Kode / ID".';
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _isScanning = false;
        _cameraError =
            'Gagal membuka kamera QR scanner. Silakan gunakan mode "Input Kode / ID".';
      });
    }
  }

  Future<void> _submitManualCode() async {
    final text = _codeController.text.trim();
    if (text.isEmpty || _isVerifying) return;

    FocusScope.of(context).unfocus();
    setState(() {
      _isVerifying = true;
      _cameraError = null;
    });

    final verifyRes = await SupabaseService.verifyAdminQrScan(text);
    if (!mounted) return;
    setState(() {
      _isVerifying = false;
      _result = verifyRes;
    });
  }

  Future<void> _pasteFromClipboard() async {
    final data = await Clipboard.getData(Clipboard.kTextPlain);
    final text = data?.text?.trim() ?? '';
    if (text.isNotEmpty && mounted) {
      setState(() => _codeController.text = text);
    }
  }

  void _resetForNextScan() {
    setState(() {
      _result = null;
      _cameraError = null;
      _codeController.clear();
    });
  }

  @override
  Widget build(BuildContext context) {
    if (!SupabaseService.currentUser.isAdmin) {
      return Scaffold(
        backgroundColor: AppColors.background,
        appBar: AppBar(
          title: const Text('Scan QR Pemesan'),
          backgroundColor: AppColors.surface,
          foregroundColor: AppColors.textPrimary,
          elevation: 0,
        ),
        body: const Center(
          child: Padding(
            padding: EdgeInsets.all(24),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Icon(Icons.gpp_bad_rounded,
                    size: 56, color: AppColors.statusRejected),
                SizedBox(height: 16),
                Text(
                  'Akses Khusus Admin Sarpras',
                  style: TextStyle(
                    fontSize: 18,
                    fontWeight: FontWeight.bold,
                    color: AppColors.textPrimary,
                  ),
                ),
                SizedBox(height: 8),
                Text(
                  'Halaman Scan & Verifikasi QR Reservasi hanya dapat diakses oleh akun Admin Sarpras.',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontSize: 13,
                    color: AppColors.textSecondary,
                  ),
                ),
              ],
            ),
          ),
        ),
      );
    }

    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        title: Text(
          'Scan QR Pemesan',
          style: GoogleFonts.plusJakartaSans(
            fontWeight: FontWeight.w800,
            fontSize: 17,
            color: AppColors.textPrimary,
          ),
        ),
        backgroundColor: AppColors.surface,
        foregroundColor: AppColors.textPrimary,
        elevation: 0,
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            // Header Banner
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: AppColors.surface,
                borderRadius: BorderRadius.circular(20),
                border: Border.all(color: AppColors.border),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    padding:
                        const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                    decoration: BoxDecoration(
                      color: AppColors.brandEmeraldMint,
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: Text(
                      'ADMIN QR VERIFIER • MAHASISWA & DOSEN',
                      style: GoogleFonts.plusJakartaSans(
                        fontSize: 10,
                        fontWeight: FontWeight.w800,
                        color: AppColors.statusInUseText,
                        letterSpacing: 0.4,
                      ),
                    ),
                  ),
                  const SizedBox(height: 10),
                  Text(
                    'Verifikasi & Setujui Reservasi Otomatis',
                    style: GoogleFonts.plusJakartaSans(
                      fontSize: 16,
                      fontWeight: FontWeight.w800,
                      color: AppColors.textPrimary,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    'Arahkan kamera ke QR Bukti Reservasi milik Mahasiswa atau Dosen. Jika bukti valid dan tidak bentrok, reservasi langsung disetujui otomatis.',
                    style: GoogleFonts.plusJakartaSans(
                      fontSize: 12,
                      color: AppColors.textSecondary,
                      height: 1.45,
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 16),

            if (_result != null)
              _buildResultView(_result!)
            else ...[
              // Mode Switcher
              Container(
                padding: const EdgeInsets.all(5),
                decoration: BoxDecoration(
                  color: AppColors.surface,
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: AppColors.border),
                ),
                child: Row(
                  children: [
                    Expanded(
                      child: _buildModeTab(
                        label: 'Kamera QR',
                        icon: Icons.qr_code_scanner_rounded,
                        selected: _mode == _ScannerMode.camera,
                        onTap: () => setState(() => _mode = _ScannerMode.camera),
                      ),
                    ),
                    const SizedBox(width: 6),
                    Expanded(
                      child: _buildModeTab(
                        label: 'Input Kode / ID',
                        icon: Icons.keyboard_alt_outlined,
                        selected: _mode == _ScannerMode.manual,
                        onTap: () => setState(() => _mode = _ScannerMode.manual),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),

              if (_mode == _ScannerMode.camera)
                _buildCameraModeCard()
              else
                _buildManualModeCard(),
            ],
          ],
        ),
      ),
    );
  }

  Widget _buildModeTab({
    required String label,
    required IconData icon,
    required bool selected,
    required VoidCallback onTap,
  }) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(12),
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 10),
        decoration: BoxDecoration(
          gradient: selected ? AppColors.brandGradient : null,
          borderRadius: BorderRadius.circular(12),
        ),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(
              icon,
              size: 16,
              color: selected ? Colors.white : AppColors.textSecondary,
            ),
            const SizedBox(width: 6),
            Flexible(
              child: Text(
                label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: GoogleFonts.plusJakartaSans(
                  fontSize: 12,
                  fontWeight: FontWeight.w800,
                  color: selected ? Colors.white : AppColors.textSecondary,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildCameraModeCard() {
    return Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(22),
        border: Border.all(color: AppColors.border),
      ),
      child: Column(
        children: [
          Container(
            width: 160,
            height: 160,
            decoration: BoxDecoration(
              color: const Color(0xFF0F172A),
              borderRadius: BorderRadius.circular(24),
              border: Border.all(
                color: AppColors.brandEmerald.withValues(alpha: 0.7),
                width: 2.5,
              ),
            ),
            child: Center(
              child: _isVerifying || _isScanning
                  ? const CircularProgressIndicator(
                      color: AppColors.brandEmeraldLight,
                    )
                  : const Icon(
                      Icons.qr_code_scanner_rounded,
                      size: 72,
                      color: AppColors.brandEmeraldLight,
                    ),
            ),
          ),
          const SizedBox(height: 16),
          Text(
            _isVerifying
                ? 'Memverifikasi bukti QR ke database...'
                : _isScanning
                    ? 'Membuka kamera QR scanner...'
                    : 'Siap Memindai QR Mahasiswa & Dosen',
            style: GoogleFonts.plusJakartaSans(
              fontSize: 14,
              fontWeight: FontWeight.w800,
              color: AppColors.textPrimary,
            ),
            textAlign: TextAlign.center,
          ),
          const SizedBox(height: 6),
          Text(
            'Mendukung format QR terbaru (GS2|...) maupun Smart QR Pass dinamis dari Web & Aplikasi Mobile.',
            style: GoogleFonts.plusJakartaSans(
              fontSize: 12,
              color: AppColors.textSecondary,
            ),
            textAlign: TextAlign.center,
          ),
          const SizedBox(height: 18),
          ElevatedButton.icon(
            onPressed: (_isScanning || _isVerifying) ? null : _startNativeCameraScan,
            icon: const Icon(Icons.camera_alt_rounded, size: 18),
            label: Text(
              _isVerifying ? 'Memverifikasi...' : 'Buka Kamera Scan QR',
              style: GoogleFonts.plusJakartaSans(fontWeight: FontWeight.w800),
            ),
            style: ElevatedButton.styleFrom(
              backgroundColor: AppColors.brandIndigo,
              foregroundColor: Colors.white,
              minimumSize: const Size(double.infinity, 48),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(14),
              ),
            ),
          ),
          if (_cameraError != null) ...[
            const SizedBox(height: 14),
            Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: AppColors.statusPendingBg,
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: AppColors.statusPendingBorder),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    _cameraError!,
                    style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                      color: AppColors.statusPendingText,
                    ),
                  ),
                  const SizedBox(height: 10),
                  OutlinedButton.icon(
                    onPressed: () => setState(() => _mode = _ScannerMode.manual),
                    icon: const Icon(Icons.keyboard_alt_outlined, size: 16),
                    label: const Text('Buka Input Kode / ID'),
                    style: OutlinedButton.styleFrom(
                      foregroundColor: AppColors.statusPendingText,
                      side: const BorderSide(color: AppColors.statusPending),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _buildManualModeCard() {
    return Container(
      padding: const EdgeInsets.all(18),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(22),
        border: Border.all(color: AppColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  'Kode QR (GS2|...) atau ID Reservasi',
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: GoogleFonts.plusJakartaSans(
                    fontSize: 13,
                    fontWeight: FontWeight.w800,
                    color: AppColors.textPrimary,
                  ),
                ),
              ),
              const SizedBox(width: 8),
              TextButton.icon(
                onPressed: _pasteFromClipboard,
                style: TextButton.styleFrom(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                  minimumSize: Size.zero,
                  tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                ),
                icon: const Icon(Icons.content_paste_rounded, size: 15),
                label: const Text('Tempel', style: TextStyle(fontSize: 12)),
              ),
            ],
          ),
          const SizedBox(height: 6),
          TextField(
            controller: _codeController,
            style: const TextStyle(
              fontFamily: 'monospace',
              fontSize: 12.5,
              color: AppColors.textPrimary,
            ),
            decoration: InputDecoration(
              hintText: 'Contoh: GS2|GS-101|room-lab-ai|GS-PROOF-... atau GS-101',
              filled: true,
              fillColor: AppColors.surfaceVariant,
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(14),
                borderSide: const BorderSide(color: AppColors.border),
              ),
            ),
            minLines: 1,
            maxLines: 3,
          ),
          const SizedBox(height: 8),
          const Text(
            'Cocok digunakan saat verifikasi cepat menggunakan kode bukti yang disalin pemesan atau nomor ID reservasi.',
            style: TextStyle(fontSize: 11, color: AppColors.textMuted),
          ),
          const SizedBox(height: 16),
          ElevatedButton.icon(
            onPressed: _isVerifying ? null : _submitManualCode,
            icon: _isVerifying
                ? const SizedBox(
                    width: 16,
                    height: 16,
                    child: CircularProgressIndicator(
                      strokeWidth: 2,
                      color: Colors.white,
                    ),
                  )
                : const Icon(Icons.verified_rounded, size: 18),
            label: Text(
              _isVerifying ? 'Memverifikasi...' : 'Verifikasi & Setujui',
              style: GoogleFonts.plusJakartaSans(fontWeight: FontWeight.w800),
            ),
            style: ElevatedButton.styleFrom(
              backgroundColor: AppColors.statusAvailable,
              foregroundColor: Colors.white,
              minimumSize: const Size(double.infinity, 48),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(14),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildResultView(AdminQrVerifyResult res) {
    final isSuccess = res.success;
    final bannerTitle = res.action == 'APPROVED'
        ? 'RESERVASI DISETUJUI & TERVERIFIKASI ADMIN'
        : res.action == 'CHECKED_IN'
            ? 'CHECK-IN TERVERIFIKASI — RUANGAN AKTIF'
            : res.action == 'ALREADY_VERIFIED'
                ? 'RESERVASI SUDAH TERVERIFIKASI ADMIN'
                : 'VERIFIKASI QR GAGAL';

    final r = res.reservation;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Container(
          padding: const EdgeInsets.all(20),
          decoration: BoxDecoration(
            color: isSuccess
                ? AppColors.statusAvailableBg
                : AppColors.statusRejectedBg,
            borderRadius: BorderRadius.circular(22),
            border: Border.all(
              color: isSuccess
                  ? AppColors.statusAvailable
                  : AppColors.statusRejected,
              width: 1.5,
            ),
          ),
          child: Column(
            children: [
              Icon(
                isSuccess ? Icons.check_circle_rounded : Icons.cancel_rounded,
                size: 48,
                color: isSuccess
                    ? AppColors.statusAvailable
                    : AppColors.statusRejected,
              ),
              const SizedBox(height: 10),
              Text(
                bannerTitle,
                textAlign: TextAlign.center,
                style: GoogleFonts.plusJakartaSans(
                  fontSize: 12,
                  fontWeight: FontWeight.w900,
                  color: isSuccess
                      ? AppColors.statusAvailableText
                      : AppColors.statusRejectedText,
                  letterSpacing: 0.4,
                ),
              ),
              const SizedBox(height: 6),
              Text(
                res.message,
                textAlign: TextAlign.center,
                style: GoogleFonts.plusJakartaSans(
                  fontSize: 13,
                  fontWeight: FontWeight.w600,
                  color: isSuccess
                      ? AppColors.statusAvailableText
                      : AppColors.statusRejectedText,
                ),
              ),
            ],
          ),
        ),
        if (r != null) ...[
          const SizedBox(height: 14),
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: AppColors.surface,
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: AppColors.border),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Container(
                      padding: const EdgeInsets.symmetric(
                          horizontal: 8, vertical: 4),
                      decoration: BoxDecoration(
                        color: AppColors.brandEmeraldMint,
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: Text(
                        r.id,
                        style: const TextStyle(
                          fontFamily: 'monospace',
                          fontSize: 12,
                          fontWeight: FontWeight.w800,
                          color: AppColors.statusInUseText,
                        ),
                      ),
                    ),
                    const Spacer(),
                    if (res.requesterRoleLabel != null)
                      Container(
                        padding: const EdgeInsets.symmetric(
                            horizontal: 8, vertical: 3),
                        decoration: BoxDecoration(
                          color: AppColors.surfaceVariant,
                          borderRadius: BorderRadius.circular(999),
                        ),
                        child: Text(
                          res.requesterRoleLabel!,
                          style: const TextStyle(
                            fontSize: 10.5,
                            fontWeight: FontWeight.w700,
                            color: AppColors.textSecondary,
                          ),
                        ),
                      ),
                    const SizedBox(width: 6),
                    Container(
                      padding: const EdgeInsets.symmetric(
                          horizontal: 8, vertical: 3),
                      decoration: BoxDecoration(
                        color: r.status.toUpperCase() == 'IN_USE'
                            ? AppColors.statusInUse
                            : r.status.toUpperCase() == 'APPROVED'
                                ? AppColors.statusAvailableBg
                                : AppColors.statusPendingBg,
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: Text(
                        r.status.toUpperCase(),
                        style: TextStyle(
                          fontSize: 10.5,
                          fontWeight: FontWeight.w800,
                          color: r.status.toUpperCase() == 'IN_USE'
                              ? Colors.white
                              : r.status.toUpperCase() == 'APPROVED'
                                  ? AppColors.statusAvailableText
                                  : AppColors.statusPendingText,
                        ),
                      ),
                    ),
                  ],
                ),
                const Divider(height: 20),
                _detailRow('Pemesan', r.userName),
                _detailRow('Unit / Lembaga', r.organization),
                _detailRow('Ruangan', res.roomName ?? r.roomDisplayName),
                _detailRow('Kegiatan', r.purpose),
                _detailRow(
                  'Jadwal',
                  '${DateFormatterIndo.formatDateTime(r.startTime)} - ${DateFormatterIndo.formatTime(r.endTime)} WIB',
                ),
                _detailRow('Peserta', '${r.participantCount} Orang'),
              ],
            ),
          ),
        ],
        const SizedBox(height: 18),
        Row(
          children: [
            Expanded(
              child: ElevatedButton.icon(
                onPressed: _resetForNextScan,
                icon: const Icon(Icons.qr_code_scanner_rounded, size: 18),
                label: const Text('Scan QR Berikutnya'),
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppColors.brandIndigo,
                  foregroundColor: Colors.white,
                  padding: const EdgeInsets.symmetric(vertical: 14),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(14),
                  ),
                ),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: OutlinedButton(
                onPressed: () => Navigator.of(context).pop(true),
                style: OutlinedButton.styleFrom(
                  foregroundColor: AppColors.textPrimary,
                  side: const BorderSide(color: AppColors.borderSubtle),
                  padding: const EdgeInsets.symmetric(vertical: 14),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(14),
                  ),
                ),
                child: const Text('Selesai / Tutup'),
              ),
            ),
          ],
        ),
      ],
    );
  }

  Widget _detailRow(String label, String value) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 104,
            child: Text(
              label,
              style: const TextStyle(
                fontSize: 11.5,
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
