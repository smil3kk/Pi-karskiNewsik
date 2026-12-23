import {
  buildCarouselOgImageUrls,
  buildPolishCaption,
  fetchRecentInstagramPosts,
  maybePolishCaptionWithGemini,
  publishInstagramCarousel,
  type IgPostCategory,
} from '../_lib/instagram.js';

export const maxDuration = 60;

interface ApiRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
}

interface ApiResponse {
  status: (code: number) => ApiResponse;
  json: (payload: unknown) => void;
}

interface CandidateItem {
  category: IgPostCategory;
  title: string;
  subtitle: string;
  badge: string;
  club: string;
  img?: string;
  sourceName: string;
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

const WOMENS_EXCLUSION_RE =
  /\b(women|women's|womens|wsl|nwsl|uwcl|lionesses|femeni|femenino|feminine|ladies|frauen|kobiet|kobieca|u-?17|u-?18|u-?19|u-?20|u-?21|youth)\b/i;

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
  'Legia Warszawa',
  'Lech Poznań',
  'Raków Częstochowa',
  'Jagiellonia',
  'Polska',
];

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
  return 'Europa · TOP';
}

function inferCategoryFromCaption(caption: string): IgPostCategory {
  const lower = caption.toLowerCase();
  if (
    lower.includes('18+') ||
    lower.includes('#typydnia') ||
    lower.includes('#meczdnia') ||
    lower.includes('value pick')
  ) {
    return 'match';
  }
  if (lower.includes('#transfery') || lower.includes('#mercato') || lower.includes('💣')) {
    return 'transfer';
  }
  return 'news';
}

function getCategoryOrder(lastCategory: IgPostCategory | null): IgPostCategory[] {
  if (lastCategory === 'news') return ['transfer', 'match', 'news'];
  if (lastCategory === 'transfer') return ['match', 'news', 'transfer'];
  if (lastCategory === 'match') return ['news', 'transfer', 'match'];
  return ['news', 'transfer', 'match'];
}

function isDuplicateOfRecent(candidate: CandidateItem, recentCaptions: string[]): boolean {
  if (recentCaptions.length === 0) return false;
  const candNorm = normalizeForMatch(candidate.title);
  const candWords = candNorm.split(' ').filter((w) => w.length >= 4);
  const clubNorm = normalizeForMatch(candidate.club);

  for (const caption of recentCaptions) {
    const capNorm = normalizeForMatch(caption);
    if (!capNorm) continue;

    // Direct substring match on first 36 chars of title
    if (candNorm.length >= 20 && capNorm.includes(candNorm.slice(0, 36))) {
      return true;
    }

    // Token overlap check (>= 50% of meaningful title words present in a recent caption)
    if (candWords.length >= 3) {
      let hits = 0;
      for (const word of candWords) {
        if (capNorm.includes(word)) hits += 1;
      }
      if (hits / candWords.length >= 0.55) return true;
    }

    // For match cards, avoid posting the same club matchup again
    if (
      candidate.category === 'match' &&
      clubNorm.length >= 5 &&
      capNorm.includes(clubNorm) &&
      capNorm.includes('18+')
    ) {
      return true;
    }
  }
  return false;
}

