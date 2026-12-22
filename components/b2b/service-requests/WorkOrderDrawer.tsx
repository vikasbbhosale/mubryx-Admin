'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Clock3,
  History,
  ImageOff,
  Lock,
  MapPin,
  MessageSquare,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  ShieldCheck,
  UserCog,
  UserRound,
  X,
  XCircle,
} from 'lucide-react';
import {
  AdminApiError,
  b2bAdminApi,
  b2bKeys,
  resolveWorkOrderMediaUrl,
  useAdminQuery,
  type WorkOrderDetail,
  type WorkOrderEvent,
  type WorkOrderUrgency,
} from '@/lib/b2b-admin';
import { queryClient } from '@/lib/query-client';
import { Button, formatDateTime, InlineError, Modal, TextArea } from '@/components/b2b/ui';
import {
  ago,
  EmptyState,
  NewFaultBadge,
  Skeleton,
  STATUS_META,
  URGENCY_META,
  useNow,
  WarrantyBadge,
  WorkOrderStatusBadge,
} from './shared';
import { AssignTechnicianModal } from './AssignTechnicianModal';
import { WorkOrderJobSection } from './WorkOrderJobSection';
import { WarrantyAuditDrawer } from './WarrantyAuditDrawer';

type ReasonAction = 'hold' | 'resume' | 'cancel';

const REASON_COPY: Record<ReasonAction, { title: string; description: string; cta: string; placeholder: string }> = {
  hold: {
    title: 'Put request on hold',
    description: 'The business sees that the request is on hold, with your reason.',
    cta: 'Put on hold',
    placeholder: 'e.g. Waiting for the business to confirm site access',
  },
  resume: {
    title: 'Resume request',
    description: 'The request goes back to waiting for a technician.',
    cta: 'Resume',
    placeholder: 'e.g. Site access confirmed by the coordinator',
  },
  cancel: {
    title: 'Cancel request',
    description: 'The business is told it was cancelled by Mubryx, with your reason. This cannot be undone.',
    cta: 'Cancel request',
    placeholder: 'e.g. Duplicate of an earlier request',
  },
};

function eventTitle(e: WorkOrderEvent): string {
  switch (e.type) {
    case 'CREATED':
      return 'Request raised';
    case 'WARRANTY_REOPENED':
      return 'Reopened under 30-day warranty';
    case 'REOPEN_UNAVAILABLE':
      return 'Technician marked not available';
    case 'NEW_FAULT_CLOSED':
      return 'Closed as new unrelated fault';
    case 'CANCELLED':
      return 'Cancelled';
    case 'ON_HOLD':
      return 'Put on hold';
    case 'RESUMED':
      return 'Resumed';
    case 'URGENCY_CHANGED':
      return 'Urgency changed';
    case 'INTERNAL_NOTE':
      return 'Internal note';
    case 'MESSAGE':
      return 'Message to business';
    case 'ASSIGNED':
      return 'Technician assigned';
    case 'REASSIGNED':
      return 'Technician changed';
    case 'RELEASED':
      return 'Technician released the job';
    case 'UNASSIGNED':
      return 'Technician removed';
    case 'STARTED':
      return 'Work started (start code verified)';
    case 'DIAGNOSED':
      return 'Diagnosis recorded';
    case 'PART_ADDED':
      return 'Spare part added';
    case 'PART_REMOVED':
      return 'Spare part removed';
    case 'NO_PARTS_CONFIRMED':
      return 'No spare parts used';
    case 'REMARK':
      return 'Day report';
    case 'REMARK_EDITED':
      return 'Day report corrected';
    case 'REMARK_LATE':
      return 'Missed day report filed late';
    case 'REMARK_MISSED':
      return 'Day report missed';
    case 'DIAGNOSIS_UPDATED':
      return 'Diagnosis changed';
    case 'NO_PARTS_CLEARED':
      return 'No-parts note withdrawn';
    case 'COMPLETED':
      return 'Completed (happy code verified)';
    case 'START_CODE_REGENERATED':
      return 'New start code issued';
    case 'HAPPY_CODE_REGENERATED':
      return 'New happy code issued';
    case 'INVOICE_ISSUED':
      return 'Tax invoice issued';
    case 'INVOICE_SETTLED':
      return 'Tax invoice settled';
    default:
      return e.toStatus ? STATUS_META[e.toStatus]?.label ?? e.type : e.type;
  }
}

