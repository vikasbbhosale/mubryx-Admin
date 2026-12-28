/**
 * Enterprise In-Memory Query & Data Freshness Layer for Mubryx Admin Console.
 *
 * Implements:
 * 1. Cache-First Stale-While-Revalidate (SWR) semantics.
 * 2. In-flight Request Deduplication across concurrent consumers.
 * 3. AbortController request lifecycle cancellation.
 * 4. Monotonic request-generation guards so stale responses never overwrite newer data.
 * 5. Configurable Stale Times & Invalidation hooks.
 */

type QueryFetcher<T> = (signal?: AbortSignal) => Promise<T>;

interface CacheEntry<T> {
  data: T;
  timestamp: number;
  isFetching: boolean;
  error?: Error | null;
}

interface InFlightRequest<T> {
  promise: Promise<T>;
  abortController: AbortController;
  generation: number;
}

class QueryClient {
  private cache = new Map<string, CacheEntry<any>>();
  private inFlight = new Map<string, InFlightRequest<any>>();
  private subscribers = new Map<string, Set<(data: any) => void>>();
  private generations = new Map<string, number>();

  private nextGeneration(key: string): number {
    const next = (this.generations.get(key) ?? 0) + 1;
    this.generations.set(key, next);
    return next;
  }

  /**
   * Retrieves data from cache or network, adhering to stale-while-revalidate.
   */
  async fetchQuery<T>(
    key: string,
    fetcher: QueryFetcher<T>,
    options: {
      staleTime?: number;
      forceRefresh?: boolean;
      signal?: AbortSignal;
    } = {},
  ): Promise<T> {
    const { staleTime = 30000, forceRefresh = false, signal } = options;
    const now = Date.now();
    const entry = this.cache.get(key) as CacheEntry<T> | undefined;

    const existing = this.inFlight.get(key);
    if (existing) {
      if (!forceRefresh) {
        return existing.promise;
      }
      existing.abortController.abort();
      this.inFlight.delete(key);
    }

    const isFresh = entry && now - entry.timestamp < staleTime;
    if (isFresh && !forceRefresh) {
      return entry.data;
    }

    if (entry && !forceRefresh && !entry.isFetching) {
      this.revalidateInBackground(key, fetcher);
      return entry.data;
    }

    // Do NOT couple a single caller's AbortSignal into a shared in-flight dedup request
    // (one component unmounting must never cancel another component's request).
    return this.executeFetch(key, fetcher, forceRefresh ? signal : undefined);
  }

  /**
   * Executes fetch with network deduplication, AbortController, and generation guard.
   */
  private async executeFetch<T>(
    key: string,
    fetcher: QueryFetcher<T>,
    callerSignal?: AbortSignal,
  ): Promise<T> {
    const abortController = new AbortController();
    const generation = this.nextGeneration(key);

    if (callerSignal) {
      if (callerSignal.aborted) {
        abortController.abort();
      } else {
        callerSignal.addEventListener('abort', () => abortController.abort(), { once: true });
      }
    }

    const promise = (async () => {
      try {
        const data = await fetcher(abortController.signal);
        // Only write to cache & notify subscribers if this is still the latest generation
        if (this.generations.get(key) === generation && !abortController.signal.aborted) {
          this.setCache(key, data);
        }
        return data;
      } catch (err: any) {
        if (err?.name === 'AbortError') {
          const prev = this.cache.get(key);
          if (prev && this.generations.get(key) === generation) return prev.data;
        }
        throw err;
      } finally {
        const current = this.inFlight.get(key);
        if (current && current.generation === generation) {
          this.inFlight.delete(key);
        }
      }
    })();

    this.inFlight.set(key, { promise, abortController, generation });
    return promise;
  }

  /**
   * Performs silent background revalidation without wiping out existing UI state.
   */
  private async revalidateInBackground<T>(key: string, fetcher: QueryFetcher<T>) {
    if (this.inFlight.has(key)) return;

    const entry = this.cache.get(key);
    if (entry) {
      entry.isFetching = true;
    }

    try {
      await this.executeFetch(key, fetcher);
      // Note: executeFetch already calls setCache -> notifySubscribers when generation matches
    } catch {
      // Background failure leaves existing cache entry intact
    } finally {
      if (entry) {
        entry.isFetching = false;
      }
    }
  }

  setCache<T>(key: string, data: T) {
    this.cache.set(key, {
      data,
      timestamp: Date.now(),
      isFetching: false,
      error: null,
    });
    this.notifySubscribers(key, data);
  }

  getQueryData<T>(key: string): T | undefined {
    return this.cache.get(key)?.data;
  }

  invalidateQuery(key: string) {
    this.nextGeneration(key);
    this.cache.delete(key);
    const existing = this.inFlight.get(key);
    if (existing) {
      existing.abortController.abort();
      this.inFlight.delete(key);
    }
  }

  invalidateQueriesByPrefix(prefix: string) {
    for (const key of Array.from(this.cache.keys())) {
      if (key.startsWith(prefix)) {
        this.nextGeneration(key);
        this.cache.delete(key);
      }
    }
    for (const [key, req] of Array.from(this.inFlight.entries())) {
      if (key.startsWith(prefix)) {
        this.nextGeneration(key);
        req.abortController.abort();
        this.inFlight.delete(key);
      }
    }
  }

  subscribe<T>(key: string, callback: (data: T) => void): () => void {
    if (!this.subscribers.has(key)) {
      this.subscribers.set(key, new Set());
    }
    this.subscribers.get(key)!.add(callback);

    return () => {
      const subs = this.subscribers.get(key);
      if (subs) {
        subs.delete(callback);
        if (subs.size === 0) this.subscribers.delete(key);
      }
    };
  }

  private notifySubscribers<T>(key: string, data: T) {
    const subs = this.subscribers.get(key);
    if (subs) {
      subs.forEach((cb) => cb(data));
    }
  }
}

export const queryClient = new QueryClient();
