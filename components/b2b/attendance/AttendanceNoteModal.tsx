'use client';

import React, { useState } from 'react';
import { Clock, Sparkles, Trash2 } from 'lucide-react';
import {
  b2bAdminApi,
  useAdminMutation,
  type AttendanceRecord,
  type AttendanceStatus,
} from '@/lib/b2b-admin';
import { Button, Field, InlineError, Modal, TextArea, TextInput } from '@/components/b2b/ui';
import {
  ATTENDANCE_STATUS_META,
  ATTENDANCE_STATUS_ORDER,
  computeHoursPreview,
  formatHumanDateKey,
} from './attendance-utils';

const SHIFT_PRESETS: Array<{ label: string; inTime: string; outTime: string }> = [
  { label: '09:00 – 18:00', inTime: '09:00', outTime: '18:00' },
  { label: '09:30 – 18:30', inTime: '09:30', outTime: '18:30' },
  { label: '10:00 – 19:00', inTime: '10:00', outTime: '19:00' },
  { label: 'Half (09:30 – 14:00)', inTime: '09:30', outTime: '14:00' },
];

const NON_SHIFT: AttendanceStatus[] = ['ABSENT', 'ON_LEAVE'];

export interface AttendanceNoteTarget {
  technicianId: string;
  fullName: string;
  date: string;
  isFuture: boolean;
  record: AttendanceRecord | null;
  suggestedCheckInTime?: string | null;
}

export function AttendanceNoteModal({
  target,
  onClose,
  onSaved,
}: {
  target: AttendanceNoteTarget;
  onClose: () => void;
  onSaved: () => void;
}) {
  return (
    <AttendanceNoteModalInner
      key={`${target.technicianId}:${target.date}:${target.record?.updatedAt ?? 'new'}`}
      target={target}
      onClose={onClose}
      onSaved={onSaved}
    />
  );
}

function AttendanceNoteModalInner({
  target,
  onClose,
  onSaved,
}: {
  target: AttendanceNoteTarget;
  onClose: () => void;
  onSaved: () => void;
}) {
  const defaultStatus: AttendanceStatus =
    target.record?.status ?? (target.isFuture ? 'ON_LEAVE' : 'PRESENT');
  const [status, setStatus] = useState<AttendanceStatus>(defaultStatus);
  const [checkInTime, setCheckInTime] = useState<string>(
    target.record?.checkInTime ?? target.suggestedCheckInTime ?? '',
  );
  const [checkOutTime, setCheckOutTime] = useState<string>(
    target.record?.checkOutTime ?? '',
  );
  const [notes, setNotes] = useState<string>(target.record?.notes ?? '');

  const isNonShift = NON_SHIFT.includes(status);
  const previewHours = !isNonShift
    ? computeHoursPreview(checkInTime, checkOutTime)
    : null;

  const saveMut = useAdminMutation(
    () =>
      b2bAdminApi.markAttendance({
        technicianId: target.technicianId,
        date: target.date,
        status,
        checkInTime: isNonShift ? null : checkInTime.trim() || null,
        checkOutTime: isNonShift ? null : checkOutTime.trim() || null,
        notes: notes.trim() || null,
      }),
    {
      onSuccess: () => {
        onSaved();
        onClose();
      },
    },
  );

  const clearMut = useAdminMutation(
    () => b2bAdminApi.clearAttendance(target.technicianId, target.date),
    {
      onSuccess: () => {
        onSaved();
        onClose();
      },
    },
  );

  const busy = saveMut.pending || clearMut.pending;

  return (
    <Modal
      open
      title={`Attendance details · ${target.fullName}`}
      description={formatHumanDateKey(target.date)}
      onClose={() => !busy && onClose()}
      footer={
        <div className="flex items-center justify-between w-full gap-2">
          <div>
            {target.record && (
              <Button
                variant="ghost"
                loading={clearMut.pending}
                disabled={busy}
                icon={<Trash2 className="w-3.5 h-3.5 text-rose-500" />}
                onClick={() => void clearMut.mutate()}
                className="text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10"
              >
                Clear mark
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button disabled={busy} onClick={onClose}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={saveMut.pending}
              disabled={busy}
              onClick={() => void saveMut.mutate()}
            >
              Save attendance
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        <div>
          <span className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
            Status
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {ATTENDANCE_STATUS_ORDER.map((st) => {
              const m = ATTENDANCE_STATUS_META[st];
              const disabledByFuture = target.isFuture && st !== 'ON_LEAVE';
              const active = status === st;
              return (
                <button
                  key={st}
                  type="button"
                  disabled={disabledByFuture}
                  onClick={() => setStatus(st)}
                  className={`flex items-center justify-between px-2.5 py-2 rounded-lg border text-xs font-semibold transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    active ? m.activeBtn : m.inactiveBtn
                  }`}
                >
                  <span>{m.label}</span>
                  <span className="text-[10px] opacity-80 font-mono">{m.short}</span>
                </button>
              );
            })}
          </div>
          {target.isFuture && (
            <p className="text-[11px] text-sky-600 dark:text-sky-400 mt-1.5">
              Future dates can only be pre-scheduled as Leave.
            </p>
          )}
        </div>

        {!isNonShift && (
          <div className="space-y-2.5 p-3 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                <Clock className="w-3.5 h-3.5 text-blue-500" />
                Shift timings (IST)
              </span>
              {previewHours !== null && (
                <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {previewHours} hrs
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <Field label="Check-in">
                <TextInput
                  type="time"
                  value={checkInTime}
                  onChange={(e) => setCheckInTime(e.target.value)}
                />
              </Field>
              <Field label="Check-out">
                <TextInput
                  type="time"
                  value={checkOutTime}
                  onChange={(e) => setCheckOutTime(e.target.value)}
                />
              </Field>
            </div>

            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {target.suggestedCheckInTime && (
                <button
                  type="button"
                  onClick={() => setCheckInTime(target.suggestedCheckInTime ?? '')}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 text-[10.5px] font-semibold hover:bg-emerald-500/20 cursor-pointer"
                >
                  <Sparkles className="w-3 h-3" />
                  Use field start ({target.suggestedCheckInTime})
                </button>
              )}
              {SHIFT_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    setCheckInTime(p.inTime);
                    setCheckOutTime(p.outTime);
                  }}
                  className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 text-[10.5px] font-medium hover:border-blue-400 hover:text-blue-600 cursor-pointer"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <Field
          label="Admin remarks / reason"
          hint="Optional context recorded in the attendance audit trail (max 500 chars)."
        >
          <TextArea
            rows={3}
            maxLength={500}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={
              status === 'ON_LEAVE'
                ? 'e.g. Approved medical leave, informed coordinator'
                : status === 'HALF_DAY'
                  ? 'e.g. Worked morning shift only'
                  : 'e.g. Full day at Sunrise Hostel AC maintenance'
            }
          />
        </Field>

        {target.record && (
          <div className="text-[11px] text-slate-400 dark:text-slate-500 flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
            <span>Marked by {target.record.markedByAdminName}</span>
            {target.record.updatedByAdminName && (
              <span>Last updated by {target.record.updatedByAdminName}</span>
            )}
          </div>
        )}

        <InlineError error={saveMut.error || clearMut.error} />
      </div>
    </Modal>
  );
}
