'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Briefcase,
  CalendarCheck2,
  CalendarDays,
  Camera,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  HardHat,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import {
  b2bAdminApi,
  b2bKeys,
  invalidateAttendance,
  useAdminMutation,
  useAdminQuery,
  type AttendanceDailyResponse,
  type AttendanceDailyTechnician,
  type AttendanceStatus,
} from '@/lib/b2b-admin';
import { Button, InlineError, Notice, TextInput } from '@/components/b2b/ui';
import {
  ATTENDANCE_STATUS_META,
  ATTENDANCE_STATUS_ORDER,
  TechnicianAvatar,
  formatHumanDateKey,
  getCurrentIstMonthKey,
  getTodayIstKey,
  rateToneClass,
  shiftDateKey,
  type ActiveAttendanceStatus,
} from './attendance-utils';
import {
  AttendancePhotoModal,
  formatIstTimestamp,
  type AttendancePhotoTarget,
} from './AttendancePhotoModal';
import { AttendanceLeavesTab } from './AttendanceLeavesTab';
import { TechnicianStatsDrawer } from './TechnicianStatsDrawer';
import { AttendanceAnalyticsTab } from './AttendanceAnalyticsTab';

type ActiveTab = 'register' | 'leaves' | 'analytics';
type StatusFilter = 'ALL' | 'UNMARKED' | ActiveAttendanceStatus;

