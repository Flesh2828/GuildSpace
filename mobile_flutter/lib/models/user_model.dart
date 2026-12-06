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
  });

  factory UserModel.fromJson(Map<String, dynamic> json) {
    final normalizedRole = (json['role'] as String? ?? 'MAHASISWA').trim().toUpperCase();
    return UserModel(
      id: json['id'] as String,
      name: (json['full_name'] as String?) ??
          (json['name'] as String?) ??
          'Pengguna',
      email: json['email'] as String? ?? '',
      role: normalizedRole.isEmpty ? 'MAHASISWA' : normalizedRole,
      department: json['department'] as String?,
      phone: json['phone'] as String?,
      avatarUrl: json['avatar_url'] as String?,
      nimNip: json['nim_nip'] as String?,
      authProvider:
          (json['auth_provider'] as String? ?? 'GCP_GOOGLE').toUpperCase(),
      ssoVerified: json['sso_verified'] as bool? ?? true,
    );
  }

  bool get isAdmin => role == 'ADMIN';
  bool get isDosen => role == 'DOSEN';
  bool get isPengelola => role == 'ADMIN' || role == 'DOSEN';

  UserModel copyWith({
    String? name,
    String? avatarUrl,
    bool clearAvatar = false,
  }) {
    return UserModel(
      id: id,
      name: name ?? this.name,
      email: email,
      role: role,
      department: department,
      phone: phone,
      avatarUrl: clearAvatar ? null : (avatarUrl ?? this.avatarUrl),
      nimNip: nimNip,
      authProvider: authProvider,
      ssoVerified: ssoVerified,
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
