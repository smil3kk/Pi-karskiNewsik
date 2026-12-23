import {
  buildOgImageUrl,
  buildPolishCaption,
  publishToInstagram,
  type IgPostCategory,
} from './_lib/instagram.js';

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

    const providedPin = readHeader(req.headers, 'x-admin-pin');
    const expectedPin = (process.env.ADMIN_PIN || '2026').trim();
    if (!providedPin || providedPin !== expectedPin) {
      res.status(401).json({
        ok: false,
        error: 'Nieprawidłowy nagłówek x-admin-pin (autoryzacja Admin Studio).',
      });
      return;
    }

    const body = parseBody(req.body);
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    if (!title) {
      res.status(400).json({ ok: false, error: 'Brak wymaganego pola "title".' });
      return;
    }

    const subtitle = typeof body.subtitle === 'string' ? body.subtitle.trim() : '';
    const badge = typeof body.badge === 'string' ? body.badge.trim() : '';
    const club = typeof body.club === 'string' ? body.club.trim() : '';
    const img = typeof body.img === 'string' ? body.img.trim() : '';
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
    const caption =
      customCaption ||
      buildPolishCaption({
        type,
        title,
        subtitle,
        club,
      });

    const imageUrl = buildOgImageUrl({
      title,
      subtitle,
      badge,
      club,
      img,
      type,
      handle,
    });

    const result = await publishToInstagram({ imageUrl, caption });

    if (!result.ok) {
      res.status(result.status || 502).json(result);
      return;
    }

    res.status(200).json({
      ok: true,
      igMediaId: result.igMediaId,
      creationId: result.creationId,
      imageUrl: result.imageUrl,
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
