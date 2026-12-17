import type { AutopostLanguage } from './app-settings-store';
import type { MatchAnalysisStore } from './match-store';
import type {
  SocialPostQueueRecord,
  SocialPostQueueStore,
  SocialPostType,
} from './social-queue-store';

export const META_GRAPH_API_BASE = 'https://graph.facebook.com/v21.0';
export const DEFAULT_POLL_MAX_RETRIES = 5;
export const DEFAULT_POLL_INTERVAL_MS = 2000;

export interface MetaGraphErrorDetail {
  message?: string;
  type?: string;
  code?: number;
  error_subcode?: number;
  error_user_title?: string;
  error_user_msg?: string;
  fbtrace_id?: string;
}

export interface MetaGraphErrorPayload {
  error?: MetaGraphErrorDetail;
}

export interface ParsedMetaApiError {
  httpStatus: number;
  code?: number;
  subcode?: number;
  type?: string;
  message: string;
  fbtraceId?: string;
  formatted: string;
}

export interface InstagramEnvConfig {
  igUserId: string;
  igAccessToken: string;
  appUrl: string;
}

export interface InstagramClientOptions {
  igUserId?: string;
  igAccessToken?: string;
  appUrl?: string;
  graphApiBaseUrl?: string;
  pollMaxRetries?: number;
  pollIntervalMs?: number;
  fetchImpl?: typeof fetch;
  sleepImpl?: (ms: number) => Promise<void>;
}

export interface PublishToInstagramInput {
  imageUrl: string;
  caption: string;
}

export interface PublishToInstagramSuccess {
  ok: true;
  creationId: string;
  igMediaId: string;
  igPermalink: string | null;
  statusChecks: number;
}

export interface PublishToInstagramFailure {
  ok: false;
  creationId?: string;
  error: ParsedMetaApiError;
  statusChecks: number;
}

export type PublishToInstagramOutcome =
  | PublishToInstagramSuccess
  | PublishToInstagramFailure;

export interface InstagramQueuePublishOptions extends InstagramClientOptions {
  queueStore: SocialPostQueueStore;
  logStore?: MatchAnalysisStore;
  autopostLanguage?: AutopostLanguage;
  now?: () => Date;
}

