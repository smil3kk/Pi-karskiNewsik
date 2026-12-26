import { resolveBestPhotoDataUri } from './_lib/photoResolver.js';
import { fitCleanText, truncateWords } from './_lib/translatePl.js';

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

function isTikTokHandle(handle: string): boolean {
  return handle.trim().toLowerCase() === 'velogoal6';
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function getAccentPalette(
  type: CardType,
  customAccent?: string
): {
  accent: string;
  glow: string;
  badgeBg: string;
  badgeBorder: string;
  defaultBadge: string;
  defaultQuestion: string;
} {
  const validCustom =
    customAccent && /^#[0-9a-f]{6}$/i.test(customAccent.trim())
      ? customAccent.trim()
      : '';

  if (type === 'transfer') {
    const accent = validCustom || '#FFB340';
    return {
      accent,
      glow: hexToRgba(accent, 0.3),
      badgeBg: hexToRgba(accent, 0.22),
      badgeBorder: hexToRgba(accent, 0.62),
      defaultBadge: 'TRANSFER',
      defaultQuestion: 'Dobra decyzja czy ryzykowny transfer? Daj znać w komentarzu!',
    };
  }
  if (type === 'match' || type === 'pick') {
    const accent = validCustom || '#30D158';
    return {
      accent,
      glow: hexToRgba(accent, 0.28),
      badgeBg: hexToRgba(accent, 0.2),
      badgeBorder: hexToRgba(accent, 0.6),
      defaultBadge: 'MECZ DNIA · ANALIZA',
      defaultQuestion: 'Jaki wynik obstawiasz w tym spotkaniu? Pisz w komentarzu!',
    };
  }
  const accent = validCustom || '#0A84FF';
  return {
    accent,
    glow: hexToRgba(accent, 0.32),
    badgeBg: hexToRgba(accent, 0.22),
    badgeBorder: hexToRgba(accent, 0.62),
    defaultBadge: 'PILNE · WIADOMOŚĆ',
    defaultQuestion: 'Co o tym sądzisz? Napisz swoją opinię w komentarzu!',
  };
}

/**
 * Dynamic headline sizing engine (ZERO cut-off guarantee).
 */
function getHeadlineFontSize(text: string): number {
  const len = text.trim().length;
  if (len <= 42) return 64;
  if (len <= 72) return 54;
  if (len <= 105) return 46;
  return 40;
}

/**
 * Dynamic Slide 2 editorial body font sizing engine (ZERO cut-off guarantee).
 */
function getSlide2BodyFontSize(text: string): number {
  const len = text.trim().length;
  if (len <= 220) return 34;
  if (len <= 340) return 29;
  return 25;
}

interface SlideRenderParams {
  mode: RenderMode;
  slide: SlideNum;
  roundupSlide: RoundupSlide;
  slideNum: number;
  slideTotal: number;
  dateLabel: string;
  title: string;
  description: string;
  sourceName: string;
  question: string;
  badge: string;
  club: string;
  accentHex?: string;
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
      padding: '68px 72px 0 72px',
    },
    [
      el('div', { display: 'flex', flexDirection: 'row', alignItems: 'center' }, [
        el('div', {
          width: 12,
          height: 46,
          borderRadius: 6,
          backgroundColor: palette.accent,
          marginRight: 16,
          display: 'flex',
        }),
        el('div', { display: 'flex', flexDirection: 'column' }, [
          el(
            'div',
            {
              display: 'flex',
              fontSize: 36,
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
              fontSize: 15,
              fontWeight: 600,
              letterSpacing: 2.4,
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
            padding: '10px 20px',
            borderRadius: 999,
            backgroundColor: palette.badgeBg,
            border: `2px solid ${palette.badgeBorder}`,
            fontSize: 19,
            fontWeight: 800,
            letterSpacing: 1.4,
            color: '#FFFFFF',
            marginRight: 12,
          },
          fitCleanText(badge, 24).toUpperCase()
        ),
        el(
          'div',
          {
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '10px 18px',
            borderRadius: 999,
            backgroundColor: 'rgba(8,10,18,0.72)',
            border: '1.5px solid rgba(255,255,255,0.22)',
            fontSize: 20,
            fontWeight: 800,
            color: '#FFFFFF',
          },
          counterLabel
        ),
      ]),
    ]
  );
}

function buildBottomBar(handle: string, swipeLabel: string, extraNote?: string): VNode {
  return el(
    'div',
    {
      position: 'relative',
      display: 'flex',
      flexDirection: 'column',
      padding: '0 72px 64px 72px',
    },
    [
      extraNote
        ? el(
            'div',
            {
              display: 'flex',
              fontSize: 17,
              fontWeight: 600,
              color: 'rgba(255,255,255,0.56)',
              marginBottom: 14,
            },
            extraNote
          )
        : null,
      el(
        'div',
        {
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '18px 26px',
          borderRadius: 24,
          backgroundColor: 'rgba(10,14,24,0.82)',
          border: '1.5px solid rgba(255,255,255,0.16)',
        },
        [
          el(
            'div',
            {
              display: 'flex',
              fontSize: 26,
              fontWeight: 800,
              color: '#FFFFFF',
            },
            handle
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
              fontSize: 21,
              fontWeight: 700,
              color: '#FFFFFF',
            },
            swipeLabel
          ),
        ]
      ),
    ]
  );
}

