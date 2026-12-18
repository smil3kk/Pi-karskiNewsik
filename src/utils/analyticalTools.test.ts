import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildSparklineSvgPoints,
  calculateSlipTotals,
  calculateValueSlider,
  computeFormPointsSummary,
  computeJournalStats,
  createJournalSlipFromDraft,
  deleteJournalSlip,
  isLegInSlip,
  POLISH_TAX_MULTIPLIER,
  readJournalSlips,
  readSlipDraft,
  toggleSlipLeg,
  updateJournalSlipStatus,
  writeJournalSlips,
  writeSlipDraft,
  type JournalSlip,
  type SlipLeg,
} from './analyticalTools.ts';

const LEG_1: SlipLeg = {
  id: 'm1::over25',
  matchId: 'm1',
  matchLabel: 'Bayern vs Arsenal',
  leagueLabel: { pl: 'Liga Mistrzów', en: 'Champions League' },
  marketLabel: { pl: 'Powyżej 2.5 gola', en: 'Over 2.5 Goals' },
  odds: 1.8,
  hitRatePct: 72,
  addedAt: '2026-12-18T10:00:00.000Z',
};

const LEG_2: SlipLeg = {
  id: 'm2::btts',
  matchId: 'm2',
  matchLabel: 'Barcelona vs Inter',
  leagueLabel: { pl: 'Liga Mistrzów', en: 'Champions League' },
  marketLabel: { pl: 'Obie strzelą (BTTS)', en: 'Both Teams To Score' },
  odds: 1.65,
  hitRatePct: 68,
  addedAt: '2026-12-18T10:01:00.000Z',
};

const LEG_3: SlipLeg = {
  id: 'm3::prop-kane',
  matchId: 'm3',
  matchLabel: 'Bayern vs BVB',
  leagueLabel: { pl: 'Bundesliga', en: 'Bundesliga' },
  marketLabel: { pl: 'H. Kane — 1+ strzał celny', en: 'H. Kane — 1+ Shot on Target' },
  odds: 1.62,
  hitRatePct: 78,
  addedAt: '2026-12-18T10:02:00.000Z',
};

test('calculateSlipTotals computes multi-leg accumulator odds and optional Polish 12% tax (× 0.88)', () => {
  const noTax = calculateSlipTotals([LEG_1, LEG_2, LEG_3], 50, false);
  assert.equal(noTax.legCount, 3);
  assert.equal(noTax.totalOdds, 4.81); // 1.8 * 1.65 * 1.62 = 4.8114 -> 4.81
  assert.equal(noTax.taxMultiplier, 1);
  assert.equal(noTax.potentialReturn, 240.5);
  assert.equal(noTax.potentialProfit, 190.5);

  const withTax = calculateSlipTotals([LEG_1, LEG_2, LEG_3], 50, true);
  assert.equal(withTax.taxMultiplier, POLISH_TAX_MULTIPLIER);
  assert.equal(withTax.effectiveStake, 44);
  assert.equal(withTax.potentialReturn, 211.64); // 50 * 4.81 * 0.88 = 211.64
  assert.equal(withTax.potentialProfit, 161.64);
});

test('toggleSlipLeg adds/removes legs cleanly and persists draft in localStorage', () => {
  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
  };

  let legs: SlipLeg[] = [];
  const r1 = toggleSlipLeg(legs, LEG_1);
  assert.equal(r1.added, true);
  legs = r1.next;
  assert.equal(isLegInSlip(legs, LEG_1.id), true);

  const r2 = toggleSlipLeg(legs, LEG_2);
  legs = r2.next;
  assert.equal(legs.length, 2);

  writeSlipDraft(legs, mockStorage);
  assert.equal(readSlipDraft(mockStorage).length, 2);

  // Toggle LEG_1 off
  const r3 = toggleSlipLeg(legs, LEG_1);
  assert.equal(r3.added, false);
  assert.equal(r3.next.length, 1);
  assert.equal(r3.next[0].id, LEG_2.id);
});

test('Personal Hit-Rate Journal tracks won/lost/pending slips, win rate %, profit, streak, and localStorage persistence', () => {
  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
  };

  const s1 = createJournalSlipFromDraft([LEG_1], 100, false, '2026-12-18T08:00:00.000Z')!;
  const s2 = createJournalSlipFromDraft([LEG_2], 50, false, '2026-12-18T09:00:00.000Z')!;
  const s3 = createJournalSlipFromDraft([LEG_3], 100, true, '2026-12-18T10:00:00.000Z')!;

  // Newest-first order: s3, s2, s1
  let slips: JournalSlip[] = [s3, s2, s1];
  slips = updateJournalSlipStatus(slips, s1.id, 'lost'); // -100
  slips = updateJournalSlipStatus(slips, s2.id, 'won'); // +(82.5 - 50) = +32.5
  slips = updateJournalSlipStatus(slips, s3.id, 'won'); // +(100 * 1.62 * 0.88 - 100) = +42.56

  const stats = computeJournalStats(slips);
  assert.equal(stats.totalSlips, 3);
  assert.equal(stats.settledSlips, 3);
  assert.equal(stats.wonSlips, 2);
  assert.equal(stats.lostSlips, 1);
  assert.equal(stats.winRatePct, 66.7);
  assert.equal(stats.totalProfit, -24.94); // -100 + 32.5 + 42.56
  assert.equal(stats.currentStreak.type, 'win');
  assert.equal(stats.currentStreak.count, 2);

  writeJournalSlips(slips, mockStorage);
  const hydrated = readJournalSlips(mockStorage);
  assert.equal(hydrated.length, 3);
  assert.equal(hydrated[0].status, 'won');

  const afterDelete = deleteJournalSlip(hydrated, s2.id);
  assert.equal(afterDelete.length, 2);
});

test('calculateValueSlider matches exact Value Edge % and break-even fair odds', () => {
  const good = calculateValueSlider(65, 1.85);
  assert.equal(good.isValue, true);
  assert.equal(good.edgePct, 20.3); // 0.65 * 1.85 = 1.2025 -> +20.3%
  assert.equal(good.breakEvenMinOdds, 1.54); // 100 / 65 = 1.538 -> 1.54

  const bad = calculateValueSlider(50, 1.85);
  assert.equal(bad.isValue, false);
  assert.equal(bad.edgePct, -7.5); // 0.50 * 1.85 = 0.925 -> -7.5%
  assert.equal(bad.breakEvenMinOdds, 2.0);
});

test('computeFormPointsSummary and buildSparklineSvgPoints build monotonic SVG coordinates', () => {
  const home = computeFormPointsSummary(['W', 'D', 'W', 'W', 'L']);
  assert.equal(home.points, 10);
  assert.equal(home.maxPoints, 15);
  assert.equal(home.pointsPerGame, 2);
  assert.equal(home.series.length, 5);
  assert.equal(home.series[4].cumulativePoints, 10);

  const svgPts = buildSparklineSvgPoints(home.series, 180, 48);
  assert.equal(svgPts.length, 5);
  assert.ok(svgPts[0].x < svgPts[4].x);
  assert.ok(svgPts[4].y < svgPts[0].y); // Higher cumulative points sits higher (smaller SVG y)
});
