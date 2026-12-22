import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  clearAllPortalCaches,
  clearTranslationCache,
  formatPolandTimeHHMM,
  inspectPortalCacheStatus,
  isPortalCacheKey,
  readStoredNewsViewMode,
  USER_CLUBS_STORAGE_KEY,
  USER_NEWS_VIEW_MODE_STORAGE_KEY,
  writeStoredNewsViewMode,
} from './cacheManager';
import { DIRECT_CACHE_KEY, STANDINGS_CACHE_PREFIX } from './directFeeds';
import { TRANSLATION_CACHE_KEY } from './translator';
import { MATH_ANALYTICS_CACHE_PREFIX } from './mathAnalytics';
import { STUDIO_AI_CACHE_KEY } from './appleGraphicGenerator';

function createMemoryStorage(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    getItem(k: string) {
      return map.get(k) ?? null;
    },
    setItem(k: string, v: string) {
      map.set(k, v);
    },
    removeItem(k: string) {
      map.delete(k);
    },
    has(k: string) {
      return map.has(k);
    },
  };
}

describe('cacheManager service (Antigravity-ready)', () => {
  it('formats ISO timestamps into Poland HH:MM cleanly', () => {
    const hhmm = formatPolandTimeHHMM('2026-12-18T12:30:00.000Z');
    assert.match(hhmm, /^\d{2}:\d{2}$/);
    assert.equal(hhmm, '13:30');
    assert.equal(formatPolandTimeHHMM(null), '--:--');
  });

  it('inspects loaded counts, cache freshness, entry tallies, and total KB accurately', () => {
    const store = createMemoryStorage({
      [DIRECT_CACHE_KEY]: JSON.stringify({ articles: [{ id: '1' }] }),
      [TRANSLATION_CACHE_KEY]: JSON.stringify({ a: 'A', b: 'B', c: 'C' }),
      [`${MATH_ANALYTICS_CACHE_PREFIX}m1`]: JSON.stringify({ matchId: 'm1' }),
      [`${STANDINGS_CACHE_PREFIX}eng.1`]: JSON.stringify({ rows: [] }),
      [STUDIO_AI_CACHE_KEY]: JSON.stringify({ k1: { igCaption: 'hi' } }),
      [USER_CLUBS_STORAGE_KEY]: JSON.stringify(['bayern']),
    });

    const fetchedAt = '2026-12-18T12:25:00.000Z';
    const nowMs = Date.parse('2026-12-18T12:30:00.000Z');

    const status = inspectPortalCacheStatus(
      { news: 24, transfers: 11, matches: 19 },
      fetchedAt,
      nowMs,
      store
    );

    assert.equal(status.counts.news, 24);
    assert.equal(status.counts.transfers, 11);
    assert.equal(status.counts.matches, 19);
    assert.equal(status.ageMinutes, 5);
    assert.equal(status.freshness, 'fresh');
    assert.equal(status.translationEntries, 3);
    assert.equal(status.analyticsEntries, 1);
    assert.equal(status.standingsEntries, 1);
    assert.equal(status.aiCachedEntries, 1);
    assert.ok(status.totalCacheKb > 0);
  });

  it('clears translation cache selectively and clears all portal caches while preserving user clubs', () => {
    const store = createMemoryStorage({
      [DIRECT_CACHE_KEY]: '{"ok":true}',
      [TRANSLATION_CACHE_KEY]: JSON.stringify({ x: 'X', y: 'Y' }),
      [`${MATH_ANALYTICS_CACHE_PREFIX}m1`]: '{}',
      [USER_CLUBS_STORAGE_KEY]: JSON.stringify(['bayern', 'real-madrid']),
    });

    const tRes = clearTranslationCache(store);
    assert.equal(tRes.clearedEntries, 2);
    assert.equal(store.has(TRANSLATION_CACHE_KEY), false);
    assert.equal(store.has(DIRECT_CACHE_KEY), true);

    const allRes = clearAllPortalCaches(store);
    assert.equal(allRes.clearedKeys, 2);
    assert.equal(store.has(DIRECT_CACHE_KEY), false);
    assert.equal(store.has(`${MATH_ANALYTICS_CACHE_PREFIX}m1`), false);
    // Personal user settings remain safely intact!
    assert.equal(store.has(USER_CLUBS_STORAGE_KEY), true);
    assert.equal(isPortalCacheKey(USER_CLUBS_STORAGE_KEY), false);
  });

  it('persists Home News View Mode (grid/list) in localStorage and preserves it across cache clears', () => {
    const store = createMemoryStorage();
    assert.equal(readStoredNewsViewMode(store), 'grid');

    writeStoredNewsViewMode('list', store);
    assert.equal(store.getItem(USER_NEWS_VIEW_MODE_STORAGE_KEY), 'list');
    assert.equal(readStoredNewsViewMode(store), 'list');

    clearAllPortalCaches(store);
    assert.equal(readStoredNewsViewMode(store), 'list');

    store.setItem(USER_NEWS_VIEW_MODE_STORAGE_KEY, 'invalid-mode');
    assert.equal(readStoredNewsViewMode(store), 'grid');
  });
});
