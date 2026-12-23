import { buildCleanSlidePoints, truncateWords } from './_lib/translatePl.js';

const WIDTH = 1080;
const HEIGHT = 1350;

export const maxDuration = 60;

type CardType = 'news' | 'transfer' | 'match' | 'pick';
type SlideNum = 1 | 2 | 3;
type RenderMode = 'standard' | 'roundup';
type RoundupSlide = 'cover' | 'news' | 'cta';

function getTodayPolishDate(): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Warsaw',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).formatToParts(new Date());
  const d = parts.find((p) => p.type === 'day')?.value || '01';
  const m = parts.find((p) => p.type === 'month')?.value || '01';
  const y = parts.find((p) => p.type === 'year')?.value || '2026';
  return `${d}.${m}.${y}`;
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

function normalizeHandle(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '@velogoal3k';
  // Enforce clean TikTok rule: never emit @velogoal/@velogoal6 (always plain "velogoal6")
  const lower = trimmed.toLowerCase();
  if (
    lower === '@velogoal' ||
    lower === 'velogoal' ||
    lower === '@velogoal6' ||
    lower === 'velogoal6'
  ) {
    return 'velogoal6';
  }
  return truncateWords(trimmed, 24);
}

function getAccentPalette(type: CardType): {
  accent: string;
  glow: string;
  badgeBg: string;
  badgeBorder: string;
  defaultBadge: string;
  defaultQuestion: string;
} {
  if (type === 'transfer') {
    return {
      accent: '#FFB340',
      glow: 'rgba(255, 179, 64, 0.30)',
      badgeBg: 'rgba(255, 179, 64, 0.22)',
      badgeBorder: 'rgba(255, 179, 64, 0.62)',
      defaultBadge: 'TRANSFER',
      defaultQuestion: 'Dobra decyzja czy ryzykowny transfer? Daj znać w komentarzu!',
    };
  }
  if (type === 'match' || type === 'pick') {
    return {
      accent: '#30D158',
      glow: 'rgba(48, 209, 88, 0.28)',
      badgeBg: 'rgba(48, 209, 88, 0.20)',
      badgeBorder: 'rgba(48, 209, 88, 0.60)',
      defaultBadge: 'MECZ DNIA · ANALIZA',
      defaultQuestion: 'Jaki wynik obstawiasz w tym spotkaniu? Pisz w komentarzu!',
    };
  }
  return {
    accent: '#0A84FF',
    glow: 'rgba(10, 132, 255, 0.32)',
    badgeBg: 'rgba(10, 132, 255, 0.22)',
    badgeBorder: 'rgba(10, 132, 255, 0.62)',
    defaultBadge: 'PILNE · WIADOMOŚĆ',
    defaultQuestion: 'Co o tym sądzisz? Napisz swoją opinię w komentarzu!',
  };
}

async function fetchRealPhotoDataUri(
  rawUrl: string,
  sharpModule: (typeof import('sharp'))['default'] | null,
  variant: 'cover' | 'darkened'
): Promise<string | null> {
  const trimmed = rawUrl.trim();
  if (!trimmed || !/^https?:\/\//i.test(trimmed)) return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(trimmed, {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        Accept: 'image/jpeg,image/png,image/webp,image/*;q=0.8',
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      },
    });
    if (!res.ok) return null;

    const contentType = (res.headers.get('content-type') || '')
      .toLowerCase()
      .split(';')[0]
      .trim();
    if (!contentType.startsWith('image/')) return null;

    const rawBuf = Buffer.from(await res.arrayBuffer());
    if (rawBuf.length < 400 || rawBuf.length > 6_000_000) return null;

    // Normalize any format (WebP/AVIF/PNG/CMYK JPEG) via sharp into crisp 1080x1350 sRGB JPEG
    if (sharpModule) {
      try {
        let pipeline = sharpModule(rawBuf).resize(WIDTH, HEIGHT, {
          fit: 'cover',
          position: 'attention',
        });
        if (variant === 'darkened') {
          pipeline = pipeline.blur(6).modulate({ brightness: 0.48, saturation: 0.8 });
        }
        const normalized = await pipeline.jpeg({ quality: 86 }).toBuffer();
        return `data:image/jpeg;base64,${normalized.toString('base64')}`;
      } catch {
        // Fall through to raw base64 for jpeg/png
      }
    }

    const satoriDirect = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/gif']);
    if (!satoriDirect.has(contentType)) return null;
    const normalizedMime = contentType === 'image/jpg' ? 'image/jpeg' : contentType;
    return `data:${normalizedMime};base64,${rawBuf.toString('base64')}`;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

