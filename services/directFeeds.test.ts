import test from 'node:test';
import assert from 'node:assert/strict';
import {
  balanceArticlesBySource,
  buildZeroPaddedEspnRange,
  computeTitleOverlap,
  containsNonFootballKeyword,
  detectClubIdsFromTitleAndSummary,
  detectPrimaryClub,
  DIRECT_CACHE_KEY,
  DIRECT_CACHE_TTL_MS,
  ESPN_SCOREBOARD_ENDPOINTS,
  fetchJsonSafe,
  isRoundupHeadline,
  isStrictFootballItem,
  isTransferStory,
  mapRawRssToNewsAndTransfers,
  MATCHES_CACHE_TTL_MS,
  mergeEspnScoreboardPayloads,
  normalizeArticleUrl,
  parseEspnScoreboard,
  parseEspnStandings,
  parseRssXmlToRawItems,
  pickLargestMediaCandidate,
  readDirectFeedsCache,
  readMatchesCache,
  readStandingsCache,
  RSS_FEED_SOURCES,
  RSS_FETCH_TIMEOUT_MS,
  selectTopStories,
  STANDINGS_CACHE_TTL_MS,
  upgradeThumbnailResolution,
  writeDirectFeedsCache,
  writeMatchesCache,
  writeStandingsCache,
  type DirectFeedBundle,
  type RawRssItem,
} from './directFeeds.ts';

test('isTransferStory detects English and Polish transfer keywords', () => {
  assert.equal(isTransferStory('Arsenal prepare £60m bid for striker', ''), true);
  assert.equal(isTransferStory('Here We Go! Viktor Gyokeres signs 5-year deal with Arsenal', ''), true);
  assert.equal(isTransferStory('Lech Poznań przedłuży kontrakt z liderem', ''), true);
  assert.equal(isTransferStory('Wypożyczenie Karola Świderskiego do Lecha Poznań', ''), true);
  assert.equal(isTransferStory('Here We Go! Player signs 5-year deal', ''), false);
  assert.equal(isTransferStory('Arsenal win 2-0 at Emirates in Premier League', 'Match report'), false);
});

test('strict football filter rejects darts, F1, cricket, rugby, tennis, NBA, siatkówka, żużel, and mixed-feed noise', () => {
  const nonFootballSamples = [
    'Luke Littler storms into PDC World Darts Championship quarter-finals at Ally Pally',
    'Max Verstappen dominates F1 qualifying ahead of Sunday race',
    'England win dramatic Test cricket series',
    'Six Nations rugby thriller ends in draw',
    'Iga Świątek awansuje w turnieju WTA tenis',
    'Polska reprezentacja w siatkówce wygrywa Ligę Narodów',
    'Bartosz Zmarzlik mistrzem świata na żużlu',
    'Skoki narciarskie w Zakopanem odwołane przez wiatr',
    'LeBron James drops 40 points in NBA win',
  ];

  for (const title of nonFootballSamples) {
    assert.equal(containsNonFootballKeyword(title), true, `Should reject: ${title}`);
    assert.equal(
      isStrictFootballItem({
        title,
        link: 'https://example.com/story',
        pubDate: new Date().toISOString(),
        description: title,
        sourceName: 'BBC Sport',
        sourceLang: 'en',
        sourceTier: 9,
      }),
      false,
      `Strict filter must reject: ${title}`
    );
  }

  // Mixed feed requires explicit football signal
  assert.equal(
    isStrictFootballItem({
      title: 'Weekend weather outlook across London venues',
      link: 'https://www.skysports.com/general/weather',
      pubDate: new Date().toISOString(),
      description: 'Rain expected across southern England.',
      sourceName: 'Sky Sports',
      sourceLang: 'en',
      sourceTier: 8,
      footballFilterOnly: true,
    }),
    false
  );

  // Mixed feed accepts real football item
  assert.equal(
    isStrictFootballItem({
      title: 'Arsenal striker scores penalty in Premier League derby',
      link: 'https://www.skysports.com/football/news/12040/arsenal-win',
      pubDate: new Date().toISOString(),
      description: 'Dramatic match at Emirates.',
      sourceName: 'Sky Sports',
      sourceLang: 'en',
      sourceTier: 8,
      footballFilterOnly: true,
    }),
    true
  );
});

