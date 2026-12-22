import type {
  Language,
  LocalizedText,
  TransferClubTag,
  TransferReliabilityTier,
  TransferRumor,
} from '../src/types/portal';
import { formatRelativeTime } from '../src/utils/clubResolver';
import { cleanRawText, isNativePolishText } from './translator';
import {
  extractPlayerNameFromTransfer,
  isGenuineTransferCandidate,
  stripFeedFooterJunk,
} from './transferFilter';

export interface ClubDictionaryEntry extends TransferClubTag {
  aliases: string[];
  /** Case-sensitive exact aliases (for short/ambiguous words like "Nice" vs "nice") */
  caseSensitiveAliases?: string[];
}

/**
 * Built-in dictionary of 124 top European & Polish football clubs for
 * zero-token deterministic club extraction on live transfer stories.
 */
export const TOP_120_CLUBS: ClubDictionaryEntry[] = [
  // === PREMIER LEAGUE & TOP ENGLISH (24) ===
  {
    id: 'arsenal',
    name: 'Arsenal',
    shortName: 'ARS',
    primaryColor: '#EF0107',
    secondaryColor: '#FFFFFF',
    aliases: ['arsenal', 'arsenalu', 'arsenalowi', 'gunners', 'kanonierzy', 'kanonierów'],
  },
  {
    id: 'liverpool',
    name: 'Liverpool',
    shortName: 'LIV',
    primaryColor: '#C8102E',
    secondaryColor: '#F6EB61',
    aliases: ['liverpool', 'liverpoolu', 'liverpoolowi', 'the reds', 'anfield'],
  },
  {
    id: 'man-city',
    name: 'Manchester City',
    shortName: 'MCI',
    primaryColor: '#6CABDD',
    secondaryColor: '#1C2C5B',
    aliases: ['manchester city', 'man city', 'manchesteru city', 'the citizens', 'obywatele'],
  },
  {
    id: 'man-utd',
    name: 'Manchester United',
    shortName: 'MUN',
    primaryColor: '#DA291C',
    secondaryColor: '#FBE122',
    aliases: ['manchester united', 'man united', 'man utd', 'manchesteru united', 'czerwone diabły', 'old trafford'],
  },
  {
    id: 'chelsea',
    name: 'Chelsea',
    shortName: 'CHE',
    primaryColor: '#034694',
    secondaryColor: '#FFFFFF',
    aliases: ['chelsea', 'the blues', 'stamford bridge'],
  },
  {
    id: 'tottenham',
    name: 'Tottenham Hotspur',
    shortName: 'TOT',
    primaryColor: '#132257',
    secondaryColor: '#FFFFFF',
    aliases: ['tottenham', 'tottenhamu', 'spurs', 'koguty'],
  },
  {
    id: 'newcastle',
    name: 'Newcastle United',
    shortName: 'NEW',
    primaryColor: '#241F20',
    secondaryColor: '#FFFFFF',
    aliases: ['newcastle', 'newcastle united', 'magpies', 'sroki'],
  },
  {
    id: 'aston-villa',
    name: 'Aston Villa',
    shortName: 'AVL',
    primaryColor: '#670E36',
    secondaryColor: '#95BFE5',
    aliases: ['aston villa', 'aston villi', 'villa park'],
  },
  {
    id: 'west-ham',
    name: 'West Ham United',
    shortName: 'WHU',
    primaryColor: '#7A263A',
    secondaryColor: '#1BB1E7',
    aliases: ['west ham', 'west ham united', 'hammers', 'młoty'],
  },
  {
    id: 'brighton',
    name: 'Brighton',
    shortName: 'BHA',
    primaryColor: '#0057B8',
    secondaryColor: '#FFFFFF',
    aliases: ['brighton', 'brighton & hove albion', 'seagulls'],
  },
  {
    id: 'crystal-palace',
    name: 'Crystal Palace',
    shortName: 'CRY',
    primaryColor: '#1B458F',
    secondaryColor: '#C4122E',
    aliases: ['crystal palace', 'selhurst park'],
  },
  {
    id: 'fulham',
    name: 'Fulham',
    shortName: 'FUL',
    primaryColor: '#111111',
    secondaryColor: '#FFFFFF',
    aliases: ['fulham', 'craven cottage'],
  },
  {
    id: 'brentford',
    name: 'Brentford',
    shortName: 'BRE',
    primaryColor: '#E30613',
    secondaryColor: '#FFFFFF',
    aliases: ['brentford'],
  },
  {
    id: 'nottingham-forest',
    name: 'Nottingham Forest',
    shortName: 'NFO',
    primaryColor: '#DD0000',
    secondaryColor: '#FFFFFF',
    aliases: ['nottingham forest', 'nottingham'],
  },
  {
    id: 'bournemouth',
    name: 'AFC Bournemouth',
    shortName: 'BOU',
    primaryColor: '#DA291C',
    secondaryColor: '#000000',
    aliases: ['bournemouth', 'afc bournemouth'],
  },
  {
    id: 'everton',
    name: 'Everton',
    shortName: 'EVE',
    primaryColor: '#003399',
    secondaryColor: '#FFFFFF',
    aliases: ['everton', 'evertonu', 'toffees'],
  },
  {
    id: 'wolves',
    name: 'Wolverhampton',
    shortName: 'WOL',
    primaryColor: '#FDB913',
    secondaryColor: '#231F20',
    aliases: ['wolverhampton', 'wolves', 'molineux'],
  },
  {
    id: 'leicester',
    name: 'Leicester City',
    shortName: 'LEI',
    primaryColor: '#003090',
    secondaryColor: '#FDBE11',
    aliases: ['leicester', 'leicester city'],
  },
  {
    id: 'ipswich',
    name: 'Ipswich Town',
    shortName: 'IPS',
    primaryColor: '#0044A9',
    secondaryColor: '#FFFFFF',
    aliases: ['ipswich', 'ipswich town'],
  },
  {
    id: 'southampton',
    name: 'Southampton',
    shortName: 'SOU',
    primaryColor: '#D71920',
    secondaryColor: '#FFFFFF',
    aliases: ['southampton'],
  },
  {
    id: 'leeds',
    name: 'Leeds United',
    shortName: 'LEE',
    primaryColor: '#FFCD00',
    secondaryColor: '#1D428A',
    aliases: ['leeds', 'leeds united'],
  },
  {
    id: 'sunderland',
    name: 'Sunderland',
    shortName: 'SUN',
    primaryColor: '#EB172B',
    secondaryColor: '#FFFFFF',
    aliases: ['sunderland'],
  },
  {
    id: 'burnley',
    name: 'Burnley',
    shortName: 'BUR',
    primaryColor: '#6C1D45',
    secondaryColor: '#99D6EA',
    aliases: ['burnley'],
  },
  {
    id: 'sheffield-utd',
    name: 'Sheffield United',
    shortName: 'SHU',
    primaryColor: '#EE2737',
    secondaryColor: '#FFFFFF',
    aliases: ['sheffield united'],
  },

  // === LA LIGA (20) ===
  {
    id: 'real-madrid',
    name: 'Real Madrid',
    shortName: 'RMA',
    primaryColor: '#FEBE10',
    secondaryColor: '#00529F',
    aliases: ['real madrid', 'real madryt', 'realu madryt', 'realowi madryt', 'królewscy', 'los blancos', 'bernabeu', 'bernabéu'],
  },
  {
    id: 'barcelona',
    name: 'FC Barcelona',
    shortName: 'BAR',
    primaryColor: '#A50044',
    secondaryColor: '#004D98',
    aliases: ['barcelona', 'fc barcelona', 'barcelony', 'barcelonie', 'barceloną', 'barca', 'barça', 'blaugrana', 'camp nou'],
  },
  {
    id: 'atletico',
    name: 'Atlético Madrid',
    shortName: 'ATM',
    primaryColor: '#CB3524',
    secondaryColor: '#272E61',
    aliases: ['atletico madrid', 'atlético madrid', 'atletico madryt', 'atlético madryt', 'atletico', 'atlético', 'colchoneros'],
  },
  {
    id: 'athletic-club',
    name: 'Athletic Club',
    shortName: 'ATH',
    primaryColor: '#EE2523',
    secondaryColor: '#FFFFFF',
    aliases: ['athletic bilbao', 'athletic club', 'bilbao'],
  },
  {
    id: 'real-sociedad',
    name: 'Real Sociedad',
    shortName: 'RSO',
    primaryColor: '#0067B1',
    secondaryColor: '#FFFFFF',
    aliases: ['real sociedad', 'sociedad'],
  },
  {
    id: 'villarreal',
    name: 'Villarreal',
    shortName: 'VIL',
    primaryColor: '#FFE114',
    secondaryColor: '#005187',
    aliases: ['villarreal', 'villarrealu'],
  },
  {
    id: 'real-betis',
    name: 'Real Betis',
    shortName: 'BET',
    primaryColor: '#00954C',
    secondaryColor: '#FFFFFF',
    aliases: ['real betis', 'betis', 'betisu'],
  },
  {
    id: 'sevilla',
    name: 'Sevilla FC',
    shortName: 'SEV',
    primaryColor: '#D40026',
    secondaryColor: '#FFFFFF',
    aliases: ['sevilla', 'sevilli', 'sevillą'],
  },
  {
    id: 'valencia',
    name: 'Valencia CF',
    shortName: 'VAL',
    primaryColor: '#EE3524',
    secondaryColor: '#000000',
    aliases: ['valencia', 'valencii', 'walencja'],
  },
  {
    id: 'girona',
    name: 'Girona FC',
    shortName: 'GIR',
    primaryColor: '#CD2534',
    secondaryColor: '#FFFFFF',
    aliases: ['girona', 'girony'],
  },
  {
    id: 'celta-vigo',
    name: 'Celta Vigo',
    shortName: 'CEL',
    primaryColor: '#8AC3EE',
    secondaryColor: '#E5254E',
    aliases: ['celta vigo', 'celta'],
  },
  {
    id: 'osasuna',
    name: 'Osasuna',
    shortName: 'OSA',
    primaryColor: '#D91A21',
    secondaryColor: '#0A346F',
    aliases: ['osasuna', 'osasuny'],
  },
  {
    id: 'mallorca',
    name: 'RCD Mallorca',
    shortName: 'MLL',
    primaryColor: '#E20613',
    secondaryColor: '#000000',
    aliases: ['mallorca', 'rcd mallorca'],
  },
  {
    id: 'getafe',
    name: 'Getafe',
    shortName: 'GET',
    primaryColor: '#005999',
    secondaryColor: '#FFFFFF',
    aliases: ['getafe'],
  },
  {
    id: 'rayo-vallecano',
    name: 'Rayo Vallecano',
    shortName: 'RAY',
    primaryColor: '#E53027',
    secondaryColor: '#FFFFFF',
    aliases: ['rayo vallecano'],
  },
  {
    id: 'espanyol',
    name: 'Espanyol',
    shortName: 'ESP',
    primaryColor: '#007FC8',
    secondaryColor: '#FFFFFF',
    aliases: ['espanyol'],
  },
  {
    id: 'las-palmas',
    name: 'Las Palmas',
    shortName: 'LPA',
    primaryColor: '#FFE400',
    secondaryColor: '#005AA9',
    aliases: ['las palmas'],
  },
  {
    id: 'alaves',
    name: 'Deportivo Alavés',
    shortName: 'ALA',
    primaryColor: '#004D98',
    secondaryColor: '#FFFFFF',
    aliases: ['deportivo alaves', 'deportivo alavés', 'alaves', 'alavés'],
  },
  {
    id: 'leganes',
    name: 'CD Leganés',
    shortName: 'LEG',
    primaryColor: '#0055A4',
    secondaryColor: '#FFFFFF',
    aliases: ['leganes', 'leganés'],
  },
  {
    id: 'valladolid',
    name: 'Real Valladolid',
    shortName: 'VLL',
    primaryColor: '#5B2C82',
    secondaryColor: '#FFFFFF',
    aliases: ['valladolid', 'real valladolid'],
  },

  // === BUNDESLIGA (18) ===
  {
    id: 'bayern',
    name: 'FC Bayern Munich',
    shortName: 'BAY',
    primaryColor: '#DC052D',
    secondaryColor: '#0066B2',
    aliases: ['bayern', 'bayernu', 'bayernem', 'bayern monachium', 'bayern munich', 'fc bayern', 'bawarzy'],
  },
  {
    id: 'dortmund',
    name: 'Borussia Dortmund',
    shortName: 'BVB',
    primaryColor: '#FDE100',
    secondaryColor: '#111111',
    aliases: ['borussia dortmund', 'dortmund', 'dortmundu', 'bvb'],
  },
  {
    id: 'leverkusen',
    name: 'Bayer Leverkusen',
    shortName: 'B04',
    primaryColor: '#E32221',
    secondaryColor: '#000000',
    aliases: ['bayer leverkusen', 'leverkusen', 'aptekarze'],
  },
  {
    id: 'rb-leipzig',
    name: 'RB Leipzig',
    shortName: 'RBL',
    primaryColor: '#DD0741',
    secondaryColor: '#001F47',
    aliases: ['rb leipzig', 'rb lipsk', 'lipsk'],
  },
  {
    id: 'stuttgart',
    name: 'VfB Stuttgart',
    shortName: 'VFB',
    primaryColor: '#E32219',
    secondaryColor: '#FFFFFF',
    aliases: ['vfb stuttgart', 'stuttgart', 'stuttgartu'],
  },
  {
    id: 'frankfurt',
    name: 'Eintracht Frankfurt',
    shortName: 'SGE',
    primaryColor: '#E1000F',
    secondaryColor: '#000000',
    aliases: ['eintracht frankfurt', 'eintracht', 'eintrachtu'],
  },
  {
    id: 'freiburg',
    name: 'SC Freiburg',
    shortName: 'SCF',
    primaryColor: '#D61A1F',
    secondaryColor: '#000000',
    aliases: ['sc freiburg', 'freiburg'],
  },
  {
    id: 'wolfsburg',
    name: 'VfL Wolfsburg',
    shortName: 'WOB',
    primaryColor: '#65B32E',
    secondaryColor: '#FFFFFF',
    aliases: ['wolfsburg', 'wolfsburga', 'vfl wolfsburg'],
  },
  {
    id: 'werder',
    name: 'Werder Bremen',
    shortName: 'SVW',
    primaryColor: '#1D9053',
    secondaryColor: '#FFFFFF',
    aliases: ['werder bremen', 'werder brema', 'werder'],
  },
  {
    id: 'gladbach',
    name: 'Borussia Mönchengladbach',
    shortName: 'BMG',
    primaryColor: '#000000',
    secondaryColor: '#FFFFFF',
    aliases: ['mönchengladbach', 'monchengladbach', 'gladbach'],
  },
  {
    id: 'hoffenheim',
    name: 'TSG Hoffenheim',
    shortName: 'TSG',
    primaryColor: '#1961B5',
    secondaryColor: '#FFFFFF',
    aliases: ['hoffenheim'],
  },
  {
    id: 'mainz',
    name: 'Mainz 05',
    shortName: 'M05',
    primaryColor: '#C3141E',
    secondaryColor: '#FFFFFF',
    aliases: ['mainz', 'mainz 05', 'fsv mainz'],
  },
  {
    id: 'union-berlin',
    name: 'Union Berlin',
    shortName: 'FCU',
    primaryColor: '#D4011D',
    secondaryColor: '#FFDD00',
    aliases: ['union berlin'],
  },
  {
    id: 'augsburg',
    name: 'FC Augsburg',
    shortName: 'FCA',
    primaryColor: '#BA3733',
    secondaryColor: '#007336',
    aliases: ['augsburg', 'fc augsburg'],
  },
  {
    id: 'st-pauli',
    name: 'FC St. Pauli',
    shortName: 'STP',
    primaryColor: '#623A1C',
    secondaryColor: '#FFFFFF',
    aliases: ['st. pauli', 'st pauli'],
  },
  {
    id: 'heidenheim',
    name: 'FC Heidenheim',
    shortName: 'HDH',
    primaryColor: '#E30613',
    secondaryColor: '#004A99',
    aliases: ['heidenheim'],
  },
  {
    id: 'bochum',
    name: 'VfL Bochum',
    shortName: 'BOC',
    primaryColor: '#005CA9',
    secondaryColor: '#FFFFFF',
    aliases: ['bochum', 'vfl bochum'],
  },
  {
    id: 'holstein-kiel',
    name: 'Holstein Kiel',
    shortName: 'KSV',
    primaryColor: '#005CA9',
    secondaryColor: '#E30613',
    aliases: ['holstein kiel'],
  },

  // === SERIE A (18) ===
  {
    id: 'inter',
    name: 'Inter Milan',
    shortName: 'INT',
    primaryColor: '#010E80',
    secondaryColor: '#000000',
    aliases: ['inter milan', 'inter mediolan', 'interu', 'interem', 'nerazzurri'],
    caseSensitiveAliases: ['Inter'],
  },
  {
    id: 'milan',
    name: 'AC Milan',
    shortName: 'ACM',
    primaryColor: '#FB090B',
    secondaryColor: '#000000',
    aliases: ['ac milan', 'milanu', 'milanem', 'rossoneri'],
    caseSensitiveAliases: ['Milan'],
  },
  {
    id: 'juventus',
    name: 'Juventus',
    shortName: 'JUV',
    primaryColor: '#111111',
    secondaryColor: '#FFFFFF',
    aliases: ['juventus', 'juventusu', 'juve', 'bianconeri', 'stara dama'],
  },
  {
    id: 'napoli',
    name: 'SSC Napoli',
    shortName: 'NAP',
    primaryColor: '#007FFF',
    secondaryColor: '#FFFFFF',
    aliases: ['napoli', 'ssc napoli', 'neapol'],
  },
  {
    id: 'atalanta',
    name: 'Atalanta',
    shortName: 'ATA',
    primaryColor: '#1E71B8',
    secondaryColor: '#000000',
    aliases: ['atalanta', 'atalanty', 'bergamo'],
  },
  {
    id: 'roma',
    name: 'AS Roma',
    shortName: 'ROM',
    primaryColor: '#8E1F2F',
    secondaryColor: '#F0BC42',
    aliases: ['as roma', 'romy', 'romą', 'giallorossi'],
    caseSensitiveAliases: ['Roma'],
  },
  {
    id: 'lazio',
    name: 'SS Lazio',
    shortName: 'LAZ',
    primaryColor: '#87D8F7',
    secondaryColor: '#FFFFFF',
    aliases: ['lazio', 'ss lazio'],
  },
  {
    id: 'fiorentina',
    name: 'Fiorentina',
    shortName: 'FIO',
    primaryColor: '#482E92',
    secondaryColor: '#FFFFFF',
    aliases: ['fiorentina', 'fiorentiny'],
  },
  {
    id: 'bologna',
    name: 'Bologna FC',
    shortName: 'BOL',
    primaryColor: '#1A2F48',
    secondaryColor: '#A21C26',
    aliases: ['bologna', 'bologni', 'bolonia'],
  },
  {
    id: 'torino',
    name: 'Torino FC',
    shortName: 'TOR',
    primaryColor: '#8A1E03',
    secondaryColor: '#FFFFFF',
    aliases: ['torino'],
  },
  {
    id: 'udinese',
    name: 'Udinese',
    shortName: 'UDI',
    primaryColor: '#111111',
    secondaryColor: '#FFFFFF',
    aliases: ['udinese'],
  },
  {
    id: 'genoa',
    name: 'Genoa CFC',
    shortName: 'GEN',
    primaryColor: '#AD1919',
    secondaryColor: '#003263',
    aliases: ['genoa'],
  },
  {
    id: 'parma',
    name: 'Parma',
    shortName: 'PAR',
    primaryColor: '#FFDD00',
    secondaryColor: '#0047AB',
    aliases: ['parma', 'parmy'],
  },
  {
    id: 'como',
    name: 'Como 1907',
    shortName: 'COM',
    primaryColor: '#005CA9',
    secondaryColor: '#FFFFFF',
    aliases: ['como 1907'],
    caseSensitiveAliases: ['Como'],
  },
  {
    id: 'cagliari',
    name: 'Cagliari',
    shortName: 'CAG',
    primaryColor: '#A81E2B',
    secondaryColor: '#002350',
    aliases: ['cagliari'],
  },
  {
    id: 'lecce',
    name: 'US Lecce',
    shortName: 'LEC',
    primaryColor: '#E30613',
    secondaryColor: '#FFDD00',
    aliases: ['lecce'],
  },
  {
    id: 'verona',
    name: 'Hellas Verona',
    shortName: 'VER',
    primaryColor: '#005395',
    secondaryColor: '#FFD500',
    aliases: ['hellas verona', 'hellas werona', 'verona'],
  },
  {
    id: 'empoli',
    name: 'Empoli',
    shortName: 'EMP',
    primaryColor: '#00579C',
    secondaryColor: '#FFFFFF',
    aliases: ['empoli'],
  },

  // === LIGUE 1 (13) ===
  {
    id: 'psg',
    name: 'Paris Saint-Germain',
    shortName: 'PSG',
    primaryColor: '#004170',
    secondaryColor: '#DA291C',
    aliases: ['paris saint-germain', 'paris saint germain', 'psg', 'paryżanie'],
  },
  {
    id: 'marseille',
    name: 'Olympique Marseille',
    shortName: 'OM',
    primaryColor: '#2FAEE0',
    secondaryColor: '#FFFFFF',
    aliases: ['olympique marseille', 'marseille', 'marsylia', 'marsylii'],
  },
  {
    id: 'monaco',
    name: 'AS Monaco',
    shortName: 'ASM',
    primaryColor: '#E51B22',
    secondaryColor: '#FFFFFF',
    aliases: ['as monaco', 'monaco'],
  },
  {
    id: 'lyon',
    name: 'Olympique Lyon',
    shortName: 'OL',
    primaryColor: '#14387F',
    secondaryColor: '#DA291C',
    aliases: ['olympique lyon', 'olympique lyonnais', 'lyon', 'lyonu'],
  },
  {
    id: 'lille',
    name: 'LOSC Lille',
    shortName: 'LIL',
    primaryColor: '#E01E13',
    secondaryColor: '#1D2951',
    aliases: ['losc lille', 'lille'],
  },
  {
    id: 'nice',
    name: 'OGC Nice',
    shortName: 'OGC',
    primaryColor: '#CC0000',
    secondaryColor: '#000000',
    aliases: ['ogc nice', 'nicea', 'nicei'],
  },
  {
    id: 'lens',
    name: 'RC Lens',
    shortName: 'RCL',
    primaryColor: '#EC1C24',
    secondaryColor: '#FFF200',
    aliases: ['rc lens'],
    caseSensitiveAliases: ['Lens'],
  },
  {
    id: 'rennes',
    name: 'Stade Rennais',
    shortName: 'REN',
    primaryColor: '#E41B17',
    secondaryColor: '#000000',
    aliases: ['stade rennais', 'rennes'],
  },
  {
    id: 'brest',
    name: 'Stade Brestois',
    shortName: 'SB29',
    primaryColor: '#E30613',
    secondaryColor: '#FFFFFF',
    aliases: ['stade brestois'],
    caseSensitiveAliases: ['Brest'],
  },
  {
    id: 'strasbourg',
    name: 'RC Strasbourg',
    shortName: 'STR',
    primaryColor: '#009FE3',
    secondaryColor: '#FFFFFF',
    aliases: ['strasbourg', 'rc strasbourg'],
  },
  {
    id: 'toulouse',
    name: 'Toulouse FC',
    shortName: 'TFC',
    primaryColor: '#663399',
    secondaryColor: '#FFFFFF',
    aliases: ['toulouse', 'tuluza'],
  },
  {
    id: 'nantes',
    name: 'FC Nantes',
    shortName: 'FCN',
    primaryColor: '#FFDD00',
    secondaryColor: '#009639',
    aliases: ['fc nantes', 'nantes'],
  },
  {
    id: 'reims',
    name: 'Stade de Reims',
    shortName: 'SDR',
    primaryColor: '#D71920',
    secondaryColor: '#FFFFFF',
    aliases: ['stade de reims', 'reims'],
  },

  // === POLISH EKSTRAKLASA & 1. LIGA (18) ===
  {
    id: 'lech',
    name: 'Lech Poznań',
    shortName: 'LPO',
    primaryColor: '#00529B',
    secondaryColor: '#FFFFFF',
    aliases: ['lech poznań', 'lech poznan', 'lecha poznań', 'lecha poznan', 'lechowi', 'kolejorz', 'kolejorza'],
    caseSensitiveAliases: ['Lech', 'Lecha'],
  },
  {
    id: 'legia',
    name: 'Legia Warszawa',
    shortName: 'LEG',
    primaryColor: '#007A33',
    secondaryColor: '#FFFFFF',
    aliases: ['legia warszawa', 'legii warszawa', 'legią', 'legii', 'legię', 'legia', 'wojskowi'],
  },
  {
    id: 'rakow',
    name: 'Raków Częstochowa',
    shortName: 'RCZ',
    primaryColor: '#C8102E',
    secondaryColor: '#0033A0',
    aliases: ['raków częstochowa', 'rakow czestochowa', 'raków', 'rakow', 'rakowa', 'rakowowi', 'medaliki'],
  },
  {
    id: 'jagiellonia',
    name: 'Jagiellonia Białystok',
    shortName: 'JAG',
    primaryColor: '#FFCC00',
    secondaryColor: '#D40026',
    aliases: ['jagiellonia', 'jagiellonii', 'jagiellonię', 'jaga'],
  },
  {
    id: 'pogon',
    name: 'Pogoń Szczecin',
    shortName: 'POG',
    primaryColor: '#002D62',
    secondaryColor: '#9E1B32',
    aliases: ['pogoń szczecin', 'pogon szczecin', 'pogoń', 'pogoni', 'portowcy'],
  },
  {
    id: 'slask',
    name: 'Śląsk Wrocław',
    shortName: 'SLA',
    primaryColor: '#00843D',
    secondaryColor: '#FFFFFF',
    aliases: ['śląsk wrocław', 'slask wroclaw', 'śląsk', 'śląska', 'slask'],
  },
  {
    id: 'gornik',
    name: 'Górnik Zabrze',
    shortName: 'GOR',
    primaryColor: '#0047AB',
    secondaryColor: '#E30613',
    aliases: ['górnik zabrze', 'gornik zabrze', 'górnika zabrze', 'górnik'],
  },
  {
    id: 'cracovia',
    name: 'Cracovia',
    shortName: 'CRA',
    primaryColor: '#E30613',
    secondaryColor: '#FFFFFF',
    aliases: ['cracovia', 'cracovii', 'pasy'],
  },
  {
    id: 'wisla-krakow',
    name: 'Wisła Kraków',
    shortName: 'WIS',
    primaryColor: '#D40026',
    secondaryColor: '#0038A8',
    aliases: ['wisła kraków', 'wisla krakow', 'wisły kraków', 'biała gwiazda'],
  },
  {
    id: 'widzew',
    name: 'Widzew Łódź',
    shortName: 'WID',
    primaryColor: '#D40026',
    secondaryColor: '#FFFFFF',
    aliases: ['widzew łódź', 'widzew lodz', 'widzew', 'widzewa'],
  },
  {
    id: 'zaglebie',
    name: 'Zagłębie Lubin',
    shortName: 'ZAG',
    primaryColor: '#F37021',
    secondaryColor: '#FFFFFF',
    aliases: [
      'zagłębie lubin',
      'zaglebie lubin',
      'zagłębia lubin',
      'zaglebia lubin',
      'zagłębie',
      'zaglebie',
      'zagłębia',
      'zaglebia',
      'zagłębiu',
      'zaglebiu',
      'miedziowi',
    ],
  },
  {
    id: 'piast',
    name: 'Piast Gliwice',
    shortName: 'PIA',
    primaryColor: '#0055A4',
    secondaryColor: '#E30613',
    aliases: ['piast gliwice', 'piasta gliwice'],
  },
  {
    id: 'motor',
    name: 'Motor Lublin',
    shortName: 'MOT',
    primaryColor: '#FFCC00',
    secondaryColor: '#0047AB',
    aliases: ['motor lublin', 'motoru lublin'],
  },
  {
    id: 'korona',
    name: 'Korona Kielce',
    shortName: 'KOR',
    primaryColor: '#FFD200',
    secondaryColor: '#E30613',
    aliases: ['korona kielce', 'korony kielce'],
  },
  {
    id: 'radomiak',
    name: 'Radomiak Radom',
    shortName: 'RAD',
    primaryColor: '#007A33',
    secondaryColor: '#FFFFFF',
    aliases: ['radomiak', 'radomiaka'],
  },
  {
    id: 'lechia',
    name: 'Lechia Gdańsk',
    shortName: 'LGD',
    primaryColor: '#00843D',
    secondaryColor: '#FFFFFF',
    aliases: ['lechia gdańsk', 'lechia gdansk', 'lechii gdańsk'],
  },
  {
    id: 'gks-katowice',
    name: 'GKS Katowice',
    shortName: 'GKS',
    primaryColor: '#FFCC00',
    secondaryColor: '#111111',
    aliases: ['gks katowice', 'gieksa'],
  },
  {
    id: 'stal-mielec',
    name: 'Stal Mielec',
    shortName: 'STM',
    primaryColor: '#005CA9',
    secondaryColor: '#FFFFFF',
    aliases: ['stal mielec', 'stali mielec'],
  },

  // === OTHER TOP EUROPEAN & GLOBAL CLUBS (23) ===
  {
    id: 'ajax',
    name: 'AFC Ajax',
    shortName: 'AJX',
    primaryColor: '#D2122E',
    secondaryColor: '#FFFFFF',
    aliases: ['ajax', 'ajaxu', 'ajax amsterdam'],
  },
  {
    id: 'psv',
    name: 'PSV Eindhoven',
    shortName: 'PSV',
    primaryColor: '#ED1C24',
    secondaryColor: '#FFFFFF',
    aliases: ['psv eindhoven', 'psv'],
  },
  {
    id: 'feyenoord',
    name: 'Feyenoord',
    shortName: 'FEY',
    primaryColor: '#EE1C25',
    secondaryColor: '#000000',
    aliases: ['feyenoord', 'feyenoordu'],
  },
  {
    id: 'az-alkmaar',
    name: 'AZ Alkmaar',
    shortName: 'AZ',
    primaryColor: '#DB0029',
    secondaryColor: '#FFFFFF',
    aliases: ['az alkmaar', 'alkmaar'],
  },
  {
    id: 'benfica',
    name: 'SL Benfica',
    shortName: 'BEN',
    primaryColor: '#E30613',
    secondaryColor: '#FFFFFF',
    aliases: ['benfica', 'benfiki', 'sl benfica'],
  },
  {
    id: 'porto',
    name: 'FC Porto',
    shortName: 'POR',
    primaryColor: '#00428C',
    secondaryColor: '#FFFFFF',
    aliases: ['fc porto', 'smoki'],
    caseSensitiveAliases: ['Porto'],
  },
  {
    id: 'sporting',
    name: 'Sporting CP',
    shortName: 'SCP',
    primaryColor: '#008057',
    secondaryColor: '#FFFFFF',
    aliases: ['sporting cp', 'sporting lisbon', 'sporting lizbona', 'sportingu'],
  },
  {
    id: 'braga',
    name: 'SC Braga',
    shortName: 'BRA',
    primaryColor: '#D40026',
    secondaryColor: '#FFFFFF',
    aliases: ['sc braga', 'sporting braga'],
  },
  {
    id: 'celtic',
    name: 'Celtic',
    shortName: 'CEL',
    primaryColor: '#018749',
    secondaryColor: '#FFFFFF',
    aliases: ['celtic', 'celticu', 'celtic glasgow'],
  },
  {
    id: 'rangers',
    name: 'Rangers',
    shortName: 'RAN',
    primaryColor: '#1B458F',
    secondaryColor: '#E30613',
    aliases: ['rangers', 'rangers fc', 'glasgow rangers'],
  },
  {
    id: 'galatasaray',
    name: 'Galatasaray',
    shortName: 'GAL',
    primaryColor: '#A90432',
    secondaryColor: '#FDB912',
    aliases: ['galatasaray', 'galaty'],
  },
  {
    id: 'fenerbahce',
    name: 'Fenerbahçe',
    shortName: 'FEN',
    primaryColor: '#FFED00',
    secondaryColor: '#002D72',
    aliases: ['fenerbahce', 'fenerbahçe'],
  },
  {
    id: 'besiktas',
    name: 'Beşiktaş',
    shortName: 'BES',
    primaryColor: '#111111',
    secondaryColor: '#FFFFFF',
    aliases: ['besiktas', 'beşiktaş'],
  },
  {
    id: 'club-brugge',
    name: 'Club Brugge',
    shortName: 'BRU',
    primaryColor: '#0072CE',
    secondaryColor: '#000000',
    aliases: ['club brugge', 'brugia'],
  },
  {
    id: 'anderlecht',
    name: 'RSC Anderlecht',
    shortName: 'AND',
    primaryColor: '#5B2C82',
    secondaryColor: '#FFFFFF',
    aliases: ['anderlecht', 'anderlechtu'],
  },
  {
    id: 'salzburg',
    name: 'Red Bull Salzburg',
    shortName: 'RBS',
    primaryColor: '#DD0741',
    secondaryColor: '#FFFFFF',
    aliases: ['red bull salzburg', 'rb salzburg', 'salzburg'],
  },
  {
    id: 'shakhtar',
    name: 'Shakhtar Donetsk',
    shortName: 'SHK',
    primaryColor: '#F37021',
    secondaryColor: '#000000',
    aliases: ['shakhtar', 'szachtar'],
  },
  {
    id: 'dinamo-zagreb',
    name: 'Dinamo Zagreb',
    shortName: 'DIN',
    primaryColor: '#0047AB',
    secondaryColor: '#FFFFFF',
    aliases: ['dinamo zagreb', 'dinamo zagrzeb'],
  },
  {
    id: 'slavia-prague',
    name: 'Slavia Prague',
    shortName: 'SLA',
    primaryColor: '#E30613',
    secondaryColor: '#FFFFFF',
    aliases: ['slavia prague', 'slavia praga'],
  },
  {
    id: 'sparta-prague',
    name: 'Sparta Prague',
    shortName: 'SPA',
    primaryColor: '#9E1B32',
    secondaryColor: '#FFFFFF',
    aliases: ['sparta prague', 'sparta praga'],
  },
  {
    id: 'olympiacos',
    name: 'Olympiacos',
    shortName: 'OLY',
    primaryColor: '#E30613',
    secondaryColor: '#FFFFFF',
    aliases: ['olympiacos', 'olympiakos'],
  },
  {
    id: 'al-hilal',
    name: 'Al-Hilal',
    shortName: 'HIL',
    primaryColor: '#0047AB',
    secondaryColor: '#FFFFFF',
    aliases: ['al-hilal', 'al hilal'],
  },
  {
    id: 'al-nassr',
    name: 'Al-Nassr',
    shortName: 'NAS',
    primaryColor: '#FFDD00',
    secondaryColor: '#003399',
    aliases: ['al-nassr', 'al nassr'],
  },
  {
    id: 'inter-miami',
    name: 'Inter Miami',
    shortName: 'MIA',
    primaryColor: '#F7B5CD',
    secondaryColor: '#231F20',
    aliases: ['inter miami'],
  },
];

