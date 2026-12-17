import { GoogleGenAI, Type, type Schema } from '@google/genai';
import type { FormResult } from '../src/types/portal';
import type { AiClientLike } from './ai-processor';
import type { MatchOddsSnapshot, TeamFormStats } from './match-store';

export const DEFAULT_MATCH_ANALYZER_MODEL =
  process.env.GEMINI_MODEL || 'gemini-2.5-flash';

export const DISCLAIMER_PL =
  '18+ | Analiza ma charakter wyłącznie informacyjno-statystyczny i nie stanowi porady bukmacherskiej.';
export const DISCLAIMER_EN =
  '18+ | Pre-match statistical analysis for informational purposes only — not betting advice.';

export interface MatchStatisticalPayload {
  matchExternalId: string;
  leagueName: string;
  competitionCode: string;
  homeTeam: string;
  awayTeam: string;
  kickoffAt: string;
  homeForm: FormResult[];
  awayForm: FormResult[];
  homeStats: TeamFormStats;
  awayStats: TeamFormStats;
  odds: MatchOddsSnapshot | null;
}

export interface QuantitativeMatchAnalysis {
  probHome: number;
  probDraw: number;
  probAway: number;
  recommendedPickPl: string;
  recommendedPickEn: string;
  confidenceStars: 1 | 2 | 3 | 4 | 5;
  keyStatBadgePl: string;
  keyStatBadgeEn: string;
  statsSummaryPl: string;
  statsSummaryEn: string;
  valueScore: number; // 1-100
  igCaptionPl: string;
  igCaptionEn: string;
  tiktokScriptPl: string;
  tiktokScriptEn: string;
  keyStatsPl: string[];
  keyStatsEn: string[];
}

export interface MatchAnalyzerOptions {
  client?: AiClientLike;
  apiKey?: string;
  model?: string;
}

export const AI_MATCH_ANALYSIS_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    probHome: {
      type: Type.INTEGER,
      description: 'Estimated home win probability percentage (integer 1-98). probHome + probDraw + probAway MUST equal 100.',
    },
    probDraw: {
      type: Type.INTEGER,
      description: 'Estimated draw probability percentage (integer 1-98). probHome + probDraw + probAway MUST equal 100.',
    },
    probAway: {
      type: Type.INTEGER,
      description: 'Estimated away win probability percentage (integer 1-98). probHome + probDraw + probAway MUST equal 100.',
    },
    recommendedPickPl: {
      type: Type.STRING,
      description:
        'Specific, data-backed Polish statistical selection (e.g. "Powyżej 2.5 gola", "Wygrana gospodarzy (1)", "Obie drużyny strzelą (BTTS)").',
    },
    recommendedPickEn: {
      type: Type.STRING,
      description:
        'Specific, data-backed English statistical selection (e.g. "Over 2.5 Goals", "Home Win (1)", "Both Teams to Score (BTTS)").',
    },
    confidenceStars: {
      type: Type.INTEGER,
      description: 'Integer 1 to 5 reflecting statistical alignment and sample consistency.',
    },
    keyStatBadgePl: {
      type: Type.STRING,
      description: '1 punchy Polish micro-stat for UI badges and graphics (e.g. "Śr. 3.6 gola w ost. 5 meczach").',
    },
    keyStatBadgeEn: {
      type: Type.STRING,
      description: '1 punchy English micro-stat for UI badges and graphics (e.g. "Avg. 3.6 goals in last 5").',
    },
    statsSummaryPl: {
      type: Type.STRING,
      description: 'Exactly 2 sharp Polish sentences grounded strictly in the provided numbers and form trends. No hype or guaranteed-win claims.',
    },
    statsSummaryEn: {
      type: Type.STRING,
      description: 'Exactly 2 sharp English sentences grounded strictly in the provided numbers and form trends. No hype or guaranteed-win claims.',
    },
    valueScore: {
      type: Type.INTEGER,
      description:
        'Internal 1-100 quantitative value score comparing estimated probability against implied bookmaker odds (or statistical edge if odds unavailable).',
    },
    igCaptionPl: {
      type: Type.STRING,
      description:
        'Polish Instagram pre-match statistical analysis caption (never gambling promises), ending with an 18+ informational disclaimer.',
    },
    igCaptionEn: {
      type: Type.STRING,
      description:
        'English Instagram pre-match statistical analysis caption (never gambling promises), ending with an 18+ informational disclaimer.',
    },
    tiktokScriptPl: {
      type: Type.STRING,
      description:
        '15-second Polish TikTok pre-match statistical analysis voiceover script with [HOOK 0–3s], [CORE STORY 3–12s], [ENGAGEMENT CTA 12–15s], ending with an 18+ informational disclaimer.',
    },
    tiktokScriptEn: {
      type: Type.STRING,
      description:
        '15-second English TikTok pre-match statistical analysis voiceover script with [HOOK 0–3s], [CORE STORY 3–12s], [ENGAGEMENT CTA 12–15s], ending with an 18+ informational disclaimer.',
    },
  },
  required: [
    'probHome',
    'probDraw',
    'probAway',
    'recommendedPickPl',
    'recommendedPickEn',
    'confidenceStars',
    'keyStatBadgePl',
    'keyStatBadgeEn',
    'statsSummaryPl',
    'statsSummaryEn',
    'valueScore',
    'igCaptionPl',
    'igCaptionEn',
    'tiktokScriptPl',
    'tiktokScriptEn',
  ],
};

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function clampInt(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(n)));
}

