import dns from 'node:dns';
import net from 'node:net';

const DEFAULT_TIMEOUT_MS = 4000;
const DEFAULT_MAX_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_REDIRECT_HOPS = 3;
const REDIRECT_STATUS_CODES = new Set([301, 302, 303, 307, 308]);

export interface DnsLookupRecord {
  address: string;
  family: number;
}

export type DnsLookupFn = (
  hostname: string
) => Promise<DnsLookupRecord[]>;

export interface AssertSafeExternalUrlOptions {
  lookup?: DnsLookupFn;
}

export interface SafeExternalUrlResult {
  url: URL;
  resolvedIps: string[];
}

export interface SafeFetchBufferOptions {
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
  expectImage?: boolean;
  headers?: Record<string, string>;
  lookup?: DnsLookupFn;
  fetchImpl?: typeof fetch;
}

export interface SafeFetchBufferResult {
  buffer: Buffer;
  contentType: string;
  finalUrl: string;
}

export interface SafeFetchTextResult {
  text: string;
  contentType: string;
  finalUrl: string;
}

export class SsrfGuardError extends Error {
  readonly code: string;

  constructor(message: string, code = 'SSRF_BLOCKED') {
    super(message);
    this.name = 'SsrfGuardError';
    this.code = code;
  }
}

async function defaultDnsLookup(hostname: string): Promise<DnsLookupRecord[]> {
  const records = await dns.promises.lookup(hostname, {
    all: true,
    verbatim: true,
  });
  return records.map((r) => ({ address: r.address, family: r.family }));
}

export function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.');
  if (parts.length !== 4) return true;
  const nums = parts.map((p) => Number(p));
  if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;

  const [a, b] = nums;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a >= 224) return true; // 224.0.0.0/4 multicast & 240.0.0.0/4 reserved
  return false;
}

function parseIpv6ToHextets(rawIp: string): number[] | null {
  const trimmed = rawIp.trim().toLowerCase();
  if (!trimmed || trimmed.includes('%')) return null;

  const doubleColonParts = trimmed.split('::');
  if (doubleColonParts.length > 2) return null;

  const parseSide = (side: string, allowIpv4Tail: boolean): number[] | null => {
    if (!side) return [];
    const tokens = side.split(':');
    const out: number[] = [];
    for (let i = 0; i < tokens.length; i += 1) {
      const token = tokens[i];
      if (!token) return null;
      if (allowIpv4Tail && i === tokens.length - 1 && token.includes('.')) {
        if (!net.isIPv4(token)) return null;
        const octets = token.split('.').map((p) => Number(p));
        if (octets.length !== 4 || octets.some((o) => !Number.isInteger(o) || o < 0 || o > 255)) {
          return null;
        }
        out.push(((octets[0] << 8) | octets[1]) >>> 0);
        out.push(((octets[2] << 8) | octets[3]) >>> 0);
      } else {
        if (!/^[0-9a-f]{1,4}$/.test(token)) return null;
        out.push(Number.parseInt(token, 16));
      }
    }
    return out;
  };

  if (doubleColonParts.length === 1) {
    const full = parseSide(doubleColonParts[0], true);
    return full && full.length === 8 ? full : null;
  }

  const left = parseSide(doubleColonParts[0], false);
  const right = parseSide(doubleColonParts[1], true);
  if (!left || !right) return null;

  const missing = 8 - (left.length + right.length);
  if (missing < 1) return null;

  return [...left, ...new Array<number>(missing).fill(0), ...right];
}

