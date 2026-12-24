"use client";

import React, { useCallback, useEffect, useState } from 'react';
import {
  Plus,
  Search,
  RefreshCw,
  Tag,
  Copy,
  Check,
  Edit3,
  Pause,
  Play,
  History,
  Trash2,
  ShieldCheck,
  Loader2,
  ChevronLeft,
  ChevronRight,
  Globe,
  Lock,
  Sparkles,
  BadgePercent,
  IndianRupee,
} from 'lucide-react';
import { DestructiveModal } from '@/components/ui/DestructiveModal';
import { OfferEditorDrawer } from './components/OfferEditorDrawer';
import { OfferRedemptionsDrawer } from './components/OfferRedemptionsDrawer';
import {
  AdminOffer,
  OffersListResponse,
  OffersSummary,
  formatDateShort,
  formatINR,
} from './types';

const STATUS_BADGE: Record<string, string> = {
  ACTIVE:
    'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
  PAUSED:
    'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
  DRAFT:
    'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  EXPIRED:
    'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
  ARCHIVED:
    'bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800/70 dark:text-slate-500 dark:border-slate-700/70',
};

const SCOPE_LABEL: Record<string, string> = {
  ALL_SERVICES: 'All services',
  SPECIFIC_CATEGORIES: 'Selected categories',
  SPECIFIC_SUBCATEGORIES: 'Selected subcategories',
  SPECIFIC_SERVICES: 'Selected services',
};

