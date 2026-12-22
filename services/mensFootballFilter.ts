import type {
  MatchPick,
  NewsArticle,
  TransferRumor,
} from '../src/types/portal';

/**
 * STRICT MEN'S FOOTBALL ONLY FILTER (100% FREE · ZERO GEMINI API)
 *
 * Runs on EVERY incoming RSS item (Home, Raport Dnia, Transfers, Live widget, Ticker)
 * and every cached record BEFORE saving or displaying anything.
 *
 * Inspects:
 *   - Article URL (`link` / `sourceUrl`)
 *   - RSS `<category>` tags (`categories`)
 *   - Original title & translated Polish title (`title`, `titlePl`)
 *   - Description / summary / body (`description`, `summaryPl`, `fullBody`)
 */

const WOMENS_URL_AND_TAG_PATTERNS: RegExp[] = [
  /\/women(?:s|['’]s)?(?:\/|$|[?#_-])/i,
  /\/sport\/football\/womens/i,
  /womens[-_ ]football/i,
  /womens[-_ ]super[-_ ]league/i,
  /(?:^|[/_\-?&=.:\s])wsl(?=$|[/_\-&=.:\s])/i,
  /(?:^|[/_\-?&=.:\s])uwcl(?=$|[/_\-&=.:\s])/i,
  /(?:^|[/_\-?&=.:\s])nwsl(?=$|[/_\-&=.:\s])/i,
  /(?:^|[/_\-?&=.:\s])liga[-_ ]f(?=$|[/_\-&=.:\s])/i,
  /femenin[oa]/i,
  /femen[ií]/i,
  /frauen/i,
  /f[eé]minin(?:e|es)?/i,
  /kobiec[aeyąę]/i,
  /pilka[-_ ]kobiet/i,
  /pi[łl]ka[-_ ]kobiet/iu,
  /ekstraliga[-_ ]kobiet/i,
];

const WOMENS_TEXT_PATTERNS: RegExp[] = [
  // English women's football terms (strict word boundaries)
  /\bwomen\b/i,
  /\bwomen['’]s\b/i,
  /\bwomens\b/i,
  /\bwsl\b/i,
  /\buwcl\b/i,
  /\bnwsl\b/i,
  /\bwfc\b/i,
  /\bweuro\b/i,
  /\bwomen['’]s\s+super\s+league\b/i,
  /\bwomen['’]s\s+fa\s+cup\b/i,
  /\bwomen['’]s\s+champions\s+league\b/i,
  /\bwomen['’]s\s+world\s+cup\b/i,
  /\bwomen['’]s\s+euro\b/i,
  /\bbarclays\s+wsl\b/i,
  /\bliga\s+f\b/i,
  /\bfemenin[oa]\b/i,
  /\bfemen[ií]\b/iu,
  /\bfrauen(?:-?bundesliga)?\b/i,
  /\bf[eé]minin(?:e|es)?\b/iu,
  /\blionesses\b/i,
  /\bmatildas\b/i,
  /\buswnt\b/i,
  /\bshebelieves\b/i,
  /\bcharlton\s+athletic\s+women\b/i,
  /\b(?:arsenal|chelsea|liverpool|tottenham|everton|brighton|aston\s+villa|west\s+ham|crystal\s+palace|leicester|manchester\s+united|manchester\s+city|man\s+utd|man\s+city)\s+women\b/i,
  /\bladies\s+fc\b/i,
  // Prominent women's football players & coaches (often covered without "Women" in headlines/URLs)
  /\bsam\s+kerr\b/i,
  /\bkerr\b/i,
  /\blauren\s+james\b/i,
  /\balessia\s+russo\b/i,
  /\bleah\s+williamson\b/i,
  /\bmary\s+earps\b/i,
  /\blucy\s+bronze\b/i,
  /\bbeth\s+mead\b/i,
  /\bmiedema\b/i,
  /\bchloe\s+kelly\b/i,
  /\bkeira\s+walsh\b/i,
  /\bgeorgia\s+stanway\b/i,
  /\bmillie\s+bright\b/i,
  /\bfran\s+kirby\b/i,
  /\balexia\s+putellas\b/i,
  /\bputellas\b/i,
  /\baitana\s+bonmat[ií]\b/iu,
  /\bbonmat[ií]\b/iu,
  /\bewa\s+pajor\b/i,
  /\bpajor\b/i,
  /\bada\s+hegerberg\b/i,
  /\bhegerberg\b/i,
  /\btrinity\s+rodman\b/i,
  /\bsophia\s+smith\b/i,
  /\bmegan\s+rapinoe\b/i,
  /\balex\s+morgan\b/i,
  /\bsonia\s+bompastor\b/i,
  /\bbompastor\b/i,
  /\bemma\s+hayes\b/i,
  /\bsarina\s+wiegman\b/i,
  /\bmayra\s+ram[ií]rez\b/iu,
  /\bcatarina\s+macario\b/i,
  /\berin\s+cuthbert\b/i,
  /\bguro\s+reiten\b/i,
  /\bkatie\s+mccabe\b/i,
  /\bkhadija\s+shaw\b/i,
  /\bbunny\s+shaw\b/i,
  /\bren[eé]e\s+slegers\b/iu,
  /\bjonas\s+eidevall\b/i,
  /\bmarc\s+skinner\b/i,
  /\bgareth\s+taylor\b/i,
  /\bnina\s+patalon\b/i,
  // Polish women's football terms (Unicode-safe boundaries so diacritics never break matching)
  /(?:^|[^\p{L}\p{N}])pi[łl]kark(?:a|i|ę|e|ą|o|om|ach|ami)?(?=$|[^\p{L}\p{N}])/iu,
  /(?:^|[^\p{L}\p{N}])pi[łl]karek(?=$|[^\p{L}\p{N}])/iu,
  /(?:^|[^\p{L}\p{N}])kobiet(?:y|a|ą|ę|om|ach|ami)?(?=$|[^\p{L}\p{N}])/iu,
  /(?:^|[^\p{L}\p{N}])kobiec(?:a|y|e|ego|ej|emu|ym|ymi|ą|ę)(?=$|[^\p{L}\p{N}])/iu,
  /reprezentacj[\p{L}]*\s+kobiet/iu,
  /orlen\s+ekstralig[\p{L}]*/iu,
  /ekstralig[\p{L}]*\s+kobiet/iu,
];

const WOMENS_ESPN_SLUG_PATTERN =
  /(?:^|\.)w(?:\.|$)|women|nwsl|wsl|uwcl|shebelieves|weuro/i;

export function isWomensFootballUrl(url?: string | null): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (WOMENS_URL_AND_TAG_PATTERNS.some((re) => re.test(trimmed))) {
    return true;
  }
  const slugWords = trimmed.replace(/[/?#&=._-]+/g, ' ');
  return WOMENS_TEXT_PATTERNS.some((re) => re.test(slugWords));
}

export function isWomensFootballText(text?: string | null): boolean {
  if (!text) return false;
  const trimmed = text.trim();
  if (!trimmed) return false;
  return WOMENS_TEXT_PATTERNS.some((re) => re.test(trimmed));
}

export interface MensFootballFilterInput {
  link?: string | null;
  sourceUrl?: string | null;
  categories?: string[] | null;
  title?: string | null;
  titlePl?: string | null;
  description?: string | null;
  summaryPl?: string | null;
  fullBody?: string | null;
  keywords?: string[] | null;
}

/**
 * Returns `true` if ANY field (URL, RSS categories/tags, EN/PL title, description, or body)
 * indicates women's football.
 */
export function isWomensFootballItem(input: MensFootballFilterInput): boolean {
  if (isWomensFootballUrl(input.link) || isWomensFootballUrl(input.sourceUrl)) {
    return true;
  }

  if (Array.isArray(input.categories) && input.categories.length > 0) {
    const joinedTags = input.categories.join(' ');
    if (
      isWomensFootballUrl(joinedTags) ||
      isWomensFootballText(joinedTags)
    ) {
      return true;
    }
  }

  const textPool = [
    input.title,
    input.titlePl,
    input.description,
    input.summaryPl,
    input.fullBody,
    ...(input.keywords ?? []),
  ]
    .filter((v): v is string => Boolean(v && v.trim()))
    .join(' ');

  if (!textPool) return false;

  return isWomensFootballText(textPool);
}

/**
 * Strict men's football gate: returns `true` ONLY when the item is NOT women's football.
 */
export function isStrictMensFootballItem(
  input: MensFootballFilterInput
): boolean {
  return !isWomensFootballItem(input);
}

/**
 * Verifies an ESPN league slug strictly belongs to men's football (never `.w.`, WSL, NWSL, UWCL, etc.).
 */
export function isMensEspnSlug(slug?: string | null): boolean {
  if (!slug || !slug.trim()) return false;
  return !WOMENS_ESPN_SLUG_PATTERN.test(slug.trim());
}

export function isMensFootballArticle(article: NewsArticle): boolean {
  return isStrictMensFootballItem({
    sourceUrl: article.sourceUrl,
    title: `${article.title?.en ?? ''} ${article.title?.pl ?? ''}`,
    titlePl: article.titlePl,
    description: `${article.teaser?.en ?? ''} ${article.teaser?.pl ?? ''}`,
    summaryPl: article.summaryPl,
    fullBody: `${article.summary?.en ?? ''} ${article.summary?.pl ?? ''} ${article.bodyPl ?? ''}`,
    keywords: article.keywords,
  });
}

export function isMensFootballTransfer(transfer: TransferRumor): boolean {
  return isStrictMensFootballItem({
    sourceUrl: transfer.sourceUrl,
    title: `${transfer.headline?.en ?? ''} ${transfer.headline?.pl ?? ''} ${transfer.playerName ?? ''}`,
    titlePl: transfer.titlePl,
    description: `${transfer.sourceNote?.en ?? ''} ${transfer.sourceNote?.pl ?? ''}`,
    summaryPl: transfer.summaryPl,
    keywords: transfer.keywords,
  });
}

export function isMensFootballMatch(match: MatchPick): boolean {
  if (match.espnLeagueSlug && !isMensEspnSlug(match.espnLeagueSlug)) {
    return false;
  }
  const teamText = `${match.homeTeamName ?? ''} ${match.awayTeamName ?? ''} ${match.homeClubId} ${match.awayClubId}`;
  return !isWomensFootballText(teamText);
}

export function filterMensNewsArticles(articles: NewsArticle[]): NewsArticle[] {
  return articles.filter(isMensFootballArticle);
}

export function filterMensTransfers(
  transfers: TransferRumor[]
): TransferRumor[] {
  return transfers.filter(isMensFootballTransfer);
}

export function filterMensMatches(matches: MatchPick[]): MatchPick[] {
  return matches.filter(isMensFootballMatch);
}
