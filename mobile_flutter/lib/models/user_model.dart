import '../config/uii_directory.dart';

class UserModel {
  final String id;
  final String name;
  final String email;
  final String role; // 'ADMIN', 'MAHASISWA', 'DOSEN', 'STAF'
  final String? department;
  final String? phone;
  final String? avatarUrl;
  final String? nimNip;
  final String authProvider; // 'EMAIL', 'CAMPUS_SSO', 'GCP_GOOGLE', 'SUPABASE_AUTH'
  final bool ssoVerified;

  // UII Single-Campus Identity Verification Fields
  final String verificationStatus; // 'UNVERIFIED', 'PENDING', 'APPROVED', 'REJECTED'
  final String? requestedRole; // 'MAHASISWA', 'DOSEN'
  final String institution;
  final String? faculty;
  final String? studyProgram;
  final String? cohortYear;
  final String? idCardUrl;
  final String? idCardType; // 'KTM', 'KTD'
  final String? verificationSubmittedAt;
  final String? verifiedAt;
  final String? verificationRejectionReason;

  UserModel({
    required this.id,
    required this.name,
    required this.email,
    required this.role,
    this.department,
    this.phone,
    this.avatarUrl,
    this.nimNip,
    this.authProvider = 'EMAIL',
    this.ssoVerified = false,
    this.verificationStatus = 'UNVERIFIED',
    this.requestedRole,
    this.institution = UiiDirectory.institutionName,
    this.faculty,
    this.studyProgram,
    this.cohortYear,
    this.idCardUrl,
    this.idCardType,
    this.verificationSubmittedAt,
    this.verifiedAt,
    this.verificationRejectionReason,
  });

  factory UserModel.fromJson(Map<String, dynamic> json) {
    final rawRole = (json['role'] as String? ?? 'MAHASISWA').trim().toUpperCase();
    final normalizedRole = rawRole.isEmpty ? 'MAHASISWA' : rawRole;
    final rawVerif =
        (json['verification_status'] as String? ?? '').trim().toUpperCase();
    final normalizedVerif = normalizedRole == 'ADMIN'
        ? 'APPROVED'
        : (['APPROVED', 'PENDING', 'REJECTED'].contains(rawVerif)
            ? rawVerif
            : 'UNVERIFIED');

    final rawReqRole =
        (json['requested_role'] as String?)?.trim().toUpperCase();
    final rawCardType =
        (json['id_card_type'] as String?)?.trim().toUpperCase();

    return UserModel(
      id: json['id'] as String,
      name: (json['full_name'] as String?) ??
          (json['name'] as String?) ??
          'Pengguna',
      email: json['email'] as String? ?? '',
      role: normalizedRole,
      department: json['department'] as String?,
      phone: json['phone'] as String?,
      avatarUrl: json['avatar_url'] as String?,
      nimNip: json['nim_nip'] as String?,
      authProvider:
          (json['auth_provider'] as String? ?? 'GCP_GOOGLE').toUpperCase(),
      ssoVerified: json['sso_verified'] as bool? ?? true,
      verificationStatus: normalizedVerif,
      requestedRole:
          (rawReqRole == 'DOSEN' || rawReqRole == 'MAHASISWA')
              ? rawReqRole
              : null,
      institution:
          (json['institution'] as String?)?.trim().isNotEmpty == true
              ? (json['institution'] as String).trim()
              : UiiDirectory.institutionName,
      faculty: json['faculty'] as String?,
      studyProgram: json['study_program'] as String?,
      cohortYear: json['cohort_year'] as String?,
      idCardUrl: json['id_card_url'] as String?,
      idCardType:
          (rawCardType == 'KTD' || rawCardType == 'KTM') ? rawCardType : null,
      verificationSubmittedAt: json['verification_submitted_at']?.toString(),
      verifiedAt: json['verified_at']?.toString(),
      verificationRejectionReason:
          json['verification_rejection_reason'] as String?,
    );
  }

  bool get isAdmin => role == 'ADMIN';
  bool get isDosen => role == 'DOSEN';
  bool get isPengelola => role == 'ADMIN' || role == 'DOSEN';
  bool get isIdentityVerified => isAdmin || verificationStatus == 'APPROVED';

  UserModel copyWith({
    String? name,
    String? phone,
    bool clearPhone = false,
    String? avatarUrl,
    bool clearAvatar = false,
    String? verificationStatus,
  }) {
    return UserModel(
      id: id,
      name: name ?? this.name,
      email: email,
      role: role,
      department: department,
      phone: clearPhone ? null : (phone ?? this.phone),
      avatarUrl: clearAvatar ? null : (avatarUrl ?? this.avatarUrl),
      nimNip: nimNip,
      authProvider: authProvider,
      ssoVerified: ssoVerified,
      verificationStatus: verificationStatus ?? this.verificationStatus,
      requestedRole: requestedRole,
      institution: institution,
      faculty: faculty,
      studyProgram: studyProgram,
      cohortYear: cohortYear,
      idCardUrl: idCardUrl,
      idCardType: idCardType,
      verificationSubmittedAt: verificationSubmittedAt,
      verifiedAt: verifiedAt,
      verificationRejectionReason: verificationRejectionReason,
    );
  }

  String get roleLabel {
    switch (role) {
      case 'ADMIN':
        return 'Administrator';
      case 'DOSEN':
        return 'Dosen';
      case 'STAF':
        return 'Staf Kampus';
      case 'MAHASISWA':
      default:
        return 'Mahasiswa';
    }
  }
}
