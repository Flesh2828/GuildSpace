import { IdentityVerificationStatus, User, UserRole } from '@/types';
import { UII_INSTITUTION_NAME } from '@/lib/uiiDirectory';

/**
 * Normalizes a Supabase profile role string (lowercase or uppercase)
 * into GuildSpace's canonical UserRole enum.
 */
export function normalizeProfileRole(rawRole?: string | null): UserRole {
  const normalized = String(rawRole || '').trim().toUpperCase();
  if (normalized === 'ADMIN') return 'ADMIN';
  if (normalized === 'DOSEN') return 'DOSEN';
  if (normalized === 'STAF') return 'STAF';
  return 'MAHASISWA';
}

export function normalizeVerificationStatus(
  rawStatus?: string | null,
  role?: UserRole
): IdentityVerificationStatus {
  if (role === 'ADMIN') return 'APPROVED';
  const normalized = String(rawStatus || '').trim().toUpperCase();
  if (normalized === 'APPROVED') return 'APPROVED';
  if (normalized === 'PENDING') return 'PENDING';
  if (normalized === 'REJECTED') return 'REJECTED';
  return 'UNVERIFIED';
}

export function isUserIdentityVerified(user?: Pick<User, 'role' | 'verificationStatus'> | null): boolean {
  if (!user) return false;
  if (isAdminRole(user.role)) return true;
  return user.verificationStatus === 'APPROVED';
}

/**
 * Returns true if the role has management/approval privileges (Admin Sarpras or Dosen).
 */
export function isPengelolaRole(role?: UserRole | string | null): boolean {
  const normalized = normalizeProfileRole(role);
  return normalized === 'ADMIN' || normalized === 'DOSEN';
}

/**
 * Returns true strictly for Admin / Sarpras privileges (e.g., room configuration).
 */
export function isAdminRole(role?: UserRole | string | null): boolean {
  return normalizeProfileRole(role) === 'ADMIN';
}

/**
 * Human-readable Indonesian role label for badges and headers.
 */
export function getRoleDisplayLabel(role?: UserRole | string | null): string {
  switch (normalizeProfileRole(role)) {
    case 'ADMIN':
      return 'Admin Sarpras';
    case 'DOSEN':
      return 'Dosen / Pengelola';
    case 'STAF':
      return 'Staf Kampus';
    case 'MAHASISWA':
    default:
      return 'Mahasiswa';
  }
}

export interface SupabaseAuthUserLike {
  id: string;
  email?: string | null;
  user_metadata?: Record<string, unknown>;
}

/**
 * Maps an authenticated Supabase Auth user + `public.profiles` row into GuildSpace's User model.
 */
export function mapSupabaseProfileToUser(
  authUser: SupabaseAuthUserLike,
  profileRow: Record<string, unknown> | null
): User {
  const meta = authUser.user_metadata || {};
  const email = String(profileRow?.email || authUser.email || '').trim().toLowerCase();
  const role = normalizeProfileRole(profileRow?.role ? String(profileRow.role) : null);

  const fallbackName = email ? email.split('@')[0] : 'Pengguna GuildSpace';
  const name = String(
    profileRow?.full_name ||
      profileRow?.name ||
      meta.full_name ||
      meta.name ||
      fallbackName
  );

  const avatarUrl =
    (profileRow?.avatar_url ? String(profileRow.avatar_url) : undefined) ||
    (meta.avatar_url ? String(meta.avatar_url) : undefined) ||
    (meta.picture ? String(meta.picture) : undefined);

  const defaultDept =
    role === 'ADMIN'
      ? 'Biro Sarana & Prasarana (Sarpras) UII'
      : role === 'DOSEN'
      ? 'Dosen / Pengelola Akademik UII'
      : 'Civitas Akademika Universitas Islam Indonesia';

  const verificationStatus = normalizeVerificationStatus(
    profileRow?.verification_status ? String(profileRow.verification_status) : null,
    role
  );

  const rawRequestedRole = profileRow?.requested_role
    ? String(profileRow.requested_role).trim().toUpperCase()
    : '';
  const requestedRole: 'MAHASISWA' | 'DOSEN' | undefined =
    rawRequestedRole === 'DOSEN'
      ? 'DOSEN'
      : rawRequestedRole === 'MAHASISWA'
      ? 'MAHASISWA'
      : undefined;

  const rawIdCardType = profileRow?.id_card_type
    ? String(profileRow.id_card_type).trim().toUpperCase()
    : '';
  const idCardType: 'KTM' | 'KTD' | undefined =
    rawIdCardType === 'KTD'
      ? 'KTD'
      : rawIdCardType === 'KTM'
      ? 'KTM'
      : undefined;

  return {
    id: authUser.id,
    name,
    email,
    role,
    department: profileRow?.department ? String(profileRow.department) : defaultDept,
    phone: profileRow?.phone ? String(profileRow.phone) : undefined,
    nimNip: profileRow?.nim_nip ? String(profileRow.nim_nip) : undefined,
    avatarUrl,
    authProvider: 'GCP_GOOGLE',
    ssoVerified: true,
    ssoVerifiedAt: new Date().toISOString(),
    verificationStatus,
    requestedRole,
    institution: profileRow?.institution
      ? String(profileRow.institution)
      : UII_INSTITUTION_NAME,
    faculty: profileRow?.faculty ? String(profileRow.faculty) : undefined,
    studyProgram: profileRow?.study_program ? String(profileRow.study_program) : undefined,
    cohortYear: profileRow?.cohort_year ? String(profileRow.cohort_year) : undefined,
    idCardUrl: profileRow?.id_card_url ? String(profileRow.id_card_url) : undefined,
    idCardType,
    verificationSubmittedAt: profileRow?.verification_submitted_at
      ? String(profileRow.verification_submitted_at)
      : undefined,
    verifiedAt: profileRow?.verified_at ? String(profileRow.verified_at) : undefined,
    verificationRejectionReason: profileRow?.verification_rejection_reason
      ? String(profileRow.verification_rejection_reason)
      : undefined,
  };
}
