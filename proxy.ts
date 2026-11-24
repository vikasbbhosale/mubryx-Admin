import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { jwtVerify } from 'jose';

const jwtAccessSecret = process.env.JWT_ACCESS_SECRET;
if (!jwtAccessSecret) {
  throw new Error('JWT_ACCESS_SECRET environment variable is missing.');
}
const JWT_SECRET = new TextEncoder().encode(jwtAccessSecret);

/**
 * Validates the JWT cryptographically and ensures role is ADMIN or SUPER_ADMIN.
 * Prevents forged, invalid, expired, or tampered tokens from gaining access.
 */
async function verifyAdminToken(token: string): Promise<boolean> {
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET);
    // Tokens issued before session binding have no sessionId; the backend
    // rejects them, so send the admin back to login instead of a broken UI.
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
  } catch (err) {
    console.error('JWT Verification Error:', err);
    return false;
  }
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api/auth/login') ||
    pathname.startsWith('/api/auth/request-otp') ||
    pathname.startsWith('/api/d2c/proxy/documents') ||
    pathname.includes('/download') ||
    pathname.includes('.')
  ) {
    return NextResponse.next();
  }

  const token = request.cookies.get('mubryx_admin_token')?.value;

  if (pathname === '/login') {
    if (token) {
      const isValid = await verifyAdminToken(token);
      if (isValid) {
        return NextResponse.redirect(new URL('/', request.url));
      }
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
      const res = NextResponse.json(
        { message: 'Session expired or unauthorized role.' },
        { status: 401 },
      );
      res.cookies.delete('mubryx_admin_token');
      return res;
    }
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('from', pathname);
    const res = NextResponse.redirect(loginUrl);
    res.cookies.delete('mubryx_admin_token');
    return res;
  }

  return NextResponse.next();
}

export default proxy;

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - api/auth/login
     * - api/auth/request-otp
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     */
    '/((?!api/auth/login|api/auth/request-otp|_next/static|_next/image|favicon.ico).*)',
  ],
};
