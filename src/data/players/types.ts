/**
 * Shared types, canonical Club Metadata (95+ clubs with ESPN IDs & brand colors),
 * Nation Metadata (65+ countries), and compact player builder for VeloGoal Games Hub.
 *
 * Strictly lazy-loaded via `src/data/gamesPlayers.ts` inside React.lazy game chunks.
 */

import {
  PLAYER_PHOTOS_MAP,
  VERIFIED_ESPN_PLAYER_IDS,
} from './playerPhotosMap';

export type GamePlayerPosition = 'GK' | 'DEF' | 'MID' | 'FWD';

export type GameTrophyId =
  | 'ucl'
  | 'world_cup'
  | 'euro'
  | 'copa_america'
  | 'ballon_dor'
  | 'premier_league'
  | 'la_liga'
  | 'bundesliga'
  | 'serie_a';

export type PopularityTier = 1 | 2 | 3;

export type ClubTier = 1 | 2 | 3;

export interface GamePlayerNationality {
  code: string;
  namePl: string;
  nameEn: string;
  flag: string;
}

export interface NationMetadata extends GamePlayerNationality {
  primaryColor: string;
}

export interface GamePlayer {
  id: string;
  name: string;
  aliases: string[];
  nationality: GamePlayerNationality;
  position: GamePlayerPosition;
  birthYear: number;
  currentLeague: string;
  clubs: string[];
  trophies: GameTrophyId[];
  careerGoalsApprox: number;
  intlCapsApprox: number;
  /** Real ESPN soccer athlete ID where known */
  espnId?: number;
  /** Verified HTTP-200 portrait URL (Wikimedia / transparent cutout) for active superstars */
  photoUrl?: string;
  /** Canonical club ID for badge/color theming */
  primaryClub: string;
  /** 1 = global icon, 2 = top-flight star, 3 = deep football-nerd pick */
  popularityTier: PopularityTier;
}

export interface GameClubMeta {
  id: string;
  name: string;
  shortName: string;
  flag: string;
}

export interface ClubMetadata extends GameClubMeta {
  espnTeamId?: number;
  primaryColor: string;
  secondaryColor: string;
  league: string;
  /** 1 = Mega Club (Daily/Easy/Medium/Hard), 2 = Recognizable European Club (Medium/Hard), 3 = Niche/Regional (History/Hard-only) */
  tier: ClubTier;
}

export const GAME_TROPHY_LABELS: Record<
  GameTrophyId,
  { pl: string; en: string; emoji: string }