const CLUB_INDEX_BY_ID: Record<string, ClubDictionaryEntry> =
  Object.fromEntries(TOP_120_CLUBS.map((c) => [c.id, c]));

// === BILINGUAL TRANSFER DETECTION PATTERNS ===
const TRANSFER_KEYWORD_PATTERNS: RegExp[] = [
  /\btransfer(?:s|y|owy|owe|owego|ów|em|ze)?\b/i,
  /\boficjalnie\b/i,
  /\bwypo[żz]yczeni[aeyu]?\b/i,
  /\bwypo[żz]ycz(?:ony|y[ćc]|a)\b/i,
  /\bkontrakt(?:u|em|y|ów)?\b/i,
  /\bklauzul[aąey]\b/i,
  /here\s+we\s+go/i,
  /\bromano\b/i,
  /\bornstein\b/i,
  /\bplettenberg\b/i,
  /\bsign(?:s|ed|ing|ings)?\b/i,
  /\bbid(?:s|ding)?\b/i,
  /\bloan(?:s|ed|ing)?\b/i,
  /\bdeal(?:s)?\b/i,
  /\bcontract(?:s|ed)?\b/i,
  /release\s+clause/i,
  /free\s+agent/i,
  /wolny\s+transfer/i,
  /done\s+deal/i,
  /nowym\s+pi[łl]karzem/i,
  /nowy\s+klub/i,
  /podpisa[łl]\s+(?:kontrakt|umow)/i,
  /przed[łl]u[żz]y[łl]\s+(?:kontrakt|umow)/i,
  /testy\s+medyczne/i,
  /negocjacj/i,
  /w[łl]odarczyk/i,
];

