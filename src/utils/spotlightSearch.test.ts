import test from 'node:test';
import assert from 'node:assert/strict';
import { CLUBS_BY_ID, LEAGUES_BY_ID } from '../data/catalog.ts';
import type { MatchPick, NewsArticle, TransferRumor } from '../types/portal.ts';
import {
  addBlacklistWord,
  applyBlacklistToNews,
  applyBlacklistToTransfers,
  DEFAULT_BLACKLIST_KEYWORDS,
  isTextBlacklisted,
  matchMatchesFavoriteClubs,
  readBlacklistKeywords,
  removeBlacklistWord,
  searchPortalSpotlight,
  writeBlacklistKeywords,
} from './spotlightSearch.ts';

const SAMPLE_NEWS: NewsArticle[] = [
  {
    id: 'n-bayern',
    leagueId: 'bundesliga',
    clubIds: ['bayern'],
    keywords: ['Bayern', 'Musiala'],
    isHero: true,
    imageAlt: { pl: 'Bayern', en: 'Bayern' },
    publishedAgo: { pl: '10 min temu', en: '10m ago' },
    minutesAgo: 10,
    title: {
      pl: 'Bayern Monachium rozbija rywali w Bundeslidze',
      en: 'Bayern Munich cruise in Bundesliga clash',
    },
    highlightWord: { pl: 'Bayern', en: 'Bayern' },
    teaser: { pl: 'Świetny występ Musiali', en: 'Brilliant Musiala display' },
    summary: { pl: 'Pełny opis spotkania Bayernu.', en: 'Full Bayern match report.' },
    takeaways: { pl: ['Fakt 1'], en: ['Fact 1'] },
    sourceName: 'BBC Sport',
    sourceUrl: 'https://www.bbc.com/sport/football/bayern',
  },
  {
    id: 'n-lech',
    leagueId: 'ekstraklasa',
    clubIds: ['lech'],
    keywords: ['Lech', 'Ekstraklasa'],
    imageAlt: { pl: 'Lech', en: 'Lech' },
    publishedAgo: { pl: '30 min temu', en: '30m ago' },
    minutesAgo: 30,
    title: {
      pl: 'Lech Poznań wygrywa przy Bułgarskiej',
      en: 'Lech Poznan win at home',
    },
    highlightWord: { pl: 'Lech', en: 'Lech' },
    teaser: { pl: 'Pewne trzy punkty w Ekstraklasie', en: 'Three points in Ekstraklasa' },
    summary: { pl: 'Relacja z Poznania.', en: 'Report from Poznan.' },
    takeaways: { pl: ['Fakt 1'], en: ['Fact 1'] },
    sourceName: 'Meczyki.pl',
    sourceUrl: 'https://www.meczyki.pl/lech',
  },
  {
    id: 'n-darts',
    leagueId: 'premier-league',
    clubIds: [],
    keywords: ['Darts'],
    imageAlt: { pl: 'Darts', en: 'Darts' },
    publishedAgo: { pl: '50 min temu', en: '50m ago' },
    minutesAgo: 50,
    title: {
      pl: 'Sensacja w turnieju darts na wyspach',
      en: 'Big darts upset in London',
    },
    highlightWord: { pl: 'darts', en: 'darts' },
    teaser: { pl: 'Niespodziewany wynik w darcie', en: 'Unexpected darts result' },
    summary: { pl: 'Turniej darts.', en: 'Darts event.' },
    takeaways: { pl: ['Fakt'], en: ['Fact'] },
    sourceName: 'Portal',
    sourceUrl: 'https://example.com/darts',
  },
];

