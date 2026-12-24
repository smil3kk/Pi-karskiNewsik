import net from 'node:net';

const DEFAULT_TIMEOUT_MS = 4000;
const DEFAULT_MAX_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_REDIRECT_HOPS = 2;

export interface SafeFetchBufferOptions {
  timeoutMs?: number;
  maxBytes?: number;
  expectImage?: boolean;
  headers?: Record<string, string>;
}

export interface SafeFetchBufferResult {
  buffer: Buffer;
  contentType: string;
  finalUrl: string;
}

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.');
  if (parts.length !== 4) return true;
  const nums = parts.map((p) => Number(p));
  if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;

  const [a, b] = nums;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // 127.0.0.0/8
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a >= 224) return true; // multicast & reserved
  return false;
}

function isPrivateOrReservedIpv6(rawIp: string): boolean {
  const ip = rawIp.toLowerCase();
  if (ip === '::' || ip === '::1') return true;
  if (/^(?:0*:){7}0*[01]$/.test(ip)) return true;

  // Unique local fc00::/7 (fc00..fdff)
  if (ip.startsWith('fc') || ip.startsWith('fd')) return true;
  // Link-local fe80::/10 (fe80..febf)
  if (/^fe[89ab][0-9a-f]?:/i.test(ip)) return true;
  // Multicast ff00::/8
  if (ip.startsWith('ff')) return true;

  // IPv4-mapped IPv6 addresses: ::ffff:a.b.c.d or ::ffff:xxxx:yyyy
  const mappedPrefix = '::ffff:';
  if (ip.startsWith(mappedPrefix)) {
    const rest = ip.slice(mappedPrefix.length);
    if (net.isIPv4(rest)) {
      return isPrivateOrReservedIpv4(rest);
    }
    const hexMatch = rest.match(/^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
    if (hexMatch) {
      const hi = parseInt(hexMatch[1], 16);
      const lo = parseInt(hexMatch[2], 16);
      const ipv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
      return isPrivateOrReservedIpv4(ipv4);
    }
    return true;
  }

  return false;
}

export function isSafeExternalUrl(rawUrl: string): boolean {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return false;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return false;
  }

  // Strip trailing dots and IPv6 square brackets
  const rawHost = parsed.hostname.toLowerCase().replace(/\.+$/, '');
  if (!rawHost) return false;
  const host =
    rawHost.startsWith('[') && rawHost.endsWith(']')
      ? rawHost.slice(1, -1)
      : rawHost;
  if (!host) return false;

  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return false;
  }

  const ipVersion = net.isIP(host);
  if (ipVersion === 4) {
    return !isPrivateOrReservedIpv4(host);
  }
  if (ipVersion === 6) {
    return !isPrivateOrReservedIpv6(host);
  }

  // Reject single-label hostnames (e.g., intranet service names) and non-standard numeric hosts
  if (!host.includes('.')) return false;
  if (/^\d+$/.test(host)) return false;

  return true;
}

export async function safeFetchBuffer(
  rawUrl: string,
  opts: SafeFetchBufferOptions = {}
): Promise<SafeFetchBufferResult | null> {
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxBytes = opts.maxBytes ?? DEFAULT_MAX_BYTES;
  const expectImage = opts.expectImage ?? false;

  let currentUrl = (rawUrl || '').trim();
  if (!isSafeExternalUrl(currentUrl)) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    let res: Response | null = null;

    for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop += 1) {
      res = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          Accept: expectImage
            ? 'image/jpeg,image/png,image/webp,image/*;q=0.8'
            : '*/*',
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          ...(opts.headers || {}),
        },
      });

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        try {
          await res.body?.cancel();
        } catch {
          // Ignore cancel error
        }
        if (!location || hop === MAX_REDIRECT_HOPS) {
          return null;
        }
        let nextUrl: string;
        try {
          nextUrl = new URL(location, currentUrl).toString();
        } catch {
          return null;
        }
        if (!isSafeExternalUrl(nextUrl)) {
          return null;
        }
        currentUrl = nextUrl;
        continue;
      }

      break;
    }

    if (!res || !res.ok) return null;

    const contentType = (res.headers.get('content-type') || '')
      .toLowerCase()
      .split(';')[0]
      .trim();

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
        controller.abort();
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
  } finally {
    clearTimeout(timer);
  }
}