// === SOURCE-TIER & JOURNALIST RELIABILITY RULES ===
interface JournalistRule {
  label: string;
  tierScore: number; // 9 for Ornstein, 8 for Romano/Plettenberg/Włodarczyk/Tier-1 insiders
  patterns: RegExp[];
}

const JOURNALIST_RULES: JournalistRule[] = [
  {
    label: 'David Ornstein',
    tierScore: 9,
    patterns: [/david\s+ornstein/i, /\bornstein\b/i, /@david_ornstein/i],
  },
  {
    label: 'Fabrizio Romano',
    tierScore: 8,
    patterns: [/fabrizio\s+romano/i, /\bromano\b/i, /@fabrizioromano/i],
  },
  {
    label: 'Florian Plettenberg',
    tierScore: 8,
    patterns: [/florian\s+plettenberg/i, /\bplettenberg\b/i, /@plettigoal/i],
  },
  {
    label: 'Tomasz Włodarczyk',
    tierScore: 8,
    patterns: [/tomasz\s+w[łl]odarczyk/i, /\bw[łl]odarczyk\b/i, /@wlodar85/i],
  },
  {
    label: 'Matteo Moretto',
    tierScore: 8,
    patterns: [/matteo\s+moretto/i, /\bmoretto\b/i, /@mattemoretto/i],
  },
  {
    label: 'Gianluca Di Marzio',
    tierScore: 8,
    patterns: [/di\s+marzio/i, /@dimarzio/i],
  },
  {
    label: 'Ben Jacobs',
    tierScore: 7,
    patterns: [/ben\s+jacobs/i, /@jacobsben/i],
  },
  {
    label: 'Paul Joyce',
    tierScore: 8,
    patterns: [/paul\s+joyce/i],
  },
  {
    label: 'Sami Mokbel',
    tierScore: 8,
    patterns: [/sami\s+mokbel/i],
  },
  {
    label: 'Simon Stone',
    tierScore: 8,
    patterns: [/simon\s+stone/i],
  },
  {
    label: 'Piotr Koźmiński',
    tierScore: 7,
    patterns: [/piotr\s+ko[źz]mi[ńn]ski/i, /\bko[źz]mi[ńn]ski\b/i],
  },
  {
    label: 'Santi Aouna',
    tierScore: 7,
    patterns: [/santi\s+aouna/i],
  },
];

