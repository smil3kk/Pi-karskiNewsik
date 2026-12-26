import type { Language, LeagueId, MatchPick } from '../types/portal';
import {
  getCompetitionCategory,
  getCompetitionSortOrder,
} from '../../config/competitions';

export const POLAND_TIMEZONE = 'Europe/Warsaw';

const POLISH_WEEKDAYS_SHORT = ['Ndz', 'Pon', 'Wt', 'Śr', 'Czw', 'Pt', 'Sob'] as const;
const ENGLISH_WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export interface CalendarDaySlot {
  dateKey: string; // YYYY-MM-DD in Europe/Warsaw
  dayNumber: number; // 1..31
  weekdayLabel: string; // Pon, Wt, Śr, Czw, Pt, Sob, Ndz (or Mon..Sun)
  isToday: boolean;
  isYesterday: boolean;
  matchCount: number;
}

export interface DateWindowSpec {
  rangeParam: string; // YYYYMMDD-YYYYMMDD
  dayParams: string[]; // ['YYYYMMDD', ...]
  dateKeys: string[]; // ['YYYY-MM-DD', ...]
}

export interface LiveCountdownState {
  mode: 'live' | 'upcoming' | 'finished';
  label: string;
}

/**
 * Formats any Date or ISO string into Poland CET/CEST date key `YYYY-MM-DD`.
 */
export function toPolandDateKey(dateOrIso: Date | string): string {
  const date = typeof dateOrIso === 'string' ? new Date(dateOrIso) : dateOrIso;
  if (Number.isNaN(date.getTime())) return '';
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: POLAND_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
    const m = parts.find((p) => p.type === 'month')?.value ?? '01';
    const d = parts.find((p) => p.type === 'day')?.value ?? '01';
    return `${y}-${m}-${d}`;
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

function addDaysToDateKey(dateKey: string, offsetDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const utc = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + offsetDays, 12, 0, 0));
  return utc.toISOString().slice(0, 10);
}

function getWeekdayIndexForDateKey(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1, 12, 0, 0)).getUTCDay();
}

/**
 * Builds the ESPN query window anchored in Poland CET/CEST (`Europe/Warsaw`),
 * defaulting to the exact 7-day strip: Yesterday (-1 day) through +5 days.
 */
export function buildEspnDateWindow(
  now: Date = new Date(),
  daysBefore = 1,
  daysAfter = 5
): DateWindowSpec {
  const todayKey = toPolandDateKey(now);
  const dateKeys: string[] = [];
  for (let offset = -daysBefore; offset <= daysAfter; offset += 1) {
    dateKeys.push(addDaysToDateKey(todayKey, offset));
  }
  const dayParams = dateKeys.map((k) => k.replace(/-/g, ''));
  const rangeParam = `${dayParams[0]}-${dayParams[dayParams.length - 1]}`;
  return { rangeParam, dayParams, dateKeys };
}

export interface SevenDayWindowSpec extends DateWindowSpec {
  todayKey: string;
  dateKeySet: Set<string>;
}

/**
 * Returns the canonical 7-day Europe/Warsaw calendar window (Yesterday through +5 days)
 * with prebuilt lookup Set and ESPN `YYYYMMDD-YYYYMMDD` query parameter.
 */
export function getSevenDayWindow(now: Date = new Date()): SevenDayWindowSpec {
  const spec = buildEspnDateWindow(now, 1, 5);
  return {
    ...spec,
    todayKey: toPolandDateKey(now),
    dateKeySet: new Set(spec.dateKeys),
  };
}

/**
 * Extracts the exact Europe/Warsaw `YYYY-MM-DD` date key for a match, preferring
 * conversion from UTC ISO kickoff timestamp so timezone rollovers are always accurate.
 */
export function getMatchPolandDateKey(
  pick: Pick<MatchPick, 'dateKey' | 'kickoffIso'>
): string {
  if (pick.kickoffIso) {
    const converted = toPolandDateKey(pick.kickoffIso);
    if (converted) return converted;
  }
  return pick.dateKey || '';
}

