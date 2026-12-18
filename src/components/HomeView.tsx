import { useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  BookOpen,
  Check,
  ChevronRight,
  Clock,
  ExternalLink,
  Flame,
  Newspaper,
  Share2,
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
import { CLUBS_BY_ID, LEAGUES, LEAGUES_BY_ID } from '../data/catalog';
import { TRANSLATIONS } from '../data/translations';
import { filterNewsArticles, getReliabilityTone } from '../utils/portalLogic';
import { resolveClubDisplay } from '../utils/clubResolver';
import { ClubCrest } from './ClubCrest';
import { InsiderRadarStrip } from './InsiderRadarStrip';
import { LiveEmptyState } from './LiveDataState';
import { MediaFrame } from './MediaFrame';
import { HeroBentoSkeleton, NewsGridSkeleton } from './ui/Skeletons';
import type { LiveFootballIntelItem } from '../../services/liveFootballEngine';
import { buildCardTldrBullets } from '../../services/deepArticleEngine';
import { selectTopStories } from '../../services/directFeeds';
import {
  isBookmarked,
  type SavedBookmarkItem,
} from '../utils/readerBookmarks';
import type { ReaderMode } from './modals/ArticleReaderModal';

interface HomeViewProps {
  lang: Language;
  articles: NewsArticle[];
  intelItems: LiveFootballIntelItem[];
  intelFetchedAt: string | null;
  isLoadingIntel: boolean;
  intelError: string | null;
  onRefreshIntel: () => void;
  onOpenIntelItem: (item: LiveFootballIntelItem) => void;
  spotlightTransfer: TransferRumor | null;
  pickOfDay: MatchPick | null;
  isLoading: boolean;
  error: string | null;
  onFetchLive: () => void;
  selectedLeague: LeagueId;
  onSelectLeague: (league: LeagueId) => void;
  myClubsOnly: boolean;
  onToggleMyClubsOnly: () => void;
  followedClubIds: string[];
  trackedKeywords: string[];
  onOpenArticle: (article: NewsArticle, mode?: ReaderMode) => void;
  onOpenStudio: (item: StudioItem) => void;
  onNavigateTab: (tab: 'transfers' | 'stats') => void;
  bookmarks: SavedBookmarkItem[];
  onToggleNewsBookmark: (article: NewsArticle) => void;
  onToggleTransferBookmark: (transfer: TransferRumor) => void;
  onCopyArticleShare?: (article: NewsArticle) => Promise<boolean> | void;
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
      <span className="text-[#FFB340]">{match}</span>
      {after}
    </>
  );
}

