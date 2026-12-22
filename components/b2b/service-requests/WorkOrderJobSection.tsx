'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Circle,
  ClipboardList,
  KeyRound,
  MapPin,
  Package,
  ShieldAlert,
  Stethoscope,
  Wrench,
  X,
} from 'lucide-react';
import {
  resolveWorkOrderMediaUrl,
  type WorkOrderJob,
  type WorkOrderJobPhoto,
} from '@/lib/b2b-admin';
import { formatDateTime } from '@/components/b2b/ui';

export const ISSUE_CAUSE_LABEL: Record<string, string> = {
  TECHNICAL_FAULT: 'Technical fault',
  WEAR_AND_TEAR: 'Wear and tear',
  RAT_BITE: 'Rat bite',
  PHYSICAL_DAMAGE: 'Physical damage',
  WATER_DAMAGE: 'Water damage',
  ELECTRICAL_SURGE: 'Power surge',
  INSTALLATION_DEFECT: 'Installation defect',
  USAGE_ERROR: 'Wrong usage',
  NO_FAULT_FOUND: 'No fault found',
  OTHER: 'Other',
};
const DAMAGE = new Set(['RAT_BITE', 'PHYSICAL_DAMAGE', 'WATER_DAMAGE', 'ELECTRICAL_SURGE', 'USAGE_ERROR']);
const PROGRESS_LABEL: Record<string, string> = {
  ON_TRACK: 'On track',
  NEEDS_MORE_TIME: 'More work left',
  WAITING_FOR_PARTS: 'Waiting for parts',
  WAITING_FOR_ACCESS: 'Waiting for access',
  WAITING_FOR_APPROVAL: 'Waiting for business approval',
  NEEDS_REVISIT: 'Needs revisit',
  NOT_VISITED: 'Could not visit',
  WORK_DONE: 'Work done',
  OTHER: 'Other',
};
const FLAG_TONE: Record<string, string> = {
  high: 'bg-red-500/10 text-red-700 dark:text-red-300',
  medium: 'bg-amber-500/10 text-amber-700 dark:text-amber-300',
  low: 'bg-slate-500/10 text-slate-600 dark:text-slate-300',
};
const FAR_METERS = 1000;
const meters = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`);
const RESOLUTION_LABEL: Record<string, string> = {
  RESOLVED: 'Fixed',
  PARTIALLY_RESOLVED: 'Partly fixed',
  NOT_REPAIRABLE: 'Not repairable',
  REPLACEMENT_RECOMMENDED: 'Replacement recommended',
  NEW_FAULT_NOT_COVERED: 'New fault · not covered by warranty',
};

const day = (d: string) =>
  new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

function Block({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="mt-3 first:mt-0">
      <h4 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1.5">
        <span className="text-slate-400">{icon}</span>
        {title}
      </h4>
      {children}
    </div>
  );
}

function Photos({ photos, onOpen }: { photos: WorkOrderJobPhoto[]; onOpen: (url: string) => void }) {
  if (!photos.length) return null;
  return (
    <div className="mt-2 grid grid-cols-5 gap-1.5">
      {photos.map((p) => {
        const src = resolveWorkOrderMediaUrl(p.url);
        return (
          <button
            key={p.id}
            type="button"
            aria-label="Open photo"
            onClick={() => src && onOpen(src)}
            className="aspect-square rounded-md overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            title={p.createdAt ? formatDateTime(p.createdAt) : undefined}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URLs */}
            {src ? <img src={src} alt="" loading="lazy" className="w-full h-full object-cover" /> : null}
          </button>
        );
      })}
    </div>
  );
}

function mapLink(p: { lat: number; lng: number | null } | null | undefined, label: string) {
  if (!p || p.lng === null) return null;
  return (
    <a
      href={`https://www.google.com/maps?q=${p.lat},${p.lng}`}
      target="_blank"
      rel="noreferrer noopener"
      className="text-blue-600 dark:text-blue-400 hover:underline"
    >
      {label}
    </a>
  );
}

/**
 * The technician's field record, laid out for billing: who did it and when,
 * the verified cause (damage vs fault), every part (removed ones struck
 * through with the reason), daily remarks with missed days, photo proof and
 * code attempts. Codes themselves are never shown here.
 */
