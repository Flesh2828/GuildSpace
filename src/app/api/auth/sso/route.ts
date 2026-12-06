import { NextResponse } from 'next/server';

export async function GET() {
  return NextResponse.json(
    {
      provider: 'SUPABASE_GOOGLE_OAUTH',
      status: 'DEPRECATED_MOCK_ENDPOINT',
      message: 'Autentikasi dialihkan ke Google OAuth melalui Supabase Auth (/auth/callback).',
    },
    { status: 410 }
  );
}

export async function POST() {
  return NextResponse.json(
    {
      success: false,
      error:
        'Endpoint SSO mock telah dinonaktifkan. Gunakan Google OAuth melalui Supabase Auth (/auth/callback).',
    },
    { status: 410 }
  );
}
