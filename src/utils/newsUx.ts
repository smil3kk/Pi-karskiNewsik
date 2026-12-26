import type { Language, NewsArticle } from '../types/portal.ts';

export type NewsCategoryFilterId =
  | 'all'
  | 'transfers'
  | 'ucl'
  | 'polish'
  | 'hits';

export interface NewsCategoryPillDef {
  id: NewsCategoryFilterId;
  label: { pl: string; en: string };
}

export const NEWS_PAGE_SIZE = 15;

export const NEWS_CATEGORY_PILLS: readonly NewsCategoryPillDef[] = [
  { id: 'all', label: { pl: 'Wszystkie', en: 'All' } },
  { id: 'transfers', label: { pl: 'Transfery', en: 'Transfers' } },
  { id: 'ucl', label: { pl: 'Liga Mistrzów', en: 'Champions League' } },
  { id: 'polish', label: { pl: 'Polacy', en: 'Polish Stars' } },
  { id: 'hits', label: { pl: 'Hity dnia', en: 'Top Hits' } },
] as const;

const TRANSFER_CATEGORY_RE =
  /\b(transfer\w*|wypo[żz]yczen\w*|klauzul\w*|ofert[ayę]|negocjacj\w*|cel\s+transferow\w*|odej[śs]ci\w*|wzmocnien\w*|wolny\s+agent|okienk\w*|nowy\s+kontrakt|przed[łl]u[żz]y[łl]|podpisa[łl]|here\s+we\s+go|loan\s+deal|signing|release\s+clause|free\s+agent|transfer\s+target|swap\s+deal|medical|contract\s+extension|fabrizio\s+romano|ornstein|plettenberg)\b/i;

const UCL_CATEGORY_RE =
  /\b(lig[aieę]\s+mistrz[óo]w|champions\s+league|\bucl\b|puchar\w*\s+europy|faza\s+ligowa\s+lm|[ćc]wier[ćc]fina[łl]\w*\s+lm|p[óo][łl]fina[łl]\w*\s+lm|fina[łl]\w*\s+lm)\b/i;

const OFFICIAL_HIT_RE =
  /\b(oficjaln[aeyio]|komunikat|og[łl]osi[łl]|podpisa[łl]|nowy\s+kontrakt|przed[łl]u[żz]y[łl]|zatwierdzon\w*|official|confirmed|announced|contract\s+extension|new\s+deal|here\s+we\s+go|breaking)\b/i;

const POLISH_CLUB_IDS = new Set([
  'lech',
  'legia',
  'rakow',
  'jagiellonia',
  'pogon',
  'widzew',
  'gornik',
  'cracovia',
  'slask',
  'piast',
  'motor',
  'katowice',
  'radomiak',
  'korona',
  'stal',
  'puszcza',
  'lechia',
  'zaglebie',
  'poland',
  'polska',
]);

const MAJOR_CLUB_IDS = new Set([
  'real-madrid',
  'barcelona',
  'atletico',
  'man-city',
  'man-utd',
  'arsenal',
  'liverpool',
  'chelsea',
  'tottenham',
  'bayern',
  'dortmund',
  'leverkusen',
  'inter',
  'ac-milan',
  'juventus',
  'napoli',
  'psg',
]);

