import { Sparkles, Star, TrendingUp } from 'lucide-react';
import type { FormResult, Language, MatchPick, StudioItem } from '../types/portal';
import { CLUBS_BY_ID, LEAGUES_BY_ID } from '../data/mockData';
import { TRANSLATIONS } from '../data/translations';
import { ClubCrest } from './ClubCrest';

interface StatsPicksViewProps {
  lang: Language;
  picks: MatchPick[];
  onOpenStudio: (item: StudioItem) => void;
}

function FormDots({
  form,
  letters,
}: {
  form: FormResult[];
  letters: { W: string; D: string; L: string };
}) {
  return (
    <div className="inline-flex items-center gap-1">
      {form.map((res, idx) => {
        const style =
          res === 'W'
            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
            : res === 'D'
            ? 'bg-slate-500/20 text-slate-300 border-slate-500/40'
            : 'bg-[#FF3B30]/20 text-[#FF6B63] border-[#FF3B30]/40';
        return (
          <span
            key={idx}
            className={`w-5 h-5 rounded-md border font-mono-num text-[10px] font-bold inline-flex items-center justify-center ${style}`}
          >
            {letters[res]}
          </span>
        );
      })}
    </div>
  );
}

function ConfidenceStars({ rating }: { rating: number }) {
  return (
    <div
      className="inline-flex items-center gap-0.5"
      aria-label={`${rating} / 5`}
    >
      {Array.from({ length: 5 }, (_, idx) => (
        <Star
          key={idx}
          className={`w-3.5 h-3.5 ${
            idx < rating
              ? 'text-[#C6FF00] fill-[#C6FF00]'
              : 'text-slate-600'
          }`}
          aria-hidden="true"
        />
      ))}
      <span className="font-mono-num text-[11px] font-bold text-[#C6FF00] ml-1.5">
        {rating}/5
      </span>
    </div>
  );
}

