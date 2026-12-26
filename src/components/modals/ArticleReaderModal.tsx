import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  Bookmark,
  BookOpen,
  Check,
  Clock,
  ExternalLink,
  Eye,
  Link2,
  Loader2,
  Moon,
  RefreshCw,
  Share2,
  ShieldCheck,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import type { Language, NewsArticle, StudioItem } from '../../types/portal';
import type { GroundedSource } from '../../utils/liveDataParser';
import { CLUBS_BY_ID, LEAGUES_BY_ID } from '../../data/catalog';
import { TRANSLATIONS } from '../../data/translations';
import { SocialLinksBar } from '../SocialLinksBar';
import {
  fetchDeepArticleExpansion,
  readDeepArticleCache,
  type DeepArticleExpansion,
} from '../../../services/deepArticleEngine';
import {
  extractQuickSummaryBullets,
  extractStrictTldrBullets,
  readNightReadingPref,
  splitEditorialParagraphs,
  writeNightReadingPref,
} from '../../utils/readerBookmarks';
import {
  articleNeedsTranslation,
  getArticleDisplayBody,
  getArticleDisplaySummary,
  getArticleDisplayTitle,
} from '../../../services/translator';
import { isTransferStoryText } from '../../../services/transferParser';
import { ClubCrest } from '../ClubCrest';
import { MediaFrame } from '../MediaFrame';
import { QuickFanPoll } from '../ui/QuickFanPoll';
import { Shimmer } from '../ui/Skeletons';

export type ReaderMode = 'summary' | 'deep';

export interface ArticleReaderModalProps {
  article: NewsArticle | null;
  lang: Language;
  initialMode?: ReaderMode;
  isTranslating?: boolean;
  isBookmarked?: boolean;
  isAdminAuthenticated?: boolean;
  onToggleBookmark?: (article: NewsArticle) => void;
  onCopyArticleShare?: (article: NewsArticle) => Promise<boolean> | void;
  onCopyDirectLink?: (article: NewsArticle) => Promise<boolean> | void;
  onOpenSocialPack?: (article: NewsArticle) => void;
  onClose: () => void;
  onOpenStudio: (item: StudioItem) => void;
  onArticleEnhanced?: (updated: NewsArticle) => void;
}

