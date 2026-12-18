import type { Club, LeagueId, LeagueMeta } from '../types/portal.ts';

export const IMG_HERO_UCL = '/src/assets/images/hero_ucl_stadium_1797364848307.jpg';
export const IMG_PREMIER = '/src/assets/images/news_premier_duel_1797364849033.jpg';
export const IMG_LALIGA = '/src/assets/images/news_laliga_wonderkid_1797364849836.jpg';
export const IMG_BUNDESLIGA = '/src/assets/images/news_bundesliga_wall_1797364852894.jpg';
export const IMG_SERIEA = '/src/assets/images/news_seriea_tactics_1797364850348.jpg';
export const IMG_EKSTRAKLASA = '/src/assets/images/news_ekstraklasa_night_1797364850070.jpg';

export const LEAGUE_EDITORIAL_IMAGES: Record<Exclude<LeagueId, 'all'>, string | undefined> = {
  ucl: IMG_HERO_UCL,
  'europa-league': IMG_HERO_UCL,
  'conference-league': IMG_HERO_UCL,
  'premier-league': IMG_PREMIER,
  'la-liga': IMG_LALIGA,
  bundesliga: IMG_BUNDESLIGA,
  'serie-a': IMG_SERIEA,
  ekstraklasa: IMG_EKSTRAKLASA,
  'ligue-1': undefined, // Uses dark tactical pitch-grid visual
  eredivisie: undefined,
  'liga-portugal': undefined,
};

export const LEAGUES: LeagueMeta[] = [
  {
    id: 'premier-league',
    name: { pl: 'Premier League', en: 'Premier League' },
    country: { pl: 'Anglia', en: 'England' },
    accentColor: '#38BDF8',
    shortCode: 'EPL',
    espnSlug: 'eng.1',
  },
  {
    id: 'la-liga',
    name: { pl: 'La Liga', en: 'La Liga' },
    country: { pl: 'Hiszpania', en: 'Spain' },
    accentColor: '#FB923C',
    shortCode: 'LAL',
    espnSlug: 'esp.1',
  },
  {
    id: 'bundesliga',
    name: { pl: 'Bundesliga', en: 'Bundesliga' },
    country: { pl: 'Niemcy', en: 'Germany' },
    accentColor: '#EF4444',
    shortCode: 'BUN',
    espnSlug: 'ger.1',
  },
  {
    id: 'serie-a',
    name: { pl: 'Serie A', en: 'Serie A' },
    country: { pl: 'Włochy', en: 'Italy' },
    accentColor: '#60A5FA',
    shortCode: 'SER',
    espnSlug: 'ita.1',
  },
  {
    id: 'ligue-1',
    name: { pl: 'Ligue 1', en: 'Ligue 1' },
    country: { pl: 'Francja', en: 'France' },
    accentColor: '#0A84FF',
    shortCode: 'L1',
    espnSlug: 'fra.1',
  },
  {
    id: 'ekstraklasa',
    name: { pl: 'Ekstraklasa', en: 'Ekstraklasa' },
    country: { pl: 'Polska', en: 'Poland' },
    accentColor: '#FF375F',
    shortCode: 'EKS',
    espnSlug: 'pol.1',
  },
  {
    id: 'ucl',
    name: { pl: 'Liga Mistrzów', en: 'UCL' },
    country: { pl: 'Europa', en: 'Europe' },
    accentColor: '#FFB340',
    shortCode: 'UCL',
    espnSlug: 'uefa.champions',
  },
];

export const EXTRA_MATCH_LEAGUES: LeagueMeta[] = [
  {
    id: 'europa-league',
    name: { pl: 'Liga Europy', en: 'Europa League' },
    country: { pl: 'Europa', en: 'Europe' },
    accentColor: '#F97316',
    shortCode: 'UEL',
    espnSlug: 'uefa.europa',
  },
  {
    id: 'conference-league',
    name: { pl: 'Liga Konferencji', en: 'Conference League' },
    country: { pl: 'Europa', en: 'Europe' },
    accentColor: '#30D158',
    shortCode: 'UECL',
    espnSlug: 'uefa.europa.conf',
  },
  {
    id: 'eredivisie',
    name: { pl: 'Eredivisie', en: 'Eredivisie' },
    country: { pl: 'Holandia', en: 'Netherlands' },
    accentColor: '#FB923C',
    shortCode: 'ERE',
    espnSlug: 'ned.1',
  },
  {
    id: 'liga-portugal',
    name: { pl: 'Liga Portugal', en: 'Liga Portugal' },
    country: { pl: 'Portugalia', en: 'Portugal' },
    accentColor: '#34D399',
    shortCode: 'LP',
    espnSlug: 'por.1',
  },
];

export const ALL_COMPETITIONS: LeagueMeta[] = [
  ...LEAGUES,
  ...EXTRA_MATCH_LEAGUES,
];

