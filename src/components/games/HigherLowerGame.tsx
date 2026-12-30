import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Flame,
  Globe,
  RotateCcw,
  Share2,
  Target,
  Trophy,
  X,
} from 'lucide-react';
import type { Language } from '../../types/portal';
import {
  GAME_CLUBS,
  GAMES_PLAYERS,
  type GamePlayer,
} from '../../data/gamesPlayers';
import { filterPlayersByDifficulty } from '../../utils/gamesDifficulty';
import { ClubBadge, NationBadge, PlayerAvatar, ShareResultBar } from './ui';
import {
  GAME_DIFFICULTY_OPTIONS,
  readGameDifficulty,
  readGamesStats,
  recordGameCompletion,
  shareGameResult,
  type GameDifficulty,
} from '../../utils/gamesEngine';
import { triggerHaptic } from '../../utils/haptics';
import {
  buildHigherLowerShareText,
  evaluateHigherLowerChoice,
  getPlayerMetricValue,
  type HigherLowerChoice,
  type HigherLowerMetric,
} from './higherLowerEngine';
import { ConfettiBurst } from './ui/ConfettiBurst';

export interface HigherLowerGameProps {
  lang: Language;
  difficulty?: GameDifficulty;
  onDifficultyChange?: (next: GameDifficulty) => void;
  onNotify?: (text: string, tone?: 'sapphire' | 'gold') => void;
  onStatsUpdated?: () => void;
}

type DuelPhase = 'playing' | 'revealing' | 'gameover';

const REVEAL_DURATION_MS = 420;
const ADVANCE_DELAY_MS = 720;

const DIFFICULTY_META: Record<
  GameDifficulty,
  {
    badgePl: string;
    badgeEn: string;
    pillClass: string;
  }
> = {
  easy: {
    badgePl: '🟢 Łatwy · Supergwiazdy Tier 1 · różnica ≥ 25%',
    badgeEn: '🟢 Easy · Tier 1 Superstars · ≥ 25% gap',
    pillClass:
      'bg-emerald-500/15 border-emerald-400/45 text-emerald-700 dark:text-emerald-300',
  },
  medium: {
    badgePl: '🟡 Średni · Zbalansowane pojedynki',
    badgeEn: '🟡 Medium · Balanced duels',
    pillClass:
      'bg-amber-500/15 border-amber-400/45 text-amber-800 dark:text-amber-300',
  },
  hard: {
    badgePl: '🔴 Trudny · Bliskie pojedynki ≤ 20% · baza 900+ graczy',
    badgeEn: '🔴 Hard · Close duels ≤ 20% · 900+ player pool',
    pillClass:
      'bg-rose-500/15 border-rose-400/45 text-rose-700 dark:text-rose-300',
  },
};

function getLastClubId(player: GamePlayer): string {
  return player.clubs[player.clubs.length - 1] ?? player.primaryClub;
}

function getLastClubLabel(player: GamePlayer): string {
  const lastId = getLastClubId(player);
  return GAME_CLUBS[lastId]?.name ?? player.currentLeague;
}

function getDifficultyMetricPool(
  metric: HigherLowerMetric,
  difficulty: GameDifficulty
): GamePlayer[] {
  const minVal = metric === 'goals' ? 10 : 10;
  const base = GAMES_PLAYERS.filter(
    (p) => getPlayerMetricValue(p, metric) >= minVal
  );
  if (difficulty === 'hard') {
    // Full 600+/900+ verified roster
    return base;
  }
  const filtered = filterPlayersByDifficulty(base, difficulty, {
    easyCap: 150,
  });
  return filtered.length >= 24 ? filtered : base;
}

function relativeGap(a: number, b: number): number {
  const maxVal = Math.max(Math.abs(a), Math.abs(b), 1);
  return Math.abs(a - b) / maxVal;
}

/**
 * Picks a challenger strictly guaranteeing:
 * 1. `playerA.stat !== playerB.stat` (ZERO tie-pair bugs ever!)
 * 2. Zero repeated players in the same run (until the entire pool is exhausted)
 * 3. True 3-tier difficulty shaping:
 *    - easy: Tier 1 superstars + clear >= 25% difference
 *    - medium: Tier 1–2 balanced mix
 *    - hard: Full 600+ player pool + close <= 20% duels
 */
