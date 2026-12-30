import React, {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
} from 'react';
import { Search, X } from 'lucide-react';
import {
  searchPlayers,
  type GamePlayer,
  type GamePlayerNationality,
  type GamePlayerPosition,
} from '../../../data/gamesPlayers';
import { ClubBadge } from './ClubBadge';
import { NationBadge } from './NationBadge';
import { PlayerAvatar } from './PlayerAvatar';

export type PlayerSearchAccent = 'blue' | 'emerald' | 'purple';

export type PlayerSearchOptionTone =
  | 'default'
  | 'accent'
  | 'success'
  | 'danger'
  | 'warning'
  | 'muted';

export interface PlayerSearchOptionMeta {
  disabled?: boolean;
  /** Right-aligned badge text (e.g. "Typuj", "Wybierz", "Sprawdzony", "CEL", "Użyty") */
  badgeLabel?: string;
  badgeTone?: PlayerSearchOptionTone;
  /** Optional custom subtitle replacing default birthYear · currentLeague */
  subtitle?: string;
  /** Optional custom data-testid for the option button */
  testId?: string;
}

export interface CustomPlayerSearchItem {
  id: string;
  name: string;
  /** Underlying GamePlayer when matched in GAMES_PLAYERS (unlocks headshot + club crest + position) */
  player?: GamePlayer;
  nationality?: string | Pick<GamePlayerNationality, 'code' | 'namePl' | 'nameEn' | 'flag'>;
  primaryClub?: string;
  position?: GamePlayerPosition | string;
  subtitle?: string;
  disabled?: boolean;
  badgeLabel?: string;
  badgeTone?: PlayerSearchOptionTone;
  testId?: string;
}

export interface PlayerSearchInputProps {
  lang: 'pl' | 'en';
  /** Controlled query value (optional — component can also run uncontrolled) */
  value?: string;
  onValueChange?: (next: string) => void;
  /** Called when user picks a GamePlayer from default `searchPlayers` results */
  onSelectPlayer?: (player: GamePlayer) => void;
  /** Custom pre-computed items (used by SquadSlice / Top10 supplemental legend catalogs) */
  customItems?: CustomPlayerSearchItem[];
  onSelectCustomItem?: (item: CustomPlayerSearchItem) => void;
  /** Optional raw text submit handler when user presses Enter / clicks Submit without picking an option */
  onSubmitRaw?: (rawQuery: string, highlightedIndex: number, hasNavigated: boolean) => void;
  /** Per-player option status resolver for default GamePlayer mode */
  getPlayerMeta?: (player: GamePlayer, index: number) => PlayerSearchOptionMeta;
  /** Maximum results when using built-in `searchPlayers` (default 7) */
  maxResults?: number;
  /** Minimum characters before dropdown opens (default 1) */
  minChars?: number;
  placeholder?: string;
  label?: React.ReactNode;
  labelSrOnly?: boolean;
  /** Optional helper text for screen readers */
  helperText?: string;
  /** Optional submit button label on the right of the input */
  submitLabel?: string;
  submitTestId?: string;
  /** Clear query automatically after selecting an option (default true) */
  clearOnSelect?: boolean;
  /** Accent color theme matching the active game */
  accent?: PlayerSearchAccent;
  /**
   * 'popover' floats/expands below the input;
   * 'inline' renders an always-present scrollable results region (ideal inside `<dialog>` modals).
   */
  dropdownMode?: 'popover' | 'inline';
  /** Optional empty-state content shown in `dropdownMode="inline"` when query is empty */
  emptyQueryHint?: React.ReactNode;
  /** Optional invalid visual state (e.g., LinkGame miss shake) */
  invalid?: boolean;
  ariaDescribedBy?: string;
  inputName?: string;
  inputTestId?: string;
  optionTestIdPrefix?: string;
  /** Optional external ref to the underlying `<input>` */
  inputRef?: RefObject<HTMLInputElement | null>;
  /** Optional slot rendered right next to the label (e.g., targeted pitch slot pill) */
  labelTrailing?: React.ReactNode;
  /**
   * Hides club crest, league name, nationality flag, and birth year in dropdown rows so
   * guessing games never leak answers before the user picks a player (default true).
   */
  hideSpoilers?: boolean;
  /** Optional subtle position pill in spoiler-free mode (e.g. Easy difficulty). */
  showPositionHint?: boolean;
  /** When true in 'popover' mode, floats the dropdown over content below with zero layout shift. */
  floatingDropdown?: boolean;
  /** Extra classes on outer wrapper */
  className?: string;
  disabled?: boolean;
}

