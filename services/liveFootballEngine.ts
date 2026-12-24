import type {
  LeagueId,
  NewsArticle,
  SourceTier,
  SourceType,
  TransferRumor,
} from '../src/types/portal';
import { CLUBS } from '../src/data/catalog';
import { resolveClubId } from '../src/utils/clubResolver';
import type { GroundedSource } from '../src/utils/liveDataParser';

export interface LiveFootballIntelItem {
  id: string;
  league: Exclude<LeagueId, 'all'>;
  leagueLabel: string;
  clubTags: string[];
  publishedRelativePl: string;
  publishedRelativeEn: string;
  isBreaking: boolean;
  sourceName: string;
  sourceType: SourceType;
  sourceTier: SourceTier;
  sourceHandle?: string;
  sourceUrl: string;
  titlePl: string;
  titleEn: string;
  graphicHeadlinePl: string;
  graphicHeadlineEn: string;
  highlightWordPl: string;
  highlightWordEn: string;
  tldrBulletsPl: [string, string, string];
  tldrBulletsEn: [string, string, string];
  shortLeadPl: string;
  shortLeadEn: string;
  fullArticlePl: string;
  fullArticleEn: string;
}

export interface LiveIntelligenceBundle {
  items: LiveFootballIntelItem[];
  groundedSources: GroundedSource[];
  fetchedAt: string;
  modelUsed: string;
}

export interface GroundingCitationInput {
  url: string;
  title?: string;
}

export const LIVE_INTEL_CACHE_KEY = 'pitchpulse_live_intel_v1';
export const LIVE_INTEL_CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes

export const TIER1_X_JOURNALISTS = [
  { name: 'Fabrizio Romano', handle: '@FabrizioRomano', outlet: 'Fabrizio Romano (X)' },
  { name: 'David Ornstein', handle: '@David_Ornstein', outlet: 'David Ornstein / The Athletic' },
  { name: 'Florian Plettenberg', handle: '@Plettigoal', outlet: 'Florian Plettenberg / Sky DE' },
  { name: 'Gianluca Di Marzio', handle: '@DiMarzio', outlet: 'Gianluca Di Marzio (X)' },
  { name: 'Matteo Moretto', handle: '@MatteMoretto', outlet: 'Matteo Moretto (X)' },
  { name: 'Ben Jacobs', handle: '@JacobsBen', outlet: 'Ben Jacobs (X)' },
  { name: 'Tomasz Włodarczyk', handle: '@wlodar85', outlet: 'Tomasz Włodarczyk / Meczyki.pl' },
] as const;

export const MAJOR_FOOTBALL_PORTALS = [
  'BBC Sport',
  'Sky Sports',
  'The Athletic',
  'Marca',
  'AS',
  'Kicker',
  'Bild',
  'Gazzetta dello Sport',
  "L'Équipe",
  'Goal',
  'Meczyki.pl',
  'Transfery.info',
  'TVP Sport',
] as const;

