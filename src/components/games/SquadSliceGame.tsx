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
  Crosshair,
  Flag,
  Heart,
  Infinity as InfinityIcon,
  Lightbulb,
  RotateCcw,
  Search,
  Share2,
  Shield,
  Shuffle,
  Sparkles,
  Trophy,
  Users,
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
  FAMOUS_SQUADS,
  type FamousSquad,
  type SquadPlayerSlot,
} from '../../data/gamesExtendedData';
import {
  recordGameCompletion,
  seededRandom,
  shareGameResult,
  VELOGOAL_SHARE_URL,
} from '../../utils/gamesEngine';
import { safeGetJson, safeSetJson } from '../../utils/safeStorage';
import { triggerHaptic } from '../../utils/haptics';
import type { LazyGameComponentProps } from './Top10Game';

type SquadSliceMode = 'daily' | 'random';

interface WrongGuessRecord {
  key: string;
  name: string;
  flag: string;
}

interface PersistedDailySquadSliceState {
  dateKey: string;
  squadId: string;
  guessedIndices: number[];
  hintedIndices: number[];
  wrongGuesses: WrongGuessRecord[];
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

interface FeedbackBanner {
  tone: 'hit' | 'miss' | 'info' | 'hint';
  text: string;
}

const MAX_LIVES = 5;
const MAX_HINTS = 2;
const DAILY_SQUADSLICE_STORAGE_KEY = 'vg_games_squadslice_daily_v1';
const PLAYED_RANDOM_STORAGE_KEY = 'vg_games_squadslice_played_v1';

const SURNAME_PARTICLES = new Set([
  'de',
  'di',
  'da',
  'do',
  'del',
  'dos',
  'van',
  'von',
  'le',
  'la',
  'el',
  'mac',
  'mc',
  'ter',
  'san',
]);

const KNOWN_FIRST_NAME_OVERRIDES: Record<string, string> = {
  'nacho fernandez': 'Nacho',
  'alisson becker': 'Alisson',
  'thiago alcantara': 'Thiago',
  'emerson palmieri': 'Emerson',
  'vinicius junior': 'Vinícius Jr.',
  'julio cesar': 'Júlio César',
};

const POSITION_LABELS: Record<string, { pl: string; en: string }> = {
  GK: { pl: 'Bramkarz', en: 'Goalkeeper' },
  RB: { pl: 'Prawy obrońca', en: 'Right Back' },
  RWB: { pl: 'Prawy wahadłowy', en: 'Right Wing-Back' },
  CB: { pl: 'Środkowy obrońca', en: 'Center Back' },
  LB: { pl: 'Lewy obrońca', en: 'Left Back' },
  LWB: { pl: 'Lewy wahadłowy', en: 'Left Wing-Back' },
  CDM: { pl: 'Defensywny pomocnik', en: 'Defensive Midfielder' },
  CM: { pl: 'Środkowy pomocnik', en: 'Central Midfielder' },
  CAM: { pl: 'Ofensywny pomocnik', en: 'Attacking Midfielder' },
  RM: { pl: 'Prawy pomocnik', en: 'Right Midfielder' },
  LM: { pl: 'Lewy pomocnik', en: 'Left Midfielder' },
  RW: { pl: 'Prawy skrzydłowy', en: 'Right Winger' },
  LW: { pl: 'Lewy skrzydłowy', en: 'Left Winger' },
  ST: { pl: 'Napastnik', en: 'Striker' },
};

function collapseDoubleLetters(str: string): string {
  return str.replace(/([a-z0-9])\1+/g, '$1');
}

function editDistanceBounded(a: string, b: string, maxDist: number): number {
  const al = a.length;
  const bl = b.length;
  if (Math.abs(al - bl) > maxDist) return maxDist + 1;
  if (a === b) return 0;

  let prev = new Array<number>(bl + 1);
  let curr = new Array<number>(bl + 1);
  for (let j = 0; j <= bl; j += 1) prev[j] = j;

  for (let i = 1; i <= al; i += 1) {
    curr[0] = i;
    let rowMin = curr[0];
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= bl; j += 1) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      const val = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }
  return prev[bl];
}

function formatDateDots(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length === 3) {
    return `${parts[2]}.${parts[1]}.${parts[0]}`;
  }
  return dateKey;
}

/**
 * Extracts a crisp, broadcast-ready surname for the pitch node pill.
 */
function getDisplaySurname(fullName: string): string {
  const trimmed = fullName.trim();
  const norm = normalizePlayerQuery(trimmed);
  if (KNOWN_FIRST_NAME_OVERRIDES[norm]) {
    return KNOWN_FIRST_NAME_OVERRIDES[norm];
  }

  const parts = trimmed.split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return trimmed;

  const last = parts[parts.length - 1];
  const penultimate = parts[parts.length - 2];
  const penNorm = normalizePlayerQuery(penultimate);

  if (SURNAME_PARTICLES.has(penNorm)) {
    return `${penultimate} ${last}`;
  }

  return last;
}

/**
 * Returns the first 2 letters of the displayed surname for the "Odkryj literę" slice hint.
 */
function getTwoLetterHintPrefix(fullName: string): string {
  const surname = getDisplaySurname(fullName);
  const chars = Array.from(surname.replace(/\s+/g, ''));
  return chars.slice(0, 2).join('');
}

function getMaskedTwoLetterHint(fullName: string): string {
  const prefix = getTwoLetterHintPrefix(fullName);
  return `${prefix}•••`;
}

function pickDailySquad(todayKey: string): FamousSquad {
  const rng = seededRandom(`${todayKey}:squadslice`);
  const index = Math.floor(rng() * FAMOUS_SQUADS.length);
  return FAMOUS_SQUADS[index] ?? FAMOUS_SQUADS[0];
}

function readPlayedRandomIds(): string[] {
  const raw = safeGetJson<unknown>(PLAYED_RANDOM_STORAGE_KEY, []);
  if (!Array.isArray(raw)) return [];
  const validIds = new Set(FAMOUS_SQUADS.map((s) => s.id));
  return raw.filter((id): id is string => typeof id === 'string' && validIds.has(id));
}

function savePlayedRandomIds(ids: string[]): void {
  safeSetJson(PLAYED_RANDOM_STORAGE_KEY, Array.from(new Set(ids)));
}

function pickRandomUnplayedSquad(
  excludeSquadId: string | null,
  playedIds: string[]
): { squad: FamousSquad; resetHistory: boolean } {
  const playedSet = new Set(playedIds);
  const unplayed = FAMOUS_SQUADS.filter(
    (item) => !playedSet.has(item.id) && item.id !== excludeSquadId
  );

  if (unplayed.length > 0) {
    const picked = unplayed[Math.floor(Math.random() * unplayed.length)] ?? unplayed[0];
    return { squad: picked, resetHistory: false };
  }

  const fallbackPool = FAMOUS_SQUADS.filter((item) => item.id !== excludeSquadId);
  const pool = fallbackPool.length > 0 ? fallbackPool : FAMOUS_SQUADS;
  const picked = pool[Math.floor(Math.random() * pool.length)] ?? FAMOUS_SQUADS[0];
  return { squad: picked, resetHistory: true };
}