const SAMPLE_TRANSFERS: TransferRumor[] = [
  {
    id: 't-lewy',
    playerName: 'Robert Lewandowski',
    headline: {
      pl: 'Lewandowski i Barcelona przedłużają rozmowy o kontrakcie',
      en: 'Lewandowski and Barcelona extend contract talks',
    },
    position: 'ST',
    status: 'rumor',
    fromClubId: 'barcelona',
    toClubId: 'bayern',
    fromClub: 'FC Barcelona',
    toClub: 'FC Bayern Munich',
    mentionedClubs: [
      {
        id: 'barcelona',
        name: 'FC Barcelona',
        shortName: 'BAR',
        primaryColor: '#A50044',
        secondaryColor: '#004D98',
      },
    ],
    fee: { pl: 'Kontrakt', en: 'Contract' },
    reliability: 8,
    sourceNote: {
      pl: 'Rozmowy w sprawie przyszłości Roberta Lewandowskiego.',
      en: 'Talks over Robert Lewandowski future.',
    },
    sourceName: 'Meczyki.pl',
    updatedAgo: { pl: '1 godz. temu', en: '1h ago' },
    keywords: ['Lewandowski', 'Barcelona'],
  },
  {
    id: 't-f1',
    playerName: 'F1 crossover rumor',
    headline: {
      pl: 'Sponsor F1 wchodzi do klubu piłkarskiego',
      en: 'F1 sponsor enters football club',
    },
    position: 'RUMOR',
    status: 'rumor',
    fromClubId: 'arsenal',
    toClubId: 'chelsea',
    fromClub: 'Arsenal',
    toClub: 'Chelsea',
    fee: { pl: 'Umowa', en: 'Deal' },
    reliability: 5,
    sourceNote: { pl: 'Nowy sponsor ze świata F1.', en: 'New sponsor from F1 world.' },
    sourceName: 'Portal',
    updatedAgo: { pl: '2 godz. temu', en: '2h ago' },
    keywords: ['F1'],
  },
];

const SAMPLE_PICKS: MatchPick[] = [
  {
    id: 'm-bayern-real',
    leagueId: 'ucl',
    homeClubId: 'bayern',
    awayClubId: 'real-madrid',
    homeTeamName: 'FC Bayern Munich',
    awayTeamName: 'Real Madrid',
    kickoff: { pl: 'Wtorek, 21:00', en: 'Tuesday, 21:00' },
    matchState: 'pre',
    venue: 'Allianz Arena',
    homeForm: ['W', 'W', 'W', 'D', 'W'],
    awayForm: ['W', 'W', 'D', 'W', 'W'],
    probabilities: { home: 44, draw: 26, away: 30 },
    odds: { home: '2.10', draw: '3.50', away: '3.20', over25: '1.70' },
    keyStats: { pl: ['Hit LM'], en: ['UCL clash'] },
    recommendedPick: { pl: 'Powyżej 2.5', en: 'Over 2.5' },
    confidence: 4,
    rationale: { pl: 'Hit wieczoru.', en: 'Big clash.' },
    isTopPick: true,
    isMarquee: true,
  },
  {
    id: 'm-lech-legia',
    leagueId: 'ekstraklasa',
    homeClubId: 'lech',
    awayClubId: 'legia',
    homeTeamName: 'Lech Poznań',
    awayTeamName: 'Legia Warszawa',
    kickoff: { pl: 'Niedziela, 17:30', en: 'Sunday, 17:30' },
    matchState: 'pre',
    venue: 'Enea Stadion',
    homeForm: ['W', 'D', 'W', 'W', 'L'],
    awayForm: ['W', 'W', 'L', 'D', 'W'],
    probabilities: { home: 46, draw: 28, away: 26 },
    odds: { home: '2.05', draw: '3.40', away: '3.50', over25: '1.85' },
    keyStats: { pl: ['Klasyk'], en: ['Classic'] },
    recommendedPick: { pl: 'BTTS', en: 'BTTS' },
    confidence: 4,
    rationale: { pl: 'Klasyk Ekstraklasy.', en: 'Ekstraklasa classic.' },
    isTopPick: false,
  },
];

