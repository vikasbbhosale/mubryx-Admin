"use client";

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Briefcase, CalendarCheck2, Loader2, RefreshCw, Search, Star, Users, X } from 'lucide-react';
import {
  b2bAdminApi,
  useAdminMutation,
  useInfiniteList,
  type TechnicianCandidate,
  type WorkforceMode,
} from '@/lib/b2b-admin';
import { Button, InlineError, LoadMore, Modal, TextArea, TextInput } from '@/components/b2b/ui';
import { EmptyState, Skeleton } from '@/components/b2b/service-requests/shared';

type ModeTab = 'JOB_BASED' | 'TASK_BASED' | 'ALL';

const TABS: Array<{ value: ModeTab; label: string }> = [
  { value: 'JOB_BASED', label: 'Job-based' },
  { value: 'TASK_BASED', label: 'Task-based' },
  { value: 'ALL', label: 'All approved' },
];

const MODE_LABEL: Record<WorkforceMode, string> = {
  JOB_BASED: 'Job-based',
  TASK_BASED: 'Task-based',
};

/**
 * Workforce for Mubryx Business. Job-based technicians take only B2B work an
 * admin assigns them and stop receiving retail offers; task-based ones take
 * retail offers. Switching mode needs a reason and is audited server-side,
 * which also refuses a switch that would strand open work.
 */
