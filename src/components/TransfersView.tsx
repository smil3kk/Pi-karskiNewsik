import { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Flame,
  Heart,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type {
  Language,
  StudioItem,
  TransferFilter,
  TransferRumor,
} from '../types/portal';
import { CLUBS_BY_ID } from '../data/mockData';
import { TRANSLATIONS } from '../data/translations';
import { filterTransfers, getReliabilityTone } from '../utils/portalLogic';
import { resolveTransferClubDisplay } from '../utils/transferMapper';
import { ClubCrest } from './ClubCrest';
import { TransferCardSkeleton } from './ui/Skeletons';

interface TransfersViewProps {
  lang: Language;
  transfers: TransferRumor[];
  isLoading?: boolean;
  followedClubIds: string[];
  onOpenStudio: (item: StudioItem) => void;
  onManageClubs?: () => void;
}

export function TransfersView({
  lang,
  transfers,
  isLoading = false,
  followedClubIds,
  onOpenStudio,
  onManageClubs,
}: TransfersViewProps) {
  const [statusFilter, setStatusFilter] = useState<TransferFilter>('all');
  const [onlyHighReliability, setOnlyHighReliability] = useState(false);
  const [onlyFavoriteClubs, setOnlyFavoriteClubs] = useState(false);
  const t = TRANSLATIONS[lang];

  const filtered = filterTransfers(
    transfers,
    statusFilter,
    onlyHighReliability,
    onlyFavoriteClubs,
    followedClubIds,
    CLUBS_BY_ID
  );

  const filterTabs: { id: TransferFilter; label: string }[] = [
    { id: 'all', label: t.transfers.filterAll },
    { id: 'confirmed', label: t.transfers.filterConfirmed },
    { id: 'rumor', label: t.transfers.filterRumor },
  ];

  const resetAllFilters = () => {
    setStatusFilter('all');
    setOnlyHighReliability(false);
    setOnlyFavoriteClubs(false);
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1.5">
          <h1 className="font-display font-extrabold uppercase text-3xl sm:text-4xl tracking-tight text-white">
            {t.transfers.title}
          </h1>
          <p className="text-sm sm:text-base text-slate-400 max-w-2xl">
            {t.transfers.subtitle}
          </p>
        </div>

        <div
          data-testid="transfers-count"
          className="font-mono-num text-xs text-slate-400 shrink-0"
        >
          {t.transfers.resultsCount}{' '}
          <span className="text-[#C6FF00] font-bold">{filtered.length}</span>{' '}
          {t.transfers.ofTotal}{' '}
          <span className="text-slate-200 font-semibold">{transfers.length}</span>
        </div>
      </div>

      {/* Filter Bar: All / Confirmed / Rumors + Reliability 7+ + Favorite Clubs */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-white/10">
        <div
          role="group"
          aria-label="Transfer status filter"
          className="inline-flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-[#111520] border border-white/10 self-start"
        >
          {filterTabs.map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                aria-pressed={active}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all active:scale-[0.97] whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#C6FF00] text-[#07090E] shadow-[0_0_16px_-6px_rgba(198,255,0,0.8)]'
                    : 'text-slate-300 hover:text-white hover:bg-white/[0.05]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3 self-start lg:self-auto">
          {/* Reliability 7+ Toggle */}
          <label className="inline-flex items-center gap-3 cursor-pointer select-none px-3.5 py-2 rounded-xl bg-[#111520] border border-white/10 hover:border-white/20 transition-colors">
            <ShieldCheck className="w-4 h-4 text-[#00E5FF]" aria-hidden="true" />
            <span className="text-xs font-semibold text-slate-200 whitespace-nowrap">
              {t.transfers.reliability7Plus}
            </span>
            <button
              type="button"
              role="switch"
              data-testid="toggle-reliability-7plus"
              aria-checked={onlyHighReliability}
              onClick={() => setOnlyHighReliability((prev) => !prev)}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer ${
                onlyHighReliability ? 'bg-[#C6FF00]' : 'bg-white/15'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                  onlyHighReliability
                    ? 'translate-x-6 bg-[#07090E]'
                    : 'translate-x-1 bg-white'
                }`}
              />
            </button>
          </label>

          {/* Favorite Clubs Toggle */}
          <label
            className={`inline-flex items-center gap-3 cursor-pointer select-none px-3.5 py-2 rounded-xl border transition-colors ${
              onlyFavoriteClubs
                ? 'bg-[#C6FF00]/10 border-[#C6FF00]/45'
                : 'bg-[#111520] border-white/10 hover:border-white/20'
            }`}
          >
            <Heart
              className={`w-4 h-4 ${
                onlyFavoriteClubs
                  ? 'text-[#C6FF00] fill-[#C6FF00]'
                  : 'text-rose-400'
              }`}
              aria-hidden="true"
            />
            <span className="text-xs font-semibold text-slate-200 whitespace-nowrap inline-flex items-center gap-1.5">
              <span>{t.transfers.favoriteClubsOnly}</span>
              <span className="font-mono-num text-[11px] px-1.5 py-0.5 rounded bg-white/10 text-slate-300">
                {followedClubIds.length}
              </span>
            </span>
            <button
              type="button"
              role="switch"
              data-testid="toggle-favorite-clubs"
              aria-checked={onlyFavoriteClubs}
              onClick={() => setOnlyFavoriteClubs((prev) => !prev)}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer ${
                onlyFavoriteClubs ? 'bg-[#C6FF00]' : 'bg-white/15'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                  onlyFavoriteClubs
                    ? 'translate-x-6 bg-[#07090E]'
                    : 'translate-x-1 bg-white'
                }`}
              />
            </button>
          </label>
        </div>
      </div>

      {/* Transfer Cards Grid */}
      {isLoading ? (
        <TransferCardSkeleton count={6} />
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl bg-[#111520] border border-white/10 p-10 text-center space-y-3">
          <h2 className="font-display font-bold uppercase text-xl text-white">
            {t.transfers.emptyTitle}
          </h2>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            {onlyFavoriteClubs && followedClubIds.length === 0
              ? t.transfers.favoriteClubsEmptyHint
              : t.transfers.emptyDesc}
          </p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={resetAllFilters}
              className="inline-flex items-center px-4 py-2 rounded-lg bg-[#C6FF00] text-[#07090E] text-xs font-bold cursor-pointer"
            >
              {t.transfers.resetFilters}
            </button>
            {onlyFavoriteClubs && onManageClubs && (
              <button
                type="button"
                onClick={onManageClubs}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white/[0.07] hover:bg-white/[0.14] border border-white/15 text-xs font-bold text-white cursor-pointer"
              >
                <Heart className="w-3.5 h-3.5 text-[#C6FF00]" aria-hidden="true" />
                <span>{t.transfers.manageFavorites}</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div
          data-testid="transfers-grid"
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
        >
          {filtered.map((item) => {
            const fromClub = resolveTransferClubDisplay(
              item.fromClubId,
              item.fromClub,
              CLUBS_BY_ID,
              lang
            );
            const toClub = resolveTransferClubDisplay(
              item.toClubId,
              item.toClub,
              CLUBS_BY_ID,
              lang
            );
            const tone = getReliabilityTone(item.reliability);
            const justification = item.aiJustification?.[lang] ?? item.sourceNote[lang];

            const meterColor =
              tone === 'high'
                ? 'bg-[#C6FF00]'
                : tone === 'medium'
                ? 'bg-amber-400'
                : 'bg-slate-500';

            const scoreColor =
              tone === 'high'
                ? 'text-[#C6FF00]'
                : tone === 'medium'
                ? 'text-amber-400'
                : 'text-slate-400';

            return (
              <article
                key={item.id}
                className={`rounded-2xl bg-[#111520] border p-5 flex flex-col justify-between gap-5 ${
                  item.status === 'confirmed'
                    ? 'border-[#C6FF00]/35 card-featured-glow'
                    : 'border-white/10 card-interactive'
                }`}
              >
                <div className="space-y-4">
                  {/* Top Row: Status + Timestamp */}
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded font-display font-extrabold text-xs tracking-wider uppercase ${
                        item.status === 'confirmed'
                          ? 'bg-[#C6FF00] text-[#07090E]'
                          : 'bg-[#FF3B30]/15 text-[#FF6B63] border border-[#FF3B30]/35'
                      }`}
                    >
                      {item.status === 'confirmed' ? (
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      {item.status === 'confirmed'
                        ? t.transfers.statusConfirmed
                        : t.transfers.statusRumor}
                    </span>

                    <span className="font-mono-num text-[11px] text-slate-400">
                      {item.updatedAgo[lang]}
                    </span>
                  </div>

                  {/* Player Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="font-display font-extrabold uppercase text-[26px] leading-none text-white">
                        {item.playerName}
                      </h2>
                      <p className="text-xs text-slate-400 mt-1.5 font-medium">
                        <span className="font-mono-num text-slate-200 font-semibold">
                          {item.position}
                        </span>
                        {typeof item.age === 'number' && (
                          <>
                            {' '}
                            · {item.age} {t.transfers.ageYears}
                          </>
                        )}
                      </p>
                    </div>

                    <div className="text-right shrink-0 px-2.5 py-1.5 rounded-lg bg-[#07090E] border border-white/10">
                      <span className="font-mono-num text-xs font-bold text-[#00E5FF] whitespace-nowrap">
                        {item.fee[lang]}
                      </span>
                    </div>
                  </div>

                  {/* Horizontal Visual Strip: FROM -> TO */}
                  <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[#07090E]/85 border border-white/[0.08]">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <ClubCrest club={fromClub} size="sm" />
                      <span className="text-xs font-semibold text-slate-300 truncate">
                        {fromClub.name}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 text-[#C6FF00] shrink-0 px-1">
                      <span className="w-4 h-px bg-[#C6FF00]/50" aria-hidden="true" />
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </div>

                    <div className="flex items-center justify-end gap-2 min-w-0 flex-1">
                      <span className="text-xs font-bold text-white truncate text-right">
                        {toClub.name}
                      </span>
                      <ClubCrest club={toClub} size="sm" />
                    </div>
                  </div>

                  {/* Reliability Meter 1-10 */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400 font-medium">
                        {t.transfers.reliabilityMeter}
                      </span>
                      <span className={`font-mono-num font-bold ${scoreColor}`}>
                        {item.reliability}/10
                      </span>
                    </div>

                    <div
                      className="grid grid-cols-10 gap-1"
                      aria-label={`${t.transfers.reliabilityMeter}: ${item.reliability} / 10`}
                    >
                      {Array.from({ length: 10 }, (_, idx) => (
                        <span
                          key={idx}
                          className={`h-1.5 rounded-full ${
                            idx < item.reliability ? meterColor : 'bg-white/10'
                          }`}
                        />
                      ))}
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed pt-1">
                      {justification}
                    </p>
                    <p className="text-[11px] text-slate-500 flex items-center justify-between gap-2">
                      <span className="truncate">
                        {t.transfers.sourceLabel}:{' '}
                        <span className="text-slate-300 font-medium">
                          {item.sourceName}
                        </span>
                      </span>
                      {item.sourceUrl && (
                        <a
                          href={item.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#00E5FF] hover:underline shrink-0"
                          aria-label={`${t.transfers.sourceLabel}: ${item.sourceName}`}
                        >
                          <ExternalLink className="w-3 h-3" aria-hidden="true" />
                        </a>
                      )}
                    </p>
                  </div>
                </div>

                {/* Action Footer */}
                <button
                  type="button"
                  onClick={() => onOpenStudio({ type: 'transfer', data: item })}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/[0.06] hover:bg-[#C6FF00] hover:text-[#07090E] border border-white/10 hover:border-[#C6FF00] text-xs font-bold text-white transition-all cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t.transfers.studioBtn}</span>
                </button>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
