'use client';

import { Suspense, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, X } from 'lucide-react';
import { useServiceCatalogue } from './hooks/useServiceCatalogue';
import { useServiceEditor } from './hooks/useServiceEditor';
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
        message: `Category "${cat.name}" is now ${nextActive ? 'live' : 'paused'}.`,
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
    /* Fixed viewport split-pane shell on desktop: only inner panel lists scroll */
    <div className="flex flex-col lg:h-[calc(100vh-6.5rem-2px)] lg:overflow-hidden">
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-3.5 overflow-hidden">
        {/* Left fixed panel: Catalog Tree (Subcategory Groups vs Direct Categories) */}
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

        {/* Right fixed panel: Unified Toolbar + Scrollable Services List + Pinned Pagination */}
        <section
          aria-label="Services list"
          className="flex-1 min-w-0 min-h-[520px] lg:min-h-0 h-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-xs flex flex-col overflow-hidden"
        >
          <ServiceFilters
            filters={catalogue.filters}
            searchInput={catalogue.searchInput}
            totalFiltered={catalogue.total}
            activeCategory={catalogue.activeCategory}
            activeSubCategory={catalogue.activeSubCategory}
            refreshing={catalogue.refreshing}
            togglingCatId={togglingCatId}
            onSearchChange={catalogue.setSearchInput}
            onFilterChange={catalogue.updateFilters}
            onClearFilters={catalogue.clearFilters}
            onRefresh={() => void catalogue.reload()}
            onCreateService={handleOpenCreate}
            onManageCategories={() =>
              setCategoryModal(
                catalogue.activeCategory
                  ? { kind: 'category', mode: 'edit', item: catalogue.activeCategory }
                  : { kind: 'category', mode: 'create' },
              )
            }
            onEditActiveCategory={() => {
              if (!catalogue.activeCategory) return;
              setCategoryModal({
                kind: 'category',
                mode: 'edit',
                item: catalogue.activeCategory,
              });
            }}
            onToggleActiveCategory={() => void handleToggleActiveCategory()}
            categories={catalogue.categories}
            subCategories={catalogue.subCategories}
          />

          {catalogue.error && (
            <div className="shrink-0 mx-3.5 mt-3 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 flex items-center justify-between gap-3 text-xs text-rose-700 dark:text-rose-300">
              <div className="flex items-center gap-2 min-w-0">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span className="truncate">{catalogue.error}</span>
              </div>
              <button
                type="button"
                onClick={() => void catalogue.reload()}
                className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold shrink-0 cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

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
        </section>
      </div>

      {/* Floating toast so panel heights never shift */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 max-w-sm px-3.5 py-2.5 rounded-xl border shadow-lg backdrop-blur-sm flex items-center gap-2.5 text-xs ${
            toast.type === 'success'
              ? 'bg-emerald-50/95 dark:bg-emerald-950/95 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50/95 dark:bg-rose-950/95 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span className="font-medium leading-snug">{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss message"
            className="p-0.5 rounded hover:bg-black/5 dark:hover:bg-white/10 shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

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
        <div className="h-[calc(100vh-8rem)] flex items-center justify-center gap-2 text-xs text-slate-500">
          <Loader2 className="w-5 h-5 animate-spin text-blue-500" />
          <span>Loading Services workspace…</span>
        </div>
      }
    >
      <ServicesWorkspace />
    </Suspense>
  );
}
