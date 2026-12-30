/**
 * Pure visual asset helpers & shared in-memory broken-URL cache for VeloGoal Games Hub.
 *
 * Strictly lazy-loaded inside `src/components/games/*` chunks — never imported by HomeView.
 */

import { getClubCrestUrl, isDarkClubCrest } from '../../../../config/crests';
import {
  CLUB_METADATA,
  GAME_CLUBS,
  NATION_METADATA,
  type GamePlayerNationality,
  type NationMetadata,
} from '../../../data/gamesPlayers';
import { resolveClubAccentHex } from '../../../utils/clubColors';

/**
 * In-memory registry of image URLs that failed to load in this session.
 * Prevents repeat 404 requests or broken-image flickers across re-renders & game switches.
 */
export const FAILED_ASSET_URLS = new Set<string>();

/**
 * In-memory registry of image URLs that already finished loading in this session.
 * Prevents opacity-0 flicker on re-renders or component remounts.
 */
export const LOADED_ASSET_URLS = new Set<string>();

export function hasAssetUrlFailed(url?: string | null): boolean {
  return Boolean(url && FAILED_ASSET_URLS.has(url));
}

export function markAssetUrlFailed(url?: string | null): void {
  if (url) {
    FAILED_ASSET_URLS.add(url);
    LOADED_ASSET_URLS.delete(url);
  }
}

export function hasAssetUrlLoaded(url?: string | null): boolean {
  return Boolean(url && LOADED_ASSET_URLS.has(url));
}

export function markAssetUrlLoaded(url?: string | null): void {
  if (url) {
    LOADED_ASSET_URLS.add(url);
  }
}

/**
 * Official ESPN soccer player transparent PNG headshot URL.
 */
export function getPlayerHeadshotUrl(espnId?: number | null): string | null {
  if (typeof espnId !== 'number' || !Number.isFinite(espnId) || espnId <= 0) {
    return null;
  }
  return `https://a.espncdn.com/i/headshots/soccer/players/full/${Math.trunc(espnId)}.png`;
}

/**
 * Official ESPN soccer team transparent PNG logo URL.
 */
export function getClubLogoUrl(espnTeamId?: number | null): string | null {
  if (typeof espnTeamId !== 'number' || !Number.isFinite(espnTeamId) || espnTeamId <= 0) {
    return null;
  }
  return `https://a.espncdn.com/i/teamlogos/soccer/500/${Math.trunc(espnTeamId)}.png`;
}

/**
 * Parses a 6-digit hex color and determines whether dark ink gives better contrast.
 */
export function isHexColorLight(hex?: string | null): boolean {
  if (!hex) return false;
  const clean = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-f]{6}$/i.test(clean)) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  // Relative perceived luminance (YIQ)
  const yiq = (r * 299 + g * 587 + b * 114) / 1000;
  return yiq >= 176;
}

/**
 * Derives crisp 2-character player initials for the football kit monogram fallback.
 * Handles diacritics, particles ("van Dijk" -> "VD"), and single-name legends ("Neymar" -> "NE").
 */
const NAME_PARTICLES = new Set([
  'de',
  'da',
  'do',
  'del',
  'dos',
  'van',
  'von',
  'el',
  'al',
  'la',
  'le',
  'di',
]);

export function getPlayerInitials(name?: string | null): string {
  const cleaned = String(name ?? '').trim();
  if (!cleaned) return 'VG';
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  const first = parts[0];
  let last = parts[parts.length - 1];
  // If the last word is a generational suffix ("Jr.", "II") on a 3+ word name, grab preceding token
  if (/^(jr\.?|sr\.?|ii|iii)$/i.test(last) && parts.length >= 3) {
    last = parts[parts.length - 2];
  }
  // If last is a particle (rare), keep it; otherwise normal first+last initials
  if (NAME_PARTICLES.has(last.toLowerCase()) && parts.length >= 3) {
    last = parts[parts.length - 2];
  }
  return `${first[0] ?? ''}${last[0] ?? ''}`.toUpperCase() || 'VG';
}

/**
 * Derives a crisp 2-3 character club short code for heraldic shield fallbacks.
 */
