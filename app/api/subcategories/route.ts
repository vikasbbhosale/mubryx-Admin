import { NextRequest, NextResponse } from 'next/server';
import { forwardToBackend } from '@/lib/api';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const categoryId = searchParams.get('categoryId');

    const path =
      categoryId && categoryId !== 'ALL'
        ? `/admin/catalog/subcategories?categoryId=${encodeURIComponent(categoryId)}`
        : '/admin/catalog/subcategories';

    const res = await forwardToBackend(path, { method: 'GET' });
    const raw = await res.json().catch(() => ({}));
    if (!res.ok) {
      return NextResponse.json(
        {
          message: raw?.message || raw?.error?.message || 'Failed to fetch subcategories',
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
      { message: error instanceof Error && error.message ? error.message : 'Failed to reach catalogue server for subcategories.' },
      { status: 502 },
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const res = await forwardToBackend('/admin/catalog/subcategories', {
      method: 'POST',
      body: JSON.stringify(body),
    });

    const raw = await res.json().catch(() => ({}));
    if (!res.ok) {
      return NextResponse.json(
        {
          message: raw?.message || 'Failed to create subcategory',
          errorCode: raw?.errorCode || raw?.error,
          details: raw?.details,
        },
        { status: res.status },
      );
    }
    return NextResponse.json(raw?.data ?? raw, { status: res.status });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error && error.message ? error.message : 'Failed to create subcategory' },
      { status: 500 },
    );
  }
}
