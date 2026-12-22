import type {
  Language,
  LocalizedText,
  NewsArticle,
  TransferRumor,
} from '../src/types/portal';
import { LEAGUES_BY_ID } from '../src/data/catalog';
import {
  articleNeedsTranslation,
  getArticleDisplaySummary,
  getArticleDisplayTitle,
  getTransferDisplaySummary,
  getTransferDisplayTitle,
  transferNeedsTranslation,
} from './translator';

export type InsiderBadgeType = 'HERE_WE_GO' | 'OFFICIAL' | 'X_INSIDER' | 'TIER_1';

export interface FreeInsiderRadarItem {
  id: string;
  kind: 'news' | 'transfer';
  tier: 1 | 2;
  badgeType: InsiderBadgeType;
  matchedTag: string;
  insiderName: string;
  insiderHandle?: string;
  sourceName: string;
  sourceUrl: string;
  title: LocalizedText;
  snippet: LocalizedText;
  publishedAgo: LocalizedText;
  minutesAgo: number;
  leagueLabel: LocalizedText;
  reliability?: number;
  isTranslatingPl?: boolean;
  articleRef?: NewsArticle;
  transferRef?: TransferRumor;
}

interface InsiderMatcherRule {
  pattern: RegExp;
  insiderName: string;
  insiderHandle?: string;
  badgeType: InsiderBadgeType;
  tier: 1 | 2;
  weight: number;
  tag: string;
}

/**
 * Deterministic, 100% free Tier-1 journalist & insider matchers.
 * Scans already-fetched RSS news & transfer feeds with ZERO Gemini calls.
 */
const INSIDER_MATCHER_RULES: InsiderMatcherRule[] = [
  {
    pattern: /\bhere\s+we\s+go\b/i,
    insiderName: 'Fabrizio Romano',
    insiderHandle: '@FabrizioRomano',
    badgeType: 'HERE_WE_GO',
    tier: 1,
    weight: 100,
    tag: 'HERE WE GO',
  },
  {
    pattern: /\b(?:fabrizio\s+romano|romano)\b/i,
    insiderName: 'Fabrizio Romano',
    insiderHandle: '@FabrizioRomano',
    badgeType: 'X_INSIDER',
    tier: 1,
    weight: 95,
    tag: 'Romano',
  },
  {
    pattern: /\b(?:david\s+ornstein|ornstein)\b/i,
    insiderName: 'David Ornstein',
    insiderHandle: '@David_Ornstein',
    badgeType: 'X_INSIDER',
    tier: 1,
    weight: 94,
    tag: 'Ornstein',
  },
  {
    pattern: /\b(?:florian\s+plettenberg|plettenberg|plettigoal)\b/i,
    insiderName: 'Florian Plettenberg',
    insiderHandle: '@Plettigoal',
    badgeType: 'X_INSIDER',
    tier: 1,
    weight: 92,
    tag: 'Plettenberg',
  },
  {
    pattern: /\b(?:gianluca\s+di\s+marzio|di\s+marzio)\b/i,
    insiderName: 'Gianluca Di Marzio',
    insiderHandle: '@DiMarzio',
    badgeType: 'X_INSIDER',
    tier: 1,
    weight: 91,
    tag: 'Di Marzio',
  },
  {
    pattern: /\b(?:matteo\s+moretto|moretto)\b/i,
    insiderName: 'Matteo Moretto',
    insiderHandle: '@MatteMoretto',
    badgeType: 'X_INSIDER',
    tier: 1,
    weight: 90,
    tag: 'Moretto',
  },
  {
    pattern: /\b(?:tomasz\s+w[łl]odarczyk|w[łl]odarczyk|wlodar85)\b/i,
    insiderName: 'Tomasz Włodarczyk',
    insiderHandle: '@wlodar85',
    badgeType: 'X_INSIDER',
    tier: 1,
    weight: 90,
    tag: 'Włodarczyk',
  },
  {
    pattern: /\b(?:oficjalnie|official|done\s+deal|confirmed\s+signing)\b/i,
    insiderName: 'Komunikat Oficjalny',
    badgeType: 'OFFICIAL',
    tier: 1,
    weight: 86,
    tag: 'Oficjalnie',
  },
  {
    pattern: /\bthe\s+athletic\b/i,
    insiderName: 'The Athletic',
    insiderHandle: '@TheAthleticFC',
    badgeType: 'TIER_1',
    tier: 1,
    weight: 84,
    tag: 'The Athletic',
  },
  {
    pattern: /\bbbc(?:\s+sport)?\b/i,
    insiderName: 'BBC Sport',
    insiderHandle: '@BBCSport',
    badgeType: 'TIER_1',
    tier: 1,
    weight: 82,
    tag: 'BBC Sport',
  },
  {
    pattern: /\bsky\s+sports(?:\s+news)?\b/i,
    insiderName: 'Sky Sports',
    insiderHandle: '@SkySportsNews',
    badgeType: 'TIER_1',
    tier: 1,
    weight: 80,
    tag: 'Sky Sports',
  },
  {
    pattern: /\bthe\s+guardian\b/i,
    insiderName: 'The Guardian',
    insiderHandle: '@guardian_sport',
    badgeType: 'TIER_1',
    tier: 1,
    weight: 74,
    tag: 'The Guardian',
  },
  {
    pattern: /\bmeczyki(?:\.pl)?\b/i,
    insiderName: 'Meczyki.pl',
    insiderHandle: '@Meczykipl',
    badgeType: 'TIER_1',
    tier: 1,
    weight: 72,
    tag: 'Meczyki',
  },
  {
    pattern: /\btransfery\.info\b/i,
    insiderName: 'Transfery.info',
    insiderHandle: '@transferyinfo',
    badgeType: 'TIER_1',
    tier: 2,
    weight: 68,
    tag: 'Transfery.info',
  },
];

