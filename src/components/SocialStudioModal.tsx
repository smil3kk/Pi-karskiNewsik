import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Copy,
  Download,
  Smartphone,
  Sparkles,
  Square,
  Star,
  X,
} from 'lucide-react';
import type {
  Language,
  StudioFormat,
  StudioItem,
  TikTokScriptParts,
} from '../types/portal';
import { CLUBS_BY_ID, LEAGUES_BY_ID } from '../data/mockData';
import { TRANSLATIONS } from '../data/translations';
import {
  buildStudioCopy,
  formatTikTokScriptForCopy,
  getReliabilityTone,
} from '../utils/portalLogic';
import { exportStudioPosterPng } from '../utils/posterExport';
import { BrandLogo } from './BrandLogo';
import { ClubCrest } from './ClubCrest';
import { MediaFrame } from './MediaFrame';

interface SocialStudioModalProps {
  item: StudioItem | null;
  appLang: Language;
  onClose: () => void;
  onNotify: (message: string, tone?: 'lime' | 'cyan') => void;
}

export function SocialStudioModal({
  item,
  appLang,
  onClose,
  onNotify,
}: SocialStudioModalProps) {
  const [format, setFormat] = useState<StudioFormat>('4:5');
  const [posterLang, setPosterLang] = useState<Language>(appLang);
  const [igCaption, setIgCaption] = useState('');
  const [tiktokScript, setTiktokScript] = useState<TikTokScriptParts>({
    hook: '',
    core: '',
    cta: '',
  });

  const uiT = TRANSLATIONS[appLang];
  const posterT = TRANSLATIONS[posterLang];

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

  const copyToClipboard = async (text: string, toastMessage: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      }
    } catch {
      // Fallback still delivers user confirmation feedback in prototype sandbox
    }
    onNotify(toastMessage, 'lime');
  };

  const handleDownloadPng = async () => {
    await exportStudioPosterPng(item, format, posterLang, CLUBS_BY_ID);
    onNotify(uiT.studioModal.toastPngDownloaded, 'cyan');
  };

  const renderPosterContent = () => {
    const isTall = format === '9:16';

    if (item.type === 'news') {
      const art = item.data;
      const league = LEAGUES_BY_ID[art.leagueId];
      const highlight = art.highlightWord[posterLang];
      const fullTitle = art.title[posterLang];
      const idx = fullTitle.toUpperCase().indexOf(highlight.toUpperCase());

      return (
        <div className="relative w-full h-full flex flex-col justify-between p-5 bg-[#07090E] overflow-hidden">
          <MediaFrame
            src={art.imageUrl}
            alt={art.imageAlt[posterLang]}
            useTacticalVisual={art.useTacticalVisual}
            tacticalLabel="PSG · xG & PRESSING MAP"
            tacticalMetric="2.71 xG"
            fill
          />
          <div
            className="absolute inset-0 bg-gradient-to-t from-[#07090E] via-[#07090E]/72 to-[#07090E]/40"
            aria-hidden="true"
          />

          {/* Top Bar */}
          <div className="relative z-10 flex items-center justify-between gap-2">
            <BrandLogo compact />
            <span className="px-2 py-0.5 rounded bg-[#C6FF00] text-[#07090E] font-display font-extrabold text-[11px] uppercase tracking-wider">
              {posterT.studioModal.posterNewsTag}
            </span>
          </div>

          {/* Bottom Typography */}
          <div className={`relative z-10 space-y-2.5 ${isTall ? 'pb-6' : 'pb-1'}`}>
            <div className="font-mono-num text-[11px] font-bold text-[#00E5FF] uppercase tracking-wider">
              {league?.name[posterLang]} · {art.publishedAgo[posterLang]}
            </div>
            <h3
              className={`font-display font-extrabold uppercase leading-[0.98] tracking-tight text-white ${
                isTall ? 'text-[30px]' : 'text-[27px]'
              }`}
            >
              {idx === -1 ? (
                fullTitle
              ) : (
                <>
                  {fullTitle.slice(0, idx)}
                  <span className="text-[#C6FF00]">
                    {fullTitle.slice(idx, idx + highlight.length)}
                  </span>
                  {fullTitle.slice(idx + highlight.length)}
                </>
              )}
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed line-clamp-3">
              {art.teaser[posterLang]}
            </p>
            <div className="pt-2 border-t border-white/15 flex items-center justify-between text-[10px] font-mono-num text-slate-400">
              <span>{art.sourceName}</span>
              <span className="text-[#C6FF00]">@PITCHPULSE</span>
            </div>
          </div>
        </div>
      );
    }

    if (item.type === 'transfer') {
      const tr = item.data;
      const fromClub = CLUBS_BY_ID[tr.fromClubId];
      const toClub = CLUBS_BY_ID[tr.toClubId];
      const tone = getReliabilityTone(tr.reliability);

      return (
        <div className="relative w-full h-full flex flex-col justify-between p-5 bg-[#07090E] overflow-hidden">
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'radial-gradient(circle at 80% 18%, rgba(198,255,0,0.22), transparent 55%), radial-gradient(circle at 18% 85%, rgba(0,229,255,0.16), transparent 55%)',
            }}
            aria-hidden="true"
          />

          <div className="relative z-10 flex items-center justify-between gap-2">
            <BrandLogo compact />
            <span className="font-mono-num text-[10px] font-bold text-[#00E5FF] uppercase tracking-wider">
              {posterT.studioModal.posterTransferTag}
            </span>
          </div>

          <div className="relative z-10 space-y-4 my-auto py-4">
            <span
              className={`inline-block px-3 py-1 rounded font-display font-extrabold text-xs uppercase tracking-wider ${
                tr.status === 'confirmed'
                  ? 'bg-[#C6FF00] text-[#07090E]'
                  : 'bg-[#FF3B30] text-white'
              }`}
            >
              {tr.status === 'confirmed'
                ? posterT.transfers.statusConfirmed
                : posterT.transfers.statusRumor}
            </span>

            <div>
              <h3 className="font-display font-extrabold uppercase text-4xl leading-none text-white">
                {tr.playerName}
              </h3>
              <p className="font-mono-num text-xs text-slate-400 mt-1.5">
                {tr.position} · {tr.age} {posterT.transfers.ageYears} ·{' '}
                <span className="text-[#C6FF00] font-bold">{tr.fee[posterLang]}</span>
              </p>
            </div>

            {/* Club -> Club strip */}
            <div className="p-3.5 rounded-xl bg-[#111520]/90 border border-white/15 flex items-center justify-between gap-2">
              <div className="flex flex-col items-center gap-1.5 flex-1 min-w-0">
                {fromClub && <ClubCrest club={fromClub} size="md" />}
                <span className="text-[11px] font-semibold text-slate-300 truncate max-w-full">
                  {fromClub?.name}
                </span>
              </div>
              <ArrowRight className="w-6 h-6 text-[#C6FF00] shrink-0" aria-hidden="true" />
              <div className="flex flex-col items-center gap-1.5 flex-1 min-w-0">
                {toClub && <ClubCrest club={toClub} size="md" />}
                <span className="text-[11px] font-bold text-white truncate max-w-full">
                  {toClub?.name}
                </span>
              </div>
            </div>

            {/* Reliability Meter */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-400 uppercase font-semibold">
                  {posterT.transfers.reliabilityMeter}
                </span>
                <span className="font-mono-num font-bold text-[#C6FF00]">
                  {tr.reliability}/10
                </span>
              </div>
              <div className="grid grid-cols-10 gap-1">
                {Array.from({ length: 10 }, (_, idx) => (
                  <span
                    key={idx}
                    className={`h-2 rounded-sm ${
                      idx < tr.reliability
                        ? tone === 'high'
                          ? 'bg-[#C6FF00]'
                          : tone === 'medium'
                          ? 'bg-amber-400'
                          : 'bg-slate-500'
                        : 'bg-white/10'
                    }`}
                  />
                ))}
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              {tr.sourceNote[posterLang]}
            </p>
          </div>

          <div className="relative z-10 pt-2 border-t border-white/15 flex items-center justify-between text-[10px] font-mono-num text-slate-400">
            <span>{tr.sourceName}</span>
            <span className="text-[#C6FF00]">@PITCHPULSE</span>
          </div>
        </div>
      );
    }

    // Match Pick Poster
    const pick = item.data;
    const home = CLUBS_BY_ID[pick.homeClubId];
    const away = CLUBS_BY_ID[pick.awayClubId];
    const league = LEAGUES_BY_ID[pick.leagueId];

    return (
      <div className="relative w-full h-full flex flex-col justify-between p-5 bg-[#07090E] overflow-hidden">
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 50% 10%, rgba(198,255,0,0.2), transparent 55%), radial-gradient(circle at 50% 90%, rgba(0,229,255,0.16), transparent 55%)',
          }}
          aria-hidden="true"
        />

        <div className="relative z-10 flex items-center justify-between gap-2">
          <BrandLogo compact />
          <span className="px-2 py-0.5 rounded bg-[#00E5FF]/15 border border-[#00E5FF]/40 font-mono-num text-[10px] font-bold text-[#00E5FF]">
            {posterT.studioModal.posterPickTag}
          </span>
        </div>

        <div className="relative z-10 space-y-4 my-auto py-3">
          <div className="text-center space-y-1">
            <div className="font-mono-num text-[11px] text-slate-400">
              {league?.name[posterLang]} · {pick.kickoff[posterLang]}
            </div>
          </div>

          {/* Matchup */}
          <div className="flex items-center justify-between gap-2 px-2">
            <div className="flex flex-col items-center gap-1.5 flex-1 min-w-0">
              {home && <ClubCrest club={home} size="lg" />}
              <span className="font-display font-extrabold uppercase text-lg text-white text-center leading-tight">
                {home?.name}
              </span>
            </div>
            <span className="font-display font-extrabold text-2xl text-[#C6FF00] shrink-0">
              VS
            </span>
            <div className="flex flex-col items-center gap-1.5 flex-1 min-w-0">
              {away && <ClubCrest club={away} size="lg" />}
              <span className="font-display font-extrabold uppercase text-lg text-white text-center leading-tight">
                {away?.name}
              </span>
            </div>
          </div>

          {/* Probability Bar */}
          <div className="space-y-1.5">
            <div className="flex justify-between font-mono-num text-[11px] font-bold">
              <span className="text-[#C6FF00]">
                {home?.shortName} {pick.probabilities.home}%
              </span>
              <span className="text-slate-300">X {pick.probabilities.draw}%</span>
              <span className="text-[#00E5FF]">
                {away?.shortName} {pick.probabilities.away}%
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full overflow-hidden flex gap-0.5 bg-white/10">
              <div
                className="bg-[#C6FF00]"
                style={{ width: `${pick.probabilities.home}%` }}
              />
              <div
                className="bg-slate-500"
                style={{ width: `${pick.probabilities.draw}%` }}
              />
              <div
                className="bg-[#00E5FF]"
                style={{ width: `${pick.probabilities.away}%` }}
              />
            </div>
          </div>

          {/* Recommended Box */}
          <div className="p-3.5 rounded-xl bg-[#C6FF00]/10 border border-[#C6FF00]/60 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-display font-bold uppercase text-xs tracking-wider text-[#C6FF00]">
                {posterT.stats.recommendedPick}
              </span>
              <span className="inline-flex items-center gap-0.5">
                {Array.from({ length: pick.confidence }, (_, idx) => (
                  <Star
                    key={idx}
                    className="w-3 h-3 text-[#C6FF00] fill-[#C6FF00]"
                    aria-hidden="true"
                  />
                ))}
              </span>
            </div>
            <div className="text-base font-bold text-white leading-snug">
              {pick.recommendedPick[posterLang]}
            </div>
          </div>

          {/* Key stats */}
          <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 font-mono-num text-[10px] text-[#00E5FF]">
            {pick.keyStats[posterLang].map((s, idx) => (
              <span key={s}>
                {idx > 0 ? '· ' : ''}
                {s}
              </span>
            ))}
          </div>
        </div>

        <div className="relative z-10 pt-2 border-t border-white/15 flex items-center justify-between text-[9px] font-mono-num text-slate-400">
          <span>{posterT.studioModal.posterDisclaimer}</span>
          <span className="text-[#C6FF00]">@PITCHPULSE</span>
        </div>
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-md overflow-y-auto"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="studio-modal-title"
    >
      <div
        className="relative w-full max-w-6xl max-h-[92vh] overflow-y-auto rounded-2xl bg-[#111520] border border-white/15 shadow-2xl my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header */}
        <div className="sticky top-0 z-20 px-5 sm:px-7 py-4 bg-[#111520]/95 backdrop-blur-xl border-b border-white/10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[#C6FF00] text-[#07090E] flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2
                id="studio-modal-title"
                className="font-display font-extrabold uppercase text-2xl leading-none text-white truncate"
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

        {/* Two-Column Studio Workspace */}
        <div className="p-5 sm:p-7 grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
          {/* LEFT COLUMN: Controls + Live Graphic Preview */}
          <div className="lg:col-span-5 space-y-4">
            {/* Format + Graphic Language Switchers */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                role="group"
                aria-label={uiT.studioModal.formatLabel}
                className="inline-flex items-center p-1 rounded-xl bg-[#07090E] border border-white/10"
              >
                <button
                  type="button"
                  onClick={() => setFormat('4:5')}
                  aria-pressed={format === '4:5'}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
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
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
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
                {renderPosterContent()}
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: Editable Caption + 15s TikTok Voiceover Script + Actions */}
          <div className="lg:col-span-7 space-y-5">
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
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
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
                className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#C6FF00] hover:bg-[#d6ff3d] text-xs font-extrabold text-[#07090E] transition-colors cursor-pointer whitespace-nowrap shadow-[0_0_24px_-8px_rgba(198,255,0,0.75)]"
              >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>{uiT.studioModal.downloadPngBtn}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
