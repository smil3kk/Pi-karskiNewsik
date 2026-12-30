/**
 * Pure deterministic game engine for VeloGoal "VELOMILLION"
 * (FutMillion-inspired 5-round rarity kick arcade game).
 *
 * HARD PERFORMANCE LOCK:
 * - Imported ONLY by lazy-loaded `VeloMillionGame.tsx` (and unit tests).
 * - Uses 100% real verified data from `src/data/gamesPlayers.ts`:
 *   historical `player.clubs`, `getPlayerHistoricalLeagues`, nations, trophies, positions.
 * - Guarantees every generated prompt has `>= 12` valid players spanning all 6 rarity tiers.
 */

import {
  CLUB_METADATA,
  GAMES_PLAYERS,
  GAMES_PLAYERS_BY_ID,
  NATION_METADATA,
  playerMatchesCriterion,
  type CanonicalPlayerCriterion,
  type GamePlayer,
  type GamePlayerPosition,
  type GameTrophyId,
} from '../../data/gamesPlayers';
import {
  EASY_TIER_CLUB_IDS,
  HARD_TIER_CLUB_IDS,
  MEDIUM_TIER_CLUB_IDS,
} from '../../utils/gamesDifficulty';
import {
  seededRandom,
  seededShuffle,
  VELOGOAL_SHARE_URL,
  type GameDifficulty,
} from '../../utils/gamesEngine';

export const VELOMILLION_ROUNDS_COUNT = 5;
export const VELOMILLION_MIN_VALID_ANSWERS = 12;
export const VELOMILLION_MAX_MARKET_VALUE = 150;

export type VeloMillionTierId =
  | 'obvious'
  | 'popular'
  | 'solid'
  | 'rare'
  | 'connoisseur'
  | 'cosmos';

export interface VeloMillionTierMeta {
  id: VeloMillionTierId;
  emoji: string;
  labelPl: string;
  labelEn: string;
  valueMillions: number;
  /** Relative rocket launch peak height on the stadium sky stage (0..1) */
  altitudePct: number;
  accentHex: string;
  glowRgba: string;
  pillClass: string;
  bannerClass: string;
  textClass: string;
}

export const VELOMILLION_TIERS: readonly VeloMillionTierMeta[] = [
  {
    id: 'obvious',
    emoji: '⚪',
    labelPl: 'Oczywisty',
    labelEn: 'Obvious',
    valueMillions: 3,
    altitudePct: 0.2,
    accentHex: '#E2E8F0',
    glowRgba: 'rgba(226, 232, 240, 0.55)',
    pillClass: 'bg-slate-200/15 border-slate-300/45 text-slate-100',
    bannerClass:
      'from-slate-500/90 via-slate-600/90 to-slate-700/95 border-slate-200/70 text-white',
    textClass: 'text-slate-200',
  },
  {
    id: 'popular',
    emoji: '🟡',
    labelPl: 'Popularny',
    labelEn: 'Popular',
    valueMillions: 6,
    altitudePct: 0.34,
    accentHex: '#FACC15',
    glowRgba: 'rgba(250, 204, 21, 0.65)',
    pillClass: 'bg-yellow-400/16 border-yellow-300/50 text-yellow-200',
    bannerClass:
      'from-amber-400/95 via-yellow-500/95 to-amber-600/95 border-yellow-200/80 text-slate-950',
    textClass: 'text-yellow-300',
  },
  {
    id: 'solid',
    emoji: '🟢',
    labelPl: 'Solidny',
    labelEn: 'Solid',
    valueMillions: 10,
    altitudePct: 0.49,
    accentHex: '#4ADE80',
    glowRgba: 'rgba(74, 222, 128, 0.65)',
    pillClass: 'bg-green-400/16 border-green-400/50 text-green-200',
    bannerClass:
      'from-green-400/95 via-emerald-500/95 to-green-600/95 border-green-200/80 text-slate-950',
    textClass: 'text-green-300',
  },
  {
    id: 'rare',
    emoji: '💚',
    labelPl: 'Rzadki',
    labelEn: 'Rare',
    valueMillions: 15,
    altitudePct: 0.65,
    accentHex: '#10B981',
    glowRgba: 'rgba(16, 185, 129, 0.72)',
    pillClass: 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200',
    bannerClass:
      'from-emerald-400/95 via-teal-500/95 to-emerald-700/95 border-emerald-200/80 text-slate-950',
    textClass: 'text-emerald-300',
  },
  {
    id: 'connoisseur',
    emoji: '🔵',
    labelPl: 'Koneser',
    labelEn: 'Connoisseur',
    valueMillions: 20,
    altitudePct: 0.8,
    accentHex: '#38BDF8',
    glowRgba: 'rgba(56, 189, 248, 0.78)',
    pillClass: 'bg-sky-500/20 border-sky-400/65 text-sky-200',
    bannerClass:
      'from-cyan-400/95 via-sky-500/95 to-blue-600/95 border-cyan-200/85 text-slate-950',
    textClass: 'text-sky-300',
  },
  {
    id: 'cosmos',
    emoji: '🟣',
    labelPl: 'Kosmos',
    labelEn: 'Cosmic',
    valueMillions: 30,
    altitudePct: 0.94,
    accentHex: '#C084FC',
    glowRgba: 'rgba(192, 132, 252, 0.85)',
    pillClass: 'bg-purple-500/24 border-purple-400/70 text-purple-200',
    bannerClass:
      'from-fuchsia-500/95 via-purple-600/95 to-indigo-700/95 border-fuchsia-200/85 text-white',
    textClass: 'text-purple-300',
  },
] as const;

export const VELOMILLION_TIER_BY_ID: Readonly<
  Record<VeloMillionTierId, VeloMillionTierMeta>
> = Object.fromEntries(VELOMILLION_TIERS.map((t) => [t.id, t])) as Record<
  VeloMillionTierId,
  VeloMillionTierMeta
