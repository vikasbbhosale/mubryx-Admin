"use client";

/**
 * "Spare parts used" on a retail booking, grouped by service item: which part,
 * on which item, by whom, how much, when, and whether it is billed.
 *
 * Only confirmed, not removed lines are billed. Parts waiting for a check
 * (typed by the technician, or a catalogue family without an approved price)
 * are confirmed here with the price per unit, or rejected with a reason.
 */
import { useState } from 'react';
import { Check, Loader2, X } from 'lucide-react';

export interface BookingSparePartLine {
  id: string;
  name: string;
  category?: string | null;
  unitPrice: number;
  quantity: number;
  unit?: string | null;
  lineTotal?: number | null;
  status?: 'CONFIRMED' | 'PENDING_VERIFICATION' | 'REJECTED' | null;
  partCode?: string | null;
  requestedUnitPrice?: number | null;
  technicianName?: string | null;
  bookingItemId?: string | null;
  bookingItem?: { id: string; serviceTitleSnapshot?: string | null; categoryNameSnapshot?: string | null } | null;
  part?: { kind?: string | null; partCode?: string | null; familyKey?: string | null; oemNumbers?: string[] | null } | null;
  removedAt?: string | null;
  removedReason?: string | null;
  verifiedAt?: string | null;
  createdAt?: string | null;
}

interface ItemRef {
  id: string;
  serviceTitleSnapshot?: string | null;
  categoryNameSnapshot?: string | null;
}

