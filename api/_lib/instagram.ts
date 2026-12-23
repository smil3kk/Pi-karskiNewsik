const GRAPH_BASE = 'https://graph.facebook.com/v21.0';
const DEFAULT_APP_URL = 'https://velogoal.vercel.app';

export type IgPostCategory = 'news' | 'transfer' | 'match';

export interface OgParams {
  title: string;
  subtitle?: string;
  badge?: string;
  club?: string;
  img?: string;
  type?: 'news' | 'transfer' | 'match' | 'pick';
  handle?: string;
}

export interface IgPublishResult {
  ok: boolean;
  igMediaId?: string;
  creationId?: string;
  imageUrl?: string;
  error?: string;
  metaError?: unknown;
  status?: number;
}

export interface RecentIgPost {
  id: string;
  caption: string;
  timestamp?: string;
}

export function getAppBaseUrl(): string {
  const raw = (process.env.APP_URL || DEFAULT_APP_URL).trim();
  const withProto = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  return withProto.replace(/\/+$/, '');
}

export function getIgConfig(): { userId: string; accessToken: string } | null {
  const userId = (process.env.IG_USER_ID || '').trim();
  const accessToken = (process.env.IG_ACCESS_TOKEN || '').trim();
  if (!userId || !accessToken) return null;
  return { userId, accessToken };
}

export function buildOgImageUrl(params: OgParams): string {
  const base = getAppBaseUrl();
  const qs = new URLSearchParams();
  qs.set('title', params.title.trim().slice(0, 110));
  if (params.subtitle?.trim()) qs.set('subtitle', params.subtitle.trim().slice(0, 160));
  if (params.badge?.trim()) qs.set('badge', params.badge.trim().slice(0, 28));
  if (params.club?.trim()) qs.set('club', params.club.trim().slice(0, 36));
  if (
    params.img?.trim() &&
    /^https?:\/\//i.test(params.img.trim()) &&
    params.img.trim().length <= 450
  ) {
    qs.set('img', params.img.trim());
  }
  qs.set('type', params.type || 'news');
  qs.set('handle', (params.handle || '@velogoal3k').trim());
  return `${base}/api/og?${qs.toString()}`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function safeJson(res: Response): Promise<Record<string, unknown>> {
  const text = await res.text();
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return { raw: text, httpStatus: res.status };
  }
}

