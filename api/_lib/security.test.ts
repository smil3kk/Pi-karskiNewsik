import assert from 'node:assert/strict';
import test from 'node:test';

import adminAuthHandler from '../admin-auth.js';
import {
  ADMIN_RATE_LIMIT_COOKIE,
  ADMIN_SESSION_COOKIE,
  buildAdminSessionCookie,
  buildRateLimitCookie,
  checkLoginRateLimit,
  clearFailedLoginAttempts,
  clearRateLimitMemoryStore,
  computeLockoutDurationMs,
  createAdminSessionToken,
  createRateLimitCookieToken,
  getClientIp,
  getRateLimitMemorySize,
  RATE_LIMIT_MAP_MAX_KEYS,
  RATE_LIMIT_WINDOW_MS,
  recordFailedLoginAttempt,
  timingSafeStringEqual,
  verifyAdminPassword,
  verifyAdminSessionToken,
  verifyRateLimitCookieToken,
  type AdminAuthRequest,
} from './adminAuth.js';
import {
  assertSafeExternalUrl,
  isSafeExternalUrl,
  safeFetchBuffer,
  safeFetchText,
  SsrfGuardError,
  type DnsLookupFn,
} from './ssrfGuard.js';

function createPublicLookup(
  map: Record<string, Array<{ address: string; family: number }>>
): DnsLookupFn {
  return async (hostname: string) => {
    const key = hostname.toLowerCase();
    if (map[key]) return map[key];
    return [{ address: '93.184.216.34', family: 4 }];
  };
}

function extractCookiePair(setCookieHeader: string): string {
  return setCookieHeader.split(';')[0] || '';
}

test('ssrfGuard blocks private IPv4/IPv6, IPv4-mapped IPv6, non-HTTP protocols, credentials, and localhost', async () => {
  const blockedUrls = [
    'http://127.0.0.1/',
    'http://127.0.0.1:8080/admin',
    'http://10.0.0.5/internal',
    'http://169.254.169.254/latest/meta-data/',
    'http://192.168.1.1/router',
    'http://172.16.0.1/private',
    'http://100.64.0.1/cgnat',
    'http://0.0.0.0/',
    'http://224.0.0.1/',
    'http://240.0.0.1/',
    'http://[::1]/',
    'http://[::]/',
    'http://[fc00::1]/',
    'http://[fd12:3456::1]/',
    'http://[fe80::1]/',
    'http://[ff02::1]/',
    'http://[::ffff:127.0.0.1]/',
    'http://[::ffff:10.0.0.5]/',
    'http://[::ffff:169.254.169.254]/',
    'http://[0:0:0:0:0:ffff:7f00:1]/',
    'file:///etc/passwd',
    'gopher://127.0.0.1:6379/_INFO',
    'ftp://example.com/file.txt',
    'http://user:pass@example.com/secret',
    'https://admin@example.com/',
    'https://@example.com/',
    'http://localhost/admin',
    'http://sub.localhost/api',
    'http://metadata.google.internal/computeMetadata/v1/',
    'http://intranet.local/',
  ];

  const lookup = createPublicLookup({});

  for (const url of blockedUrls) {
    assert.equal(isSafeExternalUrl(url), false, `isSafeExternalUrl should block ${url}`);
    await assert.rejects(
      () => assertSafeExternalUrl(url, { lookup }),
      (err: unknown) => err instanceof SsrfGuardError,
      `assertSafeExternalUrl should reject ${url}`
    );
  }
});

