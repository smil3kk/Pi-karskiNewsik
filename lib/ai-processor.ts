import { GoogleGenAI, Type, type Schema } from '@google/genai';
import {
  FREE_AGENT_CANONICAL,
  canonicalizeClubName,
  normalizeTextKey,
} from './club-matcher';

export type TransferStatusApi = 'CONFIRMED' | 'RUMOR';

export interface IncomingRssItem {
  guid?: string;
  title: string;
  link: string;
  summary?: string;
  content?: string;
  publishedAt?: string;
  sourceName: string;
  feedName?: string;
  feedUrl?: string;
  isTransferFeed?: boolean;
}

export interface RssClassificationResult {
  isTransferRumor: boolean;
  isBreaking: boolean;
  category: 'TRANSFER' | 'MATCH' | 'TACTICS' | 'INJURY' | 'NEWS';
  league: string;
  clubs: string[];
  keywords: string[];
  titlePl: string;
  titleEn: string;
  summaryPl: string;
  summaryEn: string;
}

export interface ExtractedTransferDetails {
  playerName: string;
  position: string;
  fromClub: string;
  toClub: string;
  feeOrStatusPl: string;
  feeOrStatusEn: string;
  status: TransferStatusApi;
  reliabilityScore: number;
  aiJustificationPl: string;
  aiJustificationEn: string;
  igCaptionPl: string;
  igCaptionEn: string;
  tiktokScriptPl: string;
  tiktokScriptEn: string;
}

export interface AiGenerateContentParams {
  model: string;
  contents: string;
  config?: {
    systemInstruction?: string;
    responseMimeType?: string;
    responseSchema?: Schema;
    temperature?: number;
  };
}

export interface AiClientLike {
  models: {
    generateContent(params: AiGenerateContentParams): Promise<{ text?: string }>;
  };
}

export interface AiProcessorOptions {
  client?: AiClientLike;
  apiKey?: string;
  model?: string;
}

export interface SourceTierAssessment {
  tier: 'tier1' | 'tier2' | 'tabloid' | 'general';
  minScore: number;
  maxScore: number;
  matchedLabel: string;
}

const DEFAULT_GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

const DEDICATED_TRANSFER_FEED_PATTERNS: RegExp[] = [
  /sky\s*sports.*transfer/i,
  /skysports\.com\/.*transfer/i,
  /transfer\s*centre/i,
  /transfery\.info/i,
  /transfermarkt/i,
  /fabrizio\s*romano/i,
  /football\s*transfers/i,
  /calciomercato/i,
];

const TIER_1_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\bofficial\b|\boficjalnie\b|\bclub statement\b|\bkomunikat klubu\b|\bconfirmed signing\b/i, label: 'Official club statement' },
  { pattern: /\bfabrizio romano\b|\bhere we go\b/i, label: 'Fabrizio Romano' },
  { pattern: /\bdavid ornstein\b|\bornstein\b/i, label: 'David Ornstein' },
  { pattern: /\bbbc\s*sport\b|\bbbc\.co\.uk\b|\bbbc\.com\b/i, label: 'BBC Sport' },
  { pattern: /\bthe athletic\b/i, label: 'The Athletic' },
  { pattern: /\bpaul joyce\b|\bsimon stone\b|\bgianluca di marzio\b/i, label: 'Tier-1 journalist' },
];

