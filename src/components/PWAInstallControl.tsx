import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, PlusSquare, Share, Smartphone, WifiOff, X } from 'lucide-react';
import type { Language } from '../types/portal';
import { getBrandName } from '../../config/brand';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallControlProps {
  lang: Language;
  variant?: 'popover-button' | 'settings-card';
  onInstalled?: () => void;
}

/**
 * Zero-clutter Apple PWA Install control.
 * - Mounted quietly inside the Smart Cache Popover (and optionally Settings) — zero main-screen chrome added.
 * - Automatically hides itself when already running in standalone home-screen mode.
 * - Triggers native Chromium install when available, or opens an Apple frosted-glass guide for iOS Safari / desktop.
 */
export function PWAInstallControl({
  lang,
  variant = 'popover-button',
  onInstalled,
}: PWAInstallControlProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const brandName = getBrandName(lang);

  useEffect(() => {
    if (!showGuide) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowGuide(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showGuide]);

  if (isInstalled) {
    return null;
  }

  const labels =
    lang === 'pl'
      ? {
          btnInstall: 'Zainstaluj aplikację na telefonie',
          btnHomeScreen: 'Dodaj do ekranu głównego (PWA)',
          guideTitle: `Dodaj ${brandName} na ekran główny`,
          guideSubtitle:
            'Uruchamiaj portal pełnoekranowo jak natywną aplikację Apple Sports — bez paska adresu przeglądarki.',
          iosStep1Title: '1. Stuknij ikonę Udostępnij',
          iosStep1Desc:
            'W dolnym pasku Safari na iPhone lub w prawym górnym rogu na iPadzie.',
          iosStep2Title: '2. Wybierz „Dodaj do ekranu początkowego”',
          iosStep2Desc:
            'Stuknij „Dodaj” w prawym górnym rogu — gotowe!',
          otherStep1Title: 'Na iPhone (Safari)',
          otherStep1Desc:
            'Stuknij Udostępnij → „Dodaj do ekranu początkowego”.',
          otherStep2Title: 'Na Android (Chrome) lub desktop',
          otherStep2Desc:
            'Otwórz menu przeglądarki (⋮) i wybierz „Zainstaluj aplikację” / „Dodaj do ekranu głównego”.',
          closeBtn: 'Rozumiem',
        }
      : {
          btnInstall: 'Install App on Home Screen',
          btnHomeScreen: 'Add to Home Screen (PWA)',
          guideTitle: `Add ${brandName} to Home Screen`,
          guideSubtitle:
            'Launch full-screen like a native Apple Sports app with no browser address bar.',
          iosStep1Title: '1. Tap the Share button',
          iosStep1Desc:
            'Located in the bottom Safari toolbar on iPhone or top-right on iPad.',
          iosStep2Title: '2. Tap “Add to Home Screen”',
          iosStep2Desc:
            'Scroll down in the share sheet and tap Add — done!',
          otherStep1Title: 'On iPhone / iPad (Safari)',
          otherStep1Desc:
            'Tap Share → “Add to Home Screen”.',
          otherStep2Title: 'On Android (Chrome) or Desktop',
          otherStep2Desc:
            'Open browser menu (⋮) and choose “Install app” / “Add to Home screen”.',
          closeBtn: 'Got it',
        };

  const handleAction = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) onInstalled?.();
      return;
    }
    setShowGuide(true);
  };

  const modal =
    showGuide && typeof document !== 'undefined'
      ? createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={labels.guideTitle}
            data-testid="pwa-install-guide-modal"
            className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center p-3 sm:p-5 bg-black/55 backdrop-blur-md"
            onClick={() => setShowGuide(false)}
          >
            <div
              className="w-full max-w-md rounded-[28px] bg-white/[0.97] dark:bg-[#11131B]/[0.97] backdrop-blur-3xl border border-black/[0.09] dark:border-white/[0.14] shadow-[0_32px_80px_-20px_rgba(0,0,0,0.65)] p-5 sm:p-6 space-y-5 apple-popover-enter"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  <img
                    src="/velogoal-icon.png"
                    alt="VeloGoal"
                    className="w-12 h-12 rounded-[14px] object-cover shadow-[0_10px_24px_-8px_rgba(10,132,255,0.65)] shrink-0"
                  />
                  <div className="min-w-0">
                    <h3 className="text-base font-bold tracking-[-0.02em] text-[#1D1D1F] dark:text-[#F5F5F7] leading-snug">
                      {labels.guideTitle}
                    </h3>
                    <p className="text-xs text-[#6E6E73] dark:text-[#98989F] mt-0.5 leading-relaxed">
                      {labels.guideSubtitle}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label={labels.closeBtn}
                  className="w-8 h-8 rounded-full bg-black/[0.05] hover:bg-black/[0.09] dark:bg-white/[0.08] dark:hover:bg-white/[0.14] text-[#515154] dark:text-[#A1A1AA] inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <div className="space-y-2.5">
                <div className="rounded-2xl p-3.5 bg-black/[0.03] dark:bg-white/[0.045] border border-black/[0.06] dark:border-white/[0.08] flex items-start gap-3">
                  <div className="w-8 h-8 rounded-xl bg-[#0A84FF]/14 text-[#0A84FF] flex items-center justify-center shrink-0 mt-0.5">
                    <Share className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#1D1D1F] dark:text-[#F5F5F7]">
                      {isIOS ? labels.iosStep1Title : labels.otherStep1Title}
                    </div>
                    <p className="text-[11.5px] text-[#515154] dark:text-[#A1A1AA] mt-0.5 leading-relaxed">
                      {isIOS ? labels.iosStep1Desc : labels.otherStep1Desc}
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl p-3.5 bg-black/[0.03] dark:bg-white/[0.045] border border-black/[0.06] dark:border-white/[0.08] flex items-start gap-3">
                  <div className="w-8 h-8 rounded-xl bg-[#30D158]/14 text-[#1E8E3E] dark:text-[#30D158] flex items-center justify-center shrink-0 mt-0.5">
                    <PlusSquare className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#1D1D1F] dark:text-[#F5F5F7]">
                      {isIOS ? labels.iosStep2Title : labels.otherStep2Title}
                    </div>
                    <p className="text-[11.5px] text-[#515154] dark:text-[#A1A1AA] mt-0.5 leading-relaxed">
                      {isIOS ? labels.iosStep2Desc : labels.otherStep2Desc}
                    </p>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="w-full min-h-[42px] rounded-xl bg-[#0A84FF] hover:bg-[#0071E3] active:scale-[0.98] text-white text-xs font-semibold transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer shadow-[0_8px_20px_-8px_rgba(10,132,255,0.7)]"
              >
                {labels.closeBtn}
              </button>
            </div>
          </div>,
          document.body
        )
      : null;

  if (variant === 'settings-card') {
    return (
      <>
        <button
          type="button"
          data-testid="pwa-install-btn"
          onClick={handleAction}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-black/[0.05] hover:bg-black/[0.09] dark:bg-white/[0.08] dark:hover:bg-white/[0.14] border border-black/[0.07] dark:border-white/[0.11] text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] cursor-pointer"
        >
          {isInstallable ? (
            <Download className="w-3.5 h-3.5 text-[#0A84FF]" aria-hidden="true" />
          ) : (
            <Smartphone className="w-3.5 h-3.5 text-[#0A84FF]" aria-hidden="true" />
          )}
          <span>{isInstallable ? labels.btnInstall : labels.btnHomeScreen}</span>
        </button>
        {modal}
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        data-testid="pwa-install-btn"
        onClick={handleAction}
        className="w-full min-h-[40px] px-3.5 py-2 rounded-xl bg-black/[0.045] hover:bg-black/[0.085] dark:bg-white/[0.07] dark:hover:bg-white/[0.13] active:scale-[0.98] border border-black/[0.07] dark:border-white/[0.10] text-[#1D1D1F] dark:text-[#F5F5F7] text-xs font-semibold flex items-center justify-center gap-2 transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer"
      >
        {isInstallable ? (
          <Download className="w-3.5 h-3.5 text-[#30D158] shrink-0" aria-hidden="true" />
        ) : (
          <Smartphone className="w-3.5 h-3.5 text-[#0A84FF] shrink-0" aria-hidden="true" />
        )}
        <span>{isInstallable ? labels.btnInstall : labels.btnHomeScreen}</span>
      </button>
      {modal}
    </>
  );
}

/**
 * Non-intrusive connectivity pill — renders ONLY when offline (invisible during normal online use).
 */
export function OfflineIndicator({ lang }: { lang: Language }) {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      data-testid="offline-indicator"
      className="fixed bottom-20 md:bottom-5 left-4 z-50 inline-flex items-center gap-2 rounded-full bg-[#1D1D1F]/92 dark:bg-[#1C1E26]/95 backdrop-blur-2xl border border-[#FFB340]/40 px-3.5 py-2 text-xs font-semibold text-[#FFB340] shadow-[0_14px_34px_-10px_rgba(0,0,0,0.6)]"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>
        {lang === 'pl'
          ? 'Tryb offline — używasz zapisanego cache'
          : 'Offline Mode — Showing cached data'}
      </span>
    </div>
  );
}
