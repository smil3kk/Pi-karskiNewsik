import assert from 'node:assert/strict';
import test from 'node:test';
import { CLUBS, CLUBS_BY_ID } from '../data/catalog.ts';
import type { MatchPick, NewsArticle, TransferRumor } from '../types/portal.ts';
import {
  extractJsonFromModelText,
  normalizeLiveFootballPayload,
  normalizeProbabilities,
} from './liveDataParser.ts';
import {
  addUniqueKeyword,
  buildPersonalizedFeed,
  buildStudioCopy,
  filterClubs,
  filterNewsArticles,
  filterTransfers,
  formatTikTokScriptForCopy,
  getReliabilityTone,
  normalizeKeyword,
} from './portalLogic.ts';
import { resolveClubDisplay, resolveClubId } from './clubResolver.ts';

const SAMPLE_ARTICLES: NewsArticle[] = [
  {
    id: 'art-1',
    leagueId: 'la-liga',
    clubIds: ['barcelona'],
    keywords: ['Barcelona', 'Lewandowski'],
    isHero: true,
    isBreaking: true,
    imageAlt: { pl: 'Alt PL', en: 'Alt EN' },
    publishedAgo: { pl: '15 min temu', en: '15m ago' },
    minutesAgo: 15,
    title: { pl: 'BARCELONA WYGRYWA HIT', en: 'BARCELONA WIN BIG CLASH' },
    highlightWord: { pl: 'WYGRYWA', en: 'WIN' },
    teaser: { pl: 'Krótki opis PL', en: 'Short teaser EN' },
    summary: { pl: 'Podsumowanie PL', en: 'Summary EN' },
    takeaways: { pl: ['Wniosek 1'], en: ['Takeaway 1'] },
    sourceName: 'Live Source',
    sourceUrl: 'https://example.com/barca',
  },
  {
    id: 'art-2',
    leagueId: 'premier-league',
    clubIds: ['arsenal'],
    keywords: ['Arsenal', 'Saka'],
    imageAlt: { pl: 'Alt 2 PL', en: 'Alt 2 EN' },
    publishedAgo: { pl: '40 min temu', en: '40m ago' },
    minutesAgo: 40,
    title: { pl: 'ARSENAL LIDEREM', en: 'ARSENAL GO TOP' },
    highlightWord: { pl: 'LIDEREM', en: 'TOP' },
    teaser: { pl: 'Saka prowadzi Kanonierów', en: 'Saka leads the Gunners' },
    summary: { pl: 'Podsumowanie 2 PL', en: 'Summary 2 EN' },
    takeaways: { pl: ['Wniosek 2'], en: ['Takeaway 2'] },
    sourceName: 'Live Source 2',
    sourceUrl: 'https://example.com/arsenal',
  },
];

const SAMPLE_TRANSFERS: TransferRumor[] = [
  {
    id: 'tr-1',
    playerName: 'Florian Wirtz',
    position: 'CAM',
    age: 22,
    status: 'confirmed',
    fromClubId: 'Bayer Leverkusen',
    toClubId: 'bayern',
    fromClub: 'Bayer Leverkusen',
    toClub: 'FC Bayern Munich',
    fee: { pl: '€110M', en: '€110M' },
    reliability: 9,
    sourceNote: { pl: 'Porozumienie osiągnięte.', en: 'Agreement reached.' },
    sourceName: 'Kicker',
    updatedAgo: { pl: '1 godz. temu', en: '1h ago' },
    keywords: ['Wirtz', 'Bayern'],
  },
  {
    id: 'tr-2',
    playerName: 'Jonathan David',
    position: 'ST',
    age: 25,
    status: 'rumor',
    fromClubId: 'Lille',
    toClubId: 'inter',
    fromClub: 'Lille',
    toClub: 'Inter Milan',
    fee: { pl: 'Wolny transfer', en: 'Free transfer' },
    reliability: 6,
    sourceNote: { pl: 'Wstępne rozmowy.', en: 'Initial talks.' },
    sourceName: 'Gazzetta',
    updatedAgo: { pl: '3 godz. temu', en: '3h ago' },
    keywords: ['David', 'Inter'],
  },
];

