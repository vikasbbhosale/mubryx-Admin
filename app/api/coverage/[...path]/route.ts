import { NextRequest, NextResponse } from 'next/server';
import { forwardToBackend } from '@/lib/api';

async function handleProxy(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  try {
    const { path } = await params;
    const subPath = path.join('/');
    const { searchParams } = new URL(request.url);
    const queryString = searchParams.toString();
    const endpoint = `/admin/coverage/${subPath}${queryString ? `?${queryString}` : ''}`;

    const method = request.method;
    let body: string | undefined = undefined;

    if (method !== 'GET' && method !== 'HEAD') {
      const text = await request.text();
      if (text) body = text;
    }

    const res = await forwardToBackend(endpoint, {
      method,
      body,
    });

    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const data = await res.json().catch(() => ({}));
      return NextResponse.json(data, { status: res.status });
    }

    const textData = await res.text().catch(() => '');
    return new NextResponse(textData, {
      status: res.status,
      headers: { 'Content-Type': contentType || 'text/plain' },
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: err?.message || 'Coverage proxy error' },
      { status: 500 },
    );
  }
}

export const GET = handleProxy;
export const POST = handleProxy;
export const PATCH = handleProxy;
export const PUT = handleProxy;
export const DELETE = handleProxy;