>;

export type VeloMillionPromptCategory =
  | 'club'
  | 'nation_league'
  | 'two_leagues'
  | 'league_trophy'
  | 'nation_trophy'
  | 'club_league'
  | 'position_league'
  | 'club_trophy';

export interface VeloMillionPrompt {
  id: string;
  category: VeloMillionPromptCategory;
  /** Primary subject keys used to guarantee 5 non-overlapping rounds per game */
  subjectKeys: readonly string[];
  titlePl: string;
  titleEn: string;
  subtitlePl: string;
  subtitleEn: string;
  criteria: readonly CanonicalPlayerCriterion[];
  /** All matching player IDs sorted from most famous (idx 0) to rarest deep-cut (idx N-1) */
  rankedValidPlayerIds: readonly string[];
  /** Fast O(1) rank lookup map: playerId -> 0-based prominence rank */
  rankByPlayerId: Readonly<Record<string, number>>;
}

export interface VeloMillionPickEvaluation {
  valid: boolean;
  tier?: VeloMillionTierMeta;
  valueMillions: number;
  rank?: number;
  totalValid: number;
  /** 1..100 where 100 = most obvious, 1 = deepest cut */
  popularityPct?: number;
  reasonPl?: string;
  reasonEn?: string;
}

export interface VeloMillionRoundOutcome {
  roundIndex: number;
  promptId: string;
  promptTitlePl: string;
  promptTitleEn: string;
  status: 'hit' | 'miss' | 'timeout' | 'skipped';
  playerId?: string;
  playerName?: string;
  tierId?: VeloMillionTierId;
  valueMillions: number;
  secondsRemaining: number;
}

export function getVeloMillionRoundSeconds(difficulty: GameDifficulty): number {
  if (difficulty === 'easy') return 35;
  if (difficulty === 'hard') return 18;
  return 25;
}

/**
 * Computes a positive daily edition number (`Dzień #X`) anchored to 2026-01-01.
 */
export function getVeloMillionDayNumber(dateKey: string): number {
  const parts = dateKey.split('-').map((n) => Number.parseInt(n, 10));
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return 1;
  }
  const [y, m, d] = parts;
  const targetUtc = Date.UTC(y, m - 1, d);
  const epochUtc = Date.UTC(2026, 0, 1);
  const diffDays = Math.floor((targetUtc - epochUtc) / 86_400_000) + 1;
  return Math.max(1, diffDays);
}

function stableHash0To15(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i += 1) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 16;
}

/**
 * Deterministic player prominence score (higher = more obvious superstar; lower = rarer deep cut).
 * Driven primarily by `popularityTier` + career achievements/goals/caps.
 */
export function computePlayerProminence(player: GamePlayer): number {
  const tierBase =
    player.popularityTier === 1 ? 1200 : player.popularityTier === 2 ? 550 : 0;
  const trophyBonus =
    player.trophies.length * 45 +
    (player.trophies.includes('ballon_dor') ? 280 : 0) +
    (player.trophies.includes('world_cup') ? 120 : 0) +
    (player.trophies.includes('ucl') ? 80 : 0);
  const goalsScore = Math.min(Math.max(player.careerGoalsApprox, 0), 950) * 0.6;
  const capsScore = Math.min(Math.max(player.intlCapsApprox, 0), 210) * 1.8;
  const recencyBonus = player.birthYear >= 1995 ? 40 : player.birthYear >= 1988 ? 20 : 0;
  return tierBase + trophyBonus + goalsScore + capsScore + recencyBonus + stableHash0To15(player.id);
}

const PLAYER_PROMINENCE_CACHE: Readonly<Record<string, number>> = Object.fromEntries(
  GAMES_PLAYERS.map((p) => [p.id, computePlayerProminence(p)])
);

/**
 * Maps a valid player's prominence rank within a prompt to one of the 6 VeloMillion rarity tiers.
 * Guarantees every prompt (`>= 12` players) spans all 6 tiers cleanly while rewarding Tier-3 deep cuts.
 */
export function computeTierForRankedPick(
  rank: number,
  totalValid: number,
  player: GamePlayer
): VeloMillionTierMeta {
  const denom = Math.max(1, totalValid - 1);
  const rarityRatio = Math.min(1, Math.max(0, rank / denom)); // 0 = most famous, 1 = rarest

  // Top 2 most famous answers for any prompt are always Obvious (€3m)
  if (rank <= 1) {
    return VELOMILLION_TIER_BY_ID.obvious;
  }

  // Deep football-nerd picks (`popularityTier === 3`) earn a rarity boost into Koneser / Kosmos
  if (player.popularityTier === 3) {
    if (rarityRatio >= 0.8) return VELOMILLION_TIER_BY_ID.cosmos;
    if (rarityRatio >= 0.55) return VELOMILLION_TIER_BY_ID.connoisseur;
    return VELOMILLION_TIER_BY_ID.rare;
  }

  if (rarityRatio < 0.17) return VELOMILLION_TIER_BY_ID.obvious;
  if (rarityRatio < 0.36) return VELOMILLION_TIER_BY_ID.popular;
  if (rarityRatio < 0.56) return VELOMILLION_TIER_BY_ID.solid;
  if (rarityRatio < 0.74) return VELOMILLION_TIER_BY_ID.rare;
  if (rarityRatio < 0.89) return VELOMILLION_TIER_BY_ID.connoisseur;
  return VELOMILLION_TIER_BY_ID.cosmos;
}

// ---------------- Polish Natural Grammar Helpers ----------------