export function deriveClubShortName(name: string, explicitShort?: string | null): string {
  if (explicitShort && explicitShort.trim().length > 0) {
    return explicitShort.trim().slice(0, 3).toUpperCase();
  }
  const stripped = name
    .replace(/^(FC|CF|AC|AS|SC|SSC|RB|VfB|VfL|SV|TSG|RCD|CD|UD|CA|SL|AFC|BSC|KRC|RSC|LOSC|OGC|RC|US|UC|ACF|SS|FK|JK|SK|SKN)\s+/i, '')
    .trim();
  const words = stripped.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0] ?? ''}${words[1].slice(0, 2)}`.toUpperCase();
  }
  return stripped.slice(0, 3).toUpperCase() || 'FC';
}

export interface ResolvedGameClubVisual {
  id: string;
  name: string;
  shortName: string;
  logoUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
  needsDarkBacking: boolean;
}

const DARK_GAME_CLUB_IDS = new Set([
  'juventus',
  'tottenham',
  'newcastle',
  'fulham',
  'freiburg',
  'gladbach',
  'udinese',
  'besiktas',
  'santos',
]);

function normalizeClubLookupKey(clubId: string): string {
  return clubId
    .replace(/[łŁ]/g, 'l')
    .replace(/[øØ]/g, 'o')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

const CLUB_BY_NORM_NAME = new Map<string, (typeof CLUB_METADATA)[string]>();
for (const entry of Object.values(CLUB_METADATA)) {
  const normName = normalizeClubLookupKey(entry.name);
  if (normName && !CLUB_BY_NORM_NAME.has(normName)) {
    CLUB_BY_NORM_NAME.set(normName, entry);
  }
}

/**
 * Resolves club visual metadata (ESPN 500px PNG URL, primary/secondary kit colors, shortName)
 * across `CLUB_METADATA`, `GAME_CLUBS`, `config/crests.ts`, and `src/utils/clubColors.ts`.
 */
export function resolveGameClubVisual(
  clubId?: string | null,
  overrideName?: string,
  overrideShortName?: string
): ResolvedGameClubVisual {
  const rawId = String(clubId ?? '').trim();
  const underscoreKey = normalizeClubLookupKey(rawId);
  const hyphenKey = underscoreKey.replace(/_/g, '-');

  const meta =
    CLUB_METADATA[rawId] ??
    CLUB_METADATA[underscoreKey] ??
    CLUB_METADATA[hyphenKey] ??
    CLUB_BY_NORM_NAME.get(underscoreKey);

  const basicMeta =
    GAME_CLUBS[rawId] ??
    GAME_CLUBS[underscoreKey] ??
    GAME_CLUBS[hyphenKey];

  const name =
    overrideName ??
    meta?.name ??
    basicMeta?.name ??
    (rawId
      ? rawId
          .replace(/[_-]+/g, ' ')
          .replace(/\b\w/g, (ch) => ch.toUpperCase())
      : 'Club');

  const shortName = deriveClubShortName(
    name,
    overrideShortName ?? meta?.shortName ?? basicMeta?.shortName
  );

  // Prefer canonical CLUB_METADATA.espnTeamId first, then fall back to config/crests.ts
  const logoUrl =
    getClubLogoUrl(meta?.espnTeamId) ??
    getClubCrestUrl(hyphenKey || rawId, undefined, name) ??
    null;

  const primaryColor =
    meta?.primaryColor ?? resolveClubAccentHex(hyphenKey || rawId, name);

  const secondaryColor =
    meta?.secondaryColor ?? (isHexColorLight(primaryColor) ? '#0F172A' : '#FFFFFF');

  const needsDarkBacking =
    DARK_GAME_CLUB_IDS.has(underscoreKey) ||
    isDarkClubCrest(hyphenKey || rawId, name);

  return {
    id: meta?.id ?? underscoreKey ?? rawId,
    name,
    shortName,
    logoUrl,
    primaryColor,
    secondaryColor,
    needsDarkBacking,
  };
}

/**
 * Football/FIFA non-ISO code overrides for FlagCDN (`https://flagcdn.com/w80/{iso}.png`).
 */
const FOOTBALL_TO_FLAGCDN_ISO: Record<string, string> = {
  en: 'gb-eng',
  eng: 'gb-eng',
  wa: 'gb-wls',
  wal: 'gb-wls',
  sc: 'gb-sct',
  sco: 'gb-sct',
  ni: 'gb-nir',
  nir: 'gb-nir',
  uk: 'gb',
  gbr: 'gb',
  pol: 'pl',
  arg: 'ar',
  por: 'pt',
  fra: 'fr',
  esp: 'es',
  bra: 'br',
  ger: 'de',
  ita: 'it',
  ned: 'nl',
  bel: 'be',
  cro: 'hr',
  nor: 'no',
  swe: 'se',
  uru: 'uy',
  col: 'co',
  egy: 'eg',
  sen: 'sn',
  mar: 'ma',
  alg: 'dz',
  civ: 'ci',
  cmr: 'cm',
  nga: 'ng',
  gab: 'ga',
  kor: 'kr',
  jpn: 'jp',
  srb: 'rs',
  svn: 'si',
  aut: 'at',
  sui: 'ch',
  den: 'dk',
  cze: 'cz',
  ukr: 'ua',
  geo: 'ge',
  tur: 'tr',
  can: 'ca',
  usa: 'us',
  chi: 'cl',
  ecu: 'ec',
  bih: 'ba',
  hun: 'hu',
  crc: 'cr',
  arm: 'am',
  gui: 'gn',
  irl: 'ie',
  gha: 'gh',
  mex: 'mx',
  svk: 'sk',
  rou: 'ro',
  bul: 'bg',
  gre: 'gr',
  fin: 'fi',
  isl: 'is',
  rus: 'ru',
  per: 'pe',
  par: 'py',
  ven: 've',
  mli: 'ml',
  bfa: 'bf',
  cod: 'cd',
  tog: 'tg',
  lbr: 'lr',
  aus: 'au',
  irn: 'ir',
  ksa: 'sa',
  mkd: 'mk',
  mne: 'me',
  alb: 'al',
  jam: 'jm',
  tri: 'tt',
  nzl: 'nz',
  uzb: 'uz',
  isr: 'il',
  rsa: 'za',
  gam: 'gm',
  ben: 'bj',
  ang: 'ao',
  tun: 'tn',
  kos: 'xk',
  xk: 'xk',
};

