'use client';

import React, { useState } from 'react';
import type {
  AttendanceOverviewResponse,
  AttendanceStatus,
} from '@/lib/b2b-admin';

export type ActiveAttendanceStatus =
  | 'PRESENT'
  | 'LATE'
  | 'HALF_DAY'
  | 'ABSENT'
  | 'ON_LEAVE';

export interface AttendanceStatusMeta {
  value: AttendanceStatus;
  short: string;
  label: string;
  weightLabel: string;
  activeBtn: string;
  inactiveBtn: string;
  badgeCls: string;
  calendarCls: string;
  dotCls: string;
  barCls: string;
}

export const ATTENDANCE_STATUS_ORDER: ActiveAttendanceStatus[] = [
  'PRESENT',
  'LATE',
  'HALF_DAY',
  'ABSENT',
  'ON_LEAVE',
];

export const ATTENDANCE_STATUS_META: Record<AttendanceStatus, AttendanceStatusMeta> = {
  PRESENT: {
    value: 'PRESENT',
    short: 'P',
    label: 'Present',
    weightLabel: '1.0 day',
    activeBtn:
      'bg-emerald-600 text-white border-emerald-600 shadow-xs ring-2 ring-emerald-500/25',
    inactiveBtn:
      'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300 hover:bg-emerald-50/70 dark:hover:bg-emerald-500/10',
    badgeCls:
      'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
    calendarCls:
      'bg-emerald-500/15 border-emerald-500/35 text-emerald-800 dark:text-emerald-200',
    dotCls: 'bg-emerald-500',
    barCls: 'bg-emerald-500',
  },
  HALF_DAY: {
    value: 'HALF_DAY',
    short: 'HD',
    label: 'Half-Day',
    weightLabel: '0.5 day',
    activeBtn:
      'bg-amber-500 text-white border-amber-500 shadow-xs ring-2 ring-amber-500/25',
    inactiveBtn:
      'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-amber-400 hover:text-amber-700 dark:hover:text-amber-300 hover:bg-amber-50/70 dark:hover:bg-amber-500/10',
    badgeCls:
      'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25',
    calendarCls:
      'bg-amber-500/15 border-amber-500/35 text-amber-800 dark:text-amber-200',
    dotCls: 'bg-amber-500',
    barCls: 'bg-amber-400',
  },
  ABSENT: {
    value: 'ABSENT',
    short: 'A',
    label: 'Absent',
    weightLabel: '0.0 day',
    activeBtn:
      'bg-rose-600 text-white border-rose-600 shadow-xs ring-2 ring-rose-500/25',
    inactiveBtn:
      'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-rose-400 hover:text-rose-700 dark:hover:text-rose-300 hover:bg-rose-50/70 dark:hover:bg-rose-500/10',
    badgeCls:
      'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25',
    calendarCls:
      'bg-rose-500/15 border-rose-500/35 text-rose-800 dark:text-rose-200',
    dotCls: 'bg-rose-500',
    barCls: 'bg-rose-500',
  },
  ON_LEAVE: {
    value: 'ON_LEAVE',
    short: 'LV',
    label: 'Leave',
    weightLabel: '0.0 day',
    activeBtn:
      'bg-sky-600 text-white border-sky-600 shadow-xs ring-2 ring-sky-500/25',
    inactiveBtn:
      'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-sky-400 hover:text-sky-700 dark:hover:text-sky-300 hover:bg-sky-50/70 dark:hover:bg-sky-500/10',
    badgeCls:
      'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/25',
    calendarCls:
      'bg-sky-500/15 border-sky-500/35 text-sky-800 dark:text-sky-200',
    dotCls: 'bg-sky-500',
    barCls: 'bg-sky-400',
  },
  LATE: {
    value: 'LATE',
    short: 'L',
    label: 'Late',
    weightLabel: '1.0 day (Late)',
    activeBtn:
      'bg-orange-500 text-white border-orange-500 shadow-xs ring-2 ring-orange-500/25',
    inactiveBtn:
      'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-orange-400 hover:text-orange-700 dark:hover:text-orange-300 hover:bg-orange-50/70 dark:hover:bg-orange-500/10',
    badgeCls:
      'bg-orange-500/10 text-orange-700 dark:text-orange-300 border-orange-500/25',
    calendarCls:
      'bg-orange-500/15 border-orange-500/35 text-orange-800 dark:text-orange-200',
    dotCls: 'bg-orange-500',
    barCls: 'bg-orange-400',
  },
  WEEK_OFF: {
    value: 'WEEK_OFF',
    short: 'LV',
    label: 'Leave',
    weightLabel: '0.0 day',
    activeBtn:
      'bg-sky-600 text-white border-sky-600 shadow-xs ring-2 ring-sky-500/25',
    inactiveBtn:
      'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700',
    badgeCls:
      'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/25',
    calendarCls:
      'bg-sky-500/15 border-sky-500/35 text-sky-800 dark:text-sky-200',
    dotCls: 'bg-sky-500',
    barCls: 'bg-sky-400',
  },
};

