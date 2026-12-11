import { NextResponse } from 'next/server';
import { forwardToBackend } from '@/lib/api';

/** Confirm (with the price per unit) or reject a spare part waiting for Mubryx's check. */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string; partId: string }> },
) {
  try {
    const { id, partId } = await context.params;
    const body = await request.json().catch(() => ({}));
    const decision = body?.decision === 'CONFIRM' || body?.decision === 'REJECT' ? body.decision : undefined;

    const res = await forwardToBackend(
      `/admin/bookings/${encodeURIComponent(id)}/spare-parts/${encodeURIComponent(partId)}/decision`,
      {
        method: 'POST',
        body: JSON.stringify({
          decision,
          ...(decision === 'CONFIRM' ? { unitPrice: Number(body.unitPrice) } : {}),
          ...(decision === 'REJECT' ? { reason: typeof body.reason === 'string' ? body.reason : '' } : {}),
        }),
      },
    );

    const data = await res.json().catch(() => ({}));
    return NextResponse.json(data?.data ?? data, { status: res.status });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : 'Failed to save the part decision' },
      { status: 500 },
    );
  }
}