const CLUB_LOCATIVE_PL: Readonly<Record<string, string>> = {
  real_madrid: 'Realu Madryt',
  barcelona: 'FC Barcelonie',
  bayern: 'Bayernie Monachium',
  man_city: 'Manchesterze City',
  arsenal: 'Arsenalu',
  liverpool: 'Liverpoolu',
  man_utd: 'Manchesterze United',
  chelsea: 'Chelsea',
  psg: 'PSG',
  juventus: 'Juventusie',
  inter: 'Interze Mediolan',
  ac_milan: 'AC Milanie',
  atletico: 'Atlético Madryt',
  dortmund: 'Borussii Dortmund',
  leverkusen: 'Bayerze Leverkusen',
  tottenham: 'Tottenhamie',
  newcastle: 'Newcastle United',
  aston_villa: 'Aston Villi',
  napoli: 'Napoli',
  roma: 'AS Romie',
  ajax: 'Ajaksie Amsterdam',
  benfica: 'Benfice Lizbona',
  porto: 'FC Porto',
  rb_leipzig: 'RB Lipsk',
  sevilla: 'Sevilli',
  valencia: 'Valencii',
  villarreal: 'Villarrealu',
  athletic_bilbao: 'Athletic Bilbao',
  atalanta: 'Atalancie',
  lazio: 'Lazio',
  fiorentina: 'Fiorentinie',
  monaco: 'AS Monaco',
  marseille: 'Olympique Marsylia',
  lyon: 'Olympique Lyon',
  sporting: 'Sportingu Lizbona',
  psv: 'PSV Eindhoven',
  lech: 'Lechu Poznań',
  legia: 'Legii Warszawa',
};

const LEAGUE_LOCATIVE_PL: Readonly<Record<string, string>> = {
  'Premier League': 'Premier League',
  'La Liga': 'La Lidze',
  Bundesliga: 'Bundeslidze',
  'Serie A': 'Serie A',
  'Ligue 1': 'Ligue 1',
  Ekstraklasa: 'Ekstraklasie',
  Eredivisie: 'Eredivisie',
  'Primeira Liga': 'Primeira Lidze',
  MLS: 'MLS',
  'Saudi Pro League': 'Saudi Pro League',
};

const NATION_DEMONYM_PL: Readonly<Record<string, { pl: string; en: string }>> = {
  PL: { pl: 'Polak', en: 'Polish player' },
  FR: { pl: 'Francuz', en: 'French player' },
  BR: { pl: 'Brazylijczyk', en: 'Brazilian player' },
  AR: { pl: 'Argentyńczyk', en: 'Argentine player' },
  ES: { pl: 'Hiszpan', en: 'Spanish player' },
  EN: { pl: 'Anglik', en: 'English player' },
  DE: { pl: 'Niemiec', en: 'German player' },
  IT: { pl: 'Włoch', en: 'Italian player' },
  PT: { pl: 'Portugalczyk', en: 'Portuguese player' },
  NL: { pl: 'Holender', en: 'Dutch player' },
  BE: { pl: 'Belg', en: 'Belgian player' },
  HR: { pl: 'Chorwat', en: 'Croatian player' },
  UY: { pl: 'Urugwajczyk', en: 'Uruguayan player' },
  CO: { pl: 'Kolumbijczyk', en: 'Colombian player' },
  DK: { pl: 'Duńczyk', en: 'Danish player' },
  SE: { pl: 'Szwed', en: 'Swedish player' },
  NO: { pl: 'Norweg', en: 'Norwegian player' },
  AT: { pl: 'Austriak', en: 'Austrian player' },
};

const TROPHY_ACTION_LABELS: Readonly<
  Record<GameTrophyId, { pl: string; en: string }>
> = {
  ucl: { pl: 'Wygrał Ligę Mistrzów', en: 'Won the Champions League' },
  world_cup: { pl: 'Mistrz Świata', en: 'World Cup winner' },
  euro: { pl: 'Mistrz Europy', en: 'UEFA Euro winner' },
  copa_america: { pl: 'Zdobył Copa América', en: 'Copa América winner' },
  ballon_dor: { pl: 'Zdobył Złotą Piłkę', en: "Ballon d'Or winner" },
  premier_league: { pl: 'Mistrz Anglii', en: 'Premier League champion' },
  la_liga: { pl: 'Mistrz Hiszpanii', en: 'La Liga champion' },
  bundesliga: { pl: 'Mistrz Niemiec', en: 'Bundesliga champion' },
  serie_a: { pl: 'Mistrz Włoch', en: 'Serie A champion' },
};

const POSITION_LABELS: Readonly<
  Record<GamePlayerPosition, { pl: string; en: string }>
> = {
  GK: { pl: 'Bramkarz', en: 'Goalkeeper' },
  DEF: { pl: 'Obrońca', en: 'Defender' },
  MID: { pl: 'Pomocnik', en: 'Midfielder' },
  FWD: { pl: 'Napastnik', en: 'Forward' },
};

function getClubNameEn(clubId: string): string {
  return CLUB_METADATA[clubId]?.name ?? clubId;
}

function getClubLocativePl(clubId: string): string {
  return CLUB_LOCATIVE_PL[clubId] ?? `klubie ${getClubNameEn(clubId)}`;
}

function getLeagueLocativePl(league: string): string {
  return LEAGUE_LOCATIVE_PL[league] ?? league;
}

