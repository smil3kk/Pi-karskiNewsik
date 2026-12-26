import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

export interface SectionErrorBoundaryProps {
  children: ReactNode;
  sectionName?: string;
  resetKey?: string | number | null;
  compact?: boolean;
  onReset?: () => void;
}

interface SectionErrorBoundaryState {
  hasError: boolean;
}

/**
 * Isolates runtime render errors to a single tab or modal so an unexpected
 * payload never takes down the entire VeloGoal application.
 */
export class SectionErrorBoundary extends Component<
  SectionErrorBoundaryProps,
  SectionErrorBoundaryState
> {
  public state: SectionErrorBoundaryState = { hasError: false };

  public static getDerivedStateFromError(): SectionErrorBoundaryState {
    return { hasError: true };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    if (typeof console !== 'undefined' && typeof console.warn === 'function') {
      console.warn(
        `[VeloGoal] SectionErrorBoundary caught error${
          this.props.sectionName ? ` (${this.props.sectionName})` : ''
        }:`,
        error?.message || error,
        info?.componentStack?.split('\n').slice(0, 3).join(' ')
      );
    }
  }

  public componentDidUpdate(prevProps: SectionErrorBoundaryProps): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false });
    }
  }

  private handleReset = (): void => {
    this.setState({ hasError: false });
    this.props.onReset?.();
  };

  public render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const { compact = false, sectionName } = this.props;

    return (
      <div
        role="alert"
        data-testid="section-error-fallback"
        className={`rounded-[22px] border border-black/[0.08] dark:border-white/[0.10] bg-white/85 dark:bg-[#12141C]/90 backdrop-blur-xl text-center flex flex-col items-center justify-center gap-3 shadow-lg ${
          compact ? 'p-5 my-3' : 'p-6 sm:p-8 my-6 max-w-lg mx-auto'
        }`}
      >
        <div className="w-10 h-10 rounded-full bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-500 dark:text-amber-400">
          <AlertTriangle className="w-5 h-5" aria-hidden="true" />
        </div>

        <div className="space-y-1">
          <p className="text-sm font-bold text-[#1D1D1F] dark:text-[#F5F5F7]">
            Coś poszło nie tak w tej sekcji
          </p>
          {sectionName && (
            <p className="text-xs text-[#6E6E73] dark:text-[#8E8E93]">
              {sectionName}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={this.handleReset}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0A84FF] hover:bg-[#0071E3] text-white text-xs font-semibold transition-all active:scale-[0.98] cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Spróbuj ponownie</span>
        </button>
      </div>
    );
  }
}
