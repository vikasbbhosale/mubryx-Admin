'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  Award,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Download,
  Flame,
  RefreshCw,
  Search,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import {
  b2bAdminApi,
  b2bKeys,
  useAdminQuery,
  type AttendanceLeaderboardRow,
  type AttendanceOverviewResponse,
} from '@/lib/b2b-admin';
import { Button, InlineError, Panel, TextInput } from '@/components/b2b/ui';
import {
  TechnicianAvatar,
  downloadMonthlyAttendanceCsv,
  getCurrentIstMonthKey,
  rateToneClass,
  shiftMonthKey,
} from './attendance-utils';

type SortKey =
  | 'attendanceRate'
  | 'effectiveDays'
  | 'presentDays'
  | 'halfDays'
  | 'absentDays'
  | 'onLeaveDays'
  | 'currentStreak'
  | 'b2bJobsCompletedInMonth'
  | 'fullName';

export function AttendanceAnalyticsTab({
  month,
  onChangeMonth,
  onSelectDateInRegister,
  onInspectTechnician,
}: {
  month: string;
  onChangeMonth: (next: string) => void;
  onSelectDateInRegister: (dateKey: string) => void;
  onInspectTechnician: (technicianId: string, monthKey: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('attendanceRate');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const overviewQuery = useAdminQuery<AttendanceOverviewResponse>(
    b2bKeys.attendanceOverview(month, '', ''),
    (signal) => b2bAdminApi.attendanceOverview({ month }, signal),
    { staleTime: 20_000 },
  );

  const data = overviewQuery.data;

  const toggleSort = (key: SortKey) => {
    if (sortBy === key) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortBy(key);
      setSortDir(key === 'fullName' ? 'asc' : 'desc');
    }
  };

  const rows = useMemo(() => {
    const list = data?.leaderboard ?? [];
    const q = search.trim().toLowerCase();
    const filtered = q
      ? list.filter((r) => {
          const hay = [
            r.fullName,
            r.phone ?? '',
            r.currentCity ?? '',
            ...r.organizations.map((o) => `${o.displayName} ${o.internalCode}`),
          ]
            .join(' ')
            .toLowerCase();
          return hay.includes(q);
        })
      : list;

    return [...filtered].sort((a, b) => {
      const mul = sortDir === 'desc' ? -1 : 1;
      if (sortBy === 'fullName') {
        return a.fullName.localeCompare(b.fullName) * mul;
      }
      const va =
        sortBy === 'presentDays'
          ? a.presentDays + a.lateDays
          : ((a[sortBy] as number | null) ?? -1);
      const vb =
        sortBy === 'presentDays'
          ? b.presentDays + b.lateDays
          : ((b[sortBy] as number | null) ?? -1);
      if (va !== vb) return (va - vb) * mul;
      return a.fullName.localeCompare(b.fullName);
    });
  }, [data, search, sortBy, sortDir]);

  const maxDailyTotal = useMemo(() => {
    if (!data) return 1;
    return Math.max(
      1,
      data.totals.totalTechnicians,
      ...data.dailyTrend.map(
        (d) => d.present + d.late + d.halfDay + d.absent + d.onLeave,
      ),
    );
  }, [data]);

  return (
    <div className="space-y-4">
      {/* Month & Export Toolbar */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onChangeMonth(shiftMonthKey(month, -1))}
            aria-label="Previous month"
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <input
            type="month"
            aria-label="Select month"
            value={month}
            onChange={(e) => e.target.value && onChangeMonth(e.target.value)}
            className="px-2.5 py-1 text-xs font-bold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
          />
          <button
            type="button"
            onClick={() => onChangeMonth(shiftMonthKey(month, 1))}
            aria-label="Next month"
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          {month !== getCurrentIstMonthKey() && (
            <button
              type="button"
              onClick={() => onChangeMonth(getCurrentIstMonthKey())}
              className="ml-1 px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 text-xs font-semibold hover:bg-blue-100 cursor-pointer"
            >
              This month
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            loading={overviewQuery.refreshing}
            icon={<RefreshCw className="w-3.5 h-3.5" />}
            onClick={() => void overviewQuery.refetch()}
          >
            Refresh
          </Button>
          <Button
            variant="primary"
            disabled={!data || data.leaderboard.length === 0}
            icon={<Download className="w-3.5 h-3.5" />}
            onClick={() => data && downloadMonthlyAttendanceCsv(data)}
          >
            Export Payroll CSV
          </Button>
        </div>
      </div>

      {overviewQuery.error && !data && (
        <div className="space-y-2">
          <InlineError error={overviewQuery.error} />
          <Button onClick={() => void overviewQuery.refetch()}>Retry</Button>
        </div>
      )}

      {/* Monthly Team KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Team Attendance Rate</span>
            <TrendingUp className="w-4 h-4 text-emerald-500" />
          </div>
          <div
            className={`text-2xl font-extrabold tabular-nums mt-1 ${rateToneClass(data?.totals.avgAttendanceRate)}`}
          >
            {data?.totals.avgAttendanceRate != null
              ? `${data.totals.avgAttendanceRate}%`
              : '—'}
          </div>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Across {data?.totals.totalMarkedEntries ?? 0} marked entries in {data?.monthLabel ?? month}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Effective Paid Man-Days</span>
            <Users className="w-4 h-4 text-blue-500" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-1">
            {data?.totals.totalEffectiveDays ?? 0}
            <span className="text-xs font-semibold text-slate-400 ml-1">days</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Present: {(data?.totals.totalPresentDays ?? 0) + (data?.totals.totalLateDays ?? 0)} · Half-Day: {data?.totals.totalHalfDays ?? 0}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Perfect Attendance</span>
            <Award className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-1">
            {data?.totals.perfectAttendanceCount ?? 0}
            <span className="text-xs font-semibold text-slate-400 ml-1">
              / {data?.totals.totalTechnicians ?? 0}
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Zero absences, leaves or half-days
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Absences &amp; Leaves</span>
            <BarChart3 className="w-4 h-4 text-rose-500" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-1">
            {(data?.totals.totalAbsentDays ?? 0) + (data?.totals.totalLeaveDays ?? 0)}
            <span className="text-xs font-semibold text-slate-400 ml-1">days</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Absent: {data?.totals.totalAbsentDays ?? 0} · Leave: {data?.totals.totalLeaveDays ?? 0}
          </p>
        </div>
      </div>

      {/* Daily Team Attendance Stacked Bar Chart */}
      <Panel
        title={`Daily Attendance Trend · ${data?.monthLabel ?? month}`}
        description="Click any day bar to open that exact date in the Daily Register."
        actions={
          <div className="flex flex-wrap items-center gap-3 text-[10.5px] text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-xs bg-emerald-500" /> Present
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-xs bg-amber-400" /> Half-Day
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-xs bg-sky-400" /> Leave
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-xs bg-rose-500" /> Absent
            </span>
          </div>
        }
      >
        {overviewQuery.loading && !data ? (
          <div className="h-44 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse" />
        ) : data && data.dailyTrend.length > 0 ? (
          <div className="overflow-x-auto pb-1">
            <div className="min-w-[680px] flex items-end gap-1.5 h-44 pt-4">
              {data.dailyTrend.map((day) => {
                const presentCount = day.present + day.late;
                const presentPct = (presentCount / maxDailyTotal) * 100;
                const halfPct = (day.halfDay / maxDailyTotal) * 100;
                const leavePct = (day.onLeave / maxDailyTotal) * 100;
                const absentPct = (day.absent / maxDailyTotal) * 100;
                const markedTotal = presentCount + day.halfDay + day.absent + day.onLeave;

                return (
                  <button
                    key={day.date}
                    type="button"
                    onClick={() => onSelectDateInRegister(day.date)}
                    title={`${day.date} (${day.weekday}) — Present: ${presentCount}, Half-Day: ${day.halfDay}, Absent: ${day.absent}, Leave: ${day.onLeave}, Unmarked: ${day.unmarked}`}
                    className="group flex-1 flex flex-col items-center gap-1.5 h-full justify-end cursor-pointer"
                  >
                    <div
                      className={`w-full h-32 rounded-t-md bg-slate-100/90 dark:bg-slate-800/80 flex flex-col-reverse overflow-hidden border transition-all ${
                        day.isToday
                          ? 'border-blue-500 ring-1 ring-blue-500/40'
                          : 'border-slate-200/70 dark:border-slate-700/70 group-hover:border-blue-400'
                      } ${day.isFuture ? 'opacity-40' : ''}`}
                    >
                      {presentPct > 0 && (
                        <div style={{ height: `${presentPct}%` }} className="w-full bg-emerald-500" />
                      )}
                      {halfPct > 0 && (
                        <div style={{ height: `${halfPct}%` }} className="w-full bg-amber-400" />
                      )}
                      {leavePct > 0 && (
                        <div style={{ height: `${leavePct}%` }} className="w-full bg-sky-400" />
                      )}
                      {absentPct > 0 && (
                        <div style={{ height: `${absentPct}%` }} className="w-full bg-rose-500" />
                      )}
                      {markedTotal === 0 && !day.isFuture && (
                        <div className="w-full h-1 bg-slate-300/60 dark:bg-slate-700" />
                      )}
                    </div>
                    <span
                      className={`text-[10px] font-semibold tabular-nums leading-none ${
                        day.isToday
                          ? 'text-blue-600 dark:text-blue-400 font-bold'
                          : 'text-slate-500 dark:text-slate-400 group-hover:text-slate-900 dark:group-hover:text-white'
                      }`}
                    >
                      {day.dayOfMonth}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="py-10 text-center text-xs text-slate-400">
            No attendance trend data for this month yet.
          </div>
        )}
      </Panel>

      {/* Technician Payroll & Reliability Leaderboard */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Technician Monthly Stats &amp; Payroll Summary
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Click any technician to open their full interactive calendar and 6-month trend.
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <TextInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search technician, phone…"
              className="pl-8 pr-7"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <th className="px-4 py-2.5">
                  <SortButton label="Technician" active={sortBy === 'fullName'} onClick={() => toggleSort('fullName')} />
                </th>
                <th className="px-3 py-2.5 text-center">
                  <SortButton label="Present" active={sortBy === 'presentDays'} onClick={() => toggleSort('presentDays')} />
                </th>
                <th className="px-3 py-2.5 text-center">
                  <SortButton label="Half-Day" active={sortBy === 'halfDays'} onClick={() => toggleSort('halfDays')} />
                </th>
                <th className="px-3 py-2.5 text-center">
                  <SortButton label="Absent" active={sortBy === 'absentDays'} onClick={() => toggleSort('absentDays')} />
                </th>
                <th className="px-3 py-2.5 text-center">
                  <SortButton label="Leave" active={sortBy === 'onLeaveDays'} onClick={() => toggleSort('onLeaveDays')} />
                </th>
                <th className="px-3 py-2.5 text-center">
                  <SortButton label="Paid Days" active={sortBy === 'effectiveDays'} onClick={() => toggleSort('effectiveDays')} />
                </th>
                <th className="px-3 py-2.5 text-center">
                  <SortButton label="Rate %" active={sortBy === 'attendanceRate'} onClick={() => toggleSort('attendanceRate')} />
                </th>
                <th className="px-3 py-2.5 text-center">
                  <SortButton label="Streak" active={sortBy === 'currentStreak'} onClick={() => toggleSort('currentStreak')} />
                </th>
                <th className="px-3 py-2.5 text-center">
                  <SortButton label="B2B Jobs" active={sortBy === 'b2bJobsCompletedInMonth'} onClick={() => toggleSort('b2bJobsCompletedInMonth')} />
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {overviewQuery.loading && !data ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td colSpan={9} className="px-4 py-3">
                      <div className="h-5 bg-slate-100 dark:bg-slate-800 rounded" />
                    </td>
                  </tr>
                ))
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center text-slate-400">
                    No job-based technicians match your search.
                  </td>
                </tr>
              ) : (
                rows.map((r: AttendanceLeaderboardRow) => (
                  <tr
                    key={r.technicianId}
                    onClick={() => onInspectTechnician(r.technicianId, month)}
                    className="hover:bg-blue-50/40 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <TechnicianAvatar
                          photo={r.profilePhoto}
                          name={r.fullName}
                          isOnline={r.isOnline}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-slate-900 dark:text-white truncate">
                              {r.fullName}
                            </span>
                            {r.missedDayReports > 0 && (
                              <span
                                title={`${r.missedDayReports} overdue day report(s)`}
                                className="inline-flex items-center text-amber-600 dark:text-amber-400"
                              >
                                <AlertTriangle className="w-3 h-3" />
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate max-w-[260px]">
                            {[
                              r.currentCity,
                              r.organizations.map((o) => o.displayName).join(', ') || 'Unassigned',
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-center font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {r.presentDays + r.lateDays}
                    </td>
                    <td className="px-3 py-3 text-center font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                      {r.halfDays}
                    </td>
                    <td className="px-3 py-3 text-center font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                      {r.absentDays}
                    </td>
                    <td className="px-3 py-3 text-center font-bold text-sky-600 dark:text-sky-400 tabular-nums">
                      {r.onLeaveDays}
                    </td>
                    <td className="px-3 py-3 text-center font-extrabold text-slate-900 dark:text-white tabular-nums">
                      {r.effectiveDays}
                    </td>
                    <td className="px-3 py-3 text-center">
                      <div className="inline-flex flex-col items-center gap-0.5 min-w-[54px]">
                        <span className={`font-extrabold tabular-nums ${rateToneClass(r.attendanceRate)}`}>
                          {r.attendanceRate != null ? `${r.attendanceRate}%` : '—'}
                        </span>
                        <div className="w-12 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            style={{ width: `${Math.min(100, r.attendanceRate ?? 0)}%` }}
                            className={`h-full rounded-full ${
                              (r.attendanceRate ?? 0) >= 85
                                ? 'bg-emerald-500'
                                : (r.attendanceRate ?? 0) >= 65
                                  ? 'bg-amber-500'
                                  : 'bg-rose-500'
                            }`}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-center">
                      {r.currentStreak > 0 ? (
                        <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-orange-500/10 text-orange-700 dark:text-orange-300 text-[11px] font-bold tabular-nums">
                          <Flame className="w-3 h-3" />
                          {r.currentStreak}d
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-center font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                      {r.b2bJobsCompletedInMonth}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function SortButton({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1 cursor-pointer hover:text-slate-900 dark:hover:text-white ${
        active ? 'text-blue-600 dark:text-blue-400' : ''
      }`}
    >
      {label}
      <ArrowUpDown className="w-3 h-3 opacity-70" />
    </button>
  );
}
