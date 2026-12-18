interface SkeletonBlockProps {
  className?: string;
}

function Shimmer({ className = '' }: SkeletonBlockProps) {
  return (
    <div
      aria-hidden="true"
      className={`relative overflow-hidden rounded-xl bg-black/[0.06] dark:bg-white/[0.07] ${className}`}
    >
      <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.6s_infinite] bg-gradient-to-r from-transparent via-white/60 dark:via-white/[0.08] to-transparent" />
    </div>
  );
}

export function HeroBentoSkeleton() {
  return (
    <section
      aria-busy="true"
      aria-label="Loading featured stories"
      className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch"
    >
      {/* Left 8-col Main Hero Story */}
      <div className="lg:col-span-8 relative rounded-[28px] overflow-hidden glass-card min-h-[430px] sm:min-h-[490px] lg:min-h-[520px] p-6 sm:p-8 flex flex-col justify-end gap-4">
        <div className="flex items-center gap-2.5">
          <Shimmer className="h-5 w-28 rounded-full" />
          <Shimmer className="h-5 w-24 rounded-full" />
        </div>
        <div className="space-y-2.5 max-w-2xl">
          <Shimmer className="h-10 sm:h-12 w-full" />
          <Shimmer className="h-10 sm:h-12 w-4/5" />
        </div>
        <div className="space-y-2 max-w-xl">
          <Shimmer className="h-4 w-full" />
          <Shimmer className="h-4 w-3/4" />
        </div>
        <div className="flex items-center gap-3 pt-1">
          <Shimmer className="h-10 w-36 rounded-full" />
          <Shimmer className="h-10 w-36 rounded-full" />
        </div>
      </div>

      {/* Right 4-col Stack: Spotlight Transfer + AI Pick */}
      <div className="lg:col-span-4 flex flex-col gap-5">
        <div className="flex-1 rounded-[24px] glass-card p-6 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Shimmer className="h-4 w-28" />
              <Shimmer className="h-4 w-20" />
            </div>
            <div className="flex items-center justify-between gap-3">
              <div className="space-y-1.5 flex-1">
                <Shimmer className="h-7 w-40" />
                <Shimmer className="h-3.5 w-32" />
              </div>
              <Shimmer className="h-6 w-20 rounded-full" />
            </div>
            <Shimmer className="h-12 w-full rounded-2xl" />
            <div className="space-y-1.5">
              <div className="flex justify-between">
                <Shimmer className="h-3.5 w-24" />
                <Shimmer className="h-3.5 w-10" />
              </div>
              <Shimmer className="h-1.5 w-full rounded-full" />
            </div>
          </div>
          <div className="flex items-center justify-between pt-3 border-t border-black/[0.06] dark:border-white/[0.08]">
            <Shimmer className="h-4 w-28" />
            <Shimmer className="h-8 w-28 rounded-full" />
          </div>
        </div>

        <div className="flex-1 rounded-[24px] glass-card-gold p-6 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Shimmer className="h-4 w-32" />
              <Shimmer className="h-4 w-20" />
            </div>
            <div className="flex items-center justify-between gap-3">
              <Shimmer className="h-7 w-28" />
              <Shimmer className="h-4 w-6" />
              <Shimmer className="h-7 w-28" />
            </div>
            <Shimmer className="h-4 w-full" />
            <Shimmer className="h-14 w-full rounded-2xl" />
          </div>
          <div className="flex items-center justify-between pt-3 border-t border-black/[0.06] dark:border-white/[0.08]">
            <Shimmer className="h-4 w-24" />
            <Shimmer className="h-8 w-28 rounded-full" />
          </div>
        </div>
      </div>
    </section>
  );
}

