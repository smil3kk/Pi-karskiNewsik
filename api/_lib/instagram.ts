import { stripAllHtml } from './htmlSanitizer.js';
import { fitCleanText, truncateWords } from './translatePl.js';

const GRAPH_VERSION = (process.env.META_GRAPH_VERSION || 'v23.0').trim() || 'v23.0';
const GRAPH_BASE = `https://graph.facebook.com/${GRAPH_VERSION}`;
const DEFAULT_APP_URL = 'https://velogoal.vercel.app';
const META_FETCH_TIMEOUT_MS = 12000;

export type IgPostCategory = 'news' | 'transfer' | 'match';

export interface OgParams {
  slide?: 1 | 2 | 3;
  title: string;
  subtitle?: string;
  description?: string;
  points?: string[];
  question?: string;
  badge?: string;
  club?: string;
  sourceName?: string;
  accent?: string;
  img?: string;
  articleUrl?: string;
  type?: 'news' | 'transfer' | 'match' | 'pick';
  handle?: string;
}

export interface IgPublishResult {
  ok: boolean;
  mode?: 'carousel' | 'single';
  igMediaId?: string;
  creationId?: string;
  imageUrl?: string;
  imageUrls?: string[];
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
  qs.set('slide', String(params.slide || 1));
  qs.set('title', fitCleanText(stripAllHtml(params.title), 125));
  const fullDesc = stripAllHtml(params.description || params.subtitle || '');
  if (fullDesc) {
    qs.set('description', fitCleanText(fullDesc, 450));
  }
  if (params.question?.trim()) {
    qs.set('question', fitCleanText(stripAllHtml(params.question), 130));
  }
  if (params.badge?.trim()) qs.set('badge', truncateWords(stripAllHtml(params.badge), 24));
  if (params.club?.trim()) qs.set('club', truncateWords(stripAllHtml(params.club), 32));
  if (params.sourceName?.trim()) qs.set('source', truncateWords(stripAllHtml(params.sourceName), 44));
  if (params.accent?.trim() && /^#[0-9a-f]{6}$/i.test(params.accent.trim())) {
    qs.set('accent', params.accent.trim());
  }
  if (
    params.img?.trim() &&
    /^https?:\/\//i.test(params.img.trim()) &&
    params.img.trim().length <= 450
  ) {
    qs.set('img', params.img.trim());
  }
  if (
    params.articleUrl?.trim() &&
    /^https?:\/\//i.test(params.articleUrl.trim()) &&
    params.articleUrl.trim().length <= 450
  ) {
    qs.set('articleUrl', params.articleUrl.trim());
  }
  qs.set('type', params.type || 'news');
  qs.set('handle', (params.handle || '@velogoal3k').trim());
  return `${base}/api/og?${qs.toString()}`;
}

export interface RoundupStoryInput {
  title: string;
  subtitle: string;
  description?: string;
  club: string;
  badge: string;
  img?: string;
  articleUrl?: string;
  sourceName?: string;
}

export function buildCarouselOgImageUrls(params: Omit<OgParams, 'slide'>): [string, string, string] {
  return [
    buildOgImageUrl({ ...params, slide: 1 }),
    buildOgImageUrl({ ...params, slide: 2 }),
    buildOgImageUrl({ ...params, slide: 3 }),
  ];
}

