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
  ArrowRight,
  Award,
  BarChart3,
  Calendar,
  Check,
  Crown,
  Fingerprint,
  Flag,
  Infinity as InfinityIcon,
  KeyRound,
  Lock,
  Share2,
  Shield,
  Shuffle,
  Sparkles,
  Star,
  Trophy,
  X,
} from 'lucide-react';
import type { Language } from '../../types/portal';
import {
  GAME_CLUBS,
  GAME_TROPHY_LABELS,
  GAMES_PLAYERS,
  GAMES_PLAYERS_BY_ID,
  type GamePlayer,
  type GamePlayerPosition,
  type GameTrophyId,
} from '../../data/gamesPlayers';
import {
  readGameDifficulty,
  recordGameCompletion,
  seededRandom,
  shareGameResult,
  VELOGOAL_SHARE_URL,
  type GameDifficulty,
} from '../../utils/gamesEngine';
import { safeGetJson, safeSetJson } from '../../utils/safeStorage';
import { triggerHaptic } from '../../utils/haptics';
import type { LazyGameComponentProps } from './Top10Game';
import {
  ClubBadge,
  NationBadge,
  ConfettiBurst,
  PlayerAvatar,
  PlayerSearchInput,
  TrophyBadge,
} from './ui';

type LegacyMode = 'daily' | 'unlimited';

interface PersistedDailyLegacyState {
  dateKey: string;
  targetId: string;
  guessedIds: string[];
  recordedCompletion: boolean;
}

interface LegacyRankMeta {
  id: 'legend' | 'expert' | 'solved' | 'missed';
  emoji: string;
  labelPl: string;
  labelEn: string;
  pillClass: string;
}

interface LegacyFeedbackBanner {
  tone: 'hit' | 'miss' | 'info';
  text: string;
}

export const LEGACY_MAX_ATTEMPTS = 6;

export function getLegacyMaxAttempts(difficulty: GameDifficulty = 'medium'): number {
  if (difficulty === 'easy') return 7;
  if (difficulty === 'hard') return 5;
  return 6;
}

function getDailyLegacyStorageKey(difficulty: GameDifficulty): string {
  return difficulty === 'medium'
    ? 'vg_games_legacy_daily_v1'
    : `vg_games_legacy_daily_v1_${difficulty}`;
}

const PLAYED_UNLIMITED_STORAGE_KEY = 'vg_games_legacy_unlimited_played_v1';

/**
 * Rich footballer pool: players with >= 2 major trophies AND >= 2 senior clubs.
 * Guarantees every Legacy Dossier has a deep trophy cabinet and rich club trail.
 */
const RICH_LEGACY_PLAYERS: readonly GamePlayer[] = GAMES_PLAYERS.filter(
  (p) => p.trophies.length >= 2 && p.clubs.length >= 2
);

const LEGACY_POOL: readonly GamePlayer[] =
  RICH_LEGACY_PLAYERS.length > 0 ? RICH_LEGACY_PLAYERS : GAMES_PLAYERS;

function getLegacyPoolForDifficulty(difficulty: GameDifficulty = 'medium'): readonly GamePlayer[] {
  if (difficulty === 'easy') {
    const tier1 = LEGACY_POOL.filter((p) => p.popularityTier === 1);
    return tier1.length >= 15 ? tier1 : LEGACY_POOL;
  }
  if (difficulty === 'medium') {
    const tier12 = LEGACY_POOL.filter((p) => p.popularityTier <= 2);
    return tier12.length >= 25 ? tier12 : LEGACY_POOL;
  }
  return LEGACY_POOL;
}

const LEGACY_TROPHY_ICON: Record<GameTrophyId, string> = {
  ucl: '🏆',
  world_cup: '🏆',
  euro: '🏆',
  copa_america: '🏆',
  ballon_dor: '🏅',
  premier_league: '🏆',
  la_liga: '🏆',
  bundesliga: '🏆',
  serie_a: '🏆',
};

const PRESTIGE_TROPHIES = new Set<GameTrophyId>([
  'ballon_dor',
  'world_cup',
  'ucl',
]);

