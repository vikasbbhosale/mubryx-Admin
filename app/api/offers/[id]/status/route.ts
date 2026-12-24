import { NextRequest, NextResponse } from 'next/server';
import { forwardToBackend } from '@/lib/api';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const res = await forwardToBackend(
      `/admin/offers/${encodeURIComponent(id)}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify(body),
      },
    );
    const raw = await res.json().catch(() => ({}));
    if (!res.ok) {
      return NextResponse.json(
        {
          message: raw?.message || 'Failed to update offer status',
          errorCode: raw?.errorCode || raw?.error,
        },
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
            : 'Failed to update offer status',
      },
      { status: 502 },
    );
  }
}