function pickStrictChallenger(
  anchor: GamePlayer,
  metric: HigherLowerMetric,
  usedIdsInRun: ReadonlySet<string>,
  difficulty: GameDifficulty,
  rng: () => number = Math.random
): { challenger: GamePlayer; exhaustedRunPool: boolean } {
  const pool = getDifficultyMetricPool(metric, difficulty);
  const anchorVal = getPlayerMetricValue(anchor, metric);

  // Strict non-tie & non-repeating candidates inside current difficulty pool
  const freshNonTie = pool.filter(
    (p) =>
      p.id !== anchor.id &&
      !usedIdsInRun.has(p.id) &&
      getPlayerMetricValue(p, metric) !== anchorVal
  );

  // Only fall back to non-repeating across full DB if difficulty pool is exhausted
  const fullPoolNonTieFresh =
    freshNonTie.length === 0
      ? GAMES_PLAYERS.filter(
          (p) =>
            p.id !== anchor.id &&
            !usedIdsInRun.has(p.id) &&
            getPlayerMetricValue(p, metric) >= 10 &&
            getPlayerMetricValue(p, metric) !== anchorVal
        )
      : [];

  // Absolute last resort (after 500+ consecutive wins): allow recycled IDs, STILL strictly non-tie
  const recycledNonTie =
    freshNonTie.length === 0 && fullPoolNonTieFresh.length === 0
      ? pool.filter(
          (p) =>
            p.id !== anchor.id &&
            getPlayerMetricValue(p, metric) !== anchorVal
        )
      : [];

  const candidates =
    freshNonTie.length > 0
      ? freshNonTie
      : fullPoolNonTieFresh.length > 0
        ? fullPoolNonTieFresh
        : recycledNonTie;

  const exhaustedRunPool =
    freshNonTie.length === 0 && fullPoolNonTieFresh.length === 0;

  if (candidates.length === 0) {
    // Guaranteed non-tie safety net across entire database
    const emergency =
      GAMES_PLAYERS.find(
        (p) =>
          p.id !== anchor.id &&
          getPlayerMetricValue(p, metric) !== anchorVal
      ) ?? anchor;
    return { challenger: emergency, exhaustedRunPool: true };
  }

  if (difficulty === 'easy') {
    const clearGap = candidates.filter((p) => {
      const v = getPlayerMetricValue(p, metric);
      return relativeGap(anchorVal, v) >= 0.25 && Math.abs(v - anchorVal) >= 18;
    });
    const fallbackClear =
      clearGap.length > 0
        ? clearGap
        : candidates.filter((p) => relativeGap(anchorVal, getPlayerMetricValue(p, metric)) >= 0.25);
    const chosenPool = fallbackClear.length > 0 ? fallbackClear : candidates;
    return {
      challenger: chosenPool[Math.floor(rng() * chosenPool.length)],
      exhaustedRunPool,
    };
  }

  if (difficulty === 'hard') {
    const closeDuels = candidates.filter((p) => {
      const v = getPlayerMetricValue(p, metric);
      return v !== anchorVal && relativeGap(anchorVal, v) <= 0.2;
    });
    if (closeDuels.length > 0) {
      return {
        challenger: closeDuels[Math.floor(rng() * closeDuels.length)],
        exhaustedRunPool,
      };
    }
    // If no <= 20% match exists for extreme outlier (e.g. Cristiano Ronaldo 900+ goals), pick among closest 12 non-ties
    const closest = [...candidates]
      .sort(
        (a, b) =>
          relativeGap(anchorVal, getPlayerMetricValue(a, metric)) -
          relativeGap(anchorVal, getPlayerMetricValue(b, metric))
      )
      .slice(0, Math.min(12, candidates.length));
    return {
      challenger: closest[Math.floor(rng() * closest.length)],
      exhaustedRunPool,
    };
  }

  // Medium: balanced spread (12% - 60% preferred)
  const balanced = candidates.filter((p) => {
    const g = relativeGap(anchorVal, getPlayerMetricValue(p, metric));
    return g >= 0.12 && g <= 0.6;
  });
  const mediumPool = balanced.length > 0 && rng() < 0.72 ? balanced : candidates;
  return {
    challenger: mediumPool[Math.floor(rng() * mediumPool.length)],
    exhaustedRunPool,
  };
}

