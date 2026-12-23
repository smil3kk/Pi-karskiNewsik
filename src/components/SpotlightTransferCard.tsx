import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import {
  ArrowRight,
  Bookmark,
  ChevronRight,
  ExternalLink,
  Sparkles,
} from 'lucide-react';
import type {
  Club,
  Language,
  StudioItem,
  TransferClubTag,
  TransferRumor,
} from '../types/portal';
import { CLUBS_BY_ID } from '../data/catalog';
import { TRANSLATIONS } from '../data/translations';
import {
  handleClubSpotlightMouseMove,
  resolveClubAccentHex,
} from '../utils/clubColors';
import { getReliabilityTone } from '../utils/portalLogic';
import { resolveClubDisplay } from '../utils/clubResolver';
import {
  extractPlayerNameFromTransfer,
  fetchWikipediaPlayerPhoto,
  resolveTransferClubRelation,
} from '../../services/transferFilter';
import {
  getTransferDisplaySummary,
  getTransferDisplayTitle,
  transferNeedsTranslation,
} from '../../services/translator';
import { ClubCrest } from './ClubCrest';

interface SpotlightTransferCardProps {
  transfer: TransferRumor;
  lang: Language;
  isTranslating?: boolean;
  isBookmarked: boolean;
  onToggleBookmark: (transfer: TransferRumor) => void;
  onNavigateTransfers: () => void;
  onOpenStudio: (item: StudioItem) => void;
}

function clubTagToClub(tag: TransferClubTag, lang: Language): Club {
  const catalogMatch = CLUBS_BY_ID[tag.id];
  if (catalogMatch) return catalogMatch;
  return resolveClubDisplay(tag.id, tag.name, CLUBS_BY_ID, lang);
}

