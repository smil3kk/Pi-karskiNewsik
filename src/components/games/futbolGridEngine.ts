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
import {
  DIFFICULTY_CLUB_SETS,
  DIFFICULTY_LEAGUE_SETS,
  DIFFICULTY_NATION_SETS,
  DIFFICULTY_TROPHY_SETS,
} from '../../utils/gamesDifficulty';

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
  athletic_bilbao: 'Athletic Club',
  atalanta: 'Atalanta',
  lazio: 'Lazio',
  fiorentina: 'Fiorentina',
  sporting: 'Sporting CP',
  psv: 'PSV',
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

export interface FeedbackCriterionLike {
  type: 'club' | 'league' | 'nationality' | 'nation' | 'trophy' | 'position';
  value: string;
  labelPl?: string;
  labelEn?: string;
}

const POLISH_LEAGUE_LOCATIVE: Readonly<Record<string, string>> = {
  Bundesliga: 'Bundeslidze',
  'La Liga': 'La Lidze',
  Ekstraklasa: 'Ekstraklasie',
  'Premier League': 'Premier League',
  'Serie A': 'Serie A',
  'Ligue 1': 'Ligue 1',
  Eredivisie: 'Eredivisie',
  'Primeira Liga': 'Primeira Lidze',
  'Liga Portugal': 'Primeira Lidze',
  'Saudi Pro League': 'Saudi Pro League',
  'Saudi Pro': 'Saudi Pro League',
  MLS: 'MLS',
  'Süper Lig': 'Süper Lig',
  'Scottish Premiership': 'Scottish Premiership',
};

const POLISH_NATION_CASES: Readonly<Record<string, { acc: string; gen: string }>> = {
  PL: { acc: 'Polskę', gen: 'Polski' },
  IT: { acc: 'Włochy', gen: 'Włoch' },
  DE: { acc: 'Niemcy', gen: 'Niemiec' },
  FR: { acc: 'Francję', gen: 'Francji' },
  ES: { acc: 'Hiszpanię', gen: 'Hiszpanii' },
  EN: { acc: 'Anglię', gen: 'Anglii' },
  BR: { acc: 'Brazylię', gen: 'Brazylii' },
  AR: { acc: 'Argentynę', gen: 'Argentyny' },
  PT: { acc: 'Portugalię', gen: 'Portugalii' },
  NL: { acc: 'Holandię', gen: 'Holandii' },
  BE: { acc: 'Belgię', gen: 'Belgii' },
  HR: { acc: 'Chorwację', gen: 'Chorwacji' },
  NO: { acc: 'Norwegię', gen: 'Norwegii' },
  SE: { acc: 'Szwecję', gen: 'Szwecji' },
  UY: { acc: 'Urugwaj', gen: 'Urugwaju' },
  CO: { acc: 'Kolumbię', gen: 'Kolumbii' },
  EG: { acc: 'Egipt', gen: 'Egiptu' },
  SN: { acc: 'Senegal', gen: 'Senegalu' },
  MA: { acc: 'Maroko', gen: 'Maroka' },
  DZ: { acc: 'Algierię', gen: 'Algierii' },
  CI: { acc: 'Wybrzeże Kości Słoniowej', gen: 'Wybrzeża Kości Słoniowej' },
  CM: { acc: 'Kamerun', gen: 'Kamerunu' },
  NG: { acc: 'Nigerię', gen: 'Nigerii' },
  GA: { acc: 'Gabon', gen: 'Gabonu' },
  KR: { acc: 'Koreę Południową', gen: 'Korei Południowej' },
  JP: { acc: 'Japonię', gen: 'Japonii' },
  WA: { acc: 'Walię', gen: 'Walii' },
  SC: { acc: 'Szkocję', gen: 'Szkocji' },
  RS: { acc: 'Serbię', gen: 'Serbii' },
  SI: { acc: 'Słowenię', gen: 'Słowenii' },
  AT: { acc: 'Austrię', gen: 'Austrii' },
  CH: { acc: 'Szwajcarię', gen: 'Szwajcarii' },
  DK: { acc: 'Danię', gen: 'Danii' },
  CZ: { acc: 'Czechy', gen: 'Czech' },
  UA: { acc: 'Ukrainę', gen: 'Ukrainy' },
  GE: { acc: 'Gruzję', gen: 'Gruzji' },
  TR: { acc: 'Turcję', gen: 'Turcji' },
  CA: { acc: 'Kanadę', gen: 'Kanady' },
  US: { acc: 'USA', gen: 'USA' },
  CL: { acc: 'Chile', gen: 'Chile' },
  EC: { acc: 'Ekwador', gen: 'Ekwadoru' },
  BA: { acc: 'Bośnię i Hercegowinę', gen: 'Bośni i Hercegowiny' },
  HU: { acc: 'Węgry', gen: 'Węgier' },
  SK: { acc: 'Słowację', gen: 'Słowacji' },
  RO: { acc: 'Rumunię', gen: 'Rumunii' },
  BG: { acc: 'Bułgarię', gen: 'Bułgarii' },
  GR: { acc: 'Grecję', gen: 'Grecji' },
  IE: { acc: 'Irlandię', gen: 'Irlandii' },
  GH: { acc: 'Ghanę', gen: 'Ghany' },
  MX: { acc: 'Meksyk', gen: 'Meksyku' },
};

