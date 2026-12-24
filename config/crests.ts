import type { LeagueId } from '../src/types/portal';

/**
 * Official ESPN public logo CDN builders (100% free, transparent 500x500 PNGs).
 */
export const ESPN_TEAM_LOGO_CDN = (espnTeamId: number | string): string =>
  `https://a.espncdn.com/i/teamlogos/soccer/500/${espnTeamId}.png`;

export const ESPN_COUNTRY_LOGO_CDN = (countryCode: string): string =>
  `https://a.espncdn.com/i/teamlogos/countries/500/${countryCode.toLowerCase()}.png`;

export const ESPN_LEAGUE_LOGO_CDN = (espnLeagueId: number | string): string =>
  `https://a.espncdn.com/i/leaguelogos/soccer/500/${espnLeagueId}.png`;

export interface LeagueLogoEntry {
  leagueId: Exclude<LeagueId, 'all'>;
  espnId?: number;
  logoUrl?: string;
  /** True when the official PNG uses dark ink and benefits from a soft white backing pill in Dark Titanium mode. */
  isDarkLogo: boolean;
  shortCode: string;
  accentColor: string;
}

/**
 * Verified official ESPN league logo IDs (all HTTP 200 checked).
 * Ekstraklasa has no standalone ESPN league PNG, so it gracefully renders our bespoke Ekstraklasa emblem.
 */
export const LEAGUE_LOGO_MAP: Partial<Record<Exclude<LeagueId, 'all'>, LeagueLogoEntry>> = {
  'premier-league': {
    leagueId: 'premier-league',
    espnId: 23,
    logoUrl: ESPN_LEAGUE_LOGO_CDN(23),
    isDarkLogo: true,
    shortCode: 'EPL',
    accentColor: '#38BDF8',
  },
  'la-liga': {
    leagueId: 'la-liga',
    espnId: 15,
    logoUrl: ESPN_LEAGUE_LOGO_CDN(15),
    isDarkLogo: false,
    shortCode: 'LAL',
    accentColor: '#FB923C',
  },
  bundesliga: {
    leagueId: 'bundesliga',
    espnId: 10,
    logoUrl: ESPN_LEAGUE_LOGO_CDN(10),
    isDarkLogo: false,
    shortCode: 'BUN',
    accentColor: '#EF4444',
  },
  'serie-a': {
    leagueId: 'serie-a',
    espnId: 12,
    logoUrl: ESPN_LEAGUE_LOGO_CDN(12),
    isDarkLogo: true,
    shortCode: 'SER',
    accentColor: '#60A5FA',
  },
  'ligue-1': {
    leagueId: 'ligue-1',
    espnId: 9,
    logoUrl: ESPN_LEAGUE_LOGO_CDN(9),
    isDarkLogo: true,
    shortCode: 'L1',
    accentColor: '#0A84FF',
  },
  ekstraklasa: {
    leagueId: 'ekstraklasa',
    espnId: undefined,
    logoUrl: undefined,
    isDarkLogo: false,
    shortCode: 'EKS',
    accentColor: '#FF375F',
  },
  ucl: {
    leagueId: 'ucl',
    espnId: 2,
    logoUrl: ESPN_LEAGUE_LOGO_CDN(2),
    isDarkLogo: true,
    shortCode: 'UCL',
    accentColor: '#FFB340',
  },
  'europa-league': {
    leagueId: 'europa-league',
    espnId: 2310,
    logoUrl: ESPN_LEAGUE_LOGO_CDN(2310),
    isDarkLogo: true,
    shortCode: 'UEL',
    accentColor: '#F97316',
  },
  'conference-league': {
    leagueId: 'conference-league',
    espnId: 20296,
    logoUrl: ESPN_LEAGUE_LOGO_CDN(20296),
    isDarkLogo: true,
    shortCode: 'UECL',
    accentColor: '#30D158',
  },
  eredivisie: {
    leagueId: 'eredivisie',
    espnId: 11,
    logoUrl: ESPN_LEAGUE_LOGO_CDN(11),
    isDarkLogo: true,
    shortCode: 'ERE',
    accentColor: '#FB923C',
  },
  'liga-portugal': {
    leagueId: 'liga-portugal',
    espnId: 14,
    logoUrl: ESPN_LEAGUE_LOGO_CDN(14),
    isDarkLogo: true,
    shortCode: 'LP',
    accentColor: '#34D399',
  },
  'saudi-pro-league': {
    leagueId: 'saudi-pro-league',
    espnId: undefined,
    logoUrl: undefined,
    isDarkLogo: false,
    shortCode: 'SPL',
    accentColor: '#10B981',
  },
  mls: {
    leagueId: 'mls',
    espnId: 19,
    logoUrl: ESPN_LEAGUE_LOGO_CDN(19),
    isDarkLogo: false,
    shortCode: 'MLS',
    accentColor: '#3B82F6',
  },
};

