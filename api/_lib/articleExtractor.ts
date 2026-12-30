import { stripAllHtml } from './htmlSanitizer.js';
import { assertSafeExternalUrl, safeFetchBuffer } from './ssrfGuard.js';
import {
  ensurePolishBatch,
  isClearlyPolish,
  normalizePolishFootballPhrases,
} from './translatePl.js';

export interface ExtractedArticleBlock {
  type: 'paragraph' | 'subheading' | 'quote';
  text: string;
}

export interface ExtractedArticleData {
  headline?: string;
  lead?: string;
  paragraphs: string[];
  subheadings: string[];
  blocks: ExtractedArticleBlock[];
  hdImage?: string;
  author?: string;
  datePublished?: string;
  extractionMethod: 'jsonld' | 'semantic' | 'hybrid' | 'none';
}

export interface ArticleExtractApiPayload {
  ok: boolean;
  cached?: boolean;
  url: string;
  finalUrl?: string;
  headline?: string;
  lead?: string;
  paragraphs: string[];
  subheadings: string[];
  blocks: ExtractedArticleBlock[];
  hdImage?: string;
  author?: string;
  datePublished?: string;
  readingMinutes?: number;
  language?: 'pl' | 'foreign';
  translated?: boolean;
  extractionMethod?: 'jsonld' | 'semantic' | 'hybrid' | 'none';
  error?: string;
}

const ARTICLE_FETCH_TIMEOUT_MS = 4500;
const ARTICLE_MAX_BYTES = Math.floor(2.5 * 1024 * 1024); // 2.5 MB
const ARTICLE_CACHE_MAX_ENTRIES = 200;
const ARTICLE_CACHE_TTL_MS = 30 * 60 * 1000; // 30 min
const MAX_EXTRACTED_BLOCKS = 28;
const MIN_PARAGRAPH_CHARS = 25;

interface CacheEntry {
  fetchedAt: number;
  payload: ArticleExtractApiPayload;
}

const articleMemoryCache = new Map<string, CacheEntry>();
const articleInFlight = new Map<
  string,
  Promise<{ status: number; payload: ArticleExtractApiPayload }>
>();

const STRIP_WHOLE_TAGS = new Set([
  'script',
  'style',
  'noscript',
  'svg',
  'nav',
  'header',
  'footer',
  'aside',
  'form',
  'iframe',
  'template',
  'dialog',
  'menu',
  'figcaption',
  'button',
  'select',
]);

const JUNK_CONTAINER_TAGS = new Set([
  'div',
  'section',
  'aside',
  'ul',
  'ol',
  'figure',
  'p',
  'span',
]);

const JUNK_ATTR_RE =
  /(?:cookie|consent|gdpr|rodo|advert|adslot|adsense|ad[-_]?box|ad[-_]?container|ad[-_]?wrapper|ad[-_]?unit|banner[-_]?ad|promo|newsletter|related|read[-_]?also|read[-_]?more|czytaj[-_]?takze|zobacz[-_]?takze|polecamy|sidebar|comments?|komentarz|disqus|share|social|paywall|subscribe|subscription|outbrain|taboola|most[-_]?read|recommended|widget|breadcrumb|pagination|tag[-_]?list|tags[-_]?list|author[-_]?bio)/i;

const SAFE_LAYOUT_MODIFIER_RE =
  /\b(?:has|with|no|without|is|layout|page|body)[-_](?:sidebar|comments?|cookie|consent|social|share|paywall|promo|related)\b/i;

const JUNK_LINE_START_RE =
  /^(?:czytaj\s+(?:tak[żz]e|r[oó]wnie[żz]|wi[eę]cej|te[żz])|zobacz\s+(?:tak[żz]e|r[oó]wnie[żz]|te[żz]|wi[eę]cej)|przeczytaj\s+(?:tak[żz]e|r[oó]wnie[żz])|sprawd[źz]\s+(?:tak[żz]e|r[oó]wnie[żz])|polecamy|nie\s+przegap|wi[eę]cej\s+na\s+ten\s+temat|reklama|materia[łl]\s+sponsorowany|artyku[łl]\s+sponsorowany|wsp[oó][łl]praca\s+reklamowa|advertisement|sponsored|zapisz\s+si[eę]\s+(?:do|na)\s+newsletter|do[łl][aą]cz\s+do\s+nas|obserwuj\s+nas|polub\s+nas|[śs]led[źz]\s+nas|udost[eę]pnij|dodaj\s+komentarz|sign\s+up\s+(?:to|for)|subscribe\s+to|follow\s+us\s+on|share\s+this|related\s+topics?|more\s+on\s+this\s+story|read\s+more\s*:|watch\s*:|listen\s*:|download\s+the|all\s+rights\s+reserved|copyright\s*©?|cookies?|cookie\s+settings|accept\s+(?:all\s+)?cookies|privacy\s+policy|polityka\s+prywatno[śs]ci|pliki\s+cookie|ustawienia\s+prywatno[śs]ci|wykorzystujemy\s+pliki\s+cookie|ta\s+strona\s+(?:korzysta|u[żz]ywa)\s+z\s+plik[oó]w\s+cookie|image\s+(?:source|caption)|media\s+caption)(?=$|[\s:.,!?–—\-])/i;

