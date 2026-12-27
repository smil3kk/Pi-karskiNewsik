import {
  memo,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { motion } from 'motion/react';
import {
  Calendar,
  Check,
  Flag,
  Heart,
  Infinity as InfinityIcon,
  Lightbulb,
  ListOrdered,
  RotateCcw,
  Search,
  Share2,
  Shield,
  Shuffle,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import type { Language } from '../../types/portal';
import {
  GAMES_PLAYERS,
  normalizePlayerQuery,
  searchPlayers,
  type GamePlayer,
} from '../../data/gamesPlayers';
import {
  TOP10_LISTS,
  type Top10Category,
  type Top10Entry,
  type Top10List,
} from '../../data/gamesExtendedData';
import {
  recordGameCompletion,
  seededRandom,
  shareGameResult,
  VELOGOAL_SHARE_URL,
} from '../../utils/gamesEngine';
import { safeGetJson, safeSetJson } from '../../utils/safeStorage';
import { triggerHaptic } from '../../utils/haptics';

export interface LazyGameComponentProps {
  lang: Language;
  todayKey: string;
  onNotify?: (text: string, tone?: 'sapphire' | 'gold') => void;
  onStatsUpdated?: () => void;
  onBack?: () => void;
}

type Top10Mode = 'daily' | 'unlimited';

interface WrongGuessRecord {
  key: string;
  name: string;
  flag: string;
}

interface PersistedDailyTop10State {
  dateKey: string;
  listId: string;
  guessedRanks: number[];
  hintedRanks: number[];
  wrongGuesses: WrongGuessRecord[];
  casualMode: boolean;
  gaveUp: boolean;
  recordedCompletion: boolean;
}

interface AutocompleteCandidate {
  id: string;
  normName: string;
  displayName: string;
  flag: string;
  metaPl: string;
  metaEn: string;
  aliasesNorm: string[];
  tokens: string[];
  collapsedTokens: string[];
  prominence: number;
}

interface GuessFeedbackBanner {
  tone: 'hit' | 'miss' | 'info' | 'hint';
  text: string;
}

const MAX_LIVES = 3;
const MAX_HINTS = 2;
const DAILY_TOP10_STORAGE_KEY = 'vg_games_top10_daily_v1';
const PLAYED_UNLIMITED_STORAGE_KEY = 'vg_games_top10_played_v1';

const CATEGORY_LABELS: Record<Top10Category, { pl: string; en: string }> = {
  ucl: { pl: 'Liga Mistrzów', en: 'Champions League' },
  poland: { pl: 'Polska', en: 'Poland' },
  leagues: { pl: 'Ligi Top 5', en: 'Top Leagues' },
  world_cup: { pl: 'Reprezentacje / MŚ', en: 'Internationals' },
  awards: { pl: 'Nagrody', en: 'Awards' },
};

function collapseDoubleLetters(str: string): string {
  return str.replace(/([a-z0-9])\1+/g, '$1');
}

function formatDateDots(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length === 3) {
    return `${parts[2]}.${parts[1]}.${parts[0]}`;
  }
  return dateKey;
}

function getMaskedFirstLetter(playerName: string): string {
  const chars = Array.from(playerName.trim());
  const first = chars[0] ?? '?';
  return `${first}•••••••`;
}

function pickDailyTop10List(todayKey: string): Top10List {
  const rng = seededRandom(`${todayKey}:top10`);
  const index = Math.floor(rng() * TOP10_LISTS.length);
  return TOP10_LISTS[index] ?? TOP10_LISTS[0];
}

function readPlayedUnlimitedIds(): string[] {
  const raw = safeGetJson<unknown>(PLAYED_UNLIMITED_STORAGE_KEY, []);
  if (!Array.isArray(raw)) return [];
  const validIds = new Set(TOP10_LISTS.map((l) => l.id));
  return raw.filter((id): id is string => typeof id === 'string' && validIds.has(id));
}

function savePlayedUnlimitedIds(ids: string[]): void {
  safeSetJson(PLAYED_UNLIMITED_STORAGE_KEY, Array.from(new Set(ids)));
}

function pickRandomUnplayedList(
  excludeListId: string | null,
  playedIds: string[]
): { list: Top10List; resetHistory: boolean } {
  const playedSet = new Set(playedIds);
  const unplayed = TOP10_LISTS.filter(
    (item) => !playedSet.has(item.id) && item.id !== excludeListId
  );

  if (unplayed.length > 0) {
    const picked = unplayed[Math.floor(Math.random() * unplayed.length)] ?? unplayed[0];
    return { list: picked, resetHistory: false };
  }

  const fallbackPool = TOP10_LISTS.filter((item) => item.id !== excludeListId);
  const pool = fallbackPool.length > 0 ? fallbackPool : TOP10_LISTS;
  const picked = pool[Math.floor(Math.random() * pool.length)] ?? TOP10_LISTS[0];
  return { list: picked, resetHistory: true };
}

function readPersistedDailyTop10(
  todayKey: string,
  expectedListId: string
): PersistedDailyTop10State | null {
  const raw = safeGetJson<Partial<PersistedDailyTop10State> | null>(
    DAILY_TOP10_STORAGE_KEY,
    null
  );
  if (!raw || raw.dateKey !== todayKey || raw.listId !== expectedListId) {
    return null;
  }

  const guessedRanks = Array.isArray(raw.guessedRanks)
    ? Array.from(
        new Set(
          raw.guessedRanks.filter(
            (r): r is number => typeof r === 'number' && Number.isInteger(r) && r >= 1 && r <= 10
          )
        )
      )
    : [];

  const hintedRanks = Array.isArray(raw.hintedRanks)
    ? Array.from(
        new Set(
          raw.hintedRanks.filter(
            (r): r is number => typeof r === 'number' && Number.isInteger(r) && r >= 1 && r <= 10
          )
        )
      ).slice(0, MAX_HINTS)
    : [];

  const wrongGuesses: WrongGuessRecord[] = Array.isArray(raw.wrongGuesses)
    ? raw.wrongGuesses.filter(
        (w): w is WrongGuessRecord =>
          Boolean(w) &&
          typeof w === 'object' &&
          typeof w.key === 'string' &&
          typeof w.name === 'string' &&
          typeof w.flag === 'string'
      )
    : [];

  return {
    dateKey: todayKey,
    listId: expectedListId,
    guessedRanks,
    hintedRanks,
    wrongGuesses,
    casualMode: Boolean(raw.casualMode),
    gaveUp: Boolean(raw.gaveUp),
    recordedCompletion: Boolean(raw.recordedCompletion),
  };
}

let cachedTop10Catalog: AutocompleteCandidate[] | null = null;

/**
 * Builds a global, non-spoiling autocomplete index combining every unique
 * legend across all 20 TOP10_LISTS (to complement GAMES_PLAYERS via searchPlayers).
 */
function getTop10SupplementalCatalog(): AutocompleteCandidate[] {
  if (cachedTop10Catalog) return cachedTop10Catalog;

  const byNormName = new Map<string, AutocompleteCandidate>();

  const addCandidate = (
    id: string,
    displayName: string,
    flag: string,
    aliases: string[],
    metaPl: string,
    metaEn: string,
    prominence: number
  ) => {
    const normName = normalizePlayerQuery(displayName);
    if (!normName) return;

    const existing = byNormName.get(normName);
    const mergedAliases = Array.from(
      new Set([
        ...(existing?.aliasesNorm ?? []),
        normName,
        ...aliases.map(normalizePlayerQuery).filter(Boolean),
      ])
    );

    const tokenSet = new Set<string>();
    for (const alias of mergedAliases) {
      for (const tok of alias.split(' ')) {
        if (tok) tokenSet.add(tok);
      }
    }
    const tokens = Array.from(tokenSet);

    byNormName.set(normName, {
      id: existing?.id ?? id,
      normName,
      displayName: existing?.displayName ?? displayName,
      flag: existing?.flag || flag,
      metaPl: existing?.metaPl || metaPl,
      metaEn: existing?.metaEn || metaEn,
      aliasesNorm: mergedAliases,
      tokens,
      collapsedTokens: tokens.map(collapseDoubleLetters),
      prominence: Math.max(existing?.prominence ?? 0, prominence),
    });
  };

  // Seed with GAMES_PLAYERS first so modern stars keep rich metadata
  for (const player of GAMES_PLAYERS) {
    addCandidate(
      player.id,
      player.name,
      player.nationality.flag,
      player.aliases,
      `${player.nationality.namePl} · ${player.currentLeague}`,
      `${player.nationality.nameEn} · ${player.currentLeague}`,
      player.careerGoalsApprox + player.intlCapsApprox * 2 + player.trophies.length * 40
    );
  }

  // Merge all unique players across all 20 Top 10 lists so historical legends are always searchable
  for (const list of TOP10_LISTS) {
    for (const entry of list.entries) {
      const norm = normalizePlayerQuery(entry.playerName);
      // Also attach aliases to any GAMES_PLAYERS entry matched by alias (e.g. Shevchenko / Szewczenko)
      let matchedExistingKey: string | null = null;
      if (byNormName.has(norm)) {
        matchedExistingKey = norm;
      } else {
        const entryAliasNorms = entry.aliases.map(normalizePlayerQuery).filter(Boolean);
        for (const [k, existing] of byNormName.entries()) {
          if (entryAliasNorms.includes(k) || existing.aliasesNorm.includes(norm)) {
            matchedExistingKey = k;
            break;
          }
        }
      }

      if (matchedExistingKey) {
        const existing = byNormName.get(matchedExistingKey)!;
        const mergedAliases = Array.from(
          new Set([
            ...existing.aliasesNorm,
            norm,
            ...entry.aliases.map(normalizePlayerQuery).filter(Boolean),
          ])
        );
        const tokenSet = new Set<string>(existing.tokens);
        for (const alias of mergedAliases) {
          for (const tok of alias.split(' ')) {
            if (tok) tokenSet.add(tok);
          }
        }
        const tokens = Array.from(tokenSet);
        existing.aliasesNorm = mergedAliases;
        existing.tokens = tokens;
        existing.collapsedTokens = tokens.map(collapseDoubleLetters);
        existing.prominence = Math.max(existing.prominence, 380);
      } else {
        addCandidate(
          `top10:${norm.replace(/\s+/g, '_')}`,
          entry.playerName,
          entry.nationalityFlag,
          entry.aliases,
          'Legenda futbolu',
          'Football Legend',
          360
        );
      }
    }
  }

  cachedTop10Catalog = Array.from(byNormName.values());
  return cachedTop10Catalog;
}

function searchTop10Candidates(query: string, limit = 7): AutocompleteCandidate[] {
  const normQuery = normalizePlayerQuery(query);
  if (!normQuery) return [];

  const collapsedQuery = collapseDoubleLetters(normQuery);
  const queryTokens = normQuery.split(' ').filter(Boolean);
  const catalog = getTop10SupplementalCatalog();

  const scoreMap = new Map<string, { candidate: AutocompleteCandidate; score: number }>();

  // 1. Primary fast search via shared searchPlayers (handles typos & prominence)
  const coreMatches: GamePlayer[] = searchPlayers(query, limit + 3);
  coreMatches.forEach((player, idx) => {
    const norm = normalizePlayerQuery(player.name);
    const catalogMatch = catalog.find((c) => c.normName === norm);
    const candidate: AutocompleteCandidate = catalogMatch ?? {
      id: player.id,
      normName: norm,
      displayName: player.name,
      flag: player.nationality.flag,
      metaPl: `${player.nationality.namePl} · ${player.currentLeague}`,
      metaEn: `${player.nationality.nameEn} · ${player.currentLeague}`,
      aliasesNorm: Array.from(new Set([norm, ...player.aliases.map(normalizePlayerQuery)])),
      tokens: norm.split(' ').filter(Boolean),
      collapsedTokens: norm.split(' ').filter(Boolean).map(collapseDoubleLetters),
      prominence: 400,
    };
    scoreMap.set(candidate.normName, {
      candidate,
      score: 960 - idx * 14,
    });
  });

  // 2. Supplemental diacritic-insensitive search across all Top 10 legends & aliases
  for (const entry of catalog) {
    let score = 0;

    if (entry.normName === normQuery || entry.aliasesNorm.includes(normQuery)) {
      score = 1020;
    } else if (entry.tokens.some((tok) => tok === normQuery)) {
      score = 950;
    } else if (entry.tokens.some((tok) => tok.startsWith(normQuery))) {
      score = 890;
    } else if (entry.aliasesNorm.some((al) => al.startsWith(normQuery))) {
      score = 860;
    } else if (entry.aliasesNorm.some((al) => al.includes(normQuery))) {
      score = 720;
    } else if (
      collapsedQuery.length >= 3 &&
      entry.collapsedTokens.some((tok) => tok.startsWith(collapsedQuery))
    ) {
      score = 660;
    } else if (
      queryTokens.length > 1 &&
      queryTokens.every((qt) => {
        const cqt = collapseDoubleLetters(qt);
        return (
          entry.tokens.some((t) => t.startsWith(qt)) ||
          entry.collapsedTokens.some((t) => t.startsWith(cqt))
        );
      })
    ) {
      score = 540;
    }

    if (score > 0) {
      const prev = scoreMap.get(entry.normName);
      if (!prev || score > prev.score) {
        scoreMap.set(entry.normName, { candidate: entry, score });
      }
    }
  }

  return Array.from(scoreMap.values())
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.candidate.prominence !== a.candidate.prominence) {
        return b.candidate.prominence - a.candidate.prominence;
      }
      return a.candidate.displayName.localeCompare(b.candidate.displayName, 'pl');
    })
    .slice(0, limit)
    .map((item) => item.candidate);
}

