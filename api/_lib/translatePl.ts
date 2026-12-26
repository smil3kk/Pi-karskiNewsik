const POLISH_DIACRITIC_RE = /[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/;

const POLISH_COMMON_WORDS_RE =
  /\b(się|oraz|przez|piłkarz|piłkarza|piłkarze|klub|klubu|kluby|mecz|meczu|mecze|bramk[aęi]|gol[ae]?|trener|liga|ligi|sezon|sezonu|kontrakt|transfer|transferu|wygrał|przegrał|zremisował|będzie|może|tylko|przed|który|która|które|jego|tego|jest|są|nie|dla|przy|nad|pod|już|także|również|według|oficjalnie|źródło|więcej|obserwuj|komentarzu|analiza|statystyczny|spotkaniu|decyzja)\b/i;

const ENGLISH_STRONG_WORDS_RE =
  /\b(the|with|from|after|their|will|have|has|been|were|was|that|this|into|over|says|said|could|would|should|against|ahead|about|during|before|between|signed|signs|joins|joined|manager|striker|midfielder|defender|goalkeeper|injury|injured|confirmed|reports|report|claims|targets|target|transfer|premier|league|champions)\b/gi;

const POLISH_STRONG_WORDS_RE =
  /\b(się|oraz|przez|piłkarz|piłkarza|piłkarze|klub|klubu|mecz|meczu|bramk[aęi]|trener|liga|ligi|sezon|kontrakt|wygrał|przegrał|zremisował|będzie|może|tylko|przed|który|która|które|jego|tego|jest|są|nie|dla|już|także|według|oficjalnie|źródło|więcej|obserwuj|komentarzu|analiza|spotkaniu)\b/gi;

/**
 * Truncates text to at most `maxLen` characters without cutting words in half.
 */
export function truncateWords(text: string, maxLen: number): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned || maxLen <= 0) return '';
  if (cleaned.length <= maxLen) return cleaned;

  const sliced = cleaned.slice(0, maxLen);
  const lastSpace = sliced.lastIndexOf(' ');
  const cut = lastSpace > 0 ? sliced.slice(0, lastSpace) : cleaned.slice(0, Math.max(1, maxLen - 1));
  const trimmed = cut.replace(/[,.:;\-–—\s]+$/g, '').trim();
  return `${trimmed || sliced.trimEnd()}…`;
}

/**
 * Fits text strictly within `maxChars` without ever cutting a word in half.
 * Prefers ending cleanly at the last full sentence (`.`, `!`, `?`) within budget;
 * otherwise cuts at the last complete word boundary and appends `…`.
 */
export function fitCleanText(text: string, maxChars: number): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned || maxChars <= 0) return '';
  if (cleaned.length <= maxChars) return cleaned;

  const windowSlice = cleaned.slice(0, maxChars);
  const minSentenceCutoff = Math.floor(maxChars * 0.45);
  let lastSentenceEnd = -1;
  for (let i = windowSlice.length - 1; i >= minSentenceCutoff; i -= 1) {
    const ch = windowSlice[i];
    if (ch === '.' || ch === '!' || ch === '?') {
      const nextChar = cleaned[i + 1];
      if (!nextChar || /\s/.test(nextChar)) {
        lastSentenceEnd = i + 1;
        break;
      }
    }
  }
  if (lastSentenceEnd > 0) {
    return windowSlice.slice(0, lastSentenceEnd).trim();
  }

  return truncateWords(cleaned, maxChars);
}

/**
 * Builds up to 3 concise, non-redundant Polish bullet points for Slide 2.
 */
export function buildCleanSlidePoints(
  candidates: Array<string | undefined | null>,
  maxPerPoint = 105
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of candidates) {
    if (!raw) continue;
    const cleaned = raw.replace(/\|/g, ' ').replace(/\s+/g, ' ').trim();
    if (cleaned.length < 6) continue;

    const shortened = truncateWords(cleaned, maxPerPoint);
    const norm = shortened
      .toLowerCase()
      .replace(/[^a-z0-9ąćęłńóśźż]+/gi, ' ')
      .trim();
    if (!norm || seen.has(norm)) continue;

    // Avoid near-duplicate bullet points where one is a prefix of another
    let overlaps = false;
    for (const prev of seen) {
      if (
        (norm.length >= 24 && prev.includes(norm.slice(0, 24))) ||
        (prev.length >= 24 && norm.includes(prev.slice(0, 24)))
      ) {
        overlaps = true;
        break;
      }
    }
    if (overlaps) continue;

    seen.add(norm);
    result.push(shortened);
    if (result.length >= 3) break;
  }

  return result;
}

