import {
  timingSafeStringEqual,
  verifyAdminRequest,
} from '../_lib/adminAuth.js';
import { stripAllHtml } from '../_lib/htmlSanitizer.js';
import {
  buildDaily4Caption,
  buildDaily4OgImageUrls,
  fetchRecentInstagramPosts,
  publishInstagramCarousel,
  type Daily4StoryInput,
} from '../_lib/instagram.js';
import {
  areNearDuplicateStories,
  cleanRssText,
  computeArticleImpactScore,
  curateTopNews,
  detectClubTag,
  isHighQualityArticle,
  isMinorRegionalStory,
  isStrictlyMensFootball,
} from '../_lib/newsFilter.js';
import {
  MIN_HERO_PHOTO_WIDTH,
  probePhotoDimensions,
} from '../_lib/photoResolver.js';
import {
  ensurePolish,
  fitCleanText,
  rewriteNewsToPolishBatch,
  truncateWords,
} from '../_lib/translatePl.js';
import { INSTAGRAM_HANDLE, sanitizeTikTokCaption } from '../../config/brand.js';

export const maxDuration = 60;

interface ApiRequest {
  method?: string;
  url?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface ApiResponse {
  status: (code: number) => ApiResponse;
  setHeader?: (name: string, value: string) => void;
  json: (payload: unknown) => void;
  end?: () => void;
}

interface CandidateStory {
  title: string;
  subtitle: string;
  description: string;
  badge: string;
  club: string;
  img?: string;
  imageUrl?: string;
  articleUrl?: string;
  url?: string;
  sourceName: string;
  publishedAt?: string;
  score: number;
}

const RSS_FEEDS: Array<{ name: string; url: string; priority: number }> = [
  { name: 'BBC Sport', url: 'https://feeds.bbci.co.uk/sport/football/rss.xml', priority: 10 },
  { name: 'Sky Sports', url: 'https://www.skysports.com/rss/12040', priority: 9 },
  { name: 'ESPN FC', url: 'https://www.espn.com/espn/rss/soccer/news', priority: 8 },
  { name: 'The Guardian', url: 'https://www.theguardian.com/football/rss', priority: 8 },
  { name: 'Goal.com', url: 'https://www.goal.com/feeds/en/news', priority: 7 },
];

const ESPN_LEAGUES: Array<{ slug: string; name: string; weight: number }> = [
  { slug: 'uefa.champions', name: 'Liga Mistrzów', weight: 100 },
  { slug: 'eng.1', name: 'Premier League', weight: 90 },
  { slug: 'esp.1', name: 'La Liga', weight: 88 },
  { slug: 'ita.1', name: 'Serie A', weight: 82 },
  { slug: 'ger.1', name: 'Bundesliga', weight: 80 },
  { slug: 'pol.1', name: 'Ekstraklasa', weight: 78 },
  { slug: 'fra.1', name: 'Ligue 1', weight: 72 },
];

const TRANSFER_RE =
  /\b(transfer|transfers|sign|signing|signed|deal|bid|offer|loan|contract|clause|target|linked|join|joins|fabrizio|romano|here we go|oficjalnie|transfery|kontrakt|wypożycz)\b/i;

function getTodayPolishDate(): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Warsaw',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).formatToParts(new Date());
  const d = parts.find((p) => p.type === 'day')?.value || '01';
  const m = parts.find((p) => p.type === 'month')?.value || '01';
  const y = parts.find((p) => p.type === 'year')?.value || '2026';
  return `${d}.${m}.${y}`;
}

function getHeader(
  headers: Record<string, string | string[] | undefined>,
  name: string
): string {
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower) {
      return Array.isArray(v) ? v[0] || '' : v || '';
    }
  }
  return '';
}

function normalizeForMatch(text: string): string {
  return stripAllHtml(text)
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
    if (/^https?:\/\//i.test(cleaned) && cleaned.length <= 450) {
      return cleaned;
    }
  }
  return undefined;
}