function conflictMessage(err: unknown): string {
  const e = err as AdminApiError;
  if (e?.code === 'VERSION_CONFLICT') {
    return 'Someone updated this request a moment ago. The latest version is shown; review it and try again.';
  }
  if (e?.code === 'INVALID_TRANSITION' || e?.code === 'ALREADY_CANCELLED') {
    return `${e.message} The latest version is shown.`;
  }
  return e?.message || 'Something went wrong. Try again.';
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[110px_1fr] gap-3 py-1.5">
      <dt className="text-[11px] text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="text-xs text-slate-800 dark:text-slate-100 min-w-0 break-words">{children}</dd>
    </div>
  );
}

function Section({
  icon,
  title,
  children,
  aside,
}: {
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
  aside?: React.ReactNode;
}) {
  return (
    <section className="px-5 py-4 border-b border-slate-100 dark:border-slate-800">
      <div className="flex items-center justify-between mb-2">
        <h3 className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
          <span className="text-slate-400">{icon}</span>
          {title}
        </h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

/**
 * Slide-over with everything about one service request: what was asked,
 * photos, where, who raised it, the full timeline (internal notes included)
 * and the actions an operator can take. Every write sends the version the
 * operator was looking at; if the request changed meanwhile the server
 * refuses and the latest version is loaded instead.
 */
export function WorkOrderDrawer({
  id,
  onClose,
  onChanged,
  onSelectWorkOrder,
}: {
  id: string;
  onClose: () => void;
  onChanged: (next: WorkOrderDetail) => void;
  onSelectWorkOrder?: (nextId: string) => void;
}) {
  const now = useNow(30_000);
  const q = useAdminQuery(b2bKeys.workOrder(id), (signal) => b2bAdminApi.getWorkOrder(id, signal), {
    staleTime: 5_000,
  });
  const wo = q.data;

  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [reasonFor, setReasonFor] = useState<ReasonAction | null>(null);
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [noteVisible, setNoteVisible] = useState(false);
  const [photo, setPhoto] = useState<number | null>(null);
  const [broken, setBroken] = useState<Record<string, true>>({});
  const [assigning, setAssigning] = useState(false);
  const [auditOpen, setAuditOpen] = useState(false);

  const perform = async (kind: string, call: () => Promise<WorkOrderDetail>): Promise<boolean> => {
    setBusy(kind);
    setActionError(null);
    try {
      const next = await call();
      queryClient.setCache(b2bKeys.workOrder(next.id), next);
      onChanged(next);
      return true;
    } catch (err) {
      const status = (err as AdminApiError)?.status;
      if (status === 409 || status === 404) void q.refetch();
      setActionError(conflictMessage(err));
      return false;
    } finally {
      setBusy(null);
    }
  };

  const submitReason = async () => {
    if (!wo || !reasonFor) return;
    const text = reason.trim();
    if (text.length < 3) return;
    const ok = await perform(reasonFor, () =>
      b2bAdminApi.workOrderAction(wo.id, reasonFor, { reason: text, expectedVersion: wo.version }),
    );
    if (ok) {
      setReasonFor(null);
      setReason('');
    }
  };

  const changeUrgency = (urgency: WorkOrderUrgency) => {
    if (!wo || urgency === wo.urgency || busy) return;
    void perform('urgency', () =>
      b2bAdminApi.setWorkOrderUrgency(wo.id, { urgency, expectedVersion: wo.version }),
    );
  };

  const submitNote = async () => {
    if (!wo || !note.trim()) return;
    const ok = await perform('note', () =>
      b2bAdminApi.addWorkOrderNote(wo.id, { note: note.trim(), internal: !noteVisible }),
    );
    if (ok) {
      setNote('');
      setNoteVisible(false);
    }
  };

  const photos = wo?.attachments ?? [];
  const current = photo === null ? null : photos[photo];
  const actions = wo?.allowedActions;

  return (
    <div className="fixed inset-0 z-40 flex justify-end" role="dialog" aria-modal="true" aria-label="Service request">
      <button
        type="button"
        aria-label="Close details"
        onClick={onClose}
        className="absolute inset-0 bg-slate-950/40 backdrop-blur-[2px] cursor-default"
      />
      <div
        className="relative w-full max-w-[560px] h-full flex flex-col bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl animate-in slide-in-from-right duration-200"
        onKeyDown={(e) => {
          if (e.key === 'Escape' && !reasonFor && photo === null && !assigning && !auditOpen) onClose();
        }}
      >
        {/* Header */}
        <header className="flex items-start gap-3 px-5 pt-4 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {wo?.requestNumber ?? '···'}
              </span>
              {wo && <WorkOrderStatusBadge status={wo.status} />}
              {wo?.isWarrantyReopen && (
                <WarrantyBadge reopenCount={wo.warranty?.reopenCount} freeLabel />
              )}
              {wo?.resolution === 'NEW_FAULT_NOT_COVERED' && <NewFaultBadge />}
            </div>
            <h2 className="mt-1 text-base font-bold text-slate-900 dark:text-white leading-snug truncate">
              {wo ? wo.serviceTitle : <Skeleton className="h-5 w-56" />}
            </h2>
            {wo && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {wo.serviceCategory} · raised {ago(wo.createdAt, now)} ({formatDateTime(wo.createdAt)})
              </p>
            )}
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Refresh"
              onClick={() => void q.refetch()}
              className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${q.refreshing ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              aria-label="Close"
              autoFocus
              onClick={onClose}
              className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Actions */}
        {wo && actions && (
          <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              {actions.hold && (
                <Button
                  icon={<PauseCircle className="w-3.5 h-3.5" />}
                  disabled={Boolean(busy)}
                  onClick={() => setReasonFor('hold')}
                >
                  Put on hold
                </Button>
              )}
              {actions.resume && (
                <Button
                  variant="primary"
                  icon={<PlayCircle className="w-3.5 h-3.5" />}
                  disabled={Boolean(busy)}
                  onClick={() => setReasonFor('resume')}
                >
                  Resume
                </Button>
              )}
              {actions.cancel && (
                <Button
                  icon={<XCircle className="w-3.5 h-3.5 text-rose-500" />}
                  disabled={Boolean(busy)}
                  onClick={() => setReasonFor('cancel')}
                >
                  Cancel request
                </Button>
              )}
              {actions.assign && (
                <Button
                  icon={<UserCog className="w-3.5 h-3.5" />}
                  disabled={Boolean(busy)}
                  onClick={() => {
                    setActionError(null);
                    setAssigning(true);
                  }}
                >
                  {wo.job?.technician ? 'Reassign technician' : 'Assign technician'}
                </Button>
              )}
              {actions.urgency && (
                <div
                  role="radiogroup"
                  aria-label="Urgency"
                  className="ml-auto inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5"
                >
                  {(['NORMAL', 'HIGH', 'URGENT'] as WorkOrderUrgency[]).map((u) => {
                    const active = wo.urgency === u;
                    return (
                      <button
                        key={u}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        disabled={Boolean(busy)}
                        onClick={() => changeUrgency(u)}
                        className={`px-2.5 py-1 text-[11px] font-semibold rounded-md cursor-pointer disabled:cursor-not-allowed transition-colors ${
                          active
                            ? u === 'NORMAL'
                              ? 'bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900'
                              : u === 'HIGH'
                                ? 'bg-orange-500 text-white'
                                : 'bg-rose-600 text-white'
                            : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                        }`}
                      >
                        {URGENCY_META[u].label}
                      </button>
                    );
                  })}
                </div>
              )}
              {!actions.hold && !actions.resume && !actions.cancel && !actions.urgency && !actions.assign && (
                <div className="flex flex-wrap items-center justify-between gap-2 w-full">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {wo.invoice
                      ? `Invoice ${wo.invoice.invoiceNumber} (${wo.invoice.status}) · ₹${(wo.invoice.totalPaise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
                      : `This request is ${STATUS_META[wo.status].label.toLowerCase()}; only notes can be added.`}
                  </p>
                  {wo.status === 'VERIFIED' && !wo.invoice && (
                    <a
                      href={`/b2b-billing?org=${encodeURIComponent(wo.organization.id)}&branch=${encodeURIComponent(wo.branch.id)}&stage=BILL_PENDING&workOrder=${encodeURIComponent(wo.id)}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-blue-600 text-white hover:bg-blue-700 transition-colors"
                    >
                      Verify &amp; Issue Bill
                    </a>
                  )}
                  {wo.invoice && (
                    <a
                      href={b2bAdminApi.invoicePdfUrl(wo.invoice.id)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                    >
                      Download Invoice PDF
                    </a>
                  )}
                </div>
              )}
            </div>
            {actionError && !reasonFor && <InlineError error={actionError} />}
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto custom-scrollbar">
          {q.error && !wo ? (
            <div className="p-5 space-y-3">
              <InlineError error={q.error} />
              <Button icon={<RefreshCw className="w-3.5 h-3.5" />} onClick={() => void q.refetch()}>
                Try again
              </Button>
            </div>
          ) : !wo ? (
            <div className="p-5 space-y-3">
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-40 w-full" />
            </div>
          ) : (
            <>
              {(wo.isWarrantyReopen || (wo.chainVisitCount ?? 1) > 1) && (
                <div className="px-5 py-3.5 border-b border-emerald-200/70 dark:border-emerald-500/20 bg-emerald-50/70 dark:bg-emerald-500/10 space-y-2">
                  <div className="flex items-start justify-between gap-2 flex-wrap">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-900 dark:text-emerald-200">
                        <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>
                          {wo.isWarrantyReopen
                            ? `30-Day Free Warranty Reopen #${wo.warranty?.reopenCount ?? 1}`
                            : `Has ${(wo.chainVisitCount ?? 1) - 1} Warranty Reopen${(wo.chainVisitCount ?? 1) > 2 ? 's' : ''}`}
                        </span>
                      </div>
                      <p className="text-[11px] text-emerald-800 dark:text-emerald-300 mt-0.5">
                        {wo.warranty?.warrantyExpired
                          ? '30-day warranty window ended (anchored to original visit).'
                          : typeof wo.warranty?.warrantyDaysLeft === 'number'
                            ? `${wo.warranty.warrantyDaysLeft} of 30 days remaining · anchored to original visit (never resets).`
                            : '30-day warranty anchored strictly to original visit.'}
                      </p>
                      {wo.warranty?.reopenReason && (
                        <p className="text-[11px] text-slate-800 dark:text-slate-100 mt-1">
                          <span className="font-semibold">Reopen reason:</span> {wo.warranty.reopenReason}
                        </p>
                      )}
                      {wo.reopenedFromRequestNumber && (
                        <p className="text-[10.5px] text-slate-600 dark:text-slate-300 mt-0.5">
                          Parent request: <span className="font-mono font-semibold">{wo.reopenedFromRequestNumber}</span>
                        </p>
                      )}
                    </div>
                    <Button
                      variant="secondary"
                      icon={<History className="w-3.5 h-3.5" />}
                      onClick={() => setAuditOpen(true)}
                    >
                      View Full Audit ({wo.chainVisitCount ?? 1})
                    </Button>
                  </div>
                  {(wo.transferHistory?.length ?? 0) > 0 && (
                    <div className="pt-2 border-t border-emerald-200/70 dark:border-emerald-500/20 space-y-1">
                      <div className="text-[10px] font-bold uppercase tracking-wide text-amber-800 dark:text-amber-300">
                        Not Available Handoffs
                      </div>
                      {wo.transferHistory!.map((tr) => (
                        <p key={tr.id} className="text-[11px] text-amber-900 dark:text-amber-200">
                          <strong>{tr.technicianName}</strong> — {tr.reason}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <Section icon={<MessageSquare className="w-3.5 h-3.5" />} title="Reported issue">
                <p className="text-[13px] leading-relaxed text-slate-800 dark:text-slate-100 whitespace-pre-wrap break-words">
                  {wo.issueSummary}
                </p>
                {wo.status === 'ON_HOLD' && wo.holdReasonSummary && (
                  <p className="mt-2 text-[11px] rounded-md px-2.5 py-1.5 bg-violet-500/10 text-violet-800 dark:text-violet-300">
                    On hold: {wo.holdReasonSummary}
                  </p>
                )}
                {wo.status === 'CANCELLED' && wo.cancelReason && (
                  <p className="mt-2 text-[11px] rounded-md px-2.5 py-1.5 bg-slate-500/10 text-slate-700 dark:text-slate-300">
                    Cancelled {wo.cancelledAt ? ago(wo.cancelledAt, now) : ''}: {wo.cancelReason}
                  </p>
                )}
                {photos.length > 0 && (
                  <div className="mt-3 grid grid-cols-4 sm:grid-cols-6 gap-2">
                    {photos.map((p, idx) => {
                      const src = resolveWorkOrderMediaUrl(p.url);
                      const isBroken = !src || broken[p.url];
                      return (
                        <button
                          key={p.id}
                          type="button"
                          aria-label={isBroken ? 'Reload photos' : `Open photo ${idx + 1}`}
                          onClick={() => {
                            if (isBroken) {
                              setBroken({});
                              void q.refetch();
                            } else {
                              setPhoto(idx);
                            }
                          }}
                          className="relative aspect-square rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                        >
                          {isBroken ? (
                            <span className="absolute inset-0 flex flex-col items-center justify-center gap-0.5 text-slate-400">
                              <ImageOff className="w-4 h-4" />
                              <span className="text-[9px] font-semibold">Reload</span>
                            </span>
                          ) : (
                            // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URLs, not optimizable
                            <img
                              src={src}
                              alt=""
                              loading="lazy"
                              onError={() => setBroken((b) => ({ ...b, [p.url]: true }))}
                              className="w-full h-full object-cover"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </Section>

              {wo.job && (
                <WorkOrderJobSection
                  job={wo.job}
                  onDecidePart={(partId, input) =>
                    perform(`part:${partId}`, () => b2bAdminApi.decideWorkOrderPart(wo.id, partId, input))
                  }
                />
              )}

              <Section icon={<MapPin className="w-3.5 h-3.5" />} title="Where">
                <dl>
                  <Row label="Business">
                    <Link
                      href={`/businesses/${wo.organization.id}`}
                      className="inline-flex items-center gap-0.5 font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      {wo.organization.displayName}
                      <ArrowUpRight className="w-3 h-3" />
                    </Link>
                    <span className="ml-1.5 font-mono text-[10.5px] text-slate-400">{wo.organization.internalCode}</span>
                  </Row>
                  <Row label="Branch">
                    <span className="font-semibold">{wo.branchName}</span>
                    {wo.branchCode && <span className="ml-1.5 font-mono text-[10.5px] text-slate-400">{wo.branchCode}</span>}
                    {(!wo.branch.isActive || wo.branch.status !== 'APPROVED') && (
                      <span className="ml-1.5 text-[10.5px] font-semibold text-amber-600">
                        {wo.branch.isActive ? 'not verified' : 'inactive'}
                      </span>
                    )}
                  </Row>
                  <Row label="Address">
                    {wo.branchAddress} · PIN {wo.branchPinCode}
                  </Row>
                  {(wo.building || wo.floor || wo.room) && (
                    <Row label="Location">
                      {[wo.building, wo.floor && `Floor ${wo.floor}`, wo.room && `Room ${wo.room}`]
                        .filter(Boolean)
                        .join(' · ')}
                    </Row>
                  )}
                  {wo.assetRef && <Row label="Asset">{wo.assetRef}</Row>}
                  {wo.preferredWindow && <Row label="Preferred visit">{wo.preferredWindow}</Row>}
                  {wo.contactAvailability && <Row label="Availability">{wo.contactAvailability}</Row>}
                  {wo.notes && <Row label="Notes">{wo.notes}</Row>}
                </dl>
              </Section>

              <Section icon={<UserRound className="w-3.5 h-3.5" />} title="Raised by">
                <dl>
                  <Row label="Name">
                    <span className="font-semibold">{wo.requester.fullName}</span>
                    {wo.requester.status !== 'ACTIVE' && (
                      <span className="ml-1.5 text-[10.5px] font-semibold text-amber-600">
                        {wo.requester.status.toLowerCase()}
                      </span>
                    )}
                  </Row>
                  {wo.requester.designation && <Row label="Designation">{wo.requester.designation}</Row>}
                  {wo.requester.roles?.length > 0 && (
                    <Row label="Roles">{wo.requester.roles.map((r) => r.toLowerCase()).join(', ')}</Row>
                  )}
                  {wo.requester.email && <Row label="Email">{wo.requester.email}</Row>}
                  {wo.requester.phoneMasked && <Row label="Phone">{wo.requester.phoneMasked}</Row>}
                </dl>
              </Section>

              <Section
                icon={<Clock3 className="w-3.5 h-3.5" />}
                title="Timeline"
                aside={<span className="text-[10.5px] text-slate-400">{wo.timeline.length} events</span>}
              >
                {wo.timeline.length === 0 ? (
                  <EmptyState icon={<Clock3 className="w-4 h-4" />} title="No activity yet" />
                ) : (
                  <ol className="relative ml-1.5 border-l border-slate-200 dark:border-slate-700">
                    {[...wo.timeline].reverse().map((e) => (
                      <li key={e.id} className="relative pl-4 pb-3.5 last:pb-0">
                        <span
                          aria-hidden
                          className={`absolute -left-[5px] top-1 w-2.5 h-2.5 rounded-full ring-2 ring-white dark:ring-slate-900 ${
                            e.internal
                              ? 'bg-slate-400'
                              : e.toStatus
                                ? STATUS_META[e.toStatus]?.dot ?? 'bg-slate-400'
                                : 'bg-blue-500'
                          }`}
                        />
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-semibold text-slate-900 dark:text-white">{eventTitle(e)}</span>
                          {e.internal && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-slate-500 bg-slate-100 dark:bg-slate-800 px-1.5 py-px rounded">
                              <Lock className="w-2.5 h-2.5" /> Internal
                            </span>
                          )}
                        </div>
                        <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
                          {e.actorName || (e.actorType === 'SYSTEM' ? 'System' : e.actorType === 'ADMIN' ? 'Mubryx admin' : e.actorType === 'TECHNICIAN' ? 'Technician' : 'Member')}
                          {' · '}
                          <time dateTime={e.createdAt} title={formatDateTime(e.createdAt)}>
                            {ago(e.createdAt, now)}
                          </time>
                        </p>
                        {e.note && (
                          <p className="mt-1 text-xs text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800/60 rounded-md px-2.5 py-1.5 whitespace-pre-wrap break-words">
                            {e.note}
                          </p>
                        )}
                      </li>
                    ))}
                  </ol>
                )}
              </Section>
            </>
          )}
        </div>

        {/* Note composer */}
        {wo && (
          <form
            className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 space-y-2"
            onSubmit={(e) => {
              e.preventDefault();
              void submitNote();
            }}
          >
            <TextArea
              rows={2}
              maxLength={1000}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={noteVisible ? 'Message the business…' : 'Add an internal note for the team…'}
              aria-label="Note"
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  void submitNote();
                }
              }}
            />
            <div className="flex items-center justify-between gap-2">
              <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={noteVisible}
                  onChange={(e) => setNoteVisible(e.target.checked)}
                  className="accent-blue-600"
                />
                Visible to the business
              </label>
              <Button
                type="submit"
                variant="primary"
                loading={busy === 'note'}
                disabled={!note.trim() || Boolean(busy && busy !== 'note')}
              >
                {noteVisible ? 'Send message' : 'Add note'}
              </Button>
            </div>
          </form>
        )}
      </div>

      {/* Reason prompt for hold / resume / cancel */}
      {wo && reasonFor && (
        <Modal
          open
          title={REASON_COPY[reasonFor].title}
          description={REASON_COPY[reasonFor].description}
          onClose={() => {
            if (busy) return;
            setReasonFor(null);
            setActionError(null);
          }}
          footer={
            <>
              <Button
                disabled={Boolean(busy)}
                onClick={() => {
                  setReasonFor(null);
                  setActionError(null);
                }}
              >
                Back
              </Button>
              <Button
                variant={reasonFor === 'cancel' ? 'danger' : 'primary'}
                loading={busy === reasonFor}
                disabled={reason.trim().length < 3}
                onClick={() => void submitReason()}
              >
                {REASON_COPY[reasonFor].cta}
              </Button>
            </>
          }
        >
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {wo.requestNumber} · {wo.serviceTitle} · {wo.organization.displayName}, {wo.branchName}
          </div>
          <TextArea
            rows={3}
            autoFocus
            maxLength={300}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={REASON_COPY[reasonFor].placeholder}
            aria-label="Reason"
          />
          <p className="text-[10.5px] text-slate-400">At least 3 characters. Recorded in the audit log.</p>
          {actionError && <InlineError error={actionError} />}
        </Modal>
      )}

      {/* Photo viewer */}
      {current && photo !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-6"
          role="dialog"
          aria-modal="true"
          aria-label={`Photo ${photo + 1} of ${photos.length}`}
          tabIndex={-1}
          ref={(el) => el?.focus()}
          onClick={() => setPhoto(null)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setPhoto(null);
            if (e.key === 'ArrowRight' && photo < photos.length - 1) setPhoto(photo + 1);
            if (e.key === 'ArrowLeft' && photo > 0) setPhoto(photo - 1);
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URLs, not optimizable */}
          <img
            src={resolveWorkOrderMediaUrl(current.url)}
            alt={`Photo ${photo + 1} of ${photos.length}`}
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-full object-contain rounded-lg shadow-2xl"
          />
          <button
            type="button"
            aria-label="Close photo"
            onClick={() => setPhoto(null)}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/10 text-white hover:bg-white/20 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          {photos.length > 1 && (
            <>
              <button
                type="button"
                aria-label="Previous photo"
                disabled={photo === 0}
                onClick={(e) => {
                  e.stopPropagation();
                  setPhoto(photo - 1);
                }}
                className="absolute left-4 p-2 rounded-full bg-white/10 text-white hover:bg-white/20 disabled:opacity-30 cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                aria-label="Next photo"
                disabled={photo === photos.length - 1}
                onClick={(e) => {
                  e.stopPropagation();
                  setPhoto(photo + 1);
                }}
                className="absolute right-4 p-2 rounded-full bg-white/10 text-white hover:bg-white/20 disabled:opacity-30 cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
              <span className="absolute bottom-4 text-xs font-semibold text-white/80">
                {photo + 1} / {photos.length}
              </span>
            </>
          )}
        </div>
      )}

      {assigning && wo && (
        <AssignTechnicianModal
          wo={wo}
          onClose={() => setAssigning(false)}
          onAssigned={(next) => {
            queryClient.setCache(b2bKeys.workOrder(next.id), next);
            onChanged(next);
            setAssigning(false);
          }}
        />
      )}

      {auditOpen && wo && (
        <WarrantyAuditDrawer
          workOrderId={wo.id}
          onClose={() => setAuditOpen(false)}
          onOpenWorkOrder={onSelectWorkOrder}
        />
      )}
    </div>
  );
}
