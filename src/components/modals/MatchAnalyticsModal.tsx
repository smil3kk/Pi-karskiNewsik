import { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Brain,
  Check,
  Flame,
  Loader2,
  MapPin,
  Plus,
  RefreshCw,
  Sparkles,
  TrendingUp,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  FormResult,
  Language,
  MatchMathAnalytics,
  MatchPick,
  StreakTone,
  StudioItem,
} from '../../types/portal';
import { CLUBS_BY_ID, LEAGUES_BY_ID } from '../../data/catalog';
import { TRANSLATIONS } from '../../data/translations';
import { resolveClubDisplay } from '../../utils/clubResolver';
import { formatLiveCountdown } from '../../utils/matchSchedule';
import {
  buildSparklineSvgPoints,
  computeFormPointsSummary,
  isLegInSlip,
  type SlipLeg,
} from '../../utils/analyticalTools';
import { ClubCrest } from '../ClubCrest';

export type MatchSheetTab = 'streaks' | 'props' | 'comparison';

interface MatchAnalyticsModalProps {
  pick: MatchPick | null;
  analytics: MatchMathAnalytics | null;
  isLoadingDeep: boolean;
  lang: Language;
  nowMs: number;
  isAnalyzingAi: boolean;
  aiError?: string;
  onClose: () => void;
  onRefreshDeep: (pick: MatchPick) => void;
  onAnalyzeAi: (pick: MatchPick) => void;
  onOpenStudio: (item: StudioItem) => void;
  slipLegs?: SlipLeg[];
  onToggleSlipLeg?: (leg: SlipLeg) => void;
}

function getRatioBadgeClasses(tone: StreakTone): string {
  switch (tone) {
    case 'mint':
      return 'bg-[#30D158]/15 text-[#1C8D3E] dark:text-[#30D158] border-[#30D158]/35';
    case 'gold':
      return 'bg-[#FFB340]/18 text-[#8A5200] dark:text-[#FFB340] border-[#FFB340]/40';
    case 'coral':
      return 'bg-[#FF375F]/15 text-[#D70039] dark:text-[#FF375F] border-[#FF375F]/35';
    default:
      return 'bg-black/[0.06] dark:bg-white/[0.08] text-[#515154] dark:text-[#D1D1D6] border-black/[0.08] dark:border-white/[0.12]';
  }
}

function formatEdge(edgePct: number): string {
  return edgePct >= 0 ? `+${edgePct}%` : `${edgePct}%`;
}

function SheetFormDots({
  form,
  letters,
}: {
  form: FormResult[];
  letters: { W: string; D: string; L: string };
}) {
  return (
    <div className="inline-flex items-center gap-1">
      {form.map((res, idx) => {
        const cls =
          res === 'W'
            ? 'bg-[#30D158]/18 text-[#1C8D3E] dark:text-[#30D158] border-[#30D158]/40'
            : res === 'D'
            ? 'bg-black/[0.06] dark:bg-white/[0.09] text-[#515154] dark:text-[#A1A1AA] border-black/[0.08] dark:border-white/[0.12]'
            : 'bg-[#FF375F]/15 text-[#D70039] dark:text-[#FF375F] border-[#FF375F]/35';
        return (
          <span
            key={idx}
            className={`w-5 h-5 rounded-full border font-mono-num text-[10px] font-bold inline-flex items-center justify-center ${cls}`}
          >
            {letters[res]}
          </span>
        );
      })}
    </div>
  );
}

function MiniClubBadge({
  logoUrl,
  name,
}: {
  logoUrl?: string;
  name: string;
}) {
  const [failed, setFailed] = useState(false);
  if (!logoUrl || failed) {
    return (
      <span
        aria-hidden="true"
        className="w-6 h-6 rounded-full bg-black/[0.07] dark:bg-white/[0.10] text-[9px] font-mono-num font-bold text-[#515154] dark:text-[#D1D1D6] inline-flex items-center justify-center shrink-0"
      >
        {name.slice(0, 3).toUpperCase()}
      </span>
    );
  }
  return (
    <img
      src={logoUrl}
      alt={name}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="w-6 h-6 object-contain shrink-0 dark:drop-shadow-[0_0_2px_rgba(255,255,255,0.28)]"
      loading="lazy"
    />
  );
}