export interface InstagramPublishResult {
  ok: boolean;
  item: SocialPostQueueRecord;
  igMediaId?: string;
  creationId?: string;
  error?: string;
  parsedError?: ParsedMetaApiError;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function resolveInstagramConfig(
  options?: InstagramClientOptions
): InstagramEnvConfig {
  const igUserId = (
    options?.igUserId ??
    process.env.IG_USER_ID ??
    process.env.INSTAGRAM_BUSINESS_ACCOUNT_ID ??
    ''
  ).trim();

  const igAccessToken = (
    options?.igAccessToken ??
    process.env.IG_ACCESS_TOKEN ??
    process.env.INSTAGRAM_ACCESS_TOKEN ??
    process.env.META_ACCESS_TOKEN ??
    ''
  ).trim();

  const rawAppUrl = (
    options?.appUrl ??
    process.env.NEXT_PUBLIC_APP_URL ??
    process.env.APP_URL ??
    ''
  ).trim();

  const appUrl =
    rawAppUrl && rawAppUrl !== 'MY_APP_URL'
      ? rawAppUrl.replace(/\/+$/, '')
      : '';

  return { igUserId, igAccessToken, appUrl };
}

export function buildPublicOgImageUrl(
  params: {
    type: SocialPostType;
    id: string;
    lang: AutopostLanguage;
    graphicUrl?: string;
  },
  appUrl: string
): string {
  if (params.graphicUrl && /^https:\/\//i.test(params.graphicUrl)) {
    return params.graphicUrl;
  }

  const relativePath =
    params.graphicUrl && params.graphicUrl.startsWith('/')
      ? params.graphicUrl
      : `/api/og/${params.type}/${encodeURIComponent(params.id)}?format=ig&lang=${params.lang}`;

  const cleanBase = appUrl.replace(/\/+$/, '');
  if (!cleanBase) return relativePath;
  return `${cleanBase}${relativePath}`;
}

export function parseMetaApiError(
  httpStatus: number,
  payload: unknown,
  rawBody: string
): ParsedMetaApiError {
  const detail =
    payload && typeof payload === 'object' && 'error' in payload
      ? (payload as MetaGraphErrorPayload).error
      : undefined;

  if (detail && typeof detail === 'object') {
    const code = typeof detail.code === 'number' ? detail.code : undefined;
    const subcode =
      typeof detail.error_subcode === 'number' ? detail.error_subcode : undefined;
    const type = typeof detail.type === 'string' ? detail.type : undefined;
    const fbtraceId =
      typeof detail.fbtrace_id === 'string' ? detail.fbtrace_id : undefined;

    const baseMsg =
      detail.error_user_msg ||
      detail.message ||
      rawBody ||
      'Unknown Meta Graph API error';

    const codeLabel =
      code !== undefined
        ? `code ${code}${subcode !== undefined ? `/${subcode}` : ''}`
        : `HTTP ${httpStatus}`;
    const typeLabel = type ? ` [${type}]` : '';
    const hint =
      code === 190
        ? ' — Access token expired or invalid; refresh IG_ACCESS_TOKEN.'
        : code === 4 || code === 17 || code === 32
          ? ' — Meta API rate limit reached.'
          : code === 10 || code === 200
            ? ' — Missing instagram_content_publish permission.'
            : '';
    const traceLabel = fbtraceId ? ` (fbtrace_id: ${fbtraceId})` : '';

    return {
      httpStatus,
      code,
      subcode,
      type,
      message: baseMsg,
      fbtraceId,
      formatted: `Meta Graph API (${codeLabel})${typeLabel}: ${baseMsg}${hint}${traceLabel}`,
    };
  }

  const fallbackMessage = rawBody?.trim() || `HTTP ${httpStatus} error`;
  return {
    httpStatus,
    message: fallbackMessage,
    formatted: `Meta Graph API (HTTP ${httpStatus}): ${fallbackMessage}`,
  };
}

async function safeParseJson(res: Response): Promise<{
  text: string;
  json: Record<string, unknown> | null;
}> {
  const text = await res.text();
  try {
    const parsed = JSON.parse(text);
    return {
      text,
      json:
        parsed && typeof parsed === 'object'
          ? (parsed as Record<string, unknown>)
          : null,
    };
  } catch {
    return { text, json: null };
  }
}

/**
 * Official Meta Instagram Graph API v21.0 two-step publishing workflow:
 * 1. Create container: POST /{IG_USER_ID}/media
 * 2. Poll container readiness: GET /{creation_id}?fields=status_code (up to 5 retries, 2s intervals)
 * 3. Publish container: POST /{IG_USER_ID}/media_publish
 */
export async function publishPhotoToInstagram(
  input: PublishToInstagramInput,
  options?: InstagramClientOptions
): Promise<PublishToInstagramOutcome> {
  const config = resolveInstagramConfig(options);
  const graphBase = (options?.graphApiBaseUrl ?? META_GRAPH_API_BASE).replace(/\/+$/, '');
  const fetchFn = options?.fetchImpl ?? fetch;
  const sleepFn = options?.sleepImpl ?? defaultSleep;
  const maxRetries = options?.pollMaxRetries ?? DEFAULT_POLL_MAX_RETRIES;
  const pollIntervalMs = options?.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS;

  if (!config.igUserId || !config.igAccessToken) {
    return {
      ok: false,
      statusChecks: 0,
      error: {
        httpStatus: 0,
        type: 'ConfigurationError',
        message: 'IG_USER_ID or IG_ACCESS_TOKEN is not configured.',
        formatted:
          'Meta Graph API configuration error: set IG_USER_ID and IG_ACCESS_TOKEN in environment variables.',
      },
    };
  }

  if (!/^https:\/\//i.test(input.imageUrl)) {
    return {
      ok: false,
      statusChecks: 0,
      error: {
        httpStatus: 0,
        type: 'ConfigurationError',
        message: `image_url must be a public HTTPS URL (got "${input.imageUrl}").`,
        formatted:
          'NEXT_PUBLIC_APP_URL must be configured with a public https:// URL so Meta Graph API can fetch the OG poster PNG.',
      },
    };
  }

  // STEP 1: Create IG Media Container
  let creationId: string;
  try {
    const createRes = await fetchFn(
      `${graphBase}/${encodeURIComponent(config.igUserId)}/media`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          image_url: input.imageUrl,
          caption: input.caption,
          access_token: config.igAccessToken,
        }),
      }
    );

    const { text, json } = await safeParseJson(createRes);
    if (!createRes.ok || !json || typeof json.id !== 'string') {
      return {
        ok: false,
        statusChecks: 0,
        error: parseMetaApiError(createRes.status, json, text),
      };
    }
    creationId = json.id;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      statusChecks: 0,
      error: {
        httpStatus: 0,
        type: 'NetworkError',
        message: msg,
        formatted: `Meta Graph API network error during container creation: ${msg}`,
      },
    };
  }

  // STEP 2A: Poll container readiness (`GET /{creation_id}?fields=status_code`) up to 5 retries @ 2s
  let statusChecks = 0;
  let lastStatusCode = 'UNKNOWN';

  for (let attempt = 1; attempt <= maxRetries; attempt += 1) {
    statusChecks = attempt;
    try {
      const statusUrl = `${graphBase}/${encodeURIComponent(
        creationId
      )}?fields=status_code,status&access_token=${encodeURIComponent(
        config.igAccessToken
      )}`;
      const statusRes = await fetchFn(statusUrl, { method: 'GET' });
      const { text, json } = await safeParseJson(statusRes);

      if (!statusRes.ok || !json) {
        return {
          ok: false,
          creationId,
          statusChecks,
          error: parseMetaApiError(statusRes.status, json, text),
        };
      }

      const statusCode =
        typeof json.status_code === 'string'
          ? json.status_code.toUpperCase()
          : 'UNKNOWN';
      lastStatusCode = statusCode;

      if (statusCode === 'FINISHED' || statusCode === 'PUBLISHED') {
        break;
      }

      if (statusCode === 'ERROR' || statusCode === 'EXPIRED') {
        const detail =
          typeof json.status === 'string' && json.status.trim()
            ? json.status.trim()
            : `Container entered terminal state ${statusCode}`;
        return {
          ok: false,
          creationId,
          statusChecks,
          error: {
            httpStatus: statusRes.status,
            type: 'ContainerStatusError',
            message: detail,
            formatted: `Meta Graph API container ${creationId} failed (${statusCode}): ${detail}`,
          },
        };
      }

      if (attempt < maxRetries) {
        await sleepFn(pollIntervalMs);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return {
        ok: false,
        creationId,
        statusChecks,
        error: {
          httpStatus: 0,
          type: 'NetworkError',
          message: msg,
          formatted: `Meta Graph API network error while polling container ${creationId}: ${msg}`,
        },
      };
    }
  }

  if (lastStatusCode !== 'FINISHED' && lastStatusCode !== 'PUBLISHED') {
    return {
      ok: false,
      creationId,
      statusChecks,
      error: {
        httpStatus: 408,
        type: 'ContainerNotReady',
        message: `Container ${creationId} did not reach FINISHED after ${maxRetries} checks (last status_code=${lastStatusCode}).`,
        formatted: `Meta Graph API container ${creationId} timeout after ${maxRetries} retries (last status_code=${lastStatusCode}).`,
      },
    };
  }

  // STEP 2B: Publish Container (`POST /{IG_USER_ID}/media_publish`)
  let igMediaId: string;
  try {
    const publishRes = await fetchFn(
      `${graphBase}/${encodeURIComponent(config.igUserId)}/media_publish`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          creation_id: creationId,
          access_token: config.igAccessToken,
        }),
      }
    );

    const { text, json } = await safeParseJson(publishRes);
    if (!publishRes.ok || !json || typeof json.id !== 'string') {
      return {
        ok: false,
        creationId,
        statusChecks,
        error: parseMetaApiError(publishRes.status, json, text),
      };
    }
    igMediaId = json.id;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      creationId,
      statusChecks,
      error: {
        httpStatus: 0,
        type: 'NetworkError',
        message: msg,
        formatted: `Meta Graph API network error during media_publish: ${msg}`,
      },
    };
  }

  // Best-effort permalink retrieval
  let igPermalink: string | null = null;
  try {
    const permalinkRes = await fetchFn(
      `${graphBase}/${encodeURIComponent(
        igMediaId
      )}?fields=permalink&access_token=${encodeURIComponent(config.igAccessToken)}`,
      { method: 'GET' }
    );
    if (permalinkRes.ok) {
      const { json } = await safeParseJson(permalinkRes);
      if (json && typeof json.permalink === 'string') {
        igPermalink = json.permalink;
      }
    }
  } catch {
    // Permalink lookup is optional
  }

  return {
    ok: true,
    creationId,
    igMediaId,
    igPermalink,
    statusChecks,
  };
}

