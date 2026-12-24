export type CouponType = 'PERCENTAGE' | 'FLAT';
export type CouponStatus = 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'EXPIRED' | 'ARCHIVED';
export type CouponScope =
  | 'ALL_SERVICES'
  | 'SPECIFIC_CATEGORIES'
  | 'SPECIFIC_SUBCATEGORIES'
  | 'SPECIFIC_SERVICES';
export type CouponVisibility = 'PUBLIC' | 'PRIVATE';
export type CouponRedemptionStatus = 'REDEEMED' | 'RELEASED';

export interface AdminOffer {
  id: string;
  code: string;
  title: string;
  description: string | null;
  badgeLabel: string | null;
  offerLabel: string;
  type: CouponType;
  value: number;
  maxDiscountAmount: number | null;
  minOrderAmount: number;
  maxOrderAmount: number | null;
  perUserLimit: number;
  totalUsageLimit: number | null;
  usedCount: number;
  firstBookingOnly: boolean;
  restoreOnCancel: boolean;
  excludeAlreadyDiscounted: boolean;
  scope: CouponScope;
  applicableCategoryIds: string[];
  applicableSubCategoryIds: string[];
  applicableServiceIds: string[];
  applicableCities: string[];
  visibility: CouponVisibility;
  status: CouponStatus;
  effectiveStatus: CouponStatus;
  startsAt: string;
  expiresAt: string | null;
  displayOrder: number;
  version: number;
  totalDiscountGiven: number;
  createdAt: string;
  updatedAt: string;
}

export interface OffersSummary {
  totalOffers: number;
  activeOffers: number;
  totalRedemptions: number;
  totalDiscountGiven: number;
}

export interface OffersListResponse {
  items: AdminOffer[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
  summary: OffersSummary;
}

export interface OfferRedemption {
  id: string;
  bookingId: string;
  bookingNumber: string;
  userName: string;
  userPhone: string;
  status: CouponRedemptionStatus;
  eligibleSubtotal: number;
  discountAmount: number;
  taxBeforeCoupon: number;
  taxAfterCoupon: number;
  finalTotalAmount: number;
  redeemedAt: string;
  releasedAt: string | null;
  releaseReason: string | null;
}

export interface OfferRedemptionsResponse {
  items: OfferRedemption[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface SimpleCatalogOption {
  id: string;
  name?: string;
  title?: string;
  categoryId?: string;
  subCategoryId?: string | null;
  price?: number;
}

export function formatINR(value: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: value % 1 === 0 ? 0 : 2,
  }).format(value || 0);
}

export function formatDateShort(iso: string | null): string {
  if (!iso) return 'No expiry';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function toLocalDateTimeInput(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
