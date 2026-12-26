import { memo, useMemo } from 'react';
import { ArrowLeftRight, ClipboardList } from 'lucide-react';
import type {
  DailyReportSubView,
  Language,
  NewsArticle,
  TransferRumor,
} from '../types/portal';
import { TRANSLATIONS } from '../data/translations';
import { buildDailyReportItems } from '../../services/dailyReportBuilder';
import type { SavedBookmarkItem } from '../utils/readerBookmarks';
import type { ReaderMode } from './modals/ArticleReaderModal';
import { DailyReportCard } from './DailyReportCard';
import { LiveEmptyState } from './LiveDataState';
import { TransfersView } from './TransfersView';
import { AppleSegmentedControl } from './ui/AppleSegmentedControl';
import { SectionErrorBoundary } from './ui/SectionErrorBoundary';
import { NewsListSkeleton } from './ui/Skeletons';

interface DailyReportHubViewProps {
  lang: Language;
  activeSubView: DailyReportSubView;
  onSelectSubView: (subView: DailyReportSubView) => void;
  articles: NewsArticle[];
  transfers: TransferRumor[];
  isLoading: boolean;
  isTranslating?: boolean;
  error: string | null;
  onFetchLive: () => void;
  followedClubIds: string[];
  trackedKeywords: string[];
  myClubsOnly: boolean;
  onToggleMyClubsOnly: () => void;
  onOpenArticle: (article: NewsArticle, mode?: ReaderMode) => void;
  onOpenTransfer: (transfer: TransferRumor) => void;
  onManageClubs?: () => void;
  bookmarks: SavedBookmarkItem[];
  onToggleTransferBookmark: (transfer: TransferRumor) => void;
  onNotify?: (text: string, tone?: 'sapphire' | 'gold') => void;
  isAdminAuthenticated?: boolean;
  onOpenSocialPackTransfer?: (transfer: TransferRumor) => void;
}

export const DailyReportHubView = memo(function DailyReportHubView({
  lang,
  activeSubView,
  onSelectSubView,
  articles,
  transfers,
  isLoading,
  isTranslating = false,
  error,
  onFetchLive,
  followedClubIds,
  trackedKeywords,
  myClubsOnly,
  onToggleMyClubsOnly,
  onOpenArticle,
  onOpenTransfer,
  onManageClubs,
  bookmarks,
  onToggleTransferBookmark,
  onNotify,
  isAdminAuthenticated = false,
  onOpenSocialPackTransfer,
}: DailyReportHubViewProps) {
  const t = TRANSLATIONS[lang];

  const dailyReportItems = useMemo(
    () => buildDailyReportItems(articles, transfers, lang),
    [articles, transfers, lang]
  );

  const subTabOptions = useMemo(
    () =>
      [
        {
          id: 'digest' as const,
          label: t.dailyReport.subTabDigest,
          shortLabel: t.dailyReport.subTabDigestShort,
          icon: ClipboardList,
          count: dailyReportItems.length,
          testId: 'report-subview-digest',
        },
        {
          id: 'transfers' as const,
          label: t.dailyReport.subTabTransfers,
          icon: ArrowLeftRight,
          count: transfers.length,
          testId: 'report-subview-transfers',
        },
      ] as const,
    [
      t.dailyReport.subTabDigest,
      t.dailyReport.subTabDigestShort,
      t.dailyReport.subTabTransfers,
      dailyReportItems.length,
      transfers.length,
    ]
  );

  const headerCopy =
    activeSubView === 'transfers'
      ? { title: t.transfers.title, subtitle: t.transfers.subtitle }
      : { title: t.dailyReport.hubTitle, subtitle: t.dailyReport.hubSubtitle };

  return (
    <div className="space-y-8">
      {/* Uniform Editorial Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-2">
          <h1 className="font-display font-bold text-3xl sm:text-4xl leading-[1.12] tracking-[-0.025em] text-[#1D1D1F] dark:text-[#F5F5F7]">
            {headerCopy.title}
          </h1>
          <p className="text-sm sm:text-base text-[#515154] dark:text-[#A1A1AA] max-w-2xl leading-relaxed">
            {headerCopy.subtitle}
          </p>
        </div>
      </div>

      {/* Standardized Frosted Apple Segmented Sub-Tab Switcher */}
      <AppleSegmentedControl
        options={subTabOptions}
        value={activeSubView}
        onChange={onSelectSubView}
        layoutId="report-hub-subview-pill"
        ariaLabel={t.dailyReport.hubTitle}
        testId="report-subview-switcher"
        fullWidthMobile
      />

      {/* Active Sub-Tab Content */}
      <div key={activeSubView} className="tab-fade-up">
        {activeSubView === 'digest' ? (
          <SectionErrorBoundary sectionName="Raport Dnia" resetKey={activeSubView}>
            {isLoading && dailyReportItems.length === 0 ? (
              <NewsListSkeleton count={8} />
            ) : dailyReportItems.length === 0 ? (
              <LiveEmptyState
                lang={lang}
                section="home"
                error={error}
                isLoading={isLoading}
                onFetchLive={onFetchLive}
              />
            ) : (
              <DailyReportCard
                items={dailyReportItems}
                lang={lang}
                followedClubIds={followedClubIds}
                trackedKeywords={trackedKeywords}
                hideTransfersFilter
                onOpenArticle={(article) => onOpenArticle(article, 'summary')}
                onOpenTransfer={onOpenTransfer}
                onNotify={onNotify}
              />
            )}
          </SectionErrorBoundary>
        ) : (
          <SectionErrorBoundary sectionName="Transfery" resetKey={activeSubView}>
            <TransfersView
              lang={lang}
              transfers={transfers}
              isLoading={isLoading}
              isTranslating={isTranslating}
              error={error}
              onFetchLive={onFetchLive}
              followedClubIds={followedClubIds}
              myClubsOnly={myClubsOnly}
              onToggleMyClubsOnly={onToggleMyClubsOnly}
              onSelectTransfer={onOpenTransfer}
              onManageClubs={onManageClubs}
              bookmarks={bookmarks}
              onToggleTransferBookmark={onToggleTransferBookmark}
              isAdminAuthenticated={isAdminAuthenticated}
              onOpenSocialPack={onOpenSocialPackTransfer}
              embedded
            />
          </SectionErrorBoundary>
        )}
      </div>
    </div>
  );
});
