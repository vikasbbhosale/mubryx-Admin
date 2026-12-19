'use client';

import { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  History,
  ImageOff,
  Layers,
  Loader2,
  Power,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import {
  formatInr,
  resolvePreviewImageUrl,
  type CatalogServiceItem,
} from '../types';

interface Props {
  items: CatalogServiceItem[];
  loading: boolean;
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  selectedServiceId: string | null;
  togglingId: string | null;
  onEdit: (service: CatalogServiceItem) => void;
  onViewHistory: (service: CatalogServiceItem) => void;
  onToggleActive: (service: CatalogServiceItem) => void;
  onTogglePopular: (service: CatalogServiceItem) => void;
  onPageChange: (nextPage: number) => void;
  onClearFilters: () => void;
}

function ServiceThumbnail({ image, title }: { image: string | null; title: string }) {
  const [failed, setFailed] = useState(false);
  const src = resolvePreviewImageUrl(image);

  if (!src || failed) {
    return (
      <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0 text-slate-400">
        <ImageOff className="w-4 h-4" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={title}
      loading="lazy"
      onError={() => setFailed(true)}
      className="w-10 h-10 rounded-lg object-cover border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 shrink-0"
    />
  );
}

function EffectiveStatusPill({ service }: { service: CatalogServiceItem }) {
  if (!service.isActive) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/20">
        <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
        Paused
      </span>
    );
  }
  if (!service.effectiveIsActive) {
    return (
      <span
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/20"
        title={service.blockedReasons.join(' ')}
      >
        <ShieldAlert className="w-3 h-3 shrink-0" />
        Blocked
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/20">
      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
      Live
    </span>
  );
}

function formatUpdated(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function ServiceTable({
  items,
  loading,
  total,
  page,
  limit,
  totalPages,
  selectedServiceId,
  togglingId,
  onEdit,
  onViewHistory,
  onToggleActive,
  onTogglePopular,
  onPageChange,
  onClearFilters,
}: Props) {
  const startRow = total === 0 ? 0 : (page - 1) * limit + 1;
  const endRow = Math.min(total, page * limit);

  if (loading && items.length === 0) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="p-3.5 flex items-center gap-3 animate-pulse">
              <div className="w-10 h-10 rounded-lg bg-slate-200 dark:bg-slate-800 shrink-0" />
              <div className="flex-1 space-y-1.5">
                <div className="h-3.5 w-1/3 rounded bg-slate-200 dark:bg-slate-800" />
                <div className="h-2.5 w-1/4 rounded bg-slate-100 dark:bg-slate-800/60" />
              </div>
              <div className="h-4 w-16 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-6 w-14 rounded bg-slate-100 dark:bg-slate-800/60" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-12 text-center space-y-2.5">
        <Layers className="w-9 h-9 text-slate-300 dark:text-slate-600 mx-auto" />
        <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
          No services match your current filters
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Try clearing your search or choosing another category, subcategory, or status.
        </p>
        <button
          type="button"
          onClick={onClearFilters}
          className="mt-2 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
        >
          Reset Filters
        </button>
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
      {/* Desktop / Tablet Table */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <th className="py-2.5 pl-4 pr-3">Service</th>
              <th className="py-2.5 px-3">Category</th>
              <th className="py-2.5 px-3 text-right">Base Price</th>
              <th className="py-2.5 px-3 text-right">Selling Price</th>
              <th className="py-2.5 px-3">Duration</th>
              <th className="py-2.5 px-3">Status</th>
              <th className="py-2.5 px-3">Updated</th>
              <th className="py-2.5 pl-3 pr-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
            {items.map((service) => {
              const isSelected = selectedServiceId === service.id;
              const hasDiscount =
                service.discountPrice !== null &&
                service.discountPrice !== undefined &&
                service.discountPrice < service.price;
              const isBusy = togglingId === service.id;

              return (
                <tr
                  key={service.id}
                  onClick={() => onEdit(service)}
                  className={`transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-blue-50/70 dark:bg-blue-950/30'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <td className="py-2.5 pl-4 pr-3 max-w-[300px]">
                    <div className="flex items-center gap-3 min-w-0">
                      <ServiceThumbnail image={service.image} title={service.title} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-slate-900 dark:text-white truncate">
                            {service.title}
                          </span>
                          {service.isPopular && (
                            <span
                              title="Featured / Popular"
                              className="inline-flex items-center text-amber-500 shrink-0"
                            >
                              <Sparkles className="w-3 h-3" />
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                          {service.parent ? (
                            <span className="truncate">Variant of {service.parent.title}</span>
                          ) : service.childCount > 0 ? (
                            <span>{service.childCount} variant{service.childCount === 1 ? '' : 's'}</span>
                          ) : service.tag ? (
                            <span className="truncate">{service.tag}</span>
                          ) : (
                            <span className="font-mono opacity-70 truncate">v{service.version}</span>
                          )}
                        </div>
                      </div>
                    </div>
                  </td>

                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <div className="text-slate-800 dark:text-slate-200 font-medium">
                      {service.Category?.name || '—'}
                    </div>
                    {service.subCategory && (
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        {service.subCategory.name}
                      </div>
                    )}
                  </td>

                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {formatInr(service.price)}
                  </td>

                  <td className="py-2.5 px-3 text-right whitespace-nowrap">
                    <div className="font-mono font-bold tabular-nums text-slate-900 dark:text-white">
                      {formatInr(service.effectivePrice)}
                    </div>
                    {hasDiscount && service.discountPercent !== null && (
                      <span className="inline-block text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                        {service.discountPercent}% off
                      </span>
                    )}
                  </td>

                  <td className="py-2.5 px-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3 text-slate-400" />
                      {service.duration}
                    </span>
                  </td>

                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <EffectiveStatusPill service={service} />
                  </td>

                  <td className="py-2.5 px-3 whitespace-nowrap text-[11px] text-slate-500 dark:text-slate-400">
                    {formatUpdated(service.updatedAt)}
                  </td>

                  <td
                    className="py-2.5 pl-3 pr-4 text-right whitespace-nowrap"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onEdit(service)}
                        title="Edit service"
                        aria-label={`Edit ${service.title}`}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onTogglePopular(service)}
                        disabled={isBusy}
                        title={service.isPopular ? 'Remove from featured' : 'Mark as featured'}
                        aria-label={service.isPopular ? 'Unfeature service' : 'Feature service'}
                        className={`p-1.5 rounded-lg cursor-pointer transition-colors disabled:opacity-50 ${
                          service.isPopular
                            ? 'text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                            : 'text-slate-400 hover:text-amber-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onViewHistory(service)}
                        title="View change history"
                        aria-label={`History for ${service.title}`}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <History className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleActive(service)}
                        disabled={isBusy}
                        title={service.isActive ? 'Pause service' : 'Activate service'}
                        aria-label={service.isActive ? `Pause ${service.title}` : `Activate ${service.title}`}
                        className={`p-1.5 rounded-lg cursor-pointer transition-colors disabled:opacity-50 ${
                          service.isActive
                            ? 'text-emerald-600 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40'
                            : 'text-rose-600 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                        }`}
                      >
                        {isBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Power className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile Compact Cards */}
      <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
        {items.map((service) => {
          const isSelected = selectedServiceId === service.id;
          const isBusy = togglingId === service.id;
          return (
            <div
              key={service.id}
              onClick={() => onEdit(service)}
              className={`p-3.5 space-y-2.5 cursor-pointer ${
                isSelected ? 'bg-blue-50/70 dark:bg-blue-950/30' : ''
              }`}
            >
              <div className="flex items-start gap-3">
                <ServiceThumbnail image={service.image} title={service.title} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                      {service.title}
                    </h3>
                    <EffectiveStatusPill service={service} />
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {service.Category?.name}
                    {service.subCategory ? ` / ${service.subCategory.name}` : ''}
                  </p>
                </div>
              </div>
              <div
                className="flex items-center justify-between pt-1"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-baseline gap-2 font-mono">
                  <span className="text-sm font-bold text-slate-900 dark:text-white">
                    {formatInr(service.effectivePrice)}
                  </span>
                  {service.effectivePrice < service.price && (
                    <span className="text-[11px] line-through text-slate-400">
                      {formatInr(service.price)}
                    </span>
                  )}
                  <span className="text-[10px] text-slate-500 font-sans">· {service.duration}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onEdit(service)}
                    className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onToggleActive(service)}
                    className={`p-1.5 rounded-md border cursor-pointer disabled:opacity-50 ${
                      service.isActive
                        ? 'border-rose-200 dark:border-rose-800 text-rose-600'
                        : 'border-emerald-200 dark:border-emerald-800 text-emerald-600'
                    }`}
                  >
                    {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Power className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Pagination Footer */}
      <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
        <div>
          Showing <span className="font-semibold text-slate-900 dark:text-white font-mono">{startRow}–{endRow}</span>{' '}
          of <span className="font-semibold text-slate-900 dark:text-white font-mono">{total.toLocaleString('en-IN')}</span>{' '}
          services
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
            aria-label="Previous page"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Prev</span>
          </button>
          <span className="px-2 font-mono text-[11px]">
            Page <strong className="text-slate-900 dark:text-white">{page}</strong> / {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
            aria-label="Next page"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <span>Next</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
