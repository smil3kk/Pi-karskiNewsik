import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { ImageResponse } from '@vercel/og';
import type { FormResult, Language } from '../src/types/portal';
import { formatClubLabel, isFreeAgentClub } from './club-matcher';

export type OgFormat = 'ig' | 'tiktok';

export const OG_CACHE_CONTROL_HEADER = 'public, max-age=3600, s-maxage=86400';

export interface OgDimensions {
  width: number;
  height: number;
  padTop: number;
  padBottom: number;
  padX: number;
  isVertical: boolean;
}

/**
 * Returns canvas dimensions and safe-area margins:
 * - ig: 1080 × 1350 (Instagram 4:5 portrait)
 * - tiktok: 1080 × 1920 (TikTok / Reels 9:16 vertical, keeping >=15% top and >=22% bottom safe margins)
 */
export function getOgDimensions(format: OgFormat): OgDimensions {
  if (format === 'tiktok') {
    return {
      width: 1080,
      height: 1920,
      padTop: 288, // 15% of 1920px
      padBottom: 424, // >22% of 1920px (422.4px)
      padX: 64,
      isVertical: true,
    };
  }
  return {
    width: 1080,
    height: 1350,
    padTop: 56,
    padBottom: 56,
    padX: 64,
    isVertical: false,
  };
}

export function parseOgFormat(raw: unknown): OgFormat {
  const val = String(raw || 'ig').toLowerCase().trim();
  return val === 'tiktok' || val === '9:16' || val === 'reels' ? 'tiktok' : 'ig';
}

export function parseOgLang(raw: unknown): Language {
  const val = String(raw || 'pl').toLowerCase().trim();
  return val === 'en' ? 'en' : 'pl';
}

interface LoadedOgFonts {
  barlowExtraBold: ArrayBuffer;
  interSemiBold: ArrayBuffer;
}

let cachedFonts: LoadedOgFonts | null = null;

function readFontArrayBuffer(filePath: string): ArrayBuffer {
  const buf = fs.readFileSync(filePath);
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
}

/**
 * Loads self-hosted TTF fonts from /public/fonts and caches them in memory.
 */
export function loadOgFonts(fontsDir?: string): LoadedOgFonts {
  if (cachedFonts && !fontsDir) return cachedFonts;
  const baseDir = fontsDir ?? path.resolve(process.cwd(), 'public/fonts');
  const barlowPath = path.join(baseDir, 'BarlowCondensed-ExtraBold.ttf');
  const interPath = path.join(baseDir, 'Inter-SemiBold.ttf');

  const loaded: LoadedOgFonts = {
    barlowExtraBold: readFontArrayBuffer(barlowPath),
    interSemiBold: readFontArrayBuffer(interPath),
  };

  if (!fontsDir) {
    cachedFonts = loaded;
  }
  return loaded;
}

function getMimeFromPath(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  return 'image/jpeg';
}

/**
 * Resolves a local asset path or remote image URL into a Satori-compatible data URI.
 * Returns null if the image is missing or fails to fetch so the SVG stadium fallback activates.
 */
export async function resolvePhotoDataUri(
  imageUrl: string | null | undefined,
  fetchImpl: typeof fetch = fetch
): Promise<string | null> {
  if (!imageUrl || !imageUrl.trim()) return null;
  const trimmed = imageUrl.trim();

  if (trimmed.startsWith('data:image/')) {
    return trimmed;
  }

  // Local workspace asset path (e.g. /src/assets/images/hero_ucl_stadium_....jpg)
  if (trimmed.startsWith('/')) {
    const absPath = path.resolve(process.cwd(), trimmed.replace(/^\/+/, ''));
    if (fs.existsSync(absPath) && fs.statSync(absPath).isFile()) {
      const mime = getMimeFromPath(absPath);
      const b64 = fs.readFileSync(absPath).toString('base64');
      return `data:${mime};base64,${b64}`;
    }
    return null;
  }

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const res = await fetchImpl(trimmed, {
        signal: AbortSignal.timeout(4000),
        headers: { Accept: 'image/*' },
      });
      if (!res.ok) return null;
      const contentType = res.headers.get('content-type') || 'image/jpeg';
      if (!contentType.startsWith('image/')) return null;
      const arr = await res.arrayBuffer();
      if (arr.byteLength === 0 || arr.byteLength > 8 * 1024 * 1024) return null;
      const b64 = Buffer.from(arr).toString('base64');
      return `data:${contentType.split(';')[0]};base64,${b64}`;
    } catch {
      return null;
    }
  }

  return null;
}

// --- Shared Broadcast UI Primitives (Satori-safe inline flexbox) ---

