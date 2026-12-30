import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { motion } from 'motion/react';
import {
  Check,
  Flag,
  Heart,
  Infinity as InfinityIcon,
  Lightbulb,
  Lock,
  Shield,
  Shuffle,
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
  getTop10ListsByDifficulty,
  TOP10_LISTS,
  type Top10Entry,
  type Top10List,
} from '../../data/gamesExtendedData';
import {
  getPlayerSurnameHint,
  readGameDifficulty,
  recordGameCompletion,
  seededRandom,
  shareGameResult,
  VELOGOAL_SHARE_URL,
  writeGameDifficulty,
  type GameDifficulty,
} from '../../utils/gamesEngine';
import { safeGetJson, safeSetJson } from '../../utils/safeStorage';
import { triggerHaptic } from '../../utils/haptics';
import {
  ConfettiBurst,
  DifficultySelector,
  GameArena,
  NationBadge,
  PlayerAvatar,
  PlayerSearchInput,
  ShareResultBar,
  type CustomPlayerSearchItem,
} from './ui';

const GAME_PLAYER_BY_NORM_NAME: ReadonlyMap<string, GamePlayer> = (() => {
  const map = new Map<string, GamePlayer>();
  for (const p of GAMES_PLAYERS) {
    const key = normalizePlayerQuery(p.name);
    if (key && !map.has(key)) map.set(key, p);
    for (const al of p.aliases) {
      const aKey = normalizePlayerQuery(al);
      if (aKey && !map.has(aKey)) map.set(aKey, p);
    }
  }
  return map;
})();

export interface LazyGameComponentProps {
  lang: Language;
  todayKey: string;
  difficulty?: GameDifficulty;
  onDifficultyChange?: (next: GameDifficulty) => void;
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
  player?: GamePlayer;
  primaryClub?: string;
  position?: string;
}

interface GuessFeedbackBanner {
  tone: 'hit' | 'miss' | 'info' | 'hint';
  text: string;
}

function getTop10DifficultyConfig(difficulty: GameDifficulty = 'medium'): {
  maxLives: number;
  maxHints: number;
  showStatsBeforeReveal: boolean;
  showTextClueOnHint: boolean;
} {
  if (difficulty === 'easy') {
    return {
      maxLives: 5,
      maxHints: 3,
      showStatsBeforeReveal: true,
      showTextClueOnHint: true,
    };
  }
  if (difficulty === 'hard') {
    return {
      maxLives: 3,
      maxHints: 1,
      showStatsBeforeReveal: false,
      showTextClueOnHint: false,
    };
  }
  return {
    maxLives: 4,
    maxHints: 2,
    showStatsBeforeReveal: true,
    showTextClueOnHint: true,
  };
}

function getDailyTop10StorageKey(difficulty: GameDifficulty): string {
  return `vg_games_top10_daily_v2_${difficulty}`;
}

function getPlayedUnlimitedStorageKey(difficulty: GameDifficulty): string {
  return `vg_games_top10_played_v2_${difficulty}`;
}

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

function pickDailyTop10List(
  todayKey: string,
  difficulty: GameDifficulty = 'medium'
): Top10List {
  const pool = getTop10ListsByDifficulty(difficulty);
  const rng = seededRandom(`${todayKey}:top10:${difficulty}`);
  const index = Math.floor(rng() * pool.length);
  return pool[index] ?? pool[0] ?? TOP10_LISTS[0];
}

function readPlayedUnlimitedIds(difficulty: GameDifficulty): string[] {
  const raw = safeGetJson<unknown>(getPlayedUnlimitedStorageKey(difficulty), []);
  if (!Array.isArray(raw)) return [];
  const validIds = new Set(getTop10ListsByDifficulty(difficulty).map((l) => l.id));
  return raw.filter((id): id is string => typeof id === 'string' && validIds.has(id));
}

function savePlayedUnlimitedIds(difficulty: GameDifficulty, ids: string[]): void {
  safeSetJson(getPlayedUnlimitedStorageKey(difficulty), Array.from(new Set(ids)));
}

function pickRandomUnplayedList(
  difficulty: GameDifficulty,
  excludeListId: string | null,
  playedIds: string[]
): { list: Top10List; resetHistory: boolean } {
  const pool = getTop10ListsByDifficulty(difficulty);
  const playedSet = new Set(playedIds);
  const unplayed = pool.filter(
    (item) => !playedSet.has(item.id) && item.id !== excludeListId
  );

  if (unplayed.length > 0) {
    const picked = unplayed[Math.floor(Math.random() * unplayed.length)] ?? unplayed[0];
    return { list: picked, resetHistory: false };
  }

  const fallbackPool = pool.filter((item) => item.id !== excludeListId);
  const activePool = fallbackPool.length > 0 ? fallbackPool : pool;
  const picked = activePool[Math.floor(Math.random() * activePool.length)] ?? pool[0];
  return { list: picked, resetHistory: true };
}

