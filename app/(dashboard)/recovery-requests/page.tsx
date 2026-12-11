"use client";

import { RecoveryRequestsPanel } from '@/components/b2b/RecoveryRequestsPanel';

export default function RecoveryRequestsPage() {
  return (
    <div className="space-y-4 pb-12">
      <div className="pb-3 border-b border-slate-200 dark:border-slate-800">
        <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">Recovery requests</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          Business owners who lost access to their sign-in. Verify the person before resolving.
        </p>
      </div>
      <RecoveryRequestsPanel />
    </div>
  );
}
