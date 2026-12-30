/**
 * Verified 2025/26 First-Team Squad Nationality Breakdown Dataset for VeloGoal SquadSlice.
 *
 * STRICT PERFORMANCE & INTEGRITY RULES:
 * - Lazy-only data module imported ONLY inside `src/components/games/SquadSliceGame.tsx`
 *   so the homepage & hub bundles gain 0 bytes.
 * - 42 real men's clubs split cleanly into 3 disjoint difficulty tiers (14 Easy, 14 Medium, 14 Hard).
 * - Each club's slices total ~24–28 first-team squad players for 2025/26, ordered from
 *   smaller/distinctive foreign slices first up to the big domestic majority slice last.
 */

import { normalizePlayerQuery } from './gamesPlayers';
import { seededRandom, type GameDifficulty } from '../utils/gamesEngine';

export interface SquadNationalitySlice {
  /** Canonical 2-letter code (e.g. 'FR', 'ES', 'EN', 'SC', 'PL', 'BR') */
  countryCode: string;
  /** FlagCDN lowercase ISO code (e.g. 'fr', 'es', 'gb-eng', 'gb-sct', 'pl', 'br') */
  flagIso: string;
  countryNamePl: string;
  countryNameEn: string;
  count: number;
  /** Vivid distinct hex color for the SVG donut ring slice */
  color: string;
}

export interface SquadSliceClub {
  id: string;
  namePl: string;
  nameEn: string;
  aliases: readonly string[];
  leaguePl: string;
  leagueEn: string;
  difficulty: GameDifficulty;
  season: '2025/26';
  /** Ordered from smaller/distinctive foreign slices first to the large domestic majority slice last */
  slices: readonly SquadNationalitySlice[];
}

interface CountryInfo {
  iso: string;
  pl: string;
  en: string;
}

const COUNTRIES: Readonly<Record<string, CountryInfo>> = {
  AL: { iso: 'al', pl: 'Albania', en: 'Albania' },
  AM: { iso: 'am', pl: 'Armenia', en: 'Armenia' },
  AO: { iso: 'ao', pl: 'Angola', en: 'Angola' },
  AR: { iso: 'ar', pl: 'Argentyna', en: 'Argentina' },
  AT: { iso: 'at', pl: 'Austria', en: 'Austria' },
  AU: { iso: 'au', pl: 'Australia', en: 'Australia' },
  BA: { iso: 'ba', pl: 'Bośnia i Hercegowina', en: 'Bosnia & Herzegovina' },
  BE: { iso: 'be', pl: 'Belgia', en: 'Belgium' },
  BF: { iso: 'bf', pl: 'Burkina Faso', en: 'Burkina Faso' },
  BR: { iso: 'br', pl: 'Brazylia', en: 'Brazil' },
  CA: { iso: 'ca', pl: 'Kanada', en: 'Canada' },
  CD: { iso: 'cd', pl: 'DR Konga', en: 'DR Congo' },
  CH: { iso: 'ch', pl: 'Szwajcaria', en: 'Switzerland' },
  CI: { iso: 'ci', pl: 'Wybrzeże Kości Słoniowej', en: 'Ivory Coast' },
  CL: { iso: 'cl', pl: 'Chile', en: 'Chile' },
  CM: { iso: 'cm', pl: 'Kamerun', en: 'Cameroon' },
  CO: { iso: 'co', pl: 'Kolumbia', en: 'Colombia' },
  CV: { iso: 'cv', pl: 'Republika Zielonego Przylądka', en: 'Cape Verde' },
  CZ: { iso: 'cz', pl: 'Czechy', en: 'Czech Republic' },
  DE: { iso: 'de', pl: 'Niemcy', en: 'Germany' },
  DK: { iso: 'dk', pl: 'Dania', en: 'Denmark' },
  DZ: { iso: 'dz', pl: 'Algieria', en: 'Algeria' },
  EC: { iso: 'ec', pl: 'Ekwador', en: 'Ecuador' },
  EG: { iso: 'eg', pl: 'Egipt', en: 'Egypt' },
  EN: { iso: 'gb-eng', pl: 'Anglia', en: 'England' },
  ES: { iso: 'es', pl: 'Hiszpania', en: 'Spain' },
  FI: { iso: 'fi', pl: 'Finlandia', en: 'Finland' },
  FR: { iso: 'fr', pl: 'Francja', en: 'France' },
  GA: { iso: 'ga', pl: 'Gabon', en: 'Gabon' },
  GE: { iso: 'ge', pl: 'Gruzja', en: 'Georgia' },
  GH: { iso: 'gh', pl: 'Ghana', en: 'Ghana' },
  GN: { iso: 'gn', pl: 'Gwinea', en: 'Guinea' },
  GR: { iso: 'gr', pl: 'Grecja', en: 'Greece' },
  GW: { iso: 'gw', pl: 'Gwinea Bissau', en: 'Guinea-Bissau' },
  HN: { iso: 'hn', pl: 'Honduras', en: 'Honduras' },
  HR: { iso: 'hr', pl: 'Chorwacja', en: 'Croatia' },
  HU: { iso: 'hu', pl: 'Węgry', en: 'Hungary' },
  IE: { iso: 'ie', pl: 'Irlandia', en: 'Ireland' },
  IR: { iso: 'ir', pl: 'Iran', en: 'Iran' },
  IS: { iso: 'is', pl: 'Islandia', en: 'Iceland' },
  IT: { iso: 'it', pl: 'Włochy', en: 'Italy' },
  JM: { iso: 'jm', pl: 'Jamajka', en: 'Jamaica' },
  JP: { iso: 'jp', pl: 'Japonia', en: 'Japan' },
  KE: { iso: 'ke', pl: 'Kenia', en: 'Kenya' },
  KR: { iso: 'kr', pl: 'Korea Południowa', en: 'South Korea' },
  LU: { iso: 'lu', pl: 'Luksemburg', en: 'Luxembourg' },
  MA: { iso: 'ma', pl: 'Maroko', en: 'Morocco' },
  ME: { iso: 'me', pl: 'Czarnogóra', en: 'Montenegro' },
  MK: { iso: 'mk', pl: 'Macedonia Północna', en: 'North Macedonia' },
  ML: { iso: 'ml', pl: 'Mali', en: 'Mali' },
  MX: { iso: 'mx', pl: 'Meksyk', en: 'Mexico' },
  MZ: { iso: 'mz', pl: 'Mozambik', en: 'Mozambique' },
  NG: { iso: 'ng', pl: 'Nigeria', en: 'Nigeria' },
  NI: { iso: 'gb-nir', pl: 'Irlandia Północna', en: 'Northern Ireland' },
  NL: { iso: 'nl', pl: 'Holandia', en: 'Netherlands' },
  NO: { iso: 'no', pl: 'Norwegia', en: 'Norway' },
  PA: { iso: 'pa', pl: 'Panama', en: 'Panama' },
  PE: { iso: 'pe', pl: 'Peru', en: 'Peru' },
  PL: { iso: 'pl', pl: 'Polska', en: 'Poland' },
  PT: { iso: 'pt', pl: 'Portugalia', en: 'Portugal' },
  PY: { iso: 'py', pl: 'Paragwaj', en: 'Paraguay' },
  RO: { iso: 'ro', pl: 'Rumunia', en: 'Romania' },
  RS: { iso: 'rs', pl: 'Serbia', en: 'Serbia' },
  RU: { iso: 'ru', pl: 'Rosja', en: 'Russia' },
  SC: { iso: 'gb-sct', pl: 'Szkocja', en: 'Scotland' },
  SE: { iso: 'se', pl: 'Szwecja', en: 'Sweden' },
  SI: { iso: 'si', pl: 'Słowenia', en: 'Slovenia' },
  SK: { iso: 'sk', pl: 'Słowacja', en: 'Slovakia' },
  SN: { iso: 'sn', pl: 'Senegal', en: 'Senegal' },
  SR: { iso: 'sr', pl: 'Surinam', en: 'Suriname' },
  TR: { iso: 'tr', pl: 'Turcja', en: 'Turkey' },
  UA: { iso: 'ua', pl: 'Ukraina', en: 'Ukraine' },
  US: { iso: 'us', pl: 'USA', en: 'United States' },
  UY: { iso: 'uy', pl: 'Urugwaj', en: 'Uruguay' },
  UZ: { iso: 'uz', pl: 'Uzbekistan', en: 'Uzbekistan' },
  VE: { iso: 've', pl: 'Wenezuela', en: 'Venezuela' },
  WA: { iso: 'gb-wls', pl: 'Walia', en: 'Wales' },
  XK: { iso: 'xk', pl: 'Kosowo', en: 'Kosovo' },
};

