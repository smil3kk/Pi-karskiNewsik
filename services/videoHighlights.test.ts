import test from 'node:test';
import assert from 'node:assert/strict';
import type { MatchPick } from '../src/types/portal';
import {
  buildGoalSiteMatchUrl,
  buildYouTubeEmbedUrl,
  buildYouTubeSearchFallbackUrl,
  DEFAULT_OFFICIAL_YOUTUBE_CHANNELS,
  extractYouTubeChannelId,
  findHighlightForMatch,
  formatVideoDuration,
  isFootballHighlightTitle,
  matchVideoToFixture,
  parseEspnVideosArray,
  parseYouTubeAtomXml,
  readCustomGoalSiteUrl,
  readVideoHighlightsCache,
  sanitizeHttpUrl,
  VIDEO_HIGHLIGHTS_CACHE_TTL_MS,
  writeCustomGoalSiteUrl,
  writeVideoHighlightsCache,
} from './videoHighlights';

const SAMPLE_ATOM_XML = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/" xmlns="http://www.w3.org/2005/Atom">
  <entry>
    <id>yt:video:dQw4w9WgXcQ</id>
    <yt:videoId>dQw4w9WgXcQ</yt:videoId>
    <title>No Christmas Gifts! | UNION BERLIN - HOFFENHEIM | Highlights | Matchday 15</title>
    <author><name>Bundesliga</name></author>
    <published>2026-12-20T18:30:00+00:00</published>
    <media:group>
      <media:thumbnail url="https://i2.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg" width="480" height="360"/>
    </media:group>
  </entry>
  <entry>
    <id>yt:video:abc123DEF45</id>
    <yt:videoId>abc123DEF45</yt:videoId>
    <title>Manager Press Conference Preview Before Weekend</title>
    <author><name>Bundesliga</name></author>
    <published>2026-12-20T15:00:00+00:00</published>
  </entry>
  <entry>
    <id>yt:video:xyz987UVW12</id>
    <yt:videoId>xyz987UVW12</yt:videoId>
    <title>JUVE MEAN BUSINESS | ROMA-JUVENTUS CINEMATIC HIGHLIGHTS | Serie A</title>
    <author><name>Serie A</name></author>
    <published>2026-12-20T22:15:00+00:00</published>
  </entry>
