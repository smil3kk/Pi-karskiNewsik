/**
 * Server-side The Odds API v4 provider with strict 500-credit/month budget guard.
 *
 * SECURITY:
 * - Reads `process.env.ODDS_API_KEY` strictly on the server side.
 * - NEVER exposes the API key in return payloads, headers, or error strings.
 */

export const LEAGUE_TO_ODDS_SPORT_KEY: Readonly<Record<string, string>> = {
  'eng.1': 'soccer_epl',
  'esp.1': 'soccer_spain_la_liga',
  'ger.1': 'soccer_germany_bundesliga',
  'ita.1': 'soccer_italy_serie_a',
  'fra.1': 'soccer_france_ligue_one',
  'uefa.champions': 'soccer_uefa_champs_league',
  'uefa.europa': 'soccer_uefa_europa_league',
  'pol.1': 'soccer_poland_ekstraklasa',
};

export interface BookmakerConsensusOdds {
  odd1: number;
  oddX: number;
  odd2: number;
  source: 'bookmaker';
  bookmakerCount: number;
}

export interface OddsApiOutcome {
  name: string;
  price: number;
}

export interface OddsApiMarket {
  key: string;
  outcomes?: OddsApiOutcome[];
}

export interface OddsApiBookmaker {
  key: string;
  title?: string;
  markets?: OddsApiMarket[];
}

export interface OddsApiEvent {
  id?: string;
  sport_key?: string;
  commence_time: string;
  home_team: string;
  away_team: string;
  bookmakers?: OddsApiBookmaker[];
}

export interface NormalizedOddsEvent {
  homeTeam: string;
  awayTeam: string;
  homeNorm: string;
  awayNorm: string;
  commenceMs: number;
  odds: BookmakerConsensusOdds;
}

export interface OddsProviderStatus {
  configured: boolean;
  remaining: number | null;
  cachedLeagues: number;
  ttlHours: number;
}

const DEFAULT_CACHE_TTL_MS = 10 * 60 * 60 * 1000; // 10 hours (36000s)
const LOW_BUDGET_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours (86400s)
const LOW_BUDGET_THRESHOLD = 40;
const ERROR_COOLDOWN_MS = 15 * 60 * 1000; // 15 min silent backoff on 401/402/429
const UPSTREAM_TIMEOUT_MS = 3500;
const FIVE_DAYS_MS = 5 * 24 * 60 * 60 * 1000;
const MATCH_KICKOFF_WINDOW_MS = 20 * 60 * 60 * 1000; // ±20 hours

/**
 * Preferred sharp EU bookmakers for cleaner consensus pricing.
 */
const SHARP_EU_BOOKMAKER_KEYS = new Set<string>([
  'pinnacle',
  'betclic',
  'unibet',
  'unibet_eu',
  'marathonbet',
  'betfair',
  'betfair_ex_eu',
  'betfair_sb_eu',
]);

interface LeagueOddsCacheEntry {
  fetchedAt: number;
  events: NormalizedOddsEvent[];
}

const leagueOddsCache = new Map<string, LeagueOddsCacheEntry>();
const inFlightMap = new Map<string, Promise<NormalizedOddsEvent[]>>();
let lastRequestsRemaining: number | null = null;
let errorCooldownUntil = 0;

function readServerOddsApiKey(): string {
  const raw = typeof process !== 'undefined' ? process.env?.ODDS_API_KEY : undefined;
  return typeof raw === 'string' ? raw.trim() : '';
}

function getActiveCacheTtlMs(): number {
  if (lastRequestsRemaining !== null && lastRequestsRemaining < LOW_BUDGET_THRESHOLD) {
    return LOW_BUDGET_CACHE_TTL_MS;
  }
  return DEFAULT_CACHE_TTL_MS;
}

export function getOddsProviderStatus(): OddsProviderStatus {
  const configured = readServerOddsApiKey().length > 0;
  const ttlMs = getActiveCacheTtlMs();
  return {
    configured,
    remaining: lastRequestsRemaining,
    cachedLeagues: leagueOddsCache.size,
    ttlHours: Math.round(ttlMs / (60 * 60 * 1000)),
  };
}

/**
 * Computes the statistical median of a non-empty array of finite positive numbers.
 */