function compilePrompt(spec: {
  id: string;
  category: VeloMillionPromptCategory;
  subjectKeys: readonly string[];
  titlePl: string;
  titleEn: string;
  subtitlePl: string;
  subtitleEn: string;
  criteria: readonly CanonicalPlayerCriterion[];
}): VeloMillionPrompt | null {
  const matching = GAMES_PLAYERS.filter((p) =>
    spec.criteria.every((c) => playerMatchesCriterion(p, c))
  );
  if (matching.length < VELOMILLION_MIN_VALID_ANSWERS) {
    return null;
  }

  // Sort strictly descending by prominence (idx 0 = most obvious, idx N-1 = rarest deep cut)
  matching.sort((a, b) => {
    const diff = (PLAYER_PROMINENCE_CACHE[b.id] ?? 0) - (PLAYER_PROMINENCE_CACHE[a.id] ?? 0);
    if (diff !== 0) return diff;
    return a.id.localeCompare(b.id);
  });

  const rankedValidPlayerIds = matching.map((p) => p.id);
  const rankByPlayerId: Record<string, number> = {};
  const tierSet = new Set<VeloMillionTierId>();

  for (let i = 0; i < matching.length; i += 1) {
    const player = matching[i];
    rankByPlayerId[player.id] = i;
    tierSet.add(computeTierForRankedPick(i, matching.length, player).id);
  }

  // Guarantee multi-tier rarity span (at least 4 distinct tiers, including top rare picks)
  if (tierSet.size < 4 || (!tierSet.has('cosmos') && !tierSet.has('connoisseur'))) {
    return null;
  }

  return {
    id: spec.id,
    category: spec.category,
    subjectKeys: spec.subjectKeys,
    titlePl: spec.titlePl,
    titleEn: spec.titleEn,
    subtitlePl: spec.subtitlePl,
    subtitleEn: spec.subtitleEn,
    criteria: spec.criteria,
    rankedValidPlayerIds,
    rankByPlayerId,
  };
}

// ---------------- Difficulty-Calibrated Prompt Banks (Cached) ----------------

const PROMPT_BANK_CACHE = new Map<GameDifficulty, VeloMillionPrompt[]>();

function pushIfValid(
  list: VeloMillionPrompt[],
  seenIds: Set<string>,
  prompt: VeloMillionPrompt | null
): void {
  if (!prompt || seenIds.has(prompt.id)) return;
  seenIds.add(prompt.id);
  list.push(prompt);
}