const SAMPLE_PICK: MatchPick = {
  id: 'pick-1',
  leagueId: 'ucl',
  homeClubId: 'bayern',
  awayClubId: 'arsenal',
  kickoff: { pl: 'Wtorek, 21:00', en: 'Tuesday, 21:00 CET' },
  homeForm: ['W', 'W', 'D', 'W', 'W'],
  awayForm: ['W', 'D', 'W', 'L', 'W'],
  probabilities: { home: 48, draw: 25, away: 27 },
  odds: { home: '2.05', draw: '3.55', away: '3.60', over25: '1.75' },
  keyStats: { pl: ['2.4 xG u siebie'], en: ['2.4 home xG'] },
  recommendedPick: { pl: 'Obie drużyny strzelą (BTTS)', en: 'Both Teams To Score' },
  confidence: 4,
  rationale: { pl: 'Wysokie tempo obu ekip.', en: 'High attacking tempo from both sides.' },
  isTopPick: true,
  isPickOfDay: true,
};

test('filterNewsArticles filters by league and strictly matches followed clubs/keywords on title or primary club (blocking roundups)', () => {
  const onlyLaLiga = filterNewsArticles(SAMPLE_ARTICLES, 'la-liga', false, [], []);
  assert.equal(onlyLaLiga.length, 1);
  assert.equal(onlyLaLiga[0].id, 'art-1');

  const onlyFollowed = filterNewsArticles(SAMPLE_ARTICLES, 'all', true, ['arsenal'], []);
  assert.equal(onlyFollowed.length, 1);
  assert.equal(onlyFollowed[0].id, 'art-2');

  const byKeyword = filterNewsArticles(SAMPLE_ARTICLES, 'all', true, [], ['Lewandowski']);
  assert.equal(byKeyword.length, 1);
  assert.equal(byKeyword[0].id, 'art-1');

  const extra: NewsArticle[] = [
    ...SAMPLE_ARTICLES,
    {
      ...SAMPLE_ARTICLES[0],
      id: 'art-roundup',
      leagueId: 'ucl',
      clubIds: [],
      keywords: ['Leverkusen'],
      title: {
        pl: 'Piłka nożna w Europie: Leverkusen wygrywa thriller',
        en: 'European football: Leverkusen edge thriller',
      },
      teaser: {
        pl: 'W innym meczu FC Barcelona zdobyła trzy punkty.',
        en: 'Elsewhere FC Barcelona claimed three points.',
      },
    },
    {
      ...SAMPLE_ARTICLES[1],
      id: 'art-secondary-only',
      leagueId: 'premier-league',
      clubIds: ['man-city', 'arsenal'],
      keywords: ['Manchester City'],
      title: {
        pl: 'Dublet Haalanda daje City zwycięstwo',
        en: 'Haaland double lifts Man City',
      },
      teaser: {
        pl: 'Arsenal traci punkty w wyścigu o tytuł.',
        en: 'Arsenal lose ground in title race.',
      },
    },
  ];

  // Following Barcelona MUST NOT match the European roundup whose teaser mentions Barcelona
  const barcaOnly = filterNewsArticles(extra, 'all', true, ['barcelona'], []);
  assert.deepEqual(
    barcaOnly.map((a) => a.id),
    ['art-1']
  );

  // Following Arsenal MUST NOT match the Haaland/Man City headline where Arsenal is only clubIds[1] & teaser
  const arsenalOnly = filterNewsArticles(extra, 'all', true, ['arsenal'], []);
  assert.deepEqual(
    arsenalOnly.map((a) => a.id),
    ['art-2']
  );

  // Following Man City MATCHES Haaland headline via primary club & star-player title alias
  const cityOnly = filterNewsArticles(extra, 'all', true, ['man-city'], []);
  assert.deepEqual(
    cityOnly.map((a) => a.id),
    ['art-secondary-only']
  );
});