// Precomputed lookup maps from flag emoji & normalized names -> NationMetadata
const NATION_BY_FLAG = new Map<string, NationMetadata>();
const NATION_BY_NORM_NAME = new Map<string, NationMetadata>();

function normNationLookup(val: string): string {
  return val
    .toLowerCase()
    .replace(/[łŁ]/g, 'l')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

for (const meta of Object.values(NATION_METADATA)) {
  if (!NATION_BY_FLAG.has(meta.flag)) {
    NATION_BY_FLAG.set(meta.flag, meta);
  }
  NATION_BY_NORM_NAME.set(normNationLookup(meta.namePl), meta);
  NATION_BY_NORM_NAME.set(normNationLookup(meta.nameEn), meta);
}

export interface ResolvedNationVisual {
  code: string;
  isoCode: string | null;
  namePl: string;
  nameEn: string;
  flag: string;
  primaryColor: string;
  src1x: string | null;
  src2x: string | null;
}

/**
 * Resolves any nation input (`NationCode`, ISO code, flag emoji, localized name, or
 * `GamePlayerNationality` object) into FlagCDN 1x/2x URLs and instant fallback metadata.
 */
export function resolveNationVisual(
  nationality:
    | string
    | Pick<GamePlayerNationality, 'code' | 'namePl' | 'nameEn' | 'flag'>
): ResolvedNationVisual {
  let code = '';
  let namePl = '';
  let nameEn = '';
  let flag = '';
  let primaryColor = '#0A84FF';

  if (typeof nationality === 'string') {
    const trimmed = nationality.trim();
    const upper = trimmed.toUpperCase();
    const directMeta = (NATION_METADATA as Record<string, NationMetadata | undefined>)[upper];
    if (directMeta) {
      code = directMeta.code;
      namePl = directMeta.namePl;
      nameEn = directMeta.nameEn;
      flag = directMeta.flag;
      primaryColor = directMeta.primaryColor;
    } else if (NATION_BY_FLAG.has(trimmed)) {
      const m = NATION_BY_FLAG.get(trimmed)!;
      code = m.code;
      namePl = m.namePl;
      nameEn = m.nameEn;
      flag = m.flag;
      primaryColor = m.primaryColor;
    } else {
      const byName = NATION_BY_NORM_NAME.get(normNationLookup(trimmed));
      if (byName) {
        code = byName.code;
        namePl = byName.namePl;
        nameEn = byName.nameEn;
        flag = byName.flag;
        primaryColor = byName.primaryColor;
      } else {
        const chars = Array.from(trimmed);
        const cp0 = chars[0]?.codePointAt(0) ?? 0;
        const cp1 = chars[1]?.codePointAt(0) ?? 0;
        if (
          chars.length === 2 &&
          cp0 >= 0x1f1e6 &&
          cp0 <= 0x1f1ff &&
          cp1 >= 0x1f1e6 &&
          cp1 <= 0x1f1ff
        ) {
          const decodedIso =
            String.fromCharCode(65 + (cp0 - 0x1f1e6)) +
            String.fromCharCode(65 + (cp1 - 0x1f1e6));
          code = decodedIso;
          flag = trimmed;
          namePl = decodedIso;
          nameEn = decodedIso;
        } else {
          code = upper.slice(0, 6);
          namePl = trimmed;
          nameEn = trimmed;
        }
      }
    }
  } else {
    const upper = String(nationality.code ?? '').trim().toUpperCase();
    const directMeta = (NATION_METADATA as Record<string, NationMetadata | undefined>)[upper];
    code = upper || directMeta?.code || '';
    namePl = nationality.namePl || directMeta?.namePl || code;
    nameEn = nationality.nameEn || directMeta?.nameEn || code;
    flag = nationality.flag || directMeta?.flag || '';
    primaryColor = directMeta?.primaryColor ?? '#0A84FF';
  }

  const lower = code.toLowerCase();
  let isoCode: string | null = null;
  if (FOOTBALL_TO_FLAGCDN_ISO[lower]) {
    isoCode = FOOTBALL_TO_FLAGCDN_ISO[lower];
  } else if (/^[a-z]{2}(?:-[a-z]{2,3})?$/.test(lower)) {
    isoCode = lower;
  }

  const src1x = isoCode ? `https://flagcdn.com/w80/${isoCode}.png` : null;
  const src2x = isoCode ? `https://flagcdn.com/w160/${isoCode}.png` : null;

  return {
    code: code || (isoCode ? isoCode.slice(0, 2).toUpperCase() : 'INT'),
    isoCode,
    namePl: namePl || code,
    nameEn: nameEn || code,
    flag,
    primaryColor,
    src1x,
    src2x,
  };
}
