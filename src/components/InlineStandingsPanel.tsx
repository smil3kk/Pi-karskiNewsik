import { lazy, memo, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import type {
  Language,
  LeagueId,
  LeagueStandings,
  MatchPick,
  NewsArticle,
  StandingRow,
  StandingZone,
} from '../types/portal';
import { STANDINGS_LEAGUES } from '../data/catalog';
import { TRANSLATIONS } from '../data/translations';
import {
  fetchLeagueStandings,
  readStandingsCache,
} from '../../services/directFeeds';
import {
  isFollowedStandingsClub,
  resolveStandingsClubId,
} from '../../services/standingsEngine';
import { getClubAccent } from '../utils/clubColors';
import { isAbortError } from '../utils/safeStorage';
import { LeagueLogo } from './LeagueLogo';
import { TeamCrest } from './TeamCrest';
import { SectionErrorBoundary } from './ui/SectionErrorBoundary';
import { Shimmer } from './ui/Skeletons';
import type { ClubProfileSelection } from './modals/ClubProfileModal';

const ClubProfileModal = lazy(() => import('./modals/ClubProfileModal'));

interface InlineStandingsPanelProps {
  lang: Language;
  initialLeagueId?: Exclude<LeagueId, 'all'>;
  picks?: MatchPick[];
  articles?: NewsArticle[];
  followedClubIds?: string[];
  onToggleFollowClub?: (clubId: string) => void;
  onOpenMatch?: (pick: MatchPick) => void;
  onOpenArticle?: (article: NewsArticle) => void;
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

export const InlineStandingsPanel = memo(function InlineStandingsPanel({
  lang,
  initialLeagueId,
  picks = [],
  articles = [],
  followedClubIds = [],
  onToggleFollowClub,
  onOpenMatch,
  onOpenArticle,
}: InlineStandingsPanelProps) {
  const t = TRANSLATIONS[lang].standingsModal;

  const resolveInitial = (candidate?: Exclude<LeagueId, 'all'>): Exclude<LeagueId, 'all'> => {
    if (candidate && STANDINGS_LEAGUES.some((l) => l.id === candidate)) {
      return candidate;
    }
    return 'premier-league';
  };

  const [activeLeagueId, setActiveLeagueId] = useState<Exclude<LeagueId, 'all'>>(
    () => resolveInitial(initialLeagueId)
  );
  const [standingsByLeague, setStandingsByLeague] = useState<
    Partial<Record<Exclude<LeagueId, 'all'>, LeagueStandings>>
  >({});
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedClubRow, setSelectedClubRow] = useState<StandingRow | null>(null);
  const reqSeqRef = useRef(0);
  const activeControllerRef = useRef<AbortController | null>(null);

  const loadStandings = useCallback(
    async (
      leagueId: Exclude<LeagueId, 'all'>,
      forceRefresh = false,
      externalController?: AbortController
    ) => {
      const leagueMeta = STANDINGS_LEAGUES.find((l) => l.id === leagueId);
      const slug = leagueMeta?.espnSlug;

      activeControllerRef.current?.abort();
      const controller = externalController ?? new AbortController();
      activeControllerRef.current = controller;
      const seq = ++reqSeqRef.current;

      if (!forceRefresh && slug) {
        const cached = readStandingsCache(slug);
        if (cached) {
          if (reqSeqRef.current === seq && !controller.signal.aborted) {
            setStandingsByLeague((prev) => ({ ...prev, [leagueId]: cached }));
            setErrorMsg(null);
            setIsLoading(false);
          }
          return;
        }
      }

      setIsLoading(true);
      setErrorMsg(null);
      try {
        const data = await fetchLeagueStandings(leagueId, { forceRefresh });
        if (controller.signal.aborted || reqSeqRef.current !== seq) return;
        if (!data || data.entries.length === 0) {
          setErrorMsg(t.empty);
        } else {
          setStandingsByLeague((prev) => ({ ...prev, [leagueId]: data }));
        }
      } catch (err) {
        if (controller.signal.aborted || reqSeqRef.current !== seq || isAbortError(err)) {
          return;
        }
        setErrorMsg(t.errorTitle);
      } finally {
        if (!controller.signal.aborted && reqSeqRef.current === seq) {
          setIsLoading(false);
        }
      }
    },
    [t.empty, t.errorTitle]
  );

  useEffect(() => {
    if (standingsByLeague[activeLeagueId]) {
      activeControllerRef.current?.abort();
      setErrorMsg(null);
      setIsLoading(false);
      return;
    }
    const controller = new AbortController();
    void loadStandings(activeLeagueId, false, controller);
    return () => {
      controller.abort();
    };
  }, [activeLeagueId, standingsByLeague, loadStandings]);

  const activeData = standingsByLeague[activeLeagueId] ?? null;
  const activeMeta = STANDINGS_LEAGUES.find((l) => l.id === activeLeagueId);

  return (
    <section
      aria-label={t.title}
      data-testid="inline-standings-panel"
      className="rounded-[24px] glass-card overflow-hidden"
    >
      {/* League Switcher Header */}
      <div className="px-4 sm:px-6 py-4 border-b border-black/[0.06] dark:border-white/[0.06] space-y-3.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <LeagueLogo
              leagueId={activeLeagueId}
              logoUrl={activeData?.leagueLogoUrl}
              name={activeMeta?.name[lang]}
              size="sm"
            />
            <div className="min-w-0">
              <h2 className="font-display font-bold text-base sm:text-lg tracking-[-0.02em] text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                {activeData?.title || activeMeta?.name[lang]}
              </h2>
              <p className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93] truncate">
                {t.subtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void loadStandings(activeLeagueId, true)}
            disabled={isLoading}
            aria-label={t.retry}
            className="w-9 h-9 rounded-full bg-black/[0.05] dark:bg-white/[0.08] hover:bg-black/[0.09] dark:hover:bg-white/[0.14] text-[#515154] dark:text-[#D1D1D6] inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50 shrink-0"
          >
            <RefreshCw
              className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
          </button>
        </div>

        <div
          role="tablist"
          aria-label={t.title}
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
                data-testid={`inline-standings-league-${league.id}`}
                onClick={() => setActiveLeagueId(league.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#0A84FF] text-white shadow-[0_4px_14px_rgba(10,132,255,0.34)]'
                    : 'bg-black/[0.045] dark:bg-white/[0.06] text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
                }`}
              >
                <LeagueLogo leagueId={league.id} name={league.name[lang]} size="xs" />
                <span>{league.name[lang]}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Table Body */}
      <div className="px-3 sm:px-6 py-3">
        {isLoading && !activeData ? (
          <div className="space-y-2 py-2" aria-busy="true" aria-label={t.loading}>
            {Array.from({ length: 10 }, (_, idx) => (
              <div
                key={idx}
                className="h-11 px-3 rounded-xl bg-black/[0.025] dark:bg-white/[0.03] flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 flex-1">
                  <Shimmer className="w-5 h-3.5 rounded-full" />
                  <Shimmer className="w-6 h-6 rounded-full" />
                  <Shimmer className="h-3.5 w-36 rounded-full" />
                </div>
                <Shimmer className="h-4 w-12 rounded-full" />
              </div>
            ))}
          </div>
        ) : errorMsg && !activeData ? (
          <div className="py-12 text-center space-y-4">
            <AlertTriangle className="w-7 h-7 mx-auto text-[#FF375F]" aria-hidden="true" />
            <p className="text-sm text-[#515154] dark:text-[#A1A1AA]">{errorMsg}</p>
            <button
              type="button"
              onClick={() => void loadStandings(activeLeagueId, true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#0A84FF] text-white text-xs font-semibold cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.retry}</span>
            </button>
          </div>
        ) : activeData ? (
          <div className="overflow-x-auto">
            <table
              data-testid="inline-standings-table"
              className="w-full border-collapse text-left"
            >
              <thead>
                <tr className="border-b border-black/[0.06] dark:border-white/[0.06] text-[11px] font-semibold text-[#6E6E73] dark:text-[#8E8E93]">
                  <th className="py-2.5 pl-2 pr-2 w-10">{t.colPos}</th>
                  <th className="py-2.5 px-2">{t.colClub}</th>
                  <th className="py-2.5 px-2 text-right w-10">{t.colPlayed}</th>
                  <th className="py-2.5 px-2 text-right w-16">{t.colWdl}</th>
                  <th className="py-2.5 px-2 text-right w-12">{t.colGd}</th>
                  <th className="py-2.5 pl-2 pr-3 text-right w-12">{t.colPts}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.06] text-xs sm:text-sm">
                {activeData.entries.map((row) => {
                  const followed = isFollowedStandingsClub(row, followedClubIds);
                  const matchedClubId = followed
                    ? resolveStandingsClubId(row)
                    : undefined;
                  const followedAccentHex = followed
                    ? getClubAccent(matchedClubId, row.teamName, '#10B981')
                    : null;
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
                      data-followed={followed ? 'true' : 'false'}
                      className={`transition-colors ${
                        followed
                          ? 'bg-emerald-500/[0.065] dark:bg-emerald-500/[0.095] hover:bg-emerald-500/[0.11] dark:hover:bg-emerald-500/[0.14]'
                          : 'hover:bg-black/[0.025] dark:hover:bg-white/[0.035]'
                      }`}
                    >
                      <td className="relative py-2.5 pl-2.5 pr-2 font-mono-num tabular-nums font-bold text-[#1D1D1F] dark:text-[#F5F5F7]">
                        {followed && (
                          <span
                            aria-hidden="true"
                            className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full"
                            style={{
                              backgroundColor: followedAccentHex ?? '#10B981',
                              boxShadow: `0 0 8px ${followedAccentHex ?? '#10B981'}55`,
                            }}
                          />
                        )}
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-1 h-4 rounded-full shrink-0 ${getZoneBarClass(
                              row.zone
                            )}`}
                            aria-hidden="true"
                          />
                          <span>{row.rank}</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-2">
                        <button
                          type="button"
                          data-testid={`inline-standings-club-${row.teamId}`}
                          onClick={() => setSelectedClubRow(row)}
                          className="flex items-center gap-2 min-w-0 max-w-full text-left group cursor-pointer hover:text-[#0A84FF] dark:hover:text-[#5AC8FA] transition-colors"
                        >
                          <TeamCrest
                            name={row.teamName}
                            shortName={row.shortName}
                            logoUrl={row.logoUrl}
                            size="sm"
                          />
                          <span
                            className={`truncate transition-colors ${
                              followed
                                ? 'font-bold text-emerald-800 dark:text-emerald-300 group-hover:text-[#0A84FF] dark:group-hover:text-[#5AC8FA]'
                                : 'font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] group-hover:text-[#0A84FF] dark:group-hover:text-[#5AC8FA]'
                            }`}
                          >
                            {row.teamName}
                          </span>
                          {followed && (
                            <span
                              data-testid="inline-standings-followed-star"
                              title={
                                lang === 'pl'
                                  ? 'Obserwowany klub'
                                  : 'Followed club'
                              }
                              aria-hidden="true"
                              className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-[9px] leading-none shrink-0"
                            >
                              ⭐
                            </span>
                          )}
                        </button>
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono-num tabular-nums text-[#515154] dark:text-[#A1A1AA]">
                        {row.played}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono-num tabular-nums text-[#515154] dark:text-[#A1A1AA] whitespace-nowrap">
                        {row.wins}-{row.draws}-{row.losses}
                      </td>
                      <td
                        className={`py-2.5 px-2 text-right font-mono-num tabular-nums font-semibold ${gdTone}`}
                      >
                        {gdFormatted}
                      </td>
                      <td className="py-2.5 pl-2 pr-3 text-right font-mono-num tabular-nums font-extrabold text-[#1D1D1F] dark:text-white">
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

      {/* Zone Legend Footer */}
      <div className="px-4 sm:px-6 py-3 border-t border-black/[0.06] dark:border-white/[0.06] bg-black/[0.02] dark:bg-white/[0.02] flex flex-wrap items-center justify-between gap-3 text-[11px] text-[#6E6E73] dark:text-[#8E8E93]">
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

      {/* Lazy-Loaded Club Profile Modal */}
      {selectedClubRow && (
        <SectionErrorBoundary
          compact
          sectionName="Profil klubu"
          resetKey={selectedClubRow.teamId}
          onReset={() => setSelectedClubRow(null)}
        >
          <Suspense fallback={null}>
            <ClubProfileModal
              club={
                {
                  teamId: selectedClubRow.teamId,
                  name: selectedClubRow.teamName,
                  shortName: selectedClubRow.shortName,
                  logoUrl: selectedClubRow.logoUrl,
                  leagueId: activeLeagueId,
                  leagueName:
                    STANDINGS_LEAGUES.find((l) => l.id === activeLeagueId)?.name[lang],
                  leagueLogoUrl: activeData?.leagueLogoUrl,
                  standingRow: selectedClubRow,
                  form: selectedClubRow.form,
                } satisfies ClubProfileSelection
              }
              lang={lang}
              picks={picks}
              articles={articles}
              followedClubIds={followedClubIds}
              onToggleFollowClub={onToggleFollowClub}
              onOpenMatch={onOpenMatch}
              onOpenArticle={onOpenArticle}
              onClose={() => setSelectedClubRow(null)}
            />
          </Suspense>
        </SectionErrorBoundary>
      )}
    </section>
  );
});
