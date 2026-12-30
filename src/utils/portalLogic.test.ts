import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  areNearDuplicateStories,
  cleanRssText,
  curateTopNews,
  curateVipDailyNews,
  detectClubTag,
  isHighQualityArticle,
  isMinorRegionalStory,
  isStrictlyMensFootball,
  stripAllHtml,
} from '../../api/_lib/newsFilter.ts';
import {
  readImageDimensions,
  upgradePhotoUrlToHd,
} from '../../api/_lib/photoResolver.ts';
import {
  buildDaily4Caption,
  buildDaily4OgImageUrls,
} from '../../api/_lib/instagram.ts';
import {
  fitCleanText,
  fitCompleteSentence,
  fitNoEllipsisHeadline,
  normalizePolishFootballPhrases,
  truncateWords,
} from '../../api/_lib/translatePl.ts';
import {
  isWomensFootballItem,
  isWomensFootballText,
  isWomensFootballUrl,
} from '../../services/mensFootballFilter.ts';
import { evaluateBetOutcome } from './betSettlement.ts';
import {
  addUniqueKeyword,
  filterNewsArticles,
  getReliabilityTone,
  matchesKeywords,
} from './portalLogic.ts';
import {
  findNextFollowedClubMatch,
  formatClubMatchSnippet,
  getFollowedClubMatchInfo,
  prioritizeFollowedMatches,
  resolvePrimaryFollowedClub,
} from './myClubHelpers.ts';
import { CLUBS_BY_ID, DEFAULT_FOLLOWED_CLUBS } from '../data/catalog.ts';
import {
  calculateSlipTotals,
  computeJournalStats,
  type JournalSlip,
  type SlipLeg,
} from './analyticalTools.ts';
import { isMarqueeMatch } from './matchSchedule.ts';
import { extractStrictTldrBullets } from './readerBookmarks.ts';
import ogHandler from '../../api/og.ts';
import type { MatchPick, NewsArticle } from '../types/portal.ts';

test('mensFootballFilter rejects women leagues, URLs, and players while keeping men football', () => {
  assert.equal(
    isWomensFootballUrl('https://www.bbc.co.uk/sport/football/womens/articles/123'),
    true
  );
  assert.equal(
    isWomensFootballText('Chelsea Women win Barclays WSL title race'),
    true
  );
  assert.equal(
    isWomensFootballItem({
      title: 'Ewa Pajor scores hat-trick in Liga F clash',
      sourceUrl: 'https://example.com/news/liga-f',
    }),
    true
  );
  assert.equal(
    isWomensFootballItem({
      title: 'Reprezentacja kobiet zagra w eliminacjach Euro',
      sourceUrl: 'https://example.com/pilka-kobiet',
    }),
    true
  );

  // Men's football stories MUST pass
  assert.equal(
    isWomensFootballItem({
      title: 'Real Madrid defeat Bayern Munich 2-1 in Champions League semi-final',
      description: 'Vinicius Junior and Jude Bellingham shine at Santiago Bernabeu.',
      sourceUrl: 'https://feeds.bbci.co.uk/sport/football/champions-league',
    }),
    false
  );
  assert.equal(
    isWomensFootballItem({
      title: 'Lech Poznań wygrywa hit Ekstraklasy z Legią Warszawa',
      sourceUrl: 'https://www.meczyki.pl/newsy/ekstraklasa',
    }),
    false
  );
});

test('evaluateBetOutcome grades finished matches accurately for 1X2, BTTS, Over/Under, and Double Chance', () => {
  // 1X2 winner
  assert.equal(
    evaluateBetOutcome('Wygrana: Arsenal (1)', 3, 1, 'Arsenal', 'Chelsea'),
    'won'
  );
  assert.equal(
    evaluateBetOutcome('Wygrana: Chelsea (2)', 3, 1, 'Arsenal', 'Chelsea'),
    'lost'
  );

  // Double chance
  assert.equal(
    evaluateBetOutcome('Podwójna szansa 1X (Arsenal)', 1, 1, 'Arsenal', 'Chelsea'),
    'won'
  );
  assert.equal(
    evaluateBetOutcome('Podwójna szansa 1X (Arsenal)', 0, 2, 'Arsenal', 'Chelsea'),
    'lost'
  );

  // Over / Under 2.5 goals
  assert.equal(evaluateBetOutcome('Powyżej 2.5 gola', 2, 1), 'won');
  assert.equal(evaluateBetOutcome('Powyżej 2.5 gola', 1, 1), 'lost');
  assert.equal(evaluateBetOutcome('Poniżej 2.5 gola', 1, 0), 'won');

  // BTTS
  assert.equal(evaluateBetOutcome('Obie strzelą (BTTS)', 2, 1), 'won');
  assert.equal(evaluateBetOutcome('Obie strzelą (BTTS)', 2, 0), 'lost');

  // Combo bet
  assert.equal(
    evaluateBetOutcome('Wygrana: Arsenal + Powyżej 2.5 gola', 3, 1, 'Arsenal', 'Chelsea'),
    'won'
  );
  assert.equal(
    evaluateBetOutcome('Wygrana: Arsenal + Powyżej 2.5 gola', 1, 0, 'Arsenal', 'Chelsea'),
    'lost'
  );

  // Unfinished or missing score returns unknown (never guesses)
  assert.equal(evaluateBetOutcome('Powyżej 2.5 gola', null, null), 'unknown');
});

test('truncateWords never cuts words in half and appends clean ellipsis', () => {
  assert.equal(truncateWords('Short headline', 50), 'Short headline');

  const truncated = truncateWords(
    'Real Madrid and Manchester City battle for Champions League semi-final spot',
    35
  );
  assert.equal(truncated.endsWith('…'), true);
  assert.equal(truncated.length <= 36, true);
  // Ensure the word before ellipsis is a complete word from the input ("City", not "Cit" or "batt")
  const withoutEllipsis = truncated.slice(0, -1);
  assert.equal(withoutEllipsis, 'Real Madrid and Manchester City');
});

test('portalLogic keyword & reliability helpers and analyticalTools slip math', () => {
  assert.equal(getReliabilityTone(9), 'high');
  assert.equal(getReliabilityTone(6), 'medium');
  assert.equal(getReliabilityTone(3), 'low');

  const kw = addUniqueKeyword(['Lewandowski'], '  lewandowski  ');
  assert.deepEqual(kw, ['Lewandowski']);
  const kw2 = addUniqueKeyword(kw, 'Yamal');
  assert.deepEqual(kw2, ['Lewandowski', 'Yamal']);
  assert.equal(matchesKeywords(['Lamine Yamal scores'], kw2), true);

  const leg: SlipLeg = {
    id: 'm1::over25',
    matchId: 'm1',
    matchLabel: 'Arsenal vs Chelsea',
    leagueLabel: { pl: 'Premier League', en: 'Premier League' },
    marketLabel: { pl: 'Powyżej 2.5 gola', en: 'Over 2.5 goals' },
    odds: 2.0,
    addedAt: '2026-12-24T12:00:00.000Z',
  };
  const totals = calculateSlipTotals([leg], 100, true);
  assert.equal(totals.totalOdds, 2);
  assert.equal(totals.potentialReturn, 176);

  const slips: JournalSlip[] = [
    {
      id: 's1',
      createdAt: '2026-12-24T12:00:00.000Z',
      legs: [leg],
      stake: 100,
      totalOdds: 2.0,
      applyPolishTax: false,
      potentialReturn: 200,
      status: 'won',
    },
    {
      id: 's2',
      createdAt: '2026-12-23T12:00:00.000Z',
      legs: [leg],
      stake: 100,
      totalOdds: 2.0,
      applyPolishTax: false,
      potentialReturn: 200,
      status: 'lost',
    },
  ];
  const stats = computeJournalStats(slips);
  assert.equal(stats.settledSlips, 2);
  assert.equal(stats.wonSlips, 1);
  assert.equal(stats.lostSlips, 1);
  assert.equal(stats.winRatePct, 50);
  assert.equal(stats.totalProfit, 0);
});

test('News Intelligence Filter 2.0 blocks women/youth/junk, merges near-duplicates by quality, and ranks fresh high-impact first', () => {
  // 1. Strict men's-only & non-soccer blocker
  assert.equal(
    isStrictlyMensFootball({
      title: 'Aitana Bonmati shines in UWCL quarter-final',
      url: 'https://example.com/football/uwcl',
    }),
    false
  );
  assert.equal(
    isStrictlyMensFootball({
      title: 'Chelsea U21 academy striker joins Championship side',
    }),
    false
  );
  assert.equal(
    isStrictlyMensFootball({
      title: 'Formula 1: Ferrari unveil new car ahead of season',
    }),
    false
  );
  assert.equal(
    isStrictlyMensFootball({
      title: 'Real Madrid agree new contract with Jude Bellingham',
      url: 'https://feeds.bbci.co.uk/sport/football/articles/real-madrid',
    }),
    true
  );

  // 2. Junk & clickbait blocker + RSS artifact cleaning
  assert.equal(
    isHighQualityArticle({ title: 'LIVE: Transfer Centre LIVE updates and Paper Talk' }),
    false
  );
  assert.equal(
    isHighQualityArticle({ title: 'FPL tips: Predicted XI and how to watch Premier League' }),
    false
  );
  assert.equal(
    cleanRssText('<b>Arsenal</b> &amp; Real Madrid battle for striker &#39;soon&#39; - BBC Sport', true),
    "Arsenal & Real Madrid battle for striker 'soon'"
  );

  // 3. Near-duplicate merger keeps single best-quality version & freshness/impact beats stale 4-day news
  const nowMs = Date.parse('2026-12-26T16:00:00Z');
  const dupA = {
    id: 'blog',
    title: 'Arsenal close to completing Martin Zubimendi transfer deal',
    description: 'Short note.',
    sourceName: 'Random Blog',
    publishedAt: '2026-12-26T14:00:00Z',
  };
  const dupB = {
    id: 'bbc',
    title: 'Arsenal close to signing Martin Zubimendi in summer transfer deal - BBC Sport',
    description:
      'Arsenal have reached an advanced agreement to sign Real Sociedad midfielder Martin Zubimendi after triggering his release clause.',
    sourceName: 'BBC Sport',
    imageUrl: 'https://ichef.bbci.co.uk/onesport/cps/1024/photo.jpg',
    publishedAt: '2026-12-26T14:30:00Z',
  };
  assert.equal(areNearDuplicateStories(dupA, dupB), true);

  const staleOld = {
    id: 'stale',
    title: 'Official: Real Madrid sign Mbappe contract extension',
    description: 'Four day old story with huge keywords.',
    sourceName: 'BBC Sport',
    imageUrl: 'https://ichef.bbci.co.uk/onesport/cps/1024/old.jpg',
    publishedAt: '2026-12-22T10:00:00Z',
  };

  const curated = curateTopNews([staleOld, dupA, dupB], { nowMs });
  assert.equal(curated.length, 2);
  assert.equal(curated[0].id, 'bbc');
  assert.equal(curated[1].id, 'stale');
});

test("isStrictlyMensFootball rejects women's, youth, and non-football titles while accepting men's football", () => {
  const rejected = [
    'Sam Kerr signs WSL deal',
    'Chelsea Women beat Arsenal in UWCL',
    'NWSL playoffs',
    'U19 Euro qualifier',
    'F1 Monaco GP',
  ];
  for (const title of rejected) {
    assert.equal(
      isStrictlyMensFootball({ title }),
      false,
      `Expected isStrictlyMensFootball to reject: "${title}"`
    );
  }

  const accepted = [
    'Real Madrid sign defender',
    'Cristiano Ronaldo scores for Al-Nassr',
    'Lionel Messi Inter Miami MLS',
    'Bayern Munich Bundesliga',
  ];
  for (const title of accepted) {
    assert.equal(
      isStrictlyMensFootball({ title }),
      true,
      `Expected isStrictlyMensFootball to accept: "${title}"`
    );
  }
});

test('isHighQualityArticle rejects live blogs, videos, betting promos, and podcasts while accepting real news', () => {
  const rejected = [
    'LIVE: Transfer Deadline Day',
    'Watch: Manager press conference',
    'Premier League betting tips & free bets',
    'Football Podcast episode 44',
  ];
  for (const title of rejected) {
    assert.equal(
      isHighQualityArticle({ title }),
      false,
      `Expected isHighQualityArticle to reject: "${title}"`
    );
  }

  const accepted = [
    'Real Madrid agree fee to sign Premier League defender on five-year contract',
    'Barcelona defeat Bayern Munich 3-1 in Champions League group stage clash',
    'Oficjalnie: Robert Lewandowski przedłuża kontrakt z FC Barceloną do 2027 roku',
  ];
  for (const title of accepted) {
    assert.equal(
      isHighQualityArticle({ title }),
      true,
      `Expected isHighQualityArticle to accept: "${title}"`
    );
  }
});

test('curateTopNews collapses 3 near-duplicate transfer headlines (Sky Sports, BBC, Goal) into 1 highest-quality item', () => {
  const nowMs = Date.parse('2026-12-26T16:00:00Z');
  const fromGoal = {
    id: 'goal',
    title: 'Real Madrid agree transfer deal to sign Marc Guehi from Crystal Palace - Goal.com',
    description: 'Real Madrid want Guehi.',
    sourceName: 'Goal',
    publishedAt: '2026-12-26T14:00:00Z',
  };
  const fromSky = {
    id: 'sky',
    title: 'Real Madrid agree deal to sign defender Marc Guehi from Crystal Palace - Sky Sports',
    description: 'Real Madrid have reached an agreement in principle for defender Marc Guehi.',
    sourceName: 'Sky Sports',
    imageUrl: 'https://e0.365dm.com/26/12/1600x900/skysports-guehi.jpg',
    publishedAt: '2026-12-26T14:20:00Z',
  };
  const fromBbc = {
    id: 'bbc',
    title: 'Real Madrid complete transfer agreement to sign Marc Guehi from Crystal Palace - BBC Sport',
    description:
      'Real Madrid have finalised a five-year contract agreement to sign England defender Marc Guehi from Crystal Palace in a landmark winter transfer window move.',
    sourceName: 'BBC Sport',
    imageUrl: 'https://ichef.bbci.co.uk/onesport/cps/1024/guehi-real-madrid.jpg',
    publishedAt: '2026-12-26T14:40:00Z',
  };

  const curated = curateTopNews([fromGoal, fromSky, fromBbc], { nowMs });
  assert.equal(curated.length, 1);
  assert.equal(curated[0].id, 'bbc');
});

test('evaluateBetOutcome returns exact won/lost results for 1, X, 2, 1X, Over 2.5, and BTTS', () => {
  // 1 (Home win)
  assert.equal(evaluateBetOutcome('1', 2, 1), 'won');
  assert.equal(evaluateBetOutcome('1', 1, 1), 'lost');
  assert.equal(evaluateBetOutcome('1', 0, 2), 'lost');

  // X (Draw)
  assert.equal(evaluateBetOutcome('X', 1, 1), 'won');
  assert.equal(evaluateBetOutcome('X', 2, 1), 'lost');

  // 2 (Away win)
  assert.equal(evaluateBetOutcome('2', 1, 3), 'won');
  assert.equal(evaluateBetOutcome('2', 2, 2), 'lost');

  // 1X (Home or Draw)
  assert.equal(evaluateBetOutcome('1X', 2, 0), 'won');
  assert.equal(evaluateBetOutcome('1X', 1, 1), 'won');
  assert.equal(evaluateBetOutcome('1X', 1, 2), 'lost');

  // Over 2.5
  assert.equal(evaluateBetOutcome('Over 2.5', 2, 1), 'won');
  assert.equal(evaluateBetOutcome('Over 2.5', 1, 1), 'lost');

  // BTTS
  assert.equal(evaluateBetOutcome('BTTS', 2, 1), 'won');
  assert.equal(evaluateBetOutcome('BTTS', 2, 0), 'lost');
});

test('fitCleanText and truncateWords never cut Polish words mid-word', () => {
  const polishText =
    'Reprezentacja Polski przygotowuje się do najważniejszego spotkania eliminacyjnego w Warszawie. ' +
    'Robert Lewandowski i Piotr Zieliński przeprowadzili pełny trening taktyczny na PGE Narodowym, ' +
    'a selekcjoner zapowiedział ofensywne ustawienie przeciwko wymagającemu rywalowi.';
  const originalWords = polishText.split(/\s+/);

  const assertWholeWordsOnly = (output: string, maxBudget: number, label: string) => {
    assert.ok(output.length > 0, `${label} should be non-empty`);
    const body = output.endsWith('…') ? output.slice(0, -1) : output;
    assert.ok(body.length <= maxBudget, `${label} exceeded budget (${body.length} > ${maxBudget})`);
    const outWords = body.split(/\s+/).filter(Boolean);
    assert.ok(outWords.length > 0, `${label} should retain at least one full word`);
    for (let i = 0; i < outWords.length; i += 1) {
      const expected = originalWords[i].replace(/[,.:;\-–—]+$/g, '');
      const actual = outWords[i].replace(/[,.:;\-–—]+$/g, '');
      assert.equal(
        actual,
        expected,
        `${label} cut Polish word #${i}: got "${outWords[i]}" vs "${originalWords[i]}"`
      );
    }
  };

  for (const limit of [40, 65, 95, 130, 180]) {
    const truncated = truncateWords(polishText, limit);
    assert.equal(truncated.endsWith('…'), true);
    assertWholeWordsOnly(truncated, limit, `truncateWords(${limit})`);

    const fitted = fitCleanText(polishText, limit);
    assertWholeWordsOnly(fitted, limit, `fitCleanText(${limit})`);
  }
});

test('Vercel Hobby 12-function budget guard: api/ contains at most 9 serverless functions', () => {
  const testDir = path.dirname(fileURLToPath(import.meta.url));
  const apiDir = path.resolve(testDir, '../../api');
  const serverlessFiles: string[] = [];

  const scanDir = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('_')) continue; // ignore _lib/ and private helper modules
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        scanDir(fullPath);
      } else if (
        entry.isFile() &&
        /\.(?:ts|tsx|js|mjs|cjs)$/i.test(entry.name) &&
        !/\.d\.ts$/i.test(entry.name) &&
        !/\.test\.(?:ts|tsx|js|mjs|cjs)$/i.test(entry.name)
      ) {
        serverlessFiles.push(path.relative(apiDir, fullPath));
      }
    }
  };

  scanDir(apiDir);
  const totalServerlessFunctions = serverlessFiles.length;
  assert.ok(totalServerlessFunctions > 0, 'Expected at least 1 serverless function in api/');
  assert.ok(
    totalServerlessFunctions <= 9,
    `Vercel Hobby budget exceeded! Found ${totalServerlessFunctions} functions (max 9): ${serverlessFiles.join(', ')}`
  );
});

test('isMarqueeMatch identifies European Cups plus Top-5, Ekstraklasa, Saudi Pro League, and MLS marquee fixtures', () => {
  assert.equal(isMarqueeMatch('Brest', 'Sturm Graz', 'ucl'), true);
  assert.equal(isMarqueeMatch('Arsenal', 'Fulham', 'premier-league'), true);
  assert.equal(isMarqueeMatch('Lech Poznań', 'Piast Gliwice', 'ekstraklasa'), true);
  assert.equal(isMarqueeMatch('Al-Nassr', 'Al-Fateh', 'saudi-pro-league'), true);
  assert.equal(isMarqueeMatch('Inter Miami CF', 'Orlando City', 'mls'), true);
  assert.equal(isMarqueeMatch('Brentford', 'Fulham', 'premier-league'), false);
  assert.equal(isMarqueeMatch('Al-Fayha', 'Al-Riyadh', 'saudi-pro-league'), false);
});

test('extractStrictTldrBullets extracts up to 3 clean Polish sentences, preserves abbreviations, and hides <2-sentence blurbs', () => {
  const baseArticle: NewsArticle = {
    id: 'art-1',
    leagueId: 'la-liga',
    clubIds: ['real-madrid'],
    category: 'news',
    title: { pl: 'Real Madryt potwierdza decyzję', en: 'Real Madrid confirm decision' },
    highlightWord: { pl: 'Real Madryt', en: 'Real Madrid' },
    teaser: { pl: 'Nowa umowa dla lidera środka pola.', en: 'New deal for midfield leader.' },
    summary: {
      pl: 'W 2026 r. Real Madryt przygotowuje nową umowę dla lidera środka pola. Klub rozmawia m.in. z agentem zawodnika w sprawie przedłużenia kontraktu. Decyzja ma zapaść przed startem fazy pucharowej Ligi Mistrzów.',
      en: 'In 2026 Real Madrid prepare a new deal.',
    },
    takeaways: { pl: [], en: [] },
    sourceName: 'BBC Sport',
    sourceUrl: 'https://www.bbc.co.uk/sport/football/123',
    publishedAgo: { pl: '10 min temu', en: '10m ago' },
    minutesAgo: 10,
    imageAlt: { pl: '', en: '' },
    isBreaking: false,
    keywords: [],
  };

  const bullets = extractStrictTldrBullets(baseArticle, 'pl');
  assert.equal(bullets.length, 3);
  assert.ok(bullets[0].includes('2026 r. Real Madryt'));
  assert.ok(bullets[1].includes('m.in. z agentem'));

  const shortArticle: NewsArticle = {
    ...baseArticle,
    id: 'art-short',
    summary: { pl: 'Jedno krótkie zdanie o wyniku dzisiejszego sparingu.', en: 'One short sentence.' },
  };
  assert.deepEqual(extractStrictTldrBullets(shortArticle, 'pl'), []);
});

test('api/og renders 9:16 match-story plus 4-slide daily4 and 3-slide standard modes without regressions', async () => {
  const invokeOg = async (url: string) => {
    let statusCode = 0;
    const headers: Record<string, string> = {};
    let payload: Buffer | string = '';
    const res = {
      status(code: number) {
        statusCode = code;
        return this;
      },
      setHeader(name: string, value: string) {
        headers[name.toLowerCase()] = value;
      },
      send(body: Buffer | string) {
        payload = body;
      },
    };
    await ogHandler({ url, headers: { host: 'velogoal.vercel.app' } }, res);
    return { statusCode, headers, payload };
  };

  // 1. 9:16 match-story mode
  const story = await invokeOg(
    '/api/og?mode=match-story&home=Real+Madrid&away=Barcelona&homeScore=2&awayScore=1&competition=La+Liga&status=KONIEC&homeColor=%23FEBE10&awayColor=%23A50044&date=26.12.2026'
  );
  assert.equal(story.statusCode, 200);
  assert.match(story.headers['content-type'] || '', /^image\/(png|jpeg|svg\+xml)/);
  assert.ok(Buffer.byteLength(story.payload) > 500);

  // 2. 4-slide daily4 mode (slides 1 and 4)
  const daily1 = await invokeOg(
    '/api/og?mode=daily4&slide=1&title=Hit+dnia+w+Lidze+Mistrzow&club=REAL+MADRYT'
  );
  assert.equal(daily1.statusCode, 200);
  assert.match(daily1.headers['content-type'] || '', /^image\/(png|jpeg|svg\+xml)/);

  const daily4 = await invokeOg('/api/og?mode=daily4&slide=4');
  assert.equal(daily4.statusCode, 200);
  assert.match(daily4.headers['content-type'] || '', /^image\/(png|jpeg|svg\+xml)/);

  // 3. 3-slide standard mode (slides 1, 2, 3)
  for (const slide of ['1', '2', '3']) {
    const res = await invokeOg(
      `/api/og?slide=${slide}&type=news&title=Arsenal+wygrywa+derby&description=Kanonierzy+dominowali+od+pierwszej+minuty.&club=ARSENAL`
    );
    assert.equal(res.statusCode, 200);
    assert.match(res.headers['content-type'] || '', /^image\/(png|jpeg|svg\+xml)/);
    assert.ok(Buffer.byteLength(res.payload) > 500);
  }
});

test('fetchJsonResilient retries once on 5xx/network drop, never retries 401/403/404, honors timeout and caller abort', async () => {
  const {
    fetchJsonResilient,
    FRIENDLY_CONNECTION_ERROR_PL,
    ResilientFetchError,
  } = await import('./fetchResilient.ts');

  // 1. Retries once on 503 and succeeds on 2nd attempt
  let calls503 = 0;
  const okAfterRetry = await fetchJsonResilient<{ ok: boolean }>('/api/test-503', {
    retryDelayMs: 5,
    fetchFn: async () => {
      calls503 += 1;
      if (calls503 === 1) {
        return new Response('Service Unavailable', { status: 503 });
      }
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    },
  });
  assert.equal(calls503, 2);
  assert.deepEqual(okAfterRetry, { ok: true });

  // 2. Retries once on network drop and succeeds on 2nd attempt
  let callsNet = 0;
  const okAfterNet = await fetchJsonResilient<{ items: number }>('/api/test-net', {
    retryDelayMs: 5,
    fetchFn: async () => {
      callsNet += 1;
      if (callsNet === 1) {
        throw new TypeError('Failed to fetch');
      }
      return new Response(JSON.stringify({ items: 7 }), { status: 200 });
    },
  });
  assert.equal(callsNet, 2);
  assert.deepEqual(okAfterNet, { items: 7 });

  // 3. NEVER retries 401, 403, or 404 and exposes friendly Polish message
  for (const status of [401, 403, 404]) {
    let calls4xx = 0;
    await assert.rejects(
      () =>
        fetchJsonResilient('/api/test-4xx', {
          retryDelayMs: 5,
          fetchFn: async () => {
            calls4xx += 1;
            return new Response('Error', { status });
          },
        }),
      (err: unknown) => {
        assert.ok(err instanceof ResilientFetchError);
        assert.equal(err.status, status);
        assert.equal(err.message, FRIENDLY_CONNECTION_ERROR_PL);
        return true;
      }
    );
    assert.equal(calls4xx, 1, `HTTP ${status} must not be retried`);
  }

  // 4. Aborts cleanly on caller AbortSignal without retrying
  const caller = new AbortController();
  let callsAbort = 0;
  caller.abort();
  await assert.rejects(
    () =>
      fetchJsonResilient('/api/test-abort', {
        signal: caller.signal,
        retryDelayMs: 5,
        fetchFn: async () => {
          callsAbort += 1;
          return new Response('{}', { status: 200 });
        },
      }),
    (err: unknown) => {
      assert.equal((err as { name?: string })?.name, 'AbortError');
      return true;
    }
  );
  assert.equal(callsAbort, 0);

  // 5. Enforces timeoutMs and surfaces friendly Polish error after retry
  let callsTimeout = 0;
  await assert.rejects(
    () =>
      fetchJsonResilient('/api/test-timeout', {
        timeoutMs: 25,
        retryDelayMs: 5,
        fetchFn: (_url, init) =>
          new Promise<Response>((_resolve, reject) => {
            callsTimeout += 1;
            init?.signal?.addEventListener('abort', () => {
              reject(new DOMException('Aborted', 'AbortError'));
            });
          }),
      }),
    (err: unknown) => {
      assert.ok(err instanceof ResilientFetchError);
      assert.equal(err.isTimeout, true);
      assert.equal(err.message, FRIENDLY_CONNECTION_ERROR_PL);
      return true;
    }
  );
  assert.equal(callsTimeout, 2);
});