const POLISH_NATION_NAME_TO_CODE: Readonly<Record<string, string>> = {
  polska: 'PL',
  wlochy: 'IT',
  włochy: 'IT',
  niemcy: 'DE',
  francja: 'FR',
  hiszpania: 'ES',
  anglia: 'EN',
  brazylia: 'BR',
  argentyna: 'AR',
  portugalia: 'PT',
  holandia: 'NL',
  belgia: 'BE',
  chorwacja: 'HR',
  norwegia: 'NO',
  szwecja: 'SE',
  urugwaj: 'UY',
  kolumbia: 'CO',
  dania: 'DK',
  serbia: 'RS',
  szwajcaria: 'CH',
  austria: 'AT',
  czechy: 'CZ',
  szkocja: 'SC',
  walia: 'WA',
  usa: 'US',
};

const POLISH_TROPHY_FEEDBACK: Readonly<Record<string, { pos: string; neg: string }>> = {
  ucl: { pos: 'zdobył Ligę Mistrzów', neg: 'nie zdobył Ligi Mistrzów' },
  world_cup: { pos: 'został Mistrzem Świata', neg: 'nie został Mistrzem Świata' },
  euro: { pos: 'został Mistrzem Europy', neg: 'nie został Mistrzem Europy' },
  copa_america: { pos: 'zdobył Copa América', neg: 'nie zdobył Copa América' },
  ballon_dor: { pos: 'zdobył Złotą Piłkę', neg: 'nie zdobył Złotej Piłki' },
  premier_league: { pos: 'wygrał Premier League', neg: 'nie wygrał Premier League' },
  la_liga: { pos: 'wygrał La Ligę', neg: 'nie wygrał La Ligi' },
  bundesliga: { pos: 'wygrał Bundesligę', neg: 'nie wygrał Bundesligi' },
  serie_a: { pos: 'wygrał Serie A', neg: 'nie wygrał Serie A' },
};

const ENGLISH_TROPHY_FEEDBACK: Readonly<Record<string, { pos: string; neg: string }>> = {
  ucl: { pos: 'won the Champions League', neg: 'has not won the Champions League' },
  world_cup: { pos: 'won the World Cup', neg: 'has not won the World Cup' },
  euro: { pos: 'won UEFA Euro', neg: 'has not won UEFA Euro' },
  copa_america: { pos: 'won Copa América', neg: 'has not won Copa América' },
  ballon_dor: { pos: "won the Ballon d'Or", neg: "has not won the Ballon d'Or" },
  premier_league: { pos: 'won the Premier League', neg: 'has not won the Premier League' },
  la_liga: { pos: 'won La Liga', neg: 'has not won La Liga' },
  bundesliga: { pos: 'won the Bundesliga', neg: 'has not won the Bundesliga' },
  serie_a: { pos: 'won Serie A', neg: 'has not won Serie A' },
};