const POSITION_SHORT_PL: Record<string, string> = {
  GK: 'BR',
  DEF: 'OBR',
  MID: 'POM',
  FWD: 'NAP',
};

const ACCENT_STYLES: Record<
  PlayerSearchAccent,
  {
    icon: string;
    focus: string;
    highlight: string;
    badge: string;
    submitBtn: string;
    positionPill: string;
  }
> = {
  blue: {
    icon: 'text-[#0A84FF]',
    focus: 'focus:border-[#0A84FF] focus:ring-2 focus:ring-[#0A84FF]/30',
    highlight: 'bg-[#0A84FF]/14 dark:bg-[#0A84FF]/22 border border-[#0A84FF]/35',
    badge: 'text-[#0071E3] dark:text-[#5AC8FA]',
    submitBtn:
      'bg-[#0A84FF] hover:bg-[#0071E3] dark:hover:bg-[#2997FF] shadow-[0_8px_20px_-8px_rgba(10,132,255,0.75)]',
    positionPill:
      'bg-[#0A84FF]/12 dark:bg-[#0A84FF]/18 text-[#0071E3] dark:text-[#64D2FF] border-[#0A84FF]/25',
  },
  emerald: {
    icon: 'text-[#30D158]',
    focus: 'focus:border-[#30D158] focus:ring-2 focus:ring-[#30D158]/30',
    highlight: 'bg-[#30D158]/14 dark:bg-[#30D158]/22 border border-[#30D158]/35',
    badge: 'text-[#15803D] dark:text-[#30D158]',
    submitBtn:
      'bg-[#10B981] hover:bg-[#059669] shadow-[0_6px_16px_-6px_rgba(16,185,129,0.75)]',
    positionPill:
      'bg-[#30D158]/12 dark:bg-[#30D158]/18 text-[#15803D] dark:text-[#6EE7B7] border-[#30D158]/25',
  },
  purple: {
    icon: 'text-[#BF5AF2]',
    focus: 'focus:border-[#BF5AF2] focus:ring-2 focus:ring-[#BF5AF2]/30',
    highlight: 'bg-[#BF5AF2]/14 dark:bg-[#BF5AF2]/22 border border-[#BF5AF2]/35',
    badge: 'text-[#9A34D1] dark:text-[#D896FF]',
    submitBtn:
      'bg-[#BF5AF2] hover:bg-[#A855F7] shadow-[0_8px_20px_-8px_rgba(191,90,242,0.75)]',
    positionPill:
      'bg-[#BF5AF2]/12 dark:bg-[#BF5AF2]/18 text-[#9A34D1] dark:text-[#D896FF] border-[#BF5AF2]/25',
  },
};

function getBadgeToneClass(
  tone: PlayerSearchOptionTone | undefined,
  accent: PlayerSearchAccent
): string {
  switch (tone) {
    case 'success':
      return 'text-[#15803D] dark:text-[#30D158]';
    case 'danger':
      return 'text-[#D70039] dark:text-[#FF6482]';
    case 'warning':
      return 'text-[#B45309] dark:text-[#FFB340]';
    case 'muted':
      return 'text-[#86868B] dark:text-[#636366]';
    case 'accent':
    case 'default':
    default:
      return ACCENT_STYLES[accent].badge;
  }
}

function formatPositionPill(
  position: GamePlayerPosition | string | undefined,
  lang: 'pl' | 'en'
): string | null {
  if (!position) return null;
  const upper = String(position).trim().toUpperCase();
  if (!upper) return null;
  if (lang === 'pl' && POSITION_SHORT_PL[upper]) {
    return POSITION_SHORT_PL[upper];
  }
  return upper;
}