test('newsUx filters Transfery, Liga Mistrzów, Polacy, Hity dnia accurately and computes word-count reading time & plural labels', async () => {
  const {
    NEWS_CATEGORY_PILLS,
    NEWS_PAGE_SIZE,
    estimateArticleReadingMinutes,
    filterArticlesByNewsCategory,
    formatNewsCountLabel,
    formatReadingTimeTag,
  } = await import('./newsUx.ts');

  assert.equal(NEWS_PAGE_SIZE, 15);
  assert.deepEqual(
    NEWS_CATEGORY_PILLS.map((p) => p.label.pl),
    ['Wszystkie', 'Transfery', 'Liga Mistrzów', 'Polacy', 'Hity dnia']
  );

  const makeArticle = (overrides: Partial<NewsArticle>): NewsArticle => ({
    id: overrides.id ?? 'a1',
    leagueId: overrides.leagueId ?? 'premier-league',
    clubIds: overrides.clubIds ?? [],
    keywords: overrides.keywords ?? [],
    imageAlt: { pl: '', en: '' },
    publishedAgo: { pl: '15 min temu', en: '15m ago' },
    minutesAgo: overrides.minutesAgo ?? 15,
    title: overrides.title ?? { pl: 'Tytuł testowy', en: 'Test title' },
    highlightWord: { pl: '', en: '' },
    teaser: overrides.teaser ?? { pl: 'Krótki opis', en: 'Short lead' },
    summary: overrides.summary ?? { pl: 'Krótki opis', en: 'Short lead' },
    takeaways: overrides.takeaways ?? { pl: [], en: [] },
    sourceName: overrides.sourceName ?? 'BBC Sport',
    sourceUrl: overrides.sourceUrl ?? 'https://example.com/a1',
    ...overrides,
  });

  const transferStory = makeArticle({
    id: 'tr1',
    title: {
      pl: 'Arsenal składa ofertę transferową i uruchamia klauzulę wykupu',
      en: 'Arsenal make cash offer to trigger release clause',
    },
    clubIds: ['arsenal'],
    sourceTier: 1,
    minutesAgo: 20,
  });

  const uclStory = makeArticle({
    id: 'ucl1',
    leagueId: 'ucl',
    title: {
      pl: 'Real Madryt wygrywa hit Ligi Mistrzów na Bernabeu',
      en: 'Real Madrid win Champions League clash at Bernabeu',
    },
    clubIds: ['real-madrid'],
    topScore: 78,
  });

  const polishStory = makeArticle({
    id: 'pl1',
    leagueId: 'la-liga',
    title: {
      pl: 'Robert Lewandowski z dubletem dla Barcelony, zachwyt w Hiszpanii',
      en: 'Robert Lewandowski scores brace for Barcelona',
    },
    clubIds: ['barcelona'],
    sourceTier: 1,
  });

  const ekstraklasaStory = makeArticle({
    id: 'ek1',
    leagueId: 'ekstraklasa',
    title: {
      pl: 'Lech Poznań pewnie pokonał rywala przy Bułgarskiej',
      en: 'Lech Poznan win at home',
    },
    clubIds: ['lech'],
    sourceTier: 2,
    minutesAgo: 900,
  });

  const minorStory = makeArticle({
    id: 'min1',
    leagueId: 'ligue-1',
    title: {
      pl: 'Remis w dolnej części tabeli Ligue 1 po spokojnym meczu',
      en: 'Quiet draw in lower half of Ligue 1',
    },
    clubIds: [],
    sourceTier: 3,
    topScore: 18,
    minutesAgo: 800,
  });

  const pool = [transferStory, uclStory, polishStory, ekstraklasaStory, minorStory];

  assert.equal(filterArticlesByNewsCategory(pool, 'all').length, 5);
  assert.deepEqual(
    filterArticlesByNewsCategory(pool, 'transfers').map((a) => a.id),
    ['tr1']
  );
  assert.deepEqual(
    filterArticlesByNewsCategory(pool, 'ucl').map((a) => a.id),
    ['ucl1']
  );
  // "cash offer" in transferStory must NOT false-match Matty Cash in Polacy
  assert.deepEqual(
    filterArticlesByNewsCategory(pool, 'polish').map((a) => a.id),
    ['pl1', 'ek1']
  );
  // Hity dnia matches top-scored / major Tier-1 club stories, not minor low-score story
  const hitsIds = filterArticlesByNewsCategory(pool, 'hits').map((a) => a.id);
  assert.ok(hitsIds.includes('ucl1'));
  assert.ok(hitsIds.includes('pl1'));
  assert.ok(!hitsIds.includes('min1'));

  // Reading time computed from real word count (~180 WPM)
  const shortArticle = makeArticle({
    title: { pl: 'Krótki news piłkarski', en: 'Short football news' },
    summary: { pl: 'Krótka depesza z boiska.', en: 'Short pitch update.' },
  });
  const mediumWords = Array.from({ length: 210 }, (_, i) => `słowo${i}`).join(' ');
  const mediumArticle = makeArticle({
    title: { pl: 'Dłuższa analiza taktyczna meczu', en: 'Longer tactical analysis' },
    summary: { pl: mediumWords, en: mediumWords },
  });
  assert.equal(estimateArticleReadingMinutes(shortArticle, 'pl'), 1);
  assert.equal(formatReadingTimeTag(estimateArticleReadingMinutes(shortArticle, 'pl')), '1 min');
  assert.equal(estimateArticleReadingMinutes(mediumArticle, 'pl'), 2);
  assert.equal(formatReadingTimeTag(estimateArticleReadingMinutes(mediumArticle, 'pl')), '2 min');

  // Polish & English live counter formatting
  assert.equal(formatNewsCountLabel(0, 'pl'), '0 newsów');
  assert.equal(formatNewsCountLabel(1, 'pl'), '1 news');
  assert.equal(formatNewsCountLabel(2, 'pl'), '2 newsy');
  assert.equal(formatNewsCountLabel(4, 'pl'), '4 newsy');
  assert.equal(formatNewsCountLabel(5, 'pl'), '5 newsów');
  assert.equal(formatNewsCountLabel(14, 'pl'), '14 newsów');
  assert.equal(formatNewsCountLabel(22, 'pl'), '22 newsy');
  assert.equal(formatNewsCountLabel(1, 'en'), '1 story');
  assert.equal(formatNewsCountLabel(14, 'en'), '14 stories');
});

test('api/og mode=daily916 renders all 5 vertical 1080x1920 templates cleanly with zero Satori errors and SSRF protection', async () => {
  const sharp = (await import('sharp')).default;
  const invokeOg = async (url: string) => {
    let statusCode = 0;
    const headers: Record<string, string> = {};
    let payload: Buffer | string = '';
    const res = {
      status(code: number) {
        statusCode = code;
        return this;
      },
      setHeader(name: string, value: string) {
        headers[name.toLowerCase()] = value;
      },
      send(body: Buffer | string) {
        payload = body;
      },
    };
    await ogHandler({ url, headers: { host: 'velogoal.vercel.app' } }, res);
    return { statusCode, headers, payload };
  };

  const satoriErrors: string[] = [];
  const origErr = console.error;
  console.error = (...args: unknown[]) => {
    const joined = args.map(String).join(' ');
    if (joined.includes('daily916')) satoriErrors.push(joined);
    origErr(...args);
  };

  try {
    const urls = [
      // 1. Cover (also tests SSRF guard rejecting private IP cleanly)
      '/api/og?mode=daily916&type=cover&num=1&total=5&date=26.12.2026&club=REAL+MADRYT&title=Real+Madryt+rozbija+rywala+w+hicie+Ligi+Mistrzow&subtitle=Krolewscy+dominowali+od+pierwszej+minuty+i+sa+blisko+awansu.&img=http://127.0.0.1/ssrf.jpg',
      // 2. News (with category pill & factual Polish copy)
      '/api/og?mode=daily916&type=news&num=2&total=5&badge=%E2%9A%A1+PILNE&club=ARSENAL&title=Arsenal+odwraca+losy+derbow+Londynu+w+koncowce+meczu&description=Kanonierzy+zdobyli+dwie+bramki+w+ostatnich+dziesieciu+minutach.+Zwyciestwo+umacnia+ich+na+pozycji+lidera+Premier+League.&source=BBC+Sport',
      // 3. Scores (5 compact matches)
      '/api/og?mode=daily916&type=scores&num=3&total=5&m1=Real+Madryt|2-1|Barcelona|La+Liga&m2=Arsenal|3-1|Chelsea|Premier+League&m3=Bayern|2-0|Dortmund|Bundesliga&m4=Inter|1-1|AC+Milan|Serie+A&m5=Lech+Poznan|3-0|Legia|Ekstraklasa',
      // 4. Transfer (OFICJALNIE + fee + from -> to)
      '/api/og?mode=daily916&type=transfer&num=4&total=5&from=Borussia+Dortmund&to=Real+Madryt&status=OFICJALNIE&fee=85+MLN+%E2%82%AC&title=Bellingham+oficjalnie+wzmacnia+srodek+pola+Krolewskich&description=Anglik+podpisal+szescioletni+kontrakt+i+od+razu+dolacza+do+zespolu+na+zgrupowaniu.',
      // 5. Outro (3 glass promo rows + engagement question)
      '/api/og?mode=daily916&type=outro&num=5&total=5&date=26.12.2026',
    ];

    for (const url of urls) {
      const res = await invokeOg(url);
      assert.equal(res.statusCode, 200, `Expected 200 for ${url}`);
      assert.match(res.headers['content-type'] || '', /^image\/(jpeg|png)$/);
      assert.ok(Buffer.isBuffer(res.payload) && res.payload.length > 5000);
      const meta = await sharp(res.payload).metadata();
      assert.equal(meta.width, 1080, `Expected width 1080 for ${url}`);
      assert.equal(meta.height, 1920, `Expected height 1920 for ${url}`);
    }

    assert.deepEqual(satoriErrors, [], `Expected zero Satori/daily916 render errors: ${satoriErrors.join('; ')}`);
  } finally {
    console.error = origErr;
  }
});

test('DailyStoriesStudio builds 6-slide vertical deck, reorders cleanly, encodes daily916 URLs, generates sanitized captions, and persists drafts via safeStorage', async () => {
  const studio = await import('../components/admin/DailyStoriesStudio.tsx');
  const {
    DAILY_STORIES_DRAFT_STORAGE_KEY,
    autoBuildDailyStoriesDeck,
    buildDaily916SlideUrl,
    buildDailyStoriesCaption,
    loadDailyStoriesDraft,
    moveSlideByOffset,
    saveDailyStoriesDraft,
  } = studio;

  const sampleArticles: NewsArticle[] = [
    {
      id: 'a1',
      leagueId: 'ucl',
      clubIds: ['real-madrid'],
      keywords: ['real'],
      isHero: true,
      isBreaking: true,
      imageUrl: 'https://cdn.example.com/real.jpg',
      imageAlt: { pl: 'Real', en: 'Real' },
      publishedAgo: { pl: '10 min', en: '10m' },
      minutesAgo: 10,
      title: { pl: 'Real Madryt demoluje rywala w hicie Ligi Mistrzów', en: 'Real wins' },
      highlightWord: { pl: 'Real', en: 'Real' },
      teaser: { pl: 'Królewscy wygrywają 3:0.', en: 'Real wins 3-0.' },
      summary: { pl: 'Królewscy dominowali od pierwszej minuty i wygrali 3:0.', en: 'Real won 3-0.' },
      takeaways: { pl: ['3 gole', 'Awans'], en: ['3 goals'] },
      sourceName: 'Meczyki.pl',
      sourceUrl: 'https://meczyki.pl/a1',
    },
    {
      id: 'a2',
      leagueId: 'premier-league',
      clubIds: ['arsenal'],
      keywords: ['arsenal'],
      imageUrl: 'https://cdn.example.com/arsenal.jpg',
      imageAlt: { pl: 'Arsenal', en: 'Arsenal' },
      publishedAgo: { pl: '25 min', en: '25m' },
      minutesAgo: 25,
      title: { pl: 'Arsenal odwraca losy derbów Londynu w końcówce', en: 'Arsenal comeback' },
      highlightWord: { pl: 'Arsenal', en: 'Arsenal' },
      teaser: { pl: 'Dwa gole w końcówce.', en: 'Late goals.' },
      summary: { pl: 'Kanonierzy zdobyli dwie bramki w ostatnich minutach.', en: 'Gunners scored twice.' },
      takeaways: { pl: ['Lider tabeli'], en: ['Top of table'] },
      sourceName: 'BBC Sport',
      sourceUrl: 'https://bbc.co.uk/a2',
    },
    {
      id: 'a3',
      leagueId: 'ekstraklasa',
      clubIds: ['lech-poznan'],
      keywords: ['lech'],
      imageUrl: 'https://cdn.example.com/lech.jpg',
      imageAlt: { pl: 'Lech', en: 'Lech' },
      publishedAgo: { pl: '40 min', en: '40m' },
      minutesAgo: 40,
      title: { pl: 'Lech Poznań wzmacnia pozycję lidera Ekstraklasy', en: 'Lech leads' },
      highlightWord: { pl: 'Lech', en: 'Lech' },
      teaser: { pl: 'Pewne zwycięstwo w Poznaniu.', en: 'Solid win.' },
      summary: { pl: 'Kolejorz wygrał przed własną publicznością 2:0.', en: 'Lech won 2-0.' },
      takeaways: { pl: ['Czyste konto'], en: ['Clean sheet'] },
      sourceName: 'Weszło',
      sourceUrl: 'https://weszlo.com/a3',
    },
  ];

  const sampleTransfers = [
    {
      id: 'tr1',
      playerName: 'Florian Wirtz',
      position: 'CAM',
      status: 'confirmed' as const,
      fromClubId: 'bayer-leverkusen',
      toClubId: 'real-madrid',
      fromClub: 'Bayer Leverkusen',
      toClub: 'Real Madryt',
      fee: { pl: '110 MLN €', en: '€110M' },
      reliability: 9,
      sourceNote: { pl: 'Oficjalne porozumienie między klubami.', en: 'Official deal.' },
      sourceName: 'Fabrizio Romano',
      sourceUrl: 'https://example.com/tr1',
      imageUrl: 'https://cdn.example.com/wirtz.jpg',
      updatedAgo: { pl: '15 min', en: '15m' },
      isSpotlight: true,
      keywords: ['wirtz'],
      headline: { pl: 'Wirtz oficjalnie wzmacnia środek pola Realu', en: 'Wirtz joins Real' },
    },
  ];

  const sampleMatches = [
    {
      id: 'm1',
      leagueId: 'la-liga' as const,
      homeClubId: 'real-madrid',
      awayClubId: 'barcelona',
      homeTeamName: 'Real Madryt',
      awayTeamName: 'FC Barcelona',
      homeScore: '2',
      awayScore: '1',
      matchState: 'post' as const,
      kickoff: { pl: '21:00', en: '21:00' },
      homeForm: ['W', 'W', 'D', 'W', 'W'] as ('W' | 'D' | 'L')[],
      awayForm: ['W', 'L', 'W', 'W', 'D'] as ('W' | 'D' | 'L')[],
      probabilities: { home: 45, draw: 25, away: 30 },
      odds: { home: '2.10', draw: '3.40', away: '3.20', over25: '1.75' },
      keyStats: { pl: ['Hit kolejki'], en: ['Big clash'] },
      recommendedPick: { pl: 'BTTS', en: 'BTTS' },
      confidence: 4 as const,
      rationale: { pl: 'Wysokie tempo.', en: 'High tempo.' },
      isTopPick: true,
    },
  ];

  const deck = autoBuildDailyStoriesDeck({
    articles: sampleArticles,
    transfers: sampleTransfers,
    matches: sampleMatches,
  });

  assert.equal(deck.length, 6);
  assert.deepEqual(
    deck.map((s) => s.type),
    ['cover', 'news', 'scores', 'transfer', 'news', 'outro']
  );

  // Reorder up / down
  const movedUp = moveSlideByOffset(deck, 2, -1);
  assert.equal(movedUp[1].type, 'scores');
  assert.equal(movedUp[2].type, 'news');
  assert.equal(moveSlideByOffset(deck, 0, -1)[0].id, deck[0].id);

  // URL building for all slides (including format=png)
  const scoresUrl = buildDaily916SlideUrl(deck[2], 3, deck.length, '26.12.2026', {
    format: 'png',
  });
  assert.ok(scoresUrl.includes('mode=daily916'));
  assert.ok(scoresUrl.includes('type=scores'));
  assert.ok(scoresUrl.includes('format=png'));
  assert.ok(scoresUrl.includes('m1=Real+Madryt%7C2-1%7CFC+Barcelona'));

  const transferUrl = buildDaily916SlideUrl(deck[3], 4, deck.length, '26.12.2026');
  assert.ok(transferUrl.includes('type=transfer'));
  assert.ok(transferUrl.includes('status=OFICJALNIE'));
  assert.ok(transferUrl.includes('from='));
  assert.ok(transferUrl.includes('to='));

  // Caption generation & TikTok sanitization
  const caption = buildDailyStoriesCaption(deck, '26.12.2026');
  assert.ok(caption.includes('velogoal.vercel.app'));
  assert.ok(caption.includes('#velogoal'));
  assert.ok(!caption.includes('@velogoal6'));

  // safeStorage persistence under vg_admin_daily_draft_v1
  const mem = new Map<string, string>();
  const mockStorage = {
    get length() {
      return mem.size;
    },
    key(i: number) {
      return Array.from(mem.keys())[i] ?? null;
    },
    getItem(k: string) {
      return mem.get(k) ?? null;
    },
    setItem(k: string, v: string) {
      mem.set(k, v);
    },
    removeItem(k: string) {
      mem.delete(k);
    },
  };

  assert.equal(DAILY_STORIES_DRAFT_STORAGE_KEY, 'vg_admin_daily_draft_v1');
  const saved = saveDailyStoriesDraft(
    {
      version: 1,
      updatedAt: '2026-12-26T22:00:00.000Z',
      dateLabel: '26.12.2026',
      slides: deck,
      selectedSlideId: deck[1].id,
      publishedEdition: {
        publishedAt: '2026-12-26T22:05:00.000Z',
        dateLabel: '26.12.2026',
        slideCount: deck.length,
        slides: deck,
        caption,
      },
    },
    mockStorage
  );
  assert.equal(saved, true);
  assert.ok(mem.has('vg_admin_daily_draft_v1'));

  const restored = loadDailyStoriesDraft(mockStorage);
  assert.ok(restored);
  assert.equal(restored.slides.length, 6);
  assert.equal(restored.selectedSlideId, deck[1].id);
  assert.equal(restored.publishedEdition?.slideCount, 6);
});

test('gamesExtendedData & 13-game gamesEngine satisfy all dataset minimums, BFS link solvability, and zero-error schemas', async () => {
  const ext = await import('../data/gamesExtendedData.ts');
  const engine = await import('./gamesEngine.ts');

  // 14-game engine structure (6 classics + 4 new modes + 4 VeloGoal originals incl. VeloMillion)
  assert.equal(engine.ALL_GAME_IDS.length, 14);
  assert.equal(engine.CLASSIC_GAME_IDS.length, 6);
  assert.equal(engine.NEW_CHALLENGE_GAME_IDS.length, 4);
  assert.equal(engine.EXCLUSIVE_GAME_IDS.length, 4);

  // Top10 Lists (>= 18)
  assert.ok(ext.TOP10_LISTS.length >= 18, `Expected >=18 Top10 lists, got ${ext.TOP10_LISTS.length}`);
  const top10Ids = new Set<string>();
  for (const list of ext.TOP10_LISTS) {
    assert.ok(!top10Ids.has(list.id), `Duplicate Top10 list id: ${list.id}`);
    top10Ids.add(list.id);
    assert.equal(list.entries.length, 10, `Top10 list ${list.id} must have 10 entries`);
    list.entries.forEach((e, idx) => {
      assert.equal(e.rank, idx + 1);
      assert.ok(e.playerName.trim().length > 1);
      assert.ok(e.aliases.length >= 1);
      assert.ok(e.statLabel.trim().length > 0);
      assert.ok(e.nationalityFlag.trim().length > 0);
      assert.ok(e.hint.trim().length > 4);
    });
  }

  // Famous Squads (>= 14, each 11 starters)
  assert.ok(ext.FAMOUS_SQUADS.length >= 14, `Expected >=14 squads, got ${ext.FAMOUS_SQUADS.length}`);
  const squadIds = new Set<string>();
  for (const sq of ext.FAMOUS_SQUADS) {
    assert.ok(!squadIds.has(sq.id), `Duplicate squad id: ${sq.id}`);
    squadIds.add(sq.id);
    assert.equal(sq.players.length, 11, `Squad ${sq.id} must have exactly 11 players`);
    for (const p of sq.players) {
      assert.ok(p.name.trim().length > 1);
      assert.ok(p.aliases.length >= 1);
      assert.ok(p.x >= 0 && p.x <= 100 && p.y >= 0 && p.y <= 100);
      assert.ok(p.flag.trim().length > 0);
      assert.ok(p.clubAtTime.trim().length > 1);
    }
  }

  // Teammate / Club Link BFS Graph solvability
  const direct = ext.findShortestPlayerPath('robert_lewandowski', 'lukasz_piszczek');
  assert.equal(direct.solvable, true);
  assert.equal(direct.distance, 1);
  assert.equal(direct.steps[0].sharedClubId, 'dortmund');

  const multiHop = ext.findShortestPlayerPath('robert_lewandowski', 'cristiano_ronaldo');
  assert.equal(multiHop.solvable, true);
  assert.ok(multiHop.distance >= 1 && multiHop.distance <= 4);
  assert.equal(multiHop.playerIds[0], 'robert_lewandowski');
  assert.equal(multiHop.playerIds[multiHop.playerIds.length - 1], 'cristiano_ronaldo');

  const rng = engine.seededRandom('link-solvable-test-2026');
  for (let i = 0; i < 12; i += 1) {
    const pair = ext.pickSolvableLinkPair(rng, { minHops: 2, maxHops: 4 });
    assert.equal(pair.shortestPath.solvable, true);
    assert.ok(pair.shortestPath.distance >= 1 && pair.shortestPath.distance <= 4);
  }

  // Stadiums (>= 25)
  assert.ok(ext.STADIUMS_DATA.length >= 25, `Expected >=25 stadiums, got ${ext.STADIUMS_DATA.length}`);
  const stadiumIds = new Set<string>();
  for (const st of ext.STADIUMS_DATA) {
    assert.ok(!stadiumIds.has(st.id), `Duplicate stadium id: ${st.id}`);
    stadiumIds.add(st.id);
    assert.ok(st.capacity >= 20000);
    assert.ok(st.openedYear >= 1850 && st.openedYear <= 2026);
    assert.ok(st.aliases.length >= 1);
    assert.ok(st.clubs.length >= 1);
    assert.ok(st.iconicMoment.trim().length > 10);
  }

  // Tactical Scenarios (>= 20)
  assert.ok(ext.TACTICAL_SCENARIOS.length >= 20, `Expected >=20 tactical scenarios, got ${ext.TACTICAL_SCENARIOS.length}`);
  const tacIds = new Set<string>();
  for (const sc of ext.TACTICAL_SCENARIOS) {
    assert.ok(!tacIds.has(sc.id), `Duplicate tactical scenario id: ${sc.id}`);
    tacIds.add(sc.id);
    assert.equal(sc.options.length, 4);
    assert.ok(sc.correctIndex >= 0 && sc.correctIndex <= 3);
    assert.ok(sc.tokens.length >= 3);
    assert.ok(sc.explanationPl.trim().length > 15);
  }
});

test('stripAllHtml kills raw, nested, double-encoded, and truncated HTML tags with zero < or > remaining', () => {
  const cases = [
    '<p>⚽ Aktualizacje Premier League<br> <a...',
    '&lt;ul&gt;&lt;li&gt;&lt;p&gt;Hearts&lt;/p&gt;&lt;/li&gt;&lt;/ul&gt;',
    '&amp;lt;p&amp;gt;Chelsea&amp;lt;br&amp;gt;wygrywa&amp;lt;/p&amp;gt; &amp;lt;a href="x',
    '&#x3C;div&#x3E;Arsenal&#39;s win &amp;amp; clean sheet&#60;/div&#62;',
    '<p>• Pierwsza informacja</p><p>Druga informacja</p><span class="cut',
  ];

  for (const raw of cases) {
    const cleaned = stripAllHtml(raw);
    assert.equal(cleaned.includes('<'), false, `Found "<" in "${cleaned}" from "${raw}"`);
    assert.equal(cleaned.includes('>'), false, `Found ">" in "${cleaned}" from "${raw}"`);
    assert.equal(cleaned.includes('⚽'), false, `Found "⚽" in "${cleaned}" from "${raw}"`);
    assert.equal(cleaned.includes('•'), false, `Found "•" in "${cleaned}" from "${raw}"`);
    assert.ok(cleaned.length > 0, `Expected non-empty text from "${raw}"`);
  }

  assert.equal(
    stripAllHtml('<p>⚽ Aktualizacje Premier League<br> <a...'),
    'Aktualizacje Premier League'
  );
  assert.equal(
    stripAllHtml('&lt;ul&gt;&lt;li&gt;&lt;p&gt;Hearts&lt;/p&gt;&lt;/li&gt;&lt;/ul&gt;'),
    'Hearts'
  );

  // IG captions & Daily4 OG URLs must also guarantee zero '<' or '>'
  const caption = buildDaily4Caption({
    dateLabel: '27.12.2026',
    stories: [
      {
        title: '<p>⚽ Chelsea wygrywa hit<br> <a...',
        description: '&lt;ul&gt;&lt;li&gt;Opis&lt;/li&gt;&lt;/ul&gt;',
        club: '<b>Chelsea</b>',
      },
    ],
  });
  assert.equal(caption.includes('<'), false);
  assert.equal(caption.includes('>'), false);
});

