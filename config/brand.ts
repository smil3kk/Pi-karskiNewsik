import type { Language } from '../src/types/portal';

/**
 * CENTRALIZED BRAND CONFIGURATION
 * Edit these three constants to rename the entire portal (navbar wordmark,
 * footer, browser tab title, Social Studio captions, and PNG watermarks) in 3 seconds.
 */
export const BRAND_PL = 'VeloGoal';
export const BRAND_EN = 'VeloGoal';
export const BRAND_SHORT_PL = 'VeloGoal';
export const BRAND_SHORT_EN = 'VeloGoal';
export const USE_SINGLE_GLOBAL_NAME = true;

export const PWA_THEME_COLOR = '#050507';
export const PWA_BACKGROUND_COLOR = '#050507';

export const BRAND_COPYRIGHT_YEAR = 2026;

export const INSTAGRAM_HANDLE = '@velogoal3k';
export const INSTAGRAM_URL = 'https://instagram.com/velogoal3k';
/** Plain TikTok name — NEVER use @velogoal6 or tiktok.com URLs inside TikTok captions */
export const TIKTOK_NAME = 'velogoal6';
/** ONLY for clickable website profile links */
export const TIKTOK_DISPLAY_HANDLE = '@velogoal6';
export const TIKTOK_URL = 'https://www.tiktok.com/@velogoal6';
export const SITE_URL = 'https://velogoal.vercel.app';
export const SITE_DOMAIN = SITE_URL.replace(/^https?:\/\//i, '');

export function sanitizeTikTokCaption(raw: string): string {
  return raw
    .replace(/https?:\/\/(?:www\.)?tiktok\.com\/@?[a-z0-9._-]+/gi, TIKTOK_NAME)
    .replace(/@velogoal6\b/gi, TIKTOK_NAME)
    .replace(/@velogoal\b/gi, TIKTOK_NAME);
}

export function getBrandName(
  lang: Language,
  useSingleGlobal: boolean = USE_SINGLE_GLOBAL_NAME
): string {
  if (useSingleGlobal) return BRAND_EN;
  return lang === 'pl' ? BRAND_PL : BRAND_EN;
}

export function getBrandShortName(
  lang: Language,
  useSingleGlobal: boolean = USE_SINGLE_GLOBAL_NAME
): string {
  if (useSingleGlobal) return BRAND_SHORT_EN;
  return lang === 'pl' ? BRAND_SHORT_PL : BRAND_SHORT_EN;
}

/**
 * Splits a brand name into a crisp two-tone wordmark for the Apple glass header/footer.
 * - Multi-word names split at the last space.
 * - CamelCase names (e.g. "VeloGoal") split at the internal capital letter.
 */
export function getBrandWordmarkParts(
  lang: Language,
  useSingleGlobal: boolean = USE_SINGLE_GLOBAL_NAME
): { primary: string; accent: string; hasSpace: boolean } {
  const full = getBrandName(lang, useSingleGlobal).trim();
  const lastSpace = full.lastIndexOf(' ');
  if (lastSpace > 0) {
    return {
      primary: full.slice(0, lastSpace),
      accent: full.slice(lastSpace + 1),
      hasSpace: true,
    };
  }
  const camelIdx = full.slice(1).search(/[A-ZŁŚŻŹĆŃÓ]/);
  if (camelIdx >= 0) {
    const splitAt = camelIdx + 1;
    return {
      primary: full.slice(0, splitAt),
      accent: full.slice(splitAt),
      hasSpace: false,
    };
  }
  return {
    primary: full,
    accent: '',
    hasSpace: false,
  };
}

export function getBrandDocumentTitle(lang: Language): string {
  const name = getBrandName(lang);
  return lang === 'pl'
    ? `${name} — Piłka Nożna na Żywo, Raport Dnia i Statystyki`
    : `${name} — Live Football, Daily Briefing & Stats`;
}

export function getBrandCopyright(lang: Language): string {
  const name = getBrandName(lang);
  return `© ${BRAND_COPYRIGHT_YEAR} ${name} Media.`;
}

export function getBrandWatermark(lang: Language): string {
  const name = getBrandName(lang).toUpperCase();
  return lang === 'pl' ? `${name}  ·  WYDANIE NA ŻYWO` : `${name}  ·  LIVE EDITION`;
}

export function getBrandHashtag(lang: Language): string {
  const cleaned = getBrandName(lang).replace(/[^\p{L}\p{N}]+/gu, '');
  return `#${cleaned || 'Football'}`;
}

export function getBrandSlug(lang: Language): string {
  return (
    getBrandName(lang)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/ł/gi, 'l')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'football-news'
  );
}
