import type { NewsArticle, TransferRumor } from '../src/types/portal';
import {
  computeTransferTrustPriority,
  extractPlayerNameFromTransfer,
  selectSpotlightTransfer,
} from './transferFilter';

/**
 * BULLETPROOF 4-LAYER ANTI-DUPLICATE ENGINE (100% ZERO-AI, CLIENT-SIDE)
 *
 * Runs on BOTH News Articles and Transfers, before AND after Polish translation:
 *  - Layer 1 (Canonical URL): strip protocol, `www.`, trailing slashes, and ALL `?query` / `#hash` params.
 *  - Layer 2 (Normalized Title): lowercase, fold diacritics (`ą->a`, `ł->l`, etc.), strip punctuation & quotes.
 *  - Layer 3 (Word-Overlap Similarity): meaningful words (`length >= 4`, excluding EN/PL stopwords);
 *    drops duplicates sharing `>= 45%` overlap (ratio `>= 0.45`).
 *  - Layer 4 (Same-Player Transfer Lock): extracts capitalized player/subject names from original &
 *    translated transfer titles and allows AT MOST ONE transfer card per player (keeping only the
 *    highest-tier / Polish-preferred / freshest one).
 */

export const WORD_OVERLAP_DUPLICATE_THRESHOLD = 0.45;

const EN_PL_STOPWORDS = new Set<string>([
  // English common + generic football/headline stopwords (length >= 4)
  'that',
  'this',
  'with',
  'from',
  'have',
  'been',
  'will',
  'would',
  'could',
  'should',
  'about',
  'after',
  'before',
  'into',
  'over',
  'under',
  'more',
  'most',
  'very',
  'just',
  'says',
  'said',
  'told',
  'than',
  'then',
  'they',
  'them',
  'their',
  'there',
  'what',
  'when',
  'where',
  'which',
  'while',
  'your',
  'also',
  'only',
  'some',
  'such',
  'make',
  'made',
  'like',
  'want',
  'wants',
  'here',
  'amid',
  'ahead',
  'club',
  'clubs',
  'news',
  'football',
  'soccer',
  'official',
  'breaking',
  'exclusive',
  'report',
  'reports',
  'update',
  'latest',
  'summer',
  'winter',
  'january',
  'season',
  'player',
  'players',
  'star',
  'premier',
  'league',
  'champions',
  'europa',
  'serie',
  'bundesliga',
  'ligue',
  'liga',
  // Polish common + generic football/headline stopwords (diacritic-folded, length >= 4)
  'jest',
  'beda',
  'bedzie',
  'moze',
  'moga',
  'musi',
  'przez',
  'przed',
  'oraz',
  'jego',
  'swoj',
  'swoje',
  'swojej',
  'swoim',
  'bardzo',
  'teraz',
  'jeszcze',
  'tylko',
  'gdzie',
  'kiedy',
  'ktory',
  'ktora',
  'ktore',
  'ktorzy',
  'tego',
  'temu',
  'przy',
  'poza',
  'mowi',
  'mowil',
  'chce',
  'chca',
  'latem',
  'zima',
  'nowy',
  'nowa',
  'nowe',
  'nowym',
  'nowego',
  'sezon',
  'sezonu',
  'sezonie',
  'mecz',
  'meczu',
  'liga',
  'ligi',
  'klub',
  'klubu',
  'klubie',
  'kluby',
  'pilka',
  'pilkarz',
  'pilkarza',
  'pilkarzem',
  'zawodnik',
  'zawodnika',
  'oficjalnie',
  'pilne',
  'media',
  'donosza',
  'wedlug',
  'ekstraklasa',
  'ekstraklasy',
  'ekstraklasie',
]);

/* -------------------------------------------------------------------------- */
/*  Layer 1: Canonical URL Normalization                                      */
/* -------------------------------------------------------------------------- */

export function canonicalizeDedupeUrl(rawUrl?: string | null): string {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';

  try {
    const withProto = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
    const parsed = new URL(withProto);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    const path = parsed.pathname
      .replace(/\/{2,}/g, '/')
      .replace(/\/+$/, '')
      .toLowerCase();
    return `${host}${path}`;
  } catch {
    return trimmed
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/^www\./, '')
      .split('#')[0]
      .split('?')[0]
      .replace(/\/{2,}/g, '/')
      .replace(/\/+$/, '');
  }
}

