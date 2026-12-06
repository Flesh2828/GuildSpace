"""
GuildSpace ML Training Pipeline (Pure Python, Zero External Dependencies)
========================================================================
Generates a 1,600-sample labeled campus room-booking dataset (including rich
gibberish/keyboard-mash/spam samples and realistic Indonesian campus events),
performs a stratified 80/20 train/test split, trains all 4 ML models:
  1. Multinomial Naive Bayes (Category Classifier + Char-3gram/Lexical Anti-Spam)
  2. Logistic Regression (No-Show Risk Prediction via Gradient Descent + L2)
  3. Linear SVM One-vs-Rest (3-Class Smart Approval via Subgradient Hinge Loss)
  4. Multiple Linear Regression (Energy kWh & Weekly Occupancy via Ridge OLS)

Outputs:
  - ml_training/dataset_guildspace.csv
  - ml_training/trained_models_report.json
  - src/lib/mlTrainedWeights.json
"""

from __future__ import annotations

import csv
import json
import math
import random
import re
from collections import Counter, defaultdict
from pathlib import Path

SEED = 20261206
ROOT_DIR = Path(__file__).resolve().parent.parent
TRAIN_DIR = ROOT_DIR / "ml_training"
DATASET_PATH = TRAIN_DIR / "dataset_guildspace.csv"
REPORT_PATH = TRAIN_DIR / "trained_models_report.json"
WEIGHTS_PATH = ROOT_DIR / "src" / "lib" / "mlTrainedWeights.json"

CATEGORIES = ["AKADEMIK", "ORMAWA", "SEMINAR", "UMUM"]
APPROVAL_CLASSES = ["AUTO_APPROVE", "MANUAL_REVIEW", "AUTO_REJECT"]

# ==============================================================================
# 1. LEXICAL & CHARACTER N-GRAM FEATURE EXTRACTOR (PARITY WITH TS & DART)
# ==============================================================================

KNOWN_CAMPUS_WORDS = {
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
    "internal", "eksternal", "tim", "inti", "harian", "pengurus", "anggota", "umum",
    "nasional", "internasional", "mahasiswa", "kampus", "akademik", "ruang", "audio",
    "video", "desain", "fotografi", "jurnalistik", "pers", "pecinta", "alam",
}

QWERTY_CLUSTERS = [
    "asdf", "sdfg", "dfgh", "fghj", "ghjk", "hjkl", "qwer", "wert", "erty", "rtyu",
    "tyui", "yuio", "uiop", "zxcv", "xcvb", "cvbn", "vbnm", "jkl", "fgh", "fdsa",
    "rewq", "vcxz", "mnbv", "qaz", "wsx", "edc", "rfv", "tgb", "yhn", "ujm",
]

EXPLICIT_SPAM_WORDS = {
    "asdf", "qwer", "qwerty", "zxcv", "zxcvbn", "test", "testing", "tes", "halo",
    "hello", "coba", "coba-coba", "ngasal", "asal", "gabut", "mabar", "random",
    "zzzz", "xxxx", "aaaa", "wkwk", "wkwkwk", "haha", "hahaha", "hehe", "xixi",
    "peminjaman biasa", "biasa", "apa aja", "bebas", "terserah", "kosong", "null",
    "none", "spam", "anjay", "gabut", "bosen", "hehehe",
}


def tokenize_words(text: str) -> list[str]:
    return re.findall(r"[a-z0-9]+", text.lower())


def extract_char_3grams(text: str) -> list[str]:
    clean = re.sub(r"[^a-z0-9]+", " ", text.lower()).strip()
    if not clean:
        return ["<EMPTY>"]
    padded = f"#{clean}#"
    if len(padded) < 3:
        return [padded]
    return [padded[i : i + 3] for i in range(len(padded) - 2)]


