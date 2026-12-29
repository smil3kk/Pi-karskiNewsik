import { stripAllHtml } from './htmlSanitizer.js';

export { stripAllHtml };

const POLISH_DIACRITIC_RE = /[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/;

const POLISH_COMMON_WORDS_RE =
  /\b(się|oraz|przez|piłkarz|piłkarza|piłkarze|klub|klubu|kluby|mecz|meczu|mecze|bramk[aęi]|gol[ae]?|trener|liga|ligi|sezon|sezonu|kontrakt|transfer|transferu|wygrał|przegrał|zremisował|będzie|może|tylko|przed|który|która|które|jego|tego|jest|są|nie|dla|przy|nad|pod|już|także|również|według|oficjalnie|źródło|więcej|obserwuj|komentarzu|analiza|statystyczny|spotkaniu|decyzja)\b/i;

const ENGLISH_STRONG_WORDS_RE =
  /\b(the|with|from|after|their|will|have|has|been|were|was|that|this|into|over|says|said|could|would|should|against|ahead|about|during|before|between|signed|signs|joins|joined|manager|striker|midfielder|defender|goalkeeper|injury|injured|confirmed|reports|report|claims|targets|target|transfer|premier|league|champions)\b/gi;

const POLISH_STRONG_WORDS_RE =
  /\b(się|oraz|przez|piłkarz|piłkarza|piłkarze|klub|klubu|mecz|meczu|bramk[aęi]|trener|liga|ligi|sezon|kontrakt|wygrał|przegrał|zremisował|będzie|może|tylko|przed|który|która|które|jego|tego|jest|są|nie|dla|już|także|według|oficjalnie|źródło|więcej|obserwuj|komentarzu|analiza|spotkaniu)\b/gi;

const GENERIC_FILLER_RE =
  /najwa[żz]niejsze\s+szczeg[oó][łl]y(?:\s+i\s+(?:reakcje|statystyki))?(?:\s+znajdziesz\s+w(?:\s+serwisie)?\s+velogoal)?/i;

const DANGLING_POLISH_END_WORDS = new Set([
  'i', 'w', 'z', 'na', 'do', 'o', 'po', 'za', 'od', 'dla', 'ze', 'we', 'czy',
  'ale', 'oraz', 'że', 'ze', 'się', 'sie', 'przez', 'przed', 'nad', 'pod',
  'przy', 'a', 'u', 'ku', 'bez', 'jak', 'jako', 'który', 'która', 'które',
  'ktory', 'ktora', 'ktore', 'ten', 'ta', 'to', 'te', 'jego', 'jej', 'ich',
  'the', 'a', 'an', 'of', 'in', 'on', 'to', 'for', 'with', 'by', 'at', 'as', 'and', 'or',
]);

/**
 * Fixes literal machine-translation football phrases and strips broken colloquial
 * quote clutter (e.g. `"Och, wrócił, wszystko w porządku!"`) while guaranteeing
 * zero raw HTML tags.
 */
export function normalizePolishFootballPhrases(raw: string): string {
  let text = stripAllHtml(raw || '');
  if (!text) return '';

  // Strip broken colloquial raw quote interjections at the start when substantive news follows
  const strippedLeadingInterjection = text.replace(
    /^[„"''«]?\s*(?:Och|Ach|Oh|Wow|Hej|Cóż|No cóż|Tak|Nie)[,!.]?\s+[^.!?]{0,68}[!?][”"''»]?\s*(?:[-–—:]\s*)?/iu,
    ''
  );
  if (strippedLeadingInterjection.trim().length >= 16) {
    text = strippedLeadingInterjection.trim();
    text = text.charAt(0).toUpperCase() + text.slice(1);
  }

  // Strip inline raw colloquial interjection quotes like `"Och, wrócił, wszystko w porządku!"`
  const strippedInlineInterjection = text.replace(
    /[„"''«]\s*(?:Och|Ach|Oh|Wow)[,!.]?\s+[^"”»]{0,68}[!?]\s*[”"''»]\s*/giu,
    ' '
  );
  if (strippedInlineInterjection.trim().length >= 16) {
    text = strippedInlineInterjection.trim();
  }

  const replacements: Array<[RegExp, string]> = [
    [/\bzaczyna\s+gra[cć]\s+w\b/gi, 'w pierwszym składzie'],
    [/\bzaczyna\s+dla\b/gi, 'w pierwszym składzie'],
    [/\bjest\s+nieobecny\s+podczas\s+meczu\b/gi, 'poza kadrą na mecz'],
    [/\bnieobecny\s+podczas\s+meczu\b/gi, 'poza kadrą na mecz'],
    [/\bkompletuje\s+klinicznego\b/gi, 'kompletuje skutecznego'],
    [/\bklinicznego\s+hat[- ]?tricka?\b/gi, 'skutecznego hat-tricka'],
    [/\bkliniczny\s+hat[- ]?trick\b/gi, 'skuteczny hat-trick'],
    [/\bkliniczne\s+wyko[nń]czenie\b/gi, 'skuteczne wykończenie'],
    [/\bpo\s+przebiciu\s+przez\b/gi, 'po podaniu'],
    [/\botwiera\s+punktacj[eę]\b/gi, 'otwiera wynik'],
    [/\bczysty\s+arkusz\b/gi, 'czyste konto'],
    [/\bczystego\s+arkusza\b/gi, 'czystego konta'],
    [/\b(?:zdobywa|strzela)\s+szelki\b/gi, 'zdobywa dublet'],
    [/\bma\s+szelki\b/gi, 'ma dublet'],
    [/\bokno\s+transferowe\b/gi, 'okienko transferowe'],
    [/\bokna\s+transferowego\b/gi, 'okienka transferowego'],
    [/\bw\s+oknie\s+transferowym\b/gi, 'w okienku transferowym'],
  ];

  for (const [pattern, replacement] of replacements) {
    text = text.replace(pattern, replacement);
  }

  return text
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,!?;:])/g, '$1')
    .trim();
}