function readPersistedDailyTop10(
  todayKey: string,
  expectedListId: string,
  difficulty: GameDifficulty
): PersistedDailyTop10State | null {
  const { maxHints } = getTop10DifficultyConfig(difficulty);
  const raw = safeGetJson<Partial<PersistedDailyTop10State> | null>(
    getDailyTop10StorageKey(difficulty),
    null
  );
  if (!raw || raw.dateKey !== todayKey || raw.listId !== expectedListId) {
    return null;
  }

  const guessedRanks = Array.isArray(raw.guessedRanks)
    ? Array.from(
        new Set(
          raw.guessedRanks.filter(
            (r): r is number =>
              typeof r === 'number' && Number.isInteger(r) && r >= 1 && r <= 10
          )
        )
      )
    : [];

  const hintedRanks = Array.isArray(raw.hintedRanks)
    ? Array.from(
        new Set(
          raw.hintedRanks.filter(
            (r): r is number =>
              typeof r === 'number' && Number.isInteger(r) && r >= 1 && r <= 10
          )
        )
      ).slice(0, maxHints)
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
 * Builds a global, spoiler-free autocomplete index combining every unique
 * legend across all TOP10_LISTS with GAMES_PLAYERS.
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
    prominence: number,
    extra?: { player?: GamePlayer; primaryClub?: string; position?: string }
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
      player: existing?.player ?? extra?.player,
      primaryClub: existing?.primaryClub ?? extra?.primaryClub,
      position: existing?.position ?? extra?.position,
    });
  };

  for (const player of GAMES_PLAYERS) {
    addCandidate(
      player.id,
      player.name,
      player.nationality.flag,
      player.aliases,
      `${player.nationality.namePl} · ${player.currentLeague}`,
      `${player.nationality.nameEn} · ${player.currentLeague}`,
      player.careerGoalsApprox +
        player.intlCapsApprox * 2 +
        player.trophies.length * 40,
      {
        player,
        primaryClub: player.primaryClub,
        position: player.position,
      }
    );
  }

  for (const list of TOP10_LISTS) {
    for (const entry of list.entries) {
      const norm = normalizePlayerQuery(entry.playerName);
      let matchedExistingKey: string | null = null;
      if (byNormName.has(norm)) {
        matchedExistingKey = norm;
      } else {
        const entryAliasNorms = entry.aliases
          .map(normalizePlayerQuery)
          .filter(Boolean);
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

function searchTop10Candidates(
  query: string,
  limit = 7
): AutocompleteCandidate[] {
  const normQuery = normalizePlayerQuery(query);
  if (!normQuery) return [];

  const collapsedQuery = collapseDoubleLetters(normQuery);
  const queryTokens = normQuery.split(' ').filter(Boolean);
  const catalog = getTop10SupplementalCatalog();

  const scoreMap = new Map<
    string,
    { candidate: AutocompleteCandidate; score: number }
  >();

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
      aliasesNorm: Array.from(
        new Set([norm, ...player.aliases.map(normalizePlayerQuery)])
      ),
      tokens: norm.split(' ').filter(Boolean),
      collapsedTokens: norm.split(' ').filter(Boolean).map(collapseDoubleLetters),
      prominence: 400,
      player,
      primaryClub: player.primaryClub,
      position: player.position,
    };
    scoreMap.set(candidate.normName, {
      candidate,
      score: 960 - idx * 14,
    });
  });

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

function matchCandidateToEntry(
  candidate: AutocompleteCandidate,
  entries: readonly Top10Entry[]
): Top10Entry | null {
  for (const entry of entries) {
    if (normalizePlayerQuery(entry.playerName) === candidate.normName) {
      return entry;
    }
  }
  for (const entry of entries) {
    const entryAliases = entry.aliases.map(normalizePlayerQuery);
    if (entryAliases.includes(candidate.normName)) {
      return entry;
    }
  }
  for (const entry of entries) {
    const entryNorm = normalizePlayerQuery(entry.playerName);
    if (candidate.aliasesNorm.includes(entryNorm)) {
      return entry;
    }
  }
  return null;
}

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

  const unrevealed = entries.filter((e) => !guessedRanks.has(e.rank));
  return checkPool(unrevealed) ?? checkPool(entries);
}

function buildTop10ShareText(params: {
  mode: Top10Mode;
  dateKey: string;
  difficulty: GameDifficulty;
  listTitle: string;
  guessedRanks: ReadonlySet<number>;
}): string {
  const squares = Array.from({ length: 10 }, (_, idx) =>
    params.guessedRanks.has(idx + 1) ? '🟩' : '⬜'
  ).join('');
  const score = params.guessedRanks.size;
  const diffDot =
    params.difficulty === 'easy'
      ? '🟢'
      : params.difficulty === 'hard'
        ? '🔴'
        : '🟡';
  const headerTag =
    params.mode === 'daily' ? formatDateDots(params.dateKey) : params.listTitle;
  return `🏆 VeloGoal Top 10 ${diffDot} (${headerTag}) — ${score}/10 | ${squares} | ${VELOGOAL_SHARE_URL}`;
}

