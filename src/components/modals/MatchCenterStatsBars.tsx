import { memo, useMemo } from 'react';
import type {
  Club,
  FormResult,
  Language,
  MatchComparisonMetrics,
  MatchLiveStatRow,
} from '../../types/portal';
import { computeFormPointsSummary } from '../../utils/analyticalTools';
import { ClubCrest } from '../ClubCrest';
import { Shimmer } from '../ui/Skeletons';

interface MatchCenterStatsBarsProps {
  lang: Language;
  liveStats: MatchLiveStatRow[];
  isLiveOrFinished: boolean;
  isLive: boolean;
  isLoadingLiveSummary: boolean;
  liveSummaryDone: boolean;
  home: Club;
  away: Club;
  homeLogoUrl?: string;
  awayLogoUrl?: string;
  homeColor: string;
  awayColor: string;
  comparison: MatchComparisonMetrics;
  homeForm: FormResult[];
  awayForm: FormResult[];
  labels: {
    metricAvgTotalGoals: string;
    metricAvgCards: string;
    metricAvgCorners: string;
    metricFormPoints: string;
    metricGoalsFor: string;
    metricGoalsAgainst: string;
    metricOver25: string;
    metricBtts: string;
    formPtsUnit: string;
  };
}

const STAT_PRIORITY_ORDER: Record<string, number> = {
  possession: 1,
  totalShots: 2,
  shotsOnTarget: 3,
  wonCorners: 4,
  foulsCommitted: 5,
  offsides: 6,
  expectedGoals: 7,
  saves: 8,
  yellowCards: 9,
  redCards: 10,
};

function OpposingStatBarRow({
  testId,
  label,
  homeDisplay,
  awayDisplay,
  homeVal,
  awayVal,
  homeWidth,
  awayWidth,
  homeLeads,
  awayLeads,
  homeColor,
  awayColor,
}: {
  testId: string;
  label: string;
  homeDisplay: string;
  awayDisplay: string;
  homeVal: number;
  awayVal: number;
  homeWidth: number;
  awayWidth: number;
  homeLeads: boolean;
  awayLeads: boolean;
  homeColor: string;
  awayColor: string;
}) {
  const isTied = homeVal === awayVal;

  return (
    <div data-testid={testId} className="space-y-1.5">
      <div className="grid grid-cols-[64px_1fr_64px] items-center gap-2 text-xs">
        <span
          className={`font-mono-num tabular-nums text-left ${
            homeLeads
              ? 'font-extrabold text-[#1D1D1F] dark:text-white'
              : 'font-semibold text-[#6E6E73] dark:text-[#94A3B8]'
          }`}
        >
          <span
            className="inline-flex items-center px-2 py-0.5 rounded-full"
            style={
              homeLeads
                ? {
                    backgroundColor: `${homeColor}1E`,
                    color: homeColor,
                  }
                : undefined
            }
          >
            {homeDisplay}
          </span>
        </span>

        <span className="text-[11px] font-semibold text-[#515154] dark:text-[#CBD5E1] text-center truncate">
          {label}
        </span>

        <span
          className={`font-mono-num tabular-nums text-right ${
            awayLeads
              ? 'font-extrabold text-[#1D1D1F] dark:text-white'
              : 'font-semibold text-[#6E6E73] dark:text-[#94A3B8]'
          }`}
        >
          <span
            className="inline-flex items-center px-2 py-0.5 rounded-full"
            style={
              awayLeads
                ? {
                    backgroundColor: `${awayColor}1E`,
                    color: awayColor,
                  }
                : undefined
            }
          >
            {awayDisplay}
          </span>
        </span>
      </div>

      {/* Dual Opposing Horizontal Progress Bars */}
      <div className="grid grid-cols-2 gap-1 items-center">
        <div className="h-2.5 rounded-l-full rounded-r-[4px] bg-black/[0.06] dark:bg-white/[0.08] overflow-hidden flex justify-end">
          <div
            className="h-full rounded-l-full rounded-r-[4px] transition-[width] duration-300"
            style={{
              width: `${homeWidth}%`,
              backgroundColor: homeColor,
              opacity: homeLeads || isTied ? 0.96 : 0.45,
            }}
          />
        </div>
        <div className="h-2.5 rounded-r-full rounded-l-[4px] bg-black/[0.06] dark:bg-white/[0.08] overflow-hidden flex justify-start">
          <div
            className="h-full rounded-r-full rounded-l-[4px] transition-[width] duration-300"
            style={{
              width: `${awayWidth}%`,
              backgroundColor: awayColor,
              opacity: awayLeads || isTied ? 0.96 : 0.45,
            }}
          />
        </div>
      </div>
    </div>
  );
}

