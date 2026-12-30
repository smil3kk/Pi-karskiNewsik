import crypto from 'node:crypto';
import net from 'node:net';

export const ADMIN_SESSION_COOKIE = 'vg_admin_session';
export const ADMIN_RATE_LIMIT_COOKIE = 'vg_adm_rl';
export const ADMIN_SESSION_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

export const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
export const RATE_LIMIT_MAX_ATTEMPTS = 5;
export const RATE_LIMIT_MAX_LOCKOUT_MS = 120 * 60 * 1000; // 2 hours cap
export const RATE_LIMIT_MAP_MAX_KEYS = 1000;

const RATE_LIMIT_COOKIE_DOMAIN = 'vg_adm_rl:v1:';
const REDIS_TIMEOUT_MS = 1500;

export interface RateLimitState {
  count: number;
  lockedUntilMs: number;
  windowResetMs: number;
}

export interface RateLimitCheckResult {
  allowed: boolean;
  retryAfterSec?: number;
  attempts: number;
  lockedUntilMs: number;
  setCookie?: string;
}

export interface RateLimitRecordResult {
  count: number;
  lockedUntilMs: number;
  retryAfterSec?: number;
  setCookie: string | null;
}

export interface RateLimitOptions {
  nowMs?: number;
  fetchImpl?: typeof fetch;
}

const failedAttemptsByIp = new Map<string, RateLimitState>();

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

function readAllHeaderValues(
  headers: Record<string, string | string[] | undefined>,
  name: string
): string[] {
  const lower = name.toLowerCase();
  const out: string[] = [];
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower) {
      if (Array.isArray(v)) {
        for (const item of v) {
          if (typeof item === 'string' && item.trim()) out.push(item.trim());
        }
      } else if (typeof v === 'string' && v.trim()) {
        out.push(v.trim());
      }
    }
  }
  return out;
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
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false;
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

/**
 * Normalizes and validates a candidate IPv4/IPv6 string (stripping quotes,
 * optional port suffixes, brackets, and IPv4-mapped ::ffff: prefixes).
 */
