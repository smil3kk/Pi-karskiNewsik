import { webcrypto } from 'node:crypto';
import type { NextFunction, Request, RequestHandler, Response } from 'express';

const subtle = (globalThis.crypto ?? webcrypto).subtle;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

export const ADMIN_SESSION_COOKIE_NAME = 'pp_admin_session';
export const ADMIN_SESSION_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

// Ephemeral per-process salt mixed into the HMAC signing secret when ADMIN_SESSION_SECRET is not set,
// while still deterministic within a running server instance or overridden in tests.
const DEFAULT_KEY_DOMAIN = 'pitchpulse-admin-hmac-v1';

export interface AdminSessionPayload {
  sub: 'admin';
  iat: number;
  exp: number;
  v: 1;
}

export interface AdminAuthOptions {
  adminPassword?: string;
  sessionSecret?: string;
}

function toBase64Url(bytes: Uint8Array): string {
  return Buffer.from(bytes)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function fromBase64Url(input: string): Uint8Array | null {
  if (!input || !/^[A-Za-z0-9_-]+$/.test(input)) return null;
  try {
    const padded = input.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (padded.length % 4)) % 4;
    const buf = Buffer.from(padded + '='.repeat(padLen), 'base64');
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

export function resolveConfiguredAdminPassword(options?: AdminAuthOptions): string | null {
  const candidate =
    options?.adminPassword ?? process.env.ADMIN_PASSWORD ?? process.env.ADMIN_SECRET ?? '';
  const trimmed = candidate.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function resolveSigningSecret(options?: AdminAuthOptions): string | null {
  const explicit = (options?.sessionSecret ?? process.env.ADMIN_SESSION_SECRET ?? '').trim();
  if (explicit) return `${DEFAULT_KEY_DOMAIN}:${explicit}`;
  const password = resolveConfiguredAdminPassword(options);
  if (!password) return null;
  return `${DEFAULT_KEY_DOMAIN}:${password}`;
}

async function importHmacKey(secret: string): Promise<webcrypto.CryptoKey> {
  return subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

/**
 * Constant-time password verification using Web Crypto HMAC-SHA256 digests.
 * Hashing both inputs first prevents timing leaks on password length as well as characters.
 */
export async function verifyAdminPassword(
  submittedPassword: string,
  expectedPassword: string
): Promise<boolean> {
  if (!submittedPassword || !expectedPassword) return false;
  const key = await importHmacKey(`${DEFAULT_KEY_DOMAIN}:password-compare`);
  const [sigA, sigB] = await Promise.all([
    subtle.sign('HMAC', key, encoder.encode(submittedPassword)),
    subtle.sign('HMAC', key, encoder.encode(expectedPassword)),
  ]);
  const bytesA = new Uint8Array(sigA);
  const bytesB = new Uint8Array(sigB);
  if (bytesA.length !== bytesB.length) return false;
  let diff = 0;
  for (let i = 0; i < bytesA.length; i += 1) {
    diff |= bytesA[i] ^ bytesB[i];
  }
  return diff === 0;
}

export async function signAdminSessionToken(
  options?: AdminAuthOptions,
  ttlSeconds: number = ADMIN_SESSION_TTL_SECONDS,
  nowMs: number = Date.now()
): Promise<string> {
  const secret = resolveSigningSecret(options);
  if (!secret) {
    throw new Error('Cannot sign admin session: ADMIN_PASSWORD is not configured.');
  }
  const payload: AdminSessionPayload = {
    sub: 'admin',
    iat: nowMs,
    exp: nowMs + ttlSeconds * 1000,
    v: 1,
  };
  const payloadBytes = encoder.encode(JSON.stringify(payload));
  const payloadB64 = toBase64Url(payloadBytes);
  const key = await importHmacKey(secret);
  const signature = await subtle.sign('HMAC', key, encoder.encode(payloadB64));
  const sigB64 = toBase64Url(new Uint8Array(signature));
  return `${payloadB64}.${sigB64}`;
}

export async function verifyAdminSessionToken(
  token: string,
  options?: AdminAuthOptions,
  nowMs: number = Date.now()
): Promise<boolean> {
  const secret = resolveSigningSecret(options);
  if (!secret || !token) return false;

  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payloadB64, sigB64] = parts;
  const payloadBytes = fromBase64Url(payloadB64);
  const sigBytes = fromBase64Url(sigB64);
  if (!payloadBytes || !sigBytes) return false;

  try {
    const key = await importHmacKey(secret);
    const validSig = await subtle.verify(
      'HMAC',
      key,
      sigBytes,
      encoder.encode(payloadB64)
    );
    if (!validSig) return false;

    const parsed = JSON.parse(decoder.decode(payloadBytes)) as Partial<AdminSessionPayload>;
    if (parsed.sub !== 'admin' || parsed.v !== 1) return false;
    if (typeof parsed.exp !== 'number' || parsed.exp <= nowMs) return false;
    return true;
  } catch {
    return false;
  }
}

export function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!cookieHeader) return cookies;
  for (const part of cookieHeader.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const name = part.slice(0, eqIdx).trim();
    const rawVal = part.slice(eqIdx + 1).trim();
    if (!name) continue;
    try {
      cookies[name] = decodeURIComponent(rawVal);
    } catch {
      cookies[name] = rawVal;
    }
  }
  return cookies;
}

export function buildAdminSessionCookie(
  token: string,
  maxAgeSeconds: number = ADMIN_SESSION_TTL_SECONDS
): string {
  return [
    `${ADMIN_SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'Secure',
    'SameSite=Lax',
    `Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`,
  ].join('; ');
}

export function buildClearAdminSessionCookie(): string {
  return [
    `${ADMIN_SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Secure',
    'SameSite=Lax',
    'Max-Age=0',
  ].join('; ');
}

export async function isRequestAdminAuthenticated(
  req: Request,
  options?: AdminAuthOptions
): Promise<boolean> {
  const expectedPassword = resolveConfiguredAdminPassword(options);
  if (!expectedPassword) return false;

  const cookies = parseCookieHeader(req.header('cookie'));
  const sessionCookie = cookies[ADMIN_SESSION_COOKIE_NAME];
  if (sessionCookie && (await verifyAdminSessionToken(sessionCookie, options))) {
    return true;
  }

  // Optional Bearer header support for programmatic admin calls using ADMIN_PASSWORD
  const authHeader = req.header('authorization') || '';
  if (authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice('Bearer '.length).trim();
    if (bearer && (await verifyAdminPassword(bearer, expectedPassword))) {
      return true;
    }
  }

  return false;
}

/**
 * Reusable Express middleware protecting `/api/admin/*` endpoints.
 */
export function requireAdmin(options?: AdminAuthOptions): RequestHandler {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authenticated = await isRequestAdminAuthenticated(req, options);
      if (!authenticated) {
        res.status(401).json({
          ok: false,
          code: 'ADMIN_UNAUTHORIZED',
          error: 'Admin authentication required.',
        });
        return;
      }
      next();
    } catch {
      res.status(401).json({
        ok: false,
        code: 'ADMIN_UNAUTHORIZED',
        error: 'Invalid admin session.',
      });
    }
  };
}