export const Top10Game = memo(function Top10Game({
  lang,
  todayKey,
  difficulty: difficultyProp,
  onDifficultyChange,
  onNotify,
  onStatsUpdated,
}: LazyGameComponentProps) {
  const [localDifficulty, setLocalDifficulty] = useState<GameDifficulty>(() =>
    readGameDifficulty()
  );
  const difficulty: GameDifficulty = difficultyProp ?? localDifficulty;

  const {
    maxLives,
    maxHints,
    showStatsBeforeReveal,
    showTextClueOnHint,
  } = getTop10DifficultyConfig(difficulty);

  const difficultyPool = useMemo(
    () => getTop10ListsByDifficulty(difficulty),
    [difficulty]
  );

  const dailyList = useMemo(
    () => pickDailyTop10List(todayKey, difficulty),
    [todayKey, difficulty]
  );

  const initialDaily = useMemo(
    () => readPersistedDailyTop10(todayKey, dailyList.id, difficulty),
    [todayKey, dailyList.id, difficulty]
  );

  const [mode, setMode] = useState<Top10Mode>('daily');
  const [playedUnlimitedIds, setPlayedUnlimitedIds] = useState<string[]>(() =>
    readPlayedUnlimitedIds(difficulty)
  );
  const [unlimitedList, setUnlimitedList] = useState<Top10List>(() => {
    const initialPlayed = readPlayedUnlimitedIds(difficulty);
    return pickRandomUnplayedList(difficulty, dailyList.id, initialPlayed).list;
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
  const [gaveUp, setGaveUp] = useState<boolean>(
    () => initialDaily?.gaveUp ?? false
  );
  const [recordedCompletion, setRecordedCompletion] = useState<boolean>(
    () => initialDaily?.recordedCompletion ?? false
  );
  const [lastHitRank, setLastHitRank] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<GuessFeedbackBanner | null>(null);
  const [wrongSearchFlash, setWrongSearchFlash] = useState<boolean>(false);
  const [query, setQuery] = useState<string>('');

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const rowRefs = useRef<Record<number, HTMLLIElement | null>>({});

  // Roll over daily/unlimited state cleanly if Europe/Warsaw date or difficulty changes while mounted
  const activeStateKey = `${todayKey}:${difficulty}`;
  const [loadedStateKey, setLoadedStateKey] = useState<string>(activeStateKey);
  useEffect(() => {
    if (loadedStateKey !== activeStateKey) {
      setLastHitRank(null);
      setFeedback(null);
      setQuery('');
      setWrongSearchFlash(false);
      const nextPlayed = readPlayedUnlimitedIds(difficulty);
      setPlayedUnlimitedIds(nextPlayed);

      if (mode === 'daily') {
        const nextList = pickDailyTop10List(todayKey, difficulty);
        const saved = readPersistedDailyTop10(todayKey, nextList.id, difficulty);
        setGuessedRanks(saved?.guessedRanks ?? []);
        setHintedRanks(saved?.hintedRanks ?? []);
        setWrongGuesses(saved?.wrongGuesses ?? []);
        setCasualMode(saved?.casualMode ?? false);
        setGaveUp(saved?.gaveUp ?? false);
        setRecordedCompletion(saved?.recordedCompletion ?? false);
      } else {
        const { list } = pickRandomUnplayedList(
          difficulty,
          dailyList.id,
          nextPlayed
        );
        setUnlimitedList(list);
        setGuessedRanks([]);
        setHintedRanks([]);
        setWrongGuesses([]);
        setGaveUp(false);
        setRecordedCompletion(false);
      }
      setLoadedStateKey(activeStateKey);
    }
  }, [loadedStateKey, activeStateKey, todayKey, difficulty, dailyList.id, mode]);

  useEffect(() => {
    if (!wrongSearchFlash) return;
    const t = window.setTimeout(() => setWrongSearchFlash(false), 380);
    return () => window.clearTimeout(t);
  }, [wrongSearchFlash]);

  const guessedRankSet = useMemo(() => new Set(guessedRanks), [guessedRanks]);
  const hintedRankSet = useMemo(() => new Set(hintedRanks), [hintedRanks]);
  const wrongKeySet = useMemo(
    () => new Set(wrongGuesses.map((w) => w.key)),
    [wrongGuesses]
  );

  const guessedCount = guessedRanks.length;
  const livesLeft = Math.max(0, maxLives - wrongGuesses.length);
  const hintsLeft = Math.max(0, maxHints - hintedRanks.length);
  const isWon = guessedCount >= activeList.entries.length;
  const isLost = !isWon && (gaveUp || (!casualMode && livesLeft === 0));
  const isGameOver = isWon || isLost;

  // Dismiss mobile virtual keyboard smoothly when the round ends
  useEffect(() => {
    if (isGameOver) {
      searchInputRef.current?.blur();
    }
  }, [isGameOver]);

  // Persist Daily progress & record completion in gamesEngine on finish
  useEffect(() => {
    if (mode !== 'daily' || loadedStateKey !== activeStateKey) return;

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

    safeSetJson(getDailyTop10StorageKey(difficulty), {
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
    loadedStateKey,
    activeStateKey,
    todayKey,
    difficulty,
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

  // Track completed unlimited lists per difficulty so next random pick prioritizes unplayed ones
  useEffect(() => {
    if (mode !== 'unlimited' || !isGameOver) return;
    setPlayedUnlimitedIds((prev) => {
      if (prev.includes(unlimitedList.id)) return prev;
      const updated = [...prev, unlimitedList.id];
      savePlayedUnlimitedIds(difficulty, updated);
      return updated;
    });
  }, [mode, isGameOver, unlimitedList.id, difficulty]);

  const suggestions = useMemo(
    () => (query.trim().length > 0 ? searchTop10Candidates(query, 7) : []),
    [query]
  );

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

  const customSearchItems = useMemo<CustomPlayerSearchItem[]>(
    () =>
      suggestions.map((candidate, idx) => {
        const status = getCandidateStatus(candidate);
        return {
          id: candidate.id,
          name: candidate.displayName,
          player: candidate.player,
          position: difficulty === 'easy' ? candidate.position : undefined,
          disabled: status !== 'available',
          badgeLabel:
            status === 'guessed'
              ? lang === 'pl'
                ? 'Odkryty'
                : 'Found'
              : status === 'wrong'
                ? lang === 'pl'
                  ? 'Pudło'
                  : 'Missed'
                : undefined,
          badgeTone:
            status === 'guessed'
              ? 'success'
              : status === 'wrong'
                ? 'danger'
                : 'accent',
          testId: `top10-option-${idx}`,
        };
      }),
    [suggestions, getCandidateStatus, lang, difficulty]
  );

  const handleDifficultySelect = useCallback(
    (next: GameDifficulty) => {
      if (next === difficulty) return;
      writeGameDifficulty(next);
      setLocalDifficulty(next);
      onDifficultyChange?.(next);
    },
    [difficulty, onDifficultyChange]
  );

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
            ? `✓ Trafienie! ${entry.rank}. ${entry.playerName} (${entry.statLabel})`
            : `✓ Hit! ${entry.rank}. ${entry.playerName} (${entry.statLabel})`,
      });
      setQuery('');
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
        return;
      }

      triggerHaptic(20);
      setWrongSearchFlash(true);
      setWrongGuesses((prev) =>
        prev.some((w) => w.key === key)
          ? prev
          : [...prev, { key, name: displayName, flag }]
      );
      setFeedback({
        tone: 'miss',
        text:
          lang === 'pl'
            ? `✗ ${displayName} nie znajduje się na tej liście Top 10.`
            : `✗ ${displayName} is not in this Top 10 list.`,
      });
      setQuery('');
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

  const handleSubmitRaw = useCallback(
    (rawQuery: string, highlightedIndex: number, hasNavigated: boolean) => {
      if (isGameOver) return;
      const trimmed = rawQuery.trim();
      if (!trimmed) return;

      if (hasNavigated && suggestions[highlightedIndex]) {
        handleSelectCandidate(suggestions[highlightedIndex]);
        return;
      }

      const directMatch = matchRawQueryToEntry(
        trimmed,
        activeList.entries,
        guessedRankSet
      );
      if (directMatch) {
        applyHit(directMatch);
        return;
      }

      const picked =
        suggestions[highlightedIndex] ??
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
      suggestions,
      activeList.entries,
      guessedRankSet,
      handleSelectCandidate,
      applyHit,
      getCandidateStatus,
      lang,
    ]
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
    setHintedRanks((prev) =>
      prev.includes(targetEntry.rank) ? prev : [...prev, targetEntry.rank]
    );

    // Strictly uses getPlayerSurnameHint so Cristiano Ronaldo shows "R...", NEVER "C..."!
    const surnameHint = getPlayerSurnameHint(targetEntry.playerName);
    setFeedback({
      tone: 'hint',
      text: showTextClueOnHint
        ? lang === 'pl'
          ? `💡 Podpowiedź #${targetEntry.rank}: nazwisko «${surnameHint}» · ${targetEntry.hint}`
          : `💡 Hint #${targetEntry.rank}: surname «${surnameHint}» · ${targetEntry.hint}`
        : lang === 'pl'
          ? `💡 Podpowiedź #${targetEntry.rank}: nazwisko na literę «${surnameHint}»`
          : `💡 Hint #${targetEntry.rank}: surname starts with «${surnameHint}»`,
    });

    const rowEl = rowRefs.current[targetEntry.rank];
    if (rowEl && typeof rowEl.scrollIntoView === 'function') {
      rowEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [
    isGameOver,
    hintsLeft,
    activeList.entries,
    guessedRankSet,
    hintedRankSet,
    showTextClueOnHint,
    lang,
    onNotify,
  ]);

  const handleGiveUp = useCallback(() => {
    if (isGameOver) return;
    triggerHaptic(18);
    setGaveUp(true);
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
    if (casualMode && wrongGuesses.length >= maxLives) {
      const missesWordPl = maxLives >= 2 && maxLives <= 4 ? 'pomyłki' : 'pomyłek';
      onNotify?.(
        lang === 'pl'
          ? `Masz już ${maxLives}+ ${missesWordPl} w tej rundzie — dokończ ją w trybie Treningu.`
          : `You already have ${maxLives}+ misses this round — finish it in Casual mode.`,
        'gold'
      );
      return;
    }
    triggerHaptic(10);
    setCasualMode((prev) => !prev);
  }, [isGameOver, casualMode, wrongGuesses.length, maxLives, lang, onNotify]);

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
      difficulty,
      activeList.id,
      updatedPlayed
    );
    const nextHistory = resetHistory ? [] : updatedPlayed;
    savePlayedUnlimitedIds(difficulty, nextHistory);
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
  }, [mode, playedUnlimitedIds, unlimitedList.id, activeList.id, difficulty]);

  const handleSwitchMode = useCallback(
    (nextMode: Top10Mode) => {
      if (nextMode === 'daily') {
        if (mode === 'daily') return;
        triggerHaptic(10);
        setQuery('');
        setLastHitRank(null);
        setFeedback(null);
        const saved = readPersistedDailyTop10(todayKey, dailyList.id, difficulty);
        setMode('daily');
        setGuessedRanks(saved?.guessedRanks ?? []);
        setHintedRanks(saved?.hintedRanks ?? []);
        setWrongGuesses(saved?.wrongGuesses ?? []);
        setCasualMode(saved?.casualMode ?? false);
        setGaveUp(saved?.gaveUp ?? false);
        setRecordedCompletion(saved?.recordedCompletion ?? false);
      } else {
        handleNextUnlimitedList();
      }
    },
    [mode, todayKey, dailyList.id, difficulty, handleNextUnlimitedList]
  );

  const handleShare = useCallback(async () => {
    const shareText = buildTop10ShareText({
      mode,
      dateKey: todayKey,
      difficulty,
      listTitle: lang === 'pl' ? activeList.titlePl : activeList.titleEn,
      guessedRanks: guessedRankSet,
    });
    await shareGameResult(shareText, onNotify, lang);
  }, [
    mode,
    todayKey,
    difficulty,
    activeList.titlePl,
    activeList.titleEn,
    guessedRankSet,
    onNotify,
    lang,
  ]);

  const progressPct = Math.round(
    (guessedCount / activeList.entries.length) * 100
  );
  const bannerTitle = (
    lang === 'pl' ? activeList.titlePl : activeList.titleEn
  ).toLocaleUpperCase('pl-PL');

  const shareSquares = useMemo(
    () =>
      Array.from({ length: activeList.entries.length }, (_, i) =>
        guessedRankSet.has(i + 1) ? '🟩' : '⬜'
      ).join(''),
    [activeList.entries.length, guessedRankSet]
  );

  return (
    <GameArena testId="top10-game">
      <ConfettiBurst active={isWon} />

      {/* 1. CLEAN CENTERED FUTBOL11 HEADER */}
      <header className="max-w-[640px] mx-auto text-center space-y-3">
        <div className="space-y-1">
          <h1 className="font-display font-black text-2xl sm:text-3xl tracking-tight uppercase text-slate-900 dark:text-white leading-none">
            VELOGOAL TOP 10
          </h1>
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            {mode === 'daily'
              ? `${lang === 'pl' ? 'Wyzwanie dnia' : 'Daily challenge'} · ${formatDateDots(todayKey)}`
              : lang === 'pl'
                ? `Tryb losowy · ${difficultyPool.length} list na tym poziomie (${TOP10_LISTS.length} łącznie)`
                : `Random mode · ${difficultyPool.length} curated lists at this tier (${TOP10_LISTS.length} total)`}
          </p>
        </div>

        {/* Mode Pills (📅 Dzień / ♾️ Losuj) + 3-Tier Difficulty Pills */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          <div
            role="group"
            aria-label={lang === 'pl' ? 'Tryb gry Top 10' : 'Top 10 game mode'}
            className="inline-flex items-center gap-0.5 p-1 rounded-2xl bg-black/[0.05] dark:bg-[#0B1224]/90 border border-black/[0.08] dark:border-white/[0.12] shadow-inner"
          >
            <button
              type="button"
              data-testid="top10-mode-daily"
              onClick={() => handleSwitchMode('daily')}
              aria-pressed={mode === 'daily'}
              className={`inline-flex items-center gap-1 px-3 py-1 rounded-xl text-[11px] sm:text-xs font-extrabold min-h-[30px] transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-cyan-400 ${
                mode === 'daily'
                  ? 'bg-cyan-400 text-slate-950 shadow-[0_6px_16px_-6px_rgba(34,211,238,0.85)]'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <span aria-hidden="true">📅</span>
              <span>{lang === 'pl' ? 'Dzień' : 'Daily'}</span>
            </button>

            <button
              type="button"
              data-testid="top10-mode-unlimited"
              onClick={() => handleSwitchMode('unlimited')}
              aria-pressed={mode === 'unlimited'}
              className={`inline-flex items-center gap-1 px-3 py-1 rounded-xl text-[11px] sm:text-xs font-extrabold min-h-[30px] transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-cyan-400 ${
                mode === 'unlimited'
                  ? 'bg-cyan-400 text-slate-950 shadow-[0_6px_16px_-6px_rgba(34,211,238,0.85)]'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <span aria-hidden="true">♾️</span>
              <span>{lang === 'pl' ? 'Losuj' : 'Random'}</span>
            </button>
          </div>

          <DifficultySelector
            value={difficulty}
            onChange={handleDifficultySelect}
            lang={lang}
            compact
          />
        </div>

        {/* UPPERCASE CATEGORY BANNER FLANKED BY CRISP CYAN HORIZONTAL LINES */}
        <div className="pt-1 space-y-1.5">
          <div className="flex items-center gap-2.5 sm:gap-4">
            <span
              aria-hidden="true"
              className="h-[2px] flex-1 rounded-full bg-gradient-to-r from-transparent via-cyan-400/65 to-cyan-400"
            />
            <h2
              data-testid="top10-list-title"
              className="font-display font-black text-xs sm:text-sm md:text-base uppercase tracking-wider text-slate-900 dark:text-cyan-300 leading-snug max-w-[82%] sm:max-w-[76%]"
            >
              {bannerTitle}
            </h2>
            <span
              aria-hidden="true"
              className="h-[2px] flex-1 rounded-full bg-gradient-to-l from-transparent via-cyan-400/65 to-cyan-400"
            />
          </div>
          <p className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
            {lang === 'pl' ? activeList.subtitlePl : activeList.subtitleEn}
          </p>
        </div>

        {/* Compact HUD: Score / Lives / Casual Mode / Shuffle */}
        <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
          <span
            data-testid="top10-score-pill"
            className="inline-flex items-center px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-700 dark:text-emerald-300 font-mono-num text-xs font-extrabold"
          >
            {guessedCount}/10
          </span>

          <div
            data-testid="top10-lives-pill"
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-bold ${
              casualMode
                ? 'bg-cyan-500/14 border-cyan-400/40 text-cyan-700 dark:text-cyan-300'
                : livesLeft === 1
                  ? 'bg-rose-500/15 border-rose-400/45 text-rose-700 dark:text-rose-300'
                  : 'bg-slate-900/[0.05] dark:bg-white/[0.06] border-slate-300/70 dark:border-white/[0.12] text-slate-800 dark:text-slate-100'
            }`}
            aria-label={
              casualMode
                ? lang === 'pl'
                  ? 'Tryb treningowy bez limitu błędów'
                  : 'Casual practice mode with unlimited guesses'
                : lang === 'pl'
                  ? `Pozostałe życia: ${livesLeft} z ${maxLives}`
                  : `Lives remaining: ${livesLeft} of ${maxLives}`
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
                <span className="inline-flex items-center gap-0.5" aria-hidden="true">
                  {Array.from({ length: maxLives }, (_, idx) => {
                    const alive = idx < livesLeft;
                    return (
                      <Heart
                        key={idx}
                        className={`w-3.5 h-3.5 transition-all ${
                          alive
                            ? 'text-rose-500 fill-rose-500 scale-100'
                            : 'text-slate-400/40 dark:text-white/15 scale-90'
                        }`}
                      />
                    );
                  })}
                </span>
                <span className="font-mono-num text-[11px] opacity-80">
                  {livesLeft}/{maxLives}
                </span>
              </>
            )}
          </div>

          {!isGameOver && (
            <button
              type="button"
              data-testid="top10-casual-toggle"
              onClick={handleToggleCasualMode}
              aria-pressed={casualMode}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-bold transition-all active:scale-[0.97] cursor-pointer ${
                casualMode
                  ? 'bg-cyan-500/18 border-cyan-400/45 text-cyan-800 dark:text-cyan-200'
                  : 'bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.05] dark:hover:bg-white/[0.10] border-black/[0.07] dark:border-white/[0.12] text-slate-600 dark:text-slate-300'
              }`}
            >
              <Shield className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>
                {casualMode
                  ? lang === 'pl'
                    ? 'Trening: WŁ'
                    : 'Casual: ON'
                  : lang === 'pl'
                    ? 'Trening (∞)'
                    : 'Casual (∞)'}
              </span>
            </button>
          )}

          {mode === 'unlimited' && !isGameOver && (
            <button
              type="button"
              data-testid="top10-shuffle-btn"
              onClick={handleNextUnlimitedList}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.06] dark:hover:bg-white/[0.12] border border-black/[0.07] dark:border-white/[0.12] text-[11px] font-bold text-slate-700 dark:text-slate-200 transition-all active:scale-[0.97] cursor-pointer"
            >
              <Shuffle className="w-3 h-3 text-cyan-400" aria-hidden="true" />
              <span>{lang === 'pl' ? 'Inna lista' : 'New list'}</span>
            </button>
          )}
        </div>

        {/* Slim Emerald Progress Bar */}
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
            className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-emerald-400 transition-[width] duration-400 ease-out"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </header>

      {/* 2. BRIGHT WHITE SEARCH BAR + 💡 PODPOWIEDŹ (R...) + PODDAJ SIĘ */}
      {!isGameOver && (
        <section className="max-w-[640px] mx-auto space-y-2 relative z-20">
          <div className="flex flex-col sm:flex-row sm:items-stretch gap-2">
            <div className="flex-1 min-w-0">
              <PlayerSearchInput
                lang={lang}
                value={query}
                onValueChange={setQuery}
                customItems={customSearchItems}
                onSelectCustomItem={(item) => {
                  const found = suggestions.find((c) => c.id === item.id);
                  if (found) handleSelectCandidate(found);
                }}
                onSubmitRaw={handleSubmitRaw}
                inputRef={searchInputRef}
                inputName="top10-player-search"
                inputTestId="top10-search-input"
                accent="blue"
                dropdownMode="popover"
                floatingDropdown
                hideSpoilers
                invalid={wrongSearchFlash}
                showPositionHint={difficulty === 'easy'}
                labelSrOnly
                label={
                  lang === 'pl'
                    ? 'Szukaj piłkarza z listy Top 10'
                    : 'Search footballer from Top 10 list'
                }
                placeholder={
                  lang === 'pl' ? 'Szukaj piłkarza...' : 'Search footballer...'
                }
              />
            </div>

            <div className="flex items-stretch gap-2 shrink-0">
              <button
                type="button"
                data-testid="top10-hint-btn"
                onClick={handleUseHint}
                disabled={hintsLeft <= 0}
                className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 min-h-[46px] sm:min-h-[50px] px-3.5 sm:px-4 rounded-xl border text-xs sm:text-sm font-black whitespace-nowrap transition-all active:scale-[0.97] ${
                  hintsLeft > 0
                    ? 'bg-amber-400 hover:bg-amber-300 border-amber-300 text-slate-950 shadow-[0_8px_22px_-8px_rgba(251,191,36,0.85)] cursor-pointer'
                    : 'bg-slate-200/70 dark:bg-white/[0.05] border-slate-300/60 dark:border-white/[0.09] text-slate-400 dark:text-slate-500 opacity-65 cursor-not-allowed'
                }`}
              >
                <span aria-hidden="true">💡</span>
                <span>
                  {lang === 'pl' ? 'Podpowiedź' : 'Hint'} ({hintsLeft})
                </span>
              </button>

              <button
                type="button"
                data-testid="top10-give-up-btn"
                onClick={handleGiveUp}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 min-h-[46px] sm:min-h-[50px] px-3.5 sm:px-4 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-950/90 dark:hover:bg-slate-900 border border-slate-700/80 dark:border-white/15 text-white text-xs sm:text-sm font-extrabold whitespace-nowrap shadow-lg transition-all active:scale-[0.97] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400"
              >
                <Flag
                  className="w-3.5 h-3.5 text-rose-400 shrink-0"
                  aria-hidden="true"
                />
                <span>{lang === 'pl' ? 'Poddaj się' : 'Give up'}</span>
              </button>
            </div>
          </div>

          {/* Crisp 1-Line Live Feedback Banner */}
          <div
            role="status"
            aria-live="polite"
            data-testid="top10-feedback"
            className="min-h-[24px] flex items-center justify-center text-center px-2"
          >
            {feedback ? (
              <p
                className={`text-xs sm:text-[13px] font-extrabold leading-snug ${
                  feedback.tone === 'hit'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : feedback.tone === 'miss'
                      ? 'text-rose-600 dark:text-rose-400'
                      : feedback.tone === 'hint'
                        ? 'text-amber-700 dark:text-amber-300'
                        : 'text-cyan-700 dark:text-cyan-300'
                }`}
              >
                {feedback.text}
              </p>
            ) : (
              <p className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
                {difficulty === 'hard'
                  ? lang === 'pl'
                    ? 'Tryb Trudny: statystyki ukryte aż do odgadnięcia · Podpowiedź odkrywa 1. literę nazwiska'
                    : 'Hard mode: stats hidden until guessed · Hint reveals surname initial'
                  : lang === 'pl'
                    ? 'Wpisz dowolnego piłkarza z listy — „Podpowiedź” odkrywa pierwszą literę nazwiska (np. R...)'
                    : 'Type any player on the list — “Hint” reveals the surname initial (e.g. R...)'}
              </p>
            )}
          </div>
        </section>
      )}

      {/* End-of-Game Summary & 1-Click Viral Share Bar */}
      {isGameOver && (
        <div className="max-w-[640px] mx-auto">
          <ShareResultBar
            lang={lang}
            testId="top10-summary-card"
            shareTestId="top10-share-btn"
            playAgainTestId="top10-next-unlimited-btn"
            isVictory={isWon}
            badgeLabel={
              isWon
                ? lang === 'pl'
                  ? 'Komplet 10/10!'
                  : 'Perfect 10/10!'
                : lang === 'pl'
                  ? 'Koniec rundy'
                  : 'Round complete'
            }
            headline={
              lang === 'pl'
                ? `Wynik: ${guessedCount}/10`
                : `Score: ${guessedCount}/10`
            }
            subtitle={`${shareSquares} · ${
              isWon
                ? lang === 'pl'
                  ? 'Bezbłędna wiedza piłkarska!'
                  : 'Flawless football knowledge!'
                : lang === 'pl'
                  ? 'Brakujące pozycje odkryto poniżej na bursztynowo.'
                  : 'Missed slots are revealed in amber below.'
            }`}
            onShare={handleShare}
            onPlayAgain={handleNextUnlimitedList}
            playAgainLabel={
              lang === 'pl' ? 'Losuj kolejny ranking' : 'Next random ranking'
            }
          />
        </div>
      )}

      {/* 3. 10 CLEAN, WIDE DARK-NAVY HORIZONTAL BARS (1. to 10.) */}
      <section className="max-w-[640px] mx-auto">
        <ol
          role="list"
          data-testid="top10-rows-list"
          className="space-y-2"
        >
          {activeList.entries.map((entry) => {
            const isGuessed = guessedRankSet.has(entry.rank);
            const isMissedReveal = isGameOver && !isGuessed;
            const isHinted =
              !isGuessed && !isMissedReveal && hintedRankSet.has(entry.rank);
            const isJustRevealed = lastHitRank === entry.rank && isGuessed;

            const rowState: 'guessed' | 'missed' | 'hinted' | 'hidden' =
              isGuessed
                ? 'guessed'
                : isMissedReveal
                  ? 'missed'
                  : isHinted
                    ? 'hinted'
                    : 'hidden';

            const showStatValue =
              isGuessed || isMissedReveal || showStatsBeforeReveal;

            const matchedPlayer =
              GAME_PLAYER_BY_NORM_NAME.get(
                normalizePlayerQuery(entry.playerName)
              ) ?? { name: entry.playerName };

            const surnameHint = getPlayerSurnameHint(entry.playerName);

            const rowSurfaceClass =
              rowState === 'guessed'
                ? 'bg-emerald-500/14 dark:bg-emerald-500/[0.17] border-emerald-500/55 dark:border-emerald-400/60 shadow-[0_8px_24px_-14px_rgba(52,211,153,0.75)]'
                : rowState === 'missed'
                  ? 'bg-amber-500/10 dark:bg-amber-500/[0.12] border-amber-400/45'
                  : rowState === 'hinted'
                    ? 'bg-amber-500/[0.08] dark:bg-[#132244]/95 border-amber-400/50'
                    : 'bg-white/92 dark:bg-[#0D1A36]/95 border-slate-200 dark:border-cyan-400/20';

            const rankTextClass =
              rowState === 'guessed'
                ? 'text-emerald-700 dark:text-emerald-300'
                : rowState === 'missed'
                  ? 'text-amber-700 dark:text-amber-300'
                  : entry.rank === 1
                    ? 'text-amber-600 dark:text-amber-300'
                    : entry.rank === 2
                      ? 'text-slate-600 dark:text-slate-200'
                      : entry.rank === 3
                        ? 'text-amber-700 dark:text-amber-400/90'
                        : 'text-slate-500 dark:text-cyan-300/80';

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
                transition={{ duration: 0.3, ease: 'easeOut' }}
                data-testid={`top10-row-${entry.rank}`}
                data-state={rowState}
                className={`rounded-xl sm:rounded-2xl border px-3 py-2.5 sm:px-4 sm:py-3 transition-colors ${rowSurfaceClass}`}
              >
                <div className="flex items-center justify-between gap-2.5 sm:gap-3.5">
                  {/* Left: Crisp Rank (`1.`) + Sharp Rectangular Flag + Avatar/Name/Surname Hint */}
                  <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                    <span
                      className={`w-7 sm:w-8 text-right font-mono-num font-black text-sm sm:text-base tabular-nums shrink-0 ${rankTextClass}`}
                    >
                      {entry.rank}.
                    </span>

                    {/* Sharp Rectangular National Flag */}
                    <NationBadge
                      nationality={entry.nationalityFlag}
                      variant="rect"
                      size="sm"
                      lang={lang}
                    />

                    {/* Mini PlayerAvatar on revealed rows */}
                    {(isGuessed || isMissedReveal) && (
                      <PlayerAvatar
                        player={matchedPlayer}
                        size="xs"
                        className="shrink-0"
                      />
                    )}

                    <div className="min-w-0 flex-1">
                      {isGuessed ? (
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Check
                            className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0"
                            strokeWidth={2.8}
                            aria-hidden="true"
                          />
                          <p className="font-display font-extrabold text-sm sm:text-[15px] text-slate-900 dark:text-white truncate">
                            {entry.playerName}
                          </p>
                        </div>
                      ) : isMissedReveal ? (
                        <p className="font-display font-extrabold text-sm sm:text-[15px] text-amber-800 dark:text-amber-200 truncate">
                          {entry.playerName}
                        </p>
                      ) : isHinted ? (
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
                          <span
                            data-testid={`top10-surname-hint-${entry.rank}`}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-400/20 border border-amber-400/50 font-mono-num font-black text-xs sm:text-sm tracking-wide text-amber-800 dark:text-amber-300 shrink-0"
                          >
                            <Lightbulb className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span>{surnameHint}</span>
                          </span>
                          {showTextClueOnHint && (
                            <span className="text-[11px] sm:text-xs font-medium text-amber-900/85 dark:text-amber-100/80 truncate">
                              {entry.hint}
                            </span>
                          )}
                        </div>
                      ) : (
                        <div
                          aria-label={
                            lang === 'pl'
                              ? `Pozycja ${entry.rank} ukryta`
                              : `Rank ${entry.rank} hidden`
                          }
                          className="h-2.5 w-24 sm:w-36 rounded-full bg-slate-200/80 dark:bg-white/[0.08]"
                        />
                      )}
                    </div>
                  </div>

                  {/* Right: Stat Pill (Visible on Easy/Medium; Hidden on Hard until guessed/revealed!) */}
                  {showStatValue ? (
                    <span
                      data-testid={`top10-stat-${entry.rank}`}
                      className={`px-2.5 sm:px-3 py-1 rounded-lg border font-mono-num text-[11px] sm:text-xs font-extrabold whitespace-nowrap shrink-0 ${
                        rowState === 'guessed'
                          ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-800 dark:text-emerald-200'
                          : rowState === 'missed'
                            ? 'bg-amber-500/18 border-amber-400/45 text-amber-800 dark:text-amber-200'
                            : 'bg-slate-100 dark:bg-[#091227] border-slate-300/80 dark:border-cyan-400/25 text-slate-800 dark:text-cyan-200'
                      }`}
                    >
                      {entry.statLabel}
                    </span>
                  ) : (
                    <span
                      data-testid={`top10-stat-hidden-${entry.rank}`}
                      aria-label={
                        lang === 'pl'
                          ? 'Statystyka ukryta w trybie trudnym'
                          : 'Stat hidden in hard mode'
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-[#091227] border border-slate-300/70 dark:border-white/[0.10] text-slate-400 dark:text-slate-500 font-mono-num text-[11px] font-bold whitespace-nowrap shrink-0 select-none"
                    >
                      <Lock className="w-3 h-3" aria-hidden="true" />
                      <span>•••</span>
                    </span>
                  )}
                </div>
              </motion.li>
            );
          })}
        </ol>
      </section>

      {/* Missed Guesses Strip */}
      {wrongGuesses.length > 0 && (
        <section
          data-testid="top10-wrong-guesses"
          className="max-w-[640px] mx-auto rounded-2xl p-3 sm:p-3.5 bg-white/80 dark:bg-[#0B152C]/85 border border-slate-200 dark:border-white/[0.08] space-y-2"
        >
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {lang === 'pl'
              ? `Nietrafione typy (${wrongGuesses.length})`
              : `Missed guesses (${wrongGuesses.length})`}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {wrongGuesses.map((item) => (
              <span
                key={item.key}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-500/12 border border-rose-400/30 text-rose-700 dark:text-rose-300 text-xs font-bold"
              >
                <X className="w-3 h-3 shrink-0" strokeWidth={2.6} aria-hidden="true" />
                <span>{item.name}</span>
              </span>
            ))}
          </div>
        </section>
      )}
    </GameArena>
  );
});

export default Top10Game;
