import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { forwardToBackend } from '@/lib/api';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const { searchParams } = new URL(request.url);
    const page = searchParams.get('page') || '1';
    const limit = searchParams.get('limit') || '25';

    const res = await forwardToBackend(
      `/admin/catalog/services/${encodeURIComponent(id)}/history?page=${encodeURIComponent(page)}&limit=${encodeURIComponent(limit)}`,
      { method: 'GET' },
    );

    const raw = await res.json().catch(() => ({}));
    if (!res.ok) {
      return NextResponse.json(
        { message: raw?.message || 'Failed to fetch service change history' },
        { status: res.status },
      );
    }

    return NextResponse.json(raw?.data ?? raw, { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error && error.message ? error.message : 'Internal server error fetching service history' },
      { status: 500 },
    );
  }
}