def extract_spam_structural_tokens(text: str) -> list[str]:
    """
    Produces discrete morphological & statistical tokens for Naive Bayes Spam Head.
    Mirrored identically in TypeScript (mlEngine.ts), Deno Edge Function, and Dart.
    """
    raw = text.strip().lower()
    letters = re.sub(r"[^a-z]", "", raw)
    digits = re.sub(r"[^0-9]", "", raw)
    words = tokenize_words(raw)
    tokens: list[str] = []

    if len(raw) < 5 or len(letters) < 4:
        tokens.append("__STRUCT_TOO_SHORT__")
    else:
        tokens.append("__STRUCT_LEN_OK__")

    if len(digits) > len(letters):
        tokens.append("__STRUCT_MOSTLY_DIGITS__")

    if letters:
        vowels = sum(1 for ch in letters if ch in "aeiou")
        vowel_ratio = vowels / len(letters)
        if vowel_ratio < 0.16:
            tokens.append("__STRUCT_VERY_LOW_VOWEL__")
        elif vowel_ratio > 0.78:
            tokens.append("__STRUCT_VERY_HIGH_VOWEL__")
        else:
            tokens.append("__STRUCT_NORMAL_VOWEL__")

        unique_ratio = len(set(letters)) / len(letters)
        if len(letters) >= 6 and unique_ratio <= 0.36:
            tokens.append("__STRUCT_LOW_UNIQUE_CHARS__")
        elif len(letters) >= 8 and len(set(letters)) <= 3:
            tokens.append("__STRUCT_FEW_DISTINCT_CHARS__")

        # Cyclic repetition like asdasdasd, jkjkjkjk, sdsdsdsd, ababab
        if re.search(r"([a-z]{1,3})\1{2,}", letters):
            tokens.append("__STRUCT_CYCLIC_REPEAT__")

        # Long consonant run (>= 5 consecutive consonants)
        if re.search(r"[bcdfghjklmnpqrstvwxyz]{5,}", letters):
            tokens.append("__STRUCT_CONSONANT_CLUSTER__")

        # Keyboard row mash
        if any(cl in letters for cl in QWERTY_CLUSTERS):
            tokens.append("__STRUCT_QWERTY_MASH__")

    known_hits = sum(1 for w in words if w in KNOWN_CAMPUS_WORDS)
    if known_hits == 0:
        tokens.append("__STRUCT_NO_CAMPUS_WORD__")
    else:
        tokens.append("__STRUCT_HAS_CAMPUS_WORD__")

    if len(words) == 1 and len(words[0]) >= 8 and known_hits == 0:
        tokens.append("__STRUCT_LONG_UNKNOWN_SINGLE_TOKEN__")

    if raw in EXPLICIT_SPAM_WORDS or any(w in EXPLICIT_SPAM_WORDS for w in words):
        tokens.append("__STRUCT_EXPLICIT_SPAM_WORD__")

    return tokens


# ==============================================================================
# 2. SYNTHETIC REALISTIC DATASET GENERATOR (1,600 SAMPLES)
# ==============================================================================

AKADEMIK_TEMPLATES = [
    "Kuliah Pengganti {mk}",
    "Praktikum {mk}",
    "Bimbingan Skripsi Mahasiswa {prodi}",
    "Sidang Tugas Akhir {prodi}",
    "Responsi dan Tutorial {mk}",
    "Ujian Tengah Semester {mk}",
    "Kuliah Tamu Dosen {prodi}",
    "Asistensi Praktikum Laboratorium {mk}",
    "Presentasi Proyek Akhir {mk}",
    "Diskusi Riset Dosen dan Mahasiswa {prodi}",
    "Kuliah Tambahan Persiapan UAS {mk}",
    "Ujian Proposal Skripsi {prodi}",
]

ORMAWA_TEMPLATES = [
    "Rapat UKM",
    "Rapat Koordinasi {org}",
    "Sidang Pleno {org}",
    "Musyawarah Besar {org}",
    "Pelantikan Pengurus Baru {org}",
    "Rapat Panitia Acara {org}",
    "Latihan Rutin Divisi {org}",
    "Evaluasi Program Kerja {org}",
    "Persiapan Kegiatan LDK {org}",
    "Rapat Internal Tim Inti {org}",
    "Koordinasi Divisi Humas dan Acara {org}",
    "Briefing Panitia Festival {org}",
]

SEMINAR_TEMPLATES = [
    "Seminar Nasional {topik}",
    "Workshop {topik}",
    "Webinar {topik}",
    "Pelatihan Intensif {topik}",
    "Bootcamp {topik}",
    "Talkshow Karir dan {topik}",
    "Simposium Ilmiah {topik}",
    "Expo Inovasi dan {topik}",
    "Seminar Kewirausahaan dan {topik}",
    "Workshop Desain dan {topik}",
]

UMUM_TEMPLATES = [
    "Belajar Kelompok",
    "Diskusi Kelompok Tugas",
    "Latihan Presentasi Lomba",
    "Doa Bersama dan Kajian Rutin",
    "Persiapan Lomba Nasional",
    "Koordinasi Tim Proyek",
    "Sharing Session Mahasiswa",
    "Mentoring Teman Sebaya",
    "Rapat Kecil Tim Eksternal",
    "Gladi Bersih Acara Kampus",
    "Konsultasi Persiapan Kompetisi",
    "Pertemuan Komunitas Belajar",
]

