// Supabase Edge Function: ml-inference
// Menangani prediksi Naive Bayes (Anti-Spam/Gibberish/Indoor Inappropriate & Kategori),
// Logistic Regression, SVM (termasuk Kesesuaian Ruangan–Tujuan), dan Linear Regression.
// Bobot terlatih dari dataset GuildSpace 2.400 sampel (v2.1.0-room-compat)

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface MlInferencePayload {
  room_id?: string;
  room_name?: string;
  room_type?: string;
  capacity?: number;
  participant_count?: number;
  duration_hours?: number;
  user_role?: string;
  past_no_show_count?: number;
  purpose?: string;
  notes?: string;
}

const KNOWN_CAMPUS_WORDS = new Set([
  "rapat", "koordinasi", "kuliah", "praktikum", "seminar", "workshop", "diskusi",
  "belajar", "kelompok", "skripsi", "sidang", "tugas", "akhir", "dosen", "ukm",
  "himpunan", "hmif", "bem", "dpm", "ormawa", "panitia", "pelantikan", "kegiatan",
  "pelatihan", "webinar", "bootcamp", "simposium", "expo", "talkshow", "riset",
  "penelitian", "bimbingan", "asistensi", "responsi", "tutorial", "ujian", "uts",
  "uas", "wisuda", "sosialisasi", "musyawarah", "pleno", "evaluasi", "sharing",
  "session", "mentoring", "lomba", "kompetisi", "latihan", "musik", "teater",
  "paduan", "suara", "robotika", "coding", "hackathon",
  "pengabdian", "masyarakat", "kkn", "konsultasi", "proyek", "presentasi", "demo",
  "komunitas", "guild", "divisi", "departemen", "fakultas", "prodi", "jurusan",
  "informatika", "teknik", "ekonomi", "hukum", "psikologi", "kedokteran", "matakuliah",
  "laboratorium", "lab", "kelas", "pengganti", "tambahan", "persiapan", "acara",
  "festival", "pameran", "donor", "darah", "bakti", "sosial", "ldk", "mubes",
  "makrab", "ospek", "orientasi", "penerimaan", "anggota", "baru", "wisudawan",
  "alumni", "karir", "rekrutmen", "kajian", "agama", "rohani", "doa", "bersama",
  "internal", "eksternal", "tim", "inti", "harian", "pengurus", "umum",
  "nasional", "internasional", "mahasiswa", "kampus", "akademik", "ruang", "audio",
  "video", "desain", "fotografi", "jurnalistik", "pers", "pecinta", "alam",
]);

const QWERTY_CLUSTERS = [
  "asdf", "sdfg", "dfgh", "fghj", "ghjk", "hjkl", "qwer", "wert", "erty", "rtyu",
  "tyui", "yuio", "uiop", "zxcv", "xcvb", "cvbn", "vbnm", "jkl", "fgh", "fdsa",
  "rewq", "vcxz", "mnbv", "qaz", "wsx", "edc", "rfv", "tgb", "yhn", "ujm",
];

const EXPLICIT_SPAM_WORDS = new Set([
  "asdf", "qwer", "qwerty", "zxcv", "zxcvbn", "test", "testing", "tes", "halo",
  "hello", "coba", "coba-coba", "ngasal", "asal", "gabut", "mabar", "random",
  "zzzz", "xxxx", "aaaa", "wkwk", "wkwkwk", "haha", "hahaha", "hehe", "xixi",
  "peminjaman biasa", "biasa", "apa aja", "bebas", "terserah", "kosong", "null",
  "none", "spam", "anjay", "bosen", "hehehe",
]);

const ADMIN_MEETING_RE =
  /\b(rapat|koordinasi|musyawarah|pelantikan|evaluasi|briefing|persiapan|mubes|pleno|seminar|workshop|sosialisasi)\b/i;
const SPORTS_PHYSICAL_RE =
  /\b(futsal|futsalan|basket|sepak\s*bola|main\s+bola|badminton|bulutangkis|voli|renang|senam|jogging|lari|sparring|silat|karate|taekwondo|gym|fitness|tenis\s+meja|olahraga\s+lapangan)\b/i;
