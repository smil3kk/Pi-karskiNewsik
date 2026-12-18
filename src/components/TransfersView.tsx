import { useMemo, useState } from 'react';
import {
  Bookmark,
  CheckCircle2,
  ExternalLink,
  Flame,
  Heart,
  Radio,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type {
  Language,
  StudioItem,
  TransferClubTag,
  TransferFilter,
  TransferReliabilityTier,
  TransferRumor,
} from '../types/portal';
import { CLUBS_BY_ID } from '../data/catalog';
import { TRANSLATIONS } from '../data/translations';
import {
  filterTransfers,
  isJournalistRadarTransfer,
} from '../utils/portalLogic';
import { resolveClubDisplay } from '../utils/clubResolver';
import {
  isBookmarked,
  type SavedBookmarkItem,
} from '../utils/readerBookmarks';
import { getTransferReliabilityTier } from '../../services/transferParser';
import { LiveEmptyState } from './LiveDataState';
import { TransferCardSkeleton } from './ui/Skeletons';

interface TransfersViewProps {
  lang: Language;
  transfers: TransferRumor[];
  isLoading: boolean;
  error: string | null;
  onFetchLive: () => void;
  followedClubIds: string[];
  myClubsOnly: boolean;
  onToggleMyClubsOnly: () => void;
  onOpenStudio: (item: StudioItem) => void;
  onManageClubs?: () => void;
  bookmarks: SavedBookmarkItem[];
  onToggleTransferBookmark: (transfer: TransferRumor) => void;
}

function resolveCardClubTags(
  item: TransferRumor,
  lang: Language
): TransferClubTag[] {
  if (item.mentionedClubs && item.mentionedClubs.length > 0) {
    return item.mentionedClubs.slice(0, 4);
  }

  const fallbackTags: TransferClubTag[] = [];
  const skipIds = new Set(['transfer-market', 'external-club', 'target-club']);
  const candidates: Array<{ id?: string; name?: string }> = [
    { id: item.fromClubId, name: item.fromClub },
    { id: item.toClubId, name: item.toClub },
  ];

  for (const c of candidates) {
    if (!c.id || skipIds.has(c.id)) continue;
    if (c.name && (c.name === item.sourceName || c.name === 'Transfer Market' || c.name === 'Rynek transferowy')) {
      continue;
    }
    const resolved = resolveClubDisplay(c.id, c.name, CLUBS_BY_ID, lang);
    if (!fallbackTags.some((t) => t.id === resolved.id)) {
      fallbackTags.push({
        id: resolved.id,
        name: resolved.name,
        shortName: resolved.shortName,
        primaryColor: resolved.primaryColor,
        secondaryColor: resolved.secondaryColor,
      });
    }
  }

  return fallbackTags;
}

function getTierVisuals(tier: TransferReliabilityTier) {
  if (tier === 'confirmed') {
    return {
      cardClass: 'glass-card-gold card-featured-glow',
      statusPillClass:
        'bg-[#FFB340]/16 dark:bg-[#FFB340]/18 text-[#9A5B00] dark:text-[#FFB340] border-[#FFB340]/35',
      segmentActiveClass: 'bg-gradient-to-r from-[#FF9F0A] to-[#FFD60A]',
      scoreTextClass: 'text-[#9A5B00] dark:text-[#FFB340]',
    };
  }
  if (tier === 'reliable') {
    return {
      cardClass: 'glass-card card-interactive',
      statusPillClass:
        'bg-[#0A84FF]/14 dark:bg-[#0A84FF]/18 text-[#0060DF] dark:text-[#64B5FF] border-[#0A84FF]/30',
      segmentActiveClass: 'bg-gradient-to-r from-[#0A84FF] to-[#38BDF8]',
      scoreTextClass: 'text-[#0060DF] dark:text-[#64B5FF]',
    };
  }
  return {
    cardClass: 'glass-card card-interactive',
    statusPillClass:
      'bg-[#FF375F]/12 dark:bg-[#FF375F]/16 text-[#D70039] dark:text-[#FF6482] border-[#FF375F]/30',
    segmentActiveClass: 'bg-gradient-to-r from-[#FF375F] to-[#FF6482]',
    scoreTextClass: 'text-[#D70039] dark:text-[#FF6482]',
  };
}

export function TransfersView({
  lang,
  transfers,
  isLoading,
  error,
  onFetchLive,
  followedClubIds,
  myClubsOnly,
  onToggleMyClubsOnly,
  onOpenStudio,
  onManageClubs,
  bookmarks,
  onToggleTransferBookmark,
}: TransfersViewProps) {
  const [activeFilter, setActiveFilter] = useState<TransferFilter>('all');
  const t = TRANSLATIONS[lang];

  const baseList = useMemo(
    () =>
      filterTransfers(
        transfers,
        'all',
        false,
        myClubsOnly,
        followedClubIds,
        CLUBS_BY_ID
      ),
    [transfers, myClubsOnly, followedClubIds]
  );

  const counts = useMemo(() => {
    let confirmed = 0;
    let reliable = 0;
    let journalists = 0;
    for (const item of baseList) {
      const tier = getTransferReliabilityTier(item);
      if (tier === 'confirmed' || item.reliability >= 9) confirmed += 1;
      if (item.reliability >= 7) reliable += 1;
      if (isJournalistRadarTransfer(item)) journalists += 1;
    }
    return {
      all: baseList.length,
      confirmed,
      reliable,
      journalists,
    };
  }, [baseList]);

  const filtered = useMemo(
    () =>
      filterTransfers(
        transfers,
        activeFilter,
        false,
        myClubsOnly,
        followedClubIds,
        CLUBS_BY_ID
      ),
    [transfers, activeFilter, myClubsOnly, followedClubIds]
  );

  const filterPills: Array<{
    id: Extract<TransferFilter, 'all' | 'confirmed' | 'reliable' | 'journalists'>;
    label: string;
    count: number;
    accent: 'sapphire' | 'gold' | 'indigo';
  }> = [
    { id: 'all', label: t.transfers.filterAll, count: counts.all, accent: 'sapphire' },
    {
      id: 'confirmed',
      label: t.transfers.filterConfirmed,
      count: counts.confirmed,
      accent: 'gold',
    },
    {
      id: 'reliable',
      label: t.transfers.filterReliable,
      count: counts.reliable,
      accent: 'sapphire',
    },
    {
      id: 'journalists',
      label: t.transfers.filterJournalists,
      count: counts.journalists,
      accent: 'indigo',
    },
  ];

  const resetAllFilters = () => {
    setActiveFilter('all');
    if (myClubsOnly) onToggleMyClubsOnly();
  };

  return (
    <div className="space-y-7">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1.5">
          <h1 className="font-display font-bold text-3xl sm:text-4xl tracking-[-0.03em] text-[#1D1D1F] dark:text-[#F5F5F7]">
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
            <span className="text-[#0A84FF] font-bold">{filtered.length}</span>{' '}
            {t.transfers.ofTotal}{' '}
            <span className="text-[#1D1D1F] dark:text-white font-semibold">
              {transfers.length}
            </span>
          </div>
        )}
      </div>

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
          {/* Sleek Apple Filter Pills Bar + Favorite Clubs iOS Switch */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 sm:pb-5 border-b border-black/[0.07] dark:border-white/[0.08]">
            <div
              role="group"
              aria-label="Transfer reliability filter"
              className="flex flex-nowrap sm:flex-wrap items-center gap-2 overflow-x-auto no-scrollbar scroll-fade-x pr-6 sm:pr-0 max-w-full pb-0.5 sm:pb-0"
            >
              {filterPills.map((pill) => {
                const active = activeFilter === pill.id;
                const activeClass =
                  pill.accent === 'gold'
                    ? 'bg-[#FFB340] text-[#1D1D1F] shadow-[0_8px_20px_-8px_rgba(255,179,64,0.85)] border-transparent'
                    : pill.accent === 'indigo'
                      ? 'bg-[#5E5CE6] text-white shadow-[0_8px_20px_-8px_rgba(94,92,230,0.8)] border-transparent'
                      : 'bg-[#0A84FF] text-white shadow-[0_8px_20px_-8px_rgba(10,132,255,0.8)] border-transparent';

                return (
                  <button
                    key={pill.id}
                    type="button"
                    data-testid={`transfer-filter-${pill.id}`}
                    onClick={() => setActiveFilter(pill.id)}
                    aria-pressed={active}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-xs font-semibold border transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] whitespace-nowrap cursor-pointer ${
                      active
                        ? activeClass
                        : 'bg-black/[0.04] hover:bg-black/[0.07] dark:bg-white/[0.055] dark:hover:bg-white/[0.1] border-black/[0.06] dark:border-white/[0.09] text-[#515154] dark:text-[#C7C7CC]'
                    }`}
                  >
                    {pill.id === 'confirmed' && (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    )}
                    {pill.id === 'reliable' && (
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    )}
                    {pill.id === 'journalists' && (
                      <Radio className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>{pill.label}</span>
                    <span
                      className={`font-mono-num text-[11px] px-1.5 py-0.5 rounded-full leading-none ${
                        active
                          ? pill.accent === 'gold'
                            ? 'bg-black/15 text-[#1D1D1F]'
                            : 'bg-white/20 text-white'
                          : 'bg-black/[0.06] dark:bg-white/[0.09] text-[#6E6E73] dark:text-[#A1A1AA]'
                      }`}
                    >
                      {pill.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <label
              className={`inline-flex items-center gap-3 cursor-pointer select-none px-4 py-2 rounded-full glass-card self-start lg:self-auto ${
                myClubsOnly ? 'ring-1 ring-[#0A84FF]/45' : ''
              }`}
            >
              <Heart
                className={`w-4 h-4 ${
                  myClubsOnly
                    ? 'text-[#FF375F] fill-[#FF375F]'
                    : 'text-[#FF375F]'
                }`}
                aria-hidden="true"
              />
              <span className="text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] whitespace-nowrap inline-flex items-center gap-1.5">
                <span>{t.transfers.favoriteClubsOnly}</span>
                <span className="font-mono-num text-[11px] text-[#86868B] dark:text-[#8E8E93]">
                  {followedClubIds.length}
                </span>
              </span>
              <button
                type="button"
                role="switch"
                data-testid="toggle-favorite-clubs"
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

          {filtered.length === 0 ? (
            <div className="rounded-[24px] glass-card p-10 text-center space-y-3">
              <h2 className="font-display font-bold text-xl text-[#1D1D1F] dark:text-white">
                {t.transfers.emptyTitle}
              </h2>
              <p className="text-sm text-[#515154] dark:text-[#A1A1AA] max-w-md mx-auto">
                {myClubsOnly && followedClubIds.length === 0
                  ? t.transfers.favoriteClubsEmptyHint
                  : t.transfers.emptyDesc}
              </p>
              <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  data-testid="transfers-reset-filters"
                  onClick={resetAllFilters}
                  className="inline-flex items-center px-5 py-2.5 rounded-full bg-[#0A84FF] text-white text-xs font-semibold cursor-pointer"
                >
                  {t.transfers.resetFilters}
                </button>
                {myClubsOnly && onManageClubs && (
                  <button
                    type="button"
                    onClick={onManageClubs}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-black/[0.06] dark:bg-white/[0.09] text-xs font-semibold text-[#1D1D1F] dark:text-white cursor-pointer"
                  >
                    <Heart className="w-3.5 h-3.5 text-[#FF375F]" aria-hidden="true" />
                    <span>{t.transfers.manageFavorites}</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div
              data-testid="transfers-grid"
              className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
            >
              {filtered.map((item) => {
                const tier = getTransferReliabilityTier(item);
                const visuals = getTierVisuals(tier);
                const clubTags = resolveCardClubTags(item, lang);
                const saved = isBookmarked(bookmarks, 'transfer', item.id);
                const headline = item.headline?.[lang] ?? item.playerName;
                const snippet = item.aiJustification?.[lang] ?? item.sourceNote[lang];
                const reliabilityReason = item.reliabilityReason?.[lang];
                const feeLabel = item.fee[lang];
                const showFeeBadge =
                  Boolean(feeLabel) &&
                  feeLabel !== 'Negocjacje' &&
                  feeLabel !== 'In talks' &&
                  feeLabel !== 'Undisclosed';
                const statusLabel =
                  tier === 'confirmed'
                    ? t.transfers.statusConfirmed
                    : tier === 'reliable'
                      ? t.transfers.statusReliable
                      : t.transfers.statusRumor;

                return (
                  <article
                    key={item.id}
                    data-testid="transfer-card"
                    data-tier={tier}
                    className={`rounded-[24px] p-5 sm:p-6 flex flex-col justify-between gap-4 ${visuals.cardClass}`}
                  >
                    <div className="space-y-3.5">
                      {/* Top row: Status Pill (Gold / Sapphire / Coral) + Relative Time + Bookmark */}
                      <div className="flex items-center justify-between gap-2">
                        <span
                          data-testid="transfer-status-pill"
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold tracking-[0.03em] border ${visuals.statusPillClass}`}
                        >
                          {tier === 'confirmed' ? (
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          ) : tier === 'reliable' ? (
                            <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          ) : (
                            <Flame className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          )}
                          <span>{statusLabel}</span>
                        </span>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono-num text-[11px] text-[#86868B] dark:text-[#8E8E93]">
                            {item.updatedAgo[lang]}
                          </span>
                          <button
                            type="button"
                            data-testid="transfer-bookmark-btn"
                            onClick={() => onToggleTransferBookmark(item)}
                            aria-pressed={saved}
                            aria-label={`${
                              saved ? t.bookmarks.unsaveAria : t.bookmarks.saveAria
                            }: ${headline}`}
                            title={saved ? t.bookmarks.unsaveAria : t.bookmarks.saveAria}
                            className={`w-7 h-7 rounded-full flex items-center justify-center border transition-all active:scale-95 cursor-pointer shrink-0 ${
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
                        </div>
                      </div>

                      {/* Translated Headline + Fee Accent */}
                      <div className="space-y-1.5">
                        <h2 className="font-display font-bold text-[17px] sm:text-lg leading-snug tracking-[-0.02em] text-[#1D1D1F] dark:text-[#F5F5F7] text-balance line-clamp-3">
                          {headline}
                        </h2>
                        {showFeeBadge && (
                          <div className="inline-flex items-center gap-1.5 font-mono-num text-xs font-bold text-[#0A84FF]">
                            <span>{feeLabel}</span>
                          </div>
                        )}
                      </div>

                      {/* Extracted Club Tags Strip (120-Club Dictionary) + Journalist Attribution */}
                      {(clubTags.length > 0 ||
                        (item.matchedJournalists && item.matchedJournalists.length > 0)) && (
                        <div
                          data-testid="transfer-club-tags"
                          className="flex flex-wrap items-center gap-1.5"
                        >
                          {clubTags.map((club) => (
                            <span
                              key={club.id}
                              data-testid="transfer-club-tag"
                              className="inline-flex items-center gap-1.5 pl-1.5 pr-2.5 py-1 rounded-full bg-black/[0.045] dark:bg-white/[0.065] border border-black/[0.05] dark:border-white/[0.09] text-[11px] font-semibold text-[#1D1D1F] dark:text-[#E4E4E7]"
                            >
                              <span
                                className="w-4 h-4 rounded-full flex items-center justify-center text-[8px] font-mono-num font-bold text-white shrink-0 shadow-xs"
                                style={{
                                  backgroundColor: club.primaryColor,
                                }}
                                aria-hidden="true"
                              >
                                {club.shortName.slice(0, 2)}
                              </span>
                              <span className="truncate max-w-[140px]">{club.name}</span>
                            </span>
                          ))}

                          {item.matchedJournalists?.slice(0, 2).map((journalist) => (
                            <span
                              key={journalist}
                              data-testid="transfer-journalist-tag"
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#5E5CE6]/12 dark:bg-[#5E5CE6]/20 border border-[#5E5CE6]/25 text-[11px] font-semibold text-[#4338CA] dark:text-[#A5B4FC]"
                            >
                              <Radio className="w-3 h-3 shrink-0" aria-hidden="true" />
                              <span>{journalist}</span>
                            </span>
                          ))}
                        </div>
                      )}

                      {/* Smooth 10-Segment Colored Reliability Meter */}
                      <div
                        data-testid="reliability-meter"
                        className="rounded-2xl p-3 bg-black/[0.03] dark:bg-white/[0.035] border border-black/[0.045] dark:border-white/[0.07] space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-[#6E6E73] dark:text-[#A1A1AA] font-medium">
                            {t.transfers.reliabilityMeter}
                          </span>
                          <span className={`font-mono-num font-bold ${visuals.scoreTextClass}`}>
                            {item.reliability}/10
                          </span>
                        </div>

                        <div
                          className="grid grid-cols-10 gap-1"
                          role="meter"
                          aria-valuemin={1}
                          aria-valuemax={10}
                          aria-valuenow={item.reliability}
                          aria-label={`${t.transfers.reliabilityMeter}: ${item.reliability} / 10`}
                        >
                          {Array.from({ length: 10 }, (_, idx) => (
                            <span
                              key={idx}
                              data-filled={idx < item.reliability ? 'true' : 'false'}
                              className={`h-1.5 rounded-full transition-all duration-300 ${
                                idx < item.reliability
                                  ? visuals.segmentActiveClass
                                  : 'bg-black/[0.08] dark:bg-white/[0.11]'
                              }`}
                            />
                          ))}
                        </div>

                        {reliabilityReason && (
                          <p className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93] leading-snug">
                            {reliabilityReason}
                          </p>
                        )}
                      </div>

                      {/* Concise Translated Context Snippet */}
                      {snippet && snippet !== headline && (
                        <p className="text-xs text-[#515154] dark:text-[#A1A1AA] leading-relaxed line-clamp-2">
                          {snippet}
                        </p>
                      )}
                    </div>

                    {/* Bottom Action Row: Clickable Original Source Pill + Grafika IG/TT Button */}
                    <div className="pt-2 border-t border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-2">
                      {item.sourceUrl ? (
                        <a
                          href={item.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          data-testid="transfer-source-link"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.06] dark:hover:bg-white/[0.12] border border-black/[0.05] dark:border-white/[0.08] text-[11px] font-semibold text-[#1D1D1F] dark:text-[#E4E4E7] transition-colors min-w-0 max-w-[54%]"
                        >
                          <span className="truncate">{item.sourceName}</span>
                          <ExternalLink className="w-3 h-3 text-[#0A84FF] shrink-0" aria-hidden="true" />
                        </a>
                      ) : (
                        <span className="inline-flex items-center px-3 py-1.5 rounded-full bg-black/[0.04] dark:bg-white/[0.06] text-[11px] font-semibold text-[#6E6E73] dark:text-[#A1A1AA] truncate max-w-[54%]">
                          {item.sourceName}
                        </span>
                      )}

                      <button
                        type="button"
                        data-testid="transfer-studio-btn"
                        onClick={() => onOpenStudio({ type: 'transfer', data: item })}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#0A84FF]/12 hover:bg-[#0A84FF] text-[#0060DF] dark:text-[#64B5FF] hover:text-white dark:hover:text-white border border-[#0A84FF]/25 hover:border-transparent text-xs font-semibold transition-all active:scale-[0.97] shrink-0 cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{t.transfers.studioShortBtn}</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