export function NewsGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div
      aria-busy="true"
      aria-label="Loading news feed"
      className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
    >
      {Array.from({ length: count }, (_, idx) => (
        <div
          key={idx}
          className="rounded-[24px] glass-card overflow-hidden flex flex-col justify-between"
        >
          <div>
            <Shimmer className="aspect-video w-full rounded-none" />
            <div className="p-6 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <Shimmer className="h-4 w-36" />
                <Shimmer className="h-3.5 w-14" />
              </div>
              <div className="space-y-2">
                <Shimmer className="h-6 w-full" />
                <Shimmer className="h-6 w-4/5" />
              </div>
              <div className="space-y-1.5">
                <Shimmer className="h-3.5 w-full" />
                <Shimmer className="h-3.5 w-5/6" />
              </div>
            </div>
          </div>
          <div className="px-6 py-4 border-t border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between">
            <Shimmer className="h-4 w-24" />
            <Shimmer className="h-8 w-28 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function TransferCardSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div
      aria-busy="true"
      aria-label="Loading transfer rumors"
      className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
    >
      {Array.from({ length: count }, (_, idx) => (
        <div
          key={idx}
          className="rounded-[24px] glass-card p-6 flex flex-col justify-between gap-5"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <Shimmer className="h-5 w-28 rounded-full" />
              <Shimmer className="h-4 w-16" />
            </div>

            <div className="flex items-start justify-between gap-3">
              <div className="space-y-2 flex-1">
                <Shimmer className="h-7 w-40" />
                <Shimmer className="h-3.5 w-24" />
              </div>
              <Shimmer className="h-8 w-24 rounded-full" />
            </div>

            <Shimmer className="h-12 w-full rounded-2xl" />

            <div className="space-y-2">
              <div className="flex justify-between">
                <Shimmer className="h-3.5 w-28" />
                <Shimmer className="h-3.5 w-10" />
              </div>
              <div className="grid grid-cols-10 gap-1">
                {Array.from({ length: 10 }, (_, seg) => (
                  <Shimmer key={seg} className="h-1.5 w-full rounded-full" />
                ))}
              </div>
              <Shimmer className="h-3.5 w-full mt-1" />
              <Shimmer className="h-3.5 w-4/5" />
            </div>
          </div>

          <Shimmer className="h-10 w-full rounded-full" />
        </div>
      ))}
    </div>
  );
}

export function MatchPickSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div
      aria-busy="true"
      aria-label="Loading AI match picks"
      className="space-y-10"
    >
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {Array.from({ length: 3 }, (_, idx) => (
          <div
            key={idx}
            className="rounded-[24px] glass-card-gold p-6 flex flex-col justify-between gap-4"
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <Shimmer className="h-4 w-32" />
                <Shimmer className="h-4 w-20" />
              </div>
              <div className="flex items-center justify-between gap-3">
                <Shimmer className="h-7 w-28" />
                <Shimmer className="h-4 w-6" />
                <Shimmer className="h-7 w-28" />
              </div>
              <Shimmer className="h-16 w-full rounded-2xl" />
              <div className="space-y-1.5">
                <Shimmer className="h-3.5 w-full" />
                <Shimmer className="h-3.5 w-5/6" />
              </div>
            </div>
            <div className="flex items-center justify-between pt-3 border-t border-black/[0.06] dark:border-white/[0.08]">
              <Shimmer className="h-4 w-36" />
              <Shimmer className="h-8 w-28 rounded-full" />
            </div>
          </div>
        ))}
      </div>

      <div className="space-y-5">
        {Array.from({ length: count }, (_, idx) => (
          <div
            key={idx}
            className="rounded-[24px] glass-card p-6 space-y-5"
          >
            <div className="flex items-center justify-between pb-4 border-b border-black/[0.06] dark:border-white/[0.08]">
              <Shimmer className="h-4 w-44" />
              <Shimmer className="h-4 w-52 hidden sm:block" />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
              <div className="md:col-span-5 flex items-center gap-3">
                <Shimmer className="w-12 h-12 rounded-2xl shrink-0" />
                <div className="space-y-2 flex-1">
                  <Shimmer className="h-6 w-36" />
                  <Shimmer className="h-5 w-40" />
                </div>
              </div>
              <div className="md:col-span-2 flex justify-center">
                <Shimmer className="h-6 w-10" />
              </div>
              <div className="md:col-span-5 flex items-center md:justify-end gap-3">
                <div className="space-y-2 flex-1 md:flex md:flex-col md:items-end">
                  <Shimmer className="h-6 w-36" />
                  <Shimmer className="h-5 w-40" />
                </div>
                <Shimmer className="w-12 h-12 rounded-2xl shrink-0" />
              </div>
            </div>
            <Shimmer className="h-24 w-full rounded-2xl" />
          </div>
        ))}
      </div>
    </div>
  );
}
