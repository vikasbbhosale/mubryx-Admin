'use client';

import React, { useState } from 'react';
import {
  Briefcase,
  CalendarDays,
  Check,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  b2bAdminApi,
  b2bKeys,
  invalidateAttendance,
  useAdminQuery,
  type AdminLeaveRequestsResponse,
  type LeaveRequestStatus,
  type TechnicianLeaveRequestItem,
} from '@/lib/b2b-admin';
import { Button, InlineError, Notice, TextInput } from '@/components/b2b/ui';
import { TechnicianAvatar, formatHumanDateKey } from './attendance-utils';

type FilterStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'ALL';

const STATUS_BADGE: Record<LeaveRequestStatus, string> = {
  PENDING:
    'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25',
  APPROVED:
    'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
  REJECTED:
    'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25',
  CANCELLED:
    'bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/25',
};

export function AttendanceLeavesTab({
  onReviewed,
}: {
  onReviewed?: (pendingCount: number) => void;
}) {
  const [filter, setFilter] = useState<FilterStatus>('PENDING');
  const [noteById, setNoteById] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  const leavesQuery = useAdminQuery<AdminLeaveRequestsResponse>(
    b2bKeys.attendanceLeaves(filter),
    (signal) => b2bAdminApi.attendanceLeaveRequests(filter, signal),
    { staleTime: 15_000 },
  );

  const data = leavesQuery.data;
  const items = data?.items ?? [];

  const handleReview = async (
    item: TechnicianLeaveRequestItem,
    decision: 'APPROVE' | 'REJECT',
  ) => {
    if (busyId) return;
    setBusyId(item.id);
    setError(null);
    setBanner(null);
    try {
      const note = (noteById[item.id] ?? '').trim() || undefined;
      await b2bAdminApi.reviewLeaveRequest(item.id, {
        decision,
        adminNote: note,
      });
      invalidateAttendance(item.technicianId);
      const refreshed = await leavesQuery.refetch();
      const nextPending =
        (refreshed as AdminLeaveRequestsResponse | undefined)?.pendingCount ??
        Math.max(0, (data?.pendingCount ?? 1) - 1);
      onReviewed?.(nextPending);
      setBanner(
        decision === 'APPROVE'
          ? `Approved leave for ${item.technicianName} (${item.daysCount} day${item.daysCount === 1 ? '' : 's'}). Attendance marked as Leave automatically.`
          : `Declined leave request for ${item.technicianName}.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to review leave request.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['PENDING', 'APPROVED', 'REJECTED', 'ALL'] as FilterStatus[]).map((st) => {
            const active = filter === st;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setFilter(st)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'bg-slate-100/80 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                }`}
              >
                {st === 'ALL'
                  ? 'All'
                  : st.charAt(0) + st.slice(1).toLowerCase()}
                {st === 'PENDING' && (data?.pendingCount ?? 0) > 0 && (
                  <span
                    className={`px-1.5 rounded text-[10px] font-bold tabular-nums ${
                      active
                        ? 'bg-white/20 dark:bg-slate-900/20'
                        : 'bg-amber-500 text-white'
                    }`}
                  >
                    {data?.pendingCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <Button
          variant="secondary"
          loading={leavesQuery.refreshing}
          icon={<RefreshCw className="w-3.5 h-3.5" />}
          onClick={() => void leavesQuery.refetch()}
        >
          Refresh
        </Button>
      </div>

      {banner && <Notice tone="success">{banner}</Notice>}
      <InlineError error={error || leavesQuery.error} />

      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        {leavesQuery.loading && !data ? (
          <div className="p-6 space-y-3 animate-pulse">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-20 rounded-xl bg-slate-100 dark:bg-slate-800" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="py-14 px-4 text-center space-y-1.5">
            <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mx-auto">
              <CalendarDays className="w-5 h-5" />
            </div>
            <p className="text-sm font-bold text-slate-800 dark:text-white">
              No {filter === 'ALL' ? '' : `${filter.toLowerCase()} `}leave requests
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              When a job-based engineer requests leave from the app, it appears here for approval.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {items.map((item) => {
              const isBusy = busyId === item.id;
              return (
                <div
                  key={item.id}
                  className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors"
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <TechnicianAvatar
                      photo={item.profilePhoto}
                      name={item.technicianName}
                      size="md"
                    />
                    <div className="min-w-0 space-y-1 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-bold text-slate-900 dark:text-white">
                          {item.technicianName}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase tracking-wide ${STATUS_BADGE[item.status]}`}
                        >
                          {item.status}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-sky-500/10 text-sky-700 dark:text-sky-300 text-[11px] font-bold tabular-nums">
                          {item.daysCount} day{item.daysCount === 1 ? '' : 's'}
                        </span>
                      </div>

                      <div className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 flex-wrap">
                        <CalendarDays className="w-3.5 h-3.5 text-blue-500" />
                        <span>{formatHumanDateKey(item.startDate)}</span>
                        <span className="text-slate-400">→</span>
                        <span>{formatHumanDateKey(item.endDate)}</span>
                      </div>

                      <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800 rounded-lg px-2.5 py-1.5">
                        {item.reason}
                      </p>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400">
                        {item.technicianPhone && <span>{item.technicianPhone}</span>}
                        {item.technicianCity && <span>{item.technicianCity}</span>}
                        {item.organizations.map((org) => (
                          <span key={org.id} className="inline-flex items-center gap-1">
                            <Briefcase className="w-3 h-3" />
                            {org.displayName}
                          </span>
                        ))}
                        {item.reviewedByName && (
                          <span>
                            Reviewed by {item.reviewedByName}
                            {item.adminNote ? ` · "${item.adminNote}"` : ''}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {item.status === 'PENDING' && (
                    <div className="flex flex-col sm:flex-row lg:flex-col items-stretch gap-2 lg:w-72 flex-shrink-0">
                      <TextInput
                        value={noteById[item.id] ?? ''}
                        onChange={(e) =>
                          setNoteById((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        placeholder="Optional note for technician…"
                      />
                      <div className="flex items-center gap-2">
                        <Button
                          variant="primary"
                          loading={isBusy}
                          disabled={Boolean(busyId)}
                          icon={<Check className="w-3.5 h-3.5" />}
                          onClick={() => void handleReview(item, 'APPROVE')}
                          className="flex-1 bg-emerald-600 hover:bg-emerald-700 border-emerald-600"
                        >
                          Approve
                        </Button>
                        <Button
                          variant="secondary"
                          disabled={Boolean(busyId)}
                          icon={<X className="w-3.5 h-3.5 text-rose-500" />}
                          onClick={() => void handleReview(item, 'REJECT')}
                          className="flex-1 text-rose-600 dark:text-rose-400"
                        >
                          Reject
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