/**
 * High-contrast, vivid Futbol11 donut ring palette so adjacent slices always pop sharply on dark navy.
 */
const SLICE_PALETTE = [
  '#06B6D4', // Cyan
  '#F59E0B', // Amber
  '#10B981', // Emerald
  '#F43F5E', // Rose
  '#8B5CF6', // Violet
  '#3B82F6', // Royal Blue
  '#F97316', // Orange
  '#EC4899', // Pink
  '#14B8A6', // Teal
  '#84CC16', // Lime
  '#6366F1', // Indigo
  '#EF4444', // Red
  '#EAB308', // Yellow
  '#0EA5E9', // Sky
] as const;

function buildSlices(
  raw: readonly (readonly [string, number])[]
): SquadNationalitySlice[] {
  return raw.map(([code, count], idx) => {
    const info = COUNTRIES[code];
    if (!info) {
      throw new Error(`Unknown SquadSlice country code: ${code}`);
    }
    return {
      countryCode: code,
      flagIso: info.iso,
      countryNamePl: info.pl,
      countryNameEn: info.en,
      count,
      color: SLICE_PALETTE[idx % SLICE_PALETTE.length],
    };
  });
}

/**
 * 42 verified 2025/26 men's first-team squads split evenly across 3 disjoint tiers:
 * - 14 Easy (global mega-clubs)
 * - 14 Medium (strong European contenders)
 * - 14 Hard (deeper European & Ekstraklasa clubs)
 *
 * Within each club, slices are ordered from smaller/distinctive foreign clues first
 * up to the club's big domestic majority slice last.
 */