function parsePubDateIso(rawItem: string): string {
  const raw =
    rawItem.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i)?.[1] ||
    rawItem.match(/<published[^>]*>([\s\S]*?)<\/published>/i)?.[1] ||
    rawItem.match(/<updated[^>]*>([\s\S]*?)<\/updated>/i)?.[1] ||
    '';
  const cleaned = cleanRssText(raw);
  const ts = cleaned ? Date.parse(cleaned) : Number.NaN;
  return Number.isFinite(ts) ? new Date(ts).toISOString() : new Date().toISOString();
}

async function fetchRssCandidates(): Promise<CandidateStory[]> {
  const items: CandidateStory[] = [];
  const nowMs = Date.now();

  await Promise.all(
    RSS_FEEDS.map(async (feed) => {
      try {
        const res = await fetch(feed.url, {
          signal: AbortSignal.timeout(3500),
          headers: { 'User-Agent': 'VeloGoalBot/1.0 (+https://velogoal.vercel.app)' },
        });
        if (!res.ok) return;
        const xml = await res.text();
        const itemMatches = xml.match(/<item\b[\s\S]*?<\/item>/gi) || [];

        for (const rawItem of itemMatches.slice(0, 24)) {
          const titleRaw = rawItem.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '';
          const descRaw =
            rawItem.match(/<description[^>]*>([\s\S]*?)<\/description>/i)?.[1] || '';
          const linkRaw =
            rawItem.match(/<link[^>]*>([\s\S]*?)<\/link>/i)?.[1] ||
            rawItem.match(/<link[^>]+href=["']([^"']+)["']/i)?.[1] ||
            '';
          const cleanedLink = cleanRssText(linkRaw);
          const articleUrl =
            /^https?:\/\//i.test(cleanedLink) && cleanedLink.length <= 450
              ? cleanedLink
              : undefined;
          const mediaUrl = extractBestImageUrl(rawItem);
          const publishedAt = parsePubDateIso(rawItem);

          const title = cleanRssText(titleRaw, true);
          const subtitle = cleanRssText(descRaw);
          if (!title || title.length < 18) continue;

          const candidateBase = {
            title,
            description: subtitle,
            url: articleUrl,
            sourceName: feed.name,
            imageUrl: mediaUrl,
            publishedAt,
          };

          if (!isStrictlyMensFootball(candidateBase)) continue;
          if (!isHighQualityArticle(candidateBase)) continue;

          const combined = `${title} ${subtitle}`;
          const isTransfer = TRANSFER_RE.test(combined);
          // Strictly detect club tag from cleaned headline first, then first 100 chars of cleaned summary
          const club = detectClubTag(title, subtitle);

          items.push({
            title,
            subtitle,
            description: subtitle,
            badge: isTransfer ? 'TRANSFERY' : 'PILNE · NEWS',
            club,
            img: mediaUrl,
            imageUrl: mediaUrl,
            articleUrl,
            url: articleUrl,
            sourceName: feed.name,
            publishedAt,
            score: computeArticleImpactScore(candidateBase, nowMs) + feed.priority,
          });
        }
      } catch {
        // Ignore single feed timeout/error
      }
    })
  );

  // Deduplicate near-duplicates keeping highest-quality version & rank by Impact + Freshness
  return curateTopNews(items, { nowMs });
}

