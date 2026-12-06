import { NextRequest, NextResponse } from 'next/server';
import {
  AiRoomCandidate,
  buildSmartBookingPrompt,
  extractJsonFromModelText,
  sanitizeSmartBookingResult,
} from '@/lib/aiSmartBooking';

interface SmartBookingRequestBody {
  prompt?: string;
  rooms?: AiRoomCandidate[];
  todayIso?: string;
}

const GEMINI_MODELS = ['gemini-3.1-flash-lite', 'gemini-3-flash-preview', 'gemini-flash-latest'];

async function callGeminiApi(
  apiKey: string,
  fullPrompt: string
): Promise<{ text: string; model: string }> {
  let lastError = 'Gagal menghubungi Google Gemini API.';

  for (const model of GEMINI_MODELS) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
      apiKey
    )}`;

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [{ text: fullPrompt }],
          },
        ],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: 'application/json',
        },
      }),
    });

    if (!response.ok) {
      const errBody = await response.text().catch(() => '');
      lastError = `Gemini API (${model}) mengembalikan HTTP ${response.status}${
        errBody ? `: ${errBody.slice(0, 180)}` : ''
      }`;
      // Coba model fallback bila 404/429/503
      if (response.status === 404 || response.status === 429 || response.status >= 500) {
        continue;
      }
      throw new Error(lastError);
    }

    const data = (await response.json()) as {
      candidates?: Array<{
        content?: {
          parts?: Array<{ text?: string }>;
        };
      }>;
    };

    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (text && text.trim().length > 0) {
      return { text, model };
    }

    lastError = `Gemini API (${model}) mengembalikan respons kosong.`;
  }

  throw new Error(lastError);
}

export async function POST(req: NextRequest) {
  try {
    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      return NextResponse.json(
        {
          success: false,
          error:
            'GEMINI_API_KEY belum dikonfigurasi di server (.env.local / Vercel Environment Variables).',
        },
        { status: 503 }
      );
    }

    const body = (await req.json()) as SmartBookingRequestBody;
    const prompt = (body.prompt || '').trim();
    const rooms = Array.isArray(body.rooms) ? body.rooms : [];

    if (prompt.length < 5) {
      return NextResponse.json(
        {
          success: false,
          error:
            'Masukkan deskripsi kebutuhan ruang minimal 5 karakter (contoh: "Rapat 20 orang besok jam 14:00 butuh proyektor").',
        },
        { status: 400 }
      );
    }

    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const todayDateIso =
      typeof body.todayIso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.todayIso)
        ? body.todayIso
        : new Date().toISOString().split('T')[0];
    const fallbackTomorrowIso = tomorrow.toISOString().split('T')[0];

    const fullPrompt = buildSmartBookingPrompt(prompt, rooms, todayDateIso);
    const { text, model } = await callGeminiApi(apiKey, fullPrompt);
    const parsedJson = extractJsonFromModelText(text);
    const sanitized = sanitizeSmartBookingResult(
      parsedJson,
      rooms,
      fallbackTomorrowIso,
      prompt,
      model
    );

    return NextResponse.json({
      success: true,
      provider: 'GOOGLE_GEMINI_API',
      data: sanitized,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Terjadi kesalahan saat memproses AI Smart Booking.';
    return NextResponse.json(
      {
        success: false,
        error: message,
      },
      { status: 500 }
    );
  }
}
