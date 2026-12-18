import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCardTldrBullets,
  buildDeepArticlePrompt,
  DEEP_SECTION_HEADINGS,
  normalizeDeepArticleResponse,
  readDeepArticleCache,
  writeDeepArticleCache,
} from './deepArticleEngine';
import type { NewsArticle } from '../src/types/portal';

test('buildDeepArticlePrompt includes all 4 editorial section headings in PL and EN', () => {
  const plPrompt = buildDeepArticlePrompt({
    title: 'Arsenal przyspiesza transfer napastnika',
    summary: 'Kanonierzy prowadzą rozmowy przed zimowym oknem.',
    sourceName: 'David Ornstein / The Athletic',
    targetLang: 'pl',
    nowIso: '2026-12-17T23:12:00.000Z',
  });

  assert.ok(plPrompt.includes(DEEP_SECTION_HEADINGS.pl.what_happened));
  assert.ok(plPrompt.includes(DEEP_SECTION_HEADINGS.pl.background_context));
  assert.ok(plPrompt.includes(DEEP_SECTION_HEADINGS.pl.insider_reaction));
  assert.ok(plPrompt.includes(DEEP_SECTION_HEADINGS.pl.what_means_next));

  const enPrompt = buildDeepArticlePrompt({
    title: 'Arsenal accelerate striker talks',
    summary: 'Gunners hold winter window discussions.',
    sourceName: 'David Ornstein / The Athletic',
    targetLang: 'en',
  });

  assert.ok(enPrompt.includes(DEEP_SECTION_HEADINGS.en.what_happened));
  assert.ok(enPrompt.includes(DEEP_SECTION_HEADINGS.en.background_context));
  assert.ok(enPrompt.includes(DEEP_SECTION_HEADINGS.en.insider_reaction));
  assert.ok(enPrompt.includes(DEEP_SECTION_HEADINGS.en.what_means_next));
});

test('normalizeDeepArticleResponse enforces 4 sections, 3 TL;DR bullets, deduplicated sources, and localStorage roundtrip', () => {
  const expansion = normalizeDeepArticleResponse(
    {
      headline: 'Manchester City w półfinale: jak zmienia się zimowy plan?',
      bottomLineVerdict: 'Awans do półfinału wymusza szeroką rotację kadry w styczniu.',
      tldrBullets: ['City zagra z Evertonem.', 'Terminarz w styczniu jest rekordowo napięty.'],
      whatHappened: 'Manchester City awansował do półfinału Carabao Cup i zmierzy się z Evertonem.',
      backgroundContext: 'Zespół łączy walkę na czterech frontach z wysoką intensywnością gry.',
      insiderReaction: 'Brytyjskie media podkreślają znaczenie głębi składu przed rewanżami.',
      whatMeansNext: 'Sztab może przyspieszyć jeden celowany ruch w zimowym oknie.',
    },
    {
      articleId: 'art-city-1',
      lang: 'pl',
      fallbackTitle: 'Man City in semis',
      fallbackSummary: 'City face Everton.',
      fallbackSourceName: 'BBC Sport',
      fallbackSourceUrl: 'https://www.bbc.com/sport/football/1',
      groundedCitations: [
        { title: 'BBC Sport', url: 'https://www.bbc.com/sport/football/1' },
        { title: 'Sky Sports', url: 'https://www.skysports.com/football/news/2' },
      ],
    }
  );

  assert.equal(expansion.sections.length, 4);
  assert.equal(expansion.tldrBullets.length, 3);
  assert.equal(expansion.verifiedSources.length, 2);
  assert.equal(expansion.sections[0].heading, 'Co dokładnie się stało?');
  assert.equal(expansion.sections[3].heading, 'Co to oznacza dla klubu i kibiców?');

  // Round-trip localStorage cache
  const mem = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mem.set(k, v);
    },
  };

  writeDeepArticleCache(expansion, mockStorage);
  const cachedPl = readDeepArticleCache('art-city-1', 'pl', mockStorage);
  const cachedEn = readDeepArticleCache('art-city-1', 'en', mockStorage);
  assert.ok(cachedPl);
  assert.equal(cachedPl.headline, expansion.headline);
  assert.equal(cachedEn, null);
});

test('buildCardTldrBullets always returns 3 clean non-CTA bullets for cards', () => {
  const sample: NewsArticle = {
    id: 'rss-1',
    leagueId: 'premier-league',
    clubIds: ['man-city'],
    keywords: ['city'],
    imageAlt: { pl: 'City', en: 'City' },
    publishedAgo: { pl: '20 min temu', en: '20m ago' },
    minutesAgo: 20,
    title: { pl: 'City w półfinale', en: 'City reach semis' },
    highlightWord: { pl: 'City', en: 'City' },
    teaser: {
      pl: 'Obrońcy tytułu zmierzą się z Evertonem w półfinale Carabao Cup.',
      en: 'Holders Manchester City will face Everton in the Carabao Cup semi-finals.',
    },
    summary: {
      pl: 'Obrońcy tytułu zmierzą się z Evertonem w półfinale Carabao Cup. W drugiej parze Liverpool zagra z Crystal Palace.',
      en: 'Holders Manchester City will face Everton in the Carabao Cup semi-finals. Liverpool will face Crystal Palace in the other tie.',
    },
    takeaways: {
      pl: ['Źródło: BBC Sport (20 min temu).', 'Kliknij „Przetłumacz / Streść przez AI”, aby przetłumaczyć.'],
      en: ['Source: BBC Sport (20m ago).', 'Click "Translate & Summarize with AI" for breakdown.'],
    },
    sourceName: 'BBC Sport',
    sourceUrl: 'https://www.bbc.com/sport/football',
  };

  const bulletsPl = buildCardTldrBullets(sample, 'pl');
  assert.equal(bulletsPl.length, 3);
  assert.ok(bulletsPl.every((b) => !b.includes('Kliknij')));
});