async function fetchEspnMatchBackfill(): Promise<CandidateStory[]> {
  const today = new Date();
  const fmt = (d: Date) =>
    `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(
      d.getUTCDate()
    ).padStart(2, '0')}`;
  const tomorrow = new Date(today.getTime() + 24 * 60 * 60 * 1000);
  const dateRange = `${fmt(today)}-${fmt(tomorrow)}`;

  const matches: CandidateStory[] = [];

  await Promise.all(
    ESPN_LEAGUES.map(async (league) => {
      try {
        const url = `https://site.api.espn.com/apis/site/v2/sports/soccer/${league.slug}/scoreboard?dates=${dateRange}`;
        const res = await fetch(url, { signal: AbortSignal.timeout(3500) });
        if (!res.ok) return;
        const json = (await res.json()) as {
          events?: Array<{
            date?: string;
            competitions?: Array<{
              competitors?: Array<{
                homeAway?: string;
                team?: { displayName?: string; logo?: string };
              }>;
              odds?: Array<{ details?: string; overUnder?: number }>;
            }>;
          }>;
        };

        for (const ev of (json.events || []).slice(0, 4)) {
          const comp = ev.competitions?.[0];
          const home = comp?.competitors?.find((c) => c.homeAway === 'home');
          const away = comp?.competitors?.find((c) => c.homeAway === 'away');
          const homeName = stripAllHtml(home?.team?.displayName || '');
          const awayName = stripAllHtml(away?.team?.displayName || '');
          if (!homeName || !awayName) continue;
          if (!isStrictlyMensFootball({ title: `${homeName} ${awayName}`, category: league.name })) {
            continue;
          }

          const kickoffStr = ev.date
            ? new Date(ev.date).toLocaleTimeString('pl-PL', {
                hour: '2-digit',
                minute: '2-digit',
                timeZone: 'Europe/Warsaw',
              })
            : '';

          const matchDesc = [
            league.name,
            kickoffStr ? `Początek o ${kickoffStr}` : null,
            'Składy, forma i pełne statystyki przedmeczowe w serwisie VeloGoal.',
          ]
            .filter(Boolean)
            .join(' · ');

          matches.push({
            title: `Hit dnia: ${homeName} zmierzy się z ${awayName}`,
            subtitle: matchDesc,
            description: matchDesc,
            badge: 'MECZ DNIA',
            club: league.name,
            img: home?.team?.logo || away?.team?.logo,
            imageUrl: home?.team?.logo || away?.team?.logo,
            sourceName: 'ESPN / VeloGoal',
            publishedAt: ev.date || new Date().toISOString(),
            score: league.weight,
          });
        }
      } catch {
        // Ignore single league failure
      }
    })
  );

  return matches.sort((a, b) => b.score - a.score);
}

