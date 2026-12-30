import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  Infinity as InfinityIcon,
  Lightbulb,
  Lock,
  Share2,
  Shuffle,
  Trophy,
} from 'lucide-react';
import type { Language } from '../../types/portal';
import {
  GAMES_PLAYERS_BY_ID,
  type GamePlayer,
} from '../../data/gamesPlayers';
import {
  ClubBadge,
  ClubKitIcon,
  NationBadge,
  PlayerAvatar,
  PlayerSearchInput,
} from './ui';
import {
  getPlayerSurnameHint,
  readGameDifficulty,
  recordGameCompletion,
  shareGameResult,
  type GameDifficulty,
} from '../../utils/gamesEngine';
import { safeGetJson, safeSetJson } from '../../utils/safeStorage';
import { triggerHaptic } from '../../utils/haptics';
import {
  buildCareerShareText,
  evaluateCareerGuess,
  formatCareerDatePl,
  formatPositionLabel,
  getCareerMaxAttempts,
  getClubDisplayInfo,
  getRevealedClubCount,
  selectCareerTarget,
  type CareerGuessFeedback,
} from './careerPathEngine';
import { ConfettiBurst } from './ui/ConfettiBurst';

export interface CareerPathGameProps {
  lang: Language;
  todayKey: string;
  difficulty?: GameDifficulty;
  onDifficultyChange?: (next: GameDifficulty) => void;
  onNotify?: (text: string, tone?: 'sapphire' | 'gold') => void;
  onStatsUpdated?: () => void;
}

type CareerMode = 'daily' | 'unlimited';

interface PersistedDailyCareerState {
  dateKey: string;
  targetId: string;
  guessedIds: string[];
  recordedCompletion: boolean;
}

function getDailyCareerStorageKey(difficulty: GameDifficulty): string {
  return difficulty === 'medium'
    ? 'vg_games_career_daily_v1'
    : `vg_games_career_daily_v1_${difficulty}`;
}

function createUnlimitedSeed(): string {
  const rand = Math.floor(Math.random() * 1_000_000_000).toString(36);
  return `unlimited:${Date.now().toString(36)}:${rand}:career`;
}

function readPersistedDailyCareer(
  todayKey: string,
  expectedTargetId: string,
  difficulty: GameDifficulty
): PersistedDailyCareerState | null {
  const raw = safeGetJson<Partial<PersistedDailyCareerState> | null>(
    getDailyCareerStorageKey(difficulty),
    null
  );
  if (!raw || raw.dateKey !== todayKey || raw.targetId !== expectedTargetId) {
    return null;
  }
  return {
    dateKey: todayKey,
    targetId: expectedTargetId,
    guessedIds: Array.isArray(raw.guessedIds)
      ? raw.guessedIds.filter((id): id is string => typeof id === 'string')
      : [],
    recordedCompletion: Boolean(raw.recordedCompletion),
  };
}

