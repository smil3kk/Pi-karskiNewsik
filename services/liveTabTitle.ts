import type { Club, Language, LeagueId, MatchPick } from '../src/types/portal';
import { getBrandDocumentTitle, getBrandName } from '../config/brand';
import { isMarqueeMatch } from '../src/utils/matchSchedule';

/** Refresh cadence for updating the live score in `document.title` (30 seconds). */
export const LIVE_TAB_TITLE_INTERVAL_MS = 30_000;

const LEAGUE_PRESTIGE_RANK: Partial<Record<LeagueId, number>> = {
  ucl: 100,
  'premier-league': 90,
  'la-liga': 86,
  bundesliga: 82,
  'serie-a': 80,
  'ligue-1': 72,
  'europa-league': 70,
  ekstraklasa: 68,
  'conference-league': 62,
  eredivisie: 56,
  'liga-portugal': 54,
};

const KNOWN_TEAM_CODES: Record<string, string> = {
  'bayern munich': 'BAY',
  'fc bayern munich': 'BAY',
  'fc bayern munchen': 'BAY',
  'bayern munchen': 'BAY',
  'bayern monachium': 'BAY',
  'fc bayern monachium': 'BAY',
  'borussia dortmund': 'BVB',
  'real madrid': 'RMA',
  'fc barcelona': 'BAR',
  barcelona: 'BAR',
  'atletico madrid': 'ATM',
  arsenal: 'ARS',
  liverpool: 'LIV',
  'manchester city': 'MCI',
  'manchester united': 'MUN',
  chelsea: 'CHE',
  'tottenham hotspur': 'TOT',
  tottenham: 'TOT',
  'paris saint germain': 'PSG',
  'paris saint-germain': 'PSG',
  'inter milan': 'INT',
  internazionale: 'INT',
  'ac milan': 'MIL',
  juventus: 'JUV',
  napoli: 'NAP',
  atalanta: 'ATA',
  roma: 'ROM',
  'as roma': 'ROM',
  'bayer leverkusen': 'B04',
  'rb leipzig': 'RBL',
  'lech poznan': 'LPO',
  'legia warszawa': 'LEG',
  'legia warsaw': 'LEG',
  'rakow czestochowa': 'RAK',
  'jagiellonia bialystok': 'JAG',
};

const NOISE_PREFIXES = new Set([
  'fc',
  'cf',
  'sc',
  'ac',
  'as',
  'ss',
  'sv',
  'fk',
  'nk',
  'cd',
  'ud',
  'rc',
  'rcd',
  'sd',
  'ca',
  'ogc',
  'osc',
  'tsv',
  'vfb',
  'vfl',
  'fsv',
  'tsg',
  '1.',
  'ks',
  'mks',
  'gks',
]);

function normalizeClubToken(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/gi, 'l')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Formats a compact 3-letter broadcast scoreboard code (e.g. BAY, BVB, RMA, ARS)
 * for crisp readability inside a browser tab title.
 */
export function formatTeamTabCode(
  clubId: string,
  clubName?: string,
  clubsById?: Record<string, Club>
): string {
  const catalogClub = clubsById?.[clubId];
  const rawName = (catalogClub?.name || clubName || clubId.replace(/[-_]+/g, ' ')).trim();
  const normalized = normalizeClubToken(rawName);

  // Prefer unambiguous international broadcast codes (e.g. BAY vs BAR instead of duplicate FCB)
  if (KNOWN_TEAM_CODES[normalized]) {
    return KNOWN_TEAM_CODES[normalized];
  }

  if (catalogClub?.shortName) {
    return catalogClub.shortName.trim().toUpperCase().slice(0, 3);
  }

  // Strip common prefixes (FC, AC, VfB, 1., etc.) to derive clean 3-letter code
  const words = normalized
    .split(/\s+/)
    .filter((w) => w.length > 0 && !NOISE_PREFIXES.has(w));
  const target = words.length > 0 ? words : normalized.split(/\s+/).filter(Boolean);

  if (target.length === 0) return 'TBD';
  if (target.length === 1) {
    return target[0].replace(/[^a-z0-9]/g, '').slice(0, 3).toUpperCase().padEnd(3, 'X').slice(0, 3);
  }
  const primaryWord =
    target[0] === 'real' || target[0] === 'sporting' || target[0] === 'borussia' || target[0] === 'atletico'
      ? target[1]
      : target[0];
  const cleaned = primaryWord.replace(/[^a-z0-9]/g, '');
  if (cleaned.length >= 3) {
    return cleaned.slice(0, 3).toUpperCase();
  }
  return target
    .map((w) => w[0] ?? '')
    .join('')
    .slice(0, 3)
    .toUpperCase();
}

/**
 * Extracts and normalizes a compact live score string `"2:1"` from ESPN `homeScore`/`awayScore`
 * (falling back cleanly to `"0:0"` at kickoff if scores are not yet reported).
 */