const OFFICIAL_CONFIRMED_PATTERNS: RegExp[] = [
  /\boficjalnie\b/i,
  /\bofficial\s*:/i,
  /\bofficially\b/i,
  /\bofficial\s+(?:statement|announcement|confirmation|deal)\b/i,
  /here\s+we\s+go/i,
  /done\s+deal/i,
  /\bcompletes?\s+(?:move|transfer|signing|switch)\b/i,
  /\bsigns?\s+(?:for|with|new\s+contract|until|five-year|four-year|long-term)\b/i,
  /\bsigned\s+(?:for|with|new\s+contract|until)\b/i,
  /\bagrees?\s+(?:deal|terms|move|transfer)\b/i,
  /podpisa[łl]\s+(?:kontrakt|umow)/i,
  /nowym\s+pi[łl]karzem/i,
  /przed[łl]u[żz]y[łl]\s+(?:kontrakt|umow)/i,
  /zosta[łl]\s+nowym\s+(?:pi[łl]karzem|zawodnikiem|trenerem)/i,
  /oficjalny\s+komunikat/i,
];

const BBC_CONFIRMATION_SIGNALS =
  /\b(confirm|confirmed|sign|signs|signed|complete|completes|completed|join|joins|joined|agree|agrees|agreed|announce|announced)\b/i;