interface SlideRenderParams {
  mode: RenderMode;
  slide: SlideNum;
  roundupSlide: RoundupSlide;
  slideNum: number;
  slideTotal: number;
  dateLabel: string;
  title: string;
  subtitle: string;
  points: string[];
  question: string;
  badge: string;
  club: string;
  type: CardType;
  handle: string;
  imageDataUri: string | null;
}

function buildTopBar(
  counterLabel: string,
  badge: string,
  palette: ReturnType<typeof getAccentPalette>
): VNode {
  return el(
    'div',
    {
      position: 'relative',
      display: 'flex',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: '70px 76px 0 76px',
    },
    [
      el('div', { display: 'flex', flexDirection: 'row', alignItems: 'center' }, [
        el('div', {
          width: 14,
          height: 48,
          borderRadius: 7,
          backgroundColor: palette.accent,
          marginRight: 18,
          display: 'flex',
        }),
        el('div', { display: 'flex', flexDirection: 'column' }, [
          el(
            'div',
            {
              display: 'flex',
              fontSize: 38,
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
              fontSize: 16,
              fontWeight: 600,
              letterSpacing: 2.2,
              color: 'rgba(255,255,255,0.68)',
              marginTop: 2,
            },
            'SERWIS PIŁKARSKI'
          ),
        ]),
      ]),
      el('div', { display: 'flex', flexDirection: 'row', alignItems: 'center' }, [
        el(
          'div',
          {
            display: 'flex',
            alignItems: 'center',
            padding: '10px 22px',
            borderRadius: 999,
            backgroundColor: palette.badgeBg,
            border: `2px solid ${palette.badgeBorder}`,
            fontSize: 20,
            fontWeight: 800,
            letterSpacing: 1.5,
            color: '#FFFFFF',
            marginRight: 14,
          },
          badge.toUpperCase()
        ),
        el(
          'div',
          {
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '10px 20px',
            borderRadius: 999,
            backgroundColor: 'rgba(8,10,18,0.68)',
            border: '1.5px solid rgba(255,255,255,0.24)',
            fontSize: 21,
            fontWeight: 800,
            color: '#FFFFFF',
          },
          counterLabel
        ),
      ]),
    ]
  );
}

function buildSlide1VNode(params: SlideRenderParams): VNode {
  const palette = getAccentPalette(params.type);
  const titleFontSize =
    params.title.length > 90 ? 52 : params.title.length > 62 ? 60 : 68;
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
      backgroundImage: `radial-gradient(circle at 22% 14%, ${palette.glow} 0%, rgba(6,8,15,0) 56%), linear-gradient(160deg, #0B1224 0%, #070A13 50%, #040509 100%)`,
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
            },
            undefined,
            { src: params.imageDataUri, width: WIDTH, height: HEIGHT }
          )
        : null,
      // Smooth dark bottom vignette preserving photo clarity in upper half
      el('div', {
        position: 'absolute',
        top: 0,
        left: 0,
        width: WIDTH,
        height: HEIGHT,
        display: 'flex',
        backgroundImage: params.imageDataUri
          ? 'linear-gradient(180deg, rgba(4,6,12,0.62) 0%, rgba(4,6,12,0.16) 28%, rgba(4,6,12,0.48) 52%, rgba(4,6,12,0.92) 76%, rgba(3,5,10,0.99) 100%)'
          : 'linear-gradient(180deg, rgba(5,7,13,0.45) 0%, rgba(5,7,13,0.75) 65%, rgba(4,6,11,0.98) 100%)',
      }),
      // Outer crisp frame
      el('div', {
        position: 'absolute',
        top: 30,
        left: 30,
        right: 30,
        bottom: 30,
        borderRadius: 34,
        border: '2px solid rgba(255,255,255,0.14)',
        display: 'flex',
      }),
      buildTopBar('1/3', params.badge, palette),
      // Main Cover Headline & Subtitle
      el(
        'div',
        {
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'flex-end',
          padding: '0 76px',
          marginTop: 'auto',
          marginBottom: 40,
        },
        [
          params.club
            ? el(
                'div',
                { display: 'flex', flexDirection: 'row', marginBottom: 22 },
                [
                  el(
                    'div',
                    {
                      display: 'flex',
                      padding: '10px 22px',
                      borderRadius: 999,
                      backgroundColor: 'rgba(10,14,24,0.74)',
                      border: `1.5px solid ${palette.badgeBorder}`,
                      fontSize: 23,
                      fontWeight: 800,
                      letterSpacing: 1.4,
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
              letterSpacing: -1.1,
              color: '#FFFFFF',
              marginBottom: 24,
            },
            params.title
          ),
          el('div', {
            width: 140,
            height: 8,
            borderRadius: 4,
            backgroundColor: palette.accent,
            marginBottom: 24,
            display: 'flex',
          }),
          params.subtitle
            ? el(
                'div',
                {
                  display: 'flex',
                  fontSize: 30,
                  fontWeight: 500,
                  lineHeight: 1.38,
                  color: '#E2E8F0',
                },
                params.subtitle
              )
            : null,
        ]
      ),
      // Bottom Bar: handle + subtle "Przesuń →" pill
      el(
        'div',
        {
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          padding: '0 76px 66px 76px',
        },
        [
          isMatchCard
            ? el(
                'div',
                {
                  display: 'flex',
                  fontSize: 18,
                  fontWeight: 600,
                  color: 'rgba(255,255,255,0.58)',
                  marginBottom: 14,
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
              padding: '20px 28px',
              borderRadius: 24,
              backgroundColor: 'rgba(10,14,24,0.78)',
              border: '1.5px solid rgba(255,255,255,0.16)',
            },
            [
              el(
                'div',
                {
                  display: 'flex',
                  fontSize: 27,
                  fontWeight: 800,
                  color: '#FFFFFF',
                },
                params.handle
              ),
              el(
                'div',
                {
                  display: 'flex',
                  alignItems: 'center',
                  padding: '10px 22px',
                  borderRadius: 999,
                  backgroundColor: 'rgba(255,255,255,0.12)',
                  border: '1px solid rgba(255,255,255,0.20)',
                  fontSize: 22,
                  fontWeight: 700,
                  color: '#FFFFFF',
                },
                'Przesuń →'
              ),
            ]
          ),
        ]
      ),
    ]
  );
}

