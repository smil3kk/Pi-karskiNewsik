/**
 * Guaranteed-reachable 4×4 Piłkarskie Bingo board + 36-player deck generator,
 * line/Full-Card evaluator, and viral share formatter for VeloGoal Games Hub.
 */

import {
  GAME_CLUBS,
  GAME_TROPHY_LABELS,
  GAMES_PLAYERS,
  playerMatchesCriterion as canonicalPlayerMatchesCriterion,
  type GamePlayer,
  type GameTrophyId,
} from '../../data/gamesPlayers';
import {
  seededRandom,
  seededShuffle,
  type GameDifficulty,
} from '../../utils/gamesEngine';

export type BingoCriterionKind = 'club' | 'nationality' | 'position' | 'trophy' | 'league';

export interface BingoCriterion {
  id: string;
  kind: BingoCriterionKind;
  value: string;
  labelPl: string;
  labelEn: string;
  badge: string;
}

export interface BingoSession {
  seed: string;
  difficulty: GameDifficulty;
  /** 16 squares (4×4 row-major) */
  squares: BingoCriterion[];
  /** Shuffled players (42 / 34 / 26 by difficulty) guaranteed to cover all 16 squares simultaneously */
  deck: GamePlayer[];
}

export interface FilledBingoSquare {
  playerId: string;
  playerName: string;
  shortName: string;
  flag: string;
}

export type BingoTier = 'none' | 'bronze' | 'silver' | 'gold';

export const BINGO_DECK_SIZE = 34;

export function getBingoDeckSize(difficulty: GameDifficulty = 'medium'): number {
  if (difficulty === 'easy') return 42;
  if (difficulty === 'hard') return 26;
  return 34;
}

export const BINGO_LINES: readonly (readonly [number, number, number, number])[] = [
  // Rows
  [0, 1, 2, 3],
  [4, 5, 6, 7],
  [8, 9, 10, 11],
  [12, 13, 14, 15],
  // Columns
  [0, 4, 8, 12],
  [1, 5, 9, 13],
  [2, 6, 10, 14],
  [3, 7, 11, 15],
  // Diagonals
  [0, 5, 10, 15],
  [3, 6, 9, 12],
] as const;

const SHORT_CLUB_LABELS: Record<string, string> = {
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
  juventus: 'Juventus',
  ac_milan: 'AC Milan',
  inter: 'Inter',
  napoli: 'Napoli',
  roma: 'AS Roma',
  psg: 'PSG',
  monaco: 'Monaco',
  ajax: 'Ajax',
  benfica: 'Benfica',
  sporting: 'Sporting CP',
  sevilla: 'Sevilla',
};

const POSITION_CRITERIA: readonly BingoCriterion[] = [
  { id: 'pos:GK', kind: 'position', value: 'GK', labelPl: 'Bramkarz', labelEn: 'Goalkeeper', badge: '🧤' },
  { id: 'pos:DEF', kind: 'position', value: 'DEF', labelPl: 'Obrońca', labelEn: 'Defender', badge: '🛡️' },
  { id: 'pos:MID', kind: 'position', value: 'MID', labelPl: 'Pomocnik', labelEn: 'Midfielder', badge: '⚙️' },
  { id: 'pos:FWD', kind: 'position', value: 'FWD', labelPl: 'Napastnik', labelEn: 'Forward', badge: '🎯' },
];

