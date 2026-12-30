import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Lightbulb,
  Lock,
  SkipForward,
} from 'lucide-react';
import type { Language } from '../../types/portal';
import {
  GAMES_PLAYERS_BY_ID,
  getPlayerHistoricalLeagues,
  type GamePlayer,
} from '../../data/gamesPlayers';
import {
  ClubBadge,
  ClubKitIcon,
  ConfettiBurst,
  DifficultySelector,
  GameArena,
  LeagueBadge,
  NationBadge,
  PlayerAvatar,
  PlayerSearchInput,
  ShareResultBar,
} from './ui';
import {
  getPlayerSurnameHint,
  readGameDifficulty,
  recordGameCompletion,
  shareGameResult,
  writeGameDifficulty,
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
  type FeedbackTone,
} from './careerPathEngine';

export interface CareerPathGameProps {
  lang: Language;
  todayKey: string;
  difficulty?: GameDifficulty;
  onDifficultyChange?: (next: GameDifficulty) => void;
  onNotify?: (text: string, tone?: 'sapphire' | 'gold') => void;
  onStatsUpdated?: () => void;
}

type CareerMode = 'daily' | 'unlimited';

type CareerAttemptEntry =
  | { type: 'guess'; playerId: string }
  | { type: 'skip' };

interface PersistedDailyCareerState {
  dateKey: string;
  targetId: string;
  attempts?: CareerAttemptEntry[];
  guessedIds?: string[];
  recordedCompletion: boolean;
}

interface EnrichedCareerFeedback extends CareerGuessFeedback {
  guessAge: number;
  /** 'older' => target is older (higher age -> ↑ starszy); 'younger' => target is younger (lower age -> ↓ młodszy) */
  ageDirection: 'exact' | 'older' | 'younger';
  accurateLeagueTone: FeedbackTone;
  sharedLeague: string | null;
  sharedClubIds: string[];
  accurateSharedClubTone: FeedbackTone;
  accurateEmojiRow: string;
}

const CLUB_ALIASES: Readonly<Record<string, string>> = {
  as_roma: 'roma',
  fc_barcelona: 'barcelona',
  inter_milan: 'inter',
  bayern_munich: 'bayern',
  borussia_dortmund: 'dortmund',
  paris_saint_germain: 'psg',
  manchester_city: 'man_city',
  manchester_united: 'man_utd',
  atletico_madrid: 'atletico',
  athletic: 'athletic_bilbao',
};

function canonicalClubId(clubId: string): string {
  return CLUB_ALIASES[clubId] ?? clubId;
}

function getDailyCareerStorageKey(difficulty: GameDifficulty): string {
  return `vg_games_career_daily_v2_${difficulty}`;
}

function createUnlimitedSeed(difficulty: GameDifficulty): string {
  const rand = Math.floor(Math.random() * 1_000_000_000).toString(36);
  return `unlimited:${Date.now().toString(36)}:${rand}:career:${difficulty}`;
}

function readPersistedDailyCareer(
  todayKey: string,
  expectedTargetId: string,
  difficulty: GameDifficulty
): { attempts: CareerAttemptEntry[]; recordedCompletion: boolean } | null {
  const raw = safeGetJson<Partial<PersistedDailyCareerState> | null>(
    getDailyCareerStorageKey(difficulty),
    null
  );
  if (!raw || raw.dateKey !== todayKey || raw.targetId !== expectedTargetId) {
    return null;
  }

  let attempts: CareerAttemptEntry[] = [];
  if (Array.isArray(raw.attempts)) {
    attempts = raw.attempts.filter((entry): entry is CareerAttemptEntry => {
      if (!entry || typeof entry !== 'object') return false;
      if (entry.type === 'skip') return true;
      return entry.type === 'guess' && typeof entry.playerId === 'string';
    });
  } else if (Array.isArray(raw.guessedIds)) {
    attempts = raw.guessedIds
      .filter((id): id is string => typeof id === 'string')
      .map((playerId) => ({ type: 'guess' as const, playerId }));
  }

  return {
    attempts,
    recordedCompletion: Boolean(raw.recordedCompletion),
  };
}

/**
 * Computes 100% mathematically truthful Wordle-style hints combining:
 * - Exact age direction (`targetAge > guessAge` -> `↑ starszy`, `targetAge < guessAge` -> `↓ młodszy`)
 * - Historical league overlap via `getPlayerHistoricalLeagues`
 * - Canonicalized shared-club intersection (`clubs`) with historical-league close fallback
 */
