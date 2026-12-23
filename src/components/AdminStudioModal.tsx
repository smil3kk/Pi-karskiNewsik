import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Film,
  Instagram,
  KeyRound,
  Loader2,
  Lock,
  Send,
  Settings,
  Sparkles,
  Unlock,
  X,
} from 'lucide-react';
import type {
  Language,
  MatchPick,
  NewsArticle,
  TransferRumor,
} from '../types/portal';
import { CLUBS_BY_ID } from '../data/catalog';
import { resolveClubAccentHex } from '../utils/clubColors';
import {
  getArticleDisplaySummary,
  getArticleDisplayTitle,
  getTransferDisplaySummary,
  getTransferDisplayTitle,
} from '../../services/translator';
import {
  VELOGOAL_IG_HANDLE,
  VELOGOAL_TIKTOK_HANDLE,
} from './SocialLinksBar';

const ADMIN_PIN_STORAGE_KEY = 'velogoal_admin_pin_v1';
const DEFAULT_ADMIN_PIN = '2026';

type AdminTab = 'daily' | 'settings';
type ExportMode = 'instagram' | 'tiktok';
type DailyCategory = 'news' | 'transfer' | 'match';

interface AdminStudioModalProps {
  isOpen: boolean;
  lang: Language;
  articles: NewsArticle[];
  transfers: TransferRumor[];
  matches?: MatchPick[];
  onClose: () => void;
  onNotify?: (message: string, accent?: 'sapphire' | 'gold') => void;
}

interface DailyPostItem {
  id: string;
  category: DailyCategory;
  badge: string;
  clubName: string;
  accentHex: string;
  title: string;
  subtitle: string;
  imageUrl?: string;
  sourceName: string;
  caption: string;
}

interface PublishStatus {
  state: 'idle' | 'publishing' | 'success' | 'error';
  message?: string;
  igMediaId?: string;
}

