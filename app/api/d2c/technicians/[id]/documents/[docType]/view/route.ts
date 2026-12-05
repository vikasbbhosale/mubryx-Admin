import { NextRequest, NextResponse } from 'next/server';
import { forwardToBackend } from '@/lib/api';

const ALLOWED_DOC_TYPES = new Set(['profile', 'aadhaar', 'license']);

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string; docType: string }> },
) {
  const { id, docType } = await context.params;
  const normalized = docType.trim().toLowerCase();
  if (!ALLOWED_DOC_TYPES.has(normalized)) {
    return NextResponse.json(
      { message: `Unsupported KYC document type: ${docType}` },
      { status: 400 },
    );
  }

  try {
    const res = await forwardToBackend(
      `/d2c/admin/technicians/${encodeURIComponent(id)}/documents/${normalized}/file`,
      { method: 'GET' },
    );

    if (!res.ok) {
      const errorText = await res.text().catch(() => '');
      return NextResponse.json(
        { message: errorText || 'Failed to load KYC document from backend' },
        { status: res.status },
      );
    }

    const contentType = res.headers.get('content-type') || 'application/octet-stream';
    const contentDisposition = res.headers.get('content-disposition') || 'inline';
    const buffer = await res.arrayBuffer();

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Disposition': contentDisposition,
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { message: err?.message || 'Internal error fetching KYC document' },
      { status: 500 },
    );
  }
}
