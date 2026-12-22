import type {
  Club,
  Language,
  LeagueId,
  MatchMathAnalytics,
  MatchPick,
  StudioFormat,
  StudioItem,
  TikTokScriptParts,
} from '../src/types/portal';
import {
  getBrandHashtag,
  getBrandName,
  getBrandSlug,
  getBrandWatermark,
  getBrandWordmarkParts,
} from '../config/brand';
import { ALL_COMPETITIONS, CLUBS_BY_ID } from '../src/data/catalog';
import {
  getClubCrestUrl,
  getLeagueLogoUrl,
  isDarkClubCrest,
  isDarkLeagueLogo,
} from '../config/crests';
import { computeBaselineMatchAnalytics } from './mathAnalytics';
import { formatClubLabel, resolveClubDisplay } from '../src/utils/clubResolver';

export type TikTokDurationSec = 15 | 30;

export interface GraphicLayoutMetrics {
  format: StudioFormat;
  width: number;
  height: number;
  safeTop: number;
  safeBottom: number;
  safeLeft: number;
  safeRight: number;
  contentX: number;
  contentY: number;
  contentWidth: number;
  contentHeight: number;
  safeTopPct: number;
  safeBottomPct: number;
}

export const GRAPHIC_DIMENSIONS: Record<
  StudioFormat,
  { width: number; height: number; safeTopPct: number; safeBottomPct: number }
> = {
  '4:5': { width: 1080, height: 1350, safeTopPct: 0.044, safeBottomPct: 0.044 },
  '9:16': { width: 1080, height: 1920, safeTopPct: 0.15, safeBottomPct: 0.22 },
};

/**
 * Pure layout geometry calculator.
 * - Instagram 4:5: 1080 × 1350 px with crisp 60px editorial margins.
 * - TikTok / Reels 9:16: 1080 × 1920 px strictly respecting top 15% (288px)
 *   and bottom 22% (422px) safe zones so platform UI never overlaps text.
 */
export function getGraphicLayoutMetrics(format: StudioFormat): GraphicLayoutMetrics {
  const spec = GRAPHIC_DIMENSIONS[format];
  const safeTop = Math.round(spec.height * spec.safeTopPct);
  const safeBottom = Math.round(spec.height * spec.safeBottomPct);
  const safeLeft = 64;
  const safeRight = 64;

  return {
    format,
    width: spec.width,
    height: spec.height,
    safeTop,
    safeBottom,
    safeLeft,
    safeRight,
    contentX: safeLeft,
    contentY: safeTop,
    contentWidth: spec.width - safeLeft - safeRight,
    contentHeight: spec.height - safeTop - safeBottom,
    safeTopPct: spec.safeTopPct,
    safeBottomPct: spec.safeBottomPct,
  };
}

export interface HeadlineWordToken {
  text: string;
  highlighted: boolean;
}

const HIGHLIGHT_STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'into', 'over', 'after',
  'before', 'will', 'have', 'been', 'their', 'about', 'could', 'would', 'says',
  'nie', 'dla', 'oraz', 'przez', 'przy', 'jest', 'jako', 'tego', 'który', 'która',
  'będzie', 'może', 'tylko', 'już', 'przed', 'nad', 'pod', 'bez', 'jak',
]);

/**
 * Picks a strong word in a headline to tint in Champagne Gold (#FFB340),
 * honoring explicit `explicitHighlight` when present or choosing the
 * sharpest high-signal proper noun / club / player token.
 */