function hasValidHdPhoto(img?: string): boolean {
  if (!img) return false;
  const trimmed = img.trim();
  if (!/^https?:\/\//i.test(trimmed)) return false;
  if (/spacer|pixel|1x1|blank\.gif|default[-_]?avatar/i.test(trimmed)) return false;
  return true;
}

function isLikelyTeamCrestUrl(img?: string): boolean {
  if (!img) return false;
  return /\/teamlogos\/|\/crest|\/badge|\/logo/i.test(img);
}

function selectTopSevenDistinctStories(candidates: CandidateStory[]): CandidateStory[] {
  const chosen: CandidateStory[] = [];
  const usedClubs = new Set<string>();
  let minorLeagueCount = 0;
  const MAX_MINOR_LEAGUE_STORIES = 1;

  const tryPick = (
    cand: CandidateStory,
    enforceUniqueClub: boolean,
    enforceMinorCap = true
  ): boolean => {
    if (chosen.some((existing) => areNearDuplicateStories(existing, cand))) return false;
    const isMinor = isMinorRegionalStory(cand);
    if (enforceMinorCap && isMinor && minorLeagueCount >= MAX_MINOR_LEAGUE_STORIES) {
      return false;
    }
    const clubKey = normalizeForMatch(cand.club);
    if (
      enforceUniqueClub &&
      clubKey &&
      clubKey !== 'pilka europejska' &&
      usedClubs.has(clubKey)
    ) {
      return false;
    }
    chosen.push(cand);
    if (isMinor) minorLeagueCount += 1;
    if (clubKey && clubKey !== 'pilka europejska') usedClubs.add(clubKey);
    return true;
  };

  // Slot #1 MUST have a valid HD editorial photo (strongly prefer major-league over minor-league)
  const heroMajorEditorial = candidates.find(
    (c) => hasValidHdPhoto(c.img) && !isLikelyTeamCrestUrl(c.img) && !isMinorRegionalStory(c)
  );
  const heroEditorial = candidates.find(
    (c) => hasValidHdPhoto(c.img) && !isLikelyTeamCrestUrl(c.img)
  );
  const heroFallback = candidates.find((c) => hasValidHdPhoto(c.img));
  const heroPick = heroMajorEditorial || heroEditorial || heroFallback || candidates[0];
  if (heroPick) {
    tryPick(heroPick, false, false);
  }

  // Pass 1: Prefer distinct clubs + real images + max 1 minor-league story
  for (const cand of candidates) {
    if (chosen.length >= 7) break;
    if (!hasValidHdPhoto(cand.img)) continue;
    tryPick(cand, true, true);
  }

  // Pass 2: Distinct topics with real images (allow repeating club, still cap minor-league <= 1)
  for (const cand of candidates) {
    if (chosen.length >= 7) break;
    if (!hasValidHdPhoto(cand.img)) continue;
    tryPick(cand, false, true);
  }

  // Pass 3: Distinct topics even without image (still cap minor-league <= 1)
  for (const cand of candidates) {
    if (chosen.length >= 7) break;
    tryPick(cand, false, true);
  }

  // Pass 4: Last-resort fill if fewer than 7 stories exist overall
  for (const cand of candidates) {
    if (chosen.length >= 7) break;
    tryPick(cand, false, false);
  }

  return chosen.slice(0, 7);
}

/**
 * Verifies real image pixel dimensions (`>= 800px` wide) for Slide 1 full-bleed WOW cover.
 * If Story #1 lacks a real `>= 800px` HD photo, promotes the highest-ranked story that DOES
 * have a sharp `>= 800px` photo to Slide 1, and updates story `img` fields to verified HD URLs.
 */
async function ensureSharpHeroStoryFirst(selected: CandidateStory[]): Promise<CandidateStory[]> {
  if (selected.length === 0) return selected;

  const probes = await Promise.all(
    selected.map((story) =>
      story.img || story.articleUrl
        ? probePhotoDimensions(story.img, story.articleUrl, {
            minWidth: MIN_HERO_PHOTO_WIDTH,
            timeoutMs: 2400,
          })
        : Promise.resolve(null)
    )
  );

  // Update each story with its verified HD resolvedUrl (e.g. upgraded CDN or og:image)
  const enriched = selected.map((story, idx) => {
    const probe = probes[idx];
    if (probe?.resolvedUrl) {
      return { ...story, img: probe.resolvedUrl, imageUrl: probe.resolvedUrl };
    }
    return story;
  });

  const isSharpHero = (idx: number): boolean => {
    const probe = probes[idx];
    return Boolean(
      probe &&
        probe.width >= MIN_HERO_PHOTO_WIDTH &&
        !isLikelyTeamCrestUrl(probe.resolvedUrl)
    );
  };

  if (isSharpHero(0)) {
    return enriched;
  }

  // Prefer promoting the highest-ranked non-minor-league story with a sharp >= 800px photo
  let promoteIdx = enriched.findIndex(
    (st, idx) => idx > 0 && isSharpHero(idx) && !isMinorRegionalStory(st)
  );
  if (promoteIdx === -1) {
    promoteIdx = enriched.findIndex((_st, idx) => idx > 0 && isSharpHero(idx));
  }

  if (promoteIdx > 0) {
    const promoted = enriched[promoteIdx];
    const reordered = [
      promoted,
      ...enriched.slice(0, promoteIdx),
      ...enriched.slice(promoteIdx + 1),
    ];
    return reordered;
  }

  return enriched;
}

function parseRequestBody(raw: unknown): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  if (typeof raw === 'object') return raw as Record<string, unknown>;
  return {};
}

