import { useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDown,
  ArrowUp,
  Calendar,
  ChevronRight,
  Heart,
  Radio,
  Trophy,
  User,
  X,
} from 'lucide-react';
import type {
  Language,
  LeagueId,
  LeagueLeaderPlayer,
  MatchPick,
  StandingRow,
  StandingZone,
} from '../../types/portal';
import { resolveStandingsClubId } from '../../../services/standingsEngine';
import { resolveClubColorRgb } from '../../../services/ambientTheme';
import { CLUBS_BY_ID } from '../../data/catalog';
import { resolveClubDisplay } from '../../utils/clubResolver';
import { LeagueLogo } from '../LeagueLogo';
import { TeamCrest } from '../TeamCrest';

interface ClubStatsModalProps {
  row: StandingRow | null;
  leagueId: Exclude<LeagueId, 'all'>;
  leagueName: string;
  leagueLogoUrl?: string;
  lang: Language;
  picks: MatchPick[];
  leaguePlayers: LeagueLeaderPlayer[];
  followedClubIds: string[];
  onToggleFollowClub?: (clubId: string) => void;
  onSelectPlayer?: (player: LeagueLeaderPlayer) => void;
  onOpenMatch?: (pick: MatchPick) => void;
  onClose: () => void;
}

function getZoneLabel(zone: StandingZone, lang: Language): { text: string; tone: string } | null {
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
        tone: 'bg-[#30D158]/14 text-[#1C8D3E] dark:text-[#30D158] border-[#30D158]/30',
      };
    case 'relegation':
      return {
        text: lang === 'pl' ? 'Strefa spadkowa' : 'Relegation Zone',
        tone: 'bg-[#FF375F]/14 text-[#D70039] dark:text-[#FF375F] border-[#FF375F]/30',
      };
    default:
      return null;
  }
}