test('deduplication rejects identical normalized URLs and >65% title overlap', () => {
  assert.equal(
    normalizeArticleUrl('https://www.bbc.co.uk/sport/football/123/?utm_source=rss&fbclid=xyz'),
    normalizeArticleUrl('http://bbc.co.uk/sport/football/123')
  );

  assert.ok(
    computeTitleOverlap(
      'Real Madrid prepare €80m transfer bid for Bayern Munich midfielder',
      'BREAKING: Real Madrid prepare €80m transfer bid for Bayern Munich star'
    ) > 0.65
  );

  const now = new Date().toISOString();
  const raw: RawRssItem[] = [
    {
      title: 'Real Madrid prepare €80m transfer bid for Bayern Munich midfielder',
      link: 'https://www.bbc.co.uk/sport/football/rm-bid?utm_source=rss',
      pubDate: now,
      description: 'Real Madrid open talks for summer transfer.',
      sourceName: 'BBC Sport',
      sourceLang: 'en',
      sourceTier: 9,
    },
    {
      title: 'Different title same URL',
      link: 'https://bbc.co.uk/sport/football/rm-bid/',
      pubDate: now,
      description: 'Real Madrid duplicate URL.',
      sourceName: 'BBC Sport',
      sourceLang: 'en',
      sourceTier: 9,
    },
    {
      title: 'Real Madrid prepare €80m transfer bid for Bayern Munich midfielder [VIDEO]',
      link: 'https://www.theguardian.com/football/rm-bid-duplicate',
      pubDate: now,
      description: 'Real Madrid near-duplicate headline.',
      sourceName: 'The Guardian',
      sourceLang: 'en',
      sourceTier: 9,
    },
  ];

  const { articles } = mapRawRssToNewsAndTransfers(raw);
  assert.equal(articles.length, 1);
});

test('parseRssXmlToRawItems extracts RSS XML titles, links, thumbnails, descriptions, and content:encoded body', () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
  <rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/" xmlns:content="http://purl.org/rss/1.0/modules/content/">
    <channel>
      <item>
        <title><![CDATA[Liverpool agree €55m transfer deal for midfielder]]></title>
        <link>https://example.com/liverpool-deal</link>
        <pubDate>Thu, 17 Dec 2026 20:00:00 GMT</pubDate>
        <description><![CDATA[<p>Official talks progressing fast at Anfield.</p>]]></description>
        <content:encoded><![CDATA[<p>Official talks progressing fast at Anfield.</p><p>Medical scheduled for Friday morning with a five-year contract ready.</p>]]></content:encoded>
        <media:thumbnail url="https://img.example.com/liv.jpg" />
      </item>
    </channel>
  </rss>`;

  const items = parseRssXmlToRawItems(xml, {
    url: 'https://feeds.bbci.co.uk/sport/football/rss.xml',
    sourceName: 'BBC Sport',
    sourceLang: 'en',
    sourceTier: 9,
  });

  assert.equal(items.length, 1);
  assert.equal(items[0].title, 'Liverpool agree €55m transfer deal for midfielder');
  assert.equal(items[0].link, 'https://example.com/liverpool-deal');
  assert.equal(items[0].thumbnail, 'https://img.example.com/liv.jpg');
  assert.ok(items[0].fullBody?.includes('Medical scheduled for Friday morning'));
});

test('mapRawRssToNewsAndTransfers filters non-football items, classifies transfers, and scores Top Stories 6-8', () => {
  const now = Date.now();
  const raw: RawRssItem[] = [
    {
      title: 'Price stunned in World Darts Championship first round',
      link: 'https://www.skysports.com/darts/news/12040/darts-shock',
      pubDate: new Date(now).toISOString(),
      description: 'Huge shock at Ally Pally in darts.',
      sourceName: 'Sky Sports',
      sourceLang: 'en',
      sourceTier: 8,
      footballFilterOnly: true,
    },
    ...[
      'OFICJALNIE: Real Madrid agrees €80m transfer deal with Bayern Munich',
      'Arsenal beat Chelsea 3-1 at Emirates Stadium in London derby',
      'Barcelona extend young midfielder contract until 2030',
      'Liverpool prepare tactical overhaul ahead of Champions League night',
      'Lech Poznań wygrywa ważny mecz w Ekstraklasie przy Bułgarskiej',
      'Inter Milan climb to top of Serie A table after derby victory',
      'PSG confirm starting lineup for decisive Ligue 1 clash',
      'Borussia Dortmund unveil academy striker in Bundesliga win',
      'Legia Warszawa szykuje wzmocnienia defensywy na wiosnę',
      'Manchester City monitor Premier League goalkeeper ahead of summer',
    ].map((headline, idx) => ({
      title: headline,
      link: `https://feeds.bbci.co.uk/sport/football/story-${idx}`,
      pubDate: new Date(now - idx * 45 * 60 * 1000).toISOString(),
      description: `${headline} — full football match and club coverage.`,
      thumbnail: `https://ichef.bbci.co.uk/test-${idx}.jpg`,
      sourceName: idx % 2 === 0 ? 'BBC Sport' : 'Meczyki.pl',
      sourceLang: (idx % 2 === 0 ? 'en' : 'pl') as 'en' | 'pl',
      sourceTier: 9,
    })),
  ];

  const { articles, transfers } = mapRawRssToNewsAndTransfers(raw);
  assert.equal(
    articles.some((a) => a.title.en.includes('Darts')),
    false
  );
  assert.equal(transfers.length, 2);
  assert.equal(transfers[0].fee.en, '€80m');
  assert.equal(articles.length, 10);
  assert.equal(articles.some((a) => a.isHero), true);

  const topStories = selectTopStories(articles, 8);
  assert.equal(topStories.length, 8);
  assert.ok(topStories[0].title.en.includes('Real Madrid'));
});

