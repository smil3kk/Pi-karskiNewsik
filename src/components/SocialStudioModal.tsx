import { useEffect, useState } from 'react';
import {
  Copy,
  Download,
  ListPlus,
  Loader2,
  PackageOpen,
  Smartphone,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import type {
  Language,
  StudioFormat,
  StudioItem,
  TikTokScriptParts,
} from '../types/portal';
import { CLUBS_BY_ID } from '../data/mockData';
import { TRANSLATIONS } from '../data/translations';
import { buildStudioCopy, formatTikTokScriptForCopy } from '../utils/portalLogic';
import {
  buildOgPosterUrl,
  downloadOgPoster,
  exportStudioPosterPng,
} from '../utils/posterExport';
import {
  checkAdminAuthStatus,
  loginAdmin,
  logoutAdmin,
  queueInstagramPost,
} from '../utils/adminSession';

interface SocialStudioModalProps {
  item: StudioItem | null;
  appLang: Language;
  onClose: () => void;
  onNotify: (message: string, tone?: 'lime' | 'cyan') => void;
  onOpenAdminPanel?: () => void;
}

export function SocialStudioModal({
  item,
  appLang,
  onClose,
  onNotify,
  onOpenAdminPanel,
}: SocialStudioModalProps) {
  const [format, setFormat] = useState<StudioFormat>('4:5');
  const [posterLang, setPosterLang] = useState<Language>(appLang);
  const [igCaption, setIgCaption] = useState('');
  const [tiktokScript, setTiktokScript] = useState<TikTokScriptParts>({
    hook: '',
    core: '',
    cta: '',
  });

  const [previewState, setPreviewState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [previewNonce, setPreviewNonce] = useState(0);
  const [isAdmin, setIsAdmin] = useState(false);
  const [busy, setBusy] = useState<'pack' | 'queue' | 'png' | null>(null);

  const uiT = TRANSLATIONS[appLang];
  const previewUrl = item ? buildOgPosterUrl(item, format, posterLang) : '';

  // Shimmer again whenever the graphic URL (item / format / language) changes
  useEffect(() => {
    setPreviewState('loading');
  }, [previewUrl, previewNonce]);

  // Verify signed HttpOnly admin session cookie
  useEffect(() => {
    if (!item) return;
    let cancelled = false;
    checkAdminAuthStatus().then((status) => {
      if (!cancelled) setIsAdmin(status.authenticated);
    });
    return () => {
      cancelled = true;
    };
  }, [item]);

  // Sync poster language with app language when modal opens for a new item
  useEffect(() => {
    if (!item) return;
    setPosterLang(appLang);
  }, [item, appLang]);

  // Regenerate editable copy whenever item or posterLang changes
  useEffect(() => {
    if (!item) return;
    const generated = buildStudioCopy(item, posterLang, CLUBS_BY_ID);
    setIgCaption(generated.igCaption);
    setTiktokScript(generated.tiktokScript);
  }, [item, posterLang]);

  // ESC & scroll lock
  useEffect(() => {
    if (!item) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [item, onClose]);

  if (!item) return null;

  const writeClipboard = async (text: string): Promise<boolean> => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // fall through to legacy copy
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  };

  const copyToClipboard = async (text: string, toastMessage: string) => {
    await writeClipboard(text);
    onNotify(toastMessage, 'lime');
  };

  const handleDownloadPng = async () => {
    setBusy('png');
    try {
      await downloadOgPoster(item, format, posterLang, CLUBS_BY_ID);
      onNotify(uiT.studioModal.toastPngDownloaded, 'cyan');
    } catch {
      // Canvas fallback keeps the download working without the API
      const ok = await exportStudioPosterPng(item, format, posterLang, CLUBS_BY_ID);
      onNotify(ok ? uiT.studioModal.toastPngDownloaded : uiT.studioModal.toastPngFailed, ok ? 'cyan' : 'lime');
    } finally {
      setBusy(null);
    }
  };

  const handleDownloadPack = async () => {
    setBusy('pack');
    if (format !== '9:16') setFormat('9:16');
    const script = formatTikTokScriptForCopy(tiktokScript);
    try {
      await downloadOgPoster(item, '9:16', posterLang, CLUBS_BY_ID);
    } catch {
      await exportStudioPosterPng(item, '9:16', posterLang, CLUBS_BY_ID);
    }
    await writeClipboard(script);
    onNotify(uiT.studioModal.toastPackReady, 'lime');
    setBusy(null);
  };

  const handleAdminToggle = async () => {
    if (isAdmin) {
      await logoutAdmin();
      setIsAdmin(false);
      return;
    }
    const entered = window.prompt(uiT.studioModal.adminPrompt)?.trim();
    if (!entered) return;
    const res = await loginAdmin(entered);
    if (res.ok) {
      setIsAdmin(true);
      onNotify(uiT.studioModal.toastAdminOn, 'lime');
    } else {
      onNotify(res.error || uiT.studioModal.toastAdminInvalid, 'cyan');
    }
  };

  const handleQueue = async () => {
    if (!isAdmin) return;
    setBusy('queue');
    const ok = await queueInstagramPost({
      type: item.type,
      itemId: item.data.id,
      format: format === '9:16' ? 'tiktok' : 'ig',
      lang: posterLang,
      caption: igCaption,
      tiktokScript: formatTikTokScriptForCopy(tiktokScript),
      graphicUrl: previewUrl,
    });
    onNotify(
      ok ? uiT.studioModal.toastQueued : uiT.studioModal.toastQueueFailed,
      ok ? 'lime' : 'cyan'
    );
    setBusy(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-6 bg-black/85 backdrop-blur-md"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="studio-modal-title"
    >
      <div
        className="relative w-full max-w-6xl max-h-[92dvh] flex flex-col overflow-hidden rounded-t-2xl sm:rounded-2xl bg-[#111520] border-t sm:border border-white/15 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header — always pinned and reachable */}
        <div className="shrink-0 z-20 px-4 sm:px-7 py-3.5 sm:py-4 bg-[#111520]/95 backdrop-blur-xl border-b border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[#C6FF00] text-[#07090E] flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2
                id="studio-modal-title"
                className="font-display font-extrabold uppercase text-xl sm:text-2xl leading-none text-white truncate"
              >
                {uiT.studioModal.title}
              </h2>
              <p className="text-xs text-slate-400 truncate mt-0.5">
                {uiT.studioModal.subtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={uiT.studioModal.close}
            className="w-10 h-10 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 flex items-center justify-center text-white cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Two-Column Studio Workspace — smooth internal scroll without horizontal overflow */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden overscroll-contain pb-safe">
          <div className="p-4 sm:p-7 grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-7 items-start">
          {/* LEFT COLUMN: Controls + Live Graphic Preview */}
          <div className="lg:col-span-5 space-y-4 min-w-0">
            {/* Format + Graphic Language Switchers */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div
                role="group"
                aria-label={uiT.studioModal.formatLabel}
                className="inline-flex flex-wrap items-center p-1 rounded-xl bg-[#07090E] border border-white/10 max-w-full"
              >
                <button
                  type="button"
                  onClick={() => setFormat('4:5')}
                  aria-pressed={format === '4:5'}
                  className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    format === '4:5'
                      ? 'bg-[#C6FF00] text-[#07090E]'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Square className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Instagram 4:5</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFormat('9:16')}
                  aria-pressed={format === '9:16'}
                  className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    format === '9:16'
                      ? 'bg-[#C6FF00] text-[#07090E]'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>TikTok / Reels 9:16</span>
                </button>
              </div>

              {/* Independent Poster Language Switcher */}
              <div
                role="group"
                aria-label={uiT.studioModal.posterLangLabel}
                className="inline-flex items-center p-1 rounded-xl bg-[#07090E] border border-white/10"
              >
                <button
                  type="button"
                  onClick={() => setPosterLang('pl')}
                  aria-pressed={posterLang === 'pl'}
                  className={`px-2.5 py-1.5 rounded-lg font-mono-num text-xs font-bold cursor-pointer ${
                    posterLang === 'pl'
                      ? 'bg-[#00E5FF] text-[#07090E]'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  PL
                </button>
                <button
                  type="button"
                  onClick={() => setPosterLang('en')}
                  aria-pressed={posterLang === 'en'}
                  className={`px-2.5 py-1.5 rounded-lg font-mono-num text-xs font-bold cursor-pointer ${
                    posterLang === 'en'
                      ? 'bg-[#00E5FF] text-[#07090E]'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  EN
                </button>
              </div>
            </div>

            {/* Resolution Indicator */}
            <div className="flex items-center justify-between text-[11px] font-mono-num text-slate-400 px-1">
              <span>
                {format === '4:5'
                  ? uiT.studioModal.formatIg
                  : uiT.studioModal.formatTiktok}
              </span>
              <span className="text-[#00E5FF]">
                {posterLang.toUpperCase()} PREVIEW
              </span>
            </div>

            {/* Live Graphic Preview Frame */}
            <div className="flex justify-center">
              <div
                data-testid="studio-poster-preview"
                data-format={format}
                data-lang={posterLang}
                className={`w-full rounded-2xl overflow-hidden border border-white/20 shadow-2xl transition-all duration-200 ${
                  format === '4:5'
                    ? 'max-w-[360px] aspect-[4/5]'
                    : 'max-w-[310px] aspect-[9/16]'
                }`}
              >
                <div className="relative w-full h-full bg-[#07090E]">
                  {previewState !== 'error' && (
                    <img
                      key={`${previewUrl}-${previewNonce}`}
                      src={previewUrl}
                      alt={`${item.type} ${posterLang.toUpperCase()} ${format}`}
                      onLoad={() => setPreviewState('ready')}
                      onError={() => setPreviewState('error')}
                      className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${
                        previewState === 'ready' ? 'opacity-100' : 'opacity-0'
                      }`}
                    />
                  )}
                  {previewState === 'loading' && (
                    <div
                      role="status"
                      aria-label={uiT.studioModal.previewLoading}
                      className="absolute inset-0 overflow-hidden bg-[#111520]"
                    >
                      <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.4s_infinite] bg-gradient-to-r from-transparent via-white/10 to-transparent" />
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-xs text-slate-400">
                        <Loader2 className="w-5 h-5 animate-spin text-[#C6FF00]" aria-hidden="true" />
                        <span>{uiT.studioModal.previewLoading}</span>
                      </div>
                    </div>
                  )}
                  {previewState === 'error' && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-4 text-center text-xs text-slate-300">
                      <span>{uiT.studioModal.previewError}</span>
                      <button
                        type="button"
                        onClick={() => setPreviewNonce((n) => n + 1)}
                        className="px-3 py-1.5 rounded-lg bg-[#C6FF00] text-[#07090E] font-bold cursor-pointer"
                      >
                        {uiT.studioModal.retry}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: Editable Caption + 15s TikTok Voiceover Script + Actions */}
          <div className="lg:col-span-7 space-y-5 min-w-0">
            {/* Editable Instagram Caption */}
            <div className="space-y-2">
              <label
                htmlFor="studio-ig-caption"
                className="block font-display font-bold uppercase tracking-wider text-sm text-slate-200"
              >
                {uiT.studioModal.igCaptionLabel}
              </label>
              <textarea
                id="studio-ig-caption"
                rows={6}
                value={igCaption}
                onChange={(e) => setIgCaption(e.target.value)}
                className="w-full rounded-xl bg-[#07090E] border border-white/15 p-3.5 text-sm text-slate-100 leading-relaxed focus:border-[#C6FF00] focus:outline-none resize-y"
              />
              <div
                data-testid="ig-char-counter"
                className={`text-right font-mono-num text-[11px] ${
                  igCaption.length > 2200 ? 'text-[#FF3B30]' : 'text-slate-400'
                }`}
              >
                {igCaption.length} / 2200 {uiT.studioModal.charCounter}
              </div>
            </div>

            {/* Editable 15s TikTok Voiceover Script */}
            <div className="space-y-3 rounded-2xl bg-[#07090E]/80 border border-white/10 p-4 sm:p-5">
              <div className="font-display font-bold uppercase tracking-wider text-sm text-[#00E5FF]">
                {uiT.studioModal.tiktokScriptLabel}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="tiktok-hook"
                  className="block font-mono-num text-xs font-bold text-[#C6FF00]"
                >
                  {uiT.studioModal.hookLabel}
                </label>
                <textarea
                  id="tiktok-hook"
                  rows={2}
                  value={tiktokScript.hook}
                  onChange={(e) =>
                    setTiktokScript((prev) => ({ ...prev, hook: e.target.value }))
                  }
                  className="w-full rounded-lg bg-[#111520] border border-white/10 px-3 py-2 text-sm text-slate-100 focus:border-[#C6FF00] focus:outline-none resize-none"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="tiktok-core"
                  className="block font-mono-num text-xs font-bold text-[#00E5FF]"
                >
                  {uiT.studioModal.coreLabel}
                </label>
                <textarea
                  id="tiktok-core"
                  rows={3}
                  value={tiktokScript.core}
                  onChange={(e) =>
                    setTiktokScript((prev) => ({ ...prev, core: e.target.value }))
                  }
                  className="w-full rounded-lg bg-[#111520] border border-white/10 px-3 py-2 text-sm text-slate-100 focus:border-[#C6FF00] focus:outline-none resize-none"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="tiktok-cta"
                  className="block font-mono-num text-xs font-bold text-amber-400"
                >
                  {uiT.studioModal.ctaLabel}
                </label>
                <textarea
                  id="tiktok-cta"
                  rows={2}
                  value={tiktokScript.cta}
                  onChange={(e) =>
                    setTiktokScript((prev) => ({ ...prev, cta: e.target.value }))
                  }
                  className="w-full rounded-lg bg-[#111520] border border-white/10 px-3 py-2 text-sm text-slate-100 focus:border-[#C6FF00] focus:outline-none resize-none"
                />
              </div>
            </div>

            {/* Action Buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() =>
                  copyToClipboard(igCaption, uiT.studioModal.toastIgCopied)
                }
                className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] border border-white/15 text-xs font-bold text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                <Copy className="w-4 h-4 text-[#C6FF00]" aria-hidden="true" />
                <span>{uiT.studioModal.copyIgBtn}</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  copyToClipboard(
                    formatTikTokScriptForCopy(tiktokScript),
                    uiT.studioModal.toastTiktokCopied
                  )
                }
                className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] border border-white/15 text-xs font-bold text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                <Copy className="w-4 h-4 text-[#00E5FF]" aria-hidden="true" />
                <span>{uiT.studioModal.copyTiktokBtn}</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadPng}
                disabled={busy !== null}
                className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#C6FF00] hover:bg-[#d6ff3d] text-xs font-extrabold text-[#07090E] transition-colors cursor-pointer whitespace-nowrap shadow-[0_0_24px_-8px_rgba(198,255,0,0.75)]"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>{uiT.studioModal.downloadPngBtn}</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadPack}
                disabled={busy !== null}
                className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#00E5FF] hover:bg-[#4df0ff] disabled:opacity-60 text-xs font-extrabold text-[#07090E] transition-colors cursor-pointer whitespace-nowrap"
              >
                <PackageOpen className="w-4 h-4" aria-hidden="true" />
                <span>{uiT.studioModal.downloadPackBtn}</span>
              </button>

              {isAdmin && (
                <button
                  type="button"
                  onClick={handleQueue}
                  disabled={busy !== null || !igCaption.trim()}
                  className="sm:col-span-2 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] disabled:opacity-60 border border-[#C6FF00]/50 text-xs font-bold text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <ListPlus className="w-4 h-4 text-[#C6FF00]" aria-hidden="true" />
                  <span>{busy === 'queue' ? uiT.studioModal.queueingBtn : uiT.studioModal.queueBtn}</span>
                </button>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 text-[11px]">
              {isAdmin && (
                <span className="px-1.5 py-0.5 rounded bg-[#C6FF00] text-[#07090E] font-mono-num font-bold">
                  {uiT.studioModal.adminBadge}
                </span>
              )}
              {onOpenAdminPanel && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAdminPanel();
                  }}
                  className="text-[#00E5FF] hover:underline cursor-pointer"
                >
                  /admin
                </button>
              )}
              <button
                type="button"
                onClick={handleAdminToggle}
                className="text-slate-500 hover:text-slate-300 underline cursor-pointer"
              >
                {isAdmin ? uiT.studioModal.adminLogout : uiT.studioModal.adminLogin}
              </button>
            </div>
          </div>
          </div>
        </div>
      </div>
    </div>
  );
}
