import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  EyeOff,
  Heart,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import type {
  Club,
  Language,
  LeagueId,
  NewsArticle,
  StudioItem,
  TransferRumor,
} from '../types/portal';
import { CLUBS_BY_ID, LEAGUES } from '../data/catalog';
import { TRANSLATIONS } from '../data/translations';
import {
  buildPersonalizedFeed,
  filterClubs,
  normalizeKeyword,
} from '../utils/portalLogic';
import { normalizeBlacklistWord } from '../utils/spotlightSearch';
import { resolveClubDisplay } from '../utils/clubResolver';
import { ClubCrest } from './ClubCrest';
import { LiveEmptyState } from './LiveDataState';
import { NewsGridSkeleton } from './ui/Skeletons';

interface LeaguesClubsViewProps {
  lang: Language;
  clubs: Club[];
  articles: NewsArticle[];
  transfers: TransferRumor[];
  isLoading: boolean;
  error: string | null;
  onFetchLive: () => void;
  followedClubIds: string[];
  onToggleFollowClub: (clubId: string) => void;
  trackedKeywords: string[];
  onAddKeyword: (kw: string) => boolean;
  onRemoveKeyword: (kw: string) => void;
  blacklistKeywords: string[];
  blacklistHiddenCount: number;
  onAddBlacklistWord: (word: string) => boolean;
  onRemoveBlacklistWord: (word: string) => void;
  onResetBlacklistWords: () => void;
  onOpenArticle: (article: NewsArticle) => void;
  onOpenStudio: (item: StudioItem) => void;
}

