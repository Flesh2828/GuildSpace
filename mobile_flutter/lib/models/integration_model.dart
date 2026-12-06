class IntegrationWebhookModel {
  final String id;
  final String channel; // 'WHATSAPP', 'DISCORD'
  final String label;
  final String webhookUrl;
  final String targetGroup;
  final String? apiKey;
  final String wahaSession;
  final bool enabled;
  final List<String> events;
  final DateTime updatedAt;

  IntegrationWebhookModel({
    required this.id,
    required this.channel,
    required this.label,
    required this.webhookUrl,
    required this.targetGroup,
    this.apiKey,
    this.wahaSession = 'default',
    required this.enabled,
    required this.events,
    required this.updatedAt,
  });

  IntegrationWebhookModel copyWith({
    String? webhookUrl,
    String? targetGroup,
    String? apiKey,
    String? wahaSession,
    bool? enabled,
    List<String>? events,
    DateTime? updatedAt,
  }) {
    return IntegrationWebhookModel(
      id: id,
      channel: channel,
      label: label,
      webhookUrl: webhookUrl ?? this.webhookUrl,
      targetGroup: targetGroup ?? this.targetGroup,
      apiKey: apiKey ?? this.apiKey,
      wahaSession: wahaSession ?? this.wahaSession,
      enabled: enabled ?? this.enabled,
      events: events ?? this.events,
      updatedAt: updatedAt ?? this.updatedAt,
    );
  }

  factory IntegrationWebhookModel.fromJson(Map<String, dynamic> json) {
    final rawEvents = json['events'];
    final parsedEvents = rawEvents is List
        ? rawEvents.map((e) => e.toString()).toList()
        : <String>[];
    return IntegrationWebhookModel(
      id: json['id']?.toString() ?? '',
      channel: (json['channel']?.toString().toUpperCase() == 'WHATSAPP')
          ? 'WHATSAPP'
          : 'DISCORD',
      label: json['label']?.toString() ?? '',
      webhookUrl: json['webhook_url']?.toString() ?? '',
      targetGroup: json['target_group']?.toString() ?? '',
      apiKey: json['api_key']?.toString(),
      wahaSession: (json['waha_session']?.toString().isNotEmpty ?? false)
          ? json['waha_session'].toString()
          : 'default',
      enabled: json['enabled'] != false,
      events: parsedEvents,
      updatedAt: DateTime.tryParse(json['updated_at']?.toString() ?? '') ??
          DateTime.now(),
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'channel': channel,
        'label': label,
        'webhook_url': webhookUrl,
        'target_group': targetGroup,
        'api_key': (apiKey != null && apiKey!.trim().isNotEmpty)
            ? apiKey!.trim()
            : null,
        'waha_session':
            wahaSession.trim().isNotEmpty ? wahaSession.trim() : 'default',
        'enabled': enabled,
        'events': events,
        'updated_at': updatedAt.toIso8601String(),
      };
}

class ExternalNotificationLogModel {
  final String id;
  final String channel; // 'WHATSAPP', 'DISCORD'
  final String eventType;
  final String recipient;
  final String title;
  final String payloadPreview;
  final String status; // 'SENT', 'SIMULATED', 'FAILED'
  final DateTime createdAt;

  ExternalNotificationLogModel({
    required this.id,
    required this.channel,
    required this.eventType,
    required this.recipient,
    required this.title,
    required this.payloadPreview,
    required this.status,
    required this.createdAt,
  });

  factory ExternalNotificationLogModel.fromJson(Map<String, dynamic> json) {
    final st = (json['status']?.toString() ?? 'SIMULATED').toUpperCase();
    return ExternalNotificationLogModel(
      id: json['id']?.toString() ?? '',
      channel: (json['channel']?.toString().toUpperCase() == 'WHATSAPP')
          ? 'WHATSAPP'
          : 'DISCORD',
      eventType: json['event_type']?.toString() ?? 'GUILD_AGENDA',
      recipient: json['recipient']?.toString() ?? '',
      title: json['title']?.toString() ?? '',
      payloadPreview: json['payload_preview']?.toString() ?? '',
      status: (st == 'SENT' || st == 'FAILED') ? st : 'SIMULATED',
      createdAt: DateTime.tryParse(json['created_at']?.toString() ?? '') ??
          DateTime.now(),
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'channel': channel,
        'event_type': eventType,
        'recipient': recipient,
        'title': title,
        'payload_preview': payloadPreview,
        'status': status,
        'created_at': createdAt.toIso8601String(),
      };
}

class ReportAutoScheduleModel {
  final bool enabled;
  final String frequency; // 'WEEKLY', 'MONTHLY'
  final String format; // 'PDF', 'EXCEL'
  final DateTime? lastExportedAt;

  ReportAutoScheduleModel({
    required this.enabled,
    required this.frequency,
    required this.format,
    this.lastExportedAt,
  });

  ReportAutoScheduleModel copyWith({
    bool? enabled,
    String? frequency,
    String? format,
    DateTime? lastExportedAt,
  }) {
    return ReportAutoScheduleModel(
      enabled: enabled ?? this.enabled,
      frequency: frequency ?? this.frequency,
      format: format ?? this.format,
      lastExportedAt: lastExportedAt ?? this.lastExportedAt,
    );
  }
}
