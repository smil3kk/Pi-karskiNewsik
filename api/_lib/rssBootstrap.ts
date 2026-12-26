import { fetchBootstrapMatches, type BootstrapMatchItem } from './espnFeed.js';
import { isSafeExternalUrl, safeFetchBuffer } from './ssrfGuard.js';
import { ensurePolish, ensurePolishBatch, isClearlyPolish, truncateWords } from './translatePl.js';

export const ALLOWED_RSS_HOSTS = new Set([
  // Polish Football & Transfers
  'transfery.info',
  'www.transfery.info',
  'www.meczyki.pl',
  'meczyki.pl',
  'weszlo.com',
  'www.weszlo.com',
  'goal.pl',
  'www.goal.pl',
  'sport.tvp.pl',
  // Fast Transfer & Insider Aggregators
  'www.teamtalk.com',
  'teamtalk.com',
  'talksport.com',
  'www.talksport.com',
  'www.skysports.com',
  'feeds.bbci.co.uk',
  // Global, Stats & Top-5 League Specialists
  'www.espn.com',
  'www.goal.com',
  'goal.com',
  'theanalyst.com',
  'www.theanalyst.com',
  'www.football-espana.net',
  'football-espana.net',
  'www.getfootballnewsgermany.com',
  'getfootballnewsgermany.com',
  'football-italia.net',
  'www.football-italia.net',
  'www.getfootballnewsfrance.com',
  'getfootballnewsfrance.com',
  'e00-marca.uecdn.es',
  'www.theguardian.com',
]);

const YOUTUBE_CHANNEL_ID_PATTERN = /^UC[A-Za-z0-9_-]{20,26}$/;

const BOOTSTRAP_RSS_SOURCES: Array<{
  name: string;
  url: string;
  lang: 'pl' | 'en';
  category: 'news' | 'transfer';
  priority: number;
}> = [
  { name: 'Transfery.info', url: 'https://transfery.info/rss', lang: 'pl', category: 'transfer', priority: 10 },
  { name: 'Meczyki.pl', url: 'https://www.meczyki.pl/rss', lang: 'pl', category: 'news', priority: 10 },
  { name: 'Weszło', url: 'https://weszlo.com/feed/', lang: 'pl', category: 'news', priority: 9 },
  { name: 'Goal.pl', url: 'https://www.goal.pl/feed/', lang: 'pl', category: 'news', priority: 9 },
  { name: 'BBC Sport', url: 'https://feeds.bbci.co.uk/sport/football/rss.xml', lang: 'en', category: 'news', priority: 10 },
  { name: 'Sky Sports', url: 'https://www.skysports.com/rss/12040', lang: 'en', category: 'news', priority: 9 },
  { name: 'ESPN FC', url: 'https://www.espn.com/espn/rss/soccer/news', lang: 'en', category: 'news', priority: 8 },
  { name: 'TEAMtalk', url: 'https://www.teamtalk.com/feed', lang: 'en', category: 'transfer', priority: 8 },
  { name: 'The Guardian', url: 'https://www.theguardian.com/football/rss', lang: 'en', category: 'news', priority: 8 },
];