export function pickHeadlineHighlightWord(
  headline: string,
  explicitHighlight?: string
): string {
  const cleanExplicit = (explicitHighlight ?? '').trim();
  if (cleanExplicit && headline.toLowerCase().includes(cleanExplicit.toLowerCase())) {
    return cleanExplicit;
  }

  const words = headline
    .split(/\s+/)
    .map((w) => w.replace(/^[„"'(«—-]+|[.,!?:;"')»—-]+$/g, ''))
    .filter((w) => w.length >= 4);

  const properCandidates = words.filter(
    (w, idx) =>
      idx > 0 &&
      /^[A-ZŁŚŻŹĆŃÓ]/.test(w) &&
      !HIGHLIGHT_STOPWORDS.has(w.toLowerCase())
  );
  if (properCandidates.length > 0) {
    return properCandidates.sort((a, b) => b.length - a.length)[0];
  }

  const fallback = words.filter((w) => !HIGHLIGHT_STOPWORDS.has(w.toLowerCase()));
  if (fallback.length > 0) {
    return fallback.sort((a, b) => b.length - a.length)[0];
  }
  return words[0] ?? '';
}

/**
 * Splits a headline into word tokens marking which words should render in Champagne Gold.
 */
export function tokenizeHeadlineWithHighlight(
  headline: string,
  explicitHighlight?: string
): HeadlineWordToken[] {
  const target = pickHeadlineHighlightWord(headline, explicitHighlight).toLowerCase();
  const targetParts = target
    .split(/\s+/)
    .map((p) => p.replace(/[^a-ząćęłńóśźż0-9-]/gi, '').toLowerCase())
    .filter(Boolean);

  return headline
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => {
      const normalized = word
        .replace(/[^a-ząćęłńóśźż0-9-]/gi, '')
        .toLowerCase();
      const highlighted =
        targetParts.length > 0 &&
        normalized.length > 0 &&
        targetParts.some((part) => normalized === part || normalized.includes(part));
      return { text: word, highlighted };
    });
}

/**
 * Builds 10 discrete reliability bar segments (1..10) with active state & semantic tier color.
 */
export interface ReliabilitySegment {
  index: number; // 1..10
  active: boolean;
  color: string;
}

export function buildReliabilitySegments(reliability: number): {
  clampedScore: number;
  tier: 'confirmed' | 'reliable' | 'rumor';
  accentColor: string;
  segments: ReliabilitySegment[];
} {
  const clampedScore = Math.max(1, Math.min(10, Math.round(reliability || 5)));
  const tier: 'confirmed' | 'reliable' | 'rumor' =
    clampedScore >= 9 ? 'confirmed' : clampedScore >= 7 ? 'reliable' : 'rumor';
  const accentColor =
    tier === 'confirmed'
      ? '#30D158'
      : tier === 'reliable'
      ? '#FFB340'
      : '#0A84FF';

  const segments: ReliabilitySegment[] = Array.from({ length: 10 }, (_, i) => {
    const segIdx = i + 1;
    const active = segIdx <= clampedScore;
    let color = 'rgba(255, 255, 255, 0.12)';
    if (active) {
      if (clampedScore >= 9) {
        color = segIdx >= 8 ? '#30D158' : '#34C759';
      } else if (clampedScore >= 7) {
        color = segIdx >= 6 ? '#FFB340' : '#0A84FF';
      } else {
        color = segIdx >= 5 ? '#FF9F0A' : '#FF375F';
      }
    }
    return { index: segIdx, active, color };
  });

  return { clampedScore, tier, accentColor, segments };
}

export interface MatchValuePosterSummary {
  leagueName: string;
  kickoffText: string;
  homeName: string;
  awayName: string;
  homeShort: string;
  awayShort: string;
  homeColor: string;
  awayColor: string;
  homeLogoUrl?: string;
  awayLogoUrl?: string;
  scorelineText?: string;
  isLive: boolean;
  isHotMatch: boolean;
  topStreakRatio: string;
  topStreakPct: number;
  topStreakLabel: string;
  topStreakTeam: string;
  bestValueLabel: string;
  bestValueChancePct: number;
  bestValueOdds: string;
  bestValueEdgePct: number;
  bestValueBadgeLine: string;
  probabilities: { home: number; draw: number; away: number };
  disclaimerFooter: string;
}

/**
 * Extracts deterministic Sofascore top streak + Best Value badge data for the Match Value Poster.
 * Uses provided deep `MatchMathAnalytics` if available, else falls back cleanly to
 * pure-math `computeBaselineMatchAnalytics(pick)` (zero network / zero AI calls).
 */
export function extractMatchValuePosterData(
  pick: MatchPick,
  analytics: MatchMathAnalytics | undefined,
  clubsById: Record<string, Club>,
  lang: Language
): MatchValuePosterSummary {
  const effectiveAnalytics = analytics ?? computeBaselineMatchAnalytics(pick);
  const homeInfo = resolveClubDisplay(pick.homeClubId, pick.homeTeamName, clubsById, lang);
  const awayInfo = resolveClubDisplay(pick.awayClubId, pick.awayTeamName, clubsById, lang);
  const leagueObj = ALL_COMPETITIONS.find((l) => l.id === pick.leagueId);
  const leagueName = leagueObj ? leagueObj.name[lang] : pick.leagueId.toUpperCase();

  // Choose highest-signal Sofascore streak (prefer TeamStreaks >= 60%, else H2H streaks, else Best Value sample)
  const candidateTeamStreaks = [...effectiveAnalytics.teamStreaks].sort(
    (a, b) => b.hitRatePct - a.hitRatePct || b.total - a.total
  );
  const candidateH2HStreaks = [...effectiveAnalytics.h2hStreaks].sort(
    (a, b) => b.hitRatePct - a.hitRatePct || b.total - a.total
  );

  const bestTeamStreak = candidateTeamStreaks[0];
  const bestH2HStreak = candidateH2HStreaks[0];

  let topStreakRatio = effectiveAnalytics.bestValue.sampleText || '7/10';
  let topStreakPct = effectiveAnalytics.bestValue.hitRatePct;
  let topStreakLabel = effectiveAnalytics.bestValue.label[lang];
  let topStreakTeam = `${homeInfo.shortName} vs ${awayInfo.shortName}`;

  if (
    bestTeamStreak &&
    (!bestH2HStreak || bestTeamStreak.hitRatePct >= bestH2HStreak.hitRatePct - 4)
  ) {
    topStreakRatio = bestTeamStreak.ratioText;
    topStreakPct = bestTeamStreak.hitRatePct;
    topStreakLabel = bestTeamStreak.label[lang];
    topStreakTeam = bestTeamStreak.teamName;
  } else if (bestH2HStreak) {
    topStreakRatio = bestH2HStreak.ratioText;
    topStreakPct = bestH2HStreak.hitRatePct;
    topStreakLabel = bestH2HStreak.label[lang];
    topStreakTeam = bestH2HStreak.teamName || 'H2H';
  }

  const bv = effectiveAnalytics.bestValue;
  const oddsStr = bv.odds.toFixed(2);
  const bestValueBadgeLine =
    lang === 'pl'
      ? `Szansa ${bv.hitRatePct}% • Kurs ${oddsStr}`
      : `Chance ${bv.hitRatePct}% • Odds ${oddsStr}`;

  const isLive = pick.matchState === 'in';
  const hasScore =
    (pick.matchState === 'in' || pick.matchState === 'post') &&
    pick.homeScore !== undefined &&
    pick.awayScore !== undefined;
  const scorelineText = hasScore ? `${pick.homeScore} : ${pick.awayScore}` : undefined;

  return {
    leagueName,
    kickoffText: isLive && pick.liveClock ? `LIVE ${pick.liveClock}` : pick.kickoff[lang],
    homeName: homeInfo.name,
    awayName: awayInfo.name,
    homeShort: homeInfo.shortName,
    awayShort: awayInfo.shortName,
    homeColor: homeInfo.primaryColor,
    awayColor: awayInfo.primaryColor,
    homeLogoUrl: getClubCrestUrl(pick.homeClubId, pick.homeLogoUrl, homeInfo.name),
    awayLogoUrl: getClubCrestUrl(pick.awayClubId, pick.awayLogoUrl, awayInfo.name),
    scorelineText,
    isLive,
    isHotMatch: effectiveAnalytics.isHotMatch,
    topStreakRatio,
    topStreakPct,
    topStreakLabel,
    topStreakTeam,
    bestValueLabel: bv.label[lang],
    bestValueChancePct: bv.hitRatePct,
    bestValueOdds: oddsStr,
    bestValueEdgePct: bv.edgePct,
    bestValueBadgeLine,
    probabilities: pick.probabilities,
    disclaimerFooter:
      lang === 'pl'
        ? `18+ | Analiza statystyczna · ${getBrandName('pl')}`
        : `18+ | Statistical analysis · ${getBrandName('en')}`,
  };
}

/**
 * Zero-token instant studio caption & TikTok outline generator (supports 15s & 30s).
 */
export function buildInstantStudioCopy(
  item: StudioItem,
  lang: Language,
  durationSec: TikTokDurationSec,
  clubsById: Record<string, Club>,
  matchAnalytics?: MatchMathAnalytics
): { igCaption: string; tiktokScript: TikTokScriptParts } {
  const brandName = getBrandName(lang);
  const brandTag = getBrandHashtag(lang);
  const isLong = durationSec === 30;

  if (item.type === 'news') {
    const art = item.data;
    const takeaway1 = art.takeaways[lang][0] ?? art.summary[lang];
    const takeaway2 = art.takeaways[lang][1] ?? '';

    if (lang === 'pl') {
      return {
        igCaption: `🚨 ${art.title.pl}\n\n${art.teaser.pl}\n\n📌 ${takeaway1}\n\n👇 Co o tym myślisz? Napisz swoją opinię w komentarzu!\n\n${brandTag} #PiłkaNożna #NewsPiłkarski #Futbol #Sport`,
        tiktokScript: {
          hook: `Zatrzymaj scroll! ${art.title.pl} — gorący temat z ostatnich minut!`,
          core: isLong
            ? `${art.teaser.pl} Według ${art.sourceName}: ${takeaway1}${takeaway2 ? ` Dodatkowo: ${takeaway2}` : ''} To może mocno wpłynąć na końcówkę sezonu.`
            : `${art.teaser.pl} Według ${art.sourceName}: ${takeaway1}`,
          cta: `Napisz w komentarzu swoją ocenę i obserwuj ${brandName} po codzienne piłkarskie konkrety!`,
        },
      };
    }

    return {
      igCaption: `🚨 ${art.title.en}\n\n${art.teaser.en}\n\n📌 ${takeaway1}\n\n👇 What is your take? Drop it in the comments!\n\n${brandTag} #FootballNews #Soccer #Matchday #EuropeanFootball`,
      tiktokScript: {
        hook: `Stop scrolling! ${art.title.en} — biggest football headline right now!`,
        core: isLong
          ? `${art.teaser.en} According to ${art.sourceName}: ${takeaway1}${takeaway2 ? ` Plus: ${takeaway2}` : ''} This could reshape the run-in.`
          : `${art.teaser.en} According to ${art.sourceName}: ${takeaway1}`,
        cta: `Drop your take below and follow ${brandName} for daily football intel!`,
      },
    };
  }

  if (item.type === 'transfer') {
    const tr = item.data;
    const rawFrom = clubsById[tr.fromClubId]?.name ?? tr.fromClub ?? tr.fromClubId;
    const rawTo = clubsById[tr.toClubId]?.name ?? tr.toClub ?? tr.toClubId;
    const fromName = formatClubLabel(rawFrom, lang);
    const toName = formatClubLabel(rawTo, lang);
    const displayTitle = tr.headline?.[lang] ?? tr.playerName;
    const note = tr.aiJustification?.[lang] ?? tr.sourceNote[lang];

    if (lang === 'pl') {
      const badge = tr.status === 'confirmed' ? 'HERE WE GO! OFICJALNIE' : 'GORĄCA PLOTKA TRANSFEROWA';
      return {
        igCaption: `⚡ ${badge}: ${displayTitle}\n${fromName} ➡️ ${toName}\n\n💰 Kwota / Formuła: ${tr.fee.pl}\n📊 Wiarygodność: ${tr.reliability}/10\n📝 ${note}\n\n👇 Hit czy kit? Oceń ten ruch 1–10 w komentarzu!\n\n${brandTag} #Transfery #HereWeGo #OknoTransferowe #PiłkaNożna`,
        tiktokScript: {
          hook: `${tr.status === 'confirmed' ? 'HERE WE GO!' : 'Bomba transferowa wisi w powietrzu!'} ${displayTitle}: kierunek ${fromName} ➡️ ${toName}!`,
          core: isLong
            ? `Kwota lub formuła to ${tr.fee.pl}, a nasz indeks wiarygodności pokazuje ${tr.reliability} na 10. ${note} Kibice ${toName} już dyskutują, jak ten ruch zmieni pierwszą jedenastkę.`
            : `Warunki to ${tr.fee.pl}, a wiarygodność oceniamy na ${tr.reliability}/10. ${note}`,
          cta: `Hit czy kit? Napisz ocenę od 1 do 10 w komentarzu i zapisz ten film!`,
        },
      };
    }

    const badgeEn = tr.status === 'confirmed' ? 'HERE WE GO! CONFIRMED' : 'HOT TRANSFER RUMOR';
    return {
      igCaption: `⚡ ${badgeEn}: ${displayTitle}\n${fromName} ➡️ ${toName}\n\n💰 Fee / Terms: ${tr.fee.en}\n📊 Reliability: ${tr.reliability}/10\n📝 ${note}\n\n👇 Smart signing or risk? Rate it 1–10 below!\n\n${brandTag} #Transfers #HereWeGo #TransferNews #Football`,
      tiktokScript: {
        hook: `${tr.status === 'confirmed' ? 'HERE WE GO!' : 'Major transfer buzz!'} ${displayTitle} linked with ${fromName} to ${toName}!`,
        core: isLong
          ? `Reported terms sit at ${tr.fee.en} with a ${tr.reliability} out of 10 reliability rating. ${note} Fans are already debating how this fits ${toName}'s starting eleven.`
          : `Terms are ${tr.fee.en} with a ${tr.reliability}/10 reliability rating. ${note}`,
        cta: `Smart move or risky deal? Drop your 1–10 rating in the comments and follow ${brandName}!`,
      },
    };
  }

  // Match Value Poster copy
  const summary = extractMatchValuePosterData(item.data, matchAnalytics, clubsById, lang);

  if (lang === 'pl') {
    return {
      igCaption: `📊 ANALIZA MECZU: ${summary.homeName} vs ${summary.awayName}\n⏰ ${summary.kickoffText} · ${summary.leagueName}\n\n🔥 Top Seria: ${summary.topStreakTeam} — ${summary.topStreakLabel} (${summary.topStreakRatio})\n💎 Best Value: ${summary.bestValueLabel} (${summary.bestValueBadgeLine})\n📈 Model 1-X-2: ${summary.probabilities.home}% / ${summary.probabilities.draw}% / ${summary.probabilities.away}%\n\n👇 Jaki dokładny wynik typujesz? Napisz poniżej!\n18+ | Analiza statystyczna — charakter wyłącznie informacyjny.\n\n${brandTag} #AnalizaMeczu #StatystykiPiłkarskie #PiłkaNożna #Matchday`,
      tiktokScript: {
        hook: `${summary.homeName} kontra ${summary.awayName} — liczby pokazują tu jedną mega wyraźną serię!`,
        core: isLong
          ? `Najmocniejszy trend przed meczem: ${summary.topStreakTeam} notuje ${summary.topStreakRatio} dla „${summary.topStreakLabel}”. Nasz model wycenia Best Value na ${summary.bestValueLabel}: ${summary.bestValueBadgeLine}, przy rozkładzie szans 1-X-2 na poziomie ${summary.probabilities.home}% do ${summary.probabilities.draw}% do ${summary.probabilities.away}%.`
          : `Top seria to ${summary.topStreakRatio} (${summary.topStreakLabel}), a Best Value to ${summary.bestValueLabel} — ${summary.bestValueBadgeLine}.`,
        cta: `Jaki wynik stawiasz na ten hit? Napisz w komentarzu! 18+ | Analiza statystyczna.`,
      },
    };
  }

  return {
    igCaption: `📊 MATCH VALUE: ${summary.homeName} vs ${summary.awayName}\n⏰ ${summary.kickoffText} · ${summary.leagueName}\n\n🔥 Top Streak: ${summary.topStreakTeam} — ${summary.topStreakLabel} (${summary.topStreakRatio})\n💎 Best Value: ${summary.bestValueLabel} (${summary.bestValueBadgeLine})\n📈 1-X-2 Model: ${summary.probabilities.home}% / ${summary.probabilities.draw}% / ${summary.probabilities.away}%\n\n👇 Drop your exact score prediction below!\n18+ | Statistical analysis for informational purposes only.\n\n${brandTag} #MatchPreview #FootballStats #SoccerAnalytics #Matchday`,
    tiktokScript: {
      hook: `${summary.homeName} vs ${summary.awayName} — the numbers just flagged a standout trend!`,
      core: isLong
        ? `Top pre-match streak: ${summary.topStreakTeam} is hitting ${summary.topStreakRatio} on "${summary.topStreakLabel}". Our math model rates Best Value as ${summary.bestValueLabel} (${summary.bestValueBadgeLine}), with 1-X-2 probabilities at ${summary.probabilities.home}% / ${summary.probabilities.draw}% / ${summary.probabilities.away}%.`
        : `Top streak is ${summary.topStreakRatio} (${summary.topStreakLabel}), and Best Value stands out on ${summary.bestValueLabel} — ${summary.bestValueBadgeLine}.`,
      cta: `What is your score prediction? Comment below! 18+ | Statistical analysis.`,
    },
  };
}

/**
 * Formats TikTok voiceover script cleanly with [HOOK 0-3s], [TREŚĆ], [PYTANIE] headers.
 */
export function formatStudioTikTokScript(
  parts: TikTokScriptParts,
  lang: Language,
  durationSec: TikTokDurationSec = 15
): string {
  const coreHeader =
    lang === 'pl'
      ? `[TREŚĆ 3-${durationSec - 3}s]`
      : `[BODY 3-${durationSec - 3}s]`;
  const ctaHeader =
    lang === 'pl'
      ? `[PYTANIE ${durationSec - 3}-${durationSec}s]`
      : `[QUESTION ${durationSec - 3}-${durationSec}s]`;

  return `[HOOK 0-3s]\n${parts.hook.trim()}\n\n${coreHeader}\n${parts.core.trim()}\n\n${ctaHeader}\n${parts.cta.trim()}`;
}

/* -------------------------------------------------------------------------- */
/*  LocalStorage Cache for On-Demand Gemini AI Copy (Zero Repeat Token Spend) */
/* -------------------------------------------------------------------------- */

export const STUDIO_AI_CACHE_KEY = 'pilkarski_studio_ai_copy_v1';
const MAX_STUDIO_AI_CACHE_ENTRIES = 60;

export interface CachedStudioAiCopy {
  igCaption: string;
  tiktokScript: TikTokScriptParts;
  cachedAt: string;
  durationSec: TikTokDurationSec;
}

export function buildStudioAiCacheKey(
  item: StudioItem,
  lang: Language,
  durationSec: TikTokDurationSec
): string {
  return `${item.type}:${item.data.id}:${lang}:${durationSec}s`;
}

export function readStudioAiCache(
  key: string,
  storage?: Pick<Storage, 'getItem'>
): CachedStudioAiCopy | null {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!store) return null;
    const raw = store.getItem(STUDIO_AI_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, CachedStudioAiCopy>;
    const hit = parsed?.[key];
    if (
      hit &&
      typeof hit.igCaption === 'string' &&
      hit.tiktokScript &&
      typeof hit.tiktokScript.hook === 'string'
    ) {
      return hit;
    }
    return null;
  } catch {
    return null;
  }
}

export function writeStudioAiCache(
  key: string,
  entry: CachedStudioAiCopy,
  storage?: Pick<Storage, 'getItem' | 'setItem'>
): void {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!store) return;
    let map: Record<string, CachedStudioAiCopy> = {};
    try {
      const existing = store.getItem(STUDIO_AI_CACHE_KEY);
      if (existing) {
        map = JSON.parse(existing) as Record<string, CachedStudioAiCopy>;
      }
    } catch {
      map = {};
    }
    map[key] = entry;
    const keys = Object.keys(map);
    if (keys.length > MAX_STUDIO_AI_CACHE_ENTRIES) {
      keys
        .sort((a, b) => (map[a]?.cachedAt ?? '').localeCompare(map[b]?.cachedAt ?? ''))
        .slice(0, keys.length - MAX_STUDIO_AI_CACHE_ENTRIES)
        .forEach((oldestKey) => {
          delete map[oldestKey];
        });
    }
    store.setItem(STUDIO_AI_CACHE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

/* -------------------------------------------------------------------------- */
/*  Filename Builder                                                          */
/* -------------------------------------------------------------------------- */

export function slugifyFilename(value: string, maxLength = 46): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/gi, 'l')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLength)
    .replace(/-+$/g, '');
}

