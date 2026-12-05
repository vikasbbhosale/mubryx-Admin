import { NextResponse } from 'next/server';
import { forwardToBackend } from '@/lib/api';

export const dynamic = 'force-dynamic';

/**
 * Proxies Admin invoice PDF downloads from Mubryx-Server (/admin/bookings/:id/invoice -> S3).
 * Uses the httpOnly admin session cookie cleanly so PDFs stream directly without exposing tokens.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const res = await forwardToBackend(`/admin/bookings/${encodeURIComponent(id)}/invoice`, {
      method: 'GET',
    });

    if (!res.ok) {
      const errorData = await res.json().catch(() => ({
        message: `Failed to download invoice (${res.status})`,
      }));
      return NextResponse.json(errorData, { status: res.status });
    }

    const pdfBuffer = await res.arrayBuffer();
    const contentType = res.headers.get('content-type') || 'application/pdf';
    const contentDisposition =
      res.headers.get('content-disposition') ||
      `attachment; filename="invoice-${id}.pdf"`;

    return new NextResponse(pdfBuffer, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Disposition': contentDisposition,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { message: error?.message || 'Failed to download tax invoice from storage' },
      { status: 500 },
    );
  }
}
