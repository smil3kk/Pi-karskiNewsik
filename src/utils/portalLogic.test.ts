import assert from 'node:assert/strict';
import test from 'node:test';

import { truncateWords } from '../../api/_lib/translatePl.ts';
import {
  isWomensFootballItem,
  isWomensFootballText,
  isWomensFootballUrl,
} from '../../services/mensFootballFilter.ts';
import { evaluateBetOutcome } from './betSettlement.ts';
import {
  addUniqueKeyword,
  getReliabilityTone,
  matchesKeywords,
} from './portalLogic.ts';
import {
  calculateSlipTotals,
  computeJournalStats,
  type JournalSlip,
  type SlipLeg,
} from './analyticalTools.ts';

test('mensFootballFilter rejects women leagues, URLs, and players while keeping men football', () => {
  assert.equal(
    isWomensFootballUrl('https://www.bbc.co.uk/sport/football/womens/articles/123'),
    true
  );
  assert.equal(
    isWomensFootballText('Chelsea Women win Barclays WSL title race'),
    true
  );
  assert.equal(
    isWomensFootballItem({
      title: 'Ewa Pajor scores hat-trick in Liga F clash',
      sourceUrl: 'https://example.com/news/liga-f',
    }),
    true
  );
  assert.equal(
    isWomensFootballItem({
      title: 'Reprezentacja kobiet zagra w eliminacjach Euro',
      sourceUrl: 'https://example.com/pilka-kobiet',
    }),
    true
  );

  // Men's football stories MUST pass
  assert.equal(
    isWomensFootballItem({
      title: 'Real Madrid defeat Bayern Munich 2-1 in Champions League semi-final',
      description: 'Vinicius Junior and Jude Bellingham shine at Santiago Bernabeu.',
      sourceUrl: 'https://feeds.bbci.co.uk/sport/football/champions-league',
    }),
    false
  );
  assert.equal(
    isWomensFootballItem({
      title: 'Lech Poznań wygrywa hit Ekstraklasy z Legią Warszawa',
      sourceUrl: 'https://www.meczyki.pl/newsy/ekstraklasa',
    }),
    false
  );
});

test('evaluateBetOutcome grades finished matches accurately for 1X2, BTTS, Over/Under, and Double Chance', () => {
  // 1X2 winner
  assert.equal(
    evaluateBetOutcome('Wygrana: Arsenal (1)', 3, 1, 'Arsenal', 'Chelsea'),
    'won'
  );
  assert.equal(
    evaluateBetOutcome('Wygrana: Chelsea (2)', 3, 1, 'Arsenal', 'Chelsea'),
    'lost'
  );

  // Double chance
  assert.equal(
    evaluateBetOutcome('Podwójna szansa 1X (Arsenal)', 1, 1, 'Arsenal', 'Chelsea'),
    'won'
  );
  assert.equal(
    evaluateBetOutcome('Podwójna szansa 1X (Arsenal)', 0, 2, 'Arsenal', 'Chelsea'),
    'lost'
  );

  // Over / Under 2.5 goals
  assert.equal(evaluateBetOutcome('Powyżej 2.5 gola', 2, 1), 'won');
  assert.equal(evaluateBetOutcome('Powyżej 2.5 gola', 1, 1), 'lost');
  assert.equal(evaluateBetOutcome('Poniżej 2.5 gola', 1, 0), 'won');

  // BTTS
  assert.equal(evaluateBetOutcome('Obie strzelą (BTTS)', 2, 1), 'won');
  assert.equal(evaluateBetOutcome('Obie strzelą (BTTS)', 2, 0), 'lost');

  // Combo bet
  assert.equal(
    evaluateBetOutcome('Wygrana: Arsenal + Powyżej 2.5 gola', 3, 1, 'Arsenal', 'Chelsea'),
    'won'
  );
  assert.equal(
    evaluateBetOutcome('Wygrana: Arsenal + Powyżej 2.5 gola', 1, 0, 'Arsenal', 'Chelsea'),
    'lost'
  );

  // Unfinished or missing score returns unknown (never guesses)
  assert.equal(evaluateBetOutcome('Powyżej 2.5 gola', null, null), 'unknown');
});

test('truncateWords never cuts words in half and appends clean ellipsis', () => {
  assert.equal(truncateWords('Short headline', 50), 'Short headline');

  const truncated = truncateWords(
    'Real Madrid and Manchester City battle for Champions League semi-final spot',
    35
  );
  assert.equal(truncated.endsWith('…'), true);
  assert.equal(truncated.length <= 36, true);
  // Ensure the word before ellipsis is a complete word from the input ("City", not "Cit" or "batt")
  const withoutEllipsis = truncated.slice(0, -1);
  assert.equal(withoutEllipsis, 'Real Madrid and Manchester City');
});

test('portalLogic keyword & reliability helpers and analyticalTools slip math', () => {
  assert.equal(getReliabilityTone(9), 'high');
  assert.equal(getReliabilityTone(6), 'medium');
  assert.equal(getReliabilityTone(3), 'low');

  const kw = addUniqueKeyword(['Lewandowski'], '  lewandowski  ');
  assert.deepEqual(kw, ['Lewandowski']);
  const kw2 = addUniqueKeyword(kw, 'Yamal');
  assert.deepEqual(kw2, ['Lewandowski', 'Yamal']);
  assert.equal(matchesKeywords(['Lamine Yamal scores'], kw2), true);

  const leg: SlipLeg = {
    id: 'm1::over25',
    matchId: 'm1',
    matchLabel: 'Arsenal vs Chelsea',
    leagueLabel: { pl: 'Premier League', en: 'Premier League' },
    marketLabel: { pl: 'Powyżej 2.5 gola', en: 'Over 2.5 goals' },
    odds: 2.0,
    addedAt: '2026-12-24T12:00:00.000Z',
  };
  const totals = calculateSlipTotals([leg], 100, true);
  assert.equal(totals.totalOdds, 2);
  assert.equal(totals.potentialReturn, 176);

  const slips: JournalSlip[] = [
    {
      id: 's1',
      createdAt: '2026-12-24T12:00:00.000Z',
      legs: [leg],
      stake: 100,
      totalOdds: 2.0,
      applyPolishTax: false,
      potentialReturn: 200,
      status: 'won',
    },
    {
      id: 's2',
      createdAt: '2026-12-23T12:00:00.000Z',
      legs: [leg],
      stake: 100,
      totalOdds: 2.0,
      applyPolishTax: false,
      potentialReturn: 200,
      status: 'lost',
    },
  ];
  const stats = computeJournalStats(slips);
  assert.equal(stats.settledSlips, 2);
  assert.equal(stats.wonSlips, 1);
  assert.equal(stats.lostSlips, 1);
  assert.equal(stats.winRatePct, 50);
  assert.equal(stats.totalProfit, 0);
});
