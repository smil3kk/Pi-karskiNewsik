import type {
  Language,
  MatchMathAnalytics,
  MatchPick,
  NewsArticle,
  TransferRumor,
} from '../types/portal';
import { CLUBS_BY_ID, LEAGUES_BY_ID } from '../data/catalog';
import { resolveClubDisplay } from './clubResolver';
import { POLAND_TIMEZONE, toPolandDateKey } from './matchSchedule';
import {
  computeBaselineMatchAnalytics,
  sortMatchPicksByMode,
} from '../../services/mathAnalytics';
import {
  articleNeedsTranslation,
  getArticleDisplayTitle,
  getTransferDisplayTitle,
} from '../../services/translator';
import { resolveTransferClubRelation } from '../../services/transferFilter';
import {
  filterMensMatches,
  filterMensNewsArticles,
  filterMensTransfers,
} from '../../services/mensFootballFilter';

function formatPolandTimeHHMM(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('pl-PL', {
      timeZone: POLAND_TIMEZONE,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date);
  } catch {
    return iso.slice(11, 16);
  }
}

export interface TopValuePickSelection {
  pick: MatchPick;
  analytics: MatchMathAnalytics;
  homeName: string;
  awayName: string;
  leagueName: string;
  tickerLabel: string;
  shortMarket: string;
  ratioText: string;
}

export type TickerItem =
  | {
      id: string;
      kind: 'live-match';
      pick: MatchPick;
      badge: string;
      text: string;
      scoreText: string;
    }
  | {
      id: string;
      kind: 'value-pick';
      pick: MatchPick;
      analytics: MatchMathAnalytics;
      badge: string;
      text: string;
      edgeText: string;
    }
  | {
      id: string;
      kind: 'headline';
      article: NewsArticle;
      tag: string;
      text: string;
      timeAgo: string;
      isTranslating?: boolean;
    };

export interface DynamicIslandData {
  topStories: NewsArticle[];
  topValuePick: TopValuePickSelection | null;
  liveMatches: MatchPick[];
}

export type PulseItemKind = 'news' | 'transfer' | 'match';

export interface LivePulseEntry {
  id: string;
  kind: PulseItemKind;
  sortTs: number;
  isLive: boolean;
  timeLabel: string;
  categoryLabel: string;
  title: string;
  subtitle: string;
  metaTag?: string;
  article?: NewsArticle;
  transfer?: TransferRumor;
  pick?: MatchPick;
}

function getAnalyticsForPick(
  pick: MatchPick,
  analyticsMap: Record<string, MatchMathAnalytics>
): MatchMathAnalytics {
  return analyticsMap[pick.id] ?? computeBaselineMatchAnalytics(pick);
}

/**
 * Selects the single highest-value mathematical pick of the day, preferring
 * active or upcoming fixtures over finished games, and formats a crisp
 * broadcast summary (e.g. "Bayern • Powyżej 2.5 (8/10)").
 */