export interface ClubCrestEntry {
  canonicalId: string;
  espnId: number;
  logoUrl: string;
  /** True for black/very-dark monochrome crests (e.g., Juventus, Tottenham, Newcastle) needing a soft white pill in dark mode. */
  isDarkLogo?: boolean;
  aliases: string[];
}

interface RawClubCrestSpec {
  id: string;
  espnId: number;
  dark?: boolean;
  aliases: string[];
}

/**
 * 90+ verified European & Polish club ESPN CDN IDs (all verified against live ESPN APIs / HTTP 200).
 */
const RAW_CLUB_CRESTS: RawClubCrestSpec[] = [
  // ─── PREMIER LEAGUE ──────────────────────────────────────────────────────
  { id: 'arsenal', espnId: 359, aliases: ['arsenal', 'arsenal fc', 'arsenal londyn', 'arsenal london', 'the gunners'] },
  { id: 'man-city', espnId: 382, aliases: ['man-city', 'manchester city', 'man city', 'mancity', 'city'] },
  { id: 'liverpool', espnId: 364, aliases: ['liverpool', 'liverpool fc', 'the reds'] },
  { id: 'chelsea', espnId: 363, aliases: ['chelsea', 'chelsea fc', 'chelsea londyn', 'chelsea london'] },
  { id: 'man-utd', espnId: 360, aliases: ['man-utd', 'manchester united', 'man united', 'man utd', 'manchester utd'] },
  { id: 'tottenham', espnId: 367, dark: true, aliases: ['tottenham', 'tottenham hotspur', 'spurs', 'tottenham londyn'] },
  { id: 'newcastle', espnId: 361, dark: true, aliases: ['newcastle', 'newcastle united', 'newcastle utd'] },
  { id: 'aston-villa', espnId: 362, aliases: ['aston-villa', 'aston villa', 'villa'] },
  { id: 'west-ham', espnId: 371, aliases: ['west-ham', 'west ham', 'west ham united', 'west ham utd'] },
  { id: 'brighton', espnId: 331, aliases: ['brighton', 'brighton & hove albion', 'brighton and hove albion'] },
  { id: 'brentford', espnId: 337, aliases: ['brentford', 'brentford fc'] },
  { id: 'fulham', espnId: 370, dark: true, aliases: ['fulham', 'fulham fc'] },
  { id: 'crystal-palace', espnId: 384, aliases: ['crystal-palace', 'crystal palace', 'palace'] },
  { id: 'everton', espnId: 368, aliases: ['everton', 'everton fc'] },
  { id: 'nottingham-forest', espnId: 393, aliases: ['nottingham-forest', 'nottingham forest', 'nottm forest', 'forest'] },
  { id: 'bournemouth', espnId: 349, aliases: ['bournemouth', 'afc bournemouth'] },
  { id: 'wolves', espnId: 380, aliases: ['wolves', 'wolverhampton', 'wolverhampton wanderers'] },
  { id: 'leicester', espnId: 375, aliases: ['leicester', 'leicester city'] },
  { id: 'leeds', espnId: 357, aliases: ['leeds', 'leeds united'] },
  { id: 'ipswich', espnId: 373, aliases: ['ipswich', 'ipswich town'] },
  { id: 'southampton', espnId: 376, aliases: ['southampton', 'southampton fc'] },
  { id: 'sunderland', espnId: 366, aliases: ['sunderland', 'sunderland afc'] },
  { id: 'coventry', espnId: 388, aliases: ['coventry', 'coventry city'] },

  // ─── LA LIGA ─────────────────────────────────────────────────────────────
  { id: 'real-madrid', espnId: 86, aliases: ['real-madrid', 'real madrid', 'real madryt', 'real madrid cf'] },
  { id: 'barcelona', espnId: 83, aliases: ['barcelona', 'fc barcelona', 'barca', 'barça', 'fcb barcelona'] },
  { id: 'atletico', espnId: 1068, aliases: ['atletico', 'atletico madrid', 'atlético madrid', 'atletico madryt', 'atlético madryt', 'atletico de madrid'] },
  { id: 'athletic-club', espnId: 93, aliases: ['athletic-club', 'athletic club', 'athletic bilbao', 'bilbao'] },
  { id: 'real-sociedad', espnId: 89, aliases: ['real-sociedad', 'real sociedad', 'sociedad'] },
  { id: 'real-betis', espnId: 244, aliases: ['real-betis', 'real betis', 'betis', 'betis sewilla'] },
  { id: 'villarreal', espnId: 102, aliases: ['villarreal', 'villarreal cf'] },
  { id: 'sevilla', espnId: 243, aliases: ['sevilla', 'sevilla fc', 'sewilla'] },
  { id: 'valencia', espnId: 94, aliases: ['valencia', 'valencia cf', 'walencja'] },
  { id: 'girona', espnId: 9812, aliases: ['girona', 'girona fc'] },
  { id: 'celta-vigo', espnId: 85, aliases: ['celta-vigo', 'celta vigo', 'celta'] },
  { id: 'osasuna', espnId: 97, aliases: ['osasuna', 'ca osasuna'] },
  { id: 'rayo-vallecano', espnId: 101, aliases: ['rayo-vallecano', 'rayo vallecano', 'rayo'] },
  { id: 'getafe', espnId: 2922, aliases: ['getafe', 'getafe cf'] },
  { id: 'espanyol', espnId: 88, aliases: ['espanyol', 'rcd espanyol'] },
  { id: 'alaves', espnId: 96, aliases: ['alaves', 'alavés', 'deportivo alaves', 'deportivo alavés'] },
  { id: 'levante', espnId: 1538, aliases: ['levante', 'levante ud'] },
  { id: 'elche', espnId: 3751, aliases: ['elche', 'elche cf'] },

  // ─── BUNDESLIGA ──────────────────────────────────────────────────────────
  { id: 'bayern', espnId: 132, aliases: ['bayern', 'fc bayern', 'bayern munich', 'fc bayern munich', 'bayern monachium', 'fc bayern monachium', 'fc bayern münchen', 'bayern münchen'] },
  { id: 'dortmund', espnId: 124, aliases: ['dortmund', 'borussia dortmund', 'bvb', 'bvb dortmund'] },
  { id: 'leverkusen', espnId: 131, aliases: ['leverkusen', 'bayer leverkusen', 'bayer 04 leverkusen', 'bayer 04'] },
  { id: 'rb-leipzig', espnId: 11420, aliases: ['rb-leipzig', 'rb leipzig', 'leipzig', 'rb lipsk', 'lipsk'] },
  { id: 'eintracht-frankfurt', espnId: 125, aliases: ['eintracht-frankfurt', 'eintracht frankfurt', 'frankfurt', 'eintracht'] },
  { id: 'stuttgart', espnId: 134, aliases: ['stuttgart', 'vfb stuttgart'] },
  { id: 'wolfsburg', espnId: 138, aliases: ['wolfsburg', 'vfl wolfsburg'] },
  { id: 'freiburg', espnId: 126, dark: true, aliases: ['freiburg', 'sc freiburg'] },
  { id: 'werder-bremen', espnId: 137, aliases: ['werder-bremen', 'werder bremen', 'werder', 'werder brema'] },
  { id: 'union-berlin', espnId: 598, aliases: ['union-berlin', 'union berlin', '1. fc union berlin', 'fc union berlin'] },
  { id: 'gladbach', espnId: 268, dark: true, aliases: ['gladbach', 'borussia monchengladbach', 'borussia mönchengladbach', "borussia m'gladbach", 'monchengladbach', 'mönchengladbach'] },
  { id: 'hoffenheim', espnId: 7911, aliases: ['hoffenheim', 'tsg hoffenheim', 'tsg 1899 hoffenheim'] },
  { id: 'mainz', espnId: 2950, aliases: ['mainz', 'fsv mainz', '1. fsv mainz 05', 'mainz 05'] },
  { id: 'augsburg', espnId: 3841, aliases: ['augsburg', 'fc augsburg'] },
  { id: 'cologne', espnId: 122, aliases: ['cologne', 'fc cologne', '1. fc koln', '1. fc köln', 'fc koln', 'fc köln'] },
  { id: 'schalke', espnId: 133, aliases: ['schalke', 'schalke 04', 'fc schalke 04'] },
  { id: 'hamburg', espnId: 127, aliases: ['hamburg', 'hamburg sv', 'hamburger sv', 'hsv'] },

  // ─── SERIE A ─────────────────────────────────────────────────────────────
  { id: 'inter', espnId: 110, aliases: ['inter', 'inter milan', 'inter mediolan', 'internazionale', 'fc internazionale'] },
  { id: 'ac-milan', espnId: 103, aliases: ['ac-milan', 'ac milan', 'milan'] },
  { id: 'juventus', espnId: 111, dark: true, aliases: ['juventus', 'juventus fc', 'juventus turyn', 'juve'] },
  { id: 'napoli', espnId: 114, aliases: ['napoli', 'ssc napoli', 'neapol'] },
  { id: 'roma', espnId: 104, aliases: ['roma', 'as roma'] },
  { id: 'atalanta', espnId: 105, aliases: ['atalanta', 'atalanta bergamo', 'atalanta bc'] },
  { id: 'lazio', espnId: 112, aliases: ['lazio', 'ss lazio', 'lazio rzym'] },
  { id: 'fiorentina', espnId: 109, aliases: ['fiorentina', 'acf fiorentina'] },
  { id: 'bologna', espnId: 107, aliases: ['bologna', 'bologna fc'] },
  { id: 'torino', espnId: 239, aliases: ['torino', 'torino fc'] },
  { id: 'udinese', espnId: 118, dark: true, aliases: ['udinese', 'udinese calcio'] },
  { id: 'genoa', espnId: 3263, aliases: ['genoa', 'genoa cfc'] },
  { id: 'como', espnId: 2572, aliases: ['como', 'como 1907'] },
  { id: 'parma', espnId: 115, aliases: ['parma', 'parma calcio'] },
  { id: 'cagliari', espnId: 2925, aliases: ['cagliari', 'cagliari calcio'] },
  { id: 'lecce', espnId: 113, aliases: ['lecce', 'us lecce'] },
  { id: 'sassuolo', espnId: 3997, aliases: ['sassuolo', 'us sassuolo'] },
  { id: 'monza', espnId: 4007, aliases: ['monza', 'ac monza'] },
  { id: 'venezia', espnId: 17530, aliases: ['venezia', 'venezia fc'] },

  // ─── LIGUE 1 ─────────────────────────────────────────────────────────────
  { id: 'psg', espnId: 160, aliases: ['psg', 'paris saint-germain', 'paris saint germain', 'paris sg'] },
  { id: 'marseille', espnId: 176, aliases: ['marseille', 'olympique marseille', 'olympique de marseille', 'marsylia', 'olympique marsylia'] },
  { id: 'monaco', espnId: 174, aliases: ['monaco', 'as monaco'] },
  { id: 'lyon', espnId: 167, aliases: ['lyon', 'olympique lyon', 'olympique lyonnais'] },
  { id: 'lille', espnId: 166, aliases: ['lille', 'losc lille', 'losc'] },
  { id: 'nice', espnId: 2502, aliases: ['nice', 'ogc nice', 'nicea'] },
  { id: 'lens', espnId: 175, aliases: ['lens', 'rc lens'] },
  { id: 'rennes', espnId: 169, aliases: ['rennes', 'stade rennais', 'stade rennes'] },
  { id: 'strasbourg', espnId: 180, aliases: ['strasbourg', 'rc strasbourg'] },
  { id: 'brest', espnId: 6997, aliases: ['brest', 'stade brestois', 'stade brestois 29'] },
  { id: 'toulouse', espnId: 179, aliases: ['toulouse', 'toulouse fc'] },
  { id: 'auxerre', espnId: 172, aliases: ['auxerre', 'aj auxerre'] },

  // ─── POLSKA EKSTRAKLASA & POLISH CLUBS ───────────────────────────────────
  { id: 'lech', espnId: 2990, aliases: ['lech', 'lech poznan', 'lech poznań', 'kks lech poznań'] },
  { id: 'legia', espnId: 555, aliases: ['legia', 'legia warszawa', 'legia warsaw'] },
  { id: 'rakow', espnId: 21005, aliases: ['rakow', 'raków', 'rakow czestochowa', 'raków częstochowa'] },
  { id: 'jagiellonia', espnId: 11505, aliases: ['jagiellonia', 'jagiellonia bialystok', 'jagiellonia białystok'] },
  { id: 'wisla', espnId: 488, aliases: ['wisla', 'wisła', 'wisla krakow', 'wisła kraków'] },

  // ─── EREDIVISIE, LIGA PORTUGAL, SCOTLAND, TURKEY & GLOBAL ────────────────
  { id: 'ajax', espnId: 139, aliases: ['ajax', 'ajax amsterdam', 'afc ajax'] },
  { id: 'psv', espnId: 148, aliases: ['psv', 'psv eindhoven'] },
  { id: 'feyenoord', espnId: 142, aliases: ['feyenoord', 'feyenoord rotterdam'] },
  { id: 'az-alkmaar', espnId: 140, aliases: ['az-alkmaar', 'az alkmaar'] },
  { id: 'twente', espnId: 152, aliases: ['twente', 'fc twente'] },
  { id: 'benfica', espnId: 1929, aliases: ['benfica', 'sl benfica', 'benfica lizbona'] },
  { id: 'porto', espnId: 437, aliases: ['porto', 'fc porto'] },
  { id: 'sporting', espnId: 2250, aliases: ['sporting', 'sporting cp', 'sporting lizbona', 'sporting lisbon'] },
  { id: 'braga', espnId: 2994, aliases: ['braga', 'sc braga', 'sporting braga'] },
  { id: 'celtic', espnId: 256, aliases: ['celtic', 'celtic fc', 'celtic glasgow'] },
  { id: 'rangers', espnId: 257, aliases: ['rangers', 'rangers fc', 'glasgow rangers'] },
  { id: 'galatasaray', espnId: 432, aliases: ['galatasaray', 'galatasaray sk', 'galatasaray stambuł'] },
  { id: 'fenerbahce', espnId: 436, aliases: ['fenerbahce', 'fenerbahçe', 'fenerbahce sk'] },
  { id: 'besiktas', espnId: 1895, dark: true, aliases: ['besiktas', 'beşiktaş', 'besiktas jk'] },
  { id: 'al-hilal', espnId: 929, aliases: ['al-hilal', 'al hilal'] },
  { id: 'al-nassr', espnId: 817, aliases: ['al-nassr', 'al nassr'] },
  { id: 'inter-miami', espnId: 20232, aliases: ['inter-miami', 'inter miami', 'inter miami cf'] },
];