const WOMENS_EXCLUSION_RE =
  /\b(women|women's|womens|womens super league|wsl|nwsl|uwcl|lionesses|femeni|barca femeni|femenino|femenina|feminine|ladies|frauen|kobiet|kobieca|kobiecej|liga f|w-league|matildas|uswnt|sam kerr|putellas|bonmati|lauren james|mary earps|alessia russo|lucy bronze|leah williamson|emma hayes|sarina wiegman|megan rapinoe|ewa pajor|katarzyna kiedrzynek|girls|u-?17|u-?18|u-?19|u-?20|u-?21|youth)\b/i;

const FLUFF_EXCLUSION_RE =
  /\b(podcast|quiz|crossword|fantasy tips|betting tips|promo code|free bets|watch live stream|odds boost|kod promocyjny)\b/i;

const TRANSFER_RE =
  /\b(transfer|transfers|transfery|transferów|sign|signing|signed|deal|bid|offer|loan|contract|clause|release clause|target|linked|join|joins|fabrizio|romano|here we go|oficjalnie|kontrakt|wypożycz|wypozycz|klauzul|mercato|porozumienie|nowy klub)\b/i;

const rssRelayCache = new Map<
  string,
  { fetchedAt: number; payload: { ok: boolean; xml?: string; rss2jsonItems?: unknown[] } }
>();
const rssRelayInFlight = new Map<
  string,
  Promise<{ status: number; payload: { ok: boolean; xml?: string; rss2jsonItems?: unknown[]; error?: string } }>
>();
const RSS_RELAY_CACHE_TTL_MS = 5 * 60 * 1000;

const youtubeFeedCache = new Map<string, { fetchedAt: number; xml: string }>();
const YOUTUBE_FEED_CACHE_TTL_MS = 30 * 60 * 1000;

const translationCache = new Map<string, string>();
const MAX_TRANSLATION_CACHE = 600;

let bootstrapWarmCache: { fetchedAt: number; payload: BootstrapPayload } | null = null;
let bootstrapInFlight: Promise<BootstrapPayload> | null = null;
const BOOTSTRAP_WARM_TTL_MS = 90 * 1000;

export interface BootstrapStoryItem {
  id: string;
  title: string;
  summary: string;
  sourceName: string;
  sourceUrl: string;
  imageUrl?: string;
  publishedAt: string;
  lang: 'pl' | 'en';
  category: 'news' | 'transfer';
  impactScore: number;
}

export interface BootstrapPayload {
  generatedAt: string;
  news: BootstrapStoryItem[];
  transfers: BootstrapStoryItem[];
  matches: BootstrapMatchItem[];
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeTitleKey(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractBestImageUrl(rawItem: string): string | undefined {
  const candidates = [
    rawItem.match(/<media:content[^>]+url=["']([^"']+)["']/i)?.[1],
    rawItem.match(/<media:thumbnail[^>]+url=["']([^"']+)["']/i)?.[1],
    rawItem.match(/<enclosure[^>]+url=["']([^"']+)["']/i)?.[1],
    rawItem.match(/<img[^>]+src=["']([^"']+)["']/i)?.[1],
  ];
  for (const raw of candidates) {
    if (!raw) continue;
    const cleaned = raw.replace(/&amp;/g, '&').trim();
    if (cleaned.length <= 500 && isSafeExternalUrl(cleaned)) {
      return cleaned;
    }
  }
  return undefined;
}

function extractLinkUrl(rawItem: string): string {
  const rssLink = rawItem.match(/<link[^>]*>([\s\S]*?)<\/link>/i)?.[1];
  const atomHref = rawItem.match(/<link[^>]+href=["']([^"']+)["']/i)?.[1];
  const raw = decodeXmlEntities(rssLink || atomHref || '');
  return isSafeExternalUrl(raw) ? raw : '';
}

function parsePubDateIso(rawItem: string): string {
  const raw =
    rawItem.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i)?.[1] ||
    rawItem.match(/<published[^>]*>([\s\S]*?)<\/published>/i)?.[1] ||
    rawItem.match(/<updated[^>]*>([\s\S]*?)<\/updated>/i)?.[1] ||
    '';
  const cleaned = decodeXmlEntities(raw);
  const ts = cleaned ? Date.parse(cleaned) : Number.NaN;
  if (Number.isFinite(ts)) {
    return new Date(ts).toISOString();
  }
  return new Date().toISOString();
}

function isDuplicateStory(existing: BootstrapStoryItem[], candidate: BootstrapStoryItem): boolean {
  const normB = normalizeTitleKey(candidate.title);
  if (!normB) return true;
  const wordsB = new Set(normB.split(' ').filter((w) => w.length >= 4));

  for (const prev of existing) {
    if (prev.sourceUrl && candidate.sourceUrl && prev.sourceUrl === candidate.sourceUrl) {
      return true;
    }
    const normA = normalizeTitleKey(prev.title);
    if (normA === normB || normA.slice(0, 36) === normB.slice(0, 36)) {
      return true;
    }
    if (wordsB.size > 0) {
      const wordsA = new Set(normA.split(' ').filter((w) => w.length >= 4));
      if (wordsA.size > 0) {
        let overlap = 0;
        for (const w of wordsB) {
          if (wordsA.has(w)) overlap += 1;
        }
        if (overlap / Math.min(wordsA.size, wordsB.size) >= 0.55) {
          return true;
        }
      }
    }
  }
  return false;
}

export async function handleRssRelay(rawUrl: string, force = false): Promise<{
  status: number;
  payload: { ok: boolean; xml?: string; rss2jsonItems?: unknown[]; error?: string };
}> {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed || !isSafeExternalUrl(trimmed)) {
    return { status: 400, payload: { ok: false, error: 'Unsupported RSS URL' } };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { status: 400, payload: { ok: false, error: 'Invalid RSS URL' } };
  }

  if (parsed.protocol !== 'https:' || !ALLOWED_RSS_HOSTS.has(parsed.hostname)) {
    return { status: 400, payload: { ok: false, error: 'Unsupported RSS host' } };
  }

  const targetUrl = parsed.toString();

  if (!force) {
    const cached = rssRelayCache.get(targetUrl);
    if (cached && Date.now() - cached.fetchedAt < RSS_RELAY_CACHE_TTL_MS) {
      return { status: 200, payload: cached.payload };
    }
  }

  const inflightKey = `${targetUrl}:${force ? '1' : '0'}`;
  const existing = rssRelayInFlight.get(inflightKey);
  if (existing) {
    return existing;
  }

  const runRelay = (async () => {
    const startedAt = Date.now();
    const remainingBudget = () => Math.max(0, 3500 - (Date.now() - startedAt));

    const saveAndReturn = (payload: { ok: boolean; xml?: string }) => {
      if (payload.ok && payload.xml) {
        rssRelayCache.set(targetUrl, { fetchedAt: Date.now(), payload });
        if (rssRelayCache.size > 60) {
          const oldest = rssRelayCache.keys().next().value;
          if (oldest) rssRelayCache.delete(oldest);
        }
      }
      return { status: 200, payload };
    };

    // 1. Direct XML fetch first (strict <= 3200ms)
    try {
      const directBudget = Math.min(3200, remainingBudget());
      if (directBudget >= 500) {
        const r = await fetch(targetUrl, {
          signal: AbortSignal.timeout(directBudget),
          redirect: 'follow',
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
            Accept: 'application/rss+xml, application/xml, text/xml, */*',
          },
        });
        if (r.ok) {
          const xml = await r.text();
          if (/<item[\s>]|<entry[\s>]/i.test(xml)) {
            return saveAndReturn({ ok: true, xml });
          }
        }
      }
    } catch {
      // Fall through to backup proxy
    }

    // 2. Fallback: free allorigins XML proxy within remaining <= 3500ms budget
    const fallbackBudget = Math.min(2500, remainingBudget());
    if (fallbackBudget >= 700) {
      try {
        const r = await fetch(
          `https://api.allorigins.win/raw?url=${encodeURIComponent(targetUrl)}`,
          { signal: AbortSignal.timeout(fallbackBudget) }
        );
        if (r.ok) {
          const xml = await r.text();
          if (/<item[\s>]|<entry[\s>]/i.test(xml)) {
            return saveAndReturn({ ok: true, xml });
          }
        }
      } catch {
        // Skip failing feed
      }
    }

    return { status: 200, payload: { ok: false, xml: '' } };
  })();

  rssRelayInFlight.set(inflightKey, runRelay);
  try {
    return await runRelay;
  } finally {
    rssRelayInFlight.delete(inflightKey);
  }
}

