import { NextRequest, NextResponse } from 'next/server';
import { forwardToBackend } from '@/lib/api';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const res = await forwardToBackend(`/admin/offers/${encodeURIComponent(id)}`, {
      method: 'GET',
    });
    const raw = await res.json().catch(() => ({}));
    if (!res.ok) {
      return NextResponse.json(
        { message: raw?.message || 'Offer not found' },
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

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const res = await forwardToBackend(`/admin/offers/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
    const raw = await res.json().catch(() => ({}));
    if (!res.ok) {
      return NextResponse.json(
        {
          message: Array.isArray(raw?.message)
            ? raw.message.join(', ')
            : raw?.message || 'Failed to update offer',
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
            : 'Failed to update offer',
      },
      { status: 502 },
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const res = await forwardToBackend(`/admin/offers/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    const raw = await res.json().catch(() => ({}));
    if (!res.ok) {
      return NextResponse.json(
        { message: raw?.message || 'Failed to delete offer' },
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
            : 'Failed to delete offer',
      },
      { status: 502 },
    );
  }
}