const JUNK_LINE_CONTAINS_RE =
  /(?:zapisz\s+si[eę]\s+(?:do|na)\s+newsletter|sign\s+up\s+(?:to|for)\s+(?:our\s+)?newsletter|follow\s+us\s+on\s+(?:twitter|x|facebook|instagram|tiktok)|wykorzystujemy\s+pliki\s+cookie|akceptuj[eę]\s+wszystkie\s+pliki\s+cookie|we\s+use\s+cookies\s+to\s+improve|please\s+disable\s+your\s+ad\s*blocker|wy[łl][aą]cz\s+adblock|aby\s+czyta[cć]\s+dalej[,\s]+(?:zaloguj|wykup|subskrybuj)|to\s+continue\s+reading[,\s]+(?:subscribe|sign\s+in|log\s+in))/i;

const SUBHEADING_JUNK_RE =
  /^(?:czytaj\s+(?:tak[żz]e|r[oó]wnie[żz]|wi[eę]cej)|zobacz\s+(?:tak[żz]e|r[oó]wnie[żz]|te[żz])|polecamy|reklama|komentarze|tagi|udost[eę]pnij|newsletter|related\s+(?:stories|topics|articles|news)|more\s+(?:on\s+this\s+story|stories|football|news)|most\s+read|top\s+stories|latest\s+news|follow\s+us|share|comments?)$/i;

const PHOTO_CREDIT_LINE_RE =
  /^(?:fot\.?|foto|zdj[eę]cie|źr[oó]d[łl]o|source|credit|getty\s+images|reuters|ap\s+photo|pap)\s*[:/\-]/i;

