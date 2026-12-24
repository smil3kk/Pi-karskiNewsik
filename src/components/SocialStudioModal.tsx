import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Eye,
  Film,
  Instagram,
  Loader2,
  Package,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  Language,
  MatchMathAnalytics,
  StudioFormat,
  StudioItem,
  TikTokScriptParts,
} from '../types/portal';
import { TRANSLATIONS } from '../data/translations';
import { CLUBS_BY_ID } from '../data/catalog';
import {
  buildInstantStudioCopy,
  buildStudioAiCacheKey,
  downloadAppleGraphicPng,
  extractMatchValuePosterData,
  formatStudioTikTokScript,
  getGraphicLayoutMetrics,
  readStudioAiCache,
  renderAppleGraphicToCanvas,
  writeStudioAiCache,
  type TikTokDurationSec,
} from '../../services/appleGraphicGenerator';
import {
  INSTAGRAM_HANDLE,
  TIKTOK_NAME,
  sanitizeTikTokCaption,
} from '../../config/brand';
import { copyTextToClipboard } from '../utils/qolUtilities';

interface SocialStudioModalProps {
  item: StudioItem | null;
  appLang: Language;
  matchAnalytics?: MatchMathAnalytics;
  onClose: () => void;
  onNotify: (message: string, tone?: 'sapphire' | 'gold') => void;
}

