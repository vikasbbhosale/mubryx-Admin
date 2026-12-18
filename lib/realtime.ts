'use client';

/**
 * Admin console realtime client (browser).
 *
 * - Authenticates every handshake with a fresh 2-minute ticket minted from the
 *   httpOnly session cookie (/api/realtime/ticket).
 * - Reconnects forever (backoff + jitter); also revives the socket when the
 *   server refused it, when the tab becomes visible again and when the browser
 *   comes back online.
 * - Socket.IO connection-state recovery replays packets missed during short
 *   drops; longer gaps trigger `resync` so pages refetch over REST.
 * - Duplicate packets (same eventId) are dropped.
 */
import { io, Socket } from 'socket.io-client';
import { useEffect, useRef, useState } from 'react';
import { redirectToAdminLoginOnce } from './auth-redirect';

export type AdminRealtimeState = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'offline';
export type AdminRealtimeEvent = { event: string; data: any };

const RESYNC_EVENT = '__resync__';

function resolveSocketUrl(): string {
  const raw = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:3000/api/v1';
  try {
    return new URL(raw).origin;
  } catch {
    return raw.replace(/\/api\/v1\/?$/, '');
  }
}

async function fetchTicket(): Promise<string> {
  const res = await fetch('/api/realtime/ticket', { method: 'POST', cache: 'no-store' });
  if (res.status === 401) {
    // Session ended — send the admin to login once.
    redirectToAdminLoginOnce('session_expired');
    throw new Error('UNAUTHENTICATED');
  }
  if (!res.ok) throw new Error(`Ticket request failed (${res.status})`);
  const body = await res.json();
  if (!body?.token) throw new Error('Ticket missing');
  return body.token as string;
}

class AdminRealtimeClient {
  private socket: Socket | null = null;
  private state: AdminRealtimeState = 'idle';
  private hasConnectedBefore = false;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private retryAttempt = 0;
  private refCount = 0;
  private readonly listeners = new Set<(e: AdminRealtimeEvent) => void>();
  private readonly stateListeners = new Set<(s: AdminRealtimeState) => void>();
  private readonly seen = new Set<string>();
  private readonly seenOrder: string[] = [];
  private lifecycleBound = false;

  acquire(): () => void {
    this.refCount += 1;
    this.start();
    return () => {
      this.refCount = Math.max(0, this.refCount - 1);
      if (this.refCount === 0) this.stop();
    };
  }

  subscribe(listener: (e: AdminRealtimeEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  onState(listener: (s: AdminRealtimeState) => void): () => void {
    this.stateListeners.add(listener);
    listener(this.state);
    return () => this.stateListeners.delete(listener);
  }

  private setState(s: AdminRealtimeState) {
    if (this.state === s) return;
    this.state = s;
    this.stateListeners.forEach((l) => l(s));
  }

  private emitLocal(e: AdminRealtimeEvent) {
    this.listeners.forEach((l) => {
      try {
        l(e);
      } catch (err) {
        console.warn('[AdminRealtime] listener error', err);
      }
    });
  }

  private isDuplicate(payload: any) {
    const id = payload?.eventId;
    if (!id) return false;
    if (this.seen.has(id)) return true;
    this.seen.add(id);
    this.seenOrder.push(id);
    if (this.seenOrder.length > 500) {
      const old = this.seenOrder.shift();
      if (old) this.seen.delete(old);
    }
    return false;
  }

  private start() {
    if (typeof window === 'undefined') return;
    this.bindLifecycle();
    if (this.socket) {
      if (!this.socket.connected) this.socket.connect();
      return;
    }

    const s = io(resolveSocketUrl(), {
      autoConnect: false,
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10000,
      randomizationFactor: 0.5,
      timeout: 20000,
      withCredentials: false,
      auth: (cb: (data: object) => void) => {
        fetchTicket()
          .then((token) => cb({ token, appType: 'ADMIN' }))
          .catch(() => cb({ token: '', appType: 'ADMIN' }));
      },
      query: { appType: 'ADMIN' },
    });
    this.socket = s;

    s.on('connect', () => {
      this.retryAttempt = 0;
      this.clearRetry();
      this.setState('connected');
      const recovered = Boolean((s as any).recovered);
      s.emit('client:sync', {});
      if (this.hasConnectedBefore && !recovered) {
        this.emitLocal({ event: RESYNC_EVENT, data: { reason: 'reconnect' } });
      }
      this.hasConnectedBefore = true;
    });
    s.on('disconnect', (reason) => {
      this.setState(navigator.onLine ? 'reconnecting' : 'offline');
      if (reason === 'io server disconnect') this.scheduleRetry();
    });
    s.on('connect_error', () => {
      this.setState(navigator.onLine ? 'reconnecting' : 'offline');
      // A refused handshake leaves the socket inactive; retry with a new ticket.
      if (!s.active) this.scheduleRetry();
    });
    s.onAny((event: string, payload: any) => {
      if (this.isDuplicate(payload)) return;
      this.emitLocal({ event, data: payload?.data ?? payload });
    });

    this.setState('connecting');
    s.connect();
  }

  private stop() {
    this.clearRetry();
    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.offAny();
      this.socket.disconnect();
      this.socket = null;
    }
    this.hasConnectedBefore = false;
    this.setState('idle');
  }

  private scheduleRetry() {
    if (this.retryTimer || this.refCount === 0) return;
    const base = Math.min(1000 * 2 ** Math.min(this.retryAttempt++, 5), 15000);
    const delay = base / 2 + Math.random() * (base / 2);
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      if (this.socket && !this.socket.connected) this.socket.connect();
    }, delay);
  }

  private clearRetry() {
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
  }

  private bindLifecycle() {
    if (this.lifecycleBound) return;
    this.lifecycleBound = true;
    let hiddenAt: number | null = null;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now();
        return;
      }
      const pausedFor = hiddenAt ? Date.now() - hiddenAt : 0;
      hiddenAt = null;
      if (this.socket && !this.socket.connected) {
        this.clearRetry();
        this.socket.connect();
      }
      if (pausedFor > 10000) {
        this.emitLocal({ event: RESYNC_EVENT, data: { reason: 'foreground' } });
      }
    });
    window.addEventListener('online', () => {
      if (this.socket && !this.socket.connected) {
        this.clearRetry();
        this.socket.connect();
      }
    });
    window.addEventListener('offline', () => this.setState('offline'));
  }
}

