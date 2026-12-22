import { useEffect, useMemo, useState } from 'react';
import { Flame, Trash2, Trophy, X } from 'lucide-react';
import type { Language } from '../../types/portal';
import { TRANSLATIONS } from '../../data/translations';
import {
  computeJournalStats,
  type JournalSlip,
  type JournalSlipStatus,
} from '../../utils/analyticalTools';

interface HitRateJournalModalProps {
  isOpen: boolean;
  lang: Language;
  slips: JournalSlip[];
  onClose: () => void;
  onUpdateStatus: (slipId: string, status: JournalSlipStatus) => void;
  onDeleteSlip: (slipId: string) => void;
}

type JournalFilter = 'all' | JournalSlipStatus;

export function HitRateJournalModal({
  isOpen,
  lang,
  slips,
  onClose,
  onUpdateStatus,
  onDeleteSlip,
}: HitRateJournalModalProps) {
  const [filter, setFilter] = useState<JournalFilter>('all');
  const t = TRANSLATIONS[lang].journal;
  const currency = TRANSLATIONS[lang].slipSimulator.currency;

  const stats = useMemo(() => computeJournalStats(slips), [slips]);

  const visibleSlips = useMemo(
    () => (filter === 'all' ? slips : slips.filter((s) => s.status === filter)),
    [slips, filter]
  );

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const formatDate = (iso: string) => {
    try {
      return new Intl.DateTimeFormat(lang === 'pl' ? 'pl-PL' : 'en-GB', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(iso));
    } catch {
      return iso.slice(0, 10);
    }
  };

  const streakLabel =
    stats.currentStreak.type === 'win'
      ? `${t.streakWinPrefix} +${stats.currentStreak.count}`
      : stats.currentStreak.type === 'loss'
      ? `${t.streakLossPrefix} -${stats.currentStreak.count}`
      : t.streakNone;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="journal-sheet-title"
      data-testid="hit-rate-journal-modal"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-5 bg-black/60 backdrop-blur-md ios-backdrop-enter"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="ios-sheet-enter w-full max-w-[calc(100vw-24px)] sm:max-w-2xl max-h-[90dvh] sm:max-h-[86dvh] flex flex-col rounded-[26px] sm:rounded-[28px] bg-[#F5F5F7]/96 dark:bg-[#12131A]/96 backdrop-blur-2xl border border-black/[0.08] dark:border-white/[0.11] shadow-[0_32px_96px_rgba(0,0,0,0.55)] overflow-hidden">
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

        {/* Header */}
        <div className="px-5 sm:px-6 pt-3.5 sm:pt-5 pb-4 border-b border-black/[0.07] dark:border-white/[0.08] space-y-4 shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-10 h-10 rounded-2xl bg-[#FFB340]/16 border border-[#FFB340]/35 text-[#9A5B00] dark:text-[#FFB340] inline-flex items-center justify-center shrink-0">
                <Trophy className="w-5 h-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2
                  id="journal-sheet-title"
                  className="font-display font-bold text-xl text-[#1D1D1F] dark:text-white leading-tight truncate"
                >
                  {t.title}
                </h2>
                <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] mt-0.5 truncate">
                  {t.subtitle}
                </p>
              </div>
            </div>
            <button
              type="button"
              data-testid="close-journal-modal"
              onClick={onClose}
              aria-label={t.close}
              className="w-9 h-9 rounded-full bg-black/[0.05] dark:bg-white/[0.08] hover:bg-black/[0.10] dark:hover:bg-white/[0.14] text-[#1D1D1F] dark:text-white inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {/* 3-Card Real-Time Pure-TS Math KPI Strip */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-2xl bg-white/75 dark:bg-white/[0.04] border border-black/[0.06] dark:border-white/[0.08] p-3">
              <div className="text-[10.5px] font-semibold text-[#86868B] uppercase tracking-wider">
                {t.kpiWinRate}
              </div>
              <div
                data-testid="journal-win-rate"
                className="font-mono-num tabular-nums text-xl sm:text-2xl font-extrabold text-[#0A84FF] mt-1"
              >
                {stats.settledSlips > 0 ? `${stats.winRatePct}%` : '—'}
              </div>
              <div className="font-mono-num text-[10.5px] text-[#86868B] mt-0.5">
                {stats.wonSlips}/{stats.settledSlips} {t.kpiSettled.toLowerCase()}
              </div>
            </div>

            <div className="rounded-2xl bg-white/75 dark:bg-white/[0.04] border border-black/[0.06] dark:border-white/[0.08] p-3">
              <div className="text-[10.5px] font-semibold text-[#86868B] uppercase tracking-wider">
                {t.kpiProfit}
              </div>
              <div
                data-testid="journal-profit"
                className={`font-mono-num tabular-nums text-xl sm:text-2xl font-extrabold mt-1 ${
                  stats.totalProfit > 0
                    ? 'text-[#1C8D3E] dark:text-[#30D158]'
                    : stats.totalProfit < 0
                    ? 'text-[#D70039] dark:text-[#FF375F]'
                    : 'text-[#1D1D1F] dark:text-white'
                }`}
              >
                {stats.totalProfit > 0 ? '+' : ''}
                {stats.totalProfit.toFixed(2)} {currency}
              </div>
              <div className="font-mono-num text-[10.5px] text-[#86868B] mt-0.5">
                ROI {stats.roiPct >= 0 ? '+' : ''}
                {stats.roiPct}%
              </div>
            </div>

            <div className="rounded-2xl bg-white/75 dark:bg-white/[0.04] border border-black/[0.06] dark:border-white/[0.08] p-3">
              <div className="text-[10.5px] font-semibold text-[#86868B] uppercase tracking-wider">
                {t.kpiStreak}
              </div>
              <div
                data-testid="journal-streak"
                className={`inline-flex items-center gap-1 font-mono-num tabular-nums text-base sm:text-lg font-extrabold mt-1.5 ${
                  stats.currentStreak.type === 'win'
                    ? 'text-[#1C8D3E] dark:text-[#30D158]'
                    : stats.currentStreak.type === 'loss'
                    ? 'text-[#D70039] dark:text-[#FF375F]'
                    : 'text-[#86868B]'
                }`}
              >
                {stats.currentStreak.type === 'win' && (
                  <Flame className="w-4 h-4 shrink-0" aria-hidden="true" />
                )}
                <span className="truncate">{streakLabel}</span>
              </div>
            </div>
          </div>

          {/* Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {(
              [
                { id: 'all', label: t.filterAll, count: stats.totalSlips },
                { id: 'pending', label: t.filterPending, count: stats.pendingSlips },
                { id: 'won', label: t.filterWon, count: stats.wonSlips },
                { id: 'lost', label: t.filterLost, count: stats.lostSlips },
              ] as const
            ).map((pill) => {
              const active = filter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setFilter(pill.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#0A84FF] text-white'
                      : 'bg-black/[0.05] dark:bg-white/[0.07] text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
                  }`}
                >
                  <span>{pill.label}</span>
                  <span className="font-mono-num text-[11px] opacity-80">
                    {pill.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Slips List */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4 space-y-3">
          {visibleSlips.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <Trophy className="w-8 h-8 mx-auto text-[#86868B]" aria-hidden="true" />
              <h3 className="font-display font-bold text-base text-[#1D1D1F] dark:text-white">
                {t.emptyTitle}
              </h3>
              <p className="text-xs text-[#6E6E73] dark:text-[#A1A1AA] max-w-sm mx-auto">
                {t.emptyDesc}
              </p>
            </div>
          ) : (
            visibleSlips.map((slip) => {
              const netDelta =
                slip.status === 'won'
                  ? slip.potentialReturn - slip.stake
                  : slip.status === 'lost'
                  ? -slip.stake
                  : null;

              return (
                <article
                  key={slip.id}
                  data-testid="journal-slip-card"
                  data-status={slip.status}
                  className={`rounded-2xl border p-4 space-y-3 transition-colors ${
                    slip.status === 'won'
                      ? 'bg-[#30D158]/[0.07] border-[#30D158]/30'
                      : slip.status === 'lost'
                      ? 'bg-[#FF375F]/[0.07] border-[#FF375F]/30'
                      : 'bg-white/75 dark:bg-white/[0.04] border-black/[0.07] dark:border-white/[0.09]'
                  }`}
                >
                  {/* Top Meta Row */}
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                          slip.status === 'won'
                            ? 'bg-[#30D158]/20 text-[#1C8D3E] dark:text-[#30D158]'
                            : slip.status === 'lost'
                            ? 'bg-[#FF375F]/20 text-[#D70039] dark:text-[#FF6482]'
                            : 'bg-[#0A84FF]/15 text-[#0A84FF]'
                        }`}
                      >
                        {slip.status === 'won'
                          ? t.statusWon
                          : slip.status === 'lost'
                          ? t.statusLost
                          : t.statusPending}
                      </span>
                      <span className="font-mono-num text-[11px] text-[#86868B]">
                        {formatDate(slip.createdAt)}
                      </span>
                      {slip.applyPolishTax && (
                        <span className="px-1.5 py-0.5 rounded-md bg-black/[0.05] dark:bg-white/[0.08] font-mono-num text-[10px] font-semibold text-[#6E6E73] dark:text-[#A1A1AA]">
                          {t.taxAppliedBadge}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      data-testid="journal-delete-slip"
                      onClick={() => onDeleteSlip(slip.id)}
                      aria-label={t.deleteSlipAria}
                      className="w-7 h-7 rounded-full hover:bg-[#FF375F]/15 text-[#86868B] hover:text-[#D70039] dark:hover:text-[#FF6482] inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  {/* Legs */}
                  <div className="space-y-1.5">
                    {slip.legs.map((leg) => (
                      <div
                        key={leg.id}
                        className="flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                            {leg.marketLabel[lang]}
                          </span>{' '}
                          <span className="text-[#86868B]">
                            ({leg.matchLabel})
                          </span>
                        </div>
                        <span className="font-mono-num tabular-nums font-bold text-[#6E6E73] dark:text-[#A1A1AA] shrink-0">
                          @{leg.odds.toFixed(2)}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Financial Summary + Manual Settle Buttons */}
                  <div className="pt-2.5 border-t border-black/[0.06] dark:border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono-num tabular-nums text-xs">
                      <span className="text-[#6E6E73] dark:text-[#A1A1AA]">
                        {t.stakeShort}:{' '}
                        <strong className="text-[#1D1D1F] dark:text-white">
                          {slip.stake} {currency}
                        </strong>
                      </span>
                      <span className="text-[#6E6E73] dark:text-[#A1A1AA]">
                        {t.oddsShort}:{' '}
                        <strong className="text-[#0A84FF]">
                          {slip.totalOdds.toFixed(2)}
                        </strong>
                      </span>
                      <span className="text-[#6E6E73] dark:text-[#A1A1AA]">
                        {t.returnShort}:{' '}
                        <strong className="text-[#1D1D1F] dark:text-white">
                          {slip.potentialReturn.toFixed(2)} {currency}
                        </strong>
                      </span>
                      {netDelta !== null && (
                        <span
                          className={`font-bold ${
                            netDelta >= 0
                              ? 'text-[#1C8D3E] dark:text-[#30D158]'
                              : 'text-[#D70039] dark:text-[#FF375F]'
                          }`}
                        >
                          ({netDelta >= 0 ? '+' : ''}
                          {netDelta.toFixed(2)} {currency})
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        data-testid="journal-mark-won"
                        onClick={() =>
                          onUpdateStatus(
                            slip.id,
                            slip.status === 'won' ? 'pending' : 'won'
                          )
                        }
                        aria-pressed={slip.status === 'won'}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                          slip.status === 'won'
                            ? 'bg-[#30D158]/22 border-[#30D158]/65 text-[#1C8D3E] dark:text-[#30D158]'
                            : 'bg-black/[0.04] dark:bg-white/[0.06] border-black/[0.07] dark:border-white/[0.09] text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-[#30D158]/15'
                        }`}
                      >
                        <span>{t.markWon}</span>
                      </button>

                      <button
                        type="button"
                        data-testid="journal-mark-lost"
                        onClick={() =>
                          onUpdateStatus(
                            slip.id,
                            slip.status === 'lost' ? 'pending' : 'lost'
                          )
                        }
                        aria-pressed={slip.status === 'lost'}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                          slip.status === 'lost'
                            ? 'bg-[#FF375F]/22 border-[#FF375F]/65 text-[#D70039] dark:text-[#FF6482]'
                            : 'bg-black/[0.04] dark:bg-white/[0.06] border-black/[0.07] dark:border-white/[0.09] text-[#1D1D1F] dark:text-[#F5F5F7] hover:bg-[#FF375F]/15'
                        }`}
                      >
                        <span>{t.markLost}</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
