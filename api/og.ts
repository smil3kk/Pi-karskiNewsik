const WIDTH = 1080;
const HEIGHT = 1350;

type CardType = 'news' | 'transfer' | 'match' | 'pick';

interface NodeApiRequest {
  url?: string;
  headers: Record<string, string | string[] | undefined>;
}

interface NodeApiResponse {
  status: (code: number) => NodeApiResponse;
  setHeader: (name: string, value: string) => void;
  send: (body: Buffer | string) => void;
}

interface VNode {
  type: string;
  props: Record<string, unknown>;
}

function el(
  type: string,
  style: Record<string, string | number>,
  children?: VNode | string | Array<VNode | string | null | undefined>,
  extraProps?: Record<string, unknown>
): VNode {
  const filtered = Array.isArray(children)
    ? children.filter((c): c is VNode | string => c !== null && c !== undefined)
    : children;
  return {
    type,
    props: {
      ...(extraProps || {}),
      style,
      ...(filtered !== undefined ? { children: filtered } : {}),
    },
  };
}

function clampText(value: string, maxLen: number): string {
  const cleaned = value.replace(/\s+/g, ' ').trim();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, Math.max(0, maxLen - 1)).trimEnd()}…`;
}

function getAccentPalette(type: CardType): {
  accent: string;
  glow: string;
  badgeBg: string;
  badgeBorder: string;
  defaultBadge: string;
} {
  if (type === 'transfer') {
    return {
      accent: '#FFB340',
      glow: 'rgba(255, 179, 64, 0.28)',
      badgeBg: 'rgba(255, 179, 64, 0.18)',
      badgeBorder: 'rgba(255, 179, 64, 0.55)',
      defaultBadge: 'TRANSFER',
    };
  }
  if (type === 'match' || type === 'pick') {
    return {
      accent: '#30D158',
      glow: 'rgba(48, 209, 88, 0.26)',
      badgeBg: 'rgba(48, 209, 88, 0.18)',
      badgeBorder: 'rgba(48, 209, 88, 0.55)',
      defaultBadge: 'MECZ DNIA · VALUE PICK',
    };
  }
  return {
    accent: '#0A84FF',
    glow: 'rgba(10, 132, 255, 0.30)',
    badgeBg: 'rgba(10, 132, 255, 0.20)',
    badgeBorder: 'rgba(10, 132, 255, 0.58)',
    defaultBadge: 'PILNE · TOP NEWS',
  };
}

async function fetchSafeImageDataUri(rawUrl: string): Promise<string | null> {
  const trimmed = rawUrl.trim();
  if (!trimmed || !/^https?:\/\//i.test(trimmed)) return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2800);
  try {
    const res = await fetch(trimmed, {
      signal: controller.signal,
      headers: {
        Accept: 'image/jpeg,image/png,image/webp,image/*;q=0.8',
        'User-Agent': 'VeloGoalOG/1.0 (+https://velogoal.vercel.app)',
      },
    });
    if (!res.ok) return null;

    const contentType = (res.headers.get('content-type') || '')
      .toLowerCase()
      .split(';')[0]
      .trim();
    const allowed = new Set([
      'image/jpeg',
      'image/jpg',
      'image/png',
      'image/gif',
      'image/webp',
    ]);
    if (!allowed.has(contentType)) return null;

    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length === 0 || buf.length > 2_600_000) return null;

    const normalizedMime = contentType === 'image/jpg' ? 'image/jpeg' : contentType;
    return `data:${normalizedMime};base64,${buf.toString('base64')}`;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

function buildCardVNode(params: {
  title: string;
  subtitle: string;
  badge: string;
  club: string;
  type: CardType;
  handle: string;
  imageDataUri: string | null;
}): VNode {
  const palette = getAccentPalette(params.type);
  const titleFontSize =
    params.title.length > 92 ? 54 : params.title.length > 62 ? 62 : 70;
  const isMatchCard = params.type === 'match' || params.type === 'pick';

  return el(
    'div',
    {
      width: WIDTH,
      height: HEIGHT,
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'space-between',
      position: 'relative',
      overflow: 'hidden',
      backgroundColor: '#06080F',
      backgroundImage: `radial-gradient(circle at 20% 14%, ${palette.glow} 0%, rgba(6,8,15,0) 56%), linear-gradient(160deg, #0A1020 0%, #070A13 48%, #040509 100%)`,
      color: '#FFFFFF',
      fontFamily: 'sans-serif',
    },
    [
      params.imageDataUri
        ? el(
            'img',
            {
              position: 'absolute',
              top: 0,
              left: 0,
              width: WIDTH,
              height: HEIGHT,
              objectFit: 'cover',
              opacity: 0.44,
            },
            undefined,
            { src: params.imageDataUri, width: WIDTH, height: HEIGHT }
          )
        : null,
      // Dark stadium vignette overlay
      el('div', {
        position: 'absolute',
        top: 0,
        left: 0,
        width: WIDTH,
        height: HEIGHT,
        display: 'flex',
        backgroundImage:
          'linear-gradient(180deg, rgba(5,7,13,0.72) 0%, rgba(5,7,13,0.42) 34%, rgba(5,7,13,0.88) 68%, rgba(4,6,11,0.98) 100%)',
      }),
      // Architectural frame
      el('div', {
        position: 'absolute',
        top: 32,
        left: 32,
        right: 32,
        bottom: 32,
        borderRadius: 36,
        border: '2px solid rgba(255,255,255,0.12)',
        display: 'flex',
      }),
      // Top Brand Header
      el(
        'div',
        {
          position: 'relative',
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '76px 80px 0 80px',
        },
        [
          el(
            'div',
            { display: 'flex', flexDirection: 'row', alignItems: 'center' },
            [
              el('div', {
                width: 14,
                height: 48,
                borderRadius: 7,
                backgroundColor: palette.accent,
                marginRight: 20,
                display: 'flex',
              }),
              el('div', { display: 'flex', flexDirection: 'column' }, [
                el(
                  'div',
                  {
                    display: 'flex',
                    fontSize: 40,
                    fontWeight: 800,
                    letterSpacing: 3,
                    color: '#FFFFFF',
                  },
                  'VELOGOAL'
                ),
                el(
                  'div',
                  {
                    display: 'flex',
                    fontSize: 18,
                    fontWeight: 600,
                    letterSpacing: 2.5,
                    color: 'rgba(255,255,255,0.58)',
                    marginTop: 2,
                  },
                  'FOOTBALL INTELLIGENCE DESK'
                ),
              ]),
            ]
          ),
          el(
            'div',
            {
              display: 'flex',
              alignItems: 'center',
              padding: '12px 26px',
              borderRadius: 999,
              backgroundColor: palette.badgeBg,
              border: `2px solid ${palette.badgeBorder}`,
              fontSize: 22,
              fontWeight: 800,
              letterSpacing: 1.8,
              color: '#FFFFFF',
            },
            params.badge.toUpperCase()
          ),
        ]
      ),
      // Main Editorial Content
      el(
        'div',
        {
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'flex-end',
          padding: '0 80px',
          marginTop: 'auto',
          marginBottom: 48,
        },
        [
          params.club
            ? el(
                'div',
                {
                  display: 'flex',
                  flexDirection: 'row',
                  alignItems: 'center',
                  marginBottom: 24,
                },
                [
                  el(
                    'div',
                    {
                      display: 'flex',
                      padding: '10px 24px',
                      borderRadius: 999,
                      backgroundColor: 'rgba(255,255,255,0.10)',
                      border: '1.5px solid rgba(255,255,255,0.20)',
                      fontSize: 24,
                      fontWeight: 700,
                      letterSpacing: 1.5,
                      color: palette.accent,
                    },
                    params.club.toUpperCase()
                  ),
                ]
              )
            : null,
          el(
            'div',
            {
              display: 'flex',
              fontSize: titleFontSize,
              fontWeight: 800,
              lineHeight: 1.12,
              letterSpacing: -1.2,
              color: '#FFFFFF',
              marginBottom: 28,
            },
            params.title
          ),
          el('div', {
            width: 140,
            height: 8,
            borderRadius: 4,
            backgroundColor: palette.accent,
            marginBottom: 28,
            display: 'flex',
          }),
          params.subtitle
            ? el(
                'div',
                {
                  display: 'flex',
                  fontSize: 32,
                  fontWeight: 500,
                  lineHeight: 1.38,
                  color: '#CBD5E1',
                },
                params.subtitle
              )
            : null,
        ]
      ),
      // Bottom Watermark Bar
      el(
        'div',
        {
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          padding: '0 80px 72px 80px',
        },
        [
          isMatchCard
            ? el(
                'div',
                {
                  display: 'flex',
                  fontSize: 19,
                  fontWeight: 600,
                  color: 'rgba(255,255,255,0.52)',
                  marginBottom: 16,
                },
                '18+ | Analiza ma charakter wyłącznie statystyczny'
              )
            : null,
          el(
            'div',
            {
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '24px 32px',
              borderRadius: 24,
              backgroundColor: 'rgba(255,255,255,0.07)',
              border: '1.5px solid rgba(255,255,255,0.13)',
            },
            [
              el(
                'div',
                {
                  display: 'flex',
                  fontSize: 24,
                  fontWeight: 600,
                  color: '#94A3B8',
                },
                'velogoal.vercel.app'
              ),
              el(
                'div',
                {
                  display: 'flex',
                  fontSize: 28,
                  fontWeight: 800,
                  letterSpacing: 0.6,
                  color: '#FFFFFF',
                },
                params.handle
              ),
            ]
          ),
        ]
      ),
    ]
  );
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function wrapTextLines(text: string, maxChars: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${current} ${words[i]}`;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length >= maxLines - 1) break;
    }
  }
  lines.push(current);
  return lines.slice(0, maxLines);
}

function buildFallbackCardSvg(params: {
  title: string;
  subtitle: string;
  badge: string;
  club: string;
  type: CardType;
  handle: string;
}): string {
  const palette = getAccentPalette(params.type);
  const titleLines = wrapTextLines(params.title, 26, 5);
  const subtitleLines = wrapTextLines(params.subtitle, 44, 3);
  const isMatchCard = params.type === 'match' || params.type === 'pick';

  const titleSvg = titleLines
    .map(
      (line, idx) =>
        `<text x="80" y="${730 + idx * 78}" fill="#FFFFFF" font-family="DejaVu Sans, Arial, sans-serif" font-size="62" font-weight="700">${escapeXml(line)}</text>`
    )
    .join('\n');

  const subtitleStartY = 730 + titleLines.length * 78 + 44;
  const subtitleSvg = subtitleLines
    .map(
      (line, idx) =>
        `<text x="80" y="${subtitleStartY + idx * 44}" fill="#CBD5E1" font-family="DejaVu Sans, Arial, sans-serif" font-size="30" font-weight="400">${escapeXml(line)}</text>`
    )
    .join('\n');

  const disclaimerSvg = isMatchCard
    ? `<text x="80" y="1160" fill="rgba(255,255,255,0.58)" font-family="DejaVu Sans, Arial, sans-serif" font-size="20" font-weight="600">18+ | Analiza ma charakter wyłącznie statystyczny</text>`
    : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0.4" y2="1">
      <stop offset="0%" stop-color="#0A1020"/>
      <stop offset="50%" stop-color="#070A13"/>
      <stop offset="100%" stop-color="#040509"/>
    </linearGradient>
    <radialGradient id="glow" cx="22%" cy="16%" r="58%">
      <stop offset="0%" stop-color="${palette.accent}" stop-opacity="0.34"/>
      <stop offset="100%" stop-color="${palette.accent}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#bg)"/>
  <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#glow)"/>
  <rect x="32" y="32" width="${WIDTH - 64}" height="${HEIGHT - 64}" rx="36" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="2.5"/>
  <rect x="80" y="84" width="14" height="50" rx="7" fill="${palette.accent}"/>
  <text x="114" y="120" fill="#FFFFFF" font-family="DejaVu Sans, Arial, sans-serif" font-size="38" font-weight="700">VELOGOAL</text>
  <text x="114" y="148" fill="rgba(255,255,255,0.58)" font-family="DejaVu Sans, Arial, sans-serif" font-size="17" font-weight="600">FOOTBALL INTELLIGENCE DESK</text>
  <rect x="720" y="82" width="280" height="52" rx="26" fill="${palette.accent}" fill-opacity="0.22" stroke="${palette.accent}" stroke-opacity="0.7" stroke-width="2"/>
  <text x="860" y="116" text-anchor="middle" fill="#FFFFFF" font-family="DejaVu Sans, Arial, sans-serif" font-size="20" font-weight="700">${escapeXml(params.badge.toUpperCase())}</text>
  <text x="80" y="646" fill="${palette.accent}" font-family="DejaVu Sans, Arial, sans-serif" font-size="26" font-weight="700">${escapeXml(params.club.toUpperCase())}</text>
  ${titleSvg}
  <rect x="80" y="${subtitleStartY - 38}" width="140" height="8" rx="4" fill="${palette.accent}"/>
  ${subtitleSvg}
  ${disclaimerSvg}
  <rect x="80" y="1194" width="${WIDTH - 160}" height="84" rx="24" fill="rgba(255,255,255,0.07)" stroke="rgba(255,255,255,0.14)" stroke-width="1.5"/>
  <text x="112" y="1244" fill="#94A3B8" font-family="DejaVu Sans, Arial, sans-serif" font-size="24" font-weight="600">velogoal.vercel.app</text>
  <text x="968" y="1246" text-anchor="end" fill="#FFFFFF" font-family="DejaVu Sans, Arial, sans-serif" font-size="28" font-weight="700">${escapeXml(params.handle)}</text>
</svg>`;
}

