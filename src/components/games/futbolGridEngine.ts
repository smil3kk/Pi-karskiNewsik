/**
 * Pure puzzle generator, solvability verifier, rarity calculator, mismatch explainer,
 * and share formatter for VeloGoal "Siatka Piłkarska (3×3)".
 */

import {
  GAME_CLUBS,
  GAME_TROPHY_LABELS,
  GAMES_PLAYERS,
  getClubLeague,
  getClubTier,
  playerMatchesCriterion as canonicalPlayerMatchesCriterion,
  TIER_1_CLUB_IDS,
  type GamePlayer,
  type GameTrophyId,
} from '../../data/gamesPlayers';
import {
  seededRandom,
  seededShuffle,
  type GameDifficulty,
} from '../../utils/gamesEngine';

export type GridCriterionType = 'club' | 'nationality' | 'trophy' | 'league';

export interface GridCriterion {
  id: string;
  type: GridCriterionType;
  value: string;
  labelPl: string;
  labelEn: string;
  subLabelPl: string;
  subLabelEn: string;
  shortLabel: string;
  badge: string;
}

export interface FutbolGridBoard {
  seed: string;
  difficulty: GameDifficulty;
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
  rb_leipzig: 'RB Lipsk',
  juventus: 'Juventus',
  ac_milan: 'AC Milan',
  inter: 'Inter',
  napoli: 'Napoli',
  roma: 'AS Roma',
  psg: 'PSG',
  monaco: 'AS Monaco',
  lyon: 'Lyon',
  marseille: 'Marsylia',
  ajax: 'Ajax',
  benfica: 'Benfica',
  porto: 'FC Porto',
  sevilla: 'Sevilla',
  valencia: 'Valencia',
  villarreal: 'Villarreal',
  newcastle: 'Newcastle',
  aston_villa: 'Aston Villa',
  lech: 'Lech Poznań',
  legia: 'Legia',
};

const MAJOR_NATION_CODES = new Set([
  'PL',
  'FR',
  'BR',
  'AR',
  'ES',
  'EN',
  'DE',
  'IT',
  'PT',
  'NL',
  'BE',
  'HR',
]);

const TOP_5_LEAGUES = new Set([
  'Premier League',
  'La Liga',
  'Bundesliga',
  'Serie A',
  'Ligue 1',
]);

const GRID_LEAGUES: readonly { value: string; labelPl: string; labelEn: string; shortLabel: string; easy: boolean }[] = [
  { value: 'Premier League', labelPl: 'Premier League', labelEn: 'Premier League', shortLabel: 'PL', easy: true },
  { value: 'La Liga', labelPl: 'La Liga', labelEn: 'La Liga', shortLabel: 'LL', easy: true },
  { value: 'Bundesliga', labelPl: 'Bundesliga', labelEn: 'Bundesliga', shortLabel: 'BL', easy: true },
  { value: 'Serie A', labelPl: 'Serie A', labelEn: 'Serie A', shortLabel: 'SA', easy: true },
  { value: 'Ligue 1', labelPl: 'Ligue 1', labelEn: 'Ligue 1', shortLabel: 'L1', easy: true },
  { value: 'Ekstraklasa', labelPl: 'Ekstraklasa', labelEn: 'Ekstraklasa', shortLabel: 'EK', easy: false },
];

// Only cup / individual awards are Trophy criteria; domestic leagues are real Historical League criteria!
const CUP_TROPHY_SHORT_LABELS: Partial<
  Record<
    GameTrophyId,
    { pl: string; en: string; short: string; subPl: string; subEn: string }
  >
> = {
  ucl: { pl: 'Wygrał LM', en: 'Won UCL', short: 'Wygrał LM', subPl: 'Trofeum', subEn: 'Trophy' },
  world_cup: { pl: 'Mistrz Świata', en: 'World Cup', short: 'Mistrz Świata', subPl: 'Trofeum', subEn: 'Trophy' },
  euro: { pl: 'Mistrz Europy', en: 'Euro Winner', short: 'Mistrz Europy', subPl: 'Trofeum', subEn: 'Trophy' },
  copa_america: { pl: 'Copa América', en: 'Copa América', short: 'Copa América', subPl: 'Trofeum', subEn: 'Trophy' },
  ballon_dor: { pl: 'Złota Piłka', en: "Ballon d'Or", short: 'Złota Piłka', subPl: 'Nagroda', subEn: 'Award' },
};

