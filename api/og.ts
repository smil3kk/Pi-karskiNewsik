import { INSTAGRAM_HANDLE, SITE_DOMAIN, TIKTOK_NAME } from '../config/brand.js';
import { resolveClubAccentHex } from '../src/utils/clubColors.js';
import { stripAllHtml } from './_lib/htmlSanitizer.js';
import {
  MIN_BOX_THUMB_WIDTH,
  MIN_HERO_PHOTO_WIDTH,
  resolveBestPhotoDataUri,
} from './_lib/photoResolver.js';
import { fitCleanText, truncateWords } from './_lib/translatePl.js';

function cleanOgText(raw: string, maxChars: number): string {
  return fitCleanText(stripAllHtml(raw || ''), maxChars).replace(/[<>]/g, '').trim();
}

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
            `${p.isLive ? 'WYNIK NA ŻYWO' : 'WYNIK KOŃCOWY'} · ${p.dateLabel}`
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
  const footerCaption = `${p.isLive ? 'WYNIK NA ŻYWO' : 'WYNIK KOŃCOWY'} · ${p.dateLabel}`;
  const cupDetailSvg = p.cupDetail
    ? `\n  <text x="540" y="1028" text-anchor="middle" fill="#FFB340" font-family="DejaVu Sans, Arial, sans-serif" font-size="28" font-weight="800">${escapeXml(p.cupDetail)}</text>`
    : '';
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
  <text x="540" y="960" text-anchor="middle" fill="#FFFFFF" font-family="DejaVu Sans, Arial, sans-serif" font-size="148" font-weight="900">${escapeXml(`${p.homeScore} : ${p.awayScore}`)}</text>${cupDetailSvg}
  <text x="540" y="1120" text-anchor="middle" fill="#FFFFFF" font-family="DejaVu Sans, Arial, sans-serif" font-size="54" font-weight="800">${escapeXml(p.away)}</text>
  <text x="540" y="1260" text-anchor="middle" fill="#94A3B8" font-family="DejaVu Sans, Arial, sans-serif" font-size="24" font-weight="600">${escapeXml(footerCaption)}</text>
  <rect x="72" y="1670" width="${WIDTH - 144}" height="92" rx="30" fill="rgba(255,255,255,0.06)" stroke="rgba(255,255,255,0.14)" stroke-width="1.5"/>
  <text x="116" y="1726" fill="#FFFFFF" font-family="DejaVu Sans, Arial, sans-serif" font-size="30" font-weight="800">@velogoal3k</text>
  <text x="964" y="1726" text-anchor="end" fill="#5AC8FA" font-family="DejaVu Sans, Arial, sans-serif" font-size="26" font-weight="700">velogoal.vercel.app</text>
</svg>`;
}

// ============================================================================
// FLAGSHIP 4-SLIDE DAILY ROUNDUP ENGINE (mode=daily4, 1080x1350px 4:5)
// ============================================================================

const DAILY4_BG = '#080B12';
const DAILY4_THUMB_TIMEOUT_MS = 2500;
const DAILY4_THUMB_WIDTH = 210;
const DAILY4_THUMB_HEIGHT = 240;

type Daily4SlideNum = 1 | 2 | 3 | 4;

interface Daily4BoxItemInput {
  title: string;
  description: string;
  club: string;
  img?: string;
  articleUrl?: string;
  accent?: string;
}

interface Daily4BoxItemResolved extends Daily4BoxItemInput {
  numberLabel: string;
  accentHex: string;
  imageDataUri: string | null;
}

interface Daily4RenderParams {
  slide: Daily4SlideNum;
  dateLabel: string;
  handle: string;
  // Slide 1 (Hero #1)
  heroTitle: string;
  heroSub: string;
  heroClub: string;
  heroBadge: string;
  heroAccentHex: string;
  heroImageDataUri: string | null;
  // Slides 2 & 3 (3 stacked boxes: #2-#4 or #5-#7)
  items: Daily4BoxItemResolved[];
}

function svgEl(
  type: string,
  attrs: Record<string, string | number>,
  children?: Array<VNode | null | undefined>
): VNode {
  const filtered = Array.isArray(children)
    ? children.filter((c): c is VNode => c !== null && c !== undefined)
    : undefined;
  return {
    type,
    props: {
      ...attrs,
      ...(filtered !== undefined ? { children: filtered } : {}),
    },
  };
}

function buildFlameIcon(size = 20): VNode {
  return svgEl(
    'svg',
    { width: size, height: size, viewBox: '0 0 24 24', fill: 'none' },
    [
      svgEl('path', {
        d: 'M12.3 2.2C12.3 2.2 17.8 6.4 17.8 12.2C17.8 15.8 15.2 18.8 12 18.8C8.8 18.8 6.2 15.8 6.2 12.2C6.2 10.1 7.2 8.2 8.6 6.8C8.6 8.3 9.4 9.5 10.6 9.8C10.2 7.2 10.9 4.4 12.3 2.2Z',
        fill: '#FF9F0A',
      }),
      svgEl('path', {
        d: 'M12.1 10.6C12.1 10.6 14.8 12.6 14.8 15.2C14.8 17.1 13.5 18.6 12 18.6C10.5 18.6 9.2 17.1 9.2 15.2C9.2 13.5 10.5 11.8 12.1 10.6Z',
        fill: '#FFE58F',
      }),
    ]
  );
}

function buildGlobeIcon(size = 34): VNode {
  return svgEl(
    'svg',
    { width: size, height: size, viewBox: '0 0 24 24', fill: 'none' },
    [
      svgEl('circle', { cx: 12, cy: 12, r: 9.5, stroke: '#38BDF8', strokeWidth: 2 }),
      svgEl('path', {
        d: 'M12 2.5C9.5 5.2 8.2 8.5 8.2 12C8.2 15.5 9.5 18.8 12 21.5C14.5 18.8 15.8 15.5 15.8 12C15.8 8.5 14.5 5.2 12 2.5Z',
        stroke: '#38BDF8',
        strokeWidth: 1.8,
      }),
      svgEl('path', { d: 'M3.2 9.2H20.8M3.2 14.8H20.8', stroke: '#38BDF8', strokeWidth: 1.8 }),
    ]
  );
}

function buildInstagramIcon(size = 34): VNode {
  return svgEl(
    'svg',
    { width: size, height: size, viewBox: '0 0 24 24', fill: 'none' },
    [
      svgEl('rect', {
        x: 3,
        y: 3,
        width: 18,
        height: 18,
        rx: 5.5,
        stroke: '#F472B6',
        strokeWidth: 2,
      }),
      svgEl('circle', { cx: 12, cy: 12, r: 4.2, stroke: '#F472B6', strokeWidth: 2 }),
      svgEl('circle', { cx: 17.4, cy: 6.6, r: 1.2, fill: '#F472B6' }),
    ]
  );
}

function buildMusicIcon(size = 34): VNode {
  return svgEl(
    'svg',
    { width: size, height: size, viewBox: '0 0 24 24', fill: 'none' },
    [
      svgEl('path', {
        d: 'M9 18V6.2L19 4V15.8',
        stroke: '#34D399',
        strokeWidth: 2.1,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
      }),
      svgEl('circle', { cx: 6.5, cy: 18, r: 2.6, stroke: '#34D399', strokeWidth: 2 }),
      svgEl('circle', { cx: 16.5, cy: 16, r: 2.6, stroke: '#34D399', strokeWidth: 2 }),
    ]
  );
}

function buildArrowDownCircleIcon(size = 28): VNode {
  return svgEl(
    'svg',
    { width: size, height: size, viewBox: '0 0 24 24', fill: 'none' },
    [
      svgEl('circle', {
        cx: 12,
        cy: 12,
        r: 10,
        fill: 'rgba(10, 132, 255, 0.22)',
        stroke: '#38BDF8',
        strokeWidth: 1.8,
      }),
      svgEl('path', {
        d: 'M12 7.5V16.2M8.3 12.7L12 16.5L15.7 12.7',
        stroke: '#FFFFFF',
        strokeWidth: 2.2,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
      }),
    ]
  );
}

function getDaily4HeroHeadlineSize(text: string): number {
  const len = text.trim().length;
  if (len <= 40) return 64;
  if (len <= 64) return 54;
  if (len <= 88) return 46;
  return 40;
}

function resolveDaily4Accent(
  club?: string,
  title?: string,
  explicitAccent?: string
): string {
  const trimmed = (explicitAccent || '').trim();
  if (/^#[0-9a-f]{6}$/i.test(trimmed)) return trimmed;
  return resolveClubAccentHex(club, `${club || ''} ${title || ''}`);
}

function buildClubMonogram(club: string): string {
  const cleaned = stripAllHtml(club || '')
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .trim();
  if (!cleaned) return 'VG';
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    const firstUpper = words[0].toUpperCase();
    if (/^(FC|AC|AS|RB|SC|SS|KS|CF)$/.test(firstUpper)) {
      return `${firstUpper}${words[1][0] || ''}`.slice(0, 3).toUpperCase();
    }
    return `${words[0][0] || ''}${words[1][0] || ''}`.toUpperCase();
  }
  return cleaned.slice(0, 3).toUpperCase();
}

async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  fallbackValue: T
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((resolve) => {
        timer = setTimeout(() => resolve(fallbackValue), timeoutMs);
      }),
    ]);
  } catch {
    return fallbackValue;
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

function parseDaily4SlideNum(rawSlide: string): Daily4SlideNum {
  const s = rawSlide.trim().toLowerCase();
  if (s === '2' || s === 'box1' || s === 'news1') return 2;
  if (s === '3' || s === 'box2' || s === 'news2') return 3;
  if (s === '4' || s === 'cta' || s === 'outro') return 4;
  return 1;
}

function normalizeJsonDaily4Item(raw: unknown): Daily4BoxItemInput | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const pickStr = (...keys: string[]): string => {
    for (const k of keys) {
      const val = obj[k];
      if (typeof val === 'string' && val.trim()) return val.trim();
    }
    return '';
  };
  const title = stripAllHtml(pickStr('title', 't', 'headline'));
  const description = stripAllHtml(pickStr('description', 'd', 'desc', 'subtitle', 'summary', 'body'));
  const club = stripAllHtml(pickStr('club', 'c', 'tag', 'league', 'category')) || 'PIŁKA NOŻNA';
  const img = pickStr('img', 'i', 'image', 'imageUrl', 'photo');
  const articleUrl = pickStr('articleUrl', 'u', 'url', 'link');
  const accent = pickStr('accent', 'a', 'color');

  if (!title && !description) return null;
  return {
    title: title || description,
    description: description || title,
    club,
    img: img || undefined,
    articleUrl: articleUrl || undefined,
    accent: accent || undefined,
  };
}

function parseDaily4JsonItems(searchParams: URLSearchParams): Daily4BoxItemInput[] {
  const rawJson =
    searchParams.get('items') ||
    searchParams.get('stories') ||
    searchParams.get('data') ||
    '';
  if (!rawJson.trim()) return [];
  try {
    const parsed: unknown = JSON.parse(rawJson);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(normalizeJsonDaily4Item)
      .filter((item): item is Daily4BoxItemInput => item !== null);
  } catch {
    return [];
  }
}

function parseDaily4IndexedItems(searchParams: URLSearchParams): Daily4BoxItemInput[] {
  const out: Daily4BoxItemInput[] = [];
  for (const idx of [1, 2, 3]) {
    const title = stripAllHtml(
      searchParams.get(`t${idx}`) ||
      searchParams.get(`title${idx}`) ||
      ''
    );
    const description = stripAllHtml(
      searchParams.get(`d${idx}`) ||
      searchParams.get(`desc${idx}`) ||
      searchParams.get(`description${idx}`) ||
      ''
    );
    const club = stripAllHtml(
      searchParams.get(`c${idx}`) ||
      searchParams.get(`club${idx}`) ||
      searchParams.get(`tag${idx}`) ||
      ''
    );
    const img = (
      searchParams.get(`i${idx}`) ||
      searchParams.get(`img${idx}`) ||
      ''
    ).trim();
    const articleUrl = (
      searchParams.get(`u${idx}`) ||
      searchParams.get(`url${idx}`) ||
      searchParams.get(`articleUrl${idx}`) ||
      ''
    ).trim();
    const accent = (
      searchParams.get(`a${idx}`) ||
      searchParams.get(`accent${idx}`) ||
      ''
    ).trim();

    if (title || description) {
      out.push({
        title: title || description,
        description: description || title,
        club: club || 'PIŁKA NOŻNA',
        img: img || undefined,
        articleUrl: articleUrl || undefined,
        accent: accent || undefined,
      });
    }
  }
  return out;
}

function extractDaily4BoxItemsForSlide(
  searchParams: URLSearchParams,
  slide: 2 | 3
): Daily4BoxItemInput[] {
  // 1. Indexed query params (t1,d1,c1,i1 ... t3,d3,c3,i3) take direct precedence
  const indexed = parseDaily4IndexedItems(searchParams);
  if (indexed.length > 0) {
    return indexed.slice(0, 3);
  }

  // 2. Encoded JSON array (`items` / `stories` / `data`)
  const fromJson = parseDaily4JsonItems(searchParams);
  if (fromJson.length > 0) {
    if (fromJson.length >= 7) {
      return slide === 2 ? fromJson.slice(1, 4) : fromJson.slice(4, 7);
    }
    if (fromJson.length === 6) {
      return slide === 2 ? fromJson.slice(0, 3) : fromJson.slice(3, 6);
    }
    return fromJson.slice(0, 3);
  }

  // 3. Clean graceful fallback if endpoint is opened directly without query params
  const fallbackStart = slide === 2 ? 2 : 5;
  return [0, 1, 2].map((offset) => ({
    title: `Najważniejszy temat dnia #${fallbackStart + offset} w serwisie VeloGoal`,
    description: `Pełne statystyki, składy i aktualizacje na żywo czekają na ${SITE_DOMAIN}.`,
    club: 'VELOGOAL',
  }));
}

function buildDaily4BottomBar(handle: string, swipeLabel: string): VNode {
  return el(
    'div',
    {
      position: 'relative',
      display: 'flex',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      margin: '0 60px 50px 60px',
      padding: '17px 26px',
      borderRadius: 22,
      backgroundColor: 'rgba(12, 17, 29, 0.88)',
      border: '1.5px solid rgba(255, 255, 255, 0.14)',
    },
    [
      el(
        'div',
        {
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
        },
        [
          el('div', {
            width: 10,
            height: 10,
            borderRadius: 999,
            backgroundColor: '#0A84FF',
            marginRight: 14,
            display: 'flex',
          }),
          el(
            'div',
            {
              display: 'flex',
              fontSize: 25,
              fontWeight: 800,
              letterSpacing: -0.2,
              color: '#FFFFFF',
            },
            handle
          ),
        ]
      ),
      el(
        'div',
        {
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          padding: '10px 22px',
          borderRadius: 999,
          backgroundColor: 'rgba(255, 255, 255, 0.10)',
          border: '1px solid rgba(255, 255, 255, 0.18)',
          fontSize: 20,
          fontWeight: 700,
          color: '#F8FAFC',
        },
        swipeLabel
      ),
    ]
  );
}

/**
 * DAILY4 SLIDE 1 — GŁÓWNY NEWS DNIA "WOW" (Full-bleed HD photo + crisp bottom hero block)
 */