export function computeMedian(values: number[]): number {
  const sorted = values
    .filter((v) => typeof v === 'number' && Number.isFinite(v) && v > 1.0)
    .sort((a, b) => a - b);
  if (sorted.length === 0) return 0;
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return sorted[mid];
  }
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

function isSharpEuBookmaker(book: OddsApiBookmaker): boolean {
  const key = (book.key || '').trim().toLowerCase();
  if (SHARP_EU_BOOKMAKER_KEYS.has(key)) return true;
  const title = (book.title || '').trim().toLowerCase();
  return (
    title.includes('pinnacle') ||
    title.includes('betclic') ||
    title.includes('unibet') ||
    title.includes('marathonbet') ||
    title.includes('betfair')
  );
}

/**
 * Computes clean median consensus 1-X-2 decimal odds across EU bookmakers,
 * preferring sharp EU books (Pinnacle, Betclic, Unibet, Marathonbet, Betfair) when >= 2 are present.
 */
export function computeMedianConsensusOdds(
  bookmakers: OddsApiBookmaker[] | undefined,
  homeTeam: string,
  awayTeam: string
): BookmakerConsensusOdds | null {
  if (!Array.isArray(bookmakers) || bookmakers.length === 0) return null;

  const homeNorm = normalizeClubForOdds(homeTeam);
  const awayNorm = normalizeClubForOdds(awayTeam);

  type ThreeWayQuote = { odd1: number; oddX: number; odd2: number; sharp: boolean };
  const quotes: ThreeWayQuote[] = [];

  for (const book of bookmakers) {
    const h2h = book.markets?.find((m) => m.key === 'h2h');
    const outcomes = h2h?.outcomes;
    if (!Array.isArray(outcomes) || outcomes.length < 3) continue;

    let odd1 = 0;
    let oddX = 0;
    let odd2 = 0;

    for (const outcome of outcomes) {
      const price = Number(outcome.price);
      if (!Number.isFinite(price) || price <= 1.01 || price > 100) continue;
      const outName = (outcome.name || '').trim();
      const outLower = outName.toLowerCase();

      if (outLower === 'draw' || outLower === 'tie' || outLower === 'x') {
        oddX = price;
        continue;
      }

      if (outName === homeTeam || normalizeClubForOdds(outName) === homeNorm) {
        odd1 = price;
      } else if (outName === awayTeam || normalizeClubForOdds(outName) === awayNorm) {
        odd2 = price;
      }
    }

    if (odd1 > 1.01 && oddX > 1.01 && odd2 > 1.01) {
      quotes.push({
        odd1,
        oddX,
        odd2,
        sharp: isSharpEuBookmaker(book),
      });
    }
  }

  if (quotes.length === 0) return null;

  const sharpQuotes = quotes.filter((q) => q.sharp);
  const pool = sharpQuotes.length >= 2 ? sharpQuotes : quotes;

  const odd1 = Number(computeMedian(pool.map((q) => q.odd1)).toFixed(2));
  const oddX = Number(computeMedian(pool.map((q) => q.oddX)).toFixed(2));
  const odd2 = Number(computeMedian(pool.map((q) => q.odd2)).toFixed(2));

  if (odd1 <= 1.01 || oddX <= 1.01 || odd2 <= 1.01) return null;

  return {
    odd1,
    oddX,
    odd2,
    source: 'bookmaker',
    bookmakerCount: quotes.length,
  };
}

const STRIP_CLUB_TOKENS = new Set<string>([
  'fc',
  'cf',
  'sc',
  'ac',
  'rcd',
  'ud',
  'cd',
  'afc',
  'bc',
  'ssc',
  'as',
  'sv',
  'vfb',
  'vfl',
  'tsg',
  'rb',
  '1',
  'club',
  'de',
  'futbol',
  'football',
  'sd',
  'rc',
  'ca',
  'ss',
  'us',
  'uc',
  'fk',
  'sk',
  'nk',
  'ks',
  'mks',
  'gks',
  'lks',
  'rks',
  'kks',
  'cwks',
  'ogc',
  'osc',
  'aj',
]);

