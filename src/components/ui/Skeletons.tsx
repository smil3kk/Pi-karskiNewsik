interface SkeletonBlockProps {
  className?: string;
}

export function Shimmer({ className = '' }: SkeletonBlockProps) {
  return (
    <div
      aria-hidden="true"
      className={`relative overflow-hidden rounded-xl bg-black/[0.06] dark:bg-white/[0.07] ${className}`}
    >
      <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.5s_infinite] bg-gradient-to-r from-transparent via-white/65 dark:via-white/[0.09] to-transparent" />
    </div>
  );
}

/**
 * Exact-shape Shimmer Skeleton matching our Apple Bento Hero:
 * - Left 8-col massive featured hero card (min-h 430 / 490 / 536px)
 * - Right 4-col stack: 2 compact horizontal highlight cards + 1 slim Hit Dnia tile
 */
export function HeroBentoSkeleton() {
  return (
    <section
      aria-busy="true"
      aria-label="Loading featured stories"
      data-testid="hero-bento-skeleton"
      className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-stretch"
    >
      {/* Left 8-col Main Hero Story */}
      <div className="lg:col-span-8 relative rounded-[28px] overflow-hidden glass-card min-h-[430px] sm:min-h-[490px] lg:min-h-[536px] p-6 sm:p-8 flex flex-col justify-between">
        {/* Top-left glass league/source pill */}
        <div className="flex items-center justify-between gap-3">
          <Shimmer className="h-7 w-44 rounded-full" />
          <Shimmer className="h-8 w-8 rounded-full" />
        </div>

        {/* Bottom editorial headline + lead + reading-time footer */}
        <div className="space-y-4">
          <div className="space-y-2.5 max-w-2xl">
            <Shimmer className="h-9 sm:h-11 w-full" />
            <Shimmer className="h-9 sm:h-11 w-4/5" />
          </div>
          <div className="space-y-2 max-w-xl">
            <Shimmer className="h-4 w-full" />
            <Shimmer className="h-4 w-3/4" />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-black/[0.06] dark:border-white/[0.08]">
            <div className="flex items-center gap-2.5">
              <Shimmer className="h-10 w-40 rounded-full" />
              <Shimmer className="h-10 w-32 rounded-full" />
            </div>
            <Shimmer className="h-4 w-24" />
          </div>
        </div>
      </div>

      {/* Right 4-col Stack: 2 Compact Secondary Highlights + Slim Hit Dnia Tile */}
      <div className="lg:col-span-4 flex flex-col gap-4 lg:gap-5">
        {[0, 1].map((idx) => (
          <div
            key={idx}
            className="flex-1 rounded-[22px] glass-card overflow-hidden flex items-stretch min-h-[132px]"
          >
            <Shimmer className="w-[120px] sm:w-[132px] shrink-0 rounded-none" />
            <div className="flex-1 p-4 sm:p-5 flex flex-col justify-between gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <Shimmer className="h-5 w-24 rounded-full" />
                <Shimmer className="h-3.5 w-10" />
              </div>
              <div className="space-y-1.5">
                <Shimmer className="h-4 w-full" />
                <Shimmer className="h-4 w-4/5" />
              </div>
              <Shimmer className="h-3.5 w-24" />
            </div>
          </div>
        ))}

        {/* Slim Hit Dnia (Top Value) Mini Scoreboard Tile */}
        <div className="rounded-[22px] glass-card-gold p-5 flex flex-col justify-between gap-3.5">
          <div className="flex items-center justify-between">
            <Shimmer className="h-4 w-36" />
            <Shimmer className="h-5 w-16 rounded-full" />
          </div>
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Shimmer className="w-6 h-6 rounded-full" />
              <Shimmer className="h-4 w-20" />
            </div>
            <Shimmer className="h-6 w-12 rounded-full" />
            <div className="flex items-center gap-2">
              <Shimmer className="h-4 w-20" />
              <Shimmer className="w-6 h-6 rounded-full" />
            </div>
          </div>
          <div className="flex items-center justify-between pt-2.5 border-t border-black/[0.06] dark:border-white/[0.08]">
            <Shimmer className="h-5 w-36 rounded-full" />
            <Shimmer className="h-4 w-14" />
          </div>
        </div>
      </div>
    </section>
  );
}

