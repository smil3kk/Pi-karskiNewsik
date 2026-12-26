import { useEffect, useMemo, useState } from 'react';
import { Check, MessageSquareHeart } from 'lucide-react';
import type { Language } from '../../types/portal';

const FAN_POLLS_STORAGE_KEY = 'vg_fan_polls_v1';
const FAN_POLL_CHANGE_EVENT = 'vg-fan-poll-change';

export interface QuickFanPollOption {
  id: string;
  label: string;
  color: string;
}

export interface QuickFanPollProps {
  pollId: string;
  title: string;
  options: QuickFanPollOption[];
  lang: Language;
  nightMode?: boolean;
  testId?: string;
}

function readStoredPolls(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(FAN_POLLS_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const clean: Record<string, string> = {};
    for (const [key, val] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof val === 'string' && val.length > 0) {
        clean[key] = val;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

function readStoredVote(pollId: string): string | null {
  const polls = readStoredPolls();
  return polls[pollId] ?? null;
}

function writeStoredVote(pollId: string, optionId: string): void {
  if (typeof window === 'undefined') return;
  try {
    const polls = readStoredPolls();
    polls[pollId] = optionId;
    window.localStorage.setItem(FAN_POLLS_STORAGE_KEY, JSON.stringify(polls));
    window.dispatchEvent(
      new CustomEvent(FAN_POLL_CHANGE_EVENT, { detail: { pollId, optionId } })
    );
  } catch {
    // Ignore storage quota / private mode failures
  }
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Computes neutral deterministic baseline counts blended cleanly with the user's vote,
 * returning integer percentages guaranteed to sum to 100%.
 */
function computeBlendedPercentages(
  pollId: string,
  options: QuickFanPollOption[],
  selectedOptionId: string
): Record<string, number> {
  if (options.length === 0) return {};

  const counts = options.map((opt) => {
    const h = hashSeed(`${pollId}::${opt.id}`);
    // Neutral balanced baseline (14..24) so no poll looks absurdly skewed
    const baseline = 14 + (h % 11);
    const userBoost = opt.id === selectedOptionId ? 1 : 0;
    return baseline + userBoost;
  });

  const total = counts.reduce((sum, c) => sum + c, 0);
  if (total <= 0) {
    const equal = Math.floor(100 / options.length);
    const out: Record<string, number> = {};
    options.forEach((opt, idx) => {
      out[opt.id] = idx === 0 ? 100 - equal * (options.length - 1) : equal;
    });
    return out;
  }

  // Largest-remainder rounding so percentages always sum strictly to 100%
  const raw = counts.map((c) => (c / total) * 100);
  const floors = raw.map((v) => Math.floor(v));
  let remainder = 100 - floors.reduce((sum, v) => sum + v, 0);

  const order = raw
    .map((v, idx) => ({ idx, frac: v - floors[idx] }))
    .sort((a, b) => b.frac - a.frac);

  for (let i = 0; i < remainder && i < order.length; i += 1) {
    floors[order[i].idx] += 1;
  }

  const result: Record<string, number> = {};
  options.forEach((opt, idx) => {
    result[opt.id] = floors[idx];
  });
  return result;
}

export function QuickFanPoll({
  pollId,
  title,
  options,
  lang,
  nightMode = false,
  testId = 'quick-fan-poll',
}: QuickFanPollProps) {
  const [selectedId, setSelectedId] = useState<string | null>(() =>
    readStoredVote(pollId)
  );
  const [barsReady, setBarsReady] = useState<boolean>(() =>
    Boolean(readStoredVote(pollId))
  );

  useEffect(() => {
    const stored = readStoredVote(pollId);
    setSelectedId(stored);
    setBarsReady(Boolean(stored));
  }, [pollId]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onExternalVote = (ev: Event) => {
      const detail = (ev as CustomEvent<{ pollId?: string; optionId?: string }>)
        .detail;
      if (detail?.pollId === pollId && typeof detail.optionId === 'string') {
        setSelectedId(detail.optionId);
        setBarsReady(true);
      }
    };
    window.addEventListener(FAN_POLL_CHANGE_EVENT, onExternalVote);
    return () => window.removeEventListener(FAN_POLL_CHANGE_EVENT, onExternalVote);
  }, [pollId]);

  const percentages = useMemo(() => {
    if (!selectedId) return null;
    return computeBlendedPercentages(pollId, options, selectedId);
  }, [pollId, options, selectedId]);

  if (options.length < 2) return null;

  const handleVote = (optionId: string) => {
    if (selectedId) return;
    writeStoredVote(pollId, optionId);
    setSelectedId(optionId);
    setBarsReady(false);
    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(() => {
        setBarsReady(true);
      });
    } else {
      setBarsReady(true);
    }
  };

  const containerClasses = nightMode
    ? 'bg-[#1C1A15] border-[#E6DFD3]/14 text-[#E6DFD3]'
    : 'bg-white/70 dark:bg-white/[0.03] border-black/[0.07] dark:border-white/[0.08] text-[#1D1D1F] dark:text-[#F5F5F7]';

  const mutedClasses = nightMode
    ? 'text-[#A89F91]'
    : 'text-[#6E6E73] dark:text-[#8E8E93]';

  const buttonClasses = nightMode
    ? 'bg-[#26231C] hover:bg-[#302C23] border-[#E6DFD3]/14 hover:border-[#E6DFD3]/28 text-[#EFE9DC]'
    : 'bg-black/[0.035] hover:bg-black/[0.07] dark:bg-white/[0.055] dark:hover:bg-white/[0.11] border-black/[0.08] dark:border-white/[0.10] hover:border-black/[0.16] dark:hover:border-white/[0.22] text-[#1D1D1F] dark:text-[#F5F5F7]';

  const trackClasses = nightMode
    ? 'bg-[#E6DFD3]/10'
    : 'bg-black/[0.07] dark:bg-white/[0.08]';

  const gridColsClass =
    options.length === 2
      ? 'grid-cols-1 sm:grid-cols-2'
      : 'grid-cols-1 sm:grid-cols-3';

  return (
    <section
      data-testid={testId}
      aria-label={title}
      className={`rounded-2xl border p-3.5 sm:p-4 space-y-3 ${containerClasses}`}
    >
      {/* Compact Header Row */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="inline-flex items-center gap-1.5 min-w-0">
          <MessageSquareHeart
            className={`w-3.5 h-3.5 shrink-0 ${
              nightMode ? 'text-[#E6C792]' : 'text-[#0A84FF]'
            }`}
            aria-hidden="true"
          />
          <h4 className="text-xs sm:text-[13px] font-bold tracking-[-0.01em] truncate">
            {title}
          </h4>
        </div>

        {selectedId ? (
          <span
            data-testid={`${testId}-saved-badge`}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${
              nightMode
                ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-300'
                : 'bg-emerald-500/12 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
            }`}
          >
            <Check className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
            <span>
              {lang === 'pl' ? 'Twój głos zapisany' : 'Your vote saved'}
            </span>
          </span>
        ) : (
          <span className={`text-[10px] font-semibold uppercase tracking-[0.06em] shrink-0 ${mutedClasses}`}>
            {lang === 'pl' ? 'Opinia kibiców' : 'Fan opinion'}
          </span>
        )}
      </div>

      {/* Pre-Vote Pill Buttons OR Post-Vote Animated Percentage Bars */}
      {!selectedId || !percentages ? (
        <div className={`grid gap-2 ${gridColsClass}`}>
          {options.map((option) => (
            <button
              key={option.id}
              type="button"
              data-testid={`${testId}-option-${option.id}`}
              onClick={() => handleVote(option.id)}
              title={option.label}
              className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-semibold transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer flex items-center justify-center gap-1.5 min-w-0 ${buttonClasses}`}
            >
              <span
                className="w-1.5 h-1.5 rounded-full shrink-0 opacity-85"
                style={{ backgroundColor: option.color }}
                aria-hidden="true"
              />
              <span className="truncate">{option.label}</span>
            </button>
          ))}
        </div>
      ) : (
        <div data-testid={`${testId}-results`} className="space-y-2.5">
          {options.map((option) => {
            const pct = percentages[option.id] ?? 0;
            const isChosen = option.id === selectedId;
            return (
              <div key={option.id} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="inline-flex items-center gap-1.5 min-w-0">
                    {isChosen && (
                      <span
                        className="w-4 h-4 rounded-full inline-flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: `${option.color}26`,
                          color: option.color,
                        }}
                        aria-hidden="true"
                      >
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                      </span>
                    )}
                    <span
                      className={`truncate ${
                        isChosen ? 'font-bold' : `font-medium ${mutedClasses}`
                      }`}
                      title={option.label}
                    >
                      {option.label}
                    </span>
                  </div>

                  <span
                    className={`font-mono-num tabular-nums text-xs shrink-0 ${
                      isChosen ? 'font-extrabold' : `font-semibold ${mutedClasses}`
                    }`}
                  >
                    {pct}%
                  </span>
                </div>

                <div
                  className={`h-2 w-full rounded-full overflow-hidden ${trackClasses}`}
                  role="progressbar"
                  aria-valuenow={pct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={`${option.label}: ${pct}%`}
                >
                  <div
                    className="h-full rounded-full transition-[width] duration-500 ease-out"
                    style={{
                      width: barsReady ? `${pct}%` : '0%',
                      backgroundColor: option.color,
                      opacity: isChosen ? 1 : 0.48,
                    }}
                  />
                </div>
              </div>
            );
          })}

          <div className="pt-0.5 flex items-center justify-between text-[10px]">
            <span className={mutedClasses}>
              {lang === 'pl' ? 'Opinia kibiców' : 'Fan opinion'}
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