export function WorkOrderJobSection({
  job,
  onDecidePart,
}: {
  job: WorkOrderJob;
  /** Confirm a part for billing or reject it; resolves true when saved. Omit for read-only. */
  onDecidePart?: (partId: string, input: { decision: 'CONFIRM' | 'REJECT'; reason?: string }) => Promise<boolean>;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [deciding, setDeciding] = useState<string | null>(null);
  const decide = async (partId: string, input: { decision: 'CONFIRM' | 'REJECT'; reason?: string }) => {
    if (!onDecidePart || deciding) return;
    setDeciding(partId);
    try {
      if (await onDecidePart(partId, input)) {
        setRejecting(null);
        setRejectReason('');
      }
    } finally {
      setDeciding(null);
    }
  };
  const t = job.technician;
  const activeParts = job.parts.filter((p) => !p.removedAt);
  const removedParts = job.parts.filter((p) => p.removedAt);
  const missed = job.checklist?.missedRemarkDays ?? [];
  const late = job.checklist?.lateRemarkDays ?? [];
  const flags = job.integrity?.flags ?? [];

  return (
    <section className="px-5 py-4 border-b border-slate-100 dark:border-slate-800">
      <div className="flex items-center justify-between mb-2">
        <h3 className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
          <span className="text-slate-400">
            <Wrench className="w-3.5 h-3.5" />
          </span>
          Field work
        </h3>
        {job.checklist && (
          <span className="text-[10.5px] text-slate-400">
            {job.checklist.items.filter((i) => i.done).length}/{job.checklist.items.length} checklist
          </span>
        )}
      </div>

      {t && (
        <div className="rounded-lg border border-slate-200 dark:border-slate-700 p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-slate-900 dark:text-white truncate">{t.name}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {t.assignedBy === 'ADMIN' ? 'Assigned by Mubryx' : 'Accepted from the job feed'}
                {t.phone ? ` · ${t.phone}` : ''}
              </p>
            </div>
            {job.codeAttempts && (job.codeAttempts.start > 0 || job.codeAttempts.happy > 0) && (
              <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-amber-700 bg-amber-500/10 px-2 py-0.5 rounded">
                <KeyRound className="w-3 h-3" />
                wrong codes: start {job.codeAttempts.start}, happy {job.codeAttempts.happy}
              </span>
            )}
          </div>
          <dl className="mt-2 grid grid-cols-3 gap-2 text-[11px]">
            <div>
              <dt className="text-slate-400">Assigned</dt>
              <dd className="text-slate-800 dark:text-slate-100">{job.assignedAt ? formatDateTime(job.assignedAt) : '—'}</dd>
            </div>
            <div>
              <dt className="text-slate-400">Started</dt>
              <dd className="text-slate-800 dark:text-slate-100">
                {job.startedAt ? formatDateTime(job.startedAt) : '—'}{' '}
                {mapLink(job.positions?.start, 'map')}
              </dd>
            </div>
            <div>
              <dt className="text-slate-400">Completed</dt>
              <dd className="text-slate-800 dark:text-slate-100">
                {job.completedAt ? formatDateTime(job.completedAt) : '—'}{' '}
                {mapLink(job.positions?.complete, 'map')}
              </dd>
            </div>
          </dl>
        </div>
      )}

      {job.checklist && job.status === 'IN_PROGRESS' && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {job.checklist.items.map((i) => (
            <span
              key={i.key}
              className={`inline-flex items-center gap-1 text-[10.5px] px-1.5 py-0.5 rounded ${
                i.done
                  ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
              }`}
            >
              {i.done ? <CheckCircle2 className="w-3 h-3" /> : <Circle className="w-3 h-3" />}
              {i.label}
            </span>
          ))}
        </div>
      )}

      <div className="mt-3">
        <Block icon={<Stethoscope className="w-3 h-3" />} title="Diagnosis">
          {job.diagnosis ? (
            <>
              <span
                className={`inline-block text-[11px] font-semibold px-2 py-0.5 rounded ${
                  DAMAGE.has(job.diagnosis.cause)
                    ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300'
                    : 'bg-blue-500/10 text-blue-700 dark:text-blue-300'
                }`}
              >
                {ISSUE_CAUSE_LABEL[job.diagnosis.cause] ?? job.diagnosis.cause}
                {DAMAGE.has(job.diagnosis.cause) ? ' · damage on site' : ''}
              </span>
              {job.diagnosis.notes ? (
                <p className="mt-1 text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap break-words">
                  {job.diagnosis.notes}
                </p>
              ) : null}
            </>
          ) : (
            <p className="text-[11px] text-slate-400">Not recorded yet.</p>
          )}
          <Photos photos={job.photos.diagnosis} onOpen={setOpen} />
        </Block>

        <Block icon={<Package className="w-3 h-3" />} title="Spare parts">
          {job.partsBilling && (job.partsBilling.billable || job.partsBilling.pendingVerification) ? (
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-1">
              {job.partsBilling.billable} ready to bill
              {job.partsBilling.pendingVerification
                ? ` · ${job.partsBilling.pendingVerification} need${job.partsBilling.pendingVerification === 1 ? 's' : ''} a check before billing`
                : ''}
            </p>
          ) : null}
          {activeParts.length === 0 && removedParts.length === 0 ? (
            <p className="text-[11px] text-slate-400">{job.noPartsUsed ? 'No spare parts used (confirmed by the technician).' : 'None listed yet.'}</p>
          ) : (
            <table className="w-full text-[11px]">
              <thead>
                <tr className="text-left text-slate-400">
                  <th className="font-medium py-1">Part</th>
                  <th className="font-medium py-1">Qty</th>
                </tr>
              </thead>
              <tbody>
                {[...activeParts, ...removedParts].map((p) => (
                  <tr key={p.id} className="border-t border-slate-100 dark:border-slate-800 align-top">
                    <td className={`py-1.5 pr-2 ${p.removedAt ? 'line-through text-slate-400' : 'text-slate-800 dark:text-slate-100'}`}>
                      <span className="font-semibold">{p.name}</span>
                      {!p.removedAt && p.status === 'PENDING_VERIFICATION' && (
                        <span className="ml-1.5 text-[10px] font-bold px-1 py-0.5 rounded bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 no-underline">
                          Needs check
                        </span>
                      )}
                      {!p.removedAt && p.status === 'CONFIRMED' && p.verifiedAt && (
                        <span className="ml-1.5 text-[10px] font-bold px-1 py-0.5 rounded bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400">
                          Checked
                        </span>
                      )}
                      <span className="block text-[10px] text-slate-400 no-underline">
                        {[p.partCode, p.technicianName, formatDateTime(p.createdAt)].filter(Boolean).join(' · ')}
                      </span>
                      {(p.partNumber || p.serialNumber) && (
                        <span className="block text-[10px] text-slate-400 no-underline">
                          {[p.partNumber, p.serialNumber && `S/N ${p.serialNumber}`].filter(Boolean).join(' · ')}
                        </span>
                      )}
                      {p.photoUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            const src = resolveWorkOrderMediaUrl(p.photoUrl!);
                            if (src) setOpen(src);
                          }}
                          className="mt-0.5 inline-flex items-center gap-0.5 text-[10px] text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                        >
                          <Camera className="w-3 h-3" /> photo
                        </button>
                      )}
                      {p.removedAt && (
                        <span className="block text-[10px] text-rose-600 no-underline">Removed: {p.removedReason}</span>
                      )}
                      {onDecidePart && !p.removedAt && p.status === 'PENDING_VERIFICATION' && (
                        rejecting === p.id ? (
                          <span className="mt-1 flex flex-wrap items-center gap-1">
                            <input
                              value={rejectReason}
                              onChange={(e) => setRejectReason(e.target.value)}
                              maxLength={200}
                              placeholder="Why? The technician sees this."
                              className="flex-1 min-w-[10rem] px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px]"
                            />
                            <button
                              type="button"
                              disabled={rejectReason.trim().length < 3 || deciding === p.id}
                              onClick={() => decide(p.id, { decision: 'REJECT', reason: rejectReason.trim() })}
                              className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-600 text-white disabled:opacity-40 cursor-pointer"
                            >
                              Reject
                            </button>
                            <button
                              type="button"
                              onClick={() => setRejecting(null)}
                              className="text-[10px] font-bold px-1.5 py-0.5 text-slate-500 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </span>
                        ) : (
                          <span className="mt-1 flex gap-1">
                            <button
                              type="button"
                              disabled={deciding === p.id}
                              onClick={() => decide(p.id, { decision: 'CONFIRM' })}
                              className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-900 text-white dark:bg-white dark:text-slate-900 disabled:opacity-40 cursor-pointer"
                            >
                              Confirm for billing
                            </button>
                            <button
                              type="button"
                              disabled={deciding === p.id}
                              onClick={() => {
                                setRejecting(p.id);
                                setRejectReason('');
                              }}
                              className="text-[10px] font-bold px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                            >
                              Reject
                            </button>
                          </span>
                        )
                      )}
                    </td>
                    <td className="py-1.5 pr-2 whitespace-nowrap">
                      {p.quantity} {p.unit}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Block>

        {flags.length > 0 && (
          <Block icon={<ShieldAlert className="w-3 h-3" />} title="Check before billing">
            <ul className="space-y-1">
              {flags.map((f) => (
                <li key={f.code} className={`text-[11px] rounded px-2 py-1 ${FLAG_TONE[f.severity] ?? FLAG_TONE.low}`}>
                  {f.message}
                </li>
              ))}
            </ul>
          </Block>
        )}

        <Block icon={<ClipboardList className="w-3 h-3" />} title="Day reports">
          {missed.length > 0 && (
            <p className="mb-1.5 flex items-start gap-1 text-[11px] text-red-700 dark:text-red-300 bg-red-500/10 rounded px-2 py-1">
              <AlertTriangle className="w-3 h-3 mt-0.5 shrink-0" />
              Still missing for {missed.length} {missed.length === 1 ? 'day' : 'days'}: {missed.map(day).join(', ')}. The
              technician is blocked from job work until filed.
            </p>
          )}
          {late.length > 0 && (
            <p className="mb-1.5 flex items-start gap-1 text-[11px] text-amber-700 dark:text-amber-300 bg-amber-500/10 rounded px-2 py-1">
              <AlertTriangle className="w-3 h-3 mt-0.5 shrink-0" />
              Filed late for {late.length} {late.length === 1 ? 'day' : 'days'}: {late.map(day).join(', ')}
            </p>
          )}
          {job.remarks.length === 0 ? (
            <p className="text-[11px] text-slate-400">None yet.</p>
          ) : (
            <ul className="space-y-1.5">
              {job.remarks.map((r) => (
                <li key={r.id} className="text-xs">
                  <span className="font-semibold text-slate-900 dark:text-white">{day(r.workDate)}</span>
                  {r.status === 'MISSED' && (
                    <span className="ml-1.5 text-[10px] font-semibold px-1.5 py-px rounded bg-red-500/10 text-red-700 dark:text-red-300">
                      Missed
                    </span>
                  )}
                  {r.status === 'LATE' && (
                    <span
                      className="ml-1.5 text-[10px] font-semibold px-1.5 py-px rounded bg-amber-500/10 text-amber-700 dark:text-amber-300"
                      title={r.submittedAt ? `Filed ${formatDateTime(r.submittedAt)}` : undefined}
                    >
                      Filed late
                    </span>
                  )}
                  {r.progress && (
                    <span className="ml-1.5 text-[10.5px] text-slate-500">{PROGRESS_LABEL[r.progress] ?? r.progress}</span>
                  )}
                  {r.visitedSite === false && <span className="ml-1.5 text-[10.5px] text-slate-500">· not on site</span>}
                  {(r.editCount ?? 0) > 0 && (
                    <span className="ml-1.5 text-[10.5px] text-slate-400">
                      · corrected {r.editCount}×
                    </span>
                  )}
                  {r.distanceMeters != null && r.distanceMeters > FAR_METERS && (
                    <span className="ml-1.5 text-[10.5px] font-semibold text-amber-700 dark:text-amber-300">
                      · {meters(r.distanceMeters)} from site
                    </span>
                  )}
                  {r.lat != null && r.lng != null && (
                    <a
                      href={`https://www.google.com/maps?q=${r.lat},${r.lng}`}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="ml-1.5 inline-flex items-center text-[10.5px] text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      <MapPin className="w-2.5 h-2.5" />
                    </a>
                  )}
                  {r.status === 'MISSED' ? (
                    <p className="text-slate-400 italic">No report was filed for this day.</p>
                  ) : (
                    <>
                      <p className="text-slate-700 dark:text-slate-200 whitespace-pre-wrap break-words">{r.note}</p>
                      {r.pendingNote && (
                        <p className="text-[11px] text-slate-500 whitespace-pre-wrap break-words">
                          Pending: {r.pendingNote}
                        </p>
                      )}
                      {r.nextVisitOn && (
                        <p className="text-[11px] text-slate-500">Next visit {day(r.nextVisitOn)}</p>
                      )}
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Block>

        {(job.resolution || job.photos.completion.length > 0) && (
          <Block icon={<CheckCircle2 className="w-3 h-3" />} title="Completion">
            {job.resolution && (
              <span
                className={`inline-block text-[11px] font-semibold px-2 py-0.5 rounded ${
                  job.resolution === 'RESOLVED'
                    ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : job.resolution === 'NEW_FAULT_NOT_COVERED'
                      ? 'bg-rose-500/12 text-rose-700 dark:text-rose-300 border border-rose-500/30'
                      : 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
                }`}
              >
                {RESOLUTION_LABEL[job.resolution] ?? job.resolution}
              </span>
            )}
            {job.workSummary && (
              <p className="mt-1 text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap break-words">{job.workSummary}</p>
            )}
            <Photos photos={job.photos.completion} onOpen={setOpen} />
          </Block>
        )}

        {job.photos.part.length > 0 && (
          <Block icon={<Camera className="w-3 h-3" />} title="Part photos">
            <Photos photos={job.photos.part} onOpen={setOpen} />
          </Block>
        )}
      </div>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Photo"
          tabIndex={-1}
          ref={(el) => el?.focus()}
          onClick={() => setOpen(null)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              setOpen(null);
            }
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URLs */}
          <img src={open} alt="" onClick={(e) => e.stopPropagation()} className="max-w-full max-h-full object-contain rounded-lg" />
          <button
            type="button"
            aria-label="Close photo"
            onClick={() => setOpen(null)}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/10 text-white hover:bg-white/20 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      )}
    </section>
  );
}
