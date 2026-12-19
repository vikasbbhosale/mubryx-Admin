'use client';

import { useState } from 'react';
import { Check, Clock, ImageOff, Sparkles, Star } from 'lucide-react';
import {
  computeDraftPricing,
  formatInr,
  resolvePreviewImageUrl,
  type ServiceEditorDraft,
} from '../types';

interface Props {
  draft: ServiceEditorDraft;
  isDirty: boolean;
  rating?: number;
  reviewCount?: number;
  categoryName?: string;
}

export function ServicePreview({
  draft,
  isDirty,
  rating = 0,
  reviewCount = 0,
  categoryName,
}: Props) {
  const [imgFailed, setImgFailed] = useState(false);
  const pricing = computeDraftPricing(draft.priceInput, draft.discountPriceInput);
  const imgSrc = resolvePreviewImageUrl(draft.image);
  const visibleFeatures = draft.features.map((f) => f.trim()).filter(Boolean).slice(0, 4);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Customer App Card Preview
        </span>
        <span
          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
            isDirty
              ? 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30'
              : 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
          }`}
        >
          {isDirty ? 'Unsaved Draft' : 'Matches Saved'}
        </span>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-4 shadow-sm max-w-md mx-auto">
        <div className="flex gap-3.5">
          <div className="flex-1 min-w-0 space-y-1.5">
            <div className="flex items-center gap-1.5 flex-wrap">
              {categoryName && (
                <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                  {categoryName}
                </span>
              )}
              {draft.isPopular && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300">
                  <Sparkles className="w-2.5 h-2.5" />
                  Popular
                </span>
              )}
              {draft.tag.trim() && (
                <span
                  className="px-1.5 py-0.5 rounded text-[10px] font-semibold"
                  style={{
                    backgroundColor: draft.tagBg.trim() || '#e2e8f0',
                    color: draft.tagColor.trim() || '#0f172a',
                  }}
                >
                  {draft.tag.trim()}
                </span>
              )}
            </div>

            <h4 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
              {draft.title.trim() || 'Service title'}
            </h4>

            <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              {reviewCount > 0 ? (
                <span className="inline-flex items-center gap-1 font-medium text-slate-800 dark:text-slate-200">
                  <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                  {rating.toFixed(1)} ({reviewCount})
                </span>
              ) : (
                <span className="text-[10px]">New listing</span>
              )}
              <span>·</span>
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {draft.duration.trim() || '45 mins'}
              </span>
            </div>

            <div className="flex items-baseline gap-2 pt-1 font-mono">
              <span className="text-base font-extrabold text-slate-900 dark:text-white">
                {pricing.effectivePrice !== null ? formatInr(pricing.effectivePrice) : '₹—'}
              </span>
              {pricing.discountNum !== null &&
                pricing.priceNum !== null &&
                pricing.discountNum < pricing.priceNum && (
                  <>
                    <span className="text-xs line-through text-slate-400">
                      {formatInr(pricing.priceNum)}
                    </span>
                    {pricing.discountPercent !== null && (
                      <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 font-sans">
                        {pricing.discountPercent}% off
                      </span>
                    )}
                  </>
                )}
            </div>
          </div>

          <div className="w-24 h-24 rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0 flex items-center justify-center">
            {imgSrc && !imgFailed ? (
              <img
                src={imgSrc}
                alt={draft.title}
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <ImageOff className="w-6 h-6 text-slate-400" />
            )}
          </div>
        </div>

        <p className="mt-3 text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-3">
          {draft.description.trim() || 'Service description will appear here.'}
        </p>

        {visibleFeatures.length > 0 && (
          <ul className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
            {visibleFeatures.map((feat, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2 text-[11px] text-slate-700 dark:text-slate-300"
              >
                <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                <span>{feat}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
