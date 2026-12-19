'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { queryClient } from '@/lib/query-client';
import type {
  AvailabilityFilter,
  CatalogCategory,
  CatalogServiceItem,
  CatalogSubCategory,
  PopularFilter,
  ServiceFilterState,
  ServicesListResponse,
  SortByOption,
  SortOrderOption,
} from '../types';

const DEFAULT_LIMIT = 25;
const CATEGORIES_KEY = 'catalog:v2:categories';
const ALL_SUBCATEGORIES_KEY = 'catalog:v2:subcategories:ALL';

function buildServicesCacheKey(f: ServiceFilterState): string {
  return `catalog:v2:services:${f.categoryId}:${f.subCategoryId}:${f.availability}:${f.popular}:${f.sortBy}:${f.sortOrder}:${f.page}:${f.limit}:${f.search.trim().toLowerCase()}`;
}

function parseFiltersFromParams(sp: URLSearchParams | null): ServiceFilterState {
  const availabilityRaw = sp?.get('availability') || 'all';
  const availability: AvailabilityFilter = ['all', 'live', 'paused', 'blocked'].includes(
    availabilityRaw,
  )
    ? (availabilityRaw as AvailabilityFilter)
    : 'all';

  const popularRaw = sp?.get('popular') || 'all';
  const popular: PopularFilter = ['all', 'popular', 'standard'].includes(popularRaw)
    ? (popularRaw as PopularFilter)
    : 'all';

  const sortByRaw = sp?.get('sortBy') || 'updatedAt';
  const sortBy: SortByOption = ['updatedAt', 'price', 'title', 'createdAt'].includes(sortByRaw)
    ? (sortByRaw as SortByOption)
    : 'updatedAt';

  const sortOrderRaw = sp?.get('sortOrder') || (sortBy === 'title' || sortBy === 'price' ? 'asc' : 'desc');
  const sortOrder: SortOrderOption = sortOrderRaw === 'asc' ? 'asc' : 'desc';

  const pageParsed = Number.parseInt(sp?.get('page') || '1', 10);
  const limitParsed = Number.parseInt(sp?.get('limit') || String(DEFAULT_LIMIT), 10);

  return {
    categoryId: sp?.get('categoryId') || 'ALL',
    subCategoryId: sp?.get('subCategoryId') || 'ALL',
    availability,
    popular,
    search: sp?.get('search') || '',
    sortBy,
    sortOrder,
    page: Number.isFinite(pageParsed) && pageParsed > 0 ? pageParsed : 1,
    limit: [15, 25, 50, 100].includes(limitParsed) ? limitParsed : DEFAULT_LIMIT,
  };
}

