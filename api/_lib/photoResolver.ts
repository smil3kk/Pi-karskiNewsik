import { isSafeExternalUrl, safeFetchBuffer } from './ssrfGuard.js';

const PHOTO_TIMEOUT_MS = 3500;
const PHOTO_MAX_BYTES = 5 * 1024 * 1024; // 5 MB
const ARTICLE_HTML_MAX_BYTES = 1024 * 1024; // 1 MB
const MIN_HD_PHOTO_BYTES = 2000;
const MIN_FALLBACK_PHOTO_BYTES = 1200;

export const MIN_HERO_PHOTO_WIDTH = 800;
export const MIN_BOX_THUMB_WIDTH = 360;

export interface ImageDimensions {
  width: number;
  height: number;
}

export interface ResolvePhotoOptions {
  sharpModule?: (typeof import('sharp'))['default'] | null;
  variant?: 'cover' | 'darkened';
  width?: number;
  height?: number;
  /** Minimum source image pixel width required to accept a photo (rejects blurry thumbnails). */
  minWidth?: number;
  timeoutMs?: number;
}

export interface ProbedPhotoResult {
  width: number;
  height: number;
  resolvedUrl: string;
}

/**
 * Pure-TS binary header reader extracting `{ width, height }` directly from a
 * downloaded JPEG, PNG, WebP, or GIF buffer without any native dependencies.
 */
export function readImageDimensions(buf: Buffer | Uint8Array): ImageDimensions | null {
  if (!buf || buf.length < 12) return null;
  const data = Buffer.isBuffer(buf) ? buf : Buffer.from(buf);

  // 1. PNG: 8-byte signature + IHDR chunk (width at offset 16, height at offset 20)
  if (
    data.length >= 24 &&
    data[0] === 0x89 &&
    data[1] === 0x50 &&
    data[2] === 0x4e &&
    data[3] === 0x47 &&
    data[4] === 0x0d &&
    data[5] === 0x0a &&
    data[6] === 0x1a &&
    data[7] === 0x0a &&
    data.toString('ascii', 12, 16) === 'IHDR'
  ) {
    const width = data.readUInt32BE(16);
    const height = data.readUInt32BE(20);
    if (width > 0 && height > 0) return { width, height };
    return null;
  }

  // 2. WebP: RIFF....WEBP followed by VP8 / VP8L / VP8X chunk
  if (
    data.length >= 30 &&
    data.toString('ascii', 0, 4) === 'RIFF' &&
    data.toString('ascii', 8, 12) === 'WEBP'
  ) {
    const chunk = data.toString('ascii', 12, 16);
    if (chunk === 'VP8X' && data.length >= 30) {
      const width = 1 + (data[24] | (data[25] << 8) | (data[26] << 16));
      const height = 1 + (data[27] | (data[28] << 8) | (data[29] << 16));
      if (width > 0 && height > 0) return { width, height };
      return null;
    }
    if (chunk === 'VP8 ' && data.length >= 30) {
      if (data[23] === 0x9d && data[24] === 0x01 && data[25] === 0x2a) {
        const width = data.readUInt16LE(26) & 0x3fff;
        const height = data.readUInt16LE(28) & 0x3fff;
        if (width > 0 && height > 0) return { width, height };
      }
      return null;
    }
    if (chunk === 'VP8L' && data.length >= 25 && data[20] === 0x2f) {
      const b0 = data[21];
      const b1 = data[22];
      const b2 = data[23];
      const b3 = data[24];
      const width = 1 + (((b1 & 0x3f) << 8) | b0);
      const height = 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6));
      if (width > 0 && height > 0) return { width, height };
      return null;
    }
  }

  // 3. JPEG: SOI (FF D8) followed by marker segments until SOF0..SOF15 (excluding DHT/JPG/DAC)
  if (data[0] === 0xff && data[1] === 0xd8) {
    let offset = 2;
    while (offset + 1 < data.length) {
      // Find next 0xFF marker prefix
      if (data[offset] !== 0xff) {
        offset += 1;
        continue;
      }
      while (offset < data.length && data[offset] === 0xff) {
        offset += 1;
      }
      if (offset >= data.length) break;

      const marker = data[offset];
      offset += 1;

      // EOI or SOS -> stop scanning headers
      if (marker === 0xd9 || marker === 0xda) break;
      // Standalone markers without length
      if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
        continue;
      }

      if (offset + 2 > data.length) break;
      const segLen = data.readUInt16BE(offset);
      if (segLen < 2 || offset + segLen > data.length) break;

      const isSof =
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf);
      if (isSof && offset + 7 <= data.length) {
        const height = data.readUInt16BE(offset + 3);
        const width = data.readUInt16BE(offset + 5);
        if (width > 0 && height > 0) return { width, height };
        return null;
      }

      offset += segLen;
    }
  }

  // 4. GIF87a / GIF89a
  if (
    data.length >= 10 &&
    (data.toString('ascii', 0, 6) === 'GIF87a' || data.toString('ascii', 0, 6) === 'GIF89a')
  ) {
    const width = data.readUInt16LE(6);
    const height = data.readUInt16LE(8);
    if (width > 0 && height > 0) return { width, height };
  }

  return null;
}