export default async function handler(
  req: NodeApiRequest,
  res: NodeApiResponse
): Promise<void> {
  const cacheControl =
    'public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400';

  try {
    const hostHeader = req.headers.host;
    const host = Array.isArray(hostHeader)
      ? hostHeader[0]
      : hostHeader || 'velogoal.vercel.app';
    const { searchParams } = new URL(req.url || '/api/og', `https://${host}`);
    const rawType = (searchParams.get('type') || 'news').toLowerCase();
    const type: CardType =
      rawType === 'transfer' || rawType === 'match' || rawType === 'pick'
        ? rawType
        : 'news';
    const palette = getAccentPalette(type);

    const title = clampText(
      searchParams.get('title') || 'VeloGoal — Najważniejsze wiadomości piłkarskie',
      110
    );
    const subtitle = clampText(searchParams.get('subtitle') || '', 160);
    const badge = clampText(searchParams.get('badge') || palette.defaultBadge, 28);
    const club = clampText(searchParams.get('club') || 'VELOGOAL', 36);
    const handle = clampText(searchParams.get('handle') || '@velogoal3k', 24);
    const rawImg = searchParams.get('img') || '';

    const imageDataUri = rawImg ? await fetchSafeImageDataUri(rawImg) : null;

    let pngBuffer: Buffer | null = null;
    try {
      const { ImageResponse } = await import('@vercel/og');
      try {
        const imageResponse = new ImageResponse(
          buildCardVNode({
            title,
            subtitle,
            badge,
            club,
            type,
            handle,
            imageDataUri,
          }) as never,
          { width: WIDTH, height: HEIGHT }
        );
        pngBuffer = Buffer.from(await imageResponse.arrayBuffer());
      } catch (primaryErr) {
        console.error('[api/og] ImageResponse with photo failed:', primaryErr);
        const fallbackResponse = new ImageResponse(
          buildCardVNode({
            title,
            subtitle,
            badge,
            club,
            type,
            handle,
            imageDataUri: null,
          }) as never,
          { width: WIDTH, height: HEIGHT }
        );
        pngBuffer = Buffer.from(await fallbackResponse.arrayBuffer());
      }
    } catch (ogErr) {
      console.error('[api/og] @vercel/og unavailable:', ogErr);
    }

    let sharpModule: (typeof import('sharp'))['default'] | null = null;
    try {
      sharpModule = (await import('sharp')).default;
    } catch (sharpErr) {
      console.error('[api/og] sharp unavailable:', sharpErr);
    }

    // Always prefer JPEG for Meta Instagram Graph API compatibility
    if (pngBuffer && sharpModule) {
      const jpegBuffer = await sharpModule(pngBuffer)
        .flatten({ background: '#06080F' })
        .jpeg({ quality: 92, progressive: true })
        .toBuffer();
      res.setHeader('Content-Type', 'image/jpeg');
      res.setHeader('Content-Length', String(jpegBuffer.length));
      res.setHeader('Cache-Control', cacheControl);
      res.status(200).send(jpegBuffer);
      return;
    }

    if (pngBuffer) {
      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Content-Length', String(pngBuffer.length));
      res.setHeader('Cache-Control', cacheControl);
      res.status(200).send(pngBuffer);
      return;
    }

    if (sharpModule) {
      const svg = buildFallbackCardSvg({
        title,
        subtitle,
        badge,
        club,
        type,
        handle,
      });
      const jpegBuffer = await sharpModule(Buffer.from(svg))
        .resize(WIDTH, HEIGHT)
        .flatten({ background: '#06080F' })
        .jpeg({ quality: 92, progressive: true })
        .toBuffer();
      res.setHeader('Content-Type', 'image/jpeg');
      res.setHeader('Content-Length', String(jpegBuffer.length));
      res.setHeader('Cache-Control', cacheControl);
      res.status(200).send(jpegBuffer);
      return;
    }

    res.setHeader('Content-Type', 'application/json');
    res.status(500).send(
      JSON.stringify({
        ok: false,
        error: 'Nie udało się wygenerować grafiki OG (@vercel/og i sharp niedostępne).',
      })
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Nieoczekiwany błąd w /api/og';
    console.error('[api/og] fatal error:', err);
    res.setHeader('Content-Type', 'application/json');
    res.status(500).send(JSON.stringify({ ok: false, error: message }));
  }
}