interface RawNationalTeamCrestSpec {
  id: string;
  espnId: number;
  countryCode: string;
  aliases: string[];
}

const RAW_NATIONAL_TEAM_CRESTS: RawNationalTeamCrestSpec[] = [
  { id: 'poland', espnId: 471, countryCode: 'pol', aliases: ['poland', 'polska', 'reprezentacja polski', 'kadra polski'] },
  { id: 'spain', espnId: 164, countryCode: 'esp', aliases: ['spain', 'hiszpania', 'reprezentacja hiszpanii', 'la roja'] },
  { id: 'france', espnId: 478, countryCode: 'fra', aliases: ['france', 'francja', 'reprezentacja francji', 'les bleus'] },
  { id: 'england', espnId: 448, countryCode: 'eng', aliases: ['england', 'anglia', 'reprezentacja anglii', 'three lions'] },
  { id: 'germany', espnId: 481, countryCode: 'ger', aliases: ['germany', 'niemcy', 'reprezentacja niemiec', 'die mannschaft'] },
  { id: 'italy', espnId: 162, countryCode: 'ita', aliases: ['italy', 'wlochy', 'włochy', 'reprezentacja włoch', 'azzurri'] },
  { id: 'portugal', espnId: 482, countryCode: 'por', aliases: ['portugal', 'portugalia', 'reprezentacja portugalii'] },
  { id: 'argentina', espnId: 202, countryCode: 'arg', aliases: ['argentina', 'argentyna', 'reprezentacja argentyny', 'albicelestes'] },
  { id: 'brazil', espnId: 205, countryCode: 'bra', aliases: ['brazil', 'brazylia', 'reprezentacja brazylii', 'selecao', 'seleção'] },
  { id: 'netherlands', espnId: 449, countryCode: 'ned', aliases: ['netherlands', 'holandia', 'reprezentacja holandii', 'oranje'] },
];