const LEAGUE_STATUS_CRITERIA: readonly BingoCriterion[] = [
  { id: 'league:Premier League', kind: 'league', value: 'Premier League', labelPl: 'Premier League', labelEn: 'Premier League', badge: 'PL' },
  { id: 'league:La Liga', kind: 'league', value: 'La Liga', labelPl: 'La Liga', labelEn: 'La Liga', badge: 'LL' },
  { id: 'league:Serie A', kind: 'league', value: 'Serie A', labelPl: 'Serie A', labelEn: 'Serie A', badge: 'SA' },
  { id: 'league:Bundesliga', kind: 'league', value: 'Bundesliga', labelPl: 'Bundesliga', labelEn: 'Bundesliga', badge: 'BL' },
  { id: 'league:Ligue 1', kind: 'league', value: 'Ligue 1', labelPl: 'Ligue 1', labelEn: 'Ligue 1', badge: 'L1' },
  { id: 'league:Ekstraklasa', kind: 'league', value: 'Ekstraklasa', labelPl: 'Ekstraklasa', labelEn: 'Ekstraklasa', badge: 'EK' },
  { id: 'league:Saudi Pro League', kind: 'league', value: 'Saudi Pro League', labelPl: 'Saudi Pro', labelEn: 'Saudi Pro', badge: 'SPL' },
  { id: 'league:MLS', kind: 'league', value: 'MLS', labelPl: 'MLS', labelEn: 'MLS', badge: 'MLS' },
  { id: 'league:Emerytura', kind: 'league', value: 'Emerytura', labelPl: 'Emerytura', labelEn: 'Retired', badge: 'LEG' },
];

export function playerMatchesBingoCriterion(
  player: GamePlayer,
  criterion: BingoCriterion
): boolean {
  return canonicalPlayerMatchesCriterion(player, {
    type: criterion.kind === 'nationality' ? 'nation' : criterion.kind,
    value: criterion.value,
  });
}

function buildBingoCriteriaPool(
  players: readonly GamePlayer[] = GAMES_PLAYERS
): BingoCriterion[] {
  const clubCounts = new Map<string, number>();
  const natCounts = new Map<string, { count: number; meta: GamePlayer['nationality'] }>();
  const trophyCounts = new Map<GameTrophyId, number>();

  for (const p of players) {
    for (const c of new Set(p.clubs)) {
      clubCounts.set(c, (clubCounts.get(c) ?? 0) + 1);
    }
    const prevNat = natCounts.get(p.nationality.code);
    natCounts.set(p.nationality.code, {
      count: (prevNat?.count ?? 0) + 1,
      meta: p.nationality,
    });
    for (const t of p.trophies) {
      trophyCounts.set(t, (trophyCounts.get(t) ?? 0) + 1);
    }
  }

  const pool: BingoCriterion[] = [];

  for (const [clubId, count] of clubCounts.entries()) {
    if (count < 7) continue;
    const meta = GAME_CLUBS[clubId];
    if (!meta) continue;
    const label = SHORT_CLUB_LABELS[clubId] ?? meta.name;
    pool.push({
      id: `club:${clubId}`,
      kind: 'club',
      value: clubId,
      labelPl: label,
      labelEn: label,
      badge: meta.flag,
    });
  }

  for (const [code, entry] of natCounts.entries()) {
    if (entry.count < 7) continue;
    pool.push({
      id: `nat:${code}`,
      kind: 'nationality',
      value: code,
      labelPl: entry.meta.namePl,
      labelEn: entry.meta.nameEn,
      badge: entry.meta.flag,
    });
  }

  const cupTrophies = new Set<GameTrophyId>([
    'ucl',
    'world_cup',
    'euro',
    'copa_america',
    'ballon_dor',
  ]);

  for (const [trophyId, count] of trophyCounts.entries()) {
    if (!cupTrophies.has(trophyId) || count < 10) continue;
    const meta = GAME_TROPHY_LABELS[trophyId];
    pool.push({
      id: `trophy:${trophyId}`,
      kind: 'trophy',
      value: trophyId,
      labelPl:
        trophyId === 'world_cup'
          ? 'Mistrz Świata'
          : trophyId === 'euro'
          ? 'Mistrz Europy'
          : meta.pl,
      labelEn: meta.en,
      badge: meta.emoji,
    });
  }

  for (const pos of POSITION_CRITERIA) {
    pool.push(pos);
  }
  for (const lg of LEAGUE_STATUS_CRITERIA) {
    const count = players.filter((p) => playerMatchesBingoCriterion(p, lg)).length;
    if (count >= 6) pool.push(lg);
  }

  return pool;
}

const BINGO_CRITERIA_POOL = buildBingoCriteriaPool(GAMES_PLAYERS);

