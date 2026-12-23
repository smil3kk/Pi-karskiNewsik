import { memo, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  LayoutGrid,
  List,
  Users,
} from 'lucide-react';
import type {
  Club,
  Language,
  MatchKeyEvent,
  MatchLineupPlayer,
  MatchLineupsData,
  MatchPick,
} from '../types/portal';
import { TRANSLATIONS } from '../data/translations';
import { getClubAccent } from '../utils/clubColors';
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
  keyEvents?: MatchKeyEvent[];
  onSelectPlayer?: (player: MatchLineupPlayer, side: 'home' | 'away') => void;
}

interface PlayerEventOverlay {
  goals: number;
  yellowCard: boolean;
  redCard: boolean;
  subOutMinute?: string;
  subInMinute?: string;
}

function normalizeName(input?: string): string {
  return String(input ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function namesMatch(player: MatchLineupPlayer, eventPlayerName?: string): boolean {
  const target = normalizeName(eventPlayerName);
  if (!target || target.length < 3) return false;
  const full = normalizeName(player.name);
  const short = normalizeName(player.shortName);
  if (full && (full === target || full.includes(target) || target.includes(full))) {
    return true;
  }
  if (short && short.length >= 3) {
    const targetParts = target.split(' ');
    const shortParts = short.split(' ');
    const lastShort = shortParts[shortParts.length - 1];
    if (lastShort.length >= 3 && targetParts.includes(lastShort)) {
      return true;
    }
  }
  return false;
}

function resolvePlayerEvents(
  player: MatchLineupPlayer,
  side: 'home' | 'away',
  keyEvents: MatchKeyEvent[]
): PlayerEventOverlay {
  let eventGoals = 0;
  let eventYellow = false;
  let eventRed = false;
  let subOutMinute: string | undefined;
  let subInMinute: string | undefined;

  for (const ev of keyEvents) {
    if (ev.teamSide !== side) continue;
    if (ev.type === 'goal' && !ev.isOwnGoal && namesMatch(player, ev.playerName)) {
      eventGoals += 1;
    } else if (ev.type === 'yellow-card' && namesMatch(player, ev.playerName)) {
      eventYellow = true;
    } else if (ev.type === 'red-card' && namesMatch(player, ev.playerName)) {
      eventRed = true;
    } else if (ev.type === 'substitution') {
      // In ESPN soccer keyEvents: playerName = player coming ON, secondaryPlayerName = player going OFF
      if (namesMatch(player, ev.playerName) && !subInMinute) {
        subInMinute = ev.minute;
      }
      if (ev.secondaryPlayerName && namesMatch(player, ev.secondaryPlayerName) && !subOutMinute) {
        subOutMinute = ev.minute;
      }
    }
  }

  return {
    goals: Math.max(player.goals ?? 0, eventGoals),
    yellowCard: Boolean(player.yellowCard || eventYellow),
    redCard: Boolean(player.redCard || eventRed),
    subOutMinute,
    subInMinute,
  };
}

export const MatchLineupsTab = memo(function MatchLineupsTab({
  lang,
  pick,
  home,
  away,
  lineups,
  keyEvents = [],
  onSelectPlayer,
}: MatchLineupsTabProps) {
  const ms = TRANSLATIONS[lang].matchSheet;
  const [viewMode, setViewMode] = useState<'pitch' | 'list'>('pitch');
  const [mobileTeamTab, setMobileTeamTab] = useState<'home' | 'away'>('home');
  const [benchExpanded, setBenchExpanded] = useState(true);

  const homeStarters = useMemo(
    () =>
      lineups
        ? lineups.home.starters.filter(
            (p) => !isFakePositionPlaceholderName(p.shortName || p.name)
          )
        : [],
    [lineups]
  );

  const awayStarters = useMemo(
    () =>
      lineups
        ? lineups.away.starters.filter(
            (p) => !isFakePositionPlaceholderName(p.shortName || p.name)
          )
        : [],
    [lineups]
  );

  const homeCoords = useMemo(
    () =>
      lineups && homeStarters.length > 0
        ? buildPitchCoordinates(homeStarters, lineups.home.formation, 'home')
        : [],
    [lineups, homeStarters]
  );

  const awayCoords = useMemo(
    () =>
      lineups && awayStarters.length > 0
        ? buildPitchCoordinates(awayStarters, lineups.away.formation, 'away')
        : [],
    [lineups, awayStarters]
  );

  if (!lineups) return null;

  const homeAccent = getClubAccent(home.id, home.name, home.primaryColor);
  const awayAccent = getClubAccent(away.id, away.name, away.primaryColor);

  const totalBenchCount = lineups.home.bench.length + lineups.away.bench.length;
  const hasAnyPlayers = homeStarters.length > 0 || awayStarters.length > 0;
  const canRenderPitch = homeCoords.length >= 7 || awayCoords.length >= 7;
  const showPitch = canRenderPitch && viewMode === 'pitch';

  const renderPitchNode = (
    player: MatchLineupPlayer,
    xPct: number,
    yPct: number,
    side: 'home' | 'away',
    accentHex: string
  ) => {
    const ev = resolvePlayerEvents(player, side, keyEvents);
    const isSubbedOff = Boolean(player.subbedOut || ev.subOutMinute);

    return (
      <button
        key={`${side}-${player.id}`}
        type="button"
        onClick={() => onSelectPlayer?.(player, side)}
        aria-label={`${player.name} (${player.position})`}
        data-testid={side === 'home' ? 'pitch-player-home' : 'pitch-player-away'}
        data-player-position={player.position}
        className="group absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1 max-w-[92px] z-10 hover:z-20 focus:z-20 cursor-pointer focus:outline-none"
        style={{ left: `${xPct}%`, top: `${yPct}%` }}
      >
        <div
          className="relative w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center font-mono-num tabular-nums text-[11px] sm:text-xs font-extrabold text-white shadow-[0_6px_16px_rgba(0,0,0,0.55)] ring-2 ring-white/85 group-hover:scale-110 group-focus-visible:ring-[#0A84FF] group-active:scale-95 transition-transform duration-150"
          style={{
            backgroundColor: accentHex,
          }}
        >
          <span className="drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)]">
            {player.jersey}
          </span>

          {/* Captain Badge */}
          {player.isCaptain && (
            <span
              title={lang === 'pl' ? 'Kapitan' : 'Captain'}
              className="absolute -top-1.5 -left-1.5 w-4 h-4 rounded-full bg-[#FFB340] text-[#050507] text-[9px] font-black flex items-center justify-center shadow ring-1 ring-[#0B0F17]"
            >
              C
            </span>
          )}

          {/* Goal Pill */}
          {ev.goals > 0 && (
            <span
              title={`${ev.goals} ${lang === 'pl' ? 'gol' : 'goal'}`}
              className="absolute -top-1.5 -right-2 px-1 h-4 rounded-full bg-[#090C12] border border-emerald-400/60 text-[9px] font-bold text-white flex items-center gap-0.5 shadow"
            >
              <span aria-hidden="true">⚽</span>
              {ev.goals > 1 && (
                <span className="font-mono-num tabular-nums text-[8.5px] text-emerald-300">
                  {ev.goals}
                </span>
              )}
            </span>
          )}

          {/* Red or Yellow Card */}
          {ev.redCard ? (
            <span
              aria-label="Red card"
              title={lang === 'pl' ? 'Czerwona kartka' : 'Red card'}
              className="absolute -bottom-0.5 -right-0.5 w-2.5 h-3 rounded-[2px] bg-[#FF375F] border border-[#0B0F17] shadow"
            />
          ) : ev.yellowCard ? (
            <span
              aria-label="Yellow card"
              title={lang === 'pl' ? 'Żółta kartka' : 'Yellow card'}
              className="absolute -bottom-0.5 -right-0.5 w-2.5 h-3 rounded-[2px] bg-[#FFD60A] border border-[#0B0F17] shadow"
            />
          ) : null}

          {/* Subbed Off Indicator */}
          {isSubbedOff && (
            <span
              title={
                ev.subOutMinute
                  ? `${lang === 'pl' ? 'Zmiana' : 'Subbed off'} ${ev.subOutMinute}`
                  : lang === 'pl'
                    ? 'Zmieniony'
                    : 'Subbed off'
              }
              className="absolute -bottom-1 -left-1.5 w-4 h-4 rounded-full bg-[#090C12] border border-white/25 text-[8.5px] font-bold text-rose-300 flex items-center justify-center shadow"
            >
              ↓
            </span>
          )}
        </div>

        <span
          title={player.name}
          className="px-1.5 py-0.5 rounded-md bg-[#090C12]/88 border border-white/[0.12] group-hover:border-white/35 text-white/95 text-[10px] font-semibold leading-tight truncate max-w-[86px] text-center shadow-[0_2px_8px_rgba(0,0,0,0.45)] transition-colors"
        >
          {player.shortName}
        </span>
      </button>
    );
  };

  const renderStructuredTeamColumn = (
    team: Club,
    logoUrl: string | undefined,
    formation: string,
    coach: string | undefined,
    starters: MatchLineupPlayer[],
    side: 'home' | 'away',
    accentHex: string
  ) => (
    <div className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white/70 dark:bg-white/[0.025] overflow-hidden">
      <div className="px-3.5 py-2.5 border-b border-black/[0.06] dark:border-white/[0.07] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <ClubCrest club={team} logoUrl={logoUrl} size="xs" />
          <div className="min-w-0">
            <div className="text-xs font-bold text-[#1D1D1F] dark:text-white truncate">
              {team.name}
            </div>
            {coach && (
              <div className="text-[10.5px] text-[#6E6E73] dark:text-[#8E8E93] truncate">
                {lang === 'pl' ? 'Trener' : 'Coach'}: {coach}
              </div>
            )}
          </div>
        </div>
        <span
          className="px-2 py-0.5 rounded-full font-mono-num tabular-nums text-[10.5px] font-bold border shrink-0"
          style={{
            color: accentHex,
            borderColor: `${accentHex}44`,
            backgroundColor: `${accentHex}14`,
          }}
        >
          {formation}
        </span>
      </div>

      {starters.length === 0 ? (
        <p className="px-3.5 py-4 text-xs text-[#6E6E73] dark:text-[#8E8E93]">
          {lang === 'pl'
            ? 'Brak potwierdzonej jedenastki w ESPN.'
            : 'No confirmed starting XI from ESPN.'}
        </p>
      ) : (
        <div className="divide-y divide-black/[0.045] dark:divide-white/[0.055]">
          {starters.map((p) => {
            const ev = resolvePlayerEvents(p, side, keyEvents);
            const isSubbedOff = Boolean(p.subbedOut || ev.subOutMinute);
            return (
              <button
                key={`${side}-list-${p.id}`}
                type="button"
                onClick={() => onSelectPlayer?.(p, side)}
                className="w-full px-3.5 py-2 flex items-center justify-between gap-2 text-xs text-left hover:bg-black/[0.03] dark:hover:bg-white/[0.045] active:bg-black/[0.05] dark:active:bg-white/[0.06] transition-colors cursor-pointer group"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-6 h-6 rounded-full flex items-center justify-center font-mono-num tabular-nums text-[10.5px] font-extrabold text-white shrink-0 group-hover:scale-105 transition-transform"
                    style={{ backgroundColor: accentHex }}
                  >
                    {p.jersey}
                  </span>
                  <div className="min-w-0 flex items-center gap-1.5">
                    <span className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] group-hover:text-[#0A84FF] transition-colors truncate">
                      {p.name}
                    </span>
                    {p.isCaptain && (
                      <span className="px-1 py-0.2 rounded bg-[#FFB340]/20 text-[#9A5B00] dark:text-[#FFB340] text-[9px] font-black shrink-0">
                        C
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {ev.goals > 0 && (
                    <span className="text-[11px] font-mono-num tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                      ⚽{ev.goals > 1 ? `×${ev.goals}` : ''}
                    </span>
                  )}
                  {ev.yellowCard && (
                    <span className="text-[11px]" aria-label="Yellow card">
                      🟨
                    </span>
                  )}
                  {ev.redCard && (
                    <span className="text-[11px]" aria-label="Red card">
                      🟥
                    </span>
                  )}
                  {isSubbedOff && (
                    <span className="font-mono-num tabular-nums text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                      ↓{ev.subOutMinute ? ` ${ev.subOutMinute}` : ''}
                    </span>
                  )}
                  <span className="font-mono-num text-[10px] font-semibold text-[#6E6E73] dark:text-[#8E8E93] w-7 text-right">
                    {p.position}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <div data-testid="sheet-panel-lineups" className="space-y-5">
      {/* Top Bar: Team Headers, Formations, Optional Coach Names & Pitch/List Toggle */}
      <div className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white/75 dark:bg-white/[0.03] p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            data-testid="lineups-status-label"
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
              lineups.isOfficial
                ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-700 dark:text-emerald-400'
                : 'bg-black/[0.04] dark:bg-white/[0.05] border-black/[0.06] dark:border-white/[0.08] text-[#6E6E73] dark:text-[#94A3B8]'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                lineups.isOfficial ? 'bg-emerald-500' : 'bg-slate-400'
              }`}
            />
            <span>
              {lineups.isOfficial
                ? ms.officialLineupBadge
                : ms.predictedLineupBadge}
            </span>
          </span>

          {canRenderPitch && (
            <div
              role="tablist"
              aria-label={lang === 'pl' ? 'Widok składu' : 'Lineup view'}
              className="inline-flex items-center p-0.5 rounded-full bg-black/[0.05] dark:bg-white/[0.06] border border-black/[0.06] dark:border-white/[0.08]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'pitch'}
                onClick={() => setViewMode('pitch')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer ${
                  viewMode === 'pitch'
                    ? 'bg-white dark:bg-[#1E2230] text-[#1D1D1F] dark:text-white shadow-xs'
                    : 'text-[#6E6E73] dark:text-[#94A3B8] hover:text-[#1D1D1F] dark:hover:text-white'
                }`}
              >
                <LayoutGrid className="w-3 h-3" aria-hidden="true" />
                <span>{lang === 'pl' ? 'Boisko' : 'Pitch'}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'list'}
                onClick={() => setViewMode('list')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-white dark:bg-[#1E2230] text-[#1D1D1F] dark:text-white shadow-xs'
                    : 'text-[#6E6E73] dark:text-[#94A3B8] hover:text-[#1D1D1F] dark:hover:text-white'
                }`}
              >
                <List className="w-3 h-3" aria-hidden="true" />
                <span>{lang === 'pl' ? 'Lista' : 'List'}</span>
              </button>
            </div>
          )}
        </div>

        {/* Home & Away Formation + Coach Summary */}
        <div className="grid grid-cols-2 gap-3 pt-2 border-t border-black/[0.05] dark:border-white/[0.06]">
          <div className="flex items-center gap-2 min-w-0">
            <ClubCrest club={home} logoUrl={pick.homeLogoUrl} size="xs" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-xs font-bold text-[#1D1D1F] dark:text-white truncate">
                  {home.shortName}
                </span>
                <span
                  className="px-1.5 py-0.2 rounded-md font-mono-num tabular-nums text-[10.5px] font-bold border shrink-0"
                  style={{
                    color: homeAccent,
                    borderColor: `${homeAccent}44`,
                    backgroundColor: `${homeAccent}14`,
                  }}
                >
                  {lineups.home.formation}
                </span>
              </div>
              {lineups.home.coach && (
                <div className="text-[10.5px] text-[#6E6E73] dark:text-[#8E8E93] truncate mt-0.5">
                  {lineups.home.coach}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 min-w-0 text-right">
            <div className="min-w-0">
              <div className="flex items-center justify-end gap-1.5 min-w-0">
                <span
                  className="px-1.5 py-0.2 rounded-md font-mono-num tabular-nums text-[10.5px] font-bold border shrink-0"
                  style={{
                    color: awayAccent,
                    borderColor: `${awayAccent}44`,
                    backgroundColor: `${awayAccent}14`,
                  }}
                >
                  {lineups.away.formation}
                </span>
                <span className="text-xs font-bold text-[#1D1D1F] dark:text-white truncate">
                  {away.shortName}
                </span>
              </div>
              {lineups.away.coach && (
                <div className="text-[10.5px] text-[#6E6E73] dark:text-[#8E8E93] truncate mt-0.5">
                  {lineups.away.coach}
                </div>
              )}
            </div>
            <ClubCrest club={away} logoUrl={pick.awayLogoUrl} size="xs" />
          </div>
        </div>
      </div>

      {/* Minimalist Dark-Slate Tactical Pitch OR Clean Structured Starting XI List */}
      {showPitch ? (
        <div
          data-testid="tactical-pitch"
          className="relative w-full h-[610px] sm:h-[670px] rounded-[24px] border border-white/[0.1] bg-[#0B0F17] shadow-[inset_0_0_48px_rgba(0,0,0,0.45),0_18px_40px_-24px_rgba(0,0,0,0.75)] select-none"
        >
          {/* Clipped Minimalist Dark-Slate Stripes, Subtle Club Half Tints & Crisp Low-Opacity Lines */}
          <div
            aria-hidden="true"
            className="absolute inset-0 rounded-[24px] overflow-hidden pointer-events-none"
            style={{
              backgroundImage: `radial-gradient(ellipse 70% 42% at 50% 6%, ${homeAccent}16 0%, transparent 72%), radial-gradient(ellipse 70% 42% at 50% 94%, ${awayAccent}16 0%, transparent 72%), repeating-linear-gradient(180deg, #0D121B 0px, #0D121B 52px, #101723 52px, #101723 104px)`,
            }}
          >
            <svg
              viewBox="0 0 100 150"
              preserveAspectRatio="none"
              className="absolute inset-0 w-full h-full"
            >
              {/* Outer pitch perimeter */}
              <rect
                x="3"
                y="3"
                width="94"
                height="144"
                rx="1.8"
                fill="none"
                stroke="rgba(255,255,255,0.13)"
                strokeWidth="0.55"
              />
              {/* Halfway line & center circle */}
              <line
                x1="3"
                y1="75"
                x2="97"
                y2="75"
                stroke="rgba(255,255,255,0.13)"
                strokeWidth="0.55"
              />
              <circle
                cx="50"
                cy="75"
                r="11.5"
                fill="none"
                stroke="rgba(255,255,255,0.13)"
                strokeWidth="0.55"
              />
              <circle cx="50" cy="75" r="0.85" fill="rgba(255,255,255,0.22)" />
              {/* Top penalty & 6-yard box (Home) */}
              <rect
                x="23"
                y="3"
                width="54"
                height="20"
                fill="none"
                stroke="rgba(255,255,255,0.13)"
                strokeWidth="0.55"
              />
              <rect
                x="35"
                y="3"
                width="30"
                height="8"
                fill="none"
                stroke="rgba(255,255,255,0.11)"
                strokeWidth="0.5"
              />
              {/* Bottom penalty & 6-yard box (Away) */}
              <rect
                x="23"
                y="127"
                width="54"
                height="20"
                fill="none"
                stroke="rgba(255,255,255,0.13)"
                strokeWidth="0.55"
              />
              <rect
                x="35"
                y="139"
                width="30"
                height="8"
                fill="none"
                stroke="rgba(255,255,255,0.11)"
                strokeWidth="0.5"
              />
            </svg>
          </div>

          {/* Unclipped Player Nodes Layer (generous padding + safe 9%..91% bounds) */}
          <div
            data-testid="pitch-nodes-layer"
            className="relative w-full h-full pt-10 pb-10 overflow-visible"
          >
            {homeCoords.map(({ player, xPct, yPct }) =>
              renderPitchNode(player, xPct, yPct, 'home', homeAccent)
            )}
            {awayCoords.map(({ player, xPct, yPct }) =>
              renderPitchNode(player, xPct, yPct, 'away', awayAccent)
            )}
          </div>
        </div>
      ) : hasAnyPlayers ? (
        /* Clean Structured Starting XI List (Desktop side-by-side / Mobile team tabs) */
        <div data-testid="lineups-structured-list" className="space-y-3">
          {/* Mobile Team Switcher */}
          <div className="sm:hidden grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-black/[0.045] dark:bg-white/[0.05] border border-black/[0.06] dark:border-white/[0.08]">
            {(
              [
                { key: 'home', team: home, logo: pick.homeLogoUrl },
                { key: 'away', team: away, logo: pick.awayLogoUrl },
              ] as const
            ).map(({ key, team, logo }) => (
              <button
                key={key}
                type="button"
                onClick={() => setMobileTeamTab(key)}
                className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  mobileTeamTab === key
                    ? 'bg-white dark:bg-[#1E2230] text-[#1D1D1F] dark:text-white shadow-xs'
                    : 'text-[#6E6E73] dark:text-[#94A3B8]'
                }`}
              >
                <ClubCrest club={team} logoUrl={logo} size="xs" />
                <span className="truncate">{team.shortName}</span>
              </button>
            ))}
          </div>

          {/* Desktop 2-Column Side-by-Side */}
          <div className="hidden sm:grid sm:grid-cols-2 gap-4">
            {renderStructuredTeamColumn(
              home,
              pick.homeLogoUrl,
              lineups.home.formation,
              lineups.home.coach,
              homeStarters,
              'home',
              homeAccent
            )}
            {renderStructuredTeamColumn(
              away,
              pick.awayLogoUrl,
              lineups.away.formation,
              lineups.away.coach,
              awayStarters,
              'away',
              awayAccent
            )}
          </div>

          {/* Mobile Active Team Column */}
          <div className="sm:hidden">
            {mobileTeamTab === 'home'
              ? renderStructuredTeamColumn(
                  home,
                  pick.homeLogoUrl,
                  lineups.home.formation,
                  lineups.home.coach,
                  homeStarters,
                  'home',
                  homeAccent
                )
              : renderStructuredTeamColumn(
                  away,
                  pick.awayLogoUrl,
                  lineups.away.formation,
                  lineups.away.coach,
                  awayStarters,
                  'away',
                  awayAccent
                )}
          </div>
        </div>
      ) : (
        <div
          data-testid="tactical-pitch"
          className="rounded-[24px] border border-black/[0.07] dark:border-white/[0.08] bg-white/70 dark:bg-[#0D121B] px-5 py-10 text-center"
        >
          <p className="text-xs font-semibold text-[#6E6E73] dark:text-[#94A3B8]">
            {lang === 'pl'
              ? 'Ładowanie oficjalnych lub przewidywanych składów z ESPN…'
              : 'Loading official or predicted ESPN lineups…'}
          </p>
        </div>
      )}

      {/* Compact Substitutes Bench ("Ławka rezerwowych") */}
      <section
        data-testid="lineups-bench-accordion"
        className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white/70 dark:bg-white/[0.025] overflow-hidden"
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
          <div className="px-4 pb-4 pt-2.5 border-t border-black/[0.06] dark:border-white/[0.08]">
            {totalBenchCount === 0 ? (
              <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] py-2">
                {ms.benchEmpty}
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-0.5">
                {(
                  [
                    {
                      team: home,
                      side: 'home' as const,
                      list: lineups.home.bench,
                      logo: pick.homeLogoUrl,
                      accent: homeAccent,
                    },
                    {
                      team: away,
                      side: 'away' as const,
                      list: lineups.away.bench,
                      logo: pick.awayLogoUrl,
                      accent: awayAccent,
                    },
                  ] as const
                ).map(({ team, side, list, logo, accent }) => (
                  <div key={team.id} className="space-y-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#515154] dark:text-[#CBD5E1]">
                      <ClubCrest club={team} logoUrl={logo} size="xs" />
                      <span className="truncate">{team.name}</span>
                    </div>
                    <div className="divide-y divide-black/[0.045] dark:divide-white/[0.05]">
                      {list.map((p) => {
                        const ev = resolvePlayerEvents(p, side, keyEvents);
                        const cameOn = Boolean(p.subbedIn || ev.subInMinute);
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => onSelectPlayer?.(p, side)}
                            className="w-full flex items-center justify-between gap-2 text-xs py-1.5 px-1 -mx-1 rounded-lg text-left hover:bg-black/[0.03] dark:hover:bg-white/[0.045] transition-colors cursor-pointer group"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="w-5 h-5 rounded-full flex items-center justify-center font-mono-num tabular-nums text-[10px] font-bold shrink-0 border"
                                style={{
                                  borderColor: `${accent}44`,
                                  backgroundColor: `${accent}15`,
                                  color: accent,
                                }}
                              >
                                {p.jersey}
                              </span>
                              <span className="text-[#1D1D1F] dark:text-[#F5F5F7] group-hover:text-[#0A84FF] transition-colors font-medium truncate">
                                {p.name}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {ev.goals > 0 && (
                                <span className="text-[10.5px] font-mono-num tabular-nums">
                                  ⚽{ev.goals > 1 ? `×${ev.goals}` : ''}
                                </span>
                              )}
                              {cameOn && (
                                <span
                                  data-testid="bench-subbed-in-badge"
                                  className="px-1.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 font-mono-num tabular-nums text-[10px] font-bold text-emerald-700 dark:text-emerald-400"
                                >
                                  ↑{ev.subInMinute ? ` ${ev.subInMinute}` : ''}
                                </span>
                              )}
                              <span className="font-mono-num text-[10px] font-semibold text-[#6E6E73] dark:text-[#8E8E93] w-7 text-right">
                                {p.position}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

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
          <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] px-4 py-3.5 rounded-2xl bg-black/[0.03] dark:bg-white/[0.03] border border-black/[0.05] dark:border-white/[0.08]">
            {ms.injuriesEmpty}
          </p>
        ) : (
          <div className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] divide-y divide-black/[0.06] dark:divide-white/[0.06] bg-white/70 dark:bg-white/[0.025] overflow-hidden">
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
    </div>
  );
});
