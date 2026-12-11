"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowUpRight,
  Building2,
  Camera,
  ClipboardList,
  Inbox,
  Loader2,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import {
  b2bAdminApi,
  b2bKeys,
  invalidateWorkOrders,
  useAdminQuery,
  useInfiniteList,
  type CursorPage,
  type WorkOrderDetail,
  type WorkOrderRow,
  type WorkOrderBranchRow,
  type WorkOrderStatus,
  type WorkOrderTotals,
} from '@/lib/b2b-admin';
import { Button, InlineError, LoadMore, Select, TextInput } from '@/components/b2b/ui';
import {
  ago,
  EmptyState,
  Skeleton,
  UrgencyTag,
  useNow,
  WorkOrderStatusBadge,
} from './shared';
import { WorkOrderDrawer } from './WorkOrderDrawer';
import { useB2bWorkOrderChanges } from '@/lib/realtime';

const PAGE_SIZE = 25;

/** The list columns a detail can update in place. */
function rowPatch(next: WorkOrderDetail): Partial<WorkOrderRow> {
  return {
    status: next.status,
    urgency: next.urgency,
    version: next.version,
    holdReasonSummary: next.holdReasonSummary,
    cancelReason: next.cancelReason,
    updatedAt: next.updatedAt,
  };
}
const POLL_MS = 30_000;

/**
 * One status slice of the work-order queue. `statuses` is what the API
 * filters by: OPEN, ALL, or a comma-separated list of statuses.
 */
export interface WorkspaceTab {
  value: string;
  label: string;
  statuses: string;
}

export interface WorkspaceStat {
  label: string;
  statuses: string;
  tone: string;
}

/** What makes the requests, jobs and billing screens different; the rest is shared. */
export interface WorkspaceView {
  title: string;
  description: string;
  tabs: WorkspaceTab[];
  stats: WorkspaceStat[];
  /** Shown above the list, e.g. what this stage of the workflow covers. */
  notice?: React.ReactNode;
  /** Show how long the oldest request has waited for a technician. */
  showOldestPending?: boolean;
  emptyTitle: string;
  emptyHint: (tab: WorkspaceTab) => string;
}

function countFor(statuses: string, totals: WorkOrderTotals | undefined): number | undefined {
  if (!totals) return undefined;
  if (statuses === 'OPEN') return totals.open;
  if (statuses === 'ALL') return totals.total;
  return statuses
    .split(',')
    .reduce((n, s) => n + (totals.byStatus[s as WorkOrderStatus] ?? 0), 0);
}

/** Branch rows only carry open / waiting / total. */
function branchCountFor(statuses: string, b: WorkOrderBranchRow): number | undefined {
  if (statuses === 'OPEN') return b.open;
  if (statuses === 'PENDING_ASSIGNMENT') return b.pending;
  if (statuses === 'ALL') return b.total;
  return undefined;
}

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const safeId = (v: string | null) => (v && ID_RE.test(v) ? v : '');

