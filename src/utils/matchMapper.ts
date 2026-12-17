import type { MatchAnalysisRecord } from '../../lib/match-store';
import type { LocalizedText, MatchPick } from '../types/portal';

function formatKickoffLabel(isoDate: string, now: Date = new Date()): LocalizedText {
  const date = new Date(isoDate);
  if (!Number.isFinite(date.getTime())) {
    return { pl: 'Wkrótce', en: 'Upcoming' };
  }

  const timeStr = date.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Europe/Warsaw',
  });

  const dayKey = (d: Date) =>
    d.toLocaleDateString('en-CA', { timeZone: 'Europe/Warsaw' });
  const todayKey = dayKey(now);
  const tomorrowKey = dayKey(new Date(now.getTime() + 24 * 60 * 60 * 1000));
  const matchKey = dayKey(date);

  if (matchKey === todayKey) {
    return { pl: `Dziś, ${timeStr} CET`, en: `Today, ${timeStr} CET` };
  }
  if (matchKey === tomorrowKey) {
    return { pl: `Jutro, ${timeStr} CET`, en: `Tomorrow, ${timeStr} CET` };
  }

  const plDay = date.toLocaleDateString('pl-PL', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    timeZone: 'Europe/Warsaw',
  });
  const enDay = date.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    timeZone: 'Europe/Warsaw',
  });

  return {
    pl: `${plDay}, ${timeStr} CET`,
    en: `${enDay}, ${timeStr} CET`,
  };
}

function formatOdd(value: number | null | undefined): string {
  return typeof value === 'number' && Number.isFinite(value)
    ? value.toFixed(2)
    : '—';
}

/**
 * Maps a persisted MatchAnalysisRecord from `/api/matches` to the frontend MatchPick model.
 */
export function mapApiMatchToPortal(
  record: MatchAnalysisRecord,
  now: Date = new Date()
): MatchPick {
  return {
    id: record.id,
    matchExternalId: record.matchExternalId,
    leagueId: record.leagueId,
    homeClubId: record.homeClubId ?? record.homeTeam,
    awayClubId: record.awayClubId ?? record.awayTeam,
    homeTeamName: record.homeTeam,
    awayTeamName: record.awayTeam,
    kickoff: formatKickoffLabel(record.kickoffAt, now),
    homeForm: record.homeForm.length > 0 ? record.homeForm : ['D', 'D', 'D', 'D', 'D'],
    awayForm: record.awayForm.length > 0 ? record.awayForm : ['D', 'D', 'D', 'D', 'D'],
    probabilities: record.probabilities,
    odds: {
      home: formatOdd(record.odds?.home),
      draw: formatOdd(record.odds?.draw),
      away: formatOdd(record.odds?.away),
      over25: formatOdd(record.odds?.over25),
    },
    oddsAvailable: record.oddsAvailable,
    keyStatBadge: {
      pl: record.keyStatBadgePl || record.keyStatsPl[0] || '',
      en: record.keyStatBadgeEn || record.keyStatsEn[0] || '',
    },
    keyStats: {
      pl: record.keyStatsPl,
      en: record.keyStatsEn,
    },
    recommendedPick: {
      pl: record.recommendedPickPl,
      en: record.recommendedPickEn,
    },
    confidence: record.confidence,
    rationale: {
      pl: record.statsSummaryPl || record.rationalePl,
      en: record.statsSummaryEn || record.rationaleEn,
    },
    valueScore: record.valueScore,
    isTopPick: record.isTopPick,
    isPickOfDay: record.isPickOfDay,
    socialCopy:
      record.igCaptionPl || record.igCaptionEn || record.tiktokScriptPl || record.tiktokScriptEn
        ? {
            igCaption: {
              pl: record.igCaptionPl,
              en: record.igCaptionEn,
            },
            tiktokScript: {
              pl: record.tiktokScriptPl,
              en: record.tiktokScriptEn,
            },
          }
        : undefined,
  };
}