test('parseEspnScoreboard extracts real team logos, live scores, form curves, and normalized probabilities', () => {
  const picks = parseEspnScoreboard(
    {
      events: [
        {
          id: '401879203',
          date: '2026-12-19T12:30Z',
          status: {
            displayClock: "67'",
            type: { state: 'in', shortDetail: "67'" },
          },
          competitions: [
            {
              odds: [{ details: 'ARS -130' }],
              competitors: [
                {
                  homeAway: 'home',
                  score: '2',
                  form: 'WWWDW',
                  records: [{ summary: '12-2-1' }],
                  team: {
                    displayName: 'Arsenal',
                    logo: 'https://a.espncdn.com/i/teamlogos/soccer/500/359.png',
                  },
                },
                {
                  homeAway: 'away',
                  score: '1',
                  form: 'LDWLW',
                  records: [{ summary: '7-4-4' }],
                  team: {
                    displayName: 'Chelsea',
                    logo: 'https://a.espncdn.com/i/teamlogos/soccer/500/363.png',
                  },
                },
              ],
            },
          ],
        },
      ],
    },
    'premier-league'
  );

  assert.equal(picks.length, 1);
  const p = picks[0];
  assert.equal(p.homeTeamName, 'Arsenal');
  assert.equal(p.awayTeamName, 'Chelsea');
  assert.equal(p.homeLogoUrl, 'https://a.espncdn.com/i/teamlogos/soccer/500/359.png');
  assert.equal(p.matchState, 'in');
  assert.equal(p.homeScore, '2');
  assert.equal(p.awayScore, '1');
  assert.equal(
    p.probabilities.home + p.probabilities.draw + p.probabilities.away,
    100
  );
  assert.deepEqual(p.homeForm, ['W', 'W', 'W', 'D', 'W']);
});

test('15-minute direct feeds cache hits within TTL and expires after 15 minutes', () => {
  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
  };

  const now = Date.parse('2026-12-17T22:00:00.000Z');
  const sample: DirectFeedBundle = {
    articles: [],
    transfers: [],
    picks: [
      {
        id: 'espn-1',
        leagueId: 'premier-league',
        homeClubId: 'arsenal',
        awayClubId: 'liverpool',
        kickoff: { pl: 'Sob, 18:30', en: 'Sat, 18:30' },
        homeForm: ['W', 'W', 'W', 'D', 'W'],
        awayForm: ['W', 'D', 'W', 'W', 'L'],
        probabilities: { home: 45, draw: 25, away: 30 },
        odds: { home: '2.10', draw: '3.40', away: '3.20', over25: '1.80' },
        keyStats: { pl: ['Stat'], en: ['Stat'] },
        recommendedPick: { pl: 'Typ', en: 'Pick' },
        confidence: 4,
        rationale: { pl: 'Opis', en: 'Rationale' },
        isTopPick: true,
      },
    ],
    fetchedAt: new Date(now).toISOString(),
    groundedSources: [],
  };

  writeDirectFeedsCache(sample, mockStorage);
  assert.ok(readDirectFeedsCache(mockStorage, now + 5 * 60 * 1000));
  assert.equal(
    readDirectFeedsCache(mockStorage, now + DIRECT_CACHE_TTL_MS + 1000),
    null
  );
});

