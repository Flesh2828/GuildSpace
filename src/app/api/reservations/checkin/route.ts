import { NextRequest, NextResponse } from 'next/server';
import { validateGeofence, verifyDynamicQrToken } from '@/lib/qrGeofence';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { reservation, room, token, userLat, userLng } = body;

    if (!reservation?.id || !reservation?.roomId) {
      return NextResponse.json(
        { success: false, error: 'Data reservasi tidak lengkap.' },
        { status: 400 }
      );
    }

    const tokenCheck = verifyDynamicQrToken(reservation, String(token || ''));
    if (!tokenCheck.valid) {
      return NextResponse.json(
        { success: false, error: tokenCheck.reason },
        { status: 403 }
      );
    }

    const lat = Number(userLat);
    const lng = Number(userLng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return NextResponse.json(
        { success: false, error: 'Koordinat GPS pengguna wajib tersedia untuk validasi Geofencing.' },
        { status: 400 }
      );
    }

    const geoCheck = validateGeofence(lat, lng, room);
    if (!geoCheck.valid) {
      return NextResponse.json(
        {
          success: false,
          error: geoCheck.message,
          distanceMeters: geoCheck.distanceMeters,
          radiusMeters: geoCheck.radiusMeters,
        },
        { status: 403 }
      );
    }

    return NextResponse.json({
      success: true,
      checkedInAt: new Date().toISOString(),
      distanceMeters: geoCheck.distanceMeters,
      radiusMeters: geoCheck.radiusMeters,
      message: geoCheck.message,
    });
  } catch {
    return NextResponse.json(
      { success: false, error: 'Gagal memverifikasi QR Check-in dinamis.' },
      { status: 500 }
    );
  }
}
