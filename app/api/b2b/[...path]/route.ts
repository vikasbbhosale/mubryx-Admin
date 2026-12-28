import { NextRequest, NextResponse } from 'next/server';
import { clearAdminAuthCookies, forwardToBackend } from '@/lib/api';

/**
 * Server-side gateway from the admin console to the backend's platform-admin
 * B2B API (`/admin/b2b/*`). The browser never sees the admin token: the
 * HttpOnly `mubryx_admin_token` cookie is forwarded as a bearer by
 * forwardToBackend, and `proxy.ts` has already rejected non-admin sessions.
 *
 * Only the routes below are reachable (method + exact shape). Responses are
 * normalized to `{ data, meta? }` on success and `{ message, field?, details? }`
 * on failure, with the backend's status code preserved. Bodies are never
 * logged (they can carry organization passwords).
 */

const ID = '[A-Za-z0-9_-]{1,64}';

const ROUTES: Array<{ method: string; pattern: RegExp; query?: string[] }> = [
  { method: 'GET', pattern: /^organizations$/, query: ['page', 'limit', 'search'] },
  { method: 'POST', pattern: /^organizations$/ },
  { method: 'POST', pattern: /^credentials\/suggest$/ },
  { method: 'GET', pattern: new RegExp(`^organizations/${ID}$`) },
  { method: 'DELETE', pattern: new RegExp(`^organizations/${ID}$`) },
  {
    method: 'GET',
    pattern: new RegExp(`^organizations/${ID}/members$`),
    query: ['cursor', 'limit', 'search'],
  },
  { method: 'POST', pattern: new RegExp(`^organizations/${ID}/branches/${ID}/review$`) },
  { method: 'GET', pattern: /^branch-requests$/, query: ['status', 'page', 'limit'] },
  { method: 'POST', pattern: new RegExp(`^organizations/${ID}/branches$`) },
  { method: 'PATCH', pattern: new RegExp(`^organizations/${ID}/branches/${ID}$`) },
  { method: 'PATCH', pattern: new RegExp(`^organizations/${ID}/login-id$`) },
  { method: 'POST', pattern: new RegExp(`^organizations/${ID}/password$`) },
  { method: 'POST', pattern: new RegExp(`^organizations/${ID}/(suspend|reactivate)$`) },
  { method: 'POST', pattern: new RegExp(`^organizations/${ID}/activation-token$`) },
  { method: 'POST', pattern: new RegExp(`^organizations/${ID}/owner-recovery$`) },
  {
    method: 'GET',
    pattern: /^technicians\/search$/,
    query: ['q', 'cursor', 'limit', 'organizationId', 'mode'],
  },
  { method: 'POST', pattern: new RegExp(`^organizations/${ID}/technicians$`) },
  {
    method: 'DELETE',
    pattern: new RegExp(`^organizations/${ID}/technicians/${ID}$`),
    query: ['reason', 'release'],
  },
  { method: 'PUT', pattern: new RegExp(`^technicians/${ID}/workforce-mode$`) },
  { method: 'GET', pattern: /^recovery-requests$/, query: ['status', 'page', 'limit'] },
  // Service requests (work orders) raised by business members.
  { method: 'GET', pattern: /^work-orders\/overview$/, query: ['organizationId'] },
  {
    method: 'GET',
    pattern: /^work-orders$/,
    query: ['organizationId', 'branchId', 'status', 'warranty', 'search', 'cursor', 'limit'],
  },
  { method: 'GET', pattern: new RegExp(`^work-orders/${ID}$`) },
  { method: 'GET', pattern: new RegExp(`^work-orders/${ID}/previous-audit$`) },
  { method: 'GET', pattern: new RegExp(`^work-orders/${ID}/candidates$`) },
  { method: 'POST', pattern: new RegExp(`^work-orders/${ID}/parts/${ID}/decision$`) },
  { method: 'POST', pattern: new RegExp(`^work-orders/${ID}/(hold|resume|cancel|urgency|notes|assign)$`) },
  { method: 'POST', pattern: new RegExp(`^recovery-requests/${ID}/resolve$`) },
  // B2B Billing & Invoicing (admin-verified post-completion invoices + 18% GST).
  { method: 'GET', pattern: /^billing\/overview$/, query: ['organizationId'] },
  {
    method: 'GET',
    pattern: /^billing\/queue$/,
    query: ['organizationId', 'branchId', 'stage', 'search', 'cursor', 'limit'],
  },
  { method: 'GET', pattern: new RegExp(`^billing/work-orders/${ID}/prepare$`) },
  { method: 'POST', pattern: new RegExp(`^billing/work-orders/${ID}/issue$`) },
  { method: 'GET', pattern: new RegExp(`^billing/invoices/${ID}$`) },
  { method: 'POST', pattern: new RegExp(`^billing/invoices/${ID}/settle$`) },
  { method: 'POST', pattern: new RegExp(`^billing/invoices/${ID}/reissue$`) },
  // Job-Based Technician Attendance (daily register, bulk mark, analytics, stats).
  {
    method: 'GET',
    pattern: /^attendance\/daily$/,
    query: ['date', 'search', 'status', 'organizationId', 'city'],
  },
  { method: 'PUT', pattern: /^attendance\/mark$/ },
  { method: 'DELETE', pattern: /^attendance\/mark$/, query: ['technicianId', 'date'] },
  { method: 'POST', pattern: /^attendance\/bulk-mark$/ },
  {
    method: 'GET',
    pattern: /^attendance\/overview$/,
    query: ['month', 'organizationId', 'city'],
  },
  {
    method: 'GET',
    pattern: new RegExp(`^attendance/technicians/${ID}/stats$`),
    query: ['month'],
  },
  {
    method: 'GET',
    pattern: /^attendance\/leave-requests$/,
    query: ['status'],
  },
  {
    method: 'POST',
    pattern: new RegExp(`^attendance/leave-requests/${ID}/review$`),
  },
];

