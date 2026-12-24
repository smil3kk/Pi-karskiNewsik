import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Film,
  Instagram,
  Loader2,
  RefreshCw,
  Send,
  Share2,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import type { SocialPackInput } from '../types/portal';
import {
  INSTAGRAM_HANDLE,
  SITE_DOMAIN,
  TIKTOK_NAME,
  sanitizeTikTokCaption,
} from '../../config/brand';
import { resolveClubAccentHex } from '../utils/clubColors';

export type { SocialPackInput };

export interface SocialPackModalProps {
  item: SocialPackInput | null;
  onClose: () => void;
  onNotify?: (message: string, accent?: 'sapphire' | 'gold') => void;
  onUnauthorized?: () => void;
}

type PlatformMode = 'instagram' | 'tiktok';
type SlideNum = 1 | 2 | 3;

type PublishState =
  | { state: 'idle' }
  | { state: 'publishing' }
  | { state: 'success'; message: string; igMediaId?: string }
  | { state: 'error'; message: string };

const ADMIN_AUTH_CHANGE_EVENT = 'vg-admin-auth-change';
const POLISH_DIACRITICS_RE = /[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/;
const ENGLISH_SIGNAL_RE =
  /\b(the|with|from|after|will|has|have|says|wants|deal|club|manager|coach|striker|midfielder|win|against|transfer|confirmed|report|could|would|over|into|amid|talks|signing|bid|offer|star|injury|return|ahead|more|are|is|and|for|of|to|in|on)\b/i;

function fitCleanText(text: string, maxChars: number): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned || maxChars <= 0) return '';
  if (cleaned.length <= maxChars) return cleaned;

  const slice = cleaned.slice(0, maxChars);
  const minSentence = Math.floor(maxChars * 0.45);
  for (let i = slice.length - 1; i >= minSentence; i -= 1) {
    const ch = slice[i];
    if (ch === '.' || ch === '!' || ch === '?') {
      const next = cleaned[i + 1];
      if (!next || /\s/.test(next)) {
        return slice.slice(0, i + 1).trim();
      }
    }
  }

  const lastSpace = slice.lastIndexOf(' ');
  const cut =
    lastSpace > 0 ? slice.slice(0, lastSpace) : cleaned.slice(0, Math.max(1, maxChars - 1));
  const trimmed = cut.replace(/[,.:;\-–—\s]+$/g, '').trim();
  return `${trimmed || slice.trimEnd()}…`;
}

function looksEnglishText(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length < 10) return false;
  if (POLISH_DIACRITICS_RE.test(trimmed)) return false;
  const words = trimmed.split(/\s+/);
  let hits = 0;
  for (const w of words) {
    if (ENGLISH_SIGNAL_RE.test(w)) hits += 1;
    if (hits >= 2) return true;
  }
  return words.length <= 5 && hits >= 1;
}

function toHashtag(raw: string): string {
  const cleaned = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/gi, 'l')
    .replace(/[^a-zA-Z0-9]+/g, '')
    .toLowerCase();
  return cleaned.length >= 3 ? `#${cleaned.slice(0, 22)}` : '';
}

function defaultQuestionForCategory(category: SocialPackInput['category']): string {
  if (category === 'transfer') {
    return 'Dobra decyzja czy ryzykowny ruch? Daj znać w komentarzu!';
  }
  if (category === 'match') {
    return 'Jaki wynik obstawiasz w tym spotkaniu? Pisz w komentarzu!';
  }
  return 'Co o tym sądzisz? Napisz swoją opinię w komentarzu!';
}

function defaultBadgeForCategory(category: SocialPackInput['category']): string {
  if (category === 'transfer') return 'GORĄCY TRANSFER';
  if (category === 'match') return 'ANALIZA MECZU';
  return 'WIADOMOŚĆ DNIA';
}