</feed>`;

function makeMockPick(overrides: Partial<MatchPick>): MatchPick {
  return {
    id: 'espn-1',
    matchExternalId: '401800001',
    leagueId: 'bundesliga',
    homeClubId: 'union-berlin',
    awayClubId: 'hoffenheim',
    homeTeamName: '1. FC Union Berlin',
    awayTeamName: 'TSG Hoffenheim',
    matchState: 'post',
    homeScore: '2',
    awayScore: '1',
    kickoff: { pl: 'Koniec', en: 'FT' },
    homeForm: ['W', 'D', 'L', 'W', 'W'],
    awayForm: ['L', 'W', 'D', 'L', 'W'],
    probabilities: { home: 44, draw: 27, away: 29 },
    odds: { home: '2.20', draw: '3.40', away: '3.10', over25: '1.85' },
    keyStats: { pl: [], en: [] },
    recommendedPick: { pl: '', en: '' },
    confidence: 3,
    rationale: { pl: '', en: '' },
    isTopPick: false,
    ...overrides,
  };
}

test('parses official YouTube Atom XML, filters highlight/goal titles, and builds nocookie embed URLs', () => {
  const items = parseYouTubeAtomXml(SAMPLE_ATOM_XML, DEFAULT_OFFICIAL_YOUTUBE_CHANNELS[0]);
  assert.equal(items.length, 2);
  assert.equal(items[0].videoId, 'dQw4w9WgXcQ');
  assert.equal(
    items[0].embedUrl,
    'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0'
  );
  assert.equal(items[0].thumbnailUrl, 'https://i2.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');
  assert.equal(items[1].videoId, 'xyz987UVW12');
  assert.equal(isFootballHighlightTitle('Skrót meczu Legia - Lech | Wszystkie bramki'), true);
  assert.equal(isFootballHighlightTitle('Press conference preview ahead of Sunday'), false);
});

test('parses ESPN official videos array with HD MP4 and thumbnail matched 1:1 to event', () => {
  const espnVideos = parseEspnVideosArray(
    [
      {
        id: 50810334,
        headline: 'AS Roma vs Juventus — Match Highlights',
        duration: 185,
        originalPublishDate: '2026-12-20T22:00:00Z',
        thumbnail: 'https://espnmedia-cdn.akamaized.net/espn/media/thumb.jpg',
        links: {
          source: {
            HD: { href: 'https://espnmedia-cdn.akamaized.net/espn/media/clip.mp4' },
          },
          web: { href: 'https://www.espn.com/video/clip/_/id/50810334' },
        },
      },
    ],
    { matchId: 'espn-roma-juve', eventId: '701234', leagueId: 'serie-a' }
  );

  assert.equal(espnVideos.length, 1);
  assert.equal(espnVideos[0].source, 'espn');
  assert.equal(espnVideos[0].mp4Url, 'https://espnmedia-cdn.akamaized.net/espn/media/clip.mp4');
  assert.equal(espnVideos[0].matchedMatchId, 'espn-roma-juve');
  assert.equal(formatVideoDuration(espnVideos[0].durationSec), '3:05');
});

test('matches official YouTube highlights to finished fixtures by normalized club names', () => {
  const items = parseYouTubeAtomXml(SAMPLE_ATOM_XML, DEFAULT_OFFICIAL_YOUTUBE_CHANNELS[0]);
  const unionPick = makeMockPick({});
  const romaPick = makeMockPick({
    id: 'espn-roma-juve',
    leagueId: 'serie-a',
    homeClubId: 'roma',
    awayClubId: 'juventus',
    homeTeamName: 'AS Roma',
    awayTeamName: 'Juventus',
  });

  const m1 = matchVideoToFixture(items[0], [unionPick, romaPick]);
  const m2 = matchVideoToFixture(items[1], [unionPick, romaPick]);
  assert.equal(m1?.id, 'espn-1');
  assert.equal(m2?.id, 'espn-roma-juve');

  const found = findHighlightForMatch(romaPick, items);
  assert.equal(found?.videoId, 'xyz987UVW12');
});

test('blocks unsafe URL schemes and safely formats custom goal site & YouTube fallback links', () => {
  assert.equal(sanitizeHttpUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeHttpUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(sanitizeHttpUrl('hoofoot.com'), 'https://hoofoot.com/');
  assert.equal(buildYouTubeEmbedUrl('bad-id'), null);
  assert.equal(
    extractYouTubeChannelId('https://www.youtube.com/channel/UC6UL29enLNe4mqwTfAyeNuw'),
    'UC6UL29enLNe4mqwTfAyeNuw'
  );
  assert.equal(extractYouTubeChannelId('not-a-channel'), null);

  const searchUrl = buildYouTubeSearchFallbackUrl('Arsenal', 'Chelsea');
  assert.ok(searchUrl.startsWith('https://www.youtube.com/results?search_query='));
  assert.ok(searchUrl.includes('Arsenal'));
  assert.ok(searchUrl.includes('Chelsea'));

  const goalSiteUrl = buildGoalSiteMatchUrl('https://goals.example.com', 'Arsenal', 'Chelsea');
  assert.equal(goalSiteUrl, 'https://goals.example.com/?s=Arsenal+Chelsea');

  // goals.zone stays clean (search phrase copied to clipboard separately)
  const goalsZoneUrl = buildGoalSiteMatchUrl('https://goals.zone/', 'Arsenal', 'Chelsea', 'Bukayo Saka');
  assert.equal(goalsZoneUrl, 'https://goals.zone/');

  const templatedUrl = buildGoalSiteMatchUrl(
    'https://goals.example.com/search?q={query}',
    'Arsenal',
    'Chelsea',
    'Saka'
  );
  assert.equal(templatedUrl, 'https://goals.example.com/search?q=Saka');
});

test('30-min video highlights cache and custom goal site URL (defaulting to https://goals.zone/) persist cleanly in storage', () => {
  const storeMap = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => storeMap.get(k) ?? null,
    setItem: (k: string, v: string) => {
      storeMap.set(k, v);
    },
    removeItem: (k: string) => {
      storeMap.delete(k);
    },
  };

  // Fresh storage defaults cleanly to https://goals.zone/
  assert.equal(readCustomGoalSiteUrl(mockStorage), 'https://goals.zone/');

  const items = parseYouTubeAtomXml(SAMPLE_ATOM_XML, DEFAULT_OFFICIAL_YOUTUBE_CHANNELS[0]);
  writeVideoHighlightsCache('ch-key', items, mockStorage);
  assert.equal(readVideoHighlightsCache('ch-key', mockStorage, Date.now())?.length, 2);
  assert.equal(
    readVideoHighlightsCache('ch-key', mockStorage, Date.now() + VIDEO_HIGHLIGHTS_CACHE_TTL_MS + 1000),
    null
  );

  const saved = writeCustomGoalSiteUrl('https://mygoals.example.org', mockStorage);
  assert.equal(saved, 'https://mygoals.example.org/');
  assert.equal(readCustomGoalSiteUrl(mockStorage), 'https://mygoals.example.org/');

  // Explicit clear stays empty rather than silently snapping back
  assert.equal(writeCustomGoalSiteUrl('', mockStorage), '');
  assert.equal(readCustomGoalSiteUrl(mockStorage), '');

  const rejected = writeCustomGoalSiteUrl('javascript:alert(1)', mockStorage);
  assert.equal(rejected, '');
});

test('goals.zone smart auto-copy search phrase & toast helpers format scorer and match queries cleanly', async () => {
  const {
    buildGoalSiteSearchPhrase,
    DEFAULT_GOAL_SITE_URL,
    getGoalBridgeToastMessage,
    getGoalSiteDisplayHost,
    isGoalsZoneUrl,
  } = await import('./videoHighlights');

  assert.equal(DEFAULT_GOAL_SITE_URL, 'https://goals.zone/');
  assert.equal(isGoalsZoneUrl('https://goals.zone/'), true);
  assert.equal(isGoalsZoneUrl('https://www.goals.zone'), true);
  assert.equal(isGoalsZoneUrl('https://example.com'), false);

  assert.equal(getGoalSiteDisplayHost('https://goals.zone/'), 'goals.zone');
  assert.equal(getGoalSiteDisplayHost('https://www.myclips.pl/goals'), 'myclips.pl');

  // Specific goal event copies scorer name cleanly; match header copies Home Away
  assert.equal(
    buildGoalSiteSearchPhrase({
      homeTeamName: 'Arsenal',
      awayTeamName: 'Chelsea',
      scorerName: 'Bukayo Saka',
    }),
    'Bukayo Saka'
  );
  assert.equal(
    buildGoalSiteSearchPhrase({
      homeTeamName: 'Real Madrid',
      awayTeamName: 'FC Barcelona',
    }),
    'Real Madrid FC Barcelona'
  );

  assert.equal(
    getGoalBridgeToastMessage('pl', 'https://goals.zone/'),
    'Skopiowano nazwę — wklej w szukajkę na goals.zone!'
  );
});