function extractCustomStoriesFromBody(body: Record<string, unknown>): Daily4StoryInput[] | null {
  if (!Array.isArray(body.stories) || body.stories.length < 7) return null;
  const parsed: Daily4StoryInput[] = [];
  for (const raw of body.stories.slice(0, 7)) {
    if (!raw || typeof raw !== 'object') continue;
    const obj = raw as Record<string, unknown>;
    const title = stripAllHtml(typeof obj.title === 'string' ? obj.title : '');
    const description = stripAllHtml(
      (typeof obj.description === 'string' ? obj.description : '') ||
        (typeof obj.subtitle === 'string' ? obj.subtitle : '')
    );
    const explicitClub = stripAllHtml(
      (typeof obj.club === 'string' ? obj.club : '') ||
        (typeof obj.clubName === 'string' ? obj.clubName : '')
    );
    const club = explicitClub || detectClubTag(title, description);
    const img =
      (typeof obj.img === 'string' ? obj.img.trim() : '') ||
      (typeof obj.imageUrl === 'string' ? obj.imageUrl.trim() : '') ||
      undefined;
    const articleUrl =
      (typeof obj.articleUrl === 'string' ? obj.articleUrl.trim() : '') ||
      (typeof obj.url === 'string' ? obj.url.trim() : '') ||
      undefined;
    const accent =
      (typeof obj.accent === 'string' ? obj.accent.trim() : '') ||
      (typeof obj.accentHex === 'string' ? obj.accentHex.trim() : '') ||
      undefined;
    if (!title) continue;
    parsed.push({
      title,
      description,
      club,
      img,
      articleUrl,
      accent,
    });
  }
  return parsed.length === 7 ? parsed : null;
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method === 'OPTIONS') {
    res.setHeader?.('Allow', 'GET, POST, OPTIONS');
    res.status(204).end?.();
    return;
  }

  try {
    if (req.method && req.method !== 'GET' && req.method !== 'POST') {
      res.status(405).json({ ok: false, error: 'Method Not Allowed' });
      return;
    }

    const parsedUrl = new URL(
      req.url || '/api/cron/publish-ig',
      'https://velogoal.vercel.app'
    );
    const isForce = parsedUrl.searchParams.get('force') === '1';

    if (isForce) {
      const auth = verifyAdminRequest(req);
      if (!auth.ok) {
        res.status(auth.status).json({
          ok: false,
          error:
            auth.status === 503
              ? auth.error || 'Admin auth not configured'
              : 'Nieautoryzowane żądanie administratora.',
        });
        return;
      }
    } else {
      const cronSecret = (process.env.CRON_SECRET || '').trim();
      if (!cronSecret) {
        res.status(503).json({
          ok: false,
          error: 'CRON_SECRET not configured',
        });
        return;
      }
      const authValue = getHeader(req.headers, 'authorization');
      if (!timingSafeStringEqual(authValue, `Bearer ${cronSecret}`)) {
        res.status(401).json({ ok: false, error: 'Unauthorized cron request' });
        return;
      }
    }

    const todayPl = getTodayPolishDate();

    // Check last 5 IG captions to avoid posting Podsumowanie Dnia twice on the same Polish date
    if (!isForce) {
      const recentPosts = await fetchRecentInstagramPosts(5);
      const alreadyPublishedToday = recentPosts.some((post) => {
        const cap = (post.caption || '').toLowerCase();
        return cap.includes('podsumowanie dnia') && cap.includes(todayPl);
      });
      if (alreadyPublishedToday) {
        res.status(200).json({
          ok: true,
          skipped: true,
          reason: 'Already published today',
          date: todayPl,
        });
        return;
      }
    }

    const reqBody = isForce && req.method === 'POST' ? parseRequestBody(req.body) : {};
    const customStories = extractCustomStoriesFromBody(reqBody);
    const customCaptionRaw =
      typeof reqBody.caption === 'string' ? reqBody.caption.trim() : '';

    let rawSeven: Daily4StoryInput[] = [];

    if (customStories) {
      rawSeven = customStories;
    } else {
      const rssCandidates = await fetchRssCandidates();
      let pool = rssCandidates;
      if (selectTopSevenDistinctStories(pool).length < 7) {
        const matchBackfill = await fetchEspnMatchBackfill();
        pool = curateTopNews([...rssCandidates, ...matchBackfill]);
      }

      const initialSelected = selectTopSevenDistinctStories(pool);
      if (initialSelected.length < 7) {
        res.status(503).json({
          ok: false,
          error:
            'Nie udało się zebrać 7 różnych wiadomości piłkarskich do Podsumowania Dnia.',
        });
        return;
      }

      // Enforce real >= 800px HD cover photo for Slide 1 (promote sharpest story if #1 lacks HD)
      const selected = await ensureSharpHeroStoryFirst(initialSelected);

      rawSeven = selected.map((item) => ({
        title: stripAllHtml(item.title),
        description: stripAllHtml(item.description || item.subtitle || ''),
        club: stripAllHtml(item.club),
        img: item.img,
        articleUrl: item.articleUrl,
        sourceName: item.sourceName,
      }));
    }

    // Rewrite/translate all 7 stories to crisp, journalistic Polish (Gemini 2.5 Flash batch + normalized fallback)
    const rewritten = await rewriteNewsToPolishBatch(
      rawSeven.map((st) => ({
        title: st.title,
        description: st.description || st.subtitle || '',
        club: st.club,
        sourceName: st.sourceName,
      }))
    );

    const translatedStories: Daily4StoryInput[] = rawSeven.map((item, idx) => {
      const edited = rewritten[idx];
      const isHero = idx === 0;
      const cleanTitle = stripAllHtml(edited?.title || item.title);
      const cleanDesc = stripAllHtml(edited?.description || item.description || '');
      const title = fitCleanText(cleanTitle || item.title, isHero ? 110 : 96);
      const description = fitCleanText(
        cleanDesc || 'Najważniejsze szczegóły i reakcje znajdziesz w serwisie VeloGoal.',
        isHero ? 125 : 118
      );
      return {
        title,
        description,
        subtitle: description,
        club: truncateWords(stripAllHtml(item.club || 'Piłka Europejska'), isHero ? 28 : 26),
        img: item.img,
        articleUrl: item.articleUrl,
        accent: item.accent,
        sourceName: item.sourceName,
      };
    });

    const imageUrls = buildDaily4OgImageUrls({
      dateLabel: todayPl,
      stories: translatedStories,
      handle: INSTAGRAM_HANDLE,
    });

    const rawCaption = customCaptionRaw
      ? sanitizeTikTokCaption(await ensurePolish(customCaptionRaw))
      : buildDaily4Caption({
          dateLabel: todayPl,
          stories: translatedStories,
        });
    const caption = rawCaption.replace(/[<>]/g, '');

    const publishResult = await publishInstagramCarousel({
      imageUrls,
      caption,
      allowSingleFallback: false,
    });

    if (!publishResult.ok) {
      res.status(publishResult.status || 502).json({
        ok: false,
        mode: publishResult.mode || 'carousel',
        status: publishResult.status || 502,
        error:
          publishResult.error ||
          'Nie udało się opublikować 4-slajdowej karuzeli (7 newsów) na Instagramie.',
        metaError: publishResult.metaError,
        imageUrl: publishResult.imageUrl,
        imageUrls: publishResult.imageUrls || imageUrls,
        date: todayPl,
        slidesCount: 4,
        storiesCount: 7,
        titles: translatedStories.map((s) => s.title),
      });
      return;
    }

    res.status(200).json({
      ok: true,
      mode: publishResult.mode || 'carousel',
      igMediaId: publishResult.igMediaId,
      creationId: publishResult.creationId,
      date: todayPl,
      slidesCount: 4,
      storiesCount: 7,
      titles: translatedStories.map((s) => s.title),
      imageUrls: publishResult.imageUrls || imageUrls,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Nieoczekiwany błąd serwera w /api/cron/publish-ig';
    res.status(500).json({
      ok: false,
      error: message,
    });
  }
}
