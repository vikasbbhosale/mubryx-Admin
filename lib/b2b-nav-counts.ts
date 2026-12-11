'use client';

import { b2bAdminApi, b2bKeys, useAdminQuery } from '@/lib/b2b-admin';

const NAV_STALE_MS = 60_000;

/**
 * Waiting counts for the Mubryx Business navigation: requests waiting for a
 * technician, branches awaiting verification, open recovery requests. Shares
 * the cached entries the pages use; failures just hide the badge.
 */
export function useB2bNavCounts(): { requests?: number; branches?: number; recovery?: number } {
  const overview = useAdminQuery(
    b2bKeys.workOrderOverview(''),
    (s) => b2bAdminApi.workOrderOverview(undefined, s),
    { staleTime: NAV_STALE_MS },
  );
  const branches = useAdminQuery(
    b2bKeys.branchRequests('IN_REVIEW', 0),
    (s) => b2bAdminApi.listBranchRequests({ status: 'IN_REVIEW', page: 1, limit: 1 }, s),
    { staleTime: NAV_STALE_MS },
  );
  const recovery = useAdminQuery(
    b2bKeys.recovery('OPEN', 0),
    (s) => b2bAdminApi.listRecoveryRequests({ status: 'OPEN', page: 1, limit: 1 }, s),
    { staleTime: NAV_STALE_MS },
  );
  return {
    requests: overview.data?.totals.byStatus.PENDING_ASSIGNMENT,
    branches: branches.data?.meta.total,
    recovery: recovery.data?.meta.total,
  };
}