export const MatchCenterStatsBars = memo(function MatchCenterStatsBars({
  lang,
  liveStats,
  isLiveOrFinished,
  isLive,
  isLoadingLiveSummary,
  liveSummaryDone,
  home,
  away,
  homeLogoUrl,
  awayLogoUrl,
  homeColor,
  awayColor,
  comparison,
  homeForm,
  awayForm,
  labels,
}: MatchCenterStatsBarsProps) {
  const orderedLiveStats = useMemo(
    () =>
      [...liveStats].sort(
        (a, b) =>
          (STAT_PRIORITY_ORDER[a.key] ?? 50) - (STAT_PRIORITY_ORDER[b.key] ?? 50)
      ),
    [liveStats]
  );

  const hasRealPreMatchSample =
    comparison.homeSampleSize > 0 && comparison.awaySampleSize > 0;
  const homePointsSummary = computeFormPointsSummary(homeForm);
  const awayPointsSummary = computeFormPointsSummary(awayForm);

  const renderTeamLegend = () => (
    <div className="flex items-center justify-between text-xs font-bold gap-2 pb-1">
      <span
        className="inline-flex items-center gap-1.5 min-w-0"
        style={{ color: homeColor }}
      >
        <ClubCrest club={home} logoUrl={homeLogoUrl} size="xs" />
        <span className="truncate">{home.name}</span>
      </span>
      <span
        className="inline-flex items-center gap-1.5 min-w-0 justify-end"
        style={{ color: awayColor }}
      >
        <span className="truncate text-right">{away.name}</span>
        <ClubCrest club={away} logoUrl={awayLogoUrl} size="xs" />
      </span>
    </div>
  );

  const buildPreMatchRow = (params: {
    key: string;
    label: string;
    homeVal: number;
    awayVal: number;
    suffix?: string;
    maxScale?: number;
    lowerIsBetter?: boolean;
  }) => {
    const ceiling = params.maxScale ?? Math.max(params.homeVal, params.awayVal, 0.1);
    const homeWidth =
      params.homeVal === 0
        ? 0
        : Math.max(8, Math.min(100, Math.round((params.homeVal / ceiling) * 100)));
    const awayWidth =
      params.awayVal === 0
        ? 0
        : Math.max(8, Math.min(100, Math.round((params.awayVal / ceiling) * 100)));
    const homeLeads = params.lowerIsBetter
      ? params.homeVal < params.awayVal
      : params.homeVal > params.awayVal;
    const awayLeads = params.lowerIsBetter
      ? params.awayVal < params.homeVal
      : params.awayVal > params.homeVal;

    return (
      <OpposingStatBarRow
        key={params.key}
        testId="h2h-comparison-row"
        label={params.label}
        homeDisplay={`${params.homeVal}${params.suffix ?? ''}`}
        awayDisplay={`${params.awayVal}${params.suffix ?? ''}`}
        homeVal={params.homeVal}
        awayVal={params.awayVal}
        homeWidth={homeWidth}
        awayWidth={awayWidth}
        homeLeads={homeLeads}
        awayLeads={awayLeads}
        homeColor={homeColor}
        awayColor={awayColor}
      />
    );
  };

  return (
    <div data-testid="sheet-panel-stats" className="space-y-5">
      {/* Real Live / Finished Match Stats (Opposing Dual Horizontal Progress Bars) */}
      {isLiveOrFinished && (
        <section
          data-testid="live-match-stats-section"
          className="rounded-2xl border border-black/[0.07] dark:border-white/[0.09] bg-white/80 dark:bg-white/[0.03] p-4 sm:p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#1D1D1F] dark:text-white flex items-center gap-2">
              <span>{lang === 'pl' ? 'Statystyki meczu' : 'Match Stats'}</span>
              {isLive && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FF375F]/15 text-[#FF375F] text-[10px] font-extrabold">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#FF375F] animate-pulse" />
                  LIVE
                </span>
              )}
            </h3>
            {isLive && (
              <span className="text-[10px] font-mono-num text-[#86868B]">
                {lang === 'pl' ? 'Auto-odświeżanie 30s' : 'Auto-refresh 30s'}
              </span>
            )}
          </div>

          {isLoadingLiveSummary && orderedLiveStats.length === 0 ? (
            <div className="space-y-3" aria-busy="true">
              <Shimmer className="h-6 w-full rounded-lg" />
              <Shimmer className="h-6 w-full rounded-lg" />
              <Shimmer className="h-6 w-full rounded-lg" />
              <Shimmer className="h-6 w-full rounded-lg" />
            </div>
          ) : orderedLiveStats.length > 0 ? (
            <div className="space-y-3.5">
              {renderTeamLegend()}
              {orderedLiveStats.map((row) => {
                const total = row.homeValue + row.awayValue;
                const ceiling = row.maxScale ?? Math.max(row.homeValue, row.awayValue, 1);
                const homeWidth =
                  row.key === 'possession' && total > 0
                    ? Math.max(6, Math.min(100, Math.round((row.homeValue / total) * 100)))
                    : row.homeValue === 0
                      ? 0
                      : Math.max(8, Math.min(100, Math.round((row.homeValue / ceiling) * 100)));
                const awayWidth =
                  row.key === 'possession' && total > 0
                    ? Math.max(6, Math.min(100, Math.round((row.awayValue / total) * 100)))
                    : row.awayValue === 0
                      ? 0
                      : Math.max(8, Math.min(100, Math.round((row.awayValue / ceiling) * 100)));
                const homeLeads = row.lowerIsBetter
                  ? row.homeValue < row.awayValue
                  : row.homeValue > row.awayValue;
                const awayLeads = row.lowerIsBetter
                  ? row.awayValue < row.homeValue
                  : row.awayValue > row.homeValue;

                return (
                  <OpposingStatBarRow
                    key={row.key}
                    testId={`live-stat-row-${row.key}`}
                    label={row.label[lang]}
                    homeDisplay={`${row.homeDisplay}${row.suffix ?? ''}`}
                    awayDisplay={`${row.awayDisplay}${row.suffix ?? ''}`}
                    homeVal={row.homeValue}
                    awayVal={row.awayValue}
                    homeWidth={homeWidth}
                    awayWidth={awayWidth}
                    homeLeads={homeLeads}
                    awayLeads={awayLeads}
                    homeColor={homeColor}
                    awayColor={awayColor}
                  />
                );
              })}
            </div>
          ) : (
            liveSummaryDone && (
              <p
                data-testid="live-stats-unavailable-note"
                className="text-xs text-[#6E6E73] dark:text-[#8E8E93] rounded-xl bg-black/[0.03] dark:bg-white/[0.035] px-3.5 py-2.5"
              >
                {lang === 'pl'
                  ? 'ESPN nie udostępnia jeszcze szczegółowych statystyk dla tego meczu.'
                  : 'ESPN has not published detailed match stats for this fixture yet.'}
              </p>
            )
          )}
        </section>
      )}

      {/* Real Pre-Match Season Averages (rendered ONLY when real ESPN game samples exist) */}
      {hasRealPreMatchSample && (
        <section className="space-y-4">
          {isLiveOrFinished && (
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#6E6E73] dark:text-[#8E8E93]">
              {lang === 'pl' ? 'Średnie przedmeczowe (ESPN)' : 'Pre-match Averages (ESPN)'}
            </h3>
          )}

          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-2xl bg-black/[0.035] dark:bg-white/[0.045] border border-black/[0.06] dark:border-white/[0.08] p-3 text-center">
              <div className="text-[10px] font-semibold text-[#6E6E73] dark:text-[#8E8E93]">
                {labels.metricAvgTotalGoals}
              </div>
              <div className="font-mono-num tabular-nums text-lg font-extrabold text-[#1D1D1F] dark:text-white mt-0.5">
                {comparison.combinedAvgTotalGoals.toFixed(1)}
              </div>
            </div>
            <div className="rounded-2xl bg-black/[0.035] dark:bg-white/[0.045] border border-black/[0.06] dark:border-white/[0.08] p-3 text-center">
              <div className="text-[10px] font-semibold text-[#6E6E73] dark:text-[#8E8E93]">
                {labels.metricAvgCards}
              </div>
              <div className="font-mono-num tabular-nums text-lg font-extrabold text-[#1D1D1F] dark:text-white mt-0.5">
                {comparison.avgCardsPerMatch.toFixed(1)}
              </div>
            </div>
            <div className="rounded-2xl bg-black/[0.035] dark:bg-white/[0.045] border border-black/[0.06] dark:border-white/[0.08] p-3 text-center">
              <div className="text-[10px] font-semibold text-[#6E6E73] dark:text-[#8E8E93]">
                {labels.metricAvgCorners}
              </div>
              <div className="font-mono-num tabular-nums text-lg font-extrabold text-[#1D1D1F] dark:text-white mt-0.5">
                {comparison.avgCornersPerMatch.toFixed(1)}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white/75 dark:bg-white/[0.025] p-4 sm:p-5 space-y-3.5">
            {renderTeamLegend()}
            {homeForm.length > 0 &&
              awayForm.length > 0 &&
              buildPreMatchRow({
                key: 'form-pts',
                label: labels.metricFormPoints,
                homeVal: homePointsSummary.points,
                awayVal: awayPointsSummary.points,
                suffix: ` ${labels.formPtsUnit}`,
                maxScale: 15,
              })}
            {buildPreMatchRow({
              key: 'goals-for',
              label: labels.metricGoalsFor,
              homeVal: comparison.homeAvgGoalsFor,
              awayVal: comparison.awayAvgGoalsFor,
            })}
            {buildPreMatchRow({
              key: 'goals-against',
              label: labels.metricGoalsAgainst,
              homeVal: comparison.homeAvgGoalsAgainst,
              awayVal: comparison.awayAvgGoalsAgainst,
              lowerIsBetter: true,
            })}
            {buildPreMatchRow({
              key: 'over25',
              label: labels.metricOver25,
              homeVal: comparison.homeOver25Pct,
              awayVal: comparison.awayOver25Pct,
              suffix: '%',
              maxScale: 100,
            })}
            {buildPreMatchRow({
              key: 'btts',
              label: labels.metricBtts,
              homeVal: comparison.homeBttsPct,
              awayVal: comparison.awayBttsPct,
              suffix: '%',
              maxScale: 100,
            })}
          </div>
        </section>
      )}
    </div>
  );
});
