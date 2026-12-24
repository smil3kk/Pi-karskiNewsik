/**
 * CENTRALIZED MEN'S FOOTBALL COMPETITION REGISTRY
 * Shared by frontend (`src/`, `services/`) and backend (`api/_lib/`, `server.ts`).
 * Strictly men's football competitions only — zero women's or youth slugs.
 */

export type CompetitionCategory = 'europe' | 'league' | 'cup' | 'friendly';

export type CompetitionId =
  // Europejskie Puchary (Priority 1)
  | 'ucl'
  | 'europa-league'
  | 'conference-league'
  | 'uefa-super-cup'
  | 'fifa-cwc'
  // Ligi Krajowe (Priority 2)
  | 'premier-league'
  | 'la-liga'
  | 'bundesliga'
  | 'serie-a'
  | 'ligue-1'
  | 'ekstraklasa'
  | 'liga-portugal'
  | 'eredivisie'
  | 'saudi-pro-league'
  | 'mls'
  // Puchary Krajowe i Superpuchary (Priority 3)
  | 'eng-fa'
  | 'eng-league-cup'
  | 'eng-charity'
  | 'esp-copa-del-rey'
  | 'esp-super-cup'
  | 'ger-dfb-pokal'
  | 'ger-super-cup'
  | 'ita-coppa-italia'
  | 'ita-super-cup'
  | 'fra-coupe-de-france'
  | 'fra-super-cup'
  | 'por-taca-portugal'
  | 'ned-cup'
  // Reprezentacje i Mecze Towarzyskie (Priority 4)
  | 'uefa-nations'
  | 'fifa-world'
  | 'uefa-euro'
  | 'fifa-worldq-uefa'
  | 'uefa-euroq'
  | 'fifa-friendly'
  | 'club-friendly';

export interface CompetitionDefinition {
  id: CompetitionId;
  slug: string;
  namePl: string;
  nameEn: string;
  countryPl: string;
  countryEn: string;
  shortCode: string;
  accentColor: string;
  category: CompetitionCategory;
  /** 1 = Europejskie Puchary, 2 = Ligi Krajowe, 3 = Puchary Krajowe, 4 = Reprezentacje / Towarzyskie */
  priority: 1 | 2 | 3 | 4;
  /** Exact deterministic display order across all competitions */
  sortOrder: number;
  /** Default Polish TV broadcaster hint */
  tvPl?: string;
  /** Included in fast Edge-cached /api/feeds/bootstrap scoreboard pass */
  inBootstrap?: boolean;
  /** Weight used for bootstrap match sorting */
  bootstrapWeight: number;
}

