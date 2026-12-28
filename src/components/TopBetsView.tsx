import { memo, useMemo, useState } from 'react';
import {
  Check,
  ChevronRight,
  Flag,
  Flame,
  Plus,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Target,
  UserCheck,
} from 'lucide-react';
import type {
  AggregatedTopBet,
  Language,
  LeagueId,
  MatchMathAnalytics,
  MatchPick,
  OddsPresetId,
  TopBetCategory,
} from '../types/portal';
import { CLUBS_BY_ID, LEAGUES_BY_ID } from '../data/catalog';
import { TRANSLATIONS } from '../data/translations';
import { resolveClubDisplay } from '../utils/clubResolver';
import { evaluateBetOutcome } from '../utils/betSettlement';
import { isLegInSlip, type SlipLeg } from '../utils/analyticalTools';
import { formatBroadcastKickoffPill } from '../utils/matchSchedule';
import {
  aggregateTopBets,
  clampOddsRange,
  countTopBetsByCategory,
  detectOddsPreset,
  filterTopBets,
  ODDS_PRESETS,
  ODDS_SLIDER_MAX,
  ODDS_SLIDER_MIN,
  ODDS_SLIDER_STEP,
} from '../utils/topBetsEngine';
import { ClubCrest } from './ClubCrest';
import { LeagueLogo } from './LeagueLogo';
import { EmptyFilterState } from './ui/EmptyFilterState';

interface TopBetsViewProps {
  lang: Language;
  picks: MatchPick[];
  analyticsByMatchId: Record<string, MatchMathAnalytics>;
  selectedLeague: LeagueId;
  nowMs: number;
  slipLegs: SlipLeg[];
  onToggleSlipLeg: (leg: SlipLeg) => void;
  onOpenMatchPicks: (pick: MatchPick) => void;
}

