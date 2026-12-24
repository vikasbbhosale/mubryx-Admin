"use client";

import React, { useEffect, useMemo, useState } from 'react';
import {
  Dices,
  Loader2,
  ShieldCheck,
  Sparkles,
  Tag,
  Layers,
  Calendar,
  AlertCircle,
  Search,
} from 'lucide-react';
import { CaseDrawer } from '@/components/ui/CaseDrawer';
import {
  AdminOffer,
  CouponScope,
  CouponStatus,
  CouponType,
  CouponVisibility,
  SimpleCatalogOption,
  formatINR,
  toLocalDateTimeInput,
} from '../types';

interface OfferEditorDrawerProps {
  isOpen: boolean;
  offer: AdminOffer | null;
  onClose: () => void;
  onSaved: (saved: AdminOffer, isNew: boolean) => void;
}

type EditorTab = 'basic' | 'rules' | 'limits' | 'scope';

export function OfferEditorDrawer({
  isOpen,
  offer,
  onClose,
  onSaved,
}: OfferEditorDrawerProps) {
  const isEditing = Boolean(offer);
  const [tab, setTab] = useState<EditorTab>('basic');
  const [saving, setSaving] = useState(false);
  const [generatingCode, setGeneratingCode] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Basic
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [badgeLabel, setBadgeLabel] = useState('');
  const [visibility, setVisibility] = useState<CouponVisibility>('PUBLIC');
  const [status, setStatus] = useState<CouponStatus>('ACTIVE');
  const [displayOrder, setDisplayOrder] = useState('0');

  // Rules
  const [type, setType] = useState<CouponType>('PERCENTAGE');
  const [value, setValue] = useState('10');
  const [maxDiscountAmount, setMaxDiscountAmount] = useState('250');
  const [minOrderAmount, setMinOrderAmount] = useState('499');
  const [maxOrderAmount, setMaxOrderAmount] = useState('');
  const [sampleCartAmount, setSampleCartAmount] = useState('1000');

  // Limits & Anti-abuse
  const [perUserLimit, setPerUserLimit] = useState('1');
  const [totalUsageLimit, setTotalUsageLimit] = useState('');
  const [firstBookingOnly, setFirstBookingOnly] = useState(false);
  const [restoreOnCancel, setRestoreOnCancel] = useState(false);
  const [excludeAlreadyDiscounted, setExcludeAlreadyDiscounted] = useState(false);

  // Schedule
  const [startsAt, setStartsAt] = useState('');
  const [expiresAt, setExpiresAt] = useState('');

  // Scope
  const [scope, setScope] = useState<CouponScope>('ALL_SERVICES');
  const [categoryIds, setCategoryIds] = useState<string[]>([]);
  const [subCategoryIds, setSubCategoryIds] = useState<string[]>([]);
  const [serviceIds, setServiceIds] = useState<string[]>([]);
  const [scopeSearch, setScopeSearch] = useState('');

  // Dynamic catalog data
  const [categories, setCategories] = useState<SimpleCatalogOption[]>([]);
  const [subCategories, setSubCategories] = useState<SimpleCatalogOption[]>([]);
  const [services, setServices] = useState<SimpleCatalogOption[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setTab('basic');
    setError(null);
    setScopeSearch('');

    if (offer) {
      setCode(offer.code);
      setTitle(offer.title);
      setDescription(offer.description || '');
      setBadgeLabel(offer.badgeLabel || '');
      setVisibility(offer.visibility);
      setStatus(offer.status === 'EXPIRED' ? 'PAUSED' : offer.status);
      setDisplayOrder(String(offer.displayOrder ?? 0));
      setType(offer.type);
      setValue(String(offer.value));
      setMaxDiscountAmount(
        offer.maxDiscountAmount !== null ? String(offer.maxDiscountAmount) : '',
      );
      setMinOrderAmount(String(offer.minOrderAmount ?? 0));
      setMaxOrderAmount(
        offer.maxOrderAmount !== null ? String(offer.maxOrderAmount) : '',
      );
      setPerUserLimit(String(offer.perUserLimit ?? 1));
      setTotalUsageLimit(
        offer.totalUsageLimit !== null ? String(offer.totalUsageLimit) : '',
      );
      setFirstBookingOnly(Boolean(offer.firstBookingOnly));
      setRestoreOnCancel(Boolean(offer.restoreOnCancel));
      setExcludeAlreadyDiscounted(Boolean(offer.excludeAlreadyDiscounted));
      setStartsAt(toLocalDateTimeInput(offer.startsAt));
      setExpiresAt(toLocalDateTimeInput(offer.expiresAt));
      setScope(offer.scope);
      setCategoryIds(offer.applicableCategoryIds || []);
      setSubCategoryIds(offer.applicableSubCategoryIds || []);
      setServiceIds(offer.applicableServiceIds || []);
    } else {
      setCode('');
      setTitle('');
      setDescription('');
      setBadgeLabel('');
      setVisibility('PUBLIC');
      setStatus('ACTIVE');
      setDisplayOrder('0');
      setType('PERCENTAGE');
      setValue('10');
      setMaxDiscountAmount('250');
      setMinOrderAmount('499');
      setMaxOrderAmount('');
      setPerUserLimit('1');
      setTotalUsageLimit('');
      setFirstBookingOnly(false);
      setRestoreOnCancel(false);
      setExcludeAlreadyDiscounted(false);
      setStartsAt(toLocalDateTimeInput(new Date().toISOString()));
      setExpiresAt('');
      setScope('ALL_SERVICES');
      setCategoryIds([]);
      setSubCategoryIds([]);
      setServiceIds([]);
    }
  }, [isOpen, offer]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    async function loadCatalog() {
      setCatalogLoading(true);
      try {
        const [catRes, subRes, svcRes] = await Promise.all([
          fetch('/api/categories'),
          fetch('/api/subcategories'),
          fetch('/api/services?page=1&limit=100'),
        ]);
        const [cats, subs, svcs] = await Promise.all([
          catRes.ok ? catRes.json() : [],
          subRes.ok ? subRes.json() : [],
          svcRes.ok ? svcRes.json() : { items: [] },
        ]);
        if (!active) return;
        setCategories(Array.isArray(cats) ? cats : cats?.items || []);
        setSubCategories(Array.isArray(subs) ? subs : subs?.items || []);
        const svcItems = Array.isArray(svcs)
          ? svcs
          : Array.isArray(svcs?.items)
            ? svcs.items
            : Array.isArray(svcs?.services)
              ? svcs.services
              : [];
        setServices(svcItems);
      } catch {
        // Non-blocking; scope pickers still show existing selections
      } finally {
        if (active) setCatalogLoading(false);
      }
    }
    loadCatalog();
    return () => {
      active = false;
    };
  }, [isOpen]);

  const handleGenerateCode = async () => {
    setGeneratingCode(true);
    setError(null);
    try {
      const prefix =
        type === 'PERCENTAGE'
          ? `SAVE${Math.min(99, Math.max(1, Math.round(Number(value) || 10)))}`
          : 'MUBRYX';
      const res = await fetch(
        `/api/offers/generate-code?prefix=${encodeURIComponent(prefix)}&length=6`,
      );
      const data = await res.json();
      if (!res.ok || !data?.code) {
        throw new Error(data?.message || 'Failed to generate code');
      }
      setCode(data.code);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to generate code');
    } finally {
      setGeneratingCode(false);
    }
  };

  // Live discount calculator preview matching backend integer-paise math
  const preview = useMemo(() => {
    const subtotal = Math.max(0, Number(sampleCartAmount) || 0);
    const val = Math.max(0, Number(value) || 0);
    const cap = maxDiscountAmount.trim() ? Math.max(0, Number(maxDiscountAmount)) : null;
    const minOrd = Math.max(0, Number(minOrderAmount) || 0);
    const subPaise = Math.round(subtotal * 100);
    let discPaise = 0;
    const meetsMin = subtotal >= minOrd;
    if (meetsMin && subPaise > 0 && val > 0) {
      if (type === 'PERCENTAGE') {
        discPaise = Math.round((subPaise * Math.min(100, val)) / 100);
        if (cap !== null) discPaise = Math.min(discPaise, Math.round(cap * 100));
      } else {
        discPaise = Math.min(Math.round(val * 100), subPaise);
      }
    }
    const taxablePaise = Math.max(0, subPaise - discPaise);
    const gstPaise = Math.round((taxablePaise * 18) / 100);
    return {
      meetsMin,
      subtotal,
      discount: discPaise / 100,
      taxable: taxablePaise / 100,
      gst: gstPaise / 100,
      finalTotal: (taxablePaise + gstPaise) / 100,
    };
  }, [sampleCartAmount, type, value, maxDiscountAmount, minOrderAmount]);

  const toggleId = (list: string[], id: string, setter: (v: string[]) => void) => {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const normalizedCode = code.trim().toUpperCase().replace(/\s+/g, '');
    if (!isEditing && !/^[A-Z0-9][A-Z0-9_-]{2,31}$/.test(normalizedCode)) {
      setTab('basic');
      setError('Coupon code must be 3–32 chars (A-Z, 0-9, hyphen or underscore).');
      return;
    }
    if (title.trim().length < 2) {
      setTab('basic');
      setError('Offer title is required.');
      return;
    }
    const numVal = Number(value);
    if (!Number.isFinite(numVal) || numVal <= 0) {
      setTab('rules');
      setError('Discount value must be greater than 0.');
      return;
    }
    if (type === 'PERCENTAGE' && numVal > 100) {
      setTab('rules');
      setError('Percentage discount cannot exceed 100%.');
      return;
    }
    if (scope === 'SPECIFIC_CATEGORIES' && categoryIds.length === 0) {
      setTab('scope');
      setError('Select at least one category for this scope.');
      return;
    }
    if (scope === 'SPECIFIC_SUBCATEGORIES' && subCategoryIds.length === 0) {
      setTab('scope');
      setError('Select at least one subcategory for this scope.');
      return;
    }
    if (scope === 'SPECIFIC_SERVICES' && serviceIds.length === 0) {
      setTab('scope');
      setError('Select at least one service for this scope.');
      return;
    }

    const payload: Record<string, unknown> = {
      ...(isEditing ? { expectedVersion: offer?.version } : { code: normalizedCode }),
      title: title.trim(),
      description: description.trim() || undefined,
      badgeLabel: badgeLabel.trim() || undefined,
      type,
      value: numVal,
      maxDiscountAmount:
        type === 'PERCENTAGE'
          ? maxDiscountAmount.trim()
            ? Number(maxDiscountAmount)
            : null
          : null,
      minOrderAmount: minOrderAmount.trim() ? Number(minOrderAmount) : 0,
      maxOrderAmount: maxOrderAmount.trim() ? Number(maxOrderAmount) : null,
      perUserLimit: Math.max(1, Math.floor(Number(perUserLimit) || 1)),
      totalUsageLimit: totalUsageLimit.trim()
        ? Math.max(1, Math.floor(Number(totalUsageLimit)))
        : null,
      firstBookingOnly,
      restoreOnCancel,
      excludeAlreadyDiscounted,
      scope,
      applicableCategoryIds: scope === 'SPECIFIC_CATEGORIES' ? categoryIds : [],
      applicableSubCategoryIds:
        scope === 'SPECIFIC_SUBCATEGORIES' ? subCategoryIds : [],
      applicableServiceIds: scope === 'SPECIFIC_SERVICES' ? serviceIds : [],
      applicableCities: [],
      visibility,
      status,
      startsAt: startsAt ? new Date(startsAt).toISOString() : undefined,
      expiresAt: expiresAt ? new Date(expiresAt).toISOString() : null,
      displayOrder: Number(displayOrder) || 0,
    };

    setSaving(true);
    try {
      const res = await fetch(
        isEditing ? `/api/offers/${encodeURIComponent(offer!.id)}` : '/api/offers',
        {
          method: isEditing ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.message || 'Failed to save offer');
      }
      onSaved(data as AdminOffer, !isEditing);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save offer');
    } finally {
      setSaving(false);
    }
  };

  const q = scopeSearch.trim().toLowerCase();
  const filteredCategories = categories.filter((c) =>
    (c.name || c.title || '').toLowerCase().includes(q),
  );
  const filteredSubCategories = subCategories.filter((c) =>
    (c.name || c.title || '').toLowerCase().includes(q),
  );
  const filteredServices = services.filter((s) =>
    (s.title || s.name || '').toLowerCase().includes(q),
  );

  const tabs: Array<{ id: EditorTab; label: string; icon: React.ReactNode }> = [
    { id: 'basic', label: 'Details', icon: <Tag className="w-3.5 h-3.5" /> },
    { id: 'rules', label: 'Discount', icon: <Sparkles className="w-3.5 h-3.5" /> },
    { id: 'limits', label: 'Security & Limits', icon: <ShieldCheck className="w-3.5 h-3.5" /> },
    { id: 'scope', label: 'Targeting', icon: <Layers className="w-3.5 h-3.5" /> },
  ];

  const inputClass =
    'w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500';
  const labelClass =
    'block text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5';

  return (
    <CaseDrawer
      isOpen={isOpen}
      onClose={onClose}
      width="lg"
      title={isEditing ? `Edit Offer · ${offer?.code}` : 'Create New Offer'}
      subtitle={
        isEditing
          ? `Version ${offer?.version} · ${offer?.usedCount ?? 0} redemptions`
          : 'Configure coupon code, discount logic & single-use protection'
      }
      status={isEditing ? offer?.effectiveStatus : undefined}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="offer-editor-form"
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer shadow-xs"
          >
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {isEditing ? 'Save Changes' : 'Create Offer'}
          </button>
        </>
      }
    >
      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
              tab === t.id
                ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {t.icon}
            <span className="truncate">{t.label}</span>
          </button>
        ))}
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 p-3 text-rose-700 dark:text-rose-300 text-xs">
          <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <form id="offer-editor-form" onSubmit={handleSubmit} className="space-y-5">
        {tab === 'basic' && (
          <div className="space-y-4">
            <div>
              <label className={labelClass}>
                Coupon Code <span className="text-rose-500">*</span>
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  disabled={isEditing}
                  placeholder="e.g. SAVE20 or MUBRYX-AB12CD"
                  className={`${inputClass} font-mono uppercase tracking-wider disabled:opacity-60`}
                />
                {!isEditing && (
                  <button
                    type="button"
                    onClick={handleGenerateCode}
                    disabled={generatingCode}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-blue-200 dark:border-blue-500/30 bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-300 text-xs font-semibold hover:bg-blue-100 dark:hover:bg-blue-500/20 flex-shrink-0 cursor-pointer"
                  >
                    {generatingCode ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Dices className="w-3.5 h-3.5" />
                    )}
                    Auto Generate
                  </button>
                )}
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                {isEditing
                  ? 'Coupon codes are immutable after creation to protect audit integrity.'
                  : 'Always stored in uppercase. Uses cryptographically secure randomness when auto-generated.'}
              </p>
            </div>

            <div>
              <label className={labelClass}>
                Offer Title <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Festive 20% Off AC & Appliance Service"
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Description (Shown to Customers)</label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Explain terms simply — e.g. Valid once per customer on orders ₹499 and above."
                className={inputClass}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Badge Label (Optional)</label>
                <input
                  type="text"
                  value={badgeLabel}
                  onChange={(e) => setBadgeLabel(e.target.value)}
                  placeholder="e.g. FESTIVE, NEW USER"
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Display Priority Order</label>
                <input
                  type="number"
                  value={displayOrder}
                  onChange={(e) => setDisplayOrder(e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Visibility</label>
                <select
                  value={visibility}
                  onChange={(e) => setVisibility(e.target.value as CouponVisibility)}
                  className={inputClass}
                >
                  <option value="PUBLIC">Public (Listed on App & Web)</option>
                  <option value="PRIVATE">Private (Code Entry Only)</option>
                </select>
              </div>
              <div>
                <label className={labelClass}>Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as CouponStatus)}
                  className={inputClass}
                >
                  <option value="ACTIVE">Active (Live)</option>
                  <option value="PAUSED">Paused</option>
                  <option value="DRAFT">Draft</option>
                </select>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                <Calendar className="w-3.5 h-3.5" />
                Validity Schedule
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelClass}>Starts At</label>
                  <input
                    type="datetime-local"
                    value={startsAt}
                    onChange={(e) => setStartsAt(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>Expires At (Blank = No Expiry)</label>
                  <input
                    type="datetime-local"
                    value={expiresAt}
                    onChange={(e) => setExpiresAt(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === 'rules' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  { id: 'PERCENTAGE', label: 'Percentage Off (%)', desc: 'e.g. 10%, 20% off' },
                  { id: 'FLAT', label: 'Flat Amount Off (₹)', desc: 'e.g. ₹150 off order' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setType(opt.id)}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    type === opt.id
                      ? 'border-blue-500 bg-blue-50 dark:bg-blue-500/10'
                      : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    {opt.label}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{opt.desc}</div>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>
                  {type === 'PERCENTAGE' ? 'Discount Percent (%)' : 'Flat Discount (₹)'}{' '}
                  <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={type === 'PERCENTAGE' ? '100' : undefined}
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  className={inputClass}
                />
              </div>
              {type === 'PERCENTAGE' && (
                <div>
                  <label className={labelClass}>Max Discount Cap (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={maxDiscountAmount}
                    onChange={(e) => setMaxDiscountAmount(e.target.value)}
                    placeholder="Optional cap e.g. 250"
                    className={inputClass}
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Minimum Order Amount (₹)</label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={minOrderAmount}
                  onChange={(e) => setMinOrderAmount(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Maximum Order Amount (₹ Optional)</label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={maxOrderAmount}
                  onChange={(e) => setMaxOrderAmount(e.target.value)}
                  placeholder="No upper limit"
                  className={inputClass}
                />
              </div>
            </div>

            {/* Live Pricing Simulator */}
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-500/5 p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-emerald-900 dark:text-emerald-300">
                    Live Checkout Math Preview
                  </div>
                  <div className="text-[11px] text-emerald-700/80 dark:text-emerald-400/80">
                    Exact integer-paise calculation · 18% GST applied after discount
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] text-emerald-800 dark:text-emerald-300">
                    Test Cart ₹
                  </span>
                  <input
                    type="number"
                    value={sampleCartAmount}
                    onChange={(e) => setSampleCartAmount(e.target.value)}
                    className="w-24 px-2 py-1 rounded-md border border-emerald-300 dark:border-emerald-500/40 bg-white dark:bg-slate-900 text-xs font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-4 gap-2 pt-2 border-t border-emerald-200/80 dark:border-emerald-500/20 text-[11px]">
                <div>
                  <div className="text-slate-500">Subtotal</div>
                  <div className="font-bold font-mono text-slate-900 dark:text-white">
                    {formatINR(preview.subtotal)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Discount</div>
                  <div className="font-bold font-mono text-emerald-600 dark:text-emerald-400">
                    -{formatINR(preview.discount)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">GST (18%)</div>
                  <div className="font-bold font-mono text-slate-900 dark:text-white">
                    {formatINR(preview.gst)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Payable</div>
                  <div className="font-bold font-mono text-slate-900 dark:text-white">
                    {formatINR(preview.finalTotal)}
                  </div>
                </div>
              </div>
              {!preview.meetsMin && (
                <div className="text-[11px] text-amber-700 dark:text-amber-400 font-medium">
                  Below minimum order of {formatINR(Number(minOrderAmount) || 0)} — discount will not apply.
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'limits' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-blue-200 dark:border-blue-500/30 bg-blue-50/70 dark:bg-blue-500/10 p-3.5 text-[11px] text-blue-900 dark:text-blue-200 flex gap-2.5">
              <ShieldCheck className="w-4 h-4 flex-shrink-0 text-blue-600 dark:text-blue-400 mt-0.5" />
              <div>
                <span className="font-bold">Zero-Loophole Protection Active:</span>{' '}
                Row-level DB locks (`FOR UPDATE`) plus partial unique indexes on both
                account ID and normalized phone number prevent parallel requests,
                phone-format spoofing, and delete-and-re-signup abuse.
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Usage Limit Per User</label>
                <input
                  type="number"
                  min="1"
                  max="100"
                  value={perUserLimit}
                  onChange={(e) => setPerUserLimit(e.target.value)}
                  className={inputClass}
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Recommended: <strong>1</strong> (strictly single-use per user & phone).
                </p>
              </div>
              <div>
                <label className={labelClass}>Total Global Usage Cap</label>
                <input
                  type="number"
                  min="1"
                  value={totalUsageLimit}
                  onChange={(e) => setTotalUsageLimit(e.target.value)}
                  placeholder="Unlimited"
                  className={inputClass}
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Leave empty for unlimited total redemptions.
                </p>
              </div>
            </div>

            <div className="space-y-2.5 pt-2">
              <ToggleRow
                checked={firstBookingOnly}
                onChange={setFirstBookingOnly}
                title="First Booking Only"
                desc="Reject if the customer already has any non-cancelled booking."
              />
              <ToggleRow
                checked={excludeAlreadyDiscounted}
                onChange={setExcludeAlreadyDiscounted}
                title="Exclude Already-Discounted Services"
                desc="Prevents stacking this coupon on top of catalog sale prices."
              />
              <ToggleRow
                checked={restoreOnCancel}
                onChange={setRestoreOnCancel}
                title="Restore Coupon on Early Cancellation"
                desc="Keep OFF to prevent cancel-and-reuse loops. Only restores before work starts."
              />
            </div>
          </div>
        )}

        {tab === 'scope' && (
          <div className="space-y-4">
            <div>
              <label className={labelClass}>Applicable Services Scope</label>
              <select
                value={scope}
                onChange={(e) => setScope(e.target.value as CouponScope)}
                className={inputClass}
              >
                <option value="ALL_SERVICES">All Services (Storewide)</option>
                <option value="SPECIFIC_CATEGORIES">Specific Categories</option>
                <option value="SPECIFIC_SUBCATEGORIES">Specific Subcategories</option>
                <option value="SPECIFIC_SERVICES">Specific Services</option>
              </select>
            </div>

            {scope !== 'ALL_SERVICES' && (
              <div className="space-y-2.5">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={scopeSearch}
                    onChange={(e) => setScopeSearch(e.target.value)}
                    placeholder="Filter catalog items..."
                    className={`${inputClass} pl-8`}
                  />
                </div>

                {catalogLoading ? (
                  <div className="py-8 flex items-center justify-center text-slate-500 gap-2 text-xs">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Loading catalog...
                  </div>
                ) : (
                  <div className="max-h-64 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
                    {scope === 'SPECIFIC_CATEGORIES' &&
                      filteredCategories.map((c) => (
                        <ScopeCheckboxRow
                          key={c.id}
                          checked={categoryIds.includes(c.id)}
                          label={c.name || c.title || c.id}
                          onToggle={() => toggleId(categoryIds, c.id, setCategoryIds)}
                        />
                      ))}
                    {scope === 'SPECIFIC_SUBCATEGORIES' &&
                      filteredSubCategories.map((sc) => (
                        <ScopeCheckboxRow
                          key={sc.id}
                          checked={subCategoryIds.includes(sc.id)}
                          label={sc.name || sc.title || sc.id}
                          onToggle={() =>
                            toggleId(subCategoryIds, sc.id, setSubCategoryIds)
                          }
                        />
                      ))}
                    {scope === 'SPECIFIC_SERVICES' &&
                      filteredServices.map((s) => (
                        <ScopeCheckboxRow
                          key={s.id}
                          checked={serviceIds.includes(s.id)}
                          label={s.title || s.name || s.id}
                          meta={
                            typeof s.price === 'number' ? formatINR(s.price) : undefined
                          }
                          onToggle={() => toggleId(serviceIds, s.id, setServiceIds)}
                        />
                      ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </form>
    </CaseDrawer>
  );
}

function ToggleRow({
  checked,
  onChange,
  title,
  desc,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  title: string;
  desc: string;
}) {
  return (
    <label className="flex items-start justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 cursor-pointer hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
      <div>
        <div className="text-xs font-semibold text-slate-900 dark:text-white">
          {title}
        </div>
        <div className="text-[11px] text-slate-500 mt-0.5">{desc}</div>
      </div>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
      />
    </label>
  );
}

function ScopeCheckboxRow({
  checked,
  label,
  meta,
  onToggle,
}: {
  checked: boolean;
  label: string;
  meta?: string;
  onToggle: () => void;
}) {
  return (
    <label className="flex items-center justify-between gap-3 px-3 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer">
      <div className="flex items-center gap-2.5 min-w-0">
        <input
          type="checkbox"
          checked={checked}
          onChange={onToggle}
          className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
        />
        <span className="text-xs text-slate-800 dark:text-slate-200 truncate">
          {label}
        </span>
      </div>
      {meta && (
        <span className="text-[11px] font-mono text-slate-500 flex-shrink-0">
          {meta}
        </span>
      )}
    </label>
  );
}
