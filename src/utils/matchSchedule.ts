import type { Language, LeagueId, MatchPick } from '../types/portal';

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
 * Builds the 5-day ESPN query window (Yesterday, Today, Tomorrow, +2 days, +3 days)
 * anchored in Poland CET/CEST (`Europe/Warsaw`).
 */
export function buildEspnDateWindow(
  now: Date = new Date(),
  daysBefore = 1,
  daysAfter = 3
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
  const todayKey = toPolandDateKey(now);
  const yesterdayKey = addDaysToDateKey(todayKey, -1);

  const counts = new Map<string, number>();
  for (const m of matches) {
    const key = m.dateKey || (m.kickoffIso ? toPolandDateKey(m.kickoffIso) : '');
    if (key) {
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }

  const weekdays = lang === 'pl' ? POLISH_WEEKDAYS_SHORT : ENGLISH_WEEKDAYS_SHORT;
  const slots: CalendarDaySlot[] = [];

  for (let offset = -1; offset <= 5; offset += 1) {
    const dateKey = addDaysToDateKey(todayKey, offset);
    const dayNumber = Number(dateKey.slice(8, 10));
    const weekdayIdx = getWeekdayIndexForDateKey(dateKey);
    slots.push({
      dateKey,
      dayNumber,
      weekdayLabel: weekdays[weekdayIdx],
      isToday: dateKey === todayKey,
      isYesterday: dateKey === yesterdayKey,
      matchCount: counts.get(dateKey) ?? 0,
    });
  }

  return slots;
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
];

/**
 * Identifies high-profile "Big Matches" ("Tylko hity") across all leagues:
 * Champions League matches, clashes with marquee European/Polish clubs, or live games.
 */
export function isMarqueeMatch(
  homeTeamName: string,
  awayTeamName: string,
  leagueId: Exclude<LeagueId, 'all'>
): boolean {
  if (leagueId === 'ucl') return true;
  const homeBig = MARQUEE_TEAM_PATTERNS.some((re) => re.test(homeTeamName));
  const awayBig = MARQUEE_TEAM_PATTERNS.some((re) => re.test(awayTeamName));
  // Both giants OR a giant in a Top-5 / European competition
  if (homeBig && awayBig) return true;
  if (
    (homeBig || awayBig) &&
    (leagueId === 'premier-league' ||
      leagueId === 'la-liga' ||
      leagueId === 'bundesliga' ||
      leagueId === 'serie-a' ||
      leagueId === 'ligue-1' ||
      leagueId === 'europa-league' ||
      leagueId === 'conference-league')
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
  selectedLeague: LeagueId = 'all'
): MatchPick[] {
  return picks.filter((pick) => {
    if (selectedDateKey !== 'all') {
      const key =
        pick.dateKey || (pick.kickoffIso ? toPolandDateKey(pick.kickoffIso) : '');
      if (key !== selectedDateKey) return false;
    }
    if (selectedLeague !== 'all' && pick.leagueId !== selectedLeague) {
      return false;
    }
    if (marqueeOnly) {
      const marquee =
        pick.isMarquee ??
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