export const LIVE_FOOTBALL_INTEL_SCHEMA = {
  type: 'object',
  properties: {
    items: {
      type: 'array',
      description: 'Exactly 12 diverse real football news items from the last 24-48 hours.',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          league: {
            type: 'string',
            description:
              'One of: premier-league, la-liga, bundesliga, serie-a, ligue-1, ekstraklasa, ucl',
          },
          clubTags: {
            type: 'array',
            items: { type: 'string' },
          },
          publishedRelativePl: { type: 'string' },
          publishedRelativeEn: { type: 'string' },
          isBreaking: { type: 'boolean' },
          sourceName: { type: 'string' },
          sourceType: {
            type: 'string',
            enum: ['X_INSIDER', 'OFFICIAL', 'PORTAL'],
          },
          sourceTier: {
            type: 'integer',
            enum: [1, 2, 3],
          },
          sourceHandle: { type: 'string' },
          sourceUrl: { type: 'string' },
          titlePl: { type: 'string' },
          titleEn: { type: 'string' },
          graphicHeadlinePl: { type: 'string' },
          graphicHeadlineEn: { type: 'string' },
          highlightWordPl: { type: 'string' },
          highlightWordEn: { type: 'string' },
          tldrBulletsPl: {
            type: 'array',
            items: { type: 'string' },
          },
          tldrBulletsEn: {
            type: 'array',
            items: { type: 'string' },
          },
          shortLeadPl: { type: 'string' },
          shortLeadEn: { type: 'string' },
          fullArticlePl: { type: 'string' },
          fullArticleEn: { type: 'string' },
        },
        required: [
          'id',
          'league',
          'clubTags',
          'publishedRelativePl',
          'publishedRelativeEn',
          'isBreaking',
          'sourceName',
          'sourceType',
          'sourceTier',
          'sourceUrl',
          'titlePl',
          'titleEn',
          'graphicHeadlinePl',
          'graphicHeadlineEn',
          'highlightWordPl',
          'highlightWordEn',
          'tldrBulletsPl',
          'tldrBulletsEn',
          'shortLeadPl',
          'shortLeadEn',
          'fullArticlePl',
          'fullArticleEn',
        ],
      },
    },
  },
  required: ['items'],
} as const;

export function buildMultiSourcePrompt(nowIso: string = new Date().toISOString()): string {
  const dateOnly = nowIso.slice(0, 10);
  return [
    `CURRENT EXACT UTC TIMESTAMP: ${nowIso} (Today is ${dateOnly}).`,
    'You are PitchPulse Live Football Intelligence Desk. Use Google Search to retrieve ONLY real, verified football stories published within the LAST 24–48 HOURS relative to the exact timestamp above. NEVER invent, recycle old rumors from prior seasons, or hallucinate scores or quotes.',
    '',
    'MANDATORY MULTI-SOURCE RETRIEVAL TARGETS:',
    `1. Major European & Polish Sports Portals: ${MAJOR_FOOTBALL_PORTALS.join(', ')}.`,
    '2. Top Football Journalists on X (Twitter) & their indexed reports/quotes: Fabrizio Romano (@FabrizioRomano), David Ornstein (@David_Ornstein), Florian Plettenberg (@Plettigoal), Gianluca Di Marzio (@DiMarzio), Matteo Moretto (@MatteMoretto), Ben Jacobs (@JacobsBen), Tomasz Włodarczyk (@wlodar85), plus official club X/web announcements.',
    '',
    'OUTPUT REQUIREMENTS (Return strictly valid JSON matching the schema — NO markdown fences, NO commentary):',
    '- Return an object `{ "items": [...] }` containing 12 diverse real football news items from the last 24–48 hours.',
    '- Spread coverage across: Premier League ("premier-league"), La Liga ("la-liga"), Bundesliga ("bundesliga"), Serie A ("serie-a"), Ligue 1 ("ligue-1"), Ekstraklasa ("ekstraklasa"), and European Cups / UEFA ("ucl").',
    '- Include at least 5 items with `sourceType: "X_INSIDER"` attributed to real recent reports/quotes by Tier-1 journalists (@FabrizioRomano, @David_Ornstein, @Plettigoal, @DiMarzio, @MatteMoretto, @JacobsBen, @wlodar85) with their exact `sourceHandle` and `sourceTier: 1`.',
    '- Include real `sourceUrl` links retrieved from Google Search results (never placeholder URLs).',
    '- `graphicHeadlinePl` and `graphicHeadlineEn`: MAXIMUM 5–6 punchy editorial words for social broadcast posters.',
    '- `highlightWordPl` and `highlightWordEn`: 1–2 exact key words appearing in `titlePl` / `titleEn` to accent in Championship Gold.',
    '- `tldrBulletsPl` and `tldrBulletsEn`: EXACTLY 3 crisp, scannable bullet points summarizing the full story in 10 seconds.',
    '- `shortLeadPl` and `shortLeadEn`: Clean 2-sentence editorial summary for cards.',
    '- `fullArticlePl` and `fullArticleEn`: Rich 4–5 sentence structured breakdown with tactical/transfer context, figures, and verified quotes.',
    '- Write Polish fields (`*Pl`) in natural, punchy Polish sports journalism style (like Meczyki / Canal+ Sport), and English fields (`*En`) in crisp international sports desk prose (like The Athletic / Sky Sports).',
  ].join('\n');
}

