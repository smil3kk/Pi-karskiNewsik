/**
 * Unified Verified Men's Footballers Database Entry Point for VeloGoal Games Hub.
 *
 * HARD PERFORMANCE LOCK:
 * - Lives strictly inside lazy-loaded game chunks (React.lazy via GamesHubView).
 * - Imports modular league/region rosters from `src/data/players/*`.
 * - Pre-normalizes search tokens and 1/2-char prefix buckets once on module load
 *   for < 1ms mobile autocomplete across 900+ verified men's footballers.
 */

import {
  buildPlayersFromTuples,
  CLUB_METADATA,
  GAME_CLUBS,
  GAME_TROPHY_LABELS,
  getClubLeague,
  getClubTier,
  getPlayerAge,
  NATION_METADATA,
  TIER_1_CLUB_IDS,
  TIER_2_CLUB_IDS,
  type ClubMetadata,
  type ClubTier,
  type CompactPlayerTuple,
  type GameClubMeta,
  type GamePlayer,
  type GamePlayerNationality,
  type GamePlayerPosition,
  type GameTrophyId,
  type NationCode,
  type NationMetadata,
  type PopularityTier,
} from './players/types';
import { PREMIER_LEAGUE_PLAYERS } from './players/premierLeaguePlayers';
import { LA_LIGA_PLAYERS } from './players/laLigaPlayers';
import { BUNDESLIGA_PLAYERS } from './players/bundesligaPlayers';
import { SERIE_A_PLAYERS } from './players/serieAPlayers';
import { LIGUE1_AND_EUROPE_PLAYERS } from './players/ligue1AndEuropePlayers';
import { POLISH_AND_WORLD_PLAYERS } from './players/polishAndWorldPlayers';
import { CULT_ICONS_PLAYERS } from './players/cultIconsPlayers';

import {
  isTransparentCutoutPhotoUrl,
  PLAYER_PHOTOS_MAP,
} from './players/playerPhotosMap';

export {
  CLUB_METADATA,
  GAME_CLUBS,
  GAME_TROPHY_LABELS,
  getClubLeague,
  getClubTier,
  getPlayerAge,
  isTransparentCutoutPhotoUrl,
  NATION_METADATA,
  PLAYER_PHOTOS_MAP,
  TIER_1_CLUB_IDS,
  TIER_2_CLUB_IDS,
  type ClubMetadata,
  type ClubTier,
  type GameClubMeta,
  type GamePlayer,
  type GamePlayerNationality,
  type GamePlayerPosition,
  type GameTrophyId,
  type NationCode,
  type NationMetadata,
  type PopularityTier,
};

const ALL_RAW_TUPLES: readonly CompactPlayerTuple[] = [
  ...POLISH_AND_WORLD_PLAYERS,
  ...PREMIER_LEAGUE_PLAYERS,
  ...LA_LIGA_PLAYERS,
  ...BUNDESLIGA_PLAYERS,
  ...SERIE_A_PLAYERS,
  ...LIGUE1_AND_EUROPE_PLAYERS,
  ...CULT_ICONS_PLAYERS,
];

function buildDeduplicatedPlayers(tuples: readonly CompactPlayerTuple[]): GamePlayer[] {
  const seen = new Set<string>();
  const uniqueTuples: CompactPlayerTuple[] = [];
  for (const tuple of tuples) {
    const id = tuple[0];
    if (seen.has(id)) continue;
    seen.add(id);
    uniqueTuples.push(tuple);
  }
  return buildPlayersFromTuples(uniqueTuples);
}

export const GAMES_PLAYERS: GamePlayer[] = buildDeduplicatedPlayers(ALL_RAW_TUPLES);

export const GAMES_PLAYERS_COUNT = GAMES_PLAYERS.length;

export const GAMES_PLAYERS_BY_ID: Record<string, GamePlayer> = Object.fromEntries(
  GAMES_PLAYERS.map((p) => [p.id, p])
);

function canonicalizeLeagueName(league: string): string {
  const trimmed = league.trim();
  if (trimmed === 'Liga Portugal') return 'Primeira Liga';
  return trimmed;
}

const HISTORICAL_LEAGUES_CACHE = new WeakMap<GamePlayer, string[]>();

