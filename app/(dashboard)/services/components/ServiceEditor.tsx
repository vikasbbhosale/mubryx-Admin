'use client';

import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Eye,
  History,
  Info,
  Loader2,
  Plus,
  Power,
  RefreshCw,
  ShieldAlert,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { CaseDrawer } from '@/components/ui/CaseDrawer';
import { StatusBadge } from '@/components/ui/StatusBadge';
import type {
  CatalogCategory,
  CatalogServiceItem,
  CatalogSubCategory,
  ServiceEditorDraft,
} from '../types';
import type { ConflictState, EditorMode } from '../hooks/useServiceEditor';
import { ServiceImageField } from './ServiceImageField';
import { ServicePriceFields } from './ServicePriceFields';
import { ServicePreview } from './ServicePreview';
import { ServiceHistory } from './ServiceHistory';

export type EditorTab = 'details' | 'preview' | 'history';

interface Props {
  isOpen: boolean;
  mode: EditorMode;
  initialTab?: EditorTab;
  service: CatalogServiceItem | null;
  draft: ServiceEditorDraft;
  categories: CatalogCategory[];
  subCategories: CatalogSubCategory[];
  availableParents: CatalogServiceItem[];
  loadingDetail: boolean;
  saving: boolean;
  saveError: string | null;
  conflict: ConflictState | null;
  uploadingImage: boolean;
  validationErrors: Record<string, string>;
  isDirty: boolean;
  isValid: boolean;
  onUpdateDraft: (patch: Partial<ServiceEditorDraft>) => void;
  onUploadingChange: (busy: boolean) => void;
  onSave: () => Promise<void>;
  onClose: () => void;
  onReloadLatest: () => Promise<void>;
}