test('11 ESPN leagues configured, parseEspnStandings extracts zones, and 10m/30m caches honor TTL', () => {
  assert.equal(ESPN_SCOREBOARD_ENDPOINTS.length, 11);

  const parsed = parseEspnStandings(
    {
      children: [
        {
          name: '2026-27 English Premier League',
          standings: {
            entries: [
              {
                team: {
                  id: '359',
                  displayName: 'Arsenal',
                  abbreviation: 'ARS',
                  logos: [{ href: 'https://a.espncdn.com/i/teamlogos/soccer/500/359.png' }],
                },
                note: { color: '#81D6AC', description: 'Champions League', rank: 1 },
                stats: [
                  { name: 'rank', value: 1 },
                  { name: 'gamesPlayed', value: 15 },
                  { name: 'wins', value: 10 },
                  { name: 'ties', value: 4 },
                  { name: 'losses', value: 1 },
                  { name: 'pointsFor', value: 25 },
                  { name: 'pointsAgainst', value: 12 },
                  { name: 'pointDifferential', value: 13 },
                  { name: 'points', value: 34 },
                ],
              },
              {
                team: {
                  id: '399',
                  displayName: 'Burnley',
                  abbreviation: 'BUR',
                },
                note: { color: '#FF7F84', description: 'Relegation', rank: 20 },
                stats: [
                  { name: 'rank', value: 20 },
                  { name: 'gamesPlayed', value: 15 },
                  { name: 'wins', value: 2 },
                  { name: 'ties', value: 3 },
                  { name: 'losses', value: 10 },
                  { name: 'pointDifferential', value: -19 },
                  { name: 'points', value: 9 },
                ],
              },
            ],
          },
        },
      ],
    },
    'premier-league',
    'eng.1'
  );

  assert.ok(parsed);
  assert.equal(parsed.entries.length, 2);
  assert.equal(parsed.entries[0].teamName, 'Arsenal');
  assert.equal(parsed.entries[0].points, 34);
  assert.equal(parsed.entries[0].goalDiff, 13);
  assert.equal(parsed.entries[0].zone, 'ucl');
  assert.equal(parsed.entries[1].zone, 'relegation');

  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
  };

  const now = Date.parse(parsed.fetchedAt);
  writeStandingsCache(parsed, mockStorage);
  assert.ok(readStandingsCache('eng.1', mockStorage, now + 15 * 60 * 1000));
  assert.equal(
    readStandingsCache('eng.1', mockStorage, now + STANDINGS_CACHE_TTL_MS + 1000),
    null
  );

  writeMatchesCache(
    {
      picks: [
        {
          id: 'espn-test',
          matchExternalId: 'ev-in-window',
          leagueId: 'premier-league',
          homeClubId: 'arsenal',
          awayClubId: 'chelsea',
          kickoff: { pl: 'sob., 19.12, 16:00', en: 'Sat, 19 Dec, 16:00' },
          kickoffIso: new Date(now + 2 * 60 * 60 * 1000).toISOString(),
          homeForm: ['W', 'W', 'D', 'W', 'W'],
          awayForm: ['L', 'D', 'W', 'W', 'L'],
          probabilities: { home: 52, draw: 24, away: 24 },
          odds: { home: '1.85', draw: '4.00', away: '4.00', over25: '1.85' },
          keyStats: { pl: ['Stat'], en: ['Stat'] },
          recommendedPick: { pl: 'Arsenal', en: 'Arsenal' },
          confidence: 4,
          rationale: { pl: 'Opis', en: 'Desc' },
          isTopPick: true,
        },
        {
          id: 'espn-stale-uecl',
          matchExternalId: 'ev-out-of-window',
          leagueId: 'conference-league',
          homeClubId: 'legia',
          awayClubId: 'chelsea',
          kickoff: { pl: 'czw., 10.12, 21:00', en: 'Thu, 10 Dec, 21:00' },
          kickoffIso: new Date(now - 9 * 24 * 60 * 60 * 1000).toISOString(),
          homeForm: ['W', 'W', 'D', 'W', 'W'],
          awayForm: ['L', 'D', 'W', 'W', 'L'],
          probabilities: { home: 40, draw: 30, away: 30 },
          odds: { home: '2.40', draw: '3.20', away: '2.90', over25: '1.85' },
          keyStats: { pl: ['Stat'], en: ['Stat'] },
          recommendedPick: { pl: 'Legia', en: 'Legia' },
          confidence: 3,
          rationale: { pl: 'Opis', en: 'Desc' },
          isTopPick: false,
        },
      ],
      sources: [],
      fetchedAt: new Date(now).toISOString(),
    },
    mockStorage
  );
  const cachedHit = readMatchesCache(mockStorage, now + 5 * 60 * 1000);
  assert.ok(cachedHit);
  assert.equal(cachedHit?.picks.length, 1);
  assert.equal(cachedHit?.picks[0]?.id, 'espn-test');
  assert.equal(
    readMatchesCache(mockStorage, now + MATCHES_CACHE_TTL_MS + 1000),
    null
  );
});