/**
 * Matches a chosen autocomplete candidate against the active Top 10 list.
 * Prefers exact normalized full-name match to avoid ambiguity (e.g. Gerd vs Dieter Müller,
 * Cristiano Ronaldo vs Ronaldo Nazário).
 */
function matchCandidateToEntry(
  candidate: AutocompleteCandidate,
  entries: readonly Top10Entry[]
): Top10Entry | null {
  // Pass 1: exact normalized playerName match
  for (const entry of entries) {
    if (normalizePlayerQuery(entry.playerName) === candidate.normName) {
      return entry;
    }
  }

  // Pass 2: candidate's normalized displayName appears in entry's aliases (e.g., Andriy Shevchenko -> Andrij Szewczenko)
  for (const entry of entries) {
    const entryAliases = entry.aliases.map(normalizePlayerQuery);
    if (entryAliases.includes(candidate.normName)) {
      return entry;
    }
  }

  // Pass 3: entry's normalized full name appears in candidate's aliases
  for (const entry of entries) {
    const entryNorm = normalizePlayerQuery(entry.playerName);
    if (candidate.aliasesNorm.includes(entryNorm)) {
      return entry;
    }
  }

  return null;
}

/**
 * Matches raw typed input directly against unrevealed (or any) entries in the active Top 10 list
 * without Polish diacritics (e.g. "lewandowski", "blaszczykowski", "mbappe", "cr7").
 */
function matchRawQueryToEntry(
  rawQuery: string,
  entries: readonly Top10Entry[],
  guessedRanks: ReadonlySet<number>
): Top10Entry | null {
  const norm = normalizePlayerQuery(rawQuery);
  if (!norm || norm.length < 2) return null;
  const collapsed = collapseDoubleLetters(norm);

  const checkPool = (pool: readonly Top10Entry[]): Top10Entry | null => {
    for (const entry of pool) {
      const entryNorm = normalizePlayerQuery(entry.playerName);
      if (entryNorm === norm) return entry;
    }
    for (const entry of pool) {
      const aliasNorms = entry.aliases.map(normalizePlayerQuery);
      if (aliasNorms.includes(norm)) return entry;
    }
    if (collapsed.length >= 4) {
      for (const entry of pool) {
        const entryNorm = normalizePlayerQuery(entry.playerName);
        if (collapseDoubleLetters(entryNorm) === collapsed) return entry;
        const aliasNorms = entry.aliases.map(normalizePlayerQuery);
        if (aliasNorms.some((a) => collapseDoubleLetters(a) === collapsed)) {
          return entry;
        }
      }
    }
    return null;
  };

  // Prefer unrevealed entries first so repeating a shared surname hits the remaining player
  const unrevealed = entries.filter((e) => !guessedRanks.has(e.rank));
  return checkPool(unrevealed) ?? checkPool(entries);
}