function buildEnrichedFeedback(
  guess: GamePlayer,
  target: GamePlayer,
  currentYear: number
): EnrichedCareerFeedback {
  const base = evaluateCareerGuess(guess, target);

  const guessAge = Math.max(15, currentYear - guess.birthYear);
  const targetAge = Math.max(15, currentYear - target.birthYear);
  const ageDiff = targetAge - guessAge;
  const ageDirection: 'exact' | 'older' | 'younger' =
    ageDiff === 0 ? 'exact' : ageDiff > 0 ? 'older' : 'younger';

  const guessLeagues = getPlayerHistoricalLeagues(guess);
  const targetLeagues = getPlayerHistoricalLeagues(target);
  const targetLeagueSet = new Set(targetLeagues);
  const sharedLeagues = guessLeagues.filter((lg) => targetLeagueSet.has(lg));
  const sharedLeague = sharedLeagues[0] ?? null;

  const accurateLeagueTone: FeedbackTone =
    guess.currentLeague === target.currentLeague
      ? 'exact'
      : sharedLeagues.length > 0
        ? 'close'
        : 'miss';

  const targetClubSet = new Set(target.clubs.map(canonicalClubId));
  const sharedClubIds = Array.from(
    new Set(
      guess.clubs
        .map(canonicalClubId)
        .filter((cid) => targetClubSet.has(cid))
    )
  );
  const sharedClubId = sharedClubIds[0] ?? null;
  const accurateSharedClubTone: FeedbackTone =
    sharedClubIds.length > 0
      ? 'exact'
      : sharedLeagues.length > 0
        ? 'close'
        : 'miss';

  const toneEmoji = (t: FeedbackTone) =>
    t === 'exact' ? '🟩' : t === 'close' ? '🟨' : '⬜';

  const accurateEmojiRow = [
    toneEmoji(base.nationalityTone),
    toneEmoji(accurateLeagueTone),
    toneEmoji(base.positionTone),
    toneEmoji(base.birthYearTone),
    toneEmoji(accurateSharedClubTone),
  ].join('');

  return {
    ...base,
    sharedClubId,
    sharedClubTone: sharedClubIds.length > 0 ? 'exact' : 'miss',
    guessAge,
    ageDirection,
    accurateLeagueTone,
    sharedLeague,
    sharedClubIds,
    accurateSharedClubTone,
    accurateEmojiRow,
    emojiRow: accurateEmojiRow,
  };
}

