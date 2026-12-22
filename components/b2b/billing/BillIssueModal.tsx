'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Download,
  FileText,
  IndianRupee,
  Loader2,
  Package,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Wrench,
  XCircle,
} from 'lucide-react';
import {
  b2bAdminApi,
  b2bKeys,
  invalidateBilling,
  resolveWorkOrderMediaUrl,
  useAdminQuery,
  type B2bAdminInvoice,
  type B2bInvoiceLineType,
  type BillingPrepareResponse,
  type WorkOrderJobPart,
} from '@/lib/b2b-admin';
import {
  Button,
  Field,
  InlineError,
  Modal,
  Notice,
  Select,
  TextArea,
  TextInput,
  formatDate,
} from '@/components/b2b/ui';
import {
  computeLineTotalPaise,
  computePreviewTotals,
  downloadAdminInvoicePdf,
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
  partStatus: WorkOrderJobPart['status'] | null;
}

function makeUid() {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function defaultDueDateInput(): string {
  // Compute Net-15 due date in IST (Asia/Kolkata) so Indian admins never see UTC day-drift
  const istNow = new Date(Date.now() + 330 * 60 * 1000 + 15 * 24 * 60 * 60 * 1000);
  return istNow.toISOString().slice(0, 10);
}

export function BillIssueModal({
  workOrderId,
  onClose,
  onIssued,
}: {
  workOrderId: string | null;
  onClose: () => void;
  onIssued: (invoice: B2bAdminInvoice) => void;
}) {
  const open = Boolean(workOrderId);
  const query = useAdminQuery<BillingPrepareResponse>(
    workOrderId ? b2bKeys.billingPrepare(workOrderId) : null,
    (signal) => b2bAdminApi.prepareWorkOrderBill(workOrderId!, signal),
    { staleTime: 0 },
  );

  const [issuedInvoice, setIssuedInvoice] = useState<B2bAdminInvoice | null>(null);
  const [editorBusy, setEditorBusy] = useState(false);
  const activeIssued = issuedInvoice ?? query.data?.existingInvoice ?? null;
  const wo = query.data?.workOrder;

  return (
    <Modal
      open={open}
      onClose={() => {
        if (editorBusy) return;
        setIssuedInvoice(null);
        onClose();
      }}
      size="xl"
      title={
        activeIssued
          ? `Tax Invoice ${activeIssued.invoiceNumber} Issued`
          : wo?.isWarrantyReopen
            ? `Warranty Revisit · ${wo.requestNumber}`
            : wo
              ? `Verify & Issue Bill · ${wo.requestNumber}`
              : 'Prepare B2B Tax Invoice'
      }
      description={
        wo
          ? `${wo.organization.displayName} (${wo.organization.internalCode}) · ${wo.branch.name} (${wo.branch.code})`
          : 'Loading completed work order and catalog charges...'
      }
      bodyClassName="flex-1 overflow-y-auto p-0"
    >
      {query.loading ? (
        <div className="flex items-center justify-center py-20 text-xs text-slate-500">
          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
          Loading completed work order and pricing...
        </div>
      ) : query.error ? (
        <div className="p-6">
          <InlineError error={query.error} />
        </div>
      ) : activeIssued ? (
        <IssuedConfirmationView invoice={activeIssued} onClose={onClose} />
      ) : query.data?.workOrder.isWarrantyReopen ? (
        <div className="p-6 space-y-4">
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/35 bg-emerald-50/75 dark:bg-emerald-500/10 p-5 space-y-2">
            <div className="flex items-center gap-2 text-sm font-bold text-emerald-900 dark:text-emerald-200">
              <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              Covered Under Original Bill — No Separate Invoice Required
            </div>
            <p className="text-xs text-emerald-800/90 dark:text-emerald-200/85 leading-relaxed">
              <strong>{query.data.workOrder.requestNumber}</strong> is a 30-day free warranty
              revisit
              {query.data.workOrder.reopenedFromRequestNumber
                ? ` linked to ${query.data.workOrder.reopenedFromRequestNumber}`
                : ''}
              . All warranty work runs under the original service bill — no separate invoice is
              generated or issued.
            </p>
            {query.data.rootInvoice && (
              <p className="text-xs text-emerald-900 dark:text-emerald-100">
                Original Invoice:{' '}
                <span className="font-mono font-bold">
                  {query.data.rootInvoice.invoiceNumber}
                </span>{' '}
                ({formatInrFromPaise(query.data.rootInvoice.totalPaise)})
              </p>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="primary" onClick={onClose}>
              Done
            </Button>
          </div>
        </div>
      ) : query.data && workOrderId ? (
        <BillEditorBody
          key={query.data.workOrder.id}
          workOrderId={workOrderId}
          initialData={query.data}
          refreshingParts={query.refreshing}
          onRefetchParts={() => query.refetch()}
          onBusyChange={setEditorBusy}
          onClose={() => {
            if (editorBusy) return;
            setIssuedInvoice(null);
            onClose();
          }}
          onIssued={(inv) => {
            setIssuedInvoice(inv);
            onIssued(inv);
          }}
        />
      ) : null}
    </Modal>
  );
}

function IssuedConfirmationView({
  invoice,
  onClose,
}: {
  invoice: B2bAdminInvoice;
  onClose: () => void;
}) {
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const handleDownloadPdf = async () => {
    setDownloadingPdf(true);
    setDownloadError(null);
    try {
      await downloadAdminInvoicePdf(invoice.id, invoice.invoiceNumber);
    } catch (err: unknown) {
      setDownloadError(err instanceof Error ? err.message : 'Could not download invoice PDF.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  return (
    <div className="p-6 space-y-5">
      <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-500/10 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-full bg-emerald-600 text-white flex items-center justify-center flex-shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <div className="text-sm font-bold text-slate-900 dark:text-white">
              Official Mubryx Tax Invoice Issued
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              Invoice <span className="font-mono font-bold">{invoice.invoiceNumber}</span> is now
              visible on <strong>{invoice.organizationName}</strong>&apos;s Business Portal billing
              dashboard and ready for PDF download.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <Button
            variant="primary"
            loading={downloadingPdf}
            icon={<Download className="w-3.5 h-3.5" />}
            onClick={handleDownloadPdf}
          >
            Download Mubryx PDF
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Done
          </Button>
        </div>
      </div>

      <InlineError error={downloadError} />

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 bg-slate-50/70 dark:bg-slate-950/50">
          <div className="text-[11px] text-slate-500">Service Charges</div>
          <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
            {formatInrFromPaise(invoice.serviceChargePaise)}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 bg-slate-50/70 dark:bg-slate-950/50">
          <div className="text-[11px] text-slate-500">Spare Parts</div>
          <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
            {formatInrFromPaise(invoice.sparePartsPaise)}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 bg-slate-50/70 dark:bg-slate-950/50">
          <div className="text-[11px] text-slate-500">GST (18%)</div>
          <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
            {formatInrFromPaise(invoice.taxPaise)}
          </div>
        </div>
        <div className="rounded-lg border border-blue-200 dark:border-blue-500/30 p-3 bg-blue-50/60 dark:bg-blue-500/10">
          <div className="text-[11px] text-blue-700 dark:text-blue-300 font-semibold">
            Grand Total Billed
          </div>
          <div className="text-sm font-bold text-blue-900 dark:text-white mt-0.5">
            {formatInrFromPaise(invoice.totalPaise)}
          </div>
        </div>
      </div>
    </div>
  );
}

function BillEditorBody({
  workOrderId,
  initialData,
  refreshingParts,
  onRefetchParts,
  onBusyChange,
  onClose,
  onIssued,
}: {
  workOrderId: string;
  initialData: BillingPrepareResponse;
  refreshingParts: boolean;
  onRefetchParts: () => Promise<void>;
  onBusyChange: (busy: boolean) => void;
  onClose: () => void;
  onIssued: (invoice: B2bAdminInvoice) => void;
}) {
  const [lines, setLines] = useState<DraftLine[]>(() =>
    initialData.suggestedLines.map((s) => ({
      uid: makeUid(),
      lineType: s.lineType,
      description: s.description,
      partCode: s.partCode ?? '',
      sourcePartId: s.sourcePartId,
      hsnSacCode: s.hsnSacCode,
      quantity: String(s.quantity),
      unit: s.unit,
      unitRupees: s.unitPricePaise > 0 ? formatPaiseAsRupeeInput(s.unitPricePaise) : '0',
      partStatus: s.partStatus,
    })),
  );
  const [organizationGstin, setOrganizationGstin] = useState('');
  const [isInterState, setIsInterState] = useState(initialData.taxDefaults.isInterState);
  const [placeOfSupply, setPlaceOfSupply] = useState(initialData.taxDefaults.placeOfSupply);
  const [dueDate, setDueDate] = useState(defaultDueDateInput);
  const [notes, setNotes] = useState('');
  const [confirmPendingParts, setConfirmPendingParts] = useState(true);

  const [partActionId, setPartActionId] = useState<string | null>(null);
  const [partRejectId, setPartRejectId] = useState<string | null>(null);
  const [partRejectReason, setPartRejectReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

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

  const wo = initialData.workOrder;
  const job = initialData.detail.job;
  const activeParts = (job?.parts ?? []).filter((p) => !p.removedAt);
  const pendingPartsCount = activeParts.filter(
    (p) => p.status === 'PENDING_VERIFICATION',
  ).length;
  const integrityFlags = job?.integrity?.flags ?? [];
  const photos = [
    ...(job?.photos.completion ?? []),
    ...(job?.photos.part ?? []),
    ...(job?.photos.diagnosis ?? []),
  ];

  const updateLine = (uid: string, patch: Partial<DraftLine>) => {
    setLines((prev) =>
      prev.map((row) => {
        if (row.uid !== uid) return row;
        const next = { ...row, ...patch };
        if (patch.lineType && patch.lineType !== 'SPARE_PART') {
          next.sourcePartId = null;
          next.partStatus = null;
        }
        return next;
      }),
    );
  };

  const addLine = (lineType: B2bInvoiceLineType) => {
    const defaults: Record<B2bInvoiceLineType, { desc: string; unit: string; hsn: string }> = {
      SERVICE: { desc: 'Additional Service Charge', unit: 'service', hsn: '998719' },
      SPARE_PART: { desc: 'Replacement Spare Part', unit: 'pcs', hsn: '8415' },
      OTHER_FEE: { desc: 'Custom Other Charge', unit: 'unit', hsn: '998719' },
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
        partStatus: null,
      },
    ]);
  };

  const removeLine = (uid: string) => {
    setLines((prev) => prev.filter((row) => row.uid !== uid));
  };

  const handleResetServicePrice = (freeWarranty = false) => {
    const catPrice = freeWarranty ? 0 : (initialData.serviceCatalog?.effectivePricePaise ?? 0);
    const catTitle = freeWarranty
      ? `${wo.serviceTitle} (Free Warranty Revisit)`
      : (wo.serviceTitle ?? 'Service Charge');
    setLines((prev) => {
      const idx = prev.findIndex((l) => l.lineType === 'SERVICE');
      if (idx === -1) {
        return [
          {
            uid: makeUid(),
            lineType: 'SERVICE',
            description: catTitle,
            partCode: '',
            sourcePartId: null,
            hsnSacCode: '998719',
            quantity: '1',
            unit: 'service',
            unitRupees: catPrice > 0 ? formatPaiseAsRupeeInput(catPrice) : '0',
            partStatus: null,
          },
          ...prev,
        ];
      }
      return prev.map((l, i) =>
        i === idx
          ? {
              ...l,
              unitRupees: catPrice > 0 ? formatPaiseAsRupeeInput(catPrice) : '0',
              description: catTitle,
              quantity: '1',
              unit: 'service',
              hsnSacCode: '998719',
            }
          : l,
      );
    });
  };

  const handlePartDecision = async (partId: string, decision: 'CONFIRM' | 'REJECT') => {
    if (submitting || partActionId) return;
    if (decision === 'REJECT' && partRejectReason.trim().length < 3) {
      setSubmitError('Please enter a short reason (at least 3 chars) to reject the spare part.');
      return;
    }
    setPartActionId(partId);
    onBusyChange(true);
    setSubmitError(null);
    try {
      await b2bAdminApi.decideWorkOrderPart(workOrderId, partId, {
        decision,
        ...(decision === 'REJECT' ? { reason: partRejectReason.trim() } : {}),
      });
      if (decision === 'REJECT') {
        setLines((prev) => prev.filter((l) => l.sourcePartId !== partId));
        setPartRejectId(null);
        setPartRejectReason('');
      } else {
        setLines((prev) =>
          prev.map((l) => (l.sourcePartId === partId ? { ...l, partStatus: 'CONFIRMED' } : l)),
        );
      }
      invalidateBilling(workOrderId);
      await onRefetchParts();
    } catch (err: unknown) {
      setSubmitError(err instanceof Error ? err.message : 'Could not update part status.');
    } finally {
      setPartActionId(null);
      onBusyChange(false);
    }
  };

  const handleIssueSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || partActionId) return;
    setSubmitError(null);

    if (wo.status !== 'VERIFIED') {
      setSubmitError(
        `Work order ${wo.requestNumber} is currently ${wo.status}. Only completed & verified jobs can be billed.`,
      );
      return;
    }

    const trimmedGstin = organizationGstin.trim().toUpperCase();
    if (trimmedGstin && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(trimmedGstin)) {
      setSubmitError(
        'Enter a valid 15-character GSTIN (e.g. 27AABCU9603R1ZM), or leave blank if unregistered.',
      );
      return;
    }

    if (lines.length === 0) {
      setSubmitError('Add at least one bill line item before issuing an invoice.');
      return;
    }

    if (!confirmPendingParts && lines.some((l) => l.partStatus === 'PENDING_VERIFICATION')) {
      setSubmitError(
        'Confirm or reject pending technician spare parts (or enable auto-confirm) before issuing.',
      );
      return;
    }

    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i];
      if (!raw.description.trim()) {
        setSubmitError(`Line #${i + 1} requires a description.`);
        return;
      }
      const q = Number(raw.quantity);
      if (!Number.isFinite(q) || q < 0.001 || q > 10000) {
        setSubmitError(`Line #${i + 1} quantity must be between 0.001 and 10,000.`);
        return;
      }
      if (!raw.unitRupees.trim()) {
        setSubmitError(`Line #${i + 1} requires an amount (enter 0 if free/included).`);
        return;
      }
      const r = Number(raw.unitRupees);
      if (!Number.isFinite(r) || r < 0 || r > 5_000_000) {
        setSubmitError(`Line #${i + 1} price must be a valid amount between ₹0 and ₹50,00,000.`);
        return;
      }
    }

    setSubmitting(true);
    onBusyChange(true);
    try {
      const created = await b2bAdminApi.issueWorkOrderBill(workOrderId, {
        organizationGstin: trimmedGstin || undefined,
        isInterState,
        placeOfSupply: placeOfSupply.trim() || undefined,
        // Use noon UTC so the calendar date is identical in both IST (+05:30) and UTC
        dueDate: dueDate ? `${dueDate}T12:00:00.000Z` : undefined,
        notes: notes.trim() || undefined,
        confirmPendingParts,
        lines: parsedLines,
      });
      invalidateBilling(workOrderId, created.id);
      onIssued(created);
    } catch (err: unknown) {
      setSubmitError(
        err instanceof Error ? err.message : 'Failed to issue invoice. Please review fields.',
      );
    } finally {
      setSubmitting(false);
      onBusyChange(false);
    }
  };

  return (
    <form onSubmit={handleIssueSubmit} className="grid grid-cols-1 lg:grid-cols-12">
      {/* Left pane: Verified Field Work Evidence & Spare Parts Confirmation */}
      <div className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-4 space-y-4">
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wide text-blue-600 dark:text-blue-400">
              Service Completion Proof
            </span>
            <span className="text-[11px] text-slate-500">
              Verified {formatDate(wo.verifiedAt || wo.completedAt)}
            </span>
          </div>
          <div className="text-xs font-semibold text-slate-900 dark:text-white">
            {wo.serviceTitle} ({wo.categoryName})
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            Branch: {wo.branch.name} · {wo.branch.address}, {wo.branch.city}, {wo.branch.state} -{' '}
            {wo.branch.pinCode}
          </div>
          <div className="text-[11px] text-slate-600 dark:text-slate-300 pt-1 border-t border-slate-100 dark:border-slate-800 space-y-1">
            <div>
              <span className="font-semibold">Technician:</span> {job?.technician?.name || '—'}
            </div>
            {job?.diagnosis?.cause && (
              <div>
                <span className="font-semibold">Fault Cause:</span>{' '}
                {job.diagnosis.cause.replace(/_/g, ' ')}
              </div>
            )}
            {job?.workSummary && (
              <div>
                <span className="font-semibold">Work Summary:</span> {job.workSummary}
              </div>
            )}
          </div>
        </div>

        {integrityFlags.length > 0 && (
          <Notice tone="warning">
            <div className="font-bold flex items-center gap-1.5 mb-1">
              <AlertTriangle className="w-3.5 h-3.5" />
              Field Audit Signals ({integrityFlags.length})
            </div>
            <ul className="list-disc pl-4 space-y-0.5 text-[11px]">
              {integrityFlags.map((f) => (
                <li key={f.code}>{f.message}</li>
              ))}
            </ul>
          </Notice>
        )}

        {/* Technician Spare Parts Verification List */}
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Package className="w-3.5 h-3.5 text-amber-600" />
              Technician Spare Parts ({activeParts.length})
            </div>
            <div className="flex items-center gap-1.5">
              {pendingPartsCount > 0 && (
                <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300">
                  {pendingPartsCount} pending verify
                </span>
              )}
              <button
                type="button"
                onClick={() => void onRefetchParts()}
                disabled={refreshingParts}
                title="Refresh technician spare parts & proof"
                className="p-1 rounded border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-3 h-3 ${refreshingParts ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {activeParts.length === 0 ? (
            <p className="text-[11px] text-slate-500">
              {job?.noPartsUsed
                ? 'Technician marked no spare parts used. You can still manually add spare part or fee lines on the right.'
                : 'No spare parts logged by technician. You may add custom spare part charges manually on the right.'}
            </p>
          ) : (
            <div className="space-y-2">
              {activeParts.map((part) => {
                const isPending = part.status === 'PENDING_VERIFICATION';
                const isRejected = part.status === 'REJECTED';
                const busy = partActionId === part.id;
                return (
                  <div
                    key={part.id}
                    className={`rounded-lg border p-2.5 text-[11px] space-y-1.5 ${
                      isRejected
                        ? 'border-rose-200 dark:border-rose-500/30 bg-rose-50/40 dark:bg-rose-500/5 opacity-70'
                        : isPending
                          ? 'border-amber-300 dark:border-amber-500/40 bg-amber-50/50 dark:bg-amber-500/10'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {part.quantity} {part.unit} × {part.name}
                        </div>
                        {(part.partCode || part.partNumber) && (
                          <div className="font-mono text-[10px] text-slate-500">
                            Code: {part.partCode || part.partNumber}
                          </div>
                        )}
                      </div>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          isRejected
                            ? 'bg-rose-100 text-rose-700'
                            : isPending
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {part.status || 'CONFIRMED'}
                      </span>
                    </div>
                    {part.notes && (
                      <div className="text-slate-600 dark:text-slate-400">Note: {part.notes}</div>
                    )}
                    {isPending && (
                      <div className="pt-1 space-y-1.5">
                        <div className="flex items-center gap-1.5">
                          <Button
                            variant="secondary"
                            loading={busy}
                            disabled={Boolean(partActionId) && !busy}
                            icon={<Check className="w-3 h-3 text-emerald-600" />}
                            className="px-2 py-1 text-[10.5px]"
                            onClick={() => handlePartDecision(part.id, 'CONFIRM')}
                          >
                            Confirm
                          </Button>
                          <Button
                            variant="ghost"
                            loading={busy}
                            disabled={Boolean(partActionId) && !busy}
                            icon={<XCircle className="w-3 h-3 text-rose-600" />}
                            className="px-2 py-1 text-[10.5px] text-rose-700"
                            onClick={() => {
                              setPartRejectReason('');
                              setPartRejectId(partRejectId === part.id ? null : part.id);
                            }}
                          >
                            Reject
                          </Button>
                        </div>
                        {partRejectId === part.id && (
                          <div className="flex items-center gap-1.5">
                            <TextInput
                              value={partRejectReason}
                              onChange={(e) => setPartRejectReason(e.target.value)}
                              placeholder="Reason for rejecting this part..."
                              className="text-[11px] py-1"
                            />
                            <Button
                              variant="danger"
                              loading={busy}
                              className="px-2 py-1 text-[10.5px]"
                              onClick={() => handlePartDecision(part.id, 'REJECT')}
                            >
                              Save
                            </Button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {photos.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              Field Photos ({photos.length})
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {photos.slice(0, 8).map((ph) => {
                const src = resolveWorkOrderMediaUrl(ph.url);
                return src ? (
                  <a
                    key={ph.id}
                    href={src}
                    target="_blank"
                    rel="noreferrer"
                    className="block aspect-square rounded-md overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-200"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={src} alt="Field proof" className="w-full h-full object-cover" />
                  </a>
                ) : null;
              })}
            </div>
          </div>
        )}
      </div>

      {/* Right pane: Manual Editable Bill Lines, 18% GST & Issue */}
      <div className="lg:col-span-7 p-4 space-y-4">
        <InlineError error={submitError} />
        {wo.status !== 'VERIFIED' && (
          <Notice tone="warning">
            This work order is currently <strong>{wo.status}</strong>. Invoices can only be issued
            once the service is completed and verified.
          </Notice>
        )}

        {/* Warranty Revisit explanation banner (why service defaults to ₹0.00) */}
        {wo.isWarrantyReopen && (
          <div className="rounded-lg border border-emerald-200 dark:border-emerald-500/35 bg-emerald-50/75 dark:bg-emerald-500/10 px-3 py-2.5 text-xs text-emerald-900 dark:text-emerald-200 space-y-1">
            <div className="flex items-center gap-1.5 font-bold">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
              30-Day Free Warranty Revisit
              {wo.reopenedFromRequestNumber ? ` (linked to ${wo.reopenedFromRequestNumber})` : ''}
            </div>
            <p className="text-[11px] text-emerald-800/90 dark:text-emerald-200/85 leading-relaxed">
              Service fee is auto-set to <strong>₹0.00</strong> because this request was reopened
              under free warranty{wo.reopenReason ? ` — "${wo.reopenReason}"` : ''}. Add any new
              spare parts below, or click <strong>Apply Catalog Rate</strong> if this visit should
              be billed at full price.
            </p>
          </div>
        )}

        {/* Service catalog reference banner */}
        {(() => {
          const catalogPaise = initialData.serviceCatalog?.effectivePricePaise ?? 0;
          const firstSvcLine = lines.find((l) => l.lineType === 'SERVICE');
          const currentSvcPaise = firstSvcLine ? parseRupeesToPaise(firstSvcLine.unitRupees) : 0;
          const canApplyCatalog = catalogPaise > 0 && currentSvcPaise !== catalogPaise;
          return (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-200 dark:border-blue-500/30 bg-blue-50/70 dark:bg-blue-500/10 px-3 py-2">
              <div className="flex items-center gap-2 text-xs text-blue-900 dark:text-blue-200">
                <Wrench className="w-3.5 h-3.5 flex-shrink-0 text-blue-600" />
                <span>
                  Catalog Service Rate: <strong>{formatInrFromPaise(catalogPaise)}</strong>
                  <span className="text-[11px] text-blue-700/80 dark:text-blue-300/80 ml-1">
                    {wo.isWarrantyReopen && currentSvcPaise === 0
                      ? '(Auto-set to ₹0.00 for warranty)'
                      : '(All charges below can be manually edited)'}
                  </span>
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {wo.isWarrantyReopen && currentSvcPaise > 0 && (
                  <Button
                    variant="ghost"
                    icon={<ShieldCheck className="w-3 h-3 text-emerald-600" />}
                    onClick={() => handleResetServicePrice(true)}
                    className="text-[11px] px-2 py-1"
                  >
                    Set Free (₹0)
                  </Button>
                )}
                {canApplyCatalog && (
                  <Button
                    variant="secondary"
                    icon={<RotateCcw className="w-3 h-3" />}
                    onClick={() => handleResetServicePrice(false)}
                    className="text-[11px] px-2 py-1"
                  >
                    {currentSvcPaise === 0
                      ? `Apply Catalog Rate (${formatInrFromPaise(catalogPaise)})`
                      : `Reset to ${formatInrFromPaise(catalogPaise)}`}
                  </Button>
                )}
              </div>
            </div>
          );
        })()}

        {/* Editable Line Items Table */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <IndianRupee className="w-3.5 h-3.5 text-blue-600" />
              Bill Line Items (Service, Spare Parts &amp; Other Charges)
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
                          updateLine(line.uid, {
                            lineType: e.target.value as B2bInvoiceLineType,
                          })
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
                        placeholder="Service / Spare part / charge description"
                        className="text-[11px] py-1 font-medium"
                      />
                    </div>
                    <div className="col-span-1 flex justify-end">
                      <button
                        type="button"
                        onClick={() => removeLine(line.uid)}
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
                        placeholder="998719"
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
                        aria-label={`Line ${index + 1} price in rupees`}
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

        {/* GST & Invoice Options */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
          <Field label="GST Treatment (18% Fixed)">
            <Select
              value={isInterState ? 'IGST' : 'CGST_SGST'}
              onChange={(e) => {
                const inter = e.target.value === 'IGST';
                setIsInterState(inter);
                if (!inter) setPlaceOfSupply('Gujarat (24)');
                else if (wo?.branch.state) setPlaceOfSupply(wo.branch.state);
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
              placeholder="24AAHCA1234F1Z5"
              maxLength={20}
              className="font-mono uppercase"
            />
          </Field>
          <Field label="Due Date">
            <TextInput type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </Field>
        </div>

        <Field label="Invoice Note (optional — shown on PDF letterhead)">
          <TextArea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Any verification note or PO reference..."
          />
        </Field>

        {/* Live Totals & 18% GST Preview */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 space-y-2">
          <div className="grid grid-cols-3 gap-2 text-xs">
            <div>
              <span className="text-slate-500">Service Charges:</span>{' '}
              <strong className="text-slate-900 dark:text-white">
                {formatInrFromPaise(previewTotals.serviceChargePaise)}
              </strong>
            </div>
            <div>
              <span className="text-slate-500">Spare Parts:</span>{' '}
              <strong className="text-slate-900 dark:text-white">
                {formatInrFromPaise(previewTotals.sparePartsPaise)}
              </strong>
            </div>
            <div>
              <span className="text-slate-500">Other Fees:</span>{' '}
              <strong className="text-slate-900 dark:text-white">
                {formatInrFromPaise(previewTotals.otherFeesPaise)}
              </strong>
            </div>
          </div>

          <div className="border-t border-slate-200 dark:border-slate-800 pt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="space-y-0.5 text-slate-600 dark:text-slate-300">
              <div>
                Taxable Subtotal:{' '}
                <strong>{formatInrFromPaise(previewTotals.subtotalPaise)}</strong>
              </div>
              <div className="text-[11px]">
                {isInterState ? (
                  <>
                    IGST (18%): <strong>{formatInrFromPaise(previewTotals.igstPaise)}</strong>
                  </>
                ) : (
                  <>
                    CGST (9%): <strong>{formatInrFromPaise(previewTotals.cgstPaise)}</strong> · SGST
                    (9%): <strong>{formatInrFromPaise(previewTotals.sgstPaise)}</strong>
                  </>
                )}{' '}
                · Total GST (18%): <strong>{formatInrFromPaise(previewTotals.taxPaise)}</strong>
              </div>
              <div className="text-[10.5px] text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" />
                No platform charge or delivery charge applied
              </div>
            </div>

            <div className="text-right">
              <div className="text-[10.5px] font-semibold uppercase text-slate-500">
                Grand Total (Incl. 18% GST)
              </div>
              <div className="text-xl font-extrabold text-slate-900 dark:text-white">
                {formatInrFromPaise(previewTotals.totalPaise)}
              </div>
            </div>
          </div>
        </div>

        {pendingPartsCount > 0 && (
          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={confirmPendingParts}
              onChange={(e) => setConfirmPendingParts(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>
              Automatically confirm the {pendingPartsCount} pending spare part(s) included on this
              invoice upon issuance
            </span>
          </label>
        )}

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <Button variant="secondary" disabled={submitting || Boolean(partActionId)} onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            loading={submitting}
            disabled={wo.status !== 'VERIFIED' || Boolean(partActionId)}
            icon={<FileText className="w-3.5 h-3.5" />}
          >
            Verify &amp; Issue Mubryx Invoice
          </Button>
        </div>
      </div>
    </form>
  );
}
