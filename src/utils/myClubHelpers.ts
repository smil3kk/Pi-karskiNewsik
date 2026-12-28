import type { Club, Language, MatchPick } from '../types/portal.ts';
import { getClubLocalizedName } from '../data/catalog.ts';
import { getClubAccent } from './clubColors.ts';
import {
  normalizeTextKey,
  resolveClubDisplay,
  resolveClubId,
} from './clubResolver.ts';
import {
  POLAND_TIMEZONE,
  getMatchPolandDateKey,
  toPolandDateKey,
} from './matchSchedule.ts';

const POLISH_WEEKDAYS_SHORT = ['Ndz', 'Pon', 'Wt', 'Śr', 'Czw', 'Pt', 'Sob'] as const;
const ENGLISH_WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export interface FollowedClubMatchSnippet {
  mode: 'live' | 'upcoming' | 'none';
  label: string;
  opponentName?: string;
  liveClock?: string;
}

export interface FollowedClubMatchInfo {
  isFollowed: boolean;
  homeFollowed: boolean;
  awayFollowed: boolean;
  matchedClubId: string | null;
  accentHex: string | null;
}

/**
 * Returns the primary (first valid) followed club from stored club IDs,
 * or null when the visitor has not selected any club.
 */
export function resolvePrimaryFollowedClub(
  followedClubIds: string[],
  clubsById: Record<string, Club>
): Club | null {
  for (const id of followedClubIds) {
    if (clubsById[id]) return clubsById[id];
  }
  return null;
}

function teamMatchesClub(
  club: Club,
  teamClubId?: string,
  teamName?: string
): boolean {
  if (teamClubId && teamClubId.toLowerCase() === club.id.toLowerCase()) {
    return true;
  }
  const resolved = resolveClubId(teamName);
  if (resolved && resolved.toLowerCase() === club.id.toLowerCase()) {
    return true;
  }
  const normTeam = normalizeTextKey(teamName ?? '');
  if (!normTeam) return false;

  const candidates = [
    club.name,
    club.displayNamePl ?? '',
    club.id.replace(/-/g, ' '),
  ]
    .map((s) => normalizeTextKey(s).replace(/^(fc|ac|as|ss|ssc|sc|sk|ks|rb)\s+/, ''))
    .filter((s) => s.length >= 4);

  return candidates.some((term) => normTeam === term || normTeam.includes(term));
}

/**
 * Finds the highest-priority LIVE or next UPCOMING loaded fixture for a club.
 * Excludes finished matches and stale pre-match items (>3h past kickoff).
 */
export function findNextFollowedClubMatch(
  club: Club | null,
  matches: MatchPick[],
  nowMs: number = Date.now()
): MatchPick | null {
  if (!club || matches.length === 0) return null;

  const staleCutoffMs = nowMs - 3 * 60 * 60 * 1000;

  const candidates = matches.filter((m) => {
    if (m.matchState === 'post') return false;
    const involvesClub =
      teamMatchesClub(club, m.homeClubId, m.homeTeamName) ||
      teamMatchesClub(club, m.awayClubId, m.awayTeamName);
    if (!involvesClub) return false;

    if (m.matchState !== 'in' && m.kickoffIso) {
      const kickoffMs = Date.parse(m.kickoffIso);
      if (Number.isFinite(kickoffMs) && kickoffMs < staleCutoffMs) {
        return false;
      }
    }
    return true;
  });

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => {
    if (a.matchState === 'in' && b.matchState !== 'in') return -1;
    if (b.matchState === 'in' && a.matchState !== 'in') return 1;
    const aMs = Date.parse(a.kickoffIso ?? '');
    const bMs = Date.parse(b.kickoffIso ?? '');
    const aVal = Number.isFinite(aMs) ? aMs : Number.MAX_SAFE_INTEGER;
    const bVal = Number.isFinite(bMs) ? bMs : Number.MAX_SAFE_INTEGER;
    return aVal - bVal;
  });

  return candidates[0] ?? null;
}

function formatWarsawHHMM(isoString?: string): string {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('pl-PL', {
      timeZone: POLAND_TIMEZONE,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(d);
  } catch {
    return '';
  }
}

function addDaysToKey(dateKey: string, delta: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const utc = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + delta, 12, 0, 0));
  return utc.toISOString().slice(0, 10);
}

function getWeekdayShort(dateKey: string, lang: Language): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const idx = new Date(Date.UTC(y, (m || 1) - 1, d || 1, 12, 0, 0)).getUTCDay();
  return lang === 'pl' ? POLISH_WEEKDAYS_SHORT[idx] : ENGLISH_WEEKDAYS_SHORT[idx];
}

/**
 * Formats the ultra-compact next-match or live snippet for the My Club mini-strip:
 * - Live: "NA ŻYWO 2:1" (with opponent name exposed for wider screens)
 * - Today: "Dziś 20:45 vs Borussia"
 * - Tomorrow: "Jutro 20:45 vs Borussia"
 * - Later in window: "Pt 20:45 vs Borussia"
 * - No fixture loaded: "Twój obserwowany klub"
 */
