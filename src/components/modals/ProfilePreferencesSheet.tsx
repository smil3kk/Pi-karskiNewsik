import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Bookmark,
  BookOpen,
  Check,
  ExternalLink,
  EyeOff,
  Film,
  Flag,
  Heart,
  Link2,
  Lock,
  Play,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Tag,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { SocialLinksBar } from '../SocialLinksBar';
import type {
  Club,
  ClubDirectoryGroupId,
  Language,
  NewsArticle,
  ProfileSheetTab,
  StudioItem,
  TransferRumor,
  YouTubeChannelConfig,
} from '../../types/portal';
import {
  DEFAULT_GOAL_SITE_URL,
  DEFAULT_OFFICIAL_YOUTUBE_CHANNELS,
} from '../../../services/videoHighlights';
import {
  CLUBS_BY_ID,
  CLUB_DIRECTORY_GROUPS,
  getClubLocalizedName,
  LEAGUES_BY_ID,
} from '../../data/catalog';
import { TRANSLATIONS } from '../../data/translations';
import { filterClubs, normalizeKeyword } from '../../utils/portalLogic';
import { normalizeBlacklistWord } from '../../utils/spotlightSearch';
import { resolveClubDisplay } from '../../utils/clubResolver';
import type { SavedBookmarkItem } from '../../utils/readerBookmarks';
import { ClubCrest } from '../ClubCrest';
import { LeagueLogo } from '../LeagueLogo';

interface ProfilePreferencesSheetProps {
  isOpen: boolean;
  activeTab: ProfileSheetTab;
  onSelectTab: (tab: ProfileSheetTab) => void;
  onClose: () => void;
  lang: Language;
  clubs: Club[];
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
  bookmarks: SavedBookmarkItem[];
  onOpenArticle: (article: NewsArticle) => void;
  onOpenTransfer: (transfer: TransferRumor) => void;
  onOpenStudio: (item: StudioItem) => void;
  onRemoveBookmark: (id: string) => void;
  onClearAllBookmarks: () => void;
  customGoalSiteUrl?: string;
  onSaveCustomGoalSiteUrl?: (url: string) => boolean;
  customYouTubeChannels?: YouTubeChannelConfig[];
  onAddYouTubeChannel?: (idOrUrl: string, name?: string) => boolean;
  onRemoveYouTubeChannel?: (channelId: string) => void;
  onRequestAdminAccess?: () => Promise<void> | void;
  canPromptPwaInstall?: boolean;
  isPwaInstalled?: boolean;
  isIosDevice?: boolean;
  onPromptPwaInstall?: () => Promise<boolean> | void;
}

