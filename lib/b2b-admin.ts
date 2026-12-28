'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { queryClient } from '@/lib/query-client';
import { redirectToAdminLoginOnce } from '@/lib/auth-redirect';

/**
 * Mubryx Business (B2B) data layer for the admin console.
 *
 * All calls go through the same-origin gateway `/api/b2b/*` (server-side,
 * cookie → bearer); this module owns the request/response contract, the cache
 * keys, the read hook (stale-while-revalidate on the shared `queryClient`)
 * and post-mutation invalidation. Screens never call fetch directly.
 */

// ── Types (mirror the backend's masked admin DTOs) ─────────────────────────

export type OrganizationStatus = 'ACTIVE' | 'PENDING_ACTIVATION' | 'SUSPENDED';
export type BusinessType =
  | 'HOSTEL'
  | 'PG'
  | 'HOSPITAL'
  | 'OFFICE_BUILDING'
  | 'COLLEGE'
  | 'COMMERCIAL_SPACE'
  | 'OTHER';

export const BUSINESS_TYPES: Array<{ value: BusinessType; label: string }> = [
  { value: 'HOSTEL', label: 'Hostel' },
  { value: 'PG', label: 'PG accommodation' },
  { value: 'HOSPITAL', label: 'Hospital' },
  { value: 'OFFICE_BUILDING', label: 'Office building' },
  { value: 'COLLEGE', label: 'College / campus' },
  { value: 'COMMERCIAL_SPACE', label: 'Commercial space' },
  { value: 'OTHER', label: 'Other' },
];

export interface OrgBranch {
  id: string;
  name: string;
  code: string;
  addressLine: string;
  city: string;
  state: string;
  pinCode: string;
  buildings: string[];
  isActive: boolean;
  isPinCovered: boolean;
  /** Owner-requested branches wait for Mubryx review before they can be used. */
  status: BranchStatus;
  reviewNote: string | null;
  reviewedAt?: string | null;
  createdAt?: string;
}

export type BranchStatus = 'IN_REVIEW' | 'APPROVED' | 'REJECTED';

export interface BranchRequest extends OrgBranch {
  createdAt: string;
  organization: {
    id: string;
    displayName: string;
    internalCode: string;
    status: OrganizationStatus;
  } | null;
}

export type WorkforceMode = 'TASK_BASED' | 'JOB_BASED';

export interface DedicatedTechnician {
  id: string;
  version: number;
  technicianId: string;
  coveredPinCodes: string[];
  effectiveFrom: string;
  technician?: {
    id: string;
    fullName: string;
    workforceMode: WorkforceMode;
    onboardingStatus: string;
    currentCity: string | null;
    pinCode: string | null;
    profilePhoto: string | null;
    phone: string | null;
  };
}

/** One row of the technician search (ranked; see backend searchCandidates). */
export interface TechnicianCandidate {
  id: string;
  fullName: string;
  phone: string | null;
  currentCity: string | null;
  pinCode: string | null;
  profilePhoto: string | null;
  rating: number | null;
  experienceYears: number | null;
  workforceMode: WorkforceMode;
  /** Businesses this technician is currently dedicated to. */
  activeBusinesses: number;
  /** Already dedicated to the organization passed as `organizationId`. */
  assignedHere: boolean;
}

export interface CursorMeta {
  nextCursor: string | null;
  limit: number;
  total?: number;
}

export interface CursorPage<T> {
  items: T[];
  meta: CursorMeta;
}

export interface MembersPage extends CursorPage<OrgMember> {
  /** Pinned above the list on the first page only (never repeated in items). */
  owner: OrgMember | null;
}

export interface AssignTechniciansResult {
  assigned: string[];
  updated: string[];
  unchanged: string[];
  switchedToJobBased: string[];
  pinCodes: string[];
}

export interface OrganizationSummary {
  id: string;
  internalCode: string;
  legalName: string;
  displayName: string;
  businessType: BusinessType;
  loginId: string;
  /** Optional email sign-in alias; not collected at onboarding. */
  loginEmail: string | null;
  status: OrganizationStatus;
  credentialVersion: number;
  coordinatorName: string;
  coordinatorPhoneMasked: string;
  owner: { id: string; fullName: string; phoneMasked: string; status: string } | null;
  branches: OrgBranch[];
  memberCount: number;
  openRecoveryRequests: number;
  /** Owner branch requests waiting for review. */
  pendingBranchRequests: number;
  dedicatedTechnicians: DedicatedTechnician[];
  createdAt: string;
  activatedAt: string | null;
  suspendedAt: string | null;
}

export interface OrgMember {
  id: string;
  organizationId: string;
  fullName: string;
  email: string;
  identifier?: string;
  designation?: string;
  phoneMasked: string;
  roles: string[];
  branchIds: string[];
  inviteStatus: 'ACTIVE' | 'INVITED' | 'SUSPENDED';
  isOwner: boolean;
}

export interface RecoveryRequest {
  id: string;
  identifierSubmitted: string;
  reason: string;
  contactPhoneMasked: string | null;
  status: 'OPEN' | 'RESOLVED' | 'DISMISSED';
  resolutionNote: string | null;
  resolvedAt: string | null;
  createdAt: string;
  organization: {
    id: string;
    displayName: string;
    internalCode: string;
    status: OrganizationStatus;
  } | null;
}

export interface PageMeta {
  page: number;
  limit: number;
  total: number;
}

export interface Paged<T> {
  items: T[];
  meta: PageMeta;
}

export interface BranchInput {
  name: string;
  code?: string;
  addressLine: string;
  city: string;
  state: string;
  pinCode: string;
  buildings?: string[];
}

/**
 * Onboarding payload. loginId and password come from suggestCredentials():
 * the internal code is the login ID upper-cased, the legal name defaults to
 * the display name and the owner is the first coordinator.
 */
export interface OnboardInput {
  displayName: string;
  businessType: BusinessType;
  loginId: string;
  password: string;
  requireActivation?: boolean;
  branch: BranchInput;
  owner: { fullName: string; email: string; phone: string };
}

export interface SuggestedCredentials {
  /** Free at the time of the call; e.g. "sunr-7k3m9q" (internal code SUNR-7K3M9Q). */
  loginId: string;
  /** 16 random characters (~96 bits). */
  password: string;
}

export interface OnboardResult {
  replayed: boolean;
  organization: OrganizationSummary;
  /** Present once, only when activation was required. Never stored. */
  activationToken?: string;
  /** Delivery status of the automatic onboarding welcome email sent to the owner. */
  welcomeEmail?: {
    sent: boolean;
    status: 'ACCEPTED' | 'SKIPPED' | 'FAILED';
    to: string;
    error?: string;
  };
}


// ── Service requests (work orders raised by business members) ────────────

export type WorkOrderStatus =
  | 'PENDING_ASSIGNMENT'
  | 'ASSIGNED'
  | 'IN_PROGRESS'
  | 'ON_HOLD'
  | 'WORK_SUBMITTED'
  | 'VERIFIED'
  | 'DISPUTED'
  | 'CLOSED'
  | 'CANCELLED';
export type WorkOrderUrgency = 'NORMAL' | 'HIGH' | 'URGENT';

export interface WorkOrderTotals {
  total: number;
  open: number;
  byStatus: Partial<Record<WorkOrderStatus, number>>;
  oldestPendingAt: string | null;
}

export interface WorkOrderOrgRow {
  id: string;
  displayName: string;
  internalCode: string;
  status: OrganizationStatus;
  businessType: BusinessType;
  total: number;
  open: number;
  pending: number;
  lastRequestAt: string | null;
}

export interface WorkOrderBranchRow {
  id: string;
  name: string;
  code: string;
  city: string;
  pinCode: string;
  status: BranchStatus;
  isActive: boolean;
  total: number;
  open: number;
  pending: number;
}

export interface WorkOrderOverview {
  totals: WorkOrderTotals;
  /** All organizations with at least one request (no organization filter). */
  organizations?: WorkOrderOrgRow[];
  /** With an organization filter: that organization and every branch. */
  organization?: {
    id: string;
    displayName: string;
    internalCode: string;
    status: OrganizationStatus;
    businessType: BusinessType;
  };
  branches?: WorkOrderBranchRow[];
}

