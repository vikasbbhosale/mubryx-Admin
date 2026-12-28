'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Briefcase,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  MapPin,
  Phone,
  RefreshCw,
  Star,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  b2bAdminApi,
  b2bKeys,
  invalidateAttendance,
  useAdminMutation,
  useAdminQuery,
  type AttendanceStatus,
  type AttendanceTechnicianCalendarDay,
  type AttendanceTechnicianStatsResponse,
} from '@/lib/b2b-admin';
import { Button, InlineError } from '@/components/b2b/ui';
import {
  ATTENDANCE_STATUS_META,
  ATTENDANCE_STATUS_ORDER,
  AttendanceStatusBadge,
  TechnicianAvatar,
  formatHumanDateKey,
  getCurrentIstMonthKey,
  rateToneClass,
  shiftMonthKey,
} from './attendance-utils';

const WEEKDAY_HEADERS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function TechnicianStatsDrawer({
  technicianId,
  initialMonth,
  onClose,
  onMutated,
}: {
  technicianId: string;
  initialMonth?: string;
  onClose: () => void;
  onMutated: () => void;
}) {
  return (
    <TechnicianStatsDrawerInner
      key={`${technicianId}:${initialMonth ?? ''}`}
      technicianId={technicianId}
      initialMonth={initialMonth}
      onClose={onClose}
      onMutated={onMutated}
    />
  );
}

