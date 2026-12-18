import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAppleGraphicFilename,
  buildInstantStudioCopy,
  buildReliabilitySegments,
  buildStudioAiCacheKey,
  extractMatchValuePosterData,
  formatStudioTikTokScript,
  getGraphicLayoutMetrics,
  pickHeadlineHighlightWord,
  readStudioAiCache,
  tokenizeHeadlineWithHighlight,
  writeStudioAiCache,
} from './appleGraphicGenerator';
import { CLUBS_BY_ID } from '../src/data/catalog';
import type { MatchMathAnalytics, MatchPick, StudioItem } from '../src/types/portal';

const SAMPLE_PICK: MatchPick = {
  id: 'match-bayern-bvb',
  leagueId: 'bundesliga',
  homeClubId: 'bayern',
  awayClubId: 'dortmund',
  homeTeamName: 'FC Bayern Munich',
  awayTeamName: 'Borussia Dortmund',
  kickoff: { pl: 'Sob 18:30', en: 'Sat 18:30' },
  homeForm: ['W', 'W', 'W', 'D', 'W'],
  awayForm: ['W', 'L', 'W', 'W', 'D'],
  probabilities: { home: 58, draw: 22, away: 20 },
  odds: { home: '1.62', draw: '4.10', away: '4.80', over25: '1.55' },
  keyStats: { pl: ['Bayern 8/10 Powyżej 2.5'], en: ['Bayern 8/10 Over 2.5'] },
  recommendedPick: { pl: 'Powyżej 2.5 goli', en: 'Over 2.5 Goals' },
  confidence: 4,
  rationale: {
    pl: 'Wysoka intensywność w Der Klassiker.',
    en: 'High attacking tempo in Der Klassiker.',
  },
  isTopPick: true,
};

const SAMPLE_ANALYTICS: MatchMathAnalytics = {
  matchId: SAMPLE_PICK.id,
  source: 'espn-deep',
  fetchedAt: '2026-12-18T10:00:00.000Z',
  homeForm: ['W', 'W', 'W', 'D', 'W'],
  awayForm: ['W', 'L', 'W', 'W', 'D'],
  teamStreaks: [
    {
      id: 'st-1',
      teamSide: 'home',
      teamName: 'FC Bayern',
      category: 'goals-over25',
      label: { pl: 'Powyżej 2.5 goli', en: 'Over 2.5 Goals' },
      hits: 8,
      total: 10,
      ratioText: '8/10',
      hitRatePct: 80,
      tone: 'mint',
    },
  ],
  h2hStreaks: [],
  h2hRecentMatches: [],
  playerProps: [],
  markets: [],
  bestValue: {
    id: 'mv-over25',
    marketType: 'over25',
    label: { pl: 'Powyżej 2.5 goli', en: 'Over 2.5 Goals' },
    hitRatePct: 80,
    odds: 1.55,
    oddsSource: 'espn',
    valueIndex: 1.24,
    edgePct: 24,
    sampleText: '8/10',
  },
  over25Odds: 1.55,
  under25Odds: 2.38,
  oddsSource: 'espn',
  isHotMatch: true,
  wildnessScore: 84,
  comparison: {
    homeAvgGoalsFor: 2.6,
    awayAvgGoalsFor: 1.9,
    homeAvgGoalsAgainst: 1.0,
    awayAvgGoalsAgainst: 1.3,
    combinedAvgTotalGoals: 3.4,
    homeOver25Pct: 80,
    awayOver25Pct: 70,
    homeBttsPct: 60,
    awayBttsPct: 70,
    avgCardsPerMatch: 4.2,
    avgCornersPerMatch: 10.4,
    homeWinPct: 80,
    awayWinPct: 60,
    homeSampleSize: 10,
    awaySampleSize: 10,
  },
};