export function selectTopValuePick(
  picks: MatchPick[],
  analyticsMap: Record<string, MatchMathAnalytics>,
  lang: Language
): TopValuePickSelection | null {
  if (picks.length === 0) return null;

  const activeOrUpcoming = picks.filter((p) => p.matchState !== 'post');
  const pool = activeOrUpcoming.length > 0 ? activeOrUpcoming : picks;
  const sorted = sortMatchPicksByMode(pool, analyticsMap, 'top-value');
  const pick = sorted[0];
  if (!pick) return null;

  const analytics = getAnalyticsForPick(pick, analyticsMap);
  const home = resolveClubDisplay(
    pick.homeClubId,
    pick.homeTeamName,
    CLUBS_BY_ID,
    lang
  );
  const away = resolveClubDisplay(
    pick.awayClubId,
    pick.awayTeamName,
    CLUBS_BY_ID,
    lang
  );
  const leagueName = LEAGUES_BY_ID[pick.leagueId]?.name[lang] ?? pick.leagueId;
  const best = analytics.bestValue;

  // Prefer real sampleText or matching streak ratio (e.g. "8/10"), else hitRatePct%
  const matchingStreak = analytics.teamStreaks.find((s) => {
    if (best.marketType === 'over25') return s.category === 'goals-over25';
    if (best.marketType === 'btts') return s.category === 'btts';
    if (best.marketType === 'cards') return s.category === 'cards';
    if (best.marketType === 'corners') return s.category === 'corners';
    return false;
  });
  const ratioText =
    best.sampleText ?? matchingStreak?.ratioText ?? `${best.hitRatePct}%`;

  const shortMarket = best.label[lang];
  const focusTeam =
    best.marketType === '1x2' && best.id.includes('away')
      ? away.name
      : best.marketType === '1x2' && best.id.includes('home')
        ? home.name
        : `${home.name} – ${away.name}`;

  const tickerLabel = `${focusTeam} • ${shortMarket} (${ratioText})`;

  return {
    pick,
    analytics,
    homeName: home.name,
    awayName: away.name,
    leagueName,
    tickerLabel,
    shortMarket,
    ratioText,
  };
}

/**
 * Builds the continuous scrolling top news ticker stream:
 * 1) Any currently active ESPN live matches with live minute & score
 * 2) Top mathematical Value Pick of the day
 * 3) Latest translated football headlines with club/league tag
 */
export function buildTickerItems(params: {
  articles: NewsArticle[];
  picks: MatchPick[];
  analyticsMap: Record<string, MatchMathAnalytics>;
  lang: Language;
  maxHeadlines?: number;
}): TickerItem[] {
  const { articles, picks, analyticsMap, lang, maxHeadlines = 10 } = params;
  const safeArticles = filterMensNewsArticles(articles);
  const safePicks = filterMensMatches(picks);
  const items: TickerItem[] = [];

  // 1. Currently active ESPN live matches
  const liveMatches = safePicks.filter((p) => p.matchState === 'in').slice(0, 4);
  for (const match of liveMatches) {
    const home = resolveClubDisplay(
      match.homeClubId,
      match.homeTeamName,
      CLUBS_BY_ID,
      lang
    );
    const away = resolveClubDisplay(
      match.awayClubId,
      match.awayTeamName,
      CLUBS_BY_ID,
      lang
    );
    const clock = match.liveClock ? ` ${match.liveClock}` : '';
    items.push({
      id: `ticker-live-${match.id}`,
      kind: 'live-match',
      pick: match,
      badge: `LIVE${clock}`,
      text: `${home.name} vs ${away.name}`,
      scoreText: `${match.homeScore ?? '0'}:${match.awayScore ?? '0'}`,
    });
  }

  // 2. Top mathematical Value Pick of the day
  const topValue = selectTopValuePick(safePicks, analyticsMap, lang);
  if (topValue) {
    const edge = topValue.analytics.bestValue.edgePct;
    const edgeText = edge >= 0 ? `+${edge}%` : `${edge}%`;
    items.push({
      id: `ticker-value-${topValue.pick.id}`,
      kind: 'value-pick',
      pick: topValue.pick,
      analytics: topValue.analytics,
      badge: 'TOP VALUE',
      text: topValue.tickerLabel,
      edgeText,
    });
  }

  // 3. Latest translated headlines (prioritize breaking, then freshest)
  const prioritized = [...safeArticles].sort((a, b) => {
    if (a.isBreaking !== b.isBreaking) return a.isBreaking ? -1 : 1;
    return a.minutesAgo - b.minutesAgo;
  });

  const seenTitles = new Set<string>();
  let addedHeadlines = 0;
  for (const article of prioritized) {
    if (addedHeadlines >= maxHeadlines) break;
    const headline = getArticleDisplayTitle(article, lang).trim();
    if (!headline) continue;
    const norm = headline.toLowerCase();
    if (seenTitles.has(norm)) continue;
    seenTitles.add(norm);

    const primaryClub = article.clubIds[0]
      ? CLUBS_BY_ID[article.clubIds[0]]
      : undefined;
    // NEVER invent a fake club tag — if no club in title, use clean publisher name
    const tag = primaryClub?.name ?? article.sourceName ?? 'News';

    items.push({
      id: `ticker-news-${article.id}`,
      kind: 'headline',
      article,
      tag,
      text: headline,
      timeAgo: article.publishedAgo[lang],
      isTranslating: lang === 'pl' && articleNeedsTranslation(article, 'pl'),
    });
    addedHeadlines++;
  }

  return items;
}