const POLISH_FOOTBALL_RE =
  /\b(ekstraklas\w*|reprezentacj\w*\s+polsk\w*|polsk[aąeio]\s+(kadr\w*|reprezentacj\w*|pi[łl]k\w*|bramkarz\w*|napastnik\w*|pomocnik\w*|obro[ńn]c\w*|trener\w*|selekcjoner\w*)|bia[łl]o-czerwon\w*|pzpn|probierz\w*|jan\s+urban|puchar\w*\s+polski|poland\s+national|poland's|polish\s+(international|striker|forward|keeper|goalkeeper|midfielder|defender|winger|captain|star)|lech\s+pozna[ńn]|legia\s+warszawa|rak[óo]w\s+cz[ęe]stochowa|jagielloni\w*|pogo[ńn]\s+szczecin|widzew\w*|g[óo]rnik\s+zabrze|cracovi\w*|[śs]l[ąa]sk\s+wroc[łl]aw|motor\s+lublin|lechia\s+gda[ńn]sk|stal\s+mielec|lewandowsk\w*|szcz[ęe]sn\w*|szczesn\w*|zieli[ńn]sk\w*|zielinsk\w*|zalewsk\w*|kiwior\w*|marcin\s+bu[łl]k\w*|bu[łl]k[aąei]|bulka|skorupsk\w*|dr[ąa]gowsk\w*|dragowsk\w*|grabar\w*|matty\s+cash|bednarek\w*|dawidowicz\w*|walukiewicz\w*|pi[ąa]tkowsk\w*|piatkowsk\w*|moder\w*|szyma[ńn]sk\w*|szymansk\w*|urba[ńn]sk\w*|urbansk\w*|frankowsk\w*|kami[ńn]sk\w*|kaminsk\w*|pi[ąa]tek|piatka|pi[ąa]tka|[śs]widersk\w*|swidersk\w*|buks[aąey]|milik\w*|slisz\w*|bogusz\w*|marczuk\w*|oyedele|koz[łl]owsk\w*|kozlowsk\w*|st[ęe]pi[ńn]sk\w*|stepinsk\w*|karbownik\w*|puchacz\w*|bereszy[ńn]sk\w*|bereszynsk\w*|k[ęe]dzior\w*|kedzior\w*|witesk\w*|grosick\w*|kownack\w*|marchwi[ńn]sk\w*|marchwinsk\w*|sk[óo]ra[śs]\w*|skoras\w*|piotrowsk\w*|romanczuk\w*|ka[łl]uzi[ńn]sk\w*|kaluzinsk\w*)\b/i;

function buildArticleSearchText(article: NewsArticle): string {
  return [
    article.titlePl ?? '',
    article.title.pl ?? '',
    article.title.en ?? '',
    article.summaryPl ?? '',
    article.teaser.pl ?? '',
    article.teaser.en ?? '',
    article.summary.pl ?? '',
    article.summary.en ?? '',
    ...(article.keywords ?? []),
  ]
    .filter(Boolean)
    .join(' ');
}

export function articleMatchesNewsCategory(
  article: NewsArticle,
  category: NewsCategoryFilterId
): boolean {
  if (category === 'all') return true;

  if (category === 'transfers') {
    if (article.category === 'transfer') return true;
    if (/transfer/i.test(article.sourceName)) return true;
    return TRANSFER_CATEGORY_RE.test(buildArticleSearchText(article));
  }

  if (category === 'ucl') {
    if (article.leagueId === 'ucl') return true;
    return UCL_CATEGORY_RE.test(buildArticleSearchText(article));
  }

  if (category === 'polish') {
    if (article.leagueId === 'ekstraklasa') return true;
    if (article.clubIds.some((id) => POLISH_CLUB_IDS.has(id))) return true;
    return POLISH_FOOTBALL_RE.test(buildArticleSearchText(article));
  }

  // 'hits' — top scored / official / major clubs
  if (article.isHero || article.isBreaking) return true;
  if (typeof article.topScore === 'number' && article.topScore >= 45) return true;
  if (article.sourceBadge === 'OPTA') return true;
  if (
    OFFICIAL_HIT_RE.test(
      `${article.titlePl ?? ''} ${article.title.pl ?? ''} ${article.title.en ?? ''}`
    )
  ) {
    return true;
  }
  const hasMajorClub = article.clubIds.some((id) => MAJOR_CLUB_IDS.has(id));
  if (hasMajorClub && (article.sourceTier === 1 || article.minutesAgo <= 360 || Boolean(article.imageUrl))) {
    return true;
  }
  return false;
}

export function filterArticlesByNewsCategory(
  articles: NewsArticle[],
  category: NewsCategoryFilterId
): NewsArticle[] {
  if (category === 'all') return articles;
  return articles.filter((article) => articleMatchesNewsCategory(article, category));
}

/**
 * Estimates reading time in minutes from the real word count of the article's
 * title, richest body/summary text, and unique takeaways (~180 words/min).
 */
export function estimateArticleReadingMinutes(
  article: NewsArticle,
  lang: Language
): number {
  const title =
    lang === 'pl'
      ? article.titlePl || article.title.pl || article.title.en || ''
      : article.title.en || article.title.pl || '';

  const body =
    lang === 'pl'
      ? article.bodyPl ||
        article.summary.pl ||
        article.summaryPl ||
        article.teaser.pl ||
        article.summary.en ||
        article.teaser.en ||
        ''
      : article.summary.en ||
        article.teaser.en ||
        article.summary.pl ||
        article.teaser.pl ||
        '';

  const normalizedBody = body.toLowerCase();
  const takeaways = (article.takeaways?.[lang] ?? []).filter((item) => {
    const trimmed = item.trim();
    return trimmed.length > 0 && !normalizedBody.includes(trimmed.toLowerCase());
  });

  const combined = [title, body, ...takeaways].join(' ').trim();
  if (!combined) {
    return Math.max(1, Math.min(10, Math.round(article.readingMinutes ?? 1)));
  }

  const wordCount = combined.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.min(10, Math.ceil(wordCount / 180)));
}

export function formatReadingTimeTag(minutes: number): string {
  return `${Math.max(1, Math.round(minutes))} min`;
}

export function formatNewsCountLabel(count: number, lang: Language): string {
  const safeCount = Math.max(0, Math.floor(count));
  if (lang === 'en') {
    return safeCount === 1 ? '1 story' : `${safeCount} stories`;
  }
  const mod10 = safeCount % 10;
  const mod100 = safeCount % 100;
  if (safeCount === 1) return '1 news';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `${safeCount} newsy`;
  }
  return `${safeCount} newsów`;
}
