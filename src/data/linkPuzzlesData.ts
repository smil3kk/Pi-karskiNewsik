/**
 * Curated & Verified 5-Teammates Puzzles for VeloGoal Link (Futbol11-style visual tree).
 *
 * STRICT PERFORMANCE & INTEGRITY RULES:
 * - Lazy-only data module: imported ONLY inside `src/components/games/LinkGame.tsx`
 *   so the homepage & hub bundles gain 0 bytes.
 * - Every single puzzle uses 100% real-life verified overlapping club teammates
 *   ordered from trickier (#1) to most obvious (#5).
 * - Also provides a deterministic fallback generator from `GAMES_PLAYERS` enforcing
 *   shared club + overlapping birth-year window (<= 11 years).
 */

import {
  GAME_CLUBS,
  GAMES_PLAYERS,
  GAMES_PLAYERS_BY_ID,
  PLAYER_PHOTOS_MAP,
  type GamePlayer,
} from './gamesPlayers';
import {
  filterPlayersByDifficulty,
} from '../utils/gamesDifficulty';
import {
  seededRandom,
  type GameDifficulty,
} from '../utils/gamesEngine';

export interface LinkTeammateClue {
  playerId: string;
  /** Canonical club ID where the target and this teammate genuinely played together. */
  sharedClubId: string;
}

export interface CuratedFiveTeammatesPuzzle {
  id: string;
  difficulty: GameDifficulty;
  targetPlayerId: string;
  /** Strictly 5 real overlapping teammates ordered from trickier (#1) to most obvious (#5). */
  teammates: readonly [
    LinkTeammateClue,
    LinkTeammateClue,
    LinkTeammateClue,
    LinkTeammateClue,
    LinkTeammateClue,
  ];
}

export interface ResolvedTeammateSlot {
  index: number; // 1..5
  player: GamePlayer;
  sharedClubId: string;
  sharedClubName: string;
}

export interface FiveTeammatesPuzzle {
  id: string;
  difficulty: GameDifficulty;
  targetPlayer: GamePlayer;
  teammates: readonly [
    ResolvedTeammateSlot,
    ResolvedTeammateSlot,
    ResolvedTeammateSlot,
    ResolvedTeammateSlot,
    ResolvedTeammateSlot,
  ];
  isCurated: boolean;
}

/**
 * 48 hand-verified iconic 5-teammates puzzles (16 Easy, 16 Medium, 16 Hard).
 * Every single (target, teammate, sharedClubId) triple represents real overlapping seasons
 * at that exact club, ordered from trickier (#1) to most iconic/obvious (#5).
 */