function PortalWatermark() {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        padding: '10px 18px',
        borderRadius: '14px',
        backgroundColor: 'rgba(7, 9, 14, 0.78)',
        border: '1.5px solid rgba(255, 255, 255, 0.16)',
      }}
    >
      <svg width="26" height="26" viewBox="0 0 32 32">
        <rect x="2" y="2" width="28" height="28" rx="8" fill="#C6FF00" />
        <path
          d="M7 18H12L15 10L18 22L21 15H25"
          stroke="#07090E"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </svg>
      <div
        style={{
          display: 'flex',
          alignItems: 'baseline',
          fontFamily: 'Barlow Condensed',
          fontWeight: 800,
          fontSize: '30px',
          letterSpacing: '0.04em',
          color: '#FFFFFF',
        }}
      >
        <span>PITCH</span>
        <span style={{ color: '#C6FF00' }}>PULSE</span>
      </div>
    </div>
  );
}

function StadiumGridFallbackSvg({ width, height }: { width: number; height: number }) {
  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      style={{ position: 'absolute', top: 0, left: 0 }}
    >
      <defs>
        <radialGradient id="stadiumGlowTop" cx="82%" cy="16%" r="55%">
          <stop offset="0%" stopColor="rgba(198,255,0,0.28)" />
          <stop offset="55%" stopColor="rgba(0,229,255,0.10)" />
          <stop offset="100%" stopColor="rgba(7,9,14,0)" />
        </radialGradient>
        <radialGradient id="stadiumGlowBottom" cx="20%" cy="84%" r="55%">
          <stop offset="0%" stopColor="rgba(0,229,255,0.22)" />
          <stop offset="100%" stopColor="rgba(7,9,14,0)" />
        </radialGradient>
      </defs>
      <rect width={width} height={height} fill="#07090E" />
      <rect width={width} height={height} fill="url(#stadiumGlowTop)" />
      <rect width={width} height={height} fill="url(#stadiumGlowBottom)" />
      {/* Geometric pitch / stadium grid lines */}
      <g stroke="rgba(255,255,255,0.06)" strokeWidth="1.5" fill="none">
        {Array.from({ length: 12 }, (_, i) => (
          <line key={`v-${i}`} x1={(i + 1) * 90} y1={0} x2={(i + 1) * 90} y2={height} />
        ))}
        {Array.from({ length: 18 }, (_, i) => (
          <line key={`h-${i}`} x1={0} y1={(i + 1) * 110} x2={width} y2={(i + 1) * 110} />
        ))}
      </g>
      {/* Center pitch circle & halfway line */}
      <g stroke="rgba(198,255,0,0.14)" strokeWidth="2.5" fill="none">
        <line x1={0} y1={height * 0.44} x2={width} y2={height * 0.44} />
        <circle cx={width / 2} cy={height * 0.44} r={190} />
        <circle cx={width / 2} cy={height * 0.44} r={10} fill="rgba(198,255,0,0.35)" />
        <rect x={width * 0.22} y={height * 0.08} width={width * 0.56} height={180} rx={6} />
      </g>
    </svg>
  );
}

function PitchPatternOverlaySvg({ width, height }: { width: number; height: number }) {
  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      style={{ position: 'absolute', top: 0, left: 0 }}
    >
      <defs>
        <radialGradient id="radLime" cx="80%" cy="18%" r="58%">
          <stop offset="0%" stopColor="rgba(198,255,0,0.22)" />
          <stop offset="100%" stopColor="rgba(7,9,14,0)" />
        </radialGradient>
        <radialGradient id="radCyan" cx="18%" cy="82%" r="54%">
          <stop offset="0%" stopColor="rgba(0,229,255,0.18)" />
          <stop offset="100%" stopColor="rgba(7,9,14,0)" />
        </radialGradient>
      </defs>
      <rect width={width} height={height} fill="#07090E" />
      <rect width={width} height={height} fill="url(#radLime)" />
      <rect width={width} height={height} fill="url(#radCyan)" />
      <g stroke="rgba(255,255,255,0.055)" strokeWidth="2" fill="none">
        <rect x="44" y="44" width={width - 88} height={height - 88} rx="24" />
        <line x1="44" y1={height / 2} x2={width - 44} y2={height / 2} />
        <circle cx={width / 2} cy={height / 2} r="170" />
        <circle cx={width / 2} cy={height / 2} r="8" fill="rgba(198,255,0,0.25)" />
        <rect x={width / 2 - 220} y="44" width="440" height="150" />
        <rect x={width / 2 - 220} y={height - 194} width="440" height="150" />
      </g>
    </svg>
  );
}

