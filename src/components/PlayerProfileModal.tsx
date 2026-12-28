import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUp, ChevronRight, Globe2, Newspaper, X } from 'lucide-react';
import type {
  Club,
  Language,
  NewsArticle,
  PlayerMatchStats,
} from '../types/portal';
import { getClubAccent } from '../utils/clubColors';
import { filterRelatedPlayerNews } from '../utils/profileNewsMatcher';
import {
  fetchEspnPlayerSeasonStats,
  getCachedEspnPlayerSeasonStats,
  getEspnPlayerHeadshotUrl,
  type PlayerSeasonStatsSummary,
} from '../../services/playerProfileStats';
import { ClubCrest } from './ClubCrest';
import { Shimmer } from './ui/Skeletons';

export interface PlayerProfileSelection {
  athleteId?: string;
  name: string;
  shortName?: string;
  teamSide: 'home' | 'away';
  club: Club;
  clubLogoUrl?: string;
  jersey?: string;
  position?: string;
  nationality?: string;
  headshotUrl?: string;
  isCaptain?: boolean;
  matchStats?: PlayerMatchStats;
  goals?: number;
  assists?: number;
  yellowCard?: boolean;
  redCard?: boolean;
  subInMinute?: string;
  subOutMinute?: string;
}

interface PlayerProfileModalProps {
  player: PlayerProfileSelection | null;
  matchState?: 'pre' | 'in' | 'post';
  lang: Language;
  articles?: NewsArticle[];
  onOpenArticle?: (article: NewsArticle) => void;
  onOpenClub?: (club: Club, logoUrl?: string) => void;
  onClose: () => void;
}

interface ComparisonRowDef {
  key: string;
  label: { pl: string; en: string };
  matchVal: number | null;
  seasonAvg: number | null;
  positive: boolean;
  suffix?: string;
}

interface CompactStatTile {
  key: string;
  label: string;
  value: string;
  sub?: string;
  toneClass: string;
}