const POLISH_POSITION_LABEL: Readonly<Record<string, string>> = {
  GK: 'bramkarz',
  DEF: 'obrońca',
  MID: 'pomocnik',
  FWD: 'napastnik',
};

const ENGLISH_POSITION_LABEL: Readonly<Record<string, string>> = {
  GK: 'goalkeeper',
  DEF: 'defender',
  MID: 'midfielder',
  FWD: 'forward',
};

/**
 * Formats natural, grammatically accurate Polish & English criterion feedback phrases
 * (proper Polish locative/accusative/genitive forms — never "w Bundesliga" or "w La Liga").
 */
export function formatCriterionFeedback(
  criterion: FeedbackCriterionLike,
  options?: { negated?: boolean; lang?: 'pl' | 'en' }
): string {
  const negated = options?.negated ?? false;
  const lang = options?.lang ?? 'pl';
  const labelPl = criterion.labelPl ?? criterion.value;
  const labelEn = criterion.labelEn ?? criterion.value;

  if (lang === 'en') {
    switch (criterion.type) {
      case 'club':
        return negated ? `never played for ${labelEn}` : `played for ${labelEn}`;
      case 'league':
        if (criterion.value === 'Emerytura') {
          return negated ? 'is still an active player' : 'is retired';
        }
        return negated ? `never played in ${labelEn}` : `played in ${labelEn}`;
      case 'nationality':
      case 'nation':
        return negated ? `does not represent ${labelEn}` : `represents ${labelEn}`;
      case 'trophy': {
        const spec = ENGLISH_TROPHY_FEEDBACK[criterion.value];
        if (spec) return negated ? spec.neg : spec.pos;
        return negated ? `has not won ${labelEn}` : `won ${labelEn}`;
      }
      case 'position': {
        const pos = ENGLISH_POSITION_LABEL[criterion.value] ?? labelEn.toLowerCase();
        return negated ? `is not a ${pos}` : `plays as a ${pos}`;
      }
    }
  }

  switch (criterion.type) {
    case 'club': {
      const clubLabel =
        criterion.labelPl ?? SHORT_CLUB_NAMES[criterion.value] ?? GAME_CLUBS[criterion.value]?.name ?? criterion.value;
      if (criterion.value === 'psg' || clubLabel === 'PSG') {
        return negated ? 'nie grał w PSG' : 'grał w PSG';
      }
      return negated ? `nie grał w klubie ${clubLabel}` : `grał w klubie ${clubLabel}`;
    }
    case 'league': {
      if (criterion.value === 'Emerytura') {
        return negated ? 'nadal jest aktywnym piłkarzem' : 'zakończył karierę';
      }
      const locative =
        POLISH_LEAGUE_LOCATIVE[criterion.value] ?? POLISH_LEAGUE_LOCATIVE[labelPl];
      if (locative) {
        return negated ? `nie grał w ${locative}` : `grał w ${locative}`;
      }
      return negated ? `nie grał w lidze ${labelPl}` : `grał w lidze ${labelPl}`;
    }
    case 'nationality':
    case 'nation': {
      const upperCode = criterion.value.trim().toUpperCase();
      const mappedCode =
        POLISH_NATION_CASES[upperCode]
          ? upperCode
          : POLISH_NATION_NAME_TO_CODE[labelPl.trim().toLowerCase()];
      const cases = mappedCode ? POLISH_NATION_CASES[mappedCode] : undefined;
      if (cases) {
        return negated ? `nie reprezentuje ${cases.gen}` : `reprezentuje ${cases.acc}`;
      }
      // Graceful Polish declension fallback for unmapped -ia / -ja / -a countries
      if (/ia$/i.test(labelPl)) {
        const stem = labelPl.slice(0, -1);
        return negated ? `nie reprezentuje ${stem}i` : `reprezentuje ${stem}ę`;
      }
      if (/ja$/i.test(labelPl)) {
        const stem = labelPl.slice(0, -1);
        return negated ? `nie reprezentuje ${stem}i` : `reprezentuje ${stem}ę`;
      }
      return negated ? `nie reprezentuje ${labelPl}` : `reprezentuje ${labelPl}`;
    }
    case 'trophy': {
      const spec = POLISH_TROPHY_FEEDBACK[criterion.value];
      if (spec) return negated ? spec.neg : spec.pos;
      return negated ? `nie zdobył trofeum ${labelPl}` : `zdobył trofeum ${labelPl}`;
    }
    case 'position': {
      const pos = POLISH_POSITION_LABEL[criterion.value] ?? labelPl.toLowerCase();
      return negated ? `nie występuje jako ${pos}` : `występuje jako ${pos}`;
    }
  }
}

