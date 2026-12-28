import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronRight, Globe2, Newspaper, Target, X } from 'lucide-react';
import type {
  Language,
  LeagueId,
  LeagueLeaderPlayer,
  NewsArticle,
  StandingRow,
} from '../../types/portal';
import {
  getPlayerInitials,
  resolveStandingsClubId,
} from '../../../services/standingsEngine';
import { resolveClubColorRgb } from '../../../services/ambientTheme';
import { CLUBS_BY_ID } from '../../data/catalog';
import { resolveClubDisplay } from '../../utils/clubResolver';
import { filterRelatedPlayerNews } from '../../utils/profileNewsMatcher';
import { LeagueLogo } from '../LeagueLogo';
import { TeamCrest } from '../TeamCrest';

interface PlayerStatsModalProps {
  player: LeagueLeaderPlayer | null;
  leagueId: Exclude<LeagueId, 'all'>;
  leagueName: string;
  lang: Language;
  clubRow?: StandingRow | null;
  articles?: NewsArticle[];
  onOpenArticle?: (article: NewsArticle) => void;
  onOpenClub?: (row: StandingRow) => void;
  onClose: () => void;
}

export function PlayerStatsModal({
  player,
  leagueId,
  leagueName,
  lang,
  clubRow,
  articles = [],
  onOpenArticle,
  onOpenClub,
  onClose,
}: PlayerStatsModalProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [imgLoaded, setImgLoaded] = useState(false);

  useEffect(() => {
    setImgFailed(false);
    setImgLoaded(false);
  }, [player?.athleteId]);

  useEffect(() => {
    if (!player) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [player, onClose]);

  const relatedNews = useMemo(
    () => (player ? filterRelatedPlayerNews(articles, player.name, 4) : []),
    [articles, player]
  );

  if (!player) return null;

  const ga = player.goals + player.assists;
  const hasMatches = typeof player.matches === 'number' && player.matches > 0;
  const gaPerMatch = hasMatches ? (ga / player.matches).toFixed(2) : null;
  const goalsPerMatch = hasMatches
    ? (player.goals / player.matches).toFixed(2)
    : null;
  const initials = getPlayerInitials(player.name);

  const catalogClubId = clubRow ? resolveStandingsClubId(clubRow) : null;
  const clubDisplay = resolveClubDisplay(
    catalogClubId ?? player.teamId ?? player.teamName,
    player.teamName,
    CLUBS_BY_ID,
    lang
  );
  const clubGlowRgb = resolveClubColorRgb(
    clubDisplay.primaryColor,
    clubDisplay.secondaryColor,
    '10, 132, 255'
  );

  const statTiles = [
    ...(hasMatches
      ? [
          {
            key: 'matches',
            label: lang === 'pl' ? 'Mecze' : 'Matches',
            value: String(player.matches),
            cls: 'bg-white/95 dark:bg-[#151925]/92 border-black/[0.06] dark:border-white/[0.08] text-[#1D1D1F] dark:text-white',
            labelCls: 'text-[#6E6E73] dark:text-[#8E8E93]',
          },
        ]
      : []),
    {
      key: 'goals',
      label: lang === 'pl' ? 'Gole' : 'Goals',
      value: String(player.goals),
      cls: 'bg-[#0A84FF]/10 border-[#0A84FF]/28 text-[#0066CC] dark:text-white',
      labelCls: 'text-[#0066CC] dark:text-[#5AC8FA]',
    },
    {
      key: 'assists',
      label: lang === 'pl' ? 'Asysty' : 'Assists',
      value: String(player.assists),
      cls: 'bg-[#30D158]/10 border-[#30D158]/28 text-[#1C8D3E] dark:text-[#30D158]',
      labelCls: 'text-[#1C8D3E] dark:text-[#30D158]',
    },
    {
      key: 'cards',
      label: lang === 'pl' ? 'Kartki' : 'Cards',
      value: `🟨 ${player.yellowCards} · 🟥 ${player.redCards}`,
      cls: 'bg-amber-500/10 border-amber-500/28 text-amber-800 dark:text-amber-200',
      labelCls: 'text-amber-700 dark:text-amber-300',
    },
  ];

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={player.name}
      data-testid="player-stats-modal"
      className="fixed inset-0 z-[82] flex items-end sm:items-center justify-center sm:p-6 bg-black/62 backdrop-blur-md overscroll-contain"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="ios-sheet-enter relative w-full max-w-[calc(100vw-16px)] sm:max-w-lg max-h-[88dvh] rounded-t-[26px] sm:rounded-[28px] bg-[#F8F9FC]/96 dark:bg-[#10131C]/96 border border-black/[0.08] dark:border-white/[0.12] shadow-[0_32px_90px_-24px_rgba(0,0,0,0.82)] flex flex-col overflow-hidden">
        {/* Soft Top-Center Ambient Club Glow */}
        <div
          aria-hidden="true"
          data-testid="player-modal-ambient-glow"
          className="pointer-events-none absolute inset-x-0 top-0 h-44"
          style={{
            backgroundImage: `radial-gradient(ellipse 72% 100% at 50% -18%, rgba(${clubGlowRgb}, 0.18) 0%, transparent 74%)`,
          }}
        />
        {/* Mobile iOS drag handle */}
        <div className="relative z-10 sm:hidden flex justify-center pt-2.5 pb-1 shrink-0">
          <span
            className="w-10 h-1 rounded-full bg-black/15 dark:bg-white/20"
            aria-hidden="true"
          />
        </div>

        {/* Header */}
        <div className="relative z-10 px-5 sm:px-6 pt-3 sm:pt-5 pb-4 border-b border-black/[0.06] dark:border-white/[0.06] flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3.5 min-w-0">
            {/* Player Headshot or Crisp Initials Avatar */}
            <div className="relative w-16 h-16 rounded-full bg-gradient-to-br from-[#0A84FF]/20 via-black/[0.04] to-[#FFB340]/15 dark:from-[#0A84FF]/25 dark:via-white/[0.06] dark:to-[#FFB340]/20 border border-black/[0.08] dark:border-white/[0.12] overflow-hidden flex items-center justify-center shrink-0">
              <span className="font-display font-bold text-lg text-[#1D1D1F] dark:text-white select-none">
                {initials}
              </span>
              {!imgFailed && player.headshotUrl && (
                <img
                  src={player.headshotUrl}
                  alt={player.name}
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  decoding="async"
                  onLoad={() => setImgLoaded(true)}
                  onError={() => setImgFailed(true)}
                  className={`absolute inset-0 w-full h-full object-cover object-top transition-opacity duration-300 ${
                    imgLoaded ? 'opacity-100' : 'opacity-0'
                  }`}
                />
              )}
            </div>

            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#6E6E73] dark:text-[#98989D]">
                <LeagueLogo leagueId={leagueId} name={leagueName} size="xs" />
                <span className="truncate">{leagueName}</span>
                {player.jersey && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-num tabular-nums">#{player.jersey}</span>
                  </>
                )}
              </div>
              <h2 className="font-display font-bold text-xl sm:text-2xl tracking-[-0.02em] text-[#1D1D1F] dark:text-white truncate">
                {player.name}
              </h2>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#6E6E73] dark:text-[#A1A1AA]">
                {player.position && (
                  <span className="px-2 py-0.5 rounded-full bg-black/[0.05] dark:bg-white/[0.07] font-semibold">
                    {player.position}
                  </span>
                )}
                {player.nationality && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/[0.05] dark:bg-white/[0.07] font-semibold">
                    <Globe2 className="w-3 h-3 opacity-75 shrink-0" aria-hidden="true" />
                    <span>{player.nationality}</span>
                  </span>
                )}
                {typeof player.age === 'number' && player.age > 0 && (
                  <span className="font-mono-num tabular-nums px-2 py-0.5 rounded-full bg-black/[0.05] dark:bg-white/[0.07]">
                    {player.age} {lang === 'pl' ? 'lat' : 'y/o'}
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            data-testid="close-player-stats-modal"
            onClick={onClose}
            aria-label={lang === 'pl' ? 'Zamknij profil zawodnika' : 'Close player profile'}
            className="w-9 h-9 rounded-full bg-black/[0.05] dark:bg-white/[0.08] hover:bg-black/[0.1] dark:hover:bg-white/[0.16] text-[#1D1D1F] dark:text-white inline-flex items-center justify-center transition-all duration-150 active:scale-[0.97] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="relative z-10 overflow-y-auto overscroll-contain flex-1 min-h-0 px-5 sm:px-6 py-5 space-y-5">
          {/* Club Banner (clickable to open ClubProfileModal if clubRow is known) */}
          {clubRow && onOpenClub ? (
            <button
              type="button"
              onClick={() => onOpenClub(clubRow)}
              className="w-full px-4 py-3 rounded-2xl bg-white/95 dark:bg-[#151925]/92 hover:bg-black/[0.03] dark:hover:bg-white/[0.05] border border-black/[0.06] dark:border-white/[0.08] hover:border-black/[0.14] dark:hover:border-white/[0.16] flex items-center justify-between gap-3 transition-all duration-150 active:scale-[0.97] cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <TeamCrest
                  name={player.teamName}
                  shortName={player.teamShortName}
                  logoUrl={player.teamLogoUrl}
                  size="sm"
                />
                <div className="text-left min-w-0">
                  <div className="text-sm font-bold text-[#1D1D1F] dark:text-white truncate">
                    {player.teamName}
                  </div>
                  <div className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93] font-mono-num tabular-nums">
                    #{clubRow.rank} · {clubRow.points} {lang === 'pl' ? 'pkt' : 'pts'}
                  </div>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0A84FF] shrink-0">
                <span>{lang === 'pl' ? 'Profil klubu' : 'Club profile'}</span>
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </span>
            </button>
          ) : (
            <div className="px-4 py-3 rounded-2xl bg-white/95 dark:bg-[#151925]/92 border border-black/[0.06] dark:border-white/[0.08] flex items-center gap-2.5">
              <TeamCrest
                name={player.teamName}
                shortName={player.teamShortName}
                logoUrl={player.teamLogoUrl}
                size="sm"
              />
              <span className="text-sm font-bold text-[#1D1D1F] dark:text-white">
                {player.teamName}
              </span>
            </div>
          )}

          {/* Compact Stat Tiles Grid: Mecze, Gole, Asysty, Kartki */}
          <div
            data-testid="player-stats-kpi-grid"
            className={`grid ${
              statTiles.length >= 4 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'
            } gap-2.5`}
          >
            {statTiles.map((tile) => (
              <div
                key={tile.key}
                className={`p-3.5 rounded-2xl border text-center ${tile.cls}`}
              >
                <div className={`text-[11px] font-semibold ${tile.labelCls}`}>
                  {tile.label}
                </div>
                <div className="mt-1 font-mono-num tabular-nums font-extrabold text-lg sm:text-xl whitespace-nowrap">
                  {tile.value}
                </div>
              </div>
            ))}
          </div>

          {/* Efficiency Metrics (only shown when real per-match / shot / pass metrics exist) */}
          {(goalsPerMatch !== null ||
            (typeof player.shotsOnTarget === 'number' && player.shotsOnTarget > 0) ||
            (typeof player.accuratePasses === 'number' && player.accuratePasses > 0)) && (
            <div className="p-3.5 rounded-2xl bg-white/95 dark:bg-[#151925]/92 border border-black/[0.06] dark:border-white/[0.08] space-y-2">
              <div className="flex items-center justify-between text-[11px] font-bold text-[#6E6E73] dark:text-[#8E8E93]">
                <span className="inline-flex items-center gap-1.5">
                  <Target className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{lang === 'pl' ? 'Skuteczność i wkład' : 'Efficiency & output'}</span>
                </span>
                <span className="font-mono-num tabular-nums text-[#B26A00] dark:text-[#FFD60A]">
                  {lang === 'pl' ? 'Kanadyjska' : 'G+A'}: {ga}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                {goalsPerMatch !== null && (
                  <div className="flex items-center justify-between">
                    <span className="text-[#6E6E73] dark:text-[#A1A1AA]">
                      {lang === 'pl' ? 'Gole / mecz' : 'Goals / match'}
                    </span>
                    <span className="font-mono-num tabular-nums font-bold text-[#1D1D1F] dark:text-white">
                      {goalsPerMatch}
                    </span>
                  </div>
                )}
                {gaPerMatch !== null && (
                  <div className="flex items-center justify-between">
                    <span className="text-[#6E6E73] dark:text-[#A1A1AA]">
                      {lang === 'pl' ? 'G+A / mecz' : 'G+A / match'}
                    </span>
                    <span className="font-mono-num tabular-nums font-bold text-[#1D1D1F] dark:text-white">
                      {gaPerMatch}
                    </span>
                  </div>
                )}
                {typeof player.shotsOnTarget === 'number' && player.shotsOnTarget > 0 && (
                  <div className="flex items-center justify-between">
                    <span className="text-[#6E6E73] dark:text-[#A1A1AA]">
                      {lang === 'pl' ? 'Strzały celne' : 'Shots on target'}
                    </span>
                    <span className="font-mono-num tabular-nums font-bold text-[#1D1D1F] dark:text-white">
                      {player.shotsOnTarget}
                    </span>
                  </div>
                )}
                {typeof player.accuratePasses === 'number' && player.accuratePasses > 0 && (
                  <div className="flex items-center justify-between">
                    <span className="text-[#6E6E73] dark:text-[#A1A1AA]">
                      {lang === 'pl' ? 'Celne podania' : 'Accurate passes'}
                    </span>
                    <span className="font-mono-num tabular-nums font-bold text-[#1D1D1F] dark:text-white">
                      {player.accuratePasses}
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Powiązane newsy (strict surname word match from live news feed) */}
          {relatedNews.length > 0 && (
            <section
              data-testid="player-stats-related-news"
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
                      onClick={() => {
                        if (!onOpenArticle) return;
                        onClose();
                        onOpenArticle(article);
                      }}
                      disabled={!onOpenArticle}
                      className="w-full text-left px-3.5 py-3 rounded-2xl bg-white/95 dark:bg-[#151925]/92 hover:bg-black/[0.03] dark:hover:bg-white/[0.06] border border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-3 transition-all duration-150 active:scale-[0.98] cursor-pointer disabled:cursor-default"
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

          <p className="text-center font-mono-num text-[11px] text-[#86868B] dark:text-[#71717A]">
            {lang === 'pl'
              ? 'Oficjalne statystyki sezonowe ESPN · Zero AI'
              : 'Official ESPN season statistics · Zero AI'}
          </p>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalContent, document.body)
    : modalContent;
}
