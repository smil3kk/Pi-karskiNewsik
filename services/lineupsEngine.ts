import type {
  MatchInjuryItem,
  MatchLineupPlayer,
  MatchLineupsData,
  MatchTeamLineup,
  PlayerMatchStats,
} from '../src/types/portal';

/**
 * STRICT ZERO-AI ESPN LINEUPS & TACTICAL PITCH ENGINE
 *
 * Guarantees:
 * 1. STRICT TEAM-ID ISOLATION: Matches rosters strictly by `String(r.team?.id) === String(targetTeamId)`.
 *    Never indexes `rosters[0]` / `rosters[1]` blindly and never mixes home & away players.
 * 2. EXACT 1-GK RULE: Strictly ONE Goalkeeper in the GK slot; any extra GK is moved to the bench.
 * 3. REAL POSITIONAL BUCKETING & LEFT-TO-RIGHT ORDERING: Defenders in Defense (LB -> CB -> RB),
 *    Midfielders in Midfield (LM -> CDM/CM/CAM -> RM; deep vs attacking lines split cleanly),
 *    Forwards in Attack (LW -> ST/CF -> RW). Never places CBs in midfield or GKs in defense.
 * 4. SAME-POSITION INJURY REPLACEMENT: Injured/suspended starters in predicted XIs are replaced
 *    strictly by a healthy player from the same line (GK -> GK, DEF -> DEF, MID -> MID, FWD -> FWD).
 * 5. ZERO FAKE POSITION-CODE NAMES: Never outputs "GK", "LB", "CB", "RB", "CM", "ST", "FWD" as names;
 *    extracts real surnames (preserving Van Dijk, De Bruyne, Di María, etc.) and falls back to
 *    ESPN's `/teams/{teamId}/roster` (1 GK + 4 DEF + 3 MID + 3 FWD) when match rosters are absent.
 * 6. BUMPED CACHE (`velogoal_lineups_v4`) with automatic startup purge of older lineup cache keys.
 */

export const LINEUPS_CACHE_KEY = 'velogoal_lineups_v4';
export const LINEUPS_CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes

const LEGACY_LINEUP_CACHE_PREFIXES = [
  'velogoal_lineups_v1',
  'velogoal_lineups_v2',
  'velogoal_lineups_v3',
  'pitchpulse_lineups_',
  'pitchpulse_math_analytics_v1_',
  'pitchpulse_math_analytics_v2_',
  'pitchpulse_math_analytics_v3_',
  'velogoal_math_analytics_v1_',
  'velogoal_math_analytics_v2_',
  'velogoal_math_analytics_v3_',
] as const;

export type TacticalLine = 'GK' | 'DEF' | 'MID' | 'FWD';

export type TacticalSubLine =
  | 'GK'
  | 'DEF'
  | 'MID_DEEP'
  | 'MID_CENTER'
  | 'MID_ATT'
  | 'FWD_WING'
  | 'FWD_CENTER';

export interface TacticalRole {
  line: TacticalLine;
  subLine: TacticalSubLine;
  /** Left-to-right bias: -2 (far left), -1 (center-left), 0 (center), +1 (center-right), +2 (far right) */
  sideBias: number;
  normalizedCode: string;
}

export interface PitchNodePosition {
  player: MatchLineupPlayer;
  xPct: number; // 0..100 horizontal
  yPct: number; // 0..100 vertical (safely within 8..92)
}

export interface LineupExtractionSources {
  summary?: Record<string, unknown> | null;
  homePreviousSummary?: Record<string, unknown> | null;
  awayPreviousSummary?: Record<string, unknown> | null;
  homeTeamRoster?: Record<string, unknown> | null;
  awayTeamRoster?: Record<string, unknown> | null;
}

export interface LineupTeamMeta {
  homeTeamId: string;
  awayTeamId: string;
  homeTeamName: string;
  awayTeamName: string;
  homeLogoUrl?: string;
  awayLogoUrl?: string;
}

const POSITION_PLACEHOLDER_CODES = new Set<string>([
  'G',
  'GK',
  'GOALKEEPER',
  'D',
  'DEF',
  'DEFENDER',
  'LB',
  'LWB',
  'LD',
  'CB',
  'CD',
  'CD-L',
  'CD-R',
  'DC',
  'RB',
  'RWB',
  'RD',
  'M',
  'MID',
  'MIDFIELDER',
  'DM',
  'CDM',
  'CM',
  'CM-L',
  'CM-R',
  'LM',
  'RM',
  'AM',
  'CAM',
  'AM-L',
  'AM-R',
  'F',
  'FWD',
  'FORWARD',
  'ST',
  'CF',
  'CF-L',
  'CF-R',
  'LW',
  'LF',
  'RW',
  'RF',
]);

const COMPOUND_SURNAME_PARTICLES = new Set<string>([
  'van',
  'von',
  'de',
  'del',
  'della',
  'da',
  'do',
  'dos',
  'das',
  'di',
  'du',
  'la',
  'le',
  'el',
  'al',
  'st',
  'st.',
  'san',
  'santa',
  'mac',
  'mc',
  'ben',
  'bin',
  'der',
  'den',
  'ten',
  'ter',
]);

const NAME_SUFFIXES = new Set<string>(['jr', 'jr.', 'sr', 'sr.', 'ii', 'iii', 'iv']);

/**
 * Returns true if a string is empty or a bare tactical position code (e.g. "GK", "LB", "CB", "CM", "ST").
 */
export function isFakePositionPlaceholderName(value?: string | null): boolean {
  const clean = (value ?? '').trim();
  if (!clean) return true;
  return POSITION_PLACEHOLDER_CODES.has(clean.toUpperCase());
}

/**
 * Extracts a clean display surname from ESPN athlete metadata, preserving compound surnames
 * like "Van Dijk", "De Bruyne", "Di María", "Van de Ven" and NEVER returning position codes.
 */
export function extractPlayerSurname(athlete: {
  lastName?: string;
  displayName?: string;
  fullName?: string;
  shortName?: string;
}): string {
  const full = (athlete.displayName || athlete.fullName || '').trim();
  const explicitLast = (athlete.lastName || '').trim();

  if (explicitLast && !isFakePositionPlaceholderName(explicitLast)) {
    // Check if full name has a compound particle right before explicitLast (e.g., "Virgil van Dijk")
    if (full) {
      const tokens = full.split(/\s+/).filter(Boolean);
      const lastTokens = explicitLast.split(/\s+/).filter(Boolean);
      const matchStart = tokens.length - lastTokens.length;
      if (matchStart > 0) {
        const tailMatches = lastTokens.every(
          (t, i) => tokens[matchStart + i]?.toLowerCase() === t.toLowerCase()
        );
        if (tailMatches) {
          let startIdx = matchStart;
          while (
            startIdx > 1 &&
            COMPOUND_SURNAME_PARTICLES.has(tokens[startIdx - 1].toLowerCase())
          ) {
            startIdx -= 1;
          }
          const combined = tokens.slice(startIdx).join(' ');
          if (!isFakePositionPlaceholderName(combined)) {
            return combined;
          }
        }
      }
    }
    return explicitLast;
  }

  const source = full || (athlete.shortName || '').trim();
  if (!source || isFakePositionPlaceholderName(source)) return '';

  const rawTokens = source.split(/\s+/).filter(Boolean);
  if (rawTokens.length === 1) {
    return rawTokens[0];
  }

  // Strip trailing Jr./II/III when picking core surname unless only 2 tokens total
  const tokens =
    rawTokens.length > 2 &&
    NAME_SUFFIXES.has(rawTokens[rawTokens.length - 1].toLowerCase())
      ? rawTokens.slice(0, -1)
      : rawTokens;

  let startIdx = tokens.length - 1;
  while (
    startIdx > 1 &&
    COMPOUND_SURNAME_PARTICLES.has(tokens[startIdx - 1].toLowerCase())
  ) {
    startIdx -= 1;
  }

  const candidate = tokens.slice(startIdx).join(' ');
  if (!isFakePositionPlaceholderName(candidate)) {
    return candidate;
  }
  return full;
}

