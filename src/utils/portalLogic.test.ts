import assert from 'node:assert/strict';
import test from 'node:test';

import {
  areNearDuplicateStories,
  cleanRssText,
  curateTopNews,
  isHighQualityArticle,
  isStrictlyMensFootball,
} from '../../api/_lib/newsFilter.ts';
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

test('News Intelligence Filter 2.0 blocks women/youth/junk, merges near-duplicates by quality, and ranks fresh high-impact first', () => {
  // 1. Strict men's-only & non-soccer blocker
  assert.equal(
    isStrictlyMensFootball({
      title: 'Aitana Bonmati shines in UWCL quarter-final',
      url: 'https://example.com/football/uwcl',
    }),
    false
  );
  assert.equal(
    isStrictlyMensFootball({
      title: 'Chelsea U21 academy striker joins Championship side',
    }),
    false
  );
  assert.equal(
    isStrictlyMensFootball({
      title: 'Formula 1: Ferrari unveil new car ahead of season',
    }),
    false
  );
  assert.equal(
    isStrictlyMensFootball({
      title: 'Real Madrid agree new contract with Jude Bellingham',
      url: 'https://feeds.bbci.co.uk/sport/football/articles/real-madrid',
    }),
    true
  );

  // 2. Junk & clickbait blocker + RSS artifact cleaning
  assert.equal(
    isHighQualityArticle({ title: 'LIVE: Transfer Centre LIVE updates and Paper Talk' }),
    false
  );
  assert.equal(
    isHighQualityArticle({ title: 'FPL tips: Predicted XI and how to watch Premier League' }),
    false
  );
  assert.equal(
    cleanRssText('<b>Arsenal</b> &amp; Real Madrid battle for striker &#39;soon&#39; - BBC Sport', true),
    "Arsenal & Real Madrid battle for striker 'soon'"
  );

  // 3. Near-duplicate merger keeps single best-quality version & freshness/impact beats stale 4-day news
  const nowMs = Date.parse('2026-12-26T16:00:00Z');
  const dupA = {
    id: 'blog',
    title: 'Arsenal close to completing Martin Zubimendi transfer deal',
    description: 'Short note.',
    sourceName: 'Random Blog',
    publishedAt: '2026-12-26T14:00:00Z',
  };
  const dupB = {
    id: 'bbc',
    title: 'Arsenal close to signing Martin Zubimendi in summer transfer deal - BBC Sport',
    description:
      'Arsenal have reached an advanced agreement to sign Real Sociedad midfielder Martin Zubimendi after triggering his release clause.',
    sourceName: 'BBC Sport',
    imageUrl: 'https://ichef.bbci.co.uk/onesport/cps/1024/photo.jpg',
    publishedAt: '2026-12-26T14:30:00Z',
  };
  assert.equal(areNearDuplicateStories(dupA, dupB), true);

  const staleOld = {
    id: 'stale',
    title: 'Official: Real Madrid sign Mbappe contract extension',
    description: 'Four day old story with huge keywords.',
    sourceName: 'BBC Sport',
    imageUrl: 'https://ichef.bbci.co.uk/onesport/cps/1024/old.jpg',
    publishedAt: '2026-12-22T10:00:00Z',
  };

  const curated = curateTopNews([staleOld, dupA, dupB], { nowMs });
  assert.equal(curated.length, 2);
  assert.equal(curated[0].id, 'bbc');
  assert.equal(curated[1].id, 'stale');
});

