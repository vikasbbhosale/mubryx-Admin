'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Check, GitPullRequestArrow, MapPin, RefreshCw, X } from 'lucide-react';
import {
  b2bAdminApi,
  b2bKeys,
  invalidateB2b,
  useAdminQuery,
  type BranchRequest,
  type BranchStatus,
} from '@/lib/b2b-admin';
import { Button, formatDateTime, InlineError, Notice, OrgStatusBadge } from '@/components/b2b/ui';
import { ReviewBranchDialog } from '@/components/b2b/ReviewBranchDialog';

const PAGE_SIZE = 20;

/** Queue of branches business owners requested; nothing is usable until verified here. */
export function BranchRequestsPanel({ onChanged }: { onChanged?: () => void }) {
  const [status, setStatus] = useState<BranchStatus>('IN_REVIEW');
  const [page, setPage] = useState(1);
  const [review, setReview] = useState<{ branch: BranchRequest; decision: 'APPROVE' | 'REJECT' } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const q = useAdminQuery(b2bKeys.branchRequests(status, page), (signal) =>
    b2bAdminApi.listBranchRequests({ status, page, limit: PAGE_SIZE }, signal),
  );
  const items = q.data?.items ?? [];
  const total = q.data?.meta.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1">
          {(
            [
              ['IN_REVIEW', 'Waiting'],
              ['APPROVED', 'Approved'],
              ['REJECTED', 'Rejected'],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => {
                setStatus(value);
                setPage(1);
              }}
              className={`px-2.5 py-1 rounded-lg font-medium cursor-pointer ${
                status === value
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {label}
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

      {notice && <Notice tone="success">{notice}</Notice>}
      <InlineError error={q.error} />

      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
        {q.loading ? (
          <div className="px-4 py-8 text-center text-xs text-slate-400">Loading branch requests…</div>
        ) : items.length === 0 ? (
          <div className="px-4 py-10 text-center">
            <GitPullRequestArrow className="w-6 h-6 mx-auto text-slate-300 dark:text-slate-600" />
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
              {page > 1 && total > 0
                ? `Page ${page} has no items left.`
                : status === 'IN_REVIEW'
                  ? 'No branch is waiting for verification.'
                  : status === 'APPROVED'
                    ? 'No owner-requested branch has been approved yet.'
                    : 'No branch request has been rejected.'}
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
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {items.map((b) => (
              <li key={b.id} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">{b.name}</span>
                    <OrgStatusBadge status={b.status} />
                    {b.status === 'APPROVED' && !b.isPinCovered && (
                      <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                        PIN not serviceable
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5">
                    <MapPin className="w-3 h-3 flex-none" />
                    <span className="truncate">
                      {b.addressLine}, {b.city}, {b.state} {b.pinCode}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    {b.organization ? (
                      <Link href={`/businesses/${b.organization.id}`} className="font-semibold text-blue-600 dark:text-blue-400 hover:underline">
                        {b.organization.displayName}
                      </Link>
                    ) : (
                      'Deleted business'
                    )}{' '}
                    · requested {formatDateTime(b.createdAt)}
                    {b.reviewNote ? ` · Note: ${b.reviewNote}` : ''}
                  </div>
                </div>
                {b.status === 'IN_REVIEW' && b.organization && (
                  <div className="flex gap-1.5 flex-none">
                    <Button
                      variant="ghost"
                      icon={<X className="w-3.5 h-3.5" />}
                      onClick={() => setReview({ branch: b, decision: 'REJECT' })}
                    >
                      Reject
                    </Button>
                    <Button
                      variant="primary"
                      icon={<Check className="w-3.5 h-3.5" />}
                      onClick={() => setReview({ branch: b, decision: 'APPROVE' })}
                    >
                      Approve
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {pages > 1 && (
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>
            {total} requests · page {page} of {pages}
          </span>
          <div className="flex gap-2">
            <Button disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Previous
            </Button>
            <Button disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>
              Next
            </Button>
          </div>
        </div>
      )}

      {review && review.branch.organization && (
        <ReviewBranchDialog
          orgId={review.branch.organization.id}
          branch={review.branch}
          decision={review.decision}
          onClose={() => setReview(null)}
          onDone={(msg) => {
            setNotice(msg);
            invalidateB2b(review.branch.organization?.id);
            if (items.length <= 1 && page > 1) {
              setPage((p) => Math.max(1, p - 1));
            } else {
              void q.refetch();
            }
            onChanged?.();
          }}
        />
      )}
    </div>
  );
}