test('live-blog blocker rejects EN/PL live blogs, minute-by-minute feeds, clockwatch, and transfer centre', () => {
  const blockedItems = [
    { title: 'Coventry City v Chelsea: Premier League – live' },
    { title: 'Manchester United – Nottingham Forest: Premier League – na żywo' },
    {
      title: 'Premier League afternoon action',
      url: 'https://www.theguardian.com/football/live/2026/dec/27/premier-league-clockwatch',
    },
    {
      title: 'Saturday football updates',
      description: 'Follow all the latest updates from the 3pm kick-off across England.',
    },
    {
      title: 'Relacja z kolejki ligowej',
      description: 'Najnowsze aktualizacje z boisk od rozpoczęcia spotkania.',
    },
    { title: 'Transfer Centre: Latest January window rumours and done deals' },
    { title: 'Matchday Live: Build-up and team news from Anfield' },
    { title: 'Premier League clockwatch: late drama across Europe' },
  ];

  for (const item of blockedItems) {
    assert.equal(
      isHighQualityArticle(item),
      false,
      `Expected live-blog blocker to reject: ${JSON.stringify(item)}`
    );
  }

  assert.equal(
    isHighQualityArticle({
      title: 'Chelsea edge past Coventry City with late Joao Pedro winner',
      description: 'Joao Pedro struck in the 88th minute to secure three points for Chelsea.',
      url: 'https://www.bbc.co.uk/sport/football/articles/chelsea-win',
    }),
    true
  );
});

test('deduplicator collapses stories sharing same normalized photo or >=2 proper nouns (Altena + Hearts, Joao Pedro + Chelsea)', () => {
  const nowMs = Date.parse('2026-12-27T18:00:00Z');

  // 1. Two different headlines about "Altena" + "Hearts" sharing the same image (different CDN sizes)
  const heartsA = {
    id: 'hearts-1',
    title: 'Hearts confirm arrival of Dutch forward Altena on four-year deal',
    description: 'Short note.',
    sourceName: 'Goal',
    imageUrl: 'https://ichef.bbci.co.uk/news/240/cpsprodpb/altena-hearts.jpg?quality=50',
    publishedAt: '2026-12-27T15:00:00Z',
  };
  const heartsB = {
    id: 'hearts-2',
    title: 'Altena explains why he chose Hearts ahead of rival offers',
    description:
      'Dutch attacker Altena spoke after signing for Hearts in Edinburgh and praised the ambition of the club.',
    sourceName: 'BBC Sport',
    imageUrl: 'https://ichef.bbci.co.uk/news/1024/cpsprodpb/altena-hearts.jpg',
    publishedAt: '2026-12-27T15:20:00Z',
  };

  assert.equal(areNearDuplicateStories(heartsA, heartsB), true);
  const collapsedHearts = curateTopNews([heartsA, heartsB], { nowMs });
  assert.equal(collapsedHearts.length, 1);
  assert.equal(collapsedHearts[0].id, 'hearts-2');

  // 2. Even without images, >=2 shared proper nouns ("Altena" + "Hearts") collapses to 1
  const heartsNoImgA = { ...heartsA, imageUrl: undefined };
  const heartsNoImgB = { ...heartsB, imageUrl: undefined };
  assert.equal(areNearDuplicateStories(heartsNoImgA, heartsNoImgB), true);

  // 3. "Joao Pedro" + "Chelsea" collapses to 1
  assert.equal(
    areNearDuplicateStories(
      { title: 'Chelsea agree £50m fee to sign forward Joao Pedro' },
      { title: 'Joao Pedro completes medical before Chelsea unveiling' }
    ),
    true
  );

  // 4. Unrelated stories for the same club with different players stay separate
  assert.equal(
    areNearDuplicateStories(
      { title: 'Real Madrid agree new contract with Jude Bellingham' },
      { title: 'Real Madrid eye summer move for William Saliba' }
    ),
    false
  );
});

test('detectClubTag detects club strictly from cleaned headline first and ignores Liverpool in footer/HTML', () => {
  assert.equal(
    detectClubTag(
      'Coventry City – Chelsea',
      '<p>Pełne relacje z Premier League. Sprawdź także: <a href="https://bbc.co.uk/sport/football/liverpool">Liverpool</a> walczy o tytuł.</p>'
    ),
    'Chelsea'
  );

  assert.equal(
    detectClubTag(
      'Coventry City – Chelsea',
      'Liverpool news and latest Premier League table updates in footer text.'
    ),
    'Chelsea'
  );

  // Falls back to first 100 chars of cleaned summary ONLY when no club appears in headline
  assert.equal(
    detectClubTag(
      'Kluczowa kontuzja tuż przed hitowym weekendem',
      '<p>Arsenal potwierdził, że podstawowy skrzydłowy będzie gotowy na niedzielny mecz.</p>'
    ),
    'Arsenal'
  );

  // Never matches club hidden inside <a href> or past the first 100 chars of summary
  const longPrefix = 'A'.repeat(120);
  assert.equal(
    detectClubTag(
      'Wielkie emocje w kolejce ligowej',
      `<a href="https://example.com/liverpool">Link</a> ${longPrefix} Liverpool`
    ),
    'Piłka Europejska'
  );
});

test('photoResolver upgrades BBC/Guardian/Sky/ESPN URLs to HD and parses PNG/JPEG/WebP dimensions in pure TS', () => {
  assert.equal(
    upgradePhotoUrlToHd('https://ichef.bbci.co.uk/news/240/cpsprodpb/test.jpg'),
    'https://ichef.bbci.co.uk/news/1024/cpsprodpb/test.jpg'
  );
  assert.equal(
    upgradePhotoUrlToHd('https://ichef.bbci.co.uk/ace/standard/480/cpsprodpb/test.jpg'),
    'https://ichef.bbci.co.uk/ace/standard/1024/cpsprodpb/test.jpg'
  );
  assert.equal(
    upgradePhotoUrlToHd('https://i.guim.co.uk/img/media/abc/master/3000.jpg?width=465&quality=45&s=123'),
    'https://i.guim.co.uk/img/media/abc/master/3000.jpg?width=1200&quality=85&s=123'
  );
  assert.equal(
    upgradePhotoUrlToHd('https://e0.365dm.com/26/12/384x216/skysports-chelsea.jpg'),
    'https://e0.365dm.com/26/12/1600x900/skysports-chelsea.jpg'
  );
  const espnUpgraded = new URL(
    upgradePhotoUrlToHd('https://a.espncdn.com/combiner/i?img=/photo/test.jpg&w=400')
  );
  assert.equal(espnUpgraded.searchParams.get('w'), '1200');
  assert.equal(espnUpgraded.searchParams.get('img'), '/photo/test.jpg');

  // Minimal PNG header (1200x800)
  const pngHeader = Buffer.alloc(24);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(pngHeader, 0);
  pngHeader.write('IHDR', 12, 'ascii');
  pngHeader.writeUInt32BE(1200, 16);
  pngHeader.writeUInt32BE(800, 20);
  assert.deepEqual(readImageDimensions(pngHeader), { width: 1200, height: 800 });

  // Minimal JPEG header with SOF0 (1024x576)
  const jpegHeader = Buffer.from([
    0xff, 0xd8, // SOI
    0xff, 0xc0, // SOF0
    0x00, 0x0b, // length = 11
    0x08, // precision
    0x02, 0x40, // height = 576
    0x04, 0x00, // width = 1024
    0x03, 0x01, 0x11, 0x00,
  ]);
  assert.deepEqual(readImageDimensions(jpegHeader), { width: 1024, height: 576 });

  // Minimal WebP VP8X header (1600x900 -> stored as width-1, height-1 in 24-bit LE)
  const webpHeader = Buffer.alloc(30);
  webpHeader.write('RIFF', 0, 'ascii');
  webpHeader.write('WEBP', 8, 'ascii');
  webpHeader.write('VP8X', 12, 'ascii');
  const wMinus1 = 1600 - 1;
  const hMinus1 = 900 - 1;
  webpHeader[24] = wMinus1 & 0xff;
  webpHeader[25] = (wMinus1 >> 8) & 0xff;
  webpHeader[26] = (wMinus1 >> 16) & 0xff;
  webpHeader[27] = hMinus1 & 0xff;
  webpHeader[28] = (hMinus1 >> 8) & 0xff;
  webpHeader[29] = (hMinus1 >> 16) & 0xff;
  assert.deepEqual(readImageDimensions(webpHeader), { width: 1600, height: 900 });
});

test('normalizePolishFootballPhrases fixes literal football translations and buildDaily4OgImageUrls keeps articleUrl alongside img', () => {
  assert.equal(
    normalizePolishFootballPhrases('Joao Pedro zaczyna grać w Chelsea, a Palmer jest nieobecny podczas meczu'),
    'Joao Pedro w pierwszym składzie Chelsea, a Palmer poza kadrą na mecz'
  );
  assert.equal(
    normalizePolishFootballPhrases('Napastnik kompletuje klinicznego hat-tricka po przebiciu przez pomocnika'),
    'Napastnik kompletuje skutecznego hat-tricka po podaniu pomocnika'
  );
  assert.equal(
    normalizePolishFootballPhrases('"Och, wrócił, wszystko w porządku!" – Trener potwierdza powrót gwiazdy na mecz'),
    'Trener potwierdza powrót gwiazdy na mecz'
  );

  // Minor regional league detection & cap
  assert.equal(
    isMinorRegionalStory({ title: 'Hearts beat Aberdeen in Scottish Premiership clash' }),
    true
  );
  assert.equal(
    isMinorRegionalStory({ title: 'Celtic face Bayern Munich in Champions League knockout' }),
    false
  );

  // Daily4 Slide 2 URL includes BOTH i1 and u1 so api/og can fallback to og:image on low-res thumbnails
  const urls = buildDaily4OgImageUrls({
    dateLabel: '27.12.2026',
    stories: [
      { title: 'Hero 1', club: 'Chelsea', img: 'https://ichef.bbci.co.uk/news/1024/1.jpg', articleUrl: 'https://bbc.co.uk/1' },
      { title: 'Box 2', club: 'Arsenal', img: 'https://ichef.bbci.co.uk/news/240/2.jpg', articleUrl: 'https://bbc.co.uk/2' },
    ],
  });
  assert.ok(urls[1].includes('i1='));
  assert.ok(urls[1].includes('u1='));
});

test('My Club 2.0 defaults empty for new visitors, formats live/today/fallback match snippets, filters club news, and pins followed fixtures', () => {
  // 1. Zero clutter for visitors who have not selected a club
  assert.deepEqual(DEFAULT_FOLLOWED_CLUBS, []);
  assert.equal(resolvePrimaryFollowedClub([], CLUBS_BY_ID), null);

  const bayern = resolvePrimaryFollowedClub(['bayern'], CLUBS_BY_ID);
  assert.ok(bayern);
  assert.equal(bayern.id, 'bayern');

  const nowMs = Date.parse('2026-12-28T15:00:00Z');
  const makePick = (overrides: Partial<MatchPick>): MatchPick => ({
    id: 'm1',
    leagueId: 'bundesliga',
    homeClubId: 'bayern',
    awayClubId: 'dortmund',
    homeTeamName: 'Bayern Munich',
    awayTeamName: 'Borussia Dortmund',
    kickoff: { pl: 'Dziś · 20:45', en: 'Today · 20:45' },
    kickoffIso: '2026-12-28T19:45:00Z', // 20:45 CET (Europe/Warsaw)
    dateKey: '2026-12-28',
    matchState: 'pre',
    venue: 'Allianz Arena',
    homeForm: ['W', 'W', 'D', 'W', 'W'],
    awayForm: ['W', 'L', 'W', 'D', 'W'],
    probabilities: { home: 58, draw: 22, away: 20 },
    odds: { home: '1.65', draw: '4.10', away: '4.80', over25: '1.55' },
    keyStats: { pl: [], en: [] },
    recommendedPick: { pl: 'Wygrana Bayern', en: 'Bayern win' },
    confidence: 4,
    rationale: { pl: 'Analiza', en: 'Analysis' },
    isTopPick: false,
    ...overrides,
  });

  // 2. Fallback when no fixture is loaded
  const fallbackSnippet = formatClubMatchSnippet(null, bayern, CLUBS_BY_ID, 'pl', nowMs);
  assert.equal(fallbackSnippet.mode, 'none');
  assert.equal(fallbackSnippet.label, 'Twój obserwowany klub');

  // 3. Today upcoming match snippet ("Dziś 20:45 vs Borussia Dortmund")
  const upcomingMatch = makePick({ id: 'm-today' });
  const liveMatch = makePick({
    id: 'm-live',
    matchState: 'in',
    homeScore: '2',
    awayScore: '1',
    liveClock: "67'",
  });
  const finishedMatch = makePick({
    id: 'm-post',
    matchState: 'post',
    homeScore: '3',
    awayScore: '0',
  });

  const nextUpcoming = findNextFollowedClubMatch(bayern, [finishedMatch, upcomingMatch], nowMs);
  assert.equal(nextUpcoming?.id, 'm-today');
  const todaySnippet = formatClubMatchSnippet(nextUpcoming, bayern, CLUBS_BY_ID, 'pl', nowMs);
  assert.equal(todaySnippet.mode, 'upcoming');
  assert.ok(todaySnippet.label.startsWith('Dziś 20:45 vs '));

  // 4. Live match takes priority over upcoming and formats "NA ŻYWO 2:1"
  const nextLive = findNextFollowedClubMatch(bayern, [upcomingMatch, liveMatch], nowMs);
  assert.equal(nextLive?.id, 'm-live');
  const liveSnippet = formatClubMatchSnippet(nextLive, bayern, CLUBS_BY_ID, 'pl', nowMs);
  assert.equal(liveSnippet.mode, 'live');
  assert.equal(liveSnippet.label, 'NA ŻYWO 2:1');

  // 5. Match highlight detection & subtle pinning inside a league group
  const unrelatedMatch = makePick({
    id: 'm-other',
    homeClubId: 'leipzig',
    awayClubId: 'leverkusen',
    homeTeamName: 'RB Leipzig',
    awayTeamName: 'Bayer Leverkusen',
    kickoffIso: '2026-12-28T17:30:00Z',
  });
  assert.equal(getFollowedClubMatchInfo(unrelatedMatch, ['bayern'], CLUBS_BY_ID).isFollowed, false);
  const bayernInfo = getFollowedClubMatchInfo(upcomingMatch, ['bayern'], CLUBS_BY_ID);
  assert.equal(bayernInfo.isFollowed, true);
  assert.equal(bayernInfo.homeFollowed, true);
  assert.equal(bayernInfo.awayFollowed, false);

  const pinnedOrder = prioritizeFollowedMatches(
    [unrelatedMatch, upcomingMatch],
    ['bayern'],
    CLUBS_BY_ID
  );
  assert.equal(pinnedOrder[0].id, 'm-today');
  assert.equal(pinnedOrder[1].id, 'm-other');

  // 6. 1-click "Tylko mój klub" news filter includes away-team clubIds and rejects unrelated stories
  const makeArticle = (id: string, titlePl: string, clubIds: string[]): NewsArticle => ({
    id,
    leagueId: 'bundesliga',
    clubIds,
    title: { pl: titlePl, en: titlePl },
    teaser: { pl: 'Zajawka', en: 'Teaser' },
    summary: { pl: 'Podsumowanie', en: 'Summary' },
    takeaways: { pl: [], en: [] },
    highlightWord: { pl: '', en: '' },
    sourceName: 'Kicker',
    sourceUrl: `https://example.com/${id}`,
    publishedAgo: { pl: '10 min temu', en: '10m ago' },
    minutesAgo: 10,
    readingMinutes: 2,
    imageUrl: '',
    imageAlt: { pl: titlePl, en: titlePl },
    keywords: [],
  });

  const filtered = filterNewsArticles(
    [
      makeArticle('a1', 'Borussia Dortmund podejmuje Bayern Monachium w hicie', ['dortmund', 'bayern']),
      makeArticle('a2', 'Arsenal szykuje wielki transfer napastnika', ['arsenal']),
    ],
    'all',
    true,
    ['bayern'],
    []
  );
  assert.deepEqual(
    filtered.map((a) => a.id),
    ['a1']
  );
});

test('PWA 2.0 manifest, robots.txt, and index.html SEO/OpenGraph/JSON-LD metadata meet VeloGoal+ standards', () => {
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const manifestRaw = fs.readFileSync(path.join(repoRoot, 'public/manifest.json'), 'utf8');
  const manifest = JSON.parse(manifestRaw) as {
    name: string;
    short_name: string;
    display: string;
    theme_color: string;
    background_color: string;
    icons: Array<{ src: string; sizes: string; type: string }>;
    shortcuts: Array<{ name: string; url: string }>;
  };

  assert.equal(manifest.name, 'VeloGoal');
  assert.equal(manifest.short_name, 'VeloGoal');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.theme_color, '#080B12');
  assert.equal(manifest.background_color, '#080B12');
  assert.ok(manifest.icons.some((i) => i.sizes === '192x192' && i.type === 'image/png'));
  assert.ok(manifest.icons.some((i) => i.sizes === '512x512' && i.type === 'image/png'));
  assert.ok(manifest.icons.some((i) => i.src.includes('apple-touch-icon.png')));
  assert.deepEqual(
    manifest.shortcuts.map((s) => s.name),
    ['Mecze na żywo', 'Strefa Gier', 'Transfery']
  );

  const robotsTxt = fs.readFileSync(path.join(repoRoot, 'public/robots.txt'), 'utf8');
  assert.ok(robotsTxt.includes('Allow: /'));
  assert.ok(robotsTxt.includes('Disallow: /?admin=1'));
  assert.ok(robotsTxt.includes('Disallow: /api/'));

  const indexHtml = fs.readFileSync(path.join(repoRoot, 'index.html'), 'utf8');
  assert.ok(indexHtml.includes('<meta name="theme-color" content="#080B12" />'));
  assert.ok(indexHtml.includes('property="og:title"'));
  assert.ok(indexHtml.includes('property="og:description"'));
  assert.ok(indexHtml.includes('property="og:image"'));
  assert.ok(indexHtml.includes('property="og:type"'));
  assert.ok(indexHtml.includes('name="twitter:card" content="summary_large_image"'));
  assert.ok(indexHtml.includes('name="twitter:title"'));

  const jsonLdMatch = indexHtml.match(
    /<script type="application\/ld\+json">([\s\S]*?)<\/script>/
  );
  assert.ok(jsonLdMatch);
  const parsedLd = JSON.parse(jsonLdMatch[1]) as {
    '@graph': Array<{ '@type': string }>;
  };
  const types = parsedLd['@graph'].map((node) => node['@type']);
  assert.ok(types.includes('WebSite'));
  assert.ok(types.includes('SportsOrganization'));
});

test('V4 final audit: all 7 new games data integrity (Top10, Legacy, Link BFS, SquadSlice, MemoryXI, StadiumDetective, TacticalIQ)', async () => {
  const [ext, playersMod, engine, linkMod, legacyMod, stadiumMod] = await Promise.all([
    import('../data/gamesExtendedData.ts'),
    import('../data/gamesPlayers.ts'),
    import('./gamesEngine.ts'),
    import('../components/games/LinkGame.tsx'),
    import('../components/games/LegacyGame.tsx'),
    import('../components/games/StadiumDetectiveGame.tsx'),
  ]);

  // 1. TOP10_LISTS: strictly 10 valid unique items per list with bilingual headers
  assert.ok(ext.TOP10_LISTS.length >= 18);
  for (const list of ext.TOP10_LISTS) {
    assert.ok(list.titlePl.trim().length > 4, `Missing titlePl in ${list.id}`);
    assert.ok(list.titleEn.trim().length > 4, `Missing titleEn in ${list.id}`);
    assert.equal(list.entries.length, 10, `Top10 list ${list.id} must contain strictly 10 items`);
    const seenPlayers = new Set<string>();
    list.entries.forEach((entry, idx) => {
      assert.equal(entry.rank, idx + 1, `Invalid rank order in ${list.id}`);
      const normName = entry.playerName.trim().toLowerCase();
      assert.ok(normName.length > 1, `Empty playerName in ${list.id}#${entry.rank}`);
      assert.ok(!seenPlayers.has(normName), `Duplicate player "${entry.playerName}" in ${list.id}`);
      seenPlayers.add(normName);
      assert.ok(entry.aliases.length >= 1 && entry.aliases.every((a) => a.trim().length > 0));
      assert.ok(entry.statLabel.trim().length > 0);
      assert.ok(entry.nationalityFlag.trim().length > 0);
      assert.ok(entry.hint.trim().length > 4);
    });
  }

  // 2. LegacyGame + verified player count sync
  assert.equal(
    engine.VERIFIED_GAMES_PLAYERS_COUNT,
    playersMod.GAMES_PLAYERS_COUNT,
    'VERIFIED_GAMES_PLAYERS_COUNT in gamesEngine.ts must stay synced with GAMES_PLAYERS_COUNT'
  );
  assert.equal(legacyMod.LEGACY_MAX_ATTEMPTS, 6);
  const legacyA = legacyMod.selectDailyLegacyTarget('2026-12-28');
  const legacyB = legacyMod.selectDailyLegacyTarget('2026-12-28');
  assert.equal(legacyA.id, legacyB.id, 'Daily Legacy target must be deterministic per date');
  assert.ok(legacyA.name.trim().length > 1);
  assert.ok(legacyA.clubs.length >= 1);

  // 3. LinkGame BFS solver finds valid club-chain paths cleanly & every hop shares a canonical club
  const directBfs = linkMod.findShortestClubLinkPath('robert_lewandowski', 'lukasz_piszczek');
  assert.equal(directBfs.solvable, true);
  assert.equal(directBfs.distance, 1);
  assert.equal(directBfs.steps.length, 1);

  const dailyLinkA = linkMod.selectDailyLinkPuzzle('2026-12-28');
  const dailyLinkB = linkMod.selectDailyLinkPuzzle('2026-12-28');
  assert.equal(dailyLinkA.id, dailyLinkB.id, 'Daily Link puzzle must be deterministic per date');
  assert.equal(dailyLinkA.optimalPath.solvable, true);
  assert.ok(dailyLinkA.optimalSteps >= 1 && dailyLinkA.optimalSteps <= 5);
  assert.notEqual(dailyLinkA.startPlayer.id, dailyLinkA.targetPlayer.id);

  // Validate every step of daily + generated BFS paths against GAMES_PLAYERS_BY_ID
  const puzzlesToVerify = [
    dailyLinkA,
    linkMod.generateLinkPuzzle('audit-link-1'),
    linkMod.generateLinkPuzzle('audit-link-2'),
    linkMod.generateLinkPuzzle('audit-link-3'),
  ];
  for (const puzzle of puzzlesToVerify) {
    assert.equal(puzzle.optimalPath.solvable, true);
    assert.equal(puzzle.optimalPath.steps.length, puzzle.optimalPath.distance);
    assert.equal(puzzle.optimalPath.playerIds[0], puzzle.startPlayer.id);
    assert.equal(
      puzzle.optimalPath.playerIds[puzzle.optimalPath.playerIds.length - 1],
      puzzle.targetPlayer.id
    );
    for (const step of puzzle.optimalPath.steps) {
      const fromPlayer = playersMod.GAMES_PLAYERS_BY_ID[step.fromPlayerId];
      const toPlayer = playersMod.GAMES_PLAYERS_BY_ID[step.toPlayerId];
      assert.ok(fromPlayer && toPlayer, `BFS step referenced unknown player: ${step.fromPlayerId} -> ${step.toPlayerId}`);
      const shared = linkMod.getSharedClubIds(fromPlayer, toPlayer);
      assert.ok(
        shared.includes(step.sharedClubId),
        `BFS step club ${step.sharedClubId} not shared between ${fromPlayer.id} and ${toPlayer.id}`
      );
    }
  }

  // 4. FAMOUS_SQUADS (SquadSlice & MemoryXI): strictly 11 distinct valid players per squad
  assert.ok(ext.FAMOUS_SQUADS.length >= 14);
  for (const squad of ext.FAMOUS_SQUADS) {
    assert.ok(squad.matchTitlePl.trim().length > 3);
    assert.ok(squad.matchTitleEn.trim().length > 3);
    assert.ok(squad.teamName.trim().length > 1);
    assert.ok(squad.formation.trim().length >= 3);
    assert.equal(squad.players.length, 11, `Squad ${squad.id} must have strictly 11 players`);
    const squadPlayerNames = new Set<string>();
    for (const p of squad.players) {
      const norm = p.name.trim().toLowerCase();
      assert.ok(norm.length > 1);
      assert.ok(!squadPlayerNames.has(norm), `Duplicate starter "${p.name}" in squad ${squad.id}`);
      squadPlayerNames.add(norm);
      assert.ok(p.x >= 0 && p.x <= 100 && p.y >= 0 && p.y <= 100, `Out-of-bounds pitch coords in ${squad.id}`);
      assert.ok(p.position.trim().length >= 2);
      assert.ok(p.aliases.length >= 1);
      assert.ok(p.flag.trim().length > 0);
    }
  }

  // 5. STADIUMS_DATA + StadiumDetectiveGame: valid capacities, names, clues, and search
  assert.ok(ext.STADIUMS_DATA.length >= 25);
  assert.equal(stadiumMod.STADIUM_MAX_ATTEMPTS, 5);
  for (const stadium of ext.STADIUMS_DATA) {
    assert.ok(stadium.name.trim().length > 2, `Invalid stadium name in ${stadium.id}`);
    assert.ok(stadium.city.trim().length > 1, `Invalid city in ${stadium.id}`);
    assert.ok(stadium.country.trim().length > 1, `Invalid country in ${stadium.id}`);
    assert.ok(stadium.flag.trim().length > 0);
    assert.ok(
      Number.isInteger(stadium.capacity) && stadium.capacity >= 20000 && stadium.capacity <= 150000,
      `Unrealistic capacity ${stadium.capacity} in ${stadium.id}`
    );
    assert.ok(stadium.openedYear >= 1850 && stadium.openedYear <= 2026);
    assert.ok(stadium.clubs.length >= 1);
    assert.ok(stadium.iconicMoment.trim().length > 10);
  }
  const dailyStadium = stadiumMod.selectDailyStadium('2026-12-28');
  assert.equal(dailyStadium.id, stadiumMod.selectDailyStadium('2026-12-28').id);
  const bernabeuMatches = stadiumMod.searchStadiums('Bernabeu');
  assert.ok(bernabeuMatches.length >= 1);

  // 6. TACTICAL_SCENARIOS: strictly 4 distinct options + valid answer index + valid pitch tokens
  assert.ok(ext.TACTICAL_SCENARIOS.length >= 20);
  for (const scenario of ext.TACTICAL_SCENARIOS) {
    assert.ok(scenario.titlePl.trim().length > 4);
    assert.ok(scenario.promptPl.trim().length > 10);
    assert.equal(scenario.options.length, 4, `Tactical scenario ${scenario.id} must have strictly 4 options`);
    assert.ok(
      Number.isInteger(scenario.correctIndex) && scenario.correctIndex >= 0 && scenario.correctIndex <= 3,
      `Invalid correctIndex ${scenario.correctIndex} in ${scenario.id}`
    );
    const uniqueOpts = new Set(scenario.options.map((o) => o.trim().toLowerCase()));
    assert.equal(uniqueOpts.size, 4, `Duplicate option detected in tactical scenario ${scenario.id}`);
    for (const token of scenario.tokens) {
      assert.ok(token.x >= 0 && token.x <= 100 && token.y >= 0 && token.y <= 100);
    }
    assert.ok(scenario.explanationPl.trim().length > 15);
  }
});

