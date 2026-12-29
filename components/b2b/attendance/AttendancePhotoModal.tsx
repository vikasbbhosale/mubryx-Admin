'use client';

import React, { useEffect } from 'react';
import { Camera, CheckCircle2, Clock, X } from 'lucide-react';
import type { AttendanceRecord, AttendanceStatus } from '@/lib/b2b-admin';
import {
  ATTENDANCE_STATUS_META,
  ATTENDANCE_STATUS_ORDER,
  AttendanceStatusBadge,
  formatHumanDateKey,
} from './attendance-utils';

export interface AttendancePhotoTarget {
  technicianId: string;
  fullName: string;
  date: string;
  record: AttendanceRecord;
  isFuture?: boolean;
}

export function formatIstTimestamp(iso?: string | null): string {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '—';
  return dt.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
  });
}

export function AttendancePhotoModal({
  target,
  onClose,
  onOverrideStatus,
  saving,
}: {
  target: AttendancePhotoTarget;
  onClose: () => void;
  onOverrideStatus: (status: AttendanceStatus) => void;
  saving?: boolean;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const { record, fullName, date } = target;
  const photoUrl = record.checkInPhotoUrl;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Attendance check-in photo"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-3.5 border-b border-slate-100 dark:border-slate-800">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                {fullName}
              </h3>
              <AttendanceStatusBadge status={record.status} />
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-2 flex-wrap">
              <span>{formatHumanDateKey(date)}</span>
              {record.checkInAt && (
                <span className="inline-flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-200">
                  <Clock className="w-3 h-3 text-blue-500" />
                  Checked in {formatIstTimestamp(record.checkInAt)} IST
                </span>
              )}
              {record.lateMinutes != null && record.lateMinutes > 0 && (
                <span className="text-orange-600 dark:text-orange-400 font-semibold">
                  (+{record.lateMinutes}m after 10:30 AM)
                </span>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close photo preview"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Full Photo */}
        <div className="bg-slate-950 flex items-center justify-center min-h-[280px] max-h-[60vh] overflow-hidden">
          {photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={photoUrl}
              alt={`${fullName} check-in selfie`}
              className="w-full max-h-[60vh] object-contain"
            />
          ) : (
            <div className="text-slate-400 text-xs flex flex-col items-center gap-2 py-12">
              <Camera className="w-6 h-6 opacity-60" />
              {record.checkInAt
                ? 'Check-in photo auto-deleted at 8:00 PM IST shift end'
                : 'No check-in photo available'}
            </div>
          )}
        </div>

        {/* Verify / Manual Override Controls */}
        <div className="px-5 py-3.5 space-y-2.5 bg-slate-50/70 dark:bg-slate-950/50 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
              Verify uniform &amp; manually update if needed:
            </span>
            <span className="text-slate-400">
              {record.isManualOverride ? 'Manual override' : 'Auto-marked'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {ATTENDANCE_STATUS_ORDER.map((st) => {
              const m = ATTENDANCE_STATUS_META[st];
              const active = record.status === st;
              const disabled = Boolean(target.isFuture) && st !== 'ON_LEAVE';
              return (
                <button
                  key={st}
                  type="button"
                  disabled={saving || disabled}
                  onClick={() => onOverrideStatus(st)}
                  className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    active ? m.activeBtn : m.inactiveBtn
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
