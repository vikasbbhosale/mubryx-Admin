'use client';

import { X } from 'lucide-react';
import { computeDraftPricing, formatInr } from '../types';

interface Props {
  priceInput: string;
  discountPriceInput: string;
  onChange: (patch: { priceInput?: string; discountPriceInput?: string }) => void;
}

export function ServicePriceFields({ priceInput, discountPriceInput, onChange }: Props) {
  const pricing = computeDraftPricing(priceInput, discountPriceInput);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label
            htmlFor="svc-price"
            className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1"
          >
            Base Price (INR) *
          </label>
          <input
            id="svc-price"
            type="text"
            inputMode="decimal"
            value={priceInput}
            onChange={(e) => onChange({ priceInput: e.target.value })}
            placeholder="e.g. 599"
            className={`w-full px-3 py-2 rounded-lg text-xs font-mono bg-white dark:bg-slate-950 border text-slate-900 dark:text-slate-100 focus:outline-none ${
              pricing.errors.price
                ? 'border-rose-500 focus:border-rose-500'
                : 'border-slate-200 dark:border-slate-800 focus:border-blue-500'
            }`}
          />
          {pricing.errors.price && (
            <p className="text-[11px] text-rose-600 dark:text-rose-400 mt-1">
              {pricing.errors.price}
            </p>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label
              htmlFor="svc-discount-price"
              className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
            >
              Discounted Price (INR)
            </label>
            {discountPriceInput.trim() !== '' && (
              <button
                type="button"
                onClick={() => onChange({ discountPriceInput: '' })}
                className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
              >
                <X className="w-2.5 h-2.5" />
                Remove discount
              </button>
            )}
          </div>
          <input
            id="svc-discount-price"
            type="text"
            inputMode="decimal"
            value={discountPriceInput}
            onChange={(e) => onChange({ discountPriceInput: e.target.value })}
            placeholder="Leave blank for no discount (0 for free)"
            className={`w-full px-3 py-2 rounded-lg text-xs font-mono bg-white dark:bg-slate-950 border text-slate-900 dark:text-slate-100 focus:outline-none ${
              pricing.errors.discountPrice
                ? 'border-rose-500 focus:border-rose-500'
                : 'border-slate-200 dark:border-slate-800 focus:border-blue-500'
            }`}
          />
          {pricing.errors.discountPrice && (
            <p className="text-[11px] text-rose-600 dark:text-rose-400 mt-1">
              {pricing.errors.discountPrice}
            </p>
          )}
        </div>
      </div>

      {/* Live effective selling summary */}
      <div className="rounded-xl p-3 bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
        <div>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
            Effective Selling Price
          </span>
          <div className="flex items-baseline gap-2 mt-0.5 font-mono">
            <span className="text-base font-bold text-slate-900 dark:text-white">
              {pricing.effectivePrice !== null ? formatInr(pricing.effectivePrice) : '—'}
            </span>
            {pricing.discountNum !== null &&
              pricing.priceNum !== null &&
              pricing.discountNum < pricing.priceNum && (
                <span className="text-xs line-through text-slate-400">
                  {formatInr(pricing.priceNum)}
                </span>
              )}
          </div>
        </div>
        {pricing.discountPercent !== null ? (
          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 font-mono">
            {pricing.discountPercent}% OFF
          </span>
        ) : discountPriceInput.trim() === '0' ? (
          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/25">
            Free (₹0)
          </span>
        ) : (
          <span className="text-[11px] text-slate-400">No active discount</span>
        )}
      </div>
    </div>
  );
}
