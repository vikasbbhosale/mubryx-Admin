import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { jwtVerify } from 'jose';
import { SERVER_API_URL, clearAdminAuthCookies } from '@/lib/api';

const jwtAccessSecret = process.env.JWT_ACCESS_SECRET;
if (!jwtAccessSecret) {
  throw new Error('JWT_ACCESS_SECRET environment variable is missing.');
}
const JWT_SECRET = new TextEncoder().encode(jwtAccessSecret);

/**
 * Validates the JWT cryptographically and ensures role is ADMIN or SUPER_ADMIN.
 */
async function verifyAdminToken(token: string): Promise<boolean> {
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET);
    if (!(payload as any)?.sessionId) {
      return false;
    }
    const role = (payload as any)?.role;
    const roles: string[] =
      Array.isArray((payload as any)?.roles) && (payload as any)?.roles.length > 0
        ? (payload as any)?.roles
        : role
          ? [role]
          : [];

    return roles.includes('ADMIN') || roles.includes('SUPER_ADMIN');
  } catch {
    return false;
  }
}

/**
 * Confirms with the authoritative backend that the session is still active
 * before redirecting `/login` back to `/`. Never returns `true` on 401 or error
 * so a revoked DB session can never trap the browser in a `/ <-> /login` loop.
 */
async function isLiveAdminSession(token: string): Promise<'valid' | 'revoked' | 'unknown'> {
  try {
    const res = await fetch(`${SERVER_API_URL}/admin/auth/me`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(2000),
    });
    if (res.ok) return 'valid';
    if (res.status === 401 || res.status === 403) return 'revoked';
    return 'unknown';
  } catch {
    return 'unknown';
  }
}

export async function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;

  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api/auth/login') ||
    pathname.startsWith('/api/auth/request-otp') ||
    pathname.startsWith('/api/auth/logout') ||
    pathname.startsWith('/api/d2c/proxy/documents') ||
    pathname.includes('/download') ||
    pathname.includes('.')
  ) {
    return NextResponse.next();
  }

  const token = request.cookies.get('mubryx_admin_token')?.value;

  if (pathname === '/login') {
    if (!token) {
      return NextResponse.next();
    }
    const isJwtValid = await verifyAdminToken(token);
    if (!isJwtValid) {
      return clearAdminAuthCookies(NextResponse.next());
    }
    if (searchParams.get('reason') === 'session_expired') {
      return clearAdminAuthCookies(NextResponse.next());
    }
    const liveStatus = await isLiveAdminSession(token);
    if (liveStatus === 'valid') {
      return NextResponse.redirect(new URL('/', request.url));
    }
    if (liveStatus === 'revoked') {
      return clearAdminAuthCookies(NextResponse.next());
    }
    return NextResponse.next();
  }

  if (!token) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json(
        { message: 'Unauthorized. Administrator session required.' },
        { status: 401 },
      );
    }
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('from', pathname);
    return NextResponse.redirect(loginUrl);
  }

  const isValid = await verifyAdminToken(token);

  if (!isValid) {
    if (pathname.startsWith('/api/')) {
      return clearAdminAuthCookies(
        NextResponse.json(
          { message: 'Session expired or unauthorized role.' },
          { status: 401 },
        ),
      );
    }
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('from', pathname);
    return clearAdminAuthCookies(NextResponse.redirect(loginUrl));
  }

  return NextResponse.next();
}

export default proxy;

export const config = {
  matcher: [
    '/((?!api/auth/login|api/auth/request-otp|_next/static|_next/image|favicon.ico).*)',
  ],
};
