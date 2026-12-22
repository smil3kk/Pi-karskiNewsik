import test from 'node:test';
import assert from 'node:assert/strict';
import type { MatchPick, NewsArticle, TransferRumor } from '../types/portal';
import {
  articleMatchesTrendingTopic,
  extractTrendingTopics,
  formatHitCountdownClock,
  isOptaArticle,
  selectTodayHitMatch,
} from './homeWidgets';

function makeArticle(overrides: Partial<NewsArticle> & { id: string; titleEn: string; titlePl?: string }): NewsArticle {
  return {
    id: overrides.id,
    leagueId: overrides.leagueId ?? 'la-liga',
    clubIds: overrides.clubIds ?? [],
    keywords: overrides.keywords ?? [],
    imageAlt: { pl: overrides.titlePl ?? overrides.titleEn, en: overrides.titleEn },
    publishedAgo: { pl: '15 min temu', en: '15m ago' },
    minutesAgo: overrides.minutesAgo ?? 15,
    title: { pl: overrides.titlePl ?? overrides.titleEn, en: overrides.titleEn },
    titlePl: overrides.titlePl,
    highlightWord: { pl: '', en: '' },
    teaser: { pl: overrides.teaser?.pl ?? '', en: overrides.teaser?.en ?? '' },
    summary: { pl: '', en: '' },
    takeaways: { pl: [], en: [] },
    sourceName: overrides.sourceName ?? 'BBC Sport',
    sourceUrl: overrides.sourceUrl ?? `https://example.com/${overrides.id}`,
    sourceBadge: overrides.sourceBadge,
  };
}

function makeTransfer(overrides: Partial<TransferRumor> & { id: string; playerName: string }): TransferRumor {
  return {
    id: overrides.id,
    playerName: overrides.playerName,
    position: 'FW',
    status: 'rumor',
    fromClubId: overrides.fromClubId ?? 'bayern',
    toClubId: overrides.toClubId ?? 'real-madrid',
    fee: { pl: '€60M', en: '€60M' },
    reliability: 8,
    sourceNote: { pl: overrides.sourceNote?.pl ?? '', en: overrides.sourceNote?.en ?? '' },
    sourceName: 'Transfery.info',
    updatedAgo: { pl: '10 min temu', en: '10m ago' },
    keywords: [],
    titlePl: overrides.titlePl,
    headline: overrides.headline,
  };
}

function makeMatch(overrides: Partial<MatchPick> & { id: string }): MatchPick {
  return {
    id: overrides.id,
    leagueId: overrides.leagueId ?? 'premier-league',
    homeClubId: overrides.homeClubId ?? 'arsenal',
    awayClubId: overrides.awayClubId ?? 'chelsea',
    homeTeamName: overrides.homeTeamName ?? 'Arsenal',
    awayTeamName: overrides.awayTeamName ?? 'Chelsea',
    matchState: overrides.matchState ?? 'pre',
    liveClock: overrides.liveClock,
    kickoff: { pl: '20:45', en: '20:45' },
    kickoffIso: overrides.kickoffIso,
    dateKey: overrides.dateKey,
    isMarquee: overrides.isMarquee,
    homeForm: ['W', 'W', 'D', 'W', 'W'],
    awayForm: ['W', 'D', 'L', 'W', 'W'],
    probabilities: { home: 48, draw: 26, away: 26 },
    odds: { home: '1.95', draw: '3.40', away: '3.80', over25: '1.80' },
    keyStats: { pl: [], en: [] },
    recommendedPick: { pl: '1', en: '1' },
    confidence: 4,
    rationale: { pl: '', en: '' },
    isTopPick: false,
  };
}

