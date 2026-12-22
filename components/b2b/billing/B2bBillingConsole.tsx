'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Building2,
  Clock,
  Download,
  ExternalLink,
  FileCheck2,
  FileSpreadsheet,
  FileWarning,
  History,
  IndianRupee,
  Loader2,
  MapPin,
  PencilLine,
  Receipt,
  RefreshCw,
  Search,
  Wrench,
  X,
} from 'lucide-react';
import {
  b2bAdminApi,
  b2bKeys,
  invalidateBilling,
  useAdminQuery,
  useInfiniteList,
  type BillingOverviewResponse,
  type BillingQueueItem,
} from '@/lib/b2b-admin';
import {
  Button,
  InlineError,
  LoadMore,
  Panel,
  TextInput,
  formatDate,
} from '@/components/b2b/ui';
import {
  NewFaultBadge,
  WarrantyBadge,
  WorkOrderStatusBadge,
  ago,
  useNow,
} from '@/components/b2b/service-requests/shared';
import { WorkOrderDrawer } from '@/components/b2b/service-requests/WorkOrderDrawer';
import { WarrantyAuditDrawer } from '@/components/b2b/service-requests/WarrantyAuditDrawer';
import {
  BillingStageBadge,
  EntityBillingStatusBadge,
  downloadAdminInvoicePdf,
  formatInrFromPaise,
} from './billing-utils';
import { BillIssueModal } from './BillIssueModal';
import { BillReissueModal } from './BillReissueModal';
import { InvoiceDetailDrawer } from './InvoiceDetailDrawer';

type StageTab = 'ALL' | 'BILL_PENDING' | 'DISPUTED' | 'IN_PROGRESS' | 'ISSUED';

