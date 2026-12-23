export type BetOutcome = 'won' | 'lost' | 'unknown';

/**
 * Safely parses a score string or number (e.g. "2", 3) into a non-negative integer.
 * Returns null if the score is missing or non-numeric (e.g. "-", "", undefined).
 */
export function parseNumericScore(
  score?: string | number | null
): number | null {
  if (typeof score === 'number') {
    return Number.isFinite(score) && score >= 0 ? Math.floor(score) : null;
  }
  if (typeof score !== 'string') return null;
  const trimmed = score.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const parsed = Number.parseInt(trimmed, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function normalizeText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

const TEAM_STOP_WORDS = new Set([
  'fc',
  'cf',
  'sc',
  'ac',
  'as',
  'ss',
  'cd',
  'ud',
  'rc',
  'rcd',
  'ca',
  'fk',
  'sk',
  'bk',
  'ik',
  'afc',
  'sv',
  'vfb',
  'vfl',
  'tsg',
  'rb',
  'club',
  'de',
  'la',
  'el',
  'los',
  'las',
  'sporting',
  'football',
  'calcio',
  'united',
  'city',
  'town',
  'rovers',
  'wanderers',
  'athletic',
  'albion',
]);

function extractTeamTokens(name?: string): string[] {
  if (!name) return [];
  return normalizeText(name)
    .replace(/[^a-z0-9\s]+/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !TEAM_STOP_WORDS.has(t));
}

function matchTeamSideInText(
  normalizedLabel: string,
  homeTeamName?: string,
  awayTeamName?: string
): 'home' | 'away' | null {
  const normHome = homeTeamName ? normalizeText(homeTeamName) : '';
  const normAway = awayTeamName ? normalizeText(awayTeamName) : '';

  const homeExact = normHome.length >= 3 && normalizedLabel.includes(normHome);
  const awayExact = normAway.length >= 3 && normalizedLabel.includes(normAway);

  if (homeExact && !awayExact) return 'home';
  if (awayExact && !homeExact) return 'away';

  // Token overlap fallback (handles "Man City" vs "Manchester City", "Bayern" vs "Bayern Munich", etc.)
  const homeTokens = extractTeamTokens(homeTeamName);
  const awayTokens = extractTeamTokens(awayTeamName);

  const countHits = (tokens: string[]): number =>
    tokens.filter((tok) => new RegExp(`\\b${tok}\\b`, 'i').test(normalizedLabel))
      .length;

  const homeHits = countHits(homeTokens);
  const awayHits = countHits(awayTokens);

  if (homeHits > 0 && awayHits === 0) return 'home';
  if (awayHits > 0 && homeHits === 0) return 'away';
  if (homeHits > awayHits && homeHits >= 2) return 'home';
  if (awayHits > homeHits && awayHits >= 2) return 'away';

  return null;
}

/**
 * Evaluates a single atomic market clause against final full-time scores.
 */
function evaluateSingleClause(
  rawClause: string,
  home: number,
  away: number,
  homeTeamName?: string,
  awayTeamName?: string
): BetOutcome {
  const norm = normalizeText(rawClause);
  if (!norm) return 'unknown';

  // Immediately bail out for non-full-time-goals markets so we never guess
  if (
    /\b(rozn|corner|kart(?:k|ek)|card|zolt|czerw|strzal|shot|celn|sot|faul|foul|spalon|offside|asyst|assist|zawodnik|anytime|1\.?\s*polow|2\.?\s*polow|1st\s*half|2nd\s*half|do\s*przerwy|ht\b|handicap|ah\b)/i.test(
      norm
    )
  ) {
    return 'unknown';
  }

  const totalGoals = home + away;

  // 1. Exact short codes: 1X, X2, 12, 1, X, 2
  if (/^1x$/i.test(norm)) return home >= away ? 'won' : 'lost';
  if (/^x2$/i.test(norm)) return away >= home ? 'won' : 'lost';
  if (/^12$/i.test(norm)) return home !== away ? 'won' : 'lost';
  if (/^1$/i.test(norm)) return home > away ? 'won' : 'lost';
  if (/^x$/i.test(norm)) return home === away ? 'won' : 'lost';
  if (/^2$/i.test(norm)) return away > home ? 'won' : 'lost';

  // 2. BTTS (Both Teams To Score)
  const isBtts =
    /\b(btts|bts)\b/i.test(norm) ||
    /obie\s+(druzyny\s+)?(nie\s+)?strzel/i.test(norm) ||
    /both\s+teams?\s+(to\s+|not\s+to\s+)?score/i.test(norm);

  if (isBtts) {
    const isNegated =
      /\b(nie|no)\b/i.test(norm) ||
      /obie\s+nie\s+strzel/i.test(norm) ||
      /not\s+to\s+score/i.test(norm);
    const bothScored = home > 0 && away > 0;
    return isNegated
      ? bothScored
        ? 'lost'
        : 'won'
      : bothScored
        ? 'won'
        : 'lost';
  }

  // 3. Goals Over / Under (e.g. "Powyżej 2.5 gola", "Over 2.5 Goals", "Under 1.5", "+2.5", "-3.5")
  const overMatch = norm.match(
    /(?:powyzej|over|wiecej\s+niz|ponad|\+)\s*(\d+(?:[.,]\d+)?)/i
  );
  const underMatch = norm.match(
    /(?:ponizej|under|mniej\s+niz|-)\s*(\d+(?:[.,]\d+)?)/i
  );

  // Guard against accidental "-" hyphen inside team names like "Saint-Etienne" or "1-0"
  const isExplicitOver =
    Boolean(overMatch) &&
    (/(?:powyzej|over|wiecej\s+niz|ponad)/i.test(norm) ||
      /^\+\s*\d+(?:[.,]\d+)?(?:\s*(?:gol|bramk|goals?))?$/i.test(norm));
  const isExplicitUnder =
    Boolean(underMatch) &&
    (/(?:ponizej|under|mniej\s+niz)/i.test(norm) ||
      /^-\s*\d+(?:[.,]\d+)?(?:\s*(?:gol|bramk|goals?))?$/i.test(norm));

  if (isExplicitOver && overMatch) {
    const line = Number.parseFloat(overMatch[1].replace(',', '.'));
    if (Number.isFinite(line) && line >= 0.5 && line <= 8.5) {
      // Make sure it's not a team-only goals market (e.g. "Arsenal powyżej 1.5 gola")
      const mentionedSide = matchTeamSideInText(norm, homeTeamName, awayTeamName);
      if (mentionedSide === 'home') {
        return home > line ? 'won' : 'lost';
      }
      if (mentionedSide === 'away') {
        return away > line ? 'won' : 'lost';
      }
      return totalGoals > line ? 'won' : 'lost';
    }
  }

  if (isExplicitUnder && underMatch) {
    const line = Number.parseFloat(underMatch[1].replace(',', '.'));
    if (Number.isFinite(line) && line >= 0.5 && line <= 8.5) {
      const mentionedSide = matchTeamSideInText(norm, homeTeamName, awayTeamName);
      if (mentionedSide === 'home') {
        return home < line ? 'won' : 'lost';
      }
      if (mentionedSide === 'away') {
        return away < line ? 'won' : 'lost';
      }
      return totalGoals < line ? 'won' : 'lost';
    }
  }

  // 4. Double Chance (1X, X2, 12, "<team> lub remis", "<team> or draw", "<team> nie przegra")
  const has1X =
    /\b1x\b/i.test(norm) ||
    /\b(?:gospodarz|home)\s+(?:lub\s+remis|or\s+draw|nie\s+przegra)\b/i.test(norm);
  const hasX2 =
    /\bx2\b/i.test(norm) ||
    /\b(?:gosc|away)\s+(?:lub\s+remis|or\s+draw|nie\s+przegra)\b/i.test(norm);
  const has12 =
    /\b(?:podwojna\s+szansa|double\s+chance|dc)\b.*\b12\b/i.test(norm) ||
    /\bbez\s+remisu\s*12\b/i.test(norm);

  if (has1X) return home >= away ? 'won' : 'lost';
  if (hasX2) return away >= home ? 'won' : 'lost';
  if (has12) return home !== away ? 'won' : 'lost';

  if (
    /\b(lub\s+remis|or\s+draw|nie\s+przegra|double\s+chance|podwojna\s+szansa)\b/i.test(
      norm
    )
  ) {
    const side = matchTeamSideInText(norm, homeTeamName, awayTeamName);
    if (side === 'home') return home >= away ? 'won' : 'lost';
    if (side === 'away') return away >= home ? 'won' : 'lost';
  }

  // 5. Draw (Remis / Draw)
  if (
    /^(?:remis|draw)(?:\s*\(x\))?$/i.test(norm) ||
    /\b(?:remis|draw)\s*\(x\)/i.test(norm)
  ) {
    return home === away ? 'won' : 'lost';
  }

  // 6. Match Winner (1X2: "Wygrana: Arsenal", "Arsenal Win (1)", "Home Win", "Away Win", "<team> wygra")
  if (/\b(home\s+win|wygrana\s+gospodarz|gospodarze\s+wygra)/i.test(norm)) {
    return home > away ? 'won' : 'lost';
  }
  if (/\b(away\s+win|wygrana\s+gosc|goscie\s+wygra)/i.test(norm)) {
    return away > home ? 'won' : 'lost';
  }

  const isWinnerIntent =
    /\b(wygrana|wygra|zwyciestwo|win|wins)\b/i.test(norm) ||
    /\(\s*[12]\s*\)/.test(norm) ||
    /^(?:1|2)\s*[:\-]/.test(norm);

  if (isWinnerIntent) {
    const matchedSide = matchTeamSideInText(norm, homeTeamName, awayTeamName);
    if (matchedSide === 'home') return home > away ? 'won' : 'lost';
    if (matchedSide === 'away') return away > home ? 'won' : 'lost';
    if (/\(\s*1\s*\)/.test(norm) || /^1\s*[:\-]/.test(norm)) {
      return home > away ? 'won' : 'lost';
    }
    if (/\(\s*2\s*\)/.test(norm) || /^2\s*[:\-]/.test(norm)) {
      return away > home ? 'won' : 'lost';
    }
  }

  // Fallback: exact team name by itself (e.g. "Arsenal" or "Real Madryt")
  if (homeTeamName && norm === normalizeText(homeTeamName)) {
    return home > away ? 'won' : 'lost';
  }
  if (awayTeamName && norm === normalizeText(awayTeamName)) {
    return away > home ? 'won' : 'lost';
  }

  return 'unknown';
}

/**
 * Deterministic full-time bet outcome verifier for finished matches (`status === 'post'`).
 * Never guesses: returns `'unknown'` for markets that cannot be proven solely from full-time score
 * (such as corners, cards, shots, or player props).
 */
export function evaluateBetOutcome(
  pickLabel: string | undefined | null,
  homeScore: number | string | null | undefined,
  awayScore: number | string | null | undefined,
  homeTeamName?: string,
  awayTeamName?: string
): BetOutcome {
  if (!pickLabel || typeof pickLabel !== 'string') return 'unknown';

  const home = parseNumericScore(homeScore);
  const away = parseNumericScore(awayScore);
  if (home === null || away === null) return 'unknown';

  const trimmed = pickLabel.trim();
  if (!trimmed) return 'unknown';

  // Support simple combo picks like "Wygrana: Arsenal + Powyżej 1.5 gola" or "BTTS & Over 2.5"
  const comboParts = trimmed
    .split(/\s+(?:\+|&)\s+/)
    .map((p) => p.trim())
    .filter(Boolean);

  if (comboParts.length > 1) {
    const outcomes = comboParts.map((part) =>
      evaluateSingleClause(part, home, away, homeTeamName, awayTeamName)
    );
    if (outcomes.some((o) => o === 'lost')) return 'lost';
    if (outcomes.every((o) => o === 'won')) return 'won';
    return 'unknown';
  }

  return evaluateSingleClause(trimmed, home, away, homeTeamName, awayTeamName);
}
