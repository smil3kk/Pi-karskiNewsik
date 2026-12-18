import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseGoogleTranslatePayload,
  resetTranslatorMemoryCacheForTests,
  splitTextIntoChunks,
  translateArticleFree,
  translateTextFree,
} from './translator';
import {
  BRAND_EN,
  BRAND_PL,
  getBrandName,
  getBrandWordmarkParts,
} from '../config/brand';
import type { NewsArticle } from '../src/types/portal';

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
  };
}

test('centralized brand config switches between PL and EN and supports single global name mode', () => {
  assert.equal(getBrandName('pl', false), BRAND_PL);
  assert.equal(getBrandName('en', false), BRAND_EN);
  assert.equal(getBrandName('pl', true), BRAND_EN);
  assert.equal(getBrandName('en', true), BRAND_EN);

  const plParts = getBrandWordmarkParts('pl', false);
  assert.equal(plParts.primary, 'Piłkarski');
  assert.equal(plParts.accent, 'Newsik');
  assert.equal(plParts.hasSpace, true);

  const enParts = getBrandWordmarkParts('en', false);
  assert.equal(enParts.primary, 'Pitch');
  assert.equal(enParts.accent, 'Pulse');
  assert.equal(enParts.hasSpace, false);
});

test('splitTextIntoChunks preserves paragraph and sentence boundaries cleanly', () => {
  const p1 = 'Arsenal beat Chelsea 2-1 at the Emirates Stadium. Saka scored early.';
  const p2 = 'Mikel Arteta praised the pressing structure after the final whistle.';
  const chunks = splitTextIntoChunks(`${p1}\n\n${p2}`, 85);
  assert.equal(chunks.length, 2);
  assert.equal(chunks[0], p1);
  assert.equal(chunks[1], p2);

  const parsed = parseGoogleTranslatePayload([
    [
      ['Arsenal pokonał Chelsea 2:1. ', 'Arsenal beat Chelsea 2-1. '],
      ['Saka trafił wcześnie.', 'Saka scored early.'],
    ],
  ]);
  assert.equal(parsed, 'Arsenal pokonał Chelsea 2:1. Saka trafił wcześnie.');
});

test('translateTextFree caches permanently in localStorage so no text is ever translated twice', async () => {
  resetTranslatorMemoryCacheForTests();
  const storage = createMemoryStorage();
  let fetchCalls = 0;

  const mockFetch = (async (input: RequestInfo | URL) => {
    fetchCalls += 1;
    const url = String(input);
    assert.ok(url.includes('translate.googleapis.com/translate_a/single'));
    assert.ok(url.includes('client=gtx'));
    return new Response(
      JSON.stringify([[['Arsenal wygrywa derby Londynu.', 'Arsenal win London derby.']]]),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as typeof fetch;

  const first = await translateTextFree('Arsenal win London derby.', 'en', 'pl', {
    storage,
    fetchImpl: mockFetch,
  });
  const second = await translateTextFree('Arsenal win London derby.', 'en', 'pl', {
    storage,
    fetchImpl: mockFetch,
  });

  assert.equal(first, 'Arsenal wygrywa derby Londynu.');
  assert.equal(second, 'Arsenal wygrywa derby Londynu.');
  assert.equal(fetchCalls, 1);
});

test('translateArticleFree leaves native Polish articles untouched in PL and translates English ones', async () => {
  resetTranslatorMemoryCacheForTests();
  const storage = createMemoryStorage();
  let fetchCalls = 0;

  const mockFetch = (async () => {
    fetchCalls += 1;
    return new Response(
      JSON.stringify([[['Przetłumaczony tekst piłkarski.', 'English football text.']]]),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as typeof fetch;

  const polishArticle: NewsArticle = {
    id: 'pl-1',
    leagueId: 'ekstraklasa',
    clubIds: ['lech'],
    keywords: ['Lech'],
    imageAlt: { pl: 'Lech', en: 'Lech' },
    publishedAgo: { pl: '10 min temu', en: '10m ago' },
    minutesAgo: 10,
    title: { pl: 'Lech Poznań wygrywa hit kolejki', en: 'Lech Poznań wygrywa hit kolejki' },
    highlightWord: { pl: 'Poznań', en: 'Poznań' },
    teaser: { pl: 'Kolejorz zdobywa trzy punkty.', en: 'Kolejorz zdobywa trzy punkty.' },
    summary: { pl: 'Kolejorz zdobywa trzy punkty.', en: 'Kolejorz zdobywa trzy punkty.' },
    takeaways: { pl: ['Źródło: Meczyki.pl'], en: ['Source: Meczyki.pl'] },
    sourceName: 'Meczyki.pl',
    sourceUrl: 'https://www.meczyki.pl/newsy/1',
    originalLang: 'pl',
  };

  const untouched = await translateArticleFree(polishArticle, 'pl', {
    storage,
    fetchImpl: mockFetch,
  });
  assert.equal(untouched.title.pl, 'Lech Poznań wygrywa hit kolejki');
  assert.equal(fetchCalls, 0);

  const englishArticle: NewsArticle = {
    ...polishArticle,
    id: 'en-1',
    leagueId: 'premier-league',
    title: { pl: 'Liverpool win big', en: 'Liverpool win big' },
    teaser: { pl: 'Liverpool beat City 2-0.', en: 'Liverpool beat City 2-0.' },
    summary: { pl: 'Liverpool beat City 2-0 at Anfield.', en: 'Liverpool beat City 2-0 at Anfield.' },
    sourceName: 'BBC Sport',
    sourceUrl: 'https://www.bbc.co.uk/sport/football/1',
    originalLang: 'en',
  };

  const translatedToPl = await translateArticleFree(englishArticle, 'pl', {
    storage,
    fetchImpl: mockFetch,
  });
  assert.equal(translatedToPl.title.pl, 'Przetłumaczony tekst piłkarski.');
  assert.equal(translatedToPl.title.en, 'Liverpool win big');
  assert.equal(translatedToPl.translatedLangs?.pl, true);
  assert.ok(fetchCalls >= 2);
});