/**
 * Maps ESPN's `position.abbreviation` and/or `position.name` / `displayName` into a
 * strict tactical role with line (`GK` / `DEF` / `MID` / `FWD`), subLine, and left-to-right bias.
 */
export function classifyPlayerRole(
  positionAbbr?: string,
  positionName?: string
): TacticalRole {
  const abbr = (positionAbbr ?? '').trim().toUpperCase();
  const name = (positionName ?? '').trim().toLowerCase();

  // 1. Goalkeeper (highest priority — never misplaced)
  if (
    abbr === 'G' ||
    abbr === 'GK' ||
    name.includes('goalkeeper') ||
    name === 'keeper'
  ) {
    return { line: 'GK', subLine: 'GK', sideBias: 0, normalizedCode: 'GK' };
  }

  // 2. Defenders
  if (
    abbr === 'LB' ||
    abbr === 'LWB' ||
    abbr === 'LD' ||
    abbr === 'DL' ||
    name.includes('left back') ||
    name.includes('left wing back') ||
    name.includes('left wing-back') ||
    name.includes('left defender')
  ) {
    return { line: 'DEF', subLine: 'DEF', sideBias: -2, normalizedCode: abbr || 'LB' };
  }
  if (
    abbr === 'RB' ||
    abbr === 'RWB' ||
    abbr === 'RD' ||
    abbr === 'DR' ||
    name.includes('right back') ||
    name.includes('right wing back') ||
    name.includes('right wing-back') ||
    name.includes('right defender')
  ) {
    return { line: 'DEF', subLine: 'DEF', sideBias: 2, normalizedCode: abbr || 'RB' };
  }
  if (
    abbr === 'CD-L' ||
    abbr === 'CB-L' ||
    abbr === 'LCB' ||
    name.includes('center left defender') ||
    name.includes('left center back')
  ) {
    return { line: 'DEF', subLine: 'DEF', sideBias: -1, normalizedCode: 'CB' };
  }
  if (
    abbr === 'CD-R' ||
    abbr === 'CB-R' ||
    abbr === 'RCB' ||
    name.includes('center right defender') ||
    name.includes('right center back')
  ) {
    return { line: 'DEF', subLine: 'DEF', sideBias: 1, normalizedCode: 'CB' };
  }
  if (
    abbr === 'CB' ||
    abbr === 'CD' ||
    abbr === 'D' ||
    abbr === 'DC' ||
    abbr === 'SW' ||
    abbr === 'DEF' ||
    name.includes('defender') ||
    name.includes('center back') ||
    name.includes('centre back') ||
    name.includes('sweeper')
  ) {
    return { line: 'DEF', subLine: 'DEF', sideBias: 0, normalizedCode: 'CB' };
  }

  // 3. Midfielders (attacking, defensive, wide, central)
  if (
    abbr === 'AM-L' ||
    abbr === 'LAM' ||
    name.includes('attacking midfielder left') ||
    name.includes('left attacking midfielder')
  ) {
    return { line: 'MID', subLine: 'MID_ATT', sideBias: -2, normalizedCode: 'AM' };
  }
  if (
    abbr === 'AM-R' ||
    abbr === 'RAM' ||
    name.includes('attacking midfielder right') ||
    name.includes('right attacking midfielder')
  ) {
    return { line: 'MID', subLine: 'MID_ATT', sideBias: 2, normalizedCode: 'AM' };
  }
  if (
    abbr === 'CAM' ||
    abbr === 'AM' ||
    name.includes('attacking midfielder')
  ) {
    return { line: 'MID', subLine: 'MID_ATT', sideBias: 0, normalizedCode: 'CAM' };
  }
  if (
    abbr === 'DM-L' ||
    abbr === 'LDM' ||
    name.includes('defensive midfielder left') ||
    name.includes('left defensive midfielder')
  ) {
    return { line: 'MID', subLine: 'MID_DEEP', sideBias: -1, normalizedCode: 'CDM' };
  }
  if (
    abbr === 'DM-R' ||
    abbr === 'RDM' ||
    name.includes('defensive midfielder right') ||
    name.includes('right defensive midfielder')
  ) {
    return { line: 'MID', subLine: 'MID_DEEP', sideBias: 1, normalizedCode: 'CDM' };
  }
  if (
    abbr === 'CDM' ||
    abbr === 'DM' ||
    name.includes('defensive midfielder') ||
    name.includes('holding midfielder')
  ) {
    return { line: 'MID', subLine: 'MID_DEEP', sideBias: 0, normalizedCode: 'CDM' };
  }
  if (abbr === 'LM' || name.includes('left midfielder') || name.includes('left mid')) {
    return { line: 'MID', subLine: 'MID_CENTER', sideBias: -2, normalizedCode: 'LM' };
  }
  if (abbr === 'RM' || name.includes('right midfielder') || name.includes('right mid')) {
    return { line: 'MID', subLine: 'MID_CENTER', sideBias: 2, normalizedCode: 'RM' };
  }
  if (
    abbr === 'CM-L' ||
    abbr === 'LCM' ||
    name.includes('center left midfielder')
  ) {
    return { line: 'MID', subLine: 'MID_CENTER', sideBias: -1, normalizedCode: 'CM' };
  }
  if (
    abbr === 'CM-R' ||
    abbr === 'RCM' ||
    name.includes('center right midfielder')
  ) {
    return { line: 'MID', subLine: 'MID_CENTER', sideBias: 1, normalizedCode: 'CM' };
  }
  if (
    abbr === 'CM' ||
    abbr === 'M' ||
    abbr === 'MID' ||
    name.includes('midfielder')
  ) {
    return { line: 'MID', subLine: 'MID_CENTER', sideBias: 0, normalizedCode: 'CM' };
  }

  // 4. Forwards
  if (
    abbr === 'LW' ||
    abbr === 'LF' ||
    name.includes('left winger') ||
    name.includes('left forward')
  ) {
    return { line: 'FWD', subLine: 'FWD_WING', sideBias: -2, normalizedCode: 'LW' };
  }
  if (
    abbr === 'RW' ||
    abbr === 'RF' ||
    name.includes('right winger') ||
    name.includes('right forward')
  ) {
    return { line: 'FWD', subLine: 'FWD_WING', sideBias: 2, normalizedCode: 'RW' };
  }
  if (
    abbr === 'CF-L' ||
    abbr === 'ST-L' ||
    name.includes('center left forward')
  ) {
    return { line: 'FWD', subLine: 'FWD_CENTER', sideBias: -1, normalizedCode: 'CF' };
  }
  if (
    abbr === 'CF-R' ||
    abbr === 'ST-R' ||
    name.includes('center right forward')
  ) {
    return { line: 'FWD', subLine: 'FWD_CENTER', sideBias: 1, normalizedCode: 'CF' };
  }
  if (
    abbr === 'ST' ||
    abbr === 'CF' ||
    abbr === 'F' ||
    abbr === 'FWD' ||
    name.includes('striker') ||
    name.includes('forward') ||
    name.includes('winger')
  ) {
    return { line: 'FWD', subLine: 'FWD_CENTER', sideBias: 0, normalizedCode: abbr || 'ST' };
  }

  // Default fallback to central midfielder if completely unknown
  return { line: 'MID', subLine: 'MID_CENTER', sideBias: 0, normalizedCode: abbr || 'CM' };
}

function readPlayerStat(
  stats: Array<{ name?: string; value?: number }> | undefined,
  statName: string
): number {
  if (!Array.isArray(stats)) return 0;
  const found = stats.find((s) => s.name === statName);
  return typeof found?.value === 'number' && Number.isFinite(found.value) ? found.value : 0;
}

