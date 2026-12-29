/**
 * Pure puzzle generator, solvability verifier, rarity calculator, and share
 * formatter for VeloGoal "Siatka Piłkarska (3×3)".
 */

import {
  GAME_CLUBS,
  GAME_TROPHY_LABELS,
  GAMES_PLAYERS,
  type GamePlayer,
  type GameTrophyId,
} from '../../data/gamesPlayers';
import { seededRandom, seededShuffle } from '../../utils/gamesEngine';

export type GridCriterionType = 'club' | 'nationality' | 'trophy';

export interface GridCriterion {
  id: string;
  type: GridCriterionType;
  value: string;
  labelPl: string;
  labelEn: string;
  shortLabel: string;
  badge: string;
}

export interface FutbolGridBoard {
  seed: string;
  rows: [GridCriterion, GridCriterion, GridCriterion];
  cols: [GridCriterion, GridCriterion, GridCriterion];
  /** 9-element array (row-major: idx = r * 3 + c) of all valid players for each cell */
  cellCandidates: GamePlayer[][];
}

export interface FilledGridCell {
  playerId: string;
  playerName: string;
  displaySurname: string;
  flag: string;
  rarityPct: number;
}

const SHORT_CLUB_NAMES: Record<string, string> = {
  real_madrid: 'Real Madryt',
  barcelona: 'Barcelona',
  atletico: 'Atlético',
  man_city: 'Man City',
  liverpool: 'Liverpool',
  arsenal: 'Arsenal',
  chelsea: 'Chelsea',
  man_utd: 'Man Utd',
  tottenham: 'Tottenham',
  bayern: 'Bayern',
  dortmund: 'Dortmund',
  leverkusen: 'Leverkusen',
  juventus: 'Juventus',
  ac_milan: 'AC Milan',
  inter: 'Inter',
  napoli: 'Napoli',
  roma: 'AS Roma',
  psg: 'PSG',
  monaco: 'AS Monaco',
  ajax: 'Ajax',
  benfica: 'Benfica',
  porto: 'FC Porto',
  sevilla: 'Sevilla',
  valencia: 'Valencia',
  lech: 'Lech Poznań',
  legia: 'Legia',
};

const TROPHY_SHORT_LABELS: Record<GameTrophyId, { pl: string; en: string; short: string }> = {
  ucl: { pl: 'Liga Mistrzów', en: 'Champions League', short: 'Liga Mistrzów' },
  world_cup: { pl: 'Mistrz Świata', en: 'World Cup', short: 'Mistrz Świata' },
  euro: { pl: 'Mistrz Europy', en: 'UEFA Euro', short: 'Mistrz Europy' },
  copa_america: { pl: 'Copa América', en: 'Copa América', short: 'Copa América' },
  ballon_dor: { pl: 'Złota Piłka', en: "Ballon d'Or", short: 'Złota Piłka' },
  premier_league: { pl: 'Premier League', en: 'Premier League', short: 'Premier League' },
  la_liga: { pl: 'La Liga', en: 'La Liga', short: 'La Liga' },
  bundesliga: { pl: 'Bundesliga', en: 'Bundesliga', short: 'Bundesliga' },
  serie_a: { pl: 'Serie A', en: 'Serie A', short: 'Serie A' },
};

const TROPHY_BADGE_OVERRIDES: Partial<Record<GameTrophyId, string>> = {
  ucl: '🏆',
  world_cup: '🏆',
  euro: '🏆',
  copa_america: '🏆',
  ballon_dor: '✨',
};

/**
 * Checks whether a footballer satisfies a single grid criterion.
 */
export function playerMatchesCriterion(
  player: GamePlayer,
  criterion: GridCriterion
): boolean {
  if (criterion.type === 'club') {
    return player.clubs.includes(criterion.value);
  }
  if (criterion.type === 'nationality') {
    return player.nationality.code === criterion.value;
  }
  return player.trophies.includes(criterion.value as GameTrophyId);
}

/**
 * Returns all verified men's footballers satisfying both row and column criteria.
 */
