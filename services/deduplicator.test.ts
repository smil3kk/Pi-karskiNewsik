import assert from 'node:assert/strict';
import test from 'node:test';
import {
  areSamePlayerSignatures,
  canonicalizeDedupeUrl,
  computeMeaningfulWordOverlap,
  deduplicateNewsArticles,
  deduplicateTransfers,
  extractMeaningfulTitleWords,
  extractTransferPlayerLockKey,
  extractTransferPlayerSignatures,
  normalizeDedupeTitle,
} from './deduplicator';
import { parseRawRssItemToTransfer } from './transferParser';
import type { NewsArticle } from '../src/types/portal';

function makeArticle(overrides: Partial<NewsArticle> & { id: string }): NewsArticle {
  return {
    id: overrides.id,
    leagueId: overrides.leagueId ?? 'premier-league',
    clubIds: overrides.clubIds ?? ['arsenal'],
    keywords: overrides.keywords ?? ['arsenal'],
    isHero: overrides.isHero ?? false,
    isBreaking: overrides.isBreaking ?? false,
    imageUrl: overrides.imageUrl,
    useTacticalVisual: !overrides.imageUrl,
    imageAlt: overrides.imageAlt ?? { pl: 'Alt', en: 'Alt' },
    publishedAgo: overrides.publishedAgo ?? { pl: '10 min temu', en: '10m ago' },
    minutesAgo: overrides.minutesAgo ?? 10,
    readingMinutes: overrides.readingMinutes ?? 2,
    title: overrides.title ?? { pl: 'Arsenal wygrywa ważny mecz', en: 'Arsenal win big match' },
    titlePl: overrides.titlePl,
    highlightWord: overrides.highlightWord ?? { pl: 'Arsenal', en: 'Arsenal' },
    teaser: overrides.teaser ?? { pl: 'Skrót', en: 'Teaser' },
    summary: overrides.summary ?? { pl: 'Opis', en: 'Summary' },
    takeaways: overrides.takeaways ?? { pl: ['Punkt 1'], en: ['Point 1'] },
    sourceName: overrides.sourceName ?? 'BBC Sport',
    sourceUrl: overrides.sourceUrl ?? `https://www.bbc.com/sport/football/${overrides.id}`,
    sourceTier: overrides.sourceTier ?? 1,
    originalLang: overrides.originalLang ?? 'en',
    translatedLangs: overrides.translatedLangs ?? { en: true },
    aiEnhanced: false,
    topScore: overrides.topScore ?? 50,
  };
}

test('Layer 1: canonicalizeDedupeUrl strips protocol, www, trailing slashes, query params, and hashes', () => {
  const a = canonicalizeDedupeUrl(
    'https://www.theguardian.com/football/2026/arsenal-wirtz/?utm_source=rss&ref=123#comments'
  );
  const b = canonicalizeDedupeUrl(
    'http://theguardian.com/football/2026/arsenal-wirtz'
  );
  assert.equal(a, 'theguardian.com/football/2026/arsenal-wirtz');
  assert.equal(a, b);
});

test('Layer 2: normalizeDedupeTitle folds Polish & European diacritics and strips punctuation/quotes', () => {
  const pl1 = normalizeDedupeTitle('OFICJALNIE: "Żółta kartka i błąd" — Łukasz Skorupski!');
  const pl2 = normalizeDedupeTitle('Oficjalnie Zolta kartka i blad Lukasz Skorupski');
  assert.equal(pl1, pl2);
  assert.equal(normalizeDedupeTitle('Marc Guéhi'), normalizeDedupeTitle('Marc Guehi'));
});

test('Layer 3: meaningful word overlap (>= 45%) detects same story across slightly rewritten headlines', () => {
  const words = extractMeaningfulTitleWords(
    'Arsenal prepare €65m summer bid for Real Sociedad midfielder'
  );
  assert.equal(words.has('arsenal'), true);
  assert.equal(words.has('prepare'), true);
  assert.equal(words.has('for'), false); // length < 4
  assert.equal(words.has('summer'), false); // stopword

  const overlap = computeMeaningfulWordOverlap(
    'Liverpool przygotowuje ofertę za Floriana Wirtza z Bayeru Leverkusen',
    'Liverpool szykuje ofertę za Floriana Wirtza z Leverkusen'
  );
  assert.ok(overlap >= 0.45, `Expected overlap >= 0.45, got ${overlap}`);

  // Unrelated stories with only one shared club name must NOT collide
  const unrelatedOverlap = computeMeaningfulWordOverlap(
    'Arsenal beat Tottenham dramatically in north London derby',
    'Arsenal open negotiations for defensive midfielder contract extension'
  );
  assert.ok(
    unrelatedOverlap < 0.45,
    `Expected unrelated stories overlap < 0.45, got ${unrelatedOverlap}`
  );
});

