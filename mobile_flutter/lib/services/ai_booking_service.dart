import 'dart:async';
import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:supabase_flutter/supabase_flutter.dart';
import '../config/supabase_config.dart';
import '../models/room_model.dart';

class AiSmartBookingSuggestion {
  final String? roomId;
  final String? roomName;
  final String date; // YYYY-MM-DD
  final String startTime; // HH:mm
  final String endTime; // HH:mm
  final int participantCount;
  final String purpose;
  final String additionalFacilities;
  final String reasoning;
  final String model;

  AiSmartBookingSuggestion({
    required this.roomId,
    required this.roomName,
    required this.date,
    required this.startTime,
    required this.endTime,
    required this.participantCount,
    required this.purpose,
    required this.additionalFacilities,
    required this.reasoning,
    required this.model,
  });

  factory AiSmartBookingSuggestion.fromJson(Map<String, dynamic> json) {
    return AiSmartBookingSuggestion(
      roomId: json['roomId']?.toString(),
      roomName: json['roomName']?.toString(),
      date: json['date']?.toString() ?? '',
      startTime: json['startTime']?.toString() ?? '09:00',
      endTime: json['endTime']?.toString() ?? '11:00',
      participantCount: (json['participantCount'] as num?)?.toInt() ?? 20,
      purpose: json['purpose']?.toString() ?? '',
      additionalFacilities: json['additionalFacilities']?.toString() ?? '',
      reasoning: json['reasoning']?.toString() ??
          'Rekomendasi ruangan dan jadwal berhasil dibuat oleh Gemini AI.',
      model: json['model']?.toString() ?? 'gemini-3.1-flash-lite',
    );
  }
}

class AiBookingService {
  static final SupabaseClient _supabase = Supabase.instance.client;

  /// Memanggil AI Smart Booking (Google Gemini API) melalui Supabase Edge Function `ai-smart-booking`
  /// atau endpoint Next.js `/api/ai/smart-booking` bila `AI_WEB_BASE_URL` diset saat build.
  static Future<AiSmartBookingSuggestion> parseNaturalBooking({
    required String prompt,
    required List<RoomModel> rooms,
  }) async {
    final now = DateTime.now();
    final todayIso =
        '${now.year.toString().padLeft(4, '0')}-${now.month.toString().padLeft(2, '0')}-${now.day.toString().padLeft(2, '0')}';

    final payload = {
      'prompt': prompt.trim(),
      'todayIso': todayIso,
      'rooms': rooms
          .map((r) => {
                'id': r.id,
                'name': r.name,
                'building': r.building,
                'capacity': r.capacity,
                'facilities': r.facilities,
                'status': r.status,
                'openingHour': r.openingHour,
                'closingHour': r.closingHour,
              })
          .toList(),
    };

    // 1. Prioritas utama: Next.js API Route (Vercel) `/api/ai/smart-booking`
    final baseUrl = SupabaseConfig.aiWebBaseUrl.trim().replaceAll(RegExp(r'/+$'), '');
    String? lastError;
    if (baseUrl.isNotEmpty) {
      try {
        final uri = Uri.parse('$baseUrl/api/ai/smart-booking');
        final response = await http
            .post(
              uri,
              headers: {'Content-Type': 'application/json'},
              body: jsonEncode(payload),
            )
            .timeout(const Duration(seconds: 20));

        if (response.statusCode == 200) {
          final body = jsonDecode(response.body) as Map<String, dynamic>;
          if (body['success'] == true && body['data'] is Map) {
            return AiSmartBookingSuggestion.fromJson(
              Map<String, dynamic>.from(body['data'] as Map),
            );
          }
        } else {
          lastError = 'Server AI mengembalikan HTTP ${response.statusCode}';
        }
      } catch (e) {
        lastError = e.toString();
      }
    }

    // 2. Fallback: Supabase Edge Function `ai-smart-booking`
    try {
      final res = await _supabase.functions
          .invoke('ai-smart-booking', body: payload)
          .timeout(const Duration(seconds: 15));

      if (res.status == 200 && res.data is Map) {
        final body = Map<String, dynamic>.from(res.data as Map);
        if (body['success'] == true && body['data'] is Map) {
          return AiSmartBookingSuggestion.fromJson(
            Map<String, dynamic>.from(body['data'] as Map),
          );
        }
      }
    } catch (_) {}

    throw Exception(
      lastError ??
          'Layanan Gemini AI sedang tidak dapat dijangkau. Periksa koneksi internet Anda lalu coba lagi.',
    );
  }
}
