import { verifyAdminRequest } from './_lib/adminAuth.js';
import {
  handleAiArticle,
  handleAiDeepArticle,
  handleAiMatch,
  handleAiSocial,
} from './_lib/aiHandlers.js';

export const maxDuration = 30;

const MAX_BODY_BYTES = 24 * 1024; // 24 KB cap

interface ApiRequest {
  method?: string;
  url?: string;
  query?: Record<string, string | string[] | undefined>;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
  socket?: { remoteAddress?: string | null };
}

interface ApiResponse {
  status: (code: number) => ApiResponse;
  json: (payload: unknown) => void;
  setHeader: (name: string, value: string) => void;
  end: () => void;
}

function normalizeRouteSegments(raw: string | string[] | undefined): string {
  if (!raw) return '';
  const joined = Array.isArray(raw) ? raw.join('/') : raw;
  let decoded = joined;
  try {
    decoded = decodeURIComponent(joined);
  } catch {
    // Keep raw string
  }
  return decoded
    .split('/')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
    .join('/');
}

function extractRouteKey(req: ApiRequest): string {
  const fromRoute = normalizeRouteSegments(req.query?.route);
  if (fromRoute) return fromRoute;

  const fromSlug = normalizeRouteSegments(req.query?.slug);
  if (fromSlug) return fromSlug;

  try {
    const parsed = new URL(req.url || '/', 'https://velogoal.vercel.app');
    const urlRoute = normalizeRouteSegments(parsed.searchParams.get('route') || undefined);
    if (urlRoute) return urlRoute;

    const pathname = parsed.pathname.replace(/\/+$/, '');
    const prefix = '/api/ai/';
    if (pathname.toLowerCase().startsWith(prefix)) {
      return normalizeRouteSegments(pathname.slice(prefix.length));
    }
  } catch {
    // Ignore
  }
  return '';
}

function parseValidatedBody(
  req: ApiRequest,
  maxBytes: number
): { ok: true; body: Record<string, unknown> } | { ok: false; status: number; error: string } {
  const clRaw = req.headers['content-length'];
  const clStr = Array.isArray(clRaw) ? clRaw[0] : clRaw;
  const declaredLen = clStr ? Number(clStr) : 0;
  if (Number.isFinite(declaredLen) && declaredLen > maxBytes) {
    return { ok: false, status: 413, error: 'Request payload too large.' };
  }

  const raw = req.body;
  if (!raw) return { ok: true, body: {} };

  if (typeof raw === 'string') {
    if (Buffer.byteLength(raw, 'utf8') > maxBytes) {
      return { ok: false, status: 413, error: 'Request payload too large.' };
    }
    try {
      const parsed = JSON.parse(raw);
      return {
        ok: true,
        body: parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {},
      };
    } catch {
      return { ok: false, status: 400, error: 'Invalid JSON body.' };
    }
  }

  if (typeof raw === 'object') {
    try {
      const serializedLen = Buffer.byteLength(JSON.stringify(raw), 'utf8');
      if (serializedLen > maxBytes) {
        return { ok: false, status: 413, error: 'Request payload too large.' };
      }
    } catch {
      return { ok: false, status: 400, error: 'Invalid request body.' };
    }
    return { ok: true, body: raw as Record<string, unknown> };
  }

  return { ok: true, body: {} };
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    res.setHeader('Allow', 'POST, OPTIONS');
    res.status(204).end();
    return;
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    res.status(405).json({ error: 'Method Not Allowed. Use POST.' });
    return;
  }

  const route = extractRouteKey(req);

  try {
    if (route === 'social') {
      const auth = verifyAdminRequest(req);
      if (!auth.ok) {
        res.status(auth.status).json({
          error:
            auth.status === 503
              ? auth.error || 'Admin auth not configured'
              : 'Unauthorized. Admin login required for AI social generation.',
        });
        return;
      }

      const parsed = parseValidatedBody(req, 16 * 1024);
      if (!parsed.ok) {
        res.status(parsed.status).json({ error: parsed.error });
        return;
      }

      const result = await handleAiSocial(parsed.body);
      res.status(result.status).json(result.payload);
      return;
    }

    if (route === 'article') {
      const parsed = parseValidatedBody(req, 16 * 1024);
      if (!parsed.ok) {
        res.status(parsed.status).json({ error: parsed.error });
        return;
      }

      const result = await handleAiArticle(parsed.body);
      res.status(result.status).json(result.payload);
      return;
    }

    if (route === 'deep-article') {
      const parsed = parseValidatedBody(req, MAX_BODY_BYTES);
      if (!parsed.ok) {
        res.status(parsed.status).json({ error: parsed.error });
        return;
      }

      const result = await handleAiDeepArticle(parsed.body);
      res.status(result.status).json(result.payload);
      return;
    }

    if (route === 'match') {
      const parsed = parseValidatedBody(req, 12 * 1024);
      if (!parsed.ok) {
        res.status(parsed.status).json({ error: parsed.error });
        return;
      }

      const result = await handleAiMatch(parsed.body);
      res.status(result.status).json(result.payload);
      return;
    }

    res.status(404).json({ error: `Unknown AI route: /api/ai/${route}` });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected AI route error';
    res.status(500).json({ error: message });
  }
}
