import type { Language } from '../types/portal';

export const VELOGOAL_IG_URL = 'https://instagram.com/velogoal3k';
export const VELOGOAL_IG_HANDLE = '@velogoal3k';
export const VELOGOAL_TIKTOK_URL = 'https://www.tiktok.com/@velogoal6';
export const VELOGOAL_TIKTOK_HANDLE = '@velogoal6';

function InstagramGlyph({ className = 'w-3.5 h-3.5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect x="2.5" y="2.5" width="19" height="19" rx="5.5" />
      <circle cx="12" cy="12" r="4.2" />
      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

function TikTokGlyph({ className = 'w-3.5 h-3.5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M16.6 5.82A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 0 1-2.59 2.5c-1.42 0-2.6-1.16-2.6-2.6a2.6 2.6 0 0 1 2.6-2.6c.27 0 .53.04.77.12V9.66a5.7 5.7 0 0 0-.77-.05A5.7 5.7 0 0 0 4.17 15.3 5.7 5.7 0 0 0 9.86 21a5.7 5.7 0 0 0 5.68-5.7V9.01a7.35 7.35 0 0 0 4.29 1.38V7.3a4.28 4.28 0 0 1-3.23-1.48Z" />
    </svg>
  );
}

interface SocialLinksBarProps {
  lang: Language;
  variant?: 'footer' | 'strip';
  nightMode?: boolean;
}

export function SocialLinksBar({
  lang,
  variant = 'footer',
  nightMode = false,
}: SocialLinksBarProps) {
  const pillClasses = nightMode
    ? 'bg-[#1C1A15] hover:bg-[#26231C] border border-[#E6DFD3]/14 hover:border-[#E6DFD3]/28 text-[#D8CFC0] hover:text-[#F5EFE4]'
    : 'bg-black/[0.04] hover:bg-black/[0.075] dark:bg-white/[0.05] dark:hover:bg-white/[0.10] border border-black/[0.07] hover:border-black/[0.15] dark:border-white/[0.07] dark:hover:border-white/[0.18] text-[#515154] hover:text-[#1D1D1F] dark:text-[#A1A1AA] dark:hover:text-white';

  const pills = (
    <div className="inline-flex flex-wrap items-center gap-2">
      <a
        href={VELOGOAL_IG_URL}
        target="_blank"
        rel="noopener noreferrer"
        data-testid={`social-link-ig-${variant}`}
        aria-label={`Instagram ${VELOGOAL_IG_HANDLE}`}
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11.5px] font-semibold transition-all duration-150 active:scale-[0.97] whitespace-nowrap ${pillClasses}`}
      >
        <InstagramGlyph className="w-3.5 h-3.5 shrink-0 opacity-85" />
        <span>{VELOGOAL_IG_HANDLE}</span>
      </a>
      <a
        href={VELOGOAL_TIKTOK_URL}
        target="_blank"
        rel="noopener noreferrer"
        data-testid={`social-link-tiktok-${variant}`}
        aria-label={`TikTok ${VELOGOAL_TIKTOK_HANDLE}`}
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11.5px] font-semibold transition-all duration-150 active:scale-[0.97] whitespace-nowrap ${pillClasses}`}
      >
        <TikTokGlyph className="w-3.5 h-3.5 shrink-0 opacity-85" />
        <span>{VELOGOAL_TIKTOK_HANDLE}</span>
      </a>
    </div>
  );

  if (variant === 'footer') {
    return (
      <div
        data-testid="footer-social-links"
        className="flex flex-wrap items-center gap-2"
      >
        {pills}
      </div>
    );
  }

  return (
    <div
      data-testid="follow-velogoal-strip"
      className={`flex flex-wrap items-center justify-between gap-2.5 rounded-2xl px-3.5 py-2.5 border transition-colors ${
        nightMode
          ? 'bg-[#171510] border-[#E6DFD3]/10 text-[#A89E8E]'
          : 'bg-black/[0.025] dark:bg-white/[0.03] border-black/[0.06] dark:border-white/[0.07] text-[#6E6E73] dark:text-[#8E8E93]'
      }`}
    >
      <span className="text-[11.5px] font-semibold tracking-tight">
        {lang === 'pl' ? 'Śledź VeloGoal' : 'Follow VeloGoal'}
      </span>
      {pills}
    </div>
  );
}