function DualComparisonBar({
  label,
  homeVal,
  awayVal,
  suffix = '',
  maxScale,
  lowerIsBetter = false,
}: {
  label: string;
  homeVal: number;
  awayVal: number;
  suffix?: string;
  maxScale?: number;
  lowerIsBetter?: boolean;
}) {
  const ceiling = maxScale ?? Math.max(homeVal, awayVal, 0.1);
  const homeWidth = Math.max(6, Math.min(100, Math.round((homeVal / ceiling) * 100)));
  const awayWidth = Math.max(6, Math.min(100, Math.round((awayVal / ceiling) * 100)));
  const homeLeads = lowerIsBetter ? homeVal < awayVal : homeVal > awayVal;
  const awayLeads = lowerIsBetter ? awayVal < homeVal : awayVal > homeVal;

  return (
    <div data-testid="h2h-comparison-row" className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span
          className={`font-mono-num tabular-nums font-bold ${
            homeLeads ? 'text-[#0A84FF]' : 'text-[#515154] dark:text-[#A1A1AA]'
          }`}
        >
          {homeVal}
          {suffix}
        </span>
        <span className="text-[11px] font-semibold text-[#515154] dark:text-[#A1A1AA] text-center">
          {label}
        </span>
        <span
          className={`font-mono-num tabular-nums font-bold ${
            awayLeads
              ? 'text-[#9A5B00] dark:text-[#FFB340]'
              : 'text-[#515154] dark:text-[#A1A1AA]'
          }`}
        >
          {awayVal}
          {suffix}
        </span>
      </div>

      {/* Dual-sided Apple center-out horizontal comparison bars */}
      <div className="grid grid-cols-2 gap-1.5 items-center">
        <div className="h-2.5 rounded-full bg-black/[0.06] dark:bg-white/[0.08] overflow-hidden flex justify-end">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              homeLeads
                ? 'bg-gradient-to-l from-[#0A84FF] to-[#5AC8FA]'
                : 'bg-[#0A84FF]/55'
            }`}
            style={{ width: `${homeWidth}%` }}
          />
        </div>
        <div className="h-2.5 rounded-full bg-black/[0.06] dark:bg-white/[0.08] overflow-hidden flex justify-start">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              awayLeads
                ? 'bg-gradient-to-r from-[#FF9F0A] to-[#FFD60A]'
                : 'bg-[#FFB340]/55'
            }`}
            style={{ width: `${awayWidth}%` }}
          />
        </div>
      </div>
    </div>
  );
}