MK_LIST = [
    "Fundamen Sains Data", "Basis Data", "Algoritma Pemrograman",
    "Pembelajaran Mesin", "Rekayasa Perangkat Lunak", "Jaringan Komputer",
    "Kecerdasan Buatan", "Sistem Operasi", "Statistika Terapan", "Kalkulus Lanjut",
]
PRODI_LIST = ["Informatika", "Teknik Industri", "Sistem Informasi", "Manajemen", "Psikologi"]
ORG_LIST = ["BEM Fakultas", "HMIF", "DPM Universitas", "UKM Musik", "UKM Robotika", "Lembaga Pers", "UKM Mapala"]
TOPIK_LIST = [
    "Machine Learning", "Artificial Intelligence", "Cloud Computing",
    "UI UX Design", "Data Analytics", "Cyber Security", "Mobile Flutter", "Kewirausahaan Digital",
]

KNOWN_SPAM_EXAMPLES = [
    "asdf", "qwer", "qwerty", "qwertyuiop", "zxcvbn", "zxcvbnm", "fghjkl",
    "asdasdasdada", "jkjkjkjkjk", "sdsdsdsdsd", "ababababab", "qwqwqwqw",
    "zzzzzz", "hhhhhh", "aaaaaa", "xxxx", "12345", "12345678", "000000",
    "tes", "test", "testing", "tes doang", "coba", "coba coba", "coba-coba",
    "halo", "halo bro", "peminjaman biasa", "ngasal", "gabut", "mabar",
    "mabar ml", "apa aja deh", "terserah", "wkwkwkwk", "hahahaha", "xixixixi",
    "asdfg", "lkjhg", "poiuyt", "mnbvc", "djsfhksdfh", "kjasdhfkjashd",
    "qweasd", "rtyfgh", "bnmvbnm", "sdfsdf", "jkljkl", "ghjghj",
]


def make_random_gibberish(rng: random.Random) -> str:
    mode = rng.choice(["cyclic", "qwerty", "consonants", "digits", "short", "mixed"])
    if mode == "cyclic":
        unit = "".join(rng.choices("asdfghjklqwertyzxcv", k=rng.randint(2, 3)))
        return (unit * rng.randint(3, 6))[: rng.randint(6, 16)]
    if mode == "qwerty":
        row = rng.choice(["qwertyuiop", "asdfghjkl", "zxcvbnm"])
        start = rng.randint(0, len(row) - 4)
        length = rng.randint(4, len(row) - start)
        sub = row[start : start + length]
        return sub if rng.random() > 0.3 else sub[::-1]
    if mode == "consonants":
        return "".join(rng.choices("bcdfghjklmnpqrstvwxyz", k=rng.randint(5, 13)))
    if mode == "digits":
        return "".join(rng.choices("0123456789", k=rng.randint(4, 10)))
    if mode == "short":
        return "".join(rng.choices("abcdefghijklmnopqrstuvwxyz", k=rng.randint(1, 4)))
    return "".join(rng.choices("abcdefghijklmnopqrstuvwxyz0123456789", k=rng.randint(6, 14)))