export function useServiceCatalogue() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const filters = useMemo(() => parseFiltersFromParams(searchParams), [searchParams]);
  const [searchInput, setSearchInput] = useState(filters.search);
  const [prevUrlSearch, setPrevUrlSearch] = useState(filters.search);
  const latestRequestSeq = useRef(0);
  const listKey = useMemo(() => buildServicesCacheKey(filters), [filters]);

  // Keep local input aligned when URL search changes externally (e.g. Back/Forward or Clear)
  if (filters.search !== prevUrlSearch) {
    setPrevUrlSearch(filters.search);
    setSearchInput(filters.search);
  }

  const [categories, setCategories] = useState<CatalogCategory[]>(() => {
    const c = queryClient.getQueryData<CatalogCategory[]>(CATEGORIES_KEY);
    return Array.isArray(c) ? c : [];
  });

  const [subCategories, setSubCategories] = useState<CatalogSubCategory[]>(() => {
    const sc = queryClient.getQueryData<CatalogSubCategory[]>(ALL_SUBCATEGORIES_KEY);
    return Array.isArray(sc) ? sc : [];
  });

  const [servicesResponse, setServicesResponse] = useState<ServicesListResponse>(() => {
    const cached = queryClient.getQueryData<ServicesListResponse>(listKey);
    return (
      cached ?? {
        items: [],
        total: 0,
        page: filters.page,
        limit: filters.limit,
        totalPages: 1,
        summary: {
          total: 0,
          active: 0,
          inactive: 0,
          effectivelyUnavailable: 0,
          popular: 0,
        },
      }
    );
  });

  const [loading, setLoading] = useState<boolean>(() => !queryClient.getQueryData(listKey));
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const updateFilters = useCallback(
    (patch: Partial<ServiceFilterState>) => {
      const next: ServiceFilterState = { ...filters, ...patch };
      // Reset page to 1 when filter dimensions change (unless caller explicitly set page)
      const resetPage =
        patch.page === undefined &&
        (patch.categoryId !== undefined ||
          patch.subCategoryId !== undefined ||
          patch.availability !== undefined ||
          patch.popular !== undefined ||
          patch.search !== undefined ||
          patch.sortBy !== undefined ||
          patch.sortOrder !== undefined ||
          patch.limit !== undefined);
      if (resetPage) next.page = 1;

      const params = new URLSearchParams();
      if (next.categoryId !== 'ALL') params.set('categoryId', next.categoryId);
      if (next.subCategoryId !== 'ALL') params.set('subCategoryId', next.subCategoryId);
      if (next.availability !== 'all') params.set('availability', next.availability);
      if (next.popular !== 'all') params.set('popular', next.popular);
      if (next.search.trim()) params.set('search', next.search.trim());
      if (next.sortBy !== 'updatedAt') params.set('sortBy', next.sortBy);
      if (
        (next.sortBy === 'updatedAt' && next.sortOrder !== 'desc') ||
        (next.sortBy !== 'updatedAt' && next.sortOrder !== 'asc')
      ) {
        params.set('sortOrder', next.sortOrder);
      }
      if (next.page > 1) params.set('page', String(next.page));
      if (next.limit !== DEFAULT_LIMIT) params.set('limit', String(next.limit));

      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [filters, pathname, router],
  );

  // Debounced search sync into URL (350ms)
  useEffect(() => {
    const trimmedInput = searchInput.trim();
    const trimmedCurrent = filters.search.trim();
    if (trimmedInput === trimmedCurrent) return;
    const handle = window.setTimeout(() => {
      updateFilters({ search: trimmedInput });
    }, 350);
    return () => window.clearTimeout(handle);
  }, [searchInput, filters.search, updateFilters]);

  const clearFilters = useCallback(() => {
    setSearchInput('');
    router.replace(pathname, { scroll: false });
  }, [pathname, router]);

  // Subscribe to background cache updates for categories, subcategories & active service page
  useEffect(() => {
    const unsubCats = queryClient.subscribe<CatalogCategory[]>(CATEGORIES_KEY, (next) => {
      if (Array.isArray(next)) setCategories(next);
    });
    const unsubSubs = queryClient.subscribe<CatalogSubCategory[]>(ALL_SUBCATEGORIES_KEY, (next) => {
      if (Array.isArray(next)) setSubCategories(next);
    });
    const unsubSvcs = queryClient.subscribe<ServicesListResponse>(listKey, (next) => {
      if (next && Array.isArray(next.items)) setServicesResponse(next);
    });
    return () => {
      unsubCats();
      unsubSubs();
      unsubSvcs();
    };
  }, [listKey]);

  const fetchAll = useCallback(
    async (options: { forceRefresh?: boolean; signal?: AbortSignal } = {}) => {
      const { forceRefresh = false, signal } = options;
      const reqSeq = ++latestRequestSeq.current;

      const hasCachedList = Boolean(queryClient.getQueryData(listKey));
      if (!hasCachedList) setLoading(true);
      setRefreshing(true);
      setError(null);

      try {
        const [cats, subs, svcs] = await Promise.all([
          queryClient.fetchQuery<CatalogCategory[]>(
            CATEGORIES_KEY,
            async (sig) => {
              const res = await fetch('/api/categories', { signal: sig });
              const data = await res.json().catch(() => ({}));
              if (!res.ok) throw new Error(data?.message || `Categories failed (${res.status})`);
              return Array.isArray(data) ? data : [];
            },
            { staleTime: 45_000, forceRefresh, signal },
          ),
          queryClient.fetchQuery<CatalogSubCategory[]>(
            ALL_SUBCATEGORIES_KEY,
            async (sig) => {
              const res = await fetch('/api/subcategories', { signal: sig });
              const data = await res.json().catch(() => ({}));
              if (!res.ok) throw new Error(data?.message || `Subcategories failed (${res.status})`);
              return Array.isArray(data) ? data : [];
            },
            { staleTime: 45_000, forceRefresh, signal },
          ),
          queryClient.fetchQuery<ServicesListResponse>(
            listKey,
            async (sig) => {
              const qs = new URLSearchParams();
              if (filters.categoryId !== 'ALL') qs.set('categoryId', filters.categoryId);
              if (filters.subCategoryId !== 'ALL') qs.set('subCategoryId', filters.subCategoryId);
              if (filters.availability !== 'all') qs.set('availability', filters.availability);
              if (filters.popular === 'popular') qs.set('isPopular', 'true');
              if (filters.popular === 'standard') qs.set('isPopular', 'false');
              if (filters.search.trim()) qs.set('search', filters.search.trim());
              qs.set('sortBy', filters.sortBy);
              qs.set('sortOrder', filters.sortOrder);
              qs.set('page', String(filters.page));
              qs.set('limit', String(filters.limit));

              const res = await fetch(`/api/services?${qs.toString()}`, { signal: sig });
              const data = await res.json().catch(() => ({}));
              if (!res.ok) throw new Error(data?.message || `Services failed (${res.status})`);
              return data as ServicesListResponse;
            },
            { staleTime: 25_000, forceRefresh, signal },
          ),
        ]);

        // Only apply if this is still the latest request (protects against rapid filter races)
        if (reqSeq !== latestRequestSeq.current) return;
        setCategories(cats);
        setSubCategories(subs);
        setServicesResponse(svcs);
      } catch (err: unknown) {
        const e = err as { name?: string; message?: string };
        if (e?.name === 'AbortError' || reqSeq !== latestRequestSeq.current) return;
        setError(e?.message || 'Unable to load catalogue data.');
      } finally {
        if (reqSeq === latestRequestSeq.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [filters, listKey],
  );

  useEffect(() => {
    const controller = new AbortController();
    const id = window.setTimeout(() => {
      void fetchAll({ signal: controller.signal });
    }, 0);
    return () => {
      window.clearTimeout(id);
      controller.abort();
    };
  }, [fetchAll]);

  const patchServiceInPlace = useCallback(
    (updated: CatalogServiceItem) => {
      setServicesResponse((prev) => ({
        ...prev,
        items: prev.items.map((item) => (item.id === updated.id ? { ...item, ...updated } : item)),
      }));
      queryClient.invalidateQueriesByPrefix('catalog:v2:services:');
      queryClient.invalidateQuery(CATEGORIES_KEY);
      queryClient.invalidateQuery(ALL_SUBCATEGORIES_KEY);
    },
    [],
  );

  const invalidateAndReload = useCallback(async () => {
    queryClient.invalidateQueriesByPrefix('catalog:v2:');
    await fetchAll({ forceRefresh: true });
  }, [fetchAll]);

  const activeCategory = useMemo(
    () =>
      filters.categoryId === 'ALL'
        ? null
        : categories.find((c) => c.id === filters.categoryId) ?? null,
    [categories, filters.categoryId],
  );

  const activeSubCategory = useMemo(
    () =>
      filters.subCategoryId === 'ALL'
        ? null
        : subCategories.find((s) => s.id === filters.subCategoryId) ?? null,
    [subCategories, filters.subCategoryId],
  );

  return {
    filters,
    updateFilters,
    clearFilters,
    searchInput,
    setSearchInput,
    categories,
    subCategories,
    services: servicesResponse.items,
    total: servicesResponse.total,
    page: servicesResponse.page,
    limit: servicesResponse.limit,
    totalPages: servicesResponse.totalPages,
    summary: servicesResponse.summary,
    activeCategory,
    activeSubCategory,
    loading,
    refreshing,
    error,
    reload: () => fetchAll({ forceRefresh: true }),
    invalidateAndReload,
    patchServiceInPlace,
  };
}
