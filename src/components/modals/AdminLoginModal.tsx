import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { AlertCircle, Loader2, Lock, ShieldCheck, Unlock, X } from 'lucide-react';

const ADMIN_AUTH_CHANGE_EVENT = 'vg-admin-auth-change';

interface AdminLoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthenticated: () => void;
}

function broadcastAdminAuthChange(authenticated: boolean): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent(ADMIN_AUTH_CHANGE_EVENT, { detail: { authenticated } })
  );
}

export function AdminLoginModal({
  isOpen,
  onClose,
  onAuthenticated,
}: AdminLoginModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const titleId = useId();
  const inputId = useId();

  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Sync React open state with native top-layer <dialog>.showModal()
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      if (!dialog.open) {
        try {
          dialog.showModal();
        } catch {
          // Fallback if already open in another state
        }
      }
      setError(null);
      window.requestAnimationFrame(() => {
        inputRef.current?.focus();
      });
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  // Light-dismiss fallback for browsers without native dialog `closedby="any"`
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !isOpen) return;
    if ('closedBy' in HTMLDialogElement.prototype) return;

    const isOutside = (e: PointerEvent) => {
      const rect = dialog.getBoundingClientRect();
      return (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      );
    };

    let pressedOutside = false;
    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e) && !isSubmitting) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener('pointerdown', onPointerDown);
    dialog.addEventListener('pointerup', onPointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointerup', onPointerUp);
    };
  }, [isOpen, isSubmitting]);

  const handleClose = useCallback(() => {
    if (isSubmitting) return;
    setPassword('');
    setError(null);
    onClose();
  }, [isSubmitting, onClose]);

  const handleSubmit = useCallback(
    async (e: FormEvent) => {
      e.preventDefault();
      if (isSubmitting) return;

      const entered = password.trim();
      if (!entered) {
        setError('Wpisz hasło administratora.');
        return;
      }

      setIsSubmitting(true);
      setError(null);

      try {
        const res = await fetch('/api/admin-auth', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ password: entered }),
        });

        let data: { ok?: boolean; error?: string } = {};
        try {
          data = (await res.json()) as { ok?: boolean; error?: string };
        } catch {
          data = {};
        }

        if (res.ok && data.ok) {
          setPassword('');
          setError(null);
          broadcastAdminAuthChange(true);
          onAuthenticated();
          return;
        }

        if (res.status === 429) {
          const retryAfter = res.headers.get('Retry-After');
          const retryMins = retryAfter ? Math.max(1, Math.ceil(Number(retryAfter) / 60)) : null;
          setError(
            data.error ||
              (retryMins
                ? `Zbyt wiele nieudanych prób logowania. Odczekaj ok. ${retryMins} min przed kolejną próbą.`
                : 'Zbyt wiele nieudanych prób logowania. Spróbuj ponownie za kilkanaście minut.')
          );
          return;
        }

        if (res.status === 503) {
          setError('Logowanie administratora nie jest skonfigurowane na serwerze.');
          return;
        }

        setError(data.error || 'Nieprawidłowe hasło. Sprawdź dane i spróbuj ponownie.');
      } catch {
        setError('Błąd połączenia z serwerem autoryzacji. Sprawdź sieć i spróbuj ponownie.');
      } finally {
        setIsSubmitting(false);
      }
    },
    [isSubmitting, onAuthenticated, password]
  );

  if (!isOpen) return null;

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as Record<string, string>)}
      aria-labelledby={titleId}
      data-testid="admin-login-modal"
      onClose={() => {
        if (dialogRef.current) {
          dialogRef.current.returnValue = '';
        }
        handleClose();
      }}
      onCancel={(e) => {
        if (isSubmitting) {
          e.preventDefault();
        }
      }}
      className="vg-admin-dialog m-auto w-[calc(100%-2rem)] max-w-sm rounded-[26px] bg-[#10121A]/96 backdrop-blur-2xl border border-white/[0.12] shadow-[0_32px_96px_rgba(0,0,0,0.72)] p-0 text-white overflow-hidden"
    >
      <div className="p-6 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-2xl bg-[#0A84FF]/18 border border-[#0A84FF]/38 text-[#5AC8FA] flex items-center justify-center shrink-0">
              <Lock className="w-4 h-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h1
                id={titleId}
                className="font-display font-bold text-base tracking-[-0.015em] text-white truncate"
              >
                VeloGoal Admin
              </h1>
              <p className="text-[11px] text-slate-400 flex items-center gap-1">
                <ShieldCheck className="w-3 h-3 text-[#30D158] shrink-0" aria-hidden="true" />
                <span>Weryfikacja serwerowa · HttpOnly</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleClose}
            aria-label="Zamknij okno logowania"
            className="w-9 h-9 rounded-full bg-white/[0.08] hover:bg-white/[0.15] disabled:opacity-50 flex items-center justify-center text-slate-200 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor={inputId}
              className="text-xs font-semibold text-slate-300 block"
            >
              Hasło dostępu
            </label>
            <input
              ref={inputRef}
              id={inputId}
              data-testid="admin-login-password-input"
              type="password"
              autoComplete="current-password"
              autoFocus
              disabled={isSubmitting}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Wpisz hasło administratora"
              className="w-full min-h-[46px] px-4 py-3 rounded-2xl bg-white/[0.06] border border-white/[0.12] focus:border-[#0A84FF] focus:ring-2 focus:ring-[#0A84FF]/35 disabled:opacity-60 outline-none text-sm text-white placeholder:text-slate-500 transition-colors"
            />
            {error && (
              <p
                role="alert"
                data-testid="admin-login-error"
                className="flex items-start gap-1.5 text-xs font-medium text-[#FF6482] pt-0.5 leading-snug"
              >
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{error}</span>
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            data-testid="admin-login-submit"
            className="w-full min-h-[46px] py-3 px-4 rounded-2xl bg-[#0A84FF] hover:bg-[#2997FF] disabled:opacity-65 font-semibold text-sm text-white transition-colors cursor-pointer flex items-center justify-center gap-2 shadow-[0_10px_28px_-10px_rgba(10,132,255,0.8)]"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Weryfikacja…</span>
              </>
            ) : (
              <>
                <Unlock className="w-4 h-4" aria-hidden="true" />
                <span>Zaloguj do Panelu</span>
              </>
            )}
          </button>
        </form>
      </div>
    </dialog>
  );
}
