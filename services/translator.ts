import type { Language, NewsArticle, TransferRumor } from '../src/types/portal';
import { LINEUPS_CACHE_KEY, purgeLegacyLineupCaches } from './lineupsEngine';

/**
 * FREE CLIENT-SIDE TRANSLATION ENGINE (ZERO GEMINI API)
 *
 * Key guarantees:
 * 1. Bumped v4 cache (`velogoal_trans_v4`) + automatic startup purge of stale legacy keys.
 * 2. Strict anti-poisoning cache guard: NEVER caches failed, quota-warned, empty, or identical outputs.
 * 3. `cleanRawText()` strips HTML tags, CDATA, scripts/styles, and decodes entities before translating.
 * 4. Reliable native Polish detection (Polish domains + Polish diacritics) skips redundant PL calls.
 * 5. Anti-blocking throttled queue (max 2–3 concurrent HTTP requests + 180ms pause between batches;
 *    sentence chunks strictly under 450 characters).
 * 6. 3-layer free fallback:
 *    - Attempt 1: Direct Google Translate gtx endpoint (concatenating ALL segments in `data[0]`)
 *    - Attempt 2: Free MyMemory API (ignoring quota/warning strings)
 *    - Attempt 3: Google Translate via `api.allorigins.win/raw?url=...`
 * 7. Post-translation Polish football glossary cleanup.
 */

export const TRANSLATION_CACHE_KEY = 'velogoal_trans_v5';
const MAX_CACHE_ENTRIES = 3000;
export const MAX_CHUNK_CHARS = 440; // Strictly under 450 characters
const BATCH_PAUSE_MS = 180;
const MAX_CONCURRENT_REQUESTS = 2;

const GOOGLE_TRANSLATE_ENDPOINT =
  'https://translate.googleapis.com/translate_a/single';
const MYMEMORY_ENDPOINT = 'https://api.mymemory.translated.net/get';
const ALLORIGINS_RAW_PREFIX = 'https://api.allorigins.win/raw?url=';

const LEGACY_CACHE_KEYS_EXACT = [
  'pitchpulse_free_translations_v1',
  'pitchpulse_free_translations_v2',
  'pitchpulse_free_translations_v3',
  'pitchpulse_direct_feeds_v1',
  'pitchpulse_direct_feeds_v2',
  'pitchpulse_direct_feeds_v3',
  'pitchpulse_direct_feeds_v4',
  'pitchpulse_direct_feeds_v5',
  'pitchpulse_direct_feeds_v6',
  'pitchpulse_espn_matches_v1',
  'pitchpulse_espn_matches_v2',
  'pitchpulse_espn_matches_v3',
  'pitchpulse_espn_matches_v4',
  'pitchpulse_espn_matches_v5',
  'velogoal_matches_v1',
  'velogoal_matches_v2',
  'velogoal_matches_v3',
  'velogoal_matches_v4',
  'velogoal_matches_v5',
  'velogoal_matches_v6',
  'velogoal_matches_v7',
  'velogoal_matches_v8',
  'velogoal_trans_v1',
  'velogoal_trans_v2',
  'velogoal_trans_v3',
  'velogoal_trans_v4',
  'velogoal_feeds_v1',
  'velogoal_feeds_v2',
  'velogoal_feeds_v3',
  'velogoal_feeds_v4',
  'velogoal_feeds_v5',
  'velogoal_feeds_v6',
  'velogoal_feeds_v7',
  'velogoal_feeds_v8',
  'velogoal_transfers_v1',
  'velogoal_transfers_v2',
  'velogoal_transfers_v3',
  'velogoal_transfers_v4',
  'velogoal_transfers_v5',
  'velogoal_transfers_v6',
  'velogoal_transfers_v7',
  'velogoal_transfers_v8',
];

const LEGACY_CACHE_PREFIXES = [
  'pitchpulse_free_translations_',
  'pitchpulse_direct_feeds_',
  'pitchpulse_espn_matches_v',
  'velogoal_matches_v',
  'velogoal_trans_v',
  'velogoal_feeds_v',
  'velogoal_transfers_v',
];

const ACTIVE_CACHE_KEYS = new Set<string>([
  TRANSLATION_CACHE_KEY,
  'velogoal_feeds_v9',
  'velogoal_transfers_v9',
  'velogoal_matches_v9',
  LINEUPS_CACHE_KEY,
]);

export type StorageLike = Pick<Storage, 'getItem' | 'setItem'> &
  Partial<Pick<Storage, 'removeItem' | 'key' | 'length'>>;

export interface TranslateOptions {
  storage?: StorageLike | null;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  batchPauseMs?: number;
  sourceLang?: Language | 'auto';
}

const memoryCache = new Map<string, string>();
let memoryHydrated = false;
let legacyPurged = false;
const inFlightRequests = new Map<string, Promise<string>>();

/* -------------------------------------------------------------------------- */
/*  Global Anti-Blocking Concurrency Gate (max 2-3 requests + 180ms pause)    */
/* -------------------------------------------------------------------------- */

let activeHttpCount = 0;
const waitQueue: Array<() => void> = [];