export function formatMatchLiveScore(homeScore?: string, awayScore?: string): string {
  const h = (homeScore ?? '').trim();
  const a = (awayScore ?? '').trim();
  if (/^\d+$/.test(h) && /^\d+$/.test(a)) {
    return `${h}:${a}`;
  }
  const combined = `${h}:${a}`;
  const match = combined.match(/(\d+)\s*[-:]\s*(\d+)/);
  if (match) {
    return `${match[1]}:${match[2]}`;
  }
  return '0:0';
}

function countFollowedClubMatches(
  pick: MatchPick,
  followedClubIds: string[],
  clubsById?: Record<string, Club>
): number {
  if (!followedClubIds || followedClubIds.length === 0) return 0;

  const followedSet = new Set(followedClubIds);
  const followedTokens = followedClubIds
    .map((id) => clubsById?.[id])
    .filter((c): c is Club => Boolean(c))
    .flatMap((c) => [normalizeClubToken(c.name), normalizeClubToken(c.shortName)]);

  const matchesSide = (clubId: string, teamName?: string): boolean => {
    if (followedSet.has(clubId)) return true;
    const norm = normalizeClubToken(teamName || '');
    if (!norm) return false;
    return followedTokens.some(
      (tok) => tok.length >= 3 && (norm === tok || norm.includes(tok) || tok.includes(norm))
    );
  };

  let count = 0;
  if (matchesSide(pick.homeClubId, pick.homeTeamName)) count += 1;
  if (matchesSide(pick.awayClubId, pick.awayTeamName)) count += 1;
  return count;
}

/**
 * Picks the single highest-priority currently live (`matchState === 'in'`) match
 * to display inside the browser tab title:
 *  1. Matches involving the user's followed clubs from "Moje Kluby" (2 followed > 1 followed)
 *  2. Marquee / big matches (Champions League & top-5 giants)
 *  3. Highest competition prestige, then earliest kickoff
 * Returns `null` when no match is live.
 */
export function selectPriorityLiveMatch(
  picks: MatchPick[],
  followedClubIds: string[],
  clubsById?: Record<string, Club>
): MatchPick | null {
  const liveMatches = picks.filter((p) => p.matchState === 'in');
  if (liveMatches.length === 0) return null;

  const scored = liveMatches.map((pick) => {
    const followedCount = countFollowedClubMatches(pick, followedClubIds, clubsById);
    const homeName = pick.homeTeamName || clubsById?.[pick.homeClubId]?.name || pick.homeClubId;
    const awayName = pick.awayTeamName || clubsById?.[pick.awayClubId]?.name || pick.awayClubId;
    const marqueeBonus =
      pick.isMarquee || isMarqueeMatch(homeName, awayName, pick.leagueId) ? 500 : 0;
    const prestige = LEAGUE_PRESTIGE_RANK[pick.leagueId] ?? 30;
    const priorityScore = followedCount * 2000 + marqueeBonus + prestige;
    const kickoffMs = pick.kickoffIso ? Date.parse(pick.kickoffIso) : Number.MAX_SAFE_INTEGER;
    return {
      pick,
      priorityScore,
      kickoffMs: Number.isNaN(kickoffMs) ? Number.MAX_SAFE_INTEGER : kickoffMs,
    };
  });

  scored.sort((a, b) => {
    if (b.priorityScore !== a.priorityScore) {
      return b.priorityScore - a.priorityScore;
    }
    return a.kickoffMs - b.kickoffMs;
  });

  return scored[0]?.pick ?? null;
}

/**
 * Builds the live browser tab `document.title`:
 * - Live match active: `🔴 BAY 2:1 BVB • Piłkarski Newsik` (or EN brand name)
 * - No live match: cleanly restores default brand title from `/config/brand.ts`
 */
export function buildLiveTabTitle(
  picks: MatchPick[],
  followedClubIds: string[],
  lang: Language,
  clubsById?: Record<string, Club>
): { title: string; liveMatch: MatchPick | null } {
  const liveMatch = selectPriorityLiveMatch(picks, followedClubIds, clubsById);
  if (!liveMatch) {
    return {
      title: getBrandDocumentTitle(lang),
      liveMatch: null,
    };
  }

  const homeCode = formatTeamTabCode(
    liveMatch.homeClubId,
    liveMatch.homeTeamName,
    clubsById
  );
  const awayCode = formatTeamTabCode(
    liveMatch.awayClubId,
    liveMatch.awayTeamName,
    clubsById
  );
  const score = formatMatchLiveScore(liveMatch.homeScore, liveMatch.awayScore);
  const brand = getBrandName(lang);

  return {
    title: `🔴 ${homeCode} ${score} ${awayCode} • ${brand}`,
    liveMatch,
  };
}