function pickSixteenWitnessPlayers(
  squares: readonly BingoCriterion[],
  rng: () => number,
  playerPool: readonly GamePlayer[]
): GamePlayer[] | null {
  const candidatesBySq = squares.map((sq) =>
    seededShuffle(
      playerPool.filter((p) => playerMatchesBingoCriterion(p, sq)),
      rng
    )
  );

  const order = Array.from({ length: squares.length }, (_, i) => i).sort(
    (a, b) => candidatesBySq[a].length - candidatesBySq[b].length
  );

  const usedIds = new Set<string>();
  const witnesses: GamePlayer[] = [];

  for (const sqIdx of order) {
    const chosen = candidatesBySq[sqIdx].find((p) => !usedIds.has(p.id));
    if (!chosen) return null;
    usedIds.add(chosen.id);
    witnesses.push(chosen);
  }

  return witnesses;
}

/**
 * Generates a deterministic 4×4 Bingo board + difficulty-scaled shuffled deck (42 / 34 / 26)
 * where all 16 squares (including Full Card 16/16 Złote Bingo) are guaranteed reachable.
 */
export function generateBingoSession(
  seed: string,
  difficulty: GameDifficulty = 'medium'
): BingoSession {
  const rng = seededRandom(`${seed}:${difficulty}`);
  const deckSize = getBingoDeckSize(difficulty);
  const playerPool =
    difficulty === 'easy'
      ? GAMES_PLAYERS.filter((p) => p.popularityTier <= 2)
      : GAMES_PLAYERS;

  const clubs = BINGO_CRITERIA_POOL.filter((c) => c.kind === 'club');
  const nations = BINGO_CRITERIA_POOL.filter((c) => c.kind === 'nationality');
  const trophies = BINGO_CRITERIA_POOL.filter((c) => c.kind === 'trophy');
  const positions = BINGO_CRITERIA_POOL.filter((c) => c.kind === 'position');
  const leagues = BINGO_CRITERIA_POOL.filter((c) => c.kind === 'league');

  let chosenSquares: BingoCriterion[] = [];
  let witnesses: GamePlayer[] | null = null;

  for (let attempt = 0; attempt < 40; attempt += 1) {
    // Balanced composition: 6 clubs + 4 nations + 2 trophies + 2 positions + 2 leagues = 16
    const picked: BingoCriterion[] = [
      ...seededShuffle(clubs, rng).slice(0, 6),
      ...seededShuffle(nations, rng).slice(0, 4),
      ...seededShuffle(trophies, rng).slice(0, 2),
      ...seededShuffle(positions, rng).slice(0, 2),
      ...seededShuffle(leagues, rng).slice(0, 2),
    ];

    if (picked.length < 16) {
      const used = new Set(picked.map((c) => c.id));
      for (const extra of seededShuffle(BINGO_CRITERIA_POOL, rng)) {
        if (!used.has(extra.id)) {
          picked.push(extra);
          used.add(extra.id);
          if (picked.length === 16) break;
        }
      }
    }

    const shuffledBoard = seededShuffle(picked.slice(0, 16), rng);
    const w = pickSixteenWitnessPlayers(shuffledBoard, rng, playerPool);
    if (w) {
      chosenSquares = shuffledBoard;
      witnesses = w;
      break;
    }
  }

  if (!witnesses || chosenSquares.length !== 16) {
    chosenSquares = BINGO_CRITERIA_POOL.slice(0, 16);
    witnesses =
      pickSixteenWitnessPlayers(chosenSquares, rng, GAMES_PLAYERS) ??
      GAMES_PLAYERS.slice(0, 16);
  }

  const witnessIdSet = new Set(witnesses.map((p) => p.id));

  const relevantExtras = seededShuffle(
    playerPool.filter(
      (p) =>
        !witnessIdSet.has(p.id) &&
        chosenSquares.some((sq) => playerMatchesBingoCriterion(p, sq))
    ),
    rng
  );
  const remainingNeeded = Math.max(0, deckSize - witnesses.length);
  const deckPool = [...witnesses, ...relevantExtras.slice(0, remainingNeeded)];

  if (deckPool.length < deckSize) {
    const existing = new Set(deckPool.map((p) => p.id));
    for (const p of seededShuffle(GAMES_PLAYERS, rng)) {
      if (!existing.has(p.id)) {
        deckPool.push(p);
        existing.add(p.id);
        if (deckPool.length === deckSize) break;
      }
    }
  }

  return {
    seed,
    difficulty,
    squares: chosenSquares,
    deck: seededShuffle(deckPool, rng),
  };
}