export function normalizeLeagueSlug(raw: string): Exclude<LeagueId, 'all'> {
  const s = (raw || '').toLowerCase().trim();
  if (s.includes('premier') || s === 'eng.1' || s === 'epl') return 'premier-league';
  if (s.includes('la-liga') || s.includes('la liga') || s.includes('laliga') || s === 'esp.1') {
    return 'la-liga';
  }
  if (s.includes('bundes') || s === 'ger.1') return 'bundesliga';
  if (s.includes('serie') || s === 'ita.1') return 'serie-a';
  if (s.includes('ligue') || s === 'fra.1') return 'ligue-1';
  if (s.includes('ekstraklasa') || s.includes('polsk') || s.includes('pko')) return 'ekstraklasa';
  if (
    s.includes('ucl') ||
    s.includes('champion') ||
    s.includes('europa') ||
    s.includes('conference') ||
    s.includes('uefa') ||
    s.includes('cup')
  ) {
    return 'ucl';
  }
  return 'premier-league';
}

const LEAGUE_LABELS: Partial<Record<Exclude<LeagueId, 'all'>, string>> = {
  'premier-league': 'Premier League',
  'la-liga': 'La Liga',
  bundesliga: 'Bundesliga',
  'serie-a': 'Serie A',
  'ligue-1': 'Ligue 1',
  ekstraklasa: 'PKO BP Ekstraklasa',
  ucl: 'UEFA Champions League',
  'europa-league': 'UEFA Europa League',
  'conference-league': 'UEFA Conference League',
  eredivisie: 'Eredivisie',
  'liga-portugal': 'Liga Portugal',
};

function sanitizeUrl(url?: string): string {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (/^https?:\/\/[^\s]+$/i.test(trimmed)) return trimmed;
  return '';
}

function normalizeHandle(rawHandle?: string, sourceName?: string): string | undefined {
  const candidate = (rawHandle || '').trim();
  if (candidate) {
    const clean = candidate.replace(/^@+/, '').replace(/[^a-zA-Z0-9_]/g, '');
    if (clean.length >= 2) return `@${clean}`;
  }
  if (sourceName) {
    const lower = sourceName.toLowerCase();
    for (const j of TIER1_X_JOURNALISTS) {
      if (
        lower.includes(j.name.toLowerCase()) ||
        lower.includes(j.handle.slice(1).toLowerCase())
      ) {
        return j.handle;
      }
    }
  }
  return undefined;
}

function normalizeSourceType(
  rawType?: string,
  sourceHandle?: string,
  sourceName?: string
): SourceType {
  const upper = (rawType || '').toUpperCase().trim();
  if (upper === 'X_INSIDER' || upper === 'OFFICIAL' || upper === 'PORTAL') {
    return upper;
  }
  if (sourceHandle || /\(x\)|twitter/i.test(sourceName || '')) {
    return 'X_INSIDER';
  }
  if (/official|oficjal|fc |cf /i.test(sourceName || '')) {
    return 'OFFICIAL';
  }
  return 'PORTAL';
}

function normalizeSourceTier(rawTier: unknown, sourceType: SourceType, handle?: string): SourceTier {
  const n = Number(rawTier);
  if (n === 1 || n === 2 || n === 3) return n;
  if (sourceType === 'OFFICIAL') return 1;
  if (handle && TIER1_X_JOURNALISTS.some((j) => j.handle.toLowerCase() === handle.toLowerCase())) {
    return 1;
  }
  return 2;
}

