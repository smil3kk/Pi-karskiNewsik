import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Film,
  Instagram,
  KeyRound,
  Lock,
  Send,
  Settings,
  Sparkles,
  Unlock,
  X,
} from 'lucide-react';
import type { Language, NewsArticle, TransferRumor } from '../types/portal';
import { CLUBS_BY_ID } from '../data/catalog';
import { resolveClubAccentHex } from '../utils/clubColors';
import {
  getArticleDisplaySummary,
  getArticleDisplayTitle,
  getTransferDisplaySummary,
  getTransferDisplayTitle,
} from '../../services/translator';

const ADMIN_PIN_STORAGE_KEY = 'velogoal_admin_pin_v1';
const ADMIN_WEBHOOK_STORAGE_KEY = 'velogoal_admin_make_webhook_v1';
const DEFAULT_ADMIN_PIN = '2026';

type AdminTab = 'tiktok' | 'instagram' | 'settings';

interface AdminStudioModalProps {
  isOpen: boolean;
  lang: Language;
  articles: NewsArticle[];
  transfers: TransferRumor[];
  onClose: () => void;
  onNotify?: (message: string, accent?: 'sapphire' | 'gold') => void;
}

interface ContentOption {
  id: string;
  kind: 'news' | 'transfer';
  label: string;
  clubId?: string;
  clubName: string;
  accentHex: string;
  headlinePl: string;
  headlineEn: string;
  summaryPl: string;
  summaryEn: string;
  bulletsPl: [string, string, string];
  sourceName: string;
  sourceUrl: string;
}

function readStoredPin(): string {
  try {
    return window.localStorage.getItem(ADMIN_PIN_STORAGE_KEY) || DEFAULT_ADMIN_PIN;
  } catch {
    return DEFAULT_ADMIN_PIN;
  }
}