function TechnicianStatsDrawerInner({
  technicianId,
  initialMonth,
  onClose,
  onMutated,
}: {
  technicianId: string;
  initialMonth?: string;
  onClose: () => void;
  onMutated: () => void;
}) {
  const [month, setMonth] = useState(initialMonth || getCurrentIstMonthKey());
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const statsQuery = useAdminQuery<AttendanceTechnicianStatsResponse>(
    b2bKeys.attendanceTechStats(technicianId, month),
    (signal) => b2bAdminApi.attendanceTechnicianStats(technicianId, month, signal),
    { staleTime: 15_000 },
  );

  const data = statsQuery.data;
  const selectedDay = data?.calendar.find((d) => d.date === selectedDate) ?? null;

  const handleSaved = () => {
    invalidateAttendance(technicianId);
    void statsQuery.refetch();
    onMutated();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/55 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Technician attendance stats"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl h-full bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden">
        {/* Top Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50">
          <div className="flex items-center gap-3 min-w-0">
            <TechnicianAvatar
              photo={data?.technician.profilePhoto}
              name={data?.technician.fullName ?? 'T'}
              isOnline={data?.technician.isOnline}
              size="lg"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">
                  {data?.technician.fullName ?? 'Loading technician…'}
                </h2>
                {data && (
                  <span
                    className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${
                      data.technician.workforceMode === 'JOB_BASED'
                        ? 'bg-violet-500/10 text-violet-700 dark:text-violet-300 border-violet-500/25'
                        : 'bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/25'
                    }`}
                  >
                    {data.technician.workforceMode === 'JOB_BASED' ? 'Job-based' : 'Task-based'}
                  </span>
                )}
              </div>
              {data && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {data.technician.phone && (
                    <span className="inline-flex items-center gap-1">
                      <Phone className="w-3 h-3" />
                      {data.technician.phone}
                    </span>
                  )}
                  {(data.technician.currentCity || data.technician.pinCode) && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3 h-3" />
                      {[data.technician.currentCity, data.technician.pinCode]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  )}
                  {data.technician.rating != null && (
                    <span className="inline-flex items-center gap-0.5">
                      <Star className="w-3 h-3 text-amber-500" />
                      {data.technician.rating.toFixed(1)}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              variant="secondary"
              loading={statsQuery.refreshing}
              icon={<RefreshCw className="w-3.5 h-3.5" />}
              onClick={() => void statsQuery.refetch()}
            >
              Refresh
            </Button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close stats drawer"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Month Selector Bar */}
        <div className="flex items-center justify-between gap-2 px-5 py-2.5 border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setSelectedDate(null);
                setMonth((m) => shiftMonthKey(m, -1));
              }}
              aria-label="Previous month"
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="px-3 py-1 text-xs font-bold text-slate-900 dark:text-white min-w-[110px] text-center">
              {data?.monthLabel ?? month}
            </span>
            <button
              type="button"
              onClick={() => {
                setSelectedDate(null);
                setMonth((m) => shiftMonthKey(m, 1));
              }}
              aria-label="Next month"
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            {month !== getCurrentIstMonthKey() && (
              <button
                type="button"
                onClick={() => {
                  setSelectedDate(null);
                  setMonth(getCurrentIstMonthKey());
                }}
                className="ml-1 px-2 py-1 text-[11px] font-semibold rounded-md bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 hover:bg-blue-100 cursor-pointer"
              >
                Current month
              </button>
            )}
          </div>
          {data && (
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              All-time:{' '}
              <strong className={rateToneClass(data.allTimeStats.attendanceRate)}>
                {data.allTimeStats.attendanceRate != null
                  ? `${data.allTimeStats.attendanceRate}%`
                  : '—'}
              </strong>{' '}
              ({data.allTimeStats.effectiveDays}d)
            </div>
          )}
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto custom-scrollbar p-5 space-y-5">
          {statsQuery.loading && !data ? (
            <div className="space-y-4 animate-pulse">
              <div className="grid grid-cols-3 gap-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-20 rounded-xl bg-slate-100 dark:bg-slate-800"
                  />
                ))}
              </div>
              <div className="h-64 rounded-xl bg-slate-100 dark:bg-slate-800" />
            </div>
          ) : statsQuery.error && !data ? (
            <div className="space-y-3">
              <InlineError error={statsQuery.error} />
              <Button onClick={() => void statsQuery.refetch()}>Try again</Button>
            </div>
          ) : data ? (
            <>
              {/* Assigned Businesses */}
              {data.technician.organizations.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400 mr-1">
                    <Briefcase className="w-3.5 h-3.5" />
                    Dedicated to:
                  </span>
                  {data.technician.organizations.map((org) => (
                    <span
                      key={org.id}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                    >
                      {org.displayName}
                      <span className="text-[10px] font-mono text-slate-400">
                        ({org.coveredPinCodes.length} PIN{org.coveredPinCodes.length === 1 ? '' : 's'})
                      </span>
                    </span>
                  ))}
                </div>
              )}

              {/* Missed Day Report Alert */}
              {data.monthStats.missedDayReports > 0 && (
                <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-amber-300 dark:border-amber-500/35 bg-amber-50 dark:bg-amber-500/10 text-xs text-amber-800 dark:text-amber-200">
                  <AlertTriangle className="w-4 h-4 flex-shrink-0 text-amber-600 dark:text-amber-400" />
                  <span>
                    Has <strong>{data.monthStats.missedDayReports}</strong> unfiled overdue B2B day report
                    {data.monthStats.missedDayReports > 1 ? 's' : ''} (job lock active until filed).
                  </span>
                </div>
              )}

              {/* KPI Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40">
                  <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">
                    Attendance Rate
                  </div>
                  <div
                    className={`text-xl font-extrabold tabular-nums mt-0.5 ${rateToneClass(data.monthStats.attendanceRate)}`}
                  >
                    {data.monthStats.attendanceRate != null
                      ? `${data.monthStats.attendanceRate}%`
                      : '—'}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    {data.monthStats.workingDaysMarked} working day
                    {data.monthStats.workingDaysMarked === 1 ? '' : 's'} marked
                  </div>
                </div>

                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40">
                  <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">
                    Effective Paid Days
                  </div>
                  <div className="text-xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
                    {data.monthStats.effectiveDays}
                    <span className="text-xs font-semibold text-slate-400 ml-1">days</span>
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    P: {data.monthStats.presentDays + data.monthStats.lateDays} · HD: {data.monthStats.halfDays}
                  </div>
                </div>

                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40">
                  <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <Flame className="w-3 h-3 text-orange-500" />
                    Present Streak
                  </div>
                  <div className="text-xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
                    {data.allTimeStats.currentStreak}
                    <span className="text-xs font-semibold text-slate-400 ml-1">days</span>
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5 flex items-center gap-1">
                    <Award className="w-3 h-3 text-amber-500" />
                    Best: {data.allTimeStats.bestStreak}d
                  </div>
                </div>

                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40">
                  <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">
                    Absent &amp; Leave
                  </div>
                  <div className="text-xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
                    {data.monthStats.absentDays + data.monthStats.onLeaveDays}
                    <span className="text-xs font-semibold text-slate-400 ml-1">days</span>
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    Absent: {data.monthStats.absentDays} · Leave: {data.monthStats.onLeaveDays}
                  </div>
                </div>

                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40">
                  <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <Clock className="w-3 h-3 text-blue-500" />
                    Avg Shift Hours
                  </div>
                  <div className="text-xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
                    {data.monthStats.avgWorkHours != null
                      ? `${data.monthStats.avgWorkHours}h`
                      : '—'}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    Across timed shifts
                  </div>
                </div>

                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40">
                  <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <Wrench className="w-3 h-3 text-violet-500" />
                    B2B Field Output
                  </div>
                  <div className="text-xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
                    {data.monthStats.b2bJobsCompleted}
                    <span className="text-xs font-semibold text-slate-400 ml-1">jobs</span>
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    {data.monthStats.dayReportsSubmitted} day report
                    {data.monthStats.dayReportsSubmitted === 1 ? '' : 's'} filed
                  </div>
                </div>
              </div>

              {/* Interactive Monthly Calendar Grid */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-blue-600" />
                      Interactive Attendance Calendar · {data.monthLabel}
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Click any date to mark, edit shift hours, or add a note. Green dot = B2B job activity.
                    </p>
                  </div>
                </div>

                {/* Legend */}
                <div className="flex flex-wrap gap-2 text-[10px] text-slate-500 dark:text-slate-400">
                  {ATTENDANCE_STATUS_ORDER.map((st) => {
                    const m = ATTENDANCE_STATUS_META[st];
                    return (
                      <span key={st} className="inline-flex items-center gap-1">
                        <span className={`w-2 h-2 rounded-full ${m.dotCls}`} />
                        {m.short} = {m.label}
                      </span>
                    );
                  })}
                </div>

                {/* Calendar grid */}
                <div className="grid grid-cols-7 gap-1.5">
                  {WEEKDAY_HEADERS.map((w) => (
                    <div
                      key={w}
                      className="text-center text-[10px] font-bold uppercase tracking-wider text-slate-400 py-1"
                    >
                      {w}
                    </div>
                  ))}
                  {Array.from({ length: data.firstWeekdayIndex }).map((_, i) => (
                    <div key={`pad-${i}`} />
                  ))}
                  {data.calendar.map((day) => {
                    const st = day.record?.status ?? null;
                    const meta = st ? ATTENDANCE_STATUS_META[st] : null;
                    const isSelected = selectedDate === day.date;
                    const hasField =
                      day.fieldActivity.jobsStarted > 0 ||
                      day.fieldActivity.jobsCompleted > 0 ||
                      day.fieldActivity.dayReports > 0;
                    return (
                      <button
                        key={day.date}
                        type="button"
                        onClick={() =>
                          setSelectedDate((cur) => (cur === day.date ? null : day.date))
                        }
                        title={`${day.date}${meta ? ` · ${meta.label}` : ' · Unmarked'}${day.record?.notes ? ` — ${day.record.notes}` : ''}`}
                        className={`relative flex flex-col items-center justify-center p-1.5 min-h-[52px] rounded-lg border text-center transition-all cursor-pointer ${
                          meta
                            ? meta.calendarCls
                            : day.isFuture
                              ? 'bg-slate-50/50 dark:bg-slate-950/30 border-slate-100 dark:border-slate-800/70 text-slate-400'
                              : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-blue-400'
                        } ${day.isToday ? 'ring-2 ring-blue-500/60' : ''} ${
                          isSelected ? 'ring-2 ring-slate-900 dark:ring-white scale-[1.03] z-10' : ''
                        }`}
                      >
                        <span className="text-[11px] font-bold leading-none tabular-nums">
                          {day.dayOfMonth}
                        </span>
                        <span className="text-[9.5px] font-extrabold mt-1 leading-none font-mono">
                          {meta ? meta.short : '·'}
                        </span>
                        {hasField && (
                          <span
                            className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-emerald-500"
                            title="B2B field activity logged"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Inline Quick Editor for Selected Calendar Day */}
                {selectedDay && (
                  <CalendarDayQuickEditor
                    key={`${selectedDay.date}:${selectedDay.record?.updatedAt ?? 'empty'}`}
                    technicianId={technicianId}
                    day={selectedDay}
                    onSaved={handleSaved}
                    onClose={() => setSelectedDate(null)}
                  />
                )}
              </div>

              {/* 6-Month Attendance Trend */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                    6-Month Reliability Trend
                  </h3>
                  <span className="text-[10.5px] text-slate-400">
                    Click a month to inspect
                  </span>
                </div>
                <div className="grid grid-cols-6 gap-2 items-end h-28 pt-3">
                  {data.monthlyHistory.map((m) => {
                    const pct = m.attendanceRate ?? 0;
                    const isCurrent = m.month === month;
                    return (
                      <button
                        key={m.month}
                        type="button"
                        onClick={() => {
                          setSelectedDate(null);
                          setMonth(m.month);
                        }}
                        className="group flex flex-col items-center gap-1 h-full justify-end cursor-pointer"
                      >
                        <span className="text-[10px] font-bold tabular-nums text-slate-600 dark:text-slate-300">
                          {m.attendanceRate != null ? `${Math.round(m.attendanceRate)}%` : '—'}
                        </span>
                        <div className="w-full max-w-[36px] h-16 rounded-t-md bg-slate-100 dark:bg-slate-800 flex items-end overflow-hidden border border-slate-200/70 dark:border-slate-700">
                          <div
                            style={{ height: `${Math.max(pct > 0 ? 8 : 0, Math.min(100, pct))}%` }}
                            className={`w-full rounded-t-sm transition-all ${
                              isCurrent
                                ? 'bg-blue-600'
                                : pct >= 85
                                  ? 'bg-emerald-500/80 group-hover:bg-emerald-500'
                                  : pct >= 65
                                    ? 'bg-amber-500/80 group-hover:bg-amber-500'
                                    : 'bg-rose-500/80 group-hover:bg-rose-500'
                            }`}
                          />
                        </div>
                        <span
                          className={`text-[10px] font-semibold ${
                            isCurrent
                              ? 'text-blue-600 dark:text-blue-400'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {m.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Recent Logs */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                <div className="px-4 py-2.5 bg-slate-50/70 dark:bg-slate-950/40 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                    Recent Attendance Log
                  </h3>
                  <span className="text-[11px] text-slate-400">
                    Last {data.recentLogs.length} entries
                  </span>
                </div>
                {data.recentLogs.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-400">
                    No attendance marked for this technician yet.
                  </div>
                ) : (
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                    {data.recentLogs.map((log) => (
                      <li
                        key={log.id}
                        className="px-4 py-2.5 flex items-start justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
                              {formatHumanDateKey(log.date)}
                            </span>
                            <AttendanceStatusBadge status={log.status} />
                            {(log.checkInTime || log.checkOutTime) && (
                              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                                {log.checkInTime ?? '--:--'} – {log.checkOutTime ?? '--:--'}
                                {log.workHours != null ? ` (${log.workHours}h)` : ''}
                              </span>
                            )}
                          </div>
                          {log.notes && (
                            <p className="text-[11px] text-slate-600 dark:text-slate-300">
                              {log.notes}
                            </p>
                          )}
                          <p className="text-[10px] text-slate-400">
                            Marked by {log.markedByAdminName}
                            {log.updatedByAdminName
                              ? ` · Updated by ${log.updatedByAdminName}`
                              : ''}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function CalendarDayQuickEditor({
  technicianId,
  day,
  onSaved,
  onClose,
}: {
  technicianId: string;
  day: AttendanceTechnicianCalendarDay;
  onSaved: () => void;
  onClose: () => void;
}) {
  const [status, setStatus] = useState<AttendanceStatus>(
    day.record?.status ?? (day.isFuture ? 'ON_LEAVE' : 'PRESENT'),
  );

  const saveMut = useAdminMutation(
    () =>
      b2bAdminApi.markAttendance({
        technicianId,
        date: day.date,
        status,
      }),
    { onSuccess: () => onSaved() },
  );

  const clearMut = useAdminMutation(
    () => b2bAdminApi.clearAttendance(technicianId, day.date),
    { onSuccess: () => onSaved() },
  );

  const busy = saveMut.pending || clearMut.pending;

  return (
    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-blue-200 dark:border-blue-500/30 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="text-xs font-bold text-slate-900 dark:text-white">
            Edit {formatHumanDateKey(day.date)}
          </div>
          {(day.fieldActivity.jobsStarted > 0 ||
            day.fieldActivity.jobsCompleted > 0 ||
            day.fieldActivity.dayReports > 0) && (
            <div className="text-[10.5px] text-emerald-700 dark:text-emerald-300 mt-0.5">
              Field activity: {day.fieldActivity.jobsStarted} started ·{' '}
              {day.fieldActivity.jobsCompleted} completed ·{' '}
              {day.fieldActivity.dayReports} day report(s)
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {day.record?.checkInPhotoUrl ? (
        <a
          href={day.record.checkInPhotoUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-3 p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-blue-400 transition-colors"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={day.record.checkInPhotoUrl}
            alt="Check-in selfie"
            className="w-14 h-14 rounded-lg object-cover border border-slate-200 dark:border-slate-700 flex-shrink-0"
          />
          <div className="text-[11px] space-y-0.5">
            <div className="font-bold text-slate-900 dark:text-white">
              Check-In Selfie (Click to enlarge)
            </div>
            {day.record.checkInAt && (
              <div className="text-slate-500 dark:text-slate-400">
                {new Date(day.record.checkInAt).toLocaleTimeString('en-IN', {
                  hour: '2-digit',
                  minute: '2-digit',
                  timeZone: 'Asia/Kolkata',
                })}{' '}
                IST
                {day.record.lateMinutes && day.record.lateMinutes > 0
                  ? ` (+${day.record.lateMinutes}m late)`
                  : ' (On time)'}
              </div>
            )}
          </div>
        </a>
      ) : day.record?.checkInAt ? (
        <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] text-slate-500 dark:text-slate-400">
          <Clock className="w-3.5 h-3.5 flex-shrink-0 text-slate-400" />
          <span>
            Checked in at{' '}
            <strong className="text-slate-700 dark:text-slate-200">
              {new Date(day.record.checkInAt).toLocaleTimeString('en-IN', {
                hour: '2-digit',
                minute: '2-digit',
                timeZone: 'Asia/Kolkata',
              })}{' '}
              IST
            </strong>
            {day.record.lateMinutes && day.record.lateMinutes > 0
              ? ` (+${day.record.lateMinutes}m late)`
              : ' (On time)'}{' '}
            · Selfie auto-deleted at 8:00 PM IST
          </span>
        </div>
      ) : null}

      <div className="flex flex-wrap gap-1.5">
        {ATTENDANCE_STATUS_ORDER.map((st) => {
          const m = ATTENDANCE_STATUS_META[st];
          const disabled = day.isFuture && st !== 'ON_LEAVE';
          return (
            <button
              key={st}
              type="button"
              disabled={disabled}
              onClick={() => setStatus(st)}
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                status === st ? m.activeBtn : m.inactiveBtn
              }`}
            >
              {m.label}
            </button>
          );
        })}
      </div>

      <InlineError error={saveMut.error || clearMut.error} />

      <div className="flex items-center justify-between gap-2">
        {day.record ? (
          <Button
            variant="ghost"
            loading={clearMut.pending}
            disabled={busy}
            icon={<Trash2 className="w-3.5 h-3.5 text-rose-500" />}
            onClick={() => void clearMut.mutate()}
            className="text-rose-600 dark:text-rose-400"
          >
            Clear
          </Button>
        ) : (
          <span />
        )}
        <Button
          variant="primary"
          loading={saveMut.pending}
          disabled={busy}
          onClick={() => void saveMut.mutate()}
        >
          Save day
        </Button>
      </div>
    </div>
  );
}