export async function handleYoutubeHighlights(rawChannels: string, force = false) {
  const channelIds = Array.from(
    new Set(
      (rawChannels || '')
        .split(',')
        .map((id) => id.trim())
        .filter((id) => YOUTUBE_CHANNEL_ID_PATTERN.test(id))
    )
  ).slice(0, 10);

  if (channelIds.length === 0) {
    return {
      status: 400,
      payload: { ok: false, error: 'No valid YouTube channel IDs supplied', feeds: [] },
    };
  }

  const fetchChannelXml = async (
    channelId: string
  ): Promise<{ channelId: string; xml: string } | null> => {
    if (!force) {
      const hit = youtubeFeedCache.get(channelId);
      if (hit && Date.now() - hit.fetchedAt < YOUTUBE_FEED_CACHE_TTL_MS) {
        return { channelId, xml: hit.xml };
      }
    }

    const feedUrl = `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(
      channelId
    )}`;
    try {
      const r = await fetch(feedUrl, {
        signal: AbortSignal.timeout(3500),
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          Accept: 'application/atom+xml, application/xml, text/xml, */*',
        },
      });
      if (!r.ok) return null;
      const xml = await r.text();
      if (!/<entry[\s>]/i.test(xml)) return null;
      youtubeFeedCache.set(channelId, { fetchedAt: Date.now(), xml });
      if (youtubeFeedCache.size > 60) {
        const oldest = youtubeFeedCache.keys().next().value;
        if (oldest) youtubeFeedCache.delete(oldest);
      }
      return { channelId, xml };
    } catch {
      return null;
    }
  };

  const settled = await Promise.allSettled(channelIds.map((id) => fetchChannelXml(id)));
  const feeds: Array<{ channelId: string; xml: string }> = [];
  for (const r of settled) {
    if (r.status === 'fulfilled' && r.value) {
      feeds.push(r.value);
    }
  }

  return { status: 200, payload: { ok: true, feeds } };
}

