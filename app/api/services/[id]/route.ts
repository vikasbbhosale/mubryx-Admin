import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { forwardToBackend } from '@/lib/api';

function extractErrorPayload(raw: unknown, fallback: string) {
  const r = raw as {
    details?: unknown;
    message?: unknown;
    errorCode?: unknown;
    error?: unknown;
    currentVersion?: unknown;
    currentUpdatedAt?: unknown;
    current?: unknown;
    activeBookings?: unknown;
    activeWorkOrders?: unknown;
  } | null;
  const details = Array.isArray(r?.details) ? r.details : undefined;
  const nestedErrorMessage =
    r?.error && typeof r.error === 'object' && 'message' in r.error
      ? String((r.error as { message?: unknown }).message ?? '')
      : undefined;
  const message =
    typeof r?.message === 'string' && r.message.trim()
      ? r.message
      : details && details.length > 0
        ? details.map(String).join(', ')
        : nestedErrorMessage || fallback;
  return {
    message,
    errorCode: r?.errorCode || r?.error,
    details,
    currentVersion: r?.currentVersion,
    currentUpdatedAt: r?.currentUpdatedAt,
    current: r?.current,
    activeBookings: r?.activeBookings,
    activeWorkOrders: r?.activeWorkOrders,
  };
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const res = await forwardToBackend(`/admin/catalog/services/${encodeURIComponent(id)}`, {
      method: 'GET',
    });

    const raw = await res.json().catch(() => ({}));
    if (!res.ok) {
      return NextResponse.json(
        extractErrorPayload(raw, 'Failed to fetch service details'),
        { status: res.status },
      );
    }

    return NextResponse.json(raw?.data ?? raw, { status: res.status });
  } catch (error: unknown) {
    console.error('Failed to proxy service detail fetch:', error);
    return NextResponse.json(
      { message: error instanceof Error && error.message ? error.message : 'Internal server error fetching service' },
      { status: 500 },
    );
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const body = await request.json();

    const res = await forwardToBackend(`/admin/catalog/services/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });

    const raw = await res.json().catch(() => ({}));
    if (!res.ok) {
      return NextResponse.json(
        extractErrorPayload(raw, 'Failed to update service'),
        { status: res.status },
      );
    }

    const service = raw?.data ?? raw?.service ?? raw;
    return NextResponse.json({
      success: true,
      message: 'Service updated successfully',
      service,
    });
  } catch (error: unknown) {
    console.error('Failed to proxy service update:', error);
    return NextResponse.json(
      { message: error instanceof Error && error.message ? error.message : 'Internal server error updating service' },
      { status: 500 },
    );
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const { searchParams } = new URL(request.url);
    const reason = searchParams.get('reason');
    const qs = reason ? `?reason=${encodeURIComponent(reason)}` : '';

    const res = await forwardToBackend(`/admin/catalog/services/${encodeURIComponent(id)}${qs}`, {
      method: 'DELETE',
    });

    const raw = await res.json().catch(() => ({}));
    if (!res.ok) {
      return NextResponse.json(
        extractErrorPayload(raw, 'Failed to deactivate service'),
        { status: res.status },
      );
    }

    return NextResponse.json(raw?.data ?? raw, { status: res.status });
  } catch (error: unknown) {
    console.error('Failed to proxy service deletion:', error);
    return NextResponse.json(
      { message: error instanceof Error && error.message ? error.message : 'Internal server error deleting service' },
      { status: 500 },
    );
  }
}
