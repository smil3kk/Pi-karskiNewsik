import { memo, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDown,
  ArrowUp,
  Calendar,
  ChevronRight,
  Newspaper,
  Radio,
  Star,
  Trophy,
  User,
  X,
} from 'lucide-react';
import type {
  FormResult,
  Language,
  LeagueId,
  LeagueLeaderPlayer,
  MatchPick,
  NewsArticle,
  StandingRow,
  StandingZone,
} from '../../types/portal';
import {
  fetchLiveLeagueStandings,
  getTablesLeagueSlug,
  readLiveStandingsCache,
  resolveStandingsClubId,
} from '../../../services/standingsEngine';
import { resolveClubColorRgb } from '../../../services/ambientTheme';
import { CLUBS_BY_ID, LEAGUES } from '../../data/catalog';
import {
  normalizeTextKey,
  resolveClubDisplay,
  resolveClubId,
} from '../../utils/clubResolver';
import { filterRelatedClubNews } from '../../utils/profileNewsMatcher';
import { LeagueLogo } from '../LeagueLogo';
import { TeamCrest } from '../TeamCrest';
import { Shimmer } from '../ui/Skeletons';

export interface ClubProfileSelection {
  clubId?: string;
  teamId?: string;
  name: string;
  shortName?: string;
  logoUrl?: string;
  leagueId?: Exclude<LeagueId, 'all'>;
  leagueName?: string;
  leagueLogoUrl?: string;
  standingRow?: StandingRow | null;
  form?: FormResult[];
  primaryColor?: string;
  secondaryColor?: string;
}

export interface ClubProfileModalProps {
  club: ClubProfileSelection | null;
  lang: Language;
  picks?: MatchPick[];
  articles?: NewsArticle[];
  followedClubIds: string[];
  onToggleFollowClub?: (clubId: string) => void;
  onOpenMatch?: (pick: MatchPick) => void;
  onOpenArticle?: (article: NewsArticle) => void;
  leaguePlayers?: LeagueLeaderPlayer[];
  onSelectPlayer?: (player: LeagueLeaderPlayer) => void;
  zIndexClass?: string;
  onClose: () => void;
}

function getZoneLabel(
  zone: StandingZone,
  lang: Language
): { text: string; tone: string } | null {
  switch (zone) {
    case 'ucl':
      return {
        text: lang === 'pl' ? 'Strefa Ligi Mistrzów' : 'Champions League Zone',
        tone: 'bg-[#0A84FF]/14 text-[#0066CC] dark:text-[#5AC8FA] border-[#0A84FF]/30',
      };
    case 'uel':
      return {
        text: lang === 'pl' ? 'Strefa Ligi Europy' : 'Europa League Zone',
        tone: 'bg-[#FFB340]/16 text-[#B26A00] dark:text-[#FFD60A] border-[#FFB340]/35',
      };
    case 'uecl':
    case 'playoff':
      return {
        text: lang === 'pl' ? 'Liga Konferencji / Baraże' : 'Conference / Play-offs',
        tone: 'bg-emerald-500/14 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
      };
    case 'relegation':
      return {
        text: lang === 'pl' ? 'Strefa spadkowa' : 'Relegation Zone',
        tone: 'bg-rose-500/14 text-rose-700 dark:text-rose-300 border-rose-500/30',
      };
    default:
      return null;
  }
}

function findMatchingStandingRow(
  entries: StandingRow[],
  club: ClubProfileSelection,
  catalogClubId: string | null
): StandingRow | null {
  if (!entries.length) return null;
  const targetNameKey = normalizeTextKey(club.name);
  const catalogNameKey = catalogClubId
    ? normalizeTextKey(CLUBS_BY_ID[catalogClubId]?.name ?? '')
    : '';

  for (const row of entries) {
    if (club.teamId && row.teamId === club.teamId) return row;
    if (catalogClubId) {
      const rowClubId = resolveStandingsClubId(row);
      if (rowClubId && rowClubId === catalogClubId) return row;
    }
    const rowNameKey = normalizeTextKey(row.teamName);
    if (
      rowNameKey &&
      (rowNameKey === targetNameKey ||
        (catalogNameKey && rowNameKey === catalogNameKey))
    ) {
      return row;
    }
  }
  return null;
}

function getFixtureResultForClub(
  pick: MatchPick,
  isHome: boolean
): FormResult | null {
  if (pick.matchState !== 'post') return null;
  const hs = Number.parseInt(pick.homeScore ?? '', 10);
  const as = Number.parseInt(pick.awayScore ?? '', 10);
  if (!Number.isFinite(hs) || !Number.isFinite(as)) return null;
  if (hs === as) return 'D';
  const homeWon = hs > as;
  return (isHome && homeWon) || (!isHome && !homeWon) ? 'W' : 'L';
}