/**
 * Guarantees three positive integers summing strictly to 100.
 */
export function normalizeProbabilitiesTo100(
  rawHome: number,
  rawDraw: number,
  rawAway: number
): { probHome: number; probDraw: number; probAway: number } {
  const h = Number.isFinite(rawHome) && rawHome > 0 ? rawHome : 34;
  const d = Number.isFinite(rawDraw) && rawDraw > 0 ? rawDraw : 33;
  const a = Number.isFinite(rawAway) && rawAway > 0 ? rawAway : 33;
  const total = h + d + a;

  const exact = [
    { key: 'h' as const, val: (h / total) * 100 },
    { key: 'd' as const, val: (d / total) * 100 },
    { key: 'a' as const, val: (a / total) * 100 },
  ];

  // Largest-remainder method guarantees exact sum = 100
  const floored = exact.map((e) => ({
    key: e.key,
    intVal: Math.max(1, Math.floor(e.val)),
    rem: e.val - Math.floor(e.val),
  }));

  let sum = floored.reduce((acc, item) => acc + item.intVal, 0);
  if (sum < 100) {
    const byRemDesc = [...floored].sort((x, y) => y.rem - x.rem);
    let idx = 0;
    while (sum < 100) {
      byRemDesc[idx % byRemDesc.length].intVal += 1;
      sum += 1;
      idx += 1;
    }
  } else if (sum > 100) {
    const byValDesc = [...floored].sort((x, y) => y.intVal - x.intVal);
    let idx = 0;
    while (sum > 100) {
      const target = byValDesc[idx % byValDesc.length];
      if (target.intVal > 1) {
        target.intVal -= 1;
        sum -= 1;
      }
      idx += 1;
    }
  }

  return {
    probHome: floored.find((f) => f.key === 'h')!.intVal,
    probDraw: floored.find((f) => f.key === 'd')!.intVal,
    probAway: floored.find((f) => f.key === 'a')!.intVal,
  };
}

/**
 * Strips prohibited gambling-promise hype phrases to keep social copy
 * compliant with Instagram and TikTok policies.
 */
export function sanitizeComplianceText(text: string, lang: 'pl' | 'en'): string {
  const cleaned = text.trim();
  if (lang === 'pl') {
    return cleaned
      .replace(/\bpewniak(i|ów|a|iem)?\b/gi, 'faworyt statystyczny')
      .replace(/\bgwarantowan[aey]\s+wygran[aey]\b/gi, 'przewaga statystyczna')
      .replace(/\b100%\s*(pewn|wygran|sukces)\w*/gi, 'wysokie dopasowanie modelu')
      .replace(/\błatw[ae]\s+pieniądze\b/gi, 'ciekawy trend statystyczny');
  }
  return cleaned
    .replace(/\bguaranteed\s+win(ner)?\b/gi, 'statistical edge')
    .replace(/\b100%\s*(sure|lock|win|guaranteed)\b/gi, 'strong statistical alignment')
    .replace(/\bfree\s+money\b/gi, 'notable statistical trend')
    .replace(/\block\s+of\s+the\s+(day|week|century)\b/gi, 'top statistical angle');
}