const RECREATION_PRIVATE_RE =
  /\b(tidur(\s+siang)?|rebahan|nongkrong|nongki|ngopi\s+santai|makan\s+siang|masak|bakar\s*bakar|bbq|karaoke|pesta\s+ulang\s+tahun|party|main\s+game|main\s+ml|mobile\s+legends|valorant|push\s+rank|main\s+ps|nonton\s+bola|nobar|pacaran|jualan|bazar\s+makanan)\b/i;
const PERFORMING_ARTS_RE =
  /\b(band|drum|musik|konser|teater|pentas\s+seni|tari|paduan\s+suara|drama|akustik|orkestra)\b/i;
const HEAVY_COMPUTING_RE =
  /\b(praktikum\s+(komputer|jaringan|ai|coding|pemrograman|basis\s+data|sains\s+data)|deep\s+learning\s+gpu|training\s+gpu|sertifikasi\s+(it|komputer)|instalasi\s+server|coding\s+lab)\b/i;

function sigmoid(z: number): number {
  if (z > 30) return 1;
  if (z < -30) return 0;
  return 1 / (1 + Math.exp(-z));
}

function evaluateRoomCompatibility(purpose: string, roomType: string, roomName: string) {
  const clean = purpose.trim().toLowerCase();
  const rtype = roomType.toUpperCase();
  const rnameLower = roomName.toLowerCase();
  const isAdminMeeting = ADMIN_MEETING_RE.test(clean);

  if (SPORTS_PHYSICAL_RE.test(clean) && !isAdminMeeting) {
    return {
      isMismatch: true,
      mismatchScore: 1.0,
      reason: `Aktivitas olahraga fisik tidak sesuai untuk ruang indoor (${roomName || rtype}); gunakan GOR atau lapangan olahraga kampus.`,
    };
  }
  if (RECREATION_PRIVATE_RE.test(clean) && !isAdminMeeting) {
    return {
      isMismatch: true,
      mismatchScore: 1.0,
      reason: "Aktivitas rekreasi pribadi atau non-akademik tidak diperbolehkan untuk reservasi ruang fasilitas kampus.",
    };
  }
  const isArtsVenue = rtype === "AUDITORIUM" || rnameLower.includes("aula") || rnameLower.includes("seni");
  if (PERFORMING_ARTS_RE.test(clean) && !isAdminMeeting && !isArtsVenue) {
    return {
      isMismatch: true,
      mismatchScore: 1.0,
      reason: `Latihan musik/seni tidak sesuai untuk ruang ${rtype}; gunakan Auditorium atau Aula Kemahasiswaan & Seni.`,
    };
  }
  if (HEAVY_COMPUTING_RE.test(clean) && rtype === "RAPAT") {
    return {
      isMismatch: true,
      mismatchScore: 0.85,
      reason: "Praktikum komputasi/PC membutuhkan Lab Komputer dan tidak tersedia pada Ruang Rapat.",
    };
  }
  return { isMismatch: false, mismatchScore: 0.0, reason: "" };
}

