import React, { useEffect, useId, useRef, useState } from 'react';
import type { GamePlayerNationality, GamePlayerPosition } from '../../../data/gamesPlayers';
import {
  isTransparentCutoutPhotoUrl,
  NATION_METADATA,
  PLAYER_PHOTOS_MAP,
  type NationMetadata,
} from '../../../data/gamesPlayers';
import { safeGetJson, safeSetJson } from '../../../utils/safeStorage';
import {
  getPlayerHeadshotUrl,
  getPlayerInitials,
  hasAssetUrlFailed,
  hasAssetUrlLoaded,
  isHexColorLight,
  markAssetUrlFailed,
  markAssetUrlLoaded,
  resolveGameClubVisual,
} from './visualAssets';

export type PlayerAvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';
export type PlayerAvatarVariant = 'circle' | 'square-card';

export interface PlayerAvatarPlayer {
  id?: string;
  name: string;
  espnId?: number;
  photoUrl?: string;
  primaryClub?: string;
  nationality?: Pick<GamePlayerNationality, 'code' | 'flag' | 'namePl' | 'nameEn'>;
  position?: GamePlayerPosition;
}

export interface PlayerAvatarProps {
  player?: PlayerAvatarPlayer | null;
  size?: PlayerAvatarSize;
  /**
   * 'circle' (default) renders a circular avatar;
   * 'square-card' fills 100% of any square tile edge-to-edge over a crisp studio royal-blue/sky portrait backdrop.
   */
  variant?: PlayerAvatarVariant;
  /** Mystery cutout mode (dark glowing silhouette + '?' badge) for unsolved Legacy & Career Path puzzles. */
  silhouette?: boolean;
  /** When true (e.g. spoiler-free autocomplete), fallback monogram uses neutral slate instead of club colors. */
  neutralFallback?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<PlayerAvatarSize, string> = {
  xs: 'w-8 h-8',
  sm: 'w-10 h-10',
  md: 'w-14 h-14',
  lg: 'w-20 h-20',
  xl: 'w-28 h-28',
};

const PIXEL_DIMS: Record<PlayerAvatarSize, number> = {
  xs: 32,
  sm: 40,
  md: 56,
  lg: 80,
  xl: 112,
};

const INITIALS_FONT_SIZE: Record<PlayerAvatarSize, number> = {
  xs: 17,
  sm: 16.5,
  md: 16,
  lg: 15.5,
  xl: 15,
};

const QUESTION_BADGE_CLASSES: Record<PlayerAvatarSize, string> = {
  xs: 'w-3.5 h-3.5 text-[9px] -bottom-0.5 -right-0.5',
  sm: 'w-4 h-4 text-[10px] -bottom-0.5 -right-0.5',
  md: 'w-5 h-5 text-[11px] -bottom-0.5 -right-0.5',
  lg: 'w-6 h-6 text-xs bottom-0 right-0',
  xl: 'w-7 h-7 text-sm bottom-0.5 right-0.5',
};

// ---------------- Live On-Demand Wikipedia Fallback Cache (`vg_wiki_photos_v1`) ----------------

const WIKI_PHOTO_CACHE_KEY = 'vg_wiki_photos_v1';
const WIKI_PHOTO_CACHE_LIMIT = 240;
const BAD_WIKI_THUMB_RE =
  /(\.svg(?:$|[?#])|flag_of_|coat_of_arms|crest|logo|emblem|blank|no_image|placeholder|silhouette|soccer_ball|kit_|jersey_)/i;

interface WikiPhotoCachePayload {
  ts: number;
  urls: Record<string, string | null>;
}

let memoryWikiPhotoCache: Record<string, string | null> | null = null;
const inFlightWikiLookups = new Map<string, Promise<string | null>>();

function getWikiPhotoCache(): Record<string, string | null> {
  if (memoryWikiPhotoCache) return memoryWikiPhotoCache;
  const stored = safeGetJson<Partial<WikiPhotoCachePayload> | null>(
    WIKI_PHOTO_CACHE_KEY,
    null
  );
  if (stored && stored.urls && typeof stored.urls === 'object') {
    memoryWikiPhotoCache = { ...stored.urls };
  } else {
    memoryWikiPhotoCache = {};
  }
  return memoryWikiPhotoCache;
}

function writeWikiPhotoCacheEntry(cacheKey: string, url: string | null): void {
  const cache = getWikiPhotoCache();
  cache[cacheKey] = url;
  const keys = Object.keys(cache);
  if (keys.length > WIKI_PHOTO_CACHE_LIMIT) {
    for (const oldKey of keys.slice(0, keys.length - WIKI_PHOTO_CACHE_LIMIT)) {
      delete cache[oldKey];
    }
  }
  safeSetJson(WIKI_PHOTO_CACHE_KEY, {
    ts: Date.now(),
    urls: cache,
  } satisfies WikiPhotoCachePayload);
}

async function queryWikiSummaryThumb(lang: 'en' | 'pl', playerName: string): Promise<string | null> {
  const slug = encodeURIComponent(playerName.trim().replace(/\s+/g, '_'));
  const res = await fetch(
    `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${slug}`,
    { headers: { Accept: 'application/json' } }
  );
  if (!res.ok) return null;
  const data = (await res.json()) as {
    type?: string;
    thumbnail?: { source?: string };
  };
  const rawUrl = data?.thumbnail?.source?.split('?')[0] ?? null;
  if (
    !rawUrl ||
    data?.type === 'disambiguation' ||
    !rawUrl.startsWith('https://') ||
    BAD_WIKI_THUMB_RE.test(rawUrl)
  ) {
    return null;
  }
  return rawUrl;
}

function fetchWikiSummaryPhotoCached(cacheKey: string, playerName: string): Promise<string | null> {
  const cache = getWikiPhotoCache();
  if (cacheKey in cache) {
    return Promise.resolve(cache[cacheKey]);
  }
  const existing = inFlightWikiLookups.get(cacheKey);
  if (existing) return existing;

  const task = (async () => {
    try {
      if (typeof fetch !== 'function') return null;
      const enUrl = await queryWikiSummaryThumb('en', playerName);
      if (enUrl) {
        writeWikiPhotoCacheEntry(cacheKey, enUrl);
        return enUrl;
      }
      const plUrl = await queryWikiSummaryThumb('pl', playerName);
      writeWikiPhotoCacheEntry(cacheKey, plUrl);
      return plUrl;
    } catch {
      return null;
    } finally {
      inFlightWikiLookups.delete(cacheKey);
    }
  })();

  inFlightWikiLookups.set(cacheKey, task);
  return task;
}

/**
 * Unified lazy-loaded player avatar for VeloGoal Games Hub.
 * Priority order:
 *  1. Verified baked-in photo map `PLAYER_PHOTOS_MAP[player.id]` (or `player.photoUrl`)
 *  2. Verified ESPN headshot (`player.espnId`)
 *  3. Lazy on-demand CORS fetch from EN/PL Wikipedia REST Summary API cached in `safeStorage.ts` (`vg_wiki_photos_v1`)
 *  4. Premium club-colored football kit SVG fallback while loading or if zero photo exists anywhere.
 * Transparent cutouts (`strCutout` / ESPN) receive `object-cover object-top scale-105` + radial collector spotlight,
 * and every image smoothly fades (`opacity-0` -> `opacity-100`) on load with zero broken-image icons.
 */
export const PlayerAvatar: React.FC<PlayerAvatarProps> = ({
  player,
  size = 'md',
  variant = 'circle',
  silhouette = false,
  neutralFallback = false,
  className = '',
}) => {
  const isSquareCard = variant === 'square-card';
  const uid = useId().replace(/:/g, '');
  const mappedPhotoUrl =
    !silhouette && player?.id ? PLAYER_PHOTOS_MAP[player.id] ?? null : null;
  const primaryPhotoUrl = silhouette ? null : mappedPhotoUrl ?? player?.photoUrl ?? null;
  const espnUrl = silhouette ? null : getPlayerHeadshotUrl(player?.espnId);
  const wikiCacheKey =
    !silhouette && player?.name
      ? (player.id || player.name.trim().toLowerCase())
      : null;

  const [primaryFailed, setPrimaryFailed] = useState<boolean>(() =>
    hasAssetUrlFailed(primaryPhotoUrl)
  );
  const [espnFailed, setEspnFailed] = useState<boolean>(() =>
    hasAssetUrlFailed(espnUrl)
  );
  const [wikiFallbackUrl, setWikiFallbackUrl] = useState<string | null>(() => {
    if (!wikiCacheKey) return null;
    const cached = getWikiPhotoCache()[wikiCacheKey];
    return typeof cached === 'string' && !hasAssetUrlFailed(cached) ? cached : null;
  });
  const [wikiFailed, setWikiFailed] = useState<boolean>(() =>
    hasAssetUrlFailed(wikiFallbackUrl)
  );

  useEffect(() => {
    setPrimaryFailed(hasAssetUrlFailed(primaryPhotoUrl));
    setEspnFailed(hasAssetUrlFailed(espnUrl));
    if (wikiCacheKey) {
      const cached = getWikiPhotoCache()[wikiCacheKey];
      const nextWiki =
        typeof cached === 'string' && !hasAssetUrlFailed(cached) ? cached : null;
      setWikiFallbackUrl(nextWiki);
      setWikiFailed(hasAssetUrlFailed(nextWiki));
    } else {
      setWikiFallbackUrl(null);
      setWikiFailed(false);
    }
  }, [primaryPhotoUrl, espnUrl, wikiCacheKey]);

  const needsLiveWikiLookup =
    !silhouette &&
    Boolean(player?.name) &&
    Boolean(wikiCacheKey) &&
    (!primaryPhotoUrl || primaryFailed) &&
    (!espnUrl || espnFailed) &&
    !wikiFallbackUrl &&
    !wikiFailed;

  useEffect(() => {
    if (!needsLiveWikiLookup || !wikiCacheKey || !player?.name) return;
    const cache = getWikiPhotoCache();
    if (wikiCacheKey in cache) return;

    let cancelled = false;
    void fetchWikiSummaryPhotoCached(wikiCacheKey, player.name).then((url) => {
      if (cancelled) return;
      if (url && !hasAssetUrlFailed(url)) {
        setWikiFallbackUrl(url);
        setWikiFailed(false);
      } else {
        setWikiFailed(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [needsLiveWikiLookup, wikiCacheKey, player?.name]);

  const activeUrl =
    primaryPhotoUrl && !primaryFailed
      ? primaryPhotoUrl
      : espnUrl && !espnFailed
        ? espnUrl
        : wikiFallbackUrl && !wikiFailed
          ? wikiFallbackUrl
          : null;

  const imgRef = useRef<HTMLImageElement | null>(null);
  const [imgLoaded, setImgLoaded] = useState<boolean>(() =>
    hasAssetUrlLoaded(activeUrl)
  );

  useEffect(() => {
    const alreadyLoaded =
      hasAssetUrlLoaded(activeUrl) ||
      Boolean(imgRef.current?.complete && imgRef.current.naturalWidth > 0);
    if (alreadyLoaded && activeUrl) {
      markAssetUrlLoaded(activeUrl);
    }
    setImgLoaded(alreadyLoaded);
  }, [activeUrl]);

  const sizeClass = isSquareCard ? 'w-full h-full' : SIZE_CLASSES[size];
  const dim = isSquareCard ? 240 : PIXEL_DIMS[size];

  // Mystery mode (Legacy / Career Path before solving): zero player data exposed in DOM or tint
  if (silhouette) {
    const bgId = `sil-bg-${uid}`;
    const glowId = `sil-glow-${uid}`;
    return (
      <span
        data-testid="player-avatar-silhouette"
        data-variant={variant}
        className={`relative inline-flex items-center justify-center shrink-0 select-none ${
          isSquareCard ? 'w-full h-full' : `rounded-full ${sizeClass}`
        } ${className}`}
        aria-label="Tajemniczy piłkarz"
      >
        <span
          className={`relative w-full h-full overflow-hidden bg-[#0C101B] ${
            isSquareCard
              ? 'bg-gradient-to-b from-sky-700/80 to-blue-950'
              : 'rounded-full ring-2 ring-[#0A84FF]/45 dark:ring-[#5AC8FA]/40 shadow-[0_0_24px_-4px_rgba(10,132,255,0.65)]'
          }`}
        >
          <svg
            viewBox="0 0 64 64"
            width={dim}
            height={dim}
            className="w-full h-full block"
            aria-hidden="true"
          >
            <defs>
              <radialGradient id={bgId} cx="50%" cy="28%" r="72%">
                <stop offset="0%" stopColor="#1E3A8A" stopOpacity="0.85" />
                <stop offset="55%" stopColor="#111827" stopOpacity="0.96" />
                <stop offset="100%" stopColor="#05070D" />
              </radialGradient>
              <linearGradient id={glowId} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.45" />
                <stop offset="100%" stopColor="#6366F1" stopOpacity="0.25" />
              </linearGradient>
            </defs>
            <rect width="64" height="64" fill={`url(#${bgId})`} />
            {/* Footballer head & athletic shoulders cutout silhouette */}
            <circle cx="32" cy="23" r="10.5" fill="#04070F" stroke={`url(#${glowId})`} strokeWidth="1.25" />
            <path
              d="M11 62 C12.5 46 20 39 32 39 C44 39 51.5 46 53 62 Z"
              fill="#04070F"
              stroke={`url(#${glowId})`}
              strokeWidth="1.25"
            />
            {/* Subtle collar V-line */}
            <path
              d="M26 40.5 L32 46 L38 40.5"
              fill="none"
              stroke="#38BDF8"
              strokeOpacity="0.45"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
          </svg>
        </span>
        {!isSquareCard && (
          <span
            className={`absolute flex items-center justify-center rounded-full bg-gradient-to-br from-[#0A84FF] to-[#5E5CE6] text-white font-mono-num font-black ring-2 ring-white dark:ring-[#0C101B] shadow-md ${QUESTION_BADGE_CLASSES[size]}`}
            aria-hidden="true"
          >
            ?
          </span>
        )}
      </span>
    );
  }

  const clubVisual =
    !neutralFallback && player?.primaryClub
      ? resolveGameClubVisual(player.primaryClub)
      : null;

  const nationMeta: NationMetadata | undefined =
    !neutralFallback && player?.nationality?.code
      ? (NATION_METADATA as Record<string, NationMetadata | undefined>)[
          player.nationality.code.toUpperCase()
        ]
      : undefined;

  const primaryColor = neutralFallback
    ? '#334155'
    : clubVisual?.primaryColor ?? nationMeta?.primaryColor ?? '#0A84FF';
  const secondaryColor = neutralFallback
    ? '#94A3B8'
    : clubVisual?.secondaryColor ?? (isHexColorLight(primaryColor) ? '#0F172A' : '#FFFFFF');

  const initials = getPlayerInitials(player?.name);
  const lightKit = isHexColorLight(primaryColor);
  const textColor = lightKit ? '#0F172A' : '#FFFFFF';
  const kitBgId = `kit-bg-${uid}`;
  const sheenId = `kit-sheen-${uid}`;

  const renderKitSvg = (suffix = '') => (
    <svg
      viewBox="0 0 64 64"
      width={dim}
      height={dim}
      className="w-full h-full block"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={`${kitBgId}${suffix}`} cx="50%" cy="22%" r="78%">
          <stop offset="0%" stopColor={isSquareCard ? '#38BDF8' : primaryColor} stopOpacity={isSquareCard ? '0.45' : '0.42'} />
          <stop offset="100%" stopColor={isSquareCard ? '#1E3A8A' : '#0D111A'} stopOpacity="0.96" />
        </radialGradient>
        <linearGradient id={`${sheenId}${suffix}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.34" />
          <stop offset="48%" stopColor="#FFFFFF" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.22" />
        </linearGradient>
      </defs>

      {/* Tinted studio backdrop */}
      <rect width="64" height="64" fill={`url(#${kitBgId}${suffix})`} />

      {/* Football Jersey Torso + Sleeves */}
      <path
        d="M21 15 L10 23 L15 34 L20 31 L19 60 L45 60 L44 31 L49 34 L54 23 L43 15 L38 18 C35 20.5 29 20.5 26 18 Z"
        fill={primaryColor}
        stroke={lightKit ? 'rgba(15,23,42,0.22)' : 'rgba(255,255,255,0.22)'}
        strokeWidth="1.2"
        strokeLinejoin="round"
      />

      {/* Subtle Vertical Kit Stripe Accent */}
      <rect
        x="29.5"
        y="20"
        width="5"
        height="40"
        fill={secondaryColor}
        fillOpacity="0.2"
      />

      {/* Collar & Shoulder Trim */}
      <path
        d="M23.5 16.5 C27 22.5 37 22.5 40.5 16.5"
        fill="none"
        stroke={secondaryColor}
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <path
        d="M11.5 24 L20.5 17.5 M52.5 24 L43.5 17.5"
        stroke={secondaryColor}
        strokeOpacity="0.72"
        strokeWidth="1.6"
        strokeLinecap="round"
      />

      {/* Soft Glass Sheen */}
      <rect width="64" height="64" fill={`url(#${sheenId}${suffix})`} />

      {/* Monogram Initials */}
      <text
        x="32"
        y="41.5"
        textAnchor="middle"
        dominantBaseline="central"
        fill={textColor}
        fontSize={isSquareCard ? 15.5 : INITIALS_FONT_SIZE[size]}
        fontWeight="800"
        letterSpacing="-0.03em"
        style={{ fontFamily: 'ui-sans-serif, system-ui, -apple-system, sans-serif' }}
      >
        {initials}
      </text>
    </svg>
  );

  if (activeUrl) {
    const isCutout = isTransparentCutoutPhotoUrl(activeUrl);
    return (
      <span
        data-testid="player-avatar-img"
        data-variant={variant}
        className={
          isSquareCard
            ? `relative block w-full h-full overflow-hidden select-none bg-gradient-to-b from-sky-600 to-blue-800 ${className}`
            : `relative inline-flex items-center justify-center shrink-0 rounded-full overflow-hidden select-none ring-1 ring-black/10 dark:ring-white/15 shadow-sm ${sizeClass} ${className}`
        }
        style={
          isSquareCard
            ? undefined
            : {
                background: neutralFallback
                  ? 'radial-gradient(circle at 50% 28%, rgba(71,85,105,0.62) 0%, rgba(15,23,42,0.95) 100%)'
                  : isCutout
                    ? `radial-gradient(circle at 50% 24%, ${primaryColor}85 0%, ${primaryColor}33 48%, rgba(11,15,26,0.96) 100%)`
                    : `radial-gradient(circle at 50% 28%, ${primaryColor}40 0%, ${primaryColor}1A 56%, rgba(15,23,42,0.88) 100%)`,
              }
        }
        title={player?.name}
      >
        {!imgLoaded && (
          <span aria-hidden="true" className="pointer-events-none absolute inset-0">
            {renderKitSvg('-ph')}
          </span>
        )}
        {isCutout && (
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 ${isSquareCard ? '' : 'rounded-full'}`}
            style={{
              background: isSquareCard
                ? 'radial-gradient(circle at 50% 18%, rgba(255,255,255,0.34) 0%, rgba(255,255,255,0) 64%)'
                : 'radial-gradient(circle at 50% 18%, rgba(255,255,255,0.28) 0%, rgba(255,255,255,0) 62%)',
            }}
          />
        )}
        <img
          ref={imgRef}
          src={activeUrl}
          alt={player?.name ?? 'Player'}
          width={dim}
          height={dim}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={() => {
            markAssetUrlLoaded(activeUrl);
            setImgLoaded(true);
          }}
          onError={() => {
            markAssetUrlFailed(activeUrl);
            if (activeUrl === primaryPhotoUrl) {
              setPrimaryFailed(true);
            } else if (activeUrl === espnUrl) {
              setEspnFailed(true);
            } else {
              setWikiFailed(true);
            }
          }}
          className={`relative w-full h-full object-cover object-top transition-opacity duration-200 ${
            imgLoaded ? 'opacity-100' : 'opacity-0'
          } ${isCutout ? (isSquareCard ? 'scale-[1.04]' : 'scale-105') : ''}`}
        />
      </span>
    );
  }

  // Premium Custom SVG Football Kit / Monogram Crest Fallback
  return (
    <span
      data-testid="player-avatar-fallback"
      data-variant={variant}
      className={
        isSquareCard
          ? `relative flex items-center justify-center w-full h-full overflow-hidden select-none bg-gradient-to-b from-sky-600 to-blue-800 ${className}`
          : `relative inline-flex items-center justify-center shrink-0 rounded-full overflow-hidden select-none ring-1 ring-black/12 dark:ring-white/18 shadow-sm ${sizeClass} ${className}`
      }
      title={player?.name ?? 'Player'}
      aria-label={player?.name ?? 'Player'}
    >
      {renderKitSvg()}
    </span>
  );
};
