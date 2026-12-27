import { memo, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  Clock,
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
} from '../../types/portal';
import {
  buildPitchCoordinates,
  isFakePositionPlaceholderName,
} from '../../../services/lineupsEngine';
import { ClubCrest } from '../ClubCrest';

interface MatchCenterLineupPitchProps {
  lang: Language;
  pick: MatchPick;
  home: Club;
  away: Club;
  homeColor: string;
  awayColor: string;
  lineups?: MatchLineupsData;
  keyEvents?: MatchKeyEvent[];
  matchState?: 'pre' | 'in' | 'post';
  isLoading?: boolean;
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
    .replace(/ł/g, 'l')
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
      if (namesMatch(player, ev.playerName) && !subInMinute) {
        subInMinute = ev.minute;
      }
      if (
        ev.secondaryPlayerName &&
        namesMatch(player, ev.secondaryPlayerName) &&
        !subOutMinute
      ) {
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

export const MatchCenterLineupPitch = memo(function MatchCenterLineupPitch({
  lang,
  pick,
  home,
  away,
  homeColor,
  awayColor,
  lineups,
  keyEvents = [],
  matchState = 'pre',
  isLoading = false,
  onSelectPlayer,
}: MatchCenterLineupPitchProps) {
  const [viewMode, setViewMode] = useState<'pitch' | 'list'>('pitch');
  const [mobileTeamTab, setMobileTeamTab] = useState<'home' | 'away'>('home');
  const [benchExpanded, setBenchExpanded] = useState(false);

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

  const hasStartingXI = homeStarters.length >= 7 || awayStarters.length >= 7;
  const canRenderPitch = homeCoords.length >= 7 || awayCoords.length >= 7;
  const showPitch = canRenderPitch && viewMode === 'pitch';
  const homeBench = lineups?.home.bench ?? [];
  const awayBench = lineups?.away.bench ?? [];
  const totalBenchCount = homeBench.length + awayBench.length;
  const injuries = lineups?.injuries ?? [];

  const honestPendingCopy =
    lang === 'pl'
      ? 'Składy oficjalne pojawią się ok. 60 min przed meczem'
      : 'Official lineups will appear ~60 min before kickoff';

  // Honest status when ESPN has not published any starting XI yet
  if (!lineups || !hasStartingXI) {
    return (
      <div data-testid="sheet-panel-lineups" className="space-y-4">
        <div
          data-testid="lineups-pending-status"
          className="rounded-[24px] border border-emerald-500/20 bg-gradient-to-b from-[#072318] to-[#051810] px-6 py-10 text-center space-y-3 shadow-[inset_0_0_40px_rgba(16,185,129,0.08)]"
        >
          <div className="w-11 h-11 rounded-2xl mx-auto bg-emerald-500/15 border border-emerald-400/25 flex items-center justify-center text-emerald-300">
            <Clock className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="text-sm font-bold text-white">
            {isLoading
              ? lang === 'pl'
                ? 'Sprawdzanie oficjalnych składów w ESPN…'
                : 'Checking ESPN for official lineups…'
              : matchState === 'post'
                ? lang === 'pl'
                  ? 'ESPN nie udostępniło oficjalnych składów dla tego meczu'
                  : 'ESPN did not publish official lineups for this match'
                : honestPendingCopy}
          </div>
          <p className="text-xs text-emerald-100/70 max-w-sm mx-auto leading-relaxed">
            {matchState === 'post'
              ? lang === 'pl'
                ? 'Wyświetlamy wyłącznie potwierdzone dane z ESPN — bez sztucznych zastępników.'
                : 'We only display verified ESPN data — never placeholder rosters.'
              : lang === 'pl'
                ? 'Gdy tylko ESPN opublikuje wyjściowe jedenastki, zobaczysz ustawienie na boisku oraz ławkę rezerwowych.'
                : 'As soon as ESPN publishes starting XIs, the tactical pitch and bench will appear here automatically.'}
          </p>
        </div>

        {injuries.length > 0 && (
          <section className="space-y-2.5" data-testid="lineups-injuries-section">
            <h3 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#6E6E73] dark:text-[#8E8E93]">
              <AlertTriangle className="w-3.5 h-3.5 text-[#FF375F]" aria-hidden="true" />
              <span>{lang === 'pl' ? 'Kontuzje i zawieszenia' : 'Injuries & Suspensions'}</span>
            </h3>
            <div className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white/70 dark:bg-white/[0.025] divide-y divide-black/[0.05] dark:divide-white/[0.06] overflow-hidden">
              {injuries.map((inj) => (
                <div
                  key={inj.id}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                      {inj.playerName}
                    </div>
                    <div className="text-[11px] text-[#6E6E73] dark:text-[#94A3B8] truncate">
                      {inj.teamName}
                      {inj.detail ? ` · ${inj.detail}` : ''}
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-rose-500/12 border border-rose-500/30 text-[10px] font-bold text-rose-700 dark:text-rose-300 shrink-0">
                    {inj.status}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    );
  }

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
        aria-label={`${player.name} #${player.jersey} (${player.position})`}
        data-testid={side === 'home' ? 'pitch-player-home' : 'pitch-player-away'}
        data-player-position={player.position}
        className="group absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1 max-w-[94px] z-10 hover:z-20 focus:z-20 cursor-pointer focus:outline-none"
        style={{ left: `${xPct}%`, top: `${yPct}%` }}
      >
        <div
          className="relative w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center font-mono-num tabular-nums text-[11px] sm:text-xs font-extrabold text-white shadow-[0_6px_16px_rgba(0,0,0,0.55)] ring-2 ring-white/90 group-hover:scale-110 group-focus-visible:ring-emerald-300 group-active:scale-95 transition-transform duration-150"
          style={{ backgroundColor: accentHex }}
        >
          <span className="drop-shadow-[0_1px_2px_rgba(0,0,0,0.75)]">
            {player.jersey || '•'}
          </span>

          {player.isCaptain && (
            <span
              title={lang === 'pl' ? 'Kapitan' : 'Captain'}
              className="absolute -top-1.5 -left-1.5 w-4 h-4 rounded-full bg-amber-400 text-[#050507] text-[9px] font-black flex items-center justify-center shadow ring-1 ring-[#051C12]"
            >
              C
            </span>
          )}

          {ev.goals > 0 && (
            <span
              title={`${ev.goals} ${lang === 'pl' ? 'gol' : 'goal'}`}
              className="absolute -top-1.5 -right-2 px-1 h-4 rounded-full bg-[#04140D] border border-emerald-400/70 text-[9px] font-bold text-white flex items-center gap-0.5 shadow"
            >
              <span aria-hidden="true">⚽</span>
              {ev.goals > 1 && (
                <span className="font-mono-num tabular-nums text-[8.5px] text-emerald-300">
                  {ev.goals}
                </span>
              )}
            </span>
          )}

          {ev.redCard ? (
            <span
              aria-label="Red card"
              title={lang === 'pl' ? 'Czerwona kartka' : 'Red card'}
              className="absolute -bottom-0.5 -right-0.5 w-2.5 h-3 rounded-[2px] bg-[#FF375F] border border-[#051C12] shadow"
            />
          ) : ev.yellowCard ? (
            <span
              aria-label="Yellow card"
              title={lang === 'pl' ? 'Żółta kartka' : 'Yellow card'}
              className="absolute -bottom-0.5 -right-0.5 w-2.5 h-3 rounded-[2px] bg-[#FFD60A] border border-[#051C12] shadow"
            />
          ) : null}

          {isSubbedOff && (
            <span
              title={
                ev.subOutMinute
                  ? `${lang === 'pl' ? 'Zmiana' : 'Subbed off'} ${ev.subOutMinute}`
                  : lang === 'pl'
                    ? 'Zmieniony'
                    : 'Subbed off'
              }
              className="absolute -bottom-1 -left-1.5 w-4 h-4 rounded-full bg-[#04140D] border border-white/30 text-[8.5px] font-bold text-rose-300 flex items-center justify-center shadow"
            >
              ↓
            </span>
          )}
        </div>

        <span
          title={player.name}
          className="px-1.5 py-0.5 rounded-md bg-[#04130D]/90 border border-emerald-200/20 group-hover:border-emerald-300/55 text-white text-[10px] font-semibold leading-tight truncate max-w-[88px] text-center shadow-[0_2px_8px_rgba(0,0,0,0.5)] transition-colors"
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
    <div className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white/75 dark:bg-white/[0.025] overflow-hidden">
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
          {honestPendingCopy}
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
                className="w-full px-3.5 py-2 flex items-center justify-between gap-2 text-xs text-left hover:bg-black/[0.03] dark:hover:bg-white/[0.045] transition-colors cursor-pointer group"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-6 h-6 rounded-full flex items-center justify-center font-mono-num tabular-nums text-[10.5px] font-extrabold text-white shrink-0"
                    style={{ backgroundColor: accentHex }}
                  >
                    {p.jersey || '•'}
                  </span>
                  <div className="min-w-0 flex items-center gap-1.5">
                    <span className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] group-hover:text-[#0A84FF] transition-colors truncate">
                      {p.name}
                    </span>
                    {p.isCaptain && (
                      <span className="px-1 rounded bg-amber-400/20 text-amber-700 dark:text-amber-300 text-[9px] font-black shrink-0">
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
                  {ev.yellowCard && <span className="text-[11px]" aria-label="Yellow card">🟨</span>}
                  {ev.redCard && <span className="text-[11px]" aria-label="Red card">🟥</span>}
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
    <div data-testid="sheet-panel-lineups" className="space-y-4">
      {/* Honest Pre-Kickoff Status Banner when ESPN official lineups aren't published yet */}
      {!lineups.isOfficial && (
        <div
          data-testid="lineups-unconfirmed-banner"
          className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-amber-900 dark:text-amber-200"
        >
          <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <span className="font-bold">{honestPendingCopy}</span>
            <span className="text-amber-800/80 dark:text-amber-200/75">
              {' '}
              ·{' '}
              {lang === 'pl'
                ? 'poniżej przewidywane XI wg ostatniego meczu ESPN'
                : 'showing projected XI from ESPN recent lineup'}
            </span>
          </div>
        </div>
      )}

      {/* Top Formation Header + Pitch / List Toggle */}
      <div className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white/80 dark:bg-white/[0.03] p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            data-testid="lineups-status-label"
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
              lineups.isOfficial
                ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                : 'bg-amber-500/12 border-amber-500/30 text-amber-800 dark:text-amber-300'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                lineups.isOfficial ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
            />
            <span>
              {lineups.isOfficial
                ? lang === 'pl'
                  ? 'Składy oficjalne'
                  : 'Official lineups'
                : lang === 'pl'
                  ? 'Przewidywane składy (ESPN)'
                  : 'Projected lineups (ESPN)'}
            </span>
          </span>

          {canRenderPitch && (
            <div
              role="group"
              aria-label={lang === 'pl' ? 'Widok składu' : 'Lineup view'}
              className="inline-flex items-center p-0.5 rounded-full bg-black/[0.05] dark:bg-white/[0.06] border border-black/[0.06] dark:border-white/[0.08]"
            >
              <button
                type="button"
                aria-pressed={viewMode === 'pitch'}
                onClick={() => setViewMode('pitch')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer ${
                  viewMode === 'pitch'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-[#6E6E73] dark:text-[#94A3B8] hover:text-[#1D1D1F] dark:hover:text-white'
                }`}
              >
                <LayoutGrid className="w-3 h-3" aria-hidden="true" />
                <span>{lang === 'pl' ? 'Boisko' : 'Pitch'}</span>
              </button>
              <button
                type="button"
                aria-pressed={viewMode === 'list'}
                onClick={() => setViewMode('list')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-[#6E6E73] dark:text-[#94A3B8] hover:text-[#1D1D1F] dark:hover:text-white'
                }`}
              >
                <List className="w-3 h-3" aria-hidden="true" />
                <span>{lang === 'pl' ? 'Lista' : 'List'}</span>
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 pt-2 border-t border-black/[0.05] dark:border-white/[0.06]">
          <div className="flex items-center gap-2 min-w-0">
            <ClubCrest club={home} logoUrl={pick.homeLogoUrl} size="xs" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-xs font-bold text-[#1D1D1F] dark:text-white truncate">
                  {home.shortName}
                </span>
                <span
                  className="px-1.5 rounded-md font-mono-num tabular-nums text-[10.5px] font-bold border shrink-0"
                  style={{
                    color: homeColor,
                    borderColor: `${homeColor}44`,
                    backgroundColor: `${homeColor}14`,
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
                  className="px-1.5 rounded-md font-mono-num tabular-nums text-[10.5px] font-bold border shrink-0"
                  style={{
                    color: awayColor,
                    borderColor: `${awayColor}44`,
                    backgroundColor: `${awayColor}14`,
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

      {/* Sleek Dark-Emerald Vertical SVG Pitch OR Structured List */}
      {showPitch ? (
        <div
          data-testid="tactical-pitch"
          className="relative w-full h-[610px] sm:h-[670px] rounded-[24px] border border-emerald-400/20 bg-[#051B12] shadow-[inset_0_0_54px_rgba(0,0,0,0.5),0_18px_40px_-24px_rgba(0,0,0,0.75)] select-none"
        >
          {/* Dark-Emerald Mowed Turf Stripes, Floodlight Glow & Crisp SVG Pitch Markings */}
          <div
            aria-hidden="true"
            className="absolute inset-0 rounded-[24px] overflow-hidden pointer-events-none"
            style={{
              backgroundImage: `radial-gradient(ellipse 72% 38% at 50% 6%, ${homeColor}20 0%, transparent 72%), radial-gradient(ellipse 72% 38% at 50% 94%, ${awayColor}20 0%, transparent 72%), radial-gradient(ellipse 90% 65% at 50% 50%, rgba(16, 185, 129, 0.14) 0%, transparent 72%), repeating-linear-gradient(180deg, #062116 0px, #062116 48px, #092C1E 48px, #092C1E 96px)`,
            }}
          >
            <svg
              viewBox="0 0 100 150"
              preserveAspectRatio="none"
              className="absolute inset-0 w-full h-full"
            >
              {/* Outer pitch perimeter */}
              <rect
                x="3.5"
                y="3.5"
                width="93"
                height="143"
                rx="1.6"
                fill="none"
                stroke="rgba(236,253,245,0.22)"
                strokeWidth="0.6"
              />
              {/* Halfway line & center circle */}
              <line
                x1="3.5"
                y1="75"
                x2="96.5"
                y2="75"
                stroke="rgba(236,253,245,0.22)"
                strokeWidth="0.6"
              />
              <circle
                cx="50"
                cy="75"
                r="11.5"
                fill="none"
                stroke="rgba(236,253,245,0.22)"
                strokeWidth="0.6"
              />
              <circle cx="50" cy="75" r="0.95" fill="rgba(236,253,245,0.38)" />

              {/* Top goal, 6-yard box, penalty area, spot & arc (Home) */}
              <rect
                x="43"
                y="1.5"
                width="14"
                height="2"
                fill="none"
                stroke="rgba(236,253,245,0.26)"
                strokeWidth="0.5"
              />
              <rect
                x="23"
                y="3.5"
                width="54"
                height="20"
                fill="none"
                stroke="rgba(236,253,245,0.22)"
                strokeWidth="0.6"
              />
              <rect
                x="35.5"
                y="3.5"
                width="29"
                height="7.5"
                fill="none"
                stroke="rgba(236,253,245,0.18)"
                strokeWidth="0.55"
              />
              <circle cx="50" cy="16.5" r="0.7" fill="rgba(236,253,245,0.32)" />
              <path
                d="M 40.5 23.5 A 11 11 0 0 0 59.5 23.5"
                fill="none"
                stroke="rgba(236,253,245,0.20)"
                strokeWidth="0.55"
              />

              {/* Bottom goal, 6-yard box, penalty area, spot & arc (Away) */}
              <rect
                x="43"
                y="146.5"
                width="14"
                height="2"
                fill="none"
                stroke="rgba(236,253,245,0.26)"
                strokeWidth="0.5"
              />
              <rect
                x="23"
                y="126.5"
                width="54"
                height="20"
                fill="none"
                stroke="rgba(236,253,245,0.22)"
                strokeWidth="0.6"
              />
              <rect
                x="35.5"
                y="139"
                width="29"
                height="7.5"
                fill="none"
                stroke="rgba(236,253,245,0.18)"
                strokeWidth="0.55"
              />
              <circle cx="50" cy="133.5" r="0.7" fill="rgba(236,253,245,0.32)" />
              <path
                d="M 40.5 126.5 A 11 11 0 0 1 59.5 126.5"
                fill="none"
                stroke="rgba(236,253,245,0.20)"
                strokeWidth="0.55"
              />

              {/* Corner Arcs */}
              <path d="M 3.5 6.5 A 3 3 0 0 0 6.5 3.5" fill="none" stroke="rgba(236,253,245,0.20)" strokeWidth="0.5" />
              <path d="M 93.5 3.5 A 3 3 0 0 0 96.5 6.5" fill="none" stroke="rgba(236,253,245,0.20)" strokeWidth="0.5" />
              <path d="M 3.5 143.5 A 3 3 0 0 1 6.5 146.5" fill="none" stroke="rgba(236,253,245,0.20)" strokeWidth="0.5" />
              <path d="M 93.5 146.5 A 3 3 0 0 1 96.5 143.5" fill="none" stroke="rgba(236,253,245,0.20)" strokeWidth="0.5" />
            </svg>
          </div>

          {/* Unclipped Player Nodes Layer */}
          <div
            data-testid="pitch-nodes-layer"
            className="relative w-full h-full pt-10 pb-10 overflow-visible"
          >
            {homeCoords.map(({ player, xPct, yPct }) =>
              renderPitchNode(player, xPct, yPct, 'home', homeColor)
            )}
            {awayCoords.map(({ player, xPct, yPct }) =>
              renderPitchNode(player, xPct, yPct, 'away', awayColor)
            )}
          </div>
        </div>
      ) : (
        <div data-testid="lineups-structured-list" className="space-y-3">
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

          <div className="hidden sm:grid sm:grid-cols-2 gap-4">
            {renderStructuredTeamColumn(
              home,
              pick.homeLogoUrl,
              lineups.home.formation,
              lineups.home.coach,
              homeStarters,
              'home',
              homeColor
            )}
            {renderStructuredTeamColumn(
              away,
              pick.awayLogoUrl,
              lineups.away.formation,
              lineups.away.coach,
              awayStarters,
              'away',
              awayColor
            )}
          </div>

          <div className="sm:hidden">
            {mobileTeamTab === 'home'
              ? renderStructuredTeamColumn(
                  home,
                  pick.homeLogoUrl,
                  lineups.home.formation,
                  lineups.home.coach,
                  homeStarters,
                  'home',
                  homeColor
                )
              : renderStructuredTeamColumn(
                  away,
                  pick.awayLogoUrl,
                  lineups.away.formation,
                  lineups.away.coach,
                  awayStarters,
                  'away',
                  awayColor
                )}
          </div>
        </div>
      )}

      {/* Collapsible "Ławka rezerwowych" Section */}
      <section
        data-testid="lineups-bench-accordion"
        className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white/75 dark:bg-white/[0.025] overflow-hidden"
      >
        <button
          type="button"
          data-testid="toggle-bench-btn"
          aria-expanded={benchExpanded}
          onClick={() => setBenchExpanded((prev) => !prev)}
          className="w-full px-4 py-3 flex items-center justify-between gap-3 text-xs font-bold text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-black/[0.03] dark:hover:bg-white/[0.04] transition-colors cursor-pointer"
        >
          <span className="inline-flex items-center gap-2">
            <Users className="w-4 h-4 text-emerald-500" aria-hidden="true" />
            <span>{lang === 'pl' ? 'Ławka rezerwowych' : 'Substitutes Bench'}</span>
            <span className="font-mono-num tabular-nums text-[11px] font-semibold px-2 py-0.5 rounded-full bg-black/[0.05] dark:bg-white/[0.07] text-[#6E6E73] dark:text-[#94A3B8]">
              {totalBenchCount}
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
                {honestPendingCopy}
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-0.5">
                {(
                  [
                    {
                      team: home,
                      side: 'home' as const,
                      list: homeBench,
                      logo: pick.homeLogoUrl,
                      accent: homeColor,
                    },
                    {
                      team: away,
                      side: 'away' as const,
                      list: awayBench,
                      logo: pick.awayLogoUrl,
                      accent: awayColor,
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
                                {p.jersey || '•'}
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

      {/* Real ESPN Injuries & Suspensions (rendered only when present) */}
      {injuries.length > 0 && (
        <section className="space-y-2.5" data-testid="lineups-injuries-section">
          <h3 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#6E6E73] dark:text-[#8E8E93]">
            <AlertTriangle className="w-3.5 h-3.5 text-[#FF375F]" aria-hidden="true" />
            <span>{lang === 'pl' ? 'Kontuzje i zawieszenia' : 'Injuries & Suspensions'}</span>
          </h3>
          <div className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white/70 dark:bg-white/[0.025] divide-y divide-black/[0.05] dark:divide-white/[0.06] overflow-hidden">
            {injuries.map((inj) => (
              <div
                key={inj.id}
                className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                    {inj.playerName}
                  </div>
                  <div className="text-[11px] text-[#6E6E73] dark:text-[#94A3B8] truncate">
                    {inj.teamName}
                    {inj.detail ? ` · ${inj.detail}` : ''}
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-rose-500/12 border border-rose-500/30 text-[10px] font-bold text-rose-700 dark:text-rose-300 shrink-0">
                  {inj.status}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
});