function formatDateDots(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

export function selectDailyLegacyTarget(
  todayKey: string,
  difficulty: GameDifficulty = 'medium'
): GamePlayer {
  const pool = getLegacyPoolForDifficulty(difficulty);
  const rng = seededRandom(`${todayKey}:legacy:${difficulty}`);
  const index = Math.floor(rng() * pool.length);
  return pool[index] ?? pool[0];
}

function readPlayedUnlimitedIds(): string[] {
  const raw = safeGetJson<unknown>(PLAYED_UNLIMITED_STORAGE_KEY, []);
  if (!Array.isArray(raw)) return [];
  const validIds = new Set(LEGACY_POOL.map((p) => p.id));
  return raw.filter((id): id is string => typeof id === 'string' && validIds.has(id));
}

function savePlayedUnlimitedIds(ids: string[]): void {
  safeSetJson(PLAYED_UNLIMITED_STORAGE_KEY, Array.from(new Set(ids)));
}

function pickUnlimitedLegacyTarget(
  excludeId: string | null,
  playedIds: string[],
  difficulty: GameDifficulty = 'medium'
): { player: GamePlayer; resetHistory: boolean } {
  const poolForDiff = getLegacyPoolForDifficulty(difficulty);
  const playedSet = new Set(playedIds);
  const unplayed = poolForDiff.filter(
    (p) => !playedSet.has(p.id) && p.id !== excludeId
  );

  if (unplayed.length > 0) {
    const picked =
      unplayed[Math.floor(Math.random() * unplayed.length)] ?? unplayed[0];
    return { player: picked, resetHistory: false };
  }

  const fallback = poolForDiff.filter((p) => p.id !== excludeId);
  const pool = fallback.length > 0 ? fallback : poolForDiff;
  const picked = pool[Math.floor(Math.random() * pool.length)] ?? poolForDiff[0];
  return { player: picked, resetHistory: true };
}

function readPersistedDailyLegacy(
  todayKey: string,
  expectedTargetId: string,
  difficulty: GameDifficulty
): PersistedDailyLegacyState | null {
  const maxAttempts = getLegacyMaxAttempts(difficulty);
  const raw = safeGetJson<Partial<PersistedDailyLegacyState> | null>(
    getDailyLegacyStorageKey(difficulty),
    null
  );
  if (!raw || raw.dateKey !== todayKey || raw.targetId !== expectedTargetId) {
    return null;
  }

  const guessedIds = Array.isArray(raw.guessedIds)
    ? Array.from(
        new Set(
          raw.guessedIds.filter(
            (id): id is string =>
              typeof id === 'string' && Boolean(GAMES_PLAYERS_BY_ID[id])
          )
        )
      ).slice(0, maxAttempts)
    : [];

  return {
    dateKey: todayKey,
    targetId: expectedTargetId,
    guessedIds,
    recordedCompletion: Boolean(raw.recordedCompletion),
  };
}

function formatPositionMeta(
  position: GamePlayerPosition,
  lang: Language
): { full: string; short: string } {
  if (lang === 'en') {
    switch (position) {
      case 'GK':
        return { full: 'Goalkeeper', short: 'GK' };
      case 'DEF':
        return { full: 'Defender', short: 'DEF' };
      case 'MID':
        return { full: 'Midfielder', short: 'MID' };
      case 'FWD':
        return { full: 'Forward', short: 'FWD' };
    }
  }
  switch (position) {
    case 'GK':
      return { full: 'Bramkarz', short: 'BR' };
    case 'DEF':
      return { full: 'Obrońca', short: 'OBR' };
    case 'MID':
      return { full: 'Pomocnik', short: 'POM' };
    case 'FWD':
      return { full: 'Napastnik', short: 'NAP' };
  }
}

function formatGoalsApproxRange(goals: number): string {
  if (goals <= 0) return '0';
  if (goals < 25) return '1–25';
  if (goals < 50) return '25–50';
  if (goals < 100) return '50–100';
  const low = Math.floor(goals / 50) * 50;
  return `${low}–${low + 50}`;
}

function formatCapsApproxRange(caps: number): string {
  if (caps <= 0) return '0';
  if (caps < 20) return '1–20';
  const low = Math.floor(caps / 20) * 20;
  return `${low}–${low + 20}`;
}

function formatCareerEra(birthYear: number, lang: Language): string {
  if (birthYear < 1970) {
    return lang === 'pl' ? 'Legenda lat 80./90.' : '80s/90s Legend';
  }
  if (birthYear <= 1979) {
    return lang === 'pl' ? 'Era lat 90. i 2000.' : '90s & 2000s Era';
  }
  if (birthYear <= 1986) {
    return lang === 'pl' ? 'Era lat 2000. i 2010.' : '2000s & 2010s Era';
  }
  if (birthYear <= 1993) {
    return lang === 'pl' ? 'Era lat 2010. i 2020.' : '2010s & 2020s Era';
  }
  if (birthYear <= 1999) {
    return lang === 'pl' ? 'Współczesna gwiazda' : 'Modern Prime Era';
  }
  return lang === 'pl' ? 'Nowa generacja (2020+)' : 'New Generation (2020+)';
}

function formatCurrentLeague(league: string, lang: Language): string {
  if (lang === 'en') {
    if (league === 'Emerytura') return 'Retired';
    if (league === 'Wolny agent') return 'Free Agent';
  }
  return league;
}

function getClubDisplay(clubId: string): {
  name: string;
  shortName: string;
  flag: string;
} {
  const meta = GAME_CLUBS[clubId];
  if (meta) return meta;
  return {
    name: clubId.replace(/_/g, ' '),
    shortName: clubId.slice(0, 3).toUpperCase(),
    flag: '⚽',
  };
}

function formatPlayerInitials(name: string, lang: Language): {
  initials: string;
  note: string | null;
} {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (parts.length <= 1) {
    const word = parts[0] ?? '';
    const letters = Array.from(word);
    const first = (letters[0] ?? '?').toLocaleUpperCase('pl-PL');
    const len = letters.length;
    const plLetters =
      len === 1
        ? '1 litera'
        : len % 10 >= 2 && len % 10 <= 4 && (len % 100 < 10 || len % 100 >= 20)
          ? `${len} litery`
          : `${len} liter`;
    return {
      initials: `${first}.`,
      note:
        lang === 'pl'
          ? `1 człon · ${plLetters}`
          : `1 name · ${len} ${len === 1 ? 'letter' : 'letters'}`,
    };
  }

  const initials = parts
    .map((part) => {
      const first = Array.from(part)[0] ?? '?';
      return `${first.toLocaleUpperCase('pl-PL')}.`;
    })
    .join(' ');

  return { initials, note: null };
}

function getLegacyRank(attemptsUsed: number, won: boolean): LegacyRankMeta {
  if (!won) {
    return {
      id: 'missed',
      emoji: '🔒',
      labelPl: 'Nieodgadnięte',
      labelEn: 'Missed',
      pillClass:
        'bg-[#FF375F]/14 border-[#FF375F]/35 text-[#D70039] dark:text-[#FF6482]',
    };
  }
  if (attemptsUsed === 1) {
    return {
      id: 'legend',
      emoji: '👑',
      labelPl: 'Legenda',
      labelEn: 'Legend',
      pillClass:
        'bg-[#FFB340]/18 border-[#FFB340]/45 text-[#92400E] dark:text-[#FFD685] shadow-[0_0_18px_-8px_rgba(255,179,64,0.85)]',
    };
  }
  if (attemptsUsed <= 3) {
    return {
      id: 'expert',
      emoji: '⭐',
      labelPl: 'Ekspert',
      labelEn: 'Expert',
      pillClass:
        'bg-[#0A84FF]/16 border-[#0A84FF]/40 text-[#0071E3] dark:text-[#5AC8FA]',
    };
  }
  return {
    id: 'solved',
    emoji: '✅',
    labelPl: 'Zgadnięte',
    labelEn: 'Solved',
    pillClass:
      'bg-[#30D158]/16 border-[#30D158]/40 text-[#15803D] dark:text-[#6EE7B7]',
  };
}

function buildLegacyEmojiBar(
  guesses: readonly GamePlayer[],
  targetId: string,
  maxAttempts: number = LEGACY_MAX_ATTEMPTS
): string {
  const slots: string[] = [];
  for (let i = 0; i < maxAttempts; i += 1) {
    const guess = guesses[i];
    if (!guess) {
      slots.push('⬜');
    } else if (guess.id === targetId) {
      slots.push('🟩');
    } else {
      slots.push('🟥');
    }
  }
  return slots.join('');
}

function buildLegacyShareText(params: {
  mode: LegacyMode;
  dateKey: string;
  guesses: readonly GamePlayer[];
  targetId: string;
  won: boolean;
  maxAttempts: number;
  lang: Language;
}): string {
  const { mode, dateKey, guesses, targetId, won, maxAttempts, lang } = params;
  const tag =
    mode === 'daily'
      ? formatDateDots(dateKey)
      : lang === 'pl'
        ? 'Tryb Nieskończony'
        : 'Unlimited Mode';

  const rank = getLegacyRank(guesses.length, won);
  const rankLabel = lang === 'pl' ? rank.labelPl : rank.labelEn;
  const scoreStr = won
    ? `${guesses.length}/${maxAttempts}`
    : `X/${maxAttempts}`;
  const emojiBar = buildLegacyEmojiBar(guesses, targetId, maxAttempts);
  const footer =
    lang === 'pl'
      ? `Zagraj: ${VELOGOAL_SHARE_URL}`
      : `Play: ${VELOGOAL_SHARE_URL}`;

  return `🧬 VeloGoal Legacy (${tag}) — ${scoreStr} · ${rank.emoji} ${rankLabel}\n${emojiBar}\n${footer}`;
}

export const LegacyGame = memo(function LegacyGame({
  lang,
  todayKey,
  difficulty: difficultyProp,
  onNotify,
  onStatsUpdated,
}: LazyGameComponentProps) {
  const difficulty: GameDifficulty = difficultyProp ?? readGameDifficulty();
  const maxAttempts = getLegacyMaxAttempts(difficulty);
  const [mode, setMode] = useState<LegacyMode>('daily');

  const dailyTarget = useMemo(
    () => selectDailyLegacyTarget(todayKey, difficulty),
    [todayKey, difficulty]
  );

  const [unlimitedTarget, setUnlimitedTarget] = useState<GamePlayer>(() => {
    const played = readPlayedUnlimitedIds();
    return pickUnlimitedLegacyTarget(dailyTarget.id, played, difficulty).player;
  });

  const target: GamePlayer = mode === 'daily' ? dailyTarget : unlimitedTarget;

  const initialDaily = useMemo(
    () => readPersistedDailyLegacy(todayKey, dailyTarget.id, difficulty),
    [todayKey, dailyTarget.id, difficulty]
  );

  const [guessedIds, setGuessedIds] = useState<string[]>(
    () => initialDaily?.guessedIds ?? []
  );
  const [recordedCompletion, setRecordedCompletion] = useState<boolean>(
    () => initialDaily?.recordedCompletion ?? false
  );
  const [query, setQuery] = useState<string>('');
  const [feedback, setFeedback] = useState<LegacyFeedbackBanner | null>(null);
  const [lastUnlockedCard, setLastUnlockedCard] = useState<number | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Roll over daily state if Europe/Warsaw date or difficulty changes while mounted
  const activeStateKey = `${todayKey}:${difficulty}`;
  const [loadedStateKey, setLoadedStateKey] = useState<string>(activeStateKey);
  useEffect(() => {
    if (loadedStateKey !== activeStateKey) {
      setQuery('');
      setFeedback(null);
      setLastUnlockedCard(null);
      if (mode === 'daily') {
        const nextDailyTarget = selectDailyLegacyTarget(todayKey, difficulty);
        const saved = readPersistedDailyLegacy(todayKey, nextDailyTarget.id, difficulty);
        setGuessedIds(saved?.guessedIds ?? []);
        setRecordedCompletion(saved?.recordedCompletion ?? false);
      } else {
        const played = readPlayedUnlimitedIds();
        const nextPick = pickUnlimitedLegacyTarget(null, played, difficulty).player;
        setUnlimitedTarget(nextPick);
        setGuessedIds([]);
        setRecordedCompletion(false);
      }
      setLoadedStateKey(activeStateKey);
    }
  }, [loadedStateKey, activeStateKey, todayKey, difficulty, mode]);

  const guesses = useMemo<GamePlayer[]>(() => {
    const list: GamePlayer[] = [];
    for (const id of guessedIds) {
      const player = GAMES_PLAYERS_BY_ID[id];
      if (player) list.push(player);
    }
    return list;
  }, [guessedIds]);

  const guessedIdSet = useMemo(() => new Set(guessedIds), [guessedIds]);
  const isWon = guesses.some((g) => g.id === target.id);
  const isLost = !isWon && guesses.length >= maxAttempts;
  const isGameOver = isWon || isLost;
  const wrongCount = guesses.filter((g) => g.id !== target.id).length;
  const attemptsLeft = Math.max(0, maxAttempts - guesses.length);
  const isFinalChance = !isGameOver && attemptsLeft === 1;

  // Clue unlock progression:
  // Cards 1 & 2 unlocked at start; Card 3 after 1st miss; Card 4 after 2nd;
  // Card 5 after 3rd; Card 6 after 4th (and all unlocked once game ends).
  const unlockedCardsCount = isGameOver
    ? 6
    : Math.min(6, 2 + wrongCount);

  const isCard3Unlocked = isGameOver || wrongCount >= 1;
  const isCard4Unlocked = isGameOver || wrongCount >= 2;
  const isCard5Unlocked = isGameOver || wrongCount >= 3;
  const isCard6Unlocked = isGameOver || wrongCount >= 4;

  // Persist Daily progress & record completion in gamesEngine on finish (guarded by loadedStateKey)
  useEffect(() => {
    if (mode !== 'daily' || loadedStateKey !== activeStateKey) return;

    let nextRecorded = recordedCompletion;
    if (isGameOver && !recordedCompletion) {
      recordGameCompletion('legacy', {
        won: isWon,
        score: isWon ? maxAttempts - guesses.length + 1 : 0,
        maxScore: maxAttempts,
        attempts: guesses.length,
      });
      nextRecorded = true;
      setRecordedCompletion(true);
      onStatsUpdated?.();
    }

    safeSetJson(getDailyLegacyStorageKey(difficulty), {
      dateKey: todayKey,
      targetId: target.id,
      guessedIds,
      recordedCompletion: nextRecorded,
    } satisfies PersistedDailyLegacyState);
  }, [
    mode,
    loadedStateKey,
    activeStateKey,
    todayKey,
    difficulty,
    maxAttempts,
    target.id,
    guessedIds,
    guesses.length,
    isGameOver,
    isWon,
    recordedCompletion,
    onStatsUpdated,
  ]);

  const handleSubmitGuess = useCallback(
    (player: GamePlayer) => {
      if (isGameOver) return;

      if (guessedIdSet.has(player.id)) {
        triggerHaptic(12);
        const dupMsg =
          lang === 'pl'
            ? `${player.name} był już typowany!`
            : `${player.name} has already been guessed!`;
        setFeedback({ tone: 'info', text: dupMsg });
        onNotify?.(dupMsg, 'gold');
        return;
      }

      const isHit = player.id === target.id;
      const nextGuessesCount = guesses.length + 1;
      const nextWrongCount = isHit ? wrongCount : wrongCount + 1;

      triggerHaptic(isHit ? 14 : 18);
      setGuessedIds((prev) => (prev.includes(player.id) ? prev : [...prev, player.id]));
      setQuery('');

      if (isHit) {
        const rank = getLegacyRank(nextGuessesCount, true);
        setLastUnlockedCard(null);
        setFeedback({
          tone: 'hit',
          text:
            lang === 'pl'
              ? `${rank.emoji} Trafiony w ${nextGuessesCount}/${maxAttempts} próbie! Ranga: ${rank.labelPl}.`
              : `${rank.emoji} Solved in ${nextGuessesCount}/${maxAttempts}! Rank: ${rank.labelEn}.`,
        });
      } else if (nextGuessesCount >= maxAttempts) {
        setLastUnlockedCard(null);
        setFeedback({
          tone: 'miss',
          text:
            lang === 'pl'
              ? `Koniec prób! Szukany piłkarz to ${target.name}.`
              : `Out of tries! The mystery footballer was ${target.name}.`,
        });
      } else {
        const newlyUnlocked = nextWrongCount <= 4 ? nextWrongCount + 2 : null;
        setLastUnlockedCard(newlyUnlocked);
        const cardNamesPl: Record<number, string> = {
          3: 'Karta 3: Rok urodzenia i liga',
          4: 'Karta 4: Narodowość',
          5: 'Karta 5: Oś klubów',
          6: 'Karta 6: Inicjały piłkarza',
        };
        const cardNamesEn: Record<number, string> = {
          3: 'Clue 3: Birth year & league',
          4: 'Clue 4: Nationality',
          5: 'Clue 5: Club timeline',
          6: 'Clue 6: Player initials',
        };
        const unlockedHint =
          newlyUnlocked !== null
            ? lang === 'pl'
              ? ` Odblokowano — ${cardNamesPl[newlyUnlocked]}!`
              : ` Unlocked — ${cardNamesEn[newlyUnlocked]}!`
            : lang === 'pl'
              ? ' Ostatnia szansa — wszystkie karty odkryte!'
              : ' Final chance — all clues revealed!';

        setFeedback({
          tone: 'miss',
          text:
            lang === 'pl'
              ? `Pudło (${player.name}).${unlockedHint}`
              : `Miss (${player.name}).${unlockedHint}`,
        });
      }
    },
    [
      isGameOver,
      guessedIdSet,
      lang,
      onNotify,
      target.id,
      target.name,
      guesses.length,
      wrongCount,
      maxAttempts,
    ]
  );

  const startFreshUnlimited = useCallback(
    (excludeId: string | null) => {
      const prevPlayed = readPlayedUnlimitedIds();
      const { player, resetHistory } = pickUnlimitedLegacyTarget(
        excludeId,
        prevPlayed,
        difficulty
      );
      savePlayedUnlimitedIds(
        resetHistory ? [player.id] : [...prevPlayed, player.id]
      );
      setUnlimitedTarget(player);
      setMode('unlimited');
      setGuessedIds([]);
      setRecordedCompletion(false);
      setQuery('');
      setFeedback(null);
      setLastUnlockedCard(null);
    },
    [difficulty]
  );

  const handleSwitchMode = useCallback(
    (nextMode: LegacyMode) => {
      if (nextMode === mode) return;
      triggerHaptic(10);
      setQuery('');
      setFeedback(null);
      setLastUnlockedCard(null);

      if (nextMode === 'daily') {
        const saved = readPersistedDailyLegacy(todayKey, dailyTarget.id, difficulty);
        setMode('daily');
        setGuessedIds(saved?.guessedIds ?? []);
        setRecordedCompletion(saved?.recordedCompletion ?? false);
      } else {
        startFreshUnlimited(dailyTarget.id);
      }
    },
    [mode, todayKey, dailyTarget.id, difficulty, startFreshUnlimited]
  );

  const handleNewUnlimited = useCallback(() => {
    triggerHaptic(12);
    startFreshUnlimited(target.id);
  }, [startFreshUnlimited, target.id]);

  const handleShare = useCallback(async () => {
    triggerHaptic(10);
    const shareText = buildLegacyShareText({
      mode,
      dateKey: todayKey,
      guesses,
      targetId: target.id,
      won: isWon,
      maxAttempts,
      lang,
    });
    await shareGameResult(shareText, onNotify, lang);
  }, [mode, todayKey, guesses, target.id, isWon, maxAttempts, lang, onNotify]);

  const positionMeta = formatPositionMeta(target.position, lang);
  const goalsRange = formatGoalsApproxRange(target.careerGoalsApprox);
  const capsRange = formatCapsApproxRange(target.intlCapsApprox);
  const eraLabel = formatCareerEra(target.birthYear, lang);
  const leagueLabel = formatCurrentLeague(target.currentLeague, lang);
  const initialsMeta = formatPlayerInitials(target.name, lang);
  const rank = getLegacyRank(guesses.length, isWon);
  const emojiBar = buildLegacyEmojiBar(guesses, target.id, maxAttempts);

  return (
    <div className="space-y-5" data-testid="legacy-game">
      <ConfettiBurst active={isWon} />
      {/* Top Header, Mode Switcher & 6-Attempt Progress Strip */}
      <section className="glass-card rounded-[24px] p-4 sm:p-5 space-y-4 relative overflow-hidden">
        <div
          className="pointer-events-none absolute -top-24 -right-20 w-64 h-64 rounded-full bg-[#30D158]/14 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#30D158]/15 border border-[#30D158]/32 flex items-center justify-center text-[#1D9A43] dark:text-[#30D158] shrink-0">
              <Fingerprint className="w-5 h-5" strokeWidth={2.1} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display font-bold text-xl sm:text-2xl text-[#1D1D1F] dark:text-[#F5F5F7] leading-tight">
                {lang === 'pl'
                  ? 'Legacy — Karta Dziedzictwa'
                  : 'Legacy — Heritage Dossier'}
              </h1>
              <p className="text-xs sm:text-[13px] text-[#515154] dark:text-[#A1A1AA] mt-0.5">
                {mode === 'daily'
                  ? lang === 'pl'
                    ? `Wyzwanie dnia · ${formatDateDots(todayKey)} · Odgadnij piłkarza w ${maxAttempts} próbach`
                    : `Daily challenge · ${formatDateDots(todayKey)} · Identify the footballer in ${maxAttempts} tries`
                  : lang === 'pl'
                    ? 'Tryb Nieskończony · każde pudło odkrywa kolejną kartę z akt piłkarza'
                    : 'Unlimited Mode · each miss unlocks the next dossier clue'}
              </p>
            </div>
          </div>

          {/* Daily / Unlimited Mode Segmented Control */}
          <div
            role="group"
            aria-label={lang === 'pl' ? 'Tryb gry' : 'Game mode'}
            className="inline-flex items-center p-1 rounded-2xl bg-black/[0.045] dark:bg-white/[0.06] border border-black/[0.06] dark:border-white/[0.08] self-start sm:self-auto shrink-0"
          >
            <button
              type="button"
              data-testid="legacy-mode-daily"
              onClick={() => handleSwitchMode('daily')}
              aria-pressed={mode === 'daily'}
              className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A84FF] ${
                mode === 'daily'
                  ? 'bg-[#30D158] text-[#051B0D] font-bold shadow-[0_4px_14px_-4px_rgba(48,209,88,0.7)]'
                  : 'text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
              }`}
            >
              <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{lang === 'pl' ? 'Dzienny' : 'Daily'}</span>
            </button>

            <button
              type="button"
              data-testid="legacy-mode-unlimited"
              onClick={() => handleSwitchMode('unlimited')}
              aria-pressed={mode === 'unlimited'}
              className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A84FF] ${
                mode === 'unlimited'
                  ? 'bg-[#30D158] text-[#051B0D] font-bold shadow-[0_4px_14px_-4px_rgba(48,209,88,0.7)]'
                  : 'text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
              }`}
            >
              <InfinityIcon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {lang === 'pl' ? 'Tryb Nieskończony' : 'Unlimited'}
              </span>
            </button>
          </div>
        </div>

        {/* Status Pills + Attempt Track */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-black/[0.06] dark:border-white/[0.07]">
          <div className="flex flex-wrap items-center gap-2">
            <span
              data-testid="legacy-attempts-pill"
              className={`inline-flex items-center px-3 py-1 rounded-full border text-xs font-bold font-mono-num ${
                isFinalChance
                  ? 'bg-[#FF375F]/14 border-[#FF375F]/38 text-[#D70039] dark:text-[#FF6482]'
                  : 'apple-meta-tag border-transparent'
              }`}
            >
              {lang === 'pl' ? 'Próba:' : 'Attempt:'} {guesses.length}/{maxAttempts}
            </span>

            <span
              data-testid="legacy-clues-pill"
              className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#30D158]/14 border border-[#30D158]/32 text-[#1D9A43] dark:text-[#30D158] text-xs font-bold font-mono-num"
            >
              <Sparkles className="w-3 h-3" aria-hidden="true" />
              <span>
                {lang === 'pl' ? 'Karty:' : 'Clues:'} {unlockedCardsCount}/6
              </span>
            </span>

            {/* Visual Attempt Dots */}
            <div
              className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-black/[0.035] dark:bg-white/[0.045] border border-black/[0.06] dark:border-white/[0.08]"
              aria-label={
                lang === 'pl'
                  ? `Postęp prób: ${guesses.length} z ${maxAttempts}`
                  : `Attempt progress: ${guesses.length} of ${maxAttempts}`
              }
            >
              {Array.from({ length: maxAttempts }).map((_, idx) => {
                const g = guesses[idx];
                const slotClass = !g
                  ? 'bg-black/[0.12] dark:bg-white/[0.16]'
                  : g.id === target.id
                    ? 'bg-[#30D158] shadow-[0_0_8px_rgba(48,209,88,0.85)]'
                    : 'bg-[#FF375F] shadow-[0_0_8px_rgba(255,55,95,0.65)]';
                return (
                  <span
                    key={idx}
                    className={`w-2.5 h-2.5 rounded-full transition-all duration-300 ${slotClass}`}
                    aria-hidden="true"
                  />
                );
              })}
            </div>
          </div>

          {mode === 'unlimited' && (
            <button
              type="button"
              data-testid="legacy-new-unlimited-btn"
              onClick={handleNewUnlimited}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 rounded-full bg-black/[0.05] hover:bg-black/[0.09] dark:bg-white/[0.07] dark:hover:bg-white/[0.13] border border-black/[0.06] dark:border-white/[0.10] text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] transition-all active:scale-[0.97] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A84FF]"
            >
              <Shuffle className="w-3.5 h-3.5 text-[#30D158]" aria-hidden="true" />
              <span>{lang === 'pl' ? 'Nowy piłkarz' : 'New player'}</span>
            </button>
          )}
        </div>
      </section>

      {/* End-of-Game Summary & Viral Share Card (shown prominently on finish) */}
      {isGameOver && (
        <motion.section
          initial={{ opacity: 0, y: 10, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.28, ease: 'easeOut' }}
          data-testid="legacy-summary-card"
          className="max-w-3xl mx-auto glass-card rounded-[24px] p-5 sm:p-6 space-y-4 relative overflow-hidden"
        >
          <div
            className={`pointer-events-none absolute -top-20 -right-16 w-60 h-60 rounded-full blur-3xl ${
              isWon ? 'bg-[#30D158]/20' : 'bg-[#FF375F]/18'
            }`}
            aria-hidden="true"
          />

          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  data-testid="legacy-rank-badge"
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-extrabold tracking-wide ${rank.pillClass}`}
                >
                  <span aria-hidden="true">{rank.emoji}</span>
                  <span>{lang === 'pl' ? rank.labelPl : rank.labelEn}</span>
                </span>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full apple-meta-tag font-mono-num text-[11px] font-bold">
                  {isWon
                    ? `${guesses.length}/${maxAttempts}`
                    : `X/${maxAttempts}`}
                </span>
              </div>

              <div className="flex items-center gap-3.5 min-w-0">
                <PlayerAvatar player={target} size="lg" />
                <div className="min-w-0 space-y-1">
                  <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#1D1D1F] dark:text-[#F5F5F7] leading-tight flex items-center gap-2 flex-wrap">
                    <NationBadge nationality={target.nationality} size="sm" lang={lang} />
                    <span className="truncate">{target.name}</span>
                  </h2>

                  <p className="text-xs sm:text-sm text-[#515154] dark:text-[#A1A1AA]">
                    {positionMeta.full} · {target.birthYear} · {leagueLabel} ·{' '}
                    {lang === 'pl'
                      ? `~${target.careerGoalsApprox} goli · ~${target.intlCapsApprox} meczów w kadrze`
                      : `~${target.careerGoalsApprox} goals · ~${target.intlCapsApprox} caps`}
                  </p>
                </div>
              </div>
            </div>

            {/* Clean Emoji Progress Preview */}
            <div
              data-testid="legacy-emoji-progress"
              className="px-4 py-3 rounded-2xl bg-black/[0.04] dark:bg-white/[0.05] border border-black/[0.06] dark:border-white/[0.08] text-center self-start sm:self-center shrink-0 space-y-1"
            >
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#6E6E73] dark:text-[#8E8E93]">
                {lang === 'pl' ? 'Twój wynik' : 'Your result'}
              </p>
              <p className="text-base sm:text-lg tracking-[0.18em] leading-none">
                {emojiBar}
              </p>
            </div>
          </div>

          {/* Rank Legend + Actions */}
          <div className="relative z-10 flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              data-testid="legacy-share-btn"
              onClick={() => void handleShare()}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-full bg-[#0A84FF] hover:bg-[#0071E3] dark:hover:bg-[#2997FF] text-white text-xs sm:text-sm font-semibold shadow-[0_8px_22px_-8px_rgba(10,132,255,0.75)] transition-all active:scale-[0.97] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A84FF]"
            >
              <Share2 className="w-4 h-4" aria-hidden="true" />
              <span>{lang === 'pl' ? 'Udostępnij wynik' : 'Share result'}</span>
            </button>

            <button
              type="button"
              data-testid="legacy-play-unlimited-btn"
              onClick={handleNewUnlimited}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-full bg-[#30D158]/16 hover:bg-[#30D158]/24 border border-[#30D158]/40 text-[#15803D] dark:text-[#6EE7B7] text-xs sm:text-sm font-bold transition-all active:scale-[0.97] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#30D158]"
            >
              <Shuffle className="w-4 h-4" aria-hidden="true" />
              <span>
                {mode === 'daily'
                  ? lang === 'pl'
                    ? 'Zagraj w Trybie Nieskończonym'
                    : 'Play Unlimited Mode'
                  : lang === 'pl'
                    ? 'Następny piłkarz'
                    : 'Next player'}
              </span>
            </button>
          </div>
        </motion.section>
      )}

      {/* KARTA DZIEDZICTWA (LEGACY DOSSIER) — 6 Progressive Clue Tiles */}
      <section
        data-testid="legacy-dossier"
        className="max-w-3xl mx-auto glass-card rounded-[26px] p-4 sm:p-5 space-y-4 relative overflow-hidden"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <PlayerAvatar
              player={target}
              size="md"
              silhouette={!isGameOver}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <Award className="w-4 h-4 text-[#FFB340] shrink-0" aria-hidden="true" />
                <h2 className="font-display font-bold text-sm sm:text-base uppercase tracking-wider text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                  {lang === 'pl'
                    ? 'Karta Dziedzictwa (Legacy Dossier)'
                    : 'Legacy Dossier'}
                </h2>
              </div>
              <p className="text-[11px] font-semibold text-[#6E6E73] dark:text-[#8E8E93]">
                {isGameOver
                  ? lang === 'pl'
                    ? `Akta odtajnione: ${target.name}`
                    : `Declassified: ${target.name}`
                  : lang === 'pl'
                    ? 'Każde pudło odblokowuje kolejną kartę'
                    : 'Each miss unlocks the next clue tile'}
              </p>
            </div>
          </div>
        </div>

        {/* 6 Clue Tiles Grid (2 cols on sm+, 1 col on compact mobile) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* KARTA 1 (Start): Career Goals + Intl Caps (approx ranges) + Position */}
          <div
            data-testid="legacy-clue-1"
            data-unlocked="true"
            className="rounded-2xl p-3.5 sm:p-4 bg-white/75 dark:bg-[#11141E]/85 border border-black/[0.08] dark:border-white/[0.11] space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-6 h-6 rounded-lg bg-[#30D158]/16 border border-[#30D158]/35 text-[#15803D] dark:text-[#30D158] font-mono-num text-[11px] font-extrabold flex items-center justify-center shrink-0">
                  01
                </span>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                  {lang === 'pl' ? 'Dorobek i pozycja' : 'Career Output & Role'}
                </h3>
              </div>
              <BarChart3 className="w-3.5 h-3.5 text-[#30D158] shrink-0" aria-hidden="true" />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl px-2.5 py-2 bg-black/[0.035] dark:bg-white/[0.05] border border-black/[0.06] dark:border-white/[0.08] text-center">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-[#6E6E73] dark:text-[#8E8E93]">
                  {lang === 'pl' ? 'Pozycja' : 'Position'}
                </p>
                <p className="font-mono-num text-sm font-extrabold text-[#1D1D1F] dark:text-[#F5F5F7] mt-0.5">
                  {positionMeta.short}
                </p>
                <p className="text-[10px] font-medium text-[#515154] dark:text-[#A1A1AA] truncate">
                  {positionMeta.full}
                </p>
              </div>

              <div className="rounded-xl px-2.5 py-2 bg-black/[0.035] dark:bg-white/[0.05] border border-black/[0.06] dark:border-white/[0.08] text-center">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-[#6E6E73] dark:text-[#8E8E93]">
                  {lang === 'pl' ? 'Gole (ok.)' : 'Goals'}
                </p>
                <p className="font-mono-num text-sm font-extrabold text-[#1D1D1F] dark:text-[#F5F5F7] mt-0.5">
                  {goalsRange}
                </p>
                <p className="text-[10px] font-medium text-[#515154] dark:text-[#A1A1AA]">
                  {lang === 'pl' ? 'w karierze' : 'career'}
                </p>
              </div>

              <div className="rounded-xl px-2.5 py-2 bg-black/[0.035] dark:bg-white/[0.05] border border-black/[0.06] dark:border-white/[0.08] text-center">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-[#6E6E73] dark:text-[#8E8E93]">
                  {lang === 'pl' ? 'Kadra (ok.)' : 'Intl Caps'}
                </p>
                <p className="font-mono-num text-sm font-extrabold text-[#1D1D1F] dark:text-[#F5F5F7] mt-0.5">
                  {capsRange}
                </p>
                <p className="text-[10px] font-medium text-[#515154] dark:text-[#A1A1AA]">
                  {lang === 'pl' ? 'występów' : 'matches'}
                </p>
              </div>
            </div>
          </div>

          {/* KARTA 2 (Start): Trophy Cabinet */}
          <div
            data-testid="legacy-clue-2"
            data-unlocked="true"
            className="rounded-2xl p-3.5 sm:p-4 bg-white/75 dark:bg-[#11141E]/85 border border-[#FFB340]/28 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-6 h-6 rounded-lg bg-[#FFB340]/18 border border-[#FFB340]/40 text-[#92400E] dark:text-[#FFD685] font-mono-num text-[11px] font-extrabold flex items-center justify-center shrink-0">
                  02
                </span>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                  {lang === 'pl' ? 'Gablota trofeów' : 'Trophy Cabinet'}
                </h3>
              </div>
              <Trophy className="w-3.5 h-3.5 text-[#FFB340] shrink-0" aria-hidden="true" />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {target.trophies.map((trophyId) => {
                const labelMeta = GAME_TROPHY_LABELS[trophyId];
                const isPrestige = PRESTIGE_TROPHIES.has(trophyId);
                return (
                  <span
                    key={trophyId}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-xs font-bold ${
                      isPrestige
                        ? 'bg-[#FFB340]/16 dark:bg-[#FFB340]/14 border-[#FFB340]/42 text-[#92400E] dark:text-[#FFD685]'
                        : 'bg-black/[0.04] dark:bg-white/[0.06] border-black/[0.08] dark:border-white/[0.11] text-[#1D1D1F] dark:text-[#E5E5EA]'
                    }`}
                  >
                    <TrophyBadge trophyId={trophyId} size="xs" lang={lang} />
                    <span>{lang === 'pl' ? labelMeta.pl : labelMeta.en}</span>
                  </span>
                );
              })}
            </div>
          </div>

          {/* KARTA 3 (Po 1. błędzie): Birth Year / Era + Current League */}
          <motion.div
            layout="position"
            initial={false}
            animate={
              lastUnlockedCard === 3
                ? { scale: [0.97, 1.01, 1], opacity: 1 }
                : { scale: 1, opacity: 1 }
            }
            transition={{ duration: 0.28, ease: 'easeOut' }}
            data-testid="legacy-clue-3"
            data-unlocked={isCard3Unlocked ? 'true' : 'false'}
            className={`rounded-2xl p-3.5 sm:p-4 border transition-colors ${
              isCard3Unlocked
                ? `bg-white/75 dark:bg-[#11141E]/85 border-black/[0.08] dark:border-white/[0.11] space-y-3 ${
                    lastUnlockedCard === 3 ? 'ring-1 ring-[#30D158]/50' : ''
                  }`
                : 'bg-black/[0.025] dark:bg-white/[0.025] border-dashed border-black/[0.10] dark:border-white/[0.11] flex flex-col justify-between gap-2'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`w-6 h-6 rounded-lg font-mono-num text-[11px] font-extrabold flex items-center justify-center shrink-0 border ${
                    isCard3Unlocked
                      ? 'bg-[#0A84FF]/16 border-[#0A84FF]/38 text-[#0071E3] dark:text-[#5AC8FA]'
                      : 'bg-black/[0.05] dark:bg-white/[0.06] border-black/[0.08] dark:border-white/[0.10] text-[#86868B] dark:text-[#636366]'
                  }`}
                >
                  03
                </span>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                  {lang === 'pl' ? 'Era i aktualna liga' : 'Era & Current League'}
                </h3>
              </div>
              {isCard3Unlocked ? (
                <Calendar className="w-3.5 h-3.5 text-[#0A84FF] shrink-0" aria-hidden="true" />
              ) : (
                <Lock className="w-3.5 h-3.5 text-[#86868B] dark:text-[#636366] shrink-0" aria-hidden="true" />
              )}
            </div>

            {isCard3Unlocked ? (
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-xl px-3 py-2 bg-black/[0.035] dark:bg-white/[0.05] border border-black/[0.06] dark:border-white/[0.08]">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-[#6E6E73] dark:text-[#8E8E93]">
                    {lang === 'pl' ? 'Rocznik / Era' : 'Born / Era'}
                  </p>
                  <p className="font-mono-num text-base font-extrabold text-[#1D1D1F] dark:text-[#F5F5F7] mt-0.5">
                    {target.birthYear}
                  </p>
                  <p className="text-[11px] font-medium text-[#515154] dark:text-[#A1A1AA] truncate">
                    {eraLabel}
                  </p>
                </div>

                <div className="rounded-xl px-3 py-2 bg-black/[0.035] dark:bg-white/[0.05] border border-black/[0.06] dark:border-white/[0.08]">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-[#6E6E73] dark:text-[#8E8E93]">
                    {lang === 'pl' ? 'Liga / Status' : 'League / Status'}
                  </p>
                  <p className="font-display text-sm font-bold text-[#1D1D1F] dark:text-[#F5F5F7] mt-1 leading-snug">
                    {leagueLabel}
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] flex items-center gap-1.5 py-1">
                <Lock className="w-3 h-3 shrink-0 opacity-75" aria-hidden="true" />
                <span>
                  {lang === 'pl'
                    ? 'Odblokuje się po 1. błędzie'
                    : 'Unlocks after 1st wrong guess'}
                </span>
              </p>
            )}
          </motion.div>

          {/* KARTA 4 (Po 2. błędzie): Nationality (Flag + Country) */}
          <motion.div
            layout="position"
            initial={false}
            animate={
              lastUnlockedCard === 4
                ? { scale: [0.97, 1.01, 1], opacity: 1 }
                : { scale: 1, opacity: 1 }
            }
            transition={{ duration: 0.28, ease: 'easeOut' }}
            data-testid="legacy-clue-4"
            data-unlocked={isCard4Unlocked ? 'true' : 'false'}
            className={`rounded-2xl p-3.5 sm:p-4 border transition-colors ${
              isCard4Unlocked
                ? `bg-white/75 dark:bg-[#11141E]/85 border-black/[0.08] dark:border-white/[0.11] space-y-3 ${
                    lastUnlockedCard === 4 ? 'ring-1 ring-[#30D158]/50' : ''
                  }`
                : 'bg-black/[0.025] dark:bg-white/[0.025] border-dashed border-black/[0.10] dark:border-white/[0.11] flex flex-col justify-between gap-2'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`w-6 h-6 rounded-lg font-mono-num text-[11px] font-extrabold flex items-center justify-center shrink-0 border ${
                    isCard4Unlocked
                      ? 'bg-[#BF5AF2]/16 border-[#BF5AF2]/38 text-[#9A34D1] dark:text-[#D896FF]'
                      : 'bg-black/[0.05] dark:bg-white/[0.06] border-black/[0.08] dark:border-white/[0.10] text-[#86868B] dark:text-[#636366]'
                  }`}
                >
                  04
                </span>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                  {lang === 'pl' ? 'Narodowość' : 'Nationality'}
                </h3>
              </div>
              {isCard4Unlocked ? (
                <Flag className="w-3.5 h-3.5 text-[#BF5AF2] shrink-0" aria-hidden="true" />
              ) : (
                <Lock className="w-3.5 h-3.5 text-[#86868B] dark:text-[#636366] shrink-0" aria-hidden="true" />
              )}
            </div>

            {isCard4Unlocked ? (
              <div className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 bg-black/[0.035] dark:bg-white/[0.05] border border-black/[0.06] dark:border-white/[0.08]">
                <NationBadge nationality={target.nationality} size="lg" lang={lang} />
                <div className="min-w-0">
                  <p className="font-display font-bold text-base sm:text-lg text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                    {lang === 'pl'
                      ? target.nationality.namePl
                      : target.nationality.nameEn}
                  </p>
                  <p className="font-mono-num text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73] dark:text-[#8E8E93]">
                    {target.nationality.code}
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] flex items-center gap-1.5 py-1">
                <Lock className="w-3 h-3 shrink-0 opacity-75" aria-hidden="true" />
                <span>
                  {lang === 'pl'
                    ? 'Odblokuje się po 2. błędzie'
                    : 'Unlocks after 2nd wrong guess'}
                </span>
              </p>
            )}
          </motion.div>

          {/* KARTA 5 (Po 3. błędzie): Career Clubs Timeline (full-width on sm+) */}
          <motion.div
            layout="position"
            initial={false}
            animate={
              lastUnlockedCard === 5
                ? { scale: [0.98, 1.01, 1], opacity: 1 }
                : { scale: 1, opacity: 1 }
            }
            transition={{ duration: 0.28, ease: 'easeOut' }}
            data-testid="legacy-clue-5"
            data-unlocked={isCard5Unlocked ? 'true' : 'false'}
            className={`sm:col-span-2 rounded-2xl p-3.5 sm:p-4 border transition-colors ${
              isCard5Unlocked
                ? `bg-white/75 dark:bg-[#11141E]/85 border-black/[0.08] dark:border-white/[0.11] space-y-3 ${
                    lastUnlockedCard === 5 ? 'ring-1 ring-[#30D158]/50' : ''
                  }`
                : 'bg-black/[0.025] dark:bg-white/[0.025] border-dashed border-black/[0.10] dark:border-white/[0.11] flex flex-col sm:flex-row sm:items-center justify-between gap-2'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`w-6 h-6 rounded-lg font-mono-num text-[11px] font-extrabold flex items-center justify-center shrink-0 border ${
                    isCard5Unlocked
                      ? 'bg-[#5AC8FA]/16 border-[#5AC8FA]/38 text-[#0284C7] dark:text-[#64D2FF]'
                      : 'bg-black/[0.05] dark:bg-white/[0.06] border-black/[0.08] dark:border-white/[0.10] text-[#86868B] dark:text-[#636366]'
                  }`}
                >
                  05
                </span>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                  {lang === 'pl' ? 'Kluby w karierze' : 'Career Club Timeline'}
                </h3>
              </div>
              {isCard5Unlocked && (
                <Shield className="w-3.5 h-3.5 text-[#5AC8FA] shrink-0" aria-hidden="true" />
              )}
            </div>

            {isCard5Unlocked ? (
              <ol
                role="list"
                className="flex flex-wrap items-center gap-1.5 sm:gap-2"
              >
                {target.clubs.map((clubId, idx) => {
                  const club = getClubDisplay(clubId);
                  return (
                    <li
                      key={`${clubId}-${idx}`}
                      className="inline-flex items-center gap-1.5 sm:gap-2"
                    >
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-black/[0.04] dark:bg-white/[0.065] border border-black/[0.08] dark:border-white/[0.11] text-xs font-bold text-[#1D1D1F] dark:text-[#F5F5F7]">
                        <span className="font-mono-num text-[10px] text-[#6E6E73] dark:text-[#8E8E93]">
                          {idx + 1}.
                        </span>
                        <ClubBadge clubId={clubId} size="xs" name={club.name} />
                        <span>{club.name}</span>
                      </span>
                      {idx < target.clubs.length - 1 && (
                        <ArrowRight
                          className="w-3.5 h-3.5 text-[#86868B] dark:text-[#636366] shrink-0"
                          aria-hidden="true"
                        />
                      )}
                    </li>
                  );
                })}
              </ol>
            ) : (
              <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] flex items-center gap-1.5">
                <Lock className="w-3 h-3 shrink-0 opacity-75" aria-hidden="true" />
                <span>
                  {lang === 'pl'
                    ? 'Odblokuje się po 3. błędzie'
                    : 'Unlocks after 3rd wrong guess'}
                </span>
              </p>
            )}
          </motion.div>

          {/* KARTA 6 (Po 4. błędzie): Player Initials + Last Chance */}
          <motion.div
            layout="position"
            initial={false}
            animate={
              lastUnlockedCard === 6
                ? { scale: [0.98, 1.015, 1], opacity: 1 }
                : { scale: 1, opacity: 1 }
            }
            transition={{ duration: 0.28, ease: 'easeOut' }}
            data-testid="legacy-clue-6"
            data-unlocked={isCard6Unlocked ? 'true' : 'false'}
            className={`sm:col-span-2 rounded-2xl p-3.5 sm:p-4 border transition-colors ${
              isCard6Unlocked
                ? `bg-[#FF375F]/[0.07] dark:bg-[#FF375F]/[0.10] border-[#FF375F]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    lastUnlockedCard === 6 ? 'ring-1 ring-[#FF375F]/55' : ''
                  }`
                : 'bg-black/[0.025] dark:bg-white/[0.025] border-dashed border-black/[0.10] dark:border-white/[0.11] flex flex-col sm:flex-row sm:items-center justify-between gap-2'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-6 h-6 rounded-lg font-mono-num text-[11px] font-extrabold flex items-center justify-center shrink-0 border ${
                  isCard6Unlocked
                    ? 'bg-[#FF375F]/18 border-[#FF375F]/42 text-[#D70039] dark:text-[#FF6482]'
                    : 'bg-black/[0.05] dark:bg-white/[0.06] border-black/[0.08] dark:border-white/[0.10] text-[#86868B] dark:text-[#636366]'
                }`}
              >
                06
              </span>
              <div className="min-w-0">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                  {lang === 'pl'
                    ? 'Inicjały piłkarza · Ostatnia szansa'
                    : 'Player Initials · Final Clue'}
                </h3>
                {isCard6Unlocked && !isGameOver && (
                  <p className="text-[11px] font-semibold text-[#D70039] dark:text-[#FF6482]">
                    {isFinalChance
                      ? lang === 'pl'
                        ? 'Ostatnia próba! Wykorzystaj wszystkie karty.'
                        : 'Final attempt! Use every dossier clue.'
                      : lang === 'pl'
                        ? `Zostały ${attemptsLeft} próby — ostatnia wskazówka odblokowana!`
                        : `${attemptsLeft} tries left — final clue unlocked!`}
                  </p>
                )}
              </div>
            </div>

            {isCard6Unlocked ? (
              <div className="flex items-center gap-2.5 self-start sm:self-center">
                <KeyRound
                  className="w-4 h-4 text-[#FF375F] shrink-0"
                  aria-hidden="true"
                />
                <span
                  data-testid="legacy-initials-value"
                  className="px-3.5 py-1.5 rounded-xl bg-white/80 dark:bg-[#141620] border border-[#FF375F]/35 font-mono-num text-lg sm:text-xl font-black tracking-[0.22em] text-[#1D1D1F] dark:text-[#F5F5F7]"
                >
                  {initialsMeta.initials}
                </span>
                {initialsMeta.note && (
                  <span className="text-[11px] font-semibold text-[#515154] dark:text-[#A1A1AA]">
                    ({initialsMeta.note})
                  </span>
                )}
              </div>
            ) : (
              <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] flex items-center gap-1.5">
                <Lock className="w-3 h-3 shrink-0 opacity-75" aria-hidden="true" />
                <span>
                  {lang === 'pl'
                    ? 'Odblokuje się po 4. błędzie'
                    : 'Unlocks after 4th wrong guess'}
                </span>
              </p>
            )}
          </motion.div>
        </div>
      </section>

      {/* Fast Visual Autocomplete Picker + Feedback */}
      {!isGameOver && (
        <div className="max-w-3xl mx-auto space-y-2.5 relative z-20">
          <PlayerSearchInput
            lang={lang}
            value={query}
            onValueChange={setQuery}
            onSelectPlayer={handleSubmitGuess}
            inputRef={searchInputRef}
            inputName="legacy-player-guess"
            inputTestId="legacy-search-input"
            optionTestIdPrefix="legacy-option-"
            accent="emerald"
            maxResults={7}
            hideSpoilers
            showPositionHint={difficulty === 'easy'}
            label={
              lang === 'pl'
                ? 'Kogo opisuje ta Karta Dziedzictwa?'
                : 'Who does this Legacy Dossier describe?'
            }
            placeholder={
              lang === 'pl'
                ? 'Wpisz nazwisko piłkarza… (np. Lewandowski, Messi, Modrić)'
                : 'Type footballer name… (e.g. Lewandowski, Messi, Modrić)'
            }
            getPlayerMeta={(player) => {
              const alreadyGuessed = guessedIdSet.has(player.id);
              return {
                disabled: alreadyGuessed,
                badgeLabel: alreadyGuessed
                  ? lang === 'pl'
                    ? 'Sprawdzony'
                    : 'Tried'
                  : lang === 'pl'
                    ? 'Typuj'
                    : 'Guess',
                badgeTone: alreadyGuessed ? 'muted' : 'accent',
              };
            }}
          />

          {/* Live Feedback Banner */}
          {feedback && (
            <div
              role="status"
              aria-live="polite"
              data-testid="legacy-feedback"
              className={`px-3.5 py-2.5 rounded-2xl border text-xs font-semibold flex items-center gap-2 ${
                feedback.tone === 'hit'
                  ? 'bg-[#30D158]/14 border-[#30D158]/35 text-[#15803D] dark:text-[#6EE7B7]'
                  : feedback.tone === 'miss'
                    ? 'bg-[#FF375F]/12 border-[#FF375F]/35 text-[#D70039] dark:text-[#FF6482]'
                    : 'bg-[#FFB340]/14 border-[#FFB340]/38 text-[#92400E] dark:text-[#FFD685]'
              }`}
            >
              {feedback.tone === 'hit' ? (
                <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2.8} aria-hidden="true" />
              ) : (
                <X className="w-3.5 h-3.5 shrink-0" strokeWidth={2.6} aria-hidden="true" />
              )}
              <span className="leading-snug">{feedback.text}</span>
            </div>
          )}
        </div>
      )}

      {/* Previous Guesses Strip (Subtle Red Badges for Misses, Green for Hit) */}
      {guesses.length > 0 && (
        <section
          data-testid="legacy-guesses-list"
          className="max-w-3xl mx-auto glass-card rounded-[20px] p-3.5 sm:p-4 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#6E6E73] dark:text-[#8E8E93]">
              {lang === 'pl'
                ? `Twoje typy (${guesses.length}/${maxAttempts})`
                : `Your guesses (${guesses.length}/${maxAttempts})`}
            </p>
            <span className="font-mono-num text-[11px] text-[#6E6E73] dark:text-[#8E8E93] hidden sm:inline">
              👑 1/{maxAttempts} · ⭐ 2–3/{maxAttempts} · ✅ 4–{maxAttempts}/{maxAttempts}
            </span>
          </div>

          <ul role="list" className="flex flex-wrap gap-2">
            {guesses.map((player, idx) => {
              const isHit = player.id === target.id;
              return (
                <motion.li
                  key={`${player.id}-${idx}`}
                  initial={{ opacity: 0, scale: 0.92 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.2 }}
                  data-testid={`legacy-guess-badge-${idx}`}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold ${
                    isHit
                      ? 'bg-[#30D158]/16 border-[#30D158]/40 text-[#15803D] dark:text-[#6EE7B7]'
                      : 'bg-[#FF375F]/10 border-[#FF375F]/28 text-[#D70039] dark:text-[#FF6482]'
                  }`}
                >
                  <span className="font-mono-num text-[10px] opacity-75">
                    #{idx + 1}
                  </span>
                  {isHit ? (
                    <Check
                      className="w-3.5 h-3.5 shrink-0"
                      strokeWidth={2.8}
                      aria-hidden="true"
                    />
                  ) : (
                    <X
                      className="w-3 h-3 shrink-0 opacity-80"
                      strokeWidth={2.6}
                      aria-hidden="true"
                    />
                  )}
                  <NationBadge nationality={player.nationality} size="xs" lang={lang} />
                  <span>{player.name}</span>
                </motion.li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Subtle Legacy Rank Guide Footer (while playing) */}
      {!isGameOver && (
        <div className="max-w-3xl mx-auto flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 px-2 text-[11px] font-semibold text-[#6E6E73] dark:text-[#8E8E93]">
          <span className="inline-flex items-center gap-1">
            <Crown className="w-3 h-3 text-[#FFB340]" aria-hidden="true" />
            <span>
              1/{maxAttempts} = {lang === 'pl' ? 'Legenda' : 'Legend'}
            </span>
          </span>
          <span className="inline-flex items-center gap-1">
            <Star className="w-3 h-3 text-[#0A84FF]" aria-hidden="true" />
            <span>
              2–3/{maxAttempts} = {lang === 'pl' ? 'Ekspert' : 'Expert'}
            </span>
          </span>
          <span className="inline-flex items-center gap-1">
            <Check className="w-3 h-3 text-[#30D158]" aria-hidden="true" />
            <span>
              4–{maxAttempts}/{maxAttempts} = {lang === 'pl' ? 'Zgadnięte' : 'Solved'}
            </span>
          </span>
        </div>
      )}
    </div>
  );
});

export default LegacyGame;
