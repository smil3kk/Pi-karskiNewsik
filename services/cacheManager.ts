import type { ThemeMode } from '../src/types/portal';
import {
  DIRECT_CACHE_KEY,
  DIRECT_CACHE_TTL_MS,
  MATCHES_CACHE_KEY,
  STANDINGS_CACHE_PREFIX,
  TRANSFERS_CACHE_KEY,
} from './directFeeds';
import {
  LEAGUE_LEADERS_CACHE_PREFIX,
  LIVE_STANDINGS_CACHE_PREFIX,
} from './standingsEngine';
import { TRANSLATION_CACHE_KEY } from './translator';
import { DEEP_ARTICLE_CACHE_KEY } from './deepArticleEngine';
import { MATH_ANALYTICS_CACHE_PREFIX } from './mathAnalytics';
import { VIDEO_HIGHLIGHTS_CACHE_KEY } from './videoHighlights';
import { LINEUPS_CACHE_KEY } from './lineupsEngine';

// Canonical cache keys defined inline to avoid pulling lazy studio/engine modules into the homepage bundle.
const LIVE_INTEL_CACHE_KEY = 'pitchpulse_live_intel_v1';
const STUDIO_AI_CACHE_KEY = 'pilkarski_studio_ai_copy_v1';
import {
  getSafeLocalStorage,
  safeGetItem,
  safeGetJson,
  safeSetItem,
  safeSetJson,
  type StorageLike,
} from '../src/utils/safeStorage';

export const USER_CLUBS_STORAGE_KEY = 'pitchpulse_followed_clubs_v1';
export const USER_KEYWORDS_STORAGE_KEY = 'pitchpulse_tracked_keywords_v1';
export const USER_THEME_STORAGE_KEY = 'pitchpulse_theme_v1';
export const USER_NEWS_VIEW_MODE_STORAGE_KEY = 'pitchpulse_home_news_view_v1';

export type NewsLayoutMode = 'grid' | 'list';

export type CacheFreshness = 'fresh' | 'aging' | 'stale';

export interface PortalCacheCounts {
  news: number;
  transfers: number;
  matches: number;
}

export interface PortalCacheStatus {
  counts: PortalCacheCounts;
  fetchedAt: string | null;
  timeHHMM: string;
  ageMinutes: number;
  freshness: CacheFreshness;
  ttlMinutes: number;
  translationEntries: number;
  analyticsEntries: number;
  standingsEntries: number;
  aiCachedEntries: number;
  totalCacheKb: number;
}

function resolveStorage(custom?: StorageLike): StorageLike | null {
  return getSafeLocalStorage(custom);
}

/**
 * Formats an ISO timestamp into crisp Poland local time (`HH:MM`, CET/CEST)
 * for the top status pill ("Dane na żywo • HH:MM").
 */
export function formatPolandTimeHHMM(isoString?: string | null): string {
  if (!isoString) return '--:--';
  const parsed = Date.parse(isoString);
  if (Number.isNaN(parsed)) return '--:--';
  try {
    return new Intl.DateTimeFormat('pl-PL', {
      timeZone: 'Europe/Warsaw',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(parsed));
  } catch {
    const d = new Date(parsed);
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  }
}

function safeJsonEntryCount(raw: string | null): number {
  if (!raw) return 0;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) return parsed.length;
    if (parsed && typeof parsed === 'object') return Object.keys(parsed).length;
    return 0;
  } catch {
    return 0;
  }
}

function collectStorageKeys(store: StorageLike): string[] {
  const keys: string[] = [];
  for (let i = 0; i < store.length; i += 1) {
    const k = store.key(i);
    if (k) keys.push(k);
  }
  return keys;
}

const SINGLE_CACHE_KEYS = [
  DIRECT_CACHE_KEY,
  TRANSFERS_CACHE_KEY,
  MATCHES_CACHE_KEY,
  LIVE_INTEL_CACHE_KEY,
  TRANSLATION_CACHE_KEY,
  DEEP_ARTICLE_CACHE_KEY,
  STUDIO_AI_CACHE_KEY,
  VIDEO_HIGHLIGHTS_CACHE_KEY,
  LINEUPS_CACHE_KEY,
] as const;

const CACHE_KEY_PREFIXES = [
  STANDINGS_CACHE_PREFIX,
  LIVE_STANDINGS_CACHE_PREFIX,
  LEAGUE_LEADERS_CACHE_PREFIX,
  MATH_ANALYTICS_CACHE_PREFIX,
] as const;

export function isPortalCacheKey(key: string): boolean {
  if ((SINGLE_CACHE_KEYS as readonly string[]).includes(key)) return true;
  return CACHE_KEY_PREFIXES.some((prefix) => key.startsWith(prefix));
}

/**
 * Inspects loaded counts, cache freshness, translation/analytics entry counts,
 * and total local cache size cleanly without touching UI state.
 */