export function getMatchingPlayersForCell(
  row: GridCriterion,
  col: GridCriterion,
  players: readonly GamePlayer[] = GAMES_PLAYERS
): GamePlayer[] {
  return players.filter(
    (p) => playerMatchesCriterion(p, row) && playerMatchesCriterion(p, col)
  );
}

/**
 * Builds the curated pool of high-connectivity criteria (Clubs, Nationalities, Major Trophies).
 */
function buildCriteriaPool(players: readonly GamePlayer[] = GAMES_PLAYERS): GridCriterion[] {
  const clubCounts = new Map<string, number>();
  const natCounts = new Map<string, { count: number; meta: GamePlayer['nationality'] }>();
  const trophyCounts = new Map<GameTrophyId, number>();

  for (const p of players) {
    const uniqueClubs = new Set(p.clubs);
    for (const clubId of uniqueClubs) {
      clubCounts.set(clubId, (clubCounts.get(clubId) ?? 0) + 1);
    }
    const prevNat = natCounts.get(p.nationality.code);
    natCounts.set(p.nationality.code, {
      count: (prevNat?.count ?? 0) + 1,
      meta: p.nationality,
    });
    for (const trophy of p.trophies) {
      trophyCounts.set(trophy, (trophyCounts.get(trophy) ?? 0) + 1);
    }
  }

  const pool: GridCriterion[] = [];

  // Major clubs with strong overlap (>= 8 players in DB)
  for (const [clubId, count] of clubCounts.entries()) {
    if (count < 8) continue;
    const meta = GAME_CLUBS[clubId];
    if (!meta) continue;
    const shortName = SHORT_CLUB_NAMES[clubId] ?? meta.name;
    pool.push({
      id: `club:${clubId}`,
      type: 'club',
      value: clubId,
      labelPl: shortName,
      labelEn: shortName,
      shortLabel: meta.shortName,
      badge: meta.flag,
    });
  }

  // Top nationalities with >= 8 players in DB
  for (const [code, entry] of natCounts.entries()) {
    if (entry.count < 8) continue;
    pool.push({
      id: `nat:${code}`,
      type: 'nationality',
      value: code,
      labelPl: entry.meta.namePl,
      labelEn: entry.meta.nameEn,
      shortLabel: code,
      badge: entry.meta.flag,
    });
  }

  // Major trophies with >= 10 winners in DB
  for (const [trophyId, count] of trophyCounts.entries()) {
    if (count < 10) continue;
    const meta = GAME_TROPHY_LABELS[trophyId];
    const labels = TROPHY_SHORT_LABELS[trophyId];
    pool.push({
      id: `trophy:${trophyId}`,
      type: 'trophy',
      value: trophyId,
      labelPl: labels.pl,
      labelEn: labels.en,
      shortLabel: labels.short,
      badge: TROPHY_BADGE_OVERRIDES[trophyId] ?? meta.emoji,
    });
  }

  return pool;
}

const CRITERIA_POOL = buildCriteriaPool(GAMES_PLAYERS);
const CRITERIA_BY_ID = new Map<string, GridCriterion>(
  CRITERIA_POOL.map((c) => [c.id, c])
);

// Precompute pair intersections across criteria for ultra-fast deterministic generation
const PAIR_CACHE = new Map<string, GamePlayer[]>();

