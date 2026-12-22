'use client';

import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, Loader2, Lock, PencilLine, RefreshCw, X } from 'lucide-react';
import {
  b2bAdminApi,
  b2bKeys,
  invalidateBilling,
  useAdminQuery,
  type B2bAdminInvoice,
} from '@/lib/b2b-admin';
import {
  Button,
  Field,
  InlineError,
  TextInput,
  formatDate,
  formatDateTime,
} from '@/components/b2b/ui';
import {
  InvoiceStatusBadge,
  downloadAdminInvoicePdf,
  formatInrFromPaise,
} from './billing-utils';

export function InvoiceDetailDrawer({
  invoiceId,
  onClose,
  onUpdated,
  onReissue,
}: {
  invoiceId: string | null;
  onClose: () => void;
  onUpdated: () => void;
  onReissue?: (invoiceId: string) => void;
}) {
  const query = useAdminQuery<B2bAdminInvoice>(
    invoiceId ? b2bKeys.billingInvoice(invoiceId) : null,
    (signal) => b2bAdminApi.getBillingInvoice(invoiceId!, signal),
    { staleTime: 10_000 },
  );

  const [reference, setReference] = useState('');
  const [settling, setSettling] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (!invoiceId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [invoiceId, onClose]);

  const inv = query.data;

  if (!invoiceId) return null;

  const handleDownload = async () => {
    if (!inv) return;
    setDownloading(true);
    setActionError(null);
    try {
      await downloadAdminInvoicePdf(inv.id, inv.invoiceNumber);
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'PDF download failed.');
    } finally {
      setDownloading(false);
    }
  };

  const handleSettle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inv) return;
    setSettling(true);
    setActionError(null);
    try {
      await b2bAdminApi.settleBillingInvoice(inv.id, {
        reference: reference.trim() || undefined,
      });
      setReference('');
      invalidateBilling(inv.workOrderId, inv.id);
      await query.refetch();
      onUpdated();
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Failed to mark settled.');
    } finally {
      setSettling(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="B2B Tax Invoice Detail"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl h-full bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col">
        <header className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base font-bold text-slate-900 dark:text-white font-mono">
                {inv ? inv.invoiceNumber : 'Loading Invoice...'}
              </h3>
              {inv && (inv.revisionNumber ?? 1) > 1 && (
                <span className="px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-700 dark:text-blue-300 text-[10px] font-bold">
                  Rev {inv.revisionNumber}
                </span>
              )}
              {inv && <InvoiceStatusBadge status={inv.status} />}
            </div>
            {inv && (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {inv.organizationLegalName} · Branch {inv.branchName} ({inv.branchCode})
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              loading={query.refreshing}
              icon={<RefreshCw className="w-3.5 h-3.5" />}
              onClick={() => void query.refetch()}
            >
              Refresh
            </Button>
            {inv && (
              <Button
                variant="primary"
                loading={downloading}
                icon={<Download className="w-3.5 h-3.5" />}
                onClick={handleDownload}
              >
                Download PDF
              </Button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {query.loading ? (
            <div className="flex items-center justify-center py-16 text-xs text-slate-500">
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              Loading invoice details...
            </div>
          ) : query.error ? (
            <InlineError error={query.error} />
          ) : inv ? (
            <>
              <InlineError error={actionError} />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 bg-slate-50/70 dark:bg-slate-950/40 space-y-1">
                  <div className="text-[10.5px] font-bold uppercase text-blue-600 dark:text-blue-400">
                    Client &amp; Branch
                  </div>
                  <div className="font-bold text-slate-900 dark:text-white">
                    {inv.organizationLegalName}
                  </div>
                  <div className="text-slate-600 dark:text-slate-300">{inv.branchAddress}</div>
                  <div className="text-slate-500">
                    GSTIN: <span className="font-mono">{inv.organizationGstin || 'Unregistered'}</span>
                  </div>
                  <div className="text-slate-500">Place of Supply: {inv.placeOfSupply}</div>
                </div>

                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 bg-slate-50/70 dark:bg-slate-950/40 space-y-1">
                  <div className="text-[10.5px] font-bold uppercase text-blue-600 dark:text-blue-400">
                    Work Order &amp; Audit
                  </div>
                  <div className="font-semibold text-slate-900 dark:text-white">
                    {inv.serviceTitle}
                  </div>
                  <div className="text-slate-600 dark:text-slate-300">
                    Request #{inv.requestNumber}
                  </div>
                  <div className="text-slate-500">
                    Issued: {formatDateTime(inv.issuedAt)} by {inv.issuedByAdminName}
                  </div>
                  <div className="text-slate-500">Due Date: {formatDate(inv.dueDate)}</div>
                </div>
              </div>

              {/* Line Items Table */}
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 text-[10.5px] uppercase">
                    <tr>
                      <th className="text-left px-3 py-2 font-bold">Item &amp; Category</th>
                      <th className="text-right px-3 py-2 font-bold">Qty</th>
                      <th className="text-right px-3 py-2 font-bold">Rate</th>
                      <th className="text-right px-3 py-2 font-bold">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {inv.lines.map((l) => (
                      <tr key={l.id}>
                        <td className="px-3 py-2.5">
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {l.description}
                          </div>
                          <div className="text-[10.5px] text-slate-500 flex items-center gap-2 mt-0.5">
                            <span className="uppercase font-semibold">
                              {l.lineType.replace(/_/g, ' ')}
                            </span>
                            {l.partCode && <span className="font-mono">Code: {l.partCode}</span>}
                            {l.hsnSacCode && <span>SAC/HSN: {l.hsnSacCode}</span>}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right whitespace-nowrap text-slate-600 dark:text-slate-300">
                          {l.quantity} {l.unit}
                        </td>
                        <td className="px-3 py-2.5 text-right whitespace-nowrap text-slate-600 dark:text-slate-300">
                          {formatInrFromPaise(l.unitPricePaise)}
                        </td>
                        <td className="px-3 py-2.5 text-right whitespace-nowrap font-bold text-slate-900 dark:text-white">
                          {formatInrFromPaise(l.totalPaise)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Financial Breakdown */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 bg-slate-50 dark:bg-slate-950/50 space-y-2 text-xs">
                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>Service Charges</span>
                  <span>{formatInrFromPaise(inv.serviceChargePaise)}</span>
                </div>
                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>Spare Part Charges</span>
                  <span>{formatInrFromPaise(inv.sparePartsPaise)}</span>
                </div>
                {inv.otherFeesPaise > 0 && (
                  <div className="flex justify-between text-slate-600 dark:text-slate-300">
                    <span>Other Fees</span>
                    <span>{formatInrFromPaise(inv.otherFeesPaise)}</span>
                  </div>
                )}
                <div className="border-t border-slate-200 dark:border-slate-800 pt-2 flex justify-between font-bold text-slate-900 dark:text-white">
                  <span>Taxable Subtotal</span>
                  <span>{formatInrFromPaise(inv.subtotalPaise)}</span>
                </div>
                {inv.isInterState ? (
                  <div className="flex justify-between text-slate-600 dark:text-slate-300">
                    <span>IGST @ {inv.gstRatePercent}%</span>
                    <span>{formatInrFromPaise(inv.igstPaise)}</span>
                  </div>
                ) : (
                  <>
                    <div className="flex justify-between text-slate-600 dark:text-slate-300">
                      <span>CGST @ 9%</span>
                      <span>{formatInrFromPaise(inv.cgstPaise)}</span>
                    </div>
                    <div className="flex justify-between text-slate-600 dark:text-slate-300">
                      <span>SGST @ 9%</span>
                      <span>{formatInrFromPaise(inv.sgstPaise)}</span>
                    </div>
                  </>
                )}
                <div className="border-t border-slate-200 dark:border-slate-800 pt-2.5 flex justify-between items-center text-sm font-extrabold text-slate-900 dark:text-white">
                  <span>Total Payable (Incl. 18% GST)</span>
                  <span className="text-base">{formatInrFromPaise(inv.totalPaise)}</span>
                </div>
              </div>

              {/* Owner Review Banners */}
              {inv.status === 'DISPUTED' && (
                <div className="rounded-xl border border-rose-200 dark:border-rose-500/40 bg-rose-50/75 dark:bg-rose-500/10 p-4 space-y-2.5 text-xs">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <div className="space-y-1 min-w-0">
                      <div className="font-bold text-rose-800 dark:text-rose-200">
                        Rejected by Business Owner — Revision Requested
                      </div>
                      <p className="text-rose-900 dark:text-rose-100 font-medium whitespace-pre-wrap">
                        &ldquo;{inv.rejectionReason || 'Revision requested.'}&rdquo;
                      </p>
                      <div className="text-[11px] text-rose-700/80 dark:text-rose-300/80">
                        {inv.rejectedByMemberName ? `By ${inv.rejectedByMemberName}` : ''}
                        {inv.rejectedAt ? ` · ${formatDateTime(inv.rejectedAt)}` : ''}
                      </div>
                    </div>
                  </div>
                  {onReissue && (
                    <div className="pt-1">
                      <Button
                        variant="primary"
                        icon={<PencilLine className="w-3.5 h-3.5" />}
                        onClick={() => onReissue(inv.id)}
                      >
                        Edit &amp; Reissue Bill (→ Rev {(inv.revisionNumber ?? 1) + 1})
                      </Button>
                    </div>
                  )}
                </div>
              )}

              {inv.status === 'ACCEPTED' && (
                <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/35 bg-emerald-50/75 dark:bg-emerald-500/10 p-3 text-xs text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
                  <Lock className="w-4 h-4 shrink-0 text-emerald-600" />
                  <span>
                    <strong>Accepted &amp; Permanently Locked</strong>
                    {inv.acceptedByMemberName ? ` by ${inv.acceptedByMemberName}` : ''}
                    {inv.acceptedAt ? ` on ${formatDateTime(inv.acceptedAt)}` : ''}. This invoice can no longer be edited or reissued.
                  </span>
                </div>
              )}

              {/* Settlement Section */}
              {inv.status === 'ISSUED' || inv.status === 'ACCEPTED' ? (
                <form
                  onSubmit={handleSettle}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3"
                >
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    Record Settlement / Payment Received
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2 items-end">
                    <Field
                      label="UTR / Payment Reference (optional)"
                      className="flex-1 w-full"
                    >
                      <TextInput
                        value={reference}
                        onChange={(e) => setReference(e.target.value)}
                        placeholder="NEFT / RTGS / UPI ref..."
                      />
                    </Field>
                    <Button
                      type="submit"
                      variant="primary"
                      loading={settling}
                      icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                    >
                      Mark Settled
                    </Button>
                  </div>
                </form>
              ) : inv.status === 'SETTLED' ? (
                <div className="rounded-lg border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-500/10 p-3 text-xs text-emerald-900 dark:text-emerald-200 flex items-center justify-between">
                  <span>
                    Settled on <strong>{formatDateTime(inv.settledAt)}</strong>
                    {inv.settledReference ? ` · Ref: ${inv.settledReference}` : ''}
                  </span>
                </div>
              ) : null}

              {/* Revision History */}
              {(inv.revisionHistory ?? []).length > 0 && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    Revision History ({inv.revisionHistory!.length})
                  </div>
                  <div className="space-y-2">
                    {[...inv.revisionHistory!].reverse().map((rev) => (
                      <div
                        key={`rev-${rev.revisionNumber}-${rev.rejectedAt}`}
                        className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-2.5 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-900 dark:text-white">
                            Rev {rev.revisionNumber} · {formatInrFromPaise(rev.totalPaise)}
                          </span>
                          <span className="text-[10.5px] text-slate-500">
                            Rejected {formatDateTime(rev.rejectedAt)}
                          </span>
                        </div>
                        <div className="text-rose-700 dark:text-rose-300 font-medium">
                          &ldquo;{rev.rejectionReason}&rdquo; — {rev.rejectedByMemberName}
                        </div>
                        {rev.reissuedAt && (
                          <div className="text-[10.5px] text-slate-500">
                            Reissued {formatDateTime(rev.reissuedAt)} by {rev.reissuedByAdminName || 'Admin'}
                            {rev.reissueNote ? ` · ${rev.reissueNote}` : ''}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