/**
 * Rewrites known low-resolution RSS thumbnail CDN URLs to high-resolution equivalents.
 */
export function upgradePhotoUrlToHd(rawUrl: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed || !isSafeExternalUrl(trimmed)) return trimmed;

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();

    // BBC iChef: /240/, /320/, /480/, /624/ -> /1024/ and /images/ic/240x135/ -> /images/ic/1024x576/
    if (host.includes('bbci.co.uk') || host.includes('bbc.co.uk')) {
      if (/\/images\/ic\/\d{2,3}x\d{2,3}\//i.test(parsed.pathname)) {
        parsed.pathname = parsed.pathname.replace(
          /\/images\/ic\/\d{2,3}x\d{2,3}\//i,
          '/images/ic/1024x576/'
        );
      } else {
        parsed.pathname = parsed.pathname.replace(
          /\/(120|160|200|240|304|320|384|464|480|512|624|640|768|800)\//,
          '/1024/'
        );
      }
      return parsed.toString();
    }

    // Guardian i.guim.co.uk: width=\d+ -> width=1200, quality=\d+ -> quality=85
    if (host.includes('guim.co.uk')) {
      if (parsed.searchParams.has('width')) {
        parsed.searchParams.set('width', '1200');
      }
      if (parsed.searchParams.has('quality')) {
        parsed.searchParams.set('quality', '85');
      }
      return parsed.toString();
    }

    // Sky Sports / 365dm thumbnails: upgrade small 384x216 / 480x270 / etc. -> 1600x900
    if (host.includes('365dm.com') || host.includes('skysports.com')) {
      parsed.pathname = parsed.pathname.replace(
        /\/(\d{2,4})x(\d{2,4})\//,
        (match, wStr: string) => {
          const w = Number.parseInt(wStr, 10);
          return Number.isFinite(w) && w < 1200 ? '/1600x900/' : match;
        }
      );
      if (parsed.searchParams.has('width')) parsed.searchParams.set('width', '1600');
      if (parsed.searchParams.has('w')) parsed.searchParams.set('w', '1600');
      return parsed.toString();
    }

    // ESPN combiner / CDN resize params: w=\d+ -> w=1200
    if (host.includes('espncdn.com') || host.includes('espn.com')) {
      if (parsed.searchParams.has('w')) {
        parsed.searchParams.set('w', '1200');
      }
      if (parsed.searchParams.has('h')) {
        const h = Number(parsed.searchParams.get('h'));
        if (Number.isFinite(h) && h > 0 && h < 800) {
          parsed.searchParams.delete('h');
        }
      }
      if (parsed.pathname.includes('/combiner/i') && !parsed.searchParams.has('w')) {
        parsed.searchParams.set('w', '1200');
      }
      return parsed.toString();
    }

    // Generic WordPress / news CMS resize suffixes (e.g. photo-300x200.jpg -> photo.jpg)
    if (/-\d{2,3}x\d{2,3}(?=\.(?:jpe?g|png|webp)$)/i.test(parsed.pathname)) {
      parsed.pathname = parsed.pathname.replace(
        /-\d{2,3}x\d{2,3}(?=\.(?:jpe?g|png|webp)$)/i,
        ''
      );
    }
    if (parsed.searchParams.has('w')) {
      const w = Number(parsed.searchParams.get('w'));
      if (Number.isFinite(w) && w > 0 && w < 900) {
        parsed.searchParams.set('w', '1200');
      }
    }
    if (parsed.searchParams.has('width')) {
      const w = Number(parsed.searchParams.get('width'));
      if (Number.isFinite(w) && w > 0 && w < 900) {
        parsed.searchParams.set('width', '1200');
      }
    }
    if (parsed.searchParams.has('resize')) {
      parsed.searchParams.set('resize', '1200,800');
    }

    const upgraded = parsed.toString();
    return isSafeExternalUrl(upgraded) ? upgraded : trimmed;
  } catch {
    return trimmed;
  }
}

function decodeHtmlAttr(raw: string): string {
  return raw
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .trim();
}

