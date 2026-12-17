/**
 * Smart fuzzy team-name matcher for reconciling Football-Data.org fixtures
 * with The Odds API events (handling prefixes/suffixes like FC/CF/SC/AC,
 * diacritics, city/nickname shorthands, and derby disambiguation).
 */

export interface OddsEventIdentity {
  id: string;
  home_team: string;
  away_team: string;
  commence_time: string;
}

export interface FixtureOddsMatch<T extends OddsEventIdentity = OddsEventIdentity> {
  event: T;
  confidence: number;
  homeScore: number;
  awayScore: number;
}

const TEAM_SYNONYMS: Record<string, string> = {
  // Premier League
  'man utd': 'manchester united',
  'man united': 'manchester united',
  'manchester utd': 'manchester united',
  'man city': 'manchester city',
  'spurs': 'tottenham hotspur',
  'tottenham': 'tottenham hotspur',
  'wolves': 'wolverhampton wanderers',
  'wolverhampton': 'wolverhampton wanderers',
  'nottm forest': 'nottingham forest',
  'nott m forest': 'nottingham forest',
  'notts forest': 'nottingham forest',
  'west ham': 'west ham united',
  'newcastle': 'newcastle united',
  'brighton': 'brighton hove albion',
  'brighton and hove albion': 'brighton hove albion',
  'leicester': 'leicester city',
  'ipswich': 'ipswich town',
  'sheffield utd': 'sheffield united',
  'leeds': 'leeds united',
  'crystal palace': 'crystal palace',
  'aston villa': 'aston villa',
  'bournemouth': 'bournemouth',

  // La Liga
  'barca': 'barcelona',
  'fc barcelona': 'barcelona',
  'atleti': 'atletico madrid',
  'atletico de madrid': 'atletico madrid',
  'atletico': 'atletico madrid',
  'athletic club': 'athletic bilbao',
  'athletic club bilbao': 'athletic bilbao',
  'real betis balompie': 'real betis',
  'betis': 'real betis',
  'celta': 'celta vigo',
  'celta de vigo': 'celta vigo',
  'alaves': 'deportivo alaves',
  'espanyol': 'espanyol barcelona',
  'rayo': 'rayo vallecano',
  'real sociedad': 'real sociedad',
  'real madrid': 'real madrid',

  // Bundesliga
  'bayern munchen': 'bayern munich',
  'bayern muenchen': 'bayern munich',
  'bayern': 'bayern munich',
  'bvb': 'borussia dortmund',
  'dortmund': 'borussia dortmund',
  'gladbach': 'borussia monchengladbach',
  'borussia m gladbach': 'borussia monchengladbach',
  'borussia mgladbach': 'borussia monchengladbach',
  'monchengladbach': 'borussia monchengladbach',
  'moenchengladbach': 'borussia monchengladbach',
  'leverkusen': 'bayer leverkusen',
  'bayer 04 leverkusen': 'bayer leverkusen',
  'rb leipzig': 'rasenballsport leipzig',
  'leipzig': 'rasenballsport leipzig',
  'eintracht': 'eintracht frankfurt',
  'frankfurt': 'eintracht frankfurt',
  'koln': 'cologne',
  'koeln': 'cologne',
  'mainz': 'mainz 05',
  'st pauli': 'st pauli',
  'saint pauli': 'st pauli',
  'hoffenheim': 'hoffenheim',
  'freiburg': 'freiburg',
  'stuttgart': 'stuttgart',
  'wolfsburg': 'wolfsburg',
  'werder': 'werder bremen',
  'union berlin': 'union berlin',

  // Serie A
  'inter': 'inter milan',
  'internazionale': 'inter milan',
  'internazionale milano': 'inter milan',
  'inter milano': 'inter milan',
  'milan': 'ac milan',
  'ac milan': 'ac milan',
  'juve': 'juventus',
  'juventus turin': 'juventus',
  'napoli': 'napoli',
  'roma': 'roma',
  'lazio': 'lazio',
  'atalanta': 'atalanta',
  'atalanta bergamo': 'atalanta',
  'fiorentina': 'fiorentina',
  'verona': 'hellas verona',
  'hellas verona': 'hellas verona',

  // Ligue 1
  'psg': 'paris saint germain',
  'paris sg': 'paris saint germain',
  'paris st germain': 'paris saint germain',
  'om': 'olympique marseille',
  'marseille': 'olympique marseille',
  'ol': 'olympique lyon',
  'lyon': 'olympique lyon',
  'olympique lyonnais': 'olympique lyon',
  'monaco': 'monaco',
  'lille': 'lille',
  'nice': 'nice',
  'rennes': 'stade rennais',
  'stade rennais': 'stade rennais',
  'lens': 'lens',
  'brest': 'stade brestois',
  'stade brestois 29': 'stade brestois',
  'strasbourg': 'strasbourg',
  'st etienne': 'saint etienne',

  // Champions League regulars
  'sporting': 'sporting cp',
  'sporting lisbon': 'sporting cp',
  'sporting clube de portugal': 'sporting cp',
  'porto': 'porto',
  'benfica': 'benfica',
  'psv': 'psv eindhoven',
  'ajax': 'ajax amsterdam',
  'feyenoord': 'feyenoord rotterdam',
  'club brugge': 'club brugge',
  'brugge': 'club brugge',
  'salzburg': 'red bull salzburg',
  'rb salzburg': 'red bull salzburg',
  'celtic': 'celtic',
  'shakhtar': 'shakhtar donetsk',
  'dinamo zagreb': 'dinamo zagreb',
  'red star belgrade': 'crvena zvezda',
  'fk crvena zvezda': 'crvena zvezda',
};