const TIER1_PORTAL_PATTERNS: { label: string; score: number; re: RegExp }[] = [
  { label: 'The Athletic', score: 8, re: /the\s+athletic/i },
  { label: 'BBC Sport', score: 8, re: /\bbbc\s+sport\b|\bbbc\b/i },
  { label: 'Sky Sports', score: 8, re: /sky\s+sports/i },
  { label: 'Kicker', score: 8, re: /\bkicker\b/i },
  { label: 'Meczyki.pl', score: 8, re: /meczyki(?:\.pl)?/i },
  { label: 'The Guardian', score: 7, re: /the\s+guardian/i },
  { label: "L'Équipe", score: 7, re: /l['’]equipe|l['’]équipe/i },
];

const RUMOR_MILL_PATTERNS: RegExp[] = [
  /\bgossip\b/i,
  /\brumou?r(?:s)?\b/i,
  /\bplotk[ai]\b/i,
  /\bspekulacj/i,
  /przegl[ąa]d\s+prasy/i,
  /the\s+sun|daily\s+mail|daily\s+mirror|daily\s+express|fichajes|caughtoffside|teamtalk|tuttosport|calciomercato|mundo\s+deportivo/i,
];

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function findAliasPosition(
  text: string,
  alias: string,
  caseSensitive = false
): number {
  const flags = caseSensitive ? 'u' : 'iu';
  const re = new RegExp(
    `(?:^|[^\\p{L}\\p{N}])(${escapeRegExp(alias)})(?=$|[^\\p{L}\\p{N}])`,
    flags
  );
  const match = re.exec(text);
  if (!match || typeof match.index !== 'number') return -1;
  return match.index;
}

