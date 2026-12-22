import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEspnDateWindow,
  buildSevenDayCalendar,
  filterMatchesBySchedule,
  filterMatchesToSevenDayWindow,
  formatBroadcastKickoffPill,
  formatLiveCountdown,
  formatPolandKickoff,
  getMatchPolandDateKey,
  getSevenDayWindow,
  groupMatchesByLeague,
  isMarqueeMatch,
  pickDefaultCalendarDateKey,
  toPolandDateKey,
} from './matchSchedule';
import type { MatchPick } from '../types/portal';

function makeStubPick(overrides: Partial<MatchPick> = {}): MatchPick {
  return {
    id: overrides.id ?? 'espn-1',
    leagueId: overrides.leagueId ?? 'premier-league',
    homeClubId: 'arsenal',
    awayClubId: 'liverpool',
    homeTeamName: overrides.homeTeamName ?? 'Arsenal',
    awayTeamName: overrides.awayTeamName ?? 'Liverpool',
    kickoff: { pl: 'sob., 19.12, 18:30', en: 'Sat, 19 Dec, 18:30' },
    kickoffIso:
      overrides.kickoffIso ??
      `${overrides.dateKey ?? '2026-12-19'}T17:30:00Z`,
    dateKey: overrides.dateKey ?? '2026-12-19',
    matchState: overrides.matchState ?? 'pre',
    isMarquee: overrides.isMarquee ?? true,
    homeForm: ['W', 'W', 'D', 'W', 'W'],
    awayForm: ['W', 'W', 'W', 'L', 'W'],
    probabilities: { home: 44, draw: 26, away: 30 },
    odds: { home: '2.18', draw: '3.69', away: '3.20', over25: '1.85' },
    keyStats: { pl: ['Bilans: 10-4-1'], en: ['Records: 10-4-1'] },
    recommendedPick: { pl: 'Arsenal', en: 'Arsenal' },
    confidence: 4,
    rationale: { pl: 'Test', en: 'Test' },
    isTopPick: false,
    ...overrides,
  };
}

test('buildEspnDateWindow and getSevenDayWindow produce exact 7-day Yesterday..+5 range in Europe/Warsaw', () => {
  // 2026-12-20 12:00 UTC = 2026-12-20 13:00 CET
  const now = new Date('2026-12-20T12:00:00Z');
  const win = buildEspnDateWindow(now);
  assert.equal(win.rangeParam, '20261219-20261225');
  assert.deepEqual(win.dayParams, [
    '20261219',
    '20261220',
    '20261221',
    '20261222',
    '20261223',
    '20261224',
    '20261225',
  ]);
  const seven = getSevenDayWindow(now);
  assert.equal(seven.todayKey, '2026-12-20');
  assert.equal(seven.dateKeys.length, 7);
  // 23:30 UTC in December is 00:30 next day in Europe/Warsaw
  assert.equal(toPolandDateKey('2026-12-18T23:30:00Z'), '2026-12-19');
});

test('filterMatchesToSevenDayWindow drops out-of-window UEFA/stale matches, fixes Warsaw dateKey, and dedupes by event.id', () => {
  const now = new Date('2026-12-20T12:00:00Z'); // Window: 2026-12-19 .. 2026-12-25
  const picks: MatchPick[] = [
    // Valid match on Sunday Dec 20
    makeStubPick({
      id: 'espn-pl-1',
      matchExternalId: 'ev-101',
      kickoffIso: '2026-12-20T16:30:00Z',
      dateKey: '2026-12-20',
    }),
    // Duplicate event.id — must be dropped
    makeStubPick({
      id: 'espn-pl-1-dup',
      matchExternalId: 'ev-101',
      kickoffIso: '2026-12-20T16:30:00Z',
      dateKey: '2026-12-20',
    }),
    // Late UTC kickoff on Dec 20 23:15Z -> Dec 21 00:15 CET in Poland!
    makeStubPick({
      id: 'espn-es-late',
      matchExternalId: 'ev-102',
      kickoffIso: '2026-12-20T23:15:00Z',
      dateKey: '2026-12-20', // stale UTC dateKey must be corrected
    }),
    // Stale Conference League match from Dec 17 (outside -1..+5 window) — MUST BE DROPPED
    makeStubPick({
      id: 'espn-uecl-stale',
      matchExternalId: 'ev-999',
      leagueId: 'conference-league',
      kickoffIso: '2026-12-17T20:00:00Z',
      dateKey: '2026-12-17',
    }),
    // Far-future match on Dec 28 (outside +5 window) — MUST BE DROPPED
    makeStubPick({
      id: 'espn-future',
      matchExternalId: 'ev-1000',
      kickoffIso: '2026-12-28T15:00:00Z',
      dateKey: '2026-12-28',
    }),
  ];

  const filtered = filterMatchesToSevenDayWindow(picks, now);
  assert.equal(filtered.length, 2);
  assert.equal(filtered[0].matchExternalId, 'ev-101');
  assert.equal(filtered[0].dateKey, '2026-12-20');
  assert.equal(filtered[1].matchExternalId, 'ev-102');
  assert.equal(filtered[1].dateKey, '2026-12-21');
  assert.equal(getMatchPolandDateKey(filtered[1]), '2026-12-21');
});

