'use client';

import {
  ArrowUpDown,
  Edit3,
  FolderTree,
  Loader2,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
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
  totalFiltered: number;
  activeCategory: CatalogCategory | null;
  activeSubCategory: CatalogSubCategory | null;
  refreshing: boolean;
  togglingCatId: string | null;
  onSearchChange: (value: string) => void;
  onFilterChange: (patch: Partial<ServiceFilterState>) => void;
  onClearFilters: () => void;
  onRefresh: () => void;
  onCreateService: () => void;
  onManageCategories: () => void;
  onEditActiveCategory: () => void;
  onToggleActiveCategory: () => void;
  categories: CatalogCategory[];
  subCategories: CatalogSubCategory[];
}

const STATUS_OPTIONS: Array<{
  value: AvailabilityFilter;
  label: string;
  dotClass?: string;
}> = [
  { value: 'all', label: 'All' },
  { value: 'live', label: 'Live', dotClass: 'bg-emerald-500' },
  { value: 'paused', label: 'Not Live', dotClass: 'bg-rose-500' },
  { value: 'blocked', label: 'Blocked', dotClass: 'bg-amber-500' },
];

export function ServiceFilters({
  filters,
  searchInput,
  totalFiltered,
  activeCategory,
  activeSubCategory,
  refreshing,
  togglingCatId,
  onSearchChange,
  onFilterChange,
  onClearFilters,
  onRefresh,
  onCreateService,
  onManageCategories,
  onEditActiveCategory,
  onToggleActiveCategory,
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
    <div className="shrink-0 p-3.5 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/80 space-y-2.5">
      {/* Row 1: Search + Controls + Primary Action */}
      <div className="flex flex-wrap xl:flex-nowrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search services by name, description, or tag..."
            aria-label="Search services"
            className="w-full pl-9 pr-8 py-1.5 text-xs rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 transition-shadow"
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

        <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
          <div className="relative flex items-center">
            <ArrowUpDown className="w-3 h-3 text-slate-400 absolute left-2.5 pointer-events-none" />
            <select
              value={sortValue}
              onChange={(e) => handleSortChange(e.target.value)}
              aria-label="Sort services"
              className="pl-7 pr-5 py-1.5 text-xs rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-blue-500 cursor-pointer"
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
            className="px-2 py-1.5 text-xs rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-blue-500 cursor-pointer"
          >
            <option value={15}>15</option>
            <option value={25}>25</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
          </select>

          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            title="Refresh catalogue"
            aria-label="Refresh catalogue"
            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-blue-500' : ''}`} />
          </button>

          <button
            type="button"
            onClick={onManageCategories}
            title="Manage categories"
            aria-label="Manage categories"
            className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <FolderTree className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
            <span className="hidden 2xl:inline">Categories</span>
          </button>

          <button
            type="button"
            onClick={onCreateService}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-500 text-white shadow-xs transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Service</span>
          </button>
        </div>
      </div>

      {/* Row 2: Active Scope + Status Dot Filter Chips */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          {/* Current Scope Badge + inline category controls */}
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 text-xs max-w-full">
            {activeCategory && (
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  activeCategory.isActive ? 'bg-emerald-500' : 'bg-rose-500'
                }`}
                title={activeCategory.isActive ? 'Category Live' : 'Category Paused'}
              />
            )}
            <span className="font-semibold text-slate-900 dark:text-white truncate max-w-[200px]">
              {activeSubCategory
                ? `${activeCategory?.name || ''} / ${activeSubCategory.name}`
                : activeCategory?.name || 'All Services'}
            </span>
            <span className="font-mono text-[10px] font-semibold text-slate-500 dark:text-slate-400 px-1 rounded bg-slate-100 dark:bg-slate-800">
              {totalFiltered.toLocaleString('en-IN')}
            </span>
            {activeCategory && (
              <div className="inline-flex items-center gap-0.5 ml-1 pl-1.5 border-l border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={onEditActiveCategory}
                  title={`Edit ${activeCategory.name}`}
                  aria-label={`Edit ${activeCategory.name}`}
                  className="p-0.5 rounded text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer"
                >
                  <Edit3 className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  disabled={togglingCatId === activeCategory.id}
                  onClick={onToggleActiveCategory}
                  title={activeCategory.isActive ? 'Pause category' : 'Resume category'}
                  aria-label={activeCategory.isActive ? 'Pause category' : 'Resume category'}
                  className={`p-0.5 rounded cursor-pointer disabled:opacity-50 ${
                    activeCategory.isActive
                      ? 'text-slate-400 hover:text-rose-600 dark:hover:text-rose-400'
                      : 'text-emerald-600 hover:text-emerald-500'
                  }`}
                >
                  {togglingCatId === activeCategory.id ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : activeCategory.isActive ? (
                    <PauseCircle className="w-3 h-3" />
                  ) : (
                    <PlayCircle className="w-3 h-3" />
                  )}
                </button>
              </div>
            )}
          </div>

          {/* Mobile/tablet fallback category selectors */}
          <div className="flex lg:hidden items-center gap-1.5">
            <select
              value={filters.categoryId}
              onChange={(e) =>
                onFilterChange({ categoryId: e.target.value, subCategoryId: 'ALL' })
              }
              aria-label="Filter by category"
              className="px-2 py-1 text-[11px] rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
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
                className="px-2 py-1 text-[11px] rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <option value="ALL">All subcategories</option>
                {scopedSubCategories.map((sc) => (
                  <option key={sc.id} value={sc.id}>
                    {sc.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Status dot chips + Featured toggle */}
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-200/60 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800">
            {STATUS_OPTIONS.map((opt) => {
              const active = filters.availability === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onFilterChange({ availability: opt.value })}
                  className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] font-medium transition-all cursor-pointer ${
                    active
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {opt.dotClass && (
                    <span className={`w-1.5 h-1.5 rounded-full ${opt.dotClass}`} />
                  )}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() =>
              onFilterChange({
                popular: (filters.popular === 'popular' ? 'all' : 'popular') as PopularFilter,
              })
            }
            className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-lg border transition-colors cursor-pointer ${
              filters.popular === 'popular'
                ? 'bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300'
                : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Sparkles className="w-3 h-3" />
            <span>Featured</span>
          </button>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={onClearFilters}
              title="Reset all filters"
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white rounded-lg hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
