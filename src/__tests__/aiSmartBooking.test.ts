import { describe, it, expect } from 'vitest';
import {
  buildSmartBookingPrompt,
  extractJsonFromModelText,
  sanitizeSmartBookingResult,
  AiRoomCandidate,
} from '@/lib/aiSmartBooking';

const SAMPLE_ROOMS: AiRoomCandidate[] = [
  {
    id: 'room-rapat-1',
    name: 'Ruang Rapat Senat',
    building: 'Gedung Rektorat',
    capacity: 25,
    facilities: ['AC Central', 'Proyektor 4K', 'Whiteboard'],
    status: 'ACTIVE',
    openingHour: '08:00',
    closingHour: '17:00',
  },
  {
    id: 'room-lab-ai',
    name: 'Lab AI & Sains Data',
    building: 'Gedung FTI',
    capacity: 40,
    facilities: ['PC Workstation', 'AC', 'Proyektor'],
    status: 'ACTIVE',
    openingHour: '08:00',
    closingHour: '18:00',
  },
  {
    id: 'room-maint',
    name: 'Aula Lama',
    building: 'Gedung Barat',
    capacity: 200,
    facilities: ['Sound System'],
    status: 'MAINTENANCE',
  },
];

describe('aiSmartBooking helper', () => {
  it('builds prompt including only ACTIVE rooms and today date', () => {
    const prompt = buildSmartBookingPrompt(
      'Rapat panitia 20 orang besok jam 14:00 butuh proyektor',
      SAMPLE_ROOMS,
      '2026-12-06'
    );
    expect(prompt).toContain('2026-12-06');
    expect(prompt).toContain('room-rapat-1');
    expect(prompt).toContain('room-lab-ai');
    expect(prompt).not.toContain('room-maint');
  });

  it('extracts JSON wrapped in markdown code fences', () => {
    const parsed = extractJsonFromModelText(
      '```json\n{"roomId":"room-rapat-1","participantCount":20}\n```'
    );
    expect(parsed.roomId).toBe('room-rapat-1');
    expect(parsed.participantCount).toBe(20);
  });

  it('sanitizes valid Gemini output and falls back gracefully on invalid room/time', () => {
    const res = sanitizeSmartBookingResult(
      {
        roomId: 'unknown-room',
        date: '2026-12-07',
        startTime: '14:00',
        endTime: '13:00', // invalid: earlier than startTime
        participantCount: 30,
        purpose: 'Workshop Machine Learning HMIF',
        additionalFacilities: 'Proyektor, Mic',
        reasoning: 'Kapasitas 40 cocok untuk 30 peserta.',
      },
      SAMPLE_ROOMS,
      '2026-12-07',
      'Workshop ML 30 orang',
      'gemini-3.1-flash-lite'
    );

    expect(res.roomId).toBe('room-lab-ai');
    expect(res.roomName).toBe('Lab AI & Sains Data');
    expect(res.startTime).toBe('14:00');
    expect(res.endTime).toBe('16:00');
    expect(res.participantCount).toBe(30);
    expect(res.model).toBe('gemini-3.1-flash-lite');
  });
});