export function ProfilePreferencesSheet({
  isOpen,
  activeTab,
  onSelectTab,
  onClose,
  lang,
  clubs,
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
  bookmarks,
  onOpenArticle,
  onOpenTransfer,
  onOpenStudio,
  onRemoveBookmark,
  onClearAllBookmarks,
  customGoalSiteUrl = '',
  onSaveCustomGoalSiteUrl,
  customYouTubeChannels = [],
  onAddYouTubeChannel,
  onRemoveYouTubeChannel,
  onRequestAdminAccess,
  canPromptPwaInstall = false,
  isPwaInstalled = false,
  isIosDevice = false,
  onPromptPwaInstall,
}: ProfilePreferencesSheetProps) {
  const t = TRANSLATIONS[lang];

  const [clubSearch, setClubSearch] = useState('');
  const [selectedGroup, setSelectedGroup] = useState<ClubDirectoryGroupId | 'all'>('all');
  const [keywordInput, setKeywordInput] = useState('');
  const [keywordError, setKeywordError] = useState(false);
  const [blacklistInput, setBlacklistInput] = useState('');
  const [blacklistError, setBlacklistError] = useState(false);
  const [bookmarkFilter, setBookmarkFilter] = useState<'all' | 'news' | 'transfer'>('all');
  const [goalSiteInput, setGoalSiteInput] = useState(customGoalSiteUrl);
  const [goalSiteError, setGoalSiteError] = useState(false);
  const [ytChannelInput, setYtChannelInput] = useState('');
  const [ytChannelNameInput, setYtChannelNameInput] = useState('');
  const [ytChannelError, setYtChannelError] = useState(false);
  const [isCheckingAdmin, setIsCheckingAdmin] = useState(false);
  const [showIosInstallTip, setShowIosInstallTip] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setGoalSiteInput(customGoalSiteUrl);
      setGoalSiteError(false);
    }
  }, [isOpen, customGoalSiteUrl]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  const followedSet = useMemo(() => new Set(followedClubIds), [followedClubIds]);

  const followedClubsList = useMemo(
    () =>
      followedClubIds
        .map((id) => CLUBS_BY_ID[id])
        .filter((club): club is Club => Boolean(club)),
    [followedClubIds]
  );

  const visibleClubs = useMemo(
    () => filterClubs(clubs, clubSearch, selectedGroup),
    [clubs, clubSearch, selectedGroup]
  );

  const groupedClubs = useMemo(
    () =>
      CLUB_DIRECTORY_GROUPS.map((group) => ({
        group,
        clubs: visibleClubs.filter((club) => club.directoryGroup === group.id),
      })).filter((entry) => entry.clubs.length > 0),
    [visibleClubs]
  );

  const bookmarkCounts = useMemo(
    () => ({
      all: bookmarks.length,
      news: bookmarks.filter((b) => b.kind === 'news').length,
      transfer: bookmarks.filter((b) => b.kind === 'transfer').length,
    }),
    [bookmarks]
  );

  const visibleBookmarks = useMemo(() => {
    if (bookmarkFilter === 'all') return bookmarks;
    return bookmarks.filter((b) => b.kind === bookmarkFilter);
  }, [bookmarks, bookmarkFilter]);

  const handleKeywordSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeKeyword(keywordInput);
    if (!cleaned || !onAddKeyword(cleaned)) {
      setKeywordError(true);
      return;
    }
    setKeywordInput('');
    setKeywordError(false);
  };

  const handleBlacklistSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeBlacklistWord(blacklistInput);
    if (!cleaned || !onAddBlacklistWord(cleaned)) {
      setBlacklistError(true);
      return;
    }
    setBlacklistInput('');
    setBlacklistError(false);
  };

  const handleGoalSiteSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!onSaveCustomGoalSiteUrl) return;
    const ok = onSaveCustomGoalSiteUrl(goalSiteInput);
    if (!ok) {
      setGoalSiteError(true);
      return;
    }
    setGoalSiteError(false);
  };

  const handleYouTubeChannelSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!onAddYouTubeChannel) return;
    const ok = onAddYouTubeChannel(ytChannelInput, ytChannelNameInput);
    if (!ok) {
      setYtChannelError(true);
      return;
    }
    setYtChannelInput('');
    setYtChannelNameInput('');
    setYtChannelError(false);
  };

  const sheetTabs: Array<{
    id: ProfileSheetTab;
    label: string;
    shortLabel: string;
    count: number;
    icon: typeof Heart;
  }> = [
    {
      id: 'clubs',
      label: lang === 'pl' ? 'Kluby' : 'Clubs',
      shortLabel: lang === 'pl' ? 'Kluby' : 'Clubs',
      count: followedClubIds.length,
      icon: Heart,
    },
    {
      id: 'blacklist',
      label: lang === 'pl' ? 'Ukryte' : 'Muted',
      shortLabel: lang === 'pl' ? 'Ukryte' : 'Muted',
      count: blacklistKeywords.length,
      icon: EyeOff,
    },
    {
      id: 'bookmarks',
      label: lang === 'pl' ? 'Zapisane' : 'Saved',
      shortLabel: lang === 'pl' ? 'Zapisane' : 'Saved',
      count: bookmarks.length,
      icon: Bookmark,
    },
    {
      id: 'video',
      label: lang === 'pl' ? 'Wideo' : 'Video',
      shortLabel: lang === 'pl' ? 'Wideo' : 'Video',
      count:
        DEFAULT_OFFICIAL_YOUTUBE_CHANNELS.length + customYouTubeChannels.length,
      icon: Play,
    },
  ];

  const blacklistSuggestions =
    lang === 'pl'
      ? ['plotki', 'kontuzja', 'sędzia', 'VAR', 'wywiad']
      : ['gossip', 'injury', 'referee', 'VAR', 'interview'];

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-end sm:items-stretch sm:justify-end"
          role="dialog"
          aria-modal="true"
          aria-label={lang === 'pl' ? 'Profil i preferencje' : 'Profile & Preferences'}
          data-testid="profile-preferences-sheet"
        >
          {/* Translucent Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            onClick={onClose}
            className="fixed inset-0 bg-black/45 dark:bg-black/68 backdrop-blur-sm"
            aria-hidden="true"
          />

          {/* Spacious Apple Frosted-Glass Sheet (Bottom Sheet on Mobile, Right Sheet on Desktop) */}
          <motion.aside
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 w-full sm:max-w-[560px] max-h-[92dvh] sm:max-h-none sm:h-full flex flex-col rounded-t-[28px] sm:rounded-none bg-white/95 dark:bg-[#0C0D14]/95 backdrop-blur-3xl border-t sm:border-t-0 sm:border-l border-black/[0.08] dark:border-white/[0.11] shadow-[-24px_0_64px_-20px_rgba(0,0,0,0.45)] overflow-hidden will-change-transform"
          >
            {/* Mobile iOS Bottom-Sheet Drag Handle */}
            <div
              className="sm:hidden flex justify-center pt-2.5 pb-0.5 shrink-0"
              aria-hidden="true"
            >
              <span
                data-testid="sheet-drag-handle"
                className="w-10 h-1 rounded-full bg-black/20 dark:bg-white/20"
              />
            </div>

            {/* Header + 3 Inner Tabs */}
            <div className="px-5 sm:px-6 pt-3.5 sm:pt-5 pb-4 border-b border-black/[0.07] dark:border-white/[0.08] space-y-4 shrink-0">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-2xl bg-[#0A84FF]/12 dark:bg-[#0A84FF]/18 border border-[#0A84FF]/25 flex items-center justify-center text-[#0A84FF] shrink-0">
                    <User className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="font-display font-bold text-xl tracking-[-0.02em] text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                      {lang === 'pl' ? 'Profil i preferencje' : 'Profile & Preferences'}
                    </h2>
                    <p className="text-xs text-[#6E6E73] dark:text-[#98989D] flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono-num tabular-nums">
                        {followedClubIds.length}{' '}
                        {lang === 'pl' ? 'drużyn' : 'teams'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num tabular-nums">
                        {blacklistKeywords.length}{' '}
                        {lang === 'pl' ? 'ukrytych słów' : 'muted terms'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num tabular-nums">
                        {bookmarks.length}{' '}
                        {lang === 'pl' ? 'zapisanych' : 'saved'}
                      </span>
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  data-testid="profile-sheet-close"
                  onClick={onClose}
                  aria-label={lang === 'pl' ? 'Zamknij panel preferencji' : 'Close preferences'}
                  className="w-10 h-10 rounded-full flex items-center justify-center bg-black/[0.05] hover:bg-black/[0.10] dark:bg-white/[0.08] dark:hover:bg-white/[0.15] text-[#1D1D1F] dark:text-[#F5F5F7] transition-colors active:scale-95 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              {/* 4 Clean Apple Segmented Inner Tabs */}
              <div
                role="tablist"
                aria-label={lang === 'pl' ? 'Sekcje profilu' : 'Profile sections'}
                className="grid grid-cols-4 gap-1 p-1 rounded-[16px] bg-black/[0.045] dark:bg-white/[0.06] border border-black/[0.05] dark:border-white/[0.08]"
              >
                {sheetTabs.map((tab) => {
                  const Icon = tab.icon;
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      data-testid={`profile-tab-${tab.id}`}
                      aria-selected={active}
                      onClick={() => onSelectTab(tab.id)}
                      className={`relative min-h-[40px] px-1.5 sm:px-2.5 py-2 rounded-[12px] text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1 sm:gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[#0A84FF] text-white shadow-[0_6px_16px_-6px_rgba(10,132,255,0.75)]'
                          : 'text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0 hidden sm:block" aria-hidden="true" />
                      <span className="truncate">{tab.shortLabel}</span>
                      <span
                        className={`font-mono-num tabular-nums text-[10px] sm:text-[11px] ${
                          active ? 'text-white/85' : 'text-[#86868B] dark:text-[#71717A]'
                        }`}
                      >
                        {tab.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Scrollable Tab Body */}
            <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-6">
              {/* TAB 1: MOJE KLUBY */}
              {activeTab === 'clubs' && (
                <div className="space-y-6" data-testid="profile-panel-clubs">
                  {/* Currently Followed Strip (quick overview + 1-tap remove) */}
                  {followedClubsList.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs text-[#6E6E73] dark:text-[#98989D]">
                        <span className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                          {lang === 'pl' ? 'Obserwowane drużyny' : 'Followed teams'}
                        </span>
                        <span className="font-mono-num tabular-nums">
                          {followedClubsList.length} / {clubs.length}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {followedClubsList.map((club) => {
                          const label = getClubLocalizedName(club, lang);
                          return (
                            <button
                              key={club.id}
                              type="button"
                              onClick={() => onToggleFollowClub(club.id)}
                              aria-label={`${lang === 'pl' ? 'Usuń z obserwowanych' : 'Unfollow'} ${label}`}
                              className="inline-flex items-center gap-1.5 pl-2 pr-2.5 py-1.5 rounded-xl bg-[#0A84FF]/10 dark:bg-[#0A84FF]/16 border border-[#0A84FF]/28 text-xs font-semibold text-[#0055B3] dark:text-[#7CC4FF] hover:bg-[#FF375F]/12 hover:border-[#FF375F]/35 hover:text-[#D70039] dark:hover:text-[#FF6482] transition-colors active:scale-[0.98] cursor-pointer"
                            >
                              <ClubCrest club={club} size="xs" />
                              <span>{label}</span>
                              <X className="w-3 h-3 opacity-70" aria-hidden="true" />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Instant Club Search + League/Group Filter Bar */}
                  <div className="space-y-3">
                    <div className="relative">
                      <Search
                        className="w-4 h-4 text-[#86868B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        type="search"
                        value={clubSearch}
                        onChange={(e) => setClubSearch(e.target.value)}
                        data-testid="profile-club-search"
                        placeholder={
                          lang === 'pl'
                            ? `Szukaj wśród ${clubs.length} klubów i reprezentacji…`
                            : `Search ${clubs.length} clubs & national teams…`
                        }
                        className="w-full h-11 pl-10 pr-9 rounded-2xl bg-black/[0.04] dark:bg-white/[0.06] border border-black/[0.08] dark:border-white/[0.10] text-sm text-[#1D1D1F] dark:text-[#F5F5F7] placeholder:text-[#86868B] focus:outline-none focus:ring-2 focus:ring-[#0A84FF]/50 focus:border-[#0A84FF]"
                      />
                      {clubSearch && (
                        <button
                          type="button"
                          onClick={() => setClubSearch('')}
                          aria-label={lang === 'pl' ? 'Wyczyść wyszukiwanie' : 'Clear search'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full flex items-center justify-center text-[#86868B] hover:text-[#1D1D1F] dark:hover:text-white cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>

                    {/* Scrollable Group Filter Controls */}
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1">
                      <button
                        type="button"
                        onClick={() => setSelectedGroup('all')}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                          selectedGroup === 'all'
                            ? 'bg-[#1D1D1F] text-white dark:bg-[#F5F5F7] dark:text-[#050507]'
                            : 'bg-black/[0.045] dark:bg-white/[0.06] text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
                        }`}
                      >
                        {lang === 'pl' ? 'Wszystkie' : 'All'}{' '}
                        <span className="font-mono-num tabular-nums opacity-75">
                          {clubs.length}
                        </span>
                      </button>

                      {CLUB_DIRECTORY_GROUPS.map((group) => {
                        const active = selectedGroup === group.id;
                        return (
                          <button
                            key={group.id}
                            type="button"
                            onClick={() => setSelectedGroup(group.id)}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                              active
                                ? 'bg-[#0A84FF] text-white shadow-xs'
                                : 'bg-black/[0.045] dark:bg-white/[0.06] text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
                            }`}
                          >
                            {group.leagueLogoId ? (
                              <LeagueLogo leagueId={group.leagueLogoId} size="xs" />
                            ) : (
                              <Flag className="w-3.5 h-3.5 text-[#FFB340]" aria-hidden="true" />
                            )}
                            <span>{group.shortLabel[lang]}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Grouped 84-Team Directory Grid */}
                  {groupedClubs.length === 0 ? (
                    <div className="py-10 text-center space-y-2">
                      <p className="text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                        {lang === 'pl'
                          ? 'Nie znaleziono pasującego klubu lub reprezentacji'
                          : 'No matching club or national team found'}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setClubSearch('');
                          setSelectedGroup('all');
                        }}
                        className="text-xs font-semibold text-[#0A84FF] hover:underline cursor-pointer"
                      >
                        {lang === 'pl' ? 'Pokaż całą listę' : 'Show full directory'}
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-6">
                      {groupedClubs.map(({ group, clubs: groupItems }) => (
                        <section key={group.id} className="space-y-2.5">
                          <div className="flex items-center justify-between pb-1.5 border-b border-black/[0.06] dark:border-white/[0.07]">
                            <div className="flex items-center gap-2">
                              {group.leagueLogoId ? (
                                <LeagueLogo leagueId={group.leagueLogoId} size="sm" />
                              ) : (
                                <Flag
                                  className="w-4 h-4 text-[#FFB340]"
                                  aria-hidden="true"
                                />
                              )}
                              <h3 className="font-display font-bold text-sm text-[#1D1D1F] dark:text-[#F5F5F7]">
                                {group.label[lang]}
                              </h3>
                            </div>
                            <span className="font-mono-num tabular-nums text-xs text-[#86868B] dark:text-[#71717A]">
                              {groupItems.length}
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {groupItems.map((club) => {
                              const isFollowed = followedSet.has(club.id);
                              const displayName = getClubLocalizedName(club, lang);
                              return (
                                <button
                                  key={club.id}
                                  type="button"
                                  data-testid={`club-picker-${club.id}`}
                                  aria-pressed={isFollowed}
                                  onClick={() => onToggleFollowClub(club.id)}
                                  className={`min-h-[52px] px-3 py-2.5 rounded-2xl border flex items-center justify-between gap-2.5 text-left transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] cursor-pointer ${
                                    isFollowed
                                      ? 'bg-[#0A84FF]/[0.10] dark:bg-[#0A84FF]/[0.15] border-[#0A84FF]/45 shadow-[0_6px_18px_-12px_rgba(10,132,255,0.65)]'
                                      : 'bg-black/[0.025] dark:bg-white/[0.035] border-black/[0.06] dark:border-white/[0.07] hover:border-black/[0.16] dark:hover:border-white/[0.16]'
                                  }`}
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <ClubCrest club={club} size="sm" />
                                    <div className="min-w-0">
                                      <p className="text-[13px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                                        {displayName}
                                      </p>
                                      <p className="text-[11px] text-[#86868B] dark:text-[#8E8E93] truncate">
                                        {club.country[lang]}
                                      </p>
                                    </div>
                                  </div>

                                  <span
                                    className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                                      isFollowed
                                        ? 'bg-[#0A84FF] text-white'
                                        : 'bg-black/[0.05] dark:bg-white/[0.07] text-[#86868B]'
                                    }`}
                                    aria-hidden="true"
                                  >
                                    {isFollowed ? (
                                      <Check className="w-3.5 h-3.5 stroke-[2.6]" />
                                    ) : (
                                      <Plus className="w-3.5 h-3.5" />
                                    )}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </section>
                      ))}
                    </div>
                  )}

                  {/* Tracked Players & Custom Keywords */}
                  <section className="pt-4 border-t border-black/[0.07] dark:border-white/[0.08] space-y-3">
                    <div className="space-y-0.5">
                      <h3 className="font-display font-bold text-sm text-[#1D1D1F] dark:text-[#F5F5F7] flex items-center gap-1.5">
                        <Tag className="w-3.5 h-3.5 text-[#0A84FF]" aria-hidden="true" />
                        <span>{t.clubs.keywordTitle}</span>
                      </h3>
                      <p className="text-xs text-[#6E6E73] dark:text-[#98989D]">
                        {lang === 'pl'
                          ? 'Śledź konkretnych piłkarzy, trenerów lub hasła transferowe w filtrze „Tylko Moje Kluby”.'
                          : 'Track specific players, managers, or transfer topics inside the “My Clubs Only” filter.'}
                      </p>
                    </div>

                    <form onSubmit={handleKeywordSubmit} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={keywordInput}
                        onChange={(e) => {
                          setKeywordInput(e.target.value);
                          if (keywordError) setKeywordError(false);
                        }}
                        placeholder={t.clubs.keywordPlaceholder}
                        className="flex-1 h-10 px-3.5 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] border border-black/[0.08] dark:border-white/[0.10] text-xs text-[#1D1D1F] dark:text-[#F5F5F7] placeholder:text-[#86868B] focus:outline-none focus:ring-2 focus:ring-[#0A84FF]/50"
                      />
                      <button
                        type="submit"
                        className="h-10 px-4 rounded-xl bg-[#0A84FF] hover:bg-[#0071E3] text-white text-xs font-semibold transition-colors active:scale-[0.98] cursor-pointer shrink-0"
                      >
                        {t.clubs.addKeywordBtn}
                      </button>
                    </form>

                    {keywordError && (
                      <p className="text-xs text-[#FF375F]">
                        {t.clubs.keywordError}
                      </p>
                    )}

                    {trackedKeywords.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {trackedKeywords.map((kw) => (
                          <button
                            key={kw}
                            type="button"
                            onClick={() => onRemoveKeyword(kw)}
                            aria-label={`${lang === 'pl' ? 'Usuń słowo kluczowe' : 'Remove keyword'}: ${kw}`}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-black/[0.045] dark:bg-white/[0.07] border border-black/[0.06] dark:border-white/[0.09] text-xs font-medium text-[#1D1D1F] dark:text-[#F5F5F7] hover:border-[#FF375F]/40 hover:text-[#D70039] dark:hover:text-[#FF6482] transition-colors cursor-pointer"
                          >
                            <span>{kw}</span>
                            <X className="w-3 h-3 opacity-65" aria-hidden="true" />
                          </button>
                        ))}
                      </div>
                    )}
                  </section>

                  {/* Discreet Owner Entry in Subtle Footer Corner of Followed Club Selector */}
                  {onRequestAdminAccess && (
                    <div className="pt-2 flex justify-end">
                      <button
                        type="button"
                        data-testid="profile-hidden-admin-trigger"
                        disabled={isCheckingAdmin}
                        onClick={() => {
                          if (isCheckingAdmin) return;
                          setIsCheckingAdmin(true);
                          void Promise.resolve(onRequestAdminAccess()).finally(() => {
                            setIsCheckingAdmin(false);
                          });
                        }}
                        aria-label="VeloGoal v4"
                        className="min-h-[36px] px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1.5 text-[11px] font-medium tracking-wide text-[#86868B] dark:text-[#71717A] opacity-25 hover:opacity-70 focus-visible:opacity-80 transition-opacity cursor-pointer select-none disabled:cursor-wait"
                      >
                        <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>VeloGoal v4</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: CZARNA LISTA ("NIE CHCĘ WIDZIEĆ") */}
              {activeTab === 'blacklist' && (
                <div className="space-y-5" data-testid="profile-panel-blacklist">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display font-bold text-base text-[#1D1D1F] dark:text-[#F5F5F7]">
                        {t.blacklist.cardTitle}
                      </h3>
                      <span className="font-mono-num tabular-nums text-xs text-[#6E6E73] dark:text-[#98989D]">
                        {blacklistHiddenCount}{' '}
                        {lang === 'pl' ? 'ukrytych teraz' : 'hidden now'}
                      </span>
                    </div>
                    <p className="text-xs text-[#6E6E73] dark:text-[#98989D] leading-relaxed">
                      {t.blacklist.cardSubtitle}
                    </p>
                  </div>

                  <form onSubmit={handleBlacklistSubmit} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={blacklistInput}
                      onChange={(e) => {
                        setBlacklistInput(e.target.value);
                        if (blacklistError) setBlacklistError(false);
                      }}
                      data-testid="profile-blacklist-input"
                      placeholder={t.blacklist.placeholder}
                      className="flex-1 h-11 px-3.5 rounded-2xl bg-black/[0.04] dark:bg-white/[0.06] border border-black/[0.08] dark:border-white/[0.10] text-sm text-[#1D1D1F] dark:text-[#F5F5F7] placeholder:text-[#86868B] focus:outline-none focus:ring-2 focus:ring-[#FF375F]/45 focus:border-[#FF375F]"
                    />
                    <button
                      type="submit"
                      data-testid="profile-blacklist-add"
                      className="h-11 px-4 rounded-2xl bg-[#FF375F] hover:bg-[#E11D48] text-white text-xs font-semibold transition-colors active:scale-[0.98] cursor-pointer shrink-0"
                    >
                      {t.blacklist.addBtn}
                    </button>
                  </form>

                  {blacklistError && (
                    <p className="text-xs text-[#FF375F]">
                      {t.blacklist.errorMsg}
                    </p>
                  )}

                  {/* Quick Suggestions */}
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-[#86868B] dark:text-[#8E8E93]">
                      {lang === 'pl' ? 'Szybkie propozycje:' : 'Quick suggestions:'}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {blacklistSuggestions.map((word) => {
                        const alreadyMuted = blacklistKeywords.some(
                          (k) => k.toLowerCase() === word.toLowerCase()
                        );
                        return (
                          <button
                            key={word}
                            type="button"
                            disabled={alreadyMuted}
                            onClick={() => onAddBlacklistWord(word)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-black/[0.04] dark:bg-white/[0.055] border border-black/[0.06] dark:border-white/[0.08] text-xs font-medium text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white disabled:opacity-40 transition-colors cursor-pointer"
                          >
                            <Plus className="w-3 h-3" aria-hidden="true" />
                            <span>{word}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Active Muted Keywords List */}
                  <div className="pt-4 border-t border-black/[0.07] dark:border-white/[0.08] space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                        {lang === 'pl' ? 'Aktywna czarna lista' : 'Active muted keywords'}
                      </span>
                      {blacklistKeywords.length > 0 && (
                        <button
                          type="button"
                          onClick={onResetBlacklistWords}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#D70039] dark:text-[#FF6482] hover:underline cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" aria-hidden="true" />
                          <span>{t.blacklist.resetDefaultsBtn}</span>
                        </button>
                      )}
                    </div>

                    {blacklistKeywords.length === 0 ? (
                      <div className="py-10 text-center space-y-2">
                        <div className="w-11 h-11 rounded-2xl bg-black/[0.04] dark:bg-white/[0.06] flex items-center justify-center mx-auto text-[#86868B]">
                          <EyeOff className="w-5 h-5" aria-hidden="true" />
                        </div>
                        <p className="text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                          {lang === 'pl'
                            ? 'Brak ukrytych słów kluczowych'
                            : 'No muted keywords yet'}
                        </p>
                        <p className="text-xs text-[#6E6E73] dark:text-[#98989D] max-w-xs mx-auto">
                          {t.blacklist.emptyMsg}
                        </p>
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {blacklistKeywords.map((word) => (
                          <button
                            key={word}
                            type="button"
                            onClick={() => onRemoveBlacklistWord(word)}
                            aria-label={`${lang === 'pl' ? 'Usuń z czarnej listy' : 'Remove from blacklist'}: ${word}`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FF375F]/10 border border-[#FF375F]/30 text-xs font-semibold text-[#D70039] dark:text-[#FF6482] hover:bg-[#FF375F]/18 transition-colors active:scale-[0.98] cursor-pointer"
                          >
                            <span>{word}</span>
                            <X className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 3: ZAPISANE (BOOKMARKS) */}
              {activeTab === 'bookmarks' && (
                <div className="space-y-4" data-testid="profile-panel-bookmarks">
                  {bookmarks.length > 0 && (
                    <div className="flex items-center justify-between gap-2">
                      <div
                        role="tablist"
                        aria-label={t.bookmarks.drawerTitle}
                        className="inline-flex items-center gap-1 p-1 rounded-xl bg-black/[0.045] dark:bg-white/[0.06] border border-black/[0.05] dark:border-white/[0.08]"
                      >
                        {(
                          [
                            { id: 'all', label: t.bookmarks.filterAll, count: bookmarkCounts.all },
                            { id: 'news', label: t.bookmarks.filterNews, count: bookmarkCounts.news },
                            {
                              id: 'transfer',
                              label: t.bookmarks.filterTransfers,
                              count: bookmarkCounts.transfer,
                            },
                          ] as const
                        ).map((tab) => {
                          const active = bookmarkFilter === tab.id;
                          return (
                            <button
                              key={tab.id}
                              type="button"
                              role="tab"
                              aria-selected={active}
                              onClick={() => setBookmarkFilter(tab.id)}
                              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                                active
                                  ? 'bg-[#0A84FF] text-white shadow-xs'
                                  : 'text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
                              }`}
                            >
                              {tab.label}{' '}
                              <span className="font-mono-num tabular-nums opacity-80">
                                {tab.count}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      <button
                        type="button"
                        data-testid="bookmarks-clear-all"
                        onClick={onClearAllBookmarks}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-[#D70039] dark:text-[#FF6482] hover:bg-[#FF375F]/12 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{t.bookmarks.clearAll}</span>
                      </button>
                    </div>
                  )}

                  {visibleBookmarks.length === 0 ? (
                    <div
                      data-testid="bookmarks-empty-state"
                      className="py-14 px-4 text-center space-y-3"
                    >
                      <div className="w-12 h-12 rounded-2xl bg-black/[0.045] dark:bg-white/[0.06] border border-black/[0.06] dark:border-white/[0.09] flex items-center justify-center mx-auto text-[#86868B]">
                        <Bookmark className="w-5 h-5" aria-hidden="true" />
                      </div>
                      <h3 className="font-display font-bold text-base text-[#1D1D1F] dark:text-[#F5F5F7]">
                        {t.bookmarks.emptyTitle}
                      </h3>
                      <p className="text-xs text-[#6E6E73] dark:text-[#98989D] leading-relaxed max-w-xs mx-auto">
                        {t.bookmarks.emptyDesc}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {visibleBookmarks.map((item) => {
                        if (item.kind === 'news') {
                          const art = item.article;
                          const league = LEAGUES_BY_ID[art.leagueId];
                          const club = art.clubIds[0] ? CLUBS_BY_ID[art.clubIds[0]] : undefined;

                          return (
                            <article
                              key={item.id}
                              data-testid="bookmark-item-news"
                              className="rounded-2xl bg-black/[0.03] dark:bg-white/[0.045] border border-black/[0.06] dark:border-white/[0.08] p-3.5 space-y-2.5 hover:border-[#0A84FF]/35 transition-colors"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-1.5 text-xs font-medium text-[#0066CC] dark:text-[#5AC8FA] min-w-0">
                                  {club && <ClubCrest club={club} size="xs" />}
                                  <span className="truncate">
                                    {club
                                      ? getClubLocalizedName(club, lang)
                                      : league?.name[lang] ?? art.sourceName}
                                  </span>
                                  <span className="opacity-35" aria-hidden="true">
                                    ·
                                  </span>
                                  <span className="text-[#86868B] font-normal truncate">
                                    {art.sourceName}
                                  </span>
                                </div>

                                <button
                                  type="button"
                                  data-testid="bookmark-remove-btn"
                                  aria-label={`${t.bookmarks.removeOne}: ${art.title[lang]}`}
                                  onClick={() => onRemoveBookmark(item.id)}
                                  className="p-1.5 rounded-full text-[#86868B] hover:text-[#FF375F] hover:bg-[#FF375F]/12 transition-colors cursor-pointer shrink-0"
                                >
                                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              </div>

                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onOpenArticle(art);
                                }}
                                className="w-full text-left space-y-1 cursor-pointer group"
                              >
                                <h3 className="font-display font-bold text-sm leading-snug text-[#1D1D1F] dark:text-[#F5F5F7] group-hover:text-[#0A84FF] transition-colors line-clamp-2">
                                  {art.titlePl && lang === 'pl' ? art.titlePl : art.title[lang]}
                                </h3>
                                <p className="text-xs text-[#6E6E73] dark:text-[#98989D] line-clamp-2">
                                  {art.summaryPl && lang === 'pl' ? art.summaryPl : art.teaser[lang]}
                                </p>
                              </button>

                              <div className="flex items-center justify-between pt-2 border-t border-black/[0.05] dark:border-white/[0.07]">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onClose();
                                    onOpenArticle(art);
                                  }}
                                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0A84FF] hover:underline cursor-pointer"
                                >
                                  <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>{t.bookmarks.openReaderBtn}</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    onClose();
                                    onOpenStudio({ type: 'news', data: art });
                                  }}
                                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white cursor-pointer"
                                >
                                  <Sparkles className="w-3 h-3 text-[#FFB340]" aria-hidden="true" />
                                  <span>IG/TT</span>
                                </button>
                              </div>
                            </article>
                          );
                        }

                        const tr = item.transfer;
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
                            key={item.id}
                            data-testid="bookmark-item-transfer"
                            className="rounded-2xl bg-[#FFB340]/[0.07] dark:bg-[#FFB340]/[0.06] border border-[#FFB340]/28 p-3.5 space-y-2.5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-xs font-semibold text-[#9A5B00] dark:text-[#FFB340]">
                                {tr.status === 'confirmed'
                                  ? t.transfers.statusConfirmed
                                  : t.transfers.statusRumor}{' '}
                                · {tr.reliability}/10
                              </span>

                              <button
                                type="button"
                                data-testid="bookmark-remove-btn"
                                aria-label={`${t.bookmarks.removeOne}: ${tr.playerName}`}
                                onClick={() => onRemoveBookmark(item.id)}
                                className="p-1.5 rounded-full text-[#86868B] hover:text-[#FF375F] hover:bg-[#FF375F]/12 transition-colors cursor-pointer shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </div>

                            <div className="space-y-1">
                              <h3 className="font-display font-bold text-sm leading-snug text-[#1D1D1F] dark:text-[#F5F5F7] line-clamp-2">
                                {tr.titlePl && lang === 'pl'
                                  ? tr.titlePl
                                  : tr.headline?.[lang] ?? tr.playerName}
                              </h3>
                              <div className="flex items-center gap-1.5 text-xs text-[#515154] dark:text-[#A1A1AA]">
                                <span className="truncate">{fromClub.name}</span>
                                <ArrowRight
                                  className="w-3 h-3 text-[#0A84FF] shrink-0"
                                  aria-hidden="true"
                                />
                                <span className="font-semibold text-[#1D1D1F] dark:text-white truncate">
                                  {toClub.name}
                                </span>
                                <span className="font-mono-num text-[#0A84FF] font-bold ml-auto shrink-0">
                                  {tr.fee[lang]}
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center justify-between pt-2 border-t border-black/[0.06] dark:border-white/[0.08]">
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onOpenTransfer(tr);
                                }}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0A84FF] hover:underline cursor-pointer"
                              >
                                <span>{t.bookmarks.openTransferBtn}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onOpenStudio({ type: 'transfer', data: tr });
                                }}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white cursor-pointer"
                              >
                                <Sparkles className="w-3 h-3 text-[#FFB340]" aria-hidden="true" />
                                <span>IG/TT</span>
                              </button>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 4: WIDEO (MOJA STRONA Z GOLAMI + KANAŁY YOUTUBE) */}
              {activeTab === 'video' && (
                <div className="space-y-6" data-testid="profile-panel-video">
                  {/* Section 1: Custom "Moja strona z golami (URL)" Safe Bridge */}
                  <section className="rounded-2xl bg-black/[0.03] dark:bg-white/[0.04] border border-black/[0.07] dark:border-white/[0.09] p-4 space-y-3.5">
                    <div className="flex items-start gap-2.5">
                      <span className="w-8 h-8 rounded-xl bg-[#30D158]/15 text-[#147A31] dark:text-[#30D158] flex items-center justify-center shrink-0">
                        <Link2 className="w-4 h-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 space-y-0.5">
                        <h3 className="font-display font-bold text-sm text-[#1D1D1F] dark:text-[#F5F5F7]">
                          {lang === 'pl'
                            ? 'Moja strona z golami (URL)'
                            : 'My Goal Clips Site (URL)'}
                        </h3>
                        <p className="text-xs text-[#6E6E73] dark:text-[#98989D] leading-relaxed">
                          {lang === 'pl'
                            ? 'Domyślnie ustawione jest goals.zone. Kliknięcie „Gole wideo ↗” lub „▶ Gol” kopiuje nazwę strzelca / meczu do schowka i otwiera stronę bezpiecznie w nowej karcie (bez iframe i reklam).'
                            : 'Pre-configured with goals.zone by default. Clicking “Goal clips ↗” or “▶ Goal” auto-copies the scorer or match name and opens safely in a new tab (no iframe).'}
                        </p>
                      </div>
                    </div>

                    <form onSubmit={handleGoalSiteSubmit} className="space-y-2.5">
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          inputMode="url"
                          value={goalSiteInput}
                          onChange={(e) => {
                            setGoalSiteInput(e.target.value);
                            if (goalSiteError) setGoalSiteError(false);
                          }}
                          data-testid="custom-goal-site-input"
                          placeholder={DEFAULT_GOAL_SITE_URL}
                          className="flex-1 h-11 px-3.5 rounded-xl bg-white/90 dark:bg-white/[0.06] border border-black/[0.09] dark:border-white/[0.11] text-xs sm:text-sm text-[#1D1D1F] dark:text-[#F5F5F7] placeholder:text-[#86868B] focus:outline-none focus:ring-2 focus:ring-[#0A84FF]/50 focus:border-[#0A84FF]"
                        />
                        <button
                          type="submit"
                          data-testid="custom-goal-site-save"
                          className="h-11 px-4 rounded-xl bg-[#0A84FF] hover:bg-[#0071E3] text-white text-xs font-semibold transition-colors active:scale-[0.98] cursor-pointer shrink-0"
                        >
                          {lang === 'pl' ? 'Zapisz' : 'Save'}
                        </button>
                      </div>

                      {goalSiteError && (
                        <p
                          data-testid="custom-goal-site-error"
                          className="text-xs font-medium text-[#D70039] dark:text-[#FF6482]"
                        >
                          {lang === 'pl'
                            ? 'Podaj poprawny, bezpieczny adres strony zaczynający się od https:// lub http://'
                            : 'Enter a valid, safe website URL starting with https:// or http://'}
                        </p>
                      )}
                    </form>

                    {customGoalSiteUrl ? (
                      <div
                        data-testid="custom-goal-site-active"
                        className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-black/[0.06] dark:border-white/[0.08]"
                      >
                        <a
                          href={customGoalSiteUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#147A31] dark:text-[#30D158] hover:underline truncate max-w-[280px]"
                        >
                          <span className="truncate">{customGoalSiteUrl}</span>
                          <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                        </a>
                        <div className="flex items-center gap-3 shrink-0">
                          {customGoalSiteUrl !== DEFAULT_GOAL_SITE_URL && (
                            <button
                              type="button"
                              data-testid="custom-goal-site-reset"
                              onClick={() => {
                                setGoalSiteInput(DEFAULT_GOAL_SITE_URL);
                                setGoalSiteError(false);
                                onSaveCustomGoalSiteUrl?.(DEFAULT_GOAL_SITE_URL);
                              }}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0A84FF] hover:underline cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" aria-hidden="true" />
                              <span>{lang === 'pl' ? 'Przywróć goals.zone' : 'Reset to goals.zone'}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            data-testid="custom-goal-site-clear"
                            onClick={() => {
                              setGoalSiteInput('');
                              setGoalSiteError(false);
                              onSaveCustomGoalSiteUrl?.('');
                            }}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#D70039] dark:text-[#FF6482] hover:underline cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" aria-hidden="true" />
                            <span>{lang === 'pl' ? 'Usuń skrót' : 'Remove shortcut'}</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-black/[0.06] dark:border-white/[0.08]">
                        <span className="text-xs text-[#86868B]">
                          {lang === 'pl'
                            ? 'Skrót do strony z golami jest wyłączony.'
                            : 'Goal-clips site shortcut is currently disabled.'}
                        </span>
                        <button
                          type="button"
                          data-testid="custom-goal-site-reset"
                          onClick={() => {
                            setGoalSiteInput(DEFAULT_GOAL_SITE_URL);
                            setGoalSiteError(false);
                            onSaveCustomGoalSiteUrl?.(DEFAULT_GOAL_SITE_URL);
                          }}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#0A84FF] hover:underline cursor-pointer shrink-0"
                        >
                          <RotateCcw className="w-3 h-3" aria-hidden="true" />
                          <span>{lang === 'pl' ? 'Przywróć goals.zone' : 'Restore goals.zone'}</span>
                        </button>
                      </div>
                    )}
                  </section>

                  {/* Section 2: Official YouTube Channels (Free RSS — Zero API Key) */}
                  <section className="space-y-4">
                    <div className="flex items-start gap-2.5">
                      <span className="w-8 h-8 rounded-xl bg-[#0A84FF]/14 text-[#0A84FF] flex items-center justify-center shrink-0">
                        <Film className="w-4 h-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 space-y-0.5">
                        <h3 className="font-display font-bold text-sm text-[#1D1D1F] dark:text-[#F5F5F7]">
                          {lang === 'pl'
                            ? 'Oficjalne kanały YouTube (Skróty RSS)'
                            : 'Official YouTube Channels (Free RSS)'}
                        </h3>
                        <p className="text-xs text-[#6E6E73] dark:text-[#98989D] leading-relaxed">
                          {lang === 'pl'
                            ? 'Skróty pobierane są za darmo bez klucza API. Możesz dodać dowolny polski lub ligowy kanał YouTube (np. Canal+ Sport, Eleven Sports, Ekstraklasa) po ID kanału (UC…).'
                            : 'Highlights load via free YouTube XML feeds (zero API key). Add any official Polish or league YouTube Channel ID (UC…) below.'}
                        </p>
                      </div>
                    </div>

                    {/* Built-in Verified Official Channels */}
                    <div className="space-y-2">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#86868B]">
                        {lang === 'pl' ? 'Wbudowane kanały oficjalne' : 'Built-in official channels'}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {DEFAULT_OFFICIAL_YOUTUBE_CHANNELS.map((ch) => (
                          <span
                            key={ch.id}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] border border-black/[0.06] dark:border-white/[0.08] text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]"
                          >
                            {ch.leagueId && (
                              <LeagueLogo leagueId={ch.leagueId} size="xs" />
                            )}
                            <span>{ch.name}</span>
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Add Custom Official Channel Form */}
                    <form
                      onSubmit={handleYouTubeChannelSubmit}
                      className="rounded-2xl bg-black/[0.03] dark:bg-white/[0.035] border border-black/[0.06] dark:border-white/[0.08] p-3.5 space-y-2.5"
                    >
                      <input
                        type="text"
                        value={ytChannelInput}
                        onChange={(e) => {
                          setYtChannelInput(e.target.value);
                          if (ytChannelError) setYtChannelError(false);
                        }}
                        data-testid="custom-yt-channel-input"
                        placeholder={
                          lang === 'pl'
                            ? 'ID kanału (np. UC...) lub link youtube.com/channel/UC...'
                            : 'Channel ID (UC...) or youtube.com/channel/UC... URL'
                        }
                        className="w-full h-10 px-3.5 rounded-xl bg-white/90 dark:bg-white/[0.06] border border-black/[0.09] dark:border-white/[0.11] text-xs text-[#1D1D1F] dark:text-[#F5F5F7] placeholder:text-[#86868B] focus:outline-none focus:ring-2 focus:ring-[#0A84FF]/50"
                      />
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={ytChannelNameInput}
                          onChange={(e) => setYtChannelNameInput(e.target.value)}
                          data-testid="custom-yt-channel-name"
                          placeholder={
                            lang === 'pl'
                              ? 'Nazwa (opcjonalnie, np. Canal+ Sport, Ekstraklasa)'
                              : 'Label (optional, e.g. Canal+ Sport, Eleven Sports)'
                          }
                          className="flex-1 h-10 px-3.5 rounded-xl bg-white/90 dark:bg-white/[0.06] border border-black/[0.09] dark:border-white/[0.11] text-xs text-[#1D1D1F] dark:text-[#F5F5F7] placeholder:text-[#86868B] focus:outline-none focus:ring-2 focus:ring-[#0A84FF]/50"
                        />
                        <button
                          type="submit"
                          data-testid="custom-yt-channel-add"
                          className="h-10 px-4 rounded-xl bg-[#0A84FF] hover:bg-[#0071E3] text-white text-xs font-semibold transition-colors active:scale-[0.98] cursor-pointer shrink-0"
                        >
                          {lang === 'pl' ? 'Dodaj kanał' : 'Add channel'}
                        </button>
                      </div>
                      {ytChannelError && (
                        <p
                          data-testid="custom-yt-channel-error"
                          className="text-xs font-medium text-[#D70039] dark:text-[#FF6482]"
                        >
                          {lang === 'pl'
                            ? 'Wklej prawidłowe ID kanału YouTube (zaczyna się od UC…) lub sprawdź, czy kanał nie został już dodany.'
                            : 'Paste a valid YouTube Channel ID (starting with UC…) that is not already listed.'}
                        </p>
                      )}
                    </form>

                    {/* User-Added Channels List */}
                    {customYouTubeChannels.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#86868B]">
                          {lang === 'pl' ? 'Twoje dodane kanały' : 'Your added channels'}
                        </p>
                        <div className="space-y-1.5">
                          {customYouTubeChannels.map((ch) => (
                            <div
                              key={ch.id}
                              data-testid="custom-yt-channel-row"
                              className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#0A84FF]/[0.08] border border-[#0A84FF]/25 text-xs"
                            >
                              <div className="min-w-0">
                                <span className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] truncate block">
                                  {ch.name}
                                </span>
                                <span className="font-mono-num text-[10px] text-[#6E6E73] dark:text-[#8E8E93] truncate block">
                                  {ch.id}
                                </span>
                              </div>
                              <button
                                type="button"
                                data-testid="custom-yt-channel-remove"
                                onClick={() => onRemoveYouTubeChannel?.(ch.id)}
                                aria-label={`${lang === 'pl' ? 'Usuń kanał' : 'Remove channel'} ${ch.name}`}
                                className="p-1.5 rounded-full text-[#86868B] hover:text-[#FF375F] hover:bg-[#FF375F]/12 transition-colors cursor-pointer shrink-0"
                              >
                                <X className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </section>
                </div>
              )}
            </div>

            {/* Discreet PWA App Install Row (Profile Drawer ONLY — never a blocking homepage popup) */}
            {!isPwaInstalled && (
              <div
                data-testid="profile-pwa-install-section"
                className="shrink-0 px-5 pt-3 pb-2.5 border-t border-black/[0.06] dark:border-white/[0.08] space-y-2"
              >
                <button
                  type="button"
                  data-testid="profile-pwa-install-btn"
                  aria-expanded={!canPromptPwaInstall ? showIosInstallTip : undefined}
                  onClick={() => {
                    if (canPromptPwaInstall && onPromptPwaInstall) {
                      void onPromptPwaInstall();
                    } else {
                      setShowIosInstallTip((prev) => !prev);
                    }
                  }}
                  className="w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-2xl bg-black/[0.035] hover:bg-black/[0.065] dark:bg-white/[0.05] dark:hover:bg-white/[0.09] border border-black/[0.07] dark:border-white/[0.09] text-left transition-colors active:scale-[0.99] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A84FF]"
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <span aria-hidden="true" className="text-sm leading-none shrink-0">
                      📲
                    </span>
                    <span className="text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                      {lang === 'pl'
                        ? 'Zainstaluj VeloGoal na telefonie'
                        : 'Install VeloGoal on your phone'}
                    </span>
                  </span>
                  <span className="text-[11px] font-semibold text-[#0A84FF] whitespace-nowrap shrink-0">
                    {canPromptPwaInstall
                      ? lang === 'pl'
                        ? 'Zainstaluj'
                        : 'Install'
                      : isIosDevice
                        ? 'iOS Safari'
                        : lang === 'pl'
                          ? 'Jak dodać?'
                          : 'How to add'}
                  </span>
                </button>

                {!canPromptPwaInstall && showIosInstallTip && (
                  <p
                    data-testid="profile-pwa-ios-tip"
                    className="px-3 py-2 rounded-xl bg-[#0A84FF]/[0.08] dark:bg-[#0A84FF]/[0.12] border border-[#0A84FF]/25 text-[11.5px] leading-relaxed text-[#1D1D1F] dark:text-[#E5E7EB]"
                  >
                    {lang === 'pl'
                      ? 'iOS Safari: Kliknij Udostępnij (□↑) → „Do ekranu początkowego”. Na Androidzie/Chrome otwórz menu ⋮ → „Zainstaluj aplikację”.'
                      : 'iOS Safari: Tap Share (□↑) → “Add to Home Screen”. On Android/Chrome open menu ⋮ → “Install app”.'}
                  </p>
                )}
              </div>
            )}

            {/* Compact Follow VeloGoal Strip */}
            <div className="shrink-0 px-5 py-3 border-t border-black/[0.06] dark:border-white/[0.08]">
              <SocialLinksBar lang={lang} variant="strip" />
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