function extractMetaImagesFromHtml(html: string, baseUrl: string): string[] {
  const metaTagRe = /<meta\b[^>]*>/gi;
  const candidates: Array<{ priority: number; url: string }> = [];
  const seen = new Set<string>();

  let match: RegExpExecArray | null;
  while ((match = metaTagRe.exec(html)) !== null) {
    const tag = match[0];
    const propMatch =
      tag.match(/\b(?:property|name)\s*=\s*["']([^"']+)["']/i)?.[1]?.toLowerCase() || '';
    if (
      propMatch !== 'og:image' &&
      propMatch !== 'og:image:secure_url' &&
      propMatch !== 'twitter:image' &&
      propMatch !== 'twitter:image:src'
    ) {
      continue;
    }

    const contentMatch = tag.match(/\bcontent\s*=\s*["']([^"']+)["']/i)?.[1];
    if (!contentMatch) continue;

    const decoded = decodeHtmlAttr(contentMatch);
    if (!decoded || decoded.startsWith('data:')) continue;

    try {
      const resolved = new URL(decoded, baseUrl).toString();
      if (!isSafeExternalUrl(resolved) || seen.has(resolved)) continue;
      seen.add(resolved);
      const priority =
        propMatch === 'og:image:secure_url'
          ? 3
          : propMatch === 'og:image'
            ? 2
            : 1;
      candidates.push({ priority, url: resolved });
    } catch {
      // Ignore malformed meta URL
    }
  }

  candidates.sort((a, b) => b.priority - a.priority);
  return candidates.map((c) => c.url);
}

export async function extractOgImageFromArticleUrl(
  articleUrl?: string,
  timeoutMs = PHOTO_TIMEOUT_MS
): Promise<string | null> {
  const urls = await extractOgImagesFromArticleUrl(articleUrl, timeoutMs);
  return urls[0] ?? null;
}

async function extractOgImagesFromArticleUrl(
  articleUrl?: string,
  timeoutMs = PHOTO_TIMEOUT_MS
): Promise<string[]> {
  const trimmed = (articleUrl || '').trim();
  if (!trimmed || !isSafeExternalUrl(trimmed)) return [];

  const fetched = await safeFetchBuffer(trimmed, {
    timeoutMs,
    maxBytes: ARTICLE_HTML_MAX_BYTES,
    expectImage: false,
    headers: {
      Accept: 'text/html,application/xhtml+xml,*/*;q=0.8',
    },
  });
  if (!fetched) return [];

  // Head tags appear early; limit regex scan to first 120 KB of HTML for speed
  const htmlSlice = fetched.buffer.subarray(0, 120_000).toString('utf8');
  return extractMetaImagesFromHtml(htmlSlice, fetched.finalUrl || trimmed);
}

interface CheckedImageCandidate {
  buffer: Buffer;
  contentType: string;
  url: string;
  dimensions: ImageDimensions | null;
}

async function fetchImageCandidate(
  url: string,
  minBytes: number,
  timeoutMs = PHOTO_TIMEOUT_MS
): Promise<CheckedImageCandidate | null> {
  if (!url || !isSafeExternalUrl(url)) return null;
  const fetched = await safeFetchBuffer(url, {
    timeoutMs,
    maxBytes: PHOTO_MAX_BYTES,
    expectImage: true,
  });
  if (!fetched || fetched.buffer.length < minBytes) return null;
  const dimensions = readImageDimensions(fetched.buffer);
  return {
    buffer: fetched.buffer,
    contentType: fetched.contentType,
    url: fetched.finalUrl || url,
    dimensions,
  };
}

function meetsMinWidth(candidate: CheckedImageCandidate | null, minWidth: number): boolean {
  if (!candidate) return false;
  if (minWidth <= 0) return true;
  if (!candidate.dimensions) return false;
  return candidate.dimensions.width >= minWidth;
}