type Ctx = { params: Promise<{ path: string[] }> };

async function handle(req: NextRequest, ctx: Ctx): Promise<NextResponse> {
  const { path } = await ctx.params;
  const subPath = (path || []).join('/');
  const route = ROUTES.find((r) => r.method === req.method && r.pattern.test(subPath));
  if (!route) {
    return NextResponse.json({ message: 'Not found.' }, { status: 404 });
  }

  const incoming = new URL(req.url).searchParams;
  const query = new URLSearchParams();
  for (const key of route.query ?? []) {
    const v = incoming.get(key);
    if (v !== null && v !== '') query.set(key, v.slice(0, 200));
  }
  const qs = query.toString();

  const headers = new Headers();
  const idem = req.headers.get('x-idempotency-key');
  if (idem) headers.set('X-Idempotency-Key', idem.slice(0, 120));

  let body: string | undefined;
  if (req.method !== 'GET') {
    const raw = await req.text();
    if (raw) {
      try {
        JSON.parse(raw);
      } catch {
        return NextResponse.json({ message: 'Invalid JSON body.' }, { status: 400 });
      }
      body = raw;
      headers.set('Content-Type', 'application/json');
    }
  }

  let res: Response;
  try {
    res = await forwardToBackend(`/admin/b2b/${subPath}${qs ? `?${qs}` : ''}`, {
      method: req.method,
      headers,
      body,
    });
  } catch {
    return NextResponse.json(
      { message: 'Cannot reach the Mubryx API. Please try again.' },
      { status: 502 },
    );
  }

  const json = await res.json().catch(() => null);
  const noStore = { 'Cache-Control': 'no-store' };

  if (!res.ok) {
    const detailText =
      json?.error === 'VALIDATION_ERROR' && Array.isArray(json?.details)
        ? json.details.filter((d: unknown): d is string => typeof d === 'string').join(' ')
        : '';
    const message = detailText
      ? detailText
      : Array.isArray(json?.message)
        ? json.message.join(' ')
        : json?.message || json?.error?.message || `Request failed (${res.status}).`;
    const response = NextResponse.json(
      {
        message,
        ...(json?.field ? { field: json.field } : {}),
        ...(typeof json?.error === 'string' ? { code: json.error } : {}),
        ...(Array.isArray(json?.details) ? { details: json.details } : {}),
      },
      { status: res.status, headers: noStore },
    );
    if (res.status === 401) {
      clearAdminAuthCookies(response);
    }
    return response;
  }

  const data = json && typeof json === 'object' && 'data' in json ? json.data : json;
  const meta =
    json && typeof json === 'object' && json.meta && Object.keys(json.meta).length
      ? json.meta
      : undefined;
  // Pinned record alongside a page (e.g. the owner above the member list).
  const owner = json && typeof json === 'object' && 'owner' in json ? json.owner : undefined;
  return NextResponse.json({ data, ...(meta ? { meta } : {}), ...(owner !== undefined ? { owner } : {}) }, {
    status: res.status,
    headers: noStore,
  });
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