function formatDateLabel(publishedAt?: string): string {
  if (publishedAt) {
    const parsed = new Date(publishedAt);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleDateString('pl-PL', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      });
    }
  }
  return new Date().toLocaleDateString('pl-PL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function buildCaption(
  params: {
    category: SocialPackInput['category'];
    title: string;
    description: string;
    club: string;
    source: string;
    question: string;
  },
  platform: PlatformMode
): string {
  const emoji =
    params.category === 'transfer'
      ? '💣'
      : params.category === 'match'
        ? '📊'
        : '🚨';

  const baseTags =
    params.category === 'transfer'
      ? ['#velogoal', '#pilkanozna', '#transfery', '#football', '#mercato', '#newsypilkarskie']
      : params.category === 'match'
        ? ['#velogoal', '#pilkanozna', '#football', '#meczdnia', '#statystyki', '#typydnia']
        : ['#velogoal', '#pilkanozna', '#football', '#newsypilkarskie', '#futbol', '#sport'];

  const tagSet = new Set<string>(baseTags);
  const clubTag = toHashtag(params.club);
  if (clubTag) tagSet.add(clubTag);
  const hashtags = Array.from(tagSet).slice(0, 8).join(' ');

  const shortLead = fitCleanText(params.description || params.title, 240);
  const lines: string[] = [`${emoji} ${params.title.trim()}`];

  if (shortLead && shortLead.toLowerCase() !== params.title.trim().toLowerCase()) {
    lines.push('', shortLead);
  }
  if (params.source.trim()) {
    lines.push('', `📰 Źródło: ${params.source.trim()}`);
  }
  lines.push('', `👇 ${params.question.trim()}`);

  // STRICT BRAND RULE:
  // - TikTok captions MUST use plain "velogoal6" with ZERO "@" and ZERO links/URLs!
  // - Instagram captions use Polish CTA with @velogoal3k, velogoal.vercel.app, and plain TikTok: velogoal6.
  if (platform === 'tiktok') {
    lines.push('', `👉 Szukaj nas na TikToku: ${TIKTOK_NAME}`);
  } else {
    lines.push(
      '',
      `👉 Obserwuj ${INSTAGRAM_HANDLE} | Więcej na ${SITE_DOMAIN} | TikTok: ${TIKTOK_NAME}`
    );
  }

  if (params.category === 'match') {
    lines.push('18+ | Analiza ma charakter wyłącznie statystyczny');
  }

  lines.push('', hashtags);
  const joined = lines.join('\n');
  return platform === 'tiktok' ? sanitizeTikTokCaption(joined) : joined;
}

async function translateToPolishViaApi(
  text: string,
  signal?: AbortSignal
): Promise<string | null> {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return null;
  try {
    const res = await fetch('/api/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: cleaned.slice(0, 1400),
        from: 'en',
        to: 'pl',
      }),
      signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { ok?: boolean; translatedText?: string };
    const out = (data.translatedText || '').trim();
    return out && out !== cleaned ? out : null;
  } catch {
    return null;
  }
}

function buildOgSlideUrl(params: {
  slide: SlideNum;
  platform: PlatformMode;
  title: string;
  description: string;
  question: string;
  badge: string;
  club: string;
  source: string;
  accentHex: string;
  imageUrl: string;
  articleUrl: string;
  category: SocialPackInput['category'];
  dateLabel: string;
}): string {
  const qs = new URLSearchParams();
  qs.set('slide', String(params.slide));
  qs.set('title', fitCleanText(params.title || 'VeloGoal — Raport piłkarski', 125));
  const cleanDesc = fitCleanText(params.description || params.title, 450);
  if (cleanDesc) qs.set('description', cleanDesc);
  qs.set('question', fitCleanText(params.question, 130));
  qs.set('badge', fitCleanText(params.badge, 24));
  qs.set('club', fitCleanText(params.club || 'VeloGoal', 32));
  if (params.source.trim()) qs.set('source', fitCleanText(params.source, 44));
  if (/^#[0-9a-f]{6}$/i.test(params.accentHex)) {
    qs.set('accent', params.accentHex);
  }
  qs.set('type', params.category);
  qs.set('handle', params.platform === 'tiktok' ? TIKTOK_NAME : INSTAGRAM_HANDLE);
  qs.set('date', params.dateLabel);

  const imgTrim = params.imageUrl.trim();
  if (imgTrim && /^https?:\/\//i.test(imgTrim)) {
    qs.set('img', imgTrim);
  }
  const urlTrim = params.articleUrl.trim();
  if (urlTrim && /^https?:\/\//i.test(urlTrim)) {
    qs.set('articleUrl', urlTrim);
  }

  return `/api/og?${qs.toString()}`;
}

