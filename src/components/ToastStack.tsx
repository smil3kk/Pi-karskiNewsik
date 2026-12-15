import { CheckCircle2 } from 'lucide-react';
import type { ToastMessage } from '../types/portal';

interface ToastStackProps {
  toasts: ToastMessage[];
}

export function ToastStack({ toasts }: ToastStackProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-20 md:bottom-6 right-4 sm:right-6 z-[60] flex flex-col gap-2 max-w-sm pointer-events-none"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="status"
          className={`pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-xl bg-[#111520]/95 backdrop-blur-xl border shadow-2xl text-xs sm:text-sm font-semibold text-white ${
            toast.tone === 'cyan'
              ? 'border-[#00E5FF]/50'
              : 'border-[#C6FF00]/50'
          }`}
        >
          <CheckCircle2
            className={`w-4 h-4 shrink-0 ${
              toast.tone === 'cyan' ? 'text-[#00E5FF]' : 'text-[#C6FF00]'
            }`}
            aria-hidden="true"
          />
          <span>{toast.text}</span>
        </div>
      ))}
    </div>
  );
}