export function ServiceEditor({
  isOpen,
  mode,
  initialTab = 'details',
  service,
  draft,
  categories,
  subCategories,
  availableParents,
  loadingDetail,
  saving,
  saveError,
  conflict,
  uploadingImage,
  validationErrors,
  isDirty,
  isValid,
  onUpdateDraft,
  onUploadingChange,
  onSave,
  onClose,
  onReloadLatest,
}: Props) {
  const [tab, setTab] = useState<EditorTab>(initialTab);
  const [newFeature, setNewFeature] = useState('');
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [prevOpenKey, setPrevOpenKey] = useState(`${isOpen}:${initialTab}:${service?.id ?? ''}`);
  const openKey = `${isOpen}:${initialTab}:${service?.id ?? ''}`;
  if (openKey !== prevOpenKey) {
    setPrevOpenKey(openKey);
    if (isOpen) {
      setTab(initialTab);
      setConfirmDiscard(false);
      setNewFeature('');
    }
  }
  const historyRefresh = service?.version ?? 0;

  const scopedSubCategories = useMemo(
    () => subCategories.filter((sc) => sc.categoryId === draft.categoryId),
    [subCategories, draft.categoryId],
  );

  const selectedCategory = useMemo(
    () => categories.find((c) => c.id === draft.categoryId) ?? null,
    [categories, draft.categoryId],
  );

  const selectedSubCategory = useMemo(
    () => subCategories.find((sc) => sc.id === draft.subCategoryId) ?? null,
    [subCategories, draft.subCategoryId],
  );

  const parentBlockers = useMemo(() => {
    const reasons: string[] = [];
    if (selectedCategory && !selectedCategory.isActive) {
      reasons.push(`Category "${selectedCategory.name}" is paused.`);
    }
    if (selectedCategory && selectedCategory.effectiveIsActive === false && selectedCategory.blockedReason) {
      reasons.push(selectedCategory.blockedReason);
    }
    if (selectedSubCategory && !selectedSubCategory.isActive) {
      reasons.push(`Subcategory "${selectedSubCategory.name}" is paused.`);
    }
    if (service?.parent && !service.parent.isActive) {
      reasons.push(`Parent service "${service.parent.title}" is paused.`);
    }
    return reasons;
  }, [selectedCategory, selectedSubCategory, service]);

  const parentOptions = useMemo(() => {
    const list = availableParents.filter(
      (s) => s.categoryId === draft.categoryId && s.id !== service?.id && !s.parentId,
    );
    if (
      service?.parent &&
      service.parent.id !== service.id &&
      !list.some((item) => item.id === service.parent?.id)
    ) {
      return [
        {
          id: service.parent.id,
          title: service.parent.title,
          categoryId: draft.categoryId,
          isActive: service.parent.isActive,
        } as CatalogServiceItem,
        ...list,
      ];
    }
    return list;
  }, [availableParents, draft.categoryId, service]);

  const requestClose = () => {
    if (saving || uploadingImage) return;
    if (isDirty) {
      setConfirmDiscard(true);
      return;
    }
    onClose();
  };

  const addFeature = () => {
    const val = newFeature.trim();
    if (!val) return;
    onUpdateDraft({ features: [...draft.features, val] });
    setNewFeature('');
  };

  const removeFeature = (idx: number) => {
    onUpdateDraft({ features: draft.features.filter((_, i) => i !== idx) });
  };

  const hasActiveJobs =
    (service?.activeBookingCount ?? 0) > 0 || (service?.activeB2bWorkOrderCount ?? 0) > 0;

  return (
    <CaseDrawer
      isOpen={isOpen}
      onClose={requestClose}
      width="xl"
      title={mode === 'create' ? 'Create Service' : 'Edit Service'}
      subtitle={mode === 'edit' && service ? `${service.title} · v${service.version}` : 'New catalogue listing'}
      badge={
        <div className="flex items-center gap-1.5">
          <StatusBadge status={draft.isActive ? 'ACTIVE' : 'SUSPENDED'} size="sm" />
          {isDirty && (
            <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30">
              Unsaved
            </span>
          )}
        </div>
      }
      actions={
        <div className="flex items-center justify-between gap-3 w-full">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {uploadingImage
              ? 'Waiting for image upload…'
              : conflict
                ? 'Resolve version conflict to save.'
                : !isValid
                  ? 'Fix highlighted fields to save.'
                  : isDirty
                    ? 'You have unsaved changes.'
                    : mode === 'edit'
                      ? 'All changes saved.'
                      : 'Complete required fields.'}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={requestClose}
              disabled={saving}
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void onSave()}
              disabled={saving || uploadingImage || !isValid || (mode === 'edit' && !isDirty)}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer shadow-xs"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{mode === 'create' ? 'Create Service' : 'Save Changes'}</span>
            </button>
          </div>
        </div>
      }
    >
      {/* Discard unsaved confirmation banner */}
      {confirmDiscard && (
        <div className="p-3.5 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
          <div className="flex items-center gap-2 text-amber-800 dark:text-amber-200 font-medium">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Discard unsaved changes to this service?</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmDiscard(false)}
              className="px-2.5 py-1 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-medium cursor-pointer"
            >
              Keep editing
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmDiscard(false);
                onClose();
              }}
              className="px-2.5 py-1 rounded-md bg-rose-600 hover:bg-rose-500 text-white font-semibold cursor-pointer"
            >
              Discard
            </button>
          </div>
        </div>
      )}

      {/* Version conflict banner (HTTP 409) */}
      {conflict && (
        <div className="p-3.5 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 space-y-2">
          <div className="flex items-start gap-2 text-rose-800 dark:text-rose-200">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold">Edit Conflict Detected</div>
              <p className="text-[11px] mt-0.5">{conflict.message}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void onReloadLatest()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-semibold cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            Load latest version
          </button>
        </div>
      )}

      {saveError && (
        <div className="p-3 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{saveError}</span>
        </div>
      )}

      {/* Drawer navigation tabs */}
      <div className="flex items-center gap-1 border-b border-slate-200 dark:border-slate-800 -mt-2 pb-2">
        <TabButton
          active={tab === 'details'}
          onClick={() => setTab('details')}
          icon={<SlidersHorizontal className="w-3.5 h-3.5" />}
          label="Details & Pricing"
        />
        <TabButton
          active={tab === 'preview'}
          onClick={() => setTab('preview')}
          icon={<Eye className="w-3.5 h-3.5" />}
          label="Customer Preview"
        />
        {mode === 'edit' && service && (
          <TabButton
            active={tab === 'history'}
            onClick={() => setTab('history')}
            icon={<History className="w-3.5 h-3.5" />}
            label="Change History"
          />
        )}
        {loadingDetail && (
          <span className="ml-auto inline-flex items-center gap-1 text-[11px] text-slate-400">
            <Loader2 className="w-3 h-3 animate-spin" />
            Syncing
          </span>
        )}
      </div>

      {tab === 'preview' && (
        <ServicePreview
          draft={draft}
          isDirty={isDirty}
          rating={service?.rating}
          reviewCount={service?.reviewCount}
          categoryName={selectedCategory?.name}
        />
      )}

      {tab === 'history' && service && (
        <ServiceHistory serviceId={service.id} refreshKey={historyRefresh} />
      )}

      {tab === 'details' && (
        <div className="space-y-6">
          {/* General Information */}
          <section className="space-y-3">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              General Information
            </h3>

            <div>
              <label
                htmlFor="svc-title"
                className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1"
              >
                Service Title *
              </label>
              <input
                id="svc-title"
                type="text"
                value={draft.title}
                onChange={(e) => onUpdateDraft({ title: e.target.value })}
                placeholder="e.g. Split AC Jet Foam Deep Cleaning"
                className={`w-full px-3 py-2 rounded-lg text-xs bg-white dark:bg-slate-950 border text-slate-900 dark:text-slate-100 focus:outline-none ${
                  validationErrors.title
                    ? 'border-rose-500'
                    : 'border-slate-200 dark:border-slate-800 focus:border-blue-500'
                }`}
              />
              {validationErrors.title && (
                <p className="text-[11px] text-rose-600 mt-1">{validationErrors.title}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="svc-desc"
                className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1"
              >
                Description *
              </label>
              <textarea
                id="svc-desc"
                rows={3}
                value={draft.description}
                onChange={(e) => onUpdateDraft({ description: e.target.value })}
                placeholder="Clearly explain what is covered in this service..."
                className={`w-full px-3 py-2 rounded-lg text-xs bg-white dark:bg-slate-950 border text-slate-900 dark:text-slate-100 focus:outline-none resize-y ${
                  validationErrors.description
                    ? 'border-rose-500'
                    : 'border-slate-200 dark:border-slate-800 focus:border-blue-500'
                }`}
              />
              {validationErrors.description && (
                <p className="text-[11px] text-rose-600 mt-1">{validationErrors.description}</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="svc-category"
                  className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1"
                >
                  Category *
                </label>
                <select
                  id="svc-category"
                  value={draft.categoryId}
                  onChange={(e) =>
                    onUpdateDraft({
                      categoryId: e.target.value,
                      subCategoryId: '',
                      parentId: '',
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500 cursor-pointer"
                >
                  <option value="">Select category…</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {!c.isActive ? '(Paused)' : ''}
                    </option>
                  ))}
                </select>
                {hasActiveJobs && service && draft.categoryId !== service.categoryId && (
                  <p className="text-[10px] text-amber-600 dark:text-amber-400 mt-1">
                    Active jobs exist — moving categories is blocked on the server to protect technician skill and spare-part scopes.
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="svc-subcategory"
                  className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1"
                >
                  Subcategory
                </label>
                <select
                  id="svc-subcategory"
                  value={draft.subCategoryId}
                  disabled={!draft.categoryId || scopedSubCategories.length === 0}
                  onChange={(e) => onUpdateDraft({ subCategoryId: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-50 focus:outline-none focus:border-blue-500 cursor-pointer"
                >
                  <option value="">None (top-level)</option>
                  {scopedSubCategories.map((sc) => (
                    <option key={sc.id} value={sc.id}>
                      {sc.name} {!sc.isActive ? '(Paused)' : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="svc-duration"
                  className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1"
                >
                  Estimated Duration *
                </label>
                <input
                  id="svc-duration"
                  type="text"
                  value={draft.duration}
                  onChange={(e) => onUpdateDraft({ duration: e.target.value })}
                  placeholder="e.g. 45 mins, 2 hrs"
                  className="w-full px-3 py-2 rounded-lg text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label
                  htmlFor="svc-parent"
                  className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1"
                >
                  Parent Service (for variants)
                </label>
                <select
                  id="svc-parent"
                  value={draft.parentId}
                  disabled={!draft.categoryId}
                  onChange={(e) => onUpdateDraft({ parentId: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-50 focus:outline-none focus:border-blue-500 cursor-pointer"
                >
                  <option value="">Standalone (top-level service)</option>
                  {parentOptions.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Features / inclusions list */}
            <div className="space-y-2">
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Features & Inclusions ({draft.features.length})
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newFeature}
                  onChange={(e) => setNewFeature(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addFeature();
                    }
                  }}
                  placeholder="Add an inclusion and press Enter..."
                  className="flex-1 px-3 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={addFeature}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              </div>
              {draft.features.length > 0 && (
                <ul className="space-y-1.5">
                  {draft.features.map((feat, idx) => (
                    <li
                      key={idx}
                      className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                    >
                      <input
                        type="text"
                        value={feat}
                        onChange={(e) => {
                          const next = [...draft.features];
                          next[idx] = e.target.value;
                          onUpdateDraft({ features: next });
                        }}
                        className="flex-1 bg-transparent text-xs text-slate-800 dark:text-slate-200 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => removeFeature(idx)}
                        aria-label="Remove feature"
                        className="text-slate-400 hover:text-rose-500 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          {/* Pricing */}
          <section className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Pricing
            </h3>
            <ServicePriceFields
              priceInput={draft.priceInput}
              discountPriceInput={draft.discountPriceInput}
              onChange={onUpdateDraft}
            />
          </section>

          {/* Media */}
          <section className="pt-4 border-t border-slate-200 dark:border-slate-800">
            <ServiceImageField
              scope="services"
              entityId={service?.id}
              image={draft.image}
              imageKey={draft.imageKey}
              onChange={({ image, imageKey }) => onUpdateDraft({ image, imageKey })}
              onUploadingChange={onUploadingChange}
            />
          </section>

          {/* Availability */}
          <section className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Availability
            </h3>

            <div className="flex items-center justify-between p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 gap-3">
              <div>
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  Individual Service Status
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {draft.isActive
                    ? 'Enabled for new bookings when its category and subcategory are active.'
                    : 'Paused individually. Existing bookings and invoices remain unaffected.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onUpdateDraft({ isActive: !draft.isActive })}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border shrink-0 cursor-pointer ${
                  draft.isActive
                    ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                    : 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30'
                }`}
              >
                <Power className="w-3.5 h-3.5" />
                {draft.isActive ? 'Enabled' : 'Paused'}
              </button>
            </div>

            {parentBlockers.length > 0 && (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-200 text-[11px] flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold">Currently hidden from new customer bookings:</div>
                  <ul className="list-disc ml-4 mt-0.5 space-y-0.5">
                    {parentBlockers.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {(service?.childCount ?? 0) > 0 && !draft.isActive && (
              <div className="p-2.5 rounded-lg bg-slate-100 dark:bg-slate-800/70 text-[11px] text-slate-600 dark:text-slate-300 flex items-center gap-2">
                <Info className="w-3.5 h-3.5 shrink-0 text-blue-500" />
                <span>
                  Pausing this parent will hide {service?.childCount} child variant(s) from new bookings without overwriting their individual statuses.
                </span>
              </div>
            )}
          </section>

          {/* Presentation */}
          <section className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Presentation
            </h3>

            <label className="flex items-center gap-2.5 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.isPopular}
                onChange={(e) => onUpdateDraft({ isPopular: e.target.checked })}
                className="rounded border-slate-300 text-blue-600"
              />
              <span className="text-xs font-medium text-slate-800 dark:text-slate-200">
                Highlight as Featured / Popular in customer catalogue
              </span>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Badge Tag
                </label>
                <input
                  type="text"
                  value={draft.tag}
                  onChange={(e) => onUpdateDraft({ tag: e.target.value })}
                  placeholder="e.g. Best Seller"
                  className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Tag Background
                </label>
                <input
                  type="text"
                  value={draft.tagBg}
                  onChange={(e) => onUpdateDraft({ tagBg: e.target.value })}
                  placeholder="#DBEAFE"
                  className="w-full px-2.5 py-1.5 rounded-lg text-xs font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Tag Text Color
                </label>
                <input
                  type="text"
                  value={draft.tagColor}
                  onChange={(e) => onUpdateDraft({ tagColor: e.target.value })}
                  placeholder="#1D4ED8"
                  className="w-full px-2.5 py-1.5 rounded-lg text-xs font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Audit Note (optional)
              </label>
              <input
                type="text"
                value={draft.reason}
                onChange={(e) => onUpdateDraft({ reason: e.target.value })}
                placeholder="Reason for this change (saved in Change History)"
                className="w-full px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>
          </section>

          {/* Read-only System Metadata */}
          {mode === 'edit' && service && (
            <section className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                System Metadata (Read-only)
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                <MetaCell label="Service ID" value={service.id} mono />
                <MetaCell label="Revision" value={`v${service.version}`} mono />
                <MetaCell
                  label="Bookings"
                  value={`${service.bookingCount} (${service.activeBookingCount ?? 0} active)`}
                />
                <MetaCell
                  label="Reviews"
                  value={
                    service.reviewCount > 0
                      ? `${service.rating.toFixed(1)}★ (${service.reviewCount})`
                      : 'No reviews'
                  }
                />
              </div>
              <div className="text-[10px] text-slate-400 font-mono flex flex-wrap gap-x-4 gap-y-1">
                <span>Created: {new Date(service.createdAt).toLocaleString('en-IN')}</span>
                <span>Updated: {new Date(service.updatedAt).toLocaleString('en-IN')}</span>
              </div>
            </section>
          )}
        </div>
      )}
    </CaseDrawer>
  );
}

function TabButton({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
        active
          ? 'bg-blue-600 text-white'
          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
      }`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

function MetaCell({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 min-w-0">
      <div className="text-[10px] text-slate-400">{label}</div>
      <div className={`text-slate-700 dark:text-slate-200 truncate mt-0.5 ${mono ? 'font-mono text-[10px]' : 'font-medium'}`}>
        {value}
      </div>
    </div>
  );
}
