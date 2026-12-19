'use client';

import { FolderTree, Plus, RefreshCw } from 'lucide-react';
import type { ServicesSummary } from '../types';

interface Props {
  summary: ServicesSummary;
  totalFiltered: number;
  activeCategoryName?: string | null;
  refreshing: boolean;
  onRefresh: () => void;
  onCreateService: () => void;
  onManageCategories: () => void;
}

export function ServiceCatalogueHeader({
  summary,
  totalFiltered,
  activeCategoryName,
  refreshing,
  onRefresh,
  onCreateService,
  onManageCategories,
}: Props) {
  return (
    <div className="space-y-3 pb-3 border-b border-slate-200 dark:border-slate-800">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              Services
            </h1>
            <span className="px-2 py-0.5 rounded-md text-[11px] font-mono font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
              {activeCategoryName ? activeCategoryName : 'All Categories'} · {totalFiltered}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Manage pricing, descriptions, media, availability, and presentation across your service catalogue.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 transition-colors cursor-pointer"
            title="Refresh catalogue from server"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-blue-500' : ''}`} />
            <span>{refreshing ? 'Refreshing' : 'Refresh'}</span>
          </button>
          <button
            type="button"
            onClick={onManageCategories}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <FolderTree className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
            <span>Categories</span>
          </button>
          <button
            type="button"
            onClick={onCreateService}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-500 text-white shadow-xs transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Service</span>
          </button>
        </div>
      </div>

      {/* Compact catalogue statistics strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        <StatTile label="Total in Scope" value={summary.total} tone="neutral" />
        <StatTile label="Enabled" value={summary.active} tone="success" />
        <StatTile label="Paused" value={summary.inactive} tone="danger" />
        <StatTile
          label="Parent Blocked"
          value={summary.effectivelyUnavailable}
          tone={summary.effectivelyUnavailable > 0 ? 'warning' : 'neutral'}
        />
        <StatTile label="Featured" value={summary.popular} tone="info" />
      </div>
    </div>
  );
}

function StatTile({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: 'neutral' | 'success' | 'danger' | 'warning' | 'info';
}) {
  const valueClass = {
    neutral: 'text-slate-900 dark:text-white',
    success: 'text-emerald-600 dark:text-emerald-400',
    danger: 'text-rose-600 dark:text-rose-400',
    warning: 'text-amber-600 dark:text-amber-400',
    info: 'text-blue-600 dark:text-blue-400',
  }[tone];

  return (
    <div className="px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
        {label}
      </span>
      <span className={`text-sm font-bold font-mono tabular-nums ${valueClass}`}>
        {value.toLocaleString('en-IN')}
      </span>
    </div>
  );
}