async function preTranslateBootstrapStories(
  news: BootstrapStoryItem[],
  transfers: BootstrapStoryItem[]
): Promise<void> {
  // Select up to 15 highest-impact English stories (top 10 news + top 5 transfers)
  const candidates: BootstrapStoryItem[] = [];
  for (const item of news) {
    if (candidates.length >= 10) break;
    if (item.lang !== 'pl' && !isClearlyPolish(item.title)) {
      candidates.push(item);
    }
  }
  for (const item of transfers) {
    if (candidates.length >= 15) break;
    if (item.lang !== 'pl' && !isClearlyPolish(item.title)) {
      candidates.push(item);
    }
  }
  for (const item of news) {
    if (candidates.length >= 15) break;
    if (
      item.lang !== 'pl' &&
      !isClearlyPolish(item.title) &&
      !candidates.includes(item)
    ) {
      candidates.push(item);
    }
  }

  if (candidates.length === 0) return;

  const titles = candidates.map((c) => c.title);
  const summaries = candidates.map((c) =>
    c.summary && c.summary !== c.title ? truncateWords(c.summary, 200) : ''
  );

  // Batch translate titles + concise summaries with concurrency cap 5 & 2800ms per-call timeout
  const batchPromise = Promise.all([
    ensurePolishBatch(titles, { concurrency: 5, timeoutMs: 2800 }),
    ensurePolishBatch(summaries, { concurrency: 5, timeoutMs: 2800 }),
  ]);

  // Hard cap total translation wait so bootstrap never stalls on slow translate upstream
  const raced = await Promise.race([
    batchPromise,
    new Promise<null>((resolve) => setTimeout(() => resolve(null), 3200)),
  ]);

  if (!raced) return;
  const [plTitles, plSummaries] = raced;

  for (let i = 0; i < candidates.length; i += 1) {
    const item = candidates[i];
    const nextTitle = plTitles[i]?.trim();
    const nextSummary = plSummaries[i]?.trim();
    if (nextTitle && nextTitle !== item.title) {
      item.title = truncateWords(nextTitle, 150);
      item.lang = 'pl';
    }
    if (nextSummary && nextSummary !== item.summary) {
      item.summary = truncateWords(nextSummary, 240);
    } else if (item.lang === 'pl' && !summaries[i]) {
      item.summary = item.title;
    }
  }
}