const TIER_2_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\bsky\s*sports\b|\bsky\s*de\b|\bflorian plettenberg\b|\bplettenberg\b/i, label: 'Sky Sports' },
  { pattern: /\bkicker\b/i, label: 'Kicker' },
  { pattern: /\bmeczyki\b|\btomasz w[łl]odarczyk\b|\bw[łl]odarczyk\b/i, label: 'Meczyki' },
  { pattern: /\btransfery\.info\b/i, label: 'Transfery.info' },
  { pattern: /\brelevo\b|\bmatteo moretto\b|\bmoretto\b/i, label: 'Relevo / Matteo Moretto' },
  { pattern: /\bl['’]equipe\b|\bgazzetta\b|\bmarca\b|\bbild\b|\bguardian\b|\btelegraph\b/i, label: 'Established European outlet' },
];

const TABLOID_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\bthe sun\b|\bthesun\.co\.uk\b/i, label: 'The Sun' },
  { pattern: /\bdaily star\b|\bdaily express\b|\bexpress\.co\.uk\b/i, label: 'UK Tabloid' },
  { pattern: /\bdaily mail\b|\bmirror\b|\bfootball insider\b|\bteamtalk\b/i, label: 'Tabloid speculation' },
  { pattern: /\bfichajes\b|\bdon balon\b|\btodofichajes\b|\bdefensa central\b|\bel nacional\b/i, label: 'Speculative rumor mill' },
  { pattern: /\bsportbible\b|\bgivemesport\b|\bcaughtoffside\b/i, label: 'Aggregator / rumor outlet' },
];

const KNOWN_POSITIONS = new Set([
  'GK',
  'RB',
  'RWB',
  'CB',
  'LB',
  'LWB',
  'CDM',
  'CM',
  'CAM',
  'RM',
  'LM',
  'RW',
  'LW',
  'CF',
  'ST',
  'Manager',
  'Coach',
]);

let cachedDefaultClient: GoogleGenAI | null = null;

function resolveAiClient(options?: AiProcessorOptions): AiClientLike {
  if (options?.client) return options.client;
  const apiKey = options?.apiKey ?? process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Set GEMINI_API_KEY in your environment or pass a custom client.'
    );
  }
  if (!options?.apiKey && cachedDefaultClient) {
    return cachedDefaultClient;
  }
  const client = new GoogleGenAI({ apiKey });
  if (!options?.apiKey) {
    cachedDefaultClient = client;
  }
  return client;
}

/**
 * Checks whether an incoming RSS item or feed descriptor belongs to a
 * dedicated football transfer feed (e.g., Sky Sports Transfer Centre, Transfery.info).
 */
export function isDedicatedTransferFeed(
  feedOrItem: Pick<IncomingRssItem, 'isTransferFeed' | 'sourceName' | 'feedName' | 'feedUrl' | 'link'>
): boolean {
  if (feedOrItem.isTransferFeed === true) return true;
  const haystack = [
    feedOrItem.sourceName,
    feedOrItem.feedName,
    feedOrItem.feedUrl,
    feedOrItem.link,
  ]
    .filter(Boolean)
    .join(' ');
  return DEDICATED_TRANSFER_FEED_PATTERNS.some((pattern) => pattern.test(haystack));
}

/**
 * Determines whether the transfer extraction pipeline should be invoked for an RSS item.
 */
export function shouldExtractTransferDetails(
  item: Pick<IncomingRssItem, 'isTransferFeed' | 'sourceName' | 'feedName' | 'feedUrl' | 'link'>,
  classification?: Pick<RssClassificationResult, 'isTransferRumor'> | null
): boolean {
  return Boolean(classification?.isTransferRumor) || isDedicatedTransferFeed(item);
}

/**
 * Objectively classifies source tier bounds based on outlet / journalist reputation.
 */
export function assessSourceTier(
  sourceName: string,
  title = '',
  content = ''
): SourceTierAssessment {
  const sourceAndFeed = `${sourceName}`.trim();
  const fullContext = `${sourceName} ${title} ${content}`.trim();

  // Check explicit official / tier-1 citations first
  for (const entry of TIER_1_PATTERNS) {
    if (entry.pattern.test(sourceAndFeed) || entry.pattern.test(title)) {
      return { tier: 'tier1', minScore: 8, maxScore: 10, matchedLabel: entry.label };
    }
  }

  for (const entry of TABLOID_PATTERNS) {
    if (entry.pattern.test(sourceAndFeed)) {
      return { tier: 'tabloid', minScore: 2, maxScore: 4, matchedLabel: entry.label };
    }
  }

  for (const entry of TIER_2_PATTERNS) {
    if (entry.pattern.test(sourceAndFeed) || entry.pattern.test(title)) {
      return { tier: 'tier2', minScore: 6, maxScore: 8, matchedLabel: entry.label };
    }
  }

  // Secondary check in article body (e.g., transfer aggregator quoting Ornstein/Romano or The Sun)
  for (const entry of TIER_1_PATTERNS) {
    if (entry.pattern.test(fullContext)) {
      return { tier: 'tier1', minScore: 8, maxScore: 10, matchedLabel: entry.label };
    }
  }
  for (const entry of TABLOID_PATTERNS) {
    if (entry.pattern.test(fullContext)) {
      return { tier: 'tabloid', minScore: 2, maxScore: 4, matchedLabel: entry.label };
    }
  }

  return { tier: 'general', minScore: 4, maxScore: 7, matchedLabel: sourceName || 'Football press' };
}