const TROPHY_BADGE_OVERRIDES: Partial<Record<GameTrophyId, string>> = {
  ucl: '🏆',
  world_cup: '🏆',
  euro: '🏆',
  copa_america: '🏆',
  ballon_dor: '✨',
};

export function getGridGuessBudget(difficulty: GameDifficulty): 9 | 12 {
  return difficulty === 'easy' ? 12 : 9;
}

/**
 * Checks whether a footballer satisfies a single grid criterion via canonical historical matching.
 */
export function playerMatchesCriterion(
  player: GamePlayer,
  criterion: GridCriterion
): boolean {
  return canonicalPlayerMatchesCriterion(player, {
    type: criterion.type === 'nationality' ? 'nation' : criterion.type,
    value: criterion.value,
  });
}

/**
 * Explains clearly in 1 concise sentence WHY a guessed footballer did not match BOTH criteria
 * (e.g. "Pau Cubarsí grał w La Liga (✓), ale nie zdobył trofeum: Mistrz Świata (✗).").
 */
export function explainGridMismatch(
  player: GamePlayer,
  row: GridCriterion,
  col: GridCriterion,
  lang: 'pl' | 'en'
): string {
  const rowOk = playerMatchesCriterion(player, row);
  const colOk = playerMatchesCriterion(player, col);

  const okPhrase = (c: GridCriterion): string => {
    if (lang === 'pl') {
      if (c.type === 'club') return `grał w klubie ${c.labelPl}`;
      if (c.type === 'league') return `grał w ${c.labelPl}`;
      if (c.type === 'nationality') return `reprezentuje kraj: ${c.labelPl}`;
      if (c.value === 'ballon_dor') return `zdobył nagrodę: ${c.labelPl}`;
      return `zdobył trofeum: ${c.labelPl}`;
    }
    if (c.type === 'club') return `played for ${c.labelEn}`;
    if (c.type === 'league') return `played in ${c.labelEn}`;
    if (c.type === 'nationality') return `represents ${c.labelEn}`;
    return `won ${c.labelEn}`;
  };

  const failPhrase = (c: GridCriterion): string => {
    if (lang === 'pl') {
      if (c.type === 'club') return `nie grał w klubie ${c.labelPl}`;
      if (c.type === 'league') return `nie grał w ${c.labelPl}`;
      if (c.type === 'nationality') return `nie reprezentuje kraju: ${c.labelPl}`;
      if (c.value === 'ballon_dor') return `nie zdobył nagrody: ${c.labelPl}`;
      return `nie zdobył trofeum: ${c.labelPl}`;
    }
    if (c.type === 'club') return `never played for ${c.labelEn}`;
    if (c.type === 'league') return `never played in ${c.labelEn}`;
    if (c.type === 'nationality') return `does not represent ${c.labelEn}`;
    return `has not won ${c.labelEn}`;
  };

  if (rowOk && !colOk) {
    return lang === 'pl'
      ? `${player.name} ${okPhrase(row)} (✓), ale ${failPhrase(col)} (✗).`
      : `${player.name} ${okPhrase(row)} (✓), but ${failPhrase(col)} (✗).`;
  }

  if (!rowOk && colOk) {
    return lang === 'pl'
      ? `${player.name} ${okPhrase(col)} (✓), ale ${failPhrase(row)} (✗).`
      : `${player.name} ${okPhrase(col)} (✓), but ${failPhrase(row)} (✗).`;
  }

  return lang === 'pl'
    ? `${player.name} ${failPhrase(row)} (✗) ani ${failPhrase(col)} (✗).`
    : `${player.name} ${failPhrase(row)} (✗) and ${failPhrase(col)} (✗).`;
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

const RECOGNIZABLE_CLUB_COUNTS = new Map<string, number>();

/**
 * Builds the curated pool of high-connectivity criteria (Clubs, Historical Leagues, Nationalities, Cup Trophies).
 */
function buildCriteriaPool(players: readonly GamePlayer[] = GAMES_PLAYERS): GridCriterion[] {
  const clubCounts = new Map<string, number>();
  const natCounts = new Map<string, { count: number; meta: GamePlayer['nationality'] }>();
  const trophyCounts = new Map<GameTrophyId, number>();

  for (const p of players) {
    const uniqueClubs = new Set(p.clubs);
    for (const clubId of uniqueClubs) {
      clubCounts.set(clubId, (clubCounts.get(clubId) ?? 0) + 1);
      if (p.popularityTier <= 2) {
        RECOGNIZABLE_CLUB_COUNTS.set(
          clubId,
          (RECOGNIZABLE_CLUB_COUNTS.get(clubId) ?? 0) + 1
        );
      }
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

  // Clubs with strong overlap (>= 8 players in DB; Tier-3 additionally gated in Hard mode)
  for (const [clubId, count] of clubCounts.entries()) {
    if (count < 8) continue;
    const meta = GAME_CLUBS[clubId];
    if (!meta) continue;
    const tier = getClubTier(clubId);
    // Tier 3 clubs are only eligible for Hard mode if >= 4 Tier-1/2 players played for them
    if (tier === 3 && (RECOGNIZABLE_CLUB_COUNTS.get(clubId) ?? 0) < 4) continue;
    const shortName = SHORT_CLUB_NAMES[clubId] ?? meta.name;
    pool.push({
      id: `club:${clubId}`,
      type: 'club',
      value: clubId,
      labelPl: shortName,
      labelEn: shortName,
      subLabelPl: 'Grał w klubie',
      subLabelEn: 'Played for club',
      shortLabel: meta.shortName,
      badge: meta.flag,
    });
  }

  // Historical domestic leagues (checked across full career history via CLUB_METADATA!)
  for (const lg of GRID_LEAGUES) {
    const crit: GridCriterion = {
      id: `league:${lg.value}`,
      type: 'league',
      value: lg.value,
      labelPl: lg.labelPl,
      labelEn: lg.labelEn,
      subLabelPl: 'Grał w lidze',
      subLabelEn: 'Played in league',
      shortLabel: lg.shortLabel,
      badge: lg.shortLabel,
    };
    const count = players.filter((p) => playerMatchesCriterion(p, crit)).length;
    if (count >= 18) {
      pool.push(crit);
    }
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
      subLabelPl: 'Reprezentacja',
      subLabelEn: 'National team',
      shortLabel: code,
      badge: entry.meta.flag,
    });
  }

  // Major cup & individual trophies (UCL, World Cup, Euro, Copa America, Ballon d'Or)
  for (const [trophyId, count] of trophyCounts.entries()) {
    const labels = CUP_TROPHY_SHORT_LABELS[trophyId];
    if (!labels || count < 10) continue;
    const meta = GAME_TROPHY_LABELS[trophyId];
    pool.push({
      id: `trophy:${trophyId}`,
      type: 'trophy',
      value: trophyId,
      labelPl: labels.pl,
      labelEn: labels.en,
      subLabelPl: labels.subPl,
      subLabelEn: labels.subEn,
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

function isDailyDateSeed(seed: string): boolean {
  return /^\d{4}-\d{2}-\d{2}(?::|$)/.test(seed);
}

/**
 * Resolves the effective criteria pool for a given seed & difficulty:
 * - Easy & Daily Default (date seed on medium): ONLY Tier 1 Mega Clubs + Top 5 Leagues + 12 Major Nations + Wygrał LM / Mistrz Świata
 * - Medium (non-daily): ONLY Tier 1–2 clubs (ZERO Tier 3!) + major leagues/nations/trophies
 * - Hard: Tier 1–2 + Tier 3 clubs that have >= 4 Tier-1/2 players matching
 */
function getCriteriaPoolForSeed(
  seed: string,
  difficulty: GameDifficulty
): GridCriterion[] {
  const useDailyOrEasyRules =
    difficulty === 'easy' || (difficulty === 'medium' && isDailyDateSeed(seed));

  if (useDailyOrEasyRules) {
    return CRITERIA_POOL.filter((c) => {
      if (c.type === 'club') return getClubTier(c.value) === 1;
      if (c.type === 'league') return TOP_5_LEAGUES.has(c.value);
      if (c.type === 'nationality') return MAJOR_NATION_CODES.has(c.value);
      return c.value === 'ucl' || c.value === 'world_cup';
    });
  }

  if (difficulty === 'medium') {
    return CRITERIA_POOL.filter((c) => {
      if (c.type === 'club') return getClubTier(c.value) <= 2;
      return true;
    });
  }

  // Hard mode: wider pool, Tier 3 clubs already gated to >= 4 recognizable players
  return CRITERIA_POOL;
}

function getMinCellMatchesForSeed(
  seed: string,
  difficulty: GameDifficulty
): number {
  if (difficulty === 'easy') return 6;
  if (difficulty === 'medium' && isDailyDateSeed(seed)) return 5;
  if (difficulty === 'medium') return 4;
  return 3;
}

function countValidForSeed(
  matches: readonly GamePlayer[],
  seed: string,
  difficulty: GameDifficulty
): number {
  if (difficulty === 'easy' || (difficulty === 'medium' && isDailyDateSeed(seed))) {
    return matches.filter((p) => p.popularityTier <= 2).length;
  }
  return matches.length;
}

/**
 * Verifies via augmenting-path bipartite matching that all 9 cells can be filled
 * simultaneously using 9 DISTINCT players (zero duplicate-player deadlocks).
 */
export function hasDistinctNinePlayerSolution(cellCandidates: readonly GamePlayer[][]): boolean {
  if (cellCandidates.length !== 9) return false;
  for (const list of cellCandidates) {
    if (list.length < 3) return false;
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

export function isRedundantPair(a: GridCriterion, b: GridCriterion): boolean {
  if (a.id === b.id) return true;
  // Never pair two nationalities together (a player has 1 nationality in DB)
  if (a.type === 'nationality' && b.type === 'nationality') return true;
  // Never pair two trophies together (avoids Wygrał LM on both row & col and Euro × Copa América)
  if (a.type === 'trophy' && b.type === 'trophy') return true;
  // Avoid pairing a club with its own domestic league (e.g. Liverpool × Premier League, Real Madrid × La Liga)
  if (a.type === 'club' && b.type === 'league') {
    return getClubLeague(a.value) === b.value;
  }
  if (b.type === 'club' && a.type === 'league') {
    return getClubLeague(b.value) === a.value;
  }
  return false;
}

function evaluateBoardCandidates(
  rows: [GridCriterion, GridCriterion, GridCriterion],
  cols: [GridCriterion, GridCriterion, GridCriterion],
  seed: string,
  difficulty: GameDifficulty
): GamePlayer[][] | null {
  const minCount = getMinCellMatchesForSeed(seed, difficulty);
  const cells: GamePlayer[][] = [];
  for (let r = 0; r < 3; r += 1) {
    for (let c = 0; c < 3; c += 1) {
      if (isRedundantPair(rows[r], cols[c])) return null;
      const matches = getCachedPair(rows[r], cols[c]);
      if (matches.length < 3) return null;
      if (countValidForSeed(matches, seed, difficulty) < minCount) return null;
      cells.push(matches);
    }
  }
  if (!hasDistinctNinePlayerSolution(cells)) return null;
  return cells;
}

/**
 * Curated guaranteed fallback board per difficulty (all Tier-1 clubs, >= 6 recognizable players per cell).
 */
function buildFallbackBoard(seed: string, difficulty: GameDifficulty): FutbolGridBoard {
  const fallbackRowIds = ['club:real_madrid', 'club:barcelona', 'club:chelsea'] as const;
  const fallbackColIds = ['league:Serie A', 'trophy:ucl', 'nat:FR'] as const;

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
  return { seed, difficulty, rows, cols, cellCandidates };
}

/**
 * Generates a deterministic, 100% solvable 3×3 Futbol Grid board for any seed & difficulty.
 * Guarantees:
 * - Zero Tier-3 clubs on Daily, Easy, and Medium boards.
 * - Every cell meets the strict solvability floor (>=5 recognizable on Daily/Easy, >=4 Medium, >=3 Hard).
 * - Full 9-distinct-player bipartite solution exists.
 */
export function generateFutbolGridBoard(
  seed: string,
  difficulty: GameDifficulty = 'medium'
): FutbolGridBoard {
  const rng = seededRandom(`${seed}:${difficulty}`);
  const activePool = getCriteriaPoolForSeed(seed, difficulty);
  const minCount = getMinCellMatchesForSeed(seed, difficulty);

  // Build adjacency: for each criterion, which other criteria share >= minCount valid players
  const neighbors = new Map<string, GridCriterion[]>();
  for (const a of activePool) {
    const list: GridCriterion[] = [];
    for (const b of activePool) {
      if (a.id === b.id || isRedundantPair(a, b)) continue;
      const pair = getCachedPair(a, b);
      if (pair.length >= 3 && countValidForSeed(pair, seed, difficulty) >= minCount) {
        list.push(b);
      }
    }
    if (list.length >= 3) {
      neighbors.set(a.id, list);
    }
  }

  const eligiblePool = activePool.filter((c) => neighbors.has(c.id));

  for (let attempt = 0; attempt < 320; attempt += 1) {
    const shuffled = seededShuffle(eligiblePool, rng);
    const r0 = shuffled[0];
    if (!r0) break;

    const r0Neighbors = neighbors.get(r0.id) ?? [];

    // Pick 3 distinct columns from r0's neighbors, keeping variety across types
    const colCandidates = seededShuffle(r0Neighbors, rng);
    const chosenCols: GridCriterion[] = [];
    let colTrophies = 0;
    let colLeagues = 0;
    for (const cand of colCandidates) {
      if (cand.id === r0.id) continue;
      if (cand.type === 'trophy' && colTrophies >= 1 && attempt < 240) continue;
      if (cand.type === 'league' && colLeagues >= 2) continue;
      chosenCols.push(cand);
      if (cand.type === 'trophy') colTrophies += 1;
      if (cand.type === 'league') colLeagues += 1;
      if (chosenCols.length === 3) break;
    }
    if (chosenCols.length < 3) continue;

    const colIdSet = new Set(chosenCols.map((c) => c.id));
    const validRowCandidates = shuffled.filter((cand) => {
      if (cand.id === r0.id || colIdSet.has(cand.id)) return false;
      return chosenCols.every((col) => {
        if (isRedundantPair(cand, col)) return false;
        const pair = getCachedPair(cand, col);
        return pair.length >= 3 && countValidForSeed(pair, seed, difficulty) >= minCount;
      });
    });

    if (validRowCandidates.length < 2) continue;

    const chosenRows: GridCriterion[] = [r0];
    let rowTrophies = r0.type === 'trophy' ? 1 : 0;
    let rowLeagues = r0.type === 'league' ? 1 : 0;
    for (const cand of validRowCandidates) {
      if (cand.type === 'trophy' && rowTrophies >= 1 && attempt < 240) continue;
      if (cand.type === 'league' && rowLeagues >= 1 && attempt < 240) continue;
      chosenRows.push(cand);
      if (cand.type === 'trophy') rowTrophies += 1;
      if (cand.type === 'league') rowLeagues += 1;
      if (chosenRows.length === 3) break;
    }
    if (chosenRows.length < 3) continue;

    const rowsTuple = chosenRows as [GridCriterion, GridCriterion, GridCriterion];
    const colsTuple = chosenCols as [GridCriterion, GridCriterion, GridCriterion];

    if (attempt < 200) {
      const types = new Set([...rowsTuple, ...colsTuple].map((c) => c.type));
      if (types.size < 2) continue;
      // On hard mode, bias toward including at least one Tier-2/3 club or trophy/non-major nation
      if (difficulty === 'hard' && attempt < 130) {
        const hasHardElement = [...rowsTuple, ...colsTuple].some(
          (c) =>
            c.type === 'trophy' ||
            (c.type === 'club' && !TIER_1_CLUB_IDS.has(c.value)) ||
            (c.type === 'nationality' && !MAJOR_NATION_CODES.has(c.value))
        );
        if (!hasHardElement) continue;
      }
    }

    const cellCandidates = evaluateBoardCandidates(rowsTuple, colsTuple, seed, difficulty);
    if (cellCandidates) {
      return {
        seed,
        difficulty,
        rows: rowsTuple,
        cols: colsTuple,
        cellCandidates,
      };
    }
  }

  return buildFallbackBoard(seed, difficulty);
}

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

export function formatDateKeyPolish(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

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
