export type CategoryPlacement = 'QUICK_SERVICE' | 'APPLIANCE' | 'CLEANING' | 'NONE';

export interface CatalogCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  icon: string | null;
  image: string | null;
  imageKey?: string | null;
  bgColor?: string | null;
  iconBg?: string | null;
  iconColor?: string | null;
  placement: CategoryPlacement;
  displayOrder: number;
  isActive: boolean;
  version: number;
  parentId: string | null;
  effectiveIsActive?: boolean;
  blockedReason?: string | null;
  activeServiceCount?: number;
  createdAt?: string;
  updatedAt?: string;
  _count?: {
    Service: number;
    subCategories: number;
    children?: number;
  };
}

export interface CatalogSubCategory {
  id: string;
  categoryId: string;
  name: string;
  slug: string;
  description: string | null;
  image: string | null;
  imageKey?: string | null;
  icon?: string | null;
  iconBg?: string | null;
  iconColor?: string | null;
  bgColor?: string | null;
  vertical?: string | null;
  displayOrder: number;
  isActive: boolean;
  version: number;
  parentId: string | null;
  effectiveIsActive?: boolean;
  blockedReason?: string | null;
  category?: {
    id: string;
    name: string;
    slug: string;
    isActive: boolean;
    parentId?: string | null;
  };
  _count?: {
    services: number;
  };
}

export interface ServiceVariantSummary {
  id: string;
  title: string;
  price: number;
  discountPrice: number | null;
  duration: string;
  isActive: boolean;
}

export interface CatalogServiceItem {
  id: string;
  categoryId: string;
  subCategoryId: string | null;
  parentId: string | null;
  title: string;
  description: string;
  price: number;
  discountPrice: number | null;
  effectivePrice: number;
  discountPercent: number | null;
  duration: string;
  image: string | null;
  imageKey?: string | null;
  features?: string[];
  rating: number;
  reviewCount: number;
  bookingCount: number;
  childCount: number;
  activeBookingCount?: number;
  activeB2bWorkOrderCount?: number;
  isActive: boolean;
  effectiveIsActive: boolean;
  blockedReasons: string[];
  isPopular: boolean;
  tag: string | null;
  tagBg?: string | null;
  tagColor?: string | null;
  iconBg?: string | null;
  iconColor?: string | null;
  svgType?: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
  Category?: {
    id: string;
    name: string;
    slug: string;
    isActive: boolean;
    parentId?: string | null;
  };
  subCategory?: {
    id: string;
    name: string;
    slug: string;
    isActive: boolean;
    categoryId?: string;
    parentId?: string | null;
  } | null;
  parent?: {
    id: string;
    title: string;
    isActive: boolean;
    categoryId?: string;
  } | null;
  subServices?: ServiceVariantSummary[];
}

export interface ServicesSummary {
  total: number;
  active: number;
  inactive: number;
  effectivelyUnavailable: number;
  popular: number;
}

export interface ServicesListResponse {
  items: CatalogServiceItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  summary: ServicesSummary;
}

export interface ServiceAuditEntry {
  id: string;
  action: string;
  resourceType: string;
  resourceId: string | null;
  details: {
    changedFields?: string[];
    before?: Record<string, unknown>;
    after?: Record<string, unknown>;
    reason?: string | null;
    version?: number;
    requestId?: string;
    descendantCount?: number;
    [key: string]: unknown;
  } | null;
  status: string;
  createdAt: string;
  user?: {
    id: string;
    name: string | null;
    phone: string;
    email: string | null;
    role: string;
  } | null;
}

export type AvailabilityFilter = 'all' | 'live' | 'paused' | 'blocked';
export type PopularFilter = 'all' | 'popular' | 'standard';
export type SortByOption = 'updatedAt' | 'price' | 'title' | 'createdAt';
export type SortOrderOption = 'asc' | 'desc';

