import { AnimatePresence, motion } from 'motion/react';
import { CheckCircle2, X } from 'lucide-react';
import type { ToastMessage } from '../types/portal';

interface ToastStackProps {
  toasts: ToastMessage[];
  onDismiss?: (id: number) => void;
}

export function ToastStack({ toasts, onDismiss }: ToastStackProps) {
  return (
    <div
      aria-live="polite"
      className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] md:bottom-6 right-3 left-3 sm:left-auto sm:right-6 z-[60] flex flex-col items-end gap-2 sm:max-w-sm pointer-events-none"
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            role="status"
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 460, damping: 32 }}
            className={`pointer-events-auto relative overflow-hidden w-full sm:w-auto flex items-center gap-2.5 px-4 py-3 rounded-xl bg-[#111520]/95 backdrop-blur-xl border shadow-2xl text-xs sm:text-sm font-semibold text-white ${
              toast.tone === 'cyan'
                ? 'border-[#00E5FF]/55 shadow-[0_12px_30px_-14px_rgba(0,229,255,0.45)]'
                : 'border-[#C6FF00]/55 shadow-[0_12px_30px_-14px_rgba(198,255,0,0.45)]'
            }`}
          >
            <CheckCircle2
              className={`w-4 h-4 shrink-0 ${
                toast.tone === 'cyan' ? 'text-[#00E5FF]' : 'text-[#C6FF00]'
              }`}
              aria-hidden="true"
            />
            <span className="flex-1 leading-snug">{toast.text}</span>
            {onDismiss && (
              <button
                type="button"
                onClick={() => onDismiss(toast.id)}
                aria-label="Dismiss notification"
                className="p-1 -mr-1 rounded-md text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