const CLUB_ODDS_ALIASES: Readonly<Record<string, string>> = {
  // Premier League
  'man utd': 'manchester united',
  'man united': 'manchester united',
  'manchester utd': 'manchester united',
  'manchester united': 'manchester united',
  'man city': 'manchester city',
  'manchester city': 'manchester city',
  'spurs': 'tottenham',
  'tottenham': 'tottenham',
  'tottenham hotspur': 'tottenham',
  'wolves': 'wolverhampton',
  'wolverhampton': 'wolverhampton',
  'wolverhampton wanderers': 'wolverhampton',
  'brighton': 'brighton',
  'brighton and hove albion': 'brighton',
  'brighton hove albion': 'brighton',
  'nottm forest': 'nottingham forest',
  'nott m forest': 'nottingham forest',
  'nottingham': 'nottingham forest',
  'nottingham forest': 'nottingham forest',
  'west ham': 'west ham',
  'west ham united': 'west ham',
  'newcastle': 'newcastle',
  'newcastle united': 'newcastle',
  'leeds': 'leeds',
  'leeds united': 'leeds',
  'leicester': 'leicester',
  'leicester city': 'leicester',
  'ipswich': 'ipswich',
  'ipswich town': 'ipswich',
  'bournemouth': 'bournemouth',
  // Bundesliga
  'bayern': 'bayern munich',
  'bayern munich': 'bayern munich',
  'bayern munchen': 'bayern munich',
  'bvb': 'borussia dortmund',
  'dortmund': 'borussia dortmund',
  'borussia dortmund': 'borussia dortmund',
  'gladbach': 'borussia monchengladbach',
  'monchengladbach': 'borussia monchengladbach',
  'borussia monchengladbach': 'borussia monchengladbach',
  'leverkusen': 'bayer leverkusen',
  'bayer leverkusen': 'bayer leverkusen',
  'bayer 04 leverkusen': 'bayer leverkusen',
  'leipzig': 'leipzig',
  'rasenballsport leipzig': 'leipzig',
  'frankfurt': 'eintracht frankfurt',
  'eintracht frankfurt': 'eintracht frankfurt',
  'koln': 'koln',
  'cologne': 'koln',
  'mainz': 'mainz',
  'mainz 05': 'mainz',
  'fsv mainz 05': 'mainz',
  'st pauli': 'st pauli',
  'hoffenheim': 'hoffenheim',
  'hoffenheim 1899': 'hoffenheim',
  '1899 hoffenheim': 'hoffenheim',
  // Serie A
  'inter': 'inter milan',
  'inter milan': 'inter milan',
  'internazionale': 'inter milan',
  'inter milano': 'inter milan',
  'milan': 'milan',
  'juve': 'juventus',
  'juventus': 'juventus',
  'roma': 'roma',
  'lazio': 'lazio',
  'napoli': 'napoli',
  'atalanta': 'atalanta',
  'atalanta bergamo': 'atalanta',
  'verona': 'hellas verona',
  'hellas verona': 'hellas verona',
  // La Liga
  'atleti': 'atletico madrid',
  'atletico': 'atletico madrid',
  'atletico madrid': 'atletico madrid',
  'atletico de madrid': 'atletico madrid',
  'barca': 'barcelona',
  'barcelona': 'barcelona',
  'real sociedad': 'real sociedad',
  'sociedad': 'real sociedad',
  'espanyol': 'espanyol',
  'espanyol barcelona': 'espanyol',
  'betis': 'real betis',
  'real betis': 'real betis',
  'athletic': 'athletic bilbao',
  'athletic bilbao': 'athletic bilbao',
  'athletic club': 'athletic bilbao',
  'celta': 'celta vigo',
  'celta vigo': 'celta vigo',
  'alaves': 'alaves',
  'deportivo alaves': 'alaves',
  'rayo': 'rayo vallecano',
  'rayo vallecano': 'rayo vallecano',
  // Ligue 1
  'psg': 'paris saint germain',
  'paris sg': 'paris saint germain',
  'paris st germain': 'paris saint germain',
  'paris saint germain': 'paris saint germain',
  'om': 'marseille',
  'marseille': 'marseille',
  'olympique marseille': 'marseille',
  'olympique de marseille': 'marseille',
  'ol': 'lyon',
  'lyon': 'lyon',
  'olympique lyon': 'lyon',
  'olympique lyonnais': 'lyon',
  'monaco': 'monaco',
  'lille': 'lille',
  'lille osc': 'lille',
  'rennes': 'rennes',
  'stade rennais': 'rennes',
  'brest': 'brest',
  'stade brestois': 'brest',
  'stade brestois 29': 'brest',
  'reims': 'reims',
  'stade reims': 'reims',
  'stade de reims': 'reims',
  // Ekstraklasa
  'lech': 'lech poznan',
  'lech poznan': 'lech poznan',
  'legia': 'legia warszawa',
  'legia warszawa': 'legia warszawa',
  'legia warsaw': 'legia warszawa',
  'rakow': 'rakow czestochowa',
  'rakow czestochowa': 'rakow czestochowa',
  'jagiellonia': 'jagiellonia bialystok',
  'jagiellonia bialystok': 'jagiellonia bialystok',
  'pogon': 'pogon szczecin',
  'pogon szczecin': 'pogon szczecin',
  'gornik': 'gornik zabrze',
  'gornik zabrze': 'gornik zabrze',
  'slask': 'slask wroclaw',
  'slask wroclaw': 'slask wroclaw',
  'cracovia': 'cracovia',
  'cracovia krakow': 'cracovia',
  'widzew': 'widzew lodz',
  'widzew lodz': 'widzew lodz',
  'zaglebie': 'zaglebie lubin',
  'zaglebie lubin': 'zaglebie lubin',
  'piast': 'piast gliwice',
  'piast gliwice': 'piast gliwice',
  'korona': 'korona kielce',
  'korona kielce': 'korona kielce',
  'motor': 'motor lublin',
  'motor lublin': 'motor lublin',
  'katowice': 'katowice',
  'radomiak': 'radomiak radom',
  'radomiak radom': 'radomiak radom',
  'lechia': 'lechia gdansk',
  'lechia gdansk': 'lechia gdansk',
  'stal mielec': 'stal mielec',
  'puszcza': 'puszcza niepolomice',
  'puszcza niepolomice': 'puszcza niepolomice',
  // Europe (UCL/UEL)
  'sporting': 'sporting cp',
  'sporting cp': 'sporting cp',
  'sporting lisbon': 'sporting cp',
  'benfica': 'benfica',
  'sl benfica': 'benfica',
  'porto': 'porto',
  'ajax': 'ajax',
  'ajax amsterdam': 'ajax',
  'psv': 'psv eindhoven',
  'psv eindhoven': 'psv eindhoven',
  'feyenoord': 'feyenoord',
  'feyenoord rotterdam': 'feyenoord',
};