export default function BusinessTechniciansPage() {
  const [tab, setTab] = useState<ModeTab>('JOB_BASED');
  const [input, setInput] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setQ(input.trim()), 300);
    return () => clearTimeout(t);
  }, [input]);

  const list = useInfiniteList<TechnicianCandidate>(
    (cursor, signal) =>
      b2bAdminApi.searchTechnicians(
        { q, cursor, limit: 25, ...(tab === 'ALL' ? {} : { mode: tab }) },
        signal,
      ),
    [tab, q],
  );

  // Mode changes made here show at once; the next reload re-sorts the list.
  const [modeOverride, setModeOverride] = useState<Record<string, WorkforceMode>>({});
  const rows = useMemo(
    () => list.items.map((t) => (modeOverride[t.id] ? { ...t, workforceMode: modeOverride[t.id] } : t)),
    [list.items, modeOverride],
  );

  const [target, setTarget] = useState<TechnicianCandidate | null>(null);
  const [reason, setReason] = useState('');
  const nextMode: WorkforceMode | null = target
    ? target.workforceMode === 'JOB_BASED'
      ? 'TASK_BASED'
      : 'JOB_BASED'
    : null;
  const switchMode = useAdminMutation(
    (id: string, mode: WorkforceMode, why: string) => b2bAdminApi.setWorkforceMode(id, mode, why),
  );

  const confirmSwitch = async () => {
    if (!target || !nextMode || reason.trim().length < 3) return;
    const res = await switchMode.mutate(target.id, nextMode, reason.trim());
    if (res !== undefined) {
      setModeOverride((m) => ({ ...m, [target.id]: nextMode }));
      setTarget(null);
      setReason('');
    }
  };

  return (
    <div className="space-y-4 pb-12">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">Business technicians</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Approved technicians and how they work. Job-based technicians take only business work that Mubryx assigns;
            task-based ones take retail offers.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/attendance"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-blue-200 dark:border-blue-500/30 bg-blue-50/70 dark:bg-blue-500/10 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-500/20 transition-colors"
          >
            <CalendarCheck2 className="w-3.5 h-3.5" />
            Daily Attendance
          </Link>
          <Button
            icon={<RefreshCw className={`w-3.5 h-3.5 ${list.loading ? 'animate-spin' : ''}`} />}
            onClick={() => {
              setModeOverride({});
              list.reload();
            }}
          >
            Refresh
          </Button>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="flex flex-wrap items-center gap-2 px-4 py-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex gap-0.5" role="tablist" aria-label="Workforce mode">
            {TABS.map((t) => (
              <button
                key={t.value}
                type="button"
                role="tab"
                aria-selected={t.value === tab}
                onClick={() => {
                  setTab(t.value);
                  setModeOverride({});
                }}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap cursor-pointer transition-colors ${
                  t.value === tab
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="relative ml-auto w-full sm:w-72">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
            <TextInput
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Name, city, PIN or phone"
              aria-label="Search technicians"
              className="pl-8 pr-7"
            />
            {input && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setInput('')}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {list.loading ? (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3 px-4 py-3">
                <Skeleton className="w-9 h-9 rounded-full" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-3.5 w-1/4" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
              </div>
            ))}
          </div>
        ) : list.error && rows.length === 0 ? (
          <div className="p-4 space-y-3">
            <InlineError error={list.error} />
            <Button icon={<RefreshCw className="w-3.5 h-3.5" />} onClick={list.reload}>
              Try again
            </Button>
          </div>
        ) : rows.length === 0 ? (
          <EmptyState icon={<Users className="w-5 h-5" />} title={q ? 'No technician matches' : 'No technicians here'}>
            {q
              ? 'Try another name, city or PIN code.'
              : tab === 'JOB_BASED'
                ? 'Switch a task-based technician to job-based to dedicate them to business work.'
                : 'Approved technicians appear here.'}
          </EmptyState>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex items-center justify-center text-xs font-bold text-slate-500 flex-shrink-0">
                  {t.profilePhoto ? (
                    // eslint-disable-next-line @next/next/no-img-element -- remote profile photo
                    <img src={t.profilePhoto} alt="" className="w-full h-full object-cover" />
                  ) : (
                    t.fullName.slice(0, 1).toUpperCase()
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[13px] font-semibold text-slate-900 dark:text-white truncate">{t.fullName}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${
                        t.workforceMode === 'JOB_BASED'
                          ? 'bg-violet-500/10 text-violet-700 dark:text-violet-300 border-violet-500/25'
                          : 'bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/25'
                      }`}
                    >
                      {MODE_LABEL[t.workforceMode]}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {[t.currentCity, t.pinCode && `PIN ${t.pinCode}`, t.phone].filter(Boolean).join(' · ') || '—'}
                  </p>
                </div>
                <div className="flex items-center gap-4 text-[11px] text-slate-500 dark:text-slate-400">
                  {t.rating !== null && (
                    <span className="inline-flex items-center gap-0.5" title="Rating">
                      <Star className="w-3 h-3 text-amber-500" />
                      {Number(t.rating).toFixed(1)}
                    </span>
                  )}
                  {t.experienceYears !== null && <span>{t.experienceYears} yr exp.</span>}
                  <span className="inline-flex items-center gap-1" title="Businesses this technician is dedicated to">
                    <Briefcase className="w-3 h-3" />
                    {t.activeBusinesses === 1 ? '1 business' : `${t.activeBusinesses} businesses`}
                  </span>
                </div>
                <Button
                  onClick={() => {
                    switchMode.reset();
                    setReason('');
                    setTarget(t);
                  }}
                >
                  {t.workforceMode === 'JOB_BASED' ? 'Make task-based' : 'Make job-based'}
                </Button>
              </li>
            ))}
          </ul>
        )}

        {rows.length > 0 && (
          <div className="px-4 py-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>Showing {rows.length}</span>
            {list.hasMore && !list.error && (
              <LoadMore onVisible={list.loadMore} itemCount={rows.length}>
                <span className="inline-flex items-center gap-1">
                  {list.loadingMore && <Loader2 className="w-3 h-3 animate-spin" />}
                  {list.loadingMore ? 'Loading more…' : 'Scroll for more'}
                </span>
              </LoadMore>
            )}
            {list.error && (
              <button type="button" onClick={list.loadMore} className="font-semibold text-blue-600 hover:underline cursor-pointer">
                Couldn&apos;t load more — retry
              </button>
            )}
          </div>
        )}
      </div>

      {target && nextMode && (
        <Modal
          open
          title={nextMode === 'JOB_BASED' ? `Make ${target.fullName} job-based` : `Make ${target.fullName} task-based`}
          description={
            nextMode === 'JOB_BASED'
              ? 'Pending retail offers are withdrawn and they take only business work that Mubryx assigns.'
              : 'They start receiving retail offers again and can no longer be assigned business work.'
          }
          onClose={() => !switchMode.pending && setTarget(null)}
          footer={
            <>
              <Button disabled={switchMode.pending} onClick={() => setTarget(null)}>
                Back
              </Button>
              <Button
                variant="primary"
                loading={switchMode.pending}
                disabled={reason.trim().length < 3}
                onClick={() => void confirmSwitch()}
              >
                {nextMode === 'JOB_BASED' ? 'Make job-based' : 'Make task-based'}
              </Button>
            </>
          }
        >
          {target.activeBusinesses > 0 && nextMode === 'TASK_BASED' && (
            <p className="text-[11px] rounded-md px-2.5 py-1.5 bg-amber-500/10 text-amber-800 dark:text-amber-300">
              Dedicated to {target.activeBusinesses === 1 ? '1 business' : `${target.activeBusinesses} businesses`}.
              Remove them on each business profile first; the switch is refused while any remain.
            </p>
          )}
          <TextArea
            rows={3}
            autoFocus
            maxLength={300}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason, e.g. Dedicated to hospital contracts from Monday"
            aria-label="Reason"
          />
          <p className="text-[10.5px] text-slate-400">At least 3 characters. Recorded in the audit log.</p>
          <InlineError error={switchMode.error} />
        </Modal>
      )}
    </div>
  );
}