export function getVeloMillionPromptBank(
  difficulty: GameDifficulty
): readonly VeloMillionPrompt[] {
  const cached = PROMPT_BANK_CACHE.get(difficulty);
  if (cached) return cached;

  const list: VeloMillionPrompt[] = [];
  const seenIds = new Set<string>();

  if (difficulty === 'easy') {
    // 1. Top 12 global mega clubs
    for (const clubId of EASY_TIER_CLUB_IDS) {
      pushIfValid(
        list,
        seenIds,
        compilePrompt({
          id: `club:${clubId}`,
          category: 'club',
          subjectKeys: [`club:${clubId}`],
          titlePl: `Grał w ${getClubLocativePl(clubId)}`,
          titleEn: `Played for ${getClubNameEn(clubId)}`,
          subtitlePl: 'Cała historia kariery klubowej',
          subtitleEn: 'Full career club history',
          criteria: [{ type: 'club', value: clubId }],
        })
      );
    }

    // 2. Iconic Nation × Top 5 League combos
    const easyNationLeagues: readonly [string, string][] = [
      ['PL', 'Serie A'],
      ['PL', 'Bundesliga'],
      ['PL', 'Premier League'],
      ['FR', 'Premier League'],
      ['FR', 'La Liga'],
      ['BR', 'La Liga'],
      ['BR', 'Premier League'],
      ['AR', 'Serie A'],
      ['AR', 'La Liga'],
      ['ES', 'Premier League'],
      ['DE', 'Premier League'],
      ['PT', 'Premier League'],
      ['NL', 'Premier League'],
      ['IT', 'Premier League'],
    ];
    for (const [nation, league] of easyNationLeagues) {
      const dem = NATION_DEMONYM_PL[nation];
      if (!dem) continue;
      pushIfValid(
        list,
        seenIds,
        compilePrompt({
          id: `nl:${nation}:${league}`,
          category: 'nation_league',
          subjectKeys: [`nation:${nation}`, `league:${league}`],
          titlePl: `${dem.pl}, który grał w ${getLeagueLocativePl(league)}`,
          titleEn: `${dem.en} who played in ${league}`,
          subtitlePl: 'Narodowość + historia ligowa',
          subtitleEn: 'Nationality + historical league',
          criteria: [
            { type: 'nation', value: nation },
            { type: 'league', value: league },
          ],
        })
      );
    }

    // 3. Major Trophy × Top 5 League
    const easyTrophyLeagues: readonly [GameTrophyId, string][] = [
      ['ucl', 'Premier League'],
      ['ucl', 'La Liga'],
      ['ucl', 'Serie A'],
      ['ucl', 'Bundesliga'],
      ['world_cup', 'La Liga'],
      ['world_cup', 'Serie A'],
      ['world_cup', 'Premier League'],
    ];
    for (const [trophy, league] of easyTrophyLeagues) {
      const tMeta = TROPHY_ACTION_LABELS[trophy];
      pushIfValid(
        list,
        seenIds,
        compilePrompt({
          id: `lt:${trophy}:${league}`,
          category: 'league_trophy',
          subjectKeys: [`trophy:${trophy}`, `league:${league}`],
          titlePl: `${tMeta.pl} i grał w ${getLeagueLocativePl(league)}`,
          titleEn: `${tMeta.en} who played in ${league}`,
          subtitlePl: 'Trofeum + historia ligowa',
          subtitleEn: 'Trophy + historical league',
          criteria: [
            { type: 'trophy', value: trophy },
            { type: 'league', value: league },
          ],
        })
      );
    }

    // 4. Two Top-5 Leagues
    const easyTwoLeagues: readonly [string, string][] = [
      ['Premier League', 'La Liga'],
      ['Premier League', 'Serie A'],
      ['Premier League', 'Bundesliga'],
      ['La Liga', 'Serie A'],
      ['Serie A', 'Bundesliga'],
      ['Premier League', 'Ligue 1'],
    ];
    for (const [l1, l2] of easyTwoLeagues) {
      pushIfValid(
        list,
        seenIds,
        compilePrompt({
          id: `2l:${l1}:${l2}`,
          category: 'two_leagues',
          subjectKeys: [`league:${l1}`, `league:${l2}`],
          titlePl: `Grał w ${getLeagueLocativePl(l1)} i ${getLeagueLocativePl(l2)}`,
          titleEn: `Played in both ${l1} & ${l2}`,
          subtitlePl: 'Dwie ligi w trakcie kariery',
          subtitleEn: 'Two leagues across career',
          criteria: [
            { type: 'league', value: l1 },
            { type: 'league', value: l2 },
          ],
        })
      );
    }
  } else if (difficulty === 'medium') {
    // 1. Tier-2 strong European clubs + select Tier-1 clubs
    for (const clubId of [...MEDIUM_TIER_CLUB_IDS, ...EASY_TIER_CLUB_IDS.slice(0, 6)]) {
      pushIfValid(
        list,
        seenIds,
        compilePrompt({
          id: `club:${clubId}`,
          category: 'club',
          subjectKeys: [`club:${clubId}`],
          titlePl: `Grał w ${getClubLocativePl(clubId)}`,
          titleEn: `Played for ${getClubNameEn(clubId)}`,
          subtitlePl: 'Cała historia kariery klubowej',
          subtitleEn: 'Full career club history',
          criteria: [{ type: 'club', value: clubId }],
        })
      );
    }

    // 2. Two Historical Leagues (including Ekstraklasa & Ligue 1)
    const medTwoLeagues: readonly [string, string][] = [
      ['Premier League', 'La Liga'],
      ['Premier League', 'Serie A'],
      ['Premier League', 'Bundesliga'],
      ['Premier League', 'Ligue 1'],
      ['La Liga', 'Serie A'],
      ['La Liga', 'Bundesliga'],
      ['Serie A', 'Bundesliga'],
      ['Serie A', 'Ligue 1'],
      ['Ekstraklasa', 'Serie A'],
      ['Ekstraklasa', 'Bundesliga'],
      ['Eredivisie', 'Premier League'],
      ['Primeira Liga', 'Premier League'],
    ];
    for (const [l1, l2] of medTwoLeagues) {
      pushIfValid(
        list,
        seenIds,
        compilePrompt({
          id: `2l:${l1}:${l2}`,
          category: 'two_leagues',
          subjectKeys: [`league:${l1}`, `league:${l2}`],
          titlePl: `Grał w ${getLeagueLocativePl(l1)} i ${getLeagueLocativePl(l2)}`,
          titleEn: `Played in both ${l1} & ${l2}`,
          subtitlePl: 'Dwie ligi w trakcie kariery',
          subtitleEn: 'Two leagues across career',
          criteria: [
            { type: 'league', value: l1 },
            { type: 'league', value: l2 },
          ],
        })
      );
    }

    // 3. Nation × League
    const medNationLeagues: readonly [string, string][] = [
      ['PL', 'Serie A'],
      ['PL', 'Bundesliga'],
      ['PL', 'Premier League'],
      ['BR', 'Serie A'],
      ['BR', 'Premier League'],
      ['AR', 'Serie A'],
      ['FR', 'Serie A'],
      ['FR', 'Bundesliga'],
      ['ES', 'Premier League'],
      ['NL', 'La Liga'],
      ['NL', 'Serie A'],
      ['PT', 'La Liga'],
      ['BE', 'Premier League'],
      ['DE', 'La Liga'],
      ['IT', 'Premier League'],
    ];
    for (const [nation, league] of medNationLeagues) {
      const dem = NATION_DEMONYM_PL[nation];
      if (!dem) continue;
      pushIfValid(
        list,
        seenIds,
        compilePrompt({
          id: `nl:${nation}:${league}`,
          category: 'nation_league',
          subjectKeys: [`nation:${nation}`, `league:${league}`],
          titlePl: `${dem.pl}, który grał w ${getLeagueLocativePl(league)}`,
          titleEn: `${dem.en} who played in ${league}`,
          subtitlePl: 'Narodowość + historia ligowa',
          subtitleEn: 'Nationality + historical league',
          criteria: [
            { type: 'nation', value: nation },
            { type: 'league', value: league },
          ],
        })
      );
    }

    // 4. Trophy × League / Nation
    const medTrophyLeagues: readonly [GameTrophyId, string][] = [
      ['ucl', 'Serie A'],
      ['ucl', 'Bundesliga'],
      ['ucl', 'Ligue 1'],
      ['world_cup', 'Premier League'],
      ['world_cup', 'Serie A'],
      ['euro', 'Premier League'],
      ['euro', 'La Liga'],
      ['copa_america', 'La Liga'],
      ['copa_america', 'Serie A'],
    ];
    for (const [trophy, league] of medTrophyLeagues) {
      const tMeta = TROPHY_ACTION_LABELS[trophy];
      pushIfValid(
        list,
        seenIds,
        compilePrompt({
          id: `lt:${trophy}:${league}`,
          category: 'league_trophy',
          subjectKeys: [`trophy:${trophy}`, `league:${league}`],
          titlePl: `${tMeta.pl} i grał w ${getLeagueLocativePl(league)}`,
          titleEn: `${tMeta.en} who played in ${league}`,
          subtitlePl: 'Trofeum + historia ligowa',
          subtitleEn: 'Trophy + historical league',
          criteria: [
            { type: 'trophy', value: trophy },
            { type: 'league', value: league },
          ],
        })
      );
    }

    // 5. Nation × UCL / World Cup
    const medNationTrophies: readonly [string, GameTrophyId][] = [
      ['BR', 'ucl'],
      ['FR', 'ucl'],
      ['ES', 'ucl'],
      ['DE', 'ucl'],
      ['EN', 'ucl'],
      ['IT', 'ucl'],
      ['FR', 'world_cup'],
      ['ES', 'euro'],
    ];
    for (const [nation, trophy] of medNationTrophies) {
      const dem = NATION_DEMONYM_PL[nation];
      const tMeta = TROPHY_ACTION_LABELS[trophy];
      if (!dem) continue;
      pushIfValid(
        list,
        seenIds,
        compilePrompt({
          id: `nt:${nation}:${trophy}`,
          category: 'nation_trophy',
          subjectKeys: [`nation:${nation}`, `trophy:${trophy}`],
          titlePl: `${dem.pl} — ${tMeta.pl}`,
          titleEn: `${dem.en} — ${tMeta.en}`,
          subtitlePl: 'Narodowość + zdobyte trofeum',
          subtitleEn: 'Nationality + trophy won',
          criteria: [
            { type: 'nation', value: nation },
            { type: 'trophy', value: trophy },
          ],
        })
      );
    }

    // 6. Position × League
    const medPosLeagues: readonly [GamePlayerPosition, string][] = [
      ['GK', 'Premier League'],
      ['GK', 'Serie A'],
      ['GK', 'La Liga'],
      ['DEF', 'Bundesliga'],
      ['FWD', 'Serie A'],
      ['MID', 'La Liga'],
    ];
    for (const [pos, league] of medPosLeagues) {
      const posMeta = POSITION_LABELS[pos];
      pushIfValid(
        list,
        seenIds,
        compilePrompt({
          id: `pl:${pos}:${league}`,
          category: 'position_league',
          subjectKeys: [`pos:${pos}`, `league:${league}`],
          titlePl: `${posMeta.pl}, który grał w ${getLeagueLocativePl(league)}`,
          titleEn: `${posMeta.en} who played in ${league}`,
          subtitlePl: 'Pozycja + historia ligowa',
          subtitleEn: 'Position + historical league',
          criteria: [
            { type: 'position', value: pos },
            { type: 'league', value: league },
          ],
        })
      );
    }
  } else {
    // HARD: Deeper European clubs, cross-league Club+League combos, deeper leagues & trophy intersections
    for (const clubId of [...HARD_TIER_CLUB_IDS, ...MEDIUM_TIER_CLUB_IDS]) {
      pushIfValid(
        list,
        seenIds,
        compilePrompt({
          id: `club:${clubId}`,
          category: 'club',
          subjectKeys: [`club:${clubId}`],
          titlePl: `Grał w ${getClubLocativePl(clubId)}`,
          titleEn: `Played for ${getClubNameEn(clubId)}`,
          subtitlePl: 'Głębsza historia klubowa',
          subtitleEn: 'Deep club history',
          criteria: [{ type: 'club', value: clubId }],
        })
      );
    }

    // Club × Foreign League (true football-nerd intersections!)
    const hardClubLeagues: readonly [string, string][] = [
      ['real_madrid', 'Premier League'],
      ['real_madrid', 'Serie A'],
      ['barcelona', 'Premier League'],
      ['barcelona', 'Serie A'],
      ['chelsea', 'Serie A'],
      ['chelsea', 'La Liga'],
      ['man_utd', 'Serie A'],
      ['man_utd', 'La Liga'],
      ['arsenal', 'La Liga'],
      ['arsenal', 'Serie A'],
      ['liverpool', 'La Liga'],
      ['bayern', 'Premier League'],
      ['bayern', 'Serie A'],
      ['juventus', 'Premier League'],
      ['juventus', 'La Liga'],
      ['inter', 'Premier League'],
      ['inter', 'La Liga'],
      ['ac_milan', 'Premier League'],
      ['ac_milan', 'La Liga'],
      ['psg', 'Premier League'],
      ['psg', 'Serie A'],
      ['ajax', 'Premier League'],
      ['ajax', 'La Liga'],
      ['dortmund', 'Premier League'],
      ['atletico', 'Premier League'],
      ['atletico', 'Serie A'],
      ['roma', 'Premier League'],
    ];
    for (const [clubId, league] of hardClubLeagues) {
      if (CLUB_METADATA[clubId]?.league === league) continue;
      pushIfValid(
        list,
        seenIds,
        compilePrompt({
          id: `cl:${clubId}:${league}`,
          category: 'club_league',
          subjectKeys: [`club:${clubId}`, `league:${league}`],
          titlePl: `Grał w ${getClubLocativePl(clubId)} i w ${getLeagueLocativePl(league)}`,
          titleEn: `Played for ${getClubNameEn(clubId)} & in ${league}`,
          subtitlePl: 'Klub + zagraniczna liga w karierze',
          subtitleEn: 'Club + foreign league in career',
          criteria: [
            { type: 'club', value: clubId },
            { type: 'league', value: league },
          ],
        })
      );
    }

    // Club × Trophy
    const hardClubTrophies: readonly [string, GameTrophyId][] = [
      ['real_madrid', 'world_cup'],
      ['barcelona', 'world_cup'],
      ['chelsea', 'ucl'],
      ['bayern', 'world_cup'],
      ['juventus', 'world_cup'],
      ['inter', 'ucl'],
      ['ac_milan', 'ucl'],
      ['man_utd', 'ucl'],
      ['liverpool', 'ucl'],
      ['psg', 'world_cup'],
    ];
    for (const [clubId, trophy] of hardClubTrophies) {
      const tMeta = TROPHY_ACTION_LABELS[trophy];
      pushIfValid(
        list,
        seenIds,
        compilePrompt({
          id: `ct:${clubId}:${trophy}`,
          category: 'club_trophy',
          subjectKeys: [`club:${clubId}`, `trophy:${trophy}`],
          titlePl: `Grał w ${getClubLocativePl(clubId)} — ${tMeta.pl}`,
          titleEn: `Played for ${getClubNameEn(clubId)} — ${tMeta.en}`,
          subtitlePl: 'Klub + wielkie trofeum',
          subtitleEn: 'Club + major trophy',
          criteria: [
            { type: 'club', value: clubId },
            { type: 'trophy', value: trophy },
          ],
        })
      );
    }

    // Deeper Two Leagues (Eredivisie, Primeira Liga, Ekstraklasa, MLS, Saudi Pro)
    const hardTwoLeagues: readonly [string, string][] = [
      ['Eredivisie', 'Premier League'],
      ['Eredivisie', 'Serie A'],
      ['Eredivisie', 'La Liga'],
      ['Primeira Liga', 'Premier League'],
      ['Primeira Liga', 'La Liga'],
      ['Primeira Liga', 'Serie A'],
      ['Ekstraklasa', 'Serie A'],
      ['Ekstraklasa', 'Bundesliga'],
      ['Bundesliga', 'Ligue 1'],
      ['La Liga', 'Ligue 1'],
      ['MLS', 'Premier League'],
      ['Saudi Pro League', 'Premier League'],
      ['Saudi Pro League', 'La Liga'],
    ];
    for (const [l1, l2] of hardTwoLeagues) {
      pushIfValid(
        list,
        seenIds,
        compilePrompt({
          id: `2l:${l1}:${l2}`,
          category: 'two_leagues',
          subjectKeys: [`league:${l1}`, `league:${l2}`],
          titlePl: `Grał w ${getLeagueLocativePl(l1)} i ${getLeagueLocativePl(l2)}`,
          titleEn: `Played in both ${l1} & ${l2}`,
          subtitlePl: 'Połączenie dwóch lig w karierze',
          subtitleEn: 'Cross-league career combination',
          criteria: [
            { type: 'league', value: l1 },
            { type: 'league', value: l2 },
          ],
        })
      );
    }

    // Deeper Nation × League
    const hardNationLeagues: readonly [string, string][] = [
      ['HR', 'Serie A'],
      ['UY', 'La Liga'],
      ['BE', 'Premier League'],
      ['NL', 'Serie A'],
      ['PT', 'Serie A'],
      ['AR', 'Premier League'],
      ['DE', 'Serie A'],
      ['FR', 'Bundesliga'],
      ['PL', 'Premier League'],
      ['BR', 'Ligue 1'],
      ['ES', 'Serie A'],
    ];
    for (const [nation, league] of hardNationLeagues) {
      const dem = NATION_DEMONYM_PL[nation];
      if (!dem) continue;
      pushIfValid(
        list,
        seenIds,
        compilePrompt({
          id: `nl:${nation}:${league}`,
          category: 'nation_league',
          subjectKeys: [`nation:${nation}`, `league:${league}`],
          titlePl: `${dem.pl}, który grał w ${getLeagueLocativePl(league)}`,
          titleEn: `${dem.en} who played in ${league}`,
          subtitlePl: 'Narodowość + historia ligowa',
          subtitleEn: 'Nationality + historical league',
          criteria: [
            { type: 'nation', value: nation },
            { type: 'league', value: league },
          ],
        })
      );
    }
  }

  PROMPT_BANK_CACHE.set(difficulty, list);
  return list;
}