test('filterTransfers handles confirmed (9-10), reliable (7+), journalist radar, and favorite clubs', () => {
  const confirmed = filterTransfers(SAMPLE_TRANSFERS, 'confirmed', false);
  assert.equal(confirmed.length, 1);
  assert.equal(confirmed[0].id, 'tr-1');

  const reliableFlag = filterTransfers(SAMPLE_TRANSFERS, 'all', true);
  assert.equal(reliableFlag.length, 1);
  assert.equal(reliableFlag[0].reliability, 9);

  const reliableFilter = filterTransfers(SAMPLE_TRANSFERS, 'reliable', false);
  assert.equal(reliableFilter.length, 1);
  assert.equal(reliableFilter[0].id, 'tr-1');

  const withJournalist: TransferRumor[] = [
    ...SAMPLE_TRANSFERS,
    {
      ...SAMPLE_TRANSFERS[1],
      id: 'tr-3',
      reliability: 8,
      reliabilityTier: 'reliable',
      isJournalistRadar: true,
      matchedJournalists: ['Fabrizio Romano'],
      mentionedClubs: [
        {
          id: 'arsenal',
          name: 'Arsenal',
          shortName: 'ARS',
          primaryColor: '#EF0107',
          secondaryColor: '#FFFFFF',
        },
      ],
    },
  ];

  const journalistOnly = filterTransfers(withJournalist, 'journalists', false);
  assert.equal(journalistOnly.length, 1);
  assert.equal(journalistOnly[0].id, 'tr-3');

  const favByMentioned = filterTransfers(
    withJournalist,
    'all',
    false,
    true,
    ['arsenal'],
    CLUBS_BY_ID
  );
  assert.equal(favByMentioned.length, 1);
  assert.equal(favByMentioned[0].id, 'tr-3');

  const favOnly = filterTransfers(
    SAMPLE_TRANSFERS,
    'all',
    false,
    true,
    ['bayern'],
    CLUBS_BY_ID
  );
  assert.equal(favOnly.length, 1);
  assert.equal(favOnly[0].id, 'tr-1');
});

test('clubResolver resolves known aliases and synthesizes display clubs for external teams', () => {
  assert.equal(resolveClubId('Bayern Monachium'), 'bayern');
  assert.equal(resolveClubId('Real Madryt'), 'real-madrid');
  assert.equal(resolveClubId('Sporting CP'), 'sporting');
  assert.equal(resolveClubId('Reprezentacja Polski'), 'poland');

  const external = resolveClubDisplay('club-brugge', 'Club Brugge', CLUBS_BY_ID, 'pl');
  assert.equal(external.name, 'Club Brugge');
  assert.equal(external.shortName, 'CB');

  const freeAgentPl = resolveClubDisplay('free-agent', 'Free Agent', CLUBS_BY_ID, 'pl');
  assert.equal(freeAgentPl.name, 'Wolny zawodnik');
  assert.equal(freeAgentPl.shortName, 'WZ');
});