function DualFormTrendSparkline({
  homeName,
  awayName,
  homeForm,
  awayForm,
  title,
  subtitle,
  ptsUnit,
}: {
  homeName: string;
  awayName: string;
  homeForm: FormResult[];
  awayForm: FormResult[];
  title: string;
  subtitle: string;
  ptsUnit: string;
}) {
  const homeSummary = computeFormPointsSummary(homeForm);
  const awaySummary = computeFormPointsSummary(awayForm);
  const width = 260;
  const height = 64;
  const homePts = buildSparklineSvgPoints(homeSummary.series, width, height, 10, 10);
  const awayPts = buildSparklineSvgPoints(awaySummary.series, width, height, 10, 10);

  const toPolyline = (pts: Array<{ x: number; y: number }>) =>
    pts.map((p) => `${p.x},${p.y}`).join(' ');

  return (
    <div
      data-testid="h2h-form-sparkline"
      className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white/65 dark:bg-white/[0.025] p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-bold text-[#1D1D1F] dark:text-white">
            {title}
          </h4>
          <p className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93]">
            {subtitle}
          </p>
        </div>
        <div className="flex items-center gap-3 text-[11px] font-mono-num tabular-nums">
          <span className="inline-flex items-center gap-1.5 font-bold text-[#0A84FF]">
            <span className="w-2 h-2 rounded-full bg-[#0A84FF]" aria-hidden="true" />
            <span className="truncate max-w-[96px]">{homeName}</span>
            <span>
              {homeSummary.points}/{homeSummary.maxPoints} {ptsUnit}
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5 font-bold text-[#9A5B00] dark:text-[#FFB340]">
            <span className="w-2 h-2 rounded-full bg-[#FFB340]" aria-hidden="true" />
            <span className="truncate max-w-[96px]">{awayName}</span>
            <span>
              {awaySummary.points}/{awaySummary.maxPoints} {ptsUnit}
            </span>
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-[68px] overflow-visible"
        role="img"
        aria-label={`${title}: ${homeName} ${homeSummary.points} vs ${awayName} ${awaySummary.points}`}
      >
        {/* Minimal horizontal reference guides */}
        <line
          x1="10"
          y1="10"
          x2={width - 10}
          y2="10"
          stroke="currentColor"
          strokeOpacity="0.08"
          strokeDasharray="3 3"
        />
        <line
          x1="10"
          y1={height / 2}
          x2={width - 10}
          y2={height / 2}
          stroke="currentColor"
          strokeOpacity="0.08"
          strokeDasharray="3 3"
        />
        <line
          x1="10"
          y1={height - 10}
          x2={width - 10}
          y2={height - 10}
          stroke="currentColor"
          strokeOpacity="0.12"
        />

        {/* Away trajectory (Champagne Gold) */}
        <polyline
          fill="none"
          stroke="#FFB340"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={toPolyline(awayPts)}
        />
        {awayPts.map((pt, idx) => (
          <circle
            key={`away-pt-${idx}`}
            cx={pt.x}
            cy={pt.y}
            r="3"
            fill="#FFB340"
          />
        ))}

        {/* Home trajectory (Sapphire Blue) */}
        <polyline
          fill="none"
          stroke="#0A84FF"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={toPolyline(homePts)}
        />
        {homePts.map((pt, idx) => (
          <circle
            key={`home-pt-${idx}`}
            cx={pt.x}
            cy={pt.y}
            r="3"
            fill="#0A84FF"
          />
        ))}
      </svg>
    </div>
  );
}

export function MatchAnalyticsModal({
  pick,
  analytics,
  isLoadingDeep,
  lang,
  nowMs,
  isAnalyzingAi,
  aiError,
  onClose,
  onRefreshDeep,
  onAnalyzeAi,
  onOpenStudio,
  slipLegs = [],
  onToggleSlipLeg,
}: MatchAnalyticsModalProps) {
  const [activeTab, setActiveTab] = useState<MatchSheetTab>('streaks');

  // Reset to default tab when switching matches
  useEffect(() => {
    if (pick?.id) {
      setActiveTab('streaks');
    }
  }, [pick?.id]);

  // Escape key & scroll lock
  useEffect(() => {
    if (!pick) return;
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
  }, [pick, onClose]);

  if (!pick || !analytics) return null;

  const t = TRANSLATIONS[lang];
  const ms = t.matchSheet;
  const home = resolveClubDisplay(pick.homeClubId, pick.homeTeamName, CLUBS_BY_ID, lang);
  const away = resolveClubDisplay(pick.awayClubId, pick.awayTeamName, CLUBS_BY_ID, lang);
  const league = LEAGUES_BY_ID[pick.leagueId];
  const countdown = formatLiveCountdown(
    pick.kickoffIso,
    pick.matchState,
    pick.liveClock,
    lang,
    nowMs
  );

  const best = analytics.bestValue;
  const matchLabel = `${home.name} vs ${away.name}`;
  const leagueLabel = league?.name ?? { pl: pick.leagueId, en: pick.leagueId };

  const makeLeg = (
    marketKey: string,
    marketLabel: { pl: string; en: string },
    oddsVal: number,
    hitRatePct?: number
  ): SlipLeg => ({
    id: `${pick.id}::${marketKey}`,
    matchId: pick.id,
    matchLabel,
    leagueLabel,
    marketLabel,
    odds: oddsVal,
    hitRatePct,
    addedAt: new Date().toISOString(),
  });

  const bestLeg = makeLeg(
    `best-${best.marketType}-${best.id}`,
    best.label,
    best.odds,
    best.hitRatePct
  );
  const bestInSlip = isLegInSlip(slipLegs, bestLeg.id);

  const homePointsSummary = computeFormPointsSummary(analytics.homeForm);
  const awayPointsSummary = computeFormPointsSummary(analytics.awayForm);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-5 bg-black/60 backdrop-blur-md animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="match-sheet-title"
      data-testid="match-analytics-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full sm:max-w-3xl max-h-[92vh] sm:max-h-[88vh] flex flex-col rounded-t-[28px] sm:rounded-[28px] bg-[#F5F5F7]/95 dark:bg-[#12131A]/95 backdrop-blur-2xl border border-black/[0.08] dark:border-white/[0.11] shadow-[0_32px_96px_rgba(0,0,0,0.5)] overflow-hidden">
        {/* Sticky Apple Match Sheet Header */}
        <div className="px-4 sm:px-7 pt-4 sm:pt-5 pb-4 border-b border-black/[0.07] dark:border-white/[0.08] space-y-4 shrink-0">
          {/* Meta row + Actions */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 min-w-0 text-xs">
              <span className="font-semibold text-[#0A84FF] truncate">
                {league?.name[lang] ?? pick.leagueId}
              </span>
              <span className="text-black/20 dark:text-white/20" aria-hidden="true">
                ·
              </span>
              <span className="font-mono-num tabular-nums text-[#515154] dark:text-[#A1A1AA]">
                {pick.kickoff[lang]}
              </span>
              {analytics.isHotMatch && (
                <span
                  data-testid="sheet-hot-match-badge"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FF375F]/15 border border-[#FF375F]/35 text-[11px] font-bold text-[#D70039] dark:text-[#FF6482]"
                >
                  <Flame className="w-3 h-3" aria-hidden="true" />
                  <span>{t.stats.hotMatchBadge}</span>
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onRefreshDeep(pick)}
                disabled={isLoadingDeep}
                aria-label={ms.refresh}
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-black/[0.05] dark:bg-white/[0.08] hover:bg-black/[0.09] dark:hover:bg-white/[0.14] text-[#515154] dark:text-[#D1D1D6] inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-4 h-4 ${isLoadingDeep ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label={ms.close}
                data-testid="close-match-sheet"
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-black/[0.05] dark:bg-white/[0.08] hover:bg-black/[0.09] dark:hover:bg-white/[0.14] text-[#1D1D1F] dark:text-[#F5F5F7] inline-flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Teams Scoreboard */}
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4">
            <div className="flex flex-col items-start gap-1.5 min-w-0">
              <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 w-full">
                <ClubCrest club={home} logoUrl={pick.homeLogoUrl} size="md" />
                <h2
                  id="match-sheet-title"
                  className="font-display font-bold text-base sm:text-xl text-[#1D1D1F] dark:text-white truncate"
                >
                  {home.name}
                </h2>
              </div>
              <SheetFormDots form={analytics.homeForm} letters={t.stats.formLetters} />
            </div>

            <div className="flex flex-col items-center justify-center px-1 sm:px-3 text-center">
              {pick.matchState === 'in' || pick.matchState === 'post' ? (
                <>
                  <span className="font-mono-num tabular-nums text-xl sm:text-2xl font-extrabold text-[#1D1D1F] dark:text-white">
                    {pick.homeScore ?? '0'} : {pick.awayScore ?? '0'}
                  </span>
                  <span
                    className={`text-[10px] font-bold mt-0.5 ${
                      pick.matchState === 'in'
                        ? 'text-[#FF375F]'
                        : 'text-[#86868B]'
                    }`}
                  >
                    {countdown.label}
                  </span>
                </>
              ) : (
                <>
                  <span className="font-display font-bold text-sm text-[#86868B]">vs</span>
                  <span className="font-mono-num tabular-nums text-[11px] font-semibold text-[#0A84FF] mt-0.5 whitespace-nowrap">
                    {countdown.label}
                  </span>
                </>
              )}
              {pick.venue && (
                <span className="hidden sm:inline-flex items-center gap-1 text-[10px] text-[#86868B] mt-1 max-w-[160px] truncate">
                  <MapPin className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{pick.venue}</span>
                </span>
              )}
            </div>

            <div className="flex flex-col items-end gap-1.5 min-w-0">
              <div className="flex items-center justify-end gap-2 sm:gap-2.5 min-w-0 w-full">
                <span className="font-display font-bold text-base sm:text-xl text-[#1D1D1F] dark:text-white truncate text-right">
                  {away.name}
                </span>
                <ClubCrest club={away} logoUrl={pick.awayLogoUrl} size="md" />
              </div>
              <SheetFormDots form={analytics.awayForm} letters={t.stats.formLetters} />
            </div>
          </div>

          {/* Champagne Gold Best Value Highlight Strip */}
          <div
            data-testid="sheet-best-value-banner"
            className="rounded-2xl bg-[#FFB340]/[0.12] border border-[#FFB340]/35 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2 min-w-0">
              <TrendingUp
                className="w-4 h-4 text-[#9A5B00] dark:text-[#FFB340] shrink-0"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <span className="text-[10px] uppercase tracking-wider font-bold text-[#9A5B00] dark:text-[#FFB340] block leading-none">
                  {t.stats.bestValueLabel}
                </span>
                <span className="text-xs sm:text-sm font-bold text-[#1D1D1F] dark:text-white truncate block mt-0.5">
                  {best.label[lang]}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <div className="font-mono-num tabular-nums text-[11px] sm:text-xs font-bold text-[#7A4B00] dark:text-[#FFB340] whitespace-nowrap">
                {t.stats.chanceShort} {best.hitRatePct}% • {t.stats.oddsShort}{' '}
                {best.odds.toFixed(2)} • {t.stats.valueShort} {formatEdge(best.edgePct)}
              </div>
              {onToggleSlipLeg && (
                <button
                  type="button"
                  data-testid="sheet-add-best-to-slip"
                  onClick={() => onToggleSlipLeg(bestLeg)}
                  aria-pressed={bestInSlip}
                  title={bestInSlip ? ms.addedToSlip : ms.addToSlip}
                  aria-label={`${bestInSlip ? ms.addedToSlip : ms.addToSlip}: ${best.label[lang]}`}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold transition-all cursor-pointer shrink-0 ${
                    bestInSlip
                      ? 'bg-[#30D158] text-[#050507]'
                      : 'bg-white/80 dark:bg-white/[0.12] hover:bg-[#0A84FF] hover:text-white text-[#1D1D1F] dark:text-white border border-black/[0.08] dark:border-white/[0.14]'
                  }`}
                >
                  {bestInSlip ? (
                    <Check className="w-3 h-3" aria-hidden="true" />
                  ) : (
                    <Plus className="w-3 h-3" aria-hidden="true" />
                  )}
                  <span className="hidden sm:inline">
                    {bestInSlip ? ms.addedToSlip : ms.addToSlip}
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* 3 Clean Apple Segmented Inner Tabs */}
          <div
            role="tablist"
            aria-label="Match analytics sections"
            data-testid="match-sheet-tabs"
            className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-black/[0.05] dark:bg-white/[0.06] border border-black/[0.06] dark:border-white/[0.08]"
          >
            {(
              [
                { id: 'streaks', label: ms.tabStreaksH2H, icon: Activity },
                { id: 'props', label: ms.tabPlayerProps, icon: UserCheck },
                { id: 'comparison', label: ms.tabComparison, icon: BarChart3 },
              ] as const
            ).map(({ id, label, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={`sheet-tab-${id}`}
                  onClick={() => setActiveTab(id)}
                  className={`inline-flex items-center justify-center gap-1 sm:gap-1.5 py-2 px-1.5 sm:px-2.5 rounded-xl text-[11px] sm:text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#0A84FF] text-white shadow-[0_4px_14px_rgba(10,132,255,0.35)]'
                      : 'text-[#6E6E73] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Sheet Content */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-7 py-5 space-y-6">
          {isLoadingDeep && (
            <div
              data-testid="sheet-loading-banner"
              className="rounded-2xl bg-[#0A84FF]/[0.09] border border-[#0A84FF]/25 px-4 py-3 flex items-center gap-2.5 text-xs font-medium text-[#0A84FF]"
            >
              <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
              <span>{ms.loadingDeep}</span>
            </div>
          )}

          {/* TAB 1: SERIE & H2H (Exact Sofascore Row Layout) */}
          {activeTab === 'streaks' && (
            <div data-testid="sheet-panel-streaks" className="space-y-6">
              {/* Over / Under 2.5 Odds Strip */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#6E6E73] dark:text-[#8E8E93]">
                    {ms.oddsStripTitle}
                  </h3>
                  <span className="text-[11px] font-mono-num text-[#86868B]">
                    {analytics.oddsSource === 'espn'
                      ? ms.espnOddsTag
                      : ms.baselineOddsTag}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {[
                    {
                      key: 'over25',
                      label: ms.over25Short,
                      localized: { pl: 'Powyżej 2.5 gola', en: 'Over 2.5 Goals' },
                      val: analytics.over25Odds.toFixed(2),
                      oddsNum: analytics.over25Odds,
                    },
                    {
                      key: 'under25',
                      label: ms.under25Short,
                      localized: { pl: 'Poniżej 2.5 gola', en: 'Under 2.5 Goals' },
                      val: analytics.under25Odds.toFixed(2),
                      oddsNum: analytics.under25Odds,
                    },
                    {
                      key: '1x2-home',
                      label: `1 (${home.shortName})`,
                      localized: { pl: `Wygrana: ${home.name}`, en: `${home.name} Win` },
                      val: pick.odds.home,
                      oddsNum: Number.parseFloat(pick.odds.home) || 2.0,
                    },
                    {
                      key: '1x2-away',
                      label: `2 (${away.shortName})`,
                      localized: { pl: `Wygrana: ${away.name}`, en: `${away.name} Win` },
                      val: pick.odds.away,
                      oddsNum: Number.parseFloat(pick.odds.away) || 2.6,
                    },
                  ].map((item) => {
                    const stripLeg = makeLeg(item.key, item.localized, item.oddsNum);
                    const inSlip = isLegInSlip(slipLegs, stripLeg.id);
                    return (
                      <div
                        key={item.key}
                        className="rounded-2xl bg-black/[0.035] dark:bg-white/[0.045] border border-black/[0.06] dark:border-white/[0.08] px-3 py-2.5 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <span className="block text-[11px] font-semibold text-[#515154] dark:text-[#A1A1AA] truncate">
                            {item.label}
                          </span>
                          <span className="font-mono-num tabular-nums text-sm font-extrabold text-[#1D1D1F] dark:text-white">
                            {item.val}
                          </span>
                        </div>
                        {onToggleSlipLeg && (
                          <button
                            type="button"
                            data-testid={`sheet-add-strip-${item.key}`}
                            onClick={() => onToggleSlipLeg(stripLeg)}
                            aria-pressed={inSlip}
                            title={inSlip ? ms.addedToSlip : ms.addToSlip}
                            aria-label={`${inSlip ? ms.addedToSlip : ms.addToSlip}: ${item.label}`}
                            className={`w-7 h-7 rounded-full inline-flex items-center justify-center transition-all cursor-pointer shrink-0 ${
                              inSlip
                                ? 'bg-[#30D158] text-[#050507]'
                                : 'bg-black/[0.06] dark:bg-white/[0.10] hover:bg-[#0A84FF] hover:text-white text-[#1D1D1F] dark:text-white'
                            }`}
                          >
                            {inSlip ? (
                              <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            ) : (
                              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Sofascore-style Team Streaks */}
              <section className="space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#6E6E73] dark:text-[#8E8E93]">
                  {ms.teamStreaksTitle}
                </h3>
                {analytics.teamStreaks.length === 0 ? (
                  <p className="text-xs text-[#86868B] py-4 text-center rounded-2xl bg-black/[0.025] dark:bg-white/[0.03]">
                    {ms.teamStreaksEmpty}
                  </p>
                ) : (
                  <div
                    data-testid="team-streaks-list"
                    className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] divide-y divide-black/[0.06] dark:divide-white/[0.06] overflow-hidden bg-white/60 dark:bg-white/[0.025]"
                  >
                    {analytics.teamStreaks.map((st) => (
                      <div
                        key={st.id}
                        data-testid="team-streak-row"
                        className="px-3.5 sm:px-4 py-3 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <MiniClubBadge
                            logoUrl={st.teamLogoUrl}
                            name={st.teamName}
                          />
                          <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                              {st.label[lang]}
                            </div>
                            <div className="text-[11px] text-[#86868B] truncate">
                              {st.teamName}
                            </div>
                          </div>
                        </div>

                        <span
                          className={`px-2.5 py-1 rounded-full border font-mono-num tabular-nums text-xs font-bold shrink-0 ${getRatioBadgeClasses(
                            st.tone
                          )}`}
                        >
                          {st.ratioText}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Sofascore-style H2H Streaks */}
              <section className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#6E6E73] dark:text-[#8E8E93]">
                    {ms.h2hStreaksTitle}
                  </h3>
                  {analytics.h2hRecentMatches.length > 0 && (
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {analytics.h2hRecentMatches.slice(0, 5).map((m) => (
                        <span
                          key={m.id}
                          title={`${m.homeTeam} ${m.homeScore}:${m.awayScore} ${m.awayTeam}`}
                          className="px-2 py-0.5 rounded-lg bg-black/[0.05] dark:bg-white/[0.07] font-mono-num tabular-nums text-[10px] font-bold text-[#515154] dark:text-[#D1D1D6]"
                        >
                          {m.homeScore}:{m.awayScore}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {analytics.h2hStreaks.length === 0 ? (
                  <p className="text-xs text-[#86868B] py-4 text-center rounded-2xl bg-black/[0.025] dark:bg-white/[0.03]">
                    {ms.h2hEmpty}
                  </p>
                ) : (
                  <div
                    data-testid="h2h-streaks-list"
                    className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] divide-y divide-black/[0.06] dark:divide-white/[0.06] overflow-hidden bg-white/60 dark:bg-white/[0.025]"
                  >
                    {analytics.h2hStreaks.map((st) => (
                      <div
                        key={st.id}
                        data-testid="h2h-streak-row"
                        className="px-3.5 sm:px-4 py-3 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {st.teamLogoUrl ? (
                            <MiniClubBadge
                              logoUrl={st.teamLogoUrl}
                              name={st.teamName || 'H2H'}
                            />
                          ) : (
                            <span className="w-6 h-6 rounded-full bg-[#0A84FF]/15 text-[#0A84FF] font-mono-num text-[9px] font-extrabold inline-flex items-center justify-center shrink-0">
                              H2H
                            </span>
                          )}
                          <span className="text-xs sm:text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                            {st.label[lang]}
                          </span>
                        </div>

                        <span
                          className={`px-2.5 py-1 rounded-full border font-mono-num tabular-nums text-xs font-bold shrink-0 ${getRatioBadgeClasses(
                            st.tone
                          )}`}
                        >
                          {st.ratioText}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Market Value Breakdown Table */}
              <section className="space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#6E6E73] dark:text-[#8E8E93]">
                  {ms.allMarketsTitle}
                </h3>
                <div className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] divide-y divide-black/[0.06] dark:divide-white/[0.06] overflow-hidden bg-white/60 dark:bg-white/[0.025]">
                  {analytics.markets.slice(0, 6).map((m) => {
                    const marketLeg = makeLeg(
                      `mkt-${m.id}`,
                      m.label,
                      m.odds,
                      m.hitRatePct
                    );
                    const inSlip = isLegInSlip(slipLegs, marketLeg.id);
                    return (
                      <div
                        key={m.id}
                        className="px-3.5 sm:px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                            {m.label[lang]}
                          </span>
                          {m.sampleText && (
                            <span className="font-mono-num tabular-nums text-[10px] text-[#86868B] shrink-0">
                              ({m.sampleText})
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 sm:gap-2.5 font-mono-num tabular-nums shrink-0">
                          <span className="text-[#515154] dark:text-[#A1A1AA]">
                            {m.hitRatePct}%
                          </span>
                          <span className="font-bold text-[#1D1D1F] dark:text-white">
                            @{m.odds.toFixed(2)}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                              m.edgePct > 0
                                ? 'bg-[#FFB340]/18 text-[#8A5200] dark:text-[#FFB340]'
                                : 'bg-black/[0.05] dark:bg-white/[0.07] text-[#86868B]'
                            }`}
                          >
                            {formatEdge(m.edgePct)}
                          </span>
                          {onToggleSlipLeg && (
                            <button
                              type="button"
                              data-testid="sheet-add-market-to-slip"
                              onClick={() => onToggleSlipLeg(marketLeg)}
                              aria-pressed={inSlip}
                              title={inSlip ? ms.addedToSlip : ms.addToSlip}
                              aria-label={`${inSlip ? ms.addedToSlip : ms.addToSlip}: ${m.label[lang]}`}
                              className={`w-7 h-7 rounded-full inline-flex items-center justify-center transition-all cursor-pointer shrink-0 ${
                                inSlip
                                  ? 'bg-[#30D158] text-[#050507]'
                                  : 'bg-black/[0.06] dark:bg-white/[0.09] hover:bg-[#0A84FF] hover:text-white text-[#1D1D1F] dark:text-white'
                              }`}
                            >
                              {inSlip ? (
                                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                              ) : (
                                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            </div>
          )}

          {/* TAB 2: PLAYERBETSY (PLAYER PROPS) */}
          {activeTab === 'props' && (
            <div data-testid="sheet-panel-props" className="space-y-4">
              <div>
                <h3 className="text-sm font-bold text-[#1D1D1F] dark:text-white">
                  {ms.playerPropsTitle}
                </h3>
                <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] mt-0.5">
                  {ms.playerPropsSubtitle}
                </p>
              </div>

              {analytics.playerProps.length === 0 ? (
                <div className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] p-8 text-center text-xs text-[#86868B]">
                  {isLoadingDeep ? ms.loadingDeep : ms.playerPropsEmpty}
                </div>
              ) : (
                <div data-testid="player-props-list" className="space-y-3">
                  {analytics.playerProps.map((prop) => {
                    const propLeg = makeLeg(
                      `prop-${prop.id}`,
                      prop.marketLabel,
                      prop.odds,
                      prop.hitRatePct
                    );
                    const inSlip = isLegInSlip(slipLegs, propLeg.id);
                    return (
                      <div
                        key={prop.id}
                        data-testid="player-prop-card"
                        className="rounded-2xl border border-black/[0.07] dark:border-white/[0.09] bg-white/70 dark:bg-white/[0.03] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <MiniClubBadge
                            logoUrl={prop.teamLogoUrl}
                            name={prop.teamName}
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-bold text-[#1D1D1F] dark:text-white">
                                {prop.marketLabel[lang]}
                              </span>
                              <span className="px-1.5 py-0.5 rounded-md bg-black/[0.05] dark:bg-white/[0.08] font-mono-num text-[10px] font-bold text-[#6E6E73] dark:text-[#A1A1AA]">
                                {prop.position}
                              </span>
                            </div>
                            <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] mt-1">
                              {prop.teamName} · {prop.statBasis[lang]}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 font-mono-num tabular-nums text-xs shrink-0 self-end sm:self-center">
                          <span className="px-2.5 py-1 rounded-full bg-black/[0.05] dark:bg-white/[0.07] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                            {t.stats.chanceShort} {prop.hitRatePct}%
                          </span>
                          <span className="px-2.5 py-1 rounded-full bg-black/[0.05] dark:bg-white/[0.07] font-bold text-[#1D1D1F] dark:text-white">
                            @{prop.odds.toFixed(2)}
                          </span>
                          <span
                            className={`px-2.5 py-1 rounded-full font-bold ${
                              prop.edgePct > 0
                                ? 'bg-[#FFB340]/20 text-[#8A5200] dark:text-[#FFB340] border border-[#FFB340]/35'
                                : 'bg-black/[0.05] dark:bg-white/[0.07] text-[#86868B]'
                            }`}
                          >
                            {formatEdge(prop.edgePct)}
                          </span>
                          {onToggleSlipLeg && (
                            <button
                              type="button"
                              data-testid="sheet-add-prop-to-slip"
                              onClick={() => onToggleSlipLeg(propLeg)}
                              aria-pressed={inSlip}
                              title={inSlip ? ms.addedToSlip : ms.addToSlip}
                              aria-label={`${inSlip ? ms.addedToSlip : ms.addToSlip}: ${prop.marketLabel[lang]}`}
                              className={`w-7 h-7 rounded-full inline-flex items-center justify-center transition-all cursor-pointer shrink-0 ${
                                inSlip
                                  ? 'bg-[#30D158] text-[#050507]'
                                  : 'bg-black/[0.06] dark:bg-white/[0.10] hover:bg-[#0A84FF] hover:text-white text-[#1D1D1F] dark:text-white'
                              }`}
                            >
                              {inSlip ? (
                                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                              ) : (
                                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: PORÓWNANIE (COMPARISON — prepared for Prompt AI-08) */}
          {activeTab === 'comparison' && (
            <div data-testid="sheet-panel-comparison" className="space-y-6">
              <div>
                <h3 className="text-sm font-bold text-[#1D1D1F] dark:text-white">
                  {ms.comparisonTitle}
                </h3>
                <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] mt-0.5">
                  {ms.comparisonSubtitle}
                </p>
              </div>

              {/* Tempo Summary Pills */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-2xl bg-black/[0.035] dark:bg-white/[0.045] border border-black/[0.06] dark:border-white/[0.08] p-3 text-center">
                  <div className="text-[10px] font-semibold text-[#86868B]">
                    {ms.metricAvgTotalGoals}
                  </div>
                  <div className="font-mono-num tabular-nums text-lg font-extrabold text-[#1D1D1F] dark:text-white mt-0.5">
                    {analytics.comparison.combinedAvgTotalGoals.toFixed(1)}
                  </div>
                </div>
                <div className="rounded-2xl bg-black/[0.035] dark:bg-white/[0.045] border border-black/[0.06] dark:border-white/[0.08] p-3 text-center">
                  <div className="text-[10px] font-semibold text-[#86868B]">
                    {ms.metricAvgCards}
                  </div>
                  <div className="font-mono-num tabular-nums text-lg font-extrabold text-[#1D1D1F] dark:text-white mt-0.5">
                    {analytics.comparison.avgCardsPerMatch.toFixed(1)}
                  </div>
                </div>
                <div className="rounded-2xl bg-black/[0.035] dark:bg-white/[0.045] border border-black/[0.06] dark:border-white/[0.08] p-3 text-center">
                  <div className="text-[10px] font-semibold text-[#86868B]">
                    {ms.metricAvgCorners}
                  </div>
                  <div className="font-mono-num tabular-nums text-lg font-extrabold text-[#1D1D1F] dark:text-white mt-0.5">
                    {analytics.comparison.avgCornersPerMatch.toFixed(1)}
                  </div>
                </div>
              </div>

              {/* Dual-Sided Apple Horizontal Comparison Bars (Home vs Away) */}
              <div className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white/60 dark:bg-white/[0.025] p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="inline-flex items-center gap-1.5 text-[#0A84FF] truncate">
                    <span className="w-2 h-2 rounded-full bg-[#0A84FF]" aria-hidden="true" />
                    <span>{home.name}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[#9A5B00] dark:text-[#FFB340] truncate">
                    <span>{away.name}</span>
                    <span className="w-2 h-2 rounded-full bg-[#FFB340]" aria-hidden="true" />
                  </span>
                </div>
                <DualComparisonBar
                  label={ms.metricFormPoints}
                  homeVal={homePointsSummary.points}
                  awayVal={awayPointsSummary.points}
                  suffix={` ${ms.formPtsUnit}`}
                  maxScale={15}
                />
                <DualComparisonBar
                  label={ms.metricGoalsFor}
                  homeVal={analytics.comparison.homeAvgGoalsFor}
                  awayVal={analytics.comparison.awayAvgGoalsFor}
                />
                <DualComparisonBar
                  label={ms.metricGoalsAgainst}
                  homeVal={analytics.comparison.homeAvgGoalsAgainst}
                  awayVal={analytics.comparison.awayAvgGoalsAgainst}
                  lowerIsBetter
                />
                <DualComparisonBar
                  label={ms.metricOver25}
                  homeVal={analytics.comparison.homeOver25Pct}
                  awayVal={analytics.comparison.awayOver25Pct}
                  suffix="%"
                  maxScale={100}
                />
                <DualComparisonBar
                  label={ms.metricBtts}
                  homeVal={analytics.comparison.homeBttsPct}
                  awayVal={analytics.comparison.awayBttsPct}
                  suffix="%"
                  maxScale={100}
                />
              </div>

              {/* Minimalist Mini SVG Form Trend Sparkline (Both Teams) */}
              <DualFormTrendSparkline
                homeName={home.shortName}
                awayName={away.shortName}
                homeForm={analytics.homeForm}
                awayForm={analytics.awayForm}
                title={ms.formTrendTitle}
                subtitle={ms.formTrendSubtitle}
                ptsUnit={ms.formPtsUnit}
              />

              {/* Optional On-Demand AI Action & Social Studio */}
              <div className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-black/[0.025] dark:bg-white/[0.03] p-4 space-y-3">
                {pick.aiAnalyzed ? (
                  <div className="space-y-1.5">
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#9A5B00] dark:text-[#FFB340]">
                      <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                      {t.stats.aiAnalyzedBadge}
                    </span>
                    <div className="text-sm font-bold text-[#1D1D1F] dark:text-white">
                      {pick.recommendedPick[lang]}
                    </div>
                    <p className="text-xs text-[#515154] dark:text-[#A1A1AA] leading-relaxed">
                      {pick.rationale[lang]}
                    </p>
                  </div>
                ) : (
                  <p className="text-xs text-[#6E6E73] dark:text-[#A1A1AA]">
                    {ms.comparisonReadyHint}
                  </p>
                )}

                {aiError && (
                  <div className="rounded-xl bg-[#FF375F]/10 border border-[#FF375F]/30 px-3 py-2 text-xs text-[#D70039] dark:text-[#FF375F] flex items-center gap-2">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{aiError}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={isAnalyzingAi}
                    onClick={() => onAnalyzeAi(pick)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#FFB340] hover:bg-[#f5a623] disabled:opacity-60 text-[#050507] text-xs font-bold transition-colors cursor-pointer"
                  >
                    {isAnalyzingAi ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Brain className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>
                      {isAnalyzingAi ? t.stats.aiAnalyzingBtn : t.stats.aiAnalyzeBtn}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenStudio({ type: 'pick', data: pick })}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0A84FF] hover:bg-[#0071E3] text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t.stats.studioBtn}</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Compliance Footer */}
        <div className="px-4 sm:px-7 py-3 border-t border-black/[0.07] dark:border-white/[0.08] bg-black/[0.02] dark:bg-white/[0.02] text-center shrink-0">
          <p className="font-mono-num text-[11px] text-[#86868B] dark:text-[#8E8E93]">
            {ms.complianceLine}
          </p>
        </div>
      </div>
    </div>
  );
}
