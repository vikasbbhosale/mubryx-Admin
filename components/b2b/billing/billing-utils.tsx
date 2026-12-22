'use client';

import React from 'react';
import {
  CheckCircle2,
  Clock,
  FileCheck2,
  FileWarning,
  MinusCircle,
} from 'lucide-react';
import {
  b2bAdminApi,
  type B2bInvoiceLineType,
  type B2bInvoiceStatus,
  type BillingStage,
  type EntityBillingStatus,
} from '@/lib/b2b-admin';
import { redirectToAdminLoginOnce } from '@/lib/auth-redirect';

export function formatInrFromPaise(paise: number | null | undefined): string {
  const value = typeof paise === 'number' && Number.isFinite(paise) ? paise / 100 : 0;
  return `₹${value.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatPaiseAsRupeeInput(paise: number): string {
  const r = Math.max(0, paise) / 100;
  return Number.isInteger(r) ? String(r) : r.toFixed(2);
}

export function parseRupeesToPaise(raw: string): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.round(num * 100);
}

export function computeLineTotalPaise(unitPricePaise: number, quantity: number): number {
  const safePrice = Number.isFinite(unitPricePaise) && unitPricePaise >= 0 ? Math.round(unitPricePaise) : 0;
  const safeQty = Number.isFinite(quantity) && quantity > 0 ? quantity : 0;
  return Math.round((safePrice * Math.round(safeQty * 1000)) / 1000);
}

export function computePreviewTotals(
  lines: ReadonlyArray<{
    lineType: B2bInvoiceLineType;
    unitPricePaise: number;
    quantity: number;
  }>,
  isInterState: boolean,
) {
  let serviceChargePaise = 0;
  let sparePartsPaise = 0;
  let otherFeesPaise = 0;

  for (const l of lines) {
    const lineTotal = computeLineTotalPaise(l.unitPricePaise, l.quantity);
    if (l.lineType === 'SERVICE') serviceChargePaise += lineTotal;
    else if (l.lineType === 'SPARE_PART') sparePartsPaise += lineTotal;
    else otherFeesPaise += lineTotal;
  }

  const subtotalPaise = serviceChargePaise + sparePartsPaise + otherFeesPaise;
  const taxPaise = Math.round((subtotalPaise * 18) / 100);
  const igstPaise = isInterState ? taxPaise : 0;
  const cgstPaise = isInterState ? 0 : Math.floor(taxPaise / 2);
  const sgstPaise = isInterState ? 0 : taxPaise - cgstPaise;
  const totalPaise = subtotalPaise + taxPaise;

  return {
    serviceChargePaise,
    sparePartsPaise,
    otherFeesPaise,
    subtotalPaise,
    cgstPaise,
    sgstPaise,
    igstPaise,
    taxPaise,
    totalPaise,
  };
}

export async function downloadAdminInvoicePdf(invoiceId: string, invoiceNumber: string): Promise<void> {
  const res = await fetch(b2bAdminApi.invoicePdfUrl(invoiceId), {
    method: 'GET',
    cache: 'no-store',
  });
  if (!res.ok) {
    if (res.status === 401 && typeof window !== 'undefined') {
      redirectToAdminLoginOnce('session_expired');
    }
    const err = await res.json().catch(() => null);
    throw new Error(err?.message || `Failed to download PDF (${res.status})`);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = `${invoiceNumber}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

export function EntityBillingStatusBadge({ status }: { status: EntityBillingStatus }) {
  const cfg = {
    DISPUTED: {
      label: 'Needs Revision',
      cls: 'bg-rose-500/15 text-rose-800 dark:text-rose-300 border-rose-500/40',
      icon: <FileWarning className="w-3 h-3" />,
    },
    BILL_PENDING: {
      label: 'Bill Pending',
      cls: 'bg-amber-500/12 text-amber-800 dark:text-amber-300 border-amber-500/35',
      icon: <FileWarning className="w-3 h-3" />,
    },
    IN_PROGRESS: {
      label: 'In Progress',
      cls: 'bg-sky-500/12 text-sky-800 dark:text-sky-300 border-sky-500/30',
      icon: <Clock className="w-3 h-3" />,
    },
    ISSUED: {
      label: 'Issued',
      cls: 'bg-emerald-500/12 text-emerald-800 dark:text-emerald-300 border-emerald-500/30',
      icon: <FileCheck2 className="w-3 h-3" />,
    },
    IDLE: {
      label: 'No Activity',
      cls: 'bg-slate-500/10 text-slate-600 dark:text-slate-400 border-slate-500/20',
      icon: <MinusCircle className="w-3 h-3" />,
    },
  }[status];

  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10.5px] font-semibold whitespace-nowrap ${cfg.cls}`}
    >
      {cfg.icon}
      {cfg.label}
    </span>
  );
}

export function BillingStageBadge({
  stage,
  invoiceStatus,
}: {
  stage: BillingStage;
  invoiceStatus?: B2bInvoiceStatus | null;
}) {
  if (stage === 'DISPUTED' || invoiceStatus === 'DISPUTED') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10.5px] font-semibold bg-rose-500/15 text-rose-800 dark:text-rose-300 border-rose-500/40 whitespace-nowrap">
        <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" aria-hidden />
        Needs Revision
      </span>
    );
  }
  if (stage === 'ISSUED') {
    if (invoiceStatus === 'CANCELLED') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10.5px] font-semibold bg-rose-500/12 text-rose-800 dark:text-rose-300 border-rose-500/30 whitespace-nowrap">
          Invoice Cancelled
        </span>
      );
    }
    if (invoiceStatus === 'SETTLED') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10.5px] font-semibold bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/35 whitespace-nowrap">
          <CheckCircle2 className="w-3 h-3" />
          Issued · Settled
        </span>
      );
    }
    if (invoiceStatus === 'ACCEPTED') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10.5px] font-semibold bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/35 whitespace-nowrap">
          <CheckCircle2 className="w-3 h-3" />
          Accepted · Locked
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10.5px] font-semibold bg-blue-500/12 text-blue-800 dark:text-blue-300 border-blue-500/30 whitespace-nowrap">
        <FileCheck2 className="w-3 h-3" />
        Awaiting Owner
      </span>
    );
  }
  if (stage === 'WARRANTY_COVERED') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10.5px] font-semibold bg-emerald-500/12 text-emerald-800 dark:text-emerald-300 border-emerald-500/35 whitespace-nowrap">
        <CheckCircle2 className="w-3 h-3" />
        Covered · Original Bill
      </span>
    );
  }
  if (stage === 'BILL_PENDING') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10.5px] font-semibold bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/40 whitespace-nowrap">
        <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" aria-hidden />
        Bill Pending
      </span>
    );
  }
  if (stage === 'CANCELLED') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10.5px] font-semibold bg-slate-500/10 text-slate-600 dark:text-slate-400 border-slate-500/25 whitespace-nowrap">
        Cancelled
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10.5px] font-semibold bg-sky-500/12 text-sky-800 dark:text-sky-300 border-sky-500/30 whitespace-nowrap">
      <Clock className="w-3 h-3" />
      In Progress
    </span>
  );
}

export function InvoiceStatusBadge({ status }: { status: B2bInvoiceStatus }) {
  const cfg = {
    ISSUED: {
      label: 'Awaiting Owner Review',
      cls: 'bg-blue-500/12 text-blue-800 dark:text-blue-300 border-blue-500/30',
    },
    ACCEPTED: {
      label: 'Accepted · Locked',
      cls: 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/35',
    },
    DISPUTED: {
      label: 'Rejected · Needs Revision',
      cls: 'bg-rose-500/15 text-rose-800 dark:text-rose-300 border-rose-500/40',
    },
    SETTLED: {
      label: 'Paid / Settled',
      cls: 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/35',
    },
    CANCELLED: {
      label: 'Cancelled',
      cls: 'bg-rose-500/12 text-rose-800 dark:text-rose-300 border-rose-500/30',
    },
  }[status];

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10.5px] font-semibold whitespace-nowrap ${cfg.cls}`}
    >
      {cfg.label}
    </span>
  );
}
