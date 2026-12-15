import { useState } from 'react';
import { ArrowRight, CheckCircle2, Flame, ShieldCheck, Sparkles } from 'lucide-react';
import type {
  Language,
  StudioItem,
  TransferFilter,
  TransferRumor,
} from '../types/portal';
import { CLUBS_BY_ID } from '../data/mockData';
import { TRANSLATIONS } from '../data/translations';
import { filterTransfers, getReliabilityTone } from '../utils/portalLogic';
import { ClubCrest } from './ClubCrest';

interface TransfersViewProps {
  lang: Language;
  transfers: TransferRumor[];
  onOpenStudio: (item: StudioItem) => void;
}

export function TransfersView({
  lang,
  transfers,
  onOpenStudio,
}: TransfersViewProps) {
  const [statusFilter, setStatusFilter] = useState<TransferFilter>('all');
  const [onlyHighReliability, setOnlyHighReliability] = useState(false);
  const t = TRANSLATIONS[lang];

  const filtered = filterTransfers(transfers, statusFilter, onlyHighReliability);

  const filterTabs: { id: TransferFilter; label: string }[] = [
    { id: 'all', label: t.transfers.filterAll },
    { id: 'confirmed', label: t.transfers.filterConfirmed },
    { id: 'rumor', label: t.transfers.filterRumor },
  ];

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="space-y-1.5">
        <h1 className="font-display font-extrabold uppercase text-3xl sm:text-4xl tracking-tight text-white">
          {t.transfers.title}
        </h1>
        <p className="text-sm sm:text-base text-slate-400 max-w-2xl">
          {t.transfers.subtitle}
        </p>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-white/10">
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
                className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#C6FF00] text-[#07090E]'
                    : 'text-slate-300 hover:text-white hover:bg-white/[0.05]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <label className="inline-flex items-center gap-3 self-start md:self-auto cursor-pointer select-none px-3.5 py-2 rounded-xl bg-[#111520] border border-white/10">
          <ShieldCheck className="w-4 h-4 text-[#00E5FF]" aria-hidden="true" />
          <span className="text-xs font-semibold text-slate-200 whitespace-nowrap">
            {t.transfers.reliability7Plus}
          </span>
          <button
            type="button"
            role="switch"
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
      </div>

      {/* Transfer Cards Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-[#111520] border border-white/10 p-10 text-center space-y-3">
          <h2 className="font-display font-bold uppercase text-xl text-white">
            {t.transfers.emptyTitle}
          </h2>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            {t.transfers.emptyDesc}
          </p>
          <button
            type="button"
            onClick={() => {
              setStatusFilter('all');
              setOnlyHighReliability(false);
            }}
            className="mt-2 inline-flex items-center px-4 py-2 rounded-lg bg-[#C6FF00] text-[#07090E] text-xs font-bold cursor-pointer"
          >
            {t.transfers.resetFilters}
          </button>
        </div>
      ) : (
        <div
          data-testid="transfers-grid"
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
        >
          {filtered.map((item) => {
            const fromClub = CLUBS_BY_ID[item.fromClubId];
            const toClub = CLUBS_BY_ID[item.toClubId];
            const tone = getReliabilityTone(item.reliability);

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
                className={`rounded-2xl bg-[#111520] border p-5 flex flex-col justify-between gap-5 transition-all duration-200 hover:-translate-y-1 ${
                  item.status === 'confirmed'
                    ? 'border-[#C6FF00]/30 hover:border-[#C6FF00]/60'
                    : 'border-white/10 hover:border-white/25'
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
                        </span>{' '}
                        · {item.age} {t.transfers.ageYears}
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
                      {fromClub && <ClubCrest club={fromClub} size="sm" />}
                      <span className="text-xs font-semibold text-slate-300 truncate">
                        {fromClub?.name}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 text-[#C6FF00] shrink-0 px-1">
                      <span className="w-4 h-px bg-[#C6FF00]/50" aria-hidden="true" />
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </div>

                    <div className="flex items-center justify-end gap-2 min-w-0 flex-1">
                      <span className="text-xs font-bold text-white truncate text-right">
                        {toClub?.name}
                      </span>
                      {toClub && <ClubCrest club={toClub} size="sm" />}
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
                      {item.sourceNote[lang]}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {t.transfers.sourceLabel}:{' '}
                      <span className="text-slate-300 font-medium">
                        {item.sourceName}
                      </span>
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
