import type { Club } from '../src/types/portal';

export const DEFAULT_AMBIENT_PRIMARY = '#0A84FF';
export const DEFAULT_AMBIENT_SECONDARY = '#FFB340';
export const FRESH_ARTICLE_MAX_MINUTES = 30;

export interface AmbientClubGlow {
  primaryHex: string;
  secondaryHex: string;
  primaryRgb: string;
  secondaryRgb: string;
  clubId: string | null;
  clubName: string | null;
}

/**
 * Converts a `#RRGGBB` or `#RGB` hex color to `"r, g, b"` for clean CSS `rgba()` glow tinting.
 */
export function hexToRgbTriplet(hex?: string | null): string | null {
  if (!hex || typeof hex !== 'string') return null;
  const clean = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    const r = Number.parseInt(clean[0] + clean[0], 16);
    const g = Number.parseInt(clean[1] + clean[1], 16);
    const b = Number.parseInt(clean[2] + clean[2], 16);
    return `${r}, ${g}, ${b}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    const r = Number.parseInt(clean.slice(0, 2), 16);
    const g = Number.parseInt(clean.slice(2, 4), 16);
    const b = Number.parseInt(clean.slice(4, 6), 16);
    return `${r}, ${g}, ${b}`;
  }
  return null;
}

const isNeutralBrandHex = (hex?: string | null): boolean => {
  if (!hex) return true;
  const h = hex.trim().toLowerCase();
  return (
    h === '#ffffff' ||
    h === '#fff' ||
    h === '#f5f5f7' ||
    h === '#000000' ||
    h === '#000' ||
    h === '#111111' ||
    h === '#12131a'
  );
};

/**
 * Resolves a single club's RGB triplet (`"r, g, b"`) for soft stationary radial ambient glows
 * inside Match, Club, and Player modals — avoiding invisible black/white primaries.
 */
export function resolveClubColorRgb(
  primaryHex?: string | null,
  secondaryHex?: string | null,
  fallbackRgb: string = '10, 132, 255'
): string {
  if (!isNeutralBrandHex(primaryHex)) {
    const rgb = hexToRgbTriplet(primaryHex);
    if (rgb) return rgb;
  }
  if (!isNeutralBrandHex(secondaryHex)) {
    const rgb = hexToRgbTriplet(secondaryHex);
    if (rgb) return rgb;
  }
  return fallbackRgb;
}

/**
 * Resolves the subtle top-of-page ambient glow tint from the user's #1 followed club
 * in "Moje Kluby", falling back cleanly to Apple Sapphire Blue (#0A84FF) + Champagne Gold (#FFB340).
 */
export function resolveClubAmbientGlow(
  followedClubIds: string[],
  clubsById: Record<string, Club>
): AmbientClubGlow {
  const firstId = followedClubIds[0];
  const club = firstId ? clubsById[firstId] : undefined;

  // Avoid near-pure-black or near-pure-white primaries making the ambient glow invisible
  const rawPrimary = club?.primaryColor;
  const rawSecondary = club?.secondaryColor;

  const primaryHex =
    !isNeutralBrandHex(rawPrimary) && hexToRgbTriplet(rawPrimary)
      ? rawPrimary!
      : !isNeutralBrandHex(rawSecondary) && hexToRgbTriplet(rawSecondary)
        ? rawSecondary!
        : DEFAULT_AMBIENT_PRIMARY;

  const secondaryHex =
    !isNeutralBrandHex(rawSecondary) &&
    rawSecondary?.toLowerCase() !== primaryHex.toLowerCase() &&
    hexToRgbTriplet(rawSecondary)
      ? rawSecondary!
      : DEFAULT_AMBIENT_SECONDARY;

  return {
    primaryHex,
    secondaryHex,
    primaryRgb: hexToRgbTriplet(primaryHex) ?? '10, 132, 255',
    secondaryRgb: hexToRgbTriplet(secondaryHex) ?? '255, 179, 64',
    clubId: club?.id ?? null,
    clubName: club?.name ?? null,
  };
}

/**
 * Returns true when an article was published less than 30 minutes ago,
 * triggering the subtle pulsing "NOWE" / "NEW" indicator dot.
 */
export function isFreshArticle(minutesAgo?: number | null): boolean {
  return (
    typeof minutesAgo === 'number' &&
    Number.isFinite(minutesAgo) &&
    minutesAgo >= 0 &&
    minutesAgo < FRESH_ARTICLE_MAX_MINUTES
  );
}