/**
 * Publishes an existing `SocialPostQueue` item to Instagram, updating its status (`PUBLISHED` or `FAILED`),
 * capturing `igMediaId` / `errorMessage`, and logging a detailed record to `SystemLog`.
 */
export async function publishQueueItemToInstagram(
  queueRecordId: string,
  options: InstagramQueuePublishOptions
): Promise<InstagramPublishResult> {
  const existing = options.queueStore.getById(queueRecordId);
  if (!existing) {
    throw new Error(`Queue item "${queueRecordId}" not found.`);
  }

  const config = resolveInstagramConfig(options);
  const lang = existing.lang ?? options.autopostLanguage ?? 'pl';
  const imageUrl = buildPublicOgImageUrl(
    {
      type: existing.contentType ?? existing.type,
      id: existing.referenceId ?? existing.itemId,
      lang,
      graphicUrl: existing.graphicUrl,
    },
    config.appUrl
  );

  const outcome = await publishPhotoToInstagram(
    { imageUrl, caption: existing.caption },
    options
  );

  if (!outcome.ok) {
    const updated =
      options.queueStore.markFailed(existing.id, outcome.error.formatted) ?? existing;

    options.logStore?.appendSystemLog({
      level: 'ERROR',
      category: 'INSTAGRAM',
      message: `Instagram publish FAILED for ${existing.id} (${existing.contentType}/${existing.referenceId}): ${outcome.error.formatted}`,
      meta: {
        queueId: existing.id,
        contentType: existing.contentType,
        referenceId: existing.referenceId,
        imageUrl,
        creationId: outcome.creationId ?? null,
        httpStatus: outcome.error.httpStatus,
        metaErrorCode: outcome.error.code ?? null,
        metaErrorSubcode: outcome.error.subcode ?? null,
        metaErrorType: outcome.error.type ?? null,
        fbtraceId: outcome.error.fbtraceId ?? null,
      },
    });

    return {
      ok: false,
      item: updated,
      creationId: outcome.creationId,
      error: outcome.error.formatted,
      parsedError: outcome.error,
    };
  }

  const publishedAt = (options.now ? options.now() : new Date()).toISOString();
  const updated =
    options.queueStore.markPublished(existing.id, {
      igCreationId: outcome.creationId,
      igMediaId: outcome.igMediaId,
      igPermalink: outcome.igPermalink,
      publishedAt,
    }) ?? existing;

  options.logStore?.appendSystemLog({
    level: 'INFO',
    category: 'INSTAGRAM',
    message: `Instagram post PUBLISHED (${existing.contentType}/${existing.referenceId}) -> igMediaId=${outcome.igMediaId} (checks=${outcome.statusChecks}).`,
    meta: {
      queueId: existing.id,
      contentType: existing.contentType,
      referenceId: existing.referenceId,
      creationId: outcome.creationId,
      igMediaId: outcome.igMediaId,
      igPermalink: outcome.igPermalink,
      statusChecks: outcome.statusChecks,
    },
  });

  return {
    ok: true,
    item: updated,
    igMediaId: outcome.igMediaId,
    creationId: outcome.creationId,
  };
}