export function TechnicianAvatar({
  photo,
  name,
  isOnline,
  size = 'md',
}: {
  photo?: string | null;
  name: string;
  isOnline?: boolean;
  size?: 'sm' | 'md' | 'lg';
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const sizeCls =
    size === 'sm'
      ? 'w-8 h-8 text-[11px]'
      : size === 'lg'
        ? 'w-11 h-11 text-sm'
        : 'w-9 h-9 text-xs';
  const dotCls = size === 'lg' ? 'w-3 h-3' : 'w-2.5 h-2.5';

  return (
    <div
      className={`relative ${sizeCls} rounded-full bg-blue-600/10 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-slate-200 dark:border-slate-700 overflow-hidden flex items-center justify-center font-bold flex-shrink-0`}
    >
      {photo && !imgFailed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={photo}
          alt=""
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        (name || 'T').trim().slice(0, 1).toUpperCase()
      )}
      {isOnline && (
        <span
          className={`absolute bottom-0 right-0 ${dotCls} rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-900`}
          title="Online now"
        />
      )}
    </div>
  );
}

export function AttendanceStatusBadge({
  status,
  compact = false,
}: {
  status: AttendanceStatus | null | undefined;
  compact?: boolean;
}) {
  if (!status) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-dashed border-slate-300 dark:border-slate-700 text-[10px] font-semibold text-slate-400 dark:text-slate-500">
        {compact ? '—' : 'Unmarked'}
      </span>
    );
  }
  const m = ATTENDANCE_STATUS_META[status];
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10.5px] font-semibold ${m.badgeCls}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${m.dotCls}`} />
      {compact ? m.short : m.label}
    </span>
  );
}

// ── IST Calendar Helpers ─────────────────────────────────────────────────────

const IST_OFFSET_MS = 330 * 60_000;

export function getTodayIstKey(): string {
  const local = new Date(Date.now() + IST_OFFSET_MS);
  const y = local.getUTCFullYear();
  const m = String(local.getUTCMonth() + 1).padStart(2, '0');
  const d = String(local.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentIstMonthKey(): string {
  return getTodayIstKey().slice(0, 7);
}

export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

export function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + deltaMonths, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function formatHumanDateKey(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function computeHoursPreview(
  checkIn?: string | null,
  checkOut?: string | null,
): number | null {
  if (!checkIn || !checkOut) return null;
  const inM = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(checkIn.trim());
  const outM = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(checkOut.trim());
  if (!inM || !outM) return null;
  const start = Number(inM[1]) * 60 + Number(inM[2]);
  const end = Number(outM[1]) * 60 + Number(outM[2]);
  if (end < start) return null;
  return Math.round(((end - start) / 60) * 100) / 100;
}

export function rateToneClass(rate: number | null | undefined): string {
  if (rate == null) return 'text-slate-400 dark:text-slate-500';
  if (rate >= 90) return 'text-emerald-600 dark:text-emerald-400';
  if (rate >= 75) return 'text-blue-600 dark:text-blue-400';
  if (rate >= 60) return 'text-amber-600 dark:text-amber-400';
  return 'text-rose-600 dark:text-rose-400';
}

function csvCell(v: unknown): string {
  const s = v == null ? '' : String(v);
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function downloadMonthlyAttendanceCsv(overview: AttendanceOverviewResponse) {
  const headers = [
    'Technician Name',
    'Phone',
    'City',
    'PIN',
    'Mode',
    'Assigned Businesses',
    'Present',
    'Half-Day',
    'Absent',
    'Leave',
    'Unmarked Days',
    'Effective Paid Days',
    'Attendance %',
    'Avg Shift Hours',
    'Current Streak',
    'Best Streak',
    'B2B Jobs Completed',
  ];

  const rows = overview.leaderboard.map((row) => [
    row.fullName,
    row.phone ?? '',
    row.currentCity ?? '',
    row.pinCode ?? '',
    row.workforceMode,
    row.organizations.map((o) => o.displayName).join(' | '),
    row.presentDays + row.lateDays,
    row.halfDays,
    row.absentDays,
    row.onLeaveDays,
    row.unmarkedDays,
    row.effectiveDays,
    row.attendanceRate != null ? `${row.attendanceRate}%` : '',
    row.avgWorkHours != null ? row.avgWorkHours : '',
    row.currentStreak,
    row.bestStreak,
    row.b2bJobsCompletedInMonth,
  ]);

  const csv =
    '\uFEFF' +
    [headers, ...rows].map((line) => line.map(csvCell).join(',')).join('\r\n');

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `mubryx-job-based-attendance-${overview.month}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