function clampGraphicHeadline(text: string, fallbackTitle: string): string {
  const raw = (text || fallbackTitle || '').trim();
  const words = raw.split(/\s+/).filter(Boolean);
  if (words.length <= 6) return words.join(' ');
  return words.slice(0, 6).join(' ');
}

function ensureThreeBullets(raw: unknown, fallbackLead: string, sourceName: string, lang: 'pl' | 'en'): [string, string, string] {
  const cleaned = Array.isArray(raw)
    ? raw
        .map((x) => (typeof x === 'string' ? x.trim() : ''))
        .filter((x) => x.length > 0)
    : [];

  const fallbacks =
    lang === 'pl'
      ? [
          fallbackLead.split(/[.!?]+/)[0]?.trim() || fallbackLead,
          `Doniesienie potwierdzone przez: ${sourceName}.`,
          'Szczegóły i kontekst dostępne w pełnym raporcie redakcyjnym poniżej.',
        ]
      : [
          fallbackLead.split(/[.!?]+/)[0]?.trim() || fallbackLead,
          `Report attributed to ${sourceName}.`,
          'Full context and implications detailed in the editorial breakdown below.',
        ];

  while (cleaned.length < 3) {
    cleaned.push(fallbacks[cleaned.length] || fallbacks[0]);
  }
  return [cleaned[0], cleaned[1], cleaned[2]];
}

function matchGroundedUrl(
  candidateUrl: string,
  sourceName: string,
  titleEn: string,
  clubTags: string[],
  citations: GroundingCitationInput[],
  fallbackIndex: number
): string {
  const validCandidate = sanitizeUrl(candidateUrl);
  // If candidate already matches one of the grounded citations, keep it directly
  if (
    validCandidate &&
    citations.some((c) => c.url === validCandidate || validCandidate.startsWith(c.url))
  ) {
    return validCandidate;
  }

  // Try matching citation by sourceName, clubTags, or title tokens
  const tokens = [
    ...sourceName.toLowerCase().split(/[^a-z0-9]+/),
    ...clubTags.map((t) => t.toLowerCase()),
    ...titleEn.toLowerCase().split(/[^a-z0-9]+/),
  ].filter((t) => t.length >= 4);

  let bestCitation: GroundingCitationInput | null = null;
  let bestScore = 0;

  for (const cit of citations) {
    const hay = `${cit.url} ${cit.title ?? ''}`.toLowerCase();
    let score = 0;
    for (const tok of tokens) {
      if (hay.includes(tok)) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      bestCitation = cit;
    }
  }

  if (bestCitation && bestScore >= 1) {
    return bestCitation.url;
  }

  if (validCandidate && !validCandidate.includes('example.com')) {
    return validCandidate;
  }

  if (citations.length > 0) {
    return citations[fallbackIndex % citations.length].url;
  }

  return 'https://www.bbc.com/sport/football';
}

