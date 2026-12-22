import type { Club, Language, LocalizedText, TikTokScriptParts } from '../types/portal.ts';

export function normalizeTextKey(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/gi, 'l')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const CLUB_ALIASES: Record<string, string> = {
  // Bundesliga
  bayern: 'bayern',
  'bayern munich': 'bayern',
  'fc bayern': 'bayern',
  'fc bayern munich': 'bayern',
  'bayern monachium': 'bayern',
  'fc bayern monachium': 'bayern',
  'fc bayern munchen': 'bayern',
  dortmund: 'dortmund',
  'borussia dortmund': 'dortmund',
  bvb: 'dortmund',
  leverkusen: 'leverkusen',
  'bayer leverkusen': 'leverkusen',
  'rb leipzig': 'rb-leipzig',
  'rb lipsk': 'rb-leipzig',
  leipzig: 'rb-leipzig',
  'eintracht frankfurt': 'eintracht-frankfurt',
  frankfurt: 'eintracht-frankfurt',
  stuttgart: 'stuttgart',
  'vfb stuttgart': 'stuttgart',
  wolfsburg: 'wolfsburg',
  'vfl wolfsburg': 'wolfsburg',
  freiburg: 'freiburg',
  'sc freiburg': 'freiburg',
  'werder bremen': 'werder-bremen',
  'werder brema': 'werder-bremen',
  werder: 'werder-bremen',
  gladbach: 'gladbach',
  'borussia monchengladbach': 'gladbach',
  'borussia m gladbach': 'gladbach',
  // Premier League
  arsenal: 'arsenal',
  'arsenal fc': 'arsenal',
  'man city': 'man-city',
  'manchester city': 'man-city',
  'manchester city fc': 'man-city',
  liverpool: 'liverpool',
  'liverpool fc': 'liverpool',
  chelsea: 'chelsea',
  'chelsea fc': 'chelsea',
  'man utd': 'man-utd',
  'man united': 'man-utd',
  'manchester united': 'man-utd',
  tottenham: 'tottenham',
  'tottenham hotspur': 'tottenham',
  spurs: 'tottenham',
  newcastle: 'newcastle',
  'newcastle united': 'newcastle',
  'aston villa': 'aston-villa',
  brighton: 'brighton',
  'west ham': 'west-ham',
  'west ham united': 'west-ham',
  'crystal palace': 'crystal-palace',
  fulham: 'fulham',
  everton: 'everton',
  'nottingham forest': 'nottingham-forest',
  // La Liga
  'real madrid': 'real-madrid',
  'real madryt': 'real-madrid',
  'real madrid cf': 'real-madrid',
  barcelona: 'barcelona',
  'fc barcelona': 'barcelona',
  barca: 'barcelona',
  atletico: 'atletico',
  'atletico madrid': 'atletico',
  'atletico madryt': 'atletico',
  'athletic bilbao': 'athletic-club',
  'athletic club': 'athletic-club',
  'real sociedad': 'real-sociedad',
  villarreal: 'villarreal',
  'real betis': 'real-betis',
  betis: 'real-betis',
  sevilla: 'sevilla',
  valencia: 'valencia',
  girona: 'girona',
  // Serie A
  inter: 'inter',
  'inter milan': 'inter',
  'inter mediolan': 'inter',
  'fc internazionale': 'inter',
  'ac milan': 'ac-milan',
  milan: 'ac-milan',
  juventus: 'juventus',
  'juventus fc': 'juventus',
  juve: 'juventus',
  napoli: 'napoli',
  'ssc napoli': 'napoli',
  roma: 'roma',
  'as roma': 'roma',
  lazio: 'lazio',
  'ss lazio': 'lazio',
  atalanta: 'atalanta',
  fiorentina: 'fiorentina',
  bologna: 'bologna',
  torino: 'torino',
  // Ligue 1 & Europe
  psg: 'psg',
  'paris saint germain': 'psg',
  'paris sg': 'psg',
  marseille: 'marseille',
  'olympique marseille': 'marseille',
  'olympique marsylia': 'marseille',
  monaco: 'monaco',
  'as monaco': 'monaco',
  lyon: 'lyon',
  'olympique lyon': 'lyon',
  lille: 'lille',
  'losc lille': 'lille',
  ajax: 'ajax',
  'ajax amsterdam': 'ajax',
  psv: 'psv',
  'psv eindhoven': 'psv',
  feyenoord: 'feyenoord',
  benfica: 'benfica',
  'sl benfica': 'benfica',
  porto: 'porto',
  'fc porto': 'porto',
  sporting: 'sporting',
  celtic: 'celtic',
  'celtic fc': 'celtic',
  // Ekstraklasa (18 teams)
  lech: 'lech',
  'lech poznan': 'lech',
  legia: 'legia',
  'legia warszawa': 'legia',
  'legia warsaw': 'legia',
  rakow: 'rakow',
  'rakow czestochowa': 'rakow',
  jagiellonia: 'jagiellonia',
  'jagiellonia bialystok': 'jagiellonia',
  pogon: 'pogon',
  'pogon szczecin': 'pogon',
  gornik: 'gornik',
  'gornik zabrze': 'gornik',
  cracovia: 'cracovia',
  widzew: 'widzew',
  'widzew lodz': 'widzew',
  zaglebie: 'zaglebie',
  'zaglebie lubin': 'zaglebie',
  piast: 'piast',
  'piast gliwice': 'piast',
  korona: 'korona',
  'korona kielce': 'korona',
  slask: 'slask',
  'slask wroclaw': 'slask',
  'motor lublin': 'motor',
  'gks katowice': 'gks-katowice',
  radomiak: 'radomiak',
  'radomiak radom': 'radomiak',
  lechia: 'lechia',
  'lechia gdansk': 'lechia',
  'stal mielec': 'stal-mielec',
  puszcza: 'puszcza',
  'puszcza niepolomice': 'puszcza',
  // National Teams
  poland: 'poland',
  polska: 'poland',
  'reprezentacja polski': 'poland',
  'bialo czerwoni': 'poland',
  spain: 'spain',
  hiszpania: 'spain',
  france: 'france',
  francja: 'france',
  england: 'england',
  anglia: 'england',
  germany: 'germany',
  niemcy: 'germany',
  italy: 'italy',
  wlochy: 'italy',
  portugal: 'portugal',
  portugalia: 'portugal',
  argentina: 'argentina',
  argentyna: 'argentina',
  brazil: 'brazil',
  brazylia: 'brazil',
  netherlands: 'netherlands',
  holandia: 'netherlands',
};