export const COMPETITIONS: readonly CompetitionDefinition[] = [
  // 1. Europejskie Puchary (Priority 1)
  {
    id: 'ucl',
    slug: 'uefa.champions',
    namePl: 'Liga Mistrzów',
    nameEn: 'Champions League',
    countryPl: 'Europa',
    countryEn: 'Europe',
    shortCode: 'UCL',
    accentColor: '#FFB340',
    category: 'europe',
    priority: 1,
    sortOrder: 1,
    tvPl: 'Canal+ Extra',
    inBootstrap: true,
    bootstrapWeight: 100,
  },
  {
    id: 'europa-league',
    slug: 'uefa.europa',
    namePl: 'Liga Europy',
    nameEn: 'Europa League',
    countryPl: 'Europa',
    countryEn: 'Europe',
    shortCode: 'UEL',
    accentColor: '#F97316',
    category: 'europe',
    priority: 1,
    sortOrder: 2,
    tvPl: 'Polsat Sport Premium',
    inBootstrap: true,
    bootstrapWeight: 86,
  },
  {
    id: 'conference-league',
    slug: 'uefa.europa.conf',
    namePl: 'Liga Konferencji',
    nameEn: 'Conference League',
    countryPl: 'Europa',
    countryEn: 'Europe',
    shortCode: 'UECL',
    accentColor: '#30D158',
    category: 'europe',
    priority: 1,
    sortOrder: 3,
    tvPl: 'Polsat Sport Premium',
    inBootstrap: true,
    bootstrapWeight: 78,
  },
  {
    id: 'uefa-super-cup',
    slug: 'uefa.super_cup',
    namePl: 'Superpuchar Europy',
    nameEn: 'UEFA Super Cup',
    countryPl: 'Europa',
    countryEn: 'Europe',
    shortCode: 'USC',
    accentColor: '#FFB340',
    category: 'europe',
    priority: 1,
    sortOrder: 4,
    tvPl: 'Canal+ Extra',
    inBootstrap: true,
    bootstrapWeight: 94,
  },
  {
    id: 'fifa-cwc',
    slug: 'fifa.cwc',
    namePl: 'Klubowe MŚ',
    nameEn: 'FIFA Club World Cup',
    countryPl: 'Świat',
    countryEn: 'World',
    shortCode: 'CWC',
    accentColor: '#F59E0B',
    category: 'europe',
    priority: 1,
    sortOrder: 5,
    tvPl: 'DAZN / TVP Sport',
    inBootstrap: true,
    bootstrapWeight: 88,
  },

  // 2. Ligi Krajowe (Priority 2)
  {
    id: 'premier-league',
    slug: 'eng.1',
    namePl: 'Premier League',
    nameEn: 'Premier League',
    countryPl: 'Anglia',
    countryEn: 'England',
    shortCode: 'EPL',
    accentColor: '#38BDF8',
    category: 'league',
    priority: 2,
    sortOrder: 10,
    tvPl: 'Canal+ Sport',
    inBootstrap: true,
    bootstrapWeight: 92,
  },
  {
    id: 'la-liga',
    slug: 'esp.1',
    namePl: 'La Liga',
    nameEn: 'La Liga',
    countryPl: 'Hiszpania',
    countryEn: 'Spain',
    shortCode: 'LAL',
    accentColor: '#FB923C',
    category: 'league',
    priority: 2,
    sortOrder: 11,
    tvPl: 'Eleven Sports / Canal+',
    inBootstrap: true,
    bootstrapWeight: 90,
  },
  {
    id: 'bundesliga',
    slug: 'ger.1',
    namePl: 'Bundesliga',
    nameEn: 'Bundesliga',
    countryPl: 'Niemcy',
    countryEn: 'Germany',
    shortCode: 'BUN',
    accentColor: '#EF4444',
    category: 'league',
    priority: 2,
    sortOrder: 12,
    tvPl: 'Eleven Sports',
    inBootstrap: true,
    bootstrapWeight: 84,
  },
  {
    id: 'serie-a',
    slug: 'ita.1',
    namePl: 'Serie A',
    nameEn: 'Serie A',
    countryPl: 'Włochy',
    countryEn: 'Italy',
    shortCode: 'SER',
    accentColor: '#60A5FA',
    category: 'league',
    priority: 2,
    sortOrder: 13,
    tvPl: 'Eleven Sports',
    inBootstrap: true,
    bootstrapWeight: 85,
  },
  {
    id: 'ligue-1',
    slug: 'fra.1',
    namePl: 'Ligue 1',
    nameEn: 'Ligue 1',
    countryPl: 'Francja',
    countryEn: 'France',
    shortCode: 'L1',
    accentColor: '#0A84FF',
    category: 'league',
    priority: 2,
    sortOrder: 14,
    tvPl: 'Eleven Sports',
    inBootstrap: true,
    bootstrapWeight: 76,
  },
  {
    id: 'ekstraklasa',
    slug: 'pol.1',
    namePl: 'Ekstraklasa',
    nameEn: 'Ekstraklasa',
    countryPl: 'Polska',
    countryEn: 'Poland',
    shortCode: 'EKS',
    accentColor: '#FF375F',
    category: 'league',
    priority: 2,
    sortOrder: 15,
    tvPl: 'Canal+ Sport',
    inBootstrap: true,
    bootstrapWeight: 82,
  },
  {
    id: 'liga-portugal',
    slug: 'por.1',
    namePl: 'Liga Portugal',
    nameEn: 'Liga Portugal',
    countryPl: 'Portugalia',
    countryEn: 'Portugal',
    shortCode: 'LP',
    accentColor: '#34D399',
    category: 'league',
    priority: 2,
    sortOrder: 16,
    tvPl: 'Eleven Sports',
    bootstrapWeight: 66,
  },
  {
    id: 'eredivisie',
    slug: 'ned.1',
    namePl: 'Eredivisie',
    nameEn: 'Eredivisie',
    countryPl: 'Holandia',
    countryEn: 'Netherlands',
    shortCode: 'ERE',
    accentColor: '#FB923C',
    category: 'league',
    priority: 2,
    sortOrder: 17,
    tvPl: 'Polsat Sport',
    bootstrapWeight: 64,
  },
  {
    id: 'saudi-pro-league',
    slug: 'ksa.1',
    namePl: 'Saudi Pro League',
    nameEn: 'Saudi Pro League',
    countryPl: 'Arabia Saudyjska',
    countryEn: 'Saudi Arabia',
    shortCode: 'SPL',
    accentColor: '#10B981',
    category: 'league',
    priority: 2,
    sortOrder: 18,
    tvPl: 'Polsat Sport',
    inBootstrap: true,
    bootstrapWeight: 78,
  },
  {
    id: 'mls',
    slug: 'usa.1',
    namePl: 'MLS',
    nameEn: 'MLS',
    countryPl: 'USA',
    countryEn: 'USA',
    shortCode: 'MLS',
    accentColor: '#3B82F6',
    category: 'league',
    priority: 2,
    sortOrder: 19,
    tvPl: 'Apple TV (MLS Season Pass)',
    inBootstrap: true,
    bootstrapWeight: 78,
  },

  // 3. Puchary Krajowe i Superpuchary (Priority 3)
  {
    id: 'eng-fa',
    slug: 'eng.fa',
    namePl: 'Puchar Anglii (FA Cup)',
    nameEn: 'FA Cup',
    countryPl: 'Anglia',
    countryEn: 'England',
    shortCode: 'FAC',
    accentColor: '#F59E0B',
    category: 'cup',
    priority: 3,
    sortOrder: 20,
    tvPl: 'Eleven Sports',
    inBootstrap: true,
    bootstrapWeight: 80,
  },
  {
    id: 'eng-league-cup',
    slug: 'eng.league_cup',
    namePl: 'Puchar Ligi Angielskiej',
    nameEn: 'EFL Cup',
    countryPl: 'Anglia',
    countryEn: 'England',
    shortCode: 'EFL',
    accentColor: '#F59E0B',
    category: 'cup',
    priority: 3,
    sortOrder: 21,
    tvPl: 'Viaplay',
    inBootstrap: true,
    bootstrapWeight: 74,
  },
  {
    id: 'eng-charity',
    slug: 'eng.charity',
    namePl: 'Tarcza Wspólnoty',
    nameEn: 'Community Shield',
    countryPl: 'Anglia',
    countryEn: 'England',
    shortCode: 'CS',
    accentColor: '#FFB340',
    category: 'cup',
    priority: 3,
    sortOrder: 22,
    tvPl: 'Eleven Sports',
    bootstrapWeight: 78,
  },
  {
    id: 'esp-copa-del-rey',
    slug: 'esp.copa_del_rey',
    namePl: 'Puchar Króla',
    nameEn: 'Copa del Rey',
    countryPl: 'Hiszpania',
    countryEn: 'Spain',
    shortCode: 'CDR',
    accentColor: '#F59E0B',
    category: 'cup',
    priority: 3,
    sortOrder: 23,
    tvPl: 'TVP Sport',
    inBootstrap: true,
    bootstrapWeight: 79,
  },
  {
    id: 'esp-super-cup',
    slug: 'esp.super_cup',
    namePl: 'Superpuchar Hiszpanii',
    nameEn: 'Supercopa de España',
    countryPl: 'Hiszpania',
    countryEn: 'Spain',
    shortCode: 'SCE',
    accentColor: '#FFB340',
    category: 'cup',
    priority: 3,
    sortOrder: 24,
    tvPl: 'Eleven Sports',
    bootstrapWeight: 82,
  },
  {
    id: 'ger-dfb-pokal',
    slug: 'ger.dfb_pokal',
    namePl: 'Puchar Niemiec',
    nameEn: 'DFB-Pokal',
    countryPl: 'Niemcy',
    countryEn: 'Germany',
    shortCode: 'DFB',
    accentColor: '#F59E0B',
    category: 'cup',
    priority: 3,
    sortOrder: 25,
    tvPl: 'Eleven Sports',
    inBootstrap: true,
    bootstrapWeight: 76,
  },
  {
    id: 'ger-super-cup',
    slug: 'ger.super_cup',
    namePl: 'Superpuchar Niemiec',
    nameEn: 'DFL-Supercup',
    countryPl: 'Niemcy',
    countryEn: 'Germany',
    shortCode: 'DFL',
    accentColor: '#FFB340',
    category: 'cup',
    priority: 3,
    sortOrder: 26,
    tvPl: 'Eleven Sports',
    bootstrapWeight: 78,
  },
  {
    id: 'ita-coppa-italia',
    slug: 'ita.coppa_italia',
    namePl: 'Puchar Włoch',
    nameEn: 'Coppa Italia',
    countryPl: 'Włochy',
    countryEn: 'Italy',
    shortCode: 'COP',
    accentColor: '#F59E0B',
    category: 'cup',
    priority: 3,
    sortOrder: 27,
    tvPl: 'Polsat Sport',
    inBootstrap: true,
    bootstrapWeight: 75,
  },
  {
    id: 'ita-super-cup',
    slug: 'ita.super_cup',
    namePl: 'Superpuchar Włoch',
    nameEn: 'Supercoppa Italiana',
    countryPl: 'Włochy',
    countryEn: 'Italy',
    shortCode: 'SCI',
    accentColor: '#FFB340',
    category: 'cup',
    priority: 3,
    sortOrder: 28,
    tvPl: 'Polsat Sport',
    bootstrapWeight: 77,
  },
  {
    id: 'fra-coupe-de-france',
    slug: 'fra.coupe_de_france',
    namePl: 'Puchar Francji',
    nameEn: 'Coupe de France',
    countryPl: 'Francja',
    countryEn: 'France',
    shortCode: 'CDF',
    accentColor: '#F59E0B',
    category: 'cup',
    priority: 3,
    sortOrder: 29,
    tvPl: 'Eleven Sports',
    bootstrapWeight: 70,
  },
  {
    id: 'fra-super-cup',
    slug: 'fra.super_cup',
    namePl: 'Superpuchar Francji',
    nameEn: 'Trophée des Champions',
    countryPl: 'Francja',
    countryEn: 'France',
    shortCode: 'TDC',
    accentColor: '#FFB340',
    category: 'cup',
    priority: 3,
    sortOrder: 30,
    tvPl: 'Eleven Sports',
    bootstrapWeight: 72,
  },
  {
    id: 'por-taca-portugal',
    slug: 'por.taca.portugal',
    namePl: 'Puchar Portugalii',
    nameEn: 'Taça de Portugal',
    countryPl: 'Portugalia',
    countryEn: 'Portugal',
    shortCode: 'TDP',
    accentColor: '#F59E0B',
    category: 'cup',
    priority: 3,
    sortOrder: 31,
    tvPl: 'Eleven Sports',
    bootstrapWeight: 62,
  },
  {
    id: 'ned-cup',
    slug: 'ned.cup',
    namePl: 'Puchar Holandii',
    nameEn: 'KNVB Cup',
    countryPl: 'Holandia',
    countryEn: 'Netherlands',
    shortCode: 'KNV',
    accentColor: '#F59E0B',
    category: 'cup',
    priority: 3,
    sortOrder: 32,
    tvPl: 'Polsat Sport',
    bootstrapWeight: 60,
  },

  // 4. Reprezentacje i Mecze Towarzyskie (Priority 4)
  {
    id: 'uefa-nations',
    slug: 'uefa.nations',
    namePl: 'Liga Narodów UEFA',
    nameEn: 'UEFA Nations League',
    countryPl: 'Europa',
    countryEn: 'Europe',
    shortCode: 'UNL',
    accentColor: '#5AC8FA',
    category: 'friendly',
    priority: 4,
    sortOrder: 40,
    tvPl: 'TVP Sport / Polsat Sport',
    inBootstrap: true,
    bootstrapWeight: 84,
  },
  {
    id: 'fifa-world',
    slug: 'fifa.world',
    namePl: 'Mistrzostwa Świata',
    nameEn: 'FIFA World Cup',
    countryPl: 'Świat',
    countryEn: 'World',
    shortCode: 'WC',
    accentColor: '#5AC8FA',
    category: 'friendly',
    priority: 4,
    sortOrder: 41,
    tvPl: 'TVP Sport',
    inBootstrap: true,
    bootstrapWeight: 98,
  },
  {
    id: 'uefa-euro',
    slug: 'uefa.euro',
    namePl: 'Euro',
    nameEn: 'UEFA Euro',
    countryPl: 'Europa',
    countryEn: 'Europe',
    shortCode: 'EUR',
    accentColor: '#5AC8FA',
    category: 'friendly',
    priority: 4,
    sortOrder: 42,
    tvPl: 'TVP Sport',
    inBootstrap: true,
    bootstrapWeight: 96,
  },
  {
    id: 'fifa-worldq-uefa',
    slug: 'fifa.worldq.uefa',
    namePl: 'Eliminacje MŚ',
    nameEn: 'World Cup Qualifiers',
    countryPl: 'Europa',
    countryEn: 'Europe',
    shortCode: 'WCQ',
    accentColor: '#5AC8FA',
    category: 'friendly',
    priority: 4,
    sortOrder: 43,
    tvPl: 'TVP Sport / Polsat Sport',
    inBootstrap: true,
    bootstrapWeight: 82,
  },
  {
    id: 'uefa-euroq',
    slug: 'uefa.euroq',
    namePl: 'Eliminacje Euro',
    nameEn: 'Euro Qualifiers',
    countryPl: 'Europa',
    countryEn: 'Europe',
    shortCode: 'EQ',
    accentColor: '#5AC8FA',
    category: 'friendly',
    priority: 4,
    sortOrder: 44,
    tvPl: 'TVP Sport / Polsat Sport',
    bootstrapWeight: 80,
  },
  {
    id: 'fifa-friendly',
    slug: 'fifa.friendly',
    namePl: 'Towarzyskie (Reprezentacje)',
    nameEn: 'International Friendlies',
    countryPl: 'Świat',
    countryEn: 'World',
    shortCode: 'INT',
    accentColor: '#64748B',
    category: 'friendly',
    priority: 4,
    sortOrder: 45,
    tvPl: 'TVP Sport',
    bootstrapWeight: 62,
  },
  {
    id: 'club-friendly',
    slug: 'club.friendly',
    namePl: 'Towarzyskie (Kluby)',
    nameEn: 'Club Friendlies',
    countryPl: 'Kluby',
    countryEn: 'Clubs',
    shortCode: 'FRD',
    accentColor: '#64748B',
    category: 'friendly',
    priority: 4,
    sortOrder: 46,
    bootstrapWeight: 54,
  },
];