function WorkspaceInner({ view }: { view: WorkspaceView }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const now = useNow();

  // URL is the source of truth, so a filtered view can be shared or reloaded.
  const orgId = safeId(params.get('org'));
  const branchId = orgId ? safeId(params.get('branch')) : '';
  const tabParam = params.get('status');
  const activeTab = view.tabs.find((t) => t.value === tabParam) ?? view.tabs[0];
  const tab = activeTab.value;
  const search = (params.get('q') ?? '').slice(0, 100);
  const openId = safeId(params.get('id'));

  const setParams = useCallback(
    (patch: Record<string, string | null>) => {
      const next = new URLSearchParams(params.toString());
      for (const [k, v] of Object.entries(patch)) {
        if (v) next.set(k, v);
        else next.delete(k);
      }
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [params, pathname, router],
  );

  // Debounced search box → URL.
  const [searchInput, setSearchInput] = useState(search);
  useEffect(() => {
    const t = setTimeout(() => {
      const v = searchInput.trim();
      if (v !== search) setParams({ q: v || null });
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput, search, setParams]);

  const [railFilter, setRailFilter] = useState('');

  // Counts: everything (for the business rail) and, when one is picked, that business.
  const global = useAdminQuery(b2bKeys.workOrderOverview(''), (s) => b2bAdminApi.workOrderOverview(undefined, s), {
    staleTime: 15_000,
  });
  const scoped = useAdminQuery(
    orgId ? b2bKeys.workOrderOverview(orgId) : null,
    (s) => b2bAdminApi.workOrderOverview(orgId, s),
    { staleTime: 15_000 },
  );
  const overview = orgId ? scoped : global;
  const totals = overview.data?.totals;
  const branches = useMemo(() => scoped.data?.branches ?? [], [scoped.data]);
  const branch = branches.find((b) => b.id === branchId);

  // The list itself.
  const filter = { organizationId: orgId, branchId, status: activeTab.statuses, search };
  const [baseline, setBaseline] = useState<{ key: string; total: number } | null>(null);
  const filterKey = JSON.stringify(filter);
  const list = useInfiniteList<WorkOrderRow>(
    (cursor, signal) => b2bAdminApi.listWorkOrders({ ...filter, cursor, limit: PAGE_SIZE }, signal),
    [filter],
    {
      onFirstPage: (page: CursorPage<WorkOrderRow>) =>
        setBaseline({ key: filterKey, total: page.meta.total ?? page.items.length }),
    },
  );
  const listTotal = baseline?.key === filterKey ? baseline.total : null;

  // Rows changed from the drawer are patched in place until the next reload.
  const [patches, setPatches] = useState<Record<string, Partial<WorkOrderRow>>>({});
  const rows = useMemo(
    () => list.items.map((r) => (patches[r.id] ? { ...r, ...patches[r.id] } : r)),
    [list.items, patches],
  );

  // Background check for new requests matching this view (no list jump).
  const [latest, setLatest] = useState<{ key: string; total: number } | null>(null);
  useEffect(() => {
    let cancelled = false;
    const tick = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const page = await b2bAdminApi.listWorkOrders({ ...JSON.parse(filterKey), limit: 1 });
        if (!cancelled && typeof page.meta.total === 'number') setLatest({ key: filterKey, total: page.meta.total });
      } catch {
        /* next tick retries */
      }
    };
    const t = setInterval(() => {
      void tick();
      void global.refetch();
      if (orgId) void scoped.refetch();
    }, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refetch identities change every render
  }, [filterKey, orgId]);
  const newCount =
    latest && latest.key === filterKey && listTotal !== null ? Math.max(0, latest.total - listTotal) : 0;

  // Live: a change anywhere (business, technician, another admin) updates the
  // counts and the "new requests" banner, and patches the visible rows in place
  // (no list jump). The 30 s poll above stays as the fallback.
  useB2bWorkOrderChanges((ids) => {
    void global.refetch();
    if (orgId) void scoped.refetch();
    void (async () => {
      try {
        const page = await b2bAdminApi.listWorkOrders({ ...JSON.parse(filterKey), limit: 1 });
        if (typeof page.meta.total === 'number') setLatest({ key: filterKey, total: page.meta.total });
      } catch {
        /* the poll retries */
      }
    })();
    const shown = new Set(rows.map((r) => r.id));
    const targets = ids ? [...ids].filter((id) => shown.has(id)) : [];
    if (!ids) {
      // After a reconnect anything may have changed: reload the list itself.
      setPatches({});
      list.reload();
      return;
    }
    for (const id of targets.slice(0, 10)) {
      b2bAdminApi
        .getWorkOrder(id)
        .then((next) => setPatches((p) => ({ ...p, [next.id]: rowPatch(next) })))
        .catch(() => undefined);
    }
  }, 700);

  const refreshAll = () => {
    setPatches({});
    setLatest(null);
    list.reload();
    void global.refetch();
    if (orgId) void scoped.refetch();
  };

  const onChanged = (next: WorkOrderDetail) => {
    setPatches((p) => ({ ...p, [next.id]: rowPatch(next) }));
    invalidateWorkOrders(next.id);
    void global.refetch();
    if (orgId) void scoped.refetch();
  };

  const orgRows = useMemo(() => {
    const all = global.data?.organizations ?? [];
    const f = railFilter.trim().toLowerCase();
    return f
      ? all.filter((o) => o.displayName.toLowerCase().includes(f) || o.internalCode.toLowerCase().includes(f))
      : all;
  }, [global.data, railFilter]);

  const selectedOrgName =
    scoped.data?.organization?.displayName ??
    global.data?.organizations?.find((o) => o.id === orgId)?.displayName ??
    (orgId ? 'Business' : 'All businesses');

  const count = (statuses: string) => (branch ? branchCountFor(statuses, branch) : countFor(statuses, totals));
  const stats = view.stats.map((st) => ({ ...st, value: count(st.statuses) }));

  return (
    <div className="space-y-4">
      {/* Page header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">{view.title}</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{view.description}</p>
        </div>
        <Button
          icon={<RefreshCw className={`w-3.5 h-3.5 ${global.refreshing || list.loading ? 'animate-spin' : ''}`} />}
          onClick={refreshAll}
        >
          Refresh
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] gap-4 items-start">
        {/* Business rail */}
        <aside className="hidden lg:flex flex-col bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden lg:sticky lg:top-4 lg:max-h-[calc(100vh-7rem)]">
          <div className="p-3 border-b border-slate-100 dark:border-slate-800">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
              <TextInput
                value={railFilter}
                onChange={(e) => setRailFilter(e.target.value)}
                placeholder="Find a business"
                aria-label="Find a business"
                className="pl-8"
              />
            </div>
          </div>
          <nav className="flex-1 overflow-y-auto custom-scrollbar p-1.5" aria-label="Businesses">
            <RailItem
              active={!orgId}
              title="All businesses"
              open={global.data?.totals.open}
              onClick={() => setParams({ org: null, branch: null, id: null })}
            />
            {global.loading &&
              Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-11 m-1.5" />)}
            {global.error && !global.data && (
              <div className="p-2">
                <InlineError error={global.error} />
              </div>
            )}
            {orgRows.map((o) => (
              <RailItem
                key={o.id}
                active={o.id === orgId}
                title={o.displayName}
                subtitle={o.lastRequestAt ? `Last request ${ago(o.lastRequestAt, now)}` : o.internalCode}
                open={o.open}
                pending={o.pending}
                muted={o.status !== 'ACTIVE'}
                onClick={() => setParams({ org: o.id, branch: null, id: null })}
              />
            ))}
            {global.data && orgRows.length === 0 && (
              <p className="px-3 py-6 text-center text-[11px] text-slate-400">
                {railFilter ? 'No business matches.' : 'No business has raised a request yet.'}
              </p>
            )}
          </nav>
        </aside>

        {/* Workspace */}
        <section className="min-w-0 space-y-3">
          {/* Scope header */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
            <div className="flex flex-wrap items-start justify-between gap-3 px-4 pt-3.5">
              <div className="min-w-0">
                {/* Small screens pick the business here instead of the rail. */}
                <div className="lg:hidden mb-2">
                  <Select
                    aria-label="Business"
                    value={orgId}
                    onChange={(e) => setParams({ org: e.target.value || null, branch: null, id: null })}
                  >
                    <option value="">All businesses</option>
                    {(global.data?.organizations ?? []).map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.displayName} ({o.open} open)
                      </option>
                    ))}
                  </Select>
                </div>
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white truncate">
                  <Building2 className="w-4 h-4 text-slate-400 flex-shrink-0" />
                  {selectedOrgName}
                  {orgId && (
                    <a
                      href={`/businesses/${orgId}`}
                      className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      Profile <ArrowUpRight className="w-3 h-3" />
                    </a>
                  )}
                </h2>
                {view.showOldestPending && totals?.oldestPendingAt && !branch && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Oldest request waiting for a technician was raised {ago(totals.oldestPendingAt, now)}.
                  </p>
                )}
              </div>
              <dl className="flex gap-5">
                {stats.map((s) =>
                  s.value === undefined && overview.data ? null : (
                    <div key={s.label} className="text-right">
                      <dd className={`text-lg font-bold tabular-nums leading-none ${s.tone}`}>
                        {s.value ?? <Skeleton className="h-5 w-8 ml-auto" />}
                      </dd>
                      <dt className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-1 whitespace-nowrap">{s.label}</dt>
                    </div>
                  ),
                )}
              </dl>
            </div>

            {/* Branches of the selected business */}
            {orgId && (
              <div className="flex gap-1.5 overflow-x-auto custom-scrollbar px-4 pt-3 pb-1" role="tablist" aria-label="Branches">
                <BranchChip
                  active={!branchId}
                  label="All branches"
                  count={scoped.data?.totals.open}
                  onClick={() => setParams({ branch: null })}
                />
                {scoped.loading && <Skeleton className="h-7 w-24 rounded-full" />}
                {branches.map((b) => (
                  <BranchChip
                    key={b.id}
                    active={b.id === branchId}
                    label={b.name}
                    hint={`${b.city} · ${b.pinCode}${b.status !== 'APPROVED' ? ' · not verified' : !b.isActive ? ' · inactive' : ''}`}
                    count={b.open}
                    muted={b.status !== 'APPROVED' || !b.isActive}
                    onClick={() => setParams({ branch: b.id })}
                  />
                ))}
              </div>
            )}

            {/* Status tabs + search */}
            <div className="flex flex-wrap items-center gap-2 px-4 py-3">
              <div className="flex gap-0.5 overflow-x-auto custom-scrollbar" role="tablist" aria-label="Status">
                {view.tabs.map((t) => {
                  const active = t.value === tab;
                  const c = count(t.statuses);
                  return (
                    <button
                      key={t.value}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setParams({ status: t.value === view.tabs[0].value ? null : t.value })}
                      className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap cursor-pointer transition-colors ${
                        active
                          ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {t.label}
                      {c !== undefined && (
                        <span className={`ml-1.5 tabular-nums ${active ? 'opacity-70' : 'text-slate-400'}`}>{c}</span>
                      )}
                    </button>
                  );
                })}
              </div>
              <div className="relative ml-auto w-full sm:w-72">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                <TextInput
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Request no., service, room, member, PIN…"
                  aria-label="Search requests"
                  className="pl-8 pr-7"
                />
                {searchInput && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => setSearchInput('')}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {view.notice}

          {/* New requests notice */}
          {newCount > 0 && (
            <button
              type="button"
              onClick={refreshAll}
              className="w-full flex items-center justify-center gap-2 py-2 rounded-lg border border-blue-200 dark:border-blue-500/30 bg-blue-50 dark:bg-blue-500/10 text-xs font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-500/20 cursor-pointer"
            >
              <Inbox className="w-3.5 h-3.5" />
              {newCount === 1 ? '1 new request' : `${newCount} new requests`} — show
            </button>
          )}

          {/* List */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
            <div className="hidden md:grid grid-cols-[minmax(0,2.2fr)_minmax(0,1.5fr)_minmax(0,1fr)_150px_88px] gap-3 px-4 py-2 border-b border-slate-100 dark:border-slate-800 text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">
              <span>Request</span>
              <span>Business · branch</span>
              <span>Raised by</span>
              <span>Status</span>
              <span className="text-right">Raised</span>
            </div>

            {list.loading ? (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="px-4 py-3 space-y-1.5">
                    <Skeleton className="h-3.5 w-1/3" />
                    <Skeleton className="h-3 w-2/3" />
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
              <EmptyState
                icon={<ClipboardList className="w-5 h-5" />}
                title={search ? 'Nothing matches your search' : view.emptyTitle}
              >
                {search ? 'Try a request number, room, member name or PIN code.' : view.emptyHint(activeTab)}
              </EmptyState>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {rows.map((r) => (
                  <li key={r.id}>
                    <button
                      type="button"
                      onClick={() => setParams({ id: r.id })}
                      className={`w-full text-left grid grid-cols-1 md:grid-cols-[minmax(0,2.2fr)_minmax(0,1.5fr)_minmax(0,1fr)_150px_88px] gap-x-3 gap-y-1 px-4 py-3 cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50 focus:outline-none focus-visible:bg-blue-50 dark:focus-visible:bg-blue-500/10 ${
                        r.id === openId ? 'bg-blue-50/70 dark:bg-blue-500/10' : ''
                      }`}
                    >
                      <span className="min-w-0">
                        <span className="flex items-center gap-2">
                          <span className="text-[13px] font-semibold text-slate-900 dark:text-white truncate">
                            {r.serviceTitle}
                          </span>
                          <UrgencyTag urgency={r.urgency} />
                          {r.photoCount > 0 && (
                            <span className="inline-flex items-center gap-0.5 text-[10.5px] text-slate-400" title={`${r.photoCount} photos`}>
                              <Camera className="w-3 h-3" />
                              {r.photoCount}
                            </span>
                          )}
                        </span>
                        <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          <span className="font-mono">{r.requestNumber}</span>
                          {' · '}
                          {[r.building, r.room && `Room ${r.room}`].filter(Boolean).join(', ') || r.issueSummary}
                        </span>
                      </span>
                      <span className="min-w-0 text-xs text-slate-700 dark:text-slate-200">
                        <span className="block truncate font-medium">{r.organization.displayName}</span>
                        <span className="block truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {r.branchName} · {r.branchPinCode}
                        </span>
                      </span>
                      <span className="min-w-0 text-xs text-slate-600 dark:text-slate-300 truncate md:self-center">
                        {r.requesterName}
                      </span>
                      <span className="md:self-center">
                        <WorkOrderStatusBadge status={r.status} />
                      </span>
                      <span
                        className="text-[11px] text-slate-500 dark:text-slate-400 md:text-right md:self-center whitespace-nowrap"
                        title={new Date(r.createdAt).toLocaleString('en-IN')}
                      >
                        {ago(r.createdAt, now)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {rows.length > 0 && (
              <div className="px-4 py-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span>
                  Showing {rows.length}
                  {listTotal !== null ? ` of ${listTotal}` : ''}
                </span>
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
        </section>
      </div>

      {openId && (
        <WorkOrderDrawer key={openId} id={openId} onClose={() => setParams({ id: null })} onChanged={onChanged} />
      )}
    </div>
  );
}

function RailItem({
  active,
  title,
  subtitle,
  open,
  pending,
  muted,
  onClick,
}: {
  active: boolean;
  title: string;
  subtitle?: string;
  open?: number;
  pending?: number;
  muted?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'true' : undefined}
      className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left cursor-pointer transition-colors ${
        active
          ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
          : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
      }`}
    >
      <span className="min-w-0 flex-1">
        <span className={`block text-xs font-semibold truncate ${muted && !active ? 'opacity-60' : ''}`}>{title}</span>
        {subtitle && (
          <span className={`block text-[10.5px] truncate ${active ? 'opacity-70' : 'text-slate-400'}`}>{subtitle}</span>
        )}
      </span>
      {pending ? (
        <span
          className="flex-shrink-0 w-1.5 h-1.5 rounded-full bg-amber-500"
          title={`${pending} waiting for a technician`}
          aria-label={`${pending} waiting for a technician`}
        />
      ) : null}
      {open !== undefined && (
        <span
          className={`flex-shrink-0 min-w-6 text-center text-[10.5px] font-bold tabular-nums px-1.5 py-0.5 rounded-md ${
            active ? 'bg-white/15 dark:bg-slate-900/10' : open > 0 ? 'bg-slate-100 dark:bg-slate-800' : 'text-slate-400'
          }`}
          title={`${open} open`}
        >
          {open}
        </span>
      )}
    </button>
  );
}

function BranchChip({
  active,
  label,
  hint,
  count,
  muted,
  onClick,
}: {
  active: boolean;
  label: string;
  hint?: string;
  count?: number;
  muted?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      title={hint}
      onClick={onClick}
      className={`flex-shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
        active
          ? 'border-blue-600 bg-blue-600 text-white'
          : `border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-600 ${muted ? 'opacity-60' : ''}`
      }`}
    >
      {label}
      {count !== undefined && (
        <span className={`tabular-nums text-[10.5px] ${active ? 'text-white/80' : 'text-slate-400'}`}>{count}</span>
      )}
    </button>
  );
}

/** Work-order queue by business and branch, configured per screen by `view`. */
export function WorkOrderWorkspace({ view }: { view: WorkspaceView }) {
  return (
    <Suspense fallback={<div className="h-40 flex items-center justify-center text-xs text-slate-400">Loading…</div>}>
      <WorkspaceInner view={view} />
    </Suspense>
  );
}
