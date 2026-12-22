import type { Language, NewsArticle } from '../src/types/portal';
import type { GroundedSource } from '../src/utils/liveDataParser';
import {
  getArticleDisplayBody,
  getArticleDisplaySummary,
  getArticleDisplayTitle,
} from './translator';

export interface DeepArticleSection {
  id: 'what_happened' | 'background_context' | 'insider_reaction' | 'what_means_next';
  heading: string;
  body: string;
}

export interface DeepArticleExpansion {
  articleId: string;
  lang: Language;
  headline: string;
  bottomLineVerdict: string;
  tldrBullets: [string, string, string];
  sections: [
    DeepArticleSection,
    DeepArticleSection,
    DeepArticleSection,
    DeepArticleSection,
  ];
  readingMinutes: number;
  verifiedSources: GroundedSource[];
  generatedAt: string;
  modelUsed: string;
}

export const DEEP_ARTICLE_CACHE_KEY = 'pitchpulse_deep_articles_v1';
const MAX_CACHED_DEEP_ARTICLES = 40;

export const DEEP_SECTION_HEADINGS: Record<
  Language,
  Record<DeepArticleSection['id'], string>
> = {
  pl: {
    what_happened: 'Co dokładnie się stało?',
    background_context: 'Tło i kontekst',
    insider_reaction: 'Co mówią źródła i dziennikarze?',
    what_means_next: 'Co to oznacza dla klubu i kibiców?',
  },
  en: {
    what_happened: 'What Happened',
    background_context: 'Background & Context',
    insider_reaction: 'Insider & Media Reaction',
    what_means_next: 'What This Means Next',
  },
};

export const DEEP_ARTICLE_JSON_SCHEMA = {
  type: 'object',
  properties: {
    headline: { type: 'string' },
    bottomLineVerdict: { type: 'string' },
    tldrBullets: {
      type: 'array',
      items: { type: 'string' },
    },
    whatHappened: { type: 'string' },
    backgroundContext: { type: 'string' },
    insiderReaction: { type: 'string' },
    whatMeansNext: { type: 'string' },
  },
  required: [
    'headline',
    'bottomLineVerdict',
    'tldrBullets',
    'whatHappened',
    'backgroundContext',
    'insiderReaction',
    'whatMeansNext',
  ],
} as const;

export function buildDeepArticlePrompt(params: {
  title: string;
  summary: string;
  sourceName: string;
  sourceUrl?: string;
  leagueLabel?: string;
  targetLang: Language;
  nowIso?: string;
}): string {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const langName = params.targetLang === 'pl' ? 'Polish' : 'English';
  const h = DEEP_SECTION_HEADINGS[params.targetLang];

  return [
    `CURRENT UTC DATE/TIME: ${nowIso}`,
    `You are a senior football investigative editor writing an Apple News+ flagship long-form article in natural, authoritative ${langName}.`,
    'Use Google Search to verify every real fact, date, scoreline, contract detail, fee, and journalist quote related to this exact story. NEVER invent quotes, stats, or rumors not grounded in real reporting.',
    '',
    'STORY BRIEF:',
    `- Headline: ${params.title}`,
    `- Initial Excerpt: ${params.summary}`,
    `- Primary Source: ${params.sourceName}${params.sourceUrl ? ` (${params.sourceUrl})` : ''}`,
    params.leagueLabel ? `- Competition: ${params.leagueLabel}` : '',
    '',
    `Return strictly valid JSON in ${langName} with these exact fields (NO markdown fences):`,
    `- "headline": Magazine-grade editorial headline in ${langName}.`,
    `- "bottomLineVerdict": Crisp 1-sentence bottom-line verdict summarizing the real stakes in ${langName}.`,
    `- "tldrBullets": Array of EXACTLY 3 crisp, factual bullet points in ${langName}.`,
    `- "whatHappened": Section 1 ("${h.what_happened}") — 3–4 rich factual sentences with exact real names, dates, match details, or figures.`,
    `- "backgroundContext": Section 2 ("${h.background_context}") — 3–4 sentences covering season stats, contract situation, or recent form behind the story.`,
    `- "insiderReaction": Section 3 ("${h.insider_reaction}") — 3–4 sentences summarizing verified journalist/club reports and reactions.`,
    `- "whatMeansNext": Section 4 ("${h.what_means_next}") — 3–4 sentences analyzing tactical, league table, or transfer window impact.`,
  ]
    .filter(Boolean)
    .join('\n');
}

