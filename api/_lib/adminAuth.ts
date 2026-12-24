import crypto from 'node:crypto';

export const ADMIN_SESSION_COOKIE = 'vg_admin_session';
export const ADMIN_SESSION_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const RATE_LIMIT_MAX_ATTEMPTS = 5;

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const failedAttemptsByIp = new Map<string, RateLimitEntry>();

export interface AdminAuthRequest {
  headers: Record<string, string | string[] | undefined>;
  socket?: { remoteAddress?: string | null };
}

export interface AdminVerifyResult {
  ok: boolean;
  status: number;
  error?: string;
}

export function readHeader(
  headers: Record<string, string | string[] | undefined>,
  name: string
): string {
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower) {
      if (Array.isArray(v)) return (v[0] || '').trim();
      return typeof v === 'string' ? v.trim() : '';
    }
  }
  return '';
}

export function getConfiguredAdminPassword(): string {
  return (process.env.ADMIN_PASSWORD || process.env.ADMIN_PIN || '').trim();
}

export function isAdminAuthConfigured(): boolean {
  return getConfiguredAdminPassword().length > 0;
}

function getSessionSecret(): string {
  return (
    process.env.ADMIN_SESSION_SECRET ||
    process.env.ADMIN_PASSWORD ||
    process.env.ADMIN_PIN ||
    ''
  ).trim();
}

/**
 * Timing-safe string comparison using SHA-256 digests so differing lengths
 * never throw and never leak length information.
 */
export function timingSafeStringEqual(a: string, b: string): boolean {
  if (!a || !b) return false;
  const digestA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const digestB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

export function createAdminSessionToken(nowSec = Math.floor(Date.now() / 1000)): string | null {
  const secret = getSessionSecret();
  if (!secret) return null;

  const payload = {
    role: 'admin',
    iat: nowSec,
    exp: nowSec + ADMIN_SESSION_TTL_SECONDS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', secret)
    .update(encodedPayload)
    .digest('base64url');

  return `${encodedPayload}.${signature}`;
}

export function verifyAdminSessionToken(token: string): boolean {
  const secret = getSessionSecret();
  if (!secret || !token) return false;

  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0 || dotIdx !== token.lastIndexOf('.')) return false;

  const encodedPayload = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
  if (!encodedPayload || !providedSig) return false;

  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(encodedPayload)
    .digest('base64url');

  if (!timingSafeStringEqual(providedSig, expectedSig)) return false;

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as { role?: unknown; exp?: unknown };
    if (parsed.role !== 'admin') return false;
    if (typeof parsed.exp !== 'number' || !Number.isFinite(parsed.exp)) return false;
    const nowSec = Math.floor(Date.now() / 1000);
    return parsed.exp > nowSec;
  } catch {
    return false;
  }
}

export function parseCookies(cookieHeader: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

export function extractSessionToken(req: AdminAuthRequest): string {
  const headerToken = readHeader(req.headers, 'x-admin-token');
  if (headerToken) return headerToken;

  const cookieHeader = readHeader(req.headers, 'cookie');
  if (!cookieHeader) return '';
  const cookies = parseCookies(cookieHeader);
  return (cookies[ADMIN_SESSION_COOKIE] || '').trim();
}

export function buildAdminSessionCookie(token: string): string {
  return `${ADMIN_SESSION_COOKIE}=${encodeURIComponent(
    token
  )}; Max-Age=${ADMIN_SESSION_TTL_SECONDS}; HttpOnly; Secure; SameSite=Lax; Path=/`;
}

export function buildClearAdminSessionCookie(): string {
  return `${ADMIN_SESSION_COOKIE}=; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; Secure; SameSite=Lax; Path=/`;
}

export function getClientIp(req: AdminAuthRequest): string {
  const forwarded = readHeader(req.headers, 'x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = readHeader(req.headers, 'x-real-ip');
  if (realIp) return realIp;
  const remote = req.socket?.remoteAddress?.trim();
  return remote || 'unknown';
}

function pruneExpiredRateLimits(nowMs: number): void {
  if (failedAttemptsByIp.size <= 500) return;
  for (const [ip, entry] of failedAttemptsByIp.entries()) {
    if (entry.resetAt <= nowMs) {
      failedAttemptsByIp.delete(ip);
    }
  }
}

export function checkLoginRateLimit(
  req: AdminAuthRequest
): { allowed: boolean; retryAfterSec?: number } {
  const nowMs = Date.now();
  const ip = getClientIp(req);
  const entry = failedAttemptsByIp.get(ip);
  if (!entry) return { allowed: true };

  if (entry.resetAt <= nowMs) {
    failedAttemptsByIp.delete(ip);
    return { allowed: true };
  }

  if (entry.count >= RATE_LIMIT_MAX_ATTEMPTS) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - nowMs) / 1000)),
    };
  }

  return { allowed: true };
}

export function recordFailedLoginAttempt(req: AdminAuthRequest): void {
  const nowMs = Date.now();
  pruneExpiredRateLimits(nowMs);
  const ip = getClientIp(req);
  const entry = failedAttemptsByIp.get(ip);
  if (!entry || entry.resetAt <= nowMs) {
    failedAttemptsByIp.set(ip, {
      count: 1,
      resetAt: nowMs + RATE_LIMIT_WINDOW_MS,
    });
    return;
  }
  entry.count += 1;
}

export function clearFailedLoginAttempts(req: AdminAuthRequest): void {
  failedAttemptsByIp.delete(getClientIp(req));
}

export function verifyAdminPassword(candidate: string): {
  configured: boolean;
  valid: boolean;
} {
  const expected = getConfiguredAdminPassword();
  if (!expected) {
    return { configured: false, valid: false };
  }
  const trimmed = candidate.trim();
  if (!trimmed) {
    return { configured: true, valid: false };
  }
  return {
    configured: true,
    valid: timingSafeStringEqual(trimmed, expected),
  };
}

export function verifyAdminRequest(req: AdminAuthRequest): AdminVerifyResult {
  const expected = getConfiguredAdminPassword();
  if (!expected) {
    return {
      ok: false,
      status: 503,
      error: 'Admin auth not configured',
    };
  }

  const sessionToken = extractSessionToken(req);
  if (sessionToken && verifyAdminSessionToken(sessionToken)) {
    return { ok: true, status: 200 };
  }

  const providedPassword =
    readHeader(req.headers, 'x-admin-password') ||
    readHeader(req.headers, 'x-admin-pin');
  if (providedPassword && timingSafeStringEqual(providedPassword, expected)) {
    return { ok: true, status: 200 };
  }

  return {
    ok: false,
    status: 401,
    error: 'Unauthorized',
  };
}
