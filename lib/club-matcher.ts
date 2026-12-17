export const FREE_AGENT_CANONICAL = 'Wolny zawodnik / Free Agent';

export interface ClubCatalogEntry {
  id: string;
  canonicalName: string;
  aliases: string[];
}

export const CLUB_CATALOG: ClubCatalogEntry[] = [
  {
    id: 'bayern',
    canonicalName: 'FC Bayern Munich',
    aliases: ['bayern', 'bayern munich', 'fc bayern', 'fc bayern munchen', 'bayern monachium', 'fc bayern monachium'],
  },
  {
    id: 'real-madrid',
    canonicalName: 'Real Madrid',
    aliases: ['real madrid', 'real madryt', 'real madrid cf', 'los blancos', 'krolewscy'],
  },
  {
    id: 'barcelona',
    canonicalName: 'FC Barcelona',
    aliases: ['barcelona', 'fc barcelona', 'barca', 'blaugrana'],
  },
  {
    id: 'arsenal',
    canonicalName: 'Arsenal',
    aliases: ['arsenal', 'arsenal fc', 'the gunners', 'kanonierzy'],
  },
  {
    id: 'man-city',
    canonicalName: 'Manchester City',
    aliases: ['manchester city', 'man city', 'manchester city fc', 'mcfc'],
  },
  {
    id: 'liverpool',
    canonicalName: 'Liverpool',
    aliases: ['liverpool', 'liverpool fc', 'lfc', 'the reds'],
  },
  {
    id: 'inter',
    canonicalName: 'Inter Milan',
    aliases: ['inter', 'inter milan', 'inter mediolan', 'fc internazionale', 'internazionale', 'nerazzurri'],
  },
  {
    id: 'ac-milan',
    canonicalName: 'AC Milan',
    aliases: ['ac milan', 'milan', 'rossoneri'],
  },
  {
    id: 'juventus',
    canonicalName: 'Juventus',
    aliases: ['juventus', 'juventus fc', 'juventus turyn', 'juve'],
  },
  {
    id: 'psg',
    canonicalName: 'Paris Saint-Germain',
    aliases: ['psg', 'paris saint-germain', 'paris saint germain', 'paris sg'],
  },
  {
    id: 'dortmund',
    canonicalName: 'Borussia Dortmund',
    aliases: ['borussia dortmund', 'dortmund', 'bvb'],
  },
  {
    id: 'atletico',
    canonicalName: 'Atlético Madrid',
    aliases: ['atletico madrid', 'atletico madryt', 'atletico de madrid', 'atletico'],
  },
  {
    id: 'lech',
    canonicalName: 'Lech Poznań',
    aliases: ['lech poznan', 'lech', 'kolejorz', 'kks lech poznan'],
  },
  {
    id: 'legia',
    canonicalName: 'Legia Warszawa',
    aliases: ['legia warszawa', 'legia warsaw', 'legia'],
  },
  {
    id: 'rakow',
    canonicalName: 'Raków Częstochowa',
    aliases: ['rakow czestochowa', 'rakow'],
  },
  {
    id: 'jagiellonia',
    canonicalName: 'Jagiellonia Białystok',
    aliases: ['jagiellonia bialystok', 'jagiellonia', 'jaga'],
  },
];

const FREE_AGENT_PATTERNS = new Set([
  '',
  'free agent',
  'wolny zawodnik',
  'wolny zawodnik / free agent',
  'free agent / wolny zawodnik',
  'wolny gracz',
  'bez klubu',
  'without club',
  'unattached',
  'no club',
  'brak klubu',
  'none',
  'n/a',
  'unknown',
]);

/**
 * Normalizes a string for case-, whitespace-, and diacritic-insensitive matching.
 */
export function normalizeTextKey(value: string): string {
  return value
    .replace(/[łŁ]/g, 'l')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9/\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isFreeAgentClub(name: string | null | undefined): boolean {
  if (!name) return true;
  const normalized = normalizeTextKey(name);
  if (FREE_AGENT_PATTERNS.has(normalized)) return true;
  return (
    normalized.includes('free agent') ||
    normalized.includes('wolny zawodnik') ||
    normalized.includes('without club') ||
    normalized.includes('bez klubu')
  );
}

const ALIAS_TO_ENTRY = new Map<string, ClubCatalogEntry>();
for (const entry of CLUB_CATALOG) {
  ALIAS_TO_ENTRY.set(normalizeTextKey(entry.id), entry);
  ALIAS_TO_ENTRY.set(normalizeTextKey(entry.canonicalName), entry);
  for (const alias of entry.aliases) {
    ALIAS_TO_ENTRY.set(normalizeTextKey(alias), entry);
  }
}

export function resolveClubId(clubName: string | null | undefined): string | undefined {
  if (!clubName || isFreeAgentClub(clubName)) return undefined;
  const key = normalizeTextKey(clubName);
  const direct = ALIAS_TO_ENTRY.get(key);
  if (direct) return direct.id;

  // Strip common prefix/suffix tokens like FC, CF, SC, AC
  const stripped = key.replace(/\b(fc|cf|sc|afc|ssc|fk|ks|kks|mks)\b/g, '').replace(/\s+/g, ' ').trim();
  if (stripped && ALIAS_TO_ENTRY.has(stripped)) {
    return ALIAS_TO_ENTRY.get(stripped)?.id;
  }

  return undefined;
}

export function canonicalizeClubName(clubName: string | null | undefined): string {
  if (isFreeAgentClub(clubName)) {
    return FREE_AGENT_CANONICAL;
  }
  const cleaned = String(clubName).trim().replace(/\s+/g, ' ');
  const matchedId = resolveClubId(cleaned);
  if (matchedId) {
    const entry = CLUB_CATALOG.find((c) => c.id === matchedId);
    if (entry) return entry.canonicalName;
  }
  return cleaned;
}

export function formatClubLabel(clubName: string, lang: 'pl' | 'en'): string {
  if (isFreeAgentClub(clubName)) {
    return lang === 'pl' ? 'Wolny zawodnik' : 'Free Agent';
  }
  return clubName;
}
