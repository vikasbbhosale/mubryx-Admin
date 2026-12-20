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

function getLiveMeta(service: CatalogServiceItem): {
  dotClass: string;
  label: string;
  isLive: boolean;
} {
  if (!service.isActive) {
    return {
      dotClass: 'bg-rose-500 ring-rose-500/25',
      label: 'Not Live (Paused)',
      isLive: false,
    };
  }
  if (!service.effectiveIsActive) {
    return {
      dotClass: 'bg-amber-500 ring-amber-500/25',
      label: `Not Live (Blocked): ${service.blockedReasons.join(' ')}`,
      isLive: false,
    };
  }
  return {
    dotClass: 'bg-emerald-500 ring-emerald-500/25',
    label: 'Live (Bookable)',
    isLive: true,
  };
}

function ServiceThumbnail({
  image,
  title,
  isLive,
}: {
  image: string | null;
  title: string;
  isLive: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const src = resolvePreviewImageUrl(image);

  if (!src || failed) {
    return (
      <div
        className={`w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0 text-slate-400 ${
          !isLive ? 'opacity-60 grayscale' : ''
        }`}
      >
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
      className={`w-10 h-10 rounded-xl object-cover border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 shrink-0 ${
        !isLive ? 'opacity-65 grayscale-[35%]' : ''
      }`}
    />
  );
}

function LiveDot({ service }: { service: CatalogServiceItem }) {
  const meta = getLiveMeta(service);
  return (
    <span
      className={`inline-block w-2 h-2 rounded-full ring-2 shrink-0 ${meta.dotClass}`}
      title={meta.label}
      aria-label={meta.label}
      role="status"
    />
  );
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
      <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar divide-y divide-slate-100 dark:divide-slate-800">
        {Array.from({ length: 10 }).map((_, idx) => (
          <div key={idx} className="px-4 py-3 flex items-center gap-3 animate-pulse">
            <div className="w-10 h-10 rounded-xl bg-slate-200 dark:bg-slate-800 shrink-0" />
            <div className="flex-1 space-y-1.5">
              <div className="h-3.5 w-2/5 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-2.5 w-1/4 rounded bg-slate-100 dark:bg-slate-800/60" />
            </div>
            <div className="h-4 w-16 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-7 w-24 rounded-lg bg-slate-100 dark:bg-slate-800/60" />
          </div>
        ))}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="flex-1 min-h-0 flex flex-col items-center justify-center p-12 text-center space-y-2.5">
        <span className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800/80 flex items-center justify-center">
          <Layers className="w-6 h-6 text-slate-400 dark:text-slate-500" />
        </span>
        <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
          No services match your current filters
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs">
          Try clearing your search or choosing another category, subcategory, or availability dot filter.
        </p>
        <button
          type="button"
          onClick={onClearFilters}
          className="mt-1 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 transition-colors cursor-pointer"
        >
          Reset Filters
        </button>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* Scrollable Inner Table Region */}
      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-auto custom-scrollbar">
        {/* Desktop / Tablet Table (no Updated column, no Status pill column — green/red dot inline) */}
        <table className="hidden md:table w-full text-left border-collapse">
          <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-slate-950/95 backdrop-blur-xs">
            <tr className="border-b border-slate-200 dark:border-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <th className="py-2.5 pl-4 pr-3">Service</th>
              <th className="py-2.5 px-2.5">Category</th>
              <th className="py-2.5 px-2.5 text-right whitespace-nowrap">Base</th>
              <th className="py-2.5 px-2.5 text-right whitespace-nowrap">Selling</th>
              <th className="py-2.5 px-2.5 whitespace-nowrap">Duration</th>
              <th className="py-2.5 pl-2 pr-4 text-right whitespace-nowrap">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-xs">
            {items.map((service) => {
              const isSelected = selectedServiceId === service.id;
              const liveMeta = getLiveMeta(service);
              const hasDiscount =
                service.discountPrice !== null &&
                service.discountPrice !== undefined &&
                service.discountPrice < service.price;
              const isBusy = togglingId === service.id;

              return (
                <tr
                  key={service.id}
                  onClick={() => onEdit(service)}
                  className={`group transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-blue-50/80 dark:bg-blue-950/35 shadow-[inset_3px_0_0_0_#2563eb]'
                      : 'hover:bg-slate-50/90 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <td className="py-2.5 pl-4 pr-3 max-w-[320px]">
                    <div className="flex items-center gap-3 min-w-0">
                      <ServiceThumbnail
                        image={service.image}
                        title={service.title}
                        isLive={liveMeta.isLive}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 min-w-0">
                          <LiveDot service={service} />
                          <span
                            className={`font-semibold truncate ${
                              liveMeta.isLive
                                ? 'text-slate-900 dark:text-white'
                                : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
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
                        <div className="flex items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 pl-4 truncate">
                          {service.parent ? (
                            <span className="truncate">Variant of {service.parent.title}</span>
                          ) : service.childCount > 0 ? (
                            <span>
                              {service.childCount} variant{service.childCount === 1 ? '' : 's'}
                            </span>
                          ) : service.tag ? (
                            <span className="truncate">{service.tag}</span>
                          ) : (
                            <span className="font-mono opacity-65">v{service.version}</span>
                          )}
                        </div>
                      </div>
                    </div>
                  </td>

                  <td className="py-2.5 px-2.5 whitespace-nowrap max-w-[170px]">
                    <div className="text-slate-800 dark:text-slate-200 font-medium truncate">
                      {service.Category?.name || '—'}
                    </div>
                    {service.subCategory && (
                      <div className="text-[10px] text-indigo-600 dark:text-indigo-400 font-medium truncate">
                        {service.subCategory.name}
                      </div>
                    )}
                  </td>

                  <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-slate-400 dark:text-slate-500 whitespace-nowrap">
                    <span className={hasDiscount ? 'line-through' : ''}>
                      {formatInr(service.price)}
                    </span>
                  </td>

                  <td className="py-2.5 px-2.5 text-right whitespace-nowrap">
                    <div className="font-mono font-bold tabular-nums text-slate-900 dark:text-white leading-tight">
                      {formatInr(service.effectivePrice)}
                    </div>
                    {hasDiscount && service.discountPercent !== null && (
                      <span className="inline-block text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                        {service.discountPercent}% off
                      </span>
                    )}
                  </td>

                  <td className="py-2.5 px-2.5 whitespace-nowrap text-[11px] text-slate-600 dark:text-slate-300">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                      {service.duration}
                    </span>
                  </td>

                  <td
                    className="py-2.5 pl-2 pr-4 text-right whitespace-nowrap"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="inline-flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => onEdit(service)}
                        title="Edit service"
                        aria-label={`Edit ${service.title}`}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors cursor-pointer"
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
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                      >
                        <History className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleActive(service)}
                        disabled={isBusy}
                        title={service.isActive ? 'Pause service' : 'Activate service'}
                        aria-label={
                          service.isActive
                            ? `Pause ${service.title}`
                            : `Activate ${service.title}`
                        }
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

        {/* Mobile Compact Cards */}
        <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
          {items.map((service) => {
            const isSelected = selectedServiceId === service.id;
            const liveMeta = getLiveMeta(service);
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
                  <ServiceThumbnail
                    image={service.image}
                    title={service.title}
                    isLive={liveMeta.isLive}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <LiveDot service={service} />
                      <h3 className="text-xs font-semibold text-slate-900 dark:text-white leading-snug truncate">
                        {service.title}
                      </h3>
                      {service.isPopular && (
                        <Sparkles className="w-3 h-3 text-amber-500 shrink-0" />
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 pl-4 truncate">
                      {service.Category?.name}
                      {service.subCategory ? ` / ${service.subCategory.name}` : ''}
                    </p>
                  </div>
                </div>
                <div
                  className="flex items-center justify-between pt-0.5 pl-[52px]"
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
                    <span className="text-[10px] text-slate-500 font-sans">
                      · {service.duration}
                    </span>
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
                      {isBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Power className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Pinned Pagination Footer */}
      <div className="shrink-0 px-4 py-2.5 border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
        <div className="flex items-center gap-3 flex-wrap">
          <span>
            <span className="font-semibold text-slate-900 dark:text-white font-mono">
              {startRow}–{endRow}
            </span>{' '}
            of{' '}
            <span className="font-semibold text-slate-900 dark:text-white font-mono">
              {total.toLocaleString('en-IN')}
            </span>
          </span>
          <span className="hidden sm:inline-flex items-center gap-2.5 text-[10px] text-slate-500 dark:text-slate-400 pl-3 border-l border-slate-200 dark:border-slate-800">
            <span className="inline-flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              Live
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
              Not Live
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
              Blocked
            </span>
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
            aria-label="Previous page"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Prev</span>
          </button>
          <span className="px-2 font-mono text-[11px]">
            <strong className="text-slate-900 dark:text-white">{page}</strong> / {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
            aria-label="Next page"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <span>Next</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