export function formatClubMatchSnippet(
  match: MatchPick | null,
  club: Club,
  clubsById: Record<string, Club>,
  lang: Language,
  nowMs: number = Date.now()
): FollowedClubMatchSnippet {
  if (!match) {
    return {
      mode: 'none',
      label: lang === 'pl' ? 'Twój obserwowany klub' : 'Your followed club',
    };
  }

  const isHome = teamMatchesClub(club, match.homeClubId, match.homeTeamName);
  const opponent = isHome
    ? resolveClubDisplay(match.awayClubId, match.awayTeamName, clubsById, lang)
    : resolveClubDisplay(match.homeClubId, match.homeTeamName, clubsById, lang);

  if (match.matchState === 'in') {
    const score = `${match.homeScore ?? '0'}:${match.awayScore ?? '0'}`;
    const cleanClock =
      match.liveClock && match.liveClock !== "0'" ? match.liveClock.trim() : undefined;
    const prefix = lang === 'pl' ? 'NA ŻYWO' : 'LIVE';
    return {
      mode: 'live',
      label: `${prefix} ${score}`,
      opponentName: opponent.name,
      liveClock: cleanClock,
    };
  }

  const todayKey = toPolandDateKey(new Date(nowMs));
  const tomorrowKey = addDaysToKey(todayKey, 1);
  const matchDateKey = getMatchPolandDateKey(match);
  const hhmm = formatWarsawHHMM(match.kickoffIso);

  let dayPrefix = '';
  if (matchDateKey === todayKey) {
    dayPrefix = lang === 'pl' ? 'Dziś' : 'Today';
  } else if (matchDateKey === tomorrowKey) {
    dayPrefix = lang === 'pl' ? 'Jutro' : 'Tomorrow';
  } else if (matchDateKey) {
    dayPrefix = getWeekdayShort(matchDateKey, lang);
  }

  const timePart = [dayPrefix, hhmm].filter(Boolean).join(' ') || match.kickoff[lang];
  const label = opponent.name ? `${timePart} vs ${opponent.name}` : timePart;

  return {
    mode: 'upcoming',
    label,
    opponentName: opponent.name,
  };
}

/**
 * Checks whether a match involves any of the user's followed clubs
 * (strictly by followedClubIds — never highlights when no club is selected).
 */
export function getFollowedClubMatchInfo(
  pick: MatchPick,
  followedClubIds: string[],
  clubsById: Record<string, Club>
): FollowedClubMatchInfo {
  if (followedClubIds.length === 0) {
    return {
      isFollowed: false,
      homeFollowed: false,
      awayFollowed: false,
      matchedClubId: null,
      accentHex: null,
    };
  }

  let homeFollowed = false;
  let awayFollowed = false;
  let matchedClub: Club | null = null;

  for (const clubId of followedClubIds) {
    const club = clubsById[clubId];
    if (!club) continue;

    if (!homeFollowed && teamMatchesClub(club, pick.homeClubId, pick.homeTeamName)) {
      homeFollowed = true;
      if (!matchedClub) matchedClub = club;
    }
    if (!awayFollowed && teamMatchesClub(club, pick.awayClubId, pick.awayTeamName)) {
      awayFollowed = true;
      if (!matchedClub) matchedClub = club;
    }
  }

  if (!homeFollowed && !awayFollowed) {
    return {
      isFollowed: false,
      homeFollowed: false,
      awayFollowed: false,
      matchedClubId: null,
      accentHex: null,
    };
  }

  const accentHex = matchedClub
    ? getClubAccent(matchedClub.id, getClubLocalizedName(matchedClub, 'en'), matchedClub.primaryColor)
    : '#10B981';

  return {
    isFollowed: true,
    homeFollowed,
    awayFollowed,
    matchedClubId: matchedClub?.id ?? null,
    accentHex,
  };
}

/**
 * Subtly pins followed-club fixtures to the top of their match-state bucket
 * (live -> upcoming -> finished) inside a league group without disrupting
 * live-first broadcast hierarchy.
 */
export function prioritizeFollowedMatches(
  picks: MatchPick[],
  followedClubIds: string[],
  clubsById: Record<string, Club>
): MatchPick[] {
  if (followedClubIds.length === 0 || picks.length <= 1) return picks;

  const stateOrder = (state?: MatchPick['matchState']): number =>
    state === 'in' ? 0 : state === 'pre' || !state ? 1 : 2;

  return picks
    .map((pick, index) => ({
      pick,
      index,
      stateBucket: stateOrder(pick.matchState),
      followed: getFollowedClubMatchInfo(pick, followedClubIds, clubsById).isFollowed
        ? 0
        : 1,
    }))
    .sort((a, b) => {
      if (a.stateBucket !== b.stateBucket) return a.stateBucket - b.stateBucket;
      if (a.followed !== b.followed) return a.followed - b.followed;
      return a.index - b.index;
    })
    .map((entry) => entry.pick);
}