test('V4 final audit: lazy-chunk isolation prevents games, datasets, and admin studios from leaking into homepage bundle', () => {
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const appSource = fs.readFileSync(path.join(repoRoot, 'src/App.tsx'), 'utf8');
  const gamesHubSource = fs.readFileSync(path.join(repoRoot, 'src/components/games/GamesHubView.tsx'), 'utf8');
  const adminSource = fs.readFileSync(path.join(repoRoot, 'src/components/AdminStudioModal.tsx'), 'utf8');
  const cacheMgrSource = fs.readFileSync(path.join(repoRoot, 'services/cacheManager.ts'), 'utf8');

  // Homepage App.tsx must lazy-load GamesHubView, AdminStudioModal, StatsPicksView, and DailyReportHubView
  assert.match(appSource, /const GamesHubView = lazy\(/);
  assert.match(appSource, /const AdminStudioModal = lazy\(/);
  assert.match(appSource, /const StatsPicksView = lazy\(/);
  assert.match(appSource, /const DailyReportHubView = lazy\(/);
  assert.equal(appSource.includes('gamesPlayers'), false);
  assert.equal(appSource.includes('gamesExtendedData'), false);

  // GamesHubView must lazy-load ALL 13 games and never statically import heavy player/extended datasets
  const all13Games = [
    'FutbolGridGame',
    'FutbolConnectionsGame',
    'CareerPathGame',
    'FutbolBingoGame',
    'HigherLowerGame',
    'FootballSprintGame',
    'Top10Game',
    'LegacyGame',
    'LinkGame',
    'SquadSliceGame',
    'TacticalIQGame',
    'MemoryXIGame',
    'StadiumDetectiveGame',
  ];
  for (const gameComp of all13Games) {
    assert.match(
      gamesHubSource,
      new RegExp(`const ${gameComp} = lazy\\(`),
      `Expected ${gameComp} to be React.lazy-loaded inside GamesHubView.tsx`
    );
  }
  assert.equal(gamesHubSource.includes("from '../../data/gamesPlayers'"), false);
  assert.equal(gamesHubSource.includes("from '../../data/gamesExtendedData'"), false);

  // AdminStudioModal must lazy-load DailyStoriesStudio
  assert.match(adminSource, /const DailyStoriesStudio = lazy\(/);

  // cacheManager must not pull lazy appleGraphicGenerator into the homepage bundle
  assert.equal(cacheMgrSource.includes("from './appleGraphicGenerator'"), false);
});

test('Task 21: extractCleanArticleFromHtml cleans Transfery.info & BBC HTML with zero HTML tags or ad boilerplate', async () => {
  const {
    extractCleanArticleFromHtml,
    isExtractedArticlePolish,
    handleArticleExtract,
  } = await import('../../api/_lib/articleExtractor.ts');

  const transferyMockHtml = `
    <!doctype html>
    <html lang="pl">
      <head>
        <meta property="og:image" content="https://cdn.transfery.info/img/lewandowski-hd.jpg" />
        <meta name="author" content="Kamil Rogólski" />
        <style>.advert { display: block; }</style>
        <script>window.ads = true; console.log("<p>fake</p>");</script>
      </head>
      <body class="page-with-sidebar">
        <header><nav><a href="/">Strona główna</a><a href="/transfery">Transfery</a></nav></header>
        <div class="cookie-consent"><p>Wykorzystujemy pliki cookie w celu personalizacji reklam i analizy ruchu.</p></div>
        <main>
          <article>
            <h1>OFICJALNIE: Robert Lewandowski przedłużył kontrakt z FC Barceloną</h1>
            <div class="advert-banner"><p>Reklama: Sprawdź najlepsze kursy bukmacherskie na dzisiejsze mecze!</p></div>
            <p>FC Barcelona oficjalnie potwierdziła przedłużenie umowy z <strong>Robertem Lewandowskim</strong> do czerwca 2027 roku.<br>Polski napastnik pozostaje kluczowym filarem ofensywy zespołu Hansiego Flicka.</p>
            <p>Czytaj także: Wojciech Szczęsny podjął decyzję w sprawie przyszłości w stolicy Katalonii.</p>
            <p>Zobacz również: Real Madryt szykuje wielką ofensywę transferową na środek pola.</p>
            <p>Reklama</p>
            <p>Krótka etykieta</p>
            <h2>Szczegóły nowego porozumienia</h2>
            <p>Według katalońskich mediów 37-letni snajper zgodził się na elastyczną strukturę wynagrodzenia&nbsp;uzależnioną od liczby występów oraz zdobytych trofeów w Lidze Mistrzów.</p>
            <blockquote>„Czuję się w Barcelonie znakomicie i wciąż mam ogromny głód bramek oraz tytułów” – powiedział kapitan reprezentacji Polski.</blockquote>
            <div class="newsletter-box"><p>Zapisz się do newslettera i otrzymuj najgorętsze informacje transferowe codziennie rano!</p></div>
            <div class="related-articles">
              <h3>Czytaj także</h3>
              <p>Inny linkowany artykuł o Premier League i Liverpoolu w tym oknie transferowym.</p>
            </div>
            <p>W bieżącym sezonie Lewandowski zdobył już ponad dwadzieścia bramek we wszystkich rozgrywkach i przewodzi klasyfikacji strzelców La Ligi.</p>
          </article>
        </main>
        <aside class="sidebar"><p>Najpopularniejsze dzisiaj w serwisie Transfery.info oraz komentarze kibiców.</p></aside>
        <footer><p>Copyright © 2026 Transfery.info. All rights reserved.</p></footer>
      </body>
    </html>
  `;

  const plResult = extractCleanArticleFromHtml(
    transferyMockHtml,
    'https://transfery.info/aktualnosci/lewandowski'
  );

  assert.ok(
    plResult.paragraphs.length >= 3,
    `Expected >= 3 clean Polish paragraphs, got ${plResult.paragraphs.length}`
  );
  assert.equal(plResult.hdImage, 'https://cdn.transfery.info/img/lewandowski-hd.jpg');
  assert.equal(plResult.author, 'Kamil Rogólski');
  assert.ok(plResult.subheadings.includes('Szczegóły nowego porozumienia'));
  assert.equal(isExtractedArticlePolish(plResult.paragraphs), true);

  const joinedPl = [...plResult.paragraphs, ...plResult.subheadings].join('\n');
  assert.equal(joinedPl.includes('<'), false);
  assert.equal(joinedPl.includes('>'), false);
  assert.equal(joinedPl.includes('&nbsp;'), false);
  assert.equal(/czytaj\s+tak[żz]e/i.test(joinedPl), false);
  assert.equal(/zobacz\s+r[oó]wnie[żz]/i.test(joinedPl), false);
  assert.equal(/reklama/i.test(joinedPl), false);
  assert.equal(/newsletter/i.test(joinedPl), false);
  assert.equal(/pliki\s+cookie/i.test(joinedPl), false);
  assert.equal(/window\.ads/i.test(joinedPl), false);
  assert.ok(joinedPl.includes('FC Barcelona oficjalnie potwierdziła przedłużenie umowy'));
  assert.ok(joinedPl.includes('przewodzi klasyfikacji strzelców La Ligi'));

  // Mock BBC Sport English HTML with JSON-LD + ads/newsletter clutter
  const bbcMockHtml = `
    <!doctype html>
    <html lang="en">
      <head>
        <script type="application/ld+json">
          {
            "@context": "https://schema.org",
            "@type": "NewsArticle",
            "headline": "Arsenal agree deal to sign Bundesliga midfielder",
            "author": { "@type": "Person", "name": "David Ornstein" },
            "image": { "@type": "ImageObject", "url": "https://ichef.bbci.co.uk/sport/1024/arsenal.jpg" },
            "articleBody": "Arsenal have reached a full agreement to sign the German international midfielder ahead of the summer window.\\n\\nMikel Arteta identified the 23-year-old as his top midfield priority following detailed scouting across the Bundesliga campaign.\\n\\nThe Gunners will pay an initial fee of £55m with performance-related add-ons tied to Champions League qualification."
          }
        </script>
      </head>
      <body>
        <article>
          <div data-component="text-block">
            <p>Arsenal have reached a full agreement to sign the German international midfielder ahead of the summer window.</p>
          </div>
          <div class="promo-newsletter">
            <p>Sign up to our newsletter for daily Premier League transfer alerts and match analysis.</p>
          </div>
          <div data-component="text-block">
            <p>Mikel Arteta identified the 23-year-old as his top midfield priority following detailed scouting across the Bundesliga campaign.</p>
            <p>Follow us on Twitter and Instagram for live updates.</p>
            <p>The Gunners will pay an initial fee of £55m with performance-related add-ons tied to Champions League qualification.</p>
          </div>
        </article>
      </body>
    </html>
  `;

  const enResult = extractCleanArticleFromHtml(
    bbcMockHtml,
    'https://www.bbc.com/sport/football/articles/c123456'
  );
  assert.ok(enResult.paragraphs.length >= 3);
  assert.equal(enResult.author, 'David Ornstein');
  assert.equal(enResult.hdImage, 'https://ichef.bbci.co.uk/sport/1024/arsenal.jpg');
  assert.equal(isExtractedArticlePolish(enResult.paragraphs), false);

  const joinedEn = enResult.paragraphs.join('\n');
  assert.equal(joinedEn.includes('<'), false);
  assert.equal(joinedEn.includes('>'), false);
  assert.equal(/sign up to our newsletter/i.test(joinedEn), false);
  assert.equal(/follow us on/i.test(joinedEn), false);
  assert.ok(joinedEn.includes('Mikel Arteta identified the 23-year-old'));

  // SSRF Guard check: private IPs, localhost, and cloud metadata endpoints must be rejected with 400
  for (const blockedUrl of [
    'http://127.0.0.1/admin',
    'http://localhost:3000/secret',
    'http://169.254.169.254/latest/meta-data/',
    'http://10.0.0.1/internal',
    'file:///etc/passwd',
  ]) {
    const blocked = await handleArticleExtract(blockedUrl);
    assert.equal(blocked.status, 400, `Expected SSRF block 400 for ${blockedUrl}`);
    assert.equal(blocked.payload.ok, false);
  }

  // Verify Gemini Editorial Studio was completely removed from ArticleReaderModal and TikTok badge has no '@'
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const modalSource = fs.readFileSync(
    path.join(repoRoot, 'src/components/modals/ArticleReaderModal.tsx'),
    'utf8'
  );
  const socialBarSource = fs.readFileSync(
    path.join(repoRoot, 'src/components/SocialLinksBar.tsx'),
    'utf8'
  );
  assert.equal(modalSource.includes('Gemini Editorial Studio'), false);
  assert.equal(modalSource.includes('deepArticleEngine'), false);
  assert.equal(modalSource.includes('ai-editorial-rewrite-btn'), false);
  assert.ok(modalSource.includes('/api/feeds/article?url='));
  assert.ok(modalSource.includes('Co sądzisz o tym ruchu?'));
  assert.equal(socialBarSource.includes("VELOGOAL_TIKTOK_HANDLE = 'velogoal6'"), true);
});

test('The Odds API: normalizeClubForOdds & fixture matching align accented/aliased clubs within ±20h', async () => {
  const {
    clubNamesMatchForOdds,
    LEAGUE_TO_ODDS_SPORT_KEY,
    matchFixtureToOddsEvents,
    normalizeClubForOdds,
  } = await import('../../api/_lib/oddsProvider.ts');

  // Verify official VeloGoal -> The Odds API v4 sport key mappings
  assert.equal(LEAGUE_TO_ODDS_SPORT_KEY['eng.1'], 'soccer_epl');
  assert.equal(LEAGUE_TO_ODDS_SPORT_KEY['esp.1'], 'soccer_spain_la_liga');
  assert.equal(LEAGUE_TO_ODDS_SPORT_KEY['ger.1'], 'soccer_germany_bundesliga');
  assert.equal(LEAGUE_TO_ODDS_SPORT_KEY['ita.1'], 'soccer_italy_serie_a');
  assert.equal(LEAGUE_TO_ODDS_SPORT_KEY['fra.1'], 'soccer_france_ligue_one');
  assert.equal(LEAGUE_TO_ODDS_SPORT_KEY['uefa.champions'], 'soccer_uefa_champs_league');
  assert.equal(LEAGUE_TO_ODDS_SPORT_KEY['uefa.europa'], 'soccer_uefa_europa_league');
  assert.equal(LEAGUE_TO_ODDS_SPORT_KEY['pol.1'], 'soccer_poland_ekstraklasa');

  // Club normalizer checks
  assert.equal(normalizeClubForOdds('RCD Espanyol'), normalizeClubForOdds('Espanyol'));
  assert.equal(normalizeClubForOdds('FC Bayern München'), normalizeClubForOdds('Bayern Munich'));
  assert.equal(normalizeClubForOdds('Man Utd'), normalizeClubForOdds('Manchester United'));
  assert.equal(normalizeClubForOdds('Spurs'), normalizeClubForOdds('Tottenham Hotspur'));
  assert.equal(normalizeClubForOdds('Lech'), normalizeClubForOdds('Lech Poznań'));
  assert.equal(normalizeClubForOdds('PSG'), normalizeClubForOdds('Paris Saint-Germain'));
  assert.equal(normalizeClubForOdds('Inter'), normalizeClubForOdds('Internazionale'));
  assert.equal(normalizeClubForOdds('Atleti'), normalizeClubForOdds('Atlético de Madrid'));

  // Disambiguation: Manchester United must NOT match Manchester City
  assert.equal(clubNamesMatchForOdds('Man Utd', 'Man City'), false);
  assert.equal(clubNamesMatchForOdds('Real Madrid', 'Atletico Madrid'), false);

  const kickoffBase = '2026-12-29T19:45:00Z';
  const oddsEvents = [
    {
      homeTeam: 'Espanyol',
      awayTeam: 'Real Sociedad',
      homeNorm: normalizeClubForOdds('Espanyol'),
      awayNorm: normalizeClubForOdds('Real Sociedad'),
      commenceMs: Date.parse('2026-12-29T20:00:00Z'),
      odds: { odd1: 3.1, oddX: 3.25, odd2: 2.35, source: 'bookmaker' as const, bookmakerCount: 8 },
    },
    {
      homeTeam: 'Bayern Munich',
      awayTeam: 'Manchester United',
      homeNorm: normalizeClubForOdds('Bayern Munich'),
      awayNorm: normalizeClubForOdds('Manchester United'),
      commenceMs: Date.parse('2026-12-30T20:00:00Z'),
      odds: { odd1: 1.55, oddX: 4.4, odd2: 5.5, source: 'bookmaker' as const, bookmakerCount: 11 },
    },
  ];

  // Matches within ±20 hours
  const matchedEsp = matchFixtureToOddsEvents('RCD Espanyol', 'Real Sociedad', kickoffBase, oddsEvents);
  assert.ok(matchedEsp);
  assert.equal(matchedEsp.odd1, 3.1);
  assert.equal(matchedEsp.source, 'bookmaker');

  const matchedUcl = matchFixtureToOddsEvents(
    'FC Bayern München',
    'Man Utd',
    '2026-12-30T19:00:00Z',
    oddsEvents
  );
  assert.ok(matchedUcl);
  assert.equal(matchedUcl.odd1, 1.55);
  assert.equal(matchedUcl.bookmakerCount, 11);

  // Rejects fixture more than ±20 hours away
  const tooFar = matchFixtureToOddsEvents(
    'RCD Espanyol',
    'Real Sociedad',
    '2027-01-02T20:00:00Z',
    oddsEvents
  );
  assert.equal(tooFar, null);
});

test('The Odds API: median EU bookmaker consensus, vig-free Dutching Double Chance (1X/X2), and prob*odd <= 1.08 guard', async () => {
  const { computeMedianConsensusOdds } = await import('../../api/_lib/oddsProvider.ts');
  const {
    blendBookmakerAndFormProbabilities,
    computeCalibratedFallbackOdd,
    computeDoubleChanceDutchingOdds,
    enforceOddsSanityGuard,
    getOddsSourceLabel,
  } = await import('./oddsMath.ts');

  // 1. Median consensus prefers sharp EU books & resists an extreme outlier
  const bookmakers = [
    {
      key: 'pinnacle',
      title: 'Pinnacle',
      markets: [
        {
          key: 'h2h',
          outcomes: [
            { name: 'Arsenal', price: 1.82 },
            { name: 'Draw', price: 3.7 },
            { name: 'Chelsea', price: 4.5 },
          ],
        },
      ],
    },
    {
      key: 'betclic',
      title: 'Betclic',
      markets: [
        {
          key: 'h2h',
          outcomes: [
            { name: 'Arsenal', price: 1.8 },
            { name: 'Draw', price: 3.65 },
            { name: 'Chelsea', price: 4.4 },
          ],
        },
      ],
    },
    {
      key: 'unibet_eu',
      title: 'Unibet',
      markets: [
        {
          key: 'h2h',
          outcomes: [
            { name: 'Arsenal', price: 1.84 },
            { name: 'Draw', price: 3.75 },
            { name: 'Chelsea', price: 4.6 },
          ],
        },
      ],
    },
    {
      key: 'wild_outlier_book',
      title: 'OutlierBook',
      markets: [
        {
          key: 'h2h',
          outcomes: [
            { name: 'Arsenal', price: 9.5 },
            { name: 'Draw', price: 12.0 },
            { name: 'Chelsea', price: 1.15 },
          ],
        },
      ],
    },
  ];

  const consensus = computeMedianConsensusOdds(bookmakers, 'Arsenal', 'Chelsea');
  assert.ok(consensus);
  assert.equal(consensus.source, 'bookmaker');
  assert.equal(consensus.bookmakerCount, 4);
  assert.equal(consensus.odd1, 1.82);
  assert.equal(consensus.oddX, 3.7);
  assert.equal(consensus.odd2, 4.5);

  // 2. Vig-free Dutching Double Chance (5.5% margin)
  const dc = computeDoubleChanceDutchingOdds(consensus.odd1, consensus.oddX, consensus.odd2, 0.055);
  assert.ok(dc.odd1X >= 1.15 && dc.odd1X <= 1.32, `Expected realistic 1X odd, got ${dc.odd1X}`);
  assert.ok(dc.oddX2 >= 1.85 && dc.oddX2 <= 2.15, `Expected realistic X2 odd, got ${dc.oddX2}`);
  assert.ok(dc.odd12 >= 1.18 && dc.odd12 <= 1.38, `Expected realistic 12 odd, got ${dc.odd12}`);

  // 3. 85% market / 15% form probability blending aligns with bookmaker favorite
  const blended = blendBookmakerAndFormProbabilities(consensus, { home: 40, draw: 30, away: 30 });
  assert.equal(blended.home + blended.draw + blended.away, 100);
  assert.ok(blended.home >= 48 && blended.home <= 56, `Expected blended home prob ~51%, got ${blended.home}%`);

  // 4. Calibrated fallback & hard prob * odd <= 1.08 sanity guard
  for (const pct of [15, 25, 40, 55, 70, 85, 92]) {
    const fallbackOdd = computeCalibratedFallbackOdd(pct, 0.06);
    assert.ok(
      (pct / 100) * fallbackOdd <= 1.08 + 1e-9,
      `Calibrated fallback violated prob*odd <= 1.08 at ${pct}%: odd=${fallbackOdd}`
    );
    const guarded = enforceOddsSanityGuard(pct, 5.0);
    assert.ok(
      (pct / 100) * guarded <= 1.08 + 1e-9,
      `Sanity guard violated prob*odd <= 1.08 at ${pct}%: guarded=${guarded}`
    );
  }

  // 5. Honest 3-tier localized labels
  assert.equal(getOddsSourceLabel('bookmaker', 'pl'), 'Kurs bukmacherski');
  assert.equal(getOddsSourceLabel('espn', 'pl'), 'Kurs rynkowy');
  assert.equal(getOddsSourceLabel('baseline', 'pl'), 'Kurs szacowany');
});

test('curateVipDailyNews strictly rejects Dundee listicles, Socceroos, and Bristol City/Oxford filler while picking ONLY 5 VIP stories', () => {
  const nowMs = Date.parse('2026-12-29T15:00:00Z');

  const junkListicle = {
    id: 'junk-dundee',
    title: '13 rules of being a good football captain (Dundee)',
    description: 'Opinion feature on leadership in Scottish Premiership.',
    sourceName: 'The Guardian',
    imageUrl: 'https://i.guim.co.uk/img/media/dundee.jpg',
    publishedAt: '2026-12-29T14:30:00Z',
  };
  const junkSocceroos = {
    id: 'junk-socceroos',
    title: 'Socceroos lose Tony Popovic after Australia friendly setback',
    description: 'Australia head coach leaves role ahead of A-League break.',
    sourceName: 'ESPN FC',
    imageUrl: 'https://a.espncdn.com/photo/socceroos.jpg',
    publishedAt: '2026-12-29T14:20:00Z',
  };
  const junkBristol = {
    id: 'junk-bristol',
    title: 'Bristol City talks with Oxford manager Ramsey over Championship vacancy',
    description: 'Bristol City hold talks with Oxford United boss Ramsey.',
    sourceName: 'BBC Sport',
    imageUrl: 'https://ichef.bbci.co.uk/sport/1024/bristol.jpg',
    publishedAt: '2026-12-29T14:15:00Z',
  };

  const vipRealMadrid = {
    id: 'vip-real',
    title: 'Official: Real Madrid extend Kylian Mbappe contract after hat-trick',
    description: 'Real Madrid confirmed a landmark new contract for Kylian Mbappe.',
    sourceName: 'BBC Sport',
    imageUrl: 'https://ichef.bbci.co.uk/sport/1024/mbappe.jpg',
    publishedAt: '2026-12-29T13:00:00Z',
  };
  const vipBayern = {
    id: 'vip-bayern',
    title: 'Bayern Munich confirm Harry Kane injury update ahead of Champions League',
    description: 'Bayern Munich striker Harry Kane returned to full training.',
    sourceName: 'Sky Sports',
    imageUrl: 'https://e0.365dm.com/26/12/1600x900/kane.jpg',
    publishedAt: '2026-12-29T12:00:00Z',
  };
  const vipArsenal = {
    id: 'vip-arsenal',
    title: 'Arsenal agree record signing for Bundesliga midfielder before derby',
    description: 'Arsenal finalized terms in a major Premier League transfer deal.',
    sourceName: 'Sky Sports',
    imageUrl: 'https://e0.365dm.com/26/12/1600x900/arsenal.jpg',
    publishedAt: '2026-12-29T11:30:00Z',
  };
  const vipLewandowski = {
    id: 'vip-lewandowski',
    title: 'Robert Lewandowski sets new scoring record in Ekstraklasa and Poland camp',
    description: 'Kapitan reprezentacji Polski przekroczył historyczną barierę bramek.',
    sourceName: 'Meczyki',
    imageUrl: 'https://cdn.meczyki.pl/img/lewandowski-hd.jpg',
    publishedAt: '2026-12-28T06:00:00Z', // 33h ago -> tests 24h -> 48h graceful widening!
  };
  const vipBarcelona = {
    id: 'vip-barcelona',
    title: 'Barcelona prepare Lamine Yamal contract extension after El Clasico win',
    description: 'Barcelona reached agreement with Lamine Yamal on a long-term deal.',
    sourceName: 'ESPN FC',
    imageUrl: 'https://a.espncdn.com/photo/yamal.jpg',
    publishedAt: '2026-12-28T04:00:00Z', // 35h ago -> tests 24h -> 48h graceful widening!
  };

  const selected = curateVipDailyNews(
    [
      junkListicle,
      junkSocceroos,
      junkBristol,
      vipRealMadrid,
      vipBayern,
      vipArsenal,
      vipLewandowski,
      vipBarcelona,
    ],
    5,
    { nowMs }
  );

  assert.equal(selected.length, 5);
  const selectedIds = new Set(selected.map((s) => s.id));
  assert.equal(selectedIds.has('junk-dundee'), false, 'Dundee listicle MUST be rejected');
  assert.equal(selectedIds.has('junk-socceroos'), false, 'Socceroos MUST be rejected');
  assert.equal(selectedIds.has('junk-bristol'), false, 'Bristol City / Oxford MUST be rejected');

  for (const expectedId of [
    'vip-real',
    'vip-bayern',
    'vip-arsenal',
    'vip-lewandowski',
    'vip-barcelona',
  ]) {
    assert.equal(selectedIds.has(expectedId), true, `Expected VIP story ${expectedId} to be selected`);
  }
});

test('5-story 50/50 split-screen daily4 OG slides, zero-ellipsis Polish copy, and 1-5 IG caption work cleanly', async () => {
  // 1. Zero-ellipsis headline (<= 56 chars) & complete sentence summary (<= 105 chars, no generic filler)
  const longHeadline =
    'Real Madryt potwierdza wielki transfer gwiazdy Premier League przed startem fazy pucharowej Ligi Mistrzów...';
  const cleanHl = fitNoEllipsisHeadline(longHeadline, 56);
  assert.ok(cleanHl.length > 10 && cleanHl.length <= 56);
  assert.equal(cleanHl.includes('...'), false);
  assert.equal(cleanHl.includes('…'), false);

  const genericSummary = fitCompleteSentence(
    'Najważniejsze szczegóły znajdziesz w VeloGoal',
    105,
    'Lewandowski z dubletem dla Barcelony'
  );
  assert.equal(/najwa[żz]niejsze\s+szczeg[oó][łl]y/i.test(genericSummary), false);
  assert.equal(/[.!?]$/.test(genericSummary), true);
  assert.equal(genericSummary.includes('...'), false);
  assert.equal(genericSummary.includes('…'), false);

  const concreteSummary = fitCompleteSentence(
    'FC Barcelona potwierdziła przedłużenie kontraktu z Robertem Lewandowskim do 2027 roku. Polak pozostaje liderem ataku zespołu Flicka...',
    105
  );
  assert.ok(concreteSummary.length <= 105);
  assert.equal(/[.!?]$/.test(concreteSummary), true);
  assert.equal(concreteSummary.includes('...'), false);
  assert.equal(concreteSummary.includes('…'), false);

  // 2. buildDaily4OgImageUrls packs 5 stories onto 4 slides (Slide 2: #2 & #3, Slide 3: #4 & #5)
  const fiveStories = [
    { title: 'Real Madryt z nową umową Mbappe', description: 'Francuz zostaje na Bernabeu do 2030 roku.', club: 'Real Madrid', img: 'https://ichef.bbci.co.uk/1024/1.jpg', articleUrl: 'https://bbc.co.uk/1' },
    { title: 'Bayern wraca na fotel lidera', description: 'Harry Kane ustrzelił dublet w Monachium.', club: 'Bayern Munich', img: 'https://e0.365dm.com/1600x900/2.jpg', articleUrl: 'https://skysports.com/2' },
    { title: 'Arsenal wygrywa derby Londynu', description: 'Saka poprowadził Kanonierów do kompletu punktów.', club: 'Arsenal', img: 'https://i.guim.co.uk/img/3.jpg?width=1200', articleUrl: 'https://theguardian.com/3' },
    { title: 'Lewandowski z kolejnym rekordem', description: 'Polski napastnik wyprzedził legendę La Ligi.', club: 'Barcelona', img: 'https://a.espncdn.com/4.jpg', articleUrl: 'https://espn.com/4' },
    { title: 'Zieliński bohaterem Interu', description: 'Pomocnik reprezentacji Polski zaliczył dwie asysty.', club: 'Inter Milan', img: 'https://ichef.bbci.co.uk/1024/5.jpg', articleUrl: 'https://bbc.co.uk/5' },
  ];
  const ogUrls = buildDaily4OgImageUrls({
    dateLabel: '29.12.2026',
    stories: fiveStories,
  });
  assert.equal(ogUrls.length, 4);
  assert.ok(ogUrls[1].includes('t1=') && ogUrls[1].includes('t2='));
  assert.equal(ogUrls[1].includes('t3='), false, 'Slide 2 must contain ONLY 2 stories (#2 & #3)');
  assert.ok(ogUrls[2].includes('t1=') && ogUrls[2].includes('t2='));
  assert.equal(ogUrls[2].includes('t3='), false, 'Slide 3 must contain ONLY 2 stories (#4 & #5)');

  // 3. Caption lists 1-5 cleanly with 1-5 CTA and plain TikTok name (velogoal6)
  const cap = buildDaily4Caption({ dateLabel: '29.12.2026', stories: fiveStories });
  assert.ok(cap.includes('1️⃣') && cap.includes('5️⃣'));
  assert.equal(cap.includes('6️⃣'), false);
  assert.equal(cap.includes('7️⃣'), false);
  assert.ok(cap.includes('Który temat dzisiaj najmocniejszy? Daj 1–5 w komentarzu! 👇'));
  assert.ok(cap.includes('👉 Wyniki, składy i gry na żywo: velogoal.vercel.app | TikTok: velogoal6'));
  assert.equal(cap.includes('@velogoal6'), false);

  // 4. Render all 4 slides via api/og handler (including Slide 2 & Slide 3 50/50 split-screen)
  const invokeOg = async (url: string) => {
    let statusCode = 0;
    const headers: Record<string, string> = {};
    let payload: Buffer | string = '';
    const res = {
      status(code: number) {
        statusCode = code;
        return this;
      },
      setHeader(name: string, value: string) {
        headers[name.toLowerCase()] = value;
      },
      send(body: Buffer | string) {
        payload = body;
      },
    };
    await ogHandler({ url, headers: { host: 'velogoal.vercel.app' } }, res);
    return { statusCode, headers, payload };
  };

  for (const slideUrl of [
    '/api/og?mode=daily4&slide=1&title=Real+Madryt+z+nowym+kontraktem+Mbappe&description=Francuz+podpisal+umowe+do+2030+roku.&club=LA+LIGA&date=29.12.2026',
    '/api/og?mode=daily4&slide=2&t1=Bayern+wygrywa+hit+Bundesligi&d1=Harry+Kane+zdobyl+dwie+bramki+w+pierwszej+polowie.&c1=BAYERN&t2=Arsenal+zwycieza+w+derbach+Londynu&d2=Bukayo+Saka+przesadzil+o+wygranej+Kanonierow.&c2=PREMIER+LEAGUE&date=29.12.2026',
    '/api/og?mode=daily4&slide=3&t1=Lewandowski+bije+kolejny+rekord&d1=Polak+strzelil+gola+w+trzecim+meczu+z+rzedu.&c1=POLACY&t2=Zielinski+z+asysta+dla+Interu&d2=Inter+pewnie+pokonal+rywala+na+San+Siro.&c2=SERIE+A&date=29.12.2026',
    '/api/og?mode=daily4&slide=4&date=29.12.2026',
  ]) {
    const rendered = await invokeOg(slideUrl);
    assert.equal(rendered.statusCode, 200, `Expected HTTP 200 for ${slideUrl}`);
    assert.match(rendered.headers['content-type'] || '', /^image\/(png|jpeg|svg\+xml)/);
    assert.ok(Buffer.byteLength(rendered.payload) > 1000);
  }
});

test('Task 22: modular 600+ men footballers DB, 70+ clubs & 55+ nations metadata, expanded extended datasets, <1ms search, and zero homepage leakage', async () => {
  const [playersMod, ext, engine] = await Promise.all([
    import('../data/gamesPlayers.ts'),
    import('../data/gamesExtendedData.ts'),
    import('./gamesEngine.ts'),
  ]);

  // 1. Modular roster >= 600 unique real men's players, synced with VERIFIED_GAMES_PLAYERS_COUNT
  assert.ok(
    playersMod.GAMES_PLAYERS_COUNT >= 600,
    `Expected >= 600 players, got ${playersMod.GAMES_PLAYERS_COUNT}`
  );
  assert.equal(engine.VERIFIED_GAMES_PLAYERS_COUNT, playersMod.GAMES_PLAYERS_COUNT);

  const seenIds = new Set<string>();
  for (const p of playersMod.GAMES_PLAYERS) {
    assert.ok(!seenIds.has(p.id), `Duplicate player id: ${p.id}`);
    seenIds.add(p.id);
    assert.ok(Boolean(playersMod.GAME_CLUBS[p.primaryClub]), `Invalid primaryClub ${p.primaryClub} on ${p.id}`);
    assert.ok(p.popularityTier === 1 || p.popularityTier === 2 || p.popularityTier === 3);
    for (const c of p.clubs) {
      assert.ok(Boolean(playersMod.GAME_CLUBS[c]), `Unregistered club ${c} on ${p.id}`);
    }
  }

  // 2. Rich CLUB_METADATA (70+) and NATION_METADATA (55+)
  assert.ok(Object.keys(playersMod.CLUB_METADATA).length >= 70);
  assert.ok(Object.keys(playersMod.NATION_METADATA).length >= 55);
  for (const club of Object.values(playersMod.CLUB_METADATA)) {
    assert.ok(club.name.length > 1 && club.shortName.length >= 2);
    assert.match(club.primaryColor, /^#[0-9A-Fa-f]{6}$/);
    assert.match(club.secondaryColor, /^#[0-9A-Fa-f]{6}$/);
    assert.ok(club.league.length > 1);
  }
  for (const nat of Object.values(playersMod.NATION_METADATA)) {
    assert.ok(nat.code.length === 2 && nat.namePl.length > 1 && nat.flag.length > 0);
    assert.match(nat.primaryColor, /^#[0-9A-Fa-f]{6}$/);
  }

  // 3. Expanded TOP10_LISTS (+10 -> >=30), FAMOUS_SQUADS (+6 -> >=21), STADIUMS_DATA (+10 -> >=38)
  assert.ok(ext.TOP10_LISTS.length >= 30, `Expected >=30 Top10 lists, got ${ext.TOP10_LISTS.length}`);
  assert.ok(ext.FAMOUS_SQUADS.length >= 21, `Expected >=21 Famous Squads, got ${ext.FAMOUS_SQUADS.length}`);
  assert.ok(ext.STADIUMS_DATA.length >= 38, `Expected >=38 Stadiums, got ${ext.STADIUMS_DATA.length}`);

  // 4. Blazing-fast <1ms indexed autocomplete search
  assert.equal(playersMod.searchPlayers('lewan')[0]?.id, 'robert_lewandowski');
  assert.equal(playersMod.searchPlayers('mbape')[0]?.id, 'kylian_mbappe');
  assert.equal(playersMod.searchPlayers('szczes')[0]?.id, 'wojciech_szczesny');
  assert.equal(playersMod.searchPlayers('pele')[0]?.id, 'pele');

  const queries = ['lewan', 'mbape', 'szczes', 'haland', 'messi', 'ronaldo', 'yamal', 'boniek', 'zidane', 'kimmich'];
  const t0 = performance.now();
  for (let i = 0; i < 40; i += 1) {
    for (const q of queries) playersMod.searchPlayers(q, 8);
  }
  const avgMs = (performance.now() - t0) / (queries.length * 40);
  assert.ok(avgMs < 1.0, `Expected searchPlayers avg < 1ms, got ${avgMs.toFixed(3)}ms`);

  // 5. Hard performance lock: homepage App.tsx & GamesHubView never import src/data/players
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const appSource = fs.readFileSync(path.join(repoRoot, 'src/App.tsx'), 'utf8');
  const hubSource = fs.readFileSync(path.join(repoRoot, 'src/components/games/GamesHubView.tsx'), 'utf8');
  assert.equal(appSource.includes('data/players'), false);
  assert.equal(hubSource.includes('data/players'), false);
});

test('Task 23: unified game visual assets (PlayerAvatar, ClubBadge, NationBadge, TrophyBadge, PlayerSearchInput), memory cache, and lazy isolation', async () => {
  const [assets, playersMod] = await Promise.all([
    import('../components/games/ui/visualAssets.ts'),
    import('../data/gamesPlayers.ts'),
  ]);

  // 1. Player headshot URL builder + initials + in-memory failed URL cache
  assert.equal(
    assets.getPlayerHeadshotUrl(125824),
    'https://a.espncdn.com/i/headshots/soccer/players/full/125824.png'
  );
  assert.equal(assets.getPlayerHeadshotUrl(undefined), null);
  assert.equal(assets.getPlayerHeadshotUrl(0), null);
  assert.equal(assets.getPlayerInitials('Robert Lewandowski'), 'RL');
  assert.equal(assets.getPlayerInitials('Neymar'), 'NE');
  assert.equal(assets.getPlayerInitials('Vinícius Jr.'), 'VJ');

  const sampleBrokenUrl = 'https://a.espncdn.com/i/headshots/soccer/players/full/999999999.png';
  assert.equal(assets.hasAssetUrlFailed(sampleBrokenUrl), false);
  assets.markAssetUrlFailed(sampleBrokenUrl);
  assert.equal(assets.hasAssetUrlFailed(sampleBrokenUrl), true);
  assets.FAILED_ASSET_URLS.delete(sampleBrokenUrl);

  // 2. ClubBadge resolver covers all CLUB_METADATA clubs + graceful unknown fallback
  for (const [clubId, meta] of Object.entries(playersMod.CLUB_METADATA)) {
    const resolved = assets.resolveGameClubVisual(clubId);
    assert.equal(resolved.name, meta.name);
    assert.equal(resolved.shortName, meta.shortName.slice(0, 3).toUpperCase());
    assert.match(resolved.primaryColor, /^#[0-9A-Fa-f]{6}$/);
    assert.match(resolved.secondaryColor, /^#[0-9A-Fa-f]{6}$/);
    if (meta.espnTeamId) {
      assert.equal(
        resolved.logoUrl,
        `https://a.espncdn.com/i/teamlogos/soccer/500/${meta.espnTeamId}.png`
      );
    }
  }
  const unknownClub = assets.resolveGameClubVisual('custom_historic_fc');
  assert.equal(unknownClub.shortName.length >= 2 && unknownClub.shortName.length <= 3, true);
  assert.match(unknownClub.primaryColor, /^#[0-9A-Fa-f]{6}$/);

  // 3. NationBadge resolver maps all 65+ NATION_METADATA entries + UK home nations + flag emojis
  for (const nat of Object.values(playersMod.NATION_METADATA)) {
    const resolved = assets.resolveNationVisual(nat);
    assert.ok(resolved.isoCode, `Expected FlagCDN ISO code for ${nat.code}`);
    assert.equal(resolved.src1x, `https://flagcdn.com/w80/${resolved.isoCode}.png`);
    assert.equal(resolved.src2x, `https://flagcdn.com/w160/${resolved.isoCode}.png`);
  }
  assert.equal(assets.resolveNationVisual('EN').isoCode, 'gb-eng');
  assert.equal(assets.resolveNationVisual('WA').isoCode, 'gb-wls');
  assert.equal(assets.resolveNationVisual('SC').isoCode, 'gb-sct');
  assert.equal(assets.resolveNationVisual('NI').isoCode, 'gb-nir');
  assert.equal(assets.resolveNationVisual('🇵🇱').isoCode, 'pl');
  assert.equal(assets.resolveNationVisual('Polska').isoCode, 'pl');

  // 4. All 5 visual UI components exist, all 9 trophy IDs are rendered, all 6 autocomplete games wire PlayerSearchInput, and homepage stays isolated
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const uiDir = path.join(repoRoot, 'src/components/games/ui');
  for (const filename of [
    'PlayerAvatar.tsx',
    'ClubBadge.tsx',
    'NationBadge.tsx',
    'TrophyBadge.tsx',
    'PlayerSearchInput.tsx',
    'index.ts',
  ]) {
    assert.ok(fs.existsSync(path.join(uiDir, filename)), `Missing ${filename}`);
  }

  const trophySource = fs.readFileSync(path.join(uiDir, 'TrophyBadge.tsx'), 'utf8');
  for (const trophyId of Object.keys(playersMod.GAME_TROPHY_LABELS)) {
    assert.ok(
      trophySource.includes(`'${trophyId}'`),
      `TrophyBadge.tsx missing SVG branch for ${trophyId}`
    );
  }

  const avatarSource = fs.readFileSync(path.join(uiDir, 'PlayerAvatar.tsx'), 'utf8');
  assert.ok(avatarSource.includes('loading="lazy"'));
  assert.ok(avatarSource.includes('decoding="async"'));
  assert.ok(avatarSource.includes('referrerPolicy="no-referrer"'));
  assert.ok(avatarSource.includes('silhouette'));

  const autocompleteGames = [
    'CareerPathGame.tsx',
    'LegacyGame.tsx',
    'FutbolGridGame.tsx',
    'LinkGame.tsx',
    'SquadSliceGame.tsx',
    'Top10Game.tsx',
  ];
  for (const gameFile of autocompleteGames) {
    const src = fs.readFileSync(path.join(repoRoot, 'src/components/games', gameFile), 'utf8');
    assert.ok(
      src.includes('PlayerSearchInput'),
      `${gameFile} must wire shared PlayerSearchInput`
    );
  }

  // Lazy-chunk isolation: HomeView, App, and GamesHubView never eagerly import games/ui
  for (const entryFile of [
    'src/App.tsx',
    'src/components/HomeView.tsx',
    'src/components/games/GamesHubView.tsx',
  ]) {
    const src = fs.readFileSync(path.join(repoRoot, entryFile), 'utf8');
    assert.equal(src.includes('games/ui'), false, `${entryFile} must not eagerly import games/ui`);
  }
});

test('Games Engine Overhaul: historical club-to-league matching, 3 difficulty Grid guarantee (10 seeds), and Link BFS across difficulties', async () => {
  const [playersMod, gridMod, linkMod] = await Promise.all([
    import('../data/gamesPlayers.ts'),
    import('../components/games/futbolGridEngine.ts'),
    import('../components/games/LinkGame.tsx'),
  ]);

  // 1. Historical club-to-league matching: Chiesa, Salah, and Alisson ALL match BOTH Serie A AND Liverpool
  const serieACriterion = { type: 'league' as const, value: 'Serie A' };
  const liverpoolCriterion = { type: 'club' as const, value: 'liverpool' };

  for (const playerId of ['federico_chiesa', 'mohamed_salah', 'alisson_becker']) {
    const player = playersMod.GAMES_PLAYERS_BY_ID[playerId];
    assert.ok(player, `Expected player ${playerId} in GAMES_PLAYERS_BY_ID`);
    const historicalLeagues = playersMod.getPlayerHistoricalLeagues(player);
    assert.ok(
      historicalLeagues.includes('Serie A'),
      `${player.name} must include Serie A in historical leagues, got: ${historicalLeagues.join(', ')}`
    );
    assert.equal(
      playersMod.playerMatchesCriterion(player, serieACriterion),
      true,
      `${player.name} must match league: Serie A`
    );
    assert.equal(
      playersMod.playerMatchesCriterion(player, liverpoolCriterion),
      true,
      `${player.name} must match club: liverpool`
    );
  }

  // 2. Robert Lewandowski matches Ekstraklasa, Bundesliga, AND La Liga historically
  const lewy = playersMod.GAMES_PLAYERS_BY_ID['robert_lewandowski'];
  assert.ok(lewy, 'Expected robert_lewandowski in GAMES_PLAYERS_BY_ID');
  const lewyLeagues = playersMod.getPlayerHistoricalLeagues(lewy);
  for (const expectedLeague of ['Ekstraklasa', 'Bundesliga', 'La Liga']) {
    assert.ok(
      lewyLeagues.includes(expectedLeague),
      `Lewandowski historical leagues must include ${expectedLeague}, got: ${lewyLeagues.join(', ')}`
    );
    assert.equal(
      playersMod.playerMatchesCriterion(lewy, { type: 'league', value: expectedLeague }),
      true,
      `Lewandowski must match league: ${expectedLeague}`
    );
  }

  // 3. FutbolGrid generator on 'easy', 'medium', and 'hard' across 10 random seeds -> 0 impossible boards, every cell >= 2 valid players
  const difficulties = ['easy', 'medium', 'hard'] as const;
  for (const difficulty of difficulties) {
    const minExpected = difficulty === 'easy' ? 6 : difficulty === 'medium' ? 3 : 2;
    for (let i = 0; i < 10; i += 1) {
      const seed = `strict-grid-${difficulty}-seed-${i + 1}`;
      const board = gridMod.generateFutbolGridBoard(seed, difficulty);
      assert.equal(board.rows.length, 3, `Board ${seed} must have 3 rows`);
      assert.equal(board.cols.length, 3, `Board ${seed} must have 3 cols`);
      for (let r = 0; r < 3; r += 1) {
        for (let c = 0; c < 3; c += 1) {
          const validPlayers = gridMod.getMatchingPlayersForCell(board.rows[r], board.cols[c]);
          assert.ok(
            validPlayers.length >= minExpected,
            `Impossible/weak cell (${r},${c}) [${board.rows[r].id} x ${board.cols[c].id}] on ${seed}: got ${validPlayers.length} valid players (need >= ${minExpected})`
          );
        }
      }
    }
  }

  // 4. Link BFS solver on 'easy', 'medium', and 'hard' -> valid solvable path returned every time
  for (const difficulty of difficulties) {
    for (let i = 0; i < 5; i += 1) {
      const seed = `strict-link-${difficulty}-seed-${i + 1}`;
      const puzzle = linkMod.generateLinkPuzzle(seed, { difficulty });
      assert.equal(
        puzzle.optimalPath.solvable,
        true,
        `Link puzzle ${seed} (${difficulty}) must be solvable`
      );
      assert.ok(
        puzzle.optimalPath.distance >= 1 && puzzle.optimalPath.distance <= 5,
        `Link puzzle ${seed} distance out of range: ${puzzle.optimalPath.distance}`
      );
      assert.equal(puzzle.optimalPath.steps.length, puzzle.optimalPath.distance);
      assert.equal(puzzle.optimalPath.playerIds[0], puzzle.startPlayer.id);
      assert.equal(
        puzzle.optimalPath.playerIds[puzzle.optimalPath.playerIds.length - 1],
        puzzle.targetPlayer.id
      );

      // Independently re-verify with findShortestClubLinkPath
      const verified = linkMod.findShortestClubLinkPath(
        puzzle.startPlayer.id,
        puzzle.targetPlayer.id
      );
      assert.equal(verified.solvable, true);
      assert.equal(verified.distance, puzzle.optimalPath.distance);
    }
  }
});

test('Deep Games Fix: ban Tier-3 niche clubs from Daily/Easy/Medium Grid & Bingo (30 seeds), enforce solvability floors, real ESPN league logos, zero orphan clubs, WC x La Liga & api <= 9', async () => {
  const [playersMod, gridMod, bingoMod, leagueBadgeMod] = await Promise.all([
    import('../data/gamesPlayers.ts'),
    import('../components/games/futbolGridEngine.ts'),
    import('../components/games/futbolBingoEngine.ts'),
    import('../components/games/ui/LeagueBadge.tsx'),
  ]);

  // 1. Club tiers in CLUB_METADATA & ZERO orphan clubIds anywhere in GAMES_PLAYERS
  const tier1Expected = [
    'real_madrid', 'barcelona', 'atletico', 'bayern', 'dortmund',
    'man_city', 'arsenal', 'liverpool', 'chelsea', 'man_utd', 'tottenham',
    'inter', 'ac_milan', 'juventus', 'napoli', 'roma', 'psg',
  ];
  for (const id of tier1Expected) {
    assert.equal(playersMod.CLUB_METADATA[id]?.tier, 1, `Expected ${id} to be Tier 1`);
  }

  const tier2Expected = [
    'leverkusen', 'rb_leipzig', 'sevilla', 'valencia', 'villarreal',
    'newcastle', 'aston_villa', 'ajax', 'benfica', 'porto',
    'monaco', 'lyon', 'marseille', 'lech', 'legia',
  ];
  for (const id of tier2Expected) {
    assert.equal(playersMod.CLUB_METADATA[id]?.tier, 2, `Expected ${id} to be Tier 2`);
  }

  const bannedTier3Clubs = new Set([
    'besiktas', 'celtic', 'rangers', 'galatasaray', 'fenerbahce',
    'sporting', 'psv', 'al_nassr', 'inter_miami',
  ]);
  for (const id of bannedTier3Clubs) {
    assert.equal(playersMod.CLUB_METADATA[id]?.tier, 3, `Expected ${id} to be Tier 3`);
  }

  for (const player of playersMod.GAMES_PLAYERS) {
    for (const clubId of player.clubs) {
      const meta = playersMod.CLUB_METADATA[clubId];
      assert.ok(meta, `Orphan clubId "${clubId}" on player ${player.id} missing from CLUB_METADATA`);
      assert.ok(
        typeof meta.league === 'string' && meta.league.trim().length > 1,
        `CLUB_METADATA["${clubId}"] must have a valid league`
      );
      assert.ok(
        meta.tier === 1 || meta.tier === 2 || meta.tier === 3,
        `CLUB_METADATA["${clubId}"] must have tier 1 | 2 | 3`
      );
    }
  }

  // 2. Across 30 different date seeds: NO Tier-3/niche club on Daily/Easy/Medium Grid or Bingo, strict solvability floors, zero redundant pairs
  for (let day = 1; day <= 30; day += 1) {
    const dateKey = `2026-10-${String(day).padStart(2, '0')}`;

    // Daily (default medium on date seed)
    const dailyGrid = gridMod.generateFutbolGridBoard(`${dateKey}:grid`, 'medium');
    for (const crit of [...dailyGrid.rows, ...dailyGrid.cols]) {
      assert.ok(crit.subLabelPl.length > 0 && crit.subLabelEn.length > 0);
      if (crit.type === 'trophy' && crit.value === 'ucl') {
        assert.equal(crit.labelPl, 'Wygrał LM');
        assert.equal(crit.subLabelPl, 'Trofeum');
      }
      if (crit.type === 'club') {
        assert.equal(
          playersMod.getClubTier(crit.value),
          1,
          `Daily Grid ${dateKey} must only use Tier-1 clubs, got ${crit.value}`
        );
        assert.equal(bannedTier3Clubs.has(crit.value), false);
      }
    }
    for (let r = 0; r < 3; r += 1) {
      for (let c = 0; c < 3; c += 1) {
        assert.equal(gridMod.isRedundantPair(dailyGrid.rows[r], dailyGrid.cols[c]), false);
        const matches = gridMod.getMatchingPlayersForCell(dailyGrid.rows[r], dailyGrid.cols[c]);
        const recognizable = matches.filter((p) => p.popularityTier <= 2);
        assert.ok(
          recognizable.length >= 5,
          `Daily Grid ${dateKey} cell (${r},${c}) must have >= 5 recognizable players, got ${recognizable.length}`
        );
      }
    }

    // Easy
    const easyGrid = gridMod.generateFutbolGridBoard(`${dateKey}:grid`, 'easy');
    for (const crit of [...easyGrid.rows, ...easyGrid.cols]) {
      if (crit.type === 'club') {
        assert.equal(playersMod.getClubTier(crit.value), 1);
      }
    }
    for (const list of easyGrid.cellCandidates) {
      assert.ok(list.filter((p) => p.popularityTier <= 2).length >= 5);
    }

    // Medium (unlimited)
    const medGrid = gridMod.generateFutbolGridBoard(`unlimited:reg-${day}:grid`, 'medium');
    for (const crit of [...medGrid.rows, ...medGrid.cols]) {
      if (crit.type === 'club') {
        assert.ok(
          playersMod.getClubTier(crit.value) <= 2,
          `Medium Grid must never include Tier-3 club ${crit.value}`
        );
        assert.equal(bannedTier3Clubs.has(crit.value), false);
      }
    }
    for (const list of medGrid.cellCandidates) {
      assert.ok(list.length >= 4, `Medium Grid cell must have >= 4 players, got ${list.length}`);
    }

    // Hard
    const hardGrid = gridMod.generateFutbolGridBoard(`${dateKey}:grid`, 'hard');
    for (const list of hardGrid.cellCandidates) {
      assert.ok(list.length >= 3, `Hard Grid cell must have >= 3 players, got ${list.length}`);
    }

    // Bingo Daily, Easy & Medium: zero Tier-3 clubs
    for (const [bSeed, bDiff] of [
      [`${dateKey}:bingo`, 'medium'],
      [`${dateKey}:bingo`, 'easy'],
      [`unlimited:reg-${day}:bingo`, 'medium'],
    ] as const) {
      const session = bingoMod.generateBingoSession(bSeed, bDiff);
      for (const sq of session.squares) {
        assert.ok(sq.subLabelPl.length > 0 && sq.subLabelEn.length > 0);
        if (sq.kind === 'club') {
          assert.ok(
            playersMod.getClubTier(sq.value) <= 2,
            `Bingo (${bSeed}/${bDiff}) must never include Tier-3 club ${sq.value}`
          );
          assert.equal(bannedTier3Clubs.has(sq.value), false);
        }
      }
    }
  }

  // 3. Factual DB accuracy: Mistrz Świata x La Liga (>= 10 real players) & PSG 2025 UCL & Musiala fix
  const wcLaLigaMatches = playersMod.GAMES_PLAYERS.filter(
    (p) =>
      playersMod.playerMatchesCriterion(p, { type: 'trophy', value: 'world_cup' }) &&
      playersMod.playerMatchesCriterion(p, { type: 'league', value: 'La Liga' })
  );
  assert.ok(
    wcLaLigaMatches.length >= 10,
    `Expected >= 10 real players for Mistrz Świata x La Liga, got ${wcLaLigaMatches.length}`
  );
  const wcLaLigaIds = new Set(wcLaLigaMatches.map((p) => p.id));
  for (const id of [
    'lionel_messi',
    'antoine_griezmann',
    'sergio_ramos',
    'andres_iniesta',
    'xavi_hernandez',
    'toni_kroos',
    'kylian_mbappe',
    'julian_alvarez',
  ]) {
    assert.ok(wcLaLigaIds.has(id), `Expected ${id} in Mistrz Świata x La Liga`);
  }
  assert.equal(wcLaLigaIds.has('luka_modric'), false, 'Modrić did not win World Cup');
  assert.equal(wcLaLigaIds.has('pau_cubarsi'), false, 'Pau Cubarsí did not win World Cup');
  assert.equal(playersMod.GAMES_PLAYERS_BY_ID['jordi_alba']?.trophies.includes('world_cup'), false);
  assert.equal(playersMod.GAMES_PLAYERS_BY_ID['ousmane_dembele']?.trophies.includes('ucl'), true);
  assert.equal(playersMod.GAMES_PLAYERS_BY_ID['ousmane_dembele']?.trophies.includes('ballon_dor'), true);
  assert.equal(playersMod.GAMES_PLAYERS_BY_ID['gianluigi_donnarumma']?.trophies.includes('ucl'), true);
  assert.equal(playersMod.GAMES_PLAYERS_BY_ID['jamal_musiala']?.trophies.includes('ucl'), false);

  // 4. Crystal-clear Polish mismatch explanation showing BOTH criteria with ✓ and ✗
  const cubarsi = playersMod.GAMES_PLAYERS_BY_ID['pau_cubarsi'];
  assert.ok(cubarsi);
  const mismatch = gridMod.explainGridMismatch(
    cubarsi,
    {
      id: 'league:La Liga',
      type: 'league',
      value: 'La Liga',
      labelPl: 'La Liga',
      labelEn: 'La Liga',
      subLabelPl: 'Grał w lidze',
      subLabelEn: 'Played in league',
      shortLabel: 'LL',
      badge: 'LL',
    },
    {
      id: 'trophy:world_cup',
      type: 'trophy',
      value: 'world_cup',
      labelPl: 'Mistrz Świata',
      labelEn: 'World Cup',
      subLabelPl: 'Trofeum',
      subLabelEn: 'Trophy',
      shortLabel: 'Mistrz Świata',
      badge: '🏆',
    },
    'pl'
  );
  assert.equal(
    mismatch,
    'Pau Cubarsí grał w La Lidze (✓), ale nie został Mistrzem Świata (✗).'
  );

  // 5. Real official ESPN League Logo URLs in LeagueBadge
  assert.equal(
    leagueBadgeMod.getLeagueLogoUrl('Premier League'),
    'https://a.espncdn.com/i/leaguelogos/soccer/500/23.png'
  );
  assert.equal(
    leagueBadgeMod.getLeagueLogoUrl('La Liga'),
    'https://a.espncdn.com/i/leaguelogos/soccer/500/15.png'
  );
  assert.equal(
    leagueBadgeMod.getLeagueLogoUrl('Bundesliga'),
    'https://a.espncdn.com/i/leaguelogos/soccer/500/10.png'
  );
  assert.equal(
    leagueBadgeMod.getLeagueLogoUrl('Serie A'),
    'https://a.espncdn.com/i/leaguelogos/soccer/500/12.png'
  );
  assert.equal(
    leagueBadgeMod.getLeagueLogoUrl('Ligue 1'),
    'https://a.espncdn.com/i/leaguelogos/soccer/500/9.png'
  );
  assert.equal(
    leagueBadgeMod.getLeagueLogoUrl('Ekstraklasa'),
    'https://a.espncdn.com/i/leaguelogos/soccer/500/2197.png'
  );

  // 6. Non-_lib serverless function files in api/ remain strictly <= 9
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const collectApiFunctions = (dir: string): string[] => {
    const out: string[] = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === '_lib') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        out.push(...collectApiFunctions(full));
      } else if (entry.name.endsWith('.ts') && entry.name !== 'tsconfig.json') {
        out.push(full);
      }
    }
    return out;
  };
  const apiFunctions = collectApiFunctions(path.join(repoRoot, 'api'));
  assert.ok(
    apiFunctions.length <= 9,
    `Expected non-_lib serverless functions in api/ <= 9, found ${apiFunctions.length}`
  );
});

test('Games Revolution: >=75% baked real player photos, Lucas Hernandez photo, Donyell Malen 2025/2026 clubs, 30 diverse Grid boards, Polish locative grammar & api <= 9', async () => {
  const [playersMod, photosMapMod, gridMod] = await Promise.all([
    import('../data/gamesPlayers.ts'),
    import('../data/players/playerPhotosMap.ts'),
    import('../components/games/futbolGridEngine.ts'),
  ]);

  // 1. At least 75%+ verified real photos baked into PLAYER_PHOTOS_MAP
  const photoCount = Object.keys(photosMapMod.PLAYER_PHOTOS_MAP).length;
  const minRequiredPhotos = Math.floor(playersMod.GAMES_PLAYERS.length * 0.75);
  assert.ok(
    photoCount >= minRequiredPhotos,
    `Expected PLAYER_PHOTOS_MAP to have >= ${minRequiredPhotos} real photos (75% of ${playersMod.GAMES_PLAYERS.length}), got ${photoCount}`
  );

  // 2. Lucas Hernández has a real verified HTTPS photo URL in PLAYER_PHOTOS_MAP
  const lucasPhoto = photosMapMod.PLAYER_PHOTOS_MAP['lucas_hernandez'];
  assert.ok(
    typeof lucasPhoto === 'string' && lucasPhoto.startsWith('https://'),
    `Expected lucas_hernandez to have a verified HTTPS photo URL, got: ${String(lucasPhoto)}`
  );

  // 3. Donyell Malen matches Bundesliga AND as_roma (and roma, dortmund, aston_villa, psv)
  const malen = playersMod.GAMES_PLAYERS_BY_ID['donyell_malen'];
  assert.ok(malen, 'Expected donyell_malen in GAMES_PLAYERS_BY_ID');
  assert.equal(
    playersMod.playerMatchesCriterion(malen, { type: 'league', value: 'Bundesliga' }),
    true,
    'Donyell Malen must match Bundesliga'
  );
  assert.equal(
    playersMod.playerMatchesCriterion(malen, { type: 'club', value: 'as_roma' }),
    true,
    'Donyell Malen must match as_roma'
  );
  assert.equal(
    playersMod.playerMatchesCriterion(malen, { type: 'club', value: 'dortmund' }),
    true,
    'Donyell Malen must match dortmund'
  );

  // 4. 30 generated Grid boards across Daily/Easy/Medium/Hard:
  //    ZERO boards with > 2 criteria from the same country/league, and strict per-cell player floors
  const gridCases: { seed: string; difficulty: 'easy' | 'medium' | 'hard'; minCell: number }[] = [];
  for (let i = 1; i <= 10; i += 1) {
    const day = String(i).padStart(2, '0');
    gridCases.push({ seed: `2026-11-${day}:grid`, difficulty: 'medium', minCell: 5 }); // Daily
    gridCases.push({ seed: `2026-12-${day}:grid`, difficulty: 'easy', minCell: 5 });   // Easy
  }
  for (let i = 1; i <= 5; i += 1) {
    gridCases.push({ seed: `unlimited:div-med-${i}:grid`, difficulty: 'medium', minCell: 4 });
    gridCases.push({ seed: `unlimited:div-hard-${i}:grid`, difficulty: 'hard', minCell: 3 });
  }
  assert.equal(gridCases.length, 30);

  for (const tc of gridCases) {
    const board = gridMod.generateFutbolGridBoard(tc.seed, tc.difficulty);
    const domainCounts = new Map<string, number>();
    for (const crit of [...board.rows, ...board.cols]) {
      const domain = gridMod.getCriterionCountryDomain(crit);
      if (!domain) continue;
      const next = (domainCounts.get(domain) ?? 0) + 1;
      assert.ok(
        next <= 2,
        `Board ${tc.seed} (${tc.difficulty}) has ${next} criteria in country/league domain "${domain}" (max 2 allowed)`
      );
      domainCounts.set(domain, next);
    }
    assert.equal(gridMod.hasValidGridDiversity(board.rows, board.cols), true);
    for (let idx = 0; idx < 9; idx += 1) {
      const candidates = board.cellCandidates[idx];
      assert.ok(
        candidates.length >= tc.minCell,
        `Board ${tc.seed} (${tc.difficulty}) cell ${idx} expected >= ${tc.minCell} players, got ${candidates.length}`
      );
    }
  }

  // 5. Polish feedback grammar produces proper locative/accusative/trophy forms (NEVER "w Bundesliga" or "w La Liga")
  const bundesligaPos = gridMod.formatCriterionFeedback(
    { type: 'league', value: 'Bundesliga', labelPl: 'Bundesliga' },
    { negated: false, lang: 'pl' }
  );
  assert.equal(bundesligaPos, 'grał w Bundeslidze');
  assert.equal(bundesligaPos.includes('w Bundesliga'), false);

  const laLigaNeg = gridMod.formatCriterionFeedback(
    { type: 'league', value: 'La Liga', labelPl: 'La Liga' },
    { negated: true, lang: 'pl' }
  );
  assert.equal(laLigaNeg, 'nie grał w La Lidze');
  assert.equal(laLigaNeg.includes('w La Liga'), false);

  assert.equal(
    gridMod.formatCriterionFeedback(
      { type: 'league', value: 'Ekstraklasa', labelPl: 'Ekstraklasa' },
      { negated: false, lang: 'pl' }
    ),
    'grał w Ekstraklasie'
  );
  assert.equal(
    gridMod.formatCriterionFeedback(
      { type: 'club', value: 'psg', labelPl: 'PSG' },
      { negated: false, lang: 'pl' }
    ),
    'grał w PSG'
  );
  assert.equal(
    gridMod.formatCriterionFeedback(
      { type: 'nationality', value: 'PL', labelPl: 'Polska' },
      { negated: false, lang: 'pl' }
    ),
    'reprezentuje Polskę'
  );
  assert.equal(
    gridMod.formatCriterionFeedback(
      { type: 'trophy', value: 'ucl', labelPl: 'Wygrał LM' },
      { negated: false, lang: 'pl' }
    ),
    'zdobył Ligę Mistrzów'
  );

  // 6. Non-_lib serverless function files in api/ remain strictly <= 9
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const collectApiFiles = (dir: string): string[] => {
    const out: string[] = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === '_lib') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) out.push(...collectApiFiles(full));
      else if (entry.name.endsWith('.ts') && entry.name !== 'tsconfig.json') out.push(full);
    }
    return out;
  };
  const apiCount = collectApiFiles(path.join(repoRoot, 'api')).length;
  assert.ok(apiCount <= 9, `Expected non-_lib api/ count <= 9, got ${apiCount}`);
});

test('v5-p01: Futbol11 surname hints (R... not C...), 3-tier non-overlapping club pools in CLUB_METADATA, ClubKitIcon & square-card portrait foundation', async () => {
  const [engineMod, diffMod, playersMod] = await Promise.all([
    import('./gamesEngine.ts'),
    import('./gamesDifficulty.ts'),
    import('../data/gamesPlayers.ts'),
  ]);

  // 1. Surname-first letter hints: NEVER "C..." for Cristiano Ronaldo!
  assert.equal(engineMod.getPlayerSurnameHint('Cristiano Ronaldo'), 'R...');
  assert.notEqual(engineMod.getPlayerSurnameHint('Cristiano Ronaldo'), 'C...');
  const expectedHints: readonly [string, string][] = [
    ['Robert Lewandowski', 'L...'],
    ['Lionel Messi', 'M...'],
    ['Kylian Mbappé', 'M...'],
    ['Lamine Yamal', 'Y...'],
    ['Kevin De Bruyne', 'D...'],
    ['Virgil van Dijk', 'D...'],
    ['Son Heung-min', 'S...'],
    ['Neymar', 'N...'],
    ['Neymar Jr.', 'N...'],
    ['Ronaldinho', 'R...'],
    ['Vinícius Júnior', 'V...'],
    ['Pedri', 'P...'],
    ['Gavi', 'G...'],
    ['Rodri', 'R...'],
    ['Kaká', 'K...'],
    ['Cafu', 'C...'],
    ['Pelé', 'P...'],
  ];
  for (const [fullName, expected] of expectedHints) {
    assert.equal(
      engineMod.getPlayerSurnameHint(fullName),
      expected,
      `Expected getPlayerSurnameHint("${fullName}") === "${expected}"`
    );
  }

  // 2. DIFFICULTY_CLUB_POOLS.easy / .medium / .hard have distinct tier clubs & EVERY club ID exists in CLUB_METADATA
  const { DIFFICULTY_CLUB_POOLS, DIFFICULTY_EXCLUSIVE_CLUB_TIERS } = diffMod;
  assert.equal(DIFFICULTY_CLUB_POOLS.easy.length, 12);
  assert.ok(DIFFICULTY_CLUB_POOLS.medium.length > DIFFICULTY_CLUB_POOLS.easy.length);
  assert.ok(DIFFICULTY_CLUB_POOLS.hard.length >= 20);

  const easyTierSet = new Set(DIFFICULTY_EXCLUSIVE_CLUB_TIERS.easy);
  const mediumTierSet = new Set(DIFFICULTY_EXCLUSIVE_CLUB_TIERS.medium);
  const hardTierSet = new Set(DIFFICULTY_EXCLUSIVE_CLUB_TIERS.hard);

  for (const clubId of mediumTierSet) {
    assert.equal(easyTierSet.has(clubId), false, `Tier-2 club "${clubId}" must not be in Easy tier`);
    assert.equal(DIFFICULTY_CLUB_POOLS.easy.includes(clubId), false, `Easy pool must exclude Tier-2 club "${clubId}"`);
    assert.equal(DIFFICULTY_CLUB_POOLS.medium.includes(clubId), true, `Medium pool must include Tier-2 club "${clubId}"`);
  }
  for (const clubId of hardTierSet) {
    assert.equal(easyTierSet.has(clubId), false, `Tier-3 club "${clubId}" must not be in Easy tier`);
    assert.equal(mediumTierSet.has(clubId), false, `Tier-3 club "${clubId}" must not be in Medium tier`);
    assert.equal(DIFFICULTY_CLUB_POOLS.easy.includes(clubId), false, `Easy pool must exclude Tier-3 club "${clubId}"`);
    assert.equal(DIFFICULTY_CLUB_POOLS.medium.includes(clubId), false, `Medium pool must exclude Tier-3 club "${clubId}"`);
    assert.equal(DIFFICULTY_CLUB_POOLS.hard.includes(clubId), true, `Hard pool must include Tier-3 club "${clubId}"`);
  }

  for (const level of ['easy', 'medium', 'hard'] as const) {
    for (const clubId of DIFFICULTY_CLUB_POOLS[level]) {
      assert.ok(
        Boolean(playersMod.CLUB_METADATA[clubId]),
        `DIFFICULTY_CLUB_POOLS.${level} club "${clubId}" must exist in CLUB_METADATA`
      );
    }
  }

  // 3. Difficulty player pool scaling
  const easyPlayers = diffMod.filterPlayersByDifficulty(playersMod.GAMES_PLAYERS, 'easy');
  const medPlayers = diffMod.filterPlayersByDifficulty(playersMod.GAMES_PLAYERS, 'medium');
  const hardPlayers = diffMod.filterPlayersByDifficulty(playersMod.GAMES_PLAYERS, 'hard');
  assert.ok(easyPlayers.length > 0 && easyPlayers.length <= 120);
  assert.ok(easyPlayers.every((p) => p.popularityTier === 1));
  assert.ok(medPlayers.length > easyPlayers.length);
  assert.ok(medPlayers.every((p) => p.popularityTier <= 2));
  assert.equal(hardPlayers.length, playersMod.GAMES_PLAYERS.length);
  assert.ok(hardPlayers.length >= 600);

  // 4. Futbol11 UI foundation contracts (square-card portraits, ClubKitIcon, white search input, single clear button)
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const avatarSrc = fs.readFileSync(
    path.join(repoRoot, 'src/components/games/ui/PlayerAvatar.tsx'),
    'utf8'
  );
  assert.ok(avatarSrc.includes("variant?: PlayerAvatarVariant") && avatarSrc.includes("'square-card'"));
  assert.ok(avatarSrc.includes('from-sky-600 to-blue-800'));

  const searchSrc = fs.readFileSync(
    path.join(repoRoot, 'src/components/games/ui/PlayerSearchInput.tsx'),
    'utf8'
  );
  assert.ok(searchSrc.includes('bg-white text-slate-900'));
  assert.ok(searchSrc.includes('-webkit-search-cancel-button'));

  const kitSrc = fs.readFileSync(
    path.join(repoRoot, 'src/components/games/ui/ClubKitIcon.tsx'),
    'utf8'
  );
  assert.ok(kitSrc.includes('export const ClubKitIcon'));
  for (const clubId of DIFFICULTY_CLUB_POOLS.easy) {
    assert.ok(kitSrc.includes(`${clubId}:`), `ClubKitIcon must define iconic shirt for ${clubId}`);
  }
});

test('v5-p04: SquadSlice 2025/26 dataset (>=36 clubs, >=12 distinct clubs per difficulty tier, zero duplicate IDs, >=4 valid slices each, lazy-chunk isolated)', async () => {
  const [squadMod, playersMod] = await Promise.all([
    import('../data/squadSliceData.ts'),
    import('../data/gamesPlayers.ts'),
  ]);

  const {
    SQUAD_SLICE_CLUBS,
    SQUAD_SLICE_CLUBS_BY_DIFFICULTY,
    getSquadSliceClubsByDifficulty,
    selectDailySquadSliceClub,
    searchSquadSliceClubs,
  } = squadMod;

  // 1. At least 36 real men's clubs (we ship 42 = 14 per tier)
  assert.ok(
    SQUAD_SLICE_CLUBS.length >= 36,
    `Expected SQUAD_SLICE_CLUBS.length >= 36, got ${SQUAD_SLICE_CLUBS.length}`
  );

  // 2. Zero duplicate club IDs & every club exists in CLUB_METADATA with >= 4 valid slices
  const seenClubIds = new Set<string>();
  for (const club of SQUAD_SLICE_CLUBS) {
    assert.equal(
      seenClubIds.has(club.id),
      false,
      `Duplicate club ID in SQUAD_SLICE_CLUBS: ${club.id}`
    );
    seenClubIds.add(club.id);

    assert.ok(
      Boolean(playersMod.CLUB_METADATA[club.id]),
      `SquadSlice club "${club.id}" must exist in CLUB_METADATA`
    );
    assert.equal(club.season, '2025/26');
    assert.ok(club.namePl.trim().length > 1 && club.nameEn.trim().length > 1);
    assert.ok(
      club.slices.length >= 4,
      `Club "${club.id}" must have >= 4 valid nationality slices, got ${club.slices.length}`
    );

    const seenNations = new Set<string>();
    let squadTotal = 0;
    for (const slice of club.slices) {
      assert.equal(
        seenNations.has(slice.countryCode),
        false,
        `Duplicate nationality "${slice.countryCode}" in club "${club.id}"`
      );
      seenNations.add(slice.countryCode);
      assert.ok(slice.countryCode.trim().length === 2, `Invalid countryCode in ${club.id}`);
      assert.ok(slice.flagIso.trim().length >= 2, `Missing flagIso in ${club.id}`);
      assert.ok(slice.countryNamePl.trim().length > 1, `Missing countryNamePl in ${club.id}`);
      assert.ok(Number.isInteger(slice.count) && slice.count >= 1, `Invalid slice count in ${club.id}`);
      assert.match(slice.color, /^#[0-9A-Fa-f]{6}$/, `Invalid slice hex color in ${club.id}`);
      squadTotal += slice.count;
    }
    assert.ok(
      squadTotal >= 20 && squadTotal <= 32,
      `Club "${club.id}" squad total out of realistic range: ${squadTotal}`
    );
  }

  // 3. Each difficulty tier (easy, medium, hard) has >= 12 distinct clubs and tiers are completely disjoint
  const tierIdSets: Record<'easy' | 'medium' | 'hard', Set<string>> = {
    easy: new Set(),
    medium: new Set(),
    hard: new Set(),
  };
  for (const diff of ['easy', 'medium', 'hard'] as const) {
    const tierClubs = getSquadSliceClubsByDifficulty(diff);
    assert.equal(tierClubs.length, SQUAD_SLICE_CLUBS_BY_DIFFICULTY[diff].length);
    assert.ok(
      tierClubs.length >= 12,
      `Expected >= 12 distinct clubs for difficulty "${diff}", got ${tierClubs.length}`
    );
    for (const club of tierClubs) {
      assert.equal(club.difficulty, diff);
      tierIdSets[diff].add(club.id);
    }
    assert.equal(tierIdSets[diff].size, tierClubs.length);

    // Deterministic daily club selection per difficulty
    const dailyA = selectDailySquadSliceClub('2026-12-30', diff);
    const dailyB = selectDailySquadSliceClub('2026-12-30', diff);
    assert.equal(dailyA.id, dailyB.id);
    assert.equal(dailyA.difficulty, diff);
  }

  for (const id of tierIdSets.easy) {
    assert.equal(tierIdSets.medium.has(id), false, `Club "${id}" must not overlap Easy & Medium`);
    assert.equal(tierIdSets.hard.has(id), false, `Club "${id}" must not overlap Easy & Hard`);
  }
  for (const id of tierIdSets.medium) {
    assert.equal(tierIdSets.hard.has(id), false, `Club "${id}" must not overlap Medium & Hard`);
  }

  // 4. Diacritic-free club search & lazy-chunk isolation
  assert.equal(searchSquadSliceClubs('rakow')[0]?.id, 'rakow');
  assert.equal(searchSquadSliceClubs('atletico')[0]?.id, 'atletico');
  assert.equal(searchSquadSliceClubs('bayern')[0]?.id, 'bayern');

  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  for (const entryFile of ['src/App.tsx', 'src/components/games/GamesHubView.tsx']) {
    const src = fs.readFileSync(path.join(repoRoot, entryFile), 'utf8');
    assert.equal(
      src.includes('squadSliceData'),
      false,
      `${entryFile} must never eagerly import squadSliceData`
    );
  }
});

test('v5-p05: VeloMillion rarity kick engine (>=12 verified answers per prompt, 6 tiers €3m..€30m, 3 difficulties, lazy-chunk isolated, api <= 9)', async () => {
  const vm = await import('../components/games/veloMillionEngine.ts');
  const db = await import('../data/gamesPlayers.ts');
  const engine = await import('./gamesEngine.ts');

  // 1. Registered as Game #14 in gamesEngine
  assert.equal(engine.ALL_GAME_IDS.length, 14);
  assert.ok(engine.ALL_GAME_IDS.includes('velomillion'));
  assert.ok(engine.EXCLUSIVE_GAME_IDS.includes('velomillion'));

  // 2. Exact 6 rarity tiers (€3m, €6m, €10m, €15m, €20m, €30m) and max €150m
  assert.equal(vm.VELOMILLION_TIERS.length, 6);
  assert.deepEqual(
    vm.VELOMILLION_TIERS.map((t) => t.valueMillions),
    [3, 6, 10, 15, 20, 30]
  );
  assert.equal(vm.VELOMILLION_ROUNDS_COUNT, 5);
  assert.equal(vm.VELOMILLION_MAX_MARKET_VALUE, 150);

  // 3. 3-tier difficulty timers (Łatwy 35s, Średni 25s, Trudny 18s)
  assert.equal(vm.getVeloMillionRoundSeconds('easy'), 35);
  assert.equal(vm.getVeloMillionRoundSeconds('medium'), 25);
  assert.equal(vm.getVeloMillionRoundSeconds('hard'), 18);
  assert.ok(vm.getVeloMillionDayNumber('2026-12-30') >= 1);

  // 4. Verify all 3 difficulty prompt banks & 15 daily seeds each
  for (const diff of ['easy', 'medium', 'hard'] as const) {
    const bank = vm.getVeloMillionPromptBank(diff);
    assert.ok(bank.length >= 25, `Expected >=25 prompts for ${diff}, got ${bank.length}`);

    for (const prompt of bank) {
      assert.ok(
        prompt.rankedValidPlayerIds.length >= 12,
        `Prompt ${prompt.id} (${diff}) must have >=12 valid answers, got ${prompt.rankedValidPlayerIds.length}`
      );
      assert.ok(prompt.titlePl.trim().length > 4);
      assert.ok(prompt.titleEn.trim().length > 4);

      // Verify first and last ranked players directly against canonical playerMatchesCriterion
      const topPlayer = db.GAMES_PLAYERS_BY_ID[prompt.rankedValidPlayerIds[0]];
      const deepPlayer =
        db.GAMES_PLAYERS_BY_ID[
          prompt.rankedValidPlayerIds[prompt.rankedValidPlayerIds.length - 1]
        ];
      assert.ok(topPlayer && deepPlayer);
      for (const crit of prompt.criteria) {
        assert.equal(db.playerMatchesCriterion(topPlayer, crit), true);
        assert.equal(db.playerMatchesCriterion(deepPlayer, crit), true);
      }

      const evalTop = vm.evaluateVeloMillionPick(prompt, topPlayer);
      const evalDeep = vm.evaluateVeloMillionPick(prompt, deepPlayer);
      assert.equal(evalTop.valid, true);
      assert.equal(evalTop.valueMillions, 3);
      assert.equal(evalTop.tier?.id, 'obvious');
      assert.equal(evalDeep.valid, true);
      assert.equal(evalDeep.valueMillions, 30);
      assert.equal(evalDeep.tier?.id, 'cosmos');
    }

    // 15 daily seeds produce 5 distinct prompts deterministically
    for (let d = 1; d <= 15; d += 1) {
      const seed = `velogoal:velomillion:2026-12-${String(d).padStart(2, '0')}`;
      const runA = vm.generateVeloMillionPrompts(seed, diff);
      const runB = vm.generateVeloMillionPrompts(seed, diff);
      assert.equal(runA.length, 5);
      assert.deepEqual(
        runA.map((p) => p.id),
        runB.map((p) => p.id)
      );
      assert.equal(new Set(runA.map((p) => p.id)).size, 5);
    }
  }

  // 5. Invalid pick evaluates cleanly to €0m with Polish & English reason
  const samplePrompt = vm.generateVeloMillionPrompts('velogoal:velomillion:2026-12-30', 'medium')[0];
  const validSet = new Set(samplePrompt.rankedValidPlayerIds);
  const nonMatchingPlayer = db.GAMES_PLAYERS.find((p) => !validSet.has(p.id));
  assert.ok(nonMatchingPlayer);
  const missEval = vm.evaluateVeloMillionPick(samplePrompt, nonMatchingPlayer);
  assert.equal(missEval.valid, false);
  assert.equal(missEval.valueMillions, 0);
  assert.ok((missEval.reasonPl?.length ?? 0) > 6);
  assert.ok((missEval.reasonEn?.length ?? 0) > 6);

  // 6. Share text formatting & daily stats persistence
  const shareText = vm.buildVeloMillionShareText({
    lang: 'pl',
    dayNumber: 364,
    mode: 'daily',
    difficulty: 'medium',
    totalMillions: 89,
    outcomes: [
      { roundIndex: 0, promptId: 'a', promptTitlePl: 'A', promptTitleEn: 'A', status: 'hit', playerId: 'p1', playerName: 'P1', tierId: 'cosmos', valueMillions: 30, secondsRemaining: 14 },
      { roundIndex: 1, promptId: 'b', promptTitlePl: 'B', promptTitleEn: 'B', status: 'hit', playerId: 'p2', playerName: 'P2', tierId: 'connoisseur', valueMillions: 20, secondsRemaining: 11 },
      { roundIndex: 2, promptId: 'c', promptTitlePl: 'C', promptTitleEn: 'C', status: 'hit', playerId: 'p3', playerName: 'P3', tierId: 'rare', valueMillions: 15, secondsRemaining: 9 },
      { roundIndex: 3, promptId: 'd', promptTitlePl: 'D', promptTitleEn: 'D', status: 'hit', playerId: 'p4', playerName: 'P4', tierId: 'solid', valueMillions: 10, secondsRemaining: 8 },
      { roundIndex: 4, promptId: 'e', promptTitlePl: 'E', promptTitleEn: 'E', status: 'miss', valueMillions: 0, secondsRemaining: 4 },
    ],
  });
  assert.ok(shareText.includes('VELOMILLION'));
  assert.ok(shareText.includes('€89m / €150m'));
  assert.ok(shareText.includes('🟣🔵💚🟢❌'));
  assert.ok(shareText.includes('velogoal.vercel.app'));

  // 7. Strict lazy-chunk isolation & api/ <= 9 serverless function guard
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const appSrc = fs.readFileSync(path.join(repoRoot, 'src/App.tsx'), 'utf8');
  const hubSrc = fs.readFileSync(path.join(repoRoot, 'src/components/games/GamesHubView.tsx'), 'utf8');
  assert.equal(appSrc.includes('VeloMillionGame'), false, 'App.tsx must never import VeloMillionGame');
  assert.equal(appSrc.includes('veloMillionEngine'), false, 'App.tsx must never import veloMillionEngine');
  assert.equal(hubSrc.includes('veloMillionEngine'), false, 'GamesHubView must never eagerly import veloMillionEngine');
  assert.ok(
    hubSrc.includes("lazy(() => import('./VeloMillionGame'))"),
    'GamesHubView must load VeloMillionGame strictly via React.lazy'
  );

  const apiFiles = fs
    .readdirSync(path.join(repoRoot, 'api'), { withFileTypes: true })
    .filter((d) => d.isFile() && d.name.endsWith('.ts') && !d.name.startsWith('_'));
  const cronDir = path.join(repoRoot, 'api/cron');
  const cronFiles = fs.existsSync(cronDir)
    ? fs.readdirSync(cronDir).filter((f) => f.endsWith('.ts'))
    : [];
  assert.ok(
    apiFiles.length + cronFiles.length <= 9,
    `api/ non-_lib serverless files must stay <= 9, got ${apiFiles.length + cronFiles.length}`
  );
});

test('v5-p08: 100% Tier 1 & Tier 2 verified real portraits, zero orphan clubs/nations across all datasets, factual trophies, smooth opacity-0->100 fallbacks & lazy lock', async () => {
  const [playersMod, squadMod, extMod, diffMod, assetsMod] = await Promise.all([
    import('../data/gamesPlayers.ts'),
    import('../data/squadSliceData.ts'),
    import('../data/gamesExtendedData.ts'),
    import('./gamesDifficulty.ts'),
    import('../components/games/ui/visualAssets.ts'),
  ]);

  const { GAMES_PLAYERS, CLUB_METADATA, NATION_METADATA, PLAYER_PHOTOS_MAP } = playersMod;
  const badImgRe =
    /(\.svg(?:$|[?#])|flag_of_|coat_of_arms|crest|logo|emblem|blank|no_image|placeholder|silhouette|default_avatar)/i;

  // 1. 100% verified real portrait coverage for Tier 1 & Tier 2 (and >=99% overall), zero bad URLs, zero orphan photo keys
  const playerIds = new Set<string>();
  let totalCovered = 0;
  for (const p of GAMES_PLAYERS) {
    assert.equal(playerIds.has(p.id), false, `Duplicate player ID: ${p.id}`);
    playerIds.add(p.id);

    const url = PLAYER_PHOTOS_MAP[p.id];
    if (p.popularityTier === 1 || p.popularityTier === 2) {
      assert.ok(url, `Tier ${p.popularityTier} star "${p.id}" must have a verified photo in PLAYER_PHOTOS_MAP`);
    }
    if (url) {
      assert.ok(url.startsWith('https://'), `Photo URL for ${p.id} must be https: ${url}`);
      assert.equal(badImgRe.test(url), false, `Photo URL for ${p.id} matched bad/SVG pattern: ${url}`);
      totalCovered += 1;
    }

    // Zero consecutive duplicate clubs & zero intra-player duplicate aliases
    for (let i = 1; i < p.clubs.length; i += 1) {
      assert.notEqual(p.clubs[i], p.clubs[i - 1], `Consecutive duplicate club "${p.clubs[i]}" in ${p.id}`);
    }
    const normAliases = p.aliases.map((a) => playersMod.normalizePlayerQuery(a));
    assert.equal(new Set(normAliases).size, normAliases.length, `Duplicate alias within ${p.id}`);

    // Zero orphan clubs & zero orphan nations
    for (const c of [...p.clubs, p.primaryClub]) {
      assert.ok(CLUB_METADATA[c], `Player ${p.id} references orphan club "${c}"`);
    }
    assert.ok(
      p.nationality.code in NATION_METADATA,
      `Player ${p.id} references orphan nationality "${p.nationality.code}"`
    );
    const natVis = assetsMod.resolveNationVisual(p.nationality.code);
    assert.ok(natVis.isoCode && natVis.src2x?.startsWith('https://flagcdn.com/w160/'));
  }
  assert.ok(totalCovered / GAMES_PLAYERS.length >= 0.99, `Expected >=99% real photo coverage, got ${totalCovered}/${GAMES_PLAYERS.length}`);
  for (const photoId of Object.keys(PLAYER_PHOTOS_MAP)) {
    assert.ok(playerIds.has(photoId), `Orphan key in PLAYER_PHOTOS_MAP: ${photoId}`);
  }

  // 2. Zero orphan clubs & nationalities across SQUAD_SLICE_CLUBS, FAMOUS_SQUADS, and DIFFICULTY_CLUB_POOLS
  for (const sq of squadMod.SQUAD_SLICE_CLUBS) {
    const meta = CLUB_METADATA[sq.id];
    assert.ok(meta && meta.espnTeamId, `SquadSlice club "${sq.id}" must exist in CLUB_METADATA with espnTeamId`);
    for (const slice of sq.slices) {
      assert.ok(
        slice.countryCode in NATION_METADATA,
        `SquadSlice club "${sq.id}" uses nationality "${slice.countryCode}" missing from NATION_METADATA`
      );
      const vis = assetsMod.resolveNationVisual(slice.countryCode);
      assert.ok(vis.isoCode && vis.src2x === `https://flagcdn.com/w160/${vis.isoCode}.png`);
    }
  }
  for (const squad of extMod.FAMOUS_SQUADS) {
    for (const slot of squad.players) {
      const clubVis = assetsMod.resolveGameClubVisual(slot.clubAtTime);
      assert.ok(
        CLUB_METADATA[clubVis.id],
        `FAMOUS_SQUADS "${squad.id}" clubAtTime "${slot.clubAtTime}" resolved to unknown club "${clubVis.id}"`
      );
      const natVis = assetsMod.resolveNationVisual(slot.flag);
      assert.ok(natVis.isoCode, `FAMOUS_SQUADS "${squad.id}" flag "${slot.flag}" missing FlagCDN ISO`);
    }
  }
  for (const pool of Object.values(diffMod.DIFFICULTY_CLUB_POOLS)) {
    for (const clubId of pool) {
      const meta = CLUB_METADATA[clubId];
      assert.ok(meta && meta.espnTeamId && meta.name && meta.shortName && meta.league && meta.tier);
    }
  }
  const espnBackedClubs = Object.values(CLUB_METADATA).filter((c) => Boolean(c.espnTeamId)).length;
  assert.ok(espnBackedClubs >= 290, `Expected >=290 CLUB_METADATA clubs with verified espnTeamId, got ${espnBackedClubs}`);

  // 3. Smooth opacity-0 -> opacity-100 transitions & failed/loaded URL caches across all 4 image components
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  for (const comp of ['PlayerAvatar.tsx', 'ClubBadge.tsx', 'NationBadge.tsx', 'LeagueBadge.tsx']) {
    const src = fs.readFileSync(path.join(repoRoot, 'src/components/games/ui', comp), 'utf8');
    assert.ok(src.includes('opacity-0') && src.includes('opacity-100'), `${comp} must transition opacity-0 -> opacity-100`);
    assert.ok(src.includes('markAssetUrlFailed') && src.includes('markAssetUrlLoaded'), `${comp} must cache failed & loaded URLs`);
  }
  const avatarSrc = fs.readFileSync(path.join(repoRoot, 'src/components/games/ui/PlayerAvatar.tsx'), 'utf8');
  assert.ok(avatarSrc.includes('vg_wiki_photos_v1'), 'PlayerAvatar must retain vg_wiki_photos_v1 safeStorage cache');
});

test('v5-p09 [1/6] Siatka 3×3: 45 boards (15 Easy / 15 Medium / 15 Hard) meet cell floors (>=6/>=4/>=3), zero duplicates, zero letter gimmicks & distinct club pools', async () => {
  const [gridMod, diffMod] = await Promise.all([
    import('../components/games/futbolGridEngine.ts'),
    import('./gamesDifficulty.ts'),
  ]);

  const tiers: readonly { difficulty: 'easy' | 'medium' | 'hard'; minCell: number }[] = [
    { difficulty: 'easy', minCell: 6 },
    { difficulty: 'medium', minCell: 4 },
    { difficulty: 'hard', minCell: 3 },
  ];

  const clubsSeenByTier: Record<'easy' | 'medium' | 'hard', Set<string>> = {
    easy: new Set(),
    medium: new Set(),
    hard: new Set(),
  };

  let totalBoardsVerified = 0;

  for (const { difficulty, minCell } of tiers) {
    for (let i = 1; i <= 15; i += 1) {
      const seed = `v5-p09-qa:${difficulty}:board-${i}`;
      const board = gridMod.generateFutbolGridBoard(seed, difficulty);
      totalBoardsVerified += 1;

      assert.equal(board.rows.length, 3);
      assert.equal(board.cols.length, 3);
      assert.equal(board.cellCandidates.length, 9);

      const allCriteria = [...board.rows, ...board.cols];
      const criterionIds = allCriteria.map((c) => c.id);
      assert.equal(
        new Set(criterionIds).size,
        6,
        `Duplicate criteria on ${seed}: ${criterionIds.join(', ')}`
      );

      // Zero duplicate clubs/leagues, zero letter gimmicks, strict tier club compliance
      const seenClubValues = new Set<string>();
      const seenLeagueValues = new Set<string>();
      for (const crit of allCriteria) {
        assert.equal(
          /letter|initial|starts_with/i.test(crit.type) ||
            /liter|starts with/i.test(crit.labelPl) ||
            /starts with/i.test(crit.labelEn),
          false,
          `Letter gimmick detected in Siatka 3×3: ${crit.id} (${crit.labelPl})`
        );
        if (crit.type === 'club') {
          assert.equal(seenClubValues.has(crit.value), false, `Duplicate club ${crit.value} on ${seed}`);
          seenClubValues.add(crit.value);
          clubsSeenByTier[difficulty].add(crit.value);
          assert.equal(
            diffMod.DIFFICULTY_CLUB_SETS[difficulty].has(crit.value),
            true,
            `Club "${crit.value}" on ${seed} violates ${difficulty} club pool`
          );
        }
        if (crit.type === 'league') {
          assert.equal(seenLeagueValues.has(crit.value), false, `Duplicate league ${crit.value} on ${seed}`);
          seenLeagueValues.add(crit.value);
        }
      }

      // Every cell meets strict per-tier valid player floor + live criterion verification
      for (let r = 0; r < 3; r += 1) {
        for (let c = 0; c < 3; c += 1) {
          assert.equal(gridMod.isRedundantPair(board.rows[r], board.cols[c]), false);
          const idx = r * 3 + c;
          const cellPool = board.cellCandidates[idx];
          assert.ok(
            cellPool.length >= minCell,
            `Siatka ${seed} cell (${r},${c}) expected >= ${minCell} valid players, got ${cellPool.length}`
          );
          const liveMatches = gridMod.getMatchingPlayersForCell(board.rows[r], board.cols[c]);
          assert.equal(cellPool.length, liveMatches.length);
        }
      }

      assert.equal(
        gridMod.hasDistinctNinePlayerSolution(board.cellCandidates),
        true,
        `Siatka ${seed} failed 9-distinct-player bipartite solvability check`
      );
    }
  }

  assert.equal(totalBoardsVerified, 45);
  // Distinct club pools actually surfaced across tiers
  const medOutsideEasy = [...clubsSeenByTier.medium].filter(
    (clubId) => !diffMod.DIFFICULTY_CLUB_SETS.easy.has(clubId)
  );
  const hardOutsideMed = [...clubsSeenByTier.hard].filter(
    (clubId) => !diffMod.DIFFICULTY_CLUB_SETS.medium.has(clubId)
  );
  assert.ok(clubsSeenByTier.easy.size >= 8, `Expected >= 8 Easy clubs exercised, got ${clubsSeenByTier.easy.size}`);
  assert.ok(medOutsideEasy.length >= 3, `Expected Medium boards to surface Tier-2 clubs outside Easy, got ${medOutsideEasy.length}`);
  assert.ok(hardOutsideMed.length >= 3, `Expected Hard boards to surface Tier-3 clubs outside Medium, got ${hardOutsideMed.length}`);
});

test('v5-p09 [2/6] Link, Top 10 (with R... surname hint), SquadSlice (>=36 clubs) & VeloMillion (5-round multi-tier €m) across Easy / Medium / Hard', async () => {
  const [linkMod, extMod, squadMod, vmMod, playersMod, engineMod, assetsMod] = await Promise.all([
    import('../data/linkPuzzlesData.ts'),
    import('../data/gamesExtendedData.ts'),
    import('../data/squadSliceData.ts'),
    import('../components/games/veloMillionEngine.ts'),
    import('../data/gamesPlayers.ts'),
    import('./gamesEngine.ts'),
    import('../components/games/ui/visualAssets.ts'),
  ]);

  // 1. Link (5-Teammates Visual Tree): ALL curated puzzles across easy / medium / hard
  assert.ok(linkMod.CURATED_LINK_PUZZLES.length >= 48, `Expected >= 48 curated Link puzzles, got ${linkMod.CURATED_LINK_PUZZLES.length}`);
  const linkByDiff: Record<'easy' | 'medium' | 'hard', number> = { easy: 0, medium: 0, hard: 0 };
  const linkIds = new Set<string>();
  for (const curated of linkMod.CURATED_LINK_PUZZLES) {
    assert.equal(linkIds.has(curated.id), false, `Duplicate Link puzzle ID: ${curated.id}`);
    linkIds.add(curated.id);
    linkByDiff[curated.difficulty] += 1;

    const resolved = linkMod.resolveCuratedLinkPuzzle(curated);
    assert.ok(resolved, `Curated Link puzzle "${curated.id}" failed to resolve`);
    assert.ok(
      Boolean(playersMod.GAMES_PLAYERS_BY_ID[resolved.targetPlayer.id]),
      `Link puzzle "${curated.id}" target "${resolved.targetPlayer.id}" missing from GAMES_PLAYERS`
    );
    assert.equal(resolved.teammates.length, 5, `Link puzzle "${curated.id}" must have exactly 5 teammates`);

    const tmIds = new Set<string>();
    for (const slot of resolved.teammates) {
      assert.ok(
        Boolean(playersMod.GAMES_PLAYERS_BY_ID[slot.player.id]),
        `Link "${curated.id}" teammate "${slot.player.id}" missing from GAMES_PLAYERS`
      );
      assert.notEqual(
        slot.player.id,
        resolved.targetPlayer.id,
        `Link "${curated.id}" lists target as own teammate`
      );
      assert.equal(tmIds.has(slot.player.id), false, `Duplicate teammate "${slot.player.id}" in Link "${curated.id}"`);
      tmIds.add(slot.player.id);
      assert.ok(
        Boolean(playersMod.CLUB_METADATA[slot.sharedClubId]),
        `Link "${curated.id}" sharedClubId "${slot.sharedClubId}" missing from CLUB_METADATA`
      );
      assert.equal(
        resolved.targetPlayer.clubs.includes(slot.sharedClubId) && slot.player.clubs.includes(slot.sharedClubId),
        true,
        `Link "${curated.id}": target "${resolved.targetPlayer.id}" and teammate "${slot.player.id}" must both include "${slot.sharedClubId}"`
      );
    }
  }
  for (const diff of ['easy', 'medium', 'hard'] as const) {
    assert.ok(linkByDiff[diff] >= 15, `Expected >= 15 curated Link puzzles for ${diff}, got ${linkByDiff[diff]}`);
    const daily = linkMod.selectDailyFiveTeammatesPuzzle('2026-12-30', diff);
    assert.equal(daily.teammates.length, 5);
    const fb = linkMod.generateFallbackFiveTeammatesPuzzle(`v5-p09-fb:${diff}`, diff);
    assert.equal(fb.teammates.length, 5);
    assert.equal(new Set(fb.teammates.map((t) => t.player.id)).size, 5);
  }

  // 2. Top 10: All lists across easy / medium / hard have 10 valid ranked entries + R... surname hint
  assert.equal(engineMod.getPlayerSurnameHint('Cristiano Ronaldo'), 'R...');
  assert.notEqual(engineMod.getPlayerSurnameHint('Cristiano Ronaldo'), 'C...');
  for (const diff of ['easy', 'medium', 'hard'] as const) {
    const lists = extMod.getTop10ListsByDifficulty(diff);
    assert.ok(lists.length >= 10, `Expected >= 10 Top 10 lists for ${diff}, got ${lists.length}`);
    for (const list of lists) {
      assert.equal(list.difficulty, diff);
      assert.equal(list.entries.length, 10, `Top 10 list "${list.id}" must have exactly 10 entries`);
      const seenNames = new Set<string>();
      for (let i = 0; i < 10; i += 1) {
        const entry = list.entries[i];
        assert.equal(entry.rank, i + 1, `Top 10 "${list.id}" rank mismatch at index ${i}`);
        assert.ok(entry.playerName.trim().length > 1);
        assert.equal(seenNames.has(entry.playerName.toLowerCase()), false, `Duplicate player in Top 10 "${list.id}": ${entry.playerName}`);
        seenNames.add(entry.playerName.toLowerCase());
        assert.ok(entry.aliases.length >= 1, `Missing aliases in Top 10 "${list.id}" rank ${entry.rank}`);
        assert.ok(entry.statLabel.trim().length > 0 && entry.hint.trim().length > 2);
        assert.ok(assetsMod.resolveNationVisual(entry.nationalityFlag).isoCode, `Invalid flag in Top 10 "${list.id}" rank ${entry.rank}`);
        assert.match(engineMod.getPlayerSurnameHint(entry.playerName), /^\p{L}\.\.\.$/u);
      }
    }
  }

  // 3. SquadSlice: >= 36 clubs across easy / medium / hard, >= 4 slices each with valid ISO codes
  assert.ok(squadMod.SQUAD_SLICE_CLUBS.length >= 36);
  for (const diff of ['easy', 'medium', 'hard'] as const) {
    const clubs = squadMod.getSquadSliceClubsByDifficulty(diff);
    assert.ok(clubs.length >= 12, `Expected >= 12 SquadSlice clubs for ${diff}, got ${clubs.length}`);
    for (const club of clubs) {
      assert.ok(Boolean(playersMod.CLUB_METADATA[club.id]), `SquadSlice club "${club.id}" missing from CLUB_METADATA`);
      assert.ok(club.slices.length >= 4, `SquadSlice club "${club.id}" must have >= 4 slices`);
      for (const slice of club.slices) {
        assert.ok(slice.countryCode in playersMod.NATION_METADATA, `SquadSlice "${club.id}" unknown nation "${slice.countryCode}"`);
        const vis = assetsMod.resolveNationVisual(slice.countryCode);
        assert.ok(vis.isoCode && /^[a-z]{2}(?:-[a-z]{3})?$/.test(vis.isoCode), `Invalid ISO code for ${club.id}/${slice.countryCode}`);
        assert.ok(slice.flagIso && /^[a-z]{2}(?:-[a-z]{3})?$/.test(slice.flagIso), `Invalid flagIso for ${club.id}/${slice.countryCode}`);
      }
    }
  }

  // 4. VeloMillion: 5-round generator yields >= 12 valid answers spanning multiple €m rarity tiers
  for (const diff of ['easy', 'medium', 'hard'] as const) {
    for (let s = 1; s <= 5; s += 1) {
      const prompts = vmMod.generateVeloMillionPrompts(`v5-p09-vm:${diff}:${s}`, diff);
      assert.equal(prompts.length, 5);
      assert.equal(new Set(prompts.map((p) => p.id)).size, 5);
      for (const prompt of prompts) {
        assert.ok(
          prompt.rankedValidPlayerIds.length >= 12,
          `VeloMillion prompt "${prompt.id}" (${diff}) has < 12 answers (${prompt.rankedValidPlayerIds.length})`
        );
        const tierMillions = new Set<number>();
        for (const pid of prompt.rankedValidPlayerIds) {
          const player = playersMod.GAMES_PLAYERS_BY_ID[pid];
          assert.ok(player, `VeloMillion prompt "${prompt.id}" references missing player "${pid}"`);
          const ev = vmMod.evaluateVeloMillionPick(prompt, player);
          assert.equal(ev.valid, true);
          tierMillions.add(ev.valueMillions);
        }
        assert.ok(
          tierMillions.size >= 4,
          `VeloMillion prompt "${prompt.id}" (${diff}) must span multiple €m rarity tiers, got [${[...tierMillions].join(',')}]`
        );
        assert.ok(tierMillions.has(3) && tierMillions.has(30), `VeloMillion prompt "${prompt.id}" must span €3m to €30m`);
      }
    }
  }
});

test('v5-p09 [3/6] Połączenia 4×4, Ścieżka Kariery, Bingo 4×4 & Legacy verified across Easy / Medium / Hard', async () => {
  const [connMod, careerMod, bingoMod, legacyMod, playersMod] = await Promise.all([
    import('../data/connectionsPuzzles.ts'),
    import('../components/games/careerPathEngine.ts'),
    import('../components/games/futbolBingoEngine.ts'),
    import('../components/games/LegacyGame.tsx'),
    import('../data/gamesPlayers.ts'),
  ]);

  // 1. Połączenia 4×4: all curated + unlimited across Easy/Medium/Hard have 4 disjoint groups of 4 unique players
  assert.ok(connMod.CURATED_CONNECTIONS_PUZZLES.length >= 20);
  for (const puzzle of connMod.CURATED_CONNECTIONS_PUZZLES) {
    assert.equal(puzzle.groups.length, 4);
    assert.deepEqual(
      puzzle.groups.map((g) => g.difficulty),
      ['yellow', 'green', 'blue', 'purple']
    );
    const names = puzzle.groups.flatMap((g) => g.players);
    assert.equal(names.length, 16);
    assert.equal(new Set(names.map((n) => n.toLowerCase())).size, 16, `Duplicate player in Connections "${puzzle.id}"`);
  }
  for (const diff of ['easy', 'medium', 'hard'] as const) {
    for (let i = 1; i <= 5; i += 1) {
      const gen = connMod.generateUnlimitedConnectionsPuzzle(`v5-p09-conn:${diff}:${i}`, diff);
      assert.equal(gen.groups.length, 4);
      const names = gen.groups.flatMap((g) => g.players);
      assert.equal(new Set(names.map((n) => n.toLowerCase())).size, 16);
    }
  }

  // 2. Ścieżka Kariery: deterministic targets with >= 3 clubs across Easy/Medium/Hard + 5-chip evaluation
  assert.equal(careerMod.getCareerMaxAttempts('easy'), 7);
  assert.equal(careerMod.getCareerMaxAttempts('medium'), 6);
  assert.equal(careerMod.getCareerMaxAttempts('hard'), 5);
  for (const diff of ['easy', 'medium', 'hard'] as const) {
    const seenTargets = new Set<string>();
    for (let i = 1; i <= 10; i += 1) {
      const target = careerMod.selectCareerTarget(`2026-12-${String(i).padStart(2, '0')}:career`, diff);
      assert.ok(target.clubs.length >= 3, `Career target "${target.id}" (${diff}) has < 3 clubs`);
      for (const c of target.clubs) {
        assert.ok(Boolean(playersMod.CLUB_METADATA[c]), `Career target "${target.id}" has orphan club "${c}"`);
      }
      const exactFb = careerMod.evaluateCareerGuess(target, target);
      assert.equal(exactFb.isCorrect, true);
      assert.equal(exactFb.emojiRow, '🟩🟩🟩🟩🟩');
      seenTargets.add(target.id);
    }
    assert.ok(seenTargets.size >= 5, `Expected varied Career targets on ${diff}, got ${seenTargets.size}`);
  }

  // 3. Bingo 4×4: 16 unique squares + exact deck sizes (42/34/26) + full 16-square bipartite reachability across Easy/Medium/Hard
  const expectedDeckSizes = { easy: 42, medium: 34, hard: 26 } as const;
  for (const diff of ['easy', 'medium', 'hard'] as const) {
    assert.equal(bingoMod.getBingoDeckSize(diff), expectedDeckSizes[diff]);
    for (let i = 1; i <= 5; i += 1) {
      const session = bingoMod.generateBingoSession(`v5-p09-bingo:${diff}:${i}`, diff);
      assert.equal(session.squares.length, 16);
      assert.equal(new Set(session.squares.map((s) => s.id)).size, 16);
      assert.equal(session.deck.length, expectedDeckSizes[diff]);
      assert.equal(new Set(session.deck.map((p) => p.id)).size, expectedDeckSizes[diff]);

      // Verify full simultaneous 16-square bipartite matching against deck
      const ownerByPlayer = new Map<string, number>();
      const tryMatch = (sqIdx: number, visited: Set<string>): boolean => {
        const sq = session.squares[sqIdx];
        for (const p of session.deck) {
          if (visited.has(p.id) || !bingoMod.playerMatchesBingoCriterion(p, sq)) continue;
          visited.add(p.id);
          const owner = ownerByPlayer.get(p.id);
          if (owner === undefined || tryMatch(owner, visited)) {
            ownerByPlayer.set(p.id, sqIdx);
            return true;
          }
        }
        return false;
      };
      for (let sqIdx = 0; sqIdx < 16; sqIdx += 1) {
        assert.equal(
          tryMatch(sqIdx, new Set<string>()),
          true,
          `Bingo (${diff}) square ${sqIdx} (${session.squares[sqIdx].id}) unreachable from deck`
        );
      }
    }
  }

  // 4. Legacy: rich players (>=2 trophies & >=2 clubs) across Easy/Medium/Hard + attempt scaling
  assert.equal(legacyMod.getLegacyMaxAttempts('easy'), 7);
  assert.equal(legacyMod.getLegacyMaxAttempts('medium'), 6);
  assert.equal(legacyMod.getLegacyMaxAttempts('hard'), 5);
  for (const diff of ['easy', 'medium', 'hard'] as const) {
    const seen = new Set<string>();
    for (let i = 1; i <= 10; i += 1) {
      const target = legacyMod.selectDailyLegacyTarget(`2026-12-${String(i).padStart(2, '0')}`, diff);
      assert.ok(target.trophies.length >= 2, `Legacy target "${target.id}" (${diff}) must have >= 2 trophies`);
      assert.ok(target.clubs.length >= 2, `Legacy target "${target.id}" (${diff}) must have >= 2 clubs`);
      seen.add(target.id);
    }
    assert.ok(seen.size >= 5, `Expected varied Legacy targets on ${diff}, got ${seen.size}`);
  }
});

test('v5-p09 [4/6] Wyżej/Niżej (zero ties) & Sprint 60s (single unique right answer) across Easy / Medium / Hard', async () => {
  const [hlMod, sprintMod, playersMod, engineMod] = await Promise.all([
    import('../components/games/higherLowerEngine.ts'),
    import('../components/games/footballSprintEngine.ts'),
    import('../data/gamesPlayers.ts'),
    import('./gamesEngine.ts'),
  ]);

  // 1. Higher/Lower: ZERO tie-pairs across 30 consecutive rounds × 2 metrics × 3 difficulties = 180 duels
  for (const diff of ['easy', 'medium', 'hard'] as const) {
    for (const metric of ['goals', 'caps'] as const) {
      const rng = engineMod.seededRandom(`v5-p09-hl:${diff}:${metric}`);
      let [a, b] = hlMod.pickInitialDuel(metric, rng, playersMod.GAMES_PLAYERS, diff);
      assert.notEqual(a.id, b.id);
      assert.notEqual(
        hlMod.getPlayerMetricValue(a, metric),
        hlMod.getPlayerMetricValue(b, metric),
        `Higher/Lower opening tie on ${diff}/${metric}: ${a.id} vs ${b.id}`
      );

      const recent = [a.id, b.id];
      for (let round = 0; round < 30; round += 1) {
        const next = hlMod.pickNextChallenger(
          b,
          metric,
          new Set(recent),
          rng,
          playersMod.GAMES_PLAYERS,
          diff
        );
        assert.notEqual(next.id, b.id);
        assert.notEqual(
          hlMod.getPlayerMetricValue(b, metric),
          hlMod.getPlayerMetricValue(next, metric),
          `Higher/Lower round ${round} tie on ${diff}/${metric}: ${b.id} vs ${next.id}`
        );
        a = b;
        b = next;
        recent.push(next.id);
        if (recent.length > 15) recent.shift();
      }
    }
  }

  // 2. Sprint 60s: 180 generated questions (60 × 3 difficulties across all 4 types) each have strictly 1 factually-correct answer
  assert.equal(sprintMod.getSprintDurationSec('easy'), 75);
  assert.equal(sprintMod.getSprintDurationSec('medium'), 60);
  assert.equal(sprintMod.getSprintDurationSec('hard'), 45);

  const clubNameToId = new Map<string, string>(
    Object.entries(playersMod.CLUB_METADATA).map(([id, meta]) => [meta.name, id])
  );
  const sprintTypes = ['club_played', 'trophy_winner', 'nationality', 'both_clubs'] as const;

  for (const diff of ['easy', 'medium', 'hard'] as const) {
    const rng = engineMod.seededRandom(`v5-p09-sprint:${diff}`);
    for (let i = 0; i < 60; i += 1) {
      const forcedType = sprintTypes[i % sprintTypes.length];
      const q = sprintMod.generateSprintQuestion(i, rng, forcedType, diff);
      assert.equal(q.options.length, 4);
      const optIds = q.options.map((o) => o.id);
      assert.equal(new Set(optIds).size, 4, `Duplicate Sprint options in ${q.id}`);
      assert.ok(optIds.includes(q.correctOptionId), `Missing correctOptionId in ${q.id}`);

      // Verify strictly ONE single right answer against canonical GAMES_PLAYERS truth
      let factualMatches: string[] = [];
      if (q.type === 'club_played') {
        const match = q.promptEn.match(/did (.+) play for\?$/);
        const player = playersMod.GAMES_PLAYERS.find((p) => p.name === match?.[1]);
        assert.ok(player, `Sprint club_played subject not found: ${q.promptEn}`);
        factualMatches = q.options
          .filter((o) => playersMod.playerMatchesCriterion(player, { type: 'club', value: o.id }))
          .map((o) => o.id);
      } else if (q.type === 'trophy_winner') {
        const trophyId = q.id.split('-')[3];
        factualMatches = q.options
          .filter((o) => {
            const p = playersMod.GAMES_PLAYERS_BY_ID[o.id];
            return Boolean(p && playersMod.playerMatchesCriterion(p, { type: 'trophy', value: trophyId }));
          })
          .map((o) => o.id);
      } else if (q.type === 'nationality') {
        const match = q.promptEn.match(/What is (.+)'s nationality\?$/);
        const player = playersMod.GAMES_PLAYERS.find((p) => p.name === match?.[1]);
        assert.ok(player, `Sprint nationality subject not found: ${q.promptEn}`);
        factualMatches = q.options
          .filter((o) => o.id === player.nationality.code)
          .map((o) => o.id);
      } else if (q.type === 'both_clubs') {
        const match = q.promptEn.match(/played for both (.+) and (.+)\?$/);
        const clubA = match?.[1] ? clubNameToId.get(match[1]) : undefined;
        const clubB = match?.[2] ? clubNameToId.get(match[2]) : undefined;
        assert.ok(clubA && clubB, `Sprint both_clubs clubs not resolved: ${q.promptEn}`);
        factualMatches = q.options
          .filter((o) => {
            const p = playersMod.GAMES_PLAYERS_BY_ID[o.id];
            return Boolean(
              p &&
                playersMod.playerMatchesCriterion(p, { type: 'club', value: clubA }) &&
                playersMod.playerMatchesCriterion(p, { type: 'club', value: clubB })
            );
          })
          .map((o) => o.id);
      }

      assert.deepEqual(
        factualMatches,
        [q.correctOptionId],
        `Sprint question ${q.id} (${diff}) expected single unique right answer [${q.correctOptionId}], got [${factualMatches.join(', ')}]`
      );
    }
  }
});

test('v5-p09 [5/6] Tactical IQ (valid options & 3-tier pools), Memory XI (11 players per squad) & Stadium Detective (valid capacities & 3-tier pools)', async () => {
  const [extMod, stadiumMod, assetsMod] = await Promise.all([
    import('../data/gamesExtendedData.ts'),
    import('../components/games/StadiumDetectiveGame.tsx'),
    import('../components/games/ui/visualAssets.ts'),
  ]);

  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

  // 1. Tactical IQ: valid 4 distinct options, valid correctIndex, valid pitch tokens, valid Easy/Medium/Hard ID pools
  assert.ok(extMod.TACTICAL_SCENARIOS.length >= 20);
  const tacticalIds = new Set<string>();
  for (const s of extMod.TACTICAL_SCENARIOS) {
    assert.equal(tacticalIds.has(s.id), false, `Duplicate Tactical IQ scenario ID: ${s.id}`);
    tacticalIds.add(s.id);
    assert.equal(s.options.length, 4, `Tactical scenario "${s.id}" must have 4 options`);
    assert.equal(
      new Set(s.options.map((o) => o.trim().toLowerCase())).size,
      4,
      `Tactical scenario "${s.id}" has duplicate options`
    );
    assert.ok(s.options.every((o) => o.trim().length > 2));
    assert.ok(Number.isInteger(s.correctIndex) && s.correctIndex >= 0 && s.correctIndex <= 3);
    assert.ok(s.promptPl.trim().length > 10 && s.promptEn.trim().length > 10);
    assert.ok(s.explanationPl.trim().length > 10 && s.explanationEn.trim().length > 10);
    assert.ok(s.tokens.length >= 3, `Tactical scenario "${s.id}" needs >= 3 pitch tokens`);
    for (const tok of s.tokens) {
      assert.ok(tok.x >= 0 && tok.x <= 100 && tok.y >= 0 && tok.y <= 100, `Out-of-bounds token in "${s.id}"`);
    }
  }
  const tacSrc = fs.readFileSync(path.join(repoRoot, 'src/components/games/TacticalIQGame.tsx'), 'utf8');
  for (const setName of ['EASY_TACTICAL_IDS', 'MEDIUM_TACTICAL_IDS', 'HARD_TACTICAL_IDS']) {
    const m = tacSrc.match(new RegExp(`const ${setName} = new Set<string>\\(\\[([\\s\\S]*?)\\]\\);`));
    assert.ok(m, `Missing ${setName} in TacticalIQGame.tsx`);
    const ids = [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
    assert.ok(ids.length >= 5, `${setName} must contain >= 5 scenarios`);
    for (const id of ids) {
      assert.ok(tacticalIds.has(id), `${setName} references unknown tactical scenario "${id}"`);
    }
  }

  // 2. Memory XI: strictly 11 distinct players in EVERY famous squad with valid mobile-safe pitch coords
  assert.ok(extMod.FAMOUS_SQUADS.length >= 20);
  const squadIds = new Set<string>();
  for (const squad of extMod.FAMOUS_SQUADS) {
    assert.equal(squadIds.has(squad.id), false, `Duplicate Memory XI squad ID: ${squad.id}`);
    squadIds.add(squad.id);
    assert.equal(
      squad.players.length,
      11,
      `Memory XI squad "${squad.id}" must have strictly 11 players, got ${squad.players.length}`
    );
    const names = new Set<string>();
    for (const slot of squad.players) {
      assert.ok(slot.name.trim().length > 1);
      assert.equal(names.has(slot.name.toLowerCase()), false, `Duplicate player "${slot.name}" in squad "${squad.id}"`);
      names.add(slot.name.toLowerCase());
      assert.ok(
        slot.x >= 10 && slot.x <= 90 && slot.y >= 10 && slot.y <= 95,
        `Memory XI squad "${squad.id}" player "${slot.name}" out of safe 375px pitch bounds (${slot.x}, ${slot.y})`
      );
      assert.ok(assetsMod.resolveNationVisual(slot.flag).isoCode, `Invalid flag in Memory XI "${squad.id}"`);
    }
  }

  // 3. Stadium Detective: valid realistic capacities, openedYears, clues & Easy/Medium/Hard pools
  assert.ok(extMod.STADIUMS_DATA.length >= 35);
  const stadiumIds = new Set<string>();
  for (const st of extMod.STADIUMS_DATA) {
    assert.equal(stadiumIds.has(st.id), false, `Duplicate Stadium ID: ${st.id}`);
    stadiumIds.add(st.id);
    assert.ok(
      Number.isInteger(st.capacity) && st.capacity >= 10000 && st.capacity <= 120000,
      `Stadium "${st.id}" capacity out of valid range: ${st.capacity}`
    );
    assert.ok(
      Number.isInteger(st.openedYear) && st.openedYear >= 1870 && st.openedYear <= 2026,
      `Stadium "${st.id}" openedYear out of valid range: ${st.openedYear}`
    );
    assert.ok(st.name.trim().length > 2 && st.city.trim().length > 1);
    assert.ok(
      Array.isArray(st.clubs) && st.clubs.length >= 1 && st.iconicMoment.trim().length > 5,
      `Stadium "${st.id}" missing clubs or iconicMoment`
    );
    assert.ok(assetsMod.resolveNationVisual(st.flag).isoCode, `Stadium "${st.id}" invalid flag`);
  }
  assert.ok(stadiumMod.getStadiumPoolForDifficulty('easy').length >= 10);
  assert.ok(stadiumMod.getStadiumPoolForDifficulty('medium').length >= 20);
  assert.equal(stadiumMod.getStadiumPoolForDifficulty('hard').length, extMod.STADIUMS_DATA.length);
  assert.equal(stadiumMod.getStadiumMaxAttempts('easy'), 6);
  assert.equal(stadiumMod.getStadiumMaxAttempts('medium'), 5);
  assert.equal(stadiumMod.getStadiumMaxAttempts('hard'), 4);
});

test('v5-p09 [6/6] Final Production Health Guard: 14-game lazy-chunk isolation, keyboard/mobile safety, 100% photo coverage & api/ <= 9', async () => {
  const [engineMod, playersMod] = await Promise.all([
    import('./gamesEngine.ts'),
    import('../data/gamesPlayers.ts'),
  ]);

  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const appSrc = fs.readFileSync(path.join(repoRoot, 'src/App.tsx'), 'utf8');
  const hubSrc = fs.readFileSync(path.join(repoRoot, 'src/components/games/GamesHubView.tsx'), 'utf8');

  // 1. All 14 games registered and lazy-loaded inside GamesHubView (ZERO bytes leaked into App.tsx)
  assert.equal(engineMod.ALL_GAME_IDS.length, 14);
  const all14GameFiles = [
    'FutbolGridGame',
    'FutbolConnectionsGame',
    'CareerPathGame',
    'FutbolBingoGame',
    'HigherLowerGame',
    'FootballSprintGame',
    'Top10Game',
    'LegacyGame',
    'LinkGame',
    'SquadSliceGame',
    'TacticalIQGame',
    'MemoryXIGame',
    'StadiumDetectiveGame',
    'VeloMillionGame',
  ] as const;
  assert.equal(all14GameFiles.length, 14);

  for (const gameFile of all14GameFiles) {
    assert.equal(appSrc.includes(gameFile), false, `src/App.tsx must NEVER import ${gameFile}`);
    assert.ok(
      hubSrc.includes(`import('./${gameFile}')`),
      `GamesHubView.tsx must lazy-load ${gameFile} via dynamic import()`
    );
  }
  for (const heavyModule of [
    'gamesPlayers',
    'playerPhotosMap',
    'gamesExtendedData',
    'squadSliceData',
    'linkPuzzlesData',
    'connectionsPuzzles',
    'veloMillionEngine',
  ]) {
    const staticImportRe = new RegExp(`from\\s+['"][^'"]*${heavyModule}['"]`);
    assert.equal(staticImportRe.test(appSrc), false, `src/App.tsx must NEVER statically import ${heavyModule}`);
    assert.equal(staticImportRe.test(hubSrc), false, `GamesHubView.tsx must NEVER statically import ${heavyModule}`);
  }

  // 2. Keyboard input guard present in FootballSprintGame & fluid 375px donut in SquadSliceGame
  const sprintSrc = fs.readFileSync(path.join(repoRoot, 'src/components/games/FootballSprintGame.tsx'), 'utf8');
  assert.ok(sprintSrc.includes("target.tagName === 'INPUT'"), 'FootballSprintGame must guard global keydown against active inputs');
  const squadSrc = fs.readFileSync(path.join(repoRoot, 'src/components/games/SquadSliceGame.tsx'), 'utf8');
  assert.ok(squadSrc.includes('max-w-[310px]'), 'SquadSliceGame donut must use fluid max-w-[310px] for 375px phones');

  // 3. Verified real photo coverage & zero orphan clubs
  const totalPlayers = playersMod.GAMES_PLAYERS.length;
  const coveredPhotos = playersMod.GAMES_PLAYERS.filter((p) => Boolean(playersMod.PLAYER_PHOTOS_MAP[p.id])).length;
  assert.equal(coveredPhotos, totalPlayers, `Expected 100% real photo coverage, got ${coveredPhotos}/${totalPlayers}`);

  // 4. Non-_lib serverless function files in api/ strictly <= 9
  const collectApiFiles = (dir: string): string[] => {
    const out: string[] = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('_')) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) out.push(...collectApiFiles(full));
      else if (
        entry.isFile() &&
        /\.(?:ts|tsx|js|mjs|cjs)$/i.test(entry.name) &&
        !/\.d\.ts$/i.test(entry.name) &&
        !/\.test\.(?:ts|tsx|js|mjs|cjs)$/i.test(entry.name)
      ) {
        out.push(full);
      }
    }
    return out;
  };
  const apiCount = collectApiFiles(path.join(repoRoot, 'api')).length;
  assert.ok(apiCount <= 9, `Vercel Hobby budget exceeded: found ${apiCount} non-_lib api/ functions (max 9)`);
});

test('Post-Refactor Games Data Fix: Nkunku 2026/27 clubs, 150+ cult icons (Douglas Costa), unified playerPhotosMap, dynamic age & nickname search', async () => {
  const playersMod = await import('../data/gamesPlayers.ts');
  const cultMod = await import('../data/players/cultIconsPlayers.ts');
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

  // 1. Christopher Nkunku 2026/27 verified clubs, primaryClub & currentLeague
  const nkunku = playersMod.GAMES_PLAYERS_BY_ID['christopher_nkunku'];
  assert.ok(nkunku, 'Expected christopher_nkunku in GAMES_PLAYERS_BY_ID');
  assert.deepEqual(nkunku.clubs, ['psg', 'rb_leipzig', 'chelsea', 'ac_milan']);
  assert.equal(nkunku.primaryClub, 'rb_leipzig');
  assert.equal(nkunku.currentLeague, 'Bundesliga');

  // 2. 150+ cult icons added, zero duplicate IDs, Douglas Costa & Polish classics verified
  assert.ok(
    cultMod.CULT_ICONS_PLAYERS.length >= 150,
    `Expected >= 150 cult icons, got ${cultMod.CULT_ICONS_PLAYERS.length}`
  );
  const douglas = playersMod.GAMES_PLAYERS_BY_ID['douglas_costa'];
  assert.ok(douglas, 'Expected douglas_costa in GAMES_PLAYERS_BY_ID');
  assert.deepEqual(douglas.clubs, [
    'gremio',
    'shakhtar',
    'bayern',
    'juventus',
    'la_galaxy',
    'fluminense',
  ]);
  for (const requiredId of [
    'douglas_costa',
    'alexandre_pato',
    'hatem_ben_arfa',
    'marouane_fellaini',
    'slawomir_peszko',
    'hulk',
    'ricardo_quaresma',
    'nani',
    'mario_balotelli',
    'marco_reus',
    'samuel_etoo',
    'michal_pazdan',
    'kamil_grosicki',
    'ebi_smolarek',
    'artur_boruc',
    'jerzy_dudek',
    'marcin_bulka',
    'kamil_grabara',
  ]) {
    assert.ok(playersMod.GAMES_PLAYERS_BY_ID[requiredId], `Missing required player: ${requiredId}`);
    assert.ok(
      playersMod.PLAYER_PHOTOS_MAP[requiredId]?.startsWith('https://'),
      `Missing verified HTTPS photo in PLAYER_PHOTOS_MAP for ${requiredId}`
    );
  }

  // 3. Single canonical playerPhotosMap.ts (legacy playerPhotos.ts deleted)
  assert.equal(
    fs.existsSync(path.join(repoRoot, 'src/data/players/playerPhotos.ts')),
    false,
    'Legacy src/data/players/playerPhotos.ts must be merged into playerPhotosMap.ts and deleted'
  );

  // 4. Dynamic age computation from current year
  const expectedLewyAge = new Date().getFullYear() - 1988;
  assert.equal(playersMod.getPlayerAge(1988), expectedLewyAge);

  // 5. Famous football nickname shortcuts in searchPlayers()
  const nicknameExpectations: Record<string, string> = {
    lewy: 'robert_lewandowski',
    cr7: 'cristiano_ronaldo',
    r9: 'ronaldo_nazario',
    kdb: 'kevin_de_bruyne',
    vini: 'vinicius_junior',
    vvd: 'virgil_van_dijk',
    taa: 'trent_alexander_arnold',
    ibra: 'zlatan_ibrahimovic',
    dinho: 'ronaldinho',
    kuba: 'jakub_blaszczykowski',
    szczesny: 'wojciech_szczesny',
  };
  for (const [nick, expectedId] of Object.entries(nicknameExpectations)) {
    const hits = playersMod.searchPlayers(nick, 5);
    assert.equal(
      hits[0]?.id,
      expectedId,
      `Expected searchPlayers("${nick}")[0] to be ${expectedId}, got ${hits[0]?.id}`
    );
  }
  const costaIds = playersMod.searchPlayers('costa', 5).map((p) => p.id);
  assert.ok(costaIds.includes('douglas_costa'), 'Expected "costa" search to include douglas_costa');
  assert.ok(costaIds.includes('diego_costa'), 'Expected "costa" search to include diego_costa');
});