const POLISH_DIACRITICS_GLOBAL_RE = /[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/g;
const POLISH_ARTICLE_WORDS_RE =
  /(?:^|[^\p{L}])(się|oraz|przez|piłkarz\p{L}*|klub\p{L}*|mecz\p{L}*|bramk\p{L}*|trener\p{L}*|sezon\p{L}*|kontrakt\p{L}*|transfer\p{L}*|będzie|może|tylko|przed|któr\p{L}+|jego|tego|jest|są|nie|dla|przy|nad|pod|już|także|również|według|oficjalnie|spotkani\p{L}+|zawodnik\p{L}*|drużyn\p{L}*|rozgrywk\p{L}*|kibic\p{L}*)(?=$|[^\p{L}])/giu;
const ENGLISH_ARTICLE_WORDS_RE =
  /\b(the|with|from|after|their|will|have|has|been|were|was|that|this|into|over|says|said|could|would|should|against|ahead|about|during|before|between|manager|striker|midfielder|defender|goalkeeper|confirmed|reports|league|season|contract|transfer)\b/gi;

function resolveUrlSafe(candidate: string | undefined, baseUrl?: string): string | undefined {
  if (!candidate || typeof candidate !== 'string') return undefined;
  const trimmed = candidate.trim();
  if (!trimmed || trimmed.startsWith('data:')) return undefined;
  try {
    const resolved = baseUrl ? new URL(trimmed, baseUrl).toString() : new URL(trimmed).toString();
    if (!/^https?:\/\//i.test(resolved)) return undefined;
    if (/spacer|pixel|1x1|blank\.gif|default[-_]?avatar|favicon/i.test(resolved)) return undefined;
    return resolved;
  } catch {
    return undefined;
  }
}

function getMetaContent(html: string, names: string[]): string | undefined {
  const lowerNames = new Set(names.map((n) => n.toLowerCase()));
  const metaRe = /<meta\b([^>]+)>/gi;
  let match: RegExpExecArray | null;
  while ((match = metaRe.exec(html)) !== null) {
    const attrs = match[1];
    const keyMatch = attrs.match(/(?:property|name)\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i);
    const key = (keyMatch?.[1] || keyMatch?.[2] || keyMatch?.[3] || '').trim().toLowerCase();
    if (!key || !lowerNames.has(key)) continue;
    const contentMatch = attrs.match(/content\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    const value = (contentMatch?.[1] ?? contentMatch?.[2] ?? '').trim();
    if (value) return value;
  }
  return undefined;
}

function decodeHtmlBuffer(buffer: Buffer, contentType: string): string {
  const headerCharset = contentType.match(/charset\s*=\s*["']?([a-z0-9_-]+)/i)?.[1];
  const headAscii = buffer.subarray(0, 1024).toString('latin1');
  const metaCharset = headAscii.match(/charset\s*=\s*["']?([a-z0-9_-]+)/i)?.[1];
  const declared = (headerCharset || metaCharset || '').toLowerCase();
  if (declared && declared !== 'utf-8' && declared !== 'utf8') {
    try {
      return new TextDecoder(declared).decode(buffer);
    } catch {
      // Fallback to UTF-8
    }
  }
  return buffer.toString('utf8');
}

function isBoilerplateLine(text: string): boolean {
  const clean = text.trim();
  if (clean.length < MIN_PARAGRAPH_CHARS) return true;
  if (JUNK_LINE_START_RE.test(clean)) return true;
  if (JUNK_LINE_CONTAINS_RE.test(clean)) return true;
  if (clean.length < 90 && PHOTO_CREDIT_LINE_RE.test(clean)) return true;
  // Reject lines that are just URLs, handles, or pipe-separated nav breadcrumbs
  if (/^https?:\/\/\S+$/i.test(clean)) return true;
  if ((clean.match(/\|/g)?.length ?? 0) >= 3 && clean.length < 120) return true;
  // Reject lines with very low alphabetic ratio (e.g. score tables / timestamps)
  const alphaCount = (clean.match(/[\p{L}]/gu)?.length ?? 0);
  if (alphaCount < 14 || alphaCount / clean.length < 0.45) return true;
  return false;
}

function isBoilerplateSubheading(text: string): boolean {
  const clean = text.trim();
  if (clean.length < 4 || clean.length > 140) return true;
  if (SUBHEADING_JUNK_RE.test(clean)) return true;
  if (JUNK_LINE_START_RE.test(clean)) return true;
  if (JUNK_LINE_CONTAINS_RE.test(clean)) return true;
  return false;
}

function normalizeForDedupe(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitLongWallOfText(text: string): string[] {
  const clean = stripAllHtml(text);
  if (!clean) return [];
  if (clean.length <= 420) return [clean];

  const sentences = clean
    .split(/(?<=[.!?])\s+(?=[A-ZĄĆĘŁŃÓŚŹŻ„"0-9])/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (sentences.length < 4) return [clean];

  const grouped: string[] = [];
  let bucket: string[] = [];
  let bucketLen = 0;

  for (const sentence of sentences) {
    bucket.push(sentence);
    bucketLen += sentence.length;
    if (bucket.length >= 3 || (bucket.length >= 2 && bucketLen >= 240)) {
      grouped.push(bucket.join(' '));
      bucket = [];
      bucketLen = 0;
    }
  }
  if (bucket.length > 0) {
    if (grouped.length > 0 && bucket.join(' ').length < 60) {
      grouped[grouped.length - 1] = `${grouped[grouped.length - 1]} ${bucket.join(' ')}`;
    } else {
      grouped.push(bucket.join(' '));
    }
  }
  return grouped;
}

function extractImageFromJsonLdNode(node: unknown, baseUrl?: string): string | undefined {
  if (!node) return undefined;
  if (typeof node === 'string') return resolveUrlSafe(node, baseUrl);
  if (Array.isArray(node)) {
    let bestUrl: string | undefined;
    let bestWidth = -1;
    for (const entry of node) {
      if (typeof entry === 'string') {
        const resolved = resolveUrlSafe(entry, baseUrl);
        if (resolved && !bestUrl) bestUrl = resolved;
      } else if (entry && typeof entry === 'object') {
        const obj = entry as { url?: unknown; contentUrl?: unknown; width?: unknown };
        const resolved = resolveUrlSafe(
          typeof obj.url === 'string'
            ? obj.url
            : typeof obj.contentUrl === 'string'
              ? obj.contentUrl
              : undefined,
          baseUrl
        );
        const width = typeof obj.width === 'number' ? obj.width : Number(obj.width || 0);
        if (resolved && (width > bestWidth || !bestUrl)) {
          bestUrl = resolved;
          bestWidth = Number.isFinite(width) ? width : 0;
        }
      }
    }
    return bestUrl;
  }
  if (typeof node === 'object') {
    const obj = node as { url?: unknown; contentUrl?: unknown };
    return resolveUrlSafe(
      typeof obj.url === 'string'
        ? obj.url
        : typeof obj.contentUrl === 'string'
          ? obj.contentUrl
          : undefined,
      baseUrl
    );
  }
  return undefined;
}

function extractAuthorFromJsonLdNode(node: unknown): string | undefined {
  if (!node) return undefined;
  if (typeof node === 'string') {
    const clean = stripAllHtml(node);
    return clean.length >= 2 && clean.length <= 80 ? clean : undefined;
  }
  if (Array.isArray(node)) {
    const names = node
      .map((item) => extractAuthorFromJsonLdNode(item))
      .filter((n): n is string => Boolean(n));
    return names.length > 0 ? names.slice(0, 2).join(', ') : undefined;
  }
  if (typeof node === 'object') {
    const name = (node as { name?: unknown }).name;
    if (typeof name === 'string') {
      const clean = stripAllHtml(name);
      return clean.length >= 2 && clean.length <= 80 ? clean : undefined;
    }
  }
  return undefined;
}

interface JsonLdExtraction {
  headline?: string;
  lead?: string;
  paragraphs: string[];
  hdImage?: string;
  author?: string;
  datePublished?: string;
}

function isArticleSchemaType(rawType: unknown): boolean {
  const types = Array.isArray(rawType) ? rawType : [rawType];
  return types.some(
    (t) =>
      typeof t === 'string' &&
      /^(?:NewsArticle|Article|ReportageNewsArticle|BlogPosting|SportsArticle|AnalysisNewsArticle)$/i.test(
        t.trim()
      )
  );
}

function extractFromJsonLd(html: string, baseUrl?: string): JsonLdExtraction {
  const result: JsonLdExtraction = { paragraphs: [] };
  const scriptRe =
    /<script\b[^>]*type\s*=\s*(?:"application\/ld\+json[^"]*"|'application\/ld\+json[^']*'|application\/ld\+json)[^>]*>([\s\S]*?)<\/script>/gi;

  const candidates: Array<Record<string, unknown>> = [];
  const collectNodes = (value: unknown) => {
    if (!value) return;
    if (Array.isArray(value)) {
      for (const item of value) collectNodes(item);
      return;
    }
    if (typeof value !== 'object') return;
    const obj = value as Record<string, unknown>;
    if (isArticleSchemaType(obj['@type'])) {
      candidates.push(obj);
    }
    if (Array.isArray(obj['@graph'])) {
      collectNodes(obj['@graph']);
    }
    if (obj.mainEntity && typeof obj.mainEntity === 'object') {
      collectNodes(obj.mainEntity);
    }
  };

  let match: RegExpExecArray | null;
  while ((match = scriptRe.exec(html)) !== null) {
    const rawJson = match[1]
      .replace(/^\s*<!--/, '')
      .replace(/-->\s*$/, '')
      .trim();
    if (!rawJson) continue;
    try {
      const parsed: unknown = JSON.parse(rawJson);
      collectNodes(parsed);
    } catch {
      // Ignore malformed JSON-LD script blocks
    }
  }

  let bestBodyParagraphs: string[] = [];

  for (const node of candidates) {
    if (!result.headline && typeof node.headline === 'string') {
      const h = stripAllHtml(node.headline);
      if (h.length >= 6) result.headline = h;
    }
    if (!result.lead && typeof node.description === 'string') {
      const d = stripAllHtml(node.description);
      if (d.length >= MIN_PARAGRAPH_CHARS && !isBoilerplateLine(d)) result.lead = d;
    }
    if (!result.hdImage) {
      result.hdImage = extractImageFromJsonLdNode(node.image ?? node.thumbnailUrl, baseUrl);
    }
    if (!result.author) {
      result.author = extractAuthorFromJsonLdNode(node.author);
    }
    if (!result.datePublished && typeof node.datePublished === 'string') {
      result.datePublished = node.datePublished.trim();
    }

    const rawBody = Array.isArray(node.articleBody)
      ? node.articleBody.filter((x): x is string => typeof x === 'string').join('\n\n')
      : typeof node.articleBody === 'string'
        ? node.articleBody
        : '';

    if (rawBody.trim()) {
      const rawChunks = /<(?:p|br|div)\b/i.test(rawBody)
        ? rawBody.split(/<\/p\s*>|<br\s*\/?>|\r?\n{2,}/i)
        : rawBody.split(/\r?\n+/);

      const cleanedChunks: string[] = [];
      for (const chunk of rawChunks) {
        const cleaned = stripAllHtml(chunk);
        if (!cleaned) continue;
        const expanded =
          rawChunks.length <= 2 ? splitLongWallOfText(cleaned) : [cleaned];
        for (const p of expanded) {
          if (!isBoilerplateLine(p)) {
            cleanedChunks.push(p);
          }
        }
      }

      if (cleanedChunks.length > bestBodyParagraphs.length) {
        bestBodyParagraphs = cleanedChunks;
      }
    }
  }

  result.paragraphs = deduplicateParagraphs(bestBodyParagraphs).slice(0, MAX_EXTRACTED_BLOCKS);
  return result;
}

/**
 * Finds the end index (exclusive) of the matching closing tag for an opening tag
 * whose `>` is at `openTagEndIndex - 1`. Handles nested tags of the same name.
 */
function findMatchingClosingTagEnd(
  html: string,
  tagName: string,
  openTagEndIndex: number
): number {
  const lowerTag = tagName.toLowerCase();
  const tokenRe = new RegExp(`<(\\/)?${lowerTag}(?=[\\s/>])[^>]*>`, 'gi');
  tokenRe.lastIndex = openTagEndIndex;
  let depth = 1;
  let m: RegExpExecArray | null;

  while ((m = tokenRe.exec(html)) !== null) {
    const full = m[0];
    const isClose = Boolean(m[1]);
    const isSelfClosing = !isClose && /\/\s*>$/.test(full);
    if (isSelfClosing) continue;
    depth += isClose ? -1 : 1;
    if (depth === 0) {
      return m.index + full.length;
    }
  }
  return html.length;
}

/**
 * Strips complete balanced HTML elements for unwanted structural tags
 * (`script`, `style`, `nav`, `header`, `footer`, `aside`, `form`, etc.).
 */
function stripUnwantedTags(html: string): string {
  // Fast pass for raw-text elements whose interiors can contain `<` chars (script/style/noscript/svg/template)
  let cleaned = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|svg|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ');

  const openTagRe = /<([a-z][a-z0-9-]*)\b([^>]*)>/gi;
  let out = '';
  let cursor = 0;
  let m: RegExpExecArray | null;

  while ((m = openTagRe.exec(cleaned)) !== null) {
    const tag = m[1].toLowerCase();
    const attrs = m[2] || '';
    const isSelfClosing = /\/\s*$/.test(attrs);
    const openStart = m.index;
    const openEnd = m.index + m[0].length;

    const shouldStripByTag = STRIP_WHOLE_TAGS.has(tag);
    let shouldStripByAttr = false;

    if (!shouldStripByTag && JUNK_CONTAINER_TAGS.has(tag) && attrs) {
      const idClassAttr = attrs.match(
        /(?:class|id|role|data-testid|data-component|aria-label)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi
      );
      if (idClassAttr) {
        const joined = idClassAttr.join(' ');
        if (
          JUNK_ATTR_RE.test(joined) &&
          !SAFE_LAYOUT_MODIFIER_RE.test(joined) &&
          !/itemprop\s*=\s*["']?articleBody/i.test(attrs)
        ) {
          shouldStripByAttr = true;
        }
      }
    }

    if (!shouldStripByTag && !shouldStripByAttr) {
      continue;
    }

    if (isSelfClosing) {
      out += cleaned.slice(cursor, openStart) + ' ';
      cursor = openEnd;
      continue;
    }

    const closeEnd = findMatchingClosingTagEnd(cleaned, tag, openEnd);

    // Guard: never delete a container that wraps the main <article>, <main>, or articleBody
    if (shouldStripByAttr) {
      const inner = cleaned.slice(openEnd, closeEnd);
      if (
        /<(?:article|main)\b/i.test(inner) ||
        /itemprop\s*=\s*["']?articleBody/i.test(inner)
      ) {
        continue;
      }
    }

    out += cleaned.slice(cursor, openStart) + ' ';
    cursor = closeEnd;
    openTagRe.lastIndex = closeEnd;
  }

  out += cleaned.slice(cursor);
  return out;
}

function collectElementsByTag(html: string, tagName: string): string[] {
  const results: string[] = [];
  const openRe = new RegExp(`<${tagName}\\b[^>]*>`, 'gi');
  let m: RegExpExecArray | null;
  while ((m = openRe.exec(html)) !== null) {
    const openEnd = m.index + m[0].length;
    if (/\/\s*>$/.test(m[0])) continue;
    const closeEnd = findMatchingClosingTagEnd(html, tagName, openEnd);
    results.push(html.slice(m.index, closeEnd));
    openRe.lastIndex = closeEnd;
  }
  return results;
}

function collectElementsByAttr(html: string, attrRe: RegExp): string[] {
  const results: string[] = [];
  const openRe = /<([a-z][a-z0-9-]*)\b([^>]*)>/gi;
  let m: RegExpExecArray | null;
  while ((m = openRe.exec(html)) !== null) {
    const tag = m[1].toLowerCase();
    const attrs = m[2] || '';
    if (!attrRe.test(attrs)) continue;
    if (/\/\s*$/.test(attrs)) continue;
    const openEnd = m.index + m[0].length;
    const closeEnd = findMatchingClosingTagEnd(html, tag, openEnd);
    results.push(html.slice(m.index, closeEnd));
    openRe.lastIndex = closeEnd;
  }
  return results;
}

function scoreHtmlContainer(fragment: string): number {
  const pMatches = fragment.match(/<p\b[^>]*>[\s\S]*?<\/p\s*>/gi) || [];
  let textScore = 0;
  let validParagraphs = 0;

  for (const rawP of pMatches) {
    const cleaned = stripAllHtml(rawP);
    if (isBoilerplateLine(cleaned)) continue;
    // Penalize link-heavy paragraphs (e.g. related article link lists)
    const linkMatches = rawP.match(/<a\b[^>]*>[\s\S]*?<\/a\s*>/gi) || [];
    const linkTextLen = linkMatches.reduce((sum, a) => sum + stripAllHtml(a).length, 0);
    const linkRatio = cleaned.length > 0 ? linkTextLen / cleaned.length : 1;
    if (linkRatio > 0.72 && cleaned.length < 140) continue;

    validParagraphs += 1;
    textScore += Math.min(cleaned.length, 450) * (1 - Math.min(linkRatio, 0.5) * 0.5);
  }

  return validParagraphs >= 2 ? textScore + validParagraphs * 40 : textScore * 0.6;
}

function selectBestMainContainer(cleanedHtml: string): string {
  // 1. Explicit schema.org itemprop="articleBody"
  const articleBodyNodes = collectElementsByAttr(
    cleanedHtml,
    /itemprop\s*=\s*(?:"articleBody"|'articleBody'|articleBody\b)/i
  );
  if (articleBodyNodes.length > 0) {
    const best = articleBodyNodes.sort((a, b) => scoreHtmlContainer(b) - scoreHtmlContainer(a))[0];
    if (scoreHtmlContainer(best) >= 120) return best;
  }

  // 2. Semantic <article>
  const articles = collectElementsByTag(cleanedHtml, 'article');
  if (articles.length > 0) {
    const best = articles.sort((a, b) => scoreHtmlContainer(b) - scoreHtmlContainer(a))[0];
    if (scoreHtmlContainer(best) >= 120) return best;
  }

  // 3. Semantic <main>
  const mains = collectElementsByTag(cleanedHtml, 'main');
  if (mains.length > 0) {
    const best = mains.sort((a, b) => scoreHtmlContainer(b) - scoreHtmlContainer(a))[0];
    if (scoreHtmlContainer(best) >= 120) return best;
  }

  // 4. Highest paragraph-density <div> or <section>
  const candidateBlocks = [
    ...collectElementsByTag(cleanedHtml, 'div'),
    ...collectElementsByTag(cleanedHtml, 'section'),
  ];
  let bestDiv = '';
  let bestScore = 0;
  for (const candidate of candidateBlocks) {
    const score = scoreHtmlContainer(candidate);
    if (score > bestScore) {
      bestScore = score;
      bestDiv = candidate;
    }
  }
  if (bestDiv && bestScore >= 120) {
    return bestDiv;
  }

  // 5. Fallback to <body> or full cleaned fragment
  const bodies = collectElementsByTag(cleanedHtml, 'body');
  return bodies[0] || cleanedHtml;
}

function extractBlocksFromContainer(containerHtml: string): ExtractedArticleBlock[] {
  const blocks: ExtractedArticleBlock[] = [];
  const seen = new Set<string>();

  const pushBlock = (type: ExtractedArticleBlock['type'], rawInner: string) => {
    const clean = stripAllHtml(rawInner);
    if (!clean) return;

    if (type === 'subheading') {
      if (isBoilerplateSubheading(clean)) return;
      const norm = normalizeForDedupe(clean);
      if (!norm || seen.has(norm)) return;
      seen.add(norm);
      blocks.push({ type: 'subheading', text: clean });
      return;
    }

    if (isBoilerplateLine(clean)) return;

    // Skip link-list paragraphs (e.g. a <p> containing mostly an anchor link to another story)
    if (type === 'paragraph') {
      const linkMatches = rawInner.match(/<a\b[^>]*>[\s\S]*?<\/a\s*>/gi) || [];
      const linkTextLen = linkMatches.reduce((sum, a) => sum + stripAllHtml(a).length, 0);
      if (clean.length < 130 && linkTextLen / clean.length > 0.78) return;
    }

    const norm = normalizeForDedupe(clean);
    if (!norm || seen.has(norm)) return;
    seen.add(norm);
    blocks.push({ type, text: clean });
  };

  // Walk block elements in document order: h2, h3, h4, blockquote, p
  const openBlockRe = /<(h[2-4]|blockquote|p)\b([^>]*)>/gi;
  let m: RegExpExecArray | null;

  while ((m = openBlockRe.exec(containerHtml)) !== null) {
    const tag = m[1].toLowerCase();
    const attrs = m[2] || '';
    if (/\/\s*$/.test(attrs)) continue;
    const openEnd = m.index + m[0].length;
    const closeEnd = findMatchingClosingTagEnd(containerHtml, tag, openEnd);
    const closeTagLen = tag.length + 3; // </tag>
    const innerEnd = Math.max(openEnd, closeEnd - closeTagLen);
    const inner = containerHtml.slice(openEnd, innerEnd);

    if (tag === 'blockquote') {
      pushBlock('quote', inner);
      // Advance past blockquote so nested <p> inside blockquote isn't duplicated
      openBlockRe.lastIndex = closeEnd;
      continue;
    }

    if (tag === 'h2' || tag === 'h3' || tag === 'h4') {
      pushBlock('subheading', inner);
      openBlockRe.lastIndex = closeEnd;
      continue;
    }

    pushBlock('paragraph', inner);
    openBlockRe.lastIndex = closeEnd;
  }

  // Trim trailing orphaned subheadings (subheading with no paragraph after it)
  while (blocks.length > 0 && blocks[blocks.length - 1].type === 'subheading') {
    blocks.pop();
  }

  return blocks.slice(0, MAX_EXTRACTED_BLOCKS);
}

function deduplicateParagraphs(paragraphs: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const p of paragraphs) {
    const clean = stripAllHtml(p);
    if (!clean || isBoilerplateLine(clean)) continue;
    const norm = normalizeForDedupe(clean);
    if (!norm || seen.has(norm)) continue;
    seen.add(norm);
    out.push(clean);
  }
  return out;
}

/**
 * Pure, zero-dependency HTML -> clean article extractor.
 * Step A: Parses structured JSON-LD (`NewsArticle` / `Article`).
 * Step B: Strips scripts/styles/nav/header/footer/aside/ads/cookie/related containers,
 * locates main content container (`[itemprop="articleBody"]`, `<article>`, `<main>`,
 * or highest paragraph-density `<div>`), and extracts clean ordered blocks.
 * Guarantees every returned paragraph/subheading/lead is passed through `stripAllHtml`.
 */
export function extractCleanArticleFromHtml(
  rawHtml: string,
  baseUrl?: string
): ExtractedArticleData {
  if (!rawHtml || typeof rawHtml !== 'string') {
    return {
      paragraphs: [],
      subheadings: [],
      blocks: [],
      extractionMethod: 'none',
    };
  }

  // Metadata before stripping <head>/<header>
  const ogImage = resolveUrlSafe(
    getMetaContent(rawHtml, ['og:image', 'og:image:secure_url', 'twitter:image', 'twitter:image:src']),
    baseUrl
  );
  const metaDescRaw = getMetaContent(rawHtml, ['og:description', 'description', 'twitter:description']);
  const metaDesc = metaDescRaw ? stripAllHtml(metaDescRaw) : undefined;
  const metaTitleRaw = getMetaContent(rawHtml, ['og:title', 'twitter:title']);
  const metaAuthorRaw = getMetaContent(rawHtml, ['author', 'article:author']);
  const metaPublished = getMetaContent(rawHtml, ['article:published_time', 'pubdate', 'date']);
  const h1Match = rawHtml.match(/<h1\b[^>]*>([\s\S]*?)<\/h1\s*>/i);
  const h1Text = h1Match ? stripAllHtml(h1Match[1]) : undefined;

  // Step A: Structured JSON-LD
  const jsonLd = extractFromJsonLd(rawHtml, baseUrl);

  // Step B: Semantic HTML Body Extraction
  const cleanedHtml = stripUnwantedTags(rawHtml);
  const mainContainer = selectBestMainContainer(cleanedHtml);
  const semanticBlocks = extractBlocksFromContainer(mainContainer);
  const semanticParagraphs = semanticBlocks
    .filter((b) => b.type === 'paragraph' || b.type === 'quote')
    .map((b) => b.text);

  const jsonLdTotalChars = jsonLd.paragraphs.reduce((sum, p) => sum + p.length, 0);
  const semanticTotalChars = semanticParagraphs.reduce((sum, p) => sum + p.length, 0);

  let finalBlocks: ExtractedArticleBlock[] = [];
  let extractionMethod: ExtractedArticleData['extractionMethod'] = 'none';

  const hasStrongJsonLd = jsonLd.paragraphs.length >= 2 && jsonLdTotalChars >= 180;
  const hasStrongSemantic = semanticParagraphs.length >= 2 && semanticTotalChars >= 180;

  if (hasStrongSemantic && (!hasStrongJsonLd || semanticTotalChars >= jsonLdTotalChars * 0.9)) {
    finalBlocks = semanticBlocks;
    extractionMethod = hasStrongJsonLd ? 'hybrid' : 'semantic';
  } else if (hasStrongJsonLd) {
    finalBlocks = jsonLd.paragraphs.map((text) => ({ type: 'paragraph' as const, text }));
    extractionMethod = 'jsonld';
  } else if (semanticParagraphs.length >= jsonLd.paragraphs.length && semanticParagraphs.length > 0) {
    finalBlocks = semanticBlocks;
    extractionMethod = 'semantic';
  } else if (jsonLd.paragraphs.length > 0) {
    finalBlocks = jsonLd.paragraphs.map((text) => ({ type: 'paragraph' as const, text }));
    extractionMethod = 'jsonld';
  }

  const paragraphs = finalBlocks
    .filter((b) => b.type === 'paragraph' || b.type === 'quote')
    .map((b) => b.text);
  const subheadings = finalBlocks
    .filter((b) => b.type === 'subheading')
    .map((b) => b.text);

  const headline =
    jsonLd.headline ||
    (h1Text && h1Text.length >= 6 ? h1Text : undefined) ||
    (metaTitleRaw ? stripAllHtml(metaTitleRaw) : undefined);

  const candidateLead =
    jsonLd.lead ||
    (metaDesc && !isBoilerplateLine(metaDesc) ? metaDesc : undefined);

  const firstParagraphNorm = paragraphs[0] ? normalizeForDedupe(paragraphs[0]) : '';
  const lead =
    candidateLead &&
    normalizeForDedupe(candidateLead) !== firstParagraphNorm
      ? candidateLead
      : undefined;

  const hdImage = jsonLd.hdImage || ogImage;
  const author =
    jsonLd.author ||
    (metaAuthorRaw ? stripAllHtml(metaAuthorRaw) : undefined);
  const datePublished = jsonLd.datePublished || metaPublished;

  return {
    headline,
    lead,
    paragraphs,
    subheadings,
    blocks: finalBlocks,
    hdImage,
    author: author && author.length >= 2 && author.length <= 80 ? author : undefined,
    datePublished,
    extractionMethod,
  };
}

/**
 * Detects whether an extracted article is already written in Polish
 * (Polish diacritics + Polish stopwords/football terms, not dominated by English).
 */
export function isExtractedArticlePolish(paragraphs: string[]): boolean {
  const sample = paragraphs.slice(0, 6).join(' ');
  if (!sample.trim()) return false;
  if (isClearlyPolish(sample)) return true;

  const diacritics = sample.match(POLISH_DIACRITICS_GLOBAL_RE)?.length ?? 0;
  const plWords = sample.match(POLISH_ARTICLE_WORDS_RE)?.length ?? 0;
  const enWords = sample.match(ENGLISH_ARTICLE_WORDS_RE)?.length ?? 0;

  if (diacritics >= 3 && plWords >= 2 && plWords >= enWords) return true;
  if (diacritics >= 6 && enWords <= 3) return true;
  return false;
}

function estimateReadingMinutes(paragraphs: string[]): number {
  const wordCount = paragraphs
    .join(' ')
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.min(15, Math.round(wordCount / 190) || 1));
}

function readArticleCache(key: string): ArticleExtractApiPayload | null {
  const entry = articleMemoryCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.fetchedAt > ARTICLE_CACHE_TTL_MS) {
    articleMemoryCache.delete(key);
    return null;
  }
  // Refresh LRU order
  articleMemoryCache.delete(key);
  articleMemoryCache.set(key, entry);
  return entry.payload;
}

function writeArticleCache(key: string, payload: ArticleExtractApiPayload): void {
  // Never cache failed or empty extractions
  if (!payload.ok || payload.paragraphs.length < 2) return;
  if (articleMemoryCache.has(key)) {
    articleMemoryCache.delete(key);
  } else if (articleMemoryCache.size >= ARTICLE_CACHE_MAX_ENTRIES) {
    const oldest = articleMemoryCache.keys().next().value;
    if (oldest !== undefined) {
      articleMemoryCache.delete(oldest);
    }
  }
  articleMemoryCache.set(key, { fetchedAt: Date.now(), payload });
}

/**
 * Full server-side article extraction handler for `GET /api/feeds/article?url=<encodedUrl>`.
 * - Strictly SSRF-guarded via `api/_lib/ssrfGuard.ts` (`4500ms` timeout, `2.5 MB` body limit)
 * - Fast path: already-Polish articles skip translation completely (0ms translation latency)
 * - Foreign articles: translated cleanly in parallel via `ensurePolishBatch`
 * - Cached in server memory (max 200 entries, 30 min TTL); failed/empty results never cached
 */
export async function handleArticleExtract(
  rawUrl: string,
  options?: { targetLang?: 'pl' | 'en'; force?: boolean }
): Promise<{ status: number; payload: ArticleExtractApiPayload }> {
  const targetLang = options?.targetLang === 'en' ? 'en' : 'pl';
  const force = Boolean(options?.force);
  const trimmedUrl = (rawUrl || '').trim();

  if (!trimmedUrl) {
    return {
      status: 400,
      payload: {
        ok: false,
        url: trimmedUrl,
        paragraphs: [],
        subheadings: [],
        blocks: [],
        error: 'Invalid or disallowed article URL',
      },
    };
  }

  let validatedUrl: string;
  try {
    const safe = await assertSafeExternalUrl(trimmedUrl);
    validatedUrl = safe.url.toString();
  } catch {
    return {
      status: 400,
      payload: {
        ok: false,
        url: trimmedUrl,
        paragraphs: [],
        subheadings: [],
        blocks: [],
        error: 'Invalid or disallowed article URL',
      },
    };
  }

  const cacheKey = `${validatedUrl}::${targetLang}`;
  if (!force) {
    const cached = readArticleCache(cacheKey);
    if (cached) {
      return {
        status: 200,
        payload: { ...cached, cached: true },
      };
    }
  }

  const existingFlight = !force ? articleInFlight.get(cacheKey) : undefined;
  if (existingFlight) {
    return existingFlight;
  }

  const task = (async (): Promise<{ status: number; payload: ArticleExtractApiPayload }> => {
    const fetched = await safeFetchBuffer(validatedUrl, {
      timeoutMs: ARTICLE_FETCH_TIMEOUT_MS,
      maxBytes: ARTICLE_MAX_BYTES,
      expectImage: false,
      headers: {
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'pl,en;q=0.9',
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      },
    });

    if (!fetched || fetched.buffer.byteLength === 0) {
      return {
        status: 200,
        payload: {
          ok: false,
          url: trimmedUrl,
          paragraphs: [],
          subheadings: [],
          blocks: [],
          error: 'Source unavailable or blocked automated fetch',
        },
      };
    }

    // Only parse HTML / XHTML / text documents
    if (
      fetched.contentType &&
      !/(?:text\/html|application\/xhtml\+xml|text\/plain)/i.test(fetched.contentType)
    ) {
      return {
        status: 200,
        payload: {
          ok: false,
          url: trimmedUrl,
          finalUrl: fetched.finalUrl,
          paragraphs: [],
          subheadings: [],
          blocks: [],
          error: 'Unsupported content type',
        },
      };
    }

    const html = decodeHtmlBuffer(fetched.buffer, fetched.contentType);
    const extracted = extractCleanArticleFromHtml(html, fetched.finalUrl || trimmedUrl);

    if (extracted.paragraphs.length < 2) {
      return {
        status: 200,
        payload: {
          ok: false,
          url: trimmedUrl,
          finalUrl: fetched.finalUrl,
          headline: extracted.headline,
          hdImage: extracted.hdImage,
          paragraphs: extracted.paragraphs,
          subheadings: extracted.subheadings,
          blocks: extracted.blocks,
          extractionMethod: extracted.extractionMethod,
          error: 'Insufficient article body extracted',
        },
      };
    }

    const alreadyPolish = isExtractedArticlePolish(extracted.paragraphs);
    let finalBlocks = extracted.blocks;
    let finalLead = extracted.lead;
    let finalHeadline = extracted.headline;
    let translated = false;

    // Auto-translate foreign articles to Polish in parallel; Polish articles skip translation (0ms)
    if (targetLang === 'pl' && !alreadyPolish) {
      const textsToTranslate: string[] = [];
      const leadIdx = finalLead ? textsToTranslate.push(finalLead) - 1 : -1;
      const blockStartIdx = textsToTranslate.length;
      for (const blk of finalBlocks) {
        textsToTranslate.push(blk.text);
      }

      const translatedList = await ensurePolishBatch(textsToTranslate, {
        concurrency: 6,
        timeoutMs: 3200,
      });

      if (leadIdx >= 0 && translatedList[leadIdx]) {
        finalLead = normalizePolishFootballPhrases(translatedList[leadIdx]);
      }

      finalBlocks = finalBlocks.map((blk, i) => ({
        type: blk.type,
        text: normalizePolishFootballPhrases(
          translatedList[blockStartIdx + i] || blk.text
        ),
      }));
      translated = true;
    }

    const finalParagraphs = finalBlocks
      .filter((b) => b.type === 'paragraph' || b.type === 'quote')
      .map((b) => b.text);
    const finalSubheadings = finalBlocks
      .filter((b) => b.type === 'subheading')
      .map((b) => b.text);

    const payload: ArticleExtractApiPayload = {
      ok: finalParagraphs.length >= 2,
      cached: false,
      url: trimmedUrl,
      finalUrl: fetched.finalUrl,
      headline: finalHeadline,
      lead: finalLead,
      paragraphs: finalParagraphs,
      subheadings: finalSubheadings,
      blocks: finalBlocks,
      hdImage: extracted.hdImage,
      author: extracted.author,
      datePublished: extracted.datePublished,
      readingMinutes: estimateReadingMinutes(finalParagraphs),
      language: alreadyPolish ? 'pl' : 'foreign',
      translated,
      extractionMethod: extracted.extractionMethod,
    };

    writeArticleCache(cacheKey, payload);
    return { status: 200, payload };
  })();

  articleInFlight.set(cacheKey, task);
  try {
    return await task;
  } finally {
    articleInFlight.delete(cacheKey);
  }
}