async function verifyImageUrlPreflight(imageUrl: string): Promise<{
  ok: boolean;
  status?: number;
  contentType?: string;
  bodyPreview?: string;
  error?: string;
}> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(imageUrl, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        Accept: 'image/jpeg,image/png,*/*;q=0.8',
        'User-Agent': 'VeloGoalPreflight/1.0',
      },
    });
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const isImage =
      contentType.startsWith('image/jpeg') || contentType.startsWith('image/png');

    if (res.status !== 200 || !isImage) {
      let bodyPreview = '';
      try {
        bodyPreview = (await res.text()).replace(/\s+/g, ' ').trim().slice(0, 260);
      } catch {
        bodyPreview = '';
      }
      return {
        ok: false,
        status: res.status,
        contentType: contentType || 'unknown',
        bodyPreview,
        error: `Preflight image_url nie zwrócił obrazka: HTTP ${res.status}, Content-Type: ${contentType || 'brak'}${bodyPreview ? ` — ${bodyPreview}` : ''}`,
      };
    }

    const buf = await res.arrayBuffer();
    if (buf.byteLength < 1000) {
      return {
        ok: false,
        status: res.status,
        contentType,
        error: `Preflight image_url zwrócił zbyt mały plik (${buf.byteLength} B).`,
      };
    }

    return { ok: true, status: res.status, contentType };
  } catch (err) {
    return {
      ok: false,
      error: `Preflight image_url nie powiódł się: ${
        err instanceof Error ? err.message : 'Błąd sieci'
      }`,
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function publishToInstagram(input: {
  imageUrl: string;
  caption: string;
}): Promise<IgPublishResult> {
  const cfg = getIgConfig();
  if (!cfg) {
    return {
      ok: false,
      status: 500,
      error:
        'Brak zmiennych środowiskowych IG_USER_ID lub IG_ACCESS_TOKEN na serwerze (Vercel Env Vars).',
    };
  }

  // Step 0: Server-side preflight check on image_url before calling Meta Graph API
  const preflight = await verifyImageUrlPreflight(input.imageUrl);
  if (!preflight.ok) {
    console.error('[instagram] image_url preflight failed', {
      imageUrl: input.imageUrl,
      preflight,
    });
    return {
      ok: false,
      status: 502,
      imageUrl: input.imageUrl,
      error: preflight.error || 'image_url nie zwraca poprawnego obrazu JPEG/PNG.',
    };
  }

  // Step 1: Create media container
  const createBody = new URLSearchParams({
    image_url: input.imageUrl,
    caption: input.caption,
    access_token: cfg.accessToken,
  });

  const createRes = await fetch(`${GRAPH_BASE}/${encodeURIComponent(cfg.userId)}/media`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: createBody.toString(),
  });
  const createJson = await safeJson(createRes);

  if (!createRes.ok || typeof createJson.id !== 'string') {
    const metaErrObj = createJson.error as Record<string, unknown> | undefined;
    console.error('[instagram] /media failed', {
      status: createRes.status,
      imageUrl: input.imageUrl,
      metaError: createJson,
    });
    return {
      ok: false,
      status: createRes.status || 502,
      imageUrl: input.imageUrl,
      error:
        (typeof metaErrObj?.message === 'string' && metaErrObj.message) ||
        `Meta Graph /media failed (HTTP ${createRes.status})`,
      metaError: createJson,
    };
  }

  const creationId = createJson.id;

  // Step 2: Poll container status up to 5 times (2s apart) until FINISHED
  let lastStatus = 'IN_PROGRESS';
  for (let attempt = 0; attempt < 5; attempt += 1) {
    await sleep(2000);
    const pollUrl = `${GRAPH_BASE}/${encodeURIComponent(
      creationId
    )}?fields=status_code&access_token=${encodeURIComponent(cfg.accessToken)}`;
    const pollRes = await fetch(pollUrl);
    const pollJson = await safeJson(pollRes);
    const statusCode =
      typeof pollJson.status_code === 'string' ? pollJson.status_code.toUpperCase() : '';
    if (statusCode) lastStatus = statusCode;

    if (statusCode === 'FINISHED') {
      break;
    }
    if (statusCode === 'ERROR' || statusCode === 'EXPIRED') {
      return {
        ok: false,
        status: 502,
        creationId,
        imageUrl: input.imageUrl,
        error: `Meta media container status: ${statusCode}`,
        metaError: pollJson,
      };
    }
  }

  // Step 3: Publish media container
  const publishBody = new URLSearchParams({
    creation_id: creationId,
    access_token: cfg.accessToken,
  });

  const publishRes = await fetch(
    `${GRAPH_BASE}/${encodeURIComponent(cfg.userId)}/media_publish`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: publishBody.toString(),
    }
  );
  const publishJson = await safeJson(publishRes);

  if (!publishRes.ok || typeof publishJson.id !== 'string') {
    const metaErrObj = publishJson.error as Record<string, unknown> | undefined;
    return {
      ok: false,
      status: publishRes.status || 502,
      creationId,
      imageUrl: input.imageUrl,
      error:
        (typeof metaErrObj?.message === 'string' && metaErrObj.message) ||
        `Meta Graph /media_publish failed (status=${lastStatus}, HTTP ${publishRes.status})`,
      metaError: publishJson,
    };
  }

  return {
    ok: true,
    status: 200,
    igMediaId: publishJson.id,
    creationId,
    imageUrl: input.imageUrl,
  };
}

export async function fetchRecentInstagramPosts(limit = 10): Promise<RecentIgPost[]> {
  const cfg = getIgConfig();
  if (!cfg) return [];

  try {
    const url = `${GRAPH_BASE}/${encodeURIComponent(
      cfg.userId
    )}/media?fields=caption,timestamp&limit=${Math.min(Math.max(limit, 1), 25)}&access_token=${encodeURIComponent(
      cfg.accessToken
    )}`;
    const res = await fetch(url);
    if (!res.ok) return [];
    const json = (await res.json()) as {
      data?: Array<{ id?: string; caption?: string; timestamp?: string }>;
    };
    return (json.data || [])
      .filter((item) => typeof item.id === 'string')
      .map((item) => ({
        id: item.id as string,
        caption: typeof item.caption === 'string' ? item.caption : '',
        timestamp: item.timestamp,
      }));
  } catch {
    return [];
  }
}

