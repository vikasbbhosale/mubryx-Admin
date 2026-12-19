'use client';

import { Suspense, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  Loader2,
  PauseCircle,
  PlayCircle,
  X,
} from 'lucide-react';
import { useServiceCatalogue } from './hooks/useServiceCatalogue';
import { useServiceEditor } from './hooks/useServiceEditor';
import { ServiceCatalogueHeader } from './components/ServiceCatalogueHeader';
import { CategoryNavigation } from './components/CategoryNavigation';
import { ServiceFilters } from './components/ServiceFilters';
import { ServiceTable } from './components/ServiceTable';
import { ServiceEditor, type EditorTab } from './components/ServiceEditor';
import {
  CategoryManagerModal,
  type CategoryModalTarget,
} from './components/CategoryManagerModal';
import type { CatalogServiceItem } from './types';

function ServicesWorkspace() {
  const catalogue = useServiceCatalogue();
  const editor = useServiceEditor();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [editorTab, setEditorTab] = useState<EditorTab>('details');
  const [categoryModal, setCategoryModal] = useState<CategoryModalTarget>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [togglingCatId, setTogglingCatId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(t);
  }, [toast]);

  const handleOpenEdit = (service: CatalogServiceItem, tab: EditorTab = 'details') => {
    setEditorTab(tab);
    editor.openEdit(service);
  };

  const handleOpenCreate = () => {
    setEditorTab('details');
    editor.openCreate(
      catalogue.filters.categoryId !== 'ALL' ? catalogue.filters.categoryId : '',
      catalogue.filters.subCategoryId !== 'ALL' ? catalogue.filters.subCategoryId : '',
    );
  };

  const handleSaveEditor = async () => {
    const result = await editor.save();
    if (result.ok && result.saved) {
      catalogue.patchServiceInPlace(result.saved);
      await catalogue.invalidateAndReload();
      setToast({
        type: 'success',
        message: `Service "${result.saved.title}" saved successfully.`,
      });
    } else if (result.error) {
      setToast({ type: 'error', message: result.error });
    }
  };

  const handleQuickPatch = async (
    service: CatalogServiceItem,
    patch: { isActive?: boolean; isPopular?: boolean },
    successMsg: string,
  ) => {
    if (togglingId === service.id) return;
    setTogglingId(service.id);
    try {
      const res = await fetch(`/api/services/${encodeURIComponent(service.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...patch,
          expectedVersion: service.version,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.message || `Update failed (${res.status})`);
      }
      const updated = (data?.service || data) as CatalogServiceItem;
      catalogue.patchServiceInPlace(updated);
      await catalogue.invalidateAndReload();
      setToast({ type: 'success', message: successMsg });
    } catch (err: unknown) {
      setToast({
        type: 'error',
        message: err instanceof Error && err.message ? err.message : 'Unable to update service.',
      });
    } finally {
      setTogglingId(null);
    }
  };

  const handleToggleActiveCategory = async () => {
    const cat = catalogue.activeCategory;
    if (!cat || togglingCatId === cat.id) return;
    setTogglingCatId(cat.id);
    const nextActive = !cat.isActive;
    try {
      const res = await fetch(`/api/categories/${encodeURIComponent(cat.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: nextActive, expectedVersion: cat.version }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message || 'Failed to update category');
      await catalogue.invalidateAndReload();
      setToast({
        type: 'success',
        message: `Category "${cat.name}" is now ${nextActive ? 'active' : 'paused'}.`,
      });
    } catch (err: unknown) {
      setToast({
        type: 'error',
        message: err instanceof Error && err.message ? err.message : 'Unable to update category.',
      });
    } finally {
      setTogglingCatId(null);
    }
  };

  return (
    <div className="space-y-4 pb-12">
      <ServiceCatalogueHeader
        summary={catalogue.summary}
        totalFiltered={catalogue.total}
        activeCategoryName={
          catalogue.activeSubCategory
            ? `${catalogue.activeCategory?.name || ''} / ${catalogue.activeSubCategory.name}`
            : catalogue.activeCategory?.name
        }
        refreshing={catalogue.refreshing}
        onRefresh={() => void catalogue.reload()}
        onCreateService={handleOpenCreate}
        onManageCategories={() =>
          setCategoryModal(
            catalogue.activeCategory
              ? { kind: 'category', mode: 'edit', item: catalogue.activeCategory }
              : { kind: 'category', mode: 'create' },
          )
        }
      />

      {toast && (
        <div
          role="status"
          className={`p-3 rounded-xl border flex items-center justify-between text-xs ${
            toast.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span className="font-medium">{toast.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss message"
            className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {catalogue.error && (
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 flex items-center justify-between gap-3 text-xs text-rose-700 dark:text-rose-300">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{catalogue.error}</span>
          </div>
          <button
            type="button"
            onClick={() => void catalogue.reload()}
            className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Main split workspace */}
      <div className="flex flex-col lg:flex-row gap-4 items-start">
        <CategoryNavigation
          categories={catalogue.categories}
          subCategories={catalogue.subCategories}
          selectedCategoryId={catalogue.filters.categoryId}
          selectedSubCategoryId={catalogue.filters.subCategoryId}
          collapsed={sidebarCollapsed}
          onToggleCollapsed={() => setSidebarCollapsed((v) => !v)}
          onSelectCategory={(categoryId) =>
            catalogue.updateFilters({ categoryId, subCategoryId: 'ALL' })
          }
          onSelectSubCategory={(categoryId, subCategoryId) =>
            catalogue.updateFilters({ categoryId, subCategoryId })
          }
          onEditCategory={(item) => setCategoryModal({ kind: 'category', mode: 'edit', item })}
          onEditSubCategory={(item) =>
            setCategoryModal({ kind: 'subcategory', mode: 'edit', item })
          }
          onCreateCategory={() => setCategoryModal({ kind: 'category', mode: 'create' })}
          onCreateSubCategory={(defaultCategoryId) =>
            setCategoryModal({ kind: 'subcategory', mode: 'create', defaultCategoryId })
          }
        />

        <div className="flex-1 min-w-0 w-full space-y-3">
          {/* Active category banner (fully dynamic, zero hardcoded categories) */}
          {catalogue.activeCategory && (
            <div
              className={`px-4 py-2.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${
                catalogue.activeCategory.isActive
                  ? 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                  : 'bg-rose-50/80 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900/60'
              }`}
            >
              <div className="min-w-0">
                <span className="font-bold text-slate-900 dark:text-white">
                  {catalogue.activeCategory.name}
                </span>
                <span className="ml-2 text-[11px] text-slate-500 dark:text-slate-400">
                  {catalogue.activeCategory.isActive
                    ? `${catalogue.activeCategory._count?.Service ?? 0} services · ${catalogue.activeCategory._count?.subCategories ?? 0} subcategories`
                    : 'Paused — all nested services are hidden from new customer bookings.'}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setCategoryModal({
                      kind: 'category',
                      mode: 'edit',
                      item: catalogue.activeCategory!,
                    })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium cursor-pointer"
                >
                  <Edit3 className="w-3 h-3" />
                  <span>Edit Category</span>
                </button>
                <button
                  type="button"
                  disabled={togglingCatId === catalogue.activeCategory.id}
                  onClick={() => void handleToggleActiveCategory()}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold cursor-pointer disabled:opacity-50 ${
                    catalogue.activeCategory.isActive
                      ? 'bg-rose-600 hover:bg-rose-500 text-white'
                      : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                  }`}
                >
                  {togglingCatId === catalogue.activeCategory.id ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : catalogue.activeCategory.isActive ? (
                    <PauseCircle className="w-3 h-3" />
                  ) : (
                    <PlayCircle className="w-3 h-3" />
                  )}
                  <span>{catalogue.activeCategory.isActive ? 'Pause' : 'Resume'}</span>
                </button>
              </div>
            </div>
          )}

          <ServiceFilters
            filters={catalogue.filters}
            searchInput={catalogue.searchInput}
            onSearchChange={catalogue.setSearchInput}
            onFilterChange={catalogue.updateFilters}
            onClearFilters={catalogue.clearFilters}
            categories={catalogue.categories}
            subCategories={catalogue.subCategories}
          />

          <ServiceTable
            items={catalogue.services}
            loading={catalogue.loading}
            total={catalogue.total}
            page={catalogue.page}
            limit={catalogue.limit}
            totalPages={catalogue.totalPages}
            selectedServiceId={editor.service?.id ?? null}
            togglingId={togglingId}
            onEdit={(svc) => handleOpenEdit(svc, 'details')}
            onViewHistory={(svc) => handleOpenEdit(svc, 'history')}
            onToggleActive={(svc) =>
              void handleQuickPatch(
                svc,
                { isActive: !svc.isActive },
                `"${svc.title}" is now ${!svc.isActive ? 'live' : 'paused'}.`,
              )
            }
            onTogglePopular={(svc) =>
              void handleQuickPatch(
                svc,
                { isPopular: !svc.isPopular },
                `"${svc.title}" ${!svc.isPopular ? 'marked as featured' : 'removed from featured'}.`,
              )
            }
            onPageChange={(nextPage) => catalogue.updateFilters({ page: nextPage })}
            onClearFilters={catalogue.clearFilters}
          />
        </div>
      </div>

      <ServiceEditor
        isOpen={editor.isOpen}
        mode={editor.mode}
        initialTab={editorTab}
        service={editor.service}
        draft={editor.draft}
        categories={catalogue.categories}
        subCategories={catalogue.subCategories}
        availableParents={catalogue.services}
        loadingDetail={editor.loadingDetail}
        saving={editor.saving}
        saveError={editor.saveError}
        conflict={editor.conflict}
        uploadingImage={editor.uploadingImage}
        validationErrors={editor.validationErrors}
        isDirty={editor.isDirty}
        isValid={editor.isValid}
        onUpdateDraft={editor.updateDraft}
        onUploadingChange={editor.setUploadingImage}
        onSave={handleSaveEditor}
        onClose={editor.close}
        onReloadLatest={editor.reloadLatest}
      />

      <CategoryManagerModal
        target={categoryModal}
        categories={catalogue.categories}
        onClose={() => setCategoryModal(null)}
        onSaved={async (msg) => {
          await catalogue.invalidateAndReload();
          setToast({ type: 'success', message: msg });
        }}
      />
    </div>
  );
}

export default function ServicesPage() {
  return (
    <Suspense
      fallback={
        <div className="p-16 flex items-center justify-center gap-2 text-xs text-slate-500">
          <Loader2 className="w-5 h-5 animate-spin text-blue-500" />
          <span>Loading Services workspace…</span>
        </div>
      }
    >
      <ServicesWorkspace />
    </Suspense>
  );
}