export const ClubProfileModal = memo(function ClubProfileModal({
  club,
  lang,
  picks = [],
  articles = [],
  followedClubIds,
  onToggleFollowClub,
  onOpenMatch,
  onOpenArticle,
  leaguePlayers = [],
  onSelectPlayer,
  zIndexClass = 'z-[88]',
  onClose,
}: ClubProfileModalProps) {
  const [fetchedRow, setFetchedRow] = useState<StandingRow | null>(null);
  const [fetchedLeagueLogo, setFetchedLeagueLogo] = useState<string | undefined>(
    undefined
  );
  const [isLoadingTable, setIsLoadingTable] = useState(false);

  const catalogClubId = useMemo(() => {
    if (!club) return null;
    if (club.clubId && CLUBS_BY_ID[club.clubId]) return club.clubId;
    if (club.standingRow) {
      const fromRow = resolveStandingsClubId(club.standingRow);
      if (fromRow && CLUBS_BY_ID[fromRow]) return fromRow;
    }
    const fromName = resolveClubId(club.name);
    if (fromName && CLUBS_BY_ID[fromName]) return fromName;
    if (club.shortName) {
      const fromShort = resolveClubId(club.shortName);
      if (fromShort && CLUBS_BY_ID[fromShort]) return fromShort;
    }
    return null;
  }, [club]);

  // Determine league for live standings lookup when opened from Match modal
  const lookupLeagueId = useMemo<Exclude<LeagueId, 'all'> | null>(() => {
    if (!club) return null;
    if (club.leagueId && getTablesLeagueSlug(club.leagueId)) {
      return club.leagueId;
    }
    const catLeague = catalogClubId
      ? CLUBS_BY_ID[catalogClubId]?.leagueId
      : undefined;
    if (
      catLeague &&
      catLeague !== 'national-teams' &&
      getTablesLeagueSlug(catLeague)
    ) {
      return catLeague;
    }
    return null;
  }, [club, catalogClubId]);

  // Read cached or live ESPN table data if standingRow wasn't supplied directly
  useEffect(() => {
    if (!club) return;
    if (club.standingRow) {
      setFetchedRow(null);
      setFetchedLeagueLogo(undefined);
      setIsLoadingTable(false);
      return;
    }
    if (!lookupLeagueId) {
      setFetchedRow(null);
      setFetchedLeagueLogo(undefined);
      setIsLoadingTable(false);
      return;
    }

    const slug = getTablesLeagueSlug(lookupLeagueId);
    if (slug) {
      const cached = readLiveStandingsCache(slug);
      if (cached && cached.entries.length > 0) {
        setFetchedRow(findMatchingStandingRow(cached.entries, club, catalogClubId));
        setFetchedLeagueLogo(cached.leagueLogoUrl);
        setIsLoadingTable(false);
        return;
      }
    }

    let cancelled = false;
    const controller = new AbortController();
    setFetchedRow(null);
    setIsLoadingTable(true);

    void fetchLiveLeagueStandings(lookupLeagueId, {
      signal: controller.signal,
    })
      .then((res) => {
        if (cancelled) return;
        if (res && res.entries.length > 0) {
          setFetchedRow(findMatchingStandingRow(res.entries, club, catalogClubId));
          setFetchedLeagueLogo(res.leagueLogoUrl);
        } else {
          setFetchedRow(null);
        }
        setIsLoadingTable(false);
      })
      .catch(() => {
        if (!cancelled) {
          setFetchedRow(null);
          setIsLoadingTable(false);
        }
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [club, lookupLeagueId, catalogClubId]);

  // Capture-phase Escape closes ONLY this ClubProfileModal (never closes MatchAnalyticsModal behind it)
  useEffect(() => {
    if (!club) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [club, onClose]);

  const resolvedRow = club?.standingRow ?? fetchedRow ?? null;

  const isFollowed = Boolean(
    catalogClubId && followedClubIds.includes(catalogClubId)
  );

  // Pull club's real upcoming/live & recent finished fixtures from loaded picks
  const { upcomingMatches, recentMatches } = useMemo(() => {
    if (!club || picks.length === 0) {
      return { upcomingMatches: [] as Array<{ pick: MatchPick; isHome: boolean }>, recentMatches: [] as Array<{ pick: MatchPick; isHome: boolean; result: FormResult | null }> };
    }

    const targetIds = new Set(
      [catalogClubId, club.clubId].filter((v): v is string => Boolean(v)).map((v) => v.toLowerCase())
    );
    const targetEspnIds = new Set(
      [club.teamId, resolvedRow?.teamId].filter((v): v is string => Boolean(v))
    );
    const nameKeys = new Set(
      [
        club.name,
        resolvedRow?.teamName,
        catalogClubId ? CLUBS_BY_ID[catalogClubId]?.name : undefined,
        catalogClubId ? CLUBS_BY_ID[catalogClubId]?.displayNamePl : undefined,
      ]
        .filter((v): v is string => Boolean(v))
        .map((v) => normalizeTextKey(v))
        .filter((v) => v.length >= 3)
    );

    const matchesClubSide = (
      sideClubId: string,
      sideEspnId: string | undefined,
      sideName: string | undefined
    ): boolean => {
      if (sideEspnId && targetEspnIds.has(sideEspnId)) return true;
      if (sideClubId && targetIds.has(sideClubId.toLowerCase())) return true;
      if (sideName) {
        const norm = normalizeTextKey(sideName);
        if (norm && nameKeys.has(norm)) return true;
      }
      return false;
    };

    const upcoming: Array<{ pick: MatchPick; isHome: boolean; ts: number }> = [];
    const recent: Array<{
      pick: MatchPick;
      isHome: boolean;
      result: FormResult | null;
      ts: number;
    }> = [];

    for (const pick of picks) {
      const isHome = matchesClubSide(
        pick.homeClubId,
        pick.homeTeamEspnId,
        pick.homeTeamName
      );
      const isAway =
        !isHome &&
        matchesClubSide(
          pick.awayClubId,
          pick.awayTeamEspnId,
          pick.awayTeamName
        );
      if (!isHome && !isAway) continue;

      const parsedTs = pick.kickoffIso ? Date.parse(pick.kickoffIso) : Number.NaN;
      const ts = Number.isFinite(parsedTs) ? parsedTs : 0;

      if (pick.matchState === 'post') {
        recent.push({
          pick,
          isHome,
          result: getFixtureResultForClub(pick, isHome),
          ts,
        });
      } else {
        upcoming.push({ pick, isHome, ts });
      }
    }

    // Live first, then soonest kickoff
    upcoming.sort((a, b) => {
      const liveA = a.pick.matchState === 'in' ? 0 : 1;
      const liveB = b.pick.matchState === 'in' ? 0 : 1;
      if (liveA !== liveB) return liveA - liveB;
      return a.ts - b.ts;
    });
    // Most recent finished first
    recent.sort((a, b) => b.ts - a.ts);

    return {
      upcomingMatches: upcoming.slice(0, 3).map(({ pick, isHome }) => ({ pick, isHome })),
      recentMatches: recent.slice(0, 3).map(({ pick, isHome, result }) => ({
        pick,
        isHome,
        result,
      })),
    };
  }, [club, picks, catalogClubId, resolvedRow]);

  // Real 5-match form sequence (table form -> match analytics form -> finished fixtures)
  const formSequence = useMemo<FormResult[]>(() => {
    if (resolvedRow?.form && resolvedRow.form.length > 0) {
      return resolvedRow.form.slice(0, 5);
    }
    if (club?.form && club.form.length > 0) {
      return club.form.slice(0, 5);
    }
    const fromRecent = recentMatches
      .map((m) => m.result)
      .filter((r): r is FormResult => r !== null);
    return fromRecent.slice(0, 5);
  }, [resolvedRow, club, recentMatches]);

  // Squad leaders when opened from TablesAndLeadersView
  const clubLeaders = useMemo(() => {
    if (!club || leaguePlayers.length === 0) return [];
    const norm = normalizeTextKey(resolvedRow?.teamName ?? club.name);
    const espnId = resolvedRow?.teamId ?? club.teamId;
    return leaguePlayers
      .filter(
        (p) =>
          (espnId && p.teamId && p.teamId === espnId) ||
          normalizeTextKey(p.teamName) === norm
      )
      .sort(
        (a, b) => b.goalContributions - a.goalContributions || b.goals - a.goals
      )
      .slice(0, 4);
  }, [club, resolvedRow, leaguePlayers]);

  // Latest real news about this club from the live feed
  const relatedNews = useMemo(() => {
    if (!club) return [];
    return filterRelatedClubNews(
      articles,
      catalogClubId ?? club.clubId,
      resolvedRow?.teamName ?? club.name,
      CLUBS_BY_ID,
      5
    );
  }, [club, articles, catalogClubId, resolvedRow]);

  if (!club) return null;

  const clubDisplay = resolveClubDisplay(
    catalogClubId ?? club.clubId ?? club.teamId ?? club.name,
    resolvedRow?.teamName ?? club.name,
    CLUBS_BY_ID,
    lang
  );
  const clubGlowRgb = resolveClubColorRgb(
    club.primaryColor || clubDisplay.primaryColor,
    club.secondaryColor || clubDisplay.secondaryColor,
    '10, 132, 255'
  );

  const effectiveLeagueId = club.leagueId ?? lookupLeagueId ?? undefined;
  const effectiveLeagueName =
    club.leagueName ||
    (effectiveLeagueId
      ? LEAGUES.find((l) => l.id === effectiveLeagueId)?.name[lang]
      : undefined);
  const effectiveLeagueLogo = club.leagueLogoUrl ?? fetchedLeagueLogo;
  const effectiveCrestUrl = club.logoUrl || resolvedRow?.logoUrl;
  const zoneInfo = resolvedRow ? getZoneLabel(resolvedRow.zone, lang) : null;

  const gdStr = resolvedRow
    ? resolvedRow.goalDiff > 0
      ? `+${resolvedRow.goalDiff}`
      : String(resolvedRow.goalDiff)
    : null;
  const ppg =
    resolvedRow && resolvedRow.played > 0
      ? (resolvedRow.points / resolvedRow.played).toFixed(2)
      : null;

  const formLabels: Record<FormResult, { letter: string; title: string; dotClass: string }> =
    lang === 'pl'
      ? {
          W: {
            letter: 'W',
            title: 'Wygrana',
            dotClass:
              'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/45 shadow-[0_0_12px_-4px_rgba(16,185,129,0.65)]',
          },
          D: {
            letter: 'R',
            title: 'Remis',
            dotClass:
              'bg-amber-500/20 text-amber-800 dark:text-amber-300 border-amber-500/45',
          },
          L: {
            letter: 'P',
            title: 'Porażka',
            dotClass:
              'bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-500/45',
          },
        }
      : {
          W: {
            letter: 'W',
            title: 'Win',
            dotClass:
              'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/45 shadow-[0_0_12px_-4px_rgba(16,185,129,0.65)]',
          },
          D: {
            letter: 'D',
            title: 'Draw',
            dotClass:
              'bg-amber-500/20 text-amber-800 dark:text-amber-300 border-amber-500/45',
          },
          L: {
            letter: 'L',
            title: 'Loss',
            dotClass:
              'bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-500/45',
          },
        };

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="club-profile-modal-title"
      data-testid="club-profile-modal"
      className={`fixed inset-0 ${zIndexClass} flex items-end sm:items-center justify-center p-0 sm:p-5 bg-black/65 backdrop-blur-md ios-backdrop-enter overscroll-contain`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="ios-sheet-enter relative w-full max-w-[calc(100vw-16px)] sm:max-w-xl max-h-[88dvh] rounded-t-[26px] sm:rounded-[28px] bg-[#F8F9FC]/97 dark:bg-[#0D111A]/96 backdrop-blur-2xl border border-black/[0.08] dark:border-white/[0.12] shadow-[0_36px_96px_-20px_rgba(0,0,0,0.88)] flex flex-col overflow-hidden">
        {/* Top Ambient Club Accent Glow */}
        <div
          aria-hidden="true"
          data-testid="club-profile-ambient-glow"
          className="pointer-events-none absolute inset-x-0 top-0 h-48"
          style={{
            backgroundImage: `radial-gradient(ellipse 76% 100% at 50% -18%, rgba(${clubGlowRgb}, 0.22) 0%, transparent 74%)`,
          }}
        />

        {/* Mobile drag handle */}
        <div className="relative z-10 sm:hidden flex justify-center pt-2.5 pb-0.5 shrink-0">
          <span
            className="w-10 h-1 rounded-full bg-black/15 dark:bg-white/20"
            aria-hidden="true"
          />
        </div>

        {/* Hero Header */}
        <div className="relative z-10 px-5 sm:px-6 pt-3 sm:pt-5 pb-4 border-b border-black/[0.06] dark:border-white/[0.08] space-y-3 shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-14 h-14 rounded-2xl bg-black/[0.045] dark:bg-white/[0.06] border border-black/[0.07] dark:border-white/[0.1] flex items-center justify-center shrink-0 shadow-[0_8px_22px_-12px_rgba(0,0,0,0.55)]">
                <TeamCrest
                  clubId={catalogClubId ?? club.clubId}
                  name={clubDisplay.name}
                  shortName={club.shortName || clubDisplay.shortName}
                  logoUrl={effectiveCrestUrl}
                  primaryColor={club.primaryColor || clubDisplay.primaryColor}
                  secondaryColor={
                    club.secondaryColor || clubDisplay.secondaryColor
                  }
                  size="lg"
                />
              </div>

              <div className="min-w-0 space-y-1">
                {(effectiveLeagueName || resolvedRow) && (
                  <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-[#6E6E73] dark:text-[#98989D]">
                    {effectiveLeagueId && effectiveLeagueName && (
                      <>
                        <LeagueLogo
                          leagueId={effectiveLeagueId}
                          logoUrl={effectiveLeagueLogo}
                          name={effectiveLeagueName}
                          size="xs"
                        />
                        <span className="truncate max-w-[155px]">
                          {effectiveLeagueName}
                        </span>
                      </>
                    )}
                    {resolvedRow && (
                      <>
                        {effectiveLeagueName && <span aria-hidden="true">·</span>}
                        <span
                          data-testid="club-profile-rank-pts"
                          className="font-mono-num tabular-nums font-bold text-[#1D1D1F] dark:text-white whitespace-nowrap"
                        >
                          #{resolvedRow.rank} · {resolvedRow.points}{' '}
                          {lang === 'pl' ? 'pkt' : 'pts'}
                        </span>
                        {resolvedRow.liveRankDelta !== undefined &&
                          resolvedRow.liveRankDelta !== 0 && (
                            <span
                              className={`inline-flex items-center gap-0.5 font-mono-num tabular-nums text-[11px] font-bold ${
                                resolvedRow.liveRankDelta > 0
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {resolvedRow.liveRankDelta > 0 ? (
                                <ArrowUp className="w-3 h-3" aria-hidden="true" />
                              ) : (
                                <ArrowDown className="w-3 h-3" aria-hidden="true" />
                              )}
                              {Math.abs(resolvedRow.liveRankDelta)}
                            </span>
                          )}
                      </>
                    )}
                  </div>
                )}

                <h2
                  id="club-profile-modal-title"
                  className="font-display font-bold text-xl sm:text-2xl leading-tight tracking-[-0.02em] text-[#1D1D1F] dark:text-white truncate"
                >
                  {clubDisplay.name}
                </h2>

                {zoneInfo && (
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${zoneInfo.tone}`}
                  >
                    <Trophy className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>{zoneInfo.text}</span>
                  </span>
                )}
              </div>
            </div>

            <button
              type="button"
              data-testid="close-club-profile-modal"
              onClick={onClose}
              aria-label={
                lang === 'pl' ? 'Zamknij profil klubu' : 'Close club profile'
              }
              className="w-9 h-9 rounded-full bg-black/[0.05] dark:bg-white/[0.08] hover:bg-black/[0.1] dark:hover:bg-white/[0.16] text-[#1D1D1F] dark:text-white inline-flex items-center justify-center transition-all duration-150 active:scale-[0.97] cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {/* 1-Click "⭐ Obserwuj klub" Toggle wired straight to followedClubIds (safeStorage.ts) */}
          {catalogClubId && onToggleFollowClub && (
            <div className="flex items-center justify-between gap-2 pt-0.5">
              <button
                type="button"
                data-testid="club-profile-follow-btn"
                aria-pressed={isFollowed}
                onClick={() => onToggleFollowClub(catalogClubId)}
                className={`inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full text-xs font-bold border transition-all duration-150 active:scale-[0.97] cursor-pointer ${
                  isFollowed
                    ? 'bg-[#FFB340]/18 dark:bg-[#FFB340]/20 text-[#92400E] dark:text-[#FFD685] border-[#FFB340]/45 shadow-[0_6px_18px_-8px_rgba(255,179,64,0.65)]'
                    : 'bg-black/[0.045] hover:bg-black/[0.08] dark:bg-white/[0.08] dark:hover:bg-white/[0.14] text-[#1D1D1F] dark:text-white border-black/[0.08] dark:border-white/[0.12]'
                }`}
              >
                <Star
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isFollowed
                      ? 'text-[#FFB340] fill-[#FFB340]'
                      : 'text-[#FFB340]'
                  }`}
                  aria-hidden="true"
                />
                <span>
                  {isFollowed
                    ? lang === 'pl'
                      ? 'Obserwujesz klub'
                      : 'Following club'
                    : lang === 'pl'
                      ? 'Obserwuj klub'
                      : 'Follow club'}
                </span>
              </button>

              {resolvedRow && ppg && (
                <span className="font-mono-num tabular-nums text-[11px] font-semibold text-[#6E6E73] dark:text-[#94A3B8]">
                  {ppg} {lang === 'pl' ? 'pkt / mecz' : 'pts / game'}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Scrollable Modal Body */}
        <div className="relative z-10 flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-6 py-4 sm:py-5 space-y-5">
          {/* Live Match Banner if club is currently playing */}
          {resolvedRow?.isLive && (
            <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-rose-500/12 border border-rose-500/30">
              <div className="flex items-center gap-2 text-xs font-bold text-rose-700 dark:text-rose-300">
                <Radio className="w-3.5 h-3.5 animate-pulse" aria-hidden="true" />
                <span>
                  {lang === 'pl' ? 'Mecz na żywo' : 'Live match'} ·{' '}
                  {resolvedRow.liveClock || 'LIVE'}
                </span>
              </div>
              <div className="font-mono-num tabular-nums text-sm font-extrabold text-[#1D1D1F] dark:text-white">
                {resolvedRow.liveScoreLabel}{' '}
                {resolvedRow.liveOpponentName && (
                  <span className="font-sans font-medium text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                    vs {resolvedRow.liveOpponentName}
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Live League Table Snapshot (ONLY when real table row exists or while loading) */}
          {isLoadingTable && !resolvedRow ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-2xl bg-black/[0.035] dark:bg-white/[0.04] border border-black/[0.06] dark:border-white/[0.08] space-y-1.5"
                >
                  <Shimmer className="h-3 w-12 rounded" />
                  <Shimmer className="h-6 w-14 rounded-md" />
                </div>
              ))}
            </div>
          ) : resolvedRow ? (
            <div
              data-testid="club-profile-table-stats"
              className="grid grid-cols-2 sm:grid-cols-4 gap-2.5"
            >
              <div className="p-3 rounded-2xl bg-[#0A84FF]/10 border border-[#0A84FF]/28">
                <div className="text-[10.5px] font-semibold text-[#0066CC] dark:text-[#5AC8FA]">
                  {lang === 'pl' ? 'Pozycja · Pkt' : 'Rank · Pts'}
                </div>
                <div className="mt-1 font-mono-num tabular-nums font-extrabold text-lg text-[#0066CC] dark:text-white whitespace-nowrap">
                  #{resolvedRow.rank} · {resolvedRow.points}
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-white/95 dark:bg-white/[0.04] border border-black/[0.06] dark:border-white/[0.08]">
                <div className="text-[10.5px] font-semibold text-[#6E6E73] dark:text-[#8E8E93]">
                  {lang === 'pl' ? 'Bilans W-R-P' : 'Record W-D-L'}
                </div>
                <div className="mt-1 font-mono-num tabular-nums font-extrabold text-lg text-[#1D1D1F] dark:text-white whitespace-nowrap">
                  {resolvedRow.wins}-{resolvedRow.draws}-{resolvedRow.losses}
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-white/95 dark:bg-white/[0.04] border border-black/[0.06] dark:border-white/[0.08]">
                <div className="text-[10.5px] font-semibold text-[#6E6E73] dark:text-[#8E8E93]">
                  {lang === 'pl' ? 'Bramki' : 'Goals'}
                </div>
                <div className="mt-1 font-mono-num tabular-nums font-extrabold text-lg text-[#1D1D1F] dark:text-white whitespace-nowrap">
                  {resolvedRow.goalsFor}:{resolvedRow.goalsAgainst}
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-white/95 dark:bg-white/[0.04] border border-black/[0.06] dark:border-white/[0.08]">
                <div className="text-[10.5px] font-semibold text-[#6E6E73] dark:text-[#8E8E93]">
                  {lang === 'pl' ? 'Bilans +/-' : 'Goal Diff'}
                </div>
                <div
                  className={`mt-1 font-mono-num tabular-nums font-extrabold text-lg whitespace-nowrap ${
                    resolvedRow.goalDiff > 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : resolvedRow.goalDiff < 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-[#1D1D1F] dark:text-white'
                  }`}
                >
                  {gdStr}
                </div>
              </div>
            </div>
          ) : null}

          {/* 5-Match Form Dots (W emerald, R amber, P rose) */}
          {formSequence.length > 0 && (
            <div
              data-testid="club-profile-form-strip"
              className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-white/95 dark:bg-white/[0.04] border border-black/[0.06] dark:border-white/[0.08]"
            >
              <span className="text-xs font-semibold text-[#515154] dark:text-[#CBD5E1]">
                {lang === 'pl' ? 'Forma (ost. 5 meczów)' : 'Recent Form (Last 5)'}
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                {formSequence.map((res, idx) => {
                  const meta = formLabels[res];
                  return (
                    <span
                      key={`${res}-${idx}`}
                      title={meta.title}
                      aria-label={meta.title}
                      className={`w-7 h-7 rounded-full border inline-flex items-center justify-center font-mono-num text-[11px] font-extrabold ${meta.dotClass}`}
                    >
                      {meta.letter}
                    </span>
                  );
                })}
              </div>
            </div>
          )}

          {/* Najbliższe i ostatnie mecze klubu (pulled from loaded fixtures) */}
          {(upcomingMatches.length > 0 || recentMatches.length > 0) && (
            <section
              data-testid="club-profile-matches"
              className="space-y-3"
            >
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#6E6E73] dark:text-[#94A3B8]">
                <Calendar className="w-3.5 h-3.5 text-[#0A84FF]" aria-hidden="true" />
                <span>
                  {lang === 'pl'
                    ? 'Najbliższe i ostatnie mecze klubu'
                    : 'Upcoming & recent club matches'}
                </span>
              </div>

              <div className="space-y-2">
                {upcomingMatches.map(({ pick }) => {
                  const isLive = pick.matchState === 'in';
                  return (
                    <button
                      key={pick.id}
                      type="button"
                      onClick={() => {
                        if (!onOpenMatch) return;
                        onClose();
                        onOpenMatch(pick);
                      }}
                      disabled={!onOpenMatch}
                      className="w-full px-3.5 py-2.5 rounded-2xl bg-white/95 dark:bg-white/[0.04] hover:bg-black/[0.03] dark:hover:bg-white/[0.08] border border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-2.5 text-left transition-all duration-150 active:scale-[0.98] cursor-pointer disabled:cursor-default"
                    >
                      <div className="min-w-0 flex items-center gap-2">
                        {isLive ? (
                          <span className="px-2 py-0.5 rounded-full bg-rose-500/15 border border-rose-500/35 text-[10px] font-extrabold text-rose-600 dark:text-rose-400 whitespace-nowrap shrink-0">
                            {pick.liveClock || 'LIVE'}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-[#0A84FF]/12 text-[10px] font-bold text-[#0066CC] dark:text-[#64B5FF] whitespace-nowrap shrink-0">
                            {lang === 'pl' ? 'Wkrótce' : 'Next'}
                          </span>
                        )}
                        <span className="text-xs sm:text-[13px] font-semibold text-[#1D1D1F] dark:text-white truncate">
                          {pick.homeTeamName ?? pick.homeClubId} vs{' '}
                          {pick.awayTeamName ?? pick.awayClubId}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 font-mono-num tabular-nums text-xs font-bold text-[#0A84FF]">
                        <span className="whitespace-nowrap">
                          {isLive
                            ? `${pick.homeScore ?? '0'}:${pick.awayScore ?? '0'}`
                            : pick.kickoff[lang]}
                        </span>
                        {onOpenMatch && (
                          <ChevronRight className="w-3.5 h-3.5 opacity-70" aria-hidden="true" />
                        )}
                      </div>
                    </button>
                  );
                })}

                {recentMatches.map(({ pick, result }) => {
                  const resMeta = result ? formLabels[result] : null;
                  return (
                    <button
                      key={pick.id}
                      type="button"
                      onClick={() => {
                        if (!onOpenMatch) return;
                        onClose();
                        onOpenMatch(pick);
                      }}
                      disabled={!onOpenMatch}
                      className="w-full px-3.5 py-2.5 rounded-2xl bg-white/95 dark:bg-white/[0.03] hover:bg-black/[0.03] dark:hover:bg-white/[0.07] border border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-2.5 text-left transition-all duration-150 active:scale-[0.98] cursor-pointer disabled:cursor-default"
                    >
                      <div className="min-w-0 flex items-center gap-2">
                        {resMeta && (
                          <span
                            className={`w-5 h-5 rounded-full border inline-flex items-center justify-center font-mono-num text-[10px] font-extrabold shrink-0 ${resMeta.dotClass}`}
                          >
                            {resMeta.letter}
                          </span>
                        )}
                        <span className="text-xs sm:text-[13px] font-semibold text-[#1D1D1F] dark:text-[#E2E8F0] truncate">
                          {pick.homeTeamName ?? pick.homeClubId} vs{' '}
                          {pick.awayTeamName ?? pick.awayClubId}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0 font-mono-num tabular-nums text-xs font-extrabold text-[#1D1D1F] dark:text-white">
                        <span>
                          {pick.homeScore ?? '0'}:{pick.awayScore ?? '0'}
                        </span>
                        {onOpenMatch && (
                          <ChevronRight className="w-3.5 h-3.5 opacity-55" aria-hidden="true" />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Squad Top Leaders (when opened from TablesAndLeadersView) */}
          {clubLeaders.length > 0 && (
            <section className="space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#6E6E73] dark:text-[#94A3B8]">
                <User className="w-3.5 h-3.5 text-[#FFB340]" aria-hidden="true" />
                <span>
                  {lang === 'pl' ? 'Liderzy drużyny w sezonie' : 'Season Squad Leaders'}
                </span>
              </div>
              <div className="rounded-2xl border border-black/[0.06] dark:border-white/[0.08] overflow-hidden divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                {clubLeaders.map((player) => (
                  <button
                    key={player.athleteId}
                    type="button"
                    onClick={() => onSelectPlayer?.(player)}
                    className="w-full px-3.5 py-2.5 bg-white/95 dark:bg-white/[0.035] hover:bg-black/[0.03] dark:hover:bg-white/[0.07] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-semibold text-[#1D1D1F] dark:text-white truncate">
                        {player.name}
                      </div>
                      <div className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93]">
                        {player.position || (lang === 'pl' ? 'Piłkarz' : 'Player')}
                        {player.matches > 0 ? ` · ${player.matches} M` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono-num tabular-nums text-xs font-bold text-[#1D1D1F] dark:text-white">
                        {player.goals}G · {player.assists}A
                      </span>
                      <ChevronRight
                        className="w-3.5 h-3.5 text-[#86868B] dark:text-[#71717A]"
                        aria-hidden="true"
                      />
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Najnowsze newsy o klubie (filtered from live feed) */}
          {relatedNews.length > 0 && (
            <section
              data-testid="club-profile-news"
              className="space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#6E6E73] dark:text-[#94A3B8]">
                  <Newspaper className="w-3.5 h-3.5 text-[#0A84FF]" aria-hidden="true" />
                  <span>
                    {lang === 'pl'
                      ? 'Najnowsze newsy o klubie'
                      : 'Latest club news'}
                  </span>
                </h3>
                <span className="font-mono-num tabular-nums text-[11px] text-[#86868B] dark:text-[#8E8E93]">
                  {relatedNews.length}
                </span>
              </div>

              <div className="space-y-2">
                {relatedNews.map((article) => {
                  const title =
                    lang === 'pl'
                      ? article.titlePl || article.title.pl
                      : article.title.en;
                  return (
                    <button
                      key={article.id}
                      type="button"
                      data-testid="club-profile-news-item"
                      onClick={() => {
                        if (!onOpenArticle) return;
                        onClose();
                        onOpenArticle(article);
                      }}
                      disabled={!onOpenArticle}
                      className="w-full text-left px-3.5 py-3 rounded-2xl bg-white/95 dark:bg-white/[0.04] hover:bg-black/[0.03] dark:hover:bg-white/[0.08] border border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-3 transition-all duration-150 active:scale-[0.98] cursor-pointer disabled:cursor-default"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-1.5 text-[10.5px] font-semibold text-[#6E6E73] dark:text-[#94A3B8]">
                          <span className="truncate max-w-[140px]">
                            {article.sourceName}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num tabular-nums whitespace-nowrap shrink-0">
                            {article.publishedAgo[lang]}
                          </span>
                        </div>
                        <p className="text-xs sm:text-[13px] font-semibold leading-snug text-[#1D1D1F] dark:text-[#F5F5F7] line-clamp-2">
                          {title}
                        </p>
                      </div>
                      {onOpenArticle && (
                        <ChevronRight
                          className="w-4 h-4 text-[#86868B] dark:text-[#71717A] shrink-0"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Clean fallback note if club has no cached table, matches, or news */}
          {!isLoadingTable &&
            !resolvedRow &&
            formSequence.length === 0 &&
            upcomingMatches.length === 0 &&
            recentMatches.length === 0 &&
            relatedNews.length === 0 && (
              <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] text-center py-4">
                {lang === 'pl'
                  ? 'Brak aktualnych danych ligowych lub newsów w bieżącym oknie live.'
                  : 'No live league table data or news available in the current window.'}
              </p>
            )}
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(modalContent, document.body);
});

export default ClubProfileModal;
