'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  IndianRupee,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  b2bAdminApi,
  b2bKeys,
  invalidateBilling,
  useAdminQuery,
  type B2bAdminInvoice,
  type B2bInvoiceLineType,
} from '@/lib/b2b-admin';
import {
  Button,
  Field,
  InlineError,
  Modal,
  Select,
  TextArea,
  TextInput,
  formatDateTime,
} from '@/components/b2b/ui';
import {
  computeLineTotalPaise,
  computePreviewTotals,
  formatInrFromPaise,
  formatPaiseAsRupeeInput,
  parseRupeesToPaise,
} from './billing-utils';

interface DraftLine {
  uid: string;
  lineType: B2bInvoiceLineType;
  description: string;
  partCode: string;
  sourcePartId: string | null;
  hsnSacCode: string;
  quantity: string;
  unit: string;
  unitRupees: string;
}

function makeUid() {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Edit & Reissue modal for invoices that the business owner rejected (DISPUTED).
 * Loads the full invoice (lines, GST mode, rejection reason), lets Admin adjust
 * any charge and reissue as Rev N+1 with updated PDF + realtime notification.
 */
export function BillReissueModal({
  invoiceId,
  onClose,
  onReissued,
}: {
  invoiceId: string | null;
  onClose: () => void;
  onReissued: (invoice: B2bAdminInvoice) => void;
}) {
  const query = useAdminQuery<B2bAdminInvoice>(
    invoiceId ? b2bKeys.billingInvoice(invoiceId) : null,
    (signal) => b2bAdminApi.getBillingInvoice(invoiceId!, signal),
    { staleTime: 0 },
  );
  const [busy, setBusy] = useState(false);

  return (
    <Modal
      open={Boolean(invoiceId)}
      onClose={() => !busy && onClose()}
      size="xl"
      title={
        query.data
          ? `Edit & Reissue · ${query.data.invoiceNumber} (→ Rev ${(query.data.revisionNumber ?? 1) + 1})`
          : 'Edit & Reissue Tax Invoice'
      }
      description={
        query.data
          ? `${query.data.organizationName} · ${query.data.branchName} · WO ${query.data.requestNumber}`
          : 'Loading rejected invoice details...'
      }
      bodyClassName="flex-1 overflow-y-auto p-5"
    >
      {query.loading ? (
        <div className="flex items-center justify-center py-16 text-xs text-slate-500">
          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
          Loading invoice for revision...
        </div>
      ) : query.error ? (
        <InlineError error={query.error} />
      ) : query.data ? (
        <ReissueFormBody
          key={`${query.data.id}:${query.data.revisionNumber ?? 1}`}
          invoice={query.data}
          onBusyChange={setBusy}
          onClose={onClose}
          onReissued={onReissued}
        />
      ) : null}
    </Modal>
  );
}

function ReissueFormBody({
  invoice,
  onBusyChange,
  onClose,
  onReissued,
}: {
  invoice: B2bAdminInvoice;
  onBusyChange: (busy: boolean) => void;
  onClose: () => void;
  onReissued: (invoice: B2bAdminInvoice) => void;
}) {
  const [lines, setLines] = useState<DraftLine[]>(() =>
    invoice.lines.map((l) => ({
      uid: makeUid(),
      lineType: l.lineType,
      description: l.description,
      partCode: l.partCode ?? '',
      sourcePartId: l.sourcePartId,
      hsnSacCode: l.hsnSacCode ?? (l.lineType === 'SERVICE' ? '998719' : '8415'),
      quantity: String(l.quantity),
      unit: l.unit,
      unitRupees: formatPaiseAsRupeeInput(l.unitPricePaise),
    })),
  );
  const [organizationGstin, setOrganizationGstin] = useState(invoice.organizationGstin ?? '');
  const [isInterState, setIsInterState] = useState(invoice.isInterState);
  const [placeOfSupply, setPlaceOfSupply] = useState(invoice.placeOfSupply);
  const [dueDate, setDueDate] = useState(invoice.dueDate ? invoice.dueDate.slice(0, 10) : '');
  const [notes, setNotes] = useState(invoice.notes ?? '');
  const [reissueNote, setReissueNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parsedLines = useMemo(
    () =>
      lines.map((l) => ({
        lineType: l.lineType,
        description: l.description.trim(),
        partCode: l.partCode.trim() || undefined,
        sourcePartId: l.sourcePartId || undefined,
        hsnSacCode: l.hsnSacCode.trim() || undefined,
        quantity: Number(l.quantity) > 0 ? Number(l.quantity) : 0,
        unit: l.unit.trim() || 'unit',
        unitPricePaise: parseRupeesToPaise(l.unitRupees),
      })),
    [lines],
  );

  const previewTotals = useMemo(
    () => computePreviewTotals(parsedLines, isInterState),
    [parsedLines, isInterState],
  );

  const updateLine = (uid: string, patch: Partial<DraftLine>) => {
    setLines((prev) =>
      prev.map((row) => {
        if (row.uid !== uid) return row;
        const next = { ...row, ...patch };
        if (patch.lineType && patch.lineType !== 'SPARE_PART') {
          next.sourcePartId = null;
        }
        return next;
      }),
    );
  };

  const addLine = (lineType: B2bInvoiceLineType) => {
    const defaults: Record<B2bInvoiceLineType, { desc: string; unit: string; hsn: string }> = {
      SERVICE: { desc: 'Service Charge', unit: 'service', hsn: '998719' },
      SPARE_PART: { desc: 'Replacement Spare Part', unit: 'pcs', hsn: '8415' },
      OTHER_FEE: { desc: 'Other Charge', unit: 'unit', hsn: '998719' },
    };
    const d = defaults[lineType];
    setLines((prev) => [
      ...prev,
      {
        uid: makeUid(),
        lineType,
        description: d.desc,
        partCode: '',
        sourcePartId: null,
        hsnSacCode: d.hsn,
        quantity: '1',
        unit: d.unit,
        unitRupees: '0',
      },
    ]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    if (invoice.status !== 'DISPUTED') {
      setError('Only invoices rejected by the business owner can be edited and reissued.');
      return;
    }

    const trimmedGstin = organizationGstin.trim().toUpperCase();
    if (trimmedGstin && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(trimmedGstin)) {
      setError('Enter a valid 15-character GSTIN, or leave blank if unregistered.');
      return;
    }
    if (lines.length === 0) {
      setError('At least one line item is required.');
      return;
    }
    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i];
      if (!raw.description.trim()) {
        setError(`Line #${i + 1} requires a description.`);
        return;
      }
      const q = Number(raw.quantity);
      if (!Number.isFinite(q) || q < 0.001 || q > 10000) {
        setError(`Line #${i + 1} quantity must be between 0.001 and 10,000.`);
        return;
      }
      if (!raw.unitRupees.trim()) {
        setError(`Line #${i + 1} requires an amount (enter 0 if free).`);
        return;
      }
      const r = Number(raw.unitRupees);
      if (!Number.isFinite(r) || r < 0 || r > 5_000_000) {
        setError(`Line #${i + 1} price must be between ₹0 and ₹50,00,000.`);
        return;
      }
    }

    setSubmitting(true);
    onBusyChange(true);
    try {
      const reissued = await b2bAdminApi.reissueBillingInvoice(invoice.id, {
        organizationGstin: trimmedGstin || undefined,
        isInterState,
        placeOfSupply: placeOfSupply.trim() || undefined,
        dueDate: dueDate ? `${dueDate}T12:00:00.000Z` : undefined,
        notes: notes.trim() || undefined,
        reissueNote: reissueNote.trim() || undefined,
        lines: parsedLines,
      });
      invalidateBilling(reissued.workOrderId, reissued.id);
      onReissued(reissued);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to reissue invoice.');
    } finally {
      setSubmitting(false);
      onBusyChange(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Owner rejection reason highlight */}
      <div className="rounded-xl border border-rose-200 dark:border-rose-500/40 bg-rose-50/70 dark:bg-rose-500/10 p-3.5 text-xs space-y-1">
        <div className="flex items-center gap-1.5 font-bold text-rose-800 dark:text-rose-200">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          Owner Rejection Reason
          {invoice.rejectedByMemberName ? ` (${invoice.rejectedByMemberName})` : ''}
          {invoice.rejectedAt ? ` · ${formatDateTime(invoice.rejectedAt)}` : ''}
        </div>
        <p className="text-rose-900 dark:text-rose-100 font-medium whitespace-pre-wrap">
          {invoice.rejectionReason || 'Revision requested by the business owner.'}
        </p>
      </div>

      <InlineError error={error} />

      {/* Editable Lines */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
            <IndianRupee className="w-3.5 h-3.5 text-blue-600" />
            Updated Bill Line Items
          </h4>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              variant="secondary"
              icon={<Plus className="w-3 h-3" />}
              onClick={() => addLine('SERVICE')}
              className="px-2 py-1 text-[11px]"
            >
              Service
            </Button>
            <Button
              variant="secondary"
              icon={<Plus className="w-3 h-3" />}
              onClick={() => addLine('SPARE_PART')}
              className="px-2 py-1 text-[11px]"
            >
              Spare Part
            </Button>
            <Button
              variant="secondary"
              icon={<Plus className="w-3 h-3" />}
              onClick={() => addLine('OTHER_FEE')}
              className="px-2 py-1 text-[11px]"
            >
              Other Fee
            </Button>
          </div>
        </div>

        <div className="space-y-2 max-h-[280px] overflow-y-auto pr-1">
          {lines.map((line, index) => {
            const qtyNum = Number(line.quantity) > 0 ? Number(line.quantity) : 0;
            const unitPaise = parseRupeesToPaise(line.unitRupees);
            const lineTotalPaise = computeLineTotalPaise(unitPaise, qtyNum);
            return (
              <div
                key={line.uid}
                className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 space-y-2"
              >
                <div className="grid grid-cols-12 gap-2 items-center">
                  <div className="col-span-4 sm:col-span-3">
                    <Select
                      aria-label={`Line ${index + 1} category`}
                      value={line.lineType}
                      onChange={(e) =>
                        updateLine(line.uid, { lineType: e.target.value as B2bInvoiceLineType })
                      }
                      className="text-[11px] py-1"
                    >
                      <option value="SERVICE">Service Charge</option>
                      <option value="SPARE_PART">Spare Part</option>
                      <option value="OTHER_FEE">Other Fee</option>
                    </Select>
                  </div>
                  <div className="col-span-7 sm:col-span-8">
                    <TextInput
                      aria-label={`Line ${index + 1} description`}
                      value={line.description}
                      onChange={(e) => updateLine(line.uid, { description: e.target.value })}
                      className="text-[11px] py-1 font-medium"
                    />
                  </div>
                  <div className="col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => setLines((prev) => prev.filter((r) => r.uid !== line.uid))}
                      title="Remove line"
                      className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-12 gap-2 items-end">
                  <div className="col-span-3">
                    <span className="block text-[10px] text-slate-400 mb-0.5">SAC / HSN</span>
                    <TextInput
                      value={line.hsnSacCode}
                      onChange={(e) => updateLine(line.uid, { hsnSacCode: e.target.value })}
                      className="text-[11px] py-1 font-mono"
                    />
                  </div>
                  <div className="col-span-2">
                    <span className="block text-[10px] text-slate-400 mb-0.5">Qty</span>
                    <TextInput
                      type="number"
                      min="0.001"
                      step="any"
                      value={line.quantity}
                      onChange={(e) => updateLine(line.uid, { quantity: e.target.value })}
                      className="text-[11px] py-1"
                    />
                  </div>
                  <div className="col-span-2">
                    <span className="block text-[10px] text-slate-400 mb-0.5">Unit</span>
                    <TextInput
                      value={line.unit}
                      onChange={(e) => updateLine(line.uid, { unit: e.target.value })}
                      className="text-[11px] py-1"
                    />
                  </div>
                  <div className="col-span-3">
                    <span className="block text-[10px] font-semibold text-blue-600 dark:text-blue-400 mb-0.5">
                      Price (₹)
                    </span>
                    <TextInput
                      type="number"
                      min="0"
                      step="0.01"
                      value={line.unitRupees}
                      onChange={(e) => updateLine(line.uid, { unitRupees: e.target.value })}
                      className="text-[11px] py-1 font-semibold"
                    />
                  </div>
                  <div className="col-span-2 text-right pb-1">
                    <div className="text-[10px] text-slate-400">Amount</div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      {formatInrFromPaise(lineTotalPaise)}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* GST & Metadata */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <Field label="GST Treatment (18% Fixed)">
          <Select
            value={isInterState ? 'IGST' : 'CGST_SGST'}
            onChange={(e) => {
              const inter = e.target.value === 'IGST';
              setIsInterState(inter);
              if (!inter) setPlaceOfSupply('Gujarat (24)');
              else if (invoice.branchState) setPlaceOfSupply(invoice.branchState);
            }}
          >
            <option value="CGST_SGST">CGST 9% + SGST 9% (Gujarat)</option>
            <option value="IGST">IGST 18% (Inter-State)</option>
          </Select>
        </Field>
        <Field label="Client GSTIN (optional)">
          <TextInput
            value={organizationGstin}
            onChange={(e) => setOrganizationGstin(e.target.value.toUpperCase())}
            maxLength={20}
            className="font-mono uppercase"
          />
        </Field>
        <Field label="Due Date">
          <TextInput type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </Field>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <Field label="What did you update? (shown to owner)">
          <TextArea
            rows={2}
            value={reissueNote}
            onChange={(e) => setReissueNote(e.target.value)}
            placeholder="e.g. Updated spare part qty from 2 to 1 per owner request"
            maxLength={500}
          />
        </Field>
        <Field label="Invoice Note (optional — printed on PDF)">
          <TextArea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={1000}
          />
        </Field>
      </div>

      {/* Live Totals Preview */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="space-y-0.5 text-slate-600 dark:text-slate-300">
          <div>
            Previous Total: <span className="line-through">{formatInrFromPaise(invoice.totalPaise)}</span>
          </div>
          <div>
            Taxable Subtotal: <strong>{formatInrFromPaise(previewTotals.subtotalPaise)}</strong> · GST (18%):{' '}
            <strong>{formatInrFromPaise(previewTotals.taxPaise)}</strong>
          </div>
          <div className="text-[10.5px] text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
            <ShieldCheck className="w-3 h-3" />
            No platform charge or delivery charge applied
          </div>
        </div>
        <div className="text-right">
          <div className="text-[10.5px] font-semibold uppercase text-slate-500">
            New Grand Total (Rev {(invoice.revisionNumber ?? 1) + 1})
          </div>
          <div className="text-xl font-extrabold text-slate-900 dark:text-white">
            {formatInrFromPaise(previewTotals.totalPaise)}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
        <Button variant="secondary" disabled={submitting} onClick={onClose}>
          Cancel
        </Button>
        <Button
          type="submit"
          variant="primary"
          loading={submitting}
          icon={<RefreshCw className="w-3.5 h-3.5" />}
        >
          Reissue Invoice (Rev {(invoice.revisionNumber ?? 1) + 1})
        </Button>
      </div>
    </form>
  );
}