function buildSlide2VNode(params: SlideRenderParams): VNode {
  const palette = getAccentPalette(params.type);
  const facts = buildCleanSlidePoints(
    [
      ...params.points,
      params.subtitle,
      params.club ? `Klub / Liga: ${params.club}` : '',
      'Pełne statystyki i raport na żywo na velogoal.vercel.app',
    ],
    105
  );
  while (facts.length < 3) {
    facts.push(
      facts.length === 1
        ? `Temat dnia: ${truncateWords(params.club || 'Piłka europejska', 40)}`
        : 'Pełne statystyki i raport na żywo na velogoal.vercel.app'
    );
  }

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
      backgroundImage: `radial-gradient(circle at 82% 18%, ${palette.glow} 0%, rgba(6,8,15,0) 54%), linear-gradient(160deg, #0B1224 0%, #070A13 52%, #040509 100%)`,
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
              opacity: 0.34,
            },
            undefined,
            { src: params.imageDataUri, width: WIDTH, height: HEIGHT }
          )
        : null,
      el('div', {
        position: 'absolute',
        top: 0,
        left: 0,
        width: WIDTH,
        height: HEIGHT,
        display: 'flex',
        backgroundImage: `linear-gradient(180deg, rgba(6,9,18,0.82) 0%, rgba(6,9,18,0.78) 50%, rgba(4,6,12,0.96) 100%)`,
      }),
      el('div', {
        position: 'absolute',
        top: 30,
        left: 30,
        right: 30,
        bottom: 30,
        borderRadius: 34,
        border: '2px solid rgba(255,255,255,0.12)',
        display: 'flex',
      }),
      buildTopBar('2/3', params.club || params.badge, palette),
      // Facts Title + 3 Clean Glass Cards
      el(
        'div',
        {
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          padding: '44px 76px 0 76px',
          flex: 1,
        },
        [
          el(
            'div',
            {
              display: 'flex',
              fontSize: 56,
              fontWeight: 800,
              letterSpacing: -0.8,
              color: '#FFFFFF',
              marginBottom: 14,
            },
            'Najważniejsze fakty'
          ),
          el('div', {
            width: 120,
            height: 7,
            borderRadius: 4,
            backgroundColor: palette.accent,
            marginBottom: 38,
            display: 'flex',
          }),
          ...facts.map((fact, idx) =>
            el(
              'div',
              {
                display: 'flex',
                flexDirection: 'row',
                alignItems: 'flex-start',
                padding: '32px 34px',
                borderRadius: 28,
                backgroundColor: 'rgba(255,255,255,0.08)',
                border:
                  idx === 0
                    ? `2px solid ${palette.badgeBorder}`
                    : '1.5px solid rgba(255,255,255,0.14)',
                marginBottom: 24,
              },
              [
                el(
                  'div',
                  {
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: 64,
                    height: 64,
                    borderRadius: 32,
                    backgroundColor: palette.accent,
                    color: '#05070D',
                    fontSize: 28,
                    fontWeight: 800,
                    marginRight: 26,
                    flexShrink: 0,
                  },
                  `0${idx + 1}`
                ),
                el(
                  'div',
                  {
                    display: 'flex',
                    flex: 1,
                    fontSize: 31,
                    fontWeight: 600,
                    lineHeight: 1.36,
                    color: '#F8FAFC',
                  },
                  truncateWords(fact, 105)
                ),
              ]
            )
          ),
        ]
      ),
      // Bottom Bar
      el(
        'div',
        {
          position: 'relative',
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 76px 66px 76px',
        },
        [
          el(
            'div',
            {
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              width: '100%',
              padding: '20px 28px',
              borderRadius: 24,
              backgroundColor: 'rgba(10,14,24,0.78)',
              border: '1.5px solid rgba(255,255,255,0.15)',
            },
            [
              el(
                'div',
                { display: 'flex', fontSize: 27, fontWeight: 800, color: '#FFFFFF' },
                params.handle
              ),
              el(
                'div',
                { display: 'flex', fontSize: 22, fontWeight: 700, color: '#CBD5E1' },
                'Przesuń po pytanie →'
              ),
            ]
          ),
        ]
      ),
    ]
  );
}

