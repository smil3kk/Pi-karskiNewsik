import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Database,
  Download,
  Film,
  Image as ImageIcon,
  Instagram,
  Loader2,
  Lock,
  LogOut,
  RefreshCw,
  Send,
  Share2,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Unlock,
  X,
} from 'lucide-react';
import type {
  Language,
  MatchPick,
  NewsArticle,
  SocialPackInput,
  TransferRumor,
} from '../types/portal';
import {
  INSTAGRAM_HANDLE,
  SITE_DOMAIN,
  TIKTOK_NAME,
  sanitizeTikTokCaption,
} from '../../config/brand';
import { CLUBS_BY_ID } from '../data/catalog';
import { resolveClubAccentHex } from '../utils/clubColors';
import {
  articleNeedsTranslation,
  getArticleDisplayBody,
  getArticleDisplaySummary,
  getArticleDisplayTitle,
  getTransferDisplaySummary,
  getTransferDisplayTitle,
  transferNeedsTranslation,
  translateArticleFree,
  translateTransferFree,
} from '../../services/translator';

const LEGACY_ADMIN_KEYS = [
  'velogoal_admin_pin_v1',
  'velogoal_admin_session_v2',
  'velogoal_admin_session_v3',
];
const ADMIN_AUTH_CHANGE_EVENT = 'vg-admin-auth-change';

type ExportMode = 'instagram' | 'tiktok';
type DailyCategory = 'news' | 'transfer' | 'match';
type SlideNum = 1 | 2 | 3;
type AdminDashboardTab = 'daily-9x16' | 'instagram-4x5' | 'system';

interface AdminStudioModalProps {
  isOpen: boolean;
  lang: Language;
  articles: NewsArticle[];
  transfers: TransferRumor[];
  matches?: MatchPick[];
  fetchedAt?: string | null;
  initialAuthenticated?: boolean;
  onClose: () => void;
  onNotify?: (message: string, accent?: 'sapphire' | 'gold') => void;
  onOpenSocialPack?: (item: SocialPackInput) => void;
  onRefreshFeeds?: () => Promise<void> | void;
}

interface DailyPostItem {
  id: string;
  category: DailyCategory;
  badge: string;
  clubName: string;
  accentHex: string;
  title: string;
  subtitle: string;
  description: string;
  points: [string, string, string];
  question: string;
  imageUrl: string;
  articleUrl?: string;
  sourceName: string;
}

interface PublishStatus {
  state: 'idle' | 'publishing' | 'success' | 'error';
  message?: string;
}

function purgeLegacyLocalAdminStorage(): void {
  try {
    for (const oldKey of LEGACY_ADMIN_KEYS) {
      window.localStorage.removeItem(oldKey);
    }
  } catch {
    // Ignore storage errors
  }
}

function broadcastAdminAuthChange(authenticated: boolean): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent(ADMIN_AUTH_CHANGE_EVENT, { detail: { authenticated } })
  );
}

function toHashtag(raw: string): string {
  const cleaned = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/gi, 'l')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toLowerCase();
  return cleaned.length >= 2 ? `#${cleaned}` : '';
}

function truncateWords(text: string, maxLen: number): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned || maxLen <= 0) return '';
  if (cleaned.length <= maxLen) return cleaned;
  const sliced = cleaned.slice(0, maxLen);
  const lastSpace = sliced.lastIndexOf(' ');
  const cut = lastSpace > 0 ? sliced.slice(0, lastSpace) : cleaned.slice(0, Math.max(1, maxLen - 1));
  const trimmed = cut.replace(/[,.:;\-–—\s]+$/g, '').trim();
  return `${trimmed || sliced.trimEnd()}…`;
}

function buildCleanPoints(
  candidates: Array<string | undefined | null>,
  fallbackPoints: [string, string, string]
): [string, string, string] {
  const seen = new Set<string>();
  const picked: string[] = [];

  for (const raw of [...candidates, ...fallbackPoints]) {
    if (!raw) continue;
    const cleaned = raw.replace(/\|/g, ' ').replace(/\s+/g, ' ').trim();
    if (cleaned.length < 6) continue;
    const shortened = truncateWords(cleaned, 105);
    const norm = shortened
      .toLowerCase()
      .replace(/[^a-z0-9ąćęłńóśźż]+/gi, ' ')
      .trim();
    if (!norm || seen.has(norm)) continue;

    let overlaps = false;
    for (const prev of seen) {
      if (
        (norm.length >= 24 && prev.includes(norm.slice(0, 24))) ||
        (prev.length >= 24 && norm.includes(prev.slice(0, 24)))
      ) {
        overlaps = true;
        break;
      }
    }
    if (overlaps) continue;

    seen.add(norm);
    picked.push(shortened);
    if (picked.length >= 3) break;
  }

  return [
    picked[0] || truncateWords(fallbackPoints[0], 105),
    picked[1] || truncateWords(fallbackPoints[1], 105),
    picked[2] || truncateWords(fallbackPoints[2], 105),
  ];
}

function buildCaptionForMode(
  item: {
    category: DailyCategory;
    title: string;
    subtitle: string;
    clubName: string;
    sourceName: string;
    question: string;
  },
  mode: ExportMode
): string {
  const emoji =
    item.category === 'transfer'
      ? '💣'
      : item.category === 'match'
        ? '📊'
        : '🚨';

  const baseTags =
    item.category === 'transfer'
      ? ['#velogoal', '#pilkanozna', '#transfery', '#football', '#mercato', '#newsypilkarskie']
      : item.category === 'match'
        ? ['#velogoal', '#pilkanozna', '#football', '#meczdnia', '#statystyki', '#typydnia']
        : ['#velogoal', '#pilkanozna', '#football', '#newsypilkarskie', '#futbol', '#sport'];

  const tagSet = new Set<string>(baseTags);
  const clubTag = toHashtag(item.clubName);
  if (clubTag) tagSet.add(clubTag);
  const hashtags = Array.from(tagSet).slice(0, 8).join(' ');

  const lines: string[] = [
    `${emoji} ${item.title.trim()}`,
    '',
    item.subtitle.trim(),
  ];

  if (item.sourceName) {
    lines.push('', `📰 Źródło: ${item.sourceName}`);
  }

  lines.push('', `👇 ${item.question.trim()}`);

  // Clean TikTok text rule: NEVER include @velogoal6 or any URL/link!
  if (mode === 'tiktok') {
    lines.push('', `👉 Szukaj nas na TikToku: ${TIKTOK_NAME}`);
  } else {
    lines.push('', `👉 Obserwuj ${INSTAGRAM_HANDLE} | Więcej na ${SITE_DOMAIN} | TikTok: ${TIKTOK_NAME}`);
  }

  if (item.category === 'match') {
    lines.push('18+ | Analiza ma charakter wyłącznie statystyczny');
  }

  lines.push('', hashtags);
  return mode === 'tiktok' ? sanitizeTikTokCaption(lines.join('\n')) : lines.join('\n');
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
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

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fitCleanTextLocal(text: string, maxChars: number): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned || maxChars <= 0) return '';
  if (cleaned.length <= maxChars) return cleaned;
  const slice = cleaned.slice(0, maxChars);
  const minSentence = Math.floor(maxChars * 0.45);
  for (let i = slice.length - 1; i >= minSentence; i -= 1) {
    const ch = slice[i];
    if (ch === '.' || ch === '!' || ch === '?') {
      const next = cleaned[i + 1];
      if (!next || /\s/.test(next)) {
        return slice.slice(0, i + 1).trim();
      }
    }
  }
  return truncateWords(cleaned, maxChars);
}

function buildOgSlideUrl(
  params: {
    slide: SlideNum;
    title: string;
    subtitle: string;
    description?: string;
    points: [string, string, string];
    question: string;
    badge: string;
    clubName: string;
    accentHex?: string;
    sourceName?: string;
    imageUrl: string;
    articleUrl?: string;
    category: DailyCategory;
  },
  mode: ExportMode
): string {
  const handle = mode === 'tiktok' ? TIKTOK_NAME : INSTAGRAM_HANDLE;
  const qs = new URLSearchParams();
  qs.set('slide', String(params.slide));
  qs.set('title', fitCleanTextLocal(params.title, 125));
  const fullDesc = (params.description || params.subtitle || '').trim();
  if (fullDesc) qs.set('description', fitCleanTextLocal(fullDesc, 450));
  qs.set('question', fitCleanTextLocal(params.question, 130));
  qs.set('badge', truncateWords(params.badge, 24));
  qs.set('club', truncateWords(params.clubName, 32));
  if (params.sourceName?.trim()) qs.set('source', truncateWords(params.sourceName, 44));
  if (params.accentHex && /^#[0-9a-f]{6}$/i.test(params.accentHex)) {
    qs.set('accent', params.accentHex);
  }
  qs.set('type', params.category);
  qs.set('handle', handle);
  if (params.imageUrl.trim() && /^https?:\/\//i.test(params.imageUrl.trim())) {
    qs.set('img', params.imageUrl.trim());
  }
  if (params.articleUrl?.trim() && /^https?:\/\//i.test(params.articleUrl.trim())) {
    qs.set('articleUrl', params.articleUrl.trim());
  }
  return `/api/og?${qs.toString()}`;
}

function loadImageSafe(url?: string): Promise<HTMLImageElement | null> {
  if (!url || !/^https?:\/\//i.test(url)) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = window.setTimeout(() => resolve(null), 2600);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = url;
  });
}

