import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Loader2,
  Plus,
  RefreshCw,
  Share2,
  Smartphone,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import type { MatchPick, NewsArticle, TransferRumor } from '../../types/portal';
import {
  INSTAGRAM_HANDLE,
  SITE_DOMAIN,
  TIKTOK_NAME,
  sanitizeTikTokCaption,
} from '../../../config/brand';
import { CLUBS_BY_ID, LEAGUES_BY_ID } from '../../data/catalog';
import { resolveClubAccentHex } from '../../utils/clubColors';
import {
  safeGetJson,
  safeSetJson,
  type PartialStorageLike,
  type StorageLike,
} from '../../utils/safeStorage';
import {
  getArticleDisplayBody,
  getArticleDisplaySummary,
  getArticleDisplayTitle,
  getTransferDisplaySummary,
  getTransferDisplayTitle,
} from '../../../services/translator';

export const DAILY_STORIES_DRAFT_STORAGE_KEY = 'vg_admin_daily_draft_v1';
export const MAX_DAILY_STORIES_SLIDES = 12;
const PREVIEW_DEBOUNCE_MS = 450;

export type DailyStorySlideType = 'cover' | 'news' | 'scores' | 'transfer' | 'outro';

export interface DailyScoreLine {
  id: string;
  home: string;
  score: string;
  away: string;
  league: string;
  status: string;
}

export interface DailyStorySlide {
  id: string;
  type: DailyStorySlideType;
  title: string;
  body: string;
  badge: string;
  club: string;
  sourceName: string;
  imageUrl: string;
  articleUrl: string;
  accentHex: string;
  // Transfer-specific fields
  fromClub: string;
  toClub: string;
  fee: string;
  transferStatus: string;
  // Scores-specific fields
  matches: DailyScoreLine[];
  // Outro-specific fields
  question: string;
}

export interface DailyPublishedEdition {
  publishedAt: string;
  dateLabel: string;
  slideCount: number;
  slides: DailyStorySlide[];
  caption: string;
}

export interface DailyStoriesDraftPayload {
  version: 1;
  updatedAt: string;
  dateLabel: string;
  slides: DailyStorySlide[];
  selectedSlideId: string;
  publishedEdition: DailyPublishedEdition | null;
}

export interface DailyStoriesStudioProps {
  articles: NewsArticle[];
  transfers: TransferRumor[];
  matches: MatchPick[];
  onNotify?: (message: string, accent?: 'sapphire' | 'gold') => void;
  onUnauthorized?: () => void;
}

interface SlideTypeMeta {
  type: DailyStorySlideType;
  badgeLabel: string;
  menuLabel: string;
  description: string;
  pillClass: string;
  dotColor: string;
}

const SLIDE_TYPE_META: Record<DailyStorySlideType, SlideTypeMeta> = {
  cover: {
    type: 'cover',
    badgeLabel: 'Okładka',
    menuLabel: 'Okładka',
    description: 'Pełnoekranowe zdjęcie + mocny nagłówek dnia',
    pillClass: 'bg-[#0A84FF]/20 text-[#64D2FF] border-[#0A84FF]/40',
    dotColor: '#0A84FF',
  },
  news: {
    type: 'news',
    badgeLabel: 'News',
    menuLabel: 'News',
    description: 'Zdjęcie 52% + karta redakcyjna z opisem',
    pillClass: 'bg-sky-500/20 text-sky-300 border-sky-400/40',
    dotColor: '#38BDF8',
  },
  scores: {
    type: 'scores',
    badgeLabel: 'Wyniki',
    menuLabel: 'Wyniki dnia',
    description: 'Do 5 wyników meczowych w stylu Apple Sports',
    pillClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40',
    dotColor: '#30D158',
  },
  transfer: {
    type: 'transfer',
    badgeLabel: 'Transfer',
    menuLabel: 'Transfer dnia',
    description: 'Baner Klub Z → Klub Do + status + kwota',
    pillClass: 'bg-amber-500/20 text-amber-300 border-amber-400/40',
    dotColor: '#FFB340',
  },
  outro: {
    type: 'outro',
    badgeLabel: 'Finał',
    menuLabel: 'Finał CTA',
    description: 'Pytanie do komentarzy + promo VeloGoal',
    pillClass: 'bg-purple-500/20 text-purple-300 border-purple-400/40',
    dotColor: '#BF5AF2',
  },
};

const SLIDE_ADD_OPTIONS: DailyStorySlideType[] = [
  'cover',
  'news',
  'scores',
  'transfer',
  'outro',
];

const NEWS_BADGE_PRESETS = ['🔥 TEMAT DNIA', '⚡ PILNE', '🏆 LIGA MISTRZÓW', '🔥 TEMAT'];
const TRANSFER_STATUS_PRESETS = ['OFICJALNIE', 'HERE WE GO', 'GORĄCA PLOTKA'];
const OUTRO_QUESTION_PRESETS = [
  'Który temat dzisiaj najmocniejszy? Daj znać w komentarzu',
  'Kto wygra dzisiejszy hit? Pisz wynik w komentarzu!',
  'Który transfer zrobi największą różnicę? Komentuj!',
];

let uidSeq = 1;
function nextLocalId(prefix: string): string {
  uidSeq += 1;
  return `${prefix}-${Date.now().toString(36)}-${uidSeq.toString(36)}`;
}

export function getTodayPolishDateLabel(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Warsaw',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).formatToParts(now);
  const d = parts.find((p) => p.type === 'day')?.value || '01';
  const m = parts.find((p) => p.type === 'month')?.value || '01';
  const y = parts.find((p) => p.type === 'year')?.value || '2026';
  return `${d}.${m}.${y}`;
}