function pickStrictInitialDuel(
  metric: HigherLowerMetric,
  difficulty: GameDifficulty,
  rng: () => number = Math.random
): [GamePlayer, GamePlayer] {
  const pool = getDifficultyMetricPool(metric, difficulty);
  const openerMin = metric === 'goals' ? (difficulty === 'hard' ? 40 : 120) : difficulty === 'hard' ? 30 : 65;
  const openerCandidates = pool.filter(
    (p) => getPlayerMetricValue(p, metric) >= openerMin
  );
  const openerPool = openerCandidates.length >= 10 ? openerCandidates : pool;
  const playerA = openerPool[Math.floor(rng() * openerPool.length)] ?? pool[0];
  const { challenger: playerB } = pickStrictChallenger(
    playerA,
    metric,
    new Set([playerA.id]),
    difficulty,
    rng
  );
  return [playerA, playerB];
}

export const HigherLowerGame = memo(function HigherLowerGame({
  lang,
  difficulty: difficultyProp,
  onNotify,
  onStatsUpdated,
}: HigherLowerGameProps) {
  const difficulty: GameDifficulty = difficultyProp ?? readGameDifficulty();
  const [metric, setMetric] = useState<HigherLowerMetric>('goals');
  const [pair, setPair] = useState<[GamePlayer, GamePlayer]>(() =>
    pickStrictInitialDuel('goals', difficulty, Math.random)
  );
  const [score, setScore] = useState<number>(0);
  const [bestScore, setBestScore] = useState<number>(
    () => readGamesStats().perGame.higher_lower.bestScore
  );
  const [phase, setPhase] = useState<DuelPhase>('playing');
  const [verdict, setVerdict] = useState<'correct' | 'wrong' | null>(null);
  const [animatedValueB, setAnimatedValueB] = useState<number>(0);

  // Full-run unique player registry — zero repeats in the same run
  const usedIdsRef = useRef<Set<string>>(new Set([pair[0].id, pair[1].id]));
  const rafRef = useRef<number>(0);
  const timeoutRef = useRef<number | null>(null);
  const guessingRef = useRef<boolean>(false);

  const clearTimers = useCallback(() => {
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    guessingRef.current = false;
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  const startFreshRun = useCallback(
    (nextMetric: HigherLowerMetric, nextDiff: GameDifficulty = difficulty) => {
      clearTimers();
      const nextPair = pickStrictInitialDuel(nextMetric, nextDiff, Math.random);
      usedIdsRef.current = new Set([nextPair[0].id, nextPair[1].id]);
      setMetric(nextMetric);
      setPair(nextPair);
      setScore(0);
      setPhase('playing');
      setVerdict(null);
      setAnimatedValueB(0);
    },
    [clearTimers, difficulty]
  );

  const prevDiffRef = useRef(difficulty);
  useEffect(() => {
    if (prevDiffRef.current !== difficulty) {
      prevDiffRef.current = difficulty;
      startFreshRun(metric, difficulty);
    }
  }, [difficulty, metric, startFreshRun]);

  const handleSwitchMetric = useCallback(
    (nextMetric: HigherLowerMetric) => {
      if (nextMetric === metric && phase !== 'gameover') return;
      triggerHaptic(10);
      startFreshRun(nextMetric);
    },
    [metric, phase, startFreshRun]
  );

  const handleGuess = useCallback(
    (choice: HigherLowerChoice) => {
      if (phase !== 'playing' || guessingRef.current) return;
      clearTimers();
      guessingRef.current = true;
      const [playerA, playerB] = pair;
      const valA = getPlayerMetricValue(playerA, metric);
      const valB = getPlayerMetricValue(playerB, metric);
      const isCorrect = evaluateHigherLowerChoice(valA, valB, choice);

      setPhase('revealing');
      setVerdict(null);
      setAnimatedValueB(0);

      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      const finishReveal = () => {
        setAnimatedValueB(valB);
        setVerdict(isCorrect ? 'correct' : 'wrong');

        if (isCorrect) {
          triggerHaptic(12);
          const nextScore = score + 1;
          setScore(nextScore);
          if (nextScore > bestScore) {
            setBestScore(nextScore);
          }

          timeoutRef.current = window.setTimeout(() => {
            timeoutRef.current = null;
            const { challenger, exhaustedRunPool } = pickStrictChallenger(
              playerB,
              metric,
              usedIdsRef.current,
              difficulty,
              Math.random
            );
            if (exhaustedRunPool) {
              usedIdsRef.current = new Set([playerB.id, challenger.id]);
            } else {
              usedIdsRef.current.add(challenger.id);
            }
            setPair([playerB, challenger]);
            setPhase('playing');
            setVerdict(null);
            setAnimatedValueB(0);
            guessingRef.current = false;
          }, ADVANCE_DELAY_MS);
        } else {
          triggerHaptic(26);
          const updated = recordGameCompletion('higher_lower', {
            won: score >= 1,
            score,
            attempts: score + 1,
          });
          setBestScore(updated.perGame.higher_lower.bestScore);
          onStatsUpdated?.();

          timeoutRef.current = window.setTimeout(() => {
            timeoutRef.current = null;
            setPhase('gameover');
            guessingRef.current = false;
          }, ADVANCE_DELAY_MS);
        }
      };

      if (prefersReducedMotion) {
        finishReveal();
        return;
      }

      const startTs = performance.now();
      const tick = (now: number) => {
        const elapsed = now - startTs;
        const progress = Math.min(1, elapsed / REVEAL_DURATION_MS);
        const eased = 1 - Math.pow(1 - progress, 3);
        setAnimatedValueB(Math.round(valB * eased));
        if (progress < 1) {
          rafRef.current = window.requestAnimationFrame(tick);
        } else {
          rafRef.current = 0;
          finishReveal();
        }
      };
      rafRef.current = window.requestAnimationFrame(tick);
    },
    [phase, pair, metric, score, bestScore, onStatsUpdated, difficulty, clearTimers]
  );

  // Keyboard shortcuts: ArrowUp / W = Higher, ArrowDown / S = Lower
  useEffect(() => {
    if (phase !== 'playing') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      if (e.key === 'ArrowUp' || key === 'w') {
        e.preventDefault();
        handleGuess('higher');
      } else if (e.key === 'ArrowDown' || key === 's') {
        e.preventDefault();
        handleGuess('lower');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, handleGuess]);

  const handleShare = useCallback(async () => {
    triggerHaptic(10);
    const text = buildHigherLowerShareText({
      metric,
      score,
      bestScore,
      lang,
    });
    await shareGameResult(text, onNotify, lang);
  }, [metric, score, bestScore, lang, onNotify]);

  const [playerA, playerB] = pair;
  const valA = getPlayerMetricValue(playerA, metric);
  const valB = getPlayerMetricValue(playerB, metric);
  const diffMeta = DIFFICULTY_META[difficulty];
  const diffOption = GAME_DIFFICULTY_OPTIONS.find((d) => d.id === difficulty);
  const unitLabel =
    metric === 'goals'
      ? lang === 'pl'
        ? 'goli w karierze'
        : 'career goals'
      : lang === 'pl'
        ? 'meczów w kadrze'
        : 'international caps';

  const lastClubA = getLastClubId(playerA);
  const lastClubB = getLastClubId(playerB);

  return (
    <div className="space-y-5" data-testid="higher-lower-game">
      <ConfettiBurst active={phase === 'gameover' && score >= 3} />

      {/* Centered Futbol11-Grade Arena Header */}
      <header className="text-center space-y-3">
        <div className="space-y-1">
          <h1 className="font-display font-black text-2xl sm:text-3xl tracking-tight uppercase text-slate-900 dark:text-white leading-none">
            {lang === 'pl' ? 'WYŻEJ CZY NIŻEJ?' : 'HIGHER OR LOWER?'}
          </h1>
          <p className="text-xs sm:text-[13px] font-medium text-slate-500 dark:text-slate-400">
            {lang === 'pl'
              ? 'Zgadnij, kto ma wyższy wynik — bez remisów i powtórek w serii!'
              : 'Guess who has the higher stat — zero ties and zero repeats in a run!'}
          </p>
        </div>

        {/* Metric Toggle + Live Score & Record Strip */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          <div
            role="group"
            aria-label={lang === 'pl' ? 'Kategoria statystyk' : 'Stat category'}
            className="inline-flex items-center p-1 rounded-2xl bg-black/[0.05] dark:bg-[#0B1224]/90 border border-black/[0.08] dark:border-white/[0.12] shadow-inner"
          >
            <button
              type="button"
              data-testid="hl-metric-goals"
              onClick={() => handleSwitchMetric('goals')}
              aria-pressed={metric === 'goals'}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer min-h-[34px] ${
                metric === 'goals'
                  ? 'bg-cyan-400 text-slate-950 shadow-[0_6px_18px_-6px_rgba(34,211,238,0.85)]'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Target className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{lang === 'pl' ? '⚽ Gole w karierze' : '⚽ Career Goals'}</span>
            </button>

            <button
              type="button"
              data-testid="hl-metric-caps"
              onClick={() => handleSwitchMetric('caps')}
              aria-pressed={metric === 'caps'}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer min-h-[34px] ${
                metric === 'caps'
                  ? 'bg-cyan-400 text-slate-950 shadow-[0_6px_18px_-6px_rgba(34,211,238,0.85)]'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Globe className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{lang === 'pl' ? '🌍 Mecze w kadrze' : '🌍 Intl Caps'}</span>
            </button>
          </div>
        </div>

        {/* Live Score, Record & Active Tier Badges */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          <span
            data-testid="hl-score-pill"
            className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/45 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold font-mono-num tabular-nums"
          >
            <Flame className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{lang === 'pl' ? `Seria: ${score}` : `Streak: ${score}`}</span>
          </span>

          <span
            data-testid="hl-best-pill"
            className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-amber-500/15 border border-amber-400/45 text-amber-800 dark:text-amber-300 text-xs font-extrabold font-mono-num tabular-nums"
          >
            <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {lang === 'pl' ? `Rekord: ${bestScore}` : `Best: ${bestScore}`}
            </span>
          </span>

          <span
            data-testid="hl-difficulty-pill"
            className={`inline-flex items-center px-3 py-1 rounded-full border text-[11px] font-extrabold ${diffMeta.pillClass}`}
          >
            {lang === 'pl' ? diffMeta.badgePl : diffMeta.badgeEn}
          </span>
        </div>
      </header>

      {/* Active Duel Stage or Crisp Game Over Card */}
      {phase !== 'gameover' ? (
        <section className="relative">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5 relative items-stretch">
            {/* PLAYER A — FULL-CARD PORTRAIT DUEL CARD (KNOWN STAT) */}
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div
                key={`playerA-${playerA.id}`}
                initial={{ opacity: 0, x: 24, scale: 0.97 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: -24, scale: 0.97 }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                data-testid="hl-card-a"
                className="rounded-[26px] overflow-hidden border border-slate-200/80 dark:border-cyan-400/25 bg-white dark:bg-[#0B152C] shadow-[0_22px_54px_-22px_rgba(2,8,23,0.75)] flex flex-col"
              >
                {/* Full-Card Edge-to-Edge Portrait Hero */}
                <div className="relative h-[220px] sm:h-[260px] w-full overflow-hidden bg-gradient-to-b from-sky-700 to-blue-950">
                  <PlayerAvatar
                    player={playerA}
                    variant="square-card"
                    className="w-full h-full"
                  />
                  {/* Bottom broadcast vignette */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#060E21] via-[#060E21]/40 to-black/25"
                  />

                  {/* Top-left nation + club floating chips */}
                  <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-950/75 backdrop-blur-md border border-white/15 text-[10.5px] font-bold text-white uppercase tracking-wider">
                      <NationBadge nationality={playerA.nationality} size="xs" lang={lang} />
                      <span className="truncate max-w-[115px]">
                        {lang === 'pl'
                          ? playerA.nationality.namePl
                          : playerA.nationality.nameEn}
                      </span>
                    </span>

                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-950/75 backdrop-blur-md border border-white/15 text-[10.5px] font-bold text-slate-200">
                      <ClubBadge clubId={lastClubA} size="xs" />
                      <span className="truncate max-w-[110px]">
                        {getLastClubLabel(playerA)}
                      </span>
                    </span>
                  </div>

                  {/* Bottom-left player name overlay */}
                  <div className="absolute bottom-3 left-4 right-4">
                    <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-cyan-300/90">
                      {lang === 'pl' ? 'OBROŃCA WYNIKU' : 'BENCHMARK'} · {playerA.birthYear}
                    </p>
                    <h2 className="font-display font-black text-2xl sm:text-[28px] text-white leading-tight drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)] truncate">
                      {playerA.name}
                    </h2>
                  </div>
                </div>

                {/* Big Tabular-Nums Stat Readout Panel */}
                <div className="p-5 sm:p-6 flex-1 flex flex-col items-center justify-center text-center bg-gradient-to-b from-slate-50 to-white dark:from-[#0C1730] dark:to-[#091124]">
                  <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                    {lang === 'pl' ? 'MA NA KONCIE' : 'HAS RECORDED'}
                  </p>
                  <p
                    data-testid="hl-value-a"
                    className="font-display font-black font-mono-num tabular-nums text-5xl sm:text-6xl text-[#0071E3] dark:text-cyan-300 leading-none mt-1.5 drop-shadow-[0_4px_20px_rgba(34,211,238,0.28)]"
                  >
                    {valA}
                  </p>
                  <p className="text-xs sm:text-sm font-bold text-slate-600 dark:text-slate-300 mt-1.5">
                    {unitLabel}
                  </p>
                </div>
              </motion.div>
            </AnimatePresence>

            {/* GLOWING VS / VERDICT BADGE (visible on BOTH mobile & desktop!) */}
            <div
              aria-hidden="true"
              className="pointer-events-none flex items-center justify-center -my-6 md:my-0 md:absolute md:left-1/2 md:top-1/2 md:-translate-x-1/2 md:-translate-y-1/2 z-20"
            >
              <div
                className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full border-2 flex items-center justify-center font-display font-black text-sm sm:text-base tracking-wider transition-all duration-200 ${
                  verdict === 'correct'
                    ? 'bg-emerald-400 border-emerald-200 text-slate-950 scale-115 shadow-[0_0_32px_rgba(52,211,153,0.9)]'
                    : verdict === 'wrong'
                      ? 'bg-rose-500 border-rose-200 text-white scale-115 shadow-[0_0_32px_rgba(244,63,94,0.9)]'
                      : 'bg-gradient-to-br from-[#0F1E3F] via-[#0B152C] to-[#172554] border-cyan-400/75 text-cyan-200 shadow-[0_0_28px_rgba(34,211,238,0.65),inset_0_1px_1px_rgba(255,255,255,0.25)]'
                }`}
              >
                {verdict === 'correct' ? (
                  <Check className="w-7 h-7" strokeWidth={3.2} />
                ) : verdict === 'wrong' ? (
                  <X className="w-7 h-7" strokeWidth={3.2} />
                ) : (
                  'VS'
                )}
              </div>
            </div>

            {/* PLAYER B — FULL-CARD PORTRAIT CHALLENGER + 1-THUMB HIGHER / LOWER */}
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div
                key={`playerB-${playerB.id}`}
                initial={{ opacity: 0, x: 24, scale: 0.97 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: -24, scale: 0.97 }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                data-testid="hl-card-b"
                className={`rounded-[26px] overflow-hidden border bg-white dark:bg-[#0B152C] shadow-[0_22px_54px_-22px_rgba(2,8,23,0.75)] flex flex-col transition-all ${
                  verdict === 'correct'
                    ? 'border-emerald-400 ring-2 ring-emerald-400/55 shadow-[0_0_36px_-10px_rgba(52,211,153,0.75)]'
                    : verdict === 'wrong'
                      ? 'border-rose-500 ring-2 ring-rose-500/60 shadow-[0_0_36px_-10px_rgba(244,63,94,0.75)]'
                      : 'border-slate-200/80 dark:border-rose-400/25'
                }`}
              >
                {/* Full-Card Edge-to-Edge Portrait Hero */}
                <div className="relative h-[220px] sm:h-[260px] w-full overflow-hidden bg-gradient-to-b from-indigo-700 to-slate-950">
                  <PlayerAvatar
                    player={playerB}
                    variant="square-card"
                    className="w-full h-full"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#060E21] via-[#060E21]/40 to-black/25"
                  />

                  <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-950/75 backdrop-blur-md border border-white/15 text-[10.5px] font-bold text-white uppercase tracking-wider">
                      <NationBadge nationality={playerB.nationality} size="xs" lang={lang} />
                      <span className="truncate max-w-[115px]">
                        {lang === 'pl'
                          ? playerB.nationality.namePl
                          : playerB.nationality.nameEn}
                      </span>
                    </span>

                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-950/75 backdrop-blur-md border border-white/15 text-[10.5px] font-bold text-slate-200">
                      <ClubBadge clubId={lastClubB} size="xs" />
                      <span className="truncate max-w-[110px]">
                        {getLastClubLabel(playerB)}
                      </span>
                    </span>
                  </div>

                  <div className="absolute bottom-3 left-4 right-4">
                    <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-amber-300/90">
                      {lang === 'pl' ? 'PRETENDENT' : 'CHALLENGER'} · {playerB.birthYear}
                    </p>
                    <h2 className="font-display font-black text-2xl sm:text-[28px] text-white leading-tight drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)] truncate">
                      {playerB.name}
                    </h2>
                  </div>
                </div>

                {/* Interactive Higher / Lower Controls OR Animated Tabular Reveal */}
                <div className="p-5 sm:p-6 flex-1 flex flex-col items-center justify-center bg-gradient-to-b from-slate-50 to-white dark:from-[#0C1730] dark:to-[#091124]">
                  {phase === 'playing' ? (
                    <div className="w-full space-y-3 text-center">
                      <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                        {lang === 'pl'
                          ? `Ma więcej czy mniej (${unitLabel}) niż ${playerA.name}?`
                          : `Higher or lower (${unitLabel}) than ${playerA.name}?`}
                      </p>
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          data-testid="hl-btn-higher"
                          onClick={() => handleGuess('higher')}
                          className="min-h-[58px] px-4 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-black text-sm sm:text-base flex items-center justify-center gap-1.5 shadow-[0_10px_24px_-10px_rgba(16,185,129,0.85)] transition-all active:scale-[0.96] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-300"
                        >
                          <ArrowUp className="w-5 h-5" strokeWidth={3} aria-hidden="true" />
                          <span>{lang === 'pl' ? 'WYŻEJ' : 'HIGHER'}</span>
                        </button>

                        <button
                          type="button"
                          data-testid="hl-btn-lower"
                          onClick={() => handleGuess('lower')}
                          className="min-h-[58px] px-4 rounded-2xl bg-rose-500 hover:bg-rose-400 text-white font-display font-black text-sm sm:text-base flex items-center justify-center gap-1.5 shadow-[0_10px_24px_-10px_rgba(244,63,94,0.85)] transition-all active:scale-[0.96] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-300"
                        >
                          <ArrowDown className="w-5 h-5" strokeWidth={3} aria-hidden="true" />
                          <span>{lang === 'pl' ? 'NIŻEJ' : 'LOWER'}</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="text-center" role="status" aria-live="polite">
                      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                        {verdict === 'correct'
                          ? lang === 'pl'
                            ? '✓ Świetnie! +1 punkt'
                            : '✓ Correct! +1 point'
                          : verdict === 'wrong'
                            ? lang === 'pl'
                              ? '✕ Pudło! Koniec serii'
                              : '✕ Missed! Streak ended'
                            : lang === 'pl'
                              ? 'Sprawdzam…'
                              : 'Revealing…'}
                      </p>
                      <p
                        data-testid="hl-value-b"
                        className={`font-display font-black font-mono-num tabular-nums text-5xl sm:text-6xl leading-none mt-1.5 ${
                          verdict === 'correct'
                            ? 'text-emerald-500 dark:text-emerald-400'
                            : verdict === 'wrong'
                              ? 'text-rose-500 dark:text-rose-400'
                              : 'text-amber-500 dark:text-amber-300'
                        }`}
                      >
                        {animatedValueB}
                      </p>
                      <p className="text-xs sm:text-sm font-bold text-slate-600 dark:text-slate-300 mt-1.5">
                        {unitLabel}
                      </p>
                    </div>
                  )}
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          <p className="text-center text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-3 hidden sm:block">
            {lang === 'pl'
              ? 'Skróty klawiszowe: ↑ / W = Wyżej · ↓ / S = Niżej'
              : 'Keyboard shortcuts: ↑ / W = Higher · ↓ / S = Lower'}
          </p>
        </section>
      ) : (
        /* Crisp Game Over Summary with Final Duel Portrait Comparison */
        <section
          data-testid="hl-gameover-card"
          className="max-w-2xl mx-auto space-y-4"
        >
          <div className="rounded-[26px] p-6 sm:p-7 bg-white/95 dark:bg-[#0B152C]/95 border border-slate-200 dark:border-rose-400/25 shadow-[0_24px_60px_-24px_rgba(2,8,23,0.85)] text-center space-y-5 relative overflow-hidden">
            <div
              className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-72 h-40 rounded-full bg-rose-500/20 blur-3xl"
              aria-hidden="true"
            />

            <div className="relative z-10 space-y-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/16 border border-amber-400/40 text-amber-800 dark:text-amber-300 text-xs font-extrabold">
                <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {lang === 'pl'
                    ? `Twój rekord: ${bestScore} · ${diffOption?.dot ?? ''} ${diffOption?.labelPl ?? ''}`
                    : `Personal Best: ${bestScore} · ${diffOption?.dot ?? ''} ${diffOption?.labelEn ?? ''}`}
                </span>
              </span>

              <h2 className="font-display font-black font-mono-num tabular-nums text-5xl sm:text-6xl text-slate-900 dark:text-white leading-none pt-1">
                {score}{' '}
                <span className="text-xl sm:text-2xl font-bold text-slate-500 dark:text-slate-400">
                  {lang === 'pl' ? 'pkt' : 'pts'}
                </span>
              </h2>
            </div>

            {/* Decisive Duel Recap Mini-Portraits */}
            <div className="relative z-10 grid grid-cols-2 gap-3 max-w-md mx-auto">
              <div className="rounded-2xl p-3 bg-slate-100/90 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 flex flex-col items-center gap-1.5">
                <PlayerAvatar player={playerA} size="md" />
                <p className="text-xs font-bold text-slate-900 dark:text-white truncate max-w-full">
                  {playerA.name}
                </p>
                <p className="font-mono-num tabular-nums text-2xl font-black text-[#0071E3] dark:text-cyan-300 leading-none">
                  {valA}
                </p>
                <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                  {unitLabel}
                </p>
              </div>

              <div className="rounded-2xl p-3 bg-rose-500/[0.08] dark:bg-rose-500/[0.12] border border-rose-400/35 flex flex-col items-center gap-1.5">
                <PlayerAvatar player={playerB} size="md" />
                <p className="text-xs font-bold text-slate-900 dark:text-white truncate max-w-full">
                  {playerB.name}
                </p>
                <p className="font-mono-num tabular-nums text-2xl font-black text-rose-500 dark:text-rose-400 leading-none">
                  {valB}
                </p>
                <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                  {unitLabel}
                </p>
              </div>
            </div>

            <div className="relative z-10 flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                data-testid="hl-replay-btn"
                onClick={() => {
                  triggerHaptic(10);
                  startFreshRun(metric);
                }}
                className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-sm font-black shadow-[0_10px_24px_-8px_rgba(34,211,238,0.85)] transition-all active:scale-[0.97] cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                <span>{lang === 'pl' ? 'Zagraj jeszcze raz' : 'Play again'}</span>
              </button>

              <button
                type="button"
                data-testid="hl-share-btn"
                onClick={() => void handleShare()}
                className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white/10 dark:hover:bg-white/15 border border-slate-700/50 dark:border-white/15 text-white text-sm font-bold transition-all active:scale-[0.97] cursor-pointer"
              >
                <Share2 className="w-4 h-4 text-cyan-400" aria-hidden="true" />
                <span>{lang === 'pl' ? 'Udostępnij wynik' : 'Share result'}</span>
              </button>
            </div>
          </div>

          <ShareResultBar
            lang={lang}
            badgeLabel={lang === 'pl' ? 'Koniec serii' : 'Run complete'}
            isVictory={score >= 5}
            headline={
              lang === 'pl'
                ? `${score} pkt · Rekord: ${bestScore}`
                : `${score} pts · Best: ${bestScore}`
            }
            subtitle={
              lang === 'pl'
                ? `${playerA.name} (${valA}) vs ${playerB.name} (${valB}) — ${unitLabel}`
                : `${playerA.name} (${valA}) vs ${playerB.name} (${valB}) — ${unitLabel}`
            }
            onShare={handleShare}
            shareTestId="hl-share-bar-btn"
            onPlayAgain={() => startFreshRun(metric)}
            playAgainLabel={lang === 'pl' ? 'Nowy pojedynek' : 'New duel'}
            playAgainTestId="hl-play-again-bar-btn"
            testId="hl-share-bar"
          />
        </section>
      )}
    </div>
  );
});

export default HigherLowerGame;
