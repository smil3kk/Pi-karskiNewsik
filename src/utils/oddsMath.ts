import type { BookmakerConsensusOdds, Language } from '../types/portal';

export type ResolvedOddsTier = 'bookmaker' | 'espn' | 'baseline';

function clampNum(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function isValidDecimalOdd(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val) && val > 1.01 && val <= 100;
}

/**
 * Strips bookmaker overround from 3-way 1-X-2 decimal odds to obtain vig-free probabilities.
 */
export function computeVigFreeProbabilities(
  odd1: number,
  oddX: number,
  odd2: number
): {
  p1: number;
  pX: number;
  p2: number;
  homePct: number;
  drawPct: number;
  awayPct: number;
} {
  if (!isValidDecimalOdd(odd1) || !isValidDecimalOdd(oddX) || !isValidDecimalOdd(odd2)) {
    return { p1: 0.42, pX: 0.28, p2: 0.3, homePct: 42, drawPct: 28, awayPct: 30 };
  }
  const r1 = 1 / odd1;
  const rX = 1 / oddX;
  const r2 = 1 / odd2;
  const sum = r1 + rX + r2;
  const p1 = r1 / sum;
  const pX = rX / sum;
  const p2 = r2 / sum;

  const homePct = Math.round(p1 * 100);
  const drawPct = Math.round(pX * 100);
  const awayPct = Math.max(1, 100 - homePct - drawPct);
  return { p1, pX, p2, homePct, drawPct, awayPct };
}

/**
 * Derives "Szansa modelu" from 85% real vig-free bookmaker probability + 15% form probability
 * so model percentages and real bookmaker odds always stay aligned.
 */
export function blendBookmakerAndFormProbabilities(
  bookmaker: Pick<BookmakerConsensusOdds, 'odd1' | 'oddX' | 'odd2'>,
  formProb: { home: number; draw: number; away: number }
): { home: number; draw: number; away: number } {
  const vf = computeVigFreeProbabilities(bookmaker.odd1, bookmaker.oddX, bookmaker.odd2);
  const rawHome = vf.p1 * 100 * 0.85 + formProb.home * 0.15;
  const rawDraw = vf.pX * 100 * 0.85 + formProb.draw * 0.15;
  const rawAway = vf.p2 * 100 * 0.85 + formProb.away * 0.15;
  const total = rawHome + rawDraw + rawAway;

  if (!Number.isFinite(total) || total <= 0) {
    return { home: vf.homePct, draw: vf.drawPct, away: vf.awayPct };
  }

  const home = clampNum(Math.round((rawHome / total) * 100), 4, 92);
  const draw = clampNum(Math.round((rawDraw / total) * 100), 4, 55);
  const away = Math.max(4, 100 - home - draw);
  const sum = home + draw + away;
  if (sum !== 100) {
    return { home: Math.max(4, home + (100 - sum)), draw, away };
  }
  return { home, draw, away };
}

/**
 * Computes Double Chance (1X, X2, 12) decimal odds via vig-free Dutching with a 5.5% bookmaker margin.
 */
export function computeDoubleChanceDutchingOdds(
  odd1: number,
  oddX: number,
  odd2: number,
  margin = 0.055
): { odd1X: number; oddX2: number; odd12: number } {
  const { p1, pX, p2 } = computeVigFreeProbabilities(odd1, oddX, odd2);
  const factor = 1 + Math.max(0, margin);
  const toOdd = (p: number) => {
    const safeP = clampNum(p, 0.05, 0.96);
    const raw = 1 / (safeP * factor);
    return Number(clampNum(raw, 1.05, 4.5).toFixed(2));
  };

  return {
    odd1X: toOdd(p1 + pX),
    oddX2: toOdd(pX + p2),
    odd12: toOdd(p1 + p2),
  };
}

/**
 * Hard sanity guard: guarantees `prob * odd <= 1.08` so estimated/calibrated markets
 * never display mathematically impossible odds vs stated probability.
 */
export function enforceOddsSanityGuard(probPct: number, odd: number): number {
  const safeProb = clampNum(probPct, 5, 95) / 100;
  const maxAllowedOdd = 1.08 / safeProb;
  const guarded = odd > maxAllowedOdd ? Math.floor(maxAllowedOdd * 100) / 100 : odd;
  return Number(clampNum(guarded, 1.05, 12.0).toFixed(2));
}

/**
 * Calibrated fallback decimal odd from probability: `1 / (p * 1.06)`,
 * strictly enforcing `prob * odd <= 1.08`.
 */
export function computeCalibratedFallbackOdd(
  probPct: number,
  margin = 0.06
): number {
  const safeProb = clampNum(probPct, 12, 88) / 100;
  const raw = 1 / (safeProb * (1 + margin));
  const clamped = clampNum(raw, 1.15, 4.2);
  return enforceOddsSanityGuard(probPct, Number(clamped.toFixed(2)));
}

/**
 * Honest localized label for the 3-tier odds source hierarchy:
 * 1. The Odds API real bookmaker odds -> "Kurs bukmacherski"
 * 2. ESPN real market odds -> "Kurs rynkowy"
 * 3. Calibrated probability fallback -> "Kurs szacowany"
 */
export function getOddsSourceLabel(
  source: 'bookmaker' | 'espn' | 'market' | 'baseline' | 'estimated',
  lang: Language
): string {
  if (source === 'bookmaker') {
    return lang === 'pl' ? 'Kurs bukmacherski' : 'Bookmaker Odds';
  }
  if (source === 'espn' || source === 'market') {
    return lang === 'pl' ? 'Kurs rynkowy' : 'Market Odds';
  }
  return lang === 'pl' ? 'Kurs szacowany' : 'Estimated Odds';
}
