import { memo, useMemo, useState, type CSSProperties } from 'react';
import {
  ArrowRight,
  Bookmark,
  CheckCircle2,
  ChevronRight,
  Flame,
  Heart,
  Radio,
  ShieldCheck,
} from 'lucide-react';
import type {
  Language,
  TransferFilter,
  TransferRumor,
} from '../types/portal';
import { CLUBS_BY_ID } from '../data/catalog';
import { TRANSLATIONS } from '../data/translations';
import {
  handleClubSpotlightMouseMove,
  resolveClubAccentHex,
} from '../utils/clubColors';
import {
  filterTransfers,
  isJournalistRadarTransfer,
} from '../utils/portalLogic';
import type { SavedBookmarkItem } from '../utils/readerBookmarks';
import { getTransferReliabilityTier } from '../../services/transferParser';
import {
  extractPlayerNameFromTransfer,
  getTransferCompactStatus,
  resolveTransferClubRelation,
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

  const bookmarkedTransferIds = useMemo(
    () =>
      new Set(bookmarks.filter((b) => b.kind === 'transfer').map((b) => b.id)),
    [bookmarks]
  );

  const filterPills = useMemo<
    Array<{
      id: Extract<TransferFilter, 'all' | 'confirmed' | 'reliable' | 'journalists'>;
      label: string;
      count: number;
      accent: 'sapphire' | 'gold';
    }>
  >(
    () => [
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
        accent: 'sapphire',
      },
    ],
    [
      t.transfers.filterAll,
      t.transfers.filterConfirmed,
      t.transfers.filterReliable,
      t.transfers.filterJournalists,
      counts,
    ]
  );

  const resetAllFilters = () => {
    setActiveFilter('all');
    if (myClubsOnly) onToggleMyClubsOnly();
  };

  return (
    <div className={embedded ? 'space-y-6' : 'space-y-8'}>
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
              <span className="text-[#1D1D1F] dark:text-white font-bold">{filtered.length}</span>{' '}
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
          {/* Sleek Apple Filter Pills Bar + Favorite Clubs iOS Switch */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 sm:pb-5 border-b border-black/[0.06] dark:border-white/[0.06]">
            <div
              role="group"
              aria-label="Transfer reliability filter"
              className="flex flex-nowrap sm:flex-wrap items-center gap-2 overflow-x-auto no-scrollbar scroll-fade-x pr-6 sm:pr-0 max-w-full pb-0.5 sm:pb-0"
            >
              {filterPills.map((pill) => {
                const active = activeFilter === pill.id;
                const activeClass =
                  pill.accent === 'gold'
                    ? 'bg-[#FFB340] text-[#1D1D1F] shadow-[0_8px_20px_-8px_rgba(255,179,64,0.75)] border-transparent'
                    : 'bg-[#0A84FF] text-white shadow-[0_8px_20px_-8px_rgba(10,132,255,0.75)] border-transparent';

                return (
                  <button
                    key={pill.id}
                    type="button"
                    data-testid={`transfer-filter-${pill.id}`}
                    onClick={() => setActiveFilter(pill.id)}
                    aria-pressed={active}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-xs font-semibold border transition-all duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.97] whitespace-nowrap cursor-pointer ${
                      active
                        ? activeClass
                        : 'bg-black/[0.04] hover:bg-black/[0.07] dark:bg-white/[0.055] dark:hover:bg-white/[0.1] border-black/[0.06] hover:border-black/[0.14] dark:border-white/[0.09] dark:hover:border-white/[0.16] text-[#515154] dark:text-[#C7C7CC]'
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
                className={`w-4 h-4 transition-colors ${
                  myClubsOnly
                    ? 'text-[#FF375F] fill-[#FF375F]'
                    : 'text-[#86868B] dark:text-[#8E8E93]'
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
            <EmptyFilterState
              testId="transfers-empty-filter-state"
              icon={<Radio className="w-5 h-5" aria-hidden="true" />}
              title={t.transfers.emptyTitle}
              description={
                myClubsOnly && followedClubIds.length === 0
                  ? t.transfers.favoriteClubsEmptyHint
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
                    <Heart className="w-3.5 h-3.5 text-[#FF375F]" aria-hidden="true" />
                    <span>{t.transfers.manageFavorites}</span>
                  </button>
                ) : undefined
              }
            />
          ) : (
            <div
              data-testid="transfers-grid"
              className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6"
            >
              {filtered.map((item) => {
                const compactStatus = getTransferCompactStatus(item);
                const clubRelation = resolveTransferClubRelation(item);
                const detectedPlayer =
                  item.detectedPlayerName ||
                  extractPlayerNameFromTransfer(item) ||
                  null;
                const saved = bookmarkedTransferIds.has(item.id);
                const headline = getTransferDisplayTitle(item, lang);
                const pendingTranslation =
                  lang === 'pl' &&
                  isTranslating &&
                  transferNeedsTranslation(item, 'pl');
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
                    ? 'bg-[#FFB340] text-[#1D1D1F] border-transparent shadow-[0_6px_16px_-6px_rgba(255,179,64,0.8)]'
                    : compactStatus === 'talks'
                      ? 'bg-[#0A84FF]/92 text-white border-white/15'
                      : 'bg-[#0B0C12]/82 text-white/95 border-white/15';

                const cardFrameClass =
                  compactStatus === 'official'
                    ? 'glass-card-gold card-featured-glow'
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

                return (
                  <article
                    key={item.id}
                    data-testid="transfer-card"
                    data-status={compactStatus}
                    onMouseMove={handleClubSpotlightMouseMove}
                    style={{ '--club-accent': clubAccent } as CSSProperties}
                    className={`h-full min-w-0 group cv-transfer-card relative rounded-3xl overflow-hidden flex flex-col club-spotlight ${cardFrameClass}`}
                  >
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

                    {/* Clickable Card Surface -> Opens TransferDetailModal */}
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
                        {/* Top-left overlay: Compact Status Pill + Reliability X/10 */}
                        <div className="absolute left-3 right-12 top-3 z-10 flex flex-wrap items-center gap-1.5">
                          <span
                            data-testid="transfer-status-pill"
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10.5px] font-bold tracking-[0.03em] border whitespace-nowrap shrink-0 ${statusPillClass}`}
                          >
                            {compactStatus === 'official' ? (
                              <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                            ) : compactStatus === 'talks' ? (
                              <ShieldCheck className="w-3 h-3 shrink-0" aria-hidden="true" />
                            ) : (
                              <Flame className="w-3 h-3 shrink-0" aria-hidden="true" />
                            )}
                            <span>{statusLabel}</span>
                          </span>

                          {(() => {
                            const effectiveScore =
                              compactStatus === 'official'
                                ? Math.max(item.reliability, 9)
                                : item.reliability;
                            const activeBars =
                              effectiveScore >= 8 ? 3 : effectiveScore >= 5 ? 2 : 1;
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
                              <span
                                data-testid="transfer-reliability-pill"
                                data-reliability-tier={activeBars}
                                title={`${tierLabel} (${item.reliability}/10)`}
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
                            );
                          })()}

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
                          {/* Player Name Kicker + Relative Time */}
                          <div className="flex items-center justify-between gap-2 min-w-0">
                            <span
                              data-testid="transfer-player-name"
                              className={`text-xs font-bold tracking-[-0.01em] truncate min-w-0 ${
                                detectedPlayer
                                  ? 'text-[#0A84FF] dark:text-[#5AC8FA]'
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

                        {/* Clean Club Direction Badge + Quiet Source Footer */}
                        <div className="mt-auto pt-3 border-t border-black/[0.06] dark:border-white/[0.06] flex items-center justify-between gap-2 min-w-0">
                          <div
                            data-testid="transfer-club-tags"
                            className="min-w-0 flex items-center gap-1.5"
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
                                <span className="truncate max-w-[82px]">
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
                                <span className="truncate max-w-[82px]">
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
                                <span className="truncate max-w-[100px]">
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
                                <span className="truncate max-w-[115px]">
                                  {clubRelation.club.name}
                                </span>
                              </span>
                            )}

                            {clubRelation.kind === 'none' && (
                              <span className="text-[11px] font-medium text-[#6E6E73] dark:text-[#8E8E93] truncate">
                                {item.sourceName}
                              </span>
                            )}
                          </div>

                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#86868B] dark:text-[#8E8E93] shrink-0">
                            {clubRelation.kind !== 'none' && (
                              <span className="hidden sm:inline truncate max-w-[82px]">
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
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
});