export function ClubStatsModal({
  row,
  leagueId,
  leagueName,
  leagueLogoUrl,
  lang,
  picks,
  leaguePlayers,
  followedClubIds,
  onToggleFollowClub,
  onSelectPlayer,
  onOpenMatch,
  onClose,
}: ClubStatsModalProps) {
  useEffect(() => {
    if (!row) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [row, onClose]);

  const catalogClubId = useMemo(
    () => (row ? resolveStandingsClubId(row) : null),
    [row]
  );

  const isFollowed = Boolean(catalogClubId && followedClubIds.includes(catalogClubId));

  const clubMatches = useMemo(() => {
    if (!row) return [];
    const norm = row.teamName.toLowerCase();
    return picks
      .filter((p) => {
        if (p.homeTeamEspnId === row.teamId || p.awayTeamEspnId === row.teamId) return true;
        const h = (p.homeTeamName ?? p.homeClubId).toLowerCase();
        const a = (p.awayTeamName ?? p.awayClubId).toLowerCase();
        return h === norm || a === norm || h.includes(norm) || a.includes(norm);
      })
      .slice(0, 3);
  }, [row, picks]);

  const clubLeaders = useMemo(() => {
    if (!row) return [];
    const norm = row.teamName.toLowerCase();
    return leaguePlayers
      .filter(
        (p) =>
          (p.teamId && p.teamId === row.teamId) ||
          p.teamName.toLowerCase() === norm
      )
      .sort((a, b) => b.goalContributions - a.goalContributions || b.goals - a.goals)
      .slice(0, 4);
  }, [row, leaguePlayers]);

  if (!row) return null;

  const zoneInfo = getZoneLabel(row.zone, lang);
  const ppg = row.played > 0 ? (row.points / row.played).toFixed(2) : '0.00';
  const gpg = row.played > 0 ? (row.goalsFor / row.played).toFixed(2) : '0.00';
  const gdStr = row.goalDiff > 0 ? `+${row.goalDiff}` : String(row.goalDiff);
  const formLetters =
    lang === 'pl' ? { W: 'Z', D: 'R', L: 'P' } : { W: 'W', D: 'D', L: 'L' };

  const clubDisplay = resolveClubDisplay(
    catalogClubId ?? row.teamId,
    row.teamName,
    CLUBS_BY_ID,
    lang
  );
  const clubGlowRgb = resolveClubColorRgb(
    clubDisplay.primaryColor,
    clubDisplay.secondaryColor,
    '10, 132, 255'
  );

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={row.teamName}
      data-testid="club-stats-modal"
      className="fixed inset-0 z-[82] flex items-end sm:items-center justify-center sm:p-6 bg-black/62 backdrop-blur-md"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="ios-sheet-enter relative w-full max-w-[calc(100vw-24px)] sm:max-w-xl max-h-[90dvh] rounded-[26px] sm:rounded-[28px] bg-[#F8F9FC]/96 dark:bg-[#10131C]/96 border border-black/[0.08] dark:border-white/[0.12] shadow-[0_32px_90px_-24px_rgba(0,0,0,0.82)] flex flex-col overflow-hidden">
        {/* Soft Top-Center Ambient Club Glow */}
        <div
          aria-hidden="true"
          data-testid="club-modal-ambient-glow"
          className="pointer-events-none absolute inset-x-0 top-0 h-44"
          style={{
            backgroundImage: `radial-gradient(ellipse 72% 100% at 50% -18%, rgba(${clubGlowRgb}, 0.16) 0%, transparent 74%)`,
          }}
        />
        {/* Mobile iOS drag handle */}
        <div className="relative z-10 sm:hidden flex justify-center pt-2.5 pb-1">
          <span
            className="w-10 h-1 rounded-full bg-black/15 dark:bg-white/20"
            aria-hidden="true"
          />
        </div>

        {/* Header */}
        <div className="relative z-10 px-5 sm:px-6 pt-3 sm:pt-5 pb-4 border-b border-black/[0.06] dark:border-white/[0.06] flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-14 h-14 rounded-2xl bg-black/[0.04] dark:bg-white/[0.06] border border-black/[0.06] dark:border-white/[0.08] flex items-center justify-center shrink-0">
              <TeamCrest
                name={row.teamName}
                shortName={row.shortName}
                logoUrl={row.logoUrl}
                size="lg"
              />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#6E6E73] dark:text-[#98989D]">
                <LeagueLogo
                  leagueId={leagueId}
                  logoUrl={leagueLogoUrl}
                  name={leagueName}
                  size="xs"
                />
                <span className="truncate">{leagueName}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num tabular-nums font-bold text-[#1D1D1F] dark:text-white">
                  #{row.rank}
                </span>
                {row.liveRankDelta !== undefined && row.liveRankDelta !== 0 && (
                  <span
                    className={`inline-flex items-center gap-0.5 font-mono-num tabular-nums text-[11px] font-bold ${
                      row.liveRankDelta > 0
                        ? 'text-[#1C8D3E] dark:text-[#30D158]'
                        : 'text-[#D70039] dark:text-[#FF375F]'
                    }`}
                  >
                    {row.liveRankDelta > 0 ? (
                      <ArrowUp className="w-3 h-3" aria-hidden="true" />
                    ) : (
                      <ArrowDown className="w-3 h-3" aria-hidden="true" />
                    )}
                    {Math.abs(row.liveRankDelta)}
                  </span>
                )}
              </div>
              <h2 className="font-display font-bold text-xl sm:text-2xl tracking-[-0.02em] text-[#1D1D1F] dark:text-white truncate">
                {row.teamName}
              </h2>
              {zoneInfo && (
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${zoneInfo.tone}`}
                >
                  <Trophy className="w-3 h-3" aria-hidden="true" />
                  <span>{zoneInfo.text}</span>
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {catalogClubId && onToggleFollowClub && (
              <button
                type="button"
                data-testid="club-modal-follow-btn"
                onClick={() => onToggleFollowClub(catalogClubId)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer active:scale-[0.97] ${
                  isFollowed
                    ? 'bg-[#FF375F]/15 text-[#D70039] dark:text-[#FF375F] border border-[#FF375F]/35'
                    : 'bg-black/[0.05] dark:bg-white/[0.08] text-[#1D1D1F] dark:text-white hover:bg-black/[0.09] dark:hover:bg-white/[0.14]'
                }`}
              >
                <Heart
                  className={`w-3.5 h-3.5 ${isFollowed ? 'fill-current' : ''}`}
                  aria-hidden="true"
                />
                <span className="hidden sm:inline">
                  {isFollowed
                    ? lang === 'pl'
                      ? 'Obserwujesz'
                      : 'Following'
                    : lang === 'pl'
                      ? 'Obserwuj'
                      : 'Follow'}
                </span>
              </button>
            )}
            <button
              type="button"
              data-testid="close-club-stats-modal"
              onClick={onClose}
              aria-label={lang === 'pl' ? 'Zamknij statystyki klubu' : 'Close club stats'}
              className="w-9 h-9 rounded-full bg-black/[0.05] dark:bg-white/[0.08] hover:bg-black/[0.1] dark:hover:bg-white/[0.16] text-[#1D1D1F] dark:text-white inline-flex items-center justify-center transition-all duration-150 active:scale-[0.97] cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="overflow-y-auto flex-1 px-5 sm:px-6 py-5 space-y-5">
          {/* Live Match Banner if currently playing */}
          {row.isLive && (
            <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-[#FF375F]/12 border border-[#FF375F]/30">
              <div className="flex items-center gap-2 text-xs font-bold text-[#D70039] dark:text-[#FF375F]">
                <Radio className="w-3.5 h-3.5 animate-pulse" aria-hidden="true" />
                <span>
                  {lang === 'pl' ? 'Mecz na żywo' : 'Live match'} · {row.liveClock || 'LIVE'}
                </span>
              </div>
              <div className="font-mono-num tabular-nums text-sm font-extrabold text-[#1D1D1F] dark:text-white">
                {row.liveScoreLabel}{' '}
                {row.liveOpponentName && (
                  <span className="font-sans font-medium text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                    vs {row.liveOpponentName}
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Core Season KPI Grid */}
          <div className="grid grid-cols-3 gap-2.5">
            {[
              {
                label: lang === 'pl' ? 'Punkty' : 'Points',
                value: String(row.points),
                highlight: true,
              },
              {
                label: lang === 'pl' ? 'Mecze' : 'Played',
                value: String(row.played),
              },
              {
                label: lang === 'pl' ? 'Bilans W-R-P' : 'Record W-D-L',
                value: `${row.wins}-${row.draws}-${row.losses}`,
              },
              {
                label: lang === 'pl' ? 'Bramki' : 'Goals',
                value: `${row.goalsFor}:${row.goalsAgainst}`,
              },
              {
                label: lang === 'pl' ? 'Różnica +/-' : 'Goal Diff',
                value: gdStr,
                tone:
                  row.goalDiff > 0
                    ? 'text-[#1C8D3E] dark:text-[#30D158]'
                    : row.goalDiff < 0
                      ? 'text-[#D70039] dark:text-[#FF375F]'
                      : undefined,
              },
              {
                label: lang === 'pl' ? 'Pkt / Mecz' : 'Pts / Game',
                value: ppg,
                sub: `${gpg} ${lang === 'pl' ? 'gol/m' : 'g/m'}`,
              },
            ].map((stat) => (
              <div
                key={stat.label}
                className={`p-3.5 rounded-2xl border ${
                  stat.highlight
                    ? 'bg-[#0A84FF]/10 border-[#0A84FF]/28'
                    : 'bg-white/95 dark:bg-[#151925]/92 border-black/[0.06] dark:border-white/[0.08]'
                }`}
              >
                <div className="text-[11px] font-semibold text-[#6E6E73] dark:text-[#8E8E93]">
                  {stat.label}
                </div>
                <div
                  className={`mt-1 font-mono-num tabular-nums font-extrabold text-xl tracking-tight ${
                    stat.tone ??
                    (stat.highlight
                      ? 'text-[#0066CC] dark:text-[#5AC8FA]'
                      : 'text-[#1D1D1F] dark:text-white')
                  }`}
                >
                  {stat.value}
                </div>
                {stat.sub && (
                  <div className="font-mono-num tabular-nums text-[10px] text-[#86868B] dark:text-[#8E8E93] mt-0.5">
                    {stat.sub}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Last 5 Form */}
          {row.form && row.form.length > 0 && (
            <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-white/95 dark:bg-[#151925]/92 border border-black/[0.06] dark:border-white/[0.08]">
              <span className="text-xs font-semibold text-[#515154] dark:text-[#A1A1AA]">
                {lang === 'pl' ? 'Ostatnie 5 meczów (Forma)' : 'Recent Form (Last 5)'}
              </span>
              <div className="flex items-center gap-1.5">
                {row.form.slice(0, 5).map((r, idx) => (
                  <span
                    key={idx}
                    className={`w-6 h-6 rounded-full inline-flex items-center justify-center font-mono-num text-[11px] font-bold text-white ${
                      r === 'W'
                        ? 'bg-[#30D158]'
                        : r === 'D'
                          ? 'bg-[#8E8E93]'
                          : 'bg-[#FF375F]'
                    }`}
                  >
                    {formLetters[r]}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Club Top Leaders from ESPN */}
          {clubLeaders.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#6E6E73] dark:text-[#8E8E93]">
                <User className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {lang === 'pl' ? 'Liderzy drużyny w tym sezonie' : 'Season Squad Leaders'}
                </span>
              </div>
              <div className="rounded-2xl border border-black/[0.06] dark:border-white/[0.08] overflow-hidden divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                {clubLeaders.map((player) => (
                  <button
                    key={player.athleteId}
                    type="button"
                    onClick={() => onSelectPlayer?.(player)}
                    className="w-full px-3.5 py-2.5 bg-white/95 dark:bg-[#151925]/92 hover:bg-black/[0.03] dark:hover:bg-white/[0.05] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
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
            </div>
          )}

          {/* Club Fixtures in current ESPN window */}
          {clubMatches.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#6E6E73] dark:text-[#8E8E93]">
                <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {lang === 'pl' ? 'Mecze klubu w kalendarzu ESPN' : 'Club Fixtures (ESPN)'}
                </span>
              </div>
              <div className="space-y-2">
                {clubMatches.map((pick) => (
                  <button
                    key={pick.id}
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenMatch?.(pick);
                    }}
                    className="w-full px-3.5 py-2.5 rounded-2xl bg-white/95 dark:bg-[#151925]/92 hover:bg-black/[0.03] dark:hover:bg-white/[0.05] border border-black/[0.06] dark:border-white/[0.08] hover:border-black/[0.14] dark:hover:border-white/[0.16] flex items-center justify-between gap-2 text-left transition-all duration-150 active:scale-[0.97] cursor-pointer"
                  >
                    <div className="min-w-0 text-xs sm:text-sm font-semibold text-[#1D1D1F] dark:text-white truncate">
                      {pick.homeTeamName ?? pick.homeClubId} vs {pick.awayTeamName ?? pick.awayClubId}
                    </div>
                    <div className="flex items-center gap-2 shrink-0 font-mono-num tabular-nums text-xs font-bold text-[#0A84FF]">
                      {pick.matchState === 'in' || pick.matchState === 'post'
                        ? `${pick.homeScore ?? '0'}:${pick.awayScore ?? '0'}`
                        : pick.kickoff[lang]}
                      <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalContent, document.body)
    : modalContent;
}
