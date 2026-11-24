import { NextResponse } from 'next/server';
import { forwardToBackend } from '@/lib/api';

/**
 * Exchanges the httpOnly admin session cookie for a short-lived (2 min)
 * Socket.IO handshake ticket. The long-lived access token never reaches
 * browser JavaScript; the ticket is useless for HTTP calls.
 */
export async function POST() {
  try {
    const res = await forwardToBackend('/realtime/ticket', { method: 'POST' });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      return NextResponse.json(
        { message: body?.message || 'Unable to issue realtime ticket' },
        { status: res.status },
      );
    }
    const data = body?.data ?? body;
    return NextResponse.json(
      { token: data?.token, expiresIn: data?.expiresIn },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err: any) {
    return NextResponse.json(
      { message: err?.message || 'Realtime ticket error' },
      { status: 502 },
    );
  }
}
