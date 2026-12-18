import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle2, Info, X } from 'lucide-react';
import type { ToastMessage } from '../types/portal';

interface ToastStackProps {
  toasts: ToastMessage[];
  onDismiss?: (id: number) => void;
  offsetAbovePill?: boolean;
}

export function ToastStack({
  toasts,
  onDismiss,
  offsetAbovePill = false,
}: ToastStackProps) {
  return (
    <div
      aria-live="polite"
      className={`fixed right-3 left-3 sm:left-auto sm:right-6 z-[60] flex flex-col items-end gap-2.5 sm:max-w-sm pointer-events-none transition-all duration-200 ${
        offsetAbovePill
          ? 'bottom-[calc(9rem_+_env(safe-area-inset-bottom,0px))] md:bottom-20'
          : 'bottom-[calc(5.25rem_+_env(safe-area-inset-bottom,0px))] md:bottom-6'
      }`}
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast) => {
          const isGold = toast.tone === 'gold';
          return (
            <motion.div
              key={toast.id}
              role="status"
              initial={{ opacity: 0, y: 14, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 460, damping: 32 }}
              className={`pointer-events-auto relative overflow-hidden w-full sm:w-auto flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-white/92 dark:bg-[#161822]/92 backdrop-blur-2xl border shadow-[0_18px_40px_-16px_rgba(0,0,0,0.28)] dark:shadow-[0_18px_40px_-14px_rgba(0,0,0,0.85)] text-xs sm:text-sm font-medium text-[#1D1D1F] dark:text-[#F5F5F7] ${
                isGold
                  ? 'border-[#FFB340]/45'
                  : 'border-[#0A84FF]/35'
              }`}
            >
              {isGold ? (
                <Info className="w-4 h-4 shrink-0 text-[#B87300] dark:text-[#FFB340]" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-[#0A84FF]" aria-hidden="true" />
              )}
              <span className="flex-1 leading-snug">{toast.text}</span>
              {onDismiss && (
                <button
                  type="button"
                  onClick={() => onDismiss(toast.id)}
                  aria-label="Dismiss notification"
                  className="p-1 -mr-1 rounded-full text-[#86868B] hover:text-[#1D1D1F] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
