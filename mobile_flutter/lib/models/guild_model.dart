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
}