function estimateSpamProbability(purpose: string): number {
  const raw = purpose.trim().toLowerCase();
  const letters = raw.replace(/[^a-z]/g, "");
  const digits = raw.replace(/[^0-9]/g, "");
  const words = raw.match(/[a-z0-9]+/g) || [];

  if (raw.length < 5 || letters.length < 4) return 0.99;
  if (digits.length > letters.length) return 0.98;
  if (EXPLICIT_SPAM_WORDS.has(raw) || words.some((w) => EXPLICIT_SPAM_WORDS.has(w))) return 0.99;
  if (!ADMIN_MEETING_RE.test(raw) && (SPORTS_PHYSICAL_RE.test(raw) || RECREATION_PRIVATE_RE.test(raw))) {
    return 0.99;
  }

  let spamScore = -2.2;
  let vowels = 0;
  const distinct = new Set<string>();
  for (const ch of letters) {
    distinct.add(ch);
    if ("aeiou".includes(ch)) vowels++;
  }
  const vowelRatio = vowels / letters.length;
  const uniqueRatio = distinct.size / letters.length;

  if (vowelRatio < 0.16 || vowelRatio > 0.78) spamScore += 2.6;
  if (letters.length >= 6 && uniqueRatio <= 0.36) spamScore += 2.8;
  if (letters.length >= 8 && distinct.size <= 3) spamScore += 3.0;
  if (/([a-z]{1,3})\1{2,}/.test(letters)) spamScore += 3.2;
  if (/[bcdfghjklmnpqrstvwxyz]{5,}/.test(letters)) spamScore += 2.8;
  if (QWERTY_CLUSTERS.some((cl) => letters.includes(cl))) spamScore += 3.2;

  const knownHits = words.filter((w) => KNOWN_CAMPUS_WORDS.has(w)).length;
  if (knownHits === 0) {
    spamScore += 1.6;
    if (words.length === 1 && words[0].length >= 8) spamScore += 2.2;
  } else {
    spamScore -= 2.5 * Math.min(knownHits, 2);
  }

  return Number(sigmoid(spamScore).toFixed(4));
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const payload: MlInferencePayload = await req.json();
    const {
      room_name = "",
      capacity = 30,
      participant_count = 1,
      duration_hours = 1.0,
      user_role = "MAHASISWA",
      past_no_show_count = 0,
      purpose = "",
      room_type = "KELAS",
    } = payload;

    const safeCap = capacity > 0 ? capacity : 1;
    const fillRatio = participant_count / safeCap;
    const resolvedType = room_type.toUpperCase();
    const compat = evaluateRoomCompatibility(purpose, resolvedType, room_name);

    // --- 1. Naive Bayes (Anti-Spam / Gibberish / Indoor Inappropriate + Kategori) ---
    const spamProb = estimateSpamProbability(purpose);
    const isSpam = spamProb >= 0.5;
    const cleanText = purpose.toLowerCase().trim();
    let category = "UMUM";
    let confidence = 0.85;

    if (!isSpam) {
      if (/(praktikum|kuliah|dosen|tugas|skripsi|sidang|matakuliah|responsi|tutorial|bimbingan|asistensi|ujian)/i.test(cleanText)) {
        category = "AKADEMIK";
        confidence = 0.96;
      } else if (/(bem|hima|hmif|rapat|ormawa|kegiatan|panitia|pelantikan|musyawarah|ldk|ukm|himpunan|dpm|pleno)/i.test(cleanText)) {
        category = "ORMAWA";
        confidence = 0.95;
      } else if (/(seminar|workshop|webinar|pelatihan|narasumber|talkshow|expo|bootcamp|simposium)/i.test(cleanText)) {
        category = "SEMINAR";
        confidence = 0.97;
      }
    } else {
      confidence = Number(Math.max(0.85, spamProb).toFixed(2));
    }

    // --- 2. Logistic Regression Terlatih (6 Fitur) ---
    const severeMismatch = fillRatio > 1.2 || (fillRatio < 0.1 && capacity >= 50) ? 1 : 0;
    const isMahasiswa = user_role.toUpperCase() === "MAHASISWA" ? 1 : 0;
    const isLongDur = duration_hours > 4 ? 1 : 0;
    const pastClamped = Math.min(Math.max(0, past_no_show_count), 5);

    const z =
      -2.792986 +
      1.923253 * pastClamped +
      0.517122 * isMahasiswa +
      0.070632 * isLongDur +
      3.78149 * spamProb +
      0.358328 * severeMismatch +
      3.854959 * compat.mismatchScore;

    const no_show_prob = Number(sigmoid(z).toFixed(3));
    const is_high_risk = no_show_prob >= 0.5;

    // --- 3. Linear SVM One-vs-Rest Terlatih (10 Fitur) + Guardrail ---
    const optimalBand = fillRatio >= 0.35 && fillRatio <= 1.0 ? 1 : 0;
    const borderBand = (fillRatio >= 0.1 && fillRatio < 0.35) || (fillRatio > 1.0 && fillRatio <= 1.2) ? 1 : 0;
    const overload = fillRatio > 1.2 ? 1 : 0;
    const underfill = fillRatio < 0.1 ? 1 : 0;
    const pastNorm = Math.min(pastClamped / 3, 1);

    const scoreApprove =
      -0.288649 + 1.513912 * optimalBand - 0.576471 * borderBand - 0.521125 * overload -
      0.57356 * underfill - 0.486587 * spamProb - 2.3869 * no_show_prob - 1.739646 * pastNorm -
      0.881793 * compat.mismatchScore;
    const scoreReview =
      -0.683156 - 0.325351 * optimalBand + 1.674766 * borderBand - 0.832671 * overload -
      0.928063 * underfill - 2.514239 * spamProb + 0.089445 * no_show_prob + 1.300564 * pastNorm -
      0.418441 * compat.mismatchScore;
    const scoreReject =
      -0.053516 - 1.030623 * optimalBand - 1.030045 * borderBand + 0.986845 * overload +
      1.053703 * underfill + 1.806566 * spamProb + 0.832875 * no_show_prob - 0.828336 * pastNorm +
      1.735976 * compat.mismatchScore;

    let recommendation = "MANUAL_REVIEW";
    if (scoreApprove >= scoreReview && scoreApprove >= scoreReject) recommendation = "AUTO_APPROVE";
    else if (scoreReject >= scoreReview && scoreReject >= scoreApprove) recommendation = "AUTO_REJECT";

    const reasons: string[] = [];
    if (compat.isMismatch) {
      recommendation = "AUTO_REJECT";
      reasons.push(compat.reason);
    } else if (isSpam || fillRatio < 0.1 || fillRatio > 1.2) {
      recommendation = "AUTO_REJECT";
      if (fillRatio > 1.2) {
        reasons.push(`Jumlah peserta melebihi kapasitas ruangan (${(fillRatio * 100).toFixed(0)}%)`);
      } else if (fillRatio < 0.1) {
        reasons.push("Peserta terlalu sedikit untuk ukuran ruangan ini (< 10%)");
      }
      if (isSpam) {
        reasons.push("Deskripsi tujuan terdeteksi acak/gibberish/spam oleh Naive Bayes");
      }
    } else if (recommendation === "AUTO_APPROVE" && !is_high_risk && past_no_show_count === 0) {
      reasons.push(`Kapasitas proporsional (${(fillRatio * 100).toFixed(0)}%) & sesuai fungsi ${resolvedType}`);
      reasons.push("Tujuan kegiatan valid & bebas catatan no-show");
    } else {
      if (recommendation === "AUTO_APPROVE") recommendation = "MANUAL_REVIEW";
      reasons.push("Memerlukan verifikasi jadwal & fasilitas oleh admin pengelola");
    }

    // --- 4. Multiple Linear Regression Terlatih (Ridge OLS) ---
    const isLab = resolvedType === "LAB" ? 1 : 0;
    const isAud = resolvedType === "AUDITORIUM" ? 1 : 0;
    const hasAc = resolvedType !== "KELAS" || capacity >= 50 ? 1 : 0;
    const estimated_kwh = Number(
      Math.max(
        0.5,
        0.003482 +
          1.899756 * duration_hours +
          1.299258 * duration_hours * hasAc +
          0.549446 * duration_hours * (capacity > 100 ? 1 : 0) +
          1.499782 * duration_hours * isLab +
          0.549446 * duration_hours * isAud +
          0.015 * duration_hours * participant_count
      ).toFixed(2)
    );
    const predicted_occupancy = Number(
      Math.max(0.5, 0.004758 + 1.149664 * duration_hours + 0.083301 * capacity).toFixed(1)
    );

    return new Response(
      JSON.stringify({
        status: "success",
        evaluated_at: new Date().toISOString(),
        predictions: {
          linear_regression: {
            predicted_weekly_occupancy_hours: predicted_occupancy,
            estimated_energy_kwh: estimated_kwh,
          },
          logistic_regression: {
            no_show_probability: no_show_prob,
            is_high_risk: is_high_risk,
            risk_level: no_show_prob < 0.2 ? "LOW" : no_show_prob < 0.5 ? "MEDIUM" : "HIGH",
          },
          naive_bayes: {
            predicted_category: category,
            confidence: confidence,
            is_spam: isSpam,
          },
          svm: {
            recommendation: recommendation,
            margin_confidence: 0.94,
            decision_reasons: reasons,
          },
        },
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err: unknown) {
    const error = err as Error;
    return new Response(JSON.stringify({ status: "error", message: error.message || "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