export const STANDINGS_LEAGUES: LeagueMeta[] = [
  LEAGUES[0], // Premier League
  LEAGUES[1], // La Liga
  LEAGUES[2], // Bundesliga
  LEAGUES[3], // Serie A
  LEAGUES[4], // Ligue 1
  LEAGUES[6], // Champions League
  EXTRA_MATCH_LEAGUES[0], // Europa League
  EXTRA_MATCH_LEAGUES[1], // Conference League
  EXTRA_MATCH_LEAGUES[2], // Eredivisie
  EXTRA_MATCH_LEAGUES[3], // Liga Portugal
];

export const CLUBS: Club[] = [
  // Bundesliga
  {
    id: 'bayern',
    name: 'FC Bayern Munich',
    shortName: 'FCB',
    leagueId: 'bundesliga',
    country: { pl: 'Niemcy', en: 'Germany' },
    primaryColor: '#DC052D',
    secondaryColor: '#0066B2',
    stadium: 'Allianz Arena',
  },
  {
    id: 'dortmund',
    name: 'Borussia Dortmund',
    shortName: 'BVB',
    leagueId: 'bundesliga',
    country: { pl: 'Niemcy', en: 'Germany' },
    primaryColor: '#FDE100',
    secondaryColor: '#111111',
    stadium: 'Signal Iduna Park',
  },
  {
    id: 'leverkusen',
    name: 'Bayer Leverkusen',
    shortName: 'B04',
    leagueId: 'bundesliga',
    country: { pl: 'Niemcy', en: 'Germany' },
    primaryColor: '#E32221',
    secondaryColor: '#111111',
    stadium: 'BayArena',
  },
  {
    id: 'rb-leipzig',
    name: 'RB Leipzig',
    shortName: 'RBL',
    leagueId: 'bundesliga',
    country: { pl: 'Niemcy', en: 'Germany' },
    primaryColor: '#DD0741',
    secondaryColor: '#001F47',
    stadium: 'Red Bull Arena',
  },
  // Premier League
  {
    id: 'arsenal',
    name: 'Arsenal',
    shortName: 'ARS',
    leagueId: 'premier-league',
    country: { pl: 'Anglia', en: 'England' },
    primaryColor: '#EF0107',
    secondaryColor: '#063672',
    stadium: 'Emirates Stadium',
  },
  {
    id: 'man-city',
    name: 'Manchester City',
    shortName: 'MCI',
    leagueId: 'premier-league',
    country: { pl: 'Anglia', en: 'England' },
    primaryColor: '#6CABDD',
    secondaryColor: '#1C2C5B',
    stadium: 'Etihad Stadium',
  },
  {
    id: 'liverpool',
    name: 'Liverpool',
    shortName: 'LIV',
    leagueId: 'premier-league',
    country: { pl: 'Anglia', en: 'England' },
    primaryColor: '#C8102E',
    secondaryColor: '#00B2A9',
    stadium: 'Anfield',
  },
  {
    id: 'chelsea',
    name: 'Chelsea',
    shortName: 'CHE',
    leagueId: 'premier-league',
    country: { pl: 'Anglia', en: 'England' },
    primaryColor: '#034694',
    secondaryColor: '#FFFFFF',
    stadium: 'Stamford Bridge',
  },
  {
    id: 'man-utd',
    name: 'Manchester United',
    shortName: 'MUN',
    leagueId: 'premier-league',
    country: { pl: 'Anglia', en: 'England' },
    primaryColor: '#DA291C',
    secondaryColor: '#FBE122',
    stadium: 'Old Trafford',
  },
  {
    id: 'tottenham',
    name: 'Tottenham Hotspur',
    shortName: 'TOT',
    leagueId: 'premier-league',
    country: { pl: 'Anglia', en: 'England' },
    primaryColor: '#132257',
    secondaryColor: '#FFFFFF',
    stadium: 'Tottenham Stadium',
  },
  // La Liga
  {
    id: 'real-madrid',
    name: 'Real Madrid',
    shortName: 'RMA',
    leagueId: 'la-liga',
    country: { pl: 'Hiszpania', en: 'Spain' },
    primaryColor: '#E2E8F0',
    secondaryColor: '#D4AF37',
    stadium: 'Santiago Bernabéu',
  },
  {
    id: 'barcelona',
    name: 'FC Barcelona',
    shortName: 'BAR',
    leagueId: 'la-liga',
    country: { pl: 'Hiszpania', en: 'Spain' },
    primaryColor: '#A50044',
    secondaryColor: '#004D98',
    stadium: 'Spotify Camp Nou',
  },
  {
    id: 'atletico',
    name: 'Atlético Madrid',
    shortName: 'ATM',
    leagueId: 'la-liga',
    country: { pl: 'Hiszpania', en: 'Spain' },
    primaryColor: '#CB3524',
    secondaryColor: '#1B365D',
    stadium: 'Riyadh Air Metropolitano',
  },
  {
    id: 'athletic-club',
    name: 'Athletic Club',
    shortName: 'ATH',
    leagueId: 'la-liga',
    country: { pl: 'Hiszpania', en: 'Spain' },
    primaryColor: '#EE2523',
    secondaryColor: '#FFFFFF',
    stadium: 'San Mamés',
  },
  // Serie A
  {
    id: 'inter',
    name: 'Inter Milan',
    shortName: 'INT',
    leagueId: 'serie-a',
    country: { pl: 'Włochy', en: 'Italy' },
    primaryColor: '#010E80',
    secondaryColor: '#1E293B',
    stadium: 'San Siro',
  },
  {
    id: 'ac-milan',
    name: 'AC Milan',
    shortName: 'ACM',
    leagueId: 'serie-a',
    country: { pl: 'Włochy', en: 'Italy' },
    primaryColor: '#FB090B',
    secondaryColor: '#111827',
    stadium: 'San Siro',
  },
  {
    id: 'juventus',
    name: 'Juventus',
    shortName: 'JUV',
    leagueId: 'serie-a',
    country: { pl: 'Włochy', en: 'Italy' },
    primaryColor: '#F8FAFC',
    secondaryColor: '#1E293B',
    stadium: 'Allianz Stadium',
  },
  {
    id: 'napoli',
    name: 'SSC Napoli',
    shortName: 'NAP',
    leagueId: 'serie-a',
    country: { pl: 'Włochy', en: 'Italy' },
    primaryColor: '#007FFF',
    secondaryColor: '#FFFFFF',
    stadium: 'Stadio Maradona',
  },
  // Ligue 1
  {
    id: 'psg',
    name: 'Paris Saint-Germain',
    shortName: 'PSG',
    leagueId: 'ligue-1',
    country: { pl: 'Francja', en: 'France' },
    primaryColor: '#004170',
    secondaryColor: '#DA291C',
    stadium: 'Parc des Princes',
  },
  {
    id: 'marseille',
    name: 'Olympique Marseille',
    shortName: 'OM',
    leagueId: 'ligue-1',
    country: { pl: 'Francja', en: 'France' },
    primaryColor: '#2FAEE0',
    secondaryColor: '#FFFFFF',
    stadium: 'Stade Vélodrome',
  },
  {
    id: 'monaco',
    name: 'AS Monaco',
    shortName: 'ASM',
    leagueId: 'ligue-1',
    country: { pl: 'Francja', en: 'France' },
    primaryColor: '#E51B22',
    secondaryColor: '#FFFFFF',
    stadium: 'Stade Louis II',
  },
  {
    id: 'lyon',
    name: 'Olympique Lyon',
    shortName: 'OL',
    leagueId: 'ligue-1',
    country: { pl: 'Francja', en: 'France' },
    primaryColor: '#1D428A',
    secondaryColor: '#DA291C',
    stadium: 'Groupama Stadium',
  },
  // Ekstraklasa
  {
    id: 'lech',
    name: 'Lech Poznań',
    shortName: 'LPO',
    leagueId: 'ekstraklasa',
    country: { pl: 'Polska', en: 'Poland' },
    primaryColor: '#0055A4',
    secondaryColor: '#E2E8F0',
    stadium: 'Enea Stadion',
  },
  {
    id: 'legia',
    name: 'Legia Warszawa',
    shortName: 'LEG',
    leagueId: 'ekstraklasa',
    country: { pl: 'Polska', en: 'Poland' },
    primaryColor: '#007A33',
    secondaryColor: '#D9232E',
    stadium: 'Stadion Wojska Polskiego',
  },
  {
    id: 'rakow',
    name: 'Raków Częstochowa',
    shortName: 'RCZ',
    leagueId: 'ekstraklasa',
    country: { pl: 'Polska', en: 'Poland' },
    primaryColor: '#D31145',
    secondaryColor: '#0F2C59',
    stadium: 'zondacrypto Arena',
  },
  {
    id: 'jagiellonia',
    name: 'Jagiellonia Białystok',
    shortName: 'JAG',
    leagueId: 'ekstraklasa',
    country: { pl: 'Polska', en: 'Poland' },
    primaryColor: '#FACC15',
    secondaryColor: '#DC2626',
    stadium: 'Chorten Arena',
  },
];

export const CLUBS_BY_ID: Record<string, Club> = Object.fromEntries(
  CLUBS.map((club) => [club.id, club])
);

export const LEAGUES_BY_ID: Record<string, LeagueMeta> = Object.fromEntries(
  ALL_COMPETITIONS.map((league) => [league.id, league])
);

export const DEFAULT_FOLLOWED_CLUBS = ['barcelona', 'arsenal', 'lech', 'bayern'];
export const DEFAULT_TRACKED_KEYWORDS = ['Lewandowski', 'Yamal', 'Musiala'];
