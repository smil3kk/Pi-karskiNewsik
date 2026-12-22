import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Layers,
  Receipt,
  Trash2,
  X,
} from 'lucide-react';
import type { Language } from '../../types/portal';
import { TRANSLATIONS } from '../../data/translations';
import {
  calculateSlipTotals,
  type SlipLeg,
} from '../../utils/analyticalTools';

interface SlipSimulatorDrawerProps {
  lang: Language;
  legs: SlipLeg[];
  isOpen: boolean;
  onOpen: () => void;
  onClose: () => void;
  onRemoveLeg: (legId: string) => void;
  onClearLegs: () => void;
  onSaveToJournal: (stake: number, applyPolishTax: boolean) => void;
}

const STAKE_PRESETS = [20, 50, 100, 200];

function formatEventCountWord(
  count: number,
  t: { eventSingular: string; eventFew: string; eventMany: string },
  lang: Language
): string {
  if (lang === 'en') {
    return count === 1 ? t.eventSingular : t.eventFew;
  }
  if (count === 1) return t.eventSingular;
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return t.eventFew;
  }
  return t.eventMany;
}

export function SlipSimulatorDrawer({
  lang,
  legs,
  isOpen,
  onOpen,
  onClose,
  onRemoveLeg,
  onClearLegs,
  onSaveToJournal,
}: SlipSimulatorDrawerProps) {
  const [stakeInput, setStakeInput] = useState<string>('50');
  const [applyPolishTax, setApplyPolishTax] = useState<boolean>(true);
  const t = TRANSLATIONS[lang].slipSimulator;

  const parsedStake = Math.max(0, Number.parseFloat(stakeInput.replace(',', '.')) || 0);
  const calc = calculateSlipTotals(legs, parsedStake, applyPolishTax);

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

  const countWord = formatEventCountWord(legs.length, t, lang);

  return (
    <>
      {/* Sleek Floating Apple Dynamic Pill (STRICTLY hidden when 0 picks selected) */}
      {legs.length > 0 && !isOpen && (
        <div className="fixed bottom-[76px] md:bottom-6 right-4 sm:right-6 z-40 animate-fade-in">
          <button
            type="button"
            data-testid="floating-slip-pill"
            onClick={onOpen}
            className="group inline-flex items-center gap-2.5 pl-3.5 pr-4 py-2.5 rounded-full bg-[#12131A]/92 dark:bg-[#1B1D28]/94 text-white border border-white/[0.16] backdrop-blur-2xl shadow-[0_18px_42px_-12px_rgba(0,0,0,0.65),0_0_0_1px_rgba(10,132,255,0.28)] hover:border-[#0A84FF]/65 active:scale-[0.98] transition-all cursor-pointer"
          >
            <span className="w-7 h-7 rounded-full bg-[#0A84FF] text-white inline-flex items-center justify-center shrink-0 shadow-[0_4px_12px_rgba(10,132,255,0.6)]">
              <Layers className="w-3.5 h-3.5" aria-hidden="true" />
            </span>
            <span className="text-xs sm:text-[13px] font-semibold tracking-tight whitespace-nowrap">
              {t.pillPrefix}:{' '}
              <span className="font-mono-num tabular-nums text-[#64B5FF]">
                {legs.length}
              </span>{' '}
              {countWord}
              <span className="mx-1.5 text-white/35" aria-hidden="true">
                •
              </span>
              {t.oddsLabel}{' '}
              <span
                data-testid="floating-slip-odds"
                className="font-mono-num tabular-nums font-bold text-[#FFB340]"
              >
                {calc.totalOdds.toFixed(2)}
              </span>
            </span>
          </button>
        </div>
      )}

      {/* Frosted-Glass Dry-Run Slip Simulator Slide-Over Drawer */}
      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="slip-drawer-title"
          data-testid="slip-simulator-drawer"
          className="fixed inset-0 z-50 flex items-end sm:items-stretch sm:justify-end bg-black/55 backdrop-blur-md ios-backdrop-enter"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <div className="ios-sheet-enter w-full sm:max-w-md max-h-[92dvh] sm:max-h-none sm:h-full rounded-t-[28px] sm:rounded-none bg-[#F5F5F7]/96 dark:bg-[#101118]/96 backdrop-blur-2xl border-t sm:border-t-0 sm:border-l border-black/[0.08] dark:border-white/[0.10] shadow-[0_24px_80px_rgba(0,0,0,0.55)] flex flex-col overflow-hidden">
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
            <div className="px-5 pt-3.5 sm:pt-4 pb-4 border-b border-black/[0.07] dark:border-white/[0.08] flex items-start justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-2xl bg-[#0A84FF]/14 border border-[#0A84FF]/30 text-[#0A84FF] inline-flex items-center justify-center shrink-0">
                  <Receipt className="w-4 h-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2
                    id="slip-drawer-title"
                    className="font-display font-bold text-lg text-[#1D1D1F] dark:text-white leading-tight truncate"
                  >
                    {t.drawerTitle}
                  </h2>
                  <p className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93] mt-0.5 leading-snug">
                    {t.drawerSubtitle}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {legs.length > 0 && (
                  <button
                    type="button"
                    data-testid="slip-clear-all-btn"
                    onClick={onClearLegs}
                    title={t.clearAll}
                    aria-label={t.clearAll}
                    className="w-8 h-8 rounded-full bg-black/[0.05] dark:bg-white/[0.07] hover:bg-[#FF375F]/15 hover:text-[#D70039] dark:hover:text-[#FF6482] text-[#6E6E73] dark:text-[#A1A1AA] inline-flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  data-testid="close-slip-drawer"
                  onClick={onClose}
                  aria-label={t.close}
                  className="w-8 h-8 rounded-full bg-black/[0.05] dark:bg-white/[0.07] hover:bg-black/[0.10] dark:hover:bg-white/[0.14] text-[#1D1D1F] dark:text-white inline-flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Selected Legs List */}
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
              {legs.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-12 space-y-2">
                  <Layers className="w-8 h-8 text-[#86868B]" aria-hidden="true" />
                  <h3 className="font-display font-bold text-base text-[#1D1D1F] dark:text-white">
                    {t.emptyTitle}
                  </h3>
                  <p className="text-xs text-[#6E6E73] dark:text-[#A1A1AA] max-w-xs">
                    {t.emptyDesc}
                  </p>
                </div>
              ) : (
                legs.map((leg) => (
                  <div
                    key={leg.id}
                    data-testid="slip-leg-row"
                    className="rounded-2xl bg-white/80 dark:bg-white/[0.045] border border-black/[0.07] dark:border-white/[0.09] p-3.5 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="text-[11px] font-semibold text-[#0A84FF] truncate">
                        {leg.leagueLabel[lang]} · {leg.matchLabel}
                      </div>
                      <div className="text-sm font-bold text-[#1D1D1F] dark:text-white leading-snug">
                        {leg.marketLabel[lang]}
                      </div>
                      {typeof leg.hitRatePct === 'number' && (
                        <div className="font-mono-num text-[11px] text-[#6E6E73] dark:text-[#8E8E93]">
                          {TRANSLATIONS[lang].stats.chanceShort} {leg.hitRatePct}%
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="px-2.5 py-1 rounded-full bg-[#FFB340]/16 border border-[#FFB340]/35 font-mono-num tabular-nums text-xs font-extrabold text-[#8A5200] dark:text-[#FFB340]">
                        {leg.odds.toFixed(2)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onRemoveLeg(leg.id)}
                        aria-label={`Remove ${leg.marketLabel[lang]}`}
                        className="w-7 h-7 rounded-full bg-black/[0.05] dark:bg-white/[0.07] hover:bg-[#FF375F]/15 hover:text-[#D70039] dark:hover:text-[#FF6482] text-[#86868B] inline-flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Bottom Stake + Tax + Live Payout & Save Section */}
            {legs.length > 0 && (
              <div className="px-5 py-4 border-t border-black/[0.07] dark:border-white/[0.09] bg-white/80 dark:bg-[#141620]/90 space-y-4 shrink-0">
                {/* Virtual Stake Input + Presets */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="slip-stake-input"
                      className="text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]"
                    >
                      {t.stakeLabel} ({t.currency})
                    </label>
                    <div className="flex items-center gap-1">
                      {STAKE_PRESETS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setStakeInput(String(preset))}
                          className={`px-2 py-0.5 rounded-full font-mono-num text-[11px] font-semibold transition-colors cursor-pointer ${
                            parsedStake === preset
                              ? 'bg-[#0A84FF] text-white'
                              : 'bg-black/[0.05] dark:bg-white/[0.08] text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="relative">
                    <input
                      id="slip-stake-input"
                      data-testid="slip-stake-input"
                      type="number"
                      min="1"
                      max="100000"
                      step="5"
                      value={stakeInput}
                      onChange={(e) => setStakeInput(e.target.value)}
                      className="w-full px-3.5 py-2.5 pr-12 rounded-2xl bg-black/[0.04] dark:bg-white/[0.07] border border-black/[0.08] dark:border-white/[0.11] font-mono-num tabular-nums text-base font-bold text-[#1D1D1F] dark:text-white focus:border-[#0A84FF] focus:outline-none"
                    />
                    <span className="absolute right-3.5 top-1/2 -translate-y-1/2 font-mono-num text-xs font-bold text-[#86868B]">
                      {t.currency}
                    </span>
                  </div>
                </div>

                {/* Polish 12% Tax Toggle (× 0.88) */}
                <label className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl bg-black/[0.035] dark:bg-white/[0.05] border border-black/[0.06] dark:border-white/[0.08] cursor-pointer select-none">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                      {t.polishTaxLabel}
                    </div>
                    <div className="text-[10.5px] text-[#86868B] leading-snug mt-0.5">
                      {t.polishTaxHint}
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    data-testid="slip-tax-toggle"
                    aria-checked={applyPolishTax}
                    onClick={() => setApplyPolishTax((prev) => !prev)}
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer shrink-0 ${
                      applyPolishTax
                        ? 'bg-[#0A84FF]'
                        : 'bg-black/[0.16] dark:bg-white/[0.20]'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                        applyPolishTax ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </label>

                {/* Live Payout Breakdown */}
                <div className="rounded-2xl bg-[#0A84FF]/[0.07] dark:bg-[#0A84FF]/[0.11] border border-[#0A84FF]/25 p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#515154] dark:text-[#A1A1AA]">
                      {t.totalOddsLabel}
                    </span>
                    <span
                      data-testid="slip-total-odds"
                      className="font-mono-num tabular-nums font-bold text-[#1D1D1F] dark:text-white"
                    >
                      {calc.totalOdds.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                      {t.potentialReturnLabel}
                    </span>
                    <span
                      data-testid="slip-potential-return"
                      className="font-mono-num tabular-nums text-lg font-extrabold text-[#1C8D3E] dark:text-[#30D158]"
                    >
                      {calc.potentialReturn.toFixed(2)} {t.currency}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[#6E6E73] dark:text-[#A1A1AA]">
                    <span>{t.potentialProfitLabel}</span>
                    <span className="font-mono-num tabular-nums font-semibold">
                      {calc.potentialProfit >= 0 ? '+' : ''}
                      {calc.potentialProfit.toFixed(2)} {t.currency}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  data-testid="slip-save-journal-btn"
                  disabled={parsedStake <= 0}
                  onClick={() => onSaveToJournal(parsedStake, applyPolishTax)}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-[#0A84FF] hover:bg-[#0071E3] disabled:opacity-50 text-white text-sm font-semibold shadow-[0_10px_26px_-8px_rgba(10,132,255,0.75)] active:scale-[0.98] transition-all cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  <span>{t.saveToJournalBtn}</span>
                </button>

                <p className="text-center font-mono-num text-[10px] text-[#86868B]">
                  {t.dryRunNote}
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