function readStoredWebhook(): string {
  try {
    return window.localStorage.getItem(ADMIN_WEBHOOK_STORAGE_KEY) || '';
  } catch {
    return '';
  }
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
  if (lines.length > maxLines) {
    return lines.slice(0, maxLines);
  }
  return lines;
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

function renderTikTokSlideCanvas(
  canvas: HTMLCanvasElement,
  slideIndex: 0 | 1 | 2,
  data: {
    badge: string;
    headline: string;
    bullets: [string, string, string];
    ctaQuestion: string;
    clubName: string;
    sourceName: string;
    accentHex: string;
  }
) {
  const W = 1080;
  const H = 1920;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Base dark obsidian backdrop
  ctx.fillStyle = '#07090F';
  ctx.fillRect(0, 0, W, H);

  // Rich club-color radial glow
  const glow = ctx.createRadialGradient(
    slideIndex === 0 ? W * 0.5 : slideIndex === 1 ? W * 0.8 : W * 0.2,
    H * 0.22,
    60,
    W * 0.5,
    H * 0.35,
    920
  );
  glow.addColorStop(0, `${data.accentHex}66`);
  glow.addColorStop(0.55, `${data.accentHex}18`);
  glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Subtle grid lines
  ctx.strokeStyle = 'rgba(255,255,255,0.04)';
  ctx.lineWidth = 2;
  for (let x = 120; x < W; x += 180) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }

  // Top Header Brand & Slide Indicator
  ctx.fillStyle = data.accentHex;
  drawRoundedRect(ctx, 84, 110, 14, 52, 7);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 44px "Plus Jakarta Sans", -apple-system, sans-serif';
  ctx.fillText('VELOGOAL', 118, 152);

  // Slide pill on top right
  drawRoundedRect(ctx, W - 260, 108, 176, 56, 28);
  ctx.fillStyle = 'rgba(255,255,255,0.09)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#E2E8F0';
  ctx.font = '700 28px "Plus Jakarta Sans", -apple-system, sans-serif';
  ctx.fillText(`SLAJD ${slideIndex + 1}/3`, W - 228, 146);

  // Category / Club Badge
  const badgeText = `${data.badge.toUpperCase()}  ·  ${data.clubName.toUpperCase()}`;
  ctx.font = '800 28px "Plus Jakarta Sans", -apple-system, sans-serif';
  const badgeWidth = Math.min(W - 168, ctx.measureText(badgeText).width + 64);
  drawRoundedRect(ctx, 84, 240, badgeWidth, 64, 32);
  ctx.fillStyle = `${data.accentHex}33`;
  ctx.fill();
  ctx.strokeStyle = `${data.accentHex}99`;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(badgeText, 116, 282);

  if (slideIndex === 0) {
    // SLIDE 1: HOOK
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 88px "Plus Jakarta Sans", -apple-system, sans-serif';
    const lines = wrapCanvasText(ctx, data.headline || 'Gorący news piłkarski!', W - 168, 6);
    let y = 460;
    for (const line of lines) {
      ctx.fillText(line, 84, y);
      y += 108;
    }

    // Accent bar
    drawRoundedRect(ctx, 84, y + 36, 180, 12, 6);
    ctx.fillStyle = data.accentHex;
    ctx.fill();

    // Swipe hint card
    drawRoundedRect(ctx, 84, H - 360, W - 168, 150, 32);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.stroke();
    ctx.fillStyle = '#94A3B8';
    ctx.font = '600 30px "Plus Jakarta Sans", -apple-system, sans-serif';
    ctx.fillText(`Źródło: ${data.sourceName}`, 128, H - 296);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 38px "Plus Jakarta Sans", -apple-system, sans-serif';
    ctx.fillText('Przesuń w prawo po konkrety →', 128, H - 242);
  } else if (slideIndex === 1) {
    // SLIDE 2: 3 FACTS
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 66px "Plus Jakarta Sans", -apple-system, sans-serif';
    ctx.fillText('3 KLUCZOWE FAKTY', 84, 420);

    let cardY = 490;
    data.bullets.forEach((bullet, idx) => {
      drawRoundedRect(ctx, 84, cardY, W - 168, 310, 32);
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fill();
      ctx.strokeStyle = idx === 0 ? `${data.accentHex}88` : 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Number circle
      ctx.fillStyle = data.accentHex;
      drawRoundedRect(ctx, 124, cardY + 38, 64, 64, 32);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 34px "Plus Jakarta Sans", -apple-system, sans-serif';
      ctx.fillText(`0${idx + 1}`, 136, cardY + 82);

      // Bullet text
      ctx.fillStyle = '#F8FAFC';
      ctx.font = '700 40px "Plus Jakarta Sans", -apple-system, sans-serif';
      const bLines = wrapCanvasText(ctx, bullet || `Fakt #${idx + 1}`, W - 310, 4);
      let textY = cardY + 90;
      for (const l of bLines) {
        ctx.fillText(l, 214, textY);
        textY += 54;
      }

      cardY += 350;
    });
  } else {
    // SLIDE 3: CTA
    ctx.fillStyle = data.accentHex;
    ctx.font = '800 42px "Plus Jakarta Sans", -apple-system, sans-serif';
    ctx.fillText('CO O TYM SĄDZISZ?', 84, 470);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 76px "Plus Jakarta Sans", -apple-system, sans-serif';
    const qLines = wrapCanvasText(
      ctx,
      data.ctaQuestion || 'Czy to dobry ruch? Daj znać w komentarzu!',
      W - 168,
      5
    );
    let y = 590;
    for (const line of qLines) {
      ctx.fillText(line, 84, y);
      y += 96;
    }

    drawRoundedRect(ctx, 84, H - 520, W - 168, 280, 36);
    ctx.fillStyle = `${data.accentHex}24`;
    ctx.fill();
    ctx.strokeStyle = `${data.accentHex}AA`;
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 48px "Plus Jakarta Sans", -apple-system, sans-serif';
    ctx.fillText('OBSERWUJ @VELOGOAL', 136, H - 410);
    ctx.fillStyle = '#CBD5E1';
    ctx.font = '600 34px "Plus Jakarta Sans", -apple-system, sans-serif';
    ctx.fillText('Codzienne newsy, transfery i statystyki LIVE', 136, H - 340);
    ctx.fillText('100% męskiej piłki · Bez lania wody ⚽', 136, H - 285);
  }

  // Footer
  ctx.fillStyle = 'rgba(255,255,255,0.42)';
  ctx.font = '600 26px "Plus Jakarta Sans", -apple-system, sans-serif';
  ctx.fillText('velogoal.app  ·  Football Intelligence Desk', 84, H - 84);
}