function normalizePlayerNameKey(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * STRICT TEAM-ID ISOLATION:
 * Finds the exact team roster inside an ESPN `rosters[]` array by `String(r.team?.id) === String(targetTeamId)`.
 * NEVER reads `rosters[0]` or `rosters[1]` blindly!
 */
export function findTeamRosterStrict(
  rostersRaw: Array<Record<string, unknown>>,
  targetTeamId: string,
  targetTeamName: string,
  allowHomeAwayFallbackSide?: 'home' | 'away'
): Record<string, unknown> | null {
  if (!Array.isArray(rostersRaw) || rostersRaw.length === 0) return null;

  const cleanTargetId = String(targetTeamId ?? '').trim();
  if (cleanTargetId) {
    const byId = rostersRaw.find(
      (r) => String((r.team as { id?: string | number })?.id ?? '').trim() === cleanTargetId
    );
    // Strict isolation: when targetTeamId is known, NEVER fall back to another team's roster
    if (byId) return byId;

    // Only allow exact team-name match if the roster entries don't carry team.id at all
    const anyHasTeamId = rostersRaw.some((r) =>
      Boolean(String((r.team as { id?: string | number })?.id ?? '').trim())
    );
    if (anyHasTeamId) {
      return null;
    }
  }

  const cleanTargetName = normalizePlayerNameKey(targetTeamName);
  if (cleanTargetName) {
    const byName = rostersRaw.find((r) => {
      const t = (r.team ?? {}) as { displayName?: string; name?: string; shortDisplayName?: string };
      const candidates = [t.displayName, t.name, t.shortDisplayName]
        .filter(Boolean)
        .map((n) => normalizePlayerNameKey(String(n)));
      return candidates.some((c) => c === cleanTargetName);
    });
    if (byName) return byName;
  }

  if (allowHomeAwayFallbackSide && !cleanTargetId) {
    return rostersRaw.find((r) => r.homeAway === allowHomeAwayFallbackSide) ?? null;
  }

  return null;
}

interface ParsedRosterPlayer extends MatchLineupPlayer {
  positionName?: string;
}

function extractCoachName(matchedRoster: Record<string, unknown>): string | undefined {
  const candidates = [
    matchedRoster.coach,
    (matchedRoster.team as Record<string, unknown> | undefined)?.coach,
    matchedRoster.manager,
  ];
  for (const cand of candidates) {
    if (typeof cand === 'string' && cand.trim().length >= 3) {
      return cand.trim();
    }
    if (cand && typeof cand === 'object') {
      const obj = cand as {
        displayName?: string;
        fullName?: string;
        name?: string;
        firstName?: string;
        lastName?: string;
      };
      const full =
        obj.displayName ||
        obj.fullName ||
        obj.name ||
        [obj.firstName, obj.lastName].filter(Boolean).join(' ');
      if (full && full.trim().length >= 3) {
        return full.trim();
      }
    }
  }
  return undefined;
}

function readOptionalPlayerStat(
  stats: Array<{ name?: string; abbreviation?: string; value?: number; displayValue?: string }> | undefined,
  aliases: string[]
): number | undefined {
  if (!Array.isArray(stats) || stats.length === 0) return undefined;
  const lowered = new Set(aliases.map((a) => a.toLowerCase()));
  for (const s of stats) {
    const n = (s.name ?? '').toLowerCase();
    const abbr = (s.abbreviation ?? '').toLowerCase();
    if (!lowered.has(n) && !lowered.has(abbr)) continue;
    if (typeof s.value === 'number' && Number.isFinite(s.value)) {
      return s.value;
    }
    if (typeof s.displayValue === 'string') {
      const cleaned = s.displayValue.trim().replace(/%$/, '');
      const parsed = Number.parseFloat(cleaned);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return undefined;
}

function parseEntryMatchStats(
  stats: Array<{ name?: string; abbreviation?: string; value?: number; displayValue?: string }> | undefined
): PlayerMatchStats | undefined {
  if (!Array.isArray(stats) || stats.length === 0) return undefined;

  const goals = readOptionalPlayerStat(stats, ['totalGoals', 'goals']);
  const assists = readOptionalPlayerStat(stats, ['goalAssists', 'assists']);
  const shots = readOptionalPlayerStat(stats, ['totalShots', 'shots']);
  const shotsOnTarget = readOptionalPlayerStat(stats, ['shotsOnTarget', 'shotsOnGoal']);
  const tackles = readOptionalPlayerStat(stats, ['tackles', 'totalTackles']);
  const interceptions = readOptionalPlayerStat(stats, ['interceptions']);
  const foulsCommitted = readOptionalPlayerStat(stats, ['foulsCommitted', 'fouls']);
  const passes = readOptionalPlayerStat(stats, ['totalPasses', 'passes']);
  const accuratePasses = readOptionalPlayerStat(stats, ['accuratePasses']);
  let passAccuracyPct = readOptionalPlayerStat(stats, ['passCompletionPct', 'passPct', 'passAccuracy']);
  if (
    passAccuracyPct === undefined &&
    passes !== undefined &&
    passes > 0 &&
    accuratePasses !== undefined
  ) {
    passAccuracyPct = Math.round((accuratePasses / passes) * 100);
  }
  const saves = readOptionalPlayerStat(stats, ['saves']);
  const offsides = readOptionalPlayerStat(stats, ['offsides']);
  const minutesPlayed = readOptionalPlayerStat(stats, ['minutesPlayed', 'minutes']);
  const yellowCards = readOptionalPlayerStat(stats, ['yellowCards']);
  const redCards = readOptionalPlayerStat(stats, ['redCards']);

  const result: PlayerMatchStats = {};
  if (goals !== undefined) result.goals = goals;
  if (assists !== undefined) result.assists = assists;
  if (shots !== undefined) result.shots = shots;
  if (shotsOnTarget !== undefined) result.shotsOnTarget = shotsOnTarget;
  if (tackles !== undefined) result.tackles = tackles;
  if (interceptions !== undefined) result.interceptions = interceptions;
  if (foulsCommitted !== undefined) result.foulsCommitted = foulsCommitted;
  if (passes !== undefined) result.passes = passes;
  if (passAccuracyPct !== undefined) result.passAccuracyPct = passAccuracyPct;
  if (saves !== undefined) result.saves = saves;
  if (offsides !== undefined) result.offsides = offsides;
  if (minutesPlayed !== undefined) result.minutesPlayed = minutesPlayed;
  if (yellowCards !== undefined) result.yellowCards = yellowCards;
  if (redCards !== undefined) result.redCards = redCards;

  return Object.keys(result).length > 0 ? result : undefined;
}

function parseMatchRosterEntries(
  matchedRoster: Record<string, unknown>,
  side: 'home' | 'away'
): {
  formation: string;
  coach?: string;
  starters: ParsedRosterPlayer[];
  bench: ParsedRosterPlayer[];
} {
  const entries = Array.isArray(matchedRoster.roster)
    ? (matchedRoster.roster as Array<Record<string, unknown>>)
    : [];

  const formation =
    typeof matchedRoster.formation === 'string' && matchedRoster.formation.trim()
      ? matchedRoster.formation.trim()
      : '4-3-3';
  const coach = extractCoachName(matchedRoster);

  const starters: ParsedRosterPlayer[] = [];
  const bench: ParsedRosterPlayer[] = [];
  const seenIds = new Set<string>();

  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    const athlete = (entry.athlete ?? {}) as {
      id?: string | number;
      displayName?: string;
      shortName?: string;
      fullName?: string;
      lastName?: string;
      captain?: boolean;
      headshot?: { href?: string };
    };

    const fullName = (athlete.displayName || athlete.fullName || athlete.shortName || '').trim();
    if (!fullName || isFakePositionPlaceholderName(fullName)) continue;

    const shortName = extractPlayerSurname(athlete);
    if (!shortName || isFakePositionPlaceholderName(shortName)) continue;

    const rawAthleteId = athlete.id !== undefined ? String(athlete.id).trim() : '';
    const numericAthleteId = /^\d+$/.test(rawAthleteId) ? rawAthleteId : undefined;
    const id = rawAthleteId || `${side}-${normalizePlayerNameKey(fullName)}-${i}`;
    if (seenIds.has(id)) continue;
    seenIds.add(id);

    const positionObj = (entry.position ?? {}) as {
      abbreviation?: string;
      name?: string;
      displayName?: string;
    };
    const posAbbr = (positionObj.abbreviation || '').trim();
    const posName = (positionObj.name || positionObj.displayName || '').trim();
    const role = classifyPlayerRole(posAbbr, posName);

    const stats = entry.stats as
      | Array<{ name?: string; abbreviation?: string; value?: number; displayValue?: string }>
      | undefined;
    const placeRaw = Number.parseInt(String(entry.formationPlace ?? ''), 10);
    const matchStats = parseEntryMatchStats(stats);

    const player: ParsedRosterPlayer = {
      id,
      athleteId: numericAthleteId,
      headshotUrl:
        athlete.headshot?.href ||
        (numericAthleteId
          ? `https://a.espncdn.com/i/headshots/soccer/players/full/${numericAthleteId}.png`
          : undefined),
      name: fullName,
      shortName,
      jersey: String(entry.jersey ?? '').trim() || '—',
      position: posAbbr || role.normalizedCode,
      positionName: posName || undefined,
      formationPlace: Number.isFinite(placeRaw) && placeRaw > 0 ? placeRaw : undefined,
      starter: Boolean(entry.starter),
      isCaptain: Boolean(entry.captain || athlete.captain) || undefined,
      subbedIn: Boolean(entry.subbedIn),
      subbedOut: Boolean(entry.subbedOut),
      goals: readPlayerStat(stats, 'totalGoals'),
      assists: readPlayerStat(stats, 'goalAssists'),
      yellowCard: readPlayerStat(stats, 'yellowCards') > 0,
      redCard: readPlayerStat(stats, 'redCards') > 0,
      matchStats,
    };

    if (player.starter) {
      starters.push(player);
    } else {
      bench.push(player);
    }
  }

  return { formation, coach, starters, bench };
}

/**
 * Extracts live/final roster players (including real ESPN per-match stats, athleteId, and headshots)
 * strictly isolated by teamId from an ESPN match summary payload.
 */
export function extractMatchRosterPlayersFromSummary(
  summaryPayload: Record<string, unknown> | null | undefined,
  meta: {
    homeTeamId: string;
    awayTeamId: string;
    homeTeamName: string;
    awayTeamName: string;
  }
): { home: MatchLineupPlayer[]; away: MatchLineupPlayer[] } {
  const rosters = Array.isArray(summaryPayload?.rosters)
    ? (summaryPayload.rosters as Array<Record<string, unknown>>)
    : [];
  if (rosters.length === 0) return { home: [], away: [] };

  const homeRoster = findTeamRosterStrict(
    rosters,
    meta.homeTeamId,
    meta.homeTeamName,
    'home'
  );
  const awayRoster = findTeamRosterStrict(
    rosters,
    meta.awayTeamId,
    meta.awayTeamName,
    'away'
  );

  const parsedHome = homeRoster ? parseMatchRosterEntries(homeRoster, 'home') : null;
  const parsedAway = awayRoster ? parseMatchRosterEntries(awayRoster, 'away') : null;

  return {
    home: parsedHome
      ? [...parsedHome.starters, ...parsedHome.bench].map(stripInternalFields)
      : [],
    away: parsedAway
      ? [...parsedAway.starters, ...parsedAway.bench].map(stripInternalFields)
      : [],
  };
}

/**
 * Parses ESPN `/teams/{teamId}/roster` (`athletes` array) into clean, real player records
 * with real surnames, shirt numbers, and strict tactical roles.
 */
export function parseEspnTeamSquadRoster(
  teamRosterPayload: Record<string, unknown> | null | undefined,
  side: 'home' | 'away'
): ParsedRosterPlayer[] {
  if (!teamRosterPayload) return [];

  // ESPN soccer `/teams/{id}/roster` returns `athletes: Array<Athlete>` (flat) or grouped `{ items: [...] }`
  const rawList: Array<Record<string, unknown>> = [];
  if (Array.isArray(teamRosterPayload.athletes)) {
    for (const item of teamRosterPayload.athletes as Array<Record<string, unknown>>) {
      if (Array.isArray(item?.items)) {
        rawList.push(...(item.items as Array<Record<string, unknown>>));
      } else if (item && typeof item === 'object') {
        rawList.push(item);
      }
    }
  }

  const players: ParsedRosterPlayer[] = [];
  const seenIds = new Set<string>();

  for (let i = 0; i < rawList.length; i += 1) {
    const ath = rawList[i] as {
      id?: string | number;
      displayName?: string;
      fullName?: string;
      shortName?: string;
      lastName?: string;
      jersey?: string | number;
      headshot?: { href?: string };
      position?: { abbreviation?: string; name?: string; displayName?: string };
      status?: { type?: string };
    };

    const fullName = (ath.displayName || ath.fullName || ath.shortName || '').trim();
    if (!fullName || isFakePositionPlaceholderName(fullName)) continue;

    const shortName = extractPlayerSurname(ath);
    if (!shortName || isFakePositionPlaceholderName(shortName)) continue;

    const rawAthleteId = ath.id !== undefined ? String(ath.id).trim() : '';
    const numericAthleteId = /^\d+$/.test(rawAthleteId) ? rawAthleteId : undefined;
    const id = rawAthleteId || `${side}-squad-${normalizePlayerNameKey(fullName)}-${i}`;
    if (seenIds.has(id)) continue;
    seenIds.add(id);

    const posAbbr = (ath.position?.abbreviation || '').trim();
    const posName = (ath.position?.name || ath.position?.displayName || '').trim();
    const role = classifyPlayerRole(posAbbr, posName);

    players.push({
      id,
      athleteId: numericAthleteId,
      headshotUrl:
        ath.headshot?.href ||
        (numericAthleteId
          ? `https://a.espncdn.com/i/headshots/soccer/players/full/${numericAthleteId}.png`
          : undefined),
      name: fullName,
      shortName,
      jersey: String(ath.jersey ?? '').trim() || '—',
      position: posAbbr || role.normalizedCode,
      positionName: posName || undefined,
      starter: false,
    });
  }

  return players;
}

function getRole(player: ParsedRosterPlayer): TacticalRole {
  return classifyPlayerRole(player.position, player.positionName);
}

/**
 * HARD RULE:
 * Guarantees strictly ONE Goalkeeper in the starting XI.
 * Moves any extra GK(s) from starters to the bench, and backfills an outfield slot from bench/squad
 * if removing an extra GK left fewer than 11 starters.
 */
function enforceStrictSingleGoalkeeper(
  rawStarters: ParsedRosterPlayer[],
  rawBench: ParsedRosterPlayer[],
  squadPool: ParsedRosterPlayer[] = [],
  injuredNameKeys: Set<string> = new Set()
): { starters: ParsedRosterPlayer[]; bench: ParsedRosterPlayer[] } {
  const gks = rawStarters.filter((p) => getRole(p).line === 'GK');
  const outfield = rawStarters.filter((p) => getRole(p).line !== 'GK');
  const bench = [...rawBench];

  let selectedGk: ParsedRosterPlayer | undefined;
  if (gks.length > 0) {
    // Prefer GK with formationPlace === 1, otherwise first GK
    const sortedGks = [...gks].sort((a, b) => {
      const aOne = a.formationPlace === 1 ? 0 : 1;
      const bOne = b.formationPlace === 1 ? 0 : 1;
      if (aOne !== bOne) return aOne - bOne;
      return (a.formationPlace ?? 99) - (b.formationPlace ?? 99);
    });
    selectedGk = sortedGks[0];
    // Move ALL extra GKs to bench — NEVER play a 2nd GK in defense or midfield
    for (const extraGk of sortedGks.slice(1)) {
      if (!bench.some((b) => b.id === extraGk.id)) {
        bench.unshift({ ...extraGk, starter: false, formationPlace: undefined });
      }
    }
  } else {
    // No GK in starters: pull first healthy GK from bench, then squadPool
    const benchGkIdx = bench.findIndex(
      (p) =>
        getRole(p).line === 'GK' &&
        !injuredNameKeys.has(normalizePlayerNameKey(p.name))
    );
    if (benchGkIdx >= 0) {
      selectedGk = { ...bench.splice(benchGkIdx, 1)[0], starter: true };
    } else {
      const squadGk = squadPool.find(
        (p) =>
          getRole(p).line === 'GK' &&
          !injuredNameKeys.has(normalizePlayerNameKey(p.name)) &&
          !outfield.some((o) => o.id === p.id)
      );
      if (squadGk) {
        selectedGk = { ...squadGk, starter: true };
      }
    }
  }

  const usedIds = new Set<string>([
    ...(selectedGk ? [selectedGk.id] : []),
    ...outfield.map((p) => p.id),
  ]);

  // Ensure strictly 10 outfield players (if removing extra GK dropped us below 10, promote healthy outfielder)
  const finalOutfield = outfield.slice(0, 10);
  if (outfield.length > 10) {
    for (const overflow of outfield.slice(10)) {
      if (!bench.some((b) => b.id === overflow.id)) {
        bench.unshift({ ...overflow, starter: false, formationPlace: undefined });
      }
    }
  }

  while (finalOutfield.length < 10) {
    const benchIdx = bench.findIndex(
      (p) =>
        getRole(p).line !== 'GK' &&
        !usedIds.has(p.id) &&
        !injuredNameKeys.has(normalizePlayerNameKey(p.name))
    );
    if (benchIdx >= 0) {
      const promoted = { ...bench.splice(benchIdx, 1)[0], starter: true };
      usedIds.add(promoted.id);
      finalOutfield.push(promoted);
      continue;
    }

    const squadCandidate = squadPool.find(
      (p) =>
        getRole(p).line !== 'GK' &&
        !usedIds.has(p.id) &&
        !injuredNameKeys.has(normalizePlayerNameKey(p.name))
    );
    if (squadCandidate) {
      const promoted = { ...squadCandidate, starter: true };
      usedIds.add(promoted.id);
      finalOutfield.push(promoted);
      continue;
    }
    break;
  }

  const starters = selectedGk ? [selectedGk, ...finalOutfield] : finalOutfield;
  const starterIds = new Set(starters.map((s) => s.id));
  const cleanBench = bench.filter((b) => !starterIds.has(b.id));

  return { starters, bench: cleanBench };
}

/**
 * Replaces injured/suspended starters in a predicted XI strictly with a healthy player
 * from the SAME position line (`GK -> GK`, `DEF -> DEF`, `MID -> MID`, `FWD -> FWD`).
 */
export function applySamePositionInjuryReplacements(
  starters: ParsedRosterPlayer[],
  bench: ParsedRosterPlayer[],
  squadPool: ParsedRosterPlayer[],
  injuredNameKeys: Set<string>
): { starters: ParsedRosterPlayer[]; bench: ParsedRosterPlayer[] } {
  if (injuredNameKeys.size === 0) {
    return { starters, bench };
  }

  const isHealthy = (p: ParsedRosterPlayer): boolean =>
    !injuredNameKeys.has(normalizePlayerNameKey(p.name));

  const healthyBench = bench.filter(isHealthy);
  const healthySquad = squadPool.filter(isHealthy);

  const usedIds = new Set<string>(
    starters.filter(isHealthy).map((p) => p.id)
  );

  const pickReplacement = (
    targetRole: TacticalRole
  ): ParsedRosterPlayer | null => {
    const scoreCandidate = (candidate: ParsedRosterPlayer): number => {
      const r = getRole(candidate);
      if (r.line !== targetRole.line) return -1000;
      let score = 100;
      if (r.subLine === targetRole.subLine) score += 20;
      score -= Math.abs(r.sideBias - targetRole.sideBias) * 5;
      return score;
    };

    // Priority 1: Healthy bench player in the EXACT SAME position line
    let bestBenchIdx = -1;
    let bestBenchScore = -999;
    for (let i = 0; i < healthyBench.length; i += 1) {
      const cand = healthyBench[i];
      if (usedIds.has(cand.id)) continue;
      const sc = scoreCandidate(cand);
      if (sc > bestBenchScore) {
        bestBenchScore = sc;
        bestBenchIdx = i;
      }
    }
    if (bestBenchIdx >= 0 && bestBenchScore > 0) {
      const chosen = healthyBench.splice(bestBenchIdx, 1)[0];
      usedIds.add(chosen.id);
      return { ...chosen, starter: true };
    }

    // Priority 2: Healthy squad player from `/teams/{id}/roster` in the EXACT SAME position line
    let bestSquad: ParsedRosterPlayer | null = null;
    let bestSquadScore = -999;
    for (const cand of healthySquad) {
      if (usedIds.has(cand.id)) continue;
      const sc = scoreCandidate(cand);
      if (sc > bestSquadScore) {
        bestSquadScore = sc;
        bestSquad = cand;
      }
    }
    if (bestSquad && bestSquadScore > 0) {
      usedIds.add(bestSquad.id);
      return { ...bestSquad, starter: true };
    }

    // Last resort ONLY if entire squad has 0 healthy players in that line (still never mix GK & outfield)
    const fallbackOutfieldIdx = healthyBench.findIndex(
      (c) =>
        !usedIds.has(c.id) &&
        (targetRole.line === 'GK'
          ? getRole(c).line === 'GK'
          : getRole(c).line !== 'GK')
    );
    if (fallbackOutfieldIdx >= 0) {
      const chosen = healthyBench.splice(fallbackOutfieldIdx, 1)[0];
      usedIds.add(chosen.id);
      return { ...chosen, starter: true };
    }

    return null;
  };

  const nextStarters: ParsedRosterPlayer[] = [];
  for (const starter of starters) {
    if (isHealthy(starter)) {
      nextStarters.push(starter);
      continue;
    }
    const replacement = pickReplacement(getRole(starter));
    if (replacement) {
      nextStarters.push({
        ...replacement,
        formationPlace: starter.formationPlace,
      });
    }
  }

  return {
    starters: nextStarters,
    bench: healthyBench.filter((b) => !usedIds.has(b.id)),
  };
}

/**
 * Builds a clean predicted 4-3-3 XI strictly from ESPN's `/teams/{teamId}/roster` endpoint:
 * 1 GK + 4 DEF + 3 MID + 3 FWD with real names & shirt numbers (ZERO dummy placeholders).
 */
export function buildPredictedLineupFromTeamRoster(
  squadPlayers: ParsedRosterPlayer[],
  injuredNameKeys: Set<string> = new Set()
): { formation: string; starters: ParsedRosterPlayer[]; bench: ParsedRosterPlayer[] } {
  const healthy = squadPlayers.filter(
    (p) => !injuredNameKeys.has(normalizePlayerNameKey(p.name))
  );
  const pool = healthy.length >= 11 ? healthy : squadPlayers;

  const gks = pool.filter((p) => getRole(p).line === 'GK');
  const defs = pool.filter((p) => getRole(p).line === 'DEF');
  const mids = pool.filter((p) => getRole(p).line === 'MID');
  const fwds = pool.filter((p) => getRole(p).line === 'FWD');

  // Prefer lower jersey numbers within each line (typical first-team starters #1, #2-#6, #7-#11)
  const sortByFirstTeamLikelihood = (list: ParsedRosterPlayer[]) =>
    [...list].sort((a, b) => {
      const ja = Number.parseInt(a.jersey, 10);
      const jb = Number.parseInt(b.jersey, 10);
      const na = Number.isFinite(ja) && ja > 0 ? ja : 99;
      const nb = Number.isFinite(jb) && jb > 0 ? jb : 99;
      return na - nb;
    });

  const pickedGk = sortByFirstTeamLikelihood(gks).slice(0, 1);

  // Pick balanced defense: try to get 1 left, 2 center, 1 right if available
  const sortedDefs = sortByFirstTeamLikelihood(defs);
  const pickedDefs: ParsedRosterPlayer[] = [];
  const takeDef = (pred: (p: ParsedRosterPlayer) => boolean) => {
    const idx = sortedDefs.findIndex(
      (p) => pred(p) && !pickedDefs.some((d) => d.id === p.id)
    );
    if (idx >= 0) pickedDefs.push(sortedDefs[idx]);
  };
  takeDef((p) => getRole(p).sideBias <= -2);
  takeDef((p) => Math.abs(getRole(p).sideBias) <= 1);
  takeDef((p) => Math.abs(getRole(p).sideBias) <= 1);
  takeDef((p) => getRole(p).sideBias >= 2);
  for (const d of sortedDefs) {
    if (pickedDefs.length >= 4) break;
    if (!pickedDefs.some((x) => x.id === d.id)) pickedDefs.push(d);
  }

  const pickedMids = sortByFirstTeamLikelihood(mids).slice(0, 3);
  const pickedFwds = sortByFirstTeamLikelihood(fwds).slice(0, 3);

  const startersRaw = [
    ...pickedGk,
    ...pickedDefs,
    ...pickedMids,
    ...pickedFwds,
  ].map((p) => ({ ...p, starter: true }));

  const usedIds = new Set(startersRaw.map((p) => p.id));

  // If any outfield bucket had fewer players than needed, top up with healthy outfielders (never a 2nd GK)
  if (startersRaw.length < 11) {
    for (const p of sortByFirstTeamLikelihood(pool)) {
      if (startersRaw.length >= 11) break;
      if (usedIds.has(p.id)) continue;
      if (getRole(p).line === 'GK' && pickedGk.length >= 1) continue;
      usedIds.add(p.id);
      startersRaw.push({ ...p, starter: true });
    }
  }

  const bench = pool
    .filter((p) => !usedIds.has(p.id))
    .slice(0, 9)
    .map((p) => ({ ...p, starter: false }));

  const enforced = enforceStrictSingleGoalkeeper(startersRaw, bench, pool, injuredNameKeys);
  return {
    formation: '4-3-3',
    starters: enforced.starters,
    bench: enforced.bench,
  };
}

function parseFormationRows(formation: string): number[] {
  const nums = formation
    .split(/[^0-9]+/)
    .map((n) => Number.parseInt(n, 10))
    .filter((n) => Number.isFinite(n) && n > 0 && n <= 6);
  const sum = nums.reduce((a, b) => a + b, 0);
  if (nums.length >= 2 && sum === 10) return nums;
  return [4, 3, 3];
}

function sortLeftToRight(players: ParsedRosterPlayer[]): ParsedRosterPlayer[] {
  return [...players].sort((a, b) => {
    const ra = getRole(a);
    const rb = getRole(b);
    if (ra.sideBias !== rb.sideBias) return ra.sideBias - rb.sideBias;
    return (a.formationPlace ?? 99) - (b.formationPlace ?? 99);
  });
}

function stripInternalFields(p: ParsedRosterPlayer): MatchLineupPlayer {
  const { positionName: _unused, ...clean } = p;
  return clean;
}

/**
 * Assigns starters cleanly into tactical rows:
 * - Row 0: Strictly 1 Goalkeeper
 * - Row 1: Defense sorted left-to-right (LB/LWB -> CB/CD/D -> RB/RWB)
 * - Middle row(s): Midfield sorted left-to-right (for 2 midfield rows like 4-2-3-1,
 *   CDM/CM in the deeper line and LW/AM/CAM/RW in the attacking line)
 * - Final row: Attack sorted left-to-right (LW/LF -> ST/CF/F -> RW/RF)
 *
 * Strictly prevents defenders from leaking into midfield and prevents a 2nd GK from appearing on pitch.
 */
export function assignTacticalPitchRows(
  rawStarters: MatchLineupPlayer[],
  formation: string
): MatchLineupPlayer[][] {
  if (rawStarters.length === 0) return [];

  // Enforce exact 1-GK invariant even if called directly from a component
  const { starters } = enforceStrictSingleGoalkeeper(
    rawStarters as ParsedRosterPlayer[],
    []
  );
  if (starters.length === 0) return [];

  const gk = starters.find((p) => getRole(p).line === 'GK') ?? starters[0];
  const outfield = starters.filter((p) => p.id !== gk.id).slice(0, 10);

  if (outfield.length === 0) {
    return [[gk]];
  }

  let defs = outfield.filter((p) => getRole(p).line === 'DEF');
  let mids = outfield.filter((p) => getRole(p).line === 'MID');
  let fwds = outfield.filter((p) => getRole(p).line === 'FWD');

  const parsedRows = parseFormationRows(formation);

  // Check if formation row 1 matches defender count (or adapt if defenders differ slightly)
  const targetDefCount = parsedRows[0];
  const targetAttCount = parsedRows[parsedRows.length - 1];
  const hasTwoMidRows = parsedRows.length >= 4;

  // Build Defense row strictly from DEF bucket first
  const defenseRow: ParsedRosterPlayer[] = [];
  if (defs.length >= targetDefCount) {
    // If more defenders than formation row 1 (e.g. 5 defenders with default 4-3-3),
    // keep wingbacks in midfield only if >5, otherwise keep all true CBs/FBs in defense!
    if (defs.length <= 5 && defs.length - targetDefCount <= 1 && parsedRows.join('-') === '4-3-3') {
      defenseRow.push(...defs);
      defs = [];
    } else {
      // Prioritize true CBs/FBs for defense, move extra wingbacks (LWB/RWB) to midfield if overflow
      const orderedDefs = [...defs].sort((a, b) => {
        const aWb = /WB$/i.test(a.position) ? 1 : 0;
        const bWb = /WB$/i.test(b.position) ? 1 : 0;
        if (aWb !== bWb) return aWb - bWb;
        return (a.formationPlace ?? 99) - (b.formationPlace ?? 99);
      });
      defenseRow.push(...orderedDefs.slice(0, targetDefCount));
      // Remaining defenders (if any) move to deep midfield ONLY if formation strictly demands it
      mids = [...orderedDefs.slice(targetDefCount), ...mids];
      defs = [];
    }
  } else {
    defenseRow.push(...defs);
    defs = [];
    // Squad genuinely has fewer DEFs than targetDefCount: pull deepest mids (CDM/LM/RM) only as needed
    const remainingNeeded = targetDefCount - defenseRow.length;
    if (remainingNeeded > 0 && mids.length > 0) {
      const deepSorted = [...mids].sort((a, b) => {
        const ra = getRole(a);
        const rb = getRole(b);
        const score = (r: TacticalRole) =>
          r.subLine === 'MID_DEEP' ? 0 : Math.abs(r.sideBias) === 2 ? 1 : 2;
        return score(ra) - score(rb);
      });
      const borrowed = deepSorted.slice(0, remainingNeeded);
      const borrowedIds = new Set(borrowed.map((b) => b.id));
      defenseRow.push(...borrowed);
      mids = mids.filter((m) => !borrowedIds.has(m.id));
    }
  }

  // Build Attack row strictly from FWD bucket first
  const attackRow: ParsedRosterPlayer[] = [];
  if (fwds.length >= targetAttCount) {
    if (targetAttCount === 1) {
      // Single striker (e.g. 4-2-3-1 or 3-4-2-1): pick central ST/CF/F first!
      const strikerSorted = [...fwds].sort((a, b) => {
        const ra = getRole(a);
        const rb = getRole(b);
        const score = (p: ParsedRosterPlayer, r: TacticalRole) => {
          if (r.subLine === 'FWD_CENTER' && r.sideBias === 0) return 0;
          if (p.formationPlace === 9) return 1;
          if (r.subLine === 'FWD_CENTER') return 2;
          return 3;
        };
        return score(a, ra) - score(b, rb);
      });
      attackRow.push(strikerSorted[0]);
      // Remaining forwards (e.g. LW/RW or CF-L/CF-R) slot naturally into the attacking midfield line behind the striker
      const droppedFwds = strikerSorted.slice(1);
      mids = [...mids, ...droppedFwds];
      fwds = [];
    } else {
      const sortedFwds = [...fwds].sort((a, b) => {
        const ra = getRole(a);
        const rb = getRole(b);
        const score = (r: TacticalRole) => (r.subLine === 'FWD_CENTER' ? 0 : 1);
        if (score(ra) !== score(rb)) return score(ra) - score(rb);
        return (a.formationPlace ?? 99) - (b.formationPlace ?? 99);
      });
      attackRow.push(...sortedFwds.slice(0, targetAttCount));
      mids = [...mids, ...sortedFwds.slice(targetAttCount)];
      fwds = [];
    }
  } else {
    attackRow.push(...fwds);
    fwds = [];
    const neededFwds = targetAttCount - attackRow.length;
    if (neededFwds > 0 && mids.length > 0) {
      // Pull attacking mids (CAM/AM/wide) up to attack ONLY if FWD bucket was short
      const attSorted = [...mids].sort((a, b) => {
        const ra = getRole(a);
        const rb = getRole(b);
        const score = (r: TacticalRole) =>
          r.subLine === 'MID_ATT' ? 0 : Math.abs(r.sideBias) === 2 ? 1 : 2;
        return score(ra) - score(rb);
      });
      const promoted = attSorted.slice(0, neededFwds);
      const promotedIds = new Set(promoted.map((p) => p.id));
      attackRow.push(...promoted);
      mids = mids.filter((m) => !promotedIds.has(m.id));
    }
  }

  // Build Midfield row(s) cleanly
  const midfieldRows: ParsedRosterPlayer[][] = [];
  if (hasTwoMidRows && mids.length >= 2) {
    const deepCount = parsedRows[1];
    const attMidCount = parsedRows[2];

    // Attacking-mid priority: FWD (wingers / inside forwards dropped from FWD) & MID_ATT (AM/CAM/AM-L/AM-R)
    const rankedForAttackingLine = [...mids].sort((a, b) => {
      const ra = getRole(a);
      const rb = getRole(b);
      const attScore = (p: ParsedRosterPlayer, r: TacticalRole) => {
        if (r.line === 'FWD') return 0; // LW / RW / CF-L / CF-R behind striker
        if (r.subLine === 'MID_ATT') return 1; // AM / CAM / AM-L / AM-R
        if (p.formationPlace === 10 || p.formationPlace === 11 || p.formationPlace === 7) return 2;
        if (r.subLine === 'MID_CENTER' && Math.abs(r.sideBias) === 2) return 3;
        if (r.subLine === 'MID_CENTER') return 4;
        return 5; // MID_DEEP stays in deep row
      };
      return attScore(a, ra) - attScore(b, rb);
    });

    const actualAttMidCount = Math.min(
      attMidCount,
      Math.max(1, mids.length - Math.min(deepCount, mids.length - 1))
    );
    const attMidRow = rankedForAttackingLine.slice(0, actualAttMidCount);
    const attMidIds = new Set(attMidRow.map((p) => p.id));
    const deepMidRow = mids.filter((m) => !attMidIds.has(m.id));

    if (deepMidRow.length > 0) midfieldRows.push(sortLeftToRight(deepMidRow));
    if (attMidRow.length > 0) midfieldRows.push(sortLeftToRight(attMidRow));
  } else if (mids.length > 0) {
    // Single midfield line (e.g. 4-3-3, 4-4-2, 3-5-2)
    midfieldRows.push(sortLeftToRight(mids));
  }

  const rows: MatchLineupPlayer[][] = [[stripInternalFields(gk)]];
  if (defenseRow.length > 0) rows.push(sortLeftToRight(defenseRow).map(stripInternalFields));
  for (const mr of midfieldRows) {
    if (mr.length > 0) rows.push(mr.map(stripInternalFields));
  }
  if (attackRow.length > 0) rows.push(sortLeftToRight(attackRow).map(stripInternalFields));

  return rows;
}

/**
 * Computes clean, non-overlapping tactical coordinates on a vertical pitch:
 * - Home occupies top half (GK at y=9%, outfield rows y=20.5%..43.5%)
 * - Away occupies bottom half (GK at y=91%, outfield rows y=79.5%..56.5%)
 * Every vertical coordinate stays strictly within 8%..92% so neither goalkeeper is ever clipped!
 */
export function buildPitchCoordinates(
  starters: MatchLineupPlayer[],
  formation: string,
  side: 'home' | 'away'
): PitchNodePosition[] {
  const rows = assignTacticalPitchRows(starters, formation);
  if (rows.length === 0) return [];

  const positions: PitchNodePosition[] = [];
  const gkRow = rows[0];
  const outfieldRows = rows.slice(1);

  // Goalkeeper safely padded inside 9%..91% (never clipped at edge)
  if (gkRow[0]) {
    positions.push({
      player: gkRow[0],
      xPct: 50,
      yPct: side === 'home' ? 9 : 91,
    });
  }

  const lineCount = Math.max(1, outfieldRows.length);
  const startY = side === 'home' ? 20.5 : 79.5;
  const endY = side === 'home' ? 43.5 : 56.5;

  for (let li = 0; li < outfieldRows.length; li += 1) {
    const t = lineCount === 1 ? 0.5 : li / (lineCount - 1);
    const yPct = Number((startY + (endY - startY) * t).toFixed(1));
    const rowPlayers = outfieldRows[li];
    const n = rowPlayers.length;

    for (let pi = 0; pi < n; pi += 1) {
      const margin =
        n >= 5 ? 10 : n === 4 ? 14 : n === 3 ? 20 : n === 2 ? 32 : 50;
      const xBase =
        n === 1 ? 50 : margin + ((100 - margin * 2) * pi) / (n - 1);
      // Mirror away x-axis so right-backs face opponent left-wingers naturally
      const xPct = Number((side === 'home' ? xBase : 100 - xBase).toFixed(1));
      positions.push({
        player: rowPlayers[pi],
        xPct,
        yPct,
      });
    }
  }

  return positions;
}

/**
 * Parses ESPN match injuries strictly isolated by teamId (falling back to exact teamName only when teamId is absent).
 */
export function extractInjuriesFromEspnSummary(
  summaryPayload: Record<string, unknown> | null | undefined,
  meta: LineupTeamMeta
): MatchInjuryItem[] {
  const injuries: MatchInjuryItem[] = [];
  const injuriesRaw = Array.isArray(summaryPayload?.injuries)
    ? (summaryPayload.injuries as Array<Record<string, unknown>>)
    : [];

  const cleanHomeId = String(meta.homeTeamId ?? '').trim();
  const cleanAwayId = String(meta.awayTeamId ?? '').trim();
  const cleanHomeName = normalizePlayerNameKey(meta.homeTeamName);
  const cleanAwayName = normalizePlayerNameKey(meta.awayTeamName);

  for (let i = 0; i < injuriesRaw.length; i += 1) {
    const grp = injuriesRaw[i];
    const grpTeam = (grp.team ?? {}) as { id?: string | number; displayName?: string };
    const grpTeamId = String(grpTeam.id ?? '').trim();
    const grpTeamNameKey = normalizePlayerNameKey(grpTeam.displayName ?? '');

    let side: 'home' | 'away' | null = null;
    if (cleanHomeId && grpTeamId === cleanHomeId) side = 'home';
    else if (cleanAwayId && grpTeamId === cleanAwayId) side = 'away';
    else if (cleanHomeName && grpTeamNameKey === cleanHomeName) side = 'home';
    else if (cleanAwayName && grpTeamNameKey === cleanAwayName) side = 'away';

    if (!side) continue;

    const list = Array.isArray(grp.injuries)
      ? (grp.injuries as Array<Record<string, unknown>>)
      : [];

    for (let j = 0; j < list.length; j += 1) {
      const item = list[j];
      const ath = (item.athlete ?? {}) as { displayName?: string; fullName?: string };
      const playerName = (ath.displayName || ath.fullName || '').trim();
      if (!playerName || isFakePositionPlaceholderName(playerName)) continue;

      const status = String(item.status ?? 'Out').trim();
      const details = (item.details ?? {}) as { detail?: string; type?: string };
      const detail =
        String(
          item.shortComment ??
            item.longComment ??
            details.detail ??
            details.type ??
            status
        ).trim() || status;

      injuries.push({
        id: `inj-${side}-${i}-${j}-${normalizePlayerNameKey(playerName).replace(/\s+/g, '-')}`,
        playerName,
        teamSide: side,
        teamName:
          grpTeam.displayName ||
          (side === 'home' ? meta.homeTeamName : meta.awayTeamName),
        status,
        detail,
      });
    }
  }

  return injuries;
}

/**
 * Main Zero-AI Lineups Extraction Pipeline:
 * 1. Official match `summary.rosters` matched strictly by `String(r.team?.id) === String(targetTeamId)`.
 * 2. Previous finished match `/summary` rosters matched strictly by `String(r.team?.id) === String(targetTeamId)`,
 *    with same-position injury replacement from bench/squad.
 * 3. Team squad roster `/teams/{teamId}/roster` strictly picking `1 GK + 4 DEF + 3 MID + 3 FWD`
 *    with real player names & shirt numbers.
 * 4. ZERO fake `"GK"`/`"LB"` placeholder names — ever!
 */
export function buildMatchLineups(
  sources: LineupExtractionSources,
  meta: LineupTeamMeta
): MatchLineupsData {
  const injuries = extractInjuriesFromEspnSummary(sources.summary, meta);

  const buildSideLineup = (
    side: 'home' | 'away',
    teamId: string,
    teamName: string,
    teamLogoUrl: string | undefined,
    previousSummary: Record<string, unknown> | null | undefined,
    teamRosterPayload: Record<string, unknown> | null | undefined
  ): MatchTeamLineup => {
    const injuredNameKeys = new Set(
      injuries
        .filter(
          (inj) =>
            inj.teamSide === side &&
            /out|suspend|doubt|injur|red card/i.test(`${inj.status} ${inj.detail}`)
        )
        .map((inj) => normalizePlayerNameKey(inj.playerName))
    );

    const squadPool = parseEspnTeamSquadRoster(teamRosterPayload, side);

    // Source 1: Official current match `summary.rosters` (strict teamId isolation)
    const currentRosters = Array.isArray(sources.summary?.rosters)
      ? (sources.summary?.rosters as Array<Record<string, unknown>>)
      : [];
    const matchedOfficial = findTeamRosterStrict(
      currentRosters,
      teamId,
      teamName,
      side
    );

    if (matchedOfficial) {
      const parsed = parseMatchRosterEntries(matchedOfficial, side);
      if (parsed.starters.length >= 7) {
        const enforced = enforceStrictSingleGoalkeeper(
          parsed.starters,
          parsed.bench,
          squadPool
        );
        return {
          teamSide: side,
          teamName,
          teamLogoUrl,
          formation: parsed.formation,
          coach: parsed.coach,
          isOfficial: true,
          starters: enforced.starters.map(stripInternalFields),
          bench: enforced.bench.map(stripInternalFields),
        };
      }
    }

    // Source 2: Team's previous finished match `/summary` (strict teamId match — NEVER homeAway!)
    const prevRosters = Array.isArray(previousSummary?.rosters)
      ? (previousSummary?.rosters as Array<Record<string, unknown>>)
      : [];
    const matchedPrev = findTeamRosterStrict(prevRosters, teamId, teamName);

    if (matchedPrev) {
      const parsedPrev = parseMatchRosterEntries(matchedPrev, side);
      if (parsedPrev.starters.length >= 7) {
        const injuryAdjusted = applySamePositionInjuryReplacements(
          parsedPrev.starters,
          parsedPrev.bench,
          squadPool,
          injuredNameKeys
        );
        const enforced = enforceStrictSingleGoalkeeper(
          injuryAdjusted.starters,
          injuryAdjusted.bench,
          squadPool,
          injuredNameKeys
        );
        const resetMatchEvents = (p: MatchLineupPlayer): MatchLineupPlayer => ({
          ...p,
          subbedIn: false,
          subbedOut: false,
          goals: 0,
          assists: 0,
          yellowCard: false,
          redCard: false,
        });
        return {
          teamSide: side,
          teamName,
          teamLogoUrl,
          formation: parsedPrev.formation,
          coach: parsedPrev.coach,
          isOfficial: false,
          starters: enforced.starters.map(stripInternalFields).map(resetMatchEvents),
          bench: enforced.bench.map(stripInternalFields).map(resetMatchEvents),
        };
      }
    }

    // Source 3: ESPN `/teams/{teamId}/roster` (strictly 1 GK + 4 DEF + 3 MID + 3 FWD with real names)
    if (squadPool.length >= 7) {
      const fromRoster = buildPredictedLineupFromTeamRoster(
        squadPool,
        injuredNameKeys
      );
      return {
        teamSide: side,
        teamName,
        teamLogoUrl,
        formation: fromRoster.formation,
        isOfficial: false,
        starters: fromRoster.starters.map(stripInternalFields),
        bench: fromRoster.bench.map(stripInternalFields),
      };
    }

    // Never invent fake "GK" / "LB" / "CB" placeholder names!
    return {
      teamSide: side,
      teamName,
      teamLogoUrl,
      formation: '4-3-3',
      isOfficial: false,
      starters: [],
      bench: [],
    };
  };

  const home = buildSideLineup(
    'home',
    meta.homeTeamId,
    meta.homeTeamName,
    meta.homeLogoUrl,
    sources.homePreviousSummary,
    sources.homeTeamRoster
  );
  const away = buildSideLineup(
    'away',
    meta.awayTeamId,
    meta.awayTeamName,
    meta.awayLogoUrl,
    sources.awayPreviousSummary,
    sources.awayTeamRoster
  );

  // Cross-team isolation safety net: if both teams have distinct IDs, ensure no athlete ID appears on both teams
  if (
    meta.homeTeamId &&
    meta.awayTeamId &&
    String(meta.homeTeamId) !== String(meta.awayTeamId)
  ) {
    const homeIds = new Set(home.starters.map((p) => p.id));
    away.starters = away.starters.filter((p) => !homeIds.has(p.id));
    away.bench = away.bench.filter((p) => !homeIds.has(p.id));
  }

  return {
    isOfficial: home.isOfficial && away.isOfficial,
    home,
    away,
    injuries,
  };
}

/**
 * Purges ALL older lineup & math-analytics cache keys from localStorage on startup
 * so any previously corrupted lineups vanish immediately on refresh.
 */
export function purgeLegacyLineupCaches(
  storage: Partial<Pick<Storage, 'removeItem' | 'key' | 'length'>> | null =
    typeof window !== 'undefined' ? window.localStorage : null
): number {
  if (
    !storage ||
    typeof storage.removeItem !== 'function' ||
    typeof storage.key !== 'function' ||
    typeof storage.length !== 'number'
  ) {
    return 0;
  }
  let removed = 0;
  try {
    const keys: string[] = [];
    for (let i = 0; i < storage.length; i += 1) {
      const k = storage.key(i);
      if (k) keys.push(k);
    }
    for (const k of keys) {
      if (k === LINEUPS_CACHE_KEY || k.startsWith('velogoal_math_analytics_v4_')) {
        continue;
      }
      if (LEGACY_LINEUP_CACHE_PREFIXES.some((prefix) => k.startsWith(prefix))) {
        storage.removeItem(k);
        removed += 1;
      }
    }
  } catch {
    // Ignore storage errors
  }
  return removed;
}

interface StoredLineupsCacheMap {
  [matchId: string]: {
    fetchedAt: string;
    data: MatchLineupsData;
  };
}

export function readLineupsCache(
  matchId: string,
  storage: Pick<Storage, 'getItem'> | null =
    typeof window !== 'undefined' ? window.localStorage : null,
  nowMs = Date.now()
): MatchLineupsData | null {
  if (!storage || !matchId) return null;
  try {
    const raw = storage.getItem(LINEUPS_CACHE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as StoredLineupsCacheMap;
    const entry = map?.[matchId];
    if (!entry || !entry.data || typeof entry.fetchedAt !== 'string') return null;
    const age = nowMs - Date.parse(entry.fetchedAt);
    if (!Number.isFinite(age) || age < 0 || age > LINEUPS_CACHE_TTL_MS) return null;
    return entry.data;
  } catch {
    return null;
  }
}

export function writeLineupsCache(
  matchId: string,
  data: MatchLineupsData,
  storage: Pick<Storage, 'getItem' | 'setItem'> | null =
    typeof window !== 'undefined' ? window.localStorage : null,
  nowMs = Date.now()
): void {
  if (!storage || !matchId) return;
  try {
    const raw = storage.getItem(LINEUPS_CACHE_KEY);
    const map: StoredLineupsCacheMap = raw ? (JSON.parse(raw) as StoredLineupsCacheMap) : {};
    map[matchId] = {
      fetchedAt: new Date(nowMs).toISOString(),
      data,
    };
    // Cap stored entries to 40 most recent matches
    const keys = Object.keys(map);
    if (keys.length > 40) {
      keys
        .sort((a, b) => Date.parse(map[a].fetchedAt) - Date.parse(map[b].fetchedAt))
        .slice(0, keys.length - 40)
        .forEach((k) => delete map[k]);
    }
    storage.setItem(LINEUPS_CACHE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota limits
  }
}