const UNIT: Record<string, string> = { each: 'pcs', pcs: 'pcs', l: 'L' };
const qtyText = (q: number, unit?: string | null) => {
  const n = Number.isInteger(q) ? String(q) : String(Math.round(q * 1000) / 1000);
  return `${n} ${UNIT[unit ?? 'each'] ?? unit}`;
};
const money = (n: number) => `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
const billed = (p: BookingSparePartLine) =>
  !p.removedAt && (p.status ?? 'CONFIRMED') === 'CONFIRMED'
    ? (p.lineTotal ?? Math.round(Number(p.unitPrice) * p.quantity * 100) / 100)
    : 0;
const when = (iso?: string | null) =>
  iso
    ? new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
    : '';

function StateTag({ p }: { p: BookingSparePartLine }) {
  if (p.removedAt)
    return (
      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
        Removed
      </span>
    );
  if (p.status === 'PENDING_VERIFICATION')
    return (
      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400">
        Needs check
      </span>
    );
  if (p.status === 'REJECTED')
    return (
      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-400">
        Rejected
      </span>
    );
  return (
    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400">
      Billed
    </span>
  );
}

function Decide({
  bookingId,
  part,
  onDone,
}: {
  bookingId: string;
  part: BookingSparePartLine;
  onDone: () => void;
}) {
  const [mode, setMode] = useState<'idle' | 'confirm' | 'reject'>('idle');
  const [price, setPrice] = useState(part.requestedUnitPrice ? String(part.requestedUnitPrice) : '');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const priceNum = Number(price);
  const priceOk = /^\d{1,6}(\.\d{1,2})?$/.test(price.trim()) && priceNum > 0;
  const reasonOk = reason.trim().length >= 3;

  const send = async (decision: 'CONFIRM' | 'REJECT') => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/bookings/${bookingId}/spare-parts/${part.id}/decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(decision === 'CONFIRM' ? { decision, unitPrice: priceNum } : { decision, reason: reason.trim() }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(typeof body?.message === 'string' ? body.message : `Could not save (${res.status})`);
      }
      setMode('idle');
      onDone();
    } catch (e: unknown) {
      setError(e instanceof Error && e.message ? e.message : 'Could not save. Try again.');
    } finally {
      setBusy(false);
    }
  };

  if (mode === 'idle')
    return (
      <div className="flex gap-2 mt-2">
        <button
          type="button"
          onClick={() => setMode('confirm')}
          className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-1 rounded-md bg-slate-900 text-white dark:bg-white dark:text-slate-900"
        >
          <Check className="w-3 h-3" /> Confirm and bill
        </button>
        <button
          type="button"
          onClick={() => setMode('reject')}
          className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-1 rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
        >
          <X className="w-3 h-3" /> Reject
        </button>
      </div>
    );

  return (
    <div className="mt-2 space-y-2">
      {mode === 'confirm' ? (
        <label className="block text-[11px] text-slate-600 dark:text-slate-400">
          Price per {UNIT[part.unit ?? 'each'] === 'pcs' ? 'piece' : part.unit} (₹, before tax)
          {part.requestedUnitPrice ? ` · technician asked ${money(part.requestedUnitPrice)}` : ''}
          <input
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            inputMode="decimal"
            className="mt-1 w-32 block px-2 py-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-mono"
            placeholder="450"
          />
          {priceOk ? (
            <span className="block mt-1">
              Bills {money(Math.round(priceNum * part.quantity * 100) / 100)} for {qtyText(part.quantity, part.unit)}
            </span>
          ) : null}
        </label>
      ) : (
        <label className="block text-[11px] text-slate-600 dark:text-slate-400">
          Why is it rejected? The technician sees this.
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={200}
            className="mt-1 w-full block px-2 py-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
            placeholder="e.g. No photo of the replaced part"
          />
        </label>
      )}
      {error ? <p className="text-[11px] text-rose-600">{error}</p> : null}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={busy || (mode === 'confirm' ? !priceOk : !reasonOk)}
          onClick={() => send(mode === 'confirm' ? 'CONFIRM' : 'REJECT')}
          className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-1 rounded-md bg-slate-900 text-white dark:bg-white dark:text-slate-900 disabled:opacity-40"
        >
          {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : null}
          {mode === 'confirm' ? 'Confirm and bill' : 'Reject part'}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setMode('idle');
            setError(null);
          }}
          className="text-[11px] font-bold px-2 py-1 rounded-md text-slate-600 dark:text-slate-400"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

export function BookingSparePartsPanel({
  bookingId,
  parts,
  items,
  locked,
  onChanged,
}: {
  bookingId: string;
  parts: BookingSparePartLine[];
  items: ItemRef[];
  /** Bill issued or final: show only, no decisions. */
  locked: boolean;
  onChanged: () => void;
}) {
  if (!parts.length) return null;

  // Group by service item, in the booking's item order; older lines without an item last.
  const groups = new Map<string, { title: string; category?: string | null; lines: BookingSparePartLine[] }>();
  for (const it of items) groups.set(it.id, { title: it.serviceTitleSnapshot || 'Service item', category: it.categoryNameSnapshot, lines: [] });
  for (const p of parts) {
    const key = p.bookingItemId || p.bookingItem?.id || '_none';
    if (!groups.has(key)) {
      groups.set(key, {
        title: key === '_none' ? 'Not linked to a service item' : p.bookingItem?.serviceTitleSnapshot || 'Service item',
        category: p.bookingItem?.categoryNameSnapshot,
        lines: [],
      });
    }
    groups.get(key)!.lines.push(p);
  }
  const total = Math.round(parts.reduce((s, p) => s + billed(p), 0) * 100) / 100;
  const waiting = parts.filter((p) => !p.removedAt && p.status === 'PENDING_VERIFICATION').length;

  return (
    <div className="p-4 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-slate-900 dark:text-white">Spare parts used</span>
        <span className="text-[11px] text-slate-500 dark:text-slate-400">
          {waiting ? `${waiting} need${waiting === 1 ? 's' : ''} a check · ` : ''}Billed {money(total)}
        </span>
      </div>

      {[...groups.values()]
        .filter((g) => g.lines.length)
        .map((g) => (
          <div key={g.title + (g.category ?? '')} className="space-y-1">
            <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              {g.title}
              {g.category ? <span className="font-normal text-slate-400"> · {g.category}</span> : null}
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800/60 text-xs">
              {g.lines.map((p) => {
                const code = p.partCode || p.part?.partCode;
                const oem = p.part?.oemNumbers?.length ? p.part.oemNumbers.slice(0, 2).join(', ') : null;
                const amount = billed(p);
                return (
                  <div key={p.id} className={`py-2 ${p.removedAt || p.status === 'REJECTED' ? 'opacity-60' : ''}`}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`text-slate-900 dark:text-white font-medium ${p.removedAt ? 'line-through' : ''}`}>
                            {p.name}
                          </span>
                          <StateTag p={p} />
                        </div>
                        <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                          {qtyText(p.quantity, p.unit)}
                          {code ? ` · ${code}` : ''}
                          {oem ? ` · OEM ${oem}` : ''}
                        </span>
                        <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                          {p.technicianName || 'Technician'}
                          {p.createdAt ? ` · ${when(p.createdAt)}` : ''}
                          {p.removedReason ? ` · ${p.removedReason}` : ''}
                        </span>
                      </div>
                      <div className="text-right shrink-0">
                        {amount ? (
                          <>
                            <span className="font-mono font-bold text-slate-900 dark:text-white block">{money(amount)}</span>
                            <span className="text-[10px] text-slate-500">
                              {money(Number(p.unitPrice))} × {qtyText(p.quantity, p.unit)}
                            </span>
                          </>
                        ) : (
                          <span className="text-[11px] text-slate-400">Not billed</span>
                        )}
                      </div>
                    </div>
                    {!locked && !p.removedAt && p.status === 'PENDING_VERIFICATION' ? (
                      <Decide bookingId={bookingId} part={p} onDone={onChanged} />
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      {locked && waiting ? (
        <p className="text-[11px] text-slate-500">The bill is issued, so parts waiting for a check stay unbilled.</p>
      ) : null}
    </div>
  );
}