function buildDaily4Slide1VNode(params: Daily4RenderParams): VNode {
  const accent = params.heroAccentHex;
  const headline = cleanOgText(params.heroTitle, 110);
  const headlineFontSize = getDaily4HeroHeadlineSize(headline);
  const subline = cleanOgText(params.heroSub, 125);
  const subFontSize = subline.length > 95 ? 25 : 27;
  const clubLabel = cleanOgText(params.heroClub || 'PIŁKA NOŻNA', 28).toUpperCase();
  const badgeText = cleanOgText(
    params.heroBadge.replace(/^🔥\s*/u, '') || 'TEMAT DNIA',
    22
  ).toUpperCase();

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
      backgroundColor: DAILY4_BG,
      backgroundImage: `radial-gradient(circle at 22% 16%, ${hexToRgba(accent, 0.36)} 0%, rgba(8,11,18,0) 58%), linear-gradient(165deg, #10192E 0%, #080B12 54%, #05070C 100%)`,
      color: '#FFFFFF',
      fontFamily: 'sans-serif',
    },
    [
      // Full-bleed HD photo of Story #1 (faces/heads protected with 50% 20%)
      params.heroImageDataUri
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
            { src: params.heroImageDataUri, width: WIDTH, height: HEIGHT }
          )
        : null,
      // Rich multi-stop dark bottom gradient vignette
      el('div', {
        position: 'absolute',
        top: 0,
        left: 0,
        width: WIDTH,
        height: HEIGHT,
        display: 'flex',
        backgroundImage: params.heroImageDataUri
          ? 'linear-gradient(180deg, rgba(8,11,18,0.68) 0%, rgba(8,11,18,0.12) 24%, rgba(8,11,18,0.22) 44%, rgba(8,11,18,0.84) 66%, rgba(8,11,18,0.97) 84%, rgba(8,11,18,1) 100%)'
          : 'linear-gradient(180deg, rgba(8,11,18,0.34) 0%, rgba(8,11,18,0.72) 60%, rgba(8,11,18,0.98) 100%)',
      }),
      // Subtle club ambient glow in lower-left editorial zone
      el('div', {
        position: 'absolute',
        top: 0,
        left: 0,
        width: WIDTH,
        height: HEIGHT,
        display: 'flex',
        backgroundImage: `radial-gradient(circle at 12% 84%, ${hexToRgba(accent, 0.22)} 0%, rgba(8,11,18,0) 46%)`,
      }),
      // Subtle editorial outer frame
      el('div', {
        position: 'absolute',
        top: 26,
        left: 26,
        right: 26,
        bottom: 26,
        borderRadius: 32,
        border: '1.5px solid rgba(255,255,255,0.12)',
        display: 'flex',
      }),
      // Top bar: VELOGOAL + SERWIS PIŁKARSKI | glowing TEMAT DNIA pill + 1/4 counter
      el(
        'div',
        {
          position: 'relative',
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '62px 60px 0 60px',
        },
        [
          el(
            'div',
            { display: 'flex', flexDirection: 'row', alignItems: 'center' },
            [
              el('div', {
                width: 10,
                height: 46,
                borderRadius: 5,
                backgroundColor: accent,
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
                    lineHeight: 1.05,
                  },
                  'VELOGOAL'
                ),
                el(
                  'div',
                  {
                    display: 'flex',
                    fontSize: 14,
                    fontWeight: 700,
                    letterSpacing: 2.6,
                    color: 'rgba(255,255,255,0.72)',
                    marginTop: 4,
                  },
                  'SERWIS PIŁKARSKI'
                ),
              ]),
            ]
          ),
          el(
            'div',
            { display: 'flex', flexDirection: 'row', alignItems: 'center' },
            [
              el(
                'div',
                {
                  display: 'flex',
                  flexDirection: 'row',
                  alignItems: 'center',
                  padding: '10px 22px',
                  borderRadius: 999,
                  backgroundColor: 'rgba(255, 115, 29, 0.24)',
                  border: '2px solid rgba(255, 159, 10, 0.85)',
                  boxShadow: '0 0 28px rgba(255, 138, 0, 0.42)',
                  marginRight: 12,
                },
                [
                  el(
                    'div',
                    {
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginRight: 8,
                    },
                    [buildFlameIcon(20)]
                  ),
                  el(
                    'div',
                    {
                      display: 'flex',
                      fontSize: 18,
                      fontWeight: 800,
                      letterSpacing: 1.5,
                      color: '#FFF7ED',
                    },
                    badgeText
                  ),
                ]
              ),
              el(
                'div',
                {
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '10px 18px',
                  borderRadius: 999,
                  backgroundColor: 'rgba(8, 11, 18, 0.78)',
                  border: '1.5px solid rgba(255,255,255,0.22)',
                  fontSize: 20,
                  fontWeight: 800,
                  color: '#FFFFFF',
                },
                '1/4'
              ),
            ]
          ),
        ]
      ),
      // Bottom hero editorial block
      el(
        'div',
        {
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'flex-end',
          padding: '0 60px',
          marginTop: 'auto',
          marginBottom: 32,
        },
        [
          // Club/league pill + today's Polish date
          el(
            'div',
            {
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              marginBottom: 22,
            },
            [
              el(
                'div',
                {
                  display: 'flex',
                  flexDirection: 'row',
                  alignItems: 'center',
                  padding: '9px 20px',
                  borderRadius: 999,
                  backgroundColor: hexToRgba(accent, 0.22),
                  border: `1.5px solid ${hexToRgba(accent, 0.72)}`,
                  marginRight: 14,
                },
                [
                  el('div', {
                    width: 8,
                    height: 8,
                    borderRadius: 999,
                    backgroundColor: accent,
                    marginRight: 10,
                    display: 'flex',
                  }),
                  el(
                    'div',
                    {
                      display: 'flex',
                      fontSize: 19,
                      fontWeight: 800,
                      letterSpacing: 1.6,
                      color: '#FFFFFF',
                    },
                    clubLabel
                  ),
                ]
              ),
              el(
                'div',
                {
                  display: 'flex',
                  alignItems: 'center',
                  padding: '9px 18px',
                  borderRadius: 999,
                  backgroundColor: 'rgba(255, 255, 255, 0.08)',
                  border: '1.5px solid rgba(255, 255, 255, 0.16)',
                  fontSize: 19,
                  fontWeight: 700,
                  letterSpacing: 1,
                  color: 'rgba(255, 255, 255, 0.86)',
                },
                params.dateLabel
              ),
            ]
          ),
          // Bold, punchy Polish headline (<=40 -> 64px, 41-68 -> 54px, >68 -> 46px)
          el(
            'div',
            {
              display: 'flex',
              fontSize: headlineFontSize,
              fontWeight: 800,
              lineHeight: 1.14,
              letterSpacing: -1.1,
              color: '#FFFFFF',
              marginBottom: 22,
            },
            headline
          ),
          // Subtle club accent bar
          el('div', {
            width: 112,
            height: 6,
            borderRadius: 4,
            backgroundColor: accent,
            marginBottom: subline ? 20 : 4,
            display: 'flex',
          }),
          // 1 crisp punchy Polish sub-line (max 125 chars, clean boundary)
          subline
            ? el(
                'div',
                {
                  display: 'flex',
                  fontSize: subFontSize,
                  fontWeight: 500,
                  lineHeight: 1.38,
                  color: 'rgba(255, 255, 255, 0.86)',
                },
                subline
              )
            : null,
        ]
      ),
      buildDaily4BottomBar(params.handle, 'Przesuń po 6 kolejnych newsów →'),
    ]
  );
}

function buildDaily4ThumbnailBox(item: Daily4BoxItemResolved): VNode {
  const accent = item.accentHex;
  const monogram = buildClubMonogram(item.club);
  const shortClub = cleanOgText(item.club || 'VELOGOAL', 16).toUpperCase();

  return el(
    'div',
    {
      width: DAILY4_THUMB_WIDTH,
      height: DAILY4_THUMB_HEIGHT,
      borderRadius: 16,
      overflow: 'hidden',
      position: 'relative',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
      backgroundColor: '#0E1422',
      backgroundImage: `radial-gradient(circle at 26% 24%, ${hexToRgba(accent, 0.42)} 0%, rgba(14,20,34,0) 68%), linear-gradient(155deg, #162038 0%, #0C1220 58%, #080B12 100%)`,
      border: `1.5px solid ${hexToRgba(accent, item.imageDataUri ? 0.34 : 0.56)}`,
    },
    [
      item.imageDataUri
        ? el(
            'img',
            {
              position: 'absolute',
              top: 0,
              left: 0,
              width: DAILY4_THUMB_WIDTH,
              height: DAILY4_THUMB_HEIGHT,
              objectFit: 'cover',
              objectPosition: '50% 20%',
            },
            undefined,
            {
              src: item.imageDataUri,
              width: DAILY4_THUMB_WIDTH,
              height: DAILY4_THUMB_HEIGHT,
            }
          )
        : null,
      // Subtle top/bottom vignette over photo so numbered pill always stays crisp
      item.imageDataUri
        ? el('div', {
            position: 'absolute',
            top: 0,
            left: 0,
            width: DAILY4_THUMB_WIDTH,
            height: DAILY4_THUMB_HEIGHT,
            display: 'flex',
            backgroundImage:
              'linear-gradient(180deg, rgba(8,11,18,0.46) 0%, rgba(8,11,18,0.04) 40%, rgba(8,11,18,0.34) 100%)',
          })
        : null,
      // Clean club-accent badge fallback when photo is unavailable
      !item.imageDataUri
        ? el(
            'div',
            {
              position: 'relative',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              width: '100%',
              height: '100%',
              padding: '28px 14px 18px 14px',
            },
            [
              el('div', {
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                height: 5,
                backgroundColor: accent,
                display: 'flex',
              }),
              el(
                'div',
                {
                  display: 'flex',
                  fontSize: 52,
                  fontWeight: 800,
                  letterSpacing: 1.5,
                  color: '#FFFFFF',
                  lineHeight: 1,
                  marginTop: 14,
                  marginBottom: 12,
                },
                monogram
              ),
              el('div', {
                width: 44,
                height: 4,
                borderRadius: 999,
                backgroundColor: accent,
                marginBottom: 12,
                display: 'flex',
              }),
              el(
                'div',
                {
                  display: 'flex',
                  fontSize: 13,
                  fontWeight: 700,
                  letterSpacing: 1.4,
                  color: 'rgba(255,255,255,0.78)',
                  textAlign: 'center',
                },
                shortClub
              ),
            ]
          )
        : null,
      // Subtle numbered pill (02, 03, 04 / 05, 06, 07)
      el(
        'div',
        {
          position: 'absolute',
          top: 12,
          left: 12,
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          padding: '6px 13px',
          borderRadius: 999,
          backgroundColor: 'rgba(8, 11, 18, 0.84)',
          border: `1.5px solid ${hexToRgba(accent, 0.72)}`,
        },
        [
          el('div', {
            width: 7,
            height: 7,
            borderRadius: 999,
            backgroundColor: accent,
            marginRight: 7,
            display: 'flex',
          }),
          el(
            'div',
            {
              display: 'flex',
              fontSize: 19,
              fontWeight: 800,
              letterSpacing: 0.6,
              color: '#FFFFFF',
              lineHeight: 1,
            },
            item.numberLabel
          ),
        ]
      ),
    ]
  );
}

function buildDaily4BoxCard(item: Daily4BoxItemResolved): VNode {
  const accent = item.accentHex;
  const tagLabel = cleanOgText(item.club || 'PIŁKA NOŻNA', 26).toUpperCase();
  const headline = cleanOgText(item.title, 96);
  const headlineSize =
    headline.length <= 46 ? 30 : headline.length <= 66 ? 27 : headline.length <= 82 ? 24 : 22;
  const summary = cleanOgText(item.description, 122);
  const summarySize = summary.length <= 88 ? 22 : summary.length <= 108 ? 20 : 19;

  return el(
    'div',
    {
      display: 'flex',
      flexDirection: 'row',
      alignItems: 'stretch',
      width: '100%',
      height: 304,
      borderRadius: 24,
      overflow: 'hidden',
      backgroundColor: 'rgba(15, 20, 34, 0.88)',
      border: '1.5px solid rgba(255, 255, 255, 0.12)',
      position: 'relative',
    },
    [
      // Left 4px club-color accent bar
      el('div', {
        width: 4,
        height: '100%',
        backgroundColor: accent,
        flexShrink: 0,
        display: 'flex',
      }),
      // Subtle ambient club tint at left edge inside card
      el('div', {
        position: 'absolute',
        top: 0,
        left: 0,
        width: 280,
        height: '100%',
        display: 'flex',
        backgroundImage: `linear-gradient(90deg, ${hexToRgba(accent, 0.11)} 0%, rgba(15,20,34,0) 100%)`,
      }),
      // Card content row: left portrait thumbnail + right editorial text column
      el(
        'div',
        {
          position: 'relative',
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          flex: 1,
          minWidth: 0,
          padding: '28px 30px 28px 26px',
        },
        [
          buildDaily4ThumbnailBox(item),
          el(
            'div',
            {
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              flex: 1,
              minWidth: 0,
              marginLeft: 26,
            },
            [
              // Uppercase club/category tag in club accent color
              el(
                'div',
                {
                  display: 'flex',
                  flexDirection: 'row',
                  alignItems: 'center',
                  marginBottom: 11,
                },
                [
                  el('div', {
                    width: 8,
                    height: 8,
                    borderRadius: 999,
                    backgroundColor: accent,
                    marginRight: 9,
                    flexShrink: 0,
                    display: 'flex',
                  }),
                  el(
                    'div',
                    {
                      display: 'flex',
                      fontSize: 16,
                      fontWeight: 800,
                      letterSpacing: 2,
                      color: accent,
                    },
                    tagLabel
                  ),
                ]
              ),
              // Bold Polish headline (28-30px, max 2 clean lines)
              el(
                'div',
                {
                  display: 'flex',
                  fontSize: headlineSize,
                  fontWeight: 800,
                  lineHeight: 1.22,
                  letterSpacing: -0.4,
                  color: '#FFFFFF',
                  marginBottom: 13,
                },
                headline
              ),
              // Crisp 2-line Polish summary (21-22px, rgba(255,255,255,0.78))
              el(
                'div',
                {
                  display: 'flex',
                  fontSize: summarySize,
                  fontWeight: 500,
                  lineHeight: 1.38,
                  color: 'rgba(255, 255, 255, 0.78)',
                },
                summary
              ),
            ]
          ),
        ]
      ),
    ]
  );
}

/**
 * DAILY4 SLIDES 2 & 3 — 3 NEWSY W 3 CZYSTYCH BOKSACH (#2-#4 on Slide 2, #5-#7 on Slide 3)
 */
function buildDaily4BoxesSlideVNode(
  params: Daily4RenderParams,
  slideNum: 2 | 3
): VNode {
  const subtitleText =
    slideNum === 2 ? 'NAJWAŻNIEJSZE NEWSY DNIA' : 'CO JESZCZE DZIŚ W PIŁCE?';
  const counterLabel = slideNum === 2 ? '2/4' : '3/4';
  const swipeLabel =
    slideNum === 2 ? 'Przesuń po kolejne 3 newsy →' : 'Przesuń na koniec →';
  const headerAccent = slideNum === 2 ? '#0A84FF' : '#30D158';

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
      backgroundColor: DAILY4_BG,
      backgroundImage:
        slideNum === 2
          ? 'radial-gradient(circle at 18% 12%, rgba(10, 132, 255, 0.20) 0%, rgba(8,11,18,0) 50%), radial-gradient(circle at 86% 84%, rgba(56, 189, 248, 0.12) 0%, rgba(8,11,18,0) 48%), linear-gradient(170deg, #0D1426 0%, #080B12 52%, #05070C 100%)'
          : 'radial-gradient(circle at 82% 12%, rgba(48, 209, 88, 0.18) 0%, rgba(8,11,18,0) 50%), radial-gradient(circle at 16% 84%, rgba(10, 132, 255, 0.16) 0%, rgba(8,11,18,0) 48%), linear-gradient(170deg, #0D1526 0%, #080B12 52%, #05070C 100%)',
      color: '#FFFFFF',
      fontFamily: 'sans-serif',
    },
    [
      // Outer subtle editorial frame
      el('div', {
        position: 'absolute',
        top: 26,
        left: 26,
        right: 26,
        bottom: 26,
        borderRadius: 32,
        border: '1.5px solid rgba(255,255,255,0.10)',
        display: 'flex',
      }),
      // Header bar: VELOGOAL + subtitle on left | date + 2/4 or 3/4 pill on right
      el(
        'div',
        {
          position: 'relative',
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '58px 60px 0 60px',
        },
        [
          el(
            'div',
            { display: 'flex', flexDirection: 'row', alignItems: 'center' },
            [
              el('div', {
                width: 10,
                height: 48,
                borderRadius: 5,
                backgroundColor: headerAccent,
                marginRight: 16,
                display: 'flex',
              }),
              el('div', { display: 'flex', flexDirection: 'column' }, [
                el(
                  'div',
                  {
                    display: 'flex',
                    fontSize: 34,
                    fontWeight: 800,
                    letterSpacing: 3,
                    color: '#FFFFFF',
                    lineHeight: 1.05,
                  },
                  'VELOGOAL'
                ),
                el(
                  'div',
                  {
                    display: 'flex',
                    fontSize: 16,
                    fontWeight: 800,
                    letterSpacing: 2.1,
                    color: headerAccent,
                    marginTop: 5,
                  },
                  subtitleText
                ),
              ]),
            ]
          ),
          el(
            'div',
            { display: 'flex', flexDirection: 'row', alignItems: 'center' },
            [
              el(
                'div',
                {
                  display: 'flex',
                  alignItems: 'center',
                  padding: '9px 16px',
                  borderRadius: 999,
                  backgroundColor: 'rgba(255, 255, 255, 0.06)',
                  border: '1px solid rgba(255, 255, 255, 0.14)',
                  fontSize: 17,
                  fontWeight: 700,
                  color: 'rgba(255, 255, 255, 0.72)',
                  marginRight: 12,
                },
                params.dateLabel
              ),
              el(
                'div',
                {
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '10px 20px',
                  borderRadius: 999,
                  backgroundColor: hexToRgba(headerAccent, 0.20),
                  border: `1.5px solid ${hexToRgba(headerAccent, 0.65)}`,
                  fontSize: 20,
                  fontWeight: 800,
                  color: '#FFFFFF',
                },
                counterLabel
              ),
            ]
          ),
        ]
      ),
      // Body: 3 stacked, evenly spaced frosted dark glass cards
      el(
        'div',
        {
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          flex: 1,
          padding: '26px 60px',
          gap: 24,
        },
        params.items.slice(0, 3).map((item) => buildDaily4BoxCard(item))
      ),
      buildDaily4BottomBar(params.handle, swipeLabel),
    ]
  );
}

