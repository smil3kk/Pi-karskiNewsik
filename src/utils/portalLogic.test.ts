import test from 'node:test';
import assert from 'node:assert/strict';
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
} from './portalLogic';
import type { Club, NewsArticle, TransferRumor } from '../types/portal';

const sampleClubs: Club[] = [
  {
    id: 'barca',
    name: 'FC Barcelona',
    shortName: 'FCB',
    leagueId: 'la-liga',
    country: { pl: 'Hiszpania', en: 'Spain' },
    primaryColor: '#A50044',
    secondaryColor: '#004D98',
    stadium: 'Spotify Camp Nou',
  },
  {
    id: 'arsenal',
    name: 'Arsenal',
    shortName: 'ARS',
    leagueId: 'premier-league',
    country: { pl: 'Anglia', en: 'England' },
    primaryColor: '#EF0107',
    secondaryColor: '#FFFFFF',
    stadium: 'Emirates Stadium',
  },
];

const clubsById = Object.fromEntries(sampleClubs.map((c) => [c.id, c]));

const sampleArticles: NewsArticle[] = [
  {
    id: 'a1',
    leagueId: 'la-liga',
    clubIds: ['barca'],
    keywords: ['Yamal', 'Lewandowski'],
    imageAlt: { pl: 'Alt PL', en: 'Alt EN' },
    publishedAgo: { pl: '10 min temu', en: '10m ago' },
    minutesAgo: 10,
    title: { pl: 'Yamal rozbija obronę rywali', en: 'Yamal tears through defense' },
    highlightWord: { pl: 'rozbija', en: 'tears' },
    teaser: { pl: 'Krótki opis PL', en: 'Short teaser EN' },
    summary: { pl: 'Pełny opis PL', en: 'Full summary EN' },
    takeaways: { pl: ['Punkt 1'], en: ['Point 1'] },
    sourceName: 'Mundo Deportivo',
    sourceUrl: 'https://example.com',
  },
  {
    id: 'a2',
    leagueId: 'premier-league',
    clubIds: ['arsenal'],
    keywords: ['Saka'],
    imageAlt: { pl: 'Alt 2 PL', en: 'Alt 2 EN' },
    publishedAgo: { pl: '30 min temu', en: '30m ago' },
    minutesAgo: 30,
    title: { pl: 'Arsenal naciska w wyścigu o tytuł', en: 'Arsenal push in title race' },
    highlightWord: { pl: 'tytuł', en: 'title' },
    teaser: { pl: 'Opis 2 PL', en: 'Teaser 2 EN' },
    summary: { pl: 'Pełny opis 2 PL', en: 'Full summary 2 EN' },
    takeaways: { pl: ['Punkt A'], en: ['Point A'] },
    sourceName: 'The Athletic',
    sourceUrl: 'https://example.com',
  },
];

const sampleTransfers: TransferRumor[] = [
  {
    id: 't1',
    playerName: 'Florian Wirtz',
    position: 'CAM',
    age: 23,
    status: 'confirmed',
    fromClubId: 'arsenal',
    toClubId: 'barca',
    fee: { pl: '85 mln €', en: '€85M' },
    reliability: 9,
    sourceNote: { pl: 'Pełne porozumienie.', en: 'Full agreement.' },
    sourceName: 'Fabrizio Romano',
    updatedAgo: { pl: '15 min temu', en: '15m ago' },
    keywords: ['Wirtz'],
  },
  {
    id: 't2',
    playerName: 'Nico Williams',
    position: 'LW',
    age: 24,
    status: 'rumor',
    fromClubId: 'barca',
    toClubId: 'arsenal',
    fee: { pl: '58 mln €', en: '€58M' },
    reliability: 6,
    sourceNote: { pl: 'Wstępne rozmowy.', en: 'Initial talks.' },
    sourceName: 'Sky Sports',
    updatedAgo: { pl: '1 godz. temu', en: '1h ago' },
    keywords: ['Williams'],
  },
];

test('getReliabilityTone classifies 1-4 low, 5-7 medium, 8-10 high', () => {
  assert.equal(getReliabilityTone(1), 'low');
  assert.equal(getReliabilityTone(4), 'low');
  assert.equal(getReliabilityTone(5), 'medium');
  assert.equal(getReliabilityTone(7), 'medium');
  assert.equal(getReliabilityTone(8), 'high');
  assert.equal(getReliabilityTone(10), 'high');
});

test('normalizeKeyword and addUniqueKeyword enforce deduplication and bounds', () => {
  assert.equal(normalizeKeyword('  '), null);
  assert.equal(normalizeKeyword('a'), null);
  assert.equal(normalizeKeyword('  Lamine   Yamal '), 'Lamine Yamal');

  const list1 = addUniqueKeyword(['Lewandowski'], 'yamal');
  assert.deepEqual(list1, ['Lewandowski', 'yamal']);
  const list2 = addUniqueKeyword(list1, 'YAMAL');
  assert.deepEqual(list2, ['Lewandowski', 'yamal']);
});

test('filterNewsArticles filters by league, followed clubs, and tracked keywords', () => {
  const plOnly = filterNewsArticles(sampleArticles, 'premier-league', false, [], []);
  assert.equal(plOnly.length, 1);
  assert.equal(plOnly[0].id, 'a2');

  const byClub = filterNewsArticles(sampleArticles, 'all', true, ['barca'], []);
  assert.equal(byClub.length, 1);
  assert.equal(byClub[0].id, 'a1');

  const byKeyword = filterNewsArticles(sampleArticles, 'all', true, [], ['Saka']);
  assert.equal(byKeyword.length, 1);
  assert.equal(byKeyword[0].id, 'a2');
});