test('ssrfGuard blocks DNS rebinding to private IPv4/IPv6 and accepts public HTTPS URLs', async () => {
  const rebindingLookup = createPublicLookup({
    'rebind-loopback.example': [{ address: '127.0.0.1', family: 4 }],
    'rebind-rfc1918.example': [{ address: '10.0.0.5', family: 4 }],
    'rebind-metadata.example': [{ address: '169.254.169.254', family: 4 }],
    'rebind-v6-loopback.example': [{ address: '::1', family: 6 }],
    'rebind-v6-mapped.example': [{ address: '::ffff:127.0.0.1', family: 6 }],
    'rebind-mixed.example': [
      { address: '93.184.216.34', family: 4 },
      { address: '::ffff:192.168.1.1', family: 6 },
    ],
    'feeds.bbci.co.uk': [
      { address: '151.101.0.81', family: 4 },
      { address: '2a04:4e42::81', family: 6 },
    ],
  });

  for (const host of [
    'rebind-loopback.example',
    'rebind-rfc1918.example',
    'rebind-metadata.example',
    'rebind-v6-loopback.example',
    'rebind-v6-mapped.example',
    'rebind-mixed.example',
  ]) {
    await assert.rejects(
      () => assertSafeExternalUrl(`https://${host}/feed.xml`, { lookup: rebindingLookup }),
      (err: unknown) => err instanceof SsrfGuardError && err.code === 'DNS_PRIVATE_IP',
      `DNS private IP must be rejected for ${host}`
    );
  }

  const ok = await assertSafeExternalUrl('https://feeds.bbci.co.uk/sport/football/rss.xml', {
    lookup: rebindingLookup,
  });
  assert.equal(ok.url.hostname, 'feeds.bbci.co.uk');
  assert.deepEqual(ok.resolvedIps, ['151.101.0.81', '2a04:4e42::81']);

  const okPublicIp = await assertSafeExternalUrl('https://93.184.216.34/image.jpg', {
    lookup: rebindingLookup,
  });
  assert.deepEqual(okPublicIp.resolvedIps, ['93.184.216.34']);
});

