import { ImageResponse } from '@vercel/og';

export const config = {
  runtime: 'nodejs',
};

const WIDTH = 1080;
const HEIGHT = 1350;

type CardType = 'news' | 'transfer' | 'match' | 'pick';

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

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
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

    const contentType = (res.headers.get('content-type') || '').toLowerCase().split(';')[0].trim();
    const allowed = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp']);
    if (!allowed.has(contentType)) return null;

    const buf = await res.arrayBuffer();
    if (buf.byteLength === 0 || buf.byteLength > 2_600_000) return null;

    const normalizedMime = contentType === 'image/jpg' ? 'image/jpeg' : contentType;
    return `data:${normalizedMime};base64,${arrayBufferToBase64(buf)}`;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

function buildCardElement(params: {
  title: string;
  subtitle: string;
  badge: string;
  club: string;
  type: CardType;
  handle: string;
  imageDataUri: string | null;
}) {
  const palette = getAccentPalette(params.type);
  const titleFontSize =
    params.title.length > 92 ? 54 : params.title.length > 62 ? 62 : 70;
  const isMatchCard = params.type === 'match' || params.type === 'pick';

  return (
    <div
      style={{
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
      }}
    >
      {/* Optional Hero Photo + Dark Editorial Vignette */}
      {params.imageDataUri ? (
        <img
          src={params.imageDataUri}
          width={WIDTH}
          height={HEIGHT}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: WIDTH,
            height: HEIGHT,
            objectFit: 'cover',
            opacity: 0.44,
          }}
        />
      ) : null}

      {/* Dark stadium vignette overlay */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: WIDTH,
          height: HEIGHT,
          display: 'flex',
          backgroundImage:
            'linear-gradient(180deg, rgba(5,7,13,0.72) 0%, rgba(5,7,13,0.42) 34%, rgba(5,7,13,0.88) 68%, rgba(4,6,11,0.98) 100%)',
        }}
      />

      {/* Subtle architectural frame */}
      <div
        style={{
          position: 'absolute',
          top: 32,
          left: 32,
          right: 32,
          bottom: 32,
          borderRadius: 36,
          border: '2px solid rgba(255,255,255,0.12)',
          display: 'flex',
        }}
      />

      {/* Top Brand Header */}
      <div
        style={{
          position: 'relative',
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '76px 80px 0 80px',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'row',
            alignItems: 'center',
          }}
        >
          <div
            style={{
              width: 14,
              height: 48,
              borderRadius: 7,
              backgroundColor: palette.accent,
              marginRight: 20,
              display: 'flex',
            }}
          />
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <div
              style={{
                display: 'flex',
                fontSize: 40,
                fontWeight: 800,
                letterSpacing: 3,
                color: '#FFFFFF',
              }}
            >
              VELOGOAL
            </div>
            <div
              style={{
                display: 'flex',
                fontSize: 18,
                fontWeight: 600,
                letterSpacing: 2.5,
                color: 'rgba(255,255,255,0.58)',
                marginTop: 2,
              }}
            >
              FOOTBALL INTELLIGENCE DESK
            </div>
          </div>
        </div>

        <div
          style={{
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
          }}
        >
          {params.badge.toUpperCase()}
        </div>
      </div>

      {/* Main Editorial Content */}
      <div
        style={{
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'flex-end',
          padding: '0 80px',
          marginTop: 'auto',
          marginBottom: 48,
        }}
      >
        {params.club ? (
          <div
            style={{
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              marginBottom: 24,
            }}
          >
            <div
              style={{
                display: 'flex',
                padding: '10px 24px',
                borderRadius: 999,
                backgroundColor: 'rgba(255,255,255,0.10)',
                border: '1.5px solid rgba(255,255,255,0.20)',
                fontSize: 24,
                fontWeight: 700,
                letterSpacing: 1.5,
                color: palette.accent,
              }}
            >
              {params.club.toUpperCase()}
            </div>
          </div>
        ) : null}

        <div
          style={{
            display: 'flex',
            fontSize: titleFontSize,
            fontWeight: 800,
            lineHeight: 1.12,
            letterSpacing: -1.2,
            color: '#FFFFFF',
            marginBottom: 28,
          }}
        >
          {params.title}
        </div>

        <div
          style={{
            width: 140,
            height: 8,
            borderRadius: 4,
            backgroundColor: palette.accent,
            marginBottom: 28,
            display: 'flex',
          }}
        />

        {params.subtitle ? (
          <div
            style={{
              display: 'flex',
              fontSize: 32,
              fontWeight: 500,
              lineHeight: 1.38,
              color: '#CBD5E1',
            }}
          >
            {params.subtitle}
          </div>
        ) : null}
      </div>

      {/* Bottom Watermark Bar */}
      <div
        style={{
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          padding: '0 80px 72px 80px',
        }}
      >
        {isMatchCard ? (
          <div
            style={{
              display: 'flex',
              fontSize: 19,
              fontWeight: 600,
              color: 'rgba(255,255,255,0.52)',
              marginBottom: 16,
            }}
          >
            18+ | Analiza ma charakter wyłącznie statystyczny
          </div>
        ) : null}

        <div
          style={{
            display: 'flex',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '24px 32px',
            borderRadius: 24,
            backgroundColor: 'rgba(255,255,255,0.07)',
            border: '1.5px solid rgba(255,255,255,0.13)',
          }}
        >
          <div
            style={{
              display: 'flex',
              fontSize: 24,
              fontWeight: 600,
              color: '#94A3B8',
            }}
          >
            velogoal.vercel.app
          </div>
          <div
            style={{
              display: 'flex',
              fontSize: 28,
              fontWeight: 800,
              letterSpacing: 0.6,
              color: '#FFFFFF',
            }}
          >
            {params.handle}
          </div>
        </div>
      </div>
    </div>
  );
}