export default function OffersPage() {
  const [items, setItems] = useState<AdminOffer[]>([]);
  const [summary, setSummary] = useState<OffersSummary>({
    totalOffers: 0,
    activeOffers: 0,
    totalRedemptions: 0,
    totalDiscountGiven: 0,
  });
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [visibilityFilter, setVisibilityFilter] = useState('ALL');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingOffer, setEditingOffer] = useState<AdminOffer | null>(null);
  const [ledgerOffer, setLedgerOffer] = useState<AdminOffer | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminOffer | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3200);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 280);
    return () => clearTimeout(t);
  }, [search]);

  const fetchOffers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      qs.set('page', String(page));
      qs.set('limit', '20');
      if (debouncedSearch.trim()) qs.set('search', debouncedSearch.trim());
      if (statusFilter !== 'ALL') qs.set('status', statusFilter);
      if (typeFilter !== 'ALL') qs.set('type', typeFilter);
      if (visibilityFilter !== 'ALL') qs.set('visibility', visibilityFilter);

      const res = await fetch(`/api/offers?${qs.toString()}`);
      const data = (await res.json().catch(() => ({}))) as OffersListResponse & {
        message?: string;
      };
      if (!res.ok) {
        throw new Error(data?.message || 'Failed to load offers');
      }
      setItems(Array.isArray(data?.items) ? data.items : []);
      if (data?.summary) setSummary(data.summary);
      setTotal(data?.meta?.total ?? 0);
      setTotalPages(data?.meta?.totalPages ?? 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to fetch offers');
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, statusFilter, typeFilter, visibilityFilter]);

  useEffect(() => {
    fetchOffers();
  }, [fetchOffers]);

  const handleCopy = async (offer: AdminOffer) => {
    try {
      await navigator.clipboard.writeText(offer.code);
      setCopiedId(offer.id);
      setTimeout(() => setCopiedId((cur) => (cur === offer.id ? null : cur)), 1600);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleToggleStatus = async (offer: AdminOffer) => {
    const nextStatus = offer.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
    setTogglingId(offer.id);
    try {
      const res = await fetch(
        `/api/offers/${encodeURIComponent(offer.id)}/status`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            status: nextStatus,
            expectedVersion: offer.version,
          }),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message || 'Failed to update status');
      showToast(`${offer.code} is now ${nextStatus.toLowerCase()}.`);
      await fetchOffers();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to update status');
    } finally {
      setTogglingId(null);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(
        `/api/offers/${encodeURIComponent(deleteTarget.id)}`,
        { method: 'DELETE' },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message || 'Failed to delete offer');
      showToast(
        data?.archived
          ? `${deleteTarget.code} archived (has existing redemptions).`
          : `${deleteTarget.code} permanently deleted.`,
      );
      setDeleteTarget(null);
      await fetchOffers();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to remove offer');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-[1600px] mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-lg bg-blue-600/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Tag className="w-4 h-4" />
            </span>
            Offers & Coupons
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Create secure single-use coupon codes synced live across Mubryx Website and Customer App.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={fetchOffers}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            onClick={() => {
              setEditingOffer(null);
              setEditorOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Create Offer
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Total Offers"
          value={String(summary.totalOffers)}
          icon={<Tag className="w-4 h-4 text-blue-600 dark:text-blue-400" />}
          accent="bg-blue-50 dark:bg-blue-500/10"
        />
        <KpiCard
          label="Active Now"
          value={String(summary.activeOffers)}
          icon={<Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />}
          accent="bg-emerald-50 dark:bg-emerald-500/10"
        />
        <KpiCard
          label="Total Redemptions"
          value={String(summary.totalRedemptions)}
          icon={<BadgePercent className="w-4 h-4 text-violet-600 dark:text-violet-400" />}
          accent="bg-violet-50 dark:bg-violet-500/10"
        />
        <KpiCard
          label="Total Discount Given"
          value={formatINR(summary.totalDiscountGiven)}
          icon={<IndianRupee className="w-4 h-4 text-amber-600 dark:text-amber-400" />}
          accent="bg-amber-50 dark:bg-amber-500/10"
        />
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by code, title, or badge..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium text-slate-700 dark:text-slate-200"
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="PAUSED">Paused</option>
            <option value="DRAFT">Draft</option>
            <option value="EXPIRED">Expired</option>
            <option value="ARCHIVED">Archived</option>
          </select>

          <select
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium text-slate-700 dark:text-slate-200"
          >
            <option value="ALL">All Types</option>
            <option value="PERCENTAGE">Percentage (%)</option>
            <option value="FLAT">Flat (₹)</option>
          </select>

          <select
            value={visibilityFilter}
            onChange={(e) => {
              setVisibilityFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium text-slate-700 dark:text-slate-200"
          >
            <option value="ALL">All Visibility</option>
            <option value="PUBLIC">Public</option>
            <option value="PRIVATE">Private</option>
          </select>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-4 py-3 text-xs text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
        {loading ? (
          <div className="py-20 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" />
            Loading offers...
          </div>
        ) : items.length === 0 ? (
          <div className="py-20 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center mx-auto text-slate-400">
              <Tag className="w-6 h-6" />
            </div>
            <div className="text-sm font-bold text-slate-800 dark:text-slate-200">
              No offers found
            </div>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              Create your first coupon code (e.g. 10% OFF or ₹150 OFF) to run promotions on the website and mobile app.
            </p>
            <button
              onClick={() => {
                setEditingOffer(null);
                setEditorOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Create Offer
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950/70 text-[10px] uppercase tracking-wider text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3 font-semibold">Coupon & Offer</th>
                  <th className="px-4 py-3 font-semibold">Discount</th>
                  <th className="px-4 py-3 font-semibold">Usage</th>
                  <th className="px-4 py-3 font-semibold">Protection</th>
                  <th className="px-4 py-3 font-semibold">Validity</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {items.map((o) => {
                  const pct =
                    o.totalUsageLimit && o.totalUsageLimit > 0
                      ? Math.min(100, Math.round((o.usedCount / o.totalUsageLimit) * 100))
                      : null;
                  return (
                    <tr
                      key={o.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/35 transition-colors"
                    >
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-slate-900 dark:text-white tracking-wider px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                            {o.code}
                          </span>
                          <button
                            onClick={() => handleCopy(o)}
                            className="p-1 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer"
                            title="Copy code"
                          >
                            {copiedId === o.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-500" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                          {o.visibility === 'PUBLIC' ? (
                            <span
                              title="Visible publicly in app & website"
                              className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-blue-600 dark:text-blue-400"
                            >
                              <Globe className="w-3 h-3" />
                            </span>
                          ) : (
                            <span
                              title="Private (code entry only)"
                              className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-slate-500"
                            >
                              <Lock className="w-3 h-3" />
                            </span>
                          )}
                        </div>
                        <div className="font-medium text-slate-800 dark:text-slate-200 mt-1">
                          {o.title}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {SCOPE_LABEL[o.scope] || o.scope}
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="font-bold text-emerald-700 dark:text-emerald-400">
                          {o.offerLabel}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {o.minOrderAmount > 0
                            ? `Min ${formatINR(o.minOrderAmount)}`
                            : 'No min order'}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 min-w-[140px]">
                        <div className="font-mono font-semibold text-slate-900 dark:text-white">
                          {o.usedCount}
                          {o.totalUsageLimit ? ` / ${o.totalUsageLimit}` : ' used'}
                        </div>
                        {pct !== null && (
                          <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 mt-1.5 overflow-hidden">
                            <div
                              className="h-full bg-blue-600 rounded-full"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        )}
                        <div className="text-[11px] text-slate-500 mt-1">
                          {formatINR(o.totalDiscountGiven)} saved
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="flex flex-col gap-1 items-start">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300 border border-blue-200 dark:border-blue-500/30">
                            <ShieldCheck className="w-3 h-3" />
                            {o.perUserLimit === 1
                              ? '1× per user & phone'
                              : `${o.perUserLimit}× per user`}
                          </span>
                          {o.firstBookingOnly && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">
                              First booking only
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        <div>{formatDateShort(o.expiresAt)}</div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          From {formatDateShort(o.startsAt)}
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                            STATUS_BADGE[o.effectiveStatus] || STATUS_BADGE.DRAFT
                          }`}
                        >
                          {o.effectiveStatus}
                        </span>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="flex items-center justify-end gap-1">
                          {o.status !== 'ARCHIVED' && (
                            <button
                              onClick={() => handleToggleStatus(o)}
                              disabled={togglingId === o.id}
                              title={o.status === 'ACTIVE' ? 'Pause offer' : 'Activate offer'}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-500/10 cursor-pointer disabled:opacity-40"
                            >
                              {togglingId === o.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : o.status === 'ACTIVE' ? (
                                <Pause className="w-3.5 h-3.5" />
                              ) : (
                                <Play className="w-3.5 h-3.5 text-emerald-600" />
                              )}
                            </button>
                          )}
                          <button
                            onClick={() => setLedgerOffer(o)}
                            title="Redemptions ledger"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-violet-600 hover:bg-violet-50 dark:hover:bg-violet-500/10 cursor-pointer"
                          >
                            <History className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => {
                              setEditingOffer(o);
                              setEditorOpen(true);
                            }}
                            title="Edit offer"
                            className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-500/10 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          {o.status !== 'ARCHIVED' && (
                            <button
                              onClick={() => setDeleteTarget(o)}
                              title="Delete or archive offer"
                              className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {!loading && total > 0 && (
          <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
            <span>
              Showing {items.length} of {total} offers
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono">
                {page} / {totalPages}
              </span>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Drawers & Modals */}
      <OfferEditorDrawer
        isOpen={editorOpen}
        offer={editingOffer}
        onClose={() => {
          setEditorOpen(false);
          setEditingOffer(null);
        }}
        onSaved={async (saved, isNew) => {
          setEditorOpen(false);
          setEditingOffer(null);
          showToast(
            isNew ? `Offer ${saved.code} created.` : `Offer ${saved.code} updated.`,
          );
          await fetchOffers();
        }}
      />

      <OfferRedemptionsDrawer
        offer={ledgerOffer}
        onClose={() => setLedgerOffer(null)}
      />

      <DestructiveModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteConfirm}
        title={
          deleteTarget && deleteTarget.usedCount > 0
            ? `Archive Offer ${deleteTarget.code}?`
            : `Delete Offer ${deleteTarget?.code || ''}?`
        }
        description={
          deleteTarget && deleteTarget.usedCount > 0
            ? 'This coupon has redemptions and will be safely archived to preserve audit history.'
            : 'This coupon has no redemptions and will be permanently deleted.'
        }
        confirmText={
          deleteTarget && deleteTarget.usedCount > 0 ? 'Archive Offer' : 'Delete Offer'
        }
        requireReason={false}
        isLoading={deleting}
      />

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}

function KpiCard({
  label,
  value,
  icon,
  accent,
}: {
  label: string;
  value: string;
  icon: React.ReactNode;
  accent: string;
}) {
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex items-center gap-3.5 shadow-xs">
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${accent}`}>
        {icon}
      </div>
      <div className="min-w-0">
        <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
          {label}
        </div>
        <div className="text-lg font-bold text-slate-900 dark:text-white tracking-tight font-mono">
          {value}
        </div>
      </div>
    </div>
  );
}