function normalizePositionTag(raw: string | undefined): string {
  if (!raw) return 'ST';
  const cleaned = raw.trim();
  const lower = cleaned.toLowerCase();
  if (lower === 'manager' || lower === 'head coach' || lower === 'trener' || lower === 'coach') {
    return 'Manager';
  }
  const upper = cleaned.toUpperCase().replace(/[^A-Z]/g, '');
  if (KNOWN_POSITIONS.has(upper)) return upper;

  // Map common descriptive words to canonical short role tags
  if (lower.includes('goalkeeper') || lower.includes('bramkarz')) return 'GK';
  if (lower.includes('striker') || lower.includes('napastnik') || lower.includes('forward')) return 'ST';
  if (lower.includes('right wing') || lower.includes('prawe skrzyd')) return 'RW';
  if (lower.includes('left wing') || lower.includes('lewe skrzyd')) return 'LW';
  if (lower.includes('attacking mid') || lower.includes('ofensywny pomocnik')) return 'CAM';
  if (lower.includes('defensive mid') || lower.includes('defensywny pomocnik')) return 'CDM';
  if (lower.includes('midfield') || lower.includes('pomocnik')) return 'CM';
  if (lower.includes('center back') || lower.includes('centre-back') || lower.includes('środkowy obrońca')) return 'CB';
  if (lower.includes('right back') || lower.includes('prawy obrońca')) return 'RB';
  if (lower.includes('left back') || lower.includes('lewy obrońca')) return 'LB';

  return upper.slice(0, 4) || 'CM';
}

function ensureSingleSentence(text: string | undefined, fallback: string): string {
  const cleaned = (text || '').trim().replace(/\s+/g, ' ');
  if (!cleaned) return fallback;
  return /[.!?]$/.test(cleaned) ? cleaned : `${cleaned}.`;
}

function clampInt(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(value)));
}

function parseJsonResponse<T>(rawText: string | undefined, contextLabel: string): T {
  if (!rawText || !rawText.trim()) {
    throw new Error(`Gemini returned an empty response for ${contextLabel}.`);
  }
  const trimmed = rawText.trim();
  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(unfenced) as T;
  } catch (err) {
    throw new Error(
      `Failed to parse Gemini JSON output for ${contextLabel}: ${
        err instanceof Error ? err.message : String(err)
      }`
    );
  }
}

export const RSS_CLASSIFICATION_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    isTransferRumor: {
      type: Type.BOOLEAN,
      description:
        'True if the article covers a player or manager transfer, loan, contract transfer move, bid, signing, or transfer rumor.',
    },
    isBreaking: { type: Type.BOOLEAN },
    category: {
      type: Type.STRING,
      enum: ['TRANSFER', 'MATCH', 'TACTICS', 'INJURY', 'NEWS'],
    },
    league: {
      type: Type.STRING,
      description: 'Primary league slug or name (e.g., premier-league, la-liga, bundesliga, serie-a, ligue-1, ekstraklasa, ucl).',
    },
    clubs: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    keywords: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    titlePl: { type: Type.STRING },
    titleEn: { type: Type.STRING },
    summaryPl: { type: Type.STRING },
    summaryEn: { type: Type.STRING },
  },
  required: [
    'isTransferRumor',
    'isBreaking',
    'category',
    'league',
    'clubs',
    'keywords',
    'titlePl',
    'titleEn',
    'summaryPl',
    'summaryEn',
  ],
};