export function resolveClubId(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const key = normalizeTextKey(raw);
  if (!key) return undefined;
  if (CLUB_ALIASES[key]) return CLUB_ALIASES[key];
  for (const [alias, id] of Object.entries(CLUB_ALIASES)) {
    if (alias.length >= 4 && (key.includes(alias) || alias.includes(key))) {
      return id;
    }
  }
  return undefined;
}

export function isFreeAgentClub(raw?: string | null): boolean {
  if (!raw) return false;
  const key = normalizeTextKey(raw);
  return (
    key === 'free agent' ||
    key === 'wolny zawodnik' ||
    key === 'bez klubu' ||
    key === 'unattached' ||
    key === 'free'
  );
}

export function formatClubLabel(raw: string, lang: Language): string {
  if (isFreeAgentClub(raw)) {
    return lang === 'pl' ? 'Wolny zawodnik' : 'Free Agent';
  }
  return raw;
}

function buildMonogram(name: string): string {
  const words = name
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'FC';
  if (words.length === 1) return words[0].slice(0, 3).toUpperCase();
  return words
    .slice(0, 3)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
}

const DYNAMIC_CREST_PALETTE: Array<[string, string]> = [
  ['#0A84FF', '#0046A8'],
  ['#FF375F', '#B91C1C'],
  ['#30D158', '#15803D'],
  ['#6366F1', '#312E81'],
  ['#FFB340', '#B45309'],
  ['#0284C7', '#1E3A8A'],
];

function pickClubColors(seed: string): [string, string] {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return DYNAMIC_CREST_PALETTE[hash % DYNAMIC_CREST_PALETTE.length];
}

export function resolveClubDisplay(
  clubId: string,
  clubName: string | undefined,
  clubsById: Record<string, Club>,
  lang: Language
): Club {
  const matched =
    clubsById[clubId] ??
    (clubName ? clubsById[resolveClubId(clubName) ?? ''] : undefined) ??
    clubsById[resolveClubId(clubId) ?? ''];
  if (matched) return matched;

  const rawLabel = (clubName || clubId || 'Club').trim();
  const freeAgent = isFreeAgentClub(rawLabel);
  const displayName = formatClubLabel(rawLabel, lang);
  const [primaryColor, secondaryColor] = freeAgent
    ? ['#334155', '#0F172A']
    : pickClubColors(displayName);

  return {
    id: `ext-${normalizeTextKey(displayName).replace(/\s+/g, '-') || 'club'}`,
    name: displayName,
    shortName: freeAgent ? (lang === 'pl' ? 'WZ' : 'FA') : buildMonogram(displayName),
    leagueId: 'premier-league',
    country: { pl: 'Europa', en: 'Europe' },
    primaryColor,
    secondaryColor,
    stadium: '',
  };
}

export function formatRelativeTime(isoTimestamp: string, now: Date = new Date()): LocalizedText {
  const ts = Date.parse(isoTimestamp);
  if (!Number.isFinite(ts)) {
    return { pl: 'Przed chwilą', en: 'Just now' };
  }
  const diffMs = Math.max(0, now.getTime() - ts);
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 1) {
    return { pl: 'Przed chwilą', en: 'Just now' };
  }
  if (diffMin < 60) {
    return { pl: `${diffMin} min temu`, en: `${diffMin}m ago` };
  }
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) {
    return { pl: `${diffHours} godz. temu`, en: `${diffHours}h ago` };
  }
  const diffDays = Math.floor(diffHours / 24);
  return {
    pl: diffDays === 1 ? '1 dzień temu' : `${diffDays} dni temu`,
    en: `${diffDays}d ago`,
  };
}

export function parseTikTokScriptParts(rawScript: string): TikTokScriptParts {
  const normalized = rawScript.trim();
  const hookMatch = normalized.match(
    /\[HOOK[^\]]*\]\s*([\s\S]*?)(?=\[CORE|\[ENGAGEMENT|\[CTA|$)/i
  );
  const coreMatch = normalized.match(
    /\[CORE[^\]]*\]\s*([\s\S]*?)(?=\[ENGAGEMENT|\[CTA|$)/i
  );
  const ctaMatch = normalized.match(/\[(?:ENGAGEMENT\s*CTA|CTA)[^\]]*\]\s*([\s\S]*)$/i);

  if (hookMatch || coreMatch || ctaMatch) {
    return {
      hook: (hookMatch?.[1] ?? '').trim(),
      core: (coreMatch?.[1] ?? '').trim(),
      cta: (ctaMatch?.[1] ?? '').trim(),
    };
  }

  const lines = normalized
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length >= 3) {
    return {
      hook: lines[0],
      core: lines.slice(1, -1).join(' '),
      cta: lines[lines.length - 1],
    };
  }

  return {
    hook: lines[0] ?? normalized,
    core: lines[1] ?? '',
    cta: lines[2] ?? '',
  };
}