export function buildRoundupOgImageUrls(input: {
  dateLabel: string;
  stories: [RoundupStoryInput, RoundupStoryInput, RoundupStoryInput];
  handle?: string;
}): [string, string, string, string, string] {
  const base = getAppBaseUrl();
  const handle = (input.handle || '@velogoal3k').trim();
  const [story1, story2, story3] = input.stories;

  const sanitizeUrl = (raw?: string): string => {
    const trimmed = (raw || '').trim();
    return trimmed && /^https?:\/\//i.test(trimmed) && trimmed.length <= 450 ? trimmed : '';
  };

  // Slide 1: Cover ("PIŁKARSKIE PODSUMOWANIE DNIA")
  const coverQs = new URLSearchParams();
  coverQs.set('mode', 'roundup');
  coverQs.set('slide', 'cover');
  coverQs.set('date', input.dateLabel.trim());
  coverQs.set('title', fitCleanText(stripAllHtml(story1.title), 95));
  coverQs.set('handle', handle);
  const coverImg = sanitizeUrl(story1.img) || sanitizeUrl(story2.img) || sanitizeUrl(story3.img);
  const coverArticleUrl =
    sanitizeUrl(story1.articleUrl) ||
    sanitizeUrl(story2.articleUrl) ||
    sanitizeUrl(story3.articleUrl);
  if (coverImg) coverQs.set('img', coverImg);
  if (coverArticleUrl) coverQs.set('articleUrl', coverArticleUrl);

  // Slides 2..4: Individual Polish news slides (2/5, 3/5, 4/5)
  const buildStoryUrl = (story: RoundupStoryInput, slideNum: 2 | 3 | 4): string => {
    const qs = new URLSearchParams();
    qs.set('mode', 'roundup');
    qs.set('slide', 'news');
    qs.set('num', String(slideNum));
    qs.set('total', '5');
    qs.set('title', fitCleanText(stripAllHtml(story.title), 110));
    const desc = stripAllHtml(story.description || story.subtitle || '');
    if (desc) qs.set('description', fitCleanText(desc, 220));
    if (story.club.trim()) qs.set('club', truncateWords(stripAllHtml(story.club), 32));
    if (story.badge.trim()) qs.set('badge', truncateWords(stripAllHtml(story.badge), 24));
    if (story.sourceName?.trim()) qs.set('source', truncateWords(stripAllHtml(story.sourceName), 44));
    qs.set('handle', handle);
    const imgUrl = sanitizeUrl(story.img);
    if (imgUrl) qs.set('img', imgUrl);
    const artUrl = sanitizeUrl(story.articleUrl);
    if (artUrl) qs.set('articleUrl', artUrl);
    return `${base}/api/og?${qs.toString()}`;
  };

  // Slide 5: CTA ("5/5")
  const ctaQs = new URLSearchParams();
  ctaQs.set('mode', 'roundup');
  ctaQs.set('slide', 'cta');
  ctaQs.set('date', input.dateLabel.trim());
  ctaQs.set('handle', handle);

  return [
    `${base}/api/og?${coverQs.toString()}`,
    buildStoryUrl(story1, 2),
    buildStoryUrl(story2, 3),
    buildStoryUrl(story3, 4),
    `${base}/api/og?${ctaQs.toString()}`,
  ];
}

export interface Daily4StoryInput {
  title: string;
  description?: string;
  subtitle?: string;
  club: string;
  img?: string;
  articleUrl?: string;
  accent?: string;
  sourceName?: string;
}