/**
 * Strictly filters matches to those whose Europe/Warsaw local date falls inside the
 * 7-day calendar window (Yesterday..-1 through +5 days) and deduplicates by event.id.
 */
export function filterMatchesToSevenDayWindow(
  picks: MatchPick[],
  now: Date = new Date()
): MatchPick[] {
  const { dateKeySet } = getSevenDayWindow(now);
  const seenIds = new Set<string>();
  const kept: MatchPick[] = [];

  for (const pick of picks) {
    const dedupeKey = pick.matchExternalId || pick.id;
    if (dedupeKey && seenIds.has(dedupeKey)) continue;

    const polandDateKey = getMatchPolandDateKey(pick);
    if (!polandDateKey || !dateKeySet.has(polandDateKey)) continue;

    if (dedupeKey) seenIds.add(dedupeKey);
    kept.push(
      pick.dateKey === polandDateKey
        ? pick
        : { ...pick, dateKey: polandDateKey }
    );
  }

  return kept;
}

/**
 * Picks the default active day for the 7-day calendar strip:
 * - Today if Today has at least 1 match.
 * - Otherwise the closest day with matches (preferring upcoming over past on ties).
 * - Falls back to Today if all 7 days have 0 matches.
 */
export function pickDefaultCalendarDateKey(days: CalendarDaySlot[]): string {
  if (days.length === 0) return toPolandDateKey(new Date());
  const todayIdx = days.findIndex((d) => d.isToday);
  const anchorIdx = todayIdx >= 0 ? todayIdx : 0;

  if (days[anchorIdx].matchCount > 0) {
    return days[anchorIdx].dateKey;
  }

  let bestIdx = -1;
  let bestDist = Number.POSITIVE_INFINITY;
  for (let i = 0; i < days.length; i += 1) {
    if (days[i].matchCount <= 0) continue;
    const dist = Math.abs(i - anchorIdx);
    const isCloser =
      dist < bestDist ||
      (dist === bestDist && bestIdx >= 0 && i > anchorIdx && bestIdx < anchorIdx);
    if (isCloser) {
      bestDist = dist;
      bestIdx = i;
    }
  }

  return bestIdx >= 0 ? days[bestIdx].dateKey : days[anchorIdx].dateKey;
}

/**
 * Builds the 7-Day Apple Mini-Calendar strip starting from Yesterday through +5 days,
 * with Poland weekday labels (Pon, Wt, Śr, Czw, Pt, Sob, Ndz), exact day numbers,
 * and match count badges per day.
 */