export function isClearlyPolish(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return true;

  // Preserve pure team matchup headers like "Arsenal vs Chelsea"
  if (/^[A-Za-zÀ-ž0-9 .'-]{2,36}\s+vs\.?\s+[A-Za-zÀ-ž0-9 .'-]{2,36}$/i.test(trimmed)) {
    return true;
  }

  const hasDiacritics = POLISH_DIACRITIC_RE.test(trimmed);
  const hasCommonPolish = POLISH_COMMON_WORDS_RE.test(trimmed);
  if (!hasDiacritics || !hasCommonPolish) {
    return false;
  }

  const enMatches = trimmed.match(ENGLISH_STRONG_WORDS_RE)?.length ?? 0;
  const plMatches = trimmed.match(POLISH_STRONG_WORDS_RE)?.length ?? 0;
  if (enMatches >= 3 && enMatches > plMatches) {
    return false;
  }

  return true;
}

const MAX_TRANSLATION_LRU_ENTRIES = 600;
const TRANSLATE_CALL_TIMEOUT_MS = 2800;
const translationLruCache = new Map<string, string>();

function normalizeLruKey(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

function lruGet(key: string): string | undefined {
  const hit = translationLruCache.get(key);
  if (hit === undefined) return undefined;
  // Refresh recency order for O(1) LRU
  translationLruCache.delete(key);
  translationLruCache.set(key, hit);
  return hit;
}

function lruSet(key: string, value: string): void {
  if (!key || !value) return;
  if (translationLruCache.has(key)) {
    translationLruCache.delete(key);
  } else if (translationLruCache.size >= MAX_TRANSLATION_LRU_ENTRIES) {
    const oldest = translationLruCache.keys().next().value;
    if (oldest !== undefined) {
      translationLruCache.delete(oldest);
    }
  }
  translationLruCache.set(key, value);
}

async function translateViaGoogleFree(
  text: string,
  timeoutMs = TRANSLATE_CALL_TIMEOUT_MS
): Promise<string | null> {
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=pl&dt=t&q=${encodeURIComponent(
      text
    )}`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(Math.min(timeoutMs, 3500)),
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; VeloGoalBot/1.0)',
      },
    });
    if (!res.ok) return null;

    const payload = (await res.json()) as unknown;
    if (!Array.isArray(payload) || !Array.isArray(payload[0])) return null;

    const joined = (payload[0] as unknown[])
      .map((seg) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
      .join('')
      .replace(/\s+/g, ' ')
      .trim();

    return joined || null;
  } catch {
    return null;
  }
}

async function translateViaMyMemory(
  text: string,
  timeoutMs = TRANSLATE_CALL_TIMEOUT_MS
): Promise<string | null> {
  try {
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
      text.slice(0, 480)
    )}&langpair=en|pl`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(Math.min(timeoutMs, 3500)),
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; VeloGoalBot/1.0)',
      },
    });
    if (!res.ok) return null;

    const json = (await res.json()) as {
      responseStatus?: number;
      responseData?: { translatedText?: string };
    };
    const translated = json.responseData?.translatedText?.replace(/\s+/g, ' ').trim();
    if (!translated) return null;
    if (
      /MYMEMORY WARNING|PLEASE SELECT TWO DISTINCT|QUERY LENGTH LIMIT/i.test(translated)
    ) {
      return null;
    }
    return translated;
  } catch {
    return null;
  }
}

