'use client';

import { ArrowUpDown, RotateCcw, Search, Sparkles, X } from 'lucide-react';
import type {
  AvailabilityFilter,
  CatalogCategory,
  CatalogSubCategory,
  PopularFilter,
  ServiceFilterState,
  SortByOption,
  SortOrderOption,
} from '../types';

interface Props {
  filters: ServiceFilterState;
  searchInput: string;
  onSearchChange: (value: string) => void;
  onFilterChange: (patch: Partial<ServiceFilterState>) => void;
  onClearFilters: () => void;
  categories: CatalogCategory[];
  subCategories: CatalogSubCategory[];
}

export function ServiceFilters({
  filters,
  searchInput,
  onSearchChange,
  onFilterChange,
  onClearFilters,
  categories,
  subCategories,
}: Props) {
  const scopedSubCategories =
    filters.categoryId !== 'ALL'
      ? subCategories.filter((s) => s.categoryId === filters.categoryId)
      : subCategories;

  const hasActiveFilters =
    filters.categoryId !== 'ALL' ||
    filters.subCategoryId !== 'ALL' ||
    filters.availability !== 'all' ||
    filters.popular !== 'all' ||
    filters.search.trim() !== '' ||
    filters.sortBy !== 'updatedAt' ||
    filters.sortOrder !== 'desc';

  const sortValue = `${filters.sortBy}:${filters.sortOrder}`;

  const handleSortChange = (raw: string) => {
    const [sortBy, sortOrder] = raw.split(':') as [SortByOption, SortOrderOption];
    onFilterChange({ sortBy, sortOrder });
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 space-y-2.5">
      <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2.5">
        {/* Global search */}
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search by service name, description, or tag..."
            aria-label="Search services"
            className="w-full pl-9 pr-8 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-blue-500"
          />
          {searchInput && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Sort selector */}
        <div className="flex items-center gap-2">
          <div className="relative flex items-center">
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
            <select
              value={sortValue}
              onChange={(e) => handleSortChange(e.target.value)}
              aria-label="Sort services"
              className="pl-8 pr-6 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-500 cursor-pointer"
            >
              <option value="updatedAt:desc">Recently updated</option>
              <option value="updatedAt:asc">Oldest updated</option>
              <option value="title:asc">Name (A → Z)</option>
              <option value="title:desc">Name (Z → A)</option>
              <option value="price:asc">Price (Low → High)</option>
              <option value="price:desc">Price (High → Low)</option>
            </select>
          </div>

          <select
            value={filters.limit}
            onChange={(e) => onFilterChange({ limit: Number(e.target.value) })}
            aria-label="Rows per page"
            className="px-2.5 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none focus:border-blue-500 cursor-pointer"
          >
            <option value={15}>15 / page</option>
            <option value={25}>25 / page</option>
            <option value={50}>50 / page</option>
            <option value={100}>100 / page</option>
          </select>
        </div>
      </div>

      {/* Filter pills row */}
      <div className="flex flex-wrap items-center gap-2">
        {/* Category select (handy on mobile/collapsed sidebar) */}
        <select
          value={filters.categoryId}
          onChange={(e) => onFilterChange({ categoryId: e.target.value, subCategoryId: 'ALL' })}
          aria-label="Filter by category"
          className="px-2.5 py-1 text-xs rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-blue-500 cursor-pointer"
        >
          <option value="ALL">All categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        {scopedSubCategories.length > 0 && (
          <select
            value={filters.subCategoryId}
            onChange={(e) => onFilterChange({ subCategoryId: e.target.value })}
            aria-label="Filter by subcategory"
            className="px-2.5 py-1 text-xs rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-blue-500 cursor-pointer"
          >
            <option value="ALL">All subcategories</option>
            {scopedSubCategories.map((sc) => (
              <option key={sc.id} value={sc.id}>
                {sc.name}
              </option>
            ))}
          </select>
        )}

        <select
          value={filters.availability}
          onChange={(e) =>
            onFilterChange({ availability: e.target.value as AvailabilityFilter })
          }
          aria-label="Filter by status"
          className="px-2.5 py-1 text-xs rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-blue-500 cursor-pointer"
        >
          <option value="all">All statuses</option>
          <option value="live">Live (Bookable)</option>
          <option value="paused">Paused</option>
          <option value="blocked">Blocked by parent</option>
        </select>

        <button
          type="button"
          onClick={() =>
            onFilterChange({
              popular: (filters.popular === 'popular' ? 'all' : 'popular') as PopularFilter,
            })
          }
          className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
            filters.popular === 'popular'
              ? 'bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300'
              : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Sparkles className="w-3 h-3" />
          <span>Featured</span>
        </button>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={onClearFilters}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer ml-auto"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Clear filters</span>
          </button>
        )}
      </div>
    </div>
  );
}