export const CURATED_LINK_PUZZLES: readonly CuratedFiveTeammatesPuzzle[] = [
  // ============================================================================
  // 🟢 EASY — 16 Global Superstars
  // ============================================================================
  {
    id: 'link_easy_cristiano_ronaldo',
    difficulty: 'easy',
    targetPlayerId: 'cristiano_ronaldo',
    teammates: [
      { playerId: 'patrice_evra', sharedClubId: 'man_utd' },
      { playerId: 'wojciech_szczesny', sharedClubId: 'juventus' },
      { playerId: 'wayne_rooney', sharedClubId: 'man_utd' },
      { playerId: 'luka_modric', sharedClubId: 'real_madrid' },
      { playerId: 'karim_benzema', sharedClubId: 'real_madrid' },
    ],
  },
  {
    id: 'link_easy_lionel_messi',
    difficulty: 'easy',
    targetPlayerId: 'lionel_messi',
    teammates: [
      { playerId: 'ronaldinho', sharedClubId: 'barcelona' },
      { playerId: 'achraf_hakimi', sharedClubId: 'psg' },
      { playerId: 'kylian_mbappe', sharedClubId: 'psg' },
      { playerId: 'neymar', sharedClubId: 'barcelona' },
      { playerId: 'luis_suarez', sharedClubId: 'barcelona' },
    ],
  },
  {
    id: 'link_easy_robert_lewandowski',
    difficulty: 'easy',
    targetPlayerId: 'robert_lewandowski',
    teammates: [
      { playerId: 'ilkay_gundogan', sharedClubId: 'dortmund' },
      { playerId: 'lukasz_piszczek', sharedClubId: 'dortmund' },
      { playerId: 'arjen_robben', sharedClubId: 'bayern' },
      { playerId: 'lamine_yamal', sharedClubId: 'barcelona' },
      { playerId: 'thomas_muller', sharedClubId: 'bayern' },
    ],
  },
  {
    id: 'link_easy_kylian_mbappe',
    difficulty: 'easy',
    targetPlayerId: 'kylian_mbappe',
    teammates: [
      { playerId: 'kamil_glik', sharedClubId: 'monaco' },
      { playerId: 'fabinho', sharedClubId: 'monaco' },
      { playerId: 'gianluigi_donnarumma', sharedClubId: 'psg' },
      { playerId: 'neymar', sharedClubId: 'psg' },
      { playerId: 'vinicius_junior', sharedClubId: 'real_madrid' },
    ],
  },
  {
    id: 'link_easy_neymar',
    difficulty: 'easy',
    targetPlayerId: 'neymar',
    teammates: [
      { playerId: 'dani_alves', sharedClubId: 'barcelona' },
      { playerId: 'marco_verratti', sharedClubId: 'psg' },
      { playerId: 'andres_iniesta', sharedClubId: 'barcelona' },
      { playerId: 'luis_suarez', sharedClubId: 'barcelona' },
      { playerId: 'lionel_messi', sharedClubId: 'barcelona' },
    ],
  },
  {
    id: 'link_easy_erling_haaland',
    difficulty: 'easy',
    targetPlayerId: 'erling_haaland',
    teammates: [
      { playerId: 'achraf_hakimi', sharedClubId: 'dortmund' },
      { playerId: 'jadon_sancho', sharedClubId: 'dortmund' },
      { playerId: 'jude_bellingham', sharedClubId: 'dortmund' },
      { playerId: 'phil_foden', sharedClubId: 'man_city' },
      { playerId: 'kevin_de_bruyne', sharedClubId: 'man_city' },
    ],
  },
  {
    id: 'link_easy_kevin_de_bruyne',
    difficulty: 'easy',
    targetPlayerId: 'kevin_de_bruyne',
    teammates: [
      { playerId: 'eden_hazard', sharedClubId: 'chelsea' },
      { playerId: 'ivan_perisic', sharedClubId: 'wolfsburg' },
      { playerId: 'sergio_aguero', sharedClubId: 'man_city' },
      { playerId: 'rodri', sharedClubId: 'man_city' },
      { playerId: 'erling_haaland', sharedClubId: 'man_city' },
    ],
  },
  {
    id: 'link_easy_luka_modric',
    difficulty: 'easy',
    targetPlayerId: 'luka_modric',
    teammates: [
      { playerId: 'gareth_bale', sharedClubId: 'tottenham' },
      { playerId: 'casemiro', sharedClubId: 'real_madrid' },
      { playerId: 'sergio_ramos', sharedClubId: 'real_madrid' },
      { playerId: 'karim_benzema', sharedClubId: 'real_madrid' },
      { playerId: 'toni_kroos', sharedClubId: 'real_madrid' },
    ],
  },
  {
    id: 'link_easy_mohamed_salah',
    difficulty: 'easy',
    targetPlayerId: 'mohamed_salah',
    teammates: [
      { playerId: 'wojciech_szczesny', sharedClubId: 'roma' },
      { playerId: 'francesco_totti', sharedClubId: 'roma' },
      { playerId: 'roberto_firmino', sharedClubId: 'liverpool' },
      { playerId: 'sadio_mane', sharedClubId: 'liverpool' },
      { playerId: 'virgil_van_dijk', sharedClubId: 'liverpool' },
    ],
  },
  {
    id: 'link_easy_virgil_van_dijk',
    difficulty: 'easy',
    targetPlayerId: 'virgil_van_dijk',
    teammates: [
      { playerId: 'dusan_tadic', sharedClubId: 'southampton' },
      { playerId: 'jan_bednarek', sharedClubId: 'southampton' },
      { playerId: 'trent_alexander_arnold', sharedClubId: 'liverpool' },
      { playerId: 'alisson_becker', sharedClubId: 'liverpool' },
      { playerId: 'mohamed_salah', sharedClubId: 'liverpool' },
    ],
  },
  {
    id: 'link_easy_jude_bellingham',
    difficulty: 'easy',
    targetPlayerId: 'jude_bellingham',
    teammates: [
      { playerId: 'mats_hummels', sharedClubId: 'dortmund' },
      { playerId: 'marco_reus', sharedClubId: 'dortmund' },
      { playerId: 'erling_haaland', sharedClubId: 'dortmund' },
      { playerId: 'federico_valverde', sharedClubId: 'real_madrid' },
      { playerId: 'vinicius_junior', sharedClubId: 'real_madrid' },
    ],
  },
  {
    id: 'link_easy_karim_benzema',
    difficulty: 'easy',
    targetPlayerId: 'karim_benzema',
    teammates: [
      { playerId: 'hugo_lloris', sharedClubId: 'lyon' },
      { playerId: 'ngolo_kante', sharedClubId: 'al_ittihad' },
      { playerId: 'marcelo', sharedClubId: 'real_madrid' },
      { playerId: 'vinicius_junior', sharedClubId: 'real_madrid' },
      { playerId: 'cristiano_ronaldo', sharedClubId: 'real_madrid' },
    ],
  },
  {
    id: 'link_easy_harry_kane',
    difficulty: 'easy',
    targetPlayerId: 'harry_kane',
    teammates: [
      { playerId: 'kyle_walker', sharedClubId: 'tottenham' },
      { playerId: 'christian_eriksen', sharedClubId: 'tottenham' },
      { playerId: 'hugo_lloris', sharedClubId: 'tottenham' },
      { playerId: 'jamal_musiala', sharedClubId: 'bayern' },
      { playerId: 'heung_min_son', sharedClubId: 'tottenham' },
    ],
  },
  {
    id: 'link_easy_antoine_griezmann',
    difficulty: 'easy',
    targetPlayerId: 'antoine_griezmann',
    teammates: [
      { playerId: 'lionel_messi', sharedClubId: 'barcelona' },
      { playerId: 'diego_godin', sharedClubId: 'atletico' },
      { playerId: 'luis_suarez', sharedClubId: 'atletico' },
      { playerId: 'koke', sharedClubId: 'atletico' },
      { playerId: 'jan_oblak', sharedClubId: 'atletico' },
    ],
  },
  {
    id: 'link_easy_vinicius_junior',
    difficulty: 'easy',
    targetPlayerId: 'vinicius_junior',
    teammates: [
      { playerId: 'gareth_bale', sharedClubId: 'real_madrid' },
      { playerId: 'casemiro', sharedClubId: 'real_madrid' },
      { playerId: 'karim_benzema', sharedClubId: 'real_madrid' },
      { playerId: 'rodrygo', sharedClubId: 'real_madrid' },
      { playerId: 'jude_bellingham', sharedClubId: 'real_madrid' },
    ],
  },
  {
    id: 'link_easy_luis_suarez',
    difficulty: 'easy',
    targetPlayerId: 'luis_suarez',
    teammates: [
      { playerId: 'steven_gerrard', sharedClubId: 'liverpool' },
      { playerId: 'raheem_sterling', sharedClubId: 'liverpool' },
      { playerId: 'jan_oblak', sharedClubId: 'atletico' },
      { playerId: 'sergio_busquets', sharedClubId: 'barcelona' },
      { playerId: 'lionel_messi', sharedClubId: 'barcelona' },
    ],
  },

  // ============================================================================
  // 🟡 MEDIUM — 16 Strong European & Polish Stars
  // ============================================================================
  {
    id: 'link_med_wojciech_szczesny',
    difficulty: 'medium',
    targetPlayerId: 'wojciech_szczesny',
    teammates: [
      { playerId: 'robin_van_persie', sharedClubId: 'arsenal' },
      { playerId: 'mohamed_salah', sharedClubId: 'roma' },
      { playerId: 'cristiano_ronaldo', sharedClubId: 'juventus' },
      { playerId: 'giorgio_chiellini', sharedClubId: 'juventus' },
      { playerId: 'robert_lewandowski', sharedClubId: 'barcelona' },
    ],
  },
  {
    id: 'link_med_piotr_zielinski',
    difficulty: 'medium',
    targetPlayerId: 'piotr_zielinski',
    teammates: [
      { playerId: 'dries_mertens', sharedClubId: 'napoli' },
      { playerId: 'kalidou_koulibaly', sharedClubId: 'napoli' },
      { playerId: 'victor_osimhen', sharedClubId: 'napoli' },
      { playerId: 'khvicha_kvaratskhelia', sharedClubId: 'napoli' },
      { playerId: 'lautaro_martinez', sharedClubId: 'inter' },
    ],
  },
  {
    id: 'link_med_jakub_blaszczykowski',
    difficulty: 'medium',
    targetPlayerId: 'jakub_blaszczykowski',
    teammates: [
      { playerId: 'pierre_emerick_aubameyang', sharedClubId: 'dortmund' },
      { playerId: 'mats_hummels', sharedClubId: 'dortmund' },
      { playerId: 'marco_reus', sharedClubId: 'dortmund' },
      { playerId: 'lukasz_piszczek', sharedClubId: 'dortmund' },
      { playerId: 'robert_lewandowski', sharedClubId: 'dortmund' },
    ],
  },
  {
    id: 'link_med_grzegorz_krychowiak',
    difficulty: 'medium',
    targetPlayerId: 'grzegorz_krychowiak',
    teammates: [
      { playerId: 'jonny_evans', sharedClubId: 'west_brom' },
      { playerId: 'carlos_bacca', sharedClubId: 'sevilla' },
      { playerId: 'ever_banega', sharedClubId: 'sevilla' },
      { playerId: 'edinson_cavani', sharedClubId: 'psg' },
      { playerId: 'angel_di_maria', sharedClubId: 'psg' },
    ],
  },
  {
    id: 'link_med_kamil_glik',
    difficulty: 'medium',
    targetPlayerId: 'kamil_glik',
    teammates: [
      { playerId: 'matteo_darmian', sharedClubId: 'torino' },
      { playerId: 'ciro_immobile', sharedClubId: 'torino' },
      { playerId: 'fabinho', sharedClubId: 'monaco' },
      { playerId: 'bernardo_silva', sharedClubId: 'monaco' },
      { playerId: 'kylian_mbappe', sharedClubId: 'monaco' },
    ],
  },
  {
    id: 'link_med_zlatan_ibrahimovic',
    difficulty: 'medium',
    targetPlayerId: 'zlatan_ibrahimovic',
    teammates: [
      { playerId: 'patrick_vieira', sharedClubId: 'inter' },
      { playerId: 'gerard_pique', sharedClubId: 'barcelona' },
      { playerId: 'paul_pogba', sharedClubId: 'man_utd' },
      { playerId: 'thiago_silva', sharedClubId: 'psg' },
      { playerId: 'rafael_leao', sharedClubId: 'ac_milan' },
    ],
  },
  {
    id: 'link_med_angel_di_maria',
    difficulty: 'medium',
    targetPlayerId: 'angel_di_maria',
    teammates: [
      { playerId: 'wayne_rooney', sharedClubId: 'man_utd' },
      { playerId: 'wojciech_szczesny', sharedClubId: 'juventus' },
      { playerId: 'cristiano_ronaldo', sharedClubId: 'real_madrid' },
      { playerId: 'kylian_mbappe', sharedClubId: 'psg' },
      { playerId: 'lionel_messi', sharedClubId: 'psg' },
    ],
  },
  {
    id: 'link_med_toni_kroos',
    difficulty: 'medium',
    targetPlayerId: 'toni_kroos',
    teammates: [
      { playerId: 'arturo_vidal', sharedClubId: 'leverkusen' },
      { playerId: 'manuel_neuer', sharedClubId: 'bayern' },
      { playerId: 'arjen_robben', sharedClubId: 'bayern' },
      { playerId: 'cristiano_ronaldo', sharedClubId: 'real_madrid' },
      { playerId: 'luka_modric', sharedClubId: 'real_madrid' },
    ],
  },
  {
    id: 'link_med_sergio_ramos',
    difficulty: 'medium',
    targetPlayerId: 'sergio_ramos',
    teammates: [
      { playerId: 'achraf_hakimi', sharedClubId: 'psg' },
      { playerId: 'iker_casillas', sharedClubId: 'real_madrid' },
      { playerId: 'lionel_messi', sharedClubId: 'psg' },
      { playerId: 'marcelo', sharedClubId: 'real_madrid' },
      { playerId: 'cristiano_ronaldo', sharedClubId: 'real_madrid' },
    ],
  },
  {
    id: 'link_med_eden_hazard',
    difficulty: 'medium',
    targetPlayerId: 'eden_hazard',
    teammates: [
      { playerId: 'didier_drogba', sharedClubId: 'chelsea' },
      { playerId: 'mohamed_salah', sharedClubId: 'chelsea' },
      { playerId: 'ngolo_kante', sharedClubId: 'chelsea' },
      { playerId: 'thibaut_courtois', sharedClubId: 'chelsea' },
      { playerId: 'karim_benzema', sharedClubId: 'real_madrid' },
    ],
  },
  {
    id: 'link_med_gareth_bale',
    difficulty: 'medium',
    targetPlayerId: 'gareth_bale',
    teammates: [
      { playerId: 'hugo_lloris', sharedClubId: 'tottenham' },
      { playerId: 'heung_min_son', sharedClubId: 'tottenham' },
      { playerId: 'luka_modric', sharedClubId: 'real_madrid' },
      { playerId: 'karim_benzema', sharedClubId: 'real_madrid' },
      { playerId: 'cristiano_ronaldo', sharedClubId: 'real_madrid' },
    ],
  },
  {
    id: 'link_med_bernardo_silva',
    difficulty: 'medium',
    targetPlayerId: 'bernardo_silva',
    teammates: [
      { playerId: 'kamil_glik', sharedClubId: 'monaco' },
      { playerId: 'kylian_mbappe', sharedClubId: 'monaco' },
      { playerId: 'david_silva', sharedClubId: 'man_city' },
      { playerId: 'ruben_dias', sharedClubId: 'man_city' },
      { playerId: 'kevin_de_bruyne', sharedClubId: 'man_city' },
    ],
  },
  {
    id: 'link_med_lautaro_martinez',
    difficulty: 'medium',
    targetPlayerId: 'lautaro_martinez',
    teammates: [
      { playerId: 'ivan_perisic', sharedClubId: 'inter' },
      { playerId: 'achraf_hakimi', sharedClubId: 'inter' },
      { playerId: 'romelu_lukaku', sharedClubId: 'inter' },
      { playerId: 'nicolo_barella', sharedClubId: 'inter' },
      { playerId: 'marcus_thuram', sharedClubId: 'inter' },
    ],
  },
  {
    id: 'link_med_bruno_fernandes',
    difficulty: 'medium',
    targetPlayerId: 'bruno_fernandes',
    teammates: [
      { playerId: 'raphinha', sharedClubId: 'sporting' },
      { playerId: 'edinson_cavani', sharedClubId: 'man_utd' },
      { playerId: 'cristiano_ronaldo', sharedClubId: 'man_utd' },
      { playerId: 'casemiro', sharedClubId: 'man_utd' },
      { playerId: 'marcus_rashford', sharedClubId: 'man_utd' },
    ],
  },
  {
    id: 'link_med_achraf_hakimi',
    difficulty: 'medium',
    targetPlayerId: 'achraf_hakimi',
    teammates: [
      { playerId: 'cristiano_ronaldo', sharedClubId: 'real_madrid' },
      { playerId: 'marco_reus', sharedClubId: 'dortmund' },
      { playerId: 'lautaro_martinez', sharedClubId: 'inter' },
      { playerId: 'lionel_messi', sharedClubId: 'psg' },
      { playerId: 'kylian_mbappe', sharedClubId: 'psg' },
    ],
  },
  {
    id: 'link_med_ousmane_dembele',
    difficulty: 'medium',
    targetPlayerId: 'ousmane_dembele',
    teammates: [
      { playerId: 'marco_reus', sharedClubId: 'dortmund' },
      { playerId: 'pierre_emerick_aubameyang', sharedClubId: 'dortmund' },
      { playerId: 'robert_lewandowski', sharedClubId: 'barcelona' },
      { playerId: 'lionel_messi', sharedClubId: 'barcelona' },
      { playerId: 'kylian_mbappe', sharedClubId: 'psg' },
    ],
  },

  // ============================================================================
  // 🔴 HARD — 16 Deep-Cut Legends, Polish Veterans & Globetrotters
  // ============================================================================
  {
    id: 'link_hard_joao_cancelo',
    difficulty: 'hard',
    targetPlayerId: 'joao_cancelo',
    teammates: [
      { playerId: 'marcelo_brozovic', sharedClubId: 'inter' },
      { playerId: 'cristiano_ronaldo', sharedClubId: 'juventus' },
      { playerId: 'joshua_kimmich', sharedClubId: 'bayern' },
      { playerId: 'robert_lewandowski', sharedClubId: 'barcelona' },
      { playerId: 'kevin_de_bruyne', sharedClubId: 'man_city' },
    ],
  },
  {
    id: 'link_hard_alvaro_morata',
    difficulty: 'hard',
    targetPlayerId: 'alvaro_morata',
    teammates: [
      { playerId: 'paul_pogba', sharedClubId: 'juventus' },
      { playerId: 'eden_hazard', sharedClubId: 'chelsea' },
      { playerId: 'cristiano_ronaldo', sharedClubId: 'real_madrid' },
      { playerId: 'antoine_griezmann', sharedClubId: 'atletico' },
      { playerId: 'rafael_leao', sharedClubId: 'ac_milan' },
    ],
  },
  {
    id: 'link_hard_mateo_kovacic',
    difficulty: 'hard',
    targetPlayerId: 'mateo_kovacic',
    teammates: [
      { playerId: 'marcelo_brozovic', sharedClubId: 'inter' },
      { playerId: 'cristiano_ronaldo', sharedClubId: 'real_madrid' },
      { playerId: 'eden_hazard', sharedClubId: 'chelsea' },
      { playerId: 'ngolo_kante', sharedClubId: 'chelsea' },
      { playerId: 'erling_haaland', sharedClubId: 'man_city' },
    ],
  },
  {
    id: 'link_hard_ivan_perisic',
    difficulty: 'hard',
    targetPlayerId: 'ivan_perisic',
    teammates: [
      { playerId: 'robert_lewandowski', sharedClubId: 'dortmund' },
      { playerId: 'kevin_de_bruyne', sharedClubId: 'wolfsburg' },
      { playerId: 'heung_min_son', sharedClubId: 'tottenham' },
      { playerId: 'harry_kane', sharedClubId: 'tottenham' },
      { playerId: 'lautaro_martinez', sharedClubId: 'inter' },
    ],
  },
  {
    id: 'link_hard_henrikh_mkhitaryan',
    difficulty: 'hard',
    targetPlayerId: 'henrikh_mkhitaryan',
    teammates: [
      { playerId: 'robert_lewandowski', sharedClubId: 'dortmund' },
      { playerId: 'zlatan_ibrahimovic', sharedClubId: 'man_utd' },
      { playerId: 'pierre_emerick_aubameyang', sharedClubId: 'dortmund' },
      { playerId: 'nicolo_barella', sharedClubId: 'inter' },
      { playerId: 'lautaro_martinez', sharedClubId: 'inter' },
    ],
  },
  {
    id: 'link_hard_pierre_emerick_aubameyang',
    difficulty: 'hard',
    targetPlayerId: 'pierre_emerick_aubameyang',
    teammates: [
      { playerId: 'robert_lewandowski', sharedClubId: 'dortmund' },
      { playerId: 'marco_reus', sharedClubId: 'dortmund' },
      { playerId: 'bukayo_saka', sharedClubId: 'arsenal' },
      { playerId: 'pedri', sharedClubId: 'barcelona' },
      { playerId: 'ngolo_kante', sharedClubId: 'chelsea' },
    ],
  },
  {
    id: 'link_hard_olivier_giroud',
    difficulty: 'hard',
    targetPlayerId: 'olivier_giroud',
    teammates: [
      { playerId: 'wojciech_szczesny', sharedClubId: 'arsenal' },
      { playerId: 'mesut_ozil', sharedClubId: 'arsenal' },
      { playerId: 'eden_hazard', sharedClubId: 'chelsea' },
      { playerId: 'zlatan_ibrahimovic', sharedClubId: 'ac_milan' },
      { playerId: 'rafael_leao', sharedClubId: 'ac_milan' },
    ],
  },
  {
    id: 'link_hard_romelu_lukaku',
    difficulty: 'hard',
    targetPlayerId: 'romelu_lukaku',
    teammates: [
      { playerId: 'didier_drogba', sharedClubId: 'chelsea' },
      { playerId: 'paul_pogba', sharedClubId: 'man_utd' },
      { playerId: 'paulo_dybala', sharedClubId: 'roma' },
      { playerId: 'khvicha_kvaratskhelia', sharedClubId: 'napoli' },
      { playerId: 'lautaro_martinez', sharedClubId: 'inter' },
    ],
  },
  {
    id: 'link_hard_christian_eriksen',
    difficulty: 'hard',
    targetPlayerId: 'christian_eriksen',
    teammates: [
      { playerId: 'luis_suarez', sharedClubId: 'ajax' },
      { playerId: 'kyle_walker', sharedClubId: 'tottenham' },
      { playerId: 'romelu_lukaku', sharedClubId: 'inter' },
      { playerId: 'bruno_fernandes', sharedClubId: 'man_utd' },
      { playerId: 'harry_kane', sharedClubId: 'tottenham' },
    ],
  },
  {
    id: 'link_hard_alexis_sanchez',
    difficulty: 'hard',
    targetPlayerId: 'alexis_sanchez',
    teammates: [
      { playerId: 'lionel_messi', sharedClubId: 'barcelona' },
      { playerId: 'mesut_ozil', sharedClubId: 'arsenal' },
      { playerId: 'paul_pogba', sharedClubId: 'man_utd' },
      { playerId: 'arturo_vidal', sharedClubId: 'inter' },
      { playerId: 'lautaro_martinez', sharedClubId: 'inter' },
    ],
  },
  {
    id: 'link_hard_arkadiusz_milik',
    difficulty: 'hard',
    targetPlayerId: 'arkadiusz_milik',
    teammates: [
      { playerId: 'nemanja_gudelj', sharedClubId: 'ajax' },
      { playerId: 'william_saliba', sharedClubId: 'marseille' },
      { playerId: 'dimitri_payet', sharedClubId: 'marseille' },
      { playerId: 'wojciech_szczesny', sharedClubId: 'juventus' },
      { playerId: 'piotr_zielinski', sharedClubId: 'napoli' },
    ],
  },
  {
    id: 'link_hard_jerzy_dudek',
    difficulty: 'hard',
    targetPlayerId: 'jerzy_dudek',
    teammates: [
      { playerId: 'ebi_smolarek', sharedClubId: 'feyenoord' },
      { playerId: 'xabi_alonso', sharedClubId: 'liverpool' },
      { playerId: 'cristiano_ronaldo', sharedClubId: 'real_madrid' },
      { playerId: 'jamie_carragher', sharedClubId: 'liverpool' },
      { playerId: 'steven_gerrard', sharedClubId: 'liverpool' },
    ],
  },
  {
    id: 'link_hard_andrea_pirlo',
    difficulty: 'hard',
    targetPlayerId: 'andrea_pirlo',
    teammates: [
      { playerId: 'frank_lampard', sharedClubId: 'nycfc' },
      { playerId: 'david_villa', sharedClubId: 'nycfc' },
      { playerId: 'kaka', sharedClubId: 'ac_milan' },
      { playerId: 'paolo_maldini', sharedClubId: 'ac_milan' },
      { playerId: 'gianluigi_buffon', sharedClubId: 'juventus' },
    ],
  },
  {
    id: 'link_hard_david_beckham',
    difficulty: 'hard',
    targetPlayerId: 'david_beckham',
    teammates: [
      { playerId: 'zlatan_ibrahimovic', sharedClubId: 'psg' },
      { playerId: 'ronaldinho', sharedClubId: 'ac_milan' },
      { playerId: 'landon_donovan', sharedClubId: 'la_galaxy' },
      { playerId: 'zinedine_zidane', sharedClubId: 'real_madrid' },
      { playerId: 'paul_scholes', sharedClubId: 'man_utd' },
    ],
  },
  {
    id: 'link_hard_thierry_henry',
    difficulty: 'hard',
    targetPlayerId: 'thierry_henry',
    teammates: [
      { playerId: 'zinedine_zidane', sharedClubId: 'juventus' },
      { playerId: 'rafael_marquez', sharedClubId: 'barcelona' },
      { playerId: 'lionel_messi', sharedClubId: 'barcelona' },
      { playerId: 'patrick_vieira', sharedClubId: 'arsenal' },
      { playerId: 'dennis_bergkamp', sharedClubId: 'arsenal' },
    ],
  },
  {
    id: 'link_hard_xabi_alonso',
    difficulty: 'hard',
    targetPlayerId: 'xabi_alonso',
    teammates: [
      { playerId: 'jerzy_dudek', sharedClubId: 'liverpool' },
      { playerId: 'steven_gerrard', sharedClubId: 'liverpool' },
      { playerId: 'cristiano_ronaldo', sharedClubId: 'real_madrid' },
      { playerId: 'robert_lewandowski', sharedClubId: 'bayern' },
      { playerId: 'manuel_neuer', sharedClubId: 'bayern' },
    ],
  },
  {
    id: 'link_hard_cesc_fabregas',
    difficulty: 'hard',
    targetPlayerId: 'cesc_fabregas',
    teammates: [
      { playerId: 'kamil_glik', sharedClubId: 'monaco' },
      { playerId: 'robin_van_persie', sharedClubId: 'arsenal' },
      { playerId: 'lionel_messi', sharedClubId: 'barcelona' },
      { playerId: 'ngolo_kante', sharedClubId: 'chelsea' },
      { playerId: 'eden_hazard', sharedClubId: 'chelsea' },
    ],
  },
  {
    id: 'link_hard_ronaldinho',
    difficulty: 'hard',
    targetPlayerId: 'ronaldinho',
    teammates: [
      { playerId: 'jay_jay_okocha', sharedClubId: 'psg' },
      { playerId: 'david_beckham', sharedClubId: 'ac_milan' },
      { playerId: 'zlatan_ibrahimovic', sharedClubId: 'ac_milan' },
      { playerId: 'xavi_hernandez', sharedClubId: 'barcelona' },
      { playerId: 'lionel_messi', sharedClubId: 'barcelona' },
    ],
  },
];