test('buildZeroPaddedEspnRange formats single-digit months/days with padStart across exact 7-day (-1 to +5) Europe/Warsaw window', () => {
  const range = buildZeroPaddedEspnRange(new Date('2026-01-05T10:00:00Z'));
  assert.equal(range, '20260104-20260110');
});

test('fetchJsonSafe tries direct fetch, then allorigins, then corsproxy, and surfaces diagnostics on total failure', async () => {
  const seenUrls: string[] = [];
  const fakeFetchFallback = (async (input: string | URL | Request) => {
    const url = String(input);
    seenUrls.push(url);
    if (seenUrls.length === 1) {
      throw new Error('CORS blocked');
    }
    if (seenUrls.length === 2) {
      return new Response('rate limited', { status: 429 });
    }
    return new Response(JSON.stringify({ events: [{ id: '999' }] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  const okRes = await fetchJsonSafe<{ events: Array<{ id: string }> }>(
    'https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/scoreboard',
    3000,
    fakeFetchFallback
  );
  assert.equal(okRes.via, 'corsproxy');
  assert.equal(okRes.data?.events?.[0]?.id, '999');
  assert.equal(seenUrls.length, 3);
  assert.ok(seenUrls[1].startsWith('https://api.allorigins.win/raw?url='));
  assert.ok(seenUrls[2].startsWith('https://corsproxy.io/?'));

  const alwaysFail = (async () =>
    new Response('forbidden', { status: 403 })) as typeof fetch;
  const failRes = await fetchJsonSafe(
    'https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/scoreboard',
    3000,
    alwaysFail
  );
  assert.equal(failRes.data, null);
  assert.ok(failRes.error?.includes('HTTP 403'));
});

test('mergeEspnScoreboardPayloads merges base + range events deduplicated by event.id and parses defensively without odds/logos/form', () => {
  const merged = mergeEspnScoreboardPayloads([
    {
      leagues: [{ id: '700', name: 'Premier League' }],
      events: [
        {
          id: 'ev-1',
          date: '2026-12-20T15:00Z',
          competitions: [
            {
              competitors: [
                { homeAway: 'home', team: { displayName: 'Liverpool' } },
                { homeAway: 'away', team: { displayName: 'Tottenham Hotspur' } },
              ],
            },
          ],
        },
      ],
    },
    {
      events: [
        {
          id: 'ev-1', // duplicate
          date: '2026-12-20T15:00Z',
          competitions: [
            {
              competitors: [
                { homeAway: 'home', team: { displayName: 'Liverpool' } },
                { homeAway: 'away', team: { displayName: 'Tottenham Hotspur' } },
              ],
            },
          ],
        },
        {
          id: 'ev-broken', // missing competitors — must be safely skipped
          competitions: [{}],
        },
        {
          id: 'ev-2',
          date: '2026-12-21T19:45Z',
          competitions: [
            {
              competitors: [
                { homeAway: 'home', team: { shortDisplayName: 'Arsenal' } },
                { homeAway: 'away', team: { shortDisplayName: 'Everton' } },
              ],
            },
          ],
        },
      ],
    },
  ]);

  assert.equal(merged.events?.length, 3);
  const parsed = parseEspnScoreboard(merged, 'premier-league', 'eng.1');
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].homeTeamName, 'Liverpool');
  assert.equal(parsed[1].homeTeamName, 'Arsenal');
  assert.equal(parsed[0].probabilities.home + parsed[0].probabilities.draw + parsed[0].probabilities.away, 100);
});

test('HD image picker selects largest RSS width, upgrades BBC/ESPN thumbnails, and rejects <200px pixels', () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
  <rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/">
    <channel>
      <item>
        <title>Haaland double fires Man City past rivals</title>
        <link>https://www.theguardian.com/football/2026/man-city-haaland</link>
        <pubDate>Thu, 17 Dec 2026 20:00:00 GMT</pubDate>
        <description>Erling Haaland scored twice for Manchester City.</description>
        <media:content width="140" url="https://i.guim.co.uk/img/media/tiny140.jpg?width=140" />
        <media:content width="460" url="https://i.guim.co.uk/img/media/med460.jpg?width=460" />
        <media:content width="1000" url="https://i.guim.co.uk/img/media/hd1000.jpg?width=1000" />
      </item>
    </channel>
  </rss>`;

  const items = parseRssXmlToRawItems(xml, {
    url: 'https://www.theguardian.com/football/rss',
    sourceName: 'The Guardian',
    sourceLang: 'en',
    sourceTier: 9,
  });

  assert.equal(items.length, 1);
  assert.equal(
    items[0].thumbnail,
    'https://i.guim.co.uk/img/media/hd1000.jpg?width=1000'
  );

  // BBC 240/320/480 -> 976 upgrade
  assert.equal(
    upgradeThumbnailResolution('https://ichef.bbci.co.uk/ace/standard/240/cpsprodpb/abc.jpg'),
    'https://ichef.bbci.co.uk/ace/standard/976/cpsprodpb/abc.jpg'
  );
  assert.equal(
    upgradeThumbnailResolution('https://ichef.bbci.co.uk/news/320/cpsprodpb/xyz.jpg'),
    'https://ichef.bbci.co.uk/news/976/cpsprodpb/xyz.jpg'
  );

  // ESPN combiner thumbnail -> w=960 upgrade
  const espnHd = upgradeThumbnailResolution(
    'https://a.espncdn.com/combiner/i?img=/photo/2026/1217/r123.jpg&w=300&h=200'
  );
  assert.ok(espnHd?.includes('w=960'));
  assert.ok(!espnHd?.includes('h=200'));

  // Reject tiny <200px icons & tracking pixels
  assert.equal(
    upgradeThumbnailResolution('https://example.com/pixel.gif', 1),
    undefined
  );
  assert.equal(
    pickLargestMediaCandidate([
      { url: 'https://example.com/icon-120.png', width: 120 },
      { url: 'https://example.com/tracking/1x1.png', width: 0 },
    ]),
    undefined
  );
});

test('title-first club matching prevents Arsenal/Barcelona hijacking and respects earliest position & roundup guard', () => {
  // Bug #2a: Haaland / Man City headline with Arsenal in description MUST match man-city, NEVER arsenal!
  const cityIds = detectClubIdsFromTitleAndSummary(
    'Haaland double lifts Man City in thriller',
    'The result puts pressure on Arsenal at the top of the Premier League table.'
  );
  assert.deepEqual(cityIds, ['man-city']);
  assert.equal(
    detectPrimaryClub('Haaland double lifts Man City in thriller', 'Arsenal chase the title.'),
    'man-city'
  );

  // Earliest position in title wins (NOT catalog array order where Arsenal precedes Man City)
  assert.deepEqual(
    detectClubIdsFromTitleAndSummary('Manchester City defeat Arsenal 2-1 at Etihad'),
    ['man-city', 'arsenal']
  );
  assert.deepEqual(
    detectClubIdsFromTitleAndSummary('Arsenal defeat Manchester City 2-1 at Emirates'),
    ['arsenal', 'man-city']
  );

  // Bug #2b: Multi-match European roundup mentioning Barcelona in description MUST NOT attach FC Barcelona badge!
  assert.equal(isRoundupHeadline('European football: Leverkusen edge thriller in Bundesliga'), true);
  assert.equal(isRoundupHeadline('Piłka nożna w Europie: emocje w Niemczech i Hiszpanii'), true);
  assert.deepEqual(
    detectClubIdsFromTitleAndSummary(
      'European football: Leverkusen edge thriller in Bundesliga',
      'Elsewhere FC Barcelona and Real Madrid prepare for weekend action.'
    ),
    []
  );

  // Verify end-to-end mapping sets clubIds=[] and leagueId='ucl' for European roundup
  const { articles } = mapRawRssToNewsAndTransfers([
    {
      title: 'European football: Leverkusen edge thriller',
      link: 'https://www.theguardian.com/football/2026/european-roundup',
      pubDate: new Date().toISOString(),
      description: 'FC Barcelona also won late in La Liga.',
      sourceName: 'The Guardian',
      sourceLang: 'en',
      sourceTier: 9,
    },
  ]);
  assert.equal(articles.length, 1);
  assert.deepEqual(articles[0].clubIds, []);
  assert.equal(articles[0].leagueId, 'ucl');
  // Bug #3: Club-less headline MUST NOT invent a fake club from body text (Crystal Palace / Lech Poznań bug)
  assert.equal(
    detectPrimaryClub(
      'Klub rozwiązał kontrakt z Polakiem. Sam bardzo chciał zostać',
      'Wcześniej polski obrońca występował w Lechu Poznań, a interesowało się nim Crystal Palace.'
    ),
    undefined
  );
  assert.deepEqual(
    detectClubIdsFromTitleAndSummary(
      'Klub rozwiązał kontrakt z Polakiem. Sam bardzo chciał zostać',
      'Wcześniej polski obrońca występował w Lechu Poznań, a interesowało się nim Crystal Palace.'
    ),
    []
  );

  // Bug #4: Women's football RSS items MUST be dropped strictly by URL, category, or title/description
  const womensDropped = mapRawRssToNewsAndTransfers([
    {
      title: 'Arsenal beat Charlton in Women\'s FA Cup quarter-final',
      link: 'https://www.bbc.com/sport/football/womens/articles/arsenal-charlton',
      pubDate: new Date().toISOString(),
      description: 'Renee Slegers praises Arsenal Women after WSL and cup run.',
      sourceName: 'BBC Sport',
      sourceLang: 'en',
      sourceTier: 10,
      categories: ['Women\'s Football', 'WSL'],
    },
    {
      title: 'Klub rozwiązał kontrakt z Polakiem. Sam bardzo chciał zostać',
      link: 'https://www.meczyki.pl/newsy/pilka-nozna/polak-kontrakt/1',
      pubDate: new Date().toISOString(),
      description: 'Piłkarz wcześniej grał w Lechu Poznań i był łączony z Crystal Palace.',
      sourceName: 'Meczyki.pl',
      sourceLang: 'pl',
      sourceTier: 10,
    },
  ]);
  assert.equal(womensDropped.articles.length, 1);
  assert.equal(womensDropped.articles[0].clubIds.length, 0);
  assert.equal(womensDropped.transfers.length, 0);
});

test('European league RSS sources are configured, cache key bumped to v8, and anti-flood balancer caps consecutive & top-window share', () => {
  assert.equal(DIRECT_CACHE_KEY, 'velogoal_feeds_v8');
  const urls = RSS_FEED_SOURCES.map((s) => s.url);
  assert.ok(urls.includes('https://www.football-espana.net/feed/'));
  assert.ok(urls.includes('https://www.getfootballnewsgermany.com/feed/'));
  assert.ok(urls.includes('https://football-italia.net/feed/'));

  // Simulate 10 Guardian articles followed by 10 diverse European articles
  const now = Date.now();
  const raw: RawRssItem[] = [
    ...Array.from({ length: 10 }, (_, idx) => ({
      title: `Guardian Premier League story ${idx + 1} about Arsenal match`,
      link: `https://www.theguardian.com/football/story-${idx + 1}`,
      pubDate: new Date(now - idx * 60_000).toISOString(),
      description: `Detailed Arsenal football coverage number ${idx + 1}.`,
      thumbnail: `https://i.guim.co.uk/img/g-${idx + 1}.jpg?width=1000`,
      sourceName: 'The Guardian',
      sourceLang: 'en' as const,
      sourceTier: 9,
    })),
    ...[
      { src: 'Football España', title: 'Barcelona extend Yamal contract ahead of El Clasico' },
      { src: 'GFNG Bundesliga', title: 'Bayer Leverkusen star Florian Wirtz shines in Bundesliga' },
      { src: 'Football Italia', title: 'Inter Milan lead Serie A race after Napoli clash' },
      { src: 'BBC Sport', title: 'Liverpool boss Arne Slot praises Mohamed Salah form' },
      { src: 'ESPN FC', title: 'Real Madrid prepare Champions League lineup with Mbappe' },
      { src: 'Meczyki.pl', title: 'Lech Poznań wygrywa hit kolejki w Ekstraklasie' },
      { src: 'Football España', title: 'Real Madrid eye defensive reinforcement in La Liga' },
      { src: 'GFNG Bundesliga', title: 'Bayern Munich striker Harry Kane breaks scoring mark' },
      { src: 'Football Italia', title: 'AC Milan midfielder Pulisic decisive at San Siro' },
      { src: 'Sky Sports', title: 'Chelsea playmaker Cole Palmer leads Premier League stats' },
    ].map((item, idx) => ({
      title: item.title,
      link: `https://example.com/diverse-${idx + 1}`,
      pubDate: new Date(now - (20 + idx) * 60_000).toISOString(),
      description: `${item.title} full report.`,
      thumbnail: `https://example.com/img-${idx + 1}.jpg`,
      sourceName: item.src,
      sourceLang: (item.src === 'Meczyki.pl' ? 'pl' : 'en') as 'pl' | 'en',
      sourceTier: 8,
    })),
  ];

  const { articles } = mapRawRssToNewsAndTransfers(raw);
  const top15 = articles.slice(0, 15);

  // Max 2 consecutive from same source across top 15
  for (let i = 2; i < top15.length; i += 1) {
    assert.ok(
      !(
        top15[i].sourceName === top15[i - 1].sourceName &&
        top15[i].sourceName === top15[i - 2].sourceName
      ),
      `Found 3 consecutive articles from ${top15[i].sourceName} at index ${i}`
    );
  }

  // No source exceeds 35% of top 15 visible cards (<= 5 of 15)
  const guardianCount = top15.filter((a) => a.sourceName === 'The Guardian').length;
  assert.ok(
    guardianCount <= Math.floor(15 * 0.35),
    `Guardian took ${guardianCount}/15 cards, exceeding 35% cap`
  );

  // Also verify balanceArticlesBySource preserves all items without dropping any
  const balanced = balanceArticlesBySource(articles);
  assert.equal(balanced.length, articles.length);
});