function ClubShieldSvg({
  shortName,
  primaryColor,
  secondaryColor,
  size = 86,
}: {
  shortName: string;
  primaryColor: string;
  secondaryColor: string;
  size?: number;
}) {
  const isLightPrimary =
    primaryColor.toUpperCase() === '#E2E8F0' ||
    primaryColor.toUpperCase() === '#F8FAFC' ||
    primaryColor.toUpperCase() === '#FDE100' ||
    primaryColor.toUpperCase() === '#FACC15';

  return (
    <div
      style={{
        display: 'flex',
        position: 'relative',
        width: `${size}px`,
        height: `${Math.round(size * 1.1)}px`,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
    >
      <svg
        width={size}
        height={Math.round(size * 1.1)}
        viewBox="0 0 40 44"
        style={{ position: 'absolute', top: 0, left: 0 }}
      >
        <path
          d="M20 2L36 7.5V21C36 31.2 29.1 38.4 20 42C10.9 38.4 4 31.2 4 21V7.5L20 2Z"
          fill={primaryColor}
          stroke="rgba(255,255,255,0.45)"
          strokeWidth="1.8"
        />
        <path
          d="M20 5.5L32.5 9.8V20.8C32.5 28.9 27.1 34.8 20 37.9C12.9 34.8 7.5 28.9 7.5 20.8V9.8L20 5.5Z"
          fill="none"
          stroke={secondaryColor}
          strokeWidth="2.2"
        />
      </svg>
      <span
        style={{
          fontFamily: 'Barlow Condensed',
          fontWeight: 800,
          fontSize: `${Math.round(size * 0.34)}px`,
          color: isLightPrimary ? '#07090E' : '#FFFFFF',
          letterSpacing: '0.03em',
          zIndex: 2,
        }}
      >
        {shortName.slice(0, 3).toUpperCase()}
      </span>
    </div>
  );
}

function StarIcon({ filled, size = 34 }: { filled: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24">
      <path
        d="M12 2L14.95 8.26L21.8 9.27L16.9 14.04L18.06 20.86L12 17.64L5.94 20.86L7.1 14.04L2.2 9.27L9.05 8.26L12 2Z"
        fill={filled ? '#C6FF00' : 'rgba(255,255,255,0.14)'}
        stroke={filled ? '#C6FF00' : 'rgba(255,255,255,0.28)'}
        strokeWidth="1.2"
      />
    </svg>
  );
}

function buildMonogram(name: string): string {
  const words = name
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'FC';
  if (words.length === 1) return words[0].slice(0, 3).toUpperCase();
  return words
    .slice(0, 3)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
}

// --- Template 1: NEWS POSTER (/api/og/news/:id) ---

export interface NewsPosterInput {
  id: string;
  leagueLabel: string;
  clubLabel?: string;
  headline: string;
  highlightWord?: string;
  teaser: string;
  sourceName: string;
  publishedAgo: string;
  imageUrl?: string | null;
}

function renderHighlightedHeadlineNodes(headline: string, highlightWord?: string) {
  const upperHeadline = headline.toUpperCase();
  const target = (highlightWord || '').trim().toUpperCase();

  // Split into tokens so Satori wraps lines naturally while highlighting the target word
  const words = upperHeadline.split(/\s+/).filter(Boolean);
  return words.map((word, idx) => {
    const cleanWord = word.replace(/[.,!?:;"'()]/g, '');
    const cleanTarget = target.replace(/[.,!?:;"'()]/g, '');
    const isHit =
      Boolean(cleanTarget) &&
      (cleanWord === cleanTarget ||
        word === target ||
        (cleanTarget.length >= 4 && cleanWord.includes(cleanTarget)));

    return (
      <span
        key={`${idx}-${word}`}
        style={{
          color: isHit ? '#C6FF00' : '#FFFFFF',
          marginRight: '18px',
        }}
      >
        {word}
      </span>
    );
  });
}

export async function generateNewsPosterPng(
  input: NewsPosterInput,
  options: { format: OgFormat; lang: Language; fetchImpl?: typeof fetch }
): Promise<Buffer> {
  const dims = getOgDimensions(options.format);
  const fonts = loadOgFonts();
  const photoDataUri = await resolvePhotoDataUri(input.imageUrl, options.fetchImpl);

  const badgeText = input.clubLabel
    ? `${input.leagueLabel.toUpperCase()} · ${input.clubLabel.toUpperCase()}`
    : input.leagueLabel.toUpperCase();

  const headlineFontSize =
    input.headline.length > 68 ? 72 : input.headline.length > 46 ? 84 : 96;

  const element = (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        width: `${dims.width}px`,
        height: `${dims.height}px`,
        backgroundColor: '#07090E',
        position: 'relative',
        overflow: 'hidden',
        paddingTop: `${dims.padTop}px`,
        paddingBottom: `${dims.padBottom}px`,
        paddingLeft: `${dims.padX}px`,
        paddingRight: `${dims.padX}px`,
        fontFamily: 'Inter',
      }}
    >
      {/* Background: Full-bleed Photo OR Sleek Dark Geometric Stadium-Grid SVG Fallback */}
      {photoDataUri ? (
        <img
          src={photoDataUri}
          alt=""
          width={dims.width}
          height={dims.height}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: `${dims.width}px`,
            height: `${dims.height}px`,
            objectFit: 'cover',
          }}
        />
      ) : (
        <StadiumGridFallbackSvg width={dims.width} height={dims.height} />
      )}

      {/* Multi-stop cinematic dark gradient overlay from bottom rgba(7,9,14,0.98) to top */}
      <div
        style={{
          display: 'flex',
          position: 'absolute',
          top: 0,
          left: 0,
          width: `${dims.width}px`,
          height: `${dims.height}px`,
          backgroundImage:
            'linear-gradient(180deg, rgba(7,9,14,0.42) 0%, rgba(7,9,14,0.34) 26%, rgba(7,9,14,0.78) 58%, rgba(7,9,14,0.98) 88%, rgba(7,9,14,0.99) 100%)',
        }}
      />

      {/* Top Bar: Glowing League/Club Pill Left + Portal Watermark Right */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          width: '100%',
          position: 'relative',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            padding: '12px 24px',
            borderRadius: '999px',
            backgroundColor: 'rgba(7, 9, 14, 0.86)',
            border: '2px solid rgba(198, 255, 0, 0.75)',
            boxShadow: '0 0 28px rgba(198, 255, 0, 0.35)',
          }}
        >
          <div
            style={{
              display: 'flex',
              width: '12px',
              height: '12px',
              borderRadius: '999px',
              backgroundColor: '#C6FF00',
            }}
          />
          <span
            style={{
              fontFamily: 'Barlow Condensed',
              fontWeight: 800,
              fontSize: '28px',
              letterSpacing: '0.08em',
              color: '#FFFFFF',
            }}
          >
            {badgeText}
          </span>
        </div>

        <PortalWatermark />
      </div>

      {/* Bottom Focal Area */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '26px',
          width: '100%',
          position: 'relative',
        }}
      >
        {/* Editorial Tag */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div
            style={{
              display: 'flex',
              padding: '8px 18px',
              borderRadius: '8px',
              backgroundColor: '#C6FF00',
              color: '#07090E',
              fontFamily: 'Barlow Condensed',
              fontWeight: 800,
              fontSize: '26px',
              letterSpacing: '0.1em',
            }}
          >
            {options.lang === 'pl' ? 'NEWS DNIA' : 'TOP STORY'}
          </div>
          <span
            style={{
              fontFamily: 'Inter',
              fontWeight: 600,
              fontSize: '24px',
              color: '#00E5FF',
            }}
          >
            {input.publishedAgo}
          </span>
        </div>

        {/* Massive Uppercase Barlow Condensed Headline with Electric Lime highlightWord */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            fontFamily: 'Barlow Condensed',
            fontWeight: 800,
            fontSize: `${headlineFontSize}px`,
            lineHeight: 0.96,
            letterSpacing: '-0.01em',
            color: '#FFFFFF',
          }}
        >
          {renderHighlightedHeadlineNodes(input.headline, input.highlightWord)}
        </div>

        {/* Concise Teaser */}
        <div
          style={{
            display: 'flex',
            fontFamily: 'Inter',
            fontWeight: 600,
            fontSize: '28px',
            lineHeight: 1.42,
            color: '#CBD5E1',
            maxWidth: '940px',
          }}
        >
          {input.teaser.length > 175 ? `${input.teaser.slice(0, 172)}...` : input.teaser}
        </div>

        {/* Subtle Source / Brand Footer Bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            width: '100%',
            paddingTop: '24px',
            borderTop: '2px solid rgba(255, 255, 255, 0.16)',
            fontFamily: 'Inter',
            fontWeight: 600,
            fontSize: '22px',
          }}
        >
          <span style={{ color: '#94A3B8' }}>
            {options.lang === 'pl' ? 'Źródło: ' : 'Source: '}
            {input.sourceName}
          </span>
          <span style={{ color: '#C6FF00', letterSpacing: '0.06em' }}>
            @PITCHPULSE · BROADCAST EDITION
          </span>
        </div>
      </div>
    </div>
  );

  const response = new ImageResponse(element, {
    width: dims.width,
    height: dims.height,
    fonts: [
      { name: 'Barlow Condensed', data: fonts.barlowExtraBold, weight: 800, style: 'normal' },
      { name: 'Inter', data: fonts.interSemiBold, weight: 600, style: 'normal' },
    ],
  });

  return Buffer.from(await response.arrayBuffer());
}

// --- Template 2: TRANSFER POSTER (/api/og/transfer/:id) ---

export interface TransferPosterInput {
  id: string;
  playerName: string;
  position: string;
  status: 'confirmed' | 'rumor';
  fromClubName: string;
  fromClubShort?: string;
  fromClubPrimary?: string;
  fromClubSecondary?: string;
  toClubName: string;
  toClubShort?: string;
  toClubPrimary?: string;
  toClubSecondary?: string;
  feeLabel: string;
  reliabilityScore: number; // 1-10
  justification: string;
  sourceName: string;
}

export async function generateTransferPosterPng(
  input: TransferPosterInput,
  options: { format: OgFormat; lang: Language }
): Promise<Buffer> {
  const dims = getOgDimensions(options.format);
  const fonts = loadOgFonts();
  const isConfirmed = input.status === 'confirmed';
  const score = Math.min(10, Math.max(1, Math.round(input.reliabilityScore)));
  const scoreColor = score >= 8 ? '#C6FF00' : score >= 5 ? '#FBBF24' : '#94A3B8';

  const statusBadgeText = isConfirmed
    ? 'HERE WE GO'
    : options.lang === 'pl'
    ? 'PLOTKA TRANSFEROWA'
    : 'TRANSFER RUMOR';

  const fromLabel = formatClubLabel(input.fromClubName, options.lang);
  const toLabel = formatClubLabel(input.toClubName, options.lang);
  const fromShort =
    input.fromClubShort ||
    (isFreeAgentClub(input.fromClubName)
      ? options.lang === 'pl'
        ? 'WZ'
        : 'FA'
      : buildMonogram(fromLabel));
  const toShort =
    input.toClubShort ||
    (isFreeAgentClub(input.toClubName)
      ? options.lang === 'pl'
        ? 'WZ'
        : 'FA'
      : buildMonogram(toLabel));

  const element = (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        width: `${dims.width}px`,
        height: `${dims.height}px`,
        backgroundColor: '#07090E',
        position: 'relative',
        overflow: 'hidden',
        paddingTop: `${dims.padTop}px`,
        paddingBottom: `${dims.padBottom}px`,
        paddingLeft: `${dims.padX}px`,
        paddingRight: `${dims.padX}px`,
        fontFamily: 'Inter',
      }}
    >
      <PitchPatternOverlaySvg width={dims.width} height={dims.height} />

      {/* Top Row: Transfer Tag + Watermark */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          width: '100%',
          position: 'relative',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            padding: '10px 20px',
            borderRadius: '12px',
            backgroundColor: 'rgba(17, 21, 32, 0.9)',
            border: '1.5px solid rgba(0, 229, 255, 0.45)',
            color: '#00E5FF',
            fontFamily: 'Barlow Condensed',
            fontWeight: 800,
            fontSize: '26px',
            letterSpacing: '0.1em',
          }}
        >
          {options.lang === 'pl' ? 'CENTRUM TRANSFEROWE' : 'TRANSFER CENTER'}
        </div>
        <PortalWatermark />
      </div>

      {/* Main Centerpiece */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '32px',
          width: '100%',
          position: 'relative',
        }}
      >
        {/* Giant Status Header Badge */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '18px' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '14px',
              padding: '16px 34px',
              borderRadius: '14px',
              backgroundImage: isConfirmed
                ? 'linear-gradient(135deg, #C6FF00 0%, #9EE600 100%)'
                : 'linear-gradient(135deg, #FF3B30 0%, #F59E0B 100%)',
              color: isConfirmed ? '#07090E' : '#FFFFFF',
              fontFamily: 'Barlow Condensed',
              fontWeight: 800,
              fontSize: '50px',
              letterSpacing: '0.07em',
              boxShadow: isConfirmed
                ? '0 0 40px rgba(198,255,0,0.4)'
                : '0 0 40px rgba(255,59,48,0.35)',
            }}
          >
            <span>{statusBadgeText}</span>
          </div>

          <div
            style={{
              display: 'flex',
              padding: '12px 22px',
              borderRadius: '12px',
              backgroundColor: 'rgba(17, 21, 32, 0.92)',
              border: '1.5px solid rgba(255,255,255,0.16)',
              color: '#E2E8F0',
              fontFamily: 'Barlow Condensed',
              fontWeight: 800,
              fontSize: '34px',
              letterSpacing: '0.06em',
            }}
          >
            {input.position.toUpperCase()}
          </div>
        </div>

        {/* Huge Bold Player Name */}
        <div
          style={{
            display: 'flex',
            fontFamily: 'Barlow Condensed',
            fontWeight: 800,
            fontSize: input.playerName.length > 18 ? '92px' : '112px',
            lineHeight: 0.92,
            letterSpacing: '-0.01em',
            color: '#FFFFFF',
            textTransform: 'uppercase',
          }}
        >
          {input.playerName.toUpperCase()}
        </div>

        {/* Visual Club Transfer Bar: FROM CLUB ──► TO CLUB */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            width: '100%',
            padding: '28px 34px',
            borderRadius: '24px',
            backgroundColor: 'rgba(17, 21, 32, 0.94)',
            border: '2px solid rgba(255, 255, 255, 0.14)',
          }}
        >
          {/* FROM CLUB */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '14px',
              width: '360px',
            }}
          >
            <ClubShieldSvg
              shortName={fromShort}
              primaryColor={input.fromClubPrimary || '#334155'}
              secondaryColor={input.fromClubSecondary || '#0F172A'}
              size={84}
            />
            <span
              style={{
                fontFamily: 'Barlow Condensed',
                fontWeight: 800,
                fontSize: '34px',
                color: '#CBD5E1',
                textAlign: 'center',
              }}
            >
              {fromLabel.toUpperCase()}
            </span>
          </div>

          {/* Glowing Arrow Connector */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              flexShrink: 0,
            }}
          >
            <svg width="110" height="44" viewBox="0 0 110 44">
              <line
                x1="4"
                y1="22"
                x2="86"
                y2="22"
                stroke="#C6FF00"
                strokeWidth="6"
                strokeLinecap="round"
              />
              <path
                d="M72 8L98 22L72 36"
                stroke="#C6FF00"
                strokeWidth="6"
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
            </svg>
          </div>

          {/* TO CLUB */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '14px',
              width: '360px',
            }}
          >
            <ClubShieldSvg
              shortName={toShort}
              primaryColor={input.toClubPrimary || '#0F172A'}
              secondaryColor={input.toClubSecondary || '#C6FF00'}
              size={84}
            />
            <span
              style={{
                fontFamily: 'Barlow Condensed',
                fontWeight: 800,
                fontSize: '36px',
                color: '#FFFFFF',
                textAlign: 'center',
              }}
            >
              {toLabel.toUpperCase()}
            </span>
          </div>
        </div>

        {/* Fee / Deal Pill + 1-10 Reliability Bar */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '24px',
            padding: '28px 34px',
            borderRadius: '24px',
            backgroundColor: 'rgba(17, 21, 32, 0.9)',
            border: '2px solid rgba(255, 255, 255, 0.12)',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              width: '100%',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <span
                style={{
                  fontSize: '20px',
                  color: '#94A3B8',
                  fontWeight: 600,
                  textTransform: 'uppercase',
                  letterSpacing: '0.08em',
                }}
              >
                {options.lang === 'pl' ? 'KWOTA / FORMUŁA' : 'FEE / DEAL TERMS'}
              </span>
              <div
                style={{
                  display: 'flex',
                  padding: '8px 22px',
                  marginTop: '4px',
                  borderRadius: '12px',
                  backgroundColor: 'rgba(0, 229, 255, 0.14)',
                  border: '2px solid rgba(0, 229, 255, 0.5)',
                  color: '#00E5FF',
                  fontFamily: 'Barlow Condensed',
                  fontWeight: 800,
                  fontSize: '42px',
                  letterSpacing: '0.03em',
                }}
              >
                {input.feeLabel}
              </div>
            </div>

            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'flex-end',
                gap: '4px',
              }}
            >
              <span
                style={{
                  fontSize: '20px',
                  color: '#94A3B8',
                  fontWeight: 600,
                  textTransform: 'uppercase',
                  letterSpacing: '0.08em',
                }}
              >
                {options.lang === 'pl' ? 'WIARYGODNOŚĆ' : 'RELIABILITY'}
              </span>
              <span
                style={{
                  fontFamily: 'Barlow Condensed',
                  fontWeight: 800,
                  fontSize: '60px',
                  lineHeight: 1,
                  color: scoreColor,
                }}
              >
                {score}/10
              </span>
            </div>
          </div>

          {/* 1-10 Segmented Reliability Bar */}
          <div style={{ display: 'flex', gap: '10px', width: '100%' }}>
            {Array.from({ length: 10 }, (_, idx) => (
              <div
                key={idx}
                style={{
                  display: 'flex',
                  flex: 1,
                  height: '18px',
                  borderRadius: '6px',
                  backgroundColor: idx < score ? scoreColor : 'rgba(255,255,255,0.12)',
                }}
              />
            ))}
          </div>

          {/* Concise AI Justification */}
          <div
            style={{
              display: 'flex',
              fontSize: '25px',
              lineHeight: 1.4,
              color: '#CBD5E1',
            }}
          >
            {input.justification.length > 160
              ? `${input.justification.slice(0, 157)}...`
              : input.justification}
          </div>
        </div>
      </div>

      {/* Footer */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          width: '100%',
          paddingTop: '22px',
          borderTop: '2px solid rgba(255, 255, 255, 0.14)',
          fontSize: '22px',
          fontWeight: 600,
          position: 'relative',
        }}
      >
        <span style={{ color: '#94A3B8' }}>
          {options.lang === 'pl' ? 'Źródło: ' : 'Source: '}
          {input.sourceName}
        </span>
        <span style={{ color: '#C6FF00', letterSpacing: '0.06em' }}>
          @PITCHPULSE · TRANSFER WATCH
        </span>
      </div>
    </div>
  );

  const response = new ImageResponse(element, {
    width: dims.width,
    height: dims.height,
    fonts: [
      { name: 'Barlow Condensed', data: fonts.barlowExtraBold, weight: 800, style: 'normal' },
      { name: 'Inter', data: fonts.interSemiBold, weight: 600, style: 'normal' },
    ],
  });

  return Buffer.from(await response.arrayBuffer());
}

