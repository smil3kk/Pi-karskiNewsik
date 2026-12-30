import { memo, useCallback, useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  Flame,
  Play,
  RotateCcw,
  Share2,
  Timer,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import type { Language } from '../../types/portal';
import {
  readGameDifficulty,
  readGamesStats,
  recordGameCompletion,
  shareGameResult,
  type GameDifficulty,
} from '../../utils/gamesEngine';
import {
  DIFFICULTY_CLUB_POOLS,
  DIFFICULTY_CLUB_SETS,
  DIFFICULTY_LEAGUE_POOLS,
  DIFFICULTY_NATION_SETS,
  DIFFICULTY_TROPHY_POOLS,
  filterPlayersByDifficulty,
} from '../../utils/gamesDifficulty';
import { triggerHaptic } from '../../utils/haptics';
import {
  GAME_CLUBS,
  GAMES_PLAYERS,
  GAMES_PLAYERS_BY_ID,
  getPlayerHistoricalLeagues,
  playerMatchesCriterion,
  type GamePlayer,
  type GamePlayerNationality,
  type GameTrophyId,
} from '../../data/gamesPlayers';
import {
  applySprintAnswer,
  buildSprintShareText,
  getSprintComboMultiplier,
  getSprintDurationSec,
  type SprintOption,
} from './footballSprintEngine';
import {
  ClubBadge,
  ConfettiBurst,
  LeagueBadge,
  NationBadge,
  PlayerAvatar,
  TrophyBadge,
} from './ui';

export interface FootballSprintGameProps {
  lang: Language;
  difficulty?: GameDifficulty;
  onDifficultyChange?: (next: GameDifficulty) => void;
  onNotify?: (text: string, tone?: 'sapphire' | 'gold') => void;
  onStatsUpdated?: () => void;
}

type SprintPhase = 'ready' | 'playing' | 'finished';

type VerifiedSprintKind =
  | 'club_played'
  | 'historical_league'
  | 'nationality'
  | 'trophy_winner'
  | 'both_clubs';

interface VerifiedSprintOption extends Omit<SprintOption, 'badgeKind'> {
  badgeKind: 'club' | 'nation' | 'player' | 'league';
}

type SprintQuestionVisual =
  | { kind: 'player'; player: GamePlayer }
  | { kind: 'trophy'; trophyId: GameTrophyId }
  | { kind: 'dual_clubs'; clubA: string; clubB: string };

interface VerifiedSprintQuestion {
  id: string;
  kind: VerifiedSprintKind;
  promptPl: string;
  promptEn: string;
  visual: SprintQuestionVisual;
  options: [
    VerifiedSprintOption,
    VerifiedSprintOption,
    VerifiedSprintOption,
    VerifiedSprintOption,
  ];
  correctOptionId: string;
  subjectKey: string;
}

const ALL_NATIONALITIES: readonly GamePlayerNationality[] = Array.from(
  new Map(GAMES_PLAYERS.map((p) => [p.nationality.code, p.nationality])).values()
);

const ALL_VERIFIED_CLUB_IDS: readonly string[] = Array.from(
  new Set([
    ...DIFFICULTY_CLUB_POOLS.easy,
    ...DIFFICULTY_CLUB_POOLS.medium,
    ...DIFFICULTY_CLUB_POOLS.hard,
  ])
);

const TROPHY_TEXT: Record<GameTrophyId, { pl: string; en: string }> = {
  ucl: { pl: 'Ligę Mistrzów', en: 'the UEFA Champions League' },
  world_cup: { pl: 'Mistrzostwo Świata', en: 'the FIFA World Cup' },
  euro: { pl: 'Mistrzostwo Europy', en: 'UEFA Euro' },
  copa_america: { pl: 'Copa América', en: 'Copa América' },
  ballon_dor: { pl: 'Złotą Piłkę', en: "the Ballon d'Or" },
  premier_league: { pl: 'Premier League', en: 'the Premier League' },
  la_liga: { pl: 'La Liga', en: 'La Liga' },
  serie_a: { pl: 'Serie A', en: 'Serie A' },
  bundesliga: { pl: 'Bundesligę', en: 'the Bundesliga' },
};

const DIFFICULTY_SUBTITLE: Record<
  GameDifficulty,
  { pl: string; en: string; badgeClass: string }
> = {
  easy: {
    pl: '🟢 Łatwy · 75s · Supergwiazdy Tier 1',
    en: '🟢 Easy · 75s · Tier 1 Superstars',
    badgeClass:
      'bg-emerald-500/15 border-emerald-400/45 text-emerald-700 dark:text-emerald-300',
  },
  medium: {
    pl: '🟡 Średni · 60s · Gracze Tier 1–2',
    en: '🟡 Medium · 60s · Tier 1–2 Players',
    badgeClass:
      'bg-amber-500/15 border-amber-400/45 text-amber-800 dark:text-amber-300',
  },
  hard: {
    pl: '🔴 Trudny · 45s · Pełna baza Tier 1–3',
    en: '🔴 Hard · 45s · Full Tier 1–3 Roster',
    badgeClass:
      'bg-rose-500/15 border-rose-400/45 text-rose-700 dark:text-rose-300',
  },
};

function shuffle<T>(items: readonly T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function pickOne<T>(items: readonly T[], rng: () => number): T {
  return items[Math.floor(rng() * items.length)];
}

function getStrictPlayerPool(difficulty: GameDifficulty): GamePlayer[] {
  const filtered = filterPlayersByDifficulty(GAMES_PLAYERS, difficulty, {
    easyCap: 150,
  });
  return filtered.length >= 40 ? filtered : [...GAMES_PLAYERS];
}

/**
 * Strictly verifies that across the 4 options:
 * - all 4 IDs and labels are unique
 * - EXACTLY ONE option satisfies `isOptionTrue`
 * - that single true option matches `correctOptionId`
 */
function verifyExactlyOneTrue(
  options: readonly VerifiedSprintOption[],
  correctOptionId: string,
  isOptionTrue: (opt: VerifiedSprintOption) => boolean
): boolean {
  if (options.length !== 4) return false;
  const ids = new Set(options.map((o) => o.id));
  const labels = new Set(options.map((o) => o.labelPl.trim().toLowerCase()));
  if (ids.size !== 4 || labels.size !== 4) return false;

  const trueOpts = options.filter((o) => isOptionTrue(o));
  return trueOpts.length === 1 && trueOpts[0].id === correctOptionId;
}

interface DualPair {
  clubA: string;
  clubB: string;
  matches: GamePlayer[];
}

const ALL_DUAL_CLUB_PAIRS: readonly DualPair[] = (() => {
  const pairs: DualPair[] = [];
  for (let i = 0; i < ALL_VERIFIED_CLUB_IDS.length; i += 1) {
    for (let j = i + 1; j < ALL_VERIFIED_CLUB_IDS.length; j += 1) {
      const clubA = ALL_VERIFIED_CLUB_IDS[i];
      const clubB = ALL_VERIFIED_CLUB_IDS[j];
      const matches = GAMES_PLAYERS.filter(
        (p) =>
          playerMatchesCriterion(p, { type: 'club', value: clubA }) &&
          playerMatchesCriterion(p, { type: 'club', value: clubB })
      );
      if (matches.length >= 1) {
        pairs.push({ clubA, clubB, matches });
      }
    }
  }
  return pairs;
})();

function buildVerifiedClubPlayedQuestion(
  seq: number,
  pool: readonly GamePlayer[],
  difficulty: GameDifficulty,
  recentKeys: ReadonlySet<string>,
  rng: () => number
): VerifiedSprintQuestion | null {
  const clubSet = DIFFICULTY_CLUB_SETS[difficulty];
  const clubList = DIFFICULTY_CLUB_POOLS[difficulty];

  const eligibleAll = pool.filter((p) =>
    p.clubs.some((c) => clubSet.has(c) && Boolean(GAME_CLUBS[c]))
  );
  const fresh = eligibleAll.filter((p) => !recentKeys.has(`player:${p.id}`));
  const source = fresh.length > 0 ? fresh : eligibleAll;
  if (source.length === 0) return null;

  for (let attempt = 0; attempt < 12; attempt += 1) {
    const player = pickOne(source, rng);
    const trueClubs = Array.from(
      new Set(
        player.clubs.filter((c) => clubSet.has(c) && Boolean(GAME_CLUBS[c]))
      )
    );
    if (trueClubs.length === 0) continue;

    const correctClubId = pickOne(trueClubs, rng);
    // Distractors MUST strictly NOT appear in player.clubs (canonical match)
    const falseClubs = shuffle(
      clubList.filter(
        (c) =>
          Boolean(GAME_CLUBS[c]) &&
          !playerMatchesCriterion(player, { type: 'club', value: c })
      ),
      rng
    ).slice(0, 3);
    if (falseClubs.length < 3) continue;

    const toOpt = (cid: string): VerifiedSprintOption => ({
      id: cid,
      labelPl: GAME_CLUBS[cid]?.name ?? cid,
      labelEn: GAME_CLUBS[cid]?.name ?? cid,
      badge: GAME_CLUBS[cid]?.flag ?? '⚽',
      badgeKind: 'club',
    });

    const options = shuffle(
      [correctClubId, ...falseClubs].map(toOpt),
      rng
    ) as [
      VerifiedSprintOption,
      VerifiedSprintOption,
      VerifiedSprintOption,
      VerifiedSprintOption,
    ];

    if (
      verifyExactlyOneTrue(options, correctClubId, (opt) =>
        playerMatchesCriterion(player, { type: 'club', value: opt.id })
      )
    ) {
      return {
        id: `sprint-club-${seq}-${player.id}-${correctClubId}`,
        kind: 'club_played',
        promptPl: `W którym z tych klubów grał ${player.name}?`,
        promptEn: `Which of these clubs did ${player.name} play for?`,
        visual: { kind: 'player', player },
        options,
        correctOptionId: correctClubId,
        subjectKey: `player:${player.id}`,
      };
    }
  }
  return null;
}

function buildVerifiedHistoricalLeagueQuestion(
  seq: number,
  pool: readonly GamePlayer[],
  difficulty: GameDifficulty,
  recentKeys: ReadonlySet<string>,
  rng: () => number
): VerifiedSprintQuestion | null {
  const leaguePool = DIFFICULTY_LEAGUE_POOLS[difficulty];
  const leagueSet = new Set(leaguePool);

  const eligibleAll = pool.filter((p) => {
    const hist = getPlayerHistoricalLeagues(p);
    const inPool = hist.filter((lg) => leagueSet.has(lg));
    const outOfHist = leaguePool.filter((lg) => !hist.includes(lg));
    return inPool.length >= 1 && outOfHist.length >= 3;
  });
  const fresh = eligibleAll.filter((p) => !recentKeys.has(`player:${p.id}`));
  const source = fresh.length > 0 ? fresh : eligibleAll;
  if (source.length === 0) return null;

  for (let attempt = 0; attempt < 12; attempt += 1) {
    const player = pickOne(source, rng);
    const histLeagues = getPlayerHistoricalLeagues(player);
    const trueLeagues = histLeagues.filter((lg) => leagueSet.has(lg));
    const falseLeagues = shuffle(
      leaguePool.filter((lg) => !histLeagues.includes(lg)),
      rng
    ).slice(0, 3);
    if (trueLeagues.length === 0 || falseLeagues.length < 3) continue;

    const correctLeague = pickOne(trueLeagues, rng);
    const toOpt = (lg: string): VerifiedSprintOption => ({
      id: lg,
      labelPl: lg,
      labelEn: lg,
      badgeKind: 'league',
    });

    const options = shuffle(
      [correctLeague, ...falseLeagues].map(toOpt),
      rng
    ) as [
      VerifiedSprintOption,
      VerifiedSprintOption,
      VerifiedSprintOption,
      VerifiedSprintOption,
    ];

    if (
      verifyExactlyOneTrue(options, correctLeague, (opt) =>
        getPlayerHistoricalLeagues(player).includes(opt.id)
      )
    ) {
      return {
        id: `sprint-league-${seq}-${player.id}-${correctLeague}`,
        kind: 'historical_league',
        promptPl: `W której z tych lig grał w karierze ${player.name}?`,
        promptEn: `Which of these leagues did ${player.name} play in?`,
        visual: { kind: 'player', player },
        options,
        correctOptionId: correctLeague,
        subjectKey: `player:${player.id}`,
      };
    }
  }
  return null;
}

function buildVerifiedNationalityQuestion(
  seq: number,
  pool: readonly GamePlayer[],
  difficulty: GameDifficulty,
  recentKeys: ReadonlySet<string>,
  rng: () => number
): VerifiedSprintQuestion | null {
  const nationSet = DIFFICULTY_NATION_SETS[difficulty];
  const eligibleAll = pool.filter((p) => nationSet.has(p.nationality.code));
  const fresh = eligibleAll.filter((p) => !recentKeys.has(`player:${p.id}`));
  const source = fresh.length > 0 ? fresh : eligibleAll.length > 0 ? eligibleAll : pool;
  if (source.length === 0) return null;

  const player = pickOne(source, rng);
  const diffNations = ALL_NATIONALITIES.filter(
    (n) => n.code !== player.nationality.code && nationSet.has(n.code)
  );
  const fallbackNations = ALL_NATIONALITIES.filter(
    (n) => n.code !== player.nationality.code
  );
  const distractors = shuffle(
    diffNations.length >= 3 ? diffNations : fallbackNations,
    rng
  ).slice(0, 3);
  if (distractors.length < 3) return null;

  const toOpt = (n: GamePlayerNationality): VerifiedSprintOption => ({
    id: n.code,
    labelPl: n.namePl,
    labelEn: n.nameEn,
    badge: n.flag,
    badgeKind: 'nation',
  });

  const options = shuffle(
    [player.nationality, ...distractors].map(toOpt),
    rng
  ) as [
    VerifiedSprintOption,
    VerifiedSprintOption,
    VerifiedSprintOption,
    VerifiedSprintOption,
  ];

  if (
    !verifyExactlyOneTrue(
      options,
      player.nationality.code,
      (opt) => opt.id === player.nationality.code
    )
  ) {
    return null;
  }

  return {
    id: `sprint-nat-${seq}-${player.id}`,
    kind: 'nationality',
    promptPl: `Jakiej narodowości jest ${player.name}?`,
    promptEn: `What is ${player.name}'s nationality?`,
    visual: { kind: 'player', player },
    options,
    correctOptionId: player.nationality.code,
    subjectKey: `player:${player.id}`,
  };
}

function buildVerifiedTrophyQuestion(
  seq: number,
  pool: readonly GamePlayer[],
  difficulty: GameDifficulty,
  recentKeys: ReadonlySet<string>,
  rng: () => number
): VerifiedSprintQuestion | null {
  const trophies = DIFFICULTY_TROPHY_POOLS[difficulty];
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const trophyId = pickOne(trophies, rng);
    const winners = pool.filter((p) =>
      playerMatchesCriterion(p, { type: 'trophy', value: trophyId })
    );
    const nonWinners = pool.filter(
      (p) => !playerMatchesCriterion(p, { type: 'trophy', value: trophyId })
    );
    if (winners.length === 0 || nonWinners.length < 3) continue;

    const freshWinners = winners.filter(
      (p) => !recentKeys.has(`trophy:${trophyId}:${p.id}`)
    );
    const correctPlayer = pickOne(
      freshWinners.length > 0 ? freshWinners : winners,
      rng
    );
    const distractors = shuffle(nonWinners, rng).slice(0, 3);

    const toOpt = (p: GamePlayer): VerifiedSprintOption => ({
      id: p.id,
      labelPl: p.name,
      labelEn: p.name,
      badge: p.nationality.flag,
      badgeKind: 'player',
    });

    const options = shuffle(
      [correctPlayer, ...distractors].map(toOpt),
      rng
    ) as [
      VerifiedSprintOption,
      VerifiedSprintOption,
      VerifiedSprintOption,
      VerifiedSprintOption,
    ];

    if (
      verifyExactlyOneTrue(options, correctPlayer.id, (opt) => {
        const cand = GAMES_PLAYERS_BY_ID[opt.id];
        return Boolean(
          cand && playerMatchesCriterion(cand, { type: 'trophy', value: trophyId })
        );
      })
    ) {
      const label = TROPHY_TEXT[trophyId];
      return {
        id: `sprint-trophy-${seq}-${trophyId}-${correctPlayer.id}`,
        kind: 'trophy_winner',
        promptPl: `Który z tych piłkarzy zdobył ${label.pl}?`,
        promptEn: `Which of these footballers won ${label.en}?`,
        visual: { kind: 'trophy', trophyId },
        options,
        correctOptionId: correctPlayer.id,
        subjectKey: `trophy:${trophyId}:${correctPlayer.id}`,
      };
    }
  }
  return null;
}

function buildVerifiedBothClubsQuestion(
  seq: number,
  pool: readonly GamePlayer[],
  difficulty: GameDifficulty,
  recentKeys: ReadonlySet<string>,
  rng: () => number
): VerifiedSprintQuestion | null {
  const poolIdSet = new Set(pool.map((p) => p.id));
  const clubSet = DIFFICULTY_CLUB_SETS[difficulty];

  const filteredPairs = ALL_DUAL_CLUB_PAIRS.filter(
    (pair) => clubSet.has(pair.clubA) && clubSet.has(pair.clubB)
  )
    .map((pair) => ({
      ...pair,
      matches: pair.matches.filter((m) => poolIdSet.has(m.id)),
    }))
    .filter((pair) => pair.matches.length >= 1);

  const activePairs =
    filteredPairs.length > 0 ? filteredPairs : ALL_DUAL_CLUB_PAIRS;
  if (activePairs.length === 0) return null;

  for (let attempt = 0; attempt < 10; attempt += 1) {
    const pair = pickOne(activePairs, rng);
    const key = `both:${pair.clubA}:${pair.clubB}`;
    if (recentKeys.has(key) && attempt < 6) continue;

    const correctPlayer = pickOne(pair.matches, rng);
    const hasBoth = (p: GamePlayer) =>
      playerMatchesCriterion(p, { type: 'club', value: pair.clubA }) &&
      playerMatchesCriterion(p, { type: 'club', value: pair.clubB });

    const oneClubOnly = pool.filter((p) => {
      if (hasBoth(p)) return false;
      return (
        playerMatchesCriterion(p, { type: 'club', value: pair.clubA }) ||
        playerMatchesCriterion(p, { type: 'club', value: pair.clubB })
      );
    });
    const neither = pool.filter((p) => !hasBoth(p) && !oneClubOnly.includes(p));

    const distractorCands = [
      ...shuffle(oneClubOnly, rng),
      ...shuffle(neither, rng),
    ];
    const distractors: GamePlayer[] = [];
    const seen = new Set([correctPlayer.id]);
    for (const c of distractorCands) {
      if (!seen.has(c.id) && !hasBoth(c)) {
        seen.add(c.id);
        distractors.push(c);
        if (distractors.length === 3) break;
      }
    }
    if (distractors.length < 3) continue;

    const toOpt = (p: GamePlayer): VerifiedSprintOption => ({
      id: p.id,
      labelPl: p.name,
      labelEn: p.name,
      badge: p.nationality.flag,
      badgeKind: 'player',
    });

    const options = shuffle(
      [correctPlayer, ...distractors].map(toOpt),
      rng
    ) as [
      VerifiedSprintOption,
      VerifiedSprintOption,
      VerifiedSprintOption,
      VerifiedSprintOption,
    ];

    if (
      verifyExactlyOneTrue(options, correctPlayer.id, (opt) => {
        const cand = GAMES_PLAYERS_BY_ID[opt.id];
        return Boolean(cand && hasBoth(cand));
      })
    ) {
      const clubAName = GAME_CLUBS[pair.clubA]?.name ?? pair.clubA;
      const clubBName = GAME_CLUBS[pair.clubB]?.name ?? pair.clubB;
      return {
        id: `sprint-both-${seq}-${pair.clubA}-${pair.clubB}-${correctPlayer.id}`,
        kind: 'both_clubs',
        promptPl: `Który piłkarz grał zarówno w ${clubAName}, jak i ${clubBName}?`,
        promptEn: `Which footballer played for both ${clubAName} and ${clubBName}?`,
        visual: { kind: 'dual_clubs', clubA: pair.clubA, clubB: pair.clubB },
        options,
        correctOptionId: correctPlayer.id,
        subjectKey: key,
      };
    }
  }
  return null;
}

function generateVerifiedSprintQuestion(
  seq: number,
  difficulty: GameDifficulty,
  recentKeys: ReadonlySet<string>,
  rng: () => number = Math.random
): VerifiedSprintQuestion {
  const pool = getStrictPlayerPool(difficulty);
  const kinds: readonly VerifiedSprintKind[] = [
    'club_played',
    'historical_league',
    'nationality',
    'trophy_winner',
    'both_clubs',
  ];
  const order = shuffle(kinds, rng);

  for (const kind of order) {
    let q: VerifiedSprintQuestion | null = null;
    if (kind === 'club_played') {
      q = buildVerifiedClubPlayedQuestion(seq, pool, difficulty, recentKeys, rng);
    } else if (kind === 'historical_league') {
      q = buildVerifiedHistoricalLeagueQuestion(
        seq,
        pool,
        difficulty,
        recentKeys,
        rng
      );
    } else if (kind === 'nationality') {
      q = buildVerifiedNationalityQuestion(seq, pool, difficulty, recentKeys, rng);
    } else if (kind === 'trophy_winner') {
      q = buildVerifiedTrophyQuestion(seq, pool, difficulty, recentKeys, rng);
    } else {
      q = buildVerifiedBothClubsQuestion(seq, pool, difficulty, recentKeys, rng);
    }
    if (q) return q;
  }

  // Deterministic guaranteed fallback
  return (
    buildVerifiedNationalityQuestion(seq, GAMES_PLAYERS, difficulty, new Set(), rng) ??
    buildVerifiedClubPlayedQuestion(seq, GAMES_PLAYERS, difficulty, new Set(), rng)!
  );
}

const OPTION_KEYS = ['A', 'B', 'C', 'D'] as const;

export const FootballSprintGame = memo(function FootballSprintGame({
  lang,
  difficulty: difficultyProp,
  onNotify,
  onStatsUpdated,
}: FootballSprintGameProps) {
  const difficulty: GameDifficulty = difficultyProp ?? readGameDifficulty();
  const durationSec = getSprintDurationSec(difficulty);
  const ringGradId = useId().replace(/:/g, '');

  const [phase, setPhase] = useState<SprintPhase>('ready');
  const [timeLeft, setTimeLeft] = useState<number>(durationSec);
  const [score, setScore] = useState<number>(0);
  const [bestScore, setBestScore] = useState<number>(
    () => readGamesStats().perGame.sprint.bestScore
  );
  const [streak, setStreak] = useState<number>(0);
  const [maxStreak, setMaxStreak] = useState<number>(0);
  const [correctCount, setCorrectCount] = useState<number>(0);
  const [totalAnswered, setTotalAnswered] = useState<number>(0);
  const [question, setQuestion] = useState<VerifiedSprintQuestion>(() =>
    generateVerifiedSprintQuestion(0, difficulty, new Set(), Math.random)
  );
  const [flashAnswer, setFlashAnswer] = useState<{
    optionId: string;
    isCorrect: boolean;
  } | null>(null);
  const [bonusPulse, setBonusPulse] = useState<number>(0);

  const seqRef = useRef<number>(1);
  const recentKeysRef = useRef<string[]>([question.subjectKey]);
  const intervalRef = useRef<number | null>(null);
  const nextTimerRef = useRef<number | null>(null);
  const answeringRef = useRef<boolean>(false);
  const finishedRoundRef = useRef<boolean>(false);
  const scoreRef = useRef<number>(0);
  const correctRef = useRef<number>(0);
  const answeredRef = useRef<number>(0);

  scoreRef.current = score;
  correctRef.current = correctCount;
  answeredRef.current = totalAnswered;

  const clearSprintInterval = useCallback(() => {
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  const clearPendingAdvance = useCallback(() => {
    if (nextTimerRef.current !== null) {
      window.clearTimeout(nextTimerRef.current);
      nextTimerRef.current = null;
    }
    answeringRef.current = false;
  }, []);

  const clearAllTimers = useCallback(() => {
    clearSprintInterval();
    clearPendingAdvance();
  }, [clearSprintInterval, clearPendingAdvance]);

  // Guaranteed zero timer leaks on unmount
  useEffect(() => clearAllTimers, [clearAllTimers]);

  // Reset cleanly when difficulty changes while mounted
  const prevDiffRef = useRef(difficulty);
  useEffect(() => {
    if (prevDiffRef.current !== difficulty) {
      prevDiffRef.current = difficulty;
      clearAllTimers();
      finishedRoundRef.current = false;
      seqRef.current = 1;
      const freshQ = generateVerifiedSprintQuestion(
        0,
        difficulty,
        new Set(),
        Math.random
      );
      recentKeysRef.current = [freshQ.subjectKey];
      setPhase('ready');
      setTimeLeft(getSprintDurationSec(difficulty));
      setScore(0);
      setStreak(0);
      setMaxStreak(0);
      setCorrectCount(0);
      setTotalAnswered(0);
      setBonusPulse(0);
      setFlashAnswer(null);
      setQuestion(freshQ);
    }
  }, [difficulty, clearAllTimers]);

  const finishRound = useCallback(() => {
    if (finishedRoundRef.current) return;
    finishedRoundRef.current = true;
    clearAllTimers();
    setPhase('finished');
    setFlashAnswer(null);
    triggerHaptic(18);
    const updated = recordGameCompletion('sprint', {
      won: scoreRef.current > 0,
      score: scoreRef.current,
      attempts: answeredRef.current,
    });
    setBestScore(updated.perGame.sprint.bestScore);
    onStatsUpdated?.();
  }, [clearAllTimers, onStatsUpdated]);

  // Clean 1-second countdown timer with strict clearInterval on unmount / reset / phase exit
  useEffect(() => {
    clearSprintInterval();
    if (phase !== 'playing') return;

    intervalRef.current = window.setInterval(() => {
      setTimeLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);

    return clearSprintInterval;
  }, [phase, clearSprintInterval]);

  useEffect(() => {
    if (phase === 'playing' && timeLeft === 0) {
      finishRound();
    }
  }, [phase, timeLeft, finishRound]);

  const handleStart = useCallback(() => {
    clearAllTimers();
    finishedRoundRef.current = false;
    triggerHaptic(12);
    seqRef.current = 1;
    const firstQ = generateVerifiedSprintQuestion(
      0,
      difficulty,
      new Set(),
      Math.random
    );
    recentKeysRef.current = [firstQ.subjectKey];
    setTimeLeft(durationSec);
    setScore(0);
    setStreak(0);
    setMaxStreak(0);
    setCorrectCount(0);
    setTotalAnswered(0);
    setFlashAnswer(null);
    setBonusPulse(0);
    setQuestion(firstQ);
    setPhase('playing');
  }, [clearAllTimers, durationSec, difficulty]);

  const handleSelectOption = useCallback(
    (optionId: string) => {
      if (phase !== 'playing' || flashAnswer !== null || answeringRef.current) {
        return;
      }
      answeringRef.current = true;
      const isCorrect = optionId === question.correctOptionId;
      const outcome = applySprintAnswer({
        isCorrect,
        currentStreak: streak,
      });

      setFlashAnswer({ optionId, isCorrect });
      setTotalAnswered((prev) => prev + 1);

      if (isCorrect) {
        triggerHaptic(10);
        const nextScore = scoreRef.current + outcome.pointsAwarded;
        setScore(nextScore);
        if (nextScore > bestScore) setBestScore(nextScore);
        setCorrectCount((prev) => prev + 1);
        setStreak(outcome.nextStreak);
        setMaxStreak((prev) => Math.max(prev, outcome.nextStreak));

        if (outcome.timeBonusSec > 0) {
          setTimeLeft((prev) => Math.min(99, prev + outcome.timeBonusSec));
          setBonusPulse((prev) => prev + 1);
        }
      } else {
        triggerHaptic(22);
        setStreak(0);
      }

      nextTimerRef.current = window.setTimeout(() => {
        nextTimerRef.current = null;
        answeringRef.current = false;
        const nextSeq = seqRef.current;
        seqRef.current += 1;
        const nextQ = generateVerifiedSprintQuestion(
          nextSeq,
          difficulty,
          new Set(recentKeysRef.current),
          Math.random
        );
        recentKeysRef.current = [
          ...recentKeysRef.current.slice(-17),
          nextQ.subjectKey,
        ];
        setQuestion(nextQ);
        setFlashAnswer(null);
      }, 240);
    },
    [phase, flashAnswer, question.correctOptionId, streak, bestScore, difficulty]
  );

  // Keyboard shortcuts: 1-4 / A-D for fast sprint answers
  useEffect(() => {
    if (phase !== 'playing') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      const idxMap: Record<string, number> = {
        '1': 0,
        a: 0,
        '2': 1,
        b: 1,
        '3': 2,
        c: 2,
        '4': 3,
        d: 3,
      };
      if (key in idxMap) {
        const opt = question.options[idxMap[key]];
        if (opt) {
          e.preventDefault();
          handleSelectOption(opt.id);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, question.options, handleSelectOption]);

  const handleShare = useCallback(async () => {
    triggerHaptic(10);
    const text = buildSprintShareText({
      score,
      correctCount,
      totalAnswered,
      maxStreak,
      bestScore,
      durationSec,
      lang,
    });
    await shareGameResult(text, onNotify, lang);
  }, [
    score,
    correctCount,
    totalAnswered,
    maxStreak,
    bestScore,
    durationSec,
    lang,
    onNotify,
  ]);

  const currentMultiplier = getSprintComboMultiplier(streak);
  const timerFraction = Math.max(0, Math.min(1, timeLeft / durationSec));
  const accuracyPct =
    totalAnswered > 0 ? Math.round((correctCount / totalAnswered) * 100) : 0;
  const diffMeta = DIFFICULTY_SUBTITLE[difficulty];

  // Circular countdown ring geometry
  const ringR = 34;
  const ringCirc = 2 * Math.PI * ringR;
  const ringDashOffset = ringCirc * (1 - timerFraction);
  const isUrgent = timeLeft <= 10;
  const isWarning = timeLeft > 10 && timeLeft <= 18;

  return (
    <div className="space-y-5" data-testid="football-sprint-game">
      <ConfettiBurst active={phase === 'finished' && score > 0} />

      {/* Centered Futbol11-Grade Sprint Header */}
      <header className="text-center space-y-2.5">
        <div className="space-y-1">
          <h1 className="font-display font-black text-2xl sm:text-3xl tracking-tight uppercase text-slate-900 dark:text-white leading-none">
            {lang === 'pl'
              ? `SPRINT ${durationSec} SEKUND`
              : `${durationSec}-SECOND SPRINT`}
          </h1>
          <p className="text-xs sm:text-[13px] font-medium text-slate-500 dark:text-slate-400">
            {lang === 'pl'
              ? '100% zweryfikowanych faktów · Combo x2 / x3 · +2s co 5 trafień z rzędu'
              : '100% verified football facts · x2 / x3 combo · +2s every 5-streak'}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2">
          <span
            data-testid="sprint-best-pill"
            className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-amber-500/15 border border-amber-400/45 text-amber-800 dark:text-amber-300 text-xs font-extrabold font-mono-num tabular-nums"
          >
            <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {lang === 'pl' ? `Rekord: ${bestScore}` : `Best: ${bestScore}`}
            </span>
          </span>

          <span
            className={`inline-flex items-center px-3 py-1 rounded-full border text-[11px] font-extrabold ${diffMeta.badgeClass}`}
          >
            {lang === 'pl' ? diffMeta.pl : diffMeta.en}
          </span>
        </div>
      </header>

      {/* READY / START SCREEN */}
      {phase === 'ready' && (
        <section
          data-testid="sprint-ready-card"
          className="max-w-xl mx-auto rounded-[28px] p-6 sm:p-9 bg-white/95 dark:bg-[#0B152C]/95 border border-slate-200 dark:border-cyan-400/25 shadow-[0_24px_60px_-24px_rgba(2,8,23,0.8)] text-center space-y-6 relative overflow-hidden"
        >
          <div
            className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-72 h-40 rounded-full bg-cyan-400/20 blur-3xl"
            aria-hidden="true"
          />

          {/* Preview Circular Countdown Ring */}
          <div className="relative z-10 w-24 h-24 mx-auto grid place-items-center">
            <svg
              viewBox="0 0 84 84"
              className="w-24 h-24 -rotate-90 block"
              aria-hidden="true"
            >
              <circle
                cx="42"
                cy="42"
                r={ringR}
                fill="none"
                stroke="currentColor"
                strokeWidth="6"
                className="text-slate-200 dark:text-white/10"
              />
              <circle
                cx="42"
                cy="42"
                r={ringR}
                fill="none"
                stroke="#22D3EE"
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={ringCirc}
                strokeDashoffset={0}
              />
            </svg>
            <span className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-display font-black font-mono-num tabular-nums text-2xl text-slate-900 dark:text-white leading-none">
                {durationSec}s
              </span>
              <span className="text-[9px] font-bold uppercase tracking-widest text-cyan-600 dark:text-cyan-300 mt-0.5">
                BLITZ
              </span>
            </span>
          </div>

          <div className="relative z-10 space-y-2 max-w-md mx-auto">
            <h2 className="font-display font-black text-2xl sm:text-3xl text-slate-900 dark:text-white">
              {lang === 'pl'
                ? `Gotowy na ${durationSec} sekund?`
                : `Ready for ${durationSec} seconds?`}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {lang === 'pl'
                ? 'Kluby, historyczne ligi, narodowości i trofea. Każde pytanie ma ściśle 1 poprawną odpowiedź zweryfikowaną na bazie piłkarzy!'
                : 'Clubs, career leagues, nations, and trophies. Every question is verified to have strictly 1 correct answer!'}
            </p>
          </div>

          <div className="relative z-10 grid grid-cols-3 gap-2.5 max-w-sm mx-auto">
            <div className="rounded-2xl p-3 bg-slate-100/90 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10">
              <p className="font-mono-num text-base font-black text-amber-500">x2</p>
              <p className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">
                {lang === 'pl' ? 'od 3 z rzędu' : 'at 3 streak'}
              </p>
            </div>
            <div className="rounded-2xl p-3 bg-slate-100/90 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10">
              <p className="font-mono-num text-base font-black text-fuchsia-400">x3</p>
              <p className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">
                {lang === 'pl' ? 'od 6 z rzędu' : 'at 6 streak'}
              </p>
            </div>
            <div className="rounded-2xl p-3 bg-slate-100/90 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10">
              <p className="font-mono-num text-base font-black text-emerald-400">+2s</p>
              <p className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">
                {lang === 'pl' ? 'co 5 z rzędu' : 'every 5'}
              </p>
            </div>
          </div>

          <div className="relative z-10 pt-1">
            <button
              type="button"
              data-testid="sprint-start-btn"
              onClick={handleStart}
              className="inline-flex items-center justify-center gap-2.5 min-h-[54px] px-9 rounded-2xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-sm sm:text-base font-black shadow-[0_12px_30px_-8px_rgba(34,211,238,0.85)] transition-all active:scale-[0.97] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
            >
              <Play className="w-5 h-5 fill-current" aria-hidden="true" />
              <span>{lang === 'pl' ? 'Rozpocznij Sprint' : 'Start Sprint'}</span>
            </button>
          </div>
        </section>
      )}

      {/* ACTIVE BLITZ QUESTION STAGE WITH CIRCULAR COUNTDOWN RING + BIG HERO PORTRAIT/CREST */}
      {phase === 'playing' && (
        <section
          data-testid="sprint-question-card"
          className="max-w-2xl mx-auto rounded-[28px] p-5 sm:p-6 bg-white/95 dark:bg-[#0B152C]/95 border border-slate-200 dark:border-cyan-400/25 shadow-[0_24px_60px_-24px_rgba(2,8,23,0.85)] space-y-5"
        >
          {/* Live Circular Countdown Ring + Score & Combo HUD */}
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-200/80 dark:border-white/[0.08]">
            {/* Left: Circular Countdown Ring */}
            <div className="flex items-center gap-3">
              <div
                data-testid="sprint-timer"
                className="relative w-[74px] h-[74px] sm:w-[82px] sm:h-[82px] shrink-0 grid place-items-center"
              >
                <svg
                  viewBox="0 0 84 84"
                  className="w-full h-full -rotate-90 block"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id={ringGradId} x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop
                        offset="0%"
                        stopColor={isUrgent ? '#FB7185' : isWarning ? '#FBBF24' : '#38BDF8'}
                      />
                      <stop
                        offset="100%"
                        stopColor={isUrgent ? '#F43F5E' : isWarning ? '#F59E0B' : '#22D3EE'}
                      />
                    </linearGradient>
                  </defs>
                  <circle
                    cx="42"
                    cy="42"
                    r={ringR}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="6.5"
                    className="text-slate-200 dark:text-white/10"
                  />
                  <circle
                    cx="42"
                    cy="42"
                    r={ringR}
                    fill="none"
                    stroke={`url(#${ringGradId})`}
                    strokeWidth="6.5"
                    strokeLinecap="round"
                    strokeDasharray={ringCirc}
                    strokeDashoffset={ringDashOffset}
                    className="motion-safe:transition-[stroke-dashoffset] motion-safe:duration-700 motion-safe:ease-linear"
                  />
                </svg>

                <span
                  className={`absolute inset-0 flex flex-col items-center justify-center font-display font-black font-mono-num tabular-nums leading-none ${
                    isUrgent
                      ? 'text-xl sm:text-2xl text-rose-500 dark:text-rose-400'
                      : isWarning
                        ? 'text-xl sm:text-2xl text-amber-600 dark:text-amber-300'
                        : 'text-xl sm:text-2xl text-slate-900 dark:text-white'
                  }`}
                >
                  <span>{timeLeft}s</span>
                </span>
              </div>

              <div className="space-y-1">
                <p className="text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 font-mono-num">
                  {lang === 'pl'
                    ? `Pytanie #${totalAnswered + 1}`
                    : `Question #${totalAnswered + 1}`}
                </p>
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-slate-600 dark:text-slate-300 font-mono-num">
                    {lang === 'pl' ? `Seria: ${streak}` : `Streak: ${streak}`}
                  </span>
                  <AnimatePresence>
                    {bonusPulse > 0 && (
                      <motion.span
                        key={bonusPulse}
                        initial={{ opacity: 0, y: 6, scale: 0.85 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.25 }}
                        className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/50 text-emerald-700 dark:text-emerald-300 text-[11px] font-black font-mono-num"
                      >
                        +2s!
                      </motion.span>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </div>

            {/* Right: Live Score + Combo Multiplier */}
            <div className="flex flex-col sm:flex-row items-end sm:items-center gap-2">
              <span
                data-testid="sprint-score"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-cyan-500/15 border border-cyan-400/45 text-cyan-800 dark:text-cyan-300 text-xs sm:text-sm font-black font-mono-num tabular-nums"
              >
                <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {score} {lang === 'pl' ? 'pkt' : 'pts'}
                </span>
              </span>

              <span
                data-testid="sprint-combo-pill"
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full border text-xs sm:text-sm font-black font-mono-num ${
                  currentMultiplier === 3
                    ? 'bg-fuchsia-500/20 border-fuchsia-400/50 text-fuchsia-700 dark:text-fuchsia-300'
                    : currentMultiplier === 2
                      ? 'bg-amber-500/20 border-amber-400/50 text-amber-800 dark:text-amber-300'
                      : 'bg-slate-100 dark:bg-white/[0.06] border-slate-300/70 dark:border-white/12 text-slate-600 dark:text-slate-300'
                }`}
              >
                <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                <span>x{currentMultiplier}</span>
              </span>
            </div>
          </div>

          {/* BIG SUBJECT PORTRAIT / CREST VISUAL + QUESTION HEADLINE */}
          <div className="flex flex-col items-center text-center space-y-3.5">
            {question.visual.kind === 'player' && (
              <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-[22px] overflow-hidden border-2 border-cyan-400/50 shadow-[0_14px_34px_-12px_rgba(34,211,238,0.6)] bg-gradient-to-b from-sky-600 to-blue-900">
                <PlayerAvatar
                  player={question.visual.player}
                  variant="square-card"
                  className="w-full h-full"
                />
              </div>
            )}

            {question.visual.kind === 'trophy' && (
              <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-[24px] bg-gradient-to-b from-amber-500/25 via-amber-500/10 to-slate-900/80 border-2 border-amber-400/55 shadow-[0_14px_34px_-12px_rgba(251,191,36,0.55)] flex items-center justify-center">
                <TrophyBadge trophyId={question.visual.trophyId} size="lg" lang={lang} />
              </div>
            )}

            {question.visual.kind === 'dual_clubs' && (
              <div className="inline-flex items-center gap-4 px-5 py-3.5 rounded-[24px] bg-slate-100/90 dark:bg-[#071024] border border-cyan-400/35 shadow-[0_14px_34px_-16px_rgba(34,211,238,0.5)]">
                <ClubBadge clubId={question.visual.clubA} size="lg" />
                <span className="font-display font-black text-lg text-cyan-500 dark:text-cyan-300">
                  +
                </span>
                <ClubBadge clubId={question.visual.clubB} size="lg" />
              </div>
            )}

            <h2 className="font-display font-black text-lg sm:text-2xl text-slate-900 dark:text-white leading-snug max-w-lg [text-wrap:balance]">
              {lang === 'pl' ? question.promptPl : question.promptEn}
            </h2>
          </div>

          {/* 4 BIG THUMB-FRIENDLY ANSWER BUTTONS */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {question.options.map((opt, idx) => {
              const isPicked = flashAnswer?.optionId === opt.id;
              const isCorrectOption = opt.id === question.correctOptionId;
              const showCorrectHighlight =
                flashAnswer !== null && isCorrectOption;
              const showWrongHighlight = isPicked && !flashAnswer.isCorrect;
              const optionPlayer =
                opt.badgeKind === 'player'
                  ? GAMES_PLAYERS_BY_ID[opt.id]
                  : undefined;

              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`sprint-option-${opt.id}`}
                  disabled={flashAnswer !== null}
                  onClick={() => handleSelectOption(opt.id)}
                  className={`min-h-[64px] px-4 py-3 rounded-2xl border-2 flex items-center justify-between gap-3 text-left font-display font-extrabold text-sm sm:text-base transition-all active:scale-[0.97] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 ${
                    showCorrectHighlight
                      ? 'bg-emerald-500/22 border-emerald-400 text-emerald-900 dark:text-emerald-100 shadow-[0_0_24px_-8px_rgba(52,211,153,0.85)]'
                      : showWrongHighlight
                        ? 'bg-rose-500/22 border-rose-400 text-rose-900 dark:text-rose-100 shadow-[0_0_24px_-8px_rgba(244,63,94,0.85)]'
                        : 'bg-slate-50 hover:bg-cyan-500/10 dark:bg-white/[0.05] dark:hover:bg-cyan-400/14 border-slate-200 hover:border-cyan-400/70 dark:border-white/[0.12] dark:hover:border-cyan-400/70 text-slate-900 dark:text-white'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    {opt.badgeKind === 'club' ? (
                      <ClubBadge clubId={opt.id} size="md" />
                    ) : opt.badgeKind === 'nation' ? (
                      <NationBadge nationality={opt.id} size="md" lang={lang} />
                    ) : opt.badgeKind === 'league' ? (
                      <LeagueBadge league={opt.id} size="sm" />
                    ) : optionPlayer ? (
                      <PlayerAvatar player={optionPlayer} size="sm" />
                    ) : (
                      <span className="w-8 h-8 rounded-lg bg-slate-200 dark:bg-white/10 font-mono-num text-xs font-black flex items-center justify-center shrink-0">
                        {OPTION_KEYS[idx]}
                      </span>
                    )}
                    <span className="truncate">
                      {lang === 'pl' ? opt.labelPl : opt.labelEn}
                    </span>
                  </span>

                  {showCorrectHighlight ? (
                    <Check
                      className="w-5 h-5 text-emerald-500 dark:text-emerald-300 shrink-0"
                      strokeWidth={3}
                      aria-hidden="true"
                    />
                  ) : showWrongHighlight ? (
                    <X
                      className="w-5 h-5 text-rose-500 dark:text-rose-300 shrink-0"
                      strokeWidth={3}
                      aria-hidden="true"
                    />
                  ) : (
                    <span className="hidden sm:inline-flex w-6 h-6 rounded-md bg-slate-200/80 dark:bg-white/[0.07] text-[10px] font-mono-num font-bold text-slate-500 dark:text-slate-400 items-center justify-center shrink-0">
                      {OPTION_KEYS[idx]}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* FINISHED SUMMARY SCREEN */}
      {phase === 'finished' && (
        <section
          data-testid="sprint-finished-card"
          className="max-w-2xl mx-auto rounded-[28px] p-6 sm:p-8 bg-white/95 dark:bg-[#0B152C]/95 border border-slate-200 dark:border-emerald-400/25 shadow-[0_24px_60px_-24px_rgba(2,8,23,0.85)] text-center space-y-5 relative overflow-hidden"
        >
          <div
            className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-72 h-40 rounded-full bg-emerald-400/20 blur-3xl"
            aria-hidden="true"
          />

          <div className="relative z-10 space-y-1.5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/16 border border-emerald-400/40 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold uppercase tracking-wider">
              <Timer className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{lang === 'pl' ? 'Czas minął!' : 'Time is up!'}</span>
            </span>

            <h2 className="font-display font-black font-mono-num tabular-nums text-5xl sm:text-6xl text-slate-900 dark:text-white pt-1 leading-none">
              {score}{' '}
              <span className="text-xl sm:text-2xl font-bold text-slate-500 dark:text-slate-400">
                {lang === 'pl' ? 'pkt' : 'pts'}
              </span>
            </h2>
          </div>

          <div className="relative z-10 grid grid-cols-3 gap-2.5 max-w-md mx-auto">
            <div className="rounded-2xl p-3 bg-slate-100/90 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10">
              <p className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400">
                {lang === 'pl' ? 'Trafienia' : 'Accuracy'}
              </p>
              <p className="font-mono-num tabular-nums text-sm sm:text-base font-black text-slate-900 dark:text-white mt-0.5">
                {correctCount}/{totalAnswered} ({accuracyPct}%)
              </p>
            </div>

            <div className="rounded-2xl p-3 bg-slate-100/90 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10">
              <p className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400">
                {lang === 'pl' ? 'Max seria' : 'Max streak'}
              </p>
              <p className="font-mono-num tabular-nums text-sm sm:text-base font-black text-amber-500 mt-0.5">
                🔥 {maxStreak}
              </p>
            </div>

            <div className="rounded-2xl p-3 bg-slate-100/90 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10">
              <p className="text-[10px] font-bold uppercase text-slate-500 dark:text-slate-400">
                {lang === 'pl' ? 'Rekord' : 'Best'}
              </p>
              <p className="font-mono-num tabular-nums text-sm sm:text-base font-black text-[#0071E3] dark:text-cyan-300 mt-0.5">
                {bestScore}
              </p>
            </div>
          </div>

          <div className="relative z-10 flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              data-testid="sprint-replay-btn"
              onClick={handleStart}
              className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-sm font-black shadow-[0_10px_24px_-8px_rgba(34,211,238,0.85)] transition-all active:scale-[0.97] cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>{lang === 'pl' ? 'Zagraj jeszcze raz' : 'Play again'}</span>
            </button>

            <button
              type="button"
              data-testid="sprint-share-btn"
              onClick={() => void handleShare()}
              className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white/10 dark:hover:bg-white/15 border border-slate-700/50 dark:border-white/15 text-white text-sm font-bold transition-all active:scale-[0.97] cursor-pointer"
            >
              <Share2 className="w-4 h-4 text-cyan-400" aria-hidden="true" />
              <span>{lang === 'pl' ? 'Udostępnij wynik' : 'Share result'}</span>
            </button>
          </div>
        </section>
      )}
    </div>
  );
});

export default FootballSprintGame;