test('RSS_FEED_SOURCES includes all 17 expanded Polish & International football sources with 5000ms timeout and Opta OPTA badge', () => {
  assert.equal(RSS_FETCH_TIMEOUT_MS, 5000);
  const urls = new Set(RSS_FEED_SOURCES.map((s) => s.url));
  const expectedUrls = [
    'https://transfery.info/rss',
    'https://www.meczyki.pl/rss',
    'https://weszlo.com/feed/',
    'https://goal.pl/feed/',
    'https://sport.tvp.pl/rss/pilka-nozna',
    'https://www.teamtalk.com/feed',
    'https://talksport.com/football/feed/',
    'https://www.skysports.com/rss/12040',
    'https://feeds.bbci.co.uk/sport/football/rss.xml',
    'https://www.espn.com/espn/rss/soccer/news',
    'https://theanalyst.com/feed/',
    'https://www.football-espana.net/feed/',
    'https://www.getfootballnewsgermany.com/feed/',
    'https://football-italia.net/feed/',
    'https://www.getfootballnewsfrance.com/feed/',
    'https://e00-marca.uecdn.es/rss/en/football/international-football.xml',
    'https://www.theguardian.com/football/rss',
  ];

  for (const url of expectedUrls) {
    assert.ok(urls.has(url), `Missing RSS feed URL: ${url}`);
  }
  assert.equal(RSS_FEED_SOURCES.length, 17);

  const optaConfig = RSS_FEED_SOURCES.find((s) => s.url === 'https://theanalyst.com/feed/');
  assert.ok(optaConfig);
  assert.equal(optaConfig.sourceBadge, 'OPTA');

  const { articles } = mapRawRssToNewsAndTransfers([
    {
      title: 'Opta xG breakdown: Arsenal lead Premier League title race',
      link: 'https://theanalyst.com/2026/12/arsenal-premier-league-xg',
      pubDate: new Date().toISOString(),
      description: 'Opta Analyst expected goals breakdown for Arsenal in Premier League.',
      sourceName: 'Opta Analyst',
      sourceLang: 'en',
      sourceTier: 9,
      sourceBadge: 'OPTA',
      footballFilterOnly: true,
    },
  ]);

  assert.equal(articles.length, 1);
  assert.equal(articles[0].sourceBadge, 'OPTA');
});



