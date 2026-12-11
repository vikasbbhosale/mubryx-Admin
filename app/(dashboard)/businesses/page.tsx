"use client";

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Building2, Plus, RefreshCw, Search } from 'lucide-react';
import { b2bAdminApi, b2bKeys, useAdminQuery } from '@/lib/b2b-admin';
import { OnboardBusinessModal } from '@/components/b2b/OnboardBusinessModal';
import { Button, formatDate, InlineError, OrgStatusBadge, TextInput } from '@/components/b2b/ui';

const PAGE_SIZE = 20;

function BusinessesInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  // Branch and recovery requests have their own pages now; keep old links working.
  const tabParam = searchParams.get('tab');
  useEffect(() => {
    if (tabParam === 'branches') router.replace('/branch-requests');
    else if (tabParam === 'recovery') router.replace('/recovery-requests');
  }, [tabParam, router]);

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [onboardOpen, setOnboardOpen] = useState(false);

  // Debounce typing into the server-side search.
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const orgs = useAdminQuery(
    b2bKeys.organizations(page, PAGE_SIZE, search),
    (signal) => b2bAdminApi.listOrganizations({ page, limit: PAGE_SIZE, search }, signal),
  );
  const items = orgs.data?.items ?? [];
  const total = orgs.data?.meta.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-4 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            Businesses
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Hostels, PGs, hospitals and other organizations on Mubryx Business: onboarding, sign-in
            credentials, branches and dedicated technicians.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <Button
            icon={
              <RefreshCw
                className={`w-3.5 h-3.5 ${orgs.refreshing ? 'animate-spin text-blue-500' : 'text-slate-400'}`}
              />
            }
            onClick={() => {
              void orgs.refetch();
            }}
          >
            Refresh
          </Button>
          <Button
            variant="primary"
            icon={<Plus className="w-3.5 h-3.5" />}
            onClick={() => setOnboardOpen(true)}
          >
            Onboard business
          </Button>
        </div>
      </div>

        <>
          <div className="relative max-w-md">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <TextInput
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by name or login ID / internal code"
              className="pl-8"
              aria-label="Search businesses"
            />
          </div>

          <InlineError error={orgs.error} />

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">
                  <th className="px-3.5 py-2.5 font-semibold">Business</th>
                  <th className="px-3.5 py-2.5 font-semibold">Login ID</th>
                  <th className="px-3.5 py-2.5 font-semibold">Status</th>
                  <th className="px-3.5 py-2.5 font-semibold">Owner</th>
                  <th className="px-3.5 py-2.5 font-semibold text-right">Branches</th>
                  <th className="px-3.5 py-2.5 font-semibold text-right">Members</th>
                  <th className="px-3.5 py-2.5 font-semibold">Dedicated technicians</th>
                  <th className="px-3.5 py-2.5 font-semibold">Onboarded</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {orgs.loading ? (
                  <tr>
                    <td colSpan={8} className="px-3.5 py-8 text-center text-slate-400">
                      Loading businesses…
                    </td>
                  </tr>
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-3.5 py-10 text-center">
                      <Building2 className="w-6 h-6 mx-auto text-slate-300 dark:text-slate-600" />
                      <p className="text-slate-500 dark:text-slate-400 mt-2">
                        {search
                          ? `No business matches “${search}”.`
                          : 'No businesses yet. Onboard the first one to give it portal access.'}
                      </p>
                    </td>
                  </tr>
                ) : (
                  items.map((o) => (
                    <tr
                      key={o.id}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                      onClick={() => router.push(`/businesses/${o.id}`)}
                    >
                      <td className="px-3.5 py-2.5">
                        <Link
                          href={`/businesses/${o.id}`}
                          className="font-semibold text-slate-900 dark:text-white hover:text-blue-600"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {o.displayName}
                        </Link>
                        <div className="text-[11px] text-slate-400 font-mono">
                          {o.internalCode}
                        </div>
                      </td>
                      <td className="px-3.5 py-2.5 font-mono text-slate-700 dark:text-slate-300">
                        {o.loginId}
                      </td>
                      <td className="px-3.5 py-2.5">
                        <div className="flex items-center gap-1.5">
                          <OrgStatusBadge status={o.status} />
                          {o.pendingBranchRequests > 0 && (
                            <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                              {o.pendingBranchRequests} branch to verify
                            </span>
                          )}
                          {o.openRecoveryRequests > 0 && (
                            <span className="text-[10px] font-semibold text-blue-600 dark:text-blue-400">
                              {o.openRecoveryRequests} recovery
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3.5 py-2.5 text-slate-700 dark:text-slate-300">
                        {o.owner ? (
                          <>
                            {o.owner.fullName}
                            <div className="text-[11px] text-slate-400">{o.owner.phoneMasked}</div>
                          </>
                        ) : (
                          <span className="text-rose-500">No owner</span>
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 text-right tabular-nums">
                        {o.branches.filter((b) => b.isActive).length}
                        <span className="text-slate-400">/{o.branches.length}</span>
                      </td>
                      <td className="px-3.5 py-2.5 text-right tabular-nums">{o.memberCount}</td>
                      <td className="px-3.5 py-2.5 text-slate-700 dark:text-slate-300">
                        {o.dedicatedTechnicians.length === 0 ? (
                          <span className="text-slate-400">None</span>
                        ) : (
                          <>
                            {o.dedicatedTechnicians[0].technician?.fullName ?? 'Technician'}
                            {o.dedicatedTechnicians.length > 1 && (
                              <span className="text-slate-400"> +{o.dedicatedTechnicians.length - 1} more</span>
                            )}
                          </>
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 text-slate-500">{formatDate(o.createdAt)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {pages > 1 && (
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>
                {total} businesses · page {page} of {pages}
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
        </>

      <OnboardBusinessModal
        open={onboardOpen}
        onClose={() => {
          setOnboardOpen(false);
          void orgs.refetch();
        }}
      />
    </div>
  );
}

export default function BusinessesPage() {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-slate-400">Loading…</div>}>
      <BusinessesInner />
    </Suspense>
  );
}