/**
 * Builds data for the Apple Dynamic Island alert pill on the Home view:
 * top 4 Breaking/Top Stories + Top Value Pick + live matches count.
 */
export function buildDynamicIslandData(params: {
  articles: NewsArticle[];
  picks: MatchPick[];
  analyticsMap: Record<string, MatchMathAnalytics>;
  lang: Language;
}): DynamicIslandData {
  const { articles, picks, analyticsMap, lang } = params;
  const safeArticles = filterMensNewsArticles(articles);
  const safePicks = filterMensMatches(picks);

  const ranked = [...safeArticles].sort((a, b) => {
    if (Boolean(a.isBreaking) !== Boolean(b.isBreaking)) {
      return a.isBreaking ? -1 : 1;
    }
    if ((a.topScore ?? 0) !== (b.topScore ?? 0)) {
      return (b.topScore ?? 0) - (a.topScore ?? 0);
    }
    return a.minutesAgo - b.minutesAgo;
  });

  const topStories = ranked.slice(0, 4);
  const topValuePick = selectTopValuePick(safePicks, analyticsMap, lang);
  const liveMatches = safePicks.filter((p) => p.matchState === 'in');

  return {
    topStories,
    topValuePick,
    liveMatches,
  };
}

/**
 * Builds the chronological "Oś czasu 24h" / "Live Pulse" drawer timeline,
 * merging today's News (Sapphire), Transfers (Gold), and Live/Upcoming Match
 * Kickoffs (Coral) in a crisp chronological stream.
 */
