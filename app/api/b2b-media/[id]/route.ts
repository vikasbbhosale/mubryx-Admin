import { NextRequest, NextResponse } from 'next/server';
import { SERVER_API_URL } from '@/lib/api';

/**
 * Same-origin relay for photos attached to B2B service requests.
 *
 * The backend issues short-lived HMAC-signed links (`/api/v1/b2b-media/:id`)
 * when it is not presigning S3 URLs. The browser asks this route instead, so
 * images load from the console's own origin; `proxy.ts` has already required
 * an admin session. Only the signed link is forwarded — no cookies or tokens —
 * and anything the backend refuses becomes a plain 404.
 */

const ID = /^[A-Za-z0-9_-]{1,64}$/;
const EXP = /^\d{1,13}$/;
const SIG = /^[A-Za-z0-9_\-+/=.]{1,256}$/;

type Ctx = { params: Promise<{ id: string }> };

const notFound = () =>
  NextResponse.json({ message: 'Not found.' }, { status: 404, headers: { 'Cache-Control': 'no-store' } });

export async function GET(req: NextRequest, ctx: Ctx): Promise<Response> {
  const { id } = await ctx.params;
  const qs = new URL(req.url).searchParams;
  const exp = qs.get('exp') ?? '';
  const sig = qs.get('sig') ?? '';
  if (!ID.test(id) || !EXP.test(exp) || !SIG.test(sig)) return notFound();

  let upstream: Response;
  try {
    const target = `${SERVER_API_URL}/b2b-media/${encodeURIComponent(id)}?exp=${exp}&sig=${encodeURIComponent(sig)}`;
    upstream = await fetch(target, { cache: 'no-store', signal: AbortSignal.timeout(20_000) });
  } catch {
    return NextResponse.json({ message: 'Photo unavailable.' }, { status: 502 });
  }
  const type = upstream.headers.get('content-type') ?? '';
  if (!upstream.ok || !upstream.body || !/^image\/(jpeg|png|webp)$/.test(type)) return notFound();

  const headers = new Headers({
    'Content-Type': type,
    'Cache-Control': 'private, max-age=600',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox",
    'Content-Disposition': 'inline',
  });
  const len = upstream.headers.get('content-length');
  if (len) headers.set('Content-Length', len);
  return new Response(upstream.body, { status: 200, headers });
}
