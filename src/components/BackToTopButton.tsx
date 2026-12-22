import { useEffect, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import type { Language } from '../types/portal';
import { triggerHaptic } from '../utils/haptics';

interface BackToTopButtonProps {
  lang: Language;
  /** Offset upward when the floating Slip Simulator pill is visible in the bottom-right corner */
  offsetAbovePill?: boolean;
}

/**
 * Circular Apple frosted-glass "Back to Top" floating arrow.
 * Appears ONLY after scrolling down > 400px and scrolls smoothly back to top on click.
 */
export function BackToTopButton({
  lang,
  offsetAbovePill = false,
}: BackToTopButtonProps) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setVisible(window.scrollY > 400);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  if (!visible) return null;

  const ariaLabel = lang === 'pl' ? 'Wróć na górę strony' : 'Back to top';

  return (
    <button
      type="button"
      data-testid="back-to-top-btn"
      aria-label={ariaLabel}
      title={ariaLabel}
      onClick={() => {
        triggerHaptic(10);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }}
      className={`fixed right-4 sm:right-6 z-40 w-11 h-11 rounded-full flex items-center justify-center bg-white/88 hover:bg-white dark:bg-[#161822]/88 dark:hover:bg-[#1E202C] backdrop-blur-2xl border border-black/[0.09] dark:border-white/[0.14] text-[#1D1D1F] dark:text-[#F5F5F7] hover:text-[#0A84FF] dark:hover:text-[#64D2FF] shadow-[0_14px_32px_-10px_rgba(15,23,42,0.28)] dark:shadow-[0_18px_38px_-10px_rgba(0,0,0,0.85)] transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 active:scale-[0.94] cursor-pointer apple-popover-enter ${
        offsetAbovePill
          ? 'bottom-[138px] md:bottom-[86px]'
          : 'bottom-[82px] md:bottom-6'
      }`}
    >
      <ArrowUp className="w-4 h-4" strokeWidth={2.3} aria-hidden="true" />
    </button>
  );
}