export function buildDaily4OgImageUrls(input: {
  dateLabel: string;
  stories: Daily4StoryInput[];
  handle?: string;
  baseUrl?: string;
}): [string, string, string, string] {
  const base = (input.baseUrl ?? getAppBaseUrl()).replace(/\/+$/, '');
  const handle = (input.handle || '@velogoal3k').trim();
  const dateLabel = input.dateLabel.trim();

  const sanitizeUrl = (raw?: string, maxLen = 420): string => {
    const trimmed = (raw || '').trim();
    return trimmed && /^https?:\/\//i.test(trimmed) && trimmed.length <= maxLen ? trimmed : '';
  };

  const s1 = input.stories[0] || {
    title: 'Najważniejszy temat piłkarski dnia',
    description: 'Pełne statystyki i wyniki na żywo w serwisie VeloGoal.',
    club: 'PIŁKA NOŻNA',
  };

  // Slide 1: Story #1 WOW Cover (full HD photo + articleUrl)
  const slide1Qs = new URLSearchParams();
  slide1Qs.set('mode', 'daily4');
  slide1Qs.set('slide', '1');
  slide1Qs.set('date', dateLabel);
  slide1Qs.set('handle', handle);
  slide1Qs.set('title', fitCleanText(stripAllHtml(s1.title), 110));
  const heroSub = stripAllHtml(s1.description || s1.subtitle || '');
  if (heroSub) slide1Qs.set('description', fitCleanText(heroSub, 125));
  if (s1.club?.trim()) slide1Qs.set('club', truncateWords(stripAllHtml(s1.club), 28));
  if (s1.accent && /^#[0-9a-f]{6}$/i.test(s1.accent.trim())) {
    slide1Qs.set('accent', s1.accent.trim());
  }
  const heroImg = sanitizeUrl(s1.img, 450);
  if (heroImg) slide1Qs.set('img', heroImg);
  const heroArticleUrl = sanitizeUrl(s1.articleUrl, 450);
  if (heroArticleUrl) slide1Qs.set('articleUrl', heroArticleUrl);

  // Slides 2 & 3: 3 stacked boxes each (#2-#4 on Slide 2, #5-#7 on Slide 3)
  const buildBoxSlideUrl = (slideNum: 2 | 3, slice: Daily4StoryInput[]): string => {
    const qs = new URLSearchParams();
    qs.set('mode', 'daily4');
    qs.set('slide', String(slideNum));
    qs.set('date', dateLabel);
    qs.set('handle', handle);

    for (let i = 0; i < 3; i += 1) {
      const idx = i + 1;
      const st = slice[i];
      if (!st) continue;
      qs.set(`t${idx}`, fitCleanText(stripAllHtml(st.title), 96));
      const desc = stripAllHtml(st.description || st.subtitle || st.title || '');
      qs.set(`d${idx}`, fitCleanText(desc, 122));
      qs.set(`c${idx}`, truncateWords(stripAllHtml(st.club || 'PIŁKA NOŻNA'), 26));
      const imgUrl = sanitizeUrl(st.img, 320);
      if (imgUrl) qs.set(`i${idx}`, imgUrl);
      // Always include articleUrl alongside img so api/og can upgrade low-res thumbnails via og:image
      const artUrl = sanitizeUrl(st.articleUrl, 320);
      if (artUrl) qs.set(`u${idx}`, artUrl);
      if (st.accent && /^#[0-9a-f]{6}$/i.test(st.accent.trim())) {
        qs.set(`a${idx}`, st.accent.trim());
      }
    }

    return `${base}/api/og?${qs.toString()}`;
  };

  // Slide 4: Brand & Profiles promo (velogoal.vercel.app, @velogoal3k, velogoal6)
  const slide4Qs = new URLSearchParams();
  slide4Qs.set('mode', 'daily4');
  slide4Qs.set('slide', '4');
  slide4Qs.set('date', dateLabel);
  slide4Qs.set('handle', handle);

  return [
    `${base}/api/og?${slide1Qs.toString()}`,
    buildBoxSlideUrl(2, input.stories.slice(1, 4)),
    buildBoxSlideUrl(3, input.stories.slice(4, 7)),
    `${base}/api/og?${slide4Qs.toString()}`,
  ];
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
  try {
    const res = await fetch(imageUrl, {
      method: 'GET',
      signal: AbortSignal.timeout(META_FETCH_TIMEOUT_MS),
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
        error: `Preflight image_url nie zwrócił obrazka: HTTP ${res.status}, Content-Type: ${
          contentType || 'brak'
        }${bodyPreview ? ` — ${bodyPreview}` : ''}`,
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
  }
}

async function pollContainerUntilFinished(
  containerId: string,
  accessToken: string,
  maxAttempts = 8,
  intervalMs = 1600
): Promise<{ ok: boolean; statusCode: string; metaError?: unknown }> {
  let lastStatus = 'IN_PROGRESS';
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    await sleep(intervalMs);
    const pollUrl = `${GRAPH_BASE}/${encodeURIComponent(
      containerId
    )}?fields=status_code&access_token=${encodeURIComponent(accessToken)}`;
    const pollRes = await fetch(pollUrl, {
      signal: AbortSignal.timeout(META_FETCH_TIMEOUT_MS),
    });
    const pollJson = await safeJson(pollRes);
    const statusCode =
      typeof pollJson.status_code === 'string' ? pollJson.status_code.toUpperCase() : '';
    if (statusCode) lastStatus = statusCode;

    if (statusCode === 'FINISHED') {
      return { ok: true, statusCode };
    }
    if (statusCode === 'ERROR' || statusCode === 'EXPIRED') {
      return { ok: false, statusCode, metaError: pollJson };
    }
  }
  return { ok: lastStatus === 'FINISHED', statusCode: lastStatus };
}

export async function publishToInstagram(input: {
  imageUrl: string;
  caption: string;
  skipPreflight?: boolean;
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

  if (!input.skipPreflight) {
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
  }

  // Step 1: Create single media container
  const createBody = new URLSearchParams({
    image_url: input.imageUrl,
    caption: input.caption,
    access_token: cfg.accessToken,
  });

  const createRes = await fetch(`${GRAPH_BASE}/${encodeURIComponent(cfg.userId)}/media`, {
    method: 'POST',
    signal: AbortSignal.timeout(META_FETCH_TIMEOUT_MS),
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: createBody.toString(),
  });
  const createJson = await safeJson(createRes);

  if (!createRes.ok || typeof createJson.id !== 'string') {
    const metaErrObj = createJson.error as Record<string, unknown> | undefined;
    console.error('[instagram] single /media failed', {
      status: createRes.status,
      imageUrl: input.imageUrl,
      metaError: createJson,
    });
    return {
      ok: false,
      mode: 'single',
      status: createRes.status || 502,
      imageUrl: input.imageUrl,
      error:
        (typeof metaErrObj?.message === 'string' && metaErrObj.message) ||
        `Meta Graph /media failed (HTTP ${createRes.status})`,
      metaError: createJson,
    };
  }

  const creationId = createJson.id;

  // Step 2: Poll container status until FINISHED
  const poll = await pollContainerUntilFinished(creationId, cfg.accessToken, 5);
  if (!poll.ok && (poll.statusCode === 'ERROR' || poll.statusCode === 'EXPIRED')) {
    return {
      ok: false,
      mode: 'single',
      status: 502,
      creationId,
      imageUrl: input.imageUrl,
      error: `Meta media container status: ${poll.statusCode}`,
      metaError: poll.metaError,
    };
  }

  // Step 3: Publish container
  const publishBody = new URLSearchParams({
    creation_id: creationId,
    access_token: cfg.accessToken,
  });

  const publishRes = await fetch(
    `${GRAPH_BASE}/${encodeURIComponent(cfg.userId)}/media_publish`,
    {
      method: 'POST',
      signal: AbortSignal.timeout(META_FETCH_TIMEOUT_MS),
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: publishBody.toString(),
    }
  );
  const publishJson = await safeJson(publishRes);

  if (!publishRes.ok || typeof publishJson.id !== 'string') {
    const metaErrObj = publishJson.error as Record<string, unknown> | undefined;
    return {
      ok: false,
      mode: 'single',
      status: publishRes.status || 502,
      creationId,
      imageUrl: input.imageUrl,
      error:
        (typeof metaErrObj?.message === 'string' && metaErrObj.message) ||
        `Meta Graph /media_publish failed (status=${poll.statusCode}, HTTP ${publishRes.status})`,
      metaError: publishJson,
    };
  }

  return {
    ok: true,
    mode: 'single',
    status: 200,
    igMediaId: publishJson.id,
    creationId,
    imageUrl: input.imageUrl,
  };
}

export async function publishInstagramCarousel(input: {
  imageUrls: string[];
  caption: string;
  allowSingleFallback?: boolean;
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

  const urls = input.imageUrls.filter(Boolean).slice(0, 10);
  if (urls.length === 0) {
    return { ok: false, status: 400, error: 'Brak adresów obrazów do publikacji.' };
  }

  // Preflight all slides in parallel so Meta receives verified JPEG/PNG images rapidly
  const preflightChecks = await Promise.all(
    urls.map((u) => verifyImageUrlPreflight(u))
  );
  if (!preflightChecks[0]?.ok) {
    console.error('[instagram] slide 1 preflight failed', {
      imageUrl: urls[0],
      preflight: preflightChecks[0],
    });
    return {
      ok: false,
      mode: 'carousel',
      status: 502,
      imageUrl: urls[0],
      error: preflightChecks[0]?.error || 'Slajd 1 nie zwraca poprawnego obrazu JPEG/PNG.',
    };
  }

  if (urls.length < 2) {
    return publishToInstagram({
      imageUrl: urls[0],
      caption: input.caption,
      skipPreflight: true,
    });
  }

  let lastMetaError: unknown;
  let lastHttpStatus = 502;

  try {
    const failedOtherIdx = preflightChecks.findIndex((c, idx) => idx > 0 && !c.ok);
    if (failedOtherIdx !== -1) {
      const failedCheck = preflightChecks[failedOtherIdx];
      throw new Error(
        failedCheck.error || `Slajd ${failedOtherIdx + 1} karuzeli nie zwrócił obrazu.`
      );
    }

    // Step 1: Create ALL child media containers (is_carousel_item=true) IN PARALLEL
    const childResults = await Promise.all(
      urls.map(async (slideUrl, idx) => {
        const childBody = new URLSearchParams({
          image_url: slideUrl,
          is_carousel_item: 'true',
          access_token: cfg.accessToken,
        });
        const childRes = await fetch(`${GRAPH_BASE}/${encodeURIComponent(cfg.userId)}/media`, {
          method: 'POST',
          signal: AbortSignal.timeout(META_FETCH_TIMEOUT_MS),
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: childBody.toString(),
        });
        const childJson = await safeJson(childRes);
        if (!childRes.ok || typeof childJson.id !== 'string') {
          const metaErrObj = childJson.error as Record<string, unknown> | undefined;
          return {
            ok: false as const,
            idx,
            status: childRes.status || 502,
            metaError: childJson,
            error:
              (typeof metaErrObj?.message === 'string' && metaErrObj.message) ||
              `Carousel child #${idx + 1} /media failed (HTTP ${childRes.status})`,
          };
        }
        return { ok: true as const, idx, id: childJson.id };
      })
    );

    const failedChildCreate = childResults.find((r) => !r.ok);
    if (failedChildCreate && !failedChildCreate.ok) {
      lastMetaError = failedChildCreate.metaError;
      lastHttpStatus = failedChildCreate.status;
      throw new Error(failedChildCreate.error);
    }

    const childIds = childResults.map((r) => (r.ok ? r.id : ''));

    // Step 2: Poll ALL child containers in parallel (up to 8 checks, 1.6s apart)
    const childPolls = await Promise.all(
      childIds.map((id) => pollContainerUntilFinished(id, cfg.accessToken, 8, 1600))
    );
    const failedChildPoll = childPolls.find(
      (p) => !p.ok && (p.statusCode === 'ERROR' || p.statusCode === 'EXPIRED')
    );
    if (failedChildPoll) {
      lastMetaError = failedChildPoll.metaError;
      throw new Error(`Carousel child status: ${failedChildPoll.statusCode}`);
    }

    // Step 3: Create parent CAROUSEL container
    const parentBody = new URLSearchParams({
      media_type: 'CAROUSEL',
      children: childIds.join(','),
      caption: input.caption,
      access_token: cfg.accessToken,
    });
    const parentRes = await fetch(`${GRAPH_BASE}/${encodeURIComponent(cfg.userId)}/media`, {
      method: 'POST',
      signal: AbortSignal.timeout(META_FETCH_TIMEOUT_MS),
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: parentBody.toString(),
    });
    const parentJson = await safeJson(parentRes);
    if (!parentRes.ok || typeof parentJson.id !== 'string') {
      const metaErrObj = parentJson.error as Record<string, unknown> | undefined;
      lastMetaError = parentJson;
      lastHttpStatus = parentRes.status || 502;
      throw new Error(
        (typeof metaErrObj?.message === 'string' && metaErrObj.message) ||
          `Carousel parent /media failed (HTTP ${parentRes.status})`
      );
    }

    const parentId = parentJson.id;

    // Step 4: Poll parent container until FINISHED, then publish
    const parentPoll = await pollContainerUntilFinished(parentId, cfg.accessToken, 8, 1600);
    if (
      !parentPoll.ok &&
      (parentPoll.statusCode === 'ERROR' || parentPoll.statusCode === 'EXPIRED')
    ) {
      lastMetaError = parentPoll.metaError;
      throw new Error(`Carousel parent status: ${parentPoll.statusCode}`);
    }

    const publishBody = new URLSearchParams({
      creation_id: parentId,
      access_token: cfg.accessToken,
    });
    const publishRes = await fetch(
      `${GRAPH_BASE}/${encodeURIComponent(cfg.userId)}/media_publish`,
      {
        method: 'POST',
        signal: AbortSignal.timeout(META_FETCH_TIMEOUT_MS),
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: publishBody.toString(),
      }
    );
    const publishJson = await safeJson(publishRes);
    if (!publishRes.ok || typeof publishJson.id !== 'string') {
      const metaErrObj = publishJson.error as Record<string, unknown> | undefined;
      lastMetaError = publishJson;
      lastHttpStatus = publishRes.status || 502;
      throw new Error(
        (typeof metaErrObj?.message === 'string' && metaErrObj.message) ||
          `Carousel /media_publish failed (HTTP ${publishRes.status})`
      );
    }

    return {
      ok: true,
      mode: 'carousel',
      status: 200,
      igMediaId: publishJson.id,
      creationId: parentId,
      imageUrl: urls[0],
      imageUrls: urls,
    };
  } catch (carouselErr) {
    const errMsg =
      carouselErr instanceof Error ? carouselErr.message : 'Błąd publikacji karuzeli Instagram.';
    console.error('[instagram] carousel failed:', carouselErr);

    if (input.allowSingleFallback === false) {
      return {
        ok: false,
        mode: 'carousel',
        status: lastHttpStatus,
        imageUrl: urls[0],
        imageUrls: urls,
        error: errMsg,
        metaError: lastMetaError,
      };
    }

    return publishToInstagram({
      imageUrl: urls[0],
      caption: input.caption,
      skipPreflight: true,
    });
  }
}

export async function fetchRecentInstagramPosts(limit = 10): Promise<RecentIgPost[]> {
  const cfg = getIgConfig();
  if (!cfg) return [];

  try {
    const url = `${GRAPH_BASE}/${encodeURIComponent(
      cfg.userId
    )}/media?fields=caption,timestamp&limit=${Math.min(
      Math.max(limit, 1),
      25
    )}&access_token=${encodeURIComponent(cfg.accessToken)}`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(META_FETCH_TIMEOUT_MS),
    });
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
  question?: string;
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
    input.question?.trim() ||
    (normalizedType === 'transfer'
      ? '👇 Dobra decyzja czy przepłacony ruch? Daj znać w komentarzu!'
      : normalizedType === 'match'
        ? '👇 Jaki wynik typujesz w tym spotkaniu? Pisz w komentarzu!'
        : '👇 Co o tym sądzisz? Napisz swoją opinię w komentarzu!');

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

  const cleanTitle = stripAllHtml(input.title);
  const cleanSubtitle = input.subtitle ? stripAllHtml(input.subtitle) : '';
  const cleanSourceName = input.sourceName ? stripAllHtml(input.sourceName) : '';
  const cleanQuestion = stripAllHtml(question);

  const lines: string[] = [`${emoji} ${cleanTitle}`];

  if (cleanSubtitle) {
    lines.push('', cleanSubtitle);
  }

  if (cleanSourceName) {
    lines.push('', `📰 Źródło: ${cleanSourceName}`);
  }

  lines.push('', cleanQuestion.startsWith('👇') ? cleanQuestion : `👇 ${cleanQuestion}`);
  lines.push('', '👉 Więcej na velogoal.vercel.app | TikTok: velogoal6');

  if (normalizedType === 'match') {
    lines.push('18+ | Analiza ma charakter wyłącznie statystyczny');
  }

  lines.push('', hashtags);
  return lines.join('\n').replace(/[<>]/g, '');
}

export function buildRoundupCaption(input: {
  dateLabel: string;
  stories: [RoundupStoryInput, RoundupStoryInput, RoundupStoryInput];
}): string {
  const [s1, s2, s3] = input.stories;
  const tagSet = new Set<string>([
    '#velogoal',
    '#pilkanozna',
    '#football',
    '#podsumowaniednia',
    '#newsypilkarskie',
    '#futbol',
  ]);
  for (const story of input.stories) {
    const clubTag = toHashtag(stripAllHtml(story.club));
    if (clubTag && clubTag !== '#pilkaeuropejska' && clubTag !== '#europatop') {
      tagSet.add(clubTag);
    }
  }
  tagSet.add('#sport');
  const hashtags = Array.from(tagSet).slice(0, 8).join(' ');

  return [
    `⚽ PIŁKARSKIE PODSUMOWANIE DNIA (${stripAllHtml(input.dateLabel)})`,
    '',
    `1️⃣ ${truncateWords(stripAllHtml(s1.title), 120)}`,
    `2️⃣ ${truncateWords(stripAllHtml(s2.title), 120)}`,
    `3️⃣ ${truncateWords(stripAllHtml(s3.title), 120)}`,
    '',
    '👇 Który temat najmocniejszy? Daj znać w komentarzu!',
    '',
    '👉 Więcej na velogoal.vercel.app | TikTok: velogoal6',
    '',
    hashtags,
  ]
    .join('\n')
    .replace(/[<>]/g, '');
}

const DAILY4_NUM_EMOJIS = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣'] as const;

export function buildDaily4Caption(input: {
  dateLabel: string;
  stories: Daily4StoryInput[];
}): string {
  const picked = input.stories.slice(0, 7);
  const tagSet = new Set<string>([
    '#velogoal',
    '#pilkanozna',
    '#football',
    '#transfery',
    '#podsumowaniednia',
    '#newsypilkarskie',
  ]);
  for (const story of picked) {
    if (tagSet.size >= 8) break;
    const clubTag = toHashtag(stripAllHtml(story.club));
    if (
      clubTag &&
      clubTag !== '#pilkaeuropejska' &&
      clubTag !== '#pilkanozna' &&
      clubTag !== '#europatop' &&
      clubTag !== '#velogoal'
    ) {
      tagSet.add(clubTag);
    }
  }
  if (tagSet.size < 7) tagSet.add('#futbol');
  if (tagSet.size < 8) tagSet.add('#sport');
  const hashtags = Array.from(tagSet).slice(0, 8).join(' ');

  const storyLines = picked.map((story, idx) => {
    const num = DAILY4_NUM_EMOJIS[idx] || `${idx + 1}.`;
    return `${num} ${fitCleanText(stripAllHtml(story.title), 115)}`;
  });

  return [
    `⚽ PIŁKARSKIE PODSUMOWANIE DNIA (${stripAllHtml(input.dateLabel)})`,
    '',
    ...storyLines,
    '',
    'Który news dzisiaj najmocniejszy? Daj numer 1–7 w komentarzu! 👇',
    '',
    '👉 Wyniki, składy i gry na żywo: velogoal.vercel.app | TikTok: velogoal6',
    '',
    hashtags,
  ]
    .join('\n')
    .replace(/[<>]/g, '');
}

export async function maybePolishCaptionWithGemini(
  deterministicCaption: string,
  meta: { type: IgPostCategory; title: string; club?: string }
): Promise<string> {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return deterministicCaption;

  try {
    const prompt = [
      'Wygładź poniższy krótki post na Instagrama o męskiej piłce nożnej po polsku (maks. 650 znaków).',
      'ZASADY KRYTYCZNE:',
      '1. Zachowaj dokładnie fakty i sens, bez zmyślania.',
      '2. Zostaw w tekście dokładnie linię: "👉 Więcej na velogoal.vercel.app | TikTok: velogoal6" (NIGDY nie dodawaj znaku @ przed velogoal6 ani linku tiktok.com).',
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
        signal: AbortSignal.timeout(META_FETCH_TIMEOUT_MS),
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
    if (/@velogoal(?!3k)/i.test(polished)) {
      return deterministicCaption;
    }
    if (polished.toLowerCase().includes('tiktok.com')) return deterministicCaption;
    if (meta.type === 'match' && !polished.includes('18+')) return deterministicCaption;
    return polished;
  } catch {
    return deterministicCaption;
  }
}