export const TRANSFER_DETAILS_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    playerName: {
      type: Type.STRING,
      description: 'Full name of the player or manager involved in the transfer.',
    },
    position: {
      type: Type.STRING,
      description: 'Short football role tag such as ST, RW, LW, CAM, CM, CDM, CB, LB, RB, GK, or Manager.',
    },
    fromClub: {
      type: Type.STRING,
      description: 'Canonical departing club name, or "Wolny zawodnik / Free Agent" if unattached.',
    },
    toClub: {
      type: Type.STRING,
      description: 'Canonical destination club name, or "Wolny zawodnik / Free Agent" if applicable.',
    },
    feeOrStatusPl: {
      type: Type.STRING,
      description: 'Concise Polish fee or deal formula, e.g. "65 mln €", "Wypożyczenie z opcją", "Wolny transfer".',
    },
    feeOrStatusEn: {
      type: Type.STRING,
      description: 'Concise English fee or deal formula, e.g. "€65M", "Loan with buy option", "Free transfer".',
    },
    status: {
      type: Type.STRING,
      enum: ['CONFIRMED', 'RUMOR'],
      description: '"CONFIRMED" ONLY if officially announced or explicitly confirmed by tier-1 sources; otherwise "RUMOR".',
    },
    reliabilityScore: {
      type: Type.INTEGER,
      description:
        'Objective integer 1-10 based on source tier: official club statement / BBC / Ornstein / Romano = 8-10; Sky / Kicker / Meczyki = 6-8; tabloid speculation = 2-4.',
    },
    aiJustificationPl: {
      type: Type.STRING,
      description: 'Concise 1-sentence Polish justification explaining why this reliability score was assigned.',
    },
    aiJustificationEn: {
      type: Type.STRING,
      description: 'Concise 1-sentence English justification explaining why this reliability score was assigned.',
    },
    igCaptionPl: {
      type: Type.STRING,
      description:
        'Dedicated Polish Instagram transfer caption with deal facts, hashtags, and a comment-bait debate question (e.g. "Hit czy kit?").',
    },
    igCaptionEn: {
      type: Type.STRING,
      description:
        'Dedicated English Instagram transfer caption with deal facts, hashtags, and a comment-bait debate question (e.g. "Smart move or overpriced?").',
    },
    tiktokScriptPl: {
      type: Type.STRING,
      description:
        'Dedicated 15-second Polish TikTok transfer voiceover script formatted with [HOOK 0–3s], [CORE STORY 3–12s], and [ENGAGEMENT CTA 12–15s] including a debate question.',
    },
    tiktokScriptEn: {
      type: Type.STRING,
      description:
        'Dedicated 15-second English TikTok transfer voiceover script formatted with [HOOK 0–3s], [CORE STORY 3–12s], and [ENGAGEMENT CTA 12–15s] including a debate question.',
    },
  },
  required: [
    'playerName',
    'position',
    'fromClub',
    'toClub',
    'feeOrStatusPl',
    'feeOrStatusEn',
    'status',
    'reliabilityScore',
    'aiJustificationPl',
    'aiJustificationEn',
    'igCaptionPl',
    'igCaptionEn',
    'tiktokScriptPl',
    'tiktokScriptEn',
  ],
};

/**
 * Classifies an incoming RSS item using Gemini structured JSON output.
 */