/**
 * SLIDE 1 — Clean, punchy cover with full-bleed HD photo & ZERO cluttering paragraph.
 */
function buildSlide1VNode(params: SlideRenderParams): VNode {
  const palette = getAccentPalette(params.type, params.accentHex);
  const headline = fitCleanText(params.title, 128);
  const titleFontSize = getHeadlineFontSize(headline);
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
              objectPosition: '50% 20%',
            },
            undefined,
            { src: params.imageDataUri, width: WIDTH, height: HEIGHT }
          )
        : null,
      // Smooth multi-stop dark bottom vignette keeping upper player photo crisp
      el('div', {
        position: 'absolute',
        top: 0,
        left: 0,
        width: WIDTH,
        height: HEIGHT,
        display: 'flex',
        backgroundImage: params.imageDataUri
          ? 'linear-gradient(180deg, rgba(4,6,12,0.64) 0%, rgba(4,6,12,0.14) 26%, rgba(4,6,12,0.34) 50%, rgba(4,6,12,0.88) 74%, rgba(3,5,10,0.98) 100%)'
          : 'linear-gradient(180deg, rgba(5,7,13,0.42) 0%, rgba(5,7,13,0.74) 65%, rgba(4,6,11,0.98) 100%)',
      }),
      // Outer subtle editorial frame
      el('div', {
        position: 'absolute',
        top: 28,
        left: 28,
        right: 28,
        bottom: 28,
        borderRadius: 34,
        border: '2px solid rgba(255,255,255,0.13)',
        display: 'flex',
      }),
      buildTopBar('1/3', params.badge, palette),
      // Main Cover Headline Block (clean, no long body paragraph on Slide 1)
      el(
        'div',
        {
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'flex-end',
          padding: '0 72px',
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
                      backgroundColor: 'rgba(10,14,24,0.80)',
                      border: `1.5px solid ${palette.badgeBorder}`,
                      fontSize: 22,
                      fontWeight: 800,
                      letterSpacing: 1.5,
                      color: palette.accent,
                    },
                    fitCleanText(params.club, 32).toUpperCase()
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
              lineHeight: 1.18,
              letterSpacing: -1.1,
              color: '#FFFFFF',
              marginBottom: 26,
            },
            headline
          ),
          el('div', {
            width: 144,
            height: 8,
            borderRadius: 4,
            backgroundColor: palette.accent,
            display: 'flex',
          }),
        ]
      ),
      buildBottomBar(
        params.handle,
        'Przesuń po opis →',
        isMatchCard ? '18+ | Analiza ma charakter wyłącznie statystyczny' : undefined
      ),
    ]
  );
}

/**
 * SLIDE 2 — Editorial Polish story card with FULL description (ZERO generic filler bullets).
 */
function buildSlide2VNode(params: SlideRenderParams): VNode {
  const palette = getAccentPalette(params.type, params.accentHex);
  const headline = fitCleanText(params.title, 118);
  const cardHeadlineSize = headline.length <= 52 ? 42 : headline.length <= 84 ? 37 : 33;

  const cleanDescription = fitCleanText(
    params.description ||
      params.title ||
      'Najważniejsze informacje i pełne szczegóły znajdziesz w serwisie VeloGoal.',
    460
  );
  const bodyFontSize = getSlide2BodyFontSize(cleanDescription);
  const kickerLabel =
    params.club && params.club.toUpperCase() !== 'VELOGOAL'
      ? `SZCZEGÓŁY · ${fitCleanText(params.club, 26).toUpperCase()}`
      : 'SZCZEGÓŁY';
  const metaFooter = params.sourceName
    ? `Źródło: ${fitCleanText(params.sourceName, 36)} · ${params.dateLabel}`
    : `VeloGoal · ${params.dateLabel}`;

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
      backgroundImage: `radial-gradient(circle at 80% 18%, ${palette.glow} 0%, rgba(6,8,15,0) 56%), linear-gradient(160deg, #0B1224 0%, #070A13 52%, #040509 100%)`,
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
              objectPosition: '50% 20%',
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
        backgroundImage:
          'linear-gradient(180deg, rgba(6,9,18,0.80) 0%, rgba(6,9,18,0.74) 48%, rgba(4,6,12,0.95) 100%)',
      }),
      el('div', {
        position: 'absolute',
        top: 28,
        left: 28,
        right: 28,
        bottom: 28,
        borderRadius: 34,
        border: '2px solid rgba(255,255,255,0.12)',
        display: 'flex',
      }),
      buildTopBar('2/3', params.badge, palette),
      // Main Frosted Dark Editorial Card
      el(
        'div',
        {
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          padding: '32px 72px',
          flex: 1,
        },
        [
          el(
            'div',
            {
              display: 'flex',
              flexDirection: 'column',
              borderRadius: 32,
              backgroundColor: 'rgba(10, 14, 26, 0.86)',
              border: '1.5px solid rgba(255, 255, 255, 0.14)',
              overflow: 'hidden',
            },
            [
              // Subtle club-color top accent line
              el('div', {
                width: '100%',
                height: 8,
                backgroundColor: palette.accent,
                display: 'flex',
              }),
              el(
                'div',
                {
                  display: 'flex',
                  flexDirection: 'column',
                  padding: '44px 48px 38px 48px',
                },
                [
                  // 1. Small uppercase kicker
                  el(
                    'div',
                    {
                      display: 'flex',
                      fontSize: 21,
                      fontWeight: 800,
                      letterSpacing: 2.2,
                      color: palette.accent,
                      marginBottom: 18,
                    },
                    kickerLabel
                  ),
                  // 2. Crisp Polish headline
                  el(
                    'div',
                    {
                      display: 'flex',
                      fontSize: cardHeadlineSize,
                      fontWeight: 800,
                      lineHeight: 1.18,
                      letterSpacing: -0.7,
                      color: '#FFFFFF',
                      marginBottom: 28,
                    },
                    headline
                  ),
                  el('div', {
                    width: 96,
                    height: 5,
                    borderRadius: 3,
                    backgroundColor: palette.accent,
                    marginBottom: 30,
                    display: 'flex',
                  }),
                  // 3. Full, clean Polish editorial description
                  el(
                    'div',
                    {
                      display: 'flex',
                      fontSize: bodyFontSize,
                      fontWeight: 500,
                      lineHeight: 1.45,
                      color: '#E2E8F0',
                      marginBottom: 36,
                    },
                    cleanDescription
                  ),
                  // 4. Subtle compact metadata footer inside the card
                  el(
                    'div',
                    {
                      display: 'flex',
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingTop: 22,
                      borderTop: '1px solid rgba(255, 255, 255, 0.11)',
                      fontSize: 20,
                      fontWeight: 600,
                      color: 'rgba(203, 213, 225, 0.72)',
                    },
                    [
                      el('div', { display: 'flex' }, metaFooter),
                      el('div', { display: 'flex', color: 'rgba(255,255,255,0.5)' }, 'velogoal.vercel.app'),
                    ]
                  ),
                ]
              ),
            ]
          ),
        ]
      ),
      buildBottomBar(params.handle, 'Przesuń po pytanie →'),
    ]
  );
}