/* -------------------------------------------------------------------------- */
/*  Layer 2: Diacritic-Folded, Punctuation-Free Normalized Title              */
/* -------------------------------------------------------------------------- */

export function foldDiacritics(input: string): string {
  return input
    .replace(/[łŁ]/g, (ch) => (ch === 'Ł' ? 'L' : 'l'))
    .replace(/[đĐ]/g, (ch) => (ch === 'Đ' ? 'D' : 'd'))
    .replace(/[øØ]/g, (ch) => (ch === 'Ø' ? 'O' : 'o'))
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function normalizeDedupeTitle(title?: string | null): string {
  if (!title || typeof title !== 'string') return '';
  return foldDiacritics(title)
    .toLowerCase()
    .replace(/[„”"«»'’‘`]/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/* -------------------------------------------------------------------------- */
/*  Layer 3: Meaningful Word-Overlap Similarity (>= 45%)                      */
/* -------------------------------------------------------------------------- */

export function extractMeaningfulTitleWords(title?: string | null): Set<string> {
  const normalized = normalizeDedupeTitle(title);
  const words = new Set<string>();
  if (!normalized) return words;

  for (const token of normalized.split(' ')) {
    if (token.length < 4) continue;
    if (/^\d+$/.test(token)) continue;
    if (EN_PL_STOPWORDS.has(token)) continue;
    words.add(token);
  }
  return words;
}

/**
 * Computes soft word matching so Polish inflections of the same word
 * (e.g. "wirtz" vs "wirtza", "oferta" vs "oferte", "kontrakt" vs "kontraktu")
 * are recognized as overlapping meaningful tokens.
 */
function meaningfulWordsMatch(a: string, b: string): boolean {
  if (a === b) return true;
  const minLen = Math.min(a.length, b.length);
  const maxLen = Math.max(a.length, b.length);
  if (minLen < 5) return false;
  if (maxLen - minLen > 3) return false;

  // Check shared prefix length >= max(5, minLen - 1)
  let shared = 0;
  while (shared < minLen && a[shared] === b[shared]) {
    shared += 1;
  }
  return shared >= Math.max(5, minLen - 1);
}

export function computeMeaningfulWordOverlap(
  titleA: string,
  titleB: string
): number {
  const wordsA = extractMeaningfulTitleWords(titleA);
  const wordsB = extractMeaningfulTitleWords(titleB);
  return computeWordSetOverlap(wordsA, wordsB);
}

function computeWordSetOverlap(
  wordsA: Set<string>,
  wordsB: Set<string>
): number {
  if (wordsA.size === 0 || wordsB.size === 0) return 0;

  const [smaller, larger] =
    wordsA.size <= wordsB.size ? [wordsA, wordsB] : [wordsB, wordsA];
  const largerArr = Array.from(larger);

  let matches = 0;
  for (const w of smaller) {
    if (larger.has(w) || largerArr.some((lw) => meaningfulWordsMatch(w, lw))) {
      matches += 1;
    }
  }

  // Guard against accidental single-word collisions on short titles (e.g. only club name matching)
  if (matches < 2 && smaller.size >= 2) {
    return 0;
  }

  return matches / smaller.size;
}

/* -------------------------------------------------------------------------- */
/*  Layer 4: Same-Player Transfer Lock                                        */
/* -------------------------------------------------------------------------- */

export interface PlayerLockSignature {
  raw: string;
  normalized: string;
  first: string;
  last: string;
}

function buildPlayerLockSignature(rawName: string): PlayerLockSignature | null {
  const normalized = normalizeDedupeTitle(rawName);
  if (!normalized) return null;
  const parts = normalized.split(' ').filter((p) => p.length >= 2);
  if (parts.length < 2) return null;
  return {
    raw: rawName.trim(),
    normalized,
    first: parts[0],
    last: parts[parts.length - 1],
  };
}

/**
 * Extracts capitalized player/subject names from BOTH original English and
 * translated Polish transfer titles so English & Polish stories about the
 * same player map to the same lock signature.
 */
export function extractTransferPlayerSignatures(
  transfer: Pick<TransferRumor, 'headline' | 'playerName' | 'titlePl' | 'mentionedClubs'>
): PlayerLockSignature[] {
  const candidateTitles = Array.from(
    new Set(
      [transfer.headline?.en, transfer.headline?.pl, transfer.titlePl]
        .map((t) => (t || '').trim())
        .filter(Boolean)
    )
  );

  const signatures: PlayerLockSignature[] = [];
  const seenNorm = new Set<string>();

  for (const title of candidateTitles) {
    const extracted = extractPlayerNameFromTransfer({
      headline: { en: title, pl: title },
      titlePl: undefined,
      playerName: '',
      mentionedClubs: transfer.mentionedClubs,
    });
    if (!extracted) continue;
    const sig = buildPlayerLockSignature(extracted);
    if (sig && !seenNorm.has(sig.normalized)) {
      seenNorm.add(sig.normalized);
      signatures.push(sig);
    }
  }

  // Fallback to explicit playerName field if it looks like a 2-word person name
  if (signatures.length === 0 && transfer.playerName) {
    const extracted = extractPlayerNameFromTransfer({
      headline: { en: transfer.playerName, pl: transfer.playerName },
      titlePl: undefined,
      playerName: transfer.playerName,
      mentionedClubs: transfer.mentionedClubs,
    });
    if (extracted) {
      const sig = buildPlayerLockSignature(extracted);
      if (sig && !seenNorm.has(sig.normalized)) {
        signatures.push(sig);
      }
    }
  }

  return signatures;
}

export function extractTransferPlayerLockKey(
  transfer: Pick<TransferRumor, 'headline' | 'playerName' | 'titlePl' | 'mentionedClubs'>
): string | null {
  const sigs = extractTransferPlayerSignatures(transfer);
  return sigs.length > 0 ? sigs[0].normalized : null;
}

function playerTokenMatches(a: string, b: string): boolean {
  if (a === b) return true;
  const minLen = Math.min(a.length, b.length);
  const maxLen = Math.max(a.length, b.length);
  if (minLen < 4 || maxLen - minLen > 5) return false;

  // Handle Polish declensions like "florian" vs "floriana", "wirtz" vs "wirtza",
  // "lewandowski" vs "lewandowskiego", "guehi" vs "guehiego"
  if (a.startsWith(b) || b.startsWith(a)) {
    return minLen >= 4;
  }

  let shared = 0;
  while (shared < minLen && a[shared] === b[shared]) {
    shared += 1;
  }
  return shared >= Math.max(5, minLen - 2);
}

export function areSamePlayerSignatures(
  a: PlayerLockSignature,
  b: PlayerLockSignature
): boolean {
  if (a.normalized === b.normalized) return true;
  return (
    playerTokenMatches(a.first, b.first) &&
    playerTokenMatches(a.last, b.last)
  );
}

/* -------------------------------------------------------------------------- */
/*  Shared Title Extraction Helpers                                           */
/* -------------------------------------------------------------------------- */

function getArticleTitleVariants(article: NewsArticle): string[] {
  return Array.from(
    new Set(
      [article.title?.en, article.title?.pl, article.titlePl]
        .map((t) => (t || '').trim())
        .filter(Boolean)
    )
  );
}

function getTransferTitleVariants(transfer: TransferRumor): string[] {
  return Array.from(
    new Set(
      [transfer.headline?.en, transfer.headline?.pl, transfer.titlePl]
        .map((t) => (t || '').trim())
        .filter(Boolean)
    )
  );
}

function isPolishPreferredSource(
  originalLang?: string,
  sourceName = '',
  sourceUrl = ''
): boolean {
  if (originalLang === 'pl') return true;
  const combined = `${sourceName} ${sourceUrl}`.toLowerCase();
  return (
    combined.includes('transfery.info') ||
    combined.includes('meczyki.pl') ||
    combined.includes('weszlo.com') ||
    combined.includes('sport.pl') ||
    combined.includes('przegladsportowy') ||
    combined.includes('kanalsportowy')
  );
}

/* -------------------------------------------------------------------------- */
/*  Public Deduplicators: News Articles (Layers 1-3) & Transfers (Layers 1-4) */
/* -------------------------------------------------------------------------- */

interface AcceptedTitleFingerprint {
  normTitles: Set<string>;
  wordSets: Set<string>[];
}

function isTitleDuplicateAgainstAccepted(
  titleVariants: string[],
  accepted: AcceptedTitleFingerprint[],
  threshold: number
): boolean {
  const normList = titleVariants
    .map(normalizeDedupeTitle)
    .filter(Boolean);
  const wordSets = titleVariants
    .map(extractMeaningfulTitleWords)
    .filter((ws) => ws.size > 0);

  for (const existing of accepted) {
    // Layer 2: Exact normalized title match
    for (const norm of normList) {
      if (existing.normTitles.has(norm)) {
        return true;
      }
    }

    // Layer 3: Meaningful word overlap >= 45%
    for (const ws of wordSets) {
      for (const existingWs of existing.wordSets) {
        if (computeWordSetOverlap(ws, existingWs) >= threshold) {
          return true;
        }
      }
    }
  }

  return false;
}

/**
 * Deduplicates News Articles through Layers 1, 2, and 3 (Canonical URL,
 * Normalized Title, and >= 45% Meaningful Word Overlap across both EN & PL titles).
 * Preserves input ordering (freshest/highest-priority first) and keeps the
 * better item if a Hero story or fresher photo-bearing version appears.
 */
export function deduplicateNewsArticles(
  articles: NewsArticle[],
  options: { overlapThreshold?: number } = {}
): NewsArticle[] {
  if (articles.length <= 1) return articles.slice();
  const threshold =
    options.overlapThreshold ?? WORD_OVERLAP_DUPLICATE_THRESHOLD;

  // Prefer higher quality/fresher articles when resolving collisions while
  // keeping chronological feed order intact at the end
  const indexed = articles.map((article, idx) => ({
    article,
    idx,
    rank:
      (article.isHero ? 100 : 0) +
      (article.sourceTier === 1 ? 12 : 0) +
      (isPolishPreferredSource(
        article.originalLang,
        article.sourceName,
        article.sourceUrl
      )
        ? 8
        : 0) +
      (article.imageUrl ? 6 : 0) -
      Math.min(article.minutesAgo ?? 120, 720) * 0.02,
  }));

  const sortedForSelection = [...indexed].sort(
    (a, b) => b.rank - a.rank || a.idx - b.idx
  );

  const seenUrls = new Set<string>();
  const acceptedFingerprints: AcceptedTitleFingerprint[] = [];
  const kept: Array<{ article: NewsArticle; idx: number }> = [];

  for (const entry of sortedForSelection) {
    const { article } = entry;

    // Layer 1: Canonical URL
    const canonUrl = canonicalizeDedupeUrl(article.sourceUrl);
    if (canonUrl && seenUrls.has(canonUrl)) {
      continue;
    }

    // Layers 2 & 3: Normalized Title + >= 45% Meaningful Word Overlap
    const variants = getArticleTitleVariants(article);
    if (isTitleDuplicateAgainstAccepted(variants, acceptedFingerprints, threshold)) {
      if (canonUrl) seenUrls.add(canonUrl);
      continue;
    }

    if (canonUrl) seenUrls.add(canonUrl);
    acceptedFingerprints.push({
      normTitles: new Set(variants.map(normalizeDedupeTitle).filter(Boolean)),
      wordSets: variants
        .map(extractMeaningfulTitleWords)
        .filter((ws) => ws.size > 0),
    });
    kept.push({ article, idx: entry.idx });
  }

  // Restore original ordering of surviving articles
  kept.sort((a, b) => a.idx - b.idx);
  const result = kept.map((k) => k.article);

  // Ensure a Hero story still exists if one was dropped or none was flagged
  if (result.length > 0 && !result.some((a) => a.isHero)) {
    let bestIdx = 0;
    let bestScore = -Infinity;
    result.forEach((a, i) => {
      const score = (a.topScore ?? 0) + (a.imageUrl ? 25 : 0);
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    });
    result[bestIdx] = { ...result[bestIdx], isHero: true };
  }

  return result;
}

/**
 * Deduplicates Transfers through ALL 4 Layers:
 *  1. Canonical URL
 *  2. Normalized Title (EN & PL)
 *  3. Meaningful Word Overlap >= 45% (EN & PL)
 *  4. Same-Player Transfer Lock (AT MOST ONE card per player across the entire list)
 *
 * Always keeps the highest-tier / Tier-1 insider / Polish-preferred / freshest card,
 * and cleanly re-selects the single `isSpotlight` winner.
 */
export function deduplicateTransfers(
  transfers: TransferRumor[],
  options: { nowMs?: number; overlapThreshold?: number } = {}
): TransferRumor[] {
  if (transfers.length === 0) return [];
  const nowMs = options.nowMs ?? Date.now();
  const threshold =
    options.overlapThreshold ?? WORD_OVERLAP_DUPLICATE_THRESHOLD;

  // Rank candidates so Layer 1-4 ALWAYS retain the highest-tier / Polish-preferred / freshest item
  const ranked = [...transfers].sort((a, b) => {
    const scoreA =
      computeTransferTrustPriority(a, { preferPhoto: false, nowMs }) +
      (isPolishPreferredSource(a.originalLang, a.sourceName, a.sourceUrl) ? 12 : 0) +
      (a.imageUrl ? 4 : 0);
    const scoreB =
      computeTransferTrustPriority(b, { preferPhoto: false, nowMs }) +
      (isPolishPreferredSource(b.originalLang, b.sourceName, b.sourceUrl) ? 12 : 0) +
      (b.imageUrl ? 4 : 0);
    if (scoreB !== scoreA) return scoreB - scoreA;
    const tsA = a.updatedAt ? Date.parse(a.updatedAt) || 0 : 0;
    const tsB = b.updatedAt ? Date.parse(b.updatedAt) || 0 : 0;
    return tsB - tsA;
  });

  const seenUrls = new Set<string>();
  const acceptedFingerprints: AcceptedTitleFingerprint[] = [];
  const lockedPlayers: PlayerLockSignature[] = [];
  const kept: TransferRumor[] = [];

  for (const transfer of ranked) {
    // Layer 1: Canonical URL
    const canonUrl = canonicalizeDedupeUrl(transfer.sourceUrl);
    if (canonUrl && seenUrls.has(canonUrl)) {
      continue;
    }

    // Layers 2 & 3: Normalized Title + >= 45% Word Overlap (across EN & PL titles)
    const variants = getTransferTitleVariants(transfer);
    if (isTitleDuplicateAgainstAccepted(variants, acceptedFingerprints, threshold)) {
      if (canonUrl) seenUrls.add(canonUrl);
      continue;
    }

    // Layer 4: Same-Player Transfer Lock (at most 1 card per player)
    const playerSigs = extractTransferPlayerSignatures(transfer);
    const hasLockedPlayerCollision = playerSigs.some((sig) =>
      lockedPlayers.some((locked) => areSamePlayerSignatures(sig, locked))
    );
    if (hasLockedPlayerCollision) {
      if (canonUrl) seenUrls.add(canonUrl);
      continue;
    }

    // Accept this transfer and register all 4 layer keys
    if (canonUrl) seenUrls.add(canonUrl);
    acceptedFingerprints.push({
      normTitles: new Set(variants.map(normalizeDedupeTitle).filter(Boolean)),
      wordSets: variants
        .map(extractMeaningfulTitleWords)
        .filter((ws) => ws.size > 0),
    });
    for (const sig of playerSigs) {
      lockedPlayers.push(sig);
    }
    kept.push(transfer);
  }

  const spotlight = selectSpotlightTransfer(kept);
  return kept.map((tr) => ({
    ...tr,
    isSpotlight: spotlight ? tr.id === spotlight.id : false,
  }));
}