export interface WorkOrderRow {
  id: string;
  requestNumber: string;
  organizationId: string;
  branchId: string;
  branchName: string;
  branchCode: string | null;
  branchPinCode: string;
  branchAddress: string;
  requesterMemberId: string;
  requesterName: string;
  serviceId: string;
  serviceTitle: string;
  serviceCategory: string;
  categorySlug: string | null;
  serviceImage: string | null;
  issueSummary: string;
  urgency: WorkOrderUrgency;
  preferredWindow: string;
  contactAvailability?: string;
  building?: string;
  floor?: string;
  room?: string;
  assetRef?: string;
  notes?: string;
  status: WorkOrderStatus;
  version: number;
  resolution?: string | null;
  isWarrantyReopen?: boolean;
  warranty?: WarrantyMeta;
  chainVisitCount?: number;
  reopenedFromRequestNumber?: string | null;
  transferHistory?: Array<{
    id: string;
    technicianName: string;
    reason: string;
    createdAt: string;
  }>;
  holdReasonSummary?: string;
  cancelReason?: string;
  cancelledAt?: string;
  photoCount: number;
  createdAt: string;
  updatedAt: string;
  organization: { id: string; displayName: string; internalCode: string };
}

export interface WarrantyMeta {
  isWarrantyReopen: boolean;
  reopenedFromId: string | null;
  warrantyRootId: string | null;
  reopenCount: number;
  reopenReason: string | null;
  previousTechnicianId: string | null;
  previousTechnicianName: string | null;
  warrantyExpiresAt: string | null;
  warrantyDaysLeft: number | null;
  warrantyExpired: boolean;
  canReopen: boolean;
  activeReopenId: string | null;
  activeReopenRequestNumber: string | null;
}

export interface WarrantyAuditVisit {
  visitNumber: number;
  id: string;
  requestNumber: string;
  status: WorkOrderStatus;
  isOriginal: boolean;
  isCurrent?: boolean;
  reopenCount?: number;
  reopenReason: string | null;
  serviceTitle: string;
  serviceCategory: string;
  issueSummary: string;
  branchName: string;
  branchAddress: string;
  branchPinCode: string;
  technicianName: string;
  startedAt: string | null;
  completedAt: string | null;
  verifiedAt: string | null;
  createdAt: string;
  resolution: string | null;
  isNewFaultClosed?: boolean;
  workSummary: string | null;
  diagnosis: { cause: string; notes: string | null; at: string | null } | null;
  noPartsUsed: boolean;
  requestPhotos: Array<{ id: string; url: string }>;
  photos: {
    diagnosis: Array<{ id: string; url: string; createdAt: string }>;
    part: Array<{ id: string; url: string; createdAt: string }>;
    completion: Array<{ id: string; url: string; createdAt: string }>;
  };
  parts: Array<{
    id: string;
    name: string;
    partCode: string | null;
    partNumber: string | null;
    serialNumber: string | null;
    quantity: number;
    unit: string;
    notes: string | null;
    photoUrl: string | null;
    createdAt: string;
    status?: string;
  }>;
  dayReports: Array<{
    id: string;
    workDate: string;
    status: string;
    progress: string | null;
    note: string;
    pendingNote: string | null;
    visitedSite: boolean | null;
    nextVisitOn: string | null;
    technicianName: string;
    submittedAt: string | null;
  }>;
  timeline: Array<{
    id: string;
    type: string;
    fromStatus: string | null;
    toStatus: string | null;
    actorName: string;
    actorType: string;
    note: string | null;
    createdAt: string;
  }>;
}

export interface WarrantyAuditResponse {
  currentWorkOrderId: string;
  currentRequestNumber: string;
  warrantyRootId: string;
  rootRequestNumber?: string;
  isWarrantyReopen: boolean;
  reopenReason: string | null;
  warrantyExpiresAt: string | null;
  warrantyDaysLeft?: number | null;
  warrantyDaysTotal?: number;
  warrantyExpired?: boolean;
  totalPriorVisits: number;
  totalChainVisits?: number;
  totalReopens?: number;
  newFaultCount?: number;
  totalHandoffs?: number;
  visits: WarrantyAuditVisit[];
  allChainVisits?: WarrantyAuditVisit[];
}

export interface WorkOrderPhoto {
  id: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
}

export interface WorkOrderEvent {
  id: string;
  type: string;
  fromStatus: WorkOrderStatus | null;
  toStatus: WorkOrderStatus | null;
  actorType: 'MEMBER' | 'ADMIN' | 'SYSTEM' | 'TECHNICIAN';
  actorName: string | null;
  actorAdminId: string | null;
  actorMemberId: string | null;
  note: string | null;
  /** Internal notes are never shown to the business. */
  internal: boolean;
  createdAt: string;
}

export interface WorkOrderDetail extends Omit<WorkOrderRow, 'organization'> {
  policyVersion: string | null;
  organization: {
    id: string;
    displayName: string;
    internalCode: string;
    status: OrganizationStatus;
    coordinatorName: string | null;
  };
  branch: {
    id: string;
    name: string;
    code: string;
    status: BranchStatus;
    isActive: boolean;
    isPinCovered: boolean;
  };
  requester: {
    id: string;
    fullName: string;
    email: string | null;
    phoneMasked: string | null;
    designation: string | null;
    status: string;
    roles: string[];
  };
  attachments: WorkOrderPhoto[];
  timeline: WorkOrderEvent[];
  allowedActions: {
    hold: boolean;
    resume: boolean;
    cancel: boolean;
    urgency: boolean;
    note: boolean;
    assign?: boolean;
  };
  /** The dedicated technician's field record (billing evidence). */
  job?: WorkOrderJob | null;
  /** Linked tax invoice summary once issued from /b2b-billing. */
  invoice?: {
    id: string;
    invoiceNumber: string;
    status: B2bInvoiceStatus;
    totalPaise: number;
    issuedAt: string;
    dueDate: string;
    settledAt: string | null;
  } | null;
}

export interface WorkOrderJobPhoto extends WorkOrderPhoto {
  createdAt?: string;
}

export interface WorkOrderJobPart {
  id: string;
  name: string;
  partNumber: string | null;
  serialNumber: string | null;
  quantity: number;
  unit: string;
  notes: string | null;
  photoUrl: string | null;
  technicianName: string;
  removedAt: string | null;
  removedReason: string | null;
  createdAt: string;
  /** Catalogue entry it was picked from (null when typed by the technician). */
  partId?: string | null;
  partCode?: string | null;
  /** Only CONFIRMED, not removed parts may be billed. */
  status?: 'CONFIRMED' | 'PENDING_VERIFICATION' | 'REJECTED';
  verifiedAt?: string | null;
}