async function renderSlideToCanvas(
  canvas: HTMLCanvasElement,
  slide: SlideNum,
  item: {
    category: DailyCategory;
    badge: string;
    clubName: string;
    accentHex: string;
    title: string;
    subtitle: string;
    description: string;
    points: [string, string, string];
    question: string;
    imageUrl: string;
    sourceName: string;
  },
  mode: ExportMode
): Promise<void> {
  const W = 1080;
  const H = 1350;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const handle = mode === 'tiktok' ? TIKTOK_NAME : INSTAGRAM_HANDLE;
  const accent =
    item.category === 'transfer'
      ? '#FFB340'
      : item.category === 'match'
        ? '#30D158'
        : item.accentHex || '#0A84FF';

  // Dark stadium gradient base
  const bgGrad = ctx.createLinearGradient(0, 0, W * 0.4, H);
  bgGrad.addColorStop(0, '#0B1224');
  bgGrad.addColorStop(0.5, '#070A13');
  bgGrad.addColorStop(1, '#040509');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  const glow = ctx.createRadialGradient(
    slide === 3 ? W * 0.5 : slide === 2 ? W * 0.8 : W * 0.22,
    H * 0.2,
    40,
    W * 0.5,
    H * 0.35,
    820
  );
  glow.addColorStop(0, `${accent}55`);
  glow.addColorStop(0.55, `${accent}14`);
  glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Real photo background for Slide 1 & Slide 2 (top-biased 50% 20% crop so heads are never cut)
  const loadedImg = slide !== 3 ? await loadImageSafe(item.imageUrl) : null;
  if (loadedImg && loadedImg.naturalWidth > 0) {
    try {
      ctx.save();
      ctx.globalAlpha = slide === 2 ? 0.3 : 0.94;
      const imgRatio = loadedImg.naturalWidth / loadedImg.naturalHeight;
      const canvasRatio = W / H;
      let drawW = W;
      let drawH = H;
      let offsetX = 0;
      let offsetY = 0;
      if (imgRatio > canvasRatio) {
        drawW = H * imgRatio;
        offsetX = -(drawW - W) / 2;
      } else {
        drawH = W / imgRatio;
        offsetY = -(drawH - H) * 0.2;
      }
      ctx.drawImage(loadedImg, offsetX, offsetY, drawW, drawH);
      ctx.restore();
    } catch {
      // Fallback to gradient
    }
  }

  // Vignette overlay
  const vignette = ctx.createLinearGradient(0, 0, 0, H);
  if (slide === 1) {
    vignette.addColorStop(0, 'rgba(4,6,12,0.64)');
    vignette.addColorStop(0.26, 'rgba(4,6,12,0.14)');
    vignette.addColorStop(0.5, 'rgba(4,6,12,0.34)');
    vignette.addColorStop(0.74, 'rgba(4,6,12,0.88)');
    vignette.addColorStop(1, 'rgba(3,5,10,0.98)');
  } else if (slide === 2) {
    vignette.addColorStop(0, 'rgba(6,9,18,0.82)');
    vignette.addColorStop(0.5, 'rgba(6,9,18,0.76)');
    vignette.addColorStop(1, 'rgba(4,6,12,0.96)');
  } else {
    vignette.addColorStop(0, 'rgba(5,7,13,0.2)');
    vignette.addColorStop(1, 'rgba(4,5,10,0.65)');
  }
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, W, H);

  // Outer machined border
  drawRoundedRect(ctx, 28, 28, W - 56, H - 56, 34);
  ctx.strokeStyle = 'rgba(255,255,255,0.13)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Top Header Brand
  ctx.fillStyle = accent;
  drawRoundedRect(ctx, 72, 68, 12, 46, 6);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 36px "Plus Jakarta Sans", -apple-system, sans-serif';
  ctx.fillText('VELOGOAL', 100, 102);
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.font = '600 15px "Plus Jakarta Sans", -apple-system, sans-serif';
  ctx.fillText('SERWIS PIŁKARSKI', 100, 124);

  // Top right: badge + slide pill
  drawRoundedRect(ctx, W - 160, 68, 88, 46, 23);
  ctx.fillStyle = 'rgba(8,10,18,0.74)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 21px "Plus Jakarta Sans", -apple-system, sans-serif';
  ctx.fillText(`${slide}/3`, W - 134, 99);

  const badgeText = fitCleanTextLocal(slide === 3 ? 'DYSKUSJA' : item.badge, 24).toUpperCase();
  ctx.font = '800 19px "Plus Jakarta Sans", -apple-system, sans-serif';
  const badgeW = Math.min(340, ctx.measureText(badgeText).width + 42);
  drawRoundedRect(ctx, W - 172 - badgeW, 68, badgeW, 46, 23);
  ctx.fillStyle = `${accent}36`;
  ctx.fill();
  ctx.strokeStyle = `${accent}AA`;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(badgeText, W - 172 - badgeW + 21, 98);

  if (slide === 1) {
    // Clean, bold cover — NO cluttering paragraph on Slide 1
    const safeTitle = fitCleanTextLocal(item.title, 128);
    const titleFontSize =
      safeTitle.length <= 42 ? 64 : safeTitle.length <= 72 ? 54 : safeTitle.length <= 105 ? 46 : 40;
    ctx.font = `800 ${titleFontSize}px "Plus Jakarta Sans", -apple-system, sans-serif`;
    const titleLines = wrapCanvasText(ctx, safeTitle, W - 144, 5);
    const titleLineH = Math.round(titleFontSize * 1.18);
    const titleH = titleLines.length * titleLineH;

    const contentBottom = H - (item.category === 'match' ? 230 : 196);
    let y = contentBottom - 36 - titleH - 74;

    const clubText = fitCleanTextLocal(item.clubName, 32).toUpperCase();
    ctx.font = '800 22px "Plus Jakarta Sans", -apple-system, sans-serif';
    const clubW = Math.min(W - 144, ctx.measureText(clubText).width + 44);
    drawRoundedRect(ctx, 72, y, clubW, 46, 23);
    ctx.fillStyle = 'rgba(10,14,24,0.80)';
    ctx.fill();
    ctx.strokeStyle = `${accent}99`;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.fillText(clubText, 94, y + 30);

    y += 96;
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 ${titleFontSize}px "Plus Jakarta Sans", -apple-system, sans-serif`;
    for (const line of titleLines) {
      ctx.fillText(line, 72, y);
      y += titleLineH;
    }

    drawRoundedRect(ctx, 72, y + 8, 144, 8, 4);
    ctx.fillStyle = accent;
    ctx.fill();

    if (item.category === 'match') {
      ctx.fillStyle = 'rgba(255,255,255,0.56)';
      ctx.font = '600 17px "Plus Jakarta Sans", -apple-system, sans-serif';
      ctx.fillText('18+ | Analiza ma charakter wyłącznie statystyczny', 72, H - 170);
    }

    // Bottom bar: handle + Przesuń po opis →
    drawRoundedRect(ctx, 72, H - 146, W - 144, 82, 24);
    ctx.fillStyle = 'rgba(10,14,24,0.82)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 26px "Plus Jakarta Sans", -apple-system, sans-serif';
    ctx.fillText(handle, 102, H - 96);

    drawRoundedRect(ctx, W - 318, H - 128, 220, 46, 23);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 21px "Plus Jakarta Sans", -apple-system, sans-serif';
    ctx.fillText('Przesuń po opis →', W - 294, H - 98);
  } else if (slide === 2) {
    // Redesigned Slide 2: Main Frosted Editorial Card with FULL Polish description
    const cardX = 72;
    const cardY = 190;
    const cardW = W - 144;
    const cardH = 950;

    drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 32);
    ctx.fillStyle = 'rgba(10, 14, 26, 0.86)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Subtle club-color top accent bar
    ctx.fillStyle = accent;
    drawRoundedRect(ctx, cardX + 24, cardY, cardW - 48, 7, 4);
    ctx.fill();

    // Kicker
    const kicker = `SZCZEGÓŁY · ${fitCleanTextLocal(item.clubName, 26).toUpperCase()}`;
    ctx.fillStyle = accent;
    ctx.font = '800 21px "Plus Jakarta Sans", -apple-system, sans-serif';
    ctx.fillText(kicker, cardX + 48, cardY + 72);

    // Crisp Polish Headline
    const safeHeadline = fitCleanTextLocal(item.title, 118);
    const hlSize = safeHeadline.length <= 52 ? 42 : safeHeadline.length <= 84 ? 37 : 33;
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 ${hlSize}px "Plus Jakarta Sans", -apple-system, sans-serif`;
    const hlLines = wrapCanvasText(ctx, safeHeadline, cardW - 96, 4);
    let cy = cardY + 128;
    const hlStep = Math.round(hlSize * 1.18);
    for (const line of hlLines) {
      ctx.fillText(line, cardX + 48, cy);
      cy += hlStep;
    }

    drawRoundedRect(ctx, cardX + 48, cy + 4, 96, 5, 3);
    ctx.fillStyle = accent;
    ctx.fill();
    cy += 52;

    // Full clean Polish description
    const fullDesc = fitCleanTextLocal(item.description || item.subtitle || item.title, 460);
    const bodySize = fullDesc.length <= 220 ? 34 : fullDesc.length <= 340 ? 29 : 25;
    ctx.fillStyle = '#E2E8F0';
    ctx.font = `500 ${bodySize}px "Plus Jakarta Sans", -apple-system, sans-serif`;
    const bodyLines = wrapCanvasText(ctx, fullDesc, cardW - 96, 11);
    const bodyStep = Math.round(bodySize * 1.45);
    for (const line of bodyLines) {
      if (cy > cardY + cardH - 110) break;
      ctx.fillText(line, cardX + 48, cy);
      cy += bodyStep;
    }

    // Subtle compact metadata footer inside the card
    const footerY = cardY + cardH - 42;
    ctx.strokeStyle = 'rgba(255,255,255,0.11)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cardX + 48, footerY - 38);
    ctx.lineTo(cardX + cardW - 48, footerY - 38);
    ctx.stroke();

    const dateStr = new Date().toLocaleDateString('pl-PL');
    ctx.fillStyle = 'rgba(203,213,225,0.72)';
    ctx.font = '600 20px "Plus Jakarta Sans", -apple-system, sans-serif';
    ctx.fillText(
      `Źródło: ${fitCleanTextLocal(item.sourceName || 'VeloGoal', 32)} · ${dateStr}`,
      cardX + 48,
      footerY
    );

    // Bottom bar
    drawRoundedRect(ctx, 72, H - 146, W - 144, 82, 24);
    ctx.fillStyle = 'rgba(10,14,24,0.82)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.15)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 26px "Plus Jakarta Sans", -apple-system, sans-serif';
    ctx.fillText(handle, 102, H - 96);
    ctx.fillStyle = '#CBD5E1';
    ctx.font = '700 21px "Plus Jakarta Sans", -apple-system, sans-serif';
    ctx.fillText('Przesuń po pytanie →', W - 344, H - 97);
  } else {
    ctx.fillStyle = accent;
    ctx.font = '800 26px "Plus Jakarta Sans", -apple-system, sans-serif';
    ctx.fillText('CO O TYM SĄDZISZ?', 72, 326);

    const safeQ = fitCleanTextLocal(item.question, 130);
    const qSize = safeQ.length <= 42 ? 64 : safeQ.length <= 72 ? 54 : safeQ.length <= 105 ? 46 : 40;
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 ${qSize}px "Plus Jakarta Sans", -apple-system, sans-serif`;
    const qLines = wrapCanvasText(ctx, safeQ, W - 144, 5);
    let qy = 414;
    const qStep = Math.round(qSize * 1.18);
    for (const l of qLines) {
      ctx.fillText(l, 72, qy);
      qy += qStep;
    }

    drawRoundedRect(ctx, 72, qy + 12, 144, 8, 4);
    ctx.fillStyle = accent;
    ctx.fill();

    // Big clean platform-aware CTA box
    drawRoundedRect(ctx, 72, H - 340, W - 144, 210, 32);
    ctx.fillStyle = `${accent}30`;
    ctx.fill();
    ctx.strokeStyle = `${accent}AA`;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 42px "Plus Jakarta Sans", -apple-system, sans-serif';
    const ctaText =
      mode === 'tiktok' ? `Szukaj na TikToku: ${TIKTOK_NAME}` : `Obserwuj ${handle}`;
    ctx.fillText(ctaText, 116, H - 246);
    ctx.fillStyle = '#E2E8F0';
    ctx.font = '600 27px "Plus Jakarta Sans", -apple-system, sans-serif';
    ctx.fillText(`Więcej na żywo: ${SITE_DOMAIN}`, 116, H - 186);

    if (item.category === 'match') {
      ctx.fillStyle = 'rgba(255,255,255,0.56)';
      ctx.font = '600 18px "Plus Jakarta Sans", -apple-system, sans-serif';
      ctx.fillText('18+ | Analiza ma charakter wyłącznie statystyczny', 72, H - 84);
    }
  }
}

function DailyPostCard({
  item,
  mode,
  isPublishing,
  isPublished,
  onTryAcquirePublishLock,
  onReleasePublishLock,
  onMarkPublished,
  onNotify,
  onUnauthorized,
}: {
  item: DailyPostItem;
  mode: ExportMode;
  isPublishing: boolean;
  isPublished: boolean;
  onTryAcquirePublishLock: (itemId: string) => boolean;
  onReleasePublishLock: (itemId: string) => void;
  onMarkPublished: (itemId: string) => void;
  onNotify?: (message: string, accent?: 'sapphire' | 'gold') => void;
  onUnauthorized?: () => void;
}) {
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [activeSlide, setActiveSlide] = useState<SlideNum>(1);
  const [title, setTitle] = useState(item.title);
  const [titleDirty, setTitleDirty] = useState(false);
  const [imageUrl, setImageUrl] = useState(item.imageUrl);
  const [caption, setCaption] = useState(() => buildCaptionForMode(item, mode));
  const [captionDirty, setCaptionDirty] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isSharing, setIsSharing] = useState(false);
  const [publishStatus, setPublishStatus] = useState<PublishStatus>({ state: 'idle' });

  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  // Reset when item changes
  useEffect(() => {
    setTitle(item.title);
    setTitleDirty(false);
    setImageUrl(item.imageUrl);
    setCaption(buildCaptionForMode(item, mode));
    setCaptionDirty(false);
    setActiveSlide(1);
    setPublishStatus({ state: 'idle' });
  }, [item.id]);

  // Sync updated Polish translation into unedited card fields automatically
  useEffect(() => {
    if (!titleDirty) {
      setTitle(item.title);
    }
  }, [item.title, titleDirty]);

  // Update auto caption when switching IG <-> TikTok mode unless manually edited
  useEffect(() => {
    if (!captionDirty) {
      setCaption(
        buildCaptionForMode(
          {
            category: item.category,
            title,
            subtitle: item.subtitle,
            clubName: item.clubName,
            sourceName: item.sourceName,
            question: item.question,
          },
          mode
        )
      );
    }
  }, [mode, title, captionDirty, item]);

  // Live canvas preview for the selected slide
  useEffect(() => {
    if (!previewCanvasRef.current) return;
    void renderSlideToCanvas(
      previewCanvasRef.current,
      activeSlide,
      {
        category: item.category,
        badge: item.badge,
        clubName: item.clubName,
        accentHex: item.accentHex,
        title,
        subtitle: item.subtitle,
        description: item.description,
        points: item.points,
        question: item.question,
        sourceName: item.sourceName,
        imageUrl,
      },
      mode
    );
  }, [activeSlide, item, title, imageUrl, mode]);

  const handleCopy = async () => {
    try {
      const textToCopy =
        mode === 'tiktok' ? sanitizeTikTokCaption(caption) : caption;
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      onNotify?.(
        mode === 'tiktok'
          ? 'Skopiowano opis TikTok do schowka'
          : 'Skopiowano opis IG do schowka',
        'sapphire'
      );
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify?.('Nie udało się skopiować opisu', 'gold');
    }
  };

  const renderSlideBlob = async (slide: SlideNum): Promise<Blob | null> => {
    const offscreen = document.createElement('canvas');
    await renderSlideToCanvas(
      offscreen,
      slide,
      {
        category: item.category,
        badge: item.badge,
        clubName: item.clubName,
        accentHex: item.accentHex,
        title,
        subtitle: item.subtitle,
        description: item.description,
        points: item.points,
        question: item.question,
        sourceName: item.sourceName,
        imageUrl,
      },
      mode
    );
    try {
      return await new Promise<Blob | null>((resolve) =>
        offscreen.toBlob((blob) => resolve(blob), 'image/png')
      );
    } catch {
      return null;
    }
  };

  const buildSlideFiles = async (): Promise<File[]> => {
    const slug =
      item.clubName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'velogoal';
    const prefix = mode === 'tiktok' ? 'velogoal-tiktok' : 'velogoal-ig';

    const blobs = await Promise.all([
      renderSlideBlob(1),
      renderSlideBlob(2),
      renderSlideBlob(3),
    ]);

    return blobs
      .map((b, i) =>
        b ? new File([b], `${prefix}-${slug}-slajd${i + 1}.png`, { type: 'image/png' }) : null
      )
      .filter((f): f is File => f !== null);
  };

  const downloadSingleSlide = async (slide: SlideNum, notifySingle = false) => {
    const slug =
      item.clubName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'velogoal';
    const prefix = mode === 'tiktok' ? 'velogoal-tiktok' : 'velogoal-ig';
    const filename = `${prefix}-${slug}-slajd${slide}.png`;

    const blob = await renderSlideBlob(slide);
    if (blob) {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      if (notifySingle) onNotify?.(`Pobrano slajd ${slide} (PNG)`, 'sapphire');
      return;
    }

    // Fallback to server-rendered /api/og if remote image tainted canvas
    const ogUrl = buildOgSlideUrl(
      {
        slide,
        title,
        subtitle: item.subtitle,
        description: item.description,
        points: item.points,
        question: item.question,
        badge: item.badge,
        clubName: item.clubName,
        accentHex: item.accentHex,
        sourceName: item.sourceName,
        imageUrl,
        articleUrl: item.articleUrl,
        category: item.category,
      },
      mode
    );
    window.open(ogUrl, '_blank', 'noopener,noreferrer');
    if (notifySingle) onNotify?.(`Otwarto grafikę slajdu ${slide}`, 'sapphire');
  };

  const handleDownloadAllSlides = async () => {
    if (isDownloading) return;
    setIsDownloading(true);
    try {
      for (const slide of [1, 2, 3] as const) {
        await downloadSingleSlide(slide);
        await new Promise((r) => window.setTimeout(r, 220));
      }
      onNotify?.(
        mode === 'tiktok' ? 'Pobrano 3 slajdy na TikTok (PNG)' : 'Pobrano 3 slajdy (PNG)',
        'sapphire'
      );
    } finally {
      setIsDownloading(false);
    }
  };

  const handleShareSlidesNative = async () => {
    if (isSharing) return;
    setIsSharing(true);
    try {
      const validFiles = await buildSlideFiles();
      if (
        validFiles.length > 0 &&
        typeof navigator !== 'undefined' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: validFiles })
      ) {
        try {
          await navigator.share({
            files: validFiles,
            title: title.slice(0, 60),
          });
          onNotify?.('Udostępniono slajdy PNG', 'sapphire');
          return;
        } catch {
          // User cancelled share sheet
          return;
        }
      }

      // Fallback when browser does not support file sharing
      await handleDownloadAllSlides();
    } finally {
      setIsSharing(false);
    }
  };

  const handlePublishCarousel = async () => {
    // STRICT GUARD: NEVER call Instagram publish endpoint when TikTok mode is selected
    if (mode !== 'instagram') return;
    if (isPublishing || isPublished || publishStatus.state === 'publishing') return;
    if (!onTryAcquirePublishLock(item.id)) return;

    setPublishStatus({ state: 'publishing' });
    try {
      const igCaption = caption;

      const res = await fetch('/api/publish-ig', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          title,
          subtitle: item.subtitle,
          description: item.description,
          points: item.points,
          question: item.question,
          badge: item.badge,
          club: item.clubName,
          sourceName: item.sourceName,
          accent: item.accentHex,
          img: imageUrl.trim(),
          articleUrl: item.articleUrl || '',
          type: item.category,
          handle: INSTAGRAM_HANDLE,
          caption: igCaption,
        }),
      });

      const rawText = await res.text();
      let data: {
        ok?: boolean;
        mode?: 'carousel' | 'single';
        igMediaId?: string;
        imageUrl?: string;
        error?: string;
        metaError?: unknown;
      } = {};

      if (rawText) {
        try {
          data = JSON.parse(rawText) as typeof data;
        } catch {
          data = { error: rawText.replace(/\s+/g, ' ').trim().slice(0, 220) };
        }
      }

      if (res.status === 401) {
        onUnauthorized?.();
      }

      if (!res.ok || !data.ok) {
        const metaDetail =
          data.metaError && typeof data.metaError === 'object'
            ? ` (${JSON.stringify(data.metaError).slice(0, 180)})`
            : '';
        const imageDetail = data.imageUrl ? ` | image_url: ${data.imageUrl}` : '';
        setPublishStatus({
          state: 'error',
          message: `${data.error || `HTTP ${res.status}`}${metaDetail}${imageDetail}`,
        });
        return;
      }

      const modeLabel =
        data.mode === 'single' ? 'Opublikowano (Slajd 1)' : 'Opublikowano karuzelę 3/3!';
      setPublishStatus({
        state: 'success',
        message: `${modeLabel} ID: ${data.igMediaId || 'OK'}`,
      });
      onMarkPublished(item.id);
      onNotify?.(`${modeLabel} na ${INSTAGRAM_HANDLE}`, 'gold');
    } catch (err) {
      setPublishStatus({
        state: 'error',
        message: err instanceof Error ? err.message : 'Błąd połączenia z /api/publish-ig',
      });
    } finally {
      onReleasePublishLock(item.id);
    }
  };

  const badgeTone =
    item.category === 'transfer'
      ? 'bg-[#FFB340]/15 text-[#FFB340] border-[#FFB340]/35'
      : item.category === 'match'
        ? 'bg-[#30D158]/15 text-[#30D158] border-[#30D158]/35'
        : 'bg-[#0A84FF]/15 text-[#5AC8FA] border-[#0A84FF]/35';

  return (
    <article
      data-testid={`daily-pack-card-${item.category}`}
      className="rounded-2xl bg-white/[0.04] border border-white/[0.09] p-3.5 sm:p-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-start"
    >
      {/* Left: Slide Switcher + Live 4:5 Photo Preview */}
      <div className="md:col-span-4 flex flex-col items-center gap-2.5">
        <div className="w-full max-w-[260px] grid grid-cols-3 gap-1 p-1 rounded-xl bg-white/[0.06] border border-white/[0.09]">
          {([1, 2, 3] as const).map((num) => (
            <button
              key={num}
              type="button"
              onClick={() => setActiveSlide(num)}
              className={`min-h-[36px] rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                activeSlide === num
                  ? 'bg-[#0A84FF] text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Slajd {num}
            </button>
          ))}
        </div>

        <div className="w-full max-w-[260px] rounded-xl overflow-hidden border border-white/[0.14] bg-black aspect-[4/5]">
          <canvas ref={previewCanvasRef} className="w-full h-full object-contain block" />
        </div>

        {/* Individual slide download chips for mobile convenience */}
        <div className="w-full max-w-[260px] flex items-center justify-between gap-1.5">
          <span className="text-[11px] font-mono-num text-slate-400">
            {mode === 'tiktok' ? TIKTOK_NAME : INSTAGRAM_HANDLE}
          </span>
          <div className="inline-flex items-center gap-1">
            {([1, 2, 3] as const).map((num) => (
              <button
                key={num}
                type="button"
                onClick={() => void downloadSingleSlide(num, true)}
                title={`Pobierz slajd ${num}`}
                className="px-2 py-1 rounded-lg bg-white/[0.07] hover:bg-white/[0.15] text-[10.5px] font-semibold text-slate-200 cursor-pointer"
              >
                PNG {num}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Right: Compact Inline Edit Fields + Mode-Specific Action Buttons */}
      <div className="md:col-span-8 flex flex-col gap-3 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span
              className={`px-2.5 py-0.5 rounded-full border text-[10.5px] font-bold uppercase tracking-wider ${badgeTone}`}
            >
              {item.badge}
            </span>
            {isPublished && (
              <span
                data-testid={`published-badge-${item.id}`}
                className="px-2.5 py-0.5 rounded-full border bg-emerald-500/15 border-emerald-400/40 text-emerald-300 text-[10.5px] font-bold tracking-wide"
              >
                ✓ Opublikowano
              </span>
            )}
            <span className="text-xs font-semibold text-slate-300 truncate">
              {item.clubName}
            </span>
          </div>
          <span className="text-[11px] text-slate-400">{item.sourceName}</span>
        </div>

        {/* Compact Inline Edit: Nagłówek */}
        <div className="space-y-1">
          <label className="text-[11px] font-semibold text-slate-400 block">
            Nagłówek
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              setTitleDirty(true);
            }}
            className="w-full px-3 py-2.5 rounded-xl bg-black/35 border border-white/[0.11] focus:border-[#0A84FF] outline-none text-xs sm:text-sm font-semibold text-white"
          />
        </div>

        {/* Compact Inline Edit: Link do zdjęcia (URL) */}
        <div className="space-y-1">
          <label className="text-[11px] font-semibold text-slate-400 flex items-center gap-1.5">
            <ImageIcon className="w-3 h-3 text-slate-400" />
            <span>Link do zdjęcia (URL)</span>
          </label>
          <input
            type="url"
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
            placeholder="https://..."
            className="w-full px-3 py-2 rounded-xl bg-black/35 border border-white/[0.11] focus:border-[#0A84FF] outline-none text-xs text-slate-200 placeholder:text-slate-500"
          />
        </div>

        {/* Compact Inline Edit: Opis */}
        <div className="space-y-1">
          <label className="text-[11px] font-semibold text-slate-400 block">
            Opis ({mode === 'tiktok' ? `TikTok · ${TIKTOK_NAME}` : `Instagram · ${INSTAGRAM_HANDLE}`})
          </label>
          <textarea
            rows={4}
            value={caption}
            onChange={(e) => {
              setCaption(e.target.value);
              setCaptionDirty(true);
            }}
            className="w-full px-3 py-2 rounded-xl bg-black/35 border border-white/[0.11] focus:border-[#0A84FF] outline-none text-xs text-slate-100 leading-relaxed resize-y"
          />
        </div>

        {/* Strict Mode-Specific Thumb-Friendly Action Buttons */}
        {mode === 'tiktok' ? (
          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 pt-0.5">
            <button
              type="button"
              data-testid="download-tiktok-slides-btn"
              disabled={isDownloading}
              onClick={() => void handleDownloadAllSlides()}
              className="min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white/[0.09] hover:bg-white/[0.16] disabled:opacity-55 text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              {isDownloading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>Pobierz slajdy na TikTok (PNG)</span>
            </button>

            {canNativeShare && (
              <button
                type="button"
                data-testid="share-tiktok-native-btn"
                disabled={isSharing}
                onClick={() => void handleShareSlidesNative()}
                className="min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#0A84FF] hover:bg-[#2997FF] disabled:opacity-55 text-xs font-bold text-white transition-colors cursor-pointer"
              >
                {isSharing ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Share2 className="w-4 h-4" />
                )}
                <span>Udostępnij / Zapisz na telefonie</span>
              </button>
            )}

            <button
              type="button"
              data-testid="copy-tiktok-caption-btn"
              onClick={() => void handleCopy()}
              className="min-h-[44px] w-full sm:w-auto sm:ml-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white/[0.09] hover:bg-white/[0.16] text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              {copied ? (
                <Check className="w-4 h-4 text-[#30D158]" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
              <span>{copied ? 'Skopiowano!' : 'Kopiuj opis TikTok'}</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 pt-0.5">
            <button
              type="button"
              disabled={isDownloading}
              onClick={() => void handleDownloadAllSlides()}
              className="min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white/[0.09] hover:bg-white/[0.16] disabled:opacity-55 text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              {isDownloading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>Pobierz slajdy (PNG)</span>
            </button>

            <button
              type="button"
              onClick={() => void handleCopy()}
              className="min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white/[0.09] hover:bg-white/[0.16] text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              {copied ? (
                <Check className="w-4 h-4 text-[#30D158]" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
              <span>{copied ? 'Skopiowano!' : 'Kopiuj opis IG'}</span>
            </button>

            <button
              type="button"
              data-testid="publish-ig-now-btn"
              disabled={isPublishing || isPublished || publishStatus.state === 'publishing'}
              onClick={() => void handlePublishCarousel()}
              className={`min-h-[44px] w-full sm:w-auto sm:ml-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold transition-colors ${
                isPublished
                  ? 'bg-emerald-500/20 border border-emerald-400/45 text-emerald-300 cursor-default'
                  : 'bg-[#0A84FF] hover:bg-[#2997FF] disabled:opacity-55 text-white cursor-pointer'
              }`}
            >
              {isPublishing || publishStatus.state === 'publishing' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : isPublished ? (
                <CheckCircle2 className="w-4 h-4" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              <span>
                {isPublishing || publishStatus.state === 'publishing'
                  ? 'Publikowanie karuzeli...'
                  : isPublished
                    ? '✓ Opublikowano'
                    : `Wrzuć karuzelę na IG (${INSTAGRAM_HANDLE})`}
              </span>
            </button>
          </div>
        )}

        {/* Publish Result Feedback */}
        {publishStatus.state === 'success' && (
          <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-[#30D158]/15 border border-[#30D158]/40 text-xs font-semibold text-[#30D158]">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{publishStatus.message}</span>
          </div>
        )}
        {publishStatus.state === 'error' && (
          <div className="flex items-start gap-2 px-3 py-2.5 rounded-xl bg-[#FF453A]/15 border border-[#FF453A]/40 text-xs font-medium text-[#FF6961] break-words">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{publishStatus.message}</span>
          </div>
        )}
      </div>
    </article>
  );
}

