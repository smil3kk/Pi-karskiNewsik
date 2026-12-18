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
  bayern: 'bayern',
  'bayern munich': 'bayern',
  'fc bayern': 'bayern',
  'fc bayern munich': 'bayern',
  'bayern monachium': 'bayern',
  'fc bayern munchen': 'bayern',
  'real madrid': 'real-madrid',
  'real madryt': 'real-madrid',
  'real madrid cf': 'real-madrid',
  barcelona: 'barcelona',
  'fc barcelona': 'barcelona',
  barca: 'barcelona',
  arsenal: 'arsenal',
  'arsenal fc': 'arsenal',
  'man city': 'man-city',
  'manchester city': 'man-city',
  'manchester city fc': 'man-city',
  liverpool: 'liverpool',
  'liverpool fc': 'liverpool',
  inter: 'inter',
  'inter milan': 'inter',
  'inter mediolan': 'inter',
  'fc internazionale': 'inter',
  'ac milan': 'ac-milan',
  milan: 'ac-milan',
  juventus: 'juventus',
  'juventus fc': 'juventus',
  juve: 'juventus',
  psg: 'psg',
  'paris saint germain': 'psg',
  'paris sg': 'psg',
  dortmund: 'dortmund',
  'borussia dortmund': 'dortmund',
  bvb: 'dortmund',
  atletico: 'atletico',
  'atletico madrid': 'atletico',
  'atletico madryt': 'atletico',
  lech: 'lech',
  'lech poznan': 'lech',
  legia: 'legia',
  'legia warszawa': 'legia',
  'legia warsaw': 'legia',
  rakow: 'rakow',
  'rakow czestochowa': 'rakow',
  jagiellonia: 'jagiellonia',
  'jagiellonia bialystok': 'jagiellonia',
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