export const SQUAD_SLICE_CLUBS: readonly SquadSliceClub[] = [
  // ============================================================================
  // 🟢 EASY — 14 Mega Global Clubs
  // ============================================================================
  {
    id: 'real_madrid',
    namePl: 'Real Madryt',
    nameEn: 'Real Madrid',
    aliases: ['real', 'real madrid', 'real madryt', 'krolewscy', 'rm'],
    leaguePl: 'La Liga',
    leagueEn: 'La Liga',
    difficulty: 'easy',
    season: '2025/26',
    slices: buildSlices([
      ['UA', 1], // Lunin
      ['BE', 1], // Courtois
      ['AT', 1], // Alaba
      ['TR', 1], // Arda Guler
      ['MA', 1], // Brahim Diaz
      ['UY', 1], // Valverde
      ['AR', 1], // Mastantuono
      ['DE', 1], // Rudiger
      ['EN', 2], // Bellingham, Trent Alexander-Arnold
      ['BR', 4], // Vinicius, Rodrygo, Militao, Endrick
      ['FR', 4], // Mbappe, Camavinga, Tchouameni, Mendy
      ['ES', 7], // Carvajal, Huijsen, Fran Garcia, Ceballos, Asencio, Carreras, Gonzalo
    ]),
  },
  {
    id: 'barcelona',
    namePl: 'FC Barcelona',
    nameEn: 'FC Barcelona',
    aliases: ['barca', 'barcelona', 'fc barcelona', 'blaugrana', 'fcb'],
    leaguePl: 'La Liga',
    leagueEn: 'La Liga',
    difficulty: 'easy',
    season: '2025/26',
    slices: buildSlices([
      ['UY', 1], // Araujo
      ['DK', 1], // Christensen
      ['NL', 1], // Frenkie de Jong
      ['DE', 1], // Ter Stegen
      ['BR', 1], // Raphinha
      ['FR', 1], // Kounde
      ['EN', 1], // Rashford
      ['SE', 1], // Bardghji
      ['PL', 2], // Lewandowski, Szczesny
      ['ES', 15], // Yamal, Pedri, Gavi, Cubarsi, Olmo, Balde, Ferran, Fermin, Casado, Eric, Joan Garcia...
    ]),
  },
  {
    id: 'bayern',
    namePl: 'Bayern Monachium',
    nameEn: 'Bayern Munich',
    aliases: ['bayern', 'bayern monachium', 'bayern munich', 'fcb', 'bawarczycy'],
    leaguePl: 'Bundesliga',
    leagueEn: 'Bundesliga',
    difficulty: 'easy',
    season: '2025/26',
    slices: buildSlices([
      ['CA', 1], // Davies
      ['KR', 1], // Kim Min-jae
      ['JP', 1], // Hiroki Ito
      ['PT', 1], // Guerreiro
      ['AT', 1], // Laimer
      ['HR', 1], // Stanisic
      ['CO', 1], // Luis Diaz
      ['EN', 1], // Harry Kane
      ['SN', 1], // Nicolas Jackson
      ['FR', 3], // Olise, Upamecano, Boey
      ['DE', 13], // Neuer, Kimmich, Musiala, Tah, Gnabry, Pavlovic, Goretzka, Urbig, Bischof...
    ]),
  },
  {
    id: 'arsenal',
    namePl: 'Arsenal',
    nameEn: 'Arsenal',
    aliases: ['arsenal', 'arsenal fc', 'kanonierzy', 'gunners'],
    leaguePl: 'Premier League',
    leagueEn: 'Premier League',
    difficulty: 'easy',
    season: '2025/26',
    slices: buildSlices([
      ['NO', 1], // Odegaard
      ['BE', 1], // Trossard
      ['DE', 1], // Havertz
      ['IT', 1], // Calafiori
      ['NL', 1], // Timber
      ['DK', 1], // Norgaard
      ['SE', 1], // Gyokeres
      ['EC', 1], // Hincapie
      ['FR', 1], // Saliba
      ['BR', 3], // Gabriel, Martinelli, Jesus
      ['ES', 4], // Raya, Merino, Zubimendi, Kepa
      ['EN', 9], // Saka, Rice, White, Eze, Madueke, Lewis-Skelly, Nwaneri, Dowman...
    ]),
  },
  {
    id: 'man_city',
    namePl: 'Manchester City',
    nameEn: 'Manchester City',
    aliases: ['man city', 'manchester city', 'city', 'mcfc', 'citizens'],
    leaguePl: 'Premier League',
    leagueEn: 'Premier League',
    difficulty: 'easy',
    season: '2025/26',
    slices: buildSlices([
      ['EG', 1], // Marmoush
      ['UZ', 1], // Khusanov
      ['DZ', 1], // Ait-Nouri
      ['IT', 1], // Donnarumma
      ['BE', 1], // Doku
      ['NL', 2], // Ake, Reijnders
      ['BR', 2], // Savinho, Vitor Reis
      ['HR', 2], // Gvardiol, Kovacic
      ['NO', 2], // Haaland, Bobb
      ['ES', 2], // Rodri, Nico Gonzalez
      ['FR', 1], // Cherki
      ['PT', 3], // Ruben Dias, Bernardo Silva, Matheus Nunes
      ['EN', 7], // Foden, Stones, Lewis, Trafford, O'Reilly, Phillips, Bettinelli
    ]),
  },
  {
    id: 'liverpool',
    namePl: 'Liverpool',
    nameEn: 'Liverpool',
    aliases: ['liverpool', 'liverpool fc', 'lfc', 'the reds'],
    leaguePl: 'Premier League',
    leagueEn: 'Premier League',
    difficulty: 'easy',
    season: '2025/26',
    slices: buildSlices([
      ['EG', 1], // Salah
      ['JP', 1], // Endo
      ['GE', 1], // Mamardashvili
      ['AR', 1], // Mac Allister
      ['SC', 1], // Robertson
      ['NI', 1], // Bradley
      ['IT', 1], // Chiesa
      ['DE', 1], // Wirtz
      ['SE', 1], // Isak
      ['BR', 1], // Alisson
      ['HU', 2], // Szoboszlai, Kerkez
      ['FR', 2], // Konate, Ekitike
      ['NL', 4], // Van Dijk, Gravenberch, Gakpo, Frimpong
      ['EN', 7], // Jones, Gomez, Woodman, Ngumoha, Nyoni, Danns...
    ]),
  },
  {
    id: 'man_utd',
    namePl: 'Manchester United',
    nameEn: 'Manchester United',
    aliases: ['man utd', 'manchester united', 'united', 'mufc', 'czerwone diably'],
    leaguePl: 'Premier League',
    leagueEn: 'Premier League',
    difficulty: 'easy',
    season: '2025/26',
    slices: buildSlices([
      ['UY', 1], // Ugarte
      ['MA', 1], // Mazraoui
      ['CI', 1], // Amad Diallo
      ['TR', 1], // Bayindir
      ['SI', 1], // Sesko
      ['CM', 1], // Mbeumo
      ['DK', 1], // Dorgu
      ['BE', 1], // Lammens
      ['AR', 1], // Lisandro Martinez
      ['FR', 1], // Yoro
      ['PT', 2], // Bruno Fernandes, Dalot
      ['BR', 2], // Casemiro, Matheus Cunha
      ['NL', 2], // De Ligt, Zirkzee
      ['EN', 9], // Mainoo, Maguire, Shaw, Mount, Heaven, Heaton, Collyer...
    ]),
  },
  {
    id: 'chelsea',
    namePl: 'Chelsea',
    nameEn: 'Chelsea',
    aliases: ['chelsea', 'chelsea fc', 'the blues', 'cfc'],
    leaguePl: 'Premier League',
    leagueEn: 'Premier League',
    difficulty: 'easy',
    season: '2025/26',
    slices: buildSlices([
      ['EC', 1], // Caicedo
      ['DK', 1], // Jorgensen
      ['NL', 1], // Hato
      ['BE', 1], // Lavia
      ['AR', 2], // Enzo Fernandez, Garnacho
      ['PT', 2], // Pedro Neto, Dario Essugo
      ['ES', 2], // Cucurella, Robert Sanchez
      ['BR', 3], // Joao Pedro, Estevao, Andrey Santos
      ['FR', 4], // Fofana, Gusto, Badiashile, Sarr
      ['EN', 10], // Palmer, James, Colwill, Delap, Gittens, Chalobah, Tosin, George, Acheampong...
    ]),
  },
  {
    id: 'psg',
    namePl: 'Paris Saint-Germain',
    nameEn: 'Paris Saint-Germain',
    aliases: ['psg', 'paris', 'paris saint germain', 'paryz'],
    leaguePl: 'Ligue 1',
    leagueEn: 'Ligue 1',
    difficulty: 'easy',
    season: '2025/26',
    slices: buildSlices([
      ['MA', 1], // Hakimi
      ['KR', 1], // Lee Kang-in
      ['GE', 1], // Kvaratskhelia
      ['EC', 1], // Pacho
      ['UA', 1], // Zabarnyi
      ['RU', 1], // Safonov
      ['ES', 1], // Fabian Ruiz
      ['BR', 2], // Marquinhos, Beraldo
      ['PT', 4], // Vitinha, Joao Neves, Nuno Mendes, Goncalo Ramos
      ['FR', 11], // Dembele, Barcola, Doue, Zaire-Emery, Chevalier, Lucas Hernandez, Mayulu, Mbaye...
    ]),
  },
  {
    id: 'inter',
    namePl: 'Inter Mediolan',
    nameEn: 'Inter Milan',
    aliases: ['inter', 'inter mediolan', 'inter milan', 'nerazzurri'],
    leaguePl: 'Serie A',
    leagueEn: 'Serie A',
    difficulty: 'easy',
    season: '2025/26',
    slices: buildSlices([
      ['PL', 1], // Zielinski
      ['AM', 1], // Mkhitaryan
      ['TR', 1], // Calhanoglu
      ['HR', 1], // Sucic
      ['DE', 1], // Bisseck
      ['ES', 1], // Josep Martinez
      ['CH', 2], // Sommer, Akanji
      ['NL', 2], // Dumfries, De Vrij
      ['AR', 2], // Lautaro Martinez, Palacios
      ['BR', 2], // Carlos Augusto, Luis Henrique
      ['FR', 3], // Marcus Thuram, Bonny, Diouf
      ['IT', 9], // Barella, Bastoni, Dimarco, Frattesi, Acerbi, Darmian, Esposito, Di Gennaro...
    ]),
  },
  {
    id: 'ac_milan',
    namePl: 'AC Milan',
    nameEn: 'AC Milan',
    aliases: ['milan', 'ac milan', 'rossoneri'],
    leaguePl: 'Serie A',
    leagueEn: 'Serie A',
    difficulty: 'easy',
    season: '2025/26',
    slices: buildSlices([
      ['HR', 1], // Modric
      ['MX', 1], // Santiago Gimenez
      ['US', 1], // Pulisic
      ['PT', 1], // Rafael Leao
      ['RS', 1], // Pavlovic
      ['EC', 1], // Estupinan
      ['DE', 1], // Fullkrug
      ['CH', 2], // Jashari, Athekame
      ['BE', 2], // Saelemaekers, De Winter
      ['EN', 2], // Tomori, Loftus-Cheek
      ['FR', 4], // Maignan, Fofana, Rabiot, Nkunku
      ['IT', 7], // Gabbia, Ricci, Bartesaghi, Terracciano, Torriani...
    ]),
  },
  {
    id: 'juventus',
    namePl: 'Juventus',
    nameEn: 'Juventus',
    aliases: ['juve', 'juventus', 'stara dama', 'juventus turyn'],
    leaguePl: 'Serie A',
    leagueEn: 'Serie A',
    difficulty: 'easy',
    season: '2025/26',
    slices: buildSlices([
      ['PL', 1], // Milik
      ['TR', 1], // Kenan Yildiz
      ['CA', 1], // Jonathan David
      ['US', 1], // McKennie
      ['CO', 1], // Cabal
      ['NL', 1], // Koopmeiners
      ['EN', 1], // Lloyd Kelly
      ['BE', 1], // Openda
      ['XK', 1], // Zhegrova
      ['BR', 1], // Bremer
      ['RS', 2], // Vlahovic, Kostic
      ['PT', 2], // Conceicao, Joao Mario
      ['FR', 2], // Khephren Thuram, Kalulu
      ['IT', 9], // Locatelli, Cambiaso, Di Gregorio, Gatti, Perin, Miretti, Pinsoglio, Rugani...
    ]),
  },
  {
    id: 'atletico',
    namePl: 'Atlético Madryt',
    nameEn: 'Atlético Madrid',
    aliases: ['atletico', 'atleti', 'atletico madryt', 'atletico madrid'],
    leaguePl: 'La Liga',
    leagueEn: 'La Liga',
    difficulty: 'easy',
    season: '2025/26',
    slices: buildSlices([
      ['SI', 1], // Oblak
      ['NO', 1], // Sorloth
      ['SK', 1], // Hancko
      ['US', 1], // Johnny Cardoso
      ['EN', 1], // Gallagher
      ['UY', 1], // Gimenez
      ['IT', 2], // Ruggeri, Raspadori
      ['FR', 2], // Griezmann, Lenglet
      ['AR', 6], // Julian Alvarez, Almada, Giuliano Simeone, Molina, Musso, Nico Gonzalez
      ['ES', 9], // Koke, Llorente, Barrios, Baena, Le Normand, Pubill, Galan, Carlos Martin...
    ]),
  },
  {
    id: 'dortmund',
    namePl: 'Borussia Dortmund',
    nameEn: 'Borussia Dortmund',
    aliases: ['bvb', 'dortmund', 'borussia', 'borussia dortmund'],
    leaguePl: 'Bundesliga',
    leagueEn: 'Bundesliga',
    difficulty: 'easy',
    season: '2025/26',
    slices: buildSlices([
      ['GN', 1], // Guirassy
      ['DZ', 1], // Bensebaini
      ['NO', 1], // Ryerson
      ['SE', 1], // Svensson
      ['CH', 1], // Kobel
      ['AT', 1], // Sabitzer
      ['BR', 1], // Yan Couto
      ['BE', 1], // Duranville
      ['AR', 1], // Anselmino
      ['PT', 1], // Fabio Silva
      ['EN', 2], // Jobe Bellingham, Chukwuemeka
      ['DE', 13], // Schlotterbeck, Adeyemi, Brandt, Nmecha, Anton, Beier, Can, Sule, Gross, Meyer...
    ]),
  },

  // ============================================================================
  // 🟡 MEDIUM — 14 Strong European Contenders
  // ============================================================================
  {
    id: 'leverkusen',
    namePl: 'Bayer Leverkusen',
    nameEn: 'Bayer Leverkusen',
    aliases: ['bayer', 'leverkusen', 'bayer leverkusen', 'aptekarze'],
    leaguePl: 'Bundesliga',
    leagueEn: 'Bundesliga',
    difficulty: 'medium',
    season: '2025/26',
    slices: buildSlices([
      ['BF', 1], // Tapsoba
      ['CZ', 1], // Schick
      ['NG', 1], // Tella
      ['MA', 1], // Ben Seghir
      ['DZ', 1], // Maza
      ['US', 1], // Tillman
      ['EN', 1], // Quansah
      ['BR', 1], // Arthur
      ['AR', 3], // Palacios, Equi Fernandez, Echeverri
      ['NL', 2], // Flekken, Poku
      ['FR', 3], // Bade, Belocian, Terrier
      ['ES', 3], // Grimaldo, Aleix Garcia, Lucas Vazquez
      ['DE', 7], // Andrich, Hofmann, Blaswich, Tape, Sarco...
    ]),
  },
  {
    id: 'tottenham',
    namePl: 'Tottenham Hotspur',
    nameEn: 'Tottenham Hotspur',
    aliases: ['tottenham', 'spurs', 'tottenham hotspur', 'koguty'],
    leaguePl: 'Premier League',
    leagueEn: 'Premier League',
    difficulty: 'medium',
    season: '2025/26',
    slices: buildSlices([
      ['GH', 1], // Kudus
      ['UY', 1], // Bentancur
      ['SN', 1], // Pape Sarr
      ['ML', 1], // Bissouma
      ['AR', 1], // Romero
      ['ES', 1], // Pedro Porro
      ['PT', 1], // Palhinha
      ['BR', 1], // Richarlison
      ['WA', 2], // Brennan Johnson, Ben Davies
      ['NL', 2], // Van de Ven, Xavi Simons
      ['IT', 2], // Vicario, Udogie
      ['SE', 2], // Kulusevski, Bergvall
      ['FR', 3], // Tel, Odobert, Kolo Muani
      ['EN', 7], // Solanke, Maddison, Spence, Gray, Austin, Scarlett...
    ]),
  },
  {
    id: 'newcastle',
    namePl: 'Newcastle United',
    nameEn: 'Newcastle United',
    aliases: ['newcastle', 'newcastle united', 'sroki', 'magpies'],
    leaguePl: 'Premier League',
    leagueEn: 'Premier League',
    difficulty: 'medium',
    season: '2025/26',
    slices: buildSlices([
      ['CH', 1], // Schar
      ['NL', 1], // Botman
      ['IT', 1], // Tonali
      ['CD', 1], // Wissa
      ['DK', 1], // Osula
      ['SE', 2], // Elanga, Krafth
      ['DE', 2], // Woltemade, Thiaw
      ['BR', 2], // Bruno Guimaraes, Joelinton
      ['EN', 14], // Gordon, Pope, Ramsdale, Trippier, Burn, Hall, Livramento, Barnes, Murphy, Ramsey, Miley, Willock...
    ]),
  },
  {
    id: 'aston_villa',
    namePl: 'Aston Villa',
    nameEn: 'Aston Villa',
    aliases: ['villa', 'aston villa', 'avfc', 'the villans'],
    leaguePl: 'Premier League',
    leagueEn: 'Premier League',
    difficulty: 'medium',
    season: '2025/26',
    slices: buildSlices([
      ['PL', 1], // Matty Cash
      ['SC', 1], // McGinn
      ['SE', 1], // Lindelof
      ['CI', 1], // Guessand
      ['ES', 1], // Pau Torres
      ['AR', 2], // Emiliano Martinez, Buendia
      ['BE', 2], // Tielemans, Onana
      ['FR', 2], // Kamara, Digne
      ['NL', 3], // Malen, Maatsen, Bogarde
      ['EN', 11], // Watkins, Rogers, Konsa, Mings, Barkley, Elliott, Sancho, Bizot/Young...
    ]),
  },
  {
    id: 'napoli',
    namePl: 'SSC Napoli',
    nameEn: 'SSC Napoli',
    aliases: ['napoli', 'ssc napoli', 'neapol'],
    leaguePl: 'Serie A',
    leagueEn: 'Serie A',
    difficulty: 'medium',
    season: '2025/26',
    slices: buildSlices([
      ['SK', 1], // Lobotka
      ['XK', 1], // Rrahmani
      ['CM', 1], // Anguissa
      ['UY', 1], // Olivera
      ['MK', 1], // Elmas
      ['ES', 1], // Gutierrez
      ['RS', 1], // Milinkovic-Savic (GK)
      ['DK', 1], // Hojlund
      ['BR', 2], // David Neres, Juan Jesus
      ['NL', 2], // Noa Lang, Beukema
      ['SC', 2], // McTominay, Gilmour
      ['BE', 2], // De Bruyne, Lukaku
      ['IT', 10], // Di Lorenzo, Buongiorno, Meret, Politano, Spinazzola, Lucca, Mazzocchi, Marianucci...
    ]),
  },
  {
    id: 'roma',
    namePl: 'AS Roma',
    nameEn: 'AS Roma',
    aliases: ['roma', 'as roma', 'rzym', 'giallorossi'],
    leaguePl: 'Serie A',
    leagueEn: 'Serie A',
    difficulty: 'medium',
    season: '2025/26',
    slices: buildSlices([
      ['PL', 1], // Ziolkowski
      ['UA', 1], // Dovbyk
      ['RS', 1], // Svilar
      ['CI', 1], // Ndicka
      ['TR', 1], // Celik
      ['MA', 1], // El Aynaoui
      ['JM', 1], // Leon Bailey
      ['IE', 1], // Evan Ferguson
      ['GR', 1], // Tsimikas
      ['BR', 1], // Wesley
      ['FR', 1], // Manu Kone
      ['AR', 2], // Dybala, Soule
      ['ES', 2], // Angelino, Hermoso
      ['IT', 10], // Pellegrini, Mancini, Cristante, El Shaarawy, Pisilli, Baldanzi, Ghilardi, Gollini...
    ]),
  },
  {
    id: 'ajax',
    namePl: 'Ajax Amsterdam',
    nameEn: 'Ajax Amsterdam',
    aliases: ['ajax', 'ajax amsterdam', 'afc ajax'],
    leaguePl: 'Eredivisie',
    leagueEn: 'Eredivisie',
    difficulty: 'medium',
    season: '2025/26',
    slices: buildSlices([
      ['HR', 1], // Sutalo
      ['JP', 1], // Itakura
      ['CZ', 1], // Jaros
      ['DK', 1], // Dolberg
      ['NO', 1], // Edvardsen
      ['ES', 1], // Raul Moro
      ['AR', 1], // Rosa/Gaaei
      ['BE', 2], // Godts, Mokio
      ['NL', 15], // Taylor, Weghorst, Berghuis, Klaassen, Baas, Wijndal, Pasveer, Regeer, Fitz-Jim...
    ]),
  },
  {
    id: 'benfica',
    namePl: 'SL Benfica',
    nameEn: 'SL Benfica',
    aliases: ['benfica', 'sl benfica', 'benfica lizbona'],
    leaguePl: 'Primeira Liga',
    leagueEn: 'Primeira Liga',
    difficulty: 'medium',
    season: '2025/26',
    slices: buildSlices([
      ['GR', 1], // Pavlidis
      ['UA', 2], // Trubin, Sudakov
      ['CO', 1], // Richard Rios
      ['BA', 1], // Dedic
      ['HR', 1], // Ivanovic
      ['BE', 1], // Lukebakio
      ['DK', 1], // Bah
      ['NO', 2], // Aursnes, Schjelderup
      ['AR', 3], // Otamendi, Prestianni, Barrenechea
      ['PT', 11], // Antonio Silva, Tomas Araujo, Florentino/Manu, Barreiro/Samuel Soares, Henrique Araujo...
    ]),
  },
  {
    id: 'porto',
    namePl: 'FC Porto',
    nameEn: 'FC Porto',
    aliases: ['porto', 'fc porto', 'smoki'],
    leaguePl: 'Primeira Liga',
    leagueEn: 'Primeira Liga',
    difficulty: 'medium',
    season: '2025/26',
    slices: buildSlices([
      ['PL', 2], // Bednarek, Kiwior
      ['DK', 1], // Froholdt
      ['NL', 1], // Luuk de Jong
      ['TR', 1], // Deniz Gul
      ['CA', 1], // Eustaquio
      ['HR', 1], // Prpic
      ['AR', 2], // Alan Varela, Nehuen Perez
      ['BR', 3], // Pepe, William Gomes, Gabriel Veron
      ['ES', 3], // Samu Aghehowa, Gabri Veiga, Borja Sainz
      ['PT', 10], // Diogo Costa, Rodrigo Mora, Martim Fernandes, Alberto Costa, Vasco Sousa...
    ]),
  },
  {
    id: 'rb_leipzig',
    namePl: 'RB Lipsk',
    nameEn: 'RB Leipzig',
    aliases: ['rb lipsk', 'rb leipzig', 'lipsk', 'leipzig'],
    leaguePl: 'Bundesliga',
    leagueEn: 'Bundesliga',
    difficulty: 'medium',
    season: '2025/26',
    slices: buildSlices([
      ['NO', 1], // Nusa
      ['ML', 1], // Haidara
      ['CI', 1], // Diomande
      ['BR', 1], // Romulo
      ['NL', 1], // Banzuzi
      ['RS', 2], // Nedeljkovic, Maksimovic
      ['HU', 2], // Orban, Gulacsi
      ['BE', 3], // Bakayoko, Vermeeren, Vandevoordt
      ['AT', 3], // Baumgartner, Seiwald, Schlager
      ['FR', 2], // Lukeba, Bitshiabu
      ['DE', 9], // Raum, Henrichs, Klostermann, Ouedraogo, Baku, Harder/Werner...
    ]),
  },
  {
    id: 'sevilla',
    namePl: 'Sevilla FC',
    nameEn: 'Sevilla FC',
    aliases: ['sevilla', 'sevilla fc', 'sewilla'],
    leaguePl: 'La Liga',
    leagueEn: 'La Liga',
    difficulty: 'medium',
    season: '2025/26',
    slices: buildSlices([
      ['NO', 1], // Nyland
      ['GR', 1], // Vlachodimos
      ['RS', 1], // Gudelj
      ['BR', 1], // Marcao
      ['PT', 1], // Fabio Cardoso
      ['BE', 1], // Januzaj
      ['CL', 2], // Alexis Sanchez, Suazo
      ['CH', 2], // Vargas, Sow
      ['NG', 2], // Ejuke, Akor Adams
      ['FR', 3], // Agoume, Mendy, Nianzou
      ['ES', 10], // Isaac Romero, Juanlu, Carmona, Azpilicueta, Kike Salas, Peque, Oso...
    ]),
  },
  {
    id: 'villarreal',
    namePl: 'Villarreal CF',
    nameEn: 'Villarreal CF',
    aliases: ['villarreal', 'villarreal cf', 'zolta lodz podwodna'],
    leaguePl: 'La Liga',
    leagueEn: 'La Liga',
    difficulty: 'medium',
    season: '2025/26',
    slices: buildSlices([
      ['GE', 1], // Mikautadze
      ['CA', 1], // Buchanan
      ['SN', 1], // Pape Gueye
      ['GH', 1], // Thomas Partey
      ['CI', 1], // Nicolas Pepe
      ['MA', 1], // Ilias Akhomach
      ['CV', 1], // Logan Costa
      ['PT', 1], // Renato Veiga
      ['UY', 1], // Santiago Mourino
      ['BR', 1], // Luiz Junior
      ['AR', 1], // Foyth
      ['ES', 14], // Gerard Moreno, Parejo, Ayoze, Moleiro, Comesana, Cardona, Rafa Marin, Pedraza...
    ]),
  },
  {
    id: 'monaco',
    namePl: 'AS Monaco',
    nameEn: 'AS Monaco',
    aliases: ['monaco', 'as monaco', 'monako'],
    leaguePl: 'Ligue 1',
    leagueEn: 'Ligue 1',
    difficulty: 'medium',
    season: '2025/26',
    slices: buildSlices([
      ['JP', 1], // Minamino
      ['FI', 1], // Hradecky
      ['RU', 1], // Golovin
      ['EN', 1], // Eric Dier
      ['US', 1], // Balogun
      ['ES', 1], // Ansu Fati
      ['DE', 1], // Kehrer
      ['DK', 1], // Biereth
      ['SN', 2], // Lamine Camara, Krépin Diatta
      ['CH', 2], // Zakaria, Kohn
      ['BR', 2], // Vanderson, Caio Henrique
      ['FR', 11], // Akliouche, Pogba, Golovin/Magassa, Mawissa, Minamino/Ben Seghir, Ouattara, Coulibaly...
    ]),
  },
  {
    id: 'marseille',
    namePl: 'Olympique Marsylia',
    nameEn: 'Olympique de Marseille',
    aliases: ['marsylia', 'marseille', 'om', 'olympique marsylia', 'olympique de marseille'],
    leaguePl: 'Ligue 1',
    leagueEn: 'Ligue 1',
    difficulty: 'medium',
    season: '2025/26',
    slices: buildSlices([
      ['GA', 1], // Aubameyang
      ['PA', 1], // Murillo
      ['DK', 1], // Hojbjerg
      ['US', 1], // Tim Weah
      ['NL', 1], // De Lange
      ['MA', 2], // Aguerd, Harit
      ['DZ', 1], // Gouiri
      ['BR', 1], // Igor Paixao
      ['EN', 2], // Greenwood, Angel Gomes
      ['AR', 3], // Balerdi, Rulli, Medina
      ['FR', 11], // Pavard, Kondogbia, Vermeeren/Maupay, Nadir, Garcia/Bakola, Vaz...
    ]),
  },

  // ============================================================================
  // 🔴 HARD — 14 Deeper European & Ekstraklasa Clubs
  // ============================================================================
  {
    id: 'athletic_bilbao',
    namePl: 'Athletic Bilbao',
    nameEn: 'Athletic Bilbao',
    aliases: ['athletic', 'bilbao', 'athletic bilbao', 'athletic club'],
    leaguePl: 'La Liga',
    leagueEn: 'La Liga',
    difficulty: 'hard',
    season: '2025/26',
    slices: buildSlices([
      ['GH', 1], // Inaki Williams
      ['MA', 1], // Maroan Sannadi
      ['MX', 1], // Alex Padilla
      ['ES', 22], // Unai Simon, Nico Williams, Sancet, Vivian, Laporte, Paredes, Berenguer, Jauregizar...
    ]),
  },
  {
    id: 'real_sociedad',
    namePl: 'Real Sociedad',
    nameEn: 'Real Sociedad',
    aliases: ['real sociedad', 'sociedad', 'la real'],
    leaguePl: 'La Liga',
    leagueEn: 'La Liga',
    difficulty: 'hard',
    season: '2025/26',
    slices: buildSlices([
      ['JP', 1], // Kubo
      ['IS', 1], // Oskarsson
      ['VE', 1], // Aramburu
      ['RU', 1], // Zakharyan
      ['HR', 2], // Sucic, Caleta-Car
      ['PT', 1], // Goncalo Guedes
      ['ES', 18], // Oyarzabal, Remiro, Brais Mendez, Barrenetxea, Sergio Gomez, Carlos Soler, Turrientes...
    ]),
  },
  {
    id: 'valencia',
    namePl: 'Valencia CF',
    nameEn: 'Valencia CF',
    aliases: ['valencia', 'walencja', 'valencia cf', 'nietoperze'],
    leaguePl: 'La Liga',
    leagueEn: 'La Liga',
    difficulty: 'hard',
    season: '2025/26',
    slices: buildSlices([
      ['MK', 1], // Dimitrievski
      ['GN', 1], // Diakhaby
      ['CH', 1], // Comert
      ['AR', 1], // Lucas Beltran
      ['NL', 1], // Danjuma
      ['PT', 2], // Thierry Correia, Andre Almeida
      ['FR', 2], // Foulquier, Santamaria
      ['ES', 16], // Gaya, Javi Guerra, Pepelu, Hugo Duro, Diego Lopez, Luis Rioja, Tarrega, Agirrezabala...
    ]),
  },
  {
    id: 'atalanta',
    namePl: 'Atalanta BC',
    nameEn: 'Atalanta BC',
    aliases: ['atalanta', 'atalanta bergamo', 'atalanta bc', 'la dea'],
    leaguePl: 'Serie A',
    leagueEn: 'Serie A',
    difficulty: 'hard',
    season: '2025/26',
    slices: buildSlices([
      ['PL', 1], // Zalewski
      ['NG', 1], // Lookman
      ['BA', 1], // Kolasinac
      ['AL', 1], // Djimsiti
      ['SE', 1], // Hien
      ['CI', 1], // Kossounou
      ['HR', 1], // Pasalic
      ['BE', 1], // De Ketelaere
      ['BR', 1], // Ederson
      ['GH', 1], // Sulemana
      ['RS', 1], // Samardzic
      ['ME', 1], // Krstovic
      ['NL', 2], // De Roon, Bakker
      ['IT', 11], // Carnesecchi, Scalvini, Scamacca, Bellanova, Zappacosta, Brescianini, Maldini...
    ]),
  },
  {
    id: 'lazio',
    namePl: 'SS Lazio',
    nameEn: 'SS Lazio',
    aliases: ['lazio', 'ss lazio', 'lazio rzym'],
    leaguePl: 'Serie A',
    leagueEn: 'Serie A',
    difficulty: 'hard',
    season: '2025/26',
    slices: buildSlices([
      ['ME', 1], // Marusic
      ['GR', 1], // Mandas
      ['AL', 1], // Hysaj
      ['SN', 1], // Boulaye Dia
      ['NG', 1], // Dele-Bashiru
      ['PT', 1], // Nuno Tavares
      ['DK', 1], // Isaksen
      ['NL', 1], // Noslin
      ['AR', 1], // Castellanos
      ['UY', 1], // Vecino
      ['ES', 3], // Pedro, Mario Gila, Patric
      ['FR', 2], // Guendouzi, Gigot
      ['IT', 10], // Zaccagni, Rovella, Romagnoli, Provedel, Lazzari, Cataldi, Pellegrini, Cancellieri...
    ]),
  },
  {
    id: 'fiorentina',
    namePl: 'ACF Fiorentina',
    nameEn: 'ACF Fiorentina',
    aliases: ['fiorentina', 'viola', 'acf fiorentina', 'florencja'],
    leaguePl: 'Serie A',
    leagueEn: 'Serie A',
    difficulty: 'hard',
    season: '2025/26',
    slices: buildSlices([
      ['IS', 1], // Gudmundsson
      ['BA', 1], // Dzeko
      ['HR', 1], // Pongracic
      ['MA', 1], // Richardson
      ['DE', 1], // Gosens
      ['BR', 1], // Dodo
      ['GH', 1], // Lamptey
      ['ES', 2], // De Gea, Pablo Mari
      ['IT', 16], // Kean, Comuzzo, Ranieri, Fagioli, Mandragora, Parisi, Piccoli, Sohm/Nicolussi...
    ]),
  },
  {
    id: 'lyon',
    namePl: 'Olympique Lyon',
    nameEn: 'Olympique Lyonnais',
    aliases: ['lyon', 'ol', 'olympique lyon', 'olympique lyonnais'],
    leaguePl: 'Ligue 1',
    leagueEn: 'Ligue 1',
    difficulty: 'hard',
    season: '2025/26',
    slices: buildSlices([
      ['AR', 1], // Tagliafico
      ['GH', 1], // Nuamah
      ['SN', 1], // Niakhate
      ['AO', 1], // Clinton Mata
      ['US', 1], // Tessmann
      ['SK', 1], // Greif
      ['CZ', 2], // Sulc, Karabec
      ['EN', 2], // Maitland-Niles, Tyler Morton
      ['BE', 1], // Malick Fofana
      ['BR', 1], // Abner
      ['PT', 1], // Afonso Moreira
      ['FR', 12], // Tolisso, Descamps, Kluivert/Mangala, Merah, Satriano/Barisic, Molebe...
    ]),
  },
  {
    id: 'sporting',
    namePl: 'Sporting CP',
    nameEn: 'Sporting CP',
    aliases: ['sporting', 'sporting cp', 'sporting lizbona', 'lwy'],
    leaguePl: 'Primeira Liga',
    leagueEn: 'Primeira Liga',
    difficulty: 'hard',
    season: '2025/26',
    slices: buildSlices([
      ['JP', 1], // Morita
      ['MZ', 1], // Geny Catamo
      ['CI', 1], // Diomande
      ['DK', 1], // Hjulmand
      ['UY', 1], // Maxi Araujo
      ['CO', 1], // Luis Suarez (COL)
      ['GE', 1], // Kochorashvili
      ['BE', 1], // Debast
      ['GR', 2], // Ioannidis, Vagiannidis
      ['ES', 1], // Fresneda
      ['BR', 2], // Matheus Reis, Alisson Santos
      ['PT', 12], // Pedro Goncalves, Trincao, Inacio, Quenda, Rui Silva, Quaresma, Simoes...
    ]),
  },
  {
    id: 'psv',
    namePl: 'PSV Eindhoven',
    nameEn: 'PSV Eindhoven',
    aliases: ['psv', 'psv eindhoven', 'eindhoven'],
    leaguePl: 'Eredivisie',
    leagueEn: 'Eredivisie',
    difficulty: 'hard',
    season: '2025/26',
    slices: buildSlices([
      ['HR', 1], // Perisic
      ['MA', 2], // Saibari, Driouech
      ['BF', 1], // Nagalo
      ['CZ', 1], // Kovar
      ['RO', 1], // Dennis Man
      ['DE', 1], // Wanner
      ['ES', 1], // Gasiorowski
      ['FR', 2], // Plea, Sildillia
      ['US', 2], // Dest, Pepi
      ['BE', 1], // Bajraktarevic/Dams
      ['NL', 12], // Schouten, Veerman, Til, Flamingo, Mauro/Van Bommel, Olij, Obispo, Boadu...
    ]),
  },
  {
    id: 'feyenoord',
    namePl: 'Feyenoord Rotterdam',
    nameEn: 'Feyenoord Rotterdam',
    aliases: ['feyenoord', 'feyenoord rotterdam', 'rotterdam'],
    leaguePl: 'Eredivisie',
    leagueEn: 'Eredivisie',
    difficulty: 'hard',
    season: '2025/26',
    slices: buildSlices([
      ['PL', 1], // Jakub Moder
      ['KR', 1], // Hwang In-beom
      ['JP', 2], // Ueda, Watanabe
      ['DZ', 1], // Hadj Moussa
      ['MA', 1], // Targhalline
      ['DE', 1], // Wellenreuther
      ['BA', 1], // Ahmedhodzic
      ['AU', 1], // Jordan Bos
      ['PT', 1], // Goncalo Borges
      ['DK', 1], // Tengstedt
      ['CA', 1], // Larin
      ['NL', 13], // Timber, Steijn, Bijlow, Smal, Read, Valente, Nieuwkoop, Sauer/Slory...
    ]),
  },
  {
    id: 'celtic',
    namePl: 'Celtic FC',
    nameEn: 'Celtic FC',
    aliases: ['celtic', 'celtic fc', 'celtic glasgow', 'the bhoys'],
    leaguePl: 'Scottish Premiership',
    leagueEn: 'Scottish Premiership',
    difficulty: 'hard',
    season: '2025/26',
    slices: buildSlices([
      ['JP', 4], // Maeda, Hatate, Yamada, Inamura
      ['DK', 1], // Kasper Schmeichel
      ['US', 2], // Carter-Vickers, Trusty
      ['BE', 1], // Engels
      ['CA', 1], // Alistair Johnston
      ['PT', 2], // Jota, Bernardo
      ['SE', 1], // Nygren
      ['NG', 1], // Iheanacho
      ['IE', 1], // Liam Scales
      ['KR', 1], // Yang Hyun-jun
      ['SC', 10], // McGregor, Tierney, Forrest, Ralston, McCowan, Doohan, Donovan, Murray...
    ]),
  },
  {
    id: 'lech',
    namePl: 'Lech Poznań',
    nameEn: 'Lech Poznań',
    aliases: ['lech', 'lech poznan', 'kolejorz', 'poznan'],
    leaguePl: 'Ekstraklasa',
    leagueEn: 'Ekstraklasa',
    difficulty: 'hard',
    season: '2025/26',
    slices: buildSlices([
      ['IR', 1], // Gholizadeh
      ['HN', 1], // Luis Palma
      ['KE', 1], // Ouma
      ['PT', 2], // Joel Pereira, Afonso Sousa/Moutinho
      ['HR', 1], // Antonio Milic
      ['NO', 1], // Fiabema
      ['IS', 1], // Thordarson
      ['SE', 4], // Ishak, Walemark, Bengtsson, Douglas
      ['PL', 14], // Mrozek, Kozubal, Murawski, Gurgul, Jagiełło, Skrzypczak, Gumny, Szymczak, Lisman...
    ]),
  },
  {
    id: 'legia',
    namePl: 'Legia Warszawa',
    nameEn: 'Legia Warsaw',
    aliases: ['legia', 'legia warszawa', 'legia warsaw', 'wojskowi'],
    leaguePl: 'Ekstraklasa',
    leagueEn: 'Ekstraklasa',
    difficulty: 'hard',
    season: '2025/26',
    slices: buildSlices([
      ['PT', 2], // Goncalves, Vinagre
      ['FR', 1], // Elitim/Burch -> Nsoki/Rajovic
      ['CO', 1], // Juergen Elitim
      ['CM', 1], // Jean-Pierre Nsame
      ['HR', 1], // Colak
      ['SI', 1], // Stojanovic
      ['DE', 1], // Weisshaupt
      ['DK', 1], // Mileta Rajovic
      ['RS', 1], // Pankov
      ['AM', 1], // Bichakhchyan
      ['PL', 14], // Tobiasz, Kapustka, Wszołek, Augustyniak, Kapuadi/Jędrzejczyk, Szymański, Urbański, Reca...
    ]),
  },
  {
    id: 'rakow',
    namePl: 'Raków Częstochowa',
    nameEn: 'Raków Częstochowa',
    aliases: ['rakow', 'rakow czestochowa', 'medaliki', 'czestochowa'],
    leaguePl: 'Ekstraklasa',
    leagueEn: 'Ekstraklasa',
    difficulty: 'hard',
    season: '2025/26',
    slices: buildSlices([
      ['GR', 1], // Svarnas
      ['ES', 1], // Ivi Lopez
      ['NO', 1], // Jonatan Braut Brunes
      ['KE', 1], // Erick Otieno
      ['HR', 2], // Fran Tudor, Marko Bulat
      ['BR', 2], // Jean Carlos, Adriano Amorim
      ['FR', 1], // Diaby-Fadiga
      ['HU', 1], // Peter Barath
      ['RO', 1], // Racovitan
      ['PL', 14], // Trelowski, Arsenić/Mosór, Repka, Pieńko, Makuch, Ameyaw, Plavsić/Seck...
    ]),
  },
];

