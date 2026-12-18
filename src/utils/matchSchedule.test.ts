import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEspnDateWindow,
  buildSevenDayCalendar,
  filterMatchesBySchedule,
  formatLiveCountdown,
  formatPolandKickoff,
  isMarqueeMatch,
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
    kickoffIso: overrides.kickoffIso ?? '2026-12-19T17:30:00Z',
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

test('buildEspnDateWindow produces 5-day Yesterday..+3 range in Poland timezone', () => {
  // 2026-12-18 12:00 UTC = 2026-12-18 13:00 CET
  const now = new Date('2026-12-18T12:00:00Z');
  const win = buildEspnDateWindow(now);
  assert.equal(win.rangeParam, '20261217-20261221');
  assert.deepEqual(win.dayParams, [
    '20261217',
    '20261218',
    '20261219',
    '20261220',
    '20261221',
  ]);
  assert.equal(toPolandDateKey('2026-12-18T23:30:00Z'), '2026-12-19');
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
