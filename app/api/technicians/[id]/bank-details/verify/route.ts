import { NextRequest, NextResponse } from 'next/server';
import { forwardToBackend } from '@/lib/api';

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const res = await forwardToBackend(`/admin/technicians/${id}/bank-details/verify`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => null);
    return NextResponse.json(
      data || { message: res.ok ? 'Bank verification updated' : 'Failed to update bank verification' },
      { status: res.status },
    );
  } catch (error: any) {
    return NextResponse.json(
      { message: error?.message || 'Failed to update bank verification' },
      { status: 500 },
    );
  }
}