/**
 * Explains clearly in 1 concise sentence WHY a guessed footballer did not match BOTH criteria
 * (e.g. "Pau Cubarsí grał w La Lidze (✓), ale nie został Mistrzem Świata (✗).").
 */
export function explainGridMismatch(
  player: GamePlayer,
  row: GridCriterion,
  col: GridCriterion,
  lang: 'pl' | 'en'
): string {
  const rowOk = playerMatchesCriterion(player, row);
  const colOk = playerMatchesCriterion(player, col);

  const okPhrase = (c: GridCriterion): string =>
    formatCriterionFeedback(c, { negated: false, lang });
  const failPhrase = (c: GridCriterion): string =>
    formatCriterionFeedback(c, { negated: true, lang });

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
 * Resolves the effective criteria pool for a given seed & difficulty using canonical `gamesDifficulty.ts` pools:
 * - `easy`: ONLY the 12 mega global clubs (`DIFFICULTY_CLUB_SETS.easy`) + Top 10 nations + Top 5 leagues + Wygrał LM / Mistrz Świata
 * - `medium` (daily): Tier-1 global clubs + Medium nations + Top 5 leagues + Wygrał LM / Mistrz Świata
 * - `medium` (unlimited): Strong European Tier-2 mixed with Tier-1 (`DIFFICULTY_CLUB_SETS.medium`, ZERO Tier-3) + Medium nations/leagues/trophies
 * - `hard`: Deep European Tier-3 + Tier-2 clubs (`DIFFICULTY_CLUB_SETS.hard`) + full nations/leagues/trophies
 */
function getCriteriaPoolForSeed(
  seed: string,
  difficulty: GameDifficulty
): GridCriterion[] {
  if (difficulty === 'easy') {
    return CRITERIA_POOL.filter((c) => {
      if (c.type === 'club') return DIFFICULTY_CLUB_SETS.easy.has(c.value);
      if (c.type === 'league') return DIFFICULTY_LEAGUE_SETS.easy.has(c.value);
      if (c.type === 'nationality') return DIFFICULTY_NATION_SETS.easy.has(c.value);
      return DIFFICULTY_TROPHY_SETS.easy.has(c.value as GameTrophyId);
    });
  }

  if (difficulty === 'medium') {
    const daily = isDailyDateSeed(seed);
    return CRITERIA_POOL.filter((c) => {
      if (c.type === 'club') {
        return daily
          ? TIER_1_CLUB_IDS.has(c.value) && DIFFICULTY_CLUB_SETS.medium.has(c.value)
          : DIFFICULTY_CLUB_SETS.medium.has(c.value);
      }
      if (c.type === 'league') {
        return daily
          ? DIFFICULTY_LEAGUE_SETS.easy.has(c.value)
          : DIFFICULTY_LEAGUE_SETS.medium.has(c.value);
      }
      if (c.type === 'nationality') return DIFFICULTY_NATION_SETS.medium.has(c.value);
      return daily
        ? DIFFICULTY_TROPHY_SETS.easy.has(c.value as GameTrophyId)
        : DIFFICULTY_TROPHY_SETS.medium.has(c.value as GameTrophyId);
    });
  }

  // Hard mode: deep European Tier-3 + Tier-2 clubs + broader nations/leagues/trophies
  return CRITERIA_POOL.filter((c) => {
    if (c.type === 'club') return DIFFICULTY_CLUB_SETS.hard.has(c.value);
    if (c.type === 'league') return DIFFICULTY_LEAGUE_SETS.hard.has(c.value);
    if (c.type === 'nationality') return DIFFICULTY_NATION_SETS.hard.has(c.value);
    return DIFFICULTY_TROPHY_SETS.hard.has(c.value as GameTrophyId);
  });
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

const LEAGUE_TO_COUNTRY_DOMAIN: Readonly<Record<string, string>> = {
  'Premier League': 'EN',
  Championship: 'EN',
  'League One': 'EN',
  'La Liga': 'ES',
  Bundesliga: 'DE',
  '2. Bundesliga': 'DE',
  '3. Liga': 'DE',
  'Serie A': 'IT',
  'Ligue 1': 'FR',
  Ekstraklasa: 'PL',
  '1. Liga': 'PL',
  Eredivisie: 'NL',
  'Primeira Liga': 'PT',
  'Liga Portugal': 'PT',
  'Scottish Premiership': 'SC',
  'Süper Lig': 'TR',
  'Jupiler Pro League': 'BE',
  'Swiss Super League': 'CH',
  'Bundesliga (AT)': 'AT',
  MLS: 'US',
  'Saudi Pro League': 'SA',
  Brasileirão: 'BR',
  'Primera División': 'AR',
};

/**
 * Maps a grid criterion (club, league, or nationality) to its canonical country/league domain
 * (e.g. `club:ac_milan`, `club:inter`, `league:Serie A`, `nat:IT` all map to `'IT'`).
 * International trophies return `null`.
 */
export function getCriterionCountryDomain(criterion: GridCriterion): string | null {
  if (criterion.type === 'nationality') {
    return criterion.value.trim().toUpperCase() || null;
  }
  if (criterion.type === 'league') {
    return LEAGUE_TO_COUNTRY_DOMAIN[criterion.value] ?? criterion.value;
  }
  if (criterion.type === 'club') {
    const lg = getClubLeague(criterion.value);
    if (!lg) return null;
    return LEAGUE_TO_COUNTRY_DOMAIN[lg] ?? lg;
  }
  return null;
}

/**
 * Prevents monotonous / country-clustered or all-country 3×3 grids:
 * - Strictly at most 2 criteria from the same country/league across all 6 headers
 *   (e.g. never AC Milan + Inter + AS Roma, never AC Milan + Inter + Włochy).
 * - Never generates boring all-country grids (at most 2 nationality headers total & at least 2 club headers).
 * - Never places 2 clubs from the same domestic league on BOTH rows and columns alongside that nation.
 */
export function hasValidGridDiversity(
  rows: readonly GridCriterion[],
  cols: readonly GridCriterion[]
): boolean {
  const domainCounts = new Map<string, number>();
  const all = [...rows, ...cols];
  let nationCount = 0;
  let clubCount = 0;
  for (const c of all) {
    if (c.type === 'nationality') nationCount += 1;
    if (c.type === 'club') clubCount += 1;
    const dom = getCriterionCountryDomain(c);
    if (!dom) continue;
    const next = (domainCounts.get(dom) ?? 0) + 1;
    if (next > 2) return false;
    domainCounts.set(dom, next);
  }
  if (nationCount > 2 || clubCount < 2) return false;

  // Also avoid putting 3 clubs from the exact same league or 2 clubs from league X on rows + 2 on cols
  const rowLeagueCounts = new Map<string, number>();
  const colLeagueCounts = new Map<string, number>();
  for (const r of rows) {
    if (r.type === 'club') {
      const lg = getClubLeague(r.value);
      if (lg) rowLeagueCounts.set(lg, (rowLeagueCounts.get(lg) ?? 0) + 1);
    }
  }
  for (const c of cols) {
    if (c.type === 'club') {
      const lg = getClubLeague(c.value);
      if (lg) colLeagueCounts.set(lg, (colLeagueCounts.get(lg) ?? 0) + 1);
    }
  }
  for (const [lg, rCnt] of rowLeagueCounts.entries()) {
    const cCnt = colLeagueCounts.get(lg) ?? 0;
    if (rCnt + cCnt > 2) return false;
  }

  return true;
}

function evaluateBoardCandidates(
  rows: [GridCriterion, GridCriterion, GridCriterion],
  cols: [GridCriterion, GridCriterion, GridCriterion],
  seed: string,
  difficulty: GameDifficulty
): GamePlayer[][] | null {
  if (!hasValidGridDiversity(rows, cols)) return null;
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
 * Curated guaranteed fallback board per difficulty (all Tier-1 clubs, max 1 criterion per country, >= 6 recognizable players per cell).
 */
function buildFallbackBoard(seed: string, difficulty: GameDifficulty): FutbolGridBoard {
  const fallbackRowIds = ['club:real_madrid', 'club:bayern', 'club:chelsea'] as const;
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
 * - Strict country/league diversity (max 2 criteria per country/league on a single board).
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

  for (let attempt = 0; attempt < 360; attempt += 1) {
    const shuffled = seededShuffle(eligiblePool, rng);
    const r0 = shuffled[0];
    if (!r0) break;

    const r0Neighbors = neighbors.get(r0.id) ?? [];

    // Track domain counts incrementally so we never waste attempts on monotonous boards
    const domainCounts = new Map<string, number>();
    const bumpDomain = (c: GridCriterion, delta: number) => {
      const dom = getCriterionCountryDomain(c);
      if (dom) domainCounts.set(dom, (domainCounts.get(dom) ?? 0) + delta);
    };
    const canAddDomain = (c: GridCriterion, maxPerDomain: number): boolean => {
      const dom = getCriterionCountryDomain(c);
      if (!dom) return true;
      return (domainCounts.get(dom) ?? 0) < maxPerDomain;
    };
    bumpDomain(r0, 1);

    // Pick 3 distinct columns from r0's neighbors, keeping variety across types & countries
    const colCandidates = seededShuffle(r0Neighbors, rng);
    const chosenCols: GridCriterion[] = [];
    const colClubLeagues = new Set<string>();
    let colTrophies = 0;
    let colLeagues = 0;
    const maxColDomain = attempt < 180 ? 1 : 2;
    for (const cand of colCandidates) {
      if (cand.id === r0.id) continue;
      if (cand.type === 'trophy' && colTrophies >= 1 && attempt < 260) continue;
      if (cand.type === 'league' && colLeagues >= 2) continue;
      if (!canAddDomain(cand, maxColDomain)) continue;
      if (cand.type === 'club' && attempt < 220) {
        const lg = getClubLeague(cand.value);
        if (lg && colClubLeagues.has(lg)) continue;
      }
      chosenCols.push(cand);
      bumpDomain(cand, 1);
      if (cand.type === 'club') {
        const lg = getClubLeague(cand.value);
        if (lg) colClubLeagues.add(lg);
      }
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
    const rowClubLeagues = new Set<string>();
    if (r0.type === 'club') {
      const lg = getClubLeague(r0.value);
      if (lg) rowClubLeagues.add(lg);
    }
    let rowTrophies = r0.type === 'trophy' ? 1 : 0;
    let rowLeagues = r0.type === 'league' ? 1 : 0;
    for (const cand of validRowCandidates) {
      if (cand.type === 'trophy' && rowTrophies >= 1 && attempt < 260) continue;
      if (cand.type === 'league' && rowLeagues >= 1 && attempt < 260) continue;
      if (!canAddDomain(cand, 2)) continue;
      if (cand.type === 'club' && attempt < 220) {
        const lg = getClubLeague(cand.value);
        if (lg && rowClubLeagues.has(lg)) continue;
      }
      chosenRows.push(cand);
      bumpDomain(cand, 1);
      if (cand.type === 'club') {
        const lg = getClubLeague(cand.value);
        if (lg) rowClubLeagues.add(lg);
      }
      if (cand.type === 'trophy') rowTrophies += 1;
      if (cand.type === 'league') rowLeagues += 1;
      if (chosenRows.length === 3) break;
    }
    if (chosenRows.length < 3) continue;

    const rowsTuple = chosenRows as [GridCriterion, GridCriterion, GridCriterion];
    const colsTuple = chosenCols as [GridCriterion, GridCriterion, GridCriterion];

    if (attempt < 220) {
      const types = new Set([...rowsTuple, ...colsTuple].map((c) => c.type));
      if (types.size < 2) continue;
      // On hard mode, bias toward including at least one Tier-2/3 club or trophy/non-major nation
      if (difficulty === 'hard' && attempt < 150) {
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