function formatStatNumber(val: number | null, isAverage: boolean, suffix = ''): string {
  if (val === null || !Number.isFinite(val)) return '—';
  if (suffix === '%') {
    return `${Number.isInteger(val) ? val : val.toFixed(1)}%`;
  }
  if (isAverage) {
    return val.toFixed(1);
  }
  return Number.isInteger(val) ? String(val) : val.toFixed(1);
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function PlayerProfileModal({
  player,
  matchState = 'pre',
  lang,
  articles = [],
  onOpenArticle,
  onOpenClub,
  onClose,
}: PlayerProfileModalProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [imgLoaded, setImgLoaded] = useState(false);
  const [seasonStats, setSeasonStats] = useState<PlayerSeasonStatsSummary | null>(null);
  const [isLoadingSeason, setIsLoadingSeason] = useState(false);

  const athleteId = player?.athleteId;

  useEffect(() => {
    setImgFailed(false);
    setImgLoaded(false);
  }, [player?.name, athleteId]);

  useEffect(() => {
    if (!player) return;

    if (!athleteId) {
      setSeasonStats(null);
      setIsLoadingSeason(false);
      return;
    }

    const cached = getCachedEspnPlayerSeasonStats(athleteId);
    if (cached !== undefined) {
      setSeasonStats(cached);
      setIsLoadingSeason(false);
      return;
    }

    let cancelled = false;
    setSeasonStats(null);
    setIsLoadingSeason(true);
    void fetchEspnPlayerSeasonStats(athleteId)
      .then((res) => {
        if (!cancelled) {
          setSeasonStats(res);
          setIsLoadingSeason(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSeasonStats(null);
          setIsLoadingSeason(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [player, athleteId]);

  // Escape closes ONLY this PlayerProfileModal (Capture phase stops MatchAnalyticsModal behind it from closing)
  useEffect(() => {
    if (!player) return;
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
  }, [player, onClose]);

  const isPreMatch = matchState !== 'in' && matchState !== 'post';

  const resolvedMatchStats = useMemo(() => {
    if (!player || isPreMatch) return null;
    const ms = player.matchStats ?? {};
    const goals =
      ms.goals !== undefined
        ? ms.goals
        : player.goals !== undefined
          ? player.goals
          : null;
    const assists =
      ms.assists !== undefined
        ? ms.assists
        : player.assists !== undefined
          ? player.assists
          : null;
    const tackles =
      ms.tackles !== undefined || ms.interceptions !== undefined
        ? (ms.tackles ?? 0) + (ms.interceptions ?? 0)
        : null;
    const yellowCards =
      ms.yellowCards !== undefined
        ? ms.yellowCards
        : player.yellowCard !== undefined
          ? player.yellowCard
            ? 1
            : 0
          : null;
    const redCards =
      ms.redCards !== undefined
        ? ms.redCards
        : player.redCard !== undefined
          ? player.redCard
            ? 1
            : 0
          : null;
    return {
      goals,
      assists,
      shots: ms.shots ?? null,
      shotsOnTarget: ms.shotsOnTarget ?? null,
      tackles,
      foulsCommitted: ms.foulsCommitted ?? null,
      passes: ms.passes ?? null,
      passAccuracyPct: ms.passAccuracyPct ?? null,
      saves: ms.saves ?? null,
      offsides: ms.offsides ?? null,
      minutesPlayed: ms.minutesPlayed ?? null,
      yellowCards,
      redCards,
    };
  }, [player, isPreMatch]);

  // Compact real-data stat tiles: Mecze, Gole, Asysty, Kartki (strictly hide unavailable stats)
  const compactStatTiles = useMemo<CompactStatTile[]>(() => {
    if (!player) return [];
    const tiles: CompactStatTile[] = [];
    const totals = seasonStats?.totals;

    if (seasonStats?.appearances !== null && seasonStats?.appearances !== undefined) {
      tiles.push({
        key: 'matches',
        label: lang === 'pl' ? 'Mecze' : 'Matches',
        value: String(Math.round(seasonStats.appearances)),
        sub: lang === 'pl' ? 'sezon' : 'season',
        toneClass:
          'bg-black/[0.035] dark:bg-white/[0.045] border-black/[0.07] dark:border-white/[0.09] text-[#1D1D1F] dark:text-white',
      });
    }

    const goalsVal =
      totals?.goals !== null && totals?.goals !== undefined
        ? totals.goals
        : !isPreMatch && resolvedMatchStats?.goals !== null && resolvedMatchStats?.goals !== undefined
          ? resolvedMatchStats.goals
          : null;
    if (goalsVal !== null) {
      tiles.push({
        key: 'goals',
        label: lang === 'pl' ? 'Gole' : 'Goals',
        value: String(Math.round(goalsVal)),
        sub:
          totals?.goals !== null && totals?.goals !== undefined
            ? lang === 'pl'
              ? 'sezon'
              : 'season'
            : lang === 'pl'
              ? 'mecz'
              : 'match',
        toneClass:
          'bg-[#0A84FF]/[0.09] dark:bg-[#0A84FF]/[0.14] border-[#0A84FF]/28 text-[#0066CC] dark:text-[#64B5FF]',
      });
    }

    const assistsVal =
      totals?.assists !== null && totals?.assists !== undefined
        ? totals.assists
        : !isPreMatch && resolvedMatchStats?.assists !== null && resolvedMatchStats?.assists !== undefined
          ? resolvedMatchStats.assists
          : null;
    if (assistsVal !== null) {
      tiles.push({
        key: 'assists',
        label: lang === 'pl' ? 'Asysty' : 'Assists',
        value: String(Math.round(assistsVal)),
        sub:
          totals?.assists !== null && totals?.assists !== undefined
            ? lang === 'pl'
              ? 'sezon'
              : 'season'
            : lang === 'pl'
              ? 'mecz'
              : 'match',
        toneClass:
          'bg-emerald-500/[0.09] dark:bg-emerald-500/[0.14] border-emerald-500/28 text-emerald-700 dark:text-emerald-300',
      });
    }

    const seasonYellow = totals?.yellowCards ?? null;
    const seasonRed = totals?.redCards ?? null;
    const hasSeasonCards = seasonYellow !== null || seasonRed !== null;
    const matchYellow = !isPreMatch ? resolvedMatchStats?.yellowCards ?? null : null;
    const matchRed = !isPreMatch ? resolvedMatchStats?.redCards ?? null : null;
    const hasMatchCards = matchYellow !== null || matchRed !== null;

    if (hasSeasonCards || hasMatchCards) {
      const y = Math.round(hasSeasonCards ? (seasonYellow ?? 0) : (matchYellow ?? 0));
      const r = Math.round(hasSeasonCards ? (seasonRed ?? 0) : (matchRed ?? 0));
      tiles.push({
        key: 'cards',
        label: lang === 'pl' ? 'Kartki' : 'Cards',
        value: `🟨 ${y} · 🟥 ${r}`,
        sub: hasSeasonCards
          ? lang === 'pl'
            ? 'sezon'
            : 'season'
          : lang === 'pl'
            ? 'mecz'
            : 'match',
        toneClass:
          'bg-amber-500/[0.09] dark:bg-amber-500/[0.12] border-amber-500/28 text-amber-800 dark:text-amber-200',
      });
    }

    return tiles;
  }, [player, seasonStats, resolvedMatchStats, isPreMatch, lang]);

  const comparisonRows = useMemo<ComparisonRowDef[]>(() => {
    if (!player) return [];
    const pos = (player.position ?? seasonStats?.position ?? '').toUpperCase();
    const isGk =
      pos === 'G' ||
      pos === 'GK' ||
      pos.includes('GOALKEEPER') ||
      (resolvedMatchStats?.saves !== null && (resolvedMatchStats?.saves ?? 0) > 0) ||
      (seasonStats?.perMatch.saves !== null && (seasonStats?.perMatch.saves ?? 0) > 0);

    const pm = seasonStats?.perMatch;
    const m = resolvedMatchStats;

    const all: ComparisonRowDef[] = [
      ...(isGk
        ? [
            {
              key: 'saves',
              label: { pl: 'Obrony bramkarza', en: 'Goalkeeper saves' },
              matchVal: m?.saves ?? null,
              seasonAvg: pm?.saves ?? null,
              positive: true,
            },
          ]
        : []),
      {
        key: 'goals',
        label: { pl: 'Gole', en: 'Goals' },
        matchVal: m?.goals ?? null,
        seasonAvg: pm?.goals ?? null,
        positive: true,
      },
      {
        key: 'assists',
        label: { pl: 'Asysty', en: 'Assists' },
        matchVal: m?.assists ?? null,
        seasonAvg: pm?.assists ?? null,
        positive: true,
      },
      {
        key: 'shots',
        label: { pl: 'Strzały', en: 'Total shots' },
        matchVal: m?.shots ?? null,
        seasonAvg: pm?.shots ?? null,
        positive: true,
      },
      {
        key: 'shotsOnTarget',
        label: { pl: 'Strzały celne', en: 'Shots on target' },
        matchVal: m?.shotsOnTarget ?? null,
        seasonAvg: pm?.shotsOnTarget ?? null,
        positive: true,
      },
      {
        key: 'tackles',
        label: { pl: 'Odbiory i przechwyty', en: 'Tackles & interceptions' },
        matchVal: m?.tackles ?? null,
        seasonAvg: pm?.tackles ?? null,
        positive: true,
      },
      {
        key: 'passes',
        label: { pl: 'Podania', en: 'Passes' },
        matchVal: m?.passes ?? null,
        seasonAvg: pm?.passes ?? null,
        positive: true,
      },
      {
        key: 'passAccuracyPct',
        label: { pl: 'Celność podań', en: 'Pass accuracy' },
        matchVal: m?.passAccuracyPct ?? null,
        seasonAvg: pm?.passAccuracyPct ?? null,
        positive: true,
        suffix: '%',
      },
      {
        key: 'foulsCommitted',
        label: { pl: 'Faule popełnione', en: 'Fouls committed' },
        matchVal: m?.foulsCommitted ?? null,
        seasonAvg: pm?.foulsCommitted ?? null,
        positive: false,
      },
      {
        key: 'offsides',
        label: { pl: 'Spalone', en: 'Offsides' },
        matchVal: m?.offsides ?? null,
        seasonAvg: pm?.offsides ?? null,
        positive: false,
      },
    ];

    // ZERO FAKE DATA: show only rows where either match stat or season average actually exists
    return all.filter((r) => r.matchVal !== null || r.seasonAvg !== null);
  }, [player, resolvedMatchStats, seasonStats]);

  // "Powiązane newsy": strict whole-word surname match against currently loaded live news feed
  const relatedNews = useMemo(
    () => (player ? filterRelatedPlayerNews(articles, player.name, 4) : []),
    [articles, player]
  );

  if (!player) return null;

  const clubAccent = getClubAccent(
    player.club.id,
    player.club.name,
    player.club.primaryColor
  );
  const resolvedPhotoUrl =
    player.headshotUrl ||
    seasonStats?.headshotUrl ||
    getEspnPlayerHeadshotUrl(player.athleteId);
  const resolvedJersey =
    player.jersey && player.jersey !== '—'
      ? player.jersey
      : seasonStats?.jersey || undefined;
  const resolvedPosition = player.position || seasonStats?.position || undefined;
  const resolvedNationality =
    player.nationality || seasonStats?.nationality || undefined;

  // Quick match performance chips (ONLY real non-zero events from this match)
  const perfChips: Array<{ id: string; text: string; tone: string }> = [];
  if (!isPreMatch && resolvedMatchStats) {
    if ((resolvedMatchStats.goals ?? 0) > 0) {
      const g = resolvedMatchStats.goals!;
      perfChips.push({
        id: 'goals',
        text:
          lang === 'pl'
            ? `⚽ ${g} ${g === 1 ? 'gol' : g <= 4 ? 'gole' : 'goli'}`
            : `⚽ ${g} ${g === 1 ? 'goal' : 'goals'}`,
        tone: 'bg-emerald-500/15 border-emerald-500/35 text-emerald-700 dark:text-emerald-300',
      });
    }
    if ((resolvedMatchStats.assists ?? 0) > 0) {
      const a = resolvedMatchStats.assists!;
      perfChips.push({
        id: 'assists',
        text:
          lang === 'pl'
            ? `🎯 ${a} ${a === 1 ? 'asysta' : a <= 4 ? 'asysty' : 'asyst'}`
            : `🎯 ${a} ${a === 1 ? 'assist' : 'assists'}`,
        tone: 'bg-[#0A84FF]/15 border-[#0A84FF]/35 text-[#0071E3] dark:text-[#64B5FF]',
      });
    }
    if ((resolvedMatchStats.redCards ?? 0) > 0) {
      perfChips.push({
        id: 'red',
        text: lang === 'pl' ? '🟥 Czerwona kartka' : '🟥 Red card',
        tone: 'bg-rose-500/15 border-rose-500/35 text-rose-700 dark:text-rose-300',
      });
    } else if ((resolvedMatchStats.yellowCards ?? 0) > 0) {
      perfChips.push({
        id: 'yellow',
        text: lang === 'pl' ? '🟨 Żółta kartka' : '🟨 Yellow card',
        tone: 'bg-amber-500/15 border-amber-500/35 text-amber-800 dark:text-amber-300',
      });
    }
    if ((resolvedMatchStats.minutesPlayed ?? 0) > 0) {
      perfChips.push({
        id: 'mins',
        text: `⏱️ ${Math.round(resolvedMatchStats.minutesPlayed!)}'`,
        tone: 'bg-black/[0.05] dark:bg-white/[0.07] border-black/[0.07] dark:border-white/[0.1] text-[#1D1D1F] dark:text-[#E2E8F0]',
      });
    } else if (player.subInMinute) {
      perfChips.push({
        id: 'subin',
        text: `↑ ${player.subInMinute}`,
        tone: 'bg-emerald-500/12 border-emerald-500/30 text-emerald-700 dark:text-emerald-400',
      });
    } else if (player.subOutMinute) {
      perfChips.push({
        id: 'subout',
        text: `↓ ${player.subOutMinute}`,
        tone: 'bg-black/[0.05] dark:bg-white/[0.07] border-black/[0.07] dark:border-white/[0.1] text-[#6E6E73] dark:text-[#CBD5E1]',
      });
    }
  }

  const statGridColsClass =
    compactStatTiles.length >= 4
      ? 'grid-cols-2 sm:grid-cols-4'
      : compactStatTiles.length === 3
        ? 'grid-cols-3'
        : compactStatTiles.length === 2
          ? 'grid-cols-2'
          : 'grid-cols-1';

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="player-profile-modal-title"
      data-testid="player-profile-modal"
      className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center p-0 sm:p-5 bg-black/62 backdrop-blur-md ios-backdrop-enter overscroll-contain"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="ios-sheet-enter relative w-full max-w-[calc(100vw-16px)] sm:max-w-lg max-h-[88dvh] rounded-t-[26px] sm:rounded-[28px] bg-[#F8F9FC]/97 dark:bg-[#10131C]/97 backdrop-blur-2xl border border-black/[0.08] dark:border-white/[0.12] shadow-[0_36px_96px_-20px_rgba(0,0,0,0.85)] flex flex-col overflow-hidden">
        {/* Subtle top ambient glow in the player's club color */}
        <div
          aria-hidden="true"
          data-testid="player-profile-ambient-glow"
          className="pointer-events-none absolute inset-x-0 top-0 h-48"
          style={{
            background: `radial-gradient(ellipse 78% 100% at 50% -20%, ${clubAccent}30 0%, transparent 74%)`,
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
        <div className="relative z-10 px-5 sm:px-6 pt-3 sm:pt-5 pb-4 border-b border-black/[0.06] dark:border-white/[0.08] flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3.5 min-w-0">
            {/* Player Photo with styled club-colored jersey number fallback */}
            <div
              className="relative w-16 h-16 rounded-full overflow-hidden flex items-center justify-center shrink-0 ring-2 shadow-[0_10px_24px_-10px_rgba(0,0,0,0.65)]"
              style={{
                backgroundColor: `${clubAccent}26`,
                borderColor: `${clubAccent}55`,
                boxShadow: `0 0 0 2px ${clubAccent}55`,
              }}
            >
              <span
                className="font-mono-num tabular-nums font-extrabold text-lg text-white select-none flex items-center justify-center w-full h-full"
                style={{ backgroundColor: clubAccent }}
              >
                {resolvedJersey ? `#${resolvedJersey}` : getInitials(player.name)}
              </span>
              {resolvedPhotoUrl && !imgFailed && (
                <img
                  src={resolvedPhotoUrl}
                  alt={player.name}
                  referrerPolicy="no-referrer"
                  decoding="async"
                  onLoad={(e) => {
                    if (e.currentTarget.naturalWidth > 0) setImgLoaded(true);
                    else setImgFailed(true);
                  }}
                  onError={() => setImgFailed(true)}
                  className={`absolute inset-0 w-full h-full object-cover object-top bg-[#0D111A] transition-opacity duration-300 ${
                    imgLoaded ? 'opacity-100' : 'opacity-0'
                  }`}
                />
              )}
            </div>

            <div className="min-w-0 space-y-1.5">
              {/* Club Badge (clickable to open ClubProfileModal when wired) */}
              {onOpenClub ? (
                <button
                  type="button"
                  data-testid="player-profile-club-trigger"
                  onClick={() => {
                    onClose();
                    onOpenClub(player.club, player.clubLogoUrl);
                  }}
                  className="inline-flex items-center gap-1.5 px-2 py-0.5 -ml-2 rounded-full hover:bg-black/[0.05] dark:hover:bg-white/[0.08] text-xs font-semibold text-[#515154] dark:text-[#CBD5E1] transition-colors max-w-full cursor-pointer"
                >
                  <ClubCrest
                    club={player.club}
                    logoUrl={player.clubLogoUrl}
                    size="xs"
                  />
                  <span className="truncate">{player.club.name}</span>
                  <ChevronRight className="w-3 h-3 opacity-65 shrink-0" aria-hidden="true" />
                </button>
              ) : (
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#515154] dark:text-[#CBD5E1] min-w-0">
                  <ClubCrest
                    club={player.club}
                    logoUrl={player.clubLogoUrl}
                    size="xs"
                  />
                  <span className="truncate">{player.club.name}</span>
                </div>
              )}

              <div className="flex items-center gap-2 min-w-0">
                <h2
                  id="player-profile-modal-title"
                  className="font-display font-bold text-lg sm:text-xl leading-tight tracking-[-0.02em] text-[#1D1D1F] dark:text-white truncate"
                >
                  {player.name}
                </h2>
                {player.isCaptain && (
                  <span className="px-1.5 py-0.5 rounded-md bg-[#FFB340]/20 border border-[#FFB340]/45 text-[10px] font-black text-[#9A5B00] dark:text-[#FFB340] shrink-0">
                    C
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono-num tabular-nums text-[#6E6E73] dark:text-[#94A3B8]">
                {resolvedJersey && (
                  <span className="px-2 py-0.5 rounded-full bg-black/[0.05] dark:bg-white/[0.07] font-bold text-[#1D1D1F] dark:text-white">
                    #{resolvedJersey}
                  </span>
                )}
                {resolvedPosition && (
                  <span className="px-2 py-0.5 rounded-full bg-black/[0.05] dark:bg-white/[0.07] font-semibold">
                    {resolvedPosition}
                  </span>
                )}
                {resolvedNationality && (
                  <span
                    data-testid="player-profile-nationality"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/[0.05] dark:bg-white/[0.07] font-sans font-semibold text-[#515154] dark:text-[#CBD5E1]"
                  >
                    <Globe2 className="w-3 h-3 opacity-75 shrink-0" aria-hidden="true" />
                    <span className="truncate max-w-[130px]">{resolvedNationality}</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'pl' ? 'Zamknij profil zawodnika' : 'Close player profile'}
            data-testid="close-player-profile-modal"
            className="w-9 h-9 rounded-full bg-black/[0.05] dark:bg-white/[0.08] hover:bg-black/[0.1] dark:hover:bg-white/[0.15] text-[#1D1D1F] dark:text-white inline-flex items-center justify-center transition-all active:scale-95 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="relative z-10 flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-6 py-4 space-y-4">
          {/* Match Performance Badges (LIVE / FINISHED only) */}
          {perfChips.length > 0 && (
            <div
              data-testid="player-match-badges"
              className="flex flex-wrap items-center gap-1.5"
            >
              {perfChips.map((chip) => (
                <span
                  key={chip.id}
                  className={`inline-flex items-center px-2.5 py-1 rounded-full border text-[11px] font-bold font-mono-num tabular-nums ${chip.tone}`}
                >
                  {chip.text}
                </span>
              ))}
            </div>
          )}

          {/* Compact Stat Tiles Grid: Mecze, Gole, Asysty, Kartki (ONLY real API data) */}
          {isLoadingSeason && compactStatTiles.length === 0 ? (
            <div
              data-testid="player-stat-tiles-loading"
              className="grid grid-cols-2 sm:grid-cols-4 gap-2.5"
            >
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="rounded-2xl bg-black/[0.035] dark:bg-white/[0.04] border border-black/[0.06] dark:border-white/[0.08] p-3 text-center space-y-1.5"
                >
                  <Shimmer className="h-3 w-12 mx-auto rounded" />
                  <Shimmer className="h-6 w-10 mx-auto rounded-md" />
                </div>
              ))}
            </div>
          ) : compactStatTiles.length > 0 ? (
            <div
              data-testid="player-compact-stat-tiles"
              className={`grid ${statGridColsClass} gap-2.5`}
            >
              {compactStatTiles.map((tile) => (
                <div
                  key={tile.key}
                  data-testid={`player-stat-tile-${tile.key}`}
                  className={`rounded-2xl border p-3 text-center ${tile.toneClass}`}
                >
                  <div className="text-[10.5px] font-semibold opacity-80">
                    {tile.label}
                  </div>
                  <div className="font-mono-num tabular-nums text-base sm:text-lg font-extrabold mt-0.5 whitespace-nowrap">
                    {tile.value}
                  </div>
                  {tile.sub && (
                    <div className="text-[9.5px] font-semibold uppercase tracking-wider opacity-60 mt-0.5">
                      {tile.sub}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : null}

          {/* Comparison Table: "Ten mecz" vs "Śr. / mecz" (rendered ONLY when real data exists) */}
          {comparisonRows.length > 0 && (
            <div
              data-testid="player-stats-comparison-table"
              className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white/75 dark:bg-white/[0.025] overflow-hidden"
            >
              <div className="px-4 py-2.5 border-b border-black/[0.06] dark:border-white/[0.08] grid grid-cols-[1fr_80px_84px] sm:grid-cols-[1fr_96px_104px] items-center gap-2 text-[10.5px] font-bold uppercase tracking-wider text-[#6E6E73] dark:text-[#8E8E93]">
                <span>{lang === 'pl' ? 'Statystyka' : 'Stat'}</span>
                <span className="text-right">
                  {lang === 'pl' ? 'Ten mecz' : 'This match'}
                </span>
                <span className="text-right">
                  {lang === 'pl' ? 'Śr. / mecz' : 'Season avg'}
                </span>
              </div>

              <div className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                {comparisonRows.map((row) => {
                  const isAboveAvg =
                    !isPreMatch &&
                    row.positive &&
                    row.matchVal !== null &&
                    row.seasonAvg !== null &&
                    row.matchVal > row.seasonAvg;

                  return (
                    <div
                      key={row.key}
                      data-testid={`player-stat-row-${row.key}`}
                      className="px-4 py-2.5 grid grid-cols-[1fr_80px_84px] sm:grid-cols-[1fr_96px_104px] items-center gap-2 text-xs"
                    >
                      <span className="font-medium text-[#1D1D1F] dark:text-[#E2E8F0] truncate">
                        {row.label[lang]}
                      </span>

                      <span
                        className={`inline-flex items-center justify-end gap-0.5 font-mono-num tabular-nums text-right ${
                          isAboveAvg
                            ? 'font-extrabold text-emerald-600 dark:text-emerald-400'
                            : row.matchVal !== null && !isPreMatch
                              ? 'font-bold text-[#1D1D1F] dark:text-white'
                              : 'font-medium text-[#86868B] dark:text-[#636366]'
                        }`}
                      >
                        <span>
                          {isPreMatch
                            ? '—'
                            : formatStatNumber(row.matchVal, false, row.suffix)}
                        </span>
                        {isAboveAvg && (
                          <ArrowUp
                            className="w-3 h-3 text-emerald-500 shrink-0"
                            aria-label={
                              lang === 'pl'
                                ? 'Powyżej średniej sezonowej'
                                : 'Above season average'
                            }
                          />
                        )}
                      </span>

                      <div className="flex justify-end">
                        {isLoadingSeason ? (
                          <Shimmer className="h-3.5 w-10 rounded" />
                        ) : (
                          <span className="font-mono-num tabular-nums font-semibold text-[#6E6E73] dark:text-[#94A3B8] text-right">
                            {formatStatNumber(row.seasonAvg, true, row.suffix)}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* "Powiązane newsy" — strict surname word-match from currently loaded live news feed */}
          {relatedNews.length > 0 && (
            <section
              data-testid="player-related-news"
              className="space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#6E6E73] dark:text-[#94A3B8]">
                  <Newspaper className="w-3.5 h-3.5 text-[#0A84FF]" aria-hidden="true" />
                  <span>{lang === 'pl' ? 'Powiązane newsy' : 'Related news'}</span>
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
                      data-testid="player-related-news-item"
                      onClick={() => {
                        if (!onOpenArticle) return;
                        onClose();
                        onOpenArticle(article);
                      }}
                      disabled={!onOpenArticle}
                      className="w-full text-left px-3.5 py-3 rounded-2xl bg-white/85 dark:bg-white/[0.04] hover:bg-white dark:hover:bg-white/[0.08] border border-black/[0.06] dark:border-white/[0.08] hover:border-black/[0.14] dark:hover:border-white/[0.16] flex items-center justify-between gap-3 transition-all duration-150 active:scale-[0.98] cursor-pointer disabled:cursor-default"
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

          {/* Transparent Data Attribution Note */}
          <p className="text-[11px] text-[#86868B] dark:text-[#6E7280] text-center pb-1">
            {isPreMatch
              ? lang === 'pl'
                ? 'Mecz jeszcze się nie rozpoczął — statystyki z tego meczu pojawią się po pierwszym gwizdku (dane ESPN).'
                : 'Match has not started yet — live match stats appear after kickoff (ESPN data).'
              : lang === 'pl'
                ? 'Dane meczowe i średnie sezonowe pobierane bezpośrednio z ESPN.'
                : 'Match stats and season averages fetched live from ESPN.'}
          </p>
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(modalContent, document.body);
}