/**
 * Normalizes a club ID or display name for accent-insensitive, case-insensitive lookup.
 */
export function normalizeCrestKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/ł/g, 'l')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export const CLUB_CREST_MAP: Record<string, ClubCrestEntry> = {};
const CLUB_ALIAS_INDEX: Record<string, ClubCrestEntry> = {};

for (const spec of RAW_CLUB_CRESTS) {
  const entry: ClubCrestEntry = {
    canonicalId: spec.id,
    espnId: spec.espnId,
    logoUrl: ESPN_TEAM_LOGO_CDN(spec.espnId),
    isDarkLogo: Boolean(spec.dark),
    aliases: spec.aliases,
  };
  CLUB_CREST_MAP[spec.id] = entry;
  CLUB_ALIAS_INDEX[normalizeCrestKey(spec.id)] = entry;
  for (const alias of spec.aliases) {
    CLUB_ALIAS_INDEX[normalizeCrestKey(alias)] = entry;
  }
}

for (const spec of RAW_NATIONAL_TEAM_CRESTS) {
  const entry: ClubCrestEntry = {
    canonicalId: spec.id,
    espnId: spec.espnId,
    logoUrl: ESPN_COUNTRY_LOGO_CDN(spec.countryCode),
    isDarkLogo: false,
    aliases: spec.aliases,
  };
  CLUB_CREST_MAP[spec.id] = entry;
  CLUB_ALIAS_INDEX[normalizeCrestKey(spec.id)] = entry;
  for (const alias of spec.aliases) {
    CLUB_ALIAS_INDEX[normalizeCrestKey(alias)] = entry;
  }
}

