import { NextResponse } from 'next/server';
import { clearAdminAuthCookies, forwardToBackend } from '@/lib/api';

export const dynamic = 'force-dynamic';

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const NO_STORE = { 'Cache-Control': 'private, no-store' };

/**
 * Streams Admin B2B Tax Invoice PDFs from Mubryx-Server
 * (/admin/b2b/billing/invoices/:invoiceId/pdf -> S3/PDFKit).
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  if (!ID_RE.test(id)) {
    return NextResponse.json(
      { message: 'Invalid invoice identifier.' },
      { status: 400, headers: NO_STORE },
    );
  }

  let res: Response;
  try {
    res = await forwardToBackend(
      `/admin/b2b/billing/invoices/${encodeURIComponent(id)}/pdf`,
      { method: 'GET' },
    );
  } catch {
    return NextResponse.json(
      { message: 'Cannot reach the Mubryx API to download the invoice PDF.' },
      { status: 502, headers: NO_STORE },
    );
  }

  if (!res.ok) {
    const errorData = await res.json().catch(() => ({
      message: `Failed to download B2B invoice PDF (${res.status})`,
    }));
    const response = NextResponse.json(errorData, { status: res.status, headers: NO_STORE });
    if (res.status === 401) {
      clearAdminAuthCookies(response);
    }
    return response;
  }

  const contentType = res.headers.get('content-type') || 'application/pdf';
  const contentDisposition =
    res.headers.get('content-disposition') ||
    `attachment; filename="b2b-invoice-${id}.pdf"`;
  const contentLength = res.headers.get('content-length');

  // Stream PDF directly without buffering full file into Next.js heap.
  return new NextResponse(res.body, {
    status: 200,
    headers: {
      'Content-Type': contentType,
      'Content-Disposition': contentDisposition,
      ...(contentLength ? { 'Content-Length': contentLength } : {}),
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
