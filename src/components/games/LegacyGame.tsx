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
  Flag,
  KeyRound,
  Lock,
  Shield,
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
  getPlayerPrimarySurname,
  getPlayerSurnameHint,
  readGameDifficulty,
  recordGameCompletion,
  seededRandom,
  shareGameResult,
  VELOGOAL_SHARE_URL,
  writeGameDifficulty,
  type GameDifficulty,
} from '../../utils/gamesEngine';
import { filterPlayersByDifficulty } from '../../utils/gamesDifficulty';
import { safeGetJson, safeSetJson } from '../../utils/safeStorage';
import { triggerHaptic } from '../../utils/haptics';
import type { LazyGameComponentProps } from './Top10Game';
import {
  ClubBadge,
  ConfettiBurst,
  DifficultySelector,
  GameArena,
  LeagueBadge,
  NationBadge,
  PlayerAvatar,
  PlayerSearchInput,
  ShareResultBar,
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
  return `vg_games_legacy_daily_v2_${difficulty}`;
}

const PLAYED_UNLIMITED_STORAGE_KEY = 'vg_games_legacy_unlimited_played_v1';

/**
 * Rich footballer pool: players with >= 2 major trophies AND >= 2 senior clubs.
 * Guarantees every Legacy Dossier has a deep metallic Trophy Cabinet and rich ClubBadge strip.
 */
const RICH_LEGACY_PLAYERS: readonly GamePlayer[] = GAMES_PLAYERS.filter(
  (p) => p.trophies.length >= 2 && p.clubs.length >= 2
);

const LEGACY_POOL: readonly GamePlayer[] =
  RICH_LEGACY_PLAYERS.length > 0 ? RICH_LEGACY_PLAYERS : GAMES_PLAYERS;

function getLegacyPoolForDifficulty(
  difficulty: GameDifficulty = 'medium'
): readonly GamePlayer[] {
  const filtered = filterPlayersByDifficulty(LEGACY_POOL, difficulty);
  return filtered.length >= 15 ? filtered : LEGACY_POOL;
}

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

/**
 * Uses canonical `getPlayerSurnameHint` so "Cristiano Ronaldo" ALWAYS shows "R..." (NEVER "C...").
 */
function formatSurnameClue(name: string, lang: Language): {
  hint: string;
  note: string;
} {
  const hint = getPlayerSurnameHint(name);
  const surname = getPlayerPrimarySurname(name);
  const len = Array.from(surname.replace(/\s+/g, '')).length;
  const plLetters =
    len === 1
      ? '1 litera'
      : len % 10 >= 2 && len % 10 <= 4 && (len % 100 < 10 || len % 100 >= 20)
        ? `${len} litery`
        : `${len} liter`;

  return {
    hint,
    note:
      lang === 'pl'
        ? `nazwisko · ${plLetters}`
        : `surname · ${len} ${len === 1 ? 'letter' : 'letters'}`,
  };
}

