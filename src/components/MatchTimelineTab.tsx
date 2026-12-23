import { memo, useMemo, useState } from 'react';
import { Activity, Play } from 'lucide-react';
import type { Club, Language, MatchKeyEvent } from '../types/portal';
import { getClubAccent } from '../utils/clubColors';
import {
  buildGoalSiteMatchUrl,
  buildGoalSiteSearchPhrase,
  copyGoalSearchPhraseSafely,
  getGoalBridgeToastMessage,
} from '../../services/videoHighlights';
import { ClubCrest } from './ClubCrest';

export type TimelineFilter = 'all' | 'goals' | 'cards' | 'subs';

interface MatchTimelineTabProps {
  lang: Language;
  events: MatchKeyEvent[];
  home: Club;
  away: Club;
  homeLogoUrl?: string;
  awayLogoUrl?: string;
  matchState?: 'pre' | 'in' | 'post';
  customGoalSiteUrl?: string;
  onNotify?: (text: string, tone?: 'sapphire' | 'gold') => void;
  onSelectPlayer: (args: {
    playerName: string;
    athleteId?: string;
    teamSide: 'home' | 'away';
  }) => void;
}

/**
 * Extracts base regulation minute (e.g. "45'+2'" -> 45, "67'" -> 67, "90'+4'" -> 90)
 * so we know reliably whether an event occurred in the 1st half (<= 45) or 2nd half (> 45).
 */
function parseBaseMinute(clock: string): { base: number; isFirstHalf: boolean } {
  const m = clock.match(/(\d+)/);
  if (!m) return { base: 0, isFirstHalf: true };
  const base = Number.parseInt(m[1], 10);
  if (!Number.isFinite(base)) return { base: 0, isFirstHalf: true };
  // "45'+3'" is still first half; "46'" is second half
  const isFirstHalf = base <= 45;
  return { base, isFirstHalf };
}

