'use client';

import { useCallback, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import {
  Briefcase,
  Check,
  CheckCircle2,
  Loader2,
  MapPin,
  Phone,
  Plus,
  Search,
  SearchX,
  Star,
  Trash2,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import {
  b2bAdminApi,
  useAdminMutation,
  useInfiniteList,
  type DedicatedTechnician,
  type OrganizationSummary,
  type TechnicianCandidate,
  type WorkforceMode,
} from '@/lib/b2b-admin';
import { Button, InlineError, LoadMore, Modal } from '@/components/b2b/ui';

/**
 * Workspace for a business's dedicated technicians.
 *
 * Left: every approved technician, fetched 20 at a time as the list scrolls.
 * Typing switches to ranked search (name, mobile, city, PIN; typo tolerant,
 * every word must match). Right: who is assigned now (remove inline), the
 * picked technicians, and the territory they will cover.
 */

const BATCH = 20;
const MAX_PER_ASSIGN = 25;
const PIN = /^\d{6}$/;

type ModeFilter = 'ALL' | WorkforceMode;

export function TechnicianAssignModal({
  org,
  onClose,
  onChanged,
}: {
  org: OrganizationSummary;
  onClose: () => void;
  /** Called after every successful assign/remove so the page reloads the business. */
  onChanged: (message: string) => Promise<void> | void;
}) {
  const [input, setInput] = useState('');
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<ModeFilter>('ALL');
  const [selected, setSelected] = useState<Map<string, TechnicianCandidate>>(() => new Map());
  const [flash, setFlash] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  const onSearchChange = (value: string) => {
    setInput(value);
    if (debounce.current) clearTimeout(debounce.current);
    debounce.current = setTimeout(() => setQuery(value.trim()), 250);
  };
  const clearSearch = () => {
    if (debounce.current) clearTimeout(debounce.current);
    setInput('');
    setQuery('');
    searchRef.current?.focus();
  };

  const list = useInfiniteList<TechnicianCandidate>(
    (cursor, signal) =>
      b2bAdminApi.searchTechnicians(
        {
          q: query,
          cursor,
          limit: BATCH,
          organizationId: org.id,
          mode: mode === 'ALL' ? undefined : mode,
        },
        signal,
      ),
    [query, mode, org.id],
  );

  // Territory: verified, active branch PINs by default.
  const branchPins = useMemo(
    () =>
      Array.from(
        new Set(
          org.branches
            .filter((b) => b.isActive && (b.status ?? 'APPROVED') === 'APPROVED')
            .map((b) => b.pinCode),
        ),
      ).sort(),
    [org.branches],
  );
  const [pins, setPins] = useState<string[]>(branchPins);
  const [pinDraft, setPinDraft] = useState('');
  const [switchToJobBased, setSwitchToJobBased] = useState(true);
  const [reason, setReason] = useState('');

  const picked = Array.from(selected.values());
  const taskBasedPicked = picked.filter((t) => t.workforceMode === 'TASK_BASED');
  const assigned = useMemo(() => org.dedicatedTechnicians ?? [], [org.dedicatedTechnicians]);
  const assignedIds = useMemo(() => new Set(assigned.map((a) => a.technicianId)), [assigned]);

  const toggle = useCallback((t: TechnicianCandidate) => {
    setSelected((prev) => {
      const next = new Map(prev);
      if (next.has(t.id)) next.delete(t.id);
      else if (next.size < MAX_PER_ASSIGN) next.set(t.id, t);
      return next;
    });
  }, []);

  const assign = useAdminMutation(
    () =>
      b2bAdminApi.assignTechnicians(org.id, {
        technicianIds: picked.map((t) => t.id),
        pinCodes: pins,
        switchToJobBased: taskBasedPicked.length > 0 ? switchToJobBased : undefined,
        reason: reason.trim() || undefined,
      }),
    {
      onSuccess: async (r) => {
        const n = r.assigned.length + r.updated.length;
        const msg =
          n === 0
            ? 'Nothing changed: the picked technicians already cover these PINs.'
            : `${n} technician${n === 1 ? '' : 's'} assigned to ${org.displayName}.`;
        setSelected(new Map());
        setReason('');
        setFlash(msg);
        list.reload();
        await onChanged(msg);
      },
    },
  );

  const canAssign =
    picked.length > 0 &&
    pins.length > 0 &&
    (taskBasedPicked.length === 0 || switchToJobBased) &&
    !assign.pending;

  const addPin = () => {
    const p = pinDraft.trim();
    if (!PIN.test(p)) return;
    setPins((prev) => (prev.includes(p) ? prev : [...prev, p].sort()));
    setPinDraft('');
  };

  // Keyboard: "/" focuses search, ↓ from search enters the list, ↑/↓ move, Space/Enter toggles.
  const onModalKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    const typing = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA';
    if (e.key === '/' && !typing) {
      e.preventDefault();
      searchRef.current?.focus();
    }
  };
  const focusRow = (index: number) => {
    const rows = listRef.current?.querySelectorAll<HTMLElement>('[data-row]');
    if (!rows?.length) return;
    rows[Math.max(0, Math.min(rows.length - 1, index))]?.focus();
  };
  const onRowKeyDown = (e: KeyboardEvent<HTMLElement>, index: number) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      focusRow(index + 1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (index === 0) searchRef.current?.focus();
      else focusRow(index - 1);
    }
  };

  const terms = useMemo(() => tokenize(query), [query]);
  const searching = query.length > 0;

  return (
    <Modal
      open
      onClose={onClose}
      size="xl"
      title="Dedicated technicians"
      description={`Only these technicians receive ${org.displayName}'s work orders. Pick one or more, then assign.`}
      bodyClassName="flex-1 min-h-0 flex flex-col"
      footer={
        <>
          <span className="mr-auto text-[11px] text-slate-500 dark:text-slate-400 hidden sm:inline">
            <Kbd>/</Kbd> search · <Kbd>↑</Kbd>
            <Kbd>↓</Kbd> move · <Kbd>Space</Kbd> pick
          </span>
          <Button onClick={onClose}>Done</Button>
          <Button
            variant="primary"
            loading={assign.pending}
            disabled={!canAssign}
            icon={<Plus className="w-3.5 h-3.5" />}
            onClick={() => void assign.mutate()}
          >
            {picked.length > 1 ? `Assign ${picked.length} technicians` : 'Assign technician'}
          </Button>
        </>
      }
    >
      <div
        className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] lg:h-[68vh]"
        onKeyDown={onModalKeyDown}
      >
        {/* ── Directory ── */}
        <section className="flex flex-col min-h-0 border-b lg:border-b-0 lg:border-r border-slate-100 dark:border-slate-800">
          <div className="p-3 space-y-2.5 border-b border-slate-100 dark:border-slate-800">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                ref={searchRef}
                autoFocus
                type="search"
                role="combobox"
                aria-expanded="true"
                aria-controls="technician-results"
                aria-label="Search technicians"
                value={input}
                onChange={(e) => onSearchChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    focusRow(0);
                  } else if (e.key === 'Escape' && input) {
                    e.stopPropagation();
                    clearSearch();
                  } else if (e.key === 'Enter') {
                    if (debounce.current) clearTimeout(debounce.current);
                    setQuery(input.trim());
                  }
                }}
                placeholder="Search by name, mobile number, city or PIN"
                className="w-full h-10 pl-9 pr-16 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 [&::-webkit-search-cancel-button]:hidden"
              />
              <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                {(list.loading || input.trim() !== query) && input && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-400" />
                )}
                {input ? (
                  <button
                    type="button"
                    onClick={clearSearch}
                    aria-label="Clear search"
                    className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <Kbd>/</Kbd>
                )}
              </div>
            </div>
            <div className="flex items-center justify-between gap-2">
              <div role="tablist" aria-label="Work type" className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold">
                {(
                  [
                    ['ALL', 'All'],
                    ['JOB_BASED', 'Job-based'],
                    ['TASK_BASED', 'Task-based'],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    role="tab"
                    aria-selected={mode === value}
                    onClick={() => setMode(value)}
                    className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                      mode === value
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate" aria-live="polite">
                {searching
                  ? list.loading
                    ? 'Searching…'
                    : `${list.items.length}${list.hasMore ? '+' : ''} best match${list.items.length === 1 ? '' : 'es'}`
                  : 'Approved technicians, A to Z'}
              </span>
            </div>
          </div>

          <div
            ref={listRef}
            id="technician-results"
            role="listbox"
            aria-multiselectable="true"
            aria-label="Technicians"
            className="flex-1 min-h-[280px] overflow-y-auto custom-scrollbar p-2"
          >
            {list.error && (
              <div className="p-2 space-y-2">
                <InlineError error={list.error} />
                <Button onClick={list.reload}>Try again</Button>
              </div>
            )}
            {list.loading && <RowSkeletons count={7} />}
            {!list.loading && !list.error && list.items.length === 0 && (
              <EmptyResults searching={searching} query={query} onClear={clearSearch} />
            )}
            {list.items.map((t, i) => {
              const isAssigned = t.assignedHere || assignedIds.has(t.id);
              const isPicked = selected.has(t.id);
              const full = !isPicked && selected.size >= MAX_PER_ASSIGN;
              return (
                <div
                  key={t.id}
                  data-row
                  role="option"
                  aria-selected={isPicked}
                  aria-disabled={isAssigned || full}
                  tabIndex={0}
                  onClick={() => !isAssigned && !full && toggle(t)}
                  onKeyDown={(e) => {
                    if ((e.key === ' ' || e.key === 'Enter') && !isAssigned && !full) {
                      e.preventDefault();
                      toggle(t);
                    } else onRowKeyDown(e, i);
                  }}
                  className={`group flex items-center gap-3 px-2.5 py-2 rounded-xl outline-none transition-colors focus-visible:ring-2 focus-visible:ring-blue-500/50 ${
                    isAssigned
                      ? 'opacity-70 cursor-default'
                      : isPicked
                        ? 'bg-blue-50 dark:bg-blue-500/10 cursor-pointer'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer'
                  }`}
                >
                  <span
                    aria-hidden
                    className={`flex-none grid place-items-center w-4 h-4 rounded border transition-colors ${
                      isAssigned
                        ? 'border-emerald-500 bg-emerald-500 text-white'
                        : isPicked
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : 'border-slate-300 dark:border-slate-600 group-hover:border-blue-400'
                    }`}
                  >
                    {(isPicked || isAssigned) && <Check className="w-3 h-3" strokeWidth={3} />}
                  </span>
                  <Avatar name={t.fullName} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-[13px] font-semibold text-slate-900 dark:text-white truncate">
                        <Highlight text={t.fullName} terms={terms} />
                      </span>
                      {t.rating != null && t.rating > 0 && (
                        <span className="flex-none inline-flex items-center gap-0.5 text-[11px] text-amber-600 dark:text-amber-400">
                          <Star className="w-3 h-3 fill-current" />
                          {t.rating.toFixed(1)}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {t.phone && (
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Phone className="w-3 h-3" />
                          <Highlight text={formatPhone(t.phone)} terms={terms} digits />
                        </span>
                      )}
                      {(t.currentCity || t.pinCode) && (
                        <span className="inline-flex items-center gap-1 min-w-0">
                          <MapPin className="w-3 h-3 flex-none" />
                          <span className="truncate">
                            <Highlight text={[t.currentCity, t.pinCode].filter(Boolean).join(' ')} terms={terms} />
                          </span>
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex-none flex flex-col items-end gap-1">
                    {isAssigned ? (
                      <Tag tone="emerald">Assigned here</Tag>
                    ) : (
                      <Tag tone={t.workforceMode === 'JOB_BASED' ? 'blue' : 'slate'}>
                        {t.workforceMode === 'JOB_BASED' ? 'Job-based' : 'Task-based'}
                      </Tag>
                    )}
                    {t.activeBusinesses > (isAssigned ? 1 : 0) && (
                      <span className="text-[10px] text-slate-400 inline-flex items-center gap-0.5">
                        <Briefcase className="w-2.5 h-2.5" />
                        {isAssigned
                          ? `+${t.activeBusinesses - 1} other business${t.activeBusinesses - 1 === 1 ? '' : 'es'}`
                          : `${t.activeBusinesses} business${t.activeBusinesses === 1 ? '' : 'es'}`}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
            {list.items.length > 0 && list.hasMore && !list.error && (
              <LoadMore onVisible={list.loadMore} itemCount={list.items.length}>
                <RowSkeletons count={2} />
              </LoadMore>
            )}
            {list.items.length > 0 && !list.hasMore && (
              <p className="py-3 text-center text-[11px] text-slate-400">
                {searching ? 'No more matches.' : `That's every approved technician.`}
              </p>
            )}
          </div>
        </section>

        {/* ── Selection & territory ── */}
        <aside className="flex flex-col min-h-0 overflow-y-auto custom-scrollbar bg-slate-50/60 dark:bg-slate-950/30">
          {flash && (
            <div className="m-3 mb-0 flex items-start gap-2 p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-500/10 text-[11px] text-emerald-800 dark:text-emerald-300">
              <CheckCircle2 className="w-3.5 h-3.5 flex-none mt-px" />
              <span className="flex-1">{flash}</span>
              <button type="button" aria-label="Dismiss" onClick={() => setFlash(null)} className="cursor-pointer opacity-70 hover:opacity-100">
                <X className="w-3 h-3" />
              </button>
            </div>
          )}

          <PaneSection
            title={`Assigned now`}
            count={assigned.length}
            empty={
              assigned.length === 0 ? 'Nobody yet. Work orders wait until a technician is assigned.' : null
            }
          >
            <ul className="space-y-1.5">
              {assigned.map((a) => (
                <AssignedRow
                  key={a.id}
                  orgId={org.id}
                  assignment={a}
                  onRemoved={async (msg) => {
                    setFlash(msg);
                    list.reload();
                    await onChanged(msg);
                  }}
                />
              ))}
            </ul>
          </PaneSection>

          <PaneSection
            title="To assign"
            count={picked.length}
            action={
              picked.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setSelected(new Map())}
                  className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                >
                  Clear
                </button>
              ) : null
            }
            empty={picked.length === 0 ? 'Pick technicians from the list.' : null}
          >
            <div className="flex flex-wrap gap-1.5">
              {picked.map((t) => (
                <span
                  key={t.id}
                  className="inline-flex items-center gap-1 pl-2 pr-1 py-0.5 rounded-full bg-blue-600 text-white text-[11px] font-medium max-w-full"
                >
                  <span className="truncate">{t.fullName}</span>
                  <button
                    type="button"
                    onClick={() => toggle(t)}
                    aria-label={`Remove ${t.fullName} from the selection`}
                    className="p-0.5 rounded-full hover:bg-white/20 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
            {selected.size >= MAX_PER_ASSIGN && (
              <p className="mt-1.5 text-[11px] text-amber-700 dark:text-amber-400">
                Up to {MAX_PER_ASSIGN} at a time. Assign these first, then pick more.
              </p>
            )}
          </PaneSection>

          <PaneSection title="Covered PIN codes" count={pins.length}>
            <div className="flex flex-wrap gap-1.5">
              {Array.from(new Set([...branchPins, ...pins]))
                .sort()
                .map((p) => {
                  const on = pins.includes(p);
                  return (
                    <button
                      key={p}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setPins((prev) => (on ? prev.filter((x) => x !== p) : [...prev, p].sort()))}
                      className={`px-2 py-0.5 rounded-full border text-[11px] font-mono tabular-nums cursor-pointer transition-colors ${
                        on
                          ? 'border-blue-600 bg-blue-600/10 text-blue-700 dark:text-blue-300'
                          : 'border-slate-300 dark:border-slate-700 text-slate-400 line-through'
                      }`}
                    >
                      {p}
                    </button>
                  );
                })}
            </div>
            <div className="mt-2 flex gap-1.5">
              <input
                inputMode="numeric"
                maxLength={6}
                value={pinDraft}
                onChange={(e) => setPinDraft(e.target.value.replace(/\D/g, ''))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addPin();
                  }
                }}
                placeholder="Add PIN"
                aria-label="Add a PIN code"
                className="w-24 h-7 px-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
              />
              <Button disabled={!PIN.test(pinDraft)} onClick={addPin}>
                Add
              </Button>
            </div>
            <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              Defaults to the verified branches&apos; PINs. Work orders outside these PINs are not sent
              to the technicians assigned here.
            </p>
            {pins.length === 0 && (
              <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">Keep at least one PIN.</p>
            )}
          </PaneSection>

          {taskBasedPicked.length > 0 && (
            <div className="mx-3 mb-3 p-2.5 rounded-lg border border-amber-300/60 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10">
              <label className="flex items-start gap-2 text-[11px] text-amber-900 dark:text-amber-200 cursor-pointer">
                <input
                  type="checkbox"
                  className="mt-0.5"
                  checked={switchToJobBased}
                  onChange={(e) => setSwitchToJobBased(e.target.checked)}
                />
                <span>
                  Switch {taskBasedPicked.length === 1 ? taskBasedPicked[0].fullName : `${taskBasedPicked.length} task-based technicians`}{' '}
                  to job-based. Required: job-based technicians stop getting retail bookings and nearby
                  leads.
                </span>
              </label>
            </div>
          )}

          <div className="px-3 pb-3">
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Reason <span className="font-normal text-slate-400">(saved to the audit log)</span>
            </label>
            <input
              value={reason}
              maxLength={300}
              onChange={(e) => setReason(e.target.value)}
              className="w-full h-8 px-2.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
            />
          </div>
          {assign.error && (
            <div className="px-3 pb-3">
              <InlineError error={assign.error} />
            </div>
          )}
        </aside>
      </div>
    </Modal>
  );
}

// ── Pieces ─────────────────────────────────────────────────────────────────

function AssignedRow({
  orgId,
  assignment,
  onRemoved,
}: {
  orgId: string;
  assignment: DedicatedTechnician;
  onRemoved: (message: string) => Promise<void>;
}) {
  const t = assignment.technician;
  const name = t?.fullName ?? 'Technician';
  const [confirming, setConfirming] = useState(false);
  const [release, setRelease] = useState(true);
  const [reason, setReason] = useState('');
  const remove = useAdminMutation(
    () =>
      b2bAdminApi.unassignTechnician(orgId, assignment.technicianId, {
        reason: reason.trim() || undefined,
        releaseToTaskBased: release,
      }),
    {
      onSuccess: (r) =>
        onRemoved(
          r.releasedToTaskBased
            ? `${name} removed and returned to task-based work.`
            : `${name} removed.`,
        ),
    },
  );
  return (
    <li className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
      <div className="flex items-center gap-2.5 p-2">
        <Avatar name={name} small />
        <div className="min-w-0 flex-1">
          <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">{name}</div>
          <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
            {[t?.currentCity, `PINs ${assignment.coveredPinCodes.join(', ')}`].filter(Boolean).join(' · ')}
          </div>
        </div>
        {!confirming && (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            aria-label={`Remove ${name}`}
            title="Remove from this business"
            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 cursor-pointer"
          >
            <UserMinus className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
      {confirming && (
        <div className="px-2 pb-2 space-y-2 border-t border-slate-100 dark:border-slate-800 pt-2">
          <label className="flex items-start gap-2 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer">
            <input type="checkbox" className="mt-0.5" checked={release} onChange={(e) => setRelease(e.target.checked)} />
            <span>Return to task-based work if not dedicated to another business.</span>
          </label>
          <input
            value={reason}
            maxLength={300}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason (optional)"
            aria-label={`Reason for removing ${name}`}
            className="w-full h-7 px-2 text-[11px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
          />
          <InlineError error={remove.error} />
          <div className="flex justify-end gap-1.5">
            <Button variant="ghost" onClick={() => setConfirming(false)} disabled={remove.pending}>
              Keep
            </Button>
            <Button
              variant="danger"
              loading={remove.pending}
              icon={<Trash2 className="w-3 h-3" />}
              onClick={() => void remove.mutate()}
            >
              Remove
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}

function PaneSection({
  title,
  count,
  action,
  empty,
  children,
}: {
  title: string;
  count?: number;
  action?: ReactNode;
  empty?: string | null;
  children: ReactNode;
}) {
  return (
    <section className="p-3 border-b border-slate-100 dark:border-slate-800">
      <div className="flex items-center justify-between mb-2">
        <h4 className="text-xs font-bold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5">
          {title}
          {count !== undefined && (
            <span className="min-w-[18px] px-1 h-[18px] grid place-items-center rounded-full bg-slate-200/80 dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
              {count}
            </span>
          )}
        </h4>
        {action}
      </div>
      {empty ? <p className="text-[11px] text-slate-500 dark:text-slate-400">{empty}</p> : children}
    </section>
  );
}

function EmptyResults({ searching, query, onClear }: { searching: boolean; query: string; onClear: () => void }) {
  return (
    <div className="h-full min-h-[240px] grid place-items-center text-center px-6">
      <div>
        <div className="mx-auto mb-2 w-10 h-10 grid place-items-center rounded-full bg-slate-100 dark:bg-slate-800">
          {searching ? <SearchX className="w-5 h-5 text-slate-400" /> : <Users className="w-5 h-5 text-slate-400" />}
        </div>
        <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
          {searching ? `No technician matches “${query}”` : 'No approved technicians yet'}
        </p>
        <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
          {searching
            ? 'Every word must match a name, mobile number, city or PIN. Try fewer words or check the spelling.'
            : 'Technicians appear here once their verification is approved.'}
        </p>
        {searching && (
          <button type="button" onClick={onClear} className="mt-2 text-[11px] font-semibold text-blue-600 dark:text-blue-400 cursor-pointer">
            Clear search
          </button>
        )}
      </div>
    </div>
  );
}

function RowSkeletons({ count }: { count: number }) {
  return (
    <div aria-hidden className="space-y-1">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex items-center gap-3 px-2.5 py-2">
          <div className="w-4 h-4 rounded bg-slate-100 dark:bg-slate-800" />
          <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 animate-pulse" />
          <div className="flex-1 space-y-1.5">
            <div className="h-3 w-2/5 rounded bg-slate-100 dark:bg-slate-800 animate-pulse" />
            <div className="h-2.5 w-3/5 rounded bg-slate-100 dark:bg-slate-800 animate-pulse" />
          </div>
          <div className="h-4 w-16 rounded-full bg-slate-100 dark:bg-slate-800 animate-pulse" />
        </div>
      ))}
    </div>
  );
}

const AVATAR_TONES = [
  'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300',
  'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
  'bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300',
  'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300',
  'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300',
  'bg-cyan-100 text-cyan-700 dark:bg-cyan-500/20 dark:text-cyan-300',
];

export function Avatar({ name, small }: { name: string; small?: boolean }) {
  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join('') || '?';
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return (
    <span
      aria-hidden
      className={`flex-none grid place-items-center rounded-full font-semibold ${AVATAR_TONES[h % AVATAR_TONES.length]} ${
        small ? 'w-7 h-7 text-[10px]' : 'w-8 h-8 text-[11px]'
      }`}
    >
      {initials}
    </span>
  );
}

function Tag({ tone, children }: { tone: 'blue' | 'slate' | 'emerald'; children: ReactNode }) {
  const cls = {
    blue: 'bg-blue-500/10 text-blue-700 dark:text-blue-300',
    slate: 'bg-slate-500/10 text-slate-600 dark:text-slate-300',
    emerald: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  }[tone];
  return <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold whitespace-nowrap ${cls}`}>{children}</span>;
}

function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-grid place-items-center min-w-[18px] h-[18px] px-1 mx-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-sans text-[10px] text-slate-500">
      {children}
    </kbd>
  );
}

// ── Match highlighting ────────────────────────────────────────────────────

function tokenize(q: string): string[] {
  return q
    .toLowerCase()
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 0)
    .slice(0, 6);
}

function formatPhone(phone: string): string {
  const d = phone.replace(/\D/g, '').slice(-10);
  return d.length === 10 ? `${d.slice(0, 5)} ${d.slice(5)}` : phone;
}

/** Bolds every query term inside `text`. `digits` matches numeric terms across spaces. */
function Highlight({ text, terms, digits }: { text: string; terms: string[]; digits?: boolean }) {
  if (!terms.length || !text) return <>{text}</>;
  const marks = new Array<boolean>(text.length).fill(false);
  const lower = text.toLowerCase();
  for (const term of terms) {
    if (digits && /^\d+$/.test(term)) {
      // Map digit positions back to the formatted string (it contains a space).
      const idx: number[] = [];
      for (let i = 0; i < text.length; i++) if (/\d/.test(text[i])) idx.push(i);
      const flat = idx.map((i) => text[i]).join('');
      let from = flat.indexOf(term);
      while (from !== -1) {
        for (let k = from; k < from + term.length; k++) marks[idx[k]] = true;
        from = flat.indexOf(term, from + term.length);
      }
      continue;
    }
    let from = lower.indexOf(term);
    while (from !== -1 && term) {
      for (let k = from; k < from + term.length; k++) marks[k] = true;
      from = lower.indexOf(term, from + term.length);
    }
  }
  const out: ReactNode[] = [];
  let i = 0;
  while (i < text.length) {
    const on = marks[i];
    let j = i;
    while (j < text.length && marks[j] === on) j++;
    const chunk = text.slice(i, j);
    out.push(
      on ? (
        <mark key={i} className="bg-amber-200/70 dark:bg-amber-400/25 text-inherit rounded-sm px-px">
          {chunk}
        </mark>
      ) : (
        chunk
      ),
    );
    i = j;
  }
  return <>{out}</>;
}
