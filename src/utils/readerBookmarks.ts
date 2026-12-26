import type { Language, NewsArticle, TransferRumor } from '../types/portal';
import {
  getArticleDisplayBody,
  getArticleDisplaySummary,
  getArticleDisplayTitle,
} from '../../services/translator';
import {
  getSafeLocalStorage,
  safeGetItem,
  safeGetJson,
  safeSetItem,
  safeSetJson,
} from './safeStorage';

export const BOOKMARKS_STORAGE_KEY = 'pitchpulse_bookmarks_v1';
export const NIGHT_READING_STORAGE_KEY = 'pitchpulse_night_reading_v1';
const MAX_SAVED_BOOKMARKS = 60;

export type SavedBookmarkItem =
  | {
      id: string; // `news:${article.id}`
      kind: 'news';
      sourceId: string;
      savedAt: string;
      article: NewsArticle;
    }
  | {
      id: string; // `transfer:${transfer.id}`
      kind: 'transfer';
      sourceId: string;
      savedAt: string;
      transfer: TransferRumor;
    };

const SOURCE_PREFIX_RE = /^(źródło|source)\s*:/i;
const CTA_NOISE_RE = /^(kliknij|click\s|czytaj\s+więcej|read\s+more)/i;

/**
 * Pure zero-token sentence splitter for "Szybki skrót (10s)" / "Quick Summary".
 * Extracts 3 clean, non-redundant factual bullet points directly from translated RSS text.
 */
