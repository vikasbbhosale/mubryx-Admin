import { NextRequest, NextResponse } from 'next/server';
import { forwardToBackend, SERVER_API_URL } from '@/lib/api';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;

    // 1. Direct stream from backend authoritative document repository
    const res = await forwardToBackend(`/admin/documents/${id}/file`, { method: 'GET' });
    if (res.ok) {
      const contentType = res.headers.get('content-type') || 'image/jpeg';
      const arrayBuffer = await res.arrayBuffer();
      return new NextResponse(arrayBuffer, {
        status: 200,
        headers: {
          'Content-Type': contentType,
          'Cache-Control': 'private, no-store',
          'Content-Disposition': 'inline',
        },
      });
    }

    // 2. Fallback: query signed-url endpoint
    const signedRes = await forwardToBackend(`/admin/documents/${id}/signed-url`, { method: 'GET' });
    const data = await signedRes.json().catch(() => ({}));

    if (signedRes.ok && data?.url) {
      const url = String(data.url);
      if (url.startsWith('/uploads/') || url.startsWith('/public/') || url.startsWith('/api/')) {
        const serverOrigin = SERVER_API_URL.replace(/\/api\/v1\/?$/, '').replace(/\/api\/?$/, '');
        return NextResponse.redirect(`${serverOrigin}${url}`, {
          status: 307,
          headers: { 'Cache-Control': 'private, no-store' },
        });
      }
      return NextResponse.redirect(url, {
        status: 307,
        headers: { 'Cache-Control': 'private, no-store' },
      });
    }

    const upstreamStatus =
      signedRes.status >= 400
        ? signedRes.status
        : res.status >= 400
          ? res.status
          : 404;

    return NextResponse.json(
      {
        error:
          data?.message ||
          `Document "${id}" is unavailable in object storage (${upstreamStatus})`,
      },
      { status: upstreamStatus },
    );
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || 'Internal Server Error' },
      { status: 500 },
    );
  }
}