/**
 * Normalizes a football club name for reliable cross-provider matching (ESPN <-> The Odds API).
 */
export function normalizeClubForOdds(name: string): string {
  if (!name) return '';

  const base = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/gi, 'l')
    .replace(/ø/gi, 'o')
    .replace(/ß/gi, 'ss')
    .replace(/æ/gi, 'ae')
    .replace(/œ/gi, 'oe')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’`.]/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

  if (!base) return '';
  if (CLUB_ODDS_ALIASES[base]) return CLUB_ODDS_ALIASES[base];

  const rawTokens = base.split(/\s+/).filter(Boolean);
  const filtered = rawTokens.filter((tok) => !STRIP_CLUB_TOKENS.has(tok));
  const cleaned = (filtered.length > 0 ? filtered : rawTokens).join(' ');

  if (CLUB_ODDS_ALIASES[cleaned]) return CLUB_ODDS_ALIASES[cleaned];
  return cleaned;
}

/**
 * Checks whether two normalized club names refer to the same team via exact match,
 * containment (for >= 5 chars), or strong token overlap.
 */
export function clubNamesMatchForOdds(nameA: string, nameB: string): boolean {
  const a = normalizeClubForOdds(nameA);
  const b = normalizeClubForOdds(nameB);
  if (!a || !b) return false;
  if (a === b) return true;

  // Direct substring match when the shorter name is a distinctive club identifier
  const shorter = a.length <= b.length ? a : b;
  const longer = a.length <= b.length ? b : a;
  if (shorter.length >= 5 && longer.includes(shorter)) {
    // Guard against "manchester" matching both United & City, or "madrid" matching Real & Atletico
    const ambiguousSingle = new Set(['manchester', 'madrid', 'milan', 'inter', 'real', 'united', 'city', 'sporting', 'atletico', 'borussia']);
    if (!ambiguousSingle.has(shorter)) {
      return true;
    }
  }

  const tokensA = a.split(' ').filter((t) => t.length >= 3);
  const tokensB = b.split(' ').filter((t) => t.length >= 3);
  if (tokensA.length === 0 || tokensB.length === 0) return false;

  const setB = new Set(tokensB);
  let shared = 0;
  for (const tok of tokensA) {
    if (setB.has(tok)) shared += 1;
  }

  const minLen = Math.min(tokensA.length, tokensB.length);
  if (minLen === 1) {
    // Only allow 1-token overlap if that token isn't an ambiguous city/generic word
    const sharedTok = tokensA.find((t) => setB.has(t)) || '';
    const ambiguous = new Set(['manchester', 'madrid', 'milan', 'real', 'united', 'city', 'sporting', 'atletico', 'borussia', 'athletic', 'olympique', 'stade', 'dinamo', 'dynamo', 'sparta', 'slavia']);
    return shared === 1 && sharedTok.length >= 4 && !ambiguous.has(sharedTok);
  }

  return shared / minLen >= 0.65;
}

/**
 * Matches an ESPN fixture (home, away, kickoffIso) against normalized Odds API events.
 * Requires BOTH home & away club matches AND kickoff timestamp within ±20 hours.
 */
export function matchFixtureToOddsEvents(
  homeName: string,
  awayName: string,
  kickoffIso: string | undefined,
  events: NormalizedOddsEvent[]
): BookmakerConsensusOdds | null {
  if (!homeName || !awayName || events.length === 0) return null;
  const fixtureMs = kickoffIso ? Date.parse(kickoffIso) : Number.NaN;
  const hasValidTime = Number.isFinite(fixtureMs);

  for (const ev of events) {
    if (hasValidTime && Number.isFinite(ev.commenceMs)) {
      if (Math.abs(fixtureMs - ev.commenceMs) > MATCH_KICKOFF_WINDOW_MS) {
        continue;
      }
    }
    if (
      clubNamesMatchForOdds(homeName, ev.homeTeam) &&
      clubNamesMatchForOdds(awayName, ev.awayTeam)
    ) {
      return ev.odds;
    }
  }

  return null;
}

function normalizeOddsApiEvents(rawEvents: OddsApiEvent[]): NormalizedOddsEvent[] {
  const out: NormalizedOddsEvent[] = [];
  for (const ev of rawEvents) {
    if (!ev || !ev.home_team || !ev.away_team) continue;
    const consensus = computeMedianConsensusOdds(
      ev.bookmakers,
      ev.home_team,
      ev.away_team
    );
    if (!consensus) continue;
    const commenceMs = Date.parse(ev.commence_time || '');
    out.push({
      homeTeam: ev.home_team,
      awayTeam: ev.away_team,
      homeNorm: normalizeClubForOdds(ev.home_team),
      awayNorm: normalizeClubForOdds(ev.away_team),
      commenceMs: Number.isFinite(commenceMs) ? commenceMs : 0,
      odds: consensus,
    });
  }
  return out;
}

/**
 * Fetches & caches EU bookmaker h2h odds for a single mapped VeloGoal league slug.
 * Enforces 10h cache (24h when remaining < 40), inFlight deduplication, and silent fallback.
 */
export async function fetchLeagueBookmakerOdds(
  leagueSlug: string
): Promise<NormalizedOddsEvent[]> {
  const sportKey = LEAGUE_TO_ODDS_SPORT_KEY[leagueSlug];
  if (!sportKey) return [];

  const apiKey = readServerOddsApiKey();
  if (!apiKey) return [];

  const now = Date.now();
  const ttlMs = getActiveCacheTtlMs();
  const cached = leagueOddsCache.get(sportKey);
  if (cached && now - cached.fetchedAt < ttlMs) {
    return cached.events;
  }

  // Respect cooldown after auth/quota/rate-limit errors or exhausted credits
  if (now < errorCooldownUntil || (lastRequestsRemaining !== null && lastRequestsRemaining <= 0)) {
    return cached?.events ?? [];
  }

  const existingInFlight = inFlightMap.get(sportKey);
  if (existingInFlight) {
    return existingInFlight;
  }

  const runFetch = (async (): Promise<NormalizedOddsEvent[]> => {
    try {
      const url = `https://api.the-odds-api.com/v4/sports/${encodeURIComponent(
        sportKey
      )}/odds?apiKey=${encodeURIComponent(apiKey)}&regions=eu&markets=h2h&oddsFormat=decimal`;

      const response = await fetch(url, {
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
        headers: { Accept: 'application/json' },
      });

      // Track remaining monthly credits from response header
      const remainingHeader = response.headers.get('x-requests-remaining');
      if (remainingHeader !== null) {
        const parsedRemaining = Number.parseInt(remainingHeader, 10);
        if (Number.isFinite(parsedRemaining) && parsedRemaining >= 0) {
          lastRequestsRemaining = parsedRemaining;
        }
      }

      if (!response.ok) {
        if (response.status === 401 || response.status === 402 || response.status === 429) {
          errorCooldownUntil = Date.now() + ERROR_COOLDOWN_MS;
        }
        return cached?.events ?? [];
      }

      const raw = (await response.json()) as unknown;
      if (!Array.isArray(raw)) {
        return cached?.events ?? [];
      }

      const normalized = normalizeOddsApiEvents(raw as OddsApiEvent[]);
      leagueOddsCache.set(sportKey, {
        fetchedAt: Date.now(),
        events: normalized,
      });
      return normalized;
    } catch {
      // Fail silently and fall back to stale cache (if any) or ESPN/calibrated odds
      return cached?.events ?? [];
    }
  })();

  inFlightMap.set(sportKey, runFetch);
  try {
    return await runFetch;
  } finally {
    if (inFlightMap.get(sportKey) === runFetch) {
      inFlightMap.delete(sportKey);
    }
  }
}

export interface UpcomingFixtureInput {
  leagueSlug: string;
  homeTeam: string;
  awayTeam: string;
  kickoffIso?: string;
  state?: 'pre' | 'in' | 'post' | string;
}

/**
 * Determines whether a fixture is an upcoming (PRE) match within the next 5 days.
 */
export function isUpcomingWithinFiveDays(
  state: string | undefined,
  kickoffIso: string | undefined,
  nowMs = Date.now()
): boolean {
  const cleanState = (state || 'pre').toLowerCase();
  if (cleanState !== 'pre') return false;
  if (!kickoffIso) return false;
  const kickoffMs = Date.parse(kickoffIso);
  if (!Number.isFinite(kickoffMs)) return false;
  const delta = kickoffMs - nowMs;
  // Allow slight clock skew (-2h) up to +5 days
  return delta >= -2 * 60 * 60 * 1000 && delta <= FIVE_DAYS_MS;
}

/**
 * Fetches The Odds API bookmaker odds ONLY for mapped leagues that actually have
 * upcoming (PRE) fixtures within the next 5 days.
 */
export async function fetchOddsForActiveLeagues(
  fixtures: UpcomingFixtureInput[],
  nowMs = Date.now()
): Promise<Map<string, NormalizedOddsEvent[]>> {
  const result = new Map<string, NormalizedOddsEvent[]>();
  if (!readServerOddsApiKey() || fixtures.length === 0) {
    return result;
  }

  const activeSlugs = new Set<string>();
  for (const fx of fixtures) {
    if (!LEAGUE_TO_ODDS_SPORT_KEY[fx.leagueSlug]) continue;
    if (isUpcomingWithinFiveDays(fx.state, fx.kickoffIso, nowMs)) {
      activeSlugs.add(fx.leagueSlug);
    }
  }

  if (activeSlugs.size === 0) return result;

  const slugs = Array.from(activeSlugs);
  const settled = await Promise.allSettled(
    slugs.map(async (slug) => ({
      slug,
      events: await fetchLeagueBookmakerOdds(slug),
    }))
  );

  for (const item of settled) {
    if (item.status === 'fulfilled' && item.value.events.length > 0) {
      result.set(item.value.slug, item.value.events);
    }
  }

  return result;
}