export function SocialPackModal({
  item,
  onClose,
  onNotify,
  onUnauthorized,
}: SocialPackModalProps) {
  const [platform, setPlatform] = useState<PlatformMode>('instagram');
  const [activeSlide, setActiveSlide] = useState<SlideNum>(1);
  const [showTweaks, setShowTweaks] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [question, setQuestion] = useState('');
  const [caption, setCaption] = useState('');

  const [isTranslatingPl, setIsTranslatingPl] = useState(false);
  const [imgLoading, setImgLoading] = useState(true);
  const [imgError, setImgError] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [copiedCaption, setCopiedCaption] = useState(false);
  const [downloadingSlide, setDownloadingSlide] = useState<SlideNum | 'all' | null>(null);
  const [isSharingNative, setIsSharingNative] = useState(false);
  const [publishState, setPublishState] = useState<PublishState>({ state: 'idle' });
  const [hasPublished, setHasPublished] = useState(false);

  const titleDirtyRef = useRef(false);
  const descDirtyRef = useRef(false);
  const captionDirtyRef = useRef(false);
  const publishingRef = useRef(false);

  const resolvedClub = useMemo(
    () => (item?.club || item?.source || 'VeloGoal').trim(),
    [item]
  );
  const resolvedSource = useMemo(() => (item?.source || 'VeloGoal').trim(), [item]);
  const resolvedBadge = useMemo(
    () => (item?.badge || (item ? defaultBadgeForCategory(item.category) : 'WIADOMOŚĆ DNIA')),
    [item]
  );
  const resolvedDate = useMemo(
    () => formatDateLabel(item?.publishedAt),
    [item?.publishedAt]
  );
  const resolvedAccent = useMemo(() => {
    if (!item) return '#0A84FF';
    if (item.accentHex && /^#[0-9a-f]{6}$/i.test(item.accentHex)) return item.accentHex;
    if (item.category === 'transfer') return '#FFB340';
    if (item.category === 'match') return '#30D158';
    return resolveClubAccentHex(item.clubId, `${resolvedClub} ${item.title}`);
  }, [item, resolvedClub]);

  // Debounced text state so live /api/og previews stay crisp without hammering on every keypress
  const [debouncedFields, setDebouncedFields] = useState({
    title: '',
    description: '',
    imageUrl: '',
    question: '',
  });

  // Reset modal fields and auto-translate to Polish via /api/translate if needed
  useEffect(() => {
    if (!item) return;

    const initialTitle = fitCleanText(item.title, 125);
    const initialDesc = fitCleanText(
      item.description || item.summary || item.title,
      450
    );
    const initialImg = (item.image || '').trim();
    const initialQuestion =
      (item.question || '').trim() || defaultQuestionForCategory(item.category);

    titleDirtyRef.current = false;
    descDirtyRef.current = false;
    captionDirtyRef.current = false;
    publishingRef.current = false;

    setActiveSlide(1);
    setTitle(initialTitle);
    setDescription(initialDesc);
    setImageUrl(initialImg);
    setQuestion(initialQuestion);
    setDebouncedFields({
      title: initialTitle,
      description: initialDesc,
      imageUrl: initialImg,
      question: initialQuestion,
    });
    setCaption(
      buildCaption(
        {
          category: item.category,
          title: initialTitle,
          description: initialDesc,
          club: resolvedClub,
          source: resolvedSource,
          question: initialQuestion,
        },
        platform
      )
    );
    setPublishState({ state: 'idle' });
    setHasPublished(false);
    setCopiedCaption(false);
    setImgLoading(true);
    setImgError(false);

    const needsTitlePl = looksEnglishText(initialTitle);
    const needsDescPl = looksEnglishText(initialDesc);
    if (!needsTitlePl && !needsDescPl) {
      setIsTranslatingPl(false);
      return;
    }

    const controller = new AbortController();
    setIsTranslatingPl(true);

    void (async () => {
      try {
        const [plTitle, plDesc] = await Promise.all([
          needsTitlePl
            ? translateToPolishViaApi(initialTitle, controller.signal)
            : Promise.resolve(null),
          needsDescPl
            ? translateToPolishViaApi(initialDesc, controller.signal)
            : Promise.resolve(null),
        ]);
        if (controller.signal.aborted) return;

        const nextTitle = !titleDirtyRef.current && plTitle ? fitCleanText(plTitle, 125) : initialTitle;
        const nextDesc = !descDirtyRef.current && plDesc ? fitCleanText(plDesc, 450) : initialDesc;

        if (!titleDirtyRef.current && plTitle) setTitle(nextTitle);
        if (!descDirtyRef.current && plDesc) setDescription(nextDesc);

        setDebouncedFields((prev) => ({
          ...prev,
          title: !titleDirtyRef.current && plTitle ? nextTitle : prev.title,
          description: !descDirtyRef.current && plDesc ? nextDesc : prev.description,
        }));
      } finally {
        if (!controller.signal.aborted) {
          setIsTranslatingPl(false);
        }
      }
    })();

    return () => {
      controller.abort();
    };
    // Intentionally reset only when item identity changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.id, item?.title]);

  // Debounce manual inline tweaks for live /api/og preview
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedFields({ title, description, imageUrl, question });
    }, 320);
    return () => window.clearTimeout(timer);
  }, [title, description, imageUrl, question]);

  // Keep auto-generated caption synced with platform + text edits unless manually customized
  useEffect(() => {
    if (!item || captionDirtyRef.current) return;
    setCaption(
      buildCaption(
        {
          category: item.category,
          title,
          description,
          club: resolvedClub,
          source: resolvedSource,
          question,
        },
        platform
      )
    );
  }, [item, title, description, question, platform, resolvedClub, resolvedSource]);

  // Body scroll lock + Escape close
  useEffect(() => {
    if (!item) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [item, onClose]);

  const slideUrls = useMemo(() => {
    if (!item) return { 1: '', 2: '', 3: '' };
    const shared = {
      platform,
      title: debouncedFields.title || item.title,
      description: debouncedFields.description || item.description || item.summary || item.title,
      question: debouncedFields.question || defaultQuestionForCategory(item.category),
      badge: resolvedBadge,
      club: resolvedClub,
      source: resolvedSource,
      accentHex: resolvedAccent,
      imageUrl: debouncedFields.imageUrl,
      articleUrl: item.url || '',
      category: item.category,
      dateLabel: resolvedDate,
    };
    return {
      1: buildOgSlideUrl({ ...shared, slide: 1 }),
      2: buildOgSlideUrl({ ...shared, slide: 2 }),
      3: buildOgSlideUrl({ ...shared, slide: 3 }),
    };
  }, [
    item,
    platform,
    debouncedFields,
    resolvedBadge,
    resolvedClub,
    resolvedSource,
    resolvedAccent,
    resolvedDate,
  ]);

  const activePreviewUrl = useMemo(() => {
    const base = slideUrls[activeSlide];
    if (!base) return '';
    return reloadNonce > 0 ? `${base}&_r=${reloadNonce}` : base;
  }, [slideUrls, activeSlide, reloadNonce]);

  useEffect(() => {
    if (!activePreviewUrl) return;
    setImgLoading(true);
    setImgError(false);
  }, [activePreviewUrl]);

  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const fetchSlideBlob = useCallback(
    async (slide: SlideNum): Promise<Blob> => {
      if (!item) throw new Error('Brak aktywnego elementu');
      const url = buildOgSlideUrl({
        slide,
        platform,
        title: title || item.title,
        description: description || item.description || item.summary || item.title,
        question: question || defaultQuestionForCategory(item.category),
        badge: resolvedBadge,
        club: resolvedClub,
        source: resolvedSource,
        accentHex: resolvedAccent,
        imageUrl,
        articleUrl: item.url || '',
        category: item.category,
        dateLabel: resolvedDate,
      });

      const res = await fetch(url, { credentials: 'include' });
      if (!res.ok) {
        throw new Error(`Nie udało się wygenerować slajdu ${slide} (HTTP ${res.status})`);
      }
      return res.blob();
    },
    [
      item,
      platform,
      title,
      description,
      question,
      resolvedBadge,
      resolvedClub,
      resolvedSource,
      resolvedAccent,
      imageUrl,
      resolvedDate,
    ]
  );

  const triggerBlobDownload = (blob: Blob, filename: string) => {
    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1800);
  };

  const handleDownloadSingleSlide = async (slide: SlideNum) => {
    if (downloadingSlide !== null) return;
    setDownloadingSlide(slide);
    try {
      const blob = await fetchSlideBlob(slide);
      triggerBlobDownload(blob, `velogoal-slajd-${slide}.png`);
      onNotify?.(`Pobrano slajd ${slide} (PNG)`, 'sapphire');
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : `Błąd pobierania slajdu ${slide}`,
        'gold'
      );
    } finally {
      setDownloadingSlide(null);
    }
  };

  const handleDownloadAllSlides = async () => {
    if (downloadingSlide !== null) return;
    setDownloadingSlide('all');
    try {
      const blobs = await Promise.all([
        fetchSlideBlob(1),
        fetchSlideBlob(2),
        fetchSlideBlob(3),
      ]);
      for (let i = 0; i < blobs.length; i += 1) {
        triggerBlobDownload(blobs[i], `velogoal-slajd-${i + 1}.png`);
        if (i < blobs.length - 1) {
          await new Promise((r) => window.setTimeout(r, 240));
        }
      }
      onNotify?.(
        platform === 'tiktok'
          ? 'Pobrano paczkę 3 slajdów PNG na TikTok!'
          : 'Pobrano paczkę 3 slajdów PNG!',
        'sapphire'
      );
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : 'Nie udało się pobrać paczki slajdów',
        'gold'
      );
    } finally {
      setDownloadingSlide(null);
    }
  };

  const handleNativeShare = async () => {
    if (isSharingNative) return;
    setIsSharingNative(true);
    try {
      const blobs = await Promise.all([
        fetchSlideBlob(1),
        fetchSlideBlob(2),
        fetchSlideBlob(3),
      ]);
      const files = blobs.map(
        (blob, idx) =>
          new File([blob], `velogoal-slajd-${idx + 1}.png`, { type: 'image/png' })
      );

      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        (typeof navigator.canShare !== 'function' || navigator.canShare({ files }))
      ) {
        try {
          await navigator.share({
            files,
            title: fitCleanText(title, 60),
          });
          onNotify?.('Udostępniono 3 slajdy PNG!', 'sapphire');
          return;
        } catch (err) {
          // User cancelled native share sheet cleanly
          if (err instanceof Error && err.name === 'AbortError') return;
        }
      }

      // Fallback to sequential downloads when file sharing isn't supported
      for (let i = 0; i < blobs.length; i += 1) {
        triggerBlobDownload(blobs[i], `velogoal-slajd-${i + 1}.png`);
        if (i < blobs.length - 1) {
          await new Promise((r) => window.setTimeout(r, 240));
        }
      }
      onNotify?.('Pobrano 3 slajdy PNG na urządzenie', 'sapphire');
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : 'Nie udało się przygotować slajdów',
        'gold'
      );
    } finally {
      setIsSharingNative(false);
    }
  };

  const handleCopyCaption = async () => {
    try {
      const textToCopy =
        platform === 'tiktok' ? sanitizeTikTokCaption(caption) : caption;
      await navigator.clipboard.writeText(textToCopy);
      setCopiedCaption(true);
      onNotify?.('Skopiowano opis!', 'sapphire');
      window.setTimeout(() => setCopiedCaption(false), 1800);
    } catch {
      onNotify?.('Nie udało się skopiować opisu', 'gold');
    }
  };

  const handlePublishToInstagram = async () => {
    // STRICT GUARD: NEVER publish to Instagram when TikTok mode is active
    if (!item || platform !== 'instagram') return;
    if (publishingRef.current || hasPublished || publishState.state === 'publishing') return;

    publishingRef.current = true;
    setPublishState({ state: 'publishing' });

    try {
      const res = await fetch('/api/publish-ig', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          title: fitCleanText(title || item.title, 125),
          description: fitCleanText(description || item.description || item.summary || title, 450),
          subtitle: fitCleanText(description || title, 180),
          question: fitCleanText(question || defaultQuestionForCategory(item.category), 130),
          badge: resolvedBadge,
          club: resolvedClub,
          sourceName: resolvedSource,
          accent: resolvedAccent,
          img: imageUrl.trim(),
          articleUrl: item.url || '',
          type: item.category,
          handle: INSTAGRAM_HANDLE,
          caption,
        }),
      });

      const rawText = await res.text();
      let data: {
        ok?: boolean;
        igMediaId?: string;
        error?: string;
        metaError?: unknown;
      } = {};
      if (rawText) {
        try {
          data = JSON.parse(rawText) as typeof data;
        } catch {
          data = { error: rawText.replace(/\s+/g, ' ').trim().slice(0, 220) };
        }
      }

      if (res.status === 401) {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent(ADMIN_AUTH_CHANGE_EVENT, { detail: { authenticated: false } })
          );
        }
        onUnauthorized?.();
      }

      if (!res.ok || !data.ok) {
        const metaDetail =
          data.metaError && typeof data.metaError === 'object'
            ? (() => {
                const errObj = (
                  data.metaError as { error?: { message?: string; code?: number } }
                ).error;
                if (errObj?.message) {
                  return ` (Meta${errObj.code ? ` #${errObj.code}` : ''}: ${errObj.message})`;
                }
                return '';
              })()
            : '';
        const errMsg = `${data.error || `Błąd HTTP ${res.status}`}${metaDetail}`;
        setPublishState({ state: 'error', message: errMsg });
        onNotify?.(errMsg, 'gold');
        return;
      }

      const successMsg = data.igMediaId
        ? `Opublikowano karuzelę na ${INSTAGRAM_HANDLE}! (ID: ${data.igMediaId})`
        : `Opublikowano karuzelę na ${INSTAGRAM_HANDLE}!`;
      setHasPublished(true);
      setPublishState({
        state: 'success',
        message: successMsg,
        igMediaId: data.igMediaId,
      });
      onNotify?.(successMsg, 'sapphire');
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Błąd połączenia z /api/publish-ig.';
      setPublishState({ state: 'error', message: msg });
      onNotify?.(msg, 'gold');
    } finally {
      publishingRef.current = false;
    }
  };

  if (!item) return null;

  return (
    <div
      data-testid="social-pack-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Paczka IG / TikTok"
      className="fixed inset-0 z-[90] flex items-end md:items-center justify-center p-0 md:p-5 bg-black/78 backdrop-blur-md ios-backdrop-enter"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="ios-sheet-enter w-full h-[100dvh] md:h-auto md:max-h-[92dvh] md:max-w-5xl flex flex-col rounded-none md:rounded-[28px] bg-[#0D0F17] md:border md:border-white/[0.12] shadow-[0_36px_100px_rgba(0,0,0,0.78)] text-white overflow-hidden">
        {/* Sticky Top Header */}
        <div className="sticky top-0 z-20 px-4 sm:px-6 py-3.5 border-b border-white/[0.08] bg-[#0D0F17]/95 backdrop-blur-md flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-2xl bg-[#0A84FF]/20 border border-[#0A84FF]/40 text-[#5AC8FA] flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-display font-bold text-sm sm:text-base leading-tight truncate">
                  Paczka IG / TikTok
                </h2>
                {isTranslatingPl && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#0A84FF]/20 border border-[#0A84FF]/40 text-[10px] font-semibold text-[#64D2FF] animate-pulse shrink-0">
                    Tłumaczenie PL…
                  </span>
                )}
                {hasPublished && (
                  <span
                    data-testid="social-pack-published-badge"
                    className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-[10px] font-bold text-emerald-300 shrink-0"
                  >
                    ✓ Opublikowano
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400 truncate">
                {resolvedClub} · 3 slajdy 1080×1350 (4:5) HD
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="social-pack-close"
            onClick={onClose}
            aria-label="Zamknij"
            className="min-h-[44px] min-w-[44px] px-3 rounded-xl bg-white/[0.08] hover:bg-white/[0.16] flex items-center justify-center gap-1.5 text-xs font-semibold text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
            <span className="hidden sm:inline">Zamknij</span>
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5 pb-10 space-y-5">
          {/* Platform Switcher: Instagram @velogoal3k vs TikTok velogoal6 */}
          <div className="grid grid-cols-2 p-1 rounded-2xl bg-white/[0.05] border border-white/[0.1] gap-1">
            <button
              type="button"
              data-testid="social-pack-mode-instagram"
              onClick={() => setPlatform('instagram')}
              className={`min-h-[44px] inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                platform === 'instagram'
                  ? 'bg-[#0A84FF] text-white shadow-[0_8px_20px_-8px_rgba(10,132,255,0.8)]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Instagram className="w-4 h-4 shrink-0" />
              <span className="truncate">Instagram {INSTAGRAM_HANDLE}</span>
            </button>
            <button
              type="button"
              data-testid="social-pack-mode-tiktok"
              onClick={() => setPlatform('tiktok')}
              className={`min-h-[44px] inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                platform === 'tiktok'
                  ? 'bg-[#0A84FF] text-white shadow-[0_8px_20px_-8px_rgba(10,132,255,0.8)]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Film className="w-4 h-4 shrink-0" />
              <span className="truncate">TikTok {TIKTOK_NAME}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left Column: Live /api/og 3-Slide Preview */}
            <div className="lg:col-span-5 space-y-3">
              {/* Slide Switcher Tabs */}
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { num: 1, label: 'Slajd 1: Okładka' },
                    { num: 2, label: 'Slajd 2: Opis' },
                    { num: 3, label: 'Slajd 3: Pytanie' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.num}
                    type="button"
                    data-testid={`social-pack-slide-tab-${tab.num}`}
                    onClick={() => setActiveSlide(tab.num)}
                    className={`min-h-[44px] px-2 py-1.5 rounded-xl text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer border ${
                      activeSlide === tab.num
                        ? 'bg-white text-[#0D0F17] border-white'
                        : 'bg-white/[0.05] text-slate-300 border-white/[0.09] hover:bg-white/[0.1]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* 4:5 Live Preview Frame */}
              <div className="relative aspect-[4/5] w-full max-w-[400px] mx-auto rounded-2xl overflow-hidden bg-[#060913] border border-white/[0.12] shadow-2xl">
                {activePreviewUrl && (
                  <img
                    key={activePreviewUrl}
                    src={activePreviewUrl}
                    alt={`Podgląd slajdu ${activeSlide}`}
                    onLoad={() => {
                      setImgLoading(false);
                      setImgError(false);
                    }}
                    onError={() => {
                      setImgLoading(false);
                      setImgError(true);
                    }}
                    className={`w-full h-full object-cover transition-opacity duration-200 ${
                      imgLoading ? 'opacity-30' : 'opacity-100'
                    }`}
                  />
                )}

                {imgLoading && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#060913]/65 backdrop-blur-xs">
                    <Loader2 className="w-6 h-6 animate-spin text-[#5AC8FA]" />
                    <span className="text-xs font-semibold text-slate-200">
                      Renderowanie HD slajdu {activeSlide}/3…
                    </span>
                  </div>
                )}

                {imgError && !imgLoading && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-5 text-center bg-[#060913]/90">
                    <AlertCircle className="w-6 h-6 text-[#FF6961]" />
                    <p className="text-xs text-slate-300">
                      Nie udało się załadować podglądu slajdu z /api/og.
                    </p>
                    <button
                      type="button"
                      onClick={() => setReloadNonce((n) => n + 1)}
                      className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-white/[0.1] hover:bg-white/[0.18] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Spróbuj ponownie</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Individual Slide Download Row (1, 2, 3) */}
              <div className="max-w-[400px] mx-auto flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-400">
                  Pojedynczy PNG:
                </span>
                <div className="flex items-center gap-1.5">
                  {([1, 2, 3] as const).map((slideNum) => (
                    <button
                      key={slideNum}
                      type="button"
                      data-testid={`social-pack-download-${slideNum}`}
                      disabled={downloadingSlide !== null}
                      onClick={() => void handleDownloadSingleSlide(slideNum)}
                      className="min-h-[44px] min-w-[44px] px-3 rounded-xl bg-white/[0.07] hover:bg-white/[0.15] disabled:opacity-60 border border-white/[0.1] text-xs font-bold text-white inline-flex items-center justify-center gap-1 cursor-pointer"
                      title={`Pobierz slajd ${slideNum} (PNG)`}
                    >
                      {downloadingSlide === slideNum ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <>
                          <Download className="w-3 h-3 text-[#5AC8FA]" />
                          <span>{slideNum}</span>
                        </>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Right Column: Actions + Collapsible Inline Tweaks */}
            <div className="lg:col-span-7 space-y-4">
              {/* Primary 1-Click Action Stack */}
              <div className="rounded-2xl bg-white/[0.035] border border-white/[0.1] p-4 space-y-2.5">
                {/* 1-Click Download Full Pack (3 PNGs) */}
                <button
                  type="button"
                  data-testid="social-pack-download-all"
                  disabled={downloadingSlide !== null}
                  onClick={() => void handleDownloadAllSlides()}
                  className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-white text-[#0D0F17] hover:bg-slate-100 disabled:opacity-65 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  {downloadingSlide === 'all' ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Pobieranie 3 slajdów HD (PNG)…</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4" />
                      <span>Pobierz paczkę (3 slajdy PNG)</span>
                    </>
                  )}
                </button>

                {/* Mobile Native Share (Camera Roll 1-Tap on iPhone/Android) */}
                {canNativeShare && (
                  <button
                    type="button"
                    data-testid="social-pack-native-share"
                    disabled={isSharingNative}
                    onClick={() => void handleNativeShare()}
                    className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#0A84FF]/18 hover:bg-[#0A84FF]/28 border border-[#0A84FF]/45 disabled:opacity-65 text-xs sm:text-sm font-semibold text-[#8FD4FF] inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    {isSharingNative ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Przygotowywanie plików…</span>
                      </>
                    ) : (
                      <>
                        <Share2 className="w-4 h-4" />
                        <span>Udostępnij / Zapisz na telefonie</span>
                      </>
                    )}
                  </button>
                )}

                {/* 1-Click Copy Caption */}
                <button
                  type="button"
                  data-testid="social-pack-copy-caption"
                  onClick={() => void handleCopyCaption()}
                  className={`w-full min-h-[46px] px-4 py-2.5 rounded-xl border text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                    copiedCaption
                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                      : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/[0.12] text-white'
                  }`}
                >
                  {copiedCaption ? (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Skopiowano opis!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      <span>
                        {platform === 'tiktok'
                          ? `Kopiuj opis TikTok (${TIKTOK_NAME})`
                          : 'Kopiuj opis'}
                      </span>
                    </>
                  )}
                </button>

                {/* STRICT PLATFORM GUARD: Instagram Publish Button ONLY visible in Instagram mode */}
                {platform === 'instagram' && (
                  <button
                    type="button"
                    data-testid="social-pack-publish-ig"
                    disabled={publishState.state === 'publishing' || hasPublished}
                    onClick={() => void handlePublishToInstagram()}
                    className={`w-full min-h-[46px] px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors ${
                      hasPublished
                        ? 'bg-emerald-500/20 border border-emerald-400/45 text-emerald-300 cursor-default'
                        : 'bg-[#0A84FF] hover:bg-[#2997FF] disabled:opacity-65 text-white cursor-pointer shadow-[0_10px_24px_-10px_rgba(10,132,255,0.85)]'
                    }`}
                  >
                    {publishState.state === 'publishing' ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Wysyłanie 3 slajdów na IG…</span>
                      </>
                    ) : hasPublished ? (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>✓ Opublikowano na {INSTAGRAM_HANDLE}</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4" />
                        <span>Wrzuć karuzelę na IG ({INSTAGRAM_HANDLE})</span>
                      </>
                    )}
                  </button>
                )}

                {publishState.state === 'success' && (
                  <div
                    data-testid="social-pack-publish-success"
                    className="rounded-xl bg-emerald-500/14 border border-emerald-400/40 px-3.5 py-2.5 text-xs text-emerald-200 flex items-center gap-2"
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span className="break-words">{publishState.message}</span>
                  </div>
                )}

                {publishState.state === 'error' && (
                  <div
                    data-testid="social-pack-publish-error"
                    className="rounded-xl bg-rose-500/14 border border-rose-400/40 px-3.5 py-2.5 text-xs text-rose-200 flex items-start gap-2"
                  >
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <span className="break-words">{publishState.message}</span>
                  </div>
                )}
              </div>

              {/* Collapsible Quick Inline Tweaks */}
              <div className="rounded-2xl bg-white/[0.03] border border-white/[0.1] overflow-hidden">
                <button
                  type="button"
                  data-testid="social-pack-toggle-tweaks"
                  onClick={() => setShowTweaks((prev) => !prev)}
                  className="w-full min-h-[46px] px-4 py-3 flex items-center justify-between gap-2 text-xs sm:text-sm font-semibold text-slate-200 hover:text-white cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <SlidersHorizontal className="w-4 h-4 text-[#5AC8FA]" />
                    <span>Szybka edycja tekstów i zdjęcia</span>
                  </span>
                  {showTweaks ? (
                    <ChevronUp className="w-4 h-4 text-slate-400" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-400" />
                  )}
                </button>

                {showTweaks && (
                  <div className="px-4 pb-4 pt-2 border-t border-white/[0.07] space-y-3.5">
                    <div className="space-y-1">
                      <label
                        htmlFor="sp-headline-input"
                        className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block"
                      >
                        Nagłówek
                      </label>
                      <input
                        id="sp-headline-input"
                        type="text"
                        value={title}
                        onChange={(e) => {
                          titleDirtyRef.current = true;
                          setTitle(e.target.value);
                        }}
                        className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-white/[0.05] border border-white/[0.12] focus:border-[#0A84FF] outline-none text-xs sm:text-sm text-white"
                      />
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor="sp-desc-input"
                        className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block"
                      >
                        Opis (Slajd 2)
                      </label>
                      <textarea
                        id="sp-desc-input"
                        rows={3}
                        value={description}
                        onChange={(e) => {
                          descDirtyRef.current = true;
                          setDescription(e.target.value);
                        }}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.05] border border-white/[0.12] focus:border-[#0A84FF] outline-none text-xs sm:text-sm text-white resize-y"
                      />
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor="sp-image-input"
                        className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block"
                      >
                        Link do zdjęcia (URL) — opcjonalna podmiana
                      </label>
                      <input
                        id="sp-image-input"
                        type="url"
                        value={imageUrl}
                        onChange={(e) => setImageUrl(e.target.value)}
                        placeholder="https://... (puste = automatyczne zdjęcie HD z artykułu)"
                        className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-white/[0.05] border border-white/[0.12] focus:border-[#0A84FF] outline-none text-xs text-white placeholder:text-slate-500"
                      />
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor="sp-question-input"
                        className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block"
                      >
                        Pytanie (Slajd 3)
                      </label>
                      <input
                        id="sp-question-input"
                        type="text"
                        value={question}
                        onChange={(e) => setQuestion(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-white/[0.05] border border-white/[0.12] focus:border-[#0A84FF] outline-none text-xs sm:text-sm text-white"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="sp-caption-input"
                          className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block"
                        >
                          Opis posta ({platform === 'tiktok' ? `TikTok · ${TIKTOK_NAME}` : `IG · ${INSTAGRAM_HANDLE}`})
                        </label>
                        {captionDirtyRef.current && (
                          <button
                            type="button"
                            onClick={() => {
                              captionDirtyRef.current = false;
                              setCaption(
                                buildCaption(
                                  {
                                    category: item.category,
                                    title,
                                    description,
                                    club: resolvedClub,
                                    source: resolvedSource,
                                    question,
                                  },
                                  platform
                                )
                              );
                            }}
                            className="text-[11px] font-semibold text-[#5AC8FA] hover:underline cursor-pointer"
                          >
                            Przywróć auto
                          </button>
                        )}
                      </div>
                      <textarea
                        id="sp-caption-input"
                        rows={6}
                        value={caption}
                        onChange={(e) => {
                          captionDirtyRef.current = true;
                          setCaption(e.target.value);
                        }}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.05] border border-white/[0.12] focus:border-[#0A84FF] outline-none text-xs text-slate-100 leading-relaxed resize-y"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
