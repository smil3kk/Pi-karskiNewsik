import { isSafeExternalUrl, safeFetchBuffer } from './ssrfGuard.js';

const PHOTO_TIMEOUT_MS = 3500;
const PHOTO_MAX_BYTES = 5 * 1024 * 1024; // 5 MB
const ARTICLE_HTML_MAX_BYTES = 1024 * 1024; // 1 MB
const MIN_HD_PHOTO_BYTES = 2000;
const MIN_FALLBACK_PHOTO_BYTES = 400;

export interface ResolvePhotoOptions {
  sharpModule?: (typeof import('sharp'))['default'] | null;
  variant?: 'cover' | 'darkened';
  width?: number;
  height?: number;
  timeoutMs?: number;
}

/**
 * Rewrites known low-resolution RSS thumbnail URLs to high-resolution equivalents.
 */
export function upgradePhotoUrlToHd(rawUrl: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed || !isSafeExternalUrl(trimmed)) return trimmed;

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();

    // BBC iChef: /news/240/ or /ace/standard/480/ -> /1024/
    if (host.includes('bbci.co.uk') || host.includes('bbc.co.uk')) {
      parsed.pathname = parsed.pathname.replace(
        /\/(120|160|200|240|304|320|384|464|480|512|624|640|768|800)\//,
        '/1024/'
      );
      return parsed.toString();
    }

    // Sky Sports / 365dm thumbnails
    if (host.includes('365dm.com') || host.includes('skysports.com')) {
      parsed.pathname = parsed.pathname.replace(
        /\/\d{2,3}x\d{2,3}\//,
        '/1200x675/'
      );
      if (parsed.searchParams.has('width')) parsed.searchParams.set('width', '1200');
      if (parsed.searchParams.has('w')) parsed.searchParams.set('w', '1200');
      return parsed.toString();
    }

    // ESPN combiner / CDN resize params
    if (host.includes('espncdn.com') || host.includes('espn.com')) {
      if (parsed.searchParams.has('w')) parsed.searchParams.set('w', '1200');
      if (parsed.searchParams.has('h')) parsed.searchParams.set('h', '1200');
      if (parsed.pathname.includes('/combiner/i') && !parsed.searchParams.has('w')) {
        parsed.searchParams.set('w', '1200');
      }
      return parsed.toString();
    }

    // Guardian i.guim.co.uk width query param
    if (host.includes('guim.co.uk')) {
      if (parsed.searchParams.has('width')) parsed.searchParams.set('width', '1200');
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

function extractMetaImageFromHtml(html: string, baseUrl: string): string | null {
  const metaTagRe = /<meta\b[^>]*>/gi;
  const candidates: Array<{ priority: number; url: string }> = [];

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
      if (!isSafeExternalUrl(resolved)) continue;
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
  return candidates[0]?.url ?? null;
}

export async function extractOgImageFromArticleUrl(
  articleUrl?: string,
  timeoutMs = PHOTO_TIMEOUT_MS
): Promise<string | null> {
  const trimmed = (articleUrl || '').trim();
  if (!trimmed || !isSafeExternalUrl(trimmed)) return null;

  const fetched = await safeFetchBuffer(trimmed, {
    timeoutMs,
    maxBytes: ARTICLE_HTML_MAX_BYTES,
    expectImage: false,
    headers: {
      Accept: 'text/html,application/xhtml+xml,*/*;q=0.8',
    },
  });
  if (!fetched) return null;

  // Head tags appear early; limit regex scan to first 120 KB of HTML for speed
  const htmlSlice = fetched.buffer.subarray(0, 120_000).toString('utf8');
  return extractMetaImageFromHtml(htmlSlice, fetched.finalUrl || trimmed);
}

async function fetchImageCandidate(
  url: string,
  minBytes: number,
  timeoutMs = PHOTO_TIMEOUT_MS
): Promise<{ buffer: Buffer; contentType: string } | null> {
  if (!url || !isSafeExternalUrl(url)) return null;
  const fetched = await safeFetchBuffer(url, {
    timeoutMs,
    maxBytes: PHOTO_MAX_BYTES,
    expectImage: true,
  });
  if (!fetched || fetched.buffer.length < minBytes) return null;
  return { buffer: fetched.buffer, contentType: fetched.contentType };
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
 * SSRF-safe HD photo resolver:
 * 1. Upgrades known RSS thumbnails to HD and fetches via safeFetchBuffer.
 * 2. Falls back to original imageUrl if HD rewrite fails.
 * 3. If imageUrl is missing/fails/tiny, safely scrapes og:image / twitter:image from articleUrl.
 * 4. Returns a base64 data:image/... URI, or null so caller can render the dark stadium gradient.
 */
export async function resolveBestPhotoDataUri(
  imageUrl?: string,
  articleUrl?: string,
  opts?: ResolvePhotoOptions
): Promise<string | null> {
  const cleanImg = (imageUrl || '').trim();
  const cleanArticle = (articleUrl || '').trim();
  const timeoutMs =
    opts?.timeoutMs && Number.isFinite(opts.timeoutMs) && opts.timeoutMs > 0
      ? opts.timeoutMs
      : PHOTO_TIMEOUT_MS;

  // Attempt 1: Upgraded HD version of RSS imageUrl, then original imageUrl
  if (cleanImg && isSafeExternalUrl(cleanImg)) {
    const hdUrl = upgradePhotoUrlToHd(cleanImg);
    if (hdUrl && hdUrl !== cleanImg) {
      const hdHit = await fetchImageCandidate(hdUrl, MIN_HD_PHOTO_BYTES, timeoutMs);
      if (hdHit) {
        return encodePhotoDataUri(hdHit.buffer, hdHit.contentType, opts);
      }
    }

    const directHit = await fetchImageCandidate(cleanImg, MIN_HD_PHOTO_BYTES, timeoutMs);
    if (directHit) {
      return encodePhotoDataUri(directHit.buffer, directHit.contentType, opts);
    }
  }

  // Attempt 2: Pull og:image / twitter:image from articleUrl
  if (cleanArticle && isSafeExternalUrl(cleanArticle)) {
    const ogImg = await extractOgImageFromArticleUrl(cleanArticle, timeoutMs);
    if (ogImg) {
      const hdOg = upgradePhotoUrlToHd(ogImg);
      if (hdOg && hdOg !== ogImg) {
        const hdOgHit = await fetchImageCandidate(hdOg, MIN_FALLBACK_PHOTO_BYTES, timeoutMs);
        if (hdOgHit) {
          return encodePhotoDataUri(hdOgHit.buffer, hdOgHit.contentType, opts);
        }
      }
      const rawOgHit = await fetchImageCandidate(ogImg, MIN_FALLBACK_PHOTO_BYTES, timeoutMs);
      if (rawOgHit) {
        return encodePhotoDataUri(rawOgHit.buffer, rawOgHit.contentType, opts);
      }
    }
  }

  // Attempt 3: Accept smaller original imageUrl (e.g. club crest) rather than nothing if >= 400 B
  if (cleanImg && isSafeExternalUrl(cleanImg)) {
    const smallHit = await fetchImageCandidate(cleanImg, MIN_FALLBACK_PHOTO_BYTES, timeoutMs);
    if (smallHit) {
      return encodePhotoDataUri(smallHit.buffer, smallHit.contentType, opts);
    }
  }

  return null;
}