export async function handleBootstrapFeed(force = false): Promise<BootstrapPayload> {
  if (
    !force &&
    bootstrapWarmCache &&
    Date.now() - bootstrapWarmCache.fetchedAt < BOOTSTRAP_WARM_TTL_MS
  ) {
    return bootstrapWarmCache.payload;
  }

  // Request coalescing: concurrent visitors hitting /api/feeds/bootstrap share ONE upstream fetch
  if (!force && bootstrapInFlight) {
    return bootstrapInFlight;
  }

  const runBootstrap = (async (): Promise<BootstrapPayload> => {
    const TIMEOUT_MS = 3200;

    const rssPromise = Promise.allSettled(
      BOOTSTRAP_RSS_SOURCES.map(async (source) => {
        const r = await fetch(source.url, {
          signal: AbortSignal.timeout(TIMEOUT_MS),
          redirect: 'follow',
          headers: {
            'User-Agent': 'VeloGoalBot/1.0 (+https://velogoal.vercel.app)',
            Accept: 'application/rss+xml, application/xml, text/xml, */*',
          },
        });
        if (!r.ok) return [] as BootstrapStoryItem[];
        const xml = await r.text();
        const rawItems =
          xml.match(/<item\b[\s\S]*?<\/item>/gi) ||
          xml.match(/<entry\b[\s\S]*?<\/entry>/gi) ||
          [];

        const nowMs = Date.now();
        const parsed: BootstrapStoryItem[] = [];

        for (const rawItem of rawItems.slice(0, 14)) {
          const title = decodeXmlEntities(
            rawItem.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || ''
          );
          if (!title || title.length < 16) continue;

          const desc = decodeXmlEntities(
            rawItem.match(/<description[^>]*>([\s\S]*?)<\/description>/i)?.[1] ||
              rawItem.match(/<summary[^>]*>([\s\S]*?)<\/summary>/i)?.[1] ||
              ''
          );
          const combined = `${title} ${desc}`;
          if (WOMENS_EXCLUSION_RE.test(combined)) continue;
          if (FLUFF_EXCLUSION_RE.test(combined)) continue;

          const sourceUrl = extractLinkUrl(rawItem);
          const imageUrl = extractBestImageUrl(rawItem);
          const publishedAt = parsePubDateIso(rawItem);
          const ageHours = Math.max(0, (nowMs - Date.parse(publishedAt)) / 3_600_000);
          // Drop stale items older than 72 hours
          if (ageHours > 72) continue;

          const isTransfer = source.category === 'transfer' || TRANSFER_RE.test(combined);
          const recencyBoost = Math.max(0, 36 - ageHours);
          const imgBoost = imageUrl ? 12 : 0;
          const plBoost = source.lang === 'pl' ? 10 : 0;

          parsed.push({
            id: `${source.name.toLowerCase().replace(/[^a-z0-9]/g, '')}-${normalizeTitleKey(title).slice(0, 28).replace(/\s+/g, '-')}`,
            title: truncateWords(title, 150),
            summary: truncateWords(desc || title, 240),
            sourceName: source.name,
            sourceUrl,
            imageUrl,
            publishedAt,
            lang: source.lang,
            category: isTransfer ? 'transfer' : 'news',
            impactScore: Math.round(source.priority * 10 + recencyBoost + imgBoost + plBoost),
          });
        }

        return parsed;
      })
    );

    const [rssSettled, matches] = await Promise.all([
      rssPromise,
      fetchBootstrapMatches(TIMEOUT_MS),
    ]);

    const allStories: BootstrapStoryItem[] = [];
    for (const res of rssSettled) {
      if (res.status === 'fulfilled') {
        allStories.push(...res.value);
      }
    }

    allStories.sort((a, b) => {
      if (b.impactScore !== a.impactScore) return b.impactScore - a.impactScore;
      return Date.parse(b.publishedAt) - Date.parse(a.publishedAt);
    });

    const news: BootstrapStoryItem[] = [];
    const transfers: BootstrapStoryItem[] = [];

    for (const story of allStories) {
      if (story.category === 'transfer') {
        if (transfers.length < 20 && !isDuplicateStory(transfers, story)) {
          transfers.push(story);
        }
      } else if (news.length < 30 && !isDuplicateStory(news, story)) {
        news.push(story);
      }
    }

    // Pre-translate top 15 English news/transfers to Polish via LRU-cached batch translator
    await preTranslateBootstrapStories(news, transfers);

    const payload: BootstrapPayload = {
      generatedAt: new Date().toISOString(),
      news,
      transfers,
      matches,
    };

    // Never cache empty bootstrap responses
    if (news.length > 0 || transfers.length > 0 || matches.length > 0) {
      bootstrapWarmCache = { fetchedAt: Date.now(), payload };
    }

    return payload;
  })();

  bootstrapInFlight = runBootstrap;
  try {
    return await runBootstrap;
  } finally {
    if (bootstrapInFlight === runBootstrap) {
      bootstrapInFlight = null;
    }
  }
}