export function normalizeIntelligenceItems(
  rawItems: unknown,
  citations: GroundingCitationInput[] = []
): LiveFootballIntelItem[] {
  if (!Array.isArray(rawItems)) return [];

  const validCitations: GroundingCitationInput[] = citations
    .map((c) => ({ url: sanitizeUrl(c.url), title: c.title?.trim() }))
    .filter((c) => Boolean(c.url));

  const seen = new Set<string>();
  const normalized: LiveFootballIntelItem[] = [];

  for (let i = 0; i < rawItems.length; i += 1) {
    const raw = rawItems[i] as Record<string, unknown> | null;
    if (!raw || typeof raw !== 'object') continue;

    const titlePl = String(raw.titlePl ?? raw.titleEn ?? '').trim();
    const titleEn = String(raw.titleEn ?? raw.titlePl ?? '').trim();
    if (!titlePl && !titleEn) continue;

    const dedupeKey = (titleEn || titlePl).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 48);
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const league = normalizeLeagueSlug(String(raw.league ?? 'premier-league'));
    const clubTags = Array.isArray(raw.clubTags)
      ? raw.clubTags
          .map((t) => (typeof t === 'string' ? t.trim() : ''))
          .filter(Boolean)
          .slice(0, 5)
      : [];

    const sourceName = String(raw.sourceName ?? 'Sports Desk').trim();
    const sourceHandle = normalizeHandle(
      typeof raw.sourceHandle === 'string' ? raw.sourceHandle : undefined,
      sourceName
    );
    const sourceType = normalizeSourceType(
      typeof raw.sourceType === 'string' ? raw.sourceType : undefined,
      sourceHandle,
      sourceName
    );
    const sourceTier = normalizeSourceTier(raw.sourceTier, sourceType, sourceHandle);
    const sourceUrl = matchGroundedUrl(
      typeof raw.sourceUrl === 'string' ? raw.sourceUrl : '',
      sourceName,
      titleEn,
      clubTags,
      validCitations,
      i
    );

    const shortLeadPl = String(raw.shortLeadPl ?? titlePl).trim();
    const shortLeadEn = String(raw.shortLeadEn ?? titleEn).trim();
    const fullArticlePl = String(raw.fullArticlePl ?? shortLeadPl).trim();
    const fullArticleEn = String(raw.fullArticleEn ?? shortLeadEn).trim();

    normalized.push({
      id:
        typeof raw.id === 'string' && raw.id.trim().length > 0
          ? raw.id.trim()
          : `intel-${i + 1}-${dedupeKey.slice(0, 12)}`,
      league,
      leagueLabel: LEAGUE_LABELS[league] ?? league,
      clubTags,
      publishedRelativePl: String(raw.publishedRelativePl ?? 'Przed chwilą').trim(),
      publishedRelativeEn: String(raw.publishedRelativeEn ?? 'Just now').trim(),
      isBreaking: Boolean(raw.isBreaking),
      sourceName,
      sourceType,
      sourceTier,
      sourceHandle,
      sourceUrl,
      titlePl,
      titleEn,
      graphicHeadlinePl: clampGraphicHeadline(String(raw.graphicHeadlinePl ?? ''), titlePl),
      graphicHeadlineEn: clampGraphicHeadline(String(raw.graphicHeadlineEn ?? ''), titleEn),
      highlightWordPl:
        String(raw.highlightWordPl ?? '').trim() ||
        titlePl.split(/\s+/).find((w) => w.length >= 5) ||
        '',
      highlightWordEn:
        String(raw.highlightWordEn ?? '').trim() ||
        titleEn.split(/\s+/).find((w) => w.length >= 5) ||
        '',
      tldrBulletsPl: ensureThreeBullets(raw.tldrBulletsPl, shortLeadPl, sourceName, 'pl'),
      tldrBulletsEn: ensureThreeBullets(raw.tldrBulletsEn, shortLeadEn, sourceName, 'en'),
      shortLeadPl,
      shortLeadEn,
      fullArticlePl,
      fullArticleEn,
    });
  }

  return normalized.slice(0, 12);
}

function estimateMinutesFromRelative(relEn: string, index: number): number {
  const s = relEn.toLowerCase();
  const numMatch = s.match(/(\d+)/);
  const val = numMatch ? Number(numMatch[1]) : index + 1;
  if (s.includes('min') || s.includes('m ago')) return Math.max(1, val);
  if (s.includes('h') || s.includes('hour')) return Math.max(60, val * 60);
  if (s.includes('d') || s.includes('day')) return Math.max(1440, val * 1440);
  return (index + 1) * 25;
}

