import {
  buildAdminSessionCookie,
  buildClearAdminSessionCookie,
  checkLoginRateLimit,
  clearFailedLoginAttempts,
  createAdminSessionToken,
  extractSessionToken,
  isAdminAuthConfigured,
  recordFailedLoginAttempt,
  verifyAdminPassword,
  verifyAdminSessionToken,
} from './_lib/adminAuth.js';

interface ApiRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
  socket?: { remoteAddress?: string | null };
}

interface ApiResponse {
  status: (code: number) => ApiResponse;
  json: (payload: unknown) => void;
  setHeader: (name: string, value: string | string[]) => void;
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
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');

  if (req.method === 'OPTIONS') {
    res.setHeader('Allow', 'GET, POST, DELETE, OPTIONS');
    res.status(204).end();
    return;
  }

  if (req.method === 'GET') {
    if (!isAdminAuthConfigured()) {
      res.status(200).json({ authenticated: false });
      return;
    }
    const token = extractSessionToken(req);
    const authenticated = Boolean(token && verifyAdminSessionToken(token));
    res.status(200).json({ authenticated });
    return;
  }

  if (req.method === 'DELETE') {
    res.setHeader('Set-Cookie', buildClearAdminSessionCookie());
    res.status(200).json({ ok: true, authenticated: false });
    return;
  }

  if (req.method === 'POST') {
    if (!isAdminAuthConfigured()) {
      res.status(503).json({
        ok: false,
        error: 'Admin auth not configured',
      });
      return;
    }

    const limit = await checkLoginRateLimit(req);
    if (!limit.allowed) {
      if (limit.retryAfterSec) {
        res.setHeader('Retry-After', String(limit.retryAfterSec));
      }
      if (limit.setCookie) {
        res.setHeader('Set-Cookie', limit.setCookie);
      }
      res.status(429).json({
        ok: false,
        error: 'Too Many Requests. Spróbuj ponownie za kilkanaście minut.',
      });
      return;
    }

    const body = parseBody(req.body);
    const password = typeof body.password === 'string' ? body.password : '';
    const check = verifyAdminPassword(password);

    if (!check.configured) {
      res.status(503).json({
        ok: false,
        error: 'Admin auth not configured',
      });
      return;
    }

    if (!check.valid) {
      const penalty = await recordFailedLoginAttempt(req);
      if (penalty.setCookie) {
        res.setHeader('Set-Cookie', penalty.setCookie);
      }
      if (penalty.retryAfterSec) {
        res.setHeader('Retry-After', String(penalty.retryAfterSec));
      }
      res.status(401).json({
        ok: false,
        error: 'Nieprawidłowe hasło.',
      });
      return;
    }

    const { clearCookie } = await clearFailedLoginAttempts(req);
    const token = createAdminSessionToken();
    if (!token) {
      res.status(503).json({
        ok: false,
        error: 'Admin auth not configured',
      });
      return;
    }

    res.setHeader('Set-Cookie', [buildAdminSessionCookie(token), clearCookie]);
    res.status(200).json({ ok: true });
    return;
  }

  res.setHeader('Allow', 'GET, POST, DELETE, OPTIONS');
  res.status(405).json({ ok: false, error: 'Method Not Allowed' });
}