type Daily4SlideTab = 1 | 2 | 3 | 4;

interface Daily4SlotDraft {
  sourceId: string;
  title: string;
  description: string;
  clubName: string;
  imageUrl: string;
  articleUrl?: string;
  accentHex: string;
  dirty?: boolean;
}

const DAILY4_NUM_EMOJIS = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣'] as const;

function getTodayPolishDateLocal(): string {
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

function buildDaily4OgUrlLocal(
  slide: Daily4SlideTab,
  slots: Daily4SlotDraft[],
  dateLabel: string,
  mode: ExportMode
): string {
  const handle = mode === 'tiktok' ? TIKTOK_NAME : INSTAGRAM_HANDLE;
  const qs = new URLSearchParams();
  qs.set('mode', 'daily4');
  qs.set('slide', String(slide));
  qs.set('date', dateLabel);
  qs.set('handle', handle);

  const sanitizeUrl = (raw?: string, maxLen = 360): string => {
    const trimmed = (raw || '').trim();
    return trimmed && /^https?:\/\//i.test(trimmed) && trimmed.length <= maxLen ? trimmed : '';
  };

  if (slide === 1) {
    const s1 = slots[0];
    if (s1) {
      qs.set('title', fitCleanTextLocal(s1.title, 110));
      qs.set('description', fitCleanTextLocal(s1.description, 125));
      qs.set('club', truncateWords(s1.clubName || 'PIŁKA NOŻNA', 28));
      if (/^#[0-9a-f]{6}$/i.test(s1.accentHex)) qs.set('accent', s1.accentHex);
      const img = sanitizeUrl(s1.imageUrl, 450);
      if (img) qs.set('img', img);
      const artUrl = sanitizeUrl(s1.articleUrl, 450);
      if (artUrl) qs.set('articleUrl', artUrl);
    }
  } else if (slide === 2 || slide === 3) {
    const slice = slide === 2 ? slots.slice(1, 4) : slots.slice(4, 7);
    slice.forEach((st, i) => {
      const idx = i + 1;
      qs.set(`t${idx}`, fitCleanTextLocal(st.title, 74));
      qs.set(`d${idx}`, fitCleanTextLocal(st.description || st.title, 116));
      qs.set(`c${idx}`, truncateWords(st.clubName || 'PIŁKA NOŻNA', 26));
      if (/^#[0-9a-f]{6}$/i.test(st.accentHex)) qs.set(`a${idx}`, st.accentHex);
      const img = sanitizeUrl(st.imageUrl, 360);
      if (img) {
        qs.set(`i${idx}`, img);
      } else {
        const artUrl = sanitizeUrl(st.articleUrl, 360);
        if (artUrl) qs.set(`u${idx}`, artUrl);
      }
    });
  }

  return `/api/og?${qs.toString()}`;
}

function buildDaily4CaptionLocal(
  slots: Daily4SlotDraft[],
  dateLabel: string,
  mode: ExportMode
): string {
  const picked = slots.slice(0, 7);
  const tagSet = new Set<string>([
    '#velogoal',
    '#pilkanozna',
    '#football',
    '#transfery',
    '#podsumowaniednia',
    '#newsypilkarskie',
  ]);
  for (const st of picked) {
    if (tagSet.size >= 8) break;
    const tag = toHashtag(st.clubName);
    if (tag && tag !== '#pilkaeuropejska' && tag !== '#pilkanozna' && tag !== '#velogoal') {
      tagSet.add(tag);
    }
  }
  if (tagSet.size < 7) tagSet.add('#futbol');
  if (tagSet.size < 8) tagSet.add('#sport');
  const hashtags = Array.from(tagSet).slice(0, 8).join(' ');

  const lines = [
    `⚽ PIŁKARSKIE PODSUMOWANIE DNIA (${dateLabel})`,
    '',
    ...picked.map(
      (st, idx) => `${DAILY4_NUM_EMOJIS[idx] || `${idx + 1}.`} ${fitCleanTextLocal(st.title, 115)}`
    ),
    '',
    'Który news dzisiaj najmocniejszy? Daj numer 1–7 w komentarzu! 👇',
    '',
    mode === 'tiktok'
      ? `👉 Szukaj nas na TikToku: ${TIKTOK_NAME}`
      : `👉 Wyniki, składy i gry na żywo: ${SITE_DOMAIN} | TikTok: ${TIKTOK_NAME}`,
    '',
    hashtags,
  ];
  const raw = lines.join('\n');
  return mode === 'tiktok' ? sanitizeTikTokCaption(raw) : raw;
}

function pickInitialSevenRoundupSlots(pool: DailyPostItem[]): Daily4SlotDraft[] {
  const chosen: DailyPostItem[] = [];
  const seenIds = new Set<string>();

  // Ensure Story #1 has a valid photo URL for the WOW cover
  const heroWithPhoto = pool.find((item) => /^https?:\/\//i.test(item.imageUrl.trim()));
  if (heroWithPhoto) {
    chosen.push(heroWithPhoto);
    seenIds.add(heroWithPhoto.id);
  }

  for (const item of pool) {
    if (chosen.length >= 7) break;
    if (seenIds.has(item.id)) continue;
    chosen.push(item);
    seenIds.add(item.id);
  }

  return chosen.slice(0, 7).map((item) => ({
    sourceId: item.id,
    title: item.title,
    description: fitCleanTextLocal(item.subtitle || item.description || item.title, 125),
    clubName: item.clubName,
    imageUrl: item.imageUrl,
    articleUrl: item.articleUrl,
    accentHex: item.accentHex,
    dirty: false,
  }));
}

async function fetchSlideAsPngBlob(ogUrl: string): Promise<Blob | null> {
  try {
    const res = await fetch(ogUrl);
    if (!res.ok) return null;
    const rawBlob = await res.blob();
    if (rawBlob.type === 'image/png') return rawBlob;

    // Convert JPEG from /api/og to genuine PNG via offscreen canvas
    const objUrl = URL.createObjectURL(rawBlob);
    try {
      const img = await new Promise<HTMLImageElement | null>((resolve) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => resolve(null);
        el.src = objUrl;
      });
      if (!img) return rawBlob;
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || 1080;
      canvas.height = img.naturalHeight || 1350;
      const ctx = canvas.getContext('2d');
      if (!ctx) return rawBlob;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const pngBlob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/png')
      );
      return pngBlob || rawBlob;
    } finally {
      URL.revokeObjectURL(objUrl);
    }
  } catch {
    return null;
  }
}

function Daily4RoundupSection({
  pool,
  mode,
  isPublishing,
  isPublished,
  status,
  onPublish,
  onNotify,
}: {
  pool: DailyPostItem[];
  mode: ExportMode;
  isPublishing: boolean;
  isPublished: boolean;
  status: {
    state: 'idle' | 'publishing' | 'success' | 'error';
    message?: string;
    titles?: string[];
  };
  onPublish: (stories: Daily4SlotDraft[], caption: string) => Promise<void>;
  onNotify?: (message: string, accent?: 'sapphire' | 'gold') => void;
}) {
  const dateLabel = useMemo(() => getTodayPolishDateLocal(), []);
  const [activeSlide, setActiveSlide] = useState<Daily4SlideTab>(1);
  const [showEditor, setShowEditor] = useState(false);
  const [slots, setSlots] = useState<Daily4SlotDraft[]>(() =>
    pickInitialSevenRoundupSlots(pool)
  );
  const [debouncedSlots, setDebouncedSlots] = useState<Daily4SlotDraft[]>(slots);
  const [caption, setCaption] = useState(() =>
    buildDaily4CaptionLocal(pickInitialSevenRoundupSlots(pool), dateLabel, mode)
  );
  const [captionDirty, setCaptionDirty] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isDownloadingAll, setIsDownloadingAll] = useState(false);
  const [isSharingNative, setIsSharingNative] = useState(false);

  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  // Populate initial 7 slots once pool arrives, and sync auto-translations for unedited slots
  useEffect(() => {
    if (pool.length === 0) return;
    setSlots((prev) => {
      if (prev.length < 7) {
        return pickInitialSevenRoundupSlots(pool);
      }
      const byId = new Map(pool.map((p) => [p.id, p]));
      let changed = false;
      const next = prev.map((slot) => {
        if (slot.dirty) return slot;
        const fresh = byId.get(slot.sourceId);
        if (!fresh) return slot;
        const nextDesc = fitCleanTextLocal(
          fresh.subtitle || fresh.description || fresh.title,
          125
        );
        if (fresh.title !== slot.title || nextDesc !== slot.description) {
          changed = true;
          return {
            ...slot,
            title: fresh.title,
            description: nextDesc,
            clubName: fresh.clubName,
            imageUrl: fresh.imageUrl,
            articleUrl: fresh.articleUrl,
            accentHex: fresh.accentHex,
          };
        }
        return slot;
      });
      return changed ? next : prev;
    });
  }, [pool]);

  // Debounce slot edits so live /api/og preview updates smoothly without hammering on keypress
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSlots(slots);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [slots]);

  // Keep auto caption synced when slots or IG/TikTok mode changes unless manually edited
  useEffect(() => {
    if (!captionDirty && slots.length > 0) {
      setCaption(buildDaily4CaptionLocal(slots, dateLabel, mode));
    }
  }, [slots, dateLabel, mode, captionDirty]);

  const activePreviewUrl = useMemo(
    () => buildDaily4OgUrlLocal(activeSlide, debouncedSlots, dateLabel, mode),
    [activeSlide, debouncedSlots, dateLabel, mode]
  );

  useEffect(() => {
    setPreviewLoading(true);
    setPreviewError(false);
  }, [activePreviewUrl]);

  const handleSwapSlot = (slotIdx: number, newSourceId: string) => {
    const picked = pool.find((p) => p.id === newSourceId);
    if (!picked) return;
    setSlots((prev) =>
      prev.map((slot, idx) =>
        idx === slotIdx
          ? {
              sourceId: picked.id,
              title: picked.title,
              description: fitCleanTextLocal(
                picked.subtitle || picked.description || picked.title,
                125
              ),
              clubName: picked.clubName,
              imageUrl: picked.imageUrl,
              articleUrl: picked.articleUrl,
              accentHex: picked.accentHex,
              dirty: true,
            }
          : slot
      )
    );
  };

  const handleEditSlotField = (
    slotIdx: number,
    field: 'title' | 'description',
    value: string
  ) => {
    setSlots((prev) =>
      prev.map((slot, idx) =>
        idx === slotIdx ? { ...slot, [field]: value, dirty: true } : slot
      )
    );
  };

  const handleCopyCaption = async () => {
    try {
      const text = mode === 'tiktok' ? sanitizeTikTokCaption(caption) : caption;
      await navigator.clipboard.writeText(text);
      setCopied(true);
      onNotify?.(
        mode === 'tiktok'
          ? 'Skopiowano opis 7 newsów (TikTok)'
          : 'Skopiowano opis 7 newsów (IG)',
        'sapphire'
      );
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify?.('Nie udało się skopiować opisu', 'gold');
    }
  };

  const handleDownloadAllFourPng = async () => {
    if (isDownloadingAll) return;
    setIsDownloadingAll(true);
    try {
      const prefix = mode === 'tiktok' ? 'velogoal-tiktok-daily4' : 'velogoal-ig-daily4';
      for (const slideNum of [1, 2, 3, 4] as const) {
        const url = buildDaily4OgUrlLocal(slideNum, slots, dateLabel, mode);
        const blob = await fetchSlideAsPngBlob(url);
        if (blob) {
          const objUrl = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = objUrl;
          a.download = `${prefix}-slajd${slideNum}.png`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          window.setTimeout(() => URL.revokeObjectURL(objUrl), 1500);
        } else {
          window.open(url, '_blank', 'noopener,noreferrer');
        }
        await new Promise((r) => window.setTimeout(r, 240));
      }
      onNotify?.('Pobrano 4 slajdy Podsumowania Dnia (PNG)', 'sapphire');
    } finally {
      setIsDownloadingAll(false);
    }
  };

  const handleShareFourNative = async () => {
    if (isSharingNative) return;
    setIsSharingNative(true);
    try {
      const prefix = mode === 'tiktok' ? 'velogoal-tiktok-daily4' : 'velogoal-ig-daily4';
      const blobs = await Promise.all(
        ([1, 2, 3, 4] as const).map((slideNum) =>
          fetchSlideAsPngBlob(buildDaily4OgUrlLocal(slideNum, slots, dateLabel, mode))
        )
      );
      const files = blobs
        .map((b, i) =>
          b ? new File([b], `${prefix}-slajd${i + 1}.png`, { type: 'image/png' }) : null
        )
        .filter((f): f is File => f !== null);

      if (
        files.length > 0 &&
        typeof navigator !== 'undefined' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files })
      ) {
        try {
          await navigator.share({
            files,
            title: `VeloGoal Podsumowanie Dnia (${dateLabel})`,
          });
          onNotify?.('Udostępniono 4 slajdy PNG', 'sapphire');
          return;
        } catch {
          return;
        }
      }

      await handleDownloadAllFourPng();
    } finally {
      setIsSharingNative(false);
    }
  };

  const slideTabs: Array<{ id: Daily4SlideTab; label: string }> = [
    { id: 1, label: 'Slajd 1: WOW' },
    { id: 2, label: 'Slajd 2: Boxy 2–4' },
    { id: 3, label: 'Slajd 3: Boxy 5–7' },
    { id: 4, label: 'Slajd 4: Promo' },
  ];

  return (
    <section
      data-testid="daily4-roundup-section"
      className="rounded-2xl bg-white/[0.04] border border-white/[0.11] p-4 space-y-4"
    >
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#0A84FF]/20 border border-[#0A84FF]/40 text-[10px] font-bold uppercase tracking-wider text-[#64D2FF]">
              4 slajdy · 7 newsów · PL
            </span>
            {isPublished && (
              <span
                data-testid="daily-roundup-published-badge"
                className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-[10px] font-bold text-emerald-300"
              >
                ✓ Opublikowano
              </span>
            )}
            <span className="text-[11px] text-slate-400">
              Codzienny automat (15:00 UTC) + ręczny start
            </span>
          </div>
          <h3 className="mt-1 text-sm sm:text-base font-bold text-white">
            Podsumowanie Dnia (4 Slajdy / 7 Newsów)
          </h3>
          <p className="text-xs text-slate-400">
            Slajd 1 WOW + 3 boxy (2–4) + 3 boxy (5–7) + promo ({SITE_DOMAIN} · {INSTAGRAM_HANDLE} ·{' '}
            {TIKTOK_NAME})
          </p>
        </div>

        <button
          type="button"
          data-testid="toggle-daily4-editor-btn"
          onClick={() => setShowEditor((prev) => !prev)}
          className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] border border-white/[0.10] text-xs font-semibold text-slate-200 inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
        >
          <span>{showEditor ? 'Ukryj edytor 7 newsów' : 'Edytuj / podmień 7 newsów'}</span>
          {showEditor ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Main 2-Column Live Preview + Controls */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
        {/* Left: 4-Slide Switcher + Live /api/og?mode=daily4 Preview */}
        <div className="md:col-span-5 flex flex-col items-center gap-2.5">
          <div className="w-full max-w-[320px] grid grid-cols-2 gap-1 p-1 rounded-xl bg-white/[0.06] border border-white/[0.09]">
            {slideTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                data-testid={`daily4-tab-${tab.id}`}
                onClick={() => setActiveSlide(tab.id)}
                className={`min-h-[34px] px-2 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                  activeSlide === tab.id
                    ? 'bg-[#0A84FF] text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full max-w-[320px] rounded-xl overflow-hidden border border-white/[0.14] bg-[#080B12] aspect-[4/5] flex items-center justify-center">
            {!previewError ? (
              <img
                src={activePreviewUrl}
                alt={`Podgląd Slajd ${activeSlide}/4`}
                onLoad={() => setPreviewLoading(false)}
                onError={() => {
                  setPreviewLoading(false);
                  setPreviewError(true);
                }}
                className="w-full h-full object-contain block"
              />
            ) : (
              <div className="p-4 text-center text-xs text-slate-400">
                Podgląd slajdu {activeSlide}/4 wymaga serwera /api/og.
              </div>
            )}
            {previewLoading && !previewError && (
              <div className="absolute inset-0 bg-black/45 flex items-center justify-center">
                <Loader2 className="w-5 h-5 animate-spin text-[#5AC8FA]" />
              </div>
            )}
          </div>
        </div>

        {/* Right: Compact 7-News Summary + Caption + 1-Click Publish/Download/Share */}
        <div className="md:col-span-7 flex flex-col gap-3 min-w-0">
          {/* Compact 7-story overview chips */}
          <div className="rounded-xl bg-black/30 border border-white/[0.08] p-3 space-y-1.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Wybrane 7 newsów ({slots.length}/7)
            </div>
            {slots.length > 0 ? (
              <ol className="space-y-1 text-xs text-slate-200">
                {slots.map((st, idx) => (
                  <li key={`${st.sourceId}-${idx}`} className="flex items-start gap-2 min-w-0">
                    <span className="font-mono-num text-[11px] font-bold text-[#5AC8FA] shrink-0 mt-0.5">
                      0{idx + 1}
                    </span>
                    <span className="truncate">{st.title}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-xs text-slate-400">
                Automat dobierze 7 najlepszych newsów po kliknięciu publikacji.
              </p>
            )}
          </div>

          {/* Caption preview & editor */}
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-slate-400 block">
              Opis Podsumowania (
              {mode === 'tiktok' ? `TikTok · ${TIKTOK_NAME}` : `Instagram · ${INSTAGRAM_HANDLE}`})
            </label>
            <textarea
              rows={5}
              value={caption}
              onChange={(e) => {
                setCaption(e.target.value);
                setCaptionDirty(true);
              }}
              className="w-full px-3 py-2 rounded-xl bg-black/35 border border-white/[0.11] focus:border-[#0A84FF] outline-none text-xs text-slate-100 leading-relaxed resize-y"
            />
          </div>

          {/* Action Buttons (Strict IG vs TikTok platform lock) */}
          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2">
            <button
              type="button"
              data-testid="download-daily4-png-btn"
              disabled={isDownloadingAll}
              onClick={() => void handleDownloadAllFourPng()}
              className="min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white/[0.09] hover:bg-white/[0.16] disabled:opacity-55 text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              {isDownloadingAll ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>Pobierz 4 slajdy PNG</span>
            </button>

            {canNativeShare && (
              <button
                type="button"
                data-testid="share-daily4-native-btn"
                disabled={isSharingNative}
                onClick={() => void handleShareFourNative()}
                className={`min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  mode === 'tiktok'
                    ? 'bg-[#0A84FF] hover:bg-[#2997FF] text-white'
                    : 'bg-white/[0.09] hover:bg-white/[0.16] text-white'
                }`}
              >
                {isSharingNative ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Share2 className="w-4 h-4" />
                )}
                <span>Udostępnij na telefonie</span>
              </button>
            )}

            <button
              type="button"
              data-testid="copy-daily4-caption-btn"
              onClick={() => void handleCopyCaption()}
              className="min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white/[0.09] hover:bg-white/[0.16] text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              {copied ? (
                <Check className="w-4 h-4 text-[#30D158]" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
              <span>
                {copied
                  ? 'Skopiowano!'
                  : mode === 'tiktok'
                    ? 'Kopiuj opis TikTok'
                    : 'Kopiuj opis IG'}
              </span>
            </button>

            {mode === 'instagram' && (
              <button
                type="button"
                data-testid="publish-daily-roundup-btn"
                disabled={status.state === 'publishing' || isPublishing || isPublished}
                onClick={() => void onPublish(slots, caption)}
                className={`w-full sm:w-auto sm:ml-auto min-h-[44px] px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors shrink-0 ${
                  isPublished
                    ? 'bg-emerald-500/20 border border-emerald-400/45 text-emerald-300 cursor-default'
                    : 'bg-[#0A84FF] hover:bg-[#2997FF] disabled:opacity-65 disabled:cursor-wait text-white cursor-pointer'
                }`}
              >
                {status.state === 'publishing' || isPublishing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Publikuję 4 slajdy na IG...</span>
                  </>
                ) : isPublished ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>✓ Opublikowano</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>Wrzuć 4-slajdowe Podsumowanie na IG ({INSTAGRAM_HANDLE})</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Optional Inline Editor to Swap or Edit Any of the 7 Stories */}
      {showEditor && slots.length > 0 && (
        <div
          data-testid="daily4-stories-editor"
          className="rounded-xl bg-black/30 border border-white/[0.09] p-3.5 space-y-3"
        >
          <div className="text-xs font-bold text-white">
            Edytuj lub podmień dowolny z 7 newsów (podgląd aktualizuje się automatycznie)
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {slots.map((slot, idx) => (
              <div
                key={`slot-edit-${idx}`}
                className="rounded-xl bg-white/[0.03] border border-white/[0.08] p-3 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-[#64D2FF]">
                    #{idx + 1} · {idx === 0 ? 'Slajd 1 (WOW)' : idx <= 3 ? 'Slajd 2' : 'Slajd 3'}
                  </span>
                  <span className="text-[10px] text-slate-400 truncate max-w-[140px]">
                    {slot.clubName}
                  </span>
                </div>
                {pool.length > 0 && (
                  <select
                    value={slot.sourceId}
                    onChange={(e) => handleSwapSlot(idx, e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#181B26] border border-white/[0.12] text-[11px] text-slate-200 outline-none focus:border-[#0A84FF]"
                  >
                    {pool.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        [{opt.clubName}] {opt.title.slice(0, 68)}
                      </option>
                    ))}
                  </select>
                )}
                <input
                  type="text"
                  value={slot.title}
                  onChange={(e) => handleEditSlotField(idx, 'title', e.target.value)}
                  placeholder="Nagłówek"
                  className="w-full px-2.5 py-1.5 rounded-lg bg-black/40 border border-white/[0.11] focus:border-[#0A84FF] outline-none text-xs font-semibold text-white"
                />
                <input
                  type="text"
                  value={slot.description}
                  onChange={(e) => handleEditSlotField(idx, 'description', e.target.value)}
                  placeholder="Krótki konkretny opis"
                  className="w-full px-2.5 py-1.5 rounded-lg bg-black/40 border border-white/[0.11] focus:border-[#0A84FF] outline-none text-[11px] text-slate-200"
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Publish Status Feedback */}
      {status.state === 'publishing' && status.message && (
        <div className="rounded-xl bg-[#0A84FF]/12 border border-[#0A84FF]/30 px-3.5 py-2.5 text-xs text-[#93C5FD] flex items-center gap-2">
          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
          <span>{status.message}</span>
        </div>
      )}

      {status.state === 'success' && status.message && (
        <div
          data-testid="daily-roundup-success"
          className="rounded-xl bg-[#30D158]/14 border border-[#30D158]/40 px-3.5 py-2.5 text-xs text-[#86EFAC] space-y-1"
        >
          <div className="flex items-center gap-2 font-semibold">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-[#30D158]" />
            <span>{status.message}</span>
          </div>
          {status.titles && status.titles.length > 0 && (
            <ul className="pl-6 list-disc text-[11px] text-[#BBF7D0]/90 space-y-0.5">
              {status.titles.map((t, idx) => (
                <li key={idx}>{t}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {status.state === 'error' && status.message && (
        <div
          data-testid="daily-roundup-error"
          className="rounded-xl bg-[#FF453A]/14 border border-[#FF453A]/40 px-3.5 py-2.5 text-xs text-[#FCA5A5] flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0 text-[#FF6961] mt-0.5" />
          <span className="break-words">{status.message}</span>
        </div>
      )}
    </section>
  );
}

interface BootstrapHealthState {
  status: 'idle' | 'loading' | 'ok' | 'error';
  httpStatus?: number;
  latencyMs?: number;
  generatedAt?: string;
  newsCount?: number;
  transfersCount?: number;
  matchesCount?: number;
  checkedAt?: string;
  error?: string;
}

function formatAdminTimestamp(iso?: string | null): string {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString('pl-PL', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function Daily9x16TabContainer({
  dailyPack,
  newsCount,
  transfersCount,
  matchesCount,
  onSwitchToInstagram,
}: {
  dailyPack: DailyPostItem[];
  newsCount: number;
  transfersCount: number;
  matchesCount: number;
  onSwitchToInstagram: () => void;
}) {
  return (
    <div
      role="tabpanel"
      id="admin-tabpanel-daily-9x16"
      aria-labelledby="admin-tab-daily-9x16"
      data-testid="admin-panel-daily-9x16"
      className="space-y-5"
    >
      {/* Hero Container Ready for Prompt 6 — Vertical 9:16 Daily Pack Studio */}
      <section className="rounded-2xl bg-gradient-to-br from-[#0A84FF]/[0.14] via-[#131829]/90 to-[#10121A] border border-[#0A84FF]/30 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <span className="w-11 h-11 rounded-2xl bg-[#0A84FF]/20 border border-[#0A84FF]/40 text-[#64D2FF] flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display font-bold text-base sm:text-lg text-white">
                  VeloGoal Daily 9:16 Studio
                </h3>
                <span className="px-2.5 py-0.5 rounded-full bg-[#30D158]/16 border border-[#30D158]/35 text-[10px] font-bold uppercase tracking-wider text-[#6EE7B7]">
                  Gotowy kontener · 1080×1920
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-2xl">
                Pionowy generator dziennych paczek dla TikTok, Instagram Reels i Stories (9:16).
                Pula aktualnych materiałów z dzisiejszego wydania jest gotowa do podpięcia w kolejnym kroku.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onSwitchToInstagram}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.12] text-xs font-semibold text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
          >
            <Instagram className="w-3.5 h-3.5 text-[#64D2FF]" aria-hidden="true" />
            <span>Otwórz Instagram 4:5</span>
          </button>
        </div>

        {/* Live Pool Readiness KPIs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
          <div className="rounded-xl bg-black/30 border border-white/[0.08] px-3.5 py-2.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Paczka 9:16
            </p>
            <p className="font-mono-num text-lg font-bold text-white mt-0.5">
              {dailyPack.length} kart
            </p>
          </div>
          <div className="rounded-xl bg-black/30 border border-white/[0.08] px-3.5 py-2.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Newsy w puli
            </p>
            <p className="font-mono-num text-lg font-bold text-[#64D2FF] mt-0.5">
              {newsCount}
            </p>
          </div>
          <div className="rounded-xl bg-black/30 border border-white/[0.08] px-3.5 py-2.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Transfery
            </p>
            <p className="font-mono-num text-lg font-bold text-[#FFB340] mt-0.5">
              {transfersCount}
            </p>
          </div>
          <div className="rounded-xl bg-black/30 border border-white/[0.08] px-3.5 py-2.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Mecze
            </p>
            <p className="font-mono-num text-lg font-bold text-[#30D158] mt-0.5">
              {matchesCount}
            </p>
          </div>
        </div>
      </section>

      {/* Curated Vertical Queue Preview */}
      <section className="rounded-2xl bg-white/[0.025] border border-white/[0.08] p-4 sm:p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-bold text-white">
              Kolejka tematów na dziś (9:16 Daily Pack)
            </h4>
            <p className="text-xs text-slate-400">
              Automatycznie wyselekcjonowane karty gotowe pod eksport TikTok / Reels / Stories
            </p>
          </div>
          <span className="font-mono-num text-xs font-semibold text-slate-400 shrink-0">
            {dailyPack.length} / 5
          </span>
        </div>

        {dailyPack.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {dailyPack.map((item, idx) => (
              <div
                key={item.id}
                className="rounded-xl bg-white/[0.03] border border-white/[0.08] p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-300 min-w-0">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: item.accentHex }}
                    />
                    <span className="truncate">{item.badge}</span>
                  </span>
                  <span className="font-mono-num text-[10px] font-bold text-slate-500 shrink-0">
                    #{idx + 1}
                  </span>
                </div>
                <p className="text-xs font-semibold text-white line-clamp-2 leading-snug">
                  {item.title}
                </p>
                <p className="text-[11px] text-slate-400 truncate">
                  {item.clubName} · {item.sourceName}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-xl bg-white/[0.02] border border-white/[0.06] p-6 text-center text-xs text-slate-400">
            Ładowanie aktualnej puli newsów, transferów i meczów…
          </div>
        )}
      </section>
    </div>
  );
}

function AdminSystemStatusTab({
  articlesCount,
  transfersCount,
  matchesCount,
  fetchedAt,
  onLogout,
  onRefreshFeeds,
  onSessionExpired,
  onNotify,
}: {
  articlesCount: number;
  transfersCount: number;
  matchesCount: number;
  fetchedAt?: string | null;
  onLogout: () => Promise<void>;
  onRefreshFeeds?: () => Promise<void> | void;
  onSessionExpired: () => void;
  onNotify?: (message: string, accent?: 'sapphire' | 'gold') => void;
}) {
  const [authStatus, setAuthStatus] = useState<{
    checking: boolean;
    authenticated: boolean;
    checkedAt: string;
  }>(() => ({
    checking: false,
    authenticated: true,
    checkedAt: new Date().toISOString(),
  }));

  const [bootstrapHealth, setBootstrapHealth] = useState<BootstrapHealthState>({
    status: 'idle',
  });
  const [isRefreshingCache, setIsRefreshingCache] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const checkBootstrapHealth = useCallback(async (force = false) => {
    setBootstrapHealth((prev) => ({
      ...prev,
      status: 'loading',
      error: undefined,
    }));
    const started = typeof performance !== 'undefined' ? performance.now() : Date.now();
    try {
      const url = force ? '/api/feeds/bootstrap?force=1' : '/api/feeds/bootstrap';
      const res = await fetch(url, {
        method: 'GET',
        cache: 'no-store',
      });
      const elapsed = Math.round(
        (typeof performance !== 'undefined' ? performance.now() : Date.now()) - started
      );
      if (!res.ok) {
        setBootstrapHealth({
          status: 'error',
          httpStatus: res.status,
          latencyMs: elapsed,
          checkedAt: new Date().toISOString(),
          error: `HTTP ${res.status}`,
        });
        return false;
      }
      const payload = (await res.json()) as {
        generatedAt?: string;
        news?: unknown[];
        transfers?: unknown[];
        matches?: unknown[];
      };
      setBootstrapHealth({
        status: 'ok',
        httpStatus: res.status,
        latencyMs: elapsed,
        generatedAt: payload.generatedAt,
        newsCount: Array.isArray(payload.news) ? payload.news.length : 0,
        transfersCount: Array.isArray(payload.transfers) ? payload.transfers.length : 0,
        matchesCount: Array.isArray(payload.matches) ? payload.matches.length : 0,
        checkedAt: new Date().toISOString(),
      });
      return true;
    } catch (err) {
      const elapsed = Math.round(
        (typeof performance !== 'undefined' ? performance.now() : Date.now()) - started
      );
      setBootstrapHealth({
        status: 'error',
        latencyMs: elapsed,
        checkedAt: new Date().toISOString(),
        error: err instanceof Error ? err.message : 'Błąd połączenia z /api/feeds/bootstrap',
      });
      return false;
    }
  }, []);

  const handleRecheckAuth = useCallback(async () => {
    setAuthStatus((prev) => ({ ...prev, checking: true }));
    try {
      const res = await fetch('/api/admin-auth', {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
      });
      const data = res.ok
        ? ((await res.json()) as { authenticated?: boolean })
        : { authenticated: false };
      const ok = Boolean(data.authenticated);
      setAuthStatus({
        checking: false,
        authenticated: ok,
        checkedAt: new Date().toISOString(),
      });
      if (!ok) {
        onSessionExpired();
      } else {
        onNotify?.('Sesja administratora zweryfikowana na serwerze', 'sapphire');
      }
    } catch {
      setAuthStatus((prev) => ({
        ...prev,
        checking: false,
        checkedAt: new Date().toISOString(),
      }));
      onNotify?.('Nie udało się zweryfikować sesji (błąd sieci)', 'gold');
    }
  }, [onNotify, onSessionExpired]);

  const handleManualCacheRefresh = useCallback(async () => {
    if (isRefreshingCache) return;
    setIsRefreshingCache(true);
    try {
      const [healthOk] = await Promise.all([
        checkBootstrapHealth(true),
        Promise.resolve(onRefreshFeeds?.()),
      ]);
      onNotify?.(
        healthOk
          ? 'Odświeżono cache /api/feeds/bootstrap oraz bieżące feedy portalu'
          : 'Odświeżono feedy klienta, ale /api/feeds/bootstrap zgłosił błąd',
        healthOk ? 'sapphire' : 'gold'
      );
    } finally {
      setIsRefreshingCache(false);
    }
  }, [checkBootstrapHealth, isRefreshingCache, onNotify, onRefreshFeeds]);

  useEffect(() => {
    void checkBootstrapHealth(false);
  }, [checkBootstrapHealth]);

  return (
    <div
      role="tabpanel"
      id="admin-tabpanel-system"
      aria-labelledby="admin-tab-system"
      data-testid="admin-panel-system"
      className="space-y-4"
    >
      {/* Row 1: Server Auth Status + Portal Counts */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Server Auth Card */}
        <section className="rounded-2xl bg-white/[0.03] border border-white/[0.09] p-4 sm:p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-[#30D158]/16 border border-[#30D158]/35 text-[#30D158] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-white truncate">
                  Autoryzacja serwerowa
                </h3>
                <p className="text-[11px] text-slate-400">
                  Endpoint: <code className="text-slate-300">/api/admin-auth</code>
                </p>
              </div>
            </div>
            <span
              data-testid="admin-system-auth-badge"
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1.5 shrink-0 ${
                authStatus.authenticated
                  ? 'bg-[#30D158]/16 border border-[#30D158]/35 text-[#6EE7B7]'
                  : 'bg-[#FF453A]/16 border border-[#FF453A]/35 text-[#FCA5A5]'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  authStatus.authenticated ? 'bg-[#30D158]' : 'bg-[#FF453A]'
                }`}
              />
              <span>{authStatus.authenticated ? 'Aktywna' : 'Wygasła'}</span>
            </span>
          </div>

          <div className="rounded-xl bg-black/25 border border-white/[0.06] px-3.5 py-2.5 text-xs text-slate-300 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400">Tryb sesji</span>
              <span className="font-semibold text-white">HttpOnly Cookie</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400">Ostatnia weryfikacja</span>
              <span className="font-mono-num text-slate-200">
                {formatAdminTimestamp(authStatus.checkedAt)}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={authStatus.checking}
              onClick={() => void handleRecheckAuth()}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white/[0.07] hover:bg-white/[0.13] disabled:opacity-60 text-xs font-semibold text-slate-100 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${authStatus.checking ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Sprawdź sesję</span>
            </button>

            <button
              type="button"
              data-testid="admin-system-logout"
              disabled={isLoggingOut}
              onClick={() => {
                setIsLoggingOut(true);
                void onLogout().finally(() => setIsLoggingOut(false));
              }}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#FF375F]/16 hover:bg-[#FF375F]/26 border border-[#FF375F]/40 disabled:opacity-60 text-xs font-semibold text-[#FF85A1] inline-flex items-center gap-1.5 transition-colors cursor-pointer ml-auto"
            >
              {isLoggingOut ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>Wyloguj</span>
            </button>
          </div>
        </section>

        {/* Current Portal Data Counts Card */}
        <section className="rounded-2xl bg-white/[0.03] border border-white/[0.09] p-4 sm:p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-[#0A84FF]/16 border border-[#0A84FF]/35 text-[#64D2FF] flex items-center justify-center shrink-0">
                <Database className="w-4 h-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-white truncate">
                  Aktualne dane w portalu
                </h3>
                <p className="text-[11px] text-slate-400">
                  Ostatni sync: <span className="font-mono-num text-slate-300">{formatAdminTimestamp(fetchedAt)}</span>
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-xl bg-black/25 border border-white/[0.07] p-3 text-center">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Newsy
              </p>
              <p
                data-testid="admin-system-news-count"
                className="font-mono-num text-xl font-bold text-white mt-1"
              >
                {articlesCount}
              </p>
            </div>
            <div className="rounded-xl bg-black/25 border border-white/[0.07] p-3 text-center">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Transfery
              </p>
              <p
                data-testid="admin-system-transfers-count"
                className="font-mono-num text-xl font-bold text-[#FFB340] mt-1"
              >
                {transfersCount}
              </p>
            </div>
            <div className="rounded-xl bg-black/25 border border-white/[0.07] p-3 text-center">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Mecze
              </p>
              <p
                data-testid="admin-system-matches-count"
                className="font-mono-num text-xl font-bold text-[#30D158] mt-1"
              >
                {matchesCount}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="admin-system-refresh-cache"
            disabled={isRefreshingCache}
            onClick={() => void handleManualCacheRefresh()}
            className="w-full min-h-[42px] px-4 py-2.5 rounded-xl bg-[#0A84FF] hover:bg-[#2997FF] disabled:opacity-60 text-xs font-semibold text-white inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {isRefreshingCache ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Odświeżanie cache i feedów…</span>
              </>
            ) : (
              <>
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                <span>Odśwież cache i feedy (force=1)</span>
              </>
            )}
          </button>
        </section>
      </div>

      {/* Row 2: Live /api/feeds/bootstrap Health Check */}
      <section className="rounded-2xl bg-white/[0.03] border border-white/[0.09] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[#FFB340]/16 border border-[#FFB340]/35 text-[#FFB340] flex items-center justify-center shrink-0">
              <Activity className="w-4 h-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-white truncate">
                Live Health Check: /api/feeds/bootstrap
              </h3>
              <p className="text-[11px] text-slate-400">
                Sprawdza żywotność endpointu Edge, opóźnienie odpowiedzi oraz świeżość snapshotu
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="admin-system-health-recheck"
            disabled={bootstrapHealth.status === 'loading'}
            onClick={() => void checkBootstrapHealth(false)}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.13] disabled:opacity-60 text-xs font-semibold text-slate-100 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${
                bootstrapHealth.status === 'loading' ? 'animate-spin' : ''
              }`}
              aria-hidden="true"
            />
            <span>Sprawdź ponownie</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="rounded-xl bg-black/25 border border-white/[0.07] px-3.5 py-2.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Status HTTP
            </p>
            <p
              data-testid="admin-bootstrap-status"
              className={`font-mono-num text-sm font-bold mt-1 ${
                bootstrapHealth.status === 'ok'
                  ? 'text-[#30D158]'
                  : bootstrapHealth.status === 'error'
                    ? 'text-[#FF6482]'
                    : 'text-slate-300'
              }`}
            >
              {bootstrapHealth.status === 'loading'
                ? 'Sprawdzanie…'
                : bootstrapHealth.status === 'ok'
                  ? `${bootstrapHealth.httpStatus ?? 200} OK`
                  : bootstrapHealth.status === 'error'
                    ? bootstrapHealth.error || 'Błąd'
                    : 'Oczekuje'}
            </p>
          </div>

          <div className="rounded-xl bg-black/25 border border-white/[0.07] px-3.5 py-2.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Opóźnienie
            </p>
            <p className="font-mono-num text-sm font-bold text-white mt-1">
              {typeof bootstrapHealth.latencyMs === 'number'
                ? `${bootstrapHealth.latencyMs} ms`
                : '—'}
            </p>
          </div>

          <div className="rounded-xl bg-black/25 border border-white/[0.07] px-3.5 py-2.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Snapshot serwera
            </p>
            <p className="font-mono-num text-xs font-semibold text-slate-200 mt-1.5 truncate">
              {formatAdminTimestamp(bootstrapHealth.generatedAt)}
            </p>
          </div>

          <div className="rounded-xl bg-black/25 border border-white/[0.07] px-3.5 py-2.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Payload (N / T / M)
            </p>
            <p className="font-mono-num text-sm font-bold text-white mt-1">
              {bootstrapHealth.status === 'ok'
                ? `${bootstrapHealth.newsCount ?? 0} / ${bootstrapHealth.transfersCount ?? 0} / ${bootstrapHealth.matchesCount ?? 0}`
                : '—'}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

const ADMIN_DASHBOARD_TABS: Array<{
  id: AdminDashboardTab;
  label: string;
}> = [
  { id: 'daily-9x16', label: '📱 VeloGoal Daily 9:16' },
  { id: 'instagram-4x5', label: '📸 Instagram 4:5' },
  { id: 'system', label: '⚙️ Status & System' },
];

export function AdminStudioModal({
  isOpen,
  lang,
  articles,
  transfers,
  matches = [],
  fetchedAt = null,
  initialAuthenticated = false,
  onClose,
  onNotify,
  onOpenSocialPack,
  onRefreshFeeds,
}: AdminStudioModalProps) {
  const [isUnlocked, setIsUnlocked] = useState<boolean>(initialAuthenticated);
  const [activeAdminTab, setActiveAdminTab] = useState<AdminDashboardTab>('instagram-4x5');
  const tabRefs = useRef<Record<AdminDashboardTab, HTMLButtonElement | null>>({
    'daily-9x16': null,
    'instagram-4x5': null,
    system: null,
  });
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSubmittingAuth, setIsSubmittingAuth] = useState(false);
  const [exportMode, setExportMode] = useState<ExportMode>('instagram');
  const [showManualPicker, setShowManualPicker] = useState(false);
  const [manualItemId, setManualItemId] = useState('');

  const [translatedArticlesMap, setTranslatedArticlesMap] = useState<
    Record<string, NewsArticle>
  >({});
  const [translatedTransfersMap, setTranslatedTransfersMap] = useState<
    Record<string, TransferRumor>
  >({});
  const [roundupStatus, setRoundupStatus] = useState<{
    state: 'idle' | 'publishing' | 'success' | 'error';
    message?: string;
    titles?: string[];
  }>({ state: 'idle' });
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const publishingIdRef = useRef<string | null>(null);
  const [publishedIds, setPublishedIds] = useState<Set<string>>(() => new Set());

  const handleTryAcquirePublishLock = useCallback((id: string): boolean => {
    if (publishingIdRef.current !== null) return false;
    publishingIdRef.current = id;
    setPublishingId(id);
    return true;
  }, []);

  const handleReleasePublishLock = useCallback((id: string) => {
    if (publishingIdRef.current === id) {
      publishingIdRef.current = null;
      setPublishingId(null);
    }
  }, []);

  const handleMarkPublished = useCallback((id: string) => {
    setPublishedIds((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  }, []);

  useEffect(() => {
    setIsUnlocked(initialAuthenticated);
  }, [initialAuthenticated]);

  // Verify existing server-side session on mount and remove any legacy localStorage secrets
  useEffect(() => {
    purgeLegacyLocalAdminStorage();
    let cancelled = false;

    const verifySession = async () => {
      try {
        const res = await fetch('/api/admin-auth', {
          method: 'GET',
          credentials: 'include',
        });
        if (!res.ok) return;
        const data = (await res.json()) as { authenticated?: boolean };
        if (!cancelled) {
          setIsUnlocked(Boolean(data.authenticated));
        }
      } catch {
        // Keep current auth state on transient network error
      }
    };

    void verifySession();

    const onAuthChange = (event: Event) => {
      const custom = event as CustomEvent<{ authenticated?: boolean }>;
      if (typeof custom.detail?.authenticated === 'boolean') {
        setIsUnlocked(custom.detail.authenticated);
      }
    };
    window.addEventListener(ADMIN_AUTH_CHANGE_EVENT, onAuthChange);
    return () => {
      cancelled = true;
      window.removeEventListener(ADMIN_AUTH_CHANGE_EVENT, onAuthChange);
    };
  }, []);

  const rankedArticles = useMemo(() => {
    return [...articles].sort((a, b) => {
      const scoreA =
        (a.isHero ? 50 : 0) +
        (a.isBreaking ? 30 : 0) +
        (a.topScore ?? 0) -
        Math.min(a.minutesAgo || 0, 720) * 0.05;
      const scoreB =
        (b.isHero ? 50 : 0) +
        (b.isBreaking ? 30 : 0) +
        (b.topScore ?? 0) -
        Math.min(b.minutesAgo || 0, 720) * 0.05;
      return scoreB - scoreA;
    });
  }, [articles]);

  const rankedTransfers = useMemo(() => {
    return [...transfers].sort((a, b) => {
      const scoreA =
        (a.isSpotlight ? 40 : 0) +
        (a.status === 'confirmed' ? 25 : 0) +
        a.reliability * 3;
      const scoreB =
        (b.isSpotlight ? 40 : 0) +
        (b.status === 'confirmed' ? 25 : 0) +
        b.reliability * 3;
      return scoreB - scoreA;
    });
  }, [transfers]);

  // Proactively translate top curated news & transfer items to Polish when Admin Studio opens
  useEffect(() => {
    if (!isOpen || !isUnlocked) return;
    let cancelled = false;

    const pendingArticles = rankedArticles
      .slice(0, 10)
      .filter((a) => !translatedArticlesMap[a.id] && articleNeedsTranslation(a, 'pl'));
    const pendingTransfers = rankedTransfers
      .slice(0, 4)
      .filter((tr) => !translatedTransfersMap[tr.id] && transferNeedsTranslation(tr, 'pl'));

    if (pendingArticles.length === 0 && pendingTransfers.length === 0) return;

    void (async () => {
      const [doneArticles, doneTransfers] = await Promise.all([
        Promise.all(pendingArticles.map((a) => translateArticleFree(a, 'pl'))),
        Promise.all(pendingTransfers.map((tr) => translateTransferFree(tr, 'pl'))),
      ]);
      if (cancelled) return;

      if (doneArticles.length > 0) {
        setTranslatedArticlesMap((prev) => {
          const next = { ...prev };
          for (const a of doneArticles) next[a.id] = a;
          return next;
        });
      }
      if (doneTransfers.length > 0) {
        setTranslatedTransfersMap((prev) => {
          const next = { ...prev };
          for (const tr of doneTransfers) next[tr.id] = tr;
          return next;
        });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isOpen, isUnlocked, rankedArticles, rankedTransfers, translatedArticlesMap, translatedTransfersMap]);

  const newsItems = useMemo<DailyPostItem[]>(() => {
    return rankedArticles.slice(0, 20).map((rawArticle) => {
      const a = translatedArticlesMap[rawArticle.id] ?? rawArticle;
      const club = a.clubIds[0] ? CLUBS_BY_ID[a.clubIds[0]] : undefined;
      const title = truncateWords(getArticleDisplayTitle(a, 'pl'), 110);
      const subtitle = truncateWords(getArticleDisplaySummary(a, 'pl'), 155);
      const description = fitCleanTextLocal(
        getArticleDisplayBody(a, 'pl') || getArticleDisplaySummary(a, 'pl') || title,
        450
      );
      const clubName = truncateWords(club?.name || a.sourceName || 'Piłka europejska', 34);
      const rawTakeaways = a.takeaways?.pl?.filter(Boolean) ?? [];
      const points = buildCleanPoints(
        [rawTakeaways[0], rawTakeaways[1], subtitle, rawTakeaways[2]],
        [
          subtitle || title,
          `Dotyczy: ${clubName}`,
          `Źródło: ${a.sourceName} · Pełny raport na VeloGoal`,
        ]
      );
      return {
        id: `news:${a.id}`,
        category: 'news',
        badge: a.isBreaking ? 'PILNE · WIADOMOŚĆ' : 'WIADOMOŚĆ DNIA',
        clubName,
        accentHex: resolveClubAccentHex(
          club?.id,
          `${clubName} ${title}`,
          club?.primaryColor
        ),
        title,
        subtitle,
        description,
        points,
        question: 'Co o tym sądzisz? Napisz swoją opinię w komentarzu!',
        imageUrl: a.imageUrl || '',
        articleUrl: a.sourceUrl || '',
        sourceName: a.sourceName,
      };
    });
  }, [rankedArticles, translatedArticlesMap]);

  const transferItems = useMemo<DailyPostItem[]>(() => {
    return rankedTransfers.slice(0, 15).map((rawTr) => {
      const tr = translatedTransfersMap[rawTr.id] ?? rawTr;
      const clubId = tr.toClubId || tr.fromClubId;
      const club = clubId ? CLUBS_BY_ID[clubId] : undefined;
      const title = truncateWords(getTransferDisplayTitle(tr, 'pl'), 110);
      const fullSummary = getTransferDisplaySummary(tr, 'pl');
      const subtitle = truncateWords(fullSummary, 155);
      const description = fitCleanTextLocal(
        [
          fullSummary || title,
          tr.fee?.pl ? `Kwota / status: ${tr.fee.pl}.` : null,
          `Ocena wiarygodności raportu: ${tr.reliability}/10.`,
        ]
          .filter(Boolean)
          .join(' '),
        450
      );
      const clubName = truncateWords(club?.name || tr.toClub || tr.fromClub || 'Transfery', 34);
      const points = buildCleanPoints(
        [
          subtitle,
          `Wiarygodność: ${tr.reliability}/10 · ${tr.fee?.pl || 'Negocjacje'}`,
          `Źródło: ${tr.sourceName} · Raport transferowy VeloGoal`,
        ],
        [
          subtitle || title,
          `Wiarygodność: ${tr.reliability}/10 · ${tr.fee?.pl || 'Negocjacje'}`,
          `Źródło: ${tr.sourceName}`,
        ]
      );
      return {
        id: `tr:${tr.id}`,
        category: 'transfer',
        badge: tr.status === 'confirmed' ? 'OFICJALNIE · TRANSFER' : 'GORĄCY TRANSFER',
        clubName,
        accentHex: '#FFB340',
        title,
        subtitle,
        description,
        points,
        question: 'Dobra decyzja czy ryzykowny transfer? Daj znać w komentarzu!',
        imageUrl: tr.imageUrl || '',
        articleUrl: tr.sourceUrl || '',
        sourceName: tr.sourceName,
      };
    });
  }, [rankedTransfers, translatedTransfersMap]);

  const matchItems = useMemo<DailyPostItem[]>(() => {
    const upcoming = matches.filter((m) => m.matchState !== 'post');
    const source = upcoming.length > 0 ? upcoming : matches;
    const ranked = [...source].sort((a, b) => {
      const scoreA =
        (a.isPickOfDay ? 60 : 0) +
        (a.isTopPick ? 30 : 0) +
        (a.isMarquee ? 20 : 0) +
        (a.valueScore ?? 0) +
        a.confidence * 6;
      const scoreB =
        (b.isPickOfDay ? 60 : 0) +
        (b.isTopPick ? 30 : 0) +
        (b.isMarquee ? 20 : 0) +
        (b.valueScore ?? 0) +
        b.confidence * 6;
      return scoreB - scoreA;
    });

    return ranked.slice(0, 10).map((m) => {
      const home = m.homeTeamName || CLUBS_BY_ID[m.homeClubId]?.name || 'Gospodarze';
      const away = m.awayTeamName || CLUBS_BY_ID[m.awayClubId]?.name || 'Goście';
      const title = truncateWords(`${home} vs ${away}`, 110);
      const pickText = m.recommendedPick?.pl || m.recommendedPick?.en || '';
      const rationale = m.rationale?.pl || m.rationale?.en || '';
      const subtitle = truncateWords(
        [
          pickText ? `Typ statystyczny: ${pickText}` : null,
          m.kickoff?.pl ? `Start: ${m.kickoff.pl}` : null,
          rationale,
        ]
          .filter(Boolean)
          .join(' · '),
        155
      );

      const stats = m.keyStats?.pl?.filter(Boolean) ?? [];
      const description = fitCleanTextLocal(
        [
          pickText ? `Typ statystyczny: ${pickText}.` : null,
          m.kickoff?.pl ? `Start spotkania: ${m.kickoff.pl}.` : null,
          rationale,
          stats[0],
          stats[1],
        ]
          .filter(Boolean)
          .join(' '),
        450
      );
      const points = buildCleanPoints(
        [
          pickText ? `Typ modelu: ${pickText}` : subtitle,
          stats[0] || rationale,
          stats[1] || '18+ | Analiza ma charakter wyłącznie statystyczny',
        ],
        [
          pickText ? `Typ modelu: ${pickText}` : subtitle || title,
          `Start meczu: ${m.kickoff?.pl || 'Dziś'}`,
          '18+ | Analiza ma charakter wyłącznie statystyczny',
        ]
      );

      return {
        id: `match:${m.id}`,
        category: 'match',
        badge: m.isPickOfDay ? 'MECZ DNIA · ANALIZA' : 'ANALIZA MECZU',
        clubName: truncateWords(`${home} / ${away}`, 34),
        accentHex: '#30D158',
        title,
        subtitle,
        description,
        points,
        question: 'Jaki wynik obstawiasz w tym spotkaniu? Pisz w komentarzu!',
        imageUrl: m.homeLogoUrl || m.awayLogoUrl || '',
        articleUrl: '',
        sourceName: 'Redakcja Statystyczna VeloGoal',
      };
    });
  }, [matches]);

  // Curated Daily Pack: ONLY top 4-5 highest-impact items (2 news + 1 transfer + 1-2 matches)
  const dailyPack = useMemo<DailyPostItem[]>(() => {
    const topNews = newsItems.slice(0, 2);
    const topTransfer = transferItems.slice(0, 1);
    const topMatches = matchItems.slice(0, 2);
    const combined = [...topNews, ...topTransfer, ...topMatches];

    if (combined.length < 4) {
      const seen = new Set(combined.map((x) => x.id));
      for (const fallback of [...newsItems.slice(2), ...transferItems.slice(1)]) {
        if (!seen.has(fallback.id)) {
          combined.push(fallback);
          seen.add(fallback.id);
        }
        if (combined.length >= 4) break;
      }
    }
    return combined.slice(0, 5);
  }, [newsItems, transferItems, matchItems]);

  const dailyRoundupPool = useMemo<DailyPostItem[]>(
    () => [...newsItems, ...transferItems],
    [newsItems, transferItems]
  );

  const allManualItems = useMemo<DailyPostItem[]>(
    () => [...newsItems, ...transferItems, ...matchItems],
    [newsItems, transferItems, matchItems]
  );

  const selectedManualItem = useMemo(
    () => allManualItems.find((item) => item.id === manualItemId) ?? null,
    [allManualItems, manualItemId]
  );

  // Escape key closes modal
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const handleSessionExpired = useCallback(() => {
    setIsUnlocked(false);
    broadcastAdminAuthChange(false);
  }, []);

  const handlePasswordSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (isSubmittingAuth) return;
      const entered = passwordInput.trim();
      if (!entered) {
        setAuthError('Nieprawidłowe hasło.');
        return;
      }

      setIsSubmittingAuth(true);
      setAuthError(null);
      try {
        const res = await fetch('/api/admin-auth', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ password: entered }),
        });

        let data: { ok?: boolean; error?: string } = {};
        try {
          data = (await res.json()) as { ok?: boolean; error?: string };
        } catch {
          data = {};
        }

        if (res.ok && data.ok) {
          setIsUnlocked(true);
          setAuthError(null);
          setPasswordInput('');
          broadcastAdminAuthChange(true);
        } else if (res.status === 429) {
          setAuthError(
            data.error ||
              'Zbyt wiele nieudanych prób logowania. Spróbuj ponownie za kilkanaście minut.'
          );
        } else if (res.status === 503) {
          setAuthError('Logowanie administratora nie jest skonfigurowane na serwerze.');
        } else {
          setAuthError(data.error || 'Nieprawidłowe hasło.');
        }
      } catch {
        setAuthError('Błąd połączenia z serwerem autoryzacji.');
      } finally {
        setIsSubmittingAuth(false);
      }
    },
    [isSubmittingAuth, passwordInput]
  );

  const handleLogout = useCallback(async () => {
    try {
      await fetch('/api/admin-auth', {
        method: 'DELETE',
        credentials: 'include',
      });
    } catch {
      // Proceed with local UI logout even on transient network error
    }
    purgeLegacyLocalAdminStorage();
    setIsUnlocked(false);
    setPasswordInput('');
    setAuthError(null);
    setRoundupStatus({ state: 'idle' });
    broadcastAdminAuthChange(false);
    onNotify?.('Wylogowano z Admin Studio', 'sapphire');
  }, [onNotify]);

  const handleSelectAdminTab = useCallback((nextTab: AdminDashboardTab) => {
    setActiveAdminTab(nextTab);
    tabRefs.current[nextTab]?.scrollIntoView({
      block: 'nearest',
      inline: 'nearest',
    });
  }, []);

  const handleTabListKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      const idx = ADMIN_DASHBOARD_TABS.findIndex((t) => t.id === activeAdminTab);
      if (idx === -1) return;
      let nextIdx = idx;
      if (e.key === 'ArrowRight') {
        nextIdx = (idx + 1) % ADMIN_DASHBOARD_TABS.length;
      } else if (e.key === 'ArrowLeft') {
        nextIdx = (idx - 1 + ADMIN_DASHBOARD_TABS.length) % ADMIN_DASHBOARD_TABS.length;
      } else if (e.key === 'Home') {
        nextIdx = 0;
      } else if (e.key === 'End') {
        nextIdx = ADMIN_DASHBOARD_TABS.length - 1;
      } else {
        return;
      }
      e.preventDefault();
      const targetTab = ADMIN_DASHBOARD_TABS[nextIdx].id;
      handleSelectAdminTab(targetTab);
      tabRefs.current[targetTab]?.focus();
    },
    [activeAdminTab, handleSelectAdminTab]
  );

  const handlePublishDailyRoundup = useCallback(
    async (customSlots: Daily4SlotDraft[], customCaption: string) => {
      // STRICT GUARD: NEVER call Instagram publish endpoint in TikTok mode
      if (exportMode !== 'instagram') return;
      const lockKey = 'daily-roundup';
      if (roundupStatus.state === 'publishing' || publishedIds.has(lockKey)) return;
      if (!handleTryAcquirePublishLock(lockKey)) return;

      setRoundupStatus({
        state: 'publishing',
        message: 'Generowanie 4 slajdów (7 newsów) po polsku i wysyłanie karuzeli do Meta...',
      });

      try {
        const hasSevenStories = customSlots.length === 7;
        const payload = hasSevenStories
          ? {
              stories: customSlots.map((s) => ({
                title: s.title,
                description: s.description,
                club: s.clubName,
                img: s.imageUrl,
                articleUrl: s.articleUrl,
                accent: s.accentHex,
              })),
              caption: customCaption.trim() || undefined,
            }
          : {};

        const res = await fetch('/api/cron/publish-ig?force=1', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        });

        const rawText = await res.text();
        let data: {
          ok?: boolean;
          igMediaId?: string;
          date?: string;
          titles?: string[];
          error?: string;
          metaError?: unknown;
        } = {};
        try {
          data = JSON.parse(rawText) as typeof data;
        } catch {
          data = {
            ok: false,
            error: rawText.trim().slice(0, 260) || `HTTP ${res.status}`,
          };
        }

        if (res.status === 401) {
          handleSessionExpired();
        }

        if (!res.ok || !data.ok) {
          const metaDetail =
            data.metaError && typeof data.metaError === 'object'
              ? (() => {
                  const errObj = (data.metaError as { error?: { message?: string; code?: number } })
                    .error;
                  if (errObj?.message) {
                    return ` (Meta${errObj.code ? ` #${errObj.code}` : ''}: ${errObj.message})`;
                  }
                  return '';
                })()
              : '';
          const errMsg = `${data.error || `Błąd HTTP ${res.status}`}${metaDetail}`;
          setRoundupStatus({ state: 'error', message: errMsg });
          onNotify?.(errMsg, 'gold');
          return;
        }

        const successMsg = data.igMediaId
          ? `Opublikowano 4-slajdowe Podsumowanie Dnia (7 newsów)! (ID: ${data.igMediaId})`
          : 'Opublikowano 4-slajdowe Podsumowanie Dnia (7 newsów)!';
        setRoundupStatus({
          state: 'success',
          message: successMsg,
          titles: Array.isArray(data.titles) ? data.titles : undefined,
        });
        handleMarkPublished(lockKey);
        onNotify?.('Opublikowano Podsumowanie Dnia na Instagramie (4 slajdy / 7 newsów)!', 'sapphire');
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Błąd połączenia z /api/cron/publish-ig.';
        setRoundupStatus({ state: 'error', message: msg });
        onNotify?.(msg, 'gold');
      } finally {
        handleReleasePublishLock(lockKey);
      }
    },
    [
      exportMode,
      handleMarkPublished,
      handleReleasePublishLock,
      handleSessionExpired,
      handleTryAcquirePublishLock,
      onNotify,
      publishedIds,
      roundupStatus.state,
    ]
  );

  if (!isOpen) return null;

  return (
    <div
      data-testid="admin-studio-modal"
      role="dialog"
      aria-modal="true"
      aria-label="VeloGoal Admin Studio"
      className="fixed inset-0 z-[70] flex items-end md:items-center justify-center p-0 md:p-5 bg-black/75 backdrop-blur-md ios-backdrop-enter"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {!isUnlocked ? (
        /* STRICT SERVER-VERIFIED PASSWORD GATE — ZERO HINTS / ZERO CLIENT SECRETS */
        <div
          data-testid="admin-password-gate"
          className="ios-sheet-enter w-full max-w-sm m-auto mx-4 rounded-[26px] bg-[#12131A]/98 border border-white/[0.12] shadow-[0_32px_96px_rgba(0,0,0,0.65)] p-6 space-y-5 text-white"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-2xl bg-[#0A84FF]/20 border border-[#0A84FF]/40 text-[#5AC8FA] flex items-center justify-center">
                <Lock className="w-4 h-4" />
              </span>
              <div>
                <h2 className="font-display font-bold text-base">Admin Studio</h2>
                <p className="text-[11px] text-slate-400">Dostęp autoryzowany · HttpOnly</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Zamknij"
              className="w-10 h-10 rounded-full bg-white/[0.08] hover:bg-white/[0.14] flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handlePasswordSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="admin-password-input"
                className="text-xs font-semibold text-slate-300 block"
              >
                Hasło dostępu
              </label>
              <input
                id="admin-password-input"
                data-testid="admin-password-input"
                type="password"
                autoComplete="current-password"
                autoFocus
                disabled={isSubmittingAuth}
                value={passwordInput}
                onChange={(e) => {
                  setPasswordInput(e.target.value);
                  setAuthError(null);
                }}
                placeholder="Wpisz hasło"
                className="w-full min-h-[46px] px-4 py-3 rounded-2xl bg-white/[0.06] border border-white/[0.12] focus:border-[#0A84FF] disabled:opacity-60 outline-none text-sm text-white placeholder:text-slate-500"
              />
              {authError && (
                <p role="alert" className="text-xs font-semibold text-[#FF6482]">
                  {authError}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmittingAuth}
              data-testid="admin-password-submit"
              className="w-full min-h-[46px] py-3 rounded-2xl bg-[#0A84FF] hover:bg-[#2997FF] disabled:opacity-65 font-semibold text-sm text-white transition-colors cursor-pointer flex items-center justify-center gap-2"
            >
              {isSubmittingAuth ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Weryfikacja…</span>
                </>
              ) : (
                <>
                  <Unlock className="w-4 h-4" />
                  <span>Zaloguj do Panelu</span>
                </>
              )}
            </button>
          </form>
        </div>
      ) : (
        /* MOBILE-FIRST FULL-SCREEN SHEET / DESKTOP MULTI-TAB ADMIN DASHBOARD */
        <div
          data-testid="admin-studio-panel"
          className="ios-sheet-enter w-full h-[100dvh] md:h-auto md:max-h-[92dvh] md:max-w-5xl flex flex-col rounded-none md:rounded-[28px] bg-[#10121A] md:bg-[#10121A]/98 md:border md:border-white/[0.12] shadow-[0_36px_100px_rgba(0,0,0,0.7)] text-white overflow-hidden"
        >
          {/* Sticky Top Header + Multi-Tab Navigation Bar */}
          <div className="sticky top-0 z-20 bg-[#10121A]/95 backdrop-blur-md border-b border-white/[0.08] shrink-0">
            <div className="px-4 sm:px-6 pt-3.5 pb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-2xl bg-[#0A84FF]/20 border border-[#0A84FF]/40 text-[#5AC8FA] flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <h2 className="font-display font-bold text-sm sm:text-base leading-tight truncate">
                    VeloGoal Admin Studio
                  </h2>
                  <p className="text-[11px] text-slate-400 truncate">
                    Daily 9:16 · Instagram 4:5 · Status &amp; System
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Wyloguj</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Zamknij"
                  className="min-h-[38px] min-w-[38px] px-2.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.16] flex items-center justify-center gap-1 text-xs font-semibold text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                  <span className="hidden sm:inline">Zamknij</span>
                </button>
              </div>
            </div>

            {/* Clean, Well-Spaced Single-Row Top Tabs */}
            <div className="px-4 sm:px-6 pb-3">
              <div
                role="tablist"
                aria-label="Sekcje panelu administratora"
                onKeyDown={handleTabListKeyDown}
                className="flex items-center gap-1.5 overflow-x-auto no-scrollbar p-1 rounded-2xl bg-white/[0.045] border border-white/[0.08]"
              >
                {ADMIN_DASHBOARD_TABS.map((tab) => {
                  const selected = activeAdminTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      ref={(el) => {
                        tabRefs.current[tab.id] = el;
                      }}
                      id={`admin-tab-${tab.id}`}
                      type="button"
                      role="tab"
                      tabIndex={selected ? 0 : -1}
                      aria-selected={selected}
                      data-testid={`admin-tab-${tab.id}`}
                      onClick={() => handleSelectAdminTab(tab.id)}
                      className={`relative flex-none sm:flex-1 min-h-[40px] px-3.5 sm:px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                        selected
                          ? 'bg-[#0A84FF]/22 text-white border border-[#0A84FF]/45 after:content-[""] after:absolute after:inset-x-4 after:bottom-0.5 after:border-b-2 after:border-[#64D2FF]'
                          : 'text-slate-400 hover:text-white hover:bg-white/[0.05] border border-transparent'
                      }`}
                    >
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Smooth Scrollable Body with Safe-Area Bottom Padding */}
          <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5 pb-10 space-y-5">
            {/* TAB 1: VeloGoal Daily 9:16 (Ready Container for Prompt 6) */}
            {activeAdminTab === 'daily-9x16' && (
              <Daily9x16TabContainer
                dailyPack={dailyPack}
                newsCount={newsItems.length}
                transfersCount={transferItems.length}
                matchesCount={matchItems.length}
                onSwitchToInstagram={() => handleSelectAdminTab('instagram-4x5')}
              />
            )}

            {/* TAB 2: Instagram 4:5 (Existing 4-Slide Daily Roundup & Single-Article Publisher — Untouched Functionality) */}
            {activeAdminTab === 'instagram-4x5' && (
              <div
                role="tabpanel"
                id="admin-tabpanel-instagram-4x5"
                aria-labelledby="admin-tab-instagram-4x5"
                data-testid="admin-panel-instagram-4x5"
                className="space-y-5"
              >
                {/* Shared Platform Switcher (Instagram vs TikTok Photo Mode) */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="text-xs font-semibold text-slate-400">
                    Platforma eksportu (Podsumowanie 4 slajdy + Paczka na dziś):
                  </div>
                  <div className="grid grid-cols-2 sm:inline-flex p-1 rounded-xl bg-white/[0.06] border border-white/[0.09] gap-1">
                    <button
                      type="button"
                      data-testid="daily-mode-instagram"
                      onClick={() => setExportMode('instagram')}
                      className={`min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        exportMode === 'instagram'
                          ? 'bg-[#0A84FF] text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <Instagram className="w-3.5 h-3.5" />
                      <span>Instagram ({INSTAGRAM_HANDLE})</span>
                    </button>
                    <button
                      type="button"
                      data-testid="daily-mode-tiktok"
                      onClick={() => setExportMode('tiktok')}
                      className={`min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        exportMode === 'tiktok'
                          ? 'bg-[#0A84FF] text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <Film className="w-3.5 h-3.5" />
                      <span>TikTok ({TIKTOK_NAME})</span>
                    </button>
                  </div>
                </div>

                {/* Flagship 4-Slide / 7-News Daily Roundup Preview, Editor & Publisher */}
                <Daily4RoundupSection
                  pool={dailyRoundupPool}
                  mode={exportMode}
                  isPublishing={publishingId === 'daily-roundup'}
                  isPublished={publishedIds.has('daily-roundup')}
                  status={roundupStatus}
                  onPublish={handlePublishDailyRoundup}
                  onNotify={onNotify}
                />

                {/* Daily Pack Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm sm:text-base font-bold text-white">
                      Paczka na dziś (Gotowe posty · {dailyPack.length})
                    </h3>
                    <p className="text-xs text-slate-400">
                      2 Top News · 1 Top Transfer · 1–2 Top Mecze
                    </p>
                  </div>
                </div>

                {/* Curated 4-5 Ready-to-Post Carousel Cards */}
                {dailyPack.length > 0 ? (
                  <div className="space-y-4">
                    {dailyPack.map((item) => (
                      <DailyPostCard
                        key={item.id}
                        item={item}
                        mode={exportMode}
                        isPublishing={publishingId === item.id}
                        isPublished={publishedIds.has(item.id)}
                        onTryAcquirePublishLock={handleTryAcquirePublishLock}
                        onReleasePublishLock={handleReleasePublishLock}
                        onMarkPublished={handleMarkPublished}
                        onNotify={onNotify}
                        onUnauthorized={handleSessionExpired}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="rounded-2xl bg-white/[0.03] border border-white/[0.08] p-6 text-center text-xs text-slate-400">
                    {lang === 'pl'
                      ? 'Trwa ładowanie aktualnych newsów, transferów i meczów...'
                      : 'Loading live news, transfers, and matches...'}
                  </div>
                )}

                {/* Collapsible Full News & Transfers List -> 1-Click Open SocialPackModal */}
                {allManualItems.length > 0 && (
                  <div className="rounded-2xl bg-white/[0.025] border border-white/[0.08] overflow-hidden">
                    <button
                      type="button"
                      data-testid="admin-toggle-full-list"
                      onClick={() => setShowManualPicker((prev) => !prev)}
                      className="w-full min-h-[46px] px-4 py-3 flex items-center justify-between text-xs font-semibold text-slate-300 hover:text-white transition-colors cursor-pointer"
                    >
                      <span>
                        Pełna lista newsów i transferów — otwórz Paczkę IG / TT ({allManualItems.length} dostępnych)
                      </span>
                      {showManualPicker ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>

                    {showManualPicker && (
                      <div className="px-4 pb-4 space-y-4 border-t border-white/[0.07] pt-3.5">
                        {onOpenSocialPack && (
                          <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
                            {[...newsItems, ...transferItems].map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                data-testid="admin-full-list-item"
                                onClick={() =>
                                  onOpenSocialPack({
                                    id: opt.id,
                                    title: opt.title,
                                    description: opt.description,
                                    summary: opt.subtitle,
                                    image: opt.imageUrl,
                                    url: opt.articleUrl,
                                    club: opt.clubName,
                                    accentHex: opt.accentHex,
                                    source: opt.sourceName,
                                    category: opt.category,
                                    badge: opt.badge,
                                    question: opt.question,
                                  })
                                }
                                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.07] hover:border-[#0A84FF]/45 flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer"
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                    <span
                                      className="w-1.5 h-1.5 rounded-full shrink-0"
                                      style={{ backgroundColor: opt.accentHex }}
                                    />
                                    <span className="truncate">{opt.badge}</span>
                                    <span>·</span>
                                    <span className="truncate text-slate-500">{opt.clubName}</span>
                                  </div>
                                  <p className="text-xs font-semibold text-white truncate mt-0.5">
                                    {opt.title}
                                  </p>
                                </div>
                                <span className="px-2.5 py-1 rounded-lg bg-[#0A84FF]/20 border border-[#0A84FF]/40 text-[10px] font-bold text-[#64D2FF] whitespace-nowrap shrink-0">
                                  Paczka IG / TT
                                </span>
                              </button>
                            ))}
                          </div>
                        )}

                        <select
                          value={manualItemId}
                          onChange={(e) => setManualItemId(e.target.value)}
                          className="w-full min-h-[44px] px-3 py-2.5 rounded-xl bg-[#181B26] border border-white/[0.12] text-xs text-white outline-none focus:border-[#0A84FF]"
                        >
                          <option value="">— Lub otwórz kartę podglądu poniżej —</option>
                          {allManualItems.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              [{opt.badge}] {opt.title.slice(0, 80)}
                            </option>
                          ))}
                        </select>

                        {selectedManualItem && (
                          <DailyPostCard
                            item={selectedManualItem}
                            mode={exportMode}
                            isPublishing={publishingId === selectedManualItem.id}
                            isPublished={publishedIds.has(selectedManualItem.id)}
                            onTryAcquirePublishLock={handleTryAcquirePublishLock}
                            onReleasePublishLock={handleReleasePublishLock}
                            onMarkPublished={handleMarkPublished}
                            onNotify={onNotify}
                            onUnauthorized={handleSessionExpired}
                          />
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: Status & System */}
            {activeAdminTab === 'system' && (
              <AdminSystemStatusTab
                articlesCount={articles.length}
                transfersCount={transfers.length}
                matchesCount={matches.length}
                fetchedAt={fetchedAt}
                onLogout={handleLogout}
                onRefreshFeeds={onRefreshFeeds}
                onSessionExpired={handleSessionExpired}
                onNotify={onNotify}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
