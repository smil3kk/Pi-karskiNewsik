import {
  ArrowRight,
  BookOpen,
  ChevronRight,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import type {
  Language,
  LeagueId,
  MatchPick,
  NewsArticle,
  StudioItem,
  TransferRumor,
} from '../types/portal';
import { CLUBS_BY_ID, LEAGUES, LEAGUES_BY_ID } from '../data/mockData';
import { TRANSLATIONS } from '../data/translations';
import { filterNewsArticles, getReliabilityTone } from '../utils/portalLogic';
import { resolveTransferClubDisplay } from '../utils/transferMapper';
import { ClubCrest } from './ClubCrest';
import { MediaFrame } from './MediaFrame';
import { HeroBentoSkeleton, NewsGridSkeleton } from './ui/Skeletons';

interface HomeViewProps {
  lang: Language;
  articles: NewsArticle[];
  spotlightTransfer: TransferRumor;
  pickOfDay: MatchPick;
  isLoading?: boolean;
  selectedLeague: LeagueId;
  onSelectLeague: (league: LeagueId) => void;
  myClubsOnly: boolean;
  onToggleMyClubsOnly: () => void;
  followedClubIds: string[];
  trackedKeywords: string[];
  onOpenArticle: (article: NewsArticle) => void;
  onOpenStudio: (item: StudioItem) => void;
  onNavigateTab: (tab: 'transfers' | 'stats') => void;
}

function renderHighlightedTitle(title: string, highlight: string) {
  if (!highlight) return title;
  const idx = title.toUpperCase().indexOf(highlight.toUpperCase());
  if (idx === -1) return title;
  const before = title.slice(0, idx);
  const match = title.slice(idx, idx + highlight.length);
  const after = title.slice(idx + highlight.length);
  return (
    <>
      {before}
      <span className="text-[#C6FF00]">{match}</span>
      {after}
    </>
  );
}

export function HomeView({
  lang,
  articles,
  spotlightTransfer,
  pickOfDay,
  isLoading = false,
  selectedLeague,
  onSelectLeague,
  myClubsOnly,
  onToggleMyClubsOnly,
  followedClubIds,
  trackedKeywords,
  onOpenArticle,
  onOpenStudio,
  onNavigateTab,
}: HomeViewProps) {
  const t = TRANSLATIONS[lang];

  if (isLoading) {
    return (
      <div className="space-y-10">
        <HeroBentoSkeleton />
        <NewsGridSkeleton count={6} />
      </div>
    );
  }

  const heroStory = articles.find((a) => a.isHero) ?? articles[0];
  const gridCandidates = articles.filter((a) => a.id !== heroStory.id);
  const filteredArticles = filterNewsArticles(
    gridCandidates,
    selectedLeague,
    myClubsOnly,
    followedClubIds,
    trackedKeywords
  );

  const heroLeague = LEAGUES_BY_ID[heroStory.leagueId];
  const heroPrimaryClub = CLUBS_BY_ID[heroStory.clubIds[0]];

  const trFrom = resolveTransferClubDisplay(
    spotlightTransfer.fromClubId,
    spotlightTransfer.fromClub,
    CLUBS_BY_ID,
    lang
  );
  const trTo = resolveTransferClubDisplay(
    spotlightTransfer.toClubId,
    spotlightTransfer.toClub,
    CLUBS_BY_ID,
    lang
  );
  const trTone = getReliabilityTone(spotlightTransfer.reliability);

  const pickHome = resolveTransferClubDisplay(
    pickOfDay.homeClubId,
    pickOfDay.homeTeamName,
    CLUBS_BY_ID,
    lang
  );
  const pickAway = resolveTransferClubDisplay(
    pickOfDay.awayClubId,
    pickOfDay.awayTeamName,
    CLUBS_BY_ID,
    lang
  );

  const leagueFilters: { id: LeagueId; label: string }[] = [
    { id: 'all', label: t.home.allLeagues },
    ...LEAGUES.map((l) => ({ id: l.id as LeagueId, label: l.name[lang] })),
  ];

  return (
    <div className="space-y-10">
      {/* HERO BENTO GRID (3-card asymmetric layout) */}
      <section aria-label={t.home.storyOfDay} className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left 2/3: Main Story of the Day */}
        <article className="lg:col-span-8 relative rounded-2xl overflow-hidden border border-white/10 bg-[#111520] min-h-[430px] sm:min-h-[490px] lg:min-h-[520px] flex flex-col justify-end group card-featured-glow">
          <MediaFrame
            src={heroStory.imageUrl}
            alt={heroStory.imageAlt[lang]}
            leagueLabel={heroLeague?.name[lang]}
            club={heroPrimaryClub}
            priority
            fill
            imgClassName="transition-transform duration-500 ease-out group-hover:scale-[1.03]"
          />
          <div
            className="absolute inset-0 bg-gradient-to-t from-[#07090E] via-[#07090E]/72 to-[#07090E]/15"
            aria-hidden="true"
          />

          <div className="relative z-10 p-6 sm:p-8 flex flex-col gap-4 max-w-3xl">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs font-semibold">
              <span className="px-2.5 py-1 rounded bg-[#C6FF00] text-[#07090E] font-display font-extrabold tracking-wider uppercase">
                {t.home.storyOfDay}
              </span>
              <span className="px-2.5 py-1 rounded bg-[#07090E]/80 backdrop-blur-md border border-white/15 text-slate-200">
                {heroLeague?.name[lang]}
              </span>
              {heroPrimaryClub && (
                <span className="text-slate-200">{heroPrimaryClub.name}</span>
              )}
              <span className="font-mono-num text-slate-400">
                {heroStory.publishedAgo[lang]}
              </span>
            </div>

            <h1 className="font-display font-extrabold uppercase text-3xl sm:text-4xl lg:text-[48px] leading-[0.96] tracking-tight text-white text-balance">
              {renderHighlightedTitle(
                heroStory.title[lang],
                heroStory.highlightWord[lang]
              )}
            </h1>

            <p className="text-sm sm:text-base text-slate-200/90 leading-relaxed line-clamp-2 max-w-2xl">
              {heroStory.teaser[lang]}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onOpenArticle(heroStory)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#C6FF00] hover:bg-[#d6ff3d] active:scale-[0.98] text-[#07090E] text-sm font-bold transition-all duration-150 cursor-pointer whitespace-nowrap shadow-[0_0_24px_-8px_rgba(198,255,0,0.75)]"
              >
                <BookOpen className="w-4 h-4" aria-hidden="true" />
                <span>{t.home.readBtn}</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenStudio({ type: 'news', data: heroStory })}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white/10 hover:bg-white/15 active:scale-[0.98] backdrop-blur-md border border-white/15 hover:border-[#C6FF00]/50 text-white text-sm font-semibold transition-all duration-150 cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4 text-[#C6FF00]" aria-hidden="true" />
                <span>{t.home.studioBtn}</span>
              </button>
            </div>
          </div>
        </article>

        {/* Right 1/3 Column: Hottest Transfer + Featured AI Pick */}
        <div className="lg:col-span-4 flex flex-col gap-5">
          {/* Right Top: Hottest Transfer Card */}
          <article className="flex-1 rounded-2xl bg-[#111520] border border-white/10 p-5 flex flex-col justify-between gap-4 card-interactive">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-display font-bold uppercase tracking-wider text-xs text-[#FF3B30]">
                  {t.home.hottestTransfer}
                </span>
                <span className="px-2 py-0.5 rounded bg-[#C6FF00]/15 text-[#C6FF00] font-display font-extrabold text-[11px] tracking-wider uppercase">
                  {spotlightTransfer.status === 'confirmed'
                    ? t.transfers.statusConfirmed
                    : t.transfers.statusRumor}
                </span>
              </div>

              <div className="flex items-baseline justify-between gap-2">
                <div>
                  <h2 className="font-display font-extrabold uppercase text-2xl leading-none text-white">
                    {spotlightTransfer.playerName}
                  </h2>
                  <p className="text-xs text-slate-400 mt-1">
                    {spotlightTransfer.position}
                    {typeof spotlightTransfer.age === 'number'
                      ? ` · ${spotlightTransfer.age} ${t.transfers.ageYears}`
                      : ''}{' '}
                    · {spotlightTransfer.sourceName}
                  </p>
                </div>
                <span className="font-mono-num text-sm font-bold text-[#C6FF00] shrink-0">
                  {spotlightTransfer.fee[lang]}
                </span>
              </div>

              {/* FROM CLUB -> TO CLUB visual strip */}
              <div className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-[#07090E]/80 border border-white/[0.08]">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  {trFrom && <ClubCrest club={trFrom} size="sm" />}
                  <span className="text-xs font-semibold text-slate-300 truncate">
                    {trFrom?.name}
                  </span>
                </div>
                <div className="flex items-center gap-1 text-[#C6FF00] shrink-0">
                  <span className="w-3.5 h-px bg-[#C6FF00]/50" aria-hidden="true" />
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="flex items-center justify-end gap-2 min-w-0 flex-1">
                  <span className="text-xs font-bold text-white truncate text-right">
                    {trTo?.name}
                  </span>
                  {trTo && <ClubCrest club={trTo} size="sm" />}
                </div>
              </div>

              {/* Reliability score bar */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">{t.home.reliabilityLabel}</span>
                  <span className="font-mono-num font-bold text-[#C6FF00]">
                    {spotlightTransfer.reliability}/10
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      trTone === 'high'
                        ? 'bg-[#C6FF00]'
                        : trTone === 'medium'
                        ? 'bg-amber-400'
                        : 'bg-slate-400'
                    }`}
                    style={{ width: `${spotlightTransfer.reliability * 10}%` }}
                  />
                </div>
                <p className="text-xs text-slate-400 leading-snug line-clamp-2 pt-0.5">
                  {spotlightTransfer.sourceNote[lang]}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.07]">
              <button
                type="button"
                onClick={() => onNavigateTab('transfers')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-300 hover:text-white transition-colors cursor-pointer"
              >
                <span>{t.home.viewAllTransfers}</span>
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() =>
                  onOpenStudio({ type: 'transfer', data: spotlightTransfer })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-xs font-semibold text-[#C6FF00] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.home.studioBtn}</span>
              </button>
            </div>
          </article>

          {/* Right Bottom: Featured AI Pick of the Day */}
          <article className="flex-1 rounded-2xl bg-[#111520] border border-[#C6FF00]/40 shadow-[0_0_32px_-14px_rgba(198,255,0,0.45)] p-5 flex flex-col justify-between gap-4 card-featured-glow relative overflow-hidden">
            <div
              className="pointer-events-none absolute -top-16 -right-16 w-40 h-40 rounded-full opacity-20"
              style={{
                background: 'radial-gradient(circle, #C6FF00 0%, transparent 70%)',
              }}
              aria-hidden="true"
            />
            <div className="relative space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-display font-extrabold uppercase tracking-wider text-xs text-[#C6FF00]">
                  <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
                  {t.home.aiPickOfDay}
                </span>
                <span className="font-mono-num text-[11px] text-slate-400">
                  {pickOfDay.kickoff[lang]}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {pickHome && <ClubCrest club={pickHome} size="sm" />}
                  <span className="font-display font-bold uppercase text-lg text-white truncate">
                    {pickHome?.name}
                  </span>
                </div>
                <span className="font-mono-num text-xs text-slate-500 font-bold shrink-0">
                  VS
                </span>
                <div className="flex items-center gap-2 min-w-0 justify-end">
                  <span className="font-display font-bold uppercase text-lg text-white truncate">
                    {pickAway?.name}
                  </span>
                  {pickAway && <ClubCrest club={pickAway} size="sm" />}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs text-[#00E5FF] font-mono-num">
                <span className="truncate">
                  {pickOfDay.keyStatBadge?.[lang] ?? pickOfDay.keyStats[lang][0]}
                </span>
                <span className="shrink-0">
                  {pickOfDay.probabilities.home}% / {pickOfDay.probabilities.draw}% /{' '}
                  {pickOfDay.probabilities.away}%
                </span>
              </div>

              <div className="px-3.5 py-2.5 rounded-xl bg-[#C6FF00]/[0.08] border border-[#C6FF00]/30">
                <div className="flex items-center justify-between gap-2 mb-0.5">
                  <span className="text-[11px] text-slate-400">
                    {t.home.recommendedPickShort}
                  </span>
                  {typeof pickOfDay.valueScore === 'number' && (
                    <span className="font-mono-num text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#00E5FF]/15 text-[#00E5FF]">
                      VAL {pickOfDay.valueScore}/100
                    </span>
                  )}
                </div>
                <div className="text-sm font-bold text-[#C6FF00]">
                  {pickOfDay.recommendedPick[lang]}
                </div>
              </div>
            </div>

            <div className="relative flex items-center justify-between gap-2 pt-2 border-t border-white/[0.07]">
              <button
                type="button"
                onClick={() => onNavigateTab('stats')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-300 hover:text-white transition-colors cursor-pointer"
              >
                <span>{t.home.viewAllPicks}</span>
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onOpenStudio({ type: 'pick', data: pickOfDay })}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#C6FF00] hover:bg-[#d6ff3d] active:scale-[0.97] text-xs font-bold text-[#07090E] transition-all cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.home.studioBtn}</span>
              </button>
            </div>
          </article>
        </div>
      </section>

      {/* HORIZONTAL SCROLLABLE LEAGUE FILTERS + MY CLUBS ONLY TOGGLE */}
      <section aria-label="League filters" className="space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-white/10">
          <div>
            <h2 className="font-display font-extrabold uppercase text-2xl sm:text-3xl tracking-tight text-white">
              {t.home.latestFeedTitle}
            </h2>
            <p className="text-sm text-slate-400 mt-0.5">
              {t.home.latestFeedSubtitle}
            </p>
          </div>

          <label className="inline-flex items-center gap-3 self-start md:self-auto cursor-pointer select-none px-3.5 py-2 rounded-xl bg-[#111520] border border-white/10 hover:border-white/20 transition-colors">
            <span className="text-xs font-semibold text-slate-200 whitespace-nowrap">
              {t.home.myClubsOnly}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={myClubsOnly}
              onClick={onToggleMyClubsOnly}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer ${
                myClubsOnly ? 'bg-[#C6FF00]' : 'bg-white/15'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                  myClubsOnly
                    ? 'translate-x-6 bg-[#07090E]'
                    : 'translate-x-1 bg-white'
                }`}
              />
            </button>
          </label>
        </div>

        {/* Smooth horizontal filter strip with hidden scrollbar and subtle edge fade masks */}
        <div className="relative -mx-4 px-4 sm:mx-0 sm:px-0">
          <div
            role="group"
            aria-label="Competitions"
            className="flex items-center gap-2 overflow-x-auto no-scrollbar scroll-smooth scroll-fade-x py-1 pr-6"
          >
            {leagueFilters.map((lf) => {
              const active = selectedLeague === lf.id;
              return (
                <button
                  key={lf.id}
                  type="button"
                  onClick={() => onSelectLeague(lf.id)}
                  aria-pressed={active}
                  className={`px-4 py-2 rounded-lg text-xs font-bold transition-all active:scale-[0.97] whitespace-nowrap shrink-0 cursor-pointer border ${
                    active
                      ? 'bg-[#C6FF00] text-[#07090E] border-[#C6FF00] shadow-[0_0_18px_-6px_rgba(198,255,0,0.85)]'
                      : 'bg-[#111520] text-slate-300 border-white/10 hover:border-white/25 hover:text-white'
                  }`}
                >
                  {lf.label}
                </button>
              );
            })}
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-[#07090E] to-transparent sm:w-8"
          />
        </div>

        {/* 3-COLUMN NEWS CARD GRID */}
        {filteredArticles.length === 0 ? (
          <div className="rounded-2xl bg-[#111520] border border-white/10 p-10 text-center space-y-3">
            <h3 className="font-display font-bold uppercase text-xl text-white">
              {t.home.emptyFeedTitle}
            </h3>
            <p className="text-sm text-slate-400 max-w-md mx-auto">
              {t.home.emptyFeedDesc}
            </p>
            <button
              type="button"
              onClick={() => {
                onSelectLeague('all');
                if (myClubsOnly) onToggleMyClubsOnly();
              }}
              className="mt-2 inline-flex items-center px-4 py-2 rounded-lg bg-[#C6FF00] text-[#07090E] text-xs font-bold cursor-pointer"
            >
              {t.home.resetFilters}
            </button>
          </div>
        ) : (
          <div
            data-testid="news-grid"
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
          >
            {filteredArticles.map((article) => {
              const league = LEAGUES_BY_ID[article.leagueId];
              const primaryClub = CLUBS_BY_ID[article.clubIds[0]];

              return (
                <article
                  key={article.id}
                  className="rounded-2xl bg-[#111520] border border-white/10 overflow-hidden flex flex-col justify-between group card-interactive"
                >
                  <div>
                    <div className="aspect-video w-full overflow-hidden border-b border-white/[0.06]">
                      <MediaFrame
                        src={article.imageUrl}
                        alt={article.imageAlt[lang]}
                        useTacticalVisual={article.useTacticalVisual}
                        leagueLabel={league?.name[lang]}
                        club={primaryClub}
                        tacticalLabel="PSG · xG & PRESSING MAP"
                        tacticalMetric="2.71 xG"
                        className="w-full h-full"
                        imgClassName="transition-transform duration-500 ease-out group-hover:scale-105"
                      />
                    </div>

                    <div className="p-5 space-y-3">
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                        <div className="flex items-center gap-2 min-w-0">
                          {primaryClub && <ClubCrest club={primaryClub} size="xs" />}
                          <span className="font-semibold text-slate-200 truncate">
                            {primaryClub?.name ?? league?.name[lang]}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#00E5FF] truncate">
                            {league?.name[lang]}
                          </span>
                        </div>
                        <span className="font-mono-num text-[11px] text-slate-400 shrink-0">
                          {article.publishedAgo[lang]}
                        </span>
                      </div>

                      <h3 className="font-display font-extrabold uppercase text-[22px] leading-[1.06] tracking-tight text-white group-hover:text-[#C6FF00] transition-colors text-balance">
                        {article.title[lang]}
                      </h3>

                      <p className="text-sm text-slate-400 leading-relaxed line-clamp-2">
                        {article.teaser[lang]}
                      </p>
                    </div>
                  </div>

                  <div className="px-5 py-3.5 border-t border-white/[0.07] flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenArticle(article)}
                      aria-label={`${t.home.readBtn}: ${article.title[lang]}`}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-white hover:text-[#C6FF00] transition-colors cursor-pointer py-1"
                    >
                      <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{t.home.readBtn}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenStudio({ type: 'news', data: article })}
                      aria-label={`${t.home.studioBtn}: ${article.title[lang]}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-[#C6FF00] hover:text-[#07090E] text-xs font-semibold text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{t.home.studioBtn}</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