/**
 * SLIDE 3 — Discussion question & clean platform-aware CTA.
 */
function buildSlide3VNode(params: SlideRenderParams): VNode {
  const palette = getAccentPalette(params.type, params.accentHex);
  const question = fitCleanText(params.question || palette.defaultQuestion, 130);
  const questionFontSize = getHeadlineFontSize(question);
  const isMatchCard = params.type === 'match' || params.type === 'pick';
  const tiktokMode = isTikTokHandle(params.handle);
  const ctaPrimary = tiktokMode
    ? 'Szukaj na TikToku: velogoal6'
    : `Obserwuj ${params.handle}`;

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
        top: 28,
        left: 28,
        right: 28,
        bottom: 28,
        borderRadius: 34,
        border: '2px solid rgba(255,255,255,0.12)',
        display: 'flex',
      }),
      buildTopBar('3/3', 'DYSKUSJA', palette),
      el(
        'div',
        {
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          padding: '0 72px',
          marginTop: 56,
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
              marginBottom: 24,
            },
            'CO O TYM SĄDZISZ?'
          ),
          el(
            'div',
            {
              display: 'flex',
              fontSize: questionFontSize,
              fontWeight: 800,
              lineHeight: 1.18,
              letterSpacing: -1,
              color: '#FFFFFF',
              marginBottom: 32,
            },
            question
          ),
          el('div', {
            width: 144,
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
          padding: '0 72px 64px 72px',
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
              marginBottom: isMatchCard ? 18 : 0,
            },
            [
              el(
                'div',
                {
                  display: 'flex',
                  fontSize: 42,
                  fontWeight: 800,
                  color: '#FFFFFF',
                  marginBottom: 14,
                },
                ctaPrimary
              ),
              el(
                'div',
                {
                  display: 'flex',
                  fontSize: 27,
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
  const palette = getAccentPalette('news', params.accentHex);
  const teaser =
    params.title &&
    params.title !== 'VeloGoal — Najważniejsze wiadomości piłkarskie'
      ? fitCleanText(params.title, 90)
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
              objectPosition: '50% 20%',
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
          ? 'linear-gradient(180deg, rgba(4,6,12,0.68) 0%, rgba(4,6,12,0.20) 28%, rgba(4,6,12,0.54) 52%, rgba(4,6,12,0.92) 76%, rgba(3,5,10,0.99) 100%)'
          : 'linear-gradient(180deg, rgba(5,7,13,0.45) 0%, rgba(5,7,13,0.78) 65%, rgba(4,6,11,0.98) 100%)',
      }),
      el('div', {
        position: 'absolute',
        top: 28,
        left: 28,
        right: 28,
        bottom: 28,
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
          padding: '0 72px',
          marginTop: 'auto',
          marginBottom: 40,
        },
        [
          el(
            'div',
            { display: 'flex', flexDirection: 'row', marginBottom: 24 },
            [
              el(
                'div',
                {
                  display: 'flex',
                  padding: '12px 26px',
                  borderRadius: 999,
                  backgroundColor: 'rgba(10, 132, 255, 0.24)',
                  border: '2px solid rgba(10, 132, 255, 0.70)',
                  fontSize: 23,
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
              fontSize: 68,
              fontWeight: 800,
              lineHeight: 1.12,
              letterSpacing: -1.3,
              color: '#FFFFFF',
              marginBottom: 24,
            },
            'PIŁKARSKIE PODSUMOWANIE DNIA'
          ),
          el('div', {
            width: 152,
            height: 8,
            borderRadius: 4,
            backgroundColor: palette.accent,
            marginBottom: 24,
            display: 'flex',
          }),
          el(
            'div',
            {
              display: 'flex',
              fontSize: 29,
              fontWeight: 600,
              lineHeight: 1.4,
              color: '#E2E8F0',
            },
            teaser
              ? `W numerze: ${teaser}`
              : `Najgłośniejsze wiadomości i transfery · ${params.dateLabel}`
          ),
        ]
      ),
      buildBottomBar(params.handle, 'Przesuń →'),
    ]
  );
}

function buildRoundupNewsVNode(params: SlideRenderParams): VNode {
  const isTransferBadge = /transfer/i.test(params.badge);
  const palette = getAccentPalette(isTransferBadge ? 'transfer' : 'news', params.accentHex);
  const headline = fitCleanText(params.title, 112);
  const summary = fitCleanText(params.description, 220);
  const titleFontSize = getHeadlineFontSize(headline);
  const summaryFontSize = summary.length > 150 ? 27 : 30;
  const counter = `${params.slideNum}/${params.slideTotal}`;
  const topBadge = fitCleanText(
    params.badge || `TEMAT #${Math.max(1, params.slideNum - 1)}`,
    24
  );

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
              objectPosition: '50% 20%',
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
          ? 'linear-gradient(180deg, rgba(4,6,12,0.62) 0%, rgba(4,6,12,0.16) 28%, rgba(4,6,12,0.52) 50%, rgba(4,6,12,0.92) 74%, rgba(3,5,10,0.99) 100%)'
          : 'linear-gradient(180deg, rgba(5,7,13,0.45) 0%, rgba(5,7,13,0.75) 65%, rgba(4,6,11,0.98) 100%)',
      }),
      el('div', {
        position: 'absolute',
        top: 28,
        left: 28,
        right: 28,
        bottom: 28,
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
          padding: '0 72px',
          marginTop: 'auto',
          marginBottom: 36,
        },
        [
          params.club
            ? el(
                'div',
                { display: 'flex', flexDirection: 'row', marginBottom: 20 },
                [
                  el(
                    'div',
                    {
                      display: 'flex',
                      padding: '10px 22px',
                      borderRadius: 999,
                      backgroundColor: 'rgba(10,14,24,0.80)',
                      border: `1.5px solid ${palette.badgeBorder}`,
                      fontSize: 22,
                      fontWeight: 800,
                      letterSpacing: 1.4,
                      color: palette.accent,
                    },
                    fitCleanText(params.club, 32).toUpperCase()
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
              lineHeight: 1.18,
              letterSpacing: -1,
              color: '#FFFFFF',
              marginBottom: 22,
            },
            headline
          ),
          el('div', {
            width: 140,
            height: 8,
            borderRadius: 4,
            backgroundColor: palette.accent,
            marginBottom: 22,
            display: 'flex',
          }),
          summary
            ? el(
                'div',
                {
                  display: 'flex',
                  fontSize: summaryFontSize,
                  fontWeight: 500,
                  lineHeight: 1.45,
                  color: '#E2E8F0',
                },
                summary
              )
            : null,
        ]
      ),
      buildBottomBar(params.handle, 'Przesuń →'),
    ]
  );
}