async function fetchRssCandidates(): Promise<CandidateItem[]> {
  const items: CandidateItem[] = [];

  await Promise.all(
    RSS_FEEDS.map(async (feed) => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 4000);
      try {
        const res = await fetch(feed.url, {
          signal: controller.signal,
          headers: { 'User-Agent': 'VeloGoalBot/1.0 (+https://velogoal.vercel.app)' },
        });
        if (!res.ok) return;
        const xml = await res.text();
        const itemMatches = xml.match(/<item\b[\s\S]*?<\/item>/gi) || [];

        for (const rawItem of itemMatches.slice(0, 12)) {
          const titleRaw = rawItem.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '';
          const descRaw =
            rawItem.match(/<description[^>]*>([\s\S]*?)<\/description>/i)?.[1] || '';
          const mediaUrl =
            rawItem.match(/<media:thumbnail[^>]+url=["']([^"']+)["']/i)?.[1] ||
            rawItem.match(/<media:content[^>]+url=["']([^"']+)["']/i)?.[1] ||
            rawItem.match(/<enclosure[^>]+url=["']([^"']+)["']/i)?.[1] ||
            undefined;

          const title = decodeXmlEntities(titleRaw);
          const subtitle = decodeXmlEntities(descRaw).slice(0, 190);
          if (!title || title.length < 18) continue;
          if (WOMENS_EXCLUSION_RE.test(`${title} ${subtitle}`)) continue;

          const isTransfer = TRANSFER_RE.test(`${title} ${subtitle}`);
          const club = detectClub(`${title} ${subtitle}`);
          const clubBoost = club !== 'Europa · TOP' ? 15 : 0;

          items.push({
            category: isTransfer ? 'transfer' : 'news',
            title,
            subtitle,
            badge: isTransfer ? 'TRANSFERY' : 'TOP NEWS',
            club,
            img: mediaUrl,
            sourceName: feed.name,
            score: feed.priority * 10 + clubBoost + (mediaUrl ? 8 : 0),
          });
        }
      } catch {
        // Ignore single feed failure
      } finally {
        clearTimeout(timeout);
      }
    })
  );

  return items.sort((a, b) => b.score - a.score);
}

