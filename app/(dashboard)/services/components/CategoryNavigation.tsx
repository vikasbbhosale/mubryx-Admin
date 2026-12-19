'use client';

import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Edit3,
  FolderTree,
  Layers,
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

  const filteredCategories = useMemo(() => {
    const q = catQuery.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter((c) => {
      if (c.name.toLowerCase().includes(q) || c.slug.toLowerCase().includes(q)) return true;
      const subs = subByCategory.get(c.id) || [];
      return subs.some((s) => s.name.toLowerCase().includes(q) || s.slug.toLowerCase().includes(q));
    });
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
      <aside className="hidden lg:flex flex-col items-center w-11 shrink-0 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 h-fit">
        <button
          type="button"
          onClick={onToggleCollapsed}
          title="Expand categories sidebar"
          aria-label="Expand categories sidebar"
          className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <PanelLeftOpen className="w-4 h-4" />
        </button>
      </aside>
    );
  }

  return (
    <aside className="w-full lg:w-64 xl:w-72 shrink-0 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col max-h-[calc(100vh-12rem)] lg:sticky lg:top-0 overflow-hidden">
      <div className="p-3 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
            <FolderTree className="w-3.5 h-3.5 text-blue-500" />
            <span>Categories ({categories.length})</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onCreateCategory}
              title="Add category"
              aria-label="Add category"
              className="p-1 rounded-md text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onToggleCollapsed}
              title="Collapse categories sidebar"
              aria-label="Collapse categories sidebar"
              className="hidden lg:inline-flex p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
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
            className="w-full pl-8 pr-7 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-blue-500"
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
      </div>

      <nav className="flex-1 overflow-y-auto p-2 space-y-0.5 custom-scrollbar" aria-label="Service categories">
        <button
          type="button"
          onClick={() => onSelectCategory('ALL')}
          className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
            selectedCategoryId === 'ALL'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <span className="flex items-center gap-2 truncate">
            <Layers className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">All Services</span>
          </span>
          <span
            className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
              selectedCategoryId === 'ALL'
                ? 'bg-white/20 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
            }`}
          >
            {totalServices}
          </span>
        </button>

        {filteredCategories.map((cat) => {
          const subs = subByCategory.get(cat.id) || [];
          const hasSubs = subs.length > 0;
          const isCatSelected = selectedCategoryId === cat.id && selectedSubCategoryId === 'ALL';
          const isExpanded =
            expanded.has(cat.id) ||
            selectedCategoryId === cat.id ||
            (Boolean(catQuery.trim()) && hasSubs);
          const isActive = cat.isActive !== false && cat.effectiveIsActive !== false;

          return (
            <div key={cat.id} className="space-y-0.5">
              <div
                className={`group flex items-center gap-1 rounded-lg pr-1 transition-colors ${
                  isCatSelected
                    ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/70'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/70 text-slate-700 dark:text-slate-300 border border-transparent'
                }`}
              >
                {hasSubs ? (
                  <button
                    type="button"
                    onClick={() => toggleExpand(cat.id)}
                    aria-label={isExpanded ? `Collapse ${cat.name}` : `Expand ${cat.name}`}
                    className="pl-1.5 py-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer shrink-0"
                  >
                    {isExpanded ? (
                      <ChevronDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5" />
                    )}
                  </button>
                ) : (
                  <span className="w-5 shrink-0" />
                )}

                <button
                  type="button"
                  onClick={() => onSelectCategory(cat.id)}
                  className="flex-1 min-w-0 flex items-center justify-between gap-2 py-2 text-left text-xs font-medium cursor-pointer"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        isActive ? 'bg-emerald-500' : 'bg-rose-500'
                      }`}
                      title={isActive ? 'Active' : 'Paused'}
                    />
                    <span className={`truncate ${!isActive ? 'line-through opacity-70' : ''}`}>
                      {cat.name}
                    </span>
                  </span>
                  <span className="text-[10px] font-mono text-slate-400 dark:text-slate-500 shrink-0">
                    {cat._count?.Service ?? 0}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onEditCategory(cat)}
                  title={`Manage ${cat.name}`}
                  aria-label={`Manage ${cat.name}`}
                  className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 transition-opacity cursor-pointer shrink-0"
                >
                  <Edit3 className="w-3 h-3" />
                </button>
              </div>

              {hasSubs && isExpanded && (
                <div className="ml-5 pl-2 border-l border-slate-200 dark:border-slate-800 space-y-0.5 py-0.5">
                  {subs.map((sub) => {
                    const isSubSelected =
                      selectedCategoryId === cat.id && selectedSubCategoryId === sub.id;
                    const subActive = sub.isActive !== false && sub.effectiveIsActive !== false;
                    return (
                      <div
                        key={sub.id}
                        className={`group flex items-center justify-between gap-1 rounded-md pr-1 text-[11px] transition-colors ${
                          isSubSelected
                            ? 'bg-blue-600 text-white'
                            : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-200'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onSelectSubCategory(cat.id, sub.id)}
                          className="flex-1 min-w-0 flex items-center justify-between gap-1.5 px-2 py-1.5 text-left cursor-pointer"
                        >
                          <span className="flex items-center gap-1.5 min-w-0">
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                isSubSelected
                                  ? 'bg-white'
                                  : subActive
                                    ? 'bg-emerald-500'
                                    : 'bg-rose-500'
                              }`}
                            />
                            <span className={`truncate ${!subActive && !isSubSelected ? 'line-through opacity-70' : ''}`}>
                              {sub.name}
                            </span>
                          </span>
                          <span
                            className={`text-[10px] font-mono shrink-0 ${
                              isSubSelected ? 'text-white/80' : 'text-slate-400'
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
                          className={`opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded cursor-pointer transition-opacity shrink-0 ${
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
                    className="w-full flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 rounded-md cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add subcategory</span>
                  </button>
                </div>
              )}
            </div>
          );
        })}

        {filteredCategories.length === 0 && (
          <div className="py-6 text-center text-[11px] text-slate-400">
            No matching categories.
          </div>
        )}
      </nav>
    </aside>
  );
}