/**
 * Strict deterministic transfer story detector:
 * - Hard-rejects matchday/liveblog/fixture junk (including `v` / `vs` patterns)
 * - Hard-requires transfer-dedicated source (`transfery.info`) OR real PL/EN transfer keyword
 */
export function isTransferStoryText(
  title: string,
  description = '',
  sourceName = '',
  sourceUrl = ''
): boolean {
  return isGenuineTransferCandidate({
    title,
    description,
    sourceName,
    sourceUrl,
  });
}

/**
 * Extracts mentioned clubs from the built-in 124-club European & Polish dictionary,
 * sorted by earliest appearance in the headline/text.
 */
export function extractMentionedClubs(
  text: string,
  maxClubs = 4
): TransferClubTag[] {
  if (!text) return [];
  const matches: Array<{ club: TransferClubTag; pos: number }> = [];

  for (const club of TOP_120_CLUBS) {
    let bestPos = Number.POSITIVE_INFINITY;

    for (const alias of club.aliases) {
      const idx = findAliasPosition(text, alias, false);
      if (idx >= 0 && idx < bestPos) {
        bestPos = idx;
      }
    }

    if (club.caseSensitiveAliases) {
      for (const alias of club.caseSensitiveAliases) {
        const idx = findAliasPosition(text, alias, true);
        if (idx >= 0 && idx < bestPos) {
          bestPos = idx;
        }
      }
    }

    if (Number.isFinite(bestPos)) {
      matches.push({
        pos: bestPos,
        club: {
          id: club.id,
          name: club.name,
          shortName: club.shortName,
          primaryColor: club.primaryColor,
          secondaryColor: club.secondaryColor,
        },
      });
    }
  }

  matches.sort((a, b) => a.pos - b.pos);
  return matches.slice(0, maxClubs).map((m) => m.club);
}

