import { NextRequest, NextResponse } from 'next/server';
import { forwardToBackend, isSecureCookieRequest } from '@/lib/api';

function buildClientContextHeaders(req: NextRequest): HeadersInit {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const forwardedFor = req.headers.get('x-forwarded-for');
  const realIp = req.headers.get('x-real-ip');
  const userAgent = req.headers.get('user-agent');
  if (forwardedFor) headers['x-forwarded-for'] = forwardedFor;
  if (realIp) headers['x-real-ip'] = realIp;
  if (userAgent) headers['user-agent'] = userAgent;
  return headers;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const rawPhone = String(body?.phone || '').trim();
    const rawCode = String(body?.code || '').trim();
    const rawChallengeToken =
      (typeof body?.challengeToken === 'string' ? body.challengeToken.trim() : '') ||
      req.cookies.get('mubryx_admin_otp_challenge')?.value ||
      '';

    // Validate phone number format strictly before any transformation
    if (!/^(\+?91[\-\s]?)?[6-9][\d\s\-]{8,12}\d$/.test(rawPhone)) {
      return NextResponse.json(
        { message: 'Valid 10-digit administrator mobile number is required.' },
        { status: 400 },
      );
    }

    const digits = rawPhone.replace(/\D/g, '');
    const cleanPhone = digits.length > 10 ? digits.slice(-10) : digits;

    // Validate 6-digit OTP code strictly
    if (!/^\d{6}$/.test(rawCode)) {
      return NextResponse.json(
        { message: 'Valid 6-digit OTP verification code is required.' },
        { status: 400 },
      );
    }

    if (!rawChallengeToken) {
      return NextResponse.json(
        { message: 'Your verification session expired. Please request a new OTP.' },
        { status: 401 },
      );
    }

    // Forward verification to authoritative Mubryx-Server
    const res = await forwardToBackend('/admin/auth/login', {
      method: 'POST',
      headers: buildClientContextHeaders(req),
      body: JSON.stringify({
        phone: cleanPhone,
        code: rawCode,
        challengeToken: rawChallengeToken,
      }),
    });

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return NextResponse.json(
        { message: 'Invalid response from authentication server.' },
        { status: 502 },
      );
    }

    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      return NextResponse.json(
        { message: data.message || data?.error?.message || 'Invalid or expired OTP verification code.' },
        { status: res.status },
      );
    }

    // Support both direct payload and NestJS TransformInterceptor wrapped payload
    const payload = data?.data || data;
    const accessToken = payload?.accessToken;
    const refreshToken = payload?.refreshToken;
    const user = payload?.user;

    if (!accessToken) {
      return NextResponse.json(
        { message: 'Authentication failed. Missing token in response.' },
        { status: 502 },
      );
    }

    const response = NextResponse.json({
      success: true,
      message: payload?.message || 'Logged in successfully',
      user,
      accessToken,
    });

    const secureCookie = isSecureCookieRequest(req);

    // Clear short-lived challenge cookie
    response.cookies.set('mubryx_admin_otp_challenge', '', {
      httpOnly: true,
      secure: secureCookie,
      sameSite: 'lax',
      path: '/api/auth',
      maxAge: 0,
    });

    // Set secure HTTP-only session cookies
    response.cookies.set('mubryx_admin_token', accessToken, {
      httpOnly: true,
      secure: secureCookie,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    });

    if (refreshToken) {
      response.cookies.set('mubryx_admin_refresh', refreshToken, {
        httpOnly: true,
        secure: secureCookie,
        sameSite: 'lax',
        path: '/',
        maxAge: 60 * 60 * 24 * 30,
      });
    }

    return response;
  } catch (err: any) {
    return NextResponse.json(
      { message: err?.message || 'Authentication error processing administrator login.' },
      { status: 500 },
    );
  }
}
