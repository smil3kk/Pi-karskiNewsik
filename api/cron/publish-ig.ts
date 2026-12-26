import {
  timingSafeStringEqual,
  verifyAdminRequest,
} from '../_lib/adminAuth.js';
import {
  buildRoundupCaption,
  buildRoundupOgImageUrls,
  fetchRecentInstagramPosts,
  publishInstagramCarousel,
  type RoundupStoryInput,
} from '../_lib/instagram.js';
import {
  areNearDuplicateStories,
  cleanRssText,
  computeArticleImpactScore,
  curateTopNews,
  isHighQualityArticle,
  isStrictlyMensFootball,
} from '../_lib/newsFilter.js';
import { ensurePolish, fitCleanText, truncateWords } from '../_lib/translatePl.js';

export const maxDuration = 60;

interface ApiRequest {
  method?: string;
  url?: string;
  headers: Record<string, string | string[] | undefined>;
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

const MAJOR_CLUBS = [
  'Real Madrid',
  'Barcelona',
  'Manchester City',
  'Arsenal',
  'Liverpool',
  'Manchester United',
  'Chelsea',
  'Bayern Munich',
  'Bayern',
  'Borussia Dortmund',
  'Inter Milan',
  'Inter',
  'AC Milan',
  'Juventus',
  'Napoli',
  'PSG',
  'Paris Saint-Germain',
  'Atletico Madrid',
  'Tottenham',
  'Newcastle',
  'Aston Villa',
  'Leverkusen',
  'Legia Warszawa',
  'Lech Poznań',
  'Raków Częstochowa',
  'Jagiellonia',
  'Polska',
];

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
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function detectClub(text: string): string {
  const lower = text.toLowerCase();
  for (const club of MAJOR_CLUBS) {
    if (lower.includes(club.toLowerCase())) return club;
  }
  return 'Piłka Europejska';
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

        for (const rawItem of itemMatches.slice(0, 14)) {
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
          const club = detectClub(combined);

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
          const homeName = home?.team?.displayName || '';
          const awayName = away?.team?.displayName || '';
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
            'Składy, forma i statystyki na żywo w serwisie VeloGoal.',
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

function selectTopThreeDistinctStories(candidates: CandidateStory[]): CandidateStory[] {
  const chosen: CandidateStory[] = [];
  const usedClubs = new Set<string>();

  // Pass 1: Prefer distinct clubs + real images
  for (const cand of candidates) {
    if (chosen.length >= 3) break;
    if (!cand.img) continue;
    if (chosen.some((existing) => areNearDuplicateStories(existing, cand))) continue;
    const clubKey = normalizeForMatch(cand.club);
    if (clubKey && clubKey !== 'pilka europejska' && usedClubs.has(clubKey)) continue;
    chosen.push(cand);
    if (clubKey && clubKey !== 'pilka europejska') usedClubs.add(clubKey);
  }

  // Pass 2: Distinct topics (even without image or repeating generic club)
  for (const cand of candidates) {
    if (chosen.length >= 3) break;
    if (chosen.some((existing) => areNearDuplicateStories(existing, cand))) continue;
    chosen.push(cand);
  }

  return chosen.slice(0, 3);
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

    const rssCandidates = await fetchRssCandidates();
    let pool = rssCandidates;
    if (selectTopThreeDistinctStories(pool).length < 3) {
      const matchBackfill = await fetchEspnMatchBackfill();
      pool = [...rssCandidates, ...matchBackfill];
    }

    const selected = selectTopThreeDistinctStories(pool);
    if (selected.length < 3) {
      res.status(503).json({
        ok: false,
        error: 'Nie udało się zebrać 3 różnych wiadomości piłkarskich do Podsumowania Dnia.',
      });
      return;
    }

    // Translate every selected headline & full description into clean Polish BEFORE building OG URLs & caption
    const translatedStories = await Promise.all(
      selected.map(async (item): Promise<RoundupStoryInput> => {
        const [plTitleRaw, plSubRaw] = await Promise.all([
          ensurePolish(item.title),
          item.subtitle ? ensurePolish(item.subtitle) : Promise.resolve(''),
        ]);
        const title = fitCleanText(plTitleRaw || item.title, 110);
        const description = fitCleanText(
          plSubRaw || 'Najważniejsze szczegóły i reakcje znajdziesz w serwisie VeloGoal.',
          220
        );
        const subtitle = fitCleanText(description, 150);
        return {
          title,
          subtitle,
          description,
          club: truncateWords(item.club, 32),
          badge: truncateWords(item.badge, 24),
          img: item.img,
          articleUrl: item.articleUrl,
          sourceName: item.sourceName,
        };
      })
    );

    const storiesTuple: [RoundupStoryInput, RoundupStoryInput, RoundupStoryInput] = [
      translatedStories[0],
      translatedStories[1],
      translatedStories[2],
    ];

    const imageUrls = buildRoundupOgImageUrls({
      dateLabel: todayPl,
      stories: storiesTuple,
      handle: '@velogoal3k',
    });

    const caption = buildRoundupCaption({
      dateLabel: todayPl,
      stories: storiesTuple,
    });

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
        error: publishResult.error || 'Nie udało się opublikować 5-slajdowej karuzeli na Instagramie.',
        metaError: publishResult.metaError,
        imageUrl: publishResult.imageUrl,
        imageUrls: publishResult.imageUrls || imageUrls,
        date: todayPl,
        titles: storiesTuple.map((s) => s.title),
      });
      return;
    }

    res.status(200).json({
      ok: true,
      mode: publishResult.mode || 'carousel',
      igMediaId: publishResult.igMediaId,
      creationId: publishResult.creationId,
      date: todayPl,
      slidesCount: 5,
      titles: storiesTuple.map((s) => s.title),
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
