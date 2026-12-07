export const UII_INSTITUTION_NAME = 'Universitas Islam Indonesia';

export interface UiiFaculty {
  id: string;
  name: string;
  programs: string[];
}

export const UII_FACULTIES: UiiFaculty[] = [
  {
    id: 'fti',
    name: 'Fakultas Teknologi Industri (FTI)',
    programs: [
      'Informatika',
      'Teknik Industri',
      'Teknik Mesin',
      'Teknik Elektro',
      'Teknik Kimia',
      'Rekayasa Tekstil',
    ],
  },
  {
    id: 'fbe',
    name: 'Fakultas Bisnis dan Ekonomika (FBE)',
    programs: [
      'Manajemen',
      'Akuntansi',
      'Ekonomi Pembangunan',
      'Perbankan dan Keuangan',
    ],
  },
  {
    id: 'fh',
    name: 'Fakultas Hukum (FH)',
    programs: ['Hukum', 'Hukum Bisnis'],
  },
  {
    id: 'fiai',
    name: 'Fakultas Ilmu Agama Islam (FIAI)',
    programs: [
      'Pendidikan Agama Islam',
      'Hukum Keluarga (Ahwal Syakhshiyah)',
      'Ekonomi Islam',
    ],
  },
  {
    id: 'fmipa',
    name: 'Fakultas Matematika dan Ilmu Pengetahuan Alam (FMIPA)',
    programs: [
      'Statistika',
      'Kimia',
      'Farmasi',
      'Pendidikan Kimia',
    ],
  },
  {
    id: 'fk',
    name: 'Fakultas Kedokteran (FK)',
    programs: ['Kedokteran', 'Profesi Dokter'],
  },
  {
    id: 'ftsp',
    name: 'Fakultas Teknik Sipil dan Perencanaan (FTSP)',
    programs: ['Teknik Sipil', 'Arsitektur', 'Teknik Lingkungan'],
  },
  {
    id: 'fpsb',
    name: 'Fakultas Psikologi dan Ilmu Sosial Budaya (FPSB)',
    programs: [
      'Psikologi',
      'Ilmu Komunikasi',
      'Hubungan Internasional',
      'Pendidikan Bahasa Inggris',
    ],
  },
];

export const UII_COHORT_YEARS: string[] = [
  'Angkatan 2026',
  'Angkatan 2025',
  'Angkatan 2024',
  'Angkatan 2023',
  'Angkatan 2022',
  'Angkatan 2021',
  'Angkatan 2020',
  'Angkatan 2019',
];

export interface UiiEmailClassification {
  category: 'UII_STUDENT' | 'UII_STAFF' | 'EXTERNAL_GOOGLE';
  label: string;
  isOfficialUiiDomain: boolean;
}

export function detectUiiEmailBadge(email?: string | null): UiiEmailClassification {
  const clean = String(email || '').trim().toLowerCase();
  if (clean.endsWith('@students.uii.ac.id')) {
    return {
      category: 'UII_STUDENT',
      label: 'Email Resmi Mahasiswa UII',
      isOfficialUiiDomain: true,
    };
  }
  if (clean.endsWith('@uii.ac.id')) {
    return {
      category: 'UII_STAFF',
      label: 'Email Resmi Dosen/Staf UII',
      isOfficialUiiDomain: true,
    };
  }
  return {
    category: 'EXTERNAL_GOOGLE',
    label: 'Email Google Umum (Wajib Verifikasi KTM/KTD)',
    isOfficialUiiDomain: false,
  };
}
