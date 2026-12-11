"use client";

import { Info } from 'lucide-react';
import { WorkOrderWorkspace, type WorkspaceView } from '@/components/b2b/service-requests/WorkOrderWorkspace';

const VIEW: WorkspaceView = {
  title: 'Business billing',
  description:
    'Work the business has verified is ready to bill. Each verified job is reconciled and invoiced once, to the branch’s billing contact.',
  tabs: [
    { value: 'READY', label: 'Ready for billing', statuses: 'VERIFIED' },
    { value: 'CLOSED', label: 'Closed', statuses: 'CLOSED' },
    { value: 'DISPUTED', label: 'Disputed', statuses: 'DISPUTED' },
  ],
  stats: [
    { label: 'Ready for billing', statuses: 'VERIFIED', tone: 'text-emerald-600 dark:text-emerald-400' },
    { label: 'Disputed', statuses: 'DISPUTED', tone: 'text-rose-600 dark:text-rose-400' },
    { label: 'Closed', statuses: 'CLOSED', tone: 'text-slate-500 dark:text-slate-400' },
  ],
  notice: (
    <p className="flex items-start gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-[11px] text-slate-600 dark:text-slate-300">
      <Info className="w-3.5 h-3.5 mt-px flex-shrink-0 text-slate-400" />
      Only work the business has verified reaches billing. Pricing against the contract and issuing numbered invoices
      are not available yet; this queue shows what will be billed.
    </p>
  ),
  emptyTitle: 'Nothing to bill',
  emptyHint: () => 'Jobs land here after the business verifies the technician’s work.',
};

export default function BusinessBillingPage() {
  return <WorkOrderWorkspace view={VIEW} />;
}
