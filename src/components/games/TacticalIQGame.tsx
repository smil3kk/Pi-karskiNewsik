import {
  memo,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { motion } from 'motion/react';
import {
  Award,
  Brain,
  Calendar,
  Check,
  Clock,
  Compass,
  Eye,
  Infinity as InfinityIcon,
  Pause,
  Play,
  RotateCcw,
  Share2,
  Sparkles,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import type { Language } from '../../types/portal';
import {
  TACTICAL_SCENARIOS,
  type TacticalCategory,
  type TacticalPitchToken,
  type TacticalScenario,
} from '../../data/gamesExtendedData';
import {
  readGameDifficulty,
  recordGameCompletion,
  seededRandom,
  seededShuffle,
  shareGameResult,
  VELOGOAL_SHARE_URL,
  type GameDifficulty,
} from '../../utils/gamesEngine';
import { safeGetJson, safeSetJson } from '../../utils/safeStorage';
import { triggerHaptic } from '../../utils/haptics';
import type { LazyGameComponentProps } from './Top10Game';
import { ConfettiBurst } from './ui/ConfettiBurst';

type TacticalMode = 'daily' | 'unlimited';

interface ShuffledOption {
  text: string;
  originalIndex: number;
}

interface PreparedRound {
  scenario: TacticalScenario;
  options: ShuffledOption[];
  correctOptionIndex: number;
}

interface RoundAnswerRecord {
  scenarioId: string;
  selectedOptionIndex: number;
  correctOptionIndex: number;
  isCorrect: boolean;
  elapsedMs: number;
}

interface PersistedDailyTacticalState {
  dateKey: string;
  scenarioIds: string[];
  currentRoundIndex: number;
  answers: Array<RoundAnswerRecord | null>;
  isFinished: boolean;
  recordedCompletion: boolean;
}

interface CoachRankInfo {
  id: 'guardiola' | 'ucl_coach' | 'assistant' | 'terrace_fan';
  badgePl: string;
  badgeEn: string;
  shortTitlePl: string;
  shortTitleEn: string;
  summaryPl: string;
  summaryEn: string;
  accentClass: string;
  badgePillClass: string;
}

const ROUNDS_PER_GAME = 5;
const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;
const PLAYED_UNLIMITED_STORAGE_KEY = 'vg_games_tactical_iq_unlimited_v1';

function getDailyTacticalStorageKey(difficulty: GameDifficulty): string {
  return difficulty === 'medium'
    ? 'vg_games_tactical_iq_daily_v1'
    : `vg_games_tactical_iq_daily_v1_${difficulty}`;
}

/**
 * Curated 3-tier tactical scenario pools:
 * - Easy (8 iconic core concepts): False 9, Gegenpressing, Sweeper-Keeper, Inverted Winger, Low Block, Diamond 4-4-2, Direct Counter, Catenaccio
 * - Medium (8 intermediate coaching systems): Box Midfield, Sideline Trap, Half-Space, Underlap, 3-5-2 Wingbacks, Pressing Trigger, Regista, High Offside Trap
 * - Hard (8 advanced analyst schemes): Salida Lavolpiana, Third-Man Run, Rest-Defense, Cover Shadow, Mezzala, 5-Lane Positional Play, Sideline Trap, High Offside Trap
 */
const EASY_TACTICAL_IDS = new Set<string>([
  'false_nine_messi',
  'gegenpressing_klopp',
  'high_line_sweeper_keeper',
  'inverted_winger_robben',
  'low_block_541',
  'diamond_442_ancelotti',
  'mourinho_direct_counter',
  'catenaccio_libero',
]);

const MEDIUM_TACTICAL_IDS = new Set<string>([
  'inverted_fullback_box',
  'sideline_pressing_trap',
  'half_space_cutback',
  'overlap_vs_underlap',
  'wingback_352_inzaghi',
  'pressing_trigger',
  'regista_deep_playmaker',
  'high_offside_trap_flick',
]);

const HARD_TACTICAL_IDS = new Set<string>([
  'salida_lavolpiana',
  'third_man_run',
  'rest_defense_structure',
  'cover_shadow_pressing',
  'mezzala_halfspace_run',
  'positional_play_5_lanes',
  'sideline_pressing_trap',
  'high_offside_trap_flick',
]);

const TACTICAL_DIFFICULTY_META: Record<
  GameDifficulty,
  { pl: string; en: string; pillClass: string }
> = {
  easy: {
    pl: '🟢 Łatwy · Podstawy taktyki',
    en: '🟢 Easy · Core Tactics',
    pillClass:
      'bg-emerald-500/15 border-emerald-400/45 text-emerald-700 dark:text-emerald-300',
  },
  medium: {
    pl: '🟡 Średni · Poziom trenera',
    en: '🟡 Medium · Coach Level',
    pillClass:
      'bg-amber-500/15 border-amber-400/45 text-amber-800 dark:text-amber-300',
  },
  hard: {
    pl: '🔴 Trudny · Analityk UEFA Pro',
    en: '🔴 Hard · UEFA Pro Analyst',
    pillClass:
      'bg-rose-500/15 border-rose-400/45 text-rose-700 dark:text-rose-300',
  },
};

function getTacticalPoolForDifficulty(
  difficulty: GameDifficulty = 'medium'
): readonly TacticalScenario[] {
  const idSet =
    difficulty === 'easy'
      ? EASY_TACTICAL_IDS
      : difficulty === 'hard'
        ? HARD_TACTICAL_IDS
        : MEDIUM_TACTICAL_IDS;
  const filtered = TACTICAL_SCENARIOS.filter((s) => idSet.has(s.id));
  return filtered.length >= ROUNDS_PER_GAME ? filtered : TACTICAL_SCENARIOS;
}

const CATEGORY_META: Record<
  TacticalCategory,
  { pl: string; en: string; colorClass: string }
> = {
  formations: {
    pl: 'Formacje',
    en: 'Formations',
    colorClass: 'bg-sky-500/15 border-sky-400/35 text-sky-300',
  },
  roles: {
    pl: 'Role na boisku',
    en: 'Player Roles',
    colorClass: 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300',
  },
  pressing: {
    pl: 'Pressing',
    en: 'Pressing',
    colorClass: 'bg-rose-500/15 border-rose-400/35 text-rose-300',
  },
  transitions: {
    pl: 'Fazy przejściowe',
    en: 'Transitions',
    colorClass: 'bg-amber-500/15 border-amber-400/35 text-amber-300',
  },
  history: {
    pl: 'Historia taktyki',
    en: 'Tactical History',
    colorClass: 'bg-violet-500/15 border-violet-400/35 text-violet-300',
  },
};

/** Scenarios whose movement arrows benefit from a distinct curved tactical arc. */
const CURVED_ARROW_SCENARIOS = new Set<string>([
  'cover_shadow_pressing',
  'inverted_fullback_box',
  'inverted_winger_robben',
  'overlap_vs_underlap',
  'wingback_352_inzaghi',
  'regista_deep_playmaker',
]);

function formatDateDots(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length === 3) {
    return `${parts[2]}.${parts[1]}.${parts[0]}`;
  }
  return dateKey;
}

function formatSeconds(ms: number): string {
  const clampedSec = Math.max(0.1, Math.min(99.9, ms / 1000));
  return `${clampedSec.toFixed(1)}s`;
}

/**
 * Deterministically picks today's 5-scenario coach pack using `todayKey + ':tactical:' + difficulty`.
 */
function buildDailyPack(
  todayKey: string,
  difficulty: GameDifficulty = 'medium'
): PreparedRound[] {
  const pool = getTacticalPoolForDifficulty(difficulty);
  const packRng = seededRandom(`${todayKey}:tactical:${difficulty}`);
  const shuffled = seededShuffle(pool, packRng);
  const picked = shuffled.slice(0, ROUNDS_PER_GAME);
  return picked.map((scenario) =>
    prepareRound(scenario, `${todayKey}:tactical:${difficulty}:${scenario.id}`)
  );
}

/**
 * Shuffles the 4 answer choices deterministically for a given scenario and seed
 * (since source scenarios place the correct option at index 0).
 */
function prepareRound(scenario: TacticalScenario, optionSeed: string): PreparedRound {
  const indexed: ShuffledOption[] = scenario.options.map((text, idx) => ({
    text,
    originalIndex: idx,
  }));
  const rng = seededRandom(optionSeed);
  const shuffledOptions = seededShuffle(indexed, rng);
  const correctOptionIndex = shuffledOptions.findIndex(
    (opt) => opt.originalIndex === scenario.correctIndex
  );

  return {
    scenario,
    options: shuffledOptions,
    correctOptionIndex: correctOptionIndex >= 0 ? correctOptionIndex : 0,
  };
}

function readPlayedUnlimitedIds(): string[] {
  const raw = safeGetJson<unknown>(PLAYED_UNLIMITED_STORAGE_KEY, []);
  if (!Array.isArray(raw)) return [];
  const validIds = new Set(TACTICAL_SCENARIOS.map((s) => s.id));
  return raw.filter((id): id is string => typeof id === 'string' && validIds.has(id));
}

function savePlayedUnlimitedIds(ids: string[]): void {
  safeSetJson(PLAYED_UNLIMITED_STORAGE_KEY, Array.from(new Set(ids)));
}

function buildUnlimitedPack(
  excludeIds: string[],
  playedIds: string[],
  sessionToken: string,
  difficulty: GameDifficulty = 'medium'
): { rounds: PreparedRound[]; nextPlayedIds: string[]; resetHistory: boolean } {
  const basePool = getTacticalPoolForDifficulty(difficulty);
  const excludeSet = new Set(excludeIds);
  const playedSet = new Set(playedIds);
  const freshPool = basePool.filter(
    (sc) => !playedSet.has(sc.id) && !excludeSet.has(sc.id)
  );

  const rng = seededRandom(`unlimited:${sessionToken}:${difficulty}`);
  let selected: TacticalScenario[] = [];
  let resetHistory = false;

  if (freshPool.length >= ROUNDS_PER_GAME) {
    selected = seededShuffle(freshPool, rng).slice(0, ROUNDS_PER_GAME);
  } else {
    resetHistory = true;
    const picked = seededShuffle(freshPool, rng);
    const pickedIds = new Set(picked.map((s) => s.id));
    const remainder = basePool.filter((sc) => !pickedIds.has(sc.id));
    selected = [...picked, ...seededShuffle(remainder, rng)].slice(0, ROUNDS_PER_GAME);
  }

  const rounds = selected.map((scenario, idx) =>
    prepareRound(scenario, `unlimited:${sessionToken}:${idx}:${scenario.id}`)
  );
  const nextPlayedIds = resetHistory
    ? selected.map((s) => s.id)
    : Array.from(new Set([...playedIds, ...selected.map((s) => s.id)]));

  return { rounds, nextPlayedIds, resetHistory };
}

function readPersistedDailyState(
  todayKey: string,
  expectedScenarioIds: string[],
  difficulty: GameDifficulty
): PersistedDailyTacticalState | null {
  const raw = safeGetJson<unknown>(getDailyTacticalStorageKey(difficulty), null);
  if (!raw || typeof raw !== 'object') return null;

  const obj = raw as Partial<PersistedDailyTacticalState>;
  if (obj.dateKey !== todayKey) return null;
  if (!Array.isArray(obj.scenarioIds) || obj.scenarioIds.length !== expectedScenarioIds.length) {
    return null;
  }
  for (let i = 0; i < expectedScenarioIds.length; i += 1) {
    if (obj.scenarioIds[i] !== expectedScenarioIds[i]) return null;
  }

  const sanitizedAnswers: Array<RoundAnswerRecord | null> = expectedScenarioIds.map(
    (scenarioId, idx) => {
      const entry = Array.isArray(obj.answers) ? obj.answers[idx] : null;
      if (!entry || typeof entry !== 'object') return null;
      const e = entry as Partial<RoundAnswerRecord>;
      if (
        e.scenarioId !== scenarioId ||
        typeof e.selectedOptionIndex !== 'number' ||
        typeof e.correctOptionIndex !== 'number' ||
        typeof e.isCorrect !== 'boolean'
      ) {
        return null;
      }
      return {
        scenarioId,
        selectedOptionIndex: Math.max(0, Math.min(3, Math.floor(e.selectedOptionIndex))),
        correctOptionIndex: Math.max(0, Math.min(3, Math.floor(e.correctOptionIndex))),
        isCorrect: e.isCorrect,
        elapsedMs:
          typeof e.elapsedMs === 'number' && Number.isFinite(e.elapsedMs) && e.elapsedMs > 0
            ? Math.min(120000, Math.round(e.elapsedMs))
            : 8000,
      };
    }
  );

  const safeRoundIndex =
    typeof obj.currentRoundIndex === 'number' && Number.isFinite(obj.currentRoundIndex)
      ? Math.max(0, Math.min(ROUNDS_PER_GAME - 1, Math.floor(obj.currentRoundIndex)))
      : 0;

  return {
    dateKey: todayKey,
    scenarioIds: expectedScenarioIds,
    currentRoundIndex: safeRoundIndex,
    answers: sanitizedAnswers,
    isFinished: Boolean(obj.isFinished) && sanitizedAnswers.every((a) => a !== null),
    recordedCompletion: Boolean(obj.recordedCompletion),
  };
}

/**
 * Computes a fun, shareable Tactical IQ Rating strictly in [85, 145]
 * combining accuracy tier + response speed bonus.
 */
function computeTacticalIQ(answers: ReadonlyArray<RoundAnswerRecord | null>): number {
  const answered = answers.filter((a): a is RoundAnswerRecord => a !== null);
  const correctAnswers = answered.filter((a) => a.isCorrect);
  const correctCount = correctAnswers.length;

  const avgMs =
    correctAnswers.length > 0
      ? correctAnswers.reduce((sum, a) => sum + a.elapsedMs, 0) / correctAnswers.length
      : answered.length > 0
        ? answered.reduce((sum, a) => sum + a.elapsedMs, 0) / answered.length
        : 18000;

  const avgSec = avgMs / 1000;
  // Speed factor in [0, 1]: <= 5s = 1.0 (instant tactical read), >= 24s = 0.0
  const speedRatio = Math.max(0, Math.min(1, (24 - avgSec) / 19));

  let rawIq: number;
  if (correctCount >= 5) {
    // 5/5 -> 140..145 IQ (Poziom Guardiola: IQ 140+)
    rawIq = 140 + Math.round(speedRatio * 5);
  } else if (correctCount === 4) {
    // 4/5 -> 125..136 IQ (Trener Ligi Mistrzów)
    rawIq = 125 + Math.round(speedRatio * 11);
  } else if (correctCount === 3) {
    // 3/5 -> 110..121 IQ (Solidny Asystent)
    rawIq = 110 + Math.round(speedRatio * 11);
  } else if (correctCount === 2) {
    // 2/5 -> 95..104 IQ
    rawIq = 95 + Math.round(speedRatio * 9);
  } else if (correctCount === 1) {
    // 1/5 -> 90..96 IQ
    rawIq = 90 + Math.round(speedRatio * 6);
  } else {
    // 0/5 -> 85..89 IQ
    rawIq = 85 + Math.round(speedRatio * 4);
  }

  return Math.max(85, Math.min(145, rawIq));
}

function getCoachRankInfo(correctCount: number): CoachRankInfo {
  if (correctCount >= 5) {
    return {
      id: 'guardiola',
      badgePl: '🧠 Poziom Guardiola (IQ 140+)',
      badgeEn: '🧠 Guardiola Level (IQ 140+)',
      shortTitlePl: 'Poziom Guardiola',
      shortTitleEn: 'Guardiola Level',
      summaryPl: 'Bezbłędne czytanie gry! Widzisz półprzestrzenie i pułapki pressingowe jak topowy taktyk świata.',
      summaryEn: 'Flawless tactical vision! You read half-spaces and pressing traps like an elite head coach.',
      accentClass: 'from-emerald-400 via-teal-400 to-cyan-400',
      badgePillClass:
        'bg-emerald-500/16 border-emerald-500/45 text-emerald-800 dark:text-emerald-200',
    };
  }
  if (correctCount === 4) {
    return {
      id: 'ucl_coach',
      badgePl: '📋 Trener Ligi Mistrzów (IQ 125)',
      badgeEn: '📋 Champions League Coach (IQ 125)',
      shortTitlePl: 'Trener Ligi Mistrzów',
      shortTitleEn: 'Champions League Coach',
      summaryPl: 'Znakomity warsztat taktyczny! Twój sztab jest gotowy na fazę pucharową Ligi Mistrzów.',
      summaryEn: 'Sharp tactical mastery! Your touchline reads are ready for Champions League knockout nights.',
      accentClass: 'from-sky-400 via-blue-500 to-indigo-400',
      badgePillClass:
        'bg-sky-500/16 border-sky-500/45 text-sky-800 dark:text-sky-200',
    };
  }
  if (correctCount === 3) {
    return {
      id: 'assistant',
      badgePl: '⚽ Solidny Asystent (IQ 110)',
      badgeEn: '⚽ Solid Assistant (IQ 110)',
      shortTitlePl: 'Solidny Asystent',
      shortTitleEn: 'Solid Assistant',
      summaryPl: 'Dobra znajomość schematów! Jeszcze kilka analiz tablicy i przejmiesz stery pierwszego zespołu.',
      summaryEn: 'Solid tactical instincts! A few more whiteboard sessions and you’ll be ready for the top job.',
      accentClass: 'from-amber-400 via-orange-400 to-yellow-400',
      badgePillClass:
        'bg-amber-500/16 border-amber-500/45 text-amber-900 dark:text-amber-200',
    };
  }
  return {
    id: 'terrace_fan',
    badgePl: '🏟️ Kibic z Trybun (IQ 95)',
    badgeEn: '🏟️ Terrace Fan (IQ 95)',
    shortTitlePl: 'Kibic z Trybun',
    shortTitleEn: 'Terrace Fan',
    summaryPl: 'Emocje na pierwszym miejscu! Sprawdź wyjaśnienia trenera poniżej i spróbuj kolejnej serii.',
    summaryEn: 'Pure matchday passion! Review the coach’s notes below and run another 5-scenario pack.',
    accentClass: 'from-rose-400 via-pink-500 to-orange-400',
    badgePillClass:
      'bg-rose-500/15 border-rose-500/40 text-rose-800 dark:text-rose-200',
  };
}

function buildTacticalIQShareText(params: {
  correctCount: number;
  iqRating: number;
  answers: ReadonlyArray<RoundAnswerRecord | null>;
  lang: Language;
}): string {
  const { correctCount, iqRating, answers, lang } = params;
  const rank = getCoachRankInfo(correctCount);
  const emojiStrip = answers.map((a) => (a?.isCorrect ? '🟩' : '🟥')).join('');

  if (lang === 'pl') {
    return [
      `🧠 VeloGoal Tactical IQ: ${correctCount}/${ROUNDS_PER_GAME} — ${rank.shortTitlePl}!`,
      `${emojiStrip} · IQ ${iqRating} | ${VELOGOAL_SHARE_URL}`,
    ].join('\n');
  }

  return [
    `🧠 VeloGoal Tactical IQ: ${correctCount}/${ROUNDS_PER_GAME} — ${rank.shortTitleEn}!`,
    `${emojiStrip} · IQ ${iqRating} | ${VELOGOAL_SHARE_URL}`,
  ].join('\n');
}

// ============================================================================
// INTERACTIVE DARK-SLATE SVG TACTICAL WHITEBOARD
// ============================================================================

const BOARD_W = 680;
const BOARD_H = 468;
const PITCH_X = 36;
const PITCH_Y = 24;
const PITCH_W = 608;
const PITCH_H = 420;
const TOKEN_RADIUS = 19.5;

function mapPitchX(xPct: number): number {
  return PITCH_X + (Math.max(0, Math.min(100, xPct)) / 100) * PITCH_W;
}

function mapPitchY(yPct: number): number {
  return PITCH_Y + (Math.max(0, Math.min(100, yPct)) / 100) * PITCH_H;
}

interface ArrowGeometry {
  pathD: string;
  targetX: number;
  targetY: number;
  strokeColor: string;
  markerId: string;
  isHighlight: boolean;
}

function computeMovementArrow(
  token: TacticalPitchToken,
  scenarioId: string,
  markerIds: { emerald: string; sky: string; rose: string }
): ArrowGeometry | null {
  if (!token.moveTo) return null;

  const x1 = mapPitchX(token.x);
  const y1 = mapPitchY(token.y);
  const x2 = mapPitchX(token.moveTo.x);
  const y2 = mapPitchY(token.moveTo.y);

  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  if (dist < 4) return null;

  const ux = dx / dist;
  const uy = dy / dist;

  // Start cleanly at token rim; end slightly before ghost ring center so arrowhead sits sharply
  const startOffset = Math.min(TOKEN_RADIUS + 3, dist * 0.35);
  const endOffset = dist > 40 ? 9 : 4;
  const sx = x1 + ux * startOffset;
  const sy = y1 + uy * startOffset;
  const ex = x2 - ux * endOffset;
  const ey = y2 - uy * endOffset;

  const shouldCurve = CURVED_ARROW_SCENARIOS.has(scenarioId) || dist > 160;
  let pathD: string;

  if (shouldCurve) {
    const mx = (sx + ex) / 2;
    const my = (sy + ey) / 2;
    // Perpendicular offset for natural coach-drawn tactical arc
    const bendSign = dx >= 0 ? -1 : 1;
    const bendMag = Math.min(34, Math.max(14, dist * 0.16));
    const cx = mx + -uy * bendMag * bendSign;
    const cy = my + ux * bendMag * bendSign;
    pathD = `M ${sx.toFixed(1)} ${sy.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`;
  } else {
    pathD = `M ${sx.toFixed(1)} ${sy.toFixed(1)} L ${ex.toFixed(1)} ${ey.toFixed(1)}`;
  }

  let strokeColor: string;
  let markerId: string;
  if (token.team === 'defense') {
    strokeColor = '#FB7185';
    markerId = markerIds.rose;
  } else if (token.highlight) {
    strokeColor = '#34D399';
    markerId = markerIds.emerald;
  } else {
    strokeColor = '#38BDF8';
    markerId = markerIds.sky;
  }

  return {
    pathD,
    targetX: x2,
    targetY: y2,
    strokeColor,
    markerId,
    isHighlight: Boolean(token.highlight),
  };
}

interface TacticalWhiteboardProps {
  scenario: TacticalScenario;
  roundNumber: number;
  totalRounds: number;
  lang: Language;
  isRevealed: boolean;
  wasCorrect: boolean | null;
  liveElapsedMs: number;
}

const TacticalWhiteboard = memo(function TacticalWhiteboard({
  scenario,
  roundNumber,
  totalRounds,
  lang,
  isRevealed,
  wasCorrect,
  liveElapsedMs,
}: TacticalWhiteboardProps) {
  const uid = useId().replace(/:/g, '');
  const [animating, setAnimating] = useState(true);
  const [inspectedTokenId, setInspectedTokenId] = useState<string | null>(null);

  // Reset token inspection when switching rounds
  useEffect(() => {
    setInspectedTokenId(null);
  }, [scenario.id]);

  const markerIds = useMemo(
    () => ({
      emerald: `vg-arrow-em-${uid}`,
      sky: `vg-arrow-sky-${uid}`,
      rose: `vg-arrow-rose-${uid}`,
    }),
    [uid]
  );

  const gradIds = useMemo(
    () => ({
      boardBg: `vg-board-bg-${uid}`,
      attackGrad: `vg-atk-${uid}`,
      highlightGrad: `vg-hi-${uid}`,
      defenseGrad: `vg-def-${uid}`,
      tokenShadow: `vg-sh-${uid}`,
    }),
    [uid]
  );

  const arrows = useMemo(
    () =>
      scenario.tokens
        .map((token) => ({
          token,
          geo: computeMovementArrow(token, scenario.id, markerIds),
        }))
        .filter(
          (entry): entry is { token: TacticalPitchToken; geo: ArrowGeometry } =>
            entry.geo !== null
        ),
    [scenario.tokens, scenario.id, markerIds]
  );

  const inspectedToken = useMemo(
    () => scenario.tokens.find((t) => t.id === inspectedTokenId) ?? null,
    [scenario.tokens, inspectedTokenId]
  );

  const categoryMeta = CATEGORY_META[scenario.category];
  const showFiveLanes = scenario.id === 'positional_play_5_lanes';
  const showOffsideLine = scenario.id === 'high_offside_trap_flick';
  const showSidelineZone = scenario.id === 'sideline_pressing_trap';

  const svgAriaLabel = useMemo(() => {
    const attackCount = scenario.tokens.filter((t) => t.team === 'attack').length;
    const defenseCount = scenario.tokens.filter((t) => t.team === 'defense').length;
    const arrowCount = arrows.length;
    if (lang === 'pl') {
      return `Tablica taktyczna, runda ${roundNumber} z ${totalRounds}: ${attackCount} zawodników w ataku, ${defenseCount} w obronie, ${arrowCount} strzałek ruchu.`;
    }
    return `Tactical whiteboard, round ${roundNumber} of ${totalRounds}: ${attackCount} attacking players, ${defenseCount} defending players, ${arrowCount} movement arrows.`;
  }, [scenario.tokens, arrows.length, roundNumber, totalRounds, lang]);

  return (
    <div
      data-testid="tactical-whiteboard"
      className="rounded-[24px] overflow-hidden bg-[#090F1C] border border-slate-700/75 shadow-[0_22px_50px_-24px_rgba(0,0,0,0.85)] text-slate-100"
    >
      {/* Whiteboard Top HUD Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 sm:px-4 py-2.5 bg-slate-900/90 border-b border-slate-800/90">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span
            className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[10px] font-extrabold uppercase tracking-wider ${categoryMeta.colorClass}`}
          >
            {lang === 'pl' ? categoryMeta.pl : categoryMeta.en}
          </span>

          {isRevealed ? (
            <span
              data-testid="tactical-board-revealed-title"
              className={`inline-flex items-center gap-1.5 text-xs sm:text-[13px] font-bold truncate ${
                wasCorrect ? 'text-emerald-300' : 'text-rose-300'
              }`}
            >
              {wasCorrect ? (
                <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2.8} aria-hidden="true" />
              ) : (
                <X className="w-3.5 h-3.5 shrink-0" strokeWidth={2.8} aria-hidden="true" />
              )}
              <span className="truncate">
                {lang === 'pl' ? scenario.titlePl : scenario.titleEn}
              </span>
            </span>
          ) : (
            <span className="text-xs font-semibold text-slate-300">
              {lang === 'pl'
                ? `Sytuacja #${roundNumber} · Tablica trenera`
                : `Scenario #${roundNumber} · Coach’s Board`}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            data-testid="tactical-round-timer"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-800/90 border border-slate-700/80 font-mono-num text-[11px] font-bold text-slate-200"
            aria-label={
              lang === 'pl'
                ? `Czas rundy: ${formatSeconds(liveElapsedMs)}`
                : `Round timer: ${formatSeconds(liveElapsedMs)}`
            }
          >
            <Clock className="w-3 h-3 text-sky-400" aria-hidden="true" />
            <span>{formatSeconds(liveElapsedMs)}</span>
          </span>

          {arrows.length > 0 && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic(8);
                setAnimating((prev) => !prev);
              }}
              aria-pressed={animating}
              aria-label={
                animating
                  ? lang === 'pl'
                    ? 'Wstrzymaj animację strzałek'
                    : 'Pause arrow animation'
                  : lang === 'pl'
                    ? 'Wznów animację strzałek'
                    : 'Resume arrow animation'
              }
              className="inline-flex items-center gap-1 min-h-[28px] px-2.5 rounded-full bg-slate-800/90 hover:bg-slate-700/90 border border-slate-700/80 text-[11px] font-semibold text-slate-200 transition-colors cursor-pointer"
            >
              {animating ? (
                <Pause className="w-3 h-3 text-emerald-400" aria-hidden="true" />
              ) : (
                <Play className="w-3 h-3 text-emerald-400" aria-hidden="true" />
              )}
              <span className="hidden xs:inline">
                {animating
                  ? lang === 'pl'
                    ? 'Ruch'
                    : 'Motion'
                  : lang === 'pl'
                    ? 'Pauza'
                    : 'Paused'}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Ultra-Crisp Dark-Stadium SVG Tactical Pitch */}
      <div className="relative px-2 py-2.5 sm:px-3.5 sm:py-3 bg-[radial-gradient(ellipse_at_top,_rgba(16,185,129,0.14),_transparent_62%),linear-gradient(180deg,#06101E_0%,#091829_50%,#050E1B_100%)]">
        <svg
          viewBox={`0 0 ${BOARD_W} ${BOARD_H}`}
          role="img"
          aria-label={svgAriaLabel}
          className="w-full h-auto max-h-[410px] sm:max-h-[468px] mx-auto block select-none"
        >
          <title>{svgAriaLabel}</title>
          <defs>
            <linearGradient id={gradIds.boardBg} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#08241C" />
              <stop offset="50%" stopColor="#0B2E24" />
              <stop offset="100%" stopColor="#071F18" />
            </linearGradient>

            <radialGradient id={gradIds.attackGrad} cx="35%" cy="28%" r="72%">
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="100%" stopColor="#0369A1" />
            </radialGradient>

            <radialGradient id={gradIds.highlightGrad} cx="35%" cy="28%" r="72%">
              <stop offset="0%" stopColor="#34D399" />
              <stop offset="100%" stopColor="#047857" />
            </radialGradient>

            <radialGradient id={gradIds.defenseGrad} cx="35%" cy="28%" r="72%">
              <stop offset="0%" stopColor="#FB7185" />
              <stop offset="100%" stopColor="#BE123C" />
            </radialGradient>

            <filter id={gradIds.tokenShadow} x="-35%" y="-35%" width="170%" height="170%">
              <feDropShadow dx="0" dy="3.5" stdDeviation="3.5" floodColor="#020617" floodOpacity="0.72" />
            </filter>

            <marker
              id={markerIds.emerald}
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#34D399" />
            </marker>

            <marker
              id={markerIds.sky}
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#38BDF8" />
            </marker>

            <marker
              id={markerIds.rose}
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#FB7185" />
            </marker>

            <style>{`
              @media (prefers-reduced-motion: no-preference) {
                .vg-tac-dash-run {
                  animation: vgTacDashFlow 1.05s linear infinite;
                }
                .vg-tac-pulse-ring {
                  animation: vgTacPulse 2.0s ease-out infinite;
                  transform-box: fill-box;
                  transform-origin: center;
                }
              }
              @keyframes vgTacDashFlow {
                from { stroke-dashoffset: 26; }
                to { stroke-dashoffset: 0; }
              }
              @keyframes vgTacPulse {
                0% { transform: scale(1); opacity: 0.78; }
                75% { transform: scale(1.64); opacity: 0; }
                100% { transform: scale(1.64); opacity: 0; }
              }
            `}</style>
          </defs>

          {/* Dark-Stadium Pitch Surface */}
          <rect
            x={PITCH_X}
            y={PITCH_Y}
            width={PITCH_W}
            height={PITCH_H}
            rx={12}
            fill={`url(#${gradIds.boardBg})`}
            stroke="rgba(167, 243, 208, 0.36)"
            strokeWidth={2}
          />

          {/* Alternating Mowed Stadium Turf Stripes */}
          {Array.from({ length: 8 }, (_, idx) => {
            const stripeH = PITCH_H / 8;
            if (idx % 2 === 1) return null;
            return (
              <rect
                key={idx}
                x={PITCH_X + 1}
                y={PITCH_Y + idx * stripeH}
                width={PITCH_W - 2}
                height={stripeH}
                fill="rgba(52, 211, 153, 0.05)"
              />
            );
          })}

          {/* Subtle Half-Space Vertical Guidelines (heightened for 5-lane Positional Play) */}
          {[22, 39, 61, 78].map((lanePct) => {
            const lx = mapPitchX(lanePct);
            return (
              <line
                key={lanePct}
                x1={lx}
                y1={PITCH_Y + 2}
                x2={lx}
                y2={PITCH_Y + PITCH_H - 2}
                stroke={
                  showFiveLanes
                    ? 'rgba(52, 211, 153, 0.44)'
                    : 'rgba(203, 213, 225, 0.14)'
                }
                strokeWidth={showFiveLanes ? 1.6 : 1}
                strokeDasharray="4 6"
              />
            );
          })}

          {/* Optional Contextual Tactical Zone Shading */}
          {showSidelineZone && (
            <rect
              x={mapPitchX(72)}
              y={mapPitchY(40)}
              width={mapPitchX(100) - mapPitchX(72)}
              height={mapPitchY(74) - mapPitchY(40)}
              rx={8}
              fill="rgba(251, 113, 133, 0.14)"
              stroke="rgba(251, 113, 133, 0.45)"
              strokeWidth={1.5}
              strokeDasharray="5 4"
            />
          )}

          {showOffsideLine && (
            <line
              x1={PITCH_X + 4}
              y1={mapPitchY(46)}
              x2={PITCH_X + PITCH_W - 4}
              y2={mapPitchY(46)}
              stroke="rgba(251, 113, 133, 0.65)"
              strokeWidth={2}
              strokeDasharray="6 4"
            />
          )}

          {/* Halfway Line & Center Circle */}
          <line
            x1={PITCH_X}
            y1={PITCH_Y + PITCH_H / 2}
            x2={PITCH_X + PITCH_W}
            y2={PITCH_Y + PITCH_H / 2}
            stroke="rgba(226, 232, 240, 0.34)"
            strokeWidth={1.75}
          />
          <circle
            cx={PITCH_X + PITCH_W / 2}
            cy={PITCH_Y + PITCH_H / 2}
            r={50}
            fill="none"
            stroke="rgba(226, 232, 240, 0.32)"
            strokeWidth={1.75}
          />
          <circle
            cx={PITCH_X + PITCH_W / 2}
            cy={PITCH_Y + PITCH_H / 2}
            r={3.5}
            fill="rgba(226, 232, 240, 0.55)"
          />

          {/* Top Penalty Box, 6-Yard Box, Goal Frame & Arc */}
          <rect
            x={BOARD_W / 2 - 138}
            y={PITCH_Y}
            width={276}
            height={74}
            fill="none"
            stroke="rgba(226, 232, 240, 0.34)"
            strokeWidth={1.75}
          />
          <rect
            x={BOARD_W / 2 - 66}
            y={PITCH_Y}
            width={132}
            height={26}
            fill="none"
            stroke="rgba(226, 232, 240, 0.30)"
            strokeWidth={1.5}
          />
          <rect
            x={BOARD_W / 2 - 38}
            y={PITCH_Y - 9}
            width={76}
            height={9}
            rx={2}
            fill="rgba(226, 232, 240, 0.14)"
            stroke="rgba(226, 232, 240, 0.52)"
            strokeWidth={1.6}
          />
          <circle
            cx={BOARD_W / 2}
            cy={PITCH_Y + 52}
            r={2.8}
            fill="rgba(226, 232, 240, 0.48)"
          />
          <path
            d={`M ${BOARD_W / 2 - 42} ${PITCH_Y + 74} A 48 48 0 0 0 ${BOARD_W / 2 + 42} ${PITCH_Y + 74}`}
            fill="none"
            stroke="rgba(226, 232, 240, 0.30)"
            strokeWidth={1.5}
          />

          {/* Bottom Penalty Box, 6-Yard Box, Goal Frame & Arc */}
          <rect
            x={BOARD_W / 2 - 138}
            y={PITCH_Y + PITCH_H - 74}
            width={276}
            height={74}
            fill="none"
            stroke="rgba(226, 232, 240, 0.34)"
            strokeWidth={1.75}
          />
          <rect
            x={BOARD_W / 2 - 66}
            y={PITCH_Y + PITCH_H - 26}
            width={132}
            height={26}
            fill="none"
            stroke="rgba(226, 232, 240, 0.30)"
            strokeWidth={1.5}
          />
          <rect
            x={BOARD_W / 2 - 38}
            y={PITCH_Y + PITCH_H}
            width={76}
            height={9}
            rx={2}
            fill="rgba(226, 232, 240, 0.14)"
            stroke="rgba(226, 232, 240, 0.52)"
            strokeWidth={1.6}
          />
          <circle
            cx={BOARD_W / 2}
            cy={PITCH_Y + PITCH_H - 52}
            r={2.8}
            fill="rgba(226, 232, 240, 0.48)"
          />
          <path
            d={`M ${BOARD_W / 2 - 42} ${PITCH_Y + PITCH_H - 74} A 48 48 0 0 1 ${BOARD_W / 2 + 42} ${PITCH_Y + PITCH_H - 74}`}
            fill="none"
            stroke="rgba(226, 232, 240, 0.30)"
            strokeWidth={1.5}
          />

          {/* Subtle Corner Arcs */}
          <path
            d={`M ${PITCH_X + 14} ${PITCH_Y} A 14 14 0 0 1 ${PITCH_X} ${PITCH_Y + 14}`}
            fill="none"
            stroke="rgba(226, 232, 240, 0.32)"
            strokeWidth={1.4}
          />
          <path
            d={`M ${PITCH_X + PITCH_W - 14} ${PITCH_Y} A 14 14 0 0 0 ${PITCH_X + PITCH_W} ${PITCH_Y + 14}`}
            fill="none"
            stroke="rgba(226, 232, 240, 0.32)"
            strokeWidth={1.4}
          />
          <path
            d={`M ${PITCH_X + 14} ${PITCH_Y + PITCH_H} A 14 14 0 0 0 ${PITCH_X} ${PITCH_Y + PITCH_H - 14}`}
            fill="none"
            stroke="rgba(226, 232, 240, 0.32)"
            strokeWidth={1.4}
          />
          <path
            d={`M ${PITCH_X + PITCH_W - 14} ${PITCH_Y + PITCH_H} A 14 14 0 0 1 ${PITCH_X + PITCH_W} ${PITCH_Y + PITCH_H - 14}`}
            fill="none"
            stroke="rgba(226, 232, 240, 0.32)"
            strokeWidth={1.4}
          />

          {/* Left Margin Attack Direction Indicator */}
          <g opacity={0.56}>
            <text
              x={17}
              y={BOARD_H / 2}
              fill="#A7F3D0"
              fontSize="10"
              fontWeight="800"
              letterSpacing="1.8"
              textAnchor="middle"
              transform={`rotate(-90 17 ${BOARD_H / 2})`}
            >
              {lang === 'pl' ? 'KIERUNEK ATAKU →' : 'ATTACK DIRECTION →'}
            </text>
          </g>

          {/* Smooth Glowing Animated Movement Arrows & Traveling Signal Orbs */}
          <g>
            {arrows.map(({ token, geo }) => (
              <g key={`arrow-${token.id}`}>
                {/* Destination ghost target ring */}
                <circle
                  cx={geo.targetX}
                  cy={geo.targetY}
                  r={12}
                  fill="none"
                  stroke={geo.strokeColor}
                  strokeOpacity={0.42}
                  strokeWidth={1.5}
                  strokeDasharray="3 3"
                />
                {/* Soft under-glow along tactical vector */}
                <path
                  d={geo.pathD}
                  fill="none"
                  stroke={geo.strokeColor}
                  strokeOpacity={geo.isHighlight ? 0.26 : 0.14}
                  strokeWidth={geo.isHighlight ? 8 : 5.5}
                  strokeLinecap="round"
                />
                {/* Animated dashed tactical movement path */}
                <path
                  d={geo.pathD}
                  fill="none"
                  stroke={geo.strokeColor}
                  strokeWidth={geo.isHighlight ? 3.2 : 2.5}
                  strokeDasharray="8 5"
                  strokeLinecap="round"
                  markerEnd={`url(#${geo.markerId})`}
                  className={animating ? 'vg-tac-dash-run' : undefined}
                />
                {/* Smooth traveling light bead along the movement arrow */}
                {animating && (
                  <circle
                    r={geo.isHighlight ? 3.6 : 2.8}
                    fill="#FFFFFF"
                    opacity={0.92}
                  >
                    <animateMotion
                      dur={geo.isHighlight ? '1.6s' : '2.0s'}
                      repeatCount="indefinite"
                      path={geo.pathD}
                    />
                  </circle>
                )}
              </g>
            ))}
          </g>

          {/* Player Dots / Tactical Magnets */}
          <g>
            {scenario.tokens.map((token) => {
              const cx = mapPitchX(token.x);
              const cy = mapPitchY(token.y);
              const isAttack = token.team === 'attack';
              const isHighlight = Boolean(token.highlight);
              const isInspected = inspectedTokenId === token.id;

              const fillUrl = isAttack
                ? isHighlight
                  ? `url(#${gradIds.highlightGrad})`
                  : `url(#${gradIds.attackGrad})`
                : `url(#${gradIds.defenseGrad})`;

              const rimColor = isInspected
                ? '#FDE047'
                : isHighlight
                  ? isAttack
                    ? '#A7F3D0'
                    : '#FECDD3'
                  : isAttack
                    ? '#BAE6FD'
                    : '#FDA4AF';

              const pulseColor = isAttack ? '#34D399' : '#FB7185';
              const fontSize = token.label.length >= 3 ? 11 : 13.5;

              return (
                <g
                  key={token.id}
                  className="cursor-pointer"
                  onMouseEnter={() => setInspectedTokenId(token.id)}
                  onMouseLeave={() =>
                    setInspectedTokenId((prev) => (prev === token.id ? null : prev))
                  }
                  onClick={() => {
                    triggerHaptic(6);
                    setInspectedTokenId((prev) => (prev === token.id ? null : token.id));
                  }}
                >
                  {/* Animated tactical radar pulse on key/highlighted player */}
                  {isHighlight && (
                    <circle
                      cx={cx}
                      cy={cy}
                      r={TOKEN_RADIUS + 2.5}
                      fill="none"
                      stroke={pulseColor}
                      strokeWidth={2.2}
                      className={animating ? 'vg-tac-pulse-ring' : undefined}
                      opacity={animating ? 0.7 : 0.45}
                    />
                  )}

                  {/* Player disc */}
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isInspected ? TOKEN_RADIUS + 2 : TOKEN_RADIUS}
                    fill={fillUrl}
                    stroke={rimColor}
                    strokeWidth={isHighlight || isInspected ? 2.6 : 1.9}
                    filter={`url(#${gradIds.tokenShadow})`}
                  />

                  {/* Crisp position / jersey label */}
                  <text
                    x={cx}
                    y={cy + 0.5}
                    fill="#FFFFFF"
                    fontSize={fontSize}
                    fontWeight="800"
                    textAnchor="middle"
                    dominantBaseline="central"
                    style={{
                      fontFamily:
                        'var(--font-sans), -apple-system, BlinkMacSystemFont, sans-serif',
                      letterSpacing: token.label.length >= 3 ? '-0.02em' : '0',
                    }}
                  >
                    {token.label}
                  </text>
                </g>
              );
            })}
          </g>
        </svg>
      </div>

      {/* Whiteboard Legend & Interactive Token Inspector Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 sm:px-4 py-2 bg-slate-900/90 border-t border-slate-800/90 text-[11px] text-slate-300">
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-emerald-400/30" aria-hidden="true" />
            <span>{lang === 'pl' ? 'Kluczowa rola' : 'Key role'}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-sky-400" aria-hidden="true" />
            <span>{lang === 'pl' ? 'Atak' : 'Attack'}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500" aria-hidden="true" />
            <span>{lang === 'pl' ? 'Obrona' : 'Defense'}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-4 border-t-2 border-dashed border-emerald-400" aria-hidden="true" />
            <span>{lang === 'pl' ? 'Ruch / podanie' : 'Run / pass'}</span>
          </span>
        </div>

        <div className="text-[11px] font-semibold text-slate-400 truncate max-w-full">
          {inspectedToken ? (
            <span className="text-amber-300">
              {inspectedToken.label} ·{' '}
              {inspectedToken.team === 'attack'
                ? lang === 'pl'
                  ? 'Zespół atakujący'
                  : 'Attacking side'
                : lang === 'pl'
                  ? 'Zespół broniący'
                  : 'Defending side'}
              {inspectedToken.moveTo
                ? lang === 'pl'
                  ? ' (wykonuje ruch)'
                  : ' (making run)'
                : ''}
            </span>
          ) : (
            <span>
              {lang === 'pl'
                ? 'Kliknij lub najedź na zawodnika'
                : 'Tap or hover any player dot'}
            </span>
          )}
        </div>
      </div>
    </div>
  );
});

// ============================================================================
// MAIN TACTICAL IQ GAME COMPONENT
// ============================================================================

export const TacticalIQGame = memo(function TacticalIQGame({
  lang,
  todayKey,
  difficulty: difficultyProp,
  onNotify,
  onStatsUpdated,
  onBack,
}: LazyGameComponentProps) {
  const difficulty: GameDifficulty = difficultyProp ?? readGameDifficulty();
  const dailyPack = useMemo(
    () => buildDailyPack(todayKey, difficulty),
    [todayKey, difficulty]
  );
  const dailyScenarioIds = useMemo(
    () => dailyPack.map((r) => r.scenario.id),
    [dailyPack]
  );

  const initialDaily = useMemo(
    () => readPersistedDailyState(todayKey, dailyScenarioIds, difficulty),
    [todayKey, dailyScenarioIds, difficulty]
  );

  const [mode, setMode] = useState<TacticalMode>('daily');
  const [unlimitedPack, setUnlimitedPack] = useState<PreparedRound[]>(() => {
    const { rounds } = buildUnlimitedPack(
      dailyScenarioIds,
      readPlayedUnlimitedIds(),
      `init:${todayKey}`,
      difficulty
    );
    return rounds;
  });

  const [currentRoundIndex, setCurrentRoundIndex] = useState<number>(
    () => initialDaily?.currentRoundIndex ?? 0
  );
  const [answers, setAnswers] = useState<Array<RoundAnswerRecord | null>>(
    () => initialDaily?.answers ?? Array<RoundAnswerRecord | null>(ROUNDS_PER_GAME).fill(null)
  );
  const [isFinished, setIsFinished] = useState<boolean>(
    () => initialDaily?.isFinished ?? false
  );
  const [recordedCompletion, setRecordedCompletion] = useState<boolean>(
    () => initialDaily?.recordedCompletion ?? false
  );
  const [reviewRoundIndex, setReviewRoundIndex] = useState<number | null>(null);

  // Per-round elapsed timer (pauses cleanly when answered or tab hidden)
  const roundStartRef = useRef<number>(Date.now());
  const accumulatedMsRef = useRef<number>(0);
  const [liveElapsedMs, setLiveElapsedMs] = useState<number>(0);

  const activePack = mode === 'daily' ? dailyPack : unlimitedPack;
  const activeRound = activePack[currentRoundIndex] ?? activePack[0];
  const currentAnswer = answers[currentRoundIndex] ?? null;
  const isCurrentAnswered = currentAnswer !== null;

  // Reset Daily or Unlimited state cleanly if Warsaw midnight ticks over or difficulty changes
  const activeStateKey = `${todayKey}:${difficulty}`;
  const [loadedStateKey, setLoadedStateKey] = useState<string>(activeStateKey);
  useEffect(() => {
    if (loadedStateKey === activeStateKey) return;
    setReviewRoundIndex(null);
    accumulatedMsRef.current = 0;
    roundStartRef.current = Date.now();
    setLiveElapsedMs(0);

    if (mode === 'daily') {
      const saved = readPersistedDailyState(todayKey, dailyScenarioIds, difficulty);
      setCurrentRoundIndex(saved?.currentRoundIndex ?? 0);
      setAnswers(
        saved?.answers ?? Array<RoundAnswerRecord | null>(ROUNDS_PER_GAME).fill(null)
      );
      setIsFinished(saved?.isFinished ?? false);
      setRecordedCompletion(saved?.recordedCompletion ?? false);
    } else {
      const played = readPlayedUnlimitedIds();
      const { rounds } = buildUnlimitedPack(
        dailyScenarioIds,
        played,
        `${Date.now()}:${difficulty}`,
        difficulty
      );
      setUnlimitedPack(rounds);
      setCurrentRoundIndex(0);
      setAnswers(Array<RoundAnswerRecord | null>(ROUNDS_PER_GAME).fill(null));
      setIsFinished(false);
      setRecordedCompletion(false);
    }
    setLoadedStateKey(activeStateKey);
  }, [loadedStateKey, activeStateKey, todayKey, difficulty, dailyScenarioIds, mode]);

  // Manage live stopwatch for the active unanswered round (truly pauses when tab hidden)
  useEffect(() => {
    if (isFinished) return;

    if (currentAnswer) {
      setLiveElapsedMs(currentAnswer.elapsedMs);
      return;
    }

    accumulatedMsRef.current = 0;
    roundStartRef.current = Date.now();
    setLiveElapsedMs(0);

    const onVisibility = () => {
      if (typeof document === 'undefined') return;
      if (document.hidden) {
        accumulatedMsRef.current += Math.max(0, Date.now() - roundStartRef.current);
      } else {
        roundStartRef.current = Date.now();
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibility);
    }

    const intervalId = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      setLiveElapsedMs(accumulatedMsRef.current + (Date.now() - roundStartRef.current));
    }, 100);

    return () => {
      window.clearInterval(intervalId);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibility);
      }
    };
  }, [currentRoundIndex, mode, activeRound.scenario.id, currentAnswer, isFinished]);

  const correctCount = useMemo(
    () => answers.filter((a) => a?.isCorrect).length,
    [answers]
  );

  const answeredCount = useMemo(
    () => answers.filter((a) => a !== null).length,
    [answers]
  );

  const iqRating = useMemo(() => computeTacticalIQ(answers), [answers]);
  const coachRank = useMemo(() => getCoachRankInfo(correctCount), [correctCount]);

  const avgAnswerMs = useMemo(() => {
    const valid = answers.filter((a): a is RoundAnswerRecord => a !== null);
    if (valid.length === 0) return 0;
    return valid.reduce((sum, a) => sum + a.elapsedMs, 0) / valid.length;
  }, [answers]);

  // Persist Daily progress & record completion in gamesEngine.ts once finished (guarded by loadedStateKey)
  useEffect(() => {
    if (mode !== 'daily' || loadedStateKey !== activeStateKey) return;

    let nextRecorded = recordedCompletion;
    if (isFinished && !recordedCompletion) {
      recordGameCompletion('tactical_iq', {
        won: correctCount >= 3,
        score: correctCount,
        maxScore: ROUNDS_PER_GAME,
        attempts: ROUNDS_PER_GAME,
      });
      nextRecorded = true;
      setRecordedCompletion(true);
      onStatsUpdated?.();
    }

    safeSetJson(getDailyTacticalStorageKey(difficulty), {
      dateKey: todayKey,
      scenarioIds: dailyScenarioIds,
      currentRoundIndex,
      answers,
      isFinished,
      recordedCompletion: nextRecorded,
    } satisfies PersistedDailyTacticalState);
  }, [
    mode,
    loadedStateKey,
    activeStateKey,
    todayKey,
    difficulty,
    dailyScenarioIds,
    currentRoundIndex,
    answers,
    isFinished,
    recordedCompletion,
    correctCount,
    onStatsUpdated,
  ]);

  const handleSelectOption = useCallback(
    (optionIndex: number) => {
      if (isFinished || isCurrentAnswered) return;

      const totalMs =
        accumulatedMsRef.current +
        (typeof document !== 'undefined' && document.hidden
          ? 0
          : Math.max(0, Date.now() - roundStartRef.current));
      const elapsedMs = Math.max(400, Math.min(120000, totalMs));
      const isCorrect = optionIndex === activeRound.correctOptionIndex;

      triggerHaptic(isCorrect ? 16 : 24);

      const record: RoundAnswerRecord = {
        scenarioId: activeRound.scenario.id,
        selectedOptionIndex: optionIndex,
        correctOptionIndex: activeRound.correctOptionIndex,
        isCorrect,
        elapsedMs,
      };

      setLiveElapsedMs(elapsedMs);
      setAnswers((prev) => {
        const next = [...prev];
        next[currentRoundIndex] = record;
        return next;
      });
    },
    [isFinished, isCurrentAnswered, activeRound, currentRoundIndex]
  );

  const handleNextRound = useCallback(() => {
    if (!isCurrentAnswered) return;
    triggerHaptic(10);

    if (currentRoundIndex + 1 < ROUNDS_PER_GAME) {
      setCurrentRoundIndex((prev) => prev + 1);
      roundStartRef.current = Date.now();
      setLiveElapsedMs(0);
    } else {
      setIsFinished(true);
      setReviewRoundIndex(null);
      triggerHaptic(22);
    }
  }, [isCurrentAnswered, currentRoundIndex]);

  // Snappy keyboard controls: 1-4 / A-D to pick an option, Enter to advance
  useEffect(() => {
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (isFinished) return;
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

      if (!isCurrentAnswered) {
        const key = e.key.toLowerCase();
        const keyMap: Record<string, number> = {
          '1': 0,
          a: 0,
          '2': 1,
          b: 1,
          '3': 2,
          c: 2,
          '4': 3,
          d: 3,
        };
        if (key in keyMap) {
          e.preventDefault();
          handleSelectOption(keyMap[key]);
        }
      } else if (e.key === 'Enter' && target?.tagName !== 'BUTTON') {
        e.preventDefault();
        handleNextRound();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFinished, isCurrentAnswered, handleSelectOption, handleNextRound]);

  const handleSwitchMode = useCallback(
    (nextMode: TacticalMode) => {
      if (nextMode === mode) return;
      triggerHaptic(10);
      setReviewRoundIndex(null);

      if (nextMode === 'daily') {
        const saved = readPersistedDailyState(todayKey, dailyScenarioIds, difficulty);
        setMode('daily');
        setCurrentRoundIndex(saved?.currentRoundIndex ?? 0);
        setAnswers(
          saved?.answers ?? Array<RoundAnswerRecord | null>(ROUNDS_PER_GAME).fill(null)
        );
        setIsFinished(saved?.isFinished ?? false);
        setRecordedCompletion(saved?.recordedCompletion ?? false);
        roundStartRef.current = Date.now();
        setLiveElapsedMs(0);
      } else {
        const played = readPlayedUnlimitedIds();
        const { rounds, nextPlayedIds } = buildUnlimitedPack(
          dailyScenarioIds,
          played,
          `${Date.now()}:${Math.random().toString(36).slice(2, 8)}`,
          difficulty
        );
        savePlayedUnlimitedIds(nextPlayedIds);
        setUnlimitedPack(rounds);
        setMode('unlimited');
        setCurrentRoundIndex(0);
        setAnswers(Array<RoundAnswerRecord | null>(ROUNDS_PER_GAME).fill(null));
        setIsFinished(false);
        setRecordedCompletion(false);
        roundStartRef.current = Date.now();
        setLiveElapsedMs(0);
      }
    },
    [mode, todayKey, dailyScenarioIds, difficulty]
  );

  const handleStartNewUnlimitedPack = useCallback(() => {
    triggerHaptic(12);
    const currentIds = activePack.map((r) => r.scenario.id);
    const played = readPlayedUnlimitedIds();
    const { rounds, nextPlayedIds } = buildUnlimitedPack(
      currentIds,
      played,
      `${Date.now()}:${Math.random().toString(36).slice(2, 8)}`,
      difficulty
    );
    savePlayedUnlimitedIds(nextPlayedIds);
    setUnlimitedPack(rounds);
    setMode('unlimited');
    setCurrentRoundIndex(0);
    setAnswers(Array<RoundAnswerRecord | null>(ROUNDS_PER_GAME).fill(null));
    setIsFinished(false);
    setRecordedCompletion(false);
    setReviewRoundIndex(null);
    accumulatedMsRef.current = 0;
    roundStartRef.current = Date.now();
    setLiveElapsedMs(0);
  }, [activePack, difficulty]);

  const handleShare = useCallback(async () => {
    triggerHaptic(10);
    const text = buildTacticalIQShareText({
      correctCount,
      iqRating,
      answers,
      lang,
    });
    await shareGameResult(text, onNotify, lang);
  }, [correctCount, iqRating, answers, lang, onNotify]);

  const iqGaugePct = Math.round(((iqRating - 85) / (145 - 85)) * 100);
  const emojiStrip = useMemo(
    () => answers.map((a) => (a?.isCorrect ? '🟩' : '🟥')).join(''),
    [answers]
  );

  const reviewedRound =
    reviewRoundIndex !== null ? activePack[reviewRoundIndex] ?? null : null;
  const reviewedAnswer =
    reviewRoundIndex !== null ? answers[reviewRoundIndex] ?? null : null;

  return (
    <div className="space-y-4 sm:space-y-5" data-testid="tactical-iq-game">
      <ConfettiBurst active={isFinished && correctCount >= 3} />
      {/* Compact Header Card: Title, Exclusive Badge, Mode Toggle & 5-Round Progress */}
      <section className="glass-card rounded-[24px] p-4 sm:p-5 space-y-4 relative overflow-hidden">
        <div
          className="pointer-events-none absolute -top-20 -right-16 w-60 h-60 rounded-full bg-[#FF375F]/14 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#FF375F]/15 border border-[#FF375F]/35 flex items-center justify-center text-[#D70039] dark:text-[#FF6482] shrink-0">
              <Compass className="w-5 h-5" strokeWidth={2.1} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display font-bold text-xl sm:text-2xl text-[#1D1D1F] dark:text-[#F5F5F7] leading-tight [text-wrap:balance]">
                  Tactical IQ
                </h1>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#FFB340]/16 border border-[#FFB340]/40 text-[#92400E] dark:text-[#FFD685] text-[10px] font-extrabold uppercase tracking-wider">
                  ⭐ EXCLUSIVE
                </span>
                <span
                  data-testid="tactical-difficulty-pill"
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[10px] font-extrabold ${TACTICAL_DIFFICULTY_META[difficulty].pillClass}`}
                >
                  {lang === 'pl'
                    ? TACTICAL_DIFFICULTY_META[difficulty].pl
                    : TACTICAL_DIFFICULTY_META[difficulty].en}
                </span>
              </div>
              <p className="text-xs sm:text-[13px] text-[#515154] dark:text-[#A1A1AA] mt-0.5">
                {mode === 'daily'
                  ? lang === 'pl'
                    ? `Wyzwanie Trenera · ${formatDateDots(todayKey)} · 5 sytuacji taktycznych`
                    : `Coach Challenge · ${formatDateDots(todayKey)} · 5 tactical scenarios`
                  : lang === 'pl'
                    ? `Tryb Bez Limitu · ${getTacticalPoolForDifficulty(difficulty).length} scenariuszy na tym poziomie`
                    : `Unlimited Mode · ${getTacticalPoolForDifficulty(difficulty).length} scenarios at this tier`}
              </p>
            </div>
          </div>

          {/* Daily vs Unlimited Segmented Toggle */}
          <div
            role="tablist"
            aria-label={lang === 'pl' ? 'Tryb gry Tactical IQ' : 'Tactical IQ game mode'}
            className="inline-flex items-center p-1 rounded-2xl bg-black/[0.045] dark:bg-white/[0.06] border border-black/[0.06] dark:border-white/[0.09] self-start sm:self-auto shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'daily'}
              data-testid="tactical-mode-daily"
              onClick={() => handleSwitchMode('daily')}
              className={`inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                mode === 'daily'
                  ? 'bg-[#FF375F] text-white shadow-[0_6px_16px_-6px_rgba(255,55,95,0.85)]'
                  : 'text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
              }`}
            >
              <Calendar className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{lang === 'pl' ? 'Dzienne 5' : 'Daily 5'}</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={mode === 'unlimited'}
              data-testid="tactical-mode-unlimited"
              onClick={() => handleSwitchMode('unlimited')}
              className={`inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                mode === 'unlimited'
                  ? 'bg-[#0A84FF] text-white shadow-[0_6px_16px_-6px_rgba(10,132,255,0.85)]'
                  : 'text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
              }`}
            >
              <InfinityIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{lang === 'pl' ? 'Bez limitu' : 'Unlimited'}</span>
            </button>
          </div>
        </div>

        {/* 5-Round Progress Stepper */}
        <div className="relative z-10 flex items-center justify-between gap-2 pt-0.5">
          <div
            className="flex items-center gap-1.5 flex-1"
            role="progressbar"
            aria-valuenow={answeredCount}
            aria-valuemin={0}
            aria-valuemax={ROUNDS_PER_GAME}
            aria-label={
              lang === 'pl'
                ? `Postęp: ${answeredCount} z ${ROUNDS_PER_GAME} rund`
                : `Progress: ${answeredCount} of ${ROUNDS_PER_GAME} rounds`
            }
          >
            {activePack.map((round, idx) => {
              const rec = answers[idx];
              const isCurrent = !isFinished && idx === currentRoundIndex;
              let pillClass =
                'bg-black/[0.06] dark:bg-white/[0.08] text-[#6E6E73] dark:text-[#8E8E93] border-transparent';

              if (rec?.isCorrect) {
                pillClass =
                  'bg-emerald-500/20 border-emerald-500/50 text-emerald-700 dark:text-emerald-300';
              } else if (rec && !rec.isCorrect) {
                pillClass =
                  'bg-rose-500/20 border-rose-500/50 text-rose-700 dark:text-rose-300';
              } else if (isCurrent) {
                pillClass =
                  'bg-[#FF375F]/15 border-[#FF375F]/60 text-[#D70039] dark:text-[#FF6482] ring-2 ring-[#FF375F]/20';
              }

              return (
                <div
                  key={`${mode}-${round.scenario.id}-${idx}`}
                  data-testid={`tactical-step-${idx + 1}`}
                  className={`flex-1 h-8 rounded-xl border flex items-center justify-center gap-1 font-mono-num text-xs font-extrabold transition-all ${pillClass}`}
                >
                  {rec ? (
                    rec.isCorrect ? (
                      <Check className="w-3.5 h-3.5" strokeWidth={2.8} aria-hidden="true" />
                    ) : (
                      <X className="w-3.5 h-3.5" strokeWidth={2.8} aria-hidden="true" />
                    )
                  ) : (
                    <span>{idx + 1}</span>
                  )}
                </div>
              );
            })}
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 h-8 rounded-xl bg-black/[0.045] dark:bg-white/[0.06] border border-black/[0.06] dark:border-white/[0.09] font-mono-num text-xs font-extrabold text-[#1D1D1F] dark:text-[#F5F5F7] shrink-0">
            <Trophy className="w-3.5 h-3.5 text-[#FFB340]" aria-hidden="true" />
            <span>
              {correctCount}/{ROUNDS_PER_GAME}
            </span>
          </div>
        </div>
      </section>

      {/* ACTIVE ROUND STAGE OR FINAL COACH IQ RESULTS */}
      {!isFinished ? (
        <div className="space-y-4">
          {/* Interactive Dark-Slate SVG Tactical Whiteboard */}
          <TacticalWhiteboard
            scenario={activeRound.scenario}
            roundNumber={currentRoundIndex + 1}
            totalRounds={ROUNDS_PER_GAME}
            lang={lang}
            isRevealed={isCurrentAnswered}
            wasCorrect={currentAnswer ? currentAnswer.isCorrect : null}
            liveElapsedMs={liveElapsedMs}
          />

          {/* Question + 4 Answer Cards (A, B, C, D) */}
          <section className="glass-card rounded-[24px] p-4 sm:p-5 space-y-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider text-[#6E6E73] dark:text-[#8E8E93]">
                <span>
                  {lang === 'pl'
                    ? `Pytanie taktyczne ${currentRoundIndex + 1} / ${ROUNDS_PER_GAME}`
                    : `Tactical Question ${currentRoundIndex + 1} / ${ROUNDS_PER_GAME}`}
                </span>
                <span className="hidden sm:inline font-medium normal-case tracking-normal opacity-80">
                  {lang === 'pl'
                    ? 'Skróty: A–D lub 1–4'
                    : 'Shortcuts: A–D or 1–4'}
                </span>
              </div>

              <h2
                data-testid="tactical-question-prompt"
                className="font-display font-bold text-base sm:text-lg leading-snug text-[#1D1D1F] dark:text-[#F5F5F7] [text-wrap:pretty]"
              >
                {lang === 'pl'
                  ? activeRound.scenario.promptPl
                  : activeRound.scenario.promptEn}
              </h2>
            </div>

            {/* 4 Clean Answer Cards (A, B, C, D) */}
            <div
              className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3"
              data-testid="tactical-options-grid"
            >
              {activeRound.options.map((opt, idx) => {
                const letter = OPTION_LETTERS[idx] ?? 'A';
                const isSelected = currentAnswer?.selectedOptionIndex === idx;
                const isCorrectOption = idx === activeRound.correctOptionIndex;

                let cardStyle =
                  'bg-white/80 hover:bg-white dark:bg-white/[0.045] dark:hover:bg-white/[0.085] border-black/[0.08] hover:border-[#0A84FF]/50 dark:border-white/[0.10] dark:hover:border-[#5AC8FA]/55 text-[#1D1D1F] dark:text-[#F5F5F7] cursor-pointer active:scale-[0.99]';
                let badgeStyle =
                  'bg-black/[0.06] dark:bg-white/[0.09] text-[#1D1D1F] dark:text-[#E5E5EA]';

                if (isCurrentAnswered) {
                  if (isCorrectOption) {
                    cardStyle =
                      'bg-emerald-500/14 dark:bg-emerald-500/18 border-emerald-500/70 text-emerald-950 dark:text-emerald-50 shadow-[0_10px_26px_-14px_rgba(16,185,129,0.7)]';
                    badgeStyle = 'bg-emerald-500 text-white';
                  } else if (isSelected) {
                    cardStyle =
                      'bg-rose-500/14 dark:bg-rose-500/18 border-rose-500/70 text-rose-950 dark:text-rose-50 shadow-[0_10px_26px_-14px_rgba(244,63,94,0.65)]';
                    badgeStyle = 'bg-rose-500 text-white';
                  } else {
                    cardStyle =
                      'bg-black/[0.02] dark:bg-white/[0.025] border-black/[0.05] dark:border-white/[0.06] text-[#6E6E73] dark:text-[#71717A] opacity-55';
                    badgeStyle =
                      'bg-black/[0.05] dark:bg-white/[0.06] text-[#86868B] dark:text-[#71717A]';
                  }
                }

                return (
                  <button
                    key={`${activeRound.scenario.id}-opt-${idx}`}
                    type="button"
                    disabled={isCurrentAnswered}
                    data-testid={`tactical-option-${letter}`}
                    aria-pressed={isSelected}
                    onClick={() => handleSelectOption(idx)}
                    className={`group text-left min-h-[58px] p-3.5 rounded-2xl border transition-all duration-200 flex items-start gap-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A84FF] ${cardStyle}`}
                  >
                    <span
                      className={`w-7 h-7 rounded-lg font-mono-num text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5 transition-colors ${badgeStyle}`}
                    >
                      {isCurrentAnswered && isCorrectOption ? (
                        <Check className="w-4 h-4" strokeWidth={2.8} aria-hidden="true" />
                      ) : isCurrentAnswered && isSelected && !isCorrectOption ? (
                        <X className="w-4 h-4" strokeWidth={2.8} aria-hidden="true" />
                      ) : (
                        letter
                      )}
                    </span>

                    <span className="text-xs sm:text-[13.5px] font-semibold leading-snug [text-wrap:pretty] flex-1">
                      {opt.text}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Instant Tactical Breakdown Card ("🧠 Wyjaśnienie trenera") */}
            <div aria-live="polite">
              {isCurrentAnswered && currentAnswer && (
                <motion.div
                  key={`explain-${activeRound.scenario.id}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.24, ease: 'easeOut' }}
                  data-testid="tactical-coach-explanation"
                  className={`rounded-2xl p-4 border space-y-3 ${
                    currentAnswer.isCorrect
                      ? 'bg-emerald-500/[0.09] dark:bg-emerald-500/[0.12] border-emerald-500/40'
                      : 'bg-rose-500/[0.08] dark:bg-rose-500/[0.11] border-rose-500/40'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display font-extrabold text-sm text-[#1D1D1F] dark:text-[#F5F5F7]">
                        {lang === 'pl'
                          ? '🧠 Wyjaśnienie trenera'
                          : '🧠 Coach’s Breakdown'}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold ${
                          currentAnswer.isCorrect
                            ? 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-200'
                            : 'bg-rose-500/20 text-rose-800 dark:text-rose-200'
                        }`}
                      >
                        {currentAnswer.isCorrect
                          ? lang === 'pl'
                            ? '✓ Trafna decyzja'
                            : '✓ Spot on'
                          : lang === 'pl'
                            ? '✕ Zobacz kluczowy detal'
                            : '✕ Key tactical detail'}
                      </span>
                    </div>

                    <span className="inline-flex items-center gap-1 font-mono-num text-[11px] font-bold text-[#6E6E73] dark:text-[#A1A1AA]">
                      <Zap className="w-3 h-3 text-amber-500" aria-hidden="true" />
                      <span>{formatSeconds(currentAnswer.elapsedMs)}</span>
                    </span>
                  </div>

                  <p className="text-xs font-bold text-[#0071E3] dark:text-[#5AC8FA]">
                    {lang === 'pl'
                      ? activeRound.scenario.titlePl
                      : activeRound.scenario.titleEn}
                  </p>

                  <p className="text-xs sm:text-[13.5px] leading-relaxed text-[#2C2C2E] dark:text-[#E5E5EA] [text-wrap:pretty]">
                    {lang === 'pl'
                      ? activeRound.scenario.explanationPl
                      : activeRound.scenario.explanationEn}
                  </p>

                  <div className="pt-1 flex justify-end">
                    <button
                      type="button"
                      data-testid="tactical-next-btn"
                      onClick={handleNextRound}
                      className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-xl bg-[#0A84FF] hover:bg-[#0071E3] text-white text-xs sm:text-sm font-bold shadow-[0_8px_20px_-8px_rgba(10,132,255,0.85)] transition-all active:scale-[0.97] cursor-pointer w-full sm:w-auto"
                    >
                      <span>
                        {currentRoundIndex + 1 < ROUNDS_PER_GAME
                          ? lang === 'pl'
                            ? 'Następna sytuacja →'
                            : 'Next scenario →'
                          : lang === 'pl'
                            ? 'Zobacz ocenę Tactical IQ →'
                            : 'See Tactical IQ Rating →'}
                      </span>
                    </button>
                  </div>
                </motion.div>
              )}
            </div>
          </section>
        </div>
      ) : (
        /* FINAL COACH IQ RATING & VIRAL SHARE SUMMARY */
        <motion.div
          initial={{ opacity: 0, y: 10, scale: 0.99 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.28, ease: 'easeOut' }}
          className="space-y-4"
          data-testid="tactical-results-screen"
        >
          <section className="glass-card rounded-[26px] p-5 sm:p-6 space-y-5 relative overflow-hidden border border-black/[0.07] dark:border-white/[0.10]">
            <div
              className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-emerald-500/15 blur-3xl"
              aria-hidden="true"
            />

            <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-2 min-w-0">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/[0.045] dark:bg-white/[0.07] text-[11px] font-bold uppercase tracking-wider text-[#6E6E73] dark:text-[#A1A1AA]">
                  <Brain className="w-3.5 h-3.5 text-[#FF375F]" aria-hidden="true" />
                  <span>
                    {lang === 'pl'
                      ? 'Raport Sztabu Trenerskiego'
                      : 'Coaching Staff Report'}
                  </span>
                </div>

                <div
                  data-testid="tactical-rank-badge"
                  className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border text-xs sm:text-sm font-extrabold ${coachRank.badgePillClass}`}
                >
                  <span>
                    {lang === 'pl' ? coachRank.badgePl : coachRank.badgeEn}
                  </span>
                </div>

                <p className="text-xs sm:text-sm text-[#515154] dark:text-[#A1A1AA] max-w-xl leading-relaxed [text-wrap:pretty]">
                  {lang === 'pl' ? coachRank.summaryPl : coachRank.summaryEn}
                </p>
              </div>

              {/* Big Tactical IQ Hero Pill */}
              <div
                data-testid="tactical-iq-score"
                className="rounded-3xl px-5 py-4 bg-[#0B1220] border border-slate-700/80 text-center shrink-0 min-w-[144px] shadow-[0_14px_34px_-16px_rgba(0,0,0,0.8)]"
              >
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
                  Tactical IQ
                </p>
                <p
                  className={`font-display font-black font-mono-num text-4xl sm:text-5xl leading-none mt-1 bg-gradient-to-r ${coachRank.accentClass} bg-clip-text text-transparent`}
                >
                  {iqRating}
                </p>
                <p className="font-mono-num text-[11px] font-semibold text-slate-400 mt-1.5">
                  {correctCount}/{ROUNDS_PER_GAME}{' '}
                  {lang === 'pl' ? 'trafnych' : 'correct'}
                </p>
              </div>
            </div>

            {/* IQ Scale Gauge (85 to 145 IQ) */}
            <div className="relative z-10 space-y-1.5">
              <div className="flex items-center justify-between font-mono-num text-[10px] font-bold text-[#6E6E73] dark:text-[#8E8E93]">
                <span>85 IQ</span>
                <span>110 IQ</span>
                <span>125 IQ</span>
                <span>145 IQ</span>
              </div>
              <div
                role="progressbar"
                aria-valuenow={iqRating}
                aria-valuemin={85}
                aria-valuemax={145}
                aria-label={`Tactical IQ: ${iqRating}`}
                className="h-2.5 w-full rounded-full bg-black/[0.07] dark:bg-white/[0.08] overflow-hidden"
              >
                <div
                  className={`h-full rounded-full bg-gradient-to-r ${coachRank.accentClass} transition-[width] duration-500 ease-out`}
                  style={{ width: `${Math.max(8, iqGaugePct)}%` }}
                />
              </div>
            </div>

            {/* Compact 3-Metric Strip */}
            <div className="relative z-10 grid grid-cols-3 gap-2">
              <div className="min-w-0 overflow-hidden rounded-2xl px-2.5 sm:px-3 py-2.5 bg-black/[0.035] dark:bg-white/[0.045] border border-black/[0.06] dark:border-white/[0.08]">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#6E6E73] dark:text-[#8E8E93] truncate">
                  {lang === 'pl' ? 'Skuteczność' : 'Accuracy'}
                </p>
                <p className="font-mono-num text-sm sm:text-base font-extrabold text-[#1D1D1F] dark:text-[#F5F5F7] mt-0.5">
                  {Math.round((correctCount / ROUNDS_PER_GAME) * 100)}%
                </p>
              </div>

              <div className="min-w-0 overflow-hidden rounded-2xl px-2.5 sm:px-3 py-2.5 bg-black/[0.035] dark:bg-white/[0.045] border border-black/[0.06] dark:border-white/[0.08]">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#6E6E73] dark:text-[#8E8E93] truncate">
                  {lang === 'pl' ? 'Śr. czas' : 'Avg time'}
                </p>
                <p className="font-mono-num text-sm sm:text-base font-extrabold text-[#1D1D1F] dark:text-[#F5F5F7] mt-0.5">
                  {formatSeconds(avgAnswerMs)}
                </p>
              </div>

              <div className="min-w-0 overflow-hidden rounded-2xl px-2 sm:px-3 py-2.5 bg-black/[0.035] dark:bg-white/[0.045] border border-black/[0.06] dark:border-white/[0.08]">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[#6E6E73] dark:text-[#8E8E93] truncate">
                  {lang === 'pl' ? 'Bilans' : 'Board'}
                </p>
                <p className="text-[11px] sm:text-base tracking-tight sm:tracking-wider mt-0.5 select-all truncate">
                  {emojiStrip}
                </p>
              </div>
            </div>

            {/* Viral 1-Click Share + Play Again Buttons */}
            <div className="relative z-10 flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                data-testid="tactical-share-btn"
                onClick={() => void handleShare()}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs sm:text-sm font-bold shadow-[0_8px_20px_-8px_rgba(16,185,129,0.85)] transition-all active:scale-[0.97] cursor-pointer"
              >
                <Share2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{lang === 'pl' ? 'Udostępnij wynik' : 'Share result'}</span>
              </button>

              <button
                type="button"
                data-testid="tactical-play-unlimited-btn"
                onClick={handleStartNewUnlimitedPack}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl bg-black/[0.055] hover:bg-black/[0.095] dark:bg-white/[0.08] dark:hover:bg-white/[0.14] border border-black/[0.07] dark:border-white/[0.10] text-[#1D1D1F] dark:text-[#F5F5F7] text-xs sm:text-sm font-semibold transition-all active:scale-[0.97] cursor-pointer"
              >
                <RotateCcw className="w-4 h-4 shrink-0 text-[#0A84FF]" aria-hidden="true" />
                <span>
                  {mode === 'daily'
                    ? lang === 'pl'
                      ? 'Zagraj 5 nowych sytuacji (Bez limitu)'
                      : 'Play 5 new scenarios (Unlimited)'
                    : lang === 'pl'
                      ? 'Kolejne 5 sytuacji'
                      : 'Next 5 scenarios'}
                </span>
              </button>

              {onBack && (
                <button
                  type="button"
                  onClick={onBack}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-xl text-xs font-semibold text-[#6E6E73] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white transition-colors cursor-pointer"
                >
                  <span>{lang === 'pl' ? 'Powrót do hubu' : 'Back to hub'}</span>
                </button>
              )}
            </div>
          </section>

          {/* Optional Selected Round Board Replay Preview */}
          {reviewedRound && reviewedAnswer && reviewRoundIndex !== null && (
            <div className="space-y-3" data-testid="tactical-review-board">
              <TacticalWhiteboard
                scenario={reviewedRound.scenario}
                roundNumber={reviewRoundIndex + 1}
                totalRounds={ROUNDS_PER_GAME}
                lang={lang}
                isRevealed
                wasCorrect={reviewedAnswer.isCorrect}
                liveElapsedMs={reviewedAnswer.elapsedMs}
              />
              <div className="glass-card rounded-2xl p-4 space-y-1.5">
                <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                  {lang === 'pl' ? 'Poprawna odpowiedź: ' : 'Correct answer: '}
                  {reviewedRound.options[reviewedRound.correctOptionIndex]?.text}
                </p>
                <p className="text-xs sm:text-[13px] text-[#515154] dark:text-[#D1D1D6] leading-relaxed">
                  {lang === 'pl'
                    ? reviewedRound.scenario.explanationPl
                    : reviewedRound.scenario.explanationEn}
                </p>
              </div>
            </div>
          )}

          {/* 5-Round Tactical Recap Breakdown */}
          <section className="glass-card rounded-[24px] p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display font-bold text-sm sm:text-base text-[#1D1D1F] dark:text-[#F5F5F7] flex items-center gap-2">
                <Award className="w-4 h-4 text-[#FFB340]" aria-hidden="true" />
                <span>
                  {lang === 'pl'
                    ? 'Przegląd 5 sytuacji taktycznych'
                    : '5-Round Tactical Breakdown'}
                </span>
              </h3>
              <span className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93] inline-flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-[#0A84FF]" aria-hidden="true" />
                <span>
                  {lang === 'pl' ? 'Kliknij, aby zobaczyć tablicę' : 'Tap to inspect board'}
                </span>
              </span>
            </div>

            <div className="space-y-2">
              {activePack.map((round, idx) => {
                const ans = answers[idx];
                const isOpen = reviewRoundIndex === idx;
                return (
                  <button
                    key={`recap-${round.scenario.id}-${idx}`}
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => {
                      triggerHaptic(8);
                      setReviewRoundIndex((prev) => (prev === idx ? null : idx));
                    }}
                    className={`w-full text-left rounded-2xl p-3 border transition-all flex items-center justify-between gap-3 cursor-pointer ${
                      isOpen
                        ? 'bg-[#0A84FF]/10 border-[#0A84FF]/45'
                        : 'bg-black/[0.025] hover:bg-black/[0.05] dark:bg-white/[0.035] dark:hover:bg-white/[0.065] border-black/[0.06] dark:border-white/[0.08]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                          ans?.isCorrect
                            ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                            : 'bg-rose-500/20 text-rose-700 dark:text-rose-300'
                        }`}
                      >
                        {ans?.isCorrect ? (
                          <Check className="w-4 h-4" strokeWidth={2.8} aria-hidden="true" />
                        ) : (
                          <X className="w-4 h-4" strokeWidth={2.8} aria-hidden="true" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs sm:text-[13px] font-bold text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                          {idx + 1}.{' '}
                          {lang === 'pl'
                            ? round.scenario.titlePl
                            : round.scenario.titleEn}
                        </p>
                        <p className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93] truncate">
                          {round.options[round.correctOptionIndex]?.text}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {ans && (
                        <span className="font-mono-num text-[11px] font-semibold text-[#6E6E73] dark:text-[#A1A1AA]">
                          {formatSeconds(ans.elapsedMs)}
                        </span>
                      )}
                      <Eye
                        className={`w-4 h-4 transition-colors ${
                          isOpen
                            ? 'text-[#0A84FF]'
                            : 'text-[#86868B] dark:text-[#636366]'
                        }`}
                        aria-hidden="true"
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </motion.div>
      )}
    </div>
  );
});

export default TacticalIQGame;
