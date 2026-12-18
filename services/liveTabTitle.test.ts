import assert from 'node:assert/strict';
import test from 'node:test';
import type { MatchPick } from '../src/types/portal';
import { CLUBS_BY_ID } from '../src/data/catalog';
import { getBrandDocumentTitle, getBrandName } from '../config/brand';
import {
  buildLiveTabTitle,
  formatMatchLiveScore,
  formatTeamTabCode,
  selectPriorityLiveMatch,
} from './liveTabTitle';

function makeMatch(overrides: Partial<MatchPick>): MatchPick {
  return {
    id: overrides.id ?? 'match-1',
    leagueId: overrides.leagueId ?? 'bundesliga',
    homeClubId: overrides.homeClubId ?? 'bayern',
    awayClubId: overrides.awayClubId ?? 'dortmund',
    homeTeamName: overrides.homeTeamName,
    awayTeamName: overrides.awayTeamName,
    kickoff: { pl: 'Dziś, 20:30', en: 'Today, 20:30' },
    kickoffIso: overrides.kickoffIso ?? '2026-12-18T19:30:00Z',
    matchState: overrides.matchState ?? 'pre',
    homeScore: overrides.homeScore,
    awayScore: overrides.awayScore,
    homeForm: ['W', 'W', 'D', 'W', 'W'],
    awayForm: ['W', 'L', 'W', 'D', 'W'],
    homeRecord: '10-2-1',
    awayRecord: '8-3-2',
    probabilities: { home: 58, draw: 22, away: 20 },
    odds: { home: '1.65', draw: '4.10', away: '4.80', over25: '1.60' },
    confidence: 4,
    recommendedPick: { pl: 'Powyżej 2.5 gola', en: 'Over 2.5 Goals' },
    rationale: { pl: 'Wysokie tempo gry', en: 'High tempo fixture' },
    keyStats: { pl: ['xG 2.1'], en: ['xG 2.1'] },
    isTopPick: false,
    ...overrides,
  };
}

test('buildLiveTabTitle restores default brand title from config/brand.ts when no match is live', () => {
  const picks = [
    makeMatch({ id: 'pre-1', matchState: 'pre' }),
    makeMatch({ id: 'post-1', matchState: 'post', homeScore: '3', awayScore: '1' }),
  ];

  const plResult = buildLiveTabTitle(picks, ['bayern'], 'pl', CLUBS_BY_ID);
  assert.equal(plResult.liveMatch, null);
  assert.equal(plResult.title, getBrandDocumentTitle('pl'));

  const enResult = buildLiveTabTitle(picks, ['bayern'], 'en', CLUBS_BY_ID);
  assert.equal(enResult.liveMatch, null);
  assert.equal(enResult.title, getBrandDocumentTitle('en'));
});

test('buildLiveTabTitle prioritizes live match involving user followed clubs and formats 🔴 BAY 2:1 BVB • Brand', () => {
  const uclMarquee = makeMatch({
    id: 'ucl-live',
    leagueId: 'ucl',
    homeClubId: 'real-madrid',
    awayClubId: 'man-city',
    matchState: 'in',
    homeScore: '1',
    awayScore: '1',
  });
  const followedBundesliga = makeMatch({
    id: 'bayern-live',
    leagueId: 'bundesliga',
    homeClubId: 'bayern',
    awayClubId: 'dortmund',
    matchState: 'in',
    homeScore: '2',
    awayScore: '1',
  });

  const plRes = buildLiveTabTitle(
    [uclMarquee, followedBundesliga],
    ['bayern'],
    'pl',
    CLUBS_BY_ID
  );
  assert.equal(plRes.liveMatch?.id, 'bayern-live');
  assert.equal(plRes.title, `🔴 BAY 2:1 BVB • ${getBrandName('pl')}`);

  const enRes = buildLiveTabTitle(
    [uclMarquee, followedBundesliga],
    ['bayern'],
    'en',
    CLUBS_BY_ID
  );
  assert.equal(enRes.title, `🔴 BAY 2:1 BVB • ${getBrandName('en')}`);
});

test('selectPriorityLiveMatch falls back to biggest active marquee match when no followed club is live', () => {
  const smallMatch = makeMatch({
    id: 'eredivisie-live',
    leagueId: 'eredivisie',
    homeClubId: 'ext-utrecht',
    awayClubId: 'ext-heerenveen',
    homeTeamName: 'FC Utrecht',
    awayTeamName: 'SC Heerenveen',
    matchState: 'in',
    homeScore: '0',
    awayScore: '0',
  });
  const bigMatch = makeMatch({
    id: 'ucl-live',
    leagueId: 'ucl',
    homeClubId: 'arsenal',
    awayClubId: 'psg',
    matchState: 'in',
    homeScore: '3',
    awayScore: '2',
  });

  const chosen = selectPriorityLiveMatch(
    [smallMatch, bigMatch],
    ['lech-poznan'],
    CLUBS_BY_ID
  );
  assert.equal(chosen?.id, 'ucl-live');

  const formatted = buildLiveTabTitle(
    [smallMatch, bigMatch],
    ['lech-poznan'],
    'pl',
    CLUBS_BY_ID
  );
  assert.equal(formatted.title, `🔴 ARS 3:2 PSG • ${getBrandName('pl')}`);
});

test('formatTeamTabCode & formatMatchLiveScore handle external clubs and varied ESPN scores cleanly', () => {
  assert.equal(formatTeamTabCode('ext-1', 'FC Bayern München', CLUBS_BY_ID), 'BAY');
  assert.equal(formatTeamTabCode('ext-2', 'Borussia Dortmund', CLUBS_BY_ID), 'BVB');
  assert.equal(formatTeamTabCode('ext-3', 'Real Sociedad', CLUBS_BY_ID), 'SOC');
  assert.equal(formatTeamTabCode('ext-4', 'FC Utrecht', CLUBS_BY_ID), 'UTR');

  assert.equal(formatMatchLiveScore('2', '1'), '2:1');
  assert.equal(formatMatchLiveScore('3', '0'), '3:0');
  assert.equal(formatMatchLiveScore(undefined, undefined), '0:0');
});