export interface ServiceFilterState {
  categoryId: string;
  subCategoryId: string;
  availability: AvailabilityFilter;
  popular: PopularFilter;
  search: string;
  sortBy: SortByOption;
  sortOrder: SortOrderOption;
  page: number;
  limit: number;
}

export interface ServiceEditorDraft {
  categoryId: string;
  subCategoryId: string;
  parentId: string;
  title: string;
  description: string;
  priceInput: string;
  discountPriceInput: string;
  duration: string;
  features: string[];
  isActive: boolean;
  isPopular: boolean;
  image: string | null;
  imageKey: string | null;
  tag: string;
  tagBg: string;
  tagColor: string;
  iconBg: string;
  iconColor: string;
  svgType: string;
  reason: string;
}

const INR_FORMATTER = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
  minimumFractionDigits: 0,
});

export function formatInr(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) {
    return '₹0';
  }
  return INR_FORMATTER.format(amount);
}

/**
 * Resolves a stored image reference (absolute URL, /api/v1/catalog-media/..., or /images/...)
 * so thumbnails render reliably inside the Admin browser.
 */
export function resolvePreviewImageUrl(image: string | null | undefined): string | null {
  if (!image || typeof image !== 'string') return null;
  const trimmed = image.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
    return trimmed;
  }
  const apiBase = (process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:3000/api/v1').replace(/\/+$/, '');
  const apiOrigin = apiBase.replace(/\/api\/v\d+$/i, '');
  if (trimmed.startsWith('/api/')) {
    return `${apiOrigin}${trimmed}`;
  }
  if (trimmed.startsWith('/images/')) {
    return `${apiOrigin}${trimmed}`;
  }
  if (trimmed.startsWith('catalog/')) {
    return `${apiBase}/catalog-media/${trimmed}`;
  }
  return trimmed;
}

export function computeDraftPricing(priceInput: string, discountInput: string): {
  priceValid: boolean;
  discountValid: boolean;
  priceNum: number | null;
  discountNum: number | null;
  effectivePrice: number | null;
  discountPercent: number | null;
  errors: { price?: string; discountPrice?: string };
} {
  const errors: { price?: string; discountPrice?: string } = {};
  const trimmedPrice = priceInput.trim();
  let priceNum: number | null = null;
  if (trimmedPrice === '') {
    errors.price = 'Base price is required.';
  } else {
    const parsed = Number(trimmedPrice);
    if (!Number.isFinite(parsed) || parsed < 0) {
      errors.price = 'Enter a valid non-negative price.';
    } else if (Math.abs(parsed * 100 - Math.round(parsed * 100)) > 1e-6) {
      errors.price = 'Use at most 2 decimal places.';
    } else {
      priceNum = Math.round(parsed * 100) / 100;
    }
  }

  const trimmedDiscount = discountInput.trim();
  let discountNum: number | null = null;
  if (trimmedDiscount !== '') {
    const parsed = Number(trimmedDiscount);
    if (!Number.isFinite(parsed) || parsed < 0) {
      errors.discountPrice = 'Enter a valid non-negative discounted price.';
    } else if (Math.abs(parsed * 100 - Math.round(parsed * 100)) > 1e-6) {
      errors.discountPrice = 'Use at most 2 decimal places.';
    } else if (priceNum !== null && parsed > priceNum) {
      errors.discountPrice = 'Discounted price cannot exceed base price.';
    } else {
      discountNum = Math.round(parsed * 100) / 100;
    }
  }

  const effectivePrice =
    discountNum !== null ? discountNum : priceNum !== null ? priceNum : null;
  const discountPercent =
    priceNum !== null && priceNum > 0 && discountNum !== null && discountNum < priceNum
      ? Math.round(((priceNum - discountNum) / priceNum) * 100)
      : null;

  return {
    priceValid: !errors.price,
    discountValid: !errors.discountPrice,
    priceNum,
    discountNum,
    effectivePrice,
    discountPercent,
    errors,
  };
}