test('filterTransfers filters by status, reliability >= 7, and Favorite Clubs (IDs and canonical names)', () => {
  assert.equal(filterTransfers(sampleTransfers, 'all', false).length, 2);
  assert.equal(filterTransfers(sampleTransfers, 'confirmed', false).length, 1);
  assert.equal(filterTransfers(sampleTransfers, 'rumor', false).length, 1);
  assert.equal(filterTransfers(sampleTransfers, 'all', true).length, 1);
  assert.equal(filterTransfers(sampleTransfers, 'rumor', true).length, 0);

  // Favorite Clubs filter
  const extraExternalTransfer: TransferRumor = {
    id: 't3',
    playerName: 'Jonathan Tah',
    position: 'CB',
    status: 'confirmed',
    fromClubId: 'Wolny zawodnik / Free Agent',
    toClubId: 'barcelona',
    fromClub: 'Wolny zawodnik / Free Agent',
    toClub: 'FC Barcelona',
    fee: { pl: 'Wolny transfer', en: 'Free transfer' },
    reliability: 9,
    sourceNote: { pl: 'Potwierdzone.', en: 'Confirmed.' },
    sourceName: 'Fabrizio Romano',
    updatedAgo: { pl: '5 min temu', en: '5m ago' },
    keywords: ['Tah'],
  };
  const allThree = [...sampleTransfers, extraExternalTransfer];
  const barcaFav = filterTransfers(allThree, 'all', false, true, ['barca'], clubsById);
  // Matches t1 (toClubId=barca), t2 (fromClubId=barca), and t3 (toClub="FC Barcelona" matches clubsById.barca.name)
  assert.equal(barcaFav.length, 3);

  const arsenalConfirmed7Plus = filterTransfers(allThree, 'confirmed', true, true, ['arsenal'], clubsById);
  assert.equal(arsenalConfirmed7Plus.length, 1);
  assert.equal(arsenalConfirmed7Plus[0].id, 't1');

  const noFavorites = filterTransfers(allThree, 'all', false, true, [], clubsById);
  assert.equal(noFavorites.length, 0);
});

test('filterClubs matches by name, shortName, stadium, and league', () => {
  assert.equal(filterClubs(sampleClubs, 'emirates', 'all').length, 1);
  assert.equal(filterClubs(sampleClubs, '', 'la-liga').length, 1);
  assert.equal(filterClubs(sampleClubs, 'fcb', 'la-liga')[0].id, 'barca');
});

test('buildPersonalizedFeed merges news and transfer matches cleanly', () => {
  const feed = buildPersonalizedFeed(sampleArticles, sampleTransfers, clubsById, ['barca'], ['Saka']);
  assert.equal(feed.length, 4);
  assert.equal(feed.some((item) => item.kind === 'news' && item.news?.id === 'a2'), true);
  assert.equal(feed.some((item) => item.kind === 'transfer' && item.transfer?.id === 't1'), true);
});

test('buildStudioCopy produces localized PL and EN social studio copy and uses AI transfer copy when present', () => {
  const plCopy = buildStudioCopy({ type: 'transfer', data: sampleTransfers[0] }, 'pl', clubsById);
  assert.match(plCopy.igCaption, /HERE WE GO! OFICJALNIE/);
  assert.match(plCopy.igCaption, /85 mln €/);

  const enCopy = buildStudioCopy({ type: 'transfer', data: sampleTransfers[0] }, 'en', clubsById);
  assert.match(enCopy.igCaption, /HERE WE GO! DEAL AGREED/);
  assert.match(enCopy.igCaption, /€85M/);

  const aiTransfer: TransferRumor = {
    ...sampleTransfers[0],
    socialCopy: {
      igCaption: {
        pl: 'AI IG PL: Hit czy kit?',
        en: 'AI IG EN: Smart move or overpriced?',
      },
      tiktokScript: {
        pl: '[HOOK 0–3s]\nHook PL\n\n[CORE STORY 3–12s]\nCore PL\n\n[ENGAGEMENT CTA 12–15s]\nHit czy kit?',
        en: '[HOOK 0–3s]\nHook EN\n\n[CORE STORY 3–12s]\nCore EN\n\n[ENGAGEMENT CTA 12–15s]\nSmart move or overpriced?',
      },
    },
  };

  const aiPlCopy = buildStudioCopy({ type: 'transfer', data: aiTransfer }, 'pl', clubsById);
  assert.equal(aiPlCopy.igCaption, 'AI IG PL: Hit czy kit?');
  assert.equal(aiPlCopy.tiktokScript.hook, 'Hook PL');
  assert.equal(aiPlCopy.tiktokScript.cta, 'Hit czy kit?');

  const aiEnCopy = buildStudioCopy({ type: 'transfer', data: aiTransfer }, 'en', clubsById);
  assert.equal(aiEnCopy.igCaption, 'AI IG EN: Smart move or overpriced?');
  assert.equal(aiEnCopy.tiktokScript.core, 'Core EN');

  const formatted = formatTikTokScriptForCopy(enCopy.tiktokScript);
  assert.match(formatted, /\[HOOK 0–3s\]/);
  assert.match(formatted, /\[CORE STORY 3–12s\]/);
  assert.match(formatted, /\[ENGAGEMENT CTA 12–15s\]/);
});