export function extractQuickSummaryBullets(
  article: NewsArticle,
  lang: Language
): [string, string, string] {
  const candidates: string[] = [];

  const pushClean = (raw: string) => {
    const cleaned = raw
      .replace(/\s+/g, ' ')
      .replace(/^[•\-–—*]+\s*/, '')
      .trim();
    if (cleaned.length < 18) return;
    if (SOURCE_PREFIX_RE.test(cleaned) || CTA_NOISE_RE.test(cleaned)) return;
    const norm = cleaned.toLowerCase();
    if (
      candidates.some(
        (existing) =>
          existing.toLowerCase() === norm ||
          existing.toLowerCase().includes(norm) ||
          norm.includes(existing.toLowerCase())
      )
    ) {
      return;
    }
    candidates.push(cleaned);
  };

  // 1. First mine sentences directly from the translated full body & summary
  const combinedProse = [
    getArticleDisplayBody(article, lang),
    getArticleDisplaySummary(article, lang),
  ]
    .filter(Boolean)
    .join('\n');

  const rawSentences = combinedProse
    .split(/\n+|(?<=[.!?])\s+(?=[A-ZĄĆĘŁŃÓŚŹŻ„"0-9])/)
    .map((s) => s.trim())
    .filter(Boolean);

  for (const sentence of rawSentences) {
    if (candidates.length >= 3) break;
    pushClean(sentence);
  }

  // 2. Supplement with any pre-parsed factual takeaways if summary was very short
  for (const t of article.takeaways?.[lang] ?? []) {
    if (candidates.length >= 3) break;
    pushClean(t);
  }

  // 3. Honest metadata fallbacks (never fabricated claims)
  const fallback1 = getArticleDisplayTitle(article, lang);
  const fallback2 =
    lang === 'pl'
      ? `Zweryfikowana depesza z redakcji ${article.sourceName}${article.sourceHandle ? ` (${article.sourceHandle})` : ''} · ${article.publishedAgo.pl}.`
      : `Verified dispatch from ${article.sourceName}${article.sourceHandle ? ` (${article.sourceHandle})` : ''} · ${article.publishedAgo.en}.`;
  const fallback3 =
    lang === 'pl'
      ? 'Pełna treść depeszy oraz link do oryginalnego źródła dostępne w zakładce „Pełny artykuł”.'
      : 'Complete translated dispatch and direct link to the original report are available in "Full Story".';

  for (const fb of [fallback1, fallback2, fallback3]) {
    if (candidates.length >= 3 && candidates[2]) break;
    const cleaned = fb.trim();
    if (
      cleaned &&
      !candidates.some((c) => c.toLowerCase() === cleaned.toLowerCase())
    ) {
      candidates.push(cleaned);
    }
  }

  return [
    candidates[0] ?? fallback1,
    candidates[1] ?? fallback2,
    candidates[2] ?? fallback3,
  ];
}

const ABBREVIATION_END_RE =
  /(?:^|[\s(])(?:r|m\.in|np|ok|tj|tzw|ul|dr|prof|vs|mln|tys|godz|min|pkt|im|św|nr)\.$/i;

/**
 * Extracts up to 3 crisp, deduplicated sentences from the article's displayed
 * summary/body for the "W skrócie (15 sek.)" box above article paragraphs.
 * Returns [] if the article has fewer than 2 distinct sentences so short blurbs
 * are never duplicated.
 */
export function extractStrictTldrBullets(
  article: NewsArticle,
  lang: Language
): string[] {
  const combined = (
    getArticleDisplayBody(article, lang) ||
    getArticleDisplaySummary(article, lang)
  ).trim();

  const rawParts = combined
    .replace(/\r\n/g, '\n')
    .split(/\n+|(?<=[.!?])\s+(?=[A-ZĄĆĘŁŃÓŚŹŻ„"0-9])/)
    .map((s) =>
      s
        .replace(/\s+/g, ' ')
        .replace(/^[•\-–—*]+\s*/, '')
        .trim()
    )
    .filter(Boolean);

  // Re-join any split caused by common Polish/English abbreviations (e.g., "w 2026 r. Real...")
  const rawSentences: string[] = [];
  for (const part of rawParts) {
    if (
      rawSentences.length > 0 &&
      ABBREVIATION_END_RE.test(rawSentences[rawSentences.length - 1])
    ) {
      rawSentences[rawSentences.length - 1] = `${rawSentences[rawSentences.length - 1]} ${part}`;
    } else {
      rawSentences.push(part);
    }
  }

  const unique: string[] = [];
  for (const raw of rawSentences) {
    if (unique.length >= 3) break;
    if (raw.length < 20) continue;
    if (SOURCE_PREFIX_RE.test(raw) || CTA_NOISE_RE.test(raw)) continue;

    // Never cut words in half if a single sentence is unusually long
    let clean = raw;
    if (clean.length > 210) {
      const sliced = clean.slice(0, 207);
      const lastSpace = sliced.lastIndexOf(' ');
      clean = `${(lastSpace > 80 ? sliced.slice(0, lastSpace) : sliced).replace(/[,;:\-–—]+$/, '').trim()}…`;
    }

    const norm = clean.toLowerCase();
    const isDuplicate = unique.some(
      (existing) =>
        existing.toLowerCase() === norm ||
        existing.toLowerCase().includes(norm) ||
        norm.includes(existing.toLowerCase())
    );
    if (!isDuplicate) {
      unique.push(clean);
    }
  }

  return unique.length >= 2 ? unique : [];
}

/**
 * Formats translated RSS prose into crisp, airy editorial paragraphs
 * (2–3 sentences per paragraph if the source feed arrived as a single wall of text).
 */
export function splitEditorialParagraphs(text: string): string[] {
  const normalized = (text || '').replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  // If the feed already contains multiple explicit paragraphs, preserve them
  const explicit = normalized
    .split(/\n{2,}/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter((p) => p.length > 0);

  if (explicit.length >= 2) {
    return explicit;
  }

  // Otherwise group sentences cleanly into 2-sentence magazine paragraphs
  const sentences = normalized
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+(?=[A-ZĄĆĘŁŃÓŚŹŻ„"0-9])/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (sentences.length <= 2) {
    return [normalized.replace(/\s+/g, ' ')];
  }

  const paragraphs: string[] = [];
  for (let i = 0; i < sentences.length; i += 2) {
    paragraphs.push(sentences.slice(i, i + 2).join(' '));
  }
  return paragraphs;
}

export function readNightReadingPref(
  storage?: Pick<Storage, 'getItem'>
): boolean {
  const store = storage ?? getSafeLocalStorage();
  if (!store) return false;
  return safeGetItem(NIGHT_READING_STORAGE_KEY, store) === 'true';
}

export function writeNightReadingPref(
  enabled: boolean,
  storage?: Pick<Storage, 'setItem'>
): void {
  const store = storage ?? getSafeLocalStorage();
  if (!store) return;
  safeSetItem(NIGHT_READING_STORAGE_KEY, enabled ? 'true' : 'false', {
    storage: store,
    retryOnQuota: true,
  });
}

export function readBookmarks(
  storage?: Pick<Storage, 'getItem'>
): SavedBookmarkItem[] {
  const store = storage ?? getSafeLocalStorage();
  if (!store) return [];
  const parsed = safeGetJson<unknown>(BOOKMARKS_STORAGE_KEY, null, store);
  if (!Array.isArray(parsed)) return [];
  return parsed.filter(
    (item): item is SavedBookmarkItem =>
      Boolean(item) &&
      typeof item.id === 'string' &&
      typeof item.sourceId === 'string' &&
      (item.kind === 'news'
        ? Boolean(item.article && item.article.title)
        : item.kind === 'transfer'
          ? Boolean(item.transfer && item.transfer.playerName)
          : false)
  );
}

export function writeBookmarks(
  items: SavedBookmarkItem[],
  storage?: Pick<Storage, 'setItem'>
): void {
  const store = storage ?? getSafeLocalStorage();
  if (!store) return;
  safeSetJson(BOOKMARKS_STORAGE_KEY, items.slice(0, MAX_SAVED_BOOKMARKS), {
    storage: store,
    retryOnQuota: true,
  });
}

export function makeBookmarkId(kind: 'news' | 'transfer', sourceId: string): string {
  return `${kind}:${sourceId}`;
}

export function isBookmarked(
  items: SavedBookmarkItem[],
  kind: 'news' | 'transfer',
  sourceId: string
): boolean {
  const id = makeBookmarkId(kind, sourceId);
  return items.some((item) => item.id === id);
}

export function toggleNewsBookmark(
  items: SavedBookmarkItem[],
  article: NewsArticle,
  nowIso: string = new Date().toISOString()
): { next: SavedBookmarkItem[]; saved: boolean } {
  const id = makeBookmarkId('news', article.id);
  if (items.some((item) => item.id === id)) {
    return {
      next: items.filter((item) => item.id !== id),
      saved: false,
    };
  }
  const entry: SavedBookmarkItem = {
    id,
    kind: 'news',
    sourceId: article.id,
    savedAt: nowIso,
    article,
  };
  return {
    next: [entry, ...items].slice(0, MAX_SAVED_BOOKMARKS),
    saved: true,
  };
}

export function toggleTransferBookmark(
  items: SavedBookmarkItem[],
  transfer: TransferRumor,
  nowIso: string = new Date().toISOString()
): { next: SavedBookmarkItem[]; saved: boolean } {
  const id = makeBookmarkId('transfer', transfer.id);
  if (items.some((item) => item.id === id)) {
    return {
      next: items.filter((item) => item.id !== id),
      saved: false,
    };
  }
  const entry: SavedBookmarkItem = {
    id,
    kind: 'transfer',
    sourceId: transfer.id,
    savedAt: nowIso,
    transfer,
  };
  return {
    next: [entry, ...items].slice(0, MAX_SAVED_BOOKMARKS),
    saved: true,
  };
}

export function removeBookmarkById(
  items: SavedBookmarkItem[],
  id: string
): SavedBookmarkItem[] {
  return items.filter((item) => item.id !== id);
}