function buildTop10ShareText(params: {
  mode: Top10Mode;
  dateKey: string;
  listTitle: string;
  guessedRanks: ReadonlySet<number>;
}): string {
  const squares = Array.from({ length: 10 }, (_, idx) =>
    params.guessedRanks.has(idx + 1) ? '🟩' : '⬜'
  ).join('');
  const score = params.guessedRanks.size;
  const headerTag =
    params.mode === 'daily' ? formatDateDots(params.dateKey) : params.listTitle;
  return `🏆 VeloGoal Top10 (${headerTag}) — ${score}/10 | ${squares} | ${VELOGOAL_SHARE_URL}`;
}

function getRankBadgeClass(
  rank: number,
  state: 'guessed' | 'missed' | 'hinted' | 'hidden'
): string {
  if (state === 'guessed') {
    return 'bg-[#30D158]/20 border-[#30D158]/50 text-[#15803D] dark:text-[#6EE7B7]';
  }
  if (state === 'missed') {
    return 'bg-[#FFB340]/20 border-[#FFB340]/45 text-[#92400E] dark:text-[#FFD685]';
  }
  if (state === 'hinted') {
    return 'bg-[#FFB340]/16 border-[#FFB340]/40 text-[#92400E] dark:text-[#FFD685]';
  }
  if (rank === 1) {
    return 'bg-[#FFB340]/15 border-[#FFB340]/35 text-[#B45309] dark:text-[#FFD685]';
  }
  if (rank === 2) {
    return 'bg-slate-400/15 border-slate-400/35 text-slate-600 dark:text-slate-300';
  }
  if (rank === 3) {
    return 'bg-amber-700/15 border-amber-600/35 text-amber-800 dark:text-amber-300';
  }
  return 'bg-black/[0.05] dark:bg-white/[0.07] border-black/[0.08] dark:border-white/[0.11] text-[#515154] dark:text-[#A1A1AA]';
}