test('pickDefaultCalendarDateKey selects Today if Today has matches, else closest day with matches', () => {
  const now = new Date('2026-12-20T12:00:00Z'); // Today = 2026-12-20
  const calWithToday = buildSevenDayCalendar(
    [
      makeStubPick({ id: 'm-sat', kickoffIso: '2026-12-19T15:00:00Z', dateKey: '2026-12-19' }),
      makeStubPick({ id: 'm-sun', kickoffIso: '2026-12-20T15:00:00Z', dateKey: '2026-12-20' }),
    ],
    'pl',
    now
  );
  assert.equal(pickDefaultCalendarDateKey(calWithToday), '2026-12-20');

  // When Today has 0 matches, tie between Yesterday (-1) and Tomorrow (+1) prefers upcoming Tomorrow
  const calNoTodayTie = buildSevenDayCalendar(
    [
      makeStubPick({ id: 'm-sat', kickoffIso: '2026-12-19T15:00:00Z', dateKey: '2026-12-19' }),
      makeStubPick({ id: 'm-mon', kickoffIso: '2026-12-21T15:00:00Z', dateKey: '2026-12-21' }),
    ],
    'pl',
    now
  );
  assert.equal(pickDefaultCalendarDateKey(calNoTodayTie), '2026-12-21');

  // When only Yesterday has matches, selects Yesterday
  const calOnlyYesterday = buildSevenDayCalendar(
    [makeStubPick({ id: 'm-sat', kickoffIso: '2026-12-19T15:00:00Z', dateKey: '2026-12-19' })],
    'pl',
    now
  );
  assert.equal(pickDefaultCalendarDateKey(calOnlyYesterday), '2026-12-19');
});

test('buildSevenDayCalendar renders 7 consecutive days with Polish labels and match counts', () => {
  const now = new Date('2026-12-18T12:00:00Z'); // Friday Dec 18
  const matches: MatchPick[] = [
    makeStubPick({ id: 'm1', dateKey: '2026-12-17' }),
    makeStubPick({ id: 'm2', dateKey: '2026-12-19' }),
    makeStubPick({ id: 'm3', dateKey: '2026-12-19' }),
  ];

  const calPl = buildSevenDayCalendar(matches, 'pl', now);
  assert.equal(calPl.length, 7);
  assert.equal(calPl[0].dateKey, '2026-12-17');
  assert.equal(calPl[0].weekdayLabel, 'Czw');
  assert.equal(calPl[0].isYesterday, true);
  assert.equal(calPl[0].matchCount, 1);

  assert.equal(calPl[1].dateKey, '2026-12-18');
  assert.equal(calPl[1].weekdayLabel, 'Pt');
  assert.equal(calPl[1].isToday, true);
  assert.equal(calPl[1].matchCount, 0);

  assert.equal(calPl[2].dateKey, '2026-12-19');
  assert.equal(calPl[2].weekdayLabel, 'Sob');
  assert.equal(calPl[2].dayNumber, 19);
  assert.equal(calPl[2].matchCount, 2);

  const calEn = buildSevenDayCalendar(matches, 'en', now);
  assert.equal(calEn[2].weekdayLabel, 'Sat');
});