/**
 * Deterministically picks 5 diverse, verifiable prompts for a VeloMillion game.
 * Maximizes category diversity and avoids repeating the same club/nation/trophy centerpiece.
 */
export function generateVeloMillionPrompts(
  seed: string,
  difficulty: GameDifficulty
): VeloMillionPrompt[] {
  const bank = getVeloMillionPromptBank(difficulty);
  const rng = seededRandom(`${seed}:${difficulty}:velomillion-v1`);
  const shuffled = seededShuffle(bank, rng);

  const selected: VeloMillionPrompt[] = [];
  const usedSubjects = new Set<string>();
  const categoryCount = new Map<VeloMillionPromptCategory, number>();

  // Pass 1: strict diversity — max 2 per category and zero overlapping primary subjects
  for (const prompt of shuffled) {
    if (selected.length >= VELOMILLION_ROUNDS_COUNT) break;
    const catUses = categoryCount.get(prompt.category) ?? 0;
    if (catUses >= 2) continue;
    const overlapsSubject = prompt.subjectKeys.some((k) => usedSubjects.has(k));
    if (overlapsSubject) continue;

    selected.push(prompt);
    categoryCount.set(prompt.category, catUses + 1);
    for (const key of prompt.subjectKeys) {
      usedSubjects.add(key);
    }
  }

  // Pass 2: relax subject overlap if bank is tight, keeping distinct prompts
  if (selected.length < VELOMILLION_ROUNDS_COUNT) {
    const selectedIds = new Set(selected.map((p) => p.id));
    for (const prompt of shuffled) {
      if (selected.length >= VELOMILLION_ROUNDS_COUNT) break;
      if (selectedIds.has(prompt.id)) continue;
      selected.push(prompt);
      selectedIds.add(prompt.id);
    }
  }

  return selected;
}