/** A day report. MISSED = the day ended without one (server-written); LATE = filed afterwards. */
export interface WorkOrderJobRemark {
  id: string;
  workDate: string;
  status: 'SUBMITTED' | 'LATE' | 'MISSED';
  progress: string | null;
  note: string;
  pendingNote: string | null;
  visitedSite: boolean | null;
  nextVisitOn: string | null;
  technicianName: string;
  submittedAt: string | null;
  editCount?: number;
  lat?: number | null;
  lng?: number | null;
  /** Metres from where the job was started, when both positions are known. */
  distanceMeters?: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface WorkOrderJobFlag {
  code: string;
  severity: 'high' | 'medium' | 'low';
  message: string;
}

export interface WorkOrderJob {
  status: WorkOrderStatus;
  assignedAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  verifiedAt: string | null;
  technician: {
    id?: string;
    name: string;
    phone: string | null;
    photo: string | null;
    rating: number | null;
    assignedBy: 'ADMIN' | 'TECHNICIAN';
  } | null;
  codeAttempts?: { start: number; happy: number; max: number };
  diagnosis: { cause: string; notes: string | null; at: string | null } | null;
  noPartsUsed: boolean;
  parts: WorkOrderJobPart[];
  /** Admin view: counts for billing (pending parts need Mubryx's check first). */
  partsBilling?: { billable: number; pendingVerification: number; removedOrRejected: number };
  remarks: WorkOrderJobRemark[];
  photos: { diagnosis: WorkOrderJobPhoto[]; part: WorkOrderJobPhoto[]; completion: WorkOrderJobPhoto[] };
  resolution: string | null;
  workSummary: string | null;
  checklist: {
    items: { key: string; label: string; done: boolean }[];
    canComplete: boolean;
    missedRemarkDays: string[];
    lateRemarkDays?: string[];
    happyCodeAttemptsLeft: number;
  } | null;
  positions?: {
    start: { lat: number; lng: number | null } | null;
    complete: { lat: number; lng: number | null } | null;
  };
  /** Admin-only signals for the bill review (late/missed reports, far-away reports, quick completion…). */
  integrity?: { flags: WorkOrderJobFlag[] };
}

export interface WorkOrderCandidate {
  id: string;
  fullName: string;
  phone: string | null;
  photo: string | null;
  rating: number | null;
  city: string | null;
  activeJobs: number;
  current: boolean;
}

export interface WorkOrderCandidates {
  eligible: boolean;
  reason: string | null;
  items: WorkOrderCandidate[];
}

export type BillingStage = 'IN_PROGRESS' | 'BILL_PENDING' | 'DISPUTED' | 'WARRANTY_COVERED' | 'ISSUED' | 'CANCELLED';

export type EntityBillingStatus = 'DISPUTED' | 'BILL_PENDING' | 'IN_PROGRESS' | 'ISSUED' | 'IDLE';

export type B2bInvoiceStatus = 'ISSUED' | 'ACCEPTED' | 'DISPUTED' | 'SETTLED' | 'CANCELLED';

export type B2bInvoiceLineType = 'SERVICE' | 'SPARE_PART' | 'OTHER_FEE';

export interface InvoiceRevisionEntry {
  revisionNumber: number;
  outcome: 'REJECTED';
  issuedAt: string;
  issuedByAdminName: string;
  subtotalPaise: number;
  taxPaise: number;
  totalPaise: number;
  serviceChargePaise: number;
  sparePartsPaise: number;
  otherFeesPaise: number;
  organizationGstin: string | null;
  isInterState: boolean;
  placeOfSupply: string;
  dueDate: string;
  notes: string | null;
  lines: Array<{
    lineType: B2bInvoiceLineType;
    description: string;
    partCode: string | null;
    hsnSacCode: string | null;
    quantity: number;
    unit: string;
    unitPricePaise: number;
    totalPaise: number;
  }>;
  rejectedAt: string;
  rejectedByMemberName: string;
  rejectionReason: string;
  reissuedAt?: string | null;
  reissuedByAdminName?: string | null;
  reissueNote?: string | null;
}

export interface BillingOverviewSummary {
  inProgress: number;
  billPending: number;
  disputed?: number;
  accepted?: number;
  issued: number;
  totalBilledPaise: number;
  settledPaise: number;
  outstandingPaise: number;
}

export interface BillingOverviewOrg {
  id: string;
  internalCode: string;
  legalName: string;
  displayName: string;
  businessType: BusinessType;
  status: OrganizationStatus;
  branchCount: number;
  inProgressCount: number;
  billPendingCount: number;
  disputedCount?: number;
  acceptedCount?: number;
  issuedCount: number;
  totalBilledPaise: number;
  settledPaise: number;
  outstandingPaise: number;
  billingStatus: EntityBillingStatus;
}

export interface BillingOverviewBranch {
  id: string;
  organizationId: string;
  name: string;
  code: string;
  city: string;
  state: string;
  pinCode: string;
  isActive: boolean;
  approvalStatus: 'IN_REVIEW' | 'APPROVED' | 'REJECTED';
  inProgressCount: number;
  billPendingCount: number;
  disputedCount?: number;
  acceptedCount?: number;
  issuedCount: number;
  totalBilledPaise: number;
  settledPaise: number;
  outstandingPaise: number;
  latestInvoice: {
    id: string;
    invoiceNumber: string;
    totalPaise: number;
    status: B2bInvoiceStatus;
    issuedAt: string;
  } | null;
  billingStatus: EntityBillingStatus;
}

export interface BillingOverviewResponse {
  summary: BillingOverviewSummary;
  organizations: BillingOverviewOrg[];
  branches: BillingOverviewBranch[];
}

export interface BillingQueueInvoiceSummary {
  id: string;
  invoiceNumber: string;
  status: B2bInvoiceStatus;
  revisionNumber?: number;
  rejectionReason?: string | null;
  rejectedAt?: string | null;
  acceptedAt?: string | null;
  serviceChargePaise: number;
  sparePartsPaise: number;
  otherFeesPaise: number;
  subtotalPaise: number;
  taxPaise: number;
  totalPaise: number;
  issuedAt: string;
  dueDate: string;
  settledAt: string | null;
}

export interface BillingQueueItem {
  id: string;
  requestNumber: string;
  organization: {
    id: string;
    displayName: string;
    legalName: string;
    internalCode: string;
  };
  branch: {
    id: string;
    name: string;
    code: string;
    city: string;
    state: string;
    pinCode: string;
  };
  workOrderStatus: WorkOrderStatus;
  billingStage: BillingStage;
  urgency: WorkOrderUrgency;
  resolution?: string | null;
  isWarrantyReopen?: boolean;
  reopenedFromId?: string | null;
  reopenedFromRequestNumber?: string | null;
  warrantyRootId?: string | null;
  warrantyExpiresAt?: string | null;
  reopenCount?: number;
  reopenReason?: string | null;
  serviceId: string;
  serviceTitle: string;
  categoryName: string;
  issueSummary: string;
  referenceServicePricePaise?: number;
  catalogServicePricePaise: number;
  technicianName: string | null;
  partsSummary: {
    totalActive: number;
    confirmed: number;
    pendingVerification: number;
    rejected: number;
  };
  verifiedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  rootInvoice?: {
    id: string;
    invoiceNumber: string;
    status: B2bInvoiceStatus;
    totalPaise: number;
  } | null;
  invoice: BillingQueueInvoiceSummary | null;
}

export interface BillingPreparedLine {
  lineType: B2bInvoiceLineType;
  description: string;
  partCode: string | null;
  sourcePartId: string | null;
  hsnSacCode: string;
  quantity: number;
  unit: string;
  unitPricePaise: number;
  partStatus: 'CONFIRMED' | 'PENDING_VERIFICATION' | 'REJECTED' | null;
}

export interface B2bAdminInvoiceLine {
  id: string;
  lineType: B2bInvoiceLineType;
  description: string;
  partCode: string | null;
  sourcePartId: string | null;
  hsnSacCode: string | null;
  quantity: number;
  unit: string;
  unitPricePaise: number;
  totalPaise: number;
}

export interface B2bAdminInvoice {
  id: string;
  invoiceNumber: string;
  workOrderId: string;
  organizationId: string;
  organizationName: string;
  organizationLegalName: string;
  organizationCode: string;
  organizationGstin: string | null;
  branchId: string;
  branchName: string;
  branchCode: string;
  branchAddress: string;
  branchState: string;
  requestNumber: string;
  serviceId: string;
  serviceTitle: string;
  categoryName: string;
  technicianName: string | null;
  issueCause: string | null;
  workSummary: string | null;
  resolution: string | null;
  serviceDate: string | null;
  completedAt: string | null;
  status: B2bInvoiceStatus;
  currency: 'INR';
  serviceChargePaise: number;
  sparePartsPaise: number;
  otherFeesPaise: number;
  subtotalPaise: number;
  gstRatePercent: number;
  isInterState: boolean;
  placeOfSupply: string;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  taxPaise: number;
  totalPaise: number;
  notes: string | null;
  dueDate: string;
  issuedAt: string;
  issuedByAdminName: string;
  revisionNumber?: number;
  acceptedAt?: string | null;
  acceptedByMemberName?: string | null;
  rejectedAt?: string | null;
  rejectedByMemberName?: string | null;
  rejectionReason?: string | null;
  reissuedAt?: string | null;
  reissuedByAdminName?: string | null;
  reissueNote?: string | null;
  revisionHistory?: InvoiceRevisionEntry[];
  settledAt: string | null;
  settledReference: string | null;
  pdfReady: boolean;
  lines: B2bAdminInvoiceLine[];
}

export interface BillingPrepareResponse {
  workOrder: {
    id: string;
    requestNumber: string;
    status: WorkOrderStatus;
    billingStage: BillingStage;
    isWarrantyReopen?: boolean;
    reopenedFromId?: string | null;
    reopenedFromRequestNumber?: string | null;
    warrantyRootId?: string | null;
    warrantyExpiresAt?: string | null;
    resolution?: string | null;
    reopenCount?: number;
    reopenReason?: string | null;
    serviceId: string;
    serviceTitle: string;
    categoryName: string;
    issueSummary: string;
    organization: {
      id: string;
      internalCode: string;
      legalName: string;
      displayName: string;
      businessType: BusinessType;
    };
    branch: {
      id: string;
      name: string;
      code: string;
      address: string;
      city: string;
      state: string;
      pinCode: string;
    };
    completedAt: string | null;
    verifiedAt: string | null;
  };
  detail: WorkOrderDetail;
  serviceCatalog: {
    id: string;
    title: string;
    priceRupees: number;
    discountPriceRupees: number | null;
    effectivePricePaise: number;
  } | null;
  suggestedLines: BillingPreparedLine[];
  taxDefaults: {
    gstRatePercent: number;
    isInterState: boolean;
    placeOfSupply: string;
  };
  rootInvoice?: {
    id: string;
    invoiceNumber: string;
    status: B2bInvoiceStatus;
    totalPaise: number;
  } | null;
  existingInvoice: B2bAdminInvoice | null;
}

export interface IssueB2bInvoiceInput {
  organizationGstin?: string;
  isInterState?: boolean;
  placeOfSupply?: string;
  dueDate?: string;
  notes?: string;
  confirmPendingParts?: boolean;
  pendingPartDecisions?: Array<{
    partId: string;
    decision: 'CONFIRM' | 'REJECT';
    reason?: string;
  }>;
  lines: Array<{
    lineType: B2bInvoiceLineType;
    description: string;
    partCode?: string;
    sourcePartId?: string;
    hsnSacCode?: string;
    quantity: number;
    unit?: string;
    unitPricePaise: number;
  }>;
}

export interface WorkOrderFilter {
  organizationId?: string;
  branchId?: string;
  /** ALL, OPEN, or a comma-separated list of statuses. */
  status?: string;
  warranty?: boolean;
  search?: string;
}

// ── Job-Based Technician Attendance ─────────────────────────────────────────

export type AttendanceStatus =
  | 'PRESENT'
  | 'LATE'
  | 'HALF_DAY'
  | 'ABSENT'
  | 'ON_LEAVE'
  | 'WEEK_OFF';

export interface AttendanceRecord {
  id: string;
  status: AttendanceStatus;
  checkInTime: string | null;
  checkOutTime: string | null;
  workHours: number | null;
  notes: string | null;
  checkInPhotoUrl?: string | null;
  checkInAt?: string | null;
  autoOfflineAt?: string | null;
  lateMinutes?: number | null;
  source?: string;
  isManualOverride?: boolean;
  markedByAdminName: string;
  updatedByAdminName: string | null;
  createdAt?: string;
  updatedAt: string;
}

export type LeaveRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';

export interface TechnicianLeaveRequestItem {
  id: string;
  technicianId: string;
  technicianName: string;
  technicianPhone: string | null;
  technicianCity: string | null;
  profilePhoto: string | null;
  organizations: Array<{ id: string; displayName: string }>;
  startDate: string;
  endDate: string;
  daysCount: number;
  reason: string;
  status: LeaveRequestStatus;
  adminNote: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface AdminLeaveRequestsResponse {
  pendingCount: number;
  items: TechnicianLeaveRequestItem[];
}

export interface AttendanceDailyOrgRef {
  id: string;
  displayName: string;
  internalCode: string;
  coveredPinCodes?: string[];
}

export interface AttendanceDailyTechnician {
  technicianId: string;
  fullName: string;
  phone: string | null;
  profilePhoto: string | null;
  currentCity: string | null;
  pinCode: string | null;
  rating: number | null;
  experienceYears: number | null;
  workforceMode: WorkforceMode;
  isOnline: boolean;
  lastLocationUpdatedAt: string | null;
  organizations: AttendanceDailyOrgRef[];
  attendance: AttendanceRecord | null;
  fieldActivity: {
    hasActivity: boolean;
    jobsStartedToday: number;
    jobsCompletedToday: number;
    dayReportsFiledToday: number;
    visitedSiteToday: boolean;
    activeOpenJobs: number;
    missedDayReports: number;
    firstActivityTime: string | null;
  };
  suggestion: {
    status: AttendanceStatus;
    reason: string;
    suggestedCheckInTime: string | null;
  } | null;
  monthSnapshot: {
    month: string;
    presentDays: number;
    lateDays: number;
    halfDays: number;
    absentDays: number;
    onLeaveDays: number;
    effectiveDays: number;
    attendanceRate: number | null;
    currentStreak: number;
  };
}

export interface AttendanceRecentDay {
  date: string;
  dayOfMonth: number;
  weekday: string;
  monthShort: string;
  isToday: boolean;
  isSelected: boolean;
  isFuture: boolean;
  markedCount: number;
  attendedCount: number;
  totalTechnicians: number;
}

export interface AttendanceDailyResponse {
  date: string;
  today: string;
  isToday: boolean;
  isFuture: boolean;
  weekday: string;
  summary: {
    totalTechnicians: number;
    markedCount: number;
    unmarkedCount: number;
    presentCount: number;
    lateCount: number;
    halfDayCount: number;
    absentCount: number;
    onLeaveCount: number;
    weekOffCount: number;
    attendanceRate: number | null;
    completionRate: number;
    activeInFieldCount: number;
    suggestedPresentCount: number;
    pendingLeaveCount?: number;
  };
  recentDays: AttendanceRecentDay[];
  filters: {
    organizations: Array<{ id: string; displayName: string; internalCode: string }>;
    cities: string[];
  };
  technicians: AttendanceDailyTechnician[];
}

export interface MarkAttendanceInput {
  technicianId: string;
  date: string;
  status: AttendanceStatus;
  checkInTime?: string | null;
  checkOutTime?: string | null;
  workHours?: number | null;
  notes?: string | null;
}

export interface BulkMarkAttendanceInput {
  date: string;
  status: AttendanceStatus;
  technicianIds?: string[];
  onlyUnmarked?: boolean;
  checkInTime?: string | null;
  checkOutTime?: string | null;
  notes?: string | null;
}

export interface BulkMarkAttendanceResult {
  date: string;
  status: AttendanceStatus;
  markedCount: number;
  skippedCount: number;
  technicianIds: string[];
}

export interface AttendanceMonthlyTrendDay {
  date: string;
  dayOfMonth: number;
  weekday: string;
  isFuture: boolean;
  isToday: boolean;
  present: number;
  late: number;
  halfDay: number;
  absent: number;
  onLeave: number;
  weekOff: number;
  unmarked: number;
  attendanceRate: number | null;
}

export interface AttendanceLeaderboardRow {
  technicianId: string;
  fullName: string;
  phone: string | null;
  profilePhoto: string | null;
  currentCity: string | null;
  pinCode: string | null;
  workforceMode: WorkforceMode;
  isOnline: boolean;
  organizations: Array<{ id: string; displayName: string; internalCode: string }>;
  presentDays: number;
  lateDays: number;
  halfDays: number;
  absentDays: number;
  onLeaveDays: number;
  weekOffDays: number;
  markedDays: number;
  workingDaysMarked: number;
  effectiveDays: number;
  attendanceRate: number | null;
  punctualityRate: number | null;
  avgWorkHours: number | null;
  unmarkedDays: number;
  currentStreak: number;
  bestStreak: number;
  b2bJobsCompletedInMonth: number;
  missedDayReports: number;
}

export interface AttendanceOverviewResponse {
  month: string;
  monthLabel: string;
  daysInMonth: number;
  elapsedDays: number;
  totals: {
    totalTechnicians: number;
    avgAttendanceRate: number | null;
    totalPresentDays: number;
    totalLateDays: number;
    totalHalfDays: number;
    totalAbsentDays: number;
    totalLeaveDays: number;
    totalWeekOffDays: number;
    totalEffectiveDays: number;
    totalMarkedEntries: number;
    perfectAttendanceCount: number;
  };
  dailyTrend: AttendanceMonthlyTrendDay[];
  leaderboard: AttendanceLeaderboardRow[];
  filters: {
    organizations: Array<{ id: string; displayName: string; internalCode: string }>;
    cities: string[];
  };
}

export interface AttendanceTechnicianCalendarDay {
  date: string;
  dayOfMonth: number;
  weekdayIndex: number;
  weekday: string;
  isToday: boolean;
  isFuture: boolean;
  record: AttendanceRecord | null;
  fieldActivity: {
    jobsStarted: number;
    jobsCompleted: number;
    dayReports: number;
    visitedSite: boolean;
  };
}

export interface AttendanceTechnicianStatsResponse {
  month: string;
  monthLabel: string;
  firstWeekdayIndex: number;
  daysInMonth: number;
  technician: {
    id: string;
    fullName: string;
    phone: string | null;
    isActive: boolean;
    profilePhoto: string | null;
    currentCity: string | null;
    pinCode: string | null;
    rating: number | null;
    experienceYears: number | null;
    workforceMode: WorkforceMode;
    workforceModeChangedAt: string | null;
    isOnline: boolean;
    lastLocationUpdatedAt: string | null;
    organizations: Array<{
      id: string;
      displayName: string;
      internalCode: string;
      coveredPinCodes: string[];
      effectiveFrom: string;
    }>;
  };
  monthStats: {
    presentDays: number;
    lateDays: number;
    halfDays: number;
    absentDays: number;
    onLeaveDays: number;
    weekOffDays: number;
    markedDays: number;
    workingDaysMarked: number;
    effectiveDays: number;
    attendanceRate: number | null;
    punctualityRate: number | null;
    avgWorkHours: number | null;
    unmarkedDays: number;
    b2bJobsCompleted: number;
    dayReportsSubmitted: number;
    missedDayReports: number;
  };
  allTimeStats: {
    presentDays: number;
    lateDays: number;
    halfDays: number;
    absentDays: number;
    onLeaveDays: number;
    weekOffDays: number;
    markedDays: number;
    workingDaysMarked: number;
    effectiveDays: number;
    attendanceRate: number | null;
    punctualityRate: number | null;
    avgWorkHours: number | null;
    currentStreak: number;
    bestStreak: number;
    firstMarkedDate: string | null;
  };
  calendar: AttendanceTechnicianCalendarDay[];
  monthlyHistory: Array<{
    month: string;
    label: string;
    attendanceRate: number | null;
    effectiveDays: number;
    presentDays: number;
    halfDays: number;
    absentDays: number;
    onLeaveDays: number;
    markedDays: number;
  }>;
  recentLogs: Array<{
    id: string;
    date: string;
    weekday: string;
    status: AttendanceStatus;
    checkInTime: string | null;
    checkOutTime: string | null;
    workHours: number | null;
    notes: string | null;
    markedByAdminName: string;
    updatedByAdminName: string | null;
    updatedAt: string;
  }>;
}

/**
 * Photo links come either presigned from S3 (absolute) or as the backend's
 * signed relative path, which is relayed through this console's own origin.
 */
export function resolveWorkOrderMediaUrl(url: string): string {
  if (/^https:\/\//i.test(url)) return url;
  const m = url.match(/^\/api\/v1\/b2b-media\/([A-Za-z0-9_-]{1,64})(\?.*)?$/);
  return m ? `/api/b2b-media/${m[1]}${m[2] ?? ''}` : '';
}

// ── Transport ───────────────────────────────────────────────────────────────

export class AdminApiError extends Error {
  readonly status: number;
  readonly field?: string;
  /** Machine-readable reason from the backend, e.g. VERSION_CONFLICT. */
  readonly code?: string;
  constructor(message: string, status: number, field?: string, code?: string) {
    super(message);
    this.name = 'AdminApiError';
    this.status = status;
    this.field = field;
    this.code = code;
  }
}

async function request<T>(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  opts: { body?: unknown; signal?: AbortSignal; headers?: Record<string, string> } = {},
): Promise<{ data: T; meta?: PageMeta; raw: Record<string, unknown> | null }> {
  let res: Response;
  try {
    res = await fetch(`/api/b2b/${path}`, {
      method,
      signal: opts.signal,
      cache: 'no-store',
      headers: {
        ...(opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...opts.headers,
      },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') throw err;
    throw new AdminApiError('Cannot reach the admin server. Check your connection.', 0);
  }
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && typeof window !== 'undefined') {
      // Admin session ended: single-flight redirect so parallel 401s don't loop.
      redirectToAdminLoginOnce('session_expired');
    }
    throw new AdminApiError(
      json?.message || `Request failed (${res.status}).`,
      res.status,
      json?.field ?? json?.details?.[0]?.field,
      typeof json?.code === 'string' ? json.code : undefined,
    );
  }
  return { data: json?.data as T, meta: json?.meta, raw: json };
}

const enc = encodeURIComponent;

export function newIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return `onb_${crypto.randomUUID()}`;
  return `onb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export const b2bAdminApi = {
  async listOrganizations(
    params: { page?: number; limit?: number; search?: string },
    signal?: AbortSignal,
  ): Promise<Paged<OrganizationSummary>> {
    const q = new URLSearchParams();
    if (params.page) q.set('page', String(params.page));
    if (params.limit) q.set('limit', String(params.limit));
    if (params.search?.trim()) q.set('search', params.search.trim());
    const r = await request<OrganizationSummary[]>('GET', `organizations?${q}`, { signal });
    return {
      items: r.data ?? [],
      meta: r.meta ?? { page: 1, limit: 20, total: r.data?.length ?? 0 },
    };
  },
  async getOrganization(id: string, signal?: AbortSignal) {
    return (await request<OrganizationSummary>('GET', `organizations/${enc(id)}`, { signal })).data;
  },
  /** Owner pinned on the first page; everyone else in name order, cursor-paged. */
  async listMembers(
    id: string,
    params: { cursor?: string | null; limit?: number; search?: string } = {},
    signal?: AbortSignal,
  ): Promise<MembersPage> {
    const q = new URLSearchParams();
    if (params.cursor) q.set('cursor', params.cursor);
    if (params.limit) q.set('limit', String(params.limit));
    if (params.search?.trim()) q.set('search', params.search.trim());
    const r = await request<OrgMember[]>('GET', `organizations/${enc(id)}/members?${q}`, {
      signal,
    });
    const meta = (r.meta ?? {}) as unknown as Partial<CursorMeta>;
    return {
      owner: (r.raw?.owner as OrgMember | null | undefined) ?? null,
      items: r.data ?? [],
      meta: {
        nextCursor: meta.nextCursor ?? null,
        limit: meta.limit ?? 20,
        total: meta.total,
      },
    };
  },
  async deleteOrganization(id: string, input: { confirmLoginId: string; reason: string }) {
    return (
      await request<{ deleted: true }>('DELETE', `organizations/${enc(id)}`, { body: input })
    ).data;
  },
  async reviewBranch(
    id: string,
    branchId: string,
    input: { decision: 'APPROVE' | 'REJECT'; note?: string },
  ) {
    return (
      await request<OrgBranch>(
        'POST',
        `organizations/${enc(id)}/branches/${enc(branchId)}/review`,
        { body: input },
      )
    ).data;
  },
  async listBranchRequests(
    params: { status?: BranchStatus; page?: number; limit?: number },
    signal?: AbortSignal,
  ): Promise<Paged<BranchRequest>> {
    const q = new URLSearchParams();
    if (params.status) q.set('status', params.status);
    if (params.page) q.set('page', String(params.page));
    if (params.limit) q.set('limit', String(params.limit));
    const r = await request<BranchRequest[]>('GET', `branch-requests?${q}`, { signal });
    return {
      items: r.data ?? [],
      meta: r.meta ?? { page: 1, limit: 20, total: r.data?.length ?? 0 },
    };
  },
  async suggestCredentials(displayName: string) {
    return (
      await request<SuggestedCredentials>('POST', 'credentials/suggest', {
        body: { displayName },
      })
    ).data;
  },
  async onboard(input: OnboardInput, idempotencyKey: string) {
    return (
      await request<OnboardResult>('POST', 'organizations', {
        body: { ...input, idempotencyKey },
        headers: { 'X-Idempotency-Key': idempotencyKey },
      })
    ).data;
  },
  async createBranch(id: string, input: BranchInput) {
    return (await request<OrgBranch>('POST', `organizations/${enc(id)}/branches`, { body: input }))
      .data;
  },
  async updateBranch(
    id: string,
    branchId: string,
    input: Partial<BranchInput> & { isActive?: boolean; reason?: string },
  ) {
    return (
      await request<OrgBranch>('PATCH', `organizations/${enc(id)}/branches/${enc(branchId)}`, {
        body: input,
      })
    ).data;
  },
  async updateLoginId(id: string, input: { loginId: string; reason?: string }) {
    return (
      await request<OrganizationSummary>('PATCH', `organizations/${enc(id)}/login-id`, {
        body: input,
      })
    ).data;
  },
  async resetPassword(
    id: string,
    input: { password: string; revokeSessions: boolean; reason?: string },
  ) {
    return (
      await request<{ passwordReset: true; sessionsRevoked: number }>(
        'POST',
        `organizations/${enc(id)}/password`,
        { body: input },
      )
    ).data;
  },
  async setStatus(id: string, action: 'suspend' | 'reactivate', reason?: string) {
    return (
      await request<OrganizationSummary>('POST', `organizations/${enc(id)}/${action}`, {
        body: { reason },
      })
    ).data;
  },
  async issueActivationToken(id: string) {
    return (
      await request<{ activationToken: string; expiresInSeconds: number }>(
        'POST',
        `organizations/${enc(id)}/activation-token`,
      )
    ).data;
  },
  async recoverOwner(
    id: string,
    input: {
      newOwnerMemberId?: string;
      ownerPhone?: string;
      reason: string;
      verificationReference: string;
    },
  ) {
    return (
      await request<{ ownerMemberId: string; sessionsRevoked: number }>(
        'POST',
        `organizations/${enc(id)}/owner-recovery`,
        { body: input },
      )
    ).data;
  },
  /**
   * Ranked technician search. Empty `q` browses every approved technician A→Z;
   * with a query, name / phone / city / PIN matches are ranked (typo tolerant).
   */
  async searchTechnicians(
    params: {
      q?: string;
      cursor?: string | null;
      limit?: number;
      organizationId?: string;
      mode?: WorkforceMode;
    },
    signal?: AbortSignal,
  ): Promise<CursorPage<TechnicianCandidate>> {
    const q = new URLSearchParams();
    if (params.q?.trim()) q.set('q', params.q.trim());
    if (params.cursor) q.set('cursor', params.cursor);
    if (params.limit) q.set('limit', String(params.limit));
    if (params.organizationId) q.set('organizationId', params.organizationId);
    if (params.mode) q.set('mode', params.mode);
    const r = await request<TechnicianCandidate[]>('GET', `technicians/search?${q}`, { signal });
    const meta = (r.meta ?? {}) as unknown as Partial<CursorMeta>;
    return {
      items: r.data ?? [],
      meta: { nextCursor: meta.nextCursor ?? null, limit: meta.limit ?? 20 },
    };
  },
  async assignTechnicians(
    id: string,
    input: {
      technicianIds: string[];
      pinCodes?: string[];
      switchToJobBased?: boolean;
      reason?: string;
    },
  ) {
    return (
      await request<AssignTechniciansResult>('POST', `organizations/${enc(id)}/technicians`, {
        body: input,
      })
    ).data;
  },
  async unassignTechnician(
    id: string,
    technicianId: string,
    opts: { reason?: string; releaseToTaskBased?: boolean } = {},
  ) {
    const q = new URLSearchParams();
    if (opts.reason?.trim()) q.set('reason', opts.reason.trim());
    if (opts.releaseToTaskBased) q.set('release', 'true');
    return (
      await request<{ removed: true; releasedToTaskBased: boolean }>(
        'DELETE',
        `organizations/${enc(id)}/technicians/${enc(technicianId)}?${q}`,
      )
    ).data;
  },
  async setWorkforceMode(technicianId: string, mode: 'TASK_BASED' | 'JOB_BASED', reason: string) {
    return (
      await request<unknown>('PUT', `technicians/${enc(technicianId)}/workforce-mode`, {
        body: { mode, reason },
      })
    ).data;
  },
  async listRecoveryRequests(
    params: { status?: string; page?: number; limit?: number },
    signal?: AbortSignal,
  ): Promise<Paged<RecoveryRequest>> {
    const q = new URLSearchParams();
    if (params.status && params.status !== 'ALL') q.set('status', params.status);
    if (params.page) q.set('page', String(params.page));
    if (params.limit) q.set('limit', String(params.limit));
    const r = await request<RecoveryRequest[]>('GET', `recovery-requests?${q}`, { signal });
    return {
      items: r.data ?? [],
      meta: r.meta ?? { page: 1, limit: 20, total: r.data?.length ?? 0 },
    };
  },
  async resolveRecoveryRequest(
    requestId: string,
    input: { status: 'RESOLVED' | 'DISMISSED'; note: string },
  ) {
    return (
      await request<{ id: string; status: string }>(
        'POST',
        `recovery-requests/${enc(requestId)}/resolve`,
        { body: input },
      )
    ).data;
  },
  async workOrderOverview(organizationId?: string, signal?: AbortSignal) {
    const q = new URLSearchParams();
    if (organizationId) q.set('organizationId', organizationId);
    return (await request<WorkOrderOverview>('GET', `work-orders/overview?${q}`, { signal })).data;
  },
  async listWorkOrders(
    params: WorkOrderFilter & { cursor?: string | null; limit?: number },
    signal?: AbortSignal,
  ): Promise<CursorPage<WorkOrderRow>> {
    const q = new URLSearchParams();
    if (params.organizationId) q.set('organizationId', params.organizationId);
    if (params.branchId) q.set('branchId', params.branchId);
    if (params.status && params.status !== 'ALL') q.set('status', params.status);
    if (params.warranty) q.set('warranty', 'true');
    if (params.search?.trim()) q.set('search', params.search.trim().slice(0, 100));
    if (params.cursor) q.set('cursor', params.cursor);
    q.set('limit', String(params.limit ?? 25));
    const r = await request<{ items: WorkOrderRow[]; nextCursor: string | null; total: number | null }>(
      'GET',
      `work-orders?${q}`,
      { signal },
    );
    return {
      items: r.data?.items ?? [],
      meta: {
        nextCursor: r.data?.nextCursor ?? null,
        limit: params.limit ?? 25,
        ...(typeof r.data?.total === 'number' ? { total: r.data.total } : {}),
      },
    };
  },
  async getWorkOrder(id: string, signal?: AbortSignal) {
    return (await request<WorkOrderDetail>('GET', `work-orders/${enc(id)}`, { signal })).data;
  },
  async getWorkOrderAudit(id: string, signal?: AbortSignal) {
    return (await request<WarrantyAuditResponse>('GET', `work-orders/${enc(id)}/previous-audit`, { signal })).data;
  },
  async workOrderAction(
    id: string,
    action: 'hold' | 'resume' | 'cancel',
    input: { reason: string; expectedVersion?: number },
  ) {
    return (await request<WorkOrderDetail>('POST', `work-orders/${enc(id)}/${action}`, { body: input })).data;
  },
  async setWorkOrderUrgency(id: string, input: { urgency: WorkOrderUrgency; expectedVersion?: number }) {
    return (await request<WorkOrderDetail>('POST', `work-orders/${enc(id)}/urgency`, { body: input })).data;
  },
  /** Confirm a part for billing, or reject it with a reason (the technician is told). */
  async decideWorkOrderPart(
    id: string,
    partId: string,
    input: { decision: 'CONFIRM' | 'REJECT'; reason?: string },
  ): Promise<WorkOrderDetail> {
    return (
      await request<WorkOrderDetail>('POST', `work-orders/${enc(id)}/parts/${enc(partId)}/decision`, { body: input })
    ).data;
  },
  async addWorkOrderNote(id: string, input: { note: string; internal: boolean }) {
    return (await request<WorkOrderDetail>('POST', `work-orders/${enc(id)}/notes`, { body: input })).data;
  },
  async workOrderCandidates(id: string, signal?: AbortSignal) {
    return (await request<WorkOrderCandidates>('GET', `work-orders/${enc(id)}/candidates`, { signal })).data;
  },
  async assignWorkOrder(id: string, input: { technicianId: string; reason: string; expectedVersion?: number }) {
    return (await request<WorkOrderDetail>('POST', `work-orders/${enc(id)}/assign`, { body: input })).data;
  },

  // ── B2B Billing & Official Invoices ─────────────────────────────────────
  async billingOverview(organizationId?: string, signal?: AbortSignal) {
    const q = new URLSearchParams();
    if (organizationId) q.set('organizationId', organizationId);
    const qs = q.toString();
    return (
      await request<BillingOverviewResponse>('GET', `billing/overview${qs ? `?${qs}` : ''}`, {
        signal,
      })
    ).data;
  },
  async billingQueue(
    params: {
      organizationId?: string;
      branchId?: string;
      stage?: 'ALL' | 'BILL_PENDING' | 'DISPUTED' | 'ACCEPTED' | 'IN_PROGRESS' | 'ISSUED';
      search?: string;
      cursor?: string | null;
      limit?: number;
    } = {},
    signal?: AbortSignal,
  ): Promise<CursorPage<BillingQueueItem>> {
    const q = new URLSearchParams();
    if (params.organizationId) q.set('organizationId', params.organizationId);
    if (params.branchId) q.set('branchId', params.branchId);
    if (params.stage) q.set('stage', params.stage);
    if (params.search?.trim()) q.set('search', params.search.trim());
    if (params.cursor) q.set('cursor', params.cursor);
    if (params.limit) q.set('limit', String(params.limit));
    const r = await request<BillingQueueItem[]>('GET', `billing/queue?${q}`, { signal });
    const meta = (r.meta ?? {}) as unknown as Partial<CursorMeta>;
    return {
      items: r.data ?? [],
      meta: { nextCursor: meta.nextCursor ?? null, limit: meta.limit ?? 25 },
    };
  },
  async prepareWorkOrderBill(workOrderId: string, signal?: AbortSignal) {
    return (
      await request<BillingPrepareResponse>(
        'GET',
        `billing/work-orders/${enc(workOrderId)}/prepare`,
        { signal },
      )
    ).data;
  },
  async issueWorkOrderBill(workOrderId: string, input: IssueB2bInvoiceInput) {
    return (
      await request<B2bAdminInvoice>('POST', `billing/work-orders/${enc(workOrderId)}/issue`, {
        body: input,
      })
    ).data;
  },
  async getBillingInvoice(invoiceId: string, signal?: AbortSignal) {
    return (await request<B2bAdminInvoice>('GET', `billing/invoices/${enc(invoiceId)}`, { signal })).data;
  },
  async settleBillingInvoice(
    invoiceId: string,
    input: { reference?: string; settledAt?: string },
  ) {
    return (
      await request<B2bAdminInvoice>('POST', `billing/invoices/${enc(invoiceId)}/settle`, {
        body: input,
      })
    ).data;
  },
  async reissueBillingInvoice(
    invoiceId: string,
    input: Omit<IssueB2bInvoiceInput, 'confirmPendingParts' | 'pendingPartDecisions'> & {
      reissueNote?: string;
    },
  ) {
    return (
      await request<B2bAdminInvoice>('POST', `billing/invoices/${enc(invoiceId)}/reissue`, {
        body: input,
      })
    ).data;
  },
  invoicePdfUrl(invoiceId: string): string {
    return `/api/b2b/invoices/${enc(invoiceId)}/pdf`;
  },

  // ── Job-Based Technician Attendance ─────────────────────────────────────
  async attendanceDaily(
    params: {
      date?: string;
      search?: string;
      status?: string;
      organizationId?: string;
      city?: string;
    } = {},
    signal?: AbortSignal,
  ) {
    const q = new URLSearchParams();
    if (params.date) q.set('date', params.date);
    if (params.search?.trim()) q.set('search', params.search.trim());
    if (params.status && params.status !== 'ALL') q.set('status', params.status);
    if (params.organizationId) q.set('organizationId', params.organizationId);
    if (params.city) q.set('city', params.city);
    const qs = q.toString();
    return (
      await request<AttendanceDailyResponse>(
        'GET',
        `attendance/daily${qs ? `?${qs}` : ''}`,
        { signal },
      )
    ).data;
  },
  async markAttendance(input: MarkAttendanceInput) {
    return (
      await request<AttendanceRecord & { technicianId: string; date: string }>(
        'PUT',
        'attendance/mark',
        { body: input },
      )
    ).data;
  },
  async clearAttendance(technicianId: string, date: string) {
    const q = new URLSearchParams({ technicianId, date });
    return (
      await request<{ cleared: boolean; technicianId: string; date: string }>(
        'DELETE',
        `attendance/mark?${q}`,
      )
    ).data;
  },
  async bulkMarkAttendance(input: BulkMarkAttendanceInput) {
    return (
      await request<BulkMarkAttendanceResult>('POST', 'attendance/bulk-mark', {
        body: input,
      })
    ).data;
  },
  async attendanceOverview(
    params: { month?: string; organizationId?: string; city?: string } = {},
    signal?: AbortSignal,
  ) {
    const q = new URLSearchParams();
    if (params.month) q.set('month', params.month);
    if (params.organizationId) q.set('organizationId', params.organizationId);
    if (params.city) q.set('city', params.city);
    const qs = q.toString();
    return (
      await request<AttendanceOverviewResponse>(
        'GET',
        `attendance/overview${qs ? `?${qs}` : ''}`,
        { signal },
      )
    ).data;
  },
  async attendanceTechnicianStats(
    technicianId: string,
    month?: string,
    signal?: AbortSignal,
  ) {
    const q = new URLSearchParams();
    if (month) q.set('month', month);
    const qs = q.toString();
    return (
      await request<AttendanceTechnicianStatsResponse>(
        'GET',
        `attendance/technicians/${enc(technicianId)}/stats${qs ? `?${qs}` : ''}`,
        { signal },
      )
    ).data;
  },
  async attendanceLeaveRequests(status?: string, signal?: AbortSignal) {
    const q = new URLSearchParams();
    if (status) q.set('status', status);
    const qs = q.toString();
    return (
      await request<AdminLeaveRequestsResponse>(
        'GET',
        `attendance/leave-requests${qs ? `?${qs}` : ''}`,
        { signal },
      )
    ).data;
  },
  async reviewLeaveRequest(
    id: string,
    body: { decision: 'APPROVE' | 'REJECT'; adminNote?: string },
  ) {
    return (
      await request<{
        id: string;
        status: LeaveRequestStatus;
        startDate: string;
        endDate: string;
        materializedDays: number;
      }>('POST', `attendance/leave-requests/${enc(id)}/review`, { body })
    ).data;
  },
};

// ── Cache keys & invalidation ─────────────────────────────────────────────

export const b2bKeys = {
  all: 'b2b:',
  organizations: (page: number, limit: number, search: string) =>
    `b2b:organizations:p=${page}:l=${limit}:q=${search.trim().toLowerCase()}`,
  organization: (id: string) => `b2b:organization:${id}`,
  members: (id: string) => `b2b:members:${id}`,
  branchRequests: (status: string, page: number) => `b2b:branch-requests:${status}:p=${page}`,
  recovery: (status: string, page: number) => `b2b:recovery:${status}:p=${page}`,
  workOrderOverview: (orgId: string) => `b2b:wo-overview:${orgId || 'all'}`,
  workOrder: (id: string) => `b2b:wo:${id}`,
  workOrderAudit: (id: string) => `b2b:wo-audit:${id}`,
  billingOverview: (orgId: string) => `b2b:billing-overview:${orgId || 'all'}`,
  billingPrepare: (workOrderId: string) => `b2b:billing-prepare:${workOrderId}`,
  billingInvoice: (invoiceId: string) => `b2b:billing-invoice:${invoiceId}`,
  attendanceDaily: (date: string, orgId: string, city: string, status: string, search: string) =>
    `b2b:att-daily:d=${date}:o=${orgId}:c=${city}:st=${status}:q=${search.trim().toLowerCase()}`,
  attendanceOverview: (month: string, orgId: string, city: string) =>
    `b2b:att-overview:m=${month}:o=${orgId}:c=${city}`,
  attendanceTechStats: (technicianId: string, month: string) =>
    `b2b:att-tech:${technicianId}:m=${month}`,
  attendanceLeaves: (status: string) => `b2b:att-leaves:${status}`,
};

export function invalidateAttendance(technicianId?: string) {
  queryClient.invalidateQueriesByPrefix('b2b:att-daily:');
  queryClient.invalidateQueriesByPrefix('b2b:att-overview:');
  queryClient.invalidateQueriesByPrefix('b2b:att-leaves:');
  if (technicianId) {
    queryClient.invalidateQueriesByPrefix(`b2b:att-tech:${technicianId}:`);
  } else {
    queryClient.invalidateQueriesByPrefix('b2b:att-tech:');
  }
}

/** After a service-request change: refresh counts and that request. */
export function invalidateWorkOrders(id?: string) {
  queryClient.invalidateQueriesByPrefix('b2b:wo-overview:');
  queryClient.invalidateQueriesByPrefix('b2b:billing-overview:');
  if (id) {
    queryClient.invalidateQuery(b2bKeys.workOrder(id));
    queryClient.invalidateQuery(b2bKeys.billingPrepare(id));
  }
}

export function invalidateBilling(workOrderId?: string, invoiceId?: string) {
  queryClient.invalidateQueriesByPrefix('b2b:billing-overview:');
  queryClient.invalidateQueriesByPrefix('b2b:wo-overview:');
  if (workOrderId) {
    queryClient.invalidateQuery(b2bKeys.workOrder(workOrderId));
    queryClient.invalidateQuery(b2bKeys.billingPrepare(workOrderId));
  }
  if (invoiceId) {
    queryClient.invalidateQuery(b2bKeys.billingInvoice(invoiceId));
  }
}

/** After any write: drop list caches (next visit refetches) and the org's own entries. */
export function invalidateB2b(orgId?: string) {
  queryClient.invalidateQueriesByPrefix('b2b:organizations:');
  queryClient.invalidateQueriesByPrefix('b2b:recovery:');
  queryClient.invalidateQueriesByPrefix('b2b:branch-requests:');
  if (orgId) {
    queryClient.invalidateQuery(b2bKeys.organization(orgId));
    queryClient.invalidateQueriesByPrefix(b2bKeys.members(orgId));
  }
}

// ── Hooks ───────────────────────────────────────────────────────────────

export interface AdminQueryState<T> {
  data: T | undefined;
  error: Error | null;
  /** First load with nothing cached. */
  loading: boolean;
  /** Any network activity (including background revalidation). */
  refreshing: boolean;
  refetch: () => Promise<void>;
}

/**
 * Read hook over the shared queryClient: cached data renders immediately,
 * stale data revalidates in the background, identical requests are
 * de-duplicated across components, and unmounting aborts the request.
 * Pass `key = null` to skip.
 */
export function useAdminQuery<T>(
  key: string | null,
  fetcher: (signal?: AbortSignal) => Promise<T>,
  options: { staleTime?: number } = {},
): AdminQueryState<T> {
  const staleTime = options.staleTime ?? 30_000;
  const fetcherRef = useRef(fetcher);
  useEffect(() => {
    fetcherRef.current = fetcher;
  });

  // Data is kept per key so switching keys never shows another key's result.
  const [entry, setEntry] = useState<{ key: string | null; data: T | undefined }>(() => ({
    key,
    data: key ? queryClient.getQueryData<T>(key) : undefined,
  }));
  const data =
    entry.key === key ? entry.data : key ? queryClient.getQueryData<T>(key) : undefined;
  const [error, setError] = useState<Error | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const run = useCallback(
    async (force: boolean, signal?: AbortSignal) => {
      if (!key || signal?.aborted) return;
      setRefreshing(true);
      setError(null);
      try {
        const next = await queryClient.fetchQuery<T>(key, (s) => fetcherRef.current(s), {
          staleTime,
          forceRefresh: force,
          signal,
        });
        if (!signal?.aborted) setEntry({ key, data: next });
      } catch (err) {
        if ((err as Error)?.name === 'AbortError' || signal?.aborted) return;
        setError(err instanceof Error ? err : new Error('Request failed.'));
      } finally {
        if (!signal?.aborted) setRefreshing(false);
      }
    },
    [key, staleTime],
  );

  useEffect(() => {
    if (!key) return;
    const unsubscribe = queryClient.subscribe<T>(key, (next) => setEntry({ key, data: next }));
    const controller = new AbortController();
    // Start after the effect commits (state updates belong to the async callback).
    void Promise.resolve().then(() => run(false, controller.signal));
    return () => {
      unsubscribe();
      controller.abort();
    };
  }, [key, run]);

  return {
    data,
    error,
    loading: Boolean(key) && data === undefined && !error,
    refreshing,
    refetch: () => run(true),
  };
}

/** Write hook: tracks pending/error and runs invalidation after success. */
export function useAdminMutation<A extends unknown[], R>(
  fn: (...args: A) => Promise<R>,
  opts: { onSuccess?: (result: R) => void | Promise<void> } = {},
) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<AdminApiError | Error | null>(null);
  const fnRef = useRef(fn);
  const optsRef = useRef(opts);
  useEffect(() => {
    fnRef.current = fn;
    optsRef.current = opts;
  });

  const mutate = useCallback(async (...args: A): Promise<R | undefined> => {
    setPending(true);
    setError(null);
    try {
      const result = await fnRef.current(...args);
      await optsRef.current.onSuccess?.(result);
      return result;
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Request failed.'));
      return undefined;
    } finally {
      setPending(false);
    }
  }, []);

  return { mutate, pending, error, reset: () => setError(null) };
}

// ── Infinite lists ───────────────────────────────────────────────────────

export interface InfiniteListState<T> {
  items: T[];
  /** First page in flight (nothing to show yet for this query). */
  loading: boolean;
  /** A further page in flight. */
  loadingMore: boolean;
  error: Error | null;
  hasMore: boolean;
  loadMore: () => void;
  reload: () => void;
}

/**
 * Cursor-paged list that fetches in batches as the user scrolls.
 * Changing `deps` (e.g. the search text) starts over; responses from an older
 * query are dropped, so fast typing never shows stale results.
 */
export function useInfiniteList<T extends { id: string }, P extends CursorPage<T> = CursorPage<T>>(
  fetchPage: (cursor: string | null, signal: AbortSignal) => Promise<P>,
  deps: ReadonlyArray<unknown>,
  options: { enabled?: boolean; onFirstPage?: (page: P) => void } = {},
): InfiniteListState<T> {
  const enabled = options.enabled ?? true;
  const fetchRef = useRef(fetchPage);
  const onFirstRef = useRef(options.onFirstPage);
  useEffect(() => {
    fetchRef.current = fetchPage;
    onFirstRef.current = options.onFirstPage;
  });

  const depsKey = JSON.stringify(deps);
  const [state, setState] = useState<{
    key: string;
    items: T[];
    cursor: string | null;
    done: boolean;
    pending: boolean;
    error: Error | null;
  }>({ key: '', items: [], cursor: null, done: false, pending: false, error: null });
  const [reloadTick, setReloadTick] = useState(0);
  const generation = useRef(0);
  const inFlight = useRef<AbortController | null>(null);
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  });

  const loadPage = useCallback(
    (queryKey: string, cursor: string | null, gen: number) => {
      inFlight.current?.abort();
      const controller = new AbortController();
      inFlight.current = controller;
      setState((s) =>
        s.key === queryKey
          ? { ...s, pending: true, error: null }
          : { key: queryKey, items: [], cursor: null, done: false, pending: true, error: null },
      );
      fetchRef
        .current(cursor, controller.signal)
        .then((page) => {
          if (gen !== generation.current || controller.signal.aborted) return;
          if (cursor === null) onFirstRef.current?.(page);
          setState((s) => {
            const base = cursor === null ? [] : s.items;
            const seen = new Set(base.map((i) => i.id));
            return {
              key: queryKey,
              items: [...base, ...page.items.filter((i) => !seen.has(i.id))],
              cursor: page.meta.nextCursor,
              done: !page.meta.nextCursor,
              pending: false,
              error: null,
            };
          });
        })
        .catch((err: unknown) => {
          if (gen !== generation.current || (err as Error)?.name === 'AbortError') return;
          setState((s) => ({
            ...s,
            pending: false,
            error: err instanceof Error ? err : new Error('Request failed.'),
          }));
        });
    },
    [],
  );

  // New query (or reload): bump the generation and fetch the first batch.
  useEffect(() => {
    if (!enabled) return;
    const gen = ++generation.current;
    void Promise.resolve().then(() => {
      if (gen === generation.current) loadPage(depsKey, null, gen);
    });
    return () => {
      inFlight.current?.abort();
    };
  }, [depsKey, reloadTick, enabled, loadPage]);

  const isCurrent = state.key === depsKey;

  const loadMore = useCallback(() => {
    const s = stateRef.current;
    if (s.pending || s.done || s.error || !s.cursor || !s.key) return;
    loadPage(s.key, s.cursor, generation.current);
  }, [loadPage]);

  return {
    items: isCurrent ? state.items : [],
    loading: enabled && (!isCurrent || (state.pending && state.items.length === 0)),
    loadingMore: isCurrent && state.pending && state.items.length > 0,
    error: isCurrent ? state.error : null,
    hasMore: isCurrent ? !state.done : true,
    loadMore,
    reload: () => setReloadTick((t) => t + 1),
  };
}