export async function classifyRssItem(
  item: IncomingRssItem,
  options?: AiProcessorOptions
): Promise<RssClassificationResult> {
  const client = resolveAiClient(options);
  const model = options?.model ?? DEFAULT_GEMINI_MODEL;

  const prompt = [
    'Classify this incoming football RSS item for PitchPulse (bilingual Polish & English football newsroom).',
    'Set isTransferRumor=true whenever the story reports a signing, transfer negotiation, loan deal, transfer bid, release clause, free transfer, or manager move.',
    '',
    `Source: ${item.sourceName}`,
    item.feedName ? `Feed: ${item.feedName}` : '',
    `Title: ${item.title}`,
    `Summary: ${item.summary || ''}`,
    item.content ? `Content: ${item.content.slice(0, 2000)}` : '',
    `URL: ${item.link}`,
  ]
    .filter(Boolean)
    .join('\n');

  const response = await client.models.generateContent({
    model,
    contents: prompt,
    config: {
      systemInstruction:
        'You are the PitchPulse football newsroom classifier. Output strict JSON matching the schema with accurate Polish and English newsroom copy.',
      responseMimeType: 'application/json',
      responseSchema: RSS_CLASSIFICATION_SCHEMA,
      temperature: 0.2,
    },
  });

  const parsed = parseJsonResponse<RssClassificationResult>(response.text, 'classifyRssItem');
  return {
    ...parsed,
    isTransferRumor: Boolean(parsed.isTransferRumor) || isDedicatedTransferFeed(item),
    isBreaking: Boolean(parsed.isBreaking),
    clubs: Array.isArray(parsed.clubs) ? parsed.clubs : [],
    keywords: Array.isArray(parsed.keywords) ? parsed.keywords : [],
  };
}

/**
 * Validates and normalizes Gemini's structured transfer extraction against objective
 * source-tier rules, canonical club naming, and social copy completeness.
 */