function hextetsToIpv4(hi: number, lo: number): string {
  return `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
}

export function isPrivateOrReservedIpv6(rawIp: string): boolean {
  const h = parseIpv6ToHextets(rawIp);
  if (!h) return true; // Fail closed on unparseable IPv6 or zone-scoped addresses

  // Unspecified ::
  if (h.every((part) => part === 0)) return true;

  // Loopback ::1
  if (
    h[0] === 0 &&
    h[1] === 0 &&
    h[2] === 0 &&
    h[3] === 0 &&
    h[4] === 0 &&
    h[5] === 0 &&
    h[6] === 0 &&
    h[7] === 1
  ) {
    return true;
  }

  // Unique local fc00::/7 (fc00..fdff)
  if ((h[0] & 0xfe00) === 0xfc00) return true;

  // Link-local fe80::/10 (fe80..febf)
  if ((h[0] & 0xffc0) === 0xfe80) return true;

  // Multicast ff00::/8
  if ((h[0] & 0xff00) === 0xff00) return true;

  // Discard-only 100::/64
  if (h[0] === 0x0100 && h[1] === 0 && h[2] === 0 && h[3] === 0) return true;

  // IPv4-mapped IPv6 ::ffff:0:0/96 -> unpack and check as IPv4
  if (
    h[0] === 0 &&
    h[1] === 0 &&
    h[2] === 0 &&
    h[3] === 0 &&
    h[4] === 0 &&
    h[5] === 0xffff
  ) {
    return isPrivateOrReservedIpv4(hextetsToIpv4(h[6], h[7]));
  }

  // IPv4-translated ::ffff:0:0:0/96 -> unpack and check as IPv4
  if (
    h[0] === 0 &&
    h[1] === 0 &&
    h[2] === 0 &&
    h[3] === 0 &&
    h[4] === 0xffff &&
    h[5] === 0
  ) {
    return isPrivateOrReservedIpv4(hextetsToIpv4(h[6], h[7]));
  }

  // Deprecated IPv4-compatible ::/96 -> unpack and check as IPv4
  if (h[0] === 0 && h[1] === 0 && h[2] === 0 && h[3] === 0 && h[4] === 0 && h[5] === 0) {
    return isPrivateOrReservedIpv4(hextetsToIpv4(h[6], h[7]));
  }

  // NAT64 well-known prefix 64:ff9b::/96 -> unpack and check as IPv4
  if (
    h[0] === 0x0064 &&
    h[1] === 0xff9b &&
    h[2] === 0 &&
    h[3] === 0 &&
    h[4] === 0 &&
    h[5] === 0
  ) {
    return isPrivateOrReservedIpv4(hextetsToIpv4(h[6], h[7]));
  }

  // 6to4 2002::/16 -> embedded IPv4 in h[1], h[2]
  if (h[0] === 0x2002) {
    return isPrivateOrReservedIpv4(hextetsToIpv4(h[1], h[2]));
  }

  return false;
}

export function isPrivateOrReservedIp(rawIp: string): boolean {
  const trimmed = (rawIp || '').trim();
  const unwrapped =
    trimmed.startsWith('[') && trimmed.endsWith(']')
      ? trimmed.slice(1, -1)
      : trimmed;
  const version = net.isIP(unwrapped);
  if (version === 4) return isPrivateOrReservedIpv4(unwrapped);
  if (version === 6) return isPrivateOrReservedIpv6(unwrapped);
  return true;
}

function hasAuthorityCredentials(rawUrl: string, parsed: URL): boolean {
  if (parsed.username || parsed.password) return true;
  const schemeIdx = rawUrl.indexOf('://');
  if (schemeIdx === -1) return false;
  const rest = rawUrl.slice(schemeIdx + 3);
  const authorityEnd = rest.search(/[/?#\\]/);
  const authority = authorityEnd === -1 ? rest : rest.slice(0, authorityEnd);
  return authority.includes('@');
}

function parseAndValidateUrlSyntax(rawUrl: string): {
  url: URL;
  host: string;
  ipVersion: 0 | 4 | 6;
} {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    throw new SsrfGuardError('Empty URL', 'EMPTY_URL');
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new SsrfGuardError('Invalid URL syntax', 'INVALID_URL');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new SsrfGuardError(`Disallowed URL protocol: ${parsed.protocol}`, 'INVALID_PROTOCOL');
  }

  if (hasAuthorityCredentials(trimmed, parsed)) {
    throw new SsrfGuardError('Credentials in URL are not allowed', 'URL_CREDENTIALS');
  }

  // Strip trailing dots and IPv6 square brackets
  const rawHost = parsed.hostname.toLowerCase().replace(/\.+$/, '');
  if (!rawHost) {
    throw new SsrfGuardError('Missing hostname', 'MISSING_HOST');
  }
  const host =
    rawHost.startsWith('[') && rawHost.endsWith(']')
      ? rawHost.slice(1, -1)
      : rawHost;
  if (!host) {
    throw new SsrfGuardError('Missing hostname', 'MISSING_HOST');
  }

  if (
    host === 'localhost' ||
    host === 'ip6-localhost' ||
    host === 'ip6-loopback' ||
    host === 'metadata.goog' ||
    host === 'metadata.google.internal' ||
    host.endsWith('.localhost') ||
    host.endsWith('.localhost.localdomain') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    throw new SsrfGuardError(`Disallowed local/internal hostname: ${host}`, 'LOCAL_HOST');
  }

  const ipVersion = net.isIP(host) as 0 | 4 | 6;
  if (ipVersion === 4) {
    if (isPrivateOrReservedIpv4(host)) {
      throw new SsrfGuardError(`Disallowed private/reserved IPv4 address: ${host}`, 'PRIVATE_IP');
    }
    return { url: parsed, host, ipVersion };
  }
  if (ipVersion === 6) {
    if (isPrivateOrReservedIpv6(host)) {
      throw new SsrfGuardError(`Disallowed private/reserved IPv6 address: ${host}`, 'PRIVATE_IP');
    }
    return { url: parsed, host, ipVersion };
  }

  // Reject single-label hostnames (e.g., intranet service names) and non-standard numeric hosts
  if (!host.includes('.')) {
    throw new SsrfGuardError(`Single-label hostname not allowed: ${host}`, 'SINGLE_LABEL_HOST');
  }
  if (/^\d+$/.test(host)) {
    throw new SsrfGuardError(`Numeric hostname not allowed: ${host}`, 'NUMERIC_HOST');
  }

  return { url: parsed, host, ipVersion: 0 };
}

export function isSafeExternalUrl(rawUrl: string): boolean {
  try {
    parseAndValidateUrlSyntax(rawUrl);
    return true;
  } catch {
    return false;
  }
}

/**
 * Async DNS-verifying SSRF guard.
 * Validates URL protocol, credentials, hostname, raw IPs, and EVERY resolved
 * IPv4/IPv6 DNS record against strict private/reserved CIDR ranges.
 */
export async function assertSafeExternalUrl(
  rawUrl: string,
  opts?: AssertSafeExternalUrlOptions
): Promise<SafeExternalUrlResult> {
  const { url, host, ipVersion } = parseAndValidateUrlSyntax(rawUrl);

  if (ipVersion === 4 || ipVersion === 6) {
    return { url, resolvedIps: [host] };
  }

  const lookupFn = opts?.lookup ?? defaultDnsLookup;
  let records: DnsLookupRecord[];
  try {
    records = await lookupFn(host);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'lookup error';
    throw new SsrfGuardError(`DNS lookup failed for ${host}: ${msg}`, 'DNS_LOOKUP_FAILED');
  }

  if (!Array.isArray(records) || records.length === 0) {
    throw new SsrfGuardError(`DNS lookup returned no addresses for ${host}`, 'DNS_NO_RECORDS');
  }

  const resolvedIps: string[] = [];
  const seen = new Set<string>();

  for (const rec of records) {
    const addr = (rec?.address || '').trim();
    if (!addr || isPrivateOrReservedIp(addr)) {
      throw new SsrfGuardError(
        `DNS resolved to disallowed private/reserved IP (${addr || 'empty'}) for ${host}`,
        'DNS_PRIVATE_IP'
      );
    }
    if (!seen.has(addr)) {
      seen.add(addr);
      resolvedIps.push(addr);
    }
  }

  return { url, resolvedIps };
}

function createHopSignal(
  remainingMs: number,
  oversizeController: AbortController
): AbortSignal {
  const timeoutSignal = AbortSignal.timeout(Math.max(1, remainingMs));
  if (typeof AbortSignal.any === 'function') {
    return AbortSignal.any([timeoutSignal, oversizeController.signal]);
  }
  timeoutSignal.addEventListener(
    'abort',
    () => {
      if (!oversizeController.signal.aborted) {
        oversizeController.abort(timeoutSignal.reason);
      }
    },
    { once: true }
  );
  return oversizeController.signal;
}

export async function safeFetchBuffer(
  rawUrl: string,
  opts: SafeFetchBufferOptions = {}
): Promise<SafeFetchBufferResult | null> {
  const timeoutMs = Math.max(100, opts.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  const maxBytes = Math.max(1, opts.maxBytes ?? DEFAULT_MAX_BYTES);
  const maxRedirects = Math.min(
    MAX_REDIRECT_HOPS,
    Math.max(0, opts.maxRedirects ?? MAX_REDIRECT_HOPS)
  );
  const expectImage = opts.expectImage ?? false;
  const fetchFn = opts.fetchImpl ?? fetch;

  let currentUrl = (rawUrl || '').trim();
  if (!currentUrl) return null;

  const deadline = Date.now() + timeoutMs;
  const oversizeController = new AbortController();

  try {
    let res: Response | null = null;

    for (let hop = 0; hop <= maxRedirects; hop += 1) {
      // Re-run full URL + DNS SSRF validation BEFORE every network hop
      const { url: validatedUrl } = await assertSafeExternalUrl(currentUrl, {
        lookup: opts.lookup,
      });
      currentUrl = validatedUrl.toString();

      const remainingMs = deadline - Date.now();
      if (remainingMs <= 0) return null;

      const signal = createHopSignal(remainingMs, oversizeController);

      res = await fetchFn(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal,
        headers: {
          Accept: expectImage
            ? 'image/jpeg,image/png,image/webp,image/*;q=0.8'
            : '*/*',
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          ...(opts.headers || {}),
        },
      });

      if (REDIRECT_STATUS_CODES.has(res.status)) {
        const location = res.headers.get('location');
        try {
          await res.body?.cancel();
        } catch {
          // Ignore cancel error
        }
        if (!location || hop === maxRedirects) {
          return null;
        }
        let nextUrl: string;
        try {
          nextUrl = new URL(location, currentUrl).toString();
        } catch {
          return null;
        }
        currentUrl = nextUrl;
        continue;
      }

      break;
    }

    if (!res || !res.ok) return null;

    const rawContentType = res.headers.get('content-type') || '';
    const contentType = rawContentType.toLowerCase().split(';')[0].trim();

    if (expectImage && !contentType.startsWith('image/')) {
      try {
        await res.body?.cancel();
      } catch {
        // Ignore cancel error
      }
      return null;
    }

    const declaredLength = Number(res.headers.get('content-length') || '');
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      try {
        await res.body?.cancel();
      } catch {
        // Ignore cancel error
      }
      oversizeController.abort();
      return null;
    }

    if (!res.body) {
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length > maxBytes) return null;
      return { buffer: buf, contentType, finalUrl: currentUrl };
    }

    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;

    while (true) {
      if (Date.now() > deadline) {
        try {
          await reader.cancel();
        } catch {
          // Ignore cancel error
        }
        oversizeController.abort();
        return null;
      }

      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;

      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        try {
          await reader.cancel();
        } catch {
          // Ignore cancel error
        }
        oversizeController.abort();
        return null;
      }
      chunks.push(value);
    }

    return {
      buffer: Buffer.concat(chunks, totalBytes),
      contentType,
      finalUrl: currentUrl,
    };
  } catch {
    return null;
  }
}

export async function safeFetchText(
  rawUrl: string,
  opts: SafeFetchBufferOptions = {}
): Promise<SafeFetchTextResult | null> {
  const fetched = await safeFetchBuffer(rawUrl, {
    ...opts,
    expectImage: false,
  });
  if (!fetched) return null;

  return {
    text: fetched.buffer.toString('utf8'),
    contentType: fetched.contentType,
    finalUrl: fetched.finalUrl,
  };
}

