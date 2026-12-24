import { NextRequest, NextResponse } from 'next/server';
import { forwardToBackend } from '@/lib/api';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const qs = req.nextUrl.searchParams.toString();
    const res = await forwardToBackend(
      `/admin/offers/${encodeURIComponent(id)}/redemptions${qs ? `?${qs}` : ''}`,
      { method: 'GET' },
    );
    const raw = await res.json().catch(() => ({}));
    if (!res.ok) {
      return NextResponse.json(
        { message: raw?.message || 'Failed to fetch redemptions' },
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
            : 'Failed to fetch redemptions',
      },
      { status: 502 },
    );
  }
}
