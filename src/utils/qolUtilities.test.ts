import test from 'node:test';
import assert from 'node:assert/strict';
import type { MatchPick, NewsArticle } from '../types/portal';
import { CLUBS_BY_ID, LEAGUES_BY_ID } from '../data/catalog';
import { computeBaselineMatchAnalytics } from '../../services/mathAnalytics';
import {
  findDueMatchReminders,
  formatArticleShareMessage,
  formatDailyTopMatchesDigest,
  formatReminderAlertText,
  isUpcomingMatchForReminder,
  markRemindersNotified,
  readMatchReminders,
  toggleMatchReminder,
  writeMatchReminders,
  type MatchReminder,
} from './qolUtilities';

// Minimal in-memory localStorage mock for deterministic Node tests
function installMockStorage() {
  const store = new Map<string, string>();
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(k: string) {
      return store.has(k) ? store.get(k)! : null;
    },
    key(i: number) {
      return Array.from(store.keys())[i] ?? null;
    },
    removeItem(k: string) {
      store.delete(k);
    },
    setItem(k: string, v: string) {
      store.set(k, String(v));
    },
  };
}

const SAMPLE_ARTICLE: NewsArticle = {
  id: 'news-share-1',
  leagueId: 'bundesliga',
  clubIds: ['bayern'],
  keywords: ['bayern', 'transfer'],
  title: {
    pl: 'Bayern Monachium dopina głośny transfer przed weekendem',
    en: 'Bayern Munich close in on marquee signing before the weekend',
  },
  highlightWord: { pl: 'Bayern', en: 'Bayern' },
  teaser: {
    pl: '<b>Bawarczycy</b> porozumieli się z zawodnikiem w sprawie 5-letniego kontraktu. Badania medyczne zaplanowano na piątek rano.',
    en: 'Bavarians have agreed personal terms on a five-year contract. Medical tests are scheduled for Friday morning.',
  },
  summary: {
    pl: 'Pełny opis artykułu z detalami kontraktu.',
    en: 'Full article body with contract details.',
  },
  takeaways: { pl: [], en: [] },
  publishedAgo: { pl: '15 min temu', en: '15m ago' },
  minutesAgo: 15,
  imageUrl: '',
  imageAlt: { pl: '', en: '' },
  sourceName: 'Kicker',
  sourceUrl: 'https://www.kicker.de/bayern-transfer-story',
};

function makeMatchPick(id: string, home: string, away: string, kickoffIso: string, state: 'pre' | 'in' | 'post' = 'pre'): MatchPick {
  return {
    id,
    leagueId: 'bundesliga',
    isTopPick: false,
    homeClubId: 'bayern',
    awayClubId: 'bvb',
    homeTeamName: home,
    awayTeamName: away,
    kickoff: { pl: 'dzis., 20:30', en: 'Today, 20:30' },
    kickoffIso,
    matchState: state,
    homeForm: ['W', 'W', 'W', 'D', 'W'],
    awayForm: ['W', 'L', 'W', 'W', 'D'],
    probabilities: { home: 62, draw: 21, away: 17 },
    odds: { home: '1.65', draw: '4.10', away: '4.80', over25: '1.55' },
    recommendedPick: { pl: 'Powyżej 2.5 gola', en: 'Over 2.5 Goals' },
    confidence: 4,
    keyStats: { pl: ['Śr. 3.4 gola'], en: ['Avg 3.4 goals'] },
    rationale: { pl: 'Ofensywna forma obu drużyn.', en: 'Attacking form of both teams.' },
  };
}

test('isUpcomingMatchForReminder allows only future pre-match fixtures', () => {
  const now = Date.parse('2026-12-18T12:00:00Z');
  assert.equal(
    isUpcomingMatchForReminder({ matchState: 'pre', kickoffIso: '2026-12-18T14:00:00Z' }, now),
    true
  );
  assert.equal(
    isUpcomingMatchForReminder({ matchState: 'in', kickoffIso: '2026-12-18T14:00:00Z' }, now),
    false
  );
  assert.equal(
    isUpcomingMatchForReminder({ matchState: 'post', kickoffIso: '2026-12-18T14:00:00Z' }, now),
    false
  );
  assert.equal(
    isUpcomingMatchForReminder({ matchState: 'pre', kickoffIso: '2026-12-18T11:30:00Z' }, now),
    false
  );
});

test('toggleMatchReminder and localStorage persistence round-trip cleanly', () => {
  installMockStorage();
  const now = Date.parse('2026-12-18T12:00:00Z');
  const first = toggleMatchReminder(
    [],
    {
      matchId: 'm-1',
      matchLabel: 'FC Bayern vs Werder',
      leagueName: 'Bundesliga',
      kickoffIso: '2026-12-18T19:30:00Z',
    },
    '2026-12-18T12:00:00Z'
  );
  assert.equal(first.added, true);
  assert.equal(first.next.length, 1);

  writeMatchReminders(first.next);
  const reloaded = readMatchReminders(now);
  assert.equal(reloaded.length, 1);
  assert.equal(reloaded[0].matchLabel, 'FC Bayern vs Werder');

  const second = toggleMatchReminder(reloaded, {
    matchId: 'm-1',
    matchLabel: 'FC Bayern vs Werder',
    leagueName: 'Bundesliga',
    kickoffIso: '2026-12-18T19:30:00Z',
  });
  assert.equal(second.added, false);
  assert.equal(second.next.length, 0);
});

