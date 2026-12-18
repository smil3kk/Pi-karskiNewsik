import type { FormResult, LocalizedText } from '../types/portal';

export const STORAGE_SLIP_DRAFT_KEY = 'pitchpulse_dry_run_slip_v1';
export const STORAGE_JOURNAL_KEY = 'pitchpulse_hit_rate_journal_v1';
export const POLISH_TAX_MULTIPLIER = 0.88;

export interface SlipLeg {
  id: string; // deterministic: `${matchId}::${marketKey}`
  matchId: string;
  matchLabel: string; // e.g. "Bayern vs Real Madrid"
  leagueLabel: LocalizedText;
  marketLabel: LocalizedText;
  odds: number;
  hitRatePct?: number;
  addedAt: string;
}

export type JournalSlipStatus = 'pending' | 'won' | 'lost';

export interface JournalSlip {
  id: string;
  createdAt: string;
  legs: SlipLeg[];
  stake: number;
  totalOdds: number;
  applyPolishTax: boolean;
  potentialReturn: number;
  status: JournalSlipStatus;
}

export interface SlipCalculation {
  legCount: number;
  totalOdds: number;
  effectiveStake: number;
  taxMultiplier: number;
  potentialReturn: number;
  potentialProfit: number;
}

export interface JournalStats {
  totalSlips: number;
  settledSlips: number;
  wonSlips: number;
  lostSlips: number;
  pendingSlips: number;
  winRatePct: number;
  totalStakedSettled: number;
  totalProfit: number;
  roiPct: number;
  currentStreak: {
    type: 'win' | 'loss' | 'none';
    count: number;
  };
}

export interface ValueCalculatorResult {
  estimatedProbPct: number;
  bookmakerOdds: number;
  impliedProbPct: number;
  edgePct: number;
  isValue: boolean;
  breakEvenMinOdds: number;
}

export interface FormTrendPoint {
  index: number;
  result: FormResult;
  points: number;
  cumulativePoints: number;
}