function buildSlide3VNode(params: SlideRenderParams): VNode {
  const palette = getAccentPalette(params.type);
  const question = truncateWords(params.question || palette.defaultQuestion, 135);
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
      backgroundColor: '#05070D',
      backgroundImage: `radial-gradient(circle at 50% 24%, ${palette.glow} 0%, rgba(5,7,13,0) 60%), linear-gradient(165deg, #0D1428 0%, #070A14 48%, #04050A 100%)`,
      color: '#FFFFFF',
      fontFamily: 'sans-serif',
    },
    [
      el('div', {
        position: 'absolute',
        top: 30,
        left: 30,
        right: 30,
        bottom: 30,
        borderRadius: 34,
        border: '2px solid rgba(255,255,255,0.12)',
        display: 'flex',
      }),
      buildTopBar('3/3', 'DYSKUSJA', palette),
      // Center Question
      el(
        'div',
        {
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          padding: '0 76px',
          marginTop: 64,
        },
        [
          el(
            'div',
            {
              display: 'flex',
              fontSize: 28,
              fontWeight: 800,
              letterSpacing: 2.2,
              color: palette.accent,
              marginBottom: 24,
            },
            'CO O TYM SĄDZISZ?'
          ),
          el(
            'div',
            {
              display: 'flex',
              fontSize: 64,
              fontWeight: 800,
              lineHeight: 1.15,
              letterSpacing: -1,
              color: '#FFFFFF',
              marginBottom: 32,
            },
            question
          ),
          el('div', {
            width: 140,
            height: 8,
            borderRadius: 4,
            backgroundColor: palette.accent,
            display: 'flex',
          }),
        ]
      ),
      // Big Clean CTA Box
      el(
        'div',
        {
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          padding: '0 76px 66px 76px',
        },
        [
          el(
            'div',
            {
              display: 'flex',
              flexDirection: 'column',
              padding: '42px 44px',
              borderRadius: 32,
              backgroundColor: palette.badgeBg,
              border: `2.5px solid ${palette.badgeBorder}`,
              marginBottom: isMatchCard ? 20 : 0,
            },
            [
              el(
                'div',
                {
                  display: 'flex',
                  fontSize: 44,
                  fontWeight: 800,
                  color: '#FFFFFF',
                  marginBottom: 14,
                },
                `Obserwuj ${params.handle}`
              ),
              el(
                'div',
                {
                  display: 'flex',
                  fontSize: 28,
                  fontWeight: 600,
                  color: '#E2E8F0',
                },
                'Więcej na żywo: velogoal.vercel.app'
              ),
            ]
          ),
          isMatchCard
            ? el(
                'div',
                {
                  display: 'flex',
                  fontSize: 18,
                  fontWeight: 600,
                  color: 'rgba(255,255,255,0.56)',
                },
                '18+ | Analiza ma charakter wyłącznie statystyczny'
              )
            : null,
        ]
      ),
    ]
  );
}