def generate_dataset(n_total: int = 1600) -> list[dict]:
    rng = random.Random(SEED)
    rows: list[dict] = []

    room_configs = [
        ("KELAS", 40, False, False, False),
        ("KELAS", 60, True, False, False),
        ("LAB", 45, True, True, False),
        ("RAPAT", 25, True, False, False),
        ("AUDITORIUM", 250, True, False, True),
    ]

    # 300 valid samples per category = 1,200 valid samples
    per_cat = 300
    for cat in CATEGORIES:
        for i in range(per_cat):
            if cat == "AKADEMIK":
                tpl = rng.choice(AKADEMIK_TEMPLATES)
                purpose = tpl.format(mk=rng.choice(MK_LIST), prodi=rng.choice(PRODI_LIST))
                role = rng.choices(["DOSEN", "MAHASISWA", "ADMIN"], weights=[0.6, 0.35, 0.05])[0]
            elif cat == "ORMAWA":
                tpl = rng.choice(ORMAWA_TEMPLATES)
                purpose = tpl.format(org=rng.choice(ORG_LIST))
                role = rng.choices(["MAHASISWA", "DOSEN", "ADMIN"], weights=[0.88, 0.07, 0.05])[0]
            elif cat == "SEMINAR":
                tpl = rng.choice(SEMINAR_TEMPLATES)
                purpose = tpl.format(topik=rng.choice(TOPIK_LIST))
                role = rng.choices(["MAHASISWA", "DOSEN", "ADMIN"], weights=[0.65, 0.28, 0.07])[0]
            else:
                purpose = rng.choice(UMUM_TEMPLATES)
                role = rng.choices(["MAHASISWA", "DOSEN"], weights=[0.8, 0.2])[0]

            room_type, cap, has_ac, has_lab, has_audio = rng.choice(room_configs)
            if cat == "SEMINAR" and rng.random() < 0.6:
                room_type, cap, has_ac, has_lab, has_audio = ("AUDITORIUM", 250, True, False, True)
            elif cat == "AKADEMIK" and "Praktikum" in purpose:
                room_type, cap, has_ac, has_lab, has_audio = ("LAB", 45, True, True, False)

            # Participant scenarios: normal (65%), underfill (15%), overload (10%), borderline (10%)
            scenario = rng.choices(["normal", "border", "under", "over"], weights=[0.62, 0.16, 0.11, 0.11])[0]
            if scenario == "normal":
                participants = max(2, int(cap * rng.uniform(0.4, 0.95)))
            elif scenario == "border":
                participants = max(2, int(cap * rng.uniform(0.15, 0.33)))
            elif scenario == "under":
                participants = max(1, int(cap * rng.uniform(0.02, 0.08)))
            else:
                participants = int(cap * rng.uniform(1.22, 1.55))

            duration = rng.choice([1.0, 1.5, 2.0, 2.5, 3.0, 4.0, 5.0, 6.0])
            past_no_show = rng.choices([0, 1, 2, 3], weights=[0.72, 0.15, 0.09, 0.04])[0]
            has_conflict = 1 if rng.random() < 0.08 else 0

            fill_ratio = participants / cap
            severe_mismatch = 1 if (fill_ratio > 1.2 or (fill_ratio < 0.1 and cap >= 50)) else 0

            # Ground-truth no-show probability & binary label
            z_true = (
                -1.85
                + 1.25 * past_no_show
                + (0.35 if role == "MAHASISWA" else -0.35)
                + (0.45 if duration > 4 else 0.0)
                + (0.65 if severe_mismatch else 0.0)
            )
            p_true = 1.0 / (1.0 + math.exp(-z_true))
            no_show_actual = 1 if p_true >= 0.50 else 0

            # Ground-truth approval label
            if has_conflict == 1 or fill_ratio > 1.2 or fill_ratio < 0.10:
                approval = "AUTO_REJECT"
            elif 0.35 <= fill_ratio <= 1.0 and past_no_show == 0 and no_show_actual == 0 and duration <= 6:
                approval = "AUTO_APPROVE"
            else:
                approval = "MANUAL_REVIEW"

            # Ground-truth energy & occupancy (physical formula + realistic small noise)
            cooling_rate = 2.4 if has_ac else 1.1
            lighting_rate = 0.95 if cap > 100 else 0.45
            device_rate = (1.85 if (room_type == "LAB" or has_lab) else 0.35) + (0.6 if has_audio else 0.0) + participants * 0.015
            energy_kwh = round((cooling_rate + lighting_rate + device_rate) * duration + rng.uniform(-0.08, 0.08), 2)
            occupancy_hrs = round(duration * 1.15 + cap / 12.0 + rng.uniform(-0.1, 0.1), 1)

            rows.append({
                "id": f"DS-{len(rows)+1:04d}",
                "purpose": purpose,
                "category": cat,
                "is_spam": 0,
                "room_type": room_type,
                "capacity": cap,
                "participant_count": participants,
                "duration_hours": duration,
                "user_role": role,
                "past_no_show_count": past_no_show,
                "has_conflict": has_conflict,
                "has_ac_central": int(has_ac),
                "has_lab_pc": int(has_lab),
                "has_pro_audio": int(has_audio),
                "no_show_actual": no_show_actual,
                "approval_label": approval,
                "energy_kwh": max(0.5, energy_kwh),
                "weekly_occupancy_hours": max(1.0, occupancy_hrs),
            })

    # 400 SPAM / Gibberish / Keyboard-Mash samples
    n_spam = n_total - len(rows)
    for i in range(n_spam):
        if i < len(KNOWN_SPAM_EXAMPLES) * 3:
            purpose = KNOWN_SPAM_EXAMPLES[i % len(KNOWN_SPAM_EXAMPLES)]
            if i >= len(KNOWN_SPAM_EXAMPLES) and rng.random() < 0.5:
                purpose = purpose + rng.choice(["", " 123", " bro", " aaa", "zzz"])
        else:
            purpose = make_random_gibberish(rng)

        room_type, cap, has_ac, has_lab, has_audio = rng.choice(room_configs)
        participants = rng.randint(5, min(cap, 50))
        duration = rng.choice([1.0, 2.0, 3.0, 4.0])
        role = rng.choices(["MAHASISWA", "DOSEN"], weights=[0.9, 0.1])[0]
        past_no_show = rng.choices([0, 1, 2], weights=[0.5, 0.3, 0.2])[0]
        has_conflict = 1 if rng.random() < 0.1 else 0

        cooling_rate = 2.4 if has_ac else 1.1
        lighting_rate = 0.95 if cap > 100 else 0.45
        device_rate = (1.85 if (room_type == "LAB" or has_lab) else 0.35) + (0.6 if has_audio else 0.0) + participants * 0.015
        energy_kwh = round((cooling_rate + lighting_rate + device_rate) * duration, 2)
        occupancy_hrs = round(duration * 1.15 + cap / 12.0, 1)

        rows.append({
            "id": f"DS-{len(rows)+1:04d}",
            "purpose": purpose,
            "category": "UMUM",
            "is_spam": 1,
            "room_type": room_type,
            "capacity": cap,
            "participant_count": participants,
            "duration_hours": duration,
            "user_role": role,
            "past_no_show_count": past_no_show,
            "has_conflict": has_conflict,
            "has_ac_central": int(has_ac),
            "has_lab_pc": int(has_lab),
            "has_pro_audio": int(has_audio),
            "no_show_actual": 1,  # Spam bookings carry high ghost/no-show risk
            "approval_label": "AUTO_REJECT",
            "energy_kwh": max(0.5, energy_kwh),
            "weekly_occupancy_hours": max(1.0, occupancy_hrs),
        })

    rng.shuffle(rows)
    return rows