/**
 * Truncates text to at most `maxLen` characters without cutting words in half.
 * Always runs `stripAllHtml` first so zero HTML can survive.
 */
export function truncateWords(text: string, maxLen: number): string {
  const cleaned = stripAllHtml(text).replace(/\s+/g, ' ').trim();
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
 * Always runs `stripAllHtml` first so zero HTML can survive.
 * Prefers ending cleanly at the last full sentence (`.`, `!`, `?`) or clean
 * headline clause boundary within budget; otherwise cuts at the last complete
 * word boundary and appends `…`.
 */
export function fitCleanText(text: string, maxChars: number): string {
  const cleaned = stripAllHtml(text).replace(/\s+/g, ' ').trim();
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

  // Prefer breaking cleanly before a trailing subtitle separator (" – ", " — ", " - ", ": ")
  const minClauseCutoff = Math.floor(maxChars * 0.52);
  for (let i = windowSlice.length - 1; i >= minClauseCutoff; i -= 1) {
    const ch = windowSlice[i];
    if (
      (ch === '–' || ch === '—') &&
      windowSlice[i - 1] === ' ' &&
      (cleaned[i + 1] === ' ' || !cleaned[i + 1])
    ) {
      const candidate = windowSlice.slice(0, i).trim();
      if (candidate.length >= minClauseCutoff) return candidate;
    }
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
    const cleaned = stripAllHtml(raw).replace(/\|/g, ' ').replace(/\s+/g, ' ').trim();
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
  const trimmed = stripAllHtml(text).trim();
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
const GEMINI_REWRITE_TIMEOUT_MS = 5500;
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

    return joined ? normalizePolishFootballPhrases(joined) : null;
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
    return normalizePolishFootballPhrases(translated);
  } catch {
    return null;
  }
}

async function translateSingleLineToPolish(
  line: string,
  timeoutMs = TRANSLATE_CALL_TIMEOUT_MS
): Promise<string> {
  const rawTrimmed = normalizeLruKey(line);
  if (!rawTrimmed) return '';

  // Preserve hashtag-only lines, URL/CTA footers, and numeric/handle tokens
  if (
    /^#\S+(\s+#\S+)*$/.test(rawTrimmed) ||
    /velogoal\.vercel\.app/i.test(rawTrimmed) ||
    /^18\+\s*\|/.test(rawTrimmed) ||
    /^📰\s*Źródło:/i.test(rawTrimmed) ||
    /^@[\w.]+$/.test(rawTrimmed)
  ) {
    return rawTrimmed.replace(/[<>]/g, '');
  }

  // Keep leading emoji prefix intact (e.g. "🚨 ", "💣 ", "📊 ", "👇 ")
  const emojiMatch = rawTrimmed.match(
    /^((?:[\p{Emoji_Presentation}\p{Extended_Pictographic}]\uFE0F?\s*)+)(.+)$/u
  );
  const prefix = emojiMatch ? emojiMatch[1] : '';
  const body = normalizeLruKey(stripAllHtml(emojiMatch ? emojiMatch[2] : rawTrimmed));
  if (!body) return '';
  if (isClearlyPolish(body)) {
    const normalizedPl = normalizePolishFootballPhrases(body);
    return prefix ? `${prefix}${normalizedPl}` : normalizedPl;
  }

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

  return prefix ? `${prefix}${body}` : body;
}

/**
 * Ensures any text (single-line headline/bullet or multi-line IG caption) is in Polish
 * using an in-memory 600-entry LRU cache + Google gtx / MyMemory + Polish football normalizer.
 */
export async function ensurePolish(text: string): Promise<string> {
  if (!text || !text.trim()) return '';

  if (text.includes('\n')) {
    const lines = text.split('\n');
    const translatedLines = await Promise.all(
      lines.map((line) => (line.trim() ? translateSingleLineToPolish(line) : Promise.resolve('')))
    );
    return translatedLines.join('\n').replace(/[<>]/g, '');
  }

  return translateSingleLineToPolish(text);
}

/**
 * Batch-translates an array of strings to Polish:
 * - Strips all HTML before & after translation
 * - Zero network calls for cached or already-Polish strings
 * - Deduplicates identical strings within the same batch
 * - Parallel worker pool capped at concurrency=5 with 2800ms per-call timeout
 * - Applies Polish football phrase normalizer to all outputs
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
    const trimmed = normalizeLruKey(stripAllHtml(raw));
    if (!trimmed) {
      results[i] = '';
      continue;
    }
    if (isClearlyPolish(trimmed)) {
      results[i] = normalizePolishFootballPhrases(trimmed);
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

export interface RewriteNewsItemInput {
  title: string;
  description?: string;
  club?: string;
  sourceName?: string;
}

export interface RewriteNewsItemOutput {
  title: string;
  description: string;
  usedGemini: boolean;
}

function stripTrailingEllipsis(text: string): string {
  return text.replace(/(?:\.{2,}|…)+\s*$/g, '').replace(/[,;:\-–—\s]+$/g, '').trim();
}

function trimDanglingEndWords(text: string): string {
  const words = text.split(/\s+/).filter(Boolean);
  while (words.length > 2) {
    const lastNorm = words[words.length - 1]
      .replace(/[,;:\-–—.!?]+$/g, '')
      .toLowerCase();
    if (DANGLING_POLISH_END_WORDS.has(lastNorm)) {
      words.pop();
    } else {
      break;
    }
  }
  return words.join(' ').replace(/[,;:\-–—\s]+$/g, '').trim();
}

/**
 * Fits a Polish editorial headline strictly within `maxChars` (default 56) as a complete,
 * punchy thought — NEVER cutting words in half and NEVER ending with `...` or `…`.
 */
export function fitNoEllipsisHeadline(raw: string, maxChars = 56): string {
  const normalized = stripTrailingEllipsis(normalizePolishFootballPhrases(raw || ''))
    .replace(/\s+/g, ' ')
    .trim();
  if (!normalized || maxChars <= 0) return '';
  if (normalized.length <= maxChars) return normalized;

  const slice = normalized.slice(0, maxChars);

  // 1. Prefer a full sentence ending (`.`, `!`, `?`) within budget
  const minSentence = Math.floor(maxChars * 0.45);
  for (let i = slice.length - 1; i >= minSentence; i -= 1) {
    const ch = slice[i];
    if (ch === '.' || ch === '!' || ch === '?') {
      const next = normalized[i + 1];
      if (!next || /\s/.test(next)) {
        return stripTrailingEllipsis(slice.slice(0, i + 1));
      }
    }
  }

  // 2. Prefer a clean clause separator (` – `, ` — `, `: `, ` - `, `, `)
  const minClause = Math.floor(maxChars * 0.45);
  for (let i = slice.length - 1; i >= minClause; i -= 1) {
    const ch = slice[i];
    if (
      ((ch === '–' || ch === '—' || ch === '-') &&
        slice[i - 1] === ' ' &&
        (normalized[i + 1] === ' ' || !normalized[i + 1])) ||
      ((ch === ':' || ch === ',' || ch === ';') &&
        (normalized[i + 1] === ' ' || !normalized[i + 1]))
    ) {
      const candidate = trimDanglingEndWords(slice.slice(0, i).trim());
      if (candidate.length >= minClause) return candidate;
    }
  }

  // 3. Fall back to the last complete word boundary without dangling prepositions or ellipsis
  const lastSpace = slice.lastIndexOf(' ');
  const baseCut = lastSpace > 0 ? slice.slice(0, lastSpace) : slice;
  return trimDanglingEndWords(stripTrailingEllipsis(baseCut)) || stripTrailingEllipsis(baseCut);
}

/**
 * Fits a concrete 1-sentence Polish summary strictly within `maxChars` (default 105),
 * always ending as a complete sentence with `.` or `!` (or `?`) — ZERO `...` / `…`
 * and NEVER returning generic filler like `"Najważniejsze szczegóły znajdziesz w VeloGoal"`.
 */
export function fitCompleteSentence(
  raw: string,
  maxChars = 105,
  fallbackTitle?: string
): string {
  const cleanedRaw = stripTrailingEllipsis(normalizePolishFootballPhrases(raw || ''))
    .replace(/\s+/g, ' ')
    .trim();
  const isGeneric = !cleanedRaw || GENERIC_FILLER_RE.test(cleanedRaw);

  let source = isGeneric ? '' : cleanedRaw;
  if (!source && fallbackTitle) {
    const cleanFb = fitNoEllipsisHeadline(fallbackTitle, Math.max(24, maxChars - 1));
    if (cleanFb) source = cleanFb;
  }
  if (!source) {
    source = 'Kluczowe rozstrzygnięcie dnia w europejskiej piłce nożnej.';
  }

  const ensureTerminalPunct = (str: string): string => {
    const clean = stripTrailingEllipsis(str).replace(/[,;:\-–—\s]+$/g, '').trim();
    if (!clean) return '';
    if (/[.!?]$/.test(clean)) return clean;
    return `${clean}.`;
  };

  if (source.length <= maxChars) {
    const candidate = ensureTerminalPunct(source);
    if (candidate.length <= maxChars) return candidate;
  }

  const budget = Math.max(12, maxChars);
  const windowSlice = source.slice(0, budget);

  // 1. Prefer the last complete sentence ending within budget
  const minSentence = Math.floor(budget * 0.38);
  for (let i = windowSlice.length - 1; i >= minSentence; i -= 1) {
    const ch = windowSlice[i];
    if (ch === '.' || ch === '!' || ch === '?') {
      const next = source[i + 1];
      if (!next || /\s/.test(next)) {
        return windowSlice.slice(0, i + 1).trim();
      }
    }
  }

  // 2. Prefer a clean clause break (` – `, ` — `, `; `, `, `) leaving room for `.`
  const innerSlice = source.slice(0, budget - 1);
  const minClause = Math.floor(budget * 0.45);
  for (let i = innerSlice.length - 1; i >= minClause; i -= 1) {
    const ch = innerSlice[i];
    if (
      ((ch === '–' || ch === '—') &&
        innerSlice[i - 1] === ' ' &&
        (source[i + 1] === ' ' || !source[i + 1])) ||
      ((ch === ';' || ch === ',') && (source[i + 1] === ' ' || !source[i + 1]))
    ) {
      const candidate = trimDanglingEndWords(innerSlice.slice(0, i).trim());
      if (candidate.length >= minClause) {
        return ensureTerminalPunct(candidate);
      }
    }
  }

  // 3. Last complete word boundary without dangling prepositions, terminated cleanly with `.`
  const lastSpace = innerSlice.lastIndexOf(' ');
  const cut = lastSpace > 0 ? innerSlice.slice(0, lastSpace) : innerSlice;
  const trimmed = trimDanglingEndWords(stripTrailingEllipsis(cut)) || stripTrailingEllipsis(cut);
  return ensureTerminalPunct(trimmed);
}

function parseGeminiJsonArray(rawText: string): Array<{ title?: unknown; description?: unknown }> | null {
  const trimmed = (rawText || '').trim();
  if (!trimmed) return null;

  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const tryParse = (candidate: string): Array<{ title?: unknown; description?: unknown }> | null => {
    try {
      const parsed: unknown = JSON.parse(candidate);
      if (Array.isArray(parsed)) {
        return parsed as Array<{ title?: unknown; description?: unknown }>;
      }
      if (parsed && typeof parsed === 'object' && Array.isArray((parsed as { items?: unknown }).items)) {
        return (parsed as { items: Array<{ title?: unknown; description?: unknown }> }).items;
      }
    } catch {
      return null;
    }
    return null;
  };

  const direct = tryParse(unfenced);
  if (direct) return direct;

  const bracketStart = unfenced.indexOf('[');
  const bracketEnd = unfenced.lastIndexOf(']');
  if (bracketStart !== -1 && bracketEnd > bracketStart) {
    return tryParse(unfenced.slice(bracketStart, bracketEnd + 1));
  }
  return null;
}

async function rewriteViaGemini25Flash(
  cleanItems: Array<{ title: string; description: string; club?: string }>,
  apiKey: string,
  timeoutMs: number
): Promise<Array<{ title: string; description: string }> | null> {
  const prompt = [
    'Jesteś doświadczonym redaktorem sportowym polskiego serwisu piłkarskiego VeloGoal.',
    'Przepisz poniższe 5 wiadomości na naturalny, dziennikarski język polski dla luksusowej karuzeli IG/TikTok.',
    'ZWRÓĆ WYŁĄCZNIE poprawną tablicę JSON o dokładnie tej samej liczbie elementów: [{"title":"...","description":"..."}].',
    'ZASADY KRYTYCZNE:',
    '1. "title": krótki, dynamiczny, kompletny polski nagłówek sportowy — MAKSYMALNIE 56 znaków, pełna myśl, NIGDY nie kończ wielokropkiem ("..." ani "…"), ZERO tagów HTML, ZERO zbędnych wtrąceń typu "Och, wrócił!".',
    '2. "description": JEDNO zwięzłe, konkretne polskie zdanie z realnymi faktami ze źródła — MAKSYMALNIE 105 znaków, pełne zdanie zakończone kropką lub wykrzyknikiem ("." lub "!"), NIGDY nie kończ wielokropkiem ("..." ani "…"), NIGDY nie używaj ogólników typu "Najważniejsze szczegóły znajdziesz w VeloGoal".',
    '3. Zachowaj dokładne fakty, nazwiska, wyniki i nazwy klubów. Używaj naturalnej polskiej terminologii piłkarskiej (np. "w pierwszym składzie", "poza kadrą na mecz", "skuteczny hat-trick", "po podaniu", "czyste konto", "dublet").',
    '',
    'WEJŚCIE JSON:',
    JSON.stringify(
      cleanItems.map((it, idx) => ({
        i: idx + 1,
        club: it.club || '',
        title: it.title,
        description: it.description,
      }))
    ),
  ].join('\n');

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
        apiKey
      )}`,
      {
        method: 'POST',
        signal: AbortSignal.timeout(timeoutMs),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.25,
            responseMimeType: 'application/json',
            maxOutputTokens: 1500,
          },
        }),
      }
    );
    if (!res.ok) return null;

    const payload = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawOut = payload.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const parsed = parseGeminiJsonArray(rawOut);
    if (!parsed || parsed.length !== cleanItems.length) return null;

    const validated: Array<{ title: string; description: string }> = [];
    for (let i = 0; i < cleanItems.length; i += 1) {
      const entry = parsed[i];
      const rawTitle = typeof entry?.title === 'string' ? entry.title : '';
      const rawDesc = typeof entry?.description === 'string' ? entry.description : '';
      const cleanTitle = fitNoEllipsisHeadline(rawTitle, 56);
      const cleanDesc = rawDesc && !GENERIC_FILLER_RE.test(rawDesc)
        ? fitCompleteSentence(rawDesc, 105, cleanTitle)
        : '';

      if (!cleanTitle || cleanTitle.length < 8) return null;
      validated.push({
        title: cleanTitle,
        description: cleanDesc,
      });
    }

    return validated;
  } catch {
    return null;
  }
}

/**
 * High-quality batch Polish news editor specifically for the 5 VIP daily IG/TikTok roundup stories:
 * - When `process.env.GEMINI_API_KEY` is configured, executes a single fast `gemini-2.5-flash`
 *   JSON call (`5500ms` timeout) to craft natural, journalistic Polish headlines (<= 56 chars,
 *   complete thoughts, ZERO `...`) and crisp 1-sentence factual summaries (<= 105 chars, complete
 *   sentence ending with `.` or `!`, ZERO generic filler).
 * - If `GEMINI_API_KEY` is missing or times out, falls back cleanly to Google Translate /
 *   MyMemory + `normalizePolishFootballPhrases` + zero-ellipsis complete-sentence fitting.
 */
export async function rewriteNewsToPolishBatch(
  items: RewriteNewsItemInput[],
  options?: { timeoutMs?: number }
): Promise<RewriteNewsItemOutput[]> {
  if (!Array.isArray(items) || items.length === 0) return [];

  const cleanItems = items.map((item) => {
    const cleanTitle = stripAllHtml(item.title || '');
    const rawDesc = stripAllHtml(item.description || '');
    const cleanDesc = GENERIC_FILLER_RE.test(rawDesc) ? '' : rawDesc;
    return {
      title: cleanTitle,
      description: cleanDesc,
      club: stripAllHtml(item.club || ''),
    };
  });

  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (apiKey) {
    const geminiTimeout = Math.max(1500, Math.min(options?.timeoutMs ?? GEMINI_REWRITE_TIMEOUT_MS, 7000));
    const aiOut = await rewriteViaGemini25Flash(cleanItems, apiKey, geminiTimeout);
    if (aiOut && aiOut.length === cleanItems.length) {
      return aiOut.map((row, idx) => {
        const title = fitNoEllipsisHeadline(row.title, 56);
        const rawSourceDesc = row.description || cleanItems[idx].description;
        const description = fitCompleteSentence(rawSourceDesc, 105, title);
        return {
          title,
          description,
          usedGemini: true,
        };
      });
    }
  }

  // Fallback: Google Translate / MyMemory + Polish Football Phrase Normalizer (ZERO ellipsis)
  const batchInputs: string[] = [];
  for (const item of cleanItems) {
    batchInputs.push(item.title);
    batchInputs.push(item.description);
  }
  const translated = await ensurePolishBatch(batchInputs, { concurrency: 6 });

  return cleanItems.map((item, idx) => {
    const plTitleRaw = normalizePolishFootballPhrases(translated[idx * 2] || item.title);
    const plDescRaw = normalizePolishFootballPhrases(translated[idx * 2 + 1] || item.description);
    const title = fitNoEllipsisHeadline(plTitleRaw || item.title, 56);
    const description = fitCompleteSentence(plDescRaw, 105, title);
    return {
      title,
      description,
      usedGemini: false,
    };
  });
}