function toHashtag(raw: string): string {
  const cleaned = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/gi, 'l')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toLowerCase();
  return cleaned.length >= 2 ? `#${cleaned}` : '';
}

export function buildPolishCaption(input: {
  type: IgPostCategory | 'pick';
  title: string;
  subtitle?: string;
  club?: string;
  sourceName?: string;
}): string {
  const normalizedType: IgPostCategory =
    input.type === 'pick' ? 'match' : input.type;
  const clubTag = input.club ? toHashtag(input.club) : '';

  const emoji =
    normalizedType === 'transfer'
      ? '💣'
      : normalizedType === 'match'
        ? '📊'
        : '🚨';

  const question =
    normalizedType === 'transfer'
      ? '👇 Dobra decyzja czy przepłacony ruch? Daj znać w komentarzu!'
      : normalizedType === 'match'
        ? '👇 Jaki wynik typujesz w tym spotkaniu? Pisz w komentarzu!'
        : '👇 Co o tym sądzisz? Napisz swoją opinię w komentarzu!';

  const baseTags =
    normalizedType === 'transfer'
      ? ['#velogoal', '#pilkanozna', '#transfery', '#football', '#mercato', '#newsypilkarskie']
      : normalizedType === 'match'
        ? ['#velogoal', '#pilkanozna', '#football', '#meczdnia', '#statystyki', '#typydnia']
        : ['#velogoal', '#pilkanozna', '#football', '#newsypilkarskie', '#futbol', '#ligamistrzow'];

  const tagSet = new Set<string>(baseTags);
  if (clubTag) tagSet.add(clubTag);
  tagSet.add('#sport');
  const hashtags = Array.from(tagSet).slice(0, 8).join(' ');

  const lines: string[] = [
    `${emoji} ${input.title.trim()}`,
  ];

  if (input.subtitle?.trim()) {
    lines.push('', input.subtitle.trim());
  }

  if (input.sourceName?.trim()) {
    lines.push('', `📰 Źródło: ${input.sourceName.trim()}`);
  }

  lines.push('', question);
  lines.push('', '👉 Więcej na velogoal.vercel.app | TikTok: @velogoal');

  if (normalizedType === 'match') {
    lines.push('18+ | Analiza ma charakter wyłącznie statystyczny');
  }

  lines.push('', hashtags);
  return lines.join('\n');
}

export async function maybePolishCaptionWithGemini(
  deterministicCaption: string,
  meta: { type: IgPostCategory; title: string; club?: string }
): Promise<string> {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return deterministicCaption;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4500);
  try {
    const prompt = [
      'Wygładź poniższy krótki post na Instagrama o męskiej piłce nożnej po polsku (maks. 650 znaków).',
      'ZASADY KRYTYCZNE:',
      '1. Zachowaj dokładnie fakty i sens, bez zmyślania.',
      '2. Zostaw w tekście dokładnie linię: "👉 Więcej na velogoal.vercel.app | TikTok: @velogoal".',
      meta.type === 'match'
        ? '3. Zostaw dokładnie linię: "18+ | Analiza ma charakter wyłącznie statystyczny".'
        : '3. Zakończ 6-8 trafnymi hashtagami (w tym #velogoal #pilkanozna #football).',
      '4. Zwróć wyłącznie gotową treść posta, bez markdown i bez cudzysłowów.',
      '',
      deterministicCaption,
    ].join('\n');

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(
        apiKey
      )}`,
      {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.4, maxOutputTokens: 320 },
        }),
      }
    );

    if (!res.ok) return deterministicCaption;
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const polished = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!polished || polished.length < 40) return deterministicCaption;
    if (!polished.includes('velogoal.vercel.app')) return deterministicCaption;
    if (meta.type === 'match' && !polished.includes('18+')) return deterministicCaption;
    return polished;
  } catch {
    return deterministicCaption;
  } finally {
    clearTimeout(timeout);
  }
}