export function normalizeExtractedTransferDetails(
  raw: Partial<ExtractedTransferDetails>,
  item: Pick<IncomingRssItem, 'sourceName' | 'title' | 'summary' | 'content'>
): ExtractedTransferDetails {
  const playerName = (raw.playerName || '').trim().replace(/\s+/g, ' ');
  if (!playerName) {
    throw new Error(`extractTransferDetails could not identify playerName for "${item.title}".`);
  }

  const position = normalizePositionTag(raw.position);
  const fromClub = canonicalizeClubName(raw.fromClub || FREE_AGENT_CANONICAL);
  const toClub = canonicalizeClubName(raw.toClub || FREE_AGENT_CANONICAL);

  const tierAssessment = assessSourceTier(
    item.sourceName,
    item.title,
    `${item.summary || ''} ${item.content || ''}`
  );

  const rawScore = Number.isFinite(Number(raw.reliabilityScore))
    ? Math.round(Number(raw.reliabilityScore))
    : Math.round((tierAssessment.minScore + tierAssessment.maxScore) / 2);

  // Enforce objective source-tier guardrails: tabloids cannot score above 4 or claim CONFIRMED
  let reliabilityScore = clampInt(rawScore, 1, 10);
  if (tierAssessment.tier === 'tabloid') {
    reliabilityScore = clampInt(reliabilityScore, 2, 4);
  } else if (tierAssessment.tier === 'tier1' && reliabilityScore < 8) {
    reliabilityScore = clampInt(reliabilityScore, 8, 10);
  } else if (tierAssessment.tier === 'tier2' && (reliabilityScore < 5 || reliabilityScore > 8)) {
    reliabilityScore = clampInt(reliabilityScore, 6, 8);
  }

  const requestedStatus: TransferStatusApi =
    String(raw.status || '').toUpperCase() === 'CONFIRMED' ? 'CONFIRMED' : 'RUMOR';

  const status: TransferStatusApi =
    requestedStatus === 'CONFIRMED' && reliabilityScore >= 8 ? 'CONFIRMED' : 'RUMOR';

  const feeOrStatusPl = (raw.feeOrStatusPl || '').trim() || 'Kwota nieujawniona';
  const feeOrStatusEn = (raw.feeOrStatusEn || '').trim() || 'Undisclosed fee';

  const aiJustificationPl = ensureSingleSentence(
    raw.aiJustificationPl,
    `Ocena ${reliabilityScore}/10 wynika z rangi źródła (${item.sourceName}) oraz stopnia potwierdzenia negocjacji.`
  );
  const aiJustificationEn = ensureSingleSentence(
    raw.aiJustificationEn,
    `Assigned ${reliabilityScore}/10 based on the credibility tier of ${item.sourceName} and current confirmation level.`
  );

  const defaultIgPl = `⚡ ${status === 'CONFIRMED' ? 'OFICJALNIE' : 'PLOTKA TRANSFEROWA'}: ${playerName} (${position})\n${fromClub} ➡️ ${toClub}\n💰 ${feeOrStatusPl} | 📊 Wiarygodność: ${reliabilityScore}/10\n\n👇 Hit czy kit? Napisz swoją ocenę w komentarzu!\n#PitchPulse #Transfery #PiłkaNożna`;
  const defaultIgEn = `⚡ ${status === 'CONFIRMED' ? 'HERE WE GO' : 'TRANSFER RUMOR'}: ${playerName} (${position})\n${fromClub} ➡️ ${toClub}\n💰 ${feeOrStatusEn} | 📊 Reliability: ${reliabilityScore}/10\n\n👇 Smart move or overpriced? Drop your verdict below!\n#PitchPulse #Transfers #Football`;

  const defaultTiktokPl = `[HOOK 0–3s]\n${playerName} na celowniku ${toClub} — ten ruch może zatrząść rynkiem!\n\n[CORE STORY 3–12s]\nTransfer z ${fromClub} w formule: ${feeOrStatusPl}. Wiarygodność doniesień to ${reliabilityScore}/10 według ${item.sourceName}.\n\n[ENGAGEMENT CTA 12–15s]\nHit czy kit? Napisz w komentarzu i zaobserwuj PitchPulse!`;
  const defaultTiktokEn = `[HOOK 0–3s]\n${playerName} to ${toClub} — this deal could shake up the transfer window!\n\n[CORE STORY 3–12s]\nMoving from ${fromClub} on a ${feeOrStatusEn} basis, rated ${reliabilityScore}/10 for reliability via ${item.sourceName}.\n\n[ENGAGEMENT CTA 12–15s]\nSmart move or overpriced? Sound off in the comments and follow PitchPulse!`;

  return {
    playerName,
    position,
    fromClub,
    toClub,
    feeOrStatusPl,
    feeOrStatusEn,
    status,
    reliabilityScore,
    aiJustificationPl,
    aiJustificationEn,
    igCaptionPl: (raw.igCaptionPl || '').trim() || defaultIgPl,
    igCaptionEn: (raw.igCaptionEn || '').trim() || defaultIgEn,
    tiktokScriptPl: (raw.tiktokScriptPl || '').trim() || defaultTiktokPl,
    tiktokScriptEn: (raw.tiktokScriptEn || '').trim() || defaultTiktokEn,
  };
}

/**
 * Specialized Gemini structured-JSON extractor for transfer rumors & confirmed deals.
 */