export function buildSevenDayCalendar(
  matches: MatchPick[],
  lang: Language,
  now: Date = new Date()
): CalendarDaySlot[] {
  const { todayKey, dateKeys } = getSevenDayWindow(now);
  const yesterdayKey = dateKeys[0];

  const counts = new Map<string, number>();
  for (const m of matches) {
    const key = getMatchPolandDateKey(m);
    if (key) {
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }

  const weekdays = lang === 'pl' ? POLISH_WEEKDAYS_SHORT : ENGLISH_WEEKDAYS_SHORT;
  return dateKeys.map((dateKey) => {
    const dayNumber = Number(dateKey.slice(8, 10));
    const weekdayIdx = getWeekdayIndexForDateKey(dateKey);
    return {
      dateKey,
      dayNumber,
      weekdayLabel: weekdays[weekdayIdx],
      isToday: dateKey === todayKey,
      isYesterday: dateKey === yesterdayKey,
      matchCount: counts.get(dateKey) ?? 0,
    };
  });
}

/**
 * Formats an ESPN UTC kickoff timestamp into Poland CET/CEST (`Europe/Warsaw`)
 * localized strings for both PL and EN.
 */
export function formatPolandKickoff(
  isoDate: string,
  state: 'pre' | 'in' | 'post',
  clock?: string,
  shortDetail?: string
): { pl: string; en: string } {
  if (state === 'in') {
    const cleanClock = clock && clock !== "0'" ? clock.trim() : '';
    const pl = cleanClock ? `NA ŻYWO • ${cleanClock}` : 'NA ŻYWO';
    const en = cleanClock ? `LIVE • ${cleanClock}` : 'LIVE';
    return { pl, en };
  }
  if (state === 'post') {
    const d = new Date(isoDate);
    if (!Number.isNaN(d.getTime())) {
      try {
        const dayPl = new Intl.DateTimeFormat('pl-PL', {
          timeZone: POLAND_TIMEZONE,
          day: '2-digit',
          month: '2-digit',
        }).format(d);
        const dayEn = new Intl.DateTimeFormat('en-GB', {
          timeZone: POLAND_TIMEZONE,
          day: '2-digit',
          month: 'short',
        }).format(d);
        return {
          pl: `KONIEC · ${dayPl}`,
          en: `FT · ${dayEn}`,
        };
      } catch {
        // fall through
      }
    }
    return {
      pl: shortDetail ? `KONIEC · ${shortDetail}` : 'KONIEC',
      en: shortDetail ? `FT · ${shortDetail}` : 'FT',
    };
  }

  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) {
    return {
      pl: shortDetail || 'Wkrótce',
      en: shortDetail || 'Upcoming',
    };
  }

  try {
    const pl = new Intl.DateTimeFormat('pl-PL', {
      timeZone: POLAND_TIMEZONE,
      weekday: 'short',
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(d);
    const en = new Intl.DateTimeFormat('en-GB', {
      timeZone: POLAND_TIMEZONE,
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(d);
    return { pl, en };
  } catch {
    return {
      pl: shortDetail || isoDate.slice(0, 16),
      en: shortDetail || isoDate.slice(0, 16),
    };
  }
}

/**
 * Pure-JS Live Countdown timer formatter for upcoming & in-progress matches:
 * - In progress -> pulsing Coral `NA ŻYWO • 64'` / `LIVE • 64'`
 * - Upcoming -> `Za 2 godz. 14 min` / `In 2h 14m` (or `Za 1d 4 godz.` / `In 1d 4h`)
 * - Finished -> `KONIEC` / `FT`
 */
export function formatLiveCountdown(
  kickoffIso: string | undefined,
  matchState: 'pre' | 'in' | 'post' | undefined,
  liveClock: string | undefined,
  lang: Language,
  nowMs: number = Date.now()
): LiveCountdownState {
  if (matchState === 'in') {
    const clock = liveClock && liveClock !== "0'" ? liveClock.trim() : '';
    const prefix = lang === 'pl' ? 'NA ŻYWO' : 'LIVE';
    return {
      mode: 'live',
      label: clock ? `${prefix} • ${clock}` : prefix,
    };
  }

  if (matchState === 'post') {
    return {
      mode: 'finished',
      label: lang === 'pl' ? 'KONIEC' : 'FT',
    };
  }

  const targetMs = kickoffIso ? Date.parse(kickoffIso) : Number.NaN;
  if (!Number.isFinite(targetMs)) {
    return {
      mode: 'upcoming',
      label: lang === 'pl' ? 'Wkrótce' : 'Upcoming',
    };
  }

  const diffMs = targetMs - nowMs;
  if (diffMs <= 60_000) {
    return {
      mode: 'upcoming',
      label: lang === 'pl' ? 'Za chwilę' : 'Starting soon',
    };
  }

  const totalMinutes = Math.floor(diffMs / 60_000);
  const days = Math.floor(totalMinutes / (24 * 60));
  const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
  const mins = totalMinutes % 60;

  if (days >= 1) {
    return {
      mode: 'upcoming',
      label:
        lang === 'pl'
          ? hours > 0
            ? `Za ${days}d ${hours} godz.`
            : `Za ${days}d`
          : hours > 0
            ? `In ${days}d ${hours}h`
            : `In ${days}d`,
    };
  }

  if (hours >= 1) {
    return {
      mode: 'upcoming',
      label:
        lang === 'pl'
          ? mins > 0
            ? `Za ${hours} godz. ${mins} min`
            : `Za ${hours} godz.`
          : mins > 0
            ? `In ${hours}h ${mins}m`
            : `In ${hours}h`,
    };
  }

  return {
    mode: 'upcoming',
    label: lang === 'pl' ? `Za ${mins} min` : `In ${mins}m`,
  };
}

const MARQUEE_TEAM_PATTERNS: RegExp[] = [
  /real madrid/i,
  /barcelona/i,
  /atl[eé]tico/i,
  /arsenal/i,
  /manchester city|man city/i,
  /liverpool/i,
  /manchester united|man united/i,
  /chelsea/i,
  /tottenham/i,
  /newcastle/i,
  /aston villa/i,
  /bayern/i,
  /dortmund/i,
  /leverkusen/i,
  /rb leipzig/i,
  /\binter\b|internazionale/i,
  /ac milan|\bmilan\b/i,
  /juventus/i,
  /napoli/i,
  /\broma\b/i,
  /atalanta/i,
  /paris saint|psg/i,
  /marseille/i,
  /ajax/i,
  /\bpsv\b/i,
  /feyenoord/i,
  /benfica/i,
  /\bporto\b/i,
  /sporting/i,
  /lech pozna/i,
  /legia/i,
  /rak[oó]w/i,
  /jagiellonia/i,
  /pogo[nń]/i,
  /g[oó]rnik zabrze/i,
  /widzew/i,
  /cracovia/i,
  // Saudi Pro League marquee clubs
  /al[- ]?nassr/i,
  /al[- ]?hilal/i,
  /al[- ]?ittihad/i,
  /al[- ]?ahli/i,
  /al[- ]?qadsiah/i,
  /al[- ]?shabab/i,
  // MLS marquee clubs
  /inter miami/i,
  /\blafc\b|los angeles fc/i,
  /la galaxy|los angeles galaxy/i,
  /columbus crew/i,
  /seattle sounders/i,
  /atlanta united/i,
  /new york city/i,
  /new york red bulls/i,
  /fc cincinnati/i,
];

/**
 * Identifies high-profile "Big Matches" ("Tylko hity") across all leagues:
 * European Cups (UCL/UEL/UECL/Super Cup/CWC), Top-5 + Ekstraklasa + Saudi Pro League + MLS
 * + National Cup fixtures involving major clubs, or head-to-head clashes between major clubs.
 */
export function isMarqueeMatch(
  homeTeamName: string,
  awayTeamName: string,
  leagueId: Exclude<LeagueId, 'all'>
): boolean {
  const category = getCompetitionCategory(leagueId);
  if (category === 'europe') return true;
  const homeBig = MARQUEE_TEAM_PATTERNS.some((re) => re.test(homeTeamName));
  const awayBig = MARQUEE_TEAM_PATTERNS.some((re) => re.test(awayTeamName));
  if (homeBig && awayBig) return true;
  if (
    (homeBig || awayBig) &&
    (category === 'cup' ||
      leagueId === 'premier-league' ||
      leagueId === 'la-liga' ||
      leagueId === 'bundesliga' ||
      leagueId === 'serie-a' ||
      leagueId === 'ligue-1' ||
      leagueId === 'ekstraklasa' ||
      leagueId === 'saudi-pro-league' ||
      leagueId === 'mls')
  ) {
    return true;
  }
  return false;
}

/**
 * Pure filter for the Matches schedule combining day selection, "Tylko hity", and league filter.
 */
export function filterMatchesBySchedule(
  picks: MatchPick[],
  selectedDateKey: string | 'all',
  marqueeOnly: boolean,
  selectedLeague: LeagueId = 'all',
  hotMatchIds?: ReadonlySet<string>
): MatchPick[] {
  return picks.filter((pick) => {
    if (selectedDateKey !== 'all') {
      const key = getMatchPolandDateKey(pick);
      if (key !== selectedDateKey) return false;
    }
    if (selectedLeague !== 'all' && pick.leagueId !== selectedLeague) {
      return false;
    }
    if (marqueeOnly) {
      const marquee =
        Boolean(pick.isMarquee) ||
        Boolean(pick.isTopPick) ||
        Boolean(hotMatchIds?.has(pick.id)) ||
        isMarqueeMatch(
          pick.homeTeamName ?? pick.homeClubId,
          pick.awayTeamName ?? pick.awayClubId,
          pick.leagueId
        );
      if (!marquee) return false;
    }
    return true;
  });
}

export interface LeagueMatchGroup {
  leagueId: Exclude<LeagueId, 'all'>;
  leagueLogoUrl?: string;
  picks: MatchPick[];
  liveCount: number;
}

/**
 * Groups already-sorted matches cleanly by competition while preserving intra-league order.
 * Competitions with active LIVE games automatically float to the top, followed by
 * centralized priority order (European Cups -> Top Leagues -> National Cups -> Friendlies).
 */
export function groupMatchesByLeague(picks: MatchPick[]): LeagueMatchGroup[] {
  const map = new Map<Exclude<LeagueId, 'all'>, LeagueMatchGroup>();

  for (const pick of picks) {
    let group = map.get(pick.leagueId);
    if (!group) {
      group = {
        leagueId: pick.leagueId,
        leagueLogoUrl: pick.leagueLogoUrl,
        picks: [],
        liveCount: 0,
      };
      map.set(pick.leagueId, group);
    }
    if (!group.leagueLogoUrl && pick.leagueLogoUrl) {
      group.leagueLogoUrl = pick.leagueLogoUrl;
    }
    if (pick.matchState === 'in') {
      group.liveCount += 1;
    }
    group.picks.push(pick);
  }

  return Array.from(map.values()).sort((a, b) => {
    if (a.liveCount !== b.liveCount) {
      return b.liveCount - a.liveCount;
    }
    const prioA = getCompetitionSortOrder(a.leagueId, a.picks[0]?.espnLeagueSlug);
    const prioB = getCompetitionSortOrder(b.leagueId, b.picks[0]?.espnLeagueSlug);
    return prioA - prioB;
  });
}

export interface BroadcastKickoffPill {
  timeLabel: string; // e.g. "21:00"
  dayLabel: string; // e.g. "Dziś", "Jutro", "Sob 19.12"
}

/**
 * Formats an upcoming match kickoff into a crisp broadcast scoreboard pill:
 * primary 24h time ("21:00") + concise day caption ("Dziś" / "Sob 19.12").
 */
export function formatBroadcastKickoffPill(
  kickoffIso: string | undefined,
  fallbackLabel: string,
  lang: Language,
  nowMs: number = Date.now()
): BroadcastKickoffPill {
  if (!kickoffIso) {
    const timeMatch = fallbackLabel.match(/\b(\d{1,2}:\d{2})\b/);
    return {
      timeLabel: timeMatch ? timeMatch[1] : fallbackLabel,
      dayLabel: timeMatch ? fallbackLabel.replace(timeMatch[1], '').replace(/[,\s·]+$/, '').trim() : '',
    };
  }

  const d = new Date(kickoffIso);
  if (Number.isNaN(d.getTime())) {
    return { timeLabel: fallbackLabel, dayLabel: '' };
  }

  try {
    const timeLabel = new Intl.DateTimeFormat(lang === 'pl' ? 'pl-PL' : 'en-GB', {
      timeZone: POLAND_TIMEZONE,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(d);

    const todayKey = toPolandDateKey(new Date(nowMs));
    const tomorrowKey = addDaysToDateKey(todayKey, 1);
    const matchKey = toPolandDateKey(d);

    if (matchKey === todayKey) {
      return { timeLabel, dayLabel: lang === 'pl' ? 'Dziś' : 'Today' };
    }
    if (matchKey === tomorrowKey) {
      return { timeLabel, dayLabel: lang === 'pl' ? 'Jutro' : 'Tomorrow' };
    }

    const dayLabel =
      lang === 'pl'
        ? new Intl.DateTimeFormat('pl-PL', {
            timeZone: POLAND_TIMEZONE,
            weekday: 'short',
            day: '2-digit',
            month: '2-digit',
          })
            .format(d)
            .replace(/\.$/, '')
        : new Intl.DateTimeFormat('en-GB', {
            timeZone: POLAND_TIMEZONE,
            weekday: 'short',
            day: '2-digit',
            month: 'short',
          }).format(d);

    return { timeLabel, dayLabel };
  } catch {
    return { timeLabel: fallbackLabel, dayLabel: '' };
  }
}