interface NodeApiRequest {
  url?: string;
  headers: Record<string, string | string[] | undefined>;
}

interface NodeApiResponse {
  status: (code: number) => NodeApiResponse;
  setHeader: (name: string, value: string) => void;
  send: (body: Buffer | string) => void;
}

export default async function handler(
  req: NodeApiRequest,
  res: NodeApiResponse
): Promise<void> {
  const hostHeader = req.headers.host;
  const host = Array.isArray(hostHeader) ? hostHeader[0] : hostHeader || 'velogoal.vercel.app';
  const { searchParams } = new URL(req.url || '/api/og', `https://${host}`);
  const rawType = (searchParams.get('type') || 'news').toLowerCase();
  const type: CardType =
    rawType === 'transfer' || rawType === 'match' || rawType === 'pick'
      ? rawType
      : 'news';
  const palette = getAccentPalette(type);

  const title = clampText(
    searchParams.get('title') || 'VeloGoal — Najważniejsze wiadomości piłkarskie',
    130
  );
  const subtitle = clampText(searchParams.get('subtitle') || '', 210);
  const badge = clampText(searchParams.get('badge') || palette.defaultBadge, 28);
  const club = clampText(searchParams.get('club') || 'VELOGOAL', 36);
  const handle = clampText(searchParams.get('handle') || '@velogoal3k', 24);
  const rawImg = searchParams.get('img') || '';

  const imageDataUri = rawImg ? await fetchSafeImageDataUri(rawImg) : null;

  const cacheControl =
    'public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400';

  let imageResponse: ImageResponse;
  try {
    imageResponse = new ImageResponse(
      buildCardElement({
        title,
        subtitle,
        badge,
        club,
        type,
        handle,
        imageDataUri,
      }),
      {
        width: WIDTH,
        height: HEIGHT,
      }
    );
  } catch {
    // Graceful fallback without remote photo so Meta Graph API never rejects the image URL
    imageResponse = new ImageResponse(
      buildCardElement({
        title,
        subtitle,
        badge,
        club,
        type,
        handle,
        imageDataUri: null,
      }),
      {
        width: WIDTH,
        height: HEIGHT,
      }
    );
  }

  const pngBuffer = Buffer.from(await imageResponse.arrayBuffer());
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Cache-Control', cacheControl);
  res.status(200).send(pngBuffer);
}
