import type {
  AggregatedTopBet,
  LeagueId,
  LocalizedText,
  MarketValuePick,
  MatchLineupPlayer,
  MatchMathAnalytics,
  MatchPick,
  OddsPresetId,
  TopBetCategory,
} from '../types/portal';
import { computeBaselineMatchAnalytics } from '../../services/mathAnalytics';

export const ODDS_SLIDER_MIN = 1.15;
export const ODDS_SLIDER_MAX = 4.5;
export const ODDS_SLIDER_STEP = 0.05;

export interface OddsPresetConfig {
  id: Exclude<OddsPresetId, 'custom'>;
  min: number;
  max: number;
}

export const ODDS_PRESETS: readonly OddsPresetConfig[] = [
  { id: 'safe', min: 1.2, max: 1.55 },
  { id: 'sweet-spot', min: 1.55, max: 2.2 },
  { id: 'high', min: 2.2, max: 4.5 },
] as const;

/**
 * Computes a realistic decimal odd strictly from hit rate probability (0..100)
 * using ~6% bookmaker margin: (1 / probability) * (1 - 0.06), clamped to 1.20–4.20.
 */
export function computeEstimatedDecimalOdds(
  hitRatePct: number,
  margin = 0.06
): number {
  const safeProb = Math.max(12, Math.min(88, hitRatePct)) / 100;
  const raw = (1 / safeProb) * (1 - margin);
  return Number(Math.max(1.2, Math.min(4.2, raw)).toFixed(2));
}

export function clampOddsRange(
  minOdds: number,
  maxOdds: number
): { minOdds: number; maxOdds: number } {
  const snap = (v: number) =>
    Number(
      (
        Math.round(
          Math.max(ODDS_SLIDER_MIN, Math.min(ODDS_SLIDER_MAX, v)) /
            ODDS_SLIDER_STEP
        ) * ODDS_SLIDER_STEP
      ).toFixed(2)
    );

  const cleanMin = snap(minOdds);
  const cleanMax = snap(maxOdds);
  if (cleanMin > cleanMax) {
    return { minOdds: cleanMax, maxOdds: cleanMin };
  }
  return { minOdds: cleanMin, maxOdds: cleanMax };
}

export function detectOddsPreset(minOdds: number, maxOdds: number): OddsPresetId {
  for (const preset of ODDS_PRESETS) {
    if (
      Math.abs(minOdds - preset.min) < 0.005 &&
      Math.abs(maxOdds - preset.max) < 0.005
    ) {
      return preset.id;
    }
  }
  return 'custom';
}

export function classifyMarketCategory(
  marketType: MarketValuePick['marketType']
): Exclude<TopBetCategory, 'all'> {
  switch (marketType) {
    case 'player-prop':
      return 'playerbets';
    case 'over25':
    case 'under25':
    case 'btts':
      return 'goals-btts';
    case '1x2':
    case 'double-chance':
      return 'result-dc';
    case 'corners':
    case 'cards':
      return 'corners-cards';
  }
}

function buildMarketStatProof(
  market: MarketValuePick,
  analytics: MatchMathAnalytics
): LocalizedText {
  if (market.sampleText) {
    if (market.sampleText.includes('/mecz')) {
      return {
        pl: market.sampleText,
        en: market.sampleText
          .replace('śr.', 'avg')
          .replace('/mecz', '/match'),
      };
    }
    return {
      pl: `${market.sampleText} ostatnich · ${market.hitRatePct}%`,
      en: `${market.sampleText} recent · ${market.hitRatePct}%`,
    };
  }

  if (market.marketType === 'over25' || market.marketType === 'under25') {
    const avg = analytics.comparison.combinedAvgTotalGoals.toFixed(1);
    return {
      pl: `śr. ${avg} gola/mecz · szansa ${market.hitRatePct}%`,
      en: `avg ${avg} goals/match · ${market.hitRatePct}% model`,
    };
  }

  if (market.marketType === 'btts') {
    const avgBtts = Math.round(
      (analytics.comparison.homeBttsPct + analytics.comparison.awayBttsPct) / 2
    );
    return {
      pl: `BTTS w ${avgBtts}% meczów · śr. ${analytics.comparison.combinedAvgTotalGoals.toFixed(1)} gola`,
      en: `BTTS in ${avgBtts}% matches · avg ${analytics.comparison.combinedAvgTotalGoals.toFixed(1)} goals`,
    };
  }

  if (market.marketType === 'corners') {
    return {
      pl: `śr. ${analytics.comparison.avgCornersPerMatch.toFixed(1)} rożnych/mecz`,
      en: `avg ${analytics.comparison.avgCornersPerMatch.toFixed(1)} corners/match`,
    };
  }

  if (market.marketType === 'cards') {
    return {
      pl: `śr. ${analytics.comparison.avgCardsPerMatch.toFixed(1)} kartek/mecz`,
      en: `avg ${analytics.comparison.avgCardsPerMatch.toFixed(1)} cards/match`,
    };
  }

  return {
    pl: `Szansa modelu ${market.hitRatePct}%`,
    en: `Model probability ${market.hitRatePct}%`,
  };
}

/**
 * Aggregates the highest-confidence realistic bets across all active & upcoming matches
 * into one unified, deduplicated feed for the "Topowe Bety" hub.
 */