export function HomeView({
  lang,
  articles,
  intelItems,
  intelFetchedAt,
  isLoadingIntel,
  intelError,
  onRefreshIntel,
  onOpenIntelItem,
  spotlightTransfer,
  pickOfDay,
  isLoading,
  error,
  onFetchLive,
  selectedLeague,
  onSelectLeague,
  myClubsOnly,
  onToggleMyClubsOnly,
  followedClubIds,
  trackedKeywords,
  onOpenArticle,
  onOpenStudio,
  onNavigateTab,
  bookmarks,
  onToggleNewsBookmark,
  onToggleTransferBookmark,
  onCopyArticleShare,
}: HomeViewProps) {
  const t = TRANSLATIONS[lang];
  const [heroMode, setHeroMode] = useState<'tldr' | 'lead'>('tldr');
  const [newsView, setNewsView] = useState<'top' | 'all'>('top');
  const [cardModes, setCardModes] = useState<Record<string, 'tldr' | 'lead'>>({});
  const [copiedArticleId, setCopiedArticleId] = useState<string | null>(null);

  const setCardMode = (id: string, mode: 'tldr' | 'lead') => {
    setCardModes((prev) => ({ ...prev, [id]: mode }));
  };

  const handleCopyShare = async (article: NewsArticle) => {
    if (!onCopyArticleShare) return;
    await onCopyArticleShare(article);
    setCopiedArticleId(article.id);
    window.setTimeout(() => {
      setCopiedArticleId((curr) => (curr === article.id ? null : curr));
    }, 1800);
  };

  if (isLoading && articles.length === 0) {
    return (
      <div className="space-y-10">
        <HeroBentoSkeleton />
        <NewsGridSkeleton count={6} />
      </div>
    );
  }

  if (articles.length === 0) {
    return (
      <LiveEmptyState
        lang={lang}
        section="home"
        error={error}
        isLoading={isLoading}
        onFetchLive={onFetchLive}
      />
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
  const topScoredArticles = selectTopStories(filteredArticles, 8);
  const chronologicalArticles = [...filteredArticles].sort(
    (a, b) => a.minutesAgo - b.minutesAgo
  );

  const heroLeague = LEAGUES_BY_ID[heroStory.leagueId];
  const heroPrimaryClub = CLUBS_BY_ID[heroStory.clubIds[0]];
  const heroBullets = buildCardTldrBullets(heroStory, lang);

  const trFrom = spotlightTransfer
    ? resolveClubDisplay(
        spotlightTransfer.fromClubId,
        spotlightTransfer.fromClub,
        CLUBS_BY_ID,
        lang
      )
    : null;
  const trTo = spotlightTransfer
    ? resolveClubDisplay(
        spotlightTransfer.toClubId,
        spotlightTransfer.toClub,
        CLUBS_BY_ID,
        lang
      )
    : null;
  const trTone = spotlightTransfer
    ? getReliabilityTone(spotlightTransfer.reliability)
    : 'high';

  const pickHome = pickOfDay
    ? resolveClubDisplay(
        pickOfDay.homeClubId,
        pickOfDay.homeTeamName,
        CLUBS_BY_ID,
        lang
      )
    : null;
  const pickAway = pickOfDay
    ? resolveClubDisplay(
        pickOfDay.awayClubId,
        pickOfDay.awayTeamName,
        CLUBS_BY_ID,
        lang
      )
    : null;

  const leagueFilters: { id: LeagueId; label: string }[] = [
    { id: 'all', label: t.home.allLeagues },
    ...LEAGUES.map((l) => ({ id: l.id as LeagueId, label: l.name[lang] })),
  ];

  const hasRightStack = Boolean(spotlightTransfer || pickOfDay);

  return (
    <div className="space-y-12">
      {/* HERO BENTO GRID (Asymmetric Apple News+ / VisionOS layout) */}
      <section aria-label={t.home.storyOfDay} className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left 2/3: Main Story of the Day */}
        <article
          className={`${
            hasRightStack ? 'lg:col-span-8' : 'lg:col-span-12'
          } relative rounded-[28px] overflow-hidden border border-black/[0.08] dark:border-white/[0.10] bg-[#0B0C12] min-h-[430px] sm:min-h-[490px] lg:min-h-[520px] flex flex-col justify-end group card-featured-glow shadow-[0_24px_56px_-26px_rgba(0,0,0,0.45)] dark:shadow-[0_28px_60px_-24px_rgba(0,0,0,0.9)]`}
        >
          <MediaFrame
            src={heroStory.imageUrl}
            alt={heroStory.imageAlt[lang]}
            useTacticalVisual={heroStory.useTacticalVisual}
            leagueId={heroStory.leagueId}
            leagueLabel={heroLeague?.name[lang]}
            club={heroPrimaryClub}
            surfaceTone="dark"
            priority
            fill
            imgClassName="transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03]"
          />
          <div
            className="absolute inset-0 bg-gradient-to-t from-[#050507] via-[#050507]/68 to-[#050507]/15"
            aria-hidden="true"
          />

          <div className="relative z-10 p-6 sm:p-9 flex flex-col gap-4 max-w-3xl">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-semibold text-white/85">
              <span className="text-[#FFB340]">{t.home.storyOfDay}</span>
              <span className="text-white/35" aria-hidden="true">·</span>
              <span>{heroLeague?.name[lang]}</span>
              {heroPrimaryClub && (
                <>
                  <span className="text-white/35" aria-hidden="true">·</span>
                  <span>{heroPrimaryClub.name}</span>
                </>
              )}
              <span className="text-white/35" aria-hidden="true">·</span>
              <span className="font-mono-num text-white/65">
                {heroStory.publishedAgo[lang]}
              </span>
            </div>

            <h1 className="font-display font-bold text-3xl sm:text-4xl lg:text-[44px] leading-[1.05] tracking-[-0.03em] text-white text-balance">
              {renderHighlightedTitle(
                heroStory.title[lang],
                heroStory.highlightWord[lang]
              )}
            </h1>

            {/* Segmented TL;DR / Lead mini-toggle on Hero */}
            <div className="space-y-2.5 max-w-2xl">
              <div
                data-testid="hero-tldr-toggle"
                role="tablist"
                aria-label={t.home.tldrToggle}
                className="inline-flex items-center p-0.5 rounded-full bg-white/[0.12] backdrop-blur-xl border border-white/[0.16]"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={heroMode === 'tldr'}
                  onClick={() => setHeroMode('tldr')}
                  className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
                    heroMode === 'tldr'
                      ? 'bg-white text-[#1D1D1F] shadow-sm'
                      : 'text-white/80 hover:text-white'
                  }`}
                >
                  {t.home.tldrToggle}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={heroMode === 'lead'}
                  onClick={() => setHeroMode('lead')}
                  className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
                    heroMode === 'lead'
                      ? 'bg-white text-[#1D1D1F] shadow-sm'
                      : 'text-white/80 hover:text-white'
                  }`}
                >
                  {t.home.leadToggle}
                </button>
              </div>

              {heroMode === 'tldr' ? (
                <ul
                  data-testid="hero-tldr-list"
                  className="rounded-2xl bg-black/45 backdrop-blur-xl border border-white/[0.14] px-4 py-3 space-y-1.5"
                >
                  {heroBullets.map((bullet, idx) => (
                    <li
                      key={`${heroStory.id}-hero-bullet-${idx}`}
                      className="flex items-start gap-2.5 text-xs sm:text-[13px] text-white/90 leading-snug"
                    >
                      <span className="mt-0.5 w-4 h-4 rounded-full bg-[#30D158]/20 border border-[#30D158]/45 text-[#30D158] flex items-center justify-center shrink-0">
                        <Check className="w-2.5 h-2.5" aria-hidden="true" />
                      </span>
                      <span className="line-clamp-1">{bullet}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p
                  data-testid="hero-lead-text"
                  className="text-sm sm:text-[15px] text-white/85 leading-relaxed line-clamp-3"
                >
                  {heroStory.teaser[lang]}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                data-testid="hero-full-story-btn"
                onClick={() => onOpenArticle(heroStory, 'deep')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#0A84FF] hover:bg-[#2997FF] active:scale-[0.98] text-white text-sm font-semibold transition-all duration-150 cursor-pointer whitespace-nowrap shadow-[0_10px_24px_-8px_rgba(10,132,255,0.75)]"
              >
                <BookOpen className="w-4 h-4" aria-hidden="true" />
                <span>{t.home.fullStoryBtn}</span>
              </button>
              <button
                type="button"
                data-testid="hero-studio-btn"
                onClick={() => onOpenStudio({ type: 'news', data: heroStory })}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white/15 hover:bg-white/22 active:scale-[0.98] backdrop-blur-xl border border-white/20 text-white text-sm font-semibold transition-all duration-150 cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4 text-[#FFB340]" aria-hidden="true" />
                <span>{t.home.studioShortBtn}</span>
              </button>
              {onCopyArticleShare && (
                <button
                  type="button"
                  data-testid="hero-copy-share-btn"
                  onClick={() => void handleCopyShare(heroStory)}
                  aria-label={`${t.shareCopy.copyArticleBtn}: ${heroStory.title[lang]}`}
                  title={t.shareCopy.copyArticleBtn}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-full backdrop-blur-xl border text-sm font-semibold transition-all duration-150 active:scale-[0.98] cursor-pointer whitespace-nowrap ${
                    copiedArticleId === heroStory.id
                      ? 'bg-[#30D158]/25 border-[#30D158]/60 text-[#30D158]'
                      : 'bg-white/15 hover:bg-white/22 border-white/20 text-white'
                  }`}
                >
                  {copiedArticleId === heroStory.id ? (
                    <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <Share2 className="w-4 h-4 text-[#5AC8FA] shrink-0" aria-hidden="true" />
                  )}
                  <span>
                    {copiedArticleId === heroStory.id
                      ? t.shareCopy.copiedShort
                      : t.shareCopy.copyArticleBtn}
                  </span>
                </button>
              )}
              {(() => {
                const heroSaved = isBookmarked(bookmarks, 'news', heroStory.id);
                return (
                  <button
                    type="button"
                    data-testid="hero-bookmark-btn"
                    onClick={() => onToggleNewsBookmark(heroStory)}
                    aria-pressed={heroSaved}
                    aria-label={`${
                      heroSaved ? t.bookmarks.unsaveAria : t.bookmarks.saveAria
                    }: ${heroStory.title[lang]}`}
                    title={heroSaved ? t.bookmarks.unsaveAria : t.bookmarks.saveAria}
                    className={`w-10 h-10 rounded-full flex items-center justify-center backdrop-blur-xl border transition-all active:scale-95 cursor-pointer shrink-0 ${
                      heroSaved
                        ? 'bg-[#FFB340]/25 border-[#FFB340]/60 text-[#FFB340]'
                        : 'bg-white/15 hover:bg-white/24 border-white/20 text-white'
                    }`}
                  >
                    <Bookmark
                      className={`w-4 h-4 ${heroSaved ? 'fill-current' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                );
              })()}
            </div>
          </div>
        </article>

        {/* Right 1/3 Column: Hottest Transfer + Featured AI Pick */}
        {hasRightStack && (
          <div className="lg:col-span-4 flex flex-col gap-5">
            {spotlightTransfer && (
              <article className="flex-1 rounded-[24px] glass-card p-6 flex flex-col justify-between gap-4 card-interactive">
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                    <span className="text-[#D70039] dark:text-[#FF375F]">
                      {t.home.hottestTransfer}
                    </span>
                    <span
                      className={
                        spotlightTransfer.status === 'confirmed'
                          ? 'text-[#0A84FF]'
                          : 'text-[#B87300] dark:text-[#FFB340]'
                      }
                    >
                      {spotlightTransfer.status === 'confirmed'
                        ? t.transfers.statusConfirmed
                        : t.transfers.statusRumor}
                    </span>
                  </div>

                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="font-display font-bold text-lg sm:text-xl leading-snug tracking-[-0.02em] text-[#1D1D1F] dark:text-[#F5F5F7] line-clamp-2">
                        {spotlightTransfer.headline?.[lang] ?? spotlightTransfer.playerName}
                      </h2>
                      <p className="text-xs text-[#86868B] dark:text-[#8E8E93] mt-0.5 truncate">
                        {spotlightTransfer.position}
                        {typeof spotlightTransfer.age === 'number'
                          ? ` · ${spotlightTransfer.age} ${t.transfers.ageYears}`
                          : ''}{' '}
                        · {spotlightTransfer.sourceName}
                      </p>
                    </div>
                    <span className="font-mono-num text-sm font-bold text-[#0A84FF] shrink-0">
                      {spotlightTransfer.fee[lang]}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-black/[0.035] dark:bg-white/[0.045] border border-black/[0.05] dark:border-white/[0.07]">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      {trFrom && <ClubCrest club={trFrom} size="sm" />}
                      <span className="text-xs font-medium text-[#515154] dark:text-[#A1A1AA] truncate">
                        {trFrom?.name}
                      </span>
                    </div>
                    <ArrowRight className="w-4 h-4 text-[#0A84FF] shrink-0" aria-hidden="true" />
                    <div className="flex items-center justify-end gap-2 min-w-0 flex-1">
                      <span className="text-xs font-semibold text-[#1D1D1F] dark:text-white truncate text-right">
                        {trTo?.name}
                      </span>
                      {trTo && <ClubCrest club={trTo} size="sm" />}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#86868B] dark:text-[#8E8E93]">
                        {t.home.reliabilityLabel}
                      </span>
                      <span className="font-mono-num font-bold text-[#1D1D1F] dark:text-white">
                        {spotlightTransfer.reliability}/10
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-black/[0.08] dark:bg-white/[0.10] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          trTone === 'high'
                            ? 'bg-[#0A84FF]'
                            : trTone === 'medium'
                            ? 'bg-[#FFB340]'
                            : 'bg-[#86868B]'
                        }`}
                        style={{ width: `${spotlightTransfer.reliability * 10}%` }}
                      />
                    </div>
                    <p className="text-xs text-[#515154] dark:text-[#A1A1AA] leading-relaxed line-clamp-2 pt-0.5">
                      {spotlightTransfer.sourceNote[lang]}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-3 border-t border-black/[0.06] dark:border-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => onNavigateTab('transfers')}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#515154] dark:text-[#A1A1AA] hover:text-[#0A84FF] dark:hover:text-[#0A84FF] transition-colors cursor-pointer"
                  >
                    <span>{t.home.viewAllTransfers}</span>
                    <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <div className="flex items-center gap-1.5">
                    {(() => {
                      const trSaved = isBookmarked(
                        bookmarks,
                        'transfer',
                        spotlightTransfer.id
                      );
                      return (
                        <button
                          type="button"
                          data-testid="spotlight-transfer-bookmark-btn"
                          onClick={() => onToggleTransferBookmark(spotlightTransfer)}
                          aria-pressed={trSaved}
                          aria-label={`${
                            trSaved ? t.bookmarks.unsaveAria : t.bookmarks.saveAria
                          }: ${spotlightTransfer.headline?.[lang] ?? spotlightTransfer.playerName}`}
                          title={trSaved ? t.bookmarks.unsaveAria : t.bookmarks.saveAria}
                          className={`w-8 h-8 rounded-full flex items-center justify-center border transition-all active:scale-95 cursor-pointer shrink-0 ${
                            trSaved
                              ? 'bg-[#FFB340]/18 border-[#FFB340]/45 text-[#9A5B00] dark:text-[#FFB340]'
                              : 'bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.07] dark:hover:bg-white/[0.13] border-black/[0.06] dark:border-white/[0.09] text-[#6E6E73] dark:text-[#A1A1AA]'
                          }`}
                        >
                          <Bookmark
                            className={`w-3.5 h-3.5 ${trSaved ? 'fill-current' : ''}`}
                            aria-hidden="true"
                          />
                        </button>
                      );
                    })()}
                    <button
                      type="button"
                      onClick={() =>
                        onOpenStudio({ type: 'transfer', data: spotlightTransfer })
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/[0.05] hover:bg-[#0A84FF] hover:text-white dark:bg-white/[0.08] dark:hover:bg-[#0A84FF] text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{t.home.studioBtn}</span>
                    </button>
                  </div>
                </div>
              </article>
            )}

            {pickOfDay && (
              <article className="flex-1 rounded-[24px] glass-card-gold p-6 flex flex-col justify-between gap-4 card-featured-glow relative overflow-hidden">
                <div className="relative space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#9A5B00] dark:text-[#FFB340]">
                      <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
                      {t.home.aiPickOfDay}
                    </span>
                    <span className="font-mono-num text-[11px] text-[#86868B] dark:text-[#8E8E93]">
                      {pickOfDay.kickoff[lang]}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {pickHome && (
                        <ClubCrest
                          club={pickHome}
                          logoUrl={pickOfDay.homeLogoUrl}
                          size="sm"
                        />
                      )}
                      <span className="font-display font-bold text-base text-[#1D1D1F] dark:text-white truncate">
                        {pickHome?.name}
                      </span>
                    </div>
                    <span className="font-mono-num text-xs text-[#1D1D1F] dark:text-white font-bold shrink-0">
                      {pickOfDay.matchState === 'in' || pickOfDay.matchState === 'post'
                        ? `${pickOfDay.homeScore ?? 0}:${pickOfDay.awayScore ?? 0}`
                        : 'vs'}
                    </span>
                    <div className="flex items-center gap-2 min-w-0 justify-end">
                      <span className="font-display font-bold text-base text-[#1D1D1F] dark:text-white truncate">
                        {pickAway?.name}
                      </span>
                      {pickAway && (
                        <ClubCrest
                          club={pickAway}
                          logoUrl={pickOfDay.awayLogoUrl}
                          size="sm"
                        />
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-xs font-mono-num">
                    <span className="text-[#515154] dark:text-[#A1A1AA] truncate">
                      {pickOfDay.keyStatBadge?.[lang] ?? pickOfDay.keyStats[lang][0]}
                    </span>
                    <span className="text-[#0A84FF] font-semibold shrink-0">
                      {pickOfDay.probabilities.home}% / {pickOfDay.probabilities.draw}% /{' '}
                      {pickOfDay.probabilities.away}%
                    </span>
                  </div>

                  <div className="px-3.5 py-2.5 rounded-2xl bg-[#FFB340]/[0.12] dark:bg-[#FFB340]/[0.10] border border-[#FFB340]/30">
                    <div className="text-[11px] font-medium text-[#7A4B00] dark:text-[#FFB340]/85">
                      {t.home.recommendedPickShort}
                    </div>
                    <div className="text-sm font-bold text-[#1D1D1F] dark:text-[#FFB340] mt-0.5">
                      {pickOfDay.recommendedPick[lang]}
                    </div>
                  </div>
                </div>

                <div className="relative flex items-center justify-between gap-2 pt-3 border-t border-black/[0.06] dark:border-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => onNavigateTab('stats')}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#515154] dark:text-[#A1A1AA] hover:text-[#0A84FF] dark:hover:text-[#0A84FF] transition-colors cursor-pointer"
                  >
                    <span>{t.home.viewAllPicks}</span>
                    <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenStudio({ type: 'pick', data: pickOfDay })}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#0A84FF] hover:bg-[#0071E3] dark:hover:bg-[#2997FF] active:scale-[0.97] text-xs font-semibold text-white transition-all cursor-pointer whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t.home.studioBtn}</span>
                  </button>
                </div>
              </article>
            )}
          </div>
        )}
      </section>

      {/* RADAR DZIENNIKARZY X / INSIDER PULSE (Apple-glass horizontal strip right under Hero) */}
      <InsiderRadarStrip
        lang={lang}
        items={intelItems}
        fetchedAt={intelFetchedAt}
        isLoading={isLoadingIntel}
        error={intelError}
        onRefresh={onRefreshIntel}
        onOpenIntelItem={onOpenIntelItem}
      />

      {/* LEAGUE FILTERS + TWO CLEAN NEWS VIEWS ("NAJCIEKAWSZE" + "WSZYSTKIE NEWSY") */}
      <section aria-label="League filters" className="space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-black/[0.07] dark:border-white/[0.08]">
          <div>
            <h2 className="font-display font-bold text-2xl sm:text-3xl tracking-[-0.025em] text-[#1D1D1F] dark:text-[#F5F5F7]">
              {t.home.latestFeedTitle}
            </h2>
            <p className="text-sm text-[#515154] dark:text-[#A1A1AA] mt-1">
              {t.home.latestFeedSubtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 self-start lg:self-auto">
            {/* Apple Segmented Control: Najciekawsze (Top Stories) vs Wszystkie newsy (All News) */}
            <div
              data-testid="news-view-segmented"
              role="tablist"
              aria-label={t.home.latestFeedTitle}
              className="inline-flex items-center p-1 rounded-full bg-black/[0.055] dark:bg-white/[0.065] border border-black/[0.06] dark:border-white/[0.09] backdrop-blur-xl"
            >
              <button
                type="button"
                role="tab"
                data-testid="news-view-top"
                aria-selected={newsView === 'top'}
                onClick={() => setNewsView('top')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  newsView === 'top'
                    ? 'bg-[#0A84FF] text-white shadow-[0_6px_16px_-6px_rgba(10,132,255,0.75)]'
                    : 'text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
                }`}
              >
                <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.home.topStoriesTab}</span>
                <span
                  className={`font-mono-num text-[11px] ${
                    newsView === 'top' ? 'text-white/85' : 'text-[#86868B]'
                  }`}
                >
                  {topScoredArticles.length}
                </span>
              </button>

              <button
                type="button"
                role="tab"
                data-testid="news-view-all"
                aria-selected={newsView === 'all'}
                onClick={() => setNewsView('all')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  newsView === 'all'
                    ? 'bg-[#0A84FF] text-white shadow-[0_6px_16px_-6px_rgba(10,132,255,0.75)]'
                    : 'text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
                }`}
              >
                <Newspaper className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.home.allNewsTab}</span>
                <span
                  className={`font-mono-num text-[11px] ${
                    newsView === 'all' ? 'text-white/85' : 'text-[#86868B]'
                  }`}
                >
                  {chronologicalArticles.length}
                </span>
              </button>
            </div>

            <label
              className={`inline-flex items-center gap-2.5 cursor-pointer select-none px-4 py-2 rounded-full glass-card ${
                myClubsOnly ? 'ring-1 ring-[#0A84FF]/45' : ''
              }`}
            >
              <span className="text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] whitespace-nowrap inline-flex items-center gap-1.5">
                <span>{t.home.myClubsOnly}</span>
                <span className="font-mono-num text-[11px] text-[#86868B] dark:text-[#8E8E93]">
                  {followedClubIds.length}
                </span>
              </span>
              <button
                type="button"
                role="switch"
                data-testid="toggle-my-clubs-home"
                aria-checked={myClubsOnly}
                onClick={onToggleMyClubsOnly}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer ${
                  myClubsOnly
                    ? 'bg-[#0A84FF]'
                    : 'bg-black/[0.14] dark:bg-white/[0.18]'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                    myClubsOnly ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </label>
          </div>
        </div>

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
                  className={`px-4 py-2 rounded-full text-xs font-semibold transition-all active:scale-[0.97] whitespace-nowrap shrink-0 cursor-pointer border ${
                    active
                      ? 'bg-[#0A84FF] text-white border-[#0A84FF] shadow-[0_8px_20px_-8px_rgba(10,132,255,0.75)]'
                      : 'bg-white/80 dark:bg-[#12131A]/75 text-[#515154] dark:text-[#A1A1AA] border-black/[0.07] dark:border-white/[0.09] hover:text-[#1D1D1F] dark:hover:text-white'
                  }`}
                >
                  {lf.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* NEWS FEED: TOP STORIES (6-8 SCORED) OR ALL NEWS (FULL CHRONOLOGICAL STREAM) */}
        {filteredArticles.length === 0 ? (
          <div className="rounded-[24px] glass-card p-10 text-center space-y-3">
            <h3 className="font-display font-bold text-xl text-[#1D1D1F] dark:text-white">
              {t.home.emptyFeedTitle}
            </h3>
            <p className="text-sm text-[#515154] dark:text-[#A1A1AA] max-w-md mx-auto">
              {t.home.emptyFeedDesc}
            </p>
            <button
              type="button"
              onClick={() => {
                onSelectLeague('all');
                if (myClubsOnly) onToggleMyClubsOnly();
              }}
              className="mt-2 inline-flex items-center px-5 py-2.5 rounded-full bg-[#0A84FF] text-white text-xs font-semibold cursor-pointer"
            >
              {t.home.resetFilters}
            </button>
          </div>
        ) : newsView === 'top' ? (
          <div
            data-testid="news-grid"
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
          >
            {topScoredArticles.map((article) => {
              const league = LEAGUES_BY_ID[article.leagueId];
              const primaryClub = CLUBS_BY_ID[article.clubIds[0]];
              const cardMode = cardModes[article.id] ?? 'tldr';
              const bullets = buildCardTldrBullets(article, lang);

              return (
                <article
                  key={article.id}
                  data-testid="home-news-card"
                  className="rounded-[24px] glass-card overflow-hidden flex flex-col justify-between group card-interactive"
                >
                  <div>
                    <div
                      onClick={() => onOpenArticle(article, 'summary')}
                      className="aspect-video w-full overflow-hidden border-b border-black/[0.06] dark:border-white/[0.07] cursor-pointer"
                    >
                      <MediaFrame
                        src={article.imageUrl}
                        alt={article.imageAlt[lang]}
                        useTacticalVisual={article.useTacticalVisual}
                        leagueId={article.leagueId}
                        leagueLabel={league?.name[lang]}
                        club={primaryClub}
                        tacticalLabel={primaryClub?.name ?? league?.name[lang]}
                        className="w-full h-full"
                        imgClassName="transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04]"
                      />
                    </div>

                    <div className="p-5 sm:p-6 space-y-3.5">
                      <div className="flex items-center justify-between gap-2 text-xs text-[#86868B] dark:text-[#8E8E93]">
                        <div className="flex items-center gap-2 min-w-0">
                          {primaryClub && <ClubCrest club={primaryClub} size="xs" />}
                          <span className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                            {primaryClub?.name ?? league?.name[lang]}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#0A84FF] font-medium truncate">
                            {league?.name[lang]}
                          </span>
                        </div>
                        <span className="font-mono-num text-[11px] shrink-0">
                          {article.publishedAgo[lang]}
                        </span>
                      </div>

                      <h3
                        onClick={() => onOpenArticle(article, 'deep')}
                        className="font-display font-bold text-[19px] leading-[1.2] tracking-[-0.02em] text-[#1D1D1F] dark:text-[#F5F5F7] group-hover:text-[#0A84FF] transition-colors text-balance cursor-pointer"
                      >
                        {article.title[lang]}
                      </h3>

                      {/* Compact Apple segmented mini-toggle: W skrócie / TL;DR vs Opis / Lead */}
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div
                            data-testid="card-tldr-toggle"
                            role="tablist"
                            aria-label={t.home.tldrToggle}
                            className="inline-flex items-center p-0.5 rounded-full bg-black/[0.05] dark:bg-white/[0.06] border border-black/[0.05] dark:border-white/[0.08]"
                          >
                            <button
                              type="button"
                              role="tab"
                              aria-selected={cardMode === 'tldr'}
                              onClick={() => setCardMode(article.id, 'tldr')}
                              className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
                                cardMode === 'tldr'
                                  ? 'bg-white dark:bg-[#1E202B] text-[#1D1D1F] dark:text-white shadow-xs'
                                  : 'text-[#6E6E73] dark:text-[#98989D] hover:text-[#1D1D1F] dark:hover:text-white'
                              }`}
                            >
                              {t.home.tldrToggle}
                            </button>
                            <button
                              type="button"
                              role="tab"
                              aria-selected={cardMode === 'lead'}
                              onClick={() => setCardMode(article.id, 'lead')}
                              className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
                                cardMode === 'lead'
                                  ? 'bg-white dark:bg-[#1E202B] text-[#1D1D1F] dark:text-white shadow-xs'
                                  : 'text-[#6E6E73] dark:text-[#98989D] hover:text-[#1D1D1F] dark:hover:text-white'
                              }`}
                            >
                              {t.home.leadToggle}
                            </button>
                          </div>

                          {(article.sourceHandle || article.sourceTier === 1) && (
                            <div className="flex items-center gap-1.5 text-[10px] min-w-0">
                              {article.sourceTier === 1 && (
                                <span className="px-1.5 py-0.5 rounded-full bg-[#FFB340]/18 border border-[#FFB340]/40 font-bold text-[#7A4B00] dark:text-[#FFB340] shrink-0">
                                  T1
                                </span>
                              )}
                              {article.sourceHandle && (
                                <span className="font-mono-num font-semibold text-[#0A84FF] truncate">
                                  {article.sourceHandle}
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        {cardMode === 'tldr' ? (
                          <ul
                            data-testid="card-tldr-list"
                            className="rounded-2xl bg-black/[0.025] dark:bg-white/[0.035] border border-black/[0.05] dark:border-white/[0.07] p-3 space-y-1.5"
                          >
                            {bullets.map((bullet, idx) => (
                              <li
                                key={`${article.id}-bullet-${idx}`}
                                className="flex items-start gap-2 text-xs text-[#3A3A3C] dark:text-[#D1D1D6] leading-snug"
                              >
                                <span className="mt-0.5 w-3.5 h-3.5 rounded-full bg-[#30D158]/16 border border-[#30D158]/35 text-[#248A3D] dark:text-[#30D158] flex items-center justify-center shrink-0">
                                  <Check className="w-2 h-2" aria-hidden="true" />
                                </span>
                                <span className="line-clamp-2">{bullet}</span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p
                            data-testid="card-lead-text"
                            className="text-sm text-[#515154] dark:text-[#A1A1AA] leading-relaxed line-clamp-3"
                          >
                            {article.teaser[lang]}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="px-5 py-3.5 border-t border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-2">
                    <button
                      type="button"
                      data-testid="card-full-story-btn"
                      onClick={() => onOpenArticle(article, 'deep')}
                      aria-label={`${t.home.fullStoryBtn}: ${article.title[lang]}`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#0A84FF]/12 hover:bg-[#0A84FF] active:scale-[0.98] border border-[#0A84FF]/25 text-xs font-semibold text-[#0066CC] dark:text-[#5AC8FA] hover:text-white transition-all cursor-pointer whitespace-nowrap"
                    >
                      <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{t.home.fullStoryBtn}</span>
                    </button>

                    <div className="flex items-center gap-1.5">
                      {onCopyArticleShare && (
                        <button
                          type="button"
                          data-testid="card-copy-share-btn"
                          onClick={() => void handleCopyShare(article)}
                          aria-label={`${t.shareCopy.copyArticleBtn}: ${article.title[lang]}`}
                          title={t.shareCopy.copyArticleBtn}
                          className={`w-8 h-8 rounded-full flex items-center justify-center border transition-all active:scale-95 cursor-pointer shrink-0 ${
                            copiedArticleId === article.id
                              ? 'bg-[#30D158]/20 border-[#30D158]/50 text-[#1C8D3E] dark:text-[#30D158]'
                              : 'bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.06] dark:hover:bg-white/[0.13] border-black/[0.06] dark:border-white/[0.09] text-[#6E6E73] dark:text-[#A1A1AA] hover:text-[#0A84FF] dark:hover:text-[#5AC8FA]'
                          }`}
                        >
                          {copiedArticleId === article.id ? (
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : (
                            <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                        </button>
                      )}

                      {(() => {
                        const saved = isBookmarked(bookmarks, 'news', article.id);
                        return (
                          <button
                            type="button"
                            data-testid="card-bookmark-btn"
                            onClick={() => onToggleNewsBookmark(article)}
                            aria-pressed={saved}
                            aria-label={`${
                              saved ? t.bookmarks.unsaveAria : t.bookmarks.saveAria
                            }: ${article.title[lang]}`}
                            title={saved ? t.bookmarks.unsaveAria : t.bookmarks.saveAria}
                            className={`w-8 h-8 rounded-full flex items-center justify-center border transition-all active:scale-95 cursor-pointer shrink-0 ${
                              saved
                                ? 'bg-[#FFB340]/18 border-[#FFB340]/45 text-[#9A5B00] dark:text-[#FFB340]'
                                : 'bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.06] dark:hover:bg-white/[0.13] border-black/[0.06] dark:border-white/[0.09] text-[#6E6E73] dark:text-[#A1A1AA]'
                            }`}
                          >
                            <Bookmark
                              className={`w-3.5 h-3.5 ${saved ? 'fill-current' : ''}`}
                              aria-hidden="true"
                            />
                          </button>
                        );
                      })()}

                      <button
                        type="button"
                        data-testid="card-studio-btn"
                        onClick={() => onOpenStudio({ type: 'news', data: article })}
                        aria-label={`${t.home.studioShortBtn}: ${article.title[lang]}`}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-black/[0.045] hover:bg-black/[0.09] dark:bg-white/[0.07] dark:hover:bg-white/[0.14] active:scale-[0.98] backdrop-blur-md border border-black/[0.06] dark:border-white/[0.10] text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] transition-all cursor-pointer whitespace-nowrap"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-[#FFB340]" aria-hidden="true" />
                        <span>{t.home.studioShortBtn}</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div data-testid="all-news-stream" className="space-y-3.5">
            {chronologicalArticles.map((article) => {
              const league = LEAGUES_BY_ID[article.leagueId];
              const primaryClub = CLUBS_BY_ID[article.clubIds[0]];
              const readMins = article.readingMinutes ?? 1;

              return (
                <article
                  key={article.id}
                  data-testid="all-news-row"
                  className="rounded-[22px] glass-card p-4 sm:p-5 flex flex-col sm:flex-row gap-4 sm:gap-5 items-stretch card-interactive group"
                >
                  {article.imageUrl && (
                    <div
                      onClick={() => onOpenArticle(article, 'deep')}
                      className="sm:w-44 md:w-52 aspect-video sm:aspect-[16/10] rounded-2xl overflow-hidden shrink-0 border border-black/[0.06] dark:border-white/[0.08] cursor-pointer"
                    >
                      <MediaFrame
                        src={article.imageUrl}
                        alt={article.imageAlt[lang]}
                        useTacticalVisual={article.useTacticalVisual}
                        leagueId={article.leagueId}
                        leagueLabel={league?.name[lang]}
                        club={primaryClub}
                        className="w-full h-full"
                        imgClassName="transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04]"
                      />
                    </div>
                  )}

                  <div className="flex-1 min-w-0 flex flex-col justify-between gap-3">
                    <div className="space-y-2">
                      {/* Source Pill + League Badge + Reading Time + Timestamp */}
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span
                          data-testid="stream-source-pill"
                          className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-black/[0.055] dark:bg-white/[0.08] border border-black/[0.06] dark:border-white/[0.10] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]"
                        >
                          {article.sourceName}
                        </span>
                        <span
                          data-testid="stream-league-badge"
                          className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#0A84FF]/12 border border-[#0A84FF]/25 font-semibold text-[#0066CC] dark:text-[#5AC8FA]"
                        >
                          {primaryClub && <ClubCrest club={primaryClub} size="xs" />}
                          <span>{league?.name[lang]}</span>
                        </span>
                        <span
                          data-testid="stream-reading-time"
                          className="inline-flex items-center gap-1 text-[#6E6E73] dark:text-[#98989D] font-mono-num"
                        >
                          <Clock className="w-3 h-3" aria-hidden="true" />
                          <span>
                            {readMins} {t.home.readingTimeSuffix}
                          </span>
                        </span>
                        <span className="text-[#86868B] dark:text-[#71717A]" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono-num text-[#86868B] dark:text-[#8E8E93]">
                          {article.publishedAgo[lang]}
                        </span>
                      </div>

                      <h3
                        onClick={() => onOpenArticle(article, 'deep')}
                        className="font-display font-bold text-lg sm:text-[19px] leading-snug tracking-[-0.02em] text-[#1D1D1F] dark:text-[#F5F5F7] group-hover:text-[#0A84FF] transition-colors cursor-pointer"
                      >
                        {article.title[lang]}
                      </h3>

                      <p className="text-sm text-[#515154] dark:text-[#A1A1AA] leading-relaxed line-clamp-2">
                        {article.teaser[lang]}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-black/[0.05] dark:border-white/[0.07]">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenArticle(article, 'deep')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#0A84FF]/12 hover:bg-[#0A84FF] active:scale-[0.98] border border-[#0A84FF]/25 text-xs font-semibold text-[#0066CC] dark:text-[#5AC8FA] hover:text-white transition-all cursor-pointer whitespace-nowrap"
                        >
                          <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{t.home.fullStoryBtn}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onOpenStudio({ type: 'news', data: article })}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/[0.045] hover:bg-black/[0.09] dark:bg-white/[0.07] dark:hover:bg-white/[0.14] border border-black/[0.06] dark:border-white/[0.10] text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] transition-all cursor-pointer whitespace-nowrap"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-[#FFB340]" aria-hidden="true" />
                          <span>{t.home.studioShortBtn}</span>
                        </button>

                        {onCopyArticleShare && (
                          <button
                            type="button"
                            data-testid="stream-copy-share-btn"
                            onClick={() => void handleCopyShare(article)}
                            aria-label={`${t.shareCopy.copyArticleBtn}: ${article.title[lang]}`}
                            title={t.shareCopy.copyArticleBtn}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap ${
                              copiedArticleId === article.id
                                ? 'bg-[#30D158]/20 border-[#30D158]/50 text-[#1C8D3E] dark:text-[#30D158]'
                                : 'bg-black/[0.045] hover:bg-black/[0.09] dark:bg-white/[0.07] dark:hover:bg-white/[0.14] border-black/[0.06] dark:border-white/[0.10] text-[#1D1D1F] dark:text-[#F5F5F7]'
                            }`}
                          >
                            {copiedArticleId === article.id ? (
                              <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            ) : (
                              <Share2 className="w-3.5 h-3.5 text-[#0A84FF] shrink-0" aria-hidden="true" />
                            )}
                            <span>
                              {copiedArticleId === article.id
                                ? t.shareCopy.copiedShort
                                : t.shareCopy.copyArticleBtn}
                            </span>
                          </button>
                        )}

                        {(() => {
                          const saved = isBookmarked(bookmarks, 'news', article.id);
                          return (
                            <button
                              type="button"
                              data-testid="card-bookmark-btn"
                              onClick={() => onToggleNewsBookmark(article)}
                              aria-pressed={saved}
                              aria-label={`${
                                saved ? t.bookmarks.unsaveAria : t.bookmarks.saveAria
                              }: ${article.title[lang]}`}
                              title={saved ? t.bookmarks.unsaveAria : t.bookmarks.saveAria}
                              className={`w-8 h-8 rounded-full flex items-center justify-center border transition-all active:scale-95 cursor-pointer shrink-0 ${
                                saved
                                  ? 'bg-[#FFB340]/18 border-[#FFB340]/45 text-[#9A5B00] dark:text-[#FFB340]'
                                  : 'bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.06] dark:hover:bg-white/[0.13] border-black/[0.06] dark:border-white/[0.09] text-[#6E6E73] dark:text-[#A1A1AA]'
                              }`}
                            >
                              <Bookmark
                                className={`w-3.5 h-3.5 ${saved ? 'fill-current' : ''}`}
                                aria-hidden="true"
                              />
                            </button>
                          );
                        })()}
                      </div>

                      {article.sourceUrl && /^https?:\/\//i.test(article.sourceUrl) && (
                        <a
                          href={article.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          data-testid="all-news-source-link"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold text-[#515154] dark:text-[#A1A1AA] hover:text-[#0A84FF] dark:hover:text-[#5AC8FA] transition-colors whitespace-nowrap"
                        >
                          <span>{t.home.originalSourceLink}</span>
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        </a>
                      )}
                    </div>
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