export const CareerPathGame = memo(function CareerPathGame({
  lang,
  todayKey,
  difficulty: difficultyProp,
  onDifficultyChange,
  onNotify,
  onStatsUpdated,
}: CareerPathGameProps) {
  const [localDifficulty, setLocalDifficulty] = useState<GameDifficulty>(() =>
    readGameDifficulty()
  );
  const difficulty: GameDifficulty = difficultyProp ?? localDifficulty;
  const maxAttempts = getCareerMaxAttempts(difficulty);
  const currentYear = Number.parseInt(todayKey.slice(0, 4), 10) || new Date().getFullYear();

  const [mode, setMode] = useState<CareerMode>('daily');
  const [unlimitedSeed, setUnlimitedSeed] = useState<string>(() =>
    createUnlimitedSeed(difficulty)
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

  const [attempts, setAttempts] = useState<CareerAttemptEntry[]>(
    () => initialDaily?.attempts ?? []
  );
  const [recordedCompletion, setRecordedCompletion] = useState<boolean>(
    () => initialDaily?.recordedCompletion ?? false
  );
  const [query, setQuery] = useState<string>('');

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Cleanly roll over / reset when Warsaw date or difficulty changes while mounted
  const activeStateKey = `${todayKey}:${difficulty}`;
  const [loadedStateKey, setLoadedStateKey] = useState<string>(activeStateKey);
  useEffect(() => {
    if (loadedStateKey !== activeStateKey) {
      setQuery('');
      if (mode === 'daily') {
        const nextDailyTarget = selectCareerTarget(
          `${todayKey}:career:${difficulty}`,
          difficulty
        );
        const saved = readPersistedDailyCareer(
          todayKey,
          nextDailyTarget.id,
          difficulty
        );
        setAttempts(saved?.attempts ?? []);
        setRecordedCompletion(saved?.recordedCompletion ?? false);
      } else {
        setUnlimitedSeed(createUnlimitedSeed(difficulty));
        setAttempts([]);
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

  const guessedIds = useMemo(
    () =>
      attempts
        .filter(
          (a): a is { type: 'guess'; playerId: string } => a.type === 'guess'
        )
        .map((a) => a.playerId),
    [attempts]
  );

  const guesses: EnrichedCareerFeedback[] = useMemo(() => {
    const list: EnrichedCareerFeedback[] = [];
    for (const id of guessedIds) {
      const p = GAMES_PLAYERS_BY_ID[id];
      if (p) {
        list.push(buildEnrichedFeedback(p, target, currentYear));
      }
    }
    return list;
  }, [guessedIds, target, currentYear]);

  const guessedIdSet = useMemo(() => new Set(guessedIds), [guessedIds]);
  const isWon = guesses.some((g) => g.isCorrect);
  const isLost = !isWon && attempts.length >= maxAttempts;
  const isGameOver = isWon || isLost;
  const nonWinningAttempts = attempts.filter(
    (a) => a.type === 'skip' || a.playerId !== target.id
  ).length;
  const revealedClubCount = getRevealedClubCount(
    target.clubs.length,
    nonWinningAttempts,
    isGameOver
  );
  const hasMoreClubsToReveal = revealedClubCount < target.clubs.length;
  const bonusHintUnlocked =
    attempts.length >= Math.max(3, maxAttempts - 2) || isGameOver;

  // Persist Daily progress & record completion in gamesEngine on finish
  useEffect(() => {
    if (mode !== 'daily' || loadedStateKey !== activeStateKey) return;

    let nextRecorded = recordedCompletion;
    if (isGameOver && !recordedCompletion) {
      recordGameCompletion('career', {
        won: isWon,
        score: isWon ? maxAttempts - attempts.length + 1 : 0,
        maxScore: maxAttempts,
        attempts: attempts.length,
      });
      nextRecorded = true;
      setRecordedCompletion(true);
      onStatsUpdated?.();
    }

    safeSetJson(getDailyCareerStorageKey(difficulty), {
      dateKey: todayKey,
      targetId: target.id,
      attempts,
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
    attempts,
    guessedIds,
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
      setAttempts((prev) => [...prev, { type: 'guess', playerId: player.id }]);
      setQuery('');
    },
    [isGameOver, guessedIdSet, target.id, lang, onNotify]
  );

  const handleSkipRevealClub = useCallback(() => {
    if (isGameOver) return;
    triggerHaptic(10);
    setAttempts((prev) => [...prev, { type: 'skip' }]);
    setQuery('');
  }, [isGameOver]);

  const handleStartNewUnlimited = useCallback(() => {
    triggerHaptic(12);
    setMode('unlimited');
    setUnlimitedSeed(createUnlimitedSeed(difficulty));
    setAttempts([]);
    setRecordedCompletion(false);
    setQuery('');
  }, [difficulty]);

  const handleSwitchMode = useCallback(
    (nextMode: CareerMode) => {
      triggerHaptic(10);
      setQuery('');
      if (nextMode === 'daily') {
        if (mode === 'daily') return;
        const saved = readPersistedDailyCareer(todayKey, dailyTarget.id, difficulty);
        setMode('daily');
        setAttempts(saved?.attempts ?? []);
        setRecordedCompletion(saved?.recordedCompletion ?? false);
      } else {
        handleStartNewUnlimited();
      }
    },
    [mode, todayKey, dailyTarget.id, difficulty, handleStartNewUnlimited]
  );

  const handleShare = useCallback(async () => {
    const shareGuesses: CareerGuessFeedback[] = attempts.map((entry) => {
      if (entry.type === 'skip') {
        return {
          playerId: 'skip',
          playerName: 'Skip',
          flag: '⏭️',
          nationalityCode: '--',
          nationalityTone: 'miss',
          currentLeague: '--',
          leagueTone: 'miss',
          position: 'MID',
          positionTone: 'miss',
          birthYear: 0,
          birthYearTone: 'miss',
          birthYearDirection: 'exact',
          sharedClubId: null,
          sharedClubTone: 'miss',
          isCorrect: false,
          emojiRow: '🟨⬜⬜⬜⬜',
        };
      }
      const p = GAMES_PLAYERS_BY_ID[entry.playerId];
      if (!p) {
        return {
          playerId: entry.playerId,
          playerName: entry.playerId,
          flag: '⚽',
          nationalityCode: '--',
          nationalityTone: 'miss',
          currentLeague: '--',
          leagueTone: 'miss',
          position: 'MID',
          positionTone: 'miss',
          birthYear: 0,
          birthYearTone: 'miss',
          birthYearDirection: 'exact',
          sharedClubId: null,
          sharedClubTone: 'miss',
          isCorrect: false,
          emojiRow: '⬜⬜⬜⬜⬜',
        };
      }
      return buildEnrichedFeedback(p, target, currentYear);
    });

    const shareText = buildCareerShareText({
      mode,
      dateKey: todayKey,
      guesses: shareGuesses,
      won: isWon,
      maxAttempts,
      lang,
    });
    await shareGameResult(shareText, onNotify, lang);
  }, [attempts, target, currentYear, mode, todayKey, isWon, maxAttempts, lang, onNotify]);

  const chipClass = (tone: FeedbackTone) => {
    if (tone === 'exact') {
      return 'bg-emerald-500/18 border-emerald-400/50 text-emerald-800 dark:text-emerald-200';
    }
    if (tone === 'close') {
      return 'bg-amber-400/20 border-amber-400/55 text-amber-900 dark:text-amber-200';
    }
    return 'bg-slate-900/[0.045] dark:bg-white/[0.055] border-slate-300/60 dark:border-white/[0.11] text-slate-600 dark:text-slate-300';
  };

  const targetAge = Math.max(15, currentYear - target.birthYear);

  return (
    <GameArena testId="career-path-game">
      <ConfettiBurst active={isWon} />

      <style>{`@keyframes vg-career-flip-reveal{0%{opacity:0;transform:perspective(720px) rotateY(-88deg) scale(.84)}62%{opacity:1;transform:perspective(720px) rotateY(8deg) scale(1.04)}100%{opacity:1;transform:perspective(720px) rotateY(0deg) scale(1)}}@media(prefers-reduced-motion:no-preference){.vg-career-flip-reveal{animation:vg-career-flip-reveal .52s cubic-bezier(.22,1,.36,1) both}}`}</style>

      {/* 1. UNIFIED CENTERED FUTBOL11 HEADER */}
      <header className="max-w-[660px] mx-auto text-center space-y-3">
        <div className="space-y-1">
          <h1 className="font-display font-black text-2xl sm:text-3xl tracking-tight uppercase text-slate-900 dark:text-white leading-none">
            {lang === 'pl' ? 'ŚCIEŻKA KARIERY' : 'CAREER PATH'}
          </h1>
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            {mode === 'daily'
              ? lang === 'pl'
                ? `Wyzwanie dnia · ${formatCareerDatePl(todayKey)} · Odgadnij piłkarza po klubach`
                : `Daily challenge · ${formatCareerDatePl(todayKey)} · Guess the footballer from clubs`
              : lang === 'pl'
                ? `Tryb losowy · ${maxAttempts} prób · chronologiczna historia klubowa`
                : `Random mode · ${maxAttempts} tries · chronological club career`}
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
              data-testid="career-mode-daily"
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
              data-testid="career-mode-unlimited"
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

        {/* Crisp Attempt & Club Progress HUD */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          <span
            data-testid="career-attempts-pill"
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold font-mono-num border ${
              !isGameOver && maxAttempts - attempts.length <= 1
                ? 'bg-rose-500/15 border-rose-400/50 text-rose-700 dark:text-rose-300'
                : 'bg-slate-900/[0.05] dark:bg-white/[0.07] border-slate-300/70 dark:border-white/[0.12] text-slate-800 dark:text-slate-100'
            }`}
          >
            {lang === 'pl' ? 'Próby:' : 'Tries:'} {attempts.length}/{maxAttempts}
          </span>

          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cyan-500/14 border border-cyan-400/40 text-cyan-800 dark:text-cyan-300 text-xs font-extrabold font-mono-num">
            {lang === 'pl' ? 'Odkryte kluby:' : 'Clubs revealed:'}{' '}
            {revealedClubCount}/{target.clubs.length}
          </span>
        </div>
      </header>

      {/* 2. TOP BRIGHT WHITE SPOILER-FREE SEARCH BAR + AMBER "POMIŃ / ODKRYJ KLUB" BUTTON */}
      {!isGameOver && (
        <section className="max-w-[660px] mx-auto relative z-30">
          <div className="flex flex-col sm:flex-row items-stretch gap-2">
            <div className="flex-1 min-w-0">
              <PlayerSearchInput
                lang={lang}
                value={query}
                onValueChange={setQuery}
                onSelectPlayer={handleSubmitGuess}
                inputRef={searchInputRef}
                inputName="career-path-player-search"
                inputTestId="career-search-input"
                optionTestIdPrefix="career-option-"
                label={lang === 'pl' ? 'Zgadnij piłkarza' : 'Guess footballer'}
                labelSrOnly
                accent="blue"
                dropdownMode="popover"
                floatingDropdown
                maxResults={7}
                hideSpoilers
                showPositionHint={difficulty === 'easy'}
                placeholder={
                  lang === 'pl'
                    ? 'Wpisz nazwisko piłkarza… (np. Lewandowski, Mbappé)'
                    : 'Type footballer name… (e.g. Lewandowski, Mbappé)'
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
            </div>

            <button
              type="button"
              data-testid="career-skip-btn"
              onClick={handleSkipRevealClub}
              className="inline-flex items-center justify-center gap-1.5 min-h-[50px] px-4 sm:px-5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs sm:text-sm font-black whitespace-nowrap shrink-0 shadow-[0_10px_24px_-8px_rgba(251,191,36,0.85)] transition-all active:scale-[0.97] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
            >
              <SkipForward className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {hasMoreClubsToReveal
                  ? lang === 'pl'
                    ? 'Pomiń / Odkryj klub'
                    : 'Skip / Reveal club'
                  : lang === 'pl'
                    ? 'Pomiń próbę'
                    : 'Skip turn'}
              </span>
            </button>
          </div>
        </section>
      )}

      {/* 3. BIG MYSTERY PLAYER AVATAR (?) + HORIZONTAL CHRONOLOGICAL CLUB KIT/BADGE TIMELINE */}
      <section
        data-testid="career-timeline-card"
        className="max-w-[660px] mx-auto space-y-4"
      >
        {/* Big Mystery Portrait Card flipping smoothly to full cutout portrait on finish */}
        <div className="flex flex-col items-center">
          {!isGameOver ? (
            <div className="flex flex-col items-center space-y-2">
              <div className="relative w-[116px] h-[116px] sm:w-[132px] sm:h-[132px] rounded-2xl overflow-hidden border-2 border-cyan-400/55 shadow-[0_16px_42px_-12px_rgba(34,211,238,0.65)] bg-[#0E1A36]">
                <PlayerAvatar
                  player={target}
                  variant="square-card"
                  silhouette
                  className="absolute inset-0"
                />
                <span className="absolute bottom-1.5 inset-x-1.5 z-20 rounded-lg bg-slate-950/85 border border-cyan-400/35 py-0.5 text-center text-[10px] font-black uppercase tracking-wider text-cyan-300">
                  {lang === 'pl' ? 'Kto to jest?' : 'Who is it?'}
                </span>
              </div>
            </div>
          ) : (
            <div
              key={target.id}
              data-testid="career-target-revealed"
              className="vg-career-flip-reveal flex flex-col items-center space-y-2"
            >
              <div
                className={`relative w-[124px] h-[124px] sm:w-[140px] sm:h-[140px] rounded-2xl overflow-hidden border-2 shadow-xl ${
                  isWon
                    ? 'border-emerald-400 shadow-[0_0_36px_-6px_rgba(52,211,153,0.9)]'
                    : 'border-amber-400 shadow-[0_0_36px_-6px_rgba(251,191,36,0.8)]'
                }`}
              >
                <PlayerAvatar
                  player={target}
                  variant="square-card"
                  className="absolute inset-0"
                />
                <span
                  className={`absolute top-1.5 right-1.5 z-10 px-1.5 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider shadow ${
                    isWon
                      ? 'bg-emerald-400 text-slate-950'
                      : 'bg-amber-400 text-slate-950'
                  }`}
                >
                  {isWon
                    ? lang === 'pl'
                      ? 'TRAFIONY'
                      : 'SOLVED'
                    : lang === 'pl'
                      ? 'ODPOWIEDŹ'
                      : 'ANSWER'}
                </span>
              </div>
              <div className="text-center space-y-0.5">
                <div className="inline-flex items-center justify-center gap-2">
                  <NationBadge
                    nationality={target.nationality}
                    size="sm"
                    lang={lang}
                  />
                  <h2 className="font-display font-black text-xl sm:text-2xl text-slate-900 dark:text-white tracking-tight">
                    {target.name}
                  </h2>
                </div>
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {formatPositionLabel(target.position, lang)} ·{' '}
                  {lang === 'pl' ? `${targetAge} lat` : `Age ${targetAge}`} (
                  {target.birthYear}) · {target.currentLeague}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Horizontal Row of Crisp Chronological ClubKitIcon / ClubBadge Career Nodes */}
        <div className="rounded-2xl p-3.5 sm:p-4 bg-white/80 dark:bg-[#0D1833]/85 border border-slate-200/80 dark:border-cyan-400/20 shadow-[0_14px_34px_-18px_rgba(2,8,23,0.55)] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-cyan-700 dark:text-cyan-300">
              {lang === 'pl'
                ? 'Chronologiczna ścieżka klubowa'
                : 'Chronological Club Career'}
            </p>
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              {isGameOver
                ? lang === 'pl'
                  ? 'Pełna kariera'
                  : 'Full career'
                : hasMoreClubsToReveal
                  ? lang === 'pl'
                    ? 'Pudło lub Pomiń odkrywa kolejny klub'
                    : 'Miss or Skip unlocks next club'
                  : lang === 'pl'
                    ? 'Wszystkie kluby odkryte!'
                    : 'All clubs revealed!'}
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-1.5 pt-0.5 [scrollbar-width:thin]">
            {target.clubs.map((clubId, idx) => {
              const isUnlocked = idx < revealedClubCount;
              const info = getClubDisplayInfo(clubId);
              return (
                <div
                  key={`${clubId}-${idx}`}
                  className="flex items-center gap-1.5 sm:gap-2 shrink-0"
                >
                  <motion.div
                    initial={isUnlocked ? { opacity: 0, scale: 0.9 } : false}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.24 }}
                    data-testid={`career-club-step-${idx}`}
                    className={`relative w-[84px] sm:w-[96px] rounded-2xl overflow-hidden border flex flex-col items-center justify-between transition-all ${
                      isUnlocked
                        ? 'bg-[#0E1A36] border-cyan-400/40 shadow-[0_8px_20px_-10px_rgba(34,211,238,0.55)]'
                        : 'bg-slate-900/[0.04] dark:bg-white/[0.03] border-dashed border-slate-300/80 dark:border-white/15'
                    }`}
                  >
                    <span
                      className={`absolute top-1 left-1.5 font-mono-num text-[9px] font-black ${
                        isUnlocked
                          ? 'text-cyan-300/85'
                          : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {idx + 1}
                    </span>

                    <div className="w-full h-[56px] sm:h-[62px] flex items-center justify-center pt-2 px-1">
                      {isUnlocked ? (
                        <ClubKitIcon
                          clubId={clubId}
                          size="md"
                          showCrest
                          name={info.name}
                        />
                      ) : (
                        <Lock
                          className="w-5 h-5 text-slate-400 dark:text-slate-500"
                          aria-hidden="true"
                        />
                      )}
                    </div>

                    <div
                      className={`w-full px-1.5 py-1 text-center text-[9.5px] sm:text-[10.5px] font-extrabold uppercase tracking-tight leading-tight truncate ${
                        isUnlocked
                          ? 'bg-cyan-400 text-slate-950'
                          : 'bg-slate-200/70 dark:bg-white/[0.06] text-slate-500 dark:text-slate-400'
                      }`}
                      title={isUnlocked ? info.name : undefined}
                    >
                      {isUnlocked ? info.name : '???'}
                    </div>
                  </motion.div>

                  {idx < target.clubs.length - 1 && (
                    <ArrowRight
                      className={`w-4 h-4 shrink-0 ${
                        idx + 1 < revealedClubCount
                          ? 'text-cyan-500 dark:text-cyan-400'
                          : 'text-slate-400/50 dark:text-slate-600'
                      }`}
                      aria-hidden="true"
                    />
                  )}
                </div>
              );
            })}
          </div>

          {/* Bonus Hint Unlocked After Late Attempts (uses canonical getPlayerSurnameHint!) */}
          {bonusHintUnlocked && (
            <div
              data-testid="career-bonus-hint"
              className="flex flex-wrap items-center gap-2 px-3.5 py-2.5 rounded-xl bg-amber-400/16 border border-amber-400/45 text-amber-900 dark:text-amber-200 text-xs font-bold"
            >
              <Lightbulb className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="inline-flex flex-wrap items-center gap-1.5">
                <span>{lang === 'pl' ? 'Podpowiedź:' : 'Hint:'}</span>
                <strong className="inline-flex items-center gap-1">
                  <NationBadge
                    nationality={target.nationality}
                    size="xs"
                    lang={lang}
                  />
                  <span>
                    {lang === 'pl'
                      ? target.nationality.namePl
                      : target.nationality.nameEn}
                  </span>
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
        </div>
      </section>

      {/* 4. FOOTBALL WORDLE 5-CHIP FEEDBACK TABLE (TRUTHFUL AGE ARROWS + HISTORICAL LEAGUE/CLUB) */}
      {guesses.length > 0 && (
        <section
          data-testid="career-guesses-table"
          aria-label={lang === 'pl' ? 'Tabela podpowiedzi' : 'Guess feedback table'}
          className="max-w-[660px] mx-auto space-y-2.5"
        >
          {/* Column Labels */}
          <div className="hidden sm:grid grid-cols-[1.25fr_repeat(5,minmax(0,1fr))] gap-2 px-3 text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 text-center">
            <span className="text-left">{lang === 'pl' ? 'Piłkarz' : 'Player'}</span>
            <span>{lang === 'pl' ? 'Kraj' : 'Nation'}</span>
            <span>{lang === 'pl' ? 'Liga' : 'League'}</span>
            <span>{lang === 'pl' ? 'Pozycja' : 'Pos'}</span>
            <span>{lang === 'pl' ? 'Wiek' : 'Age'}</span>
            <span>{lang === 'pl' ? 'Wspólny klub' : 'Shared Club'}</span>
          </div>

          {guesses.map((row, idx) => {
            const sharedMeta = row.sharedClubId
              ? getClubDisplayInfo(row.sharedClubId)
              : null;
            const guessedPlayer = GAMES_PLAYERS_BY_ID[row.playerId];
            const extraSharedCount = Math.max(0, row.sharedClubIds.length - 1);

            return (
              <motion.div
                key={`${row.playerId}-${idx}`}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                data-testid={`career-guess-row-${idx}`}
                className={`rounded-2xl p-3 sm:p-3.5 border transition-colors ${
                  row.isCorrect
                    ? 'bg-emerald-500/12 border-emerald-400/55 shadow-[0_8px_24px_-14px_rgba(16,185,129,0.65)]'
                    : 'bg-white/85 dark:bg-[#0E1933]/90 border-slate-200/80 dark:border-white/10'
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
                      <span className="font-display font-bold text-sm text-slate-900 dark:text-white truncate">
                        {row.playerName}
                      </span>
                    </div>
                    <span className="sm:hidden font-mono-num text-[10.5px] font-bold text-slate-500 dark:text-slate-400">
                      #{idx + 1}
                    </span>
                  </div>

                  {/* 5 Mathematically Truthful Feedback Chips */}
                  <div className="grid grid-cols-5 sm:contents gap-1 sm:gap-1.5">
                    {/* 1. Nationality */}
                    <div
                      className={`min-w-0 overflow-hidden rounded-xl border px-1 sm:px-1.5 py-2 flex flex-col items-center justify-center text-center min-h-[54px] ${chipClass(
                        row.nationalityTone
                      )}`}
                    >
                      <span className="text-[8.5px] font-bold uppercase opacity-70 sm:hidden">
                        {lang === 'pl' ? 'Kraj' : 'Nat'}
                      </span>
                      <NationBadge
                        nationality={guessedPlayer?.nationality ?? row.nationalityCode}
                        size="xs"
                        lang={lang}
                      />
                      <span className="text-[10px] font-extrabold font-mono-num mt-0.5 truncate max-w-full">
                        {row.nationalityCode}
                      </span>
                    </div>

                    {/* 2. League (Exact current league = green, shared historical league = amber) */}
                    <div
                      title={
                        row.accurateLeagueTone === 'close' && row.sharedLeague
                          ? lang === 'pl'
                            ? `Wspólna liga w karierze: ${row.sharedLeague}`
                            : `Shared career league: ${row.sharedLeague}`
                          : row.currentLeague
                      }
                      className={`min-w-0 overflow-hidden rounded-xl border px-1 sm:px-1.5 py-2 flex flex-col items-center justify-center text-center min-h-[54px] ${chipClass(
                        row.accurateLeagueTone
                      )}`}
                    >
                      <span className="text-[8.5px] font-bold uppercase opacity-70 sm:hidden">
                        {lang === 'pl' ? 'Liga' : 'League'}
                      </span>
                      <span className="text-[9.5px] sm:text-[10.5px] font-extrabold leading-tight line-clamp-2 break-words max-w-full">
                        {row.currentLeague}
                      </span>
                      {row.accurateLeagueTone === 'close' && row.sharedLeague && (
                        <span className="text-[8px] font-bold opacity-85 leading-none mt-0.5 truncate max-w-full">
                          {lang === 'pl' ? 'wspólna' : 'shared'}
                        </span>
                      )}
                    </div>

                    {/* 3. Position */}
                    <div
                      className={`min-w-0 overflow-hidden rounded-xl border px-1 sm:px-1.5 py-2 flex flex-col items-center justify-center text-center min-h-[54px] ${chipClass(
                        row.positionTone
                      )}`}
                    >
                      <span className="text-[8.5px] font-bold uppercase opacity-70 sm:hidden">
                        {lang === 'pl' ? 'Poz.' : 'Pos'}
                      </span>
                      <span className="text-xs font-black font-mono-num truncate max-w-full">
                        {formatPositionLabel(row.position, lang)}
                      </span>
                    </div>

                    {/* 4. Age + Truthful Arrows (↑ starszy / ↓ młodszy) */}
                    <div
                      title={`${row.guessAge} (${row.birthYear})`}
                      className={`min-w-0 overflow-hidden rounded-xl border px-1 sm:px-1.5 py-2 flex flex-col items-center justify-center text-center min-h-[54px] ${chipClass(
                        row.birthYearTone
                      )}`}
                    >
                      <span className="text-[8.5px] font-bold uppercase opacity-70 sm:hidden">
                        {lang === 'pl' ? 'Wiek' : 'Age'}
                      </span>
                      <span className="inline-flex items-center gap-0.5 text-[11px] sm:text-xs font-black font-mono-num">
                        {row.guessAge}
                        {row.ageDirection === 'older' && (
                          <ArrowUp className="w-3 h-3 shrink-0" aria-hidden="true" />
                        )}
                        {row.ageDirection === 'younger' && (
                          <ArrowDown className="w-3 h-3 shrink-0" aria-hidden="true" />
                        )}
                      </span>
                      <span className="text-[8.5px] font-bold opacity-85 leading-none mt-0.5 truncate max-w-full">
                        {row.ageDirection === 'exact'
                          ? `${row.birthYear}`
                          : row.ageDirection === 'older'
                            ? lang === 'pl'
                              ? '↑ starszy'
                              : '↑ older'
                            : lang === 'pl'
                              ? '↓ młodszy'
                              : '↓ younger'}
                      </span>
                    </div>

                    {/* 5. Shared Club (Green = exact shared club in `clubs`; Amber = shared historical league via `getPlayerHistoricalLeagues`) */}
                    <div
                      title={
                        row.sharedClubId && sharedMeta
                          ? `${sharedMeta.name}${extraSharedCount > 0 ? ` (+${extraSharedCount})` : ''}`
                          : row.sharedLeague
                            ? `${lang === 'pl' ? 'Wspólna liga' : 'Shared league'}: ${row.sharedLeague}`
                            : lang === 'pl'
                              ? 'Brak wspólnego klubu ani ligi'
                              : 'No shared club or league'
                      }
                      className={`min-w-0 overflow-hidden rounded-xl border px-1 sm:px-1.5 py-2 flex flex-col items-center justify-center text-center min-h-[54px] ${chipClass(
                        row.accurateSharedClubTone
                      )}`}
                    >
                      <span className="text-[8.5px] font-bold uppercase opacity-70 sm:hidden">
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
                          <span className="text-[9.5px] font-extrabold font-mono-num mt-0.5 truncate max-w-full">
                            {sharedMeta.shortName}
                            {extraSharedCount > 0 ? `+${extraSharedCount}` : ''}
                          </span>
                        </>
                      ) : row.sharedLeague ? (
                        <>
                          <LeagueBadge league={row.sharedLeague} size="xs" />
                          <span className="text-[8.5px] font-bold leading-tight mt-0.5 truncate max-w-full">
                            {lang === 'pl' ? 'Ta liga' : 'League'}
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

      {/* 5. END-OF-GAME SHARE RESULT BAR */}
      {isGameOver && (
        <div className="max-w-[660px] mx-auto space-y-3">
          {guesses.length > 0 && (
            <div
              aria-label={lang === 'pl' ? 'Podsumowanie prób' : 'Attempts summary'}
              className="flex flex-col items-center justify-center px-4 py-3 rounded-2xl bg-slate-900/[0.04] dark:bg-white/[0.05] border border-slate-200 dark:border-white/10 font-mono text-sm leading-snug tracking-widest"
            >
              {guesses.map((g, i) => (
                <div key={i}>{g.accurateEmojiRow}</div>
              ))}
            </div>
          )}

          <ShareResultBar
            lang={lang}
            testId="career-summary-card"
            shareTestId="career-share-btn"
            playAgainTestId="career-play-unlimited-btn"
            isVictory={isWon}
            badgeLabel={
              isWon
                ? lang === 'pl'
                  ? `Trafiony w ${attempts.length}/${maxAttempts}!`
                  : `Solved in ${attempts.length}/${maxAttempts}!`
                : lang === 'pl'
                  ? 'Koniec prób'
                  : 'Out of tries'
            }
            headline={target.name}
            subtitle={`${formatPositionLabel(target.position, lang)} · ${
              lang === 'pl' ? `${targetAge} lat` : `Age ${targetAge}`
            } (${target.birthYear}) · ${target.currentLeague} · ${
              lang === 'pl'
                ? `Gole: ~${target.careerGoalsApprox}`
                : `Goals: ~${target.careerGoalsApprox}`
            }`}
            onShare={handleShare}
            onPlayAgain={handleStartNewUnlimited}
            playAgainLabel={
              lang === 'pl'
                ? 'Kolejny losowy piłkarz'
                : 'Next random player'
            }
          />
        </div>
      )}
    </GameArena>
  );
});

export default CareerPathGame;