export const COMPETITIONS_BY_SLUG: Record<string, CompetitionDefinition> = Object.fromEntries(
  COMPETITIONS.map((c) => [c.slug, c])
);

export const COMPETITIONS_BY_ID: Record<string, CompetitionDefinition> = Object.fromEntries(
  COMPETITIONS.map((c) => [c.id, c])
);

export const ALL_COMPETITION_SLUGS = new Set<string>(COMPETITIONS.map((c) => c.slug));

export const CALENDAR_YEAR_LEAGUE_SLUGS = new Set<string>(['usa.1']);

export function formatSeasonLabel(slug: string, seasonYear: number): string {
  if (!Number.isFinite(seasonYear) || seasonYear < 2000) {
    const nowYear = new Date().getUTCFullYear();
    return CALENDAR_YEAR_LEAGUE_SLUGS.has(slug)
      ? String(nowYear)
      : `${nowYear}/${String(nowYear + 1).slice(-2)}`;
  }
  if (CALENDAR_YEAR_LEAGUE_SLUGS.has(slug)) {
    return String(seasonYear);
  }
  return `${seasonYear}/${String(seasonYear + 1).slice(-2)}`;
}

export const BOOTSTRAP_COMPETITIONS: readonly CompetitionDefinition[] = COMPETITIONS.filter(
  (c) => c.inBootstrap
);

