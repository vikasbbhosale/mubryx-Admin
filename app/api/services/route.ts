import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { forwardToBackend } from '@/lib/api';

function extractErrorMessage(payload: unknown, fallback: string): string {
  const p = payload as {
    message?: unknown;
    details?: unknown[];
    error?: { message?: unknown };
  } | null;
  if (typeof p?.message === 'string' && p.message.trim()) return p.message;
  if (Array.isArray(p?.details) && p.details.length > 0) {
    return p.details.map(String).join(', ');
  }
  if (typeof p?.error?.message === 'string' && p.error.message.trim()) {
    return p.error.message;
  }
  return fallback;
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const params = new URLSearchParams();

    const forwardKeys = [
      'categoryId',
      'subCategoryId',
      'parentId',
      'isActive',
      'availability',
      'isPopular',
      'search',
      'sortBy',
      'sortOrder',
      'page',
      'limit',
    ];
    for (const key of forwardKeys) {
      const val = searchParams.get(key);
      if (val !== null && val !== '' && val !== 'ALL' && val !== 'all') {
        params.set(key, val);
      }
    }
    if (!params.has('page')) params.set('page', '1');
    if (!params.has('limit')) params.set('limit', '25');

    const res = await forwardToBackend(`/admin/catalog/services?${params.toString()}`);
    const raw = await res.json().catch(() => ({}));

    if (!res.ok) {
      return NextResponse.json(
        {
          message: extractErrorMessage(raw, 'Failed to fetch services'),
          errorCode: raw?.errorCode || raw?.error,
          details: raw?.details,
        },
        { status: res.status },
      );
    }

    const payload = raw?.data ?? raw;
    if (Array.isArray(payload)) {
      return NextResponse.json({
        items: payload,
        total: payload.length,
        page: 1,
        limit: payload.length || 25,
        totalPages: 1,
        summary: {
          total: payload.length,
          active: payload.filter((s: { isActive?: boolean }) => s.isActive).length,
          inactive: payload.filter((s: { isActive?: boolean }) => !s.isActive).length,
          effectivelyUnavailable: 0,
          popular: payload.filter((s: { isPopular?: boolean }) => s.isPopular).length,
        },
      });
    }

    const items = Array.isArray(payload?.items) ? payload.items : [];
    const total = Number(payload?.total ?? items.length);
    const page = Number(payload?.page ?? (Number(params.get('page')) || 1));
    const limit = Number(payload?.limit ?? (Number(params.get('limit')) || 25));
    const totalPages = Number(payload?.totalPages ?? Math.max(1, Math.ceil(total / limit)));

    return NextResponse.json({
      items,
      total,
      page,
      limit,
      totalPages,
      summary: payload?.summary ?? {
        total,
        active: items.filter((s: { isActive?: boolean }) => s.isActive).length,
        inactive: items.filter((s: { isActive?: boolean }) => !s.isActive).length,
        effectivelyUnavailable: items.filter((s: { isActive?: boolean; effectiveIsActive?: boolean }) => s.isActive && s.effectiveIsActive === false).length,
        popular: items.filter((s: { isPopular?: boolean }) => s.isPopular).length,
      },
    });
  } catch (error: unknown) {
    console.error('Failed to proxy services fetch:', error);
    return NextResponse.json(
      { message: error instanceof Error && error.message ? error.message : 'Internal server error fetching services' },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const res = await forwardToBackend('/admin/catalog/services', {
      method: 'POST',
      body: JSON.stringify(body),
    });

    const raw = await res.json().catch(() => ({}));
    if (!res.ok) {
      return NextResponse.json(
        {
          message: extractErrorMessage(raw, 'Failed to create service'),
          errorCode: raw?.errorCode || raw?.error,
          details: raw?.details,
        },
        { status: res.status },
      );
    }

    return NextResponse.json(raw?.data ?? raw, { status: res.status });
  } catch (error: unknown) {
    console.error('Failed to proxy service creation:', error);
    return NextResponse.json(
      { message: error instanceof Error && error.message ? error.message : 'Internal server error creating service' },
      { status: 500 },
    );
  }
}