export function SpotlightTransferCard({
  transfer,
  lang,
  isTranslating = false,
  isBookmarked,
  onToggleBookmark,
  onNavigateTransfers,
  onOpenStudio,
}: SpotlightTransferCardProps) {
  const t = TRANSLATIONS[lang];

  const rssImageUrl =
    transfer.imageUrl && /^https?:\/\//i.test(transfer.imageUrl.trim())
      ? transfer.imageUrl.trim()
      : null;

  const detectedPlayer = useMemo(
    () =>
      transfer.detectedPlayerName ||
      extractPlayerNameFromTransfer(transfer) ||
      null,
    [transfer]
  );

  const [rssFailed, setRssFailed] = useState(false);
  const [wikiPhotoUrl, setWikiPhotoUrl] = useState<string | null>(null);
  const [wikiFailed, setWikiFailed] = useState(false);
  const [photoLoaded, setPhotoLoaded] = useState(false);

  // Reset image error & load state whenever the spotlight transfer changes
  useEffect(() => {
    setRssFailed(false);
    setWikiPhotoUrl(null);
    setWikiFailed(false);
    setPhotoLoaded(false);
  }, [transfer.id, rssImageUrl]);

  // Priority 2: Free Wikipedia REST API portrait lookup (only when RSS image is missing or fails)
  useEffect(() => {
    const needsWikiFallback = !rssImageUrl || rssFailed;
    if (!needsWikiFallback || !detectedPlayer) return;

    let cancelled = false;
    void fetchWikipediaPlayerPhoto(detectedPlayer).then((url) => {
      if (!cancelled && url) {
        setWikiPhotoUrl(url);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [rssImageUrl, rssFailed, detectedPlayer]);

  const activePhoto: { url: string; source: 'rss' | 'wiki' } | null =
    rssImageUrl && !rssFailed
      ? { url: rssImageUrl, source: 'rss' }
      : wikiPhotoUrl && !wikiFailed
        ? { url: wikiPhotoUrl, source: 'wiki' }
        : null;

  const clubRelation = useMemo(
    () => resolveTransferClubRelation(transfer),
    [transfer]
  );

  const featuredClub: Club | null = useMemo(() => {
    if (clubRelation.kind === 'move') {
      return clubTagToClub(clubRelation.toClub, lang);
    }
    if (clubRelation.kind === 'departure') {
      return clubTagToClub(clubRelation.fromClub, lang);
    }
    if (clubRelation.kind === 'single') {
      return clubTagToClub(clubRelation.club, lang);
    }
    return null;
  }, [clubRelation, lang]);

  const displayTitle = getTransferDisplayTitle(transfer, lang);
  const displaySummary = getTransferDisplaySummary(transfer, lang);
  const pendingPl =
    lang === 'pl' && isTranslating && transferNeedsTranslation(transfer, 'pl');
  const trTone = getReliabilityTone(transfer.reliability);
  const feeLabel = transfer.fee[lang];
  const showFee =
    Boolean(feeLabel) &&
    feeLabel !== 'Negocjacje' &&
    feeLabel !== 'In talks' &&
    feeLabel !== 'Undisclosed';

  const statusText =
    transfer.status === 'confirmed'
      ? t.transfers.statusConfirmed
      : transfer.reliability >= 7
        ? t.transfers.statusReliable
        : t.transfers.statusRumor;

  const backdropPrimary = featuredClub?.primaryColor ?? '#0A84FF';
  const backdropSecondary = featuredClub?.secondaryColor ?? '#FFB340';
  const clubAccent = resolveClubAccentHex(
    featuredClub?.id ?? transfer.toClubId ?? transfer.fromClubId,
    `${featuredClub?.name ?? ''} ${transfer.toClub ?? ''} ${transfer.fromClub ?? ''} ${displayTitle}`,
    featuredClub?.primaryColor
  );

  return (
    <article
      data-testid="spotlight-transfer-card"
      onMouseMove={handleClubSpotlightMouseMove}
      style={{ '--club-accent': clubAccent } as CSSProperties}
      className="group rounded-[24px] glass-card club-spotlight overflow-hidden flex flex-col card-interactive"
    >
      {/* 16:9 Real Player / Article Photo Header with smooth bottom fade */}
      <div
        data-testid="spotlight-transfer-media"
        data-photo-source={activePhoto?.source ?? 'crest-fallback'}
        className="relative aspect-video w-full overflow-hidden bg-[#0B0D14] shrink-0"
      >
        {activePhoto ? (
          <>
            <div
              aria-hidden="true"
              className={`absolute inset-0 overflow-hidden bg-[#121520] pointer-events-none transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                photoLoaded ? 'opacity-0' : 'opacity-100'
              }`}
            >
              {!photoLoaded && (
                <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.5s_infinite] bg-gradient-to-r from-transparent via-white/[0.10] to-transparent" />
              )}
            </div>
            <img
              src={activePhoto.url}
              alt={displayTitle}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onLoad={(e) => {
                if (e.currentTarget.naturalWidth > 0) {
                  setPhotoLoaded(true);
                } else if (activePhoto.source === 'rss') {
                  setRssFailed(true);
                } else {
                  setWikiFailed(true);
                }
              }}
              onError={() => {
                setPhotoLoaded(false);
                if (activePhoto.source === 'rss') {
                  setRssFailed(true);
                } else {
                  setWikiFailed(true);
                }
              }}
              className={`w-full h-full object-cover object-[50%_18%] transition-[opacity,transform] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03] ${
                photoLoaded ? 'opacity-100' : 'opacity-0'
              }`}
            />
          </>
        ) : (
          /* Priority 3: Club-tinted dark glass backdrop with official high-res ClubCrest */
          <div
            role="img"
            aria-label={displayTitle}
            className="relative w-full h-full flex items-center justify-center overflow-hidden bg-[#0A0C12]"
          >
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background: `radial-gradient(circle at 26% 24%, ${backdropPrimary}55 0%, transparent 62%), radial-gradient(circle at 78% 76%, ${backdropSecondary}38 0%, transparent 58%)`,
              }}
              aria-hidden="true"
            />
            <svg
              viewBox="0 0 640 360"
              preserveAspectRatio="xMidYMid slice"
              className="absolute inset-0 w-full h-full opacity-35"
              aria-hidden="true"
            >
              <rect
                x="32"
                y="24"
                width="576"
                height="312"
                rx="18"
                fill="none"
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="1.2"
              />
              <line
                x1="320"
                y1="24"
                x2="320"
                y2="336"
                stroke="rgba(255,255,255,0.18)"
                strokeWidth="1.2"
              />
              <circle
                cx="320"
                cy="180"
                r="58"
                fill="none"
                stroke={backdropPrimary}
                strokeOpacity="0.45"
                strokeWidth="1.5"
              />
            </svg>
            <div className="relative z-10 flex items-center gap-3.5 px-4 py-3 rounded-2xl bg-[#10131C]/88 border border-white/[0.16] shadow-[0_18px_36px_-14px_rgba(0,0,0,0.75)]">
              {featuredClub ? (
                <>
                  <ClubCrest club={featuredClub} size="lg" />
                  <div className="min-w-0">
                    <div className="font-display font-bold text-base text-white truncate max-w-[180px]">
                      {featuredClub.name}
                    </div>
                    <div className="text-[11px] font-semibold text-[#FFB340] truncate">
                      {detectedPlayer || transfer.sourceName}
                    </div>
                  </div>
                </>
              ) : (
                <div className="text-center px-2">
                  <div className="font-display font-bold text-base text-white">
                    {detectedPlayer || transfer.sourceName}
                  </div>
                  <div className="text-[11px] font-semibold text-[#FFB340] mt-0.5">
                    {t.home.hottestTransfer}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Smooth top & bottom cinema gradient fade into card */}
        <div
          className="absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-black/70 via-black/30 to-transparent pointer-events-none"
          aria-hidden="true"
        />
        <div
          className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#0C0E14] via-[#0C0E14]/65 to-transparent pointer-events-none"
          aria-hidden="true"
        />

        {/* Top overlay: Hottest Transfer kicker (Champagne Gold focal accent) + Calm Status */}
        <div className="absolute inset-x-4 top-3 z-10 flex items-center justify-between gap-2 text-[11px] font-bold tracking-tight">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-[#FFB340] drop-shadow-[0_1px_6px_rgba(0,0,0,0.85)] truncate">
              {t.home.hottestTransfer}
            </span>
            {pendingPl && (
              <span
                data-testid="translating-pill"
                className="inline-flex items-center px-1.5 py-0.5 rounded-full bg-[#10131C]/85 border border-white/15 text-[9.5px] font-semibold text-white/90 animate-pulse"
              >
                Tłumaczenie...
              </span>
            )}
          </div>
          <span className="shrink-0 text-white/85 drop-shadow-[0_1px_6px_rgba(0,0,0,0.85)]">
            {statusText}
          </span>
        </div>

        {/* Bottom overlay: Source attribution + Fee / Reliability */}
        <div className="absolute inset-x-4 bottom-2.5 z-10 flex items-center justify-between gap-2 text-[11px]">
          <span className="font-semibold text-white/90 truncate drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
            {transfer.sourceName}
            {transfer.matchedJournalists && transfer.matchedJournalists.length > 0
              ? ` · ${transfer.matchedJournalists[0]}`
              : ''}
            {' · '}
            <span className="font-mono-num text-white/75">
              {transfer.updatedAgo[lang]}
            </span>
          </span>
          {showFee && (
            <span className="font-mono-num font-bold text-[#FFB340] shrink-0 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
              {feeLabel}
            </span>
          )}
        </div>
      </div>

      {/* Compact, Balanced Editorial Body (Zero Empty Gap) */}
      <div className="p-5 sm:p-6 flex flex-col gap-4">
        <div className="space-y-1.5">
          {transfer.sourceUrl ? (
            <a
              href={transfer.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="group/title inline-flex items-start gap-1.5"
            >
              <h2 className="font-display font-bold text-[17px] sm:text-[18px] leading-[1.16] tracking-[-0.025em] text-[#1D1D1F] dark:text-[#F5F5F7] group-hover/title:text-[#0A84FF] transition-colors line-clamp-2 text-balance">
                {displayTitle}
              </h2>
            </a>
          ) : (
            <h2 className="font-display font-bold text-[17px] sm:text-[18px] leading-[1.16] tracking-[-0.025em] text-[#1D1D1F] dark:text-[#F5F5F7] line-clamp-2 text-balance">
              {displayTitle}
            </h2>
          )}

          {displaySummary && displaySummary !== displayTitle && (
            <p className="text-xs text-[#515154] dark:text-[#A1A1AA] leading-relaxed line-clamp-2">
              {displaySummary}
            </p>
          )}
        </div>

        {/* Smart Club Arrow (only when genuine move between 2 real clubs) OR Single Club Badge */}
        {clubRelation.kind === 'move' && (
          <div
            data-testid="spotlight-club-move"
            className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-black/[0.035] dark:bg-white/[0.045] border border-black/[0.05] dark:border-white/[0.07]"
          >
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <ClubCrest
                club={clubTagToClub(clubRelation.fromClub, lang)}
                size="xs"
              />
              <span className="text-xs font-medium text-[#515154] dark:text-[#A1A1AA] truncate">
                {clubRelation.fromClub.name}
              </span>
            </div>
            <ArrowRight
              className="w-3.5 h-3.5 text-[#86868B] dark:text-[#8E8E93] shrink-0"
              aria-hidden="true"
            />
            <div className="flex items-center justify-end gap-2 min-w-0 flex-1">
              <span className="text-xs font-semibold text-[#1D1D1F] dark:text-white truncate text-right">
                {clubRelation.toClub.name}
              </span>
              <ClubCrest
                club={clubTagToClub(clubRelation.toClub, lang)}
                size="xs"
              />
            </div>
          </div>
        )}

        {clubRelation.kind === 'departure' && (
          <div
            data-testid="spotlight-club-departure"
            className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-black/[0.035] dark:bg-white/[0.045] border border-black/[0.05] dark:border-white/[0.07]"
          >
            <div className="flex items-center gap-2 min-w-0">
              <ClubCrest
                club={clubTagToClub(clubRelation.fromClub, lang)}
                size="xs"
              />
              <span className="text-xs font-semibold text-[#1D1D1F] dark:text-white truncate">
                {clubRelation.fromClub.name}
              </span>
              <ArrowRight
                className="w-3.5 h-3.5 text-[#86868B] dark:text-[#8E8E93] shrink-0"
                aria-hidden="true"
              />
              <span className="text-xs text-[#6E6E73] dark:text-[#8E8E93] truncate">
                {clubRelation.targetLabel[lang]}
              </span>
            </div>
          </div>
        )}

        {clubRelation.kind === 'single' && (
          <div
            data-testid="spotlight-club-single"
            className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-black/[0.035] dark:bg-white/[0.045] border border-black/[0.05] dark:border-white/[0.07]"
          >
            <div className="flex items-center gap-2 min-w-0">
              <ClubCrest
                club={clubTagToClub(clubRelation.club, lang)}
                size="xs"
              />
              <span className="text-xs text-[#6E6E73] dark:text-[#8E8E93] shrink-0">
                {clubRelation.label[lang]}:
              </span>
              <span className="text-xs font-semibold text-[#1D1D1F] dark:text-white truncate">
                {clubRelation.club.name}
              </span>
            </div>
            {transfer.sourceUrl && (
              <a
                href={transfer.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={transfer.sourceName}
                className="text-[#86868B] hover:text-[#0A84FF] transition-colors shrink-0"
              >
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            )}
          </div>
        )}

        {/* Reliability Meter */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#86868B] dark:text-[#8E8E93]">
              {t.home.reliabilityLabel}
            </span>
            <span className="font-mono-num font-bold text-[#1D1D1F] dark:text-white">
              {transfer.reliability}/10
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-black/[0.08] dark:bg-white/[0.10] overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                trTone === 'high'
                  ? 'bg-[#FFB340]'
                  : trTone === 'medium'
                    ? 'bg-[#0A84FF]/75'
                    : 'bg-[#86868B]/70'
              }`}
              style={{ width: `${transfer.reliability * 10}%` }}
            />
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between gap-2 pt-3 border-t border-black/[0.06] dark:border-white/[0.08]">
          <button
            type="button"
            onClick={onNavigateTransfers}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#515154] dark:text-[#A1A1AA] hover:text-[#0A84FF] dark:hover:text-[#0A84FF] transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>{t.home.viewAllTransfers}</span>
            <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-testid="spotlight-transfer-bookmark-btn"
              onClick={() => onToggleBookmark(transfer)}
              aria-pressed={isBookmarked}
              aria-label={`${
                isBookmarked ? t.bookmarks.unsaveAria : t.bookmarks.saveAria
              }: ${displayTitle}`}
              title={
                isBookmarked ? t.bookmarks.unsaveAria : t.bookmarks.saveAria
              }
              className={`w-8 h-8 rounded-full flex items-center justify-center border transition-all active:scale-95 cursor-pointer shrink-0 ${
                isBookmarked
                  ? 'bg-[#FFB340]/18 border-[#FFB340]/45 text-[#9A5B00] dark:text-[#FFB340]'
                  : 'bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.07] dark:hover:bg-white/[0.13] border-black/[0.06] dark:border-white/[0.09] text-[#6E6E73] dark:text-[#A1A1AA]'
              }`}
            >
              <Bookmark
                className={`w-3.5 h-3.5 ${isBookmarked ? 'fill-current' : ''}`}
                aria-hidden="true"
              />
            </button>
            <button
              type="button"
              onClick={() => onOpenStudio({ type: 'transfer', data: transfer })}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#0A84FF] hover:bg-[#0071E3] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.home.studioBtn}</span>
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