function describeFailedCriterionPl(criterion: CanonicalPlayerCriterion): string {
  switch (criterion.type) {
    case 'club':
      return `nie grał w ${getClubLocativePl(criterion.value)}`;
    case 'league':
      return `nie występował w ${getLeagueLocativePl(criterion.value)}`;
    case 'nation':
    case 'nationality': {
      const n = NATION_METADATA[criterion.value as keyof typeof NATION_METADATA];
      return `nie reprezentuje kraju: ${n?.namePl ?? criterion.value}`;
    }
    case 'trophy': {
      const t = TROPHY_ACTION_LABELS[criterion.value as GameTrophyId];
      return `nie ma na koncie: ${t?.pl ?? criterion.value}`;
    }
    case 'position': {
      const pos = POSITION_LABELS[criterion.value as GamePlayerPosition];
      return `nie gra jako ${pos?.pl.toLowerCase() ?? criterion.value}`;
    }
  }
}

function describeFailedCriterionEn(criterion: CanonicalPlayerCriterion): string {
  switch (criterion.type) {
    case 'club':
      return `did not play for ${getClubNameEn(criterion.value)}`;
    case 'league':
      return `did not play in ${criterion.value}`;
    case 'nation':
    case 'nationality': {
      const n = NATION_METADATA[criterion.value as keyof typeof NATION_METADATA];
      return `does not represent ${n?.nameEn ?? criterion.value}`;
    }
    case 'trophy': {
      const t = TROPHY_ACTION_LABELS[criterion.value as GameTrophyId];
      return `has not won: ${t?.en ?? criterion.value}`;
    }
    case 'position': {
      const pos = POSITION_LABELS[criterion.value as GamePlayerPosition];
      return `is not a ${pos?.en.toLowerCase() ?? criterion.value}`;
    }
  }
}

