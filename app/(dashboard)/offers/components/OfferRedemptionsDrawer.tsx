"use client";

import React, { useEffect, useState } from 'react';
import { Loader2, ChevronLeft, ChevronRight, ReceiptText } from 'lucide-react';
import { CaseDrawer } from '@/components/ui/CaseDrawer';
import {
  AdminOffer,
  OfferRedemption,
  formatDateShort,
  formatINR,
} from '../types';

interface OfferRedemptionsDrawerProps {
  offer: AdminOffer | null;
  onClose: () => void;
}

export function OfferRedemptionsDrawer({
  offer,
  onClose,
}: OfferRedemptionsDrawerProps) {
  const [items, setItems] = useState<OfferRedemption[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setPage(1);
  }, [offer?.id]);

  useEffect(() => {
    if (!offer) return;
    let active = true;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/offers/${encodeURIComponent(offer!.id)}/redemptions?page=${page}&limit=20`,
        );
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data?.message || 'Failed to load redemptions');
        if (!active) return;
        setItems(Array.isArray(data?.items) ? data.items : []);
        setTotalPages(data?.meta?.totalPages ?? 1);
        setTotal(data?.meta?.total ?? 0);
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : 'Unable to load ledger');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [offer, page]);

  return (
    <CaseDrawer
      isOpen={Boolean(offer)}
      onClose={onClose}
      width="xl"
      title={`Redemptions Ledger · ${offer?.code || ''}`}
      subtitle={`${offer?.title || ''} · ${total} total records`}
      status={offer?.effectiveStatus}
    >
      {error && (
        <div className="rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 p-3 text-rose-700 dark:text-rose-300 text-xs">
          {error}
        </div>
      )}

      {loading ? (
        <div className="py-16 flex items-center justify-center gap-2 text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Loading redemption audit trail...</span>
        </div>
      ) : items.length === 0 ? (
        <div className="py-16 text-center space-y-2">
          <ReceiptText className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
          <div className="text-sm font-semibold text-slate-700 dark:text-slate-300">
            No redemptions yet
          </div>
          <p className="text-xs text-slate-500">
            Once customers apply {offer?.code} during checkout, every booking will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950 text-[10px] uppercase tracking-wider text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-3.5 py-2.5 font-semibold">Customer</th>
                  <th className="px-3.5 py-2.5 font-semibold">Booking</th>
                  <th className="px-3.5 py-2.5 font-semibold text-right">Subtotal</th>
                  <th className="px-3.5 py-2.5 font-semibold text-right">Discount</th>
                  <th className="px-3.5 py-2.5 font-semibold text-right">GST (18%)</th>
                  <th className="px-3.5 py-2.5 font-semibold text-right">Final Total</th>
                  <th className="px-3.5 py-2.5 font-semibold">Status</th>
                  <th className="px-3.5 py-2.5 font-semibold">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {items.map((r) => (
                  <tr
                    key={r.id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-3.5 py-2.5">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {r.userName}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {r.userPhone}
                      </div>
                    </td>
                    <td className="px-3.5 py-2.5 font-mono text-slate-700 dark:text-slate-300">
                      {r.bookingNumber}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono">
                      {formatINR(r.eligibleSubtotal)}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                      -{formatINR(r.discountAmount)}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono text-slate-500">
                      {formatINR(r.taxAfterCoupon)}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono font-bold text-slate-900 dark:text-white">
                      {formatINR(r.finalTotalAmount)}
                    </td>
                    <td className="px-3.5 py-2.5">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          r.status === 'REDEEMED'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                            : 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="px-3.5 py-2.5 text-slate-500 whitespace-nowrap">
                      {formatDateShort(r.redeemedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>
                Page {page} of {totalPages}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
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
      )}
    </CaseDrawer>
  );
}
