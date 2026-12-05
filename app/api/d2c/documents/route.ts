import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { SERVER_API_URL } from '@/lib/api';

/**
 * Streams a D2C technician document/image to the admin browser.
 *
 * SECURITY: this endpoint fetches server-side, so the target is strictly
 * allow-listed to avoid SSRF:
 *   - backend upload paths (/uploads/..., /public/uploads/...), always
 *     re-homed onto the configured backend host, and
 *   - HTTPS Wasabi object-storage URLs.
 * Anything else is rejected. Redirects are not followed.
 * Access requires an admin session (enforced in proxy.ts). Private files
 * (KYC) are authorised by the backend: the admin's bearer token is forwarded
 * to the backend host only — never to object storage.
 */

const UPLOAD_PATH_RE = /^\/(?:api\/v1\/)?(?:public\/)?uploads\/[A-Za-z0-9._\-\/%]+$/;
const WASABI_HOST_RE = /^(?:[a-z0-9-]+\.)*wasabisys\.com$/i;
const MUBRYX_S3_VHOST_RE = /^mubryx-[a-z0-9.-]+\.s3(?:[.-][a-z0-9-]+)?\.amazonaws\.com$/i;
const S3_PATH_STYLE_RE = /^s3(?:[.-][a-z0-9-]+)?\.amazonaws\.com$/i;

function isAllowedObjectStorageUrl(parsed: URL): boolean {
  if (parsed.protocol !== 'https:' || parsed.port) return false;
  const hostname = parsed.hostname.toLowerCase();

  if (WASABI_HOST_RE.test(hostname)) return true;

  const configuredBucket = process.env.AWS_S3_BUCKET_NAME?.trim().toLowerCase();
  const configuredRegion = process.env.AWS_REGION?.trim().toLowerCase();
  const configuredEndpoint = process.env.AWS_S3_ENDPOINT?.trim();

  if (configuredEndpoint) {
    try {
      const ep = new URL(configuredEndpoint);
      if (hostname === ep.hostname.toLowerCase()) return true;
    } catch {
      // Ignore malformed custom endpoint env
    }
  }

  if (configuredBucket) {
    const allowedVHosts = new Set<string>([
      `${configuredBucket}.s3.amazonaws.com`,
      `${configuredBucket}.s3-accelerate.amazonaws.com`,
    ]);
    if (configuredRegion) {
      allowedVHosts.add(`${configuredBucket}.s3.${configuredRegion}.amazonaws.com`);
      allowedVHosts.add(`${configuredBucket}.s3-fips.${configuredRegion}.amazonaws.com`);
    }
    if (allowedVHosts.has(hostname)) return true;
    if (
      S3_PATH_STYLE_RE.test(hostname) &&
      parsed.pathname.toLowerCase().startsWith(`/${configuredBucket}/`)
    ) {
      return true;
    }
    return false;
  }

  // Fallback when Admin deploy env omits AWS_S3_BUCKET_NAME: restrict to mubryx-* S3 hosts
  if (MUBRYX_S3_VHOST_RE.test(hostname)) return true;
  if (
    S3_PATH_STYLE_RE.test(hostname) &&
    /^\/mubryx-[a-z0-9.-]+\//i.test(parsed.pathname)
  ) {
    return true;
  }
  return false;
}

const SIGNED_QUERY_KEYS = ['exp', 'sig'];

/** Keeps only the signed-link params (exp, sig) from the original URL. */
function signedQuery(raw: string): string {
  const idx = raw.indexOf('?');
  if (idx === -1) return '';
  const params = new URLSearchParams(raw.slice(idx + 1).split('#')[0]);
  const kept = new URLSearchParams();
  for (const k of SIGNED_QUERY_KEYS) {
    const v = params.get(k);
    if (v) kept.set(k, v);
  }
  const q = kept.toString();
  return q ? `?${q}` : '';
}

function resolveAllowedUrl(rawTarget: string): { url: string; isBackend: boolean } | null {
  const backendBase = SERVER_API_URL.replace(/\/api\/v1\/?$/, '').replace(/\/+$/, '');

  // Relative backend upload path
  if (rawTarget.startsWith('/') && !rawTarget.startsWith('//')) {
    const path = rawTarget.split(/[?#]/)[0];
    if (!UPLOAD_PATH_RE.test(path) || path.includes('..')) return null;
    return { url: `${backendBase}${path}${signedQuery(rawTarget)}`, isBackend: true };
  }

  let parsed: URL;
  try {
    parsed = new URL(rawTarget);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  if (parsed.username || parsed.password) return null;

  // Absolute URL pointing at an upload path on any (old/LAN/prod) backend host:
  // keep only the path and re-home it onto the configured backend.
  const uploadIdx = parsed.pathname.search(/\/(?:public\/)?uploads\//);
  if (uploadIdx !== -1 && !isAllowedObjectStorageUrl(parsed)) {
    const path = parsed.pathname.substring(uploadIdx);
    if (!UPLOAD_PATH_RE.test(path) || path.includes('..')) return null;
    return { url: `${backendBase}${path}${signedQuery(rawTarget)}`, isBackend: true };
  }

  // Object storage (S3 or legacy Wasabi), HTTPS only, default port only
  if (isAllowedObjectStorageUrl(parsed)) {
    return { url: parsed.toString(), isBackend: false };
  }

  return null;
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const targetUrl = searchParams.get('url');

    if (!targetUrl) {
      return NextResponse.json({ message: 'Missing document url parameter' }, { status: 400 });
    }

    const resolved = resolveAllowedUrl(targetUrl);
    if (!resolved) {
      return NextResponse.json({ message: 'Document location not allowed' }, { status: 400 });
    }

    const headers: Record<string, string> = { Accept: 'image/*,application/pdf' };
    if (resolved.isBackend) {
      const token = (await cookies()).get('mubryx_admin_token')?.value;
      if (token) headers.Authorization = `Bearer ${token}`;
    }

    let res = await fetch(resolved.url, {
      method: 'GET',
      headers,
      cache: 'no-store',
      redirect: 'manual',
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      const nextTarget = location ? resolveAllowedUrl(location) : null;
      if (!nextTarget) {
        return NextResponse.json(
          { message: 'Blocked untrusted storage redirect' },
          { status: 502 },
        );
      }
      const nextHeaders: Record<string, string> = { Accept: 'image/*,application/pdf' };
      if (nextTarget.isBackend && headers.Authorization) {
        nextHeaders.Authorization = headers.Authorization;
      }
      res = await fetch(nextTarget.url, {
        method: 'GET',
        headers: nextHeaders,
        cache: 'no-store',
        redirect: 'manual',
      });
    }

    if (!res.ok) {
      return NextResponse.json(
        { message: `Document unreachable (${res.status})` },
        { status: res.status >= 400 ? res.status : 502 },
      );
    }

    const contentType = res.headers.get('content-type') || 'application/octet-stream';
    if (!/^(image\/|application\/pdf)/i.test(contentType)) {
      return NextResponse.json({ message: 'Unsupported document type' }, { status: 415 });
    }

    const arrayBuffer = await res.arrayBuffer();

    return new Response(Buffer.from(arrayBuffer), {
      status: 200,
      headers: {
        'Content-Type': contentType,
        // KYC documents: never store in shared caches
        'Cache-Control': 'private, max-age=300',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { message: error?.message || 'Error streaming document' },
      { status: 500 },
    );
  }
}