test('ssrfGuard safeFetchBuffer / safeFetchText blocks malicious redirects, enforces max 3 hops, and aborts oversized streams', async () => {
  const fetchedUrls: string[] = [];
  const lookup = createPublicLookup({
    'public.example': [{ address: '93.184.216.34', family: 4 }],
    'hop1.example': [{ address: '93.184.216.35', family: 4 }],
    'hop2.example': [{ address: '93.184.216.36', family: 4 }],
    'hop3.example': [{ address: '93.184.216.37', family: 4 }],
    'hop4.example': [{ address: '93.184.216.38', family: 4 }],
    'evil-rebind.example': [{ address: '::ffff:127.0.0.1', family: 6 }],
  });

  // 1. Malicious 302 redirect to localhost must be blocked BEFORE calling fetch on localhost
  const redirectToLocalhostFetch: typeof fetch = async (input, init) => {
    const url = String(input);
    fetchedUrls.push(url);
    assert.equal(init?.redirect, 'manual', 'safeFetchBuffer must always enforce redirect: manual');
    if (url.startsWith('https://public.example/')) {
      return new Response(null, {
        status: 302,
        headers: { location: 'http://127.0.0.1:8080/internal-secret' },
      });
    }
    throw new Error(`Unexpected fetch to blocked URL: ${url}`);
  };

  const blockedRedirect = await safeFetchBuffer('https://public.example/start', {
    lookup,
    fetchImpl: redirectToLocalhostFetch,
  });
  assert.equal(blockedRedirect, null);
  assert.deepEqual(fetchedUrls, ['https://public.example/start']);

  // 2. Malicious 307 redirect to hostname whose DNS resolves to ::ffff:127.0.0.1
  fetchedUrls.length = 0;
  const redirectToRebindFetch: typeof fetch = async (input) => {
    const url = String(input);
    fetchedUrls.push(url);
    return new Response(null, {
      status: 307,
      headers: { location: 'https://evil-rebind.example/steal' },
    });
  };
  const blockedRebind = await safeFetchText('https://public.example/rss', {
    lookup,
    fetchImpl: redirectToRebindFetch,
  });
  assert.equal(blockedRebind, null);
  assert.deepEqual(fetchedUrls, ['https://public.example/rss']);

  // 3. Legitimate 3-hop public redirect succeeds; 4-hop chain is rejected
  const multiHopFetch: typeof fetch = async (input, init) => {
    assert.equal(init?.redirect, 'manual');
    const url = String(input);
    if (url === 'https://public.example/chain3') {
      return new Response(null, { status: 301, headers: { location: 'https://hop1.example/a' } });
    }
    if (url === 'https://hop1.example/a') {
      return new Response(null, { status: 302, headers: { location: 'https://hop2.example/b' } });
    }
    if (url === 'https://hop2.example/b') {
      return new Response(null, { status: 308, headers: { location: 'https://hop3.example/c' } });
    }
    if (url === 'https://hop3.example/c') {
      return new Response('<rss><item><title>Goal</title></item></rss>', {
        status: 200,
        headers: { 'content-type': 'application/rss+xml; charset=utf-8' },
      });
    }
    if (url === 'https://public.example/chain4') {
      return new Response(null, { status: 302, headers: { location: 'https://hop1.example/too-deep' } });
    }
    if (url === 'https://hop1.example/too-deep') {
      return new Response(null, { status: 302, headers: { location: 'https://hop2.example/too-deep' } });
    }
    if (url === 'https://hop2.example/too-deep') {
      return new Response(null, { status: 302, headers: { location: 'https://hop3.example/too-deep' } });
    }
    if (url === 'https://hop3.example/too-deep') {
      return new Response(null, { status: 302, headers: { location: 'https://hop4.example/final' } });
    }
    return new Response('ok', { status: 200 });
  };

  const okThreeHops = await safeFetchText('https://public.example/chain3', {
    lookup,
    fetchImpl: multiHopFetch,
  });
  assert.ok(okThreeHops);
  assert.equal(okThreeHops.finalUrl, 'https://hop3.example/c');
  assert.match(okThreeHops.text, /<title>Goal<\/title>/);

  const tooManyHops = await safeFetchText('https://public.example/chain4', {
    lookup,
    fetchImpl: multiHopFetch,
  });
  assert.equal(tooManyHops, null);

  // 4. Streaming maxBytes enforcement aborts oversized chunked response
  const oversizeFetch: typeof fetch = async () => {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array(64));
        controller.enqueue(new Uint8Array(64));
        controller.enqueue(new Uint8Array(64));
        controller.close();
      },
    });
    return new Response(stream, {
      status: 200,
      headers: { 'content-type': 'text/plain' },
    });
  };
  const oversized = await safeFetchBuffer('https://public.example/huge', {
    lookup,
    fetchImpl: oversizeFetch,
    maxBytes: 100,
  });
  assert.equal(oversized, null);
});