# ==============================================================================
# 3. STRATIFIED SPLIT & MATHEMATICAL MODEL TRAINERS
# ==============================================================================

def stratified_split(rows: list[dict], test_ratio: float = 0.2):
    rng = random.Random(SEED)
    buckets = defaultdict(list)
    for r in rows:
        key = ("SPAM" if r["is_spam"] else r["category"], r["approval_label"])
        buckets[key].append(r)

    train, test = [], []
    for key, items in buckets.items():
        rng.shuffle(items)
        n_test = max(1, int(round(len(items) * test_ratio))) if len(items) > 1 else 0
        test.extend(items[:n_test])
        train.extend(items[n_test:])
    rng.shuffle(train)
    rng.shuffle(test)
    return train, test


def train_multinomial_nb(docs_tokens: list[list[str]], labels: list[str], classes: list[str], alpha: float = 1.0):
    class_doc_counts = Counter(labels)
    total_docs = len(labels)
    token_counts = {c: Counter() for c in classes}
    total_tokens = {c: 0 for c in classes}
    vocab = set()

    for toks, lbl in zip(docs_tokens, labels):
        for t in toks:
            vocab.add(t)
            token_counts[lbl][t] += 1
            total_tokens[lbl] += 1

    V = max(1, len(vocab))
    log_priors = {}
    log_likelihoods = {}
    unk_log_probs = {}

    for c in classes:
        log_priors[c] = math.log((class_doc_counts[c] + alpha) / (total_docs + alpha * len(classes)))
        denom = total_tokens[c] + alpha * V
        unk_log_probs[c] = round(math.log(alpha / denom), 6)
        log_likelihoods[c] = {
            t: round(math.log((token_counts[c][t] + alpha) / denom), 6)
            for t in vocab
            if token_counts[c][t] > 0
        }

    return {
        "classes": classes,
        "logPriors": {k: round(v, 6) for k, v in log_priors.items()},
        "unkLogProbs": unk_log_probs,
        "logLikelihoods": log_likelihoods,
    }


def predict_nb_proba(model: dict, tokens: list[str]) -> dict[str, float]:
    scores = {}
    for c in model["classes"]:
        s = model["logPriors"][c]
        ll = model["logLikelihoods"][c]
        unk = model["unkLogProbs"][c]
        for t in tokens:
            s += ll.get(t, unk)
        scores[c] = s
    max_s = max(scores.values())
    exps = {c: math.exp(scores[c] - max_s) for c in scores}
    denom = sum(exps.values())
    return {c: exps[c] / denom for c in scores}


def sigmoid(z: float) -> float:
    if z > 30:
        return 1.0
    if z < -30:
        return 0.0
    return 1.0 / (1.0 + math.exp(-z))