/**
 * Resolves a club's crest entry by canonical ID, slug, or Polish/English display name.
 */
export function findClubCrestEntry(
  clubIdOrName?: string,
  fallbackName?: string
): ClubCrestEntry | undefined {
  const candidates = [clubIdOrName, fallbackName].filter(
    (v): v is string => typeof v === 'string' && v.trim().length > 0
  );

  for (const raw of candidates) {
    if (CLUB_CREST_MAP[raw]) return CLUB_CREST_MAP[raw];
    const norm = normalizeCrestKey(raw);
    if (!norm) continue;
    if (CLUB_ALIAS_INDEX[norm]) return CLUB_ALIAS_INDEX[norm];

    // Strip common prefixes/suffixes like "fc", "cf", "afc", "sc", "ssc"
    const stripped = norm
      .replace(/^(fc|cf|afc|sc|ssc|ac|as|rc|rcd|cd|ca|ss|us|tsg|vfb|vfl|sv|ogc|aj|kks)\s+/, '')
      .replace(/\s+(fc|cf|afc|sc|cfc|jk|sk)$/, '')
      .trim();
    if (stripped && CLUB_ALIAS_INDEX[stripped]) {
      return CLUB_ALIAS_INDEX[stripped];
    }
  }

  return undefined;
}

/**
 * Returns the official transparent PNG URL for a club.
 * Priority: explicit ESPN API `team.logo` URL -> `/config/crests.ts` ESPN CDN map -> undefined (triggers monogram fallback).
 */