export function getCompetitionMeta(
  leagueId?: string | null,
  slug?: string | null
): CompetitionDefinition | undefined {
  if (slug && COMPETITIONS_BY_SLUG[slug]) return COMPETITIONS_BY_SLUG[slug];
  if (leagueId && COMPETITIONS_BY_ID[leagueId]) return COMPETITIONS_BY_ID[leagueId];
  return undefined;
}

export function getCompetitionCategory(
  leagueId?: string | null,
  slug?: string | null
): CompetitionCategory {
  return getCompetitionMeta(leagueId, slug)?.category ?? 'league';
}

export function getCompetitionSortOrder(
  leagueId?: string | null,
  slug?: string | null
): number {
  return getCompetitionMeta(leagueId, slug)?.sortOrder ?? 99;
}

/**
 * Formats cup-specific match outcome suffixes for AET and penalty shootouts
 * (e.g., "(dogr.)" for extra time, "k. 4:3" for penalties).
 */
export function formatCupScoreDetail(params: {
  statusDetail?: string;
  homeShootoutScore?: string;
  awayShootoutScore?: string;
  isExtraTime?: boolean;
  isPenalties?: boolean;
  lang?: 'pl' | 'en';
}): string {
  const lang = params.lang ?? 'pl';
  const homePen = params.homeShootoutScore?.trim();
  const awayPen = params.awayShootoutScore?.trim();
  const rawDetail = (params.statusDetail || '').trim();

  if (homePen && awayPen) {
    return lang === 'pl' ? `k. ${homePen}:${awayPen}` : `pens ${homePen}-${awayPen}`;
  }

  const isPens =
    Boolean(params.isPenalties) ||
    /\b(ft-?pens?|pens?|penalties|pk)\b/i.test(rawDetail);
  if (isPens) {
    return lang === 'pl' ? '(karne)' : '(pens)';
  }

  const isAet =
    Boolean(params.isExtraTime) ||
    /\b(aet|ft-?et|extra\s*time)\b/i.test(rawDetail);
  if (isAet) {
    return lang === 'pl' ? '(dogr.)' : '(AET)';
  }

  return '';
}
