import { memo, useCallback, useEffect, useRef, useState } from 'react';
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
import { triggerHaptic } from '../../utils/haptics';
import { GAMES_PLAYERS_BY_ID } from '../../data/gamesPlayers';
import {
  applySprintAnswer,
  buildSprintShareText,
  generateSprintQuestion,
  getSprintComboMultiplier,
  getSprintDurationSec,
  type SprintQuestion,
} from './footballSprintEngine';
import { ClubBadge, NationBadge, PlayerAvatar } from './ui';
import { ConfettiBurst } from './ui/ConfettiBurst';

export interface FootballSprintGameProps {
  lang: Language;
  difficulty?: GameDifficulty;
  onDifficultyChange?: (next: GameDifficulty) => void;
  onNotify?: (text: string, tone?: 'sapphire' | 'gold') => void;
  onStatsUpdated?: () => void;
}

type SprintPhase = 'ready' | 'playing' | 'finished';

export const FootballSprintGame = memo(function FootballSprintGame({
  lang,
  difficulty: difficultyProp,
  onNotify,
  onStatsUpdated,
}: FootballSprintGameProps) {
  const difficulty: GameDifficulty = difficultyProp ?? readGameDifficulty();
  const durationSec = getSprintDurationSec(difficulty);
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
  const [question, setQuestion] = useState<SprintQuestion>(() =>
    generateSprintQuestion(0, Math.random, undefined, difficulty)
  );
  const [flashAnswer, setFlashAnswer] = useState<{
    optionId: string;
    isCorrect: boolean;
  } | null>(null);
  const [bonusPulse, setBonusPulse] = useState<number>(0);

  const seqRef = useRef<number>(1);
  const nextTimerRef = useRef<number | null>(null);
  const answeringRef = useRef<boolean>(false);
  const finishedRoundRef = useRef<boolean>(false);
  const scoreRef = useRef<number>(0);
  const correctRef = useRef<number>(0);
  const answeredRef = useRef<number>(0);

  scoreRef.current = score;
  correctRef.current = correctCount;
  answeredRef.current = totalAnswered;

  const clearPendingAdvance = useCallback(() => {
    if (nextTimerRef.current !== null) {
      window.clearTimeout(nextTimerRef.current);
      nextTimerRef.current = null;
    }
    answeringRef.current = false;
  }, []);

  useEffect(() => clearPendingAdvance, [clearPendingAdvance]);

  // Sync duration & full state when difficulty changes while mounted
  const prevDiffRef = useRef(difficulty);
  useEffect(() => {
    if (prevDiffRef.current !== difficulty) {
      prevDiffRef.current = difficulty;
      clearPendingAdvance();
      finishedRoundRef.current = false;
      seqRef.current = 1;
      setPhase('ready');
      setTimeLeft(getSprintDurationSec(difficulty));
      setScore(0);
      setStreak(0);
      setMaxStreak(0);
      setCorrectCount(0);
      setTotalAnswered(0);
      setBonusPulse(0);
      setFlashAnswer(null);
      setQuestion(generateSprintQuestion(0, Math.random, undefined, difficulty));
    }
  }, [difficulty, clearPendingAdvance]);

  const finishRound = useCallback(() => {
    if (finishedRoundRef.current) return;
    finishedRoundRef.current = true;
    clearPendingAdvance();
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
  }, [clearPendingAdvance, onStatsUpdated]);

  // 1-second countdown timer while playing (pure state decrement; completion handled in separate effect)
  useEffect(() => {
    if (phase !== 'playing') return;
    const intervalId = window.setInterval(() => {
      setTimeLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, [phase]);

  useEffect(() => {
    if (phase === 'playing' && timeLeft === 0) {
      finishRound();
    }
  }, [phase, timeLeft, finishRound]);

  const handleStart = useCallback(() => {
    clearPendingAdvance();
    finishedRoundRef.current = false;
    triggerHaptic(12);
    seqRef.current = 1;
    setTimeLeft(durationSec);
    setScore(0);
    setStreak(0);
    setMaxStreak(0);
    setCorrectCount(0);
    setTotalAnswered(0);
    setFlashAnswer(null);
    setBonusPulse(0);
    setQuestion(generateSprintQuestion(0, Math.random, undefined, difficulty));
    setPhase('playing');
  }, [clearPendingAdvance, durationSec, difficulty]);

  const handleSelectOption = useCallback(
    (optionId: string) => {
      if (phase !== 'playing' || flashAnswer !== null || answeringRef.current) return;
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
        setQuestion(generateSprintQuestion(nextSeq, Math.random, undefined, difficulty));
        setFlashAnswer(null);
      }, 240);
    },
    [phase, flashAnswer, question.correctOptionId, streak, bestScore, difficulty]
  );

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
  }, [score, correctCount, totalAnswered, maxStreak, bestScore, durationSec, lang, onNotify]);

  const currentMultiplier = getSprintComboMultiplier(streak);
  const timerPct = Math.min(100, Math.round((timeLeft / durationSec) * 100));
  const accuracyPct =
    totalAnswered > 0 ? Math.round((correctCount / totalAnswered) * 100) : 0;

  return (
    <div className="space-y-5" data-testid="football-sprint-game">
      <ConfettiBurst active={phase === 'finished' && score > 0} />
      {/* Top Compact Header */}
      <section className="glass-card rounded-[24px] p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="font-display font-bold text-xl sm:text-2xl text-[#1D1D1F] dark:text-[#F5F5F7] leading-tight">
              {lang === 'pl' ? `Sprint ${durationSec} sekund` : `${durationSec}-Second Football Sprint`}
            </h1>
            <p className="text-xs sm:text-[13px] text-[#515154] dark:text-[#A1A1AA] mt-0.5">
              {lang === 'pl'
                ? 'Szybki quiz na czas · Combo x2/x3 · +2s za każde 5 trafień z rzędu'
                : 'Fast blitz trivia · x2/x3 combo multiplier · +2s every 5-streak'}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              data-testid="sprint-best-pill"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FFB340]/14 border border-[#FFB340]/32 text-[#B45309] dark:text-[#FFB340] text-xs font-bold font-mono-num"
            >
              <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {lang === 'pl' ? `Rekord: ${bestScore}` : `Best: ${bestScore}`}
              </span>
            </span>
          </div>
        </div>

        {/* Live Timer + Combo HUD while playing */}
        {phase === 'playing' && (
          <div className="space-y-2 pt-2 border-t border-black/[0.06] dark:border-white/[0.07]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  data-testid="sprint-timer"
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs sm:text-sm font-extrabold font-mono-num ${
                    timeLeft <= 10
                      ? 'bg-[#FF375F]/18 border-[#FF375F]/45 text-[#D70039] dark:text-[#FF6482]'
                      : 'apple-meta-tag'
                  }`}
                >
                  <Timer className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{timeLeft}s</span>
                </span>

                <AnimatePresence>
                  {bonusPulse > 0 && (
                    <motion.span
                      key={bonusPulse}
                      initial={{ opacity: 0, y: 6, scale: 0.9 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.25 }}
                      className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#30D158]/20 border border-[#30D158]/40 text-[#15803D] dark:text-[#4ADE80] text-[11px] font-extrabold font-mono-num"
                    >
                      +2s!
                    </motion.span>
                  )}
                </AnimatePresence>
              </div>

              <div className="flex items-center gap-2">
                <span
                  data-testid="sprint-score"
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#0A84FF]/14 border border-[#0A84FF]/35 text-[#0071E3] dark:text-[#5AC8FA] text-xs font-extrabold font-mono-num"
                >
                  <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{score} {lang === 'pl' ? 'pkt' : 'pts'}</span>
                </span>

                <span
                  data-testid="sprint-combo-pill"
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-xs font-extrabold font-mono-num ${
                    currentMultiplier === 3
                      ? 'bg-[#BF5AF2]/20 border-[#BF5AF2]/45 text-[#7E22CE] dark:text-[#E2B4FF]'
                      : currentMultiplier === 2
                      ? 'bg-[#FFB340]/20 border-[#FFB340]/45 text-[#92400E] dark:text-[#FFD685]'
                      : 'apple-meta-tag'
                  }`}
                >
                  <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>x{currentMultiplier}</span>
                </span>
              </div>
            </div>

            <div className="h-2 w-full rounded-full bg-black/[0.06] dark:bg-white/[0.08] overflow-hidden">
              <div
                className={`h-full rounded-full transition-[width] duration-500 ease-linear ${
                  timeLeft <= 10
                    ? 'bg-[#FF375F]'
                    : 'bg-gradient-to-r from-[#0A84FF] to-[#5AC8FA]'
                }`}
                style={{ width: `${timerPct}%` }}
              />
            </div>
          </div>
        )}
      </section>

      {/* Ready / Start Screen */}
      {phase === 'ready' && (
        <section
          data-testid="sprint-ready-card"
          className="max-w-2xl mx-auto glass-card rounded-[26px] p-6 sm:p-9 text-center space-y-5 relative overflow-hidden"
        >
          <div
            className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-72 h-40 rounded-full bg-[#5AC8FA]/18 blur-3xl"
            aria-hidden="true"
          />

          <div className="relative z-10 w-16 h-16 mx-auto rounded-2xl bg-[#5AC8FA]/16 border border-[#5AC8FA]/35 flex items-center justify-center text-[#0284C7] dark:text-[#64D2FF]">
            <Timer className="w-8 h-8" strokeWidth={2.1} aria-hidden="true" />
          </div>

          <div className="relative z-10 space-y-2 max-w-md mx-auto">
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#1D1D1F] dark:text-[#F5F5F7]">
              {lang === 'pl' ? `Gotowy na ${durationSec} sekund?` : `Ready for ${durationSec} seconds?`}
            </h2>
            <p className="text-xs sm:text-sm text-[#515154] dark:text-[#A1A1AA] leading-relaxed">
              {lang === 'pl'
                ? '100% faktów o klubach, trofeach i reprezentacjach. Seria 3 trafień uruchamia mnożnik x2, seria 6 daje x3, a każde 5 trafień dodaje +2 sekundy!'
                : '100% verified football facts on clubs, trophies, and nations. 3 in a row activates x2, 6 in a row gives x3, and every 5-streak adds +2 seconds!'}
            </p>
          </div>

          <div className="relative z-10 grid grid-cols-3 gap-2 max-w-sm mx-auto">
            <div className="rounded-2xl p-2.5 bg-black/[0.035] dark:bg-white/[0.04] border border-black/[0.06] dark:border-white/[0.07]">
              <p className="font-mono-num text-sm font-extrabold text-[#FFB340]">x2</p>
              <p className="text-[10px] text-[#6E6E73] dark:text-[#8E8E93]">
                {lang === 'pl' ? 'od 3 z rzędu' : 'at 3 streak'}
              </p>
            </div>
            <div className="rounded-2xl p-2.5 bg-black/[0.035] dark:bg-white/[0.04] border border-black/[0.06] dark:border-white/[0.07]">
              <p className="font-mono-num text-sm font-extrabold text-[#D896FF]">x3</p>
              <p className="text-[10px] text-[#6E6E73] dark:text-[#8E8E93]">
                {lang === 'pl' ? 'od 6 z rzędu' : 'at 6 streak'}
              </p>
            </div>
            <div className="rounded-2xl p-2.5 bg-black/[0.035] dark:bg-white/[0.04] border border-black/[0.06] dark:border-white/[0.07]">
              <p className="font-mono-num text-sm font-extrabold text-[#30D158]">+2s</p>
              <p className="text-[10px] text-[#6E6E73] dark:text-[#8E8E93]">
                {lang === 'pl' ? 'co 5 z rzędu' : 'every 5'}
              </p>
            </div>
          </div>

          <div className="relative z-10 pt-1">
            <button
              type="button"
              data-testid="sprint-start-btn"
              onClick={handleStart}
              className="inline-flex items-center justify-center gap-2 min-h-[50px] px-8 rounded-full bg-[#0A84FF] hover:bg-[#0071E3] dark:hover:bg-[#2997FF] text-white text-sm sm:text-base font-bold shadow-[0_10px_28px_-8px_rgba(10,132,255,0.8)] transition-all active:scale-[0.97] cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" aria-hidden="true" />
              <span>{lang === 'pl' ? 'Rozpocznij Sprint' : 'Start Sprint'}</span>
            </button>
          </div>
        </section>
      )}

      {/* Active Blitz Question Screen */}
      {phase === 'playing' && (
        <section
          data-testid="sprint-question-card"
          className="max-w-2xl mx-auto glass-card rounded-[26px] p-5 sm:p-6 space-y-5"
        >
          <div className="space-y-1.5 text-center">
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full apple-meta-tag text-[10.5px] font-bold uppercase tracking-wider font-mono-num">
              {lang === 'pl'
                ? `Pytanie #${totalAnswered + 1} · Seria: ${streak}`
                : `Question #${totalAnswered + 1} · Streak: ${streak}`}
            </span>
            <h2 className="font-display font-bold text-lg sm:text-2xl text-[#1D1D1F] dark:text-[#F5F5F7] leading-snug pt-1">
              {lang === 'pl' ? question.promptPl : question.promptEn}
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {question.options.map((opt) => {
              const isPicked = flashAnswer?.optionId === opt.id;
              const isCorrectOption = opt.id === question.correctOptionId;
              const showCorrectHighlight = flashAnswer !== null && isCorrectOption;
              const showWrongHighlight = isPicked && !flashAnswer.isCorrect;
              const optionPlayer =
                opt.badgeKind === 'player' ? GAMES_PLAYERS_BY_ID[opt.id] : undefined;

              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`sprint-option-${opt.id}`}
                  disabled={flashAnswer !== null}
                  onClick={() => handleSelectOption(opt.id)}
                  className={`min-h-[56px] px-4 py-3 rounded-2xl border flex items-center justify-between gap-2.5 text-left font-display font-bold text-sm sm:text-[15px] transition-all active:scale-[0.97] cursor-pointer ${
                    showCorrectHighlight
                      ? 'bg-[#30D158]/20 border-[#30D158]/60 text-[#15803D] dark:text-[#6EE7B7]'
                      : showWrongHighlight
                      ? 'bg-[#FF375F]/20 border-[#FF375F]/60 text-[#D70039] dark:text-[#FF8DA1]'
                      : 'bg-black/[0.035] dark:bg-white/[0.05] hover:bg-[#0A84FF]/12 hover:border-[#0A84FF]/45 border-black/[0.07] dark:border-white/[0.10] text-[#1D1D1F] dark:text-[#F5F5F7]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    {opt.badgeKind === 'club' ? (
                      <ClubBadge clubId={opt.id} size="sm" />
                    ) : opt.badgeKind === 'nation' ? (
                      <NationBadge nationality={opt.id} size="sm" lang={lang} />
                    ) : optionPlayer ? (
                      <PlayerAvatar player={optionPlayer} size="xs" />
                    ) : opt.badge ? (
                      <NationBadge nationality={opt.badge} size="sm" lang={lang} />
                    ) : null}
                    <span className="truncate">
                      {lang === 'pl' ? opt.labelPl : opt.labelEn}
                    </span>
                  </span>

                  {showCorrectHighlight && (
                    <Check className="w-4 h-4 text-[#30D158] shrink-0" strokeWidth={2.8} aria-hidden="true" />
                  )}
                  {showWrongHighlight && (
                    <X className="w-4 h-4 text-[#FF375F] shrink-0" strokeWidth={2.8} aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Finished Summary Screen */}
      {phase === 'finished' && (
        <section
          data-testid="sprint-finished-card"
          className="max-w-2xl mx-auto glass-card rounded-[26px] p-6 sm:p-8 text-center space-y-5 relative overflow-hidden"
        >
          <div
            className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-72 h-40 rounded-full bg-[#30D158]/18 blur-3xl"
            aria-hidden="true"
          />

          <div className="relative z-10 space-y-1.5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#30D158]/16 border border-[#30D158]/35 text-[#1D9A43] dark:text-[#30D158] text-xs font-bold uppercase tracking-wider">
              <Zap className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{lang === 'pl' ? 'Czas minął!' : 'Time is up!'}</span>
            </span>

            <h2 className="font-display font-extrabold font-mono-num text-4xl sm:text-5xl text-[#1D1D1F] dark:text-[#F5F5F7] pt-1">
              {score}{' '}
              <span className="text-xl sm:text-2xl font-bold text-[#6E6E73] dark:text-[#8E8E93]">
                {lang === 'pl' ? 'pkt' : 'pts'}
              </span>
            </h2>
          </div>

          <div className="relative z-10 grid grid-cols-3 gap-2.5 max-w-md mx-auto">
            <div className="rounded-2xl p-3 bg-black/[0.035] dark:bg-white/[0.04] border border-black/[0.06] dark:border-white/[0.07]">
              <p className="text-[10px] font-semibold uppercase text-[#6E6E73] dark:text-[#8E8E93]">
                {lang === 'pl' ? 'Trafienia' : 'Accuracy'}
              </p>
              <p className="font-mono-num text-sm sm:text-base font-extrabold text-[#1D1D1F] dark:text-[#F5F5F7] mt-0.5">
                {correctCount}/{totalAnswered} ({accuracyPct}%)
              </p>
            </div>

            <div className="rounded-2xl p-3 bg-black/[0.035] dark:bg-white/[0.04] border border-black/[0.06] dark:border-white/[0.07]">
              <p className="text-[10px] font-semibold uppercase text-[#6E6E73] dark:text-[#8E8E93]">
                {lang === 'pl' ? 'Max seria' : 'Max streak'}
              </p>
              <p className="font-mono-num text-sm sm:text-base font-extrabold text-[#FFB340] mt-0.5">
                🔥 {maxStreak}
              </p>
            </div>

            <div className="rounded-2xl p-3 bg-black/[0.035] dark:bg-white/[0.04] border border-black/[0.06] dark:border-white/[0.07]">
              <p className="text-[10px] font-semibold uppercase text-[#6E6E73] dark:text-[#8E8E93]">
                {lang === 'pl' ? 'Rekord' : 'Best'}
              </p>
              <p className="font-mono-num text-sm sm:text-base font-extrabold text-[#0071E3] dark:text-[#5AC8FA] mt-0.5">
                {bestScore}
              </p>
            </div>
          </div>

          <div className="relative z-10 flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              data-testid="sprint-replay-btn"
              onClick={handleStart}
              className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 rounded-full bg-[#0A84FF] hover:bg-[#0071E3] dark:hover:bg-[#2997FF] text-white text-sm font-semibold shadow-[0_8px_22px_-8px_rgba(10,132,255,0.75)] transition-all active:scale-[0.97] cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>{lang === 'pl' ? 'Zagraj jeszcze raz' : 'Play again'}</span>
            </button>

            <button
              type="button"
              data-testid="sprint-share-btn"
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

export default FootballSprintGame;