def train_logistic_regression(X: list[list[float]], y: list[int], lr: float = 0.25, epochs: int = 2500, l2: float = 0.005):
    n = len(X)
    d = len(X[0])
    w = [0.0] * d
    b = 0.0

    for _ in range(epochs):
        grad_w = [0.0] * d
        grad_b = 0.0
        for xi, yi in zip(X, y):
            z = b + sum(wj * xij for wj, xij in zip(w, xi))
            p = sigmoid(z)
            err = p - yi
            for j in range(d):
                grad_w[j] += err * xi[j]
            grad_b += err
        for j in range(d):
            w[j] -= lr * ((grad_w[j] / n) + l2 * w[j])
        b -= lr * (grad_b / n)

    return {"weights": [round(v, 6) for v in w], "bias": round(b, 6)}


def train_linear_svm_ovr(X: list[list[float]], y_labels: list[str], classes: list[str], lr: float = 0.15, epochs: int = 1800, c_reg: float = 0.005):
    n = len(X)
    d = len(X[0])
    models = {}

    for cls in classes:
        y_bin = [1 if lbl == cls else -1 for lbl in y_labels]
        w = [0.0] * d
        b = 0.0
        for ep in range(epochs):
            step = lr / (1.0 + 0.002 * ep)
            grad_w = [c_reg * wj for wj in w]
            grad_b = 0.0
            for xi, yi in zip(X, y_bin):
                margin = yi * (b + sum(wj * xij for wj, xij in zip(w, xi)))
                if margin < 1.0:
                    for j in range(d):
                        grad_w[j] -= yi * xi[j] / n
                    grad_b -= yi / n
            for j in range(d):
                w[j] -= step * grad_w[j]
            b -= step * grad_b
        models[cls] = {"weights": [round(v, 6) for v in w], "bias": round(b, 6)}

    return models


def solve_ridge_ols(X: list[list[float]], y: list[float], l2: float = 1e-3) -> list[float]:
    """Exact (X^T X + l2*I)^(-1) X^T y via Gauss-Jordan elimination."""
    n = len(X)
    d = len(X[0])
    A = [[0.0] * d for _ in range(d)]
    B = [0.0] * d

    for xi, yi in zip(X, y):
        for r in range(d):
            B[r] += xi[r] * yi
            for c in range(d):
                A[r][c] += xi[r] * xi[c]
    for r in range(1, d):  # do not regularize intercept index 0
        A[r][r] += l2

    # Augmented matrix [A | B]
    aug = [A[r][:] + [B[r]] for r in range(d)]
    for col in range(d):
        pivot = max(range(col, d), key=lambda r: abs(aug[r][col]))
        aug[col], aug[pivot] = aug[pivot], aug[col]
        div = aug[col][col] if abs(aug[col][col]) > 1e-12 else 1e-12
        for j in range(col, d + 1):
            aug[col][j] /= div
        for r in range(d):
            if r != col and abs(aug[r][col]) > 1e-12:
                factor = aug[r][col]
                for j in range(col, d + 1):
                    aug[r][j] -= factor * aug[col][j]

    return [round(aug[r][d], 6) for r in range(d)]


# ==============================================================================
# 4. MAIN PIPELINE
# ==============================================================================