const STRIP_TOKENS = new Set([
  'fc',
  'cf',
  'sc',
  'afc',
  'ssc',
  'ss',
  'as',
  'us',
  'uc',
  'sv',
  'vfl',
  'vfb',
  'tsg',
  'fsv',
  'bv',
  'rc',
  'rcd',
  'ud',
  'cd',
  'ca',
  'sd',
  'ogc',
  'osc',
  'aj',
  'ac',
  'fk',
  'sk',
  'nk',
  'kv',
  'krc',
  'sl',
  'cp',
  'de',
  'del',
  'la',
  'el',
  'the',
  'club',
  'clube',
  'football',
  'futbol',
  'fussball',
  'calcio',
  'sport',
  'sporting',
  'balompie',
  'olympique',
  'stade',
  '1',
  '04',
  '05',
  '07',
  '09',
  '1846',
  '1899',
  '1900',
  '1904',
  '1907',
  '1909',
  '1913',
  '29',
  '96',
  '98',
]);

// Mutually exclusive club qualifiers within the same city/name space
const CONFLICTING_PAIRS: Array<[string, string]> = [
  ['united', 'city'],
  ['inter', 'ac'],
  ['real', 'atletico'],
  ['dortmund', 'monchengladbach'],
  ['sheffield', 'manchester'],
  ['crystal', 'west'],
  ['espanyol', 'barcelona'],
];

/**
 * Strips accents/umlauts, punctuation, and normalizes whitespace.
 */
export function stripDiacriticsAndPunctuation(raw: string): string {
  return raw
    .replace(/[łŁ]/g, 'l')
    .replace(/[ß]/g, 'ss')
    .replace(/[øØ]/g, 'o')
    .replace(/[æÆ]/g, 'ae')
    .replace(/[œŒ]/g, 'oe')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normalizes a team name by stripping accents, common prefixes/suffixes (FC, CF, SC, AC),
 * and resolving well-known shorthands ("Man Utd", "Bayern München", "PSG", etc.).
 */
export function normalizeTeamName(raw: string): string {
  const cleaned = stripDiacriticsAndPunctuation(raw);
  if (!cleaned) return '';

  // Direct synonym hit before stripping tokens (preserves e.g. "AC Milan" vs "Inter")
  if (TEAM_SYNONYMS[cleaned]) {
    return TEAM_SYNONYMS[cleaned];
  }

  // Handle "FC Bayern Munchen" -> strip leading/trailing FC/CF/SC first and recheck synonyms
  const rawTokens = cleaned.split(' ').filter(Boolean);
  const withoutEdgeAffixes = rawTokens.filter((token, idx) => {
    const isEdge = idx === 0 || idx === rawTokens.length - 1;
    if (!isEdge) return true;
    return !['fc', 'cf', 'sc', 'afc', 'ssc', 'sv', 'fsv', 'rc', 'rcd', 'ud', 'cd', 'sd', 'ogc', 'osc', 'as', 'ss', 'tsg', 'vfl', 'vfb', '1'].includes(token);
  });
  const edgeTrimmed = withoutEdgeAffixes.join(' ');
  if (edgeTrimmed && TEAM_SYNONYMS[edgeTrimmed]) {
    return TEAM_SYNONYMS[edgeTrimmed];
  }

  // Preserve "ac milan" explicitly before removing "ac"
  if (cleaned === 'ac milan' || edgeTrimmed === 'ac milan') {
    return 'ac milan';
  }

  // Strip generic affixes while preserving core identity tokens
  const coreTokens = rawTokens.filter((token) => !STRIP_TOKENS.has(token));
  const coreJoined = coreTokens.join(' ').trim() || cleaned;

  if (TEAM_SYNONYMS[coreJoined]) {
    return TEAM_SYNONYMS[coreJoined];
  }

  // Replace German/city spelling variants inside compound names
  const normalizedVariants = coreJoined
    .replace(/\bmunchen\b/g, 'munich')
    .replace(/\bmuenchen\b/g, 'munich')
    .replace(/\bkoln\b/g, 'cologne')
    .replace(/\bkoeln\b/g, 'cologne')
    .replace(/\bmoenchengladbach\b/g, 'monchengladbach')
    .replace(/\butd\b/g, 'united')
    .replace(/\bst\b/g, 'saint');

  return TEAM_SYNONYMS[normalizedVariants] ?? normalizedVariants;
}

function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);

  for (let j = 0; j <= b.length; j += 1) {
    prev[j] = j;
  }

  for (let i = 1; i <= a.length; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j += 1) {
      prev[j] = curr[j];
    }
  }

  return prev[b.length];
}

