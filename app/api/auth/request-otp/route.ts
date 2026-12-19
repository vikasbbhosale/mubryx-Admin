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

    // Enforce strict regex validation FIRST so injection payloads are not stripped into valid numbers
    if (!/^(\+?91[\-\s]?)?[6-9][\d\s\-]{8,12}\d$/.test(rawPhone)) {
      return NextResponse.json(
        { message: 'Please enter a valid 10-digit authorized Indian mobile number.' },
        { status: 400 },
      );
    }

    const digits = rawPhone.replace(/\D/g, '');
    const cleanPhone = digits.length > 10 ? digits.slice(-10) : digits;

    // Forward to authoritative Mubryx-Server
    const res = await forwardToBackend('/admin/auth/request-otp', {
      method: 'POST',
      headers: buildClientContextHeaders(req),
      body: JSON.stringify({ phone: cleanPhone }),
    });

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return NextResponse.json(
        { message: 'Invalid response from authentication server.' },
        { status: 502 },
      );
    }

    const data = await res.json().catch(() => ({}));
    const payload = data?.data || data;

    if (!res.ok) {
      return NextResponse.json(
        { message: payload?.message || data?.message || 'Access Denied: Not an authorized administrator.' },
        { status: res.status },
      );
    }

    const expiresIn = Number(payload?.expiresIn) || 300;
    const resendAvailableIn = Number(payload?.resendAvailableIn) || 45;
    const challengeToken =
      typeof payload?.challengeToken === 'string' && payload.challengeToken.trim()
        ? payload.challengeToken.trim()
        : undefined;

    if (!challengeToken) {
      return NextResponse.json(
        {
          message:
            'Authentication server did not issue a verification challenge. Ensure the backend deployment is up to date.',
        },
        { status: 502 },
      );
    }

    const response = NextResponse.json({
      success: true,
      requireOtp: true,
      message: payload?.message || 'OTP sent to authorized administrator channels.',
      challengeId: payload?.challengeId,
      challengeToken,
      phoneMasked: payload?.phoneMasked,
      emailMasked: payload?.emailMasked ?? null,
      deliveryChannels: payload?.deliveryChannels ?? { sms: true, email: Boolean(payload?.emailMasked) },
      expiresIn,
      resendAvailableIn,
    });

    if (challengeToken) {
      response.cookies.set('mubryx_admin_otp_challenge', challengeToken, {
        httpOnly: true,
        secure: isSecureCookieRequest(req),
        sameSite: 'lax',
        path: '/api/auth',
        maxAge: expiresIn,
      });
    }

    return response;
  } catch (err: any) {
    return NextResponse.json(
      { message: err?.message || 'Connection error requesting administrator OTP.' },
      { status: 500 },
    );
  }
}
