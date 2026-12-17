import type { NextFunction, Request, RequestHandler, Response } from 'express';
import {
  ADMIN_SESSION_COOKIE_NAME,
  parseCookieHeader,
  verifyAdminPassword,
  verifyAdminSessionToken,
  type AdminAuthOptions,
} from './admin-auth';

export type CronAuthMethod = 'cron_secret' | 'admin_cookie';

export interface CronAuthOptions {
  cronSecret?: string;
  adminAuth?: AdminAuthOptions;
}

export interface CronAuthResult {
  authorized: boolean;
  method: CronAuthMethod | null;
}

export function resolveConfiguredCronSecret(options?: CronAuthOptions): string | null {
  const raw = options?.cronSecret ?? process.env.CRON_SECRET ?? '';
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Verifies the `Authorization: Bearer ${process.env.CRON_SECRET}` header using constant-time comparison.
 * Strictly returns `false` when `CRON_SECRET` is unset so cron routes fail closed in production.
 */
export async function verifyCronBearerSecret(
  req: Request,
  options?: CronAuthOptions
): Promise<boolean> {
  const expectedSecret = resolveConfiguredCronSecret(options);
  if (!expectedSecret) return false;

  const authHeader = req.header('authorization') || '';
  if (!authHeader.startsWith('Bearer ')) return false;
  const submitted = authHeader.slice('Bearer '.length).trim();
  if (!submitted) return false;

  return verifyAdminPassword(submitted, expectedSecret);
}

/**
 * Verifies a signed `HttpOnly` Admin session cookie (`pp_admin_session`) so `/admin`
 * can invoke cron endpoints manually without exposing `CRON_SECRET` to the browser.
 */
export async function verifyAdminSessionCookie(
  req: Request,
  options?: CronAuthOptions
): Promise<boolean> {
  const cookies = parseCookieHeader(req.header('cookie'));
  const sessionCookie = cookies[ADMIN_SESSION_COOKIE_NAME];
  if (!sessionCookie) return false;
  return verifyAdminSessionToken(sessionCookie, options?.adminAuth);
}

/**
 * Allows cron execution ONLY when the request presents either:
 * 1. A valid `Authorization: Bearer ${process.env.CRON_SECRET}` header, OR
 * 2. A verified signed Admin session cookie.
 */
export async function verifyCronOrAdminRequest(
  req: Request,
  options?: CronAuthOptions
): Promise<CronAuthResult> {
  if (await verifyCronBearerSecret(req, options)) {
    return { authorized: true, method: 'cron_secret' };
  }

  if (await verifyAdminSessionCookie(req, options)) {
    return { authorized: true, method: 'admin_cookie' };
  }

  return { authorized: false, method: null };
}

/**
 * Reusable Express middleware protecting `/api/cron/fetch-news`, `/api/cron/fetch-matches`,
 * `/api/cron/publish-ig`, and `/api/cron/cleanup`.
 */
export function requireCronAuth(options?: CronAuthOptions): RequestHandler {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await verifyCronOrAdminRequest(req, options);
      if (!result.authorized) {
        res.status(401).json({
          ok: false,
          code: 'CRON_UNAUTHORIZED',
          error:
            'Unauthorized cron request. Provide a valid Authorization: Bearer CRON_SECRET header or a verified Admin session cookie.',
        });
        return;
      }
      res.locals.cronAuthMethod = result.method;
      next();
    } catch {
      res.status(401).json({
        ok: false,
        code: 'CRON_UNAUTHORIZED',
        error: 'Cron authorization verification failed.',
      });
    }
  };
}
