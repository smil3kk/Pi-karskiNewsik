import { memo, useMemo, useState } from 'react';
import { Activity, Play } from 'lucide-react';
import type { Club, Language, MatchKeyEvent } from '../../types/portal';
import {
  buildGoalSiteMatchUrl,
  buildGoalSiteSearchPhrase,
  copyGoalSearchPhraseSafely,
  getGoalBridgeToastMessage,
} from '../../../services/videoHighlights';
import { ClubCrest } from '../ClubCrest';

export type CenterTimelineFilter = 'all' | 'goals' | 'cards' | 'subs';

interface MatchCenterTimelineProps {
  lang: Language;
  events: MatchKeyEvent[];
  home: Club;
  away: Club;
  homeLogoUrl?: string;
  awayLogoUrl?: string;
  homeColor: string;
  awayColor: string;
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
 * Normalizes ESPN clock values such as "90'+3'" or "45'+2'" into clean "90+3'" / "45+2'" / "24'".
 */
function formatCleanMinute(rawClock: string): string {
  const trimmed = rawClock.trim();
  if (!trimmed || trimmed === '•') return '•';
  const stoppage = trimmed.match(/^(\d+)\s*'?\s*\+\s*(\d+)\s*'?$/);
  if (stoppage) {
    return `${stoppage[1]}+${stoppage[2]}'`;
  }
  const plain = trimmed.match(/^(\d+)\s*'?$/);
  if (plain) {
    return `${plain[1]}'`;
  }
  return trimmed;
}

function parseBaseMinute(clock: string): { base: number; isFirstHalf: boolean } {
  const m = clock.match(/(\d+)/);
  if (!m) return { base: 0, isFirstHalf: true };
  const base = Number.parseInt(m[1], 10);
  if (!Number.isFinite(base)) return { base: 0, isFirstHalf: true };
  return { base, isFirstHalf: base <= 45 };
}

function getEventBadgeMeta(
  ev: MatchKeyEvent,
  lang: Language
): { icon: string; label: string; pillClass: string } {
  if (ev.type === 'goal') {
    const label = ev.isOwnGoal
      ? lang === 'pl'
        ? 'Samobój'
        : 'Own Goal'
      : ev.isPenalty
        ? lang === 'pl'
          ? 'Gol (k.)'
          : 'Goal (P)'
        : lang === 'pl'
          ? 'Gol'
          : 'Goal';
    return {
      icon: '⚽',
      label,
      pillClass:
        'bg-emerald-500/15 border-emerald-500/35 text-emerald-700 dark:text-emerald-300',
    };
  }
  if (ev.type === 'yellow-card') {
    return {
      icon: '🟨',
      label: lang === 'pl' ? 'Żółta' : 'Yellow',
      pillClass:
        'bg-amber-500/15 border-amber-500/35 text-amber-800 dark:text-amber-300',
    };
  }
  if (ev.type === 'red-card') {
    return {
      icon: '🟥',
      label: lang === 'pl' ? 'Czerwona' : 'Red',
      pillClass:
        'bg-rose-500/15 border-rose-500/35 text-rose-700 dark:text-rose-300',
    };
  }
  return {
    icon: '🔄',
    label: lang === 'pl' ? 'Zmiana' : 'Sub',
    pillClass:
      'bg-sky-500/12 border-sky-500/30 text-sky-700 dark:text-sky-300',
  };
}

export const MatchCenterTimeline = memo(function MatchCenterTimeline({
  lang,
  events,
  home,
  away,
  homeLogoUrl,
  awayLogoUrl,
  homeColor,
  awayColor,
  matchState = 'pre',
  customGoalSiteUrl = '',
  onNotify,
  onSelectPlayer,
}: MatchCenterTimelineProps) {
  const [filter, setFilter] = useState<CenterTimelineFilter>('all');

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
    return { all: eventsWithRunningScore.length, goals, cards, subs };
  }, [eventsWithRunningScore]);

  const availableFilters = useMemo(() => {
    const pills: Array<{ id: CenterTimelineFilter; label: string; count: number }> = [
      { id: 'all', label: lang === 'pl' ? 'Wszystkie' : 'All', count: counts.all },
    ];
    if (counts.goals > 0) {
      pills.push({ id: 'goals', label: lang === 'pl' ? '⚽ Gole' : '⚽ Goals', count: counts.goals });
    }
    if (counts.cards > 0) {
      pills.push({ id: 'cards', label: lang === 'pl' ? '🟨 Kartki' : '🟨 Cards', count: counts.cards });
    }
    if (counts.subs > 0) {
      pills.push({ id: 'subs', label: lang === 'pl' ? '🔄 Zmiany' : '🔄 Subs', count: counts.subs });
    }
    return pills;
  }, [counts, lang]);

  const effectiveFilter = availableFilters.some((p) => p.id === filter) ? filter : 'all';

  const filteredEvents = useMemo(() => {
    if (effectiveFilter === 'all') return eventsWithRunningScore;
    if (effectiveFilter === 'goals') {
      return eventsWithRunningScore.filter((e) => e.type === 'goal');
    }
    if (effectiveFilter === 'cards') {
      return eventsWithRunningScore.filter(
        (e) => e.type === 'yellow-card' || e.type === 'red-card'
      );
    }
    return eventsWithRunningScore.filter((e) => e.type === 'substitution');
  }, [eventsWithRunningScore, effectiveFilter]);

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

  if (eventsWithRunningScore.length === 0) {
    return (
      <div
        data-testid="sheet-panel-timeline"
        className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white/70 dark:bg-white/[0.025] px-5 py-10 text-center space-y-2"
      >
        <div className="w-10 h-10 rounded-2xl mx-auto bg-black/[0.05] dark:bg-white/[0.06] flex items-center justify-center text-[#6E6E73] dark:text-[#94A3B8]">
          <Activity className="w-5 h-5" aria-hidden="true" />
        </div>
        <div className="text-sm font-bold text-[#1D1D1F] dark:text-white">
          {lang === 'pl'
            ? 'Brak kluczowych zdarzeń w relacji ESPN'
            : 'No key match events reported yet'}
        </div>
        <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] max-w-sm mx-auto">
          {lang === 'pl'
            ? 'Gole, kartki i zmiany pojawią się na osi czasu natychmiast po publikacji w ESPN.'
            : 'Goals, cards, and substitutions appear here as soon as ESPN publishes them.'}
        </p>
      </div>
    );
  }

