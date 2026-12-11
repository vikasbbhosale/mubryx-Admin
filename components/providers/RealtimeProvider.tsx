'use client';

import { useEffect } from 'react';
import { adminRealtime, useRealtimeState } from '@/lib/realtime';
import { queryClient } from '@/lib/query-client';

/**
 * Holds the admin realtime connection open for the whole dashboard session
 * and drops cached admin data as soon as the server reports a change, so the
 * next read (or the page's own realtime refresh) is always fresh.
 */
export default function RealtimeProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    const release = adminRealtime.acquire();
    const unsubscribe = adminRealtime.subscribe(({ event, data }) => {
      if (event === 'technician:location_updated') return;
      if (event.startsWith('booking:') || event === '__resync__') {
        queryClient.invalidateQueriesByPrefix('bookings:');
        queryClient.invalidateQueriesByPrefix('dashboard:');
        if (data?.bookingId) queryClient.invalidateQuery(`booking:detail:${data.bookingId}`);
      }
      if (event.startsWith('technician:') || event === '__resync__') {
        queryClient.invalidateQueriesByPrefix('technicians:');
        queryClient.invalidateQueriesByPrefix('dashboard:');
      }
      if (event.startsWith('d2c:') || event === '__resync__') {
        queryClient.invalidateQueriesByPrefix('d2c:');
      }
      // Business service requests: drop cached counts and that request, so any
      // screen opened next reads fresh data (open screens refetch themselves).
      if (event === 'b2b:work-order' || event === '__resync__') {
        queryClient.invalidateQueriesByPrefix('b2b:wo-overview:');
        queryClient.invalidateQueriesByPrefix('b2b:billing-overview:');
        if (data?.workOrderId) {
          queryClient.invalidateQuery(`b2b:wo:${data.workOrderId}`);
          queryClient.invalidateQuery(`b2b:billing-prepare:${data.workOrderId}`);
        }
      }
    });
    return () => {
      unsubscribe();
      release();
    };
  }, []);

  return (
    <>
      {children}
      <RealtimeStatusPill />
    </>
  );
}

function RealtimeStatusPill() {
  const state = useRealtimeState();
  if (state === 'connected' || state === 'idle') return null;
  const label =
    state === 'offline' ? 'Offline — retrying' : state === 'connecting' ? 'Connecting live updates…' : 'Reconnecting live updates…';
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-full border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800 shadow-sm dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200"
    >
      <span className="h-2 w-2 animate-pulse rounded-full bg-amber-500" />
      {label}
    </div>
  );
}