function isValidTranslatedText(original: string, translated: string): boolean {
  const cleanOut = translated.trim();
  const cleanOrig = original.trim();
  if (!cleanOut || cleanOut.length < 2) return false;
  if (
    /MYMEMORY\s+WARNING|YOU\s+USED\s+ALL\s+AVAILABLE|QUERY\s+LENGTH\s+LIMIT|TOO\s+MANY\s+REQUESTS|^\s*<!doctype|^\s*<html/i.test(
      cleanOut
    )
  ) {
    return false;
  }
  const normA = cleanOut.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const normB = cleanOrig.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  return normA !== normB;
}

export async function handleTranslateRelay(input: {
  text?: unknown;
  from?: unknown;
  to?: unknown;
}): Promise<{ status: number; payload: { ok: boolean; translatedText: string; engine?: string; cached?: boolean } }> {
  const rawText = typeof input.text === 'string' ? input.text.trim() : '';
  const from = input.from === 'pl' ? 'pl' : 'en';
  const to = input.to === 'pl' ? 'pl' : 'en';

  if (!rawText || from === to) {
    return { status: 200, payload: { ok: true, translatedText: rawText } };
  }

  // Enforce strict 1500-char cap
  const text = rawText.slice(0, 1500);
  const cacheKey = `${from}->${to}::${text}`;
  const cached = translationCache.get(cacheKey);
  if (cached && isValidTranslatedText(text, cached)) {
    // Refresh LRU order
    translationCache.delete(cacheKey);
    translationCache.set(cacheKey, cached);
    return { status: 200, payload: { ok: true, cached: true, translatedText: cached } };
  }

  const remember = (translated: string) => {
    if (translationCache.has(cacheKey)) {
      translationCache.delete(cacheKey);
    } else if (translationCache.size >= MAX_TRANSLATION_CACHE) {
      const oldest = translationCache.keys().next().value;
      if (oldest) translationCache.delete(oldest);
    }
    translationCache.set(cacheKey, translated);
  };

  if (to === 'pl') {
    const pl = await ensurePolish(text);
    if (isValidTranslatedText(text, pl)) {
      remember(pl);
      return { status: 200, payload: { ok: true, engine: 'translatePl', translatedText: pl } };
    }
  }

  // Google gtx fallback for general en <-> pl (strict 2800ms timeout)
  try {
    const gtxUrl = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(
      from
    )}&tl=${encodeURIComponent(to)}&dt=t&q=${encodeURIComponent(text)}`;
    const r = await fetch(gtxUrl, {
      signal: AbortSignal.timeout(2800),
      headers: { 'User-Agent': 'Mozilla/5.0' },
    });
    if (r.ok) {
      const json: unknown = await r.json();
      if (Array.isArray(json) && Array.isArray(json[0])) {
        const joined = (json[0] as unknown[])
          .map((seg) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
          .join('')
          .trim();
        if (isValidTranslatedText(text, joined)) {
          remember(joined);
          return { status: 200, payload: { ok: true, engine: 'gtx', translatedText: joined } };
        }
      }
    }
  } catch {
    // Fall through to MyMemory
  }

  // MyMemory fallback (strict 2800ms timeout)
  try {
    const mymUrl = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
      text.slice(0, 480)
    )}&langpair=${encodeURIComponent(from)}|${encodeURIComponent(to)}`;
    const r = await fetch(mymUrl, {
      signal: AbortSignal.timeout(2800),
      headers: { 'User-Agent': 'Mozilla/5.0' },
    });
    if (r.ok) {
      const json = (await r.json()) as {
        responseStatus?: number | string;
        responseData?: { translatedText?: string };
      };
      const candidate = (json?.responseData?.translatedText ?? '').trim();
      if (Number(json?.responseStatus ?? 200) === 200 && isValidTranslatedText(text, candidate)) {
        remember(candidate);
        return { status: 200, payload: { ok: true, engine: 'mymemory', translatedText: candidate } };
      }
    }
  } catch {
    // Return original text cleanly
  }

  return { status: 200, payload: { ok: false, translatedText: text } };
}

export async function handleImageProxy(rawUrl: string) {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed || !isSafeExternalUrl(trimmed)) {
    return null;
  }
  return safeFetchBuffer(trimmed, {
    timeoutMs: 3500,
    maxBytes: 5 * 1024 * 1024,
    expectImage: true,
  });
}