function renderInstagramCanvas(
  canvas: HTMLCanvasElement,
  data: {
    locale: 'PL' | 'EN';
    headline: string;
    subtitle: string;
    clubName: string;
    sourceName: string;
    accentHex: string;
  }
) {
  const W = 1080;
  const H = 1350;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#07090F';
  ctx.fillRect(0, 0, W, H);

  const glow = ctx.createRadialGradient(W * 0.25, H * 0.18, 40, W * 0.45, H * 0.3, 820);
  glow.addColorStop(0, `${data.accentHex}66`);
  glow.addColorStop(0.6, `${data.accentHex}14`);
  glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Outer machined border
  drawRoundedRect(ctx, 36, 36, W - 72, H - 72, 40);
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Brand top left
  ctx.fillStyle = data.accentHex;
  drawRoundedRect(ctx, 84, 88, 12, 46, 6);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 40px "Plus Jakarta Sans", -apple-system, sans-serif';
  ctx.fillText('VELOGOAL', 114, 126);

  // Locale pill top right
  drawRoundedRect(ctx, W - 220, 86, 136, 52, 26);
  ctx.fillStyle = `${data.accentHex}33`;
  ctx.fill();
  ctx.strokeStyle = `${data.accentHex}99`;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 26px "Plus Jakarta Sans", -apple-system, sans-serif';
  ctx.fillText(`IG · ${data.locale}`, W - 196, 121);

  // Club badge
  ctx.fillStyle = data.accentHex;
  ctx.font = '800 30px "Plus Jakarta Sans", -apple-system, sans-serif';
  ctx.fillText(
    `${data.locale === 'PL' ? 'PILNE' : 'BREAKING'}  ·  ${data.clubName.toUpperCase()}`,
    84,
    248
  );

  // Headline
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 76px "Plus Jakarta Sans", -apple-system, sans-serif';
  const hLines = wrapCanvasText(ctx, data.headline, W - 168, 5);
  let y = 360;
  for (const l of hLines) {
    ctx.fillText(l, 84, y);
    y += 94;
  }

  // Accent divider
  drawRoundedRect(ctx, 84, y + 18, 150, 10, 5);
  ctx.fillStyle = data.accentHex;
  ctx.fill();

  // Lead / Subtitle
  ctx.fillStyle = '#CBD5E1';
  ctx.font = '500 38px "Plus Jakarta Sans", -apple-system, sans-serif';
  const sLines = wrapCanvasText(ctx, data.subtitle, W - 168, 4);
  let sy = y + 96;
  for (const l of sLines) {
    ctx.fillText(l, 84, sy);
    sy += 54;
  }

  // Footer bar
  drawRoundedRect(ctx, 84, H - 178, W - 168, 92, 24);
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.1)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 28px "Plus Jakarta Sans", -apple-system, sans-serif';
  ctx.fillText(
    `${data.locale === 'PL' ? 'Źródło' : 'Source'}: ${data.sourceName}`,
    118,
    H - 122
  );
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 28px "Plus Jakarta Sans", -apple-system, sans-serif';
  ctx.fillText('@VELOGOAL', W - 280, H - 122);
}