export async function extractTransferDetails(
  item: IncomingRssItem,
  options?: AiProcessorOptions
): Promise<ExtractedTransferDetails> {
  const client = resolveAiClient(options);
  const model = options?.model ?? DEFAULT_GEMINI_MODEL;
  const tierHint = assessSourceTier(
    item.sourceName,
    item.title,
    `${item.summary || ''} ${item.content || ''}`
  );

  const prompt = [
    'Extract structured football transfer intelligence from the following RSS item.',
    '',
    'STRICT EXTRACTION RULES:',
    '1. playerName: full name of the player or manager.',
    '2. position: concise football role tag (e.g., ST, RW, LW, CAM, CM, CDM, CB, LB, RB, GK, Manager).',
    '3. fromClub & toClub: canonical club names (use "Wolny zawodnik / Free Agent" if the player/manager is unattached or free agent).',
    '4. feeOrStatusPl & feeOrStatusEn: concise localized deal figure/formula (e.g., "65 mln €" / "€65M", "Wypożyczenie z opcją" / "Loan with buy option", "Wolny transfer" / "Free transfer").',
    '5. status: "CONFIRMED" ONLY if officially announced by a club or explicitly confirmed as done/Here We Go by tier-1 sources; otherwise strictly "RUMOR".',
    '6. reliabilityScore: objective integer 1-10 based on source tier:',
    '   - Official club statement / BBC Sport / David Ornstein / Fabrizio Romano / The Athletic = 8–10',
    '   - Sky Sports / Kicker / Meczyki / Relevo / Matteo Moretto / Florian Plettenberg / Transfery.info = 6–8',
    '   - Tabloid speculation (The Sun, Daily Star, Express, Fichajes, Don Balon, Mirror) = 2–4',
    `   Detected source tier reference for this item: ${tierHint.tier} (${tierHint.matchedLabel}, target range ${tierHint.minScore}-${tierHint.maxScore}).`,
    '7. aiJustificationPl & aiJustificationEn: concise 1-sentence justification explaining why this exact score was assigned.',
    '8. igCaptionPl & igCaptionEn: punchy, transfer-focused Instagram captions with hashtags and a comment-bait debate question (e.g., "Hit czy kit?" / "Smart move or overpriced?").',
    '9. tiktokScriptPl & tiktokScriptEn: 15-second transfer voiceover scripts using [HOOK 0–3s], [CORE STORY 3–12s], and [ENGAGEMENT CTA 12–15s] sections with a debate CTA question.',
    '',
    `Source: ${item.sourceName}`,
    item.feedName ? `Feed: ${item.feedName}` : '',
    `Title: ${item.title}`,
    `Summary: ${item.summary || ''}`,
    item.content ? `Content: ${item.content.slice(0, 2500)}` : '',
    `URL: ${item.link}`,
    item.publishedAt ? `PublishedAt: ${item.publishedAt}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const response = await client.models.generateContent({
    model,
    contents: prompt,
    config: {
      systemInstruction:
        'You are PitchPulse Transfer Intelligence AI. Return strictly valid JSON matching the provided schema. Never invent confirmations that are not supported by the source.',
      responseMimeType: 'application/json',
      responseSchema: TRANSFER_DETAILS_SCHEMA,
      temperature: 0.25,
    },
  });

  const parsed = parseJsonResponse<Partial<ExtractedTransferDetails>>(
    response.text,
    'extractTransferDetails'
  );
  return normalizeExtractedTransferDetails(parsed, item);
}

export interface ProcessedRssItemResult {
  classification: RssClassificationResult | null;
  transferDetails: ExtractedTransferDetails | null;
  triggeredByDedicatedFeed: boolean;
}

/**
 * Runs classification and, whenever Gemini flags `isTransferRumor: true` OR the item
 * originates from a dedicated transfer feed (e.g., Sky Sports Transfer Centre or Transfery.info),
 * invokes `extractTransferDetails()`.
 */
export async function processRssItemWithAi(
  item: IncomingRssItem,
  options?: AiProcessorOptions & { skipClassificationForTransferFeeds?: boolean }
): Promise<ProcessedRssItemResult> {
  const triggeredByDedicatedFeed = isDedicatedTransferFeed(item);

  let classification: RssClassificationResult | null = null;
  if (!(triggeredByDedicatedFeed && options?.skipClassificationForTransferFeeds)) {
    classification = await classifyRssItem(item, options);
  }

  if (shouldExtractTransferDetails(item, classification)) {
    const transferDetails = await extractTransferDetails(item, options);
    return {
      classification,
      transferDetails,
      triggeredByDedicatedFeed,
    };
  }

  return {
    classification,
    transferDetails: null,
    triggeredByDedicatedFeed,
  };
}

/**
 * Canonical deduplication key combining normalized playerName and canonical toClub.
 */
export function buildTransferDedupeKey(playerName: string, toClub: string): string {
  const normalizedPlayer = normalizeTextKey(playerName);
  const normalizedClub = normalizeTextKey(canonicalizeClubName(toClub));
  return `${normalizedPlayer}::${normalizedClub}`;
}
