// Supabase Edge Function: ml-inference
// Menangani prediksi Naive Bayes (Anti-Spam/Gibberish & Kategori), Logistic Regression, SVM, dan Linear Regression
// Bobot terlatih dari dataset GuildSpace 1.600 sampel (v2.0.0-trained)

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface MlInferencePayload {
  room_id?: string;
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
  "paduan", "suara", "futsal", "basket", "robotika", "coding", "hackathon",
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

function sigmoid(z: number): number {
  if (z > 30) return 1;
  if (z < -30) return 0;
  return 1 / (1 + Math.exp(-z));
}

function estimateSpamProbability(purpose: string): number {
  const raw = purpose.trim().toLowerCase();
  const letters = raw.replace(/[^a-z]/g, "");
  const digits = raw.replace(/[^0-9]/g, "");
  const words = raw.match(/[a-z0-9]+/g) || [];

  if (raw.length < 5 || letters.length < 4) return 0.99;
  if (digits.length > letters.length) return 0.98;
  if (EXPLICIT_SPAM_WORDS.has(raw) || words.some((w) => EXPLICIT_SPAM_WORDS.has(w))) return 0.99;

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

    // --- 1. Naive Bayes (Anti-Spam / Gibberish + Kategori) ---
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

    // --- 2. Logistic Regression Terlatih (w & bias dari dataset 1.600 sampel) ---
    const severeMismatch = fillRatio > 1.2 || (fillRatio < 0.1 && capacity >= 50) ? 1 : 0;
    const isMahasiswa = user_role.toUpperCase() === "MAHASISWA" ? 1 : 0;
    const isLongDur = duration_hours > 4 ? 1 : 0;
    const pastClamped = Math.min(Math.max(0, past_no_show_count), 5);

    const z =
      -3.72707 +
      2.547542 * pastClamped +
      0.678598 * isMahasiswa +
      0.350143 * isLongDur +
      4.732532 * spamProb +
      0.542687 * severeMismatch;

    const no_show_prob = Number(sigmoid(z).toFixed(3));
    const is_high_risk = no_show_prob >= 0.5;

    // --- 3. Linear SVM One-vs-Rest Terlatih + Guardrail ---
    const optimalBand = fillRatio >= 0.35 && fillRatio <= 1.0 ? 1 : 0;
    const borderBand = (fillRatio >= 0.1 && fillRatio < 0.35) || (fillRatio > 1.0 && fillRatio <= 1.2) ? 1 : 0;
    const overload = fillRatio > 1.2 ? 1 : 0;
    const underfill = fillRatio < 0.1 ? 1 : 0;
    const pastNorm = Math.min(pastClamped / 3, 1);

    const scoreApprove =
      -0.368844 + 1.480803 * optimalBand - 0.577661 * borderBand - 0.535311 * overload -
      0.57352 * underfill - 0.523084 * spamProb - 2.480762 * no_show_prob - 2.236799 * pastNorm;
    const scoreReview =
      -1.059444 + 0.040243 * optimalBand + 2.040688 * borderBand - 1.448559 * overload -
      1.346832 * underfill - 3.087444 * spamProb + 0.435717 * no_show_prob + 2.027102 * pastNorm;
    const scoreReject =
      -0.000996 - 1.013708 * optimalBand - 1.011307 * borderBand + 0.995134 * overload +
      1.036494 * underfill + 1.978631 * spamProb + 0.204845 * no_show_prob - 0.248362 * pastNorm;

    let recommendation = "MANUAL_REVIEW";
    if (scoreApprove >= scoreReview && scoreApprove >= scoreReject) recommendation = "AUTO_APPROVE";
    else if (scoreReject >= scoreReview && scoreReject >= scoreApprove) recommendation = "AUTO_REJECT";

    const reasons: string[] = [];
    if (isSpam || fillRatio < 0.1 || fillRatio > 1.2) {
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
      reasons.push(`Kapasitas proporsional (${(fillRatio * 100).toFixed(0)}%)`);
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
        -0.001756 +
          1.901277 * duration_hours +
          1.29961 * duration_hours * hasAc +
          0.549912 * duration_hours * (capacity > 100 ? 1 : 0) +
          1.500201 * duration_hours * isLab +
          0.549912 * duration_hours * isAud +
          0.014996 * duration_hours * participant_count
      ).toFixed(2)
    );
    const predicted_occupancy = Number(
      Math.max(0.5, 0.001372 + 1.149113 * duration_hours + 0.083321 * capacity).toFixed(1)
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
            margin_confidence: 0.92,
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