function readStoredPin(): string {
  try {
    return window.localStorage.getItem(ADMIN_PIN_STORAGE_KEY) || DEFAULT_ADMIN_PIN;
  } catch {
    return DEFAULT_ADMIN_PIN;
  }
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

function buildReadyCaption(item: {
  category: DailyCategory;
  title: string;
  subtitle: string;
  clubName: string;
  sourceName: string;
}): string {
  const emoji =
    item.category === 'transfer'
      ? '💣'
      : item.category === 'match'
        ? '📊'
        : '🚨';

  const question =
    item.category === 'transfer'
      ? '👇 Dobra decyzja czy ryzykowny ruch? Daj znać w komentarzu!'
      : item.category === 'match'
        ? '👇 Jaki wynik obstawiasz w tym meczu? Pisz w komentarzu!'
        : '👇 Co o tym sądzisz? Napisz w komentarzu!';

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

  lines.push('', question);
  lines.push('', `👉 Więcej na velogoal.vercel.app | TikTok: ${VELOGOAL_TIKTOK_HANDLE}`);

  if (item.category === 'match') {
    lines.push('18+ | Analiza ma charakter wyłącznie statystyczny');
  }

  lines.push('', hashtags);
  return lines.join('\n');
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

function loadImageSafe(url?: string): Promise<HTMLImageElement | null> {
  if (!url || !/^https?:\/\//i.test(url)) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = window.setTimeout(() => resolve(null), 2200);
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

async function renderEditorialCardCanvas(
  canvas: HTMLCanvasElement,
  item: DailyPostItem,
  mode: ExportMode
): Promise<void> {
  const isTikTok = mode === 'tiktok';
  const W = 1080;
  const H = isTikTok ? 1920 : 1350;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const handle = isTikTok ? VELOGOAL_TIKTOK_HANDLE : VELOGOAL_IG_HANDLE;
  const accent =
    item.category === 'transfer'
      ? '#FFB340'
      : item.category === 'match'
        ? '#30D158'
        : item.accentHex || '#0A84FF';

  // Dark stadium gradient base
  const bgGrad = ctx.createLinearGradient(0, 0, W * 0.4, H);
  bgGrad.addColorStop(0, '#0A1020');
  bgGrad.addColorStop(0.5, '#070A13');
  bgGrad.addColorStop(1, '#040509');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Accent radial glow
  const glow = ctx.createRadialGradient(W * 0.22, H * 0.16, 40, W * 0.45, H * 0.3, 860);
  glow.addColorStop(0, `${accent}55`);
  glow.addColorStop(0.55, `${accent}14`);
  glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Optional background photo with dark vignette (graceful fallback on CORS/error)
  const loadedImg = await loadImageSafe(item.imageUrl);
  if (loadedImg && loadedImg.naturalWidth > 0) {
    try {
      ctx.save();
      ctx.globalAlpha = 0.42;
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
        offsetY = -(drawH - H) / 2;
      }
      ctx.drawImage(loadedImg, offsetX, offsetY, drawW, drawH);
      ctx.restore();
    } catch {
      // Keep clean dark stadium gradient if canvas draw fails
    }
  }

  // Dark editorial vignette overlay
  const vignette = ctx.createLinearGradient(0, 0, 0, H);
  vignette.addColorStop(0, 'rgba(5,7,13,0.72)');
  vignette.addColorStop(0.35, 'rgba(5,7,13,0.42)');
  vignette.addColorStop(0.68, 'rgba(5,7,13,0.88)');
  vignette.addColorStop(1, 'rgba(4,6,11,0.98)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, W, H);

  // Outer machined border
  drawRoundedRect(ctx, 32, 32, W - 64, H - 64, 36);
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Top Header Brand
  const topY = isTikTok ? 120 : 84;
  ctx.fillStyle = accent;
  drawRoundedRect(ctx, 80, topY, 14, 50, 7);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 40px "Plus Jakarta Sans", -apple-system, sans-serif';
  ctx.fillText('VELOGOAL', 114, topY + 34);

  ctx.fillStyle = 'rgba(255,255,255,0.56)';
  ctx.font = '600 18px "Plus Jakarta Sans", -apple-system, sans-serif';
  ctx.fillText('FOOTBALL INTELLIGENCE DESK', 114, topY + 60);

  // Top-right badge pill
  const badgeLabel = item.badge.toUpperCase();
  ctx.font = '800 22px "Plus Jakarta Sans", -apple-system, sans-serif';
  const badgeW = Math.min(400, ctx.measureText(badgeLabel).width + 52);
  drawRoundedRect(ctx, W - 80 - badgeW, topY + 2, badgeW, 50, 25);
  ctx.fillStyle = `${accent}30`;
  ctx.fill();
  ctx.strokeStyle = `${accent}90`;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(badgeLabel, W - 80 - badgeW + 26, topY + 35);

  // Editorial content area positioned cleanly in lower-mid section
  const contentBottom = H - (item.category === 'match' ? 235 : 195);

  // Subtitle lines
  ctx.font = '500 32px "Plus Jakarta Sans", -apple-system, sans-serif';
  const subLines = wrapCanvasText(ctx, item.subtitle, W - 160, 4);
  const subBlockH = subLines.length * 46;

  // Headline lines
  const titleFontSize = item.title.length > 88 ? 54 : item.title.length > 60 ? 62 : 70;
  ctx.font = `800 ${titleFontSize}px "Plus Jakarta Sans", -apple-system, sans-serif`;
  const titleLines = wrapCanvasText(ctx, item.title, W - 160, 5);
  const titleLineH = Math.round(titleFontSize * 1.16);
  const titleBlockH = titleLines.length * titleLineH;

  let cursorY = contentBottom - subBlockH - 56 - titleBlockH - 76;

  // Club pill
  const clubText = item.clubName.toUpperCase();
  ctx.font = '700 24px "Plus Jakarta Sans", -apple-system, sans-serif';
  const clubW = Math.min(W - 160, ctx.measureText(clubText).width + 48);
  drawRoundedRect(ctx, 80, cursorY, clubW, 48, 24);
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.20)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = accent;
  ctx.fillText(clubText, 104, cursorY + 32);

  cursorY += 96;

  // Headline
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 ${titleFontSize}px "Plus Jakarta Sans", -apple-system, sans-serif`;
  for (const line of titleLines) {
    ctx.fillText(line, 80, cursorY);
    cursorY += titleLineH;
  }

  // Accent bar
  drawRoundedRect(ctx, 80, cursorY + 8, 140, 8, 4);
  ctx.fillStyle = accent;
  ctx.fill();
  cursorY += 56;

  // Subtitle
  ctx.fillStyle = '#CBD5E1';
  ctx.font = '500 32px "Plus Jakarta Sans", -apple-system, sans-serif';
  for (const line of subLines) {
    ctx.fillText(line, 80, cursorY);
    cursorY += 46;
  }

  // 18+ Disclaimer for match/value pick cards
  if (item.category === 'match') {
    ctx.fillStyle = 'rgba(255,255,255,0.52)';
    ctx.font = '600 19px "Plus Jakarta Sans", -apple-system, sans-serif';
    ctx.fillText(
      '18+ | Analiza ma charakter wyłącznie statystyczny',
      80,
      H - 182
    );
  }

  // Bottom Watermark Bar
  drawRoundedRect(ctx, 80, H - 156, W - 160, 84, 24);
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.13)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 24px "Plus Jakarta Sans", -apple-system, sans-serif';
  ctx.fillText('velogoal.vercel.app', 112, H - 106);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 28px "Plus Jakarta Sans", -apple-system, sans-serif';
  const handleW = ctx.measureText(handle).width;
  ctx.fillText(handle, W - 112 - handleW, H - 105);
}

function DailyPostCard({
  item,
  mode,
  adminPin,
  onNotify,
}: {
  item: DailyPostItem;
  mode: ExportMode;
  adminPin: string;
  onNotify?: (message: string, accent?: 'sapphire' | 'gold') => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [caption, setCaption] = useState(item.caption);
  const [copied, setCopied] = useState(false);
  const [publishStatus, setPublishStatus] = useState<PublishStatus>({ state: 'idle' });

  useEffect(() => {
    setCaption(item.caption);
    setPublishStatus({ state: 'idle' });
  }, [item.id, item.caption]);

  useEffect(() => {
    if (!canvasRef.current) return;
    void renderEditorialCardCanvas(canvasRef.current, item, mode);
  }, [item, mode]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(caption);
      setCopied(true);
      onNotify?.('Skopiowano gotowy opis', 'sapphire');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify?.('Nie udało się skopiować opisu', 'gold');
    }
  };

  const handleDownloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const slug =
        item.clubName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || 'velogoal';
      const link = document.createElement('a');
      link.download = `velogoal-${mode === 'tiktok' ? 'tiktok' : 'ig'}-${item.category}-${slug}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
      onNotify?.(
        `Pobrano grafikę PNG (${mode === 'tiktok' ? VELOGOAL_TIKTOK_HANDLE : VELOGOAL_IG_HANDLE})`,
        'sapphire'
      );
    } catch {
      // Fallback: open server OG image directly if tainted canvas occurs
      const params = new URLSearchParams({
        title: item.title,
        subtitle: item.subtitle,
        badge: item.badge,
        club: item.clubName,
        type: item.category,
        handle: mode === 'tiktok' ? VELOGOAL_TIKTOK_HANDLE : VELOGOAL_IG_HANDLE,
      });
      if (item.imageUrl) params.set('img', item.imageUrl);
      window.open(`/api/og?${params.toString()}`, '_blank', 'noopener,noreferrer');
    }
  };

  const handlePublishInstagram = async () => {
    setPublishStatus({ state: 'publishing' });
    try {
      const res = await fetch('/api/publish-ig', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-pin': adminPin,
        },
        body: JSON.stringify({
          title: item.title,
          subtitle: item.subtitle,
          badge: item.badge,
          club: item.clubName,
          img: item.imageUrl || '',
          type: item.category,
          handle: VELOGOAL_IG_HANDLE,
          caption,
        }),
      });
      const rawText = await res.text();
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      let data: {
        ok?: boolean;
        igMediaId?: string;
        imageUrl?: string;
        error?: string;
        metaError?: unknown;
      } = {};

      if (rawText) {
        if (contentType.includes('application/json')) {
          try {
            data = JSON.parse(rawText) as typeof data;
          } catch {
            data = { error: rawText.slice(0, 220) };
          }
        } else {
          try {
            data = JSON.parse(rawText) as typeof data;
          } catch {
            data = { error: rawText.replace(/\s+/g, ' ').trim().slice(0, 220) };
          }
        }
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

      setPublishStatus({
        state: 'success',
        igMediaId: data.igMediaId,
        message: `Opublikowano! ID: ${data.igMediaId || 'OK'}`,
      });
      onNotify?.(`Opublikowano na ${VELOGOAL_IG_HANDLE}!`, 'gold');
    } catch (err) {
      setPublishStatus({
        state: 'error',
        message: err instanceof Error ? err.message : 'Błąd połączenia z /api/publish-ig',
      });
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
      className="rounded-2xl bg-white/[0.035] border border-white/[0.09] p-4 grid grid-cols-1 md:grid-cols-12 gap-4 items-start"
    >
      {/* Ready-to-post Canvas Preview */}
      <div className="md:col-span-4 flex flex-col items-center gap-2">
        <div
          className={`w-full max-w-[220px] rounded-xl overflow-hidden border border-white/[0.12] bg-black ${
            mode === 'tiktok' ? 'aspect-[9/16]' : 'aspect-[4/5]'
          }`}
        >
          <canvas ref={canvasRef} className="w-full h-full object-contain block" />
        </div>
        <span className="text-[10.5px] font-mono-num text-slate-400">
          {mode === 'tiktok'
            ? `1080×1920 · ${VELOGOAL_TIKTOK_HANDLE}`
            : `1080×1350 · ${VELOGOAL_IG_HANDLE}`}
        </span>
      </div>

      {/* Caption & 1-Click Actions */}
      <div className="md:col-span-8 flex flex-col gap-3 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span
              className={`px-2.5 py-0.5 rounded-full border text-[10.5px] font-bold uppercase tracking-wider ${badgeTone}`}
            >
              {item.badge}
            </span>
            <span className="text-xs font-semibold text-slate-300 truncate">
              {item.clubName}
            </span>
          </div>
          <span className="text-[11px] text-slate-400">{item.sourceName}</span>
        </div>

        <h3 className="text-sm font-bold text-white leading-snug">{item.title}</h3>

        <textarea
          rows={5}
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          aria-label="Gotowy opis posta"
          className="w-full px-3 py-2 rounded-xl bg-black/35 border border-white/[0.10] focus:border-[#0A84FF] outline-none text-xs text-slate-100 leading-relaxed resize-y"
        />

        {/* 1-Click Action Row */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-xs font-semibold text-white transition-colors cursor-pointer"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-[#30D158]" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>{copied ? 'Skopiowano!' : 'Kopiuj opis'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadPng}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-xs font-semibold text-white transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Pobierz grafikę (PNG)</span>
          </button>

          <button
            type="button"
            data-testid="publish-ig-now-btn"
            disabled={publishStatus.state === 'publishing'}
            onClick={() => void handlePublishInstagram()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0A84FF] hover:bg-[#2997FF] disabled:opacity-55 text-xs font-bold text-white transition-colors cursor-pointer ml-auto"
          >
            {publishStatus.state === 'publishing' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
            <span>
              {publishStatus.state === 'publishing'
                ? 'Publikowanie...'
                : `Wyślij teraz na IG (${VELOGOAL_IG_HANDLE})`}
            </span>
          </button>
        </div>

        {/* Publish Result Feedback */}
        {publishStatus.state === 'success' && (
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#30D158]/15 border border-[#30D158]/40 text-xs font-semibold text-[#30D158]">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{publishStatus.message}</span>
          </div>
        )}
        {publishStatus.state === 'error' && (
          <div className="flex items-start gap-2 px-3 py-2 rounded-xl bg-[#FF453A]/15 border border-[#FF453A]/40 text-xs font-medium text-[#FF6961] break-words">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{publishStatus.message}</span>
          </div>
        )}
      </div>
    </article>
  );
}

export function AdminStudioModal({
  isOpen,
  lang,
  articles,
  transfers,
  matches = [],
  onClose,
  onNotify,
}: AdminStudioModalProps) {
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [activePin, setActivePin] = useState(() => readStoredPin());
  const [pinError, setPinError] = useState(false);
  const [activeTab, setActiveTab] = useState<AdminTab>('daily');
  const [exportMode, setExportMode] = useState<ExportMode>('instagram');
  const [showManualPicker, setShowManualPicker] = useState(false);
  const [manualItemId, setManualItemId] = useState('');
  const [newPin, setNewPin] = useState(() => readStoredPin());

  const newsItems = useMemo<DailyPostItem[]>(() => {
    const ranked = [...articles].sort((a, b) => {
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

    return ranked.slice(0, 20).map((a) => {
      const club = a.clubIds[0] ? CLUBS_BY_ID[a.clubIds[0]] : undefined;
      const title = getArticleDisplayTitle(a, 'pl');
      const subtitle = getArticleDisplaySummary(a, 'pl');
      const clubName = club?.name || a.sourceName || 'Europa TOP';
      return {
        id: `news:${a.id}`,
        category: 'news',
        badge: a.isBreaking ? 'PILNE · TOP NEWS' : 'TOP NEWS',
        clubName,
        accentHex: resolveClubAccentHex(
          club?.id,
          `${clubName} ${title}`,
          club?.primaryColor
        ),
        title,
        subtitle,
        imageUrl: a.imageUrl,
        sourceName: a.sourceName,
        caption: buildReadyCaption({
          category: 'news',
          title,
          subtitle,
          clubName,
          sourceName: a.sourceName,
        }),
      };
    });
  }, [articles]);

  const transferItems = useMemo<DailyPostItem[]>(() => {
    const ranked = [...transfers].sort((a, b) => {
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

    return ranked.slice(0, 15).map((tr) => {
      const clubId = tr.toClubId || tr.fromClubId;
      const club = clubId ? CLUBS_BY_ID[clubId] : undefined;
      const title = getTransferDisplayTitle(tr, 'pl');
      const subtitle = getTransferDisplaySummary(tr, 'pl');
      const clubName = club?.name || tr.toClub || tr.fromClub || 'Transfery';
      return {
        id: `tr:${tr.id}`,
        category: 'transfer',
        badge: tr.status === 'confirmed' ? 'OFICJALNIE · TRANSFER' : 'TOP TRANSFER',
        clubName,
        accentHex: '#FFB340',
        title,
        subtitle,
        imageUrl: tr.imageUrl,
        sourceName: tr.sourceName,
        caption: buildReadyCaption({
          category: 'transfer',
          title,
          subtitle,
          clubName,
          sourceName: tr.sourceName,
        }),
      };
    });
  }, [transfers]);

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
      const title = `${home} vs ${away}`;
      const pickText = m.recommendedPick?.pl || m.recommendedPick?.en || '';
      const rationale = m.rationale?.pl || m.rationale?.en || '';
      const subtitle = [
        pickText ? `Typ statystyczny: ${pickText}` : null,
        m.kickoff?.pl ? `Start: ${m.kickoff.pl}` : null,
        rationale,
      ]
        .filter(Boolean)
        .join(' · ')
        .slice(0, 210);

      return {
        id: `match:${m.id}`,
        category: 'match',
        badge: m.isPickOfDay ? 'MECZ DNIA · VALUE PICK' : 'VALUE PICK',
        clubName: `${home} / ${away}`,
        accentHex: '#30D158',
        title,
        subtitle,
        imageUrl: m.homeLogoUrl || m.awayLogoUrl,
        sourceName: 'VeloGoal Stats Desk',
        caption: buildReadyCaption({
          category: 'match',
          title,
          subtitle,
          clubName: home,
          sourceName: 'VeloGoal Stats Desk',
        }),
      };
    });
  }, [matches]);

  // Curated Daily Pack: ONLY top 4-5 highest-impact items (2 news + 1 transfer + 1-2 matches)
  const dailyPack = useMemo<DailyPostItem[]>(() => {
    const topNews = newsItems.slice(0, 2);
    const topTransfer = transferItems.slice(0, 1);
    const topMatches = matchItems.slice(0, 2);
    const combined = [...topNews, ...topTransfer, ...topMatches];

    // If matches are empty on an off-day, top up to 4 items from remaining news/transfers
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

  const handlePinSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const expected = readStoredPin();
      const entered = pinInput.trim();
      if (entered === expected) {
        setActivePin(entered);
        setIsUnlocked(true);
        setPinError(false);
        setPinInput('');
      } else {
        setPinError(true);
      }
    },
    [pinInput]
  );

  if (!isOpen) return null;

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const cleaned = newPin.trim();
      if (cleaned.length >= 4) {
        window.localStorage.setItem(ADMIN_PIN_STORAGE_KEY, cleaned);
        setActivePin(cleaned);
        onNotify?.('Zapisano nowy PIN Admin Studio', 'sapphire');
      } else {
        onNotify?.('PIN musi mieć minimum 4 znaki', 'gold');
      }
    } catch {
      onNotify?.('Nie udało się zapisać ustawień', 'gold');
    }
  };

  return (
    <div
      data-testid="admin-studio-modal"
      role="dialog"
      aria-modal="true"
      aria-label="VeloGoal Admin Studio"
      className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-5 bg-black/70 backdrop-blur-md ios-backdrop-enter"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {!isUnlocked ? (
        /* PIN GATE */
        <div
          data-testid="admin-pin-gate"
          className="ios-sheet-enter w-full max-w-sm rounded-[26px] bg-[#12131A]/96 border border-white/[0.12] shadow-[0_32px_96px_rgba(0,0,0,0.65)] p-6 space-y-5 text-white"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-2xl bg-[#0A84FF]/20 border border-[#0A84FF]/40 text-[#5AC8FA] flex items-center justify-center">
                <Lock className="w-4 h-4" />
              </span>
              <div>
                <h2 className="font-display font-bold text-base">Admin Studio</h2>
                <p className="text-[11px] text-slate-400">
                  Paczka na dziś · IG {VELOGOAL_IG_HANDLE} · TikTok {VELOGOAL_TIKTOK_HANDLE}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Zamknij"
              className="w-8 h-8 rounded-full bg-white/[0.08] hover:bg-white/[0.14] flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handlePinSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="admin-pin-input"
                className="text-xs font-semibold text-slate-300 flex items-center gap-1.5"
              >
                <KeyRound className="w-3.5 h-3.5 text-[#FFB340]" />
                <span>Wpisz kod PIN (domyślny: 2026)</span>
              </label>
              <input
                id="admin-pin-input"
                data-testid="admin-pin-input"
                type="password"
                inputMode="numeric"
                autoFocus
                value={pinInput}
                onChange={(e) => {
                  setPinInput(e.target.value);
                  setPinError(false);
                }}
                placeholder="••••"
                className="w-full px-4 py-3 rounded-2xl bg-white/[0.06] border border-white/[0.12] focus:border-[#0A84FF] outline-none text-center font-mono-num text-xl tracking-[0.4em] text-white"
              />
              {pinError && (
                <p className="text-xs font-semibold text-[#FF6482]">
                  Nieprawidłowy kod PIN. Spróbuj ponownie.
                </p>
              )}
            </div>

            <button
              type="submit"
              data-testid="admin-pin-submit"
              className="w-full py-3 rounded-2xl bg-[#0A84FF] hover:bg-[#2997FF] font-semibold text-sm text-white transition-colors cursor-pointer flex items-center justify-center gap-2"
            >
              <Unlock className="w-4 h-4" />
              <span>Odblokuj Admin Studio</span>
            </button>
          </form>
        </div>
      ) : (
        /* UNLOCKED ADMIN STUDIO */
        <div
          data-testid="admin-studio-panel"
          className="ios-sheet-enter w-full max-w-5xl max-h-[90dvh] flex flex-col rounded-[28px] bg-[#10121A]/98 border border-white/[0.12] shadow-[0_36px_100px_rgba(0,0,0,0.7)] text-white overflow-hidden"
        >
          {/* Header */}
          <div className="px-5 sm:px-7 py-4 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-2xl bg-[#0A84FF]/20 border border-[#0A84FF]/40 text-[#5AC8FA] flex items-center justify-center">
                <Sparkles className="w-4 h-4" />
              </span>
              <div>
                <h2 className="font-display font-bold text-base sm:text-lg leading-tight">
                  VeloGoal Admin Studio
                </h2>
                <p className="text-[11px] text-slate-400">
                  Meta Graph API Auto-Publish · {VELOGOAL_IG_HANDLE} · {VELOGOAL_TIKTOK_HANDLE}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="inline-flex p-1 rounded-2xl bg-white/[0.06] border border-white/[0.08]">
                <button
                  type="button"
                  data-testid="admin-tab-daily"
                  onClick={() => setActiveTab('daily')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                    activeTab === 'daily'
                      ? 'bg-[#0A84FF] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Paczka na dziś ({dailyPack.length})</span>
                </button>
                <button
                  type="button"
                  data-testid="admin-tab-settings"
                  onClick={() => setActiveTab('settings')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                    activeTab === 'settings'
                      ? 'bg-[#0A84FF] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Settings className="w-3.5 h-3.5" />
                  <span>Ustawienia</span>
                </button>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Zamknij"
                className="w-9 h-9 rounded-full bg-white/[0.08] hover:bg-white/[0.15] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-5 sm:p-7 space-y-5">
            {activeTab === 'daily' && (
              <>
                {/* Daily Pack Header & IG / TikTok Preview Toggle */}
                <div className="flex flex-wrap items-center justify-between gap-3 pb-1">
                  <div>
                    <h3 className="text-sm sm:text-base font-bold text-white">
                      Paczka na dziś (Gotowe posty)
                    </h3>
                    <p className="text-xs text-slate-400">
                      Wyselekcjonowane {dailyPack.length} najmocniejszych tematów dnia (2 Top News · 1 Transfer · 1–2 Mecze / Value Picks)
                    </p>
                  </div>

                  <div className="inline-flex p-1 rounded-xl bg-white/[0.06] border border-white/[0.09]">
                    <button
                      type="button"
                      data-testid="daily-mode-instagram"
                      onClick={() => setExportMode('instagram')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        exportMode === 'instagram'
                          ? 'bg-[#0A84FF] text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <Instagram className="w-3.5 h-3.5" />
                      <span>IG 4:5 ({VELOGOAL_IG_HANDLE})</span>
                    </button>
                    <button
                      type="button"
                      data-testid="daily-mode-tiktok"
                      onClick={() => setExportMode('tiktok')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        exportMode === 'tiktok'
                          ? 'bg-[#0A84FF] text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <Film className="w-3.5 h-3.5" />
                      <span>TikTok 9:16 ({VELOGOAL_TIKTOK_HANDLE})</span>
                    </button>
                  </div>
                </div>

                {/* Curated 4-5 Ready-to-Post Cards */}
                {dailyPack.length > 0 ? (
                  <div className="space-y-4">
                    {dailyPack.map((item) => (
                      <DailyPostCard
                        key={item.id}
                        item={item}
                        mode={exportMode}
                        adminPin={activePin}
                        onNotify={onNotify}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="rounded-2xl bg-white/[0.03] border border-white/[0.08] p-6 text-center text-xs text-slate-400">
                    {lang === 'pl'
                      ? 'Trwa ładowanie aktualnych newsów, transferów i meczów z portalu...'
                      : 'Loading live news, transfers, and matches...'}
                  </div>
                )}

                {/* Collapsible Secondary Manual Picker */}
                {allManualItems.length > dailyPack.length && (
                  <div className="rounded-2xl bg-white/[0.025] border border-white/[0.08] overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setShowManualPicker((prev) => !prev)}
                      className="w-full px-4 py-3 flex items-center justify-between text-xs font-semibold text-slate-300 hover:text-white transition-colors cursor-pointer"
                    >
                      <span>
                        Chcesz wybrać inny temat ręcznie? ({allManualItems.length} dostępnych)
                      </span>
                      {showManualPicker ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>

                    {showManualPicker && (
                      <div className="px-4 pb-4 space-y-4 border-t border-white/[0.07] pt-3.5">
                        <select
                          value={manualItemId}
                          onChange={(e) => setManualItemId(e.target.value)}
                          className="w-full px-3 py-2.5 rounded-xl bg-[#181B26] border border-white/[0.12] text-xs text-white outline-none focus:border-[#0A84FF]"
                        >
                          <option value="">— Wybierz artykuł, transfer lub mecz —</option>
                          {allManualItems.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              [{opt.badge}] {opt.title.slice(0, 82)}
                            </option>
                          ))}
                        </select>

                        {selectedManualItem && (
                          <DailyPostCard
                            item={selectedManualItem}
                            mode={exportMode}
                            adminPin={activePin}
                            onNotify={onNotify}
                          />
                        )}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}

            {activeTab === 'settings' && (
              <form onSubmit={handleSaveSettings} className="max-w-xl space-y-5">
                <div className="rounded-2xl bg-white/[0.04] border border-white/[0.08] p-4 space-y-2 text-xs text-slate-300">
                  <div className="font-bold text-white">
                    Konfiguracja Meta Graph API &amp; Vercel Cron
                  </div>
                  <p className="text-slate-400 leading-relaxed">
                    Tokeny Instagrama nigdy nie są zapisywane w kodzie. Ustaw w Vercel Environment Variables:
                  </p>
                  <ul className="space-y-1 font-mono-num text-[11px] text-[#5AC8FA]">
                    <li>• IG_USER_ID</li>
                    <li>• IG_ACCESS_TOKEN</li>
                    <li>• APP_URL (np. https://velogoal.vercel.app)</li>
                    <li>• ADMIN_PIN (opcjonalnie, domyślnie 2026)</li>
                  </ul>
                  <p className="text-[11px] text-slate-400 pt-1">
                    Harmonogram auto-publikacji: codziennie o 16:00 CET (<code>/api/cron/publish-ig</code>).
                  </p>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-200 block">
                    Kod PIN Admin Studio (min. 4 znaki, domyślnie 2026)
                  </label>
                  <input
                    type="text"
                    value={newPin}
                    onChange={(e) => setNewPin(e.target.value)}
                    className="w-44 px-3.5 py-2.5 rounded-xl bg-white/[0.06] border border-white/[0.12] font-mono-num text-sm text-white outline-none focus:border-[#0A84FF]"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl bg-[#0A84FF] hover:bg-[#2997FF] text-xs font-bold text-white cursor-pointer"
                  >
                    Zapisz PIN
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsUnlocked(false)}
                    className="px-4 py-2.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Zablokuj sesję</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
