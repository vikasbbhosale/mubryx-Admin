"use client";

import { WorkOrderWorkspace, type WorkspaceView } from '@/components/b2b/service-requests/WorkOrderWorkspace';

const VIEW: WorkspaceView = {
  title: 'Service requests',
  description:
    'Requests raised by business members, by business and branch. Open one to review photos, act on it or add a note.',
  tabs: [
    { value: 'OPEN', label: 'Open', statuses: 'OPEN' },
    { value: 'WARRANTY', label: 'Warranty reopens', statuses: 'ALL', warranty: true },
    { value: 'PENDING_ASSIGNMENT', label: 'Waiting for technician', statuses: 'PENDING_ASSIGNMENT' },
    { value: 'ON_HOLD', label: 'On hold', statuses: 'ON_HOLD' },
    { value: 'CANCELLED', label: 'Cancelled', statuses: 'CANCELLED' },
    { value: 'ALL', label: 'All', statuses: 'ALL' },
  ],
  stats: [
    { label: 'Open', statuses: 'OPEN', tone: 'text-slate-900 dark:text-white' },
    { label: 'Waiting for technician', statuses: 'PENDING_ASSIGNMENT', tone: 'text-amber-600 dark:text-amber-400' },
    { label: 'On hold', statuses: 'ON_HOLD', tone: 'text-violet-600 dark:text-violet-400' },
    { label: 'All time', statuses: 'ALL', tone: 'text-slate-500 dark:text-slate-400' },
  ],
  showOldestPending: true,
  emptyTitle: 'No requests here',
  emptyHint: (t) =>
    t.value === 'OPEN' ? 'Nothing is waiting on Mubryx for this selection.' : 'Try another status or branch.',
};

export default function ServiceRequestsPage() {
  return <WorkOrderWorkspace view={VIEW} />;
}
