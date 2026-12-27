import { memo } from 'react';
import type { Club, FormResult, H2HRecentMatch, Language } from '../../types/portal';
import { computeFormPointsSummary } from '../../utils/analyticalTools';
import { ClubCrest } from '../ClubCrest';

interface MatchCenterOverviewStripProps {
  lang: Language;
  home: Club;
  away: Club;
  homeLogoUrl?: string;
  awayLogoUrl?: string;
  homeColor: string;
  awayColor: string;
  homeForm: FormResult[];
  awayForm: FormResult[];
  h2hRecentMatches: H2HRecentMatch[];
}

function getFormPillMeta(
  res: FormResult,
  lang: Language
): { letter: string; label: string; classes: string } {
  if (res === 'W') {
    return {
      letter: 'W',
      label: lang === 'pl' ? 'Wygrana' : 'Win',
      classes:
        'bg-emerald-500/18 text-emerald-700 dark:text-emerald-300 border-emerald-500/40',
    };
  }
  if (res === 'D') {
    return {
      letter: lang === 'pl' ? 'R' : 'D',
      label: lang === 'pl' ? 'Remis' : 'Draw',
      classes:
        'bg-amber-500/18 text-amber-700 dark:text-amber-300 border-amber-500/40',
    };
  }
  return {
    letter: lang === 'pl' ? 'P' : 'L',
    label: lang === 'pl' ? 'Porażka' : 'Loss',
    classes:
      'bg-rose-500/18 text-rose-700 dark:text-rose-300 border-rose-500/40',
  };
}

