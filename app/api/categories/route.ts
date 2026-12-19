import { NextRequest, NextResponse } from 'next/server';
import { forwardToBackend } from '@/lib/api';

export async function GET() {
  try {
    const res = await forwardToBackend('/admin/catalog/categories', {
      method: 'GET',
    });
    const raw = await res.json().catch(() => ({}));
    if (!res.ok) {
      return NextResponse.json(
        {
          message: raw?.message || raw?.error?.message || 'Failed to fetch categories',
          errorCode: raw?.errorCode || raw?.error,
        },
        { status: res.status },
      );
    }
    const payload = raw?.data ?? raw;
    const items = Array.isArray(payload) ? payload : Array.isArray(payload?.items) ? payload.items : [];
    return NextResponse.json(items, { status: 200 });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error && error.message ? error.message : 'Failed to reach authentication or catalogue server.' },
      { status: 502 },
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const res = await forwardToBackend('/admin/catalog/categories', {
      method: 'POST',
      body: JSON.stringify(body),
    });
    const raw = await res.json().catch(() => ({}));
    if (!res.ok) {
      return NextResponse.json(
        {
          message: raw?.message || 'Failed to create category',
          errorCode: raw?.errorCode || raw?.error,
          details: raw?.details,
        },
        { status: res.status },
      );
    }
    return NextResponse.json(raw?.data ?? raw, { status: res.status });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error && error.message ? error.message : 'Failed to create category' },
      { status: 500 },
    );
  }
}