// --- Template 3: AI MATCH PICK POSTER (/api/og/pick/:id) ---

export interface PickPosterInput {
  id: string;
  leagueLabel: string;
  kickoffLabel: string;
  homeTeamName: string;
  homeTeamShort?: string;
  homeTeamPrimary?: string;
  homeTeamSecondary?: string;
  awayTeamName: string;
  awayTeamShort?: string;
  awayTeamPrimary?: string;
  awayTeamSecondary?: string;
  homeForm: FormResult[];
  awayForm: FormResult[];
  probabilities: {
    home: number;
    draw: number;
    away: number;
  };
  keyStatBadge: string;
  recommendedPick: string;
  confidence: number; // 1-5
  odds?: {
    home?: string;
    draw?: string;
    away?: string;
    over25?: string;
  };
}

function FormDotsRow({ form, lang }: { form: FormResult[]; lang: Language }) {
  const letters =
    lang === 'pl' ? { W: 'Z', D: 'R', L: 'P' } : { W: 'W', D: 'D', L: 'L' };
  const slice = form.slice(-5);

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
      {slice.map((res, idx) => {
        const bg =
          res === 'W'
            ? 'rgba(16, 185, 129, 0.25)'
            : res === 'D'
            ? 'rgba(148, 163, 184, 0.25)'
            : 'rgba(255, 59, 48, 0.25)';
        const border =
          res === 'W' ? '#34D399' : res === 'D' ? '#94A3B8' : '#FF6B63';
        const color =
          res === 'W' ? '#6EE7B7' : res === 'D' ? '#E2E8F0' : '#FCA5A5';

        return (
          <div
            key={idx}
            style={{
              display: 'flex',
              width: '34px',
              height: '34px',
              borderRadius: '8px',
              backgroundColor: bg,
              border: `1.5px solid ${border}`,
              alignItems: 'center',
              justifyContent: 'center',
              fontFamily: 'Inter',
              fontWeight: 600,
              fontSize: '18px',
              color,
            }}
          >
            {letters[res]}
          </div>
        );
      })}
    </div>
  );
}