/**
 * Returns the deduplicated union of EVERY league a footballer has played in:
 *  (a) `CLUB_METADATA[clubId].league` (and extra club leagues) for EVERY club in `player.clubs`
 *  (b) `player.currentLeague` (if not `'Emerytura'`).
 */
export function getPlayerHistoricalLeagues(player: GamePlayer): string[] {
  const cached = HISTORICAL_LEAGUES_CACHE.get(player);
  if (cached) return cached;

  const leagues = new Set<string>();
  for (const clubId of player.clubs) {
    const lg = CLUB_METADATA[clubId]?.league ?? getClubLeague(clubId);
    if (lg) {
      leagues.add(canonicalizeLeagueName(lg));
    }
  }
  if (player.currentLeague && player.currentLeague !== 'Emerytura') {
    leagues.add(canonicalizeLeagueName(player.currentLeague));
  }

  const list = Array.from(leagues);
  HISTORICAL_LEAGUES_CACHE.set(player, list);
  return list;
}

export type CanonicalCriterionType =
  | 'league'
  | 'club'
  | 'nation'
  | 'nationality'
  | 'trophy'
  | 'position';

export interface CanonicalPlayerCriterion {
  type: CanonicalCriterionType;
  value: string;
}

const CLUB_ID_ALIASES: Readonly<Record<string, string>> = {
  as_roma: 'roma',
  fc_barcelona: 'barcelona',
  inter_milan: 'inter',
  bayern_munich: 'bayern',
  borussia_dortmund: 'dortmund',
  paris_saint_germain: 'psg',
  manchester_city: 'man_city',
  manchester_united: 'man_utd',
  atletico_madrid: 'atletico',
  athletic: 'athletic_bilbao',
};

/**
 * Single canonical matcher used across Siatka 3×3, Bingo 4×4, Sprint, Connections & Link.
 * Always evaluates full career club & historical league history (never currentLeague-only!).
 */
export function playerMatchesCriterion(
  player: GamePlayer,
  criterion: CanonicalPlayerCriterion
): boolean {
  switch (criterion.type) {
    case 'league': {
      const target = canonicalizeLeagueName(criterion.value);
      if (target === 'Emerytura') {
        return player.currentLeague === 'Emerytura';
      }
      return getPlayerHistoricalLeagues(player).includes(target);
    }
    case 'club': {
      const canonicalClub = CLUB_ID_ALIASES[criterion.value] ?? criterion.value;
      return player.clubs.includes(canonicalClub);
    }
    case 'nation':
    case 'nationality': {
      const raw = criterion.value.trim();
      if (!raw) return false;
      if (player.nationality.code.toUpperCase() === raw.toUpperCase()) return true;
      if (player.nationality.flag === raw) return true;
      const normTarget = normalizePlayerQuery(raw);
      return (
        normalizePlayerQuery(player.nationality.namePl) === normTarget ||
        normalizePlayerQuery(player.nationality.nameEn) === normTarget
      );
    }
    case 'trophy':
      return player.trophies.includes(criterion.value as GameTrophyId);
    case 'position':
      return player.position === (criterion.value as GamePlayerPosition);
  }
}

/**
 * Normalizes strings for diacritic-insensitive Polish/European football search.
 * Explicitly maps Polish `ł` and other non-decomposing Latin characters.
 */
export function normalizePlayerQuery(input: string): string {
  return input
    .replace(/[łŁ]/g, 'l')
    .replace(/[øØ]/g, 'o')
    .replace(/[đĐ]/g, 'd')
    .replace(/[ıİ]/g, 'i')
    .replace(/ß/g, 'ss')
    .replace(/[æÆ]/g, 'ae')
    .replace(/[œŒ]/g, 'oe')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function collapseDoubleLetters(str: string): string {
  return str.replace(/([a-z0-9])\1+/g, '$1');
}

const ED_BUF_A = new Int32Array(64);
const ED_BUF_B = new Int32Array(64);

function editDistanceBounded(a: string, b: string, maxDist: number): number {
  const al = a.length;
  const bl = b.length;
  if (Math.abs(al - bl) > maxDist) return maxDist + 1;
  if (a === b) return 0;
  if (bl >= 64) return maxDist + 1;

  let prev = ED_BUF_A;
  let curr = ED_BUF_B;
  for (let j = 0; j <= bl; j += 1) prev[j] = j;

  for (let i = 1; i <= al; i += 1) {
    curr[0] = i;
    let rowMin = curr[0];
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= bl; j += 1) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      const val = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }
  return prev[bl];
}

