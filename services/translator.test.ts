import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyPolishFootballGlossary,
  cleanRawText,
  cleanupStutteredPolish,
  getArticleDisplayBody,
  getArticleDisplaySummary,
  getArticleDisplayTitle,
  getTransferDisplaySummary,
  getTransferDisplayTitle,
  isNativePolishText,
  isValidTranslationResult,
  parseGoogleTranslatePayload,
  purgeLegacyTranslationAndFeedCaches,
  splitTextIntoChunks,
  translateArticlesBatchFree,
  translateText,
  translateTransferFree,
  TRANSLATION_CACHE_KEY,
} from './translator';
import type { NewsArticle, TransferRumor } from '../src/types/portal';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

test('purgeLegacyTranslationAndFeedCaches wipes old v1-v7 feed/transfer/match & pitchpulse_espn_matches_v5 keys while preserving v8 and user data', () => {
  const storage = createMemoryStorage();
  storage.setItem('pitchpulse_free_translations_v1', '{"old":true}');
  storage.setItem('pitchpulse_direct_feeds_v6', '{"old":true}');
  storage.setItem('velogoal_trans_v4', '{"old":true}');
  storage.setItem('velogoal_feeds_v3', '{"old":true}');
  storage.setItem('velogoal_feeds_v6', '{"old":true}');
  storage.setItem('velogoal_feeds_v7', '{"old":true}');
  storage.setItem('velogoal_transfers_v7', '{"old":true}');
  storage.setItem('pitchpulse_espn_matches_v4', '{"old":true}');
  storage.setItem('pitchpulse_espn_matches_v5', '{"old":true}');
  storage.setItem('velogoal_matches_v7', '{"old":true}');
  storage.setItem(TRANSLATION_CACHE_KEY, '{"fresh":true}');
  storage.setItem('velogoal_feeds_v8', '{"fresh":true}');
  storage.setItem('velogoal_transfers_v8', '{"fresh":true}');
  storage.setItem('velogoal_matches_v8', '{"fresh":true}');
  storage.setItem('pitchpulse_user_clubs_v1', '["bayern"]');

  const removedCount = purgeLegacyTranslationAndFeedCaches(storage);
  assert.equal(removedCount, 10);
  assert.equal(storage.getItem('pitchpulse_free_translations_v1'), null);
  assert.equal(storage.getItem('pitchpulse_direct_feeds_v6'), null);
  assert.equal(storage.getItem('velogoal_trans_v4'), null);
  assert.equal(storage.getItem('velogoal_feeds_v3'), null);
  assert.equal(storage.getItem('velogoal_feeds_v6'), null);
  assert.equal(storage.getItem('velogoal_feeds_v7'), null);
  assert.equal(storage.getItem('velogoal_transfers_v7'), null);
  assert.equal(storage.getItem('pitchpulse_espn_matches_v4'), null);
  assert.equal(storage.getItem('pitchpulse_espn_matches_v5'), null);
  assert.equal(storage.getItem('velogoal_matches_v7'), null);
  assert.equal(storage.getItem(TRANSLATION_CACHE_KEY), '{"fresh":true}');
  assert.equal(storage.getItem('velogoal_feeds_v8'), '{"fresh":true}');
  assert.equal(storage.getItem('velogoal_transfers_v8'), '{"fresh":true}');
  assert.equal(storage.getItem('velogoal_matches_v8'), '{"fresh":true}');
  assert.equal(storage.getItem('pitchpulse_user_clubs_v1'), '["bayern"]');
});

test('cleanRawText strips HTML tags, script/style, CDATA, decodes entities, and collapses whitespace', () => {
  const dirty =
    '<![CDATA[<p>Arsenal&#8217;s &ldquo;new&rdquo; bid &amp; Bayern&rsquo;s reply &ndash; &quot;Done deal&quot;!</p><script>alert(1)</script><img src="x" />   <a href="#">Read&#039;s&nbsp;more</a>]]>';
  const cleaned = cleanRawText(dirty);
  assert.ok(cleaned.includes('Arsenal’s "new" bid & Bayern\'s reply – "Done deal"!'));
  assert.ok(cleaned.includes("Read's more"));
  assert.ok(!cleaned.includes('<p>'));
  assert.ok(!cleaned.includes('&amp;'));
  assert.ok(!cleaned.includes('&#8217;'));
  assert.ok(!cleaned.includes('&ndash;'));
  assert.ok(!cleaned.includes('alert(1)'));
});

test('isNativePolishText detects Polish RSS domains and Polish diacritics accurately', () => {
  assert.equal(
    isNativePolishText('Transfer w Ekstraklasie', 'https://www.meczyki.pl/newsy/123', 'Meczyki.pl'),
    true
  );
  assert.equal(
    isNativePolishText('Oficjalnie: nowy napastnik', 'https://transfery.info/aktualnosci/1', 'Transfery.info'),
    true
  );
  assert.equal(
    isNativePolishText('Piłkarz zdobył bramkę w końcówce meczu'),
    true
  );
  assert.equal(
    isNativePolishText('Bayern Munich agree deal for striker', 'https://www.bbc.com/sport/football/1', 'BBC Sport'),
    false
  );
});