export function aggregateTopBets(
  picks: MatchPick[],
  analyticsMap: Record<string, MatchMathAnalytics>
): AggregatedTopBet[] {
  if (picks.length === 0) return [];

  // Prioritize upcoming and live fixtures; fall back to all fixtures only if none are active/upcoming
  const activeOrUpcoming = picks.filter((p) => p.matchState !== 'post');
  const pool = activeOrUpcoming.length > 0 ? activeOrUpcoming : picks;

  const bets: AggregatedTopBet[] = [];
  const seen = new Set<string>();

  for (const pick of pool) {
    const analytics =
      analyticsMap[pick.id] ?? computeBaselineMatchAnalytics(pick);

    // 1. Add all real ESPN Playerbets for this match
    for (const prop of analytics.playerProps) {
      if (prop.odds < ODDS_SLIDER_MIN || prop.odds > ODDS_SLIDER_MAX) continue;
      const key = `${pick.id}::prop::${prop.id}`;
      if (seen.has(key)) continue;
      seen.add(key);

      const confidenceScore = Math.round(
        prop.hitRatePct * 0.72 + Math.max(-10, Math.min(28, prop.edgePct)) * 1.4
      );
      bets.push({
        id: key,
        slipLegId: `${pick.id}::prop-${prop.id}`,
        matchId: pick.id,
        pick,
        category: 'playerbets',
        marketType: 'player-prop',
        label: prop.marketLabel,
        statProof: prop.statBasis,
        hitRatePct: prop.hitRatePct,
        odds: Number(prop.odds.toFixed(2)),
        oddsType: 'estimated',
        edgePct: prop.edgePct,
        confidenceScore,
        playerName: prop.playerName,
        playerPosition: prop.position,
        playerTeamLogoUrl: prop.teamLogoUrl,
      });
    }

    // 2. Select highest-confidence realistic Team Markets per category for this match
    // (avoid dumping contradictory markets like both Over 2.5 AND Under 2.5 from the same match)
    const teamMarkets = analytics.markets.filter(
      (m) =>
        m.marketType !== 'player-prop' &&
        m.odds >= ODDS_SLIDER_MIN &&
        m.odds <= ODDS_SLIDER_MAX &&
        m.hitRatePct >= 42
    );

    const bestByGroup = new Map<string, MarketValuePick>();
    for (const m of teamMarkets) {
      // Group mutually exclusive sides so only the stronger angle appears in the Top Bets hub
      const groupKey =
        m.marketType === 'over25' || m.marketType === 'under25'
          ? 'goals-ou'
          : m.marketType === '1x2'
            ? '1x2'
            : m.marketType === 'double-chance'
              ? 'double-chance'
              : m.marketType;

      const existing = bestByGroup.get(groupKey);
      const score = (x: MarketValuePick) =>
        x.hitRatePct * 0.65 + Math.max(-12, Math.min(25, x.edgePct)) * 1.25;

      if (!existing || score(m) > score(existing)) {
        bestByGroup.set(groupKey, m);
      }
    }

    for (const market of bestByGroup.values()) {
      const key = `${pick.id}::mkt::${market.id}`;
      if (seen.has(key)) continue;
      seen.add(key);

      const category = classifyMarketCategory(market.marketType);
      const oddsType: 'bookmaker' | 'market' | 'estimated' =
        market.oddsSource === 'bookmaker'
          ? 'bookmaker'
          : market.oddsSource === 'espn'
            ? 'market'
            : 'estimated';
      const liveBonus = pick.matchState === 'in' ? 4 : 0;
      const deepBonus = analytics.source === 'espn-deep' ? 5 : 0;
      const marqueeBonus = pick.isMarquee ? 3 : 0;
      const confidenceScore = Math.round(
        market.hitRatePct * 0.68 +
          Math.max(-12, Math.min(28, market.edgePct)) * 1.35 +
          liveBonus +
          deepBonus +
          marqueeBonus
      );

      bets.push({
        id: key,
        slipLegId: `${pick.id}::mkt-${market.id}`,
        matchId: pick.id,
        pick,
        category,
        marketType: market.marketType,
        label: market.label,
        statProof: buildMarketStatProof(market, analytics),
        hitRatePct: market.hitRatePct,
        odds: Number(market.odds.toFixed(2)),
        oddsType,
        edgePct: market.edgePct,
        confidenceScore,
      });
    }
  }

  // Sort by confidenceScore desc, then hitRatePct desc, then edgePct desc
  return bets.sort(
    (a, b) =>
      b.confidenceScore - a.confidenceScore ||
      b.hitRatePct - a.hitRatePct ||
      b.edgePct - a.edgePct
  );
}

export interface TopBetsFilterOptions {
  category: TopBetCategory;
  minOdds: number;
  maxOdds: number;
  leagueId?: LeagueId;
}

export function filterTopBets(
  bets: AggregatedTopBet[],
  options: TopBetsFilterOptions
): AggregatedTopBet[] {
  const { category, minOdds, maxOdds, leagueId = 'all' } = options;
  const eps = 0.001;

  return bets.filter((bet) => {
    if (category !== 'all' && bet.category !== category) return false;
    if (leagueId !== 'all' && bet.pick.leagueId !== leagueId) return false;
    if (bet.odds < minOdds - eps || bet.odds > maxOdds + eps) return false;
    return true;
  });
}

export function countTopBetsByCategory(
  bets: AggregatedTopBet[],
  minOdds: number,
  maxOdds: number,
  leagueId: LeagueId = 'all'
): Record<TopBetCategory, number> {
  const counts: Record<TopBetCategory, number> = {
    all: 0,
    playerbets: 0,
    'goals-btts': 0,
    'result-dc': 0,
    'corners-cards': 0,
  };
  const eps = 0.001;
  for (const bet of bets) {
    if (leagueId !== 'all' && bet.pick.leagueId !== leagueId) continue;
    if (bet.odds < minOdds - eps || bet.odds > maxOdds + eps) continue;
    counts.all += 1;
    counts[bet.category] += 1;
  }
  return counts;
}

export {
  buildPitchCoordinates,
  type PitchNodePosition,
} from '../../services/lineupsEngine';
