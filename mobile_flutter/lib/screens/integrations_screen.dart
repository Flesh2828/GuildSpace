import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import '../models/integration_model.dart';
import '../services/supabase_service.dart';
import '../theme/app_theme.dart';
import '../utils/date_formatter.dart';
import '../widgets/glass_surface.dart';

class IntegrationsScreen extends StatefulWidget {
  const IntegrationsScreen({super.key});

  @override
  State<IntegrationsScreen> createState() => _IntegrationsScreenState();
}

class _IntegrationsScreenState extends State<IntegrationsScreen> {
  List<IntegrationWebhookModel> _configs = [];
  List<ExternalNotificationLogModel> _logs = [];
  String? _testingId;

  @override
  void initState() {
    super.initState();
    _refresh();
    _syncFromRemote();
  }

  Future<void> _syncFromRemote() async {
    await SupabaseService.syncExtrasFromSupabase();
    if (!mounted) return;
    _refresh();
  }

  void _refresh() {
    setState(() {
      _configs = SupabaseService.cachedIntegrations
          .where((c) => c.channel.toUpperCase() == 'DISCORD')
          .toList();
      _logs = SupabaseService.cachedExternalLogs
          .where((l) => l.channel.toUpperCase() == 'DISCORD')
          .toList();
    });
  }

