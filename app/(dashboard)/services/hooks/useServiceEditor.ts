'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  computeDraftPricing,
  type CatalogServiceItem,
  type ServiceEditorDraft,
} from '../types';

export type EditorMode = 'closed' | 'create' | 'edit';

export interface ConflictState {
  message: string;
  currentVersion?: number;
  currentUpdatedAt?: string;
}

function emptyDraft(defaultCategoryId = '', defaultSubCategoryId = ''): ServiceEditorDraft {
  return {
    categoryId: defaultCategoryId,
    subCategoryId: defaultSubCategoryId,
    parentId: '',
    title: '',
    description: '',
    priceInput: '',
    discountPriceInput: '',
    duration: '45 mins',
    features: [],
    isActive: true,
    isPopular: false,
    image: null,
    imageKey: null,
    tag: '',
    tagBg: '',
    tagColor: '',
    iconBg: '',
    iconColor: '',
    svgType: '',
    reason: '',
  };
}

function serviceToDraft(service: CatalogServiceItem): ServiceEditorDraft {
  return {
    categoryId: service.categoryId || '',
    subCategoryId: service.subCategoryId || '',
    parentId: service.parentId || '',
    title: service.title || '',
    description: service.description || '',
    priceInput:
      service.price !== null && service.price !== undefined ? String(service.price) : '',
    discountPriceInput:
      service.discountPrice !== null && service.discountPrice !== undefined
        ? String(service.discountPrice)
        : '',
    duration: service.duration || '45 mins',
    features: Array.isArray(service.features) ? [...service.features] : [],
    isActive: Boolean(service.isActive),
    isPopular: Boolean(service.isPopular),
    image: service.image ?? null,
    imageKey: service.imageKey ?? null,
    tag: service.tag || '',
    tagBg: service.tagBg || '',
    tagColor: service.tagColor || '',
    iconBg: service.iconBg || '',
    iconColor: service.iconColor || '',
    svgType: service.svgType || '',
    reason: '',
  };
}

function draftFingerprint(d: ServiceEditorDraft): string {
  return JSON.stringify({
    categoryId: d.categoryId,
    subCategoryId: d.subCategoryId,
    parentId: d.parentId,
    title: d.title.trim(),
    description: d.description.trim(),
    priceInput: d.priceInput.trim(),
    discountPriceInput: d.discountPriceInput.trim(),
    duration: d.duration.trim(),
    features: d.features.map((f) => f.trim()).filter(Boolean),
    isActive: d.isActive,
    isPopular: d.isPopular,
    image: d.image ?? null,
    imageKey: d.imageKey ?? null,
    tag: d.tag.trim(),
    tagBg: d.tagBg.trim(),
    tagColor: d.tagColor.trim(),
    iconBg: d.iconBg.trim(),
    iconColor: d.iconColor.trim(),
    svgType: d.svgType.trim(),
  });
}