function readPersistedDailySquadSlice(
  todayKey: string,
  expectedSquadId: string,
  slotCount: number
): PersistedDailySquadSliceState | null {
  const raw = safeGetJson<Partial<PersistedDailySquadSliceState> | null>(
    DAILY_SQUADSLICE_STORAGE_KEY,
    null
  );
  if (!raw || raw.dateKey !== todayKey || raw.squadId !== expectedSquadId) {
    return null;
  }

  const guessedIndices = Array.isArray(raw.guessedIndices)
    ? Array.from(
        new Set(
          raw.guessedIndices.filter(
            (idx): idx is number =>
              typeof idx === 'number' &&
              Number.isInteger(idx) &&
              idx >= 0 &&
              idx < slotCount
          )
        )
      )
    : [];

  const hintedIndices = Array.isArray(raw.hintedIndices)
    ? Array.from(
        new Set(
          raw.hintedIndices.filter(
            (idx): idx is number =>
              typeof idx === 'number' &&
              Number.isInteger(idx) &&
              idx >= 0 &&
              idx < slotCount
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
    squadId: expectedSquadId,
    guessedIndices,
    hintedIndices,
    wrongGuesses,
    gaveUp: Boolean(raw.gaveUp),
    recordedCompletion: Boolean(raw.recordedCompletion),
  };
}

let cachedSquadCatalog: AutocompleteCandidate[] | null = null;
let cachedExactGlobalNormMap: Map<string, AutocompleteCandidate> | null = null;

/**
 * Builds a global, non-spoiling autocomplete catalog merging GAMES_PLAYERS
 * with every unique starter across all 15 FAMOUS_SQUADS so every player is searchable.
 */
function getSquadSliceCatalog(): AutocompleteCandidate[] {
  if (cachedSquadCatalog) return cachedSquadCatalog;

  const byNormName = new Map<string, AutocompleteCandidate>();

  const addOrMerge = (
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
    const surnameNorm = normalizePlayerQuery(getDisplaySurname(displayName));
    const mergedAliases = Array.from(
      new Set(
        [
          ...(existing?.aliasesNorm ?? []),
          normName,
          surnameNorm,
          ...aliases.map(normalizePlayerQuery),
        ].filter(Boolean)
      )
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

  for (const player of GAMES_PLAYERS) {
    addOrMerge(
      player.id,
      player.name,
      player.nationality.flag,
      player.aliases,
      `${player.nationality.namePl} · ${player.currentLeague}`,
      `${player.nationality.nameEn} · ${player.currentLeague}`,
      player.careerGoalsApprox + player.intlCapsApprox * 2 + player.trophies.length * 40
    );
  }

  for (const squad of FAMOUS_SQUADS) {
    for (const slot of squad.players) {
      addOrMerge(
        `xi:${normalizePlayerQuery(slot.name).replace(/\s+/g, '_')}`,
        slot.name,
        slot.flag,
        slot.aliases,
        `${slot.position} · ${slot.clubAtTime}`,
        `${slot.position} · ${slot.clubAtTime}`,
        360
      );
    }
  }

  cachedSquadCatalog = Array.from(byNormName.values());
  cachedExactGlobalNormMap = new Map();
  for (const c of cachedSquadCatalog) {
    cachedExactGlobalNormMap.set(c.normName, c);
  }

  return cachedSquadCatalog;
}

function searchSquadCandidates(query: string, limit = 7): AutocompleteCandidate[] {
  const normQuery = normalizePlayerQuery(query);
  if (!normQuery) return [];

  const collapsedQuery = collapseDoubleLetters(normQuery);
  const queryTokens = normQuery.split(' ').filter(Boolean);
  const catalog = getSquadSliceCatalog();

  const scoreMap = new Map<string, { candidate: AutocompleteCandidate; score: number }>();

  const coreMatches: GamePlayer[] = searchPlayers(query, limit + 3);
  coreMatches.forEach((player, idx) => {
    const norm = normalizePlayerQuery(player.name);
    const existing = catalog.find((c) => c.normName === norm);
    const candidate: AutocompleteCandidate = existing ?? {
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

function getSlotMatchKeys(slot: SquadPlayerSlot): string[] {
  const fullNorm = normalizePlayerQuery(slot.name);
  const surnameNorm = normalizePlayerQuery(getDisplaySurname(slot.name));
  const lastWordNorm = normalizePlayerQuery(slot.name.trim().split(/\s+/).pop() ?? '');
  return Array.from(
    new Set(
      [
        fullNorm,
        surnameNorm,
        lastWordNorm.length >= 3 ? lastWordNorm : '',
        ...slot.aliases.map(normalizePlayerQuery),
      ].filter(Boolean)
    )
  );
}

/**
 * Matches a selected autocomplete candidate cleanly to a slot index in the active XI.
 * Prefers exact full-name match so players sharing a surname (e.g. Ferland vs Édouard Mendy)
 * never collide falsely.
 */
function matchCandidateToSlotIndex(
  candidate: AutocompleteCandidate,
  players: readonly SquadPlayerSlot[],
  guessedSet: ReadonlySet<number>,
  targetedSlotIndex: number | null
): number {
  const orderedIndices = Array.from({ length: players.length }, (_, i) => i).sort((a, b) => {
    if (a === targetedSlotIndex) return -1;
    if (b === targetedSlotIndex) return 1;
    const aUnguessed = !guessedSet.has(a) ? 0 : 1;
    const bUnguessed = !guessedSet.has(b) ? 0 : 1;
    return aUnguessed - bUnguessed;
  });

  // Pass 1: exact normalized full name match
  for (const idx of orderedIndices) {
    if (normalizePlayerQuery(players[idx].name) === candidate.normName) {
      return idx;
    }
  }

  // Pass 2: candidate full name is listed in slot aliases
  for (const idx of orderedIndices) {
    const slotAliases = players[idx].aliases.map(normalizePlayerQuery);
    if (slotAliases.includes(candidate.normName)) {
      return idx;
    }
  }

  // Pass 3: slot full name is listed in candidate aliases
  for (const idx of orderedIndices) {
    const slotNorm = normalizePlayerQuery(players[idx].name);
    if (candidate.aliasesNorm.includes(slotNorm)) {
      return idx;
    }
  }

  return -1;
}

/**
 * Diacritic-free fuzzy matcher for direct Enter submission on surname, alias, or full name.
 */
function matchRawQueryToSlotIndex(
  rawQuery: string,
  players: readonly SquadPlayerSlot[],
  guessedSet: ReadonlySet<number>,
  targetedSlotIndex: number | null
): number {
  const norm = normalizePlayerQuery(rawQuery);
  if (!norm || norm.length < 2) return -1;
  const collapsed = collapseDoubleLetters(norm);

  const orderedIndices = Array.from({ length: players.length }, (_, i) => i).sort((a, b) => {
    if (a === targetedSlotIndex && !guessedSet.has(a)) return -1;
    if (b === targetedSlotIndex && !guessedSet.has(b)) return 1;
    const aUnguessed = !guessedSet.has(a) ? 0 : 1;
    const bUnguessed = !guessedSet.has(b) ? 0 : 1;
    return aUnguessed - bUnguessed;
  });

  // Pass 1: exact match on full name, surname, or alias
  for (const idx of orderedIndices) {
    const keys = getSlotMatchKeys(players[idx]);
    if (keys.includes(norm)) return idx;
  }

  // Pass 2: collapsed double-letter match (e.g. "haland" -> "haaland", "mbape" -> "mbappe")
  if (collapsed.length >= 4) {
    for (const idx of orderedIndices) {
      const keys = getSlotMatchKeys(players[idx]);
      if (keys.some((k) => collapseDoubleLetters(k) === collapsed)) {
        return idx;
      }
    }
  }

  // Guard: if the query is an exact full-name match to a DIFFERENT known player outside this XI,
  // don't fuzzy-match it into a wrong slot!
  getSquadSliceCatalog();
  if (cachedExactGlobalNormMap?.has(norm)) {
    return -1;
  }

  // Pass 3: typo-tolerant bounded Levenshtein fuzzy match on unguessed slots
  const maxDist = norm.length >= 8 ? 2 : norm.length >= 5 ? 1 : 0;
  if (maxDist > 0) {
    let bestIdx = -1;
    let bestDist = maxDist + 1;

    for (const idx of orderedIndices) {
      if (guessedSet.has(idx)) continue;
      const keys = getSlotMatchKeys(players[idx]);
      for (const k of keys) {
        if (k.length < 4) continue;
        const dist = editDistanceBounded(norm, k, maxDist);
        if (dist < bestDist) {
          bestDist = dist;
          bestIdx = idx;
        }
      }
    }

    if (bestIdx !== -1) return bestIdx;
  }

  return -1;
}

function buildSquadSliceShareText(params: {
  squad: FamousSquad;
  guessedSet: ReadonlySet<number>;
  lang: Language;
}): string {
  const { squad, guessedSet, lang } = params;
  const total = squad.players.length;
  const guessedCount = guessedSet.size;
  const title = lang === 'pl' ? squad.matchTitlePl : squad.matchTitleEn;

  const tiles = squad.players
    .map((_, idx) => (guessedSet.has(idx) ? '🟩' : '🟨'))
    .join('');

  return `${title} (${squad.formation})\n${tiles}\n⚽ VeloGoal SquadSlice: ${guessedCount}/${total} | ${VELOGOAL_SHARE_URL}`;
}

export const SquadSliceGame = memo(function SquadSliceGame({
  lang,
  todayKey,
  onNotify,
  onStatsUpdated,
  onBack,
}: LazyGameComponentProps) {
  const inputId = useId();
  const listboxId = useId();
  const helperId = useId();

  const dailySquad = useMemo(() => pickDailySquad(todayKey), [todayKey]);

  const [mode, setMode] = useState<SquadSliceMode>('daily');
  const [playedRandomIds, setPlayedRandomIds] = useState<string[]>(() =>
    readPlayedRandomIds()
  );
  const [randomSquad, setRandomSquad] = useState<FamousSquad>(() => {
    const initial = pickRandomUnplayedSquad(dailySquad.id, readPlayedRandomIds());
    return initial.squad;
  });

  const activeSquad = mode === 'daily' ? dailySquad : randomSquad;
  const totalSlots = activeSquad.players.length;

  const initialDaily = useMemo(
    () => readPersistedDailySquadSlice(todayKey, dailySquad.id, dailySquad.players.length),
    [todayKey, dailySquad.id, dailySquad.players.length]
  );

  const [guessedIndices, setGuessedIndices] = useState<number[]>(
    () => initialDaily?.guessedIndices ?? []
  );
  const [hintedIndices, setHintedIndices] = useState<number[]>(
    () => initialDaily?.hintedIndices ?? []
  );
  const [wrongGuesses, setWrongGuesses] = useState<WrongGuessRecord[]>(
    () => initialDaily?.wrongGuesses ?? []
  );
  const [gaveUp, setGaveUp] = useState<boolean>(() => initialDaily?.gaveUp ?? false);
  const [recordedCompletion, setRecordedCompletion] = useState<boolean>(
    () => initialDaily?.recordedCompletion ?? false
  );

  const [targetedSlotIndex, setTargetedSlotIndex] = useState<number | null>(null);
  const [inspectedSlotIndex, setInspectedSlotIndex] = useState<number | null>(null);
  const [query, setQuery] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [highlightedIdx, setHighlightedIdx] = useState(0);
  const [hasNavigatedDropdown, setHasNavigatedDropdown] = useState(false);
  const [lastHitSlotIndex, setLastHitSlotIndex] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<FeedbackBanner | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const searchWrapperRef = useRef<HTMLDivElement | null>(null);
  const lastDailyKeyRef = useRef(todayKey);

  // Sync if midnight rolls over in Europe/Warsaw while tab stays open
  useEffect(() => {
    if (lastDailyKeyRef.current === todayKey) return;
    lastDailyKeyRef.current = todayKey;

    if (mode === 'daily') {
      const saved = readPersistedDailySquadSlice(
        todayKey,
        dailySquad.id,
        dailySquad.players.length
      );
      setGuessedIndices(saved?.guessedIndices ?? []);
      setHintedIndices(saved?.hintedIndices ?? []);
      setWrongGuesses(saved?.wrongGuesses ?? []);
      setGaveUp(saved?.gaveUp ?? false);
      setRecordedCompletion(saved?.recordedCompletion ?? false);
      setTargetedSlotIndex(null);
      setInspectedSlotIndex(null);
      setLastHitSlotIndex(null);
      setFeedback(null);
      setQuery('');
      setDropdownOpen(false);
    }
  }, [todayKey, mode, dailySquad.id, dailySquad.players.length]);

  const guessedSet = useMemo(() => new Set(guessedIndices), [guessedIndices]);
  const hintedSet = useMemo(() => new Set(hintedIndices), [hintedIndices]);
  const wrongKeySet = useMemo(() => new Set(wrongGuesses.map((w) => w.key)), [wrongGuesses]);

  const guessedCount = guessedSet.size;
  const livesLeft = Math.max(0, MAX_LIVES - wrongGuesses.length);
  const hintsLeft = Math.max(0, MAX_HINTS - hintedIndices.length);
  const isWon = guessedCount >= totalSlots;
  const isLost = !isWon && (livesLeft <= 0 || gaveUp);
  const isGameOver = isWon || isLost;

  // Close dropdown on outside click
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

  // Clear emerald pulse flag after animation completes
  useEffect(() => {
    if (lastHitSlotIndex === null) return;
    const timer = window.setTimeout(() => setLastHitSlotIndex(null), 900);
    return () => window.clearTimeout(timer);
  }, [lastHitSlotIndex]);

  // Persist Daily mode progress & record completion in gamesEngine.ts
  useEffect(() => {
    if (mode !== 'daily') return;

    let nextRecorded = recordedCompletion;
    if (isGameOver && !recordedCompletion) {
      recordGameCompletion('squad_slice', {
        won: isWon,
        score: guessedCount,
        maxScore: totalSlots,
        attempts: guessedCount + wrongGuesses.length,
      });
      nextRecorded = true;
      setRecordedCompletion(true);
      onStatsUpdated?.();
    }

    safeSetJson(DAILY_SQUADSLICE_STORAGE_KEY, {
      dateKey: todayKey,
      squadId: dailySquad.id,
      guessedIndices,
      hintedIndices,
      wrongGuesses,
      gaveUp,
      recordedCompletion: nextRecorded,
    } satisfies PersistedDailySquadSliceState);
  }, [
    mode,
    todayKey,
    dailySquad.id,
    guessedIndices,
    hintedIndices,
    wrongGuesses,
    gaveUp,
    isGameOver,
    isWon,
    guessedCount,
    totalSlots,
    recordedCompletion,
    onStatsUpdated,
  ]);

  // Track completed random squads so shuffle avoids immediate repeats
  useEffect(() => {
    if (mode !== 'random' || !isGameOver) return;
    setPlayedRandomIds((prev) => {
      if (prev.includes(randomSquad.id)) return prev;
      const next = [...prev, randomSquad.id];
      savePlayedRandomIds(next);
      return next;
    });
  }, [mode, isGameOver, randomSquad.id]);

  const suggestions = useMemo(() => {
    if (isGameOver || query.trim().length < 2) return [];
    return searchSquadCandidates(query, 7);
  }, [isGameOver, query]);

  useEffect(() => {
    setHighlightedIdx(0);
    setHasNavigatedDropdown(false);
  }, [query]);

  const getCandidateStatus = useCallback(
    (candidate: AutocompleteCandidate): 'available' | 'guessed' | 'wrong' => {
      const slotIdx = matchCandidateToSlotIndex(
        candidate,
        activeSquad.players,
        guessedSet,
        targetedSlotIndex
      );
      if (slotIdx !== -1 && guessedSet.has(slotIdx)) return 'guessed';
      if (wrongKeySet.has(candidate.normName)) return 'wrong';
      return 'available';
    },
    [activeSquad.players, guessedSet, targetedSlotIndex, wrongKeySet]
  );

  const registerHit = useCallback(
    (slotIdx: number) => {
      const slot = activeSquad.players[slotIdx];
      if (!slot) return;

      if (guessedSet.has(slotIdx)) {
        triggerHaptic(8);
        setFeedback({
          tone: 'info',
          text:
            lang === 'pl'
              ? `${slot.name} (${slot.position}) jest już na boisku!`
              : `${slot.name} (${slot.position}) is already on the pitch!`,
        });
        setQuery('');
        setDropdownOpen(false);
        return;
      }

      const nextCount = guessedSet.size + 1;
      const wonNow = nextCount >= totalSlots;
      triggerHaptic(wonNow ? 24 : 14);

      setGuessedIndices((prev) => (prev.includes(slotIdx) ? prev : [...prev, slotIdx]));
      setLastHitSlotIndex(slotIdx);
      setInspectedSlotIndex(slotIdx);

      if (targetedSlotIndex === slotIdx) {
        setTargetedSlotIndex(null);
      }

      setFeedback({
        tone: 'hit',
        text: wonNow
          ? lang === 'pl'
            ? `Komplet 11/11! ${slot.name} domyka historyczną jedenastkę!`
            : `Full 11/11! ${slot.name} completes the iconic Starting XI!`
          : lang === 'pl'
            ? `Trafiony! ${slot.name} wskoczył na pozycję ${slot.position} (${nextCount}/${totalSlots})`
            : `Snapped in! ${slot.name} locked at ${slot.position} (${nextCount}/${totalSlots})`,
      });
      setQuery('');
      setDropdownOpen(false);
    },
    [activeSquad.players, guessedSet, lang, targetedSlotIndex, totalSlots]
  );

  const registerMiss = useCallback(
    (displayName: string, flag: string, dedupKey: string) => {
      if (wrongKeySet.has(dedupKey)) {
        triggerHaptic(8);
        setFeedback({
          tone: 'info',
          text:
            lang === 'pl'
              ? `${displayName} był już sprawdzony — nie tracisz kolejnego życia.`
              : `${displayName} was already tried — no extra life lost.`,
        });
        setQuery('');
        setDropdownOpen(false);
        return;
      }

      const nextLives = Math.max(0, MAX_LIVES - (wrongGuesses.length + 1));
      triggerHaptic(nextLives === 0 ? 22 : 16);

      setWrongGuesses((prev) => [...prev, { key: dedupKey, name: displayName, flag }]);
      setFeedback({
        tone: 'miss',
        text:
          nextLives === 0
            ? lang === 'pl'
              ? `${displayName} nie grał w tym składzie. Koniec żyć — odsłaniamy brakujących graczy!`
              : `${displayName} wasn’t in this XI. Out of lives — revealing the remaining starters!`
            : lang === 'pl'
              ? `${displayName} nie wystąpił w tej jedenastce · Pozostało żyć: ${nextLives}/${MAX_LIVES}`
              : `${displayName} wasn’t in this Starting XI · Lives left: ${nextLives}/${MAX_LIVES}`,
      });
      setQuery('');
      setDropdownOpen(false);
    },
    [lang, wrongGuesses.length, wrongKeySet]
  );

  const handleSelectCandidate = useCallback(
    (candidate: AutocompleteCandidate) => {
      if (isGameOver) return;
      const matchedIdx = matchCandidateToSlotIndex(
        candidate,
        activeSquad.players,
        guessedSet,
        targetedSlotIndex
      );
      if (matchedIdx !== -1) {
        registerHit(matchedIdx);
      } else {
        registerMiss(candidate.displayName, candidate.flag, candidate.normName);
      }
      inputRef.current?.focus();
    },
    [
      isGameOver,
      activeSquad.players,
      guessedSet,
      targetedSlotIndex,
      registerHit,
      registerMiss,
    ]
  );

  const handleSubmitForm = useCallback(
    (e?: FormEvent) => {
      e?.preventDefault();
      if (isGameOver) return;
      const trimmed = query.trim();
      if (!trimmed) return;

      // If user explicitly navigated the dropdown with arrow keys, respect that selection
      if (dropdownOpen && hasNavigatedDropdown && suggestions[highlightedIdx]) {
        handleSelectCandidate(suggestions[highlightedIdx]);
        return;
      }

      // First try direct diacritic-free fuzzy match against the 11 starters
      const directIdx = matchRawQueryToSlotIndex(
        trimmed,
        activeSquad.players,
        guessedSet,
        targetedSlotIndex
      );
      if (directIdx !== -1) {
        registerHit(directIdx);
        return;
      }

      // Otherwise resolve via top autocomplete suggestion if available
      if (suggestions.length > 0) {
        handleSelectCandidate(suggestions[0]);
        return;
      }

      // Unknown raw guess still counts cleanly
      const norm = normalizePlayerQuery(trimmed);
      if (norm.length >= 2) {
        registerMiss(trimmed, '⚽', `raw:${norm}`);
      }
    },
    [
      isGameOver,
      query,
      dropdownOpen,
      hasNavigatedDropdown,
      suggestions,
      highlightedIdx,
      handleSelectCandidate,
      activeSquad.players,
      guessedSet,
      targetedSlotIndex,
      registerHit,
      registerMiss,
    ]
  );

  const handleInputKeyDown = useCallback(
    (e: KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'ArrowDown' && suggestions.length > 0) {
        e.preventDefault();
        setDropdownOpen(true);
        setHasNavigatedDropdown(true);
        setHighlightedIdx((prev) => (prev + 1) % suggestions.length);
      } else if (e.key === 'ArrowUp' && suggestions.length > 0) {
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

  const handleSlotTap = useCallback(
    (slotIdx: number) => {
      const slot = activeSquad.players[slotIdx];
      if (!slot) return;
      triggerHaptic(8);

      const isRevealed = guessedSet.has(slotIdx) || isGameOver;
      if (isRevealed) {
        setInspectedSlotIndex((prev) => (prev === slotIdx ? null : slotIdx));
        return;
      }

      // Toggle targeting on hidden slot & move focus cleanly to input
      setTargetedSlotIndex((prev) => {
        const next = prev === slotIdx ? null : slotIdx;
        if (next !== null) {
          window.requestAnimationFrame(() => {
            inputRef.current?.focus();
          });
        }
        return next;
      });
    },
    [activeSquad.players, guessedSet, isGameOver]
  );

  const handleUseHint = useCallback(() => {
    if (isGameOver || hintsLeft <= 0) return;

    // Prioritize targeted slot if it is unguessed and unhinted
    let targetIdx = -1;
    if (
      targetedSlotIndex !== null &&
      !guessedSet.has(targetedSlotIndex) &&
      !hintedSet.has(targetedSlotIndex)
    ) {
      targetIdx = targetedSlotIndex;
    } else {
      targetIdx = activeSquad.players.findIndex(
        (_, idx) => !guessedSet.has(idx) && !hintedSet.has(idx)
      );
    }

    if (targetIdx === -1) {
      onNotify?.(
        lang === 'pl'
          ? 'Wszystkie pozostałe pozycje mają już podpowiedź!'
          : 'All remaining slots already have a hint!',
        'gold'
      );
      return;
    }

    const slot = activeSquad.players[targetIdx];
    const prefix = getTwoLetterHintPrefix(slot.name);
    triggerHaptic(12);
    setHintedIndices((prev) => [...prev, targetIdx]);
    setTargetedSlotIndex(targetIdx);
    setFeedback({
      tone: 'hint',
      text:
        lang === 'pl'
          ? `Podpowiedź (${slot.position} ${slot.flag}): pierwsze 2 litery to „${prefix}…”`
          : `Hint (${slot.position} ${slot.flag}): starts with “${prefix}…”`,
    });
    inputRef.current?.focus();
  }, [
    isGameOver,
    hintsLeft,
    targetedSlotIndex,
    guessedSet,
    hintedSet,
    activeSquad.players,
    lang,
    onNotify,
  ]);

  const handleGiveUp = useCallback(() => {
    if (isGameOver) return;
    triggerHaptic(18);
    setGaveUp(true);
    setTargetedSlotIndex(null);
    setDropdownOpen(false);
    setFeedback({
      tone: 'info',
      text:
        lang === 'pl'
          ? `Odsłonięto pełną jedenastkę — Twój wynik to ${guessedCount}/${totalSlots}.`
          : `Full Starting XI revealed — your score is ${guessedCount}/${totalSlots}.`,
    });
  }, [isGameOver, guessedCount, totalSlots, lang]);

  const handleSwitchMode = useCallback(
    (nextMode: SquadSliceMode) => {
      if (nextMode === mode) return;
      triggerHaptic(10);
      setQuery('');
      setDropdownOpen(false);
      setTargetedSlotIndex(null);
      setInspectedSlotIndex(null);
      setLastHitSlotIndex(null);
      setFeedback(null);

      if (nextMode === 'daily') {
        const saved = readPersistedDailySquadSlice(
          todayKey,
          dailySquad.id,
          dailySquad.players.length
        );
        setMode('daily');
        setGuessedIndices(saved?.guessedIndices ?? []);
        setHintedIndices(saved?.hintedIndices ?? []);
        setWrongGuesses(saved?.wrongGuesses ?? []);
        setGaveUp(saved?.gaveUp ?? false);
        setRecordedCompletion(saved?.recordedCompletion ?? false);
      } else {
        const currentPlayed = readPlayedRandomIds();
        const { squad, resetHistory } = pickRandomUnplayedSquad(
          dailySquad.id,
          currentPlayed
        );
        if (resetHistory) {
          savePlayedRandomIds([]);
          setPlayedRandomIds([]);
        }
        setRandomSquad(squad);
        setMode('random');
        setGuessedIndices([]);
        setHintedIndices([]);
        setWrongGuesses([]);
        setGaveUp(false);
        setRecordedCompletion(false);
      }
    },
    [mode, todayKey, dailySquad.id, dailySquad.players.length]
  );

  const handleNextRandomSquad = useCallback(() => {
    triggerHaptic(12);
    const updatedPlayed = Array.from(
      new Set(
        mode === 'random' ? [...playedRandomIds, randomSquad.id] : playedRandomIds
      )
    );
    const { squad, resetHistory } = pickRandomUnplayedSquad(
      activeSquad.id,
      updatedPlayed
    );
    const nextHistory = resetHistory ? [] : updatedPlayed;
    savePlayedRandomIds(nextHistory);
    setPlayedRandomIds(nextHistory);

    setRandomSquad(squad);
    setMode('random');
    setGuessedIndices([]);
    setHintedIndices([]);
    setWrongGuesses([]);
    setGaveUp(false);
    setRecordedCompletion(false);
    setTargetedSlotIndex(null);
    setInspectedSlotIndex(null);
    setLastHitSlotIndex(null);
    setFeedback(null);
    setQuery('');
    setDropdownOpen(false);
  }, [mode, playedRandomIds, randomSquad.id, activeSquad.id]);

  const handleShare = useCallback(async () => {
    triggerHaptic(10);
    const text = buildSquadSliceShareText({
      squad: activeSquad,
      guessedSet,
      lang,
    });
    await shareGameResult(text, onNotify, lang);
  }, [activeSquad, guessedSet, lang, onNotify]);

  const targetedSlot =
    targetedSlotIndex !== null && !guessedSet.has(targetedSlotIndex) && !isGameOver
      ? activeSquad.players[targetedSlotIndex] ?? null
      : null;

  const inspectedSlot =
    inspectedSlotIndex !== null && (guessedSet.has(inspectedSlotIndex) || isGameOver)
      ? activeSquad.players[inspectedSlotIndex] ?? null
      : null;

  const progressPct = Math.round((guessedCount / totalSlots) * 100);
  const shareTiles = useMemo(
    () =>
      activeSquad.players
        .map((_, idx) => (guessedSet.has(idx) ? '🟩' : '🟨'))
        .join(''),
    [activeSquad.players, guessedSet]
  );

  return (
    <div className="space-y-4 sm:space-y-5" data-testid="squadslice-game">
      {/* Header Card: Mode Toggle, Iconic Match Context, Progress & 5 Lives */}
      <section className="glass-card rounded-[24px] p-4 sm:p-5 space-y-4 relative overflow-hidden">
        <div
          className="pointer-events-none absolute -top-20 -right-16 w-60 h-60 rounded-full bg-[#30D158]/14 blur-3xl"
          aria-hidden="true"
        />

        {/* Top Row: Game Identity + Mode Toggle */}
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#30D158]/15 border border-[#30D158]/35 flex items-center justify-center text-[#15803D] dark:text-[#34D399] shrink-0">
              <Users className="w-5 h-5" strokeWidth={2.1} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display font-bold text-xl sm:text-2xl text-[#1D1D1F] dark:text-[#F5F5F7] leading-tight">
                  SquadSlice
                </h1>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full apple-meta-tag font-mono-num text-[10px] font-bold uppercase tracking-wider">
                  {activeSquad.formation}
                </span>
              </div>
              <p className="text-xs sm:text-[13px] text-[#515154] dark:text-[#A1A1AA] mt-0.5">
                {mode === 'daily'
                  ? lang === 'pl'
                    ? `Skład Dnia · ${formatDateDots(todayKey)} · Odtwórz wyjściową jedenastkę`
                    : `Daily XI · ${formatDateDots(todayKey)} · Rebuild the famous Starting XI`
                  : lang === 'pl'
                    ? `Losowy skład · ${FAMOUS_SQUADS.length} kultowych jedenastek`
                    : `Random XI · ${FAMOUS_SQUADS.length} iconic Starting XIs`}
              </p>
            </div>
          </div>

          {/* Mode Toggle: 📅 Skład Dnia / ♾️ Losowy skład */}
          <div
            role="group"
            aria-label={lang === 'pl' ? 'Tryb gry SquadSlice' : 'SquadSlice game mode'}
            className="inline-flex items-center p-1 rounded-2xl bg-black/[0.045] dark:bg-white/[0.06] border border-black/[0.06] dark:border-white/[0.08] self-start sm:self-auto shrink-0"
          >
            <button
              type="button"
              data-testid="squadslice-mode-daily"
              onClick={() => handleSwitchMode('daily')}
              aria-pressed={mode === 'daily'}
              className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#34D399] ${
                mode === 'daily'
                  ? 'bg-[#10B981] text-white shadow-[0_4px_12px_-4px_rgba(16,185,129,0.75)]'
                  : 'text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
              }`}
            >
              <Calendar className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{lang === 'pl' ? '📅 Skład Dnia' : '📅 Daily XI'}</span>
            </button>

            <button
              type="button"
              data-testid="squadslice-mode-random"
              onClick={() => handleSwitchMode('random')}
              aria-pressed={mode === 'random'}
              className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#34D399] ${
                mode === 'random'
                  ? 'bg-[#10B981] text-white shadow-[0_4px_12px_-4px_rgba(16,185,129,0.75)]'
                  : 'text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
              }`}
            >
              <InfinityIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{lang === 'pl' ? '♾️ Losowy skład' : '♾️ Random XI'}</span>
            </button>
          </div>
        </div>

        {/* Iconic Match Context Card */}
        <div className="relative z-10 rounded-2xl px-4 py-3.5 bg-black/[0.035] dark:bg-[#0B0D14]/75 border border-black/[0.07] dark:border-white/[0.09] space-y-2.5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h2
                data-testid="squadslice-match-title"
                className="font-display font-bold text-base sm:text-xl text-[#1D1D1F] dark:text-[#F5F5F7] leading-snug"
              >
                {lang === 'pl' ? activeSquad.matchTitlePl : activeSquad.matchTitleEn}
              </h2>
              <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[11px] font-medium text-[#6E6E73] dark:text-[#98989F]">
                <span>
                  {lang === 'pl' ? activeSquad.competitionPl : activeSquad.competitionEn}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num">{activeSquad.date}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num font-bold text-[#1D1D1F] dark:text-[#E5E5EA]">
                  {activeSquad.score}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <span
                data-testid="squadslice-progress-pill"
                className="inline-flex items-center px-3 py-1 rounded-full bg-[#30D158]/15 border border-[#30D158]/35 text-[#15803D] dark:text-[#34D399] font-mono-num text-xs font-extrabold whitespace-nowrap"
              >
                {lang === 'pl'
                  ? `Odkryto: ${guessedCount} / ${totalSlots}`
                  : `Found: ${guessedCount} / ${totalSlots}`}
              </span>

              {mode === 'random' && (
                <button
                  type="button"
                  data-testid="squadslice-shuffle-btn"
                  onClick={handleNextRandomSquad}
                  className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-full bg-black/[0.05] hover:bg-black/[0.09] dark:bg-white/[0.07] dark:hover:bg-white/[0.13] border border-black/[0.06] dark:border-white/[0.10] text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] transition-all active:scale-[0.97] cursor-pointer"
                >
                  <Shuffle className="w-3.5 h-3.5 text-[#34D399]" aria-hidden="true" />
                  <span>{lang === 'pl' ? 'Inny skład' : 'New XI'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Progress Bar */}
          <div
            role="progressbar"
            aria-valuenow={guessedCount}
            aria-valuemin={0}
            aria-valuemax={totalSlots}
            aria-label={
              lang === 'pl'
                ? `Odkryto ${guessedCount} z ${totalSlots} zawodników`
                : `Found ${guessedCount} of ${totalSlots} players`
            }
            className="h-1.5 w-full rounded-full bg-black/[0.06] dark:bg-white/[0.08] overflow-hidden"
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#10B981] to-[#34D399] transition-[width] duration-300 ease-out"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Status & Controls Bar: 5 Lives + 2 Letter Hints + Give Up */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="flex flex-wrap items-center gap-2">
            {/* 5 Lives Indicator */}
            <div
              data-testid="squadslice-lives-pill"
              aria-label={
                lang === 'pl'
                  ? `Pozostałe życia: ${livesLeft} z ${MAX_LIVES}`
                  : `Lives remaining: ${livesLeft} of ${MAX_LIVES}`
              }
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border bg-[#FF375F]/10 border-[#FF375F]/28 text-[#D70039] dark:text-[#FF6482] text-xs font-bold"
            >
              {Array.from({ length: MAX_LIVES }, (_, idx) => {
                const alive = idx < livesLeft;
                return (
                  <Heart
                    key={idx}
                    className={`w-3.5 h-3.5 transition-all duration-200 ${
                      alive
                        ? 'fill-[#FF375F] text-[#FF375F] scale-100'
                        : 'text-[#8E8E93]/40 scale-90'
                    }`}
                    aria-hidden="true"
                  />
                );
              })}
              <span className="ml-1 font-mono-num text-[11px]">
                {livesLeft}/{MAX_LIVES}
              </span>
            </div>

            {/* Slice Hint Button: 2 × "💡 Odkryj literę" */}
            {!isGameOver && (
              <button
                type="button"
                data-testid="squadslice-hint-btn"
                onClick={handleUseHint}
                disabled={hintsLeft <= 0}
                className={`inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-full border text-xs font-bold transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FFB340] ${
                  hintsLeft > 0
                    ? 'bg-[#FFB340]/14 hover:bg-[#FFB340]/22 border-[#FFB340]/38 text-[#92400E] dark:text-[#FFD685] active:scale-[0.97] cursor-pointer'
                    : 'bg-black/[0.03] dark:bg-white/[0.04] border-black/[0.06] dark:border-white/[0.08] text-[#86868B] dark:text-[#636366] cursor-not-allowed opacity-60'
                }`}
              >
                <Lightbulb className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {lang === 'pl' ? '💡 Odkryj literę' : '💡 Reveal letters'}
                </span>
                <span className="font-mono-num text-[10px] px-1.5 py-0.5 rounded-full bg-black/10 dark:bg-white/10">
                  {hintsLeft}/{MAX_HINTS}
                </span>
              </button>
            )}
          </div>

          {!isGameOver && (
            <button
              type="button"
              data-testid="squadslice-giveup-btn"
              onClick={handleGiveUp}
              className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-full bg-black/[0.04] hover:bg-[#FF375F]/12 dark:bg-white/[0.05] dark:hover:bg-[#FF375F]/16 border border-black/[0.07] dark:border-white/[0.09] hover:border-[#FF375F]/35 text-[#6E6E73] dark:text-[#A1A1AA] hover:text-[#D70039] dark:hover:text-[#FF6482] text-xs font-semibold transition-all cursor-pointer"
            >
              <Flag className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>{lang === 'pl' ? 'Poddaj się' : 'Give up'}</span>
            </button>
          )}
        </div>
      </section>

      {/* End Screen Victory / Reveal Banner */}
      {isGameOver && (
        <motion.section
          initial={{ opacity: 0, y: -8, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.28, ease: 'easeOut' }}
          data-testid="squadslice-end-banner"
          className={`glass-card rounded-[24px] p-4 sm:p-5 border space-y-3.5 ${
            isWon
              ? 'border-[#30D158]/45 bg-[#30D158]/[0.08] dark:bg-[#30D158]/[0.10]'
              : 'border-[#FFB340]/40 bg-[#FFB340]/[0.08] dark:bg-[#FFB340]/[0.09]'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div
                className={`w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 ${
                  isWon
                    ? 'bg-[#30D158]/20 border-[#30D158]/45 text-[#15803D] dark:text-[#34D399]'
                    : 'bg-[#FFB340]/20 border-[#FFB340]/45 text-[#92400E] dark:text-[#FFD685]'
                }`}
              >
                {isWon ? (
                  <Trophy className="w-5 h-5" aria-hidden="true" />
                ) : (
                  <Sparkles className="w-5 h-5" aria-hidden="true" />
                )}
              </div>

              <div className="min-w-0">
                <h2 className="font-display font-bold text-lg sm:text-xl text-[#1D1D1F] dark:text-[#F5F5F7] leading-tight">
                  {isWon
                    ? lang === 'pl'
                      ? 'Brawo! Kompletna Jedenastka 11/11!'
                      : 'Brilliant! Complete Starting XI 11/11!'
                    : lang === 'pl'
                      ? `Koniec rundy — wynik: ${guessedCount}/${totalSlots}`
                      : `Round complete — score: ${guessedCount}/${totalSlots}`}
                </h2>
                <p className="text-xs sm:text-[13px] text-[#515154] dark:text-[#A1A1AA] mt-0.5">
                  {isWon
                    ? lang === 'pl'
                      ? `Pozostałe życia: ${livesLeft}/${MAX_LIVES} · Użyte podpowiedzi: ${hintedIndices.length}/${MAX_HINTS}`
                      : `Lives left: ${livesLeft}/${MAX_LIVES} · Hints used: ${hintedIndices.length}/${MAX_HINTS}`
                    : lang === 'pl'
                      ? 'Brakujący piłkarze zostali odsłonięci na boisku w bursztynowym kolorze.'
                      : 'Missing players are revealed in amber on the pitch below.'}
                </p>
              </div>
            </div>

            <div className="font-mono-num text-sm tracking-wider select-all px-3 py-1.5 rounded-xl bg-black/[0.04] dark:bg-black/30 border border-black/[0.06] dark:border-white/[0.08] self-start sm:self-center">
              {shareTiles}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              data-testid="squadslice-share-btn"
              onClick={() => void handleShare()}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl bg-[#10B981] hover:bg-[#059669] text-white text-xs sm:text-sm font-bold shadow-[0_6px_18px_-6px_rgba(16,185,129,0.75)] transition-all active:scale-[0.97] cursor-pointer"
            >
              <Share2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{lang === 'pl' ? 'Udostępnij wynik' : 'Share result'}</span>
            </button>

            <button
              type="button"
              data-testid="squadslice-play-random-btn"
              onClick={handleNextRandomSquad}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl bg-black/[0.055] hover:bg-black/[0.095] dark:bg-white/[0.08] dark:hover:bg-white/[0.14] border border-black/[0.07] dark:border-white/[0.10] text-[#1D1D1F] dark:text-[#F5F5F7] text-xs sm:text-sm font-semibold transition-all active:scale-[0.97] cursor-pointer"
            >
              <RotateCcw className="w-4 h-4 shrink-0 text-[#34D399]" aria-hidden="true" />
              <span>
                {mode === 'daily'
                  ? lang === 'pl'
                    ? 'Zagraj losowy skład'
                    : 'Play random XI'
                  : lang === 'pl'
                    ? 'Kolejny losowy skład'
                    : 'Next random XI'}
              </span>
            </button>

            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 rounded-xl text-xs font-semibold text-[#6E6E73] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white transition-colors cursor-pointer"
              >
                <span>{lang === 'pl' ? 'Powrót do hubu' : 'Back to hub'}</span>
              </button>
            )}
          </div>
        </motion.section>
      )}

      {/* Smart Global Input + Autocomplete Combobox */}
      {!isGameOver && (
        <div
          ref={searchWrapperRef}
          className="relative z-20 max-w-[540px] mx-auto w-full space-y-2"
        >
          {/* Helper & Targeted Slot Pill (above input so dropdown never hides it) */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <label
              htmlFor={inputId}
              className="text-xs font-semibold text-[#515154] dark:text-[#A1A1AA]"
            >
              {lang === 'pl'
                ? 'Wpisz dowolnego zawodnika z jedenastki lub kliknij pozycję na boisku'
                : 'Type any player from the XI or tap a pitch node to target it'}
            </label>

            {targetedSlot && targetedSlotIndex !== null && (
              <button
                type="button"
                data-testid="squadslice-clear-target-btn"
                onClick={() => setTargetedSlotIndex(null)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#0A84FF]/15 border border-[#0A84FF]/38 text-[#0071E3] dark:text-[#5AC8FA] text-[11px] font-bold hover:bg-[#0A84FF]/22 transition-colors cursor-pointer"
              >
                <Crosshair className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>
                  {targetedSlot.flag} {targetedSlot.position}
                  {POSITION_LABELS[targetedSlot.position]
                    ? ` · ${
                        lang === 'pl'
                          ? POSITION_LABELS[targetedSlot.position].pl
                          : POSITION_LABELS[targetedSlot.position].en
                      }`
                    : ''}
                  {hintedSet.has(targetedSlotIndex)
                    ? ` (${getTwoLetterHintPrefix(targetedSlot.name)}…)`
                    : ''}
                </span>
                <X className="w-3 h-3 shrink-0" aria-hidden="true" />
              </button>
            )}
          </div>

          <p id={helperId} className="sr-only">
            {lang === 'pl'
              ? 'Obsługuje wpisywanie bez polskich znaków po nazwisku lub imieniu i nazwisku.'
              : 'Supports diacritic-free matching by surname or full name.'}
          </p>

          <form onSubmit={handleSubmitForm} className="flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#86868B] dark:text-[#8E8E93]"
                aria-hidden="true"
              />
              <input
                ref={inputRef}
                id={inputId}
                type="text"
                role="combobox"
                aria-expanded={dropdownOpen && suggestions.length > 0}
                aria-controls={listboxId}
                aria-autocomplete="list"
                aria-describedby={helperId}
                aria-activedescendant={
                  dropdownOpen && suggestions[highlightedIdx]
                    ? `${listboxId}-opt-${highlightedIdx}`
                    : undefined
                }
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                data-testid="squadslice-input"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setDropdownOpen(true);
                }}
                onFocus={() => {
                  if (query.trim().length >= 2) setDropdownOpen(true);
                }}
                onKeyDown={handleInputKeyDown}
                placeholder={
                  targetedSlot
                    ? lang === 'pl'
                      ? `Zgadnij ${targetedSlot.position} (${targetedSlot.flag}) lub dowolnego gracza…`
                      : `Guess ${targetedSlot.position} (${targetedSlot.flag}) or any starter…`
                    : lang === 'pl'
                      ? 'Wpisz nazwisko (np. Kroos, Lewandowski, Mbappe)…'
                      : 'Type surname or full name (e.g. Kroos, Bellingham)…'
                }
                className="w-full min-h-[46px] pl-10 pr-9 rounded-2xl bg-white/90 dark:bg-[#11141E]/92 border border-black/[0.09] dark:border-white/[0.12] focus:border-[#10B981] focus:ring-2 focus:ring-[#10B981]/25 text-sm font-medium text-[#1D1D1F] dark:text-[#F5F5F7] placeholder:text-[#86868B] dark:placeholder:text-[#71717A] outline-none transition-all"
              />
              {query && (
                <button
                  type="button"
                  aria-label={lang === 'pl' ? 'Wyczyść pole' : 'Clear search'}
                  onClick={() => {
                    setQuery('');
                    setDropdownOpen(false);
                    inputRef.current?.focus();
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full flex items-center justify-center text-[#86868B] hover:text-[#1D1D1F] dark:hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            <button
              type="submit"
              data-testid="squadslice-submit-btn"
              disabled={!query.trim()}
              className="min-h-[46px] px-4 rounded-2xl bg-[#10B981] hover:bg-[#059669] disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-bold shadow-[0_6px_16px_-6px_rgba(16,185,129,0.75)] transition-all active:scale-[0.97] cursor-pointer shrink-0"
            >
              {lang === 'pl' ? 'Sprawdź' : 'Guess'}
            </button>
          </form>

          {/* Autocomplete Dropdown */}
          {dropdownOpen && suggestions.length > 0 && (
            <div
              id={listboxId}
              role="listbox"
              aria-label={lang === 'pl' ? 'Podpowiedzi piłkarzy' : 'Player suggestions'}
              className="absolute left-0 right-0 mt-1.5 p-1.5 rounded-2xl bg-white/96 dark:bg-[#121521]/96 backdrop-blur-2xl border border-black/[0.09] dark:border-white/[0.12] shadow-[0_20px_48px_-16px_rgba(0,0,0,0.65)] max-h-[280px] overflow-y-auto space-y-1 z-30"
            >
              {suggestions.map((candidate, idx) => {
                const status = getCandidateStatus(candidate);
                const disabled = status !== 'available';
                const isHighlighted = idx === highlightedIdx && hasNavigatedDropdown;

                return (
                  <button
                    key={candidate.id}
                    id={`${listboxId}-opt-${idx}`}
                    type="button"
                    role="option"
                    aria-selected={isHighlighted}
                    disabled={disabled}
                    data-testid={`squadslice-option-${idx}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() => {
                      setHighlightedIdx(idx);
                      setHasNavigatedDropdown(true);
                    }}
                    onClick={() => handleSelectCandidate(candidate)}
                    className={`w-full min-h-[44px] px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-left transition-colors ${
                      disabled
                        ? 'opacity-45 cursor-not-allowed'
                        : isHighlighted
                          ? 'bg-[#10B981]/14 dark:bg-[#10B981]/22 border border-[#10B981]/35 cursor-pointer'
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
                          ? 'text-[#10B981]'
                          : status === 'wrong'
                            ? 'text-[#FF375F]'
                            : 'text-[#059669] dark:text-[#34D399]'
                      }`}
                    >
                      {status === 'guessed'
                        ? lang === 'pl'
                          ? 'Na boisku'
                          : 'On pitch'
                        : status === 'wrong'
                          ? lang === 'pl'
                            ? 'Pudło'
                            : 'Missed'
                          : lang === 'pl'
                            ? 'Wybierz'
                            : 'Pick'}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Live Feedback Banner */}
          {feedback && (
            <div
              role="status"
              aria-live="polite"
              data-testid="squadslice-feedback"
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

      {/* Dark-Emerald Tactical Pitch with 11 Interactive Slice Nodes */}
      <section
        aria-label={
          lang === 'pl'
            ? `Boisko taktyczne: ${activeSquad.teamName}, formacja ${activeSquad.formation}`
            : `Tactical pitch: ${activeSquad.teamName}, formation ${activeSquad.formation}`
        }
        className="max-w-[540px] mx-auto w-full"
      >
        <div
          data-testid="squadslice-pitch"
          className="relative w-full aspect-[100/145] min-h-[476px] sm:min-h-[580px] rounded-[26px] overflow-hidden border border-[#34D399]/25 shadow-[0_24px_60px_-24px_rgba(4,40,22,0.85)] select-none"
          style={{
            backgroundImage: [
              'radial-gradient(ellipse 85% 55% at 50% 8%, rgba(52, 211, 153, 0.16), transparent 68%)',
              'repeating-linear-gradient(180deg, rgba(255, 255, 255, 0.028) 0%, rgba(255, 255, 255, 0.028) 9.09%, transparent 9.09%, transparent 18.18%)',
              'linear-gradient(180deg, #072818 0%, #0C3C24 48%, #082B1A 100%)',
            ].join(', '),
          }}
        >
          {/* Crisp SVG Pitch Markings */}
          <svg
            viewBox="0 0 100 145"
            preserveAspectRatio="none"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 w-full h-full"
          >
            {/* Outer touchlines & goal lines */}
            <rect
              x="3"
              y="3"
              width="94"
              height="139"
              rx="1.5"
              fill="none"
              stroke="rgba(255,255,255,0.24)"
              strokeWidth="0.6"
            />
            {/* Halfway line */}
            <line
              x1="3"
              y1="72.5"
              x2="97"
              y2="72.5"
              stroke="rgba(255,255,255,0.24)"
              strokeWidth="0.6"
            />
            {/* Center circle & spot */}
            <circle
              cx="50"
              cy="72.5"
              r="12.5"
              fill="none"
              stroke="rgba(255,255,255,0.24)"
              strokeWidth="0.6"
            />
            <circle cx="50" cy="72.5" r="0.9" fill="rgba(255,255,255,0.34)" />

            {/* Top penalty box & 6-yard goal area */}
            <rect
              x="21"
              y="3"
              width="58"
              height="21.5"
              fill="none"
              stroke="rgba(255,255,255,0.24)"
              strokeWidth="0.6"
            />
            <rect
              x="36"
              y="3"
              width="28"
              height="7.5"
              fill="none"
              stroke="rgba(255,255,255,0.22)"
              strokeWidth="0.55"
            />
            <circle cx="50" cy="17.5" r="0.8" fill="rgba(255,255,255,0.3)" />
            <path
              d="M 39.5 24.5 A 12 12 0 0 0 60.5 24.5"
              fill="none"
              stroke="rgba(255,255,255,0.22)"
              strokeWidth="0.55"
            />

            {/* Bottom penalty box & 6-yard goal area */}
            <rect
              x="21"
              y="120.5"
              width="58"
              height="21.5"
              fill="none"
              stroke="rgba(255,255,255,0.24)"
              strokeWidth="0.6"
            />
            <rect
              x="36"
              y="134.5"
              width="28"
              height="7.5"
              fill="none"
              stroke="rgba(255,255,255,0.22)"
              strokeWidth="0.55"
            />
            <circle cx="50" cy="127.5" r="0.8" fill="rgba(255,255,255,0.3)" />
            <path
              d="M 39.5 120.5 A 12 12 0 0 1 60.5 120.5"
              fill="none"
              stroke="rgba(255,255,255,0.22)"
              strokeWidth="0.55"
            />

            {/* Corner arcs */}
            <path
              d="M 3 6 A 3 3 0 0 0 6 3"
              fill="none"
              stroke="rgba(255,255,255,0.22)"
              strokeWidth="0.55"
            />
            <path
              d="M 94 3 A 3 3 0 0 0 97 6"
              fill="none"
              stroke="rgba(255,255,255,0.22)"
              strokeWidth="0.55"
            />
            <path
              d="M 3 139 A 3 3 0 0 1 6 142"
              fill="none"
              stroke="rgba(255,255,255,0.22)"
              strokeWidth="0.55"
            />
            <path
              d="M 94 142 A 3 3 0 0 1 97 139"
              fill="none"
              stroke="rgba(255,255,255,0.22)"
              strokeWidth="0.55"
            />
          </svg>

          {/* Subtle Top Corner Broadcast Tags */}
          <div className="pointer-events-none absolute top-2.5 left-3 right-3 flex items-center justify-between gap-2 z-10">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#04150D]/75 border border-white/15 text-[10px] font-bold text-emerald-100/85 backdrop-blur-sm">
              <Shield className="w-2.5 h-2.5 text-[#34D399]" aria-hidden="true" />
              <span>{activeSquad.teamName}</span>
            </span>
            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#04150D]/75 border border-white/15 font-mono-num text-[10px] font-extrabold text-emerald-100/85 backdrop-blur-sm">
              {activeSquad.formation}
            </span>
          </div>

          {/* 11 Interactive Player Slice Nodes */}
          {activeSquad.players.map((slot, idx) => {
            const isGuessed = guessedSet.has(idx);
            const isMissedReveal = isGameOver && !isGuessed;
            const isHinted = !isGuessed && !isMissedReveal && hintedSet.has(idx);
            const isTargeted = !isGuessed && !isGameOver && targetedSlotIndex === idx;
            const isJustHit = lastHitSlotIndex === idx && isGuessed;
            const surname = getDisplaySurname(slot.name);

            const nodeState: 'guessed' | 'missed' | 'hinted' | 'targeted' | 'hidden' =
              isGuessed
                ? 'guessed'
                : isMissedReveal
                  ? 'missed'
                  : isTargeted
                    ? 'targeted'
                    : isHinted
                      ? 'hinted'
                      : 'hidden';

            const accessibleLabel = isGuessed
              ? `${slot.position}: ${slot.name} (${slot.clubAtTime})`
              : isMissedReveal
                ? lang === 'pl'
                  ? `Nieodgadnięty ${slot.position}: ${slot.name}`
                  : `Missed ${slot.position}: ${slot.name}`
                : isHinted
                  ? lang === 'pl'
                    ? `Pozycja ${slot.position}, podpowiedź ${getTwoLetterHintPrefix(slot.name)}`
                    : `Position ${slot.position}, hint ${getTwoLetterHintPrefix(slot.name)}`
                  : lang === 'pl'
                    ? `Ukryta pozycja ${slot.position}, wybierz aby wycelować`
                    : `Hidden position ${slot.position}, tap to target`;

            return (
              <div
                key={`${activeSquad.id}-${idx}`}
                style={{ left: `${slot.x}%`, top: `${slot.y}%` }}
                className="absolute -translate-x-1/2 -translate-y-1/2 z-10 w-[70px] min-[420px]:w-[80px] sm:w-[100px]"
              >
                <motion.button
                  type="button"
                  data-testid={`squadslice-node-${idx}`}
                  data-state={nodeState}
                  aria-label={accessibleLabel}
                  aria-pressed={isTargeted}
                  onClick={() => handleSlotTap(idx)}
                  initial={false}
                  animate={
                    isJustHit
                      ? { scale: [0.84, 1.13, 1] }
                      : { scale: 1 }
                  }
                  transition={{ duration: 0.36, ease: 'easeOut' }}
                  className="group relative w-full flex flex-col items-center gap-[3px] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5AC8FA] rounded-xl"
                >
                  {/* Crisp Emerald Pulse Ring on Hit */}
                  {isJustHit && (
                    <motion.span
                      aria-hidden="true"
                      initial={{ scale: 0.75, opacity: 0.9 }}
                      animate={{ scale: 1.55, opacity: 0 }}
                      transition={{ duration: 0.65, ease: 'easeOut' }}
                      className="pointer-events-none absolute inset-0 rounded-xl border-2 border-[#34D399]"
                    />
                  )}

                  {/* Top Chip: Nationality Flag + Position Badge */}
                  <span
                    className={`inline-flex items-center justify-center gap-1 h-7 sm:h-8 px-2 rounded-full border backdrop-blur-md transition-all duration-200 ${
                      isGuessed
                        ? 'bg-[#10B981]/32 border-[#34D399] text-white shadow-[0_0_16px_-2px_rgba(52,211,153,0.75)]'
                        : isMissedReveal
                          ? 'bg-[#FFB340]/22 border-[#FFB340]/70 text-[#FFE4B5] shadow-[0_0_14px_-4px_rgba(255,179,64,0.55)]'
                          : isTargeted
                            ? 'bg-[#0A84FF]/35 border-[#5AC8FA] text-white ring-2 ring-[#5AC8FA]/55 shadow-[0_0_16px_-2px_rgba(90,200,250,0.7)]'
                            : isHinted
                              ? 'bg-[#3B2506]/85 border-[#FFB340]/80 text-[#FFD685] shadow-md'
                              : 'bg-[#04180F]/82 border-white/28 text-emerald-50/95 group-hover:border-[#34D399]/80 group-hover:bg-[#07291A]/90 shadow-md'
                    }`}
                  >
                    <span className="text-[13px] sm:text-[15px] leading-none shrink-0" aria-hidden="true">
                      {slot.flag}
                    </span>
                    <span className="font-mono-num text-[9px] sm:text-[10px] font-extrabold tracking-tight uppercase leading-none">
                      {slot.position}
                    </span>
                    {isGuessed && (
                      <Check
                        className="w-2.5 h-2.5 text-[#6EE7B7] shrink-0 hidden sm:inline"
                        strokeWidth={3.2}
                        aria-hidden="true"
                      />
                    )}
                  </span>

                  {/* Bottom Surname / Hint / Hidden Pill (strictly clamped to node width) */}
                  <span
                    className={`w-full px-1 sm:px-1.5 py-[3px] rounded-md border text-[9.5px] sm:text-[11px] font-bold leading-tight truncate text-center transition-colors ${
                      isGuessed
                        ? 'bg-[#042416]/95 border-[#34D399]/75 text-white shadow-[0_4px_12px_-4px_rgba(0,0,0,0.85)]'
                        : isMissedReveal
                          ? 'bg-[#291804]/92 border-[#FFB340]/55 text-[#FFD685] shadow-[0_4px_12px_-4px_rgba(0,0,0,0.8)]'
                          : isHinted
                            ? 'bg-[#331F04]/92 border-[#FFB340]/65 text-[#FFD685] font-mono-num tracking-wider'
                            : isTargeted
                              ? 'bg-[#0A84FF] border-[#5AC8FA]/80 text-white'
                              : 'bg-[#03120B]/78 border-white/15 text-emerald-100/65 group-hover:text-white'
                    }`}
                  >
                    {isGuessed || isMissedReveal
                      ? surname
                      : isHinted
                        ? getMaskedTwoLetterHint(slot.name)
                        : isTargeted
                          ? lang === 'pl'
                            ? 'Cel ▸'
                            : 'Aim ▸'
                          : '•••'}
                  </span>
                </motion.button>
              </div>
            );
          })}
        </div>

        {/* Selected Revealed Player Detail Strip (helpful on narrow 375px screens for long surnames) */}
        {inspectedSlot && (
          <div
            data-testid="squadslice-player-detail"
            className="mt-2.5 px-3.5 py-2.5 rounded-2xl glass-card flex items-center justify-between gap-2 text-xs"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-base leading-none shrink-0" aria-hidden="true">
                {inspectedSlot.flag}
              </span>
              <span className="font-mono-num text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-[#10B981]/15 text-[#15803D] dark:text-[#34D399] shrink-0">
                {inspectedSlot.position}
              </span>
              <span className="font-bold text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                {inspectedSlot.name}
              </span>
            </div>
            <span className="text-[11px] font-medium text-[#6E6E73] dark:text-[#98989F] truncate shrink-0">
              {inspectedSlot.clubAtTime}
            </span>
          </div>
        )}
      </section>

      {/* Missed Guesses Strip */}
      {wrongGuesses.length > 0 && (
        <section
          data-testid="squadslice-wrong-guesses"
          className="max-w-[540px] mx-auto w-full glass-card rounded-[20px] p-3.5 sm:p-4 space-y-2"
        >
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#6E6E73] dark:text-[#8E8E93]">
            {lang === 'pl'
              ? `Nietrafione typy (${wrongGuesses.length}/${MAX_LIVES})`
              : `Missed guesses (${wrongGuesses.length}/${MAX_LIVES})`}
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

export default SquadSliceGame;
