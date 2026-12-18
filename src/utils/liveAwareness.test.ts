import test from 'node:test';
import assert from 'node:assert/strict';
import type {
  MatchMathAnalytics,
  MatchPick,
  NewsArticle,
  TransferRumor,
} from '../types/portal';
import {
  buildDynamicIslandData,
  buildLivePulseTimeline,
  buildTickerItems,
  selectTopValuePick,
} from './liveAwareness';
import { computeBaselineMatchAnalytics } from '../../services/mathAnalytics';

function makeArticle(overrides: Partial<NewsArticle> = {}): NewsArticle {
  return {
    id: overrides.id ?? 'art-1',
    leagueId: overrides.leagueId ?? 'premier-league',
    clubIds: overrides.clubIds ?? ['arsenal'],
    keywords: overrides.keywords ?? ['Arsenal'],
    isHero: overrides.isHero ?? false,
    isBreaking: overrides.isBreaking ?? false,
    minutesAgo: overrides.minutesAgo ?? 15,
    publishedAgo: overrides.publishedAgo ?? { pl: '15 min temu', en: '15m ago' },
    sourceName: overrides.sourceName ?? 'BBC Sport',
    sourceUrl: overrides.sourceUrl ?? 'https://www.bbc.com/sport/football',
    imageUrl: '',
    imageAlt: { pl: 'alt', en: 'alt' },
    title: overrides.title ?? {
      pl: 'Arsenal wygrywa hit kolejki w Londynie',
      en: 'Arsenal win London thriller',
    },
    highlightWord: { pl: 'Arsenal', en: 'Arsenal' },
    teaser: { pl: 'Skrót meczu', en: 'Match recap' },
    summary: { pl: 'Podsumowanie', en: 'Summary' },
    takeaways: { pl: ['Fakt 1'], en: ['Fact 1'] },
    topScore: overrides.topScore ?? 80,
  };
}

function makePick(overrides: Partial<MatchPick> = {}): MatchPick {
  return {
    id: overrides.id ?? 'match-1',
    leagueId: overrides.leagueId ?? 'bundesliga',
    homeClubId: overrides.homeClubId ?? 'bayern',
    awayClubId: overrides.awayClubId ?? 'dortmund',
    homeTeamName: overrides.homeTeamName ?? 'Bayern Munich',
    awayTeamName: overrides.awayTeamName ?? 'Borussia Dortmund',
    kickoff: overrides.kickoff ?? { pl: 'Dziś · 20:30', en: 'Today · 20:30' },
    kickoffIso: overrides.kickoffIso ?? '2026-12-18T19:30:00.000Z',
    dateKey: overrides.dateKey ?? '2026-12-18',
    matchState: overrides.matchState ?? 'pre',
    liveClock: overrides.liveClock,
    homeScore: overrides.homeScore,
    awayScore: overrides.awayScore,
    homeForm: ['W', 'W', 'W', 'W', 'D'],
    awayForm: ['W', 'L', 'W', 'D', 'W'],
    probabilities: { home: 62, draw: 20, away: 18 },
    odds: { home: '1.58', draw: '4.10', away: '5.20', over25: '1.55', under25: '2.35' },
    recommendedPick: {
      pl: 'Powyżej 2.5 gola',
      en: 'Over 2.5 Goals',
    },
    confidence: 4,
    rationale: { pl: 'Analiza', en: 'Analysis' },
    keyStats: { pl: ['Stat 1'], en: ['Stat 1'] },
    isTopPick: overrides.isTopPick ?? false,
    isPickOfDay: false,
  };
}

function makeTransfer(overrides: Partial<TransferRumor> = {}): TransferRumor {
  return {
    id: overrides.id ?? 'tr-1',
    playerName: overrides.playerName ?? 'Florian Wirtz',
    position: 'CAM',
    age: 23,
    fromClubId: 'leverkusen',
    toClubId: 'bayern',
    fromClub: 'Bayer Leverkusen',
    toClub: 'Bayern Munich',
    fee: { pl: '110 mln €', en: '€110m' },
    status: overrides.status ?? 'rumor',
    reliability: overrides.reliability ?? 8,
    sourceName: 'Sky Sports',
    updatedAgo: { pl: '35 min temu', en: '35m ago' },
    sourceNote: { pl: 'Notatka', en: 'Note' },
    keywords: ['Wirtz', 'Bayern'],
    headline: {
      pl: 'Bayern naciska na transfer Floriana Wirtza',
      en: 'Bayern push for Florian Wirtz signing',
    },
  };
}

test('selectTopValuePick prefers active/upcoming high-value pick and formats ratio', () => {
  const upcoming = makePick({ id: 'bayern-bvb', matchState: 'pre' });
  const finished = makePick({ id: 'done-1', matchState: 'post', homeScore: '2', awayScore: '1' });

  const baseUpcoming = computeBaselineMatchAnalytics(upcoming);
  const enrichedUpcoming: MatchMathAnalytics = {
    ...baseUpcoming,
    bestValue: {
      id: 'mv-over25',
      marketType: 'over25',
      label: { pl: 'Powyżej 2.5 gola', en: 'Over 2.5 Goals' },
      hitRatePct: 80,
      odds: 1.62,
      oddsSource: 'espn',
      valueIndex: 1.3,
      edgePct: 30,
      sampleText: '8/10',
    },
    teamStreaks: [
      {
        id: 's1',
        category: 'goals-over25',
        teamSide: 'home',
        teamName: 'Bayern Munich',
        label: { pl: 'Powyżej 2.5 gola', en: 'More than 2.5 goals' },
        hits: 8,
        total: 10,
        ratioText: '8/10',
        hitRatePct: 80,
        tone: 'mint',
      },
    ],
  };

  const result = selectTopValuePick(
    [finished, upcoming],
    { [upcoming.id]: enrichedUpcoming },
    'pl'
  );

  assert.ok(result);
  assert.equal(result.pick.id, 'bayern-bvb');
  assert.equal(result.ratioText, '8/10');
  assert.match(result.tickerLabel, /Powyżej 2\.5 gola \(8\/10\)/);
});

