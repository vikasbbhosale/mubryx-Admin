import { NextResponse } from 'next/server';
import { clearAdminAuthCookies, forwardToBackend } from '@/lib/api';

export async function GET() {
  try {
    const res = await forwardToBackend('/admin/auth/me', {
      method: 'GET',
    });

    const data = await res.json().catch(() => ({}));
    const payload = data?.data || data;
    const response = NextResponse.json(payload, { status: res.status });
    if (res.status === 401) {
      clearAdminAuthCookies(response);
    }
    return response;
  } catch (err: any) {
    return NextResponse.json(
      { message: err?.message || 'Failed to fetch administrator profile' },
      { status: 500 },
    );
  }
}
