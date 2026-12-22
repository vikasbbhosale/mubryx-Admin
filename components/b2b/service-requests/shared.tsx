'use client';

import React, { useEffect, useState } from 'react';
import type { WorkOrderStatus, WorkOrderUrgency } from '@/lib/b2b-admin';

/** Labels and colours shared by the service-requests list and drawer. */

export const STATUS_META: Record<WorkOrderStatus, { label: string; dot: string; cls: string }> = {
  PENDING_ASSIGNMENT: {
    label: 'Waiting for technician',
    dot: 'bg-amber-500',
    cls: 'bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/30',
  },
  ASSIGNED: {
    label: 'Assigned',
    dot: 'bg-sky-500',
    cls: 'bg-sky-500/10 text-sky-800 dark:text-sky-300 border-sky-500/30',
  },
  IN_PROGRESS: {
    label: 'In progress',
    dot: 'bg-blue-600',
    cls: 'bg-blue-500/10 text-blue-800 dark:text-blue-300 border-blue-500/30',
  },
  ON_HOLD: {
    label: 'On hold',
    dot: 'bg-violet-500',
    cls: 'bg-violet-500/10 text-violet-800 dark:text-violet-300 border-violet-500/30',
  },
  WORK_SUBMITTED: {
    label: 'Work submitted',
    dot: 'bg-teal-500',
    cls: 'bg-teal-500/10 text-teal-800 dark:text-teal-300 border-teal-500/30',
  },
  VERIFIED: {
    label: 'Verified',
    dot: 'bg-emerald-500',
    cls: 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 border-emerald-500/30',
  },
  DISPUTED: {
    label: 'Disputed',
    dot: 'bg-rose-500',
    cls: 'bg-rose-500/10 text-rose-800 dark:text-rose-300 border-rose-500/30',
  },
  CLOSED: {
    label: 'Closed',
    dot: 'bg-slate-400',
    cls: 'bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/25',
  },
  CANCELLED: {
    label: 'Cancelled',
    dot: 'bg-slate-400',
    cls: 'bg-slate-500/10 text-slate-600 dark:text-slate-400 border-slate-500/25',
  },
};

export const URGENCY_META: Record<WorkOrderUrgency, { label: string; cls: string }> = {
  NORMAL: { label: 'Normal', cls: 'text-slate-500 dark:text-slate-400' },
  HIGH: { label: 'High', cls: 'text-orange-600 dark:text-orange-400' },
  URGENT: { label: 'Urgent', cls: 'text-rose-600 dark:text-rose-400' },
};

export function WorkOrderStatusBadge({ status }: { status: WorkOrderStatus }) {
  const m = STATUS_META[status] ?? STATUS_META.CLOSED;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[10.5px] font-semibold whitespace-nowrap ${m.cls}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${m.dot}`} aria-hidden />
      {m.label}
    </span>
  );
}

export function UrgencyTag({ urgency }: { urgency: WorkOrderUrgency }) {
  if (urgency === 'NORMAL') return null;
  const m = URGENCY_META[urgency];
  return <span className={`text-[10.5px] font-bold ${m.cls}`}>{m.label}</span>;
}

export function WarrantyBadge({ reopenCount, freeLabel = false }: { reopenCount?: number; freeLabel?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full border text-[9.5px] font-bold uppercase tracking-wide whitespace-nowrap bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30">
      Warranty{reopenCount ? ` #${reopenCount}` : ''}{freeLabel ? ' · ₹0' : ''}
    </span>
  );
}

export function NewFaultBadge() {
  return (
    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full border text-[9.5px] font-bold uppercase tracking-wide whitespace-nowrap bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30">
      New Fault
    </span>
  );
}

/** Current time that ticks, so relative ages stay fresh without impure renders. */
export function useNow(intervalMs = 60_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

export function ago(iso: string | null | undefined, now: number): string {
  if (!iso) return '—';
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return '—';
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  if (d < 30) return `${d} d ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded bg-slate-200/70 dark:bg-slate-800 ${className}`} />;
}

export function EmptyState({
  icon,
  title,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-14 px-6">
      <div className="w-11 h-11 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 mb-3">
        {icon}
      </div>
      <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{title}</p>
      {children && <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm">{children}</div>}
    </div>
  );
}