async function resolveQualifiedImageCandidate(
  imageUrl?: string,
  articleUrl?: string,
  opts?: { minWidth?: number; timeoutMs?: number }
): Promise<CheckedImageCandidate | null> {
  const cleanImg = (imageUrl || '').trim();
  const cleanArticle = (articleUrl || '').trim();
  const minWidth =
    opts?.minWidth !== undefined && Number.isFinite(opts.minWidth)
      ? Math.max(0, opts.minWidth)
      : MIN_BOX_THUMB_WIDTH;
  const timeoutMs =
    opts?.timeoutMs && Number.isFinite(opts.timeoutMs) && opts.timeoutMs > 0
      ? opts.timeoutMs
      : PHOTO_TIMEOUT_MS;

  const attempted = new Set<string>();
  const tryUrl = async (url: string, minBytes: number): Promise<CheckedImageCandidate | null> => {
    if (!url || attempted.has(url) || !isSafeExternalUrl(url)) return null;
    attempted.add(url);
    return fetchImageCandidate(url, minBytes, timeoutMs);
  };

  // Attempt 1: Auto-upgraded HD CDN version of RSS imageUrl, then direct imageUrl
  if (cleanImg && isSafeExternalUrl(cleanImg)) {
    const hdUrl = upgradePhotoUrlToHd(cleanImg);
    if (hdUrl && hdUrl !== cleanImg) {
      const hdHit = await tryUrl(hdUrl, MIN_HD_PHOTO_BYTES);
      if (meetsMinWidth(hdHit, minWidth)) {
        return hdHit;
      }
    }

    const directHit = await tryUrl(cleanImg, MIN_HD_PHOTO_BYTES);
    if (meetsMinWidth(directHit, minWidth)) {
      return directHit;
    }
  }

  // Attempt 2: ALWAYS check article's og:image / twitter:image when RSS thumbnail is missing, failed, or too small
  if (cleanArticle && isSafeExternalUrl(cleanArticle)) {
    const ogUrls = await extractOgImagesFromArticleUrl(cleanArticle, timeoutMs);
    for (const ogImg of ogUrls.slice(0, 2)) {
      const hdOg = upgradePhotoUrlToHd(ogImg);
      if (hdOg && hdOg !== ogImg) {
        const hdOgHit = await tryUrl(hdOg, MIN_FALLBACK_PHOTO_BYTES);
        if (meetsMinWidth(hdOgHit, minWidth)) {
          return hdOgHit;
        }
      }
      const rawOgHit = await tryUrl(ogImg, MIN_FALLBACK_PHOTO_BYTES);
      if (meetsMinWidth(rawOgHit, minWidth)) {
        return rawOgHit;
      }
    }
  }

  // Reject low-res photos strictly when none meet minWidth
  return null;
}

/**
 * Probes an article's RSS thumbnail (upgraded to HD) and og:image fallback to verify
 * real pixel dimensions (`>= minWidth`), returning the sharpest verified URL & size.
 */
export async function probePhotoDimensions(
  imageUrl?: string,
  articleUrl?: string,
  opts?: { minWidth?: number; timeoutMs?: number }
): Promise<ProbedPhotoResult | null> {
  const minWidth = opts?.minWidth ?? MIN_HERO_PHOTO_WIDTH;
  const hit = await resolveQualifiedImageCandidate(imageUrl, articleUrl, {
    minWidth,
    timeoutMs: opts?.timeoutMs ?? 2400,
  });
  if (!hit || !hit.dimensions) return null;
  return {
    width: hit.dimensions.width,
    height: hit.dimensions.height,
    resolvedUrl: hit.url,
  };
}

async function encodePhotoDataUri(
  rawBuf: Buffer,
  contentType: string,
  opts?: ResolvePhotoOptions
): Promise<string | null> {
  const width = opts?.width ?? 1080;
  const height = opts?.height ?? 1350;
  const variant = opts?.variant ?? 'cover';

  if (opts?.sharpModule) {
    try {
      let pipeline = opts.sharpModule(rawBuf).resize(width, height, {
        fit: 'cover',
        position: 'top',
      });
      if (variant === 'darkened') {
        pipeline = pipeline.blur(8).modulate({ brightness: 0.42, saturation: 0.78 });
      }
      const normalized = await pipeline.jpeg({ quality: 88, progressive: true }).toBuffer();
      return `data:image/jpeg;base64,${normalized.toString('base64')}`;
    } catch {
      // Fall through to raw base64 if sharp decode fails
    }
  }

  const normalizedMime =
    contentType === 'image/jpg'
      ? 'image/jpeg'
      : contentType.startsWith('image/')
        ? contentType
        : 'image/jpeg';
  return `data:${normalizedMime};base64,${rawBuf.toString('base64')}`;
}

/**
 * SSRF-safe HD photo resolver with real pixel-dimension verification:
 * 1. Upgrades known RSS thumbnail CDN URLs to HD and checks real JPEG/PNG/WebP header dimensions.
 * 2. If RSS thumbnail fails or is below `minWidth` (800px for Slide 1 hero, 360px for Slides 2-3),
 *    fetches the article's high-res `og:image` / `twitter:image` and checks its real dimensions.
 * 3. Rejects blurry/low-res images cleanly (returns `null`) so callers render crisp club graphics.
 */
export async function resolveBestPhotoDataUri(
  imageUrl?: string,
  articleUrl?: string,
  opts?: ResolvePhotoOptions
): Promise<string | null> {
  const defaultMinWidth =
    opts?.width !== undefined && opts.width >= 800
      ? MIN_HERO_PHOTO_WIDTH
      : MIN_BOX_THUMB_WIDTH;
  const minWidth = opts?.minWidth !== undefined ? opts.minWidth : defaultMinWidth;

  const qualified = await resolveQualifiedImageCandidate(imageUrl, articleUrl, {
    minWidth,
    timeoutMs: opts?.timeoutMs,
  });
  if (!qualified) return null;

  return encodePhotoDataUri(qualified.buffer, qualified.contentType, opts);
}