function buildRoundupCoverVNode(params: SlideRenderParams): VNode {
  const palette = getAccentPalette('news');
  const teaser =
    params.title &&
    params.title !== 'VeloGoal — Najważniejsze wiadomości piłkarskie'
      ? truncateWords(params.title, 86)
      : '';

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
      backgroundImage:
        'radial-gradient(circle at 22% 16%, rgba(10, 132, 255, 0.34) 0%, rgba(6,8,15,0) 58%), linear-gradient(160deg, #0D162C 0%, #070B15 52%, #040509 100%)',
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
            },
            undefined,
            { src: params.imageDataUri, width: WIDTH, height: HEIGHT }
          )
        : null,
      el('div', {
        position: 'absolute',
        top: 0,
        left: 0,
        width: WIDTH,
        height: HEIGHT,
        display: 'flex',
        backgroundImage: params.imageDataUri
          ? 'linear-gradient(180deg, rgba(4,6,12,0.68) 0%, rgba(4,6,12,0.22) 28%, rgba(4,6,12,0.56) 52%, rgba(4,6,12,0.93) 76%, rgba(3,5,10,0.99) 100%)'
          : 'linear-gradient(180deg, rgba(5,7,13,0.45) 0%, rgba(5,7,13,0.78) 65%, rgba(4,6,11,0.98) 100%)',
      }),
      el('div', {
        position: 'absolute',
        top: 30,
        left: 30,
        right: 30,
        bottom: 30,
        borderRadius: 34,
        border: '2px solid rgba(255,255,255,0.14)',
        display: 'flex',
      }),
      buildTopBar(`1/${params.slideTotal}`, params.dateLabel, palette),
      el(
        'div',
        {
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'flex-end',
          padding: '0 76px',
          marginTop: 'auto',
          marginBottom: 42,
        },
        [
          el(
            'div',
            { display: 'flex', flexDirection: 'row', marginBottom: 26 },
            [
              el(
                'div',
                {
                  display: 'flex',
                  padding: '12px 26px',
                  borderRadius: 999,
                  backgroundColor: 'rgba(10, 132, 255, 0.24)',
                  border: '2px solid rgba(10, 132, 255, 0.70)',
                  fontSize: 24,
                  fontWeight: 800,
                  letterSpacing: 1.2,
                  color: '#FFFFFF',
                },
                '3 NAJWAŻNIEJSZE TEMATY DNIA'
              ),
            ]
          ),
          el(
            'div',
            {
              display: 'flex',
              fontSize: 72,
              fontWeight: 800,
              lineHeight: 1.08,
              letterSpacing: -1.4,
              color: '#FFFFFF',
              marginBottom: 24,
            },
            'PIŁKARSKIE PODSUMOWANIE DNIA'
          ),
          el('div', {
            width: 156,
            height: 8,
            borderRadius: 4,
            backgroundColor: palette.accent,
            marginBottom: 26,
            display: 'flex',
          }),
          teaser
            ? el(
                'div',
                {
                  display: 'flex',
                  fontSize: 30,
                  fontWeight: 600,
                  lineHeight: 1.36,
                  color: '#E2E8F0',
                },
                `W numerze: ${teaser}`
              )
            : el(
                'div',
                {
                  display: 'flex',
                  fontSize: 30,
                  fontWeight: 600,
                  lineHeight: 1.36,
                  color: '#E2E8F0',
                },
                `Najgłośniejsze wiadomości i transfery · ${params.dateLabel}`
              ),
        ]
      ),
      el(
        'div',
        {
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          padding: '0 76px 66px 76px',
        },
        [
          el(
            'div',
            {
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '20px 28px',
              borderRadius: 24,
              backgroundColor: 'rgba(10,14,24,0.82)',
              border: '1.5px solid rgba(255,255,255,0.16)',
            },
            [
              el(
                'div',
                {
                  display: 'flex',
                  fontSize: 27,
                  fontWeight: 800,
                  color: '#FFFFFF',
                },
                params.handle
              ),
              el(
                'div',
                {
                  display: 'flex',
                  alignItems: 'center',
                  padding: '10px 22px',
                  borderRadius: 999,
                  backgroundColor: 'rgba(255,255,255,0.12)',
                  border: '1px solid rgba(255,255,255,0.20)',
                  fontSize: 22,
                  fontWeight: 700,
                  color: '#FFFFFF',
                },
                'Przesuń →'
              ),
            ]
          ),
        ]
      ),
    ]
  );
}

