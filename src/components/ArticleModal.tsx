import { useEffect } from 'react';
import { Check, ExternalLink, Sparkles, X } from 'lucide-react';
import type { Language, NewsArticle, StudioItem } from '../types/portal';
import { CLUBS_BY_ID, LEAGUES_BY_ID } from '../data/mockData';
import { TRANSLATIONS } from '../data/translations';
import { ClubCrest } from './ClubCrest';
import { MediaFrame } from './MediaFrame';

interface ArticleModalProps {
  article: NewsArticle | null;
  lang: Language;
  onClose: () => void;
  onOpenStudio: (item: StudioItem) => void;
}

export function ArticleModal({
  article,
  lang,
  onClose,
  onOpenStudio,
}: ArticleModalProps) {
  const t = TRANSLATIONS[lang];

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

  if (!article) return null;

  const league = LEAGUES_BY_ID[article.leagueId];
  const clubs = article.clubIds.map((id) => CLUBS_BY_ID[id]).filter(Boolean);
  const primaryClub = clubs[0] ?? null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-6 bg-black/80 backdrop-blur-md"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="article-modal-title"
    >
      <div
        className="relative w-full max-w-3xl max-h-[92dvh] flex flex-col overflow-hidden rounded-t-2xl sm:rounded-2xl bg-[#111520] border-t sm:border border-white/15 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Always-reachable sticky close button on mobile & desktop */}
        <button
          type="button"
          onClick={onClose}
          aria-label={t.articleModal.close}
          className="absolute top-3.5 right-3.5 z-30 w-10 h-10 rounded-full bg-[#07090E]/90 hover:bg-[#07090E] border border-white/20 flex items-center justify-center text-white cursor-pointer transition-colors shadow-lg"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Scrollable inner sheet — never traps scroll or overflows horizontally */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden overscroll-contain pb-safe">
          {/* Hero Media */}
          <div className="aspect-video w-full relative overflow-hidden bg-[#07090E]">
            <MediaFrame
              src={article.imageUrl}
              alt={article.imageAlt[lang]}
              useTacticalVisual={article.useTacticalVisual}
              leagueLabel={league?.name[lang]}
              club={primaryClub}
              tacticalLabel="PSG · xG & PRESSING MAP"
              tacticalMetric="2.71 xG"
              priority
              className="w-full h-full"
            />
            <div
              className="absolute inset-0 bg-gradient-to-t from-[#111520] via-transparent to-black/35"
              aria-hidden="true"
            />
          </div>

          {/* Content */}
          <div className="p-5 sm:p-8 space-y-6 -mt-6 sm:-mt-8 relative z-10 min-w-0">
            {/* Metadata row */}
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs font-semibold">
              <span className="text-[#00E5FF]">{league?.name[lang]}</span>
              <span className="text-slate-600" aria-hidden="true">
                ·
              </span>
              <span className="font-mono-num text-slate-400">
                {article.publishedAgo[lang]}
              </span>
              {clubs.map((club) => (
                <span
                  key={club.id}
                  className="inline-flex items-center gap-1.5 text-slate-200"
                >
                  <span className="text-slate-600" aria-hidden="true">
                    ·
                  </span>
                  <ClubCrest club={club} size="xs" />
                  <span>{club.name}</span>
                </span>
              ))}
            </div>

            <h2
              id="article-modal-title"
              className="font-display font-extrabold uppercase text-2xl sm:text-4xl leading-[1.02] tracking-tight text-white text-balance break-words"
            >
              {article.title[lang]}
            </h2>

            <p className="text-sm sm:text-base text-slate-200 leading-relaxed break-words">
              {article.summary[lang]}
            </p>

            {/* Key Bullet Takeaways */}
            <div className="rounded-xl bg-[#07090E]/80 border border-white/10 p-4 sm:p-5 space-y-3">
              <h3 className="font-display font-bold uppercase tracking-wider text-sm text-[#C6FF00]">
                {t.articleModal.keyTakeaways}
              </h3>
              <ul className="space-y-2.5">
                {article.takeaways[lang].map((point) => (
                  <li
                    key={point}
                    className="flex items-start gap-2.5 text-sm text-slate-300 leading-relaxed"
                  >
                    <Check
                      className="w-4 h-4 text-[#C6FF00] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <span className="min-w-0 break-words">{point}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Footer: Source Attribution + Studio CTA */}
            <div className="pt-4 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="text-xs text-slate-400">
                <span>{t.articleModal.sourceAttribution}: </span>
                <a
                  href={article.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-slate-200 hover:text-[#00E5FF] font-semibold underline underline-offset-2"
                >
                  <span>{article.sourceName}</span>
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
              </div>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenStudio({ type: 'news', data: article });
                }}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 sm:py-2.5 rounded-xl bg-[#C6FF00] hover:bg-[#d6ff3d] active:scale-[0.98] text-[#07090E] text-sm font-bold transition-all cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4" aria-hidden="true" />
                <span>{t.articleModal.openInStudio}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export { ArticleModal as ArticleReaderModal };
