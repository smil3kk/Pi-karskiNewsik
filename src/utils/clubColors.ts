import type React from 'react';

export const FALLBACK_CLUB_ACCENT = '#3B82F6';

export const CLUB_ACCENT_COLORS: Record<string, string> = {
  chelsea: '#1D6BFF',
  bayern: '#FF1E38',
  'bayern-munich': '#FF1E38',
  'bayern-monachium': '#FF1E38',
  arsenal: '#FF2424',
  liverpool: '#E0162B',
  'man-utd': '#EF233C',
  'manchester-united': '#EF233C',
  'man-united': '#EF233C',
  'man-city': '#56B4F5',
  'manchester-city': '#56B4F5',
  'real-madrid': '#E5B94C',
  'real-madryt': '#E5B94C',
  barcelona: '#D91E5B',
  'fc-barcelona': '#D91E5B',
  inter: '#2E6BFF',
  'inter-milan': '#2E6BFF',
  'inter-mediolan': '#2E6BFF',
  'ac-milan': '#FF1E2D',
  milan: '#FF1E2D',
  juventus: '#D8DEE9',
  psg: '#2B6CFF',
  'paris-saint-germain': '#2B6CFF',
  'paris-sg': '#2B6CFF',
  dortmund: '#FACC15',
  'borussia-dortmund': '#FACC15',
  bvb: '#FACC15',
  atletico: '#E11D48',
  'atletico-madrid': '#E11D48',
  'atletico-madryt': '#E11D48',
  tottenham: '#94A3B8',
  'tottenham-hotspur': '#94A3B8',
  spurs: '#94A3B8',
  'aston-villa': '#9333EA',
  lech: '#1E7CFF',
  'lech-poznan': '#1E7CFF',
  legia: '#16A34A',
  'legia-warszawa': '#16A34A',
  'legia-warsaw': '#16A34A',
};

const TEXT_PATTERNS: Array<{ re: RegExp; color: string }> = [
  { re: /\bchelsea\b/i, color: '#1D6BFF' },
  { re: /\bbayern\b/i, color: '#FF1E38' },
  { re: /\barsenal\b/i, color: '#FF2424' },
  { re: /\bliverpool\b/i, color: '#E0162B' },
  { re: /\bman(?:chester)?\s*(?:utd|united)\b/i, color: '#EF233C' },
  { re: /\bman(?:chester)?\s*city\b/i, color: '#56B4F5' },
  { re: /\breal\s*madry?d|\breal\s*madryt\b/i, color: '#E5B94C' },
  { re: /\bbarcelon|\bbar[cç]a\b/i, color: '#D91E5B' },
  { re: /\bac\s*milan\b|\brossoneri\b/i, color: '#FF1E2D' },
  { re: /\binter(?:\s*milan|\s*mediolan)?\b|\bnerazzurri\b/i, color: '#2E6BFF' },
  { re: /\bjuventus|\bjuve\b/i, color: '#D8DEE9' },
  { re: /\bpsg\b|\bparis\s+saint[- ]germain\b/i, color: '#2B6CFF' },
  { re: /\bdortmund\b|\bbvb\b/i, color: '#FACC15' },
  { re: /\batl[eé]tico\b/i, color: '#E11D48' },
  { re: /\btottenham\b|\bspurs\b/i, color: '#94A3B8' },
  { re: /\baston\s+villa\b/i, color: '#9333EA' },
  { re: /\blech(?:\s+pozna[nń])?\b/i, color: '#1E7CFF' },
  { re: /\blegia(?:\s+warszaw[ay])?\b/i, color: '#16A34A' },
];

function normalizeKey(input?: string | null): string {
  return String(input ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Resolves a vibrant club accent hex color by club ID, club name, or free-text hint.
 * Falls back cleanly to `#3B82F6`.
 */
export function resolveClubAccentHex(
  clubId?: string | null,
  textHint?: string | null,
  fallbackColor?: string | null
): string {
  const key = normalizeKey(clubId);
  if (key && CLUB_ACCENT_COLORS[key]) {
    return CLUB_ACCENT_COLORS[key];
  }

  if (textHint) {
    const hintKey = normalizeKey(textHint);
    if (hintKey && CLUB_ACCENT_COLORS[hintKey]) {
      return CLUB_ACCENT_COLORS[hintKey];
    }
    for (const entry of TEXT_PATTERNS) {
      if (entry.re.test(textHint)) {
        return entry.color;
      }
    }
  }

  if (
    fallbackColor &&
    /^#[0-9a-f]{6}$/i.test(fallbackColor.trim()) &&
    fallbackColor.toLowerCase() !== '#000000' &&
    fallbackColor.toLowerCase() !== '#111111' &&
    fallbackColor.toLowerCase() !== '#1d1d1f'
  ) {
    return fallbackColor.trim();
  }

  return FALLBACK_CLUB_ACCENT;
}

/**
 * Convenience alias for `resolveClubAccentHex` returning a vibrant club accent hex color.
 */
export const getClubAccent = resolveClubAccentHex;

/**
 * Zero-rerender GPU cursor-tracking handler updating `--mx` and `--my` (plus `--spot-x`/`--spot-y`)
 * directly on the card DOM element.
 */
export function handleClubSpotlightMouseMove(
  e: React.MouseEvent<HTMLElement>
): void {
  const el = e.currentTarget;
  const rect = el.getBoundingClientRect();
  const x = `${Math.round(e.clientX - rect.left)}px`;
  const y = `${Math.round(e.clientY - rect.top)}px`;
  el.style.setProperty('--mx', x);
  el.style.setProperty('--my', y);
  el.style.setProperty('--spot-x', x);
  el.style.setProperty('--spot-y', y);
}