function getLegacyRank(attemptsUsed: number, won: boolean): LegacyRankMeta {
  if (!won) {
    return {
      id: 'missed',
      emoji: '🔒',
      labelPl: 'Nieodgadnięte',
      labelEn: 'Missed',
      pillClass:
        'bg-rose-500/18 border-rose-400/50 text-rose-700 dark:text-rose-200',
    };
  }
  if (attemptsUsed === 1) {
    return {
      id: 'legend',
      emoji: '👑',
      labelPl: 'Legenda',
      labelEn: 'Legend',
      pillClass:
        'bg-amber-400/20 border-amber-400/55 text-amber-800 dark:text-amber-200 shadow-[0_0_18px_-6px_rgba(251,191,36,0.85)]',
    };
  }
  if (attemptsUsed <= 3) {
    return {
      id: 'expert',
      emoji: '⭐',
      labelPl: 'Ekspert',
      labelEn: 'Expert',
      pillClass:
        'bg-cyan-400/18 border-cyan-400/50 text-cyan-800 dark:text-cyan-200',
    };
  }
  return {
    id: 'solved',
    emoji: '✅',
    labelPl: 'Zgadnięte',
    labelEn: 'Solved',
    pillClass:
      'bg-emerald-500/18 border-emerald-400/50 text-emerald-800 dark:text-emerald-200',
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
  onDifficultyChange,
  onNotify,
  onStatsUpdated,
}: LazyGameComponentProps) {
  const [localDifficulty, setLocalDifficulty] = useState<GameDifficulty>(() =>
    readGameDifficulty()
  );
  const difficulty: GameDifficulty = difficultyProp ?? localDifficulty;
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

  // Cleanly roll over / reset when Warsaw date or difficulty changes while mounted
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

  const handleDifficultySelect = useCallback(
    (next: GameDifficulty) => {
      setLocalDifficulty(next);
      writeGameDifficulty(next);
      onDifficultyChange?.(next);
    },
    [onDifficultyChange]
  );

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
  const unlockedCardsCount = isGameOver ? 6 : Math.min(6, 2 + wrongCount);
  const isCard3Unlocked = isGameOver || wrongCount >= 1;
  const isCard4Unlocked = isGameOver || wrongCount >= 2;
  const isCard5Unlocked = isGameOver || wrongCount >= 3;
  const isCard6Unlocked = isGameOver || wrongCount >= 4;

  // Persist Daily progress & record completion in gamesEngine on finish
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
          5: 'Karta 5: Kluby w karierze',
          6: 'Karta 6: Pierwsza litera nazwiska',
        };
        const cardNamesEn: Record<number, string> = {
          3: 'Clue 3: Birth year & league',
          4: 'Clue 4: Nationality',
          5: 'Clue 5: Career clubs',
          6: 'Clue 6: Surname initial',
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
      triggerHaptic(10);
      setQuery('');
      setFeedback(null);
      setLastUnlockedCard(null);

      if (nextMode === 'daily') {
        if (mode === 'daily') return;
        const saved = readPersistedDailyLegacy(todayKey, dailyTarget.id, difficulty);
        setMode('daily');
        setGuessedIds(saved?.guessedIds ?? []);
        setRecordedCompletion(saved?.recordedCompletion ?? false);
      } else {
        startFreshUnlimited(mode === 'daily' ? dailyTarget.id : target.id);
      }
    },
    [mode, todayKey, dailyTarget.id, target.id, difficulty, startFreshUnlimited]
  );

  const handleNewUnlimited = useCallback(() => {
    triggerHaptic(12);
    startFreshUnlimited(target.id);
  }, [startFreshUnlimited, target.id]);

  const handleShare = useCallback(async () => {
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
  const surnameClue = formatSurnameClue(target.name, lang);
  const rank = getLegacyRank(guesses.length, isWon);
  const emojiBar = buildLegacyEmojiBar(guesses, target.id, maxAttempts);
  const hasActiveLeagueLogo =
    target.currentLeague !== 'Emerytura' && target.currentLeague !== 'Wolny agent';

  return (
    <GameArena testId="legacy-game">
      <ConfettiBurst active={isWon} />

      <style>{`@keyframes vg-legacy-flip-reveal{0%{opacity:0;transform:perspective(720px) rotateY(-88deg) scale(.84)}62%{opacity:1;transform:perspective(720px) rotateY(8deg) scale(1.04)}100%{opacity:1;transform:perspective(720px) rotateY(0deg) scale(1)}}@media(prefers-reduced-motion:no-preference){.vg-legacy-flip-reveal{animation:vg-legacy-flip-reveal .52s cubic-bezier(.22,1,.36,1) both}}`}</style>

      {/* 1. UNIFIED CENTERED FUTBOL11 HEADER */}
      <header className="max-w-[660px] mx-auto text-center space-y-3">
        <div className="space-y-1">
          <h1 className="font-display font-black text-2xl sm:text-3xl tracking-tight uppercase text-slate-900 dark:text-white leading-none">
            {lang === 'pl' ? 'VELOGOAL LEGACY' : 'VELOGOAL LEGACY'}
          </h1>
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            {mode === 'daily'
              ? lang === 'pl'
                ? `Wyzwanie dnia · ${formatDateDots(todayKey)} · Odtajnij piłkarza w ${maxAttempts} próbach`
                : `Daily challenge · ${formatDateDots(todayKey)} · Identify the footballer in ${maxAttempts} tries`
              : lang === 'pl'
                ? 'Tryb losowy · każde pudło odblokowuje kolejną kartę z akt piłkarza'
                : 'Random mode · each miss unlocks the next dossier clue'}
          </p>
        </div>

        {/* Mode Pills + 3-Tier Difficulty Pills */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          <div
            role="group"
            aria-label={lang === 'pl' ? 'Tryb gry' : 'Game mode'}
            className="inline-flex items-center gap-0.5 p-1 rounded-2xl bg-black/[0.05] dark:bg-[#0B1224]/90 border border-black/[0.08] dark:border-white/[0.12] shadow-inner"
          >
            <button
              type="button"
              data-testid="legacy-mode-daily"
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
              data-testid="legacy-mode-unlimited"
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

        {/* Crisp Attempt Counter, Unlocked Clues & Dots HUD */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          <span
            data-testid="legacy-attempts-pill"
            className={`inline-flex items-center px-3 py-1 rounded-full border text-xs font-extrabold font-mono-num ${
              isFinalChance
                ? 'bg-rose-500/16 border-rose-400/50 text-rose-700 dark:text-rose-200'
                : 'bg-slate-900/[0.05] dark:bg-white/[0.07] border-slate-300/70 dark:border-white/[0.12] text-slate-800 dark:text-slate-100'
            }`}
          >
            {lang === 'pl' ? 'Próby:' : 'Tries:'} {guesses.length}/{maxAttempts}
          </span>

          <span
            data-testid="legacy-clues-pill"
            className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-cyan-500/14 border border-cyan-400/40 text-cyan-800 dark:text-cyan-300 text-xs font-extrabold font-mono-num"
          >
            <Sparkles className="w-3 h-3" aria-hidden="true" />
            <span>
              {lang === 'pl' ? 'Karty:' : 'Clues:'} {unlockedCardsCount}/6
            </span>
          </span>

          <div
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-slate-900/[0.04] dark:bg-white/[0.06] border border-slate-300/60 dark:border-white/[0.10]"
            aria-label={
              lang === 'pl'
                ? `Postęp prób: ${guesses.length} z ${maxAttempts}`
                : `Attempt progress: ${guesses.length} of ${maxAttempts}`
            }
          >
            {Array.from({ length: maxAttempts }).map((_, idx) => {
              const g = guesses[idx];
              const slotClass = !g
                ? 'bg-slate-400/35 dark:bg-white/20'
                : g.id === target.id
                  ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]'
                  : 'bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.75)]';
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
      </header>

      {/* 2. BRIGHT WHITE SPOILER-FREE SEARCH BAR */}
      {!isGameOver && (
        <div className="max-w-[660px] mx-auto space-y-2.5 relative z-30">
          <PlayerSearchInput
            lang={lang}
            value={query}
            onValueChange={setQuery}
            onSelectPlayer={handleSubmitGuess}
            inputRef={searchInputRef}
            inputName="legacy-player-guess"
            inputTestId="legacy-search-input"
            optionTestIdPrefix="legacy-option-"
            accent="blue"
            dropdownMode="popover"
            floatingDropdown
            maxResults={7}
            hideSpoilers
            showPositionHint={difficulty === 'easy'}
            label={
              lang === 'pl'
                ? 'Kogo opisuje ta Karta Dziedzictwa?'
                : 'Who does this Legacy Dossier describe?'
            }
            labelSrOnly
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
              className={`px-3.5 py-2.5 rounded-2xl border text-xs sm:text-sm font-bold flex items-center gap-2 ${
                feedback.tone === 'hit'
                  ? 'bg-emerald-500/16 border-emerald-400/50 text-emerald-800 dark:text-emerald-200'
                  : feedback.tone === 'miss'
                    ? 'bg-rose-500/15 border-rose-400/45 text-rose-700 dark:text-rose-200'
                    : 'bg-amber-400/18 border-amber-400/50 text-amber-900 dark:text-amber-200'
              }`}
            >
              {feedback.tone === 'hit' ? (
                <Check className="w-4 h-4 shrink-0" strokeWidth={2.8} aria-hidden="true" />
              ) : (
                <X className="w-4 h-4 shrink-0" strokeWidth={2.6} aria-hidden="true" />
              )}
              <span className="leading-snug">{feedback.text}</span>
            </div>
          )}
        </div>
      )}

      {/* 3. BIG MYSTERY PORTRAIT CARD (flips smoothly on win / finish!) */}
      <div className="max-w-[660px] mx-auto flex flex-col items-center">
        {!isGameOver ? (
          <div className="flex flex-col items-center space-y-2">
            <div className="relative w-[120px] h-[120px] sm:w-[136px] sm:h-[136px] rounded-2xl overflow-hidden border-2 border-cyan-400/55 bg-[#0E1A36] shadow-[0_18px_46px_-14px_rgba(34,211,238,0.65)]">
              <PlayerAvatar
                player={target}
                variant="square-card"
                silhouette
                className="absolute inset-0"
              />
              <span className="absolute bottom-1.5 inset-x-1.5 z-20 rounded-lg bg-slate-950/85 border border-cyan-400/35 py-0.5 text-center text-[9.5px] font-black uppercase tracking-wider text-cyan-300">
                {lang === 'pl' ? 'Tajne akta' : 'Classified'}
              </span>
            </div>
          </div>
        ) : (
          <div
            key={target.id}
            data-testid="legacy-target-revealed"
            className="vg-legacy-flip-reveal flex flex-col items-center space-y-2.5"
          >
            <div
              className={`relative w-[128px] h-[128px] sm:w-[144px] sm:h-[144px] rounded-2xl overflow-hidden border-2 shadow-xl ${
                isWon
                  ? 'border-emerald-400 shadow-[0_0_38px_-6px_rgba(52,211,153,0.9)]'
                  : 'border-amber-400 shadow-[0_0_38px_-6px_rgba(251,191,36,0.8)]'
              }`}
            >
              <PlayerAvatar
                player={target}
                variant="square-card"
                className="absolute inset-0"
              />
              <span
                data-testid="legacy-rank-badge"
                className={`absolute top-1.5 right-1.5 z-10 px-1.5 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider shadow ${
                  isWon
                    ? 'bg-emerald-400 text-slate-950'
                    : 'bg-amber-400 text-slate-950'
                }`}
              >
                {rank.emoji} {lang === 'pl' ? rank.labelPl : rank.labelEn}
              </span>
            </div>

            <div className="text-center space-y-0.5">
              <div className="inline-flex items-center justify-center gap-2">
                <NationBadge nationality={target.nationality} size="sm" lang={lang} />
                <h2 className="font-display font-black text-xl sm:text-2xl text-slate-900 dark:text-white tracking-tight">
                  {target.name}
                </h2>
              </div>
              <p className="text-xs sm:text-sm font-semibold text-slate-500 dark:text-slate-400">
                {positionMeta.full} · {target.birthYear} · {leagueLabel} ·{' '}
                {lang === 'pl'
                  ? `~${target.careerGoalsApprox} goli · ~${target.intlCapsApprox} meczów w kadrze`
                  : `~${target.careerGoalsApprox} goals · ~${target.intlCapsApprox} caps`}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* 4. END-OF-GAME SHARE RESULT BAR (prominently surfaced right under revealed portrait) */}
      {isGameOver && (
        <div className="max-w-[660px] mx-auto space-y-3">
          <div
            data-testid="legacy-emoji-progress"
            className="flex flex-col items-center justify-center px-4 py-3 rounded-2xl bg-slate-900/[0.04] dark:bg-white/[0.05] border border-slate-200 dark:border-white/10 space-y-1"
          >
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {lang === 'pl' ? 'Twój wynik' : 'Your result'}
            </p>
            <p className="text-base sm:text-lg tracking-[0.18em] leading-none">
              {emojiBar}
            </p>
          </div>

          <ShareResultBar
            lang={lang}
            testId="legacy-summary-card"
            shareTestId="legacy-share-btn"
            playAgainTestId="legacy-play-unlimited-btn"
            isVictory={isWon}
            badgeLabel={`${rank.emoji} ${lang === 'pl' ? rank.labelPl : rank.labelEn} · ${
              isWon ? `${guesses.length}/${maxAttempts}` : `X/${maxAttempts}`
            }`}
            headline={target.name}
            subtitle={`${positionMeta.full} · ${target.birthYear} · ${leagueLabel}`}
            onShare={handleShare}
            onPlayAgain={handleNewUnlimited}
            playAgainLabel={
              mode === 'daily'
                ? lang === 'pl'
                  ? 'Zagraj losowego piłkarza'
                  : 'Play random player'
                : lang === 'pl'
                  ? 'Następny piłkarz'
                  : 'Next player'
            }
          />
        </div>
      )}

      {/* 5. ILLUMINATED 6-CLUE LEGACY DOSSIER */}
      <section
        data-testid="legacy-dossier"
        className="max-w-[660px] mx-auto rounded-3xl p-4 sm:p-5 bg-white/85 dark:bg-[#0D1833]/90 border border-slate-200/80 dark:border-cyan-400/22 shadow-[0_18px_46px_-22px_rgba(2,8,23,0.75)] space-y-4 relative overflow-hidden"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Award className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
            <h2 className="font-display font-black text-sm sm:text-base uppercase tracking-wider text-slate-900 dark:text-white truncate">
              {lang === 'pl'
                ? 'Karta Dziedzictwa (6 Wskazówek)'
                : 'Legacy Dossier (6 Clues)'}
            </h2>
          </div>
          <span className="text-[11px] font-bold text-cyan-700 dark:text-cyan-300 shrink-0">
            {isGameOver
              ? lang === 'pl'
                ? 'Akta odtajnione'
                : 'Declassified'
              : lang === 'pl'
                ? 'Pudło odkrywa kolejną kartę'
                : 'Miss unlocks next clue'}
          </span>
        </div>

        {/* 6 Illuminated Clue Tiles Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* KARTA 1 (Start): Career Output & Position */}
          <div
            data-testid="legacy-clue-1"
            data-unlocked="true"
            className="rounded-2xl p-3.5 sm:p-4 bg-slate-50/90 dark:bg-[#111E3D]/90 border border-emerald-400/35 shadow-[0_8px_22px_-14px_rgba(16,185,129,0.4)] space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-6 h-6 rounded-lg bg-emerald-500/20 border border-emerald-400/50 text-emerald-800 dark:text-emerald-300 font-mono-num text-[11px] font-black flex items-center justify-center shrink-0">
                  01
                </span>
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900 dark:text-white truncate">
                  {lang === 'pl' ? 'Dorobek i pozycja' : 'Career Output & Role'}
                </h3>
              </div>
              <BarChart3 className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl px-2 py-2 bg-white/80 dark:bg-slate-950/50 border border-slate-200/80 dark:border-white/10 text-center">
                <p className="text-[9.5px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  {lang === 'pl' ? 'Pozycja' : 'Role'}
                </p>
                <p className="font-mono-num text-sm font-black text-slate-900 dark:text-white mt-0.5">
                  {positionMeta.short}
                </p>
                <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 truncate">
                  {positionMeta.full}
                </p>
              </div>

              <div className="rounded-xl px-2 py-2 bg-white/80 dark:bg-slate-950/50 border border-slate-200/80 dark:border-white/10 text-center">
                <p className="text-[9.5px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  {lang === 'pl' ? 'Gole (ok.)' : 'Goals'}
                </p>
                <p className="font-mono-num text-sm font-black text-slate-900 dark:text-white mt-0.5">
                  {goalsRange}
                </p>
                <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                  {lang === 'pl' ? 'w karierze' : 'career'}
                </p>
              </div>

              <div className="rounded-xl px-2 py-2 bg-white/80 dark:bg-slate-950/50 border border-slate-200/80 dark:border-white/10 text-center">
                <p className="text-[9.5px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  {lang === 'pl' ? 'Kadra (ok.)' : 'Caps'}
                </p>
                <p className="font-mono-num text-sm font-black text-slate-900 dark:text-white mt-0.5">
                  {capsRange}
                </p>
                <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                  {lang === 'pl' ? 'meczów' : 'matches'}
                </p>
              </div>
            </div>
          </div>

          {/* KARTA 2 (Start): Illuminated Trophy Cabinet with Metallic TrophyBadge SVGs */}
          <div
            data-testid="legacy-clue-2"
            data-unlocked="true"
            className="rounded-2xl p-3.5 sm:p-4 bg-slate-50/90 dark:bg-[#111E3D]/90 border border-amber-400/40 shadow-[0_8px_22px_-14px_rgba(251,191,36,0.45)] space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-6 h-6 rounded-lg bg-amber-400/20 border border-amber-400/50 text-amber-800 dark:text-amber-300 font-mono-num text-[11px] font-black flex items-center justify-center shrink-0">
                  02
                </span>
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900 dark:text-white truncate">
                  {lang === 'pl' ? 'Gablota trofeów' : 'Trophy Cabinet'}
                </h3>
              </div>
              <Trophy className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {target.trophies.map((trophyId) => {
                const labelMeta = GAME_TROPHY_LABELS[trophyId];
                const isPrestige = PRESTIGE_TROPHIES.has(trophyId);
                return (
                  <span
                    key={trophyId}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-extrabold ${
                      isPrestige
                        ? 'bg-amber-400/18 border-amber-400/50 text-amber-900 dark:text-amber-200 shadow-[0_4px_14px_-6px_rgba(251,191,36,0.75)]'
                        : 'bg-white/80 dark:bg-slate-950/50 border-slate-200/80 dark:border-white/12 text-slate-800 dark:text-slate-100'
                    }`}
                  >
                    <TrophyBadge trophyId={trophyId} size="sm" lang={lang} />
                    <span>{lang === 'pl' ? labelMeta.pl : labelMeta.en}</span>
                  </span>
                );
              })}
            </div>
          </div>

          {/* KARTA 3 (After 1st miss): Birth Year / Era + Current League */}
          <motion.div
            layout="position"
            initial={false}
            animate={
              lastUnlockedCard === 3
                ? { scale: [0.97, 1.015, 1], opacity: 1 }
                : { scale: 1, opacity: 1 }
            }
            transition={{ duration: 0.28, ease: 'easeOut' }}
            data-testid="legacy-clue-3"
            data-unlocked={isCard3Unlocked ? 'true' : 'false'}
            className={`rounded-2xl p-3.5 sm:p-4 border transition-colors ${
              isCard3Unlocked
                ? `bg-slate-50/90 dark:bg-[#111E3D]/90 border-cyan-400/35 space-y-3 ${
                    lastUnlockedCard === 3 ? 'ring-2 ring-cyan-400/60' : ''
                  }`
                : 'bg-slate-900/[0.03] dark:bg-white/[0.025] border-dashed border-slate-300/70 dark:border-white/12 flex flex-col justify-between gap-2'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`w-6 h-6 rounded-lg font-mono-num text-[11px] font-black flex items-center justify-center shrink-0 border ${
                    isCard3Unlocked
                      ? 'bg-cyan-400/20 border-cyan-400/50 text-cyan-800 dark:text-cyan-300'
                      : 'bg-slate-200/70 dark:bg-white/[0.06] border-slate-300/60 dark:border-white/10 text-slate-400 dark:text-slate-500'
                  }`}
                >
                  03
                </span>
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900 dark:text-white truncate">
                  {lang === 'pl' ? 'Era i aktualna liga' : 'Era & Current League'}
                </h3>
              </div>
              {isCard3Unlocked ? (
                <Calendar className="w-3.5 h-3.5 text-cyan-400 shrink-0" aria-hidden="true" />
              ) : (
                <Lock className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" aria-hidden="true" />
              )}
            </div>

            {isCard3Unlocked ? (
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-xl px-3 py-2 bg-white/80 dark:bg-slate-950/50 border border-slate-200/80 dark:border-white/10">
                  <p className="text-[9.5px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    {lang === 'pl' ? 'Rocznik / Era' : 'Born / Era'}
                  </p>
                  <p className="font-mono-num text-base font-black text-slate-900 dark:text-white mt-0.5">
                    {target.birthYear}
                  </p>
                  <p className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 truncate">
                    {eraLabel}
                  </p>
                </div>

                <div className="rounded-xl px-3 py-2 bg-white/80 dark:bg-slate-950/50 border border-slate-200/80 dark:border-white/10 flex flex-col justify-center">
                  <p className="text-[9.5px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    {lang === 'pl' ? 'Liga / Status' : 'League / Status'}
                  </p>
                  <div className="flex items-center gap-1.5 mt-1 min-w-0">
                    {hasActiveLeagueLogo && (
                      <LeagueBadge league={target.currentLeague} size="xs" />
                    )}
                    <p className="font-display text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white leading-snug truncate">
                      {leagueLabel}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5 py-1">
                <Lock className="w-3 h-3 shrink-0 opacity-75" aria-hidden="true" />
                <span>
                  {lang === 'pl'
                    ? 'Odblokuje się po 1. błędzie'
                    : 'Unlocks after 1st wrong guess'}
                </span>
              </p>
            )}
          </motion.div>

          {/* KARTA 4 (After 2nd miss): Nationality */}
          <motion.div
            layout="position"
            initial={false}
            animate={
              lastUnlockedCard === 4
                ? { scale: [0.97, 1.015, 1], opacity: 1 }
                : { scale: 1, opacity: 1 }
            }
            transition={{ duration: 0.28, ease: 'easeOut' }}
            data-testid="legacy-clue-4"
            data-unlocked={isCard4Unlocked ? 'true' : 'false'}
            className={`rounded-2xl p-3.5 sm:p-4 border transition-colors ${
              isCard4Unlocked
                ? `bg-slate-50/90 dark:bg-[#111E3D]/90 border-purple-400/35 space-y-3 ${
                    lastUnlockedCard === 4 ? 'ring-2 ring-purple-400/60' : ''
                  }`
                : 'bg-slate-900/[0.03] dark:bg-white/[0.025] border-dashed border-slate-300/70 dark:border-white/12 flex flex-col justify-between gap-2'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`w-6 h-6 rounded-lg font-mono-num text-[11px] font-black flex items-center justify-center shrink-0 border ${
                    isCard4Unlocked
                      ? 'bg-purple-400/20 border-purple-400/50 text-purple-800 dark:text-purple-300'
                      : 'bg-slate-200/70 dark:bg-white/[0.06] border-slate-300/60 dark:border-white/10 text-slate-400 dark:text-slate-500'
                  }`}
                >
                  04
                </span>
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900 dark:text-white truncate">
                  {lang === 'pl' ? 'Narodowość' : 'Nationality'}
                </h3>
              </div>
              {isCard4Unlocked ? (
                <Flag className="w-3.5 h-3.5 text-purple-400 shrink-0" aria-hidden="true" />
              ) : (
                <Lock className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" aria-hidden="true" />
              )}
            </div>

            {isCard4Unlocked ? (
              <div className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 bg-white/80 dark:bg-slate-950/50 border border-slate-200/80 dark:border-white/10">
                <NationBadge
                  nationality={target.nationality}
                  variant="rect"
                  size="md"
                  lang={lang}
                />
                <div className="min-w-0">
                  <p className="font-display font-black text-base sm:text-lg text-slate-900 dark:text-white truncate">
                    {lang === 'pl'
                      ? target.nationality.namePl
                      : target.nationality.nameEn}
                  </p>
                  <p className="font-mono-num text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {target.nationality.code}
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5 py-1">
                <Lock className="w-3 h-3 shrink-0 opacity-75" aria-hidden="true" />
                <span>
                  {lang === 'pl'
                    ? 'Odblokuje się po 2. błędzie'
                    : 'Unlocks after 2nd wrong guess'}
                </span>
              </p>
            )}
          </motion.div>

          {/* KARTA 5 (After 3rd miss): Career ClubBadge Strip */}
          <motion.div
            layout="position"
            initial={false}
            animate={
              lastUnlockedCard === 5
                ? { scale: [0.98, 1.015, 1], opacity: 1 }
                : { scale: 1, opacity: 1 }
            }
            transition={{ duration: 0.28, ease: 'easeOut' }}
            data-testid="legacy-clue-5"
            data-unlocked={isCard5Unlocked ? 'true' : 'false'}
            className={`sm:col-span-2 rounded-2xl p-3.5 sm:p-4 border transition-colors ${
              isCard5Unlocked
                ? `bg-slate-50/90 dark:bg-[#111E3D]/90 border-sky-400/40 space-y-3 ${
                    lastUnlockedCard === 5 ? 'ring-2 ring-sky-400/60' : ''
                  }`
                : 'bg-slate-900/[0.03] dark:bg-white/[0.025] border-dashed border-slate-300/70 dark:border-white/12 flex flex-col sm:flex-row sm:items-center justify-between gap-2'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`w-6 h-6 rounded-lg font-mono-num text-[11px] font-black flex items-center justify-center shrink-0 border ${
                    isCard5Unlocked
                      ? 'bg-sky-400/20 border-sky-400/50 text-sky-800 dark:text-sky-300'
                      : 'bg-slate-200/70 dark:bg-white/[0.06] border-slate-300/60 dark:border-white/10 text-slate-400 dark:text-slate-500'
                  }`}
                >
                  05
                </span>
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900 dark:text-white truncate">
                  {lang === 'pl' ? 'Kluby w karierze' : 'Career Club Strip'}
                </h3>
              </div>
              {isCard5Unlocked ? (
                <Shield className="w-3.5 h-3.5 text-sky-400 shrink-0" aria-hidden="true" />
              ) : (
                <Lock className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0 sm:hidden" aria-hidden="true" />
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
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/85 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/12 text-xs font-extrabold text-slate-900 dark:text-white shadow-sm">
                        <span className="font-mono-num text-[10px] text-cyan-600 dark:text-cyan-400 font-black">
                          {idx + 1}.
                        </span>
                        <ClubBadge
                          clubId={clubId}
                          size="sm"
                          name={club.name}
                          shortName={club.shortName}
                        />
                        <span>{club.name}</span>
                      </span>
                      {idx < target.clubs.length - 1 && (
                        <ArrowRight
                          className="w-3.5 h-3.5 text-cyan-500 dark:text-cyan-400 shrink-0"
                          aria-hidden="true"
                        />
                      )}
                    </li>
                  );
                })}
              </ol>
            ) : (
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Lock className="w-3 h-3 shrink-0 opacity-75" aria-hidden="true" />
                <span>
                  {lang === 'pl'
                    ? 'Odblokuje się po 3. błędzie'
                    : 'Unlocks after 3rd wrong guess'}
                </span>
              </p>
            )}
          </motion.div>

          {/* KARTA 6 (After 4th miss): Canonical Surname Hint (`getPlayerSurnameHint` -> "R..." for Cristiano Ronaldo!) */}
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
                ? `bg-rose-500/10 dark:bg-rose-500/12 border-rose-400/45 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    lastUnlockedCard === 6 ? 'ring-2 ring-rose-400/60' : ''
                  }`
                : 'bg-slate-900/[0.03] dark:bg-white/[0.025] border-dashed border-slate-300/70 dark:border-white/12 flex flex-col sm:flex-row sm:items-center justify-between gap-2'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-6 h-6 rounded-lg font-mono-num text-[11px] font-black flex items-center justify-center shrink-0 border ${
                  isCard6Unlocked
                    ? 'bg-rose-500/20 border-rose-400/50 text-rose-700 dark:text-rose-200'
                    : 'bg-slate-200/70 dark:bg-white/[0.06] border-slate-300/60 dark:border-white/10 text-slate-400 dark:text-slate-500'
                }`}
              >
                06
              </span>
              <div className="min-w-0">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900 dark:text-white truncate">
                  {lang === 'pl'
                    ? 'Pierwsza litera nazwiska · Ostatnia wskazówka'
                    : 'Surname Initial · Final Clue'}
                </h3>
                {isCard6Unlocked && !isGameOver && (
                  <p className="text-[11px] font-bold text-rose-600 dark:text-rose-300">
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
                  className="w-4 h-4 text-rose-400 shrink-0"
                  aria-hidden="true"
                />
                <span
                  data-testid="legacy-initials-value"
                  className="px-3.5 py-1.5 rounded-xl bg-white dark:bg-slate-950 border border-rose-400/50 font-mono-num text-lg sm:text-xl font-black tracking-[0.2em] text-slate-900 dark:text-white shadow-sm"
                >
                  {surnameClue.hint}
                </span>
                <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  ({surnameClue.note})
                </span>
              </div>
            ) : (
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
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

      {/* 6. PREVIOUS GUESSES STRIP */}
      {guesses.length > 0 && (
        <section
          data-testid="legacy-guesses-list"
          className="max-w-[660px] mx-auto rounded-2xl p-3.5 sm:p-4 bg-white/80 dark:bg-[#0D1833]/85 border border-slate-200/80 dark:border-white/10 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {lang === 'pl'
                ? `Twoje typy (${guesses.length}/${maxAttempts})`
                : `Your guesses (${guesses.length}/${maxAttempts})`}
            </p>
            <span className="font-mono-num text-[11px] font-semibold text-slate-500 dark:text-slate-400 hidden sm:inline">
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
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-bold ${
                    isHit
                      ? 'bg-emerald-500/18 border-emerald-400/50 text-emerald-800 dark:text-emerald-200'
                      : 'bg-rose-500/12 border-rose-400/35 text-rose-700 dark:text-rose-200'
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
        <div className="max-w-[660px] mx-auto flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 px-2 text-[11px] font-bold text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1">
            <Crown className="w-3 h-3 text-amber-400" aria-hidden="true" />
            <span>
              1/{maxAttempts} = {lang === 'pl' ? 'Legenda' : 'Legend'}
            </span>
          </span>
          <span className="inline-flex items-center gap-1">
            <Star className="w-3 h-3 text-cyan-400" aria-hidden="true" />
            <span>
              2–3/{maxAttempts} = {lang === 'pl' ? 'Ekspert' : 'Expert'}
            </span>
          </span>
          <span className="inline-flex items-center gap-1">
            <Check className="w-3 h-3 text-emerald-400" aria-hidden="true" />
            <span>
              4–{maxAttempts}/{maxAttempts} = {lang === 'pl' ? 'Zgadnięte' : 'Solved'}
            </span>
          </span>
        </div>
      )}
    </GameArena>
  );
});

export default LegacyGame;