/**
 * Shared accessible visual autocomplete picker for all VeloGoal football games.
 * Every dropdown suggestion displays:
 * `PlayerAvatar (xs)` + bold name + `NationBadge (xs)` + `ClubBadge (xs)` + position pill!
 */
export const PlayerSearchInput: React.FC<PlayerSearchInputProps> = ({
  lang,
  value,
  onValueChange,
  onSelectPlayer,
  customItems,
  onSelectCustomItem,
  onSubmitRaw,
  getPlayerMeta,
  maxResults = 7,
  minChars = 1,
  placeholder,
  label,
  labelSrOnly = false,
  helperText,
  submitLabel,
  submitTestId,
  clearOnSelect = true,
  accent = 'blue',
  dropdownMode = 'popover',
  emptyQueryHint,
  invalid = false,
  ariaDescribedBy,
  inputName = 'game-player-search',
  inputTestId = 'player-search-input',
  optionTestIdPrefix = 'player-option-',
  inputRef: externalInputRef,
  labelTrailing,
  hideSpoilers = true,
  showPositionHint = false,
  floatingDropdown = false,
  className = '',
  disabled = false,
}) => {
  const inputId = useId();
  const listboxId = useId();
  const helperId = useId();

  const containerRef = useRef<HTMLDivElement | null>(null);
  const internalInputRef = useRef<HTMLInputElement | null>(null);
  const activeInputRef = externalInputRef ?? internalInputRef;

  const [internalQuery, setInternalQuery] = useState('');
  const query = value !== undefined ? value : internalQuery;

  const setQuery = useCallback(
    (next: string) => {
      if (value === undefined) {
        setInternalQuery(next);
      }
      onValueChange?.(next);
    },
    [value, onValueChange]
  );

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [highlightedIdx, setHighlightedIdx] = useState(0);
  const [hasNavigated, setHasNavigated] = useState(false);

  const isCustomMode = customItems !== undefined;

  const builtInPlayers = useMemo<GamePlayer[]>(() => {
    if (isCustomMode) return [];
    return query.trim().length >= minChars ? searchPlayers(query, maxResults) : [];
  }, [isCustomMode, query, minChars, maxResults]);

  const normalizedItems = useMemo<CustomPlayerSearchItem[]>(() => {
    if (isCustomMode) {
      return customItems ?? [];
    }
    return builtInPlayers.map((player, idx) => {
      const meta = getPlayerMeta?.(player, idx);
      return {
        id: player.id,
        name: player.name,
        player,
        nationality: player.nationality,
        primaryClub: player.primaryClub,
        position: player.position,
        subtitle:
          meta?.subtitle ??
          `${player.birthYear} · ${player.currentLeague}`,
        disabled: meta?.disabled,
        badgeLabel:
          meta?.badgeLabel ??
          (meta?.disabled
            ? lang === 'pl'
              ? 'Sprawdzony'
              : 'Tried'
            : lang === 'pl'
              ? 'Typuj'
              : 'Guess'),
        badgeTone: meta?.badgeTone ?? (meta?.disabled ? 'muted' : 'accent'),
        testId: meta?.testId ?? `${optionTestIdPrefix}${player.id}`,
      };
    });
  }, [isCustomMode, customItems, builtInPlayers, getPlayerMeta, lang, optionTestIdPrefix]);

  // Reset highlighted index when query or list changes
  useEffect(() => {
    const firstEnabled = normalizedItems.findIndex((item) => !item.disabled);
    setHighlightedIdx(firstEnabled >= 0 ? firstEnabled : 0);
    setHasNavigated(false);
  }, [query, normalizedItems.length]);

  // Outside click closes popover dropdown
  useEffect(() => {
    if (dropdownMode !== 'popover' || !dropdownOpen) return;
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (
        containerRef.current &&
        event.target instanceof Node &&
        !containerRef.current.contains(event.target)
      ) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown, { passive: true });
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
    };
  }, [dropdownMode, dropdownOpen]);

  const handlePickItem = useCallback(
    (item: CustomPlayerSearchItem) => {
      if (item.disabled) return;
      if (isCustomMode) {
        onSelectCustomItem?.(item);
      } else if (item.player) {
        onSelectPlayer?.(item.player);
      }
      if (clearOnSelect) {
        setQuery('');
      }
      setDropdownOpen(false);
      setHasNavigated(false);
    },
    [isCustomMode, onSelectCustomItem, onSelectPlayer, clearOnSelect, setQuery]
  );

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'ArrowDown') {
        if (normalizedItems.length === 0) return;
        e.preventDefault();
        setDropdownOpen(true);
        setHasNavigated(true);
        setHighlightedIdx((prev) => (prev + 1) % normalizedItems.length);
      } else if (e.key === 'ArrowUp') {
        if (normalizedItems.length === 0) return;
        e.preventDefault();
        setDropdownOpen(true);
        setHasNavigated(true);
        setHighlightedIdx(
          (prev) => (prev - 1 + normalizedItems.length) % normalizedItems.length
        );
      } else if (e.key === 'Escape') {
        if (dropdownOpen) {
          e.preventDefault();
          setDropdownOpen(false);
        }
      } else if (e.key === 'Enter') {
        if (e.nativeEvent.isComposing || e.keyCode === 229) return;
        if (onSubmitRaw) {
          // Let form submit handler coordinate raw text vs highlighted option
          return;
        }
        const chosen = normalizedItems[highlightedIdx];
        if (chosen && !chosen.disabled) {
          e.preventDefault();
          handlePickItem(chosen);
        }
      }
    },
    [normalizedItems, highlightedIdx, dropdownOpen, onSubmitRaw, handlePickItem]
  );

  const handleFormSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (onSubmitRaw) {
        onSubmitRaw(query, highlightedIdx, hasNavigated);
        return;
      }
      const chosen = normalizedItems[highlightedIdx];
      if (chosen && !chosen.disabled) {
        handlePickItem(chosen);
      }
    },
    [onSubmitRaw, query, highlightedIdx, hasNavigated, normalizedItems, handlePickItem]
  );

  const trimmedLen = query.trim().length;
  const isDropdownVisible =
    dropdownMode === 'inline'
      ? true
      : dropdownOpen && trimmedLen >= minChars;

  const activeItem = normalizedItems[highlightedIdx];
  const activeOptionId =
    isDropdownVisible && activeItem
      ? `${listboxId}-opt-${activeItem.id}`
      : undefined;

  const theme = ACCENT_STYLES[accent];
  const describedBy = [helperText ? helperId : null, ariaDescribedBy]
    .filter(Boolean)
    .join(' ') || undefined;

  const renderOptionsList = () => {
    if (trimmedLen < minChars) {
      if (dropdownMode === 'inline' && emptyQueryHint) {
        return emptyQueryHint;
      }
      return null;
    }

    if (normalizedItems.length === 0) {
      return (
        <p className="py-5 px-3 text-center text-xs font-medium text-slate-500 dark:text-slate-400">
          {lang === 'pl'
            ? 'Brak pasujących piłkarzy w bazie.'
            : 'No matching players found.'}
        </p>
      );
    }

    return normalizedItems.map((item, idx) => {
      const isHighlighted =
        idx === highlightedIdx && (!onSubmitRaw || hasNavigated || dropdownMode === 'inline');
      const posLabel = formatPositionPill(item.position, lang);
      const optionKey = item.id || `${idx}`;
      const avatarPlayer = item.player ?? {
        id: item.id,
        name: item.name,
        primaryClub: item.primaryClub,
      };
      const clubId = item.primaryClub ?? item.player?.primaryClub;
      const nationInput = item.nationality ?? item.player?.nationality;

      // 100% spoiler-free Futbol11-style row: ONLY full player name (zero leaked club crest, league, flag, or kit photo!)
      if (hideSpoilers) {
        return (
          <button
            key={optionKey}
            id={`${listboxId}-opt-${optionKey}`}
            type="button"
            role="option"
            aria-selected={isHighlighted}
            aria-disabled={item.disabled || undefined}
            disabled={item.disabled}
            data-testid={item.testId ?? `${optionTestIdPrefix}${optionKey}`}
            onMouseDown={(e) => e.preventDefault()}
            onMouseEnter={() => {
              setHighlightedIdx(idx);
              setHasNavigated(true);
            }}
            onClick={() => handlePickItem(item)}
            className={`w-full min-h-[46px] px-3.5 py-2.5 rounded-xl flex items-center justify-between gap-2.5 text-left transition-colors ${
              item.disabled
                ? 'opacity-45 cursor-not-allowed border border-transparent'
                : isHighlighted
                  ? 'bg-sky-500/14 dark:bg-sky-500/22 border border-sky-400/40 cursor-pointer'
                  : 'hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.07] border border-transparent cursor-pointer'
            }`}
          >
            <span className="text-[15px] font-bold text-slate-900 dark:text-white truncate">
              {item.name}
            </span>

            {item.badgeLabel && (
              <span
                className={`text-[11px] font-bold shrink-0 ${getBadgeToneClass(
                  item.badgeTone,
                  accent
                )}`}
              >
                {item.badgeLabel}
              </span>
            )}
          </button>
        );
      }

      return (
        <button
          key={optionKey}
          id={`${listboxId}-opt-${optionKey}`}
          type="button"
          role="option"
          aria-selected={isHighlighted}
          aria-disabled={item.disabled || undefined}
          disabled={item.disabled}
          data-testid={item.testId ?? `${optionTestIdPrefix}${optionKey}`}
          onMouseDown={(e) => e.preventDefault()}
          onMouseEnter={() => {
            setHighlightedIdx(idx);
            setHasNavigated(true);
          }}
          onClick={() => handlePickItem(item)}
          className={`w-full min-h-[50px] px-2.5 sm:px-3 py-2 rounded-xl flex items-center justify-between gap-2.5 text-left transition-colors ${
            item.disabled
              ? 'opacity-45 cursor-not-allowed border border-transparent'
              : isHighlighted
                ? `${theme.highlight} cursor-pointer`
                : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.06] border border-transparent cursor-pointer'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <PlayerAvatar
              player={avatarPlayer}
              size="xs"
              neutralFallback={false}
            />

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <p className="text-sm font-bold text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                  {item.name}
                </p>
                {nationInput && (
                  <NationBadge nationality={nationInput} size="xs" lang={lang} />
                )}
              </div>

              <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
                {clubId && <ClubBadge clubId={clubId} size="xs" />}
                {posLabel && (
                  <span
                    className={`inline-flex items-center px-1.5 py-[1px] rounded-md border font-mono-num text-[10px] font-extrabold leading-tight shrink-0 ${theme.positionPill}`}
                  >
                    {posLabel}
                  </span>
                )}
                {item.subtitle && (
                  <span className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93] truncate">
                    {item.subtitle}
                  </span>
                )}
              </div>
            </div>
          </div>

          {item.badgeLabel && (
            <span
              className={`text-[11px] font-bold shrink-0 ${getBadgeToneClass(
                item.badgeTone,
                accent
              )}`}
            >
              {item.badgeLabel}
            </span>
          )}
        </button>
      );
    });
  };

  return (
    <div
      ref={containerRef}
      className={`relative ${label || labelTrailing ? 'space-y-2' : ''} ${className}`}
    >
      {(label || labelTrailing) && (
        <div
          className={
            labelSrOnly && !labelTrailing
              ? 'sr-only'
              : 'flex flex-wrap items-center justify-between gap-2 px-1'
          }
        >
          {label && (
            <label
              htmlFor={inputId}
              className={
                labelSrOnly
                  ? 'sr-only'
                  : 'text-[11px] font-bold uppercase tracking-wider text-[#6E6E73] dark:text-slate-300'
              }
            >
              {label}
            </label>
          )}
          {labelTrailing}
        </div>
      )}

      {helperText && (
        <p id={helperId} className="sr-only">
          {helperText}
        </p>
      )}

      <search>
        <form
          onSubmit={handleFormSubmit}
          noValidate
          className="flex items-center gap-2"
        >
          <div className="relative flex-1 flex items-center min-w-0">
            <Search
              className={`w-4 h-4 absolute left-4 pointer-events-none ${
                invalid ? 'text-rose-500' : 'text-slate-400'
              }`}
              aria-hidden="true"
            />
            <input
              id={inputId}
              ref={activeInputRef}
              type="text"
              name={inputName}
              role="combobox"
              aria-expanded={isDropdownVisible && normalizedItems.length > 0}
              aria-controls={listboxId}
              aria-autocomplete="list"
              aria-activedescendant={activeOptionId}
              aria-invalid={invalid ? 'true' : undefined}
              aria-describedby={describedBy}
              data-testid={inputTestId}
              disabled={disabled}
              value={query}
              onFocus={() => {
                if (trimmedLen >= minChars || !isCustomMode) {
                  setDropdownOpen(true);
                }
              }}
              onChange={(e) => {
                setQuery(e.target.value);
                setDropdownOpen(true);
              }}
              onKeyDown={handleKeyDown}
              placeholder={
                placeholder ??
                (lang === 'pl'
                  ? 'Wpisz nazwisko piłkarza… (np. Lewandowski, Mbappé)'
                  : 'Type footballer name… (e.g. Lewandowski, Mbappé)')
              }
              inputMode="search"
              enterKeyHint={submitLabel ? 'send' : 'search'}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              className={`w-full min-h-[50px] bg-white text-slate-900 placeholder:text-slate-400 rounded-xl pl-11 pr-11 py-3 text-base font-semibold shadow-lg border transition-colors focus:outline-none [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden [&::-ms-clear]:hidden ${
                invalid
                  ? 'border-rose-500 ring-2 ring-rose-500/35'
                  : 'border-slate-200/90 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/30'
              }`}
            />

            {query && (
              <button
                type="button"
                data-testid="player-search-clear-btn"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setQuery('');
                  setDropdownOpen(false);
                  activeInputRef.current?.focus();
                }}
                aria-label={lang === 'pl' ? 'Wyczyść wyszukiwanie' : 'Clear search'}
                className="absolute right-2.5 w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-900 hover:bg-slate-100 cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>

          {submitLabel && (
            <button
              type="submit"
              data-testid={submitTestId}
              disabled={disabled || !query.trim()}
              className={`min-h-[50px] px-4 sm:px-5 rounded-xl disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-bold transition-all active:scale-[0.97] cursor-pointer shrink-0 ${theme.submitBtn}`}
            >
              {submitLabel}
            </button>
          )}
        </form>
      </search>

      {/* Dropdown / Inline Results Listbox */}
      {isDropdownVisible && (
        <div
          id={listboxId}
          role="listbox"
          aria-label={lang === 'pl' ? 'Podpowiedzi piłkarzy' : 'Player suggestions'}
          className={
            dropdownMode === 'inline'
              ? 'overflow-y-auto space-y-1.5 min-h-[210px] max-h-[46dvh] overscroll-contain pt-1'
              : floatingDropdown
                ? 'absolute left-0 right-0 top-full mt-1.5 z-50 rounded-xl p-1.5 bg-white dark:bg-[#0E172E] border border-slate-200 dark:border-cyan-400/30 shadow-[0_24px_60px_-14px_rgba(2,8,23,0.85)] space-y-1 max-h-72 overflow-y-auto overscroll-contain'
                : 'mt-2 rounded-xl p-1.5 bg-white dark:bg-[#10182C] border border-slate-200 dark:border-white/[0.14] shadow-[0_22px_50px_-14px_rgba(0,0,0,0.65)] space-y-1 max-h-72 overflow-y-auto overscroll-contain'
          }
        >
          {renderOptionsList()}
        </div>
      )}
    </div>
  );
};
