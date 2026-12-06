// Supabase Edge Function: ai-smart-booking
// Integrasi Google Gemini API (NLP Smart Booking Parser) untuk Web & Mobile Flutter
// Set secret di Supabase: supabase secrets set GEMINI_API_KEY="AIza..."

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface RoomCandidate {
  id: string;
  name: string;
  building: string;
  capacity: number;
  facilities: string[];
  status?: string;
  openingHour?: string;
  closingHour?: string;
}

const GEMINI_MODELS = ["gemini-3.1-flash-lite", "gemini-3-flash-preview", "gemini-flash-latest"];

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const apiKey = (Deno.env.get("GEMINI_API_KEY") ?? "").trim();
    if (!apiKey) {
      return new Response(
        JSON.stringify({
          success: false,
          error: "GEMINI_API_KEY belum dipasang pada Supabase Edge Function Secrets.",
        }),
        { status: 503, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const body = await req.json();
    const prompt = String(body.prompt ?? "").trim();
    const rooms: RoomCandidate[] = Array.isArray(body.rooms) ? body.rooms : [];
    const todayIso =
      typeof body.todayIso === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.todayIso)
        ? body.todayIso
        : new Date().toISOString().split("T")[0];

    if (prompt.length < 5) {
      return new Response(
        JSON.stringify({
          success: false,
          error: "Masukkan deskripsi kebutuhan ruang minimal 5 karakter.",
        }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const activeRooms = rooms
      .filter((r) => !r.status || r.status.toUpperCase() === "ACTIVE")
      .map((r) => ({
        id: r.id,
        name: r.name,
        building: r.building,
        capacity: r.capacity,
        facilities: r.facilities,
        hours: `${r.openingHour || "08:00"}-${r.closingHour || "17:00"}`,
      }));

    const fullPrompt = [
      "Anda adalah AI Smart Booking Assistant untuk platform kampus GuildSpace.",
      `Tanggal hari ini (WIB): ${todayIso}.`,
      "Ekstrak kebutuhan reservasi ruangan dari kalimat pengguna lalu rekomendasikan 1 ruangan terbaik.",
      `Daftar ruangan tersedia (JSON): ${JSON.stringify(activeRooms)}`,
      `Permintaan pengguna: "${prompt}"`,
      'Balas HANYA JSON valid: {"roomId":"...","date":"YYYY-MM-DD","startTime":"HH:mm","endTime":"HH:mm","participantCount":20,"purpose":"...","additionalFacilities":"...","reasoning":"..."}',
    ].join("\n");

    let text = "";
    let usedModel = GEMINI_MODELS[0];
    let lastError = "Gagal menghubungi Google Gemini API.";

    for (const model of GEMINI_MODELS) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
        apiKey
      )}`;
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: fullPrompt }] }],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: "application/json",
          },
        }),
      });

      if (!res.ok) {
        lastError = `Gemini API (${model}) HTTP ${res.status}`;
        if (res.status === 404 || res.status === 429 || res.status >= 500) continue;
        throw new Error(lastError);
      }

      const json = await res.json();
      const candidateText = json?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
      if (candidateText.trim()) {
        text = candidateText.trim();
        usedModel = model;
        break;
      }
    }

    if (!text) {
      throw new Error(lastError);
    }

    const cleaned = text
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();
    const parsed = JSON.parse(cleaned);

    const matchedRoom =
      activeRooms.find((r) => r.id === parsed.roomId) ||
      activeRooms.find((r) => r.capacity >= Number(parsed.participantCount || 20)) ||
      activeRooms[0] ||
      null;

    return new Response(
      JSON.stringify({
        success: true,
        provider: "GOOGLE_GEMINI_API",
        data: {
          roomId: matchedRoom?.id ?? null,
          roomName: matchedRoom?.name ?? null,
          date: /^\d{4}-\d{2}-\d{2}$/.test(String(parsed.date || ""))
            ? String(parsed.date)
            : todayIso,
          startTime: /^([01]\d|2[0-3]):[0-5]\d$/.test(String(parsed.startTime || ""))
            ? String(parsed.startTime)
            : "09:00",
          endTime: /^([01]\d|2[0-3]):[0-5]\d$/.test(String(parsed.endTime || ""))
            ? String(parsed.endTime)
            : "11:00",
          participantCount: Math.max(1, Math.round(Number(parsed.participantCount) || 20)),
          purpose: String(parsed.purpose || prompt).trim(),
          additionalFacilities: String(parsed.additionalFacilities || "").trim(),
          reasoning: String(
            parsed.reasoning ||
              (matchedRoom
                ? `Direkomendasikan ${matchedRoom.name} sesuai kebutuhan kegiatan Anda.`
                : "Jadwal berhasil diekstrak oleh Gemini AI.")
          ).trim(),
          model: usedModel,
        },
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return new Response(
      JSON.stringify({ success: false, error: message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