function sleep(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function withRateLimitSlot<T>(
  fn: () => Promise<T>,
  pauseMs: number = BATCH_PAUSE_MS
): Promise<T> {
  if (activeHttpCount >= MAX_CONCURRENT_REQUESTS) {
    await new Promise<void>((resolve) => {
      waitQueue.push(resolve);
    });
  }
  activeHttpCount += 1;
  try {
    return await fn();
  } finally {
    if (pauseMs > 0) {
      await sleep(pauseMs);
    }
    activeHttpCount = Math.max(0, activeHttpCount - 1);
    const next = waitQueue.shift();
    if (next) next();
  }
}

/* -------------------------------------------------------------------------- */
/*  1. Cache Purge & Safe Storage Helpers                                     */
/* -------------------------------------------------------------------------- */

function getDefaultStorage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

/**
 * Deletes any older translation & feed cache keys from `localStorage` so stale
 * untranslated English text is purged immediately on startup.
 */
export function purgeLegacyTranslationAndFeedCaches(
  customStorage?: StorageLike | null
): number {
  const storage =
    customStorage !== undefined ? customStorage : getDefaultStorage();
  if (!storage || typeof storage.removeItem !== 'function') return 0;

  let removed = 0;
  try {
    const keysToDelete = new Set<string>(LEGACY_CACHE_KEYS_EXACT);

    if (
      typeof storage.length === 'number' &&
      typeof storage.key === 'function'
    ) {
      for (let i = 0; i < storage.length; i += 1) {
        const k = storage.key(i);
        if (!k || ACTIVE_CACHE_KEYS.has(k)) continue;
        if (LEGACY_CACHE_PREFIXES.some((prefix) => k.startsWith(prefix))) {
          keysToDelete.add(k);
        }
      }
    }

    for (const key of keysToDelete) {
      if (ACTIVE_CACHE_KEYS.has(key)) continue;
      if (storage.getItem(key) !== null) {
        storage.removeItem(key);
        removed += 1;
      }
    }
    removed += purgeLegacyLineupCaches(storage);
  } catch {
    // Ignore storage access errors gracefully
  }
  return removed;
}

function ensureLegacyPurged(storage: StorageLike | null): void {
  if (legacyPurged || !storage || storage !== getDefaultStorage()) return;
  legacyPurged = true;
  purgeLegacyTranslationAndFeedCaches(storage);
}

/* -------------------------------------------------------------------------- */
/*  2. Raw Text Cleaning & Native Polish Detection                            */
/* -------------------------------------------------------------------------- */

const NAMED_HTML_ENTITIES: Record<string, string> = {
  amp: '&',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  lt: '<',
  gt: '>',
  rsquo: "'",
  lsquo: "'",
  sbquo: "'",
  rdquo: '"',
  ldquo: '"',
  bdquo: '"',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  bull: '•',
  middot: '·',
  euro: '€',
  pound: '£',
  copy: '©',
  reg: '®',
  laquo: '«',
  raquo: '»',
  shy: '',
  thinsp: ' ',
  ensp: ' ',
  emsp: ' ',
};

function decodeHtmlEntitiesOnce(str: string): string {
  return str
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&#(\d+);/g, (_m, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&([a-zA-Z]+);/g, (match, name: string) => {
      const key = name.toLowerCase();
      return Object.prototype.hasOwnProperty.call(NAMED_HTML_ENTITIES, key)
        ? NAMED_HTML_ENTITIES[key]
        : match;
    });
}

/**
 * Strips all HTML tags, CDATA wrappers, script/style junk, decodes HTML entities
 * (including double-encoded entities like `&amp;#8217;`), and collapses messy whitespace.
 */
