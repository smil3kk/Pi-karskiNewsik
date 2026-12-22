import assert from 'node:assert/strict';
import test from 'node:test';
import type { NewsArticle, TransferRumor } from '../src/types/portal';
import {
  extractFreeInsiderRadarItems,
  getInsiderBadgeLabel,
} from './insiderRadar';

function makeArticle(overrides: Partial<NewsArticle>): NewsArticle {
  return {
    id: overrides.id ?? 'art-1',
    leagueId: overrides.leagueId ?? 'premier-league',
    clubIds: overrides.clubIds ?? ['arsenal'],
    title: overrides.title ?? {
      pl: 'BBC Sport: Arsenal bliski nowego kontraktu',
      en: 'BBC Sport: Arsenal close to new contract',
    },
    highlightWord: { pl: 'Arsenal', en: 'Arsenal' },
    teaser: overrides.teaser ?? {
      pl: 'Kanonierzy prowadzą zaawansowane rozmowy.',
      en: 'Gunners in advanced talks.',
    },
    summary: overrides.summary ?? {
      pl: 'Kanonierzy prowadzą zaawansowane rozmowy w sprawie nowej umowy.',
      en: 'Gunners in advanced talks over a new deal.',
    },
    takeaways: {
      pl: ['Rozmowy na finiszu'],
      en: ['Talks nearing completion'],
    },
    keywords: ['arsenal'],
    imageUrl: '',
    imageAlt: { pl: 'Arsenal', en: 'Arsenal' },
    sourceName: overrides.sourceName ?? 'BBC Sport',
    sourceUrl: overrides.sourceUrl ?? 'https://www.bbc.com/sport/football/123',
    sourceTier: overrides.sourceTier ?? 1,
    publishedAgo: { pl: '15 min temu', en: '15m ago' },
    minutesAgo: overrides.minutesAgo ?? 15,
    isHero: false,
    ...overrides,
  };
}

function makeTransfer(overrides: Partial<TransferRumor>): TransferRumor {
  return {
    id: overrides.id ?? 'tr-1',
    playerName: overrides.playerName ?? 'Florian Wirtz',
    position: overrides.position ?? 'CAM',
    fromClubId: 'leverkusen',
    toClubId: 'bayern',
    fromClub: 'Bayer Leverkusen',
    toClub: 'FC Bayern Munich',
    fee: { pl: '120 mln €', en: '€120m' },
    status: overrides.status ?? 'confirmed',
    reliability: overrides.reliability ?? 9,
    sourceNote: overrides.sourceNote ?? {
      pl: 'Fabrizio Romano: Here we go! Porozumienie osiągnięte.',
      en: 'Fabrizio Romano: Here we go! Agreement reached.',
    },
    headline: overrides.headline ?? {
      pl: 'Here we go! Wirtz porozumiał się z Bayernem',
      en: 'Here we go! Wirtz agrees terms with Bayern',
    },
    sourceName: overrides.sourceName ?? 'Sky Sports',
    sourceUrl: overrides.sourceUrl ?? 'https://www.skysports.com/football/news/1',
    updatedAgo: { pl: '10 min temu', en: '10m ago' },
    updatedAt: overrides.updatedAt ?? new Date(Date.now() - 10 * 60_000).toISOString(),
    keywords: ['wirtz', 'bayern'],
    isSpotlight: false,
    ...overrides,
  };
}

test('extractFreeInsiderRadarItems ranks Here We Go / Romano / Ornstein / Plettenberg / BBC / Sky Sports deterministically with zero AI', () => {
  const transfers = [
    makeTransfer({
      id: 'romano-hwg',
      headline: { pl: 'Here we go! Romano potwierdza hit', en: 'Here we go! Romano confirms move' },
      sourceUrl: 'https://transfery.info/art-1',
    }),
    makeTransfer({
      id: 'pletti',
      playerName: 'Jamal Musiala',
      status: 'rumor',
      headline: { pl: 'Florian Plettenberg: Nowy kontrakt w Bayernie', en: 'Florian Plettenberg: New Bayern deal' },
      sourceNote: { pl: 'Plettenberg ze Sky informuje o przełomie.', en: 'Plettenberg reports breakthrough.' },
      reliability: 8,
      sourceUrl: 'https://www.skysports.com/art-2',
    }),
  ];

  const articles = [
    makeArticle({
      id: 'ornstein-art',
      title: { pl: 'David Ornstein: Arsenal finalizuje transfer napastnika', en: 'David Ornstein: Arsenal finalizing striker deal' },
      sourceName: 'The Athletic',
      sourceUrl: 'https://www.nytimes.com/athletic/1',
    }),
    makeArticle({
      id: 'bbc-art',
      title: { pl: 'Oficjalnie: Liverpool ogłasza przedłużenie umowy', en: 'Official: Liverpool announce contract extension' },
      sourceName: 'BBC Sport',
      sourceUrl: 'https://www.bbc.com/sport/football/456',
    }),
    makeArticle({
      id: 'random-blog',
      title: { pl: 'Analiza taktyczna meczu ligowego', en: 'Tactical match preview' },
      teaser: { pl: 'Zwykła zapowiedź kolejki', en: 'Standard preview' },
      summary: { pl: 'Zwykła zapowiedź kolejki bez nazwisk insiderów', en: 'Standard preview without insiders' },
      sourceName: 'Local Blog',
      sourceTier: 2,
      sourceUrl: 'https://example.com/blog-1',
    }),
  ];

  const items = extractFreeInsiderRadarItems(articles, transfers, 10);

  // Random non-Tier-1 blog without insider keywords is excluded
  assert.equal(items.some((i) => i.id.includes('random-blog')), false);
  assert.equal(items.length, 4);

  // Here we go ranks #1
  assert.equal(items[0].badgeType, 'HERE_WE_GO');
  assert.equal(items[0].insiderHandle, '@FabrizioRomano');
  assert.equal(items[0].tier, 1);

  // Ornstein & Plettenberg & Official BBC all detected as Tier-1
  assert.ok(items.some((i) => i.insiderName === 'David Ornstein' && i.insiderHandle === '@David_Ornstein'));
  assert.ok(items.some((i) => i.insiderName === 'Florian Plettenberg' && i.insiderHandle === '@Plettigoal'));
  assert.ok(items.some((i) => i.badgeType === 'OFFICIAL' && i.sourceName === 'BBC Sport'));
});

test('extractFreeInsiderRadarItems deduplicates matching URLs across news & transfers', () => {
  const sharedUrl = 'https://www.bbc.com/sport/football/duplicate-story';
  const items = extractFreeInsiderRadarItems(
    [makeArticle({ id: 'a1', sourceUrl: sharedUrl })],
    [makeTransfer({ id: 't1', sourceUrl: sharedUrl })]
  );
  assert.equal(items.length, 1);
  assert.equal(getInsiderBadgeLabel('OFFICIAL', 'pl'), 'OFICJALNIE');
  assert.equal(getInsiderBadgeLabel('HERE_WE_GO', 'en'), 'HERE WE GO');
});