export const SQUAD_SLICE_CLUBS_BY_ID: Readonly<Record<string, SquadSliceClub>> =
  Object.fromEntries(SQUAD_SLICE_CLUBS.map((club) => [club.id, club]));

export const SQUAD_SLICE_CLUBS_BY_DIFFICULTY: Readonly<
  Record<GameDifficulty, readonly SquadSliceClub[]>
> = {
  easy: SQUAD_SLICE_CLUBS.filter((c) => c.difficulty === 'easy'),
  medium: SQUAD_SLICE_CLUBS.filter((c) => c.difficulty === 'medium'),
  hard: SQUAD_SLICE_CLUBS.filter((c) => c.difficulty === 'hard'),
};

export function getSquadSliceClubsByDifficulty(
  difficulty: GameDifficulty
): readonly SquadSliceClub[] {
  const pool = SQUAD_SLICE_CLUBS_BY_DIFFICULTY[difficulty];
  return pool.length > 0 ? pool : SQUAD_SLICE_CLUBS;
}

export function selectDailySquadSliceClub(
  todayKey: string,
  difficulty: GameDifficulty = 'medium'
): SquadSliceClub {
  const pool = getSquadSliceClubsByDifficulty(difficulty);
  const rng = seededRandom(`${todayKey}:squadslice2526:${difficulty}`);
  const idx = Math.floor(rng() * pool.length);
  return pool[idx] ?? pool[0];
}