export function getClubCrestUrl(
  clubIdOrName?: string,
  explicitLogoUrl?: string,
  fallbackName?: string
): string | undefined {
  const cleanExplicit = explicitLogoUrl?.trim();
  if (
    cleanExplicit &&
    (cleanExplicit.startsWith('https://') || cleanExplicit.startsWith('http://'))
  ) {
    return cleanExplicit;
  }
  return findClubCrestEntry(clubIdOrName, fallbackName)?.logoUrl;
}

/**
 * Returns true if a club's official PNG logo has dark ink that requires a soft white backing pill in Dark Titanium mode.
 */
export function isDarkClubCrest(
  clubIdOrName?: string,
  fallbackName?: string
): boolean {
  const entry = findClubCrestEntry(clubIdOrName, fallbackName);
  if (entry?.isDarkLogo) return true;
  // Also catch extra clubs returned dynamically by ESPN API whose logos are pure black/dark ink
  const norm = normalizeCrestKey(`${clubIdOrName ?? ''} ${fallbackName ?? ''}`);
  return (
    norm.includes('juventus') ||
    norm.includes('tottenham') ||
    norm.includes('spurs') ||
    norm.includes('newcastle') ||
    norm.includes('fulham') ||
    norm.includes('monchengladbach') ||
    norm.includes('gladbach') ||
    norm.includes('udinese') ||
    norm.includes('besiktas') ||
    norm.includes('freiburg') ||
    norm.includes('st pauli') ||
    norm.includes('angers') ||
    norm.includes('partizan')
  );
}

/**
 * Returns the official transparent PNG URL for a league.
 * Priority: explicit ESPN API `league.logos[0].href` -> `/config/crests.ts` ESPN CDN map -> undefined.
 */
export function getLeagueLogoUrl(
  leagueId?: LeagueId | string,
  explicitLogoUrl?: string
): string | undefined {
  const cleanExplicit = explicitLogoUrl?.trim();
  if (
    cleanExplicit &&
    (cleanExplicit.startsWith('https://') || cleanExplicit.startsWith('http://'))
  ) {
    return cleanExplicit;
  }
  if (!leagueId || leagueId === 'all') return undefined;
  return LEAGUE_LOGO_MAP[leagueId as Exclude<LeagueId, 'all'>]?.logoUrl;
}

/**
 * Returns true if a league's official transparent PNG uses dark artwork and benefits from a soft white backing pill in Dark Titanium mode.
 */
export function isDarkLeagueLogo(leagueId?: LeagueId | string): boolean {
  if (!leagueId || leagueId === 'all') return false;
  return Boolean(LEAGUE_LOGO_MAP[leagueId as Exclude<LeagueId, 'all'>]?.isDarkLogo);
}