/**
 * Canonical football nicknames & fan shortcuts for instant <1ms autocomplete discovery.
 * Keys are normalized lowercase queries; values are prioritized player IDs.
 */
export const PLAYER_NICKNAME_SHORTCUTS: Readonly<Record<string, readonly string[]>> = {
  lewy: ['robert_lewandowski'],
  rl9: ['robert_lewandowski'],
  cr7: ['cristiano_ronaldo'],
  cr: ['cristiano_ronaldo'],
  'el bicho': ['cristiano_ronaldo'],
  r9: ['ronaldo_nazario'],
  fenomeno: ['ronaldo_nazario'],
  'il fenomeno': ['ronaldo_nazario'],
  r10: ['ronaldinho'],
  dinho: ['ronaldinho'],
  gaucho: ['ronaldinho'],
  lm10: ['lionel_messi'],
  leo: ['lionel_messi'],
  'la pulga': ['lionel_messi'],
  kdb: ['kevin_de_bruyne'],
  vini: ['vinicius_junior'],
  'vini jr': ['vinicius_junior'],
  vvd: ['virgil_van_dijk'],
  taa: ['trent_alexander_arnold'],
  ibra: ['zlatan_ibrahimovic'],
  kuba: ['jakub_blaszczykowski'],
  szczesny: ['wojciech_szczesny'],
  tek: ['wojciech_szczesny'],
  costa: ['douglas_costa', 'diego_costa', 'rui_costa', 'diogo_costa'],
  dc11: ['douglas_costa'],
  kb9: ['karim_benzema'],
  njr: ['neymar'],
  zizou: ['zinedine_zidane'],
  kun: ['sergio_aguero'],
  gigi: ['gianluigi_buffon', 'gianluigi_donnarumma'],
  pippo: ['filippo_inzaghi'],
  'el nino': ['fernando_torres'],
  'el pistolero': ['luis_suarez'],
  kvara: ['khvicha_kvaratskhelia'],
  kpb: ['kevin_prince_boateng'],
  hba: ['hatem_ben_arfa'],
  swp: ['shaun_wright_phillips'],
  zielu: ['piotr_zielinski'],
  krycha: ['grzegorz_krychowiak'],
  piszczu: ['lukasz_piszczek'],
  grosik: ['kamil_grosicki'],
  peszkin: ['slawomir_peszko'],
  zibi: ['zbigniew_boniek'],
  fabian: ['lukasz_fabianski'],
  beres: ['bartosz_bereszynski'],
  pato: ['alexandre_pato'],
  chicharito: ['javier_hernandez'],
  'mo salah': ['mohamed_salah'],
  fede: ['federico_valverde', 'federico_chiesa'],
  bellingol: ['jude_bellingham'],
  cama: ['eduardo_camavinga'],
};

const NICKNAMES_BY_PLAYER_ID = new Map<string, string[]>();
for (const [nickname, ids] of Object.entries(PLAYER_NICKNAME_SHORTCUTS)) {
  const normNick = normalizePlayerQuery(nickname);
  if (!normNick) continue;
  for (const playerId of ids) {
    let list = NICKNAMES_BY_PLAYER_ID.get(playerId);
    if (!list) {
      list = [];
      NICKNAMES_BY_PLAYER_ID.set(playerId, list);
    }
    if (!list.includes(normNick)) list.push(normNick);
  }
}

interface IndexedPlayer {
  idx: number;
  player: GamePlayer;
  normName: string;
  collapsedName: string;
  tokens: string[];
  collapsedTokens: string[];
  aliasesNorm: string[];
  aliasesCollapsed: string[];
  prominence: number;
}