test('applyPolishFootballGlossary and cleanupStutteredPolish fix awkward literal & stuttered translations', () => {
  const awkward =
    'Bramkarz zachował czyste prześcieradło, menedżer pochwalił strzał na cel, a obrońca dostał czerwona karta i żółta karta po powrocie z pożyczka.';
  const polished = applyPolishFootballGlossary(awkward);
  assert.ok(polished.includes('czyste konto'));
  assert.ok(polished.includes('trener'));
  assert.ok(polished.includes('celny strzał'));
  assert.ok(polished.includes('czerwona kartka'));
  assert.ok(polished.includes('żółta kartka'));
  assert.ok(polished.includes('wypożyczenie'));
  assert.ok(!polished.includes('czyste prześcieradło'));

  assert.equal(
    cleanupStutteredPolish('Haaland podwójny Haaland daje Manchesterowi City zwycięstwo'),
    'Dublet Haalanda daje Manchesterowi City zwycięstwo'
  );
  assert.equal(
    cleanupStutteredPolish('Salah podwójny zapewnia Liverpoolowi komplet punktów'),
    'Dublet Salaha zapewnia Liverpoolowi komplet punktów'
  );
  assert.equal(
    cleanupStutteredPolish('Manchester City City wygrywa ważny mecz mecz'),
    'Manchester City wygrywa ważny mecz'
  );
});

test('splitTextIntoChunks enforces strict < 450 character chunks along sentence boundaries', () => {
  const longText = Array.from(
    { length: 12 },
    (_, i) => `Sentence number ${i + 1} describes a crucial tactical adjustment during the second half of the Champions League match.`
  ).join(' ');
  const chunks = splitTextIntoChunks(longText, 440);
  assert.ok(chunks.length >= 3);
  for (const chunk of chunks) {
    assert.ok(chunk.length <= 440, `Chunk too long: ${chunk.length}`);
  }
});

test('parseGoogleTranslatePayload concatenates ALL returned translation segments', () => {
  const payload = [
    [
      ['Arsenal wygrał ', 'Arsenal won '],
      ['ważny mecz ', 'a huge match '],
      ['w Londynie.', 'in London.'],
    ],
    null,
    'en',
  ];
  assert.equal(
    parseGoogleTranslatePayload(payload),
    'Arsenal wygrał ważny mecz w Londynie.'
  );
});

test('translateText uses 3-layer fallback (Google gtx -> MyMemory -> AllOrigins) and NEVER caches failures', async () => {
  const storage = createMemoryStorage();
  const visited: string[] = [];

  // Scenario A: Google gtx fails -> MyMemory returns quota warning -> AllOrigins Google succeeds
  const fallbackFetch: typeof fetch = (async (input: string | URL | Request) => {
    const url = String(input);
    visited.push(url);
    if (url.startsWith('https://translate.googleapis.com/')) {
      return new Response('Too Many Requests', { status: 429 });
    }
    if (url.startsWith('https://api.mymemory.translated.net/')) {
      return new Response(
        JSON.stringify({
          responseStatus: 200,
          responseData: {
            translatedText: 'MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS',
          },
        }),
        { status: 200 }
      );
    }
    if (url.startsWith('https://api.allorigins.win/raw?url=')) {
      return new Response(
        JSON.stringify([[['Bayern Monachium podpisuje nowy kontrakt', 'Bayern Munich sign new contract']]]),
        { status: 200 }
      );
    }
    return new Response('', { status: 500 });
  }) as typeof fetch;

  const res = await translateText('Bayern Munich sign new contract', 'pl', {
    fetchImpl: fallbackFetch,
    storage,
    batchPauseMs: 0,
  });
  assert.equal(res.translated, true);
  assert.equal(res.text, 'Bayern Monachium podpisuje nowy kontrakt');
  assert.equal(visited.length, 3);

  // Second call hits v4 localStorage cache directly without network calls
  const cachedRes = await translateText('Bayern Munich sign new contract', 'pl', {
    fetchImpl: (async () => {
      throw new Error('Should not call network on cached entry');
    }) as typeof fetch,
    storage,
    batchPauseMs: 0,
  });
  assert.equal(cachedRes.translated, true);
  assert.equal(cachedRes.text, 'Bayern Monachium podpisuje nowy kontrakt');

  // Scenario B: All 3 providers fail -> MUST NOT cache broken/identical text
  const failingFetch: typeof fetch = (async () =>
    new Response('error', { status: 503 })) as typeof fetch;
  const failRes = await translateText('Chelsea target new goalkeeper', 'pl', {
    fetchImpl: failingFetch,
    storage,
    batchPauseMs: 0,
  });
  assert.equal(failRes.translated, false);
  assert.equal(failRes.text, 'Chelsea target new goalkeeper');

  const rawCache = storage.getItem(TRANSLATION_CACHE_KEY) || '{}';
  assert.ok(
    !rawCache.includes('Chelsea target new goalkeeper'),
    'Failed translation must NEVER be saved to localStorage'
  );
  assert.equal(
    isValidTranslationResult('Chelsea target new goalkeeper', 'Chelsea target new goalkeeper'),
    false
  );
});