function formatWarsawTimestamp(iso: string): string {
  try {
    return new Intl.DateTimeFormat('pl-PL', {
      timeZone: 'Europe/Warsaw',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function cleanText(raw: string, maxLen: number): string {
  const normalized = raw.replace(/\s+/g, ' ').trim();
  if (!normalized || maxLen <= 0) return '';
  if (normalized.length <= maxLen) return normalized;
  const sliced = normalized.slice(0, maxLen);
  const lastSpace = sliced.lastIndexOf(' ');
  const cut = lastSpace > Math.floor(maxLen * 0.5) ? sliced.slice(0, lastSpace) : sliced;
  return `${cut.replace(/[,.:;\-–—\s]+$/g, '').trim()}…`;
}

function isValidHttpUrl(raw: string): boolean {
  return /^https?:\/\//i.test(raw.trim());
}

function toHashtag(raw: string): string {
  const cleaned = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/gi, 'l')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toLowerCase();
  return cleaned.length >= 2 ? `#${cleaned}` : '';
}

function extractKickoffClock(match: MatchPick): string {
  const raw = `${match.kickoff?.pl || ''} ${match.kickoff?.en || ''}`;
  const m = raw.match(/\b(\d{1,2}:\d{2})\b/);
  return m ? m[1] : 'vs';
}

export function buildScoreLinesFromMatches(matches: MatchPick[]): DailyScoreLine[] {
  const prioritized = [...matches].sort((a, b) => {
    const stateRank = (m: MatchPick) => {
      const hasScore =
        m.homeScore !== undefined &&
        m.homeScore !== '' &&
        m.awayScore !== undefined &&
        m.awayScore !== '';
      if (m.matchState === 'in' && hasScore) return 400;
      if (m.matchState === 'post' && hasScore) return 300;
      if (m.matchState === 'in') return 250;
      if (m.matchState === 'post') return 200;
      return 100;
    };
    const scoreA =
      stateRank(a) +
      (a.isPickOfDay ? 40 : 0) +
      (a.isMarquee ? 25 : 0) +
      (a.isTopPick ? 15 : 0);
    const scoreB =
      stateRank(b) +
      (b.isPickOfDay ? 40 : 0) +
      (b.isMarquee ? 25 : 0) +
      (b.isTopPick ? 15 : 0);
    return scoreB - scoreA;
  });

  const picked = prioritized.slice(0, 5).map((m, idx): DailyScoreLine => {
    const home =
      m.homeTeamName || CLUBS_BY_ID[m.homeClubId]?.name || 'Gospodarze';
    const away =
      m.awayTeamName || CLUBS_BY_ID[m.awayClubId]?.name || 'Goście';
    const hasNumericScore =
      (m.matchState === 'in' || m.matchState === 'post') &&
      m.homeScore !== undefined &&
      m.homeScore !== '' &&
      m.awayScore !== undefined &&
      m.awayScore !== '';
    const score = hasNumericScore
      ? `${m.homeScore}-${m.awayScore}`
      : extractKickoffClock(m);
    const league =
      LEAGUES_BY_ID[m.leagueId]?.name?.pl ||
      m.leagueId.replace(/-/g, ' ').toUpperCase();
    const status =
      m.matchState === 'in'
        ? (m.liveClock || 'NA ŻYWO').toUpperCase()
        : m.matchState === 'post'
          ? 'KONIEC'
          : 'DZIŚ';

    return {
      id: `score-${m.id || idx}`,
      home: cleanText(home, 22),
      score: cleanText(score, 12),
      away: cleanText(away, 22),
      league: cleanText(league, 24),
      status: cleanText(status, 14),
    };
  });

  if (picked.length > 0) return picked;

  return [
    {
      id: nextLocalId('score'),
      home: 'Real Madryt',
      score: '2-1',
      away: 'FC Barcelona',
      league: 'La Liga',
      status: 'KONIEC',
    },
    {
      id: nextLocalId('score'),
      home: 'Arsenal',
      score: '3-1',
      away: 'Chelsea',
      league: 'Premier League',
      status: 'KONIEC',
    },
    {
      id: nextLocalId('score'),
      home: 'Lech Poznań',
      score: '2-0',
      away: 'Legia Warszawa',
      league: 'Ekstraklasa',
      status: 'KONIEC',
    },
  ];
}

function buildArticleSlide(
  article: NewsArticle | undefined,
  type: 'cover' | 'news',
  fallbackTitle: string
): DailyStorySlide {
  if (!article) {
    return createEmptyDailySlide(type, []);
  }
  const club = article.clubIds[0] ? CLUBS_BY_ID[article.clubIds[0]] : undefined;
  const leagueName = LEAGUES_BY_ID[article.leagueId]?.name?.pl || '';
  const title = cleanText(getArticleDisplayTitle(article, 'pl') || fallbackTitle, 108);
  const summary = getArticleDisplaySummary(article, 'pl');
  const fullBody = getArticleDisplayBody(article, 'pl') || summary || title;
  const clubName = cleanText(
    club?.name || leagueName || article.sourceName || 'PIŁKA NOŻNA',
    28
  );
  const accentHex = resolveClubAccentHex(
    club?.id,
    `${clubName} ${title}`,
    club?.primaryColor
  );

  const badge =
    type === 'cover'
      ? article.isBreaking
        ? '⚡ PILNE'
        : '🔥 TEMAT DNIA'
      : article.isBreaking
        ? '⚡ PILNE'
        : article.leagueId === 'ucl'
          ? '🏆 LIGA MISTRZÓW'
          : '🔥 TEMAT';

  return {
    id: nextLocalId(type),
    type,
    title,
    body: cleanText(type === 'cover' ? summary || fullBody : fullBody, type === 'cover' ? 136 : 275),
    badge,
    club: clubName,
    sourceName: cleanText(article.sourceName || 'VeloGoal', 36),
    imageUrl: article.imageUrl && isValidHttpUrl(article.imageUrl) ? article.imageUrl : '',
    articleUrl: article.sourceUrl && isValidHttpUrl(article.sourceUrl) ? article.sourceUrl : '',
    accentHex,
    fromClub: '',
    toClub: '',
    fee: '',
    transferStatus: '',
    matches: [],
    question: '',
  };
}

function buildTransferSlide(transfer: TransferRumor | undefined): DailyStorySlide {
  if (!transfer) {
    return createEmptyDailySlide('transfer', []);
  }
  const fromClub = cleanText(
    CLUBS_BY_ID[transfer.fromClubId]?.name || transfer.fromClub || 'OBECNY KLUB',
    24
  );
  const toClub = cleanText(
    CLUBS_BY_ID[transfer.toClubId]?.name || transfer.toClub || 'NOWY KLUB',
    24
  );
  const title = cleanText(getTransferDisplayTitle(transfer, 'pl'), 88);
  const body = cleanText(getTransferDisplaySummary(transfer, 'pl') || title, 180);
  const fee = cleanText(transfer.fee?.pl || transfer.fee?.en || '', 22);
  const transferStatus =
    transfer.status === 'confirmed'
      ? 'OFICJALNIE'
      : transfer.reliability >= 8
        ? 'HERE WE GO'
        : 'GORĄCA PLOTKA';
  const toClubObj = CLUBS_BY_ID[transfer.toClubId];
  const accentHex = resolveClubAccentHex(
    toClubObj?.id,
    `${toClub} ${title}`,
    toClubObj?.primaryColor || '#FFB340'
  );

  return {
    id: nextLocalId('transfer'),
    type: 'transfer',
    title,
    body,
    badge: transferStatus,
    club: toClub,
    sourceName: cleanText(transfer.sourceName || 'VeloGoal Mercato', 36),
    imageUrl: transfer.imageUrl && isValidHttpUrl(transfer.imageUrl) ? transfer.imageUrl : '',
    articleUrl: transfer.sourceUrl && isValidHttpUrl(transfer.sourceUrl) ? transfer.sourceUrl : '',
    accentHex,
    fromClub,
    toClub,
    fee,
    transferStatus,
    matches: [],
    question: '',
  };
}

export function createEmptyDailySlide(
  type: DailyStorySlideType,
  matches: MatchPick[] = []
): DailyStorySlide {
  if (type === 'cover') {
    return {
      id: nextLocalId('cover'),
      type: 'cover',
      title: 'Najważniejszy temat piłkarski dnia',
      body: 'Sprawdź skrót największych wydarzeń, wyników i plotek transferowych w VeloGoal Daily.',
      badge: '🔥 TEMAT DNIA',
      club: 'PIŁKA NOŻNA',
      sourceName: 'VeloGoal',
      imageUrl: '',
      articleUrl: '',
      accentHex: '#0A84FF',
      fromClub: '',
      toClub: '',
      fee: '',
      transferStatus: '',
      matches: [],
      question: '',
    };
  }
  if (type === 'news') {
    return {
      id: nextLocalId('news'),
      type: 'news',
      title: 'Gorące wydarzenie na europejskich boiskach',
      body: 'Najważniejsze fakty, tło sportowe i reakcje po dzisiejszych wydarzeniach w piłce nożnej.',
      badge: '🔥 TEMAT',
      club: 'PIŁKA EUROPEJSKA',
      sourceName: 'VeloGoal',
      imageUrl: '',
      articleUrl: '',
      accentHex: '#0A84FF',
      fromClub: '',
      toClub: '',
      fee: '',
      transferStatus: '',
      matches: [],
      question: '',
    };
  }
  if (type === 'scores') {
    return {
      id: nextLocalId('scores'),
      type: 'scores',
      title: 'WYNIKI DNIA',
      body: 'Przegląd najważniejszych dzisiejszych spotkań.',
      badge: 'WYNIKI',
      club: 'RAPORT MECZOWY',
      sourceName: 'VeloGoal Live',
      imageUrl: '',
      articleUrl: '',
      accentHex: '#30D158',
      fromClub: '',
      toClub: '',
      fee: '',
      transferStatus: '',
      matches: buildScoreLinesFromMatches(matches),
      question: '',
    };
  }
  if (type === 'transfer') {
    return {
      id: nextLocalId('transfer'),
      type: 'transfer',
      title: 'Gorący temat na rynku transferowym',
      body: 'Rozmowy między klubami przyspieszają. Sprawdź wszystkie szczegóły na VeloGoal.',
      badge: 'GORĄCA PLOTKA',
      club: 'TRANSFERY',
      sourceName: 'VeloGoal Mercato',
      imageUrl: '',
      articleUrl: '',
      accentHex: '#FFB340',
      fromClub: 'Obecny klub',
      toClub: 'Nowy klub',
      fee: '45 MLN €',
      transferStatus: 'GORĄCA PLOTKA',
      matches: [],
      question: '',
    };
  }
  return {
    id: nextLocalId('outro'),
    type: 'outro',
    title: 'Finał VeloGoal Daily',
    body: OUTRO_QUESTION_PRESETS[0],
    badge: 'FINAŁ CTA',
    club: 'VELOGOAL',
    sourceName: 'VeloGoal',
    imageUrl: '',
    articleUrl: '',
    accentHex: '#0A84FF',
    fromClub: '',
    toClub: '',
    fee: '',
    transferStatus: '',
    matches: [],
    question: OUTRO_QUESTION_PRESETS[0],
  };
}

/**
 * One-click auto-builder creating a 5–6 slide vertical deck from live VeloGoal feeds:
 * Cover -> News #1 -> Scores -> Transfer -> News #2 -> Outro
 */
export function autoBuildDailyStoriesDeck(input: {
  articles: NewsArticle[];
  transfers: TransferRumor[];
  matches: MatchPick[];
}): DailyStorySlide[] {
  const sortedArticles = [...input.articles].sort((a, b) => {
    const scoreA =
      (a.isHero ? 50 : 0) +
      (a.isBreaking ? 30 : 0) +
      (a.topScore ?? 0) -
      Math.min(a.minutesAgo || 0, 720) * 0.05;
    const scoreB =
      (b.isHero ? 50 : 0) +
      (b.isBreaking ? 30 : 0) +
      (b.topScore ?? 0) -
      Math.min(b.minutesAgo || 0, 720) * 0.05;
    return scoreB - scoreA;
  });

  const sortedTransfers = [...input.transfers].sort((a, b) => {
    const scoreA =
      (a.isSpotlight ? 40 : 0) +
      (a.status === 'confirmed' ? 25 : 0) +
      a.reliability * 3;
    const scoreB =
      (b.isSpotlight ? 40 : 0) +
      (b.status === 'confirmed' ? 25 : 0) +
      b.reliability * 3;
    return scoreB - scoreA;
  });

  const leadArticle = sortedArticles[0];
  const newsOneArticle = sortedArticles.length >= 3 ? sortedArticles[1] : sortedArticles[0];
  const newsTwoArticle = sortedArticles.length >= 3 ? sortedArticles[2] : sortedArticles[1];
  const topTransfer = sortedTransfers[0];

  const coverSlide = buildArticleSlide(
    leadArticle,
    'cover',
    'Najważniejszy temat piłkarski dnia'
  );
  const news1Slide = buildArticleSlide(
    newsOneArticle,
    'news',
    'Kluczowe wydarzenie dnia w Europie'
  );
  const scoresSlide = createEmptyDailySlide('scores', input.matches);
  const transferSlide = buildTransferSlide(topTransfer);
  const outroSlide = createEmptyDailySlide('outro', []);

  const deck: DailyStorySlide[] = [
    coverSlide,
    news1Slide,
    scoresSlide,
    transferSlide,
  ];

  if (newsTwoArticle) {
    deck.push(
      buildArticleSlide(newsTwoArticle, 'news', 'Drugi gorący temat dnia')
    );
  }

  deck.push(outroSlide);
  return deck;
}

export function moveSlideByOffset(
  slides: DailyStorySlide[],
  index: number,
  offset: -1 | 1
): DailyStorySlide[] {
  const targetIndex = index + offset;
  if (index < 0 || index >= slides.length) return slides;
  if (targetIndex < 0 || targetIndex >= slides.length) return slides;
  const copy = [...slides];
  const [moved] = copy.splice(index, 1);
  copy.splice(targetIndex, 0, moved);
  return copy;
}

export function buildDaily916SlideUrl(
  slide: DailyStorySlide,
  slideNum: number,
  slideTotal: number,
  dateLabel: string,
  options?: { format?: 'png' | 'jpg'; handle?: string }
): string {
  const qs = new URLSearchParams();
  qs.set('mode', 'daily916');
  qs.set('type', slide.type);
  qs.set('num', String(Math.max(1, slideNum)));
  qs.set('total', String(Math.max(2, Math.min(MAX_DAILY_STORIES_SLIDES, slideTotal))));
  qs.set('date', cleanText(dateLabel || getTodayPolishDateLabel(), 16));
  qs.set('handle', options?.handle || INSTAGRAM_HANDLE);

  if (options?.format === 'png') {
    qs.set('format', 'png');
  }

  if (slide.accentHex && /^#[0-9a-f]{6}$/i.test(slide.accentHex.trim())) {
    qs.set('accent', slide.accentHex.trim());
  }

  if (slide.type === 'cover') {
    qs.set('title', cleanText(slide.title || 'Najważniejszy temat dnia', 112));
    if (slide.body.trim()) qs.set('subtitle', cleanText(slide.body, 140));
    if (slide.badge.trim()) qs.set('badge', cleanText(slide.badge, 26));
    if (slide.club.trim()) qs.set('club', cleanText(slide.club, 28));
    if (isValidHttpUrl(slide.imageUrl)) qs.set('img', slide.imageUrl.trim());
    if (isValidHttpUrl(slide.articleUrl)) qs.set('articleUrl', slide.articleUrl.trim());
  } else if (slide.type === 'news') {
    qs.set('title', cleanText(slide.title || 'Wydarzenie dnia', 112));
    if (slide.body.trim()) qs.set('description', cleanText(slide.body, 300));
    if (slide.badge.trim()) qs.set('badge', cleanText(slide.badge, 26));
    if (slide.club.trim()) qs.set('club', cleanText(slide.club, 28));
    if (slide.sourceName.trim()) qs.set('source', cleanText(slide.sourceName, 36));
    if (isValidHttpUrl(slide.imageUrl)) qs.set('img', slide.imageUrl.trim());
    if (isValidHttpUrl(slide.articleUrl)) qs.set('articleUrl', slide.articleUrl.trim());
  } else if (slide.type === 'scores') {
    qs.set('title', cleanText(slide.title || 'WYNIKI DNIA', 32));
    const validMatches = slide.matches
      .filter((m) => m.home.trim() && m.away.trim())
      .slice(0, 5);
    validMatches.forEach((m, idx) => {
      const encoded = [
        cleanText(m.home, 20),
        cleanText(m.score || 'vs', 14),
        cleanText(m.away, 20),
        cleanText(m.league || 'Piłka nożna', 24),
        cleanText(m.status || '', 16),
      ].join('|');
      qs.set(`m${idx + 1}`, encoded);
    });
  } else if (slide.type === 'transfer') {
    qs.set('title', cleanText(slide.title || 'Gorący transfer dnia', 100));
    if (slide.body.trim()) qs.set('description', cleanText(slide.body, 220));
    qs.set('from', cleanText(slide.fromClub || 'OBECNY KLUB', 24));
    qs.set('to', cleanText(slide.toClub || 'NOWY KLUB', 24));
    if (slide.fee.trim()) qs.set('fee', cleanText(slide.fee, 22));
    qs.set(
      'status',
      cleanText(slide.transferStatus || slide.badge || 'GORĄCA PLOTKA', 24)
    );
    if (slide.club.trim()) qs.set('club', cleanText(slide.club, 28));
    if (isValidHttpUrl(slide.imageUrl)) qs.set('img', slide.imageUrl.trim());
    if (isValidHttpUrl(slide.articleUrl)) qs.set('articleUrl', slide.articleUrl.trim());
  } else {
    qs.set(
      'question',
      cleanText(
        slide.question ||
          slide.body ||
          'Który temat dzisiaj najmocniejszy? Daj znać w komentarzu',
        120
      )
    );
  }

  return `/api/og?${qs.toString()}`;
}

export function buildDailyStoriesCaption(
  slides: DailyStorySlide[],
  dateLabel: string
): string {
  const lines: string[] = [
    `⚡ VeloGoal Daily (${dateLabel}) — piłkarski skrót dnia w ${slides.length} slajdach!`,
    '',
  ];

  const dynamicTags = new Set<string>([
    '#velogoal',
    '#velogoaldaily',
    '#pilkanozna',
    '#football',
    '#newsypilkarskie',
    '#transfery',
    '#wyniki',
    '#futbol',
  ]);

  slides.forEach((slide, idx) => {
    const num = idx + 1;
    if (slide.type === 'cover') {
      lines.push(`🔥 ${num}. ${slide.title.trim()}`);
      const t = toHashtag(slide.club);
      if (t) dynamicTags.add(t);
    } else if (slide.type === 'news') {
      lines.push(`📰 ${num}. ${slide.title.trim()}`);
      const t = toHashtag(slide.club);
      if (t) dynamicTags.add(t);
    } else if (slide.type === 'scores') {
      const scoreSummary = slide.matches
        .filter((m) => m.home.trim() && m.away.trim())
        .slice(0, 3)
        .map((m) => `${m.home.trim()} ${m.score.trim()} ${m.away.trim()}`)
        .join(' · ');
      lines.push(
        `⚽ ${num}. ${slide.title.trim() || 'Wyniki dnia'}${scoreSummary ? `: ${scoreSummary}` : ''}`
      );
    } else if (slide.type === 'transfer') {
      const route =
        slide.fromClub.trim() && slide.toClub.trim()
          ? ` (${slide.fromClub.trim()} → ${slide.toClub.trim()})`
          : '';
      lines.push(`💣 ${num}. ${slide.title.trim()}${route}`);
      const t = toHashtag(slide.toClub || slide.club);
      if (t) dynamicTags.add(t);
    } else if (slide.type === 'outro') {
      const q = (slide.question || slide.body || '').trim();
      if (q) {
        lines.push('', `👇 ${q}`);
      }
    }
  });

  lines.push(
    '',
    `🌐 Wyniki na żywo, tabele i statystyki: ${SITE_DOMAIN}`,
    `📲 Instagram: ${INSTAGRAM_HANDLE} | TikTok: ${TIKTOK_NAME}`,
    '',
    Array.from(dynamicTags).slice(0, 12).join(' ')
  );

  return sanitizeTikTokCaption(lines.join('\n'));
}

function isValidSlideCandidate(raw: unknown): raw is DailyStorySlide {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Record<string, unknown>;
  const validTypes: DailyStorySlideType[] = [
    'cover',
    'news',
    'scores',
    'transfer',
    'outro',
  ];
  return (
    typeof obj.id === 'string' &&
    obj.id.length > 0 &&
    typeof obj.type === 'string' &&
    validTypes.includes(obj.type as DailyStorySlideType) &&
    typeof obj.title === 'string'
  );
}

export function loadDailyStoriesDraft(
  customStorage?: PartialStorageLike | null
): DailyStoriesDraftPayload | null {
  const parsed = safeGetJson<DailyStoriesDraftPayload | null>(
    DAILY_STORIES_DRAFT_STORAGE_KEY,
    null,
    customStorage
  );
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    !Array.isArray(parsed.slides) ||
    parsed.slides.length === 0
  ) {
    return null;
  }

  const validSlides = parsed.slides
    .filter(isValidSlideCandidate)
    .slice(0, MAX_DAILY_STORIES_SLIDES)
    .map((s) => ({
      ...createEmptyDailySlide(s.type),
      ...s,
      matches: Array.isArray(s.matches) ? s.matches.slice(0, 5) : [],
    }));

  if (validSlides.length === 0) return null;

  const selectedSlideId = validSlides.some((s) => s.id === parsed.selectedSlideId)
    ? parsed.selectedSlideId
    : validSlides[0].id;

  return {
    version: 1,
    updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    dateLabel:
      typeof parsed.dateLabel === 'string' && parsed.dateLabel.trim()
        ? parsed.dateLabel
        : getTodayPolishDateLabel(),
    slides: validSlides,
    selectedSlideId,
    publishedEdition:
      parsed.publishedEdition &&
      typeof parsed.publishedEdition === 'object' &&
      Array.isArray(parsed.publishedEdition.slides)
        ? parsed.publishedEdition
        : null,
  };
}

export function saveDailyStoriesDraft(
  draft: DailyStoriesDraftPayload,
  customStorage?: StorageLike | null
): boolean {
  return safeSetJson(DAILY_STORIES_DRAFT_STORAGE_KEY, draft, {
    storage: customStorage,
  });
}

async function verifyAdminSession(): Promise<boolean> {
  try {
    const res = await fetch('/api/admin-auth', {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
    });
    if (!res.ok) return false;
    const data = (await res.json()) as { authenticated?: boolean };
    return Boolean(data.authenticated);
  } catch {
    return false;
  }
}

async function fetchDaily916PngBlob(ogUrl: string): Promise<Blob | null> {
  try {
    const res = await fetch(ogUrl, {
      method: 'GET',
      credentials: 'include',
    });
    if (!res.ok) return null;
    const rawBlob = await res.blob();
    if (rawBlob.type === 'image/png') return rawBlob;

    // Fallback: convert JPEG/SVG response to crisp 1080x1920 PNG via offscreen canvas
    const objUrl = URL.createObjectURL(rawBlob);
    try {
      const img = await new Promise<HTMLImageElement | null>((resolve) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => resolve(null);
        el.src = objUrl;
      });
      if (!img) return rawBlob;
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || 1080;
      canvas.height = img.naturalHeight || 1920;
      const ctx = canvas.getContext('2d');
      if (!ctx) return rawBlob;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const pngBlob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/png')
      );
      return pngBlob ?? rawBlob;
    } finally {
      URL.revokeObjectURL(objUrl);
    }
  } catch {
    return null;
  }
}