test('extractTrendingTopics counts clubs & star players across news and transfers and filters articles cleanly', () => {
  const articles: NewsArticle[] = [
    makeArticle({
      id: 'a1',
      titlePl: 'Real Madryt szykuje ofertę — Mbappé liderem w Madrycie',
      titleEn: 'Real Madrid prepare bid as Mbappe shines for Real Madrid',
      clubIds: ['real-madrid'],
    }),
    makeArticle({
      id: 'a2',
      titlePl: 'Real Madryt przed kluczowym starciem z Barceloną',
      titleEn: 'Real Madrid ahead of crucial Barcelona clash',
      clubIds: ['real-madrid', 'barcelona'],
    }),
    makeArticle({
      id: 'a3',
      titlePl: 'Barcelona liczy na Lewandowskiego w Lidze Mistrzów',
      titleEn: 'Barcelona count on Lewandowski in Champions League',
      clubIds: ['barcelona'],
    }),
    makeArticle({
      id: 'a4',
      titlePl: 'Bayern Monachium negocjuje nowy kontrakt dla Musiali',
      titleEn: 'Bayern Munich negotiate new contract for Musiala',
      clubIds: ['bayern'],
    }),
    makeArticle({
      id: 'a5',
      titlePl: 'Lewandowski z kolejnym rekordem strzeleckim w Barcelonie',
      titleEn: 'Lewandowski breaks another scoring record at Barcelona',
      clubIds: ['barcelona'],
    }),
  ];

  const transfers: TransferRumor[] = [
    makeTransfer({
      id: 't1',
      playerName: 'Florian Wirtz',
      fromClubId: 'leverkusen',
      toClubId: 'real-madrid',
      titlePl: 'Real Madryt rozmawia w sprawie Wirtza z Bayernem w tle',
    }),
    makeTransfer({
      id: 't2',
      playerName: 'Jamal Musiala',
      fromClubId: 'bayern',
      toClubId: 'real-madrid',
      titlePl: 'Real Madryt i Bayern w wyścigu o Musialę',
    }),
  ];

  const topics = extractTrendingTopics(articles, transfers, 'pl', 8);
  assert.ok(topics.length >= 4);
  // Real Madryt appears in 2 articles + 2 transfers = 4 (double mention in a1 counts once!)
  const realTopic = topics.find((t) => t.id === 'club:real-madrid');
  assert.ok(realTopic);
  assert.equal(realTopic.label, 'Real Madryt');
  assert.equal(realTopic.count, 4);

  const barcaTopic = topics.find((t) => t.id === 'club:barcelona');
  assert.ok(barcaTopic);
  assert.equal(barcaTopic.count, 3);

  const lewyTopic = topics.find((t) => t.id === 'player:lewandowski');
  assert.ok(lewyTopic);
  assert.equal(lewyTopic.count, 2);

  // Clicking Lewandowski chip filters accurately to only the 2 Lewandowski articles
  const lewyMatches = articles.filter((a) => articleMatchesTrendingTopic(a, lewyTopic));
  assert.deepEqual(
    lewyMatches.map((a) => a.id),
    ['a3', 'a5']
  );

  // Clicking Real Madryt chip filters accurately to a1 & a2
  const realMatches = articles.filter((a) => articleMatchesTrendingTopic(a, realTopic));
  assert.deepEqual(
    realMatches.map((a) => a.id),
    ['a1', 'a2']
  );
});

