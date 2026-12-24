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

async function translateViaGoogleFree(text: string): Promise<string | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=pl&dt=t&q=${encodeURIComponent(
      text
    )}`;
    const res = await fetch(url, {
      signal: controller.signal,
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
  } finally {
    clearTimeout(timeout);
  }
}

async function translateViaMyMemory(text: string): Promise<string | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);
  try {
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
      text.slice(0, 480)
    )}&langpair=en|pl`;
    const res = await fetch(url, {
      signal: controller.signal,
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
  } finally {
    clearTimeout(timeout);
  }
}

async function translateSingleLineToPolish(line: string): Promise<string> {
  const trimmed = line.trim();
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
  const emojiMatch = trimmed.match(/^((?:[\p{Emoji_Presentation}\p{Extended_Pictographic}]\uFE0F?\s*)+)(.+)$/u);
  const prefix = emojiMatch ? emojiMatch[1] : '';
  const body = emojiMatch ? emojiMatch[2].trim() : trimmed;
  if (!body || isClearlyPolish(body)) return trimmed;

  const viaGoogle = await translateViaGoogleFree(body);
  if (viaGoogle) {
    return prefix ? `${prefix}${viaGoogle}` : viaGoogle;
  }

  const viaMyMemory = await translateViaMyMemory(body);
  if (viaMyMemory) {
    return prefix ? `${prefix}${viaMyMemory}` : viaMyMemory;
  }

  return trimmed;
}

/**
 * Ensures any text (single-line headline/bullet or multi-line IG caption) is in Polish
 * using free public endpoints (Google Translate gtx + MyMemory fallback).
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