function resolveClubName(clubId: string): string {
  const meta = GAME_CLUBS[clubId];
  if (meta) return meta.name;
  return clubId
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

/**
 * Resolves a curated puzzle into full GamePlayer objects.
 */
export function resolveCuratedLinkPuzzle(
  puzzle: CuratedFiveTeammatesPuzzle
): FiveTeammatesPuzzle | null {
  const targetPlayer = GAMES_PLAYERS_BY_ID[puzzle.targetPlayerId];
  if (!targetPlayer) return null;

  const resolvedSlots: ResolvedTeammateSlot[] = [];
  for (let i = 0; i < puzzle.teammates.length; i += 1) {
    const clue = puzzle.teammates[i];
    const mate = GAMES_PLAYERS_BY_ID[clue.playerId];
    if (!mate || mate.id === targetPlayer.id) return null;
    resolvedSlots.push({
      index: i + 1,
      player: mate,
      sharedClubId: clue.sharedClubId,
      sharedClubName: resolveClubName(clue.sharedClubId),
    });
  }

  if (resolvedSlots.length !== 5) return null;

  return {
    id: puzzle.id,
    difficulty: puzzle.difficulty,
    targetPlayer,
    teammates: [
      resolvedSlots[0],
      resolvedSlots[1],
      resolvedSlots[2],
      resolvedSlots[3],
      resolvedSlots[4],
    ],
    isCurated: true,
  };
}

export function getCuratedLinkPuzzlesByDifficulty(
  difficulty: GameDifficulty
): FiveTeammatesPuzzle[] {
  const out: FiveTeammatesPuzzle[] = [];
  for (const raw of CURATED_LINK_PUZZLES) {
    if (raw.difficulty !== difficulty) continue;
    const resolved = resolveCuratedLinkPuzzle(raw);
    if (resolved) out.push(resolved);
  }
  return out;
}

const MAX_BIRTH_YEAR_GAP = 11;

/**
 * Verified deterministic fallback generator from `GAMES_PLAYERS`.
 * Guarantees every selected teammate shares >= 1 canonical club with the target
 * AND falls within an overlapping birth-year window (`<= 11` years).
 * Teammates are sorted from trickier (#1: secondary club / deeper tier) to most obvious (#5: primary club / Tier 1).
 */
export function generateFallbackFiveTeammatesPuzzle(
  seedStr: string,
  difficulty: GameDifficulty,
  excludeTargetIds?: ReadonlySet<string>
): FiveTeammatesPuzzle {
  const rng = seededRandom(seedStr);
  const diffPool = filterPlayersByDifficulty(GAMES_PLAYERS, difficulty);
  const candidates = diffPool.filter(
    (p) =>
      p.clubs.length >= 2 &&
      (!excludeTargetIds || !excludeTargetIds.has(p.id))
  );
  const activeCandidates =
    candidates.length >= 5
      ? candidates
      : GAMES_PLAYERS.filter((p) => p.clubs.length >= 2);

  // Shuffle deterministically using Fisher-Yates
  const shuffled = [...activeCandidates];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = shuffled[i];
    shuffled[i] = shuffled[j];
    shuffled[j] = tmp;
  }

  for (const target of shuffled) {
    const targetClubSet = new Set(target.clubs);
    const validMates: {
      player: GamePlayer;
      sharedClubId: string;
      obviousnessScore: number;
    }[] = [];

    for (const candidate of GAMES_PLAYERS) {
      if (candidate.id === target.id) continue;
      const yearGap = Math.abs(target.birthYear - candidate.birthYear);
      if (yearGap > MAX_BIRTH_YEAR_GAP) continue;

      let bestClub: string | null = null;
      for (const c of candidate.clubs) {
        if (targetClubSet.has(c)) {
          if (c === target.primaryClub || bestClub === null) {
            bestClub = c;
          }
          if (c === target.primaryClub) break;
        }
      }
      if (!bestClub) continue;

      const isPrimaryClub = bestClub === target.primaryClub ? 1 : 0;
      const hasPhoto = PLAYER_PHOTOS_MAP[candidate.id] ? 1 : 0;
      // Higher score = more obvious teammate (goes to #5); lower score = trickier (goes to #1)
      const obviousnessScore =
        isPrimaryClub * 450 +
        (4 - candidate.popularityTier) * 180 +
        hasPhoto * 90 -
        yearGap * 12 +
        Math.min(120, Math.floor(candidate.careerGoalsApprox / 5));

      validMates.push({
        player: candidate,
        sharedClubId: bestClub,
        obviousnessScore,
      });
    }

    if (validMates.length < 5) continue;

    // Prefer teammates with baked photos and diverse clubs where possible
    validMates.sort((a, b) => b.obviousnessScore - a.obviousnessScore);
    const topPool = validMates.slice(0, Math.min(20, validMates.length));

    // Pick 5 diverse teammates across different shared clubs if available
    const picked: typeof validMates = [];
    const usedIds = new Set<string>();
    const usedClubs = new Set<string>();

    // First pass: grab distinct-club teammates from top pool
    for (const item of topPool) {
      if (picked.length >= 5) break;
      if (usedIds.has(item.player.id)) continue;
      if (!usedClubs.has(item.sharedClubId) || topPool.length <= 7) {
        picked.push(item);
        usedIds.add(item.player.id);
        usedClubs.add(item.sharedClubId);
      }
    }
    // Second pass: fill remaining slots from top pool
    for (const item of topPool) {
      if (picked.length >= 5) break;
      if (usedIds.has(item.player.id)) continue;
      picked.push(item);
      usedIds.add(item.player.id);
    }

    if (picked.length === 5) {
      // Order strictly from trickier (#1) to most obvious (#5)
      picked.sort((a, b) => a.obviousnessScore - b.obviousnessScore);
      const slots = picked.map((item, idx) => ({
        index: idx + 1,
        player: item.player,
        sharedClubId: item.sharedClubId,
        sharedClubName: resolveClubName(item.sharedClubId),
      }));

      return {
        id: `link_gen_${difficulty}_${target.id}`,
        difficulty,
        targetPlayer: target,
        teammates: [slots[0], slots[1], slots[2], slots[3], slots[4]],
        isCurated: false,
      };
    }
  }

  // Guaranteed fallback to curated pool if everything was excluded
  const curated = getCuratedLinkPuzzlesByDifficulty(difficulty);
  return curated[0] ?? resolveCuratedLinkPuzzle(CURATED_LINK_PUZZLES[0])!;
}