function getCachedPair(a: GridCriterion, b: GridCriterion): GamePlayer[] {
  const key = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`;
  const hit = PAIR_CACHE.get(key);
  if (hit) return hit;
  const list = getMatchingPlayersForCell(a, b, GAMES_PLAYERS);
  PAIR_CACHE.set(key, list);
  return list;
}

/**
 * Verifies via augmenting-path bipartite matching that all 9 cells can be filled
 * simultaneously using 9 DISTINCT players (zero duplicate-player deadlocks).
 */
export function hasDistinctNinePlayerSolution(cellCandidates: readonly GamePlayer[][]): boolean {
  if (cellCandidates.length !== 9) return false;
  for (const list of cellCandidates) {
    if (list.length < 2) return false;
  }

  const assignedCellByPlayer = new Map<string, number>();

  const tryAssign = (cellIdx: number, visited: Set<string>): boolean => {
    for (const player of cellCandidates[cellIdx]) {
      if (visited.has(player.id)) continue;
      visited.add(player.id);
      const currentOwner = assignedCellByPlayer.get(player.id);
      if (currentOwner === undefined || tryAssign(currentOwner, visited)) {
        assignedCellByPlayer.set(player.id, cellIdx);
        return true;
      }
    }
    return false;
  };

  for (let i = 0; i < 9; i += 1) {
    if (!tryAssign(i, new Set<string>())) {
      return false;
    }
  }
  return true;
}

function isRedundantPair(a: GridCriterion, b: GridCriterion): boolean {
  if (a.id === b.id) return true;
  // Avoid pairing a domestic league trophy with a club from the same league
  const sameLeagueMap: Record<string, string[]> = {
    'trophy:premier_league': ['club:man_city', 'club:liverpool', 'club:arsenal', 'club:chelsea', 'club:man_utd', 'club:tottenham'],
    'trophy:la_liga': ['club:real_madrid', 'club:barcelona', 'club:atletico', 'club:sevilla', 'club:valencia'],
    'trophy:bundesliga': ['club:bayern', 'club:dortmund', 'club:leverkusen'],
    'trophy:serie_a': ['club:juventus', 'club:ac_milan', 'club:inter', 'club:napoli', 'club:roma'],
  };
  if (sameLeagueMap[a.id]?.includes(b.id) || sameLeagueMap[b.id]?.includes(a.id)) {
    return true;
  }
  return false;
}

function evaluateBoardCandidates(
  rows: [GridCriterion, GridCriterion, GridCriterion],
  cols: [GridCriterion, GridCriterion, GridCriterion]
): GamePlayer[][] | null {
  const cells: GamePlayer[][] = [];
  for (let r = 0; r < 3; r += 1) {
    for (let c = 0; c < 3; c += 1) {
      if (isRedundantPair(rows[r], cols[c])) return null;
      const matches = getCachedPair(rows[r], cols[c]);
      if (matches.length < 2) return null;
      cells.push(matches);
    }
  }
  if (!hasDistinctNinePlayerSolution(cells)) return null;
  return cells;
}

/**
 * Curated guaranteed fallback board (all 9 cells verified >= 2 players & 9-distinct solvable).
 */
function buildFallbackBoard(seed: string): FutbolGridBoard {
  const fallbackRowIds = ['club:real_madrid', 'club:barcelona', 'club:chelsea'] as const;
  const fallbackColIds = ['trophy:ucl', 'trophy:world_cup', 'nat:ES'] as const;

  const rows = fallbackRowIds.map((id) => CRITERIA_BY_ID.get(id)!) as [
    GridCriterion,
    GridCriterion,
    GridCriterion,
  ];
  const cols = fallbackColIds.map((id) => CRITERIA_BY_ID.get(id)!) as [
    GridCriterion,
    GridCriterion,
    GridCriterion,
  ];
  const cellCandidates: GamePlayer[][] = [];
  for (let r = 0; r < 3; r += 1) {
    for (let c = 0; c < 3; c += 1) {
      cellCandidates.push(getCachedPair(rows[r], cols[c]));
    }
  }
  return { seed, rows, cols, cellCandidates };
}

/**
 * Generates a deterministic, 100% solvable 3×3 Futbol Grid board for any seed.
 * Guarantees every cell has >= 2 valid distinct players and a valid 9-distinct-player solution.
 */
export function generateFutbolGridBoard(seed: string): FutbolGridBoard {
  const rng = seededRandom(seed);

  // Build adjacency: for each criterion, which other criteria share >= 2 players and aren't redundant
  const neighbors = new Map<string, GridCriterion[]>();
  for (const a of CRITERIA_POOL) {
    const list: GridCriterion[] = [];
    for (const b of CRITERIA_POOL) {
      if (a.id === b.id || isRedundantPair(a, b)) continue;
      if (getCachedPair(a, b).length >= 2) {
        list.push(b);
      }
    }
    if (list.length >= 3) {
      neighbors.set(a.id, list);
    }
  }

  const eligiblePool = CRITERIA_POOL.filter((c) => neighbors.has(c.id));

  // Prefer boards with a rich mix of clubs, nationalities, and trophies
  for (let attempt = 0; attempt < 260; attempt += 1) {
    const shuffled = seededShuffle(eligiblePool, rng);
    const r0 = shuffled[0];
    if (!r0) break;

    const r0Neighbors = neighbors.get(r0.id) ?? [];
    const r0Set = new Set(r0Neighbors.map((n) => n.id));

    // Pick 3 distinct columns from r0's neighbors, avoiding > 2 trophies in cols
    const colCandidates = seededShuffle(r0Neighbors, rng);
    const chosenCols: GridCriterion[] = [];
    let colTrophies = 0;
    for (const cand of colCandidates) {
      if (cand.id === r0.id) continue;
      if (cand.type === 'trophy' && colTrophies >= 2) continue;
      chosenCols.push(cand);
      if (cand.type === 'trophy') colTrophies += 1;
      if (chosenCols.length === 3) break;
    }
    if (chosenCols.length < 3) continue;

    const colIdSet = new Set(chosenCols.map((c) => c.id));
    // Find all remaining criteria compatible with ALL 3 chosen columns
    const validRowCandidates = shuffled.filter((cand) => {
      if (cand.id === r0.id || colIdSet.has(cand.id)) return false;
      return chosenCols.every((col) => {
        if (isRedundantPair(cand, col)) return false;
        return getCachedPair(cand, col).length >= 2;
      });
    });

    if (validRowCandidates.length < 2) continue;

    // Encourage variety (avoid all 6 criteria being the exact same type)
    const chosenRows: GridCriterion[] = [r0];
    let rowTrophies = r0.type === 'trophy' ? 1 : 0;
    for (const cand of validRowCandidates) {
      if (cand.type === 'trophy' && rowTrophies >= 1 && attempt < 180) continue;
      if (r0Set.size === 0) continue;
      chosenRows.push(cand);
      if (cand.type === 'trophy') rowTrophies += 1;
      if (chosenRows.length === 3) break;
    }
    if (chosenRows.length < 3) continue;

    const rowsTuple = chosenRows as [GridCriterion, GridCriterion, GridCriterion];
    const colsTuple = chosenCols as [GridCriterion, GridCriterion, GridCriterion];

    // On early attempts, require at least 2 distinct criterion types across the 6 headers
    if (attempt < 160) {
      const types = new Set([...rowsTuple, ...colsTuple].map((c) => c.type));
      if (types.size < 2) continue;
    }

    const cellCandidates = evaluateBoardCandidates(rowsTuple, colsTuple);
    if (cellCandidates) {
      return {
        seed,
        rows: rowsTuple,
        cols: colsTuple,
        cellCandidates,
      };
    }
  }

  return buildFallbackBoard(seed);
}

/**
 * Computes a deterministic popularity/obviousness weight for a footballer.
 * Active superstars with high goals/trophies have higher weight (= higher/worse rarity %).
 * Older legends, defenders, and niche club overlaps have lower weight (= lower/better rarity %).
 */
function getPlayerObviousnessWeight(player: GamePlayer): number {
  const isRetired = player.currentLeague === 'Emerytura';
  const recencyBoost = isRetired
    ? Math.max(0.45, (player.birthYear - 1965) / 55)
    : 1.35 + Math.max(0, (player.birthYear - 1988) / 25);
  const posFactor =
    player.position === 'FWD'
      ? 1.35
      : player.position === 'MID'
      ? 1.1
      : player.position === 'DEF'
      ? 0.85
      : 0.78;
  const tierFactor =
    player.popularityTier === 1
      ? 1.65
      : player.popularityTier === 2
      ? 1.0
      : 0.52;
  const statsScore =
    18 +
    Math.min(player.careerGoalsApprox, 850) * 0.14 +
    Math.min(player.intlCapsApprox, 200) * 0.25 +
    player.trophies.length * 14;

  return Math.max(5, statsScore * recencyBoost * posFactor * tierFactor);
}

/**
 * Returns rarity percentage (1..89) for picking `player` in a cell with `candidates`.
 * Lower rarity % = rarer/better pick (Immaculate Grid / Futbol11 style).
 */
export function computePickRarityPct(
  player: GamePlayer,
  candidates: readonly GamePlayer[]
): number {
  if (candidates.length <= 1) return 50;
  const weights = candidates.map((c) => ({
    id: c.id,
    w: getPlayerObviousnessWeight(c),
  }));
  const totalWeight = weights.reduce((acc, item) => acc + item.w, 0);
  const target = weights.find((item) => item.id === player.id);
  const rawPct = target && totalWeight > 0 ? (target.w / totalWeight) * 100 : 25;
  return Math.max(1, Math.min(89, Math.round(rawPct)));
}

/**
 * Formats a compact, readable player display name for a 3×3 tile (e.g. "Lewandowski", "van Dijk", "Di María").
 */
export function getCompactPlayerSurname(fullName: string): string {
  const trimmed = fullName.trim();
  const parts = trimmed.split(/\s+/);
  if (parts.length <= 1) return trimmed;
  if (parts.length === 2) {
    if (parts[1] === 'Jr.' || parts[1] === 'Júnior') return parts[0];
    return parts[1];
  }
  const secondLast = parts[parts.length - 2].toLowerCase();
  const particles = new Set(['van', 'de', 'di', 'del', 'da', 'dos', 'la', 'le', 'mac', 'ter', 'el', 'al']);
  if (particles.has(secondLast)) {
    return `${parts[parts.length - 2]} ${parts[parts.length - 1]}`;
  }
  return parts[parts.length - 1];
}

/**
 * Converts `YYYY-MM-DD` to Polish `DD.MM.YYYY` for viral share text.
 */
export function formatDateKeyPolish(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

/**
 * Builds the exact viral share summary for Futbol Grid 3×3.
 */
export function buildGridShareText(params: {
  mode: 'daily' | 'unlimited';
  dateKey: string;
  cells: readonly (FilledGridCell | null)[];
  lang?: 'pl' | 'en';
}): string {
  const { mode, dateKey, cells, lang = 'pl' } = params;
  const solvedCount = cells.filter(Boolean).length;
  const gridRows: string[] = [];
  for (let r = 0; r < 3; r += 1) {
    let line = '';
    for (let c = 0; c < 3; c += 1) {
      line += cells[r * 3 + c] ? '🟩' : '⬜';
    }
    gridRows.push(line);
  }

  const headerTag =
    mode === 'daily'
      ? formatDateKeyPolish(dateKey)
      : lang === 'pl'
      ? 'Nieskończony'
      : 'Unlimited';

  const title =
    lang === 'pl'
      ? `⚽ VeloGoal Siatka (${headerTag}) — ${solvedCount}/9`
      : `⚽ VeloGoal Grid (${headerTag}) — ${solvedCount}/9`;

  const cta = lang === 'pl' ? 'Zagraj: velogoal.vercel.app' : 'Play: velogoal.vercel.app';

  return `${title}\n${gridRows.join('\n')}\n${cta}`;
}

/**
 * Picks up to `limit` distinct example answers for a missed cell, prioritizing iconic players.
 */
export function getSampleAnswersForCell(
  candidates: readonly GamePlayer[],
  usedPlayerIds: ReadonlySet<string>,
  limit = 3
): GamePlayer[] {
  const unused = candidates.filter((p) => !usedPlayerIds.has(p.id));
  const source = unused.length > 0 ? unused : [...candidates];
  return [...source]
    .sort((a, b) => getPlayerObviousnessWeight(b) - getPlayerObviousnessWeight(a))
    .slice(0, limit);
}
