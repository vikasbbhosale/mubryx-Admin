'use client';

import { useEffect, useState } from 'react';
import { Clock, Loader2, User } from 'lucide-react';
import type { ServiceAuditEntry } from '../types';

interface Props {
  serviceId: string;
  refreshKey?: number;
}

function formatValue(val: unknown): string {
  if (val === null || val === undefined || val === '') return '—';
  if (typeof val === 'boolean') return val ? 'Enabled' : 'Paused';
  if (Array.isArray(val)) return val.length ? val.join(', ') : 'None';
  if (typeof val === 'object') return JSON.stringify(val);
  return String(val);
}

export function ServiceHistory({ serviceId, refreshKey = 0 }: Props) {
  const reqKey = `${serviceId}:${refreshKey}`;
  const [state, setState] = useState<{
    key: string;
    items: ServiceAuditEntry[];
    error: string | null;
  }>({ key: '', items: [], error: null });

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    fetch(`/api/services/${encodeURIComponent(serviceId)}/history?page=1&limit=30`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data?.message || 'Failed to load change history');
        if (active) {
          setState({
            key: reqKey,
            items: Array.isArray(data?.items) ? data.items : [],
            error: null,
          });
        }
      })
      .catch((err: unknown) => {
        const e = err as { name?: string; message?: string };
        if (active && e?.name !== 'AbortError') {
          setState({ key: reqKey, items: [], error: e?.message || 'Unable to load history' });
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [serviceId, reqKey]);

  const loading = state.key !== reqKey;
  const { items, error } = state;

  if (loading) {
    return (
      <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin text-blue-500" />
        <span>Loading change history…</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300">
        {error}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
        No recorded edits yet for this service.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {items.map((entry) => {
        const changed = entry.details?.changedFields || [];
        const before = entry.details?.before || {};
        const after = entry.details?.after || {};
        const actor = entry.user?.name || entry.user?.phone || 'Administrator';
        const time = new Date(entry.createdAt).toLocaleString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        });

        return (
          <div
            key={entry.id}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3 space-y-2"
          >
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-semibold text-slate-900 dark:text-white">
                {entry.action.replace('ADMIN_SERVICE_', '').replace(/_/g, ' ')}
              </span>
              <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                <Clock className="w-3 h-3" />
                {time}
              </span>
            </div>

            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              <User className="w-3 h-3" />
              <span>{actor}</span>
              {entry.details?.version && (
                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  v{entry.details.version}
                </span>
              )}
            </div>

            {entry.details?.reason && (
              <p className="text-[11px] text-slate-600 dark:text-slate-300 italic">
                “{entry.details.reason}”
              </p>
            )}

            {changed.length > 0 && (
              <div className="pt-1.5 border-t border-slate-200/70 dark:border-slate-800 space-y-1">
                {changed.map((field) => (
                  <div key={field} className="text-[11px] grid grid-cols-[110px_1fr] gap-2">
                    <span className="font-mono text-slate-500 truncate">{field}</span>
                    <span className="text-slate-800 dark:text-slate-200 break-words">
                      <span className="line-through text-slate-400 mr-1.5">
                        {formatValue(before[field])}
                      </span>
                      → <span className="font-medium ml-1">{formatValue(after[field])}</span>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
