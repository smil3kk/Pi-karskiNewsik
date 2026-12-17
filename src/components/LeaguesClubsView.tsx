import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  BookOpen,
  Heart,
  Plus,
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
import { CLUBS_BY_ID, LEAGUES } from '../data/mockData';
import { TRANSLATIONS } from '../data/translations';
import {
  buildPersonalizedFeed,
  filterClubs,
  normalizeKeyword,
} from '../utils/portalLogic';
import { resolveTransferClubDisplay } from '../utils/transferMapper';
import { ClubCrest } from './ClubCrest';

interface LeaguesClubsViewProps {
  lang: Language;
  clubs: Club[];
  articles: NewsArticle[];
  transfers: TransferRumor[];
  followedClubIds: string[];
  onToggleFollowClub: (clubId: string) => void;
  trackedKeywords: string[];
  onAddKeyword: (kw: string) => boolean;
  onRemoveKeyword: (kw: string) => void;
  onOpenArticle: (article: NewsArticle) => void;
  onOpenStudio: (item: StudioItem) => void;
}

export function LeaguesClubsView({
  lang,
  clubs,
  articles,
  transfers,
  followedClubIds,
  onToggleFollowClub,
  trackedKeywords,
  onAddKeyword,
  onRemoveKeyword,
  onOpenArticle,
  onOpenStudio,
}: LeaguesClubsViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLeague, setSelectedLeague] = useState<LeagueId>('all');
  const [keywordInput, setKeywordInput] = useState('');
  const [keywordError, setKeywordError] = useState(false);

  const t = TRANSLATIONS[lang];
  const domesticLeagues = LEAGUES.filter((l) => l.id !== 'ucl');
  const visibleClubs = filterClubs(clubs, searchQuery, selectedLeague);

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
        <h1 className="font-display font-extrabold uppercase text-3xl sm:text-4xl tracking-tight text-white">
          {t.clubs.title}
        </h1>
        <p className="text-sm sm:text-base text-slate-400 max-w-2xl">
          {t.clubs.subtitle}
        </p>
      </div>

      {/* Top Controls: Club Search + Custom Keyword Tracker */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Club Search */}
        <div className="lg:col-span-6 rounded-2xl bg-[#111520] border border-white/10 p-5 space-y-3">
          <label
            htmlFor="club-search-input"
            className="block font-display font-bold uppercase tracking-wider text-sm text-slate-200"
          >
            {t.clubs.searchLabel}
          </label>
          <div className="relative">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="club-search-input"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.clubs.searchPlaceholder}
              className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-[#07090E] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:border-[#C6FF00] focus:outline-none transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Custom Tracked Keywords */}
        <div className="lg:col-span-6 rounded-2xl bg-[#111520] border border-white/10 p-5 space-y-3">
          <label
            htmlFor="keyword-tracker-input"
            className="block font-display font-bold uppercase tracking-wider text-sm text-slate-200"
          >
            {t.clubs.keywordTitle}
          </label>
          <form onSubmit={handleKeywordSubmit} className="flex items-center gap-2">
            <div className="relative flex-1">
              <Tag
                className="w-4 h-4 text-[#00E5FF] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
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
                className="w-full pl-10 pr-3 py-2.5 rounded-xl bg-[#07090E] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:border-[#C6FF00] focus:outline-none transition-colors"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#C6FF00] hover:bg-[#d6ff3d] text-[#07090E] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>{t.clubs.addKeywordBtn}</span>
            </button>
          </form>

          {keywordError && (
            <p role="alert" className="text-xs text-[#FF6B63]">
              {t.clubs.keywordError}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {trackedKeywords.length === 0 ? (
              <p className="text-xs text-slate-500">{t.clubs.trackedEmpty}</p>
            ) : (
              trackedKeywords.map((kw) => (
                <span
                  key={kw}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#00E5FF]/10 border border-[#00E5FF]/30 text-xs font-semibold text-[#00E5FF]"
                >
                  <span>{kw}</span>
                  <button
                    type="button"
                    onClick={() => onRemoveKeyword(kw)}
                    aria-label={`Remove keyword ${kw}`}
                    className="hover:text-white transition-colors cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))
            )}
          </div>
        </div>
      </section>

      {/* League Selector Cards — smooth horizontal swipe with edge fade on mobile, grid on sm+ */}
      <section aria-label={t.clubs.leaguesTitle} className="space-y-4">
        <h2 className="font-display font-bold uppercase text-xl tracking-tight text-white">
          {t.clubs.leaguesTitle}
        </h2>
        <div className="relative -mx-4 px-4 sm:mx-0 sm:px-0">
          <div className="flex sm:grid sm:grid-cols-4 lg:grid-cols-7 gap-3 overflow-x-auto sm:overflow-visible no-scrollbar scroll-smooth scroll-fade-x sm:[mask-image:none] sm:[-webkit-mask-image:none] py-1 pr-6 sm:pr-0">
            <button
              type="button"
              onClick={() => setSelectedLeague('all')}
              aria-pressed={selectedLeague === 'all'}
              className={`min-w-[136px] sm:min-w-0 shrink-0 p-3.5 rounded-xl border text-left transition-all active:scale-[0.98] cursor-pointer ${
                selectedLeague === 'all'
                  ? 'bg-[#C6FF00] text-[#07090E] border-[#C6FF00] shadow-[0_0_20px_-8px_rgba(198,255,0,0.8)]'
                  : 'bg-[#111520] text-slate-200 border-white/10 hover:border-white/25'
              }`}
            >
              <div className="font-display font-extrabold uppercase text-base leading-tight">
                {t.clubs.allLeaguesCard}
              </div>
              <div
                className={`font-mono-num text-[11px] mt-1 ${
                  selectedLeague === 'all' ? 'text-[#07090E]/75' : 'text-slate-400'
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
                  className={`min-w-[148px] sm:min-w-0 shrink-0 p-3.5 rounded-xl border text-left transition-all active:scale-[0.98] cursor-pointer ${
                    active
                      ? 'bg-[#C6FF00] text-[#07090E] border-[#C6FF00] shadow-[0_0_20px_-8px_rgba(198,255,0,0.8)]'
                      : 'bg-[#111520] text-slate-200 border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-display font-extrabold uppercase text-base leading-tight truncate">
                      {league.name[lang]}
                    </span>
                  </div>
                  <div
                    className={`font-mono-num text-[11px] mt-1 ${
                      active ? 'text-[#07090E]/75' : 'text-slate-400'
                    }`}
                  >
                    {formatClubCount(count)}
                  </div>
                </button>
              );
            })}
          </div>
          <div
            aria-hidden="true"
            className="sm:hidden pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-[#07090E] to-transparent"
          />
        </div>
      </section>

      {/* Club Grid */}
      <section aria-label="Clubs list">
        {visibleClubs.length === 0 ? (
          <div className="rounded-2xl bg-[#111520] border border-white/10 p-8 text-center text-sm text-slate-400">
            {t.clubs.noClubsMatch}
          </div>
        ) : (
          <div
            data-testid="clubs-grid"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
          >
            {visibleClubs.map((club) => {
              const followed = followedClubIds.includes(club.id);
              return (
                <div
                  key={club.id}
                  className={`rounded-2xl bg-[#111520] border p-4 flex items-center justify-between gap-3 transition-all duration-150 hover:-translate-y-0.5 ${
                    followed
                      ? 'border-[#C6FF00]/45 bg-[#151B28]'
                      : 'border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <ClubCrest club={club} size="md" />
                    <div className="min-w-0">
                      <div className="font-display font-bold uppercase text-lg leading-tight text-white truncate">
                        {club.name}
                      </div>
                      <div className="text-xs text-slate-400 truncate mt-0.5">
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
                    className={`min-w-[40px] min-h-[40px] px-2.5 rounded-xl border inline-flex items-center justify-center gap-1.5 text-xs font-bold transition-colors shrink-0 cursor-pointer ${
                      followed
                        ? 'bg-[#C6FF00] text-[#07090E] border-[#C6FF00]'
                        : 'bg-[#07090E] text-slate-300 border-white/15 hover:border-[#C6FF00]/60 hover:text-[#C6FF00]'
                    }`}
                  >
                    <Heart
                      className={`w-4 h-4 ${followed ? 'fill-[#07090E]' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* LIVE "MY FEED" PREVIEW SECTION */}
      <section
        aria-label={t.clubs.myFeedTitle}
        className="pt-8 border-t border-white/10 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="font-display font-extrabold uppercase text-2xl sm:text-3xl tracking-tight text-white">
              {t.clubs.myFeedTitle}
            </h2>
            <p className="text-sm text-slate-400 mt-0.5">
              {t.clubs.myFeedSubtitle}
            </p>
          </div>
          <span
            data-testid="my-feed-count"
            className="font-mono-num text-xs text-[#C6FF00] font-semibold"
          >
            {myFeed.length}{' '}
            {lang === 'pl' ? 'dopasowanych raportów' : 'matched reports'}
          </span>
        </div>

        {myFeed.length === 0 ? (
          <div className="rounded-2xl bg-[#111520] border border-white/10 p-10 text-center space-y-2">
            <h3 className="font-display font-bold uppercase text-xl text-white">
              {t.clubs.myFeedEmptyTitle}
            </h3>
            <p className="text-sm text-slate-400 max-w-md mx-auto">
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
                    className="rounded-2xl bg-[#111520] border border-white/10 hover:border-white/25 p-5 flex flex-col justify-between gap-4 transition-all"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-[#00E5FF] font-semibold">
                          {entry.matchedReason[lang]}
                        </span>
                        <span className="font-mono-num text-slate-400">
                          {art.publishedAgo[lang]}
                        </span>
                      </div>
                      <h3 className="font-display font-extrabold uppercase text-xl leading-tight text-white">
                        {art.title[lang]}
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-400 line-clamp-2">
                        {art.teaser[lang]}
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-white/[0.07]">
                      <button
                        type="button"
                        onClick={() => onOpenArticle(art)}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-[#C6FF00] hover:underline cursor-pointer"
                      >
                        <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{t.clubs.openArticle}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenStudio({ type: 'news', data: art })}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-xs font-semibold text-slate-200 cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-[#C6FF00]" aria-hidden="true" />
                        <span>{t.clubs.openStudio}</span>
                      </button>
                    </div>
                  </article>
                );
              }

              if (entry.kind === 'transfer' && entry.transfer) {
                const tr = entry.transfer;
                const fromClub = resolveTransferClubDisplay(
                  tr.fromClubId,
                  tr.fromClub,
                  CLUBS_BY_ID,
                  lang
                );
                const toClub = resolveTransferClubDisplay(
                  tr.toClubId,
                  tr.toClub,
                  CLUBS_BY_ID,
                  lang
                );
                return (
                  <article
                    key={entry.id}
                    className="rounded-2xl bg-[#111520] border border-white/10 hover:border-white/25 p-5 flex flex-col justify-between gap-4 transition-all"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-[#C6FF00] font-semibold">
                          {entry.matchedReason[lang]}
                        </span>
                        <span className="font-mono-num text-slate-400">
                          {tr.reliability}/10 · {tr.fee[lang]}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-display font-extrabold uppercase text-xl text-white">
                          {tr.playerName}
                        </h3>
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                          <span>{fromClub?.shortName}</span>
                          <ArrowRight className="w-3.5 h-3.5 text-[#C6FF00]" aria-hidden="true" />
                          <span className="text-white">{toClub?.shortName}</span>
                        </span>
                      </div>

                      <p className="text-xs sm:text-sm text-slate-400">
                        {tr.sourceNote[lang]}
                      </p>
                    </div>

                    <div className="flex items-center justify-end pt-3 border-t border-white/[0.07]">
                      <button
                        type="button"
                        onClick={() => onOpenStudio({ type: 'transfer', data: tr })}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-[#C6FF00] hover:text-[#07090E] text-xs font-semibold text-slate-200 transition-colors cursor-pointer"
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
