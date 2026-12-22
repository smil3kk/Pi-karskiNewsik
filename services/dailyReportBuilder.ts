import type {
  Club,
  Language,
  NewsArticle,
  TransferRumor,
} from '../src/types/portal';
import { canonicalizeDedupeUrl } from './deduplicator';
import { computeTitleOverlap } from './directFeeds';
import {
  getArticleDisplaySummary,
  getArticleDisplayTitle,
  getTransferDisplaySummary,
  getTransferDisplayTitle,
} from './translator';
import {
  hasHardTransferTitleKeyword,
  stripFeedFooterJunk,
} from './transferFilter';
import {
  matchesKeywords,
  transferMatchesFavoriteClubs,
} from '../src/utils/portalLogic';
import {
  findClubMatchesOrdered,
  isRoundupHeadline,
} from '../src/utils/clubMatcher';
import { resolveClubId } from '../src/utils/clubResolver';
import {
  filterMensNewsArticles,
  filterMensTransfers,
} from './mensFootballFilter';

/**
 * ZERO-AI DAILY REPORT BUILDER ("Raport z Piłkarskiego Świata")
 * Pure, deterministic editorial digest combining transfers + major football news.
 * 100% free · ZERO Gemini API calls.
 */

export type DailyReportFilter = 'all' | 'transfers' | 'pitch' | 'my-clubs';

export type DailyReportCategory = 'transfers' | 'pitch';

export interface DailyReportItem {
  id: string;
  kind: 'news' | 'transfer';
  category: DailyReportCategory;
  text: string;
  attribution: string;
  primaryClubId?: string;
  clubIds: string[];
  minutesAgo: number;
  sourceUrl?: string;
  article?: NewsArticle;
  transfer?: TransferRumor;
}

const MAX_BRIEFING_CHARS = 240;
const MAX_REPORT_ITEMS = 45;

const PLACEHOLDER_CLUB_IDS = new Set([
  '',
  'unknown',
  'transfer-market',
  'external-club',
  'target-club',
]);

/* -------------------------------------------------------------------------- */
/*  1. Date Formatting (DD.MM.YYYY in Europe/Warsaw)                          */
/* -------------------------------------------------------------------------- */

export function formatPolishDateDDMMYYYY(date: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('pl-PL', {
      timeZone: 'Europe/Warsaw',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).formatToParts(date);

    const day = parts.find((p) => p.type === 'day')?.value;
    const month = parts.find((p) => p.type === 'month')?.value;
    const year = parts.find((p) => p.type === 'year')?.value;
    if (day && month && year) {
      return `${day.padStart(2, '0')}.${month.padStart(2, '0')}.${year}`;
    }
  } catch {
    // Fallback below
  }

  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = String(date.getFullYear());
  return `${day}.${month}.${year}`;
}

/* -------------------------------------------------------------------------- */
/*  2. Smart Source / Insider Attribution Extractor                           */
/* -------------------------------------------------------------------------- */

interface AttributionRule {
  name: string;
  pattern: RegExp;
}

const RECOGNIZED_JOURNALISTS: AttributionRule[] = [
  { name: 'Fabrizio Romano', pattern: /\bfabrizio\s+romano\b|\bromano\b/i },
  {
    name: 'Florian Plettenberg',
    pattern: /\bflorian\s+plettenberg\b|\bplettenberg\b/i,
  },
  {
    name: 'Gianluca Di Marzio',
    pattern: /\bgianluca\s+di\s+marzio\b|\bdi\s+marzio\b/i,
  },
  { name: 'David Ornstein', pattern: /\bdavid\s+ornstein\b|\bornstein\b/i },
  { name: 'Nicolo Schira', pattern: /\bnicol[oò]\s+schira\b|\bschira\b/i },
  { name: 'Matteo Moretto', pattern: /\bmatteo\s+moretto\b|\bmoretto\b/i },
  { name: 'Graeme Bailey', pattern: /\bgraeme\s+bailey\b/i },
  {
    name: 'Tomasz Włodarczyk',
    pattern: /\btomasz\s+w[łl]odarczyk\b|\bw[łl]odarczyk\b/iu,
  },
  { name: 'Szymon Janczyk', pattern: /\bszymon\s+janczyk\b/iu },
  { name: 'Ben Jacobs', pattern: /\bben\s+jacobs\b/i },
  { name: 'Santi Aouna', pattern: /\bsanti\s+aouna\b/i },
  { name: 'Patrick Berger', pattern: /\bpatrick\s+berger\b/i },
];