test('formatLiveCountdown renders PL/EN countdowns and pulsing live coral state', () => {
  const nowMs = Date.parse('2026-12-19T14:00:00Z');

  // 2h 14m from now
  const target2h14 = new Date(nowMs + (2 * 60 + 14) * 60_000).toISOString();
  const pl2h = formatLiveCountdown(target2h14, 'pre', undefined, 'pl', nowMs);
  assert.equal(pl2h.mode, 'upcoming');
  assert.equal(pl2h.label, 'Za 2 godz. 14 min');

  const en2h = formatLiveCountdown(target2h14, 'pre', undefined, 'en', nowMs);
  assert.equal(en2h.label, 'In 2h 14m');

  // In-progress live minute
  const livePl = formatLiveCountdown(target2h14, 'in', "64'", 'pl', nowMs);
  assert.equal(livePl.mode, 'live');
  assert.equal(livePl.label, "NA ŻYWO • 64'");

  const liveEn = formatLiveCountdown(target2h14, 'in', "64'", 'en', nowMs);
  assert.equal(liveEn.label, "LIVE • 64'");

  // Finished
  const postPl = formatLiveCountdown(target2h14, 'post', undefined, 'pl', nowMs);
  assert.equal(postPl.mode, 'finished');
  assert.equal(postPl.label, 'KONIEC');
});

test('formatPolandKickoff converts UTC kickoff cleanly into CET/CEST', () => {
  const res = formatPolandKickoff('2026-12-19T17:30:00Z', 'pre');
  // 17:30 UTC in December is 18:30 CET in Warsaw
  assert.ok(res.pl.includes('18:30'), `Expected 18:30 CET in "${res.pl}"`);
  assert.ok(res.en.includes('18:30'), `Expected 18:30 CET in "${res.en}"`);
});

test('isMarqueeMatch and filterMatchesBySchedule filter days and big matches cleanly', () => {
  assert.equal(isMarqueeMatch('Arsenal', 'Liverpool', 'premier-league'), true);
  assert.equal(isMarqueeMatch('NEC Nijmegen', 'PEC Zwolle', 'eredivisie'), false);
  assert.equal(isMarqueeMatch('Real Madrid', 'Getafe', 'la-liga'), true);

  const list: MatchPick[] = [
    makeStubPick({
      id: 'big-sat',
      dateKey: '2026-12-19',
      homeTeamName: 'Arsenal',
      awayTeamName: 'Liverpool',
      leagueId: 'premier-league',
      isMarquee: true,
    }),
    makeStubPick({
      id: 'small-sat',
      dateKey: '2026-12-19',
      homeTeamName: 'NEC Nijmegen',
      awayTeamName: 'PEC Zwolle',
      leagueId: 'eredivisie',
      isMarquee: false,
    }),
    makeStubPick({
      id: 'big-sun',
      dateKey: '2026-12-20',
      homeTeamName: 'Inter Milan',
      awayTeamName: 'Juventus',
      leagueId: 'serie-a',
      isMarquee: true,
    }),
  ];

  assert.equal(filterMatchesBySchedule(list, '2026-12-19', false).length, 2);
  assert.equal(filterMatchesBySchedule(list, '2026-12-19', true).length, 1);
  assert.equal(filterMatchesBySchedule(list, 'all', true).length, 2);
  assert.equal(filterMatchesBySchedule(list, 'all', false, 'serie-a').length, 1);
});

test('groupMatchesByLeague floats live competitions first and preserves flagship & intra-league order', () => {
  const list: MatchPick[] = [
    makeStubPick({ id: 'ek-1', leagueId: 'ekstraklasa', matchState: 'pre' }),
    makeStubPick({ id: 'pl-1', leagueId: 'premier-league', matchState: 'pre' }),
    makeStubPick({ id: 'sa-live', leagueId: 'serie-a', matchState: 'in', liveClock: "67'" }),
    makeStubPick({ id: 'pl-2', leagueId: 'premier-league', matchState: 'pre' }),
    makeStubPick({ id: 'ucl-1', leagueId: 'ucl', matchState: 'pre' }),
  ];

  const groups = groupMatchesByLeague(list);
  assert.deepEqual(
    groups.map((g) => g.leagueId),
    ['serie-a', 'ucl', 'premier-league', 'ekstraklasa']
  );
  assert.equal(groups[0].liveCount, 1);
  assert.deepEqual(
    groups[2].picks.map((p) => p.id),
    ['pl-1', 'pl-2']
  );
});

test('formatBroadcastKickoffPill extracts 24h Warsaw time and Today/Tomorrow labels', () => {
  const nowMs = Date.parse('2026-12-19T12:00:00Z');
  const todayPl = formatBroadcastKickoffPill('2026-12-19T19:45:00Z', '', 'pl', nowMs);
  assert.equal(todayPl.timeLabel, '20:45');
  assert.equal(todayPl.dayLabel, 'Dziś');

  const tomorrowEn = formatBroadcastKickoffPill('2026-12-20T16:30:00Z', '', 'en', nowMs);
  assert.equal(tomorrowEn.timeLabel, '17:30');
  assert.equal(tomorrowEn.dayLabel, 'Tomorrow');
});