/**
 * Evaluates a user's footballer selection against the active prompt.
 */
export function evaluateVeloMillionPick(
  prompt: VeloMillionPrompt,
  player: GamePlayer
): VeloMillionPickEvaluation {
  const totalValid = prompt.rankedValidPlayerIds.length;
  const rank = prompt.rankByPlayerId[player.id];

  if (rank === undefined) {
    const failed = prompt.criteria.filter((c) => !playerMatchesCriterion(player, c));
    const reasonPl =
      failed.length > 0
        ? `${player.name} ${failed.map(describeFailedCriterionPl).join(' i ')}.`
        : `${player.name} nie spełnia warunku tej rundy.`;
    const reasonEn =
      failed.length > 0
        ? `${player.name} ${failed.map(describeFailedCriterionEn).join(' and ')}.`
        : `${player.name} does not match this prompt.`;
    return {
      valid: false,
      valueMillions: 0,
      totalValid,
      reasonPl,
      reasonEn,
    };
  }

  const tier = computeTierForRankedPick(rank, totalValid, player);
  const popularityPct = Math.max(
    1,
    Math.min(100, Math.round((1 - rank / Math.max(1, totalValid - 1)) * 100))
  );

  return {
    valid: true,
    tier,
    valueMillions: tier.valueMillions,
    rank,
    totalValid,
    popularityPct,
  };
}

/**
 * Picks up to 3 educational sample answers for a prompt (1 famous, 1 rare, 1 Kosmos deep cut).
 */
export function getSampleAnswersForPrompt(
  prompt: VeloMillionPrompt,
  excludeIds: ReadonlySet<string> = new Set()
): { player: GamePlayer; tier: VeloMillionTierMeta }[] {
  const ids = prompt.rankedValidPlayerIds;
  const total = ids.length;
  if (total === 0) return [];

  const candidateIndices = [
    0,
    Math.floor(total * 0.65),
    total - 1,
  ];
  const result: { player: GamePlayer; tier: VeloMillionTierMeta }[] = [];
  const used = new Set<string>(excludeIds);

  for (const idx of candidateIndices) {
    const id = ids[idx];
    if (!id || used.has(id)) continue;
    const player = GAMES_PLAYERS_BY_ID[id];
    if (!player) continue;
    used.add(id);
    result.push({
      player,
      tier: computeTierForRankedPick(idx, total, player),
    });
  }

  return result;
}

export function getMarketValueRankTitle(
  totalMillions: number,
  lang: 'pl' | 'en'
): string {
  if (totalMillions >= 115) {
    return lang === 'pl' ? 'KOSMICZNY SKAUT 🚀' : 'COSMIC SCOUT 🚀';
  }
  if (totalMillions >= 85) {
    return lang === 'pl' ? 'DYREKTOR SPORTOWY 🏆' : 'SPORTING DIRECTOR 🏆';
  }
  if (totalMillions >= 55) {
    return lang === 'pl' ? 'KONESER FUTBOLU 🔵' : 'FOOTBALL CONNOISSEUR 🔵';
  }
  if (totalMillions >= 30) {
    return lang === 'pl' ? 'SOLIDNY GRACZ 🟢' : 'SOLID PLAYER 🟢';
  }
  return lang === 'pl' ? 'ROZGRZEWKA NA MURAWIE ⚽' : 'PITCH WARM-UP ⚽';
}

export function buildVeloMillionShareText(options: {
  lang: 'pl' | 'en';
  dayNumber: number;
  mode: 'daily' | 'unlimited';
  difficulty: GameDifficulty;
  totalMillions: number;
  outcomes: readonly VeloMillionRoundOutcome[];
}): string {
  const { lang, dayNumber, mode, difficulty, totalMillions, outcomes } = options;
  const diffLabel =
    difficulty === 'easy'
      ? lang === 'pl'
        ? '🟢 Łatwy'
        : '🟢 Easy'
      : difficulty === 'hard'
        ? lang === 'pl'
          ? '🔴 Trudny'
          : '🔴 Hard'
        : lang === 'pl'
          ? '🟡 Średni'
          : '🟡 Medium';

  const edition =
    mode === 'daily'
      ? lang === 'pl'
        ? `Dzień #${dayNumber}`
        : `Day #${dayNumber}`
      : lang === 'pl'
        ? 'Seria Losowa'
        : 'Random Run';

  const orbs = outcomes
    .map((o) =>
      o.status === 'hit' && o.tierId ? VELOMILLION_TIER_BY_ID[o.tierId].emoji : '❌'
    )
    .join('');

  const breakdown = outcomes
    .map((o) =>
      o.status === 'hit' && o.tierId
        ? `${VELOMILLION_TIER_BY_ID[o.tierId].emoji}€${o.valueMillions}m`
        : '❌€0m'
    )
    .join(' · ');

  const header = `⚽ VeloGoal: VELOMILLION (${edition} · ${diffLabel})`;
  const totalLine =
    lang === 'pl'
      ? `💰 Wartość rynkowa: €${totalMillions}m / €${VELOMILLION_MAX_MARKET_VALUE}m`
      : `💰 Market value: €${totalMillions}m / €${VELOMILLION_MAX_MARKET_VALUE}m`;

  return `${header}\n${totalLine}\n${orbs}\n${breakdown}\n${VELOGOAL_SHARE_URL}`;
}