const SEARCH_INDEX: IndexedPlayer[] = GAMES_PLAYERS.map((player, idx) => {
  const normName = normalizePlayerQuery(player.name);
  const extraNicknames = NICKNAMES_BY_PLAYER_ID.get(player.id) ?? [];
  const aliasesNorm = Array.from(
    new Set(
      [normName, ...player.aliases.map(normalizePlayerQuery), ...extraNicknames].filter(Boolean)
    )
  );
  const tokenSet = new Set<string>();
  for (const text of aliasesNorm) {
    for (const tok of text.split(' ')) {
      if (tok) tokenSet.add(tok);
    }
  }
  const tokens = Array.from(tokenSet);
  const tierBoost = (4 - player.popularityTier) * 180;
  return {
    idx,
    player,
    normName,
    collapsedName: collapseDoubleLetters(normName),
    tokens,
    collapsedTokens: tokens.map(collapseDoubleLetters),
    aliasesNorm,
    aliasesCollapsed: aliasesNorm.map(collapseDoubleLetters),
    prominence:
      tierBoost +
      player.careerGoalsApprox +
      player.intlCapsApprox * 2 +
      player.trophies.length * 45,
  };
});

const SEARCH_INDEX_BY_ID = new Map<string, IndexedPlayer>(
  SEARCH_INDEX.map((entry) => [entry.player.id, entry])
);

// Pre-sorted 1-char & 2-char prefix buckets built once on module load for <1ms keystrokes
const PREFIX_1_BUCKETS = new Map<string, IndexedPlayer[]>();
const PREFIX_2_BUCKETS = new Map<string, IndexedPlayer[]>();

function addToBucket(map: Map<string, IndexedPlayer[]>, key: string, entry: IndexedPlayer): void {
  let list = map.get(key);
  if (!list) {
    list = [];
    map.set(key, list);
  }
  // Entries are inserted in ascending `idx`, so checking the last element guarantees O(1) dedup
  if (list.length === 0 || list[list.length - 1].idx !== entry.idx) {
    list.push(entry);
  }
}

for (const entry of SEARCH_INDEX) {
  const keys1 = new Set<string>();
  const keys2 = new Set<string>();
  const allStrings = [
    ...entry.tokens,
    ...entry.collapsedTokens,
    ...entry.aliasesNorm,
    ...entry.aliasesCollapsed,
  ];
  for (const s of allStrings) {
    if (!s) continue;
    keys1.add(s[0]);
    if (s.length >= 2) keys2.add(s.slice(0, 2));
  }
  for (const k1 of keys1) addToBucket(PREFIX_1_BUCKETS, k1, entry);
  for (const k2 of keys2) addToBucket(PREFIX_2_BUCKETS, k2, entry);
}

function scoreEntryFast(
  entry: IndexedPlayer,
  normQuery: string,
  collapsedQuery: string,
  queryTokens: string[],
  allowFuzzy: boolean
): number {
  if (entry.normName === normQuery || entry.aliasesNorm.includes(normQuery)) {
    return 1000;
  }
  if (entry.tokens.some((tok) => tok === normQuery)) {
    return 940;
  }
  if (entry.tokens.some((tok) => tok.startsWith(normQuery))) {
    return 880;
  }
  if (entry.aliasesNorm.some((al) => al.startsWith(normQuery))) {
    return 850;
  }
  if (entry.aliasesNorm.some((al) => al.includes(normQuery))) {
    return 720;
  }
  if (
    collapsedQuery.length >= 3 &&
    (entry.collapsedTokens.some((tok) => tok.startsWith(collapsedQuery)) ||
      entry.aliasesCollapsed.some((al) => al.startsWith(collapsedQuery)))
  ) {
    return 650;
  }
  if (
    collapsedQuery.length >= 3 &&
    entry.aliasesCollapsed.some((al) => al.includes(collapsedQuery))
  ) {
    return 560;
  }
  if (
    queryTokens.length > 1 &&
    queryTokens.every((qt) => {
      const cqt = collapseDoubleLetters(qt);
      return (
        entry.tokens.some((t) => t.startsWith(qt)) ||
        entry.collapsedTokens.some((t) => t.startsWith(cqt))
      );
    })
  ) {
    return 520;
  }
  if (allowFuzzy && normQuery.length >= 4) {
    const maxDist = normQuery.length >= 7 ? 2 : 1;
    let bestDist = maxDist + 1;
    for (const tok of entry.tokens) {
      if (tok.length + maxDist < normQuery.length) continue;
      const slice = tok.length > normQuery.length + 1 ? tok.slice(0, normQuery.length) : tok;
      const d = editDistanceBounded(normQuery, slice, maxDist);
      if (d < bestDist) bestDist = d;
      if (bestDist === 1) break;
    }
    if (bestDist <= maxDist) {
      return bestDist === 1 ? 380 : 280;
    }
  }
  return 0;
}

