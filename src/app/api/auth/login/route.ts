import { NextResponse } from 'next/server';

export async function POST() {
  return NextResponse.json(
    {
      success: false,
      error:
        'Endpoint login mock telah dinonaktifkan. Gunakan Google OAuth melalui Supabase Auth (/auth/callback).',
    },
    { status: 410 }
  );
}