/**
 * Exact-shape Shimmer Skeleton matching our 3-column News Grid cards.
 */
export function NewsGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div
      aria-busy="true"
      aria-label="Loading news feed"
      data-testid="news-grid-skeleton"
      className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
    >
      {Array.from({ length: count }, (_, idx) => (
        <div
          key={idx}
          className="rounded-[24px] glass-card overflow-hidden flex flex-col justify-between"
        >
          <div>
            <Shimmer className="aspect-video w-full rounded-none" />
            <div className="p-5 sm:p-6 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <Shimmer className="h-5 w-28 rounded-full" />
                <Shimmer className="h-3.5 w-14" />
              </div>
              <div className="space-y-2">
                <Shimmer className="h-5 w-full" />
                <Shimmer className="h-5 w-4/5" />
              </div>
              <div className="space-y-1.5">
                <Shimmer className="h-3.5 w-full" />
                <Shimmer className="h-3.5 w-5/6" />
              </div>
            </div>
          </div>
          <div className="px-5 sm:px-6 py-4 border-t border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-2">
            <Shimmer className="h-8 w-36 rounded-full" />
            <div className="flex items-center gap-1.5">
              <Shimmer className="w-8 h-8 rounded-full" />
              <Shimmer className="w-8 h-8 rounded-full" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Exact-shape Shimmer Skeleton matching our Compact Sports-Wire List view.
 */
export function NewsListSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div
      aria-busy="true"
      aria-label="Loading compact news feed"
      data-testid="news-list-skeleton"
      className="space-y-3"
    >
      {Array.from({ length: count }, (_, idx) => (
        <div
          key={idx}
          className="rounded-[20px] glass-card p-3.5 sm:p-4 flex items-center gap-4"
        >
          <Shimmer className="w-[74px] h-[74px] sm:w-[84px] sm:h-[84px] rounded-2xl shrink-0" />
          <div className="flex-1 min-w-0 space-y-2">
            <div className="flex items-center gap-2">
              <Shimmer className="h-4 w-24 rounded-full" />
              <Shimmer className="h-3.5 w-14" />
            </div>
            <Shimmer className="h-5 w-full max-w-xl" />
            <Shimmer className="h-3.5 w-3/4 max-w-md" />
          </div>
          <div className="hidden sm:flex items-center gap-2 shrink-0">
            <Shimmer className="w-8 h-8 rounded-full" />
            <Shimmer className="h-8 w-24 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Exact-shape Shimmer Skeleton matching our Compact Player Rumour Cards
 * (16:10 player photo header + player name/time + 2-line headline + club/source hairline).
 */
export function TransferCardSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div
      aria-busy="true"
      aria-label="Loading transfer rumors"
      data-testid="transfer-card-skeleton"
      className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6"
    >
      {Array.from({ length: count }, (_, idx) => (
        <div
          key={idx}
          className="rounded-[24px] glass-card overflow-hidden flex flex-col justify-between"
        >
          <Shimmer className="aspect-[16/10] w-full rounded-none" />
          <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-3.5">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Shimmer className="h-3.5 w-28" />
                <Shimmer className="h-3 w-12" />
              </div>
              <Shimmer className="h-4 w-full" />
              <Shimmer className="h-4 w-4/5" />
            </div>

            <div className="pt-3 border-t border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-2">
              <Shimmer className="h-6 w-40 rounded-full" />
              <Shimmer className="h-3.5 w-16" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Exact-shape Shimmer Skeleton matching our Broadcast Scoreboard Match Cards,
 * Sticky League Headers, 7-Day Calendar Bar, and Top 3 Value Spotlight Cards.
 */
export function MatchPickSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div
      aria-busy="true"
      aria-label="Loading match scoreboard"
      data-testid="match-pick-skeleton"
      className="space-y-8"
    >
      {/* 7-Day Mini Calendar Bar Shimmer */}
      <div className="rounded-[24px] glass-card p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Shimmer className="h-8 w-28 rounded-full" />
            <Shimmer className="h-8 w-28 rounded-full" />
            <Shimmer className="h-8 w-36 rounded-full" />
          </div>
          <div className="hidden sm:flex items-center gap-2">
            <Shimmer className="h-7 w-24 rounded-full" />
            <Shimmer className="h-7 w-24 rounded-full" />
          </div>
        </div>
        <div className="grid grid-cols-7 gap-1.5 sm:gap-2.5">
          {Array.from({ length: 7 }, (_, idx) => (
            <Shimmer key={idx} className="h-[70px] w-full rounded-2xl" />
          ))}
        </div>
      </div>

      {/* Top 3 Value Spotlight Gold Cards Shimmer */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {Array.from({ length: 3 }, (_, idx) => (
          <div
            key={idx}
            className="rounded-[24px] glass-card-gold p-5 sm:p-6 flex flex-col justify-between gap-5"
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <Shimmer className="h-4 w-32" />
                <Shimmer className="h-4 w-20" />
              </div>
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Shimmer className="w-7 h-7 rounded-full" />
                  <Shimmer className="h-5 w-24" />
                </div>
                <Shimmer className="h-5 w-8" />
                <div className="flex items-center gap-2">
                  <Shimmer className="h-5 w-24" />
                  <Shimmer className="w-7 h-7 rounded-full" />
                </div>
              </div>
              <Shimmer className="h-[74px] w-full rounded-2xl" />
            </div>
            <div className="flex items-center justify-between pt-3 border-t border-black/[0.06] dark:border-white/[0.08]">
              <Shimmer className="h-4 w-28" />
              <Shimmer className="h-7 w-16 rounded-full" />
            </div>
          </div>
        ))}
      </div>

      {/* Grouped Sticky League Header + Broadcast Match Cards Shimmer */}
      <div className="space-y-3">
        <div className="w-full flex items-center justify-between gap-3 px-4 py-2.5 rounded-2xl league-sticky-header">
          <div className="flex items-center gap-2.5">
            <Shimmer className="w-6 h-6 rounded-full" />
            <Shimmer className="h-4 w-36" />
          </div>
          <div className="flex items-center gap-2">
            <Shimmer className="h-5 w-9 rounded-full" />
            <Shimmer className="w-4 h-4 rounded-md" />
          </div>
        </div>

        {Array.from({ length: count }, (_, idx) => (
          <div
            key={idx}
            className="rounded-[22px] sm:rounded-[24px] glass-card px-4 py-3.5 sm:px-6 sm:py-4.5 space-y-3.5"
          >
            {/* Quiet micro-header */}
            <div className="flex items-center justify-between">
              <Shimmer className="h-3.5 w-32" />
              <div className="flex items-center gap-1.5">
                <Shimmer className="w-7 h-7 rounded-full" />
                <Shimmer className="h-7 w-14 rounded-full" />
              </div>
            </div>

            {/* Centered Broadcast Scoreboard Row */}
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-5 py-1.5">
              <div className="flex items-center justify-end gap-2.5">
                <Shimmer className="h-5 w-24 sm:w-32" />
                <Shimmer className="w-9 h-9 rounded-full shrink-0" />
              </div>
              <Shimmer className="h-11 w-[82px] sm:w-[96px] rounded-2xl" />
              <div className="flex items-center justify-start gap-2.5">
                <Shimmer className="w-9 h-9 rounded-full shrink-0" />
                <Shimmer className="h-5 w-24 sm:w-32" />
              </div>
            </div>

            {/* Bottom Strip: 5 Tiny Form Dots + Centered Gold Value Pill + 5 Tiny Form Dots */}
            <div className="pt-3 border-t border-black/[0.05] dark:border-white/[0.07] grid grid-cols-[auto_1fr_auto] items-center gap-3">
              <div className="flex items-center gap-1.5">
                {Array.from({ length: 5 }, (_, dot) => (
                  <Shimmer key={dot} className="w-2 h-2 rounded-full" />
                ))}
              </div>
              <div className="flex justify-center">
                <Shimmer className="h-7 w-48 sm:w-64 rounded-2xl" />
              </div>
              <div className="flex items-center justify-end gap-1.5">
                {Array.from({ length: 5 }, (_, dot) => (
                  <Shimmer key={dot} className="w-2 h-2 rounded-full" />
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
