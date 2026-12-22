'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  History,
  Package,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  b2bAdminApi,
  b2bKeys,
  resolveWorkOrderMediaUrl,
  useAdminQuery,
  type WarrantyAuditVisit,
} from '@/lib/b2b-admin';
import { Button, formatDateTime, InlineError } from '@/components/b2b/ui';
import { ISSUE_CAUSE_LABEL } from './WorkOrderJobSection';
import { Skeleton, WorkOrderStatusBadge } from './shared';

const RESOLUTION_LABELS: Record<string, string> = {
  RESOLVED: 'Resolved',
  PARTIALLY_RESOLVED: 'Partially resolved',
  NOT_REPAIRABLE: 'Not repairable',
  REPLACEMENT_RECOMMENDED: 'Replacement recommended',
  NEW_FAULT_NOT_COVERED: 'New fault · not covered',
};

const EVENT_LABELS: Record<string, string> = {
  CREATED: 'Request raised',
  WARRANTY_REOPENED: 'Reopened under 30-day warranty',
  ASSIGNED: 'Technician assigned',
  REASSIGNED: 'Technician reassigned',
  REOPEN_UNAVAILABLE: 'Marked not available',
  RELEASED: 'Released back to queue',
  STARTED: 'Work started (start code verified)',
  DIAGNOSED: 'Diagnosis recorded',
  DIAGNOSIS_UPDATED: 'Diagnosis updated',
  PART_ADDED: 'Spare part added',
  PART_REMOVED: 'Spare part removed',
  NO_PARTS_CONFIRMED: 'No spare parts used',
  COMPLETED: 'Work completed (happy code)',
  NEW_FAULT_CLOSED: 'Closed as new unrelated fault',
  CANCELLED: 'Cancelled',
  INVOICE_ISSUED: 'Tax invoice issued',
  INVOICE_SETTLED: 'Tax invoice settled',
};

/**
 * Full-chain Warranty & Reopen Audit drawer for Mubryx platform admins.
 * Displays Visit #1 (original) through every subsequent reopen, including
 * root-anchored 30-day countdown (never resets), "Not available" handoffs,
 * diagnosis/proof photos, spare parts, day reports, and "New Fault" closures.
 */