export const SocialStudioModal: React.FC<SocialStudioModalProps> = ({
  item,
  appLang,
  matchAnalytics,
  onClose,
  onNotify,
}) => {
  const [format, setFormat] = useState<StudioFormat>('4:5');
  const [posterLang, setPosterLang] = useState<Language>(appLang);
  const [durationSec, setDurationSec] = useState<TikTokDurationSec>(15);
  const [showSafeZones, setShowSafeZones] = useState(false);

  const [igCaption, setIgCaption] = useState('');
  const [tiktokParts, setTiktokParts] = useState<TikTokScriptParts>({
    hook: '',
    core: '',
    cta: '',
  });
  const [isAiEnhanced, setIsAiEnhanced] = useState(false);
  const [isExportingPng, setIsExportingPng] = useState(false);
  const [isExportingPack, setIsExportingPack] = useState(false);
  const [isRenderingCanvas, setIsRenderingCanvas] = useState(false);
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<'ig' | 'tt' | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Sync studio language & reset preview guides when opening a new item or switching app language
  useEffect(() => {
    setPosterLang(appLang);
    setShowSafeZones(false);
  }, [appLang, item?.type, item?.data.id]);

  // Hydrate copy instantaneously on open / language / duration switch:
  // 1) Check localStorage AI cache first (0 tokens!)
  // 2) Otherwise build deterministic instant template copy (0 tokens!)
  useEffect(() => {
    if (!item) return;
    setAiError(null);
    const cacheKey = buildStudioAiCacheKey(item, posterLang, durationSec);
    const cached = readStudioAiCache(cacheKey);
    if (cached) {
      setIgCaption(cached.igCaption);
      setTiktokParts(cached.tiktokScript);
      setIsAiEnhanced(true);
      return;
    }

    const instant = buildInstantStudioCopy(
      item,
      posterLang,
      durationSec,
      CLUBS_BY_ID,
      matchAnalytics
    );
    setIgCaption(instant.igCaption);
    setTiktokParts(instant.tiktokScript);
    setIsAiEnhanced(false);
  }, [item, posterLang, durationSec, matchAnalytics]);

  // Render live pixel-exact HTML5 Canvas preview whenever format, language, item, or safe-zone toggle changes
  useEffect(() => {
    if (!item || !canvasRef.current) return;
    let cancelled = false;
    setIsRenderingCanvas(true);

    void renderAppleGraphicToCanvas(canvasRef.current, {
      item,
      format,
      lang: posterLang,
      clubsById: CLUBS_BY_ID,
      matchAnalytics,
      showSafeZoneGuides: format === '9:16' && showSafeZones,
    }).finally(() => {
      if (!cancelled) setIsRenderingCanvas(false);
    });

    return () => {
      cancelled = true;
    };
  }, [item, format, posterLang, matchAnalytics, showSafeZones]);

  // Escape key & scroll lock
  useEffect(() => {
    if (!item) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [item, onClose]);

  const t = TRANSLATIONS[appLang];
  const layoutMetrics = useMemo(() => getGraphicLayoutMetrics(format), [format]);

  if (!item) return null;

  const handleCopyIg = async () => {
    const ok = await copyTextToClipboard(igCaption);
    if (ok) {
      setCopiedKey('ig');
      setTimeout(() => setCopiedKey((c) => (c === 'ig' ? null : c)), 1800);
      onNotify(t.studioModal.toastIgCopied, 'sapphire');
    } else {
      onNotify(t.shareCopy.copyFailedToast, 'gold');
    }
  };

  const handleCopyTikTok = async () => {
    const formatted = sanitizeTikTokCaption(
      formatStudioTikTokScript(tiktokParts, posterLang, durationSec)
    );
    const ok = await copyTextToClipboard(formatted);
    if (ok) {
      setCopiedKey('tt');
      setTimeout(() => setCopiedKey((c) => (c === 'tt' ? null : c)), 1800);
      onNotify(t.studioModal.toastTiktokCopied, 'sapphire');
    } else {
      onNotify(t.shareCopy.copyFailedToast, 'gold');
    }
  };

  const handleDownloadPng = async () => {
    if (isExportingPng) return;
    setIsExportingPng(true);
    const res = await downloadAppleGraphicPng({
      item,
      format,
      lang: posterLang,
      clubsById: CLUBS_BY_ID,
      matchAnalytics,
    });
    setIsExportingPng(false);
    if (res.ok) {
      onNotify(
        `${t.studioModal.toastPngDownloaded} (${res.width}×${res.height})`,
        'sapphire'
      );
    } else {
      onNotify(t.studioModal.toastPngFailed, 'gold');
    }
  };

  const handleTikTokPack = async () => {
    if (isExportingPack) return;
    setIsExportingPack(true);
    setFormat('9:16');
    const formattedScript = sanitizeTikTokCaption(
      formatStudioTikTokScript(tiktokParts, posterLang, durationSec)
    );
    const [copied, pngRes] = await Promise.all([
      copyTextToClipboard(formattedScript),
      downloadAppleGraphicPng({
        item,
        format: '9:16',
        lang: posterLang,
        clubsById: CLUBS_BY_ID,
        matchAnalytics,
      }),
    ]);
    setIsExportingPack(false);
    if (pngRes.ok && copied) {
      setCopiedKey('tt');
      setTimeout(() => setCopiedKey((c) => (c === 'tt' ? null : c)), 2000);
      onNotify(t.studioModal.toastPackReady, 'gold');
    } else if (pngRes.ok) {
      onNotify(t.studioModal.toastPngDownloaded, 'sapphire');
    } else {
      onNotify(t.studioModal.toastPngFailed, 'gold');
    }
  };

  /**
   * STRICT ON-DEMAND GEMINI AI COPYWRITER:
   * Only runs when the user explicitly clicks "Ulepsz opis i skrypt przez Gemini AI (15s / 30s)".
   * Saves the output into localStorage so reopening or switching languages never spends tokens twice.
   */
  const handleEnhanceWithGeminiAi = async () => {
    if (isGeneratingAi) return;
    setIsGeneratingAi(true);
    setAiError(null);
    try {
      let headline = '';
      let details = '';
      if (item.type === 'news') {
        headline = item.data.title[posterLang];
        details = `${item.data.teaser[posterLang]} ${item.data.summary[posterLang]} (Source: ${item.data.sourceName})`;
      } else if (item.type === 'transfer') {
        const from =
          CLUBS_BY_ID[item.data.fromClubId]?.name ??
          item.data.fromClub ??
          item.data.fromClubId;
        const to =
          CLUBS_BY_ID[item.data.toClubId]?.name ??
          item.data.toClub ??
          item.data.toClubId;
        headline = `${item.data.playerName}: ${from} -> ${to}`;
        details = `${item.data.fee[posterLang]} | Reliability ${item.data.reliability}/10 | ${item.data.sourceNote[posterLang]}`;
      } else {
        const summary = extractMatchValuePosterData(
          item.data,
          matchAnalytics,
          CLUBS_BY_ID,
          posterLang
        );
        headline = `${summary.homeName} vs ${summary.awayName} (${summary.leagueName})`;
        details = `Kickoff: ${summary.kickoffText}. Top streak: ${summary.topStreakTeam} ${summary.topStreakLabel} (${summary.topStreakRatio}). Best Value: ${summary.bestValueLabel} (${summary.bestValueBadgeLine}). 1-X-2: ${summary.probabilities.home}%/${summary.probabilities.draw}%/${summary.probabilities.away}%.`;
      }

      const res = await fetch('/api/ai/social', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: item.type,
          headline,
          details,
          targetLang: posterLang,
          durationSec,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        igCaption?: string;
        hook?: string;
        core?: string;
        cta?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }

      const rawCaption = data.igCaption?.trim() || igCaption;
      const nextCaption = rawCaption
        .replace(/@velogoal3k\b/gi, INSTAGRAM_HANDLE)
        .replace(/@velogoal6\b/gi, TIKTOK_NAME);
      const nextScript: TikTokScriptParts = {
        hook: sanitizeTikTokCaption(data.hook?.trim() || tiktokParts.hook),
        core: sanitizeTikTokCaption(data.core?.trim() || tiktokParts.core),
        cta: sanitizeTikTokCaption(data.cta?.trim() || tiktokParts.cta),
      };

      setIgCaption(nextCaption);
      setTiktokParts(nextScript);
      setIsAiEnhanced(true);

      const cacheKey = buildStudioAiCacheKey(item, posterLang, durationSec);
      writeStudioAiCache(cacheKey, {
        igCaption: nextCaption,
        tiktokScript: nextScript,
        cachedAt: new Date().toISOString(),
        durationSec,
      });

      onNotify(t.studioModal.toastAiGenerated, 'gold');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI generation failed.';
      setAiError(msg);
      onNotify(msg, 'gold');
    } finally {
      setIsGeneratingAi(false);
    }
  };

  const templateBadge =
    item.type === 'news'
      ? t.studioModal.posterNewsTag
      : item.type === 'transfer'
      ? t.studioModal.posterTransferTag
      : t.studioModal.posterPickTag;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-5 bg-black/75 backdrop-blur-xl ios-backdrop-enter"
      role="dialog"
      aria-modal="true"
      aria-labelledby="studio-modal-title"
      data-testid="social-studio-modal"
      onClick={onClose}
    >
      <div
        className="ios-sheet-enter relative w-full max-w-[calc(100vw-24px)] sm:max-w-6xl max-h-[90dvh] flex flex-col rounded-[26px] sm:rounded-[28px] bg-[#F5F5F7]/95 dark:bg-[#0B0C10]/96 border border-black/10 dark:border-white/12 shadow-[0_32px_90px_rgba(0,0,0,0.55)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile iOS Bottom-Sheet Drag Handle */}
        <div
          className="sm:hidden flex justify-center pt-2.5 pb-0.5 shrink-0 bg-white/80 dark:bg-[#101219]/90"
          aria-hidden="true"
        >
          <span
            data-testid="sheet-drag-handle"
            className="w-10 h-1 rounded-full bg-black/20 dark:bg-white/20"
          />
        </div>

        {/* Top Frosted Glass Header */}
        <div className="flex items-center justify-between gap-4 px-5 sm:px-7 pt-3 sm:pt-4 pb-4 border-b border-black/[0.06] dark:border-white/[0.08] bg-white/80 dark:bg-[#101219]/90 backdrop-blur-2xl shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#0A84FF] via-[#5E5CE6] to-[#FFB340] flex items-center justify-center text-white shadow-md shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2
                  id="studio-modal-title"
                  className="font-display font-extrabold text-lg sm:text-xl tracking-tight text-[#1D1D1F] dark:text-[#F5F5F7] truncate"
                >
                  {t.studioModal.title}
                </h2>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider bg-[#0A84FF]/12 text-[#0A84FF] dark:text-[#64D2FF] border border-[#0A84FF]/25">
                  {templateBadge}
                </span>
              </div>
              <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93] truncate">
                {t.studioModal.subtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t.studioModal.close}
            className="w-9 h-9 rounded-full bg-black/[0.06] dark:bg-white/[0.08] hover:bg-black/[0.12] dark:hover:bg-white/[0.15] text-[#1D1D1F] dark:text-[#F5F5F7] flex items-center justify-center transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Main 2-Column Workspace */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12">
          {/* LEFT COLUMN: Live HTML5 Canvas Poster Preview + PNG Downloads */}
          <div className="lg:col-span-5 p-4 sm:p-6 bg-[#ECECF0]/80 dark:bg-[#07080B] border-b lg:border-b-0 lg:border-r border-black/[0.06] dark:border-white/[0.08] flex flex-col gap-4">
            {/* Format & Language Controls */}
            <div className="flex flex-col gap-2.5">
              {/* Format Segmented Switch */}
              <div className="grid grid-cols-2 p-1 rounded-2xl bg-black/[0.06] dark:bg-white/[0.07] border border-black/[0.05] dark:border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setFormat('4:5')}
                  data-testid="studio-format-4-5"
                  className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl text-xs font-semibold transition-all ${
                    format === '4:5'
                      ? 'bg-white dark:bg-[#1C1D24] text-[#1D1D1F] dark:text-white shadow-sm'
                      : 'text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#1D1D1F] dark:hover:text-white'
                  }`}
                >
                  <Instagram className="w-3.5 h-3.5 text-[#FFB340] shrink-0" />
                  <span className="truncate">IG 4:5</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFormat('9:16')}
                  data-testid="studio-format-9-16"
                  className={`flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl text-xs font-semibold transition-all ${
                    format === '9:16'
                      ? 'bg-white dark:bg-[#1C1D24] text-[#1D1D1F] dark:text-white shadow-sm'
                      : 'text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#1D1D1F] dark:hover:text-white'
                  }`}
                >
                  <Film className="w-3.5 h-3.5 text-[#0A84FF] shrink-0" />
                  <span className="truncate">TikTok 9:16</span>
                </button>
              </div>

              {/* Language Switch + Resolution Badge */}
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="inline-flex items-center p-0.5 rounded-xl bg-black/[0.06] dark:bg-white/[0.07] border border-black/[0.05] dark:border-white/[0.08]">
                  {(['pl', 'en'] as const).map((lng) => (
                    <button
                      key={lng}
                      type="button"
                      onClick={() => setPosterLang(lng)}
                      data-testid={`studio-lang-${lng}`}
                      className={`px-3 py-1 rounded-[10px] text-[11px] font-bold uppercase tracking-wider transition-all ${
                        posterLang === lng
                          ? 'bg-[#0A84FF] text-white shadow-sm'
                          : 'text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#1D1D1F] dark:hover:text-white'
                      }`}
                    >
                      {lng.toUpperCase()}
                    </button>
                  ))}
                </div>

                <span
                  data-testid="studio-resolution-pill"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono font-semibold bg-white/80 dark:bg-white/[0.06] text-[#1D1D1F] dark:text-[#D1D1D6] border border-black/[0.06] dark:border-white/[0.1]"
                >
                  {layoutMetrics.width} × {layoutMetrics.height} px
                </span>
              </div>

              {/* TikTok Safe Zone Preview Toggle (visible in 9:16 mode) */}
              {format === '9:16' && (
                <button
                  type="button"
                  onClick={() => setShowSafeZones((prev) => !prev)}
                  data-testid="studio-safe-zones-toggle"
                  className={`flex items-center justify-between gap-2 w-full px-3 py-2 rounded-xl text-[11px] font-semibold border transition-all ${
                    showSafeZones
                      ? 'bg-[#FF375F]/12 text-[#FF375F] border-[#FF375F]/35'
                      : 'bg-white/70 dark:bg-white/[0.05] text-[#6E6E73] dark:text-[#A1A1AA] border-black/[0.06] dark:border-white/[0.08] hover:border-[#0A84FF]/40'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Eye className="w-3.5 h-3.5" />
                    {t.studioModal.safeZonesToggle}
                  </span>
                  <span className="font-mono text-[10px] uppercase">
                    {showSafeZones ? 'ON' : 'OFF'}
                  </span>
                </button>
              )}
            </div>

            {/* Live Pixel-Exact HTML5 Canvas Stage */}
            <div className="flex-1 flex items-center justify-center py-1">
              <div
                className={`relative rounded-[22px] overflow-hidden border border-black/15 dark:border-white/15 shadow-[0_24px_60px_rgba(0,0,0,0.45)] bg-[#050507] transition-all duration-300 ${
                  format === '4:5'
                    ? 'w-full max-w-[330px] aspect-[4/5]'
                    : 'w-full max-w-[260px] aspect-[9/16]'
                }`}
              >
                <canvas
                  ref={canvasRef}
                  data-testid="apple-graphic-canvas"
                  className="w-full h-full block object-contain"
                />
                {isRenderingCanvas && (
                  <div className="absolute inset-0 bg-black/35 backdrop-blur-[2px] flex items-center justify-center">
                    <Loader2 className="w-6 h-6 text-[#FFB340] animate-spin" />
                  </div>
                )}
              </div>
            </div>

            {/* Primary Download & Standout Gold/Sapphire "Paczka TikTok (PNG + Skrypt)" Buttons */}
            <div className="flex flex-col gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => void handleTikTokPack()}
                disabled={isExportingPack}
                data-testid="studio-tiktok-pack-btn"
                className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-[#0A84FF] via-[#2F6BFF] to-[#FFB340] text-white font-bold text-sm shadow-[0_12px_28px_rgba(10,132,255,0.35)] hover:brightness-110 active:scale-[0.99] transition-all flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {isExportingPack ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Package className="w-4 h-4" />
                )}
                <span>{t.studioModal.downloadPackBtn}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleDownloadPng()}
                disabled={isExportingPng}
                data-testid="studio-download-png-btn"
                className="w-full py-3 px-4 rounded-2xl bg-[#1D1D1F] dark:bg-white text-white dark:text-[#050507] font-bold text-xs sm:text-sm hover:opacity-90 active:scale-[0.99] transition-all flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {isExportingPng ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                <span>
                  {t.studioModal.downloadPngBtn} ({layoutMetrics.width}×{layoutMetrics.height})
                </span>
              </button>
            </div>
          </div>

          {/* RIGHT COLUMN: Zero-Token Instant Copy + Strict On-Demand Gemini AI Enhancer */}
          <div className="lg:col-span-7 p-4 sm:p-6 flex flex-col gap-5 bg-white/75 dark:bg-[#0D0F15]/90">
            {/* Strict On-Demand AI Action Bar + 15s / 30s Duration Switch */}
            <div className="rounded-2xl p-4 bg-[#F5F5F7] dark:bg-[#141720] border border-black/[0.06] dark:border-white/[0.09] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                {/* Zero-token vs Cached AI Status */}
                <span
                  data-testid="studio-copy-source-badge"
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                    isAiEnhanced
                      ? 'bg-[#30D158]/12 text-[#1E8E3E] dark:text-[#30D158] border-[#30D158]/30'
                      : 'bg-[#0A84FF]/10 text-[#0A84FF] dark:text-[#64D2FF] border-[#0A84FF]/25'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {isAiEnhanced
                    ? t.studioModal.aiCachedBadge
                    : t.studioModal.zeroTokenBadge}
                </span>

                {/* 15s / 30s Segmented Switch */}
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold text-[#6E6E73] dark:text-[#8E8E93]">
                    {t.studioModal.durationLabel}:
                  </span>
                  <div className="inline-flex p-0.5 rounded-xl bg-black/[0.06] dark:bg-white/[0.08]">
                    {([15, 30] as const).map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => setDurationSec(sec)}
                        data-testid={`studio-duration-${sec}`}
                        className={`px-2.5 py-1 rounded-[10px] text-[11px] font-mono font-bold transition-all ${
                          durationSec === sec
                            ? 'bg-white dark:bg-[#232735] text-[#1D1D1F] dark:text-white shadow-sm'
                            : 'text-[#6E6E73] dark:text-[#8E8E93] hover:text-[#1D1D1F] dark:hover:text-white'
                        }`}
                      >
                        {sec}s
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Explicit On-Demand Gemini AI Button */}
              <button
                type="button"
                onClick={() => void handleEnhanceWithGeminiAi()}
                disabled={isGeneratingAi}
                data-testid="studio-ai-enhance-btn"
                className="w-full py-2.5 px-4 rounded-xl bg-[#0A84FF]/12 hover:bg-[#0A84FF]/20 dark:bg-[#0A84FF]/18 dark:hover:bg-[#0A84FF]/26 text-[#0066CC] dark:text-[#64D2FF] border border-[#0A84FF]/30 font-bold text-xs sm:text-sm transition-all flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {isGeneratingAi ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4 text-[#FFB340]" />
                )}
                <span>
                  {isGeneratingAi
                    ? t.studioModal.aiGeneratingBtn
                    : isAiEnhanced
                    ? `${t.studioModal.aiRegenerateBtn} (${durationSec}s)`
                    : t.studioModal.aiGenerateBtn}
                </span>
              </button>

              {aiError && (
                <p className="text-xs text-[#FF375F] font-medium px-1">{aiError}</p>
              )}
            </div>

            {/* Instagram Caption Card */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="studio-ig-caption"
                  className="text-xs font-bold uppercase tracking-wider text-[#6E6E73] dark:text-[#A1A1AA] flex items-center gap-1.5"
                >
                  <Instagram className="w-3.5 h-3.5 text-[#FFB340]" />
                  {t.studioModal.igCaptionLabel}
                </label>
                <div className="flex items-center gap-2.5">
                  <span className="text-[11px] font-mono text-[#86868B]">
                    {igCaption.length} {t.studioModal.charCounter}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyIg()}
                    data-testid="studio-copy-ig-btn"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-black/[0.06] dark:bg-white/[0.08] hover:bg-black/[0.11] dark:hover:bg-white/[0.14] text-[#1D1D1F] dark:text-white transition-colors"
                  >
                    {copiedKey === 'ig' ? (
                      <Check className="w-3.5 h-3.5 text-[#30D158]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {t.studioModal.copyIgBtn}
                  </button>
                </div>
              </div>
              <textarea
                id="studio-ig-caption"
                rows={6}
                value={igCaption}
                onChange={(e) => setIgCaption(e.target.value)}
                className="w-full rounded-2xl p-3.5 text-sm leading-relaxed bg-[#F5F5F7] dark:bg-[#141720] text-[#1D1D1F] dark:text-[#F5F5F7] border border-black/[0.08] dark:border-white/[0.1] focus:outline-none focus:ring-2 focus:ring-[#0A84FF]/40 resize-y"
              />
            </div>

            {/* TikTok Script Card ([HOOK 0-3s], [TREŚĆ], [PYTANIE]) */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[#6E6E73] dark:text-[#A1A1AA] flex items-center gap-1.5">
                  <Film className="w-3.5 h-3.5 text-[#0A84FF]" />
                  {t.studioModal.tiktokScriptLabel} ({durationSec}s)
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyTikTok()}
                  data-testid="studio-copy-tt-btn"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-[#0A84FF]/12 hover:bg-[#0A84FF]/20 text-[#0066CC] dark:text-[#64D2FF] border border-[#0A84FF]/25 transition-colors"
                >
                  {copiedKey === 'tt' ? (
                    <Check className="w-3.5 h-3.5 text-[#30D158]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {t.studioModal.copyTiktokBtn}
                </button>
              </div>

              <div className="space-y-2.5">
                {/* [HOOK 0-3s] */}
                <div className="rounded-2xl p-3 bg-[#F5F5F7] dark:bg-[#141720] border border-black/[0.07] dark:border-white/[0.09]">
                  <label
                    htmlFor="studio-tt-hook"
                    className="block text-[11px] font-mono font-bold text-[#FFB340] mb-1.5"
                  >
                    {t.studioModal.hookLabel}
                  </label>
                  <textarea
                    id="studio-tt-hook"
                    rows={2}
                    value={tiktokParts.hook}
                    onChange={(e) =>
                      setTiktokParts((prev) => ({ ...prev, hook: e.target.value }))
                    }
                    className="w-full bg-transparent text-sm leading-snug text-[#1D1D1F] dark:text-[#F5F5F7] focus:outline-none resize-none"
                  />
                </div>

                {/* [TREŚĆ] */}
                <div className="rounded-2xl p-3 bg-[#F5F5F7] dark:bg-[#141720] border border-black/[0.07] dark:border-white/[0.09]">
                  <label
                    htmlFor="studio-tt-core"
                    className="block text-[11px] font-mono font-bold text-[#0A84FF] dark:text-[#64D2FF] mb-1.5"
                  >
                    {t.studioModal.coreLabel} ({durationSec === 30 ? '3-27s' : '3-12s'})
                  </label>
                  <textarea
                    id="studio-tt-core"
                    rows={durationSec === 30 ? 4 : 3}
                    value={tiktokParts.core}
                    onChange={(e) =>
                      setTiktokParts((prev) => ({ ...prev, core: e.target.value }))
                    }
                    className="w-full bg-transparent text-sm leading-snug text-[#1D1D1F] dark:text-[#F5F5F7] focus:outline-none resize-y"
                  />
                </div>

                {/* [PYTANIE] */}
                <div className="rounded-2xl p-3 bg-[#F5F5F7] dark:bg-[#141720] border border-black/[0.07] dark:border-white/[0.09]">
                  <label
                    htmlFor="studio-tt-cta"
                    className="block text-[11px] font-mono font-bold text-[#30D158] mb-1.5"
                  >
                    {t.studioModal.ctaLabel} ({durationSec === 30 ? '27-30s' : '12-15s'})
                  </label>
                  <textarea
                    id="studio-tt-cta"
                    rows={2}
                    value={tiktokParts.cta}
                    onChange={(e) =>
                      setTiktokParts((prev) => ({ ...prev, cta: e.target.value }))
                    }
                    className="w-full bg-transparent text-sm leading-snug text-[#1D1D1F] dark:text-[#F5F5F7] focus:outline-none resize-none"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