export function useServiceEditor() {
  const [mode, setMode] = useState<EditorMode>('closed');
  const [service, setService] = useState<CatalogServiceItem | null>(null);
  const [draft, setDraft] = useState<ServiceEditorDraft>(() => emptyDraft());
  const [initialFingerprint, setInitialFingerprint] = useState('');
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<ConflictState | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const detailReqRef = useRef(0);

  const openCreate = useCallback((defaultCategoryId = '', defaultSubCategoryId = '') => {
    detailReqRef.current += 1;
    const d = emptyDraft(defaultCategoryId, defaultSubCategoryId);
    setMode('create');
    setService(null);
    setDraft(d);
    setInitialFingerprint(draftFingerprint(d));
    setSaveError(null);
    setConflict(null);
    setLoadingDetail(false);
  }, []);

  const loadServiceDetail = useCallback(async (id: string, preserveDraftIfDirty = false) => {
    const seq = ++detailReqRef.current;
    setLoadingDetail(true);
    try {
      const res = await fetch(`/api/services/${encodeURIComponent(id)}`);
      const data = await res.json().catch(() => ({}));
      if (seq !== detailReqRef.current) return;
      if (!res.ok) {
        setSaveError(data?.message || 'Could not load latest service details.');
        return;
      }
      const full = data as CatalogServiceItem;
      setService(full);
      if (!preserveDraftIfDirty) {
        const d = serviceToDraft(full);
        setDraft(d);
        setInitialFingerprint(draftFingerprint(d));
        setConflict(null);
        setSaveError(null);
      }
    } catch (err: unknown) {
      if (seq === detailReqRef.current) {
        setSaveError(
          err instanceof Error && err.message ? err.message : 'Failed to load service details.',
        );
      }
    } finally {
      if (seq === detailReqRef.current) {
        setLoadingDetail(false);
      }
    }
  }, []);

  const openEdit = useCallback(
    (item: CatalogServiceItem) => {
      const d = serviceToDraft(item);
      setMode('edit');
      setService(item);
      setDraft(d);
      setInitialFingerprint(draftFingerprint(d));
      setSaveError(null);
      setConflict(null);
      void loadServiceDetail(item.id, false);
    },
    [loadServiceDetail],
  );

  const close = useCallback(() => {
    detailReqRef.current += 1;
    setMode('closed');
    setService(null);
    setSaveError(null);
    setConflict(null);
    setLoadingDetail(false);
  }, []);

  const updateDraft = useCallback((patch: Partial<ServiceEditorDraft>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
    setSaveError(null);
  }, []);

  const pricing = useMemo(
    () => computeDraftPricing(draft.priceInput, draft.discountPriceInput),
    [draft.priceInput, draft.discountPriceInput],
  );

  const validationErrors = useMemo(() => {
    const errs: Record<string, string> = {};
    if (!draft.title.trim()) errs.title = 'Service title is required.';
    if (!draft.description.trim()) errs.description = 'Description is required.';
    if (!draft.categoryId) errs.categoryId = 'Select a category.';
    if (!draft.duration.trim()) errs.duration = 'Duration is required.';
    if (pricing.errors.price) errs.price = pricing.errors.price;
    if (pricing.errors.discountPrice) errs.discountPrice = pricing.errors.discountPrice;
    return errs;
  }, [draft.title, draft.description, draft.categoryId, draft.duration, pricing.errors]);

  const isDirty = useMemo(
    () => mode !== 'closed' && draftFingerprint(draft) !== initialFingerprint,
    [mode, draft, initialFingerprint],
  );

  const isValid = Object.keys(validationErrors).length === 0;

  // Warn before browser tab unload when unsaved changes exist
  useEffect(() => {
    if (!isDirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);

  const save = useCallback(async (): Promise<{
    ok: boolean;
    saved?: CatalogServiceItem;
    error?: string;
  }> => {
    if (!isValid || saving || uploadingImage) {
      return { ok: false, error: 'Please fix validation errors before saving.' };
    }
    setSaving(true);
    setSaveError(null);
    setConflict(null);

    const payload: Record<string, unknown> = {
      categoryId: draft.categoryId,
      subCategoryId: draft.subCategoryId.trim() ? draft.subCategoryId.trim() : null,
      parentId: draft.parentId.trim() ? draft.parentId.trim() : null,
      title: draft.title.trim(),
      description: draft.description.trim(),
      price: pricing.priceNum,
      discountPrice: draft.discountPriceInput.trim() === '' ? null : pricing.discountNum,
      duration: draft.duration.trim(),
      features: draft.features.map((f) => f.trim()).filter(Boolean),
      isActive: draft.isActive,
      isPopular: draft.isPopular,
      image: draft.image,
      imageKey: draft.imageKey,
      tag: draft.tag.trim() ? draft.tag.trim() : null,
      tagBg: draft.tagBg.trim() ? draft.tagBg.trim() : null,
      tagColor: draft.tagColor.trim() ? draft.tagColor.trim() : null,
      iconBg: draft.iconBg.trim() ? draft.iconBg.trim() : null,
      iconColor: draft.iconColor.trim() ? draft.iconColor.trim() : null,
      svgType: draft.svgType.trim() ? draft.svgType.trim() : null,
      ...(draft.reason.trim() ? { reason: draft.reason.trim() } : {}),
    };

    try {
      if (mode === 'create') {
        const res = await fetch('/api/services', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          const msg = data?.message || 'Failed to create service.';
          setSaveError(msg);
          return { ok: false, error: msg };
        }
        const created = data as CatalogServiceItem;
        setService(created);
        setMode('edit');
        const nextDraft = serviceToDraft(created);
        setDraft(nextDraft);
        setInitialFingerprint(draftFingerprint(nextDraft));
        return { ok: true, saved: created };
      }

      if (!service) return { ok: false, error: 'No service selected.' };

      payload.expectedVersion = service.version;
      payload.expectedUpdatedAt = service.updatedAt;

      const res = await fetch(`/api/services/${encodeURIComponent(service.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));

      if (res.status === 409 && data?.errorCode === 'CATALOG_VERSION_CONFLICT') {
        setConflict({
          message: data?.message || 'Another administrator modified this service.',
          currentVersion: data?.currentVersion,
          currentUpdatedAt: data?.currentUpdatedAt,
        });
        return { ok: false, error: data?.message };
      }

      if (!res.ok) {
        const msg = data?.message || 'Failed to save changes.';
        setSaveError(msg);
        return { ok: false, error: msg };
      }

      const updated = (data?.service || data) as CatalogServiceItem;
      setService(updated);
      const nextDraft = serviceToDraft(updated);
      setDraft(nextDraft);
      setInitialFingerprint(draftFingerprint(nextDraft));
      return { ok: true, saved: updated };
    } catch (err: unknown) {
      const msg =
        err instanceof Error && err.message ? err.message : 'Network error while saving service.';
      setSaveError(msg);
      return { ok: false, error: msg };
    } finally {
      setSaving(false);
    }
  }, [draft, isValid, mode, pricing, saving, service, uploadingImage]);

  const reloadLatest = useCallback(async () => {
    if (!service) return;
    await loadServiceDetail(service.id, false);
  }, [loadServiceDetail, service]);

  return {
    mode,
    isOpen: mode !== 'closed',
    service,
    draft,
    updateDraft,
    openCreate,
    openEdit,
    close,
    loadingDetail,
    saving,
    saveError,
    conflict,
    uploadingImage,
    setUploadingImage,
    pricing,
    validationErrors,
    isDirty,
    isValid,
    save,
    reloadLatest,
  };
}
