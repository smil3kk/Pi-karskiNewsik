import type {
  LocalizedText,
  TransferClubTag,
  TransferRumor,
} from '../src/types/portal';
import { findClubMatchesOrdered } from '../src/utils/clubMatcher';
import { isWomensFootballItem } from './mensFootballFilter';

/**
 * STRICT TRANSFER-ONLY FILTER, MATCH-JUNK BLOCKER, SMART CLUB RELATION &
 * FREE WIKIPEDIA PLAYER PORTRAIT RESOLVER (100% FREE · ZERO GEMINI API)
 */

export const WIKI_PLAYER_PHOTO_CACHE_KEY = 'velogoal_wiki_photos_v2';
const WIKI_HIT_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const WIKI_MISS_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const MAX_WIKI_CACHE_ENTRIES = 240;

const PLACEHOLDER_CLUB_IDS = new Set([
  'transfer-market',
  'external-club',
  'target-club',
  'unknown',
  '',
]);

/* -------------------------------------------------------------------------- */
/*  1. Feed Footer / Nav Junk Stripper                                        */
/* -------------------------------------------------------------------------- */

const FEED_JUNK_LINE_PATTERNS: RegExp[] = [
  // Strip Guardian / liveblog email prompts & trailer CTAs FIRST so dots never truncate pipe-nav matching
  /\b(?:email|mail)\s+[\w.+-]+@[\w.-]+\.[a-z]{2,}(?:\s+or\s+[\w\s@.-]+)?/gi,
  /\bemail\s+(?:us|me|the\s+desk|your\s+thoughts)[^|\n]*/gi,
  /\bcontinue\s+reading(?:\.{1,3}|…)?/gi,
  /\bread\s+more(?:\s+at\s+[\w.-]+)?(?:\.{1,3}|…)?/gi,
  // Guardian / portal pipe-separated nav bars: "Today's fixtures | Tables | Top scorers | ..."
  /(?:today['’]s\s+fixtures|fixtures|results)\s*\|\s*(?:tables?|standings|top\s+scorers?|live\s+scores?)(?:\s*\|\s*[^|\n.]*)*/gi,
  /(?:\|\s*(?:tables?|top\s+scorers?|fixtures?|results?|email\b)[^|\n.]*)+/gi,
  /\bwatch\s+live\s+on\s+sky\s+sports[^.\n]*/gi,
  /\bdownload\s+the\s+sky\s+sports\s+app[^.\n]*/gi,
  /\bsign\s+up\s+(?:to|for)\s+(?:our|the)\s+[\w\s]+newsletter[^.\n]*/gi,
  /\bfollow\s+(?:live|all\s+the\s+action)\s+[^.\n]*/gi,
  /\bwięcej\s+informacji\s+na\s+[\w.-]+/gi,
];

/**
 * Strips messy footer/navigation/liveblog boilerplate from RSS descriptions
 * (e.g. "Today's fixtures | Tables | Top scorers | Email...") before display or translation.
 */
export function stripFeedFooterJunk(raw: string): string {
  if (!raw || typeof raw !== 'string') return '';
  let text = raw;
  for (const pattern of FEED_JUNK_LINE_PATTERNS) {
    text = text.replace(pattern, ' ');
  }
  return text
    .replace(/\s*\|\s*(?=\s*$)/g, '')
    .replace(/^\s*\|\s*/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/* -------------------------------------------------------------------------- */
/*  2. HARD REJECT: Matchday / Liveblog / Fixture Junk Blacklist              */
/* -------------------------------------------------------------------------- */

const MATCH_JUNK_PATTERNS: RegExp[] = [
  /\bbuild[\s-]?up\b/i,
  /\bfixtures\b/i,
  /\btables\b/i,
  /\btop\s+scorers\b/i,
  /\blive\s*blog\b/i,
  /\bclockwatch\b/i,
  /\bas\s+it\s+happened\b/i,
  /\bmatchday\b/i,
  /\bpreview\b/i,
  /\brecap\b/i,
  /\bhighlights\b/i,
  /\bline[\s-]?ups?\b/i,
  /\bstarting\s+(?:xi|line[\s-]?up)\b/i,
  /\bplayer\s+ratings\b/i,
  /\bpredictions?\b/i,
  /\bmatch\s+report\b/i,
  /\bminute-by-minute\b/i,
  /(?:^|[^\p{L}\p{N}])zapowied[źz](?:i|zi)?(?=$|[^\p{L}\p{N}])/iu,
  /(?:^|[^\p{L}\p{N}])sk[łl]ad(?:y|ów|ow)?(?=$|[^\p{L}\p{N}])/iu,
  /(?:^|[^\p{L}\p{N}])relacj[aąeęi](?=$|[^\p{L}\p{N}])/iu,
  /(?:^|[^\p{L}\p{N}])wynik(?:i|ów|ow)(?=$|[^\p{L}\p{N}])/iu,
  /(?:^|[^\p{L}\p{N}])tabel[aąeęi](?=$|[^\p{L}\p{N}])/iu,
  // Guardian / liveblog email prompts ("Email scott.murray@...", "Email us...")
  /\bemail\s+/i,
];

/**
 * Matches fixture vs patterns like "Liverpool v Spurs", "Arsenal vs Chelsea", "Real vs. Barca".
 */
const MATCH_FIXTURE_VS_PATTERN = /\s+(?:vs\.?|v\.?)\s+/i;

/**
 * Returns true if the title or description contains ANY matchday/liveblog/fixture junk
 * that must be hard-rejected from the Transfers feed & Hottest Transfer widget.
 */
export function containsMatchJunk(title: string, description = ''): boolean {
  const safeTitle = (title || '').trim();
  const safeDesc = (description || '').slice(0, 480).trim();
  const combined = `${safeTitle} ${safeDesc}`;

  if (!combined.trim()) return false;

  if (MATCH_FIXTURE_VS_PATTERN.test(safeTitle) || MATCH_FIXTURE_VS_PATTERN.test(safeDesc)) {
    return true;
  }

  return MATCH_JUNK_PATTERNS.some((re) => re.test(combined));
}

/* -------------------------------------------------------------------------- */
/*  3. HARD REQUIRE: Ruthless Title-Only Transfer Gate + Interview Blocker    */
/* -------------------------------------------------------------------------- */

/**
 * HARD Polish transfer keywords (TITLE ONLY, Unicode word boundaries):
 * transfer, wypożycz, kontrakt, oferta, negocjacj, odejdzie, nowy klub,
 * klauzul, testy medyczne, przedłużył kontrakt/umowę, chce pozyskać, nowym piłkarzem
 */
const POLISH_HARD_TRANSFER_TITLE_KEYWORDS: RegExp[] = [
  /(?:^|[^\p{L}\p{N}])transfer(?:s|y|u|em|ze|owy|owe|owego|owych|ów|ow)?(?=$|[^\p{L}\p{N}])/iu,
  /(?:^|[^\p{L}\p{N}])wypo[żz]ycz[\p{L}]*/iu,
  /(?:^|[^\p{L}\p{N}])kontrakt[\p{L}]*/iu,
  /(?:^|[^\p{L}\p{N}])ofert(?:a|y|ę|e|ą|o|om|ach|ami|owe|owy|owego)?(?=$|[^\p{L}\p{N}])/iu,
  /(?:^|[^\p{L}\p{N}])negocjacj[\p{L}]*/iu,
  /(?:^|[^\p{L}\p{N}])rozmow(?:y|ach|ami|om)?|rozm[óo]w(?=$|[^\p{L}\p{N}])/iu,
  /(?:^|[^\p{L}\p{N}])wyceni[\p{L}]*/iu,
  /(?:^|[^\p{L}\p{N}])odejdzie(?=$|[^\p{L}\p{N}])/iu,
  /(?:^|[^\p{L}\p{N}])now(?:y|ego|ym)\s+klub[\p{L}]*/iu,
  /(?:^|[^\p{L}\p{N}])klauzul[\p{L}]*/iu,
  /test(?:y|ów|ow|ach)\s+medyczn[\p{L}]*/iu,
  /przed[łl]u[żz][\p{L}]*\s+(?:kontrakt|umow[\p{L}]*)/iu,
  /chce\s+pozyska[ćc]/iu,
  /nowym\s+(?:pi[łl]karzem|zawodnikiem|nabytkiem)/iu,
];

/**
 * HARD English transfer keywords (TITLE ONLY, strict whole-word boundaries `\b`):
 * Ensures "sign" NEVER matches "design"/"resign", "deal" NEVER matches "ideal",
 * "loan" NEVER matches "alone", and "bid" NEVER matches "forbid".
 */
const ENGLISH_HARD_TRANSFER_TITLE_KEYWORDS: RegExp[] = [
  /\btransfer(?:s|red|ring)?\b/i,
  /\bhere\s+we\s+go\b/i,
  /\bsign(?:s|ed|ing|ings)?\b/i,
  /\bbid(?:s|ding)?\b/i,
  /\bloan(?:s|ed|ing)?\b/i,
  /\bcontract(?:s|ed)?\b/i,
  /\bmove\s+to\b/i,
  /\bjoin(?:s|ed|ing)?\b/i,
  /\brelease\s+clause\b/i,
  /\bfree\s+agent(?:s)?\b/i,
  /\bdone\s+deal\b/i,
  /\bswap\s+deal\b/i,
];

/**
 * Detects interview / quote / fluff headlines such as:
 *   `Xaver Schlager: "Trenujemy nasze ciało..."`
 *   `John Stones: 'We have to fight...'`
 *   `"Nie boimy się nikogo" — wywiad z piłkarzem`
 */
const INTERVIEW_COLON_QUOTE_PATTERN =
  /^[^:]{2,64}:\s*["„“'‘«]/u;

const INTERVIEW_QUOTED_SPEECH_PATTERN =
  /(?:["„“«][^"”»]{10,}["”»]|(?:^|[\s:–—-])['‘][^'’]{12,}['’])/u;

const INTERVIEW_FLUFF_LABEL_PATTERN =
  /(?:^|[^\p{L}\p{N}])(?:wywiad|interview|podcast|felieton|szczerze\s+o|opowiada\s+o|wspomina\s+o|zdradza\s+kulisy)(?=$|[^\p{L}\p{N}])/iu;

/**
 * Commentary / retrospective / club-executive opinion triggers (TITLE ONLY).
 * Rejected strictly UNLESS the title also names an active transfer happening now
 * (e.g. "Rutkowski ubolewa nad transferem Lecha..." -> REJECTED even from Transfery.info!).
 */
const COMMENTARY_RETROSPECTIVE_PATTERNS: RegExp[] = [
  /(?:^|[^\p{L}\p{N}])ubolewa[\p{L}]*(?=$|[^\p{L}\p{N}])/iu,
  /(?:^|[^\p{L}\p{N}])[żz]a[łl]uj[\p{L}]*(?=$|[^\p{L}\p{N}])/iu,
  /(?:^|[^\p{L}\p{N}])wspomina[\p{L}]*(?=$|[^\p{L}\p{N}])/iu,
  /(?:^|[^\p{L}\p{N}])komentuj[\p{L}]*(?=$|[^\p{L}\p{N}])/iu,
  /(?:^|[^\p{L}\p{N}])t[łl]umacz[\p{L}]*(?=$|[^\p{L}\p{N}])/iu,
  /(?:^|[^\p{L}\p{N}])przyzna[łl][\p{L}]*(?=$|[^\p{L}\p{N}])/iu,
  /(?:^|[^\p{L}\p{N}])ostrzega[\p{L}]*(?=$|[^\p{L}\p{N}])/iu,
  /(?:^|[^\p{L}\p{N}])w[łl]a[śs]ciciel[\p{L}]*(?=$|[^\p{L}\p{N}])/iu,
  /(?:^|[^\p{L}\p{N}])prezes[\p{L}]*(?=$|[^\p{L}\p{N}])/iu,
  /niekt[óo]re\s+decyzj[\p{L}]*/iu,
  /(?:^|[^\p{L}\p{N}])podsumowa[łl][\p{L}]*(?=$|[^\p{L}\p{N}])/iu,
  /(?:^|[^\p{L}\p{N}])oceni[łl][\p{L}]*(?=$|[^\p{L}\p{N}])/iu,
  /(?:^|[^\p{L}\p{N}])wywiad[\p{L}]*(?=$|[^\p{L}\p{N}])/iu,
];

/**
 * Active transfer signals happening right now — overrides commentary rejection ONLY
 * when an executive or player is explicitly discussing an active live move.
 */
const ACTIVE_TRANSFER_NOW_PATTERNS: RegExp[] = [
  /(?:^|[^\p{L}\p{N}])odejdzie(?=$|[^\p{L}\p{N}])/iu,
  /(?:^|[^\p{L}\p{N}])wyceni[\p{L}]*(?=$|[^\p{L}\p{N}])/iu,
  /(?:^|[^\p{L}\p{N}])blisko(?=$|[^\p{L}\p{N}])/iu,
  /(?:^|[^\p{L}\p{N}])ofert(?:a|y|ę|e|ą|o|om|ach|ami)?(?=$|[^\p{L}\p{N}])/iu,
  /(?<!kulisy\s)(?:^|[^\p{L}\p{N}])rozmow(?:y|ach|ami|om)?(?!\s+sprzed)(?=$|[^\p{L}\p{N}])/iu,
  /(?:^|[^\p{L}\p{N}])rozm[óo]w(?!\s+sprzed)(?=$|[^\p{L}\p{N}])/iu,
  /(?:^|[^\p{L}\p{N}])negocjacj[\p{L}]*(?=$|[^\p{L}\p{N}])/iu,
  /(?:^|[^\p{L}\p{N}])wypo[żz]ycz[\p{L}]*(?=$|[^\p{L}\p{N}])/iu,
  /test(?:y|ów|ow|ach)\s+medyczn[\p{L}]*/iu,
  /chce\s+pozyska[ćc]/iu,
  /(?:^|[^\p{L}\p{N}])now(?:y|ego|ym)\s+klub[\p{L}]*/iu,
  /\bhere\s+we\s+go\b/i,
  /\bsign(?:s|ed|ing)?\b/i,
  /\bbid(?:s|ding)?\b/i,
  /\bloan(?:s|ed|ing)?\b/i,
  /\bjoin(?:s|ed|ing)?\b/i,
];

/**
 * HARD REJECT: Listicle, video, opinion, and clickbait transfer junk (TITLE ONLY).
 * Rejected unconditionally BEFORE any dedicated-source shortcut (even Transfery.info!).
 */
const JUNK_TRANSFER_TITLE_PATTERNS: RegExp[] = [
  /(?:^|[^\p{L}\p{N}])top\s*\d+(?=$|[^\p{L}\p{N}])/iu,
  /(?:^|[^\p{L}\p{N}])najgorsz[\p{L}]*(?=$|[^\p{L}\p{N}])/iu,
  /(?:^|[^\p{L}\p{N}])najlepsz[\p{L}]*(?=$|[^\p{L}\p{N}])/iu,
  /(?:^|[^\p{L}\p{N}])ranking[\p{L}]*(?=$|[^\p{L}\p{N}])/iu,
  /(?:^|[^\p{L}\p{N}])podsumowani[\p{L}]*(?=$|[^\p{L}\p{N}])/iu,
  /\[\s*(?:wideo|video)\s*\]/iu,
  /(?:^|[^\p{L}\p{N}])(?:wideo|video)(?=$|[^\p{L}\p{N}])/iu,
  /(?:^|[^\p{L}\p{N}])katastrof[\p{L}]*(?=$|[^\p{L}\p{N}])/iu,
  /(?:^|[^\p{L}\p{N}])niewypa[łl][\p{L}]*(?=$|[^\p{L}\p{N}])/iu,
  /(?:^|[^\p{L}\p{N}])wpadk[\p{L}]*(?=$|[^\p{L}\p{N}])/iu,
  /(?:^|[^\p{L}\p{N}])oceniamy(?=$|[^\p{L}\p{N}])/iu,
  /hit\s+czy\s+kit/iu,
  /(?:^|[^\p{L}\p{N}])mentalno[śs][\p{L}]*/iu,
  /(?:^|[^\p{L}\p{N}])potrzebuj[ąa](?=$|[^\p{L}\p{N}])/iu,
  /styczniow[\p{L}]*\s+nabytk[\p{L}]*/iu,
  /letni[\p{L}]*\s+nabytk[\p{L}]*/iu,
  /\bjanuary\s+signings?\s+need\b/i,
  /(?:^|[^\p{L}\p{N}])felieton[\p{L}]*(?=$|[^\p{L}\p{N}])/iu,
  /(?:^|[^\p{L}\p{N}])quiz[\p{L}]*(?=$|[^\p{L}\p{N}])/iu,
];

export function isTransferJunkListicleOrClickbait(title: string): boolean {
  const clean = (title || '').trim();
  if (!clean) return false;
  return JUNK_TRANSFER_TITLE_PATTERNS.some((re) => re.test(clean));
}

export function isCommentaryOrRetrospectiveFluff(title: string): boolean {
  const clean = (title || '').trim();
  if (!clean) return false;
  return COMMENTARY_RETROSPECTIVE_PATTERNS.some((re) => re.test(clean));
}

export function hasActiveTransferNowSignal(title: string): boolean {
  const clean = (title || '').trim();
  if (!clean) return false;
  return ACTIVE_TRANSFER_NOW_PATTERNS.some((re) => re.test(clean));
}

/**
 * Extra international/Polish clubs that may appear in transfer headlines beyond
 * the core 60-club catalog, checked with strict whole-word Unicode boundaries.
 */
const EXTRA_CONCRETE_TRANSFER_CLUBS =
  /(?<![\p{L}\p{N}])(?:brentford|bournemouth|wolves|wolverhampton|leicester|southampton|ipswich|leeds|sunderland|burnley|watford|middlesbrough|norwich|coventry|sheffield|como|parma|udinese|empoli|verona|cagliari|lecce|venezia|genoa|monza|sassuolo|palermo|sampdoria|espanyol|celta|getafe|osasuna|mallorca|rayo\s+vallecano|las\s+palmas|alaves|alavés|valladolid|leganes|leganés|hoffenheim|mainz|augsburg|heidenheim|bochum|union\s+berlin|st\.?\s*pauli|holstein\s+kiel|hamburger\s+sv|hsv|schalke|hertha|köln|koln|lens|rennes|nice|strasbourg|reims|toulouse|nantes|brest|auxerre|angers|saint-?etienne|club\s+brugge|anderlecht|genk|gent|az\s+alkmaar|twente|braga|galatasaray|fenerbahce|fenerbahçe|besiktas|beşiktaş|trabzonspor|olympiacos|panathinaikos|paok|aek|rangers|dinamo\s+zagreb|hajduk\s+split|slavia\s+praga|slavia\s+prague|sparta\s+praga|sparta\s+prague|shakhtar|szachtar|dynamo\s+kijów|salzburg|sturm\s+graz|rapid\s+wiedeń|fc\s+kopenhaga|copenhagen|midtjylland|malmö|bodo\/glimt|bodø\/glimt|al[- ]hilal|al[- ]nassr|al[- ]ittihad|al[- ]ahli|inter\s+miami|flamengo|palmeiras|botafogo|santos|corinthians|river\s+plate|boca\s+juniors|wis[łl]a\s+krak[óo]w|wis[łl]a\s+p[łl]ock|arka\s+gdynia|ruchu?\s+chorz[óo]w|mied[źz]\s+legnica|[łl]ks\s+[łl][óo]d[źz]|bruk-?bet|termalica|polonia\s+warszawa|wieczysta\s+krak[óo]w|kups)(?![\p{L}\p{N}])/iu;

/**
 * BLOCK VAGUE CLICKBAIT:
 * Returns true ONLY if at least one title explicitly names:
 * - at least one real football club (strict whole-word match in TITLE), OR
 * - a real footballer's full name (`First Last`) in the TITLE.
 *
 * Example rejected: "Klub rozwiązał kontrakt z Polakiem. Sam bardzo chciał zostać"
 * (names neither the club nor the player!).
 */
export function hasConcreteClubOrPlayerInTitle(
  titles: string[],
  knownClubs?: TransferClubTag[]
): boolean {
  for (const raw of titles) {
    const title = (raw || '').trim();
    if (!title) continue;

    // 1. Real club explicitly named in TITLE
    if (
      findClubMatchesOrdered(title).length > 0 ||
      EXTRA_CONCRETE_TRANSFER_CLUBS.test(title)
    ) {
      return true;
    }

    // 2. Real player full name (`First Last`) explicitly named in TITLE
    const player = extractPlayerNameFromTransfer({
      headline: { pl: title, en: title },
      playerName: title,
      mentionedClubs: knownClubs,
    });
    if (player) {
      return true;
    }
  }

  return false;
}

export function isInterviewHeadline(title: string): boolean {
  const clean = (title || '').trim();
  if (!clean) return false;
  if (INTERVIEW_COLON_QUOTE_PATTERN.test(clean)) return true;
  if (INTERVIEW_QUOTED_SPEECH_PATTERN.test(clean)) return true;
  if (INTERVIEW_FLUFF_LABEL_PATTERN.test(clean)) return true;
  return false;
}

export function isDedicatedTransferSource(
  sourceName = '',
  sourceUrl = ''
): boolean {
  const name = sourceName.toLowerCase();
  const url = sourceUrl.toLowerCase();
  return name.includes('transfery.info') || url.includes('transfery.info');
}

/**
 * Checks STRICTLY on the article TITLE (never body/description/URL) whether it
 * contains an explicit hard transfer keyword with whole-word boundaries.
 */
export function hasHardTransferTitleKeyword(title: string): boolean {
  const cleanTitle = (title || '').trim();
  if (!cleanTitle) return false;

  return (
    POLISH_HARD_TRANSFER_TITLE_KEYWORDS.some((re) => re.test(cleanTitle)) ||
    ENGLISH_HARD_TRANSFER_TITLE_KEYWORDS.some((re) => re.test(cleanTitle))
  );
}

/**
 * Backwards-compatible alias that strictly inspects ONLY `title` (ignoring description).
 */
export function hasGenuineTransferKeyword(
  title: string,
  _description = ''
): boolean {
  return hasHardTransferTitleKeyword(title);
}

export interface TransferFilterCandidate {
  title: string;
  titlePl?: string;
  description?: string;
  sourceName?: string;
  sourceUrl?: string;
  categories?: string[];
}

/**
 * RUTHLESS TITLE-ONLY TRANSFER GATE (ZERO JUNK / ZERO CLICKBAIT / ZERO WOMEN'S / ZERO INTERVIEWS):
 * 0. HARD REJECT any women's football item immediately.
 * 1. HARD REJECT any matchday/liveblog/fixture junk (including `v` / `vs` patterns).
 * 2. HARD REJECT listicles, videos, opinion, and clickbait triggers (`TOP15`, `najgorszych`,
 *    `[WIDEO]`, `ranking`, `podsumowanie`, `mentalność`, `styczniowe nabytki`, etc.)
 *    EVEN FROM `transfery.info`!
 * 3. HARD REJECT commentary / retrospective / executive opinion pieces UNLESS active transfer now.
 * 4. HARD REJECT interview/quote/fluff headlines UNLESS TITLE has an explicit hard transfer keyword.
 * 5. BLOCK VAGUE CLICKBAIT: TITLE MUST explicitly name at least one real club OR a real player's full name!
 * 6. Only `transfery.info` passes after Steps 0–5; every other outlet MUST also contain an
 *    explicit hard transfer keyword in its TITLE ONLY.
 */
export function isGenuineTransferCandidate(
  input: TransferFilterCandidate
): boolean {
  const titles = [input.title, input.titlePl]
    .map((t) => (t || '').trim())
    .filter(Boolean);
  if (titles.length === 0) return false;

  const rawDesc = (input.description || '').trim();
  const joinedTitles = titles.join(' ');

  // Step 0: Strict men's football only
  if (
    isWomensFootballItem({
      link: input.sourceUrl,
      categories: input.categories,
      title: input.title,
      titlePl: input.titlePl,
      description: rawDesc,
    })
  ) {
    return false;
  }

  // Step 1: Hard Reject matchday/liveblog/fixture junk BEFORE anything else
  if (containsMatchJunk(joinedTitles, rawDesc)) {
    return false;
  }

  // Step 2: Hard Reject listicles, videos, rankings, opinion & clickbait BEFORE source shortcuts
  if (titles.some((t) => isTransferJunkListicleOrClickbait(t))) {
    return false;
  }

  const hasHardTitleKeyword = titles.some((t) => hasHardTransferTitleKeyword(t));
  const hasActiveTransferNow = titles.some((t) => hasActiveTransferNowSignal(t));

  // Step 3: Hard Reject commentary / retrospective / owner opinion fluff
  // UNLESS the title explicitly names an active transfer happening now
  if (
    titles.some((t) => isCommentaryOrRetrospectiveFluff(t)) &&
    !hasActiveTransferNow
  ) {
    return false;
  }

  // Step 4: Hard Reject interview / quote / fluff headlines unless TITLE has hard transfer keyword
  if (titles.some((t) => isInterviewHeadline(t)) && !hasHardTitleKeyword) {
    return false;
  }

  // Step 5: Block vague clickbait — title MUST explicitly name a real club OR a player's full name
  if (!hasConcreteClubOrPlayerInTitle(titles)) {
    return false;
  }

  // Step 6: Dedicated transfer source (`transfery.info`) passes after all strict quality guards
  if (isDedicatedTransferSource(input.sourceName, input.sourceUrl)) {
    return true;
  }

  // Step 7: Every other outlet MUST contain an explicit hard transfer keyword in its TITLE ONLY
  return hasHardTitleKeyword;
}

/**
 * Strict title-only gate for already-constructed `TransferRumor` records
 * (runs both on initial parse, cache read, and post-translation refresh).
 */
export function isGenuineTransferRumor(item: TransferRumor): boolean {
  const titles = [
    item.headline?.en,
    item.headline?.pl,
    item.titlePl,
  ]
    .map((v) => (v || '').trim())
    .filter((v): v is string => Boolean(v));

  if (titles.length === 0) return false;

  const descriptions = [
    item.sourceNote?.en,
    item.sourceNote?.pl,
    item.summaryPl,
  ].filter((v): v is string => Boolean(v && v.trim()));

  const joinedTitles = titles.join(' ');
  const joinedDescriptions = descriptions.join(' ');

  // Step 0: Strict men's football only
  if (
    isWomensFootballItem({
      sourceUrl: item.sourceUrl,
      title: joinedTitles,
      titlePl: item.titlePl,
      description: joinedDescriptions,
      keywords: item.keywords,
    })
  ) {
    return false;
  }

  // Step 1: Hard Reject matchday/liveblog/fixture junk
  if (containsMatchJunk(joinedTitles, joinedDescriptions)) {
    return false;
  }

  // Step 2: Hard Reject listicles, videos, rankings, opinion & clickbait BEFORE source shortcuts
  if (titles.some((t) => isTransferJunkListicleOrClickbait(t))) {
    return false;
  }

  const hasHardTitleKeyword = titles.some((t) => hasHardTransferTitleKeyword(t));
  const hasActiveTransferNow = titles.some((t) => hasActiveTransferNowSignal(t));

  // Step 3: Hard Reject commentary / retrospective / executive opinion pieces
  if (
    titles.some((t) => isCommentaryOrRetrospectiveFluff(t)) &&
    !hasActiveTransferNow
  ) {
    return false;
  }

  // Step 4: Hard Reject interviews & quote fluff unless TITLE explicitly has hard transfer keyword
  if (titles.some((t) => isInterviewHeadline(t)) && !hasHardTitleKeyword) {
    return false;
  }

  // Step 5: Block vague clickbait — title MUST explicitly name a real club OR a player's full name
  if (!hasConcreteClubOrPlayerInTitle(titles, getRealMentionedClubs(item))) {
    return false;
  }

  // Step 6: Dedicated transfer source (`transfery.info`)
  if (isDedicatedTransferSource(item.sourceName, item.sourceUrl)) {
    return true;
  }

  // Step 7: Strict TITLE-ONLY hard transfer keyword requirement
  return hasHardTitleKeyword;
}

export function filterGenuineTransfers(
  transfers: TransferRumor[]
): TransferRumor[] {
  return transfers.filter(isGenuineTransferRumor);
}

/* -------------------------------------------------------------------------- */
/*  4. Trusted Sources First Priority & Spotlight Selection                   */
/* -------------------------------------------------------------------------- */

const TIER1_INSIDER_PATTERNS: RegExp[] = [
  /fabrizio\s+romano|\bromano\b/i,
  /david\s+ornstein|\bornstein\b/i,
  /florian\s+plettenberg|\bplettenberg\b/i,
  /gianluca\s+di\s+marzio|di\s+marzio/i,
  /matteo\s+moretto|\bmoretto\b/i,
  /tomasz\s+w[łl]odarczyk|\bw[łl]odarczyk\b/i,
];

const TRUSTED_OUTLET_BONUS: Array<{ re: RegExp; bonus: number }> = [
  { re: /the\s+athletic/i, bonus: 30 },
  { re: /bbc\s+sport|\bbbc\b/i, bonus: 28 },
  { re: /sky\s+sports/i, bonus: 27 },
  { re: /transfery\.info/i, bonus: 26 },
  { re: /meczyki/i, bonus: 25 },
  { re: /kicker/i, bonus: 24 },
  { re: /the\s+guardian/i, bonus: 18 },
];

export function computeTransferTrustPriority(
  item: TransferRumor,
  options: { preferPhoto?: boolean; nowMs?: number } = {}
): number {
  const preferPhoto = options.preferPhoto ?? false;
  const nowMs = options.nowMs ?? Date.now();

  const haystack = `${item.headline?.en ?? ''} ${item.headline?.pl ?? ''} ${
    item.titlePl ?? ''
  } ${item.sourceNote?.en ?? ''} ${item.sourceName ?? ''} ${(
    item.matchedJournalists ?? []
  ).join(' ')}`;

  let score = item.reliability * 10; // 40–100 base

  // Tier-1 Insiders boost (Romano, Ornstein, Plettenberg, Di Marzio, Włodarczyk)
  if (
    (item.matchedJournalists && item.matchedJournalists.length > 0) ||
    TIER1_INSIDER_PATTERNS.some((re) => re.test(haystack))
  ) {
    score += 36;
  }

  // Trusted Outlet boost (Transfery.info, Sky Sports, BBC Sport, The Athletic, Meczyki)
  let outletBonus = 0;
  for (const rule of TRUSTED_OUTLET_BONUS) {
    if (rule.re.test(item.sourceName || '') || rule.re.test(haystack)) {
      outletBonus = Math.max(outletBonus, rule.bonus);
    }
  }
  score += outletBonus;

  // Confirmed / Here We Go boost
  if (item.status === 'confirmed' || item.reliability >= 9) {
    score += 18;
  }

  // Real RSS photo preference (especially important for the Hottest Transfer hero card)
  if (preferPhoto && item.imageUrl && /^https?:\/\//i.test(item.imageUrl)) {
    score += 22;
  }

  // Named club involvement bonus
  const realClubs = getRealMentionedClubs(item);
  if (realClubs.length >= 2) score += 8;
  else if (realClubs.length === 1) score += 4;

  // Recency boost (up to +18 pts for fresh items within 24h)
  const ts = item.updatedAt ? Date.parse(item.updatedAt) : NaN;
  if (Number.isFinite(ts)) {
    const ageHours = Math.max(0, (nowMs - ts) / 3_600_000);
    if (ageHours <= 3) score += 18;
    else if (ageHours <= 12) score += 12;
    else if (ageHours <= 24) score += 7;
    else if (ageHours <= 72) score += 3;
  }

  return score;
}

export function sortTransfersByTrustPriority(
  transfers: TransferRumor[],
  nowMs = Date.now()
): TransferRumor[] {
  return filterGenuineTransfers(transfers)
    .slice()
    .sort((a, b) => {
      const diff =
        computeTransferTrustPriority(b, { nowMs }) -
        computeTransferTrustPriority(a, { nowMs });
      if (diff !== 0) return diff;
      const tsA = a.updatedAt ? Date.parse(a.updatedAt) : 0;
      const tsB = b.updatedAt ? Date.parse(b.updatedAt) : 0;
      return tsB - tsA;
    });
}

/**
 * Selects the single hottest genuine transfer from trusted sources for the
 * "NAJGORĘTSZY TRANSFER" Hero card, preferring items with real RSS photos.
 */
export function selectSpotlightTransfer(
  transfers: TransferRumor[],
  nowMs = Date.now()
): TransferRumor | null {
  const genuine = filterGenuineTransfers(transfers);
  if (genuine.length === 0) return null;

  let best: TransferRumor = genuine[0];
  let bestScore = computeTransferTrustPriority(best, {
    preferPhoto: true,
    nowMs,
  });

  for (let i = 1; i < genuine.length; i += 1) {
    const candidate = genuine[i];
    const score = computeTransferTrustPriority(candidate, {
      preferPhoto: true,
      nowMs,
    });
    if (score > bestScore) {
      best = candidate;
      bestScore = score;
    }
  }

  return best;
}

/* -------------------------------------------------------------------------- */
/*  5. Smart Club Arrow (NO Fake "Club A -> Club B")                          */
/* -------------------------------------------------------------------------- */

const CONTRACT_RENEWAL_PATTERN =
  /przed[łl]u[żz]y|now[yaąe]\s+(?:kontrakt|umow)|new\s+(?:contract|deal)|contract\s+extension|extends?\s+(?:contract|deal|stay)|zostaje\s+w/iu;

const EXPLICIT_MOVE_PATTERN =
  /\b(?:move\s+to|moves\s+to|moving\s+to|join(?:s|ed|ing)?|sign(?:s|ed|ing)?\s+[\w\s'-]{0,30}\s+from|loan\s+to|loaned\s+to|swap|bid\s+for|offer\s+(?:for|from)|transfer\s+(?:to|from)|switch\s+to|leaving\s+[\w\s'-]{0,24}\s+for)\b|(?:przejdzie\s+do|trafi\s+do|odejdzie\s+(?:z|do)|wypo[żz]ycz[\p{L}]*\s+(?:do|z)|zamieni[\p{L}]*\s+[\p{L}\s'-]{2,24}\s+na|transfer\s+(?:do|z)|ofert[aąey]\s+(?:z|dla)|chce\s+pozyska[ćc])/iu;

const INTEREST_SIGNAL_PATTERN =
  /\b(?:interest(?:ed)?\s+in|target(?:s|ed|ing)?|eye(?:s|ing)?|monitor(?:s|ing)?|linked\s+with|want(?:s)?|bid\s+for|offer\s+for|chase|pursuing|rumou?r|gossip|talks)\b|(?:zainteresowan|na\s+celowniku|chce\s+pozyska|obserwuje|negocjacj|rozmow|blisko|oferta|plotk)/iu;

function isPlaceholderClub(id?: string, name?: string, sourceName?: string): boolean {
  const normId = (id || '').trim().toLowerCase();
  if (!normId || PLACEHOLDER_CLUB_IDS.has(normId)) return true;
  const normName = (name || '').trim().toLowerCase();
  if (
    !normName ||
    normName === 'rynek transferowy' ||
    normName === 'transfer market' ||
    (sourceName && normName === sourceName.trim().toLowerCase())
  ) {
    return true;
  }
  return false;
}

/**
 * Returns only REAL football clubs extracted for a transfer (zero fake placeholders).
 */
export function getRealMentionedClubs(item: TransferRumor): TransferClubTag[] {
  const result: TransferClubTag[] = [];
  const seen = new Set<string>();

  if (Array.isArray(item.mentionedClubs)) {
    for (const c of item.mentionedClubs) {
      if (!c || isPlaceholderClub(c.id, c.name, item.sourceName)) continue;
      if (!seen.has(c.id)) {
        seen.add(c.id);
        result.push(c);
      }
    }
  }

  return result;
}

export type TransferClubRelation =
  | {
      kind: 'move';
      fromClub: TransferClubTag;
      toClub: TransferClubTag;
    }
  | {
      kind: 'departure';
      fromClub: TransferClubTag;
      targetLabel: LocalizedText;
    }
  | {
      kind: 'single';
      club: TransferClubTag;
      label: LocalizedText;
    }
  | {
      kind: 'none';
    };

export type TransferCompactStatus = 'official' | 'talks' | 'rumor';

const ACTIVE_TALKS_STATUS_PATTERN =
  /(?:^|[^\p{L}\p{N}])(?:rozmow[\p{L}]*|rozm[óo]w|negocjacj[\p{L}]*|ofert(?:a|y|ę|e|ą)?|blisko|wyceni[\p{L}]*|test(?:y|ów|ow|ach)\s+medyczn[\p{L}]*)|(?:\b(?:talks|bid|bids|bidding|offer|offers|negotiat(?:ing|ions)|advanc(?:ing|ed)|agree(?:s|d)?|close\s+to|medical)\b)/iu;

/**
 * Compact 3-state status pill for Transfery cards & detail sheet:
 * OFICJALNIE (official) | ROZMOWY (talks) | PLOTKA (rumor)
 */
export function getTransferCompactStatus(
  item: TransferRumor
): TransferCompactStatus {
  if (item.status === 'confirmed' || item.reliability >= 9) {
    return 'official';
  }
  const titleHaystack = `${item.headline?.en ?? ''} ${item.headline?.pl ?? ''} ${
    item.titlePl ?? ''
  }`;
  if (
    item.reliability >= 7 ||
    ACTIVE_TALKS_STATUS_PATTERN.test(titleHaystack)
  ) {
    return 'talks';
  }
  return 'rumor';
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const GENERIC_CLUB_WORDS = new Set([
  'real',
  'fc',
  'ac',
  'as',
  'ss',
  'sc',
  'rc',
  'rb',
  'club',
  'sporting',
  'athletic',
  'atletico',
  'inter',
  'united',
  'city',
  'stade',
  'olympique',
  'borussia',
  'bayer',
  'eintracht',
  'crystal',
  'west',
  'aston',
  'newcastle',
  'dinamo',
  'dynamo',
  'slavia',
  'sparta',
]);

/**
 * Builds inflected-friendly match tokens for a club name (handles Polish declensions
 * such as "Zagłębie Lubin" -> "Zagłębie", "Zagłębia", "Zagłębiu").
 */
function getClubMatchTokens(clubName: string): string[] {
  const shortCore = clubName
    .replace(/^(?:FC|AC|AS|SS|SC|RC|VfB|VfL|RB|TSG|OGC|LOSC|RCD|CD|SL|US|AFC|KS|RKS|MKS|GKS|KKS|WKS)\s+/i, '')
    .trim();
  const tokens = new Set<string>();
  if (clubName.length >= 3) tokens.add(clubName);
  if (shortCore.length >= 3) tokens.add(shortCore);

  const firstWord = shortCore.split(/\s+/)[0] || '';
  if (firstWord.length >= 4 && !GENERIC_CLUB_WORDS.has(firstWord.toLowerCase())) {
    tokens.add(firstWord);
    // Polish inflected stem (e.g. Zagłębie -> Zagłębi[\p{L}]*, Legia -> Legi[\p{L}]*, Jagiellonia -> Jagielloni[\p{L}]*)
    if (firstWord.length >= 5) {
      const stem = firstWord.replace(/[aeiuyoóąę]$/iu, '');
      if (stem.length >= 4) {
        tokens.add(`${stem}__STEM__`);
      }
    }
  }
  return Array.from(tokens);
}

function buildClubPatternFragment(clubName: string): string {
  return getClubMatchTokens(clubName)
    .map((tok) =>
      tok.endsWith('__STEM__')
        ? `${escapeRegExp(tok.slice(0, -8))}[\\p{L}]{0,4}`
        : escapeRegExp(tok)
    )
    .join('|');
}

function clubAppearsAfterPreposition(
  text: string,
  clubName: string,
  prepositions: string[]
): boolean {
  const clubFragment = buildClubPatternFragment(clubName);
  if (!clubFragment) return false;
  const prepGroup = prepositions.map(escapeRegExp).join('|');
  const re = new RegExp(
    `(?:^|[^\\p{L}])(?:${prepGroup})\\s+(?:the\\s+)?(?:${clubFragment})(?=$|[^\\p{L}])`,
    'iu'
  );
  return re.test(text);
}

/**
 * Detects whether a single detected club is the player's CURRENT / SELLING club
 * (e.g. "Zagłębie wyceniło Marcela Regułę", "odejdzie z Zagłębia", "gwiazda Lecha blisko odejścia",
 * "Sporting set €70m price tag", "leaving Ajax") so we NEVER mislabel it as "Zainteresowanie:".
 */
function isSellingOrCurrentClubContext(text: string, clubName: string): boolean {
  const clubFragment = buildClubPatternFragment(clubName);
  if (!clubFragment) return false;

  // 1. Club actively valuing / demanding fee / selling / letting go
  const clubAsSeller = new RegExp(
    `(?:^|[^\\p{L}])(?:${clubFragment})\\s+(?:wyceni[\\p{L}]*|oczekuj[\\p{L}]*|[żz][ąa]da[\\p{L}]*|chce\\s+za|sprzeda[\\p{L}]*|odda[\\p{L}]*|nie\\s+pu[śs]ci|zgodzi[\\p{L}]*\\s+si[ęe]\\s+sprzeda[ćc]|straci[\\p{L}]*|values?|demand(?:s|ing)?|want(?:s)?\\s+[€£$]|set(?:s)?\\s+(?:a\\s+)?(?:price|asking|valuation)|open\\s+to\\s+selling|ready\\s+to\\s+sell|could\\s+sell)`,
    'iu'
  );
  if (clubAsSeller.test(text)) return true;

  // 2. Player departing / leaving from this club ("odejdzie z Zagłębia", "opuści Lecha", "leaving Ajax")
  const playerLeavingClub = new RegExp(
    `(?:odejdzie\\s+(?:z|ze)|odchodzi\\s+(?:z|ze)|odej[śs][ćc]\\s+(?:z|ze)|opu[śs]ci[\\p{L}]*|opuszcza[\\p{L}]*|po[żz]egna[\\p{L}]*|wypo[żz]ycz[\\p{L}]*\\s+(?:z|ze)|transfer\\s+(?:z|ze)|leaving|leave(?:s)?|depart(?:s|ing)?|exit(?:s|ing)?|wants?\\s+out\\s+of)\\s+(?:the\\s+)?(?:${clubFragment})(?=$|[^\\p{L}])`,
    'iu'
  );
  if (playerLeavingClub.test(text)) return true;

  // 3. Player described as belonging to this club ("gwiazda Zagłębia", "napastnik Lecha", "Sporting striker")
  const playerOfClubPl = new RegExp(
    `(?:gwiazd[aąey]|talent(?:em|u)?|pi[łl]karz(?:a|em)?|zawodnik(?:a|iem)?|napastnik(?:a|iem)?|pomocnik(?:a|iem)?|obro[ńn]c[aąey]|bramkarz(?:a|em)?|skrzyd[łl]ow(?:y|ego)|wychowan(?:ek|ka)|kapitan(?:a)?)\\s+(?:${clubFragment})(?=$|[^\\p{L}])`,
    'iu'
  );
  if (playerOfClubPl.test(text)) return true;

  const playerOfClubEn = new RegExp(
    `(?:^|[^\\p{L}])(?:${clubFragment})['’]?s?\\s+(?:star|striker|forward|midfielder|defender|goalkeeper|winger|talent|wonderkid|captain|ace|player)\\b`,
    'iu'
  );
  if (playerOfClubEn.test(text)) return true;

  return false;
}

const EXIT_OR_VALUATION_SIGNAL_PATTERN =
  /(?:wyceni[\p{L}]*|odejdzie|odchodzi|odej[śs]ci[\p{L}]*|opu[śs]ci|opuszcza|sprzeda[\p{L}]*|po[żz]egna|klauzul[\p{L}]*|ofert(?:a|y|ę|e)|rozmow[\p{L}]*|negocjacj[\p{L}]*|plotk[\p{L}]*|wypo[żz]ycz[\p{L}]*)|(?:\b(?:exit|leaving|leave|depart|price\s+tag|asking\s+price|valuation|release\s+clause|for\s+sale|sell|selling|available|loan\s+exit)\b)/iu;

const SINGLE_BUYER_INTEREST_PATTERN =
  /\b(?:interest(?:ed)?\s+in|target(?:s|ed|ing)?|eye(?:s|ing)?|monitor(?:s|ing)?|want(?:s)?\s+to\s+sign|bid\s+for|offer\s+for|chase|pursuing|keen\s+on|weigh(?:s|ing)?\s+up|plot(?:s|ting)?\s+move)\b|(?:zainteresowan[\p{L}]*|na\s+celowniku|chce\s+pozyska[ćc]|obserwuj[\p{L}]*|celuje\s+w|poluje\s+na|rozwa[żz]a\s+transfer|z[łl]o[żz]y[łl][\p{L}]*\s+ofert)/iu;

/**
 * Decides whether to show:
 * - `move`: `Current Club -> Target Club` (genuine 2-club move)
 * - `departure`: `Current Club -> Plotki o odejściu` (1 current/selling club exiting/valuing a player)
 * - `single`: `Klub: ...` (current club / confirmed / renewal) OR `Zainteresowanie: ...` (ONLY genuine single-club buyer)
 * - `none`: no real clubs detected
 */
export function resolveTransferClubRelation(
  item: TransferRumor
): TransferClubRelation {
  if (!isGenuineTransferRumor(item)) {
    return { kind: 'none' };
  }

  const realClubs = getRealMentionedClubs(item);
  const headlineText = `${item.headline?.en ?? ''} ${item.headline?.pl ?? ''} ${
    item.titlePl ?? ''
  }`.trim();
  const fullText = `${headlineText} ${item.sourceNote?.en ?? ''} ${
    item.sourceNote?.pl ?? ''
  }`.trim();

  if (realClubs.length === 0) {
    return { kind: 'none' };
  }

  const isRenewal = CONTRACT_RENEWAL_PATTERN.test(headlineText);
  const hasExplicitMove = EXPLICIT_MOVE_PATTERN.test(fullText);

  // Only show Club A -> Club B if we have >= 2 real clubs AND a genuine club move (not a renewal)
  if (realClubs.length >= 2 && !isRenewal) {
    const [first, second] = realClubs;

    const firstFrag = buildClubPatternFragment(first.name);
    const secondFrag = buildClubPatternFragment(second.name);
    const firstInHeadline = firstFrag
      ? new RegExp(`(?:^|[^\\p{L}])(?:${firstFrag})(?=$|[^\\p{L}])`, 'iu').test(headlineText)
      : false;
    const secondInHeadline = secondFrag
      ? new RegExp(`(?:^|[^\\p{L}])(?:${secondFrag})(?=$|[^\\p{L}])`, 'iu').test(headlineText)
      : false;

    if (hasExplicitMove || (firstInHeadline && secondInHeadline)) {
      let fromClub = first;
      let toClub = second;

      // Smart direction: if first is destination ("to/do/join Arsenal ... from Real Sociedad")
      // or second is source ("Arsenal bid for Real Sociedad star"), flip so arrow points source -> destination
      const secondIsSource =
        clubAppearsAfterPreposition(fullText, second.name, ['from', 'z', 'ze', 'for']) ||
        isSellingOrCurrentClubContext(fullText, second.name);
      const firstIsSource =
        clubAppearsAfterPreposition(fullText, first.name, ['from', 'z', 'ze']) ||
        isSellingOrCurrentClubContext(fullText, first.name);
      const firstIsDest = clubAppearsAfterPreposition(fullText, first.name, [
        'to',
        'do',
        'join',
        'joins',
        'joined',
      ]);

      if (
        (secondIsSource && !firstIsSource) ||
        (firstIsDest && !clubAppearsAfterPreposition(fullText, second.name, ['to', 'do']))
      ) {
        fromClub = second;
        toClub = first;
      }

      return {
        kind: 'move',
        fromClub,
        toClub,
      };
    }
  }

  // Single club direction check: NEVER label the player's current/selling club as "Zainteresowanie:"!
  const primaryClub = realClubs[0];
  const isCurrentOrSelling =
    isSellingOrCurrentClubContext(headlineText, primaryClub.name) ||
    isSellingOrCurrentClubContext(fullText, primaryClub.name) ||
    clubAppearsAfterPreposition(headlineText, primaryClub.name, ['z', 'ze', 'from']);

  if (isCurrentOrSelling) {
    if (
      !isRenewal &&
      item.status !== 'confirmed' &&
      EXIT_OR_VALUATION_SIGNAL_PATTERN.test(fullText)
    ) {
      return {
        kind: 'departure',
        fromClub: primaryClub,
        targetLabel: { pl: 'Plotki o odejściu', en: 'Exit rumours' },
      };
    }
    return {
      kind: 'single',
      club: primaryClub,
      label: { pl: 'Klub', en: 'Club' },
    };
  }

  const isBuyerInterest =
    !isRenewal &&
    item.status !== 'confirmed' &&
    (SINGLE_BUYER_INTEREST_PATTERN.test(fullText) ||
      INTEREST_SIGNAL_PATTERN.test(headlineText));

  return {
    kind: 'single',
    club: primaryClub,
    label: isBuyerInterest
      ? { pl: 'Zainteresowanie', en: 'Interest' }
      : { pl: 'Klub', en: 'Club' },
  };
}

/* -------------------------------------------------------------------------- */
/*  6. Player Name Detection & Free Wikipedia REST API Photo Lookup           */
/* -------------------------------------------------------------------------- */

const NON_PLAYER_PHRASES = new Set([
  'premier league',
  'champions league',
  'europa league',
  'conference league',
  'la liga',
  'serie a',
  'ligue 1',
  'bundesliga',
  'ekstraklasa',
  'real madrid',
  'real madryt',
  'real sociedad',
  'real betis',
  'real valladolid',
  'fc barcelona',
  'atletico madrid',
  'atletico madryt',
  'athletic bilbao',
  'athletic club',
  'celta vigo',
  'rayo vallecano',
  'las palmas',
  'deportivo alaves',
  'aston villa',
  'crystal palace',
  'west ham',
  'manchester united',
  'manchester city',
  'man united',
  'man city',
  'man utd',
  'newcastle united',
  'nottingham forest',
  'tottenham hotspur',
  'leicester city',
  'ipswich town',
  'leeds united',
  'sheffield united',
  'bayern munich',
  'bayern monachium',
  'borussia dortmund',
  'bayer leverkusen',
  'rb leipzig',
  'eintracht frankfurt',
  'werder bremen',
  'union berlin',
  'holstein kiel',
  'inter milan',
  'inter mediolan',
  'ac milan',
  'as roma',
  'ss lazio',
  'hellas verona',
  'paris saint',
  'saint germain',
  'olympique marseille',
  'olympique lyon',
  'as monaco',
  'stade rennais',
  'lech poznan',
  'lech poznań',
  'legia warszawa',
  'rakow czestochowa',
  'raków częstochowa',
  'jagiellonia bialystok',
  'jagiellonia białystok',
  'pogon szczecin',
  'pogoń szczecin',
  'slask wroclaw',
  'śląsk wrocław',
  'gornik zabrze',
  'górnik zabrze',
  'wisla krakow',
  'wisła kraków',
  'widzew lodz',
  'widzew łódź',
  'zaglebie lubin',
  'zagłębie lubin',
  'piast gliwice',
  'motor lublin',
  'korona kielce',
  'radomiak radom',
  'lechia gdansk',
  'lechia gdańsk',
  'club brugge',
  'dinamo zagreb',
  'slavia prague',
  'sparta prague',
  'shakhtar donetsk',
  'inter miami',
  'sky sports',
  'bbc sport',
  'the athletic',
  'the guardian',
  'the sun',
  'daily mail',
  'daily mirror',
  'mundo deportivo',
  'transfer news',
  'transfer window',
  'transfer rumour',
  'transfer gossip',
  'summer window',
  'january window',
  'here we',
  'done deal',
  'free agent',
  'release clause',
  'new contract',
  'nowy kontrakt',
  'nowy klub',
  'wolny transfer',
  'testy medyczne',
  'fabrizio romano',
  'david ornstein',
  'florian plettenberg',
  'gianluca di',
  'di marzio',
  'matteo moretto',
  'tomasz wlodarczyk',
  'tomasz włodarczyk',
  'ben jacobs',
  'paul joyce',
  'sami mokbel',
  'simon stone',
  'saudi pro',
  'pro league',
  'world cup',
  'fa cup',
  'carabao cup',
  'copa del',
  'old trafford',
  'stamford bridge',
  'camp nou',
  'villa park',
  'selhurst park',
]);

const LEADING_STOP_WORDS = new Set([
  'official',
  'oficjalnie',
  'breaking',
  'exclusive',
  'report',
  'reports',
  'update',
  'confirmed',
  'transfer',
  'transfers',
  'transfery',
  'rumour',
  'rumours',
  'rumor',
  'rumors',
  'gossip',
  'news',
  'watch',
  'live',
  'here',
  'why',
  'how',
  'what',
  'when',
  'who',
  'the',
  'this',
  'that',
  'premier',
  'champions',
  'europa',
  'bundesliga',
  'ekstraklasa',
  'club',
  'clubs',
  'klub',
  'pilne',
  'media',
  'hiszpania',
  'anglia',
  'niemcy',
  'włochy',
  'francja',
  'polska',
  'polak',
  'polaka',
  'polakiem',
  'polski',
  'polscy',
  'anglik',
  'niemiec',
  'hiszpan',
  'wloch',
  'włoch',
  'francuz',
  'wlochy',
  'prezes',
  'wlasciciel',
  'właściciel',
  'trener',
  'dyrektor',
  'sam',
  'byly',
  'były',
  'mlody',
  'młody',
  'styczniowe',
  'letnie',
  'zimowe',
  'nabytki',
  'zaglebie',
  'zagłębie',
  'legia',
  'lech',
  'rakow',
  'raków',
  'widzew',
  'pogon',
  'pogoń',
  'cracovia',
  'jagiellonia',
  'gornik',
  'górnik',
]);

function normalizeNameKey(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extracts a likely footballer name (`First Last`) from a transfer headline for
 * zero-token Wikipedia portrait lookup when the RSS item has no attached photo.
 */
export function extractPlayerNameFromTransfer(
  transfer: Pick<TransferRumor, 'headline' | 'playerName' | 'titlePl' | 'mentionedClubs'>
): string | null {
  const headline = (
    transfer.headline?.en ||
    transfer.headline?.pl ||
    transfer.titlePl ||
    transfer.playerName ||
    ''
  ).trim();
  if (!headline) return null;

  const clubNameSet = new Set<string>(
    (transfer.mentionedClubs ?? []).map((c) => normalizeNameKey(c.name))
  );

  // Strip common journalist/status prefixes like "OFICJALNIE:", "Fabrizio Romano:"
  const cleaned = headline
    .replace(
      /^(?:OFICJALNIE|OFFICIAL|BREAKING|EXCLUSIVE|PILNE|HERE WE GO|FABRIZIO ROMANO|DAVID ORNSTEIN|FLORIAN PLETTENBERG|TOMASZ W[ŁL]ODARCZYK|TRANSFERY|GOSSIP)\s*[:!\-–—]\s*/iu,
      ''
    )
    .replace(/[„”"«»'’`()[\]]/g, ' ');

  // Match capitalized 2-word (or hyphenated) person names including European diacritics
  const nameRegex =
    /\b([A-ZŁŚŻŹĆŃÓÉÈÊÄÖÜÁÍÚÑÇ][\p{Ll}'-]{2,}(?:\s+(?:de|da|van|von|di|el|al|la))?\s+[A-ZŁŚŻŹĆŃÓÉÈÊÄÖÜÁÍÚÑÇ][\p{Ll}'-]{2,}(?:-[A-ZŁŚŻŹĆŃÓÉÈÊÄÖÜÁÍÚÑÇ][\p{Ll}'-]{2,})?)\b/gu;

  let match: RegExpExecArray | null;
  while ((match = nameRegex.exec(cleaned)) !== null) {
    const candidate = match[1].replace(/\s+/g, ' ').trim();
    const norm = normalizeNameKey(candidate);
    if (NON_PLAYER_PHRASES.has(norm) || clubNameSet.has(norm)) {
      continue;
    }

    const parts = candidate.split(' ');
    const firstNorm = normalizeNameKey(parts[0]);
    const lastNorm = normalizeNameKey(parts[parts.length - 1]);
    if (LEADING_STOP_WORDS.has(firstNorm) || LEADING_STOP_WORDS.has(lastNorm)) {
      continue;
    }

    // Avoid matching any club name substring
    let isClub = false;
    for (const clubNorm of clubNameSet) {
      if (clubNorm === norm || clubNorm.includes(norm) || norm.includes(clubNorm)) {
        isClub = true;
        break;
      }
    }
    if (isClub) continue;

    return candidate;
  }

  return null;
}

interface WikiPhotoCacheEntry {
  url: string | null;
  ts: number;
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

const wikiMemoryCache = new Map<string, WikiPhotoCacheEntry>();
const wikiInFlight = new Map<string, Promise<string | null>>();

function getDefaultStorage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

function readWikiCacheMap(storage: StorageLike | null): Record<string, WikiPhotoCacheEntry> {
  if (!storage) return {};
  try {
    const raw = storage.getItem(WIKI_PLAYER_PHOTO_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, WikiPhotoCacheEntry>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeWikiCacheEntry(
  key: string,
  entry: WikiPhotoCacheEntry,
  storage: StorageLike | null
): void {
  wikiMemoryCache.set(key, entry);
  if (!storage) return;
  try {
    const map = readWikiCacheMap(storage);
    map[key] = entry;
    const keys = Object.keys(map);
    if (keys.length > MAX_WIKI_CACHE_ENTRIES) {
      keys
        .sort((a, b) => (map[a]?.ts ?? 0) - (map[b]?.ts ?? 0))
        .slice(0, keys.length - MAX_WIKI_CACHE_ENTRIES)
        .forEach((oldKey) => {
          delete map[oldKey];
        });
    }
    storage.setItem(WIKI_PLAYER_PHOTO_CACHE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

const FOOTBALL_PERSON_HINTS =
  /(?:pi[łl]karz|pi[łl]karski|bramkarz|obro[ńn]c[aąey]|pomocnik|napastnik|skrzyd[łl]ow[ya]|reprezentant|ekstraklas|trener\s+pi[łl]karski|\b(?:footballer|football\s+player|soccer\s+player|football\s+manager|football\s+coach|association\s+football|midfielder|striker|forward|defender|goalkeeper|winger|full-back|centre-back|premier\s+league|la\s+liga|bundesliga|serie\s+a|ligue\s+1|champions\s+league)\b)/iu;

export interface WikiPhotoOptions {
  fetchImpl?: typeof fetch;
  storage?: StorageLike | null;
  nowMs?: number;
}

async function queryWikiSummaryEndpoint(
  endpoint: string,
  fetchFn: typeof fetch
): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetchFn(endpoint, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;

    const payload = (await res.json()) as {
      type?: string;
      description?: string;
      extract?: string;
      thumbnail?: { source?: string; width?: number; height?: number };
    };

    const contextText = `${payload.description ?? ''} ${payload.extract ?? ''}`;
    const thumbUrl = payload.thumbnail?.source;

    if (
      payload.type === 'disambiguation' ||
      !thumbUrl ||
      !/^https?:\/\//i.test(thumbUrl) ||
      !FOOTBALL_PERSON_HINTS.test(contextText)
    ) {
      return null;
    }

    return thumbUrl;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetches a free player portrait from Wikipedia's public REST API:
 * 1. Tries Polish Wikipedia (`pl.wikipedia.org/api/rest_v1/page/summary/{Player_Name}`) first
 *    (crucial for Ekstraklasa & Polish stars).
 * 2. Falls back to English Wikipedia (`en.wikipedia.org/api/rest_v1/page/summary/{Player_Name}`).
 * Verifies football context and caches the result in `localStorage`.
 */
export async function fetchWikipediaPlayerPhoto(
  playerName: string,
  options: WikiPhotoOptions = {}
): Promise<string | null> {
  const cleanName = (playerName || '').trim().replace(/\s+/g, ' ');
  if (!cleanName || cleanName.length < 4) return null;

  const cacheKey = normalizeNameKey(cleanName);
  const nowMs = options.nowMs ?? Date.now();
  const storage =
    options.storage !== undefined ? options.storage : getDefaultStorage();

  // 1. Check in-memory cache
  const memHit = wikiMemoryCache.get(cacheKey);
  if (memHit) {
    const ttl = memHit.url ? WIKI_HIT_TTL_MS : WIKI_MISS_TTL_MS;
    if (nowMs - memHit.ts < ttl) {
      return memHit.url;
    }
  }

  // 2. Check localStorage cache
  const storedMap = readWikiCacheMap(storage);
  const storedHit = storedMap[cacheKey];
  if (storedHit && typeof storedHit.ts === 'number') {
    const ttl = storedHit.url ? WIKI_HIT_TTL_MS : WIKI_MISS_TTL_MS;
    if (nowMs - storedHit.ts < ttl) {
      wikiMemoryCache.set(cacheKey, storedHit);
      return storedHit.url;
    }
  }

  // 3. Deduplicate concurrent calls
  const existingPromise = wikiInFlight.get(cacheKey);
  if (existingPromise) return existingPromise;

  const fetchFn = options.fetchImpl ?? (typeof fetch !== 'undefined' ? fetch : null);
  if (!fetchFn) return null;

  const slug = encodeURIComponent(cleanName.replace(/\s+/g, '_'));
  const plEndpoint = `https://pl.wikipedia.org/api/rest_v1/page/summary/${slug}`;
  const enEndpoint = `https://en.wikipedia.org/api/rest_v1/page/summary/${slug}`;

  const task = (async (): Promise<string | null> => {
    try {
      const plPhoto = await queryWikiSummaryEndpoint(plEndpoint, fetchFn);
      if (plPhoto) {
        writeWikiCacheEntry(cacheKey, { url: plPhoto, ts: nowMs }, storage);
        return plPhoto;
      }

      const enPhoto = await queryWikiSummaryEndpoint(enEndpoint, fetchFn);
      if (enPhoto) {
        writeWikiCacheEntry(cacheKey, { url: enPhoto, ts: nowMs }, storage);
        return enPhoto;
      }

      writeWikiCacheEntry(cacheKey, { url: null, ts: nowMs }, storage);
      return null;
    } catch {
      return null;
    } finally {
      wikiInFlight.delete(cacheKey);
    }
  })();

  wikiInFlight.set(cacheKey, task);
  return task;
}

export function clearWikiPhotoMemoryCache(): void {
  wikiMemoryCache.clear();
  wikiInFlight.clear();
}