export function WarrantyAuditDrawer({
  workOrderId,
  onClose,
  onOpenWorkOrder,
}: {
  workOrderId: string;
  onClose: () => void;
  onOpenWorkOrder?: (id: string) => void;
}) {
  const q = useAdminQuery(
    b2bKeys.workOrderAudit(workOrderId),
    (signal) => b2bAdminApi.getWorkOrderAudit(workOrderId, signal),
    { staleTime: 5_000 },
  );
  const data = q.data;
  const visits = data?.allChainVisits ?? data?.visits ?? [];

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const daysTotal = data?.warrantyDaysTotal ?? 30;
  const daysLeft = data?.warrantyDaysLeft ?? 0;
  const pctRemaining = Math.max(0, Math.min(100, (daysLeft / daysTotal) * 100));

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Warranty reopen audit trail"
    >
      <button
        type="button"
        aria-label="Close audit trail"
        onClick={onClose}
        className="absolute inset-0 bg-slate-950/50 backdrop-blur-[2px] cursor-default"
      />
      <div
        className="relative w-full max-w-[680px] h-full flex flex-col bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl animate-in slide-in-from-right duration-200"
        onKeyDown={(e) => {
          if (e.key === 'Escape' && !lightboxUrl) onClose();
        }}
      >
        {/* Header */}
        <header className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                <History className="w-4 h-4" />
              </span>
              <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">
                Warranty Reopen Audit Trail
              </h2>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              Root request{' '}
              <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                {data?.rootRequestNumber ?? '···'}
              </span>{' '}
              · 30-day warranty strictly anchored to original completion (never resets on reopen).
            </p>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label="Refresh audit"
              onClick={() => void q.refetch()}
              className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${q.refreshing ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              aria-label="Close"
              autoFocus
              onClick={onClose}
              className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Body */}
        <div className="flex-1 overflow-y-auto custom-scrollbar p-5 space-y-4">
          {q.loading ? (
            <div className="space-y-3">
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-36 w-full" />
              <Skeleton className="h-36 w-full" />
            </div>
          ) : q.error && !data ? (
            <div className="space-y-3">
              <InlineError error={q.error} />
              <Button icon={<RefreshCw className="w-3.5 h-3.5" />} onClick={() => void q.refetch()}>
                Retry
              </Button>
            </div>
          ) : (
            <>
              {/* Summary Strip + Fixed 30-Day Progress Bar */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-4 space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <Stat label="Total Visits" value={String(data?.totalChainVisits ?? visits.length)} />
                  <Stat label="Reopens" value={String(data?.totalReopens ?? 0)} tone="text-emerald-700 dark:text-emerald-300" />
                  <Stat
                    label="New Fault Closures"
                    value={String(data?.newFaultCount ?? 0)}
                    tone={(data?.newFaultCount ?? 0) > 0 ? 'text-rose-600 dark:text-rose-400' : undefined}
                  />
                  <Stat label="Tech Handoffs" value={String(data?.totalHandoffs ?? 0)} />
                </div>

                {data?.warrantyExpiresAt && (
                  <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                        {data.warrantyExpired ? (
                          <ShieldAlert className="w-3.5 h-3.5 text-rose-500" />
                        ) : (
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                        )}
                        {data.warrantyExpired
                          ? '30-day warranty window ended'
                          : `${daysLeft} of ${daysTotal} days remaining`}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">
                        Expires {formatDateTime(data.warrantyExpiresAt)}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          data.warrantyExpired ? 'bg-slate-400' : daysLeft <= 5 ? 'bg-amber-500' : 'bg-emerald-500'
                        }`}
                        style={{ width: `${pctRemaining}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Chronological Chain of Visits (newest first for rapid review) */}
              {visits.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 py-10 text-center text-xs text-slate-500">
                  No visits found in this warranty chain.
                </div>
              ) : (
                <div className="space-y-3">
                  {[...visits].reverse().map((visit) => {
                    const defaultOpenId =
                      visits.find((v) => v.isCurrent)?.id ?? visits[visits.length - 1]?.id;
                    const isOpen = (expandedId ?? defaultOpenId) === visit.id;
                    return (
                      <AuditVisitCard
                        key={visit.id}
                        visit={visit}
                        isOpen={isOpen}
                        onToggle={() => setExpandedId(isOpen ? '__none__' : visit.id)}
                        onOpenPhoto={setLightboxUrl}
                        onOpenWorkOrder={
                          onOpenWorkOrder && !visit.isCurrent
                            ? () => {
                                onOpenWorkOrder(visit.id);
                                onClose();
                              }
                            : undefined
                        }
                      />
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Lightbox */}
      {lightboxUrl && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/90 p-6"
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxUrl(null)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- signed URLs */}
          <img
            src={resolveWorkOrderMediaUrl(lightboxUrl)}
            alt=""
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-full object-contain rounded-lg shadow-2xl"
          />
          <button
            type="button"
            aria-label="Close photo"
            onClick={() => setLightboxUrl(null)}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/10 text-white hover:bg-white/20 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div>
      <div className={`text-lg font-extrabold tabular-nums leading-none ${tone ?? 'text-slate-900 dark:text-white'}`}>
        {value}
      </div>
      <div className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 mt-1">{label}</div>
    </div>
  );
}

function AuditVisitCard({
  visit,
  isOpen,
  onToggle,
  onOpenPhoto,
  onOpenWorkOrder,
}: {
  visit: WarrantyAuditVisit;
  isOpen: boolean;
  onToggle: () => void;
  onOpenPhoto: (url: string) => void;
  onOpenWorkOrder?: () => void;
}) {
  const isNewFault = Boolean(visit.isNewFaultClosed || visit.resolution === 'NEW_FAULT_NOT_COVERED');
  const handoffs = visit.timeline.filter((e) => e.type === 'REOPEN_UNAVAILABLE');

  return (
    <div
      className={`rounded-xl border overflow-hidden ${
        isNewFault
          ? 'border-rose-300 dark:border-rose-500/40 bg-white dark:bg-slate-900'
          : visit.isCurrent
            ? 'border-blue-400 dark:border-blue-500/60 bg-white dark:bg-slate-900'
            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
      }`}
    >
      <button
        type="button"
        onClick={onToggle}
        className="w-full text-left p-3.5 flex items-start justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
      >
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center flex-wrap gap-1.5">
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide ${
                visit.isOriginal
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                  : 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
              }`}
            >
              {visit.isOriginal
                ? `Visit #${visit.visitNumber} · Original`
                : `Visit #${visit.visitNumber} · Reopen #${visit.reopenCount ?? visit.visitNumber - 1}`}
            </span>
            {visit.isCurrent && (
              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-500/12 text-blue-700 dark:text-blue-300">
                Viewing
              </span>
            )}
            {isNewFault && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-500/12 text-rose-700 dark:text-rose-300">
                <AlertTriangle className="w-3 h-3" /> New Fault · Not Covered
              </span>
            )}
            <span className="font-mono text-[11px] font-semibold text-slate-500">
              {visit.requestNumber}
            </span>
            <WorkOrderStatusBadge status={visit.status} />
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Technician: <strong className="text-slate-900 dark:text-white">{visit.technicianName}</strong>
            {' · '}
            {visit.completedAt
              ? `Completed ${formatDateTime(visit.completedAt)}`
              : `Raised ${formatDateTime(visit.createdAt)}`}
          </p>
        </div>
        {isOpen ? (
          <ChevronUp className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
        ) : (
          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
        )}
      </button>

      {isOpen && (
        <div className="border-t border-slate-100 dark:border-slate-800 p-4 space-y-3 bg-slate-50/40 dark:bg-slate-950/30">
          {isNewFault && (
            <div className="rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 p-3 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold">Technician closed this visit as a New Fault</div>
                <p className="mt-0.5 text-[11px] leading-relaxed">
                  Unrelated to the original complaint; not covered under the free 30-day warranty.
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <InfoCard
              label={visit.isOriginal ? 'Original issue reported' : 'Warranty reopen reason'}
              text={visit.reopenReason ?? visit.issueSummary}
            />
            <InfoCard
              label={isNewFault ? 'New fault explanation' : 'Resolution & summary'}
              text={
                [
                  visit.resolution ? RESOLUTION_LABELS[visit.resolution] ?? visit.resolution : null,
                  visit.workSummary,
                ]
                  .filter(Boolean)
                  .join(' — ') || 'In progress / no summary yet.'
              }
            />
          </div>

          {visit.diagnosis && (
            <div className="space-y-1.5">
              <div className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500">
                Diagnosis &amp; Photos
              </div>
              <div className="text-xs text-slate-800 dark:text-slate-100">
                <span className="inline-block px-2 py-0.5 rounded bg-blue-500/10 text-blue-700 dark:text-blue-300 font-semibold text-[11px] mr-2">
                  {ISSUE_CAUSE_LABEL[visit.diagnosis.cause] ?? visit.diagnosis.cause}
                </span>
                {visit.diagnosis.notes && (
                  <span className="text-slate-600 dark:text-slate-300">{visit.diagnosis.notes}</span>
                )}
              </div>
              <PhotoStrip photos={visit.photos.diagnosis} onOpen={onOpenPhoto} />
            </div>
          )}

          <div className="space-y-1.5">
            <div className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500 flex items-center gap-1">
              <Package className="w-3 h-3" /> Spare Parts ({visit.parts.length})
            </div>
            {visit.parts.length === 0 ? (
              <p className="text-xs text-slate-500">
                {visit.noPartsUsed ? 'No spare parts used.' : 'None recorded.'}
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {visit.parts.map((pt) => (
                  <div
                    key={pt.id}
                    className="flex items-center gap-2.5 p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                  >
                    {pt.photoUrl ? (
                      <button
                        type="button"
                        onClick={() => onOpenPhoto(pt.photoUrl!)}
                        className="w-9 h-9 rounded overflow-hidden shrink-0 cursor-pointer"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element -- signed URLs */}
                        <img
                          src={resolveWorkOrderMediaUrl(pt.photoUrl)}
                          alt=""
                          className="w-full h-full object-cover"
                        />
                      </button>
                    ) : null}
                    <div className="min-w-0 flex-1 text-[11px]">
                      <div className="font-semibold text-slate-900 dark:text-white truncate">{pt.name}</div>
                      <div className="text-slate-500 truncate">
                        {pt.quantity} {pt.unit}
                        {pt.partCode ? ` · ${pt.partCode}` : ''}
                        {pt.status === 'PENDING_VERIFICATION' ? ' · Needs check' : ''}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {visit.photos.completion.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500 flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" /> Working Proof Photos
              </div>
              <PhotoStrip photos={visit.photos.completion} onOpen={onOpenPhoto} />
            </div>
          )}

          {handoffs.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[10.5px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-300">
                Technician Handoffs (Not Available)
              </div>
              {handoffs.map((h) => (
                <div
                  key={h.id}
                  className="text-xs rounded-lg border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 px-3 py-2"
                >
                  <span className="font-semibold text-amber-900 dark:text-amber-200">{h.actorName}</span>
                  <span className="text-amber-800 dark:text-amber-300"> — {h.note || 'No reason given'}</span>
                </div>
              ))}
            </div>
          )}

          {visit.dayReports.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500">
                Day Reports ({visit.dayReports.length})
              </div>
              <div className="space-y-1.5">
                {visit.dayReports.map((r) => (
                  <div
                    key={r.id}
                    className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2 text-[10.5px] text-slate-500">
                      <span className="font-bold text-slate-700 dark:text-slate-200">{r.workDate}</span>
                      <span>{r.technicianName}</span>
                      {r.status !== 'SUBMITTED' && (
                        <span
                          className={`px-1.5 py-px rounded font-bold ${
                            r.status === 'MISSED'
                              ? 'bg-red-500/10 text-red-700 dark:text-red-300'
                              : 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {r.status}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-slate-700 dark:text-slate-200 whitespace-pre-wrap">
                      {r.status === 'MISSED' ? 'Report not filed for this day.' : r.note}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {visit.timeline.length > 0 && (
            <div className="space-y-1">
              <div className="text-[10.5px] font-bold uppercase tracking-wide text-slate-500">
                Activity Timeline ({visit.timeline.length})
              </div>
              <ul className="divide-y divide-slate-200/60 dark:divide-slate-800 text-[11px]">
                {visit.timeline.map((ev) => (
                  <li key={ev.id} className="py-1.5 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-semibold text-slate-800 dark:text-slate-100">
                        {EVENT_LABELS[ev.type] ?? ev.type}
                      </span>
                      <span className="text-slate-500"> · {ev.actorName}</span>
                      {ev.note && <p className="text-slate-600 dark:text-slate-300">{ev.note}</p>}
                    </div>
                    <span className="text-[10px] text-slate-400 shrink-0">
                      {formatDateTime(ev.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {onOpenWorkOrder && (
            <div className="pt-1 flex justify-end">
              <Button icon={<ArrowRight className="w-3.5 h-3.5" />} onClick={onOpenWorkOrder}>
                Open {visit.requestNumber}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function InfoCard({ label, text }: { label: string; text: string }) {
  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5">
      <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400 mb-1">{label}</div>
      <p className="text-slate-800 dark:text-slate-100 whitespace-pre-wrap break-words leading-relaxed">{text}</p>
    </div>
  );
}

function PhotoStrip({
  photos,
  onOpen,
}: {
  photos: Array<{ id: string; url: string }>;
  onOpen: (url: string) => void;
}) {
  if (!photos.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5 mt-1">
      {photos.map((ph) => (
        <button
          key={ph.id}
          type="button"
          onClick={() => onOpen(ph.url)}
          className="w-14 h-14 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 cursor-pointer"
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- signed URLs */}
          <img src={resolveWorkOrderMediaUrl(ph.url)} alt="" className="w-full h-full object-cover" />
        </button>
      ))}
    </div>
  );
}
