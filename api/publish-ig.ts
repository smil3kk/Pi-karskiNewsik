import { verifyAdminRequest } from './_lib/adminAuth.js';
import { stripAllHtml } from './_lib/htmlSanitizer.js';
import {
  buildCarouselOgImageUrls,
  buildPolishCaption,
  publishInstagramCarousel,
  type IgPostCategory,
} from './_lib/instagram.js';
import {
  ensurePolish,
  fitCleanText,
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

    const auth = verifyAdminRequest(req);
    if (!auth.ok) {
      res.status(auth.status).json({
        ok: false,
        error:
          auth.status === 503
            ? auth.error || 'Admin auth not configured'
            : 'Nieautoryzowane żądanie. Zaloguj się ponownie w Admin Studio.',
      });
      return;
    }

    const body = parseBody(req.body);
    const rawTitle = stripAllHtml(typeof body.title === 'string' ? body.title : '');
    if (!rawTitle) {
      res.status(400).json({ ok: false, error: 'Brak wymaganego pola "title".' });
      return;
    }

    const rawSubtitle = stripAllHtml(typeof body.subtitle === 'string' ? body.subtitle : '');
    const rawDescription =
      stripAllHtml(typeof body.description === 'string' ? body.description : '') ||
      stripAllHtml(typeof body.body === 'string' ? body.body : '') ||
      rawSubtitle;
    const rawBadge = stripAllHtml(typeof body.badge === 'string' ? body.badge : '');
    const rawClub = stripAllHtml(typeof body.club === 'string' ? body.club : '');
    const rawSourceName = stripAllHtml(typeof body.sourceName === 'string' ? body.sourceName : '');
    const rawAccent = typeof body.accent === 'string' ? body.accent.trim() : '';
    const img = typeof body.img === 'string' ? body.img.trim() : '';
    const articleUrl =
      (typeof body.articleUrl === 'string' ? body.articleUrl.trim() : '') ||
      (typeof body.sourceUrl === 'string' ? body.sourceUrl.trim() : '');
    const rawQuestion = stripAllHtml(typeof body.question === 'string' ? body.question : '');

    const rawType = typeof body.type === 'string' ? body.type.toLowerCase() : 'news';
    const type: IgPostCategory | 'pick' =
      rawType === 'transfer' || rawType === 'match' || rawType === 'pick'
        ? rawType
        : 'news';
    const handle =
      typeof body.handle === 'string' && body.handle.trim()
        ? stripAllHtml(body.handle)
        : '@velogoal3k';

    const customCaption = typeof body.caption === 'string' ? body.caption.trim() : '';

    // Ensure 100% Polish copy on Slide 1 headline, Slide 2 full description, Slide 3 question & IG caption
    const [plTitle, plDescription, plQuestion, plCustomCaption] =
      await Promise.all([
        ensurePolish(rawTitle),
        rawDescription ? ensurePolish(rawDescription) : Promise.resolve(''),
        rawQuestion ? ensurePolish(rawQuestion) : Promise.resolve(''),
        customCaption ? ensurePolish(customCaption) : Promise.resolve(''),
      ]);

    const title = fitCleanText(stripAllHtml(plTitle || rawTitle), 125);
    const description = fitCleanText(stripAllHtml(plDescription || plTitle || rawTitle), 450);
    const subtitle = fitCleanText(stripAllHtml(plDescription || ''), 180);
    const badge = truncateWords(rawBadge, 24);
    const club = truncateWords(rawClub, 32);
    const sourceName = truncateWords(rawSourceName, 44);
    const question = fitCleanText(stripAllHtml(plQuestion), 130);

    const caption = (
      plCustomCaption ||
      buildPolishCaption({
        type,
        title,
        subtitle,
        club,
        sourceName,
        question,
      })
    ).replace(/[<>]/g, '');

    const imageUrls = buildCarouselOgImageUrls({
      title,
      subtitle,
      description,
      question,
      badge,
      club,
      sourceName,
      accent: rawAccent,
      img,
      articleUrl,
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