function buildDaily4PromoCard(opts: {
  icon: VNode;
  accentHex: string;
  label: string;
  value: string;
}): VNode {
  return el(
    'div',
    {
      display: 'flex',
      flexDirection: 'row',
      alignItems: 'stretch',
      width: '100%',
      borderRadius: 24,
      backgroundColor: 'rgba(15, 21, 36, 0.88)',
      border: `1.5px solid ${hexToRgba(opts.accentHex, 0.34)}`,
      position: 'relative',
      overflow: 'hidden',
    },
    [
      // Left 5px brand accent strip
      el('div', {
        width: 5,
        backgroundColor: opts.accentHex,
        flexShrink: 0,
        display: 'flex',
      }),
      // Inner padded row
      el(
        'div',
        {
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          flex: 1,
          minWidth: 0,
          padding: '26px 32px 26px 28px',
        },
        [
          // Icon glass tile
          el(
            'div',
            {
              width: 72,
              height: 72,
              borderRadius: 20,
              backgroundColor: hexToRgba(opts.accentHex, 0.15),
              border: `1.5px solid ${hexToRgba(opts.accentHex, 0.45)}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              marginRight: 26,
            },
            [opts.icon]
          ),
          // Label + high-contrast handle/domain
          el(
            'div',
            {
              display: 'flex',
              flexDirection: 'column',
              flex: 1,
              minWidth: 0,
            },
            [
              el(
                'div',
                {
                  display: 'flex',
                  fontSize: 20,
                  fontWeight: 600,
                  color: 'rgba(226, 232, 240, 0.82)',
                  marginBottom: 6,
                },
                opts.label
              ),
              el(
                'div',
                {
                  display: 'flex',
                  fontSize: 34,
                  fontWeight: 800,
                  letterSpacing: -0.4,
                  color: '#FFFFFF',
                },
                opts.value
              ),
            ]
          ),
        ]
      ),
    ]
  );
}

/**
 * DAILY4 SLIDE 4 — WZMIANKA O STRONIE I PROFILACH + CTA (4/4)
 */
function buildDaily4Slide4VNode(params: Daily4RenderParams): VNode {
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
      backgroundColor: DAILY4_BG,
      backgroundImage:
        'radial-gradient(circle at 22% 18%, rgba(10, 132, 255, 0.30) 0%, rgba(8,11,18,0) 54%), radial-gradient(circle at 82% 82%, rgba(16, 185, 129, 0.24) 0%, rgba(8,11,18,0) 52%), linear-gradient(168deg, #0E172E 0%, #080B12 50%, #05070C 100%)',
      color: '#FFFFFF',
      fontFamily: 'sans-serif',
    },
    [
      // Subtle editorial outer frame
      el('div', {
        position: 'absolute',
        top: 26,
        left: 26,
        right: 26,
        bottom: 26,
        borderRadius: 32,
        border: '1.5px solid rgba(255,255,255,0.12)',
        display: 'flex',
      }),
      // Top bar: date pill on left, 4/4 pill on right
      el(
        'div',
        {
          position: 'relative',
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '60px 64px 0 64px',
        },
        [
          el(
            'div',
            {
              display: 'flex',
              alignItems: 'center',
              padding: '9px 18px',
              borderRadius: 999,
              backgroundColor: 'rgba(255, 255, 255, 0.06)',
              border: '1px solid rgba(255, 255, 255, 0.14)',
              fontSize: 18,
              fontWeight: 700,
              letterSpacing: 1,
              color: 'rgba(255, 255, 255, 0.72)',
            },
            `PODSUMOWANIE DNIA · ${params.dateLabel}`
          ),
          el(
            'div',
            {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '10px 20px',
              borderRadius: 999,
              backgroundColor: 'rgba(10, 132, 255, 0.22)',
              border: '1.5px solid rgba(10, 132, 255, 0.68)',
              fontSize: 20,
              fontWeight: 800,
              color: '#FFFFFF',
            },
            '4/4'
          ),
        ]
      ),
      // Center editorial block
      el(
        'div',
        {
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          flex: 1,
          padding: '20px 64px',
        },
        [
          // Crisp VELOGOAL brand mark + SERWIS PIŁKARSKI NA ŻYWO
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
                  flexDirection: 'row',
                  alignItems: 'center',
                  marginBottom: 10,
                },
                [
                  el('div', {
                    width: 10,
                    height: 40,
                    borderRadius: 5,
                    backgroundImage: 'linear-gradient(180deg, #0A84FF 0%, #10B981 100%)',
                    marginRight: 16,
                    display: 'flex',
                  }),
                  el(
                    'div',
                    {
                      display: 'flex',
                      fontSize: 44,
                      fontWeight: 900,
                      letterSpacing: 4,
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
                  fontSize: 17,
                  fontWeight: 800,
                  letterSpacing: 3,
                  color: '#34D399',
                },
                'SERWIS PIŁKARSKI NA ŻYWO'
              ),
            ]
          ),
          // Engaging Polish discussion headline
          el(
            'div',
            {
              display: 'flex',
              fontSize: 54,
              fontWeight: 800,
              lineHeight: 1.15,
              letterSpacing: -1,
              color: '#FFFFFF',
              textAlign: 'center',
              marginBottom: 18,
            },
            'Który temat dzisiaj najmocniejszy?'
          ),
          // Subtitle with downward cue icon
          el(
            'div',
            {
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 38,
            },
            [
              el(
                'div',
                {
                  display: 'flex',
                  fontSize: 27,
                  fontWeight: 600,
                  color: '#CBD5E1',
                  marginRight: 12,
                },
                'Napisz numer (1–7) w komentarzu'
              ),
              el(
                'div',
                {
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                },
                [buildArrowDownCircleIcon(30)]
              ),
            ]
          ),
          // 3 stacked high-contrast glass promo cards
          el(
            'div',
            {
              display: 'flex',
              flexDirection: 'column',
              width: WIDTH - 128,
              gap: 20,
            },
            [
              buildDaily4PromoCard({
                icon: buildGlobeIcon(34),
                accentHex: '#0A84FF',
                label: 'Strona na żywo (wyniki, składy, statystyki, gry)',
                value: SITE_DOMAIN,
              }),
              buildDaily4PromoCard({
                icon: buildInstagramIcon(34),
                accentHex: '#EC4899',
                label: 'Instagram (codzienne podsumowania)',
                value: INSTAGRAM_HANDLE,
              }),
              buildDaily4PromoCard({
                icon: buildMusicIcon(34),
                accentHex: '#10B981',
                label: 'TikTok (krótkie newsy i hity)',
                value: TIKTOK_NAME,
              }),
            ]
          ),
        ]
      ),
      // Subtle footer pill
      el(
        'div',
        {
          position: 'relative',
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '0 64px 56px 64px',
        },
        [
          el(
            'div',
            {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '15px 34px',
              borderRadius: 999,
              backgroundColor: 'rgba(255, 255, 255, 0.08)',
              border: '1.5px solid rgba(255, 255, 255, 0.16)',
              fontSize: 22,
              fontWeight: 700,
              color: '#F1F5F9',
            },
            'Zapisz post na później i obserwuj po więcej!'
          ),
        ]
      ),
    ]
  );
}

function buildDaily4VNode(params: Daily4RenderParams): VNode {
  if (params.slide === 2) return buildDaily4BoxesSlideVNode(params, 2);
  if (params.slide === 3) return buildDaily4BoxesSlideVNode(params, 3);
  if (params.slide === 4) return buildDaily4Slide4VNode(params);
  return buildDaily4Slide1VNode(params);
}

function buildDaily4FallbackSvg(params: Daily4RenderParams): string {
  const accent = params.slide === 1 ? params.heroAccentHex : '#0A84FF';
  const counterLabel = `${params.slide}/4`;

  if (params.slide === 2 || params.slide === 3) {
    const heading =
      params.slide === 2 ? 'NAJWAŻNIEJSZE NEWSY DNIA' : 'CO JESZCZE DZIŚ W PIŁCE?';
    const cardsSvg = params.items
      .slice(0, 3)
      .map((item, idx) => {
        const y = 210 + idx * 320;
        const cleanClub = cleanOgText(item.club || 'PIŁKA NOŻNA', 26).toUpperCase();
        const titleLines = wrapTextLines(cleanOgText(item.title, 96), 36, 3);
        const descLines = wrapTextLines(cleanOgText(item.description, 122), 48, 2);
        return `
  <rect x="60" y="${y}" width="${WIDTH - 120}" height="292" rx="24" fill="rgba(15,20,34,0.9)" stroke="rgba(255,255,255,0.14)" stroke-width="1.5"/>
  <rect x="60" y="${y}" width="6" height="292" rx="3" fill="${item.accentHex}"/>
  <text x="96" y="${y + 52}" fill="${item.accentHex}" font-family="DejaVu Sans, Arial, sans-serif" font-size="20" font-weight="800">${escapeXml(`${item.numberLabel} · ${cleanClub}`)}</text>
  ${titleLines
    .map(
      (line, li) =>
        `<text x="96" y="${y + 104 + li * 40}" fill="#FFFFFF" font-family="DejaVu Sans, Arial, sans-serif" font-size="30" font-weight="800">${escapeXml(line)}</text>`
    )
    .join('\n')}
  ${descLines
    .map(
      (line, li) =>
        `<text x="96" y="${y + 196 + li * 34}" fill="#CBD5E1" font-family="DejaVu Sans, Arial, sans-serif" font-size="22" font-weight="500">${escapeXml(line)}</text>`
    )
    .join('\n')}`;
      })
      .join('\n');

    return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
  <rect width="${WIDTH}" height="${HEIGHT}" fill="${DAILY4_BG}"/>
  <rect x="26" y="26" width="${WIDTH - 52}" height="${HEIGHT - 52}" rx="32" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="2"/>
  <text x="64" y="106" fill="#FFFFFF" font-family="DejaVu Sans, Arial, sans-serif" font-size="34" font-weight="800">VELOGOAL</text>
  <text x="64" y="140" fill="${accent}" font-family="DejaVu Sans, Arial, sans-serif" font-size="18" font-weight="800">${escapeXml(heading)}</text>
  <text x="1016" y="112" text-anchor="end" fill="#FFFFFF" font-family="DejaVu Sans, Arial, sans-serif" font-size="22" font-weight="800">${counterLabel}</text>
  ${cardsSvg}
  <text x="64" y="1264" fill="#FFFFFF" font-family="DejaVu Sans, Arial, sans-serif" font-size="24" font-weight="800">${escapeXml(params.handle)}</text>
  <text x="1016" y="1264" text-anchor="end" fill="#94A3B8" font-family="DejaVu Sans, Arial, sans-serif" font-size="20" font-weight="700">${escapeXml(SITE_DOMAIN)}</text>
</svg>`;
  }

  const headline =
    params.slide === 4
      ? 'Który temat dzisiaj najmocniejszy?'
      : cleanOgText(params.heroTitle, 110);
  const sub =
    params.slide === 4
      ? `Napisz numer (1–7) w komentarzu · ${SITE_DOMAIN} · ${INSTAGRAM_HANDLE} · ${TIKTOK_NAME}`
      : cleanOgText(params.heroSub, 125);
  const heroClubClean = cleanOgText(params.heroClub || 'PIŁKA NOŻNA', 28).toUpperCase();
  const titleLines = wrapTextLines(headline, 24, 4);
  const subLines = wrapTextLines(sub, 42, 3);
  const subY = 560 + titleLines.length * 70 + 42;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
  <rect width="${WIDTH}" height="${HEIGHT}" fill="${DAILY4_BG}"/>
  <rect x="26" y="26" width="${WIDTH - 52}" height="${HEIGHT - 52}" rx="32" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="2"/>
  <text x="64" y="108" fill="#FFFFFF" font-family="DejaVu Sans, Arial, sans-serif" font-size="36" font-weight="800">VELOGOAL</text>
  <text x="1016" y="108" text-anchor="end" fill="#FFFFFF" font-family="DejaVu Sans, Arial, sans-serif" font-size="22" font-weight="800">${counterLabel}</text>
  <text x="64" y="486" fill="${accent}" font-family="DejaVu Sans, Arial, sans-serif" font-size="22" font-weight="800">${escapeXml(params.slide === 4 ? 'SERWIS PIŁKARSKI NA ŻYWO' : `${heroClubClean} · ${params.dateLabel}`)}</text>
  ${titleLines
    .map(
      (line, idx) =>
        `<text x="64" y="${560 + idx * 70}" fill="#FFFFFF" font-family="DejaVu Sans, Arial, sans-serif" font-size="52" font-weight="800">${escapeXml(line)}</text>`
    )
    .join('\n')}
  ${subLines
    .map(
      (line, idx) =>
        `<text x="64" y="${subY + idx * 42}" fill="#CBD5E1" font-family="DejaVu Sans, Arial, sans-serif" font-size="26" font-weight="500">${escapeXml(line)}</text>`
    )
    .join('\n')}
  <text x="64" y="1264" fill="#FFFFFF" font-family="DejaVu Sans, Arial, sans-serif" font-size="25" font-weight="800">${escapeXml(params.handle)}</text>
  <text x="1016" y="1264" text-anchor="end" fill="#94A3B8" font-family="DejaVu Sans, Arial, sans-serif" font-size="20" font-weight="700">${escapeXml(SITE_DOMAIN)}</text>
</svg>`;
}

// ============================================================================
// VELOGOAL DAILY 9:16 VERTICAL SLIDE ENGINE (mode=daily916, 1080x1920px)
// Optimized for TikTok Photo Mode, Instagram Reels & Stories with strict safe zones:
//   Top: 180px (status bar / top tabs)
//   Bottom: 280px (captions / audio bar)
//   Right: 130px (like / comment / bookmark / share buttons)
// ============================================================================

const DAILY916_BG = '#070A12';
const DAILY916_SAFE_TOP = 180;
const DAILY916_SAFE_BOTTOM = 280;
const DAILY916_SAFE_LEFT = 56;
const DAILY916_SAFE_RIGHT = 130;
const DAILY916_CONTENT_WIDTH = WIDTH - DAILY916_SAFE_LEFT - DAILY916_SAFE_RIGHT; // 894px
const DAILY916_NEWS_PHOTO_HEIGHT = 690;
const DAILY916_TRANSFER_PHOTO_HEIGHT = 500;

type Daily916SlideType = 'cover' | 'news' | 'scores' | 'transfer' | 'outro';

interface Daily916ScoreMatch {
  home: string;
  score: string;
  away: string;
  league: string;
  status: string;
  isLive: boolean;
  isUpcoming: boolean;
  accentHex: string;
}

interface Daily916RenderParams {
  slideType: Daily916SlideType;
  slideNum: number;
  slideTotal: number;
  dateLabel: string;
  handle: string;
  title: string;
  subtitle: string;
  description: string;
  club: string;
  badge: string;
  sourceName: string;
  accentHex: string;
  imageDataUri: string | null;
  // scores template
  matches: Daily916ScoreMatch[];
  // transfer template
  fromClub: string;
  toClub: string;
  fee: string;
  transferStatus: string;
  // outro template
  question: string;
}

function buildBoltIcon(size = 20): VNode {
  return svgEl(
    'svg',
    { width: size, height: size, viewBox: '0 0 24 24', fill: 'none' },
    [
      svgEl('path', {
        d: 'M13.2 2L4.5 13.4H11.4L10.3 22L19.5 10.6H12.6L13.2 2Z',
        fill: '#FACC15',
      }),
    ]
  );
}

function buildTrophyIcon(size = 20): VNode {
  return svgEl(
    'svg',
    { width: size, height: size, viewBox: '0 0 24 24', fill: 'none' },
    [
      svgEl('path', {
        d: 'M7 4H17V10C17 12.8 14.8 15 12 15C9.2 15 7 12.8 7 10V4Z',
        stroke: '#FBBF24',
        strokeWidth: 2,
        fill: 'rgba(251, 191, 36, 0.25)',
      }),
      svgEl('path', {
        d: 'M7 6H4.5C4.5 9.2 5.6 10.8 7 11M17 6H19.5C19.5 9.2 18.4 10.8 17 11M12 15V19M8.5 19H15.5',
        stroke: '#FBBF24',
        strokeWidth: 2,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
      }),
    ]
  );
}

function buildArrowRightIcon(size = 26, color = '#FFFFFF'): VNode {
  return svgEl(
    'svg',
    { width: size, height: size, viewBox: '0 0 24 24', fill: 'none' },
    [
      svgEl('path', {
        d: 'M4.5 12H19.5M13.5 6L19.5 12L13.5 18',
        stroke: color,
        strokeWidth: 2.5,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
      }),
    ]
  );
}

function stripLeadingEmoji(raw: string): string {
  return raw
    .replace(/^[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\s]+/gu, '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\s]+$/gu, '')
    .trim();
}

function parseDaily916Type(raw: string): Daily916SlideType {
  const s = raw.trim().toLowerCase();
  if (s === 'news' || s === 'story' || s === 'event' || s === 'wydarzenie') {
    return 'news';
  }
  if (s === 'scores' || s === 'results' || s === 'wyniki' || s === 'matches') {
    return 'scores';
  }
  if (s === 'transfer' || s === 'rumor' || s === 'rumour' || s === 'plotka') {
    return 'transfer';
  }
  if (s === 'outro' || s === 'cta' || s === 'final' || s === 'end') {
    return 'outro';
  }
  return 'cover';
}

function resolveDaily916CategoryPill(
  rawBadge: string,
  accentHex: string
): {
  label: string;
  icon: VNode;
  bg: string;
  border: string;
  glow: string;
  textColor: string;
} {
  const trimmed = rawBadge.trim();
  const upper = trimmed.toUpperCase();
  const cleanLabel = fitCleanText(stripLeadingEmoji(trimmed) || 'TEMAT', 22).toUpperCase();

  if (trimmed.includes('⚡') || upper.includes('PILNE') || upper.includes('BREAKING')) {
    return {
      label: cleanLabel || 'PILNE',
      icon: buildBoltIcon(20),
      bg: 'rgba(250, 204, 21, 0.22)',
      border: 'rgba(250, 204, 21, 0.80)',
      glow: 'rgba(250, 204, 21, 0.34)',
      textColor: '#FEF9C3',
    };
  }

  if (
    trimmed.includes('🏆') ||
    upper.includes('LIGA MISTRZ') ||
    upper.includes('CHAMPIONS') ||
    upper.includes('PUCHAR') ||
    upper.includes('EUROPA')
  ) {
    return {
      label: cleanLabel || 'LIGA MISTRZÓW',
      icon: buildTrophyIcon(20),
      bg: 'rgba(245, 158, 11, 0.22)',
      border: 'rgba(251, 191, 36, 0.82)',
      glow: 'rgba(245, 158, 11, 0.34)',
      textColor: '#FEF3C7',
    };
  }

  if (trimmed.includes('🔥') || upper.includes('TEMAT') || upper.includes('HOT')) {
    return {
      label: cleanLabel || 'TEMAT',
      icon: buildFlameIcon(20),
      bg: 'rgba(255, 115, 29, 0.24)',
      border: 'rgba(255, 159, 10, 0.85)',
      glow: 'rgba(255, 138, 0, 0.38)',
      textColor: '#FFF7ED',
    };
  }

  return {
    label: cleanLabel || 'TEMAT',
    icon: buildFlameIcon(20),
    bg: hexToRgba(accentHex, 0.24),
    border: hexToRgba(accentHex, 0.78),
    glow: hexToRgba(accentHex, 0.34),
    textColor: '#FFFFFF',
  };
}

function resolveDaily916LeagueAccent(league: string): string {
  const upper = league.toUpperCase();
  if (upper.includes('MISTRZ') || upper.includes('UCL') || upper.includes('CHAMPIONS')) {
    return '#38BDF8';
  }
  if (upper.includes('PREMIER')) return '#A855F7';
  if (upper.includes('LA LIGA') || upper.includes('LALIGA')) return '#F97316';
  if (upper.includes('SERIE A')) return '#2563EB';
  if (upper.includes('BUNDESLIGA')) return '#EF4444';
  if (upper.includes('EKSTRAKLASA')) return '#10B981';
  if (upper.includes('EUROPA') || upper.includes('KONFERENC')) return '#F59E0B';
  return '#0A84FF';
}

function resolveDaily916TransferStyle(rawStatus: string): {
  label: string;
  accent: string;
  bg: string;
  border: string;
  glow: string;
} {
  const cleaned = fitCleanText(
    stripLeadingEmoji(rawStatus) || 'GORĄCA PLOTKA',
    22
  ).toUpperCase();

  if (cleaned.includes('OFICJAL') || cleaned.includes('OFFICIAL') || cleaned.includes('DONE')) {
    return {
      label: cleaned || 'OFICJALNIE',
      accent: '#30D158',
      bg: 'rgba(48, 209, 88, 0.22)',
      border: 'rgba(48, 209, 88, 0.82)',
      glow: 'rgba(48, 209, 88, 0.34)',
    };
  }

  if (cleaned.includes('HERE WE GO') || cleaned.includes('BLISKO') || cleaned.includes('CONFIRMED')) {
    return {
      label: cleaned || 'HERE WE GO',
      accent: '#38BDF8',
      bg: 'rgba(56, 189, 248, 0.22)',
      border: 'rgba(56, 189, 248, 0.82)',
      glow: 'rgba(56, 189, 248, 0.34)',
    };
  }

  return {
    label: cleaned || 'GORĄCA PLOTKA',
    accent: '#FF9F0A',
    bg: 'rgba(255, 159, 10, 0.22)',
    border: 'rgba(255, 159, 10, 0.84)',
    glow: 'rgba(255, 159, 10, 0.34)',
  };
}

function parseSingleDaily916Match(raw: string): Daily916ScoreMatch | null {
  const parts = raw
    .split('|')
    .map((p) => p.trim())
    .filter((p, idx) => idx < 5);
  if (parts.length < 3 || !parts[0] || !parts[2]) return null;

  const home = fitCleanText(parts[0], 20);
  const rawScore = (parts[1] || 'vs').trim().slice(0, 14);
  const away = fitCleanText(parts[2], 20);
  const league = fitCleanText(parts[3] || 'PIŁKA NOŻNA', 24);
  const explicitStatus = parts[4] ? fitCleanText(parts[4], 16) : '';

  const isLive = /live|żywo|'|ht/i.test(`${rawScore} ${explicitStatus}`);
  const isUpcoming =
    !isLive && (/^\d{1,2}:\d{2}$/.test(rawScore) || /^vs$/i.test(rawScore));
  const normalizedScore = isUpcoming
    ? rawScore
    : rawScore
        .replace(/\s*[-–—:]\s*/, ' : ')
        .replace(/\s+/g, ' ')
        .trim();
  const status = explicitStatus
    ? explicitStatus.toUpperCase()
    : isLive
      ? 'NA ŻYWO'
      : isUpcoming
        ? 'DZIŚ'
        : 'KONIEC';

  return {
    home,
    score: normalizedScore || '0 : 0',
    away,
    league,
    status,
    isLive,
    isUpcoming,
    accentHex: resolveDaily916LeagueAccent(league),
  };
}

function parseDaily916Matches(searchParams: URLSearchParams): Daily916ScoreMatch[] {
  const parsed: Daily916ScoreMatch[] = [];
  for (const idx of [1, 2, 3, 4, 5]) {
    const raw = searchParams.get(`m${idx}`);
    if (!raw || !raw.trim()) continue;
    const match = parseSingleDaily916Match(raw);
    if (match) parsed.push(match);
  }
  if (parsed.length > 0) return parsed.slice(0, 5);

  // Optional JSON array fallback (`matches`)
  const rawJson = (searchParams.get('matches') || '').trim();
  if (rawJson) {
    try {
      const arr: unknown = JSON.parse(rawJson);
      if (Array.isArray(arr)) {
        for (const item of arr.slice(0, 5)) {
          if (typeof item === 'string') {
            const m = parseSingleDaily916Match(item);
            if (m) parsed.push(m);
          } else if (item && typeof item === 'object') {
            const obj = item as Record<string, unknown>;
            const h = typeof obj.home === 'string' ? obj.home : '';
            const s = typeof obj.score === 'string' ? obj.score : '';
            const a = typeof obj.away === 'string' ? obj.away : '';
            const l = typeof obj.league === 'string' ? obj.league : 'PIŁKA NOŻNA';
            const st = typeof obj.status === 'string' ? obj.status : '';
            const m = parseSingleDaily916Match([h, s, a, l, st].join('|'));
            if (m) parsed.push(m);
          }
        }
      }
    } catch {
      // Ignore malformed JSON and fall through to clean defaults
    }
  }
  if (parsed.length > 0) return parsed.slice(0, 5);

  return [
    parseSingleDaily916Match('Real Madryt|2-1|FC Barcelona|La Liga')!,
    parseSingleDaily916Match('Arsenal|3-1|Chelsea|Premier League')!,
    parseSingleDaily916Match('Bayern|2-0|Dortmund|Bundesliga')!,
  ];
}

function formatPolishMatchCount(count: number): string {
  if (count === 1) return '1 MECZ';
  if (count >= 2 && count <= 4) return `${count} MECZE`;
  return `${count} MECZÓW`;
}

function getDaily916CoverHeadlineSize(text: string): number {
  const len = text.trim().length;
  if (len <= 34) return 68;
  if (len <= 56) return 58;
  if (len <= 82) return 50;
  return 44;
}

function getDaily916NewsHeadlineSize(text: string): number {
  const len = text.trim().length;
  if (len <= 42) return 42;
  if (len <= 68) return 36;
  return 32;
}

function getDaily916NewsBodySize(text: string): number {
  const len = text.trim().length;
  if (len <= 165) return 26;
  if (len <= 230) return 24;
  return 22;
}

function buildDaily916TopBar(
  params: Daily916RenderParams,
  accentHex: string
): VNode {
  const counterLabel = `${params.slideNum}/${params.slideTotal}`;

  return el(
    'div',
    {
      position: 'relative',
      display: 'flex',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      width: '100%',
    },
    [
      // Left: accent bar + VELOGOAL DAILY + Polish date pill
      el(
        'div',
        {
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
        },
        [
          el('div', {
            width: 8,
            height: 44,
            borderRadius: 4,
            backgroundColor: accentHex,
            marginRight: 14,
            display: 'flex',
          }),
          el(
            'div',
            {
              display: 'flex',
              flexDirection: 'column',
              marginRight: 16,
            },
            [
              el(
                'div',
                {
                  display: 'flex',
                  fontSize: 28,
                  fontWeight: 900,
                  letterSpacing: 2.4,
                  color: '#FFFFFF',
                  lineHeight: 1.05,
                },
                'VELOGOAL DAILY'
              ),
              el(
                'div',
                {
                  display: 'flex',
                  fontSize: 13,
                  fontWeight: 700,
                  letterSpacing: 2.2,
                  color: 'rgba(255,255,255,0.68)',
                  marginTop: 4,
                },
                'SERWIS PIŁKARSKI'
              ),
            ]
          ),
          el(
            'div',
            {
              display: 'flex',
              alignItems: 'center',
              padding: '8px 16px',
              borderRadius: 999,
              backgroundColor: 'rgba(10, 14, 24, 0.72)',
              border: '1.5px solid rgba(255, 255, 255, 0.18)',
              fontSize: 18,
              fontWeight: 700,
              letterSpacing: 0.8,
              color: 'rgba(255, 255, 255, 0.90)',
            },
            params.dateLabel
          ),
        ]
      ),
      // Right: slide counter pill (1/N)
      el(
        'div',
        {
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '10px 20px',
          borderRadius: 999,
          backgroundColor: 'rgba(8, 11, 18, 0.80)',
          border: `1.5px solid ${hexToRgba(accentHex, 0.72)}`,
          fontSize: 20,
          fontWeight: 800,
          color: '#FFFFFF',
        },
        counterLabel
      ),
    ]
  );
}

/**
 * DAILY916 TYPE 1 — OKŁADKA DNIA 9:16 (type=cover)
 */
function buildDaily916CoverVNode(params: Daily916RenderParams): VNode {
  const accent = params.accentHex;
  const headline = fitCleanText(params.title, 108);
  const headlineFontSize = getDaily916CoverHeadlineSize(headline);
  const subtitle = fitCleanText(params.subtitle || params.description, 136);
  const subFontSize = subtitle.length > 92 ? 25 : 28;
  const clubLabel = fitCleanText(params.club || 'PIŁKA NOŻNA', 26).toUpperCase();
  const pill = resolveDaily916CategoryPill(params.badge || '🔥 TEMAT DNIA', accent);

  return el(
    'div',
    {
      width: WIDTH,
      height: STORY_HEIGHT,
      display: 'flex',
      flexDirection: 'column',
      position: 'relative',
      overflow: 'hidden',
      backgroundColor: DAILY916_BG,
      backgroundImage: `radial-gradient(circle at 22% 16%, ${hexToRgba(accent, 0.36)} 0%, rgba(7,10,18,0) 54%), linear-gradient(168deg, #101A32 0%, #070A12 54%, #04060B 100%)`,
      color: '#FFFFFF',
      fontFamily: 'sans-serif',
    },
    [
      // Full-bleed HD photo (objectFit: cover, objectPosition: 50% 20% protects faces)
      params.imageDataUri
        ? el(
            'img',
            {
              position: 'absolute',
              top: 0,
              left: 0,
              width: WIDTH,
              height: STORY_HEIGHT,
              objectFit: 'cover',
              objectPosition: '50% 20%',
            },
            undefined,
            { src: params.imageDataUri, width: WIDTH, height: STORY_HEIGHT }
          )
        : null,
      // Rich obsidian gradient vignette keeping upper photo sharp & lower-third ultra-legible
      el('div', {
        position: 'absolute',
        top: 0,
        left: 0,
        width: WIDTH,
        height: STORY_HEIGHT,
        display: 'flex',
        backgroundImage: params.imageDataUri
          ? 'linear-gradient(180deg, rgba(7,10,18,0.80) 0%, rgba(7,10,18,0.44) 16%, rgba(7,10,18,0.10) 32%, rgba(7,10,18,0.22) 48%, rgba(7,10,18,0.88) 66%, rgba(7,10,18,0.97) 80%, rgba(7,10,18,1) 100%)'
          : 'linear-gradient(180deg, rgba(7,10,18,0.34) 0%, rgba(7,10,18,0.72) 56%, rgba(7,10,18,0.98) 100%)',
      }),
      // Club ambient lower-left glow
      el('div', {
        position: 'absolute',
        top: 0,
        left: 0,
        width: WIDTH,
        height: STORY_HEIGHT,
        display: 'flex',
        backgroundImage: `radial-gradient(circle at 14% 76%, ${hexToRgba(accent, 0.24)} 0%, rgba(7,10,18,0) 46%)`,
      }),
      // Safe-zone content container (top 180, right 130, bottom 280, left 56)
      el(
        'div',
        {
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          width: WIDTH,
          height: STORY_HEIGHT,
          padding: `${DAILY916_SAFE_TOP}px ${DAILY916_SAFE_RIGHT}px ${DAILY916_SAFE_BOTTOM}px ${DAILY916_SAFE_LEFT}px`,
        },
        [
          buildDaily916TopBar(params, accent),
          // Lower-third editorial headline + subtitle + glowing swipe cue
          el(
            'div',
            {
              display: 'flex',
              flexDirection: 'column',
              width: '100%',
            },
            [
              // Category + club pills row
              el(
                'div',
                {
                  display: 'flex',
                  flexDirection: 'row',
                  alignItems: 'center',
                  marginBottom: 24,
                  gap: 12,
                },
                [
                  el(
                    'div',
                    {
                      display: 'flex',
                      flexDirection: 'row',
                      alignItems: 'center',
                      padding: '10px 20px',
                      borderRadius: 999,
                      backgroundColor: pill.bg,
                      border: `2px solid ${pill.border}`,
                      boxShadow: `0 0 24px ${pill.glow}`,
                    },
                    [
                      el(
                        'div',
                        {
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          marginRight: 8,
                        },
                        [pill.icon]
                      ),
                      el(
                        'div',
                        {
                          display: 'flex',
                          fontSize: 18,
                          fontWeight: 800,
                          letterSpacing: 1.4,
                          color: pill.textColor,
                        },
                        pill.label
                      ),
                    ]
                  ),
                  clubLabel && clubLabel !== 'VELOGOAL'
                    ? el(
                        'div',
                        {
                          display: 'flex',
                          flexDirection: 'row',
                          alignItems: 'center',
                          padding: '10px 18px',
                          borderRadius: 999,
                          backgroundColor: hexToRgba(accent, 0.20),
                          border: `1.5px solid ${hexToRgba(accent, 0.72)}`,
                        },
                        [
                          el('div', {
                            width: 8,
                            height: 8,
                            borderRadius: 999,
                            backgroundColor: accent,
                            marginRight: 9,
                            display: 'flex',
                          }),
                          el(
                            'div',
                            {
                              display: 'flex',
                              fontSize: 18,
                              fontWeight: 800,
                              letterSpacing: 1.4,
                              color: '#FFFFFF',
                            },
                            clubLabel
                          ),
                        ]
                      )
                    : null,
                ]
              ),
              // Bold lower-third headline (dynamic sizing, zero cut words)
              el(
                'div',
                {
                  display: 'flex',
                  fontSize: headlineFontSize,
                  fontWeight: 900,
                  lineHeight: 1.13,
                  letterSpacing: -1.2,
                  color: '#FFFFFF',
                  marginBottom: 24,
                },
                headline
              ),
              // Club accent divider bar
              el('div', {
                width: 120,
                height: 6,
                borderRadius: 4,
                backgroundColor: accent,
                marginBottom: subtitle ? 22 : 30,
                display: 'flex',
              }),
              // Punchy subtitle
              subtitle
                ? el(
                    'div',
                    {
                      display: 'flex',
                      fontSize: subFontSize,
                      fontWeight: 500,
                      lineHeight: 1.38,
                      color: 'rgba(255, 255, 255, 0.88)',
                      marginBottom: 34,
                    },
                    subtitle
                  )
                : null,
              // Glowing swipe cue bar inside safe zone
              el(
                'div',
                {
                  display: 'flex',
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  width: '100%',
                  padding: '18px 24px',
                  borderRadius: 24,
                  backgroundColor: 'rgba(11, 16, 28, 0.88)',
                  border: `1.5px solid ${hexToRgba(accent, 0.56)}`,
                  boxShadow: `0 0 32px ${hexToRgba(accent, 0.28)}`,
                },
                [
                  el(
                    'div',
                    {
                      display: 'flex',
                      flexDirection: 'row',
                      alignItems: 'center',
                    },
                    [
                      el('div', {
                        width: 10,
                        height: 10,
                        borderRadius: 999,
                        backgroundColor: accent,
                        marginRight: 12,
                        display: 'flex',
                      }),
                      el(
                        'div',
                        {
                          display: 'flex',
                          fontSize: 22,
                          fontWeight: 800,
                          color: '#E2E8F0',
                        },
                        params.handle
                      ),
                    ]
                  ),
                  el(
                    'div',
                    {
                      display: 'flex',
                      alignItems: 'center',
                      padding: '11px 24px',
                      borderRadius: 999,
                      backgroundColor: hexToRgba(accent, 0.24),
                      border: `1.5px solid ${hexToRgba(accent, 0.85)}`,
                      boxShadow: `0 0 22px ${hexToRgba(accent, 0.42)}`,
                      fontSize: 22,
                      fontWeight: 800,
                      color: '#FFFFFF',
                    },
                    'Przesuń w lewo →'
                  ),
                ]
              ),
            ]
          ),
        ]
      ),
    ]
  );
}

/**
 * DAILY916 TYPE 2 — NEWS / WYDARZENIE DNIA 9:16 (type=news)
 * Top 52% crisp rounded HD photo frame + bottom 48% dark glass editorial card.
 */
function buildDaily916NewsVNode(params: Daily916RenderParams): VNode {
  const accent = params.accentHex;
  const headline = fitCleanText(params.title, 92);
  const headlineSize = getDaily916NewsHeadlineSize(headline);
  const body = fitCleanText(
    params.description ||
      params.subtitle ||
      'Najważniejsze fakty, kontekst i szczegóły tego wydarzenia znajdziesz na żywo w serwisie VeloGoal.',
    280
  );
  const bodySize = getDaily916NewsBodySize(body);
  const clubLabel = fitCleanText(params.club || 'PIŁKA NOŻNA', 28).toUpperCase();
  const pill = resolveDaily916CategoryPill(params.badge || '🔥 TEMAT', accent);
  const monogram = buildClubMonogram(clubLabel);
  const footerMeta = params.sourceName
    ? `Źródło: ${fitCleanText(params.sourceName, 26)}`
    : SITE_DOMAIN;

  return el(
    'div',
    {
      width: WIDTH,
      height: STORY_HEIGHT,
      display: 'flex',
      flexDirection: 'column',
      position: 'relative',
      overflow: 'hidden',
      backgroundColor: DAILY916_BG,
      backgroundImage: `radial-gradient(circle at 20% 18%, ${hexToRgba(accent, 0.26)} 0%, rgba(7,10,18,0) 52%), radial-gradient(circle at 82% 80%, rgba(10, 132, 255, 0.16) 0%, rgba(7,10,18,0) 50%), linear-gradient(170deg, #0E162B 0%, #070A12 52%, #04060B 100%)`,
      color: '#FFFFFF',
      fontFamily: 'sans-serif',
      padding: `${DAILY916_SAFE_TOP}px ${DAILY916_SAFE_RIGHT}px ${DAILY916_SAFE_BOTTOM}px ${DAILY916_SAFE_LEFT}px`,
    },
    [
      buildDaily916TopBar(params, accent),
      // Main 52% photo + 48% glass editorial card stack inside safe zone
      el(
        'div',
        {
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          flex: 1,
          marginTop: 22,
          gap: 22,
        },
        [
          // Top 52%: Crisp rounded HD photo frame with club-color accent glow & category pill
          el(
            'div',
            {
              position: 'relative',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              width: DAILY916_CONTENT_WIDTH,
              height: DAILY916_NEWS_PHOTO_HEIGHT,
              borderRadius: 30,
              overflow: 'hidden',
              backgroundColor: '#0E1526',
              backgroundImage: `radial-gradient(circle at 28% 26%, ${hexToRgba(accent, 0.42)} 0%, rgba(14,21,38,0) 64%), linear-gradient(155deg, #17233E 0%, #0C1322 58%, #070A12 100%)`,
              border: `2px solid ${hexToRgba(accent, 0.56)}`,
              boxShadow: `0 18px 48px ${hexToRgba(accent, 0.24)}`,
              flexShrink: 0,
            },
            [
              params.imageDataUri
                ? el(
                    'img',
                    {
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      width: DAILY916_CONTENT_WIDTH,
                      height: DAILY916_NEWS_PHOTO_HEIGHT,
                      objectFit: 'cover',
                      objectPosition: '50% 20%',
                    },
                    undefined,
                    {
                      src: params.imageDataUri,
                      width: DAILY916_CONTENT_WIDTH,
                      height: DAILY916_NEWS_PHOTO_HEIGHT,
                    }
                  )
                : el(
                    'div',
                    {
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      width: DAILY916_CONTENT_WIDTH,
                      height: DAILY916_NEWS_PHOTO_HEIGHT,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                    },
                    [
                      el(
                        'div',
                        {
                          display: 'flex',
                          fontSize: 136,
                          fontWeight: 900,
                          letterSpacing: 4,
                          color: 'rgba(255,255,255,0.16)',
                        },
                        monogram
                      ),
                      el('div', {
                        width: 110,
                        height: 6,
                        borderRadius: 999,
                        backgroundColor: accent,
                        marginTop: 12,
                        display: 'flex',
                      }),
                    ]
                  ),
              // Subtle top & bottom gradient scrim inside photo frame
              el('div', {
                position: 'absolute',
                top: 0,
                left: 0,
                width: DAILY916_CONTENT_WIDTH,
                height: DAILY916_NEWS_PHOTO_HEIGHT,
                display: 'flex',
                backgroundImage:
                  'linear-gradient(180deg, rgba(7,10,18,0.52) 0%, rgba(7,10,18,0.04) 28%, rgba(7,10,18,0.06) 72%, rgba(7,10,18,0.58) 100%)',
              }),
              // Category pill pinned top-left inside photo frame
              el(
                'div',
                {
                  position: 'relative',
                  display: 'flex',
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '24px 26px',
                },
                [
                  el(
                    'div',
                    {
                      display: 'flex',
                      flexDirection: 'row',
                      alignItems: 'center',
                      padding: '10px 20px',
                      borderRadius: 999,
                      backgroundColor: 'rgba(8, 12, 22, 0.84)',
                      border: `2px solid ${pill.border}`,
                      boxShadow: `0 0 24px ${pill.glow}`,
                    },
                    [
                      el(
                        'div',
                        {
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          marginRight: 8,
                        },
                        [pill.icon]
                      ),
                      el(
                        'div',
                        {
                          display: 'flex',
                          fontSize: 18,
                          fontWeight: 800,
                          letterSpacing: 1.5,
                          color: pill.textColor,
                        },
                        pill.label
                      ),
                    ]
                  ),
                ]
              ),
            ]
          ),
          // Bottom 48%: Dark glass editorial card
          el(
            'div',
            {
              display: 'flex',
              flexDirection: 'column',
              flex: 1,
              width: DAILY916_CONTENT_WIDTH,
              borderRadius: 30,
              backgroundColor: 'rgba(13, 18, 32, 0.92)',
              border: '1.5px solid rgba(255, 255, 255, 0.14)',
              overflow: 'hidden',
            },
            [
              // Top 6px club-color accent line
              el('div', {
                width: '100%',
                height: 6,
                backgroundColor: accent,
                display: 'flex',
              }),
              el(
                'div',
                {
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  flex: 1,
                  padding: '30px 36px 26px 36px',
                },
                [
                  el(
                    'div',
                    {
                      display: 'flex',
                      flexDirection: 'column',
                    },
                    [
                      // Subtle club tag
                      el(
                        'div',
                        {
                          display: 'flex',
                          flexDirection: 'row',
                          alignItems: 'center',
                          marginBottom: 14,
                        },
                        [
                          el('div', {
                            width: 9,
                            height: 9,
                            borderRadius: 999,
                            backgroundColor: accent,
                            marginRight: 10,
                            display: 'flex',
                          }),
                          el(
                            'div',
                            {
                              display: 'flex',
                              fontSize: 17,
                              fontWeight: 800,
                              letterSpacing: 2,
                              color: accent,
                            },
                            clubLabel
                          ),
                        ]
                      ),
                      // Bold Polish headline (max 3 clean lines)
                      el(
                        'div',
                        {
                          display: 'flex',
                          fontSize: headlineSize,
                          fontWeight: 800,
                          lineHeight: 1.18,
                          letterSpacing: -0.7,
                          color: '#FFFFFF',
                          marginBottom: 18,
                        },
                        headline
                      ),
                      el('div', {
                        width: 84,
                        height: 5,
                        borderRadius: 3,
                        backgroundColor: accent,
                        marginBottom: 20,
                        display: 'flex',
                      }),
                      // 2-3 crisp factual sentences
                      el(
                        'div',
                        {
                          display: 'flex',
                          fontSize: bodySize,
                          fontWeight: 500,
                          lineHeight: 1.42,
                          color: '#E2E8F0',
                        },
                        body
                      ),
                    ]
                  ),
                  // Compact editorial card footer
                  el(
                    'div',
                    {
                      display: 'flex',
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingTop: 18,
                      borderTop: '1px solid rgba(255, 255, 255, 0.11)',
                    },
                    [
                      el(
                        'div',
                        {
                          display: 'flex',
                          fontSize: 18,
                          fontWeight: 600,
                          color: 'rgba(203, 213, 225, 0.72)',
                        },
                        footerMeta
                      ),
                      el(
                        'div',
                        {
                          display: 'flex',
                          fontSize: 18,
                          fontWeight: 700,
                          color: 'rgba(255, 255, 255, 0.84)',
                        },
                        'Przesuń dalej →'
                      ),
                    ]
                  ),
                ]
              ),
            ]
          ),
        ]
      ),
    ]
  );
}

function buildDaily916ScoreRow(
  match: Daily916ScoreMatch,
  compact: boolean
): VNode {
  const longestTeam = Math.max(match.home.length, match.away.length);
  const teamFontSize = compact
    ? longestTeam > 15
      ? 23
      : 26
    : longestTeam > 15
      ? 25
      : 28;
  const scoreFontSize = match.score.length > 6 ? 28 : compact ? 34 : 38;
  const rowPadding = compact ? '18px 24px 20px 22px' : '22px 26px 24px 24px';

  const pillBg = match.isLive
    ? 'rgba(255, 55, 95, 0.24)'
    : match.isUpcoming
      ? 'rgba(255, 255, 255, 0.08)'
      : hexToRgba(match.accentHex, 0.20);
  const pillBorder = match.isLive
    ? 'rgba(255, 55, 95, 0.78)'
    : match.isUpcoming
      ? 'rgba(255, 255, 255, 0.22)'
      : hexToRgba(match.accentHex, 0.68);

  return el(
    'div',
    {
      display: 'flex',
      flexDirection: 'row',
      alignItems: 'stretch',
      width: '100%',
      borderRadius: 24,
      overflow: 'hidden',
      backgroundColor: 'rgba(14, 20, 35, 0.92)',
      border: '1.5px solid rgba(255, 255, 255, 0.13)',
      position: 'relative',
    },
    [
      // Left 5px league-color accent strip
      el('div', {
        width: 5,
        backgroundColor: match.accentHex,
        flexShrink: 0,
        display: 'flex',
      }),
      // Inner row stack
      el(
        'div',
        {
          display: 'flex',
          flexDirection: 'column',
          flex: 1,
          minWidth: 0,
          padding: rowPadding,
        },
        [
          // Top line: League badge + status badge
          el(
            'div',
            {
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: compact ? 14 : 18,
            },
            [
              el(
                'div',
                {
                  display: 'flex',
                  flexDirection: 'row',
                  alignItems: 'center',
                  padding: '5px 14px',
                  borderRadius: 999,
                  backgroundColor: hexToRgba(match.accentHex, 0.16),
                  border: `1px solid ${hexToRgba(match.accentHex, 0.45)}`,
                },
                [
                  el('div', {
                    width: 7,
                    height: 7,
                    borderRadius: 999,
                    backgroundColor: match.accentHex,
                    marginRight: 8,
                    display: 'flex',
                  }),
                  el(
                    'div',
                    {
                      display: 'flex',
                      fontSize: 15,
                      fontWeight: 800,
                      letterSpacing: 1.4,
                      color: '#E2E8F0',
                    },
                    match.league.toUpperCase()
                  ),
                ]
              ),
              el(
                'div',
                {
                  display: 'flex',
                  flexDirection: 'row',
                  alignItems: 'center',
                  padding: '5px 12px',
                  borderRadius: 999,
                  backgroundColor: match.isLive
                    ? 'rgba(255, 55, 95, 0.22)'
                    : 'rgba(255, 255, 255, 0.06)',
                  border: match.isLive
                    ? '1px solid rgba(255, 55, 95, 0.65)'
                    : '1px solid rgba(255, 255, 255, 0.14)',
                  fontSize: 14,
                  fontWeight: 800,
                  letterSpacing: 1.2,
                  color: match.isLive ? '#FF6482' : 'rgba(203, 213, 225, 0.80)',
                },
                match.status
              ),
            ]
          ),
          // Bottom matchup row: Home | Score Pill | Away
          el(
            'div',
            {
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 16,
            },
            [
              el(
                'div',
                {
                  display: 'flex',
                  flex: 1,
                  minWidth: 0,
                  justifyContent: 'flex-start',
                  fontSize: teamFontSize,
                  fontWeight: 800,
                  color: '#FFFFFF',
                  lineHeight: 1.15,
                },
                match.home
              ),
              el(
                'div',
                {
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  minWidth: 138,
                  padding: compact ? '10px 20px' : '12px 24px',
                  borderRadius: 18,
                  backgroundColor: pillBg,
                  border: `1.5px solid ${pillBorder}`,
                  fontSize: scoreFontSize,
                  fontWeight: 900,
                  letterSpacing: 0.6,
                  color: '#FFFFFF',
                  flexShrink: 0,
                },
                match.score
              ),
              el(
                'div',
                {
                  display: 'flex',
                  flex: 1,
                  minWidth: 0,
                  justifyContent: 'flex-end',
                  textAlign: 'right',
                  fontSize: teamFontSize,
                  fontWeight: 800,
                  color: '#FFFFFF',
                  lineHeight: 1.15,
                },
                match.away
              ),
            ]
          ),
        ]
      ),
    ]
  );
}

/**
 * DAILY916 TYPE 3 — WYNIKI DNIA 9:16 (type=scores)
 * Sleek Apple-Sports-style dark glass stacked score rows (up to 5 matches).
 */
function buildDaily916ScoresVNode(params: Daily916RenderParams): VNode {
  const accent = '#0A84FF';
  const matches = params.matches.slice(0, 5);
  const compact = matches.length >= 5;
  const headerTitle = fitCleanText(params.title || 'WYNIKI DNIA', 28).toUpperCase();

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
      backgroundColor: DAILY916_BG,
      backgroundImage:
        'radial-gradient(circle at 16% 16%, rgba(10, 132, 255, 0.26) 0%, rgba(7,10,18,0) 50%), radial-gradient(circle at 84% 82%, rgba(48, 209, 88, 0.20) 0%, rgba(7,10,18,0) 50%), linear-gradient(170deg, #0E162B 0%, #070A12 52%, #04060B 100%)',
      color: '#FFFFFF',
      fontFamily: 'sans-serif',
      padding: `${DAILY916_SAFE_TOP}px ${DAILY916_SAFE_RIGHT}px ${DAILY916_SAFE_BOTTOM}px ${DAILY916_SAFE_LEFT}px`,
    },
    [
      buildDaily916TopBar(params, accent),
      // Header + stacked score rows
      el(
        'div',
        {
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          flex: 1,
          marginTop: 26,
          marginBottom: 20,
        },
        [
          // "WYNIKI DNIA" header block
          el(
            'div',
            {
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'flex-end',
              justifyContent: 'space-between',
              marginBottom: compact ? 22 : 28,
            },
            [
              el('div', { display: 'flex', flexDirection: 'column' }, [
                el(
                  'div',
                  {
                    display: 'flex',
                    flexDirection: 'row',
                    alignItems: 'center',
                    marginBottom: 8,
                  },
                  [
                    el('div', {
                      width: 9,
                      height: 9,
                      borderRadius: 999,
                      backgroundColor: '#30D158',
                      marginRight: 9,
                      display: 'flex',
                    }),
                    el(
                      'div',
                      {
                        display: 'flex',
                        fontSize: 16,
                        fontWeight: 800,
                        letterSpacing: 2.2,
                        color: '#34D399',
                      },
                      'RAPORT MECZOWY'
                    ),
                  ]
                ),
                el(
                  'div',
                  {
                    display: 'flex',
                    fontSize: 54,
                    fontWeight: 900,
                    letterSpacing: -1.2,
                    lineHeight: 1.05,
                    color: '#FFFFFF',
                  },
                  headerTitle
                ),
              ]),
              el(
                'div',
                {
                  display: 'flex',
                  alignItems: 'center',
                  padding: '10px 18px',
                  borderRadius: 999,
                  backgroundColor: 'rgba(10, 132, 255, 0.18)',
                  border: '1.5px solid rgba(56, 189, 248, 0.56)',
                  fontSize: 17,
                  fontWeight: 800,
                  letterSpacing: 1.2,
                  color: '#E0F2FE',
                },
                formatPolishMatchCount(matches.length)
              ),
            ]
          ),
          // Stacked Apple-Sports-style score rows
          el(
            'div',
            {
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              flex: 1,
              gap: compact ? 16 : 22,
            },
            matches.map((m) => buildDaily916ScoreRow(m, compact))
          ),
        ]
      ),
      // Compact bottom strip inside safe zone
      el(
        'div',
        {
          position: 'relative',
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '16px 24px',
          borderRadius: 20,
          backgroundColor: 'rgba(12, 17, 30, 0.86)',
          border: '1.5px solid rgba(255, 255, 255, 0.13)',
        },
        [
          el(
            'div',
            {
              display: 'flex',
              fontSize: 20,
              fontWeight: 800,
              color: '#38BDF8',
            },
            SITE_DOMAIN
          ),
          el(
            'div',
            {
              display: 'flex',
              fontSize: 18,
              fontWeight: 600,
              color: 'rgba(226, 232, 240, 0.80)',
            },
            'Pełne statystyki i składy na żywo →'
          ),
        ]
      ),
    ]
  );
}

/**
 * DAILY916 TYPE 4 — TRANSFER / PLOTKA DNIA 9:16 (type=transfer)
 * Photo header + bold KLUB Z → KLUB DO banner + status/fee badge + player headline + 2-line summary.
 */
function buildDaily916TransferVNode(params: Daily916RenderParams): VNode {
  const statusStyle = resolveDaily916TransferStyle(params.transferStatus);
  const fromAccent = resolveClubAccentHex(params.fromClub, params.fromClub, '#94A3B8');
  const toAccent = resolveClubAccentHex(params.toClub, params.toClub, statusStyle.accent);
  const fromLabel = fitCleanText(params.fromClub || 'OBECNY KLUB', 18).toUpperCase();
  const toLabel = fitCleanText(params.toClub || 'NOWY KLUB', 18).toUpperCase();
  const clubFontSize = Math.max(fromLabel.length, toLabel.length) > 13 ? 22 : 26;
  const headline = fitCleanText(params.title, 86);
  const headlineSize = headline.length <= 42 ? 40 : headline.length <= 66 ? 35 : 31;
  const summary = fitCleanText(
    params.description ||
      params.subtitle ||
      'Rozmowy między klubami przyspieszają. Sprawdź wszystkie szczegóły i aktualny status transferu w VeloGoal.',
    180
  );
  const summarySize = summary.length > 125 ? 23 : 25;
  const feeLabel = params.fee ? fitCleanText(params.fee, 20).toUpperCase() : '';
  const monogram = buildClubMonogram(toLabel);

  return el(
    'div',
    {
      width: WIDTH,
      height: STORY_HEIGHT,
      display: 'flex',
      flexDirection: 'column',
      position: 'relative',
      overflow: 'hidden',
      backgroundColor: DAILY916_BG,
      backgroundImage: `radial-gradient(circle at 22% 16%, ${hexToRgba(statusStyle.accent, 0.28)} 0%, rgba(7,10,18,0) 52%), radial-gradient(circle at 82% 84%, ${hexToRgba(toAccent, 0.22)} 0%, rgba(7,10,18,0) 50%), linear-gradient(170deg, #0E162B 0%, #070A12 52%, #04060B 100%)`,
      color: '#FFFFFF',
      fontFamily: 'sans-serif',
      padding: `${DAILY916_SAFE_TOP}px ${DAILY916_SAFE_RIGHT}px ${DAILY916_SAFE_BOTTOM}px ${DAILY916_SAFE_LEFT}px`,
    },
    [
      buildDaily916TopBar(params, statusStyle.accent),
      el(
        'div',
        {
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          flex: 1,
          marginTop: 22,
          gap: 20,
        },
        [
          // Photo header with status & fee badges
          el(
            'div',
            {
              position: 'relative',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              width: DAILY916_CONTENT_WIDTH,
              height: DAILY916_TRANSFER_PHOTO_HEIGHT,
              borderRadius: 30,
              overflow: 'hidden',
              backgroundColor: '#0E1526',
              backgroundImage: `radial-gradient(circle at 74% 26%, ${hexToRgba(toAccent, 0.40)} 0%, rgba(14,21,38,0) 64%), linear-gradient(155deg, #17233E 0%, #0C1322 58%, #070A12 100%)`,
              border: `2px solid ${statusStyle.border}`,
              boxShadow: `0 16px 44px ${statusStyle.glow}`,
              flexShrink: 0,
            },
            [
              params.imageDataUri
                ? el(
                    'img',
                    {
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      width: DAILY916_CONTENT_WIDTH,
                      height: DAILY916_TRANSFER_PHOTO_HEIGHT,
                      objectFit: 'cover',
                      objectPosition: '50% 20%',
                    },
                    undefined,
                    {
                      src: params.imageDataUri,
                      width: DAILY916_CONTENT_WIDTH,
                      height: DAILY916_TRANSFER_PHOTO_HEIGHT,
                    }
                  )
                : el(
                    'div',
                    {
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      width: DAILY916_CONTENT_WIDTH,
                      height: DAILY916_TRANSFER_PHOTO_HEIGHT,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                    },
                    [
                      el(
                        'div',
                        {
                          display: 'flex',
                          fontSize: 120,
                          fontWeight: 900,
                          letterSpacing: 4,
                          color: 'rgba(255,255,255,0.16)',
                        },
                        monogram
                      ),
                      el('div', {
                        width: 100,
                        height: 6,
                        borderRadius: 999,
                        backgroundColor: statusStyle.accent,
                        marginTop: 10,
                        display: 'flex',
                      }),
                    ]
                  ),
              el('div', {
                position: 'absolute',
                top: 0,
                left: 0,
                width: DAILY916_CONTENT_WIDTH,
                height: DAILY916_TRANSFER_PHOTO_HEIGHT,
                display: 'flex',
                backgroundImage:
                  'linear-gradient(180deg, rgba(7,10,18,0.56) 0%, rgba(7,10,18,0.06) 34%, rgba(7,10,18,0.56) 100%)',
              }),
              // Top badge row: status pill (left) + optional fee pill (right)
              el(
                'div',
                {
                  position: 'relative',
                  display: 'flex',
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '22px 24px',
                },
                [
                  el(
                    'div',
                    {
                      display: 'flex',
                      flexDirection: 'row',
                      alignItems: 'center',
                      padding: '10px 22px',
                      borderRadius: 999,
                      backgroundColor: 'rgba(8, 12, 22, 0.88)',
                      border: `2px solid ${statusStyle.border}`,
                      boxShadow: `0 0 24px ${statusStyle.glow}`,
                    },
                    [
                      el('div', {
                        width: 10,
                        height: 10,
                        borderRadius: 999,
                        backgroundColor: statusStyle.accent,
                        marginRight: 10,
                        display: 'flex',
                      }),
                      el(
                        'div',
                        {
                          display: 'flex',
                          fontSize: 19,
                          fontWeight: 900,
                          letterSpacing: 1.6,
                          color: '#FFFFFF',
                        },
                        statusStyle.label
                      ),
                    ]
                  ),
                  feeLabel
                    ? el(
                        'div',
                        {
                          display: 'flex',
                          alignItems: 'center',
                          padding: '10px 20px',
                          borderRadius: 999,
                          backgroundColor: 'rgba(8, 12, 22, 0.88)',
                          border: '1.5px solid rgba(255, 255, 255, 0.28)',
                          fontSize: 19,
                          fontWeight: 900,
                          letterSpacing: 1,
                          color: '#FDE68A',
                        },
                        feeLabel
                      )
                    : null,
                ]
              ),
            ]
          ),
          // Bold Transfer Banner: KLUB Z -> KLUB DO
          el(
            'div',
            {
              display: 'flex',
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              width: DAILY916_CONTENT_WIDTH,
              padding: '22px 28px',
              borderRadius: 24,
              backgroundColor: 'rgba(14, 21, 37, 0.94)',
              border: `2px solid ${hexToRgba(statusStyle.accent, 0.62)}`,
              boxShadow: `0 10px 30px ${hexToRgba(statusStyle.accent, 0.18)}`,
              gap: 18,
            },
            [
              // Origin club
              el(
                'div',
                {
                  display: 'flex',
                  flexDirection: 'column',
                  flex: 1,
                  minWidth: 0,
                },
                [
                  el(
                    'div',
                    {
                      display: 'flex',
                      fontSize: 14,
                      fontWeight: 800,
                      letterSpacing: 2,
                      color: 'rgba(203, 213, 225, 0.68)',
                      marginBottom: 6,
                    },
                    'KLUB Z'
                  ),
                  el(
                    'div',
                    {
                      display: 'flex',
                      fontSize: clubFontSize,
                      fontWeight: 900,
                      color: '#E2E8F0',
                      lineHeight: 1.15,
                    },
                    fromLabel
                  ),
                  el('div', {
                    width: 64,
                    height: 4,
                    borderRadius: 999,
                    backgroundColor: fromAccent,
                    marginTop: 10,
                    display: 'flex',
                  }),
                ]
              ),
              // Center arrow circle
              el(
                'div',
                {
                  width: 58,
                  height: 58,
                  borderRadius: 999,
                  backgroundColor: statusStyle.bg,
                  border: `2px solid ${statusStyle.border}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                },
                [buildArrowRightIcon(28, '#FFFFFF')]
              ),
              // Destination club
              el(
                'div',
                {
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'flex-end',
                  flex: 1,
                  minWidth: 0,
                },
                [
                  el(
                    'div',
                    {
                      display: 'flex',
                      fontSize: 14,
                      fontWeight: 800,
                      letterSpacing: 2,
                      color: statusStyle.accent,
                      marginBottom: 6,
                    },
                    'KLUB DO'
                  ),
                  el(
                    'div',
                    {
                      display: 'flex',
                      fontSize: clubFontSize,
                      fontWeight: 900,
                      color: '#FFFFFF',
                      textAlign: 'right',
                      lineHeight: 1.15,
                    },
                    toLabel
                  ),
                  el('div', {
                    width: 64,
                    height: 4,
                    borderRadius: 999,
                    backgroundColor: toAccent,
                    marginTop: 10,
                    display: 'flex',
                  }),
                ]
              ),
            ]
          ),
          // Editorial player headline + 2-line Polish summary card
          el(
            'div',
            {
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              flex: 1,
              width: DAILY916_CONTENT_WIDTH,
              borderRadius: 28,
              backgroundColor: 'rgba(13, 18, 32, 0.92)',
              border: '1.5px solid rgba(255, 255, 255, 0.14)',
              padding: '28px 34px 24px 34px',
            },
            [
              el('div', { display: 'flex', flexDirection: 'column' }, [
                el(
                  'div',
                  {
                    display: 'flex',
                    fontSize: 16,
                    fontWeight: 800,
                    letterSpacing: 2.2,
                    color: statusStyle.accent,
                    marginBottom: 12,
                  },
                  feeLabel ? `RYNEK TRANSFEROWY · ${feeLabel}` : 'RYNEK TRANSFEROWY'
                ),
                el(
                  'div',
                  {
                    display: 'flex',
                    fontSize: headlineSize,
                    fontWeight: 800,
                    lineHeight: 1.18,
                    letterSpacing: -0.7,
                    color: '#FFFFFF',
                    marginBottom: 16,
                  },
                  headline
                ),
                el('div', {
                  width: 86,
                  height: 5,
                  borderRadius: 3,
                  backgroundColor: statusStyle.accent,
                  marginBottom: 18,
                  display: 'flex',
                }),
                el(
                  'div',
                  {
                    display: 'flex',
                    fontSize: summarySize,
                    fontWeight: 500,
                    lineHeight: 1.42,
                    color: '#CBD5E1',
                  },
                  summary
                ),
              ]),
              el(
                'div',
                {
                  display: 'flex',
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingTop: 16,
                  borderTop: '1px solid rgba(255, 255, 255, 0.11)',
                },
                [
                  el(
                    'div',
                    {
                      display: 'flex',
                      fontSize: 18,
                      fontWeight: 700,
                      color: 'rgba(203, 213, 225, 0.72)',
                    },
                    SITE_DOMAIN
                  ),
                  el(
                    'div',
                    {
                      display: 'flex',
                      fontSize: 18,
                      fontWeight: 700,
                      color: '#FFFFFF',
                    },
                    'Przesuń dalej →'
                  ),
                ]
              ),
            ]
          ),
        ]
      ),
    ]
  );
}

function buildDaily916PromoRow(opts: {
  icon: VNode;
  accentHex: string;
  value: string;
  subtitle: string;
}): VNode {
  return el(
    'div',
    {
      display: 'flex',
      flexDirection: 'row',
      alignItems: 'stretch',
      width: '100%',
      borderRadius: 26,
      backgroundColor: 'rgba(15, 21, 36, 0.90)',
      border: `1.5px solid ${hexToRgba(opts.accentHex, 0.42)}`,
      overflow: 'hidden',
    },
    [
      el('div', {
        width: 6,
        backgroundColor: opts.accentHex,
        flexShrink: 0,
        display: 'flex',
      }),
      el(
        'div',
        {
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          flex: 1,
          minWidth: 0,
          padding: '26px 28px',
        },
        [
          el(
            'div',
            {
              width: 72,
              height: 72,
              borderRadius: 20,
              backgroundColor: hexToRgba(opts.accentHex, 0.16),
              border: `1.5px solid ${hexToRgba(opts.accentHex, 0.48)}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              marginRight: 24,
            },
            [opts.icon]
          ),
          el(
            'div',
            {
              display: 'flex',
              flexDirection: 'column',
              flex: 1,
              minWidth: 0,
            },
            [
              el(
                'div',
                {
                  display: 'flex',
                  fontSize: 34,
                  fontWeight: 900,
                  letterSpacing: -0.4,
                  color: '#FFFFFF',
                  marginBottom: 6,
                },
                opts.value
              ),
              el(
                'div',
                {
                  display: 'flex',
                  fontSize: 21,
                  fontWeight: 600,
                  color: 'rgba(226, 232, 240, 0.84)',
                  lineHeight: 1.3,
                },
                opts.subtitle
              ),
            ]
          ),
        ]
      ),
    ]
  );
}

/**
 * DAILY916 TYPE 5 — FINAŁ CTA 9:16 (type=outro)
 * 3 high-contrast glass promo rows (velogoal.vercel.app, @velogoal3k, velogoal6 plain text)
 * + engagement question inside strict TikTok/Reels safe zones.
 */
function buildDaily916OutroVNode(params: Daily916RenderParams): VNode {
  const accent = '#0A84FF';
  const rawQuestion = stripLeadingEmoji(params.question || '');
  const isDefaultQuestion =
    !rawQuestion ||
    rawQuestion.toLowerCase().includes('który temat dzisiaj najmocniejszy');
  const questionHeadline = isDefaultQuestion
    ? 'Który temat dzisiaj najmocniejszy?'
    : fitCleanText(rawQuestion, 92);
  const questionSubline = 'Daj znać w komentarzu';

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
      backgroundColor: DAILY916_BG,
      backgroundImage:
        'radial-gradient(circle at 20% 20%, rgba(10, 132, 255, 0.32) 0%, rgba(7,10,18,0) 52%), radial-gradient(circle at 82% 78%, rgba(16, 185, 129, 0.26) 0%, rgba(7,10,18,0) 52%), linear-gradient(168deg, #0E172E 0%, #070A12 52%, #04060B 100%)',
      color: '#FFFFFF',
      fontFamily: 'sans-serif',
      padding: `${DAILY916_SAFE_TOP}px ${DAILY916_SAFE_RIGHT}px ${DAILY916_SAFE_BOTTOM}px ${DAILY916_SAFE_LEFT}px`,
    },
    [
      buildDaily916TopBar(params, accent),
      // Main centered editorial CTA block inside safe zone
      el(
        'div',
        {
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          flex: 1,
          width: '100%',
        },
        [
          // Brand crest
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
                  flexDirection: 'row',
                  alignItems: 'center',
                  marginBottom: 10,
                },
                [
                  el('div', {
                    width: 10,
                    height: 42,
                    borderRadius: 5,
                    backgroundImage:
                      'linear-gradient(180deg, #0A84FF 0%, #10B981 100%)',
                    marginRight: 16,
                    display: 'flex',
                  }),
                  el(
                    'div',
                    {
                      display: 'flex',
                      fontSize: 48,
                      fontWeight: 900,
                      letterSpacing: 4,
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
                  fontSize: 17,
                  fontWeight: 800,
                  letterSpacing: 3,
                  color: '#34D399',
                },
                'SERWIS PIŁKARSKI NA ŻYWO'
              ),
            ]
          ),
          // Engagement question block
          el(
            'div',
            {
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              width: '100%',
              padding: '32px 32px',
              borderRadius: 28,
              backgroundColor: 'rgba(13, 20, 36, 0.86)',
              border: '1.5px solid rgba(56, 189, 248, 0.34)',
              marginBottom: 30,
            },
            [
              el(
                'div',
                {
                  display: 'flex',
                  fontSize: questionHeadline.length > 48 ? 40 : 46,
                  fontWeight: 900,
                  lineHeight: 1.16,
                  letterSpacing: -0.9,
                  color: '#FFFFFF',
                  textAlign: 'center',
                  marginBottom: 16,
                },
                questionHeadline
              ),
              el(
                'div',
                {
                  display: 'flex',
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                },
                [
                  el(
                    'div',
                    {
                      display: 'flex',
                      fontSize: 27,
                      fontWeight: 700,
                      color: '#38BDF8',
                      marginRight: 12,
                    },
                    questionSubline
                  ),
                  el(
                    'div',
                    {
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    },
                    [buildArrowDownCircleIcon(30)]
                  ),
                ]
              ),
            ]
          ),
          // 3 high-contrast glass promo rows
          el(
            'div',
            {
              display: 'flex',
              flexDirection: 'column',
              width: '100%',
              gap: 20,
            },
            [
              buildDaily916PromoRow({
                icon: buildGlobeIcon(34),
                accentHex: '#0A84FF',
                value: SITE_DOMAIN,
                subtitle: 'wyniki, składy i 13 gier piłkarskich',
              }),
              buildDaily916PromoRow({
                icon: buildInstagramIcon(34),
                accentHex: '#EC4899',
                value: INSTAGRAM_HANDLE,
                subtitle: 'Instagram — codzienne podsumowania',
              }),
              buildDaily916PromoRow({
                icon: buildMusicIcon(34),
                accentHex: '#10B981',
                // Strictly plain text TIKTOK_NAME (NO @, NO URL)
                value: TIKTOK_NAME,
                subtitle: 'TikTok — krótkie newsy i hity dnia',
              }),
            ]
          ),
        ]
      ),
      // Bottom save/follow CTA pill inside safe zone
      el(
        'div',
        {
          position: 'relative',
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          width: '100%',
        },
        [
          el(
            'div',
            {
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '16px 32px',
              borderRadius: 999,
              backgroundColor: 'rgba(255, 255, 255, 0.08)',
              border: '1.5px solid rgba(255, 255, 255, 0.18)',
              fontSize: 21,
              fontWeight: 700,
              color: '#F1F5F9',
            },
            'Zapisz na później i obserwuj po więcej!'
          ),
        ]
      ),
    ]
  );
}