async function translateSingleLineToPolish(
  line: string,
  timeoutMs = TRANSLATE_CALL_TIMEOUT_MS
): Promise<string> {
  const trimmed = normalizeLruKey(line);
  if (!trimmed) return '';
  if (isClearlyPolish(trimmed)) return trimmed;

  // Preserve hashtag-only lines, URL/CTA footers, and numeric/handle tokens
  if (
    /^#\S+(\s+#\S+)*$/.test(trimmed) ||
    /velogoal\.vercel\.app/i.test(trimmed) ||
    /^18\+\s*\|/.test(trimmed) ||
    /^📰\s*Źródło:/i.test(trimmed) ||
    /^@[\w.]+$/.test(trimmed)
  ) {
    return trimmed;
  }

  // Keep leading emoji prefix intact (e.g. "🚨 ", "💣 ", "📊 ", "👇 ")
  const emojiMatch = trimmed.match(
    /^((?:[\p{Emoji_Presentation}\p{Extended_Pictographic}]\uFE0F?\s*)+)(.+)$/u
  );
  const prefix = emojiMatch ? emojiMatch[1] : '';
  const body = emojiMatch ? normalizeLruKey(emojiMatch[2]) : trimmed;
  if (!body || isClearlyPolish(body)) return trimmed;

  const cached = lruGet(body);
  if (cached) {
    return prefix ? `${prefix}${cached}` : cached;
  }

  const viaGoogle = await translateViaGoogleFree(body, timeoutMs);
  if (viaGoogle) {
    lruSet(body, viaGoogle);
    return prefix ? `${prefix}${viaGoogle}` : viaGoogle;
  }

  const viaMyMemory = await translateViaMyMemory(body, timeoutMs);
  if (viaMyMemory) {
    lruSet(body, viaMyMemory);
    return prefix ? `${prefix}${viaMyMemory}` : viaMyMemory;
  }

  return trimmed;
}

/**
 * Ensures any text (single-line headline/bullet or multi-line IG caption) is in Polish
 * using an in-memory 600-entry LRU cache + free public endpoints (Google gtx + MyMemory fallback).
 */
export async function ensurePolish(text: string): Promise<string> {
  if (!text || !text.trim()) return '';

  if (text.includes('\n')) {
    const lines = text.split('\n');
    const translatedLines = await Promise.all(
      lines.map((line) => (line.trim() ? translateSingleLineToPolish(line) : Promise.resolve('')))
    );
    return translatedLines.join('\n');
  }

  return translateSingleLineToPolish(text);
}

/**
 * Batch-translates an array of strings to Polish:
 * - Zero network calls for cached or already-Polish strings
 * - Deduplicates identical strings within the same batch
 * - Parallel worker pool capped at concurrency=5 with 2800ms per-call timeout
 * - Falls back cleanly to original text on timeout/error
 */
export async function ensurePolishBatch(
  texts: string[],
  options?: { concurrency?: number; timeoutMs?: number }
): Promise<string[]> {
  if (!Array.isArray(texts) || texts.length === 0) return [];

  const concurrency = Math.max(1, Math.min(options?.concurrency ?? 5, 8));
  const timeoutMs = Math.min(options?.timeoutMs ?? TRANSLATE_CALL_TIMEOUT_MS, 3500);
  const results = new Array<string>(texts.length);
  const pendingByKey = new Map<string, number[]>();

  for (let i = 0; i < texts.length; i += 1) {
    const raw = typeof texts[i] === 'string' ? texts[i] : '';
    const trimmed = normalizeLruKey(raw);
    if (!trimmed || isClearlyPolish(trimmed)) {
      results[i] = trimmed || raw;
      continue;
    }
    const cached = lruGet(trimmed);
    if (cached) {
      results[i] = cached;
      continue;
    }
    const indices = pendingByKey.get(trimmed);
    if (indices) {
      indices.push(i);
    } else {
      pendingByKey.set(trimmed, [i]);
    }
  }

  const queue = Array.from(pendingByKey.entries());
  if (queue.length === 0) return results;

  let cursor = 0;
  const workerCount = Math.min(concurrency, queue.length);

  const worker = async () => {
    while (cursor < queue.length) {
      const idx = cursor;
      cursor += 1;
      const [sourceText, targetIndices] = queue[idx];
      let translated = sourceText;
      try {
        translated = await translateSingleLineToPolish(sourceText, timeoutMs);
      } catch {
        translated = sourceText;
      }
      for (const targetIdx of targetIndices) {
        results[targetIdx] = translated || sourceText;
      }
    }
  };

  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  return results;
}