/**
 * Selects today's deterministic Daily 5-Teammates Link puzzle for a given date & difficulty.
 */
export function selectDailyFiveTeammatesPuzzle(
  todayKey: string,
  difficulty: GameDifficulty = 'medium'
): FiveTeammatesPuzzle {
  const pool = getCuratedLinkPuzzlesByDifficulty(difficulty);
  if (pool.length === 0) {
    return generateFallbackFiveTeammatesPuzzle(
      `${todayKey}:link5:${difficulty}`,
      difficulty
    );
  }
  const rng = seededRandom(`${todayKey}:link5:${difficulty}`);
  const idx = Math.floor(rng() * pool.length);
  return pool[idx] ?? pool[0];
}

/**
 * Selects a random unplayed 5-Teammates Link puzzle for Unlimited (`♾️ Losuj`) mode:
 * prioritizes unplayed curated puzzles for the active difficulty, then seamlessly uses
 * the verified fallback generator from `GAMES_PLAYERS` so Unlimited never runs dry!
 */
export function pickUnlimitedFiveTeammatesPuzzle(
  difficulty: GameDifficulty,
  excludeTargetIds: ReadonlySet<string>,
  seedStr: string
): FiveTeammatesPuzzle {
  const curatedPool = getCuratedLinkPuzzlesByDifficulty(difficulty);
  const unplayedCurated = curatedPool.filter(
    (p) => !excludeTargetIds.has(p.targetPlayer.id)
  );
  if (unplayedCurated.length > 0) {
    const rng = seededRandom(seedStr);
    const idx = Math.floor(rng() * unplayedCurated.length);
    return unplayedCurated[idx] ?? unplayedCurated[0];
  }

  return generateFallbackFiveTeammatesPuzzle(seedStr, difficulty, excludeTargetIds);
}
