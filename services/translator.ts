import type { Language, NewsArticle, TransferRumor } from '../src/types/portal';

/**
 * FREE BROWSER-ACCESSIBLE TRANSLATION SERVICE (ZERO GEMINI TOKENS)
 * Uses the public Google Translate gtx endpoint with smart chunking
 * and permanent localStorage caching so no text is ever translated twice.
 */
export const TRANSLATION_CACHE_KEY = 'pitchpulse_free_translations_v1';
const MAX_CACHE_ENTRIES = 2500;
const MAX_CHUNK_CHARS = 1350;
const GOOGLE_TRANSLATE_ENDPOINT =
  'https://translate.googleapis.com/translate_a/single';

export type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

export interface TranslateOptions {
  storage?: StorageLike | null;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

const memoryCache = new Map<string, string>();
let memoryHydrated = false;
const inFlightRequests = new Map<string, Promise<string>>();

function getDefaultStorage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function hashTranslationText(text: string): string {
  // Fast deterministic 64-bit-ish dual FNV-1a hex hash for compact permanent cache keys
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
  from: Language,
  to: Language,
  text: string
): string {
  return `${from}->${to}::${hashTranslationText(text.trim())}`;
}

function hydrateMemoryCache(storage: StorageLike | null): void {
  if (memoryHydrated || !storage) return;
  memoryHydrated = true;
  try {
    const raw = storage.getItem(TRANSLATION_CACHE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, string>;
    if (!parsed || typeof parsed !== 'object') return;
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'string' && v.length > 0) {
        memoryCache.set(k, v);
      }
    }
  } catch {
    // Ignore corrupted storage
  }
}

