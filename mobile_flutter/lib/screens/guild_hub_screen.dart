import 'dart:async';
import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import '../models/guild_model.dart';
import '../services/supabase_service.dart';
import '../theme/app_theme.dart';
import '../utils/date_formatter.dart';
import '../widgets/glass_surface.dart';
import 'booking_form_screen.dart';

class GuildHubScreen extends StatefulWidget {
  const GuildHubScreen({super.key});

  @override
  State<GuildHubScreen> createState() => _GuildHubScreenState();
}

class _GuildHubScreenState extends State<GuildHubScreen> {
  List<GuildModel> _guilds = [];
  String? _selectedGuildId;
  final _inviteController = TextEditingController();
  StreamSubscription<List<GuildModel>>? _guildsSub;

  @override
  void initState() {
    super.initState();
    _refresh();
    _guildsSub = SupabaseService.guildsStream.listen((updated) {
      if (!mounted) return;
      setState(() {
        _guilds = List.from(updated);
        if (_selectedGuildId == null && _guilds.isNotEmpty) {
          _selectedGuildId = _guilds.first.id;
        }
      });
    });
    unawaited(SupabaseService.getGuilds());
  }

  @override
  void dispose() {
    _guildsSub?.cancel();
    _inviteController.dispose();
    super.dispose();
  }

  void _refresh() {
    setState(() {
      _guilds = List.from(SupabaseService.cachedGuilds);
      if (_selectedGuildId == null && _guilds.isNotEmpty) {
        _selectedGuildId = _guilds.first.id;
      }
    });
  }

  GuildModel? get _selectedGuild {
    if (_guilds.isEmpty) return null;
    return _guilds.firstWhere(
      (g) => g.id == _selectedGuildId,
      orElse: () => _guilds.first,
    );
  }