export function StatsPicksView({
  lang,
  picks,
  onOpenStudio,
}: StatsPicksViewProps) {
  const t = TRANSLATIONS[lang];
  const topThree = picks.filter((p) => p.isTopPick).slice(0, 3);

  return (
    <div className="space-y-12">
      {/* TOP SPOTLIGHT: 3 TYPY DNIA AI */}
      <section aria-label={t.stats.spotlightTitle} className="space-y-5">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-display font-extrabold uppercase tracking-wider text-[#C6FF00]">
            <TrendingUp className="w-4 h-4" aria-hidden="true" />
            <span>AI DATA ENGINE</span>
          </div>
          <h1 className="font-display font-extrabold uppercase text-3xl sm:text-4xl tracking-tight text-white">
            {t.stats.spotlightTitle}
          </h1>
          <p className="text-sm sm:text-base text-slate-400 max-w-2xl">
            {t.stats.spotlightSubtitle}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {topThree.map((pick, idx) => {
            const home = CLUBS_BY_ID[pick.homeClubId];
            const away = CLUBS_BY_ID[pick.awayClubId];
            const league = LEAGUES_BY_ID[pick.leagueId];

            return (
              <article
                key={pick.id}
                className="relative rounded-2xl bg-[#111520] border border-[#C6FF00]/35 hover:border-[#C6FF00]/65 p-5 flex flex-col justify-between gap-4 overflow-hidden transition-all duration-200 hover:-translate-y-1 shadow-[0_0_32px_-16px_rgba(198,255,0,0.4)]"
              >
                <div
                  className="pointer-events-none absolute -top-16 -right-16 w-44 h-44 rounded-full opacity-20"
                  style={{
                    background: 'radial-gradient(circle, #C6FF00 0%, transparent 70%)',
                  }}
                  aria-hidden="true"
                />

                <div className="relative space-y-4">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono-num font-bold text-[#C6FF00]">
                      #0{idx + 1} · {league?.name[lang]}
                    </span>
                    <span className="font-mono-num text-slate-400">
                      {pick.kickoff[lang]}
                    </span>
                  </div>

                  {/* Teams */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {home && <ClubCrest club={home} size="sm" />}
                      <span className="font-display font-extrabold uppercase text-lg text-white truncate">
                        {home?.name}
                      </span>
                    </div>
                    <span className="font-mono-num text-xs text-slate-500 font-bold shrink-0">
                      VS
                    </span>
                    <div className="flex items-center justify-end gap-2 min-w-0">
                      <span className="font-display font-extrabold uppercase text-lg text-white truncate">
                        {away?.name}
                      </span>
                      {away && <ClubCrest club={away} size="sm" />}
                    </div>
                  </div>

                  {/* Highlighted Recommended Pick */}
                  <div className="p-3.5 rounded-xl bg-[#07090E]/90 border border-[#C6FF00]/35 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-400">
                        {t.stats.recommendedPick}
                      </span>
                      <ConfidenceStars rating={pick.confidence} />
                    </div>
                    <div className="text-sm font-bold text-[#C6FF00]">
                      {pick.recommendedPick[lang]}
                    </div>
                  </div>

                  <p className="text-xs text-slate-300 leading-relaxed">
                    {pick.rationale[lang]}
                  </p>
                </div>

                <div className="relative flex items-center justify-between gap-2 pt-3 border-t border-white/[0.08]">
                  <span className="font-mono-num text-xs text-[#00E5FF]">
                    {pick.keyStats[lang][0]}
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenStudio({ type: 'pick', data: pick })}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#C6FF00] hover:bg-[#d6ff3d] text-[#07090E] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t.home.studioBtn}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* DETAILED MATCH ANALYTICS CARDS */}
      <section aria-label={t.stats.allMatchesTitle} className="space-y-6">
        <div className="space-y-1 pb-4 border-b border-white/10">
          <h2 className="font-display font-extrabold uppercase text-2xl sm:text-3xl tracking-tight text-white">
            {t.stats.allMatchesTitle}
          </h2>
          <p className="text-sm text-slate-400">{t.stats.allMatchesSubtitle}</p>
        </div>

        <div data-testid="match-analytics-list" className="space-y-5">
          {picks.map((pick) => {
            const home = CLUBS_BY_ID[pick.homeClubId];
            const away = CLUBS_BY_ID[pick.awayClubId];
            const league = LEAGUES_BY_ID[pick.leagueId];

            return (
              <article
                key={pick.id}
                className="rounded-2xl bg-[#111520] border border-white/10 hover:border-white/20 p-5 sm:p-6 space-y-6 transition-all"
              >
                {/* Match Top Meta */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-white/[0.07]">
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <span className="text-[#00E5FF]">{league?.name[lang]}</span>
                    <span className="text-slate-600" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono-num text-slate-300">
                      {pick.kickoff[lang]}
                    </span>
                  </div>

                  {/* Key Stat Indicators */}
                  <div className="flex flex-wrap items-center gap-2 text-xs font-mono-num text-slate-300">
                    {pick.keyStats[lang].map((stat, i) => (
                      <span
                        key={stat}
                        className="inline-flex items-center gap-1.5"
                      >
                        {i > 0 && (
                          <span className="text-slate-600" aria-hidden="true">
                            /
                          </span>
                        )}
                        <span className="text-[#00E5FF]">{stat}</span>
                      </span>
                    ))}
                  </div>
                </div>

                {/* Matchup Header + Last 5 Form */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
                  {/* Home Team */}
                  <div className="md:col-span-5 flex items-center justify-between md:justify-start gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {home && <ClubCrest club={home} size="lg" />}
                      <div className="min-w-0">
                        <h3 className="font-display font-extrabold uppercase text-2xl leading-none text-white truncate">
                          {home?.name}
                        </h3>
                        <div className="mt-2 flex items-center gap-2">
                          <span className="text-[11px] text-slate-400">
                            {t.stats.last5Form}
                          </span>
                          <FormDots
                            form={pick.homeForm}
                            letters={t.stats.formLetters}
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* VS & Odds Center */}
                  <div className="md:col-span-2 flex flex-col items-center justify-center">
                    <span className="font-display font-extrabold text-xl text-slate-500">
                      VS
                    </span>
                  </div>

                  {/* Away Team */}
                  <div className="md:col-span-5 flex items-center justify-between md:justify-end gap-3">
                    <div className="flex items-center gap-3 md:flex-row-reverse min-w-0">
                      {away && <ClubCrest club={away} size="lg" />}
                      <div className="min-w-0 md:text-right">
                        <h3 className="font-display font-extrabold uppercase text-2xl leading-none text-white truncate">
                          {away?.name}
                        </h3>
                        <div className="mt-2 flex items-center md:justify-end gap-2">
                          <FormDots
                            form={pick.awayForm}
                            letters={t.stats.formLetters}
                          />
                          <span className="text-[11px] text-slate-400">
                            {t.stats.last5Form}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Probability Bar + Mock Odds */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
                  <div className="lg:col-span-7 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400 font-medium">
                        {t.stats.winProbabilities}
                      </span>
                      <div className="flex items-center gap-3 font-mono-num text-xs font-bold">
                        <span className="text-[#C6FF00]">
                          {t.stats.homeShort} {pick.probabilities.home}%
                        </span>
                        <span className="text-slate-300">
                          X {pick.probabilities.draw}%
                        </span>
                        <span className="text-[#00E5FF]">
                          {t.stats.awayShort} {pick.probabilities.away}%
                        </span>
                      </div>
                    </div>

                    {/* 3-segment Probability Bar */}
                    <div className="h-3 w-full rounded-full overflow-hidden flex bg-[#07090E] gap-0.5">
                      <div
                        className="h-full bg-[#C6FF00]"
                        style={{ width: `${pick.probabilities.home}%` }}
                        title={`${t.stats.homeShort}: ${pick.probabilities.home}%`}
                      />
                      <div
                        className="h-full bg-slate-500"
                        style={{ width: `${pick.probabilities.draw}%` }}
                        title={`${t.stats.drawShort}: ${pick.probabilities.draw}%`}
                      />
                      <div
                        className="h-full bg-[#00E5FF]"
                        style={{ width: `${pick.probabilities.away}%` }}
                        title={`${t.stats.awayShort}: ${pick.probabilities.away}%`}
                      />
                    </div>
                  </div>

                  {/* Mock Odds Strip */}
                  <div className="lg:col-span-5 grid grid-cols-4 gap-2">
                    {[
                      { label: '1', val: pick.odds.home },
                      { label: 'X', val: pick.odds.draw },
                      { label: '2', val: pick.odds.away },
                      { label: t.stats.over25Label, val: pick.odds.over25 },
                    ].map((odd) => (
                      <div
                        key={odd.label}
                        className="px-2.5 py-2 rounded-xl bg-[#07090E] border border-white/10 text-center"
                      >
                        <div className="text-[10px] font-semibold text-slate-400 uppercase">
                          {odd.label}
                        </div>
                        <div className="font-mono-num text-sm font-bold text-white mt-0.5">
                          {odd.val}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Highlighted Neon-Bordered Recommendation Box */}
                <div className="rounded-xl bg-[#C6FF00]/[0.06] border border-[#C6FF00]/40 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1.5 max-w-3xl">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="text-xs font-display font-extrabold uppercase tracking-wider text-[#C6FF00]">
                        {t.stats.recommendedPick}
                      </span>
                      <ConfidenceStars rating={pick.confidence} />
                    </div>
                    <div className="text-base sm:text-lg font-bold text-white">
                      {pick.recommendedPick[lang]}
                    </div>
                    <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                      {pick.rationale[lang]}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenStudio({ type: 'pick', data: pick })}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#C6FF00] hover:bg-[#d6ff3d] text-[#07090E] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                  >
                    <Sparkles className="w-4 h-4" aria-hidden="true" />
                    <span>{t.stats.studioBtn}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Compliance Footer Banner */}
      <div className="rounded-xl bg-[#111520]/70 border border-white/10 px-4 py-3 text-center">
        <p className="font-mono-num text-xs text-slate-400">
          {t.stats.disclaimer}
        </p>
      </div>
    </div>
  );
}