test('adminAuth timingSafeStringEqual, password check, and signed session cookie roundtrip & tamper rejection', () => {
  const prevPass = process.env.ADMIN_PASSWORD;
  const prevSecret = process.env.ADMIN_SESSION_SECRET;
  try {
    process.env.ADMIN_PASSWORD = 'super-secret-admin-pass-2026!';
    process.env.ADMIN_SESSION_SECRET = 'signing-secret-key-xyz-999';

    // Timing-safe comparison
    assert.equal(timingSafeStringEqual('abc123', 'abc123'), true);
    assert.equal(timingSafeStringEqual('abc123', 'abc124'), false);
    assert.equal(timingSafeStringEqual('short', 'much-longer-string'), false);
    assert.equal(timingSafeStringEqual('', ''), false);
    assert.equal(timingSafeStringEqual('zażółć', 'zażółć'), true);
    assert.equal(timingSafeStringEqual('zażółć', 'zazolc'), false);

    assert.deepEqual(verifyAdminPassword('super-secret-admin-pass-2026!'), {
      configured: true,
      valid: true,
    });
    assert.deepEqual(verifyAdminPassword('wrong-password'), {
      configured: true,
      valid: false,
    });

    // Session cookie roundtrip
    const nowSec = Math.floor(Date.now() / 1000);
    const token = createAdminSessionToken(nowSec);
    assert.ok(token);
    assert.equal(verifyAdminSessionToken(token), true);

    const setCookie = buildAdminSessionCookie(token);
    assert.match(setCookie, new RegExp(`^${ADMIN_SESSION_COOKIE}=`));
    assert.match(setCookie, /HttpOnly/i);
    assert.match(setCookie, /Secure/i);
    assert.match(setCookie, /SameSite=Lax/i);

    // Tampered payload rejected
    const [payloadB64, sig] = token.split('.');
    const tamperedPayload = Buffer.from(
      JSON.stringify({ role: 'admin', iat: nowSec, exp: nowSec + 9999999 }),
      'utf8'
    ).toString('base64url');
    assert.equal(verifyAdminSessionToken(`${tamperedPayload}.${sig}`), false);

    // Tampered signature rejected
    const badSig = sig.slice(0, -2) + (sig.endsWith('AA') ? 'BB' : 'AA');
    assert.equal(verifyAdminSessionToken(`${payloadB64}.${badSig}`), false);

    // Expired token rejected
    const expired = createAdminSessionToken(nowSec - 10 * 24 * 60 * 60);
    assert.ok(expired);
    assert.equal(verifyAdminSessionToken(expired), false);

    // Domain separation: rate-limit cookie token cannot be replayed as session token
    const rlToken = createRateLimitCookieToken({
      count: 1,
      lockedUntilMs: 0,
      windowResetMs: Date.now() + 60_000,
    });
    assert.ok(rlToken);
    assert.equal(verifyAdminSessionToken(rlToken), false);
  } finally {
    if (prevPass === undefined) delete process.env.ADMIN_PASSWORD;
    else process.env.ADMIN_PASSWORD = prevPass;
    if (prevSecret === undefined) delete process.env.ADMIN_SESSION_SECRET;
    else process.env.ADMIN_SESSION_SECRET = prevSecret;
  }
});

test('adminAuth getClientIp prioritizes Vercel headers and resists X-Forwarded-For spoofing', () => {
  // 1. Trusts x-vercel-forwarded-for over x-real-ip and spoofed x-forwarded-for
  assert.equal(
    getClientIp({
      headers: {
        'x-vercel-forwarded-for': '203.0.113.10',
        'x-real-ip': '198.51.100.2',
        'x-forwarded-for': '1.2.3.4, 5.6.7.8',
      },
    }),
    '203.0.113.10'
  );

  // 2. Trusts x-real-ip over x-forwarded-for
  assert.equal(
    getClientIp({
      headers: {
        'x-real-ip': '198.51.100.25',
        'x-forwarded-for': '9.9.9.9, 198.51.100.99',
      },
    }),
    '198.51.100.25'
  );

  // 3. Uses rightmost valid IP in x-forwarded-for to defeat left-side spoofing
  assert.equal(
    getClientIp({
      headers: {
        'x-forwarded-for': '1.1.1.1, 2.2.2.2, 198.51.100.77',
      },
    }),
    '198.51.100.77'
  );

  // 4. Handles array headers (duplicate X-Forwarded-For headers) safely
  assert.equal(
    getClientIp({
      headers: {
        'x-forwarded-for': ['1.1.1.1', '198.51.100.88'],
      },
    }),
    '198.51.100.88'
  );

  // 5. Normalizes IPv4:port, IPv4-mapped IPv6, and rejects garbage
  assert.equal(
    getClientIp({
      headers: {
        'x-forwarded-for': 'not-an-ip, ::ffff:203.0.113.42',
      },
    }),
    '203.0.113.42'
  );
  assert.equal(
    getClientIp({
      headers: {
        'x-real-ip': '203.0.113.55:44321',
      },
    }),
    '203.0.113.55'
  );
  assert.equal(
    getClientIp({
      headers: { 'x-forwarded-for': 'spoofed-junk' },
      socket: { remoteAddress: '2001:db8::1' },
    }),
    '2001:db8::1'
  );
});

