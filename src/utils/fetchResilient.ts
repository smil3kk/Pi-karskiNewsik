/**
 * Lightweight resilient JSON fetch helper for VeloGoal client API calls.
 * - Combines an internal AbortController timeout (6500ms default) with caller AbortSignal.
 * - Performs 1 automatic retry with 400ms backoff ONLY on network drop, timeout, or 5xx.
 * - Never retries 4xx responses (401/403/404/etc.) or caller-initiated aborts.
 * - Surfaces clean, user-friendly Polish error copy instead of silent hangs or raw errors.
 */

export const FRIENDLY_CONNECTION_ERROR_PL =
  'Chwilowy problem z połączeniem — kliknij, aby odświeżyć';
export const FRIENDLY_CONNECTION_ERROR_EN =
  'Temporary connection issue — click to refresh';

export const DEFAULT_RESILIENT_TIMEOUT_MS = 6500;
export const DEFAULT_RESILIENT_RETRIES = 1;
export const DEFAULT_RESILIENT_RETRY_DELAY_MS = 400;

export interface FetchJsonResilientOptions extends Omit<RequestInit, 'signal'> {
  /** Per-attempt timeout in milliseconds (default: 6500). */
  timeoutMs?: number;
  /** Automatic retries on network drop, timeout, or 5xx (default: 1). */
  retries?: number;
  /** Backoff delay before retry in milliseconds (default: 400). */
  retryDelayMs?: number;
  /** Optional caller AbortSignal combined with the internal timeout signal. */
  signal?: AbortSignal;
  /** Injectable fetch implementation (primarily for unit tests). */
  fetchFn?: typeof fetch;
}

export class ResilientFetchError extends Error {
  readonly status?: number;
  readonly isTimeout: boolean;
  readonly isNetworkError: boolean;
  readonly userMessage: string;
  readonly technicalMessage: string;

  constructor(params: {
    status?: number;
    isTimeout?: boolean;
    isNetworkError?: boolean;
    technicalMessage: string;
    userMessage?: string;
    cause?: unknown;
  }) {
    const userMessage = params.userMessage ?? FRIENDLY_CONNECTION_ERROR_PL;
    super(userMessage);
    this.name = 'ResilientFetchError';
    this.status = params.status;
    this.isTimeout = Boolean(params.isTimeout);
    this.isNetworkError = Boolean(params.isNetworkError);
    this.userMessage = userMessage;
    this.technicalMessage = params.technicalMessage;
    if (params.cause !== undefined) {
      (this as Error & { cause?: unknown }).cause = params.cause;
    }
  }
}

function createAbortError(): Error {
  if (typeof DOMException !== 'undefined') {
    return new DOMException('The operation was aborted.', 'AbortError');
  }
  const err = new Error('The operation was aborted.');
  err.name = 'AbortError';
  return err;
}

function isRetryableStatus(status: number): boolean {
  return status >= 500 && status <= 599;
}

function sleepWithSignal(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    return Promise.reject(createAbortError());
  }
  if (ms <= 0) {
    return Promise.resolve();
  }
  return new Promise<void>((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(createAbortError());
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export function formatFriendlyApiError(
  _err: unknown,
  lang: 'pl' | 'en' = 'pl'
): string {
  return lang === 'pl'
    ? FRIENDLY_CONNECTION_ERROR_PL
    : FRIENDLY_CONNECTION_ERROR_EN;
}

export async function fetchJsonResilient<T>(
  url: string,
  options: FetchJsonResilientOptions = {}
): Promise<T> {
  const {
    timeoutMs = DEFAULT_RESILIENT_TIMEOUT_MS,
    retries = DEFAULT_RESILIENT_RETRIES,
    retryDelayMs = DEFAULT_RESILIENT_RETRY_DELAY_MS,
    signal: callerSignal,
    fetchFn = fetch,
    headers: rawHeaders,
    ...restInit
  } = options;

  if (callerSignal?.aborted) {
    throw createAbortError();
  }

  const maxAttempts = Math.max(1, 1 + Math.max(0, retries));
  const headers = new Headers(rawHeaders);
  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json');
  }

  let lastError: ResilientFetchError | null = null;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    if (callerSignal?.aborted) {
      throw createAbortError();
    }

    const controller = new AbortController();
    let timedOut = false;

    const onCallerAbort = () => {
      controller.abort();
    };
    callerSignal?.addEventListener('abort', onCallerAbort, { once: true });

    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);

    try {
      const res = await fetchFn(url, {
        ...restInit,
        headers,
        signal: controller.signal,
      });

      if (!res.ok) {
        const err = new ResilientFetchError({
          status: res.status,
          technicalMessage: `HTTP ${res.status}`,
        });
        if (isRetryableStatus(res.status) && attempt + 1 < maxAttempts) {
          lastError = err;
          clearTimeout(timer);
          callerSignal?.removeEventListener('abort', onCallerAbort);
          await sleepWithSignal(retryDelayMs, callerSignal);
          continue;
        }
        throw err;
      }

      const rawText = await res.text();
      const trimmed = rawText.trim();
      if (!trimmed || trimmed.startsWith('<')) {
        throw new ResilientFetchError({
          status: res.status,
          technicalMessage: 'non-JSON response',
        });
      }

      try {
        return JSON.parse(trimmed) as T;
      } catch (parseErr) {
        throw new ResilientFetchError({
          status: res.status,
          technicalMessage: 'invalid JSON response',
          cause: parseErr,
        });
      }
    } catch (err) {
      if (callerSignal?.aborted) {
        throw createAbortError();
      }

      if (err instanceof ResilientFetchError) {
        throw err;
      }

      const wrapped = new ResilientFetchError({
        isTimeout: timedOut,
        isNetworkError: !timedOut,
        technicalMessage: timedOut
          ? 'timeout'
          : err instanceof Error
            ? err.message
            : 'network error',
        cause: err,
      });

      if (attempt + 1 < maxAttempts) {
        lastError = wrapped;
        clearTimeout(timer);
        callerSignal?.removeEventListener('abort', onCallerAbort);
        await sleepWithSignal(retryDelayMs, callerSignal);
        continue;
      }

      throw wrapped;
    } finally {
      clearTimeout(timer);
      callerSignal?.removeEventListener('abort', onCallerAbort);
    }
  }

  throw (
    lastError ??
    new ResilientFetchError({
      isNetworkError: true,
      technicalMessage: 'network error',
    })
  );
}