test('selectTodayHitMatch prioritizes followed clubs, live matches, and UCL strictly among today matches', () => {
  const nowMs = Date.parse('2026-12-21T16:00:00Z'); // 17:00 Warsaw (2026-12-21)

  const finishedToday = makeMatch({
    id: 'm-finished',
    leagueId: 'ucl',
    homeClubId: 'real-madrid',
    awayClubId: 'barcelona',
    matchState: 'post',
    dateKey: '2026-12-21',
    kickoffIso: '2026-12-21T13:00:00Z',
  });

  const tomorrowUcl = makeMatch({
    id: 'm-tomorrow',
    leagueId: 'ucl',
    homeClubId: 'real-madrid',
    awayClubId: 'bayern',
    matchState: 'pre',
    dateKey: '2026-12-22',
    kickoffIso: '2026-12-22T20:00:00Z',
  });

  // When only finished or tomorrow matches exist, pill must hide gracefully (return null)
  assert.equal(selectTodayHitMatch([finishedToday, tomorrowUcl], ['real-madrid'], nowMs), null);

  const todayPremierSmall = makeMatch({
    id: 'm-pl-small',
    leagueId: 'premier-league',
    homeClubId: 'fulham',
    awayClubId: 'everton',
    homeTeamName: 'Fulham',
    awayTeamName: 'Everton',
    matchState: 'pre',
    dateKey: '2026-12-21',
    kickoffIso: '2026-12-21T19:00:00Z',
  });

  const todayUclBig = makeMatch({
    id: 'm-ucl-big',
    leagueId: 'ucl',
    homeClubId: 'bayern',
    awayClubId: 'inter',
    homeTeamName: 'Bayern Munich',
    awayTeamName: 'Inter Milan',
    matchState: 'pre',
    dateKey: '2026-12-21',
    kickoffIso: '2026-12-21T20:00:00Z',
    isMarquee: true,
  });

  const todayFollowed = makeMatch({
    id: 'm-followed',
    leagueId: 'ekstraklasa',
    homeClubId: 'lech',
    awayClubId: 'legia',
    homeTeamName: 'Lech Poznań',
    awayTeamName: 'Legia Warszawa',
    matchState: 'pre',
    dateKey: '2026-12-21',
    kickoffIso: '2026-12-21T18:30:00Z',
  });

  // Without followed clubs, UCL marquee wins over smaller PL match
  const pickWithoutFollow = selectTodayHitMatch(
    [todayPremierSmall, todayUclBig, todayFollowed],
    [],
    nowMs
  );
  assert.equal(pickWithoutFollow?.id, 'm-ucl-big');

  // With Lech followed, followed club match wins!
  const pickWithFollow = selectTodayHitMatch(
    [todayPremierSmall, todayUclBig, todayFollowed],
    ['lech'],
    nowMs
  );
  assert.equal(pickWithFollow?.id, 'm-followed');

  // Live match gets boosted ahead of non-followed upcoming match
  const liveMatch = makeMatch({
    id: 'm-live',
    leagueId: 'la-liga',
    homeClubId: 'barcelona',
    awayClubId: 'atletico',
    matchState: 'in',
    liveClock: "67'",
    dateKey: '2026-12-21',
    kickoffIso: '2026-12-21T15:00:00Z',
  });

  const pickLive = selectTodayHitMatch([todayUclBig, liveMatch], [], nowMs);
  assert.equal(pickLive?.id, 'm-live');
});

test('formatHitCountdownClock renders crisp HH:MM:SS tabular countdown and pulsing LIVE minute', () => {
  const nowMs = Date.parse('2026-12-21T18:00:00Z');
  const upcoming = makeMatch({
    id: 'm-up',
    matchState: 'pre',
    kickoffIso: '2026-12-21T20:14:35Z', // exactly 02:14:35 ahead
  });

  const plClock = formatHitCountdownClock(upcoming, nowMs, 'pl');
  assert.equal(plClock.mode, 'countdown');
  assert.equal(plClock.prefix, 'Hit za');
  assert.equal(plClock.clockText, '02:14:35');

  const live = makeMatch({
    id: 'm-live',
    matchState: 'in',
    liveClock: "67'",
  });
  const liveClock = formatHitCountdownClock(live, nowMs, 'pl');
  assert.equal(liveClock.mode, 'live');
  assert.equal(liveClock.prefix, 'NA ŻYWO');
  assert.equal(liveClock.clockText, "67'");
});

test('isOptaArticle recognizes Opta Analyst feeds for gold OPTA badge', () => {
  assert.equal(
    isOptaArticle({
      sourceBadge: 'OPTA',
      sourceName: 'Opta Analyst',
      sourceUrl: 'https://theanalyst.com/2026/12/xG-report',
    }),
    true
  );
  assert.equal(
    isOptaArticle({
      sourceName: 'BBC Sport',
      sourceUrl: 'https://www.bbc.co.uk/sport/football/123',
    }),
    false
  );
});