export function normalizeDeepArticleResponse(
  raw: Record<string, unknown>,
  meta: {
    articleId: string;
    lang: Language;
    fallbackTitle: string;
    fallbackSummary: string;
    fallbackSourceName: string;
    fallbackSourceUrl?: string;
    groundedCitations?: GroundedSource[];
    modelUsed?: string;
  }
): DeepArticleExpansion {
  const headings = DEEP_SECTION_HEADINGS[meta.lang];
  const str = (val: unknown, fallback: string) =>
    typeof val === 'string' && val.trim().length > 0 ? val.trim() : fallback;

  const headline = str(raw.headline, meta.fallbackTitle);
  const bottomLineVerdict = str(
    raw.bottomLineVerdict,
    meta.fallbackSummary.split(/[.!?]+/)[0]?.trim() || meta.fallbackTitle
  );

  const rawBullets = Array.isArray(raw.tldrBullets)
    ? raw.tldrBullets
        .map((x) => (typeof x === 'string' ? x.trim() : ''))
        .filter(Boolean)
    : [];
  const defaultBullets =
    meta.lang === 'pl'
      ? [
          bottomLineVerdict,
          `Doniesienie oparte na raporcie: ${meta.fallbackSourceName}.`,
          'Szczegółowa analiza tła i konsekwencji w 4 sekcjach poniżej.',
        ]
      : [
          bottomLineVerdict,
          `Reporting attributed to ${meta.fallbackSourceName}.`,
          'Full context, media reaction, and next-step impact detailed below.',
        ];
  while (rawBullets.length < 3) {
    rawBullets.push(defaultBullets[rawBullets.length] || defaultBullets[0]);
  }

  const sections: DeepArticleExpansion['sections'] = [
    {
      id: 'what_happened',
      heading: headings.what_happened,
      body: str(raw.whatHappened, meta.fallbackSummary),
    },
    {
      id: 'background_context',
      heading: headings.background_context,
      body: str(raw.backgroundContext, meta.fallbackSummary),
    },
    {
      id: 'insider_reaction',
      heading: headings.insider_reaction,
      body: str(
        raw.insiderReaction,
        meta.lang === 'pl'
          ? `Informacje przekazane przez ${meta.fallbackSourceName} wywołały szeroką dyskusję wśród obserwatorów rozgrywek.`
          : `Reports from ${meta.fallbackSourceName} have drawn close attention across football media.`
      ),
    },
    {
      id: 'what_means_next',
      heading: headings.what_means_next,
      body: str(
        raw.whatMeansNext,
        meta.lang === 'pl'
          ? 'Najbliższe kolejki i decyzje sztabu pokażą, jak ta sytuacja przełoży się na układ tabeli i ruchy kadrowe.'
          : 'Upcoming fixtures and boardroom decisions will clarify how this impacts the standings and squad plans.'
      ),
    },
  ];

  // Deduplicate verified grounding links + original article URL
  const sourceMap = new Map<string, GroundedSource>();
  if (meta.fallbackSourceUrl && /^https?:\/\//i.test(meta.fallbackSourceUrl)) {
    sourceMap.set(meta.fallbackSourceUrl, {
      title: meta.fallbackSourceName || 'Primary Source',
      url: meta.fallbackSourceUrl,
    });
  }
  for (const cit of meta.groundedCitations ?? []) {
    if (cit?.url && /^https?:\/\//i.test(cit.url) && !sourceMap.has(cit.url)) {
      let label = cit.title?.trim() || '';
      if (!label) {
        try {
          label = new URL(cit.url).hostname.replace(/^www\./, '');
        } catch {
          label = cit.url;
        }
      }
      sourceMap.set(cit.url, { title: label, url: cit.url });
    }
  }

  const totalWords = sections
    .map((s) => s.body)
    .join(' ')
    .split(/\s+/)
    .filter(Boolean).length;
  const readingMinutes = Math.max(2, Math.min(8, Math.round(totalWords / 160) || 3));

  return {
    articleId: meta.articleId,
    lang: meta.lang,
    headline,
    bottomLineVerdict,
    tldrBullets: [rawBullets[0], rawBullets[1], rawBullets[2]],
    sections,
    readingMinutes,
    verifiedSources: Array.from(sourceMap.values()).slice(0, 10),
    generatedAt: new Date().toISOString(),
    modelUsed: meta.modelUsed || 'gemini-3.5-flash-lite',
  };
}

function makeCacheKey(articleId: string, lang: Language): string {
  return `${articleId}::${lang}`;
}

export function readDeepArticleCache(
  articleId: string,
  lang: Language,
  storage?: Pick<Storage, 'getItem'>
): DeepArticleExpansion | null {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!store) return null;
    const raw = store.getItem(DEEP_ARTICLE_CACHE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, DeepArticleExpansion>;
    const hit = map?.[makeCacheKey(articleId, lang)];
    if (!hit || !Array.isArray(hit.sections) || hit.sections.length !== 4) {
      return null;
    }
    return hit;
  } catch {
    return null;
  }
}