  Future<void> _testSend(IntegrationWebhookModel cfg) async {
    setState(() => _testingId = cfg.id);
    try {
      final res = await SupabaseService.dispatchExternalNotification(
        eventType: 'GUILD_AGENDA',
        title: 'Uji Koneksi Bot Discord GuildSpace',
        message:
            'Halo ${cfg.targetGroup}! Notifikasi jadwal, persetujuan ruang, dan anti ghost-booking 15m aktif.',
        channelFilter: 'DISCORD',
        forceTest: true,
        overrideConfig: cfg,
      );
      if (!mounted) return;
      _refresh();

      final Color bgColor = res.status == 'SENT'
          ? AppColors.statusAvailable
          : res.status == 'FAILED'
              ? Colors.red.shade700
              : Colors.orange.shade700;

      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            res.note ??
                'Status ${res.status}: pesan uji ke Discord (${cfg.targetGroup}).',
          ),
          backgroundColor: bgColor,
        ),
      );
    } finally {
      if (mounted) {
        setState(() => _testingId = null);
      }
    }
  }

  void _editConfigDialog(IntegrationWebhookModel cfg) {
    final groupCtrl = TextEditingController(text: cfg.targetGroup);
    final urlCtrl = TextEditingController(text: cfg.webhookUrl);

    showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: Colors.white,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        title: Text(
          'Edit Bot Discord',
          style: GoogleFonts.plusJakartaSans(
              fontWeight: FontWeight.w800, fontSize: 15),
        ),
        content: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(
                controller: groupCtrl,
                decoration: const InputDecoration(
                  labelText: 'Nama Channel Discord',
                  hintText: '#pengumuman-ruang-guildspace',
                ),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: urlCtrl,
                decoration: const InputDecoration(
                  labelText: 'Discord Webhook URL',
                  hintText: 'https://discord.com/api/webhooks/...',
                ),
              ),
            ],
          ),
        ),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(ctx), child: const Text('Batal')),
          ElevatedButton(
            onPressed: () {
              SupabaseService.saveIntegration(
                cfg.copyWith(
                  targetGroup: groupCtrl.text.trim(),
                  webhookUrl: urlCtrl.text.trim(),
                ),
              );
              Navigator.pop(ctx);
              _refresh();
              ScaffoldMessenger.of(context).showSnackBar(
                const SnackBar(
                  content: Text(
                      'Konfigurasi Bot Discord disimpan & disinkronkan ke Supabase.'),
                  backgroundColor: AppColors.brandTeal,
                ),
              );
            },
            child: const Text('Simpan'),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.canvasMeshStart,
      appBar: AppBar(
        title: Text(
          'Bot Discord',
          style: GoogleFonts.plusJakartaSans(
              fontWeight: FontWeight.w800, fontSize: 16),
        ),
        actions: [
          IconButton(
            tooltip: 'Sinkronkan dari Supabase',
            onPressed: _syncFromRemote,
            icon: const Icon(Icons.sync_rounded),
          ),
        ],
      ),
      body: MeshCanvasBackground(
        child: RefreshIndicator(
          onRefresh: _syncFromRemote,
          child: SingleChildScrollView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 32),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                ..._configs.map((cfg) {
                  final isTesting = _testingId == cfg.id;
                  return Padding(
                    padding: const EdgeInsets.only(bottom: 12),
                    child: GlassCard(
                      padding: const EdgeInsets.all(16),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              const Icon(
                                Icons.forum_rounded,
                                color: Colors.indigo,
                              ),
                              const SizedBox(width: 8),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      cfg.label,
                                      style: const TextStyle(
                                        fontSize: 13,
                                        fontWeight: FontWeight.w800,
                                        color: AppColors.textPrimary,
                                      ),
                                    ),
                                    Text(
                                      cfg.targetGroup,
                                      style: const TextStyle(
                                        fontSize: 11,
                                        color: AppColors.textSecondary,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              Switch(
                                value: cfg.enabled,
                                activeThumbColor: AppColors.brandTeal,
                                onChanged: (val) {
                                  SupabaseService.saveIntegration(
                                      cfg.copyWith(enabled: val));
                                  _refresh();
                                },
                              ),
                            ],
                          ),
                          const SizedBox(height: 6),
                          Text(
                            cfg.webhookUrl,
                            style: GoogleFonts.jetBrainsMono(
                                fontSize: 10, color: AppColors.textMuted),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                          ),
                          const SizedBox(height: 10),
                          Row(
                            children: [
                              Expanded(
                                child: OutlinedButton(
                                  onPressed: () => _editConfigDialog(cfg),
                                  child: const Text('Ubah Webhook',
                                      style: TextStyle(fontSize: 11.5)),
                                ),
                              ),
                              const SizedBox(width: 8),
                              Expanded(
                                child: ElevatedButton.icon(
                                  onPressed:
                                      isTesting ? null : () => _testSend(cfg),
                                  icon: isTesting
                                      ? const SizedBox(
                                          width: 13,
                                          height: 13,
                                          child: CircularProgressIndicator(
                                              strokeWidth: 2,
                                              color: Colors.white),
                                        )
                                      : const Icon(Icons.send_rounded,
                                          size: 14),
                                  label: Text(
                                    isTesting ? 'Mengirim...' : 'Uji Kirim',
                                    style: const TextStyle(fontSize: 11.5),
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                  );
                }),
                const SizedBox(height: 8),
                Text(
                  'Log Pengiriman Notifikasi Discord (${_logs.length})',
                  style: GoogleFonts.plusJakartaSans(
                    fontSize: 13,
                    fontWeight: FontWeight.w800,
                    color: AppColors.textPrimary,
                  ),
                ),
                const SizedBox(height: 8),
                ..._logs.take(12).map((log) {
                  final statusColor = log.status == 'SENT'
                      ? AppColors.statusAvailable
                      : log.status == 'FAILED'
                          ? Colors.red.shade700
                          : Colors.orange.shade700;
                  return Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: GlassCard(
                      padding: const EdgeInsets.all(12),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Container(
                                padding: const EdgeInsets.symmetric(
                                    horizontal: 6, vertical: 2),
                                decoration: BoxDecoration(
                                  color: Colors.indigo.withValues(alpha: 0.12),
                                  borderRadius: BorderRadius.circular(6),
                                ),
                                child: const Text(
                                  'DISCORD',
                                  style: TextStyle(
                                    fontSize: 9.5,
                                    fontWeight: FontWeight.w800,
                                    color: Colors.indigo,
                                  ),
                                ),
                              ),
                              const SizedBox(width: 6),
                              Expanded(
                                child: Text(
                                  log.title,
                                  style: const TextStyle(
                                    fontSize: 11.5,
                                    fontWeight: FontWeight.w700,
                                    color: AppColors.textPrimary,
                                  ),
                                  overflow: TextOverflow.ellipsis,
                                ),
                              ),
                              Container(
                                padding: const EdgeInsets.symmetric(
                                    horizontal: 6, vertical: 2),
                                decoration: BoxDecoration(
                                  color: statusColor.withValues(alpha: 0.12),
                                  borderRadius: BorderRadius.circular(6),
                                ),
                                child: Text(
                                  log.status,
                                  style: TextStyle(
                                    fontSize: 9,
                                    fontWeight: FontWeight.w800,
                                    color: statusColor,
                                  ),
                                ),
                              ),
                              const SizedBox(width: 6),
                              Text(
                                DateFormatterIndo.formatTime(log.createdAt),
                                style: GoogleFonts.jetBrainsMono(
                                    fontSize: 10, color: AppColors.textMuted),
                              ),
                            ],
                          ),
                          const SizedBox(height: 6),
                          Text(
                            log.payloadPreview,
                            style: GoogleFonts.jetBrainsMono(
                              fontSize: 10,
                              color: AppColors.textSecondary,
                            ),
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
      ),
    );
  }
}