test('adminAuth enforces signed vg_adm_rl penalty cookie across cold starts, progressive backoff, bounded 1000-key Map, and optional Redis', async () => {
  const prevPass = process.env.ADMIN_PASSWORD;
  const prevSecret = process.env.ADMIN_SESSION_SECRET;
  const prevRedisUrl = process.env.UPSTASH_REDIS_REST_URL;
  const prevRedisToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  const prevKvUrl = process.env.KV_REST_API_URL;
  const prevKvToken = process.env.KV_REST_API_TOKEN;

  try {
    process.env.ADMIN_PASSWORD = 'correct-horse-battery-staple';
    process.env.ADMIN_SESSION_SECRET = 'rate-limit-hmac-secret-2026';
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    delete process.env.KV_REST_API_URL;
    delete process.env.KV_REST_API_TOKEN;
    clearRateLimitMemoryStore();

    // Progressive exponential backoff checks
    assert.equal(computeLockoutDurationMs(4), 0);
    assert.equal(computeLockoutDurationMs(5), 15 * 60 * 1000);
    assert.equal(computeLockoutDurationMs(6), 30 * 60 * 1000);
    assert.equal(computeLockoutDurationMs(7), 60 * 60 * 1000);
    assert.equal(computeLockoutDurationMs(8), 120 * 60 * 1000);
    assert.equal(computeLockoutDurationMs(12), 120 * 60 * 1000);

    const t0 = 1_750_000_000_000;
    let cookiePair = '';

    // 5 failed attempts build up signed vg_adm_rl cookie and trigger 15-min cooldown
    for (let i = 1; i <= 5; i += 1) {
      const req: AdminAuthRequest = {
        headers: {
          'x-vercel-forwarded-for': '203.0.113.200',
          ...(cookiePair ? { cookie: cookiePair } : {}),
        },
      };
      const res = await recordFailedLoginAttempt(req, { nowMs: t0 });
      assert.equal(res.count, i);
      assert.ok(res.setCookie);
      assert.match(res.setCookie, new RegExp(`^${ADMIN_RATE_LIMIT_COOKIE}=`));
      assert.match(res.setCookie, /HttpOnly/i);
      assert.match(res.setCookie, /Secure/i);
      assert.match(res.setCookie, /SameSite=Lax/i);
      cookiePair = extractCookiePair(res.setCookie);
      if (i < 5) {
        assert.equal(res.lockedUntilMs, 0);
      } else {
        assert.equal(res.lockedUntilMs, t0 + RATE_LIMIT_WINDOW_MS);
        assert.equal(res.retryAfterSec, 900);
      }
    }

    // Simulate cold serverless instance (empty in-memory Map): signed vg_adm_rl cookie MUST still block!
    clearRateLimitMemoryStore();
    const coldReq: AdminAuthRequest = {
      headers: {
        'x-vercel-forwarded-for': '203.0.113.201', // even on a different IP/instance
        cookie: cookiePair,
      },
    };
    const coldCheck = await checkLoginRateLimit(coldReq, { nowMs: t0 + 10_000 });
    assert.equal(coldCheck.allowed, false);
    assert.equal(coldCheck.attempts, 5);
    assert.ok((coldCheck.retryAfterSec ?? 0) >= 880);

    // Tampered vg_adm_rl cookie signature is rejected
    const rawCookieVal = decodeURIComponent(cookiePair.slice(`${ADMIN_RATE_LIMIT_COOKIE}=`.length));
    const tamperedCookieVal = `${rawCookieVal.slice(0, -3)}ZZZ`;
    assert.equal(verifyRateLimitCookieToken(tamperedCookieVal, t0 + 10_000), null);

    // After 15-min cooldown expires, next failure escalates to 30-min lockout
    const sixth = await recordFailedLoginAttempt(coldReq, {
      nowMs: t0 + RATE_LIMIT_WINDOW_MS + 1000,
    });
    assert.equal(sixth.count, 6);
    assert.equal(sixth.retryAfterSec, 1800);

    // Bounded in-memory Map never exceeds RATE_LIMIT_MAP_MAX_KEYS (1000)
    clearRateLimitMemoryStore();
    for (let i = 0; i < RATE_LIMIT_MAP_MAX_KEYS + 150; i += 1) {
      const a = Math.floor(i / 256);
      const b = i % 256;
      await recordFailedLoginAttempt(
        { headers: { 'x-vercel-forwarded-for': `198.51.${a}.${b}` } },
        { nowMs: t0 + i }
      );
    }
    assert.ok(
      getRateLimitMemorySize() <= RATE_LIMIT_MAP_MAX_KEYS,
      `Map size ${getRateLimitMemorySize()} must remain <= ${RATE_LIMIT_MAP_MAX_KEYS}`
    );

    // Optional Upstash Redis REST layer enforces distributed lockout across cold instances
    clearRateLimitMemoryStore();
    const redisStore = new Map<string, string>();
    process.env.UPSTASH_REDIS_REST_URL = 'https://redis.example.upstash.io';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'mock-upstash-token';

    const mockRedisFetch: typeof fetch = async (input, init) => {
      assert.equal(String(input), 'https://redis.example.upstash.io');
      const headers = new Headers(init?.headers);
      assert.equal(headers.get('authorization'), 'Bearer mock-upstash-token');
      const cmd = JSON.parse(String(init?.body)) as [string, string, ...unknown[]];
      if (cmd[0] === 'GET') {
        return new Response(JSON.stringify({ result: redisStore.get(cmd[1]) ?? null }), {
          status: 200,
        });
      }
      if (cmd[0] === 'SET') {
        redisStore.set(cmd[1], String(cmd[2]));
        return new Response(JSON.stringify({ result: 'OK' }), { status: 200 });
      }
      if (cmd[0] === 'DEL') {
        redisStore.delete(cmd[1]);
        return new Response(JSON.stringify({ result: 1 }), { status: 200 });
      }
      return new Response(JSON.stringify({ result: null }), { status: 200 });
    };

    const distributedReq: AdminAuthRequest = {
      headers: { 'x-vercel-forwarded-for': '203.0.113.77' },
    };
    for (let i = 0; i < 5; i += 1) {
      await recordFailedLoginAttempt(distributedReq, { nowMs: t0, fetchImpl: mockRedisFetch });
    }
    // Cold instance with NO cookie and empty memory Map -> Redis STILL blocks!
    clearRateLimitMemoryStore();
    const redisCheck = await checkLoginRateLimit(distributedReq, {
      nowMs: t0 + 5000,
      fetchImpl: mockRedisFetch,
    });
    assert.equal(redisCheck.allowed, false);
    assert.equal(redisCheck.attempts, 5);

    await clearFailedLoginAttempts(distributedReq, { fetchImpl: mockRedisFetch });
    const afterClear = await checkLoginRateLimit(distributedReq, {
      nowMs: t0 + 6000,
      fetchImpl: mockRedisFetch,
    });
    assert.equal(afterClear.allowed, true);
  } finally {
    clearRateLimitMemoryStore();
    if (prevPass === undefined) delete process.env.ADMIN_PASSWORD;
    else process.env.ADMIN_PASSWORD = prevPass;
    if (prevSecret === undefined) delete process.env.ADMIN_SESSION_SECRET;
    else process.env.ADMIN_SESSION_SECRET = prevSecret;
    if (prevRedisUrl === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
    else process.env.UPSTASH_REDIS_REST_URL = prevRedisUrl;
    if (prevRedisToken === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN;
    else process.env.UPSTASH_REDIS_REST_TOKEN = prevRedisToken;
    if (prevKvUrl === undefined) delete process.env.KV_REST_API_URL;
    else process.env.KV_REST_API_URL = prevKvUrl;
    if (prevKvToken === undefined) delete process.env.KV_REST_API_TOKEN;
    else process.env.KV_REST_API_TOKEN = prevKvToken;
  }
});

test('api/admin-auth handler sets HttpOnly penalty cookie on failures, enforces 429, and clears penalty on login', async () => {
  const prevPass = process.env.ADMIN_PASSWORD;
  const prevSecret = process.env.ADMIN_SESSION_SECRET;
  const prevRedisUrl = process.env.UPSTASH_REDIS_REST_URL;
  const prevKvUrl = process.env.KV_REST_API_URL;

  try {
    process.env.ADMIN_PASSWORD = 'exact-admin-password-99';
    process.env.ADMIN_SESSION_SECRET = 'handler-test-secret-key';
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.KV_REST_API_URL;
    clearRateLimitMemoryStore();

    const invoke = async (req: {
      method: string;
      headers: Record<string, string | string[] | undefined>;
      body?: unknown;
    }) => {
      let statusCode = 200;
      let jsonBody: unknown = null;
      const headers: Record<string, string | string[]> = {};
      const res = {
        status(code: number) {
          statusCode = code;
          return res;
        },
        json(payload: unknown) {
          jsonBody = payload;
        },
        setHeader(name: string, value: string | string[]) {
          headers[name.toLowerCase()] = value;
        },
        end() {},
      };
      await adminAuthHandler(req, res);
      return { statusCode, jsonBody, headers };
    };

    // 1. Pre-lock via signed vg_adm_rl cookie -> handler returns 429 with Retry-After
    const lockedCookie = buildRateLimitCookie({
      count: 5,
      lockedUntilMs: Date.now() + 300_000,
      windowResetMs: Date.now() + 900_000,
    });
    assert.ok(lockedCookie);
    const lockedRes = await invoke({
      method: 'POST',
      headers: {
        'x-vercel-forwarded-for': '203.0.113.15',
        cookie: extractCookiePair(lockedCookie),
      },
      body: { password: 'exact-admin-password-99' },
    });
    assert.equal(lockedRes.statusCode, 429);
    assert.ok(Number(lockedRes.headers['retry-after']) > 0);

    // 2. Valid login from clean IP sets HttpOnly Secure SameSite=Lax session cookie and clears vg_adm_rl
    clearRateLimitMemoryStore();
    const okRes = await invoke({
      method: 'POST',
      headers: { 'x-vercel-forwarded-for': '203.0.113.16' },
      body: { password: 'exact-admin-password-99' },
    });
    assert.equal(okRes.statusCode, 200);
    const cookies = Array.isArray(okRes.headers['set-cookie'])
      ? okRes.headers['set-cookie']
      : [String(okRes.headers['set-cookie'] || '')];
    assert.ok(
      cookies.some(
        (c) =>
          c.startsWith(`${ADMIN_SESSION_COOKIE}=`) &&
          /HttpOnly/i.test(c) &&
          /Secure/i.test(c) &&
          /SameSite=Lax/i.test(c)
      )
    );
    assert.ok(cookies.some((c) => c.startsWith(`${ADMIN_RATE_LIMIT_COOKIE}=; Max-Age=0`)));
  } finally {
    clearRateLimitMemoryStore();
    if (prevPass === undefined) delete process.env.ADMIN_PASSWORD;
    else process.env.ADMIN_PASSWORD = prevPass;
    if (prevSecret === undefined) delete process.env.ADMIN_SESSION_SECRET;
    else process.env.ADMIN_SESSION_SECRET = prevSecret;
    if (prevRedisUrl === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
    else process.env.UPSTASH_REDIS_REST_URL = prevRedisUrl;
    if (prevKvUrl === undefined) delete process.env.KV_REST_API_URL;
    else process.env.KV_REST_API_URL = prevKvUrl;
  }
});