/**
 * Automatically ensures a clean 18+ informational disclaimer is appended at the bottom
 * of every social caption/script without duplicating it.
 */
export function appendComplianceDisclaimer(text: string, lang: 'pl' | 'en'): string {
  const sanitized = sanitizeComplianceText(text, lang);
  const disclaimer = lang === 'pl' ? DISCLAIMER_PL : DISCLAIMER_EN;

  // Check if an 18+ informational disclaimer is already present at the end
  if (/18\+/.test(sanitized) && /(informacyjno-statystyczn|informational)/i.test(sanitized)) {
    return sanitized;
  }

  return `${sanitized}\n\n${disclaimer}`;
}

/**
 * Normalizes summary copy to exactly 2 crisp sentences grounded in numbers.
 */
export function ensureExactlyTwoSentences(
  text: string | undefined,
  fallbackSentence1: string,
  fallbackSentence2: string
): string {
  const cleaned = (text || '').trim().replace(/\s+/g, ' ');
  if (!cleaned) {
    return `${fallbackSentence1} ${fallbackSentence2}`;
  }

  // Split on sentence boundaries (avoiding decimals like 2.5 or 3.6)
  const parts = cleaned
    .split(/(?<!\d)[.!?]+(?:\s+|$)/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (parts.length >= 2) {
    const s1 = /[.!?]$/.test(parts[0]) ? parts[0] : `${parts[0]}.`;
    const s2 = /[.!?]$/.test(parts[1]) ? parts[1] : `${parts[1]}.`;
    return `${s1} ${s2}`;
  }

  const s1 = /[.!?]$/.test(parts[0]) ? parts[0] : `${parts[0]}.`;
  return `${s1} ${fallbackSentence2}`;
}

/**
 * Computes an objective 1–100 valueScore comparing estimated probabilities against
 * implied bookmaker odds (or pure sample consistency when odds are unavailable).
 */
export function computeQuantitativeValueScore(params: {
  probHome: number;
  probDraw: number;
  probAway: number;
  expectedTotalGoals: number;
  confidenceStars: number;
  odds: MatchOddsSnapshot | null;
}): number {
  const { probHome, probDraw, probAway, expectedTotalGoals, confidenceStars, odds } = params;

  const edges: number[] = [];
  if (odds?.home && odds.home > 1) {
    edges.push(probHome / 100 - 1 / odds.home);
  }
  if (odds?.draw && odds.draw > 1) {
    edges.push(probDraw / 100 - 1 / odds.draw);
  }
  if (odds?.away && odds.away > 1) {
    edges.push(probAway / 100 - 1 / odds.away);
  }
  if (odds?.over25 && odds.over25 > 1) {
    // Smooth logistic approximation of P(total goals > 2.5) from expected total goals
    const estOver25 = 1 / (1 + Math.exp(-(expectedTotalGoals - 2.55) * 1.45));
    edges.push(estOver25 - 1 / odds.over25);
  }

  if (edges.length > 0) {
    const bestEdge = Math.max(...edges);
    // Edge of 0.00 -> ~58, +0.08 -> ~86, +0.12 -> ~96, -0.06 -> ~38
    const raw = 58 + bestEdge * 320 + (confidenceStars - 3) * 4;
    return clampInt(raw, 1, 100);
  }

  // Pure statistical mode (no odds): score based on probability decisiveness + confidence
  const maxProb = Math.max(probHome, probDraw, probAway);
  const raw = 40 + (maxProb - 33) * 0.75 + confidenceStars * 5;
  return clampInt(raw, 1, 100);
}

/**
 * Deterministic quantitative baseline analyzer used both as the statistical prior
 * and as a zero-failure fallback when Gemini is unavailable.
 */
export function buildFallbackQuantitativeAnalysis(
  payload: MatchStatisticalPayload
): QuantitativeMatchAnalysis {
  const { homeTeam, awayTeam, leagueName, homeStats, awayStats, odds } = payload;

  const expHome = round2(
    Math.max(0.45, (homeStats.avgGoalsScored + awayStats.avgGoalsConceded) / 2 + 0.18)
  );
  const expAway = round2(
    Math.max(0.35, (awayStats.avgGoalsScored + homeStats.avgGoalsConceded) / 2 - 0.08)
  );
  const expectedTotal = round2(expHome + expAway);
  const combinedLast5Avg = round2(
    (homeStats.avgGoalsScored +
      homeStats.avgGoalsConceded +
      awayStats.avgGoalsScored +
      awayStats.avgGoalsConceded) /
      2
  );

  const homeStrength = homeStats.pointsPerGame * 0.45 + expHome * 0.55 + 0.25;
  const awayStrength = awayStats.pointsPerGame * 0.45 + expAway * 0.55;
  const diff = homeStrength - awayStrength;

  const statDraw = Math.max(0.18, Math.min(0.32, 0.29 - Math.abs(diff) * 0.07));
  const nonDraw = 1 - statDraw;
  const homeShare = 1 / (1 + Math.exp(-diff * 1.15));
  const statHome = nonDraw * homeShare;
  const statAway = nonDraw * (1 - homeShare);

  let finalHome = statHome;
  let finalDraw = statDraw;
  let finalAway = statAway;

  if (odds && odds.home && odds.draw && odds.away) {
    const rawH = 1 / odds.home;
    const rawD = 1 / odds.draw;
    const rawA = 1 / odds.away;
    const margin = rawH + rawD + rawA;
    if (margin > 0) {
      finalHome = 0.52 * (rawH / margin) + 0.48 * statHome;
      finalDraw = 0.52 * (rawD / margin) + 0.48 * statDraw;
      finalAway = 0.52 * (rawA / margin) + 0.48 * statAway;
    }
  }

  const { probHome, probDraw, probAway } = normalizeProbabilitiesTo100(
    finalHome * 100,
    finalDraw * 100,
    finalAway * 100
  );

  let recommendedPickPl: string;
  let recommendedPickEn: string;
  let confidenceStars: 1 | 2 | 3 | 4 | 5 = 3;

  if (probHome >= 56 && expectedTotal >= 2.6) {
    recommendedPickPl = `${homeTeam} wygra & Powyżej 1.5 gola`;
    recommendedPickEn = `${homeTeam} Win & Over 1.5 Goals`;
    confidenceStars = probHome >= 63 ? 5 : 4;
  } else if (probHome >= 54) {
    recommendedPickPl = `Wygrana gospodarzy (1) — ${homeTeam}`;
    recommendedPickEn = `Home Win (1) — ${homeTeam}`;
    confidenceStars = probHome >= 62 ? 5 : 4;
  } else if (probAway >= 52) {
    recommendedPickPl = `Wygrana gości (2) — ${awayTeam}`;
    recommendedPickEn = `Away Win (2) — ${awayTeam}`;
    confidenceStars = probAway >= 60 ? 5 : 4;
  } else if (expectedTotal >= 2.9) {
    recommendedPickPl = 'Powyżej 2.5 gola';
    recommendedPickEn = 'Over 2.5 Goals';
    confidenceStars = expectedTotal >= 3.25 ? 5 : 4;
  } else if (expHome >= 1.25 && expAway >= 1.15) {
    recommendedPickPl = 'Obie drużyny strzelą (BTTS)';
    recommendedPickEn = 'Both Teams to Score (BTTS)';
    confidenceStars = 4;
  } else if (probHome >= probAway) {
    recommendedPickPl = `${homeTeam} 1X (Podwójna szansa)`;
    recommendedPickEn = `${homeTeam} Double Chance (1X)`;
    confidenceStars = 3;
  } else {
    recommendedPickPl = `${awayTeam} X2 (Podwójna szansa)`;
    recommendedPickEn = `${awayTeam} Double Chance (X2)`;
    confidenceStars = 3;
  }

  const keyStatBadgePl = `Śr. ${combinedLast5Avg.toFixed(1)} gola w ost. 5 meczach`;
  const keyStatBadgeEn = `Avg. ${combinedLast5Avg.toFixed(1)} goals in last 5`;

  const sentence1Pl = `${homeTeam} zdobywa średnio ${homeStats.avgGoalsScored.toFixed(2)} i traci ${homeStats.avgGoalsConceded.toFixed(2)} gola w ostatnich ${homeStats.played || 5} meczach (forma: ${payload.homeForm.join('-') || 'brak'}), natomiast ${awayTeam} notuje ${awayStats.avgGoalsScored.toFixed(2)} strzelonych i ${awayStats.avgGoalsConceded.toFixed(2)} straconych.`;
  const sentence2Pl =
    odds?.home && odds?.away
      ? `Model statystyczny szacuje rozkład ${probHome}% / ${probDraw}% / ${probAway}% przy kursach rynkowych ${odds.home.toFixed(2)} / ${odds.draw?.toFixed(2) ?? '—'} / ${odds.away.toFixed(2)} i prognozie ${expectedTotal.toFixed(2)} gola.`
      : `Model oparty wyłącznie na danych z ostatnich spotkań szacuje rozkład ${probHome}% / ${probDraw}% / ${probAway}% oraz łączny potencjał ${expectedTotal.toFixed(2)} gola.`;

  const sentence1En = `${homeTeam} average ${homeStats.avgGoalsScored.toFixed(2)} scored and ${homeStats.avgGoalsConceded.toFixed(2)} conceded across their last ${homeStats.played || 5} fixtures (form: ${payload.homeForm.join('-') || 'N/A'}), compared with ${awayTeam}'s ${awayStats.avgGoalsScored.toFixed(2)} scored and ${awayStats.avgGoalsConceded.toFixed(2)} conceded.`;
  const sentence2En =
    odds?.home && odds?.away
      ? `Our statistical model estimates a ${probHome}% / ${probDraw}% / ${probAway}% split alongside market odds of ${odds.home.toFixed(2)} / ${odds.draw?.toFixed(2) ?? '—'} / ${odds.away.toFixed(2)} and ${expectedTotal.toFixed(2)} projected total goals.`
      : `Based strictly on recent match metrics, the model projects a ${probHome}% / ${probDraw}% / ${probAway}% probability split with ${expectedTotal.toFixed(2)} expected total goals.`;

  const valueScore = computeQuantitativeValueScore({
    probHome,
    probDraw,
    probAway,
    expectedTotalGoals: expectedTotal,
    confidenceStars,
    odds,
  });

  const igCaptionPl = appendComplianceDisclaimer(
    `📊 ANALIZA STATYSTYCZNA (${leagueName}): ${homeTeam} vs ${awayTeam}\n\n🔎 ${keyStatBadgePl}\n📈 Rozkład modelu: ${probHome}% / ${probDraw}% / ${probAway}%\n🎯 Wskazanie statystyczne: ${recommendedPickPl} (${confidenceStars}/5)\n\n${sentence1Pl} ${sentence2Pl}\n\n👇 Jak oceniacie ten rozkład liczb przed pierwszym gwizdkiem?\n#PitchPulse #AnalizaMeczowa #StatystykiPiłkarskie #Futbol`,
    'pl'
  );

  const igCaptionEn = appendComplianceDisclaimer(
    `📊 PRE-MATCH STATISTICAL ANALYSIS (${leagueName}): ${homeTeam} vs ${awayTeam}\n\n🔎 ${keyStatBadgeEn}\n📈 Model probability split: ${probHome}% / ${probDraw}% / ${probAway}%\n🎯 Data-backed selection: ${recommendedPickEn} (${confidenceStars}/5)\n\n${sentence1En} ${sentence2En}\n\n👇 Do the numbers match your eye test ahead of kickoff?\n#PitchPulse #FootballAnalytics #MatchPreview #SoccerStats`,
    'en'
  );

  const tiktokScriptPl = appendComplianceDisclaimer(
    `[HOOK 0–3s]\nLiczby przed meczem ${homeTeam} kontra ${awayTeam} mówią same za siebie — ${keyStatBadgePl}!\n\n[CORE STORY 3–12s]\nModel statystyczny daje ${probHome}% gospodarzom, ${probDraw}% na remis i ${probAway}% gościom. ${sentence1Pl} Nasze wskazanie oparte na danych to: ${recommendedPickPl}.\n\n[ENGAGEMENT CTA 12–15s]\nZgadzasz się ze statystyką czy stawiasz na niespodziankę? Napisz wynik w komentarzu!`,
    'pl'
  );

  const tiktokScriptEn = appendComplianceDisclaimer(
    `[HOOK 0–3s]\nThe pre-match numbers for ${homeTeam} versus ${awayTeam} stand out — ${keyStatBadgeEn}!\n\n[CORE STORY 3–12s]\nOur statistical model splits this ${probHome}% home, ${probDraw}% draw, and ${probAway}% away. ${sentence1En} Top data-backed angle: ${recommendedPickEn}.\n\n[ENGAGEMENT CTA 12–15s]\nDoes the data tell the whole story or do you see an upset? Drop your scoreline below!`,
    'en'
  );

  return {
    probHome,
    probDraw,
    probAway,
    recommendedPickPl,
    recommendedPickEn,
    confidenceStars,
    keyStatBadgePl,
    keyStatBadgeEn,
    statsSummaryPl: `${sentence1Pl} ${sentence2Pl}`,
    statsSummaryEn: `${sentence1En} ${sentence2En}`,
    valueScore,
    igCaptionPl,
    igCaptionEn,
    tiktokScriptPl,
    tiktokScriptEn,
    keyStatsPl: [
      keyStatBadgePl,
      `${homeTeam}: ${homeStats.avgGoalsScored.toFixed(2)} strz. / ${homeStats.avgGoalsConceded.toFixed(2)} str.`,
      `${awayTeam}: ${awayStats.avgGoalsScored.toFixed(2)} strz. / ${awayStats.avgGoalsConceded.toFixed(2)} str.`,
    ],
    keyStatsEn: [
      keyStatBadgeEn,
      `${homeTeam}: ${homeStats.avgGoalsScored.toFixed(2)} GF / ${homeStats.avgGoalsConceded.toFixed(2)} GA`,
      `${awayTeam}: ${awayStats.avgGoalsScored.toFixed(2)} GF / ${awayStats.avgGoalsConceded.toFixed(2)} GA`,
    ],
  };
}

/**
 * Validates and sanitizes raw Gemini JSON output against every analytical and compliance rule:
 * - probHome + probDraw + probAway === 100 (integers)
 * - confidenceStars in 1..5
 * - valueScore in 1..100
 * - statsSummaryPl/En exactly 2 sentences
 * - igCaption & tiktokScript free of gambling promises and guaranteed to end with 18+ disclaimer
 */
export function normalizeQuantitativeMatchAnalysis(
  raw: Partial<QuantitativeMatchAnalysis>,
  payload: MatchStatisticalPayload
): QuantitativeMatchAnalysis {
  const fallback = buildFallbackQuantitativeAnalysis(payload);

  const { probHome, probDraw, probAway } = normalizeProbabilitiesTo100(
    Number(raw.probHome ?? fallback.probHome),
    Number(raw.probDraw ?? fallback.probDraw),
    Number(raw.probAway ?? fallback.probAway)
  );

  const confidenceStars = clampInt(
    Number.isFinite(Number(raw.confidenceStars))
      ? Number(raw.confidenceStars)
      : fallback.confidenceStars,
    1,
    5
  ) as 1 | 2 | 3 | 4 | 5;

  const expectedTotal = round2(
    Math.max(0.45, (payload.homeStats.avgGoalsScored + payload.awayStats.avgGoalsConceded) / 2 + 0.18) +
      Math.max(0.35, (payload.awayStats.avgGoalsScored + payload.homeStats.avgGoalsConceded) / 2 - 0.08)
  );
  const computedValue = computeQuantitativeValueScore({
    probHome,
    probDraw,
    probAway,
    expectedTotalGoals: expectedTotal,
    confidenceStars,
    odds: payload.odds,
  });

  const valueScore = Number.isFinite(Number(raw.valueScore))
    ? clampInt(Number(raw.valueScore), 1, 100)
    : computedValue;

  const keyStatBadgePl = (raw.keyStatBadgePl || '').trim() || fallback.keyStatBadgePl;
  const keyStatBadgeEn = (raw.keyStatBadgeEn || '').trim() || fallback.keyStatBadgeEn;

  const fallbackSentencesPl = fallback.statsSummaryPl.split(/(?<!\d)\.\s+/);
  const fallbackSentencesEn = fallback.statsSummaryEn.split(/(?<!\d)\.\s+/);

  const statsSummaryPl = sanitizeComplianceText(
    ensureExactlyTwoSentences(
      raw.statsSummaryPl,
      fallbackSentencesPl[0] ? `${fallbackSentencesPl[0].replace(/\.$/, '')}.` : fallback.statsSummaryPl,
      fallbackSentencesPl[1] ? `${fallbackSentencesPl[1].replace(/\.$/, '')}.` : ''
    ),
    'pl'
  );
  const statsSummaryEn = sanitizeComplianceText(
    ensureExactlyTwoSentences(
      raw.statsSummaryEn,
      fallbackSentencesEn[0] ? `${fallbackSentencesEn[0].replace(/\.$/, '')}.` : fallback.statsSummaryEn,
      fallbackSentencesEn[1] ? `${fallbackSentencesEn[1].replace(/\.$/, '')}.` : ''
    ),
    'en'
  );

  const recommendedPickPl =
    sanitizeComplianceText((raw.recommendedPickPl || '').trim(), 'pl') ||
    fallback.recommendedPickPl;
  const recommendedPickEn =
    sanitizeComplianceText((raw.recommendedPickEn || '').trim(), 'en') ||
    fallback.recommendedPickEn;

  const igCaptionPl = appendComplianceDisclaimer(
    (raw.igCaptionPl || '').trim() || fallback.igCaptionPl,
    'pl'
  );
  const igCaptionEn = appendComplianceDisclaimer(
    (raw.igCaptionEn || '').trim() || fallback.igCaptionEn,
    'en'
  );
  const tiktokScriptPl = appendComplianceDisclaimer(
    (raw.tiktokScriptPl || '').trim() || fallback.tiktokScriptPl,
    'pl'
  );
  const tiktokScriptEn = appendComplianceDisclaimer(
    (raw.tiktokScriptEn || '').trim() || fallback.tiktokScriptEn,
    'en'
  );

  return {
    probHome,
    probDraw,
    probAway,
    recommendedPickPl,
    recommendedPickEn,
    confidenceStars,
    keyStatBadgePl,
    keyStatBadgeEn,
    statsSummaryPl,
    statsSummaryEn,
    valueScore,
    igCaptionPl,
    igCaptionEn,
    tiktokScriptPl,
    tiktokScriptEn,
    keyStatsPl: [keyStatBadgePl, ...fallback.keyStatsPl.slice(1)],
    keyStatsEn: [keyStatBadgeEn, ...fallback.keyStatsEn.slice(1)],
  };
}

let cachedGeminiClient: GoogleGenAI | null = null;

function resolveAnalyzerClient(options?: MatchAnalyzerOptions): AiClientLike | null {
  if (options?.client) return options.client;
  const apiKey = options?.apiKey ?? process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  if (!options?.apiKey && cachedGeminiClient) return cachedGeminiClient;
  const client = new GoogleGenAI({ apiKey });
  if (!options?.apiKey) {
    cachedGeminiClient = client;
  }
  return client;
}

/**
 * Runs disciplined quantitative AI pre-match analysis via Gemini (`gemini-2.5-flash`)
 * with strict JSON schema validation, 100%-sum probabilities, value scoring, and
 * Instagram/TikTok policy-safe 18+ disclaimers.
 */
export async function analyzeMatchQuantitatively(
  payload: MatchStatisticalPayload,
  options?: MatchAnalyzerOptions
): Promise<{ analysis: QuantitativeMatchAnalysis; usedAi: boolean }> {
  const client = resolveAnalyzerClient(options);
  if (!client) {
    return {
      analysis: buildFallbackQuantitativeAnalysis(payload),
      usedAi: false,
    };
  }

  const model = options?.model ?? DEFAULT_MATCH_ANALYZER_MODEL;
  const structuredInput = {
    league: payload.leagueName,
    competitionCode: payload.competitionCode,
    kickoffAt: payload.kickoffAt,
    homeTeam: payload.homeTeam,
    awayTeam: payload.awayTeam,
    homeLast5Form: payload.homeForm.join('-') || 'N/A',
    awayLast5Form: payload.awayForm.join('-') || 'N/A',
    homeGoalAverages: {
      played: payload.homeStats.played,
      avgScored: payload.homeStats.avgGoalsScored,
      avgConceded: payload.homeStats.avgGoalsConceded,
      pointsPerGame: payload.homeStats.pointsPerGame,
    },
    awayGoalAverages: {
      played: payload.awayStats.played,
      avgScored: payload.awayStats.avgGoalsScored,
      avgConceded: payload.awayStats.avgGoalsConceded,
      pointsPerGame: payload.awayStats.pointsPerGame,
    },
    bookmakerOdds: payload.odds
      ? {
          home1: payload.odds.home,
          drawX: payload.odds.draw,
          away2: payload.odds.away,
          over25: payload.odds.over25,
          under25: payload.odds.under25,
          bookmakerCount: payload.odds.bookmakerCount,
        }
      : null,
  };

  const prompt = [
    'Perform a disciplined, objective pre-match quantitative statistical evaluation of this football fixture.',
    'STRICT RULES:',
    '1. No hype, no guaranteed-win claims, no gambling promises (never say "pewniak", "guaranteed win", "100% sure", or "free money").',
    '2. Output BOTH Polish (Pl) and English (En) fields strictly matching the JSON schema.',
    '3. probHome, probDraw, probAway MUST be integers summing strictly to 100.',
    '4. recommendedPickPl & recommendedPickEn: specific, data-backed statistical selection (e.g. "Powyżej 2.5 gola" / "Over 2.5 Goals", "Wygrana gospodarzy (1)" / "Home Win (1)", "Obie drużyny strzelą (BTTS)" / "Both Teams to Score").',
    '5. confidenceStars: integer 1-5 reflecting statistical alignment and sample consistency.',
    '6. keyStatBadgePl & keyStatBadgeEn: 1 punchy micro-stat for UI badges and graphics (e.g. "Śr. 3.6 gola w ost. 5 meczach" / "Avg. 3.6 goals in last 5").',
    '7. statsSummaryPl & statsSummaryEn: EXACTLY 2 sharp sentences grounded strictly in the provided numbers and form trends.',
    '8. valueScore: internal 1-100 score comparing estimated probability against implied bookmaker odds (or statistical consistency if bookmakerOdds is null).',
    '9. igCaptionPl, igCaptionEn, tiktokScriptPl, tiktokScriptEn: framed strictly as pre-match statistical analysis (NEVER gambling promises) and ending with an 18+ informational disclaimer.',
    '',
    'STATISTICAL PAYLOAD:',
    JSON.stringify(structuredInput, null, 2),
  ].join('\n');

  const response = await client.models.generateContent({
    model,
    contents: prompt,
    config: {
      systemInstruction:
        'You are PitchPulse Quantitative Football Analytics AI. Return strict JSON matching the schema. Keep every output disciplined, data-grounded, and compliant with social platform policies.',
      responseMimeType: 'application/json',
      responseSchema: AI_MATCH_ANALYSIS_SCHEMA,
      temperature: 0.2,
    },
  });

  if (!response.text?.trim()) {
    throw new Error('Gemini returned empty response in analyzeMatchQuantitatively.');
  }

  const unfenced = response.text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  const parsed = JSON.parse(unfenced) as Partial<QuantitativeMatchAnalysis>;

  return {
    analysis: normalizeQuantitativeMatchAnalysis(parsed, payload),
    usedAi: true,
  };
}