export function AdminStudioModal({
  isOpen,
  lang,
  articles,
  transfers,
  onClose,
  onNotify,
}: AdminStudioModalProps) {
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState(false);
  const [activeTab, setActiveTab] = useState<AdminTab>('tiktok');

  // Content selection
  const contentOptions = useMemo<ContentOption[]>(() => {
    const newsOpts: ContentOption[] = articles.slice(0, 15).map((a) => {
      const club = a.clubIds[0] ? CLUBS_BY_ID[a.clubIds[0]] : undefined;
      const headlinePl = getArticleDisplayTitle(a, 'pl');
      const headlineEn = a.title.en || headlinePl;
      const summaryPl = getArticleDisplaySummary(a, 'pl');
      const summaryEn = a.teaser.en || a.summary.en || summaryPl;
      const rawBullets = a.takeaways?.pl?.filter(Boolean) ?? [];
      const bulletsPl: [string, string, string] = [
        rawBullets[0] || summaryPl.slice(0, 120),
        rawBullets[1] || `Źródło: ${a.sourceName}.`,
        rawBullets[2] || 'Więcej szczegółów i statystyk na VeloGoal.',
      ];
      return {
        id: `news:${a.id}`,
        kind: 'news',
        label: `[NEWS] ${headlinePl.slice(0, 68)}`,
        clubId: club?.id,
        clubName: club?.name || a.sourceName,
        accentHex: resolveClubAccentHex(
          club?.id,
          `${club?.name ?? ''} ${headlinePl} ${headlineEn}`,
          club?.primaryColor
        ),
        headlinePl,
        headlineEn,
        summaryPl,
        summaryEn,
        bulletsPl,
        sourceName: a.sourceName,
        sourceUrl: a.sourceUrl,
      };
    });

    const transferOpts: ContentOption[] = transfers.slice(0, 10).map((tr) => {
      const clubId = tr.toClubId || tr.fromClubId;
      const club = clubId ? CLUBS_BY_ID[clubId] : undefined;
      const headlinePl = getTransferDisplayTitle(tr, 'pl');
      const headlineEn = tr.headline?.en || tr.playerName || headlinePl;
      const summaryPl = getTransferDisplaySummary(tr, 'pl');
      const summaryEn = tr.sourceNote.en || summaryPl;
      return {
        id: `tr:${tr.id}`,
        kind: 'transfer',
        label: `[TRANSFER] ${headlinePl.slice(0, 64)}`,
        clubId,
        clubName: club?.name || tr.toClub || tr.fromClub || 'Transfer',
        accentHex: resolveClubAccentHex(
          clubId,
          `${tr.toClub} ${tr.fromClub} ${headlinePl} ${headlineEn}`,
          club?.primaryColor
        ),
        headlinePl,
        headlineEn,
        summaryPl,
        summaryEn,
        bulletsPl: [
          summaryPl.slice(0, 120),
          `Wiarygodność: ${tr.reliability}/10 · ${tr.fee.pl || 'Negocjacje'}`,
          `Źródło: ${tr.sourceName}`,
        ],
        sourceName: tr.sourceName,
        sourceUrl: tr.sourceUrl ?? '',
      };
    });

    return [...newsOpts, ...transferOpts];
  }, [articles, transfers]);

  const [selectedOptionId, setSelectedOptionId] = useState<string>('');
  const [badge, setBadge] = useState('PILNE');
  const [clubName, setClubName] = useState('VeloGoal');
  const [accentHex, setAccentHex] = useState('#3B82F6');
  const [headlinePl, setHeadlinePl] = useState('');
  const [headlineEn, setHeadlineEn] = useState('');
  const [summaryPl, setSummaryPl] = useState('');
  const [summaryEn, setSummaryEn] = useState('');
  const [bullet1, setBullet1] = useState('');
  const [bullet2, setBullet2] = useState('');
  const [bullet3, setBullet3] = useState('');
  const [ctaQuestion, setCtaQuestion] = useState(
    'Czy to dobry ruch? Napisz w komentarzu!'
  );
  const [sourceName, setSourceName] = useState('VeloGoal');
  const [sourceUrl, setSourceUrl] = useState('');

  const [tiktokCaption, setTiktokCaption] = useState('');
  const [igCaptionPl, setIgCaptionPl] = useState('');
  const [igCaptionEn, setIgCaptionEn] = useState('');
  const [igPreviewLang, setIgPreviewLang] = useState<'PL' | 'EN'>('PL');
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Settings & Webhook state
  const [webhookUrl, setWebhookUrl] = useState<string>(() => readStoredWebhook());
  const [newPin, setNewPin] = useState<string>(() => readStoredPin());
  const [isSendingWebhook, setIsSendingWebhook] = useState(false);
  const [webhookStatus, setWebhookStatus] = useState<string | null>(null);

  // Canvases
  const ttCanvas0Ref = useRef<HTMLCanvasElement | null>(null);
  const ttCanvas1Ref = useRef<HTMLCanvasElement | null>(null);
  const ttCanvas2Ref = useRef<HTMLCanvasElement | null>(null);
  const igCanvasPlRef = useRef<HTMLCanvasElement | null>(null);
  const igCanvasEnRef = useRef<HTMLCanvasElement | null>(null);

  const applyOption = useCallback((opt: ContentOption) => {
    setSelectedOptionId(opt.id);
    setBadge(opt.kind === 'transfer' ? 'TRANSFERY' : 'PILNE');
    setClubName(opt.clubName);
    setAccentHex(opt.accentHex);
    setHeadlinePl(opt.headlinePl);
    setHeadlineEn(opt.headlineEn);
    setSummaryPl(opt.summaryPl);
    setSummaryEn(opt.summaryEn);
    setBullet1(opt.bulletsPl[0]);
    setBullet2(opt.bulletsPl[1]);
    setBullet3(opt.bulletsPl[2]);
    setSourceName(opt.sourceName);
    setSourceUrl(opt.sourceUrl);
    const clubTag = opt.clubName.replace(/[^a-zA-Z0-9ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/g, '');
    setTiktokCaption(
      `🚨 ${opt.headlinePl}\n\n${opt.summaryPl}\n\n👇 Co o tym sądzisz? Daj znać w komentarzu!\n\n#pilkanozna #football #${clubTag || 'velogoal'} #transfery #velogoal`
    );
    setIgCaptionPl(
      `🚨 ${opt.headlinePl}\n\n${opt.summaryPl}\n\n📰 Źródło: ${opt.sourceName}\n📲 Więcej na VeloGoal\n\n#pilkanozna #${clubTag || 'football'} #velogoal`
    );
    setIgCaptionEn(
      `🚨 ${opt.headlineEn}\n\n${opt.summaryEn}\n\n📰 Source: ${opt.sourceName}\n📲 Follow @VeloGoal for daily football intelligence\n\n#football #soccer #${clubTag || 'velogoal'} #velogoal`
    );
  }, []);

  // Auto-populate first item when opened
  useEffect(() => {
    if (isOpen && isUnlocked && !selectedOptionId && contentOptions.length > 0) {
      applyOption(contentOptions[0]);
    }
  }, [isOpen, isUnlocked, selectedOptionId, contentOptions, applyOption]);

  // Escape key closes modal
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  // Render TikTok 3-Slide Canvases live
  useEffect(() => {
    if (!isOpen || !isUnlocked || activeTab !== 'tiktok') return;
    const payload = {
      badge,
      headline: headlinePl,
      bullets: [bullet1, bullet2, bullet3] as [string, string, string],
      ctaQuestion,
      clubName,
      sourceName,
      accentHex,
    };
    if (ttCanvas0Ref.current) renderTikTokSlideCanvas(ttCanvas0Ref.current, 0, payload);
    if (ttCanvas1Ref.current) renderTikTokSlideCanvas(ttCanvas1Ref.current, 1, payload);
    if (ttCanvas2Ref.current) renderTikTokSlideCanvas(ttCanvas2Ref.current, 2, payload);
  }, [
    isOpen,
    isUnlocked,
    activeTab,
    badge,
    headlinePl,
    bullet1,
    bullet2,
    bullet3,
    ctaQuestion,
    clubName,
    sourceName,
    accentHex,
  ]);

  // Render Instagram PL & EN Canvases live
  useEffect(() => {
    if (!isOpen || !isUnlocked || activeTab !== 'instagram') return;
    if (igCanvasPlRef.current) {
      renderInstagramCanvas(igCanvasPlRef.current, {
        locale: 'PL',
        headline: headlinePl || 'Gorący news',
        subtitle: summaryPl,
        clubName,
        sourceName,
        accentHex,
      });
    }
    if (igCanvasEnRef.current) {
      renderInstagramCanvas(igCanvasEnRef.current, {
        locale: 'EN',
        headline: headlineEn || headlinePl || 'Breaking Football News',
        subtitle: summaryEn || summaryPl,
        clubName,
        sourceName,
        accentHex,
      });
    }
  }, [
    isOpen,
    isUnlocked,
    activeTab,
    headlinePl,
    headlineEn,
    summaryPl,
    summaryEn,
    clubName,
    sourceName,
    accentHex,
  ]);

  if (!isOpen) return null;

  const handlePinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const expected = readStoredPin();
    if (pinInput.trim() === expected) {
      setIsUnlocked(true);
      setPinError(false);
      setPinInput('');
    } else {
      setPinError(true);
    }
  };

  const handleCopyText = async (field: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      onNotify?.(lang === 'pl' ? 'Skopiowano do schowka' : 'Copied to clipboard', 'sapphire');
      window.setTimeout(() => {
        setCopiedField((curr) => (curr === field ? null : curr));
      }, 1800);
    } catch {
      onNotify?.(lang === 'pl' ? 'Nie udało się skopiować' : 'Copy failed', 'gold');
    }
  };

  const downloadCanvas = (canvas: HTMLCanvasElement | null, filename: string) => {
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = filename;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  const handleDownloadAllTikTok = () => {
    const slug = clubName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'velogoal';
    downloadCanvas(ttCanvas0Ref.current, `velogoal-tiktok-${slug}-slide1.png`);
    window.setTimeout(
      () => downloadCanvas(ttCanvas1Ref.current, `velogoal-tiktok-${slug}-slide2.png`),
      180
    );
    window.setTimeout(
      () => downloadCanvas(ttCanvas2Ref.current, `velogoal-tiktok-${slug}-slide3.png`),
      360
    );
    onNotify?.('Pobrano 3 slajdy TikTok (PNG)', 'sapphire');
  };

  const handleSendMakeWebhook = async () => {
    const targetUrl = webhookUrl.trim();
    if (!targetUrl) {
      setWebhookStatus('Ustaw Make.com Webhook URL w zakładce Ustawienia.');
      setActiveTab('settings');
      return;
    }

    setIsSendingWebhook(true);
    setWebhookStatus(null);
    try {
      const payload = {
        brand: 'VeloGoal',
        createdAt: new Date().toISOString(),
        club: clubName,
        accentColor: accentHex,
        sourceName,
        sourceUrl,
        headlinePl,
        headlineEn,
        captionPl: igCaptionPl,
        captionEn: igCaptionEn,
        imageDataUrlPl: igCanvasPlRef.current?.toDataURL('image/jpeg', 0.88) ?? null,
        imageDataUrlEn: igCanvasEnRef.current?.toDataURL('image/jpeg', 0.88) ?? null,
      };
      const res = await fetch(targetUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      setWebhookStatus('Wysłano pomyślnie do Make.com Webhook!');
      onNotify?.('Post IG (PL + EN) wysłany do Make.com!', 'gold');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Błąd połączenia';
      setWebhookStatus(`Błąd wysyłki Webhook: ${msg}`);
    } finally {
      setIsSendingWebhook(false);
    }
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      window.localStorage.setItem(ADMIN_WEBHOOK_STORAGE_KEY, webhookUrl.trim());
      if (newPin.trim().length >= 4) {
        window.localStorage.setItem(ADMIN_PIN_STORAGE_KEY, newPin.trim());
      }
      onNotify?.('Zapisano ustawienia Admin Studio', 'sapphire');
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
                <p className="text-[11px] text-slate-400">TikTok · Instagram PL/EN · Make.com</p>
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
                  TikTok 3-Slide Canvas · Instagram PL &amp; EN · Make.com Auto-Post
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="inline-flex p-1 rounded-2xl bg-white/[0.06] border border-white/[0.08]">
                {(
                  [
                    { id: 'tiktok', label: 'TikTok 3-Slide', icon: Film },
                    { id: 'instagram', label: 'IG PL / EN', icon: Instagram },
                    { id: 'settings', label: 'Ustawienia', icon: Settings },
                  ] as const
                ).map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    data-testid={`admin-tab-${id}`}
                    onClick={() => setActiveTab(id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                      activeTab === id
                        ? 'bg-[#0A84FF] text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{label}</span>
                  </button>
                ))}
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

          {/* Content Picker Bar (for TikTok & IG tabs) */}
          {activeTab !== 'settings' && contentOptions.length > 0 && (
            <div className="px-5 sm:px-7 py-3 bg-white/[0.025] border-b border-white/[0.06] flex flex-wrap items-center gap-3 shrink-0">
              <label
                htmlFor="admin-source-select"
                className="text-xs font-semibold text-slate-300 shrink-0"
              >
                Wybierz temat z portalu:
              </label>
              <select
                id="admin-source-select"
                value={selectedOptionId}
                onChange={(e) => {
                  const found = contentOptions.find((o) => o.id === e.target.value);
                  if (found) applyOption(found);
                }}
                className="flex-1 min-w-[220px] px-3 py-2 rounded-xl bg-[#181B26] border border-white/[0.12] text-xs text-white outline-none focus:border-[#0A84FF]"
              >
                {contentOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[11px] text-slate-400">Akcent:</span>
                <input
                  type="color"
                  value={accentHex}
                  onChange={(e) => setAccentHex(e.target.value)}
                  aria-label="Kolor akcentu klubu"
                  className="w-7 h-7 rounded-lg bg-transparent border border-white/20 cursor-pointer"
                />
              </div>
            </div>
          )}

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-5 sm:p-7 space-y-6">
            {activeTab === 'tiktok' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Left Editor */}
                <div className="lg:col-span-5 space-y-3.5">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-[11px] font-semibold text-slate-400 block mb-1">
                        Etykieta
                      </label>
                      <input
                        type="text"
                        value={badge}
                        onChange={(e) => setBadge(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white/[0.06] border border-white/[0.1] text-xs text-white outline-none focus:border-[#0A84FF]"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-slate-400 block mb-1">
                        Klub / Liga
                      </label>
                      <input
                        type="text"
                        value={clubName}
                        onChange={(e) => setClubName(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white/[0.06] border border-white/[0.1] text-xs text-white outline-none focus:border-[#0A84FF]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-semibold text-slate-400 block mb-1">
                      Slajd 1 — Nagłówek (Hook)
                    </label>
                    <textarea
                      rows={2}
                      value={headlinePl}
                      onChange={(e) => setHeadlinePl(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-white/[0.06] border border-white/[0.1] text-xs text-white outline-none focus:border-[#0A84FF]"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="text-[11px] font-semibold text-slate-400 block">
                      Slajd 2 — 3 Kluczowe Fakty
                    </label>
                    <input
                      type="text"
                      value={bullet1}
                      onChange={(e) => setBullet1(e.target.value)}
                      placeholder="Fakt 1"
                      className="w-full px-3 py-2 rounded-xl bg-white/[0.06] border border-white/[0.1] text-xs text-white outline-none focus:border-[#0A84FF]"
                    />
                    <input
                      type="text"
                      value={bullet2}
                      onChange={(e) => setBullet2(e.target.value)}
                      placeholder="Fakt 2"
                      className="w-full px-3 py-2 rounded-xl bg-white/[0.06] border border-white/[0.1] text-xs text-white outline-none focus:border-[#0A84FF]"
                    />
                    <input
                      type="text"
                      value={bullet3}
                      onChange={(e) => setBullet3(e.target.value)}
                      placeholder="Fakt 3"
                      className="w-full px-3 py-2 rounded-xl bg-white/[0.06] border border-white/[0.1] text-xs text-white outline-none focus:border-[#0A84FF]"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-semibold text-slate-400 block mb-1">
                      Slajd 3 — Pytanie CTA
                    </label>
                    <input
                      type="text"
                      value={ctaQuestion}
                      onChange={(e) => setCtaQuestion(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-white/[0.06] border border-white/[0.1] text-xs text-white outline-none focus:border-[#0A84FF]"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-semibold text-slate-400">
                        Opis TikTok + Hashtagi
                      </label>
                      <button
                        type="button"
                        onClick={() => void handleCopyText('tiktok', tiktokCaption)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#5AC8FA] hover:text-white cursor-pointer"
                      >
                        {copiedField === 'tiktok' ? (
                          <Check className="w-3 h-3" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{copiedField === 'tiktok' ? 'Skopiowano' : 'Kopiuj opis'}</span>
                      </button>
                    </div>
                    <textarea
                      rows={4}
                      value={tiktokCaption}
                      onChange={(e) => setTiktokCaption(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-white/[0.06] border border-white/[0.1] text-xs text-white outline-none focus:border-[#0A84FF]"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={handleDownloadAllTikTok}
                    className="w-full py-2.5 rounded-xl bg-[#0A84FF] hover:bg-[#2997FF] text-xs font-bold text-white flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>Pobierz wszystkie 3 slajdy (1080×1920 PNG)</span>
                  </button>
                </div>

                {/* Right 3-Slide Live Canvas Preview */}
                <div className="lg:col-span-7 grid grid-cols-3 gap-3 items-start">
                  {[
                    { ref: ttCanvas0Ref, title: 'Slajd 1 · Hook', idx: 1 },
                    { ref: ttCanvas1Ref, title: 'Slajd 2 · Fakty', idx: 2 },
                    { ref: ttCanvas2Ref, title: 'Slajd 3 · CTA', idx: 3 },
                  ].map((s) => (
                    <div key={s.idx} className="space-y-2">
                      <div className="rounded-2xl overflow-hidden border border-white/[0.12] bg-black aspect-[9/16]">
                        <canvas
                          ref={s.ref}
                          className="w-full h-full object-contain block"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          downloadCanvas(
                            s.ref.current,
                            `velogoal-tiktok-slide${s.idx}.png`
                          )
                        }
                        className="w-full py-1.5 px-2 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] text-[11px] font-semibold text-slate-200 flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Download className="w-3 h-3" />
                        <span>{s.title}</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'instagram' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Left Dual PL & EN Controls */}
                <div className="lg:col-span-6 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-2 rounded-2xl bg-white/[0.03] border border-white/[0.08] p-3.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[#5AC8FA]">🇵🇱 Wersja PL</span>
                        <button
                          type="button"
                          onClick={() => void handleCopyText('ig-pl', igCaptionPl)}
                          className="inline-flex items-center gap-1 text-[11px] text-slate-300 hover:text-white cursor-pointer"
                        >
                          {copiedField === 'ig-pl' ? (
                            <Check className="w-3 h-3 text-[#30D158]" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          <span>Kopiuj PL</span>
                        </button>
                      </div>
                      <input
                        type="text"
                        value={headlinePl}
                        onChange={(e) => setHeadlinePl(e.target.value)}
                        placeholder="Nagłówek PL"
                        className="w-full px-3 py-2 rounded-xl bg-white/[0.06] border border-white/[0.1] text-xs text-white outline-none focus:border-[#0A84FF]"
                      />
                      <textarea
                        rows={5}
                        value={igCaptionPl}
                        onChange={(e) => setIgCaptionPl(e.target.value)}
                        placeholder="Opis IG PL"
                        className="w-full px-3 py-2 rounded-xl bg-white/[0.06] border border-white/[0.1] text-xs text-white outline-none focus:border-[#0A84FF]"
                      />
                    </div>

                    <div className="space-y-2 rounded-2xl bg-white/[0.03] border border-white/[0.08] p-3.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[#FFB340]">🇬🇧 Wersja EN</span>
                        <button
                          type="button"
                          onClick={() => void handleCopyText('ig-en', igCaptionEn)}
                          className="inline-flex items-center gap-1 text-[11px] text-slate-300 hover:text-white cursor-pointer"
                        >
                          {copiedField === 'ig-en' ? (
                            <Check className="w-3 h-3 text-[#30D158]" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          <span>Copy EN</span>
                        </button>
                      </div>
                      <input
                        type="text"
                        value={headlineEn}
                        onChange={(e) => setHeadlineEn(e.target.value)}
                        placeholder="Headline EN"
                        className="w-full px-3 py-2 rounded-xl bg-white/[0.06] border border-white/[0.1] text-xs text-white outline-none focus:border-[#0A84FF]"
                      />
                      <textarea
                        rows={5}
                        value={igCaptionEn}
                        onChange={(e) => setIgCaptionEn(e.target.value)}
                        placeholder="Instagram Caption EN"
                        className="w-full px-3 py-2 rounded-xl bg-white/[0.06] border border-white/[0.1] text-xs text-white outline-none focus:border-[#0A84FF]"
                      />
                    </div>
                  </div>

                  {/* Action Buttons: Download PL / EN + Make.com Webhook Auto-Post */}
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => downloadCanvas(igCanvasPlRef.current, 'velogoal-ig-pl.png')}
                      className="flex-1 py-2.5 px-3 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Pobierz PNG (PL)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadCanvas(igCanvasEnRef.current, 'velogoal-ig-en.png')}
                      className="flex-1 py-2.5 px-3 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download PNG (EN)</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={isSendingWebhook}
                    onClick={() => void handleSendMakeWebhook()}
                    className="w-full py-3 rounded-2xl bg-gradient-to-r from-[#0A84FF] to-[#5E5CE6] hover:opacity-95 disabled:opacity-50 text-xs sm:text-sm font-bold text-white flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    <span>
                      {isSendingWebhook
                        ? 'Wysyłanie do Make.com Webhook...'
                        : 'Auto-Post IG (PL + EN) przez Make.com Webhook'}
                    </span>
                  </button>

                  {webhookStatus && (
                    <p className="text-xs font-medium text-slate-300 bg-white/[0.05] border border-white/[0.08] rounded-xl px-3.5 py-2.5">
                      {webhookStatus}
                    </p>
                  )}
                </div>

                {/* Right Live Dual 4:5 Canvas Preview */}
                <div className="lg:col-span-6 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-300">
                      Podgląd 4:5 (1080×1350)
                    </span>
                    <div className="inline-flex p-0.5 rounded-xl bg-white/[0.07]">
                      {(['PL', 'EN'] as const).map((loc) => (
                        <button
                          key={loc}
                          type="button"
                          onClick={() => setIgPreviewLang(loc)}
                          className={`px-3 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                            igPreviewLang === loc
                              ? 'bg-[#0A84FF] text-white'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {loc}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="max-w-[360px] mx-auto rounded-2xl overflow-hidden border border-white/[0.12] bg-black aspect-[4/5]">
                    <canvas
                      ref={igCanvasPlRef}
                      className={`w-full h-full object-contain ${
                        igPreviewLang === 'PL' ? 'block' : 'hidden'
                      }`}
                    />
                    <canvas
                      ref={igCanvasEnRef}
                      className={`w-full h-full object-contain ${
                        igPreviewLang === 'EN' ? 'block' : 'hidden'
                      }`}
                    />
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'settings' && (
              <form onSubmit={handleSaveSettings} className="max-w-xl space-y-5">
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-200 block">
                    Make.com Webhook URL (Auto-Post Instagram PL + EN)
                  </label>
                  <input
                    type="url"
                    value={webhookUrl}
                    onChange={(e) => setWebhookUrl(e.target.value)}
                    placeholder="https://hook.eu2.make.com/..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.06] border border-white/[0.12] text-xs text-white outline-none focus:border-[#0A84FF]"
                  />
                  <p className="text-[11px] text-slate-400">
                    Zapisywany lokalnie w przeglądarce. Wysyła JSON z grafikami PNG (PL + EN) i opisami.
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
                    Zapisz ustawienia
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

                <div className="rounded-2xl bg-white/[0.04] border border-white/[0.08] p-4 space-y-1.5 text-xs text-slate-300">
                  <div className="font-bold text-white">Skróty otwierania Admin Studio:</div>
                  <div>1. Kliknij logo <strong>VeloGoal</strong> 5 razy pod rząd</div>
                  <div>2. Naciśnij <code>Ctrl + Shift + A</code> (lub <code>Cmd + Shift + A</code>)</div>
                  <div>3. Dodaj <code>/#admin</code> na końcu adresu URL</div>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
