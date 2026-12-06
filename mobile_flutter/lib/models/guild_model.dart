class GuildMemberModel {
  final String id;
  final String guildId;
  final String userId;
  final String userName;
  final String userEmail;
  final String role; // 'LEADER', 'ADMIN', 'MEMBER'
  final DateTime joinedAt;

  GuildMemberModel({
    required this.id,
    required this.guildId,
    required this.userId,
    required this.userName,
    required this.userEmail,
    required this.role,
    required this.joinedAt,
  });

  GuildMemberModel copyWith({String? role}) {
    return GuildMemberModel(
      id: id,
      guildId: guildId,
      userId: userId,
      userName: userName,
      userEmail: userEmail,
      role: role ?? this.role,
      joinedAt: joinedAt,
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'guildId': guildId,
        'userId': userId,
        'userName': userName,
        'userEmail': userEmail,
        'role': role,
        'joinedAt': joinedAt.toIso8601String(),
      };

  factory GuildMemberModel.fromJson(Map<String, dynamic> json, {String fallbackGuildId = ''}) {
    return GuildMemberModel(
      id: json['id']?.toString() ?? 'gm-${DateTime.now().millisecondsSinceEpoch}',
      guildId: json['guildId']?.toString() ?? fallbackGuildId,
      userId: json['userId']?.toString() ?? '',
      userName: json['userName']?.toString() ?? 'Anggota',
      userEmail: json['userEmail']?.toString() ?? '',
      role: json['role']?.toString() ?? 'MEMBER',
      joinedAt: DateTime.tryParse(json['joinedAt']?.toString() ?? '') ?? DateTime.now(),
    );
  }
}

class GuildAgendaModel {
  final String id;
  final String guildId;
  final String title;
  final String description;
  final DateTime startTime;
  final DateTime endTime;
  final String? roomId;
  final String? reservationId;
  final bool notifyExternal;
  final String createdBy;
  final DateTime createdAt;

  GuildAgendaModel({
    required this.id,
    required this.guildId,
    required this.title,
    required this.description,
    required this.startTime,
    required this.endTime,
    this.roomId,
    this.reservationId,
    this.notifyExternal = true,
    required this.createdBy,
    required this.createdAt,
  });

  GuildAgendaModel copyWith({String? roomId, String? reservationId}) {
    return GuildAgendaModel(
      id: id,
      guildId: guildId,
      title: title,
      description: description,
      startTime: startTime,
      endTime: endTime,
      roomId: roomId ?? this.roomId,
      reservationId: reservationId ?? this.reservationId,
      notifyExternal: notifyExternal,
      createdBy: createdBy,
      createdAt: createdAt,
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'guildId': guildId,
        'title': title,
        'description': description,
        'startTime': startTime.toIso8601String(),
        'endTime': endTime.toIso8601String(),
        if (roomId != null) 'roomId': roomId,
        if (reservationId != null) 'reservationId': reservationId,
        'notifyExternal': notifyExternal,
        'createdBy': createdBy,
        'createdAt': createdAt.toIso8601String(),
      };

  factory GuildAgendaModel.fromJson(Map<String, dynamic> json, {String fallbackGuildId = ''}) {
    return GuildAgendaModel(
      id: json['id']?.toString() ?? 'ag-${DateTime.now().millisecondsSinceEpoch}',
      guildId: json['guildId']?.toString() ?? fallbackGuildId,
      title: json['title']?.toString() ?? 'Agenda Guild',
      description: json['description']?.toString() ?? '',
      startTime: DateTime.tryParse(json['startTime']?.toString() ?? '') ?? DateTime.now(),
      endTime: DateTime.tryParse(json['endTime']?.toString() ?? '') ??
          DateTime.now().add(const Duration(hours: 2)),
      roomId: json['roomId']?.toString(),
      reservationId: json['reservationId']?.toString(),
      notifyExternal: json['notifyExternal'] != false,
      createdBy: json['createdBy']?.toString() ?? 'system',
      createdAt: DateTime.tryParse(json['createdAt']?.toString() ?? '') ?? DateTime.now(),
    );
  }
}

class GuildModel {
  final String id;
  final String name;
  final String category; // 'UKM', 'HIMPUNAN', 'KOMUNITAS', 'TIM_PROYEK', 'LAB'
  final String description;
  final String inviteCode;
  final String? discordWebhookUrl;
  final String? whatsappGroupId;
  final String createdBy;
  final DateTime createdAt;
  final List<GuildMemberModel> members;
  final List<GuildAgendaModel> agendas;

  GuildModel({
    required this.id,
    required this.name,
    required this.category,
    required this.description,
    required this.inviteCode,
    this.discordWebhookUrl,
    this.whatsappGroupId,
    required this.createdBy,
    required this.createdAt,
    required this.members,
    required this.agendas,
  });

  GuildModel copyWith({
    List<GuildMemberModel>? members,
    List<GuildAgendaModel>? agendas,
    String? discordWebhookUrl,
    String? whatsappGroupId,
  }) {
    return GuildModel(
      id: id,
      name: name,
      category: category,
      description: description,
      inviteCode: inviteCode,
      discordWebhookUrl: discordWebhookUrl ?? this.discordWebhookUrl,
      whatsappGroupId: whatsappGroupId ?? this.whatsappGroupId,
      createdBy: createdBy,
      createdAt: createdAt,
      members: members ?? this.members,
      agendas: agendas ?? this.agendas,
    );
  }

  Map<String, dynamic> toSupabaseRow() {
    final leader = members.where((m) => m.role == 'LEADER').isNotEmpty
        ? members.firstWhere((m) => m.role == 'LEADER')
        : (members.isNotEmpty ? members.first : null);
    return {
      'id': id,
      'name': name,
      'short_code': inviteCode,
      'category': category,
      'description': description,
      'leader_name': leader?.userName ?? '',
      'member_count': members.length,
      'accent_color': '#0d9488',
      'whatsapp_group_name':
          (whatsappGroupId != null && whatsappGroupId!.trim().isNotEmpty)
              ? whatsappGroupId!.trim()
              : null,
      'discord_channel_name':
          (discordWebhookUrl != null && discordWebhookUrl!.trim().isNotEmpty)
              ? discordWebhookUrl!.trim()
              : null,
      'agendas': {
        'items': agendas.map((a) => a.toJson()).toList(),
        'members': members.map((m) => m.toJson()).toList(),
        'createdBy': createdBy,
      },
      'created_at': createdAt.toIso8601String(),
      'updated_at': DateTime.now().toIso8601String(),
    };
  }

  factory GuildModel.fromSupabaseRow(Map<String, dynamic> row) {
    final id = row['id']?.toString() ?? 'guild-${DateTime.now().millisecondsSinceEpoch}';
    final createdAt =
        DateTime.tryParse(row['created_at']?.toString() ?? '') ?? DateTime.now();
    final rawAgendas = row['agendas'];

    List<GuildAgendaModel> agendas = [];
    List<GuildMemberModel> members = [];
    String createdBy = '';

    if (rawAgendas is List) {
      agendas = rawAgendas
          .whereType<Map>()
          .map((e) => GuildAgendaModel.fromJson(
              Map<String, dynamic>.from(e),
              fallbackGuildId: id))
          .toList();
    } else if (rawAgendas is Map) {
      final env = Map<String, dynamic>.from(rawAgendas);
      if (env['items'] is List) {
        agendas = (env['items'] as List)
            .whereType<Map>()
            .map((e) => GuildAgendaModel.fromJson(
                Map<String, dynamic>.from(e),
                fallbackGuildId: id))
            .toList();
      }
      if (env['members'] is List) {
        members = (env['members'] as List)
            .whereType<Map>()
            .map((e) => GuildMemberModel.fromJson(
                Map<String, dynamic>.from(e),
                fallbackGuildId: id))
            .toList();
      }
      if (env['createdBy'] != null) {
        createdBy = env['createdBy'].toString();
      }
    }

    if (members.isEmpty && row['leader_name'] != null && row['leader_name'].toString().isNotEmpty) {
      members = [
        GuildMemberModel(
          id: 'gm-leader-$id',
          guildId: id,
          userId: createdBy.isNotEmpty ? createdBy : 'leader-$id',
          userName: row['leader_name'].toString(),
          userEmail: '',
          role: 'LEADER',
          joinedAt: createdAt,
        ),
      ];
    }

    const validCategories = ['UKM', 'HIMPUNAN', 'KOMUNITAS', 'TIM_PROYEK', 'LAB'];
    final rawCat = (row['category']?.toString() ?? 'UKM').toUpperCase();
    final category = validCategories.contains(rawCat) ? rawCat : 'UKM';

    return GuildModel(
      id: id,
      name: row['name']?.toString() ?? 'Guild Kampus',
      category: category,
      description: row['description']?.toString() ?? '',
      inviteCode: row['short_code']?.toString() ?? id.toUpperCase(),
      discordWebhookUrl: row['discord_channel_name']?.toString(),
      whatsappGroupId: row['whatsapp_group_name']?.toString(),
      createdBy: createdBy.isNotEmpty
          ? createdBy
          : (members.isNotEmpty ? members.first.userId : 'system'),
      createdAt: createdAt,
      members: members,
      agendas: agendas,
    );
  }
}