test('findDueMatchReminders fires strictly within 15 minutes before kickoff and never duplicates', () => {
  const now = Date.parse('2026-12-18T19:16:00Z'); // 14 minutes before 19:30
  const reminders: MatchReminder[] = [
    {
      matchId: 'due-14m',
      matchLabel: 'FC Bayern vs Werder',
      leagueName: 'Bundesliga',
      kickoffIso: '2026-12-18T19:30:00Z',
      createdAt: '2026-12-18T10:00:00Z',
    },
    {
      matchId: 'too-early-40m',
      matchLabel: 'Real Madrid vs Sevilla',
      leagueName: 'La Liga',
      kickoffIso: '2026-12-18T19:56:00Z',
      createdAt: '2026-12-18T10:00:00Z',
    },
    {
      matchId: 'already-notified',
      matchLabel: 'Arsenal vs Chelsea',
      leagueName: 'Premier League',
      kickoffIso: '2026-12-18T19:25:00Z',
      createdAt: '2026-12-18T10:00:00Z',
      notifiedAt: '2026-12-18T19:10:00Z',
    },
  ];

  const due = findDueMatchReminders(reminders, now, 15);
  assert.equal(due.length, 1);
  assert.equal(due[0].matchId, 'due-14m');
  assert.equal(
    formatReminderAlertText(due[0], 'pl'),
    'Za 15 minut startuje: FC Bayern vs Werder!'
  );
  assert.equal(
    formatReminderAlertText(due[0], 'en'),
    'Starting in 15 minutes: FC Bayern vs Werder!'
  );

  const marked = markRemindersNotified(reminders, ['due-14m'], '2026-12-18T19:16:00Z');
  assert.equal(findDueMatchReminders(marked, now, 15).length, 0);
});

test('formatArticleShareMessage builds clean Discord/WhatsApp ready message with emoji and source URL', () => {
  const plMsg = formatArticleShareMessage(SAMPLE_ARTICLE, 'pl');
  assert.equal(
    plMsg,
    '🔥 Bayern Monachium dopina głośny transfer przed weekendem — Bawarczycy porozumieli się z zawodnikiem w sprawie 5-letniego kontraktu. 👉 https://www.kicker.de/bayern-transfer-story'
  );

  const enMsg = formatArticleShareMessage(SAMPLE_ARTICLE, 'en');
  assert.ok(enMsg.startsWith('🔥 Bayern Munich close in on marquee signing'));
  assert.ok(enMsg.includes('— Bavarians have agreed personal terms'));
  assert.ok(enMsg.endsWith('👉 https://www.kicker.de/bayern-transfer-story'));
});

test('formatDailyTopMatchesDigest formats up to 5 top matches with kickoff times and Value picks', () => {
  const now = Date.parse('2026-12-18T12:00:00Z');
  const picks: MatchPick[] = [
    makeMatchPick('m1', 'FC Bayern', 'Werder', '2026-12-18T19:30:00Z'),
    makeMatchPick('m2', 'Arsenal', 'Chelsea', '2026-12-18T18:00:00Z'),
    makeMatchPick('m3', 'Real Madrid', 'Sevilla', '2026-12-18T20:00:00Z'),
    makeMatchPick('m4', 'AC Milan', 'Inter', '2026-12-18T19:45:00Z'),
    makeMatchPick('m5', 'PSG', 'Lyon', '2026-12-18T20:00:00Z'),
    makeMatchPick('m6', 'Ajax', 'PSV', '2026-12-19T15:00:00Z'),
  ];
  const analyticsMap = Object.fromEntries(
    picks.map((p) => [p.id, computeBaselineMatchAnalytics(p)])
  );

  const digestPl = formatDailyTopMatchesDigest(
    picks,
    analyticsMap,
    CLUBS_BY_ID,
    LEAGUES_BY_ID,
    'pl',
    now
  );
  assert.ok(digestPl.includes('⚽ HITY DNIA'));
  assert.ok(digestPl.includes('1️⃣'));
  assert.ok(digestPl.includes('5️⃣'));
  assert.ok(!digestPl.includes('6.'));
  assert.ok(digestPl.includes('🎯 Top Value:'));
  assert.ok(digestPl.includes('Szansa'));
  assert.ok(digestPl.includes('Kurs'));

  const digestEn = formatDailyTopMatchesDigest(
    picks,
    analyticsMap,
    CLUBS_BY_ID,
    LEAGUES_BY_ID,
    'en',
    now
  );
  assert.ok(digestEn.includes('⚽ TOP MATCHES TODAY'));
  assert.ok(digestEn.includes('Chance'));
  assert.ok(digestEn.includes('Odds'));
});