function normalizeIp(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  let candidate = raw.trim().replace(/^["']|["']$/g, '').trim();
  if (!candidate) return null;

  // Handle [ipv6]:port or [ipv6]
  if (candidate.startsWith('[')) {
    const closing = candidate.indexOf(']');
    if (closing === -1) return null;
    candidate = candidate.slice(1, closing).trim();
  } else if (candidate.includes('.') && candidate.includes(':')) {
    // Strip IPv4:port unless it's an IPv4-mapped IPv6 address (contains multiple colons)
    const firstColon = candidate.indexOf(':');
    const lastColon = candidate.lastIndexOf(':');
    if (firstColon === lastColon) {
      candidate = candidate.slice(0, firstColon).trim();
    }
  }

  // Strip IPv6 zone identifier if present
  const zoneIdx = candidate.indexOf('%');
  if (zoneIdx !== -1) {
    candidate = candidate.slice(0, zoneIdx);
  }

  // Unwrap IPv4-mapped IPv6 ::ffff:a.b.c.d -> a.b.c.d
  const lower = candidate.toLowerCase();
  if (lower.startsWith('::ffff:')) {
    const mapped = lower.slice('::ffff:'.length);
    if (net.isIPv4(mapped)) {
      return mapped;
    }
  }

  const version = net.isIP(candidate);
  if (version === 4 || version === 6) {
    return lower;
  }
  return null;
}

/**
 * Extracts the rightmost valid IP from a header list (e.g. X-Forwarded-For).
 * Clients can spoof leftmost entries in X-Forwarded-For, while reverse proxies
 * append the true peer IP at the rightmost position.
 */
function extractRightmostValidIp(headerValues: string[]): string | null {
  const validIps: string[] = [];
  for (const val of headerValues) {
    for (const part of val.split(',')) {
      const normalized = normalizeIp(part);
      if (normalized) validIps.push(normalized);
    }
  }
  return validIps.length > 0 ? validIps[validIps.length - 1] : null;
}

/**
 * Extracts client IP with Vercel-hardened precedence:
 * 1. `x-vercel-forwarded-for` (authoritative edge header on Vercel)
 * 2. `x-real-ip` (edge-set single client IP on Vercel / nginx)
 * 3. `x-forwarded-for` (rightmost valid IP to resist left-side header spoofing)
 * 4. `req.socket.remoteAddress`
 */
export function getClientIp(req: AdminAuthRequest): string {
  const vercelForwarded = extractRightmostValidIp(
    readAllHeaderValues(req.headers, 'x-vercel-forwarded-for')
  );
  if (vercelForwarded) return vercelForwarded;

  const realIp = extractRightmostValidIp(readAllHeaderValues(req.headers, 'x-real-ip'));
  if (realIp) return realIp;

  const forwarded = extractRightmostValidIp(
    readAllHeaderValues(req.headers, 'x-forwarded-for')
  );
  if (forwarded) return forwarded;

  const remote = normalizeIp(req.socket?.remoteAddress);
  return remote || 'unknown';
}

/**
 * Progressive exponential backoff:
 * - Attempts 1..4: no lockout (0 ms)
 * - Attempt 5: 15 min
 * - Attempt 6: 30 min
 * - Attempt 7: 60 min
 * - Attempt 8+: 120 min (cap)
 */
export function computeLockoutDurationMs(failCount: number): number {
  if (!Number.isFinite(failCount) || failCount < RATE_LIMIT_MAX_ATTEMPTS) return 0;
  const exponent = Math.min(Math.floor(failCount - RATE_LIMIT_MAX_ATTEMPTS), 3);
  return Math.min(RATE_LIMIT_MAX_LOCKOUT_MS, RATE_LIMIT_WINDOW_MS * 2 ** exponent);
}

function isStateActive(state: RateLimitState | null | undefined, nowMs: number): state is RateLimitState {
  if (!state) return false;
  return state.windowResetMs > nowMs || state.lockedUntilMs > nowMs;
}

function mergeRateLimitStates(
  states: Array<RateLimitState | null | undefined>,
  nowMs: number
): RateLimitState | null {
  let merged: RateLimitState | null = null;
  for (const s of states) {
    if (!isStateActive(s, nowMs)) continue;
    if (!merged) {
      merged = { ...s };
    } else {
      merged = {
        count: Math.max(merged.count, s.count),
        lockedUntilMs: Math.max(merged.lockedUntilMs, s.lockedUntilMs),
        windowResetMs: Math.max(merged.windowResetMs, s.windowResetMs),
      };
    }
  }
  return merged;
}

export function createRateLimitCookieToken(state: RateLimitState): string | null {
  const secret = getSessionSecret();
  if (!secret) return null;

  const payload = {
    v: 1,
    c: Math.max(0, Math.floor(state.count)),
    u: Math.max(0, Math.floor(state.lockedUntilMs)),
    w: Math.max(0, Math.floor(state.windowResetMs)),
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', secret)
    .update(`${RATE_LIMIT_COOKIE_DOMAIN}${encodedPayload}`)
    .digest('base64url');

  return `${encodedPayload}.${signature}`;
}

export function verifyRateLimitCookieToken(
  token: string,
  nowMs = Date.now()
): RateLimitState | null {
  const secret = getSessionSecret();
  if (!secret || !token) return null;

  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0 || dotIdx !== token.lastIndexOf('.')) return null;

  const encodedPayload = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
  if (!encodedPayload || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(`${RATE_LIMIT_COOKIE_DOMAIN}${encodedPayload}`)
    .digest('base64url');

  if (!timingSafeStringEqual(providedSig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as { v?: unknown; c?: unknown; u?: unknown; w?: unknown };

    if (parsed.v !== 1) return null;
    if (
      typeof parsed.c !== 'number' ||
      !Number.isInteger(parsed.c) ||
      parsed.c < 0 ||
      typeof parsed.u !== 'number' ||
      !Number.isFinite(parsed.u) ||
      parsed.u < 0 ||
      typeof parsed.w !== 'number' ||
      !Number.isFinite(parsed.w) ||
      parsed.w < 0
    ) {
      return null;
    }

    const state: RateLimitState = {
      count: parsed.c,
      lockedUntilMs: parsed.u,
      windowResetMs: parsed.w,
    };
    return isStateActive(state, nowMs) ? state : null;
  } catch {
    return null;
  }
}

export function buildRateLimitCookie(
  state: RateLimitState,
  nowMs = Date.now()
): string | null {
  const token = createRateLimitCookieToken(state);
  if (!token) return null;
  const maxExpiryMs = Math.max(state.windowResetMs, state.lockedUntilMs);
  const maxAgeSec = Math.max(60, Math.ceil((maxExpiryMs - nowMs) / 1000));
  return `${ADMIN_RATE_LIMIT_COOKIE}=${encodeURIComponent(
    token
  )}; Max-Age=${maxAgeSec}; HttpOnly; Secure; SameSite=Lax; Path=/`;
}

export function buildClearRateLimitCookie(): string {
  return `${ADMIN_RATE_LIMIT_COOKIE}=; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; Secure; SameSite=Lax; Path=/`;
}

function readCookieRateLimitState(req: AdminAuthRequest, nowMs: number): RateLimitState | null {
  const cookieHeader = readHeader(req.headers, 'cookie');
  if (!cookieHeader) return null;
  const cookies = parseCookies(cookieHeader);
  const rawToken = (cookies[ADMIN_RATE_LIMIT_COOKIE] || '').trim();
  if (!rawToken) return null;
  return verifyRateLimitCookieToken(rawToken, nowMs);
}

function pruneAndBoundRateLimitMap(nowMs: number): void {
  for (const [ip, entry] of failedAttemptsByIp.entries()) {
    if (!isStateActive(entry, nowMs)) {
      failedAttemptsByIp.delete(ip);
    }
  }
  while (failedAttemptsByIp.size >= RATE_LIMIT_MAP_MAX_KEYS) {
    const oldestKey = failedAttemptsByIp.keys().next().value;
    if (oldestKey === undefined) break;
    failedAttemptsByIp.delete(oldestKey);
  }
}

function readMemoryRateLimitState(ip: string, nowMs: number): RateLimitState | null {
  const entry = failedAttemptsByIp.get(ip);
  if (!entry) return null;
  if (!isStateActive(entry, nowMs)) {
    failedAttemptsByIp.delete(ip);
    return null;
  }
  return entry;
}

function writeMemoryRateLimitState(ip: string, state: RateLimitState, nowMs: number): void {
  if (failedAttemptsByIp.has(ip)) {
    failedAttemptsByIp.delete(ip);
  } else if (failedAttemptsByIp.size >= RATE_LIMIT_MAP_MAX_KEYS) {
    pruneAndBoundRateLimitMap(nowMs);
  }
  failedAttemptsByIp.set(ip, state);
}

export function getRateLimitMemorySize(): number {
  return failedAttemptsByIp.size;
}

export function clearRateLimitMemoryStore(): void {
  failedAttemptsByIp.clear();
}

interface RedisRestConfig {
  url: string;
  token: string;
}

function getRedisRestConfig(): RedisRestConfig | null {
  const upstashUrl = (process.env.UPSTASH_REDIS_REST_URL || '').trim();
  const upstashToken = (process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();
  if (upstashUrl && upstashToken) {
    return { url: upstashUrl.replace(/\/+$/, ''), token: upstashToken };
  }

  const kvUrl = (process.env.KV_REST_API_URL || '').trim();
  const kvToken = (process.env.KV_REST_API_TOKEN || '').trim();
  if (kvUrl && kvToken) {
    return { url: kvUrl.replace(/\/+$/, ''), token: kvToken };
  }

  return null;
}

function buildRedisRateLimitKey(ip: string): string {
  const hash = crypto.createHash('sha256').update(ip, 'utf8').digest('hex').slice(0, 24);
  return `vg:adm:rl:${hash}`;
}

async function runRedisRestCommand(
  cfg: RedisRestConfig,
  command: Array<string | number>,
  fetchImpl: typeof fetch = fetch
): Promise<unknown> {
  try {
    const res = await fetchImpl(cfg.url, {
      method: 'POST',
      signal: AbortSignal.timeout(REDIS_TIMEOUT_MS),
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(command),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { result?: unknown };
    return json?.result ?? null;
  } catch {
    return null;
  }
}

async function readRedisRateLimitState(
  ip: string,
  nowMs: number,
  fetchImpl?: typeof fetch
): Promise<RateLimitState | null> {
  const cfg = getRedisRestConfig();
  if (!cfg) return null;

  const raw = await runRedisRestCommand(cfg, ['GET', buildRedisRateLimitKey(ip)], fetchImpl);
  if (typeof raw !== 'string' || !raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<RateLimitState>;
    if (
      typeof parsed.count === 'number' &&
      typeof parsed.lockedUntilMs === 'number' &&
      typeof parsed.windowResetMs === 'number'
    ) {
      const state: RateLimitState = {
        count: parsed.count,
        lockedUntilMs: parsed.lockedUntilMs,
        windowResetMs: parsed.windowResetMs,
      };
      return isStateActive(state, nowMs) ? state : null;
    }
  } catch {
    // Ignore corrupt Redis payload
  }
  return null;
}

async function writeRedisRateLimitState(
  ip: string,
  state: RateLimitState,
  nowMs: number,
  fetchImpl?: typeof fetch
): Promise<void> {
  const cfg = getRedisRestConfig();
  if (!cfg) return;

  const ttlMs = Math.max(
    60_000,
    Math.ceil(Math.max(state.windowResetMs, state.lockedUntilMs) - nowMs)
  );
  await runRedisRestCommand(
    cfg,
    ['SET', buildRedisRateLimitKey(ip), JSON.stringify(state), 'PX', ttlMs],
    fetchImpl
  );
}

async function deleteRedisRateLimitState(
  ip: string,
  fetchImpl?: typeof fetch
): Promise<void> {
  const cfg = getRedisRestConfig();
  if (!cfg) return;
  await runRedisRestCommand(cfg, ['DEL', buildRedisRateLimitKey(ip)], fetchImpl);
}

export async function checkLoginRateLimit(
  req: AdminAuthRequest,
  opts?: RateLimitOptions
): Promise<RateLimitCheckResult> {
  const nowMs = opts?.nowMs ?? Date.now();
  const ip = getClientIp(req);

  const memoryState = readMemoryRateLimitState(ip, nowMs);
  const cookieState = readCookieRateLimitState(req, nowMs);
  const redisState = await readRedisRateLimitState(ip, nowMs, opts?.fetchImpl);

  const merged = mergeRateLimitStates([memoryState, cookieState, redisState], nowMs);
  if (!merged) {
    return { allowed: true, attempts: 0, lockedUntilMs: 0 };
  }

  // Sync strictest multi-instance state into local bounded memory map
  writeMemoryRateLimitState(ip, merged, nowMs);

  if (merged.lockedUntilMs > nowMs) {
    const retryAfterSec = Math.max(1, Math.ceil((merged.lockedUntilMs - nowMs) / 1000));
    return {
      allowed: false,
      retryAfterSec,
      attempts: merged.count,
      lockedUntilMs: merged.lockedUntilMs,
      setCookie: buildRateLimitCookie(merged, nowMs) || undefined,
    };
  }

  return {
    allowed: true,
    attempts: merged.count,
    lockedUntilMs: 0,
  };
}

export async function recordFailedLoginAttempt(
  req: AdminAuthRequest,
  opts?: RateLimitOptions
): Promise<RateLimitRecordResult> {
  const nowMs = opts?.nowMs ?? Date.now();
  const ip = getClientIp(req);

  const memoryState = readMemoryRateLimitState(ip, nowMs);
  const cookieState = readCookieRateLimitState(req, nowMs);
  const redisState = await readRedisRateLimitState(ip, nowMs, opts?.fetchImpl);
  const existing = mergeRateLimitStates([memoryState, cookieState, redisState], nowMs);

  const nextCount = (existing?.count ?? 0) + 1;
  const lockoutMs = computeLockoutDurationMs(nextCount);
  const lockedUntilMs = lockoutMs > 0 ? nowMs + lockoutMs : 0;
  const windowResetMs = Math.max(
    nowMs + RATE_LIMIT_WINDOW_MS,
    lockedUntilMs > 0 ? lockedUntilMs + RATE_LIMIT_WINDOW_MS : 0
  );

  const nextState: RateLimitState = {
    count: nextCount,
    lockedUntilMs,
    windowResetMs,
  };

  writeMemoryRateLimitState(ip, nextState, nowMs);
  await writeRedisRateLimitState(ip, nextState, nowMs, opts?.fetchImpl);

  const setCookie = buildRateLimitCookie(nextState, nowMs);
  const retryAfterSec =
    lockedUntilMs > nowMs ? Math.max(1, Math.ceil((lockedUntilMs - nowMs) / 1000)) : undefined;

  return {
    count: nextCount,
    lockedUntilMs,
    retryAfterSec,
    setCookie,
  };
}

export async function clearFailedLoginAttempts(
  req: AdminAuthRequest,
  opts?: RateLimitOptions
): Promise<{ clearCookie: string }> {
  const ip = getClientIp(req);
  failedAttemptsByIp.delete(ip);
  await deleteRedisRateLimitState(ip, opts?.fetchImpl);
  return { clearCookie: buildClearRateLimitCookie() };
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