function normalizeDedupeKey(url: string, title: string): string {
  const cleanUrl = (url || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\/(www\.)?/, '')
    .replace(/[?#].*$/, '')
    .replace(/\/+$/, '');
  if (cleanUrl.length > 10) return `u:${cleanUrl}`;
  const cleanTitle = (title || '')
    .toLowerCase()
    .replace(/[^a-z0-9ąćęłńóśźż]+/g, ' ')
    .trim()
    .slice(0, 72);
  return `t:${cleanTitle}`;
}

function matchBestInsiderRule(haystack: string): InsiderMatcherRule | null {
  for (const rule of INSIDER_MATCHER_RULES) {
    if (rule.pattern.test(haystack)) {
      return rule;
    }
  }
  return null;
}

function getLeagueLocalizedLabel(leagueId: string): LocalizedText {
  const meta = LEAGUES_BY_ID[leagueId as keyof typeof LEAGUES_BY_ID];
  if (meta) return meta.name;
  return { pl: 'Piłka europejska', en: 'European Football' };
}

function estimateMinutesAgoFromIso(iso?: string): number {
  if (!iso) return 90;
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return 90;
  return Math.max(1, Math.round((Date.now() - ts) / 60_000));
}

/**
 * Builds the 100% free, zero-Gemini "Radar Dziennikarzy X" feed directly from
 * already-loaded RSS news & transfer streams.
 */
export function extractFreeInsiderRadarItems(
  articles: NewsArticle[],
  transfers: TransferRumor[],
  maxItems = 12
): FreeInsiderRadarItem[] {
  const scoredCandidates: Array<{ score: number; item: FreeInsiderRadarItem }> = [];
  const seenKeys = new Set<string>();

  // 1. Scan transfers first (highest insider density: Romano, Ornstein, Plettenberg, Sky Sports, Transfery.info)
  for (const tr of transfers) {
    const primaryJournalist = tr.matchedJournalists?.[0];
    const haystack = [
      tr.playerName,
      tr.headline?.pl,
      tr.headline?.en,
      tr.sourceNote?.pl,
      tr.sourceNote?.en,
      tr.aiJustification?.pl,
      tr.aiJustification?.en,
      ...(tr.matchedJournalists ?? []),
      tr.sourceHandle,
      tr.sourceName,
      tr.fromClub,
      tr.toClub,
    ]
      .filter(Boolean)
      .join(' ');

    const rule = matchBestInsiderRule(haystack);
    const hasHighReliability =
      tr.reliability >= 7 || Boolean(primaryJournalist) || Boolean(tr.isJournalistRadar);
    if (!rule && !hasHighReliability) continue;

    const fromLabel = tr.fromClub || tr.fromClubId;
    const toLabel = tr.toClub || tr.toClubId;
    const titlePl =
      getTransferDisplayTitle(tr, 'pl') || `${tr.playerName}: ${fromLabel} → ${toLabel}`;
    const titleEn =
      getTransferDisplayTitle(tr, 'en') || `${tr.playerName}: ${fromLabel} → ${toLabel}`;
    const dedupeKey = normalizeDedupeKey(tr.sourceUrl || '', titlePl || titleEn);
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);

    const tier: 1 | 2 =
      rule?.tier === 1 || tr.reliability >= 8 || tr.sourceTier === 1 ? 1 : 2;
    const badgeType: InsiderBadgeType =
      rule?.badgeType ??
      (tr.reliability >= 9 ? 'OFFICIAL' : primaryJournalist ? 'X_INSIDER' : 'TIER_1');
    const insiderName =
      primaryJournalist ||
      (rule?.badgeType === 'OFFICIAL' ? tr.sourceName : rule?.insiderName) ||
      tr.sourceName ||
      'Transfer Desk';
    const insiderHandle = tr.sourceHandle || rule?.insiderHandle;
    const minutesAgo = estimateMinutesAgoFromIso(tr.updatedAt);
    const recencyBoost = Math.max(0, 24 - Math.floor(minutesAgo / 30));
    const reliabilityBoost = tr.reliability * 3;
    const score = (rule?.weight ?? 65) + reliabilityBoost + recencyBoost + 6;

    scoredCandidates.push({
      score,
      item: {
        id: `radar-tr-${tr.id}`,
        kind: 'transfer',
        tier,
        badgeType,
        matchedTag: rule?.tag ?? (tr.reliability >= 9 ? 'Oficjalnie' : tr.sourceName),
        insiderName,
        insiderHandle,
        sourceName: tr.sourceName,
        sourceUrl: tr.sourceUrl || 'https://www.skysports.com/transfer-centre',
        title: { pl: titlePl, en: titleEn },
        snippet: {
          pl: getTransferDisplaySummary(tr, 'pl') || titlePl,
          en: getTransferDisplaySummary(tr, 'en') || titleEn,
        },
        publishedAgo: tr.updatedAgo,
        minutesAgo,
        leagueLabel: { pl: 'Transfery', en: 'Transfers' },
        reliability: tr.reliability,
        isTranslatingPl: transferNeedsTranslation(tr, 'pl'),
        transferRef: tr,
      },
    });
  }

  // 2. Scan RSS news articles for Tier-1 outlets (BBC, Sky Sports, The Athletic, Guardian) & journalist mentions
  for (const art of articles) {
    const haystack = [
      art.title?.pl,
      art.title?.en,
      art.teaser?.pl,
      art.teaser?.en,
      art.summary?.pl,
      art.summary?.en,
      art.sourceName,
      art.sourceHandle,
    ]
      .filter(Boolean)
      .join(' ');

    const rule = matchBestInsiderRule(haystack);
    if (!rule && art.sourceTier !== 1) continue;

    const dedupeKey = normalizeDedupeKey(
      art.sourceUrl || '',
      art.title?.pl || art.title?.en || ''
    );
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);

    const tier: 1 | 2 = rule?.tier ?? (art.sourceTier === 1 ? 1 : 2);
    const badgeType: InsiderBadgeType = rule?.badgeType ?? 'TIER_1';
    const insiderName =
      rule?.badgeType === 'X_INSIDER' || rule?.badgeType === 'HERE_WE_GO'
        ? rule.insiderName
        : art.sourceName || rule?.insiderName || 'Football Desk';
    const insiderHandle = art.sourceHandle || rule?.insiderHandle;
    const recencyBoost = Math.max(0, 24 - Math.floor((art.minutesAgo ?? 180) / 30));
    const score = (rule?.weight ?? 70) + recencyBoost;

    const artTitlePl = getArticleDisplayTitle(art, 'pl');
    const artTitleEn = getArticleDisplayTitle(art, 'en');
    const artSummaryPl = getArticleDisplaySummary(art, 'pl');
    const artSummaryEn = getArticleDisplaySummary(art, 'en');

    scoredCandidates.push({
      score,
      item: {
        id: `radar-art-${art.id}`,
        kind: 'news',
        tier,
        badgeType,
        matchedTag: rule?.tag ?? art.sourceName,
        insiderName,
        insiderHandle,
        sourceName: art.sourceName,
        sourceUrl: art.sourceUrl,
        title: {
          pl: artTitlePl,
          en: artTitleEn,
        },
        snippet: {
          pl: artSummaryPl || art.takeaways?.pl?.[0] || artTitlePl,
          en: artSummaryEn || art.takeaways?.en?.[0] || artTitleEn,
        },
        publishedAgo: art.publishedAgo,
        minutesAgo: art.minutesAgo ?? 120,
        leagueLabel: getLeagueLocalizedLabel(art.leagueId),
        isTranslatingPl: articleNeedsTranslation(art, 'pl'),
        articleRef: art,
      },
    });
  }

  scoredCandidates.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.item.minutesAgo - b.item.minutesAgo;
  });

  return scoredCandidates.slice(0, maxItems).map((entry) => entry.item);
}

export function getInsiderBadgeLabel(
  badgeType: InsiderBadgeType,
  lang: Language
): string {
  switch (badgeType) {
    case 'HERE_WE_GO':
      return 'HERE WE GO';
    case 'OFFICIAL':
      return lang === 'pl' ? 'OFICJALNIE' : 'OFFICIAL';
    case 'X_INSIDER':
      return lang === 'pl' ? 'INSIDER X' : 'X INSIDER';
    default:
      return 'TIER 1';
  }
}
