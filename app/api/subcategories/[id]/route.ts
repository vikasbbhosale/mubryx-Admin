import { NextRequest, NextResponse } from 'next/server';
import { forwardToBackend } from '@/lib/api';

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const body = await req.json();
    const res = await forwardToBackend(`/admin/catalog/subcategories/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });

    const raw = await res.json().catch(() => ({}));
    if (!res.ok) {
      return NextResponse.json(
        {
          message: raw?.message || 'Failed to update subcategory',
          errorCode: raw?.errorCode || raw?.error,
          details: raw?.details,
          currentVersion: raw?.currentVersion,
          current: raw?.current,
        },
        { status: res.status },
      );
    }
    return NextResponse.json(raw?.data ?? raw, { status: res.status });
  } catch (error: unknown) {
    return NextResponse.json(
      { message: error instanceof Error && error.message ? error.message : 'Failed to update subcategory' },
      { status: 500 },
    );
  }
}