  Future<void> _joinByCode() async {
    final code = _inviteController.text.trim();
    if (code.isEmpty) return;
    await SupabaseService.getGuilds();
    if (!mounted) return;
    try {
      final joined = SupabaseService.joinGuild(code);
      _inviteController.clear();
      setState(() => _selectedGuildId = joined.id);
      _refresh();
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text('Berhasil bergabung ke ${joined.name}!'),
          backgroundColor: AppColors.statusAvailable,
        ),
      );
    } catch (e) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(e.toString().replaceFirst('Exception: ', '')),
          backgroundColor: AppColors.statusRejected,
        ),
      );
    }
  }

  void _showCreateGuildDialog() {
    final nameCtrl = TextEditingController();
    final descCtrl = TextEditingController();
    final waCtrl = TextEditingController();
    final discordCtrl = TextEditingController();
    String category = 'KOMUNITAS';

    showDialog(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDialogState) => AlertDialog(
          backgroundColor: Colors.white,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
          title: Text(
            'Buat Komunitas / Guild Baru',
            style: GoogleFonts.plusJakartaSans(fontWeight: FontWeight.w800, fontSize: 16),
          ),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextField(
                  controller: nameCtrl,
                  decoration: const InputDecoration(labelText: 'Nama Guild / Organisasi *'),
                ),
                const SizedBox(height: 10),
                DropdownButtonFormField<String>(
                  initialValue: category,
                  decoration: const InputDecoration(labelText: 'Kategori'),
                  items: const [
                    DropdownMenuItem(value: 'UKM', child: Text('UKM')),
                    DropdownMenuItem(value: 'HIMPUNAN', child: Text('Himpunan Mahasiswa')),
                    DropdownMenuItem(value: 'KOMUNITAS', child: Text('Komunitas Belajar')),
                    DropdownMenuItem(value: 'TIM_PROYEK', child: Text('Tim Proyek / TA')),
                    DropdownMenuItem(value: 'LAB', child: Text('Laboratorium Riset')),
                  ],
                  onChanged: (v) => setDialogState(() => category = v ?? 'KOMUNITAS'),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: descCtrl,
                  maxLines: 2,
                  decoration: const InputDecoration(labelText: 'Deskripsi Singkat *'),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: waCtrl,
                  decoration: const InputDecoration(labelText: 'Grup WhatsApp (Opsional)'),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: discordCtrl,
                  decoration: const InputDecoration(labelText: 'Discord Webhook URL (Opsional)'),
                ),
              ],
            ),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Batal')),
            ElevatedButton(
              onPressed: () {
                if (nameCtrl.text.trim().isEmpty) return;
                final created = SupabaseService.createGuild(
                  name: nameCtrl.text,
                  category: category,
                  description: descCtrl.text.isEmpty
                      ? 'Komunitas resmi kampus di GuildSpace.'
                      : descCtrl.text,
                  whatsappGroupId: waCtrl.text.isEmpty ? null : waCtrl.text,
                  discordWebhookUrl: discordCtrl.text.isEmpty ? null : discordCtrl.text,
                );
                Navigator.pop(ctx);
                setState(() => _selectedGuildId = created.id);
                _refresh();
                ScaffoldMessenger.of(context).showSnackBar(
                  SnackBar(
                    content: Text('Guild "${created.name}" dibuat! Kode: ${created.inviteCode}'),
                    backgroundColor: AppColors.statusAvailable,
                  ),
                );
              },
              child: const Text('Buat Guild'),
            ),
          ],
        ),
      ),
    );
  }

  void _showCreateAgendaDialog(GuildModel guild) {
    final titleCtrl = TextEditingController();
    final descCtrl = TextEditingController();
    bool notifyExt = true;

    showDialog(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDialogState) => AlertDialog(
          backgroundColor: Colors.white,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
          title: Text(
            'Buat Agenda — ${guild.name}',
            style: GoogleFonts.plusJakartaSans(fontWeight: FontWeight.w800, fontSize: 15),
          ),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextField(
                  controller: titleCtrl,
                  decoration: const InputDecoration(labelText: 'Judul Agenda *'),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: descCtrl,
                  maxLines: 2,
                  decoration: const InputDecoration(labelText: 'Deskripsi / Catatan'),
                ),
                const SizedBox(height: 8),
                CheckboxListTile(
                  value: notifyExt,
                  contentPadding: EdgeInsets.zero,
                  title: const Text(
                    'Broadcast ke Bot WhatsApp & Discord',
                    style: TextStyle(fontSize: 12),
                  ),
                  onChanged: (v) => setDialogState(() => notifyExt = v ?? true),
                ),
              ],
            ),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Batal')),
            ElevatedButton(
              onPressed: () {
                if (titleCtrl.text.trim().isEmpty) return;
                final tomorrow = DateTime.now().add(const Duration(days: 1));
                SupabaseService.addGuildAgenda(
                  guildId: guild.id,
                  title: titleCtrl.text,
                  description: descCtrl.text.isEmpty
                      ? 'Koordinasi anggota komunitas.'
                      : descCtrl.text,
                  startTime: DateTime(tomorrow.year, tomorrow.month, tomorrow.day, 14, 0),
                  endTime: DateTime(tomorrow.year, tomorrow.month, tomorrow.day, 16, 0),
                  notifyExternal: notifyExt,
                );
                Navigator.pop(ctx);
                _refresh();
                ScaffoldMessenger.of(context).showSnackBar(
                  const SnackBar(
                    content: Text('Agenda dibagikan ke anggota & bot komunitas!'),
                    backgroundColor: AppColors.statusAvailable,
                  ),
                );
              },
              child: const Text('Publikasikan'),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final user = SupabaseService.currentUser;
    final guild = _selectedGuild;
    final isMember = guild?.members.any((m) => m.userId == user.id) ?? false;

    return Scaffold(
      backgroundColor: AppColors.canvasMeshStart,
      appBar: AppBar(
        title: Text(
          'Guild Hub Komunitas',
          style: GoogleFonts.plusJakartaSans(fontWeight: FontWeight.w800, fontSize: 16),
        ),
        actions: [
          IconButton(
            onPressed: _showCreateGuildDialog,
            icon: const Icon(Icons.add_circle_outline_rounded),
            tooltip: 'Buat Guild Baru',
          ),
        ],
      ),
      body: MeshCanvasBackground(
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 32),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Join by invite code
              GlassCard(
                padding: const EdgeInsets.all(14),
                child: Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: _inviteController,
                        style: const TextStyle(fontSize: 12),
                        decoration: const InputDecoration(
                          hintText: 'Kode Undangan (cth: DPM-2026)',
                          isDense: true,
                          prefixIcon: Icon(Icons.vpn_key_rounded, size: 18),
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    ElevatedButton(
                      onPressed: _joinByCode,
                      child: const Text('Gabung', style: TextStyle(fontSize: 12)),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 14),

              // Guild Selector Pills
              SizedBox(
                height: 44,
                child: ListView.separated(
                  scrollDirection: Axis.horizontal,
                  itemCount: _guilds.length,
                  separatorBuilder: (_, __) => const SizedBox(width: 8),
                  itemBuilder: (_, idx) {
                    final g = _guilds[idx];
                    final selected = g.id == guild?.id;
                    return ChoiceChip(
                      selected: selected,
                      label: Text(
                        g.name,
                        style: TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w700,
                          color: selected ? Colors.white : AppColors.textPrimary,
                        ),
                      ),
                      selectedColor: AppColors.brandTeal,
                      onSelected: (_) => setState(() => _selectedGuildId = g.id),
                    );
                  },
                ),
              ),
              const SizedBox(height: 14),

              if (guild != null) ...[
                // Selected Guild Card
                GlassCard(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                            decoration: BoxDecoration(
                              color: AppColors.brandMint,
                              borderRadius: BorderRadius.circular(8),
                            ),
                            child: Text(
                              '${guild.category} • ${guild.inviteCode}',
                              style: GoogleFonts.jetBrainsMono(
                                fontSize: 10,
                                fontWeight: FontWeight.w800,
                                color: AppColors.brandTealDark,
                              ),
                            ),
                          ),
                          const Spacer(),
                          if (!isMember)
                            ElevatedButton(
                              onPressed: () {
                                SupabaseService.joinGuild(guild.id);
                                _refresh();
                              },
                              child: const Text('Gabung', style: TextStyle(fontSize: 11)),
                            )
                          else
                            ElevatedButton.icon(
                              onPressed: () => _showCreateAgendaDialog(guild),
                              icon: const Icon(Icons.event_note_rounded, size: 14),
                              label: const Text('Agenda Baru', style: TextStyle(fontSize: 11)),
                            ),
                        ],
                      ),
                      const SizedBox(height: 10),
                      Text(
                        guild.name,
                        style: GoogleFonts.plusJakartaSans(
                          fontSize: 16,
                          fontWeight: FontWeight.w800,
                          color: AppColors.textPrimary,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        guild.description,
                        style: const TextStyle(fontSize: 12, color: AppColors.textSecondary),
                      ),
                      const SizedBox(height: 10),
                      Wrap(
                        spacing: 8,
                        runSpacing: 6,
                        children: [
                          Chip(
                            label: Text(
                              'Discord: ${guild.discordWebhookUrl != null ? "Aktif" : "Belum diatur"}',
                              style: const TextStyle(fontSize: 10),
                            ),
                          ),
                          Chip(
                            label: Text(
                              'WA: ${guild.whatsappGroupId ?? "Belum diatur"}',
                              style: const TextStyle(fontSize: 10),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 14),

                // Agendas List
                Text(
                  'Agenda & Booking Ruang Terhubung (${guild.agendas.length})',
                  style: GoogleFonts.plusJakartaSans(
                    fontSize: 13,
                    fontWeight: FontWeight.w800,
                    color: AppColors.textPrimary,
                  ),
                ),
                const SizedBox(height: 8),
                if (guild.agendas.isEmpty)
                  const GlassCard(
                    padding: EdgeInsets.all(16),
                    child: Text(
                      'Belum ada agenda terjadwal. Buat agenda untuk langsung memesan ruang bersama!',
                      style: TextStyle(fontSize: 12, color: AppColors.textMuted),
                    ),
                  )
                else
                  ...guild.agendas.map((agenda) => Padding(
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
                                      agenda.title,
                                      style: const TextStyle(
                                        fontSize: 13,
                                        fontWeight: FontWeight.w800,
                                        color: AppColors.textPrimary,
                                      ),
                                    ),
                                  ),
                                  Container(
                                    padding: const EdgeInsets.symmetric(
                                        horizontal: 8, vertical: 3),
                                    decoration: BoxDecoration(
                                      color: agenda.reservationId != null
                                          ? AppColors.statusAvailableBg
                                          : AppColors.statusPendingBg,
                                      borderRadius: BorderRadius.circular(8),
                                    ),
                                    child: Text(
                                      agenda.reservationId != null
                                          ? 'Booking ${agenda.reservationId}'
                                          : 'Belum Booking',
                                      style: TextStyle(
                                        fontSize: 10,
                                        fontWeight: FontWeight.w800,
                                        color: agenda.reservationId != null
                                            ? AppColors.statusAvailable
                                            : AppColors.statusPending,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 4),
                              Text(
                                agenda.description,
                                style: const TextStyle(
                                    fontSize: 11.5, color: AppColors.textSecondary),
                              ),
                              const SizedBox(height: 6),
                              Text(
                                '🕒 ${DateFormatterIndo.formatDateTime(agenda.startTime)} - ${DateFormatterIndo.formatTime(agenda.endTime)}',
                                style: GoogleFonts.jetBrainsMono(
                                    fontSize: 10.5, color: AppColors.textMuted),
                              ),
                              if (agenda.reservationId == null && isMember) ...[
                                const SizedBox(height: 10),
                                SizedBox(
                                  width: double.infinity,
                                  child: ElevatedButton.icon(
                                    onPressed: () async {
                                      await Navigator.of(context).push(
                                        MaterialPageRoute(
                                          builder: (_) => BookingFormScreen(
                                            initialDate: agenda.startTime,
                                            initialStartHour:
                                                '${agenda.startTime.hour.toString().padLeft(2, '0')}:${agenda.startTime.minute.toString().padLeft(2, '0')}',
                                            initialEndHour:
                                                '${agenda.endTime.hour.toString().padLeft(2, '0')}:${agenda.endTime.minute.toString().padLeft(2, '0')}',
                                            initialPurpose: agenda.title,
                                            initialOrganization: guild.name,
                                            guildId: guild.id,
                                            linkAgendaId: agenda.id,
                                          ),
                                        ),
                                      );
                                      _refresh();
                                    },
                                    icon: const Icon(Icons.meeting_room_rounded, size: 15),
                                    label: const Text('Booking Ruangan untuk Agenda Ini',
                                        style: TextStyle(fontSize: 12)),
                                  ),
                                ),
                              ],
                            ],
                          ),
                        ),
                      )),
                const SizedBox(height: 12),

                // Members & Role Management
                Text(
                  'Anggota & Peran (${guild.members.length})',
                  style: GoogleFonts.plusJakartaSans(
                    fontSize: 13,
                    fontWeight: FontWeight.w800,
                    color: AppColors.textPrimary,
                  ),
                ),
                const SizedBox(height: 8),
                GlassCard(
                  padding: const EdgeInsets.all(12),
                  child: Column(
                    children: guild.members.map((m) {
                      return ListTile(
                        dense: true,
                        contentPadding: const EdgeInsets.symmetric(horizontal: 4),
                        leading: CircleAvatar(
                          radius: 16,
                          backgroundColor: AppColors.brandTeal,
                          child: Text(
                            m.userName.isNotEmpty ? m.userName[0].toUpperCase() : 'U',
                            style: const TextStyle(color: Colors.white, fontSize: 12),
                          ),
                        ),
                        title: Text(
                          m.userName,
                          style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700),
                        ),
                        subtitle: Text(m.userEmail, style: const TextStyle(fontSize: 10.5)),
                        trailing: PopupMenuButton<String>(
                          onSelected: (role) {
                            SupabaseService.updateGuildMemberRole(guild.id, m.userId, role);
                            _refresh();
                          },
                          itemBuilder: (_) => const [
                            PopupMenuItem(value: 'LEADER', child: Text('LEADER')),
                            PopupMenuItem(value: 'ADMIN', child: Text('ADMIN')),
                            PopupMenuItem(value: 'MEMBER', child: Text('MEMBER')),
                          ],
                          child: Chip(
                            label: Text(
                              m.role,
                              style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w800),
                            ),
                          ),
                        ),
                      );
                    }).toList(),
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