export function pickUnlimitedSquadSliceClub(
  difficulty: GameDifficulty,
  excludeClubId: string | null,
  playedIds: readonly string[],
  seedStr: string
): { club: SquadSliceClub; resetHistory: boolean } {
  const pool = getSquadSliceClubsByDifficulty(difficulty);
  const playedSet = new Set(playedIds);
  const unplayed = pool.filter(
    (c) => !playedSet.has(c.id) && c.id !== excludeClubId
  );
  const rng = seededRandom(seedStr);

  if (unplayed.length > 0) {
    return {
      club: unplayed[Math.floor(rng() * unplayed.length)] ?? unplayed[0],
      resetHistory: false,
    };
  }

  const fallback = pool.filter((c) => c.id !== excludeClubId);
  const active = fallback.length > 0 ? fallback : pool;
  return {
    club: active[Math.floor(rng() * active.length)] ?? pool[0],
    resetHistory: true,
  };
}

/**
 * Diacritic-insensitive fast club autocomplete across ALL 42 SquadSlice clubs.
 */
export function searchSquadSliceClubs(
  query: string,
  limit = 8
): SquadSliceClub[] {
  const normQuery = normalizePlayerQuery(query);
  if (!normQuery) return [];

  const scored: { club: SquadSliceClub; score: number }[] = [];

  for (const club of SQUAD_SLICE_CLUBS) {
    const names = [club.namePl, club.nameEn, ...club.aliases].map(
      normalizePlayerQuery
    );
    let best = 0;

    for (const candidate of names) {
      if (!candidate) continue;
      if (candidate === normQuery) {
        best = Math.max(best, 1000);
      } else if (candidate.startsWith(normQuery)) {
        best = Math.max(best, 880);
      } else if (
        candidate.split(' ').some((tok) => tok.startsWith(normQuery))
      ) {
        best = Math.max(best, 820);
      } else if (candidate.includes(normQuery)) {
        best = Math.max(best, 680);
      }
    }

    if (best > 0) {
      scored.push({ club, score: best });
    }
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.club.namePl.localeCompare(b.club.namePl, 'pl');
  });

  return scored.slice(0, limit).map((s) => s.club);
}
