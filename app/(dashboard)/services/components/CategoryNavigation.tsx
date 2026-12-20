'use client';

import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Edit3,
  FolderTree,
  Layers,
  LayoutGrid,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  X,
} from 'lucide-react';
import type { CatalogCategory, CatalogSubCategory } from '../types';

interface Props {
  categories: CatalogCategory[];
  subCategories: CatalogSubCategory[];
  selectedCategoryId: string;
  selectedSubCategoryId: string;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  onSelectCategory: (categoryId: string) => void;
  onSelectSubCategory: (categoryId: string, subCategoryId: string) => void;
  onEditCategory: (category: CatalogCategory) => void;
  onEditSubCategory: (subCategory: CatalogSubCategory) => void;
  onCreateCategory: () => void;
  onCreateSubCategory: (categoryId: string) => void;
}

export function CategoryNavigation({
  categories,
  subCategories,
  selectedCategoryId,
  selectedSubCategoryId,
  collapsed,
  onToggleCollapsed,
  onSelectCategory,
  onSelectSubCategory,
  onEditCategory,
  onEditSubCategory,
  onCreateCategory,
  onCreateSubCategory,
}: Props) {
  const [catQuery, setCatQuery] = useState('');
  const [expanded, setExpanded] = useState<Set<string>>(() =>
    selectedCategoryId !== 'ALL' ? new Set([selectedCategoryId]) : new Set(),
  );

  const subByCategory = useMemo(() => {
    const map = new Map<string, CatalogSubCategory[]>();
    for (const sc of subCategories) {
      const list = map.get(sc.categoryId) || [];
      list.push(sc);
      map.set(sc.categoryId, list);
    }
    return map;
  }, [subCategories]);

  const totalServices = useMemo(
    () => categories.reduce((sum, c) => sum + (c._count?.Service ?? 0), 0),
    [categories],
  );

  // Dynamically split into two distinct sections:
  // 1) Categories that have subcategories (nested tree)
  // 2) Categories that directly target services (flat list)
  const { subCategoryGroups, directCategories } = useMemo(() => {
    const q = catQuery.trim().toLowerCase();
    const withSubs: CatalogCategory[] = [];
    const direct: CatalogCategory[] = [];

    for (const c of categories) {
      const subs = subByCategory.get(c.id) || [];
      const hasSubs = subs.length > 0;

      if (q) {
        const catMatches =
          c.name.toLowerCase().includes(q) || c.slug.toLowerCase().includes(q);
        const subMatches = subs.some(
          (s) => s.name.toLowerCase().includes(q) || s.slug.toLowerCase().includes(q),
        );
        if (!catMatches && !subMatches) continue;
      }

      if (hasSubs) withSubs.push(c);
      else direct.push(c);
    }

    return { subCategoryGroups: withSubs, directCategories: direct };
  }, [categories, catQuery, subByCategory]);

  const toggleExpand = (catId: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(catId)) next.delete(catId);
      else next.add(catId);
      return next;
    });
  };

  if (collapsed) {
    return (
      <aside className="hidden lg:flex flex-col items-center w-12 shrink-0 py-3 gap-2 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-xs h-full">
        <button
          type="button"
          onClick={onToggleCollapsed}
          title="Expand categories panel"
          aria-label="Expand categories panel"
          className="p-2 rounded-xl text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <PanelLeftOpen className="w-4 h-4" />
        </button>
        <div className="w-5 h-px bg-slate-200 dark:bg-slate-800" />
        <button
          type="button"
          onClick={() => onSelectCategory('ALL')}
          title={`All Services (${totalServices})`}
          aria-label="All Services"
          className={`p-2 rounded-xl transition-colors cursor-pointer ${
            selectedCategoryId === 'ALL'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Layers className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onCreateCategory}
          title="Create category"
          aria-label="Create category"
          className="p-2 rounded-xl text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors mt-auto cursor-pointer"
        >
          <Plus className="w-4 h-4" />
        </button>
      </aside>
    );
  }

  const hasMatches = subCategoryGroups.length > 0 || directCategories.length > 0;
  const normalizedQuery = catQuery.trim().toLowerCase();

  return (
    <aside className="w-full lg:w-[264px] xl:w-[280px] shrink-0 h-[440px] lg:h-full min-h-0 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-xs flex flex-col overflow-hidden">
      {/* Fixed Panel Header */}
      <div className="shrink-0 p-3.5 border-b border-slate-200/80 dark:border-slate-800 space-y-2.5 bg-slate-50/40 dark:bg-slate-900/80">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-6 h-6 rounded-lg bg-blue-50 dark:bg-blue-500/15 border border-blue-200/70 dark:border-blue-500/20 flex items-center justify-center shrink-0">
              <FolderTree className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            </span>
            <h2 className="text-[13px] font-bold tracking-tight text-slate-900 dark:text-white truncate">
              Catalog Tree
            </h2>
            <span className="px-1.5 py-0.5 rounded-md text-[10px] font-mono font-semibold bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
              {categories.length}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onCreateCategory}
              title="Add category"
              aria-label="Add category"
              className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onToggleCollapsed}
              title="Collapse categories panel"
              aria-label="Collapse categories panel"
              className="hidden lg:inline-flex p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <PanelLeftClose className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={catQuery}
            onChange={(e) => setCatQuery(e.target.value)}
            placeholder="Filter categories..."
            aria-label="Filter categories"
            className="w-full pl-8 pr-7 py-1.5 text-xs rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 transition-shadow"
          />
          {catQuery && (
            <button
              type="button"
              onClick={() => setCatQuery('')}
              aria-label="Clear category filter"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        {/* Pinned All Services selector */}
        <button
          type="button"
          onClick={() => onSelectCategory('ALL')}
          className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
            selectedCategoryId === 'ALL'
              ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/20'
              : 'bg-white dark:bg-slate-950/70 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-slate-800 hover:border-blue-300 dark:hover:border-blue-700'
          }`}
        >
          <span className="flex items-center gap-2 truncate">
            <Layers className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">All Services</span>
          </span>
          <span
            className={`text-[10px] font-mono px-1.5 py-0.5 rounded-md tabular-nums ${
              selectedCategoryId === 'ALL'
                ? 'bg-white/20 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            {totalServices}
          </span>
        </button>
      </div>

      {/* Independently Scrollable Inner Tree */}
      <nav
        className="flex-1 min-h-0 overflow-y-auto p-3 space-y-4 custom-scrollbar"
        aria-label="Service categories"
      >
        {/* Section 1: Direct Service Categories (no subcategories) */}
        {directCategories.length > 0 && (
          <div className="space-y-1.5">
            <div className="px-1.5 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                <LayoutGrid className="w-3 h-3 text-emerald-500 dark:text-emerald-400" />
                Direct Categories
              </span>
              <span className="text-[10px] font-mono font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/60 dark:border-emerald-500/20 px-1.5 py-0.5 rounded-full leading-none">
                {directCategories.length}
              </span>
            </div>

            <div className="space-y-0.5">
              {directCategories.map((cat) => {
                const isCatSelected =
                  selectedCategoryId === cat.id && selectedSubCategoryId === 'ALL';
                const isActive = cat.isActive !== false && cat.effectiveIsActive !== false;

                return (
                  <div
                    key={cat.id}
                    className={`group flex items-center gap-1 rounded-xl px-2 pr-1.5 transition-colors border ${
                      isCatSelected
                        ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border-blue-200/90 dark:border-blue-800/80'
                        : 'border-transparent text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectCategory(cat.id)}
                      className="flex-1 min-w-0 flex items-center justify-between gap-2 py-2 text-left text-xs font-medium cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ring-2 ${
                            isActive
                              ? 'bg-emerald-500 ring-emerald-500/20'
                              : 'bg-rose-500 ring-rose-500/20'
                          }`}
                          title={isActive ? 'Live' : 'Paused'}
                        />
                        <span className={`truncate ${!isActive ? 'line-through opacity-65' : ''}`}>
                          {cat.name}
                        </span>
                      </span>
                      <span
                        className={`text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded-md shrink-0 ${
                          isCatSelected
                            ? 'bg-blue-100/80 dark:bg-blue-900/50 text-blue-700 dark:text-blue-200'
                            : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {cat._count?.Service ?? 0}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onEditCategory(cat)}
                      title={`Edit ${cat.name}`}
                      aria-label={`Edit ${cat.name}`}
                      className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded-md text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 transition-opacity cursor-pointer shrink-0"
                    >
                      <Edit3 className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Section divider when both groups exist */}
        {directCategories.length > 0 && subCategoryGroups.length > 0 && (
          <div className="h-px bg-slate-200/80 dark:bg-slate-800 mx-1" />
        )}

        {/* Section 2: Categories targeting Subcategories */}
        {subCategoryGroups.length > 0 && (
          <div className="space-y-1.5">
            <div className="px-1.5 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                <FolderTree className="w-3 h-3 text-indigo-500 dark:text-indigo-400" />
                With Subcategories
              </span>
              <span className="text-[10px] font-mono font-semibold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-200/60 dark:border-indigo-500/20 px-1.5 py-0.5 rounded-full leading-none">
                {subCategoryGroups.length}
              </span>
            </div>

            <div className="space-y-1.5">
              {subCategoryGroups.map((cat) => {
                const allSubs = subByCategory.get(cat.id) || [];
                const visibleSubs = normalizedQuery
                  ? allSubs.filter(
                      (s) =>
                        s.name.toLowerCase().includes(normalizedQuery) ||
                        s.slug.toLowerCase().includes(normalizedQuery) ||
                        cat.name.toLowerCase().includes(normalizedQuery) ||
                        cat.slug.toLowerCase().includes(normalizedQuery),
                    )
                  : allSubs;
                const isCatSelected =
                  selectedCategoryId === cat.id && selectedSubCategoryId === 'ALL';
                const isExpanded =
                  expanded.has(cat.id) ||
                  selectedCategoryId === cat.id ||
                  Boolean(normalizedQuery);
                const isActive = cat.isActive !== false && cat.effectiveIsActive !== false;

                return (
                  <div
                    key={cat.id}
                    className={`rounded-xl border transition-colors overflow-hidden ${
                      isCatSelected || selectedCategoryId === cat.id
                        ? 'border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/40 dark:bg-indigo-950/20'
                        : 'border-slate-200/70 dark:border-slate-800/80 bg-slate-50/40 dark:bg-slate-950/30'
                    }`}
                  >
                    <div
                      className={`group flex items-center gap-1 pr-1.5 transition-colors ${
                        isCatSelected
                          ? 'bg-indigo-600/10 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                          : 'text-slate-800 dark:text-slate-200 hover:bg-slate-100/70 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleExpand(cat.id)}
                        aria-label={isExpanded ? `Collapse ${cat.name}` : `Expand ${cat.name}`}
                        className="pl-2 pr-1 py-2.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer shrink-0"
                      >
                        {isExpanded ? (
                          <ChevronDown className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => onSelectCategory(cat.id)}
                        className="flex-1 min-w-0 flex items-center justify-between gap-2 py-2 text-left text-xs font-semibold cursor-pointer"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ring-2 ${
                              isActive
                                ? 'bg-emerald-500 ring-emerald-500/20'
                                : 'bg-rose-500 ring-rose-500/20'
                            }`}
                            title={isActive ? 'Live' : 'Paused'}
                          />
                          <span className={`truncate ${!isActive ? 'opacity-65 line-through' : ''}`}>
                            {cat.name}
                          </span>
                        </span>
                        <span className="flex items-center gap-1 shrink-0">
                          <span className="text-[9px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-indigo-100/80 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
                            {allSubs.length} sub
                          </span>
                          <span className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 min-w-[18px] text-right">
                            {cat._count?.Service ?? 0}
                          </span>
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onEditCategory(cat)}
                        title={`Edit ${cat.name}`}
                        aria-label={`Edit ${cat.name}`}
                        className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded-md text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-opacity cursor-pointer shrink-0"
                      >
                        <Edit3 className="w-3 h-3" />
                      </button>
                    </div>

                    {isExpanded && (
                      <div className="px-2 pb-2 pt-1 space-y-0.5 border-t border-slate-200/60 dark:border-slate-800/60">
                        <div className="ml-2.5 pl-2.5 border-l border-indigo-200/80 dark:border-indigo-900/70 space-y-0.5">
                          {visibleSubs.map((sub) => {
                            const isSubSelected =
                              selectedCategoryId === cat.id && selectedSubCategoryId === sub.id;
                            const subActive =
                              sub.isActive !== false && sub.effectiveIsActive !== false;

                            return (
                              <div
                                key={sub.id}
                                className={`group flex items-center justify-between gap-1 rounded-lg pr-1 text-[11px] transition-colors ${
                                  isSubSelected
                                    ? 'bg-blue-600 text-white shadow-xs'
                                    : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800/80'
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => onSelectSubCategory(cat.id, sub.id)}
                                  className="flex-1 min-w-0 flex items-center justify-between gap-1.5 px-2 py-1.5 text-left cursor-pointer"
                                >
                                  <span className="flex items-center gap-2 min-w-0">
                                    <span
                                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                        isSubSelected
                                          ? subActive
                                            ? 'bg-emerald-300'
                                            : 'bg-rose-300'
                                          : subActive
                                            ? 'bg-emerald-500'
                                            : 'bg-rose-500'
                                      }`}
                                      title={subActive ? 'Live' : 'Paused'}
                                    />
                                    <span
                                      className={`truncate font-medium ${
                                        !subActive && !isSubSelected ? 'line-through opacity-65' : ''
                                      }`}
                                    >
                                      {sub.name}
                                    </span>
                                  </span>
                                  <span
                                    className={`text-[10px] font-mono tabular-nums shrink-0 ${
                                      isSubSelected ? 'text-white/85' : 'text-slate-400'
                                    }`}
                                  >
                                    {sub._count?.services ?? 0}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onEditSubCategory(sub)}
                                  title={`Edit ${sub.name}`}
                                  aria-label={`Edit ${sub.name}`}
                                  className={`opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded-md cursor-pointer transition-opacity shrink-0 ${
                                    isSubSelected
                                      ? 'text-white/80 hover:text-white'
                                      : 'text-slate-400 hover:text-blue-600 dark:hover:text-blue-400'
                                  }`}
                                >
                                  <Edit3 className="w-2.5 h-2.5" />
                                </button>
                              </div>
                            );
                          })}

                          <button
                            type="button"
                            onClick={() => onCreateSubCategory(cat.id)}
                            className="w-full flex items-center gap-1.5 px-2 py-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 rounded-lg transition-colors cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Add subcategory</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {!hasMatches && (
          <div className="py-10 text-center space-y-1.5">
            <Search className="w-5 h-5 text-slate-300 dark:text-slate-600 mx-auto" />
            <p className="text-[11px] font-medium text-slate-400">
              No matching categories.
            </p>
          </div>
        )}
      </nav>
    </aside>
  );
}