export function inspectPortalCacheStatus(
  counts: PortalCacheCounts,
  fetchedAt: string | null,
  nowMs: number = Date.now(),
  customStorage?: StorageLike
): PortalCacheStatus {
  const ttlMinutes = Math.max(1, Math.round(DIRECT_CACHE_TTL_MS / 60000));
  const parsedMs = fetchedAt ? Date.parse(fetchedAt) : Number.NaN;
  const ageMinutes = Number.isNaN(parsedMs)
    ? ttlMinutes
    : Math.max(0, Math.round((nowMs - parsedMs) / 60000));

  const freshness: CacheFreshness =
    ageMinutes <= ttlMinutes
      ? 'fresh'
      : ageMinutes <= ttlMinutes * 3
      ? 'aging'
      : 'stale';

  const store = resolveStorage(customStorage);
  let translationEntries = 0;
  let analyticsEntries = 0;
  let standingsEntries = 0;
  let aiCachedEntries = 0;
  let totalBytes = 0;

  if (store) {
    translationEntries = safeJsonEntryCount(store.getItem(TRANSLATION_CACHE_KEY));
    aiCachedEntries =
      safeJsonEntryCount(store.getItem(DEEP_ARTICLE_CACHE_KEY)) +
      safeJsonEntryCount(store.getItem(STUDIO_AI_CACHE_KEY));

    const allKeys = collectStorageKeys(store);
    for (const k of allKeys) {
      if (!isPortalCacheKey(k)) continue;
      const val = store.getItem(k);
      if (val) {
        totalBytes += (k.length + val.length) * 2;
      }
      if (k.startsWith(MATH_ANALYTICS_CACHE_PREFIX)) analyticsEntries += 1;
      if (
        k.startsWith(STANDINGS_CACHE_PREFIX) ||
        k.startsWith(LIVE_STANDINGS_CACHE_PREFIX) ||
        k.startsWith(LEAGUE_LEADERS_CACHE_PREFIX)
      ) {
        standingsEntries += 1;
      }
    }
  }

  return {
    counts,
    fetchedAt,
    timeHHMM: formatPolandTimeHHMM(fetchedAt),
    ageMinutes,
    freshness,
    ttlMinutes,
    translationEntries,
    analyticsEntries,
    standingsEntries,
    aiCachedEntries,
    totalCacheKb: Number((totalBytes / 1024).toFixed(1)),
  };
}

/**
 * Clears ONLY the free translation dictionary cache (`TRANSLATION_CACHE_KEY`),
 * leaving feeds, user clubs, bookmarks, and hit-rate journal untouched.
 */
export function clearTranslationCache(customStorage?: StorageLike): {
  clearedEntries: number;
} {
  const store = resolveStorage(customStorage);
  if (!store) return { clearedEntries: 0 };
  try {
    const clearedEntries = safeJsonEntryCount(store.getItem(TRANSLATION_CACHE_KEY));
    store.removeItem(TRANSLATION_CACHE_KEY);
    return { clearedEntries };
  } catch {
    return { clearedEntries: 0 };
  }
}

/**
 * Clears ALL portal feed, match, standings, translation, math analytics,
 * and on-demand AI caches cleanly while preserving personal bookmarks/clubs/journal.
 */
export function clearAllPortalCaches(customStorage?: StorageLike): {
  clearedKeys: number;
  clearedTranslations: number;
} {
  const store = resolveStorage(customStorage);
  if (!store) return { clearedKeys: 0, clearedTranslations: 0 };
  try {
    const clearedTranslations = safeJsonEntryCount(
      store.getItem(TRANSLATION_CACHE_KEY)
    );
    const keysToRemove = collectStorageKeys(store).filter(isPortalCacheKey);
    keysToRemove.forEach((k) => store.removeItem(k));
    return {
      clearedKeys: keysToRemove.length,
      clearedTranslations,
    };
  } catch {
    return { clearedKeys: 0, clearedTranslations: 0 };
  }
}

/* -------------------------------------------------------------------------- */
/*  Decoupled User Preferences Persistence (Antigravity-Ready)                */
/* -------------------------------------------------------------------------- */

export function readStoredStringList(
  key: string,
  fallback: string[],
  customStorage?: StorageLike
): string[] {
  const store = resolveStorage(customStorage);
  if (!store) return fallback;
  const parsed = safeGetJson<unknown>(key, null, store);
  if (Array.isArray(parsed) && parsed.every((x) => typeof x === 'string')) {
    return parsed;
  }
  return fallback;
}

export function writeStoredStringList(
  key: string,
  values: string[],
  customStorage?: StorageLike
): void {
  const store = resolveStorage(customStorage);
  if (!store) return;
  safeSetJson(key, values, { storage: store, retryOnQuota: true });
}

export function readStoredThemeMode(customStorage?: StorageLike): ThemeMode {
  const store = resolveStorage(customStorage);
  if (!store) return 'dark';
  const raw = safeGetItem(USER_THEME_STORAGE_KEY, store);
  if (raw === 'light' || raw === 'dark') return raw;
  return 'dark';
}

export function writeStoredThemeMode(
  theme: ThemeMode,
  customStorage?: StorageLike
): void {
  const store = resolveStorage(customStorage);
  if (!store) return;
  safeSetItem(USER_THEME_STORAGE_KEY, theme, {
    storage: store,
    retryOnQuota: true,
  });
}

export function readStoredNewsViewMode(
  customStorage?: StorageLike
): NewsLayoutMode {
  const store = resolveStorage(customStorage);
  if (!store) return 'grid';
  const raw = safeGetItem(USER_NEWS_VIEW_MODE_STORAGE_KEY, store);
  if (raw === 'grid' || raw === 'list') return raw;
  return 'grid';
}

export function writeStoredNewsViewMode(
  mode: NewsLayoutMode,
  customStorage?: StorageLike
): void {
  const store = resolveStorage(customStorage);
  if (!store) return;
  safeSetItem(USER_NEWS_VIEW_MODE_STORAGE_KEY, mode, {
    storage: store,
    retryOnQuota: true,
  });
}