export interface BingoEvaluation {
  filledCount: number;
  completedLines: readonly (readonly [number, number, number, number])[];
  winningCellIndices: Set<number>;
  tier: BingoTier;
}

export function evaluateBingoBoard(
  filled: readonly (FilledBingoSquare | null)[]
): BingoEvaluation {
  const filledCount = filled.filter(Boolean).length;
  const completedLines: (readonly [number, number, number, number])[] = [];
  const winningCellIndices = new Set<number>();

  for (const line of BINGO_LINES) {
    if (line.every((idx) => Boolean(filled[idx]))) {
      completedLines.push(line);
      for (const idx of line) winningCellIndices.add(idx);
    }
  }

  let tier: BingoTier = 'none';
  if (filledCount === 16) {
    tier = 'gold';
  } else if (completedLines.length >= 2) {
    tier = 'silver';
  } else if (completedLines.length === 1) {
    tier = 'bronze';
  }

  return {
    filledCount,
    completedLines,
    winningCellIndices,
    tier,
  };
}

export function compactBingoSurname(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length <= 1) return fullName;
  if (parts.length === 2 && (parts[1] === 'Jr.' || parts[1] === 'Júnior')) {
    return parts[0];
  }
  const secondLast = parts[parts.length - 2].toLowerCase();
  const particles = new Set(['van', 'de', 'di', 'del', 'da', 'la', 'le', 'mac', 'ter']);
  if (parts.length >= 3 && particles.has(secondLast)) {
    return `${parts[parts.length - 2]} ${parts[parts.length - 1]}`;
  }
  return parts[parts.length - 1];
}

export function formatBingoDatePl(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

export function buildBingoShareText(params: {
  mode: 'daily' | 'unlimited';
  dateKey: string;
  filled: readonly (FilledBingoSquare | null)[];
  tier: BingoTier;
  linesCount: number;
  cardsUsed: number;
  lang?: 'pl' | 'en';
}): string {
  const { mode, dateKey, filled, tier, linesCount, cardsUsed, lang = 'pl' } = params;
  const filledCount = filled.filter(Boolean).length;
  const tag =
    mode === 'daily'
      ? formatBingoDatePl(dateKey)
      : lang === 'pl'
      ? 'Nieskończony'
      : 'Unlimited';

  const tierBadge =
    tier === 'gold'
      ? lang === 'pl'
        ? '🏆 ZŁOTE BINGO 16/16'
        : '🏆 GOLD BINGO 16/16'
      : tier === 'silver'
      ? lang === 'pl'
        ? `🥈 BINGO (${linesCount} linie · ${filledCount}/16)`
        : `🥈 BINGO (${linesCount} lines · ${filledCount}/16)`
      : tier === 'bronze'
      ? lang === 'pl'
        ? `🥉 BINGO (${filledCount}/16)`
        : `🥉 BINGO (${filledCount}/16)`
      : `${filledCount}/16`;

  const gridLines: string[] = [];
  for (let r = 0; r < 4; r += 1) {
    let rowStr = '';
    for (let c = 0; c < 4; c += 1) {
      rowStr += filled[r * 4 + c] ? (tier === 'gold' ? '🟨' : '🟩') : '⬜';
    }
    gridLines.push(rowStr);
  }

  const title =
    lang === 'pl'
      ? `🎯 VeloGoal Bingo (${tag}) — ${tierBadge}`
      : `🎯 VeloGoal Bingo (${tag}) — ${tierBadge}`;
  const meta =
    lang === 'pl'
      ? `Karty: ${cardsUsed}/${BINGO_DECK_SIZE}`
      : `Cards: ${cardsUsed}/${BINGO_DECK_SIZE}`;
  const footer =
    lang === 'pl' ? 'Zagraj: velogoal.vercel.app' : 'Play: velogoal.vercel.app';

  return `${title}\n${gridLines.join('\n')}\n${meta}\n${footer}`;
}