export interface FormPointsSummary {
  points: number;
  maxPoints: number;
  pointsPerGame: number;
  series: FormTrendPoint[];
}

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function getSafeStorage(storage?: StorageLike): StorageLike | null {
  if (storage) return storage;
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  return null;
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function round1(value: number): number {
  return Math.round((value + Number.EPSILON) * 10) / 10;
}

export function clampOdds(odds: number): number {
  if (!Number.isFinite(odds) || odds < 1.01) return 1.01;
  return round2(Math.min(odds, 500));
}

export function clampStake(stake: number): number {
  if (!Number.isFinite(stake) || stake < 0) return 0;
  return round2(Math.min(stake, 1_000_000));
}

/**
 * Pure TypeScript calculation for the Dry-Run Slip Simulator ("Symulator Kuponu na Sucho").
 * Supports optional Polish 12% betting tax (× 0.88).
 */
export function calculateSlipTotals(
  legs: SlipLeg[],
  stake: number,
  applyPolishTax: boolean
): SlipCalculation {
  const safeStake = clampStake(stake);
  const taxMultiplier = applyPolishTax ? POLISH_TAX_MULTIPLIER : 1;

  if (legs.length === 0) {
    return {
      legCount: 0,
      totalOdds: 1,
      effectiveStake: round2(safeStake * taxMultiplier),
      taxMultiplier,
      potentialReturn: 0,
      potentialProfit: 0,
    };
  }

  const rawProduct = legs.reduce((acc, leg) => acc * clampOdds(leg.odds), 1);
  const totalOdds = round2(rawProduct);
  const effectiveStake = round2(safeStake * taxMultiplier);
  const potentialReturn = round2(safeStake * totalOdds * taxMultiplier);
  const potentialProfit = round2(potentialReturn - safeStake);

  return {
    legCount: legs.length,
    totalOdds,
    effectiveStake,
    taxMultiplier,
    potentialReturn,
    potentialProfit,
  };
}

/**
 * Toggles a pick leg on the dry-run slip.
 * If the exact leg id is already on the slip, removes it; otherwise appends it (max 15 legs).
 */
export function toggleSlipLeg(
  legs: SlipLeg[],
  candidate: SlipLeg
): { next: SlipLeg[]; added: boolean } {
  const exists = legs.some((leg) => leg.id === candidate.id);
  if (exists) {
    return {
      next: legs.filter((leg) => leg.id !== candidate.id),
      added: false,
    };
  }
  const normalized: SlipLeg = {
    ...candidate,
    odds: clampOdds(candidate.odds),
  };
  return {
    next: [...legs.slice(-14), normalized],
    added: true,
  };
}

export function isLegInSlip(legs: SlipLeg[], legId: string): boolean {
  return legs.some((leg) => leg.id === legId);
}

export function readSlipDraft(storage?: StorageLike): SlipLeg[] {
  const store = getSafeStorage(storage);
  if (!store) return [];
  try {
    const raw = store.getItem(STORAGE_SLIP_DRAFT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SlipLeg =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.matchId === 'string' &&
        typeof item.matchLabel === 'string' &&
        typeof item.odds === 'number' &&
        Boolean(item.marketLabel?.pl)
    );
  } catch {
    return [];
  }
}

export function writeSlipDraft(legs: SlipLeg[], storage?: StorageLike): void {
  const store = getSafeStorage(storage);
  if (!store) return;
  try {
    store.setItem(STORAGE_SLIP_DRAFT_KEY, JSON.stringify(legs));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Creates a persistent JournalSlip snapshot from the current dry-run slip draft.
 */
export function createJournalSlipFromDraft(
  legs: SlipLeg[],
  stake: number,
  applyPolishTax: boolean,
  nowIso = new Date().toISOString()
): JournalSlip | null {
  if (legs.length === 0) return null;
  const safeStake = clampStake(stake);
  if (safeStake <= 0) return null;
  const calc = calculateSlipTotals(legs, safeStake, applyPolishTax);

  return {
    id: `slip-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: nowIso,
    legs: legs.map((l) => ({ ...l })),
    stake: safeStake,
    totalOdds: calc.totalOdds,
    applyPolishTax,
    potentialReturn: calc.potentialReturn,
    status: 'pending',
  };
}

export function updateJournalSlipStatus(
  slips: JournalSlip[],
  slipId: string,
  status: JournalSlipStatus
): JournalSlip[] {
  return slips.map((slip) =>
    slip.id === slipId ? { ...slip, status } : slip
  );
}

export function deleteJournalSlip(
  slips: JournalSlip[],
  slipId: string
): JournalSlip[] {
  return slips.filter((slip) => slip.id !== slipId);
}

/**
 * Real-time Personal Hit-Rate Journal ("Historia Twoich Trafień") math:
 * Win Rate %, Total Profit/Loss (virtual units), ROI %, and Current Streak.
 * Assumes `slips` are ordered newest-first (index 0 = most recent).
 */
export function computeJournalStats(slips: JournalSlip[]): JournalStats {
  let wonSlips = 0;
  let lostSlips = 0;
  let pendingSlips = 0;
  let totalStakedSettled = 0;
  let totalProfit = 0;

  for (const slip of slips) {
    if (slip.status === 'won') {
      wonSlips += 1;
      totalStakedSettled += slip.stake;
      totalProfit += slip.potentialReturn - slip.stake;
    } else if (slip.status === 'lost') {
      lostSlips += 1;
      totalStakedSettled += slip.stake;
      totalProfit -= slip.stake;
    } else {
      pendingSlips += 1;
    }
  }

  const settledSlips = wonSlips + lostSlips;
  const winRatePct =
    settledSlips > 0 ? round1((wonSlips / settledSlips) * 100) : 0;
  const roiPct =
    totalStakedSettled > 0
      ? round1((totalProfit / totalStakedSettled) * 100)
      : 0;

  // Current streak based on settled slips ordered newest-first
  let streakType: 'win' | 'loss' | 'none' = 'none';
  let streakCount = 0;
  for (const slip of slips) {
    if (slip.status === 'pending') continue;
    const itemType = slip.status === 'won' ? 'win' : 'loss';
    if (streakType === 'none') {
      streakType = itemType;
      streakCount = 1;
    } else if (streakType === itemType) {
      streakCount += 1;
    } else {
      break;
    }
  }

  return {
    totalSlips: slips.length,
    settledSlips,
    wonSlips,
    lostSlips,
    pendingSlips,
    winRatePct,
    totalStakedSettled: round2(totalStakedSettled),
    totalProfit: round2(totalProfit),
    roiPct,
    currentStreak: {
      type: streakType,
      count: streakCount,
    },
  };
}

export function readJournalSlips(storage?: StorageLike): JournalSlip[] {
  const store = getSafeStorage(storage);
  if (!store) return [];
  try {
    const raw = store.getItem(STORAGE_JOURNAL_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is JournalSlip =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        Array.isArray(item.legs) &&
        typeof item.stake === 'number' &&
        typeof item.totalOdds === 'number' &&
        (item.status === 'pending' ||
          item.status === 'won' ||
          item.status === 'lost')
    );
  } catch {
    return [];
  }
}

export function writeJournalSlips(
  slips: JournalSlip[],
  storage?: StorageLike
): void {
  const store = getSafeStorage(storage);
  if (!store) return;
  try {
    store.setItem(STORAGE_JOURNAL_KEY, JSON.stringify(slips));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Interactive "Czy Warto?" Value Slider Calculator math.
 * Edge % = ((estimatedProbPct / 100) * bookmakerOdds - 1) * 100
 * Break-even minimum fair odds = 100 / estimatedProbPct
 */
export function calculateValueSlider(
  estimatedProbPct: number,
  bookmakerOdds: number
): ValueCalculatorResult {
  const clampedProb = Math.max(5, Math.min(95, round1(estimatedProbPct)));
  const clampedOdds = Math.max(1.05, Math.min(15, round2(bookmakerOdds)));

  const ev = (clampedProb / 100) * clampedOdds - 1;
  const edgePct = round1(ev * 100);
  const breakEvenMinOdds = round2(100 / clampedProb);
  const impliedProbPct = round1((1 / clampedOdds) * 100);

  return {
    estimatedProbPct: clampedProb,
    bookmakerOdds: clampedOdds,
    impliedProbPct,
    edgePct,
    isValue: edgePct > 0,
    breakEvenMinOdds,
  };
}

/**
 * Computes Recent Points/Form (W=3, D=1, L=0) and cumulative form trend series
 * for the Head-to-Head Visual Comparison bars and mini SVG Form Trend sparkline.
 */
export function computeFormPointsSummary(form: FormResult[]): FormPointsSummary {
  const safeForm: FormResult[] = form.length > 0 ? form.slice(-5) : ['D', 'D', 'D', 'D', 'D'];
  let cumulative = 0;
  const series: FormTrendPoint[] = safeForm.map((result, index) => {
    const pts = result === 'W' ? 3 : result === 'D' ? 1 : 0;
    cumulative += pts;
    return {
      index,
      result,
      points: pts,
      cumulativePoints: cumulative,
    };
  });

  const maxPoints = safeForm.length * 3;
  const pointsPerGame = round2(cumulative / safeForm.length);

  return {
    points: cumulative,
    maxPoints,
    pointsPerGame,
    series,
  };
}

/**
 * Builds crisp SVG polyline points for a normalized Form Trend sparkline.
 */
export function buildSparklineSvgPoints(
  series: FormTrendPoint[],
  width: number,
  height: number,
  paddingX = 6,
  paddingY = 6
): Array<{ x: number; y: number; result: FormResult; cumulativePoints: number }> {
  if (series.length === 0) return [];
  const maxPossible = Math.max(3, series.length * 3);
  const innerW = Math.max(1, width - paddingX * 2);
  const innerH = Math.max(1, height - paddingY * 2);
  const stepX = series.length > 1 ? innerW / (series.length - 1) : 0;

  return series.map((pt, idx) => {
    const x = round1(paddingX + idx * stepX);
    const ratio = Math.max(0, Math.min(1, pt.cumulativePoints / maxPossible));
    const y = round1(paddingY + innerH * (1 - ratio));
    return {
      x,
      y,
      result: pt.result,
      cumulativePoints: pt.cumulativePoints,
    };
  });
}