test('deduplicateNewsArticles drops Layer 1 URL, Layer 2 title, and Layer 3 post-translation EN+PL duplicates', () => {
  const list: NewsArticle[] = [
    makeArticle({
      id: 'n1',
      sourceName: 'BBC Sport',
      sourceUrl: 'https://www.bbc.com/sport/football/story-1?utm_medium=rss',
      title: {
        en: 'Liverpool submit €90m bid for Florian Wirtz',
        pl: 'Liverpool składa ofertę 90 mln euro za Floriana Wirtza',
      },
      titlePl: 'Liverpool składa ofertę 90 mln euro za Floriana Wirtza',
      imageUrl: 'https://ichef.bbci.co.uk/1.jpg',
      minutesAgo: 15,
    }),
    // Layer 1 duplicate: same canonical URL with different query/hash
    makeArticle({
      id: 'n2',
      sourceName: 'BBC Sport',
      sourceUrl: 'http://bbc.com/sport/football/story-1/#top',
      title: {
        en: 'Completely different headline but same canonical URL',
        pl: 'Zupełnie inny tytuł ale ten sam link',
      },
      minutesAgo: 20,
    }),
    // Layer 3 post-translation duplicate: native Polish outlet covering same story after translation
    makeArticle({
      id: 'n3',
      sourceName: 'Meczyki.pl',
      originalLang: 'pl',
      sourceUrl: 'https://www.meczyki.pl/newsy/liverpool-wirtz-oferta',
      title: {
        en: 'Liverpool składa wysoką ofertę za Floriana Wirtza',
        pl: 'Liverpool składa wysoką ofertę za Floriana Wirtza',
      },
      titlePl: 'Liverpool składa wysoką ofertę za Floriana Wirtza',
      minutesAgo: 5,
    }),
    // Distinct story -> MUST survive
    makeArticle({
      id: 'n4',
      sourceName: 'The Guardian',
      sourceUrl: 'https://www.theguardian.com/football/barcelona-yamal-injury',
      title: {
        en: 'Barcelona confirm Lamine Yamal returns to full squad training',
        pl: 'Barcelona potwierdza powrót Lamine Yamala do pełnych treningów',
      },
      titlePl: 'Barcelona potwierdza powrót Lamine Yamala do pełnych treningów',
      minutesAgo: 12,
    }),
  ];

  const deduped = deduplicateNewsArticles(list);
  assert.equal(deduped.length, 2);
  assert.equal(deduped.some((a) => a.id === 'n4'), true);
  assert.equal(deduped.some((a) => a.id === 'n2'), false);
});

test('Layer 4 Same-Player Transfer Lock allows AT MOST ONE card per player across EN + PL declensions and keeps highest tier', () => {
  const nowIso = new Date().toISOString();

  const lowTierGuehi = parseRawRssItemToTransfer({
    title: 'Chelsea join race to sign Marc Guehi in summer transfer window',
    link: 'https://www.90min.com/posts/chelsea-marc-guehi',
    pubDate: nowIso,
    description: 'Chelsea are considering a bid.',
    sourceName: '90min',
    sourceLang: 'en',
  });

  const romanoGuehi = parseRawRssItemToTransfer({
    title: 'Fabrizio Romano: Liverpool agree personal terms to sign Marc Guéhi',
    link: 'https://www.skysports.com/football/news/romano-guehi',
    pubDate: nowIso,
    description: 'Fabrizio Romano confirms personal terms are advancing.',
    imageUrl: 'https://e0.365dm.com/guehi.jpg',
    sourceName: 'Sky Sports',
    sourceLang: 'en',
  });

  // Polish translated/native story about the exact same player (inflected Polish surname)
  const polishWirtz = parseRawRssItemToTransfer({
    title: 'Bayern Monachium złożył ofertę transferową za Floriana Wirtza',
    link: 'https://transfery.info/aktualnosci/bayern-wirtz-oferta',
    pubDate: nowIso,
    description: 'Transfery.info podaje szczegóły negocjacji.',
    sourceName: 'Transfery.info',
    sourceLang: 'pl',
  });

  const englishWirtz = parseRawRssItemToTransfer({
    title: 'Manchester City submit transfer bid for Florian Wirtz',
    link: 'https://www.theguardian.com/football/city-florian-wirtz-bid',
    pubDate: nowIso,
    description: 'City want Wirtz to replace De Bruyne.',
    sourceName: 'The Guardian',
    sourceLang: 'en',
  });

  // Distinct player -> MUST survive
  const distinctNico = parseRawRssItemToTransfer({
    title: 'Arsenal ready to trigger Nico Williams release clause',
    link: 'https://www.bbc.com/sport/football/arsenal-nico-williams',
    pubDate: nowIso,
    description: 'Arsenal push for Athletic winger.',
    sourceName: 'BBC Sport',
    sourceLang: 'en',
  });

  // Verify player signature lock matches Polish declensions ("Floriana Wirtza" === "Florian Wirtz")
  const plSig = extractTransferPlayerSignatures(polishWirtz)[0];
  const enSig = extractTransferPlayerSignatures(englishWirtz)[0];
  assert.ok(plSig && enSig);
  assert.equal(areSamePlayerSignatures(plSig, enSig), true);
  assert.equal(extractTransferPlayerLockKey(romanoGuehi), 'marc guehi');

  const deduped = deduplicateTransfers([
    lowTierGuehi,
    romanoGuehi,
    polishWirtz,
    englishWirtz,
    distinctNico,
  ]);

  // 5 input items covering 3 players -> MUST output strictly 3 cards (1 per player!)
  assert.equal(deduped.length, 3);

  // For Marc Guehi: Tier-1 Fabrizio Romano (Sky Sports + photo) MUST beat 90min!
  assert.equal(deduped.some((t) => t.id === romanoGuehi.id), true);
  assert.equal(deduped.some((t) => t.id === lowTierGuehi.id), false);

  // For Florian Wirtz: Polish Transfery.info beats Guardian at equal non-insider tier
  assert.equal(deduped.some((t) => t.id === polishWirtz.id), true);
  assert.equal(deduped.some((t) => t.id === englishWirtz.id), false);

  // Distinct player survives
  assert.equal(deduped.some((t) => t.id === distinctNico.id), true);

  // Exactly one spotlight card is flagged
  assert.equal(deduped.filter((t) => t.isSpotlight).length, 1);
});
