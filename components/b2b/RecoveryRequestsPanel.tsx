'use client';

import { useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, LifeBuoy, RefreshCw, XCircle } from 'lucide-react';
import {
  b2bAdminApi,
  b2bKeys,
  invalidateB2b,
  useAdminMutation,
  useAdminQuery,
  type RecoveryRequest,
} from '@/lib/b2b-admin';
import {
  Button,
  Field,
  formatDateTime,
  InlineError,
  Modal,
  OrgStatusBadge,
  TextArea,
} from './ui';

const FILTERS = [
  { id: 'OPEN', label: 'Open' },
  { id: 'RESOLVED', label: 'Resolved' },
  { id: 'DISMISSED', label: 'Dismissed' },
  { id: 'ALL', label: 'All' },
] as const;

/**
 * Inbox of "can't sign in" requests from the business portal. Resolving here
 * only closes the ticket; the actual reset / owner change is done on the
 * business page so it is audited as its own command.
 */
export function RecoveryRequestsPanel({ onChanged }: { onChanged?: () => void } = {}) {
  const [status, setStatus] = useState<(typeof FILTERS)[number]['id']>('OPEN');
  const [page, setPage] = useState(1);
  const [closing, setClosing] = useState<{
    req: RecoveryRequest;
    action: 'RESOLVED' | 'DISMISSED';
  } | null>(null);
  const [note, setNote] = useState('');

  const key = b2bKeys.recovery(status, page);
  const q = useAdminQuery(key, (signal) =>
    b2bAdminApi.listRecoveryRequests({ status, page, limit: 20 }, signal),
  );

  const items = q.data?.items ?? [];
  const total = q.data?.meta.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / 20));

  const resolve = useAdminMutation(
    (id: string, action: 'RESOLVED' | 'DISMISSED', text: string) =>
      b2bAdminApi.resolveRecoveryRequest(id, { status: action, note: text }),
    {
      onSuccess: async () => {
        invalidateB2b(closing?.req.organization?.id);
        setClosing(null);
        setNote('');
        if (items.length <= 1 && page > 1) {
          setPage((p) => Math.max(1, p - 1));
        } else {
          await q.refetch();
        }
        onChanged?.();
      },
    },
  );

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => {
                setStatus(f.id);
                setPage(1);
              }}
              className={`px-2.5 py-1 rounded-lg font-medium cursor-pointer transition-colors ${
                status === f.id
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <Button
          variant="secondary"
          loading={q.refreshing}
          icon={<RefreshCw className="w-3.5 h-3.5" />}
          onClick={() => void q.refetch()}
        >
          Refresh
        </Button>
      </div>

      <InlineError error={q.error} />

      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs divide-y divide-slate-100 dark:divide-slate-800">
        {q.loading ? (
          <div className="p-6 text-center text-xs text-slate-400">Loading requests…</div>
        ) : items.length === 0 ? (
          <div className="p-8 text-center">
            <LifeBuoy className="w-6 h-6 mx-auto text-slate-300 dark:text-slate-600" />
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
              {page > 1 && total > 0
                ? `Page ${page} has no items left.`
                : status === 'OPEN'
                  ? 'No open requests. Businesses that cannot sign in appear here.'
                  : 'Nothing here yet.'}
            </p>
            {page > 1 && total > 0 && (
              <div className="mt-3">
                <Button variant="secondary" onClick={() => setPage(1)}>
                  Go to page 1
                </Button>
              </div>
            )}
          </div>
        ) : (
          items.map((r) => (
            <div key={r.id} className="p-3.5 flex flex-col md:flex-row md:items-start gap-3">
              <div className="flex-1 min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-slate-900 dark:text-white">
                    {r.identifierSubmitted}
                  </span>
                  <OrgStatusBadge status={r.status} />
                  {r.organization ? (
                    <Link
                      href={`/businesses/${r.organization.id}`}
                      className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      {r.organization.displayName} ({r.organization.internalCode})
                    </Link>
                  ) : (
                    <span className="text-[11px] text-slate-400">No matching business</span>
                  )}
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap break-words">
                  {r.reason}
                </p>
                <div className="text-[11px] text-slate-400">
                  {formatDateTime(r.createdAt)}
                  {r.contactPhoneMasked && <> · Call-back {r.contactPhoneMasked}</>}
                  {r.resolutionNote && (
                    <>
                      {' '}
                      · {r.status === 'RESOLVED' ? 'Resolved' : 'Dismissed'}{' '}
                      {formatDateTime(r.resolvedAt)}: {r.resolutionNote}
                    </>
                  )}
                </div>
              </div>
              {r.status === 'OPEN' && (
                <div className="flex gap-2 flex-shrink-0">
                  <Button
                    icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                    onClick={() => setClosing({ req: r, action: 'RESOLVED' })}
                  >
                    Resolve
                  </Button>
                  <Button
                    variant="ghost"
                    icon={<XCircle className="w-3.5 h-3.5" />}
                    onClick={() => setClosing({ req: r, action: 'DISMISSED' })}
                  >
                    Dismiss
                  </Button>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {pages > 1 && (
        <div className="flex items-center justify-end gap-2 text-xs">
          <Button disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            Previous
          </Button>
          <span className="text-slate-500">
            Page {page} of {pages}
          </span>
          <Button disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
            Next
          </Button>
        </div>
      )}

      <Modal
        open={Boolean(closing)}
        onClose={() => {
          if (resolve.pending) return;
          setClosing(null);
          setNote('');
          resolve.reset();
        }}
        title={closing?.action === 'RESOLVED' ? 'Resolve request' : 'Dismiss request'}
        description={
          closing?.action === 'RESOLVED'
            ? 'Record what was done (for example, the password reset or owner change on the business page).'
            : 'Record why no action is needed.'
        }
        footer={
          <>
            <Button
              onClick={() => {
                setClosing(null);
                setNote('');
              }}
              disabled={resolve.pending}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={resolve.pending}
              disabled={note.trim().length < 4}
              onClick={() => closing && resolve.mutate(closing.req.id, closing.action, note.trim())}
            >
              {closing?.action === 'RESOLVED' ? 'Mark resolved' : 'Dismiss'}
            </Button>
          </>
        }
      >
        <InlineError error={resolve.error} />
        <Field label="Note" required hint="At least 4 characters. Saved to the audit log.">
          <TextArea rows={3} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
        </Field>
      </Modal>
    </div>
  );
}
