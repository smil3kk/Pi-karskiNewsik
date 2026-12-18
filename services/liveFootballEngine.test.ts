import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMultiSourcePrompt,
  LIVE_INTEL_CACHE_TTL_MS,
  mapIntelItemToNewsArticle,
  mapIntelItemsToTransfers,
  normalizeIntelligenceItems,
  readLiveIntelligenceCache,
  writeLiveIntelligenceCache,
  type LiveIntelligenceBundle,
} from './liveFootballEngine';

test('buildMultiSourcePrompt injects exact ISO timestamp, Tier-1 X journalists, and European/Polish portals', () => {
  const iso = '2026-12-17T22:59:39.000Z';
  const prompt = buildMultiSourcePrompt(iso);

  assert.ok(prompt.includes(iso));
  assert.ok(prompt.includes('@FabrizioRomano'));
  assert.ok(prompt.includes('@David_Ornstein'));
  assert.ok(prompt.includes('@Plettigoal'));
  assert.ok(prompt.includes('@DiMarzio'));
  assert.ok(prompt.includes('@MatteMoretto'));
  assert.ok(prompt.includes('@JacobsBen'));
  assert.ok(prompt.includes('@wlodar85'));
  assert.ok(prompt.includes('BBC Sport'));
  assert.ok(prompt.includes('Meczyki.pl'));
  assert.ok(prompt.includes('Transfery.info'));
  assert.ok(prompt.includes('TVP Sport'));
  assert.ok(prompt.includes('12 diverse real football news items'));
});

test('normalizeIntelligenceItems enforces 3 TL;DR bullets, Tier-1 X handles, and verified grounding URLs', () => {
  const citations = [
    {
      url: 'https://www.skysports.com/football/news/arsenal-transfer-target',
      title: 'Arsenal transfer update from David Ornstein',
    },
    {
      url: 'https://www.meczyki.pl/newsy/pilka-nozna/lech-poznan-transfer/12345',
      title: 'Tomasz Wlodarczyk Lech Poznan scoop',
    },
  ];

  const items = normalizeIntelligenceItems(
    [
      {
        id: 'x-1',
        league: 'Premier League',
        clubTags: ['Arsenal'],
        publishedRelativePl: '2 godz. temu',
        publishedRelativeEn: '2h ago',
        isBreaking: true,
        sourceName: 'David Ornstein / The Athletic',
        sourceType: 'X_INSIDER',
        sourceTier: 1,
        sourceHandle: 'David_Ornstein',
        sourceUrl: 'not-a-valid-url',
        titlePl: 'Arsenal przyspiesza rozmowy w sprawie nowego napastnika',
        titleEn: 'Arsenal accelerate talks for new striker target',
        graphicHeadlinePl: 'ARSENAL RUSZA PO NOWEGO NAPASTNIKA JUŻ W STYCZNIU ZIMĄ',
        graphicHeadlineEn: 'ARSENAL ACCELERATE TALKS FOR NEW STRIKER TARGET IN JANUARY',
        highlightWordPl: 'Arsenal',
        highlightWordEn: 'Arsenal',
        tldrBulletsPl: ['Kanonierzy rozpoczęli rozmowy.', 'Budżet wynosi 70 mln euro.'],
        tldrBulletsEn: ['Gunners opened talks.'],
        shortLeadPl: 'Arsenal intensyfikuje negocjacje przed zimowym oknem. Klub analizuje warunki transferu.',
        shortLeadEn: 'Arsenal are intensifying talks ahead of January. The club is reviewing terms.',
        fullArticlePl: 'Pełny raport redakcyjny o planach Arsenalu.',
        fullArticleEn: 'Full editorial report on Arsenal plans.',
      },
      {
        id: 'x-2',
        league: 'Ekstraklasa',
        clubTags: ['Lech Poznań'],
        publishedRelativePl: '3 godz. temu',
        publishedRelativeEn: '3h ago',
        isBreaking: false,
        sourceName: 'Tomasz Włodarczyk / Meczyki.pl',
        sourceType: 'X_INSIDER',
        sourceTier: 1,
        sourceHandle: '@wlodar85',
        sourceUrl: 'https://www.meczyki.pl/newsy/pilka-nozna/lech-poznan-transfer/12345',
        titlePl: 'Lech Poznań blisko przedłużenia kontraktu kluczowego pomocnika',
        titleEn: 'Lech Poznan close to extending key midfielder contract',
        graphicHeadlinePl: 'LECH PRZEDŁUŻA KONTRAKT LIDERA',
        graphicHeadlineEn: 'LECH EXTEND KEY MIDFIELDER',
        highlightWordPl: 'Lech',
        highlightWordEn: 'Lech',
        tldrBulletsPl: ['Nowa umowa do 2029.', 'Klauzula wykupu wzrośnie.', 'Podpis w tym tygodniu.'],
        tldrBulletsEn: ['New deal through 2029.', 'Release clause rises.', 'Signature this week.'],
        shortLeadPl: 'Lech finalizuje nową umowę.',
        shortLeadEn: 'Lech are finalizing a new contract.',
        fullArticlePl: 'Lech Poznań prowadzi zaawansowane negocjacje kontraktowe.',
        fullArticleEn: 'Lech Poznan are in advanced contract negotiations.',
      },
    ],
    citations
  );

  assert.equal(items.length, 2);
  assert.equal(items[0].league, 'premier-league');
  assert.equal(items[0].sourceHandle, '@David_Ornstein');
  assert.equal(items[0].sourceTier, 1);
  assert.equal(items[0].sourceType, 'X_INSIDER');
  assert.equal(items[0].sourceUrl, 'https://www.skysports.com/football/news/arsenal-transfer-target');
  assert.equal(items[0].tldrBulletsPl.length, 3);
  assert.equal(items[0].tldrBulletsEn.length, 3);
  assert.ok(items[0].graphicHeadlinePl.split(/\s+/).length <= 6);
  assert.ok(items[0].graphicHeadlineEn.split(/\s+/).length <= 6);

  const article = mapIntelItemToNewsArticle(items[0], 0);
  assert.equal(article.sourceHandle, '@David_Ornstein');
  assert.equal(article.sourceTier, 1);
  assert.equal(article.takeaways.pl.length, 3);
  assert.ok(article.clubIds.includes('arsenal'));

  const transfers = mapIntelItemsToTransfers(items);
  assert.ok(transfers.length >= 1);
  assert.equal(transfers[0].sourceTier, 1);
});