export function buildAppleGraphicFilename(
  item: StudioItem,
  format: StudioFormat,
  lang: Language,
  clubsById: Record<string, Club> = CLUBS_BY_ID
): string {
  let subject = '';
  if (item.type === 'transfer') {
    const to = resolveClubDisplay(item.data.toClubId, item.data.toClub, clubsById, lang).name;
    subject = `${item.data.playerName} ${to}`;
  } else if (item.type === 'pick') {
    const home = resolveClubDisplay(item.data.homeClubId, item.data.homeTeamName, clubsById, lang).name;
    const away = resolveClubDisplay(item.data.awayClubId, item.data.awayTeamName, clubsById, lang).name;
    subject = `${home} ${away}`;
  } else {
    subject = item.data.title[lang];
  }
  const slug =
    slugifyFilename(subject) || slugifyFilename(item.data.id) || getBrandSlug(lang);
  return `${slug}-${item.type}-${format === '9:16' ? 'tiktok-9x16' : 'ig-4x5'}-${lang}.png`;
}

/* -------------------------------------------------------------------------- */
/*  HTML5 Canvas Drawing Primitives (Apple-Titanium Luxury Engine)            */
/* -------------------------------------------------------------------------- */

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawGlassPill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: {
    fill?: string;
    stroke?: string;
    radius?: number;
    lineWidth?: number;
  } = {}
): void {
  ctx.save();
  drawRoundedRectPath(ctx, x, y, w, h, opts.radius ?? h / 2);
  ctx.fillStyle = opts.fill ?? 'rgba(255, 255, 255, 0.08)';
  ctx.fill();
  ctx.strokeStyle = opts.stroke ?? 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = opts.lineWidth ?? 1.5;
  ctx.stroke();
  ctx.restore();
}

function measurePillWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  font: string,
  padX = 28
): number {
  ctx.save();
  ctx.font = font;
  const w = ctx.measureText(text).width + padX * 2;
  ctx.restore();
  return Math.ceil(w);
}