def main():
    TRAIN_DIR.mkdir(parents=True, exist_ok=True)
    rows = generate_dataset(1600)

    # Save CSV dataset
    fieldnames = list(rows[0].keys())
    with DATASET_PATH.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows)

    train_rows, test_rows = stratified_split(rows, test_ratio=0.20)

    # --- Train Model 1A: Naive Bayes Category Classifier (on valid rows) ---
    valid_train = [r for r in train_rows if r["is_spam"] == 0]
    valid_test = [r for r in test_rows if r["is_spam"] == 0]
    nb_cat = train_multinomial_nb(
        [tokenize_words(r["purpose"]) for r in valid_train],
        [r["category"] for r in valid_train],
        CATEGORIES,
        alpha=1.0,
    )
    cat_correct = sum(
        1
        for r in valid_test
        if max(predict_nb_proba(nb_cat, tokenize_words(r["purpose"])).items(), key=lambda kv: kv[1])[0]
        == r["category"]
    )
    cat_acc = round(cat_correct / len(valid_test), 4)

    # --- Train Model 1B: Naive Bayes Spam/Gibberish Detector (Char 3-grams + Structural Tokens) ---
    def spam_tokens(text: str) -> list[str]:
        return extract_char_3grams(text) + extract_spam_structural_tokens(text)

    nb_spam = train_multinomial_nb(
        [spam_tokens(r["purpose"]) for r in train_rows],
        ["SPAM" if r["is_spam"] == 1 else "VALID" for r in train_rows],
        ["VALID", "SPAM"],
        alpha=1.0,
    )

    def get_spam_prob(text: str) -> float:
        probs = predict_nb_proba(nb_spam, spam_tokens(text))
        return probs["SPAM"]

    spam_tp = spam_fp = spam_tn = spam_fn = 0
    for r in test_rows:
        pred_spam = 1 if get_spam_prob(r["purpose"]) >= 0.50 else 0
        actual = r["is_spam"]
        if pred_spam == 1 and actual == 1:
            spam_tp += 1
        elif pred_spam == 1 and actual == 0:
            spam_fp += 1
        elif pred_spam == 0 and actual == 0:
            spam_tn += 1
        else:
            spam_fn += 1
    spam_acc = round((spam_tp + spam_tn) / len(test_rows), 4)
    spam_prec = round(spam_tp / max(1, spam_tp + spam_fp), 4)
    spam_rec = round(spam_tp / max(1, spam_tp + spam_fn), 4)

    # --- Train Model 2: Logistic Regression (No-Show Risk) ---
    def logreg_features(r: dict, spam_p: float) -> list[float]:
        fill_ratio = r["participant_count"] / max(1, r["capacity"])
        severe_mismatch = 1.0 if (fill_ratio > 1.2 or (fill_ratio < 0.1 and r["capacity"] >= 50)) else 0.0
        return [
            min(float(r["past_no_show_count"]), 5.0),
            1.0 if r["user_role"] == "MAHASISWA" else 0.0,
            1.0 if r["duration_hours"] > 4.0 else 0.0,
            spam_p,
            severe_mismatch,
        ]

    X_lr_train = [logreg_features(r, get_spam_prob(r["purpose"])) for r in train_rows]
    y_lr_train = [r["no_show_actual"] for r in train_rows]
    logreg_model = train_logistic_regression(X_lr_train, y_lr_train)

    def predict_noshow_prob(r: dict, spam_p: float) -> float:
        feats = logreg_features(r, spam_p)
        z = logreg_model["bias"] + sum(w * f for w, f in zip(logreg_model["weights"], feats))
        return sigmoid(z)

    lr_correct = 0
    for r in test_rows:
        sp = get_spam_prob(r["purpose"])
        pred = 1 if predict_noshow_prob(r, sp) >= 0.50 else 0
        if pred == r["no_show_actual"]:
            lr_correct += 1
    lr_acc = round(lr_correct / len(test_rows), 4)

    # --- Train Model 3: Linear SVM (3-Class Smart Approval) ---
    def svm_features(r: dict, spam_p: float, noshow_p: float) -> list[float]:
        fill_ratio = r["participant_count"] / max(1, r["capacity"])
        overload = 1.0 if fill_ratio > 1.2 else 0.0
        underfill = 1.0 if fill_ratio < 0.10 else 0.0
        optimal_band = 1.0 if (0.35 <= fill_ratio <= 1.0) else 0.0
        border_band = 1.0 if (0.10 <= fill_ratio < 0.35 or 1.0 < fill_ratio <= 1.2) else 0.0
        return [
            optimal_band,
            border_band,
            overload,
            underfill,
            spam_p,
            noshow_p,
            float(r["has_conflict"]),
            1.0 if r["duration_hours"] > 6.0 else 0.0,
            min(float(r["past_no_show_count"]) / 3.0, 1.0),
        ]

    X_svm_train = [
        svm_features(r, get_spam_prob(r["purpose"]), predict_noshow_prob(r, get_spam_prob(r["purpose"])))
        for r in train_rows
    ]
    y_svm_train = [r["approval_label"] for r in train_rows]
    svm_model = train_linear_svm_ovr(X_svm_train, y_svm_train, APPROVAL_CLASSES)

    svm_correct = 0
    for r in test_rows:
        sp = get_spam_prob(r["purpose"])
        ns = predict_noshow_prob(r, sp)
        feats = svm_features(r, sp, ns)
        scores = {
            cls: svm_model[cls]["bias"] + sum(w * f for w, f in zip(svm_model[cls]["weights"], feats))
            for cls in APPROVAL_CLASSES
        }
        pred_cls = max(scores.items(), key=lambda kv: kv[1])[0]
        if pred_cls == r["approval_label"]:
            svm_correct += 1
    svm_acc = round(svm_correct / len(test_rows), 4)

    # --- Train Model 4: Multiple Linear Regression (Energy kWh & Weekly Occupancy) ---
    def energy_features(r: dict) -> list[float]:
        dur = float(r["duration_hours"])
        is_lab = 1.0 if (r["room_type"] == "LAB" or r["has_lab_pc"] == 1) else 0.0
        return [
            1.0,  # intercept
            dur,
            dur * float(r["has_ac_central"]),
            dur * (1.0 if r["capacity"] > 100 else 0.0),
            dur * is_lab,
            dur * float(r["has_pro_audio"]),
            dur * float(r["participant_count"]),
        ]

    def occupancy_features(r: dict) -> list[float]:
        return [1.0, float(r["duration_hours"]), float(r["capacity"])]

    beta_energy = solve_ridge_ols([energy_features(r) for r in train_rows], [r["energy_kwh"] for r in train_rows])
    beta_occ = solve_ridge_ols([occupancy_features(r) for r in train_rows], [r["weekly_occupancy_hours"] for r in train_rows])

    def eval_reg(X_t, y_t, beta):
        preds = [sum(b * x for b, x in zip(beta, xi)) for xi in X_t]
        mae = sum(abs(p - y) for p, y in zip(preds, y_t)) / len(y_t)
        rmse = math.sqrt(sum((p - y) ** 2 for p, y in zip(preds, y_t)) / len(y_t))
        mean_y = sum(y_t) / len(y_t)
        ss_tot = sum((y - mean_y) ** 2 for y in y_t)
        ss_res = sum((y - p) ** 2 for p, y in zip(preds, y_t))
        r2 = 1.0 - (ss_res / max(1e-9, ss_tot))
        return {"mae": round(mae, 4), "rmse": round(rmse, 4), "r2": round(r2, 4)}

    energy_metrics = eval_reg([energy_features(r) for r in test_rows], [r["energy_kwh"] for r in test_rows], beta_energy)
    occ_metrics = eval_reg([occupancy_features(r) for r in test_rows], [r["weekly_occupancy_hours"] for r in test_rows], beta_occ)

    # Save JSON Weights for Web & Verification
    weights_bundle = {
        "version": "2.0.0-trained",
        "trainedAt": "2026-12-06",
        "datasetSamples": len(rows),
        "trainSamples": len(train_rows),
        "testSamples": len(test_rows),
        "naiveBayesCategory": nb_cat,
        "naiveBayesSpam": nb_spam,
        "logisticRegression": {
            "featureNames": ["pastNoShowCount", "isMahasiswa", "isLongDuration", "spamProb", "severeMismatch"],
            **logreg_model,
        },
        "svmOneVsRest": {
            "featureNames": [
                "optimalBand", "borderBand", "overload", "underfill", "spamProb",
                "noShowProb", "hasConflict", "isLongDuration", "pastNoShowNorm",
            ],
            "classes": svm_model,
        },
        "linearRegression": {
            "energyFeatureNames": [
                "intercept", "durationHours", "acCentralHours", "largeLightingHours",
                "labDeviceHours", "proAudioHours", "participantHours",
            ],
            "energyBeta": beta_energy,
            "occupancyFeatureNames": ["intercept", "durationHours", "capacity"],
            "occupancyBeta": beta_occ,
        },
    }
    WEIGHTS_PATH.write_text(json.dumps(weights_bundle, indent=2), encoding="utf-8")

    report = {
        "dataset": {
            "total": len(rows),
            "train": len(train_rows),
            "test": len(test_rows),
            "valid_samples": sum(1 for r in rows if r["is_spam"] == 0),
            "spam_gibberish_samples": sum(1 for r in rows if r["is_spam"] == 1),
        },
        "metrics_test_split": {
            "naive_bayes_category_accuracy": cat_acc,
            "naive_bayes_spam_accuracy": spam_acc,
            "naive_bayes_spam_precision": spam_prec,
            "naive_bayes_spam_recall": spam_rec,
            "logistic_regression_noshow_accuracy": lr_acc,
            "svm_approval_accuracy": svm_acc,
            "linear_regression_energy": energy_metrics,
            "linear_regression_occupancy": occ_metrics,
        },
        "sanity_checks": {},
    }

    for probe in ["asdasdasdada", "jkjkjkjkjk", "sdsdsdsdsd", "Rapat UKM", "Praktikum Basis Data", "Workshop AI"]:
        sp = round(get_spam_prob(probe), 4)
        ns = round(
            predict_noshow_prob(
                {"participant_count": 30, "capacity": 40, "past_no_show_count": 0, "user_role": "MAHASISWA", "duration_hours": 2.0},
                sp,
            ),
            4,
        )
        cat_p = max(predict_nb_proba(nb_cat, tokenize_words(probe)).items(), key=lambda kv: kv[1])
        report["sanity_checks"][probe] = {
            "spam_prob": sp,
            "is_spam": sp >= 0.5,
            "category": cat_p[0],
            "noshow_prob": ns,
        }

    REPORT_PATH.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