export function cleanRawText(raw: string): string {
  if (!raw || typeof raw !== 'string') return '';

  let out = raw
    // Unwrap CDATA sections (and remove stray markers)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<!\[CDATA\[|\]\]>/g, '')
    // Strip script, style, noscript, iframe blocks completely
    .replace(/<(script|style|noscript|iframe)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    // Remove HTML comments
    .replace(/<!--[\s\S]*?-->/g, ' ')
    // Convert block/line tags into clean paragraph breaks
    .replace(/<\/(?:p|div|li|h[1-6]|blockquote|tr)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    // Strip all remaining HTML tags
    .replace(/<[^>]+>/g, ' ');

  // Decode entities twice to catch double-encoded RSS feeds (e.g. &amp;rsquo;)
  out = decodeHtmlEntitiesOnce(out);
  out = decodeHtmlEntitiesOnce(out);

  // Strip any tags that were hidden inside HTML-escaped markup (&lt;p&gt;...&lt;/p&gt;)
  if (/<\/?[a-z][^>]*>/i.test(out)) {
    out = out
      .replace(/<\/(?:p|div|li|h[1-6]|blockquote)>/gi, '\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, ' ');
  }

  return out
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const POLISH_DOMAINS_RE =
  /(?:^|\/\/|\.)(?:meczyki\.pl|transfery\.info|weszlo\.com|przegladsportowy\.onet\.pl|sport\.pl|pilkanozna\.pl|90minut\.pl|goal\.pl|kanalsportowy\.pl)(?:\/|$)/i;

const POLISH_SOURCE_NAMES_RE =
  /meczyki|transfery\.info|wesz[łl]o|przegl[ąa]d\s+sportowy|sport\.pl|pi[łl]ka\s+no[żz]na|90minut|goal\.pl|kana[łl]\s+sportowy/i;

const POLISH_DIACRITICS_RE = /[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/;

/**
 * Reliably detects native Polish text via Polish football domains, Polish source names,
 * or presence of Polish diacritics (`ą, ć, ę, ł, ń, ó, ś, ź, ż`).
 */
export function isNativePolishText(
  text: string,
  sourceUrl?: string,
  sourceName?: string
): boolean {
  if (sourceUrl && POLISH_DOMAINS_RE.test(sourceUrl)) return true;
  if (sourceName && POLISH_SOURCE_NAMES_RE.test(sourceName)) return true;
  if (text && POLISH_DIACRITICS_RE.test(text)) return true;
  return false;
}

/* -------------------------------------------------------------------------- */
/*  3. Polish Football Glossary Post-Processor                                */
/* -------------------------------------------------------------------------- */

function preserveInitialCase(match: string, replacement: string): string {
  if (!match || !replacement) return replacement;
  const first = match[0];
  if (first === first.toUpperCase() && first !== first.toLowerCase()) {
    return replacement[0].toUpperCase() + replacement.slice(1);
  }
  return replacement;
}

const POLISH_FOOTBALL_GLOSSARY: Array<[RegExp, string]> = [
  // Clean sheet mistranslations
  [/(?<![\p{L}\p{N}])czyste\s+prześcieradło(?![\p{L}\p{N}])/giu, 'czyste konto'],
  [/(?<![\p{L}\p{N}])czyste\s+prześcieradła(?![\p{L}\p{N}])/giu, 'czyste konta'],
  [/(?<![\p{L}\p{N}])czystego\s+prześcieradła(?![\p{L}\p{N}])/giu, 'czystego konta'],
  [/(?<![\p{L}\p{N}])czystym\s+prześcieradłem(?![\p{L}\p{N}])/giu, 'czystym kontem'],
  [/(?<![\p{L}\p{N}])czysty\s+arkusz(?![\p{L}\p{N}])/giu, 'czyste konto'],
  [/(?<![\p{L}\p{N}])czyste\s+arkusze(?![\p{L}\p{N}])/giu, 'czyste konta'],
  // Loan mistranslations
  [/(?<![\p{L}\p{N}])na\s+pożyczce(?![\p{L}\p{N}])/giu, 'na wypożyczeniu'],
  [/(?<![\p{L}\p{N}])na\s+pożyczkę(?![\p{L}\p{N}])/giu, 'na wypożyczenie'],
  [/(?<![\p{L}\p{N}])pożyczka(?![\p{L}\p{N}])/giu, 'wypożyczenie'],
  [/(?<![\p{L}\p{N}])pożyczkę(?![\p{L}\p{N}])/giu, 'wypożyczenie'],
  [/(?<![\p{L}\p{N}])pożyczki(?![\p{L}\p{N}])/giu, 'wypożyczenia'],
  [/(?<![\p{L}\p{N}])pożyczce(?![\p{L}\p{N}])/giu, 'wypożyczeniu'],
  [/(?<![\p{L}\p{N}])pożyczony(?![\p{L}\p{N}])/giu, 'wypożyczony'],
  [/(?<![\p{L}\p{N}])pożyczonego(?![\p{L}\p{N}])/giu, 'wypożyczonego'],
  // Shots on target
  [/(?<![\p{L}\p{N}])strzał\s+na\s+cel(?![\p{L}\p{N}])/giu, 'celny strzał'],
  [/(?<![\p{L}\p{N}])strzały\s+na\s+cel(?![\p{L}\p{N}])/giu, 'celne strzały'],
  [/(?<![\p{L}\p{N}])strzałów\s+na\s+cel(?![\p{L}\p{N}])/giu, 'celnych strzałów'],
  [/(?<![\p{L}\p{N}])strzału\s+na\s+cel(?![\p{L}\p{N}])/giu, 'celnego strzału'],
  // Manager -> trener
  [/(?<![\p{L}\p{N}])menedżerowie(?![\p{L}\p{N}])/giu, 'trenerzy'],
  [/(?<![\p{L}\p{N}])menedżerów(?![\p{L}\p{N}])/giu, 'trenerów'],
  [/(?<![\p{L}\p{N}])menedżerem(?![\p{L}\p{N}])/giu, 'trenerem'],
  [/(?<![\p{L}\p{N}])menedżerowi(?![\p{L}\p{N}])/giu, 'trenerowi'],
  [/(?<![\p{L}\p{N}])menedżera(?![\p{L}\p{N}])/giu, 'trenera'],
  [/(?<![\p{L}\p{N}])menedżer(?![\p{L}\p{N}])/giu, 'trener'],
  // Cards
  [/(?<![\p{L}\p{N}])czerwona\s+karta(?![\p{L}\p{N}])/giu, 'czerwona kartka'],
  [/(?<![\p{L}\p{N}])czerwoną\s+kartę(?![\p{L}\p{N}])/giu, 'czerwoną kartkę'],
  [/(?<![\p{L}\p{N}])czerwonej\s+karty(?![\p{L}\p{N}])/giu, 'czerwonej kartki'],
  [/(?<![\p{L}\p{N}])czerwone\s+karty(?![\p{L}\p{N}])/giu, 'czerwone kartki'],
  [/(?<![\p{L}\p{N}])żółta\s+karta(?![\p{L}\p{N}])/giu, 'żółta kartka'],
  [/(?<![\p{L}\p{N}])żółtą\s+kartę(?![\p{L}\p{N}])/giu, 'żółtą kartkę'],
  [/(?<![\p{L}\p{N}])żółtej\s+karty(?![\p{L}\p{N}])/giu, 'żółtej kartki'],
  [/(?<![\p{L}\p{N}])żółte\s+karty(?![\p{L}\p{N}])/giu, 'żółte kartki'],
  // Official: mistranslated as "Urzędnik:"
  [/(?<![\p{L}\p{N}])urzędnik\s*:/giu, 'Oficjalnie:'],
];

function formatPolishPlayerGenitive(name: string): string {
  const clean = name.trim();
  if (!clean) return clean;
  if (/(?:ski|cki|dzki)$/i.test(clean)) {
    return `${clean.slice(0, -1)}ego`;
  }
  // Masculine surnames ending in standard consonants take "-a" cleanly (Haaland -> Haalanda, Salah -> Salaha, Yamal -> Yamala)
  if (/[bcdfghjklmnpqrstvwxzłńśźż]$/i.test(clean)) {
    return `${clean}a`;
  }
  return clean;
}

/**
 * Cleans awkward stuttered words produced by machine translation of terse English sports headlines
 * (e.g. "Haaland podwójny Haaland daje City..." -> "Dublet Haalanda daje City...",
 * "City City wygrywa" -> "City wygrywa").
 */
export function cleanupStutteredPolish(text: string): string {
  if (!text) return '';
  let out = text;

  // 1. Fix stuttered "X podwójny X" / "X podwójna X" / "X dublet X" -> "Dublet <genitive X>"
  out = out.replace(
    /(?<![\p{L}\p{N}])([\p{L}\p{M}'-]{3,})\s+(?:podwójn[yae]|dublet)\s+\1(?![\p{L}\p{N}])/giu,
    (fullMatch, player: string) =>
      preserveInitialCase(fullMatch, `dublet ${formatPolishPlayerGenitive(player)}`)
  );

  // 2. Fix stuttered "X gol X" / "X bramka X" / "X hat-trick X" -> "<Noun> <genitive X>"
  out = out.replace(
    /(?<![\p{L}\p{N}])([\p{L}\p{M}'-]{3,})\s+(gol|bramka|hat-trick|asysta)\s+\1(?![\p{L}\p{N}])/giu,
    (fullMatch, player: string, noun: string) =>
      preserveInitialCase(
        fullMatch,
        `${noun.toLowerCase()} ${formatPolishPlayerGenitive(player)}`
      )
  );

  // 3. Fix literal "Haaland podwójny daje/prowadzi/zapewnia..." -> "Dublet Haalanda daje/prowadzi..."
  out = out.replace(
    /(?<![\p{L}\p{N}])([A-ZŁŚŻŹĆŃÓ][\p{L}\p{M}'-]{2,})\s+podwójn[yae]\s+(daje|prowadzi|zapewnia|ratuje|pomaga|przypieczętowuje|pokonuje|niszczy|wprowadza|dawał|zapewnił|poprowadził)(?![\p{L}\p{N}])/gu,
    (fullMatch, player: string, verb: string) =>
      `${preserveInitialCase(fullMatch, `dublet ${formatPolishPlayerGenitive(player)}`)} ${verb}`
  );

  // 4. Collapse immediate adjacent duplicate words ("Haaland Haaland", "gol gol", "City City")
  out = out.replace(
    /(?<![\p{L}\p{N}])([\p{L}]{3,})(?:\s+\1)+(?![\p{L}\p{N}])/giu,
    '$1'
  );

  return out.replace(/[ \t]{2,}/g, ' ').trim();
}

export function applyPolishFootballGlossary(text: string): string {
  if (!text) return '';
  let result = text;
  for (const [pattern, replacement] of POLISH_FOOTBALL_GLOSSARY) {
    result = result.replace(pattern, (matched) =>
      preserveInitialCase(matched, replacement)
    );
  }
  return cleanupStutteredPolish(result);
}

/* -------------------------------------------------------------------------- */
/*  4. Cache Key & Anti-Poisoning Validation                                  */
/* -------------------------------------------------------------------------- */

const INVALID_TRANSLATION_PATTERNS: RegExp[] = [
  /MYMEMORY\s+WARNING/i,
  /YOU\s+USED\s+ALL\s+AVAILABLE\s+FREE\s+TRANSLATIONS/i,
  /QUERY\s+LENGTH\s+LIMIT/i,
  /PLEASE\s+SELECT\s+TWO\s+DISTINCT\s+LANGUAGES/i,
  /INVALID\s+LANGUAGE\s+PAIR/i,
  /TOO\s+MANY\s+REQUESTS/i,
  /NEXT\s+AVAILABLE\s+IN/i,
  /^\s*<!doctype\s+html/i,
  /^\s*<html/i,
];

function normalizeForDiff(str: string): string {
  return str
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export function isValidTranslationResult(
  original: string,
  translated: string
): boolean {
  const cleanOut = cleanRawText(translated);
  const cleanOrig = cleanRawText(original);
  if (!cleanOut || cleanOut.length < 2) return false;
  if (INVALID_TRANSLATION_PATTERNS.some((re) => re.test(cleanOut))) {
    return false;
  }
  // CRITICAL: NEVER treat unchanged original text as a valid cached translation
  if (normalizeForDiff(cleanOut) === normalizeForDiff(cleanOrig)) {
    return false;
  }
  return true;
}

export function hashTranslationText(text: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    const c = text.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + (i & 0xff);
    h2 = Math.imul(h2, 0x01000193);
  }
  return `${(h1 >>> 0).toString(36)}_${(h2 >>> 0).toString(36)}_${text.length}`;
}

export function makeTranslationCacheKey(
  from: Language | 'auto',
  to: Language,
  text: string
): string {
  return `${from}->${to}::${hashTranslationText(text.trim())}`;
}

function hydrateMemoryCache(storage: StorageLike | null): void {
  if (memoryHydrated || !storage) return;
  ensureLegacyPurged(storage);
  memoryHydrated = true;
  try {
    const raw = storage.getItem(TRANSLATION_CACHE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, string>;
    if (!parsed || typeof parsed !== 'object') return;
    for (const [k, v] of Object.entries(parsed)) {
      if (
        typeof v === 'string' &&
        v.trim().length > 0 &&
        !INVALID_TRANSLATION_PATTERNS.some((re) => re.test(v))
      ) {
        memoryCache.set(k, v);
      }
    }
  } catch {
    // Ignore corrupted storage
  }
}

function readCachedTranslation(
  key: string,
  originalText: string,
  storage: StorageLike | null
): string | null {
  if (storage === getDefaultStorage()) {
    hydrateMemoryCache(storage);
    const hit = memoryCache.get(key);
    if (hit !== undefined && isValidTranslationResult(originalText, hit)) {
      return hit;
    }
  }
  if (!storage) return null;
  try {
    const raw = storage.getItem(TRANSLATION_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, string>;
    const value = parsed?.[key];
    if (
      typeof value === 'string' &&
      isValidTranslationResult(originalText, value)
    ) {
      if (storage === getDefaultStorage()) memoryCache.set(key, value);
      return value;
    }
    return null;
  } catch {
    return null;
  }
}

function writeCachedTranslation(
  key: string,
  originalText: string,
  translated: string,
  storage: StorageLike | null
): void {
  // CRITICAL GUARD: NEVER cache empty, warning, or untranslated/identical results
  if (!isValidTranslationResult(originalText, translated)) return;

  const isDefault = storage === getDefaultStorage();
  if (isDefault) {
    hydrateMemoryCache(storage);
    memoryCache.set(key, translated);
    if (memoryCache.size > MAX_CACHE_ENTRIES) {
      const oldestKey = memoryCache.keys().next().value;
      if (oldestKey) memoryCache.delete(oldestKey);
    }
  }
  if (!storage) return;
  try {
    let map: Record<string, string> = {};
    if (isDefault) {
      map = Object.fromEntries(memoryCache.entries());
    } else {
      const raw = storage.getItem(TRANSLATION_CACHE_KEY);
      if (raw) {
        map = JSON.parse(raw) as Record<string, string>;
      }
      map[key] = translated;
      const keys = Object.keys(map);
      if (keys.length > MAX_CACHE_ENTRIES) {
        for (const old of keys.slice(0, keys.length - MAX_CACHE_ENTRIES)) {
          delete map[old];
        }
      }
    }
    storage.setItem(TRANSLATION_CACHE_KEY, JSON.stringify(map));
  } catch {
    // Ignore localStorage quota limits gracefully
  }
}

/* -------------------------------------------------------------------------- */
/*  5. Sentence Chunking (< 450 chars) & Payload Parsers                      */
/* -------------------------------------------------------------------------- */

/**
 * Splits long RSS bodies into clean sentence chunks strictly under `maxChars`
 * (default 440 chars) while preserving paragraph boundaries.
 */
export function splitTextIntoChunks(
  text: string,
  maxChars: number = MAX_CHUNK_CHARS
): string[] {
  const cleaned = cleanRawText(text);
  if (!cleaned) return [];
  if (cleaned.length <= maxChars) return [cleaned];

  const paragraphs = cleaned.split(/\n{2,}/);
  const chunks: string[] = [];
  let current = '';

  const flush = () => {
    if (current.trim()) {
      chunks.push(current.trim());
      current = '';
    }
  };

  for (const para of paragraphs) {
    const trimmedPara = para.trim();
    if (!trimmedPara) continue;

    if (trimmedPara.length <= maxChars) {
      const candidate = current ? `${current}\n\n${trimmedPara}` : trimmedPara;
      if (candidate.length <= maxChars) {
        current = candidate;
      } else {
        flush();
        current = trimmedPara;
      }
      continue;
    }

    flush();
    const sentences = trimmedPara.split(/(?<=[.!?])\s+/);
    for (const sentence of sentences) {
      const s = sentence.trim();
      if (!s) continue;
      if (s.length > maxChars) {
        flush();
        const words = s.split(/\s+/);
        for (const w of words) {
          const nextWord = current ? `${current} ${w}` : w;
          if (nextWord.length <= maxChars) {
            current = nextWord;
          } else {
            flush();
            current = w;
          }
        }
        flush();
        continue;
      }
      const next = current ? `${current} ${s}` : s;
      if (next.length <= maxChars) {
        current = next;
      } else {
        flush();
        current = s;
      }
    }
    flush();
  }

  flush();
  return chunks;
}

/**
 * Concatenates ALL translated segments in Google Translate `translate_a/single`
 * JSON payload (`data[0].map(s => s[0]).join('')`) so multi-sentence bodies
 * are NEVER truncated after the first sentence.
 */
export function parseGoogleTranslatePayload(payload: unknown): string {
  if (!Array.isArray(payload) || !Array.isArray(payload[0])) {
    return '';
  }
  const segments = payload[0] as unknown[];
  const parts: string[] = [];
  for (const seg of segments) {
    if (Array.isArray(seg) && typeof seg[0] === 'string') {
      parts.push(seg[0]);
    }
  }
  return parts.join('').trim();
}

/* -------------------------------------------------------------------------- */
/*  6. Strict 3-Layer Free Translation Fallback (ZERO GEMINI)                 */
/* -------------------------------------------------------------------------- */

async function fetchJsonWithTimeout(
  url: string,
  fetchImpl: typeof fetch,
  timeoutMs: number
): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const text = await res.text();
    return JSON.parse(text) as unknown;
  } finally {
    clearTimeout(timer);
  }
}

let serverTranslateAvailable = true;

async function translateChunkViaSameOriginRelay(
  chunk: string,
  sourceLang: Language | 'auto',
  targetLang: Language,
  fetchImpl: typeof fetch,
  timeoutMs: number
): Promise<{ translated: string; succeeded: boolean }> {
  const fromLang =
    sourceLang === 'auto'
      ? targetLang === 'pl'
        ? 'en'
        : 'pl'
      : sourceLang;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl('/api/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: chunk, from: fromLang, to: targetLang }),
      signal: controller.signal,
    });
    if (res.status === 404 || res.status === 405) {
      serverTranslateAvailable = false;
      return { translated: chunk, succeeded: false };
    }
    if (!res.ok) {
      return { translated: chunk, succeeded: false };
    }
    const payload = (await res.json()) as {
      ok?: boolean;
      translatedText?: string;
    };
    const candidate = cleanRawText(payload?.translatedText ?? '');
    if (payload?.ok && isValidTranslationResult(chunk, candidate)) {
      return { translated: candidate, succeeded: true };
    }
  } catch {
    // Fall through cleanly to direct client-side layers
  } finally {
    clearTimeout(timer);
  }
  return { translated: chunk, succeeded: false };
}

async function translateSingleChunkThreeLayer(
  chunk: string,
  sourceLang: Language | 'auto',
  targetLang: Language,
  fetchImpl: typeof fetch,
  timeoutMs: number,
  allowSameOriginRelay = false
): Promise<{ translated: string; succeeded: boolean }> {
  // Fast zero-CORS same-origin free relay (Google gtx -> MyMemory -> Mozhi DuckDuckGo/Yandex/Reverso; ZERO Gemini)
  if (allowSameOriginRelay && serverTranslateAvailable) {
    const relayRes = await translateChunkViaSameOriginRelay(
      chunk,
      sourceLang,
      targetLang,
      fetchImpl,
      timeoutMs
    );
    if (relayRes.succeeded) {
      return relayRes;
    }
  }

  const googleUrl = `${GOOGLE_TRANSLATE_ENDPOINT}?client=gtx&sl=auto&tl=${encodeURIComponent(
    targetLang
  )}&dt=t&q=${encodeURIComponent(chunk)}`;

  // ATTEMPT 1: Direct Google Translate free gtx endpoint (all segments concatenated)
  try {
    const payload = await fetchJsonWithTimeout(googleUrl, fetchImpl, timeoutMs);
    const parsed = cleanRawText(parseGoogleTranslatePayload(payload));
    if (isValidTranslationResult(chunk, parsed)) {
      return { translated: parsed, succeeded: true };
    }
  } catch {
    // Fall through to Attempt 2
  }

  // ATTEMPT 2: Free MyMemory API (ignoring quota/warning strings)
  try {
    const myMemorySource =
      sourceLang === 'auto'
        ? targetLang === 'pl'
          ? 'en'
          : 'pl'
        : sourceLang;
    const myMemoryUrl = `${MYMEMORY_ENDPOINT}?q=${encodeURIComponent(
      chunk
    )}&langpair=${encodeURIComponent(myMemorySource)}|${encodeURIComponent(
      targetLang
    )}`;
    const payload = (await fetchJsonWithTimeout(
      myMemoryUrl,
      fetchImpl,
      timeoutMs
    )) as {
      responseStatus?: number | string;
      responseData?: { translatedText?: string };
    };
    const statusNum = Number(payload?.responseStatus ?? 200);
    const candidate = cleanRawText(payload?.responseData?.translatedText ?? '');
    if (statusNum === 200 && isValidTranslationResult(chunk, candidate)) {
      return { translated: candidate, succeeded: true };
    }
  } catch {
    // Fall through to Attempt 3
  }

  // ATTEMPT 3: Google Translate URL routed via AllOrigins raw proxy
  try {
    const proxyUrl = `${ALLORIGINS_RAW_PREFIX}${encodeURIComponent(googleUrl)}`;
    const payload = await fetchJsonWithTimeout(proxyUrl, fetchImpl, timeoutMs);
    const parsed = cleanRawText(parseGoogleTranslatePayload(payload));
    if (isValidTranslationResult(chunk, parsed)) {
      return { translated: parsed, succeeded: true };
    }
  } catch {
    // Fall through to CORS-enabled free DuckDuckGo mirror
  }

  // ATTEMPT 4 (live browser CORS safety net): Public CORS-enabled free DuckDuckGo mirror
  if (allowSameOriginRelay) {
    try {
      const fromLang =
        sourceLang === 'auto'
          ? targetLang === 'pl'
            ? 'en'
            : 'pl'
          : sourceLang;
      const ddgUrl = `https://mozhi.adminforge.de/api/translate?engine=duckduckgo&from=${encodeURIComponent(
        fromLang
      )}&to=${encodeURIComponent(targetLang)}&text=${encodeURIComponent(chunk)}`;
      const payload = (await fetchJsonWithTimeout(ddgUrl, fetchImpl, timeoutMs)) as {
        'translated-text'?: string;
      };
      const candidate = cleanRawText(payload?.['translated-text'] ?? '');
      if (isValidTranslationResult(chunk, candidate)) {
        return { translated: candidate, succeeded: true };
      }
    } catch {
      // All layers failed — do NOT cache!
    }
  }

  return { translated: chunk, succeeded: false };
}

/**
 * Primary free client-side translator (`translateText(text, targetLang)`).
 * Cleans HTML/entities, checks native Polish, splits into <450 char sentence chunks,
 * runs through our rate-limited 3-layer fallback, applies Polish football glossary,
 * and caches ONLY verified successful translations in `velogoal_trans_v4`.
 */
export async function translateText(
  text: string,
  targetLang: Language,
  options: TranslateOptions = {}
): Promise<{ text: string; translated: boolean }> {
  const cleaned = cleanRawText(text);
  if (!cleaned) return { text: '', translated: false };

  const sourceLang = options.sourceLang ?? 'auto';
  if (sourceLang !== 'auto' && sourceLang === targetLang) {
    return { text: cleaned, translated: true };
  }
  if (targetLang === 'pl' && isNativePolishText(cleaned)) {
    return { text: cleaned, translated: true };
  }

  const storage =
    options.storage !== undefined ? options.storage : getDefaultStorage();
  ensureLegacyPurged(storage);

  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? 8000;
  const batchPauseMs =
    options.batchPauseMs !== undefined
      ? options.batchPauseMs
      : options.fetchImpl
        ? 0
        : BATCH_PAUSE_MS;

  const cacheFrom: Language | 'auto' =
    sourceLang === 'auto'
      ? targetLang === 'pl'
        ? 'en'
        : 'pl'
      : sourceLang;
  const key = makeTranslationCacheKey(cacheFrom, targetLang, cleaned);

  const cached = readCachedTranslation(key, cleaned, storage);
  if (cached) {
    return { text: cached, translated: true };
  }

  const isDefaultStore = storage === getDefaultStorage();
  if (isDefaultStore && inFlightRequests.has(key)) {
    const pending = await inFlightRequests.get(key)!;
    return {
      text: pending,
      translated: isValidTranslationResult(cleaned, pending),
    };
  }

  const task = (async (): Promise<string> => {
    try {
      const chunks = splitTextIntoChunks(cleaned, MAX_CHUNK_CHARS);
      const translatedChunks: string[] = [];
      let anyChunkSucceeded = false;
      let allChunksSucceeded = true;

      for (const chunk of chunks) {
        const chunkKey = makeTranslationCacheKey(cacheFrom, targetLang, chunk);
        const chunkCached = readCachedTranslation(chunkKey, chunk, storage);
        if (chunkCached) {
          translatedChunks.push(chunkCached);
          anyChunkSucceeded = true;
          continue;
        }

        const allowSameOriginRelay =
          typeof window !== 'undefined' && !options.fetchImpl;
        const res = await withRateLimitSlot(
          () =>
            translateSingleChunkThreeLayer(
              chunk,
              cacheFrom,
              targetLang,
              fetchImpl,
              timeoutMs,
              allowSameOriginRelay
            ),
          batchPauseMs
        );

        if (res.succeeded) {
          const polished =
            targetLang === 'pl'
              ? applyPolishFootballGlossary(res.translated)
              : res.translated;
          if (isValidTranslationResult(chunk, polished)) {
            writeCachedTranslation(chunkKey, chunk, polished, storage);
            translatedChunks.push(polished);
            anyChunkSucceeded = true;
            continue;
          }
        }

        allChunksSucceeded = false;
        translatedChunks.push(chunk);
      }

      const combinedRaw = translatedChunks.join('\n\n').trim();
      const combined =
        targetLang === 'pl'
          ? applyPolishFootballGlossary(combinedRaw)
          : combinedRaw;

      if (
        anyChunkSucceeded &&
        allChunksSucceeded &&
        isValidTranslationResult(cleaned, combined)
      ) {
        writeCachedTranslation(key, cleaned, combined, storage);
        return combined;
      }

      if (anyChunkSucceeded && isValidTranslationResult(cleaned, combined)) {
        return combined;
      }

      return cleaned;
    } catch {
      // NEVER cache failed translations
      return cleaned;
    } finally {
      if (isDefaultStore) {
        inFlightRequests.delete(key);
      }
    }
  })();

  if (isDefaultStore) {
    inFlightRequests.set(key, task);
  }

  const finalOut = await task;
  return {
    text: finalOut,
    translated: isValidTranslationResult(cleaned, finalOut),
  };
}

/**
 * Backwards-compatible wrapper returning translated string directly.
 */
export async function translateTextFree(
  text: string,
  from: Language,
  to: Language,
  options: TranslateOptions = {}
): Promise<string> {
  const res = await translateText(text, to, { ...options, sourceLang: from });
  return res.text;
}

/* -------------------------------------------------------------------------- */
/*  7. Article & Transfer Translation + Progressive Priority Queue            */
/* -------------------------------------------------------------------------- */

function pickHighlightWord(title: string): string {
  const words = title
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .split(/\s+/)
    .filter((w) => w.length >= 5);
  return words[0] ?? '';
}

export function articleNeedsTranslation(
  article: NewsArticle,
  targetLang: Language
): boolean {
  if (article.aiEnhanced || article.translatedLangs?.[targetLang]) return false;
  const srcTitle = cleanRawText(article.title.en || article.title.pl);
  if (targetLang === 'pl') {
    if (article.titlePl && isValidTranslationResult(srcTitle, article.titlePl)) {
      return false;
    }
    if (
      article.originalLang === 'pl' ||
      isNativePolishText(srcTitle, article.sourceUrl, article.sourceName)
    ) {
      return false;
    }
    return true;
  }
  const srcLang: Language =
    article.originalLang ??
    (isNativePolishText(srcTitle, article.sourceUrl, article.sourceName)
      ? 'pl'
      : 'en');
  return srcLang !== targetLang;
}

export function transferNeedsTranslation(
  transfer: TransferRumor,
  targetLang: Language
): boolean {
  if (transfer.translatedLangs?.[targetLang]) return false;
  const srcHeadline = cleanRawText(
    transfer.headline?.en || transfer.headline?.pl || transfer.playerName
  );
  if (targetLang === 'pl') {
    if (
      transfer.titlePl &&
      isValidTranslationResult(srcHeadline, transfer.titlePl)
    ) {
      return false;
    }
    if (
      transfer.originalLang === 'pl' ||
      isNativePolishText(srcHeadline, transfer.sourceUrl, transfer.sourceName)
    ) {
      return false;
    }
    return true;
  }
  const srcLang: Language =
    transfer.originalLang ??
    (isNativePolishText(srcHeadline, transfer.sourceUrl, transfer.sourceName)
      ? 'pl'
      : 'en');
  return srcLang !== targetLang;
}

/**
 * Safe display helpers for UI components so Polish mode strictly prefers
 * `titlePl`, `summaryPl`, and `bodyPl` with clean HTML-stripped fallbacks.
 */
export function getArticleDisplayTitle(
  article: NewsArticle,
  lang: Language
): string {
  if (lang === 'pl') {
    return cleanRawText(article.titlePl || article.title.pl || article.title.en);
  }
  return cleanRawText(article.title.en || article.title.pl);
}

export function getArticleDisplaySummary(
  article: NewsArticle,
  lang: Language
): string {
  if (lang === 'pl') {
    return cleanRawText(
      article.summaryPl || article.teaser.pl || article.teaser.en
    );
  }
  return cleanRawText(article.teaser.en || article.teaser.pl);
}

export function getArticleDisplayBody(
  article: NewsArticle,
  lang: Language
): string {
  if (lang === 'pl') {
    return cleanRawText(
      article.bodyPl ||
        article.summary.pl ||
        article.summaryPl ||
        article.teaser.pl ||
        article.summary.en
    );
  }
  return cleanRawText(article.summary.en || article.teaser.en || article.summary.pl);
}

export function getTransferDisplayTitle(
  transfer: TransferRumor,
  lang: Language
): string {
  if (lang === 'pl') {
    return cleanRawText(
      transfer.titlePl ||
        transfer.headline?.pl ||
        transfer.headline?.en ||
        transfer.playerName
    );
  }
  return cleanRawText(
    transfer.headline?.en || transfer.headline?.pl || transfer.playerName
  );
}

export function getTransferDisplaySummary(
  transfer: TransferRumor,
  lang: Language
): string {
  if (lang === 'pl') {
    return cleanRawText(
      transfer.summaryPl ||
        transfer.sourceNote.pl ||
        transfer.aiJustification?.pl ||
        transfer.sourceNote.en
    );
  }
  return cleanRawText(
    transfer.sourceNote.en ||
      transfer.aiJustification?.en ||
      transfer.sourceNote.pl
  );
}

/**
 * Translates an entire NewsArticle (title, short teaser, full RSS body,
 * and takeaways) into `targetLang`. Leaves native Polish articles untouched in PL!
 */
export async function translateArticleFree(
  article: NewsArticle,
  targetLang: Language,
  options: TranslateOptions = {}
): Promise<NewsArticle> {
  const rawTitle = cleanRawText(article.title[article.originalLang ?? 'en'] || article.title.en || article.title.pl);
  const detectedSourceLang: Language = isNativePolishText(
    rawTitle,
    article.sourceUrl,
    article.sourceName
  )
    ? 'pl'
    : (article.originalLang ?? 'en');

  if (detectedSourceLang === targetLang) {
    if (targetLang === 'pl' && (!article.titlePl || !article.bodyPl)) {
      const cleanedTitle = cleanRawText(article.title.pl || article.title.en);
      const cleanedTeaser = cleanRawText(article.teaser.pl || article.teaser.en);
      const cleanedBody = cleanRawText(article.summary.pl || article.summary.en);
      return {
        ...article,
        originalLang: 'pl',
        titlePl: cleanedTitle,
        summaryPl: cleanedTeaser,
        bodyPl: cleanedBody,
        title: { ...article.title, pl: cleanedTitle },
        teaser: { ...article.teaser, pl: cleanedTeaser },
        summary: { ...article.summary, pl: cleanedBody },
      };
    }
    return article;
  }

  if (article.translatedLangs?.[targetLang] || article.aiEnhanced) {
    return article;
  }

  const srcTitle = cleanRawText(
    article.title[detectedSourceLang] || article.title[targetLang]
  );
  const srcTeaser = cleanRawText(
    article.teaser[detectedSourceLang] || article.teaser[targetLang]
  );
  const srcSummary = cleanRawText(
    article.summary[detectedSourceLang] || article.summary[targetLang]
  );

  // Translate sequentially per article so we stay strictly within anti-blocking limits
  const titleRes = await translateText(srcTitle, targetLang, {
    ...options,
    sourceLang: detectedSourceLang,
  });

  const summaryRes =
    srcSummary && srcSummary !== srcTitle
      ? await translateText(srcSummary, targetLang, {
          ...options,
          sourceLang: detectedSourceLang,
        })
      : titleRes;

  const teaserSameAsSummary =
    !srcTeaser ||
    srcTeaser === srcSummary ||
    (srcSummary.startsWith(srcTeaser.replace(/…$/, '')) && srcTeaser.length <= 260);

  let teaserText = summaryRes.text;
  let teaserTranslated = summaryRes.translated;
  if (teaserSameAsSummary) {
    teaserText =
      summaryRes.text.length > 235
        ? `${summaryRes.text.slice(0, 232).trim()}…`
        : summaryRes.text;
  } else if (srcTeaser === srcTitle) {
    teaserText = titleRes.text;
    teaserTranslated = titleRes.translated;
  } else {
    const tRes = await translateText(srcTeaser, targetLang, {
      ...options,
      sourceLang: detectedSourceLang,
    });
    teaserText = tRes.text;
    teaserTranslated = tRes.translated;
  }

  const translatedSentences = summaryRes.text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 16);

  const nextTakeaways: string[] = [];
  for (const s of translatedSentences.slice(0, 2)) {
    nextTakeaways.push(s);
  }
  nextTakeaways.push(
    targetLang === 'pl'
      ? `Źródło: ${article.sourceName} · ${article.publishedAgo.pl}.`
      : `Source: ${article.sourceName} · ${article.publishedAgo.en}.`
  );

  const didTranslate =
    titleRes.translated || summaryRes.translated || teaserTranslated;

  return {
    ...article,
    originalLang: detectedSourceLang,
    title: {
      ...article.title,
      [targetLang]: titleRes.text,
    },
    imageAlt: {
      ...article.imageAlt,
      [targetLang]: titleRes.text,
    },
    highlightWord: {
      ...article.highlightWord,
      [targetLang]: pickHighlightWord(titleRes.text),
    },
    teaser: {
      ...article.teaser,
      [targetLang]: teaserText,
    },
    summary: {
      ...article.summary,
      [targetLang]: summaryRes.text,
    },
    takeaways: {
      ...article.takeaways,
      [targetLang]: nextTakeaways,
    },
    ...(targetLang === 'pl' && didTranslate
      ? {
          titlePl: titleRes.text,
          summaryPl: teaserText,
          bodyPl: summaryRes.text,
        }
      : {}),
    translatedLangs: didTranslate
      ? { ...(article.translatedLangs ?? {}), [targetLang]: true }
      : article.translatedLangs,
  };
}

/**
 * Translates a TransferRumor headline, sourceNote, and aiJustification into `targetLang`.
 * Leaves native Polish transfers untouched in PL!
 */
export async function translateTransferFree(
  transfer: TransferRumor,
  targetLang: Language,
  options: TranslateOptions = {}
): Promise<TransferRumor> {
  const rawHeadline = cleanRawText(
    transfer.headline?.[transfer.originalLang ?? 'en'] ||
      transfer.headline?.en ||
      transfer.headline?.pl ||
      transfer.playerName
  );

  const detectedSourceLang: Language = isNativePolishText(
    rawHeadline,
    transfer.sourceUrl,
    transfer.sourceName
  )
    ? 'pl'
    : (transfer.originalLang ?? 'en');

  if (detectedSourceLang === targetLang) {
    if (targetLang === 'pl' && (!transfer.titlePl || !transfer.summaryPl)) {
      const cleanTitle = cleanRawText(
        transfer.headline?.pl || transfer.playerName
      );
      const cleanNote = cleanRawText(
        transfer.sourceNote.pl || transfer.sourceNote.en
      );
      return {
        ...transfer,
        originalLang: 'pl',
        titlePl: cleanTitle,
        summaryPl: cleanNote,
        headline: {
          pl: cleanTitle,
          en: transfer.headline?.en || cleanTitle,
        },
        sourceNote: {
          ...transfer.sourceNote,
          pl: cleanNote,
        },
      };
    }
    return transfer;
  }

  if (transfer.translatedLangs?.[targetLang]) {
    return transfer;
  }

  const srcHeadline = cleanRawText(
    transfer.headline?.[detectedSourceLang] || transfer.playerName
  );
  const srcNote = cleanRawText(
    transfer.sourceNote[detectedSourceLang] ||
      transfer.aiJustification?.[detectedSourceLang] ||
      transfer.sourceNote[targetLang]
  );

  const headlineRes = await translateText(srcHeadline, targetLang, {
    ...options,
    sourceLang: detectedSourceLang,
  });

  const noteRes =
    srcNote && srcNote !== srcHeadline
      ? await translateText(srcNote, targetLang, {
          ...options,
          sourceLang: detectedSourceLang,
        })
      : headlineRes;

  const didTranslate = headlineRes.translated || noteRes.translated;

  return {
    ...transfer,
    originalLang: detectedSourceLang,
    headline: {
      pl:
        targetLang === 'pl'
          ? headlineRes.text
          : transfer.headline?.pl || transfer.playerName,
      en:
        targetLang === 'en'
          ? headlineRes.text
          : transfer.headline?.en || transfer.playerName,
    },
    sourceNote: {
      ...transfer.sourceNote,
      [targetLang]: noteRes.text,
    },
    ...(transfer.aiJustification
      ? {
          aiJustification: {
            ...transfer.aiJustification,
            [targetLang]: noteRes.text,
          },
        }
      : {}),
    ...(targetLang === 'pl' && didTranslate
      ? {
          titlePl: headlineRes.text,
          summaryPl: noteRes.text,
        }
      : {}),
    translatedLangs: didTranslate
      ? { ...(transfer.translatedLangs ?? {}), [targetLang]: true }
      : transfer.translatedLangs,
  };
}

/**
 * Throttled progressive article batch translator:
 * - Translates top visible priority items (Hero + top 10 visible) FIRST
 * - Max 2-3 requests concurrently with a 180ms pause between batches
 * - Fires `onItemTranslated` immediately as each article completes so UI flips live!
 */
export async function translateArticlesBatchFree(
  articles: NewsArticle[],
  targetLang: Language,
  options: TranslateOptions & {
    concurrency?: number;
    priorityIds?: string[];
    signal?: { cancelled: boolean };
    onItemTranslated?: (updated: NewsArticle) => void;
  } = {}
): Promise<NewsArticle[]> {
  const concurrency = Math.max(1, Math.min(3, options.concurrency ?? 2));
  const pauseMs =
    options.batchPauseMs !== undefined
      ? options.batchPauseMs
      : options.fetchImpl
        ? 0
        : BATCH_PAUSE_MS;
  const priorityRank = new Map<string, number>();
  (options.priorityIds ?? []).forEach((id, idx) => {
    priorityRank.set(id, idx);
  });

  const results = [...articles];
  const queueIndices = articles
    .map((a, idx) => ({ a, idx }))
    .filter(({ a }) => articleNeedsTranslation(a, targetLang))
    .sort((x, y) => {
      if (x.a.isHero !== y.a.isHero) return x.a.isHero ? -1 : 1;
      const rx = priorityRank.has(x.a.id) ? priorityRank.get(x.a.id)! : 9999;
      const ry = priorityRank.has(y.a.id) ? priorityRank.get(y.a.id)! : 9999;
      if (rx !== ry) return rx - ry;
      return (y.a.topScore ?? 0) - (x.a.topScore ?? 0);
    })
    .map(({ idx }) => idx);

  for (let i = 0; i < queueIndices.length; i += concurrency) {
    if (options.signal?.cancelled) break;
    const batch = queueIndices.slice(i, i + concurrency);
    await Promise.all(
      batch.map(async (idx) => {
        if (options.signal?.cancelled) return;
        const updated = await translateArticleFree(
          results[idx],
          targetLang,
          options
        );
        results[idx] = updated;
        if (!options.signal?.cancelled) {
          options.onItemTranslated?.(updated);
        }
      })
    );
    if (i + concurrency < queueIndices.length && pauseMs > 0) {
      await sleep(pauseMs);
    }
  }

  return results;
}

/**
 * Throttled progressive transfer batch translator (max 2-3 per batch, 180ms pause).
 */
export async function translateTransfersBatchFree(
  transfers: TransferRumor[],
  targetLang: Language,
  options: TranslateOptions & {
    concurrency?: number;
    signal?: { cancelled: boolean };
    onItemTranslated?: (updated: TransferRumor) => void;
  } = {}
): Promise<TransferRumor[]> {
  const concurrency = Math.max(1, Math.min(3, options.concurrency ?? 2));
  const pauseMs =
    options.batchPauseMs !== undefined
      ? options.batchPauseMs
      : options.fetchImpl
        ? 0
        : BATCH_PAUSE_MS;

  const results = [...transfers];
  const queueIndices = transfers
    .map((tr, idx) => ({ tr, idx }))
    .filter(({ tr }) => transferNeedsTranslation(tr, targetLang))
    .sort((x, y) => {
      if (x.tr.isSpotlight !== y.tr.isSpotlight) return x.tr.isSpotlight ? -1 : 1;
      return y.tr.reliability - x.tr.reliability;
    })
    .map(({ idx }) => idx);

  for (let i = 0; i < queueIndices.length; i += concurrency) {
    if (options.signal?.cancelled) break;
    const batch = queueIndices.slice(i, i + concurrency);
    await Promise.all(
      batch.map(async (idx) => {
        if (options.signal?.cancelled) return;
        const updated = await translateTransferFree(
          results[idx],
          targetLang,
          options
        );
        results[idx] = updated;
        if (!options.signal?.cancelled) {
          options.onItemTranslated?.(updated);
        }
      })
    );
    if (i + concurrency < queueIndices.length && pauseMs > 0) {
      await sleep(pauseMs);
    }
  }

  return results;
}

export function resetTranslatorMemoryCacheForTests(): void {
  memoryCache.clear();
  memoryHydrated = false;
  legacyPurged = false;
  inFlightRequests.clear();
}