export function buildLivePulseTimeline(params: {
  articles: NewsArticle[];
  transfers: TransferRumor[];
  picks: MatchPick[];
  lang: Language;
  nowMs?: number;
}): LivePulseEntry[] {
  const { articles, transfers, picks, lang, nowMs = Date.now() } = params;
  const safeArticles = filterMensNewsArticles(articles);
  const safeTransfers = filterMensTransfers(transfers);
  const safePicks = filterMensMatches(picks);
  const entries: LivePulseEntry[] = [];
  const todayKey = toPolandDateKey(new Date(nowMs));
  const ms24h = 24 * 60 * 60 * 1000;

  // 1. News within ~24h (up to 14 latest)
  const freshNews = [...safeArticles]
    .filter((a) => a.minutesAgo <= 24 * 60)
    .sort((a, b) => a.minutesAgo - b.minutesAgo)
    .slice(0, 14);

  for (const article of freshNews) {
    const pubTs = nowMs - Math.max(0, article.minutesAgo) * 60_000;
    const club = article.clubIds[0] ? CLUBS_BY_ID[article.clubIds[0]] : undefined;
    const metaLabel = club?.name ?? article.sourceName;
    entries.push({
      id: `pulse-news-${article.id}`,
      kind: 'news',
      sortTs: pubTs,
      isLive: false,
      timeLabel: formatPolandTimeHHMM(new Date(pubTs).toISOString()) || article.publishedAgo[lang],
      categoryLabel: lang === 'pl' ? 'News' : 'News',
      title: getArticleDisplayTitle(article, lang),
      subtitle: `${metaLabel} · ${article.publishedAgo[lang]}`,
      metaTag: article.sourceName,
      article,
    });
  }

  // 2. Transfers (up to 10) — NEVER invent fake "Club → Club" when title has no clubs!
  const freshTransfers = safeTransfers.slice(0, 10);
  for (let i = 0; i < freshTransfers.length; i++) {
    const tr = freshTransfers[i];
    const estimatedMinutesAgo = Math.min(20 * 60, 18 + i * 37);
    const ts = nowMs - estimatedMinutesAgo * 60_000;
    const relation = resolveTransferClubRelation(tr);
    let clubPart = '';
    if (relation.kind === 'move') {
      clubPart = `${relation.fromClub.name} → ${relation.toClub.name}`;
    } else if (relation.kind === 'departure') {
      clubPart = `${relation.fromClub.name} → ${relation.targetLabel[lang]}`;
    } else if (relation.kind === 'single') {
      clubPart = `${relation.label[lang]}: ${relation.club.name}`;
    }

    const subtitleParts = [clubPart, tr.sourceName].filter(Boolean);

    entries.push({
      id: `pulse-transfer-${tr.id}`,
      kind: 'transfer',
      sortTs: ts,
      isLive: false,
      timeLabel: formatPolandTimeHHMM(new Date(ts).toISOString()),
      categoryLabel:
        tr.status === 'confirmed'
          ? 'Here We Go'
          : lang === 'pl'
            ? 'Transfer'
            : 'Transfer',
      title: getTransferDisplayTitle(tr, lang) || tr.playerName,
      subtitle: subtitleParts.join(' · '),
      metaTag: `${tr.reliability}/10`,
      transfer: tr,
    });
  }

  // 3. Today's & Live Match Kickoffs (within 24h window or matching today's Poland date)
  const relevantMatches = safePicks
    .filter((p) => {
      if (p.matchState === 'in') return true;
      if (p.dateKey && p.dateKey === todayKey) return true;
      if (p.kickoffIso) {
        const diff = Math.abs(new Date(p.kickoffIso).getTime() - nowMs);
        return Number.isFinite(diff) && diff <= ms24h;
      }
      return false;
    })
    .slice(0, 14);

  for (const match of relevantMatches) {
    const kickoffTs = match.kickoffIso
      ? new Date(match.kickoffIso).getTime()
      : nowMs;
    const validTs = Number.isFinite(kickoffTs) ? kickoffTs : nowMs;
    const home = resolveClubDisplay(
      match.homeClubId,
      match.homeTeamName,
      CLUBS_BY_ID,
      lang
    );
    const away = resolveClubDisplay(
      match.awayClubId,
      match.awayTeamName,
      CLUBS_BY_ID,
      lang
    );
    const league = LEAGUES_BY_ID[match.leagueId]?.name[lang] ?? match.leagueId;
    const isLive = match.matchState === 'in';
    const scorePart =
      match.matchState === 'in' || match.matchState === 'post'
        ? ` (${match.homeScore ?? '0'}:${match.awayScore ?? '0'})`
        : '';

    entries.push({
      id: `pulse-match-${match.id}`,
      kind: 'match',
      sortTs: validTs,
      isLive,
      timeLabel: isLive
        ? match.liveClock || 'LIVE'
        : match.kickoffIso
          ? formatPolandTimeHHMM(match.kickoffIso)
          : match.kickoff[lang],
      categoryLabel: isLive
        ? 'LIVE'
        : lang === 'pl'
          ? 'Mecz'
          : 'Kickoff',
      title: `${home.name} vs ${away.name}${scorePart}`,
      subtitle: `${league} · ${match.recommendedPick[lang]}`,
      metaTag:
        match.matchState === 'post'
          ? lang === 'pl'
            ? 'Koniec'
            : 'FT'
          : undefined,
      pick: match,
    });
  }

  // Sort: LIVE matches pinned first, then chronological (most recent / nearest kickoff first)
  return entries.sort((a, b) => {
    if (a.isLive !== b.isLive) return a.isLive ? -1 : 1;
    return b.sortTs - a.sortTs;
  });
}
