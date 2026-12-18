import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeTitleOverlap,
  containsNonFootballKeyword,
  DIRECT_CACHE_TTL_MS,
  ESPN_SCOREBOARD_ENDPOINTS,
  isStrictFootballItem,
  isTransferStory,
  mapRawRssToNewsAndTransfers,
  MATCHES_CACHE_TTL_MS,
  normalizeArticleUrl,
  parseEspnScoreboard,
  parseEspnStandings,
  parseRssXmlToRawItems,
  readDirectFeedsCache,
  readMatchesCache,
  readStandingsCache,
  selectTopStories,
  STANDINGS_CACHE_TTL_MS,
  writeDirectFeedsCache,
  writeMatchesCache,
  writeStandingsCache,
  type DirectFeedBundle,
  type RawRssItem,
} from './directFeeds.ts';

test('isTransferStory detects English and Polish transfer keywords', () => {
  assert.equal(isTransferStory('Arsenal prepare £60m bid for striker', ''), true);
  assert.equal(isTransferStory('Here We Go! Player signs 5-year deal', ''), true);
  assert.equal(isTransferStory('Lech Poznań przedłuży kontrakt z liderem', ''), true);
  assert.equal(isTransferStory('Wypożyczenie młodego napastnika do Ekstraklasy', ''), true);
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
      sourceName: idx % 2 === 0 ? 'BBC Sport' : 'Transfery.info',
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
          leagueId: 'premier-league',
          homeClubId: 'arsenal',
          awayClubId: 'chelsea',
          kickoff: { pl: 'sob., 19.12, 16:00', en: 'Sat, 19 Dec, 16:00' },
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
      ],
      sources: [],
      fetchedAt: new Date(now).toISOString(),
    },
    mockStorage
  );
  assert.ok(readMatchesCache(mockStorage, now + 5 * 60 * 1000));
  assert.equal(
    readMatchesCache(mockStorage, now + MATCHES_CACHE_TTL_MS + 1000),
    null
  );
});
