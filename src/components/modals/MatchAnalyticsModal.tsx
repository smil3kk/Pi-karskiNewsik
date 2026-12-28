import {
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  BellRing,
  Check,
  ChevronDown,
  Flame,
  LayoutGrid,
  Loader2,
  MapPin,
  Play,
  Plus,
  RefreshCw,
  Share2,
  Sparkles,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type {
  FormResult,
  Language,
  MarketValuePick,
  MatchKeyEvent,
  MatchLineupPlayer,
  MatchLineupsData,
  MatchLiveStatRow,
  MatchMathAnalytics,
  MatchPick,
  NewsArticle,
  StreakTone,
  StudioItem,
  VideoHighlightItem,
} from '../../types/portal';
import {
  buildGoalSiteMatchUrl,
  buildGoalSiteSearchPhrase,
  copyGoalSearchPhraseSafely,
  getGoalBridgeToastMessage,
} from '../../../services/videoHighlights';
import {
  fetchLiveEspnMatchSummary,
  type LiveEspnSummarySnapshot,
} from '../../../services/mathAnalytics';
import { CLUBS_BY_ID, LEAGUES_BY_ID } from '../../data/catalog';
import {
  formatCupScoreDetail,
  getCompetitionMeta,
} from '../../../config/competitions';
import { resolveClubColorRgb } from '../../../services/ambientTheme';
import { TRANSLATIONS } from '../../data/translations';
import { evaluateBetOutcome, parseNumericScore } from '../../utils/betSettlement';
import { resolveClubAccentHex } from '../../utils/clubColors';
import { resolveClubDisplay } from '../../utils/clubResolver';
import { formatLiveCountdown } from '../../utils/matchSchedule';
import {
  buildSparklineSvgPoints,
  computeFormPointsSummary,
  isLegInSlip,
  type SlipLeg,
} from '../../utils/analyticalTools';
import { ClubCrest } from '../ClubCrest';
import { QuickFanPoll } from '../ui/QuickFanPoll';
import { SectionErrorBoundary } from '../ui/SectionErrorBoundary';
import { isAbortError } from '../../utils/safeStorage';
import { LeagueLogo } from '../LeagueLogo';
import {
  PlayerProfileModal,
  type PlayerProfileSelection,
} from '../PlayerProfileModal';
import type { ClubProfileSelection } from './ClubProfileModal';
import { TeamCrest } from '../TeamCrest';
import { Shimmer } from '../ui/Skeletons';
import { MatchCenterLineupPitch } from './MatchCenterLineupPitch';
import { MatchCenterOverviewStrip } from './MatchCenterOverviewStrip';
import { MatchCenterStatsBars } from './MatchCenterStatsBars';
import { MatchCenterTimeline } from './MatchCenterTimeline';

const ClubProfileModal = lazy(() => import('./ClubProfileModal'));

function formatIcsUtcStamp(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

function escapeIcsText(raw: string): string {
  return raw
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function downloadMatchIcsReminder(params: {
  matchId: string;
  homeName: string;
  awayName: string;
  leagueName: string;
  kickoffIso?: string;
  venue?: string;
  tvPl?: string;
  lang: Language;
}): boolean {
  if (typeof window === 'undefined' || !params.kickoffIso) return false;
  const startDate = new Date(params.kickoffIso);
  if (Number.isNaN(startDate.getTime())) return false;

  const endDate = new Date(startDate.getTime() + 2 * 60 * 60 * 1000);
  const summary = `${params.homeName} vs ${params.awayName} (${params.leagueName})`;
  const descLines = [
    params.lang === 'pl'
      ? `Mecz: ${params.homeName} vs ${params.awayName}`
      : `Match: ${params.homeName} vs ${params.awayName}`,
    params.tvPl
      ? params.lang === 'pl'
        ? `Transmisja TV: ${params.tvPl}`
        : `TV (PL): ${params.tvPl}`
      : null,
    params.lang === 'pl'
      ? 'Relacja na żywo, składy i statystyki: https://velogoal.vercel.app'
      : 'Live match center, lineups & stats: https://velogoal.vercel.app',
  ].filter(Boolean);

  const alarmDesc =
    params.lang === 'pl'
      ? `Za 15 min początek meczu: ${params.homeName} vs ${params.awayName}`
      : `Kickoff in 15 min: ${params.homeName} vs ${params.awayName}`;

  const safeUid = params.matchId.replace(/[^a-zA-Z0-9_-]/g, '');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//VeloGoal//Match Reminder//PL',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:velogoal-${safeUid || startDate.getTime()}@velogoal.vercel.app`,
    `DTSTAMP:${formatIcsUtcStamp(new Date())}`,
    `DTSTART:${formatIcsUtcStamp(startDate)}`,
    `DTEND:${formatIcsUtcStamp(endDate)}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `DESCRIPTION:${escapeIcsText(descLines.join('\n'))}`,
    'URL:https://velogoal.vercel.app',
    ...(params.venue ? [`LOCATION:${escapeIcsText(params.venue)}`] : []),
    'BEGIN:VALARM',
    'TRIGGER:-PT15M',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(alarmDesc)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  const icsContent = `${lines.join('\r\n')}\r\n`;
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const slug = `${params.homeName}-${params.awayName}`
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);

  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `velogoal-${slug || 'mecz'}.ics`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}

function formatStoryMatchDatePl(kickoffIso?: string): string | undefined {
  if (!kickoffIso) return undefined;
  const d = new Date(kickoffIso);
  if (Number.isNaN(d.getTime())) return undefined;
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Warsaw',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).formatToParts(d);
    const day = parts.find((p) => p.type === 'day')?.value;
    const month = parts.find((p) => p.type === 'month')?.value;
    const year = parts.find((p) => p.type === 'year')?.value;
    return day && month && year ? `${day}.${month}.${year}` : undefined;
  } catch {
    return undefined;
  }
}

interface VerifiedMatchHighlight {
  title: string;
  competition: string;
  date: string;
  thumbnail: string;
  embedHtml: string;
  matchviewUrl: string;
}

const HIGHLIGHTS_CACHE_TTL_MS = 15 * 60 * 1000;
let verifiedHighlightsCache: {
  fetchedAt: number;
  items: VerifiedMatchHighlight[];
} | null = null;
let verifiedHighlightsInflight: Promise<VerifiedMatchHighlight[]> | null = null;

async function fetchVerifiedHighlightsCached(): Promise<VerifiedMatchHighlight[]> {
  if (
    verifiedHighlightsCache &&
    Date.now() - verifiedHighlightsCache.fetchedAt < HIGHLIGHTS_CACHE_TTL_MS
  ) {
    return verifiedHighlightsCache.items;
  }
  if (verifiedHighlightsInflight) return verifiedHighlightsInflight;

  verifiedHighlightsInflight = fetch('/api/highlights')
    .then(async (res) => {
      if (!res.ok) return [] as VerifiedMatchHighlight[];
      const data = (await res.json()) as { highlights?: VerifiedMatchHighlight[] };
      const items = Array.isArray(data?.highlights) ? data.highlights : [];
      verifiedHighlightsCache = { fetchedAt: Date.now(), items };
      return items;
    })
    .catch(() => [] as VerifiedMatchHighlight[])
    .finally(() => {
      verifiedHighlightsInflight = null;
    });

  return verifiedHighlightsInflight;
}

const AMBIGUOUS_SINGLE_TOKENS = new Set([
  'real',
  'manchester',
  'united',
  'city',
  'milan',
  'atletico',
  'sporting',
  'dinamo',
  'dynamo',
  'olympique',
  'borussia',
  'eintracht',
  'athletic',
  'inter',
  'racing',
]);

function normalizeHighlightTeamName(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .replace(/\bman\s+utd\b/g, 'manchester united')
    .replace(/\bman\s+city\b/g, 'manchester city')
    .replace(/\bpsg\b/g, 'paris saint germain')
    .replace(/\bspurs\b/g, 'tottenham hotspur')
    .replace(/\bwolves\b/g, 'wolverhampton wanderers')
    .replace(/\bbarca\b/g, 'barcelona')
    .replace(/\butd\b/g, 'united')
    .replace(/\bst\b/g, 'saint')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(
      /\b(fc|cf|sc|ac|afc|ssc|as|rc|rcd|cd|ud|sv|tsg|vfb|vfl|rb|fk|sk|ks|mk|de|la|el)\b/g,
      ' '
    )
    .replace(/\s+/g, ' ')
    .trim();
}

function teamNamesMatchStrict(aRaw: string, bRaw: string): boolean {
  const a = normalizeHighlightTeamName(aRaw);
  const b = normalizeHighlightTeamName(bRaw);
  if (!a || !b) return false;
  if (a === b) return true;

  const shorter = a.length <= b.length ? a : b;
  const longer = a.length <= b.length ? b : a;
  if (shorter.length < 4) return false;

  const shortTokens = shorter.split(' ').filter((w) => w.length >= 3);
  if (shortTokens.length === 0) return false;
  if (shortTokens.length === 1 && AMBIGUOUS_SINGLE_TOKENS.has(shortTokens[0])) {
    return false;
  }

  // Prevent conflicting city/club pairs (e.g. Manchester City vs Manchester United)
  const conflictPairs: Array<[string, string]> = [
    ['city', 'united'],
    ['madrid', 'atletico'],
    ['milan', 'inter'],
    ['barcelona', 'espanyol'],
    ['betis', 'sevilla'],
    ['benfica', 'sporting'],
  ];
  const aTokens = new Set(a.split(' '));
  const bTokens = new Set(b.split(' '));
  for (const [x, y] of conflictPairs) {
    if ((aTokens.has(x) && bTokens.has(y)) || (aTokens.has(y) && bTokens.has(x))) {
      return false;
    }
  }

  return shortTokens.every((tok) => longer.includes(tok));
}

function findVerifiedHighlightForFixture(
  items: VerifiedMatchHighlight[],
  homeNames: string[],
  awayNames: string[]
): VerifiedMatchHighlight | null {
  for (const item of items) {
    const parts = item.title.split(/\s+[-–—]\s+/);
    if (parts.length !== 2) continue;
    const [sideA, sideB] = parts;

    const directMatch =
      homeNames.some((h) => teamNamesMatchStrict(h, sideA)) &&
      awayNames.some((a) => teamNamesMatchStrict(a, sideB));
    const swappedMatch =
      homeNames.some((h) => teamNamesMatchStrict(h, sideB)) &&
      awayNames.some((a) => teamNamesMatchStrict(a, sideA));

    if (directMatch || swappedMatch) {
      return item;
    }
  }
  return null;
}

function extractSafeHighlightIframeSrc(embedHtml: string): string | null {
  const match = embedHtml.match(/<iframe[^>]+src=["'](https:\/\/[^"'\s<>]+)["']/i);
  if (!match?.[1]) return null;
  const src = match[1].replace(/&amp;/g, '&');
  return /^https:\/\/[a-z0-9.-]+\//i.test(src) ? src : null;
}

export type MatchSheetTab = 'overview' | 'timeline' | 'lineups' | 'stats' | 'picks';
type MatchCenterTab = 'overview' | 'timeline' | 'lineups' | 'stats';

function resolveDefaultSheetTab(
  _pick: MatchPick | null,
  explicit?: MatchSheetTab
): MatchCenterTab {
  if (explicit === 'picks') return 'overview';
  if (
    explicit === 'overview' ||
    explicit === 'timeline' ||
    explicit === 'lineups' ||
    explicit === 'stats'
  ) {
    return explicit;
  }
  return 'overview';
}

function normalizePlayerLookupName(input?: string): string {
  return String(input ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function playerMatchesLookup(
  candidate: MatchLineupPlayer,
  targetName: string,
  targetAthleteId?: string
): boolean {
  if (
    targetAthleteId &&
    candidate.athleteId &&
    String(candidate.athleteId) === String(targetAthleteId)
  ) {
    return true;
  }
  const target = normalizePlayerLookupName(targetName);
  if (!target || target.length < 3) return false;
  const full = normalizePlayerLookupName(candidate.name);
  const short = normalizePlayerLookupName(candidate.shortName);
  if (full && (full === target || full.includes(target) || target.includes(full))) {
    return true;
  }
  if (short && short.length >= 3) {
    const targetParts = target.split(' ');
    const shortParts = short.split(' ');
    const lastShort = shortParts[shortParts.length - 1];
    if (lastShort.length >= 3 && targetParts.includes(lastShort)) {
      return true;
    }
  }
  return false;
}

interface MatchAnalyticsModalProps {
  pick: MatchPick | null;
  analytics: MatchMathAnalytics | null;
  isLoadingDeep: boolean;
  lang: Language;
  nowMs: number;
  initialTab?: MatchSheetTab;
  onClose: () => void;
  onRefreshDeep: (pick: MatchPick) => void;
  onOpenStudio: (item: StudioItem) => void;
  slipLegs?: SlipLeg[];
  onToggleSlipLeg?: (leg: SlipLeg) => void;
  videoHighlights?: VideoHighlightItem[];
  customGoalSiteUrl?: string;
  onPlayVideo?: (video: VideoHighlightItem) => void;
  onNotify?: (message: string, accent?: 'sapphire' | 'gold') => void;
  articles?: NewsArticle[];
  allPicks?: MatchPick[];
  followedClubIds?: string[];
  onToggleFollowClub?: (clubId: string) => void;
  onOpenMatch?: (pick: MatchPick) => void;
  onOpenArticle?: (article: NewsArticle) => void;
  isReminderArmed?: boolean;
  onToggleMatchReminder?: (pick: MatchPick) => void;
}

function getRatioBadgeClasses(tone: StreakTone): string {
  switch (tone) {
    case 'mint':
      return 'bg-[#30D158]/15 text-[#1C8D3E] dark:text-[#30D158] border-[#30D158]/35';
    case 'gold':
      return 'bg-[#FFB340]/18 text-[#8A5200] dark:text-[#FFB340] border-[#FFB340]/40';
    case 'coral':
      return 'bg-[#FF375F]/15 text-[#D70039] dark:text-[#FF375F] border-[#FF375F]/35';
    default:
      return 'bg-black/[0.06] dark:bg-white/[0.08] text-[#515154] dark:text-[#D1D1D6] border-black/[0.08] dark:border-white/[0.12]';
  }
}

function SheetFormDots({
  form,
  lang,
}: {
  form: FormResult[];
  lang: Language;
}) {
  if (form.length === 0) return null;
  return (
    <div className="inline-flex items-center gap-0.5 sm:gap-1 shrink-0">
      {form.map((res, idx) => {
        const cls =
          res === 'W'
            ? 'bg-emerald-500/18 text-emerald-700 dark:text-emerald-300 border-emerald-500/40'
            : res === 'D'
              ? 'bg-amber-500/18 text-amber-700 dark:text-amber-300 border-amber-500/40'
              : 'bg-rose-500/18 text-rose-700 dark:text-rose-300 border-rose-500/40';
        const letter =
          res === 'W' ? 'W' : res === 'D' ? (lang === 'pl' ? 'R' : 'D') : lang === 'pl' ? 'P' : 'L';
        return (
          <span
            key={idx}
            className={`w-4 h-4 sm:w-5 sm:h-5 rounded-full border font-mono-num text-[8.5px] sm:text-[10px] font-bold inline-flex items-center justify-center shrink-0 ${cls}`}
          >
            {letter}
          </span>
        );
      })}
    </div>
  );
}

function DualFormTrendSparkline({
  homeName,
  awayName,
  homeForm,
  awayForm,
  title,
  subtitle,
  ptsUnit,
}: {
  homeName: string;
  awayName: string;
  homeForm: FormResult[];
  awayForm: FormResult[];
  title: string;
  subtitle: string;
  ptsUnit: string;
}) {
  const homeSummary = computeFormPointsSummary(homeForm);
  const awaySummary = computeFormPointsSummary(awayForm);
  const width = 260;
  const height = 64;
  const homePts = buildSparklineSvgPoints(homeSummary.series, width, height, 10, 10);
  const awayPts = buildSparklineSvgPoints(awaySummary.series, width, height, 10, 10);

  const toPolyline = (pts: Array<{ x: number; y: number }>) =>
    pts.map((p) => `${p.x},${p.y}`).join(' ');

  return (
    <div
      data-testid="h2h-form-sparkline"
      className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white/65 dark:bg-white/[0.025] p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-bold text-[#1D1D1F] dark:text-white">
            {title}
          </h4>
          <p className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93]">
            {subtitle}
          </p>
        </div>
        <div className="flex items-center gap-3 text-[11px] font-mono-num tabular-nums">
          <span className="inline-flex items-center gap-1.5 font-bold text-[#0A84FF]">
            <span className="w-2 h-2 rounded-full bg-[#0A84FF]" aria-hidden="true" />
            <span className="truncate max-w-[96px]">{homeName}</span>
            <span>
              {homeSummary.points}/{homeSummary.maxPoints} {ptsUnit}
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5 font-bold text-[#9A5B00] dark:text-[#FFB340]">
            <span className="w-2 h-2 rounded-full bg-[#FFB340]" aria-hidden="true" />
            <span className="truncate max-w-[96px]">{awayName}</span>
            <span>
              {awaySummary.points}/{awaySummary.maxPoints} {ptsUnit}
            </span>
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-[68px] overflow-visible"
        role="img"
        aria-label={`${title}: ${homeName} ${homeSummary.points} vs ${awayName} ${awaySummary.points}`}
      >
        <line
          x1="10"
          y1="10"
          x2={width - 10}
          y2="10"
          stroke="currentColor"
          strokeOpacity="0.08"
          strokeDasharray="3 3"
        />
        <line
          x1="10"
          y1={height / 2}
          x2={width - 10}
          y2={height / 2}
          stroke="currentColor"
          strokeOpacity="0.08"
          strokeDasharray="3 3"
        />
        <line
          x1="10"
          y1={height - 10}
          x2={width - 10}
          y2={height - 10}
          stroke="currentColor"
          strokeOpacity="0.12"
        />

        <polyline
          fill="none"
          stroke="#FFB340"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={toPolyline(awayPts)}
        />
        {awayPts.map((pt, idx) => (
          <circle key={`away-pt-${idx}`} cx={pt.x} cy={pt.y} r="3" fill="#FFB340" />
        ))}

        <polyline
          fill="none"
          stroke="#0A84FF"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={toPolyline(homePts)}
        />
        {homePts.map((pt, idx) => (
          <circle key={`home-pt-${idx}`} cx={pt.x} cy={pt.y} r="3" fill="#0A84FF" />
        ))}
      </svg>
    </div>
  );
}

function resolvePickOddsTier(
  market: MarketValuePick,
  analytics: MatchMathAnalytics
): 'bookmaker' | 'espn' | 'baseline' {
  if (market.oddsSource === 'bookmaker') return 'bookmaker';
  if (market.oddsSource === 'espn') return 'espn';
  if (
    analytics.oddsSource === 'bookmaker' &&
    (market.marketType === '1x2' || market.marketType === 'double-chance')
  ) {
    return 'bookmaker';
  }
  if (
    analytics.oddsSource === 'espn' &&
    (market.marketType === '1x2' ||
      market.marketType === 'double-chance' ||
      market.id === 'over-2.5' ||
      market.id === 'under-2.5')
  ) {
    return 'espn';
  }
  return 'baseline';
}

export function MatchAnalyticsModal({
  pick,
  analytics,
  isLoadingDeep,
  lang,
  nowMs,
  initialTab,
  onClose,
  onRefreshDeep,
  onOpenStudio,
  slipLegs = [],
  onToggleSlipLeg,
  customGoalSiteUrl = '',
  onNotify,
  articles = [],
  allPicks = [],
  followedClubIds = [],
  onToggleFollowClub,
  onOpenMatch,
  onOpenArticle,
  isReminderArmed = false,
  onToggleMatchReminder,
}: MatchAnalyticsModalProps) {
  const [activeTab, setActiveTab] = useState<MatchCenterTab>(() =>
    resolveDefaultSheetTab(pick, initialTab)
  );
  const tabButtonRefs = useRef<Partial<Record<MatchCenterTab, HTMLButtonElement | null>>>({});
  const [selectedPlayer, setSelectedPlayer] = useState<PlayerProfileSelection | null>(null);
  const [selectedClub, setSelectedClub] = useState<ClubProfileSelection | null>(null);
  const hasSelectedPlayerRef = useRef(false);
  hasSelectedPlayerRef.current = Boolean(selectedPlayer || selectedClub);
  const [homeAccordionOpen, setHomeAccordionOpen] = useState(true);
  const [awayAccordionOpen, setAwayAccordionOpen] = useState(true);
  const [liveSummary, setLiveSummary] = useState<LiveEspnSummarySnapshot | null>(null);
  const [isLoadingLiveSummary, setIsLoadingLiveSummary] = useState(false);
  const [liveSummaryDone, setLiveSummaryDone] = useState(false);
  const [liveRefreshNonce, setLiveRefreshNonce] = useState(0);

  useEffect(() => {
    if (pick?.id) {
      setActiveTab(resolveDefaultSheetTab(pick, initialTab));
      setSelectedPlayer(null);
      setSelectedClub(null);
      setHomeAccordionOpen(true);
      setAwayAccordionOpen(true);
      setLiveSummary(null);
      setLiveSummaryDone(false);
    }
  }, [pick?.id, pick?.matchState, initialTab]);

  // Direct ESPN summary fetch for LIVE (in) and FINISHED (post) matches — AbortController + sequence guard + non-overlapping 30s live poll
  const liveSummarySeqRef = useRef(0);
  useEffect(() => {
    if (!pick) return;
    const isLiveOrFinished = pick.matchState === 'in' || pick.matchState === 'post';
    const resolvedSlug =
      pick.espnLeagueSlug || LEAGUES_BY_ID[pick.leagueId]?.espnSlug || '';
    if (!isLiveOrFinished || !resolvedSlug || !pick.matchExternalId) {
      setLiveSummaryDone(true);
      setIsLoadingLiveSummary(false);
      return;
    }

    const controller = new AbortController();
    const effectSeq = ++liveSummarySeqRef.current;
    let pollInFlight = false;
    const slug = resolvedSlug;
    const eventId = pick.matchExternalId;
    const meta = {
      homeTeamId: pick.homeTeamEspnId ?? '',
      awayTeamId: pick.awayTeamEspnId ?? '',
      homeTeamName: pick.homeTeamName ?? pick.homeClubId,
      awayTeamName: pick.awayTeamName ?? pick.awayClubId,
    };

    const runFetch = async (showSpinner: boolean) => {
      if (controller.signal.aborted || liveSummarySeqRef.current !== effectSeq) {
        return;
      }
      if (!showSpinner && pollInFlight) return;
      pollInFlight = true;
      if (showSpinner) setIsLoadingLiveSummary(true);
      try {
        const snapshot = await fetchLiveEspnMatchSummary(
          slug,
          eventId,
          meta,
          controller.signal
        );
        if (!controller.signal.aborted && liveSummarySeqRef.current === effectSeq) {
          if (snapshot) {
            setLiveSummary(snapshot);
          }
          setLiveSummaryDone(true);
        }
      } catch (err) {
        if (
          controller.signal.aborted ||
          liveSummarySeqRef.current !== effectSeq ||
          isAbortError(err)
        ) {
          return;
        }
      } finally {
        pollInFlight = false;
        if (
          !controller.signal.aborted &&
          liveSummarySeqRef.current === effectSeq &&
          showSpinner
        ) {
          setIsLoadingLiveSummary(false);
        }
      }
    };

    void runFetch(true);

    if (pick.matchState === 'in') {
      const intervalId = window.setInterval(() => {
        if (!document.hidden && !pollInFlight) {
          void runFetch(false);
        }
      }, 30_000);
      return () => {
        controller.abort();
        window.clearInterval(intervalId);
      };
    }

    return () => {
      controller.abort();
    };
  }, [
    pick?.id,
    pick?.matchState,
    pick?.espnLeagueSlug,
    pick?.matchExternalId,
    pick?.homeTeamEspnId,
    pick?.awayTeamEspnId,
    pick?.homeTeamName,
    pick?.awayTeamName,
    pick?.homeClubId,
    pick?.awayClubId,
    liveRefreshNonce,
  ]);

  const [verifiedHighlight, setVerifiedHighlight] =
    useState<VerifiedMatchHighlight | null>(null);
  const [isHighlightPlayerOpen, setIsHighlightPlayerOpen] = useState(false);
  const [isSharingStory, setIsSharingStory] = useState(false);

  // Fetch verified men's highlights ONLY for FINISHED ('post') matches (AbortController + sequence guarded)
  const isFinishedMatch = (liveSummary?.matchState ?? pick?.matchState) === 'post';
  const highlightsSeqRef = useRef(0);
  useEffect(() => {
    setVerifiedHighlight(null);
    setIsHighlightPlayerOpen(false);
    if (!pick || !isFinishedMatch) return;

    const homeResolved = resolveClubDisplay(
      pick.homeClubId,
      pick.homeTeamName,
      CLUBS_BY_ID,
      lang
    );
    const awayResolved = resolveClubDisplay(
      pick.awayClubId,
      pick.awayTeamName,
      CLUBS_BY_ID,
      lang
    );
    const homeCandidates = [pick.homeTeamName, homeResolved.name].filter(
      (n): n is string => Boolean(n && n.trim())
    );
    const awayCandidates = [pick.awayTeamName, awayResolved.name].filter(
      (n): n is string => Boolean(n && n.trim())
    );

    const controller = new AbortController();
    const seq = ++highlightsSeqRef.current;
    void fetchVerifiedHighlightsCached()
      .then((items) => {
        if (
          controller.signal.aborted ||
          highlightsSeqRef.current !== seq ||
          items.length === 0
        ) {
          return;
        }
        const found = findVerifiedHighlightForFixture(
          items,
          homeCandidates,
          awayCandidates
        );
        if (!controller.signal.aborted && highlightsSeqRef.current === seq) {
          setVerifiedHighlight(found);
        }
      })
      .catch(() => {
        // Ignore transient highlights lookup error
      });

    return () => {
      controller.abort();
    };
  }, [
    pick?.id,
    pick?.homeClubId,
    pick?.awayClubId,
    pick?.homeTeamName,
    pick?.awayTeamName,
    isFinishedMatch,
    lang,
  ]);

  useEffect(() => {
    if (!pick) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !hasSelectedPlayerRef.current) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [pick, onClose]);

  const homeStreaks = useMemo(() => {
    if (!analytics) return [];
    return analytics.teamStreaks.filter((st) => st.teamSide === 'home');
  }, [analytics]);

  const awayStreaks = useMemo(() => {
    if (!analytics) return [];
    return analytics.teamStreaks.filter((st) => st.teamSide === 'away');
  }, [analytics]);

  const groupedTeamPicks = useMemo(() => {
    if (!analytics) {
      return {
        resultDc: [] as MarketValuePick[],
        goalsBtts: [] as MarketValuePick[],
        cornersCards: [] as MarketValuePick[],
      };
    }
    const resultDc: MarketValuePick[] = [];
    const goalsBtts: MarketValuePick[] = [];
    const cornersCards: MarketValuePick[] = [];

    for (const m of analytics.markets) {
      if (m.marketType === '1x2' || m.marketType === 'double-chance') {
        resultDc.push(m);
      } else if (
        m.marketType === 'over25' ||
        m.marketType === 'under25' ||
        m.marketType === 'btts'
      ) {
        goalsBtts.push(m);
      } else if (m.marketType === 'corners' || m.marketType === 'cards') {
        cornersCards.push(m);
      }
    }
    return { resultDc, goalsBtts, cornersCards };
  }, [analytics]);

  if (!pick || !analytics) return null;

  const t = TRANSLATIONS[lang];
  const ms = t.matchSheet;
  const tb = t.topBets;
  const home = resolveClubDisplay(pick.homeClubId, pick.homeTeamName, CLUBS_BY_ID, lang);
  const away = resolveClubDisplay(pick.awayClubId, pick.awayTeamName, CLUBS_BY_ID, lang);
  const effectiveMatchState = liveSummary?.matchState ?? pick.matchState;
  const effectiveHomeScore = liveSummary?.homeScore ?? pick.homeScore;
  const effectiveAwayScore = liveSummary?.awayScore ?? pick.awayScore;
  const effectiveLiveClock = liveSummary?.liveClock ?? pick.liveClock;
  const isLiveOrFinished =
    effectiveMatchState === 'in' || effectiveMatchState === 'post';

  const resolvedLiveStats: MatchLiveStatRow[] =
    liveSummary && liveSummary.liveStats.length > 0
      ? liveSummary.liveStats
      : analytics.liveStats ?? [];

  const resolvedKeyEvents: MatchKeyEvent[] =
    liveSummary && liveSummary.keyEvents.length > 0
      ? liveSummary.keyEvents
      : analytics.keyEvents && analytics.keyEvents.length > 0
        ? analytics.keyEvents
        : (analytics.goalEvents ?? []).map((g) => ({
            id: g.id,
            type: 'goal' as const,
            minute: g.minute,
            playerName: g.scorerName,
            teamSide: g.teamSide,
            teamName: g.teamName,
            isPenalty: g.isPenalty,
            isOwnGoal: g.isOwnGoal,
            detail: g.detail,
          }));

  const resolvedLineups: MatchLineupsData | undefined = (() => {
    const base = analytics.lineups;
    const baseHasStarters =
      (base?.home.starters.length ?? 0) >= 7 || (base?.away.starters.length ?? 0) >= 7;
    if (base && baseHasStarters) return base;

    const liveRoster = liveSummary?.rosterPlayers;
    if (liveRoster) {
      const homeStarters = liveRoster.home.filter((p) => p.starter);
      const homeBench = liveRoster.home.filter((p) => !p.starter);
      const awayStarters = liveRoster.away.filter((p) => p.starter);
      const awayBench = liveRoster.away.filter((p) => !p.starter);
      if (homeStarters.length >= 7 || awayStarters.length >= 7) {
        return {
          isOfficial: true,
          home: {
            teamSide: 'home',
            teamName: home.name,
            teamLogoUrl: pick.homeLogoUrl,
            formation: base?.home.formation || '4-3-3',
            coach: base?.home.coach,
            isOfficial: homeStarters.length >= 7,
            starters: homeStarters,
            bench: homeBench,
          },
          away: {
            teamSide: 'away',
            teamName: away.name,
            teamLogoUrl: pick.awayLogoUrl,
            formation: base?.away.formation || '4-3-3',
            coach: base?.away.coach,
            isOfficial: awayStarters.length >= 7,
            starters: awayStarters,
            bench: awayBench,
          },
          injuries: base?.injuries ?? [],
        };
      }
    }
    return base;
  })();

  const hasLineupStarters =
    (resolvedLineups?.home.starters.length ?? 0) >= 7 ||
    (resolvedLineups?.away.starters.length ?? 0) >= 7;
  const hasLineupInjuries = (resolvedLineups?.injuries.length ?? 0) > 0;
  const hasRealPreMatchStats =
    analytics.comparison.homeSampleSize > 0 && analytics.comparison.awaySampleSize > 0;

  const visibleTabs: Array<{
    id: MatchCenterTab;
    label: string;
    icon: typeof LayoutGrid;
    badgeCount?: number;
  }> = [
    {
      id: 'overview',
      label: lang === 'pl' ? 'Przegląd' : 'Overview',
      icon: LayoutGrid,
    },
    ...(resolvedKeyEvents.length > 0
      ? [
          {
            id: 'timeline' as const,
            label: lang === 'pl' ? 'Oś czasu' : 'Timeline',
            icon: Activity,
            badgeCount: resolvedKeyEvents.length,
          },
        ]
      : []),
    ...(hasLineupStarters ||
    hasLineupInjuries ||
    effectiveMatchState === 'pre' ||
    isLoadingDeep ||
    isLoadingLiveSummary
      ? [
          {
            id: 'lineups' as const,
            label: lang === 'pl' ? 'Składy' : 'Lineups',
            icon: Users,
          },
        ]
      : []),
    ...(resolvedLiveStats.length > 0 ||
    hasRealPreMatchStats ||
    (isLiveOrFinished && isLoadingLiveSummary)
      ? [
          {
            id: 'stats' as const,
            label: lang === 'pl' ? 'Statystyki' : 'Stats',
            icon: BarChart3,
          },
        ]
      : []),
  ];

  const effectiveActiveTab: MatchCenterTab = visibleTabs.some(
    (tab) => tab.id === activeTab
  )
    ? activeTab
    : 'overview';

  const selectTab = (nextTab: MatchCenterTab, focusBtn = false) => {
    setActiveTab(nextTab);
    const btn = tabButtonRefs.current[nextTab];
    if (btn) {
      if (focusBtn) btn.focus();
      btn.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  };

  const handleTabListKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const idx = visibleTabs.findIndex((tab) => tab.id === effectiveActiveTab);
    if (idx === -1 || visibleTabs.length <= 1) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      selectTab(visibleTabs[(idx + 1) % visibleTabs.length].id, true);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      selectTab(
        visibleTabs[(idx - 1 + visibleTabs.length) % visibleTabs.length].id,
        true
      );
    } else if (e.key === 'Home') {
      e.preventDefault();
      selectTab(visibleTabs[0].id, true);
    } else if (e.key === 'End') {
      e.preventDefault();
      selectTab(visibleTabs[visibleTabs.length - 1].id, true);
    }
  };

  const handleOpenPlayerProfile = (args: {
    playerName: string;
    athleteId?: string;
    teamSide: 'home' | 'away';
    fallbackPlayer?: MatchLineupPlayer;
  }) => {
    const { playerName, athleteId, teamSide, fallbackPlayer } = args;
    const liveSideRoster = liveSummary?.rosterPlayers?.[teamSide] ?? [];
    const lineupSide = resolvedLineups?.[teamSide];
    const lineupSideRoster = lineupSide
      ? [...lineupSide.starters, ...lineupSide.bench]
      : [];

    const effectiveLookupId = athleteId ?? fallbackPlayer?.athleteId;
    const liveMatch = liveSideRoster.find((p) =>
      playerMatchesLookup(p, playerName, effectiveLookupId)
    );
    const lineupMatch = lineupSideRoster.find((p) =>
      playerMatchesLookup(p, playerName, effectiveLookupId)
    );

    const resolvedName =
      liveMatch?.name || lineupMatch?.name || fallbackPlayer?.name || playerName;
    const resolvedShortName =
      liveMatch?.shortName || lineupMatch?.shortName || fallbackPlayer?.shortName;
    const resolvedAthleteId =
      liveMatch?.athleteId || lineupMatch?.athleteId || effectiveLookupId;
    const resolvedHeadshot =
      liveMatch?.headshotUrl ||
      lineupMatch?.headshotUrl ||
      fallbackPlayer?.headshotUrl;
    const resolvedMatchStats =
      liveMatch?.matchStats ??
      lineupMatch?.matchStats ??
      fallbackPlayer?.matchStats;

    // Cross-check real match events on the same team side for goals, assists, cards, and subs
    let eventGoals = 0;
    let eventAssists = 0;
    let eventYellow = false;
    let eventRed = false;
    let subInMinute: string | undefined;
    let subOutMinute: string | undefined;

    const syntheticCandidate: MatchLineupPlayer = {
      id: resolvedAthleteId || resolvedName,
      athleteId: resolvedAthleteId,
      name: resolvedName,
      shortName: resolvedShortName || resolvedName,
      jersey: liveMatch?.jersey || lineupMatch?.jersey || fallbackPlayer?.jersey || '',
      position:
        liveMatch?.position || lineupMatch?.position || fallbackPlayer?.position || 'MID',
      starter: Boolean(
        liveMatch?.starter ?? lineupMatch?.starter ?? fallbackPlayer?.starter ?? true
      ),
    };

    for (const ev of resolvedKeyEvents) {
      if (ev.teamSide !== teamSide) continue;
      if (
        ev.type === 'goal' &&
        !ev.isOwnGoal &&
        playerMatchesLookup(syntheticCandidate, ev.playerName, ev.playerId)
      ) {
        eventGoals += 1;
      }
      if (
        ev.type === 'goal' &&
        ev.assistPlayerName &&
        playerMatchesLookup(
          syntheticCandidate,
          ev.assistPlayerName,
          ev.assistPlayerId
        )
      ) {
        eventAssists += 1;
      }
      if (
        ev.type === 'yellow-card' &&
        playerMatchesLookup(syntheticCandidate, ev.playerName, ev.playerId)
      ) {
        eventYellow = true;
      }
      if (
        ev.type === 'red-card' &&
        playerMatchesLookup(syntheticCandidate, ev.playerName, ev.playerId)
      ) {
        eventRed = true;
      }
      if (ev.type === 'substitution') {
        if (
          !subInMinute &&
          playerMatchesLookup(syntheticCandidate, ev.playerName, ev.playerId)
        ) {
          subInMinute = ev.minute;
        }
        if (
          !subOutMinute &&
          ev.secondaryPlayerName &&
          playerMatchesLookup(
            syntheticCandidate,
            ev.secondaryPlayerName,
            ev.secondaryPlayerId
          )
        ) {
          subOutMinute = ev.minute;
        }
      }
    }

    const statsGoals = resolvedMatchStats?.goals ?? 0;
    const statsAssists = resolvedMatchStats?.assists ?? 0;

    setSelectedPlayer({
      athleteId: resolvedAthleteId,
      name: resolvedName,
      shortName: resolvedShortName,
      teamSide,
      club: teamSide === 'home' ? home : away,
      clubLogoUrl: teamSide === 'home' ? pick.homeLogoUrl : pick.awayLogoUrl,
      jersey:
        liveMatch?.jersey || lineupMatch?.jersey || fallbackPlayer?.jersey || undefined,
      position:
        liveMatch?.position ||
        lineupMatch?.position ||
        fallbackPlayer?.position ||
        undefined,
      headshotUrl: resolvedHeadshot,
      isCaptain: Boolean(
        liveMatch?.isCaptain || lineupMatch?.isCaptain || fallbackPlayer?.isCaptain
      ),
      matchStats: resolvedMatchStats,
      goals: Math.max(
        liveMatch?.goals ?? 0,
        lineupMatch?.goals ?? 0,
        fallbackPlayer?.goals ?? 0,
        statsGoals,
        eventGoals
      ),
      assists: Math.max(statsAssists, eventAssists),
      yellowCard: Boolean(
        liveMatch?.yellowCard ||
          lineupMatch?.yellowCard ||
          fallbackPlayer?.yellowCard ||
          (resolvedMatchStats?.yellowCards ?? 0) > 0 ||
          eventYellow
      ),
      redCard: Boolean(
        liveMatch?.redCard ||
          lineupMatch?.redCard ||
          fallbackPlayer?.redCard ||
          (resolvedMatchStats?.redCards ?? 0) > 0 ||
          eventRed
      ),
      subInMinute,
      subOutMinute,
    });
  };

  const homeBarColor = resolveClubAccentHex(
    pick.homeClubId,
    home.name,
    home.primaryColor
  );
  const rawAwayBarColor = resolveClubAccentHex(
    pick.awayClubId,
    away.name,
    away.primaryColor
  );
  const awayBarColor =
    rawAwayBarColor.toLowerCase() === homeBarColor.toLowerCase()
      ? '#FFB340'
      : rawAwayBarColor;
  const league = LEAGUES_BY_ID[pick.leagueId];
  const countdown = formatLiveCountdown(
    pick.kickoffIso,
    effectiveMatchState,
    effectiveLiveClock,
    lang,
    nowMs
  );

  const matchLabel = `${home.name} vs ${away.name}`;
  const leagueLabel = league?.name ?? { pl: pick.leagueId, en: pick.leagueId };

  const makeLeg = (
    marketKey: string,
    marketLabel: { pl: string; en: string },
    oddsVal: number,
    hitRatePct?: number
  ): SlipLeg => ({
    id: `${pick.id}::${marketKey}`,
    matchId: pick.id,
    matchLabel,
    leagueLabel,
    marketLabel,
    odds: oddsVal,
    hitRatePct,
    addedAt: new Date().toISOString(),
  });

  const homePointsSummary = computeFormPointsSummary(analytics.homeForm);
  const awayPointsSummary = computeFormPointsSummary(analytics.awayForm);
  const homeGlowRgb = resolveClubColorRgb(
    home.primaryColor,
    home.secondaryColor,
    '10, 132, 255'
  );
  const awayGlowRgb = resolveClubColorRgb(
    away.primaryColor,
    away.secondaryColor,
    '255, 179, 64'
  );

  const sheetHomeScoreNum = isFinishedMatch
    ? parseNumericScore(effectiveHomeScore)
    : null;
  const sheetAwayScoreNum = isFinishedMatch
    ? parseNumericScore(effectiveAwayScore)
    : null;
  const sheetHomeWon =
    sheetHomeScoreNum !== null &&
    sheetAwayScoreNum !== null &&
    sheetHomeScoreNum > sheetAwayScoreNum;
  const sheetAwayWon =
    sheetHomeScoreNum !== null &&
    sheetAwayScoreNum !== null &&
    sheetAwayScoreNum > sheetHomeScoreNum;

  const renderTeamPickRow = (m: MarketValuePick) => {
    const marketLeg = makeLeg(`mkt-${m.id}`, m.label, m.odds, m.hitRatePct);
    const inSlip = isLegInSlip(slipLegs, marketLeg.id);
    const oddsTier = resolvePickOddsTier(m, analytics);
    const outcome = isFinishedMatch
      ? evaluateBetOutcome(
          m.label.pl || m.label.en,
          effectiveHomeScore,
          effectiveAwayScore,
          home.name,
          away.name
        )
      : 'unknown';

    return (
      <div
        key={m.id}
        data-testid="sheet-team-pick-row"
        data-pick-outcome={outcome}
        className={`px-3.5 sm:px-4 py-3 flex items-center justify-between gap-3 transition-colors ${
          outcome === 'won'
            ? 'bg-emerald-500/[0.06] dark:bg-emerald-500/[0.07]'
            : outcome === 'lost'
              ? 'bg-rose-500/[0.05] dark:bg-rose-500/[0.06]'
              : ''
        }`}
      >
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <span className="text-xs sm:text-sm font-bold text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
              {m.label[lang]}
            </span>
            {outcome === 'won' && (
              <span
                data-testid="sheet-pick-outcome-won"
                className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-[10px] font-bold text-emerald-700 dark:text-emerald-400 whitespace-nowrap shrink-0"
              >
                ✓ {lang === 'pl' ? 'Trafiony' : 'Won'}
              </span>
            )}
            {outcome === 'lost' && (
              <span
                data-testid="sheet-pick-outcome-lost"
                className="inline-flex items-center px-2 py-0.5 rounded-full bg-rose-500/15 border border-rose-500/35 text-[10px] font-bold text-rose-700 dark:text-rose-400 whitespace-nowrap shrink-0"
              >
                ✕ {lang === 'pl' ? 'Pudło' : 'Lost'}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-[#6E6E73] dark:text-[#8E8E93] font-mono-num tabular-nums">
            <span
              className={
                m.hitRatePct >= 75
                  ? 'font-semibold text-[#1C8D3E] dark:text-[#30D158]'
                  : ''
              }
            >
              {t.stats.chanceShort} {m.hitRatePct}%
            </span>
            {m.sampleText && (
              <>
                <span aria-hidden="true">·</span>
                <span>{m.sampleText}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>
              {oddsTier === 'bookmaker'
                ? tb.bookmakerOddsTag
                : oddsTier === 'espn'
                  ? tb.marketOddsTag
                  : tb.estimatedOddsTag}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            className={`px-2.5 py-1 rounded-xl border font-mono-num tabular-nums text-xs sm:text-sm font-extrabold ${
              outcome === 'won'
                ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
                : outcome === 'lost'
                  ? 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300'
                  : 'bg-black/[0.05] dark:bg-white/[0.07] border-black/[0.06] dark:border-white/[0.09] text-[#1D1D1F] dark:text-white'
            }`}
          >
            {m.odds.toFixed(2)}
          </span>
          {onToggleSlipLeg && (
            <button
              type="button"
              data-testid="sheet-add-market-to-slip"
              onClick={() => onToggleSlipLeg(marketLeg)}
              aria-pressed={inSlip}
              aria-label={`${inSlip ? ms.addedToSlip : ms.addToSlip}: ${m.label[lang]}`}
              className={`inline-flex items-center gap-1 h-8 px-2.5 sm:px-3 rounded-full text-[11px] font-bold transition-[transform,background-color,color] duration-150 cursor-pointer whitespace-nowrap shrink-0 active:scale-[0.97] ${
                inSlip
                  ? 'bg-[#30D158] text-[#050507]'
                  : 'bg-[#0A84FF] hover:bg-[#0071E3] text-white'
              }`}
            >
              {inSlip ? (
                <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>
                {inSlip ? ms.addedToSlip : ms.addToSlip.replace(/^\+\s*/, '')}
              </span>
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-5 bg-black/60 backdrop-blur-md ios-backdrop-enter"
      role="dialog"
      aria-modal="true"
      aria-labelledby="match-sheet-title"
      data-testid="match-analytics-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="ios-sheet-enter relative w-full max-w-[calc(100vw-24px)] sm:max-w-3xl max-h-[90dvh] sm:max-h-[88dvh] flex flex-col rounded-[26px] sm:rounded-[28px] bg-[#F5F5F7]/96 dark:bg-[#12131A]/96 backdrop-blur-2xl border border-black/[0.08] dark:border-white/[0.11] shadow-[0_32px_96px_rgba(0,0,0,0.5)] overflow-hidden">
        {/* Mobile iOS Bottom-Sheet Drag Handle */}
        <div
          className="sm:hidden flex justify-center pt-2.5 pb-0.5 shrink-0"
          aria-hidden="true"
        >
          <span
            data-testid="sheet-drag-handle"
            className="w-10 h-1 rounded-full bg-black/20 dark:bg-white/20"
          />
        </div>

        {/* Sticky Clean Broadcast Match Sheet Header with Dual Stationary Home/Away Ambient Club Glows */}
        <div className="relative overflow-hidden px-4 sm:px-7 pt-3 sm:pt-5 pb-4 border-b border-black/[0.06] dark:border-white/[0.08] space-y-4 shrink-0">
          <div
            aria-hidden="true"
            data-testid="match-sheet-ambient-glow"
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundImage: `radial-gradient(ellipse 56% 120% at 16% 42%, rgba(${homeGlowRgb}, 0.12) 0%, transparent 70%), radial-gradient(ellipse 56% 120% at 84% 42%, rgba(${awayGlowRgb}, 0.12) 0%, transparent 70%)`,
            }}
          />
          {/* Meta row + Actions */}
          <div className="relative z-10 flex items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 min-w-0 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#0A84FF] truncate">
                <LeagueLogo
                  leagueId={pick.leagueId}
                  logoUrl={pick.leagueLogoUrl}
                  name={league?.name[lang]}
                  size="xs"
                />
                <span className="truncate">{league?.name[lang] ?? pick.leagueId}</span>
              </span>
              <span className="text-black/20 dark:text-white/20" aria-hidden="true">
                ·
              </span>
              <span className="font-mono-num tabular-nums text-[#515154] dark:text-[#A1A1AA]">
                {pick.kickoff[lang]}
              </span>
              {analytics.isHotMatch && (
                <span
                  data-testid="sheet-hot-match-badge"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#D70039] dark:text-[#FF6482]"
                >
                  <span className="text-black/20 dark:text-white/20" aria-hidden="true">
                    ·
                  </span>
                  <Flame className="w-3 h-3" aria-hidden="true" />
                  <span>{t.stats.hotMatchBadge}</span>
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {isLiveOrFinished &&
                (() => {
                  const headerGoalsHref = buildGoalSiteMatchUrl(
                    customGoalSiteUrl,
                    home.name,
                    away.name
                  );
                  if (!headerGoalsHref) return null;
                  return (
                    <a
                      href={headerGoalsHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-testid="match-header-goals-bridge"
                      onClick={() => {
                        const phrase = buildGoalSiteSearchPhrase({
                          homeTeamName: home.name,
                          awayTeamName: away.name,
                        });
                        void copyGoalSearchPhraseSafely(phrase);
                        onNotify?.(
                          getGoalBridgeToastMessage(lang, customGoalSiteUrl),
                          'sapphire'
                        );
                      }}
                      className="h-8 sm:h-9 px-2.5 sm:px-3 rounded-full bg-black/[0.045] hover:bg-[#30D158]/18 dark:bg-white/[0.07] dark:hover:bg-[#30D158]/20 border border-black/[0.07] dark:border-white/[0.11] hover:border-[#30D158]/40 text-[#147A31] dark:text-[#30D158] inline-flex items-center gap-1.5 text-[11px] font-bold transition-all duration-150 active:scale-[0.97] whitespace-nowrap shrink-0"
                    >
                      <Play className="w-2.5 h-2.5 fill-current shrink-0" aria-hidden="true" />
                      <span>{lang === 'pl' ? 'Gole wideo ↗' : 'Goal clips ↗'}</span>
                    </a>
                  );
                })()}
              <button
                type="button"
                onClick={() => onOpenStudio({ type: 'pick', data: pick })}
                aria-label={t.stats.studioBtn}
                title={t.stats.studioBtn}
                className="h-8 sm:h-9 px-2.5 sm:px-3 rounded-full bg-black/[0.05] dark:bg-white/[0.08] hover:bg-[#0A84FF] hover:text-white text-[#515154] dark:text-[#D1D1D6] inline-flex items-center gap-1 text-[11px] font-semibold transition-all duration-150 active:scale-[0.97] cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">IG/TT</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onRefreshDeep(pick);
                  setLiveRefreshNonce((n) => n + 1);
                }}
                disabled={isLoadingDeep || isLoadingLiveSummary}
                aria-label={ms.refresh}
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-black/[0.05] dark:bg-white/[0.08] hover:bg-black/[0.09] dark:hover:bg-white/[0.14] text-[#515154] dark:text-[#D1D1D6] inline-flex items-center justify-center transition-all duration-150 active:scale-[0.97] cursor-pointer disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-4 h-4 ${isLoadingDeep || isLoadingLiveSummary ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label={ms.close}
                data-testid="close-match-sheet"
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-black/[0.05] dark:bg-white/[0.08] hover:bg-black/[0.09] dark:hover:bg-white/[0.14] text-[#1D1D1F] dark:text-[#F5F5F7] inline-flex items-center justify-center transition-all duration-150 active:scale-[0.97] cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Teams Scoreboard */}
          <div className="relative z-10 space-y-2 sm:space-y-0">
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4">
              <div
                className={`flex flex-col items-start gap-1.5 min-w-0 transition-opacity ${
                  sheetAwayWon ? 'opacity-65' : ''
                }`}
              >
                <button
                  type="button"
                  data-testid="match-header-home-club-btn"
                  onClick={() =>
                    setSelectedClub({
                      clubId: home.id,
                      teamId: pick.homeTeamEspnId,
                      name: home.name,
                      shortName: home.shortName,
                      logoUrl: pick.homeLogoUrl,
                      leagueId: pick.leagueId,
                      leagueName: league?.name[lang],
                      leagueLogoUrl: pick.leagueLogoUrl,
                      form: analytics.homeForm,
                      primaryColor: home.primaryColor,
                      secondaryColor: home.secondaryColor,
                    })
                  }
                  aria-label={`${lang === 'pl' ? 'Profil klubu' : 'Club profile'}: ${home.name}`}
                  className="group flex items-center gap-1.5 sm:gap-2.5 min-w-0 max-w-full rounded-xl px-1 py-0.5 -ml-1 hover:bg-black/[0.045] dark:hover:bg-white/[0.07] transition-colors text-left cursor-pointer active:scale-[0.98]"
                >
                  <ClubCrest club={home} logoUrl={pick.homeLogoUrl} size="md" />
                  <h2
                    id="match-sheet-title"
                    className={`font-display text-[14.5px] sm:text-xl truncate group-hover:text-[#0A84FF] dark:group-hover:text-[#5AC8FA] transition-colors ${
                      sheetHomeWon
                        ? 'font-extrabold text-[#1D1D1F] dark:text-white'
                        : 'font-bold text-[#1D1D1F] dark:text-[#F5F5F7]'
                    }`}
                  >
                    {home.name}
                  </h2>
                </button>
                <div className="hidden sm:block">
                  <SheetFormDots form={analytics.homeForm} lang={lang} />
                </div>
              </div>

              <div className="flex flex-col items-center justify-center px-1 sm:px-3 text-center shrink-0">
                {isLiveOrFinished ? (
                  <>
                    <span className="inline-flex items-center gap-1.5 font-mono-num tabular-nums text-xl sm:text-[28px] leading-none font-extrabold tracking-tight text-[#1D1D1F] dark:text-white whitespace-nowrap">
                      <span className={sheetAwayWon ? 'opacity-55 font-bold' : ''}>
                        {effectiveHomeScore ?? '0'}
                      </span>
                      <span className="opacity-45 font-semibold">:</span>
                      <span className={sheetHomeWon ? 'opacity-55 font-bold' : ''}>
                        {effectiveAwayScore ?? '0'}
                      </span>
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 text-[10px] font-bold mt-1 whitespace-nowrap font-mono-num tabular-nums ${
                        effectiveMatchState === 'in' ? 'text-[#FF375F]' : 'text-[#86868B]'
                      }`}
                    >
                      {effectiveMatchState === 'in' && (
                        <span className="relative flex h-2 w-2 shrink-0">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#FF375F] opacity-75" />
                          <span className="relative inline-flex rounded-full h-2 w-2 bg-[#FF375F]" />
                        </span>
                      )}
                      <span>{countdown.label}</span>
                      {(() => {
                        const cupDetail = formatCupScoreDetail({
                          statusDetail: pick.statusDetail,
                          homeShootoutScore: pick.homeShootoutScore,
                          awayShootoutScore: pick.awayShootoutScore,
                          isExtraTime: pick.isExtraTime,
                          isPenalties: pick.isPenalties,
                          lang,
                        });
                        if (!cupDetail) return null;
                        return (
                          <span
                            data-testid="sheet-cup-score-detail"
                            className="text-[#9A5B00] dark:text-[#FFB340] font-extrabold"
                          >
                            {cupDetail}
                          </span>
                        );
                      })()}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="font-display font-bold text-xs sm:text-sm text-[#86868B]">vs</span>
                    <span className="hidden sm:inline font-mono-num tabular-nums text-[11px] font-semibold text-[#0A84FF] mt-0.5 whitespace-nowrap">
                      {countdown.label}
                    </span>
                  </>
                )}
                {pick.venue && (
                  <span className="hidden sm:inline-flex items-center gap-1 text-[10px] text-[#86868B] mt-1 max-w-[160px] truncate">
                    <MapPin className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{pick.venue}</span>
                  </span>
                )}
              </div>

              <div
                className={`flex flex-col items-end gap-1.5 min-w-0 transition-opacity ${
                  sheetHomeWon ? 'opacity-65' : ''
                }`}
              >
                <button
                  type="button"
                  data-testid="match-header-away-club-btn"
                  onClick={() =>
                    setSelectedClub({
                      clubId: away.id,
                      teamId: pick.awayTeamEspnId,
                      name: away.name,
                      shortName: away.shortName,
                      logoUrl: pick.awayLogoUrl,
                      leagueId: pick.leagueId,
                      leagueName: league?.name[lang],
                      leagueLogoUrl: pick.leagueLogoUrl,
                      form: analytics.awayForm,
                      primaryColor: away.primaryColor,
                      secondaryColor: away.secondaryColor,
                    })
                  }
                  aria-label={`${lang === 'pl' ? 'Profil klubu' : 'Club profile'}: ${away.name}`}
                  className="group flex items-center justify-end gap-1.5 sm:gap-2.5 min-w-0 max-w-full rounded-xl px-1 py-0.5 -mr-1 hover:bg-black/[0.045] dark:hover:bg-white/[0.07] transition-colors text-right cursor-pointer active:scale-[0.98]"
                >
                  <span
                    className={`font-display text-[14.5px] sm:text-xl truncate text-right group-hover:text-[#0A84FF] dark:group-hover:text-[#5AC8FA] transition-colors ${
                      sheetAwayWon
                        ? 'font-extrabold text-[#1D1D1F] dark:text-white'
                        : 'font-bold text-[#1D1D1F] dark:text-[#F5F5F7]'
                    }`}
                  >
                    {away.name}
                  </span>
                  <ClubCrest club={away} logoUrl={pick.awayLogoUrl} size="md" />
                </button>
                <div className="hidden sm:block">
                  <SheetFormDots form={analytics.awayForm} lang={lang} />
                </div>
              </div>
            </div>

            {/* Mobile-only clean 2nd row: Home Form | Countdown | Away Form (zero overlap at 360px) */}
            <div className="sm:hidden flex items-center justify-between gap-1.5 pt-0.5 min-w-0">
              <SheetFormDots form={analytics.homeForm} lang={lang} />
              {!isLiveOrFinished && (
                <span className="font-mono-num tabular-nums text-[10px] font-semibold text-[#0A84FF] whitespace-nowrap shrink-0">
                  {countdown.label}
                </span>
              )}
              <SheetFormDots form={analytics.awayForm} lang={lang} />
            </div>
          </div>

          {/* Compact 1-Line Broadcast TV Hint + 1-Click Calendar Reminder (.ics) / 9:16 Story Result Share Strip */}
          {(() => {
            const tvPl = getCompetitionMeta(pick.leagueId, pick.espnLeagueSlug)?.tvPl;
            const canDownloadIcs =
              !isLiveOrFinished &&
              Boolean(pick.kickoffIso) &&
              !Number.isNaN(Date.parse(pick.kickoffIso ?? ''));
            const canBrowserNotify =
              canDownloadIcs &&
              Boolean(onToggleMatchReminder) &&
              typeof window !== 'undefined' &&
              'Notification' in window;
            const canShareStory = isLiveOrFinished;
            if (!tvPl && !canDownloadIcs && !canShareStory) return null;

            return (
              <div
                data-testid="match-sheet-tv-calendar-strip"
                className="relative z-10 flex flex-wrap items-center justify-between gap-2 text-[11px]"
              >
                <div className="flex items-center gap-2 min-w-0">
                  {tvPl && (
                    <span
                      data-testid="match-sheet-tv-pill"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/[0.045] dark:bg-white/[0.06] border border-black/[0.06] dark:border-white/[0.09] text-[#515154] dark:text-[#D1D1D6] font-semibold truncate max-w-full"
                    >
                      <span aria-hidden="true">📺</span>
                      <span className="truncate">{tvPl}</span>
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {canBrowserNotify && onToggleMatchReminder && (
                    <button
                      type="button"
                      data-testid="match-sheet-notify-btn"
                      aria-pressed={isReminderArmed}
                      aria-label={
                        isReminderArmed
                          ? lang === 'pl'
                            ? `Wyłącz powiadomienie o meczu ${home.name} vs ${away.name}`
                            : `Disable match notification for ${home.name} vs ${away.name}`
                          : lang === 'pl'
                            ? `Włącz powiadomienie o meczu ${home.name} vs ${away.name}`
                            : `Enable match notification for ${home.name} vs ${away.name}`
                      }
                      onClick={() => onToggleMatchReminder(pick)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-semibold transition-all duration-150 active:scale-[0.97] cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A84FF] ${
                        isReminderArmed
                          ? 'bg-[#FFB340]/20 border-[#FFB340]/50 text-[#9A5B00] dark:text-[#FFB340]'
                          : 'bg-black/[0.045] hover:bg-[#0A84FF]/15 dark:bg-white/[0.06] dark:hover:bg-[#0A84FF]/20 border-black/[0.06] dark:border-white/[0.10] hover:border-[#0A84FF]/40 text-[#1D1D1F] dark:text-[#E5E7EB] hover:text-[#0A84FF] dark:hover:text-[#5AC8FA]'
                      }`}
                    >
                      {isReminderArmed ? (
                        <BellRing className="w-3 h-3 shrink-0" aria-hidden="true" />
                      ) : (
                        <Bell className="w-3 h-3 shrink-0" aria-hidden="true" />
                      )}
                      <span>
                        {isReminderArmed
                          ? lang === 'pl'
                            ? 'Alert aktywny'
                            : 'Alert on'
                          : lang === 'pl'
                            ? 'Powiadom'
                            : 'Notify'}
                      </span>
                    </button>
                  )}

                  {canDownloadIcs && (
                    <button
                      type="button"
                      data-testid="match-sheet-ics-btn"
                      onClick={() => {
                        const ok = downloadMatchIcsReminder({
                          matchId: pick.id,
                          homeName: home.name,
                          awayName: away.name,
                          leagueName: league?.name[lang] ?? pick.leagueId,
                          kickoffIso: pick.kickoffIso,
                          venue: pick.venue,
                          tvPl,
                          lang,
                        });
                        if (ok) {
                          onNotify?.(
                            lang === 'pl'
                              ? 'Dodano przypomnienie do kalendarza (.ics)'
                              : 'Calendar reminder downloaded (.ics)',
                            'sapphire'
                          );
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/[0.045] hover:bg-[#0A84FF]/15 dark:bg-white/[0.06] dark:hover:bg-[#0A84FF]/20 border border-black/[0.06] dark:border-white/[0.10] hover:border-[#0A84FF]/40 text-[#1D1D1F] dark:text-[#E5E7EB] hover:text-[#0A84FF] dark:hover:text-[#5AC8FA] font-semibold transition-all duration-150 active:scale-[0.97] cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A84FF]"
                    >
                      <span aria-hidden="true">📅</span>
                      <span>{lang === 'pl' ? 'Kalendarz .ics' : 'Calendar .ics'}</span>
                    </button>
                  )}

                  {canShareStory && (
                    <button
                      type="button"
                      data-testid="match-sheet-share-story-btn"
                      disabled={isSharingStory}
                      aria-label={
                        lang === 'pl' ? 'Udostępnij wynik na Story' : 'Share result to Story'
                      }
                      title={
                        lang === 'pl' ? 'Udostępnij wynik na Story' : 'Share result to Story'
                      }
                      onClick={() => {
                        if (isSharingStory) return;
                        setIsSharingStory(true);
                        const cupDetail = formatCupScoreDetail({
                          statusDetail: pick.statusDetail,
                          homeShootoutScore: pick.homeShootoutScore,
                          awayShootoutScore: pick.awayShootoutScore,
                          isExtraTime: pick.isExtraTime,
                          isPenalties: pick.isPenalties,
                          lang: 'pl',
                        });
                        const storyStatus =
                          effectiveMatchState === 'in'
                            ? effectiveLiveClock && effectiveLiveClock !== "0'"
                              ? `NA ŻYWO · ${effectiveLiveClock.trim()}`
                              : 'NA ŻYWO'
                            : 'KONIEC';
                        const storyDate = formatStoryMatchDatePl(pick.kickoffIso);
                        const qs = new URLSearchParams({
                          mode: 'match-story',
                          home: home.name,
                          away: away.name,
                          homeScore: String(effectiveHomeScore ?? '0'),
                          awayScore: String(effectiveAwayScore ?? '0'),
                          competition: league?.name.pl ?? pick.leagueId,
                          status: storyStatus,
                          homeColor: homeBarColor,
                          awayColor: awayBarColor,
                          ...(cupDetail ? { cupDetail } : {}),
                          ...(storyDate ? { date: storyDate } : {}),
                        });
                        const ogUrl = `/api/og?${qs.toString()}`;

                        void (async () => {
                          try {
                            const res = await fetch(ogUrl);
                            if (!res.ok) throw new Error(`HTTP ${res.status}`);
                            const blob = await res.blob();
                            const file = new File([blob], 'velogoal-wynik.png', {
                              type: blob.type || 'image/png',
                            });

                            if (
                              typeof navigator !== 'undefined' &&
                              typeof navigator.canShare === 'function' &&
                              navigator.canShare({ files: [file] }) &&
                              typeof navigator.share === 'function'
                            ) {
                              try {
                                await navigator.share({
                                  files: [file],
                                  title: `${home.name} ${effectiveHomeScore ?? '0'}:${effectiveAwayScore ?? '0'} ${away.name}`,
                                  text: `${home.name} ${effectiveHomeScore ?? '0'}:${effectiveAwayScore ?? '0'} ${away.name} · velogoal.vercel.app`,
                                });
                                return;
                              } catch (shareErr) {
                                if (
                                  shareErr instanceof Error &&
                                  shareErr.name === 'AbortError'
                                ) {
                                  return;
                                }
                                // Fall through to clean PNG download
                              }
                            }

                            const blobUrl = URL.createObjectURL(blob);
                            const a = document.createElement('a');
                            a.href = blobUrl;
                            a.download = 'velogoal-wynik.png';
                            document.body.appendChild(a);
                            a.click();
                            document.body.removeChild(a);
                            window.setTimeout(() => URL.revokeObjectURL(blobUrl), 10_000);
                            onNotify?.(
                              lang === 'pl'
                                ? 'Pobrano kartę wyniku na Story (velogoal-wynik.png)'
                                : 'Story result card downloaded (velogoal-wynik.png)',
                              'sapphire'
                            );
                          } catch {
                            onNotify?.(
                              lang === 'pl'
                                ? 'Nie udało się wygenerować karty wyniku.'
                                : 'Could not generate result Story card.',
                              'gold'
                            );
                          } finally {
                            setIsSharingStory(false);
                          }
                        })();
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/[0.045] hover:bg-[#0A84FF]/15 dark:bg-white/[0.06] dark:hover:bg-[#0A84FF]/20 border border-black/[0.06] dark:border-white/[0.10] hover:border-[#0A84FF]/40 text-[#1D1D1F] dark:text-[#E5E7EB] hover:text-[#0A84FF] dark:hover:text-[#5AC8FA] font-semibold transition-all duration-150 active:scale-[0.97] cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
                    >
                      {isSharingStory ? (
                        <Loader2 className="w-3 h-3 animate-spin shrink-0" aria-hidden="true" />
                      ) : (
                        <Share2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                      )}
                      <span>{lang === 'pl' ? 'Udostępnij wynik' : 'Share result'}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })()}

          {/* Compact Auto-Hiding Pill Tabs: Przegląd | Oś czasu | Składy | Statystyki */}
          <div
            role="tablist"
            aria-label={lang === 'pl' ? 'Sekcje centrum meczowego' : 'Match center sections'}
            data-testid="match-sheet-tabs"
            onKeyDown={handleTabListKeyDown}
            className="relative z-10 flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5"
          >
            {visibleTabs.map(({ id, label, icon: Icon, badgeCount }) => {
              const active = effectiveActiveTab === id;
              return (
                <button
                  key={id}
                  id={`match-center-tab-${id}`}
                  ref={(el) => {
                    tabButtonRefs.current[id] = el;
                  }}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  tabIndex={active ? 0 : -1}
                  data-testid={`sheet-tab-${id}`}
                  onClick={() => selectTab(id)}
                  className={`relative inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold transition-colors duration-150 active:scale-[0.98] cursor-pointer whitespace-nowrap shrink-0 border ${
                    active
                      ? 'bg-[#0A84FF] border-[#0A84FF] text-white shadow-[0_4px_14px_rgba(10,132,255,0.34)]'
                      : 'bg-black/[0.045] dark:bg-white/[0.06] border-black/[0.06] dark:border-white/[0.09] text-[#515154] dark:text-[#CBD5E1] hover:bg-black/[0.08] dark:hover:bg-white/[0.11] hover:text-[#1D1D1F] dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{label}</span>
                  {typeof badgeCount === 'number' && badgeCount > 0 && (
                    <span
                      className={`font-mono-num tabular-nums text-[10px] px-1.5 py-0.2 rounded-full ${
                        active
                          ? 'bg-white/22 text-white'
                          : 'bg-black/[0.07] dark:bg-white/[0.10] text-[#515154] dark:text-[#94A3B8]'
                      }`}
                    >
                      {badgeCount}
                    </span>
                  )}
                  {active && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-4 bottom-0.5 border-b-2 border-white/85 rounded-full"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Sheet Content */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-7 py-5 space-y-6">
          {isLoadingDeep && (
            <div
              data-testid="sheet-loading-banner"
              aria-busy="true"
              aria-label={ms.loadingDeep}
              className="rounded-2xl bg-white/75 dark:bg-white/[0.035] border border-black/[0.06] dark:border-white/[0.08] px-4 py-3.5 space-y-2.5"
            >
              <span className="sr-only">{ms.loadingDeep}</span>
              <div className="flex items-center justify-between gap-3">
                <Shimmer className="h-3.5 w-48 rounded-full" />
                <Shimmer className="h-4 w-20 rounded-full" />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <Shimmer className="h-9 rounded-xl" />
                <Shimmer className="h-9 rounded-xl" />
                <Shimmer className="h-9 rounded-xl" />
                <Shimmer className="h-9 rounded-xl" />
              </div>
            </div>
          )}

          {/* Verified Men's Match Highlight (FINISHED matches only — renders nothing if unavailable) */}
          {isFinishedMatch &&
            verifiedHighlight &&
            (() => {
              const safeIframeSrc = extractSafeHighlightIframeSrc(
                verifiedHighlight.embedHtml
              );
              if (!safeIframeSrc) return null;
              return (
                <div
                  data-testid="verified-match-highlight-card"
                  className="rounded-2xl bg-white/95 dark:bg-[#10131C]/92 border border-black/[0.07] dark:border-white/[0.09] overflow-hidden"
                >
                  <div className="p-3.5 sm:p-4 flex items-center gap-3.5">
                    {verifiedHighlight.thumbnail && (
                      <div className="relative w-24 sm:w-28 aspect-video rounded-xl overflow-hidden bg-black/80 border border-black/[0.08] dark:border-white/[0.1] shrink-0">
                        <img
                          src={verifiedHighlight.thumbnail}
                          alt={verifiedHighlight.title}
                          loading="lazy"
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute inset-0 bg-black/25 flex items-center justify-center">
                          <span className="w-7 h-7 rounded-full bg-black/65 text-white flex items-center justify-center">
                            <Play className="w-3.5 h-3.5 fill-current ml-0.5" aria-hidden="true" />
                          </span>
                        </span>
                      </div>
                    )}

                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#147A31] dark:text-[#30D158]">
                        {lang === 'pl' ? 'Skrót meczu (Wideo)' : 'Match Highlights (Video)'}
                      </div>
                      <div className="text-xs sm:text-sm font-bold text-[#1D1D1F] dark:text-white truncate">
                        {verifiedHighlight.title}
                      </div>
                      {verifiedHighlight.competition && (
                        <div className="text-[11px] text-[#6E6E73] dark:text-[#8E8E93] truncate">
                          {verifiedHighlight.competition}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      data-testid="toggle-verified-highlight-btn"
                      onClick={() => setIsHighlightPlayerOpen((prev) => !prev)}
                      className="h-9 px-3.5 rounded-full bg-[#30D158]/16 hover:bg-[#30D158]/24 border border-[#30D158]/35 text-[#147A31] dark:text-[#30D158] text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      <Play className="w-3 h-3 fill-current shrink-0" aria-hidden="true" />
                      <span>
                        {isHighlightPlayerOpen
                          ? lang === 'pl'
                            ? 'Ukryj'
                            : 'Hide'
                          : lang === 'pl'
                            ? 'Obejrzyj skrót'
                            : 'Watch highlights'}
                      </span>
                    </button>
                  </div>

                  {isHighlightPlayerOpen && (
                    <div className="px-3.5 sm:px-4 pb-3.5 sm:pb-4">
                      <div className="w-full aspect-video rounded-xl overflow-hidden bg-black border border-white/[0.1]">
                        <iframe
                          src={safeIframeSrc}
                          title={verifiedHighlight.title}
                          className="w-full h-full border-0"
                          sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
                          allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
                          allowFullScreen
                        />
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

          {/* TAB 1: PRZEGLĄD (Form W/R/P & Recent H2H Strip cleanly above Match Insights) */}
          {effectiveActiveTab === 'overview' && (
            <div
              role="tabpanel"
              aria-labelledby="match-center-tab-overview"
              data-testid="sheet-panel-overview"
              className="space-y-6"
            >
              {/* Form (W/R/P emerald/amber/rose pills) & Recent H2H Strip */}
              <MatchCenterOverviewStrip
                lang={lang}
                home={home}
                away={away}
                homeLogoUrl={pick.homeLogoUrl}
                awayLogoUrl={pick.awayLogoUrl}
                homeColor={homeBarColor}
                awayColor={awayBarColor}
                homeForm={analytics.homeForm}
                awayForm={analytics.awayForm}
                h2hRecentMatches={analytics.h2hRecentMatches}
              />

              {/* 1-Click Fan Sentiment Poll (upcoming & live matches only) */}
              {effectiveMatchState !== 'post' && (
                <QuickFanPoll
                  pollId={`match:${pick.id}`}
                  title={lang === 'pl' ? 'Głos kibiców' : 'Fan Vote'}
                  lang={lang}
                  testId="match-fan-poll"
                  options={[
                    {
                      id: 'home',
                      label:
                        lang === 'pl'
                          ? `${home.name} wygra`
                          : `${home.name} wins`,
                      color: homeBarColor,
                    },
                    {
                      id: 'draw',
                      label: lang === 'pl' ? 'Remis' : 'Draw',
                      color: '#94A3B8',
                    },
                    {
                      id: 'away',
                      label:
                        lang === 'pl'
                          ? `${away.name} wygra`
                          : `${away.name} wins`,
                      color: awayBarColor,
                    },
                  ]}
                />
              )}

              {/* Team Picks Section */}
              <section data-testid="sheet-panel-picks" className="space-y-4">
                <div>
                  <h3 className="text-sm font-bold text-[#1D1D1F] dark:text-white">
                    {ms.teamPicksTitle}
                  </h3>
                  <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] mt-0.5">
                    {ms.teamPicksSubtitle}
                  </p>
                </div>

                {/* Group 1: 1X2 & Double Chance */}
                {groupedTeamPicks.resultDc.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#6E6E73] dark:text-[#8E8E93]">
                      {ms.groupResultDc}
                    </h4>
                    <div className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] divide-y divide-black/[0.06] dark:divide-white/[0.06] overflow-hidden bg-white/65 dark:bg-white/[0.025]">
                      {groupedTeamPicks.resultDc.map(renderTeamPickRow)}
                    </div>
                  </div>
                )}

                {/* Group 2: Goals & BTTS */}
                {groupedTeamPicks.goalsBtts.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#6E6E73] dark:text-[#8E8E93]">
                      {ms.groupGoalsBtts}
                    </h4>
                    <div className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] divide-y divide-black/[0.06] dark:divide-white/[0.06] overflow-hidden bg-white/65 dark:bg-white/[0.025]">
                      {groupedTeamPicks.goalsBtts.map(renderTeamPickRow)}
                    </div>
                  </div>
                )}

                {/* Group 3: Corners & Cards */}
                {groupedTeamPicks.cornersCards.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#6E6E73] dark:text-[#8E8E93]">
                      {ms.groupCornersCards}
                    </h4>
                    <div className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] divide-y divide-black/[0.06] dark:divide-white/[0.06] overflow-hidden bg-white/65 dark:bg-white/[0.025]">
                      {groupedTeamPicks.cornersCards.map(renderTeamPickRow)}
                    </div>
                  </div>
                )}
              </section>

              {/* Playerbetsy Section for this specific match */}
              <section className="space-y-3 pt-2 border-t border-black/[0.06] dark:border-white/[0.06]">
                <div className="flex items-start gap-2">
                  <UserCheck
                    className="w-4 h-4 text-[#0A84FF] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div>
                    <h3 className="text-sm font-bold text-[#1D1D1F] dark:text-white">
                      {ms.playerPropsTitle}
                    </h3>
                    <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] mt-0.5">
                      {ms.playerPropsSubtitle}
                    </p>
                  </div>
                </div>

                {analytics.playerProps.length === 0 ? (
                  isLoadingDeep ? (
                    <div className="space-y-2.5" aria-busy="true">
                      {[0, 1, 2].map((idx) => (
                        <div
                          key={idx}
                          className="rounded-2xl border border-black/[0.07] dark:border-white/[0.09] bg-white/70 dark:bg-white/[0.03] p-4 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 flex-1">
                            <Shimmer className="w-7 h-7 rounded-full shrink-0" />
                            <div className="space-y-1.5 flex-1 max-w-xs">
                              <Shimmer className="h-4 w-40 rounded-lg" />
                              <Shimmer className="h-3 w-52 rounded-lg" />
                            </div>
                          </div>
                          <Shimmer className="h-8 w-20 rounded-full shrink-0" />
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] p-6 text-center text-xs text-[#86868B]">
                      {ms.playerPropsEmpty}
                    </div>
                  )
                ) : (
                  <div data-testid="player-props-list" className="space-y-2.5">
                    {analytics.playerProps.map((prop) => {
                      const propLeg = makeLeg(
                        `prop-${prop.id}`,
                        prop.marketLabel,
                        prop.odds,
                        prop.hitRatePct
                      );
                      const inSlip = isLegInSlip(slipLegs, propLeg.id);
                      return (
                        <div
                          key={prop.id}
                          data-testid="player-prop-card"
                          className="rounded-2xl border border-black/[0.07] dark:border-white/[0.09] bg-white/70 dark:bg-white/[0.03] p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            <TeamCrest
                              logoUrl={prop.teamLogoUrl}
                              name={prop.teamName}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs sm:text-sm font-bold text-[#1D1D1F] dark:text-white">
                                  {prop.marketLabel[lang]}
                                </span>
                                <span className="font-mono-num text-[10px] font-bold text-[#6E6E73] dark:text-[#A1A1AA]">
                                  {prop.position}
                                </span>
                              </div>
                              <p className="text-[11px] sm:text-xs text-[#6E6E73] dark:text-[#8E8E93] mt-0.5 font-mono-num tabular-nums">
                                {prop.teamName} · {prop.statBasis[lang]} ·{' '}
                                <span className="font-semibold text-[#1C8D3E] dark:text-[#30D158]">
                                  {prop.hitRatePct}%
                                </span>{' '}
                                · {tb.estimatedOddsTag}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                            <span className="px-2.5 py-1 rounded-xl bg-black/[0.05] dark:bg-white/[0.07] border border-black/[0.06] dark:border-white/[0.09] font-mono-num tabular-nums text-xs sm:text-sm font-extrabold text-[#1D1D1F] dark:text-white">
                              {prop.odds.toFixed(2)}
                            </span>
                            {onToggleSlipLeg && (
                              <button
                                type="button"
                                data-testid="sheet-add-prop-to-slip"
                                onClick={() => onToggleSlipLeg(propLeg)}
                                aria-pressed={inSlip}
                                aria-label={`${inSlip ? ms.addedToSlip : ms.addToSlip}: ${prop.marketLabel[lang]}`}
                                className={`inline-flex items-center gap-1 h-8 px-2.5 sm:px-3 rounded-full text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 active:scale-[0.97] ${
                                  inSlip
                                    ? 'bg-[#30D158] text-[#050507]'
                                    : 'bg-[#0A84FF] hover:bg-[#0071E3] text-white'
                                }`}
                              >
                                {inSlip ? (
                                  <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                ) : (
                                  <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                )}
                                <span>
                                  {inSlip
                                    ? ms.addedToSlip
                                    : ms.addToSlip.replace(/^\+\s*/, '')}
                                </span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Form Trend Sparkline (when both teams have real recent form) */}
              {analytics.homeForm.length > 0 && analytics.awayForm.length > 0 && (
                <DualFormTrendSparkline
                  homeName={home.shortName}
                  awayName={away.shortName}
                  homeForm={analytics.homeForm}
                  awayForm={analytics.awayForm}
                  title={ms.formTrendTitle}
                  subtitle={ms.formTrendSubtitle}
                  ptsUnit={ms.formPtsUnit}
                />
              )}

              {/* H2H Streaks (rendered when present) */}
              {analytics.h2hStreaks.length > 0 && (
                <section className="space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#6E6E73] dark:text-[#8E8E93]">
                    {ms.h2hStreaksTitle}
                  </h3>
                  <div
                    data-testid="h2h-streaks-list"
                    className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] divide-y divide-black/[0.06] dark:divide-white/[0.06] overflow-hidden bg-white/60 dark:bg-white/[0.025]"
                  >
                    {analytics.h2hStreaks.map((st) => (
                      <div
                        key={st.id}
                        data-testid="h2h-streak-row"
                        className="cv-streak-row px-3.5 sm:px-4 py-3 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {st.teamLogoUrl || (st.teamName && st.teamName !== 'H2H') ? (
                            <TeamCrest
                              logoUrl={st.teamLogoUrl}
                              name={st.teamName || 'H2H'}
                              size="sm"
                            />
                          ) : (
                            <span className="w-7 h-7 rounded-full bg-[#0A84FF]/15 text-[#0A84FF] font-mono-num text-[9px] font-extrabold inline-flex items-center justify-center shrink-0">
                              H2H
                            </span>
                          )}
                          <span className="text-xs sm:text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                            {st.label[lang]}
                          </span>
                        </div>
                        <span
                          data-testid="streak-ratio-badge"
                          className={`px-3 py-1 rounded-full border font-mono-num tabular-nums text-[13px] font-extrabold tracking-tight shrink-0 ${getRatioBadgeClasses(
                            st.tone
                          )}`}
                        >
                          {st.ratioText}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Home vs Away Team Streaks Accordions (rendered when real streaks exist) */}
              {(homeStreaks.length > 0 || awayStreaks.length > 0) && (
                <section className="space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#6E6E73] dark:text-[#8E8E93]">
                    {ms.formAccordionTitle}
                  </h3>

                  {/* Home Accordion */}
                  <div className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white/65 dark:bg-white/[0.025] overflow-hidden">
                    <button
                      type="button"
                      data-testid="accordion-home-form"
                      aria-expanded={homeAccordionOpen}
                      onClick={() => setHomeAccordionOpen((prev) => !prev)}
                      className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <ClubCrest club={home} logoUrl={pick.homeLogoUrl} size="sm" />
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-bold text-[#1D1D1F] dark:text-white truncate">
                            {home.name}
                          </div>
                          <div className="text-[11px] font-mono-num tabular-nums text-[#6E6E73] dark:text-[#8E8E93]">
                            {homePointsSummary.points}/{homePointsSummary.maxPoints}{' '}
                            {ms.formPtsUnit}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <SheetFormDots form={analytics.homeForm} lang={lang} />
                        <ChevronDown
                          className={`w-4 h-4 text-[#86868B] transition-transform duration-200 ${
                            homeAccordionOpen ? 'rotate-180' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </div>
                    </button>

                    {homeAccordionOpen && (
                      <div className="border-t border-black/[0.06] dark:border-white/[0.06] divide-y divide-black/[0.05] dark:divide-white/[0.05]">
                        {homeStreaks.length === 0 ? (
                          <p className="px-4 py-3 text-xs text-[#86868B]">
                            {ms.teamStreaksEmpty}
                          </p>
                        ) : (
                          homeStreaks.map((st) => (
                            <div
                              key={st.id}
                              data-testid="team-streak-row"
                              className="px-4 py-2.5 flex items-center justify-between gap-3"
                            >
                              <span className="text-xs sm:text-sm font-medium text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                                {st.label[lang]}
                              </span>
                              <span
                                data-testid="streak-ratio-badge"
                                className={`px-2.5 py-0.5 rounded-full border font-mono-num tabular-nums text-xs font-extrabold shrink-0 ${getRatioBadgeClasses(
                                  st.tone
                                )}`}
                              >
                                {st.ratioText}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>

                  {/* Away Accordion */}
                  <div className="rounded-2xl border border-black/[0.07] dark:border-white/[0.08] bg-white/65 dark:bg-white/[0.025] overflow-hidden">
                    <button
                      type="button"
                      data-testid="accordion-away-form"
                      aria-expanded={awayAccordionOpen}
                      onClick={() => setAwayAccordionOpen((prev) => !prev)}
                      className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-black/[0.02] dark:hover:bg-white/[0.03] transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <ClubCrest club={away} logoUrl={pick.awayLogoUrl} size="sm" />
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-bold text-[#1D1D1F] dark:text-white truncate">
                            {away.name}
                          </div>
                          <div className="text-[11px] font-mono-num tabular-nums text-[#6E6E73] dark:text-[#8E8E93]">
                            {awayPointsSummary.points}/{awayPointsSummary.maxPoints}{' '}
                            {ms.formPtsUnit}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <SheetFormDots form={analytics.awayForm} lang={lang} />
                        <ChevronDown
                          className={`w-4 h-4 text-[#86868B] transition-transform duration-200 ${
                            awayAccordionOpen ? 'rotate-180' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </div>
                    </button>

                    {awayAccordionOpen && (
                      <div className="border-t border-black/[0.06] dark:border-white/[0.06] divide-y divide-black/[0.05] dark:divide-white/[0.05]">
                        {awayStreaks.length === 0 ? (
                          <p className="px-4 py-3 text-xs text-[#86868B]">
                            {ms.teamStreaksEmpty}
                          </p>
                        ) : (
                          awayStreaks.map((st) => (
                            <div
                              key={st.id}
                              data-testid="team-streak-row"
                              className="px-4 py-2.5 flex items-center justify-between gap-3"
                            >
                              <span className="text-xs sm:text-sm font-medium text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                                {st.label[lang]}
                              </span>
                              <span
                                data-testid="streak-ratio-badge"
                                className={`px-2.5 py-0.5 rounded-full border font-mono-num tabular-nums text-xs font-extrabold shrink-0 ${getRatioBadgeClasses(
                                  st.tone
                                )}`}
                              >
                                {st.ratioText}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* TAB 2: OŚ CZASU (Center-Split Timeline: Home Left vs Away Right) */}
          {effectiveActiveTab === 'timeline' && (
            <div role="tabpanel" aria-labelledby="match-center-tab-timeline">
              <MatchCenterTimeline
                lang={lang}
                events={resolvedKeyEvents}
                home={home}
                away={away}
                homeLogoUrl={pick.homeLogoUrl}
                awayLogoUrl={pick.awayLogoUrl}
                homeColor={homeBarColor}
                awayColor={awayBarColor}
                matchState={effectiveMatchState}
                customGoalSiteUrl={customGoalSiteUrl}
                onNotify={onNotify}
                onSelectPlayer={({ playerName, athleteId, teamSide }) =>
                  handleOpenPlayerProfile({ playerName, athleteId, teamSide })
                }
              />
            </div>
          )}

          {/* TAB 3: SKŁADY (Sleek Dark-Emerald SVG Pitch + Collapsible Ławka rezerwowych + Honest Pending Status) */}
          {effectiveActiveTab === 'lineups' && (
            <div role="tabpanel" aria-labelledby="match-center-tab-lineups">
              <MatchCenterLineupPitch
                lang={lang}
                pick={pick}
                home={home}
                away={away}
                homeColor={homeBarColor}
                awayColor={awayBarColor}
                lineups={resolvedLineups}
                keyEvents={resolvedKeyEvents}
                matchState={effectiveMatchState}
                isLoading={isLoadingDeep || isLoadingLiveSummary}
                onSelectPlayer={(player, side) =>
                  handleOpenPlayerProfile({
                    playerName: player.name,
                    athleteId: player.athleteId,
                    teamSide: side,
                    fallbackPlayer: player,
                  })
                }
              />
            </div>
          )}

          {/* TAB 4: STATYSTYKI (Dual Opposing Horizontal Progress Bars with Club Colors) */}
          {effectiveActiveTab === 'stats' && (
            <div role="tabpanel" aria-labelledby="match-center-tab-stats">
              <MatchCenterStatsBars
                lang={lang}
                liveStats={resolvedLiveStats}
                isLiveOrFinished={isLiveOrFinished}
                isLive={effectiveMatchState === 'in'}
                isLoadingLiveSummary={isLoadingLiveSummary}
                liveSummaryDone={liveSummaryDone}
                home={home}
                away={away}
                homeLogoUrl={pick.homeLogoUrl}
                awayLogoUrl={pick.awayLogoUrl}
                homeColor={homeBarColor}
                awayColor={awayBarColor}
                comparison={analytics.comparison}
                homeForm={analytics.homeForm}
                awayForm={analytics.awayForm}
                labels={{
                  metricAvgTotalGoals: ms.metricAvgTotalGoals,
                  metricAvgCards: ms.metricAvgCards,
                  metricAvgCorners: ms.metricAvgCorners,
                  metricFormPoints: ms.metricFormPoints,
                  metricGoalsFor: ms.metricGoalsFor,
                  metricGoalsAgainst: ms.metricGoalsAgainst,
                  metricOver25: ms.metricOver25,
                  metricBtts: ms.metricBtts,
                  formPtsUnit: ms.formPtsUnit,
                }}
              />
            </div>
          )}
        </div>

        {/* Compliance Footer */}
        <div className="px-4 sm:px-7 py-3 border-t border-black/[0.06] dark:border-white/[0.06] bg-black/[0.02] dark:bg-white/[0.02] text-center shrink-0">
          <p className="font-mono-num text-[11px] text-[#86868B] dark:text-[#8E8E93]">
            {ms.complianceLine}
          </p>
        </div>
      </div>

      {/* Stacked Player Profile Modal (Match Stats vs Real ESPN Season Averages + Related News) */}
      <SectionErrorBoundary
        compact
        sectionName="Profil zawodnika"
        resetKey={selectedPlayer?.athleteId ?? selectedPlayer?.name ?? 'none'}
        onReset={() => setSelectedPlayer(null)}
      >
        <PlayerProfileModal
          player={selectedPlayer}
          matchState={effectiveMatchState}
          lang={lang}
          articles={articles}
          onOpenArticle={onOpenArticle}
          onOpenClub={(club, logoUrl) => {
            const isHomeClub = club.id === home.id;
            setSelectedClub({
              clubId: club.id,
              teamId: isHomeClub ? pick.homeTeamEspnId : pick.awayTeamEspnId,
              name: club.name,
              shortName: club.shortName,
              logoUrl: logoUrl ?? (isHomeClub ? pick.homeLogoUrl : pick.awayLogoUrl),
              leagueId: pick.leagueId,
              leagueName: league?.name[lang],
              leagueLogoUrl: pick.leagueLogoUrl,
              form: isHomeClub ? analytics.homeForm : analytics.awayForm,
              primaryColor: club.primaryColor,
              secondaryColor: club.secondaryColor,
            });
          }}
          onClose={() => setSelectedPlayer(null)}
        />
      </SectionErrorBoundary>

      {/* Stacked Lazy-Loaded Club Profile Modal (Opened from Match Header or Player Profile) */}
      {selectedClub && (
        <SectionErrorBoundary
          compact
          sectionName="Profil klubu"
          resetKey={selectedClub.clubId ?? selectedClub.teamId ?? selectedClub.name}
          onReset={() => setSelectedClub(null)}
        >
          <Suspense fallback={null}>
            <ClubProfileModal
              club={selectedClub}
              lang={lang}
              picks={allPicks.length > 0 ? allPicks : [pick]}
              articles={articles}
              followedClubIds={followedClubIds}
              onToggleFollowClub={onToggleFollowClub}
              onOpenMatch={onOpenMatch}
              onOpenArticle={onOpenArticle}
              zIndexClass="z-[92]"
              onClose={() => setSelectedClub(null)}
            />
          </Suspense>
        </SectionErrorBoundary>
      )}
    </div>
  );
}