test('30-minute live intelligence cache returns fresh bundle and expires cleanly after 30 minutes', () => {
  const mem = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mem.set(k, v);
    },
  };

  const baseMs = Date.parse('2026-12-17T22:00:00.000Z');
  const [sampleItem] = normalizeIntelligenceItems([
    {
      id: 'cache-1',
      league: 'la-liga',
      clubTags: ['Real Madrid'],
      publishedRelativePl: '1 godz. temu',
      publishedRelativeEn: '1h ago',
      isBreaking: true,
      sourceName: 'Fabrizio Romano (X)',
      sourceType: 'X_INSIDER',
      sourceTier: 1,
      sourceHandle: '@FabrizioRomano',
      sourceUrl: 'https://www.marca.com/futbol/real-madrid.html',
      titlePl: 'Real Madryt potwierdza decyzję transferową',
      titleEn: 'Real Madrid confirm transfer decision',
      graphicHeadlinePl: 'REAL POTWIERDZA DECYZJĘ',
      graphicHeadlineEn: 'REAL CONFIRM DECISION',
      highlightWordPl: 'Real',
      highlightWordEn: 'Real',
      tldrBulletsPl: ['A', 'B', 'C'],
      tldrBulletsEn: ['A', 'B', 'C'],
      shortLeadPl: 'Krótki opis.',
      shortLeadEn: 'Short lead.',
      fullArticlePl: 'Pełny artykuł.',
      fullArticleEn: 'Full article.',
    },
  ]);

  const bundle: LiveIntelligenceBundle = {
    items: [sampleItem],
    groundedSources: [{ title: 'Marca', url: 'https://www.marca.com/futbol/real-madrid.html' }],
    fetchedAt: new Date(baseMs).toISOString(),
    modelUsed: 'gemini-2.5-flash',
  };

  writeLiveIntelligenceCache(bundle, mockStorage);

  // Within 29 minutes -> cache hit
  const hit = readLiveIntelligenceCache(baseMs + 29 * 60 * 1000, mockStorage);
  assert.ok(hit);
  assert.equal(hit.items.length, 1);

  // Beyond 30 minutes -> expired
  const expired = readLiveIntelligenceCache(baseMs + LIVE_INTEL_CACHE_TTL_MS + 1000, mockStorage);
  assert.equal(expired, null);
});