function hasCityRivalConflict(normA: string, normB: string): boolean {
  const tokensA = new Set(normA.split(' ').filter(Boolean));
  const tokensB = new Set(normB.split(' ').filter(Boolean));

  for (const [left, right] of CONFLICTING_PAIRS) {
    const aHasLeft = tokensA.has(left) && !tokensA.has(right);
    const bHasRight = tokensB.has(right) && !tokensB.has(left);
    const aHasRight = tokensA.has(right) && !tokensA.has(left);
    const bHasLeft = tokensB.has(left) && !tokensB.has(right);

    if ((aHasLeft && bHasRight) || (aHasRight && bHasLeft)) {
      return true;
    }
  }
  return false;
}

/**
 * Computes a fuzzy similarity score in [0, 1] between two team names.
 */
export function computeTeamSimilarity(nameA: string, nameB: string): number {
  const normA = normalizeTeamName(nameA);
  const normB = normalizeTeamName(nameB);
  if (!normA || !normB) return 0;
  if (normA === normB) return 1;
  if (hasCityRivalConflict(normA, normB)) return 0;

  const tokensA = normA.split(' ').filter(Boolean);
  const tokensB = normB.split(' ').filter(Boolean);
  const setA = new Set(tokensA);
  const setB = new Set(tokensB);

  let shared = 0;
  for (const token of setA) {
    if (setB.has(token)) {
      shared += 1;
    }
  }

  const union = new Set([...setA, ...setB]).size;
  const jaccard = union > 0 ? shared / union : 0;
  const containment = shared > 0 ? shared / Math.min(setA.size, setB.size) : 0;

  const maxLen = Math.max(normA.length, normB.length);
  const editSim = maxLen > 0 ? 1 - levenshteinDistance(normA, normB) / maxLen : 0;

  // Substring containment bonus for e.g. "barcelona" vs "fc barcelona" or "bayer leverkusen" vs "leverkusen"
  const substringBonus =
    normA.length >= 4 && normB.length >= 4 && (normA.includes(normB) || normB.includes(normA))
      ? 0.9
      : 0;

  const blended = Math.max(
    editSim,
    jaccard * 0.55 + containment * 0.45,
    substringBonus > 0 ? (substringBonus + editSim) / 2 : 0
  );

  return Number(Math.min(1, Math.max(0, blended)).toFixed(4));
}

export function areTeamsSame(nameA: string, nameB: string, threshold = 0.75): boolean {
  return computeTeamSimilarity(nameA, nameB) >= threshold;
}

/**
 * Matches a Football-Data.org fixture (homeTeam, awayTeam, kickoffIso) against
 * a batch of events returned by The Odds API for that league.
 */
export function matchFixtureToOddsEvent<T extends OddsEventIdentity>(
  homeTeam: string,
  awayTeam: string,
  kickoffIso: string,
  oddsEvents: T[],
  options?: {
    minTeamSimilarity?: number;
    maxKickoffDiffHours?: number;
  }
): FixtureOddsMatch<T> | null {
  const minTeamSim = options?.minTeamSimilarity ?? 0.72;
  const maxKickoffDiffMs = (options?.maxKickoffDiffHours ?? 12) * 60 * 60 * 1000;
  const fixtureMs = Date.parse(kickoffIso);

  let best: FixtureOddsMatch<T> | null = null;

  for (const event of oddsEvents) {
    const eventMs = Date.parse(event.commence_time);
    if (
      Number.isFinite(fixtureMs) &&
      Number.isFinite(eventMs) &&
      Math.abs(eventMs - fixtureMs) > maxKickoffDiffMs
    ) {
      continue;
    }

    const homeScore = computeTeamSimilarity(homeTeam, event.home_team);
    const awayScore = computeTeamSimilarity(awayTeam, event.away_team);
    if (homeScore < minTeamSim || awayScore < minTeamSim) {
      continue;
    }

    const confidence = Number(((homeScore + awayScore) / 2).toFixed(4));
    if (!best || confidence > best.confidence) {
      best = {
        event,
        confidence,
        homeScore,
        awayScore,
      };
    }
  }

  return best;
}
