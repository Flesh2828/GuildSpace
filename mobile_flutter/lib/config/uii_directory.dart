class UiiFaculty {
  final String id;
  final String name;
  final List<String> programs;

  const UiiFaculty({
    required this.id,
    required this.name,
    required this.programs,
  });
}

class UiiDirectory {
  static const String institutionName = 'Universitas Islam Indonesia';

  static const List<UiiFaculty> faculties = [
    UiiFaculty(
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
    ),
    UiiFaculty(
      id: 'fbe',
      name: 'Fakultas Bisnis dan Ekonomika (FBE)',
      programs: [
        'Manajemen',
        'Akuntansi',
        'Ekonomi Pembangunan',
        'Perbankan dan Keuangan',
      ],
    ),
    UiiFaculty(
      id: 'fh',
      name: 'Fakultas Hukum (FH)',
      programs: ['Hukum', 'Hukum Bisnis'],
    ),
    UiiFaculty(
      id: 'fiai',
      name: 'Fakultas Ilmu Agama Islam (FIAI)',
      programs: [
        'Pendidikan Agama Islam',
        'Hukum Keluarga (Ahwal Syakhshiyah)',
        'Ekonomi Islam',
      ],
    ),
    UiiFaculty(
      id: 'fmipa',
      name: 'Fakultas Matematika dan Ilmu Pengetahuan Alam (FMIPA)',
      programs: [
        'Statistika',
        'Kimia',
        'Farmasi',
        'Pendidikan Kimia',
      ],
    ),
    UiiFaculty(
      id: 'fk',
      name: 'Fakultas Kedokteran (FK)',
      programs: ['Kedokteran', 'Profesi Dokter'],
    ),
    UiiFaculty(
      id: 'ftsp',
      name: 'Fakultas Teknik Sipil dan Perencanaan (FTSP)',
      programs: ['Teknik Sipil', 'Arsitektur', 'Teknik Lingkungan'],
    ),
    UiiFaculty(
      id: 'fpsb',
      name: 'Fakultas Psikologi dan Ilmu Sosial Budaya (FPSB)',
      programs: [
        'Psikologi',
        'Ilmu Komunikasi',
        'Hubungan Internasional',
        'Pendidikan Bahasa Inggris',
      ],
    ),
  ];

  static const List<String> cohortYears = [
    'Angkatan 2026',
    'Angkatan 2025',
    'Angkatan 2024',
    'Angkatan 2023',
    'Angkatan 2022',
    'Angkatan 2021',
    'Angkatan 2020',
    'Angkatan 2019',
  ];

  static ({bool isOfficial, String label}) classifyEmail(String email) {
    final clean = email.trim().toLowerCase();
    if (clean.endsWith('@students.uii.ac.id')) {
      return (isOfficial: true, label: 'Email Resmi Mahasiswa UII');
    }
    if (clean.endsWith('@uii.ac.id')) {
      return (isOfficial: true, label: 'Email Resmi Dosen/Staf UII');
    }
    return (
      isOfficial: false,
      label: 'Email Google Umum (Wajib Verifikasi KTM/KTD)',
    );
  }
}
