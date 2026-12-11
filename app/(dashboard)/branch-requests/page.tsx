"use client";

import { BranchRequestsPanel } from '@/components/b2b/BranchRequestsPanel';

export default function BranchRequestsPage() {
  return (
    <div className="space-y-4 pb-12">
      <div className="pb-3 border-b border-slate-200 dark:border-slate-800">
        <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">Branch requests</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          Branches that business owners added and that need verification before members can raise requests there.
        </p>
      </div>
      <BranchRequestsPanel />
    </div>
  );
}