export const Top10Game = memo(function Top10Game({
  lang,
  todayKey,
  onNotify,
  onStatsUpdated,
}: LazyGameComponentProps) {
  const inputId = useId();
  const listboxId = useId();

  const dailyList = useMemo(() => pickDailyTop10List(todayKey), [todayKey]);

  const initialDaily = useMemo(
    () => readPersistedDailyTop10(todayKey, dailyList.id),
    [todayKey, dailyList.id]
  );

  const [mode, setMode] = useState<Top10Mode>('daily');
  const [playedUnlimitedIds, setPlayedUnlimitedIds] = useState<string[]>(() =>
    readPlayedUnlimitedIds()
  );
  const [unlimitedList, setUnlimitedList] = useState<Top10List>(() => {
    const initialPlayed = readPlayedUnlimitedIds();
    return pickRandomUnplayedList(dailyList.id, initialPlayed).list;
  });

  const activeList = mode === 'daily' ? dailyList : unlimitedList;

  const [guessedRanks, setGuessedRanks] = useState<number[]>(
    () => initialDaily?.guessedRanks ?? []
  );
  const [hintedRanks, setHintedRanks] = useState<number[]>(
    () => initialDaily?.hintedRanks ?? []
  );
  const [wrongGuesses, setWrongGuesses] = useState<WrongGuessRecord[]>(
    () => initialDaily?.wrongGuesses ?? []
  );
  const [casualMode, setCasualMode] = useState<boolean>(
    () => initialDaily?.casualMode ?? false
  );
  const [gaveUp, setGaveUp] = useState<boolean>(() => initialDaily?.gaveUp ?? false);
  const [recordedCompletion, setRecordedCompletion] = useState<boolean>(
    () => initialDaily?.recordedCompletion ?? false
  );
  const [showFlags, setShowFlags] = useState<boolean>(true);
  const [lastHitRank, setLastHitRank] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<GuessFeedbackBanner | null>(null);

  const [query, setQuery] = useState<string>('');
  const [dropdownOpen, setDropdownOpen] = useState<boolean>(false);
  const [highlightedIdx, setHighlightedIdx] = useState<number>(0);
  const [hasNavigatedDropdown, setHasNavigatedDropdown] = useState<boolean>(false);

  const searchWrapperRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const rowRefs = useRef<Record<number, HTMLLIElement | null>>({});

  // Roll over daily state if Europe/Warsaw date changes while mounted
  const prevTodayKeyRef = useRef(todayKey);
  useEffect(() => {
    if (prevTodayKeyRef.current !== todayKey) {
      prevTodayKeyRef.current = todayKey;
      if (mode === 'daily') {
        const nextList = pickDailyTop10List(todayKey);
        const saved = readPersistedDailyTop10(todayKey, nextList.id);
        setGuessedRanks(saved?.guessedRanks ?? []);
        setHintedRanks(saved?.hintedRanks ?? []);
        setWrongGuesses(saved?.wrongGuesses ?? []);
        setCasualMode(saved?.casualMode ?? false);
        setGaveUp(saved?.gaveUp ?? false);
        setRecordedCompletion(saved?.recordedCompletion ?? false);
        setLastHitRank(null);
        setFeedback(null);
        setQuery('');
        setDropdownOpen(false);
      }
    }
  }, [todayKey, mode]);

  const guessedRankSet = useMemo(() => new Set(guessedRanks), [guessedRanks]);
  const hintedRankSet = useMemo(() => new Set(hintedRanks), [hintedRanks]);
  const wrongKeySet = useMemo(
    () => new Set(wrongGuesses.map((w) => w.key)),
    [wrongGuesses]
  );

  const guessedCount = guessedRanks.length;
  const livesLeft = Math.max(0, MAX_LIVES - wrongGuesses.length);
  const hintsLeft = Math.max(0, MAX_HINTS - hintedRanks.length);
  const isWon = guessedCount >= activeList.entries.length;
  const isLost = !isWon && (gaveUp || (!casualMode && livesLeft === 0));
  const isGameOver = isWon || isLost;

  // Dismiss iPhone Safari virtual keyboard smoothly when the round ends
  useEffect(() => {
    if (isGameOver) {
      setDropdownOpen(false);
      searchInputRef.current?.blur();
    }
  }, [isGameOver]);

  // Close autocomplete dropdown on outside pointer interaction
  useEffect(() => {
    if (!dropdownOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (
        searchWrapperRef.current &&
        event.target instanceof Node &&
        !searchWrapperRef.current.contains(event.target)
      ) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [dropdownOpen]);

  // Persist Daily progress & record completion in gamesEngine on finish
  useEffect(() => {
    if (mode !== 'daily') return;

    let nextRecorded = recordedCompletion;
    if (isGameOver && !recordedCompletion) {
      recordGameCompletion('top10', {
        won: isWon,
        score: guessedCount,
        maxScore: activeList.entries.length,
        attempts: guessedCount + wrongGuesses.length,
      });
      nextRecorded = true;
      setRecordedCompletion(true);
      onStatsUpdated?.();
    }

    safeSetJson(DAILY_TOP10_STORAGE_KEY, {
      dateKey: todayKey,
      listId: dailyList.id,
      guessedRanks,
      hintedRanks,
      wrongGuesses,
      casualMode,
      gaveUp,
      recordedCompletion: nextRecorded,
    } satisfies PersistedDailyTop10State);
  }, [
    mode,
    todayKey,
    dailyList.id,
    activeList.entries.length,
    guessedRanks,
    guessedCount,
    hintedRanks,
    wrongGuesses,
    casualMode,
    gaveUp,
    isGameOver,
    isWon,
    recordedCompletion,
    onStatsUpdated,
  ]);

  // Track completed unlimited lists so next random pick prioritizes unplayed ones
  useEffect(() => {
    if (mode !== 'unlimited' || !isGameOver) return;
    setPlayedUnlimitedIds((prev) => {
      if (prev.includes(unlimitedList.id)) return prev;
      const updated = [...prev, unlimitedList.id];
      savePlayedUnlimitedIds(updated);
      return updated;
    });
  }, [mode, isGameOver, unlimitedList.id]);

  const suggestions = useMemo(
    () => (query.trim().length > 0 ? searchTop10Candidates(query, 7) : []),
    [query]
  );

  // Determine whether a suggestion is already guessed or already marked wrong
  const getCandidateStatus = useCallback(
    (candidate: AutocompleteCandidate): 'available' | 'guessed' | 'wrong' => {
      const matched = matchCandidateToEntry(candidate, activeList.entries);
      if (matched && guessedRankSet.has(matched.rank)) {
        return 'guessed';
      }
      if (wrongKeySet.has(candidate.normName)) {
        return 'wrong';
      }
      return 'available';
    },
    [activeList.entries, guessedRankSet, wrongKeySet]
  );

  useEffect(() => {
    const firstAvailable = suggestions.findIndex(
      (c) => getCandidateStatus(c) === 'available'
    );
    setHighlightedIdx(firstAvailable >= 0 ? firstAvailable : 0);
    setHasNavigatedDropdown(false);
  }, [query, suggestions, getCandidateStatus]);

  const applyHit = useCallback(
    (entry: Top10Entry) => {
      if (guessedRankSet.has(entry.rank)) {
        triggerHaptic(10);
        setFeedback({
          tone: 'info',
          text:
            lang === 'pl'
              ? `${entry.playerName} jest już odkryty na #${entry.rank}!`
              : `${entry.playerName} is already revealed at #${entry.rank}!`,
        });
        setQuery('');
        setDropdownOpen(false);
        return;
      }

      triggerHaptic(14);
      setGuessedRanks((prev) =>
        prev.includes(entry.rank) ? prev : [...prev, entry.rank]
      );
      setLastHitRank(entry.rank);
      setFeedback({
        tone: 'hit',
        text:
          lang === 'pl'
            ? `Trafienie! #${entry.rank} ${entry.playerName} (${entry.statLabel})`
            : `Hit! #${entry.rank} ${entry.playerName} (${entry.statLabel})`,
      });
      setQuery('');
      setDropdownOpen(false);
      setHighlightedIdx(0);
    },
    [guessedRankSet, lang]
  );

  const applyMiss = useCallback(
    (displayName: string, flag: string) => {
      const key = normalizePlayerQuery(displayName);
      if (!key) return;

      if (wrongKeySet.has(key)) {
        triggerHaptic(10);
        setFeedback({
          tone: 'info',
          text:
            lang === 'pl'
              ? `${displayName} był już sprawdzony.`
              : `${displayName} was already tried.`,
        });
        setQuery('');
        setDropdownOpen(false);
        return;
      }

      triggerHaptic(18);
      setWrongGuesses((prev) => [...prev, { key, name: displayName, flag }]);
      setFeedback({
        tone: 'miss',
        text:
          lang === 'pl'
            ? `${displayName} nie znajduje się na tej liście Top 10.`
            : `${displayName} is not in this Top 10 list.`,
      });
      setQuery('');
      setDropdownOpen(false);
      setHighlightedIdx(0);
    },
    [wrongKeySet, lang]
  );

  const handleSelectCandidate = useCallback(
    (candidate: AutocompleteCandidate) => {
      if (isGameOver) return;
      const matched = matchCandidateToEntry(candidate, activeList.entries);
      if (matched) {
        applyHit(matched);
      } else {
        applyMiss(candidate.displayName, candidate.flag);
      }
    },
    [isGameOver, activeList.entries, applyHit, applyMiss]
  );

  const handleSubmitForm = useCallback(
    (event?: FormEvent) => {
      event?.preventDefault();
      if (isGameOver) return;
      const trimmed = query.trim();
      if (!trimmed) return;

      // If the user explicitly moved through the dropdown with arrow keys, respect that selection
      if (hasNavigatedDropdown && suggestions[highlightedIdx]) {
        handleSelectCandidate(suggestions[highlightedIdx]);
        return;
      }

      // Direct diacritic-insensitive match against active list names & aliases (e.g. "lewandowski", "blaszczykowski", "mbappe", "cr7")
      const directMatch = matchRawQueryToEntry(
        trimmed,
        activeList.entries,
        guessedRankSet
      );
      if (directMatch) {
        applyHit(directMatch);
        return;
      }

      // Otherwise submit the highlighted autocomplete suggestion
      const picked =
        suggestions[highlightedIdx] ??
        suggestions.find((c) => getCandidateStatus(c) === 'available') ??
        suggestions[0];

      if (picked) {
        handleSelectCandidate(picked);
        return;
      }

      triggerHaptic(12);
      setFeedback({
        tone: 'info',
        text:
          lang === 'pl'
            ? 'Nie znaleziono pasującego piłkarza — sprawdź pisownię.'
            : 'No matching footballer found — check spelling.',
      });
    },
    [
      isGameOver,
      query,
      hasNavigatedDropdown,
      suggestions,
      highlightedIdx,
      activeList.entries,
      guessedRankSet,
      handleSelectCandidate,
      applyHit,
      getCandidateStatus,
      lang,
    ]
  );

  const handleInputKeyDown = useCallback(
    (e: KeyboardEvent<HTMLInputElement>) => {
      if (e.nativeEvent.isComposing) return;

      if (e.key === 'ArrowDown') {
        if (suggestions.length === 0) return;
        e.preventDefault();
        setDropdownOpen(true);
        setHasNavigatedDropdown(true);
        setHighlightedIdx((prev) => (prev + 1) % suggestions.length);
      } else if (e.key === 'ArrowUp') {
        if (suggestions.length === 0) return;
        e.preventDefault();
        setDropdownOpen(true);
        setHasNavigatedDropdown(true);
        setHighlightedIdx((prev) => (prev - 1 + suggestions.length) % suggestions.length);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        handleSubmitForm();
      } else if (e.key === 'Escape') {
        setDropdownOpen(false);
      }
    },
    [suggestions.length, handleSubmitForm]
  );

  const handleUseHint = useCallback(() => {
    if (isGameOver || hintsLeft <= 0) return;

    const targetEntry = activeList.entries.find(
      (entry) => !guessedRankSet.has(entry.rank) && !hintedRankSet.has(entry.rank)
    );

    if (!targetEntry) {
      onNotify?.(
        lang === 'pl'
          ? 'Wszystkie pozostałe pozycje mają już podpowiedź!'
          : 'All remaining slots already have a hint!',
        'gold'
      );
      return;
    }

    triggerHaptic(12);
    setHintedRanks((prev) => [...prev, targetEntry.rank]);
    const firstLetter = Array.from(targetEntry.playerName.trim())[0] ?? '?';
    setFeedback({
      tone: 'hint',
      text:
        lang === 'pl'
          ? `Podpowiedź #${targetEntry.rank}: zaczyna się na «${firstLetter}» · ${targetEntry.hint}`
          : `Hint #${targetEntry.rank}: starts with «${firstLetter}» · ${targetEntry.hint}`,
    });

    const rowEl = rowRefs.current[targetEntry.rank];
    if (rowEl && typeof rowEl.scrollIntoView === 'function') {
      rowEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [isGameOver, hintsLeft, activeList.entries, guessedRankSet, hintedRankSet, lang, onNotify]);

  const handleGiveUp = useCallback(() => {
    if (isGameOver) return;
    triggerHaptic(18);
    setGaveUp(true);
    setDropdownOpen(false);
    setFeedback({
      tone: 'info',
      text:
        lang === 'pl'
          ? `Odkryto pełne Top 10 — Twój wynik to ${guessedCount}/10.`
          : `Full Top 10 revealed — your score is ${guessedCount}/10.`,
    });
  }, [isGameOver, guessedCount, lang]);

  const handleToggleCasualMode = useCallback(() => {
    if (isGameOver) return;
    if (casualMode && wrongGuesses.length >= MAX_LIVES) {
      onNotify?.(
        lang === 'pl'
          ? 'Masz już 3+ pomyłki w tej rundzie — dokończ ją w trybie Treningu.'
          : 'You already have 3+ misses this round — finish it in Casual mode.',
        'gold'
      );
      return;
    }
    triggerHaptic(10);
    setCasualMode((prev) => !prev);
  }, [isGameOver, casualMode, wrongGuesses.length, lang, onNotify]);

  const handleSwitchMode = useCallback(
    (nextMode: Top10Mode) => {
      if (nextMode === mode) return;
      triggerHaptic(10);
      setQuery('');
      setDropdownOpen(false);
      setLastHitRank(null);
      setFeedback(null);

      if (nextMode === 'daily') {
        const saved = readPersistedDailyTop10(todayKey, dailyList.id);
        setMode('daily');
        setGuessedRanks(saved?.guessedRanks ?? []);
        setHintedRanks(saved?.hintedRanks ?? []);
        setWrongGuesses(saved?.wrongGuesses ?? []);
        setCasualMode(saved?.casualMode ?? false);
        setGaveUp(saved?.gaveUp ?? false);
        setRecordedCompletion(saved?.recordedCompletion ?? false);
      } else {
        const currentPlayed = readPlayedUnlimitedIds();
        const { list, resetHistory } = pickRandomUnplayedList(
          dailyList.id,
          currentPlayed
        );
        if (resetHistory) {
          savePlayedUnlimitedIds([]);
          setPlayedUnlimitedIds([]);
        }
        setUnlimitedList(list);
        setMode('unlimited');
        setGuessedRanks([]);
        setHintedRanks([]);
        setWrongGuesses([]);
        setGaveUp(false);
        setRecordedCompletion(false);
      }
    },
    [mode, todayKey, dailyList.id]
  );

  const handleNextUnlimitedList = useCallback(() => {
    triggerHaptic(12);
    const updatedPlayed = Array.from(
      new Set(
        mode === 'unlimited'
          ? [...playedUnlimitedIds, unlimitedList.id]
          : playedUnlimitedIds
      )
    );
    const { list, resetHistory } = pickRandomUnplayedList(
      activeList.id,
      updatedPlayed
    );
    const nextHistory = resetHistory ? [] : updatedPlayed;
    savePlayedUnlimitedIds(nextHistory);
    setPlayedUnlimitedIds(nextHistory);

    setUnlimitedList(list);
    setMode('unlimited');
    setGuessedRanks([]);
    setHintedRanks([]);
    setWrongGuesses([]);
    setGaveUp(false);
    setRecordedCompletion(false);
    setLastHitRank(null);
    setFeedback(null);
    setQuery('');
    setDropdownOpen(false);
  }, [mode, playedUnlimitedIds, unlimitedList.id, activeList.id]);

  const handleShare = useCallback(async () => {
    triggerHaptic(10);
    const shareText = buildTop10ShareText({
      mode,
      dateKey: todayKey,
      listTitle: lang === 'pl' ? activeList.titlePl : activeList.titleEn,
      guessedRanks: guessedRankSet,
    });
    await shareGameResult(shareText, onNotify, lang);
  }, [mode, todayKey, activeList.titlePl, activeList.titleEn, guessedRankSet, onNotify, lang]);

  const categoryLabel = CATEGORY_LABELS[activeList.category];
  const progressPct = Math.round((guessedCount / activeList.entries.length) * 100);
  const shareSquares = useMemo(
    () =>
      Array.from({ length: activeList.entries.length }, (_, i) =>
        guessedRankSet.has(i + 1) ? '🟩' : '⬜'
      ).join(''),
    [activeList.entries.length, guessedRankSet]
  );

  return (
    <div className="space-y-4 sm:space-y-5" data-testid="top10-game">
      {/* Top Mode Toggle & Controls Header */}
      <section className="glass-card rounded-[24px] p-4 sm:p-5 space-y-4 relative overflow-hidden">
        <div
          className="pointer-events-none absolute -top-20 -right-16 w-60 h-60 rounded-full bg-[#0A84FF]/14 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#0A84FF]/15 border border-[#0A84FF]/30 flex items-center justify-center text-[#0071E3] dark:text-[#5AC8FA] shrink-0">
              <ListOrdered className="w-5 h-5" strokeWidth={2.1} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display font-bold text-xl sm:text-2xl text-[#1D1D1F] dark:text-[#F5F5F7] leading-tight">
                  {lang === 'pl' ? 'Top 10 — Rankingi' : 'Top 10 — Rankings'}
                </h1>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full apple-meta-tag text-[10px] font-bold uppercase tracking-wider">
                  {lang === 'pl' ? categoryLabel.pl : categoryLabel.en}
                </span>
              </div>
              <p className="text-xs sm:text-[13px] text-[#515154] dark:text-[#A1A1AA] mt-0.5">
                {mode === 'daily'
                  ? lang === 'pl'
                    ? `Wyzwanie Dnia · ${formatDateDots(todayKey)} · Wymień wszystkie 10 nazwisk`
                    : `Daily Challenge · ${formatDateDots(todayKey)} · Name all 10 players`
                  : lang === 'pl'
                    ? `Tryb Nieskończony · ${TOP10_LISTS.length} historycznych list`
                    : `Unlimited Mode · ${TOP10_LISTS.length} verified football lists`}
              </p>
            </div>
          </div>

          {/* Mode Toggle: Wyzwanie Dnia / Nieskończony */}
          <div
            role="group"
            aria-label={lang === 'pl' ? 'Tryb gry Top 10' : 'Top 10 game mode'}
            className="inline-flex items-center p-1 rounded-2xl bg-black/[0.045] dark:bg-white/[0.06] border border-black/[0.06] dark:border-white/[0.08] self-start sm:self-auto shrink-0"
          >
            <button
              type="button"
              data-testid="top10-mode-daily"
              onClick={() => handleSwitchMode('daily')}
              aria-pressed={mode === 'daily'}
              className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                mode === 'daily'
                  ? 'bg-[#0A84FF] text-white shadow-[0_4px_12px_-4px_rgba(10,132,255,0.75)]'
                  : 'text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
              }`}
            >
              <Calendar className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{lang === 'pl' ? 'Wyzwanie Dnia' : 'Daily Challenge'}</span>
            </button>

            <button
              type="button"
              data-testid="top10-mode-unlimited"
              onClick={() => handleSwitchMode('unlimited')}
              aria-pressed={mode === 'unlimited'}
              className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                mode === 'unlimited'
                  ? 'bg-[#0A84FF] text-white shadow-[0_4px_12px_-4px_rgba(10,132,255,0.75)]'
                  : 'text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
              }`}
            >
              <InfinityIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{lang === 'pl' ? 'Nieskończony' : 'Unlimited'}</span>
            </button>
          </div>
        </div>

        {/* Active List Title Banner */}
        <div className="relative z-10 rounded-2xl px-4 py-3.5 bg-black/[0.035] dark:bg-[#0B0D14]/75 border border-black/[0.07] dark:border-white/[0.09] space-y-2">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h2
                data-testid="top10-list-title"
                className="font-display font-bold text-base sm:text-xl text-[#1D1D1F] dark:text-[#F5F5F7] leading-snug"
              >
                {lang === 'pl' ? activeList.titlePl : activeList.titleEn}
              </h2>
              <p className="text-xs text-[#6E6E73] dark:text-[#98989F] mt-0.5">
                {lang === 'pl' ? activeList.subtitlePl : activeList.subtitleEn}
              </p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <span
                data-testid="top10-score-pill"
                className="inline-flex items-center px-3 py-1 rounded-full bg-[#30D158]/15 border border-[#30D158]/35 text-[#15803D] dark:text-[#30D158] font-mono-num text-xs font-extrabold"
              >
                {guessedCount}/10
              </span>
              {mode === 'unlimited' && (
                <button
                  type="button"
                  data-testid="top10-shuffle-btn"
                  onClick={handleNextUnlimitedList}
                  className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-full bg-black/[0.05] hover:bg-black/[0.09] dark:bg-white/[0.07] dark:hover:bg-white/[0.13] border border-black/[0.06] dark:border-white/[0.10] text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] transition-all active:scale-[0.97] cursor-pointer"
                >
                  <Shuffle className="w-3.5 h-3.5 text-[#0A84FF]" aria-hidden="true" />
                  <span>{lang === 'pl' ? 'Inna lista' : 'New list'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Slim Progress Track */}
          <div
            role="progressbar"
            aria-valuenow={guessedCount}
            aria-valuemin={0}
            aria-valuemax={activeList.entries.length}
            aria-label={
              lang === 'pl'
                ? `Odgadnięto ${guessedCount} z 10 piłkarzy`
                : `Guessed ${guessedCount} of 10 players`
            }
            className="h-1.5 w-full rounded-full bg-black/[0.06] dark:bg-white/[0.08] overflow-hidden"
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#30D158] to-[#34D399] transition-[width] duration-400 ease-out"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Status Bar: Lives / Casual Practice / Hints / Show Flags / Give Up */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            {/* Lives Indicator (3 hearts or Unlimited Practice) */}
            <div
              data-testid="top10-lives-pill"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-bold ${
                casualMode
                  ? 'bg-[#0A84FF]/12 border-[#0A84FF]/30 text-[#0071E3] dark:text-[#5AC8FA]'
                  : livesLeft === 1
                    ? 'bg-[#FF375F]/14 border-[#FF375F]/40 text-[#D70039] dark:text-[#FF6482]'
                    : 'bg-black/[0.04] dark:bg-white/[0.05] border-black/[0.07] dark:border-white/[0.09] text-[#1D1D1F] dark:text-[#F5F5F7]'
              }`}
              aria-label={
                casualMode
                  ? lang === 'pl'
                    ? 'Tryb treningowy bez limitu błędów'
                    : 'Casual practice mode with unlimited guesses'
                  : lang === 'pl'
                    ? `Pozostałe życia: ${livesLeft} z ${MAX_LIVES}`
                    : `Lives remaining: ${livesLeft} of ${MAX_LIVES}`
              }
            >
              {casualMode ? (
                <>
                  <InfinityIcon className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {lang === 'pl'
                      ? `Trening · Błędy: ${wrongGuesses.length}`
                      : `Casual · Misses: ${wrongGuesses.length}`}
                  </span>
                </>
              ) : (
                <>
                  <span className="sr-only">
                    {lang === 'pl' ? `Życia: ${livesLeft}/${MAX_LIVES}` : `Lives: ${livesLeft}/${MAX_LIVES}`}
                  </span>
                  <span className="inline-flex items-center gap-1" aria-hidden="true">
                    {Array.from({ length: MAX_LIVES }, (_, idx) => {
                      const alive = idx < livesLeft;
                      return (
                        <Heart
                          key={idx}
                          className={`w-3.5 h-3.5 transition-all ${
                            alive
                              ? 'text-[#FF375F] fill-[#FF375F] scale-100'
                              : 'text-[#86868B]/40 dark:text-white/15 scale-90'
                          }`}
                        />
                      );
                    })}
                  </span>
                  <span className="font-mono-num text-[11px] opacity-80">
                    {livesLeft}/{MAX_LIVES}
                  </span>
                </>
              )}
            </div>

            {/* Casual / 3-Lives Toggle */}
            {!isGameOver && (
              <button
                type="button"
                data-testid="top10-casual-toggle"
                onClick={handleToggleCasualMode}
                aria-pressed={casualMode}
                className={`inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-full border text-[11px] font-semibold transition-all active:scale-[0.97] cursor-pointer ${
                  casualMode
                    ? 'bg-[#0A84FF]/16 border-[#0A84FF]/40 text-[#0071E3] dark:text-[#5AC8FA]'
                    : 'bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.10] border-black/[0.07] dark:border-white/[0.10] text-[#515154] dark:text-[#A1A1AA]'
                }`}
              >
                <Shield className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {casualMode
                    ? lang === 'pl'
                      ? 'Bez limitu: WŁ'
                      : 'No limit: ON'
                    : lang === 'pl'
                      ? 'Trening (∞)'
                      : 'Casual (∞)'}
                </span>
              </button>
            )}

            {/* Toggle Nationality Flags */}
            <button
              type="button"
              data-testid="top10-flags-toggle"
              onClick={() => {
                triggerHaptic(8);
                setShowFlags((prev) => !prev);
              }}
              aria-pressed={showFlags}
              className={`inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-full border text-[11px] font-semibold transition-all active:scale-[0.97] cursor-pointer ${
                showFlags
                  ? 'bg-[#30D158]/14 border-[#30D158]/35 text-[#15803D] dark:text-[#6EE7B7]'
                  : 'bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.10] border-black/[0.07] dark:border-white/[0.10] text-[#515154] dark:text-[#A1A1AA]'
              }`}
            >
              <Flag className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>{lang === 'pl' ? 'Pokaż flagi' : 'Show flags'}</span>
            </button>
          </div>

          {/* Right Controls: 2 Hint Tokens + Give Up */}
          {!isGameOver && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="top10-hint-btn"
                onClick={handleUseHint}
                disabled={hintsLeft <= 0}
                className={`inline-flex items-center gap-1.5 min-h-[36px] px-3.5 rounded-full border text-xs font-bold transition-all active:scale-[0.97] ${
                  hintsLeft > 0
                    ? 'bg-[#FFB340]/16 hover:bg-[#FFB340]/24 border-[#FFB340]/42 text-[#92400E] dark:text-[#FFD685] cursor-pointer'
                    : 'bg-black/[0.03] dark:bg-white/[0.04] border-black/[0.06] dark:border-white/[0.07] text-[#86868B] dark:text-[#636366] opacity-60 cursor-not-allowed'
                }`}
              >
                <Lightbulb className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {lang === 'pl' ? 'Podpowiedź' : 'Hint'} ({hintsLeft})
                </span>
              </button>

              <button
                type="button"
                data-testid="top10-give-up-btn"
                onClick={handleGiveUp}
                className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-full bg-black/[0.04] hover:bg-[#FF375F]/14 dark:bg-white/[0.05] dark:hover:bg-[#FF375F]/18 border border-black/[0.07] dark:border-white/[0.10] hover:border-[#FF375F]/35 text-xs font-semibold text-[#515154] dark:text-[#A1A1AA] hover:text-[#D70039] dark:hover:text-[#FF6482] transition-all active:scale-[0.97] cursor-pointer"
              >
                <RotateCcw className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>{lang === 'pl' ? 'Poddaj się' : 'Give up'}</span>
              </button>
            </div>
          )}
        </div>
      </section>

      {/* End-of-Game Summary & 1-Click Share Card (rendered above list so fan immediately sees result + can scroll full Top 10 below) */}
      {isGameOver && (
        <section
          data-testid="top10-summary-card"
          className="max-w-3xl mx-auto glass-card rounded-[24px] p-5 sm:p-6 space-y-4 relative overflow-hidden"
        >
          <div
            className={`pointer-events-none absolute -top-20 -right-16 w-56 h-56 rounded-full blur-3xl ${
              isWon ? 'bg-[#30D158]/20' : 'bg-[#FFB340]/18'
            }`}
            aria-hidden="true"
          />

          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-bold uppercase tracking-wider ${
                  isWon
                    ? 'bg-[#30D158]/16 border-[#30D158]/40 text-[#15803D] dark:text-[#6EE7B7]'
                    : 'bg-[#FFB340]/16 border-[#FFB340]/40 text-[#92400E] dark:text-[#FFD685]'
                }`}
              >
                {isWon ? (
                  <>
                    <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{lang === 'pl' ? 'Komplet 10/10!' : 'Perfect 10/10!'}</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{lang === 'pl' ? 'Koniec rundy' : 'Round complete'}</span>
                  </>
                )}
              </span>

              <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#1D1D1F] dark:text-[#F5F5F7]">
                {lang === 'pl'
                  ? `Wynik: ${guessedCount}/10`
                  : `Score: ${guessedCount}/10`}
              </h2>

              <p className="text-xs sm:text-sm text-[#515154] dark:text-[#A1A1AA]">
                {isWon
                  ? lang === 'pl'
                    ? 'Bezbłędna wiedza piłkarska! Wszystkie 10 pozycji odgadnięte.'
                    : 'Flawless football knowledge! All 10 entries named.'
                  : lang === 'pl'
                    ? 'Brakujące pozycje zostały odkryte na bursztynowo poniżej, abyś poznał pełne Top 10.'
                    : 'Missed slots are revealed in muted amber below so you can see the full Top 10.'}
              </p>
            </div>

            <div className="px-3.5 py-2.5 rounded-2xl bg-black/[0.04] dark:bg-white/[0.05] border border-black/[0.06] dark:border-white/[0.08] font-mono text-sm sm:text-base tracking-wider self-start sm:self-center shrink-0">
              {shareSquares}
            </div>
          </div>

          <div className="relative z-10 flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              data-testid="top10-share-btn"
              onClick={() => void handleShare()}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-full bg-[#0A84FF] hover:bg-[#0071E3] dark:hover:bg-[#2997FF] text-white text-xs sm:text-sm font-semibold shadow-[0_8px_22px_-8px_rgba(10,132,255,0.75)] transition-all active:scale-[0.97] cursor-pointer"
            >
              <Share2 className="w-4 h-4" aria-hidden="true" />
              <span>{lang === 'pl' ? 'Udostępnij wynik' : 'Share result'}</span>
            </button>

            <button
              type="button"
              data-testid="top10-next-unlimited-btn"
              onClick={handleNextUnlimitedList}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-full bg-black/[0.05] hover:bg-black/[0.09] dark:bg-white/[0.08] dark:hover:bg-white/[0.14] border border-black/[0.07] dark:border-white/[0.12] text-[#1D1D1F] dark:text-[#F5F5F7] text-xs sm:text-sm font-semibold transition-all active:scale-[0.97] cursor-pointer"
            >
              <Shuffle className="w-4 h-4 text-[#0A84FF]" aria-hidden="true" />
              <span>
                {lang === 'pl'
                  ? 'Następny ranking (Nieskończony)'
                  : 'Next ranking (Unlimited)'}
              </span>
            </button>
          </div>
        </section>
      )}

      {/* Fast Diacritic-Insensitive Autocomplete Input (placed above list for clean iPhone Safari keyboard UX) */}
      {!isGameOver && (
        <div
          ref={searchWrapperRef}
          className="max-w-3xl mx-auto relative z-20 space-y-2"
        >
          <search>
            <form onSubmit={handleSubmitForm} className="relative flex items-center gap-2">
              <label htmlFor={inputId} className="sr-only">
                {lang === 'pl'
                  ? 'Wpisz nazwisko piłkarza z listy Top 10'
                  : 'Type a footballer name from the Top 10 list'}
              </label>

              <div className="relative flex-1 flex items-center">
                <Search
                  className="w-4 h-4 text-[#0A84FF] absolute left-4 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id={inputId}
                  ref={searchInputRef}
                  type="text"
                  role="combobox"
                  aria-expanded={dropdownOpen && query.trim().length > 0}
                  aria-controls={listboxId}
                  aria-autocomplete="list"
                  aria-activedescendant={
                    dropdownOpen && suggestions[highlightedIdx]
                      ? `${listboxId}-opt-${highlightedIdx}`
                      : undefined
                  }
                  data-testid="top10-search-input"
                  value={query}
                  onFocus={() => setDropdownOpen(true)}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setDropdownOpen(true);
                  }}
                  onKeyDown={handleInputKeyDown}
                  placeholder={
                    lang === 'pl'
                      ? 'Wpisz piłkarza… (np. lewandowski, blaszczykowski, mbappe)'
                      : 'Type footballer name… (e.g. lewandowski, mbappe, messi)'
                  }
                  inputMode="search"
                  enterKeyHint="send"
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  className="w-full min-h-[50px] pl-11 pr-10 rounded-2xl glass-card text-[16px] text-[#1D1D1F] dark:text-[#F5F5F7] placeholder:text-[#86868B] dark:placeholder:text-[#8E8E93] focus:outline-none focus:border-[#0A84FF] focus:ring-2 focus:ring-[#0A84FF]/30"
                />

                {query && (
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      setQuery('');
                      searchInputRef.current?.focus();
                    }}
                    aria-label={lang === 'pl' ? 'Wyczyść pole' : 'Clear input'}
                    className="absolute right-2.5 w-8 h-8 rounded-full flex items-center justify-center text-[#86868B] hover:text-[#1D1D1F] dark:hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>

              <button
                type="submit"
                data-testid="top10-submit-btn"
                className="min-h-[50px] px-4 sm:px-5 rounded-2xl bg-[#0A84FF] hover:bg-[#0071E3] dark:hover:bg-[#2997FF] text-white text-xs sm:text-sm font-bold shadow-[0_8px_20px_-8px_rgba(10,132,255,0.75)] transition-all active:scale-[0.97] cursor-pointer shrink-0"
              >
                {lang === 'pl' ? 'Zgadnij' : 'Guess'}
              </button>
            </form>
          </search>

          {/* Autocomplete Dropdown */}
          {dropdownOpen && query.trim().length > 0 && (
            <div
              id={listboxId}
              role="listbox"
              aria-label={lang === 'pl' ? 'Podpowiedzi piłkarzy' : 'Footballer suggestions'}
              className="rounded-2xl p-1.5 bg-white dark:bg-[#121520] border border-black/[0.09] dark:border-white/[0.13] shadow-[0_22px_50px_-14px_rgba(0,0,0,0.85)] space-y-1 max-h-64 overflow-y-auto overscroll-contain"
            >
              {suggestions.length === 0 ? (
                <p className="py-4 px-3 text-center text-xs text-[#6E6E73] dark:text-[#8E8E93]">
                  {lang === 'pl'
                    ? 'Brak pasujących piłkarzy w bazie.'
                    : 'No matching players found.'}
                </p>
              ) : (
                suggestions.map((candidate, idx) => {
                  const status = getCandidateStatus(candidate);
                  const disabled = status !== 'available';
                  const isHighlighted = idx === highlightedIdx;
                  return (
                    <button
                      key={candidate.id}
                      id={`${listboxId}-opt-${idx}`}
                      type="button"
                      role="option"
                      aria-selected={isHighlighted}
                      disabled={disabled}
                      data-testid={`top10-option-${idx}`}
                      onMouseDown={(e) => e.preventDefault()}
                      onMouseEnter={() => {
                        setHighlightedIdx(idx);
                        setHasNavigatedDropdown(true);
                      }}
                      onClick={() => handleSelectCandidate(candidate)}
                      className={`w-full min-h-[48px] px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-left transition-colors ${
                        disabled
                          ? 'opacity-45 cursor-not-allowed'
                          : isHighlighted
                            ? 'bg-[#0A84FF]/14 dark:bg-[#0A84FF]/22 border border-[#0A84FF]/35 cursor-pointer'
                            : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.06] border border-transparent cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="text-base leading-none shrink-0" aria-hidden="true">
                          {candidate.flag}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                            {candidate.displayName}
                          </p>
                          <p className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93] truncate">
                            {lang === 'pl' ? candidate.metaPl : candidate.metaEn}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`text-[11px] font-bold shrink-0 ${
                          status === 'guessed'
                            ? 'text-[#30D158]'
                            : status === 'wrong'
                              ? 'text-[#FF375F]'
                              : 'text-[#0071E3] dark:text-[#5AC8FA]'
                        }`}
                      >
                        {status === 'guessed'
                          ? lang === 'pl'
                            ? 'Odkryty'
                            : 'Found'
                          : status === 'wrong'
                            ? lang === 'pl'
                              ? 'Pudło'
                              : 'Missed'
                            : lang === 'pl'
                              ? 'Wybierz'
                              : 'Select'}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          )}

          {/* Live Feedback Banner */}
          {feedback && (
            <div
              role="status"
              aria-live="polite"
              data-testid="top10-feedback"
              className={`px-3.5 py-2.5 rounded-2xl border text-xs font-semibold flex items-center gap-2 ${
                feedback.tone === 'hit'
                  ? 'bg-[#30D158]/14 border-[#30D158]/35 text-[#15803D] dark:text-[#6EE7B7]'
                  : feedback.tone === 'miss'
                    ? 'bg-[#FF375F]/12 border-[#FF375F]/35 text-[#D70039] dark:text-[#FF6482]'
                    : feedback.tone === 'hint'
                      ? 'bg-[#FFB340]/14 border-[#FFB340]/38 text-[#92400E] dark:text-[#FFD685]'
                      : 'bg-black/[0.04] dark:bg-white/[0.06] border-black/[0.08] dark:border-white/[0.10] text-[#515154] dark:text-[#D1D1D6]'
              }`}
            >
              {feedback.tone === 'hit' && (
                <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2.8} aria-hidden="true" />
              )}
              {feedback.tone === 'miss' && (
                <X className="w-3.5 h-3.5 shrink-0" strokeWidth={2.6} aria-hidden="true" />
              )}
              {feedback.tone === 'hint' && (
                <Lightbulb className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              )}
              <span className="leading-snug">{feedback.text}</span>
            </div>
          )}
        </div>
      )}

      {/* 10 Numbered Dark-Glass Ranking Rows (#1 to #10) */}
      <section className="max-w-3xl mx-auto">
        <ol
          role="list"
          data-testid="top10-rows-list"
          className="space-y-2"
        >
          {activeList.entries.map((entry) => {
            const isGuessed = guessedRankSet.has(entry.rank);
            const isMissedReveal = isGameOver && !isGuessed;
            const isHinted = !isGuessed && !isMissedReveal && hintedRankSet.has(entry.rank);
            const isJustRevealed = lastHitRank === entry.rank && isGuessed;

            const rowState: 'guessed' | 'missed' | 'hinted' | 'hidden' = isGuessed
              ? 'guessed'
              : isMissedReveal
                ? 'missed'
                : isHinted
                  ? 'hinted'
                  : 'hidden';

            const showRowFlag = isGuessed || isMissedReveal || isHinted || showFlags;

            const rowSurfaceClass =
              rowState === 'guessed'
                ? 'bg-[#30D158]/[0.11] dark:bg-[#30D158]/[0.13] border-[#30D158]/45 shadow-[0_8px_24px_-14px_rgba(48,209,88,0.6)]'
                : rowState === 'missed'
                  ? 'bg-[#FFB340]/[0.08] dark:bg-[#FFB340]/[0.09] border-[#FFB340]/32'
                  : rowState === 'hinted'
                    ? 'bg-[#FFB340]/[0.06] dark:bg-[#FFB340]/[0.075] border-[#FFB340]/35'
                    : 'bg-white/75 dark:bg-[#11131B]/82 border-black/[0.07] dark:border-white/[0.08]';

            return (
              <motion.li
                key={`${activeList.id}-${entry.rank}`}
                ref={(el) => {
                  rowRefs.current[entry.rank] = el;
                }}
                layout="position"
                initial={false}
                animate={
                  isJustRevealed
                    ? { scale: [0.985, 1.015, 1], opacity: 1 }
                    : { scale: 1, opacity: 1 }
                }
                transition={{ duration: 0.32, ease: 'easeOut' }}
                data-testid={`top10-row-${entry.rank}`}
                data-state={rowState}
                className={`rounded-2xl border px-3 py-2.5 sm:px-4 sm:py-3 backdrop-blur-md transition-colors ${rowSurfaceClass}`}
              >
                <div className="flex items-center justify-between gap-2.5 sm:gap-3">
                  {/* Left: Rank Badge + Flag + Player Name / Mask */}
                  <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                    <span
                      className={`w-9 h-8 rounded-xl border font-mono-num text-xs font-extrabold flex items-center justify-center shrink-0 ${getRankBadgeClass(
                        entry.rank,
                        rowState
                      )}`}
                    >
                      #{entry.rank}
                    </span>

                    {showRowFlag ? (
                      <span
                        className="text-base sm:text-lg leading-none shrink-0"
                        aria-hidden="true"
                      >
                        {entry.nationalityFlag}
                      </span>
                    ) : (
                      <span
                        className="w-5 h-5 rounded-full bg-black/[0.05] dark:bg-white/[0.07] border border-black/[0.07] dark:border-white/[0.09] flex items-center justify-center text-[10px] text-[#86868B] dark:text-[#636366] shrink-0"
                        aria-hidden="true"
                      >
                        ?
                      </span>
                    )}

                    <div className="min-w-0 flex-1">
                      {isGuessed ? (
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Check
                            className="w-3.5 h-3.5 text-[#15803D] dark:text-[#30D158] shrink-0"
                            strokeWidth={2.8}
                            aria-hidden="true"
                          />
                          <p className="font-display font-bold text-sm sm:text-[15px] text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                            {entry.playerName}
                          </p>
                        </div>
                      ) : isMissedReveal ? (
                        <p className="font-display font-bold text-sm sm:text-[15px] text-[#92400E] dark:text-[#FFD685] truncate">
                          {entry.playerName}
                        </p>
                      ) : isHinted ? (
                        <p className="font-mono-num font-bold text-sm tracking-widest text-[#92400E] dark:text-[#FFD685] truncate">
                          {getMaskedFirstLetter(entry.playerName)}
                        </p>
                      ) : (
                        <p
                          aria-label={
                            lang === 'pl'
                              ? `Pozycja ${entry.rank} ukryta`
                              : `Rank ${entry.rank} hidden`
                          }
                          className="font-mono-num text-sm tracking-[0.22em] text-[#86868B] dark:text-[#636366] select-none"
                        >
                          ••••••••
                        </p>
                      )}

                      {(isHinted || isMissedReveal) && (
                        <p className="text-[11px] text-[#78531A] dark:text-[#E5C185]/90 mt-0.5 leading-snug line-clamp-2">
                          {isHinted && (
                            <span className="font-bold mr-1" aria-hidden="true">
                              💡
                            </span>
                          )}
                          {entry.hint}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Right: Exact Stat Pill */}
                  <span
                    className={`px-2.5 sm:px-3 py-1 rounded-full border font-mono-num text-[11px] sm:text-xs font-bold whitespace-nowrap shrink-0 ${
                      rowState === 'guessed'
                        ? 'bg-[#30D158]/16 border-[#30D158]/40 text-[#15803D] dark:text-[#6EE7B7]'
                        : rowState === 'missed'
                          ? 'bg-[#FFB340]/14 border-[#FFB340]/35 text-[#92400E] dark:text-[#FFD685]'
                          : 'bg-black/[0.045] dark:bg-white/[0.06] border-black/[0.08] dark:border-white/[0.11] text-[#1D1D1F] dark:text-[#E5E5EA]'
                    }`}
                  >
                    {entry.statLabel}
                  </span>
                </div>
              </motion.li>
            );
          })}
        </ol>
      </section>

      {/* Missed Guesses Strip (so player sees who was already tried) */}
      {wrongGuesses.length > 0 && (
        <section
          data-testid="top10-wrong-guesses"
          className="max-w-3xl mx-auto glass-card rounded-[20px] p-3.5 sm:p-4 space-y-2"
        >
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#6E6E73] dark:text-[#8E8E93]">
            {lang === 'pl'
              ? `Nietrafione typy (${wrongGuesses.length})`
              : `Missed guesses (${wrongGuesses.length})`}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {wrongGuesses.map((item) => (
              <span
                key={item.key}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FF375F]/10 border border-[#FF375F]/28 text-[#D70039] dark:text-[#FF6482] text-xs font-semibold"
              >
                <span aria-hidden="true">{item.flag}</span>
                <span>{item.name}</span>
              </span>
            ))}
          </div>
        </section>
      )}
    </div>
  );
});

export default Top10Game;