export function ArticleReaderModal({
  article,
  lang,
  initialMode = 'summary',
  isTranslating = false,
  isBookmarked = false,
  isAdminAuthenticated = false,
  onToggleBookmark,
  onCopyArticleShare,
  onCopyDirectLink,
  onOpenSocialPack,
  onClose,
  onOpenStudio,
}: ArticleReaderModalProps) {
  const t = TRANSLATIONS[lang];
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const [mode, setMode] = useState<ReaderMode>(initialMode);
  const [readProgress, setReadProgress] = useState(0);
  const [nightMode, setNightMode] = useState<boolean>(() => readNightReadingPref());

  // Optional on-demand AI journalistic rewrite (ONLY runs on explicit button click)
  const [deepExpansion, setDeepExpansion] = useState<DeepArticleExpansion | null>(null);
  const [isExpandingDeep, setIsExpandingDeep] = useState(false);
  const [deepError, setDeepError] = useState<string | null>(null);
  const [loadedFromCache, setLoadedFromCache] = useState(false);
  const [justCopied, setJustCopied] = useState(false);
  const [justCopiedLink, setJustCopiedLink] = useState(false);

  const league = article ? LEAGUES_BY_ID[article.leagueId] : undefined;

  const handleToggleNightMode = useCallback(() => {
    setNightMode((prev) => {
      const next = !prev;
      writeNightReadingPref(next);
      return next;
    });
  }, []);

  const triggerEditorialRewrite = useCallback(
    async (targetArticle: NewsArticle, targetLang: Language, forceRefresh = false) => {
      const cached = !forceRefresh
        ? readDeepArticleCache(targetArticle.id, targetLang)
        : null;
      if (cached) {
        setDeepExpansion(cached);
        setLoadedFromCache(true);
        setDeepError(null);
        setIsExpandingDeep(false);
        setMode('deep');
        return;
      }

      setIsExpandingDeep(true);
      setDeepError(null);
      setLoadedFromCache(false);
      setMode('deep');
      try {
        const leagueLabel = LEAGUES_BY_ID[targetArticle.leagueId]?.name[targetLang];
        const expanded = await fetchDeepArticleExpansion(
          targetArticle,
          targetLang,
          leagueLabel,
          forceRefresh
        );
        setDeepExpansion(expanded);
        setLoadedFromCache(false);
      } catch (err) {
        setDeepError(
          err instanceof Error
            ? err.message
            : targetLang === 'pl'
              ? 'Nie udało się przepisać artykułu w stylu dziennikarskim.'
              : 'Unable to craft the editorial rewrite right now.'
        );
      } finally {
        setIsExpandingDeep(false);
      }
    },
    []
  );

  // Reset modal state on article or language change — ZERO automatic Gemini calls!
  useEffect(() => {
    if (!article) return;
    setMode(initialMode);
    setReadProgress(0);
    setDeepError(null);
    setJustCopied(false);
    setJustCopiedLink(false);

    const cached = readDeepArticleCache(article.id, lang);
    setDeepExpansion(cached);
    setLoadedFromCache(Boolean(cached));
    setIsExpandingDeep(false);

    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [article?.id, lang, initialMode]);

  // Escape key & body scroll lock
  useEffect(() => {
    if (!article) return;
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
  }, [article, onClose]);

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const maxScroll = el.scrollHeight - el.clientHeight;
    if (maxScroll <= 0) {
      setReadProgress(0);
      return;
    }
    const pct = Math.min(100, Math.max(0, Math.round((el.scrollTop / maxScroll) * 100)));
    setReadProgress(pct);
  };

  return (
    <AnimatePresence>
      {article && (() => {
        const clubs = article.clubIds.map((id) => CLUBS_BY_ID[id]).filter(Boolean);
        const primaryClub = clubs[0] ?? null;

        // Pure zero-token 3-bullet extraction from translated RSS text
        const summaryBullets = extractQuickSummaryBullets(article, lang);
        const strictTldrBullets = extractStrictTldrBullets(article, lang);
        const fullTranslatedProse = (
          getArticleDisplayBody(article, lang) ||
          getArticleDisplaySummary(article, lang)
        ).trim();
        const editorialParagraphs = splitEditorialParagraphs(fullTranslatedProse);
        const isArticlePendingPl =
          lang === 'pl' &&
          isTranslating &&
          articleNeedsTranslation(article, 'pl');
        const hasValidSourceUrl = Boolean(
          article.sourceUrl && /^https?:\/\//i.test(article.sourceUrl)
        );

        const sourcePillMap = new Map<string, GroundedSource>();
        if (hasValidSourceUrl) {
          sourcePillMap.set(article.sourceUrl, {
            title: article.sourceHandle
              ? `${article.sourceName} (${article.sourceHandle})`
              : article.sourceName,
            url: article.sourceUrl,
          });
        }
        for (const src of deepExpansion?.verifiedSources ?? []) {
          if (src?.url && !sourcePillMap.has(src.url)) {
            sourcePillMap.set(src.url, src);
          }
        }
        const verifiedSources = Array.from(sourcePillMap.values());

        const displayHeadline =
          mode === 'deep' && deepExpansion?.headline
            ? deepExpansion.headline
            : getArticleDisplayTitle(article, lang);

        // Palette tokens — Warm Sepia-Obsidian (#12110E / #E6DFD3 / 18px) when Night Mode is ON
        const sheetClasses = nightMode
          ? 'bg-[#12110E] text-[#E6DFD3] border-[#E6DFD3]/[0.12] shadow-[0_40px_100px_-24px_rgba(0,0,0,0.96),inset_0_1px_0_rgba(230,223,211,0.12)]'
          : 'bg-white/95 dark:bg-[#12131A]/95 text-[#1D1D1F] dark:text-[#F5F5F7] border-black/[0.08] dark:border-white/[0.12] shadow-[0_36px_90px_-24px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.9)] dark:shadow-[0_40px_100px_-24px_rgba(0,0,0,0.94),inset_0_1px_0_rgba(255,255,255,0.14)]';

        const topBarClasses = nightMode
          ? 'bg-[#12110E]/92 border-[#E6DFD3]/[0.10]'
          : 'bg-white/88 dark:bg-[#12131A]/88 border-black/[0.06] dark:border-white/[0.08]';

        const headlineClasses = nightMode
          ? 'text-[#F2ECE0]'
          : 'text-[#1D1D1F] dark:text-[#F5F5F7]';

        const bodyProseClasses = nightMode
          ? 'text-[18px] leading-[1.82] text-[#E6DFD3]'
          : 'text-[16px] sm:text-[16.5px] leading-[1.78] text-[#2C2C2E] dark:text-[#D8D8DE]';

        const mutedTextClasses = nightMode
          ? 'text-[#B5AC9D]'
          : 'text-[#6E6E73] dark:text-[#98989D]';

        const cardSurfaceClasses = nightMode
          ? 'bg-[#1C1A15] border-[#E6DFD3]/[0.10]'
          : 'bg-[#F5F5F7]/90 dark:bg-white/[0.045] border-black/[0.06] dark:border-white/[0.09]';

        const dividerClasses = nightMode
          ? 'border-[#E6DFD3]/[0.10]'
          : 'border-black/[0.06] dark:border-white/[0.08]';

        const heroFadeClasses = nightMode
          ? 'from-[#12110E] via-[#12110E]/20 to-black/30'
          : 'from-white via-transparent to-black/25 dark:from-[#12131A] dark:via-transparent dark:to-black/35';

        return (
          <motion.div
            key="article-reader-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            className="fixed inset-0 z-[75] flex items-end sm:items-center justify-center p-0 sm:p-6 bg-black/58 dark:bg-black/80 backdrop-blur-xl"
            onClick={onClose}
            data-testid="article-reader-modal"
            data-night-reading={nightMode ? 'true' : 'false'}
            role="dialog"
            aria-modal="true"
            aria-labelledby="article-modal-title"
          >
            <motion.div
              key={`article-reader-sheet-${article.id}`}
              data-testid="article-reader-sheet"
              initial={{ opacity: 0, scale: 0.975, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.975, y: 10 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className={`relative w-full max-w-[calc(100vw-24px)] sm:max-w-3xl max-h-[90dvh] flex flex-col overflow-hidden rounded-[26px] sm:rounded-[30px] backdrop-blur-2xl border transition-colors duration-150 will-change-transform ${sheetClasses}`}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Top-Edge Razor-Thin (2px) Glowing Sapphire Reading Progress Bar */}
              <div
                className={`absolute top-0 inset-x-0 h-[2px] z-40 ${
                  nightMode ? 'bg-[#E6DFD3]/[0.08]' : 'bg-black/[0.05] dark:bg-white/[0.07]'
                }`}
                aria-hidden="true"
              >
                <div
                  data-testid="reading-progress-bar"
                  className={`h-full rounded-r-full transition-[width] duration-150 ease-out ${
                    nightMode
                      ? 'bg-gradient-to-r from-[#D9A760] via-[#E6C792] to-[#F5E6CC] shadow-[0_0_10px_rgba(217,167,96,0.75)]'
                      : 'bg-gradient-to-r from-[#0A84FF] via-[#5AC8FA] to-[#0A84FF] shadow-[0_0_12px_rgba(10,132,255,0.85)]'
                  }`}
                  style={{ width: `${readProgress}%` }}
                />
              </div>

              {/* Mobile iOS Bottom-Sheet Drag Handle */}
              <div
                className="sm:hidden flex justify-center pt-2.5 pb-0.5 shrink-0"
                aria-hidden="true"
              >
                <span
                  data-testid="sheet-drag-handle"
                  className={`w-10 h-1 rounded-full ${
                    nightMode ? 'bg-[#E6DFD3]/25' : 'bg-black/20 dark:bg-white/20'
                  }`}
                />
              </div>

              {/* Sticky Apple News+ Reader Header: Source · Night Reading Mode · Bookmark · Close */}
              <div
                className={`relative z-30 flex items-center justify-between gap-2 px-4 sm:px-6 h-14 border-b backdrop-blur-2xl shrink-0 transition-colors duration-300 ${topBarClasses}`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {primaryClub && <ClubCrest club={primaryClub} size="xs" />}
                  <span
                    className={`text-xs font-semibold truncate ${
                      nightMode ? 'text-[#E6DFD3]' : 'text-[#1D1D1F] dark:text-[#F5F5F7]'
                    }`}
                  >
                    {article.sourceName}
                  </span>
                  {article.sourceTier && (
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                        article.sourceTier === 1
                          ? nightMode
                            ? 'bg-[#D9A760]/18 border border-[#D9A760]/40 text-[#E6C792]'
                            : 'bg-[#FFB340]/20 border border-[#FFB340]/45 text-[#7A4B00] dark:text-[#FFB340]'
                          : nightMode
                            ? 'bg-[#E6DFD3]/10 border border-[#E6DFD3]/20 text-[#E6DFD3]'
                            : 'bg-[#0A84FF]/14 border border-[#0A84FF]/30 text-[#0066CC] dark:text-[#5AC8FA]'
                      }`}
                    >
                      {article.sourceTier === 1 ? (
                        <Award className="w-2.5 h-2.5" aria-hidden="true" />
                      ) : (
                        <ShieldCheck className="w-2.5 h-2.5" aria-hidden="true" />
                      )}
                      <span>TIER {article.sourceTier}</span>
                    </span>
                  )}
                  {isArticlePendingPl && (
                    <span
                      data-testid="translating-pill"
                      className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#0A84FF]/14 border border-[#0A84FF]/30 text-[10px] font-semibold text-[#0066CC] dark:text-[#5AC8FA] animate-pulse shrink-0"
                    >
                      Tłumaczenie...
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {/* Admin-only 1-Click Social Pack trigger (hidden for regular visitors) */}
                  {isAdminAuthenticated && onOpenSocialPack && (
                    <button
                      type="button"
                      data-testid="reader-social-pack-btn"
                      onClick={() => onOpenSocialPack(article)}
                      title="Paczka IG / TT"
                      className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full text-xs font-bold border border-[#0A84FF]/45 bg-[#0A84FF] hover:bg-[#2997FF] text-white transition-all active:scale-95 cursor-pointer whitespace-nowrap shrink-0 shadow-[0_6px_16px_-6px_rgba(10,132,255,0.8)]"
                    >
                      <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Paczka IG / TT</span>
                    </button>
                  )}

                  {/* "Tryb wieczorny" (Night Reading Comfort Toggle) */}
                  <button
                    type="button"
                    data-testid="night-reading-toggle"
                    aria-pressed={nightMode}
                    title={
                      nightMode
                        ? t.articleModal.nightModeOnTooltip
                        : t.articleModal.nightModeOffTooltip
                    }
                    onClick={handleToggleNightMode}
                    className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-full text-xs font-semibold border transition-all active:scale-95 cursor-pointer whitespace-nowrap ${
                      nightMode
                        ? 'bg-[#D9A760]/20 border-[#D9A760]/45 text-[#F2D39F] shadow-[0_4px_14px_-4px_rgba(217,167,96,0.45)]'
                        : 'bg-black/[0.045] hover:bg-black/[0.085] dark:bg-white/[0.07] dark:hover:bg-white/[0.13] border-black/[0.06] dark:border-white/[0.10] text-[#1D1D1F] dark:text-[#F5F5F7]'
                    }`}
                  >
                    {nightMode ? (
                      <Eye className="w-3.5 h-3.5 text-[#F2D39F] shrink-0" aria-hidden="true" />
                    ) : (
                      <Moon className="w-3.5 h-3.5 text-[#0A84FF] shrink-0" aria-hidden="true" />
                    )}
                    <span className="hidden sm:inline">{t.articleModal.nightModeLabel}</span>
                  </button>

                  {/* One-Click Direct "?article=" Link Copy Button */}
                  {onCopyDirectLink && (
                    <button
                      type="button"
                      data-testid="reader-copy-link-btn"
                      aria-label={lang === 'pl' ? 'Kopiuj link' : 'Copy link'}
                      title={lang === 'pl' ? 'Kopiuj link' : 'Copy link'}
                      onClick={() => {
                        void Promise.resolve(onCopyDirectLink(article)).then(() => {
                          setJustCopiedLink(true);
                          window.setTimeout(() => setJustCopiedLink(false), 1800);
                        });
                      }}
                      className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-full text-xs font-semibold border transition-all active:scale-95 cursor-pointer whitespace-nowrap shrink-0 ${
                        justCopiedLink
                          ? 'bg-[#30D158]/20 border-[#30D158]/50 text-[#1C8D3E] dark:text-[#30D158]'
                          : nightMode
                            ? 'bg-[#E6DFD3]/[0.07] hover:bg-[#E6DFD3]/[0.13] border-[#E6DFD3]/[0.12] text-[#E6DFD3]'
                            : 'bg-black/[0.045] hover:bg-black/[0.09] dark:bg-white/[0.07] dark:hover:bg-white/[0.14] border-black/[0.06] dark:border-white/[0.10] text-[#1D1D1F] dark:text-[#F5F5F7]'
                      }`}
                    >
                      {justCopiedLink ? (
                        <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      ) : (
                        <Link2
                          className={`w-3.5 h-3.5 shrink-0 ${
                            nightMode ? 'text-[#E6C792]' : 'text-[#0A84FF]'
                          }`}
                          aria-hidden="true"
                        />
                      )}
                      <span className="hidden md:inline">
                        {justCopiedLink
                          ? t.shareCopy.copiedShort
                          : lang === 'pl'
                            ? 'Kopiuj link'
                            : 'Copy link'}
                      </span>
                    </button>
                  )}

                  {/* One-Click "Kopiuj skrót i link" Share Pill */}
                  {onCopyArticleShare && (
                    <button
                      type="button"
                      data-testid="reader-copy-share-btn"
                      aria-label={`${t.shareCopy.copyArticleBtn}: ${article.title[lang]}`}
                      title={t.shareCopy.copyArticleBtn}
                      onClick={() => {
                        void Promise.resolve(onCopyArticleShare(article)).then(() => {
                          setJustCopied(true);
                          window.setTimeout(() => setJustCopied(false), 1800);
                        });
                      }}
                      className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-full text-xs font-semibold border transition-all active:scale-95 cursor-pointer whitespace-nowrap shrink-0 ${
                        justCopied
                          ? 'bg-[#30D158]/20 border-[#30D158]/50 text-[#1C8D3E] dark:text-[#30D158]'
                          : nightMode
                            ? 'bg-[#E6DFD3]/[0.07] hover:bg-[#E6DFD3]/[0.13] border-[#E6DFD3]/[0.12] text-[#E6DFD3]'
                            : 'bg-black/[0.045] hover:bg-black/[0.09] dark:bg-white/[0.07] dark:hover:bg-white/[0.14] border-black/[0.06] dark:border-white/[0.10] text-[#1D1D1F] dark:text-[#F5F5F7]'
                      }`}
                    >
                      {justCopied ? (
                        <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      ) : (
                        <Share2
                          className={`w-3.5 h-3.5 shrink-0 ${
                            nightMode ? 'text-[#E6C792]' : 'text-[#0A84FF]'
                          }`}
                          aria-hidden="true"
                        />
                      )}
                      <span className="hidden md:inline">
                        {justCopied ? t.shareCopy.copiedShort : t.shareCopy.copyArticleBtn}
                      </span>
                    </button>
                  )}

                  {/* Save for Later Ribbon inside Reader */}
                  {onToggleBookmark && (
                    <button
                      type="button"
                      data-testid="reader-bookmark-btn"
                      aria-pressed={isBookmarked}
                      aria-label={
                        isBookmarked ? t.bookmarks.unsaveAria : t.bookmarks.saveAria
                      }
                      title={
                        isBookmarked ? t.bookmarks.unsaveAria : t.bookmarks.saveAria
                      }
                      onClick={() => onToggleBookmark(article)}
                      className={`w-9 h-9 rounded-full flex items-center justify-center border transition-all active:scale-95 cursor-pointer shrink-0 ${
                        isBookmarked
                          ? nightMode
                            ? 'bg-[#D9A760]/22 border-[#D9A760]/45 text-[#F2D39F]'
                            : 'bg-[#FFB340]/18 border-[#FFB340]/45 text-[#9A5B00] dark:text-[#FFB340]'
                          : nightMode
                            ? 'bg-[#E6DFD3]/[0.07] hover:bg-[#E6DFD3]/[0.13] border-[#E6DFD3]/[0.12] text-[#E6DFD3]'
                            : 'bg-black/[0.045] hover:bg-black/[0.09] dark:bg-white/[0.07] dark:hover:bg-white/[0.14] border-black/[0.06] dark:border-white/[0.10] text-[#1D1D1F] dark:text-[#F5F5F7]'
                      }`}
                    >
                      <Bookmark
                        className={`w-4 h-4 ${isBookmarked ? 'fill-current' : ''}`}
                        aria-hidden="true"
                      />
                    </button>
                  )}

                  {/* Close Button */}
                  <button
                    type="button"
                    data-testid="article-reader-close"
                    onClick={onClose}
                    aria-label={t.articleModal.close}
                    className={`w-9 h-9 rounded-full flex items-center justify-center border transition-colors cursor-pointer shrink-0 ${
                      nightMode
                        ? 'bg-[#E6DFD3]/[0.08] hover:bg-[#E6DFD3]/[0.16] border-[#E6DFD3]/[0.14] text-[#E6DFD3]'
                        : 'bg-black/[0.05] hover:bg-black/[0.10] dark:bg-white/[0.08] dark:hover:bg-white/[0.16] border-black/[0.06] dark:border-white/[0.10] text-[#1D1D1F] dark:text-[#F5F5F7]'
                    }`}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Scrollable Editorial Reading Sheet */}
              <div
                ref={scrollContainerRef}
                data-testid="reader-scroll-container"
                onScroll={handleScroll}
                className="flex-1 overflow-y-auto overflow-x-hidden overscroll-contain pb-safe"
              >
                {/* Hero Media */}
                <div className="aspect-video w-full relative overflow-hidden bg-[#050507]">
                  <MediaFrame
                    src={article.imageUrl}
                    alt={article.imageAlt[lang]}
                    useTacticalVisual={article.useTacticalVisual}
                    leagueId={article.leagueId}
                    leagueLabel={league?.name[lang]}
                    club={primaryClub}
                    tacticalLabel={article.sourceName}
                    tacticalMetric={article.sourceTier === 1 ? 'TIER 1' : 'LIVE'}
                    priority
                    className="w-full h-full"
                  />
                  <div
                    className={`absolute inset-0 bg-gradient-to-t ${heroFadeClasses}`}
                    aria-hidden="true"
                  />
                </div>

                {/* Generous Editorial Margins Container */}
                <div className="px-6 sm:px-10 pb-10 pt-2 space-y-6 -mt-8 relative z-10 min-w-0">
                  {/* Metadata Row */}
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs font-semibold">
                    <span className={nightMode ? 'text-[#E6C792]' : 'text-[#0A84FF]'}>
                      {league?.name[lang]}
                    </span>
                    <span className="opacity-35" aria-hidden="true">
                      ·
                    </span>
                    <span className={`font-mono-num ${mutedTextClasses}`}>
                      {article.publishedAgo[lang]}
                    </span>
                    {article.sourceHandle && (
                      <>
                        <span className="opacity-35" aria-hidden="true">
                          ·
                        </span>
                        <span
                          className={`font-mono-num ${
                            nightMode ? 'text-[#D9A760]' : 'text-[#0A84FF]'
                          }`}
                        >
                          {article.sourceHandle}
                        </span>
                      </>
                    )}
                    <span className="opacity-35" aria-hidden="true">
                      ·
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 font-mono-num ${mutedTextClasses}`}
                    >
                      <Clock className="w-3 h-3" aria-hidden="true" />
                      {deepExpansion?.readingMinutes ?? article.readingMinutes ?? 2} min
                    </span>
                    {clubs.map((club) => (
                      <span
                        key={club.id}
                        className={`inline-flex items-center gap-1.5 ${
                          nightMode ? 'text-[#E6DFD3]' : 'text-[#1D1D1F] dark:text-[#E4E4E7]'
                        }`}
                      >
                        <ClubCrest club={club} size="xs" />
                        <span>{club.name}</span>
                      </span>
                    ))}
                  </div>

                  {/* Magazine Headline */}
                  <h2
                    id="article-modal-title"
                    className={`font-display font-extrabold text-2xl sm:text-[34px] leading-[1.1] tracking-[-0.028em] text-balance break-words ${headlineClasses}`}
                  >
                    {displayHeadline}
                  </h2>

                  {/* Dual-Mode Segmented Apple Switch right below headline */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div
                      role="tablist"
                      aria-label={t.articleModal.readerModeLabel}
                      className={`inline-flex p-1 rounded-[16px] border self-start ${
                        nightMode
                          ? 'bg-[#1C1A15] border-[#E6DFD3]/[0.12]'
                          : 'bg-black/[0.05] dark:bg-white/[0.06] border-black/[0.06] dark:border-white/[0.09]'
                      }`}
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={mode === 'summary'}
                        data-testid="reader-mode-summary"
                        onClick={() => setMode('summary')}
                        className={`relative px-3.5 sm:px-4 py-2 rounded-[12px] text-xs font-semibold transition-all cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
                          mode === 'summary'
                            ? nightMode
                              ? 'bg-[#D9A760] text-[#12110E] shadow-sm'
                              : 'bg-[#0A84FF] text-white shadow-[0_6px_16px_-6px_rgba(10,132,255,0.75)]'
                            : nightMode
                              ? 'text-[#B5AC9D] hover:text-[#F2ECE0]'
                              : 'text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
                        }`}
                      >
                        <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{t.articleModal.tabQuickSummary}</span>
                      </button>

                      <button
                        type="button"
                        role="tab"
                        aria-selected={mode === 'deep'}
                        data-testid="reader-mode-deep"
                        onClick={() => setMode('deep')}
                        className={`relative px-3.5 sm:px-4 py-2 rounded-[12px] text-xs font-semibold transition-all cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
                          mode === 'deep'
                            ? nightMode
                              ? 'bg-[#D9A760] text-[#12110E] shadow-sm'
                              : 'bg-[#0A84FF] text-white shadow-[0_6px_16px_-6px_rgba(10,132,255,0.75)]'
                            : nightMode
                              ? 'text-[#B5AC9D] hover:text-[#F2ECE0]'
                              : 'text-[#515154] dark:text-[#A1A1AA] hover:text-[#1D1D1F] dark:hover:text-white'
                        }`}
                      >
                        <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{t.articleModal.tabFullDeepDive}</span>
                      </button>
                    </div>

                    {loadedFromCache && deepExpansion && (
                      <span
                        className={`font-mono-num text-[11px] font-semibold ${
                          nightMode ? 'text-[#D9A760]' : 'text-[#30D158]'
                        }`}
                      >
                        {t.articleModal.aiEditorialBadge} · {t.articleModal.cachedLocallyBadge}
                      </span>
                    )}
                  </div>

                  {/* MODE 1: SZYBKI SKRÓT (10s) / QUICK SUMMARY — 100% ZERO-TOKEN PURE TEXT SPLITTING */}
                  {mode === 'summary' && (
                    <div data-testid="reader-summary-panel" className="space-y-5">
                      <div className={`rounded-[22px] border p-5 sm:p-6 space-y-4 ${cardSurfaceClasses}`}>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3
                            className={`font-display font-bold text-xs uppercase tracking-[0.08em] ${
                              nightMode ? 'text-[#E6C792]' : 'text-[#9A5B00] dark:text-[#FFB340]'
                            }`}
                          >
                            {t.articleModal.tabQuickSummary}
                          </h3>
                          <span className={`text-[11px] font-medium ${mutedTextClasses}`}>
                            {t.articleModal.zeroTokenHint}
                          </span>
                        </div>

                        <ul data-testid="reader-quick-bullets" className="space-y-3.5">
                          {summaryBullets.map((point, idx) => (
                            <li
                              key={`${idx}-${point.slice(0, 24)}`}
                              className={`flex items-start gap-3 ${bodyProseClasses}`}
                            >
                              <span
                                className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-1 ${
                                  nightMode
                                    ? 'bg-[#D9A760]/18 text-[#E6C792]'
                                    : 'bg-[#30D158]/16 text-[#1C8D3E] dark:text-[#30D158]'
                                }`}
                              >
                                <Check className="w-3 h-3" aria-hidden="true" />
                              </span>
                              <span className="min-w-0 break-words">{point}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      {/* Source Tier + Original Source URL + Jump to Full Story */}
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => setMode('deep')}
                          className={`inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                            nightMode
                              ? 'bg-[#D9A760]/18 hover:bg-[#D9A760] border border-[#D9A760]/40 text-[#F2D39F] hover:text-[#12110E]'
                              : 'bg-[#0A84FF]/14 hover:bg-[#0A84FF] border border-[#0A84FF]/30 text-[#0066CC] dark:text-[#5AC8FA] hover:text-white'
                          }`}
                        >
                          <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{t.articleModal.jumpToDeepBtn}</span>
                          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>

                        {hasValidSourceUrl && (
                          <a
                            href={article.sourceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            data-testid="summary-original-source-link"
                            className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full border text-xs font-semibold transition-colors ${
                              nightMode
                                ? 'bg-[#1C1A15] hover:bg-[#26231C] border-[#E6DFD3]/15 text-[#E6DFD3]'
                                : 'bg-black/[0.04] hover:bg-black/[0.08] dark:bg-white/[0.06] dark:hover:bg-white/[0.12] border-black/[0.07] dark:border-white/[0.10] text-[#1D1D1F] dark:text-[#F5F5F7]'
                            }`}
                          >
                            <span>
                              {t.articleModal.readOriginalBtn} ({article.sourceName})
                            </span>
                            <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          </a>
                        )}
                      </div>
                    </div>
                  )}

                  {/* MODE 2: PEŁNY ARTYKUŁ / FULL STORY — COMPLETE TRANSLATED RSS TEXT (ZERO TOKENS BY DEFAULT) */}
                  {mode === 'deep' && (
                    <div data-testid="reader-deep-panel" className="space-y-6">
                      {isExpandingDeep && (
                        <div
                          data-testid="deep-article-loading"
                          aria-busy="true"
                          aria-label={t.articleModal.deepLoadingTitle}
                          className={`rounded-[22px] border p-6 space-y-5 ${cardSurfaceClasses}`}
                        >
                          <span className="sr-only">{t.articleModal.deepLoadingTitle}</span>
                          <div className="flex items-center justify-between gap-3">
                            <Shimmer className="h-3.5 w-48 rounded-full" />
                            <Shimmer className="h-5 w-20 rounded-full" />
                          </div>
                          {[0, 1, 2].map((idx) => (
                            <div key={idx} className="space-y-2.5">
                              <Shimmer className="h-4 w-44 rounded-lg" />
                              <Shimmer className="h-3.5 w-full rounded-lg" />
                              <Shimmer className="h-3.5 w-11/12 rounded-lg" />
                              <Shimmer className="h-3.5 w-3/4 rounded-lg" />
                            </div>
                          ))}
                        </div>
                      )}

                      {deepError && !isExpandingDeep && (
                        <div
                          role="alert"
                          className="rounded-[20px] bg-[#FF375F]/[0.10] border border-[#FF375F]/35 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="flex items-start gap-2.5 text-xs text-[#D70039] dark:text-[#FF6482] min-w-0">
                            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                            <span className="leading-relaxed break-words">{deepError}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => void triggerEditorialRewrite(article, lang, true)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#0A84FF] hover:bg-[#0071E3] text-white text-xs font-semibold transition-colors cursor-pointer shrink-0 self-start sm:self-auto"
                          >
                            <RefreshCw className="w-3 h-3" aria-hidden="true" />
                            <span>{t.articleModal.retryDeepBtn}</span>
                          </button>
                        </div>
                      )}

                      {/* If user explicitly generated & cached an AI Editorial Rewrite, render its 4 magazine sections */}
                      {deepExpansion && !isExpandingDeep ? (
                        <div className="space-y-6">
                          <div
                            className={`rounded-[20px] border px-5 py-4 ${
                              nightMode
                                ? 'bg-[#D9A760]/[0.10] border-[#D9A760]/30'
                                : 'bg-[#FFB340]/[0.10] dark:bg-[#FFB340]/[0.08] border-[#FFB340]/30'
                            }`}
                          >
                            <div
                              className={`text-[11px] font-bold uppercase tracking-[0.08em] ${
                                nightMode ? 'text-[#E6C792]' : 'text-[#7A4B00] dark:text-[#FFB340]'
                              }`}
                            >
                              {t.articleModal.verdictLabel}
                            </div>
                            <p className={`font-semibold mt-1 ${bodyProseClasses}`}>
                              {deepExpansion.bottomLineVerdict}
                            </p>
                          </div>

                          <div className="space-y-6">
                            {deepExpansion.sections.map((section, idx) => (
                              <section
                                key={section.id}
                                data-testid={`deep-section-${section.id}`}
                                className={`space-y-2.5 pb-5 border-b last:border-b-0 last:pb-0 ${dividerClasses}`}
                              >
                                <div className="flex items-center gap-2.5">
                                  <span
                                    className={`font-mono-num text-[11px] font-bold px-2 py-0.5 rounded-full ${
                                      nightMode
                                        ? 'bg-[#D9A760]/18 text-[#E6C792]'
                                        : 'bg-[#0A84FF]/14 text-[#0A84FF]'
                                    }`}
                                  >
                                    0{idx + 1}
                                  </span>
                                  <h3
                                    className={`font-display font-bold text-lg sm:text-xl tracking-[-0.02em] ${headlineClasses}`}
                                  >
                                    {section.heading}
                                  </h3>
                                </div>
                                <p className={`break-words ${bodyProseClasses}`}>
                                  {section.body}
                                </p>
                              </section>
                            ))}
                          </div>
                        </div>
                      ) : (
                        !isExpandingDeep && (
                          /* Default Zero-Token Full Story: Complete Translated RSS Article Typography */
                          <article
                            data-testid="reader-full-translated-body"
                            className="space-y-5 max-w-[68ch]"
                          >
                            {strictTldrBullets.length >= 2 && (
                              <div
                                data-testid="reader-tldr-15s-box"
                                className={`rounded-[20px] border p-4 sm:p-5 space-y-3 backdrop-blur-xl ${cardSurfaceClasses}`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span
                                    className={`inline-flex items-center gap-1.5 font-display font-bold text-[11px] uppercase tracking-[0.08em] ${
                                      nightMode
                                        ? 'text-[#E6C792]'
                                        : 'text-[#0066CC] dark:text-[#5AC8FA]'
                                    }`}
                                  >
                                    <Zap className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                    <span>
                                      {lang === 'pl' ? 'W skrócie (15 sek.)' : 'In brief (15 sec)'}
                                    </span>
                                  </span>
                                  <span
                                    className={`font-mono-num text-[10px] font-semibold ${mutedTextClasses}`}
                                  >
                                    {strictTldrBullets.length}{' '}
                                    {lang === 'pl'
                                      ? strictTldrBullets.length === 2
                                        ? 'punkty'
                                        : 'punkty'
                                      : 'points'}
                                  </span>
                                </div>
                                <ul className="space-y-2.5">
                                  {strictTldrBullets.map((bullet, bIdx) => (
                                    <li
                                      key={`tldr-${bIdx}-${bullet.slice(0, 20)}`}
                                      className={`flex items-start gap-2.5 text-[13.5px] sm:text-[14px] leading-[1.55] ${
                                        nightMode
                                          ? 'text-[#E6DFD3]'
                                          : 'text-[#1D1D1F] dark:text-[#E4E4E7]'
                                      }`}
                                    >
                                      <span
                                        aria-hidden="true"
                                        className={`w-1.5 h-1.5 rounded-full mt-2 shrink-0 ${
                                          nightMode ? 'bg-[#D9A760]' : 'bg-[#0A84FF]'
                                        }`}
                                      />
                                      <span className="min-w-0 break-words">{bullet}</span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}

                            {editorialParagraphs.map((paragraph, idx) => (
                              <p
                                key={`${article.id}-p-${idx}`}
                                className={`break-words ${bodyProseClasses} ${
                                  idx === 0 ? 'font-medium' : ''
                                }`}
                              >
                                {paragraph}
                              </p>
                            ))}

                            {/* Prominent Button to Read Original Source */}
                            {hasValidSourceUrl && (
                              <div className="pt-2">
                                <a
                                  href={article.sourceUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  data-testid="full-story-original-source-btn"
                                  className={`inline-flex items-center gap-2 px-5 py-3 rounded-full text-sm font-semibold transition-all ${
                                    nightMode
                                      ? 'bg-[#D9A760] hover:bg-[#E6C792] text-[#12110E]'
                                      : 'bg-[#0A84FF] hover:bg-[#0071E3] text-white shadow-[0_8px_22px_-8px_rgba(10,132,255,0.75)]'
                                  }`}
                                >
                                  <span>
                                    {t.articleModal.readOriginalBtn} · {article.sourceName}
                                  </span>
                                  <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
                                </a>
                              </div>
                            )}
                          </article>
                        )
                      )}
                    </div>
                  )}

                  {/* Bottom Editorial Action Zone: Transfer Fan Poll + Verified Sources + ONE Optional On-Demand AI Journalistic Rewrite + Studio */}
                  <div className={`pt-6 border-t space-y-5 ${dividerClasses}`}>
                    {/* 1-Click Fan Sentiment Poll — strictly for transfer articles */}
                    {(article.category === 'transfer' ||
                      isTransferStoryText(
                        article.titlePl || article.title.pl || article.title.en,
                        article.summaryPl || article.summary.pl || article.summary.en,
                        article.sourceName,
                        article.sourceUrl
                      )) && (
                      <QuickFanPoll
                        pollId={`transfer:${article.id}`}
                        title={
                          lang === 'pl'
                            ? 'Co sądzisz o tym ruchu?'
                            : 'What do you think of this move?'
                        }
                        lang={lang}
                        nightMode={nightMode}
                        testId="article-transfer-fan-poll"
                        options={[
                          {
                            id: 'hit',
                            label:
                              lang === 'pl'
                                ? '🔥 Hit transferowy'
                                : '🔥 Transfer Hit',
                            color: '#10B981',
                          },
                          {
                            id: 'kit',
                            label:
                              lang === 'pl'
                                ? '❄️ Kit / Ryzyko'
                                : '❄️ Flop / Risk',
                            color: '#F43F5E',
                          },
                        ]}
                      />
                    )}

                    {/* ONE Optional On-Demand AI Rewrite Button (strictly user-triggered, cached in localStorage) */}
                    <div
                      className={`rounded-[20px] border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${cardSurfaceClasses}`}
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div
                          className={`text-xs font-bold ${
                            nightMode ? 'text-[#E6C792]' : 'text-[#9A5B00] dark:text-[#FFB340]'
                          }`}
                        >
                          {deepExpansion
                            ? t.articleModal.aiEditorialBadge
                            : 'Gemini Editorial Studio'}
                        </div>
                        <p className={`text-xs ${mutedTextClasses}`}>
                          {lang === 'pl'
                            ? 'Opcjonalne rozwinięcie w 4 sekcjach dziennikarskich — uruchamiane wyłącznie na kliknięcie i zapisywane lokalnie.'
                            : 'Optional 4-section long-form editorial rewrite — runs only when clicked and caches locally.'}
                        </p>
                      </div>

                      <button
                        type="button"
                        data-testid="ai-editorial-rewrite-btn"
                        disabled={isExpandingDeep}
                        onClick={() =>
                          void triggerEditorialRewrite(
                            article,
                            lang,
                            Boolean(deepExpansion)
                          )
                        }
                        className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full text-xs font-semibold transition-all active:scale-[0.98] disabled:opacity-60 cursor-pointer shrink-0 whitespace-nowrap ${
                          nightMode
                            ? 'bg-[#D9A760]/20 hover:bg-[#D9A760] border border-[#D9A760]/45 text-[#F2D39F] hover:text-[#12110E]'
                            : 'bg-[#FFB340]/16 hover:bg-[#FFB340] border border-[#FFB340]/45 text-[#7A4B00] dark:text-[#FFB340] hover:text-[#050507]'
                        }`}
                      >
                        {isExpandingDeep ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>
                          {isExpandingDeep
                            ? t.articleModal.aiEditorialRewritingBtn
                            : deepExpansion
                              ? t.articleModal.regenerateDeepBtn
                              : t.articleModal.aiEditorialRewriteBtn}
                        </span>
                      </button>
                    </div>

                    {/* Footer Row: Verified Source Links + Studio IG/TT */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div
                        data-testid="reader-verified-sources"
                        className="flex flex-wrap items-center gap-2"
                      >
                        {verifiedSources.map((src) => (
                          <a
                            key={src.url}
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold transition-colors max-w-full ${
                              nightMode
                                ? 'bg-[#1C1A15] hover:bg-[#26231C] border-[#E6DFD3]/15 text-[#E6DFD3]'
                                : 'bg-[#0A84FF]/[0.10] hover:bg-[#0A84FF]/[0.18] border-[#0A84FF]/25 text-[#0066CC] dark:text-[#5AC8FA]'
                            }`}
                          >
                            <span className="truncate max-w-[200px]">{src.title}</span>
                            <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                          </a>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenStudio({ type: 'news', data: article });
                        }}
                        className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full text-xs sm:text-sm font-semibold transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap shrink-0 ${
                          nightMode
                            ? 'bg-[#E6DFD3] hover:bg-white text-[#12110E]'
                            : 'bg-[#0A84FF] hover:bg-[#0071E3] dark:hover:bg-[#2997FF] text-white shadow-[0_8px_22px_-8px_rgba(10,132,255,0.75)]'
                        }`}
                      >
                        <Sparkles className="w-4 h-4" aria-hidden="true" />
                        <span>{t.articleModal.openInStudio}</span>
                      </button>
                    </div>

                    {/* Compact Follow VeloGoal Social Strip */}
                    <div className="pt-1">
                      <SocialLinksBar lang={lang} variant="strip" nightMode={nightMode} />
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          </motion.div>
        );
      })()}
    </AnimatePresence>
  );
}
