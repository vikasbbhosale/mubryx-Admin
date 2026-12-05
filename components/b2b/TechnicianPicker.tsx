'use client';

import { useEffect, useState } from 'react';
import { Loader2, Search, UserCheck } from 'lucide-react';
import { TextInput } from './ui';

export interface PickedTechnician {
  id: string;
  fullName: string;
  phone: string;
  currentCity: string;
  pinCode: string;
}

/**
 * Search approved technicians (existing /api/technicians gateway) and pick
 * one to dedicate to a business. Debounced; aborts stale searches.
 */
export function TechnicianPicker({
  value,
  onChange,
}: {
  value: PickedTechnician | null;
  onChange: (t: PickedTechnician | null) => void;
}) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PickedTechnician[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      setError(null);
      try {
        const params = new URLSearchParams({ search: q, status: 'APPROVED', limit: '8' });
        const res = await fetch(`/api/technicians?${params}`, { signal: controller.signal });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(json?.message || 'Search failed.');
        type Row = {
          id: string;
          fullName: string;
          phone?: string;
          user?: { phone?: string };
          currentCity?: string;
          pinCode?: string;
        };
        const items: Row[] = Array.isArray(json?.items) ? json.items : [];
        setResults(
          items.map((t) => ({
            id: t.id,
            fullName: t.fullName,
            phone: t.phone || t.user?.phone || '',
            currentCity: t.currentCity || '',
            pinCode: t.pinCode || '',
          })),
        );
      } catch (err) {
        const e = err as Error;
        if (e?.name !== 'AbortError') setError(e?.message || 'Search failed.');
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  if (value) {
    return (
      <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-blue-200 dark:border-blue-500/30 bg-blue-50/60 dark:bg-blue-500/10">
        <div className="flex items-center gap-2 min-w-0">
          <UserCheck className="w-4 h-4 text-blue-600 dark:text-blue-400 flex-shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
              {value.fullName}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {[value.currentCity, value.pinCode && `PIN ${value.pinCode}`]
                .filter(Boolean)
                .join(', ') || value.id}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onChange(null)}
          className="text-[11px] font-semibold text-blue-700 dark:text-blue-300 hover:underline cursor-pointer"
        >
          Change
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <div className="relative">
        <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
        <TextInput
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search approved technicians by name, phone or city"
          className="pl-8"
          aria-label="Search technicians"
        />
        {searching && query.trim().length >= 2 && (
          <Loader2 className="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 animate-spin text-slate-400" />
        )}
      </div>
      {error && <div className="text-[11px] text-rose-600">{error}</div>}
      {query.trim().length >= 2 && results.length > 0 && (
        <ul className="max-h-48 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-700 divide-y divide-slate-100 dark:divide-slate-800">
          {results.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                onClick={() => {
                  onChange(t);
                  setQuery('');
                  setResults([]);
                }}
                className="w-full text-left px-2.5 py-2 hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer"
              >
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  {t.fullName}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {[t.phone, t.currentCity, t.pinCode && `PIN ${t.pinCode}`]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
      {query.trim().length >= 2 && !searching && !error && results.length === 0 && (
        <div className="text-[11px] text-slate-400">No approved technicians match.</div>
      )}
    </div>
  );
}
