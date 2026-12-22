'use client';

import React, { useState } from 'react';
import { Star, UserRound } from 'lucide-react';
import {
  AdminApiError,
  b2bAdminApi,
  useAdminQuery,
  type WorkOrderDetail,
} from '@/lib/b2b-admin';
import { Button, InlineError, Modal, TextArea } from '@/components/b2b/ui';

const REASON_TEXT: Record<string, string> = {
  NO_DEDICATED_TECHNICIAN: 'This business has no dedicated technician yet. Add one from the business page.',
  BRANCH_OUT_OF_AREA: 'No dedicated technician covers this branch’s PIN code.',
  TECHNICIAN_SKILL_MISMATCH: 'No dedicated technician for this branch has the required service category skill.',
  TECHNICIAN_NOT_JOB_BASED: 'The dedicated technicians are not in job-based mode.',
  TECHNICIAN_NOT_APPROVED: 'The dedicated technicians are not approved.',
  TECHNICIAN_ACCOUNT_INACTIVE: 'The dedicated technicians’ accounts are inactive.',
  BRANCH_INACTIVE: 'The branch is inactive or not verified.',
  ORGANIZATION_INACTIVE: 'The business is suspended.',
};

/**
 * Pick one of the business's eligible dedicated technicians (least busy
 * first). Reassigning during work keeps everything recorded so far; the new
 * technician's phone rings.
 */
export function AssignTechnicianModal({
  wo,
  onClose,
  onAssigned,
}: {
  wo: WorkOrderDetail;
  onClose: () => void;
  onAssigned: (next: WorkOrderDetail) => void;
}) {
  const q = useAdminQuery(`b2b:wo-candidates:${wo.id}:${wo.version}`, (signal) =>
    b2bAdminApi.workOrderCandidates(wo.id, signal),
  );
  const [pick, setPick] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const current = wo.job?.technician;
  const reassign = Boolean(current);

  const submit = async () => {
    if (!pick || reason.trim().length < 3) return;
    setBusy(true);
    setError(null);
    try {
      const next = await b2bAdminApi.assignWorkOrder(wo.id, {
        technicianId: pick,
        reason: reason.trim(),
        expectedVersion: wo.version,
      });
      onAssigned(next);
    } catch (err) {
      const e = err as AdminApiError;
      // If a timeout/5xx/conflict occurred, verify whether the server actually committed
      // the assignment so admins never see a false error or double-submit.
      if (!e?.status || e.status >= 500 || e.code === 'VERSION_CONFLICT') {
        try {
          const fresh = await b2bAdminApi.getWorkOrder(wo.id);
          if (fresh?.job?.technician?.id === pick) {
            onAssigned(fresh);
            return;
          }
          if (fresh && fresh.version !== wo.version) {
            onAssigned(fresh);
            return;
          }
        } catch {
          // Fall through and surface original error.
        }
      }
      setError(
        e?.code === 'VERSION_CONFLICT'
          ? 'This request changed a moment ago. Close this, review the latest version and try again.'
          : e?.message || 'Could not assign. Try again.',
      );
    } finally {
      setBusy(false);
    }
  };

  const items = q.data?.items ?? [];

  return (
    <Modal
      open
      title={reassign ? 'Reassign technician' : 'Assign technician'}
      description={
        reassign
          ? `Currently ${current?.name}. ${wo.status === 'IN_PROGRESS' ? 'Work recorded so far stays on the job.' : ''}`
          : 'Only this business’s dedicated, job-based technicians who cover the branch PIN and hold this service skill are listed.'
      }
      onClose={() => !busy && onClose()}
      footer={
        <>
          <Button disabled={busy} onClick={onClose}>
            Back
          </Button>
          <Button variant="primary" loading={busy} disabled={!pick || reason.trim().length < 3} onClick={() => void submit()}>
            {reassign ? 'Reassign' : 'Assign'}
          </Button>
        </>
      }
    >
      {q.error ? (
        <InlineError error={q.error} />
      ) : !q.data ? (
        <p className="text-xs text-slate-400">Loading technicians…</p>
      ) : !q.data.eligible ? (
        <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-500/10 rounded-md px-3 py-2">
          {REASON_TEXT[q.data.reason ?? ''] ?? 'No eligible technician for this branch.'}
        </p>
      ) : (
        <ul role="radiogroup" aria-label="Technician" className="max-h-64 overflow-y-auto space-y-1.5">
          {items.map((t) => {
            const on = pick === t.id;
            return (
              <li key={t.id}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={on}
                  disabled={t.current}
                  onClick={() => setPick(t.id)}
                  className={`w-full flex items-center gap-3 rounded-lg border px-3 py-2 text-left cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 ${
                    on
                      ? 'border-blue-500 bg-blue-500/5'
                      : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  <span className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 shrink-0">
                    <UserRound className="w-4 h-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-semibold text-slate-900 dark:text-white truncate">
                      {t.fullName}
                      {t.current && <span className="ml-1.5 text-[10.5px] font-semibold text-slate-500">current</span>}
                    </span>
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                      {[t.city, t.phone].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  <span className="text-right shrink-0">
                    <span className="block text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                      {t.activeJobs} open {t.activeJobs === 1 ? 'job' : 'jobs'}
                    </span>
                    {t.rating ? (
                      <span className="inline-flex items-center gap-0.5 text-[10.5px] text-slate-500">
                        <Star className="w-3 h-3" /> {t.rating.toFixed(1)}
                      </span>
                    ) : null}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <TextArea
        rows={2}
        maxLength={300}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder="Why this technician (e.g. closest to the branch)"
        aria-label="Reason"
      />
      {error && <InlineError error={error} />}
    </Modal>
  );
}