async function fetchEspnMatchCandidates(): Promise<CandidateItem[]> {
  const today = new Date();
  const fmt = (d: Date) =>
    `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(
      d.getUTCDate()
    ).padStart(2, '0')}`;
  const tomorrow = new Date(today.getTime() + 24 * 60 * 60 * 1000);
  const dateRange = `${fmt(today)}-${fmt(tomorrow)}`;

  const matches: CandidateItem[] = [];

  await Promise.all(
    ESPN_LEAGUES.map(async (league) => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 4000);
      try {
        const url = `https://site.api.espn.com/apis/site/v2/sports/soccer/${league.slug}/scoreboard?dates=${dateRange}`;
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok) return;
        const json = (await res.json()) as {
          events?: Array<{
            name?: string;
            date?: string;
            status?: { type?: { state?: string; shortDetail?: string } };
            competitions?: Array<{
              competitors?: Array<{
                homeAway?: string;
                team?: { displayName?: string; logo?: string };
                records?: Array<{ summary?: string }>;
              }>;
              odds?: Array<{ details?: string; overUnder?: number }>;
            }>;
          }>;
        };

        for (const ev of (json.events || []).slice(0, 6)) {
          const state = ev.status?.type?.state || 'pre';
          if (state === 'post') continue;

          const comp = ev.competitions?.[0];
          const home = comp?.competitors?.find((c) => c.homeAway === 'home');
          const away = comp?.competitors?.find((c) => c.homeAway === 'away');
          const homeName = home?.team?.displayName || '';
          const awayName = away?.team?.displayName || '';
          if (!homeName || !awayName) continue;
          if (WOMENS_EXCLUSION_RE.test(`${homeName} ${awayName}`)) continue;

          const oddsDetail = comp?.odds?.[0]?.details;
          const overUnder = comp?.odds?.[0]?.overUnder;
          const kickoffStr = ev.date
            ? new Date(ev.date).toLocaleTimeString('pl-PL', {
                hour: '2-digit',
                minute: '2-digit',
                timeZone: 'Europe/Warsaw',
              })
            : '';

          const title = `${homeName} vs ${awayName}`;
          const statParts = [
            league.name,
            kickoffStr ? `Start ${kickoffStr} CET` : null,
            oddsDetail ? `Faworyt: ${oddsDetail}` : null,
            typeof overUnder === 'number' ? `Linia goli: ${overUnder}` : 'Analiza formy i xG na VeloGoal',
          ].filter(Boolean);

          const isMarquee =
            MAJOR_CLUBS.some((c) => homeName.includes(c) || awayName.includes(c)) ? 25 : 0;

          matches.push({
            category: 'match',
            title,
            subtitle: statParts.join(' · '),
            badge: 'MECZ DNIA · VALUE PICK',
            club: league.name,
            img: home?.team?.logo || away?.team?.logo,
            sourceName: 'ESPN / VeloGoal Stats',
            score: league.weight + isMarquee + (oddsDetail ? 12 : 0),
          });
        }
      } catch {
        // Ignore single league failure
      } finally {
        clearTimeout(timeout);
      }
    })
  );

  return matches.sort((a, b) => b.score - a.score);
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  try {
    if (req.method && req.method !== 'GET' && req.method !== 'POST') {
      res.status(405).json({ ok: false, error: 'Method Not Allowed' });
      return;
    }

    const cronSecret = (process.env.CRON_SECRET || '').trim();
    if (cronSecret) {
      const auth = req.headers.authorization || req.headers.Authorization;
      const authValue = Array.isArray(auth) ? auth[0] : auth || '';
      if (authValue !== `Bearer ${cronSecret}`) {
        res.status(401).json({ ok: false, error: 'Unauthorized cron request' });
        return;
      }
    }

    // Zero-DB duplicate & rotation check using last 10 posts from Meta Graph API
    const recentPosts = await fetchRecentInstagramPosts(10);
    const recentCaptions = recentPosts.map((p) => p.caption).filter(Boolean);
    const lastCategory: IgPostCategory | null =
      recentCaptions.length > 0 ? inferCategoryFromCaption(recentCaptions[0]) : null;
    const preferredOrder = getCategoryOrder(lastCategory);

    const [rssCandidates, matchCandidates] = await Promise.all([
      fetchRssCandidates(),
      fetchEspnMatchCandidates(),
    ]);

    const byCategory: Record<IgPostCategory, CandidateItem[]> = {
      news: rssCandidates.filter((c) => c.category === 'news'),
      transfer: rssCandidates.filter((c) => c.category === 'transfer'),
      match: matchCandidates,
    };

    let chosen: CandidateItem | null = null;
    for (const cat of preferredOrder) {
      const fresh = byCategory[cat].find((cand) => !isDuplicateOfRecent(cand, recentCaptions));
      if (fresh) {
        chosen = fresh;
        break;
      }
    }

    if (!chosen) {
      res.status(200).json({
        ok: true,
        skipped: true,
        reason: 'No fresh unseen football item found compared to last 10 IG posts.',
        lastCategory,
      });
      return;
    }

    const question =
      chosen.category === 'transfer'
        ? 'Dobra decyzja czy ryzykowny ruch? Daj znać w komentarzu!'
        : chosen.category === 'match'
          ? 'Jaki wynik obstawiasz w tym meczu? Pisz w komentarzu!'
          : 'Co o tym sądzisz? Napisz swoją opinię w komentarzu!';

    const points = [
      chosen.subtitle || chosen.title,
      `Klub / Liga: ${chosen.club}`,
      `Źródło: ${chosen.sourceName} · Pełny raport na żywo na VeloGoal`,
    ];

    const deterministicCaption = buildPolishCaption({
      type: chosen.category,
      title: chosen.title,
      subtitle: chosen.subtitle,
      club: chosen.club,
      sourceName: chosen.sourceName,
      question,
    });

    const caption = await maybePolishCaptionWithGemini(deterministicCaption, {
      type: chosen.category,
      title: chosen.title,
      club: chosen.club,
    });

    const imageUrls = buildCarouselOgImageUrls({
      title: chosen.title,
      subtitle: chosen.subtitle,
      points,
      question,
      badge: chosen.badge,
      club: chosen.club,
      img: chosen.img,
      type: chosen.category,
      handle: '@velogoal3k',
    });

    const publishResult = await publishInstagramCarousel({ imageUrls, caption });

    if (!publishResult.ok) {
      res.status(publishResult.status || 502).json({
        ...publishResult,
        attemptedCategory: chosen.category,
        attemptedTitle: chosen.title,
        lastCategory,
      });
      return;
    }

    res.status(200).json({
      ok: true,
      mode: publishResult.mode || 'carousel',
      igMediaId: publishResult.igMediaId,
      creationId: publishResult.creationId,
      imageUrl: publishResult.imageUrl,
      imageUrls: publishResult.imageUrls,
      category: chosen.category,
      previousCategory: lastCategory,
      title: chosen.title,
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