export const MatchTimelineTab = memo(function MatchTimelineTab({
  lang,
  events,
  home,
  away,
  homeLogoUrl,
  awayLogoUrl,
  matchState = 'pre',
  customGoalSiteUrl = '',
  onNotify,
  onSelectPlayer,
}: MatchTimelineTabProps) {
  const [filter, setFilter] = useState<TimelineFilter>('all');

  const homeAccent = getClubAccent(home.id, home.name, home.primaryColor);
  const rawAwayAccent = getClubAccent(away.id, away.name, away.primaryColor);
  const awayAccent =
    rawAwayAccent.toLowerCase() === homeAccent.toLowerCase()
      ? '#FFB340'
      : rawAwayAccent;

  // Ensure every goal carries a running score even if hydrated from legacy cache
  const eventsWithRunningScore = useMemo(() => {
    let h = 0;
    let a = 0;
    return events.map((ev) => {
      if (ev.type !== 'goal') return ev;
      if (
        typeof ev.runningHomeScore === 'number' &&
        typeof ev.runningAwayScore === 'number'
      ) {
        h = ev.runningHomeScore;
        a = ev.runningAwayScore;
        return ev;
      }
      if (ev.teamSide === 'home') h += 1;
      else a += 1;
      return { ...ev, runningHomeScore: h, runningAwayScore: a };
    });
  }, [events]);

  const counts = useMemo(() => {
    let goals = 0;
    let cards = 0;
    let subs = 0;
    for (const ev of eventsWithRunningScore) {
      if (ev.type === 'goal') goals += 1;
      else if (ev.type === 'yellow-card' || ev.type === 'red-card') cards += 1;
      else if (ev.type === 'substitution') subs += 1;
    }
    return {
      all: eventsWithRunningScore.length,
      goals,
      cards,
      subs,
    };
  }, [eventsWithRunningScore]);

  const filteredEvents = useMemo(() => {
    if (filter === 'all') return eventsWithRunningScore;
    if (filter === 'goals') {
      return eventsWithRunningScore.filter((e) => e.type === 'goal');
    }
    if (filter === 'cards') {
      return eventsWithRunningScore.filter(
        (e) => e.type === 'yellow-card' || e.type === 'red-card'
      );
    }
    return eventsWithRunningScore.filter((e) => e.type === 'substitution');
  }, [eventsWithRunningScore, filter]);

  // Build timeline items inserting "PRZERWA" divider between 1st half (<=45) and 2nd half (>45)
  const timelineRows = useMemo(() => {
    const items: Array<
      | { kind: 'event'; event: MatchKeyEvent }
      | { kind: 'divider'; id: string; label: string }
    > = [];

    let hasFirstHalf = false;
    let insertedHalftime = false;

    for (const ev of filteredEvents) {
      const { isFirstHalf } = parseBaseMinute(ev.minute);
      if (isFirstHalf) {
        hasFirstHalf = true;
      } else if (hasFirstHalf && !insertedHalftime) {
        items.push({
          kind: 'divider',
          id: 'divider-halftime',
          label: lang === 'pl' ? 'PRZERWA' : 'HALF-TIME',
        });
        insertedHalftime = true;
      }
      items.push({ kind: 'event', event: ev });
    }

    if (matchState === 'post' && filteredEvents.length > 0) {
      items.push({
        kind: 'divider',
        id: 'divider-fulltime',
        label: lang === 'pl' ? 'KONIEC MECZU' : 'FULL-TIME',
      });
    }

    return items;
  }, [filteredEvents, matchState, lang]);

  const isPreMatch = matchState !== 'in' && matchState !== 'post';

  if (isPreMatch || eventsWithRunningScore.length === 0) {
    return (
      <div
        data-testid="sheet-panel-timeline"
        className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white/70 dark:bg-white/[0.025] px-5 py-10 text-center space-y-2"
      >
        <div className="w-10 h-10 rounded-2xl mx-auto bg-black/[0.05] dark:bg-white/[0.06] flex items-center justify-center text-[#6E6E73] dark:text-[#94A3B8]">
          <Activity className="w-5 h-5" aria-hidden="true" />
        </div>
        <div className="text-sm font-bold text-[#1D1D1F] dark:text-white">
          {isPreMatch
            ? lang === 'pl'
              ? 'Mecz jeszcze się nie rozpoczął'
              : 'Match has not started yet'
            : lang === 'pl'
              ? 'Brak kluczowych zdarzeń w relacji ESPN'
              : 'No key match events reported yet'}
        </div>
        <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] max-w-sm mx-auto">
          {isPreMatch
            ? lang === 'pl'
              ? 'Oś czasu z golami, kartkami i zmianami pojawi się automatycznie po pierwszym gwizdku.'
              : 'Goals, cards, and substitutions will appear here automatically after kickoff.'
            : lang === 'pl'
              ? 'Gole, kartki i zmiany pojawią się tutaj natychmiast po aktualizacji danych ESPN.'
              : 'Goals, cards, and substitutions appear as soon as ESPN publishes them.'}
        </p>
      </div>
    );
  }

  const renderEventCard = (ev: MatchKeyEvent, align: 'left' | 'right') => {
    const isHome = align === 'left';
    const accent = isHome ? homeAccent : awayAccent;
    const isGoal = ev.type === 'goal';
    const isSub = ev.type === 'substitution';
    const icon =
      ev.type === 'goal'
        ? '⚽'
        : ev.type === 'yellow-card'
          ? '🟨'
          : ev.type === 'red-card'
            ? '🟥'
            : '🔄';

    const perGoalHref = isGoal
      ? buildGoalSiteMatchUrl(
          customGoalSiteUrl,
          home.name,
          away.name,
          ev.playerName
        )
      : null;

    return (
      <div
        data-testid={`timeline-card-${ev.teamSide}`}
        className={`relative rounded-2xl border px-3 py-2.5 sm:px-3.5 sm:py-2.5 transition-all duration-150 ${
          isHome ? 'text-right' : 'text-left'
        }`}
        style={{
          borderColor: `${accent}3D`,
          backgroundImage: `radial-gradient(ellipse 95% 110% at ${
            isHome ? '90%' : '10%'
          } 50%, ${accent}17 0%, transparent 78%)`,
          backgroundColor: 'rgba(15, 18, 28, 0.03)',
        }}
      >
        {isSub ? (
          /* Clean Substitution Card: incoming (↑ emerald) & outgoing (↓ rose/muted) */
          <div className="space-y-1">
            <div
              className={`flex items-center gap-1.5 text-xs ${
                isHome ? 'justify-end' : 'justify-start'
              }`}
            >
              {!isHome && (
                <span className="font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                  ↑
                </span>
              )}
              <button
                type="button"
                data-testid="timeline-player-btn"
                onClick={() =>
                  onSelectPlayer({
                    playerName: ev.playerName,
                    athleteId: ev.playerId,
                    teamSide: ev.teamSide,
                  })
                }
                className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] hover:underline decoration-emerald-400/70 underline-offset-2 cursor-pointer truncate"
              >
                {ev.playerName}
              </button>
              {isHome && (
                <span className="font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                  ↑
                </span>
              )}
            </div>

            {ev.secondaryPlayerName && (
              <div
                className={`flex items-center gap-1.5 text-[11px] text-[#6E6E73] dark:text-[#94A3B8] ${
                  isHome ? 'justify-end' : 'justify-start'
                }`}
              >
                {!isHome && (
                  <span className="font-bold text-rose-500/85 dark:text-rose-400/85 shrink-0">
                    ↓
                  </span>
                )}
                <button
                  type="button"
                  data-testid="timeline-player-btn"
                  onClick={() =>
                    onSelectPlayer({
                      playerName: ev.secondaryPlayerName!,
                      athleteId: ev.secondaryPlayerId,
                      teamSide: ev.teamSide,
                    })
                  }
                  className="hover:text-[#1D1D1F] dark:hover:text-white hover:underline underline-offset-2 cursor-pointer truncate"
                >
                  {ev.secondaryPlayerName}
                </button>
                {isHome && (
                  <span className="font-bold text-rose-500/85 dark:text-rose-400/85 shrink-0">
                    ↓
                  </span>
                )}
              </div>
            )}
          </div>
        ) : (
          /* Goal or Card Event */
          <div className="space-y-1.5">
            <div
              className={`flex items-center gap-1.5 text-xs ${
                isHome ? 'justify-end' : 'justify-start'
              }`}
            >
              {!isHome && (
                <span className="text-xs shrink-0" aria-hidden="true">
                  {icon}
                </span>
              )}
              <button
                type="button"
                data-testid="timeline-player-btn"
                onClick={() =>
                  onSelectPlayer({
                    playerName: ev.playerName,
                    athleteId: ev.playerId,
                    teamSide: ev.teamSide,
                  })
                }
                className="font-bold text-[#1D1D1F] dark:text-white hover:underline decoration-white/60 underline-offset-2 cursor-pointer truncate"
              >
                {ev.playerName}
                {ev.isPenalty ? (lang === 'pl' ? ' (k.)' : ' (P)') : ''}
                {ev.isOwnGoal ? (lang === 'pl' ? ' (sam.)' : ' (OG)') : ''}
              </button>
              {isHome && (
                <span className="text-xs shrink-0" aria-hidden="true">
                  {icon}
                </span>
              )}
            </div>

            {/* Assist line when ESPN provides it */}
            {isGoal && ev.assistPlayerName && (
              <div
                className={`text-[11px] text-[#6E6E73] dark:text-[#94A3B8] flex items-center gap-1 ${
                  isHome ? 'justify-end' : 'justify-start'
                }`}
              >
                <span className="opacity-75 shrink-0">
                  {lang === 'pl' ? 'Asysta:' : 'Assist:'}
                </span>
                <button
                  type="button"
                  data-testid="timeline-player-btn"
                  onClick={() =>
                    onSelectPlayer({
                      playerName: ev.assistPlayerName!,
                      athleteId: ev.assistPlayerId,
                      teamSide: ev.teamSide,
                    })
                  }
                  className="font-medium text-[#515154] dark:text-[#CBD5E1] hover:text-[#1D1D1F] dark:hover:text-white hover:underline underline-offset-2 cursor-pointer truncate"
                >
                  {ev.assistPlayerName}
                </button>
              </div>
            )}

            {/* Running Score Pill + ▶ Gol video bridge on Goal Events */}
            {isGoal && (
              <div
                className={`flex flex-wrap items-center gap-1.5 pt-0.5 ${
                  isHome ? 'justify-end' : 'justify-start'
                }`}
              >
                {typeof ev.runningHomeScore === 'number' &&
                  typeof ev.runningAwayScore === 'number' && (
                    <span
                      data-testid="timeline-running-score"
                      className="inline-flex items-center px-2 py-0.5 rounded-full bg-black/[0.06] dark:bg-white/[0.10] border border-black/[0.07] dark:border-white/[0.12] font-mono-num tabular-nums text-[10.5px] font-extrabold text-[#1D1D1F] dark:text-white"
                    >
                      {ev.runningHomeScore} : {ev.runningAwayScore}
                    </span>
                  )}

                {perGoalHref && (
                  <a
                    href={perGoalHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="goal-event-bridge-link"
                    onClick={() => {
                      const phrase = buildGoalSiteSearchPhrase({
                        homeTeamName: home.name,
                        awayTeamName: away.name,
                        scorerName: ev.playerName,
                      });
                      void copyGoalSearchPhraseSafely(phrase);
                      onNotify?.(
                        getGoalBridgeToastMessage(lang, customGoalSiteUrl),
                        'sapphire'
                      );
                    }}
                    aria-label={
                      lang === 'pl'
                        ? `Obejrzyj gol ${ev.playerName} w nowej karcie`
                        : `Watch ${ev.playerName} goal in a new tab`
                    }
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/12 hover:bg-emerald-500/22 border border-emerald-500/30 text-[10.5px] font-bold text-emerald-700 dark:text-emerald-400 transition-colors whitespace-nowrap"
                  >
                    <Play className="w-2.5 h-2.5 fill-current shrink-0" aria-hidden="true" />
                    <span>{lang === 'pl' ? 'Gol' : 'Goal'}</span>
                  </a>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div data-testid="sheet-panel-timeline" className="space-y-4">
      {/* Quick Filter Pills */}
      <div
        role="tablist"
        aria-label={lang === 'pl' ? 'Filtruj zdarzenia meczu' : 'Filter match events'}
        data-testid="timeline-filter-pills"
        className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar"
      >
        {(
          [
            { id: 'all', label: lang === 'pl' ? 'Wszystkie' : 'All', count: counts.all },
            { id: 'goals', label: lang === 'pl' ? 'Gole' : 'Goals', count: counts.goals },
            { id: 'cards', label: lang === 'pl' ? 'Kartki' : 'Cards', count: counts.cards },
            { id: 'subs', label: lang === 'pl' ? 'Zmiany' : 'Subs', count: counts.subs },
          ] as const
        ).map((pill) => {
          const active = filter === pill.id;
          return (
            <button
              key={pill.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`timeline-filter-${pill.id}`}
              onClick={() => setFilter(pill.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0 border ${
                active
                  ? 'bg-[#0A84FF] border-[#0A84FF] text-white shadow-[0_4px_12px_rgba(10,132,255,0.32)]'
                  : 'bg-black/[0.04] dark:bg-white/[0.05] border-black/[0.06] dark:border-white/[0.08] text-[#515154] dark:text-[#CBD5E1] hover:bg-black/[0.07] dark:hover:bg-white/[0.09]'
              }`}
            >
              <span>{pill.label}</span>
              <span
                className={`font-mono-num tabular-nums text-[10.5px] px-1.5 py-0.2 rounded-full ${
                  active
                    ? 'bg-white/20 text-white'
                    : 'bg-black/[0.06] dark:bg-white/[0.08] text-[#6E6E73] dark:text-[#94A3B8]'
                }`}
              >
                {pill.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Team Side Header Legend (Home Left vs Away Right) */}
      <div className="grid grid-cols-[1fr_44px_1fr] sm:grid-cols-[1fr_56px_1fr] items-center gap-2 px-1 text-[11px] font-bold">
        <div className="flex items-center justify-end gap-1.5 min-w-0">
          <span
            className="truncate"
            style={{ color: homeAccent }}
          >
            {home.shortName}
          </span>
          <ClubCrest club={home} logoUrl={homeLogoUrl} size="xs" />
        </div>
        <div className="text-center font-mono-num text-[10px] uppercase tracking-wider text-[#86868B]">
          min
        </div>
        <div className="flex items-center justify-start gap-1.5 min-w-0">
          <ClubCrest club={away} logoUrl={awayLogoUrl} size="xs" />
          <span
            className="truncate"
            style={{ color: awayAccent }}
          >
            {away.shortName}
          </span>
        </div>
      </div>

      {filteredEvents.length === 0 ? (
        <div className="rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-white/60 dark:bg-white/[0.025] py-8 px-4 text-center text-xs text-[#6E6E73] dark:text-[#8E8E93]">
          {lang === 'pl'
            ? 'Brak zdarzeń w wybranej kategorii.'
            : 'No events in this filter category.'}
        </div>
      ) : (
        /* Split Left-vs-Right Vertical Timeline */
        <div
          data-testid="match-sheet-timeline"
          className="relative py-2 space-y-3"
        >
          {/* Subtle Central Vertical Axis */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-px bg-black/[0.09] dark:bg-white/[0.10]"
          />

          {timelineRows.map((row) => {
            if (row.kind === 'divider') {
              return (
                <div
                  key={row.id}
                  data-testid={row.id}
                  className="relative z-10 flex items-center justify-center py-1"
                >
                  <span className="px-3.5 py-1 rounded-full bg-[#ECEEF2] dark:bg-[#171B26] border border-black/[0.08] dark:border-white/[0.12] font-mono-num text-[10px] font-extrabold tracking-[0.14em] uppercase text-[#515154] dark:text-[#94A3B8] shadow-xs">
                    {row.label}
                  </span>
                </div>
              );
            }

            const ev = row.event;
            const isHome = ev.teamSide === 'home';

            return (
              <div
                key={ev.id}
                data-testid="match-timeline-row"
                className="relative z-10 grid grid-cols-[1fr_44px_1fr] sm:grid-cols-[1fr_56px_1fr] items-center gap-2 sm:gap-3"
              >
                {/* LEFT COLUMN: HOME EVENTS */}
                <div className="min-w-0">
                  {isHome ? renderEventCard(ev, 'left') : null}
                </div>

                {/* CENTER MINUTE PILL */}
                <div className="flex items-center justify-center">
                  <span
                    className={`inline-flex items-center justify-center min-w-[38px] sm:min-w-[44px] px-1.5 py-1 rounded-full font-mono-num tabular-nums text-[10.5px] sm:text-[11px] font-extrabold border shadow-xs ${
                      ev.type === 'goal'
                        ? 'bg-[#1D1D1F] dark:bg-white text-white dark:text-[#090B10] border-transparent'
                        : 'bg-[#F5F5F7] dark:bg-[#141824] text-[#1D1D1F] dark:text-[#E2E8F0] border-black/[0.10] dark:border-white/[0.14]'
                    }`}
                  >
                    {ev.minute}
                  </span>
                </div>

                {/* RIGHT COLUMN: AWAY EVENTS */}
                <div className="min-w-0">
                  {!isHome ? renderEventCard(ev, 'right') : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
});