export function mapIntelItemToNewsArticle(
  item: LiveFootballIntelItem,
  index: number,
  matchedImageUrl?: string
): NewsArticle {
  const clubIdSet = new Set<string>();
  const hay = `${item.clubTags.join(' ')} ${item.titleEn} ${item.titlePl}`.toLowerCase();

  for (const tag of item.clubTags) {
    const resolved = resolveClubId(tag);
    if (resolved) clubIdSet.add(resolved);
  }
  for (const club of CLUBS) {
    if (hay.includes(club.name.toLowerCase())) {
      clubIdSet.add(club.id);
    }
  }

  const keywords = Array.from(
    new Set(
      [
        ...item.clubTags,
        item.sourceHandle ?? '',
        item.highlightWordEn,
        item.highlightWordPl,
      ]
        .map((k) => k.trim())
        .filter((k) => k.length >= 2)
    )
  ).slice(0, 8);

  return {
    id: item.id,
    leagueId: item.league,
    clubIds: Array.from(clubIdSet).slice(0, 3),
    keywords,
    isHero: index === 0,
    isBreaking: item.isBreaking || index < 5,
    imageUrl: matchedImageUrl,
    useTacticalVisual: !matchedImageUrl,
    imageAlt: {
      pl: item.titlePl,
      en: item.titleEn,
    },
    publishedAgo: {
      pl: item.publishedRelativePl,
      en: item.publishedRelativeEn,
    },
    minutesAgo: estimateMinutesFromRelative(item.publishedRelativeEn, index),
    title: {
      pl: item.titlePl,
      en: item.titleEn,
    },
    graphicHeadline: {
      pl: item.graphicHeadlinePl,
      en: item.graphicHeadlineEn,
    },
    highlightWord: {
      pl: item.highlightWordPl,
      en: item.highlightWordEn,
    },
    teaser: {
      pl: item.shortLeadPl,
      en: item.shortLeadEn,
    },
    summary: {
      pl: item.fullArticlePl,
      en: item.fullArticleEn,
    },
    takeaways: {
      pl: [...item.tldrBulletsPl],
      en: [...item.tldrBulletsEn],
    },
    sourceName: item.sourceName,
    sourceUrl: item.sourceUrl,
    sourceType: item.sourceType,
    sourceTier: item.sourceTier,
    sourceHandle: item.sourceHandle,
    originalLang: 'pl',
    aiEnhanced: true,
  };
}

const INTEL_TRANSFER_REGEX =
  /\b(transfer|sign|signing|signed|deal|loan|bid|contract|clause|here we go|romano|wypożyczeni|kontrakt|negocjacj|klauzul|odejdzie|dołączy|przedłuży)\b/i;

const INTEL_CONFIRMED_REGEX =
  /\b(here we go|officially|official|oficjalnie|signed for|completes move|podpisał|przedłużył kontrakt)\b/i;