export function AttendanceConsole() {
  const searchParams = useSearchParams();
  const tabParam = searchParams.get('tab');
  const initialTab: ActiveTab =
    tabParam === 'analytics' ? 'analytics' : tabParam === 'leaves' ? 'leaves' : 'register';
  const initialDate = searchParams.get('date') || getTodayIstKey();

  const [activeTab, setActiveTab] = useState<ActiveTab>(initialTab);
  const [date, setDate] = useState<string>(initialDate);
  const [month, setMonth] = useState<string>(
    initialDate.slice(0, 7) || getCurrentIstMonthKey(),
  );
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [searchInput, setSearchInput] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [savingTechIds, setSavingTechIds] = useState<Set<string>>(() => new Set());
  const [actionBanner, setActionBanner] = useState<{
    tone: 'success' | 'info' | 'warning';
    text: string;
  } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [photoTarget, setPhotoTarget] = useState<AttendancePhotoTarget | null>(null);
  const [pendingLeaveOverride, setPendingLeaveOverride] = useState<number | null>(null);
  const [statsTarget, setStatsTarget] = useState<{
    technicianId: string;
    month: string;
  } | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchInput.trim()), 250);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    if (!actionBanner) return;
    const t = setTimeout(() => setActionBanner(null), 4000);
    return () => clearTimeout(t);
  }, [actionBanner]);

  const dailyQuery = useAdminQuery<AttendanceDailyResponse>(
    activeTab === 'register'
      ? b2bKeys.attendanceDaily(date, '', '', statusFilter, debouncedSearch)
      : null,
    (signal) =>
      b2bAdminApi.attendanceDaily(
        {
          date,
          status: statusFilter,
          search: debouncedSearch || undefined,
        },
        signal,
      ),
    { staleTime: 10_000 },
  );

  const daily = dailyQuery.data;
  const rows = useMemo(() => daily?.technicians ?? [], [daily]);
  const summary = daily?.summary;

  const visibleSelectedIds = useMemo(() => {
    const rowIdSet = new Set(rows.map((r) => r.technicianId));
    return Array.from(selectedIds).filter((id) => rowIdSet.has(id));
  }, [rows, selectedIds]);

  const allVisibleSelected =
    rows.length > 0 && visibleSelectedIds.length === rows.length;

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(rows.map((r) => r.technicianId)));
    }
  };

  const toggleSelectOne = (techId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(techId)) next.delete(techId);
      else next.add(techId);
      return next;
    });
  };

  const refreshAll = () => {
    invalidateAttendance();
    void dailyQuery.refetch();
  };

  const handleQuickMark = async (
    tech: AttendanceDailyTechnician,
    nextStatus: AttendanceStatus,
    useSuggestedTime = false,
  ) => {
    if (savingTechIds.has(tech.technicianId)) return;
    setActionError(null);
    setSavingTechIds((prev) => {
      const next = new Set(prev);
      next.add(tech.technicianId);
      return next;
    });
    try {
      await b2bAdminApi.markAttendance({
        technicianId: tech.technicianId,
        date,
        status: nextStatus,
      });
      invalidateAttendance(tech.technicianId);
      await dailyQuery.refetch();
      if (photoTarget && photoTarget.technicianId === tech.technicianId) {
        setPhotoTarget((prev) =>
          prev
            ? {
                ...prev,
                record: { ...prev.record, status: nextStatus, isManualOverride: true },
              }
            : null,
        );
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to save attendance.');
    } finally {
      setSavingTechIds((prev) => {
        const next = new Set(prev);
        next.delete(tech.technicianId);
        return next;
      });
    }
  };

  const bulkMut = useAdminMutation(
    (input: {
      status: AttendanceStatus;
      technicianIds?: string[];
      onlyUnmarked?: boolean;
      label: string;
    }) =>
      b2bAdminApi
        .bulkMarkAttendance({
          date,
          status: input.status,
          technicianIds: input.technicianIds,
          onlyUnmarked: input.onlyUnmarked,
        })
        .then((res) => ({ ...res, label: input.label })),
    {
      onSuccess: (res) => {
        setSelectedIds(new Set());
        invalidateAttendance();
        void dailyQuery.refetch();
        setActionBanner({
          tone: 'success',
          text: `${res.label}: marked ${res.markedCount} technician${res.markedCount === 1 ? '' : 's'} as ${ATTENDANCE_STATUS_META[res.status].label}${res.skippedCount > 0 ? ` (${res.skippedCount} already marked)` : ''}.`,
        });
      },
    },
  );

  const handleMarkAllUnmarkedPresent = () => {
    const scopedUnmarkedIds = rows
      .filter((r) => r.attendance === null && r.workforceMode === 'JOB_BASED')
      .map((r) => r.technicianId);
    if (scopedUnmarkedIds.length === 0) return;
    void bulkMut.mutate({
      status: 'PRESENT',
      technicianIds: scopedUnmarkedIds,
      onlyUnmarked: true,
      label: 'Quick roll-call',
    });
  };

  const handleAutoMarkFieldActive = () => {
    const activeUnmarkedIds = rows
      .filter((r) => r.suggestion?.status === 'PRESENT')
      .map((r) => r.technicianId);
    if (activeUnmarkedIds.length === 0) return;
    void bulkMut.mutate({
      status: 'PRESENT',
      technicianIds: activeUnmarkedIds,
      onlyUnmarked: true,
      label: 'Smart field auto-mark',
    });
  };

  const handleBulkSelected = (status: AttendanceStatus) => {
    if (visibleSelectedIds.length === 0) return;
    void bulkMut.mutate({
      status,
      technicianIds: visibleSelectedIds,
      onlyUnmarked: false,
      label: 'Bulk update',
    });
  };

  const changeDate = (nextDate: string) => {
    setDate(nextDate);
    setMonth(nextDate.slice(0, 7));
    setSelectedIds(new Set());
    setActionError(null);
  };

  const unmarkedEligibleInView = useMemo(
    () => rows.filter((r) => r.attendance === null && r.workforceMode === 'JOB_BASED').length,
    [rows],
  );
  const suggestedFieldInView = useMemo(
    () => rows.filter((r) => r.suggestion?.status === 'PRESENT').length,
    [rows],
  );

  const pendingLeaveCount =
    pendingLeaveOverride ?? summary?.pendingLeaveCount ?? 0;

  const statusFilterPills: Array<{ value: StatusFilter; label: string; count?: number }> = [
    { value: 'ALL', label: 'All', count: summary?.totalTechnicians },
    { value: 'UNMARKED', label: 'Unmarked', count: summary?.unmarkedCount },
    { value: 'PRESENT', label: 'Present', count: summary?.presentCount },
    { value: 'LATE', label: 'Late', count: summary?.lateCount },
    { value: 'HALF_DAY', label: 'Half-Day', count: summary?.halfDayCount },
    { value: 'ABSENT', label: 'Absent', count: summary?.absentCount },
    { value: 'ON_LEAVE', label: 'Leave', count: summary?.onLeaveCount },
  ];

  return (
    <div className="space-y-4 pb-12">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
              <CalendarCheck2 className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              Technician Attendance
            </h1>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-violet-500/10 text-violet-700 dark:text-violet-300 border border-violet-500/25">
              Job-Based Workforce
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Mark daily attendance for dedicated job-based B2B technicians in one click, spot live field activity, and inspect monthly stats &amp; payroll readiness.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex p-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
            role="tablist"
            aria-label="Attendance views"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'register'}
              onClick={() => setActiveTab('register')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                activeTab === 'register'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <CalendarCheck2 className="w-3.5 h-3.5" />
              Daily Register
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'leaves'}
              onClick={() => setActiveTab('leaves')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                activeTab === 'leaves'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" />
              Leave Requests
              {pendingLeaveCount > 0 && (
                <span className="px-1.5 py-0 rounded-full bg-amber-500 text-white text-[10px] font-bold tabular-nums">
                  {pendingLeaveCount}
                </span>
              )}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'analytics'}
              onClick={() => setActiveTab('analytics')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                activeTab === 'analytics'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              Monthly Analytics
            </button>
          </div>

          <Link
            href="/b2b-technicians"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            <HardHat className="w-3.5 h-3.5 text-violet-500" />
            Manage Job-Based
          </Link>

          {activeTab === 'register' && (
            <Button
              icon={
                <RefreshCw
                  className={`w-3.5 h-3.5 ${dailyQuery.refreshing ? 'animate-spin' : ''}`}
                />
              }
              onClick={refreshAll}
            >
              Refresh
            </Button>
          )}
        </div>
      </div>

      {activeTab === 'leaves' ? (
        <AttendanceLeavesTab
          onReviewed={(nextPending) => {
            setPendingLeaveOverride(nextPending);
            void dailyQuery.refetch();
          }}
        />
      ) : activeTab === 'analytics' ? (
        <AttendanceAnalyticsTab
          month={month}
          onChangeMonth={setMonth}
          onSelectDateInRegister={(dateKey) => {
            changeDate(dateKey);
            setActiveTab('register');
          }}
          onInspectTechnician={(technicianId, monthKey) =>
            setStatsTarget({ technicianId, month: monthKey })
          }
        />
      ) : (
        <>
          {/* Date Navigator + 7-Day Interactive Strip */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => changeDate(shiftDateKey(date, -1))}
                  aria-label="Previous day"
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <input
                  type="date"
                  aria-label="Select attendance date"
                  value={date}
                  onChange={(e) => e.target.value && changeDate(e.target.value)}
                  className="px-2.5 py-1.5 text-xs font-bold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => changeDate(shiftDateKey(date, 1))}
                  aria-label="Next day"
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>

                <span className="ml-1 text-xs font-bold text-slate-800 dark:text-slate-100">
                  {formatHumanDateKey(date)}
                </span>

                {daily?.isToday ? (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 text-[10px] font-bold">
                    TODAY · IST
                  </span>
                ) : daily?.isFuture ? (
                  <span className="px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/25 text-[10px] font-bold">
                    UPCOMING (Leave only)
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => changeDate(getTodayIstKey())}
                    className="px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 text-[11px] font-semibold hover:bg-blue-100 cursor-pointer"
                  >
                    Jump to Today
                  </button>
                )}
              </div>

              {/* 7-Day Quick Strip */}
              {daily?.recentDays && (
                <div className="flex items-center gap-1 overflow-x-auto">
                  {daily.recentDays.map((d) => {
                    const complete =
                      d.totalTechnicians > 0 && d.markedCount >= d.totalTechnicians;
                    const partial = d.markedCount > 0 && !complete;
                    return (
                      <button
                        key={d.date}
                        type="button"
                        onClick={() => changeDate(d.date)}
                        title={`${d.date}: ${d.markedCount}/${d.totalTechnicians} marked`}
                        className={`flex flex-col items-center px-2.5 py-1 rounded-lg border text-center min-w-[48px] transition-all cursor-pointer ${
                          d.isSelected
                            ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white shadow-xs'
                            : d.isToday
                              ? 'bg-blue-50/70 dark:bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-500/30 hover:border-blue-400'
                              : 'bg-slate-50/70 dark:bg-slate-950/40 text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-slate-800 hover:border-slate-400'
                        }`}
                      >
                        <span className="text-[9.5px] font-semibold uppercase opacity-75">
                          {d.weekday}
                        </span>
                        <span className="text-xs font-extrabold tabular-nums leading-tight">
                          {d.dayOfMonth}
                        </span>
                        <span
                          className={`mt-0.5 w-1.5 h-1.5 rounded-full ${
                            complete
                              ? 'bg-emerald-500'
                              : partial
                                ? 'bg-amber-400'
                                : d.isSelected
                                  ? 'bg-white/40 dark:bg-slate-900/40'
                                  : 'bg-slate-300 dark:bg-slate-700'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Daily Completion Progress Bar */}
            {summary && (
              <div className="space-y-1.5 pt-1 border-t border-slate-100 dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="text-slate-600 dark:text-slate-300 font-medium">
                    Daily roll-call progress:{' '}
                    <strong className="text-slate-900 dark:text-white tabular-nums">
                      {summary.markedCount} / {summary.totalTechnicians}
                    </strong>{' '}
                    marked ({summary.completionRate}%)
                  </span>
                  <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                    <span>
                      Active in field:{' '}
                      <strong className="text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {summary.activeInFieldCount}
                      </strong>
                    </span>
                    <span>
                      Attendance rate:{' '}
                      <strong className={`tabular-nums ${rateToneClass(summary.attendanceRate)}`}>
                        {summary.attendanceRate != null ? `${summary.attendanceRate}%` : '—'}
                      </strong>
                    </span>
                  </div>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
                  {summary.totalTechnicians > 0 && (
                    <>
                      <div
                        style={{
                          width: `${((summary.presentCount + summary.lateCount) / summary.totalTechnicians) * 100}%`,
                        }}
                        className="bg-emerald-500 transition-all duration-300"
                      />
                      <div
                        style={{
                          width: `${(summary.halfDayCount / summary.totalTechnicians) * 100}%`,
                        }}
                        className="bg-amber-400 transition-all duration-300"
                      />
                      <div
                        style={{
                          width: `${(summary.onLeaveCount / summary.totalTechnicians) * 100}%`,
                        }}
                        className="bg-sky-400 transition-all duration-300"
                      />
                      <div
                        style={{
                          width: `${(summary.absentCount / summary.totalTechnicians) * 100}%`,
                        }}
                        className="bg-rose-500 transition-all duration-300"
                      />
                    </>
                  )}
                </div>
              </div>
            )}
          </div>

          {actionBanner && (
            <Notice tone={actionBanner.tone}>{actionBanner.text}</Notice>
          )}
          <InlineError error={actionError || bulkMut.error} />

          {/* Main Register Card */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
            {/* Search + Status Filter Pills + Quick Roll-Call Actions */}
            <div className="p-3.5 border-b border-slate-100 dark:border-slate-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="relative flex-1 min-w-[220px] max-w-sm">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <TextInput
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Search technician by name, phone…"
                    className="pl-8 pr-7"
                  />
                  {searchInput && (
                    <button
                      type="button"
                      onClick={() => setSearchInput('')}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                {/* Smart One-Click Roll-Call Buttons */}
                {!daily?.isFuture && (
                  <div className="flex flex-wrap items-center gap-2">
                    {suggestedFieldInView > 0 && (
                      <Button
                        loading={bulkMut.pending}
                        icon={<Sparkles className="w-3.5 h-3.5 text-emerald-600" />}
                        onClick={handleAutoMarkFieldActive}
                        className="border-emerald-300 dark:border-emerald-500/40 bg-emerald-50/70 dark:bg-emerald-500/10 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100/80 dark:hover:bg-emerald-500/20"
                      >
                        Auto-Mark Field Active ({suggestedFieldInView})
                      </Button>
                    )}
                    {unmarkedEligibleInView > 0 && (
                      <Button
                        variant="primary"
                        loading={bulkMut.pending}
                        icon={<CheckCheck className="w-3.5 h-3.5" />}
                        onClick={handleMarkAllUnmarkedPresent}
                      >
                        Mark All Unmarked Present ({unmarkedEligibleInView})
                      </Button>
                    )}
                  </div>
                )}
              </div>

              {/* Status Filter Pills */}
              <div className="flex flex-wrap items-center gap-1.5">
                {statusFilterPills.map((pill) => {
                  const active = statusFilter === pill.value;
                  return (
                    <button
                      key={pill.value}
                      type="button"
                      onClick={() => setStatusFilter(pill.value)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                          : 'bg-slate-100/80 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                      }`}
                    >
                      {pill.label}
                      {pill.count !== undefined && (
                        <span
                          className={`text-[10px] tabular-nums px-1 rounded ${
                            active
                              ? 'bg-white/20 dark:bg-slate-900/20'
                              : 'bg-white/80 dark:bg-slate-900/60 text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {pill.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Multi-Select Bulk Action Bar */}
              {visibleSelectedIds.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/30">
                  <div className="flex items-center gap-2 text-xs font-semibold text-blue-800 dark:text-blue-200">
                    <span>
                      {visibleSelectedIds.length} technician
                      {visibleSelectedIds.length === 1 ? '' : 's'} selected
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedIds(new Set())}
                      className="text-[11px] underline opacity-80 hover:opacity-100 cursor-pointer"
                    >
                      Clear selection
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {ATTENDANCE_STATUS_ORDER.map((st) => {
                      const m = ATTENDANCE_STATUS_META[st];
                      const disabled = Boolean(daily?.isFuture) && st !== 'ON_LEAVE';
                      return (
                        <button
                          key={st}
                          type="button"
                          disabled={disabled || bulkMut.pending}
                          onClick={() => handleBulkSelected(st)}
                          className={`px-2 py-1 rounded-md border text-[11px] font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${m.inactiveBtn}`}
                        >
                          Set {m.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Register Table */}
            {dailyQuery.loading && !daily ? (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="flex items-center gap-3 px-4 py-3.5 animate-pulse">
                    <div className="w-4 h-4 rounded bg-slate-200 dark:bg-slate-800" />
                    <div className="w-9 h-9 rounded-full bg-slate-200 dark:bg-slate-800" />
                    <div className="flex-1 space-y-1.5">
                      <div className="h-3.5 w-44 rounded bg-slate-200 dark:bg-slate-800" />
                      <div className="h-3 w-64 rounded bg-slate-100 dark:bg-slate-800" />
                    </div>
                    <div className="h-7 w-44 rounded bg-slate-100 dark:bg-slate-800" />
                  </div>
                ))}
              </div>
            ) : dailyQuery.error && !daily ? (
              <div className="p-5 space-y-3">
                <InlineError error={dailyQuery.error} />
                <Button onClick={refreshAll}>Try again</Button>
              </div>
            ) : rows.length === 0 ? (
              <div className="py-14 px-4 text-center space-y-2">
                <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mx-auto">
                  <Users className="w-5 h-5" />
                </div>
                <p className="text-sm font-bold text-slate-800 dark:text-white">
                  {debouncedSearch || statusFilter !== 'ALL'
                    ? 'No technicians match these filters'
                    : 'No job-based technicians found'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  {debouncedSearch || statusFilter !== 'ALL'
                    ? 'Clear the search or status filter to view your full job-based roster.'
                    : 'Switch approved technicians to Job-based mode under Business Technicians to track their daily attendance here.'}
                </p>
                {!debouncedSearch && statusFilter === 'ALL' && (
                  <div className="pt-2">
                    <Link
                      href="/b2b-technicians"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
                    >
                      <HardHat className="w-3.5 h-3.5" />
                      Go to Business Technicians
                    </Link>
                  </div>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <th className="pl-4 pr-2 py-2.5 w-8">
                        <input
                          type="checkbox"
                          aria-label="Select all visible technicians"
                          checked={allVisibleSelected}
                          onChange={toggleSelectAll}
                          className="rounded border-slate-300 dark:border-slate-600 cursor-pointer"
                        />
                      </th>
                      <th className="px-3 py-2.5">Technician</th>
                      <th className="px-3 py-2.5">Field Signal</th>
                      <th className="px-3 py-2.5">Mark Attendance (1-Click)</th>
                      <th className="px-3 py-2.5">Check-In Photo</th>
                      <th className="px-4 py-2.5 text-right">Month Stats</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {rows.map((tech) => {
                      const isSaving = savingTechIds.has(tech.technicianId);
                      const currentStatus = tech.attendance?.status ?? null;
                      const checked = selectedIds.has(tech.technicianId);

                      return (
                        <tr
                          key={tech.technicianId}
                          className={`transition-colors ${
                            checked
                              ? 'bg-blue-50/40 dark:bg-blue-500/5'
                              : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                          }`}
                        >
                          <td className="pl-4 pr-2 py-3 align-middle">
                            <input
                              type="checkbox"
                              aria-label={`Select ${tech.fullName}`}
                              checked={checked}
                              onChange={() => toggleSelectOne(tech.technicianId)}
                              className="rounded border-slate-300 dark:border-slate-600 cursor-pointer"
                            />
                          </td>

                          <td className="px-3 py-3 align-middle min-w-[230px]">
                            <div className="flex items-start gap-2.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setStatsTarget({
                                    technicianId: tech.technicianId,
                                    month: date.slice(0, 7),
                                  })
                                }
                                className="cursor-pointer rounded-full hover:ring-2 hover:ring-blue-500/40 flex-shrink-0"
                                title="View technician stats"
                              >
                                <TechnicianAvatar
                                  photo={tech.profilePhoto}
                                  name={tech.fullName}
                                  isOnline={tech.isOnline}
                                  size="md"
                                />
                              </button>

                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setStatsTarget({
                                        technicianId: tech.technicianId,
                                        month: date.slice(0, 7),
                                      })
                                    }
                                    className="text-[13px] font-bold text-slate-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400 truncate cursor-pointer text-left"
                                  >
                                    {tech.fullName}
                                  </button>
                                  {tech.workforceMode !== 'JOB_BASED' && (
                                    <span className="px-1.5 py-0.5 rounded text-[9.5px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-500 border border-slate-200 dark:border-slate-700">
                                      Historical
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                  {[tech.phone, tech.currentCity, tech.pinCode && `PIN ${tech.pinCode}`]
                                    .filter(Boolean)
                                    .join(' · ') || '—'}
                                </div>
                                {tech.organizations.length > 0 && (
                                  <div className="flex flex-wrap gap-1 mt-1">
                                    {tech.organizations.slice(0, 2).map((o) => (
                                      <span
                                        key={o.id}
                                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-medium text-slate-600 dark:text-slate-300"
                                      >
                                        <Briefcase className="w-2.5 h-2.5 opacity-70" />
                                        {o.displayName}
                                      </span>
                                    ))}
                                    {tech.organizations.length > 2 && (
                                      <span className="text-[10px] text-slate-400 self-center">
                                        +{tech.organizations.length - 2} more
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>

                          <td className="px-3 py-3 align-middle min-w-[175px]">
                            <div className="space-y-1">
                              {tech.suggestion ? (
                                <button
                                  type="button"
                                  disabled={isSaving}
                                  onClick={() =>
                                    void handleQuickMark(tech, tech.suggestion!.status, true)
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 text-[10.5px] font-semibold hover:bg-emerald-100 dark:hover:bg-emerald-500/25 cursor-pointer transition-colors text-left"
                                  title="Click to apply smart Present suggestion with field start time"
                                >
                                  <Sparkles className="w-3 h-3 flex-shrink-0" />
                                  <span className="truncate max-w-[160px]">
                                    {tech.suggestion.reason}
                                  </span>
                                </button>
                              ) : tech.fieldActivity.hasActivity ? (
                                <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[10.5px] font-semibold">
                                  <Activity className="w-3 h-3" />
                                  {tech.fieldActivity.jobsStartedToday > 0
                                    ? `${tech.fieldActivity.jobsStartedToday} started`
                                    : `${tech.fieldActivity.dayReportsFiledToday} report`}
                                  {tech.fieldActivity.firstActivityTime
                                    ? ` · ${tech.fieldActivity.firstActivityTime}`
                                    : ''}
                                </div>
                              ) : (
                                <span className="text-[11px] text-slate-400 dark:text-slate-500">
                                  {tech.fieldActivity.activeOpenJobs > 0
                                    ? `${tech.fieldActivity.activeOpenJobs} open B2B job${tech.fieldActivity.activeOpenJobs > 1 ? 's' : ''}`
                                    : 'No field log yet'}
                                </span>
                              )}

                              {tech.fieldActivity.missedDayReports > 0 && (
                                <div className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700 dark:text-amber-400">
                                  <AlertTriangle className="w-3 h-3" />
                                  {tech.fieldActivity.missedDayReports} overdue day report
                                  {tech.fieldActivity.missedDayReports > 1 ? 's' : ''}
                                </div>
                              )}
                            </div>
                          </td>

                          {/* 1-Click 4-Status Buttons: Present, Half-Day, Absent, Leave */}
                          <td className="px-3 py-3 align-middle">
                            <div className="flex items-center gap-1.5">
                              {ATTENDANCE_STATUS_ORDER.map((st) => {
                                const m = ATTENDANCE_STATUS_META[st];
                                const active = currentStatus === st;
                                const disabledByFuture =
                                  Boolean(daily?.isFuture) && st !== 'ON_LEAVE';
                                return (
                                  <button
                                    key={st}
                                    type="button"
                                    disabled={isSaving || disabledByFuture}
                                    title={`Mark ${m.label} (${m.weightLabel})`}
                                    onClick={() => void handleQuickMark(tech, st)}
                                    className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap ${
                                      active ? m.activeBtn : m.inactiveBtn
                                    }`}
                                  >
                                    {m.label}
                                  </button>
                                );
                              })}
                              {isSaving && (
                                <Loader2 className="w-3.5 h-3.5 text-blue-500 animate-spin ml-1 flex-shrink-0" />
                              )}
                            </div>
                          </td>

                          <td className="px-3 py-3 align-middle min-w-[155px]">
                            {tech.attendance?.checkInPhotoUrl ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setPhotoTarget({
                                    technicianId: tech.technicianId,
                                    fullName: tech.fullName,
                                    date,
                                    isFuture: Boolean(daily?.isFuture),
                                    record: tech.attendance!,
                                  })
                                }
                                title="Click to view full check-in selfie"
                                className="group flex items-center gap-2.5 text-left p-1 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                              >
                                <div className="relative w-11 h-11 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 flex-shrink-0 group-hover:ring-2 group-hover:ring-blue-500/40">
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={tech.attendance.checkInPhotoUrl}
                                    alt={`${tech.fullName} check-in`}
                                    className="w-full h-full object-cover"
                                  />
                                </div>
                                <div className="min-w-0">
                                  <div className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-800 dark:text-slate-100 tabular-nums">
                                    <Clock className="w-3 h-3 text-blue-500" />
                                    {tech.attendance.checkInAt
                                      ? `${formatIstTimestamp(tech.attendance.checkInAt)} IST`
                                      : 'Captured'}
                                  </div>
                                  <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                                    {tech.attendance.lateMinutes && tech.attendance.lateMinutes > 0
                                      ? `+${tech.attendance.lateMinutes}m late · View`
                                      : 'Click to verify'}
                                  </div>
                                </div>
                              </button>
                            ) : tech.attendance?.checkInAt ? (
                              <div className="px-2 py-1 space-y-0.5">
                                <div className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-700 dark:text-slate-200 tabular-nums">
                                  <Clock className="w-3 h-3 text-slate-400" />
                                  {formatIstTimestamp(tech.attendance.checkInAt)} IST
                                </div>
                                <div className="text-[10px] font-medium text-slate-400 dark:text-slate-500">
                                  {tech.attendance.lateMinutes && tech.attendance.lateMinutes > 0
                                    ? `+${tech.attendance.lateMinutes}m late · `
                                    : ''}
                                  Photo auto-deleted (8 PM)
                                </div>
                              </div>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg text-[11px] text-slate-400 dark:text-slate-500">
                                <Camera className="w-3.5 h-3.5 opacity-60" />
                                {tech.attendance?.status === 'ON_LEAVE'
                                  ? 'On approved leave'
                                  : tech.attendance?.source === 'AUTO_ABSENT'
                                    ? 'No check-in (auto)'
                                    : 'No photo yet'}
                              </span>
                            )}
                          </td>

                          <td className="px-4 py-3 align-middle text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-2.5">
                              <div className="text-right">
                                <div className="flex items-center justify-end gap-1.5">
                                  <span
                                    className={`text-xs font-extrabold tabular-nums ${rateToneClass(tech.monthSnapshot.attendanceRate)}`}
                                  >
                                    {tech.monthSnapshot.attendanceRate != null
                                      ? `${tech.monthSnapshot.attendanceRate}%`
                                      : '—'}
                                  </span>
                                  {tech.monthSnapshot.currentStreak > 0 && (
                                    <span
                                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-orange-500/10 text-orange-600 dark:text-orange-400 text-[10px] font-bold tabular-nums"
                                      title={`${tech.monthSnapshot.currentStreak}-day attendance streak`}
                                    >
                                      <Flame className="w-2.5 h-2.5" />
                                      {tech.monthSnapshot.currentStreak}
                                    </span>
                                  )}
                                </div>
                                <div className="text-[10px] text-slate-400 tabular-nums">
                                  {tech.monthSnapshot.effectiveDays}d paid · {tech.monthSnapshot.absentDays}A
                                </div>
                              </div>
                              <Button
                                variant="secondary"
                                icon={<BarChart3 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />}
                                onClick={() =>
                                  setStatsTarget({
                                    technicianId: tech.technicianId,
                                    month: date.slice(0, 7),
                                  })
                                }
                              >
                                Stats
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {photoTarget && (
        <AttendancePhotoModal
          target={photoTarget}
          saving={savingTechIds.has(photoTarget.technicianId)}
          onClose={() => setPhotoTarget(null)}
          onOverrideStatus={(nextStatus) => {
            const found = rows.find((r) => r.technicianId === photoTarget.technicianId);
            if (found) {
              void handleQuickMark(found, nextStatus);
            }
          }}
        />
      )}

      {statsTarget && (
        <TechnicianStatsDrawer
          technicianId={statsTarget.technicianId}
          initialMonth={statsTarget.month}
          onClose={() => setStatsTarget(null)}
          onMutated={() => {
            void dailyQuery.refetch();
          }}
        />
      )}
    </div>
  );
}
