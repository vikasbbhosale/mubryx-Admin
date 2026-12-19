'use client';

import { useState } from 'react';
import { AlertTriangle, Loader2, Power, X } from 'lucide-react';
import type {
  CatalogCategory,
  CatalogSubCategory,
  CategoryPlacement,
} from '../types';
import { ServiceImageField } from './ServiceImageField';

export type CategoryModalTarget =
  | { kind: 'category'; mode: 'create' | 'edit'; item?: CatalogCategory }
  | { kind: 'subcategory'; mode: 'create' | 'edit'; item?: CatalogSubCategory; defaultCategoryId?: string }
  | null;

interface Props {
  target: CategoryModalTarget;
  categories: CatalogCategory[];
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
}

function toSlug(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function getErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

export function CategoryManagerModal({ target, categories, onClose, onSaved }: Props) {
  if (!target) return null;
  const key = `${target.kind}:${target.mode}:${target.item?.id ?? (target.kind === 'subcategory' ? target.defaultCategoryId : undefined) ?? 'new'}:${target.item?.version ?? 0}`;
  return (
    <CategoryManagerModalInner
      key={key}
      target={target}
      categories={categories}
      onClose={onClose}
      onSaved={onSaved}
    />
  );
}

function CategoryManagerModalInner({
  target,
  categories,
  onClose,
  onSaved,
}: Omit<Props, 'target'> & { target: NonNullable<CategoryModalTarget> }) {
  const isCatInit = target.kind === 'category';
  const catItem = target.kind === 'category' ? target.item : undefined;
  const subItem = target.kind === 'subcategory' ? target.item : undefined;

  const [name, setName] = useState(isCatInit ? catItem?.name || '' : subItem?.name || '');
  const [slug, setSlug] = useState(isCatInit ? catItem?.slug || '' : subItem?.slug || '');
  const [slugEdited, setSlugEdited] = useState(target.mode === 'edit');
  const [description, setDescription] = useState(
    isCatInit ? catItem?.description || '' : subItem?.description || '',
  );
  const [categoryId, setCategoryId] = useState(
    target.kind === 'subcategory'
      ? subItem?.categoryId || target.defaultCategoryId || categories[0]?.id || ''
      : '',
  );
  const [placement, setPlacement] = useState<CategoryPlacement>(catItem?.placement || 'NONE');
  const [displayOrder, setDisplayOrder] = useState(
    String((isCatInit ? catItem?.displayOrder : subItem?.displayOrder) ?? 0),
  );
  const [isActive, setIsActive] = useState(
    (isCatInit ? catItem?.isActive : subItem?.isActive) ?? true,
  );
  const [image, setImage] = useState<string | null>(
    (isCatInit ? catItem?.image : subItem?.image) ?? null,
  );
  const [imageKey, setImageKey] = useState<string | null>(
    (isCatInit ? catItem?.imageKey : subItem?.imageKey) ?? null,
  );
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleNameChange = (val: string) => {
    setName(val);
    if (!slugEdited && target.mode === 'create') {
      setSlug(toSlug(val));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !slug.trim()) {
      setError('Name and slug are required.');
      return;
    }
    if (target.kind === 'subcategory' && !categoryId) {
      setError('Select a parent category.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const isCat = target.kind === 'category';
      const isEdit = target.mode === 'edit' && target.item;
      const endpoint = isCat
        ? isEdit
          ? `/api/categories/${encodeURIComponent(target.item!.id)}`
          : '/api/categories'
        : isEdit
          ? `/api/subcategories/${encodeURIComponent(target.item!.id)}`
          : '/api/subcategories';

      const payload: Record<string, unknown> = {
        name: name.trim(),
        slug: slug.trim().toLowerCase(),
        description: description.trim() || null,
        displayOrder: Math.max(0, Number.parseInt(displayOrder, 10) || 0),
        isActive,
        image,
        imageKey,
        ...(isCat ? { placement } : { categoryId }),
        ...(isEdit
          ? {
              expectedVersion: target.item!.version,
            }
          : {}),
      };

      const res = await fetch(endpoint, {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.message || `Failed to save ${target.kind}`);
      }

      await onSaved(
        `${isCat ? 'Category' : 'Subcategory'} "${name.trim()}" ${isEdit ? 'updated' : 'created'}.`,
      );
      onClose();
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Unable to save changes.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            {target.mode === 'create' ? 'Create' : 'Edit'}{' '}
            {target.kind === 'category' ? 'Category' : 'Subcategory'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs max-h-[80vh] overflow-y-auto custom-scrollbar">
          {error && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {target.kind === 'subcategory' && (
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Parent Category *
              </label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500 cursor-pointer"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Name *
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Slug *
              </label>
              <input
                type="text"
                value={slug}
                onChange={(e) => {
                  setSlugEdited(true);
                  setSlug(e.target.value);
                }}
                placeholder="lowercase-with-hyphens"
                className="w-full px-3 py-2 rounded-lg font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Description
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            {target.kind === 'category' && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Placement
                </label>
                <select
                  value={placement}
                  onChange={(e) => setPlacement(e.target.value as CategoryPlacement)}
                  className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500 cursor-pointer"
                >
                  <option value="QUICK_SERVICE">Quick Service</option>
                  <option value="APPLIANCE">Appliance</option>
                  <option value="CLEANING">Cleaning</option>
                  <option value="NONE">None</option>
                </select>
              </div>
            )}
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Display Order
              </label>
              <input
                type="number"
                min={0}
                value={displayOrder}
                onChange={(e) => setDisplayOrder(e.target.value)}
                className="w-full px-3 py-2 rounded-lg font-mono bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <ServiceImageField
            scope={target.kind === 'category' ? 'categories' : 'subcategories'}
            entityId={target.item?.id}
            image={image}
            imageKey={imageKey}
            onChange={(next) => {
              setImage(next.image);
              setImageKey(next.imageKey);
            }}
            onUploadingChange={setUploading}
            label={target.kind === 'category' ? 'Category Image' : 'Subcategory Image'}
          />

          <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
            <div>
              <div className="font-semibold text-slate-900 dark:text-white">Active Status</div>
              <div className="text-[11px] text-slate-500">
                Pausing hides nested services from new bookings without altering their own flags.
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsActive((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold border cursor-pointer shrink-0 ${
                isActive
                  ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                  : 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30'
              }`}
            >
              <Power className="w-3.5 h-3.5" />
              {isActive ? 'Active' : 'Paused'}
            </button>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || uploading}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-bold disabled:opacity-50 cursor-pointer"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{target.mode === 'create' ? 'Create' : 'Save Changes'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