function buildRoundupNewsVNode(params: SlideRenderParams): VNode {
  const isTransferBadge = /transfer/i.test(params.badge);
  const palette = getAccentPalette(isTransferBadge ? 'transfer' : 'news');
  const headline = truncateWords(params.title, 108);
  const summary = truncateWords(params.subtitle, 135);
  const titleFontSize =
    headline.length > 88 ? 50 : headline.length > 60 ? 58 : 66;
  const counter = `${params.slideNum}/${params.slideTotal}`;
  const topBadge = truncateWords(params.badge || `TEMAT #${Math.max(1, params.slideNum - 1)}`, 26);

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
      backgroundImage: `radial-gradient(circle at 22% 14%, ${palette.glow} 0%, rgba(6,8,15,0) 56%), linear-gradient(160deg, #0B1224 0%, #070A13 50%, #040509 100%)`,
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
            },
            undefined,
            { src: params.imageDataUri, width: WIDTH, height: HEIGHT }
          )
        : null,
      el('div', {
        position: 'absolute',
        top: 0,
        left: 0,
        width: WIDTH,
        height: HEIGHT,
        display: 'flex',
        backgroundImage: params.imageDataUri
          ? 'linear-gradient(180deg, rgba(4,6,12,0.62) 0%, rgba(4,6,12,0.16) 28%, rgba(4,6,12,0.50) 52%, rgba(4,6,12,0.92) 75%, rgba(3,5,10,0.99) 100%)'
          : 'linear-gradient(180deg, rgba(5,7,13,0.45) 0%, rgba(5,7,13,0.75) 65%, rgba(4,6,11,0.98) 100%)',
      }),
      el('div', {
        position: 'absolute',
        top: 30,
        left: 30,
        right: 30,
        bottom: 30,
        borderRadius: 34,
        border: '2px solid rgba(255,255,255,0.14)',
        display: 'flex',
      }),
      buildTopBar(counter, topBadge, palette),
      el(
        'div',
        {
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'flex-end',
          padding: '0 76px',
          marginTop: 'auto',
          marginBottom: 40,
        },
        [
          params.club
            ? el(
                'div',
                { display: 'flex', flexDirection: 'row', marginBottom: 22 },
                [
                  el(
                    'div',
                    {
                      display: 'flex',
                      padding: '10px 22px',
                      borderRadius: 999,
                      backgroundColor: 'rgba(10,14,24,0.78)',
                      border: `1.5px solid ${palette.badgeBorder}`,
                      fontSize: 23,
                      fontWeight: 800,
                      letterSpacing: 1.4,
                      color: palette.accent,
                    },
                    truncateWords(params.club, 34).toUpperCase()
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
              letterSpacing: -1.1,
              color: '#FFFFFF',
              marginBottom: 24,
            },
            headline
          ),
          el('div', {
            width: 140,
            height: 8,
            borderRadius: 4,
            backgroundColor: palette.accent,
            marginBottom: 24,
            display: 'flex',
          }),
          summary
            ? el(
                'div',
                {
                  display: 'flex',
                  fontSize: 29,
                  fontWeight: 500,
                  lineHeight: 1.38,
                  color: '#E2E8F0',
                },
                summary
              )
            : null,
        ]
      ),
      el(
        'div',
        {
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          padding: '0 76px 66px 76px',
        },
        [
          el(
            'div',
            {
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '20px 28px',
              borderRadius: 24,
              backgroundColor: 'rgba(10,14,24,0.80)',
              border: '1.5px solid rgba(255,255,255,0.16)',
            },
            [
              el(
                'div',
                {
                  display: 'flex',
                  fontSize: 27,
                  fontWeight: 800,
                  color: '#FFFFFF',
                },
                params.handle
              ),
              el(
                'div',
                {
                  display: 'flex',
                  alignItems: 'center',
                  padding: '10px 22px',
                  borderRadius: 999,
                  backgroundColor: 'rgba(255,255,255,0.12)',
                  border: '1px solid rgba(255,255,255,0.20)',
                  fontSize: 22,
                  fontWeight: 700,
                  color: '#FFFFFF',
                },
                'Przesuń →'
              ),
            ]
          ),
        ]
      ),
    ]
  );
}

function buildRoundupCtaVNode(params: SlideRenderParams): VNode {
  const palette = getAccentPalette('news');
  const counter = `${params.slideTotal}/${params.slideTotal}`;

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
      backgroundColor: '#05070D',
      backgroundImage:
        'radial-gradient(circle at 50% 22%, rgba(10, 132, 255, 0.34) 0%, rgba(5,7,13,0) 60%), radial-gradient(circle at 82% 84%, rgba(48, 209, 88, 0.16) 0%, rgba(5,7,13,0) 52%), linear-gradient(165deg, #0D162C 0%, #070B15 50%, #04050A 100%)',
      color: '#FFFFFF',
      fontFamily: 'sans-serif',
    },
    [
      el('div', {
        position: 'absolute',
        top: 30,
        left: 30,
        right: 30,
        bottom: 30,
        borderRadius: 34,
        border: '2px solid rgba(255,255,255,0.14)',
        display: 'flex',
      }),
      buildTopBar(counter, 'DYSKUSJA', palette),
      el(
        'div',
        {
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          padding: '0 76px',
          marginTop: 52,
        },
        [
          el(
            'div',
            {
              display: 'flex',
              fontSize: 26,
              fontWeight: 800,
              letterSpacing: 2.2,
              color: palette.accent,
              marginBottom: 22,
            },
            `PODSUMOWANIE DNIA · ${params.dateLabel}`
          ),
          el(
            'div',
            {
              display: 'flex',
              fontSize: 66,
              fontWeight: 800,
              lineHeight: 1.14,
              letterSpacing: -1.1,
              color: '#FFFFFF',
              marginBottom: 32,
            },
            'Który temat najmocniejszy? Daj znać w komentarzu!'
          ),
          el('div', {
            width: 150,
            height: 8,
            borderRadius: 4,
            backgroundColor: palette.accent,
            display: 'flex',
          }),
        ]
      ),
      el(
        'div',
        {
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          padding: '0 76px 66px 76px',
        },
        [
          el(
            'div',
            {
              display: 'flex',
              flexDirection: 'column',
              padding: '42px 44px',
              borderRadius: 32,
              backgroundColor: 'rgba(10, 132, 255, 0.18)',
              border: '2.5px solid rgba(10, 132, 255, 0.58)',
            },
            [
              el(
                'div',
                {
                  display: 'flex',
                  fontSize: 44,
                  fontWeight: 800,
                  color: '#FFFFFF',
                  marginBottom: 18,
                },
                `Obserwuj ${params.handle}`
              ),
              el(
                'div',
                {
                  display: 'flex',
                  fontSize: 30,
                  fontWeight: 700,
                  color: '#F1F5F9',
                  marginBottom: 12,
                },
                'TikTok: velogoal6'
              ),
              el(
                'div',
                {
                  display: 'flex',
                  fontSize: 27,
                  fontWeight: 600,
                  color: '#CBD5E1',
                },
                'Więcej na żywo: velogoal.vercel.app'
              ),
            ]
          ),
        ]
      ),
    ]
  );
}

