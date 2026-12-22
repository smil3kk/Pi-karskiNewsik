import { memo, useEffect, useState } from 'react';
import { ChevronRight, Timer } from 'lucide-react';
import type { Language, MatchPick } from '../../types/portal';
import { CLUBS_BY_ID } from '../../data/catalog';
import { TRANSLATIONS } from '../../data/translations';
import { resolveClubDisplay } from '../../utils/clubResolver';
import { formatHitCountdownClock } from '../../utils/homeWidgets';
import { triggerHaptic } from '../../utils/haptics';
import { ClubCrest } from '../ClubCrest';

interface HitCountdownPillProps {
  match: MatchPick | null;
  lang: Language;
  onOpenMatch: (pick: MatchPick) => void;
}

/**
 * "Zegar do Hitu Dnia" — Ultra-clean Apple Liquid Glass live countdown pill.
 * Keeps its own 1-second tick isolated inside this component (auto-pauses when
 * tab is hidden) so the rest of the Home page never re-renders at 1Hz.
 */
export const HitCountdownPill = memo(function HitCountdownPill({
  match,
  lang,
  onOpenMatch,
}: HitCountdownPillProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const isUpcoming = Boolean(match && match.matchState !== 'in' && match.matchState !== 'post');

  useEffect(() => {
    if (!isUpcoming) return;

    let timer: number | null = null;
    const start = () => {
      if (timer !== null) return;
      timer = window.setInterval(() => {
        if (!document.hidden) setNowMs(Date.now());
      }, 1000);
    };
    const stop = () => {
      if (timer !== null) {
        window.clearInterval(timer);
        timer = null;
      }
    };

    if (typeof document === 'undefined' || !document.hidden) {
      start();
    }

    const handleVisibility = () => {
      if (document.hidden) {
        stop();
      } else {
        setNowMs(Date.now());
        start();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      stop();
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [isUpcoming]);

  if (!match) return null;

  const t = TRANSLATIONS[lang];
  const home = resolveClubDisplay(
    match.homeClubId,
    match.homeTeamName,
    CLUBS_BY_ID,
    lang
  );
  const away = resolveClubDisplay(
    match.awayClubId,
    match.awayTeamName,
    CLUBS_BY_ID,
    lang
  );
  const clock = formatHitCountdownClock(match, nowMs, lang);
  const isLive = clock.mode === 'live';

  const homeLabel = home.shortName || home.name;
  const awayLabel = away.shortName || away.name;

  return (
    <button
      type="button"
      data-testid="hit-countdown-pill"
      aria-label={`${t.home.hitCountdownAria}: ${home.name} vs ${away.name}`}
      onClick={() => {
        triggerHaptic(10);
        onOpenMatch(match);
      }}
      className={`w-full sm:w-auto max-w-full min-h-[42px] inline-flex items-center justify-between sm:justify-start gap-2.5 px-4 py-2 rounded-full glass-card border transition-all active:scale-[0.99] cursor-pointer group ${
        isLive
          ? 'border-[#FF375F]/40 dark:border-[#FF375F]/45 hover:border-[#FF375F]/65 shadow-[0_8px_24px_-14px_rgba(255,55,95,0.45)]'
          : 'border-black/[0.08] dark:border-white/[0.1] hover:border-[#0A84FF]/45 dark:hover:border-[#0A84FF]/50 shadow-[0_8px_24px_-16px_rgba(15,23,42,0.22)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_10px_28px_-16px_rgba(0,0,0,0.75)]'
      }`}
    >
      {/* Left: Matchup Crests + Team Names / Live Score */}
      <span className="inline-flex items-center gap-2 min-w-0">
        <ClubCrest club={home} logoUrl={match.homeLogoUrl} size="xs" />
        <span className="text-xs sm:text-[13px] font-semibold text-[#1D1D1F] dark:text-white truncate max-w-[76px] sm:max-w-[110px]">
          <span className="sm:hidden">{homeLabel}</span>
          <span className="hidden sm:inline">{home.name}</span>
        </span>

        {isLive ? (
          <span className="px-1.5 py-0.5 rounded-md bg-[#FF375F]/15 text-[#D70039] dark:text-[#FF6482] font-mono-num tabular-nums text-[11px] font-bold shrink-0">
            {match.homeScore ?? '0'}:{match.awayScore ?? '0'}
          </span>
        ) : (
          <span className="text-[11px] font-medium text-[#86868B] dark:text-[#8E8E93] shrink-0">
            vs
          </span>
        )}

        <ClubCrest club={away} logoUrl={match.awayLogoUrl} size="xs" />
        <span className="text-xs sm:text-[13px] font-semibold text-[#1D1D1F] dark:text-white truncate max-w-[76px] sm:max-w-[110px]">
          <span className="sm:hidden">{awayLabel}</span>
          <span className="hidden sm:inline">{away.name}</span>
        </span>
      </span>

      <span className="text-black/20 dark:text-white/20 shrink-0" aria-hidden="true">
        •
      </span>

      {/* Right: Ticking Tabular Countdown or Pulsing Coral Live Minute */}
      <span className="inline-flex items-center gap-1.5 shrink-0">
        {isLive ? (
          <span
            data-testid="hit-countdown-live-clock"
            className="inline-flex items-center gap-1.5 text-xs font-bold tracking-tight text-[#D70039] dark:text-[#FF6482] font-mono-num tabular-nums whitespace-nowrap"
          >
            <span className="relative flex h-2 w-2 shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#FF375F] opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[#FF375F]" />
            </span>
            <span>
              {clock.prefix}
              {clock.clockText ? ` ${clock.clockText}` : ''}
            </span>
          </span>
        ) : (
          <span
            data-testid="hit-countdown-timer"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#515154] dark:text-[#D1D1D6] whitespace-nowrap"
          >
            <Timer
              className="w-3.5 h-3.5 text-[#0A84FF] shrink-0 hidden sm:block"
              aria-hidden="true"
            />
            <span>{clock.prefix}</span>
            <span className="font-mono-num tabular-nums font-bold text-[#0071E3] dark:text-[#5AC8FA]">
              {clock.clockText}
            </span>
          </span>
        )}

        <ChevronRight
          className="w-3.5 h-3.5 text-[#86868B] dark:text-[#8E8E93] group-hover:text-[#0A84FF] group-hover:translate-x-0.5 transition-all shrink-0"
          aria-hidden="true"
        />
      </span>
    </button>
  );
});