> = {
  ucl: { pl: 'Liga Mistrzów', en: 'Champions League', emoji: '🏆' },
  world_cup: { pl: 'Mistrzostwo Świata', en: 'World Cup', emoji: '🌍' },
  euro: { pl: 'Mistrzostwo Europy', en: 'UEFA Euro', emoji: '🇪🇺' },
  copa_america: { pl: 'Copa América', en: 'Copa América', emoji: '🌎' },
  ballon_dor: { pl: 'Złota Piłka', en: "Ballon d'Or", emoji: '✨' },
  premier_league: { pl: 'Premier League', en: 'Premier League', emoji: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  la_liga: { pl: 'La Liga', en: 'La Liga', emoji: '🇪🇸' },
  bundesliga: { pl: 'Bundesliga', en: 'Bundesliga', emoji: '🇩🇪' },
  serie_a: { pl: 'Serie A', en: 'Serie A', emoji: '🇮🇹' },
};

/**
 * 65+ verified FIFA football nations with Polish/English names, flags, and kit primary colors.
 */
export const NATION_METADATA = {
  PL: { code: 'PL', namePl: 'Polska', nameEn: 'Poland', flag: '🇵🇱', primaryColor: '#DC143C' },
  AR: { code: 'AR', namePl: 'Argentyna', nameEn: 'Argentina', flag: '🇦🇷', primaryColor: '#75AADB' },
  PT: { code: 'PT', namePl: 'Portugalia', nameEn: 'Portugal', flag: '🇵🇹', primaryColor: '#DA291C' },
  FR: { code: 'FR', namePl: 'Francja', nameEn: 'France', flag: '🇫🇷', primaryColor: '#002395' },
  ES: { code: 'ES', namePl: 'Hiszpania', nameEn: 'Spain', flag: '🇪🇸', primaryColor: '#AA151B' },
  EN: { code: 'EN', namePl: 'Anglia', nameEn: 'England', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', primaryColor: '#CE1124' },
  BR: { code: 'BR', namePl: 'Brazylia', nameEn: 'Brazil', flag: '🇧🇷', primaryColor: '#FFDF00' },
  DE: { code: 'DE', namePl: 'Niemcy', nameEn: 'Germany', flag: '🇩🇪', primaryColor: '#111111' },
  IT: { code: 'IT', namePl: 'Włochy', nameEn: 'Italy', flag: '🇮🇹', primaryColor: '#0064AA' },
  NL: { code: 'NL', namePl: 'Holandia', nameEn: 'Netherlands', flag: '🇳🇱', primaryColor: '#FF6600' },
  BE: { code: 'BE', namePl: 'Belgia', nameEn: 'Belgium', flag: '🇧🇪', primaryColor: '#E30613' },
  HR: { code: 'HR', namePl: 'Chorwacja', nameEn: 'Croatia', flag: '🇭🇷', primaryColor: '#E61C24' },
  NO: { code: 'NO', namePl: 'Norwegia', nameEn: 'Norway', flag: '🇳🇴', primaryColor: '#BA0C2F' },
  SE: { code: 'SE', namePl: 'Szwecja', nameEn: 'Sweden', flag: '🇸🇪', primaryColor: '#FECC02' },
  UY: { code: 'UY', namePl: 'Urugwaj', nameEn: 'Uruguay', flag: '🇺🇾', primaryColor: '#5EB6E4' },
  CO: { code: 'CO', namePl: 'Kolumbia', nameEn: 'Colombia', flag: '🇨🇴', primaryColor: '#FCD116' },
  EG: { code: 'EG', namePl: 'Egipt', nameEn: 'Egypt', flag: '🇪🇬', primaryColor: '#CE1126' },
  SN: { code: 'SN', namePl: 'Senegal', nameEn: 'Senegal', flag: '🇸🇳', primaryColor: '#00853F' },
  MA: { code: 'MA', namePl: 'Maroko', nameEn: 'Morocco', flag: '🇲🇦', primaryColor: '#C1272D' },
  DZ: { code: 'DZ', namePl: 'Algieria', nameEn: 'Algeria', flag: '🇩🇿', primaryColor: '#006233' },
  CI: { code: 'CI', namePl: 'Wybrzeże Kości Słoniowej', nameEn: 'Ivory Coast', flag: '🇨🇮', primaryColor: '#F77F00' },
  CM: { code: 'CM', namePl: 'Kamerun', nameEn: 'Cameroon', flag: '🇨🇲', primaryColor: '#007A5E' },
  NG: { code: 'NG', namePl: 'Nigeria', nameEn: 'Nigeria', flag: '🇳🇬', primaryColor: '#008751' },
  GA: { code: 'GA', namePl: 'Gabon', nameEn: 'Gabon', flag: '🇬🇦', primaryColor: '#FCD116' },
  KR: { code: 'KR', namePl: 'Korea Południowa', nameEn: 'South Korea', flag: '🇰🇷', primaryColor: '#CD2E3A' },
  JP: { code: 'JP', namePl: 'Japonia', nameEn: 'Japan', flag: '🇯🇵', primaryColor: '#002F6C' },
  WA: { code: 'WA', namePl: 'Walia', nameEn: 'Wales', flag: '🏴󠁧󠁢󠁷󠁬󠁳󠁿', primaryColor: '#D30731' },
  SC: { code: 'SC', namePl: 'Szkocja', nameEn: 'Scotland', flag: '🏴󠁧󠁢󠁳󠁣󠁴󠁿', primaryColor: '#002F6C' },
  RS: { code: 'RS', namePl: 'Serbia', nameEn: 'Serbia', flag: '🇷🇸', primaryColor: '#C6363C' },
  SI: { code: 'SI', namePl: 'Słowenia', nameEn: 'Slovenia', flag: '🇸🇮', primaryColor: '#005DA4' },
  AT: { code: 'AT', namePl: 'Austria', nameEn: 'Austria', flag: '🇦🇹', primaryColor: '#ED2939' },
  CH: { code: 'CH', namePl: 'Szwajcaria', nameEn: 'Switzerland', flag: '🇨🇭', primaryColor: '#DA291C' },
  DK: { code: 'DK', namePl: 'Dania', nameEn: 'Denmark', flag: '🇩🇰', primaryColor: '#C8102E' },
  CZ: { code: 'CZ', namePl: 'Czechy', nameEn: 'Czechia', flag: '🇨🇿', primaryColor: '#D7141A' },
  UA: { code: 'UA', namePl: 'Ukraina', nameEn: 'Ukraine', flag: '🇺🇦', primaryColor: '#FFD700' },
  GE: { code: 'GE', namePl: 'Gruzja', nameEn: 'Georgia', flag: '🇬🇪', primaryColor: '#FF0000' },
  TR: { code: 'TR', namePl: 'Turcja', nameEn: 'Turkey', flag: '🇹🇷', primaryColor: '#E30A17' },
  CA: { code: 'CA', namePl: 'Kanada', nameEn: 'Canada', flag: '🇨🇦', primaryColor: '#D80621' },
  US: { code: 'US', namePl: 'USA', nameEn: 'United States', flag: '🇺🇸', primaryColor: '#0A3161' },
  CL: { code: 'CL', namePl: 'Chile', nameEn: 'Chile', flag: '🇨🇱', primaryColor: '#D52B1E' },
  EC: { code: 'EC', namePl: 'Ekwador', nameEn: 'Ecuador', flag: '🇪🇨', primaryColor: '#FFD100' },
  BA: { code: 'BA', namePl: 'Bośnia i Hercegowina', nameEn: 'Bosnia & Herzegovina', flag: '🇧🇦', primaryColor: '#002395' },
  HU: { code: 'HU', namePl: 'Węgry', nameEn: 'Hungary', flag: '🇭🇺', primaryColor: '#CD2A3E' },
  CR: { code: 'CR', namePl: 'Kostaryka', nameEn: 'Costa Rica', flag: '🇨🇷', primaryColor: '#CE1126' },
  AM: { code: 'AM', namePl: 'Armenia', nameEn: 'Armenia', flag: '🇦🇲', primaryColor: '#D90012' },
  GN: { code: 'GN', namePl: 'Gwinea', nameEn: 'Guinea', flag: '🇬🇳', primaryColor: '#CE1126' },
  IE: { code: 'IE', namePl: 'Irlandia', nameEn: 'Ireland', flag: '🇮🇪', primaryColor: '#169B62' },
  NI: { code: 'NI', namePl: 'Irlandia Północna', nameEn: 'Northern Ireland', flag: '🇬🇧', primaryColor: '#007A3D' },
  GH: { code: 'GH', namePl: 'Ghana', nameEn: 'Ghana', flag: '🇬🇭', primaryColor: '#FCD116' },
  MX: { code: 'MX', namePl: 'Meksyk', nameEn: 'Mexico', flag: '🇲🇽', primaryColor: '#006847' },
  SK: { code: 'SK', namePl: 'Słowacja', nameEn: 'Slovakia', flag: '🇸🇰', primaryColor: '#0B4EA2' },
  RO: { code: 'RO', namePl: 'Rumunia', nameEn: 'Romania', flag: '🇷🇴', primaryColor: '#FCD116' },
  BG: { code: 'BG', namePl: 'Bułgaria', nameEn: 'Bulgaria', flag: '🇧🇬', primaryColor: '#00966E' },
  GR: { code: 'GR', namePl: 'Grecja', nameEn: 'Greece', flag: '🇬🇷', primaryColor: '#0D5EAF' },
  FI: { code: 'FI', namePl: 'Finlandia', nameEn: 'Finland', flag: '🇫🇮', primaryColor: '#003580' },
  IS: { code: 'IS', namePl: 'Islandia', nameEn: 'Iceland', flag: '🇮🇸', primaryColor: '#02529C' },
  RU: { code: 'RU', namePl: 'Rosja', nameEn: 'Russia', flag: '🇷🇺', primaryColor: '#D52B1E' },
  PE: { code: 'PE', namePl: 'Peru', nameEn: 'Peru', flag: '🇵🇪', primaryColor: '#D91023' },
  PY: { code: 'PY', namePl: 'Paragwaj', nameEn: 'Paraguay', flag: '🇵🇾', primaryColor: '#D52B1E' },
  VE: { code: 'VE', namePl: 'Wenezuela', nameEn: 'Venezuela', flag: '🇻🇪', primaryColor: '#6D1D3A' },
  ML: { code: 'ML', namePl: 'Mali', nameEn: 'Mali', flag: '🇲🇱', primaryColor: '#14B53A' },
  BF: { code: 'BF', namePl: 'Burkina Faso', nameEn: 'Burkina Faso', flag: '🇧🇫', primaryColor: '#009E49' },
  CD: { code: 'CD', namePl: 'DR Konga', nameEn: 'DR Congo', flag: '🇨🇩', primaryColor: '#007FFF' },
  TG: { code: 'TG', namePl: 'Togo', nameEn: 'Togo', flag: '🇹🇬', primaryColor: '#FFCE00' },
  LR: { code: 'LR', namePl: 'Liberia', nameEn: 'Liberia', flag: '🇱🇷', primaryColor: '#BF0A30' },
  AU: { code: 'AU', namePl: 'Australia', nameEn: 'Australia', flag: '🇦🇺', primaryColor: '#FFCD00' },
  IR: { code: 'IR', namePl: 'Iran', nameEn: 'Iran', flag: '🇮🇷', primaryColor: '#239F40' },
  SA: { code: 'SA', namePl: 'Arabia Saudyjska', nameEn: 'Saudi Arabia', flag: '🇸🇦', primaryColor: '#006C35' },
  MK: { code: 'MK', namePl: 'Macedonia Północna', nameEn: 'North Macedonia', flag: '🇲🇰', primaryColor: '#D20000' },
  ME: { code: 'ME', namePl: 'Czarnogóra', nameEn: 'Montenegro', flag: '🇲🇪', primaryColor: '#C40308' },
  AL: { code: 'AL', namePl: 'Albania', nameEn: 'Albania', flag: '🇦🇱', primaryColor: '#E41E20' },
  JM: { code: 'JM', namePl: 'Jamajka', nameEn: 'Jamaica', flag: '🇯🇲', primaryColor: '#FED100' },
  TT: { code: 'TT', namePl: 'Trynidad i Tobago', nameEn: 'Trinidad & Tobago', flag: '🇹🇹', primaryColor: '#DA1A35' },
  NZ: { code: 'NZ', namePl: 'Nowa Zelandia', nameEn: 'New Zealand', flag: '🇳🇿', primaryColor: '#111111' },
  UZ: { code: 'UZ', namePl: 'Uzbekistan', nameEn: 'Uzbekistan', flag: '🇺🇿', primaryColor: '#0099B5' },
  IL: { code: 'IL', namePl: 'Izrael', nameEn: 'Israel', flag: '🇮🇱', primaryColor: '#0038B8' },
  ZA: { code: 'ZA', namePl: 'RPA', nameEn: 'South Africa', flag: '🇿🇦', primaryColor: '#FFB612' },
  GM: { code: 'GM', namePl: 'Gambia', nameEn: 'Gambia', flag: '🇬🇲', primaryColor: '#CE1126' },
  BJ: { code: 'BJ', namePl: 'Benin', nameEn: 'Benin', flag: '🇧🇯', primaryColor: '#008751' },
  AO: { code: 'AO', namePl: 'Angola', nameEn: 'Angola', flag: '🇦🇴', primaryColor: '#CC092F' },
  TN: { code: 'TN', namePl: 'Tunezja', nameEn: 'Tunisia', flag: '🇹🇳', primaryColor: '#E70013' },
  XK: { code: 'XK', namePl: 'Kosowo', nameEn: 'Kosovo', flag: '🇽🇰', primaryColor: '#244AA5' },
  CV: { code: 'CV', namePl: 'Republika Zielonego Przylądka', nameEn: 'Cape Verde', flag: '🇨🇻', primaryColor: '#003893' },
  GW: { code: 'GW', namePl: 'Gwinea Bissau', nameEn: 'Guinea-Bissau', flag: '🇬🇼', primaryColor: '#CE1126' },
  HN: { code: 'HN', namePl: 'Honduras', nameEn: 'Honduras', flag: '🇭🇳', primaryColor: '#0073CF' },
  KE: { code: 'KE', namePl: 'Kenia', nameEn: 'Kenya', flag: '🇰🇪', primaryColor: '#BB0000' },
  LU: { code: 'LU', namePl: 'Luksemburg', nameEn: 'Luxembourg', flag: '🇱🇺', primaryColor: '#00A1DE' },
  MZ: { code: 'MZ', namePl: 'Mozambik', nameEn: 'Mozambique', flag: '🇲🇿', primaryColor: '#007168' },
  PA: { code: 'PA', namePl: 'Panama', nameEn: 'Panama', flag: '🇵🇦', primaryColor: '#D21034' },
  SR: { code: 'SR', namePl: 'Surinam', nameEn: 'Suriname', flag: '🇸🇷', primaryColor: '#377E3F' },
} as const satisfies Record<string, NationMetadata>;

export type NationCode = keyof typeof NATION_METADATA;

export const TIER_1_CLUB_IDS: ReadonlySet<string> = new Set([
  'real_madrid',
  'barcelona',
  'atletico',
  'bayern',
  'dortmund',
  'man_city',
  'arsenal',
  'liverpool',
  'chelsea',
  'man_utd',
  'tottenham',
  'inter',
  'ac_milan',
  'juventus',
  'napoli',
  'roma',
  'psg',
]);

export const TIER_2_CLUB_IDS: ReadonlySet<string> = new Set([
  'leverkusen',
  'rb_leipzig',
  'sevilla',
  'valencia',
  'villarreal',
  'newcastle',
  'aston_villa',
  'ajax',
  'benfica',
  'porto',
  'monaco',
  'lyon',
  'marseille',
  'lech',
  'legia',
]);

function classifyClubTier(clubId: string): ClubTier {
  if (TIER_1_CLUB_IDS.has(clubId)) return 1;
  if (TIER_2_CLUB_IDS.has(clubId)) return 2;
  return 3;
}

/**
 * 100+ rich canonical core club metadata entries (verified ESPN team IDs, hex brand colors, leagues).
 */
const CORE_CLUB_METADATA: Record<string, Omit<ClubMetadata, 'tier'>> = {
  // === PREMIER LEAGUE (22) ===
  arsenal: { id: 'arsenal', name: 'Arsenal FC', shortName: 'ARS', espnTeamId: 359, primaryColor: '#EF0107', secondaryColor: '#FFFFFF', league: 'Premier League', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  man_city: { id: 'man_city', name: 'Manchester City', shortName: 'MCI', espnTeamId: 382, primaryColor: '#6CABDD', secondaryColor: '#1C2C5B', league: 'Premier League', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  liverpool: { id: 'liverpool', name: 'Liverpool FC', shortName: 'LIV', espnTeamId: 364, primaryColor: '#C8102E', secondaryColor: '#F6EB61', league: 'Premier League', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  chelsea: { id: 'chelsea', name: 'Chelsea FC', shortName: 'CHE', espnTeamId: 363, primaryColor: '#034694', secondaryColor: '#FFFFFF', league: 'Premier League', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  man_utd: { id: 'man_utd', name: 'Manchester United', shortName: 'MUN', espnTeamId: 360, primaryColor: '#DA291C', secondaryColor: '#FBE122', league: 'Premier League', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  tottenham: { id: 'tottenham', name: 'Tottenham Hotspur', shortName: 'TOT', espnTeamId: 367, primaryColor: '#132257', secondaryColor: '#FFFFFF', league: 'Premier League', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  newcastle: { id: 'newcastle', name: 'Newcastle United', shortName: 'NEW', espnTeamId: 361, primaryColor: '#241F20', secondaryColor: '#FFFFFF', league: 'Premier League', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  aston_villa: { id: 'aston_villa', name: 'Aston Villa', shortName: 'AVL', espnTeamId: 362, primaryColor: '#670E36', secondaryColor: '#95BFE5', league: 'Premier League', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  west_ham: { id: 'west_ham', name: 'West Ham United', shortName: 'WHU', espnTeamId: 371, primaryColor: '#7A263A', secondaryColor: '#1BB1E7', league: 'Premier League', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  brighton: { id: 'brighton', name: 'Brighton', shortName: 'BHA', espnTeamId: 331, primaryColor: '#0057B8', secondaryColor: '#FFFFFF', league: 'Premier League', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  everton: { id: 'everton', name: 'Everton FC', shortName: 'EVE', espnTeamId: 368, primaryColor: '#003399', secondaryColor: '#FFFFFF', league: 'Premier League', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  leicester: { id: 'leicester', name: 'Leicester City', shortName: 'LEI', espnTeamId: 375, primaryColor: '#003090', secondaryColor: '#FDBE11', league: 'Premier League', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  southampton: { id: 'southampton', name: 'Southampton FC', shortName: 'SOU', espnTeamId: 376, primaryColor: '#D71920', secondaryColor: '#FFFFFF', league: 'Premier League', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  wolves: { id: 'wolves', name: 'Wolverhampton', shortName: 'WOL', espnTeamId: 380, primaryColor: '#FDB913', secondaryColor: '#231F20', league: 'Premier League', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  crystal_palace: { id: 'crystal_palace', name: 'Crystal Palace', shortName: 'CRY', espnTeamId: 384, primaryColor: '#1B458F', secondaryColor: '#C4122E', league: 'Premier League', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  brentford: { id: 'brentford', name: 'Brentford FC', shortName: 'BRE', espnTeamId: 337, primaryColor: '#E30613', secondaryColor: '#FFFFFF', league: 'Premier League', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  fulham: { id: 'fulham', name: 'Fulham FC', shortName: 'FUL', espnTeamId: 370, primaryColor: '#111111', secondaryColor: '#FFFFFF', league: 'Premier League', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  bournemouth: { id: 'bournemouth', name: 'AFC Bournemouth', shortName: 'BOU', espnTeamId: 349, primaryColor: '#DA291C', secondaryColor: '#000000', league: 'Premier League', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  nottingham_forest: { id: 'nottingham_forest', name: 'Nottingham Forest', shortName: 'NFO', espnTeamId: 393, primaryColor: '#DD0000', secondaryColor: '#FFFFFF', league: 'Premier League', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  leeds: { id: 'leeds', name: 'Leeds United', shortName: 'LEE', espnTeamId: 357, primaryColor: '#FFCD00', secondaryColor: '#1D428A', league: 'Premier League', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  sunderland: { id: 'sunderland', name: 'Sunderland AFC', shortName: 'SUN', espnTeamId: 366, primaryColor: '#EB172B', secondaryColor: '#FFFFFF', league: 'Premier League', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  blackburn: { id: 'blackburn', name: 'Blackburn Rovers', shortName: 'BBR', espnTeamId: 365, primaryColor: '#009EE0', secondaryColor: '#FFFFFF', league: 'Premier League', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },

  // === LA LIGA (16) ===
  real_madrid: { id: 'real_madrid', name: 'Real Madryt', shortName: 'RMA', espnTeamId: 86, primaryColor: '#FEBE10', secondaryColor: '#00529F', league: 'La Liga', flag: '🇪🇸' },
  barcelona: { id: 'barcelona', name: 'FC Barcelona', shortName: 'BAR', espnTeamId: 83, primaryColor: '#A50044', secondaryColor: '#004D98', league: 'La Liga', flag: '🇪🇸' },
  atletico: { id: 'atletico', name: 'Atlético Madryt', shortName: 'ATM', espnTeamId: 1068, primaryColor: '#CB3524', secondaryColor: '#272E61', league: 'La Liga', flag: '🇪🇸' },
  sevilla: { id: 'sevilla', name: 'Sevilla FC', shortName: 'SEV', espnTeamId: 243, primaryColor: '#D4001F', secondaryColor: '#FFFFFF', league: 'La Liga', flag: '🇪🇸' },
  valencia: { id: 'valencia', name: 'Valencia CF', shortName: 'VAL', espnTeamId: 94, primaryColor: '#EE3524', secondaryColor: '#FF7900', league: 'La Liga', flag: '🇪🇸' },
  villarreal: { id: 'villarreal', name: 'Villarreal CF', shortName: 'VIL', espnTeamId: 102, primaryColor: '#FFE114', secondaryColor: '#005187', league: 'La Liga', flag: '🇪🇸' },
  real_sociedad: { id: 'real_sociedad', name: 'Real Sociedad', shortName: 'RSO', espnTeamId: 89, primaryColor: '#0067B1', secondaryColor: '#FFFFFF', league: 'La Liga', flag: '🇪🇸' },
  athletic_bilbao: { id: 'athletic_bilbao', name: 'Athletic Club', shortName: 'ATH', espnTeamId: 93, primaryColor: '#EE2523', secondaryColor: '#FFFFFF', league: 'La Liga', flag: '🇪🇸' },
  betis: { id: 'betis', name: 'Real Betis', shortName: 'BET', espnTeamId: 244, primaryColor: '#0BB363', secondaryColor: '#FFFFFF', league: 'La Liga', flag: '🇪🇸' },
  celta: { id: 'celta', name: 'Celta Vigo', shortName: 'CEL', espnTeamId: 85, primaryColor: '#8AC3EE', secondaryColor: '#E5254E', league: 'La Liga', flag: '🇪🇸' },
  girona: { id: 'girona', name: 'Girona FC', shortName: 'GIR', espnTeamId: 9812, primaryColor: '#CD2534', secondaryColor: '#FFFFFF', league: 'La Liga', flag: '🇪🇸' },
  mallorca: { id: 'mallorca', name: 'RCD Mallorca', shortName: 'MLL', espnTeamId: 84, primaryColor: '#E20613', secondaryColor: '#000000', league: 'La Liga', flag: '🇪🇸' },
  getafe: { id: 'getafe', name: 'Getafe CF', shortName: 'GET', espnTeamId: 2922, primaryColor: '#005999', secondaryColor: '#FFFFFF', league: 'La Liga', flag: '🇪🇸' },
  espanyol: { id: 'espanyol', name: 'RCD Espanyol', shortName: 'ESP', espnTeamId: 88, primaryColor: '#007FC8', secondaryColor: '#FFFFFF', league: 'La Liga', flag: '🇪🇸' },
  osasuna: { id: 'osasuna', name: 'CA Osasuna', shortName: 'OSA', espnTeamId: 97, primaryColor: '#D91A21', secondaryColor: '#0A346F', league: 'La Liga', flag: '🇪🇸' },
  rayo_vallecano: { id: 'rayo_vallecano', name: 'Rayo Vallecano', shortName: 'RAY', espnTeamId: 101, primaryColor: '#E53027', secondaryColor: '#FFFFFF', league: 'La Liga', flag: '🇪🇸' },

  // === BUNDESLIGA (16) ===
  bayern: { id: 'bayern', name: 'Bayern Monachium', shortName: 'BAY', espnTeamId: 132, primaryColor: '#DC052D', secondaryColor: '#0066B2', league: 'Bundesliga', flag: '🇩🇪' },
  dortmund: { id: 'dortmund', name: 'Borussia Dortmund', shortName: 'BVB', espnTeamId: 124, primaryColor: '#FDE100', secondaryColor: '#000000', league: 'Bundesliga', flag: '🇩🇪' },
  leverkusen: { id: 'leverkusen', name: 'Bayer Leverkusen', shortName: 'LEV', espnTeamId: 131, primaryColor: '#E32221', secondaryColor: '#000000', league: 'Bundesliga', flag: '🇩🇪' },
  rb_leipzig: { id: 'rb_leipzig', name: 'RB Lipsk', shortName: 'RBL', espnTeamId: 11420, primaryColor: '#DD0741', secondaryColor: '#001F47', league: 'Bundesliga', flag: '🇩🇪' },
  frankfurt: { id: 'frankfurt', name: 'Eintracht Frankfurt', shortName: 'SGE', espnTeamId: 125, primaryColor: '#E1000F', secondaryColor: '#000000', league: 'Bundesliga', flag: '🇩🇪' },
  stuttgart: { id: 'stuttgart', name: 'VfB Stuttgart', shortName: 'VFB', espnTeamId: 134, primaryColor: '#E32219', secondaryColor: '#FFFFFF', league: 'Bundesliga', flag: '🇩🇪' },
  wolfsburg: { id: 'wolfsburg', name: 'VfL Wolfsburg', shortName: 'WOB', espnTeamId: 138, primaryColor: '#65B32E', secondaryColor: '#FFFFFF', league: 'Bundesliga', flag: '🇩🇪' },
  gladbach: { id: 'gladbach', name: "Borussia M'gladbach", shortName: 'BMG', espnTeamId: 268, primaryColor: '#000000', secondaryColor: '#259B24', league: 'Bundesliga', flag: '🇩🇪' },
  schalke: { id: 'schalke', name: 'FC Schalke 04', shortName: 'S04', espnTeamId: 133, primaryColor: '#004D9D', secondaryColor: '#FFFFFF', league: 'Bundesliga', flag: '🇩🇪' },
  werder: { id: 'werder', name: 'Werder Brema', shortName: 'SVW', espnTeamId: 137, primaryColor: '#1D9053', secondaryColor: '#FFFFFF', league: 'Bundesliga', flag: '🇩🇪' },
  freiburg: { id: 'freiburg', name: 'SC Freiburg', shortName: 'SCF', espnTeamId: 126, primaryColor: '#000000', secondaryColor: '#E30613', league: 'Bundesliga', flag: '🇩🇪' },
  hoffenheim: { id: 'hoffenheim', name: 'TSG Hoffenheim', shortName: 'TSG', espnTeamId: 7911, primaryColor: '#1961B5', secondaryColor: '#FFFFFF', league: 'Bundesliga', flag: '🇩🇪' },
  hamburg: { id: 'hamburg', name: 'Hamburger SV', shortName: 'HSV', espnTeamId: 127, primaryColor: '#0A3F86', secondaryColor: '#FFFFFF', league: 'Bundesliga', flag: '🇩🇪' },
  mainz: { id: 'mainz', name: '1. FSV Mainz 05', shortName: 'M05', espnTeamId: 2950, primaryColor: '#C3141E', secondaryColor: '#FFFFFF', league: 'Bundesliga', flag: '🇩🇪' },
  cologne: { id: 'cologne', name: '1. FC Köln', shortName: 'KOE', espnTeamId: 122, primaryColor: '#ED1C24', secondaryColor: '#FFFFFF', league: 'Bundesliga', flag: '🇩🇪' },
  union_berlin: { id: 'union_berlin', name: 'Union Berlin', shortName: 'FCU', espnTeamId: 598, primaryColor: '#EB1923', secondaryColor: '#FFD600', league: 'Bundesliga', flag: '🇩🇪' },

  // === SERIE A (14) ===
  juventus: { id: 'juventus', name: 'Juventus FC', shortName: 'JUV', espnTeamId: 111, primaryColor: '#000000', secondaryColor: '#FFFFFF', league: 'Serie A', flag: '🇮🇹' },
  ac_milan: { id: 'ac_milan', name: 'AC Milan', shortName: 'MIL', espnTeamId: 103, primaryColor: '#FB090B', secondaryColor: '#000000', league: 'Serie A', flag: '🇮🇹' },
  inter: { id: 'inter', name: 'Inter Mediolan', shortName: 'INT', espnTeamId: 110, primaryColor: '#010E80', secondaryColor: '#000000', league: 'Serie A', flag: '🇮🇹' },
  napoli: { id: 'napoli', name: 'SSC Napoli', shortName: 'NAP', espnTeamId: 114, primaryColor: '#12A0D7', secondaryColor: '#FFFFFF', league: 'Serie A', flag: '🇮🇹' },
  roma: { id: 'roma', name: 'AS Roma', shortName: 'ROM', espnTeamId: 104, primaryColor: '#8E1F2F', secondaryColor: '#F0BC42', league: 'Serie A', flag: '🇮🇹' },
  lazio: { id: 'lazio', name: 'SS Lazio', shortName: 'LAZ', espnTeamId: 112, primaryColor: '#87D8F7', secondaryColor: '#FFFFFF', league: 'Serie A', flag: '🇮🇹' },
  atalanta: { id: 'atalanta', name: 'Atalanta BC', shortName: 'ATA', espnTeamId: 105, primaryColor: '#1E71B8', secondaryColor: '#000000', league: 'Serie A', flag: '🇮🇹' },
  fiorentina: { id: 'fiorentina', name: 'ACF Fiorentina', shortName: 'FIO', espnTeamId: 109, primaryColor: '#482E92', secondaryColor: '#FFFFFF', league: 'Serie A', flag: '🇮🇹' },
  bologna: { id: 'bologna', name: 'Bologna FC', shortName: 'BOL', espnTeamId: 107, primaryColor: '#1A2F48', secondaryColor: '#A21C26', league: 'Serie A', flag: '🇮🇹' },
  torino: { id: 'torino', name: 'Torino FC', shortName: 'TOR', espnTeamId: 239, primaryColor: '#8A1E03', secondaryColor: '#FFFFFF', league: 'Serie A', flag: '🇮🇹' },
  udinese: { id: 'udinese', name: 'Udinese Calcio', shortName: 'UDI', espnTeamId: 118, primaryColor: '#000000', secondaryColor: '#FFFFFF', league: 'Serie A', flag: '🇮🇹' },
  parma: { id: 'parma', name: 'Parma Calcio', shortName: 'PAR', espnTeamId: 115, primaryColor: '#FFD200', secondaryColor: '#004B91', league: 'Serie A', flag: '🇮🇹' },
  genoa: { id: 'genoa', name: 'Genoa CFC', shortName: 'GEN', espnTeamId: 3263, primaryColor: '#AD1919', secondaryColor: '#002B5C', league: 'Serie A', flag: '🇮🇹' },
  sampdoria: { id: 'sampdoria', name: 'UC Sampdoria', shortName: 'SAM', espnTeamId: 2734, primaryColor: '#005AA9', secondaryColor: '#E30613', league: 'Serie A', flag: '🇮🇹' },

  // === LIGUE 1 & EUROPE (20) ===
  psg: { id: 'psg', name: 'Paris Saint-Germain', shortName: 'PSG', espnTeamId: 160, primaryColor: '#004170', secondaryColor: '#DA291C', league: 'Ligue 1', flag: '🇫🇷' },
  monaco: { id: 'monaco', name: 'AS Monaco', shortName: 'ASM', espnTeamId: 174, primaryColor: '#E51B22', secondaryColor: '#FFFFFF', league: 'Ligue 1', flag: '🇫🇷' },
  lyon: { id: 'lyon', name: 'Olympique Lyon', shortName: 'OL', espnTeamId: 167, primaryColor: '#14387F', secondaryColor: '#DA0812', league: 'Ligue 1', flag: '🇫🇷' },
  marseille: { id: 'marseille', name: 'Olympique Marsylia', shortName: 'OM', espnTeamId: 176, primaryColor: '#2FAEE0', secondaryColor: '#FFFFFF', league: 'Ligue 1', flag: '🇫🇷' },
  lille: { id: 'lille', name: 'LOSC Lille', shortName: 'LIL', espnTeamId: 166, primaryColor: '#E01E13', secondaryColor: '#1B2D51', league: 'Ligue 1', flag: '🇫🇷' },
  rennes: { id: 'rennes', name: 'Stade Rennais', shortName: 'REN', espnTeamId: 169, primaryColor: '#E4002B', secondaryColor: '#000000', league: 'Ligue 1', flag: '🇫🇷' },
  nice: { id: 'nice', name: 'OGC Nice', shortName: 'NIC', espnTeamId: 2502, primaryColor: '#CC0000', secondaryColor: '#000000', league: 'Ligue 1', flag: '🇫🇷' },
  lens: { id: 'lens', name: 'RC Lens', shortName: 'LEN', espnTeamId: 175, primaryColor: '#EC1C24', secondaryColor: '#FFDD00', league: 'Ligue 1', flag: '🇫🇷' },
  ajax: { id: 'ajax', name: 'AFC Ajax', shortName: 'AJA', espnTeamId: 139, primaryColor: '#D2122E', secondaryColor: '#FFFFFF', league: 'Eredivisie', flag: '🇳🇱' },
  psv: { id: 'psv', name: 'PSV Eindhoven', shortName: 'PSV', espnTeamId: 148, primaryColor: '#ED1C24', secondaryColor: '#FFFFFF', league: 'Eredivisie', flag: '🇳🇱' },
  feyenoord: { id: 'feyenoord', name: 'Feyenoord Rotterdam', shortName: 'FEY', espnTeamId: 142, primaryColor: '#EE1C25', secondaryColor: '#000000', league: 'Eredivisie', flag: '🇳🇱' },
  benfica: { id: 'benfica', name: 'SL Benfica', shortName: 'BEN', espnTeamId: 1929, primaryColor: '#E83030', secondaryColor: '#FFFFFF', league: 'Primeira Liga', flag: '🇵🇹' },
  porto: { id: 'porto', name: 'FC Porto', shortName: 'POR', espnTeamId: 437, primaryColor: '#00428C', secondaryColor: '#FFFFFF', league: 'Primeira Liga', flag: '🇵🇹' },
  sporting: { id: 'sporting', name: 'Sporting CP', shortName: 'SCP', espnTeamId: 2250, primaryColor: '#008057', secondaryColor: '#FFFFFF', league: 'Primeira Liga', flag: '🇵🇹' },
  celtic: { id: 'celtic', name: 'Celtic FC', shortName: 'CEL', espnTeamId: 256, primaryColor: '#018749', secondaryColor: '#FFFFFF', league: 'Scottish Premiership', flag: '🏴󠁧󠁢󠁳󠁣󠁴󠁿' },
  rangers: { id: 'rangers', name: 'Rangers FC', shortName: 'RAN', espnTeamId: 257, primaryColor: '#1B458F', secondaryColor: '#E30613', league: 'Scottish Premiership', flag: '🏴󠁧󠁢󠁳󠁣󠁴󠁿' },
  galatasaray: { id: 'galatasaray', name: 'Galatasaray SK', shortName: 'GAL', espnTeamId: 432, primaryColor: '#A90432', secondaryColor: '#FDB912', league: 'Süper Lig', flag: '🇹🇷' },
  fenerbahce: { id: 'fenerbahce', name: 'Fenerbahçe SK', shortName: 'FEN', espnTeamId: 436, primaryColor: '#002D72', secondaryColor: '#FFED00', league: 'Süper Lig', flag: '🇹🇷' },
  besiktas: { id: 'besiktas', name: 'Beşiktaş JK', shortName: 'BJK', espnTeamId: 1895, primaryColor: '#000000', secondaryColor: '#FFFFFF', league: 'Süper Lig', flag: '🇹🇷' },
  salzburg: { id: 'salzburg', name: 'RB Salzburg', shortName: 'SAL', espnTeamId: 2790, primaryColor: '#DD0741', secondaryColor: '#FFFFFF', league: 'Bundesliga (AT)', flag: '🇦🇹' },

  // === POLISH EKSTRAKLASA, SAUDI PRO, MLS & SOUTH AMERICA (14) ===
  lech: { id: 'lech', name: 'Lech Poznań', shortName: 'LPO', espnTeamId: 2990, primaryColor: '#0055A4', secondaryColor: '#FFFFFF', league: 'Ekstraklasa', flag: '🇵🇱' },
  legia: { id: 'legia', name: 'Legia Warszawa', shortName: 'LEG', espnTeamId: 555, primaryColor: '#007A33', secondaryColor: '#D9232E', league: 'Ekstraklasa', flag: '🇵🇱' },
  wisla_krakow: { id: 'wisla_krakow', name: 'Wisła Kraków', shortName: 'WIS', espnTeamId: 488, primaryColor: '#D40026', secondaryColor: '#0055A4', league: 'Ekstraklasa', flag: '🇵🇱' },
  jagiellonia: { id: 'jagiellonia', name: 'Jagiellonia Białystok', shortName: 'JAG', espnTeamId: 11505, primaryColor: '#FFD100', secondaryColor: '#DA291C', league: 'Ekstraklasa', flag: '🇵🇱' },
  rakow: { id: 'rakow', name: 'Raków Częstochowa', shortName: 'RAK', espnTeamId: 21005, primaryColor: '#CC0000', secondaryColor: '#0038A8', league: 'Ekstraklasa', flag: '🇵🇱' },
  inter_miami: { id: 'inter_miami', name: 'Inter Miami', shortName: 'MIA', espnTeamId: 20232, primaryColor: '#F7B5CD', secondaryColor: '#231F20', league: 'MLS', flag: '🇺🇸' },
  al_nassr: { id: 'al_nassr', name: 'Al-Nassr', shortName: 'NAS', espnTeamId: 817, primaryColor: '#FFE600', secondaryColor: '#004A99', league: 'Saudi Pro League', flag: '🇸🇦' },
  al_hilal: { id: 'al_hilal', name: 'Al-Hilal', shortName: 'HIL', espnTeamId: 929, primaryColor: '#0047AB', secondaryColor: '#FFFFFF', league: 'Saudi Pro League', flag: '🇸🇦' },
  al_ittihad: { id: 'al_ittihad', name: 'Al-Ittihad', shortName: 'ITT', espnTeamId: 1581, primaryColor: '#FFD700', secondaryColor: '#000000', league: 'Saudi Pro League', flag: '🇸🇦' },
  al_ahli: { id: 'al_ahli', name: 'Al-Ahli', shortName: 'AHL', espnTeamId: 1579, primaryColor: '#007A3D', secondaryColor: '#FFFFFF', league: 'Saudi Pro League', flag: '🇸🇦' },
  flamengo: { id: 'flamengo', name: 'CR Flamengo', shortName: 'FLA', espnTeamId: 819, primaryColor: '#C52613', secondaryColor: '#000000', league: 'Brasileirão', flag: '🇧🇷' },
  santos: { id: 'santos', name: 'Santos FC', shortName: 'SAN', espnTeamId: 2674, primaryColor: '#000000', secondaryColor: '#FFFFFF', league: 'Brasileirão', flag: '🇧🇷' },
  river_plate: { id: 'river_plate', name: 'River Plate', shortName: 'RIV', espnTeamId: 16, primaryColor: '#D81E05', secondaryColor: '#FFFFFF', league: 'Primera División', flag: '🇦🇷' },
  boca_juniors: { id: 'boca_juniors', name: 'Boca Juniors', shortName: 'BOC', espnTeamId: 5, primaryColor: '#003D86', secondaryColor: '#F6C215', league: 'Primera División', flag: '🇦🇷' },
};

/**
 * Additional historical, domestic & global clubs referenced in player career timelines.
 */
const EXTRA_GAME_CLUBS: Record<string, GameClubMeta> = {
  // Spain
  malaga: { id: 'malaga', name: 'Málaga CF', shortName: 'MAL', flag: '🇪🇸' },
  las_palmas: { id: 'las_palmas', name: 'UD Las Palmas', shortName: 'LPA', flag: '🇪🇸' },
  alaves: { id: 'alaves', name: 'Deportivo Alavés', shortName: 'ALA', flag: '🇪🇸' },
  levante: { id: 'levante', name: 'Levante UD', shortName: 'LEV', flag: '🇪🇸' },
  elche: { id: 'elche', name: 'Elche CF', shortName: 'ELC', flag: '🇪🇸' },
  deportivo: { id: 'deportivo', name: 'Deportivo La Coruña', shortName: 'DEP', flag: '🇪🇸' },
  zaragoza: { id: 'zaragoza', name: 'Real Zaragoza', shortName: 'ZAR', flag: '🇪🇸' },
  valladolid: { id: 'valladolid', name: 'Real Valladolid', shortName: 'VLL', flag: '🇪🇸' },
  granada: { id: 'granada', name: 'Granada CF', shortName: 'GRA', flag: '🇪🇸' },
  racing_santander: { id: 'racing_santander', name: 'Racing Santander', shortName: 'RAC', flag: '🇪🇸' },
  sporting_gijon: { id: 'sporting_gijon', name: 'Sporting Gijón', shortName: 'SPG', flag: '🇪🇸' },
  real_oviedo: { id: 'real_oviedo', name: 'Real Oviedo', shortName: 'OVI', flag: '🇪🇸' },
  cadiz: { id: 'cadiz', name: 'Cádiz CF', shortName: 'CAD', flag: '🇪🇸' },
  almeria: { id: 'almeria', name: 'UD Almería', shortName: 'ALM', flag: '🇪🇸' },
  eibar: { id: 'eibar', name: 'SD Eibar', shortName: 'EIB', flag: '🇪🇸' },
  tenerife: { id: 'tenerife', name: 'CD Tenerife', shortName: 'TEN', flag: '🇪🇸' },

  // England & Wales
  birmingham: { id: 'birmingham', name: 'Birmingham City', shortName: 'BIR', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  swansea: { id: 'swansea', name: 'Swansea City', shortName: 'SWA', flag: '🏴󠁧󠁢󠁷󠁬󠁳󠁿' },
  west_brom: { id: 'west_brom', name: 'West Bromwich', shortName: 'WBA', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  hull_city: { id: 'hull_city', name: 'Hull City', shortName: 'HUL', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  coventry: { id: 'coventry', name: 'Coventry City', shortName: 'COV', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  burnley: { id: 'burnley', name: 'Burnley FC', shortName: 'BUR', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  ipswich: { id: 'ipswich', name: 'Ipswich Town', shortName: 'IPS', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  sheffield_utd: { id: 'sheffield_utd', name: 'Sheffield United', shortName: 'SHU', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  middlesbrough: { id: 'middlesbrough', name: 'Middlesbrough FC', shortName: 'MID', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  bolton: { id: 'bolton', name: 'Bolton Wanderers', shortName: 'BOL', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  portsmouth: { id: 'portsmouth', name: 'Portsmouth FC', shortName: 'POR', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  stoke: { id: 'stoke', name: 'Stoke City', shortName: 'STK', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  qpr: { id: 'qpr', name: 'Queens Park Rangers', shortName: 'QPR', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  norwich: { id: 'norwich', name: 'Norwich City', shortName: 'NOR', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  watford: { id: 'watford', name: 'Watford FC', shortName: 'WAT', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  derby: { id: 'derby', name: 'Derby County', shortName: 'DER', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  charlton: { id: 'charlton', name: 'Charlton Athletic', shortName: 'CHA', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  wigan: { id: 'wigan', name: 'Wigan Athletic', shortName: 'WIG', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  cardiff: { id: 'cardiff', name: 'Cardiff City', shortName: 'CAR', flag: '🏴󠁧󠁢󠁷󠁬󠁳󠁿' },
  reading: { id: 'reading', name: 'Reading FC', shortName: 'REA', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  millwall: { id: 'millwall', name: 'Millwall FC', shortName: 'MIL', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  bristol_city: { id: 'bristol_city', name: 'Bristol City', shortName: 'BRC', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  preston: { id: 'preston', name: 'Preston North End', shortName: 'PNE', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  luton: { id: 'luton', name: 'Luton Town', shortName: 'LUT', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  sheffield_wed: { id: 'sheffield_wed', name: 'Sheffield Wednesday', shortName: 'SHW', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  mk_dons: { id: 'mk_dons', name: 'MK Dons', shortName: 'MKD', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
  barnsley: { id: 'barnsley', name: 'Barnsley FC', shortName: 'BAR', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },

  // Germany
  hertha: { id: 'hertha', name: 'Hertha BSC', shortName: 'BSC', flag: '🇩🇪' },
  augsburg: { id: 'augsburg', name: 'FC Augsburg', shortName: 'FCA', flag: '🇩🇪' },
  bochum: { id: 'bochum', name: 'VfL Bochum', shortName: 'BOC', flag: '🇩🇪' },
  hannover: { id: 'hannover', name: 'Hannover 96', shortName: 'H96', flag: '🇩🇪' },
  nurnberg: { id: 'nurnberg', name: '1. FC Nürnberg', shortName: 'FCN', flag: '🇩🇪' },
  kaiserslautern: { id: 'kaiserslautern', name: '1. FC Kaiserslautern', shortName: 'FCK', flag: '🇩🇪' },
  arminia: { id: 'arminia', name: 'Arminia Bielefeld', shortName: 'DSC', flag: '🇩🇪' },
  heidenheim: { id: 'heidenheim', name: '1. FC Heidenheim', shortName: 'HDH', flag: '🇩🇪' },
  karlsruhe: { id: 'karlsruhe', name: 'Karlsruher SC', shortName: 'KSC', flag: '🇩🇪' },
  munich_1860: { id: 'munich_1860', name: 'TSV 1860 Monachium', shortName: 'M60', flag: '🇩🇪' },
  st_pauli: { id: 'st_pauli', name: 'FC St. Pauli', shortName: 'STP', flag: '🇩🇪' },
  fortuna_dusseldorf: { id: 'fortuna_dusseldorf', name: 'Fortuna Düsseldorf', shortName: 'F95', flag: '🇩🇪' },
  energie_cottbus: { id: 'energie_cottbus', name: 'Energie Cottbus', shortName: 'FCE', flag: '🇩🇪' },
  hansa_rostock: { id: 'hansa_rostock', name: 'Hansa Rostock', shortName: 'FCH', flag: '🇩🇪' },
  greuther_furth: { id: 'greuther_furth', name: 'Greuther Fürth', shortName: 'SGF', flag: '🇩🇪' },
  paderborn: { id: 'paderborn', name: 'SC Paderborn', shortName: 'SCP', flag: '🇩🇪' },
  ingolstadt: { id: 'ingolstadt', name: 'FC Ingolstadt', shortName: 'FCI', flag: '🇩🇪' },

  // Italy
  palermo: { id: 'palermo', name: 'Palermo FC', shortName: 'PAL', flag: '🇮🇹' },
  sassuolo: { id: 'sassuolo', name: 'US Sassuolo', shortName: 'SAS', flag: '🇮🇹' },
  empoli: { id: 'empoli', name: 'Empoli FC', shortName: 'EMP', flag: '🇮🇹' },
  brescia: { id: 'brescia', name: 'Brescia Calcio', shortName: 'BRE', flag: '🇮🇹' },
  cagliari: { id: 'cagliari', name: 'Cagliari Calcio', shortName: 'CAG', flag: '🇮🇹' },
  spezia: { id: 'spezia', name: 'Spezia Calcio', shortName: 'SPE', flag: '🇮🇹' },
  verona: { id: 'verona', name: 'Hellas Verona', shortName: 'VER', flag: '🇮🇹' },
  monza: { id: 'monza', name: 'AC Monza', shortName: 'MON', flag: '🇮🇹' },
  salernitana: { id: 'salernitana', name: 'US Salernitana', shortName: 'SAL', flag: '🇮🇹' },
  benevento: { id: 'benevento', name: 'Benevento Calcio', shortName: 'BEN', flag: '🇮🇹' },
  como: { id: 'como', name: 'Como 1907', shortName: 'COM', flag: '🇮🇹' },
  lecce: { id: 'lecce', name: 'US Lecce', shortName: 'LEC', flag: '🇮🇹' },
  venezia: { id: 'venezia', name: 'Venezia FC', shortName: 'VEN', flag: '🇮🇹' },
  chievo: { id: 'chievo', name: 'Chievo Verona', shortName: 'CHI', flag: '🇮🇹' },
  pescara: { id: 'pescara', name: 'Delfino Pescara', shortName: 'PES', flag: '🇮🇹' },
  bari: { id: 'bari', name: 'SSC Bari', shortName: 'BAR', flag: '🇮🇹' },
  perugia: { id: 'perugia', name: 'AC Perugia', shortName: 'PER', flag: '🇮🇹' },
  vicenza: { id: 'vicenza', name: 'LR Vicenza', shortName: 'VIC', flag: '🇮🇹' },
  cremonese: { id: 'cremonese', name: 'US Cremonese', shortName: 'CRE', flag: '🇮🇹' },
  catania: { id: 'catania', name: 'Catania FC', shortName: 'CAT', flag: '🇮🇹' },
  livorno: { id: 'livorno', name: 'AS Livorno', shortName: 'LIV', flag: '🇮🇹' },
  siena: { id: 'siena', name: 'AC Siena', shortName: 'SIE', flag: '🇮🇹' },
  frosinone: { id: 'frosinone', name: 'Frosinone Calcio', shortName: 'FRO', flag: '🇮🇹' },
  spal: { id: 'spal', name: 'SPAL', shortName: 'SPA', flag: '🇮🇹' },

  // France
  bordeaux: { id: 'bordeaux', name: 'Girondins Bordeaux', shortName: 'BOR', flag: '🇫🇷' },
  saint_etienne: { id: 'saint_etienne', name: 'AS Saint-Étienne', shortName: 'ASSE', flag: '🇫🇷' },
  reims: { id: 'reims', name: 'Stade de Reims', shortName: 'REI', flag: '🇫🇷' },
  caen: { id: 'caen', name: 'SM Caen', shortName: 'CAE', flag: '🇫🇷' },
  le_havre: { id: 'le_havre', name: 'Le Havre AC', shortName: 'HAC', flag: '🇫🇷' },
  strasbourg: { id: 'strasbourg', name: 'RC Strasbourg', shortName: 'STR', flag: '🇫🇷' },
  brest: { id: 'brest', name: 'Stade Brestois', shortName: 'SB29', flag: '🇫🇷' },
  toulouse: { id: 'toulouse', name: 'Toulouse FC', shortName: 'TFC', flag: '🇫🇷' },
  auxerre: { id: 'auxerre', name: 'AJ Auxerre', shortName: 'AJA', flag: '🇫🇷' },
  nantes: { id: 'nantes', name: 'FC Nantes', shortName: 'FCN', flag: '🇫🇷' },
  montpellier: { id: 'montpellier', name: 'Montpellier HSC', shortName: 'MHSC', flag: '🇫🇷' },
  lorient: { id: 'lorient', name: 'FC Lorient', shortName: 'FCL', flag: '🇫🇷' },
  metz: { id: 'metz', name: 'FC Metz', shortName: 'FCM', flag: '🇫🇷' },
  sochaux: { id: 'sochaux', name: 'FC Sochaux', shortName: 'FCS', flag: '🇫🇷' },
  bastia: { id: 'bastia', name: 'SC Bastia', shortName: 'SCB', flag: '🇫🇷' },
  angers: { id: 'angers', name: 'Angers SCO', shortName: 'SCO', flag: '🇫🇷' },
  cannes: { id: 'cannes', name: 'AS Cannes', shortName: 'CAN', flag: '🇫🇷' },
  guingamp: { id: 'guingamp', name: 'EA Guingamp', shortName: 'EAG', flag: '🇫🇷' },
  nancy: { id: 'nancy', name: 'AS Nancy', shortName: 'ASN', flag: '🇫🇷' },
  sedan: { id: 'sedan', name: 'CS Sedan', shortName: 'SED', flag: '🇫🇷' },

  // Netherlands, Portugal, Belgium, Scotland, Austria, Switzerland
  az_alkmaar: { id: 'az_alkmaar', name: 'AZ Alkmaar', shortName: 'AZ', flag: '🇳🇱' },
  groningen: { id: 'groningen', name: 'FC Groningen', shortName: 'GRO', flag: '🇳🇱' },
  twente: { id: 'twente', name: 'FC Twente', shortName: 'TWE', flag: '🇳🇱' },
  utrecht: { id: 'utrecht', name: 'FC Utrecht', shortName: 'UTR', flag: '🇳🇱' },
  heerenveen: { id: 'heerenveen', name: 'SC Heerenveen', shortName: 'HEE', flag: '🇳🇱' },
  vitesse: { id: 'vitesse', name: 'Vitesse Arnhem', shortName: 'VIT', flag: '🇳🇱' },
  sparta_rotterdam: { id: 'sparta_rotterdam', name: 'Sparta Rotterdam', shortName: 'SPA', flag: '🇳🇱' },
  nec: { id: 'nec', name: 'NEC Nijmegen', shortName: 'NEC', flag: '🇳🇱' },
  willem_ii: { id: 'willem_ii', name: 'Willem II', shortName: 'WIL', flag: '🇳🇱' },
  braga: { id: 'braga', name: 'SC Braga', shortName: 'BRA', flag: '🇵🇹' },
  boavista: { id: 'boavista', name: 'Boavista FC', shortName: 'BOA', flag: '🇵🇹' },
  vitoria_guimaraes: { id: 'vitoria_guimaraes', name: 'Vitória Guimarães', shortName: 'VSC', flag: '🇵🇹' },
  rio_ave: { id: 'rio_ave', name: 'Rio Ave FC', shortName: 'RIO', flag: '🇵🇹' },
  famalicao: { id: 'famalicao', name: 'FC Famalicão', shortName: 'FAM', flag: '🇵🇹' },
  basel: { id: 'basel', name: 'FC Basel', shortName: 'BAS', flag: '🇨🇭' },
  young_boys: { id: 'young_boys', name: 'BSC Young Boys', shortName: 'YB', flag: '🇨🇭' },
  zurich: { id: 'zurich', name: 'FC Zürich', shortName: 'FCZ', flag: '🇨🇭' },
  grasshoppers: { id: 'grasshoppers', name: 'Grasshopper Club', shortName: 'GCZ', flag: '🇨🇭' },
  anderlecht: { id: 'anderlecht', name: 'RSC Anderlecht', shortName: 'AND', flag: '🇧🇪' },
  genk: { id: 'genk', name: 'KRC Genk', shortName: 'GNK', flag: '🇧🇪' },
  club_brugge: { id: 'club_brugge', name: 'Club Brugge', shortName: 'BRU', flag: '🇧🇪' },
  standard_liege: { id: 'standard_liege', name: 'Standard Liège', shortName: 'STL', flag: '🇧🇪' },
  gent: { id: 'gent', name: 'KAA Gent', shortName: 'GNT', flag: '🇧🇪' },
  antwerp: { id: 'antwerp', name: 'Royal Antwerp', shortName: 'ANT', flag: '🇧🇪' },
  union_sg: { id: 'union_sg', name: 'Union SG', shortName: 'USG', flag: '🇧🇪' },
  aberdeen: { id: 'aberdeen', name: 'Aberdeen FC', shortName: 'ABE', flag: '🏴󠁧󠁢󠁳󠁣󠁴󠁿' },
  hearts: { id: 'hearts', name: 'Heart of Midlothian', shortName: 'HEA', flag: '🏴󠁧󠁢󠁳󠁣󠁴󠁿' },
  hibernian: { id: 'hibernian', name: 'Hibernian FC', shortName: 'HIB', flag: '🏴󠁧󠁢󠁳󠁣󠁴󠁿' },
  dundee_united: { id: 'dundee_united', name: 'Dundee United', shortName: 'DUN', flag: '🏴󠁧󠁢󠁳󠁣󠁴󠁿' },
  sturm_graz: { id: 'sturm_graz', name: 'Sturm Graz', shortName: 'STU', flag: '🇦🇹' },
  rapid_vienna: { id: 'rapid_vienna', name: 'Rapid Wiedeń', shortName: 'RAP', flag: '🇦🇹' },
  austria_vienna: { id: 'austria_vienna', name: 'Austria Wiedeń', shortName: 'AUS', flag: '🇦🇹' },
  lask: { id: 'lask', name: 'LASK Linz', shortName: 'LAS', flag: '🇦🇹' },

  // Turkey, Eastern Europe, Nordic, Greece
  basaksehir: { id: 'basaksehir', name: 'Başakşehir FK', shortName: 'IBF', flag: '🇹🇷' },
  sivasspor: { id: 'sivasspor', name: 'Sivasspor', shortName: 'SIV', flag: '🇹🇷' },
  trabzonspor: { id: 'trabzonspor', name: 'Trabzonspor', shortName: 'TRA', flag: '🇹🇷' },
  antalyaspor: { id: 'antalyaspor', name: 'Antalyaspor', shortName: 'ANT', flag: '🇹🇷' },
  alanyaspor: { id: 'alanyaspor', name: 'Alanyaspor', shortName: 'ALA', flag: '🇹🇷' },
  dinamo_zagreb: { id: 'dinamo_zagreb', name: 'Dinamo Zagrzeb', shortName: 'DZG', flag: '🇭🇷' },
  hajduk_split: { id: 'hajduk_split', name: 'Hajduk Split', shortName: 'HAJ', flag: '🇭🇷' },
  red_star: { id: 'red_star', name: 'Crvena Zvezda', shortName: 'CZV', flag: '🇷🇸' },
  partizan: { id: 'partizan', name: 'Partizan Belgrad', shortName: 'PAR', flag: '🇷🇸' },
  dynamo_kyiv: { id: 'dynamo_kyiv', name: 'Dynamo Kijów', shortName: 'DKY', flag: '🇺🇦' },
  shakhtar: { id: 'shakhtar', name: 'Szachtar Donieck', shortName: 'SHK', flag: '🇺🇦' },
  dnipro: { id: 'dnipro', name: 'Dnipro', shortName: 'DNI', flag: '🇺🇦' },
  sparta_prague: { id: 'sparta_prague', name: 'Sparta Praga', shortName: 'SPA', flag: '🇨🇿' },
  slavia_prague: { id: 'slavia_prague', name: 'Slavia Praga', shortName: 'SLA', flag: '🇨🇿' },
  viktoria_plzen: { id: 'viktoria_plzen', name: 'Viktoria Pilzno', shortName: 'PLZ', flag: '🇨🇿' },
  slovan_bratislava: { id: 'slovan_bratislava', name: 'Slovan Bratysława', shortName: 'SLO', flag: '🇸🇰' },
  steaua: { id: 'steaua', name: 'Steaua Bukareszt', shortName: 'STE', flag: '🇷🇴' },
  cska_sofia: { id: 'cska_sofia', name: 'CSKA Sofia', shortName: 'CSK', flag: '🇧🇬' },
  ferencvaros: { id: 'ferencvaros', name: 'Ferencváros', shortName: 'FTC', flag: '🇭🇺' },
  honved: { id: 'honved', name: 'Budapest Honvéd', shortName: 'HON', flag: '🇭🇺' },
  molde: { id: 'molde', name: 'Molde FK', shortName: 'MOL', flag: '🇳🇴' },
  rosenborg: { id: 'rosenborg', name: 'Rosenborg BK', shortName: 'RBK', flag: '🇳🇴' },
  bodo_glimt: { id: 'bodo_glimt', name: 'Bodø/Glimt', shortName: 'BOD', flag: '🇳🇴' },
  malmo: { id: 'malmo', name: 'Malmö FF', shortName: 'MFF', flag: '🇸🇪' },
  aik: { id: 'aik', name: 'AIK Solna', shortName: 'AIK', flag: '🇸🇪' },
  ifk_goteborg: { id: 'ifk_goteborg', name: 'IFK Göteborg', shortName: 'IFK', flag: '🇸🇪' },
  helsingborg: { id: 'helsingborg', name: 'Helsingborgs IF', shortName: 'HIF', flag: '🇸🇪' },
  djurgarden: { id: 'djurgarden', name: 'Djurgårdens IF', shortName: 'DIF', flag: '🇸🇪' },
  copenhagen: { id: 'copenhagen', name: 'FC Kopenhaga', shortName: 'FCK', flag: '🇩🇰' },
  brondby: { id: 'brondby', name: 'Brøndby IF', shortName: 'BIF', flag: '🇩🇰' },
  nordsjaelland: { id: 'nordsjaelland', name: 'FC Nordsjælland', shortName: 'FCN', flag: '🇩🇰' },
  midtjylland: { id: 'midtjylland', name: 'FC Midtjylland', shortName: 'FCM', flag: '🇩🇰' },
  olympiacos: { id: 'olympiacos', name: 'Olympiakos', shortName: 'OLY', flag: '🇬🇷' },
  paok: { id: 'paok', name: 'PAOK Saloniki', shortName: 'PAO', flag: '🇬🇷' },
  panathinaikos: { id: 'panathinaikos', name: 'Panathinaikos', shortName: 'PAN', flag: '🇬🇷' },
  aek_athens: { id: 'aek_athens', name: 'AEK Ateny', shortName: 'AEK', flag: '🇬🇷' },
  anorthosis: { id: 'anorthosis', name: 'Anorthosis', shortName: 'ANO', flag: '🇨🇾' },
  lokomotiv_moscow: { id: 'lokomotiv_moscow', name: 'Lokomotiw Moskwa', shortName: 'LOK', flag: '🇷🇺' },
  dynamo_moscow: { id: 'dynamo_moscow', name: 'Dynamo Moskwa', shortName: 'DMO', flag: '🇷🇺' },
  spartak_moscow: { id: 'spartak_moscow', name: 'Spartak Moskwa', shortName: 'SPM', flag: '🇷🇺' },
  cska_moscow: { id: 'cska_moscow', name: 'CSKA Moskwa', shortName: 'CSK', flag: '🇷🇺' },
  zenit: { id: 'zenit', name: 'Zenit Petersburg', shortName: 'ZEN', flag: '🇷🇺' },
  rubin_kazan: { id: 'rubin_kazan', name: 'Rubin Kazań', shortName: 'RUB', flag: '🇷🇺' },
  krasnodar: { id: 'krasnodar', name: 'FK Krasnodar', shortName: 'KRA', flag: '🇷🇺' },
  dinamo_tbilisi: { id: 'dinamo_tbilisi', name: 'Dinamo Tbilisi', shortName: 'DTB', flag: '🇬🇪' },

  // Poland
  widzew: { id: 'widzew', name: 'Widzew Łódź', shortName: 'WID', flag: '🇵🇱' },
  cracovia: { id: 'cracovia', name: 'Cracovia', shortName: 'CRA', flag: '🇵🇱' },
  gornik_zabrze: { id: 'gornik_zabrze', name: 'Górnik Zabrze', shortName: 'GOR', flag: '🇵🇱' },
  pogon_szczecin: { id: 'pogon_szczecin', name: 'Pogoń Szczecin', shortName: 'POG', flag: '🇵🇱' },
  lechia_gdansk: { id: 'lechia_gdansk', name: 'Lechia Gdańsk', shortName: 'LGD', flag: '🇵🇱' },
  znicz_pruszkow: { id: 'znicz_pruszkow', name: 'Znicz Pruszków', shortName: 'ZNI', flag: '🇵🇱' },
  ruch_chorzow: { id: 'ruch_chorzow', name: 'Ruch Chorzów', shortName: 'RUC', flag: '🇵🇱' },
  stal_mielec: { id: 'stal_mielec', name: 'Stal Mielec', shortName: 'STM', flag: '🇵🇱' },
  slask_wroclaw: { id: 'slask_wroclaw', name: 'Śląsk Wrocław', shortName: 'SLA', flag: '🇵🇱' },
  zaglebie_lubin: { id: 'zaglebie_lubin', name: 'Zagłębie Lubin', shortName: 'ZAG', flag: '🇵🇱' },
  piast_gliwice: { id: 'piast_gliwice', name: 'Piast Gliwice', shortName: 'PIA', flag: '🇵🇱' },
  polonia_warszawa: { id: 'polonia_warszawa', name: 'Polonia Warszawa', shortName: 'POL', flag: '🇵🇱' },
  korona_kielce: { id: 'korona_kielce', name: 'Korona Kielce', shortName: 'KOR', flag: '🇵🇱' },
  lks_lodz: { id: 'lks_lodz', name: 'ŁKS Łódź', shortName: 'LKS', flag: '🇵🇱' },
  warta_poznan: { id: 'warta_poznan', name: 'Warta Poznań', shortName: 'WAR', flag: '🇵🇱' },
  gks_katowice: { id: 'gks_katowice', name: 'GKS Katowice', shortName: 'GKS', flag: '🇵🇱' },
  szombierki: { id: 'szombierki', name: 'Szombierki Bytom', shortName: 'SZO', flag: '🇵🇱' },
  gwardia_warszawa: { id: 'gwardia_warszawa', name: 'Gwardia Warszawa', shortName: 'GWA', flag: '🇵🇱' },
  wisla_plock: { id: 'wisla_plock', name: 'Wisła Płock', shortName: 'WPL', flag: '🇵🇱' },

  // North America, Middle East, Asia & South America
  la_galaxy: { id: 'la_galaxy', name: 'LA Galaxy', shortName: 'LAG', flag: '🇺🇸' },
  lafc: { id: 'lafc', name: 'Los Angeles FC', shortName: 'LAFC', flag: '🇺🇸' },
  ny_red_bulls: { id: 'ny_red_bulls', name: 'New York Red Bulls', shortName: 'NYRB', flag: '🇺🇸' },
  nycfc: { id: 'nycfc', name: 'New York City FC', shortName: 'NYC', flag: '🇺🇸' },
  chicago_fire: { id: 'chicago_fire', name: 'Chicago Fire', shortName: 'CHI', flag: '🇺🇸' },
  charlotte_fc: { id: 'charlotte_fc', name: 'Charlotte FC', shortName: 'CLT', flag: '🇺🇸' },
  toronto_fc: { id: 'toronto_fc', name: 'Toronto FC', shortName: 'TOR', flag: '🇨🇦' },
  dc_united: { id: 'dc_united', name: 'D.C. United', shortName: 'DCU', flag: '🇺🇸' },
  atlanta_united: { id: 'atlanta_united', name: 'Atlanta United', shortName: 'ATL', flag: '🇺🇸' },
  orlando_city: { id: 'orlando_city', name: 'Orlando City', shortName: 'ORL', flag: '🇺🇸' },
  seattle_sounders: { id: 'seattle_sounders', name: 'Seattle Sounders', shortName: 'SEA', flag: '🇺🇸' },
  ny_cosmos: { id: 'ny_cosmos', name: 'New York Cosmos', shortName: 'COS', flag: '🇺🇸' },
  vancouver: { id: 'vancouver', name: 'Vancouver Whitecaps', shortName: 'VAN', flag: '🇨🇦' },
  cf_montreal: { id: 'cf_montreal', name: 'CF Montréal', shortName: 'MTL', flag: '🇨🇦' },
  new_england: { id: 'new_england', name: 'New England Revolution', shortName: 'NER', flag: '🇺🇸' },
  san_diego_fc: { id: 'san_diego_fc', name: 'San Diego FC', shortName: 'SDFC', flag: '🇺🇸' },
  al_shabab: { id: 'al_shabab', name: 'Al-Shabab', shortName: 'SHA', flag: '🇸🇦' },
  al_qadsiah: { id: 'al_qadsiah', name: 'Al-Qadsiah', shortName: 'QAD', flag: '🇸🇦' },
  al_ettifaq: { id: 'al_ettifaq', name: 'Al-Ettifaq', shortName: 'ETT', flag: '🇸🇦' },
  neom: { id: 'neom', name: 'Neom SC', shortName: 'NEO', flag: '🇸🇦' },
  al_sadd: { id: 'al_sadd', name: 'Al-Sadd', shortName: 'SAD', flag: '🇶🇦' },
  al_rayyan: { id: 'al_rayyan', name: 'Al-Rayyan', shortName: 'RAY', flag: '🇶🇦' },
  al_duhail: { id: 'al_duhail', name: 'Al-Duhail', shortName: 'DUH', flag: '🇶🇦' },
  al_arabi: { id: 'al_arabi', name: 'Al-Arabi', shortName: 'ARA', flag: '🇶🇦' },
  al_gharafa: { id: 'al_gharafa', name: 'Al-Gharafa', shortName: 'GHA', flag: '🇶🇦' },
  al_ain: { id: 'al_ain', name: 'Al-Ain', shortName: 'AIN', flag: '🇦🇪' },
  al_ahly: { id: 'al_ahly', name: 'Al Ahly', shortName: 'AHL', flag: '🇪🇬' },
  vissel_kobe: { id: 'vissel_kobe', name: 'Vissel Kobe', shortName: 'VIS', flag: '🇯🇵' },
  kawasaki: { id: 'kawasaki', name: 'Kawasaki Frontale', shortName: 'KAW', flag: '🇯🇵' },
  kashima: { id: 'kashima', name: 'Kashima Antlers', shortName: 'KAS', flag: '🇯🇵' },
  fc_seoul: { id: 'fc_seoul', name: 'FC Seoul', shortName: 'SEO', flag: '🇰🇷' },
  jeonbuk: { id: 'jeonbuk', name: 'Jeonbuk Hyundai', shortName: 'JEO', flag: '🇰🇷' },
  shanghai_port: { id: 'shanghai_port', name: 'Shanghai Port', shortName: 'SHP', flag: '🇨🇳' },
  guangzhou: { id: 'guangzhou', name: 'Guangzhou FC', shortName: 'GUA', flag: '🇨🇳' },
  tigres: { id: 'tigres', name: 'Tigres UANL', shortName: 'TIG', flag: '🇲🇽' },
  monterrey: { id: 'monterrey', name: 'CF Monterrey', shortName: 'MTY', flag: '🇲🇽' },
  club_america: { id: 'club_america', name: 'Club América', shortName: 'AME', flag: '🇲🇽' },
  chivas: { id: 'chivas', name: 'Chivas Guadalajara', shortName: 'CHI', flag: '🇲🇽' },
  pumas: { id: 'pumas', name: 'Pumas UNAM', shortName: 'PUM', flag: '🇲🇽' },
  pachuca: { id: 'pachuca', name: 'CF Pachuca', shortName: 'PAC', flag: '🇲🇽' },
  cruz_azul: { id: 'cruz_azul', name: 'Cruz Azul', shortName: 'CAZ', flag: '🇲🇽' },
  sao_paulo: { id: 'sao_paulo', name: 'São Paulo FC', shortName: 'SAO', flag: '🇧🇷' },
  palmeiras: { id: 'palmeiras', name: 'SE Palmeiras', shortName: 'PAL', flag: '🇧🇷' },
  gremio: { id: 'gremio', name: 'Grêmio', shortName: 'GRE', flag: '🇧🇷' },
  corinthians: { id: 'corinthians', name: 'SC Corinthians', shortName: 'COR', flag: '🇧🇷' },
  fluminense: { id: 'fluminense', name: 'Fluminense FC', shortName: 'FLU', flag: '🇧🇷' },
  cruzeiro: { id: 'cruzeiro', name: 'Cruzeiro EC', shortName: 'CRU', flag: '🇧🇷' },
  internacional: { id: 'internacional', name: 'SC Internacional', shortName: 'INT', flag: '🇧🇷' },
  atletico_mineiro: { id: 'atletico_mineiro', name: 'Atlético Mineiro', shortName: 'CAM', flag: '🇧🇷' },
  vasco_da_gama: { id: 'vasco_da_gama', name: 'Vasco da Gama', shortName: 'VAS', flag: '🇧🇷' },
  botafogo: { id: 'botafogo', name: 'Botafogo FR', shortName: 'BOT', flag: '🇧🇷' },
  athletico_pr: { id: 'athletico_pr', name: 'Athletico Paranaense', shortName: 'CAP', flag: '🇧🇷' },
  independiente: { id: 'independiente', name: 'CA Independiente', shortName: 'IND', flag: '🇦🇷' },
  racing_club: { id: 'racing_club', name: 'Racing Club', shortName: 'RAC', flag: '🇦🇷' },
  rosario_central: { id: 'rosario_central', name: 'Rosario Central', shortName: 'ROS', flag: '🇦🇷' },
  argentinos_juniors: { id: 'argentinos_juniors', name: 'Argentinos Juniors', shortName: 'ARG', flag: '🇦🇷' },
  newells: { id: 'newells', name: "Newell's Old Boys", shortName: 'NOB', flag: '🇦🇷' },
  estudiantes: { id: 'estudiantes', name: 'Estudiantes', shortName: 'EST', flag: '🇦🇷' },
  velez: { id: 'velez', name: 'Vélez Sarsfield', shortName: 'VEL', flag: '🇦🇷' },
  san_lorenzo: { id: 'san_lorenzo', name: 'San Lorenzo', shortName: 'SLO', flag: '🇦🇷' },
  lanus: { id: 'lanus', name: 'CA Lanús', shortName: 'LAN', flag: '🇦🇷' },
  nacional: { id: 'nacional', name: 'Club Nacional', shortName: 'NAC', flag: '🇺🇾' },
  penarol: { id: 'penarol', name: 'CA Peñarol', shortName: 'PEN', flag: '🇺🇾' },
  danubio: { id: 'danubio', name: 'Danubio FC', shortName: 'DAN', flag: '🇺🇾' },
  colo_colo: { id: 'colo_colo', name: 'Colo-Colo', shortName: 'COL', flag: '🇨🇱' },
  universidad_de_chile: { id: 'universidad_de_chile', name: 'Universidad de Chile', shortName: 'UCH', flag: '🇨🇱' },
  atletico_nacional: { id: 'atletico_nacional', name: 'Atlético Nacional', shortName: 'ATN', flag: '🇨🇴' },
  millonarios: { id: 'millonarios', name: 'Millonarios FC', shortName: 'MIL', flag: '🇨🇴' },
  independiente_del_valle: { id: 'independiente_del_valle', name: 'Independiente del Valle', shortName: 'IDV', flag: '🇪🇨' },
  barcelona_sc: { id: 'barcelona_sc', name: 'Barcelona SC', shortName: 'BSC', flag: '🇪🇨' },
  cerro_porteno: { id: 'cerro_porteno', name: 'Cerro Porteño', shortName: 'CER', flag: '🇵🇾' },
  olimpia: { id: 'olimpia', name: 'Club Olimpia', shortName: 'OLI', flag: '🇵🇾' },
  alianza_lima: { id: 'alianza_lima', name: 'Alianza Lima', shortName: 'ALI', flag: '🇵🇪' },
  saprissa: { id: 'saprissa', name: 'Deportivo Saprissa', shortName: 'SAP', flag: '🇨🇷' },
  melbourne_city: { id: 'melbourne_city', name: 'Melbourne City', shortName: 'MCY', flag: '🇦🇺' },
};

/**
 * Canonical club-to-league resolver covering all clubs in CORE_CLUB_METADATA and EXTRA_GAME_CLUBS.
 */
const FLAG_TO_DEFAULT_LEAGUE: Readonly<Record<string, string>> = {
  '🏴󠁧󠁢󠁥󠁮󠁧󠁿': 'Premier League',
  '🏴󠁧󠁢󠁷󠁬󠁳󠁿': 'Premier League',
  '🇪🇸': 'La Liga',
  '🇩🇪': 'Bundesliga',
  '🇮🇹': 'Serie A',
  '🇫🇷': 'Ligue 1',
  '🇵🇱': 'Ekstraklasa',
  '🇳🇱': 'Eredivisie',
  '🇵🇹': 'Primeira Liga',
  '🇸🇦': 'Saudi Pro League',
  '🇺🇸': 'MLS',
  '🇨🇦': 'MLS',
  '🇹🇷': 'Süper Lig',
  '🏴󠁧󠁢󠁳󠁣󠁴󠁿': 'Scottish Premiership',
  '🇧🇪': 'Jupiler Pro League',
  '🇨🇭': 'Swiss Super League',
  '🇦🇹': 'Bundesliga (AT)',
  '🇧🇷': 'Brasileirão',
  '🇦🇷': 'Primera División',
  '🇲🇽': 'Liga MX',
  '🇬🇷': 'Super League Greece',
  '🇺🇦': 'Ukrainian Premier League',
  '🇷🇺': 'Russian Premier League',
  '🇭🇷': 'HNL',
  '🇷🇸': 'SuperLiga',
  '🇨🇿': 'Czech First League',
  '🇸🇪': 'Allsvenskan',
  '🇳🇴': 'Eliteserien',
  '🇩🇰': 'Superliga',
  '🇯🇵': 'J1 League',
  '🇰🇷': 'K League 1',
  '🇶🇦': 'Qatar Stars League',
  '🇨🇾': 'Cyprus First Division',
  '🇺🇾': 'Primera División (UY)',
  '🇨🇳': 'Chinese Super League',
  '🇨🇱': 'Primera División (CL)',
  '🇨🇴': 'Categoría Primera A',
  '🇵🇪': 'Primera División (PE)',
  '🇵🇾': 'Primera División (PY)',
  '🇦🇪': 'UAE Pro League',
  '🇪🇨': 'LigaPro (EC)',
  '🇧🇬': 'First League (BG)',
  '🇦🇺': 'A-League',
  '🇨🇷': 'Liga FPD',
  '🇭🇺': 'NB I',
  '🇬🇪': 'Erovnuli Liga',
  '🇸🇰': 'Niké Liga',
  '🇷🇴': 'SuperLiga (RO)',
  '🇪🇬': 'Egyptian Premier League',
};

const LOWER_DIVISION_CLUB_OVERRIDES: Readonly<Record<string, string>> = {
  znicz_pruszkow: '1. Liga',
  mk_dons: 'League One',
  barnsley: 'Championship',
  millwall: 'Championship',
  bristol_city: 'Championship',
  preston: 'Championship',
  karlsruhe: '2. Bundesliga',
  munich_1860: '3. Liga',
  paderborn: '2. Bundesliga',
  ny_cosmos: 'NASL',
};

const EXTRA_CLUB_COLOR_PALETTE: readonly [string, string][] = [
  ['#1D4ED8', '#FFFFFF'],
  ['#DC2626', '#FFFFFF'],
  ['#047857', '#FFFFFF'],
  ['#B45309', '#FFFFFF'],
  ['#6D28D9', '#FFFFFF'],
  ['#0F766E', '#FFFFFF'],
  ['#BE123C', '#FFFFFF'],
  ['#1E3A8A', '#FACC15'],
  ['#111827', '#F9FAFB'],
  ['#0369A1', '#FFFFFF'],
];

function deriveExtraClubColors(clubId: string): [string, string] {
  let hash = 0;
  for (let i = 0; i < clubId.length; i += 1) {
    hash = (hash * 31 + clubId.charCodeAt(i)) >>> 0;
  }
  return EXTRA_CLUB_COLOR_PALETTE[hash % EXTRA_CLUB_COLOR_PALETTE.length];
}

function resolveExtraClubLeague(club: GameClubMeta): string {
  if (LOWER_DIVISION_CLUB_OVERRIDES[club.id]) {
    return LOWER_DIVISION_CLUB_OVERRIDES[club.id];
  }
  return FLAG_TO_DEFAULT_LEAGUE[club.flag] ?? 'Inna liga';
}

/**
 * HTTP-200 verified ESPN soccer team IDs for extra/historical clubs referenced in career timelines.
 */
const EXTRA_CLUB_ESPN_IDS: Readonly<Record<string, number>> = {
  aberdeen: 263,
  aek_athens: 887,
  al_ain: 7128,
  al_ettifaq: 8363,
  al_qadsiah: 22022,
  al_sadd: 7135,
  al_shabab: 793,
  alaves: 96,
  alianza_lima: 2680,
  almeria: 6832,
  anderlecht: 441,
  angers: 7868,
  antwerp: 17544,
  argentinos_juniors: 3,
  arminia: 2506,
  athletico_pr: 3458,
  atletico_nacional: 5264,
  augsburg: 3841,
  austria_vienna: 1382,
  auxerre: 172,
  az_alkmaar: 140,
  barnsley: 397,
  basel: 989,
  benevento: 4059,
  birmingham: 392,
  bochum: 121,
  bodo_glimt: 2980,
  bolton: 358,
  botafogo: 6086,
  braga: 2994,
  brest: 6997,
  bristol_city: 333,
  brondby: 575,
  burnley: 379,
  cadiz: 3842,
  cagliari: 2925,
  cardiff: 347,
  cerro_porteno: 2671,
  cf_montreal: 9720,
  charlotte_fc: 21300,
  charlton: 372,
  club_brugge: 570,
  colo_colo: 2688,
  como: 2572,
  corinthians: 874,
  coventry: 388,
  cremonese: 4050,
  cruz_azul: 218,
  cruzeiro: 2022,
  cska_moscow: 1963,
  cska_sofia: 10834,
  danubio: 4817,
  dc_united: 193,
  deportivo: 90,
  derby: 374,
  dinamo_zagreb: 597,
  djurgarden: 2339,
  dundee_united: 264,
  eibar: 3752,
  elche: 3751,
  empoli: 2574,
  energie_cottbus: 123,
  estudiantes: 8,
  famalicao: 12698,
  ferencvaros: 622,
  fluminense: 3445,
  frosinone: 4057,
  genk: 938,
  gent: 3611,
  granada: 3747,
  grasshoppers: 492,
  gremio: 6273,
  greuther_furth: 3070,
  groningen: 145,
  guingamp: 171,
  hajduk_split: 489,
  hannover: 2428,
  hearts: 262,
  heerenveen: 146,
  heidenheim: 6418,
  hertha: 129,
  hibernian: 258,
  hull_city: 306,
  ifk_goteborg: 2556,
  independiente: 11,
  independiente_del_valle: 17086,
  internacional: 1936,
  ipswich: 373,
  kaiserslautern: 130,
  karlsruhe: 4471,
  kashima: 7115,
  kawasaki: 7112,
  krasnodar: 11336,
  la_galaxy: 187,
  lafc: 18966,
  lanus: 12,
  las_palmas: 98,
  lask: 4411,
  le_havre: 3236,
  lecce: 113,
  levante: 1538,
  lokomotiv_moscow: 442,
  lorient: 273,
  luton: 301,
  malaga: 99,
  malmo: 2720,
  metz: 177,
  middlesbrough: 369,
  midtjylland: 572,
  millonarios: 5484,
  millwall: 391,
  mk_dons: 390,
  molde: 2715,
  monterrey: 220,
  montpellier: 274,
  monza: 4007,
  nacional: 3472,
  nancy: 3267,
  nantes: 165,
  nec: 147,
  new_england: 189,
  newells: 14,
  nordsjaelland: 3101,
  norwich: 381,
  nurnberg: 269,
  nycfc: 17606,
  olimpia: 2675,
  olympiacos: 435,
  pachuca: 234,
  paderborn: 3307,
  palermo: 2923,
  palmeiras: 2029,
  panathinaikos: 443,
  paok: 605,
  penarol: 2683,
  portsmouth: 385,
  preston: 394,
  pumas: 233,
  qpr: 334,
  racing_club: 15,
  racing_santander: 87,
  rapid_vienna: 519,
  reading: 338,
  real_oviedo: 92,
  red_star: 2290,
  reims: 3243,
  rio_ave: 3822,
  rosario_central: 17,
  rosenborg: 438,
  rubin_kazan: 3851,
  saint_etienne: 178,
  san_diego_fc: 22529,
  sao_paulo: 2026,
  saprissa: 858,
  sassuolo: 3997,
  shakhtar: 493,
  shanghai_port: 15515,
  sheffield_utd: 398,
  sheffield_wed: 399,
  slavia_prague: 494,
  slovan_bratislava: 521,
  sochaux: 272,
  sparta_prague: 433,
  sparta_rotterdam: 151,
  spartak_moscow: 1941,
  sporting_gijon: 3788,
  st_pauli: 270,
  standard_liege: 559,
  stoke: 336,
  strasbourg: 180,
  sturm_graz: 3746,
  swansea: 318,
  tenerife: 245,
  tigres: 232,
  toronto_fc: 7318,
  toulouse: 179,
  trabzonspor: 997,
  twente: 152,
  union_sg: 5807,
  universidad_de_chile: 4139,
  utrecht: 153,
  valladolid: 95,
  vancouver: 9727,
  vasco_da_gama: 3454,
  velez: 21,
  venezia: 17530,
  verona: 119,
  vicenza: 120,
  viktoria_plzen: 11706,
  vissel_kobe: 7477,
  watford: 395,
  west_brom: 383,
  wigan: 350,
  willem_ii: 156,
  young_boys: 2722,
  zenit: 2533,
  zurich: 3019,
};

/**
 * Complete canonical Club Metadata covering EVERY club ID referenced anywhere in `GAMES_PLAYERS`.
 * Every club has an exact `league`, brand colors, and `tier: 1 | 2 | 3` (zero orphan club IDs).
 */
export const CLUB_METADATA: Record<string, ClubMetadata> = {
  ...Object.fromEntries(
    Object.entries(EXTRA_GAME_CLUBS).map(([id, extra]) => {
      const [primaryColor, secondaryColor] = deriveExtraClubColors(id);
      const espnTeamId = EXTRA_CLUB_ESPN_IDS[id];
      return [
        id,
        {
          id: extra.id,
          name: extra.name,
          shortName: extra.shortName,
          flag: extra.flag,
          ...(espnTeamId ? { espnTeamId } : {}),
          primaryColor,
          secondaryColor,
          league: resolveExtraClubLeague(extra),
          tier: classifyClubTier(id),
        } satisfies ClubMetadata,
      ];
    })
  ),
  ...Object.fromEntries(
    Object.entries(CORE_CLUB_METADATA).map(([id, core]) => [
      id,
      {
        ...core,
        tier: classifyClubTier(id),
      } satisfies ClubMetadata,
    ])
  ),
};

export function getClubLeague(clubId: string): string | null {
  return CLUB_METADATA[clubId]?.league ?? null;
}

export function getClubTier(clubId: string): ClubTier {
  return CLUB_METADATA[clubId]?.tier ?? 3;
}

/**
 * Dynamically computes a footballer's age from the current calendar year (never stale hardcoded ages).
 */
export function getPlayerAge(
  birthYear: number,
  currentYear: number = new Date().getFullYear()
): number {
  return Math.max(15, currentYear - birthYear);
}

/**
 * Unified canonical club lookup used by all 13 games.
 */
export const GAME_CLUBS: Record<string, GameClubMeta> = Object.fromEntries(
  Object.entries(CLUB_METADATA).map(([id, m]) => [
    id,
    { id: m.id, name: m.name, shortName: m.shortName, flag: m.flag },
  ])
);

export type CompactPlayerTuple = [
  id: string,
  name: string,
  aliases: string[],
  nat: NationCode,
  position: GamePlayerPosition,
  birthYear: number,
  currentLeague: string,
  clubs: string[],
  trophies: GameTrophyId[],
  careerGoalsApprox: number,
  intlCapsApprox: number,
  primaryClub?: string,
  popularityTier?: PopularityTier,
  espnId?: number,
];

/**
 * Verified ESPN Soccer Athlete IDs for 400+ global icons & top-flight stars.
 */
export const KNOWN_ESPN_PLAYER_IDS: Readonly<Record<string, number>> = {
  ...VERIFIED_ESPN_PLAYER_IDS,
};

function inferPrimaryClub(clubs: string[], currentLeague: string): string {
  if (clubs.length === 0) return 'real_madrid';
  if (currentLeague !== 'Emerytura') {
    const last = clubs[clubs.length - 1];
    if (CORE_CLUB_METADATA[last]) return last;
  }
  // Prefer the most iconic core club from the player's career
  for (let i = clubs.length - 1; i >= 0; i -= 1) {
    if (CORE_CLUB_METADATA[clubs[i]]) return clubs[i];
  }
  return clubs[clubs.length - 1];
}

function inferPopularityTier(
  trophies: GameTrophyId[],
  careerGoalsApprox: number,
  intlCapsApprox: number,
  clubs: string[]
): PopularityTier {
  const hasMegaTrophy =
    trophies.includes('ballon_dor') ||
    trophies.includes('world_cup') ||
    (trophies.includes('ucl') && trophies.length >= 3);
  if (
    hasMegaTrophy ||
    careerGoalsApprox >= 300 ||
    intlCapsApprox >= 100 ||
    trophies.length >= 4
  ) {
    return 1;
  }
  const playedForEliteClub = clubs.some((c) => Boolean(CORE_CLUB_METADATA[c]));
  if (
    trophies.length >= 1 ||
    careerGoalsApprox >= 90 ||
    intlCapsApprox >= 40 ||
    playedForEliteClub
  ) {
    return 2;
  }
  return 3;
}

export function buildPlayersFromTuples(tuples: readonly CompactPlayerTuple[]): GamePlayer[] {
  return tuples.map(
    ([
      id,
      name,
      aliases,
      nat,
      position,
      birthYear,
      currentLeague,
      clubs,
      trophies,
      careerGoalsApprox,
      intlCapsApprox,
      explicitPrimaryClub,
      explicitTier,
      explicitEspnId,
    ]) => {
      const natMeta = NATION_METADATA[nat];
      const primaryClub = explicitPrimaryClub ?? inferPrimaryClub(clubs, currentLeague);
      const popularityTier =
        explicitTier ?? inferPopularityTier(trophies, careerGoalsApprox, intlCapsApprox, clubs);
      const espnId = explicitEspnId ?? KNOWN_ESPN_PLAYER_IDS[id];
      const photoUrl = PLAYER_PHOTOS_MAP[id];
      const player: GamePlayer = {
        id,
        name,
        aliases,
        nationality: {
          code: natMeta.code,
          namePl: natMeta.namePl,
          nameEn: natMeta.nameEn,
          flag: natMeta.flag,
        },
        position,
        birthYear,
        currentLeague,
        clubs,
        trophies,
        careerGoalsApprox,
        intlCapsApprox,
        primaryClub,
        popularityTier,
      };
      if (espnId !== undefined) {
        player.espnId = espnId;
      }
      if (photoUrl !== undefined) {
        player.photoUrl = photoUrl;
      }
      return player;
    }
  );
}