export const adminRealtime = new AdminRealtimeClient();

/** Event name prefixes that change data shown on booking/ops pages. */
const OPS_PREFIXES = ['booking:', 'technician:status', 'technician:assignment', 'd2c:admin:', 'd2c:job:'];

/**
 * Calls `refresh` (debounced) whenever a realtime event matching `prefixes`
 * arrives, or a resync is required. Location pings are ignored.
 */
export function useRealtimeRefresh(
  refresh: () => void,
  options: { prefixes?: string[]; debounceMs?: number } = {},
) {
  const refreshRef = useRef(refresh);
  useEffect(() => {
    refreshRef.current = refresh;
  });
  const { prefixes = OPS_PREFIXES, debounceMs = 600 } = options;
  const prefixKey = prefixes.join('|');

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const list = prefixKey.split('|');
    const unsubscribe = adminRealtime.subscribe(({ event }) => {
      if (event === 'technician:location_updated') return;
      if (event !== RESYNC_EVENT && !list.some((p) => event.startsWith(p))) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => refreshRef.current(), debounceMs);
    });
    return () => {
      if (timer) clearTimeout(timer);
      unsubscribe();
    };
  }, [prefixKey, debounceMs]);
}

/** Socket event the backend sends admins for every business service-request change. */
export const B2B_WORK_ORDER_EVENT = 'b2b:work-order';

/**
 * Calls `onChange(ids)` (debounced, batched) when business service requests
 * change: `ids` are the request ids reported in the window, or `null` after a
 * reconnect / foreground resync (anything may have changed: refetch all).
 */
export function useB2bWorkOrderChanges(
  onChange: (ids: Set<string> | null) => void,
  debounceMs = 500,
) {
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  });
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let ids: Set<string> | null = new Set();
    const unsubscribe = adminRealtime.subscribe(({ event, data }) => {
      if (event === RESYNC_EVENT) ids = null;
      else if (event === B2B_WORK_ORDER_EVENT && typeof data?.workOrderId === 'string') ids?.add(data.workOrderId);
      else return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        const batch = ids;
        ids = new Set();
        timer = null;
        onChangeRef.current(batch);
      }, debounceMs);
    });
    return () => {
      if (timer) clearTimeout(timer);
      unsubscribe();
    };
  }, [debounceMs]);
}

export function useRealtimeState(): AdminRealtimeState {
  const [state, setState] = useState<AdminRealtimeState>('idle');
  useEffect(() => adminRealtime.onState(setState), []);
  return state;
}