test('keyword normalization, 80+ team directory filtering, and personalized feed matching work cleanly', () => {
  assert.equal(normalizeKeyword('  '), null);
  assert.equal(normalizeKeyword('a'), null);
  assert.equal(normalizeKeyword('  Yamal  '), 'Yamal');

  const next = addUniqueKeyword(['Yamal'], 'yamal');
  assert.equal(next.length, 1);

  assert.ok(CLUBS.length >= 80);
  assert.equal(filterClubs(CLUBS, '', 'ekstraklasa').length, 18);
  assert.equal(filterClubs(CLUBS, '', 'national-teams').length, 10);

  const clubsMatched = filterClubs(CLUBS, 'Lech Poznań', 'all');
  assert.equal(clubsMatched.length, 1);
  assert.equal(clubsMatched[0].id, 'lech');

  const lechPrefix = filterClubs(CLUBS, 'Lech', 'all');
  assert.equal(lechPrefix.length, 2);

  // Diacritic-insensitive Polish search
  const lodzMatch = filterClubs(CLUBS, 'Lodz', 'ekstraklasa');
  assert.equal(lodzMatch.length, 1);
  assert.equal(lodzMatch[0].id, 'widzew');

  const polandMatch = filterClubs(CLUBS, 'Polska', 'national-teams');
  assert.equal(polandMatch.length, 1);
  assert.equal(polandMatch[0].id, 'poland');

  const feed = buildPersonalizedFeed(
    SAMPLE_ARTICLES,
    SAMPLE_TRANSFERS,
    CLUBS_BY_ID,
    ['bayern'],
    ['Lewandowski']
  );
  assert.equal(feed.length, 2);
});

test('studio copy generation respects PL and EN languages with compliance disclaimer', () => {
  assert.equal(getReliabilityTone(9), 'high');
  assert.equal(getReliabilityTone(6), 'medium');
  assert.equal(getReliabilityTone(3), 'low');

  const pickCopyPl = buildStudioCopy({ type: 'pick', data: SAMPLE_PICK }, 'pl', CLUBS_BY_ID);
  assert.ok(pickCopyPl.igCaption.includes('18+'));
  const formatted = formatTikTokScriptForCopy(pickCopyPl.tiktokScript);
  assert.ok(formatted.includes('[HOOK 0–3s]'));
  assert.ok(formatted.includes('[ENGAGEMENT CTA 12–15s]'));
});

test('liveDataParser extracts fenced JSON and normalizes Gemini live payloads cleanly', () => {
  const fenced = '```json\n{"articles":[{"leagueId":"Premier League","clubNames":["Arsenal"],"titlePl":"ARSENAL WYGRYWA","titleEn":"ARSENAL WIN","teaserPl":"Opis","teaserEn":"Teaser"}],"transfers":[{"playerName":"Test Player","fromClub":"Chelsea","toClub":"Real Madrid","status":"rumor","reliability":14}],"picks":[{"leagueId":"ucl","homeTeam":"FC Barcelona","awayTeam":"Inter Milan","probHome":60,"probDraw":30,"probAway":30,"recommendedPickPl":"Powyżej 2.5 gola","recommendedPickEn":"Over 2.5 Goals","confidence":8}]}\n```';

  const parsed = extractJsonFromModelText(fenced);
  const normalized = normalizeLiveFootballPayload(
    parsed,
    [{ title: 'BBC Sport', url: 'https://www.bbc.com/sport/football' }],
    '2026-12-17T12:00:00.000Z'
  );

  assert.equal(normalized.articles.length, 1);
  assert.equal(normalized.articles[0].leagueId, 'premier-league');
  assert.ok(normalized.articles[0].clubIds.includes('arsenal'));
  assert.equal(normalized.articles[0].sourceUrl, 'https://www.bbc.com/sport/football');

  assert.equal(normalized.transfers.length, 1);
  assert.equal(normalized.transfers[0].reliability, 10);
  assert.equal(normalized.transfers[0].toClubId, 'real-madrid');

  assert.equal(normalized.picks.length, 1);
  const probs = normalized.picks[0].probabilities;
  assert.equal(probs.home + probs.draw + probs.away, 100);
  assert.equal(normalized.picks[0].confidence, 5);
  assert.equal(normalized.picks[0].homeClubId, 'barcelona');
  assert.equal(normalized.picks[0].awayClubId, 'inter');

  const normProb = normalizeProbabilities(1, 1, 1);
  assert.equal(normProb.home + normProb.draw + normProb.away, 100);
});
