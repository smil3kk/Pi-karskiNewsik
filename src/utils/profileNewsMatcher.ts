import type { Club, NewsArticle } from '../types/portal';
import { normalizeTextKey } from './clubResolver';

const NAME_SUFFIXES = new Set(['jr', 'jr.', 'sr', 'sr.', 'ii', 'iii', 'iv']);
const SURNAME_PARTICLES = new Set([
  'van',
  'von',
  'de',
  'del',
  'della',
  'di',
  'da',
  'dos',
  'das',
  'la',
  'le',
  'el',
  'al',
  'st',
  'saint',
  'mac',
  'mc',
]);

/**
 * Extracts strict-match surname search terms from a player's full display name.
 * Handles initials ("K. Mbappé"), suffixes ("Vinícius Júnior"), compound surnames
 * ("Virgil van Dijk", "Kevin De Bruyne"), and mononyms ("Rodri", "Pedri").
 */
export function extractPlayerSurnameKeys(playerName: string): string[] {
  const cleaned = playerName.trim().replace(/\s+/g, ' ');
  if (!cleaned) return [];

  const rawTokens = cleaned
    .split(/\s+/)
    .map((tok) => tok.trim())
    .filter(Boolean);

  // Strip trailing generational suffixes (Jr., III, etc.)
  const tokens = [...rawTokens];
  while (
    tokens.length > 1 &&
    NAME_SUFFIXES.has(tokens[tokens.length - 1].toLowerCase())
  ) {
    tokens.pop();
  }

  // Strip leading abbreviated initials ("K.", "R.")
  const nonInitialTokens = tokens.filter((tok) => !/^[A-Za-zÀ-ž]\.$/.test(tok));
  const working = nonInitialTokens.length > 0 ? nonInitialTokens : tokens;
  if (working.length === 0) return [];

  const keys = new Set<string>();
  const lastRaw = working[working.length - 1];
  const lastNorm = normalizeTextKey(lastRaw);

  // Compound surname (e.g. "van Dijk", "De Bruyne", "Di Maria")
  if (working.length >= 2) {
    const prevNorm = normalizeTextKey(working[working.length - 2]);
    if (SURNAME_PARTICLES.has(prevNorm) && lastNorm.length >= 3) {
      keys.add(`${prevNorm} ${lastNorm}`);
    }
  }

  // Strict primary surname (require >= 3 chars so short particles/initials never false-match)
  if (lastNorm.length >= 3) {
    keys.add(lastNorm);
    // Also support hyphenated surnames like "Alexander-Arnold" -> "alexander arnold" & "arnold"
    if (lastRaw.includes('-')) {
      const parts = lastRaw
        .split('-')
        .map((p) => normalizeTextKey(p))
        .filter((p) => p.length >= 4);
      for (const part of parts) {
        keys.add(part);
      }
    }
  } else {
    // Very short surname (e.g. "Li") -> require full normalized name to avoid false hits
    const fullNorm = normalizeTextKey(working.join(' '));
    if (fullNorm.length >= 4) keys.add(fullNorm);
  }

  return Array.from(keys);
}

function hasStrictWordPhrase(paddedNormalizedText: string, normalizedKey: string): boolean {
  if (!normalizedKey) return false;
  return paddedNormalizedText.includes(` ${normalizedKey} `);
}

/**
 * Filters the currently loaded live news feed for mentions of a player's surname
 * using strict whole-word boundary matching (zero substring false positives).
 */
