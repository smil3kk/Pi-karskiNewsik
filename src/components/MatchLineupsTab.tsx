import { memo, useMemo, useState } from 'react';
import { AlertTriangle, ChevronDown, Users } from 'lucide-react';
import type {
  Club,
  Language,
  MatchLineupsData,
  MatchPick,
} from '../types/portal';
import { TRANSLATIONS } from '../data/translations';
import {
  buildPitchCoordinates,
  isFakePositionPlaceholderName,
} from '../../services/lineupsEngine';
import { ClubCrest } from './ClubCrest';

interface MatchLineupsTabProps {
  lang: Language;
  pick: MatchPick;
  home: Club;
  away: Club;
  lineups?: MatchLineupsData;
}

export const MatchLineupsTab = memo(function MatchLineupsTab({
  lang,
  pick,
  home,
  away,
  lineups,
}: MatchLineupsTabProps) {
  const ms = TRANSLATIONS[lang].matchSheet;
  const [benchExpanded, setBenchExpanded] = useState(false);

  const homeCoords = useMemo(
    () =>
      lineups
        ? buildPitchCoordinates(
            lineups.home.starters.filter(
              (p) => !isFakePositionPlaceholderName(p.shortName || p.name)
            ),
            lineups.home.formation,
            'home'
          )
        : [],
    [lineups]
  );

  const awayCoords = useMemo(
    () =>
      lineups
        ? buildPitchCoordinates(
            lineups.away.starters.filter(
              (p) => !isFakePositionPlaceholderName(p.shortName || p.name)
            ),
            lineups.away.formation,
            'away'
          )
        : [],
    [lineups]
  );

  if (!lineups) return null;

  const totalBenchCount = lineups.home.bench.length + lineups.away.bench.length;
  const hasAnyPlayers = homeCoords.length > 0 || awayCoords.length > 0;

  return (
    <div data-testid="sheet-panel-lineups" className="space-y-5">
      {/* Status & Formations Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <ClubCrest club={home} logoUrl={pick.homeLogoUrl} size="xs" />
          <span className="font-bold text-[#1D1D1F] dark:text-white truncate">
            {home.shortName}
          </span>
          <span className="font-mono-num tabular-nums font-bold text-[#0A84FF]">
            {lineups.home.formation}
          </span>
          <span className="text-black/20 dark:text-white/20" aria-hidden="true">
            vs
          </span>
          <span className="font-mono-num tabular-nums font-bold text-[#9A5B00] dark:text-[#FFB340]">
            {lineups.away.formation}
          </span>
          <span className="font-bold text-[#1D1D1F] dark:text-white truncate">
            {away.shortName}
          </span>
          <ClubCrest club={away} logoUrl={pick.awayLogoUrl} size="xs" />
        </div>

        <span
          data-testid="lineups-status-label"
          className={`text-[11px] font-semibold ${
            lineups.isOfficial
              ? 'text-[#1C8D3E] dark:text-[#30D158]'
              : 'text-[#6E6E73] dark:text-[#94A3B8]'
          }`}
        >
          {lineups.isOfficial
            ? ms.officialLineupBadge
            : ms.predictedLineupBadge}
        </span>
      </div>

      {/* Broadcast Tactical Football Pitch — generous padding & overflow-visible player layer so GKs are NEVER clipped */}
      <div
        data-testid="tactical-pitch"
        className="relative w-full h-[610px] sm:h-[670px] rounded-[24px] border border-emerald-500/25 shadow-[inset_0_0_40px_rgba(0,0,0,0.28)] select-none"
      >
        {/* Clipped Grass Stripes & Crisp SVG Pitch Markings Layer */}
        <div
          aria-hidden="true"
          className="absolute inset-0 rounded-[24px] overflow-hidden pointer-events-none"
          style={{
            background:
              'repeating-linear-gradient(180deg, #165B38 0px, #165B38 48px, #196640 48px, #196640 96px)',
          }}
        >
          <svg
            viewBox="0 0 100 150"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full opacity-45"
          >
            <rect
              x="3"
              y="3"
              width="94"
              height="144"
              rx="1.5"
              fill="none"
              stroke="#ffffff"
              strokeWidth="0.6"
            />
            {/* Halfway line & center circle */}
            <line x1="3" y1="75" x2="97" y2="75" stroke="#ffffff" strokeWidth="0.6" />
            <circle cx="50" cy="75" r="12" fill="none" stroke="#ffffff" strokeWidth="0.6" />
            <circle cx="50" cy="75" r="0.9" fill="#ffffff" />
            {/* Top penalty box (Home) */}
            <rect x="23" y="3" width="54" height="20" fill="none" stroke="#ffffff" strokeWidth="0.6" />
            <rect x="35" y="3" width="30" height="8" fill="none" stroke="#ffffff" strokeWidth="0.6" />
            {/* Bottom penalty box (Away) */}
            <rect x="23" y="127" width="54" height="20" fill="none" stroke="#ffffff" strokeWidth="0.6" />
            <rect x="35" y="139" width="30" height="8" fill="none" stroke="#ffffff" strokeWidth="0.6" />
          </svg>
        </div>

        {/* Unclipped Player Nodes Layer (generous vertical padding + safe 9%..91% bounds) */}
        <div
          data-testid="pitch-nodes-layer"
          className="relative w-full h-full pt-10 pb-10 overflow-visible"
        >
          {!hasAnyPlayers ? (
            <div className="absolute inset-0 flex items-center justify-center p-6 text-center">
              <div className="px-4 py-3 rounded-2xl bg-black/45 backdrop-blur-md border border-white/15 text-xs font-semibold text-white/90 max-w-xs">
                {lang === 'pl'
                  ? 'Ładowanie oficjalnych lub przewidywanych składów z ESPN…'
                  : 'Loading official or predicted ESPN lineups…'}
              </div>
            </div>
          ) : (
            <>
              {/* Home Starting XI Nodes (Top Half) */}
              {homeCoords.map(({ player, xPct, yPct }) => (
                <div
                  key={`home-${player.id}`}
                  data-testid="pitch-player-home"
                  data-player-position={player.position}
                  className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-0.5 max-w-[88px] z-10"
                  style={{ left: `${xPct}%`, top: `${yPct}%` }}
                >
                  <div
                    className="relative w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center font-mono-num tabular-nums text-[11px] sm:text-xs font-extrabold text-white shadow-[0_4px_12px_rgba(0,0,0,0.45)] border-2 border-white/90"
                    style={{ backgroundColor: home.primaryColor || '#0A84FF' }}
                  >
                    <span>{player.jersey}</span>
                    {Boolean(player.goals && player.goals > 0) && (
                      <span
                        title={`${player.goals}G`}
                        className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-[#30D158] text-[#050507] text-[8px] font-black flex items-center justify-center"
                      >
                        {player.goals}
                      </span>
                    )}
                    {player.yellowCard && (
                      <span
                        aria-label="Yellow card"
                        className="absolute -bottom-0.5 -right-0.5 w-2 h-2.5 rounded-[2px] bg-[#FFD60A] border border-black/40"
                      />
                    )}
                  </div>
                  <span
                    title={player.name}
                    className="px-1.5 py-0.5 rounded-md bg-black/65 text-white text-[10px] font-semibold leading-tight truncate max-w-[84px] text-center backdrop-blur-xs"
                  >
                    {player.shortName}
                  </span>
                </div>
              ))}

              {/* Away Starting XI Nodes (Bottom Half) */}
              {awayCoords.map(({ player, xPct, yPct }) => (
                <div
                  key={`away-${player.id}`}
                  data-testid="pitch-player-away"
                  data-player-position={player.position}
                  className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-0.5 max-w-[88px] z-10"
                  style={{ left: `${xPct}%`, top: `${yPct}%` }}
                >
                  <div
                    className="relative w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center font-mono-num tabular-nums text-[11px] sm:text-xs font-extrabold text-white shadow-[0_4px_12px_rgba(0,0,0,0.45)] border-2 border-white/90"
                    style={{ backgroundColor: away.primaryColor || '#FFB340' }}
                  >
                    <span>{player.jersey}</span>
                    {Boolean(player.goals && player.goals > 0) && (
                      <span
                        title={`${player.goals}G`}
                        className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-[#30D158] text-[#050507] text-[8px] font-black flex items-center justify-center"
                      >
                        {player.goals}
                      </span>
                    )}
                    {player.yellowCard && (
                      <span
                        aria-label="Yellow card"
                        className="absolute -bottom-0.5 -right-0.5 w-2 h-2.5 rounded-[2px] bg-[#FFD60A] border border-black/40"
                      />
                    )}
                  </div>
                  <span
                    title={player.name}
                    className="px-1.5 py-0.5 rounded-md bg-black/65 text-white text-[10px] font-semibold leading-tight truncate max-w-[84px] text-center backdrop-blur-xs"
                  >
                    {player.shortName}
                  </span>
                </div>
              ))}
            </>
          )}
        </div>
      </div>

      {/* Injuries & Suspensions Section */}
      <section className="space-y-2.5" data-testid="lineups-injuries-section">
        <div className="flex items-center justify-between gap-2">
          <h3 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#6E6E73] dark:text-[#8E8E93]">
            <AlertTriangle className="w-3.5 h-3.5 text-[#FF375F]" aria-hidden="true" />
            <span>{ms.injuriesTitle}</span>
          </h3>
          {lineups.injuries.length > 0 && (
            <span className="font-mono-num tabular-nums text-[11px] font-semibold text-[#D70039] dark:text-[#FF375F]">
              {lineups.injuries.length}
            </span>
          )}
        </div>

        {lineups.injuries.length === 0 ? (
          <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] px-4 py-3.5 rounded-2xl bg-black/[0.03] dark:bg-white/[0.03] border border-black/[0.05] dark:border-white/[0.06]">
            {ms.injuriesEmpty}
          </p>
        ) : (
          <div className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] divide-y divide-black/[0.06] dark:divide-white/[0.06] bg-white/60 dark:bg-white/[0.025] overflow-hidden">
            {lineups.injuries.map((inj) => (
              <div
                key={inj.id}
                className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                    {inj.playerName}
                  </div>
                  <div className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93] truncate">
                    {inj.teamName} · {inj.detail}
                  </div>
                </div>
                <span className="font-mono-num text-[11px] font-bold text-[#D70039] dark:text-[#FF375F] shrink-0">
                  {inj.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Collapsible Substitutes Bench */}
      <section
        data-testid="lineups-bench-accordion"
        className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white/60 dark:bg-white/[0.025] overflow-hidden"
      >
        <button
          type="button"
          data-testid="toggle-bench-btn"
          aria-expanded={benchExpanded}
          onClick={() => setBenchExpanded((prev) => !prev)}
          className="w-full px-4 py-3 flex items-center justify-between gap-3 text-xs font-bold text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-black/[0.03] dark:hover:bg-white/[0.04] transition-colors cursor-pointer"
        >
          <span className="inline-flex items-center gap-2">
            <Users className="w-4 h-4 text-[#0A84FF]" aria-hidden="true" />
            <span>{ms.benchTitle}</span>
            <span className="font-mono-num tabular-nums text-[11px] font-semibold text-[#6E6E73] dark:text-[#8E8E93]">
              ({totalBenchCount})
            </span>
          </span>
          <ChevronDown
            className={`w-4 h-4 text-[#86868B] transition-transform duration-200 ${
              benchExpanded ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        {benchExpanded && (
          <div className="px-4 pb-4 pt-2 border-t border-black/[0.06] dark:border-white/[0.07]">
            {totalBenchCount === 0 ? (
              <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] py-2">
                {ms.benchEmpty}
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                {[
                  { team: home, list: lineups.home.bench, logo: pick.homeLogoUrl },
                  { team: away, list: lineups.away.bench, logo: pick.awayLogoUrl },
                ].map(({ team, list, logo }) => (
                  <div key={team.id} className="space-y-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#515154] dark:text-[#CBD5E1]">
                      <ClubCrest club={team} logoUrl={logo} size="xs" />
                      <span>{team.name}</span>
                    </div>
                    <div className="space-y-1">
                      {list.map((p) => (
                        <div
                          key={p.id}
                          className="flex items-center justify-between gap-2 text-xs py-1 border-b border-black/[0.04] dark:border-white/[0.05] last:border-0"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-mono-num tabular-nums text-[11px] font-bold text-[#86868B] w-5 text-right shrink-0">
                              {p.jersey}
                            </span>
                            <span className="text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                              {p.name}
                            </span>
                          </div>
                          <span className="font-mono-num text-[10px] font-semibold text-[#6E6E73] dark:text-[#8E8E93] shrink-0">
                            {p.position}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
});