export async function generatePickPosterPng(
  input: PickPosterInput,
  options: { format: OgFormat; lang: Language }
): Promise<Buffer> {
  const dims = getOgDimensions(options.format);
  const fonts = loadOgFonts();
  const stars = Math.min(5, Math.max(1, Math.round(input.confidence)));

  const topBadge =
    options.lang === 'pl' ? 'ANALIZA STATYSTYCZNA AI' : 'AI MATCH ANALYTICS';
  const recLabel =
    options.lang === 'pl'
      ? 'REKOMENDOWANY TYP STATYSTYCZNY'
      : 'RECOMMENDED STATISTICAL PICK';
  const disclaimer =
    options.lang === 'pl'
      ? '18+ | Analiza ma charakter wyłącznie statystyczny'
      : '18+ | Pre-match statistical analysis for informational purposes only';

  const homeShort = input.homeTeamShort || buildMonogram(input.homeTeamName);
  const awayShort = input.awayTeamShort || buildMonogram(input.awayTeamName);

  const element = (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        width: `${dims.width}px`,
        height: `${dims.height}px`,
        backgroundColor: '#07090E',
        position: 'relative',
        overflow: 'hidden',
        paddingTop: `${dims.padTop}px`,
        paddingBottom: `${dims.padBottom}px`,
        paddingLeft: `${dims.padX}px`,
        paddingRight: `${dims.padX}px`,
        fontFamily: 'Inter',
      }}
    >
      {/* Analytics Grid Background */}
      <StadiumGridFallbackSvg width={dims.width} height={dims.height} />

      {/* Top Row: AI Analytics Badge + Watermark */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          width: '100%',
          position: 'relative',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '10px 22px',
              borderRadius: '12px',
              backgroundColor: 'rgba(0, 229, 255, 0.14)',
              border: '2px solid rgba(0, 229, 255, 0.55)',
              color: '#00E5FF',
              fontFamily: 'Barlow Condensed',
              fontWeight: 800,
              fontSize: '30px',
              letterSpacing: '0.08em',
            }}
          >
            <span>{topBadge}</span>
          </div>
          <span
            style={{
              fontSize: '22px',
              color: '#CBD5E1',
              fontWeight: 600,
            }}
          >
            {input.leagueLabel} · {input.kickoffLabel}
          </span>
        </div>

        <PortalWatermark />
      </div>

      {/* Center Matchup & Quantitative Dashboard Block */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '26px',
          width: '100%',
          position: 'relative',
        }}
      >
        {/* Matchup Card */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '28px',
            padding: '32px 34px',
            borderRadius: '26px',
            backgroundColor: 'rgba(17, 21, 32, 0.94)',
            border: '2px solid rgba(255, 255, 255, 0.14)',
          }}
        >
          {/* Teams + Form Dots */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              width: '100%',
            }}
          >
            {/* HOME */}
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '14px',
                width: '390px',
              }}
            >
              <ClubShieldSvg
                shortName={homeShort}
                primaryColor={input.homeTeamPrimary || '#1E293B'}
                secondaryColor={input.homeTeamSecondary || '#C6FF00'}
                size={88}
              />
              <span
                style={{
                  fontFamily: 'Barlow Condensed',
                  fontWeight: 800,
                  fontSize: '42px',
                  lineHeight: 1,
                  color: '#FFFFFF',
                  textAlign: 'center',
                }}
              >
                {input.homeTeamName.toUpperCase()}
              </span>
              <FormDotsRow form={input.homeForm} lang={options.lang} />
            </div>

            <span
              style={{
                fontFamily: 'Barlow Condensed',
                fontWeight: 800,
                fontSize: '56px',
                color: '#C6FF00',
              }}
            >
              VS
            </span>

            {/* AWAY */}
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '14px',
                width: '390px',
              }}
            >
              <ClubShieldSvg
                shortName={awayShort}
                primaryColor={input.awayTeamPrimary || '#1E293B'}
                secondaryColor={input.awayTeamSecondary || '#00E5FF'}
                size={88}
              />
              <span
                style={{
                  fontFamily: 'Barlow Condensed',
                  fontWeight: 800,
                  fontSize: '42px',
                  lineHeight: 1,
                  color: '#FFFFFF',
                  textAlign: 'center',
                }}
              >
                {input.awayTeamName.toUpperCase()}
              </span>
              <FormDotsRow form={input.awayForm} lang={options.lang} />
            </div>
          </div>

          {/* 1 / X / 2 Horizontal Probability Bar */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', width: '100%' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                width: '100%',
                fontFamily: 'Inter',
                fontWeight: 600,
                fontSize: '24px',
              }}
            >
              <span style={{ color: '#C6FF00' }}>
                1 · {homeShort} {input.probabilities.home}%
              </span>
              <span style={{ color: '#CBD5E1' }}>X · {input.probabilities.draw}%</span>
              <span style={{ color: '#00E5FF' }}>
                2 · {awayShort} {input.probabilities.away}%
              </span>
            </div>

            <div
              style={{
                display: 'flex',
                width: '100%',
                height: '22px',
                borderRadius: '999px',
                overflow: 'hidden',
                backgroundColor: 'rgba(255,255,255,0.1)',
                gap: '4px',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  width: `${input.probabilities.home}%`,
                  height: '100%',
                  backgroundColor: '#C6FF00',
                }}
              />
              <div
                style={{
                  display: 'flex',
                  width: `${input.probabilities.draw}%`,
                  height: '100%',
                  backgroundColor: '#64748B',
                }}
              />
              <div
                style={{
                  display: 'flex',
                  width: `${input.probabilities.away}%`,
                  height: '100%',
                  backgroundColor: '#00E5FF',
                }}
              />
            </div>
          </div>

          {/* Key Stat Badge Pill */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              width: '100%',
              padding: '16px 22px',
              borderRadius: '14px',
              backgroundColor: 'rgba(7, 9, 14, 0.9)',
              border: '1.5px solid rgba(0, 229, 255, 0.38)',
            }}
          >
            <span
              style={{
                fontFamily: 'Inter',
                fontWeight: 600,
                fontSize: '25px',
                color: '#00E5FF',
              }}
            >
              {input.keyStatBadge}
            </span>
            {input.odds?.home && input.odds?.away && (
              <span
                style={{
                  fontFamily: 'Inter',
                  fontWeight: 600,
                  fontSize: '21px',
                  color: '#94A3B8',
                }}
              >
                {input.odds.home} / {input.odds.draw || '—'} / {input.odds.away}
              </span>
            )}
          </div>
        </div>

        {/* Highlighted Neon-Lime Framed Recommended Pick Box */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
            padding: '30px 36px',
            borderRadius: '24px',
            backgroundColor: 'rgba(198, 255, 0, 0.11)',
            border: '3px solid #C6FF00',
            boxShadow: '0 0 42px rgba(198, 255, 0, 0.25)',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              width: '100%',
            }}
          >
            <span
              style={{
                fontFamily: 'Barlow Condensed',
                fontWeight: 800,
                fontSize: '30px',
                letterSpacing: '0.09em',
                color: '#C6FF00',
              }}
            >
              {recLabel}
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              {Array.from({ length: 5 }, (_, idx) => (
                <StarIcon key={idx} filled={idx < stars} size={30} />
              ))}
              <span
                style={{
                  fontFamily: 'Barlow Condensed',
                  fontWeight: 800,
                  fontSize: '32px',
                  color: '#C6FF00',
                  marginLeft: '10px',
                }}
              >
                {stars}/5
              </span>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              fontFamily: 'Barlow Condensed',
              fontWeight: 800,
              fontSize: '58px',
              lineHeight: 1.02,
              color: '#FFFFFF',
            }}
          >
            {input.recommendedPick}
          </div>
        </div>
      </div>

      {/* Subtle Compliance Footer */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          width: '100%',
          paddingTop: '20px',
          borderTop: '2px solid rgba(255, 255, 255, 0.14)',
          fontSize: '20px',
          fontWeight: 600,
          position: 'relative',
        }}
      >
        <span style={{ color: '#94A3B8' }}>{disclaimer}</span>
        <span style={{ color: '#C6FF00', letterSpacing: '0.06em' }}>@PITCHPULSE</span>
      </div>
    </div>
  );

  const response = new ImageResponse(element, {
    width: dims.width,
    height: dims.height,
    fonts: [
      { name: 'Barlow Condensed', data: fonts.barlowExtraBold, weight: 800, style: 'normal' },
      { name: 'Inter', data: fonts.interSemiBold, weight: 600, style: 'normal' },
    ],
  });

  return Buffer.from(await response.arrayBuffer());
}