export function filterRelatedPlayerNews(
  articles: readonly NewsArticle[],
  playerName: string,
  limit = 5
): NewsArticle[] {
  if (!articles.length || !playerName.trim()) return [];

  const surnameKeys = extractPlayerSurnameKeys(playerName);
  const fullNorm = normalizeTextKey(playerName);
  if (surnameKeys.length === 0 && fullNorm.length < 3) return [];

  const matchKeys = surnameKeys.length > 0 ? surnameKeys : [fullNorm];
  const scored: Array<{ article: NewsArticle; titleHit: boolean }> = [];

  for (const article of articles) {
    const titleText = ` ${normalizeTextKey(
      `${article.titlePl ?? ''} ${article.title.pl} ${article.title.en}`
    )} `;
    const titleHit = matchKeys.some((key) => hasStrictWordPhrase(titleText, key));

    if (titleHit) {
      scored.push({ article, titleHit: true });
      continue;
    }

    const bodyText = ` ${normalizeTextKey(
      [
        article.teaser.pl,
        article.teaser.en,
        article.summaryPl ?? '',
        article.summary.pl,
        article.summary.en,
        ...(article.keywords ?? []),
      ].join(' ')
    )} `;

    if (matchKeys.some((key) => hasStrictWordPhrase(bodyText, key))) {
      scored.push({ article, titleHit: false });
    }
  }

  scored.sort((a, b) => {
    if (a.titleHit !== b.titleHit) return a.titleHit ? -1 : 1;
    return (a.article.minutesAgo ?? 9999) - (b.article.minutesAgo ?? 9999);
  });

  return scored.slice(0, limit).map((entry) => entry.article);
}

/**
 * Filters the currently loaded live news feed for stories about a specific club
 * using clubIds plus strict whole-word boundary matching on club names.
 */
export function filterRelatedClubNews(
  articles: readonly NewsArticle[],
  clubId: string | null | undefined,
  clubName: string,
  clubsById: Record<string, Club>,
  limit = 5
): NewsArticle[] {
  if (!articles.length) return [];

  const normalizedClubId = clubId?.trim().toLowerCase() || null;
  const catalogClub = normalizedClubId ? clubsById[normalizedClubId] : undefined;

  const nameKeys = new Set<string>();
  for (const candidate of [
    clubName,
    catalogClub?.name,
    catalogClub?.displayNamePl,
  ]) {
    if (!candidate) continue;
    const norm = normalizeTextKey(candidate);
    if (norm.length >= 3) nameKeys.add(norm);
    // Strip common club prefix like "FC ", "AC ", "AS ", "CF "
    const stripped = normalizeTextKey(
      candidate.replace(/^(?:FC|AC|AS|SS|SC|RC|RB|CD|CF|VfB|VfL|TSG|OGC|RCD|AFC|KS|MKS|GKS|KKS)\s+/i, '')
    );
    if (stripped.length >= 4) nameKeys.add(stripped);
  }

  const keys = Array.from(nameKeys);
  const scored: Array<{ article: NewsArticle; primaryHit: boolean }> = [];

  for (const article of articles) {
    const primaryClubMatch = Boolean(
      normalizedClubId && article.clubIds?.[0]?.toLowerCase() === normalizedClubId
    );
    const anyClubIdMatch = Boolean(
      normalizedClubId &&
        article.clubIds?.some((id) => id.toLowerCase() === normalizedClubId)
    );

    const titleText = ` ${normalizeTextKey(
      `${article.titlePl ?? ''} ${article.title.pl} ${article.title.en}`
    )} `;
    const titleHit = keys.some((key) => hasStrictWordPhrase(titleText, key));

    if (primaryClubMatch || titleHit) {
      scored.push({ article, primaryHit: true });
      continue;
    }

    if (anyClubIdMatch) {
      scored.push({ article, primaryHit: false });
      continue;
    }

    const kwText = ` ${normalizeTextKey((article.keywords ?? []).join(' '))} `;
    if (keys.some((key) => hasStrictWordPhrase(kwText, key))) {
      scored.push({ article, primaryHit: false });
    }
  }

  scored.sort((a, b) => {
    if (a.primaryHit !== b.primaryHit) return a.primaryHit ? -1 : 1;
    return (a.article.minutesAgo ?? 9999) - (b.article.minutesAgo ?? 9999);
  });

  return scored.slice(0, limit).map((entry) => entry.article);
}