export interface TransferReliabilityResult {
  score: number; // 1-10
  tier: TransferReliabilityTier; // 'confirmed' (9-10) | 'reliable' (7-8) | 'rumor' (4-6)
  status: 'confirmed' | 'rumor';
  matchedJournalists: string[];
  isJournalistRadar: boolean;
  reason: LocalizedText;
}

/**
 * Transparent, objective rule-based Reliability Score (1-10):
 * - 9-10/10 (POTWIERDZONE / HERE WE GO): official club announcements, "oficjalnie",
 *   "official", "done deal", "here we go", BBC Sport confirmed, David Ornstein.
 * - 7-8/10 (WIARYGODNE): Fabrizio Romano, Florian Plettenberg, Sky Sports, The Athletic,
 *   Kicker, Tomasz Włodarczyk / Meczyki.
 * - 4-6/10 (PLOTKA): general portals, tabloid/rumor roundups.
 */
export function scoreTransferReliability(input: {
  title: string;
  description?: string;
  sourceName: string;
}): TransferReliabilityResult {
  const text = `${input.title} ${(input.description ?? '').slice(0, 480)}`;
  const sourceName = (input.sourceName || '').trim();

  const matchedJournalists: string[] = [];
  let maxJournalistScore = 0;

  for (const rule of JOURNALIST_RULES) {
    if (rule.patterns.some((re) => re.test(text))) {
      matchedJournalists.push(rule.label);
      if (rule.tierScore > maxJournalistScore) {
        maxJournalistScore = rule.tierScore;
      }
    }
  }

  const hasHereWeGo = /here\s+we\s+go/i.test(text);
  const hasOfficialKeyword = OFFICIAL_CONFIRMED_PATTERNS.some((re) =>
    re.test(text)
  );
  const isBbcSource = /bbc\s+sport/i.test(sourceName);
  const isBbcConfirmed = isBbcSource && BBC_CONFIRMATION_SIGNALS.test(text);
  const hasOrnstein = matchedJournalists.includes('David Ornstein');
  const isRumorMill = RUMOR_MILL_PATTERNS.some((re) => re.test(text));

  let matchedPortal: { label: string; score: number } | null = null;
  for (const portal of TIER1_PORTAL_PATTERNS) {
    if (portal.re.test(sourceName) || portal.re.test(text)) {
      if (!matchedPortal || portal.score > matchedPortal.score) {
        matchedPortal = { label: portal.label, score: portal.score };
      }
    }
  }

  // Journalist Radar flag: explicit top journalist cited OR direct Meczyki/Sky insider desk with Tier-1 journalist
  const isJournalistRadar = matchedJournalists.length > 0;

  // === TIER 1: 9-10/10 (POTWIERDZONE / HERE WE GO) ===
  if (hasOfficialKeyword || isBbcConfirmed || hasOrnstein) {
    const isTen =
      hasHereWeGo ||
      /\boficjalnie\b|\bofficial\s*:|\bdone\s+deal\b/i.test(text) ||
      (isBbcConfirmed && hasOfficialKeyword) ||
      (hasOrnstein && hasOfficialKeyword);

    const score = isTen ? 10 : 9;
    const tagPl = hasHereWeGo
      ? 'Potwierdzenie „Here We Go”'
      : hasOrnstein
        ? 'Zweryfikowane przez Davida Ornsteina'
        : isBbcConfirmed
          ? 'Potwierdzone przez BBC Sport'
          : 'Oficjalny komunikat / sfinalizowany ruch';
    const tagEn = hasHereWeGo
      ? '"Here We Go" confirmation'
      : hasOrnstein
        ? 'Verified by David Ornstein'
        : isBbcConfirmed
          ? 'Confirmed by BBC Sport'
          : 'Official announcement / deal completed';

    return {
      score,
      tier: 'confirmed',
      status: 'confirmed',
      matchedJournalists,
      isJournalistRadar,
      reason: { pl: tagPl, en: tagEn },
    };
  }

  // === TIER 2: 7-8/10 (WIARYGODNE) ===
  // Unless a BBC/Guardian/Sky item is explicitly a daily gossip/rumor roundup column
  if (maxJournalistScore >= 7 && !isRumorMill) {
    const score = Math.min(8, maxJournalistScore);
    const jList = matchedJournalists.slice(0, 2).join(', ');
    return {
      score,
      tier: 'reliable',
      status: 'rumor',
      matchedJournalists,
      isJournalistRadar: true,
      reason: {
        pl: `Radar Dziennikarzy: ${jList}`,
        en: `Journalist Radar: ${jList}`,
      },
    };
  }

  if (matchedPortal && !isRumorMill) {
    const score = matchedPortal.score; // 7 or 8
    return {
      score,
      tier: 'reliable',
      status: 'rumor',
      matchedJournalists,
      isJournalistRadar,
      reason: {
        pl: `Zweryfikowane źródło: ${matchedPortal.label}`,
        en: `Verified outlet: ${matchedPortal.label}`,
      },
    };
  }

  // === TIER 3: 4-6/10 (PLOTKA) ===
  const hasConcreteDetails =
    /[€£$]\s?\d+|\d+\s?(?:mln|million)|klauzul|release\s+clause|wypo[żz]ycz|loan/i.test(
      text
    );
  const score = isRumorMill ? 4 : hasConcreteDetails ? 6 : 5;

  return {
    score,
    tier: 'rumor',
    status: 'rumor',
    matchedJournalists,
    isJournalistRadar,
    reason: {
      pl: isRumorMill
        ? `Przegląd plotek / spekulacje medialne (${sourceName || 'Media'})`
        : `Doniesienia transferowe (${sourceName || 'Portal'})`,
      en: isRumorMill
        ? `Rumor roundup / media speculation (${sourceName || 'Press'})`
        : `Transfer market report (${sourceName || 'Portal'})`,
    },
  };
}