function normalizeTeamToken(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function namesRoughlyMatch(a: string, b: string): boolean {
  const na = normalizeTeamToken(a);
  const nb = normalizeTeamToken(b);
  if (!na || !nb) return false;
  if (na === nb || na.includes(nb) || nb.includes(na)) return true;
  const aLast = na.split(' ').pop() ?? '';
  const bLast = nb.split(' ').pop() ?? '';
  return aLast.length >= 4 && aLast === bLast;
}

function formatH2HShortDate(dateRaw?: string): string | null {
  if (!dateRaw) return null;
  const parsed = Date.parse(dateRaw);
  if (Number.isNaN(parsed)) return null;
  const d = new Date(parsed);
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const yy = String(d.getUTCFullYear()).slice(-2);
  return `${mm}/${yy}`;
}

export const MatchCenterOverviewStrip = memo(function MatchCenterOverviewStrip({
  lang,
  home,
  away,
  homeLogoUrl,
  awayLogoUrl,
  homeColor,
  awayColor,
  homeForm,
  awayForm,
  h2hRecentMatches,
}: MatchCenterOverviewStripProps) {
  const hasHomeForm = homeForm.length > 0;
  const hasAwayForm = awayForm.length > 0;
  const hasAnyForm = hasHomeForm || hasAwayForm;
  const recentH2H = h2hRecentMatches.slice(0, 5);
  const hasH2H = recentH2H.length > 0;

  if (!hasAnyForm && !hasH2H) {
    return null;
  }

  const homePoints = computeFormPointsSummary(homeForm);
  const awayPoints = computeFormPointsSummary(awayForm);

  let h2hHomeWins = 0;
  let h2hDraws = 0;
  let h2hAwayWins = 0;
  for (const m of recentH2H) {
    if (m.homeScore === m.awayScore) {
      h2hDraws += 1;
      continue;
    }
    const homeWasHome = namesRoughlyMatch(m.homeTeam, home.name);
    const homeWasAway = !homeWasHome && namesRoughlyMatch(m.awayTeam, home.name);
    if (homeWasHome) {
      if (m.homeScore > m.awayScore) h2hHomeWins += 1;
      else h2hAwayWins += 1;
    } else if (homeWasAway) {
      if (m.awayScore > m.homeScore) h2hHomeWins += 1;
      else h2hAwayWins += 1;
    }
  }
  const hasH2HTally = h2hHomeWins + h2hDraws + h2hAwayWins === recentH2H.length && recentH2H.length > 0;

  return (
    <section
      data-testid="match-overview-form-h2h-strip"
      className="rounded-2xl border border-black/[0.07] dark:border-white/[0.09] bg-white/80 dark:bg-white/[0.03] p-3.5 sm:p-4 space-y-3.5"
    >
      {/* Real Recent Form Strip (W / R / P in emerald / amber / rose pills) */}
      {hasAnyForm && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#6E6E73] dark:text-[#94A3B8]">
              {lang === 'pl' ? 'Ostatnia forma (ost. 5 meczów)' : 'Recent Form (Last 5)'}
            </h3>
            <span className="text-[10px] font-mono-num text-[#86868B] dark:text-[#8E8E93]">
              {lang === 'pl' ? 'W = wygrana · R = remis · P = porażka' : 'W = Win · D = Draw · L = Loss'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {hasHomeForm && (
              <div
                data-testid="overview-home-form"
                className="flex items-center justify-between gap-2.5 rounded-xl bg-black/[0.03] dark:bg-white/[0.035] border border-black/[0.05] dark:border-white/[0.07] px-3 py-2.5"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <ClubCrest club={home} logoUrl={homeLogoUrl} size="xs" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#1D1D1F] dark:text-white truncate">
                      {home.shortName}
                    </div>
                    <div className="text-[10.5px] font-mono-num tabular-nums text-[#6E6E73] dark:text-[#94A3B8]">
                      {homePoints.points}/{homePoints.maxPoints} {lang === 'pl' ? 'pkt' : 'pts'}
                    </div>
                  </div>
                </div>
                <div
                  className="inline-flex items-center gap-1 shrink-0"
                  aria-label={`${home.name}: ${homeForm.join(', ')}`}
                >
                  {homeForm.map((res, idx) => {
                    const pill = getFormPillMeta(res, lang);
                    return (
                      <span
                        key={`home-form-${idx}`}
                        title={pill.label}
                        className={`w-6 h-6 rounded-full border font-mono-num text-[10.5px] font-extrabold inline-flex items-center justify-center shrink-0 ${pill.classes}`}
                      >
                        {pill.letter}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            {hasAwayForm && (
              <div
                data-testid="overview-away-form"
                className="flex items-center justify-between gap-2.5 rounded-xl bg-black/[0.03] dark:bg-white/[0.035] border border-black/[0.05] dark:border-white/[0.07] px-3 py-2.5"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <ClubCrest club={away} logoUrl={awayLogoUrl} size="xs" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#1D1D1F] dark:text-white truncate">
                      {away.shortName}
                    </div>
                    <div className="text-[10.5px] font-mono-num tabular-nums text-[#6E6E73] dark:text-[#94A3B8]">
                      {awayPoints.points}/{awayPoints.maxPoints} {lang === 'pl' ? 'pkt' : 'pts'}
                    </div>
                  </div>
                </div>
                <div
                  className="inline-flex items-center gap-1 shrink-0"
                  aria-label={`${away.name}: ${awayForm.join(', ')}`}
                >
                  {awayForm.map((res, idx) => {
                    const pill = getFormPillMeta(res, lang);
                    return (
                      <span
                        key={`away-form-${idx}`}
                        title={pill.label}
                        className={`w-6 h-6 rounded-full border font-mono-num text-[10.5px] font-extrabold inline-flex items-center justify-center shrink-0 ${pill.classes}`}
                      >
                        {pill.letter}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Recent H2H Strip (strictly from real ESPN H2H payload) */}
      {hasH2H && (
        <div
          data-testid="overview-h2h-strip"
          className={`space-y-2 ${
            hasAnyForm ? 'pt-3 border-t border-black/[0.06] dark:border-white/[0.07]' : ''
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#6E6E73] dark:text-[#94A3B8]">
              {lang === 'pl' ? 'Ostatnie mecze H2H' : 'Recent H2H'}
            </h3>
            {hasH2HTally && (
              <div className="inline-flex items-center gap-1.5 text-[10.5px] font-mono-num tabular-nums font-bold">
                <span style={{ color: homeColor }}>
                  {home.shortName} {h2hHomeWins}
                </span>
                <span className="text-[#86868B]">·</span>
                <span className="text-amber-600 dark:text-amber-400">
                  {lang === 'pl' ? 'R' : 'D'} {h2hDraws}
                </span>
                <span className="text-[#86868B]">·</span>
                <span style={{ color: awayColor }}>
                  {away.shortName} {h2hAwayWins}
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
            {recentH2H.map((m) => {
              const shortDate = formatH2HShortDate(m.date);
              return (
                <div
                  key={m.id}
                  title={`${m.homeTeam} ${m.homeScore}:${m.awayScore} ${m.awayTeam}`}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-black/[0.04] dark:bg-white/[0.05] border border-black/[0.06] dark:border-white/[0.08] shrink-0 text-[11px]"
                >
                  <span className="font-mono-num tabular-nums font-extrabold text-[#1D1D1F] dark:text-white">
                    {m.homeScore}:{m.awayScore}
                  </span>
                  {shortDate && (
                    <span className="font-mono-num tabular-nums text-[10px] text-[#6E6E73] dark:text-[#94A3B8]">
                      {shortDate}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
});
