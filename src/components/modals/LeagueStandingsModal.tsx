import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, RefreshCw, X } from 'lucide-react';
import type {
  Language,
  LeagueId,
  LeagueStandings,
  StandingZone,
} from '../../types/portal';
import { STANDINGS_LEAGUES } from '../../data/catalog';
import { TRANSLATIONS } from '../../data/translations';
import {
  fetchLeagueStandings,
  readStandingsCache,
} from '../../../services/directFeeds';
import { LeagueLogo } from '../LeagueLogo';
import { TeamCrest } from '../TeamCrest';
import { Shimmer } from '../ui/Skeletons';

interface LeagueStandingsModalProps {
  isOpen: boolean;
  lang: Language;
  initialLeagueId?: Exclude<LeagueId, 'all'>;
  onClose: () => void;
}

function getZoneBarClass(zone: StandingZone): string {
  switch (zone) {
    case 'ucl':
      return 'bg-[#0A84FF]';
    case 'uel':
    case 'uecl':
    case 'playoff':
      return 'bg-[#FFB340]';
    case 'relegation':
      return 'bg-[#FF375F]';
    default:
      return 'bg-transparent';
  }
}


export function LeagueStandingsModal({
  isOpen,
  lang,
  initialLeagueId,
  onClose,
}: LeagueStandingsModalProps) {
  const t = TRANSLATIONS[lang].standingsModal;

  const resolveInitialLeague = useCallback(
    (candidate?: Exclude<LeagueId, 'all'>): Exclude<LeagueId, 'all'> => {
      if (candidate && STANDINGS_LEAGUES.some((l) => l.id === candidate)) {
        return candidate;
      }
      return 'premier-league';
    },
    []
  );

  const [activeLeagueId, setActiveLeagueId] = useState<Exclude<LeagueId, 'all'>>(
    () => resolveInitialLeague(initialLeagueId)
  );
  const [standingsByLeague, setStandingsByLeague] = useState<
    Partial<Record<Exclude<LeagueId, 'all'>, LeagueStandings>>
  >({});
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Sync initial league when modal opens
  useEffect(() => {
    if (isOpen && initialLeagueId) {
      setActiveLeagueId(resolveInitialLeague(initialLeagueId));
    }
  }, [isOpen, initialLeagueId, resolveInitialLeague]);

  // Escape key & scroll lock
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  const loadStandings = useCallback(
    async (leagueId: Exclude<LeagueId, 'all'>, forceRefresh = false) => {
      const leagueMeta = STANDINGS_LEAGUES.find((l) => l.id === leagueId);
      const slug = leagueMeta?.espnSlug;

      if (!forceRefresh && slug) {
        const cached = readStandingsCache(slug);
        if (cached) {
          setStandingsByLeague((prev) => ({ ...prev, [leagueId]: cached }));
          setErrorMsg(null);
          return;
        }
      }

      setIsLoading(true);
      setErrorMsg(null);
      try {
        const data = await fetchLeagueStandings(leagueId, { forceRefresh });
        if (!data || data.entries.length === 0) {
          setErrorMsg(t.empty);
        } else {
          setStandingsByLeague((prev) => ({ ...prev, [leagueId]: data }));
        }
      } catch {
        setErrorMsg(t.errorTitle);
      } finally {
        setIsLoading(false);
      }
    },
    [t.empty, t.errorTitle]
  );

  useEffect(() => {
    if (!isOpen) return;
    if (standingsByLeague[activeLeagueId]) {
      setErrorMsg(null);
      return;
    }
    void loadStandings(activeLeagueId, false);
  }, [isOpen, activeLeagueId, standingsByLeague, loadStandings]);

  if (!isOpen) return null;

  const activeData = standingsByLeague[activeLeagueId] ?? null;
  const activeMeta = STANDINGS_LEAGUES.find((l) => l.id === activeLeagueId);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-6 bg-black/55 backdrop-blur-md ios-backdrop-enter"
      role="dialog"
      aria-modal="true"
      aria-labelledby="standings-modal-title"
      data-testid="standings-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="ios-sheet-enter relative w-full max-w-[calc(100vw-24px)] sm:max-w-3xl max-h-[90dvh] sm:max-h-[86dvh] flex flex-col rounded-[26px] sm:rounded-[28px] bg-[#F5F5F7]/95 dark:bg-[#12131A]/95 backdrop-blur-2xl border border-black/[0.08] dark:border-white/[0.11] shadow-[0_30px_90px_rgba(0,0,0,0.45)] overflow-hidden">
        {/* Mobile iOS Bottom-Sheet Drag Handle */}
        <div
          className="sm:hidden flex justify-center pt-2.5 pb-0.5 shrink-0"
          aria-hidden="true"
        >
          <span
            data-testid="sheet-drag-handle"
            className="w-10 h-1 rounded-full bg-black/20 dark:bg-white/20"
          />
        </div>

        {/* Sticky Apple Sheet Header */}
        <div className="px-5 sm:px-7 pt-3.5 sm:pt-5 pb-4 border-b border-black/[0.07] dark:border-white/[0.08] space-y-4 shrink-0">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-2xl bg-black/[0.045] dark:bg-white/[0.07] border border-black/[0.06] dark:border-white/[0.10] flex items-center justify-center shrink-0">
                <LeagueLogo
                  leagueId={activeLeagueId}
                  logoUrl={activeData?.leagueLogoUrl}
                  name={activeMeta?.name[lang]}
                  size="md"
                />
              </div>
              <div className="min-w-0">
                <h2
                  id="standings-modal-title"
                  className="font-display font-bold text-xl sm:text-2xl tracking-[-0.02em] text-[#1D1D1F] dark:text-[#F5F5F7] truncate"
                >
                  {t.title}
                </h2>
                <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] truncate">
                  {activeData?.title || activeMeta?.name[lang]} · {t.cachedBadge}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void loadStandings(activeLeagueId, true)}
                disabled={isLoading}
                aria-label={t.retry}
                className="w-9 h-9 rounded-full bg-black/[0.05] dark:bg-white/[0.08] hover:bg-black/[0.09] dark:hover:bg-white/[0.14] text-[#515154] dark:text-[#D1D1D6] inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label={t.close}
                data-testid="close-standings-modal"
                className="w-9 h-9 rounded-full bg-black/[0.05] dark:bg-white/[0.08] hover:bg-black/[0.09] dark:hover:bg-white/[0.14] text-[#1D1D1F] dark:text-[#F5F5F7] inline-flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Horizontal League Switcher */}
          <div
            role="tablist"
            aria-label={t.title}
            data-testid="standings-league-switcher"
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar scroll-fade-x pr-6 sm:pr-0 pb-0.5"
          >
            {STANDINGS_LEAGUES.map((league) => {
              const active = league.id === activeLeagueId;
              return (
                <button
                  key={league.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={`standings-league-${league.id}`}
                  onClick={() => setActiveLeagueId(league.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#0A84FF] text-white shadow-[0_4px_14px_rgba(10,132,255,0.35)]'
                      : 'bg-black/[0.05] dark:bg-white/[0.06] text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white hover:bg-black/[0.09] dark:hover:bg-white/[0.11]'
                  }`}
                >
                  <LeagueLogo
                    leagueId={league.id}
                    name={league.name[lang]}
                    size="xs"
                  />
                  <span>{league.name[lang]}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Standings Table Body */}
        <div className="flex-1 overflow-y-auto px-2.5 sm:px-7 py-3 sm:py-4">
          {isLoading && !activeData ? (
            <div className="space-y-2 py-2" aria-busy="true" aria-label={t.loading}>
              {Array.from({ length: 10 }, (_, idx) => (
                <div
                  key={idx}
                  className="h-11 px-3 rounded-xl bg-white/75 dark:bg-white/[0.03] border border-black/[0.05] dark:border-white/[0.06] flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <Shimmer className="w-5 h-3.5 rounded-full shrink-0" />
                    <Shimmer className="w-6 h-6 rounded-full shrink-0" />
                    <Shimmer className="h-3.5 w-32 sm:w-44 rounded-full" />
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <Shimmer className="h-3.5 w-6 rounded-full hidden sm:block" />
                    <Shimmer className="h-3.5 w-6 rounded-full hidden sm:block" />
                    <Shimmer className="h-3.5 w-8 rounded-full" />
                    <Shimmer className="h-4 w-7 rounded-full" />
                  </div>
                </div>
              ))}
            </div>
          ) : errorMsg && !activeData ? (
            <div className="py-12 text-center space-y-4">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-[#FF375F]/15 text-[#FF375F] flex items-center justify-center">
                <AlertTriangle className="w-6 h-6" aria-hidden="true" />
              </div>
              <p className="text-sm font-medium text-[#515154] dark:text-[#A1A1AA]">
                {errorMsg}
              </p>
              <button
                type="button"
                onClick={() => void loadStandings(activeLeagueId, true)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#0A84FF] hover:bg-[#0071E3] text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.retry}</span>
              </button>
            </div>
          ) : activeData ? (
            <div className="overflow-x-auto">
              <table
                data-testid="standings-table"
                className="w-full border-collapse text-left table-fixed sm:table-auto"
              >
                <thead>
                  <tr className="border-b border-black/[0.07] dark:border-white/[0.08] text-[10px] sm:text-[11px] font-semibold text-[#6E6E73] dark:text-[#8E8E93]">
                    <th className="py-2.5 pl-1.5 sm:pl-3 pr-1 sm:pr-2 w-8 sm:w-10">{t.colPos}</th>
                    <th className="py-2.5 px-1 sm:px-2">{t.colClub}</th>
                    <th className="py-2.5 px-1 sm:px-2 text-right w-7 sm:w-12">{t.colPlayed}</th>
                    <th className="py-2.5 px-1 sm:px-2 text-right w-14 sm:w-20">{t.colWdl}</th>
                    <th className="py-2.5 px-1 sm:px-2 text-right w-9 sm:w-14">{t.colGd}</th>
                    <th className="py-2.5 pl-1 sm:pl-2 pr-1.5 sm:pr-3 text-right w-9 sm:w-14">{t.colPts}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.05] dark:divide-white/[0.06] text-[11px] sm:text-sm">
                  {activeData.entries.map((row) => {
                    const gdFormatted =
                      row.goalDiff > 0 ? `+${row.goalDiff}` : String(row.goalDiff);
                    const gdTone =
                      row.goalDiff > 0
                        ? 'text-[#1C8D3E] dark:text-[#30D158]'
                        : row.goalDiff < 0
                        ? 'text-[#D70039] dark:text-[#FF375F]'
                        : 'text-[#6E6E73] dark:text-[#8E8E93]';

                    return (
                      <tr
                        key={`${activeData.slug}-${row.teamId}-${row.rank}`}
                        data-testid="standings-row"
                        className="hover:bg-black/[0.03] dark:hover:bg-white/[0.04] transition-colors"
                      >
                        <td className="py-2.5 pl-1 sm:pl-2 pr-1 sm:pr-2 font-mono-num tabular-nums font-bold text-[#1D1D1F] dark:text-[#F5F5F7]">
                          <div className="flex items-center gap-1.5 sm:gap-2">
                            <span
                              className={`w-1 h-4 sm:h-5 rounded-full shrink-0 ${getZoneBarClass(
                                row.zone
                              )}`}
                              title={row.noteDescription || undefined}
                              aria-hidden="true"
                            />
                            <span>{row.rank}</span>
                          </div>
                        </td>
                        <td className="py-2.5 px-1 sm:px-2">
                          <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
                            <TeamCrest
                              name={row.teamName}
                              shortName={row.shortName}
                              logoUrl={row.logoUrl}
                              size="sm"
                            />
                            <span className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                              {row.teamName}
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-1 sm:px-2 text-right font-mono-num tabular-nums text-[#515154] dark:text-[#A1A1AA]">
                          {row.played}
                        </td>
                        <td className="py-2.5 px-1 sm:px-2 text-right font-mono-num tabular-nums text-[#515154] dark:text-[#A1A1AA] whitespace-nowrap">
                          {row.wins}-{row.draws}-{row.losses}
                        </td>
                        <td
                          className={`py-2.5 px-1 sm:px-2 text-right font-mono-num tabular-nums font-semibold ${gdTone}`}
                        >
                          {gdFormatted}
                        </td>
                        <td className="py-2.5 pl-1 sm:pl-2 pr-1.5 sm:pr-3 text-right font-mono-num tabular-nums font-extrabold text-[#1D1D1F] dark:text-white">
                          {row.points}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>

        {/* Zone Color Legend Footer (no hue-only signaling) */}
        <div className="px-5 sm:px-7 py-3.5 border-t border-black/[0.07] dark:border-white/[0.08] bg-black/[0.02] dark:bg-white/[0.02] flex flex-wrap items-center justify-between gap-3 text-[11px] text-[#6E6E73] dark:text-[#8E8E93] shrink-0">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-1.5 h-3.5 rounded-full bg-[#0A84FF]" aria-hidden="true" />
              <span>{t.legendUcl}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-1.5 h-3.5 rounded-full bg-[#FFB340]" aria-hidden="true" />
              <span>{t.legendEurope}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-1.5 h-3.5 rounded-full bg-[#FF375F]" aria-hidden="true" />
              <span>{t.legendRelegation}</span>
            </span>
          </div>
          <span className="font-mono-num tabular-nums">ESPN Live</span>
        </div>
      </div>
    </div>
  );
}
