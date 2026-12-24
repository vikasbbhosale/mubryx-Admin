import { NextRequest, NextResponse } from 'next/server';
import { forwardToBackend } from '@/lib/api';

export async function GET(req: NextRequest) {
  try {
    const qs = req.nextUrl.searchParams.toString();
    const res = await forwardToBackend(`/admin/offers${qs ? `?${qs}` : ''}`, {
      method: 'GET',
    });
    const raw = await res.json().catch(() => ({}));
    if (!res.ok) {
      return NextResponse.json(
        {
          message: raw?.message || 'Failed to load offers',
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
            : 'Unable to reach offers service.',
      },
      { status: 502 },
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const res = await forwardToBackend('/admin/offers', {
      method: 'POST',
      body: JSON.stringify(body),
    });
    const raw = await res.json().catch(() => ({}));
    if (!res.ok) {
      return NextResponse.json(
        {
          message: Array.isArray(raw?.message)
            ? raw.message.join(', ')
            : raw?.message || 'Failed to create offer',
          errorCode: raw?.errorCode || raw?.error,
          details: raw?.details,
        },
        { status: res.status },
      );
    }
    return NextResponse.json(raw?.data ?? raw, { status: res.status });
  } catch (error: unknown) {
    return NextResponse.json(
      {
        message:
          error instanceof Error && error.message
            ? error.message
            : 'Failed to create offer',
      },
      { status: 502 },
    );
  }
}
