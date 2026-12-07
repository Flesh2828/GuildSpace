import { describe, it, expect } from 'vitest';
import {
  normalizeProfileRole,
  normalizeVerificationStatus,
  isUserIdentityVerified,
  isPengelolaRole,
  isAdminRole,
  getRoleDisplayLabel,
  mapSupabaseProfileToUser,
} from '@/lib/authHelpers';
import { detectUiiEmailBadge, UII_FACULTIES, UII_INSTITUTION_NAME } from '@/lib/uiiDirectory';

describe('authHelpers & Supabase Profile RBAC Mapping', () => {
  it('normalizes lowercase and uppercase Supabase profile roles safely', () => {
    expect(normalizeProfileRole('admin')).toBe('ADMIN');
    expect(normalizeProfileRole('dosen')).toBe('DOSEN');
    expect(normalizeProfileRole('mahasiswa')).toBe('MAHASISWA');
    expect(normalizeProfileRole('staf')).toBe('STAF');
    expect(normalizeProfileRole(null)).toBe('MAHASISWA');
    expect(normalizeProfileRole('unknown_role')).toBe('MAHASISWA');
  });

  it('computes management (pengelola) and admin access flags properly', () => {
    expect(isPengelolaRole('ADMIN')).toBe(true);
    expect(isPengelolaRole('DOSEN')).toBe(true);
    expect(isPengelolaRole('MAHASISWA')).toBe(false);
    expect(isAdminRole('ADMIN')).toBe(true);
    expect(isAdminRole('DOSEN')).toBe(false);
    expect(getRoleDisplayLabel('ADMIN')).toBe('Admin Sarpras');
    expect(getRoleDisplayLabel('DOSEN')).toBe('Dosen / Pengelola');
    expect(getRoleDisplayLabel('MAHASISWA')).toBe('Mahasiswa');
  });

  it('maps Supabase auth user and public.profiles row using full_name and role', () => {
    const mappedDosen = mapSupabaseProfileToUser(
      {
        id: 'uuid-dosen-1',
        email: 'maya@uii.ac.id',
        user_metadata: { full_name: 'Google Meta Name', picture: 'https://img.test/meta.png' },
      },
      {
        id: 'uuid-dosen-1',
        email: 'maya@uii.ac.id',
        full_name: 'Dr. Maya Anggraini',
        avatar_url: 'https://img.test/profile.png',
        role: 'dosen',
        nim_nip: '19880412',
      }
    );

    expect(mappedDosen.id).toBe('uuid-dosen-1');
    expect(mappedDosen.name).toBe('Dr. Maya Anggraini');
    expect(mappedDosen.role).toBe('DOSEN');
    expect(mappedDosen.avatarUrl).toBe('https://img.test/profile.png');
    expect(mappedDosen.nimNip).toBe('19880412');
    expect(mappedDosen.authProvider).toBe('GCP_GOOGLE');
    expect(mappedDosen.ssoVerified).toBe(true);

    // Fallback when profile row is missing defaults safely to MAHASISWA
    const mappedFallback = mapSupabaseProfileToUser(
      {
        id: 'uuid-mhs-1',
        email: '25523049@students.uii.ac.id',
        user_metadata: { name: 'Hafidz T.' },
      },
      null
    );
    expect(mappedFallback.name).toBe('Hafidz T.');
    expect(mappedFallback.role).toBe('MAHASISWA');
    expect(mappedFallback.verificationStatus).toBe('UNVERIFIED');
    expect(isUserIdentityVerified(mappedFallback)).toBe(false);
  });

  it('enforces UII single-campus identity verification gate rules and email badges', () => {
    expect(UII_INSTITUTION_NAME).toBe('Universitas Islam Indonesia');
    expect(UII_FACULTIES.length).toBeGreaterThanOrEqual(8);

    expect(detectUiiEmailBadge('25523049@students.uii.ac.id').category).toBe('UII_STUDENT');
    expect(detectUiiEmailBadge('dosen@uii.ac.id').category).toBe('UII_STAFF');
    expect(detectUiiEmailBadge('arviantasatya7@gmail.com').isOfficialUiiDomain).toBe(false);

    expect(normalizeVerificationStatus('PENDING', 'MAHASISWA')).toBe('PENDING');
    expect(normalizeVerificationStatus('UNVERIFIED', 'ADMIN')).toBe('APPROVED');

    const pendingStudent = mapSupabaseProfileToUser(
      { id: 'u1', email: 'arviantasatya7@gmail.com' },
      {
        id: 'u1',
        role: 'mahasiswa',
        requested_role: 'mahasiswa',
        verification_status: 'PENDING',
        id_card_type: 'KTM',
        id_card_url: 'https://cdn.test/ktm.jpg',
        faculty: 'Fakultas Teknologi Industri (FTI)',
        study_program: 'Informatika',
      }
    );
    expect(pendingStudent.verificationStatus).toBe('PENDING');
    expect(pendingStudent.idCardType).toBe('KTM');
    expect(isUserIdentityVerified(pendingStudent)).toBe(false);

    const approvedStudent = { ...pendingStudent, verificationStatus: 'APPROVED' as const };
    expect(isUserIdentityVerified(approvedStudent)).toBe(true);

    const adminUser = mapSupabaseProfileToUser(
      { id: 'a1', email: 'admin@gmail.com' },
      { id: 'a1', role: 'admin', verification_status: 'UNVERIFIED' }
    );
    expect(adminUser.verificationStatus).toBe('APPROVED');
    expect(isUserIdentityVerified(adminUser)).toBe(true);
  });
});
