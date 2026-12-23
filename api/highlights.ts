export const maxDuration = 15;

interface ApiRequest {
  method?: string;
}

interface ApiResponse {
  status: (code: number) => ApiResponse;
  json: (payload: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

export interface VerifiedHighlightItem {
  title: string;
  competition: string;
  date: string;
  thumbnail: string;
  embedHtml: string;
  matchviewUrl: string;
}

interface ScoreBatVideo {
  title?: string;
  embed?: string;
}

interface ScoreBatEntry {
  title?: string;
  competition?: string;
  matchviewUrl?: string;
  thumbnail?: string;
  date?: string;
  videos?: ScoreBatVideo[];
}

const SCOREBAT_FEED_URL = 'https://www.scorebat.com/video-api/v3/';

// Strict rejection filter: zero interviews, pressers, reactions, previews, live streams, women's or youth fixtures
const REJECT_RE =
  /\b(interview|interviews|press|conference|reacts|reaction|reactions|speaks|says|post[- ]?match|pre[- ]?match|training|preview|build[- ]?up|women|women's|womens|wsl|uwcl|nwsl|liga\s*f|femenino|femenina|femeni|feminine|frauen|ladies|kobiet|u-?17|u-?18|u-?19|u-?20|u-?21|u-?23|youth|live\s*stream|livestream)\b/i;

// Must clearly indicate real match footage (highlights / extended / goals)
const FOOTAGE_POSITIVE_RE = /\b(highlights?|extended|goals?)\b/i;

// Fixture format: Team A - Team B
const FIXTURE_TITLE_RE = /^[^-–—]{2,}\s+[-–—]\s+[^-–—]{2,}$/;

function extractSanitizedEmbed(rawEmbed: string): string | null {
  if (!rawEmbed || typeof rawEmbed !== 'string') return null;
  const srcMatch = rawEmbed.match(/<iframe[^>]+src=["'](https:\/\/[^"'\s<>]+)["']/i);
  if (!srcMatch?.[1]) return null;
  const safeSrc = srcMatch[1].replace(/&amp;/g, '&');
  if (!/^https:\/\/[a-z0-9.-]+\//i.test(safeSrc)) return null;
  return `<iframe src="${safeSrc}" frameborder="0" allowfullscreen allow="autoplay; fullscreen; encrypted-media; picture-in-picture" style="width:100%;height:100%;border:0;"></iframe>`;
}

function isSafeHttpsUrl(raw?: string): string {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : '';
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  res.setHeader('Cache-Control', 'public, s-maxage=900, stale-while-revalidate=1800');

  if (req.method && req.method !== 'GET') {
    res.status(405).json({ highlights: [] });
    return;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4500);

  try {
    const upstream = await fetch(SCOREBAT_FEED_URL, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      },
    });

    if (!upstream.ok) {
      res.status(200).json({ highlights: [] });
      return;
    }

    const payload = (await upstream.json()) as { response?: ScoreBatEntry[] };
    const entries = Array.isArray(payload?.response) ? payload.response : [];

    const highlights: VerifiedHighlightItem[] = [];
    const seenFixtures = new Set<string>();

    for (const entry of entries) {
      const title = (entry.title || '').trim();
      const competition = (entry.competition || '').trim();
      const date = (entry.date || '').trim();
      const thumbnail = isSafeHttpsUrl(entry.thumbnail);
      const matchviewUrl = isSafeHttpsUrl(entry.matchviewUrl);

      if (!title || !FIXTURE_TITLE_RE.test(title)) continue;
      if (REJECT_RE.test(`${title} ${competition}`)) continue;

      const videos = Array.isArray(entry.videos) ? entry.videos : [];
      // Prefer "Extended Highlights" or "Highlights" over generic clips
      const rankedVideos = [...videos].sort((a, b) => {
        const aTitle = (a.title || '').toLowerCase();
        const bTitle = (b.title || '').toLowerCase();
        const score = (t: string) =>
          t.includes('extended') ? 3 : t.includes('highlight') ? 2 : t.includes('goal') ? 1 : 0;
        return score(bTitle) - score(aTitle);
      });

      let chosenEmbed: string | null = null;
      for (const vid of rankedVideos) {
        const vidTitle = (vid.title || '').trim();
        if (!vidTitle) continue;
        if (REJECT_RE.test(vidTitle)) continue;
        if (!FOOTAGE_POSITIVE_RE.test(vidTitle)) continue;
        const sanitized = extractSanitizedEmbed(vid.embed || '');
        if (sanitized) {
          chosenEmbed = sanitized;
          break;
        }
      }

      if (!chosenEmbed) continue;

      const dedupeKey = `${title.toLowerCase()}|${date.slice(0, 10)}`;
      if (seenFixtures.has(dedupeKey)) continue;
      seenFixtures.add(dedupeKey);

      highlights.push({
        title,
        competition,
        date,
        thumbnail,
        embedHtml: chosenEmbed,
        matchviewUrl,
      });
    }

    res.status(200).json({ highlights });
  } catch {
    res.status(200).json({ highlights: [] });
  } finally {
    clearTimeout(timeout);
  }
}