function readCachedTranslation(
  key: string,
  storage: StorageLike | null
): string | null {
  if (storage === getDefaultStorage()) {
    hydrateMemoryCache(storage);
    const hit = memoryCache.get(key);
    if (hit !== undefined) return hit;
  }
  if (!storage) return null;
  try {
    const raw = storage.getItem(TRANSLATION_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, string>;
    const value = parsed?.[key];
    if (typeof value === 'string' && value.length > 0) {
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
  translated: string,
  storage: StorageLike | null
): void {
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

/**
 * Splits long RSS bodies into clean chunks along paragraph / sentence boundaries
 * so every request stays well under URL length limits while preserving structure.
 */
export function splitTextIntoChunks(
  text: string,
  maxChars: number = MAX_CHUNK_CHARS
): string[] {
  const cleaned = text.trim();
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

    // Long paragraph: split by sentence boundaries
    flush();
    const sentences = trimmedPara.split(/(?<=[.!?])\s+/);
    for (const sentence of sentences) {
      const s = sentence.trim();
      if (!s) continue;
      if (s.length > maxChars) {
        // Hard word split for exceptionally long run-on sentences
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
 * Extracts translated text cleanly from Google Translate `translate_a/single` JSON payload:
 * shape: [ [ [translatedSegment, originalSegment, ...], ... ], ... ]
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

async function translateSingleChunk(
  chunk: string,
  from: Language,
  to: Language,
  fetchImpl: typeof fetch,
  timeoutMs: number,
  useSameOriginRelay: boolean
): Promise<string> {
  if (useSameOriginRelay) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchImpl('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: chunk, from, to }),
        signal: controller.signal,
      });
      if (res.ok) {
        const json = (await res.json()) as {
          ok?: boolean;
          translatedText?: string;
        };
        if (json.ok && json.translatedText && json.translatedText.trim()) {
          return json.translatedText.trim();
        }
      }
      throw new Error(`Relay translate failed (${res.status})`);
    } finally {
      clearTimeout(timer);
    }
  }

  const url = `${GOOGLE_TRANSLATE_ENDPOINT}?client=gtx&sl=${encodeURIComponent(
    from
  )}&tl=${encodeURIComponent(to)}&dt=t&q=${encodeURIComponent(chunk)}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`Translate HTTP ${res.status}`);
    }
    const json: unknown = await res.json();
    const translated = parseGoogleTranslatePayload(json);
    if (!translated) {
      throw new Error('Empty translation payload');
    }
    return translated;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Translates any string from `from` -> `to` using Google Translate free gtx endpoint
 * (via same-origin zero-CORS relay in the browser) with permanent localStorage caching
 * and in-flight deduplication. Never uses Gemini tokens.
 * Never throws: falls back cleanly to original text on transient network errors
 * (without poisoning the cache).
 */
export async function translateTextFree(
  text: string,
  from: Language,
  to: Language,
  options: TranslateOptions = {}
): Promise<string> {
  const trimmed = (text ?? '').trim();
  if (!trimmed || from === to) return trimmed;

  const storage =
    options.storage !== undefined ? options.storage : getDefaultStorage();
  const fetchImpl = options.fetchImpl ?? fetch;
  const useSameOriginRelay =
    !options.fetchImpl && typeof window !== 'undefined';
  const timeoutMs = options.timeoutMs ?? 8000;
  const key = makeTranslationCacheKey(from, to, trimmed);

  const cached = readCachedTranslation(key, storage);
  if (cached) return cached;

  const isDefaultStore = storage === getDefaultStorage();
  if (isDefaultStore && inFlightRequests.has(key)) {
    return inFlightRequests.get(key)!;
  }

  const task = (async () => {
    try {
      const chunks = splitTextIntoChunks(trimmed, MAX_CHUNK_CHARS);
      const translatedChunks: string[] = [];
      for (const chunk of chunks) {
        const chunkKey = makeTranslationCacheKey(from, to, chunk);
        const chunkCached = readCachedTranslation(chunkKey, storage);
        if (chunkCached) {
          translatedChunks.push(chunkCached);
          continue;
        }
        const out = await translateSingleChunk(
          chunk,
          from,
          to,
          fetchImpl,
          timeoutMs,
          useSameOriginRelay
        );
        writeCachedTranslation(chunkKey, out, storage);
        translatedChunks.push(out);
      }

      const combined = translatedChunks.join('\n\n').trim();
      if (combined) {
        writeCachedTranslation(key, combined, storage);
        return combined;
      }
      return trimmed;
    } catch {
      // Do NOT cache failed translations so a subsequent retry can succeed
      return trimmed;
    } finally {
      if (isDefaultStore) {
        inFlightRequests.delete(key);
      }
    }
  })();

  if (isDefaultStore) {
    inFlightRequests.set(key, task);
  }
  return task;
}

function pickHighlightWord(title: string): string {
  const words = title
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .split(/\s+/)
    .filter((w) => w.length >= 5);
  return words[0] ?? '';
}

/**
 * Translates an entire NewsArticle (title, short lead/teaser, full RSS summary body,
 * and takeaways) into `targetLang` using free cached translation.
 * Leaves native articles (`originalLang === targetLang`) completely untouched!
 */
export async function translateArticleFree(
  article: NewsArticle,
  targetLang: Language,
  options: TranslateOptions = {}
): Promise<NewsArticle> {
  const sourceLang: Language = article.originalLang ?? 'en';
  if (sourceLang === targetLang) return article;
  if (article.translatedLangs?.[targetLang] || article.aiEnhanced) {
    return article;
  }

  const srcTitle = article.title[sourceLang] || article.title[targetLang];
  const srcTeaser = article.teaser[sourceLang] || article.teaser[targetLang];
  const srcSummary = article.summary[sourceLang] || article.summary[targetLang];

  // Translate title, teaser, and full RSS body cleanly (deduping if teaser === summary)
  const [trTitle, trSummary] = await Promise.all([
    translateTextFree(srcTitle, sourceLang, targetLang, options),
    translateTextFree(srcSummary, sourceLang, targetLang, options),
  ]);

  const trTeaser =
    srcTeaser.trim() === srcSummary.trim()
      ? trSummary.slice(0, 240)
      : await translateTextFree(srcTeaser, sourceLang, targetLang, options);

  // Build fresh factual takeaways in targetLang from the translated summary sentences
  const translatedSentences = trSummary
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

  const didChange =
    trTitle !== srcTitle || trSummary !== srcSummary || trTeaser !== srcTeaser;

  return {
    ...article,
    title: {
      ...article.title,
      [targetLang]: trTitle,
    },
    imageAlt: {
      ...article.imageAlt,
      [targetLang]: trTitle,
    },
    highlightWord: {
      ...article.highlightWord,
      [targetLang]: pickHighlightWord(trTitle),
    },
    teaser: {
      ...article.teaser,
      [targetLang]: trTeaser,
    },
    summary: {
      ...article.summary,
      [targetLang]: trSummary,
    },
    takeaways: {
      ...article.takeaways,
      [targetLang]: nextTakeaways,
    },
    translatedLangs: didChange
      ? { ...(article.translatedLangs ?? {}), [targetLang]: true }
      : article.translatedLangs,
  };
}

/**
 * Translates a TransferRumor headline and note into `targetLang` when its source
 * language differs from `targetLang`. Leaves native items untouched.
 */
export async function translateTransferFree(
  transfer: TransferRumor,
  targetLang: Language,
  options: TranslateOptions = {}
): Promise<TransferRumor> {
  const sourceLang: Language = transfer.originalLang ?? 'en';
  if (sourceLang === targetLang) return transfer;

  const srcHeadline = transfer.headline?.[sourceLang] || transfer.playerName;
  const srcNote = transfer.sourceNote[sourceLang] || transfer.sourceNote[targetLang];

  const [trHeadline, trNote] = await Promise.all([
    translateTextFree(srcHeadline, sourceLang, targetLang, options),
    translateTextFree(srcNote, sourceLang, targetLang, options),
  ]);

  return {
    ...transfer,
    headline: {
      pl:
        targetLang === 'pl'
          ? trHeadline
          : transfer.headline?.pl || transfer.playerName,
      en:
        targetLang === 'en'
          ? trHeadline
          : transfer.headline?.en || transfer.playerName,
    },
    sourceNote: {
      ...transfer.sourceNote,
      [targetLang]: trNote,
    },
  };
}

/**
 * Translates an array of articles with bounded concurrency so UI updates stay fast
 * and Google Translate stays happy.
 */
export async function translateArticlesBatchFree(
  articles: NewsArticle[],
  targetLang: Language,
  options: TranslateOptions & {
    concurrency?: number;
    onItemTranslated?: (updated: NewsArticle) => void;
  } = {}
): Promise<NewsArticle[]> {
  const concurrency = Math.max(1, options.concurrency ?? 4);
  const results = [...articles];
  const queueIndices = articles
    .map((a, idx) => ({ a, idx }))
    .filter(
      ({ a }) =>
        (a.originalLang ?? 'en') !== targetLang &&
        !a.translatedLangs?.[targetLang] &&
        !a.aiEnhanced
    )
    .sort((x, y) => {
      if (x.a.isHero !== y.a.isHero) return x.a.isHero ? -1 : 1;
      return (y.a.topScore ?? 0) - (x.a.topScore ?? 0);
    })
    .map(({ idx }) => idx);

  let cursor = 0;

  async function worker() {
    while (cursor < queueIndices.length) {
      const idx = queueIndices[cursor];
      cursor += 1;
      const updated = await translateArticleFree(
        results[idx],
        targetLang,
        options
      );
      results[idx] = updated;
      options.onItemTranslated?.(updated);
    }
  }

  const workers = Array.from(
    { length: Math.min(concurrency, queueIndices.length) },
    () => worker()
  );
  await Promise.all(workers);
  return results;
}

export async function translateTransfersBatchFree(
  transfers: TransferRumor[],
  targetLang: Language,
  options: TranslateOptions & {
    concurrency?: number;
    onItemTranslated?: (updated: TransferRumor) => void;
  } = {}
): Promise<TransferRumor[]> {
  const concurrency = Math.max(1, options.concurrency ?? 4);
  const results = [...transfers];
  const queueIndices = transfers
    .map((tr, idx) => ({ tr, idx }))
    .filter(({ tr }) => (tr.originalLang ?? 'en') !== targetLang)
    .map(({ idx }) => idx);

  let cursor = 0;
  async function worker() {
    while (cursor < queueIndices.length) {
      const idx = queueIndices[cursor];
      cursor += 1;
      const updated = await translateTransferFree(
        results[idx],
        targetLang,
        options
      );
      results[idx] = updated;
      options.onItemTranslated?.(updated);
    }
  }

  const workers = Array.from(
    { length: Math.min(concurrency, queueIndices.length) },
    () => worker()
  );
  await Promise.all(workers);
  return results;
}

export function resetTranslatorMemoryCacheForTests(): void {
  memoryCache.clear();
  memoryHydrated = false;
  inFlightRequests.clear();
}
