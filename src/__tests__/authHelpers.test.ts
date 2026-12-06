import { describe, it, expect } from 'vitest';
import {
  normalizeProfileRole,
  isPengelolaRole,
  isAdminRole,
  getRoleDisplayLabel,
  mapSupabaseProfileToUser,
} from '@/lib/authHelpers';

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
  });
});