export function B2bBillingConsole() {
  const now = useNow(30_000);
  const searchParams = useSearchParams();
  const initialOrg = searchParams.get('org') || '';
  const initialBranch = searchParams.get('branch') || '';
  const initialStageParam = (searchParams.get('stage') || '').toUpperCase();
  const initialStage: StageTab =
    initialStageParam === 'BILL_PENDING' ||
    initialStageParam === 'DISPUTED' ||
    initialStageParam === 'IN_PROGRESS' ||
    initialStageParam === 'ISSUED'
      ? initialStageParam
      : 'ALL';
  const initialWorkOrder = searchParams.get('workOrder') || null;

  const [selectedOrgId, setSelectedOrgId] = useState<string>(initialOrg);
  const [selectedBranchId, setSelectedBranchId] = useState<string>(initialBranch);
  const [stageTab, setStageTab] = useState<StageTab>(initialStage);
  const [orgSearch, setOrgSearch] = useState('');
  const [queueSearch, setQueueSearch] = useState('');
  const [debouncedQueueSearch, setDebouncedQueueSearch] = useState('');

  const [issueWorkOrderId, setIssueWorkOrderId] = useState<string | null>(initialWorkOrder);
  const [reissueInvoiceId, setReissueInvoiceId] = useState<string | null>(null);
  const [viewInvoiceId, setViewInvoiceId] = useState<string | null>(null);
  const [inspectWorkOrderId, setInspectWorkOrderId] = useState<string | null>(null);
  const [auditWorkOrderId, setAuditWorkOrderId] = useState<string | null>(null);
  const [downloadingPdfId, setDownloadingPdfId] = useState<string | null>(null);
  const [toastError, setToastError] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQueueSearch(queueSearch.trim()), 300);
    return () => clearTimeout(t);
  }, [queueSearch]);

  const overviewQuery = useAdminQuery<BillingOverviewResponse>(
    b2bKeys.billingOverview(selectedOrgId),
    (signal) => b2bAdminApi.billingOverview(selectedOrgId || undefined, signal),
    { staleTime: 15_000 },
  );

  const list = useInfiniteList<BillingQueueItem>(
    (cursor, signal) =>
      b2bAdminApi.billingQueue(
        {
          organizationId: selectedOrgId || undefined,
          branchId: selectedBranchId || undefined,
          stage: stageTab,
          search: debouncedQueueSearch || undefined,
          cursor,
          limit: 25,
        },
        signal,
      ),
    [selectedOrgId, selectedBranchId, stageTab, debouncedQueueSearch],
  );

  const filteredOrgs = useMemo(() => {
    const all = overviewQuery.data?.organizations ?? [];
    const q = orgSearch.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (o) =>
        o.displayName.toLowerCase().includes(q) ||
        o.legalName.toLowerCase().includes(q) ||
        o.internalCode.toLowerCase().includes(q),
    );
  }, [overviewQuery.data?.organizations, orgSearch]);

  const selectedOrg = useMemo(
    () => (overviewQuery.data?.organizations ?? []).find((o) => o.id === selectedOrgId) ?? null,
    [overviewQuery.data?.organizations, selectedOrgId],
  );

  const branches = useMemo(
    () => overviewQuery.data?.branches ?? [],
    [overviewQuery.data?.branches],
  );
  const selectedBranch = useMemo(
    () => branches.find((b) => b.id === selectedBranchId) ?? null,
    [branches, selectedBranchId],
  );

  const summary = overviewQuery.data?.summary ?? {
    inProgress: 0,
    billPending: 0,
    disputed: 0,
    accepted: 0,
    issued: 0,
    totalBilledPaise: 0,
    settledPaise: 0,
    outstandingPaise: 0,
  };

  const handleSelectOrg = (orgId: string) => {
    setSelectedOrgId(orgId);
    setSelectedBranchId('');
  };

  const handleRefreshAll = () => {
    invalidateBilling();
    void overviewQuery.refetch();
    list.reload();
  };

  const handlePdfDownload = async (invoiceId: string, invoiceNumber: string) => {
    setDownloadingPdfId(invoiceId);
    setToastError(null);
    try {
      await downloadAdminInvoicePdf(invoiceId, invoiceNumber);
    } catch (err: unknown) {
      setToastError(err instanceof Error ? err.message : 'PDF download failed.');
    } finally {
      setDownloadingPdfId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Executive Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
              B2B Billing &amp; Tax Invoices
            </h1>
            <span className="px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-blue-500/12 text-blue-700 dark:text-blue-300 border border-blue-500/25">
              18% GST · Zero Platform Fee
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Track branch service completion, customize service &amp; spare-part charges, and issue official Mubryx letterhead invoices.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            icon={<RefreshCw className={`w-3.5 h-3.5 ${overviewQuery.refreshing ? 'animate-spin' : ''}`} />}
            onClick={handleRefreshAll}
          >
            Refresh
          </Button>
        </div>
      </div>

      <InlineError error={overviewQuery.error || toastError} />

      {/* Main Two-Pane Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left Sticky Business Directory */}
        <aside className="xl:col-span-3 xl:sticky xl:top-4">
          <Panel
            title="B2B Businesses"
            description={
              overviewQuery.data
                ? `${overviewQuery.data.organizations.length} onboarded organizations`
                : 'Loading...'
            }
          >
            <div className="space-y-2.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5 pointer-events-none" />
                <TextInput
                  value={orgSearch}
                  onChange={(e) => setOrgSearch(e.target.value)}
                  placeholder="Find business or code..."
                  className="pl-8"
                />
              </div>

              <button
                type="button"
                onClick={() => handleSelectOrg('')}
                className={`w-full text-left rounded-lg border px-3 py-2 transition-colors cursor-pointer ${
                  selectedOrgId === ''
                    ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-500/15'
                    : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    All Businesses Overview
                  </span>
                  <Building2 className="w-3.5 h-3.5 text-blue-600" />
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Platform-wide billing queue &amp; invoices
                </div>
              </button>

              <div className="max-h-[480px] overflow-y-auto space-y-1.5 pr-0.5">
                {overviewQuery.loading ? (
                  <div className="flex items-center justify-center py-8 text-xs text-slate-400">
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Loading businesses...
                  </div>
                ) : filteredOrgs.length === 0 ? (
                  <div className="text-center py-6 text-xs text-slate-400">
                    No businesses match &ldquo;{orgSearch}&rdquo;.
                  </div>
                ) : (
                  filteredOrgs.map((org) => {
                    const active = org.id === selectedOrgId;
                    return (
                      <button
                        key={org.id}
                        type="button"
                        onClick={() => handleSelectOrg(org.id)}
                        className={`w-full text-left rounded-lg border px-3 py-2.5 transition-colors cursor-pointer space-y-1.5 ${
                          active
                            ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-500/15 shadow-xs'
                            : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {org.displayName}
                            </div>
                            <div className="text-[10.5px] font-mono text-slate-500 truncate">
                              {org.internalCode} · {org.branchCount}{' '}
                              {org.branchCount === 1 ? 'branch' : 'branches'}
                            </div>
                          </div>
                          <EntityBillingStatusBadge status={org.billingStatus} />
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                          {org.billPendingCount > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300 font-bold">
                              {org.billPendingCount} Pending Bill
                            </span>
                          )}
                          {org.inProgressCount > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-sky-500/12 text-sky-700 dark:text-sky-300 font-semibold">
                              {org.inProgressCount} In Progress
                            </span>
                          )}
                          {org.issuedCount > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 font-semibold">
                              {org.issuedCount} Issued
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </Panel>
        </aside>

        {/* Right Main Billing Console */}
        <section className="xl:col-span-9 space-y-4">
          {/* Interactive KPI Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <button
              type="button"
              onClick={() => setStageTab('BILL_PENDING')}
              className={`text-left rounded-xl border p-3.5 transition-all cursor-pointer ${
                stageTab === 'BILL_PENDING'
                  ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-500/15 ring-1 ring-amber-500/40'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-300'
              }`}
            >
              <div className="flex items-center justify-between text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                <span>Bill Pending</span>
                <FileWarning className="w-4 h-4" />
              </div>
              <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
                {summary.billPending}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Completed service waiting invoice
              </div>
            </button>

            <button
              type="button"
              onClick={() => setStageTab('IN_PROGRESS')}
              className={`text-left rounded-xl border p-3.5 transition-all cursor-pointer ${
                stageTab === 'IN_PROGRESS'
                  ? 'border-sky-500 bg-sky-50/70 dark:bg-sky-500/15 ring-1 ring-sky-500/40'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-sky-300'
              }`}
            >
              <div className="flex items-center justify-between text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                <span>In Progress</span>
                <Clock className="w-4 h-4" />
              </div>
              <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
                {summary.inProgress}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Active service jobs not completed
              </div>
            </button>

            <button
              type="button"
              onClick={() => setStageTab('ISSUED')}
              className={`text-left rounded-xl border p-3.5 transition-all cursor-pointer ${
                stageTab === 'ISSUED'
                  ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-500/15 ring-1 ring-emerald-500/40'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-emerald-300'
              }`}
            >
              <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                <span>Issued Bills</span>
                <FileCheck2 className="w-4 h-4" />
              </div>
              <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
                {summary.issued}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Official Mubryx invoices live
              </div>
            </button>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                <span>Total Billed (Incl. GST)</span>
                <IndianRupee className="w-4 h-4 text-blue-600" />
              </div>
              <div className="text-xl font-extrabold text-slate-900 dark:text-white mt-1">
                {formatInrFromPaise(summary.totalBilledPaise)}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Settled: <strong className="text-emerald-600 dark:text-emerald-400">{formatInrFromPaise(summary.settledPaise)}</strong>
              </div>
            </div>
          </div>

          {/* Per-Branch Billing Status Strip (when a Business is selected) */}
          {selectedOrg && (
            <Panel
              title={`${selectedOrg.displayName} — Branch Billing Status (${branches.length})`}
              description="Click any branch card to filter requests & issued invoices for that branch."
              actions={
                selectedBranchId ? (
                  <Button
                    variant="ghost"
                    icon={<X className="w-3 h-3" />}
                    onClick={() => setSelectedBranchId('')}
                    className="text-[11px]"
                  >
                    Show All Branches
                  </Button>
                ) : null
              }
            >
              {branches.length === 0 ? (
                <p className="text-xs text-slate-500">No branches configured for this business.</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {branches.map((branch) => {
                    const isSelected = branch.id === selectedBranchId;
                    return (
                      <div
                        key={branch.id}
                        role="button"
                        tabIndex={0}
                        onClick={() =>
                          setSelectedBranchId(isSelected ? '' : branch.id)
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedBranchId(isSelected ? '' : branch.id);
                          }
                        }}
                        className={`rounded-lg border p-3 transition-all cursor-pointer space-y-2 ${
                          isSelected
                            ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-500/15 ring-1 ring-blue-500/40'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {branch.name}
                            </div>
                            <div className="text-[10.5px] text-slate-500 flex items-center gap-1 mt-0.5 truncate">
                              <MapPin className="w-3 h-3 flex-shrink-0" />
                              {branch.code} · {branch.city} ({branch.pinCode})
                            </div>
                          </div>
                          <EntityBillingStatusBadge status={branch.billingStatus} />
                        </div>

                        <div className="flex items-center justify-between text-[11px] pt-1 border-t border-slate-200/70 dark:border-slate-800">
                          <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                            <span title="Bill Pending">
                              <strong className="text-amber-700 dark:text-amber-300">
                                {branch.billPendingCount}
                              </strong>{' '}
                              pending
                            </span>
                            <span>·</span>
                            <span title="In Progress">
                              <strong className="text-sky-700 dark:text-sky-300">
                                {branch.inProgressCount}
                              </strong>{' '}
                              active
                            </span>
                            <span>·</span>
                            <span title="Issued Invoices">
                              <strong className="text-emerald-700 dark:text-emerald-300">
                                {branch.issuedCount}
                              </strong>{' '}
                              issued
                            </span>
                          </div>
                          {branch.totalBilledPaise > 0 && (
                            <span className="font-bold text-slate-900 dark:text-white">
                              {formatInrFromPaise(branch.totalBilledPaise)}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Panel>
          )}

          {/* Billing Queue Table */}
          <Panel
            title="Service Billing Queue & Issued Invoices"
            description={
              selectedOrg
                ? `${selectedOrg.displayName}${selectedBranch ? ` › ${selectedBranch.name}` : ' › All Branches'}`
                : 'Showing all businesses across India'
            }
          >
            <div className="space-y-3">
              {/* Filter Bar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { key: 'ALL', label: 'All Stages' },
                      { key: 'BILL_PENDING', label: `Bill Pending (${summary.billPending})` },
                      { key: 'DISPUTED', label: `Needs Revision (${summary.disputed ?? 0})` },
                      { key: 'IN_PROGRESS', label: `In Progress (${summary.inProgress})` },
                      { key: 'ISSUED', label: `Issued Bills (${summary.issued})` },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => setStageTab(t.key)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                        stageTab === t.key
                          ? t.key === 'DISPUTED'
                            ? 'bg-rose-600 text-white border-rose-600'
                            : 'bg-slate-900 text-white border-slate-900 dark:bg-blue-600 dark:border-blue-600'
                          : t.key === 'DISPUTED' && (summary.disputed ?? 0) > 0
                            ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-500/40 hover:bg-rose-100'
                            : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5 pointer-events-none" />
                  <TextInput
                    value={queueSearch}
                    onChange={(e) => setQueueSearch(e.target.value)}
                    placeholder="Search invoice, request #, branch..."
                    className="pl-8"
                  />
                </div>
              </div>

              <InlineError error={list.error} />

              {/* Queue Rows */}
              {list.loading ? (
                <div className="flex items-center justify-center py-14 text-xs text-slate-500">
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Loading billing queue...
                </div>
              ) : list.items.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 py-14 text-center space-y-1.5">
                  <FileSpreadsheet className="w-8 h-8 text-slate-300 dark:text-slate-700 mx-auto" />
                  <div className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                    No billing items match this view
                  </div>
                  <p className="text-xs text-slate-500">
                    Try switching tabs or clearing your branch/search filter.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-800/70 text-[10.5px] uppercase text-slate-500 dark:text-slate-400">
                      <tr>
                        <th className="text-left px-3 py-2.5 font-bold">Request &amp; Date</th>
                        <th className="text-left px-3 py-2.5 font-bold">Business &amp; Branch</th>
                        <th className="text-left px-3 py-2.5 font-bold">Service &amp; Parts</th>
                        <th className="text-right px-3 py-2.5 font-bold">Amount (₹)</th>
                        <th className="text-left px-3 py-2.5 font-bold">Billing Status</th>
                        <th className="text-right px-3 py-2.5 font-bold">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {list.items.map((row) => {
                        const isWarrantyCovered =
                          row.billingStage === 'WARRANTY_COVERED';
                        const isPendingBill =
                          row.billingStage === 'BILL_PENDING' && !row.isWarrantyReopen;
                        const isDisputed = row.billingStage === 'DISPUTED' && row.invoice;
                        const isIssued = row.billingStage === 'ISSUED' && row.invoice;
                        return (
                          <tr
                            key={row.id}
                            className={`transition-colors ${
                              isDisputed
                                ? 'bg-rose-50/45 dark:bg-rose-500/8 hover:bg-rose-50/80 dark:hover:bg-rose-500/12'
                                : isPendingBill
                                  ? 'bg-amber-50/35 dark:bg-amber-500/5 hover:bg-amber-50/70 dark:hover:bg-amber-500/10'
                                  : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                            }`}
                          >
                            <td className="px-3 py-3 align-top whitespace-nowrap">
                              <div className="font-mono font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                                <span>{row.invoice ? row.invoice.invoiceNumber : row.requestNumber}</span>
                                {row.invoice && (row.invoice.revisionNumber ?? 1) > 1 && (
                                  <span className="px-1 py-0.5 rounded bg-blue-500/15 text-blue-700 dark:text-blue-300 text-[9.5px] font-bold">
                                    Rev {row.invoice.revisionNumber}
                                  </span>
                                )}
                              </div>
                              <div className="text-[10.5px] text-slate-500 mt-0.5">
                                {row.invoice
                                  ? `WO: ${row.requestNumber}`
                                  : `Created ${ago(row.createdAt, now)}`}
                              </div>
                              {row.verifiedAt && !row.invoice && (
                                <div className="text-[10px] text-emerald-700 dark:text-emerald-400 mt-0.5">
                                  Completed {formatDate(row.verifiedAt)}
                                </div>
                              )}
                            </td>

                            <td className="px-3 py-3 align-top">
                              <div className="font-semibold text-slate-900 dark:text-white">
                                {row.organization.displayName}
                              </div>
                              <div className="text-[11px] text-slate-600 dark:text-slate-300">
                                {row.branch.name}{' '}
                                <span className="font-mono text-[10px] text-slate-400">
                                  ({row.branch.code})
                                </span>
                              </div>
                              <div className="text-[10.5px] text-slate-400">
                                {row.branch.city}, {row.branch.state}
                              </div>
                            </td>

                            <td className="px-3 py-3 align-top">
                              <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5 flex-wrap">
                                <Wrench className="w-3 h-3 text-slate-400 flex-shrink-0" />
                                <span>{row.serviceTitle}</span>
                                {row.isWarrantyReopen && (
                                  <WarrantyBadge reopenCount={row.reopenCount} freeLabel />
                                )}
                                {row.resolution === 'NEW_FAULT_NOT_COVERED' && <NewFaultBadge />}
                              </div>
                              <div className="text-[10.5px] text-slate-500 mt-0.5">
                                {row.technicianName
                                  ? `Tech: ${row.technicianName}`
                                  : 'Technician not assigned yet'}
                              </div>
                              {row.partsSummary.totalActive > 0 && (
                                <div className="text-[10px] mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium">
                                  {row.partsSummary.totalActive} spare part(s)
                                  {row.partsSummary.pendingVerification > 0 && (
                                    <span className="text-amber-700 dark:text-amber-300 font-bold">
                                      ({row.partsSummary.pendingVerification} needs verify)
                                    </span>
                                  )}
                                </div>
                              )}
                            </td>

                            <td className="px-3 py-3 align-top text-right whitespace-nowrap">
                              {row.invoice ? (
                                <div>
                                  <div className="font-extrabold text-slate-900 dark:text-white">
                                    {formatInrFromPaise(row.invoice.totalPaise)}
                                  </div>
                                  <div className="text-[10px] text-slate-500">
                                    Base {formatInrFromPaise(row.invoice.subtotalPaise)} + GST
                                  </div>
                                </div>
                              ) : row.isWarrantyReopen ? (
                                <div>
                                  <div className="font-bold text-emerald-700 dark:text-emerald-400">
                                    Free Warranty
                                  </div>
                                  <div className="text-[10px] text-slate-400">
                                    {row.rootInvoice
                                      ? `Under ${row.rootInvoice.invoiceNumber}`
                                      : row.reopenedFromRequestNumber
                                        ? `Same bill as ${row.reopenedFromRequestNumber}`
                                        : 'Original bill covers'}
                                  </div>
                                </div>
                              ) : (
                                <div>
                                  <div className="font-semibold text-slate-700 dark:text-slate-200">
                                    {formatInrFromPaise(row.catalogServicePricePaise)}
                                  </div>
                                  <div className="text-[10px] text-slate-400">
                                    Catalog svc rate
                                  </div>
                                </div>
                              )}
                            </td>

                            <td className="px-3 py-3 align-top space-y-1">
                              <div>
                                <BillingStageBadge
                                  stage={row.billingStage}
                                  invoiceStatus={row.invoice?.status}
                                />
                              </div>
                              {isDisputed && row.invoice?.rejectionReason && (
                                <div
                                  className="text-[10.5px] text-rose-700 dark:text-rose-300 font-medium max-w-[200px] truncate"
                                  title={row.invoice.rejectionReason}
                                >
                                  &ldquo;{row.invoice.rejectionReason}&rdquo;
                                </div>
                              )}
                              {row.billingStage === 'IN_PROGRESS' && (
                                <div>
                                  <WorkOrderStatusBadge status={row.workOrderStatus} />
                                </div>
                              )}
                            </td>

                            <td className="px-3 py-3 align-top text-right whitespace-nowrap">
                              <div className="flex items-center justify-end gap-1.5">
                                {row.isWarrantyReopen && (
                                  <Button
                                    variant="ghost"
                                    icon={<History className="w-3.5 h-3.5 text-emerald-600" />}
                                    onClick={() => setAuditWorkOrderId(row.id)}
                                  >
                                    Audit
                                  </Button>
                                )}
                                {isPendingBill ? (
                                  <Button
                                    variant="primary"
                                    icon={<Receipt className="w-3.5 h-3.5" />}
                                    onClick={() => setIssueWorkOrderId(row.id)}
                                  >
                                    Verify &amp; Issue Bill
                                  </Button>
                                ) : isWarrantyCovered ? (
                                  row.rootInvoice ? (
                                    <Button
                                      variant="secondary"
                                      icon={<ExternalLink className="w-3.5 h-3.5" />}
                                      onClick={() => setViewInvoiceId(row.rootInvoice!.id)}
                                    >
                                      Original Bill
                                    </Button>
                                  ) : (
                                    <Button
                                      variant="secondary"
                                      onClick={() => setInspectWorkOrderId(row.id)}
                                    >
                                      Inspect Job
                                    </Button>
                                  )
                                ) : isDisputed ? (
                                  <>
                                    <Button
                                      variant="primary"
                                      icon={<PencilLine className="w-3.5 h-3.5" />}
                                      onClick={() => setReissueInvoiceId(row.invoice!.id)}
                                    >
                                      Edit &amp; Reissue
                                    </Button>
                                    <Button
                                      variant="secondary"
                                      icon={<ExternalLink className="w-3.5 h-3.5" />}
                                      onClick={() => setViewInvoiceId(row.invoice!.id)}
                                    >
                                      View
                                    </Button>
                                  </>
                                ) : isIssued ? (
                                  <>
                                    <Button
                                      variant="secondary"
                                      icon={<ExternalLink className="w-3.5 h-3.5" />}
                                      onClick={() => setViewInvoiceId(row.invoice!.id)}
                                    >
                                      View Bill
                                    </Button>
                                    <Button
                                      variant="ghost"
                                      loading={downloadingPdfId === row.invoice!.id}
                                      icon={<Download className="w-3.5 h-3.5 text-blue-600" />}
                                      onClick={() =>
                                        handlePdfDownload(
                                          row.invoice!.id,
                                          row.invoice!.invoiceNumber,
                                        )
                                      }
                                    >
                                      PDF
                                    </Button>
                                  </>
                                ) : (
                                  <Button
                                    variant="secondary"
                                    onClick={() => setInspectWorkOrderId(row.id)}
                                  >
                                    Inspect Job
                                  </Button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {list.hasMore && !list.loading && (
                <LoadMore onVisible={list.loadMore} itemCount={list.items.length}>
                  {list.loadingMore && (
                    <div className="flex items-center justify-center py-3 text-xs text-slate-400">
                      <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                      Loading more...
                    </div>
                  )}
                </LoadMore>
              )}
            </div>
          </Panel>
        </section>
      </div>

      {/* Verify Charges, Parts & Issue Official Mubryx Invoice Modal */}
      {issueWorkOrderId && (
        <BillIssueModal
          key={issueWorkOrderId}
          workOrderId={issueWorkOrderId}
          onClose={() => {
            setIssueWorkOrderId(null);
            handleRefreshAll();
          }}
          onIssued={() => {
            handleRefreshAll();
          }}
        />
      )}

      {/* Issued Invoice Viewer / Settle / PDF Download Drawer */}
      {viewInvoiceId && (
        <InvoiceDetailDrawer
          key={viewInvoiceId}
          invoiceId={viewInvoiceId}
          onClose={() => setViewInvoiceId(null)}
          onUpdated={() => {
            handleRefreshAll();
          }}
          onReissue={(invId) => {
            setViewInvoiceId(null);
            setReissueInvoiceId(invId);
          }}
        />
      )}

      {/* Edit & Reissue Rejected Invoice Modal */}
      {reissueInvoiceId && (
        <BillReissueModal
          key={reissueInvoiceId}
          invoiceId={reissueInvoiceId}
          onClose={() => setReissueInvoiceId(null)}
          onReissued={() => {
            handleRefreshAll();
          }}
        />
      )}

      {/* Existing Field Job Drawer when inspecting In-Progress requests */}
      {inspectWorkOrderId && (
        <WorkOrderDrawer
          id={inspectWorkOrderId}
          onClose={() => setInspectWorkOrderId(null)}
          onChanged={() => {
            handleRefreshAll();
          }}
          onSelectWorkOrder={(nextId) => setInspectWorkOrderId(nextId)}
        />
      )}

      {auditWorkOrderId && (
        <WarrantyAuditDrawer
          workOrderId={auditWorkOrderId}
          onClose={() => setAuditWorkOrderId(null)}
          onOpenWorkOrder={(nextId) => setInspectWorkOrderId(nextId)}
        />
      )}
    </div>
  );
}