export function writeDeepArticleCache(
  expansion: DeepArticleExpansion,
  storage?: Pick<Storage, 'getItem' | 'setItem'>
): void {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!store) return;
    let map: Record<string, DeepArticleExpansion> = {};
    const existing = store.getItem(DEEP_ARTICLE_CACHE_KEY);
    if (existing) {
      map = JSON.parse(existing) as Record<string, DeepArticleExpansion>;
    }
    map[makeCacheKey(expansion.articleId, expansion.lang)] = expansion;

    // Trim oldest entries beyond cap so localStorage stays compact
    const entries = Object.entries(map);
    if (entries.length > MAX_CACHED_DEEP_ARTICLES) {
      entries.sort(
        (a, b) => Date.parse(b[1].generatedAt || '0') - Date.parse(a[1].generatedAt || '0')
      );
      map = Object.fromEntries(entries.slice(0, MAX_CACHED_DEEP_ARTICLES));
    }

    store.setItem(DEEP_ARTICLE_CACHE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

const SOURCE_PREFIX_RE = /^(źródło|source)\s*:/i;

export function buildCardTldrBullets(article: NewsArticle, lang: Language): [string, string, string] {
  const displayBody = getArticleDisplayBody(article, lang);
  const displaySummary = getArticleDisplaySummary(article, lang);
  const rawExisting = (article.takeaways?.[lang] ?? [])
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && !/kliknij|click "/i.test(s));

  const factualExisting = rawExisting.filter((s) => !SOURCE_PREFIX_RE.test(s));

  const sentences = (displayBody || displaySummary || '')
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 16 && !SOURCE_PREFIX_RE.test(s));

  const merged: string[] = [];
  const pushUnique = (line: string) => {
    const norm = line.trim().toLowerCase();
    if (!norm) return;
    if (merged.some((m) => m.toLowerCase() === norm)) return;
    if (SOURCE_PREFIX_RE.test(line) && merged.some((m) => SOURCE_PREFIX_RE.test(m))) return;
    merged.push(line.trim());
  };

  for (const s of sentences) {
    if (merged.length >= 3) break;
    pushUnique(s);
  }
  for (const s of factualExisting) {
    if (merged.length >= 3) break;
    pushUnique(s);
  }

  const fallbackMeta =
    lang === 'pl'
      ? `Źródło: ${article.sourceName}${article.sourceHandle ? ` (${article.sourceHandle})` : ''} · ${article.publishedAgo.pl}.`
      : `Source: ${article.sourceName}${article.sourceHandle ? ` (${article.sourceHandle})` : ''} · ${article.publishedAgo.en}.`;

  const fallbackNext =
    lang === 'pl'
      ? 'Pełny raport w trybie Czytaj pełny artykuł: tło, reakcje mediów i wpływ na kolejne mecze.'
      : 'Open Full Story for a 4-section deep dive with context, media reaction, and next-step impact.';

  const fallbackVerification =
    lang === 'pl'
      ? 'Zweryfikowana depesza na żywo — kliknij źródło w czytniku, aby przejść do oryginału.'
      : 'Verified live dispatch — open the reader to inspect grounded source links.';

  if (merged.length < 3) pushUnique(fallbackMeta);
  if (merged.length < 3) pushUnique(fallbackNext);
  if (merged.length < 3) pushUnique(fallbackVerification);

  return [merged[0], merged[1], merged[2]];
}

export async function fetchDeepArticleExpansion(
  article: NewsArticle,
  lang: Language,
  leagueLabel?: string,
  forceRefresh = false
): Promise<DeepArticleExpansion> {
  if (!forceRefresh) {
    const cached = readDeepArticleCache(article.id, lang);
    if (cached) return cached;
  }

  const response = await fetch('/api/ai/deep-article', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      articleId: article.id,
      title: getArticleDisplayTitle(article, lang),
      summary: getArticleDisplayBody(article, lang) || getArticleDisplaySummary(article, lang),
      sourceName: article.sourceName,
      sourceUrl: article.sourceUrl,
      leagueLabel,
      targetLang: lang,
      nowIso: new Date().toISOString(),
    }),
  });

  const payload = (await response.json().catch(() => ({}))) as DeepArticleExpansion & {
    error?: string;
  };

  if (!response.ok) {
    throw new Error(
      payload.error || `Deep article expansion failed (HTTP ${response.status})`
    );
  }

  if (!Array.isArray(payload.sections) || payload.sections.length !== 4) {
    throw new Error('Incomplete deep article structure returned by server.');
  }

  writeDeepArticleCache(payload);
  return payload;
}