export const TopBetsView = memo(function TopBetsView({
  lang,
  picks,
  analyticsByMatchId,
  selectedLeague,
  nowMs,
  slipLegs,
  onToggleSlipLeg,
  onOpenMatchPicks,
}: TopBetsViewProps) {
  const t = TRANSLATIONS[lang];
  const tb = t.topBets;

  const [activeCategory, setActiveCategory] = useState<TopBetCategory>('all');
  const [minOdds, setMinOdds] = useState<number>(ODDS_SLIDER_MIN);
  const [maxOdds, setMaxOdds] = useState<number>(ODDS_SLIDER_MAX);

  const allBets = useMemo(
    () => aggregateTopBets(picks, analyticsByMatchId),
    [picks, analyticsByMatchId]
  );

  const categoryCounts = useMemo(
    () => countTopBetsByCategory(allBets, minOdds, maxOdds, selectedLeague),
    [allBets, minOdds, maxOdds, selectedLeague]
  );

  const visibleBets = useMemo(
    () =>
      filterTopBets(allBets, {
        category: activeCategory,
        minOdds,
        maxOdds,
        leagueId: selectedLeague,
      }),
    [allBets, activeCategory, minOdds, maxOdds, selectedLeague]
  );

  const activePreset: OddsPresetId = detectOddsPreset(minOdds, maxOdds);

  const minPercent =
    ((minOdds - ODDS_SLIDER_MIN) / (ODDS_SLIDER_MAX - ODDS_SLIDER_MIN)) * 100;
  const maxPercent =
    ((maxOdds - ODDS_SLIDER_MIN) / (ODDS_SLIDER_MAX - ODDS_SLIDER_MIN)) * 100;

  const handleMinSliderChange = (rawVal: number) => {
    const capped = Math.min(rawVal, maxOdds - ODDS_SLIDER_STEP);
    const next = clampOddsRange(capped, maxOdds);
    setMinOdds(next.minOdds);
  };

  const handleMaxSliderChange = (rawVal: number) => {
    const floored = Math.max(rawVal, minOdds + ODDS_SLIDER_STEP);
    const next = clampOddsRange(minOdds, floored);
    setMaxOdds(next.maxOdds);
  };

  const applyPreset = (presetId: Exclude<OddsPresetId, 'custom'>) => {
    const preset = ODDS_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    if (activePreset === presetId) {
      setMinOdds(ODDS_SLIDER_MIN);
      setMaxOdds(ODDS_SLIDER_MAX);
      return;
    }
    setMinOdds(preset.min);
    setMaxOdds(preset.max);
  };

  const resetFilters = () => {
    setActiveCategory('all');
    setMinOdds(ODDS_SLIDER_MIN);
    setMaxOdds(ODDS_SLIDER_MAX);
  };

  const categories: Array<{
    id: TopBetCategory;
    label: string;
    icon: typeof Flame;
  }> = [
    { id: 'all', label: tb.catAll, icon: Flame },
    { id: 'playerbets', label: tb.catPlayerbets, icon: UserCheck },
    { id: 'goals-btts', label: tb.catGoalsBtts, icon: Target },
    { id: 'result-dc', label: tb.catResultDc, icon: ShieldCheck },
    { id: 'corners-cards', label: tb.catCornersCards, icon: Flag },
  ];

  const presetLabels: Record<Exclude<OddsPresetId, 'custom'>, string> = {
    safe: tb.presetSafe,
    'sweet-spot': tb.presetSweetSpot,
    high: tb.presetHigh,
  };

  const makeSlipLeg = (bet: AggregatedTopBet): SlipLeg => {
    const home = resolveClubDisplay(
      bet.pick.homeClubId,
      bet.pick.homeTeamName,
      CLUBS_BY_ID,
      lang
    );
    const away = resolveClubDisplay(
      bet.pick.awayClubId,
      bet.pick.awayTeamName,
      CLUBS_BY_ID,
      lang
    );
    const league = LEAGUES_BY_ID[bet.pick.leagueId];
    return {
      id: bet.slipLegId,
      matchId: bet.matchId,
      matchLabel: `${home.name} vs ${away.name}`,
      leagueLabel: league?.name ?? { pl: bet.pick.leagueId, en: bet.pick.leagueId },
      marketLabel: bet.label,
      odds: bet.odds,
      hitRatePct: bet.hitRatePct,
      addedAt: new Date().toISOString(),
    };
  };

  return (
    <section
      aria-label={tb.title}
      data-testid="top-bets-hub"
      className="space-y-6"
    >
      {/* CONTROL SURFACE: CATEGORY FILTER PILLS + INTERACTIVE ODDS RANGE SLIDER */}
      <div className="rounded-[24px] glass-card p-5 sm:p-6 space-y-5">
        {/* Category Filter Pills */}
        <div
          role="tablist"
          aria-label={tb.title}
          data-testid="top-bets-category-bar"
          className="flex items-center gap-2 overflow-x-auto no-scrollbar scroll-fade-x pr-6 pb-0.5"
        >
          {categories.map(({ id, label, icon: Icon }) => {
            const active = activeCategory === id;
            const count = categoryCounts[id];
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`top-bets-cat-${id}`}
                onClick={() => setActiveCategory(id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.97] ${
                  active
                    ? 'bg-[#0A84FF] text-white shadow-[0_6px_18px_rgba(10,132,255,0.34)]'
                    : 'bg-black/[0.045] dark:bg-white/[0.06] text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white hover:bg-black/[0.08] dark:hover:bg-white/[0.10]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{label}</span>
                <span
                  className={`font-mono-num tabular-nums text-[11px] ${
                    active ? 'text-white/90' : 'text-[#86868B] dark:text-[#8E8E93]'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Interactive Dual-Thumb Odds Range Slider ("Zakres kursu") */}
        <div
          data-testid="odds-range-panel"
          className="pt-4 border-t border-black/[0.06] dark:border-white/[0.06] space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <SlidersHorizontal
                className="w-4 h-4 text-[#0A84FF] shrink-0"
                aria-hidden="true"
              />
              <span className="text-xs sm:text-sm font-bold text-[#1D1D1F] dark:text-[#F5F5F7]">
                {tb.oddsRangeLabel}
              </span>
            </div>

            <div className="flex items-center gap-3">
              <span
                data-testid="odds-range-readout"
                className="font-mono-num tabular-nums text-sm sm:text-base font-extrabold text-[#0A84FF]"
              >
                {minOdds.toFixed(2)} – {maxOdds.toFixed(2)}
              </span>
              {(minOdds > ODDS_SLIDER_MIN || maxOdds < ODDS_SLIDER_MAX) && (
                <button
                  type="button"
                  data-testid="odds-range-reset"
                  onClick={() => {
                    setMinOdds(ODDS_SLIDER_MIN);
                    setMaxOdds(ODDS_SLIDER_MAX);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#6E6E73] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" aria-hidden="true" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>

          {/* Dual-Thumb Slider Track */}
          <div className="relative h-8 flex items-center select-none">
            {/* Base track */}
            <div className="w-full h-1.5 rounded-full bg-black/[0.09] dark:bg-white/[0.12] relative">
              {/* Active highlighted range fill */}
              <div
                className="absolute top-0 bottom-0 rounded-full bg-[#0A84FF]"
                style={{
                  left: `${minPercent}%`,
                  width: `${Math.max(0, maxPercent - minPercent)}%`,
                }}
              />
            </div>

            <input
              type="range"
              min={ODDS_SLIDER_MIN}
              max={ODDS_SLIDER_MAX}
              step={ODDS_SLIDER_STEP}
              value={minOdds}
              aria-label={tb.oddsMinAria}
              data-testid="odds-slider-min"
              onChange={(e) => handleMinSliderChange(Number.parseFloat(e.target.value))}
              className="apple-dual-range absolute inset-0 w-full h-8 z-20"
            />
            <input
              type="range"
              min={ODDS_SLIDER_MIN}
              max={ODDS_SLIDER_MAX}
              step={ODDS_SLIDER_STEP}
              value={maxOdds}
              aria-label={tb.oddsMaxAria}
              data-testid="odds-slider-max"
              onChange={(e) => handleMaxSliderChange(Number.parseFloat(e.target.value))}
              className="apple-dual-range absolute inset-0 w-full h-8 z-30"
            />
          </div>

          {/* Scale labels & 1-Tap Quick Odds Presets */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {ODDS_PRESETS.map((preset) => {
                const isSelected = activePreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`odds-preset-${preset.id}`}
                    aria-pressed={isSelected}
                    onClick={() => applyPreset(preset.id)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all duration-150 cursor-pointer whitespace-nowrap active:scale-[0.97] ${
                      isSelected
                        ? 'bg-[#FFB340] text-[#050507] shadow-[0_4px_14px_rgba(255,179,64,0.34)]'
                        : 'bg-black/[0.045] dark:bg-white/[0.06] text-[#515154] dark:text-[#CBD5E1] hover:bg-black/[0.09] dark:hover:bg-white/[0.11]'
                    }`}
                  >
                    {presetLabels[preset.id]}
                  </button>
                );
              })}
            </div>

            <span
              data-testid="top-bets-count"
              className="font-mono-num tabular-nums text-xs font-semibold text-[#6E6E73] dark:text-[#8E8E93] whitespace-nowrap"
            >
              {visibleBets.length} {tb.betsCountSuffix}
            </span>
          </div>
        </div>
      </div>

      {/* TOP BETS STREAM */}
      {visibleBets.length === 0 ? (
        <EmptyFilterState
          testId="top-bets-empty"
          icon={<SlidersHorizontal className="w-5 h-5" aria-hidden="true" />}
          title={
            activeCategory === 'playerbets' && categoryCounts.playerbets === 0
              ? tb.playerbetsLoadingHint
              : tb.emptyTitle
          }
          description={tb.emptyDesc}
          lang={lang}
          resetLabel={lang === 'pl' ? 'Wyczyść filtry' : 'Clear filters'}
          resetTestId="top-bets-reset-btn"
          onReset={resetFilters}
        />
      ) : (
        <div
          data-testid="top-bets-grid"
          className="grid grid-cols-1 lg:grid-cols-2 gap-4"
        >
          {visibleBets.slice(0, 48).map((bet) => {
            const home = resolveClubDisplay(
              bet.pick.homeClubId,
              bet.pick.homeTeamName,
              CLUBS_BY_ID,
              lang
            );
            const away = resolveClubDisplay(
              bet.pick.awayClubId,
              bet.pick.awayTeamName,
              CLUBS_BY_ID,
              lang
            );
            const league = LEAGUES_BY_ID[bet.pick.leagueId];
            const kickoffPill = formatBroadcastKickoffPill(
              bet.pick.kickoffIso,
              bet.pick.kickoff[lang],
              lang,
              nowMs
            );
            const slipLeg = makeSlipLeg(bet);
            const inSlip = isLegInSlip(slipLegs, slipLeg.id);
            const isLive = bet.pick.matchState === 'in';
            const isFinished = bet.pick.matchState === 'post';
            const outcome = isFinished
              ? evaluateBetOutcome(
                  bet.label.pl || bet.label.en,
                  bet.pick.homeScore,
                  bet.pick.awayScore,
                  home.name,
                  away.name
                )
              : 'unknown';

            return (
              <article
                key={bet.id}
                data-testid="top-bet-card"
                data-bet-category={bet.category}
                data-bet-odds={bet.odds.toFixed(2)}
                data-bet-outcome={outcome}
                className={`h-full min-w-0 overflow-hidden rounded-[22px] glass-card glass-spotlight p-4 sm:p-5 flex flex-col transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.985] ${
                  outcome === 'won'
                    ? 'border-emerald-500/35 dark:border-emerald-500/30 bg-emerald-500/[0.035] dark:bg-emerald-500/[0.045]'
                    : outcome === 'lost'
                      ? 'border-rose-500/35 dark:border-rose-500/30 bg-rose-500/[0.03] dark:bg-rose-500/[0.04]'
                      : 'hover:border-black/[0.14] dark:hover:border-white/[0.16]'
                }`}
              >
                {/* Top Matchup Row (Quiet Metadata + Click to open Match Sheet -> Typy) */}
                <div className="flex items-center justify-between gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={() => onOpenMatchPicks(bet.pick)}
                    aria-label={`${tb.openMatchPicksAria}: ${home.name} vs ${away.name}`}
                    className="flex items-center gap-2 min-w-0 flex-1 text-left group cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0A84FF] rounded-lg"
                  >
                    <div className="flex items-center -space-x-1.5 shrink-0">
                      <ClubCrest club={home} logoUrl={bet.pick.homeLogoUrl} size="xs" />
                      <ClubCrest club={away} logoUrl={bet.pick.awayLogoUrl} size="xs" />
                    </div>
                    <span className="text-xs font-semibold text-[#515154] dark:text-[#CBD5E1] group-hover:text-[#0A84FF] transition-colors truncate">
                      {home.shortName} – {away.shortName}
                    </span>
                    <span className="text-black/20 dark:text-white/20 shrink-0" aria-hidden="true">
                      ·
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] text-[#6E6E73] dark:text-[#8E8E93] min-w-0">
                      <LeagueLogo
                        leagueId={bet.pick.leagueId}
                        logoUrl={bet.pick.leagueLogoUrl}
                        name={league?.name[lang]}
                        size="xs"
                      />
                      <span className="truncate hidden sm:inline">
                        {league?.name[lang] ?? bet.pick.leagueId}
                      </span>
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenMatchPicks(bet.pick)}
                    className="inline-flex items-center gap-1.5 font-mono-num tabular-nums text-[11px] font-semibold text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#0A84FF] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {isLive ? (
                      <span className="inline-flex items-center gap-1.5 text-[#D70039] dark:text-[#FF375F] font-bold">
                        <span className="relative flex h-2 w-2 shrink-0">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#FF375F] opacity-75" />
                          <span className="relative inline-flex rounded-full h-2 w-2 bg-[#FF375F]" />
                        </span>
                        <span>{bet.pick.liveClock || t.stats.liveScoreBadge}</span>
                      </span>
                    ) : isFinished ? (
                      <span className="font-mono-num tabular-nums font-bold text-[#1D1D1F] dark:text-white">
                        {bet.pick.homeScore ?? '0'}:{bet.pick.awayScore ?? '0'}{' '}
                        <span className="text-[#86868B] dark:text-[#8E8E93] font-semibold">
                          FT
                        </span>
                      </span>
                    ) : (
                      <span>
                        {kickoffPill.dayLabel ? `${kickoffPill.dayLabel} ` : ''}
                        {kickoffPill.timeLabel}
                      </span>
                    )}
                    <ChevronRight className="w-3.5 h-3.5 opacity-60 shrink-0" aria-hidden="true" />
                  </button>
                </div>

                {/* Main Bet Body: Label + Stat Proof on Left, Big Tabular Odd + 1-Click + Kupon on Right */}
                <div className="mt-auto pt-3.5 flex items-center justify-between gap-3 min-w-0">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      <h3 className="font-display font-bold text-[15px] sm:text-base leading-snug tracking-[-0.015em] text-[#1D1D1F] dark:text-white truncate">
                        {bet.label[lang]}
                      </h3>
                      {outcome === 'won' && (
                        <span
                          data-testid="top-bet-outcome-won"
                          className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-[10.5px] font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap shrink-0"
                        >
                          ✓ {lang === 'pl' ? 'Trafiony' : 'Won'}
                        </span>
                      )}
                      {outcome === 'lost' && (
                        <span
                          data-testid="top-bet-outcome-lost"
                          className="inline-flex items-center px-2 py-0.5 rounded-full bg-rose-500/15 border border-rose-500/35 text-[10.5px] font-bold text-rose-700 dark:text-rose-400 whitespace-nowrap shrink-0"
                        >
                          ✕ {lang === 'pl' ? 'Pudło' : 'Lost'}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#6E6E73] dark:text-[#94A3B8] min-w-0">
                      <span
                        data-testid="top-bet-proof"
                        className="font-mono-num tabular-nums font-medium text-[#1D1D1F]/80 dark:text-[#E2E8F0] truncate"
                      >
                        {bet.statProof[lang]}
                      </span>
                      <span aria-hidden="true" className="shrink-0">·</span>
                      <span
                        data-testid="top-bet-odds-origin"
                        className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93] whitespace-nowrap shrink-0"
                      >
                        {bet.oddsType === 'bookmaker'
                          ? tb.bookmakerOddsTag
                          : bet.oddsType === 'market'
                            ? tb.marketOddsTag
                            : tb.estimatedOddsTag}
                      </span>
                    </div>
                  </div>

                  {/* Big Tabular Decimal Odd + 1-Click + Kupon */}
                  <div className="flex items-center gap-2 shrink-0">
                    <div
                      data-testid="top-bet-odd-pill"
                      className="px-3 py-1.5 rounded-xl bg-[#FFB340]/[0.14] border border-[#FFB340]/35 font-mono-num tabular-nums text-[15px] sm:text-base font-extrabold tracking-tight text-[#8A5200] dark:text-[#FFB340] whitespace-nowrap shrink-0"
                    >
                      {bet.odds.toFixed(2)}
                    </div>

                    <button
                      type="button"
                      data-testid="top-bet-add-slip-btn"
                      aria-pressed={inSlip}
                      onClick={() => onToggleSlipLeg(slipLeg)}
                      className={`inline-flex items-center justify-center gap-1 h-9 px-3 rounded-xl text-xs font-bold transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0 active:scale-[0.97] ${
                        inSlip
                          ? 'bg-[#30D158] text-[#050507] shadow-[0_4px_14px_rgba(48,209,88,0.35)]'
                          : 'bg-[#0A84FF] hover:bg-[#0071E3] text-white shadow-[0_4px_14px_rgba(10,132,255,0.3)]'
                      }`}
                    >
                      {inSlip ? (
                        <>
                          <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span className="hidden sm:inline">{tb.onSlipShort}</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{tb.addSlipShort.replace(/^\+\s*/, '')}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
});