export function extractTransferFee(text: string): LocalizedText {
  const moneyMatch = text.match(
    /([€£$]\s?\d+(?:[.,]\d+)?\s?(?:m|mln|k|bn)?|\d+(?:[.,]\d+)?\s?(?:mln|milion(?:ów|y)?|million)\s?(?:euro|eur|funt(?:ów)?|gbp|€|£))/i
  );
  if (moneyMatch) {
    const cleaned = moneyMatch[0].replace(/\s+/g, ' ').trim();
    return { pl: cleaned, en: cleaned };
  }
  const lower = text.toLowerCase();
  if (
    lower.includes('loan') ||
    lower.includes('wypożycz') ||
    lower.includes('wypozycz')
  ) {
    return { pl: 'Wypożyczenie', en: 'Loan deal' };
  }
  if (
    lower.includes('free agent') ||
    lower.includes('free transfer') ||
    lower.includes('wolny transfer') ||
    lower.includes('bez odstępnego')
  ) {
    return { pl: 'Wolny transfer', en: 'Free transfer' };
  }
  return { pl: 'Negocjacje', en: 'In talks' };
}

function makeStableTransferId(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return `tr-${Math.abs(hash).toString(36)}`;
}

export interface RawTransferCandidate {
  title: string;
  link: string;
  pubDate: string;
  description: string;
  fullBody?: string;
  imageUrl?: string;
  sourceName: string;
  sourceLang: Language;
}

/**
 * Converts a single verified football RSS item into a rich, structured
 * `TransferRumor` using 100% deterministic rule-based extraction (ZERO Gemini tokens).
 */
export function parseRawRssItemToTransfer(
  item: RawTransferCandidate,
  isSpotlight = false
): TransferRumor {
  const cleanTitle = stripFeedFooterJunk(cleanRawText(item.title));
  const cleanDesc = stripFeedFooterJunk(cleanRawText(item.description));
  const cleanFullBody = stripFeedFooterJunk(cleanRawText(item.fullBody ?? ''));
  const richBody =
    cleanFullBody && cleanFullBody.length >= cleanDesc.length
      ? cleanFullBody
      : cleanDesc;
  const detectedLang: Language = isNativePolishText(
    `${cleanTitle} ${richBody.slice(0, 220)}`,
    item.link,
    item.sourceName
  )
    ? 'pl'
    : item.sourceLang;
  const fullText = `${cleanTitle} ${richBody}`;
  // STRICT TITLE-ONLY CLUB EXTRACTION: NEVER guess or extract clubs from body text!
  // If no known club appears explicitly in the headline, mentionedClubs stays [] (club = null).
  const mentionedClubs = extractMentionedClubs(cleanTitle, 4);

  const reliabilityEval = scoreTransferReliability({
    title: cleanTitle,
    description: richBody,
    sourceName: item.sourceName,
  });

  const fee = extractTransferFee(fullText);
  const parsedTs = Date.parse(item.pubDate);
  const isoDate = Number.isFinite(parsedTs)
    ? new Date(parsedTs).toISOString()
    : new Date().toISOString();
  const relTime = formatRelativeTime(isoDate);

  const fromClubTag = mentionedClubs[0];
  const toClubTag = mentionedClubs[1];

  const displayHeadline =
    cleanTitle.length > 108
      ? `${cleanTitle.slice(0, 106).trim()}…`
      : cleanTitle;
  const noteSnippet =
    richBody.length > 260
      ? `${richBody.slice(0, 257).trim()}…`
      : richBody || cleanTitle;

  const detectedPlayerName =
    extractPlayerNameFromTransfer({
      headline: { pl: displayHeadline, en: displayHeadline },
      playerName: displayHeadline,
      mentionedClubs,
    }) ?? undefined;

  const normalizedImageUrl =
    item.imageUrl && /^https?:\/\//i.test(item.imageUrl.trim())
      ? item.imageUrl.trim()
      : undefined;

  const keywords = Array.from(
    new Set([
      ...mentionedClubs.map((c) => c.name),
      ...(detectedPlayerName ? [detectedPlayerName] : []),
      ...reliabilityEval.matchedJournalists,
      item.sourceName,
    ])
  ).slice(0, 6);

  return {
    id: makeStableTransferId(item.link || cleanTitle),
    playerName: displayHeadline,
    headline: {
      pl: displayHeadline,
      en: displayHeadline,
    },
    titlePl: detectedLang === 'pl' ? displayHeadline : undefined,
    position:
      reliabilityEval.tier === 'confirmed'
        ? 'HERE WE GO'
        : reliabilityEval.tier === 'reliable'
          ? 'TIER 1–2'
          : 'RUMOR',
    status: reliabilityEval.status,
    reliabilityTier: reliabilityEval.tier,
    fromClubId: fromClubTag?.id ?? '',
    toClubId: toClubTag?.id ?? '',
    fromClub: fromClubTag?.name,
    toClub: toClubTag?.name,
    mentionedClubs,
    matchedJournalists: reliabilityEval.matchedJournalists,
    isJournalistRadar: reliabilityEval.isJournalistRadar,
    reliabilityReason: reliabilityEval.reason,
    fee,
    reliability: reliabilityEval.score,
    sourceNote: {
      pl: noteSnippet,
      en: noteSnippet,
    },
    summaryPl: detectedLang === 'pl' ? noteSnippet : undefined,
    sourceName: item.sourceName,
    sourceUrl: item.link,
    imageUrl: normalizedImageUrl,
    detectedPlayerName,
    sourceTier:
      reliabilityEval.score >= 9 ? 1 : reliabilityEval.score >= 7 ? 2 : 3,
    updatedAgo: relTime,
    updatedAt: isoDate,
    isSpotlight,
    keywords,
    originalLang: detectedLang,
    translatedLangs: detectedLang === 'pl' ? { pl: true } : { en: true },
  };
}

export function getClubFromDictionary(id: string): ClubDictionaryEntry | undefined {
  return CLUB_INDEX_BY_ID[id];
}

export function getTransferReliabilityTier(
  item: Pick<TransferRumor, 'reliability' | 'reliabilityTier' | 'status'>
): TransferReliabilityTier {
  if (item.reliabilityTier) return item.reliabilityTier;
  if (item.reliability >= 9 || item.status === 'confirmed') return 'confirmed';
  if (item.reliability >= 7) return 'reliable';
  return 'rumor';
}