function drawLabeledPill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  opts: {
    font: string;
    textColor: string;
    fill: string;
    stroke: string;
    height?: number;
    padX?: number;
    dotColor?: string;
    logoImg?: HTMLImageElement | null;
    logoDarkBacking?: boolean;
  }
): number {
  const height = opts.height ?? 48;
  const padX = opts.padX ?? 24;
  const hasLogo = Boolean(opts.logoImg);
  const logoBox = hasLogo ? Math.round(height * 0.66) : 0;
  const prefixExtra = hasLogo ? logoBox + 12 : opts.dotColor ? 20 : 0;
  const leftPad = hasLogo ? Math.max(12, padX - 8) : padX;
  ctx.save();
  ctx.font = opts.font;
  const textW = ctx.measureText(text).width;
  const w = Math.ceil(textW + leftPad + padX + prefixExtra);

  drawGlassPill(ctx, x, y, w, height, {
    fill: opts.fill,
    stroke: opts.stroke,
    radius: height / 2,
    lineWidth: 1.5,
  });

  if (opts.logoImg) {
    const lx = x + leftPad;
    const ly = y + (height - logoBox) / 2;
    if (opts.logoDarkBacking) {
      ctx.save();
      drawRoundedRectPath(ctx, lx - 3, ly - 3, logoBox + 6, logoBox + 6, 8);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
      ctx.fill();
      ctx.restore();
    }
    const scale = Math.min(
      logoBox / Math.max(1, opts.logoImg.naturalWidth),
      logoBox / Math.max(1, opts.logoImg.naturalHeight)
    );
    const dw = opts.logoImg.naturalWidth * scale;
    const dh = opts.logoImg.naturalHeight * scale;
    ctx.drawImage(
      opts.logoImg,
      lx + (logoBox - dw) / 2,
      ly + (logoBox - dh) / 2,
      dw,
      dh
    );
  } else if (opts.dotColor) {
    ctx.beginPath();
    ctx.arc(x + padX + 5, y + height / 2, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = opts.dotColor;
    ctx.fill();
  }

  ctx.fillStyle = opts.textColor;
  ctx.font = opts.font;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(text, x + leftPad + prefixExtra, y + height / 2 + 1);
  ctx.restore();
  return w;
}

function wrapPlainLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = '';

  for (let i = 0; i < words.length; i += 1) {
    const word = words[i];
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
        if (lines.length === maxLines - 1) {
          // Fit remainder on final line with ellipsis if needed
          let rest = words.slice(i).join(' ');
          while (rest.length > 4 && ctx.measureText(`${rest}…`).width > maxWidth) {
            rest = rest.slice(0, -1).trimEnd();
          }
          lines.push(rest.length < words.slice(i).join(' ').length ? `${rest}…` : rest);
          return lines;
        }
      }
      current = word;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

/**
 * Draws a bold, tight-tracked multi-line headline with Champagne Gold highlight tokens.
 * Returns the bottom Y coordinate after the last rendered line.
 */
function drawHighlightedHeadline(
  ctx: CanvasRenderingContext2D,
  headline: string,
  x: number,
  y: number,
  maxWidth: number,
  opts: {
    fontSize: number;
    lineHeight: number;
    maxLines: number;
    explicitHighlight?: string;
    baseColor?: string;
    highlightColor?: string;
  }
): number {
  const tokens = tokenizeHeadlineWithHighlight(headline, opts.explicitHighlight);
  const font = `800 ${opts.fontSize}px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.save();
  ctx.font = font;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';

  const spaceW = ctx.measureText(' ').width;
  const lines: HeadlineWordToken[][] = [];
  let currentLine: HeadlineWordToken[] = [];
  let currentWidth = 0;

  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    const w = ctx.measureText(token.text).width;
    const nextWidth = currentLine.length === 0 ? w : currentWidth + spaceW + w;
    if (nextWidth <= maxWidth || currentLine.length === 0) {
      currentLine.push(token);
      currentWidth = nextWidth;
    } else {
      lines.push(currentLine);
      if (lines.length === opts.maxLines) {
        // Append ellipsis to last token of final line
        const lastLine = lines[lines.length - 1];
        const lastTok = lastLine[lastLine.length - 1];
        if (lastTok && !lastTok.text.endsWith('…')) {
          lastTok.text = `${lastTok.text.replace(/[.,;:!?]+$/, '')}…`;
        }
        currentLine = [];
        break;
      }
      currentLine = [token];
      currentWidth = w;
    }
  }
  if (currentLine.length > 0 && lines.length < opts.maxLines) {
    lines.push(currentLine);
  }

  let cursorY = y + opts.fontSize;
  for (const line of lines) {
    let cursorX = x;
    for (let idx = 0; idx < line.length; idx += 1) {
      const tok = line[idx];
      ctx.fillStyle = tok.highlighted
        ? opts.highlightColor ?? '#FFB340'
        : opts.baseColor ?? '#FFFFFF';
      ctx.fillText(tok.text, cursorX, cursorY);
      cursorX += ctx.measureText(tok.text).width + spaceW;
    }
    cursorY += opts.lineHeight;
  }
  ctx.restore();
  return y + lines.length * opts.lineHeight;
}

/**
 * Loads an image CORS-safely with timeout. Never rejects; returns null if blocked/unavailable
 * so canvas export never fails with SecurityError.
 */
async function loadCorsImageSafe(
  url?: string,
  timeoutMs = 3000
): Promise<HTMLImageElement | null> {
  if (!url || typeof Image === 'undefined') return null;
  const trimmed = url.trim();
  const isHttp = trimmed.startsWith('http://') || trimmed.startsWith('https://');
  if (!isHttp && !trimmed.startsWith('data:')) {
    return null;
  }

  // Route external HTTP(S) images through our same-origin proxy so Canvas never triggers CORS errors
  const resolvedSrc =
    isHttp && typeof window !== 'undefined' && window.location?.origin?.startsWith('http')
      ? `/api/image-proxy?url=${encodeURIComponent(trimmed)}`
      : trimmed;

  return new Promise<HTMLImageElement | null>((resolve) => {
    let settled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, timeoutMs);

    img.onload = () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve(img.naturalWidth > 0 ? img : null);
      }
    };
    img.onerror = () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        resolve(null);
      }
    };
    img.src = resolvedSrc;
  });
}

function drawCoverImageInRoundedFrame(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number
): void {
  ctx.save();
  drawRoundedRectPath(ctx, x, y, w, h, radius);
  ctx.clip();

  const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const frameRatio = w / Math.max(1, h);
  let drawW = w;
  let drawH = h;
  let dx = x;
  let dy = y;
  if (imgRatio > frameRatio) {
    drawW = h * imgRatio;
    dx = x - (drawW - w) / 2;
  } else {
    drawH = w / imgRatio;
    dy = y - (drawH - h) / 2;
  }
  ctx.drawImage(img, dx, dy, drawW, drawH);

  // Subtle editorial vignette for depth
  const vignette = ctx.createLinearGradient(0, y, 0, y + h);
  vignette.addColorStop(0, 'rgba(5, 5, 7, 0.12)');
  vignette.addColorStop(0.65, 'rgba(5, 5, 7, 0.18)');
  vignette.addColorStop(1, 'rgba(5, 5, 7, 0.72)');
  ctx.fillStyle = vignette;
  ctx.fillRect(x, y, w, h);

  ctx.restore();
}

function drawAppleTitaniumBackdrop(
  ctx: CanvasRenderingContext2D,
  m: GraphicLayoutMetrics,
  accentA: string,
  accentB: string
): void {
  // Base Space Obsidian #050507
  ctx.fillStyle = '#050507';
  ctx.fillRect(0, 0, m.width, m.height);

  // Top-right Sapphire / Template radial light mesh
  const g1 = ctx.createRadialGradient(
    m.width * 0.86,
    m.height * 0.16,
    24,
    m.width * 0.86,
    m.height * 0.16,
    m.width * 0.88
  );
  g1.addColorStop(0, accentA);
  g1.addColorStop(0.55, 'rgba(10, 132, 255, 0.06)');
  g1.addColorStop(1, 'rgba(5, 5, 7, 0)');
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, m.width, m.height);

  // Bottom-left Champagne Gold radial light mesh
  const g2 = ctx.createRadialGradient(
    m.width * 0.14,
    m.height * 0.78,
    24,
    m.width * 0.14,
    m.height * 0.78,
    m.width * 0.82
  );
  g2.addColorStop(0, accentB);
  g2.addColorStop(0.5, 'rgba(255, 179, 64, 0.05)');
  g2.addColorStop(1, 'rgba(5, 5, 7, 0)');
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, m.width, m.height);

  // Subtle architectural tactical grid lines (Apple Pro precision)
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.032)';
  ctx.lineWidth = 1;
  const step = 90;
  for (let gx = step; gx < m.width; gx += step) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, m.height);
    ctx.stroke();
  }
  for (let gy = step; gy < m.height; gy += step) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(m.width, gy);
    ctx.stroke();
  }
  ctx.restore();

  // Subtle outer brushed-titanium hairline frame inside safe bounds
  ctx.save();
  drawRoundedRectPath(
    ctx,
    m.contentX - 24,
    m.contentY - 12,
    m.contentWidth + 48,
    m.contentHeight + 24,
    38
  );
  ctx.fillStyle = 'rgba(18, 19, 26, 0.42)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

function drawBrandHeader(
  ctx: CanvasRenderingContext2D,
  m: GraphicLayoutMetrics,
  lang: Language,
  rightBadgeText: string,
  rightBadgeTone: { fill: string; stroke: string; text: string; dot?: string }
): number {
  const headerY = m.contentY + 20;
  const wordmark = getBrandWordmarkParts(lang);

  // Subtle glowing brand crest square
  const iconSize = 44;
  ctx.save();
  drawRoundedRectPath(ctx, m.contentX + 8, headerY + 2, iconSize, iconSize, 13);
  const iconGrad = ctx.createLinearGradient(
    m.contentX + 8,
    headerY + 2,
    m.contentX + 8 + iconSize,
    headerY + 2 + iconSize
  );
  iconGrad.addColorStop(0, '#0A84FF');
  iconGrad.addColorStop(1, '#FFB340');
  ctx.fillStyle = iconGrad;
  ctx.fill();

  // Crisp geometric VeloGoal "V" speed-wing mark
  const bx = m.contentX + 8;
  const by = headerY + 2;
  const s = iconSize / 24;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(bx + 3.75 * s, by + 5.5 * s);
  ctx.lineTo(bx + 8.1 * s, by + 5.5 * s);
  ctx.lineTo(bx + 12.1 * s, by + 15.85 * s);
  ctx.lineTo(bx + 16.75 * s, by + 5.5 * s);
  ctx.lineTo(bx + 20.35 * s, by + 5.5 * s);
  ctx.lineTo(bx + 13.85 * s, by + 19.25 * s);
  ctx.lineTo(bx + 10.35 * s, by + 19.25 * s);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Two-tone brand wordmark
  ctx.save();
  ctx.font = '800 34px "Plus Jakarta Sans", -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const textStartX = m.contentX + 8 + iconSize + 16;
  const midY = headerY + 24;
  ctx.fillStyle = '#F5F5F7';
  ctx.fillText(wordmark.primary, textStartX, midY);
  if (wordmark.accent) {
    const primaryW = ctx.measureText(
      wordmark.hasSpace ? `${wordmark.primary} ` : wordmark.primary
    ).width;
    ctx.fillStyle = '#FFB340';
    ctx.fillText(wordmark.accent, textStartX + primaryW, midY);
  }
  ctx.restore();

  // Right-aligned frosted status pill
  const pillFont = '700 21px "JetBrains Mono", monospace';
  const dotExtra = rightBadgeTone.dot ? 20 : 0;
  const pillW = measurePillWidth(ctx, rightBadgeText, pillFont, 22) + dotExtra;
  drawLabeledPill(
    ctx,
    m.contentX + m.contentWidth - pillW - 8,
    headerY,
    rightBadgeText,
    {
      font: pillFont,
      textColor: rightBadgeTone.text,
      fill: rightBadgeTone.fill,
      stroke: rightBadgeTone.stroke,
      height: 46,
      padX: 22,
      dotColor: rightBadgeTone.dot,
    }
  );

  // Hairline divider
  const lineY = headerY + 66;
  ctx.save();
  const divGrad = ctx.createLinearGradient(
    m.contentX + 8,
    lineY,
    m.contentX + m.contentWidth - 8,
    lineY
  );
  divGrad.addColorStop(0, 'rgba(255,255,255,0.16)');
  divGrad.addColorStop(0.5, 'rgba(255,179,64,0.22)');
  divGrad.addColorStop(1, 'rgba(255,255,255,0.06)');
  ctx.strokeStyle = divGrad;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(m.contentX + 8, lineY);
  ctx.lineTo(m.contentX + m.contentWidth - 8, lineY);
  ctx.stroke();
  ctx.restore();

  return lineY + 26;
}

function drawFooterBar(
  ctx: CanvasRenderingContext2D,
  m: GraphicLayoutMetrics,
  leftText: string,
  rightText: string
): void {
  const footerY = m.contentY + m.contentHeight - 44;
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(m.contentX + 8, footerY - 18);
  ctx.lineTo(m.contentX + m.contentWidth - 8, footerY - 18);
  ctx.stroke();

  ctx.fillStyle = '#A1A1AA';
  ctx.font = '600 20px "JetBrains Mono", monospace';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(leftText, m.contentX + 8, footerY + 8);

  ctx.fillStyle = '#FFB340';
  ctx.font = '700 20px "JetBrains Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText(rightText, m.contentX + m.contentWidth - 8, footerY + 8);
  ctx.restore();
}

function drawClubEmblemCircle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  shortName: string,
  primaryColor: string,
  logoImg: HTMLImageElement | null,
  isDarkLogo = false
): void {
  ctx.save();
  // Outer glass ring (soft white backing pill ONLY for dark-ink crests on Dark Titanium canvas)
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle =
    logoImg && isDarkLogo ? 'rgba(255, 255, 255, 0.94)' : 'rgba(255, 255, 255, 0.06)';
  ctx.fill();
  ctx.strokeStyle =
    logoImg && isDarkLogo ? 'rgba(255, 255, 255, 0.45)' : 'rgba(255, 255, 255, 0.2)';
  ctx.lineWidth = 2;
  ctx.stroke();

  if (logoImg) {
    const pad = Math.max(8, Math.round(radius * 0.2));
    const maxDim = (radius - pad) * 2;
    const scale = Math.min(
      maxDim / Math.max(1, logoImg.naturalWidth),
      maxDim / Math.max(1, logoImg.naturalHeight)
    );
    const dw = logoImg.naturalWidth * scale;
    const dh = logoImg.naturalHeight * scale;
    ctx.drawImage(logoImg, cx - dw / 2, cy - dh / 2, dw, dh);
  } else {
    // Luxury monochrome + club-accent monogram
    const grad = ctx.createRadialGradient(cx, cy - radius * 0.3, 4, cx, cy, radius);
    grad.addColorStop(0, primaryColor || '#0A84FF');
    grad.addColorStop(1, '#12131A');
    ctx.beginPath();
    ctx.arc(cx, cy, radius - 6, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 ${Math.round(radius * 0.56)}px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(shortName.slice(0, 3).toUpperCase(), cx, cy + 2);
  }
  ctx.restore();
}

/* -------------------------------------------------------------------------- */
/*  Template 1: News Poster                                                   */
/* -------------------------------------------------------------------------- */

async function renderNewsPosterTemplate(
  ctx: CanvasRenderingContext2D,
  m: GraphicLayoutMetrics,
  item: Extract<StudioItem, { type: 'news' }>,
  lang: Language,
  clubsById: Record<string, Club>
): Promise<void> {
  const art = item.data;
  drawAppleTitaniumBackdrop(
    ctx,
    m,
    'rgba(10, 132, 255, 0.26)',
    'rgba(255, 179, 64, 0.16)'
  );

  const topY = drawBrandHeader(
    ctx,
    m,
    lang,
    lang === 'pl' ? 'NEWS DNIA' : 'TOP STORY',
    {
      fill: 'rgba(255, 179, 64, 0.14)',
      stroke: 'rgba(255, 179, 64, 0.42)',
      text: '#FFB340',
      dot: '#FFB340',
    }
  );

  const leagueObj = ALL_COMPETITIONS.find((l) => l.id === art.leagueId);
  const leagueLabel = (leagueObj?.name[lang] ?? 'FOOTBALL').toUpperCase();
  const sourceLabel = art.sourceName.toUpperCase().slice(0, 26);
  const firstClub = art.clubIds[0] ? clubsById[art.clubIds[0]] : undefined;
  const leagueLogoUrl = getLeagueLogoUrl(art.leagueId);
  const firstClubLogoUrl = firstClub
    ? getClubCrestUrl(firstClub.id, undefined, firstClub.name)
    : undefined;

  const [img, leagueLogoImg, clubCrestImg] = await Promise.all([
    loadCorsImageSafe(art.imageUrl),
    loadCorsImageSafe(leagueLogoUrl, 1800),
    firstClubLogoUrl ? loadCorsImageSafe(firstClubLogoUrl, 1800) : Promise.resolve(null),
  ]);

  // League & Source frosted glass pills
  const pillFont = '700 20px "JetBrains Mono", monospace';
  const leagueW = drawLabeledPill(ctx, m.contentX + 8, topY, leagueLabel, {
    font: pillFont,
    textColor: '#64D2FF',
    fill: 'rgba(10, 132, 255, 0.16)',
    stroke: 'rgba(10, 132, 255, 0.4)',
    height: 44,
    padX: 22,
    logoImg: leagueLogoImg,
    logoDarkBacking: isDarkLeagueLogo(art.leagueId),
  });

  drawLabeledPill(ctx, m.contentX + 8 + leagueW + 14, topY, sourceLabel, {
    font: pillFont,
    textColor: '#E4E4E7',
    fill: 'rgba(255, 255, 255, 0.08)',
    stroke: 'rgba(255, 255, 255, 0.16)',
    height: 44,
    padX: 22,
  });

  // Clean framed artwork container
  const frameX = m.contentX + 8;
  const frameY = topY + 66;
  const frameW = m.contentWidth - 16;
  const frameH = m.format === '9:16' ? 430 : 475;

  if (img) {
    drawCoverImageInRoundedFrame(ctx, img, frameX, frameY, frameW, frameH, 30);
    // Crisp glass border over photo
    ctx.save();
    drawRoundedRectPath(ctx, frameX, frameY, frameW, frameH, 30);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  } else {
    // Bespoke Apple-Titanium geometric pitch & official club/league crest fallback
    const accentColor = firstClub?.primaryColor ?? '#0A84FF';

    ctx.save();
    drawRoundedRectPath(ctx, frameX, frameY, frameW, frameH, 30);
    const cardGrad = ctx.createLinearGradient(frameX, frameY, frameX + frameW, frameY + frameH);
    cardGrad.addColorStop(0, '#0D1322');
    cardGrad.addColorStop(0.55, '#12141E');
    cardGrad.addColorStop(1, '#090A0F');
    ctx.fillStyle = cardGrad;
    ctx.fill();

    // Clip inner pitch lines & radial glow
    ctx.clip();
    const glow = ctx.createRadialGradient(
      frameX + frameW * 0.5,
      frameY + frameH * 0.45,
      20,
      frameX + frameW * 0.5,
      frameY + frameH * 0.45,
      frameW * 0.55
    );
    glow.addColorStop(0, 'rgba(10, 132, 255, 0.34)');
    glow.addColorStop(0.6, 'rgba(255, 179, 64, 0.14)');
    glow.addColorStop(1, 'rgba(5, 5, 7, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(frameX, frameY, frameW, frameH);

    // Subtle stadium center-circle tactical geometry
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(frameX + frameW / 2, frameY + frameH / 2, 128, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(frameX + frameW / 2, frameY + 24);
    ctx.lineTo(frameX + frameW / 2, frameY + frameH - 24);
    ctx.stroke();

    // Center official club crest or league logo
    const emblemImg = clubCrestImg ?? leagueLogoImg;
    const emblemDark = clubCrestImg
      ? isDarkClubCrest(firstClub?.id, firstClub?.name)
      : isDarkLeagueLogo(art.leagueId);
    drawClubEmblemCircle(
      ctx,
      frameX + frameW / 2,
      frameY + frameH / 2 - 14,
      68,
      firstClub?.shortName ?? leagueLabel.slice(0, 3),
      accentColor,
      emblemImg,
      emblemDark
    );

    // Editorial kicker inside frame bottom
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.font = '700 22px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(
      firstClub ? firstClub.name.toUpperCase() : leagueLabel,
      frameX + frameW / 2,
      frameY + frameH - 42
    );
    ctx.restore();

    ctx.save();
    drawRoundedRectPath(ctx, frameX, frameY, frameW, frameH, 30);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  // Headline with Champagne Gold highlight
  const headlineText = (art.graphicHeadline?.[lang] || art.title[lang]).trim();
  const headlineY = frameY + frameH + 34;
  const afterHeadlineY = drawHighlightedHeadline(
    ctx,
    headlineText,
    m.contentX + 8,
    headlineY,
    m.contentWidth - 16,
    {
      fontSize: m.format === '9:16' ? 54 : 58,
      lineHeight: m.format === '9:16' ? 66 : 70,
      maxLines: 3,
      explicitHighlight: art.keywords?.[0],
    }
  );

  // Clean editorial teaser summary
  const teaserY = afterHeadlineY + 18;
  const maxTeaserBottom = m.contentY + m.contentHeight - 78;
  if (teaserY + 40 < maxTeaserBottom) {
    ctx.save();
    ctx.fillStyle = '#D4D4D8';
    ctx.font = '500 28px "Plus Jakarta Sans", -apple-system, sans-serif';
    ctx.textBaseline = 'alphabetic';
    const teaserLines = wrapPlainLines(
      ctx,
      art.teaser[lang] || art.summary[lang],
      m.contentWidth - 16,
      m.format === '9:16' ? 2 : 3
    );
    teaserLines.forEach((line, idx) => {
      const ly = teaserY + 28 + idx * 40;
      if (ly < maxTeaserBottom) {
        ctx.fillText(line, m.contentX + 8, ly);
      }
    });
    ctx.restore();
  }

  drawFooterBar(
    ctx,
    m,
    `${lang === 'pl' ? 'ŹRÓDŁO' : 'SOURCE'}: ${sourceLabel}`,
    getBrandWatermark(lang)
  );
}

/* -------------------------------------------------------------------------- */
/*  Template 2: Transfer Poster (with 10-Segment Reliability Bar)             */
/* -------------------------------------------------------------------------- */

async function renderTransferPosterTemplate(
  ctx: CanvasRenderingContext2D,
  m: GraphicLayoutMetrics,
  item: Extract<StudioItem, { type: 'transfer' }>,
  lang: Language,
  clubsById: Record<string, Club>
): Promise<void> {
  const tr = item.data;
  const rel = buildReliabilitySegments(tr.reliability);
  const isConfirmed = tr.status === 'confirmed' || tr.reliability >= 9;

  drawAppleTitaniumBackdrop(
    ctx,
    m,
    isConfirmed ? 'rgba(48, 209, 88, 0.22)' : 'rgba(10, 132, 255, 0.26)',
    'rgba(255, 179, 64, 0.20)'
  );

  const statusText = isConfirmed
    ? 'HERE WE GO'
    : tr.reliability >= 7
    ? lang === 'pl'
      ? 'WIARYGODNE'
      : 'RELIABLE'
    : lang === 'pl'
    ? 'PLOTKA'
    : 'RUMOR';

  const topY = drawBrandHeader(ctx, m, lang, statusText, {
    fill: isConfirmed
      ? 'rgba(48, 209, 88, 0.18)'
      : tr.reliability >= 7
      ? 'rgba(255, 179, 64, 0.18)'
      : 'rgba(255, 55, 95, 0.18)',
    stroke: isConfirmed
      ? 'rgba(48, 209, 88, 0.52)'
      : tr.reliability >= 7
      ? 'rgba(255, 179, 64, 0.5)'
      : 'rgba(255, 55, 95, 0.48)',
    text: isConfirmed ? '#30D158' : tr.reliability >= 7 ? '#FFB340' : '#FF375F',
    dot: isConfirmed ? '#30D158' : tr.reliability >= 7 ? '#FFB340' : '#FF375F',
  });

  // Prominent Transfer Status & Position / Fee pills
  const pillFont = '700 20px "JetBrains Mono", monospace';
  const tagText =
    lang === 'pl' ? 'RAPORT TRANSFEROWY' : 'TRANSFER REPORT';
  const w1 = drawLabeledPill(ctx, m.contentX + 8, topY, tagText, {
    font: pillFont,
    textColor: '#64D2FF',
    fill: 'rgba(10, 132, 255, 0.16)',
    stroke: 'rgba(10, 132, 255, 0.38)',
    height: 44,
    padX: 22,
  });
  drawLabeledPill(ctx, m.contentX + 8 + w1 + 14, topY, tr.fee[lang].toUpperCase().slice(0, 26), {
    font: pillFont,
    textColor: '#FFB340',
    fill: 'rgba(255, 179, 64, 0.14)',
    stroke: 'rgba(255, 179, 64, 0.42)',
    height: 44,
    padX: 22,
  });

  // Player / Transfer headline with Champagne Gold highlight
  const displayHeadline = tr.headline?.[lang]?.trim() || tr.playerName;
  const afterTitleY = drawHighlightedHeadline(
    ctx,
    displayHeadline,
    m.contentX + 8,
    topY + 68,
    m.contentWidth - 16,
    {
      fontSize: m.format === '9:16' ? 58 : 64,
      lineHeight: m.format === '9:16' ? 70 : 76,
      maxLines: 3,
      explicitHighlight: tr.playerName.split(/\s+/).slice(-1)[0],
    }
  );

  // Club Tags Transfer Route Card (FROM -> TO) with official ESPN PNG crests
  const fromClub = resolveClubDisplay(tr.fromClubId, tr.fromClub, clubsById, lang);
  const toClub = resolveClubDisplay(tr.toClubId, tr.toClub, clubsById, lang);

  const [fromLogoImg, toLogoImg] = await Promise.all([
    loadCorsImageSafe(getClubCrestUrl(tr.fromClubId, undefined, fromClub.name), 1800),
    loadCorsImageSafe(getClubCrestUrl(tr.toClubId, undefined, toClub.name), 1800),
  ]);

  const routeY = afterTitleY + 26;
  const routeH = 196;
  const routeW = m.contentWidth - 16;
  const cardGap = 96;
  const singleCardW = (routeW - cardGap) / 2;

  // From Club Glass Card
  drawGlassPill(ctx, m.contentX + 8, routeY, singleCardW, routeH, {
    fill: 'rgba(255, 255, 255, 0.055)',
    stroke: 'rgba(255, 255, 255, 0.14)',
    radius: 28,
  });
  drawClubEmblemCircle(
    ctx,
    m.contentX + 8 + singleCardW / 2,
    routeY + 72,
    40,
    fromClub.shortName,
    fromClub.primaryColor,
    fromLogoImg,
    isDarkClubCrest(tr.fromClubId, fromClub.name)
  );
  ctx.save();
  ctx.fillStyle = '#A1A1AA';
  ctx.font = '700 17px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(
    lang === 'pl' ? 'Z KLUBU' : 'FROM',
    m.contentX + 8 + singleCardW / 2,
    routeY + 136
  );
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 26px "Plus Jakarta Sans", sans-serif';
  const fromText = wrapPlainLines(ctx, fromClub.name, singleCardW - 36, 1)[0] ?? fromClub.name;
  ctx.fillText(fromText, m.contentX + 8 + singleCardW / 2, routeY + 170);
  ctx.restore();

  // Illuminated Arrow Pill in center
  const arrowCx = m.contentX + 8 + singleCardW + cardGap / 2;
  const arrowCy = routeY + routeH / 2;
  drawGlassPill(ctx, arrowCx - 34, arrowCy - 34, 68, 68, {
    fill: 'rgba(255, 179, 64, 0.18)',
    stroke: 'rgba(255, 179, 64, 0.5)',
    radius: 34,
  });
  ctx.save();
  ctx.fillStyle = '#FFB340';
  ctx.font = '800 34px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('→', arrowCx, arrowCy + 2);
  ctx.restore();

  // To Club Glass Card (highlighted destination)
  const toCardX = m.contentX + 8 + singleCardW + cardGap;
  drawGlassPill(ctx, toCardX, routeY, singleCardW, routeH, {
    fill: 'rgba(10, 132, 255, 0.13)',
    stroke: 'rgba(10, 132, 255, 0.42)',
    radius: 28,
  });
  drawClubEmblemCircle(
    ctx,
    toCardX + singleCardW / 2,
    routeY + 72,
    40,
    toClub.shortName,
    toClub.primaryColor,
    toLogoImg,
    isDarkClubCrest(tr.toClubId, toClub.name)
  );
  ctx.save();
  ctx.fillStyle = '#64D2FF';
  ctx.font = '700 17px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(
    lang === 'pl' ? 'DO KLUBU' : 'TO',
    toCardX + singleCardW / 2,
    routeY + 136
  );
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 26px "Plus Jakarta Sans", sans-serif';
  const toText = wrapPlainLines(ctx, toClub.name, singleCardW - 36, 1)[0] ?? toClub.name;
  ctx.fillText(toText, toCardX + singleCardW / 2, routeY + 170);
  ctx.restore();

  // 10-Segment Reliability Bar Card
  const relY = routeY + routeH + 28;
  const relH = 166;
  drawGlassPill(ctx, m.contentX + 8, relY, routeW, relH, {
    fill: 'rgba(255, 255, 255, 0.055)',
    stroke: 'rgba(255, 255, 255, 0.14)',
    radius: 28,
  });

  ctx.save();
  ctx.fillStyle = '#A1A1AA';
  ctx.font = '700 20px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText(
    lang === 'pl' ? 'INDEKS WIARYGODNOŚCI ŹRÓDŁA' : 'SOURCE RELIABILITY INDEX',
    m.contentX + 36,
    relY + 48
  );

  ctx.fillStyle = rel.accentColor;
  ctx.font = '800 42px "JetBrains Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText(`${rel.clampedScore}/10`, m.contentX + 8 + routeW - 28, relY + 54);
  ctx.restore();

  // Draw 10 discrete pill segments
  const barX = m.contentX + 36;
  const barY = relY + 86;
  const barW = routeW - 56;
  const segGap = 12;
  const segW = (barW - segGap * 9) / 10;
  const segH = 44;

  rel.segments.forEach((seg, idx) => {
    const sx = barX + idx * (segW + segGap);
    ctx.save();
    drawRoundedRectPath(ctx, sx, barY, segW, segH, 11);
    ctx.fillStyle = seg.color;
    ctx.fill();
    if (seg.active) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.restore();
  });

  // Source note / analysis snippet below Reliability Bar
  const noteY = relY + relH + 30;
  const maxBottom = m.contentY + m.contentHeight - 78;
  const noteText = (tr.aiJustification?.[lang] || tr.sourceNote[lang]).trim();
  if (noteText && noteY + 34 < maxBottom) {
    ctx.save();
    ctx.fillStyle = '#D4D4D8';
    ctx.font = '500 27px "Plus Jakarta Sans", -apple-system, sans-serif';
    ctx.textAlign = 'left';
    const noteLines = wrapPlainLines(ctx, noteText, routeW, 3);
    noteLines.forEach((line, idx) => {
      const ly = noteY + 26 + idx * 40;
      if (ly < maxBottom) {
        ctx.fillText(line, m.contentX + 8, ly);
      }
    });
    ctx.restore();
  }

  drawFooterBar(
    ctx,
    m,
    `${lang === 'pl' ? 'ŹRÓDŁO' : 'SOURCE'}: ${(tr.sourceName ?? 'RSS').toUpperCase().slice(0, 24)}`,
    getBrandWatermark(lang)
  );
}

/* -------------------------------------------------------------------------- */
/*  Template 3: Match Value Poster (Sofascore Top Streak + Best Value Badge)  */
/* -------------------------------------------------------------------------- */

async function renderMatchValuePosterTemplate(
  ctx: CanvasRenderingContext2D,
  m: GraphicLayoutMetrics,
  item: Extract<StudioItem, { type: 'pick' }>,
  lang: Language,
  clubsById: Record<string, Club>,
  matchAnalytics?: MatchMathAnalytics
): Promise<void> {
  const data = extractMatchValuePosterData(item.data, matchAnalytics, clubsById, lang);

  drawAppleTitaniumBackdrop(
    ctx,
    m,
    'rgba(10, 132, 255, 0.28)',
    'rgba(255, 179, 64, 0.22)'
  );

  const topY = drawBrandHeader(
    ctx,
    m,
    lang,
    data.isHotMatch
      ? lang === 'pl'
        ? 'HOT MATCH VALUE'
        : 'HOT MATCH VALUE'
      : lang === 'pl'
      ? 'ANALIZA VALUE'
      : 'MATCH VALUE',
    {
      fill: data.isHotMatch
        ? 'rgba(255, 55, 95, 0.18)'
        : 'rgba(10, 132, 255, 0.18)',
      stroke: data.isHotMatch
        ? 'rgba(255, 55, 95, 0.5)'
        : 'rgba(10, 132, 255, 0.45)',
      text: data.isHotMatch ? '#FF6482' : '#64D2FF',
      dot: data.isHotMatch ? '#FF375F' : '#0A84FF',
    }
  );

  // Load real ESPN league logo & team crests CORS-safely in parallel
  const leagueLogoUrl = getLeagueLogoUrl(item.data.leagueId, item.data.leagueLogoUrl);
  const [leagueLogo, homeLogo, awayLogo] = await Promise.all([
    loadCorsImageSafe(leagueLogoUrl, 1800),
    loadCorsImageSafe(data.homeLogoUrl, 1800),
    loadCorsImageSafe(data.awayLogoUrl, 1800),
  ]);

  // League + Kickoff frosted glass pills
  const pillFont = '700 20px "JetBrains Mono", monospace';
  const w1 = drawLabeledPill(ctx, m.contentX + 8, topY, data.leagueName.toUpperCase(), {
    font: pillFont,
    textColor: '#F5F5F7',
    fill: 'rgba(255, 255, 255, 0.08)',
    stroke: 'rgba(255, 255, 255, 0.16)',
    height: 44,
    padX: 22,
    logoImg: leagueLogo,
    logoDarkBacking: isDarkLeagueLogo(item.data.leagueId),
  });
  drawLabeledPill(ctx, m.contentX + 8 + w1 + 14, topY, data.kickoffText.toUpperCase(), {
    font: pillFont,
    textColor: data.isLive ? '#FF6482' : '#FFB340',
    fill: data.isLive ? 'rgba(255, 55, 95, 0.16)' : 'rgba(255, 179, 64, 0.14)',
    stroke: data.isLive ? 'rgba(255, 55, 95, 0.45)' : 'rgba(255, 179, 64, 0.4)',
    height: 44,
    padX: 22,
    dotColor: data.isLive ? '#FF375F' : undefined,
  });

  // Matchup Header Card (Teams + Crests + VS / Scoreline)
  const cardX = m.contentX + 8;
  const cardW = m.contentWidth - 16;
  const matchupY = topY + 66;
  const matchupH = 228;

  drawGlassPill(ctx, cardX, matchupY, cardW, matchupH, {
    fill: 'rgba(255, 255, 255, 0.055)',
    stroke: 'rgba(255, 255, 255, 0.15)',
    radius: 30,
  });

  const leftCx = cardX + cardW * 0.24;
  const rightCx = cardX + cardW * 0.76;
  const centerCx = cardX + cardW * 0.5;
  const crestCy = matchupY + 88;

  drawClubEmblemCircle(
    ctx,
    leftCx,
    crestCy,
    52,
    data.homeShort,
    data.homeColor,
    homeLogo,
    isDarkClubCrest(item.data.homeClubId, data.homeName)
  );
  drawClubEmblemCircle(
    ctx,
    rightCx,
    crestCy,
    52,
    data.awayShort,
    data.awayColor,
    awayLogo,
    isDarkClubCrest(item.data.awayClubId, data.awayName)
  );

  // Center VS or Live Score badge
  drawGlassPill(ctx, centerCx - 54, crestCy - 30, 108, 60, {
    fill: data.scorelineText ? 'rgba(255, 55, 95, 0.18)' : 'rgba(255, 255, 255, 0.08)',
    stroke: data.scorelineText ? 'rgba(255, 55, 95, 0.45)' : 'rgba(255, 255, 255, 0.2)',
    radius: 30,
  });
  ctx.save();
  ctx.fillStyle = data.scorelineText ? '#FFFFFF' : '#FFB340';
  ctx.font = '800 28px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(data.scorelineText ?? 'VS', centerCx, crestCy + 2);

  // Team names
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 29px "Plus Jakarta Sans", sans-serif';
  const homeLine = wrapPlainLines(ctx, data.homeName, cardW * 0.42, 1)[0] ?? data.homeName;
  const awayLine = wrapPlainLines(ctx, data.awayName, cardW * 0.42, 1)[0] ?? data.awayName;
  ctx.fillText(homeLine, leftCx, matchupY + 178);
  ctx.fillText(awayLine, rightCx, matchupY + 178);
  ctx.restore();

  // Sofascore Top Streak Card
  const streakY = matchupY + matchupH + 26;
  const streakH = 190;
  drawGlassPill(ctx, cardX, streakY, cardW, streakH, {
    fill: 'rgba(10, 132, 255, 0.11)',
    stroke: 'rgba(10, 132, 255, 0.36)',
    radius: 28,
  });

  // Left ratio pill (e.g. 8/10)
  drawGlassPill(ctx, cardX + 28, streakY + 34, 182, 122, {
    fill: 'rgba(5, 5, 7, 0.72)',
    stroke: 'rgba(10, 132, 255, 0.5)',
    radius: 24,
  });
  ctx.save();
  ctx.fillStyle = '#64D2FF';
  ctx.font = '800 50px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(data.topStreakRatio, cardX + 28 + 91, streakY + 84);
  ctx.fillStyle = '#A1A1AA';
  ctx.font = '700 18px "JetBrains Mono", monospace';
  ctx.fillText(`${data.topStreakPct}%`, cardX + 28 + 91, streakY + 130);

  // Streak details on right
  const sTextX = cardX + 236;
  const sTextMaxW = cardW - 264;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#64D2FF';
  ctx.font = '700 19px "JetBrains Mono", monospace';
  ctx.fillText(
    lang === 'pl' ? 'TOP SERIA STATYSTYCZNA' : 'TOP STATISTICAL STREAK',
    sTextX,
    streakY + 56
  );

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 32px "Plus Jakarta Sans", sans-serif';
  const streakLines = wrapPlainLines(
    ctx,
    `${data.topStreakTeam} · ${data.topStreakLabel}`,
    sTextMaxW,
    2
  );
  streakLines.forEach((line, i) => {
    ctx.fillText(line, sTextX, streakY + 102 + i * 40);
  });
  ctx.restore();

  // Champagne Gold Best Value Badge Card
  const valY = streakY + streakH + 26;
  const valH = 228;
  ctx.save();
  drawRoundedRectPath(ctx, cardX, valY, cardW, valH, 30);
  const valGrad = ctx.createLinearGradient(cardX, valY, cardX + cardW, valY + valH);
  valGrad.addColorStop(0, 'rgba(255, 179, 64, 0.22)');
  valGrad.addColorStop(0.55, 'rgba(255, 179, 64, 0.08)');
  valGrad.addColorStop(1, 'rgba(10, 132, 255, 0.14)');
  ctx.fillStyle = valGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 179, 64, 0.62)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.restore();

  // Best Value header + edge chip
  drawLabeledPill(
    ctx,
    cardX + 28,
    valY + 26,
    lang === 'pl' ? 'BEST VALUE PICK' : 'BEST VALUE PICK',
    {
      font: '800 19px "JetBrains Mono", monospace',
      textColor: '#050507',
      fill: '#FFB340',
      stroke: '#FFB340',
      height: 38,
      padX: 18,
    }
  );

  const edgeText =
    data.bestValueEdgePct >= 0
      ? `VALUE +${data.bestValueEdgePct}%`
      : `VALUE ${data.bestValueEdgePct}%`;
  const edgeW = measurePillWidth(ctx, edgeText, '800 20px "JetBrains Mono", monospace', 20);
  drawLabeledPill(ctx, cardX + cardW - edgeW - 28, valY + 26, edgeText, {
    font: '800 20px "JetBrains Mono", monospace',
    textColor: data.bestValueEdgePct >= 0 ? '#30D158' : '#FFB340',
    fill: 'rgba(5, 5, 7, 0.72)',
    stroke: data.bestValueEdgePct >= 0 ? 'rgba(48, 209, 88, 0.55)' : 'rgba(255, 179, 64, 0.45)',
    height: 38,
    padX: 20,
  });

  ctx.save();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 40px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const pickLine = wrapPlainLines(ctx, data.bestValueLabel, cardW - 56, 1)[0] ?? data.bestValueLabel;
  ctx.fillText(pickLine, cardX + 28, valY + 124);

  // Explicit "Szansa 80% • Kurs 1.55" readout pill
  drawLabeledPill(ctx, cardX + 28, valY + 148, data.bestValueBadgeLine, {
    font: '700 26px "JetBrains Mono", monospace',
    textColor: '#FFB340',
    fill: 'rgba(5, 5, 7, 0.72)',
    stroke: 'rgba(255, 179, 64, 0.45)',
    height: 52,
    padX: 24,
  });
  ctx.restore();

  // Compact 1 / X / 2 Model Probability Bar (if space permits above footer)
  const probY = valY + valH + 28;
  const maxBottom = m.contentY + m.contentHeight - 74;
  if (probY + 72 < maxBottom) {
    ctx.save();
    ctx.fillStyle = '#A1A1AA';
    ctx.font = '700 18px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(
      `1 (${data.probabilities.home}%)`,
      cardX + 4,
      probY + 18
    );
    ctx.textAlign = 'center';
    ctx.fillText(
      `X (${data.probabilities.draw}%)`,
      cardX + cardW / 2,
      probY + 18
    );
    ctx.textAlign = 'right';
    ctx.fillText(
      `2 (${data.probabilities.away}%)`,
      cardX + cardW - 4,
      probY + 18
    );

    const barTop = probY + 34;
    const barH = 18;
    const gap = 8;
    const usableW = cardW - gap * 2;
    const wHome = Math.max(24, (usableW * data.probabilities.home) / 100);
    const wDraw = Math.max(24, (usableW * data.probabilities.draw) / 100);
    const wAway = Math.max(24, usableW - wHome - wDraw);

    drawRoundedRectPath(ctx, cardX, barTop, wHome, barH, 9);
    ctx.fillStyle = '#0A84FF';
    ctx.fill();

    drawRoundedRectPath(ctx, cardX + wHome + gap, barTop, wDraw, barH, 9);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
    ctx.fill();

    drawRoundedRectPath(ctx, cardX + wHome + gap + wDraw + gap, barTop, wAway, barH, 9);
    ctx.fillStyle = '#FFB340';
    ctx.fill();
    ctx.restore();
  }

  drawFooterBar(
    ctx,
    m,
    lang === 'pl' ? '18+ | Analiza statystyczna' : '18+ | Statistical analysis',
    getBrandName(lang).toUpperCase()
  );
}

/* -------------------------------------------------------------------------- */
/*  Optional Preview-Only TikTok Safe Zone Overlay                            */
/* -------------------------------------------------------------------------- */

function drawTikTokSafeZoneGuides(
  ctx: CanvasRenderingContext2D,
  m: GraphicLayoutMetrics,
  lang: Language
): void {
  if (m.format !== '9:16') return;
  ctx.save();
  // Shaded top 15% & bottom 22% UI danger zones
  ctx.fillStyle = 'rgba(255, 55, 95, 0.14)';
  ctx.fillRect(0, 0, m.width, m.safeTop);
  ctx.fillRect(0, m.height - m.safeBottom, m.width, m.safeBottom);

  ctx.strokeStyle = 'rgba(255, 55, 95, 0.72)';
  ctx.lineWidth = 3;
  ctx.setLineDash([16, 12]);
  ctx.beginPath();
  ctx.moveTo(0, m.safeTop);
  ctx.lineTo(m.width, m.safeTop);
  ctx.moveTo(0, m.height - m.safeBottom);
  ctx.lineTo(m.width, m.height - m.safeBottom);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.font = '700 22px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    lang === 'pl'
      ? 'STREFA BEZPIECZNA TIKTOK · GÓRA 15% (288px)'
      : 'TIKTOK SAFE ZONE · TOP 15% (288px)',
    m.width / 2,
    m.safeTop / 2
  );
  ctx.fillText(
    lang === 'pl'
      ? 'STREFA UI TIKTOK · DÓŁ 22% (422px)'
      : 'TIKTOK UI ZONE · BOTTOM 22% (422px)',
    m.width / 2,
    m.height - m.safeBottom / 2
  );
  ctx.restore();
}

/* -------------------------------------------------------------------------- */
/*  Public Canvas Rendering & PNG Download API                                */
/* -------------------------------------------------------------------------- */

export interface RenderAppleGraphicOptions {
  item: StudioItem;
  format: StudioFormat;
  lang: Language;
  clubsById?: Record<string, Club>;
  matchAnalytics?: MatchMathAnalytics;
  /** Preview-only TikTok 15%/22% visual guide lines. ALWAYS false on PNG export. */
  showSafeZoneGuides?: boolean;
}

export async function renderAppleGraphicToCanvas(
  canvas: HTMLCanvasElement,
  options: RenderAppleGraphicOptions
): Promise<GraphicLayoutMetrics> {
  const metrics = getGraphicLayoutMetrics(options.format);
  canvas.width = metrics.width;
  canvas.height = metrics.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return metrics;

  const clubs = options.clubsById ?? CLUBS_BY_ID;

  // Ensure web fonts are settled when available in browser
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await Promise.race([
        document.fonts.ready,
        new Promise((resolve) => setTimeout(resolve, 400)),
      ]);
    } catch {
      // Proceed cleanly with system font stack
    }
  }

  if (options.item.type === 'news') {
    await renderNewsPosterTemplate(ctx, metrics, options.item, options.lang, clubs);
  } else if (options.item.type === 'transfer') {
    await renderTransferPosterTemplate(ctx, metrics, options.item, options.lang, clubs);
  } else {
    await renderMatchValuePosterTemplate(
      ctx,
      metrics,
      options.item,
      options.lang,
      clubs,
      options.matchAnalytics
    );
  }

  if (options.showSafeZoneGuides) {
    drawTikTokSafeZoneGuides(ctx, metrics, options.lang);
  }

  return metrics;
}

export async function generateAppleGraphicDataUrl(
  options: Omit<RenderAppleGraphicOptions, 'showSafeZoneGuides'>
): Promise<string | null> {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  await renderAppleGraphicToCanvas(canvas, {
    ...options,
    showSafeZoneGuides: false,
  });
  try {
    return canvas.toDataURL('image/png');
  } catch {
    // Re-render without external images in the unlikely event a browser still flags taint
    const sanitizedItem: StudioItem =
      options.item.type === 'news'
        ? { type: 'news', data: { ...options.item.data, imageUrl: undefined } }
        : options.item.type === 'pick'
        ? {
            type: 'pick',
            data: {
              ...options.item.data,
              homeLogoUrl: undefined,
              awayLogoUrl: undefined,
            },
          }
        : options.item;
    await renderAppleGraphicToCanvas(canvas, {
      ...options,
      item: sanitizedItem,
      showSafeZoneGuides: false,
    });
    return canvas.toDataURL('image/png');
  }
}

export async function downloadAppleGraphicPng(
  options: Omit<RenderAppleGraphicOptions, 'showSafeZoneGuides'>
): Promise<{ ok: boolean; filename: string; width: number; height: number }> {
  const metrics = getGraphicLayoutMetrics(options.format);
  const filename = buildAppleGraphicFilename(
    options.item,
    options.format,
    options.lang,
    options.clubsById ?? CLUBS_BY_ID
  );
  try {
    const dataUrl = await generateAppleGraphicDataUrl(options);
    if (!dataUrl) {
      return { ok: false, filename, width: metrics.width, height: metrics.height };
    }
    const link = document.createElement('a');
    link.download = filename;
    link.href = dataUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return { ok: true, filename, width: metrics.width, height: metrics.height };
  } catch {
    return { ok: false, filename, width: metrics.width, height: metrics.height };
  }
}