export const CareerPathGame = memo(function CareerPathGame({
  lang,
  todayKey,
  difficulty: difficultyProp,
  onNotify,
  onStatsUpdated,
}: CareerPathGameProps) {
  const difficulty: GameDifficulty = difficultyProp ?? readGameDifficulty();
  const maxAttempts = getCareerMaxAttempts(difficulty);
  const [mode, setMode] = useState<CareerMode>('daily');
  const [unlimitedSeed, setUnlimitedSeed] = useState<string>(() =>
    createUnlimitedSeed()
  );

  const dailyTarget = useMemo(
    () => selectCareerTarget(`${todayKey}:career:${difficulty}`, difficulty),
    [todayKey, difficulty]
  );

  const target: GamePlayer = useMemo(
    () =>
      mode === 'daily'
        ? dailyTarget
        : selectCareerTarget(unlimitedSeed, difficulty),
    [mode, dailyTarget, unlimitedSeed, difficulty]
  );

  const initialDaily = useMemo(
    () => readPersistedDailyCareer(todayKey, dailyTarget.id, difficulty),
    [todayKey, dailyTarget.id, difficulty]
  );

  const [guessedIds, setGuessedIds] = useState<string[]>(
    () => initialDaily?.guessedIds ?? []
  );
  const [recordedCompletion, setRecordedCompletion] = useState<boolean>(
    () => initialDaily?.recordedCompletion ?? false
  );
  const [query, setQuery] = useState<string>('');

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Roll over daily state if Europe/Warsaw date or difficulty changes while mounted
  const activeStateKey = `${todayKey}:${difficulty}`;
  const [loadedStateKey, setLoadedStateKey] = useState<string>(activeStateKey);
  useEffect(() => {
    if (loadedStateKey !== activeStateKey) {
      setQuery('');
      if (mode === 'daily') {
        const nextDailyTarget = selectCareerTarget(`${todayKey}:career:${difficulty}`, difficulty);
        const saved = readPersistedDailyCareer(todayKey, nextDailyTarget.id, difficulty);
        setGuessedIds(saved?.guessedIds ?? []);
        setRecordedCompletion(saved?.recordedCompletion ?? false);
      } else {
        setUnlimitedSeed(createUnlimitedSeed());
        setGuessedIds([]);
        setRecordedCompletion(false);
      }
      setLoadedStateKey(activeStateKey);
    }
  }, [loadedStateKey, activeStateKey, todayKey, difficulty, mode]);

  const guesses: CareerGuessFeedback[] = useMemo(() => {
    const list: CareerGuessFeedback[] = [];
    for (const id of guessedIds) {
      const p = GAMES_PLAYERS_BY_ID[id];
      if (p) {
        list.push(evaluateCareerGuess(p, target));
      }
    }
    return list;
  }, [guessedIds, target]);

  const guessedIdSet = useMemo(() => new Set(guessedIds), [guessedIds]);
  const isWon = guesses.some((g) => g.isCorrect);
  const isLost = !isWon && guesses.length >= maxAttempts;
  const isGameOver = isWon || isLost;
  const wrongGuessCount = guesses.filter((g) => !g.isCorrect).length;
  const revealedClubCount = getRevealedClubCount(
    target.clubs.length,
    wrongGuessCount,
    isGameOver
  );
  const bonusHintUnlocked = guesses.length >= Math.max(3, maxAttempts - 2) || isGameOver;

  // Persist Daily progress & record completion in gamesEngine on finish (guarded by loadedStateKey)
  useEffect(() => {
    if (mode !== 'daily' || loadedStateKey !== activeStateKey) return;

    let nextRecorded = recordedCompletion;
    if (isGameOver && !recordedCompletion) {
      recordGameCompletion('career', {
        won: isWon,
        score: isWon ? maxAttempts - guesses.length + 1 : 0,
        maxScore: maxAttempts,
        attempts: guesses.length,
      });
      nextRecorded = true;
      setRecordedCompletion(true);
      onStatsUpdated?.();
    }

    safeSetJson(getDailyCareerStorageKey(difficulty), {
      dateKey: todayKey,
      targetId: target.id,
      guessedIds,
      recordedCompletion: nextRecorded,
    } satisfies PersistedDailyCareerState);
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
        onNotify?.(
          lang === 'pl'
            ? 'Ten piłkarz był już typowany!'
            : 'You already guessed this player!',
          'gold'
        );
        return;
      }

      const isHit = player.id === target.id;
      triggerHaptic(isHit ? 14 : 18);
      setGuessedIds((prev) => (prev.includes(player.id) ? prev : [...prev, player.id]));
      setQuery('');
    },
    [isGameOver, guessedIdSet, target.id, lang, onNotify]
  );

  const handleSwitchMode = useCallback(
    (nextMode: CareerMode) => {
      if (nextMode === mode) return;
      triggerHaptic(10);
      setQuery('');
      if (nextMode === 'daily') {
        const saved = readPersistedDailyCareer(todayKey, dailyTarget.id, difficulty);
        setMode('daily');
        setGuessedIds(saved?.guessedIds ?? []);
        setRecordedCompletion(saved?.recordedCompletion ?? false);
      } else {
        setMode('unlimited');
        setUnlimitedSeed(createUnlimitedSeed());
        setGuessedIds([]);
        setRecordedCompletion(false);
      }
    },
    [mode, todayKey, dailyTarget.id, difficulty]
  );

  const handleStartNewUnlimited = useCallback(() => {
    triggerHaptic(12);
    setMode('unlimited');
    setUnlimitedSeed(createUnlimitedSeed());
    setGuessedIds([]);
    setRecordedCompletion(false);
    setQuery('');
  }, []);

  const handleShare = useCallback(async () => {
    triggerHaptic(10);
    const shareText = buildCareerShareText({
      mode,
      dateKey: todayKey,
      guesses,
      won: isWon,
      maxAttempts,
      lang,
    });
    await shareGameResult(shareText, onNotify, lang);
  }, [mode, todayKey, guesses, isWon, maxAttempts, lang, onNotify]);

  const chipClass = (tone: 'exact' | 'close' | 'miss') => {
    if (tone === 'exact') {
      return 'bg-[#30D158]/16 dark:bg-[#30D158]/18 border-[#30D158]/45 text-[#15803D] dark:text-[#6EE7B7]';
    }
    if (tone === 'close') {
      return 'bg-[#FFB340]/18 dark:bg-[#FFB340]/20 border-[#FFB340]/45 text-[#92400E] dark:text-[#FFD685]';
    }
    return 'bg-black/[0.04] dark:bg-white/[0.05] border-black/[0.07] dark:border-white/[0.09] text-[#515154] dark:text-[#A1A1AA]';
  };

  return (
    <div className="space-y-5" data-testid="career-path-game">
      <ConfettiBurst active={isWon} />
      {/* Top Controls & Mode Switcher */}
      <section className="glass-card rounded-[24px] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="font-display font-bold text-xl sm:text-2xl text-[#1D1D1F] dark:text-[#F5F5F7] leading-tight">
              {lang === 'pl' ? 'Ścieżka Kariery (Zgadnij)' : 'Career Path (Guess)'}
            </h1>
            <p className="text-xs sm:text-[13px] text-[#515154] dark:text-[#A1A1AA] mt-0.5">
              {mode === 'daily'
                ? lang === 'pl'
                  ? `Wyzwanie dnia · ${formatCareerDatePl(todayKey)} · Masz ${maxAttempts} prób`
                  : `Daily challenge · ${formatCareerDatePl(todayKey)} · ${maxAttempts} attempts`
                : lang === 'pl'
                ? `Tryb Nieskończony · ${maxAttempts} prób · odgadnij piłkarza po klubach`
                : `Unlimited Mode · ${maxAttempts} attempts · guess from clubs`}
            </p>
          </div>

          <div
            role="group"
            aria-label={lang === 'pl' ? 'Tryb gry' : 'Game mode'}
            className="inline-flex items-center p-1 rounded-2xl bg-black/[0.045] dark:bg-white/[0.06] border border-black/[0.06] dark:border-white/[0.08] self-start sm:self-auto"
          >
            <button
              type="button"
              data-testid="career-mode-daily"
              onClick={() => handleSwitchMode('daily')}
              aria-pressed={mode === 'daily'}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                mode === 'daily'
                  ? 'bg-[#0A84FF] text-white shadow-[0_4px_12px_-4px_rgba(10,132,255,0.7)]'
                  : 'text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
              }`}
            >
              <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{lang === 'pl' ? 'Dzienny' : 'Daily'}</span>
            </button>

            <button
              type="button"
              data-testid="career-mode-unlimited"
              onClick={() => handleSwitchMode('unlimited')}
              aria-pressed={mode === 'unlimited'}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                mode === 'unlimited'
                  ? 'bg-[#0A84FF] text-white shadow-[0_4px_12px_-4px_rgba(10,132,255,0.7)]'
                  : 'text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
              }`}
            >
              <InfinityIcon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{lang === 'pl' ? 'Nieskończony' : 'Unlimited'}</span>
            </button>
          </div>
        </div>

        {/* Attempt Counter & Unlimited Shuffle */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-black/[0.06] dark:border-white/[0.07]">
          <div className="flex items-center gap-2">
            <span
              data-testid="career-attempts-pill"
              className="inline-flex items-center px-3 py-1 rounded-full apple-meta-tag text-xs font-bold font-mono-num"
            >
              {lang === 'pl' ? 'Próba:' : 'Attempt:'} {guesses.length}/{maxAttempts}
            </span>
            <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#30D158]/14 border border-[#30D158]/32 text-[#1D9A43] dark:text-[#30D158] text-xs font-bold font-mono-num">
              {lang === 'pl' ? 'Kluby:' : 'Clubs:'} {revealedClubCount}/{target.clubs.length}
            </span>
          </div>

          {mode === 'unlimited' && (
            <button
              type="button"
              data-testid="career-new-unlimited-btn"
              onClick={handleStartNewUnlimited}
              className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-full bg-black/[0.05] hover:bg-black/[0.09] dark:bg-white/[0.07] dark:hover:bg-white/[0.13] border border-black/[0.06] dark:border-white/[0.10] text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] transition-all active:scale-[0.97] cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5 text-[#0A84FF]" aria-hidden="true" />
              <span>{lang === 'pl' ? 'Nowy piłkarz' : 'New player'}</span>
            </button>
          )}
        </div>
      </section>

      {/* Top Card — Chronological Career Timeline + Mystery Avatar */}
      <section
        data-testid="career-timeline-card"
        className="max-w-3xl mx-auto glass-card rounded-[24px] p-4 sm:p-5 space-y-3.5"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <PlayerAvatar
              player={target}
              size="md"
              silhouette={!isGameOver}
            />
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#0071E3] dark:text-[#5AC8FA]">
                {lang === 'pl' ? 'Chronologiczna ścieżka klubowa' : 'Chronological Club Career'}
              </p>
              <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] truncate">
                {isGameOver
                  ? target.name
                  : revealedClubCount < target.clubs.length
                  ? lang === 'pl'
                    ? 'Każde pudło odkrywa kolejny klub'
                    : 'Each miss unlocks the next club'
                  : lang === 'pl'
                  ? 'Wszystkie kluby odkryte — zgadnij piłkarza!'
                  : 'All clubs revealed — guess the player!'}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {target.clubs.map((clubId, idx) => {
            const isUnlocked = idx < revealedClubCount;
            const info = getClubDisplayInfo(clubId);
            return (
              <div key={`${clubId}-${idx}`} className="flex items-center gap-1.5 sm:gap-2">
                <motion.div
                  initial={isUnlocked ? { opacity: 0, scale: 0.92 } : false}
                  animate={{ opacity: 1, scale: 1 }}
                  data-testid={`career-club-step-${idx}`}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-2 sm:px-3 rounded-xl border text-xs sm:text-[13px] font-bold transition-colors ${
                    isUnlocked
                      ? 'bg-black/[0.04] dark:bg-white/[0.07] border-black/[0.08] dark:border-white/[0.12] text-[#1D1D1F] dark:text-[#F5F5F7]'
                      : 'bg-black/[0.02] dark:bg-white/[0.03] border-dashed border-black/[0.10] dark:border-white/[0.12] text-[#86868B] dark:text-[#636366]'
                  }`}
                >
                  <span className="font-mono-num text-[10px] opacity-65">
                    {idx + 1}.
                  </span>
                  {isUnlocked ? (
                    <>
                      <ClubKitIcon clubId={clubId} size="xs" showCrest name={info.name} />
                      <span>{info.name}</span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-3 h-3 opacity-65" aria-hidden="true" />
                      <span>???</span>
                    </>
                  )}
                </motion.div>

                {idx < target.clubs.length - 1 && (
                  <ArrowRight
                    className="w-3.5 h-3.5 text-[#86868B] dark:text-[#636366] shrink-0"
                    aria-hidden="true"
                  />
                )}
              </div>
            );
          })}
        </div>

        {/* Bonus Hint Unlocked After Late Attempts */}
        {bonusHintUnlocked && (
          <div
            data-testid="career-bonus-hint"
            className="flex flex-wrap items-center gap-2 px-3.5 py-2.5 rounded-2xl bg-[#FFB340]/14 border border-[#FFB340]/35 text-[#92400E] dark:text-[#FFD685] text-xs font-semibold"
          >
            <Lightbulb className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="inline-flex flex-wrap items-center gap-1.5">
              <span>{lang === 'pl' ? 'Podpowiedź:' : 'Hint:'}</span>
              <strong className="inline-flex items-center gap-1">
                <NationBadge nationality={target.nationality} size="xs" lang={lang} />
                <span>{lang === 'pl' ? target.nationality.namePl : target.nationality.nameEn}</span>
              </strong>
              <span>·</span>
              <strong>
                {lang === 'pl' ? 'Pozycja:' : 'Position:'}{' '}
                {formatPositionLabel(target.position, lang)}
              </strong>
              <span>·</span>
              <strong className="font-mono-num">
                {lang === 'pl' ? 'Nazwisko:' : 'Surname:'}{' '}
                {getPlayerSurnameHint(target.name)}
              </strong>
            </span>
          </div>
        )}
      </section>

      {/* Instant Visual Autocomplete Player Search Bar (Spoiler-free!) */}
      {!isGameOver && (
        <section className="max-w-3xl mx-auto relative z-20">
          <PlayerSearchInput
            lang={lang}
            value={query}
            onValueChange={setQuery}
            onSelectPlayer={handleSubmitGuess}
            inputRef={searchInputRef}
            inputTestId="career-search-input"
            optionTestIdPrefix="career-option-"
            accent="blue"
            maxResults={7}
            hideSpoilers
            showPositionHint={difficulty === 'easy'}
            placeholder={
              lang === 'pl'
                ? 'Wpisz nazwisko piłkarza i zgadnij… (np. Lewandowski, Mbappé)'
                : 'Type footballer name to guess…'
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
        </section>
      )}

      {/* Football Wordle Feedback Table (5 Color-Coded Chips per Guess) */}
      {guesses.length > 0 && (
        <section
          data-testid="career-guesses-table"
          aria-label={lang === 'pl' ? 'Tabela podpowiedzi' : 'Guess feedback table'}
          className="max-w-3xl mx-auto space-y-2.5"
        >
          {/* Column Labels */}
          <div className="hidden sm:grid grid-cols-[1.25fr_repeat(5,minmax(0,1fr))] gap-2 px-3 text-[10px] font-bold uppercase tracking-wider text-[#6E6E73] dark:text-[#8E8E93] text-center">
            <span className="text-left">{lang === 'pl' ? 'Piłkarz' : 'Player'}</span>
            <span>{lang === 'pl' ? 'Kraj' : 'Nation'}</span>
            <span>{lang === 'pl' ? 'Liga / Status' : 'League'}</span>
            <span>{lang === 'pl' ? 'Pozycja' : 'Pos'}</span>
            <span>{lang === 'pl' ? 'Rocznik' : 'Born'}</span>
            <span>{lang === 'pl' ? 'Wspólny klub' : 'Shared Club'}</span>
          </div>

          {guesses.map((row, idx) => {
            const sharedMeta = row.sharedClubId
              ? getClubDisplayInfo(row.sharedClubId)
              : null;
            const guessedPlayer = GAMES_PLAYERS_BY_ID[row.playerId];

            return (
              <motion.div
                key={`${row.playerId}-${idx}`}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                data-testid={`career-guess-row-${idx}`}
                className={`glass-card rounded-[20px] p-3 sm:p-3.5 ${
                  row.isCorrect
                    ? 'ring-1 ring-[#30D158]/50 bg-[#30D158]/[0.07] dark:bg-[#30D158]/[0.09]'
                    : ''
                }`}
              >
                <div className="flex flex-col sm:grid sm:grid-cols-[1.25fr_repeat(5,minmax(0,1fr))] sm:items-center gap-2">
                  {/* Guessed Player Avatar + Name */}
                  <div className="flex items-center justify-between sm:justify-start gap-2 min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <PlayerAvatar
                        player={guessedPlayer ?? { name: row.playerName }}
                        size="xs"
                      />
                      <span className="font-display font-bold text-sm text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                        {row.playerName}
                      </span>
                    </div>
                    <span className="sm:hidden font-mono-num text-[10.5px] font-bold text-[#6E6E73] dark:text-[#8E8E93]">
                      #{idx + 1}
                    </span>
                  </div>

                  {/* 5 Feedback Chips (compact 5-col row on mobile too!) */}
                  <div className="grid grid-cols-5 sm:contents gap-1 sm:gap-1.5">
                    {/* 1. Nationality */}
                    <div
                      className={`min-w-0 overflow-hidden rounded-xl border px-1 sm:px-1.5 py-2 flex flex-col items-center justify-center text-center min-h-[50px] ${chipClass(
                        row.nationalityTone
                      )}`}
                    >
                      <span className="text-[8.5px] uppercase opacity-70 sm:hidden">
                        {lang === 'pl' ? 'Kraj' : 'Nat'}
                      </span>
                      <NationBadge
                        nationality={guessedPlayer?.nationality ?? row.nationalityCode}
                        size="xs"
                        lang={lang}
                      />
                      <span className="text-[10px] font-bold font-mono-num mt-0.5 truncate max-w-full">
                        {row.nationalityCode}
                      </span>
                    </div>

                    {/* 2. Current League / Status */}
                    <div
                      className={`min-w-0 overflow-hidden rounded-xl border px-1 sm:px-1.5 py-2 flex flex-col items-center justify-center text-center min-h-[50px] ${chipClass(
                        row.leagueTone
                      )}`}
                    >
                      <span className="text-[8.5px] uppercase opacity-70 sm:hidden">
                        {lang === 'pl' ? 'Liga' : 'League'}
                      </span>
                      <span className="text-[9.5px] sm:text-[11px] font-bold leading-tight line-clamp-2 break-words max-w-full">
                        {row.currentLeague}
                      </span>
                    </div>

                    {/* 3. Position */}
                    <div
                      className={`min-w-0 overflow-hidden rounded-xl border px-1 sm:px-1.5 py-2 flex flex-col items-center justify-center text-center min-h-[50px] ${chipClass(
                        row.positionTone
                      )}`}
                    >
                      <span className="text-[8.5px] uppercase opacity-70 sm:hidden">
                        {lang === 'pl' ? 'Poz.' : 'Pos'}
                      </span>
                      <span className="text-xs font-extrabold font-mono-num truncate max-w-full">
                        {formatPositionLabel(row.position, lang)}
                      </span>
                    </div>

                    {/* 4. Birth Year + Arrow (↑ younger / ↓ older) */}
                    <div
                      className={`min-w-0 overflow-hidden rounded-xl border px-1 sm:px-1.5 py-2 flex flex-col items-center justify-center text-center min-h-[50px] ${chipClass(
                        row.birthYearTone
                      )}`}
                    >
                      <span className="text-[8.5px] uppercase opacity-70 sm:hidden">
                        {lang === 'pl' ? 'Rok' : 'Year'}
                      </span>
                      <span className="inline-flex items-center gap-0.5 text-[10.5px] sm:text-xs font-extrabold font-mono-num">
                        {row.birthYear}
                        {row.birthYearDirection === 'younger' && (
                          <ArrowUp className="w-3 h-3 shrink-0" aria-hidden="true" />
                        )}
                        {row.birthYearDirection === 'older' && (
                          <ArrowDown className="w-3 h-3 shrink-0" aria-hidden="true" />
                        )}
                      </span>
                      {row.birthYearDirection !== 'exact' && (
                        <span className="text-[8.5px] font-semibold opacity-80 leading-none mt-0.5 truncate max-w-full">
                          {row.birthYearDirection === 'younger'
                            ? lang === 'pl'
                              ? 'młodszy'
                              : 'younger'
                            : lang === 'pl'
                            ? 'starszy'
                            : 'older'}
                        </span>
                      )}
                    </div>

                    {/* 5. Shared Club */}
                    <div
                      className={`min-w-0 overflow-hidden rounded-xl border px-1 sm:px-1.5 py-2 flex flex-col items-center justify-center text-center min-h-[50px] ${chipClass(
                        row.sharedClubTone
                      )}`}
                    >
                      <span className="text-[8.5px] uppercase opacity-70 sm:hidden">
                        {lang === 'pl' ? 'Klub' : 'Club'}
                      </span>
                      {row.sharedClubId && sharedMeta ? (
                        <>
                          <ClubBadge
                            clubId={row.sharedClubId}
                            size="xs"
                            name={sharedMeta.name}
                            shortName={sharedMeta.shortName}
                          />
                          <span className="text-[10px] font-extrabold font-mono-num mt-0.5 truncate max-w-full">
                            {sharedMeta.shortName}
                          </span>
                        </>
                      ) : (
                        <span className="text-[10.5px] font-bold opacity-75 truncate max-w-full">
                          {lang === 'pl' ? 'Brak' : 'None'}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </section>
      )}

      {/* End-of-Game Summary & Share Card */}
      {isGameOver && (
        <section
          data-testid="career-summary-card"
          className="max-w-3xl mx-auto glass-card rounded-[24px] p-5 sm:p-6 space-y-4 relative overflow-hidden"
        >
          <div
            className={`pointer-events-none absolute -top-20 -right-16 w-56 h-56 rounded-full blur-3xl ${
              isWon ? 'bg-[#30D158]/18' : 'bg-[#FF375F]/16'
            }`}
            aria-hidden="true"
          />

          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <PlayerAvatar player={target} size="lg" />
              <div className="space-y-1 min-w-0">
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-bold uppercase tracking-wider ${
                    isWon
                      ? 'bg-[#30D158]/16 border-[#30D158]/35 text-[#1D9A43] dark:text-[#30D158]'
                      : 'bg-[#FF375F]/14 border-[#FF375F]/35 text-[#D70039] dark:text-[#FF6482]'
                  }`}
                >
                  {isWon ? (
                    <>
                      <Check className="w-3 h-3" strokeWidth={2.8} aria-hidden="true" />
                      <span>
                        {lang === 'pl'
                          ? `Trafiony w ${guesses.length}. próbie!`
                          : `Solved in ${guesses.length} tries!`}
                      </span>
                    </>
                  ) : (
                    <span>
                      {lang === 'pl' ? 'Szukany piłkarz' : 'Secret footballer'}
                    </span>
                  )}
                </span>

                <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#1D1D1F] dark:text-[#F5F5F7] flex items-center gap-2 flex-wrap">
                  <NationBadge nationality={target.nationality} size="sm" lang={lang} />
                  <span className="truncate">{target.name}</span>
                </h2>

                <p className="text-xs sm:text-sm text-[#515154] dark:text-[#A1A1AA]">
                  {formatPositionLabel(target.position, lang)} · {target.birthYear} ·{' '}
                  {target.currentLeague} ·{' '}
                  {lang === 'pl'
                    ? `Gole: ~${target.careerGoalsApprox}`
                    : `Goals: ~${target.careerGoalsApprox}`}
                </p>
              </div>
            </div>

            <div className="px-3.5 py-2.5 rounded-2xl bg-black/[0.04] dark:bg-white/[0.05] border border-black/[0.06] dark:border-white/[0.08] font-mono text-xs sm:text-sm leading-snug tracking-widest self-start sm:self-center shrink-0">
              {guesses.map((g, i) => (
                <div key={i}>{g.emojiRow}</div>
              ))}
            </div>
          </div>

          <div className="relative z-10 flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              data-testid="career-share-btn"
              onClick={() => void handleShare()}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-full bg-[#0A84FF] hover:bg-[#0071E3] dark:hover:bg-[#2997FF] text-white text-xs sm:text-sm font-semibold shadow-[0_8px_22px_-8px_rgba(10,132,255,0.75)] transition-all active:scale-[0.97] cursor-pointer"
            >
              <Share2 className="w-4 h-4" aria-hidden="true" />
              <span>{lang === 'pl' ? 'Udostępnij wynik' : 'Share result'}</span>
            </button>

            <button
              type="button"
              data-testid="career-play-unlimited-btn"
              onClick={handleStartNewUnlimited}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-full bg-black/[0.05] hover:bg-black/[0.09] dark:bg-white/[0.08] dark:hover:bg-white/[0.14] border border-black/[0.07] dark:border-white/[0.12] text-[#1D1D1F] dark:text-[#F5F5F7] text-xs sm:text-sm font-semibold transition-all active:scale-[0.97] cursor-pointer"
            >
              <Shuffle className="w-4 h-4 text-[#0A84FF]" aria-hidden="true" />
              <span>
                {lang === 'pl'
                  ? 'Kolejny piłkarz (Nieskończony)'
                  : 'Next player (Unlimited)'}
              </span>
            </button>
          </div>
        </section>
      )}
    </div>
  );
});

export default CareerPathGame;
