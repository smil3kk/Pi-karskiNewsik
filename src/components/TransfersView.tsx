import {
  memo,
  useCallback,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from 'react';
import {
  ArrowRight,
  Bookmark,
  ChevronRight,
  Flame,
  Heart,
  Radio,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  Language,
  TransferClubTag,
  TransferRumor,
} from '../types/portal';
import { CLUBS_BY_ID } from '../data/catalog';
import { TRANSLATIONS } from '../data/translations';
import {
  handleClubSpotlightMouseMove,
  resolveClubAccentHex,
} from '../utils/clubColors';
import { normalizeTextKey, resolveClubId } from '../utils/clubResolver';
import {
  filterTransfers,
  isJournalistRadarTransfer,
} from '../utils/portalLogic';
import type { SavedBookmarkItem } from '../utils/readerBookmarks';
import { getTransferReliabilityTier } from '../../services/transferParser';
import {
  extractPlayerNameFromTransfer,
  getRealMentionedClubs,
  getTransferCompactStatus,
  resolveTransferClubRelation,
  type TransferClubRelation,
} from '../../services/transferFilter';
import {
  getTransferDisplayTitle,
  transferNeedsTranslation,
} from '../../services/translator';
import { LiveEmptyState } from './LiveDataState';
import { TeamCrest } from './TeamCrest';
import { TransferCardPhoto } from './TransferCardPhoto';
import { EmptyFilterState } from './ui/EmptyFilterState';
import { TransferCardSkeleton } from './ui/Skeletons';

type TransferHubMode = 'all' | 'official' | 'hot' | 'rumors';

const PLACEHOLDER_CLUB_IDS = new Set([
  '',
  'transfer-market',
  'external-club',
  'target-club',
  'unknown',
]);

/**
 * Matches confirmed / done-deal transfer signals in headlines or notes
 * using strict Unicode boundaries so words like "design" or "nieoficjalnie" never false-match.
 */
const OFFICIAL_DEAL_KEYWORD_RE =
  /(?:^|[^\p{L}\p{N}])(?:official(?:ly)?|oficjalnie|here\s+we\s+go|podpisa[łl](?:a|y|i)?|announced|signs|done\s+deal)(?=$|[^\p{L}\p{N}])/iu;

function isOfficialDoneDeal(item: TransferRumor): boolean {
  if (
    item.status === 'confirmed' ||
    item.reliability >= 9 ||
    getTransferReliabilityTier(item) === 'confirmed' ||
    getTransferCompactStatus(item) === 'official'
  ) {
    return true;
  }

  const text = `${item.titlePl ?? ''} ${item.headline?.pl ?? ''} ${
    item.headline?.en ?? ''
  } ${item.sourceNote?.pl ?? ''} ${item.sourceNote?.en ?? ''}`;
  return OFFICIAL_DEAL_KEYWORD_RE.test(text);
}

function getTransferConfidenceBars(
  item: TransferRumor,
  isOfficial: boolean
): 1 | 2 | 3 {
  const hasTier1Insider =
    (item.matchedJournalists ?? []).some((j) => /romano|ornstein/i.test(j)) ||
    /\b(?:romano|ornstein|bbc\s*sport|sky\s*sports)\b/i.test(item.sourceName);
  const isHighConfidence =
    isOfficial ||
    item.reliabilityTier === 'confirmed' ||
    item.status === 'confirmed' ||
    item.reliability >= 8 ||
    (hasTier1Insider && item.reliability >= 7);
  return isHighConfidence ? 3 : item.reliability >= 5 ? 2 : 1;
}

function extractTransferClubs(
  item: TransferRumor,
  lang: Language
): TransferClubTag[] {
  const clubs: TransferClubTag[] = [];
  const seen = new Set<string>();

  const pushClub = (tag: TransferClubTag | null | undefined) => {
    if (!tag || !tag.id || PLACEHOLDER_CLUB_IDS.has(tag.id)) return;
    if (seen.has(tag.id)) return;
    seen.add(tag.id);

    const catalogClub = CLUBS_BY_ID[tag.id];
    if (catalogClub) {
      clubs.push({
        id: catalogClub.id,
        name:
          lang === 'pl' && catalogClub.displayNamePl
            ? catalogClub.displayNamePl
            : catalogClub.name,
        shortName: catalogClub.shortName,
        primaryColor: catalogClub.primaryColor,
        secondaryColor: catalogClub.secondaryColor,
      });
    } else {
      clubs.push(tag);
    }
  };

  for (const club of getRealMentionedClubs(item)) {
    pushClub(club);
  }

  const fallbackIds = [
    item.toClubId,
    item.fromClubId,
    resolveClubId(item.toClub),
    resolveClubId(item.fromClub),
  ];

  for (const id of fallbackIds) {
    if (!id || PLACEHOLDER_CLUB_IDS.has(id) || seen.has(id)) continue;
    const catalogClub = CLUBS_BY_ID[id];
    if (catalogClub) {
      pushClub({
        id: catalogClub.id,
        name:
          lang === 'pl' && catalogClub.displayNamePl
            ? catalogClub.displayNamePl
            : catalogClub.name,
        shortName: catalogClub.shortName,
        primaryColor: catalogClub.primaryColor,
        secondaryColor: catalogClub.secondaryColor,
      });
    }
  }

  return clubs;
}

interface IndexedTransfer {
  item: TransferRumor;
  isOfficial: boolean;
  activeBars: 1 | 2 | 3;
  isHot: boolean;
  isRumor: boolean;
  clubs: TransferClubTag[];
  clubIds: Set<string>;
  clubRelation: TransferClubRelation;
  detectedPlayer: string | null;
  searchHaystack: string;
}

interface HotClubPill extends TransferClubTag {
  count: number;
  isPinned: boolean;
  matchKeys: string[];
}

interface TransfersViewProps {
  lang: Language;
  transfers: TransferRumor[];
  isLoading: boolean;
  isTranslating?: boolean;
  error: string | null;
  onFetchLive: () => void;
  followedClubIds: string[];
  myClubsOnly: boolean;
  onToggleMyClubsOnly: () => void;
  onSelectTransfer: (transfer: TransferRumor) => void;
  onManageClubs?: () => void;
  bookmarks: SavedBookmarkItem[];
  onToggleTransferBookmark: (transfer: TransferRumor) => void;
  isAdminAuthenticated?: boolean;
  onOpenSocialPack?: (transfer: TransferRumor) => void;
  embedded?: boolean;
}

export const TransfersView = memo(function TransfersView({
  lang,
  transfers,
  isLoading,
  isTranslating = false,
  error,
  onFetchLive,
  followedClubIds,
  myClubsOnly,
  onToggleMyClubsOnly,
  onSelectTransfer,
  onManageClubs,
  bookmarks,
  onToggleTransferBookmark,
  isAdminAuthenticated = false,
  onOpenSocialPack,
  embedded = false,
}: TransfersViewProps) {
  const [activeMode, setActiveMode] = useState<TransferHubMode>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedClubId, setSelectedClubId] = useState<string | null>(null);
  const searchInputId = useId();
  const tabIdPrefix = useId();
  const tabRefs = useRef<Partial<Record<TransferHubMode, HTMLButtonElement | null>>>({});
  const t = TRANSLATIONS[lang];

  // Favorite Club Pinning ("Twój klub") — matches HomeView convention
  const pinnedClub = useMemo(() => {
    for (const id of followedClubIds) {
      if (CLUBS_BY_ID[id]) return CLUBS_BY_ID[id];
    }
    return null;
  }, [followedClubIds]);

  // Pre-index transfers once per feed update for instant 60 FPS filtering & search
  const indexedAllTransfers = useMemo<IndexedTransfer[]>(() => {
    return transfers.map((item) => {
      const isOfficial = isOfficialDoneDeal(item);
      const activeBars = getTransferConfidenceBars(item, isOfficial);
      const tier = getTransferReliabilityTier(item);
      const isHot =
        activeBars === 3 ||
        tier === 'reliable' ||
        item.reliability >= 7 ||
        isJournalistRadarTransfer(item);
      const isRumor = !isOfficial && (tier === 'rumor' || item.reliability < 7);
      const clubs = extractTransferClubs(item, lang);
      const clubIds = new Set(clubs.map((c) => c.id));
      const clubRelation = resolveTransferClubRelation(item);
      const detectedPlayer =
        item.detectedPlayerName || extractPlayerNameFromTransfer(item) || null;

      const clubTerms = clubs.flatMap((c) => {
        const cat = CLUBS_BY_ID[c.id];
        return [
          c.name,
          c.shortName,
          cat?.name ?? '',
          cat?.displayNamePl ?? '',
        ];
      });

      const rawHaystack = [
        detectedPlayer ?? '',
        item.playerName,
        item.titlePl ?? '',
        item.headline?.pl ?? '',
        item.headline?.en ?? '',
        item.fromClub ?? '',
        item.toClub ?? '',
        ...clubTerms,
        item.sourceName,
        ...(item.matchedJournalists ?? []),
        ...(item.keywords ?? []),
      ].join(' ');

      return {
        item,
        isOfficial,
        activeBars,
        isHot,
        isRumor,
        clubs,
        clubIds,
        clubRelation,
        detectedPlayer,
        searchHaystack: normalizeTextKey(rawHaystack),
      };
    });
  }, [transfers, lang]);

  // Dynamically generate top 6 most-mentioned clubs from today's real feed (+ pinned followed club first)
  const hotClubPills = useMemo<HotClubPill[]>(() => {
    const countsById = new Map<
      string,
      { club: TransferClubTag; count: number }
    >();

    for (const entry of indexedAllTransfers) {
      for (const club of entry.clubs) {
        const existing = countsById.get(club.id);
        if (existing) {
          existing.count += 1;
        } else {
          countsById.set(club.id, { club, count: 1 });
        }
      }
    }

    const buildMatchKeys = (clubId: string, name: string): string[] => {
      const cat = CLUBS_BY_ID[clubId];
      const keys = new Set<string>();
      for (const candidate of [name, cat?.name, cat?.displayNamePl]) {
        if (!candidate) continue;
        const normalized = normalizeTextKey(candidate);
        if (normalized.length >= 3) keys.add(normalized);
      }
      return Array.from(keys);
    };

    const sortedTopClubs = Array.from(countsById.values())
      .sort((a, b) => {
        if (b.count !== a.count) return b.count - a.count;
        return a.club.name.localeCompare(b.club.name);
      })
      .map<HotClubPill>(({ club, count }) => ({
        ...club,
        count,
        isPinned: pinnedClub?.id === club.id,
        matchKeys: buildMatchKeys(club.id, club.name),
      }));

    if (!pinnedClub) {
      return sortedTopClubs.slice(0, 6);
    }

    const pinnedDisplayName =
      lang === 'pl' && pinnedClub.displayNamePl
        ? pinnedClub.displayNamePl
        : pinnedClub.name;
    const pinnedMatchKeys = buildMatchKeys(pinnedClub.id, pinnedDisplayName);

    let pinnedCount = countsById.get(pinnedClub.id)?.count ?? 0;
    if (pinnedCount === 0 && pinnedMatchKeys.length > 0) {
      for (const entry of indexedAllTransfers) {
        const padded = ` ${entry.searchHaystack} `;
        if (pinnedMatchKeys.some((key) => padded.includes(` ${key} `))) {
          pinnedCount += 1;
        }
      }
    }

    const pinnedPill: HotClubPill = {
      id: pinnedClub.id,
      name: pinnedDisplayName,
      shortName: pinnedClub.shortName,
      primaryColor: pinnedClub.primaryColor,
      secondaryColor: pinnedClub.secondaryColor,
      count: pinnedCount,
      isPinned: true,
      matchKeys: pinnedMatchKeys,
    };

    const remainingTopSix = sortedTopClubs
      .filter((club) => club.id !== pinnedClub.id)
      .slice(0, 6);

    return [pinnedPill, ...remainingTopSix];
  }, [indexedAllTransfers, pinnedClub, lang]);

  // Respect existing "Tylko moje kluby" filter
  const favoriteAllowedIds = useMemo(() => {
    if (!myClubsOnly) return null;
    const allowed = filterTransfers(
      transfers,
      'all',
      false,
      true,
      followedClubIds,
      CLUBS_BY_ID
    );
    return new Set(allowed.map((item) => item.id));
  }, [transfers, myClubsOnly, followedClubIds]);

  const selectedClubPill = useMemo(
    () =>
      selectedClubId
        ? hotClubPills.find((pill) => pill.id === selectedClubId) ?? null
        : null,
    [hotClubPills, selectedClubId]
  );

  // Filter by My Clubs + Hot Club Pill + Search Query first so mode tab counts stay accurate
  const preModeIndexed = useMemo(() => {
    const queryTokens = normalizeTextKey(searchQuery)
      .split(' ')
      .filter(Boolean);

    return indexedAllTransfers.filter((entry) => {
      if (favoriteAllowedIds && !favoriteAllowedIds.has(entry.item.id)) {
        return false;
      }

      if (selectedClubId) {
        const matchesClubId = entry.clubIds.has(selectedClubId);
        const matchesClubName =
          !matchesClubId &&
          selectedClubPill &&
          selectedClubPill.matchKeys.length > 0
            ? selectedClubPill.matchKeys.some((key) =>
                ` ${entry.searchHaystack} `.includes(` ${key} `)
              )
            : false;
        if (!matchesClubId && !matchesClubName) {
          return false;
        }
      }

      if (queryTokens.length > 0) {
        for (const token of queryTokens) {
          if (!entry.searchHaystack.includes(token)) {
            return false;
          }
        }
      }

      return true;
    });
  }, [
    indexedAllTransfers,
    favoriteAllowedIds,
    selectedClubId,
    selectedClubPill,
    searchQuery,
  ]);

  const modeCounts = useMemo(() => {
    let official = 0;
    let hot = 0;
    let rumors = 0;
    for (const entry of preModeIndexed) {
      if (entry.isOfficial) official += 1;
      if (entry.isHot) hot += 1;
      if (entry.isRumor) rumors += 1;
    }
    return {
      all: preModeIndexed.length,
      official,
      hot,
      rumors,
    };
  }, [preModeIndexed]);

  const filteredIndexed = useMemo(() => {
    if (activeMode === 'all') return preModeIndexed;
    if (activeMode === 'official') {
      return preModeIndexed.filter((entry) => entry.isOfficial);
    }
    if (activeMode === 'hot') {
      return preModeIndexed.filter((entry) => entry.isHot);
    }
    return preModeIndexed.filter((entry) => entry.isRumor);
  }, [preModeIndexed, activeMode]);

  const bookmarkedTransferIds = useMemo(
    () =>
      new Set(bookmarks.filter((b) => b.kind === 'transfer').map((b) => b.id)),
    [bookmarks]
  );

  const modeTabs = useMemo<
    Array<{
      id: TransferHubMode;
      label: string;
      count: number;
      tone: 'neutral' | 'emerald' | 'amber' | 'sapphire';
    }>
  >(
    () => [
      {
        id: 'all',
        label: lang === 'pl' ? 'Wszystkie' : 'All',
        count: modeCounts.all,
        tone: 'sapphire',
      },
      {
        id: 'official',
        label:
          lang === 'pl'
            ? '✅ Oficjalne (Done Deals)'
            : '✅ Official (Done Deals)',
        count: modeCounts.official,
        tone: 'emerald',
      },
      {
        id: 'hot',
        label:
          lang === 'pl' ? '🔥 Gorące (Pewniaki)' : '🔥 Hot (Tier 1)',
        count: modeCounts.hot,
        tone: 'amber',
      },
      {
        id: 'rumors',
        label: lang === 'pl' ? '💬 Plotki' : '💬 Rumours',
        count: modeCounts.rumors,
        tone: 'neutral',
      },
    ],
    [lang, modeCounts]
  );

  const selectMode = useCallback((mode: TransferHubMode) => {
    setActiveMode(mode);
    const el = tabRefs.current[mode];
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
    }
  }, []);

  const handleModeTabKeyDown = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
      let nextIndex: number | null = null;
      if (event.key === 'ArrowRight') {
        nextIndex = (currentIndex + 1) % modeTabs.length;
      } else if (event.key === 'ArrowLeft') {
        nextIndex = (currentIndex - 1 + modeTabs.length) % modeTabs.length;
      } else if (event.key === 'Home') {
        nextIndex = 0;
      } else if (event.key === 'End') {
        nextIndex = modeTabs.length - 1;
      }

      if (nextIndex === null) return;
      event.preventDefault();
      const nextMode = modeTabs[nextIndex].id;
      selectMode(nextMode);
      tabRefs.current[nextMode]?.focus();
    },
    [modeTabs, selectMode]
  );

  const hasActiveFilters =
    activeMode !== 'all' ||
    searchQuery.trim().length > 0 ||
    selectedClubId !== null ||
    myClubsOnly;

  const resetAllFilters = useCallback(() => {
    setActiveMode('all');
    setSearchQuery('');
    setSelectedClubId(null);
    if (myClubsOnly) onToggleMyClubsOnly();
  }, [myClubsOnly, onToggleMyClubsOnly]);

  return (
    <div className={embedded ? 'space-y-5 sm:space-y-6' : 'space-y-7 sm:space-y-8'}>
      {/* Standalone Header (hidden when embedded inside Raport Dnia hub to avoid duplicate headings) */}
      {!embedded && (
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-2">
            <h1 className="font-display font-bold text-3xl sm:text-4xl leading-[1.12] tracking-[-0.025em] text-[#1D1D1F] dark:text-[#F5F5F7]">
              {t.transfers.title}
            </h1>
            <p className="text-sm sm:text-base text-[#515154] dark:text-[#A1A1AA] max-w-3xl">
              {t.transfers.subtitle}
            </p>
          </div>

          {transfers.length > 0 && (
            <div
              data-testid="transfers-count"
              className="font-mono-num text-xs text-[#86868B] dark:text-[#8E8E93] shrink-0"
            >
              {t.transfers.resultsCount}{' '}
              <span className="text-[#1D1D1F] dark:text-white font-bold">
                {filteredIndexed.length}
              </span>{' '}
              {t.transfers.ofTotal}{' '}
              <span className="text-[#515154] dark:text-[#CBD5E1] font-semibold">
                {transfers.length}
              </span>
            </div>
          )}
        </div>
      )}

      {isLoading && transfers.length === 0 ? (
        <TransferCardSkeleton count={6} />
      ) : transfers.length === 0 ? (
        <LiveEmptyState
          lang={lang}
          section="transfers"
          error={error}
          isLoading={isLoading}
          onFetchLive={onFetchLive}
        />
      ) : (
        <>
          {/* Pro Transfer Hub 2.0 Controls: Segmented Mode Tabs + Instant Search + Hot Club Pills */}
          <div className="space-y-3.5 pb-4 sm:pb-5 border-b border-black/[0.06] dark:border-white/[0.06] min-w-0">
            {/* Row 1: Segmented Mode Tabs + Favorite Clubs iOS Switch */}
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 min-w-0">
              <div
                role="tablist"
                data-testid="transfer-mode-tabs"
                aria-label={
                  lang === 'pl'
                    ? 'Tryb filtrowania transferów'
                    : 'Transfer filter mode'
                }
                className="flex sm:inline-flex items-center gap-1 p-1 rounded-2xl bg-black/[0.045] dark:bg-white/[0.055] border border-black/[0.07] dark:border-white/[0.08] max-w-full overflow-x-auto no-scrollbar snap-x snap-proximity"
              >
                {modeTabs.map((tab, index) => {
                  const active = activeMode === tab.id;
                  const activeSurfaceClass =
                    tab.tone === 'emerald'
                      ? 'bg-emerald-500/14 dark:bg-emerald-400/16 text-emerald-900 dark:text-emerald-200 border-emerald-500/35 dark:border-emerald-400/35 shadow-[0_2px_10px_-3px_rgba(16,185,129,0.35)] after:border-emerald-500 dark:after:border-emerald-400'
                      : tab.tone === 'amber'
                        ? 'bg-[#FFB340]/20 dark:bg-[#FFB340]/18 text-[#78350F] dark:text-[#FFD685] border-[#FFB340]/45 shadow-[0_2px_10px_-3px_rgba(255,179,64,0.38)] after:border-[#FFB340]'
                        : tab.tone === 'sapphire'
                          ? 'bg-white dark:bg-white/[0.12] text-[#1D1D1F] dark:text-white border-black/[0.08] dark:border-white/[0.14] shadow-[0_2px_10px_-2px_rgba(15,23,42,0.12)] dark:shadow-[0_2px_12px_-2px_rgba(0,0,0,0.5)] after:border-[#0A84FF]'
                          : 'bg-white dark:bg-white/[0.12] text-[#1D1D1F] dark:text-white border-black/[0.08] dark:border-white/[0.14] shadow-[0_2px_10px_-2px_rgba(15,23,42,0.12)] dark:shadow-[0_2px_12px_-2px_rgba(0,0,0,0.5)] after:border-[#64748B] dark:after:border-[#94A3B8]';

                  const activeCountClass =
                    tab.tone === 'emerald'
                      ? 'bg-emerald-500/20 text-emerald-900 dark:bg-emerald-400/22 dark:text-emerald-100'
                      : tab.tone === 'amber'
                        ? 'bg-[#FFB340]/30 text-[#78350F] dark:bg-[#FFB340]/25 dark:text-[#FFE4A3]'
                        : tab.tone === 'sapphire'
                          ? 'bg-[#0A84FF]/12 text-[#0A84FF] dark:bg-[#0A84FF]/25 dark:text-[#7CC4FF]'
                          : 'bg-black/[0.08] text-[#1D1D1F] dark:bg-white/[0.16] dark:text-white';

                  return (
                    <button
                      key={tab.id}
                      id={`${tabIdPrefix}-${tab.id}`}
                      ref={(node) => {
                        tabRefs.current[tab.id] = node;
                      }}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      tabIndex={active ? 0 : -1}
                      data-testid={`transfer-filter-${tab.id}`}
                      onClick={() => selectMode(tab.id)}
                      onKeyDown={(e) => handleModeTabKeyDown(e, index)}
                      className={`relative snap-start shrink-0 inline-flex items-center gap-1.5 min-h-[38px] px-3 sm:px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97] whitespace-nowrap cursor-pointer select-none ${
                        active
                          ? `${activeSurfaceClass} after:content-[''] after:absolute after:inset-x-3 after:bottom-0 after:border-b-2 after:rounded-full`
                          : 'border-transparent text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white hover:bg-black/[0.035] dark:hover:bg-white/[0.05]'
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span
                        className={`font-mono-num tabular-nums text-[11px] px-1.5 py-0.5 rounded-full leading-none ${
                          active
                            ? activeCountClass
                            : 'bg-black/[0.06] dark:bg-white/[0.08] text-[#6E6E73] dark:text-[#A1A1AA]'
                        }`}
                      >
                        {tab.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between xl:justify-end gap-2.5 shrink-0">
                <label
                  className={`inline-flex items-center gap-2.5 sm:gap-3 cursor-pointer select-none px-3.5 sm:px-4 py-2 rounded-full glass-card ${
                    myClubsOnly ? 'ring-1 ring-[#0A84FF]/45' : ''
                  }`}
                >
                  <Heart
                    className={`w-4 h-4 shrink-0 transition-colors ${
                      myClubsOnly
                        ? 'text-[#FF375F] fill-[#FF375F]'
                        : 'text-[#86868B] dark:text-[#8E8E93]'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] whitespace-nowrap inline-flex items-center gap-1.5">
                    <span>{t.transfers.favoriteClubsOnly}</span>
                    <span className="font-mono-num tabular-nums text-[11px] text-[#86868B] dark:text-[#8E8E93]">
                      {followedClubIds.length}
                    </span>
                  </span>
                  <button
                    type="button"
                    role="switch"
                    data-testid="toggle-favorite-clubs"
                    aria-checked={myClubsOnly}
                    onClick={onToggleMyClubsOnly}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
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

                {embedded && (
                  <div
                    data-testid="transfers-count"
                    className="font-mono-num tabular-nums text-[11px] font-semibold text-[#6E6E73] dark:text-[#8E8E93] px-2.5 py-1.5 rounded-full bg-black/[0.04] dark:bg-white/[0.05] border border-black/[0.06] dark:border-white/[0.07] whitespace-nowrap shrink-0"
                  >
                    <span className="text-[#1D1D1F] dark:text-white font-bold">
                      {filteredIndexed.length}
                    </span>
                    <span className="mx-1 opacity-60">/</span>
                    <span>{transfers.length}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Row 2: Instant Player / Club Quick Search */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 min-w-0">
              <div className="relative flex-1 min-w-0">
                <label htmlFor={searchInputId} className="sr-only">
                  {lang === 'pl'
                    ? 'Szukaj piłkarza lub klubu'
                    : 'Search player or club'}
                </label>
                <Search
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#86868B] dark:text-[#8E8E93]"
                  aria-hidden="true"
                />
                <input
                  id={searchInputId}
                  data-testid="transfer-search-input"
                  type="text"
                  inputMode="search"
                  enterKeyHint="search"
                  autoComplete="off"
                  spellCheck={false}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    lang === 'pl'
                      ? 'Szukaj piłkarza lub klubu...'
                      : 'Search player or club...'
                  }
                  className="w-full h-10 pl-10 pr-10 rounded-xl bg-black/[0.04] dark:bg-white/[0.055] border border-black/[0.07] dark:border-white/[0.09] hover:border-black/[0.14] dark:hover:border-white/[0.16] focus:border-[#0A84FF] dark:focus:border-[#0A84FF] focus:bg-white dark:focus:bg-[#111521] text-[16px] sm:text-sm font-medium text-[#1D1D1F] dark:text-[#F5F5F7] placeholder:text-[#86868B] dark:placeholder:text-[#8E8E93] transition-colors outline-none"
                />
                {searchQuery.length > 0 && (
                  <button
                    type="button"
                    data-testid="transfer-search-clear"
                    onClick={() => setSearchQuery('')}
                    aria-label={
                      lang === 'pl' ? 'Wyczyść wyszukiwanie' : 'Clear search'
                    }
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full flex items-center justify-center text-[#6E6E73] dark:text-[#A1A1AA] hover:bg-black/[0.07] dark:hover:bg-white/[0.12] hover:text-[#1D1D1F] dark:hover:text-white transition-colors cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              {hasActiveFilters && (
                <button
                  type="button"
                  data-testid="transfers-inline-reset"
                  onClick={resetAllFilters}
                  className="self-start sm:self-auto inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl bg-black/[0.045] hover:bg-black/[0.08] dark:bg-white/[0.06] dark:hover:bg-white/[0.11] border border-black/[0.07] dark:border-white/[0.09] text-xs font-semibold text-[#515154] dark:text-[#D1D1D6] hover:text-[#1D1D1F] dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.97]"
                >
                  <X className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{lang === 'pl' ? 'Wyczyść filtry' : 'Clear filters'}</span>
                </button>
              )}
            </div>

            {/* Row 3: Dynamic Top-6 Hot Club Pills (+ Pinned Followed Club First) */}
            {hotClubPills.length > 0 && (
              <div className="flex items-center gap-2 min-w-0">
                <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-[0.06em] text-[#86868B] dark:text-[#8E8E93] whitespace-nowrap shrink-0">
                  <Flame
                    className="w-3.5 h-3.5 text-[#FFB340] shrink-0"
                    aria-hidden="true"
                  />
                  <span>{lang === 'pl' ? 'Gorące kluby' : 'Hot clubs'}</span>
                </span>

                <div
                  role="group"
                  data-testid="transfer-club-pills"
                  aria-label={
                    lang === 'pl'
                      ? 'Szybki filtr najpopularniejszych klubów'
                      : 'Quick filter for top mentioned clubs'
                  }
                  className="flex flex-nowrap sm:flex-wrap items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar pr-1 sm:pr-0 max-w-full py-0.5 min-w-0 flex-1"
                >
                  {hotClubPills.map((club) => {
                    const isSelected = selectedClubId === club.id;
                    return (
                      <button
                        key={club.id}
                        type="button"
                        data-testid={`transfer-club-pill-${club.id}`}
                        data-pinned={club.isPinned ? 'true' : undefined}
                        aria-pressed={isSelected}
                        onClick={() =>
                          setSelectedClubId((prev) =>
                            prev === club.id ? null : club.id
                          )
                        }
                        className={`inline-flex items-center gap-1.5 min-h-[32px] pl-2 pr-2.5 py-1 rounded-full text-xs font-semibold border transition-all duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97] whitespace-nowrap shrink-0 cursor-pointer select-none ${
                          isSelected
                            ? 'bg-[#0A84FF] text-white border-transparent shadow-[0_6px_16px_-6px_rgba(10,132,255,0.75)]'
                            : club.isPinned
                              ? 'bg-[#FF375F]/[0.08] hover:bg-[#FF375F]/[0.14] dark:bg-[#FF375F]/[0.14] dark:hover:bg-[#FF375F]/[0.2] border-[#FF375F]/30 dark:border-[#FF375F]/35 text-[#1D1D1F] dark:text-[#F5F5F7]'
                              : 'bg-black/[0.035] hover:bg-black/[0.07] dark:bg-white/[0.05] dark:hover:bg-white/[0.095] border-black/[0.07] hover:border-black/[0.14] dark:border-white/[0.09] dark:hover:border-white/[0.16] text-[#3A3A3C] dark:text-[#D1D1D6]'
                        }`}
                      >
                        {club.isPinned && (
                          <Heart
                            className={`w-3 h-3 shrink-0 ${
                              isSelected
                                ? 'text-white fill-white'
                                : 'text-[#FF375F] fill-[#FF375F]'
                            }`}
                            aria-hidden="true"
                          />
                        )}
                        <TeamCrest
                          clubId={club.id}
                          name={club.name}
                          shortName={club.shortName}
                          primaryColor={club.primaryColor}
                          secondaryColor={club.secondaryColor}
                          size="xs"
                        />
                        <span className="max-w-[128px] truncate">
                          {club.name}
                        </span>
                        <span
                          className={`font-mono-num tabular-nums text-[10.5px] px-1.5 py-0.5 rounded-full leading-none ${
                            isSelected
                              ? 'bg-white/22 text-white'
                              : club.isPinned
                                ? 'bg-[#FF375F]/15 text-[#D91C45] dark:bg-[#FF375F]/25 dark:text-[#FF8AA2]'
                                : 'bg-black/[0.06] dark:bg-white/[0.09] text-[#6E6E73] dark:text-[#A1A1AA]'
                          }`}
                        >
                          {club.count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {filteredIndexed.length === 0 ? (
            <EmptyFilterState
              testId="transfers-empty-filter-state"
              icon={<Radio className="w-5 h-5" aria-hidden="true" />}
              title={t.transfers.emptyTitle}
              description={
                myClubsOnly && followedClubIds.length === 0
                  ? t.transfers.favoriteClubsEmptyHint
                  : searchQuery.trim() || selectedClubId
                    ? lang === 'pl'
                      ? 'Brak doniesień dla wybranego klubu lub frazy. Wyczyść wyszukiwanie albo przełącz zakładkę powyżej.'
                      : 'No transfer reports match your club or search query. Clear filters or switch tabs above.'
                    : t.transfers.emptyDesc
              }
              lang={lang}
              resetLabel={lang === 'pl' ? 'Wyczyść filtry' : 'Clear filters'}
              resetTestId="transfers-reset-filters"
              onReset={resetAllFilters}
              secondaryAction={
                myClubsOnly && onManageClubs ? (
                  <button
                    type="button"
                    onClick={onManageClubs}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-black/[0.05] hover:bg-black/[0.08] dark:bg-white/[0.07] dark:hover:bg-white/[0.11] border border-black/[0.06] dark:border-white/[0.08] text-xs font-semibold text-[#1D1D1F] dark:text-white transition-all duration-150 active:scale-[0.97] cursor-pointer"
                  >
                    <Heart
                      className="w-3.5 h-3.5 text-[#FF375F]"
                      aria-hidden="true"
                    />
                    <span>{t.transfers.manageFavorites}</span>
                  </button>
                ) : undefined
              }
            />
          ) : (
            <div
              role="tabpanel"
              aria-labelledby={`${tabIdPrefix}-${activeMode}`}
              data-testid="transfers-grid"
              className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6"
            >
              {filteredIndexed.map((entry) => (
                <TransferGridCard
                  key={entry.item.id}
                  item={entry.item}
                  isOfficial={entry.isOfficial}
                  activeBars={entry.activeBars}
                  clubRelation={entry.clubRelation}
                  detectedPlayer={entry.detectedPlayer}
                  lang={lang}
                  isTranslating={isTranslating}
                  saved={bookmarkedTransferIds.has(entry.item.id)}
                  isAdminAuthenticated={isAdminAuthenticated}
                  onSelectTransfer={onSelectTransfer}
                  onToggleTransferBookmark={onToggleTransferBookmark}
                  onOpenSocialPack={onOpenSocialPack}
                />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
});

interface TransferGridCardProps {
  item: TransferRumor;
  isOfficial: boolean;
  activeBars: 1 | 2 | 3;
  clubRelation: TransferClubRelation;
  detectedPlayer: string | null;
  lang: Language;
  isTranslating: boolean;
  saved: boolean;
  isAdminAuthenticated: boolean;
  onSelectTransfer: (transfer: TransferRumor) => void;
  onToggleTransferBookmark: (transfer: TransferRumor) => void;
  onOpenSocialPack?: (transfer: TransferRumor) => void;
}

const TransferGridCard = memo(function TransferGridCard({
  item,
  isOfficial,
  activeBars,
  clubRelation,
  detectedPlayer,
  lang,
  isTranslating,
  saved,
  isAdminAuthenticated,
  onSelectTransfer,
  onToggleTransferBookmark,
  onOpenSocialPack,
}: TransferGridCardProps) {
  const t = TRANSLATIONS[lang];
  const compactStatus = isOfficial ? 'official' : getTransferCompactStatus(item);
  const headline = getTransferDisplayTitle(item, lang);
  const pendingTranslation =
    lang === 'pl' && isTranslating && transferNeedsTranslation(item, 'pl');
  const feeLabel = item.fee[lang];
  const showFeeBadge =
    Boolean(feeLabel) &&
    feeLabel !== 'Negocjacje' &&
    feeLabel !== 'In talks' &&
    feeLabel !== 'Undisclosed';

  const statusLabel =
    compactStatus === 'official'
      ? t.transfers.statusOfficial
      : compactStatus === 'talks'
        ? t.transfers.statusTalks
        : t.transfers.statusRumor;

  const statusPillClass =
    compactStatus === 'official'
      ? 'bg-emerald-400 text-[#052E16] border-emerald-200/70 shadow-[0_6px_16px_-6px_rgba(16,185,129,0.85)]'
      : compactStatus === 'talks'
        ? 'bg-[#0A84FF]/92 text-white border-white/15'
        : 'bg-[#0B0C12]/82 text-white/95 border-white/15';

  const cardFrameClass = isOfficial
    ? 'glass-card card-featured-glow border-emerald-500/35 dark:border-emerald-400/30 shadow-[0_14px_30px_-20px_rgba(16,185,129,0.28)]'
    : 'glass-card card-interactive';

  const primaryClubId =
    clubRelation.kind === 'move'
      ? clubRelation.toClub.id
      : clubRelation.kind === 'departure'
        ? clubRelation.fromClub.id
        : clubRelation.kind === 'single'
          ? clubRelation.club.id
          : item.toClubId || item.fromClubId;
  const clubAccent = resolveClubAccentHex(
    primaryClubId,
    `${item.toClub ?? ''} ${item.fromClub ?? ''} ${headline} ${item.headline?.en ?? ''}`,
    primaryClubId ? CLUBS_BY_ID[primaryClubId]?.primaryColor : undefined
  );

  // Preserve existing 3-bar reliability meter ("Pasek pewności") intact
  const tierLabel =
    activeBars === 3
      ? lang === 'pl'
        ? 'Pewniak'
        : 'Tier 1'
      : activeBars === 2
        ? lang === 'pl'
          ? 'Wiarygodne'
          : 'Reliable'
        : lang === 'pl'
          ? 'Plotka'
          : 'Rumour';
  const barActiveClass =
    activeBars === 3
      ? 'bg-emerald-400'
      : activeBars === 2
        ? 'bg-amber-400'
        : 'bg-slate-400';
  const labelToneClass =
    activeBars === 3
      ? 'text-emerald-300'
      : activeBars === 2
        ? 'text-amber-300'
        : 'text-slate-300';

  return (
    <article
      data-testid="transfer-card"
      data-status={compactStatus}
      onMouseMove={handleClubSpotlightMouseMove}
      style={{ '--club-accent': clubAccent } as CSSProperties}
      className={`h-full min-w-0 group cv-transfer-card relative rounded-3xl overflow-hidden flex flex-col club-spotlight ${cardFrameClass}`}
    >
      {/* Subtle emerald top accent line on ✅ OFICJALNIE (Done Deal) cards */}
      {isOfficial && (
        <div
          data-testid="transfer-official-accent"
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-30 h-[3px] bg-gradient-to-r from-emerald-400 via-emerald-300 to-teal-400 shadow-[0_0_12px_rgba(16,185,129,0.55)]"
        />
      )}

      {/* Admin-only tiny corner badge button (hidden for regular visitors) */}
      {isAdminAuthenticated && onOpenSocialPack && (
        <button
          type="button"
          data-testid="transfer-admin-social-pack-btn"
          onClick={(e) => {
            e.stopPropagation();
            onOpenSocialPack(item);
          }}
          aria-label={`Paczka IG / TT: ${headline}`}
          title="Paczka IG / TT"
          className="absolute top-3 right-12 z-20 h-8 px-2.5 rounded-full bg-[#0A84FF]/92 hover:bg-[#2997FF] border border-white/25 text-white text-[10px] font-extrabold tracking-wide flex items-center justify-center shadow-[0_6px_16px_-4px_rgba(10,132,255,0.85)] transition-all active:scale-95 cursor-pointer"
        >
          IG/TT
        </button>
      )}

      {/* Top-right Bookmark icon button (sibling of main button -> zero nested buttons) */}
      <button
        type="button"
        data-testid="transfer-bookmark-btn"
        onClick={(e) => {
          e.stopPropagation();
          onToggleTransferBookmark(item);
        }}
        aria-pressed={saved}
        aria-label={`${
          saved ? t.bookmarks.unsaveAria : t.bookmarks.saveAria
        }: ${headline}`}
        title={saved ? t.bookmarks.unsaveAria : t.bookmarks.saveAria}
        className={`absolute top-3 right-3 z-20 w-8 h-8 rounded-full flex items-center justify-center border transition-all duration-150 active:scale-[0.97] cursor-pointer shrink-0 ${
          saved
            ? 'bg-[#FFB340] border-transparent text-[#1D1D1F] shadow-[0_6px_16px_-4px_rgba(255,179,64,0.85)]'
            : 'bg-[#0B0C12]/78 hover:bg-[#0B0C12]/92 border-white/16 text-white/90'
        }`}
      >
        <Bookmark
          className={`w-3.5 h-3.5 shrink-0 ${saved ? 'fill-current' : ''}`}
          aria-hidden="true"
        />
      </button>

      {/* Clickable Card Surface -> 1-click open in TransferDetailModal / Reader */}
      <button
        type="button"
        data-testid="transfer-card-trigger"
        onClick={() => onSelectTransfer(item)}
        aria-label={headline}
        className="w-full min-w-0 flex-1 flex flex-col text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0A84FF]"
      >
        {/* 16:10 Real Player Photo Header (RSS -> PL/EN Wikipedia -> Club Crest) */}
        <TransferCardPhoto
          transfer={item}
          clubRelation={clubRelation}
          alt={headline}
          aspectClass="aspect-[16/10]"
        >
          {/* Top-left overlay: Compact Status Pill + 3-Bar Reliability Meter */}
          <div
            className={`absolute left-3 top-3 z-10 flex flex-wrap items-center gap-1.5 ${
              isAdminAuthenticated && onOpenSocialPack ? 'right-24' : 'right-12'
            }`}
          >
            <span
              data-testid="transfer-status-pill"
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10.5px] font-extrabold tracking-[0.03em] border whitespace-nowrap shrink-0 ${statusPillClass}`}
            >
              {compactStatus === 'official' ? (
                <span aria-hidden="true" className="leading-none">
                  ✅
                </span>
              ) : compactStatus === 'talks' ? (
                <ShieldCheck className="w-3 h-3 shrink-0" aria-hidden="true" />
              ) : (
                <Flame className="w-3 h-3 shrink-0" aria-hidden="true" />
              )}
              <span>{statusLabel}</span>
            </span>

            <span
              data-testid="transfer-reliability-pill"
              data-reliability-tier={activeBars}
              title={`${tierLabel} (${item.reliability}/10)`}
              aria-label={`${t.transfers.reliabilityMeter}: ${tierLabel} (${item.reliability}/10)`}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#0B0C12]/82 border border-white/15 text-white text-[10.5px] font-bold whitespace-nowrap shrink-0"
            >
              <span
                aria-hidden="true"
                data-testid="transfer-reliability-bars"
                className="inline-flex items-end gap-[2px] h-2.5"
              >
                <span
                  className={`w-[3px] h-[5px] rounded-full ${
                    activeBars >= 1 ? barActiveClass : 'bg-white/20'
                  }`}
                />
                <span
                  className={`w-[3px] h-[7.5px] rounded-full ${
                    activeBars >= 2 ? barActiveClass : 'bg-white/20'
                  }`}
                />
                <span
                  className={`w-[3px] h-[10px] rounded-full ${
                    activeBars >= 3 ? barActiveClass : 'bg-white/20'
                  }`}
                />
              </span>
              <span className={labelToneClass}>{tierLabel}</span>
              <span className="font-mono-num tabular-nums text-[10px] text-white/65">
                {item.reliability}/10
              </span>
            </span>

            {pendingTranslation && (
              <span
                data-testid="translating-pill"
                className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#0B0C12]/80 border border-white/15 text-white/90 text-[9.5px] font-semibold animate-pulse whitespace-nowrap shrink-0"
              >
                Tłumaczenie...
              </span>
            )}
          </div>

          {/* Bottom photo overlay: Optional Price Pill (right) + Tier-1 Insider tag (left) */}
          <div className="absolute inset-x-3 bottom-2.5 z-10 flex items-center justify-between gap-2">
            <div className="min-w-0">
              {item.matchedJournalists && item.matchedJournalists.length > 0 && (
                <span
                  data-testid="transfer-journalist-tag"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#0B0C12]/82 border border-[#FFB340]/40 text-[#FFB340] text-[10.5px] font-semibold max-w-full truncate"
                >
                  <Radio className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.matchedJournalists[0]}</span>
                </span>
              )}
            </div>

            {showFeeBadge && (
              <span
                data-testid="transfer-fee-pill"
                className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#FFB340] text-[#1D1D1F] font-mono-num text-[11px] font-extrabold tracking-tight shadow-[0_6px_16px_-6px_rgba(255,179,64,0.85)] shrink-0"
              >
                {feeLabel}
              </span>
            )}
          </div>
        </TransferCardPhoto>

        {/* Compact 2-Second Scannable Card Body */}
        <div className="p-4 sm:p-5 flex-1 min-w-0 flex flex-col gap-3.5">
          <div className="space-y-1.5 min-w-0">
            {/* Player Name Kicker + Crisp Timestamp */}
            <div className="flex items-center justify-between gap-2 min-w-0">
              <span
                data-testid="transfer-player-name"
                className={`text-xs font-bold tracking-[-0.01em] truncate min-w-0 ${
                  detectedPlayer
                    ? isOfficial
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-[#0A84FF] dark:text-[#5AC8FA]'
                    : 'text-[#6E6E73] dark:text-[#8E8E93]'
                }`}
              >
                {detectedPlayer || item.sourceName}
              </span>
              <span className="font-mono-num tabular-nums text-[11px] text-[#86868B] dark:text-[#8E8E93] whitespace-nowrap shrink-0">
                {item.updatedAgo[lang]}
              </span>
            </div>

            {/* Crisp 2-line Rumour Headline */}
            <h2 className="font-display font-bold text-[16px] sm:text-[17px] leading-[1.2] tracking-[-0.02em] text-[#1D1D1F] dark:text-[#F5F5F7] group-hover:text-[#0A84FF] dark:group-hover:text-[#5AC8FA] transition-colors line-clamp-2 text-balance">
              {headline}
            </h2>
          </div>

          {/* Clean Club Direction Badge + Visible Source Badge Footer */}
          <div className="mt-auto pt-3 border-t border-black/[0.06] dark:border-white/[0.06] flex items-center justify-between gap-2 min-w-0">
            <div
              data-testid="transfer-club-tags"
              className="min-w-0 flex-1 flex items-center gap-1.5"
            >
              {clubRelation.kind === 'move' && (
                <span
                  data-testid="transfer-club-move"
                  className="inline-flex items-center gap-1.5 pl-1 pr-2 py-0.5 rounded-full apple-meta-tag text-[11px] font-semibold max-w-full"
                >
                  <TeamCrest
                    clubId={clubRelation.fromClub.id}
                    name={clubRelation.fromClub.name}
                    shortName={clubRelation.fromClub.shortName}
                    primaryColor={clubRelation.fromClub.primaryColor}
                    secondaryColor={clubRelation.fromClub.secondaryColor}
                    size="xs"
                  />
                  <span className="truncate max-w-[66px] sm:max-w-[82px]">
                    {clubRelation.fromClub.name}
                  </span>
                  <ArrowRight
                    className="w-3 h-3 text-[#86868B] dark:text-[#8E8E93] shrink-0"
                    aria-hidden="true"
                  />
                  <TeamCrest
                    clubId={clubRelation.toClub.id}
                    name={clubRelation.toClub.name}
                    shortName={clubRelation.toClub.shortName}
                    primaryColor={clubRelation.toClub.primaryColor}
                    secondaryColor={clubRelation.toClub.secondaryColor}
                    size="xs"
                  />
                  <span className="truncate max-w-[66px] sm:max-w-[82px]">
                    {clubRelation.toClub.name}
                  </span>
                </span>
              )}

              {clubRelation.kind === 'departure' && (
                <span
                  data-testid="transfer-club-departure"
                  className="inline-flex items-center gap-1.5 pl-1 pr-2 py-0.5 rounded-full apple-meta-tag text-[11px] font-semibold max-w-full"
                >
                  <TeamCrest
                    clubId={clubRelation.fromClub.id}
                    name={clubRelation.fromClub.name}
                    shortName={clubRelation.fromClub.shortName}
                    primaryColor={clubRelation.fromClub.primaryColor}
                    secondaryColor={clubRelation.fromClub.secondaryColor}
                    size="xs"
                  />
                  <span className="truncate max-w-[88px] sm:max-w-[100px]">
                    {clubRelation.fromClub.name}
                  </span>
                  <ArrowRight
                    className="w-3 h-3 text-[#86868B] dark:text-[#8E8E93] shrink-0"
                    aria-hidden="true"
                  />
                  <span className="truncate opacity-80 font-medium">
                    {clubRelation.targetLabel[lang]}
                  </span>
                </span>
              )}

              {clubRelation.kind === 'single' && (
                <span
                  data-testid="transfer-club-single"
                  className="inline-flex items-center gap-1.5 pl-1 pr-2 py-0.5 rounded-full apple-meta-tag text-[11px] font-semibold max-w-full"
                >
                  <TeamCrest
                    clubId={clubRelation.club.id}
                    name={clubRelation.club.name}
                    shortName={clubRelation.club.shortName}
                    primaryColor={clubRelation.club.primaryColor}
                    secondaryColor={clubRelation.club.secondaryColor}
                    size="xs"
                  />
                  <span className="opacity-70 font-medium shrink-0">
                    {clubRelation.label[lang]}:
                  </span>
                  <span className="truncate max-w-[96px] sm:max-w-[115px]">
                    {clubRelation.club.name}
                  </span>
                </span>
              )}

              {clubRelation.kind === 'none' && (
                <span
                  data-testid="transfer-source-badge"
                  className="inline-flex items-center px-2 py-0.5 rounded-full apple-meta-tag text-[10.5px] font-semibold truncate max-w-full"
                >
                  {item.sourceName}
                </span>
              )}
            </div>

            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#86868B] dark:text-[#8E8E93] shrink-0">
              {clubRelation.kind !== 'none' && (
                <span
                  data-testid="transfer-source-badge"
                  className="inline-flex items-center px-2 py-0.5 rounded-full apple-meta-tag text-[10px] font-semibold truncate max-w-[82px] sm:max-w-[96px]"
                >
                  {item.sourceName}
                </span>
              )}
              <ChevronRight
                className="w-3.5 h-3.5 opacity-60 group-hover:translate-x-0.5 group-hover:text-[#0A84FF] transition-all shrink-0"
                aria-hidden="true"
              />
            </span>
          </div>
        </div>
      </button>
    </article>
  );
});
