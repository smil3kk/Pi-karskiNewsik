import {
  buildCarouselOgImageUrls,
  buildPolishCaption,
  publishInstagramCarousel,
  type IgPostCategory,
} from './_lib/instagram.js';
import {
  buildCleanSlidePoints,
  ensurePolish,
  truncateWords,
} from './_lib/translatePl.js';

export const maxDuration = 60;

interface ApiRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface ApiResponse {
  status: (code: number) => ApiResponse;
  json: (payload: unknown) => void;
  setHeader: (name: string, value: string) => void;
  end: () => void;
}

function readHeader(
  headers: Record<string, string | string[] | undefined>,
  name: string
): string {
  const direct = headers[name] ?? headers[name.toLowerCase()];
  if (Array.isArray(direct)) return (direct[0] || '').trim();
  return typeof direct === 'string' ? direct.trim() : '';
}

function parseBody(raw: unknown): Record<string, unknown> {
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

export default async function handler(req: ApiRequest, res: ApiResponse) {
  try {
    if (req.method === 'OPTIONS') {
      res.setHeader('Allow', 'POST, OPTIONS');
      res.status(204).end();
      return;
    }

    if (req.method !== 'POST') {
      res.status(405).json({ ok: false, error: 'Method Not Allowed. Use POST.' });
      return;
    }

    const providedPassword =
      readHeader(req.headers, 'x-admin-password') ||
      readHeader(req.headers, 'x-admin-pin');
    const expectedPassword = (process.env.ADMIN_PASSWORD || '1346').trim();
    if (!providedPassword || providedPassword !== expectedPassword) {
      res.status(401).json({
        ok: false,
        error: 'Nieprawidłowe hasło autoryzacji.',
      });
      return;
    }

    const body = parseBody(req.body);
    const rawTitle = typeof body.title === 'string' ? body.title.trim() : '';
    if (!rawTitle) {
      res.status(400).json({ ok: false, error: 'Brak wymaganego pola "title".' });
      return;
    }

    const rawSubtitle = typeof body.subtitle === 'string' ? body.subtitle.trim() : '';
    const rawBadge = typeof body.badge === 'string' ? body.badge.trim() : '';
    const rawClub = typeof body.club === 'string' ? body.club.trim() : '';
    const img = typeof body.img === 'string' ? body.img.trim() : '';
    const rawQuestion = typeof body.question === 'string' ? body.question.trim() : '';
    const rawPoints = Array.isArray(body.points)
      ? body.points
          .filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
          .map((p) => p.trim())
          .slice(0, 3)
      : [];

    const rawType = typeof body.type === 'string' ? body.type.toLowerCase() : 'news';
    const type: IgPostCategory | 'pick' =
      rawType === 'transfer' || rawType === 'match' || rawType === 'pick'
        ? rawType
        : 'news';
    const handle =
      typeof body.handle === 'string' && body.handle.trim()
        ? body.handle.trim()
        : '@velogoal3k';

    const customCaption = typeof body.caption === 'string' ? body.caption.trim() : '';

    // Ensure 100% Polish copy on both slides and Instagram caption (free auto-translation)
    const [plTitle, plSubtitle, plQuestion, plPoints, plCustomCaption] =
      await Promise.all([
        ensurePolish(rawTitle),
        rawSubtitle ? ensurePolish(rawSubtitle) : Promise.resolve(''),
        rawQuestion ? ensurePolish(rawQuestion) : Promise.resolve(''),
        Promise.all(rawPoints.map((pt) => ensurePolish(pt))),
        customCaption ? ensurePolish(customCaption) : Promise.resolve(''),
      ]);

    const title = truncateWords(plTitle || rawTitle, 110);
    const subtitle = truncateWords(plSubtitle, 155);
    const badge = truncateWords(rawBadge, 26);
    const club = truncateWords(rawClub, 34);
    const question = truncateWords(plQuestion, 135);
    const points = buildCleanSlidePoints(
      [
        ...plPoints,
        subtitle,
        club ? `Klub / Liga: ${club}` : '',
        'Pełne statystyki i raport na żywo na velogoal.vercel.app',
      ],
      105
    );

    const caption =
      plCustomCaption ||
      buildPolishCaption({
        type,
        title,
        subtitle,
        club,
        question,
      });

    const imageUrls = buildCarouselOgImageUrls({
      title,
      subtitle,
      points,
      question,
      badge,
      club,
      img,
      type,
      handle,
    });

    const result = await publishInstagramCarousel({ imageUrls, caption });

    if (!result.ok) {
      res.status(result.status || 502).json(result);
      return;
    }

    res.status(200).json({
      ok: true,
      mode: result.mode || 'carousel',
      igMediaId: result.igMediaId,
      creationId: result.creationId,
      imageUrl: result.imageUrl,
      imageUrls: result.imageUrls,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Nieoczekiwany błąd serwera w /api/publish-ig';
    res.status(500).json({
      ok: false,
      error: message,
    });
  }
}
