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
import { GAME_CLUBS, type GamePlayer } from '../../data/gamesPlayers';
import { ClubBadge, NationBadge, PlayerAvatar } from './ui';
import {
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
  pickInitialDuel,
  pickNextChallenger,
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

const REVEAL_DURATION_MS = 400;
const ADVANCE_DELAY_MS = 680;
const RECENT_HISTORY_LIMIT = 24;

function getLastClubLabel(player: GamePlayer): string {
  const lastId = player.clubs[player.clubs.length - 1];
  if (!lastId) return player.currentLeague;
  return GAME_CLUBS[lastId]?.name ?? player.currentLeague;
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
    pickInitialDuel('goals', Math.random, undefined, difficulty)
  );
  const [score, setScore] = useState<number>(0);
  const [bestScore, setBestScore] = useState<number>(
    () => readGamesStats().perGame.higher_lower.bestScore
  );
  const [phase, setPhase] = useState<DuelPhase>('playing');
  const [verdict, setVerdict] = useState<'correct' | 'wrong' | null>(null);
  const [animatedValueB, setAnimatedValueB] = useState<number>(0);

  const recentIdsRef = useRef<string[]>([pair[0].id, pair[1].id]);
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
      const nextPair = pickInitialDuel(nextMetric, Math.random, undefined, nextDiff);
      recentIdsRef.current = [nextPair[0].id, nextPair[1].id];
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
            const recentSet = new Set(recentIdsRef.current);
            const challenger = pickNextChallenger(
              playerB,
              metric,
              recentSet,
              Math.random,
              undefined,
              difficulty
            );
            recentIdsRef.current = [
              ...recentIdsRef.current.slice(-REVEAL_HISTORY_SLICE),
              challenger.id,
            ];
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
        // Smooth cubic ease-out count-up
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
  const unitLabel =
    metric === 'goals'
      ? lang === 'pl'
        ? 'goli w karierze'
        : 'career goals'
      : lang === 'pl'
      ? 'meczów w kadrze'
      : 'international caps';

  return (
    <div className="space-y-5" data-testid="higher-lower-game">
      <ConfettiBurst active={phase === 'gameover' && score >= 1} />
      {/* Top Header & Goals / Caps Switcher */}
      <section className="glass-card rounded-[24px] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="font-display font-bold text-xl sm:text-2xl text-[#1D1D1F] dark:text-[#F5F5F7] leading-tight">
              {lang === 'pl' ? 'Wyżej czy Niżej?' : 'Higher or Lower?'}
            </h1>
            <p className="text-xs sm:text-[13px] text-[#515154] dark:text-[#A1A1AA] mt-0.5">
              {lang === 'pl'
                ? 'Zgadnij, kto ma wyższy wynik — jedna pomyłka kończy serię!'
                : 'Guess who has the higher stat — one miss ends your run!'}
            </p>
          </div>

          <div
            role="group"
            aria-label={lang === 'pl' ? 'Kategoria statystyk' : 'Stat category'}
            className="inline-flex items-center p-1 rounded-2xl bg-black/[0.045] dark:bg-white/[0.06] border border-black/[0.06] dark:border-white/[0.08] self-start sm:self-auto"
          >
            <button
              type="button"
              data-testid="hl-metric-goals"
              onClick={() => handleSwitchMetric('goals')}
              aria-pressed={metric === 'goals'}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                metric === 'goals'
                  ? 'bg-[#0A84FF] text-white shadow-[0_4px_12px_-4px_rgba(10,132,255,0.7)]'
                  : 'text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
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
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                metric === 'caps'
                  ? 'bg-[#0A84FF] text-white shadow-[0_4px_12px_-4px_rgba(10,132,255,0.7)]'
                  : 'text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
              }`}
            >
              <Globe className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{lang === 'pl' ? '🌍 Mecze w kadrze' : '🌍 Intl Caps'}</span>
            </button>
          </div>
        </div>

        {/* Live Score & Record Pills */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-black/[0.06] dark:border-white/[0.07]">
          <div className="flex items-center gap-2">
            <span
              data-testid="hl-score-pill"
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#30D158]/14 border border-[#30D158]/32 text-[#1D9A43] dark:text-[#30D158] text-xs font-bold font-mono-num"
            >
              <Flame className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {lang === 'pl' ? `Wynik: ${score}` : `Score: ${score}`}
              </span>
            </span>

            <span
              data-testid="hl-best-pill"
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFB340]/14 border border-[#FFB340]/32 text-[#B45309] dark:text-[#FFB340] text-xs font-bold font-mono-num"
            >
              <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {lang === 'pl'
                  ? `Twój rekord: ${bestScore}`
                  : `Best: ${bestScore}`}
              </span>
            </span>
          </div>
        </div>
      </section>

      {/* Active Duel Stage or Crisp Game Over Card */}
      {phase !== 'gameover' ? (
        <section className="max-w-3xl mx-auto relative">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4 relative">
            {/* Player A — Known Stat */}
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div
                key={`playerA-${playerA.id}`}
                initial={{ opacity: 0, x: 24, scale: 0.97 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: -24, scale: 0.97 }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                data-testid="hl-card-a"
                className="glass-card rounded-[24px] p-5 sm:p-6 flex flex-col justify-between gap-4 min-h-[215px] sm:min-h-[260px] relative overflow-hidden"
              >
                <div
                  className="pointer-events-none absolute -top-16 -left-16 w-48 h-48 rounded-full bg-[#0A84FF]/14 blur-3xl"
                  aria-hidden="true"
                />

                <div className="relative z-10 flex items-start gap-3.5">
                  <PlayerAvatar player={playerA} size="lg" />
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full apple-meta-tag text-[10.5px] font-bold uppercase tracking-wider">
                      <NationBadge nationality={playerA.nationality} size="xs" lang={lang} />
                      <span>
                        {lang === 'pl'
                          ? playerA.nationality.namePl
                          : playerA.nationality.nameEn}
                      </span>
                    </span>
                    <h2 className="font-display font-bold text-2xl sm:text-[26px] text-[#1D1D1F] dark:text-[#F5F5F7] leading-tight truncate">
                      {playerA.name}
                    </h2>
                    <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] flex items-center gap-1.5 min-w-0">
                      <ClubBadge clubId={playerA.clubs[playerA.clubs.length - 1] ?? playerA.primaryClub} size="xs" />
                      <span className="truncate">
                        {getLastClubLabel(playerA)} · {playerA.birthYear}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="relative z-10 pt-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73] dark:text-[#8E8E93]">
                    {lang === 'pl' ? 'Ma na koncie' : 'Has recorded'}
                  </p>
                  <p
                    data-testid="hl-value-a"
                    className="font-display font-extrabold font-mono-num text-4xl sm:text-5xl text-[#0071E3] dark:text-[#5AC8FA] leading-none mt-1"
                  >
                    {valA}
                  </p>
                  <p className="text-xs sm:text-sm font-semibold text-[#515154] dark:text-[#A1A1AA] mt-1">
                    {unitLabel}
                  </p>
                </div>
              </motion.div>
            </AnimatePresence>

            {/* Center VS / Verdict Floating Badge */}
            <div
              aria-hidden="true"
              className="pointer-events-none hidden md:flex items-center justify-center absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-20"
            >
              <div
                className={`w-12 h-12 rounded-full border-2 flex items-center justify-center font-display font-extrabold text-xs shadow-xl transition-all duration-200 ${
                  verdict === 'correct'
                    ? 'bg-[#30D158] border-[#6EE7B7] text-[#050507] scale-110'
                    : verdict === 'wrong'
                    ? 'bg-[#FF375F] border-[#FDA4AF] text-white scale-110'
                    : 'bg-[#12141D] border-white/15 text-white'
                }`}
              >
                {verdict === 'correct' ? (
                  <Check className="w-6 h-6" strokeWidth={3} />
                ) : verdict === 'wrong' ? (
                  <X className="w-6 h-6" strokeWidth={3} />
                ) : (
                  'VS'
                )}
              </div>
            </div>

            {/* Player B — Challenger with Big 1-Thumb Higher / Lower Buttons */}
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div
                key={`playerB-${playerB.id}`}
                initial={{ opacity: 0, x: 24, scale: 0.97 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: -24, scale: 0.97 }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                data-testid="hl-card-b"
                className={`glass-card rounded-[24px] p-5 sm:p-6 flex flex-col justify-between gap-4 min-h-[245px] sm:min-h-[260px] relative overflow-hidden transition-colors ${
                  verdict === 'correct'
                    ? 'ring-2 ring-[#30D158]/60'
                    : verdict === 'wrong'
                    ? 'ring-2 ring-[#FF375F]/65'
                    : ''
                }`}
              >
                <div
                  className="pointer-events-none absolute -bottom-16 -right-16 w-48 h-48 rounded-full bg-[#FF375F]/14 blur-3xl"
                  aria-hidden="true"
                />

                <div className="relative z-10 flex items-start gap-3.5">
                  <PlayerAvatar player={playerB} size="lg" />
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full apple-meta-tag text-[10.5px] font-bold uppercase tracking-wider">
                      <NationBadge nationality={playerB.nationality} size="xs" lang={lang} />
                      <span>
                        {lang === 'pl'
                          ? playerB.nationality.namePl
                          : playerB.nationality.nameEn}
                      </span>
                    </span>
                    <h2 className="font-display font-bold text-2xl sm:text-[26px] text-[#1D1D1F] dark:text-[#F5F5F7] leading-tight truncate">
                      {playerB.name}
                    </h2>
                    <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] flex items-center gap-1.5 min-w-0">
                      <ClubBadge clubId={playerB.clubs[playerB.clubs.length - 1] ?? playerB.primaryClub} size="xs" />
                      <span className="truncate">
                        {getLastClubLabel(playerB)} · {playerB.birthYear}
                      </span>
                    </p>
                  </div>
                </div>

                {phase === 'playing' ? (
                  <div className="relative z-10 space-y-2.5">
                    <p className="text-xs font-semibold text-[#515154] dark:text-[#A1A1AA]">
                      {lang === 'pl'
                        ? `Ma więcej czy mniej (${unitLabel}) niż ${playerA.name}?`
                        : `Higher or lower (${unitLabel}) than ${playerA.name}?`}
                    </p>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        data-testid="hl-btn-higher"
                        onClick={() => handleGuess('higher')}
                        className="min-h-[54px] px-4 rounded-2xl bg-[#30D158]/16 hover:bg-[#30D158]/26 border border-[#30D158]/45 text-[#15803D] dark:text-[#4ADE80] font-display font-extrabold text-sm sm:text-base flex items-center justify-center gap-1.5 transition-all active:scale-[0.96] cursor-pointer"
                      >
                        <ArrowUp className="w-4 h-4" strokeWidth={2.8} aria-hidden="true" />
                        <span>{lang === 'pl' ? 'WYŻEJ' : 'HIGHER'}</span>
                      </button>

                      <button
                        type="button"
                        data-testid="hl-btn-lower"
                        onClick={() => handleGuess('lower')}
                        className="min-h-[54px] px-4 rounded-2xl bg-[#FF375F]/15 hover:bg-[#FF375F]/24 border border-[#FF375F]/45 text-[#D70039] dark:text-[#FF6482] font-display font-extrabold text-sm sm:text-base flex items-center justify-center gap-1.5 transition-all active:scale-[0.96] cursor-pointer"
                      >
                        <ArrowDown className="w-4 h-4" strokeWidth={2.8} aria-hidden="true" />
                        <span>{lang === 'pl' ? 'NIŻEJ' : 'LOWER'}</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="relative z-10 pt-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73] dark:text-[#8E8E93]">
                      {verdict === 'correct'
                        ? lang === 'pl'
                          ? 'Świetnie! +1 punkt'
                          : 'Correct! +1 point'
                        : verdict === 'wrong'
                        ? lang === 'pl'
                          ? 'Pudło!'
                          : 'Missed!'
                        : lang === 'pl'
                        ? 'Sprawdzam…'
                        : 'Revealing…'}
                    </p>
                    <p
                      data-testid="hl-value-b"
                      className={`font-display font-extrabold font-mono-num text-4xl sm:text-5xl leading-none mt-1 ${
                        verdict === 'correct'
                          ? 'text-[#30D158]'
                          : verdict === 'wrong'
                          ? 'text-[#FF375F]'
                          : 'text-[#FFB340]'
                      }`}
                    >
                      {animatedValueB}
                    </p>
                    <p className="text-xs sm:text-sm font-semibold text-[#515154] dark:text-[#A1A1AA] mt-1">
                      {unitLabel}
                    </p>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </section>
      ) : (
        /* Crisp Game Over Summary */
        <section
          data-testid="hl-gameover-card"
          className="max-w-2xl mx-auto glass-card rounded-[26px] p-6 sm:p-8 text-center space-y-5 relative overflow-hidden"
        >
          <div
            className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-72 h-40 rounded-full bg-[#FF375F]/18 blur-3xl"
            aria-hidden="true"
          />

          <div className="relative z-10 space-y-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFB340]/16 border border-[#FFB340]/35 text-[#B45309] dark:text-[#FFB340] text-xs font-bold">
              <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {lang === 'pl'
                  ? `Twój rekord: ${bestScore}`
                  : `Personal Best: ${bestScore}`}
              </span>
            </span>

            <h2 className="font-display font-extrabold font-mono-num text-4xl sm:text-5xl text-[#1D1D1F] dark:text-[#F5F5F7]">
              {score}{' '}
              <span className="text-xl sm:text-2xl font-bold text-[#6E6E73] dark:text-[#8E8E93]">
                {lang === 'pl' ? 'pkt' : 'pts'}
              </span>
            </h2>

            <p className="text-xs sm:text-sm text-[#515154] dark:text-[#A1A1AA] max-w-md mx-auto flex flex-wrap items-center justify-center gap-1.5">
              <span className="inline-flex items-center gap-1">
                <NationBadge nationality={playerA.nationality} size="xs" lang={lang} />
                <strong>{playerA.name}</strong> ({valA})
              </span>
              <span>vs</span>
              <span className="inline-flex items-center gap-1">
                <NationBadge nationality={playerB.nationality} size="xs" lang={lang} />
                <strong>{playerB.name}</strong> ({valB})
              </span>
              <span>— {unitLabel}</span>
            </p>
          </div>

          <div className="relative z-10 flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              data-testid="hl-replay-btn"
              onClick={() => {
                triggerHaptic(10);
                startFreshRun(metric);
              }}
              className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 rounded-full bg-[#0A84FF] hover:bg-[#0071E3] dark:hover:bg-[#2997FF] text-white text-sm font-semibold shadow-[0_8px_22px_-8px_rgba(10,132,255,0.75)] transition-all active:scale-[0.97] cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>{lang === 'pl' ? 'Zagraj jeszcze raz' : 'Play again'}</span>
            </button>

            <button
              type="button"
              data-testid="hl-share-btn"
              onClick={() => void handleShare()}
              className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 rounded-full bg-black/[0.05] hover:bg-black/[0.09] dark:bg-white/[0.08] dark:hover:bg-white/[0.14] border border-black/[0.07] dark:border-white/[0.12] text-[#1D1D1F] dark:text-[#F5F5F7] text-sm font-semibold transition-all active:scale-[0.97] cursor-pointer"
            >
              <Share2 className="w-4 h-4 text-[#0A84FF]" aria-hidden="true" />
              <span>{lang === 'pl' ? 'Udostępnij wynik' : 'Share result'}</span>
            </button>
          </div>
        </section>
      )}
    </div>
  );
});

const REVEAL_HISTORY_SLICE = RECENT_HISTORY_LIMIT - 1;

export default HigherLowerGame;