function buildRoundupCtaVNode(params: SlideRenderParams): VNode {
  const palette = getAccentPalette('news', params.accentHex);
  const counter = `${params.slideTotal}/${params.slideTotal}`;
  const tiktokMode = isTikTokHandle(params.handle);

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
        top: 28,
        left: 28,
        right: 28,
        bottom: 28,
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
          padding: '0 72px',
          marginTop: 52,
        },
        [
          el(
            'div',
            {
              display: 'flex',
              fontSize: 25,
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
              fontSize: 62,
              fontWeight: 800,
              lineHeight: 1.18,
              letterSpacing: -1.1,
              color: '#FFFFFF',
              marginBottom: 32,
            },
            'Który temat najmocniejszy? Daj znać w komentarzu!'
          ),
          el('div', {
            width: 148,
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
          padding: '0 72px 64px 72px',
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
                  fontSize: 42,
                  fontWeight: 800,
                  color: '#FFFFFF',
                  marginBottom: 16,
                },
                tiktokMode ? 'Szukaj na TikToku: velogoal6' : `Obserwuj ${params.handle}`
              ),
              !tiktokMode
                ? el(
                    'div',
                    {
                      display: 'flex',
                      fontSize: 29,
                      fontWeight: 700,
                      color: '#F1F5F9',
                      marginBottom: 12,
                    },
                    'TikTok: velogoal6'
                  )
                : null,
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
  const palette = getAccentPalette(params.type, params.accentHex);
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
    : params.slide === 3
      ? params.question || palette.defaultQuestion
      : params.title;
  const body = isRoundup
    ? params.roundupSlide === 'cover'
      ? `${params.dateLabel} · 3 najważniejsze tematy dnia`
      : params.roundupSlide === 'cta'
        ? `Obserwuj ${params.handle} · TikTok: velogoal6 · velogoal.vercel.app`
        : params.description
    : params.slide === 2
      ? params.description
      : params.slide === 3
        ? `Więcej na żywo: velogoal.vercel.app`
        : '';

  const titleLines = wrapTextLines(fitCleanText(headline, 120), 26, 4);
  const bodyLines = body ? wrapTextLines(fitCleanText(body, 280), 42, 6) : [];

  const titleSvg = titleLines
    .map(
      (line, idx) =>
        `<text x="76" y="${540 + idx * 70}" fill="#FFFFFF" font-family="DejaVu Sans, Arial, sans-serif" font-size="52" font-weight="700">${escapeXml(line)}</text>`
    )
    .join('\n');

  const bodyStartY = 540 + titleLines.length * 70 + 48;
  const bodySvg = bodyLines
    .map(
      (line, idx) =>
        `<text x="76" y="${bodyStartY + idx * 46}" fill="#CBD5E1" font-family="DejaVu Sans, Arial, sans-serif" font-size="29" font-weight="400">${escapeXml(line)}</text>`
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
  <rect x="28" y="28" width="${WIDTH - 56}" height="${HEIGHT - 56}" rx="34" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="2"/>
  <rect x="76" y="76" width="12" height="48" rx="6" fill="${palette.accent}"/>
  <text x="108" y="112" fill="#FFFFFF" font-family="DejaVu Sans, Arial, sans-serif" font-size="36" font-weight="700">VELOGOAL</text>
  <text x="972" y="112" text-anchor="end" fill="#FFFFFF" font-family="DejaVu Sans, Arial, sans-serif" font-size="22" font-weight="700">${escapeXml(counterLabel)}</text>
  <text x="76" y="464" fill="${palette.accent}" font-family="DejaVu Sans, Arial, sans-serif" font-size="24" font-weight="700">${escapeXml(params.club.toUpperCase())}</text>
  ${titleSvg}
  <rect x="76" y="${bodyStartY - 38}" width="140" height="8" rx="4" fill="${palette.accent}"/>
  ${bodySvg}
  <rect x="76" y="1198" width="${WIDTH - 152}" height="82" rx="24" fill="rgba(255,255,255,0.07)" stroke="rgba(255,255,255,0.14)" stroke-width="1.5"/>
  <text x="108" y="1248" fill="#FFFFFF" font-family="DejaVu Sans, Arial, sans-serif" font-size="26" font-weight="700">${escapeXml(params.handle)}</text>
  <text x="972" y="1248" text-anchor="end" fill="#94A3B8" font-family="DejaVu Sans, Arial, sans-serif" font-size="22" font-weight="600">velogoal.vercel.app</text>
</svg>`;
}

const STORY_HEIGHT = 1920;

interface MatchStoryParams {
  home: string;
  away: string;
  homeScore: string;
  awayScore: string;
  competition: string;
  status: string;
  isLive: boolean;
  cupDetail: string;
  homeColor: string;
  awayColor: string;
  dateLabel: string;
}

function getStoryTeamFontSize(name: string): number {
  const len = name.trim().length;
  if (len <= 14) return 60;
  if (len <= 22) return 50;
  return 42;
}

function buildMatchStoryVNode(p: MatchStoryParams): VNode {
  const homeGlow = hexToRgba(p.homeColor, 0.28);
  const awayGlow = hexToRgba(p.awayColor, 0.28);
  const homeFontSize = getStoryTeamFontSize(p.home);
  const awayFontSize = getStoryTeamFontSize(p.away);

  return el(
    'div',
    {
      width: WIDTH,
      height: STORY_HEIGHT,
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'space-between',
      position: 'relative',
      overflow: 'hidden',
      backgroundColor: '#05070D',
      backgroundImage: `radial-gradient(circle at 18% 24%, ${homeGlow} 0%, rgba(5,7,13,0) 54%), radial-gradient(circle at 82% 74%, ${awayGlow} 0%, rgba(5,7,13,0) 54%), linear-gradient(170deg, #0D1426 0%, #060912 48%, #04050A 100%)`,
      color: '#FFFFFF',
      fontFamily: 'sans-serif',
      padding: '150px 64px 150px 64px',
    },
    [
      el('div', {
        position: 'absolute',
        top: 32,
        left: 32,
        right: 32,
        bottom: 32,
        borderRadius: 42,
        border: '2px solid rgba(255,255,255,0.11)',
        display: 'flex',
      }),
      // Top brand + competition pill
      el(
        'div',
        {
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 24,
        },
        [
          el(
            'div',
            {
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              gap: 16,
            },
            [
              el('div', {
                width: 12,
                height: 44,
                borderRadius: 6,
                backgroundColor: '#0A84FF',
                display: 'flex',
              }),
              el(
                'div',
                {
                  display: 'flex',
                  fontSize: 40,
                  fontWeight: 900,
                  letterSpacing: 3.4,
                  color: '#FFFFFF',
                },
                'VELOGOAL'
              ),
            ]
          ),
          el(
            'div',
            {
              display: 'flex',
              padding: '14px 32px',
              borderRadius: 999,
              backgroundColor: 'rgba(255,255,255,0.08)',
              border: '2px solid rgba(255,255,255,0.16)',
              fontSize: 26,
              fontWeight: 800,
              letterSpacing: 1.6,
              color: '#E2E8F0',
              textTransform: 'uppercase',
            },
            p.competition
          ),
        ]
      ),
      // Centerpiece Match Result Glass Card
      el(
        'div',
        {
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          padding: '64px 54px',
          borderRadius: 44,
          backgroundColor: 'rgba(10, 14, 24, 0.84)',
          border: '2px solid rgba(255,255,255,0.14)',
          overflow: 'hidden',
        },
        [
          // Dual club-color top gradient hairline
          el('div', {
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: 8,
            display: 'flex',
            backgroundImage: `linear-gradient(90deg, ${p.homeColor} 0%, rgba(255,255,255,0.25) 50%, ${p.awayColor} 100%)`,
          }),
          // Status pill (KONIEC or NA ŻYWO)
          el(
            'div',
            {
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              padding: '12px 28px',
              borderRadius: 999,
              backgroundColor: p.isLive
                ? 'rgba(255, 55, 95, 0.22)'
                : 'rgba(255, 255, 255, 0.08)',
              border: p.isLive
                ? '2px solid rgba(255, 55, 95, 0.65)'
                : '2px solid rgba(255, 255, 255, 0.16)',
              fontSize: 24,
              fontWeight: 800,
              letterSpacing: 2,
              color: p.isLive ? '#FF6482' : '#CBD5E1',
              marginBottom: 48,
            },
            [
              p.isLive
                ? el('div', {
                    width: 14,
                    height: 14,
                    borderRadius: 999,
                    backgroundColor: '#FF375F',
                    display: 'flex',
                  })
                : null,
              el('span', { display: 'flex' }, p.status.toUpperCase()),
            ]
          ),
          // Home team
          el(
            'div',
            {
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              marginBottom: 34,
            },
            [
              el(
                'div',
                {
                  display: 'flex',
                  fontSize: homeFontSize,
                  fontWeight: 900,
                  letterSpacing: -1,
                  color: '#FFFFFF',
                  textAlign: 'center',
                  lineHeight: 1.15,
                },
                p.home
              ),
              el('div', {
                width: 96,
                height: 6,
                borderRadius: 3,
                backgroundColor: p.homeColor,
                marginTop: 16,
                display: 'flex',
              }),
            ]
          ),
          // Massive Crisp Score
          el(
            'div',
            {
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 34,
              padding: '28px 64px',
              borderRadius: 34,
              backgroundColor: 'rgba(255,255,255,0.06)',
              border: '2px solid rgba(255,255,255,0.12)',
              marginBottom: p.cupDetail ? 22 : 34,
            },
            [
              el(
                'div',
                {
                  display: 'flex',
                  fontSize: 152,
                  fontWeight: 900,
                  lineHeight: 1,
                  letterSpacing: -4,
                  color: '#FFFFFF',
                },
                p.homeScore
              ),
              el(
                'div',
                {
                  display: 'flex',
                  fontSize: 112,
                  fontWeight: 700,
                  lineHeight: 1,
                  color: 'rgba(255,255,255,0.42)',
                },
                ':'
              ),
              el(
                'div',
                {
                  display: 'flex',
                  fontSize: 152,
                  fontWeight: 900,
                  lineHeight: 1,
                  letterSpacing: -4,
                  color: '#FFFFFF',
                },
                p.awayScore
              ),
            ]
          ),
          p.cupDetail
            ? el(
                'div',
                {
                  display: 'flex',
                  padding: '8px 24px',
                  borderRadius: 999,
                  backgroundColor: 'rgba(255, 179, 64, 0.18)',
                  border: '1.5px solid rgba(255, 179, 64, 0.5)',
                  fontSize: 24,
                  fontWeight: 800,
                  color: '#FFB340',
                  marginBottom: 30,
                },
                p.cupDetail
              )
            : null,
          // Away team
          el(
            'div',
            {
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              marginBottom: 40,
            },
            [
              el(
                'div',
                {
                  display: 'flex',
                  fontSize: awayFontSize,
                  fontWeight: 900,
                  letterSpacing: -1,
                  color: '#FFFFFF',
                  textAlign: 'center',
                  lineHeight: 1.15,
                },
                p.away
              ),
              el('div', {
                width: 96,
                height: 6,
                borderRadius: 3,
                backgroundColor: p.awayColor,
                marginTop: 16,
                display: 'flex',
              }),
            ]
          ),
          // Subtle date footer inside card
          el(
            'div',
            {
              display: 'flex',
              fontSize: 23,
              fontWeight: 600,
              color: '#94A3B8',
              letterSpacing: 0.6,
            },
            `WYNIK NA ŻYWO · ${p.dateLabel}`
          ),
        ]
      ),
      // Bottom Brand Footer
      el(
        'div',
        {
          position: 'relative',
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '28px 38px',
          borderRadius: 30,
          backgroundColor: 'rgba(255,255,255,0.06)',
          border: '1.5px solid rgba(255,255,255,0.14)',
        },
        [
          el(
            'div',
            {
              display: 'flex',
              fontSize: 30,
              fontWeight: 800,
              color: '#FFFFFF',
            },
            '@velogoal3k'
          ),
          el(
            'div',
            {
              display: 'flex',
              fontSize: 26,
              fontWeight: 700,
              color: '#5AC8FA',
            },
            'velogoal.vercel.app'
          ),
        ]
      ),
    ]
  );
}

