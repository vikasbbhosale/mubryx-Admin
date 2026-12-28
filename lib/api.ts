import { cookies } from 'next/headers';
import type { NextRequest, NextResponse } from 'next/server';

export const SERVER_API_URL =
  process.env.MUBRYX_SERVER_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  'http://localhost:3000/api/v1';

/** True only when the browser reached the Admin app over HTTPS (directly or via proxy). */
export function isSecureCookieRequest(req: NextRequest): boolean {
  const protoHeader = req.headers.get('x-forwarded-proto');
  if (protoHeader) {
    const primary = protoHeader.split(',')[0]?.trim().toLowerCase();
    if (primary === 'https') return true;
    if (primary === 'http') return false;
  }
  return req.nextUrl.protocol === 'https:';
}

/** Clears all Admin portal auth cookies so expired/revoked sessions cannot loop through proxy.ts. */
export function clearAdminAuthCookies(response: NextResponse): NextResponse {
  response.cookies.delete('mubryx_admin_token');
  response.cookies.delete('mubryx_admin_refresh');
  response.cookies.delete('mubryx_admin_session');
  response.cookies.set('mubryx_admin_otp_challenge', '', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/api/auth',
    maxAge: 0,
  });
  return response;
}

/**
 * Server-side forwarder from Next.js route handlers to authoritative Mubryx-Server.
 * Injects the admin bearer token stored in the secure HttpOnly cookie.
 */
export async function forwardToBackend(
  endpoint: string,
  options: RequestInit = {},
  explicitToken?: string,
) {
  let token = explicitToken;
  if (!token) {
    try {
      const cookieStore = await cookies();
      token = cookieStore.get('mubryx_admin_token')?.value;
    } catch {
      // In case called from non-request context
    }
  }

  const headers = new Headers(options.headers || {});
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!headers.has('Content-Type') && options.body && typeof options.body === 'string') {
    headers.set('Content-Type', 'application/json');
  }

  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const targetUrl = `${SERVER_API_URL}${cleanEndpoint}`;
  const isPdfOrUpload =
    cleanEndpoint.includes('/pdf') ||
    (options.headers instanceof Headers &&
      (options.headers.get('content-type') || '').includes('multipart/'));
  const signal =
    options.signal ?? AbortSignal.timeout(isPdfOrUpload ? 60_000 : 20_000);

  return fetch(targetUrl, {
    ...options,
    headers,
    signal,
    cache: 'no-store',
  });
}
