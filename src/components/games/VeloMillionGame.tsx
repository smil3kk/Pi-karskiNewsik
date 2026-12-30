import {
  memo,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Flame,
  HelpCircle,
  Play,
  RotateCcw,
  SkipForward,
  Sparkles,
  Timer,
  Trophy,
} from 'lucide-react';
import type { Language } from '../../types/portal';
import {
  GAMES_PLAYERS_BY_ID,
  type GamePlayer,
} from '../../data/gamesPlayers';
import {
  getDailySeed,
  getEffectiveCurrentStreak,
  readGameDifficulty,
  readGamesStats,
  recordGameCompletion,
  shareGameResult,
  writeGameDifficulty,
  type GameDifficulty,
} from '../../utils/gamesEngine';
import { safeGetJson, safeSetJson } from '../../utils/safeStorage';
import { triggerHaptic } from '../../utils/haptics';
import {
  ClubBadge,
  ConfettiBurst,
  NationBadge,
  PlayerAvatar,
  PlayerSearchInput,
  ShareResultBar,
} from './ui';
import {
  buildVeloMillionShareText,
  evaluateVeloMillionPick,
  generateVeloMillionPrompts,
  getMarketValueRankTitle,
  getSampleAnswersForPrompt,
  getVeloMillionDayNumber,
  getVeloMillionRoundSeconds,
  VELOMILLION_MAX_MARKET_VALUE,
  VELOMILLION_ROUNDS_COUNT,
  VELOMILLION_TIER_BY_ID,
  VELOMILLION_TIERS,
  type VeloMillionPickEvaluation,
  type VeloMillionPrompt,
  type VeloMillionRoundOutcome,
  type VeloMillionTierMeta,
} from './veloMillionEngine';

export interface VeloMillionGameProps {
  lang: Language;
  todayKey: string;
  difficulty?: GameDifficulty;
  onDifficultyChange?: (next: GameDifficulty) => void;
  onNotify?: (text: string, tone?: 'sapphire' | 'gold') => void;
  onStatsUpdated?: () => void;
  onBack?: () => void;
}

type VeloMillionMode = 'daily' | 'unlimited';
type VeloMillionPhase = 'start' | 'playing' | 'launch' | 'summary';

interface PersistedDailyVeloMillion {
  dateKey: string;
  difficulty: GameDifficulty;
  outcomes: VeloMillionRoundOutcome[];
  totalMillions: number;
}

interface LaunchSnapshot {
  status: 'hit' | 'miss' | 'timeout' | 'skipped';
  player?: GamePlayer;
  evaluation?: VeloMillionPickEvaluation;
  valueMillions: number;
  tier?: VeloMillionTierMeta;
  prompt: VeloMillionPrompt;
  samples: { player: GamePlayer; tier: VeloMillionTierMeta }[];
}

const DAILY_STORAGE_PREFIX = 'vg_games_velomillion_daily_v1';

function getDailyStorageKey(difficulty: GameDifficulty): string {
  return `${DAILY_STORAGE_PREFIX}_${difficulty}`;
}

function readPersistedDaily(
  todayKey: string,
  difficulty: GameDifficulty
): PersistedDailyVeloMillion | null {
  const raw = safeGetJson<Partial<PersistedDailyVeloMillion> | null>(
    getDailyStorageKey(difficulty),
    null
  );
  if (
    !raw ||
    raw.dateKey !== todayKey ||
    !Array.isArray(raw.outcomes) ||
    raw.outcomes.length !== VELOMILLION_ROUNDS_COUNT
  ) {
    return null;
  }
  return {
    dateKey: todayKey,
    difficulty,
    outcomes: raw.outcomes,
    totalMillions:
      typeof raw.totalMillions === 'number' && Number.isFinite(raw.totalMillions)
        ? Math.max(0, Math.round(raw.totalMillions))
        : raw.outcomes.reduce((acc, o) => acc + (o.valueMillions || 0), 0),
  };
}

/**
 * Animated count-up hook for arcade €m HUD pills (respects prefers-reduced-motion).
 */