export function LeaguesClubsView({
  lang,
  clubs,
  articles,
  transfers,
  isLoading,
  error,
  onFetchLive,
  followedClubIds,
  onToggleFollowClub,
  trackedKeywords,
  onAddKeyword,
  onRemoveKeyword,
  blacklistKeywords,
  blacklistHiddenCount,
  onAddBlacklistWord,
  onRemoveBlacklistWord,
  onResetBlacklistWords,
  onOpenArticle,
  onOpenStudio,
}: LeaguesClubsViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLeague, setSelectedLeague] = useState<LeagueId>('all');
  const [keywordInput, setKeywordInput] = useState('');
  const [keywordError, setKeywordError] = useState(false);
  const [isBlacklistOpen, setIsBlacklistOpen] = useState(false);
  const [blacklistInput, setBlacklistInput] = useState('');
  const [blacklistError, setBlacklistError] = useState(false);

  const t = TRANSLATIONS[lang];
  const leagueOrder: Exclude<LeagueId, 'all' | 'ucl'>[] = [
    'bundesliga',
    'premier-league',
    'la-liga',
    'serie-a',
    'ligue-1',
    'ekstraklasa',
  ];
  const domesticLeagues = leagueOrder
    .map((id) => LEAGUES.find((l) => l.id === id))
    .filter((l): l is NonNullable<typeof l> => Boolean(l));
  const visibleClubs = filterClubs(clubs, searchQuery, selectedLeague);
  const hasAnyLiveData = articles.length > 0 || transfers.length > 0;

  const myFeed = buildPersonalizedFeed(
    articles,
    transfers,
    CLUBS_BY_ID,
    followedClubIds,
    trackedKeywords
  );

  const handleKeywordSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeKeyword(keywordInput);
    if (!cleaned) {
      setKeywordError(true);
      return;
    }
    const added = onAddKeyword(cleaned);
    if (!added) {
      setKeywordError(true);
      return;
    }
    setKeywordInput('');
    setKeywordError(false);
  };

  const handleBlacklistSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeBlacklistWord(blacklistInput);
    if (!cleaned) {
      setBlacklistError(true);
      return;
    }
    const added = onAddBlacklistWord(cleaned);
    if (!added) {
      setBlacklistError(true);
      return;
    }
    setBlacklistInput('');
    setBlacklistError(false);
  };

  const groupedClubsByLeague = domesticLeagues
    .map((league) => ({
      league,
      clubs: visibleClubs.filter((club) => club.leagueId === league.id),
    }))
    .filter((group) => group.clubs.length > 0);

  const formatClubCount = (count: number) => {
    if (lang === 'en') {
      return `${count} ${count === 1 ? 'club' : 'clubs'}`;
    }
    if (count === 1) return '1 klub';
    if (count >= 2 && count <= 4) return `${count} kluby`;
    return `${count} klubów`;
  };

  return (
    <div className="space-y-10">
      {/* Header */}
      <div className="space-y-1.5">
        <h1 className="font-display font-bold text-3xl sm:text-4xl tracking-[-0.03em] text-[#1D1D1F] dark:text-[#F5F5F7]">
          {t.clubs.title}
        </h1>
        <p className="text-sm sm:text-base text-[#515154] dark:text-[#A1A1AA] max-w-2xl">
          {t.clubs.subtitle}
        </p>
      </div>

      {/* Top Controls: Club Search + Custom Keyword Tracker */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 rounded-[24px] glass-card p-6 space-y-3">
          <label
            htmlFor="club-search-input"
            className="block font-display font-semibold text-sm text-[#1D1D1F] dark:text-[#F5F5F7]"
          >
            {t.clubs.searchLabel}
          </label>
          <div className="relative">
            <Search
              className="w-4 h-4 text-[#86868B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="club-search-input"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.clubs.searchPlaceholder}
              className="w-full pl-10 pr-10 py-2.5 rounded-2xl bg-black/[0.04] dark:bg-white/[0.06] border border-black/[0.07] dark:border-white/[0.10] text-sm text-[#1D1D1F] dark:text-white placeholder:text-[#86868B] focus:border-[#0A84FF] focus:outline-none transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#86868B] hover:text-[#1D1D1F] dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        <div className="lg:col-span-6 rounded-[24px] glass-card p-6 space-y-3">
          <label
            htmlFor="keyword-tracker-input"
            className="block font-display font-semibold text-sm text-[#1D1D1F] dark:text-[#F5F5F7]"
          >
            {t.clubs.keywordTitle}
          </label>
          <form onSubmit={handleKeywordSubmit} className="flex items-center gap-2">
            <div className="relative flex-1">
              <Tag
                className="w-4 h-4 text-[#0A84FF] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="keyword-tracker-input"
                type="text"
                value={keywordInput}
                onChange={(e) => {
                  setKeywordInput(e.target.value);
                  if (keywordError) setKeywordError(false);
                }}
                placeholder={t.clubs.keywordPlaceholder}
                className="w-full pl-10 pr-3 py-2.5 rounded-2xl bg-black/[0.04] dark:bg-white/[0.06] border border-black/[0.07] dark:border-white/[0.10] text-sm text-[#1D1D1F] dark:text-white placeholder:text-[#86868B] focus:border-[#0A84FF] focus:outline-none transition-colors"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#0A84FF] hover:bg-[#0071E3] dark:hover:bg-[#2997FF] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>{t.clubs.addKeywordBtn}</span>
            </button>
          </form>

          {keywordError && (
            <p role="alert" className="text-xs text-[#D70039] dark:text-[#FF375F]">
              {t.clubs.keywordError}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {trackedKeywords.length === 0 ? (
              <p className="text-xs text-[#86868B]">{t.clubs.trackedEmpty}</p>
            ) : (
              trackedKeywords.map((kw) => (
                <button
                  key={kw}
                  type="button"
                  onClick={() => onRemoveKeyword(kw)}
                  aria-label={`Remove keyword ${kw}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#0A84FF]/10 hover:bg-[#0A84FF]/18 border border-[#0A84FF]/25 text-xs font-semibold text-[#0A84FF] cursor-pointer transition-colors"
                >
                  <span>{kw}</span>
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Expandable Apple Card: Custom Blacklist ("Nie chcę tego widzieć") */}
      <section
        aria-label={t.blacklist.cardTitle}
        data-testid="blacklist-card"
        className="rounded-[24px] glass-card overflow-hidden transition-all"
      >
        <button
          type="button"
          data-testid="blacklist-card-toggle"
          aria-expanded={isBlacklistOpen}
          onClick={() => setIsBlacklistOpen((prev) => !prev)}
          className="w-full px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-black/[0.025] dark:hover:bg-white/[0.03] transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <span className="w-10 h-10 rounded-2xl bg-[#FF375F]/12 dark:bg-[#FF375F]/16 border border-[#FF375F]/25 flex items-center justify-center text-[#D70039] dark:text-[#FF6482] shrink-0">
              <EyeOff className="w-4 h-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display font-bold text-base text-[#1D1D1F] dark:text-[#F5F5F7]">
                  {t.blacklist.cardTitle}
                </h2>
                <span className="font-mono-num text-[11px] font-semibold px-2 py-0.5 rounded-full bg-black/[0.05] dark:bg-white/[0.08] text-[#515154] dark:text-[#A1A1AA]">
                  {blacklistKeywords.length}
                </span>
                <span
                  data-testid="blacklist-hidden-count"
                  className={`font-mono-num text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                    blacklistHiddenCount > 0
                      ? 'bg-[#FF375F]/12 dark:bg-[#FF375F]/18 text-[#D70039] dark:text-[#FF6482]'
                      : 'bg-black/[0.04] dark:bg-white/[0.06] text-[#86868B]'
                  }`}
                >
                  {blacklistHiddenCount > 0
                    ? `${t.blacklist.hiddenBadgePrefix} ${blacklistHiddenCount}`
                    : t.blacklist.hiddenBadgeNone}
                </span>
              </div>
              <p className="text-xs text-[#6E6E73] dark:text-[#A1A1AA] mt-0.5 truncate">
                {t.blacklist.cardSubtitle}
              </p>
            </div>
          </div>

          <ChevronDown
            className={`w-4 h-4 text-[#86868B] shrink-0 transition-transform duration-200 ${
              isBlacklistOpen ? 'rotate-180 text-[#0A84FF]' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        {isBlacklistOpen && (
          <div
            data-testid="blacklist-card-body"
            className="px-6 pb-6 pt-3 border-t border-black/[0.06] dark:border-white/[0.08] space-y-4 animate-fade-in"
          >
            <form onSubmit={handleBlacklistSubmit} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="relative flex-1">
                <EyeOff
                  className="w-4 h-4 text-[#D70039] dark:text-[#FF6482] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="blacklist-keyword-input"
                  data-testid="blacklist-input"
                  type="text"
                  value={blacklistInput}
                  onChange={(e) => {
                    setBlacklistInput(e.target.value);
                    if (blacklistError) setBlacklistError(false);
                  }}
                  placeholder={t.blacklist.placeholder}
                  className="w-full pl-10 pr-3 py-2.5 rounded-2xl bg-black/[0.04] dark:bg-white/[0.06] border border-black/[0.07] dark:border-white/[0.10] text-sm text-[#1D1D1F] dark:text-white placeholder:text-[#86868B] focus:border-[#FF375F] focus:outline-none transition-colors"
                />
              </div>
              <button
                type="submit"
                data-testid="blacklist-add-btn"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[#D70039] hover:bg-[#B8002F] dark:bg-[#FF375F] dark:hover:bg-[#FF4F72] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>{t.blacklist.addBtn}</span>
              </button>
            </form>

            {blacklistError && (
              <p role="alert" className="text-xs text-[#D70039] dark:text-[#FF375F]">
                {t.blacklist.errorMsg}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                data-testid="blacklist-tags"
                className="flex flex-wrap items-center gap-2"
              >
                {blacklistKeywords.length === 0 ? (
                  <p className="text-xs text-[#86868B]">{t.blacklist.emptyMsg}</p>
                ) : (
                  blacklistKeywords.map((word) => (
                    <button
                      key={word}
                      type="button"
                      data-testid={`blacklist-tag-${word}`}
                      onClick={() => onRemoveBlacklistWord(word)}
                      aria-label={`Remove blocked keyword ${word}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FF375F]/10 hover:bg-[#FF375F]/18 border border-[#FF375F]/25 text-xs font-semibold text-[#D70039] dark:text-[#FF6482] cursor-pointer transition-colors"
                    >
                      <span>{word}</span>
                      <X className="w-3 h-3" aria-hidden="true" />
                    </button>
                  ))
                )}
              </div>

              <button
                type="button"
                data-testid="blacklist-reset-btn"
                onClick={onResetBlacklistWords}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6E6E73] dark:text-[#A1A1AA] hover:text-[#0A84FF] dark:hover:text-[#0A84FF] transition-colors cursor-pointer shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.blacklist.resetDefaultsBtn}</span>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* League Selector Cards */}
      <section aria-label={t.clubs.leaguesTitle} className="space-y-4">
        <h2 className="font-display font-bold text-xl tracking-[-0.02em] text-[#1D1D1F] dark:text-[#F5F5F7]">
          {t.clubs.leaguesTitle}
        </h2>
        <div className="relative -mx-4 px-4 sm:mx-0 sm:px-0">
          <div className="flex sm:grid sm:grid-cols-4 lg:grid-cols-7 gap-3 overflow-x-auto sm:overflow-visible no-scrollbar scroll-smooth scroll-fade-x sm:[mask-image:none] sm:[-webkit-mask-image:none] py-1 pr-6 sm:pr-0">
            <button
              type="button"
              onClick={() => setSelectedLeague('all')}
              aria-pressed={selectedLeague === 'all'}
              className={`min-w-[136px] sm:min-w-0 shrink-0 p-3.5 rounded-[18px] border text-left transition-all active:scale-[0.98] cursor-pointer ${
                selectedLeague === 'all'
                  ? 'bg-[#0A84FF] text-white border-[#0A84FF] shadow-[0_10px_24px_-10px_rgba(10,132,255,0.75)]'
                  : 'glass-card text-[#1D1D1F] dark:text-[#F5F5F7] hover:border-[#0A84FF]/40'
              }`}
            >
              <div className="font-display font-bold text-sm leading-tight">
                {t.clubs.allLeaguesCard}
              </div>
              <div
                className={`font-mono-num text-[11px] mt-1 ${
                  selectedLeague === 'all'
                    ? 'text-white/80'
                    : 'text-[#86868B] dark:text-[#8E8E93]'
                }`}
              >
                {formatClubCount(clubs.length)}
              </div>
            </button>

            {domesticLeagues.map((league) => {
              const count = clubs.filter((c) => c.leagueId === league.id).length;
              const active = selectedLeague === league.id;
              return (
                <button
                  key={league.id}
                  type="button"
                  onClick={() => setSelectedLeague(league.id)}
                  aria-pressed={active}
                  className={`min-w-[148px] sm:min-w-0 shrink-0 p-3.5 rounded-[18px] border text-left transition-all active:scale-[0.98] cursor-pointer ${
                    active
                      ? 'bg-[#0A84FF] text-white border-[#0A84FF] shadow-[0_10px_24px_-10px_rgba(10,132,255,0.75)]'
                      : 'glass-card text-[#1D1D1F] dark:text-[#F5F5F7] hover:border-[#0A84FF]/40'
                  }`}
                >
                  <div className="font-display font-bold text-sm leading-tight truncate">
                    {league.name[lang]}
                  </div>
                  <div
                    className={`font-mono-num text-[11px] mt-1 ${
                      active
                        ? 'text-white/80'
                        : 'text-[#86868B] dark:text-[#8E8E93]'
                    }`}
                  >
                    {formatClubCount(count)}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Club Picker Grouped Cleanly By League */}
      <section aria-label="Clubs list" className="space-y-7">
        {groupedClubsByLeague.length === 0 ? (
          <div className="rounded-[24px] glass-card p-8 text-center text-sm text-[#515154] dark:text-[#A1A1AA]">
            {t.clubs.noClubsMatch}
          </div>
        ) : (
          <div data-testid="clubs-grid" className="space-y-7">
            {groupedClubsByLeague.map(({ league, clubs: leagueClubs }) => {
              const followedInLeague = leagueClubs.filter((c) =>
                followedClubIds.includes(c.id)
              ).length;

              return (
                <div
                  key={league.id}
                  data-testid={`club-league-group-${league.id}`}
                  className="space-y-3.5"
                >
                  <div className="flex items-center justify-between gap-2 px-1">
                    <div className="flex items-center gap-2.5">
                      <h3 className="font-display font-bold text-lg tracking-[-0.02em] text-[#1D1D1F] dark:text-[#F5F5F7]">
                        {league.name[lang]}
                      </h3>
                      <span className="font-mono-num text-[11px] font-semibold text-[#86868B] dark:text-[#8E8E93]">
                        {formatClubCount(leagueClubs.length)}
                      </span>
                    </div>
                    {followedInLeague > 0 && (
                      <span className="inline-flex items-center gap-1 font-mono-num text-[11px] font-semibold text-[#0A84FF]">
                        <Heart className="w-3 h-3 fill-[#0A84FF]" aria-hidden="true" />
                        <span>{followedInLeague}</span>
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {leagueClubs.map((club) => {
                      const followed = followedClubIds.includes(club.id);
                      return (
                        <div
                          key={club.id}
                          className={`rounded-[22px] glass-card p-4 flex items-center justify-between gap-3 transition-all duration-150 hover:-translate-y-0.5 ${
                            followed
                              ? 'ring-1 ring-[#0A84FF]/55 dark:ring-[#0A84FF]/60'
                              : ''
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <ClubCrest club={club} size="md" />
                            <div className="min-w-0">
                              <div className="font-display font-bold text-[15px] leading-tight text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                                {club.name}
                              </div>
                              <div className="text-xs text-[#86868B] dark:text-[#8E8E93] truncate mt-0.5">
                                {club.stadium}
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => onToggleFollowClub(club.id)}
                            aria-pressed={followed}
                            aria-label={`${
                              followed ? t.clubs.followingBtn : t.clubs.followBtn
                            } ${club.name}`}
                            className={`w-10 h-10 rounded-full border inline-flex items-center justify-center transition-all shrink-0 cursor-pointer ${
                              followed
                                ? 'bg-[#0A84FF] text-white border-[#0A84FF] shadow-[0_6px_16px_-6px_rgba(10,132,255,0.75)]'
                                : 'bg-black/[0.04] dark:bg-white/[0.06] text-[#86868B] dark:text-[#A1A1AA] border-black/[0.06] dark:border-white/[0.10] hover:text-[#0A84FF] hover:border-[#0A84FF]/50'
                            }`}
                          >
                            <Heart
                              className={`w-4 h-4 ${followed ? 'fill-white' : ''}`}
                              aria-hidden="true"
                            />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* LIVE "MY FEED" PREVIEW SECTION */}
      <section
        aria-label={t.clubs.myFeedTitle}
        className="pt-8 border-t border-black/[0.07] dark:border-white/[0.08] space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="font-display font-bold text-2xl sm:text-3xl tracking-[-0.025em] text-[#1D1D1F] dark:text-[#F5F5F7]">
              {t.clubs.myFeedTitle}
            </h2>
            <p className="text-sm text-[#515154] dark:text-[#A1A1AA] mt-0.5">
              {t.clubs.myFeedSubtitle}
            </p>
          </div>
          {hasAnyLiveData && (
            <span
              data-testid="my-feed-count"
              className="font-mono-num text-xs text-[#0A84FF] font-semibold"
            >
              {myFeed.length}{' '}
              {lang === 'pl' ? 'dopasowanych raportów' : 'matched reports'}
            </span>
          )}
        </div>

        {isLoading && !hasAnyLiveData ? (
          <NewsGridSkeleton count={3} />
        ) : !hasAnyLiveData ? (
          <LiveEmptyState
            lang={lang}
            section="feed"
            error={error}
            isLoading={isLoading}
            onFetchLive={onFetchLive}
          />
        ) : myFeed.length === 0 ? (
          <div className="rounded-[24px] glass-card p-10 text-center space-y-2">
            <h3 className="font-display font-bold text-xl text-[#1D1D1F] dark:text-white">
              {t.clubs.myFeedEmptyTitle}
            </h3>
            <p className="text-sm text-[#515154] dark:text-[#A1A1AA] max-w-md mx-auto">
              {t.clubs.myFeedEmptyDesc}
            </p>
          </div>
        ) : (
          <div
            data-testid="my-feed-list"
            className="grid grid-cols-1 md:grid-cols-2 gap-4"
          >
            {myFeed.map((entry) => {
              if (entry.kind === 'news' && entry.news) {
                const art = entry.news;
                return (
                  <article
                    key={entry.id}
                    className="rounded-[24px] glass-card p-6 flex flex-col justify-between gap-4 card-interactive"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-[#0A84FF] font-semibold">
                          {entry.matchedReason[lang]}
                        </span>
                        <span className="font-mono-num text-[#86868B]">
                          {art.publishedAgo[lang]}
                        </span>
                      </div>
                      <h3 className="font-display font-bold text-xl leading-snug text-[#1D1D1F] dark:text-white">
                        {art.title[lang]}
                      </h3>
                      <p className="text-xs sm:text-sm text-[#515154] dark:text-[#A1A1AA] line-clamp-2">
                        {art.teaser[lang]}
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-black/[0.06] dark:border-white/[0.08]">
                      <button
                        type="button"
                        onClick={() => onOpenArticle(art)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0A84FF] hover:underline cursor-pointer"
                      >
                        <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{t.clubs.openArticle}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenStudio({ type: 'news', data: art })}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/[0.05] hover:bg-[#0A84FF] hover:text-white dark:bg-white/[0.08] dark:hover:bg-[#0A84FF] text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] transition-colors cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{t.clubs.openStudio}</span>
                      </button>
                    </div>
                  </article>
                );
              }

              if (entry.kind === 'transfer' && entry.transfer) {
                const tr = entry.transfer;
                const fromClub = resolveClubDisplay(
                  tr.fromClubId,
                  tr.fromClub,
                  CLUBS_BY_ID,
                  lang
                );
                const toClub = resolveClubDisplay(
                  tr.toClubId,
                  tr.toClub,
                  CLUBS_BY_ID,
                  lang
                );
                return (
                  <article
                    key={entry.id}
                    className="rounded-[24px] glass-card p-6 flex flex-col justify-between gap-4 card-interactive"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-[#9A5B00] dark:text-[#FFB340] font-semibold">
                          {entry.matchedReason[lang]}
                        </span>
                        <span className="font-mono-num text-[#86868B]">
                          {tr.reliability}/10 · {tr.fee[lang]}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-display font-bold text-xl text-[#1D1D1F] dark:text-white">
                          {tr.playerName}
                        </h3>
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#515154] dark:text-[#A1A1AA]">
                          <span>{fromClub.shortName}</span>
                          <ArrowRight className="w-3.5 h-3.5 text-[#0A84FF]" aria-hidden="true" />
                          <span className="text-[#1D1D1F] dark:text-white">{toClub.shortName}</span>
                        </span>
                      </div>

                      <p className="text-xs sm:text-sm text-[#515154] dark:text-[#A1A1AA]">
                        {tr.sourceNote[lang]}
                      </p>
                    </div>

                    <div className="flex items-center justify-end pt-3 border-t border-black/[0.06] dark:border-white/[0.08]">
                      <button
                        type="button"
                        onClick={() => onOpenStudio({ type: 'transfer', data: tr })}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-black/[0.05] hover:bg-[#0A84FF] hover:text-white dark:bg-white/[0.08] dark:hover:bg-[#0A84FF] text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] transition-colors cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{t.clubs.openStudio}</span>
                      </button>
                    </div>
                  </article>
                );
              }

              return null;
            })}
          </div>
        )}
      </section>
    </div>
  );
}