  const renderEventCard = (ev: MatchKeyEvent, align: 'left' | 'right') => {
    const isHome = align === 'left';
    const accent = isHome ? homeColor : awayColor;
    const isGoal = ev.type === 'goal';
    const isSub = ev.type === 'substitution';
    const badge = getEventBadgeMeta(ev, lang);

    const perGoalHref = isGoal
      ? buildGoalSiteMatchUrl(customGoalSiteUrl, home.name, away.name, ev.playerName)
      : null;

    return (
      <div
        data-testid={`timeline-card-${ev.teamSide}`}
        className={`relative rounded-2xl border px-3 py-2.5 sm:px-3.5 transition-colors ${
          isHome ? 'text-right' : 'text-left'
        }`}
        style={{
          borderColor: `${accent}3D`,
          backgroundImage: `radial-gradient(ellipse 95% 110% at ${
            isHome ? '92%' : '8%'
          } 50%, ${accent}16 0%, transparent 78%)`,
          backgroundColor: 'rgba(15, 18, 28, 0.03)',
        }}
      >
        {/* Crisp Event Type Pill (⚽ Gol / 🟨 Żółta / 🟥 Czerwona / 🔄 Zmiana) + Running Score */}
        <div
          className={`flex flex-wrap items-center gap-1.5 mb-1.5 ${
            isHome ? 'justify-end' : 'justify-start'
          }`}
        >
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold leading-none ${badge.pillClass}`}
          >
            <span aria-hidden="true">{badge.icon}</span>
            <span>{badge.label}</span>
          </span>

          {isGoal &&
            typeof ev.runningHomeScore === 'number' &&
            typeof ev.runningAwayScore === 'number' && (
              <span
                data-testid="timeline-running-score"
                className="inline-flex items-center px-2 py-0.5 rounded-full bg-black/[0.06] dark:bg-white/[0.11] border border-black/[0.07] dark:border-white/[0.12] font-mono-num tabular-nums text-[10px] font-extrabold text-[#1D1D1F] dark:text-white"
              >
                {ev.runningHomeScore}:{ev.runningAwayScore}
              </span>
            )}
        </div>

        {isSub ? (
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
                className="font-bold text-[#1D1D1F] dark:text-[#F5F5F7] hover:underline decoration-emerald-400/70 underline-offset-2 cursor-pointer truncate"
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
                  <span className="font-bold text-rose-500 dark:text-rose-400 shrink-0">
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
                  <span className="font-bold text-rose-500 dark:text-rose-400 shrink-0">
                    ↓
                  </span>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-1">
            <div
              className={`flex items-center gap-1.5 text-xs ${
                isHome ? 'justify-end' : 'justify-start'
              }`}
            >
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
              </button>
            </div>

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

            {perGoalHref && (
              <div
                className={`pt-0.5 flex ${isHome ? 'justify-end' : 'justify-start'}`}
              >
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
                  <span>{lang === 'pl' ? 'Wideo' : 'Clip'}</span>
                </a>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div data-testid="sheet-panel-timeline" className="space-y-4">
      {/* Compact Event Category Filter Pills (shown when 2+ categories exist) */}
      {availableFilters.length > 2 && (
        <div
          role="group"
          aria-label={lang === 'pl' ? 'Filtruj zdarzenia meczu' : 'Filter match events'}
          data-testid="timeline-filter-pills"
          className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar"
        >
          {availableFilters.map((pill) => {
            const active = effectiveFilter === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                aria-pressed={active}
                data-testid={`timeline-filter-${pill.id}`}
                onClick={() => setFilter(pill.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0 border ${
                  active
                    ? 'bg-[#0A84FF] border-[#0A84FF] text-white shadow-[0_4px_12px_rgba(10,132,255,0.3)]'
                    : 'bg-black/[0.04] dark:bg-white/[0.05] border-black/[0.06] dark:border-white/[0.08] text-[#515154] dark:text-[#CBD5E1] hover:bg-black/[0.07] dark:hover:bg-white/[0.09]'
                }`}
              >
                <span>{pill.label}</span>
                <span
                  className={`font-mono-num tabular-nums text-[10.5px] px-1.5 rounded-full ${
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
      )}

      {/* Team Side Header Legend (Home Left vs Away Right) */}
      <div className="grid grid-cols-[1fr_48px_1fr] sm:grid-cols-[1fr_60px_1fr] items-center gap-2 px-1 text-[11px] font-bold">
        <div className="flex items-center justify-end gap-1.5 min-w-0">
          <span className="truncate" style={{ color: homeColor }}>
            {home.shortName}
          </span>
          <ClubCrest club={home} logoUrl={homeLogoUrl} size="xs" />
        </div>
        <div className="text-center font-mono-num text-[10px] uppercase tracking-wider text-[#86868B]">
          min
        </div>
        <div className="flex items-center justify-start gap-1.5 min-w-0">
          <ClubCrest club={away} logoUrl={awayLogoUrl} size="xs" />
          <span className="truncate" style={{ color: awayColor }}>
            {away.shortName}
          </span>
        </div>
      </div>

      {/* Vertical Center-Split Timeline */}
      <div data-testid="match-sheet-timeline" className="relative py-2 space-y-3">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-px bg-black/[0.10] dark:bg-white/[0.12]"
        />

        {timelineRows.map((row) => {
          if (row.kind === 'divider') {
            return (
              <div
                key={row.id}
                data-testid={row.id}
                className="relative z-10 flex items-center justify-center py-1"
              >
                <span className="px-3.5 py-1 rounded-full bg-[#ECEEF2] dark:bg-[#171B26] border border-black/[0.08] dark:border-white/[0.12] font-mono-num text-[10px] font-extrabold tracking-[0.14em] uppercase text-[#515154] dark:text-[#94A3B8]">
                  {row.label}
                </span>
              </div>
            );
          }

          const ev = row.event;
          const isHome = ev.teamSide === 'home';
          const cleanMinute = formatCleanMinute(ev.minute);

          return (
            <div
              key={ev.id}
              data-testid="match-timeline-row"
              className="relative z-10 grid grid-cols-[1fr_48px_1fr] sm:grid-cols-[1fr_60px_1fr] items-center gap-2 sm:gap-3"
            >
              <div className="min-w-0">
                {isHome ? renderEventCard(ev, 'left') : null}
              </div>

              <div className="flex items-center justify-center">
                <span
                  className={`inline-flex items-center justify-center min-w-[42px] sm:min-w-[48px] px-1.5 py-1 rounded-full font-mono-num tabular-nums text-[10.5px] sm:text-[11px] font-extrabold border ${
                    ev.type === 'goal'
                      ? 'bg-emerald-600 dark:bg-emerald-500 text-white border-emerald-400/50 shadow-[0_2px_10px_rgba(16,185,129,0.35)]'
                      : 'bg-[#F5F5F7] dark:bg-[#141824] text-[#1D1D1F] dark:text-[#E2E8F0] border-black/[0.10] dark:border-white/[0.14]'
                  }`}
                >
                  {cleanMinute}
                </span>
              </div>

              <div className="min-w-0">
                {!isHome ? renderEventCard(ev, 'right') : null}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
});