test('translateArticlesBatchFree translates priority articles first and populates titlePl/summaryPl/bodyPl', async () => {
  const storage = createMemoryStorage();
  const translatedOrder: string[] = [];

  const mockFetch: typeof fetch = (async (input: string | URL | Request) => {
    const url = String(input);
    const q = new URL(url).searchParams.get('q') || '';
    return new Response(JSON.stringify([[[`PL: ${q}`, q]]]), { status: 200 });
  }) as typeof fetch;

  const makeArticle = (id: string, title: string): NewsArticle => ({
    id,
    leagueId: 'premier-league',
    clubIds: ['arsenal'],
    keywords: ['Arsenal'],
    isHero: id === 'hero-art',
    isBreaking: false,
    useTacticalVisual: true,
    imageAlt: { pl: title, en: title },
    publishedAgo: { pl: '10 min temu', en: '10m ago' },
    minutesAgo: 10,
    title: { pl: title, en: title },
    highlightWord: { pl: 'Arsenal', en: 'Arsenal' },
    teaser: { pl: `Teaser for ${title}`, en: `Teaser for ${title}` },
    summary: { pl: `Full body for ${title}.`, en: `Full body for ${title}.` },
    takeaways: { pl: [], en: [] },
    sourceName: 'BBC Sport',
    sourceUrl: `https://bbc.co.uk/${id}`,
    originalLang: 'en',
  });

  const articles = [
    makeArticle('older-1', 'Older story one'),
    makeArticle('hero-art', 'Hero breaking story'),
    makeArticle('older-2', 'Older story two'),
  ];

  const result = await translateArticlesBatchFree(articles, 'pl', {
    concurrency: 1,
    batchPauseMs: 0,
    priorityIds: ['hero-art'],
    fetchImpl: mockFetch,
    storage,
    onItemTranslated: (item) => {
      translatedOrder.push(item.id);
    },
  });

  assert.equal(translatedOrder[0], 'hero-art');
  const hero = result.find((a) => a.id === 'hero-art')!;
  assert.equal(hero.titlePl, 'PL: Hero breaking story');
  assert.equal(hero.summaryPl, 'PL: Teaser for Hero breaking story');
  assert.equal(hero.bodyPl, 'PL: Full body for Hero breaking story.');
  assert.equal(getArticleDisplayTitle(hero, 'pl'), 'PL: Hero breaking story');
  assert.equal(getArticleDisplaySummary(hero, 'pl'), 'PL: Teaser for Hero breaking story');
  assert.equal(getArticleDisplayBody(hero, 'pl'), 'PL: Full body for Hero breaking story.');
});

test('translateTransferFree populates titlePl/summaryPl and fixes display helpers', async () => {
  const storage = createMemoryStorage();
  const mockFetch: typeof fetch = (async (input: string | URL | Request) => {
    const url = String(input);
    const q = new URL(url).searchParams.get('q') || '';
    return new Response(JSON.stringify([[[`PL: ${q}`, q]]]), { status: 200 });
  }) as typeof fetch;

  const rumor: TransferRumor = {
    id: 'tr-1',
    playerName: 'Liverpool agree loan deal for striker',
    headline: {
      pl: 'Liverpool agree loan deal for striker',
      en: 'Liverpool agree loan deal for striker',
    },
    position: 'TIER 1–2',
    status: 'rumor',
    fromClubId: 'liverpool',
    toClubId: 'arsenal',
    fee: { pl: 'Wypożyczenie', en: 'Loan deal' },
    reliability: 8,
    sourceNote: {
      pl: 'Sky Sports confirms loan talks are advanced.',
      en: 'Sky Sports confirms loan talks are advanced.',
    },
    sourceName: 'Sky Sports',
    sourceUrl: 'https://skysports.com/football/1',
    updatedAgo: { pl: '5 min temu', en: '5m ago' },
    keywords: ['Liverpool', 'Arsenal'],
    originalLang: 'en',
  };

  const translated = await translateTransferFree(rumor, 'pl', {
    fetchImpl: mockFetch,
    storage,
    batchPauseMs: 0,
  });

  assert.equal(translated.titlePl, 'PL: Liverpool agree loan deal for striker');
  assert.equal(translated.summaryPl, 'PL: Sky Sports confirms loan talks are advanced.');
  assert.equal(translated.translatedLangs?.pl, true);
  assert.equal(
    getTransferDisplayTitle(translated, 'pl'),
    'PL: Liverpool agree loan deal for striker'
  );
  assert.equal(
    getTransferDisplaySummary(translated, 'pl'),
    'PL: Sky Sports confirms loan talks are advanced.'
  );
});