function buildMatchStoryFallbackSvg(p: MatchStoryParams): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${STORY_HEIGHT}" viewBox="0 0 ${WIDTH} ${STORY_HEIGHT}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0.4" y2="1">
      <stop offset="0%" stop-color="#0D1426"/>
      <stop offset="50%" stop-color="#060912"/>
      <stop offset="100%" stop-color="#04050A"/>
    </linearGradient>
    <radialGradient id="g1" cx="18%" cy="24%" r="52%">
      <stop offset="0%" stop-color="${p.homeColor}" stop-opacity="0.30"/>
      <stop offset="100%" stop-color="${p.homeColor}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="g2" cx="82%" cy="74%" r="52%">
      <stop offset="0%" stop-color="${p.awayColor}" stop-opacity="0.30"/>
      <stop offset="100%" stop-color="${p.awayColor}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="${WIDTH}" height="${STORY_HEIGHT}" fill="url(#bg)"/>
  <rect width="${WIDTH}" height="${STORY_HEIGHT}" fill="url(#g1)"/>
  <rect width="${WIDTH}" height="${STORY_HEIGHT}" fill="url(#g2)"/>
  <rect x="32" y="32" width="${WIDTH - 64}" height="${STORY_HEIGHT - 64}" rx="42" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="2"/>
  <text x="540" y="210" text-anchor="middle" fill="#FFFFFF" font-family="DejaVu Sans, Arial, sans-serif" font-size="42" font-weight="800" letter-spacing="3">VELOGOAL</text>
  <text x="540" y="280" text-anchor="middle" fill="#CBD5E1" font-family="DejaVu Sans, Arial, sans-serif" font-size="26" font-weight="700">${escapeXml(p.competition.toUpperCase())}</text>
  <rect x="72" y="540" width="${WIDTH - 144}" height="820" rx="44" fill="rgba(10,14,24,0.86)" stroke="rgba(255,255,255,0.14)" stroke-width="2"/>
  <text x="540" y="640" text-anchor="middle" fill="${p.isLive ? '#FF6482' : '#CBD5E1'}" font-family="DejaVu Sans, Arial, sans-serif" font-size="26" font-weight="800">${escapeXml(p.status.toUpperCase())}</text>
  <text x="540" y="760" text-anchor="middle" fill="#FFFFFF" font-family="DejaVu Sans, Arial, sans-serif" font-size="54" font-weight="800">${escapeXml(p.home)}</text>
  <text x="540" y="960" text-anchor="middle" fill="#FFFFFF" font-family="DejaVu Sans, Arial, sans-serif" font-size="148" font-weight="900">${escapeXml(`${p.homeScore} : ${p.awayScore}`)}</text>
  <text x="540" y="1120" text-anchor="middle" fill="#FFFFFF" font-family="DejaVu Sans, Arial, sans-serif" font-size="54" font-weight="800">${escapeXml(p.away)}</text>
  <text x="540" y="1260" text-anchor="middle" fill="#94A3B8" font-family="DejaVu Sans, Arial, sans-serif" font-size="24" font-weight="600">${escapeXml(p.dateLabel)}</text>
  <rect x="72" y="1670" width="${WIDTH - 144}" height="92" rx="30" fill="rgba(255,255,255,0.06)" stroke="rgba(255,255,255,0.14)" stroke-width="1.5"/>
  <text x="116" y="1726" fill="#FFFFFF" font-family="DejaVu Sans, Arial, sans-serif" font-size="30" font-weight="800">@velogoal3k</text>
  <text x="964" y="1726" text-anchor="end" fill="#5AC8FA" font-family="DejaVu Sans, Arial, sans-serif" font-size="26" font-weight="700">velogoal.vercel.app</text>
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

    const rawMode = (searchParams.get('mode') || '').toLowerCase();

    // Lightweight 1080x1920px (9:16) Instagram Stories Match Result Card
    if (rawMode === 'match-story') {
      const validHex = (raw: string | null, fallback: string) =>
        raw && /^#[0-9a-f]{6}$/i.test(raw.trim()) ? raw.trim() : fallback;
      const statusRaw = fitCleanText(searchParams.get('status') || 'KONIEC', 24);
      const isLive = /żywo|live|'|ht/i.test(statusRaw);
      const storyParams: MatchStoryParams = {
        home: fitCleanText(searchParams.get('home') || 'Gospodarze', 30),
        away: fitCleanText(searchParams.get('away') || 'Goście', 30),
        homeScore: (searchParams.get('homeScore') || '0').trim().slice(0, 4),
        awayScore: (searchParams.get('awayScore') || '0').trim().slice(0, 4),
        competition: fitCleanText(searchParams.get('competition') || 'MECZ DNIA', 34),
        status: statusRaw,
        isLive,
        cupDetail: fitCleanText(searchParams.get('cupDetail') || '', 24),
        homeColor: validHex(searchParams.get('homeColor'), '#0A84FF'),
        awayColor: validHex(searchParams.get('awayColor'), '#FFB340'),
        dateLabel: fitCleanText(searchParams.get('date') || getTodayPolishDate(), 20),
      };

      const storyCache = isLive
        ? 'public, max-age=30, s-maxage=30, stale-while-revalidate=60'
        : 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400';

      try {
        const { ImageResponse } = await import('@vercel/og');
        const imageResponse = new ImageResponse(
          buildMatchStoryVNode(storyParams) as never,
          { width: WIDTH, height: STORY_HEIGHT }
        );
        const pngBuffer = Buffer.from(await imageResponse.arrayBuffer());
        res.setHeader('Content-Type', 'image/png');
        res.setHeader('Content-Length', String(pngBuffer.length));
        res.setHeader('Cache-Control', storyCache);
        res.status(200).send(pngBuffer);
        return;
      } catch (storyErr) {
        console.error('[api/og] match-story @vercel/og fallback:', storyErr);
      }

      const svg = buildMatchStoryFallbackSvg(storyParams);
      try {
        const sharpModule = (await import('sharp')).default;
        const pngBuffer = await sharpModule(Buffer.from(svg))
          .resize(WIDTH, STORY_HEIGHT)
          .png()
          .toBuffer();
        res.setHeader('Content-Type', 'image/png');
        res.setHeader('Content-Length', String(pngBuffer.length));
        res.setHeader('Cache-Control', storyCache);
        res.status(200).send(pngBuffer);
        return;
      } catch {
        res.setHeader('Content-Type', 'image/svg+xml');
        res.setHeader('Cache-Control', storyCache);
        res.status(200).send(svg);
        return;
      }
    }

    const mode: RenderMode = rawMode === 'roundup' ? 'roundup' : 'standard';

    const rawSlide = (searchParams.get('slide') || '1').toLowerCase();
    const slide: SlideNum = rawSlide === '2' ? 2 : rawSlide === '3' ? 3 : 1;
    const roundupSlide: RoundupSlide =
      rawSlide === 'cover' || rawSlide === '1'
        ? 'cover'
        : rawSlide === 'cta' || rawSlide === '5'
          ? 'cta'
          : 'news';

    const parsedTotal = Number.parseInt(searchParams.get('total') || '5', 10);
    const slideTotal =
      Number.isFinite(parsedTotal) && parsedTotal >= 2 && parsedTotal <= 10
        ? parsedTotal
        : 5;
    const parsedNum = Number.parseInt(searchParams.get('num') || '', 10);
    const slideNum =
      roundupSlide === 'cover'
        ? 1
        : roundupSlide === 'cta'
          ? slideTotal
          : Number.isFinite(parsedNum) && parsedNum >= 2 && parsedNum <= slideTotal - 1
            ? parsedNum
            : 2;

    const dateLabel = fitCleanText(
      searchParams.get('date') || getTodayPolishDate(),
      16
    );

    const rawType = (searchParams.get('type') || 'news').toLowerCase();
    const type: CardType =
      rawType === 'transfer' || rawType === 'match' || rawType === 'pick'
        ? rawType
        : 'news';
    const accentHex = (searchParams.get('accent') || '').trim();
    const palette = getAccentPalette(type, accentHex);

    const title = fitCleanText(
      searchParams.get('title') || 'VeloGoal — Najważniejsze wiadomości piłkarskie',
      128
    );
    const rawDescription =
      searchParams.get('description') ||
      searchParams.get('body') ||
      searchParams.get('subtitle') ||
      '';
    const description = fitCleanText(rawDescription, 460);
    const sourceName = fitCleanText(searchParams.get('source') || '', 44);
    const badge = fitCleanText(searchParams.get('badge') || palette.defaultBadge, 24);
    const club = fitCleanText(searchParams.get('club') || 'VELOGOAL', 32);
    const handle = normalizeHandle(searchParams.get('handle') || '@velogoal3k');
    const question = fitCleanText(
      searchParams.get('question') || palette.defaultQuestion,
      130
    );
    const rawImg = searchParams.get('img') || '';
    const rawArticleUrl =
      searchParams.get('articleUrl') || searchParams.get('url') || '';

    let sharpModule: (typeof import('sharp'))['default'] | null = null;
    try {
      sharpModule = (await import('sharp')).default;
    } catch (sharpErr) {
      console.error('[api/og] sharp unavailable:', sharpErr);
    }

    // Fetch HD photo (with thumbnail upscaling + og:image fallback) for cover/news/slide2
    const shouldFetchPhoto =
      (Boolean(rawImg) || Boolean(rawArticleUrl)) &&
      (mode === 'roundup' ? roundupSlide !== 'cta' : slide !== 3);
    const photoVariant: 'cover' | 'darkened' =
      mode === 'standard' && slide === 2 ? 'darkened' : 'cover';

    const imageDataUri = shouldFetchPhoto
      ? await resolveBestPhotoDataUri(rawImg, rawArticleUrl, {
          sharpModule,
          variant: photoVariant,
          width: WIDTH,
          height: HEIGHT,
        })
      : null;

    const renderParams: SlideRenderParams = {
      mode,
      slide,
      roundupSlide,
      slideNum,
      slideTotal,
      dateLabel,
      title,
      description,
      sourceName,
      question,
      badge,
      club,
      accentHex,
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

    const svg = buildFallbackCardSvg(renderParams);
    res.setHeader('Content-Type', 'image/svg+xml');
    res.setHeader('Cache-Control', cacheControl);
    res.status(200).send(svg);
  } catch (err) {
    console.error('[api/og] fatal error:', err);
    res.setHeader('Content-Type', 'application/json');
    res.status(500).send(
      JSON.stringify({
        ok: false,
        error: err instanceof Error ? err.message : 'OG render failed',
      })
    );
  }
}