/**
 * Blazing-fast (< 1ms) diacritic-insensitive, nickname-aware & typo-tolerant player autocomplete search.
 * Uses direct nickname shortcuts + pre-normalized 1/2-char prefix buckets before optional bounded edit-distance fallback.
 * Handles famous nicknames ("lewy", "cr7", "r9", "kdb", "vini", "vvd", "taa", "ibra", "dinho", "kuba", "costa"),
 * Polish letters ("szczesny", "blaszczykowski"), prefixes ("lewan"), and mobile typos ("mbape", "haland").
 */
export function searchPlayers(query: string, limit = 8): GamePlayer[] {
  const safeLimit = Math.max(1, Math.min(limit, 50));
  const normQuery = normalizePlayerQuery(query);
  if (!normQuery) return [];

  const collapsedQuery = collapseDoubleLetters(normQuery);
  const queryTokens = normQuery.split(' ').filter(Boolean);
  const firstToken = queryTokens[0] ?? normQuery;

  const scored: { item: IndexedPlayer; score: number }[] = [];
  const scoredIds = new Set<number>();

  // Stage 0: direct famous football nickname shortcuts (guaranteed top placement)
  const shortcutIds = PLAYER_NICKNAME_SHORTCUTS[normQuery];
  if (shortcutIds) {
    for (let i = 0; i < shortcutIds.length; i += 1) {
      const entry = SEARCH_INDEX_BY_ID.get(shortcutIds[i]);
      if (entry && !scoredIds.has(entry.idx)) {
        scored.push({ item: entry, score: 1100 - i });
        scoredIds.add(entry.idx);
      }
    }
  }

  // Stage 1: ultra-fast indexed prefix bucket lookup (typically inspects ~15-65 entries)
  const candidateMap = new Map<number, IndexedPlayer>();
  const addBucket = (list?: IndexedPlayer[]) => {
    if (!list) return;
    for (let i = 0; i < list.length; i += 1) {
      const e = list[i];
      if (!scoredIds.has(e.idx)) {
        candidateMap.set(e.idx, e);
      }
    }
  };

  if (firstToken.length === 1) {
    addBucket(PREFIX_1_BUCKETS.get(firstToken));
  } else {
    addBucket(PREFIX_2_BUCKETS.get(firstToken.slice(0, 2)));
    const collapsedFirst = collapseDoubleLetters(firstToken);
    if (collapsedFirst.length >= 2 && collapsedFirst.slice(0, 2) !== firstToken.slice(0, 2)) {
      addBucket(PREFIX_2_BUCKETS.get(collapsedFirst.slice(0, 2)));
    }
  }

  for (const entry of candidateMap.values()) {
    const score = scoreEntryFast(entry, normQuery, collapsedQuery, queryTokens, false);
    if (score > 0) {
      scored.push({ item: entry, score });
      scoredIds.add(entry.idx);
    }
  }

  // Stage 2: run substring/multi-token scan if needed, and bounded Levenshtein ONLY on true misses
  if (scored.length === 0) {
    const allowFuzzy = normQuery.length >= 4;
    for (let i = 0; i < SEARCH_INDEX.length; i += 1) {
      const entry = SEARCH_INDEX[i];
      if (scoredIds.has(entry.idx)) continue;
      const score = scoreEntryFast(entry, normQuery, collapsedQuery, queryTokens, allowFuzzy);
      if (score > 0) {
        scored.push({ item: entry, score });
        scoredIds.add(entry.idx);
      }
    }
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.item.prominence !== a.item.prominence) {
      return b.item.prominence - a.item.prominence;
    }
    return a.item.player.name.localeCompare(b.item.player.name, 'pl');
  });

  return scored.slice(0, safeLimit).map((s) => s.item.player);
}