describe('appleGraphicGenerator pure geometry & format specs', () => {
  it('computes exact Instagram 4:5 (1080×1350) and TikTok 9:16 (1080×1920) safe-zone metrics', () => {
    const ig = getGraphicLayoutMetrics('4:5');
    assert.equal(ig.width, 1080);
    assert.equal(ig.height, 1350);
    assert.ok(ig.contentWidth > 900);
    assert.ok(ig.contentHeight > 1200);

    const tt = getGraphicLayoutMetrics('9:16');
    assert.equal(tt.width, 1080);
    assert.equal(tt.height, 1920);
    // Strict TikTok safe zones: top 15% (288px) and bottom 22% (422px)
    assert.equal(tt.safeTop, 288);
    assert.equal(tt.safeBottom, 422);
    assert.equal(tt.contentY, 288);
    assert.equal(tt.contentY + tt.contentHeight, 1920 - 422);
    assert.equal(tt.contentHeight, 1210);
  });

  it('picks and tokenizes Champagne Gold headline highlight word cleanly', () => {
    const picked = pickHeadlineHighlightWord('Bayern szykuje rekordową ofertę za Wirtza');
    assert.equal(picked, 'Wirtza');

    const tokens = tokenizeHeadlineWithHighlight(
      'Real Madryt potwierdza transfer Mbappe',
      'Mbappe'
    );
    const highlighted = tokens.filter((t) => t.highlighted).map((t) => t.text);
    assert.deepEqual(highlighted, ['Mbappe']);
  });

  it('builds exactly 10 discrete reliability bar segments with clamped active count', () => {
    const confirmed = buildReliabilitySegments(9);
    assert.equal(confirmed.segments.length, 10);
    assert.equal(confirmed.tier, 'confirmed');
    assert.equal(confirmed.segments.filter((s) => s.active).length, 9);

    const rumor = buildReliabilitySegments(4);
    assert.equal(rumor.segments.length, 10);
    assert.equal(rumor.tier, 'rumor');
    assert.equal(rumor.segments.filter((s) => s.active).length, 4);

    const clampedHigh = buildReliabilitySegments(15);
    assert.equal(clampedHigh.clampedScore, 10);
    assert.equal(clampedHigh.segments.filter((s) => s.active).length, 10);
  });

  it('extracts Sofascore top streak and Best Value badge for Match Value Poster in PL and EN', () => {
    const plData = extractMatchValuePosterData(
      SAMPLE_PICK,
      SAMPLE_ANALYTICS,
      CLUBS_BY_ID,
      'pl'
    );
    assert.equal(plData.topStreakRatio, '8/10');
    assert.equal(plData.topStreakPct, 80);
    assert.equal(plData.bestValueBadgeLine, 'Szansa 80% • Kurs 1.55');
    assert.equal(plData.isHotMatch, true);
    assert.match(plData.disclaimerFooter, /18\+ \| Analiza statystyczna/);

    const enData = extractMatchValuePosterData(
      SAMPLE_PICK,
      SAMPLE_ANALYTICS,
      CLUBS_BY_ID,
      'en'
    );
    assert.equal(enData.bestValueBadgeLine, 'Chance 80% • Odds 1.55');
    assert.match(enData.disclaimerFooter, /18\+ \| Statistical analysis/);
  });

  it('formats TikTok script with [HOOK 0-3s], [TREŚĆ], [PYTANIE] and respects 15s vs 30s duration', () => {
    const item: StudioItem = { type: 'pick', data: SAMPLE_PICK };
    const copy15 = buildInstantStudioCopy(item, 'pl', 15, CLUBS_BY_ID, SAMPLE_ANALYTICS);
    const copy30 = buildInstantStudioCopy(item, 'pl', 30, CLUBS_BY_ID, SAMPLE_ANALYTICS);

    assert.ok(copy30.tiktokScript.core.length > copy15.tiktokScript.core.length);
    assert.match(copy15.igCaption, /Szansa 80% • Kurs 1\.55/);

    const formatted15 = formatStudioTikTokScript(copy15.tiktokScript, 'pl', 15);
    assert.match(formatted15, /\[HOOK 0-3s\]/);
    assert.match(formatted15, /\[TREŚĆ 3-12s\]/);
    assert.match(formatted15, /\[PYTANIE 12-15s\]/);

    const formatted30 = formatStudioTikTokScript(copy30.tiktokScript, 'pl', 30);
    assert.match(formatted30, /\[TREŚĆ 3-27s\]/);
    assert.match(formatted30, /\[PYTANIE 27-30s\]/);
  });

  it('caches and retrieves on-demand Gemini AI copy cleanly in localStorage by item, lang, and duration', () => {
    const mem = new Map<string, string>();
    const fakeStorage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => {
        mem.set(k, v);
      },
    };
    const item: StudioItem = { type: 'pick', data: SAMPLE_PICK };
    const key15Pl = buildStudioAiCacheKey(item, 'pl', 15);
    const key30Pl = buildStudioAiCacheKey(item, 'pl', 30);

    assert.equal(readStudioAiCache(key15Pl, fakeStorage), null);

    writeStudioAiCache(
      key15Pl,
      {
        igCaption: 'AI caption 15s',
        tiktokScript: { hook: 'H', core: 'C', cta: 'Q' },
        cachedAt: '2026-12-18T10:00:00.000Z',
        durationSec: 15,
      },
      fakeStorage
    );

    const hit = readStudioAiCache(key15Pl, fakeStorage);
    assert.ok(hit);
    assert.equal(hit.igCaption, 'AI caption 15s');
    assert.equal(readStudioAiCache(key30Pl, fakeStorage), null);
  });

  it('builds descriptive format-specific PNG filenames', () => {
    const item: StudioItem = { type: 'pick', data: SAMPLE_PICK };
    const ttName = buildAppleGraphicFilename(item, '9:16', 'pl', CLUBS_BY_ID);
    const igName = buildAppleGraphicFilename(item, '4:5', 'en', CLUBS_BY_ID);
    assert.match(ttName, /tiktok-9x16-pl\.png$/);
    assert.match(igName, /ig-4x5-en\.png$/);
  });
});
