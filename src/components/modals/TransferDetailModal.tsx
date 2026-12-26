import { useEffect, useMemo } from 'react';
import {
  ArrowRight,
  Bookmark,
  CheckCircle2,
  ExternalLink,
  Flame,
  Radio,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type { Language, StudioItem, TransferRumor } from '../../types/portal';
import { TRANSLATIONS } from '../../data/translations';
import { getTransferReliabilityTier } from '../../../services/transferParser';
import {
  extractPlayerNameFromTransfer,
  getRealMentionedClubs,
  getTransferCompactStatus,
  resolveTransferClubRelation,
  stripFeedFooterJunk,
} from '../../../services/transferFilter';
import {
  getTransferDisplaySummary,
  getTransferDisplayTitle,
  transferNeedsTranslation,
} from '../../../services/translator';
import { TeamCrest } from '../TeamCrest';
import { TransferCardPhoto } from '../TransferCardPhoto';
import { QuickFanPoll } from '../ui/QuickFanPoll';

interface TransferDetailModalProps {
  transfer: TransferRumor | null;
  lang: Language;
  isTranslating?: boolean;
  isBookmarked: boolean;
  isAdminAuthenticated?: boolean;
  onToggleBookmark: (transfer: TransferRumor) => void;
  onOpenStudio: (item: StudioItem) => void;
  onOpenSocialPack?: (transfer: TransferRumor) => void;
  onClose: () => void;
}

export function TransferDetailModal({
  transfer,
  lang,
  isTranslating = false,
  isBookmarked,
  isAdminAuthenticated = false,
  onToggleBookmark,
  onOpenStudio,
  onOpenSocialPack,
  onClose,
}: TransferDetailModalProps) {
  const t = TRANSLATIONS[lang];

  // Escape key close + body scroll lock while open
  useEffect(() => {
    if (!transfer) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKey);
    };
  }, [transfer, onClose]);

  const clubRelation = useMemo(
    () => (transfer ? resolveTransferClubRelation(transfer) : { kind: 'none' as const }),
    [transfer]
  );

  const detectedPlayer = useMemo(
    () =>
      transfer
        ? transfer.detectedPlayerName || extractPlayerNameFromTransfer(transfer) || null
        : null,
    [transfer]
  );

  if (!transfer) return null;

  const tier = getTransferReliabilityTier(transfer);
  const compactStatus = getTransferCompactStatus(transfer);
  const headline = getTransferDisplayTitle(transfer, lang);
  const rawSummary = getTransferDisplaySummary(transfer, lang);
  const cleanSummary = stripFeedFooterJunk(rawSummary);
  const showSummary = Boolean(cleanSummary) && cleanSummary !== headline;
  const pendingPl =
    lang === 'pl' && isTranslating && transferNeedsTranslation(transfer, 'pl');

  const feeLabel = transfer.fee[lang];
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
      ? 'bg-[#FFB340] text-[#1D1D1F] border-transparent shadow-[0_6px_18px_-6px_rgba(255,179,64,0.8)]'
      : compactStatus === 'talks'
        ? 'bg-[#0A84FF]/90 text-white border-white/15'
        : 'bg-[#121520]/82 text-white/95 border-white/18';

  const segmentActiveClass =
    tier === 'confirmed'
      ? 'bg-gradient-to-r from-[#FF9F0A] to-[#FFD60A]'
      : tier === 'reliable'
        ? 'bg-[#0A84FF]'
        : 'bg-[#86868B] dark:bg-[#8E8E93]';

  const scoreTextClass =
    tier === 'confirmed'
      ? 'text-[#9A5B00] dark:text-[#FFB340]'
      : 'text-[#1D1D1F] dark:text-white';

  const reliabilityReason = transfer.reliabilityReason?.[lang];
  const extraClubTags =
    clubRelation.kind === 'move'
      ? getRealMentionedClubs(transfer)
          .filter(
            (c) =>
              c.id !== clubRelation.fromClub.id && c.id !== clubRelation.toClub.id
          )
          .slice(0, 3)
      : [];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={headline}
      data-testid="transfer-detail-modal"
      className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center sm:p-6 bg-black/62 backdrop-blur-md"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="ios-sheet-enter w-full max-w-[calc(100vw-24px)] sm:max-w-2xl max-h-[90dvh] sm:max-h-[88dvh] rounded-[26px] sm:rounded-[28px] bg-[#F8F9FC]/96 dark:bg-[#101218]/96 border border-black/[0.08] dark:border-white/[0.12] shadow-[0_32px_90px_-24px_rgba(0,0,0,0.8)] flex flex-col overflow-hidden">
        {/* Mobile iOS drag handle pill */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 bg-[#0B0D14]">
          <span className="w-10 h-1 rounded-full bg-white/25" aria-hidden="true" />
        </div>

        {/* Scrollable Content */}
        <div className="overflow-y-auto flex-1">
          {/* Large Player Photo Header */}
          <TransferCardPhoto
            transfer={transfer}
            clubRelation={clubRelation}
            alt={headline}
            aspectClass="h-56 sm:h-64"
            eager
            hoverZoom={false}
          >
            {/* Top overlay: Status Pill + Close Button */}
            <div className="absolute inset-x-4 top-3.5 z-10 flex items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  data-testid="transfer-modal-status"
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold tracking-[0.03em] border backdrop-blur-md ${statusPillClass}`}
                >
                  {compactStatus === 'official' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  ) : compactStatus === 'talks' ? (
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <Flame className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>{statusLabel}</span>
                </span>

                <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-black/55 border border-white/15 text-white font-mono-num text-[11px] font-bold backdrop-blur-md">
                  {transfer.reliability}/10
                </span>

                {pendingPl && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-black/60 border border-white/15 text-white/90 text-[10px] font-semibold animate-pulse">
                    Tłumaczenie...
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {isAdminAuthenticated && onOpenSocialPack && (
                  <button
                    type="button"
                    data-testid="transfer-modal-social-pack-btn"
                    onClick={() => onOpenSocialPack(transfer)}
                    className="h-9 px-3 rounded-full bg-[#0A84FF] hover:bg-[#2997FF] border border-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-all active:scale-95 backdrop-blur-md cursor-pointer whitespace-nowrap shadow-[0_8px_20px_-6px_rgba(10,132,255,0.85)]"
                  >
                    <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Paczka IG / TT</span>
                  </button>
                )}

                <button
                  type="button"
                  data-testid="transfer-modal-close"
                  onClick={onClose}
                  aria-label={t.transfers.modalClose}
                  className="w-9 h-9 rounded-full bg-black/55 hover:bg-black/75 border border-white/18 text-white flex items-center justify-center transition-all active:scale-95 backdrop-blur-md cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Bottom overlay: Prominent Fee tag + Time ago */}
            <div className="absolute inset-x-5 bottom-3.5 z-10 flex items-end justify-between gap-3">
              <div className="min-w-0">
                {detectedPlayer && (
                  <div
                    data-testid="transfer-modal-player"
                    className="font-display font-bold text-lg sm:text-xl text-white tracking-[-0.02em] drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)] truncate"
                  >
                    {detectedPlayer}
                  </div>
                )}
                <div className="text-[11px] font-medium text-white/80 drop-shadow-[0_1px_6px_rgba(0,0,0,0.9)]">
                  {transfer.sourceName} ·{' '}
                  <span className="font-mono-num">{transfer.updatedAgo[lang]}</span>
                </div>
              </div>

              {showFeeBadge && (
                <span
                  data-testid="transfer-modal-fee"
                  className="inline-flex items-center px-3 py-1.5 rounded-full bg-[#FFB340] text-[#1D1D1F] font-mono-num text-xs font-extrabold tracking-tight shadow-[0_8px_22px_-8px_rgba(255,179,64,0.85)] shrink-0"
                >
                  {feeLabel}
                </span>
              )}
            </div>
          </TransferCardPhoto>

          {/* Editorial Body */}
          <div className="p-5 sm:p-6 space-y-5">
            {/* Full Polish / English Headline */}
            <h2
              data-testid="transfer-modal-title"
              className="font-display font-bold text-xl sm:text-2xl leading-[1.18] tracking-[-0.025em] text-[#1D1D1F] dark:text-[#F5F5F7] text-balance"
            >
              {headline}
            </h2>

            {/* Clean Club Direction Bar */}
            {(clubRelation.kind !== 'none' || extraClubTags.length > 0) && (
              <div
                data-testid="transfer-modal-clubs"
                className="flex flex-wrap items-center gap-2"
              >
                {clubRelation.kind === 'move' && (
                  <div className="inline-flex items-center gap-2 px-3 py-2 rounded-2xl bg-black/[0.04] dark:bg-white/[0.055] border border-black/[0.06] dark:border-white/[0.09] text-xs font-semibold">
                    <TeamCrest
                      clubId={clubRelation.fromClub.id}
                      name={clubRelation.fromClub.name}
                      shortName={clubRelation.fromClub.shortName}
                      primaryColor={clubRelation.fromClub.primaryColor}
                      secondaryColor={clubRelation.fromClub.secondaryColor}
                      size="xs"
                    />
                    <span className="text-[#515154] dark:text-[#A1A1AA]">
                      {clubRelation.fromClub.name}
                    </span>
                    <ArrowRight
                      className="w-3.5 h-3.5 text-[#86868B] dark:text-[#8E8E93] shrink-0"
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
                    <span className="text-[#1D1D1F] dark:text-white">
                      {clubRelation.toClub.name}
                    </span>
                  </div>
                )}

                {clubRelation.kind === 'departure' && (
                  <div className="inline-flex items-center gap-2 px-3 py-2 rounded-2xl bg-black/[0.04] dark:bg-white/[0.055] border border-black/[0.06] dark:border-white/[0.09] text-xs font-semibold">
                    <TeamCrest
                      clubId={clubRelation.fromClub.id}
                      name={clubRelation.fromClub.name}
                      shortName={clubRelation.fromClub.shortName}
                      primaryColor={clubRelation.fromClub.primaryColor}
                      secondaryColor={clubRelation.fromClub.secondaryColor}
                      size="xs"
                    />
                    <span className="text-[#1D1D1F] dark:text-white">
                      {clubRelation.fromClub.name}
                    </span>
                    <ArrowRight
                      className="w-3.5 h-3.5 text-[#86868B] dark:text-[#8E8E93] shrink-0"
                      aria-hidden="true"
                    />
                    <span className="text-[#515154] dark:text-[#A1A1AA]">
                      {clubRelation.targetLabel[lang]}
                    </span>
                  </div>
                )}

                {clubRelation.kind === 'single' && (
                  <div className="inline-flex items-center gap-2 px-3 py-2 rounded-2xl bg-black/[0.04] dark:bg-white/[0.055] border border-black/[0.06] dark:border-white/[0.09] text-xs font-semibold">
                    <TeamCrest
                      clubId={clubRelation.club.id}
                      name={clubRelation.club.name}
                      shortName={clubRelation.club.shortName}
                      primaryColor={clubRelation.club.primaryColor}
                      secondaryColor={clubRelation.club.secondaryColor}
                      size="xs"
                    />
                    <span className="text-[#6E6E73] dark:text-[#8E8E93] font-medium">
                      {clubRelation.label[lang]}:
                    </span>
                    <span className="text-[#1D1D1F] dark:text-white">
                      {clubRelation.club.name}
                    </span>
                  </div>
                )}

                {extraClubTags.map((club) => (
                  <div
                    key={club.id}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full apple-meta-tag text-xs font-semibold"
                  >
                    <TeamCrest
                      clubId={club.id}
                      name={club.name}
                      shortName={club.shortName}
                      primaryColor={club.primaryColor}
                      secondaryColor={club.secondaryColor}
                      size="xs"
                    />
                    <span>{club.name}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Complete Cleaned Summary / Description */}
            <div className="rounded-2xl p-4 sm:p-5 bg-black/[0.03] dark:bg-white/[0.04] border border-black/[0.05] dark:border-white/[0.07] space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#6E6E73] dark:text-[#8E8E93]">
                {t.transfers.modalDetailsHeading}
              </div>
              <p
                data-testid="transfer-modal-summary"
                className="text-sm sm:text-[15px] leading-relaxed text-[#333338] dark:text-[#D4D4DC]"
              >
                {showSummary ? cleanSummary : headline}
              </p>
            </div>

            {/* 10-Segment Reliability Score Breakdown + Source / Journalists */}
            <div
              data-testid="transfer-modal-reliability"
              className="rounded-2xl p-4 sm:p-5 bg-black/[0.03] dark:bg-white/[0.04] border border-black/[0.05] dark:border-white/[0.07] space-y-3"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[#515154] dark:text-[#A1A1AA]">
                  {t.transfers.reliabilityMeter}
                </span>
                <span className={`font-mono-num text-sm font-bold ${scoreTextClass}`}>
                  {transfer.reliability}/10
                </span>
              </div>

              <div
                className="grid grid-cols-10 gap-1.5"
                role="meter"
                aria-valuemin={1}
                aria-valuemax={10}
                aria-valuenow={transfer.reliability}
                aria-label={`${t.transfers.reliabilityMeter}: ${transfer.reliability} / 10`}
              >
                {Array.from({ length: 10 }, (_, idx) => (
                  <span
                    key={idx}
                    data-filled={idx < transfer.reliability ? 'true' : 'false'}
                    className={`h-2 rounded-full ${
                      idx < transfer.reliability
                        ? segmentActiveClass
                        : 'bg-black/[0.08] dark:bg-white/[0.11]'
                    }`}
                  />
                ))}
              </div>

              {reliabilityReason && (
                <p className="text-xs text-[#515154] dark:text-[#A1A1AA] leading-relaxed">
                  {reliabilityReason}
                </p>
              )}

              <div className="pt-2 border-t border-black/[0.05] dark:border-white/[0.07] flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full apple-meta-tag text-[11px] font-semibold">
                  <span className="opacity-70">{t.transfers.sourceLabel}:</span>
                  <span>{transfer.sourceName}</span>
                </span>

                {transfer.matchedJournalists?.slice(0, 3).map((journalist, idx) => (
                  <span
                    key={journalist}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                      idx === 0
                        ? 'bg-[#FFB340]/14 dark:bg-[#FFB340]/16 border-[#FFB340]/35 text-[#9A5B00] dark:text-[#FFB340]'
                        : 'apple-meta-tag'
                    }`}
                  >
                    <Radio className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>{journalist}</span>
                  </span>
                ))}
              </div>
            </div>

            {/* 1-Click Fan Sentiment Poll */}
            <QuickFanPoll
              pollId={`transfer:${transfer.id}`}
              title={
                lang === 'pl'
                  ? 'Co sądzisz o tym ruchu?'
                  : 'What do you think of this move?'
              }
              lang={lang}
              testId="transfer-detail-fan-poll"
              options={[
                {
                  id: 'hit',
                  label:
                    lang === 'pl' ? '🔥 Hit transferowy' : '🔥 Transfer Hit',
                  color: '#10B981',
                },
                {
                  id: 'kit',
                  label:
                    lang === 'pl' ? '❄️ Kit / Ryzyko' : '❄️ Flop / Risk',
                  color: '#F43F5E',
                },
              ]}
            />
          </div>
        </div>

        {/* Sticky Bottom Action Bar */}
        <div className="px-5 sm:px-6 py-4 border-t border-black/[0.07] dark:border-white/[0.09] bg-white/80 dark:bg-[#12141C]/90 backdrop-blur-xl flex flex-wrap items-center justify-between gap-2.5">
          {transfer.sourceUrl ? (
            <a
              href={transfer.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="transfer-modal-source-link"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-black/[0.06] hover:bg-black/[0.10] dark:bg-white/[0.08] dark:hover:bg-white/[0.14] text-xs font-semibold text-[#1D1D1F] dark:text-white transition-colors"
            >
              <span>{t.transfers.readFullSource}</span>
              <ExternalLink className="w-3.5 h-3.5 opacity-80 shrink-0" aria-hidden="true" />
            </a>
          ) : (
            <span className="text-xs text-[#86868B] dark:text-[#8E8E93]">
              {transfer.sourceName}
            </span>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="transfer-modal-bookmark-btn"
              onClick={() => onToggleBookmark(transfer)}
              aria-pressed={isBookmarked}
              className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full text-xs font-semibold border transition-all active:scale-[0.98] cursor-pointer ${
                isBookmarked
                  ? 'bg-[#FFB340]/18 border-[#FFB340]/45 text-[#9A5B00] dark:text-[#FFB340]'
                  : 'bg-black/[0.05] hover:bg-black/[0.09] dark:bg-white/[0.07] dark:hover:bg-white/[0.13] border-black/[0.07] dark:border-white/[0.10] text-[#1D1D1F] dark:text-white'
              }`}
            >
              <Bookmark
                className={`w-3.5 h-3.5 ${isBookmarked ? 'fill-current' : ''}`}
                aria-hidden="true"
              />
              <span>{isBookmarked ? t.transfers.savedBtn : t.transfers.saveBtn}</span>
            </button>

            <button
              type="button"
              data-testid="transfer-modal-studio-btn"
              onClick={() => {
                onClose();
                onOpenStudio({ type: 'transfer', data: transfer });
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[#0A84FF] hover:bg-[#0071E3] text-white text-xs font-semibold transition-all active:scale-[0.98] cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{t.transfers.studioShortBtn}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