export default function DailyStoriesStudio({
  articles,
  transfers,
  matches,
  onNotify,
  onUnauthorized,
}: DailyStoriesStudioProps) {
  const initialDraft = useMemo(() => loadDailyStoriesDraft(), []);
  const hasRestoredDraftRef = useRef(Boolean(initialDraft));

  const [dateLabel, setDateLabel] = useState<string>(
    () => initialDraft?.dateLabel || getTodayPolishDateLabel()
  );
  const [slides, setSlides] = useState<DailyStorySlide[]>(() => {
    if (initialDraft?.slides?.length) return initialDraft.slides;
    return autoBuildDailyStoriesDeck({ articles, transfers, matches });
  });
  const [selectedSlideId, setSelectedSlideId] = useState<string>(() => {
    if (initialDraft?.selectedSlideId) return initialDraft.selectedSlideId;
    return '';
  });
  const [publishedEdition, setPublishedEdition] =
    useState<DailyPublishedEdition | null>(
      () => initialDraft?.publishedEdition ?? null
    );
  const [hasUserEdited, setHasUserEdited] = useState<boolean>(
    () => Boolean(initialDraft)
  );

  // Mobile toggle between Editor and 9:16 Phone Preview
  const [mobilePane, setMobilePane] = useState<'editor' | 'preview'>('editor');
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [showSafeZones, setShowSafeZones] = useState(false);
  const [showCaptionBox, setShowCaptionBox] = useState(false);

  // Preview loading & debounced URL state
  const [debouncedPreviewUrl, setDebouncedPreviewUrl] = useState<string>('');
  const [isPreviewPending, setIsPreviewPending] = useState<boolean>(false);
  const [isImageLoading, setIsImageLoading] = useState<boolean>(false);
  const [previewError, setPreviewError] = useState<boolean>(false);
  const [previewNonce, setPreviewNonce] = useState<number>(0);

  // Action states
  const [isDownloadingAll, setIsDownloadingAll] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState<string | null>(null);
  const [isSharingNative, setIsSharingNative] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [copiedCaption, setCopiedCaption] = useState(false);

  const addMenuRef = useRef<HTMLDivElement | null>(null);

  // Ensure selectedSlideId always points to an existing slide
  const selectedIndex = useMemo(() => {
    const idx = slides.findIndex((s) => s.id === selectedSlideId);
    return idx >= 0 ? idx : 0;
  }, [slides, selectedSlideId]);

  const selectedSlide = slides[selectedIndex] ?? slides[0];

  useEffect(() => {
    if (selectedSlide && selectedSlide.id !== selectedSlideId) {
      setSelectedSlideId(selectedSlide.id);
    }
  }, [selectedSlide, selectedSlideId]);

  // If no draft existed on mount and live feeds arrive right after opening, populate once cleanly
  useEffect(() => {
    if (hasRestoredDraftRef.current || hasUserEdited) return;
    if (articles.length === 0 && transfers.length === 0 && matches.length === 0) return;
    const fresh = autoBuildDailyStoriesDeck({ articles, transfers, matches });
    setSlides(fresh);
    setSelectedSlideId(fresh[0]?.id || '');
    hasRestoredDraftRef.current = true;
  }, [articles, transfers, matches, hasUserEdited]);

  // Persist draft automatically to localStorage via safeStorage.ts
  useEffect(() => {
    if (!slides.length) return;
    saveDailyStoriesDraft({
      version: 1,
      updatedAt: new Date().toISOString(),
      dateLabel,
      slides,
      selectedSlideId: selectedSlide?.id || slides[0].id,
      publishedEdition,
    });
  }, [slides, selectedSlide?.id, dateLabel, publishedEdition]);

  // Close "+ Dodaj slajd" dropdown on outside click or Escape
  useEffect(() => {
    if (!showAddMenu) return;
    const onPointerDown = (e: MouseEvent) => {
      if (addMenuRef.current && !addMenuRef.current.contains(e.target as Node)) {
        setShowAddMenu(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowAddMenu(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [showAddMenu]);

  // Live target URL for currently selected slide
  const livePreviewUrl = useMemo(() => {
    if (!selectedSlide) return '';
    const base = buildDaily916SlideUrl(
      selectedSlide,
      selectedIndex + 1,
      slides.length,
      dateLabel,
      { format: 'jpg' }
    );
    return previewNonce > 0 ? `${base}&_r=${previewNonce}` : base;
  }, [selectedSlide, selectedIndex, slides.length, dateLabel, previewNonce]);

  // 450ms debounce so typing feels silky smooth without spamming /api/og
  useEffect(() => {
    if (!livePreviewUrl) return;
    if (!debouncedPreviewUrl) {
      setDebouncedPreviewUrl(livePreviewUrl);
      setIsImageLoading(true);
      return;
    }
    if (livePreviewUrl === debouncedPreviewUrl) {
      setIsPreviewPending(false);
      return;
    }
    setIsPreviewPending(true);
    const timer = window.setTimeout(() => {
      setDebouncedPreviewUrl(livePreviewUrl);
      setIsPreviewPending(false);
      setPreviewError(false);
      setIsImageLoading(true);
    }, PREVIEW_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [livePreviewUrl, debouncedPreviewUrl]);

  // Quick-pick photo candidates from today's loaded news & transfers
  const photoQuickPicks = useMemo(() => {
    const seen = new Set<string>();
    const items: Array<{ url: string; label: string; articleUrl: string }> = [];

    for (const a of articles.slice(0, 14)) {
      const url = a.imageUrl?.trim() || '';
      if (!isValidHttpUrl(url) || seen.has(url)) continue;
      seen.add(url);
      items.push({
        url,
        label: cleanText(getArticleDisplayTitle(a, 'pl'), 44),
        articleUrl: a.sourceUrl && isValidHttpUrl(a.sourceUrl) ? a.sourceUrl : '',
      });
    }
    for (const tr of transfers.slice(0, 8)) {
      const url = tr.imageUrl?.trim() || '';
      if (!isValidHttpUrl(url) || seen.has(url)) continue;
      seen.add(url);
      items.push({
        url,
        label: cleanText(getTransferDisplayTitle(tr, 'pl'), 44),
        articleUrl: tr.sourceUrl && isValidHttpUrl(tr.sourceUrl) ? tr.sourceUrl : '',
      });
    }
    return items.slice(0, 12);
  }, [articles, transfers]);

  const generatedCaption = useMemo(
    () => buildDailyStoriesCaption(slides, dateLabel),
    [slides, dateLabel]
  );

  // Slide mutations
  const updateSelectedSlide = useCallback(
    (patch: Partial<DailyStorySlide>) => {
      if (!selectedSlide) return;
      setHasUserEdited(true);
      setSlides((prev) =>
        prev.map((s) => (s.id === selectedSlide.id ? { ...s, ...patch } : s))
      );
    },
    [selectedSlide]
  );

  const handleAutoBuild = useCallback(() => {
    const today = getTodayPolishDateLabel();
    const freshDeck = autoBuildDailyStoriesDeck({ articles, transfers, matches });
    setDateLabel(today);
    setSlides(freshDeck);
    setSelectedSlideId(freshDeck[0]?.id || '');
    setHasUserEdited(true);
    onNotify?.(
      `Wygenerowano paczkę ${freshDeck.length} slajdów z dzisiejszych danych`,
      'sapphire'
    );
  }, [articles, transfers, matches, onNotify]);

  const handleMoveSlide = useCallback(
    (index: number, offset: -1 | 1) => {
      setHasUserEdited(true);
      setSlides((prev) => moveSlideByOffset(prev, index, offset));
    },
    []
  );

  const handleDeleteSlide = useCallback(
    (index: number) => {
      if (slides.length <= 1) {
        onNotify?.('Paczka musi zawierać przynajmniej 1 slajd', 'gold');
        return;
      }
      setHasUserEdited(true);
      const removed = slides[index];
      const nextSlides = slides.filter((_, idx) => idx !== index);
      setSlides(nextSlides);
      if (removed?.id === selectedSlide?.id) {
        const fallbackIdx = Math.min(index, nextSlides.length - 1);
        setSelectedSlideId(nextSlides[fallbackIdx]?.id || '');
      }
    },
    [slides, selectedSlide?.id, onNotify]
  );

  const handleAddSlide = useCallback(
    (type: DailyStorySlideType) => {
      if (slides.length >= MAX_DAILY_STORIES_SLIDES) {
        onNotify?.(`Maksymalnie ${MAX_DAILY_STORIES_SLIDES} slajdów w paczce`, 'gold');
        setShowAddMenu(false);
        return;
      }
      setHasUserEdited(true);
      const created = createEmptyDailySlide(type, matches);
      setSlides((prev) => [...prev, created]);
      setSelectedSlideId(created.id);
      setShowAddMenu(false);
    },
    [slides.length, matches, onNotify]
  );

  const handleUpdateScoreLine = useCallback(
    (lineId: string, field: keyof Omit<DailyScoreLine, 'id'>, value: string) => {
      if (!selectedSlide) return;
      const nextMatches = selectedSlide.matches.map((m) =>
        m.id === lineId ? { ...m, [field]: value } : m
      );
      updateSelectedSlide({ matches: nextMatches });
    },
    [selectedSlide, updateSelectedSlide]
  );

  const handleAddScoreLine = useCallback(() => {
    if (!selectedSlide || selectedSlide.matches.length >= 5) return;
    const nextMatches: DailyScoreLine[] = [
      ...selectedSlide.matches,
      {
        id: nextLocalId('score'),
        home: '',
        score: '0-0',
        away: '',
        league: 'Liga Mistrzów',
        status: 'KONIEC',
      },
    ];
    updateSelectedSlide({ matches: nextMatches });
  }, [selectedSlide, updateSelectedSlide]);

  const handleRemoveScoreLine = useCallback(
    (lineId: string) => {
      if (!selectedSlide || selectedSlide.matches.length <= 1) return;
      updateSelectedSlide({
        matches: selectedSlide.matches.filter((m) => m.id !== lineId),
      });
    },
    [selectedSlide, updateSelectedSlide]
  );

  const handleRefreshScoresFromLive = useCallback(() => {
    updateSelectedSlide({ matches: buildScoreLinesFromMatches(matches) });
    onNotify?.('Wczytano dzisiejsze mecze do slajdu wyników', 'sapphire');
  }, [matches, updateSelectedSlide, onNotify]);

  // Stepper handlers
  const handlePrevSlide = useCallback(() => {
    if (selectedIndex <= 0) return;
    setSelectedSlideId(slides[selectedIndex - 1].id);
  }, [selectedIndex, slides]);

  const handleNextSlide = useCallback(() => {
    if (selectedIndex >= slides.length - 1) return;
    setSelectedSlideId(slides[selectedIndex + 1].id);
  }, [selectedIndex, slides]);

  // Export & Publish Actions (all privileged admin actions verify /api/admin-auth with credentials: 'include')
  const ensureAdminSessionOrAbort = useCallback(async (): Promise<boolean> => {
    const ok = await verifyAdminSession();
    if (!ok) {
      onNotify?.('Sesja administratora wygasła — zaloguj się ponownie', 'gold');
      onUnauthorized?.();
      return false;
    }
    return true;
  }, [onNotify, onUnauthorized]);

  const downloadDeckPngs = useCallback(
    async (targetSlides: DailyStorySlide[], targetDate: string) => {
      for (let i = 0; i < targetSlides.length; i += 1) {
        const slideNum = i + 1;
        setDownloadProgress(`${slideNum}/${targetSlides.length}`);
        const url = buildDaily916SlideUrl(
          targetSlides[i],
          slideNum,
          targetSlides.length,
          targetDate,
          { format: 'png' }
        );
        const blob = await fetchDaily916PngBlob(url);
        if (blob) {
          const objUrl = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = objUrl;
          a.download = `velogoal-daily-${slideNum}.png`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          window.setTimeout(() => URL.revokeObjectURL(objUrl), 1600);
        } else {
          window.open(url, '_blank', 'noopener,noreferrer');
        }
        await new Promise((r) => window.setTimeout(r, 240));
      }
    },
    []
  );

  const handleDownloadAllPng = useCallback(async () => {
    if (isDownloadingAll || slides.length === 0) return;
    setIsDownloadingAll(true);
    setDownloadProgress(`0/${slides.length}`);
    try {
      const authed = await ensureAdminSessionOrAbort();
      if (!authed) return;
      await downloadDeckPngs(slides, dateLabel);
      onNotify?.(`Pobrano ${slides.length} slajdów PNG 9:16`, 'sapphire');
    } finally {
      setIsDownloadingAll(false);
      setDownloadProgress(null);
    }
  }, [
    isDownloadingAll,
    slides,
    dateLabel,
    ensureAdminSessionOrAbort,
    downloadDeckPngs,
    onNotify,
  ]);

  const handleShareNative = useCallback(async () => {
    if (isSharingNative || slides.length === 0) return;
    setIsSharingNative(true);
    try {
      const authed = await ensureAdminSessionOrAbort();
      if (!authed) return;

      const blobs = await Promise.all(
        slides.map((slide, idx) =>
          fetchDaily916PngBlob(
            buildDaily916SlideUrl(slide, idx + 1, slides.length, dateLabel, {
              format: 'png',
            })
          )
        )
      );

      const files = blobs
        .map((blob, idx) =>
          blob
            ? new File([blob], `velogoal-daily-${idx + 1}.png`, {
                type: 'image/png',
              })
            : null
        )
        .filter((f): f is File => f !== null);

      if (
        files.length > 0 &&
        typeof navigator !== 'undefined' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files })
      ) {
        try {
          await navigator.share({
            files,
            title: `VeloGoal Daily (${dateLabel})`,
            text: generatedCaption,
          });
          onNotify?.(
            `Udostępniono paczkę ${files.length} slajdów 9:16`,
            'sapphire'
          );
          return;
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') {
            return;
          }
          // Fall through to clean desktop download
        }
      }

      await downloadDeckPngs(slides, dateLabel);
      onNotify?.(
        'Brak natywnego udostępniania plików — pobrano wszystkie slajdy PNG',
        'sapphire'
      );
    } finally {
      setIsSharingNative(false);
      setDownloadProgress(null);
    }
  }, [
    isSharingNative,
    slides,
    dateLabel,
    generatedCaption,
    ensureAdminSessionOrAbort,
    downloadDeckPngs,
    onNotify,
  ]);

  const handleCopyCaption = useCallback(async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(generatedCaption);
      } else {
        const ta = document.createElement('textarea');
        ta.value = generatedCaption;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedCaption(true);
      onNotify?.('Skopiowano gotowy opis + hashtagi (TikTok/Reels)', 'sapphire');
      window.setTimeout(() => setCopiedCaption(false), 1800);
    } catch {
      onNotify?.('Nie udało się skopiować opisu', 'gold');
    }
  }, [generatedCaption, onNotify]);

  const handlePublishPreviewEdition = useCallback(async () => {
    if (isPublishing || slides.length === 0) return;
    setIsPublishing(true);
    try {
      const authed = await ensureAdminSessionOrAbort();
      if (!authed) return;

      const snapshot: DailyPublishedEdition = {
        publishedAt: new Date().toISOString(),
        dateLabel,
        slideCount: slides.length,
        slides: slides.map((s) => ({
          ...s,
          matches: s.matches.map((m) => ({ ...m })),
        })),
        caption: generatedCaption,
      };
      setPublishedEdition(snapshot);
      onNotify?.(
        `Opublikowano VeloGoal Daily (${snapshot.slideCount} slajdów) w podglądzie`,
        'sapphire'
      );
    } finally {
      setIsPublishing(false);
    }
  }, [
    isPublishing,
    slides,
    dateLabel,
    generatedCaption,
    ensureAdminSessionOrAbort,
    onNotify,
  ]);

  const handleRestorePublishedEdition = useCallback(() => {
    if (!publishedEdition || publishedEdition.slides.length === 0) return;
    setDateLabel(publishedEdition.dateLabel);
    setSlides(publishedEdition.slides);
    setSelectedSlideId(publishedEdition.slides[0].id);
    setHasUserEdited(true);
    onNotify?.('Przywrócono opublikowaną edycję do edytora', 'sapphire');
  }, [publishedEdition, onNotify]);

  const handleReexportPublishedPngs = useCallback(async () => {
    if (!publishedEdition || isDownloadingAll) return;
    setIsDownloadingAll(true);
    try {
      const authed = await ensureAdminSessionOrAbort();
      if (!authed) return;
      await downloadDeckPngs(publishedEdition.slides, publishedEdition.dateLabel);
      onNotify?.(
        `Ponownie pobrano ${publishedEdition.slideCount} slajdów opublikowanej edycji`,
        'sapphire'
      );
    } finally {
      setIsDownloadingAll(false);
      setDownloadProgress(null);
    }
  }, [
    publishedEdition,
    isDownloadingAll,
    ensureAdminSessionOrAbort,
    downloadDeckPngs,
    onNotify,
  ]);

  if (!selectedSlide) return null;

  const selectedTypeMeta = SLIDE_TYPE_META[selectedSlide.type];

  return (
    <div data-testid="daily-stories-studio" className="space-y-4">
      {/* Top Studio Header & Auto-Build Bar */}
      <section className="rounded-2xl bg-gradient-to-br from-[#0A84FF]/[0.14] via-[#131829]/90 to-[#10121A] border border-[#0A84FF]/30 p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <span className="w-10 h-10 rounded-2xl bg-[#0A84FF]/20 border border-[#0A84FF]/40 text-[#64D2FF] flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display font-bold text-base sm:text-lg text-white">
                  VeloGoal Daily 9:16 Studio
                </h3>
                <span className="px-2 py-0.5 rounded-full bg-white/[0.07] border border-white/[0.12] text-[10px] font-bold uppercase tracking-wider text-slate-300 font-mono-num">
                  1080×1920 · {slides.length} slajdów
                </span>
                {publishedEdition && (
                  <span
                    data-testid="daily916-published-badge"
                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/45 text-[10px] font-bold text-emerald-300"
                  >
                    <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                    <span>
                      Opublikowano · {formatWarsawTimestamp(publishedEdition.publishedAt)}
                    </span>
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                Pionowe paczki TikTok / Reels / Stories z automatycznym zapisem szkicu i podglądem na żywo.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <label className="sr-only" htmlFor="daily916-date-input">
              Data wydania
            </label>
            <input
              id="daily916-date-input"
              type="text"
              value={dateLabel}
              onChange={(e) => {
                setHasUserEdited(true);
                setDateLabel(e.target.value);
              }}
              maxLength={16}
              aria-label="Data wydania"
              className="w-[108px] min-h-[40px] px-2.5 py-1.5 rounded-xl bg-black/40 border border-white/[0.14] text-xs font-mono-num font-semibold text-white text-center focus:outline-none focus:border-[#0A84FF]"
            />
            <button
              type="button"
              data-testid="daily916-auto-build-btn"
              onClick={handleAutoBuild}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#0A84FF] hover:bg-[#0071E3] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-lg shadow-[#0A84FF]/25 transition-colors cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
              <span>⚡ Wygeneruj dzisiejszą paczkę (Auto)</span>
            </button>
          </div>
        </div>

        {/* Mobile Pane Switcher (< lg) */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-black/35 border border-white/[0.09] lg:hidden">
          <button
            type="button"
            onClick={() => setMobilePane('editor')}
            className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              mobilePane === 'editor'
                ? 'bg-[#0A84FF] text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Edytor slajdów ({slides.length})
          </button>
          <button
            type="button"
            onClick={() => setMobilePane('preview')}
            className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              mobilePane === 'preview'
                ? 'bg-[#0A84FF] text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Podgląd 9:16 ({selectedIndex + 1}/{slides.length})
          </button>
        </div>
      </section>

      {/* Main 2-Column Workspace: Left = Slide Manager + Editor | Right = Live 9:16 Phone Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* LEFT COLUMN: Slide List + Selected Slide Editor */}
        <div
          className={`lg:col-span-7 space-y-4 ${
            mobilePane === 'preview' ? 'hidden lg:block' : 'block'
          }`}
        >
          {/* Slide List Manager */}
          <section className="rounded-2xl bg-white/[0.035] border border-white/[0.10] p-3.5 sm:p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h4 className="text-xs sm:text-sm font-bold text-white">
                  Kolejność slajdów ({slides.length}/{MAX_DAILY_STORIES_SLIDES})
                </h4>
                <p className="text-[11px] text-slate-400">
                  Kliknij slajd, aby edytować. Użyj ↑ / ↓ aby zmienić kolejność.
                </p>
              </div>

              {/* + Dodaj slajd Dropdown */}
              <div className="relative" ref={addMenuRef}>
                <button
                  type="button"
                  data-testid="daily916-add-slide-btn"
                  disabled={slides.length >= MAX_DAILY_STORIES_SLIDES}
                  onClick={() => setShowAddMenu((prev) => !prev)}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] disabled:opacity-45 border border-white/[0.14] text-xs font-semibold text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-[#64D2FF]" aria-hidden="true" />
                  <span>+ Dodaj slajd</span>
                  <ChevronDown className="w-3 h-3 text-slate-400" aria-hidden="true" />
                </button>

                {showAddMenu && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-1.5 w-60 rounded-2xl bg-[#121624] border border-white/[0.15] shadow-2xl p-1.5 z-30 space-y-1"
                  >
                    {SLIDE_ADD_OPTIONS.map((slideType) => {
                      const meta = SLIDE_TYPE_META[slideType];
                      return (
                        <button
                          key={slideType}
                          type="button"
                          role="menuitem"
                          data-testid={`daily916-add-${slideType}`}
                          onClick={() => handleAddSlide(slideType)}
                          className="w-full text-left px-3 py-2 rounded-xl hover:bg-white/[0.08] transition-colors cursor-pointer flex items-start gap-2.5"
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-full mt-1 shrink-0"
                            style={{ backgroundColor: meta.dotColor }}
                          />
                          <span className="min-w-0">
                            <span className="block text-xs font-bold text-white">
                              {meta.menuLabel}
                            </span>
                            <span className="block text-[10px] text-slate-400 leading-snug">
                              {meta.description}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-1.5" role="list" aria-label="Lista slajdów paczki">
              {slides.map((slide, idx) => {
                const isSelected = slide.id === selectedSlide.id;
                const meta = SLIDE_TYPE_META[slide.type];
                const shortTitle =
                  slide.type === 'outro'
                    ? slide.question || slide.title || 'Finał CTA'
                    : slide.title || meta.menuLabel;

                return (
                  <div
                    key={slide.id}
                    role="listitem"
                    data-testid={`daily916-slide-row-${idx}`}
                    onClick={() => setSelectedSlideId(slide.id)}
                    className={`group flex items-center gap-2 px-2.5 py-2 rounded-xl border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#0A84FF]/16 border-[#0A84FF]/55 shadow-sm'
                        : 'bg-white/[0.02] hover:bg-white/[0.05] border-white/[0.07]'
                    }`}
                  >
                    <span className="font-mono-num text-[11px] font-bold px-2 py-0.5 rounded-lg bg-black/40 border border-white/[0.10] text-slate-200 shrink-0">
                      {idx + 1}/{slides.length}
                    </span>

                    <span
                      className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase tracking-wider shrink-0 ${meta.pillClass}`}
                    >
                      {meta.badgeLabel}
                    </span>

                    <span className="text-xs font-medium text-white truncate flex-1 min-w-0">
                      {shortTitle}
                    </span>

                    <div
                      className="flex items-center gap-1 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        aria-label={`Przesuń slajd ${idx + 1} w górę`}
                        title="Przesuń w górę"
                        disabled={idx === 0}
                        onClick={() => handleMoveSlide(idx, -1)}
                        className="w-7 h-7 rounded-lg bg-white/[0.06] hover:bg-white/[0.14] disabled:opacity-30 text-slate-200 flex items-center justify-center transition-colors cursor-pointer disabled:cursor-not-allowed"
                      >
                        <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Przesuń slajd ${idx + 1} w dół`}
                        title="Przesuń w dół"
                        disabled={idx === slides.length - 1}
                        onClick={() => handleMoveSlide(idx, 1)}
                        className="w-7 h-7 rounded-lg bg-white/[0.06] hover:bg-white/[0.14] disabled:opacity-30 text-slate-200 flex items-center justify-center transition-colors cursor-pointer disabled:cursor-not-allowed"
                      >
                        <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Usuń slajd ${idx + 1}`}
                        title="Usuń slajd"
                        disabled={slides.length <= 1}
                        onClick={() => handleDeleteSlide(idx)}
                        className="w-7 h-7 rounded-lg bg-rose-500/12 hover:bg-rose-500/25 disabled:opacity-30 text-rose-300 flex items-center justify-center transition-colors cursor-pointer disabled:cursor-not-allowed"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Selected Slide Editor Form */}
          <section className="rounded-2xl bg-white/[0.035] border border-white/[0.10] p-4 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/[0.08]">
              <div className="flex items-center gap-2">
                <span className="font-mono-num text-xs font-bold text-[#64D2FF]">
                  Slajd {selectedIndex + 1}/{slides.length}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase tracking-wider ${selectedTypeMeta.pillClass}`}
                >
                  {selectedTypeMeta.menuLabel}
                </span>
              </div>
              <span className="text-[11px] text-slate-400">
                Zmiany zapisują się automatycznie
              </span>
            </div>

            {/* COVER & NEWS FIELDS */}
            {(selectedSlide.type === 'cover' || selectedSlide.type === 'news') && (
              <div className="space-y-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label
                      htmlFor="daily916-headline"
                      className="text-[11px] font-semibold text-slate-300"
                    >
                      Nagłówek
                    </label>
                    <span className="font-mono-num text-[10px] text-slate-500">
                      {selectedSlide.title.length}/110
                    </span>
                  </div>
                  <input
                    id="daily916-headline"
                    type="text"
                    value={selectedSlide.title}
                    maxLength={115}
                    onChange={(e) => updateSelectedSlide({ title: e.target.value })}
                    placeholder="Krótki, mocny nagłówek po polsku..."
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-black/40 border border-white/[0.12] text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#0A84FF]"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label
                      htmlFor="daily916-body"
                      className="text-[11px] font-semibold text-slate-300"
                    >
                      {selectedSlide.type === 'cover'
                        ? 'Podtytuł okładki'
                        : 'Zwięzły opis (2–3 zdania)'}
                    </label>
                    <span className="font-mono-num text-[10px] text-slate-500">
                      {selectedSlide.body.length}/
                      {selectedSlide.type === 'cover' ? 140 : 300}
                    </span>
                  </div>
                  <textarea
                    id="daily916-body"
                    rows={selectedSlide.type === 'cover' ? 2 : 3}
                    value={selectedSlide.body}
                    maxLength={selectedSlide.type === 'cover' ? 145 : 310}
                    onChange={(e) => updateSelectedSlide({ body: e.target.value })}
                    placeholder="Kluczowe fakty bez zbędnego lania wody..."
                    className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/[0.12] text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#0A84FF] resize-y"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="daily916-badge"
                      className="block text-[11px] font-semibold text-slate-300 mb-1"
                    >
                      Odznaka kategorii
                    </label>
                    <input
                      id="daily916-badge"
                      type="text"
                      value={selectedSlide.badge}
                      maxLength={26}
                      onChange={(e) => updateSelectedSlide({ badge: e.target.value })}
                      className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-black/40 border border-white/[0.12] text-xs text-white focus:outline-none focus:border-[#0A84FF]"
                    />
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {NEWS_BADGE_PRESETS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => updateSelectedSlide({ badge: preset })}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border transition-colors cursor-pointer ${
                            selectedSlide.badge === preset
                              ? 'bg-[#0A84FF]/25 border-[#0A84FF]/60 text-white'
                              : 'bg-white/[0.04] border-white/[0.08] text-slate-400 hover:text-white'
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <div>
                      <label
                        htmlFor="daily916-club"
                        className="block text-[11px] font-semibold text-slate-300 mb-1"
                      >
                        Klub / Liga
                      </label>
                      <input
                        id="daily916-club"
                        type="text"
                        value={selectedSlide.club}
                        maxLength={28}
                        onChange={(e) => {
                          const nextClub = e.target.value;
                          updateSelectedSlide({
                            club: nextClub,
                            accentHex: resolveClubAccentHex(
                              undefined,
                              `${nextClub} ${selectedSlide.title}`,
                              selectedSlide.accentHex
                            ),
                          });
                        }}
                        placeholder="np. Real Madryt, Arsenal, Ekstraklasa"
                        className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-black/40 border border-white/[0.12] text-xs text-white focus:outline-none focus:border-[#0A84FF]"
                      />
                    </div>

                    {selectedSlide.type === 'news' && (
                      <div>
                        <label
                          htmlFor="daily916-source"
                          className="block text-[11px] font-semibold text-slate-300 mb-1"
                        >
                          Źródło
                        </label>
                        <input
                          id="daily916-source"
                          type="text"
                          value={selectedSlide.sourceName}
                          maxLength={36}
                          onChange={(e) =>
                            updateSelectedSlide({ sourceName: e.target.value })
                          }
                          placeholder="np. Meczyki.pl, BBC Sport"
                          className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-black/40 border border-white/[0.12] text-xs text-white focus:outline-none focus:border-[#0A84FF]"
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* TRANSFER FIELDS */}
            {selectedSlide.type === 'transfer' && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="daily916-from"
                      className="block text-[11px] font-semibold text-slate-300 mb-1"
                    >
                      Klub Z (From)
                    </label>
                    <input
                      id="daily916-from"
                      type="text"
                      value={selectedSlide.fromClub}
                      maxLength={24}
                      onChange={(e) => updateSelectedSlide({ fromClub: e.target.value })}
                      placeholder="np. Borussia Dortmund"
                      className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-black/40 border border-white/[0.12] text-xs text-white focus:outline-none focus:border-[#0A84FF]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="daily916-to"
                      className="block text-[11px] font-semibold text-slate-300 mb-1"
                    >
                      Klub DO (To) →
                    </label>
                    <input
                      id="daily916-to"
                      type="text"
                      value={selectedSlide.toClub}
                      maxLength={24}
                      onChange={(e) =>
                        updateSelectedSlide({
                          toClub: e.target.value,
                          club: e.target.value,
                        })
                      }
                      placeholder="np. Real Madryt"
                      className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-black/40 border border-white/[0.12] text-xs text-white focus:outline-none focus:border-[#0A84FF]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="daily916-transfer-status"
                      className="block text-[11px] font-semibold text-slate-300 mb-1"
                    >
                      Status transferu
                    </label>
                    <input
                      id="daily916-transfer-status"
                      type="text"
                      value={selectedSlide.transferStatus}
                      maxLength={24}
                      onChange={(e) =>
                        updateSelectedSlide({
                          transferStatus: e.target.value,
                          badge: e.target.value,
                        })
                      }
                      className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-black/40 border border-white/[0.12] text-xs text-white focus:outline-none focus:border-[#0A84FF]"
                    />
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {TRANSFER_STATUS_PRESETS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() =>
                            updateSelectedSlide({
                              transferStatus: preset,
                              badge: preset,
                            })
                          }
                          className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border transition-colors cursor-pointer ${
                            selectedSlide.transferStatus === preset
                              ? 'bg-amber-500/25 border-amber-400/60 text-amber-200'
                              : 'bg-white/[0.04] border-white/[0.08] text-slate-400 hover:text-white'
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label
                      htmlFor="daily916-fee"
                      className="block text-[11px] font-semibold text-slate-300 mb-1"
                    >
                      Kwota / opłata
                    </label>
                    <input
                      id="daily916-fee"
                      type="text"
                      value={selectedSlide.fee}
                      maxLength={22}
                      onChange={(e) => updateSelectedSlide({ fee: e.target.value })}
                      placeholder="np. 65 MLN € lub Wypożyczenie"
                      className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-black/40 border border-white/[0.12] text-xs text-white focus:outline-none focus:border-[#0A84FF]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="daily916-transfer-title"
                    className="block text-[11px] font-semibold text-slate-300 mb-1"
                  >
                    Nagłówek transferu
                  </label>
                  <input
                    id="daily916-transfer-title"
                    type="text"
                    value={selectedSlide.title}
                    maxLength={96}
                    onChange={(e) => updateSelectedSlide({ title: e.target.value })}
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-black/40 border border-white/[0.12] text-xs sm:text-sm text-white focus:outline-none focus:border-[#0A84FF]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="daily916-transfer-body"
                    className="block text-[11px] font-semibold text-slate-300 mb-1"
                  >
                    Krótki opis (2 linie)
                  </label>
                  <textarea
                    id="daily916-transfer-body"
                    rows={2}
                    value={selectedSlide.body}
                    maxLength={200}
                    onChange={(e) => updateSelectedSlide({ body: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/[0.12] text-xs text-white focus:outline-none focus:border-[#0A84FF] resize-y"
                  />
                </div>
              </div>
            )}

            {/* SCORES FIELDS */}
            {selectedSlide.type === 'scores' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <div className="flex-1 min-w-[180px]">
                    <label
                      htmlFor="daily916-scores-title"
                      className="block text-[11px] font-semibold text-slate-300 mb-1"
                    >
                      Nagłówek planszy wyników
                    </label>
                    <input
                      id="daily916-scores-title"
                      type="text"
                      value={selectedSlide.title}
                      maxLength={32}
                      onChange={(e) => updateSelectedSlide({ title: e.target.value })}
                      className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-black/40 border border-white/[0.12] text-xs text-white focus:outline-none focus:border-[#0A84FF]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleRefreshScoresFromLive}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-[11px] font-semibold text-emerald-200 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Wczytaj dzisiejsze mecze</span>
                  </button>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-300">
                      Mecze ({selectedSlide.matches.length}/5)
                    </span>
                    <button
                      type="button"
                      disabled={selectedSlide.matches.length >= 5}
                      onClick={handleAddScoreLine}
                      className="px-2.5 py-1 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] disabled:opacity-40 border border-white/[0.12] text-[11px] font-semibold text-white inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" aria-hidden="true" />
                      <span>Dodaj mecz</span>
                    </button>
                  </div>

                  {selectedSlide.matches.map((row, rowIdx) => (
                    <div
                      key={row.id}
                      className="rounded-xl bg-black/30 border border-white/[0.09] p-2.5 space-y-2"
                    >
                      <div className="grid grid-cols-12 gap-1.5 items-center">
                        <input
                          type="text"
                          value={row.home}
                          maxLength={22}
                          aria-label={`Gospodarz mecz ${rowIdx + 1}`}
                          placeholder="Gospodarz"
                          onChange={(e) =>
                            handleUpdateScoreLine(row.id, 'home', e.target.value)
                          }
                          className="col-span-4 px-2.5 py-1.5 rounded-lg bg-black/50 border border-white/[0.10] text-xs text-white focus:outline-none focus:border-[#0A84FF]"
                        />
                        <input
                          type="text"
                          value={row.score}
                          maxLength={12}
                          aria-label={`Wynik mecz ${rowIdx + 1}`}
                          placeholder="2-1"
                          onChange={(e) =>
                            handleUpdateScoreLine(row.id, 'score', e.target.value)
                          }
                          className="col-span-3 px-2 py-1.5 rounded-lg bg-black/50 border border-white/[0.10] text-xs font-mono-num font-bold text-center text-[#64D2FF] focus:outline-none focus:border-[#0A84FF]"
                        />
                        <input
                          type="text"
                          value={row.away}
                          maxLength={22}
                          aria-label={`Gość mecz ${rowIdx + 1}`}
                          placeholder="Gość"
                          onChange={(e) =>
                            handleUpdateScoreLine(row.id, 'away', e.target.value)
                          }
                          className="col-span-4 px-2.5 py-1.5 rounded-lg bg-black/50 border border-white/[0.10] text-xs text-white focus:outline-none focus:border-[#0A84FF]"
                        />
                        <button
                          type="button"
                          aria-label={`Usuń mecz ${rowIdx + 1}`}
                          disabled={selectedSlide.matches.length <= 1}
                          onClick={() => handleRemoveScoreLine(row.id)}
                          className="col-span-1 h-8 rounded-lg bg-rose-500/10 hover:bg-rose-500/25 disabled:opacity-30 text-rose-300 flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <input
                          type="text"
                          value={row.league}
                          maxLength={24}
                          aria-label={`Liga mecz ${rowIdx + 1}`}
                          placeholder="Liga (np. Premier League)"
                          onChange={(e) =>
                            handleUpdateScoreLine(row.id, 'league', e.target.value)
                          }
                          className="px-2.5 py-1 rounded-lg bg-black/40 border border-white/[0.08] text-[11px] text-slate-300 focus:outline-none focus:border-[#0A84FF]"
                        />
                        <input
                          type="text"
                          value={row.status}
                          maxLength={14}
                          aria-label={`Status mecz ${rowIdx + 1}`}
                          placeholder="KONIEC / NA ŻYWO / DZIŚ"
                          onChange={(e) =>
                            handleUpdateScoreLine(row.id, 'status', e.target.value)
                          }
                          className="px-2.5 py-1 rounded-lg bg-black/40 border border-white/[0.08] text-[11px] text-slate-300 focus:outline-none focus:border-[#0A84FF]"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* OUTRO FIELDS */}
            {selectedSlide.type === 'outro' && (
              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="daily916-outro-question"
                    className="block text-[11px] font-semibold text-slate-300 mb-1"
                  >
                    Pytanie angażujące (Finał CTA)
                  </label>
                  <textarea
                    id="daily916-outro-question"
                    rows={2}
                    value={selectedSlide.question}
                    maxLength={120}
                    onChange={(e) =>
                      updateSelectedSlide({
                        question: e.target.value,
                        body: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/[0.12] text-xs sm:text-sm text-white focus:outline-none focus:border-[#0A84FF] resize-y"
                  />
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {OUTRO_QUESTION_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() =>
                          updateSelectedSlide({ question: preset, body: preset })
                        }
                        className="px-2.5 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.10] border border-white/[0.10] text-[10px] text-slate-300 hover:text-white text-left cursor-pointer"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl bg-white/[0.03] border border-white/[0.08] p-3 text-[11px] text-slate-400 space-y-1">
                  <p className="font-semibold text-slate-200">
                    Stałe karty promo na slajdzie Finał CTA:
                  </p>
                  <p>
                    🌐 {SITE_DOMAIN} · 📸 {INSTAGRAM_HANDLE} · 🎵 {TIKTOK_NAME}
                  </p>
                </div>
              </div>
            )}

            {/* SHARED PHOTO URL + QUICK-PICK THUMBNAILS (Cover / News / Transfer) */}
            {(selectedSlide.type === 'cover' ||
              selectedSlide.type === 'news' ||
              selectedSlide.type === 'transfer') && (
              <div className="pt-2 border-t border-white/[0.08] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="daily916-photo-url"
                    className="text-[11px] font-semibold text-slate-300 inline-flex items-center gap-1.5"
                  >
                    <ImageIcon className="w-3.5 h-3.5 text-[#64D2FF]" aria-hidden="true" />
                    <span>URL zdjęcia (opcjonalne)</span>
                  </label>
                  {selectedSlide.imageUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        updateSelectedSlide({ imageUrl: '', articleUrl: '' })
                      }
                      className="text-[10px] font-semibold text-rose-300 hover:text-rose-200 cursor-pointer"
                    >
                      Wyczyść zdjęcie
                    </button>
                  )}
                </div>

                <input
                  id="daily916-photo-url"
                  type="url"
                  value={selectedSlide.imageUrl}
                  onChange={(e) => updateSelectedSlide({ imageUrl: e.target.value })}
                  placeholder="https://... (puste = elegancki gradient klubowy)"
                  className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-black/40 border border-white/[0.12] text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#0A84FF]"
                />

                {photoQuickPicks.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Szybki wybór zdjęcia z dzisiejszych newsów:
                    </p>
                    <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                      {photoQuickPicks.map((pick) => {
                        const isPicked = selectedSlide.imageUrl === pick.url;
                        return (
                          <button
                            key={pick.url}
                            type="button"
                            title={pick.label}
                            onClick={() =>
                              updateSelectedSlide({
                                imageUrl: pick.url,
                                articleUrl: pick.articleUrl || selectedSlide.articleUrl,
                              })
                            }
                            className={`relative w-16 h-12 rounded-lg overflow-hidden shrink-0 border-2 transition-all cursor-pointer ${
                              isPicked
                                ? 'border-[#0A84FF] ring-2 ring-[#0A84FF]/40 scale-[1.03]'
                                : 'border-white/[0.12] hover:border-white/40 opacity-85 hover:opacity-100'
                            }`}
                          >
                            <img
                              src={pick.url}
                              alt={pick.label}
                              loading="lazy"
                              className="w-full h-full object-cover"
                            />
                            {isPicked && (
                              <span className="absolute inset-0 bg-[#0A84FF]/25 flex items-center justify-center">
                                <Check className="w-4 h-4 text-white drop-shadow" />
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>

        {/* RIGHT COLUMN: Live 9:16 Phone Preview + Safe Zones + Stepper */}
        <div
          className={`lg:col-span-5 lg:sticky lg:top-2 space-y-3 ${
            mobilePane === 'editor' ? 'hidden lg:block' : 'block'
          }`}
        >
          <section className="rounded-2xl bg-white/[0.035] border border-white/[0.10] p-4 flex flex-col items-center gap-3">
            {/* Preview Top Controls */}
            <div className="w-full flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-white inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#64D2FF]" aria-hidden="true" />
                <span>Podgląd 9:16 na żywo</span>
              </span>

              <button
                type="button"
                data-testid="daily916-safezone-toggle"
                aria-pressed={showSafeZones}
                onClick={() => setShowSafeZones((prev) => !prev)}
                className={`min-h-[32px] px-2.5 py-1 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  showSafeZones
                    ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                    : 'bg-white/[0.05] hover:bg-white/[0.10] border-white/[0.12] text-slate-300'
                }`}
              >
                {showSafeZones ? (
                  <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>Strefy bezpieczne TikTok/Reels</span>
              </button>
            </div>

            {/* Realistic 9:16 Vertical Phone Frame */}
            <div className="relative w-full max-w-[292px] sm:max-w-[310px] rounded-[36px] p-2 bg-gradient-to-b from-slate-600/70 via-slate-900 to-slate-800/80 border border-white/20 shadow-[0_24px_60px_rgba(0,0,0,0.65)]">
              {/* Subtle Dynamic Island Notch */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-3.5 left-1/2 -translate-x-1/2 z-20 w-20 h-4 rounded-full bg-black/90 border border-white/10"
              />

              <div className="relative w-full aspect-[9/16] rounded-[28px] overflow-hidden bg-[#070A12]">
                {debouncedPreviewUrl && !previewError ? (
                  <img
                    src={debouncedPreviewUrl}
                    alt={`Podgląd slajdu ${selectedIndex + 1} z ${slides.length} (${selectedTypeMeta.badgeLabel})`}
                    onLoad={() => {
                      setIsImageLoading(false);
                      setPreviewError(false);
                    }}
                    onError={() => {
                      setIsImageLoading(false);
                      setPreviewError(true);
                    }}
                    className="w-full h-full object-cover select-none"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center gap-2 p-6 text-center text-slate-400">
                    <p className="text-xs font-semibold text-white">
                      Nie udało się załadować podglądu
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewError(false);
                        setPreviewNonce((n) => n + 1);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#0A84FF] text-white text-xs font-semibold cursor-pointer"
                    >
                      Odśwież obraz
                    </button>
                  </div>
                )}

                {/* Subtle Non-Blocking Loading / Debounce Indicator */}
                {(isPreviewPending || isImageLoading) && !previewError && (
                  <div className="pointer-events-none absolute top-9 left-3 z-20 px-2.5 py-1 rounded-full bg-black/75 border border-white/15 backdrop-blur-md text-[10px] font-semibold text-[#64D2FF] inline-flex items-center gap-1.5">
                    <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                    <span>Renderuję 9:16…</span>
                  </div>
                )}

                {/* TikTok / Reels Safe Zones Overlay (180px top, 280px bottom, 130px right, 56px left on 1080x1920) */}
                {showSafeZones && (
                  <div
                    data-testid="daily916-safezone-overlay"
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 z-10"
                  >
                    {/* Top Safe Zone: 180 / 1920 = 9.375% */}
                    <div
                      className="absolute top-0 inset-x-0 bg-rose-500/25 border-b border-dashed border-amber-300/90 flex items-end justify-center pb-1"
                      style={{ height: '9.375%' }}
                    >
                      <span className="px-1.5 py-0.5 rounded bg-black/75 text-[8px] font-mono-num font-bold text-amber-200 uppercase">
                        Top UI · 180px
                      </span>
                    </div>

                    {/* Bottom Safe Zone: 280 / 1920 = 14.583% */}
                    <div
                      className="absolute bottom-0 inset-x-0 bg-rose-500/25 border-t border-dashed border-amber-300/90 flex items-start justify-center pt-1.5"
                      style={{ height: '14.583%' }}
                    >
                      <span className="px-1.5 py-0.5 rounded bg-black/75 text-[8px] font-mono-num font-bold text-amber-200 uppercase">
                        Opis &amp; Audio · 280px
                      </span>
                    </div>

                    {/* Right Safe Zone: 130 / 1080 = 12.037% */}
                    <div
                      className="absolute right-0 bg-rose-500/20 border-l border-dashed border-amber-300/90 flex flex-col items-center justify-end gap-2.5 pb-4"
                      style={{
                        top: '9.375%',
                        bottom: '14.583%',
                        width: '12.037%',
                      }}
                    >
                      <span className="w-5 h-5 rounded-full bg-white/25 border border-white/40" />
                      <span className="w-5 h-5 rounded-full bg-white/25 border border-white/40" />
                      <span className="w-5 h-5 rounded-full bg-white/25 border border-white/40" />
                      <span className="w-5 h-5 rounded-full bg-white/25 border border-white/40" />
                    </div>

                    {/* Left Safe Margin: 56 / 1080 = 5.185% */}
                    <div
                      className="absolute left-0 border-r border-dashed border-cyan-300/50"
                      style={{
                        top: '9.375%',
                        bottom: '14.583%',
                        width: '5.185%',
                      }}
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Interactive Stepper Controls */}
            <div className="w-full max-w-[310px] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  data-testid="daily916-prev-btn"
                  disabled={selectedIndex <= 0}
                  onClick={handlePrevSlide}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] disabled:opacity-35 border border-white/[0.12] text-xs font-semibold text-white inline-flex items-center gap-1 transition-colors cursor-pointer disabled:cursor-not-allowed"
                >
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>← Poprzedni</span>
                </button>

                <span className="font-mono-num text-xs font-bold text-slate-200">
                  {selectedIndex + 1} / {slides.length}
                </span>

                <button
                  type="button"
                  data-testid="daily916-next-btn"
                  disabled={selectedIndex >= slides.length - 1}
                  onClick={handleNextSlide}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] disabled:opacity-35 border border-white/[0.12] text-xs font-semibold text-white inline-flex items-center gap-1 transition-colors cursor-pointer disabled:cursor-not-allowed"
                >
                  <span>Następny →</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>

              {/* Slide Progress Dots */}
              <div className="flex items-center justify-center gap-1.5 pt-0.5">
                {slides.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    aria-label={`Przejdź do slajdu ${idx + 1}`}
                    onClick={() => setSelectedSlideId(s.id)}
                    className={`h-1.5 rounded-full transition-all cursor-pointer ${
                      idx === selectedIndex
                        ? 'w-6 bg-[#0A84FF]'
                        : 'w-2 bg-white/25 hover:bg-white/45'
                    }`}
                  />
                ))}
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* PUBLISH & EXPORT ACTIONS BAR */}
      <section className="rounded-2xl bg-white/[0.04] border border-white/[0.11] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-xs sm:text-sm font-bold text-white">
              Eksport i publikacja paczki 9:16
            </h4>
            <p className="text-[11px] text-slate-400">
              Pobierz gotowe pliki PNG (1080×1920), udostępnij na telefonie lub zapisz dzisiejsze wydanie.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowCaptionBox((prev) => !prev)}
            className="text-[11px] font-semibold text-[#64D2FF] hover:text-white inline-flex items-center gap-1 cursor-pointer"
          >
            <span>{showCaptionBox ? 'Ukryj podgląd opisu' : 'Podgląd opisu + hashtagów'}</span>
            {showCaptionBox ? (
              <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {/* 1. Download all slides PNG 9:16 */}
          <button
            type="button"
            data-testid="daily916-download-all-btn"
            disabled={isDownloadingAll}
            onClick={() => void handleDownloadAllPng()}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] disabled:opacity-60 border border-white/[0.14] text-xs font-bold text-white inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {isDownloadingAll ? (
              <Loader2 className="w-4 h-4 animate-spin text-[#64D2FF]" aria-hidden="true" />
            ) : (
              <Download className="w-4 h-4 text-[#64D2FF]" aria-hidden="true" />
            )}
            <span>
              {isDownloadingAll && downloadProgress
                ? `Pobieranie PNG (${downloadProgress})…`
                : '📥 Pobierz wszystkie slajdy (PNG 9:16)'}
            </span>
          </button>

          {/* 2. Native Share on phone (TikTok / Reels) */}
          <button
            type="button"
            data-testid="daily916-share-native-btn"
            disabled={isSharingNative}
            onClick={() => void handleShareNative()}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0A84FF]/22 hover:bg-[#0A84FF]/32 disabled:opacity-60 border border-[#0A84FF]/45 text-xs font-bold text-white inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {isSharingNative ? (
              <Loader2 className="w-4 h-4 animate-spin text-[#64D2FF]" aria-hidden="true" />
            ) : (
              <Share2 className="w-4 h-4 text-[#64D2FF]" aria-hidden="true" />
            )}
            <span>
              {isSharingNative
                ? 'Przygotowywanie plików…'
                : '📲 Udostępnij paczkę na telefonie (TikTok / Reels)'}
            </span>
          </button>

          {/* 3. Copy Polish caption + hashtags */}
          <button
            type="button"
            data-testid="daily916-copy-caption-btn"
            onClick={() => void handleCopyCaption()}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.12] text-xs font-bold text-white inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {copiedCaption ? (
              <Check className="w-4 h-4 text-emerald-400" aria-hidden="true" />
            ) : (
              <Copy className="w-4 h-4 text-slate-300" aria-hidden="true" />
            )}
            <span>
              {copiedCaption
                ? 'Skopiowano opis + hashtagi!'
                : '📋 Kopiuj gotowy opis + hashtagi (TikTok/Reels)'}
            </span>
          </button>

          {/* 4. Publish preview edition */}
          <button
            type="button"
            data-testid="daily916-publish-preview-btn"
            disabled={isPublishing}
            onClick={() => void handlePublishPreviewEdition()}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-500/22 hover:bg-emerald-500/32 disabled:opacity-60 border border-emerald-400/45 text-xs font-bold text-emerald-200 inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {isPublishing ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-300" aria-hidden="true" />
            )}
            <span>✅ Opublikuj w VeloGoal Daily (Podgląd)</span>
          </button>
        </div>

        {/* Optional Expandable Caption Preview */}
        {showCaptionBox && (
          <div className="rounded-xl bg-black/40 border border-white/[0.10] p-3">
            <pre className="text-[11px] text-slate-200 whitespace-pre-wrap font-sans leading-relaxed">
              {generatedCaption}
            </pre>
          </div>
        )}

        {/* Saved Published Edition Snapshot Banner */}
        {publishedEdition && (
          <div
            data-testid="daily916-published-snapshot"
            className="rounded-xl bg-emerald-500/[0.09] border border-emerald-400/30 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
          >
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-[10px] font-bold text-emerald-200">
                  <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                  Opublikowano
                </span>
                <span className="text-xs font-semibold text-white">
                  Wydanie {publishedEdition.dateLabel} ({publishedEdition.slideCount} slajdów)
                </span>
              </div>
              <p className="text-[11px] text-slate-300">
                Zapisano: {formatWarsawTimestamp(publishedEdition.publishedAt)} — możesz w każdej chwili przywrócić lub pobrać ponownie.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleRestorePublishedEdition}
                className="min-h-[34px] px-3 py-1 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.12] text-[11px] font-semibold text-white cursor-pointer"
              >
                Wczytaj do edytora
              </button>
              <button
                type="button"
                disabled={isDownloadingAll}
                onClick={() => void handleReexportPublishedPngs()}
                className="min-h-[34px] px-3 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-[11px] font-semibold text-emerald-100 cursor-pointer"
              >
                Pobierz PNG ponownie
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