function useCountUpNumber(target: number, durationMs = 780): number {
  const prefersReduced = useReducedMotion();
  const [displayed, setDisplayed] = useState<number>(target);
  const currentRef = useRef<number>(target);

  useEffect(() => {
    const startVal = currentRef.current;
    if (prefersReduced || startVal === target) {
      currentRef.current = target;
      setDisplayed(target);
      return;
    }

    let rafId = 0;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      // Cubic ease-out
      const eased = 1 - Math.pow(1 - t, 3);
      const next = Math.round(startVal + (target - startVal) * eased);
      currentRef.current = next;
      setDisplayed(next);
      if (t < 1) {
        rafId = window.requestAnimationFrame(step);
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [target, durationMs, prefersReduced]);

  return displayed;
}

// ---------------- Layered Arcade Stadium & Rocket-Sky SVG Stage ----------------

interface StadiumStageBackdropProps {
  /** 0 = ground level on pitch; up to 0.94 = deep cosmos for €30m Kosmos kick */
  altitudePct: number;
  /** Active launch snapshot when a kick is flying */
  launch: LaunchSnapshot | null;
  launchKey: number;
  reducedMotion: boolean;
}

const STAR_COORDS: readonly [number, number, number][] = [
  [54, -390, 1.8],
  [128, -330, 1.2],
  [210, -410, 2.2],
  [292, -355, 1.4],
  [378, -420, 2.0],
  [460, -340, 1.3],
  [544, -405, 2.4],
  [635, -365, 1.5],
  [724, -415, 1.9],
  [92, -250, 1.4],
  [185, -210, 1.8],
  [310, -270, 1.2],
  [420, -225, 2.0],
  [515, -260, 1.5],
  [612, -215, 1.7],
  [708, -280, 1.3],
  [78, -125, 1.2],
  [245, -145, 1.5],
  [470, -130, 1.4],
  [665, -140, 1.6],
  [140, 32, 1.1],
  [390, 24, 1.3],
  [620, 38, 1.2],
];

const ALTITUDE_MARKERS: readonly { label: string; y: number; color: string }[] = [
  { label: '€3m', y: 292, color: '#CBD5E1' },
  { label: '€6m', y: 215, color: '#FDE047' },
  { label: '€10m', y: 120, color: '#4ADE80' },
  { label: '€15m', y: 15, color: '#34D399' },
  { label: '€20m', y: -105, color: '#38BDF8' },
  { label: '€30m KOSMOS', y: -235, color: '#D8B4FE' },
];

const StadiumStageBackdrop = memo(function StadiumStageBackdrop({
  altitudePct,
  launch,
  launchKey,
  reducedMotion,
}: StadiumStageBackdropProps) {
  const uid = useId().replace(/:/g, '');
  const skyGradId = `vm-sky-${uid}`;
  const pitchGradId = `vm-pitch-${uid}`;
  const beamGradId = `vm-beam-${uid}`;
  const trailGradId = `vm-trail-${uid}`;
  const cosmosGlowId = `vm-cosmos-${uid}`;

  // Camera pans UPWARD into the sky by translating the world layer downward
  const cameraPanY = Math.round(altitudePct * 335);

  // Football arc coordinates in world space (origin: penalty spot at x=165, y=442)
  const isHit = launch?.status === 'hit' && Boolean(launch.tier);
  const isMiss =
    launch !== null &&
    (launch.status === 'miss' ||
      launch.status === 'timeout' ||
      launch.status === 'skipped');

  const tierColor = launch?.tier?.accentHex ?? '#38BDF8';
  // Target apex in world-space Y: ranges from y=285 (€3m) all the way up to y=-235 (€30m Kosmos!)
  const peakY = isHit ? Math.round(365 - altitudePct * 645) : 340;
  const endX = isHit ? Math.round(470 + altitudePct * 165) : 645;
  const endY = isHit ? peakY : 352;
  const ctrlX = isHit ? Math.round(255 + altitudePct * 105) : 415;
  const ctrlY = isHit ? peakY - 40 : 270;

  const arcPath = `M 165 442 Q ${ctrlX} ${ctrlY} ${endX} ${endY}`;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
    >
      <svg
        viewBox="0 0 800 540"
        preserveAspectRatio="xMidYMax slice"
        className="w-full h-full block"
      >
        <defs>
          {/* Tall continuous sky gradient from outer cosmos (-460) down to stadium horizon (395) */}
          <linearGradient
            id={skyGradId}
            x1="0"
            y1="-460"
            x2="0"
            y2="410"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#09031C" />
            <stop offset="24%" stopColor="#1B0B42" />
            <stop offset="46%" stopColor="#0F1F4D" />
            <stop offset="70%" stopColor="#0C356A" />
            <stop offset="88%" stopColor="#125B9A" />
            <stop offset="100%" stopColor="#2687C8" />
          </linearGradient>

          <radialGradient id={cosmosGlowId} cx="50%" cy="18%" r="48%">
            <stop offset="0%" stopColor="#C084FC" stopOpacity="0.45" />
            <stop offset="55%" stopColor="#38BDF8" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#09031C" stopOpacity="0" />
          </radialGradient>

          <linearGradient id={pitchGradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#15803D" />
            <stop offset="55%" stopColor="#16A34A" />
            <stop offset="100%" stopColor="#14532D" />
          </linearGradient>

          <linearGradient id={beamGradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FEF08A" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#FEF08A" stopOpacity="0" />
          </linearGradient>

          <linearGradient
            id={trailGradId}
            x1="165"
            y1="442"
            x2={endX}
            y2={endY}
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.25" />
            <stop offset="55%" stopColor={isMiss ? '#FB7185' : tierColor} stopOpacity="0.85" />
            <stop offset="100%" stopColor={isMiss ? '#F43F5E' : '#FFFFFF'} stopOpacity="1" />
          </linearGradient>
        </defs>

        {/* World camera layer — translates smoothly downward as ball climbs into the sky */}
        <motion.g
          animate={{ y: cameraPanY }}
          transition={
            reducedMotion
              ? { duration: 0 }
              : { duration: 1.15, ease: [0.22, 1, 0.36, 1] }
          }
        >
          {/* Sky & Cosmos Backdrop */}
          <rect x="-20" y="-480" width="840" height="900" fill={`url(#${skyGradId})`} />
          <ellipse cx="420" cy="-235" rx="340" ry="155" fill={`url(#${cosmosGlowId})`} />

          {/* Upper-sky Stars */}
          {STAR_COORDS.map(([sx, sy, sr], idx) => (
            <circle
              key={`st-${idx}`}
              cx={sx}
              cy={sy}
              r={sr}
              fill={idx % 4 === 0 ? '#E9D5FF' : idx % 3 === 0 ? '#BAE6FD' : '#FFFFFF'}
              fillOpacity={sy < -150 ? 0.85 : 0.45}
            />
          ))}

          {/* Soft Atmospheric Clouds */}
          <g fill="#E0F2FE" fillOpacity="0.13">
            <ellipse cx="145" cy="110" rx="74" ry="18" />
            <ellipse cx="185" cy="102" rx="48" ry="15" />
            <ellipse cx="615" cy="76" rx="86" ry="20" />
            <ellipse cx="575" cy="68" rx="46" ry="14" />
            <ellipse cx="370" cy="-35" rx="92" ry="16" fillOpacity="0.09" />
          </g>

          {/* Subtle Altitude €m Horizon Lines (visible as camera rockets skyward) */}
          {ALTITUDE_MARKERS.map((m) => (
            <g key={m.label} opacity={altitudePct > 0.05 ? 0.55 : 0.14}>
              <line
                x1="28"
                y1={m.y}
                x2="772"
                y2={m.y}
                stroke={m.color}
                strokeWidth="1"
                strokeDasharray="5 7"
                strokeOpacity="0.45"
              />
              <text
                x="764"
                y={m.y - 6}
                textAnchor="end"
                fill={m.color}
                fontSize="11"
                fontWeight="800"
                letterSpacing="0.05em"
              >
                {m.label}
              </text>
            </g>
          ))}

          {/* Distant Mountains Silhouette */}
          <path
            d="M -10 375 L 95 305 L 185 342 L 300 282 L 415 338 L 540 278 L 655 330 L 755 294 L 810 335 L 810 400 L -10 400 Z"
            fill="#0A2347"
            fillOpacity="0.82"
          />
          <path
            d="M -10 385 L 145 332 L 265 365 L 385 318 L 515 362 L 660 322 L 810 368 L 810 405 L -10 405 Z"
            fill="#071936"
            fillOpacity="0.9"
          />

          {/* Distant Stadium Stands & Floodlights */}
          <g>
            {/* Left & Right Floodlight Towers */}
            <line x1="122" y1="246" x2="132" y2="365" stroke="#475569" strokeWidth="4" />
            <rect x="104" y="236" width="36" height="14" rx="3" fill="#1E293B" stroke="#94A3B8" strokeWidth="1.2" />
            <circle cx="114" cy="243" r="3.2" fill="#FEF08A" />
            <circle cx="122" cy="243" r="3.2" fill="#FFFFFF" />
            <circle cx="130" cy="243" r="3.2" fill="#FEF08A" />
            <polygon points="108,250 136,250 265,415 35,415" fill={`url(#${beamGradId})`} />

            <line x1="678" y1="246" x2="668" y2="365" stroke="#475569" strokeWidth="4" />
            <rect x="660" y="236" width="36" height="14" rx="3" fill="#1E293B" stroke="#94A3B8" strokeWidth="1.2" />
            <circle cx="670" cy="243" r="3.2" fill="#FEF08A" />
            <circle cx="678" cy="243" r="3.2" fill="#FFFFFF" />
            <circle cx="686" cy="243" r="3.2" fill="#FEF08A" />
            <polygon points="664,250 692,250 770,415 535,415" fill={`url(#${beamGradId})`} />

            {/* Curved Stadium Bowl Canopy */}
            <path
              d="M 118 366 Q 400 318 682 366 L 704 396 L 96 396 Z"
              fill="#0F172A"
              stroke="#38BDF8"
              strokeOpacity="0.28"
              strokeWidth="1.5"
            />
            {/* Glowing LED Perimeter Advertising Ribbon */}
            <rect
              x="96"
              y="386"
              width="608"
              height="9"
              rx="2"
              fill="#0EA5E9"
              fillOpacity="0.38"
            />
            <rect x="195" y="388" width="90" height="5" rx="2" fill="#FBBF24" fillOpacity="0.65" />
            <rect x="355" y="388" width="110" height="5" rx="2" fill="#38BDF8" fillOpacity="0.8" />
            <rect x="525" y="388" width="85" height="5" rx="2" fill="#34D399" fillOpacity="0.7" />
          </g>

          {/* Striped Lush Green Pitch */}
          <rect x="-10" y="394" width="820" height="165" fill={`url(#${pitchGradId})`} />
          {/* Perspective Alternating Mown Stripes */}
          {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
            const topX = i * 104 - 16;
            const botX = i * 118 - 55;
            return (
              <polygon
                key={`stripe-${i}`}
                points={`${topX},394 ${topX + 52},394 ${botX + 60},555 ${botX},555`}
                fill="#22C55E"
                fillOpacity={i % 2 === 0 ? '0.24' : '0.06'}
              />
            );
          })}

          {/* Crisp White Pitch Lines & Penalty Spot */}
          <line x1="0" y1="398" x2="800" y2="398" stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="2" />
          <path
            d="M 540 398 L 505 496 L 800 496"
            fill="none"
            stroke="#FFFFFF"
            strokeOpacity="0.45"
            strokeWidth="2"
          />
          {/* Penalty Spot on Left (Ball Launch Origin) */}
          <ellipse cx="165" cy="446" rx="14" ry="4.5" fill="#FFFFFF" fillOpacity="0.78" />

          {/* White Goal Post + Net on Right */}
          <g transform="translate(650, 312)">
            {/* Back net mesh */}
            <path
              d="M 6 6 L 96 6 L 118 22 L 118 118 L 96 102 L 6 102 Z"
              fill="#FFFFFF"
              fillOpacity="0.09"
              stroke="#E2E8F0"
              strokeOpacity="0.32"
              strokeWidth="1"
            />
            {[20, 38, 56, 74, 92].map((nx) => (
              <line
                key={`nv-${nx}`}
                x1={nx}
                y1="6"
                x2={nx + 12}
                y2="112"
                stroke="#FFFFFF"
                strokeOpacity="0.22"
                strokeWidth="0.9"
              />
            ))}
            {[24, 44, 64, 84].map((ny) => (
              <line
                key={`nh-${ny}`}
                x1="6"
                y1={ny}
                x2="116"
                y2={ny + 10}
                stroke="#FFFFFF"
                strokeOpacity="0.22"
                strokeWidth="0.9"
              />
            ))}
            {/* Crisp White Crossbar & Goal Posts */}
            <path
              d="M 6 104 L 6 6 L 100 6 L 100 104"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="5.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>

          {/* Static Ball on Penalty Spot (before kick) */}
          {!launch && (
            <g transform="translate(165, 434)">
              <ellipse cx="0" cy="13" rx="13" ry="4" fill="#052E16" fillOpacity="0.55" />
              <circle cx="0" cy="0" r="12" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.8" />
              <polygon points="0,-5 4.8,-1.5 3,4.2 -3,4.2 -4.8,-1.5" fill="#0F172A" />
            </g>
          )}

          {/* Animated Football Launch Arc + Glowing Trail */}
          {launch && (
            <g key={`launch-${launchKey}`}>
              {/* Glowing Arc Ribbon */}
              <motion.path
                d={arcPath}
                fill="none"
                stroke={`url(#${trailGradId})`}
                strokeWidth={isHit ? 6.5 : 4}
                strokeLinecap="round"
                strokeDasharray={isMiss ? '8 8' : undefined}
                initial={reducedMotion ? { pathLength: 1, opacity: 0.9 } : { pathLength: 0, opacity: 0.95 }}
                animate={{ pathLength: 1, opacity: isMiss ? 0.65 : 0.92 }}
                transition={
                  reducedMotion
                    ? { duration: 0 }
                    : { duration: 0.95, ease: [0.16, 1, 0.3, 1] }
                }
              />

              {/* Rocket Impact Aura at Apex */}
              {isHit && (
                <motion.circle
                  cx={endX}
                  cy={endY}
                  r={38 + altitudePct * 26}
                  fill={tierColor}
                  fillOpacity="0.24"
                  initial={reducedMotion ? { scale: 1, opacity: 0.45 } : { scale: 0.2, opacity: 0 }}
                  animate={{ scale: 1, opacity: 0.55 }}
                  transition={
                    reducedMotion ? { duration: 0 } : { delay: 0.55, duration: 0.5, ease: 'easeOut' }
                  }
                />
              )}

              {/* Launched Football Flying to Apex */}
              <motion.g
                initial={
                  reducedMotion
                    ? { x: endX, y: endY, scale: isHit ? 1.15 : 0.95 }
                    : { x: 165, y: 434, scale: 1, rotate: 0 }
                }
                animate={
                  isHit
                    ? {
                        x: [165, ctrlX, endX],
                        y: [434, ctrlY + 25, endY],
                        scale: [1, 1.35, 1.18],
                        rotate: reducedMotion ? 0 : [0, 260, 540],
                      }
                    : {
                        x: [165, ctrlX, endX, endX - 28],
                        y: [434, ctrlY + 40, endY, endY + 52],
                        scale: [1, 1.08, 0.95, 0.85],
                        rotate: reducedMotion ? 0 : [0, 180, 320, 420],
                      }
                }
                transition={
                  reducedMotion
                    ? { duration: 0 }
                    : { duration: 1.05, ease: [0.22, 1, 0.36, 1] }
                }
              >
                <circle
                  cx="0"
                  cy="0"
                  r="16"
                  fill={isMiss ? '#FB7185' : tierColor}
                  fillOpacity="0.32"
                />
                <circle
                  cx="0"
                  cy="0"
                  r="12.5"
                  fill="#FFFFFF"
                  stroke="#0F172A"
                  strokeWidth="1.8"
                />
                <polygon points="0,-5.5 5.2,-1.6 3.2,4.5 -3.2,4.5 -5.2,-1.6" fill="#0F172A" />
                <line x1="0" y1="-5.5" x2="0" y2="-11.5" stroke="#0F172A" strokeWidth="1.2" />
                <line x1="5.2" y1="-1.6" x2="10.8" y2="-4" stroke="#0F172A" strokeWidth="1.2" />
                <line x1="-5.2" y1="-1.6" x2="-10.8" y2="-4" stroke="#0F172A" strokeWidth="1.2" />
              </motion.g>
            </g>
          )}
        </motion.g>
      </svg>

      {/* Subtle readability vignette at top & bottom */}
      <div className="absolute inset-0 bg-gradient-to-b from-slate-950/60 via-slate-950/15 to-slate-950/55" />
    </div>
  );
});

// ---------------- Main VeloMillion Arcade Component ----------------

export const VeloMillionGame = memo(function VeloMillionGame({
  lang,
  todayKey,
  difficulty: difficultyProp,
  onDifficultyChange,
  onNotify,
  onStatsUpdated,
}: VeloMillionGameProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const difficulty: GameDifficulty = difficultyProp ?? readGameDifficulty();
  const roundSeconds = getVeloMillionRoundSeconds(difficulty);
  const dayNumber = useMemo(() => getVeloMillionDayNumber(todayKey), [todayKey]);

  const [mode, setMode] = useState<VeloMillionMode>('daily');
  const [unlimitedSeed, setUnlimitedSeed] = useState<number>(1);
  const [phase, setPhase] = useState<VeloMillionPhase>('start');
  const [showHowToPlay, setShowHowToPlay] = useState<boolean>(false);

  const [roundIndex, setRoundIndex] = useState<number>(0);
  const [timeLeft, setTimeLeft] = useState<number>(roundSeconds);
  const [outcomes, setOutcomes] = useState<VeloMillionRoundOutcome[]>([]);
  const [currentShotValue, setCurrentShotValue] = useState<number>(0);
  const [totalMarketValue, setTotalMarketValue] = useState<number>(0);
  const [launchSnapshot, setLaunchSnapshot] = useState<LaunchSnapshot | null>(null);
  const [launchSeq, setLaunchSeq] = useState<number>(0);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [canAdvance, setCanAdvance] = useState<boolean>(false);

  const [bestScore, setBestScore] = useState<number>(
    () => readGamesStats().perGame.velomillion.bestScore
  );
  const [currentStreak, setCurrentStreak] = useState<number>(() =>
    getEffectiveCurrentStreak(readGamesStats(), todayKey)
  );
  const [savedDaily, setSavedDaily] = useState<PersistedDailyVeloMillion | null>(() =>
    readPersistedDaily(todayKey, difficulty)
  );

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const advanceUnlockTimerRef = useRef<number | null>(null);
  const roundLockedRef = useRef<boolean>(false);

  const activeSeed = useMemo(
    () =>
      mode === 'daily'
        ? getDailySeed('velomillion', todayKey)
        : `velogoal:velomillion:unlimited:${todayKey}:${unlimitedSeed}`,
    [mode, todayKey, unlimitedSeed]
  );

  const prompts = useMemo<VeloMillionPrompt[]>(
    () => generateVeloMillionPrompts(activeSeed, difficulty),
    [activeSeed, difficulty]
  );

  const activePrompt = prompts[roundIndex] ?? prompts[0];

  const usedPlayerIds = useMemo(() => {
    const set = new Set<string>();
    for (const o of outcomes) {
      if (o.playerId) set.add(o.playerId);
    }
    return set;
  }, [outcomes]);

  const animatedShotValue = useCountUpNumber(currentShotValue, 680);
  const animatedTotalValue = useCountUpNumber(totalMarketValue, 820);

  // Sync saved daily state when difficulty or date changes
  useEffect(() => {
    setSavedDaily(readPersistedDaily(todayKey, difficulty));
  }, [todayKey, difficulty]);

  // Reset cleanly if difficulty changes while mounted
  const prevDiffRef = useRef(difficulty);
  useEffect(() => {
    if (prevDiffRef.current !== difficulty) {
      prevDiffRef.current = difficulty;
      roundLockedRef.current = false;
      setPhase('start');
      setRoundIndex(0);
      setTimeLeft(getVeloMillionRoundSeconds(difficulty));
      setOutcomes([]);
      setCurrentShotValue(0);
      setTotalMarketValue(0);
      setLaunchSnapshot(null);
      setSearchQuery('');
      setCanAdvance(false);
    }
  }, [difficulty]);

  useEffect(() => {
    return () => {
      if (advanceUnlockTimerRef.current !== null) {
        window.clearTimeout(advanceUnlockTimerRef.current);
      }
    };
  }, []);

  const unlockAdvanceSoon = useCallback(() => {
    if (advanceUnlockTimerRef.current !== null) {
      window.clearTimeout(advanceUnlockTimerRef.current);
    }
    setCanAdvance(false);
    advanceUnlockTimerRef.current = window.setTimeout(() => {
      setCanAdvance(true);
      advanceUnlockTimerRef.current = null;
    }, 360);
  }, []);

  const finalizeGame = useCallback(
    (finalOutcomes: VeloMillionRoundOutcome[], finalTotal: number, activeMode: VeloMillionMode) => {
      setPhase('summary');
      setLaunchSnapshot(null);
      setCurrentShotValue(0);
      triggerHaptic(18);

      const hitsCount = finalOutcomes.filter((o) => o.status === 'hit').length;
      const updated = recordGameCompletion('velomillion', {
        won: hitsCount > 0,
        score: finalTotal,
        maxScore: VELOMILLION_MAX_MARKET_VALUE,
        attempts: finalOutcomes.length,
      });
      setBestScore(updated.perGame.velomillion.bestScore);
      setCurrentStreak(getEffectiveCurrentStreak(updated, todayKey));
      onStatsUpdated?.();

      if (activeMode === 'daily') {
        const record: PersistedDailyVeloMillion = {
          dateKey: todayKey,
          difficulty,
          outcomes: finalOutcomes,
          totalMillions: finalTotal,
        };
        safeSetJson(getDailyStorageKey(difficulty), record);
        setSavedDaily(record);
      }
    },
    [difficulty, onStatsUpdated, todayKey]
  );

  const commitRoundOutcome = useCallback(
    (
      status: 'hit' | 'miss' | 'timeout' | 'skipped',
      player?: GamePlayer,
      evaluation?: VeloMillionPickEvaluation
    ) => {
      if (roundLockedRef.current || !activePrompt) return;
      roundLockedRef.current = true;

      const valueMillions = status === 'hit' && evaluation?.valid ? evaluation.valueMillions : 0;
      const tier = status === 'hit' ? evaluation?.tier : undefined;

      const outcome: VeloMillionRoundOutcome = {
        roundIndex,
        promptId: activePrompt.id,
        promptTitlePl: activePrompt.titlePl,
        promptTitleEn: activePrompt.titleEn,
        status,
        playerId: player?.id,
        playerName: player?.name,
        tierId: tier?.id,
        valueMillions,
        secondsRemaining: Math.max(0, Math.ceil(timeLeft)),
      };

      const nextOutcomes = [...outcomes, outcome];
      const nextTotal = totalMarketValue + valueMillions;

      setOutcomes(nextOutcomes);
      setCurrentShotValue(valueMillions);
      setTotalMarketValue(nextTotal);
      setSearchQuery('');

      const excludeIds = new Set(usedPlayerIds);
      if (player) excludeIds.add(player.id);
      const samples = getSampleAnswersForPrompt(activePrompt, excludeIds);

      setLaunchSnapshot({
        status,
        player,
        evaluation,
        valueMillions,
        tier,
        prompt: activePrompt,
        samples,
      });
      setLaunchSeq((n) => n + 1);
      setPhase('launch');
      unlockAdvanceSoon();
      triggerHaptic(status === 'hit' ? 16 : 8);
    },
    [
      activePrompt,
      outcomes,
      roundIndex,
      timeLeft,
      totalMarketValue,
      unlockAdvanceSoon,
      usedPlayerIds,
    ]
  );

  // Live 100ms precision countdown timer during active round
  useEffect(() => {
    if (phase !== 'playing') return;
    const endTs = Date.now() + timeLeft * 1000;
    const id = window.setInterval(() => {
      const remaining = Math.max(0, (endTs - Date.now()) / 1000);
      setTimeLeft(remaining);
      if (remaining <= 0) {
        window.clearInterval(id);
        commitRoundOutcome('timeout');
      }
    }, 100);

    return () => window.clearInterval(id);
    // Intentionally reset interval only when entering 'playing' for a new round
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, roundIndex, activeSeed, difficulty]);

  // Focus search input cleanly when a new round starts
  useEffect(() => {
    if (phase !== 'playing') return;
    const id = window.setTimeout(() => {
      searchInputRef.current?.focus({ preventScroll: true });
    }, 80);
    return () => window.clearTimeout(id);
  }, [phase, roundIndex]);

  const handleStartGame = useCallback(
    (nextMode: VeloMillionMode = 'daily') => {
      triggerHaptic(12);
      roundLockedRef.current = false;
      setMode(nextMode);
      if (nextMode === 'unlimited') {
        setUnlimitedSeed((n) => n + 1);
      }
      setRoundIndex(0);
      setTimeLeft(roundSeconds);
      setOutcomes([]);
      setCurrentShotValue(0);
      setTotalMarketValue(0);
      setLaunchSnapshot(null);
      setSearchQuery('');
      setCanAdvance(false);
      setPhase('playing');
    },
    [roundSeconds]
  );

  const handleViewSavedDaily = useCallback(() => {
    if (!savedDaily) return;
    triggerHaptic(8);
    setMode('daily');
    setOutcomes(savedDaily.outcomes);
    setTotalMarketValue(savedDaily.totalMillions);
    setCurrentShotValue(0);
    setLaunchSnapshot(null);
    setPhase('summary');
  }, [savedDaily]);

  const handleSelectPlayer = useCallback(
    (player: GamePlayer) => {
      if (phase !== 'playing' || !activePrompt || roundLockedRef.current) return;
      if (usedPlayerIds.has(player.id)) {
        onNotify?.(
          lang === 'pl'
            ? `${player.name} został już użyty w tej grze!`
            : `${player.name} was already used in this game!`,
          'gold'
        );
        return;
      }
      const evaluation = evaluateVeloMillionPick(activePrompt, player);
      commitRoundOutcome(evaluation.valid ? 'hit' : 'miss', player, evaluation);
    },
    [phase, activePrompt, usedPlayerIds, onNotify, lang, commitRoundOutcome]
  );

  const handleNextRound = useCallback(() => {
    if (phase !== 'launch' || !canAdvance) return;
    triggerHaptic(10);
    const nextIdx = roundIndex + 1;
    if (nextIdx >= VELOMILLION_ROUNDS_COUNT) {
      finalizeGame(outcomes, totalMarketValue, mode);
      return;
    }
    roundLockedRef.current = false;
    setRoundIndex(nextIdx);
    setTimeLeft(roundSeconds);
    setCurrentShotValue(0);
    setLaunchSnapshot(null);
    setSearchQuery('');
    setPhase('playing');
  }, [
    canAdvance,
    finalizeGame,
    mode,
    outcomes,
    phase,
    roundIndex,
    roundSeconds,
    totalMarketValue,
  ]);

  // Allow Enter key to advance smoothly from launch reveal screen
  useEffect(() => {
    if (phase !== 'launch' || !canAdvance) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) {
        e.preventDefault();
        handleNextRound();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, canAdvance, handleNextRound]);

  const handleLocalDifficultyChange = useCallback(
    (next: GameDifficulty) => {
      if (next === difficulty) return;
      triggerHaptic(8);
      writeGameDifficulty(next);
      onDifficultyChange?.(next);
    },
    [difficulty, onDifficultyChange]
  );

  const handleShare = useCallback(async () => {
    const shareText = buildVeloMillionShareText({
      lang,
      dayNumber,
      mode,
      difficulty,
      totalMillions: totalMarketValue,
      outcomes,
    });
    await shareGameResult(shareText, onNotify, lang);
  }, [lang, dayNumber, mode, difficulty, totalMarketValue, outcomes, onNotify]);

  const stageAltitudePct = useMemo(() => {
    if (phase === 'launch' && launchSnapshot?.status === 'hit' && launchSnapshot.tier) {
      return launchSnapshot.tier.altitudePct;
    }
    if (phase === 'summary') {
      return Math.min(0.85, (totalMarketValue / VELOMILLION_MAX_MARKET_VALUE) * 0.85);
    }
    return 0;
  }, [phase, launchSnapshot, totalMarketValue]);

  const timePct = Math.max(0, Math.min(100, (timeLeft / roundSeconds) * 100));
  const timerColorClass =
    timeLeft <= 5
      ? 'from-rose-500 to-red-400'
      : timeLeft <= 10
        ? 'from-amber-400 to-yellow-300'
        : 'from-cyan-400 to-sky-400';

  const hitsCount = useMemo(
    () => outcomes.filter((o) => o.status === 'hit').length,
    [outcomes]
  );
  const showConfetti = phase === 'summary' && (totalMarketValue >= 55 || hitsCount >= 4);

  return (
    <div className="space-y-4" data-testid="velomillion-game">
      <ConfettiBurst active={showConfetti} />

      {/* VISUAL ARCADE STADIUM STAGE with crisp glowing amber frame */}
      <section
        data-testid="velomillion-stage"
        className="relative rounded-[28px] border-2 border-amber-400/50 bg-[#081229] shadow-[0_0_42px_-10px_rgba(251,191,36,0.45),0_26px_64px_-22px_rgba(2,8,23,0.92)] overflow-hidden min-h-[540px] sm:min-h-[580px] flex flex-col justify-between"
      >
        {/* Layered Animated Stadium & Sky Pitch Backdrop */}
        <StadiumStageBackdrop
          altitudePct={stageAltitudePct}
          launch={phase === 'launch' ? launchSnapshot : null}
          launchKey={launchSeq}
          reducedMotion={prefersReducedMotion}
        />

        {/* TOP 3 DARK HUD PILLS */}
        <header
          data-testid="velomillion-hud"
          className="relative z-20 p-3 sm:p-4 grid grid-cols-1 sm:grid-cols-3 items-center gap-2"
        >
          {/* Left HUD Pill: Ten strzał: €Xm */}
          <div className="flex justify-center sm:justify-start">
            <div
              data-testid="velomillion-shot-pill"
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-950/80 backdrop-blur-md border border-cyan-400/35 shadow-[0_8px_20px_-8px_rgba(0,0,0,0.8)]"
            >
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                {lang === 'pl' ? 'Ten strzał:' : 'This kick:'}
              </span>
              <span
                className="font-mono-num text-sm sm:text-base font-black text-cyan-300 tabular-nums"
                style={{
                  textShadow:
                    animatedShotValue > 0 ? '0 0 12px rgba(34,211,238,0.65)' : undefined,
                }}
              >
                €{animatedShotValue}m
              </span>
            </div>
          </div>

          {/* Center HUD Pill: 5 Football Icons (⚽⚽⚽⚽⚽) + Dzień #X */}
          <div className="flex justify-center">
            <div
              data-testid="velomillion-rounds-pill"
              className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-slate-950/82 backdrop-blur-md border border-white/15 shadow-[0_8px_20px_-8px_rgba(0,0,0,0.8)]"
            >
              <div
                className="flex items-center gap-1"
                aria-label={
                  lang === 'pl'
                    ? `Rundy: ${outcomes.length} z ${VELOMILLION_ROUNDS_COUNT}`
                    : `Rounds: ${outcomes.length} of ${VELOMILLION_ROUNDS_COUNT}`
                }
              >
                {Array.from({ length: VELOMILLION_ROUNDS_COUNT }).map((_, i) => {
                  const rec = outcomes[i];
                  const isCurrent =
                    (phase === 'playing' || phase === 'launch') &&
                    i === roundIndex &&
                    !rec;
                  const tier = rec?.tierId ? VELOMILLION_TIER_BY_ID[rec.tierId] : null;

                  return (
                    <span
                      key={i}
                      title={
                        rec
                          ? rec.status === 'hit'
                            ? `${rec.playerName} · €${rec.valueMillions}m`
                            : lang === 'pl'
                              ? 'Pudło · €0m'
                              : 'Miss · €0m'
                          : `${lang === 'pl' ? 'Runda' : 'Round'} ${i + 1}`
                      }
                      className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-[13px] transition-all ${
                        rec?.status === 'hit'
                          ? 'scale-105 ring-2'
                          : rec
                            ? 'opacity-45 bg-rose-500/25 ring-1 ring-rose-400/60 grayscale'
                            : isCurrent
                              ? 'bg-cyan-400/25 ring-2 ring-cyan-300 motion-safe:animate-pulse'
                              : 'opacity-45'
                      }`}
                      style={
                        tier
                          ? {
                              backgroundColor: `${tier.accentHex}33`,
                              boxShadow: `0 0 10px ${tier.glowRgba}`,
                              borderColor: tier.accentHex,
                            }
                          : undefined
                      }
                    >
                      <span aria-hidden="true">⚽</span>
                    </span>
                  );
                })}
              </div>

              <span className="h-3.5 w-px bg-white/15" aria-hidden="true" />

              <span className="font-mono-num text-[11px] font-extrabold text-amber-200 whitespace-nowrap">
                {mode === 'daily'
                  ? lang === 'pl'
                    ? `Dzień #${dayNumber}`
                    : `Day #${dayNumber}`
                  : lang === 'pl'
                    ? 'Losowa'
                    : 'Random'}
              </span>
            </div>
          </div>

          {/* Right HUD Pill: Wartość rynkowa: €Xm (glowing amber total!) */}
          <div className="flex justify-center sm:justify-end">
            <div
              data-testid="velomillion-total-pill"
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-950/85 backdrop-blur-md border border-amber-400/55 shadow-[0_0_18px_-4px_rgba(251,191,36,0.5)]"
            >
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-200/85">
                {lang === 'pl' ? 'Wartość rynkowa:' : 'Market value:'}
              </span>
              <span
                className="font-mono-num text-sm sm:text-base font-black text-amber-300 tabular-nums"
                style={{ textShadow: '0 0 14px rgba(251,191,36,0.75)' }}
              >
                €{animatedTotalValue}m
              </span>
            </div>
          </div>
        </header>

        {/* MAIN STAGE BODY — Switches cleanly between Start, Playing, Launch Reveal & Summary */}
        <div className="relative z-20 flex-1 flex flex-col justify-center px-4 pb-6 pt-2 sm:px-7 sm:pb-7">
          <AnimatePresence mode="wait">
            {/* ==================== 1. CLEAN START SCREEN ==================== */}
            {phase === 'start' && (
              <motion.div
                key="start"
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -10 }}
                transition={{ duration: 0.22 }}
                className="max-w-xl mx-auto w-full text-center space-y-5"
              >
                {/* Bold Italic Title + Cyan Subtitle */}
                <div className="space-y-2">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/15 border border-amber-300/45 text-amber-200 text-[11px] font-extrabold uppercase tracking-widest">
                    <Sparkles className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                    <span>{lang === 'pl' ? 'Arcade • Strzał Rzadkości' : 'Arcade • Rarity Kick'}</span>
                  </div>

                  <h1
                    className="font-display italic font-black text-4xl sm:text-6xl tracking-tight leading-none bg-gradient-to-b from-white via-amber-100 to-amber-400 bg-clip-text text-transparent drop-shadow-[0_6px_22px_rgba(251,191,36,0.4)]"
                  >
                    VELOMILLION
                  </h1>

                  <p className="text-sm sm:text-base font-extrabold text-cyan-300 drop-shadow-[0_2px_10px_rgba(34,211,238,0.45)]">
                    {lang === 'pl'
                      ? 'Im rzadsza odpowiedź, tym wyżej leci piłka!'
                      : 'The rarer the answer, the higher the ball flies!'}
                  </p>

                  <p className="font-mono-num text-xs sm:text-sm font-bold text-slate-200/90">
                    {lang === 'pl'
                      ? `${VELOMILLION_ROUNDS_COUNT} pytań • ${roundSeconds}s na każde`
                      : `${VELOMILLION_ROUNDS_COUNT} prompts • ${roundSeconds}s each`}
                  </p>
                </div>

                {/* 6 Crisp Rarity Payout Pills */}
                <div
                  data-testid="velomillion-rarity-tiers"
                  className="grid grid-cols-2 sm:grid-cols-3 gap-2"
                >
                  {VELOMILLION_TIERS.map((tier) => (
                    <div
                      key={tier.id}
                      className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl backdrop-blur-md border font-bold text-xs sm:text-[13px] shadow-md ${tier.pillClass}`}
                    >
                      <span className="inline-flex items-center gap-1.5 truncate">
                        <span aria-hidden="true">{tier.emoji}</span>
                        <span className="truncate">
                          {lang === 'pl' ? tier.labelPl : tier.labelEn}
                        </span>
                      </span>
                      <span className="font-mono-num font-black shrink-0">
                        €{tier.valueMillions}m
                      </span>
                    </div>
                  ))}
                </div>

                {/* 3-Tier Difficulty Switcher (Łatwy 35s / Średni 25s / Trudny 18s) */}
                <div
                  role="group"
                  aria-label={lang === 'pl' ? 'Poziom trudności VeloMillion' : 'VeloMillion difficulty'}
                  className="inline-flex flex-wrap items-center justify-center gap-1.5 p-1.5 rounded-2xl bg-slate-950/75 backdrop-blur-md border border-white/15"
                >
                  {(
                    [
                      {
                        id: 'easy' as const,
                        dot: '🟢',
                        pl: 'Łatwy',
                        en: 'Easy',
                        sec: 35,
                        subPl: 'top kluby',
                        subEn: 'top clubs',
                      },
                      {
                        id: 'medium' as const,
                        dot: '🟡',
                        pl: 'Średni',
                        en: 'Medium',
                        sec: 25,
                        subPl: 'klasyczny',
                        subEn: 'classic',
                      },
                      {
                        id: 'hard' as const,
                        dot: '🔴',
                        pl: 'Trudny',
                        en: 'Hard',
                        sec: 18,
                        subPl: 'głębokie',
                        subEn: 'deep cuts',
                      },
                    ] as const
                  ).map((opt) => {
                    const active = difficulty === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`velomillion-diff-${opt.id}`}
                        aria-pressed={active}
                        onClick={() => handleLocalDifficultyChange(opt.id)}
                        className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer inline-flex items-center gap-1.5 border ${
                          active
                            ? 'bg-cyan-400/20 border-cyan-300/70 text-white shadow-[0_0_16px_-4px_rgba(34,211,238,0.75)]'
                            : 'border-transparent text-slate-300 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        <span aria-hidden="true">{opt.dot}</span>
                        <span>{lang === 'pl' ? opt.pl : opt.en}</span>
                        <span className="font-mono-num text-[10px] px-1.5 py-0.5 rounded-full bg-white/10 text-cyan-200">
                          {opt.sec}s
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Big Vibrant Cyan CTA + How To Play Toggle */}
                <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
                  <button
                    type="button"
                    data-testid="velomillion-start-btn"
                    onClick={() => handleStartGame(savedDaily ? 'unlimited' : 'daily')}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 min-h-[52px] px-8 rounded-2xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-display font-black text-base sm:text-lg tracking-wide shadow-[0_12px_34px_-8px_rgba(34,211,238,0.9)] transition-all active:scale-[0.97] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-200"
                  >
                    <Play className="w-5 h-5 fill-slate-950" aria-hidden="true" />
                    <span>
                      {savedDaily
                        ? lang === 'pl'
                          ? 'ZAGRAJ LOSOWĄ SERIĘ'
                          : 'PLAY RANDOM RUN'
                        : lang === 'pl'
                          ? 'ROZPOCZNIJ GRĘ'
                          : 'START GAME'}
                    </span>
                  </button>

                  {savedDaily && (
                    <button
                      type="button"
                      data-testid="velomillion-view-daily-btn"
                      onClick={handleViewSavedDaily}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[52px] px-5 rounded-2xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-300/60 text-amber-200 text-xs sm:text-sm font-extrabold transition-all active:scale-[0.97] cursor-pointer"
                    >
                      <Trophy className="w-4 h-4 text-amber-300" aria-hidden="true" />
                      <span>
                        {lang === 'pl'
                          ? `Dzisiejszy wynik (€${savedDaily.totalMillions}m)`
                          : `Today’s result (€${savedDaily.totalMillions}m)`}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    data-testid="velomillion-how-to-btn"
                    aria-expanded={showHowToPlay}
                    onClick={() => {
                      triggerHaptic(6);
                      setShowHowToPlay((v) => !v);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-slate-950/70 hover:bg-slate-900/85 border border-white/15 text-slate-200 text-xs font-bold transition-colors cursor-pointer"
                  >
                    <HelpCircle className="w-4 h-4 text-cyan-300" aria-hidden="true" />
                    <span>{lang === 'pl' ? 'Jak grać' : 'How to play'}</span>
                    {showHowToPlay ? (
                      <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </button>
                </div>

                {/* Collapsible How To Play Panel */}
                {showHowToPlay && (
                  <div
                    data-testid="velomillion-how-to-panel"
                    className="text-left rounded-2xl p-4 bg-slate-950/85 backdrop-blur-md border border-cyan-400/30 text-xs sm:text-sm text-slate-200 space-y-2 shadow-xl"
                  >
                    <p className="font-bold text-cyan-300">
                      {lang === 'pl' ? 'Zasady gry VELOMILLION:' : 'VELOMILLION Rules:'}
                    </p>
                    <ul className="list-disc pl-5 space-y-1 text-slate-200/90 leading-relaxed">
                      <li>
                        {lang === 'pl'
                          ? `Masz ${VELOMILLION_ROUNDS_COUNT} rund i ${roundSeconds}s na każdą. Wpisz piłkarza z bazy, który spełnia warunek z całej swojej kariery.`
                          : `You get ${VELOMILLION_ROUNDS_COUNT} rounds and ${roundSeconds}s each. Pick any player from the database matching the career prompt.`}
                      </li>
                      <li>
                        {lang === 'pl'
                          ? 'Oczywista supergwiazda (np. Messi, Ronaldo) da €3m, ale niszowy piłkarz z głębi bazy odpali rakietę aż do €30m (Kosmos)!'
                          : 'An obvious superstar earns €3m, while a deep-cut legend launches your ball all the way to €30m (Cosmic)!'}
                      </li>
                      <li>
                        {lang === 'pl'
                          ? 'Błędny strzał lub koniec czasu to €0m. Nie możesz powtórzyć tego samego piłkarza dwa razy w jednej grze. Maksimum: €150m!'
                          : 'A wrong guess or timeout scores €0m. You cannot reuse the same player twice in one run. Max score: €150m!'}
                      </li>
                    </ul>
                  </div>
                )}
              </motion.div>
            )}

            {/* ==================== 2. ACTIVE ROUND GAMEPLAY ==================== */}
            {phase === 'playing' && activePrompt && (
              <motion.div
                key={`play-${roundIndex}`}
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -12 }}
                transition={{ duration: 0.22 }}
                className="max-w-xl mx-auto w-full space-y-4"
              >
                {/* Prompt Card + Live Countdown Bar */}
                <div className="rounded-2xl p-4 sm:p-5 bg-slate-950/82 backdrop-blur-md border border-cyan-400/35 shadow-[0_18px_46px_-14px_rgba(2,8,23,0.9)] space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-cyan-400/15 border border-cyan-300/40 text-cyan-200 text-[11px] font-extrabold uppercase tracking-wider">
                      <span>
                        {lang === 'pl'
                          ? `Strzał ${roundIndex + 1} / ${VELOMILLION_ROUNDS_COUNT}`
                          : `Kick ${roundIndex + 1} / ${VELOMILLION_ROUNDS_COUNT}`}
                      </span>
                    </span>

                    <div
                      data-testid="velomillion-timer"
                      className={`inline-flex items-center gap-1.5 font-mono-num text-sm font-black px-2.5 py-0.5 rounded-full border ${
                        timeLeft <= 5
                          ? 'bg-rose-500/20 border-rose-400/60 text-rose-300'
                          : timeLeft <= 10
                            ? 'bg-amber-400/20 border-amber-300/55 text-amber-200'
                            : 'bg-white/10 border-white/15 text-white'
                      }`}
                    >
                      <Timer className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{Math.ceil(timeLeft)}s</span>
                    </div>
                  </div>

                  {/* Live Countdown Progress Bar */}
                  <div
                    role="progressbar"
                    aria-valuenow={Math.ceil(timeLeft)}
                    aria-valuemin={0}
                    aria-valuemax={roundSeconds}
                    aria-label={lang === 'pl' ? 'Pozostały czas rundy' : 'Round time remaining'}
                    className="h-2.5 w-full rounded-full bg-white/10 overflow-hidden"
                  >
                    <div
                      className={`h-full rounded-full bg-gradient-to-r ${timerColorClass} transition-[width] duration-100 ease-linear`}
                      style={{ width: `${timePct}%` }}
                    />
                  </div>

                  {/* Crisp Verifiable Polish/English Prompt */}
                  <div className="text-center space-y-1 pt-1">
                    <h2
                      data-testid="velomillion-prompt-title"
                      className="font-display font-black text-xl sm:text-2xl text-white leading-tight tracking-tight"
                    >
                      {lang === 'pl' ? activePrompt.titlePl : activePrompt.titleEn}
                    </h2>
                    <p className="text-xs font-semibold text-cyan-200/80">
                      {lang === 'pl' ? activePrompt.subtitlePl : activePrompt.subtitleEn}
                    </p>
                  </div>
                </div>

                {/* Bright White Spoiler-Free Player Search Bar */}
                <div className="space-y-2.5">
                  <PlayerSearchInput
                    lang={lang}
                    value={searchQuery}
                    onValueChange={setSearchQuery}
                    onSelectPlayer={handleSelectPlayer}
                    inputRef={searchInputRef}
                    hideSpoilers
                    floatingDropdown
                    maxResults={7}
                    accent="blue"
                    inputTestId="velomillion-search-input"
                    optionTestIdPrefix="velomillion-opt-"
                    label={lang === 'pl' ? 'Szukaj piłkarza' : 'Search footballer'}
                    labelSrOnly
                    placeholder={
                      lang === 'pl' ? 'Szukaj piłkarza...' : 'Search footballer...'
                    }
                    getPlayerMeta={(player) => {
                      if (usedPlayerIds.has(player.id)) {
                        return {
                          disabled: true,
                          badgeLabel: lang === 'pl' ? 'Użyty' : 'Used',
                          badgeTone: 'muted',
                        };
                      }
                      return {
                        badgeLabel: lang === 'pl' ? 'Strzel!' : 'Kick!',
                        badgeTone: 'accent',
                      };
                    }}
                  />

                  <div className="flex items-center justify-between gap-2 px-1">
                    <span className="text-[11px] font-semibold text-slate-200/85 drop-shadow">
                      {lang === 'pl'
                        ? '💡 Celuj w mniej oczywiste nazwisko po €20m–€30m!'
                        : '💡 Aim for a less obvious pick to score €20m–€30m!'}
                    </span>

                    <button
                      type="button"
                      data-testid="velomillion-skip-btn"
                      onClick={() => commitRoundOutcome('skipped')}
                      className="inline-flex items-center gap-1 min-h-[34px] px-3 rounded-xl bg-slate-950/75 hover:bg-slate-900 border border-white/15 text-slate-300 hover:text-white text-[11px] font-bold transition-colors cursor-pointer shrink-0"
                    >
                      <SkipForward className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{lang === 'pl' ? 'Pomiń (€0m)' : 'Skip (€0m)'}</span>
                    </button>
                  </div>
                </div>
              </motion.div>
            )}

            {/* ==================== 3. ROCKET LAUNCH & REVEAL PHASE ==================== */}
            {phase === 'launch' && launchSnapshot && (
              <motion.div
                key={`reveal-${launchSeq}`}
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.28 }}
                className="max-w-lg mx-auto w-full text-center space-y-4"
              >
                {/* Glowing +€20m • KONESER! or PUDŁO Banner */}
                <motion.div
                  data-testid="velomillion-launch-banner"
                  initial={prefersReducedMotion ? { opacity: 1 } : { y: 18, scale: 0.88, opacity: 0 }}
                  animate={{ y: 0, scale: 1, opacity: 1 }}
                  transition={
                    prefersReducedMotion ? { duration: 0 } : { delay: 0.14, duration: 0.35 }
                  }
                  className={`inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl border-2 bg-gradient-to-r font-display font-black text-lg sm:text-2xl tracking-wide shadow-2xl ${
                    launchSnapshot.status === 'hit' && launchSnapshot.tier
                      ? launchSnapshot.tier.bannerClass
                      : 'from-rose-600/95 via-red-600/95 to-rose-700/95 border-rose-200/75 text-white'
                  }`}
                  style={
                    launchSnapshot.tier
                      ? { boxShadow: `0 0 36px -4px ${launchSnapshot.tier.glowRgba}` }
                      : undefined
                  }
                >
                  {launchSnapshot.status === 'hit' && launchSnapshot.tier ? (
                    <>
                      <span aria-hidden="true">{launchSnapshot.tier.emoji}</span>
                      <span>
                        +€{launchSnapshot.valueMillions}m •{' '}
                        {(lang === 'pl'
                          ? launchSnapshot.tier.labelPl
                          : launchSnapshot.tier.labelEn
                        ).toUpperCase()}
                        !
                      </span>
                    </>
                  ) : launchSnapshot.status === 'timeout' ? (
                    <span>{lang === 'pl' ? '⏱️ CZAS MINĄŁ • €0m' : '⏱️ TIME UP • €0m'}</span>
                  ) : launchSnapshot.status === 'skipped' ? (
                    <span>{lang === 'pl' ? 'POMINIĘTO • €0m' : 'SKIPPED • €0m'}</span>
                  ) : (
                    <span>{lang === 'pl' ? '❌ PUDŁO • €0m' : '❌ MISS • €0m'}</span>
                  )}
                </motion.div>

                {/* Big PlayerAvatar Reveal Card */}
                <div className="rounded-2xl p-4 sm:p-5 bg-slate-950/84 backdrop-blur-md border border-white/15 shadow-2xl space-y-3.5">
                  {launchSnapshot.player ? (
                    <div className="flex flex-col items-center gap-2.5">
                      <div
                        className="p-1.5 rounded-full border-2 shadow-xl"
                        style={{
                          borderColor:
                            launchSnapshot.status === 'hit' && launchSnapshot.tier
                              ? launchSnapshot.tier.accentHex
                              : '#FB7185',
                          boxShadow:
                            launchSnapshot.status === 'hit' && launchSnapshot.tier
                              ? `0 0 28px -4px ${launchSnapshot.tier.glowRgba}`
                              : '0 0 20px -4px rgba(244,63,94,0.6)',
                        }}
                      >
                        <PlayerAvatar player={launchSnapshot.player} size="xl" />
                      </div>

                      <div className="space-y-1">
                        <h3 className="font-display font-black text-xl sm:text-2xl text-white">
                          {launchSnapshot.player.name}
                        </h3>
                        <div className="flex flex-wrap items-center justify-center gap-2 text-slate-200">
                          <NationBadge
                            nationality={launchSnapshot.player.nationality}
                            size="sm"
                            showLabel
                            lang={lang}
                          />
                          <ClubBadge
                            clubId={launchSnapshot.player.primaryClub}
                            size="sm"
                            showName
                          />
                        </div>
                      </div>

                      {launchSnapshot.status === 'hit' && launchSnapshot.evaluation ? (
                        <p className="text-xs font-bold text-cyan-200">
                          {lang === 'pl'
                            ? `Rzadkość: #${(launchSnapshot.evaluation.rank ?? 0) + 1} z ${launchSnapshot.evaluation.totalValid} pasujących piłkarzy`
                            : `Rarity rank: #${(launchSnapshot.evaluation.rank ?? 0) + 1} of ${launchSnapshot.evaluation.totalValid} valid players`}
                        </p>
                      ) : (
                        <p className="text-xs sm:text-sm font-semibold text-rose-300">
                          {lang === 'pl'
                            ? launchSnapshot.evaluation?.reasonPl
                            : launchSnapshot.evaluation?.reasonEn}
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="text-sm font-semibold text-slate-200">
                      {lang === 'pl'
                        ? `Pytanie: ${launchSnapshot.prompt.titlePl}`
                        : `Prompt: ${launchSnapshot.prompt.titleEn}`}
                    </p>
                  )}

                  {/* Educational Sample Answers (especially helpful on misses or to see Kosmos picks) */}
                  {launchSnapshot.samples.length > 0 && (
                    <div className="pt-2.5 border-t border-white/10 space-y-1.5">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                        {lang === 'pl'
                          ? 'Przykładowe odpowiedzi dla tego pytania'
                          : 'Sample answers for this prompt'}
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-1.5">
                        {launchSnapshot.samples.map(({ player, tier }) => (
                          <span
                            key={player.id}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-bold ${tier.pillClass}`}
                          >
                            <span aria-hidden="true">{tier.emoji}</span>
                            <span>{player.name}</span>
                            <span className="font-mono-num opacity-90">
                              €{tier.valueMillions}m
                            </span>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Advance to Next Kick / Summary */}
                <button
                  type="button"
                  data-testid="velomillion-next-btn"
                  disabled={!canAdvance}
                  onClick={handleNextRound}
                  className="inline-flex items-center justify-center gap-2 min-h-[48px] px-7 rounded-2xl bg-cyan-400 hover:bg-cyan-300 disabled:opacity-60 text-slate-950 font-display font-black text-sm sm:text-base shadow-[0_10px_28px_-8px_rgba(34,211,238,0.85)] transition-all active:scale-[0.97] cursor-pointer"
                >
                  <span>
                    {roundIndex + 1 >= VELOMILLION_ROUNDS_COUNT
                      ? lang === 'pl'
                        ? 'Zobacz podsumowanie'
                        : 'View summary'
                      : lang === 'pl'
                        ? `Następny strzał (${roundIndex + 2}/${VELOMILLION_ROUNDS_COUNT})`
                        : `Next kick (${roundIndex + 2}/${VELOMILLION_ROUNDS_COUNT})`}
                  </span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </motion.div>
            )}

            {/* ==================== 4. END SCREEN SUMMARY ==================== */}
            {phase === 'summary' && (
              <motion.div
                key="summary"
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25 }}
                className="max-w-xl mx-auto w-full space-y-4"
              >
                {/* Final Glowing Market Value Hero */}
                <div
                  data-testid="velomillion-final-card"
                  className="rounded-2xl p-5 bg-slate-950/86 backdrop-blur-md border border-amber-400/50 text-center space-y-3 shadow-[0_0_32px_-10px_rgba(251,191,36,0.45)]"
                >
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/18 border border-amber-300/45 text-amber-200 text-[11px] font-extrabold uppercase tracking-wider">
                    {getMarketValueRankTitle(totalMarketValue, lang)}
                  </span>

                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-300">
                      {lang === 'pl' ? 'Końcowa wartość rynkowa' : 'Final market value'}
                    </p>
                    <p
                      data-testid="velomillion-final-value"
                      className="font-display italic font-black text-4xl sm:text-5xl text-amber-300 font-mono-num tracking-tight mt-0.5"
                      style={{ textShadow: '0 0 24px rgba(251,191,36,0.6)' }}
                    >
                      €{totalMarketValue}m
                    </p>
                    <p className="text-[11px] font-semibold text-slate-400 font-mono-num">
                      {lang === 'pl'
                        ? `Maksimum: €${VELOMILLION_MAX_MARKET_VALUE}m • Trafienia: ${hitsCount}/${VELOMILLION_ROUNDS_COUNT}`
                        : `Max: €${VELOMILLION_MAX_MARKET_VALUE}m • Hits: ${hitsCount}/${VELOMILLION_ROUNDS_COUNT}`}
                    </p>
                  </div>

                  {/* Personal Best + Daily Streak Strip */}
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <div className="rounded-xl px-3 py-2 bg-white/[0.06] border border-white/10 flex items-center justify-center gap-2">
                      <Trophy className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
                      <div className="text-left">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          {lang === 'pl' ? 'Rekord osobisty' : 'Personal best'}
                        </p>
                        <p className="font-mono-num text-sm font-black text-white">
                          €{Math.max(bestScore, totalMarketValue)}m
                        </p>
                      </div>
                    </div>

                    <div className="rounded-xl px-3 py-2 bg-white/[0.06] border border-white/10 flex items-center justify-center gap-2">
                      <Flame className="w-4 h-4 text-orange-400 shrink-0" aria-hidden="true" />
                      <div className="text-left">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          {lang === 'pl' ? 'Seria dni' : 'Daily streak'}
                        </p>
                        <p className="font-mono-num text-sm font-black text-white">
                          {currentStreak} {lang === 'pl' ? (currentStreak === 1 ? 'dzień' : 'dni') : 'd'}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* All 5 Picks Breakdown with Portraits & Values */}
                <div
                  data-testid="velomillion-picks-summary"
                  className="rounded-2xl p-3.5 bg-slate-950/84 backdrop-blur-md border border-white/15 space-y-2"
                >
                  {outcomes.map((outcome) => {
                    const player = outcome.playerId
                      ? GAMES_PLAYERS_BY_ID[outcome.playerId]
                      : null;
                    const tier = outcome.tierId
                      ? VELOMILLION_TIER_BY_ID[outcome.tierId]
                      : null;

                    return (
                      <div
                        key={`${outcome.roundIndex}-${outcome.promptId}`}
                        className="flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl bg-white/[0.05] border border-white/[0.08]"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {player ? (
                            <PlayerAvatar player={player} size="sm" />
                          ) : (
                            <div className="w-10 h-10 rounded-full bg-rose-500/20 border border-rose-400/40 flex items-center justify-center text-rose-300 font-black text-xs shrink-0">
                              €0m
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-extrabold text-white truncate">
                              {player
                                ? player.name
                                : outcome.status === 'timeout'
                                  ? lang === 'pl'
                                    ? 'Czas minął'
                                    : 'Time expired'
                                  : outcome.status === 'skipped'
                                    ? lang === 'pl'
                                      ? 'Pominięto'
                                      : 'Skipped'
                                    : lang === 'pl'
                                      ? 'Błędny strzał'
                                      : 'Missed kick'}
                            </p>
                            <p className="text-[11px] text-slate-400 truncate">
                              {outcome.roundIndex + 1}.{' '}
                              {lang === 'pl' ? outcome.promptTitlePl : outcome.promptTitleEn}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {tier ? (
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-black font-mono-num ${tier.pillClass}`}
                            >
                              <span aria-hidden="true">{tier.emoji}</span>
                              <span>€{outcome.valueMillions}m</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2.5 py-1 rounded-full border border-rose-400/40 bg-rose-500/15 text-rose-300 text-[11px] font-black font-mono-num">
                              €0m
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </section>

      {/* ShareResultBar right below the Stadium Stage on Summary */}
      {phase === 'summary' && (
        <ShareResultBar
          lang={lang}
          testId="velomillion-share-bar"
          shareTestId="velomillion-share-btn"
          playAgainTestId="velomillion-play-again-btn"
          isVictory={hitsCount >= 3 || totalMarketValue >= 45}
          badgeLabel={
            mode === 'daily'
              ? lang === 'pl'
                ? `VELOMILLION • Dzień #${dayNumber}`
                : `VELOMILLION • Day #${dayNumber}`
              : lang === 'pl'
                ? 'VELOMILLION • Seria Losowa'
                : 'VELOMILLION • Random Run'
          }
          headline={
            lang === 'pl'
              ? `Wartość rynkowa: €${totalMarketValue}m`
              : `Market value: €${totalMarketValue}m`
          }
          subtitle={
            lang === 'pl'
              ? `Trafiono ${hitsCount}/${VELOMILLION_ROUNDS_COUNT} strzałów • Rekord: €${Math.max(bestScore, totalMarketValue)}m`
              : `${hitsCount}/${VELOMILLION_ROUNDS_COUNT} kicks landed • Best: €${Math.max(bestScore, totalMarketValue)}m`
          }
          onShare={handleShare}
          onPlayAgain={() => handleStartGame('unlimited')}
          playAgainLabel={
            lang === 'pl' ? 'Zagraj losową serię' : 'Play random run'
          }
        />
      )}

      {/* Quick reset bar during active play if user wants to return to Start screen */}
      {(phase === 'playing' || phase === 'launch') && (
        <div className="flex items-center justify-between px-1 text-[11px] text-slate-500 dark:text-slate-400">
          <span>
            {lang === 'pl'
              ? `Baza: 932 zweryfikowanych piłkarzy • Cel: €${VELOMILLION_MAX_MARKET_VALUE}m`
              : `Database: 932 verified footballers • Max: €${VELOMILLION_MAX_MARKET_VALUE}m`}
          </span>
          <button
            type="button"
            onClick={() => {
              triggerHaptic(6);
              roundLockedRef.current = false;
              setPhase('start');
              setLaunchSnapshot(null);
              setCurrentShotValue(0);
            }}
            className="inline-flex items-center gap-1 font-bold hover:text-cyan-500 dark:hover:text-cyan-300 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
            <span>{lang === 'pl' ? 'Ekran startowy' : 'Start screen'}</span>
          </button>
        </div>
      )}
    </div>
  );
});

export default VeloMillionGame;