function buildCardVNode(params: SlideRenderParams): VNode {
  if (params.mode === 'roundup') {
    if (params.roundupSlide === 'cover') return buildRoundupCoverVNode(params);
    if (params.roundupSlide === 'cta') return buildRoundupCtaVNode(params);
    return buildRoundupNewsVNode(params);
  }
  if (params.slide === 2) return buildSlide2VNode(params);
  if (params.slide === 3) return buildSlide3VNode(params);
  return buildSlide1VNode(params);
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

function buildFallbackCardSvg(params: SlideRenderParams): string {
  const palette = getAccentPalette(params.type);
  const isRoundup = params.mode === 'roundup';
  const counterLabel = isRoundup
    ? `${params.roundupSlide === 'cover' ? 1 : params.roundupSlide === 'cta' ? params.slideTotal : params.slideNum}/${params.slideTotal}`
    : `${params.slide}/3`;
  const headline = isRoundup
    ? params.roundupSlide === 'cover'
      ? 'PIŁKARSKIE PODSUMOWANIE DNIA'
      : params.roundupSlide === 'cta'
        ? 'Który temat najmocniejszy? Daj znać w komentarzu!'
        : params.title
    : params.slide === 2
      ? 'Najważniejsze fakty'
      : params.slide === 3
        ? params.question || palette.defaultQuestion
        : params.title;
  const body = isRoundup
    ? params.roundupSlide === 'cover'
      ? `${params.dateLabel} · 3 najważniejsze tematy dnia`
      : params.roundupSlide === 'cta'
        ? `Obserwuj ${params.handle} · TikTok: velogoal6 · velogoal.vercel.app`
        : params.subtitle
    : params.slide === 2
      ? params.points.join(' · ')
      : params.slide === 3
        ? `Obserwuj ${params.handle} · Więcej na żywo: velogoal.vercel.app`
        : params.subtitle;

  const titleLines = wrapTextLines(headline, 25, 5);
  const bodyLines = wrapTextLines(body, 42, 4);

  const titleSvg = titleLines
    .map(
      (line, idx) =>
        `<text x="80" y="${620 + idx * 76}" fill="#FFFFFF" font-family="DejaVu Sans, Arial, sans-serif" font-size="60" font-weight="700">${escapeXml(line)}</text>`
    )
    .join('\n');

  const bodyStartY = 620 + titleLines.length * 76 + 44;
  const bodySvg = bodyLines
    .map(
      (line, idx) =>
        `<text x="80" y="${bodyStartY + idx * 46}" fill="#CBD5E1" font-family="DejaVu Sans, Arial, sans-serif" font-size="30" font-weight="400">${escapeXml(line)}</text>`
    )
    .join('\n');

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
  <text x="968" y="120" text-anchor="end" fill="#FFFFFF" font-family="DejaVu Sans, Arial, sans-serif" font-size="24" font-weight="700">${escapeXml(counterLabel)}</text>
  <text x="80" y="540" fill="${palette.accent}" font-family="DejaVu Sans, Arial, sans-serif" font-size="26" font-weight="700">${escapeXml(params.club.toUpperCase())}</text>
  ${titleSvg}
  <rect x="80" y="${bodyStartY - 38}" width="140" height="8" rx="4" fill="${palette.accent}"/>
  ${bodySvg}
  <rect x="80" y="1194" width="${WIDTH - 160}" height="84" rx="24" fill="rgba(255,255,255,0.07)" stroke="rgba(255,255,255,0.14)" stroke-width="1.5"/>
  <text x="112" y="1244" fill="#FFFFFF" font-family="DejaVu Sans, Arial, sans-serif" font-size="26" font-weight="700">${escapeXml(params.handle)}</text>
  <text x="968" y="1244" text-anchor="end" fill="#94A3B8" font-family="DejaVu Sans, Arial, sans-serif" font-size="22" font-weight="600">velogoal.vercel.app</text>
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

    const mode: RenderMode =
      (searchParams.get('mode') || '').toLowerCase() === 'roundup'
        ? 'roundup'
        : 'standard';

    const rawSlide = (searchParams.get('slide') || '1').toLowerCase();
    const slide: SlideNum = rawSlide === '2' ? 2 : rawSlide === '3' ? 3 : 1;
    const roundupSlide: RoundupSlide =
      rawSlide === 'cover' || rawSlide === '1'
        ? 'cover'
        : rawSlide === 'cta' || rawSlide === '5'
          ? 'cta'
          : 'news';

    const parsedTotal = Number.parseInt(searchParams.get('total') || '5', 10);
    const slideTotal = Number.isFinite(parsedTotal) && parsedTotal >= 2 && parsedTotal <= 10 ? parsedTotal : 5;
    const parsedNum = Number.parseInt(searchParams.get('num') || '', 10);
    const slideNum =
      roundupSlide === 'cover'
        ? 1
        : roundupSlide === 'cta'
          ? slideTotal
          : Number.isFinite(parsedNum) && parsedNum >= 2 && parsedNum <= slideTotal - 1
            ? parsedNum
            : 2;

    const dateLabel = truncateWords(
      searchParams.get('date') || getTodayPolishDate(),
      16
    );

    const rawType = (searchParams.get('type') || 'news').toLowerCase();
    const type: CardType =
      rawType === 'transfer' || rawType === 'match' || rawType === 'pick'
        ? rawType
        : 'news';
    const palette = getAccentPalette(type);

    const title = truncateWords(
      searchParams.get('title') || 'VeloGoal — Najważniejsze wiadomości piłkarskie',
      110
    );
    const subtitle = truncateWords(searchParams.get('subtitle') || '', 155);
    const badge = truncateWords(searchParams.get('badge') || palette.defaultBadge, 26);
    const club = truncateWords(searchParams.get('club') || 'VELOGOAL', 34);
    const handle = normalizeHandle(searchParams.get('handle') || '@velogoal3k');
    const question = truncateWords(
      searchParams.get('question') || palette.defaultQuestion,
      135
    );
    const rawPoints = searchParams.get('points') || '';
    const points = buildCleanSlidePoints(rawPoints.split('|'), 105);
    const rawImg = searchParams.get('img') || '';

    let sharpModule: (typeof import('sharp'))['default'] | null = null;
    try {
      sharpModule = (await import('sharp')).default;
    } catch (sharpErr) {
      console.error('[api/og] sharp unavailable:', sharpErr);
    }

    // Fetch real photo for cover/news slides (skip CTA slide)
    const shouldFetchPhoto =
      Boolean(rawImg) &&
      (mode === 'roundup' ? roundupSlide !== 'cta' : slide !== 3);
    const photoVariant: 'cover' | 'darkened' =
      mode === 'standard' && slide === 2 ? 'darkened' : 'cover';
    const imageDataUri = shouldFetchPhoto
      ? await fetchRealPhotoDataUri(rawImg, sharpModule, photoVariant)
      : null;

    const renderParams: SlideRenderParams = {
      mode,
      slide,
      roundupSlide,
      slideNum,
      slideTotal,
      dateLabel,
      title,
      subtitle,
      points,
      question,
      badge,
      club,
      type,
      handle,
      imageDataUri,
    };

    let pngBuffer: Buffer | null = null;
    try {
      const { ImageResponse } = await import('@vercel/og');
      try {
        const imageResponse = new ImageResponse(
          buildCardVNode(renderParams) as never,
          { width: WIDTH, height: HEIGHT }
        );
        pngBuffer = Buffer.from(await imageResponse.arrayBuffer());
      } catch (primaryErr) {
        console.error('[api/og] ImageResponse with photo failed:', primaryErr);
        const fallbackResponse = new ImageResponse(
          buildCardVNode({ ...renderParams, imageDataUri: null }) as never,
          { width: WIDTH, height: HEIGHT }
        );
        pngBuffer = Buffer.from(await fallbackResponse.arrayBuffer());
      }
    } catch (ogErr) {
      console.error('[api/og] @vercel/og unavailable:', ogErr);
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
      const svg = buildFallbackCardSvg(renderParams);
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
        error: 'Nie udało się wygenerować grafiki OG.',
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