test('buildTickerItems puts live ESPN scores first, then Top Value Pick, then deduplicated headlines', () => {
  const liveMatch = makePick({
    id: 'live-1',
    matchState: 'in',
    liveClock: "67'",
    homeScore: '2',
    awayScore: '1',
  });
  const upcoming = makePick({ id: 'up-1', matchState: 'pre' });
  const a1 = makeArticle({
    id: 'a1',
    isBreaking: true,
    minutesAgo: 5,
    title: { pl: 'Pilne: Nowy kontrakt Saki', en: 'Breaking: Saka signs new deal' },
  });
  const a2Dup = makeArticle({
    id: 'a2',
    isBreaking: false,
    minutesAgo: 8,
    title: { pl: 'Pilne: Nowy kontrakt Saki', en: 'Breaking: Saka signs new deal' },
  });
  const a3 = makeArticle({
    id: 'a3',
    isBreaking: false,
    minutesAgo: 20,
    title: { pl: 'Barcelona szykuje wzmocnienia', en: 'Barcelona plan squad upgrades' },
  });

  const items = buildTickerItems({
    articles: [a3, a2Dup, a1],
    picks: [upcoming, liveMatch],
    analyticsMap: {},
    lang: 'pl',
  });

  assert.equal(items[0].kind, 'live-match');
  if (items[0].kind === 'live-match') {
    assert.equal(items[0].badge, "LIVE 67'");
    assert.equal(items[0].scoreText, '2:1');
  }
  assert.equal(items[1].kind, 'value-pick');
  assert.equal(items[2].kind, 'headline');
  if (items[2].kind === 'headline') {
    assert.equal(items[2].article.id, 'a1');
  }
  // Duplicate headline must be filtered out
  const headlineItems = items.filter((i) => i.kind === 'headline');
  assert.equal(headlineItems.length, 2);
});

test('buildDynamicIslandData selects up to 4 prioritized breaking/top stories plus top Value Pick', () => {
  const articles = [
    makeArticle({ id: 'n1', isBreaking: false, topScore: 50, minutesAgo: 10 }),
    makeArticle({ id: 'n2', isBreaking: true, topScore: 60, minutesAgo: 40 }),
    makeArticle({ id: 'n3', isBreaking: false, topScore: 95, minutesAgo: 30 }),
    makeArticle({ id: 'n4', isBreaking: true, topScore: 90, minutesAgo: 25 }),
    makeArticle({ id: 'n5', isBreaking: false, topScore: 75, minutesAgo: 5 }),
  ];
  const pick = makePick({ id: 'm1', matchState: 'pre' });

  const data = buildDynamicIslandData({
    articles,
    picks: [pick],
    analyticsMap: {},
    lang: 'pl',
  });

  assert.equal(data.topStories.length, 4);
  // Breaking stories sorted by highest topScore first
  assert.equal(data.topStories[0].id, 'n4');
  assert.equal(data.topStories[1].id, 'n2');
  assert.equal(data.topStories[2].id, 'n3');
  assert.ok(data.topValuePick);
  assert.equal(data.topValuePick.pick.id, 'm1');
});

test('buildLivePulseTimeline merges news, transfers, and matches chronologically with live matches pinned first', () => {
  const nowMs = new Date('2026-12-18T18:00:00.000Z').getTime();
  const liveMatch = makePick({
    id: 'm-live',
    matchState: 'in',
    liveClock: "54'",
    homeScore: '1',
    awayScore: '0',
    kickoffIso: '2026-12-18T17:00:00.000Z',
  });
  const eveningMatch = makePick({
    id: 'm-eve',
    matchState: 'pre',
    kickoffIso: '2026-12-18T20:00:00.000Z',
  });
  const news = makeArticle({ id: 'art-fresh', minutesAgo: 12 });
  const staleNews = makeArticle({ id: 'art-old', minutesAgo: 3000 });
  const transfer = makeTransfer({ id: 'tr-hot', status: 'confirmed' });

  const timeline = buildLivePulseTimeline({
    articles: [staleNews, news],
    transfers: [transfer],
    picks: [eveningMatch, liveMatch],
    lang: 'pl',
    nowMs,
  });

  assert.equal(timeline[0].kind, 'match');
  assert.equal(timeline[0].isLive, true);
  assert.equal(timeline[0].timeLabel, "54'");
  assert.ok(timeline.some((e) => e.kind === 'news' && e.article?.id === 'art-fresh'));
  assert.ok(!timeline.some((e) => e.article?.id === 'art-old'));
  assert.ok(timeline.some((e) => e.kind === 'transfer' && e.categoryLabel === 'Here We Go'));
  assert.ok(timeline.some((e) => e.kind === 'match' && e.pick?.id === 'm-eve'));
});