const RECOGNIZED_OUTLETS: AttributionRule[] = [
  { name: 'Reuters', pattern: /\breuters\b/i },
  {
    name: 'Sky Sports',
    pattern:
      /\bsky\s+sports(?:\s+(?:germany|deutschland|italia|news|football))?\b|\bsky\s+de\b/i,
  },
  { name: 'Bild', pattern: /\b(?:sport\s*)?bild\b/i },
  { name: 'TEAMtalk', pattern: /\bteamtalk\b/i },
  { name: 'talkSPORT', pattern: /\btalksport\b/i },
  { name: 'Daily Mail', pattern: /\bdaily\s+mail\b|\bmail\s+sport\b/i },
  { name: 'O Jogo', pattern: /\bo\s+jogo\b/i },
  { name: 'BBC', pattern: /\bbbc(?:\s+sport)?\b/i },
  {
    name: 'The Guardian',
    pattern: /\b(?:the\s+)?guardian(?:\s+football)?\b/i,
  },
  { name: 'Marca', pattern: /\bmarca\b/i },
  { name: 'Opta', pattern: /\bopta(?:\s+analyst)?\b/i },
  { name: 'The Athletic', pattern: /\bthe\s+athletic\b/i },
  { name: 'ESPN', pattern: /\bespn(?:\s+fc)?\b/i },
  { name: 'Meczyki', pattern: /\bmeczyki(?:\.pl)?\b/i },
  { name: 'Transfery.info', pattern: /\btransfery\.info\b/i },
  { name: 'Weszło', pattern: /\bwesz[łl]o(?:\.com)?\b/iu },
  { name: "L'Équipe", pattern: /\bl['’][eé]quipe\b/iu },
  { name: 'Gazzetta dello Sport', pattern: /\bgazzetta(?:\s+dello\s+sport)?\b/i },
  { name: 'Mundo Deportivo', pattern: /\bmundo\s+deportivo\b/i },
  { name: 'Football España', pattern: /\bfootball\s+espa[ñn]a\b/iu },
  { name: 'Football Italia', pattern: /\bfootball\s+italia\b/i },
  {
    name: 'GFNG Bundesliga',
    pattern: /\bget\s+german\s+football\s+news\b|\bgfng\b|\bggfn\b/i,
  },
  { name: 'Kicker', pattern: /\bkicker\b/i },
];

const OUTLETS_PAIRED_WITH_JOURNALISTS = new Set([
  'Sky Sports',
  'The Athletic',
  'Bild',
  'Marca',
  'BBC',
  'Reuters',
  'Meczyki',
  'ESPN',
]);

function normalizeOutletName(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  for (const outlet of RECOGNIZED_OUTLETS) {
    if (outlet.pattern.test(trimmed)) {
      return outlet.name;
    }
  }
  return trimmed
    .replace(/\s*\(RSS\)\s*/gi, '')
    .replace(/\s*[-–—|]\s*(?:Football|Soccer|Sport|News)$/i, '')
    .trim();
}

export interface AttributionInput {
  title?: string;
  description?: string;
  sourceName?: string;
  matchedJournalists?: string[];
}

export function extractInsiderAttribution(input: AttributionInput): string {
  const bodyHaystack = `${input.title ?? ''} ${input.description ?? ''}`;
  const fullHaystack = `${bodyHaystack} ${input.sourceName ?? ''}`;

  const journalists: string[] = [];
  const pushJournalist = (name: string) => {
    if (!journalists.includes(name)) journalists.push(name);
  };

  // 1. Honor pre-matched journalists from transfer radar first
  if (input.matchedJournalists && input.matchedJournalists.length > 0) {
    for (const j of input.matchedJournalists) {
      const rule = RECOGNIZED_JOURNALISTS.find((r) => r.pattern.test(j));
      if (rule) {
        pushJournalist(rule.name);
      } else if (j.trim().length >= 4) {
        pushJournalist(j.trim());
      }
    }
  }

  // 2. Scan title + description + sourceName for recognized journalists
  for (const rule of RECOGNIZED_JOURNALISTS) {
    if (rule.pattern.test(fullHaystack)) {
      pushJournalist(rule.name);
    }
  }

  // 3. Scan body text for explicitly cited outlets (e.g. Reuters, Bild, O Jogo, Sky Sports)
  const citedOutlets: string[] = [];
  for (const rule of RECOGNIZED_OUTLETS) {
    if (rule.pattern.test(bodyHaystack) && !citedOutlets.includes(rule.name)) {
      citedOutlets.push(rule.name);
    }
  }

  const normalizedSource = normalizeOutletName(input.sourceName ?? '');

  // Case A: Recognized journalist detected
  if (journalists.length > 0) {
    const primaryJournalist = journalists[0];
    // Pair with a reputable cited or publishing outlet when informative
    const pairedOutlet =
      citedOutlets.find((o) => OUTLETS_PAIRED_WITH_JOURNALISTS.has(o)) ||
      (normalizedSource && OUTLETS_PAIRED_WITH_JOURNALISTS.has(normalizedSource)
        ? normalizedSource
        : '');

    if (
      pairedOutlet &&
      pairedOutlet.toLowerCase() !== primaryJournalist.toLowerCase()
    ) {
      return `${primaryJournalist}, ${pairedOutlet}`;
    }
    return primaryJournalist;
  }

  // Case B: Outlet(s) cited in text + publishing outlet (e.g. Reuters cited by Sky Sports)
  const outlets: string[] = [...citedOutlets];
  if (
    normalizedSource &&
    !outlets.some((o) => o.toLowerCase() === normalizedSource.toLowerCase())
  ) {
    outlets.push(normalizedSource);
  }

  if (outlets.length >= 2) {
    return `${outlets[0]}, ${outlets[1]}`;
  }
  if (outlets.length === 1) {
    return outlets[0];
  }

  return normalizedSource || 'Redakcja';
}

/* -------------------------------------------------------------------------- */
/*  3. Editorial 1–2 Sentence Briefing Summary Builder                        */
/* -------------------------------------------------------------------------- */

function ensureTerminalPunctuation(text: string): string {
  const cleaned = text.replace(/[\s,:;–—-]+$/u, '').trim();
  if (!cleaned) return '';
  if (/[.!?…]$/u.test(cleaned)) return cleaned;
  return `${cleaned}.`;
}

function stripHeadlineSourceSuffix(title: string): string {
  return title
    .replace(
      /\s*(?:\||[-–—])\s*(?:BBC Sport|Sky Sports|The Guardian|ESPN|Transfery\.info|Meczyki(?:\.pl)?|Wesz[łl]o(?:\.com)?|Marca|Bild|TEAMtalk|talkSPORT)\s*$/iu,
      ''
    )
    .replace(/\s*\[(?:OFICJALNIE|PILNE|WIDEO|WYWIAD)\]\s*/giu, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function splitCleanSentences(raw: string): string[] {
  const cleaned = stripFeedFooterJunk(raw)
    .replace(/^(?:źródło|source|fot\.?|foto)\s*:[^\n.!?]*[.!?]?\s*/iu, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return [];

  // Protect common abbreviations and numeric decimals before splitting
  const protectedText = cleaned
    .replace(/(\d)\.(\d)/g, '$1__DOT__$2')
    .replace(
      /\b(np|ok|tzw|m\.in|r|w|vs|mln|tys|dr|st|fc|cf|sc|ac|as|fk|sk|pk|nr|al|ul)\./giu,
      '$1__DOT__'
    );

  const chunks = protectedText.match(/[^.!?]+(?:[.!?]+|$)/g) ?? [];
  return chunks
    .map((chunk) => chunk.replace(/__DOT__/g, '.').trim())
    .filter((s) => {
      if (s.length < 18) return false;
      // Reject truncated RSS excerpts ending with ellipsis ("...", "…", or ",...")
      if (/(?:\.{2,}|…)\s*$/u.test(s)) return false;
      // Only accept complete sentences that terminate cleanly with ., !, or ?
      return /[.!?]$/u.test(s);
    });
}

function tokenizeSignificantWords(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);
}

function sentenceRepeatsTitle(title: string, sentence: string): boolean {
  const normTitle = tokenizeSignificantWords(title);
  const normSent = tokenizeSignificantWords(sentence);
  if (normSent.length === 0) return true;

  const flatTitle = normTitle.join(' ');
  const flatSent = normSent.join(' ');
  if (
    flatTitle.length >= 18 &&
    (flatSent.startsWith(flatTitle.slice(0, 26)) ||
      flatTitle.startsWith(flatSent.slice(0, 26)))
  ) {
    return true;
  }

  if (computeTitleOverlap(title, sentence) >= 0.55) {
    return true;
  }

  const titleSet = new Set(normTitle);
  let shared = 0;
  for (const token of normSent) {
    if (titleSet.has(token)) shared += 1;
  }
  return shared / normSent.length >= 0.62;
}

function trimCleanlyAtWordBoundary(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  const slice = text.slice(0, Math.max(1, maxChars - 1));
  const lastSpace = slice.lastIndexOf(' ');
  const cut = lastSpace >= Math.floor(maxChars * 0.55) ? slice.slice(0, lastSpace) : slice;
  return `${cut.replace(/[\s,:;–—.-]+$/u, '').trim()}…`;
}

/**
 * Builds a tight 1–2 sentence editorial briefing point:
 * - Starts with the clean title ending in proper punctuation.
 * - Appends the first clean sentence of summary ONLY if it adds new info
 *   and fits cleanly within `maxChars` (~240) at a complete sentence boundary.
 */
export function buildBriefingSummary(
  title: string,
  summary: string,
  maxChars: number = MAX_BRIEFING_CHARS
): string {
  const baseTitle = ensureTerminalPunctuation(
    stripHeadlineSourceSuffix(stripFeedFooterJunk(title))
  );
  if (!baseTitle) return '';

  if (baseTitle.length >= maxChars) {
    return trimCleanlyAtWordBoundary(baseTitle, maxChars);
  }

  const sentences = splitCleanSentences(summary);
  for (const sentence of sentences) {
    const cleanSent = ensureTerminalPunctuation(sentence);
    if (!cleanSent) continue;
    if (sentenceRepeatsTitle(baseTitle, cleanSent)) continue;

    const combined = `${baseTitle} ${cleanSent}`;
    if (combined.length <= maxChars) {
      return combined;
    }
    // Never truncate a 2nd sentence mid-word; keep crisp 1-sentence headline if 2nd doesn't fit
    break;
  }

  return baseTitle;
}

/* -------------------------------------------------------------------------- */
/*  4. Time Parsing & Club Resolution Helpers                                 */
/* -------------------------------------------------------------------------- */

function parseTransferMinutesAgo(transfer: TransferRumor): number {
  if (transfer.updatedAt) {
    const ms = Date.parse(transfer.updatedAt);
    if (!Number.isNaN(ms)) {
      return Math.max(1, Math.round((Date.now() - ms) / 60000));
    }
  }
  const label = (transfer.updatedAgo?.pl || transfer.updatedAgo?.en || '').toLowerCase();
  const minMatch = label.match(/(\d+)\s*(?:min|m\b)/);
  if (minMatch) return Math.max(1, Number(minMatch[1]));
  const hrMatch = label.match(/(\d+)\s*(?:godz|h\b|hr)/);
  if (hrMatch) return Math.max(60, Number(hrMatch[1]) * 60);
  const dayMatch = label.match(/(\d+)\s*(?:dni|dzień|d\b)/);
  if (dayMatch) return Math.max(1440, Number(dayMatch[1]) * 1440);
  return 180;
}

function collectTransferClubIds(
  transfer: TransferRumor,
  titlePool: string
): string[] {
  const ids: string[] = [];
  const push = (id?: string | null) => {
    if (!id) return;
    const clean = id.trim();
    if (!clean || PLACEHOLDER_CLUB_IDS.has(clean.toLowerCase())) return;
    if (!ids.includes(clean)) ids.push(clean);
  };

  // 1. Highest precision: clubs explicitly mentioned in the headline itself
  for (const hit of findClubMatchesOrdered(titlePool)) {
    push(hit.clubId);
  }

  // 2. Verified mentionedClubs parsed by transferFilter
  for (const tag of transfer.mentionedClubs ?? []) {
    push(tag.id);
  }

  // 3. Explicit club name strings resolved cleanly (avoid legacy fallback IDs when names are blank)
  if (transfer.toClub) push(resolveClubId(transfer.toClub));
  if (transfer.fromClub) push(resolveClubId(transfer.fromClub));

  return ids;
}

function isTransferLikeArticle(article: NewsArticle): boolean {
  const titlePl = article.titlePl ?? article.title.pl;
  const titleEn = article.title.en;
  return (
    hasHardTransferTitleKeyword(titlePl) || hasHardTransferTitleKeyword(titleEn)
  );
}

/* -------------------------------------------------------------------------- */
/*  5. Combined Daily Report Builder (Deduplicated & Balanced Mix)            */
/* -------------------------------------------------------------------------- */

export function buildDailyReportItems(
  articles: NewsArticle[],
  transfers: TransferRumor[],
  lang: Language = 'pl'
): DailyReportItem[] {
  const seenUrls = new Set<string>();
  const seenTitles: string[] = [];

  const isDuplicate = (url: string | undefined, titles: string[]): boolean => {
    const canon = canonicalizeDedupeUrl(url);
    if (canon && seenUrls.has(canon)) return true;

    for (const candidate of titles) {
      const clean = candidate.trim();
      if (clean.length < 10) continue;
      for (const prev of seenTitles) {
        if (computeTitleOverlap(clean, prev) >= 0.55) {
          return true;
        }
      }
    }
    return false;
  };

  const registerSeen = (url: string | undefined, titles: string[]) => {
    const canon = canonicalizeDedupeUrl(url);
    if (canon) seenUrls.add(canon);
    for (const t of titles) {
      const clean = t.trim();
      if (clean.length >= 10) seenTitles.push(clean);
    }
  };

  const mensTransfers = filterMensTransfers(transfers);
  const mensArticles = filterMensNewsArticles(articles);

  // Sort transfers by recency + reliability so top moves enter first
  const sortedTransfers = [...mensTransfers].sort((a, b) => {
    const minDiff = parseTransferMinutesAgo(a) - parseTransferMinutesAgo(b);
    if (Math.abs(minDiff) > 90) return minDiff;
    return b.reliability - a.reliability;
  });

  // Sort news articles by breaking/freshness/editorial quality
  const sortedArticles = [...mensArticles].sort((a, b) => {
    const scoreA =
      (a.isBreaking ? 180 : 0) +
      (a.topScore ?? 0) * 1.6 -
      Math.min(a.minutesAgo, 2400) * 0.08;
    const scoreB =
      (b.isBreaking ? 180 : 0) +
      (b.topScore ?? 0) * 1.6 -
      Math.min(b.minutesAgo, 2400) * 0.08;
    return scoreB - scoreA;
  });

  const transferBucket: DailyReportItem[] = [];
  const pitchBucket: DailyReportItem[] = [];

  // 1. Ingest Transfers feed
  for (const tr of sortedTransfers) {
    const displayTitle = getTransferDisplayTitle(tr, lang);
    const displaySummary = getTransferDisplaySummary(tr, lang);
    const rawTitles = [
      displayTitle,
      tr.titlePl ?? '',
      tr.headline?.pl ?? '',
      tr.headline?.en ?? '',
    ].filter(Boolean);

    if (!displayTitle || isDuplicate(tr.sourceUrl, rawTitles)) continue;

    const text = buildBriefingSummary(displayTitle, displaySummary);
    if (!text) continue;

    const attribution = extractInsiderAttribution({
      title: `${tr.headline?.en ?? ''} ${tr.headline?.pl ?? ''} ${tr.titlePl ?? ''}`,
      description: `${tr.sourceNote.en} ${tr.sourceNote.pl} ${tr.summaryPl ?? ''}`,
      sourceName: tr.sourceName,
      matchedJournalists: tr.matchedJournalists,
    });

    const clubIds = collectTransferClubIds(tr, rawTitles.join(' '));
    registerSeen(tr.sourceUrl, rawTitles);

    transferBucket.push({
      id: `report-tr-${tr.id}`,
      kind: 'transfer',
      category: 'transfers',
      text,
      attribution,
      primaryClubId: clubIds[0],
      clubIds,
      minutesAgo: parseTransferMinutesAgo(tr),
      sourceUrl: tr.sourceUrl,
      transfer: tr,
    });
  }

  // 2. Ingest General Football News feed (both non-transfer pitch news and extra transfer stories)
  for (const article of sortedArticles) {
    const displayTitle = getArticleDisplayTitle(article, lang);
    const displaySummary = getArticleDisplaySummary(article, lang);
    const rawTitles = [
      displayTitle,
      article.titlePl ?? '',
      article.title.pl,
      article.title.en,
    ].filter(Boolean);

    if (!displayTitle || isDuplicate(article.sourceUrl, rawTitles)) continue;

    const text = buildBriefingSummary(displayTitle, displaySummary);
    if (!text) continue;

    const attribution = extractInsiderAttribution({
      title: `${article.title.en} ${article.title.pl} ${article.titlePl ?? ''}`,
      description: `${article.summary.en} ${article.summary.pl} ${article.summaryPl ?? ''}`,
      sourceName: article.sourceName,
    });

    const isTransferCategory = isTransferLikeArticle(article);
    const clubIds = (article.clubIds ?? []).filter(
      (id) => id && !PLACEHOLDER_CLUB_IDS.has(id.toLowerCase())
    );
    const titleIsRoundup =
      isRoundupHeadline(article.titlePl ?? article.title.pl) ||
      isRoundupHeadline(article.title.en);

    registerSeen(article.sourceUrl, rawTitles);

    const reportItem: DailyReportItem = {
      id: `report-news-${article.id}`,
      kind: 'news',
      category: isTransferCategory ? 'transfers' : 'pitch',
      text,
      attribution,
      primaryClubId: titleIsRoundup ? undefined : clubIds[0],
      clubIds: titleIsRoundup ? [] : clubIds,
      minutesAgo: article.minutesAgo,
      sourceUrl: article.sourceUrl,
      article,
    };

    if (isTransferCategory) {
      transferBucket.push(reportItem);
    } else {
      pitchBucket.push(reportItem);
    }
  }

  // 3. Balanced interleaving so default "Wszystko" always blends transfers + major pitch news
  const combined: DailyReportItem[] = [];
  let pIdx = 0;
  let tIdx = 0;

  while (
    combined.length < MAX_REPORT_ITEMS &&
    (pIdx < pitchBucket.length || tIdx < transferBucket.length)
  ) {
    // Lead with alternating rhythm: 1 transfer, 1 pitch (or whichever starts fresher)
    if (tIdx < transferBucket.length && combined.length < MAX_REPORT_ITEMS) {
      combined.push(transferBucket[tIdx]);
      tIdx += 1;
    }
    if (pIdx < pitchBucket.length && combined.length < MAX_REPORT_ITEMS) {
      combined.push(pitchBucket[pIdx]);
      pIdx += 1;
    }
  }

  return combined;
}

/* -------------------------------------------------------------------------- */
/*  6. Sub-Filtering ("Wszystko" / "Transfery" / "Z boiska" / "Moje kluby")   */
/* -------------------------------------------------------------------------- */

function itemMatchesMyClubs(
  item: DailyReportItem,
  followedClubIds: string[],
  trackedKeywords: string[],
  clubsById: Record<string, Club>
): boolean {
  if (item.transfer) {
    const clubHit = transferMatchesFavoriteClubs(
      item.transfer,
      followedClubIds,
      clubsById
    );
    const kwHit = matchesKeywords(
      [
        item.text,
        item.transfer.playerName,
        item.transfer.fromClub ?? '',
        item.transfer.toClub ?? '',
        ...item.transfer.keywords,
      ],
      trackedKeywords
    );
    return clubHit || kwHit;
  }

  if (item.article) {
    const titlePl = item.article.titlePl ?? item.article.title.pl;
    const titleEn = item.article.title.en;
    if (isRoundupHeadline(titlePl) || isRoundupHeadline(titleEn)) {
      return false;
    }

    const followedSet = new Set(followedClubIds);
    const primaryHit = Boolean(
      item.primaryClubId && followedSet.has(item.primaryClubId)
    );
    const titleMatches = findClubMatchesOrdered(`${titlePl} ${titleEn}`);
    const titleClubHit = titleMatches.some((m) => followedSet.has(m.clubId));
    const kwHit = matchesKeywords(
      [titlePl, item.article.title.pl, titleEn, ...item.article.keywords],
      trackedKeywords
    );
    return primaryHit || titleClubHit || kwHit;
  }

  const followedSet = new Set(followedClubIds);
  return (
    item.clubIds.some((id) => followedSet.has(id)) ||
    matchesKeywords([item.text], trackedKeywords)
  );
}

export function filterDailyReportItems(
  items: DailyReportItem[],
  filter: DailyReportFilter,
  followedClubIds: string[] = [],
  trackedKeywords: string[] = [],
  clubsById: Record<string, Club> = {}
): DailyReportItem[] {
  if (filter === 'all') return items;
  if (filter === 'transfers') {
    return items.filter((item) => item.category === 'transfers');
  }
  if (filter === 'pitch') {
    return items.filter((item) => item.category === 'pitch');
  }
  return items.filter((item) =>
    itemMatchesMyClubs(item, followedClubIds, trackedKeywords, clubsById)
  );
}

/* -------------------------------------------------------------------------- */
/*  7. One-Click Plain-Text Report Formatter ("Kopiuj raport")                */
/* -------------------------------------------------------------------------- */

export function formatDailyReportPlainText(
  items: DailyReportItem[],
  date: Date = new Date(),
  lang: Language = 'pl'
): string {
  const dateLabel = formatPolishDateDDMMYYYY(date);
  const heading =
    lang === 'pl'
      ? `RAPORT Z PIŁKARSKIEGO ŚWIATA (${dateLabel})`
      : `DAILY FOOTBALL BRIEFING (${dateLabel})`;

  if (items.length === 0) {
    return `${heading}\n\n— VeloGoal`;
  }

  const lines = items.map(
    (item, idx) => `${idx + 1}. ${item.text} (${item.attribution})`
  );

  return `${heading}\n\n${lines.join('\n\n')}\n\n— VeloGoal`;
}
