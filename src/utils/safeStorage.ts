/**
 * Bulletproof browser storage & JSON helpers.
 * Safe in Safari Private Mode, restricted iframes, corrupted JSON, and QuotaExceededError.
 */

export type StorageLike = Pick<
  Storage,
  'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'
>;

export type PartialStorageLike = Pick<Storage, 'getItem'> &
  Partial<Pick<Storage, 'setItem' | 'removeItem' | 'key' | 'length'>>;

const PROTECTED_VG_KEYS = new Set<string>([
  'vg_fan_polls_v1',
  'vg_games_stats_v1',
]);

const EVICTABLE_CACHE_PREFIXES = [
  'vg_',
  'pitchpulse_direct_feeds_',
  'pitchpulse_live_standings_',
  'pitchpulse_league_leaders_',
  'pitchpulse_standings_',
  'pitchpulse_math_analytics_',
  'pitchpulse_translations_',
  'pitchpulse_deep_article_',
  'pitchpulse_studio_ai_',
  'pitchpulse_video_highlights_',
  'pitchpulse_lineups_',
  'pitchpulse_live_intel_',
] as const;

export function isAbortError(err: unknown): boolean {
  if (!err) return false;
  if (err instanceof DOMException && err.name === 'AbortError') return true;
  if (typeof err === 'object' && 'name' in err) {
    return String((err as { name?: unknown }).name) === 'AbortError';
  }
  return false;
}

export function getSafeLocalStorage(
  custom?: StorageLike | null
): StorageLike | null {
  if (custom) return custom;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
      const store = (globalThis as unknown as { localStorage?: StorageLike })
        .localStorage;
      if (store) return store;
    }
  } catch {
    return null;
  }
  return null;
}

export function isQuotaExceededError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: unknown; code?: unknown; message?: unknown };
  const name = typeof e.name === 'string' ? e.name : '';
  const code = typeof e.code === 'number' ? e.code : -1;
  const message = typeof e.message === 'string' ? e.message.toLowerCase() : '';
  return (
    name === 'QuotaExceededError' ||
    name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    code === 22 ||
    code === 1014 ||
    message.includes('quota')
  );
}

/**
 * Removes evictable `vg_*` and transient portal cache entries while keeping
 * user preferences (followed clubs, theme, bookmarks, fan polls) untouched.
 */
export function pruneOldVgCacheKeys(
  store: StorageLike,
  preserveKey?: string
): number {
  let removed = 0;
  try {
    const keys: string[] = [];
    for (let i = 0; i < store.length; i += 1) {
      const k = store.key(i);
      if (k) keys.push(k);
    }
    for (const k of keys) {
      if (k === preserveKey || PROTECTED_VG_KEYS.has(k)) continue;
      if (EVICTABLE_CACHE_PREFIXES.some((prefix) => k.startsWith(prefix))) {
        try {
          store.removeItem(k);
          removed += 1;
        } catch {
          // Ignore individual removal failures
        }
      }
    }
  } catch {
    // Ignore enumeration failures in restricted storage
  }
  return removed;
}

export function safeGetItem(
  key: string,
  customStorage?: PartialStorageLike | null
): string | null {
  const store = customStorage ?? getSafeLocalStorage();
  if (!store) return null;
  try {
    return store.getItem(key);
  } catch {
    return null;
  }
}

export function safeRemoveItem(
  key: string,
  customStorage?: StorageLike | null
): void {
  const store = getSafeLocalStorage(customStorage);
  if (!store) return;
  try {
    store.removeItem(key);
  } catch {
    // Ignore restricted storage errors
  }
}

export function safeGetJson<T>(
  key: string,
  fallback: T,
  customStorage?: PartialStorageLike | null
): T {
  const raw = safeGetItem(key, customStorage);
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw) as T;
    return parsed === null || parsed === undefined ? fallback : parsed;
  } catch {
    return fallback;
  }
}

export function safeSetItem(
  key: string,
  value: string,
  options?: {
    storage?: Pick<Storage, 'setItem'> | StorageLike | null;
    retryOnQuota?: boolean;
  }
): boolean {
  const target =
    options?.storage !== undefined ? options.storage : getSafeLocalStorage();
  if (!target) return false;

  try {
    target.setItem(key, value);
    return true;
  } catch (err) {
    if (options?.retryOnQuota !== false && isQuotaExceededError(err)) {
      const fullStore =
        'key' in target && 'length' in target && 'removeItem' in target
          ? (target as StorageLike)
          : getSafeLocalStorage();
      if (fullStore) {
        pruneOldVgCacheKeys(fullStore, key);
        try {
          target.setItem(key, value);
          return true;
        } catch {
          return false;
        }
      }
    }
    return false;
  }
}

export function safeSetJson(
  key: string,
  value: unknown,
  options?: {
    storage?: Pick<Storage, 'setItem'> | StorageLike | null;
    retryOnQuota?: boolean;
  }
): boolean {
  try {
    const serialized = JSON.stringify(value);
    return safeSetItem(key, serialized, options);
  } catch {
    return false;
  }
}

function extractCacheTimestampMs(parsed: unknown): number | null {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const obj = parsed as Record<string, unknown>;
  for (const field of ['ts', 'fetchedAt', 'cachedAt', 'savedAt', 'updatedAt']) {
    const val = obj[field];
    if (typeof val === 'number' && Number.isFinite(val) && val > 1_000_000_000_000) {
      return val;
    }
    if (typeof val === 'string' && val.trim()) {
      const ms = Date.parse(val);
      if (Number.isFinite(ms)) return ms;
    }
  }
  return null;
}

/**
 * Non-blocking startup cleanup that removes expired (>48h) or corrupted
 * cache entries (`vg_*` and transient `pitchpulse_*` caches) while strictly
 * preserving user preferences, followed clubs, bookmarks, reminders, and fan polls.
 */
export function cleanupExpiredStorageCaches(
  maxAgeMs = 48 * 60 * 60 * 1000,
  customStorage?: StorageLike | null,
  nowMs = Date.now()
): number {
  const store = getSafeLocalStorage(customStorage);
  if (!store) return 0;

  let removed = 0;
  try {
    const keys: string[] = [];
    for (let i = 0; i < store.length; i += 1) {
      const k = store.key(i);
      if (k) keys.push(k);
    }

    for (const key of keys) {
      if (PROTECTED_VG_KEYS.has(key)) continue;
      if (!EVICTABLE_CACHE_PREFIXES.some((prefix) => key.startsWith(prefix))) {
        continue;
      }

      let raw: string | null = null;
      try {
        raw = store.getItem(key);
      } catch {
        continue;
      }
      if (!raw) continue;

      try {
        const parsed: unknown = JSON.parse(raw);
        const tsMs = extractCacheTimestampMs(parsed);
        if (tsMs !== null && nowMs - tsMs > maxAgeMs) {
          store.removeItem(key);
          removed += 1;
        }
      } catch {
        // Corrupted JSON in a cache key -> evict cleanly
        try {
          store.removeItem(key);
          removed += 1;
        } catch {
          // Ignore removal failure
        }
      }
    }
  } catch {
    // Ignore restricted storage environments
  }
  return removed;
}