function buildDaily916VNode(params: Daily916RenderParams): VNode {
  if (params.slideType === 'news') return buildDaily916NewsVNode(params);
  if (params.slideType === 'scores') return buildDaily916ScoresVNode(params);
  if (params.slideType === 'transfer') return buildDaily916TransferVNode(params);
  if (params.slideType === 'outro') return buildDaily916OutroVNode(params);
  return buildDaily916CoverVNode(params);
}

function buildDaily916FallbackSvg(params: Daily916RenderParams): string {
  const counterLabel = `${params.slideNum}/${params.slideTotal}`;
  const accent = params.accentHex || '#0A84FF';
  const safeX = DAILY916_SAFE_LEFT;
  const safeRightX = WIDTH - DAILY916_SAFE_RIGHT;
  const safeW = DAILY916_CONTENT_WIDTH;

  if (params.slideType === 'scores') {
    const rowsSvg = params.matches
      .slice(0, 5)
      .map((m, idx) => {
        const y = 410 + idx * 214;
        return `
  <rect x="${safeX}" y="${y}" width="${safeW}" height="184" rx="24" fill="rgba(14,20,35,0.92)" stroke="rgba(255,255,255,0.14)" stroke-width="1.5"/>
  <rect x="${safeX}" y="${y}" width="6" height="184" rx="3" fill="${m.accentHex}"/>
  <text x="${safeX + 28}" y="${y + 48}" fill="${m.accentHex}" font-family="DejaVu Sans, Arial, sans-serif" font-size="18" font-weight="800">${escapeXml(m.league.toUpperCase())}</text>
  <text x="${safeRightX - 28}" y="${y + 48}" text-anchor="end" fill="#94A3B8" font-family="DejaVu Sans, Arial, sans-serif" font-size="16" font-weight="700">${escapeXml(m.status)}</text>
  <text x="${safeX + 28}" y="${y + 124}" fill="#FFFFFF" font-family="DejaVu Sans, Arial, sans-serif" font-size="28" font-weight="800">${escapeXml(m.home)}</text>
  <text x="${safeX + safeW / 2}" y="${y + 128}" text-anchor="middle" fill="#38BDF8" font-family="DejaVu Sans, Arial, sans-serif" font-size="36" font-weight="900">${escapeXml(m.score)}</text>
  <text x="${safeRightX - 28}" y="${y + 124}" text-anchor="end" fill="#FFFFFF" font-family="DejaVu Sans, Arial, sans-serif" font-size="28" font-weight="800">${escapeXml(m.away)}</text>`;
      })
      .join('\n');

    return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${STORY_HEIGHT}" viewBox="0 0 ${WIDTH} ${STORY_HEIGHT}">
  <rect width="${WIDTH}" height="${STORY_HEIGHT}" fill="${DAILY916_BG}"/>
  <text x="${safeX}" y="220" fill="#FFFFFF" font-family="DejaVu Sans, Arial, sans-serif" font-size="30" font-weight="900">VELOGOAL DAILY · ${escapeXml(params.dateLabel)}</text>
  <text x="${safeRightX}" y="220" text-anchor="end" fill="#FFFFFF" font-family="DejaVu Sans, Arial, sans-serif" font-size="22" font-weight="800">${escapeXml(counterLabel)}</text>
  <text x="${safeX}" y="346" fill="#FFFFFF" font-family="DejaVu Sans, Arial, sans-serif" font-size="54" font-weight="900">WYNIKI DNIA</text>
  ${rowsSvg}
  <text x="${safeX}" y="1620" fill="#38BDF8" font-family="DejaVu Sans, Arial, sans-serif" font-size="24" font-weight="800">${escapeXml(SITE_DOMAIN)}</text>
</svg>`;
  }

  if (params.slideType === 'outro') {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${STORY_HEIGHT}" viewBox="0 0 ${WIDTH} ${STORY_HEIGHT}">
  <rect width="${WIDTH}" height="${STORY_HEIGHT}" fill="${DAILY916_BG}"/>
  <text x="${safeX}" y="220" fill="#FFFFFF" font-family="DejaVu Sans, Arial, sans-serif" font-size="30" font-weight="900">VELOGOAL DAILY · ${escapeXml(params.dateLabel)}</text>
  <text x="${safeRightX}" y="220" text-anchor="end" fill="#FFFFFF" font-family="DejaVu Sans, Arial, sans-serif" font-size="22" font-weight="800">${escapeXml(counterLabel)}</text>
  <text x="${safeX + safeW / 2}" y="520" text-anchor="middle" fill="#FFFFFF" font-family="DejaVu Sans, Arial, sans-serif" font-size="48" font-weight="900">Który temat dzisiaj najmocniejszy?</text>
  <text x="${safeX + safeW / 2}" y="582" text-anchor="middle" fill="#38BDF8" font-family="DejaVu Sans, Arial, sans-serif" font-size="28" font-weight="700">Daj znać w komentarzu</text>
  <rect x="${safeX}" y="680" width="${safeW}" height="156" rx="24" fill="rgba(15,21,36,0.92)" stroke="#0A84FF" stroke-width="2"/>
  <text x="${safeX + 36}" y="754" fill="#FFFFFF" font-family="DejaVu Sans, Arial, sans-serif" font-size="34" font-weight="900">${escapeXml(SITE_DOMAIN)}</text>
  <text x="${safeX + 36}" y="802" fill="#CBD5E1" font-family="DejaVu Sans, Arial, sans-serif" font-size="22" font-weight="600">wyniki, składy i 13 gier piłkarskich</text>
  <rect x="${safeX}" y="868" width="${safeW}" height="156" rx="24" fill="rgba(15,21,36,0.92)" stroke="#EC4899" stroke-width="2"/>
  <text x="${safeX + 36}" y="942" fill="#FFFFFF" font-family="DejaVu Sans, Arial, sans-serif" font-size="34" font-weight="900">${escapeXml(INSTAGRAM_HANDLE)}</text>
  <text x="${safeX + 36}" y="990" fill="#CBD5E1" font-family="DejaVu Sans, Arial, sans-serif" font-size="22" font-weight="600">Instagram</text>
  <rect x="${safeX}" y="1056" width="${safeW}" height="156" rx="24" fill="rgba(15,21,36,0.92)" stroke="#10B981" stroke-width="2"/>
  <text x="${safeX + 36}" y="1130" fill="#FFFFFF" font-family="DejaVu Sans, Arial, sans-serif" font-size="34" font-weight="900">${escapeXml(TIKTOK_NAME)}</text>
  <text x="${safeX + 36}" y="1178" fill="#CBD5E1" font-family="DejaVu Sans, Arial, sans-serif" font-size="22" font-weight="600">TikTok</text>
</svg>`;
  }

  const headlineLines = wrapTextLines(fitCleanText(params.title, 108), 24, 4);
  const bodyText =
    params.slideType === 'transfer'
      ? `${params.fromClub.toUpperCase()} → ${params.toClub.toUpperCase()} · ${params.description || params.subtitle}`
      : params.description || params.subtitle;
  const bodyLines = wrapTextLines(fitCleanText(bodyText, 220), 38, 4);
  const bodyStartY = 860 + headlineLines.length * 68 + 44;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${STORY_HEIGHT}" viewBox="0 0 ${WIDTH} ${STORY_HEIGHT}">
  <rect width="${WIDTH}" height="${STORY_HEIGHT}" fill="${DAILY916_BG}"/>
  <text x="${safeX}" y="220" fill="#FFFFFF" font-family="DejaVu Sans, Arial, sans-serif" font-size="30" font-weight="900">VELOGOAL DAILY · ${escapeXml(params.dateLabel)}</text>
  <text x="${safeRightX}" y="220" text-anchor="end" fill="#FFFFFF" font-family="DejaVu Sans, Arial, sans-serif" font-size="22" font-weight="800">${escapeXml(counterLabel)}</text>
  <text x="${safeX}" y="784" fill="${accent}" font-family="DejaVu Sans, Arial, sans-serif" font-size="24" font-weight="800">${escapeXml((params.club || params.badge || 'VELOGOAL').toUpperCase())}</text>
  ${headlineLines
    .map(
      (line, idx) =>
        `<text x="${safeX}" y="${860 + idx * 68}" fill="#FFFFFF" font-family="DejaVu Sans, Arial, sans-serif" font-size="50" font-weight="900">${escapeXml(line)}</text>`
    )
    .join('\n')}
  ${bodyLines
    .map(
      (line, idx) =>
        `<text x="${safeX}" y="${bodyStartY + idx * 42}" fill="#CBD5E1" font-family="DejaVu Sans, Arial, sans-serif" font-size="26" font-weight="500">${escapeXml(line)}</text>`
    )
    .join('\n')}
  <text x="${safeX}" y="1610" fill="#FFFFFF" font-family="DejaVu Sans, Arial, sans-serif" font-size="24" font-weight="800">${escapeXml(params.handle)}</text>
  <text x="${safeRightX}" y="1610" text-anchor="end" fill="#38BDF8" font-family="DejaVu Sans, Arial, sans-serif" font-size="22" font-weight="800">Przesuń w lewo →</text>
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

    // Vertical 9:16 "VeloGoal Daily" Slide Engine (mode=daily916, 1080x1920px)
    if (rawMode === 'daily916') {
      const slideType = parseDaily916Type(searchParams.get('type') || 'cover');
      const parsedTotal = Number.parseInt(searchParams.get('total') || '5', 10);
      const slideTotal =
        Number.isFinite(parsedTotal) && parsedTotal >= 2 && parsedTotal <= 12
          ? parsedTotal
          : 5;
      const defaultNumByType: Record<Daily916SlideType, number> = {
        cover: 1,
        news: 2,
        scores: 3,
        transfer: 4,
        outro: slideTotal,
      };
      const parsedNum = Number.parseInt(
        searchParams.get('num') || searchParams.get('slide') || '',
        10
      );
      const slideNum =
        Number.isFinite(parsedNum) && parsedNum >= 1 && parsedNum <= slideTotal
          ? parsedNum
          : defaultNumByType[slideType];

      const dateLabel = cleanOgText(
        searchParams.get('date') || getTodayPolishDate(),
        16
      );
      const handle = normalizeHandle(
        stripAllHtml(searchParams.get('handle') || INSTAGRAM_HANDLE)
      );
      const club = cleanOgText(
        searchParams.get('club') || searchParams.get('tag') || 'PIŁKA NOŻNA',
        28
      );
      const title = cleanOgText(
        searchParams.get('title') ||
          searchParams.get('headline') ||
          searchParams.get('player') ||
          (slideType === 'scores'
            ? 'WYNIKI DNIA'
            : slideType === 'transfer'
              ? 'Gorący temat transferowy dnia'
              : 'Najważniejszy temat piłkarski dnia'),
        112
      );
      const subtitle = cleanOgText(
        searchParams.get('subtitle') || searchParams.get('sub') || '',
        140
      );
      const description = cleanOgText(
        searchParams.get('description') ||
          searchParams.get('body') ||
          searchParams.get('summary') ||
          subtitle ||
          '',
        300
      );
      const badge = cleanOgText(
        searchParams.get('badge') ||
          searchParams.get('category') ||
          (slideType === 'cover' ? '🔥 TEMAT DNIA' : '🔥 TEMAT'),
        26
      );
      const sourceName = cleanOgText(searchParams.get('source') || '', 36);
      const fromClub = cleanOgText(
        searchParams.get('from') ||
          searchParams.get('clubFrom') ||
          searchParams.get('fromClub') ||
          'OBECNY KLUB',
        24
      );
      const toClub = cleanOgText(
        searchParams.get('to') ||
          searchParams.get('clubTo') ||
          searchParams.get('toClub') ||
          'NOWY KLUB',
        24
      );
      const fee = cleanOgText(
        searchParams.get('fee') ||
          searchParams.get('price') ||
          searchParams.get('value') ||
          '',
        22
      );
      const transferStatus = cleanOgText(
        searchParams.get('status') ||
          searchParams.get('badge') ||
          'GORĄCA PLOTKA',
        24
      );
      const question = cleanOgText(
        searchParams.get('question') ||
          'Który temat dzisiaj najmocniejszy? Daj znać w komentarzu',
        120
      );

      const accentHex = resolveDaily4Accent(
        slideType === 'transfer' ? toClub : club,
        title,
        searchParams.get('accent') || undefined
      );

      const rawImg =
        searchParams.get('img') ||
        searchParams.get('image') ||
        searchParams.get('imageUrl') ||
        '';
      const rawArticleUrl =
        searchParams.get('articleUrl') || searchParams.get('url') || '';

      let sharpModule: (typeof import('sharp'))['default'] | null = null;
      try {
        sharpModule = (await import('sharp')).default;
      } catch (sharpErr) {
        console.error('[api/og] daily916 sharp unavailable:', sharpErr);
      }

      const needsPhoto =
        (slideType === 'cover' ||
          slideType === 'news' ||
          slideType === 'transfer') &&
        (Boolean(rawImg) || Boolean(rawArticleUrl));

      let imageDataUri: string | null = null;
      if (needsPhoto) {
        const targetPhotoWidth =
          slideType === 'cover' ? WIDTH : DAILY916_CONTENT_WIDTH;
        const targetPhotoHeight =
          slideType === 'cover'
            ? STORY_HEIGHT
            : slideType === 'news'
              ? DAILY916_NEWS_PHOTO_HEIGHT
              : DAILY916_TRANSFER_PHOTO_HEIGHT;
        imageDataUri = await resolveBestPhotoDataUri(rawImg, rawArticleUrl, {
          sharpModule,
          variant: 'cover',
          width: targetPhotoWidth,
          height: targetPhotoHeight,
          minWidth: slideType === 'cover' ? MIN_HERO_PHOTO_WIDTH : MIN_BOX_THUMB_WIDTH,
        });
      }

      const matches =
        slideType === 'scores' ? parseDaily916Matches(searchParams) : [];

      const daily916Params: Daily916RenderParams = {
        slideType,
        slideNum,
        slideTotal,
        dateLabel,
        handle,
        title,
        subtitle,
        description,
        club,
        badge,
        sourceName,
        accentHex,
        imageDataUri,
        matches,
        fromClub,
        toClub,
        fee,
        transferStatus,
        question,
      };

      const wantsPng = (searchParams.get('format') || '').toLowerCase() === 'png';
      let daily916PngBuffer: Buffer | null = null;
      try {
        const { ImageResponse } = await import('@vercel/og');
        try {
          const imageResponse = new ImageResponse(
            buildDaily916VNode(daily916Params) as never,
            { width: WIDTH, height: STORY_HEIGHT }
          );
          daily916PngBuffer = Buffer.from(await imageResponse.arrayBuffer());
        } catch (primaryErr) {
          console.error('[api/og] daily916 ImageResponse with photo failed:', primaryErr);
          const fallbackResponse = new ImageResponse(
            buildDaily916VNode({ ...daily916Params, imageDataUri: null }) as never,
            { width: WIDTH, height: STORY_HEIGHT }
          );
          daily916PngBuffer = Buffer.from(await fallbackResponse.arrayBuffer());
        }
      } catch (ogErr) {
        console.error('[api/og] daily916 @vercel/og unavailable:', ogErr);
      }

      if (daily916PngBuffer && sharpModule && !wantsPng) {
        const jpegBuffer = await sharpModule(daily916PngBuffer)
          .flatten({ background: DAILY916_BG })
          .jpeg({ quality: 92, progressive: true })
          .toBuffer();
        res.setHeader('Content-Type', 'image/jpeg');
        res.setHeader('Content-Length', String(jpegBuffer.length));
        res.setHeader('Cache-Control', cacheControl);
        res.status(200).send(jpegBuffer);
        return;
      }

      if (daily916PngBuffer) {
        res.setHeader('Content-Type', 'image/png');
        res.setHeader('Content-Length', String(daily916PngBuffer.length));
        res.setHeader('Cache-Control', cacheControl);
        res.status(200).send(daily916PngBuffer);
        return;
      }

      const fallbackSvg = buildDaily916FallbackSvg(daily916Params);
      if (sharpModule) {
        const converted = wantsPng
          ? await sharpModule(Buffer.from(fallbackSvg))
              .resize(WIDTH, STORY_HEIGHT)
              .png()
              .toBuffer()
          : await sharpModule(Buffer.from(fallbackSvg))
              .resize(WIDTH, STORY_HEIGHT)
              .flatten({ background: DAILY916_BG })
              .jpeg({ quality: 92, progressive: true })
              .toBuffer();
        res.setHeader('Content-Type', wantsPng ? 'image/png' : 'image/jpeg');
        res.setHeader('Content-Length', String(converted.length));
        res.setHeader('Cache-Control', cacheControl);
        res.status(200).send(converted);
        return;
      }

      res.setHeader('Content-Type', 'image/svg+xml');
      res.setHeader('Cache-Control', cacheControl);
      res.status(200).send(fallbackSvg);
      return;
    }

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

    // Flagship 4-slide "Podsumowanie 7 Newsów" Daily Roundup Engine (1080x1350px 4:5)
    if (rawMode === 'daily4') {
      const dailySlide = parseDaily4SlideNum(searchParams.get('slide') || '1');
      const dateLabel = cleanOgText(
        searchParams.get('date') || getTodayPolishDate(),
        16
      );
      const handle = normalizeHandle(
        stripAllHtml(searchParams.get('handle') || INSTAGRAM_HANDLE)
      );

      let sharpModule: (typeof import('sharp'))['default'] | null = null;
      try {
        sharpModule = (await import('sharp')).default;
      } catch (sharpErr) {
        console.error('[api/og] daily4 sharp unavailable:', sharpErr);
      }

      // Slide 1 hero params (accept direct params, t1/d1/c1/i1, or items[0])
      const jsonItemsForHero = dailySlide === 1 ? parseDaily4JsonItems(searchParams) : [];
      const firstJsonItem = jsonItemsForHero[0];
      const heroTitle = cleanOgText(
        searchParams.get('title') ||
          searchParams.get('t1') ||
          firstJsonItem?.title ||
          'Najważniejszy temat piłkarski dnia',
        110
      );
      const heroSub = cleanOgText(
        searchParams.get('description') ||
          searchParams.get('subtitle') ||
          searchParams.get('sub') ||
          searchParams.get('body') ||
          searchParams.get('d1') ||
          firstJsonItem?.description ||
          '',
        125
      );
      const heroClub = cleanOgText(
        searchParams.get('club') ||
          searchParams.get('tag') ||
          searchParams.get('c1') ||
          firstJsonItem?.club ||
          'PIŁKA NOŻNA',
        28
      );
      const heroBadge = cleanOgText(
        searchParams.get('badge') || 'TEMAT DNIA',
        22
      );
      const heroAccentHex = resolveDaily4Accent(
        heroClub,
        heroTitle,
        searchParams.get('accent') || searchParams.get('a1') || firstJsonItem?.accent
      );
      const heroRawImg =
        searchParams.get('img') || searchParams.get('i1') || firstJsonItem?.img || '';
      const heroRawArticleUrl =
        searchParams.get('articleUrl') ||
        searchParams.get('url') ||
        searchParams.get('u1') ||
        firstJsonItem?.articleUrl ||
        '';

      let heroImageDataUri: string | null = null;
      if (dailySlide === 1 && (heroRawImg || heroRawArticleUrl)) {
        heroImageDataUri = await resolveBestPhotoDataUri(
          heroRawImg,
          heroRawArticleUrl,
          {
            sharpModule,
            variant: 'cover',
            width: WIDTH,
            height: HEIGHT,
            minWidth: MIN_HERO_PHOTO_WIDTH,
          }
        );
      }

      // Slides 2 & 3: resolve 3 crisp thumbnails in parallel (minWidth >= 360px, with og:image fallback)
      let resolvedBoxItems: Daily4BoxItemResolved[] = [];
      if (dailySlide === 2 || dailySlide === 3) {
        const rawBoxItems = extractDaily4BoxItemsForSlide(searchParams, dailySlide);
        const startNumber = dailySlide === 2 ? 2 : 5;
        resolvedBoxItems = await Promise.all(
          rawBoxItems.map(async (item, idx) => {
            const numberLabel = String(startNumber + idx).padStart(2, '0');
            const cleanItem: Daily4BoxItemInput = {
              ...item,
              title: cleanOgText(item.title, 96),
              description: cleanOgText(item.description, 122),
              club: cleanOgText(item.club || 'PIŁKA NOŻNA', 26),
            };
            const accentHex = resolveDaily4Accent(cleanItem.club, cleanItem.title, cleanItem.accent);
            const imageDataUri =
              cleanItem.img || cleanItem.articleUrl
                ? await withTimeout(
                    resolveBestPhotoDataUri(cleanItem.img, cleanItem.articleUrl, {
                      sharpModule,
                      variant: 'cover',
                      width: DAILY4_THUMB_WIDTH * 2,
                      height: DAILY4_THUMB_HEIGHT * 2,
                      minWidth: MIN_BOX_THUMB_WIDTH,
                      timeoutMs: DAILY4_THUMB_TIMEOUT_MS,
                    }),
                    DAILY4_THUMB_TIMEOUT_MS + 600,
                    null
                  )
                : null;
            return {
              ...cleanItem,
              numberLabel,
              accentHex,
              imageDataUri,
            };
          })
        );
      }

      const daily4Params: Daily4RenderParams = {
        slide: dailySlide,
        dateLabel,
        handle,
        heroTitle,
        heroSub,
        heroClub,
        heroBadge,
        heroAccentHex,
        heroImageDataUri,
        items: resolvedBoxItems,
      };

      let dailyPngBuffer: Buffer | null = null;
      try {
        const { ImageResponse } = await import('@vercel/og');
        try {
          const imageResponse = new ImageResponse(
            buildDaily4VNode(daily4Params) as never,
            { width: WIDTH, height: HEIGHT }
          );
          dailyPngBuffer = Buffer.from(await imageResponse.arrayBuffer());
        } catch (primaryErr) {
          console.error('[api/og] daily4 ImageResponse with photo failed:', primaryErr);
          const photoFreeParams: Daily4RenderParams = {
            ...daily4Params,
            heroImageDataUri: null,
            items: daily4Params.items.map((it) => ({ ...it, imageDataUri: null })),
          };
          const fallbackResponse = new ImageResponse(
            buildDaily4VNode(photoFreeParams) as never,
            { width: WIDTH, height: HEIGHT }
          );
          dailyPngBuffer = Buffer.from(await fallbackResponse.arrayBuffer());
        }
      } catch (ogErr) {
        console.error('[api/og] daily4 @vercel/og unavailable:', ogErr);
      }

      // Prefer JPEG for Meta Instagram Graph API compatibility
      if (dailyPngBuffer && sharpModule) {
        const jpegBuffer = await sharpModule(dailyPngBuffer)
          .flatten({ background: DAILY4_BG })
          .jpeg({ quality: 92, progressive: true })
          .toBuffer();
        res.setHeader('Content-Type', 'image/jpeg');
        res.setHeader('Content-Length', String(jpegBuffer.length));
        res.setHeader('Cache-Control', cacheControl);
        res.status(200).send(jpegBuffer);
        return;
      }

      if (dailyPngBuffer) {
        res.setHeader('Content-Type', 'image/png');
        res.setHeader('Content-Length', String(dailyPngBuffer.length));
        res.setHeader('Cache-Control', cacheControl);
        res.status(200).send(dailyPngBuffer);
        return;
      }

      const fallbackSvg = buildDaily4FallbackSvg(daily4Params);
      if (sharpModule) {
        const jpegBuffer = await sharpModule(Buffer.from(fallbackSvg))
          .resize(WIDTH, HEIGHT)
          .flatten({ background: DAILY4_BG })
          .jpeg({ quality: 92, progressive: true })
          .toBuffer();
        res.setHeader('Content-Type', 'image/jpeg');
        res.setHeader('Content-Length', String(jpegBuffer.length));
        res.setHeader('Cache-Control', cacheControl);
        res.status(200).send(jpegBuffer);
        return;
      }

      res.setHeader('Content-Type', 'image/svg+xml');
      res.setHeader('Cache-Control', cacheControl);
      res.status(200).send(fallbackSvg);
      return;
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

    const dateLabel = cleanOgText(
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

    const title = cleanOgText(
      searchParams.get('title') || 'VeloGoal — Najważniejsze wiadomości piłkarskie',
      128
    );
    const rawDescription =
      searchParams.get('description') ||
      searchParams.get('body') ||
      searchParams.get('subtitle') ||
      '';
    const description = cleanOgText(rawDescription, 460);
    const sourceName = cleanOgText(searchParams.get('source') || '', 44);
    const badge = cleanOgText(searchParams.get('badge') || palette.defaultBadge, 24);
    const club = cleanOgText(searchParams.get('club') || 'VELOGOAL', 32);
    const handle = normalizeHandle(stripAllHtml(searchParams.get('handle') || '@velogoal3k'));
    const question = cleanOgText(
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
          minWidth: photoVariant === 'cover' ? MIN_HERO_PHOTO_WIDTH : MIN_BOX_THUMB_WIDTH,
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
