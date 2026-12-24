import { NextRequest, NextResponse } from 'next/server';
import { forwardToBackend } from '@/lib/api';

export async function GET(req: NextRequest) {
  try {
    const qs = req.nextUrl.searchParams.toString();
    const res = await forwardToBackend(
      `/admin/offers/generate-code${qs ? `?${qs}` : ''}`,
      { method: 'GET' },
    );
    const raw = await res.json().catch(() => ({}));
    if (!res.ok) {
      return NextResponse.json(
        { message: raw?.message || 'Failed to generate code' },
        { status: res.status },
      );
    }
    return NextResponse.json(raw?.data ?? raw, { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      {
        message:
          error instanceof Error && error.message
            ? error.message
            : 'Unable to reach offers service.',
      },
      { status: 502 },
    );
  }
}