export function mapIntelItemsToTransfers(items: LiveFootballIntelItem[]): TransferRumor[] {
  const transfers: TransferRumor[] = [];

  for (const item of items) {
    const combined = `${item.titleEn} ${item.titlePl} ${item.shortLeadEn} ${item.shortLeadPl}`;
    if (!INTEL_TRANSFER_REGEX.test(combined)) continue;

    const isConfirmed = INTEL_CONFIRMED_REGEX.test(combined);
    const feeMatch = combined.match(/([€£$]\s?\d+(?:[.,]\d+)?\s?(?:m|M|mln|k)?)/);
    const feeLabel = feeMatch ? feeMatch[1].replace(/\s+/g, '') : null;

    const resolvedClubs = item.clubTags
      .map((tag) => ({ tag, id: resolveClubId(tag) }))
      .filter((c) => Boolean(c.tag));

    const fromClub = resolvedClubs[0];
    const toClub = resolvedClubs[1];

    const reliability =
      item.sourceTier === 1
        ? isConfirmed
          ? 10
          : 9
        : item.sourceTier === 2
          ? isConfirmed
            ? 8
            : 7
          : 6;

    transfers.push({
      id: `intel-tr-${item.id}`,
      playerName: item.titlePl.length <= 72 ? item.titlePl : `${item.titlePl.slice(0, 69)}…`,
      position: isConfirmed ? 'DEAL' : 'INSIDER',
      status: isConfirmed ? 'confirmed' : 'rumor',
      fromClubId: fromClub?.id ?? '',
      toClubId: toClub?.id ?? '',
      fromClub: fromClub?.tag ?? item.sourceName,
      toClub: toClub?.tag ?? (isConfirmed ? 'Official Deal' : 'Transfer Watch'),
      fee: {
        pl: feeLabel ?? (isConfirmed ? 'Potwierdzone' : 'Negocjacje'),
        en: feeLabel ?? (isConfirmed ? 'Confirmed' : 'In Talks'),
      },
      reliability,
      sourceNote: {
        pl: item.shortLeadPl,
        en: item.shortLeadEn,
      },
      sourceName: item.sourceHandle
        ? `${item.sourceName} · ${item.sourceHandle}`
        : item.sourceName,
      sourceUrl: item.sourceUrl,
      sourceHandle: item.sourceHandle,
      sourceTier: item.sourceTier,
      updatedAgo: {
        pl: item.publishedRelativePl,
        en: item.publishedRelativeEn,
      },
      isSpotlight: transfers.length === 0 && item.sourceTier === 1,
      keywords: [...item.clubTags, ...(item.sourceHandle ? [item.sourceHandle] : [])].slice(0, 6),
    });
  }

  return transfers;
}

export function readLiveIntelligenceCache(
  nowMs: number = Date.now(),
  storage?: Pick<Storage, 'getItem'>
): LiveIntelligenceBundle | null {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!store) return null;
    const raw = store.getItem(LIVE_INTEL_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LiveIntelligenceBundle;
    if (!parsed || !Array.isArray(parsed.items) || parsed.items.length === 0 || !parsed.fetchedAt) {
      return null;
    }
    const ageMs = nowMs - Date.parse(parsed.fetchedAt);
    if (!Number.isFinite(ageMs) || ageMs < 0 || ageMs > LIVE_INTEL_CACHE_TTL_MS) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function writeLiveIntelligenceCache(
  bundle: LiveIntelligenceBundle,
  storage?: Pick<Storage, 'setItem'>
): void {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!store) return;
    store.setItem(LIVE_INTEL_CACHE_KEY, JSON.stringify(bundle));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearLiveIntelligenceCache(storage?: Pick<Storage, 'removeItem'>): void {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!store) return;
    store.removeItem(LIVE_INTEL_CACHE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export async function fetchLiveFootballIntelligence(options?: {
  forceRefresh?: boolean;
}): Promise<LiveIntelligenceBundle> {
  const forceRefresh = Boolean(options?.forceRefresh);
  if (!forceRefresh) {
    const cached = readLiveIntelligenceCache();
    if (cached) return cached;
  }

  const response = await fetch('/api/intelligence/news', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      nowIso: new Date().toISOString(),
      forceRefresh,
    }),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    items?: unknown;
    groundedSources?: GroundedSource[];
    fetchedAt?: string;
    modelUsed?: string;
    error?: string;
  };

  if (!response.ok) {
    throw new Error(
      payload.error || `Live Football Intelligence request failed (HTTP ${response.status})`
    );
  }

  const groundedSources = Array.isArray(payload.groundedSources)
    ? payload.groundedSources.filter((s) => Boolean(s?.url))
    : [];

  const items = normalizeIntelligenceItems(payload.items, groundedSources);
  if (items.length === 0) {
    throw new Error('Gemini Search returned zero valid football intelligence items.');
  }

  const bundle: LiveIntelligenceBundle = {
    items,
    groundedSources,
    fetchedAt: payload.fetchedAt || new Date().toISOString(),
    modelUsed: payload.modelUsed || 'gemini-3.5-flash-lite',
  };

  writeLiveIntelligenceCache(bundle);
  return bundle;
}