test('searchPortalSpotlight instantly searches News, Transfers, and Matches with diacritic folding', () => {
  const bayernRes = searchPortalSpotlight({
    query: 'Bayern',
    articles: SAMPLE_NEWS,
    transfers: SAMPLE_TRANSFERS,
    picks: SAMPLE_PICKS,
    clubsById: CLUBS_BY_ID,
    leaguesById: LEAGUES_BY_ID,
    lang: 'pl',
  });
  assert.equal(bayernRes.news.length, 1);
  assert.equal(bayernRes.transfers.length, 1);
  assert.equal(bayernRes.matches.length, 1);
  assert.equal(bayernRes.totalCount, 3);

  // Diacritic-insensitive search ("Poznan" finds "Lech Poznań" across news & matches)
  const poznanRes = searchPortalSpotlight({
    query: 'Poznan',
    articles: SAMPLE_NEWS,
    transfers: SAMPLE_TRANSFERS,
    picks: SAMPLE_PICKS,
    clubsById: CLUBS_BY_ID,
    leaguesById: LEAGUES_BY_ID,
    lang: 'pl',
  });
  assert.equal(poznanRes.news.length, 1);
  assert.equal(poznanRes.matches.length, 1);

  // Player query ("Lewandowski") finds transfer immediately
  const lewyRes = searchPortalSpotlight({
    query: 'Lewandowski',
    articles: SAMPLE_NEWS,
    transfers: SAMPLE_TRANSFERS,
    picks: SAMPLE_PICKS,
    clubsById: CLUBS_BY_ID,
    leaguesById: LEAGUES_BY_ID,
    lang: 'pl',
  });
  assert.equal(lewyRes.transfers.length, 1);
  assert.equal(lewyRes.transfers[0].id, 't-lewy');

  // Empty query returns empty results cleanly
  const empty = searchPortalSpotlight({
    query: '   ',
    articles: SAMPLE_NEWS,
    transfers: SAMPLE_TRANSFERS,
    picks: SAMPLE_PICKS,
    clubsById: CLUBS_BY_ID,
    leaguesById: LEAGUES_BY_ID,
    lang: 'pl',
  });
  assert.equal(empty.totalCount, 0);
});

test('custom blacklist filters news & transfers accurately without short-token false positives and persists cleanly', () => {
  assert.deepEqual(DEFAULT_BLACKLIST_KEYWORDS, ['dart', 'f1', 'tenis']);

  // Short word "f1" matches standalone "F1" but NOT "f15" or "sf10"
  assert.equal(isTextBlacklisted(['Sponsor F1 wchodzi do futbolu'], ['f1']), true);
  assert.equal(isTextBlacklisted(['Model SF10 zaprezentowany'], ['f1']), false);

  // "dart" catches "darts", "tenis" catches "tenisowy"
  assert.equal(isTextBlacklisted(['Turniej darts w Londynie'], ['dart']), true);
  assert.equal(isTextBlacklisted(['Mecz tenisowy w Paryżu'], ['tenis']), true);
  assert.equal(isTextBlacklisted(['Bayern rozbija rywali'], DEFAULT_BLACKLIST_KEYWORDS), false);

  const newsFiltered = applyBlacklistToNews(SAMPLE_NEWS, DEFAULT_BLACKLIST_KEYWORDS);
  assert.equal(newsFiltered.visible.length, 2);
  assert.equal(newsFiltered.hiddenCount, 1);

  const transfersFiltered = applyBlacklistToTransfers(
    SAMPLE_TRANSFERS,
    DEFAULT_BLACKLIST_KEYWORDS
  );
  assert.equal(transfersFiltered.visible.length, 1);
  assert.equal(transfersFiltered.hiddenCount, 1);

  // Add / remove deduplication + localStorage round-trip
  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
  };
  assert.deepEqual(readBlacklistKeywords(mockStorage), DEFAULT_BLACKLIST_KEYWORDS);

  const added = addBlacklistWord(DEFAULT_BLACKLIST_KEYWORDS, '  Żużel ');
  assert.equal(added.length, 4);
  const dup = addBlacklistWord(added, 'zuzel');
  assert.equal(dup.length, 4);

  const removed = removeBlacklistWord(added, 'dart');
  assert.equal(removed.length, 3);
  writeBlacklistKeywords(removed, mockStorage);
  assert.deepEqual(readBlacklistKeywords(mockStorage), removed);
});

test('matchMatchesFavoriteClubs isolates followed clubs on the Matches tab', () => {
  assert.equal(
    matchMatchesFavoriteClubs(SAMPLE_PICKS[0], ['bayern'], CLUBS_BY_ID),
    true
  );
  assert.equal(
    matchMatchesFavoriteClubs(SAMPLE_PICKS[1], ['bayern'], CLUBS_BY_ID),
    false
  );
  assert.equal(
    matchMatchesFavoriteClubs(SAMPLE_PICKS[1], ['lech'], CLUBS_BY_ID),
    true
  );
});
