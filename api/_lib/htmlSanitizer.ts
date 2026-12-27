/**
 * Strict, zero-dependency HTML sanitizer shared across:
 * - api/_lib/newsFilter.ts
 * - api/_lib/translatePl.ts
 * - api/cron/publish-ig.ts & api/publish-ig.ts & api/_lib/instagram.ts
 * - api/og.ts
 *
 * Runs a 3-pass decode + strip loop to defeat double- or triple-encoded RSS
 * artifacts (e.g. `&lt;p&gt;`, `&amp;lt;br&amp;gt;`) and guarantees that NO
 * `<` or `>` characters can ever survive in rendered OG text or IG captions.
 */

const NAMED_ENTITIES: Record<string, string> = {
  nbsp: ' ',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  ndash: '–',
  mdash: '—',
  hellip: '…',
  lsquo: "'",
  rsquo: "'",
  ldquo: '"',
  rdquo: '"',
  laquo: '"',
  raquo: '"',
  bull: ' ',
  middot: ' ',
  euro: '€',
  pound: '£',
  copy: '',
  reg: '',
  trade: '',
  shy: '',
  zwj: '',
  zwnj: '',
};

function decodeEntitiesOnce(input: string): string {
  // Decode &amp; first so double-encoded entities like &amp;lt; unwrap cleanly in the same pass
  return input
    .replace(/&amp;/gi, '&')
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex: string) => {
      const code = Number.parseInt(hex, 16);
      if (Number.isFinite(code) && code >= 32 && code <= 0x10ffff) {
        try {
          return String.fromCodePoint(code);
        } catch {
          return ' ';
        }
      }
      return ' ';
    })
    .replace(/&#(\d+);/g, (_m, dec: string) => {
      const code = Number.parseInt(dec, 10);
      if (Number.isFinite(code) && code >= 32 && code <= 0x10ffff) {
        try {
          return String.fromCodePoint(code);
        } catch {
          return ' ';
        }
      }
      return ' ';
    })
    .replace(/&([a-z]+);/gi, (match, name: string) => {
      const mapped = NAMED_ENTITIES[name.toLowerCase()];
      return mapped !== undefined ? mapped : match;
    });
}

function stripTagsOnce(input: string): string {
  let out = input
    // Remove script/style blocks completely
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    // Turn block/break boundaries between two text runs into a clean sentence separator ". "
    .replace(
      /([\p{L}\p{N}])\s*(?:<br\s*\/?>|<\/(?:p|li|div|h[1-6]|blockquote)\s*>)\s*(?=(?:<[^/][^>]*>\s*)*[\p{L}\p{N}])/giu,
      '$1. '
    )
    // Replace remaining break/block closing tags with a space
    .replace(/(?:<br\s*\/?>|<\/(?:p|li|div|h[1-6]|blockquote|tr|section|article)\s*>)/gi, ' ')
    // Strip all complete HTML tags (including multiline attributes)
    .replace(/<[^>]+>/g, ' ')
    // Strip any truncated/unclosed tag fragment at the end (e.g. "<a..." or "<span class=")
    .replace(/<[^>]*$/g, ' ');

  return out;
}

/**
 * Strips all HTML tags (including nested/double-encoded RSS markup and truncated
 * trailing fragments like `<a...`), decodes named & numeric entities in a 3-pass
 * loop, removes Guardian live-blog bullet prefixes (`⚽`, `•`), and collapses
 * redundant whitespace/dots.
 *
 * Hard guarantee: the returned string NEVER contains `<` or `>`.
 */
export function stripAllHtml(raw: string): string {
  if (!raw || typeof raw !== 'string') return '';

  let text = raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');

  for (let pass = 0; pass < 3; pass += 1) {
    text = decodeEntitiesOnce(text);
    text = stripTagsOnce(text);
  }

  // Final pass to decode any harmless entities left after tag stripping (e.g. &amp; -> &)
  text = decodeEntitiesOnce(text);

  // Strip Guardian live-blog bullet prefixes (⚽, •) and similar bullet glyphs
  text = text.replace(/[⚽•●▪▸‣]+/gu, ' ');

  // Hard guarantee: no '<' or '>' may ever survive
  text = text.replace(/[<>]/g, ' ');

  // Collapse repeated ASCII dots (e.g. ". ." or ".." from adjacent block tags) without touching Unicode '…'
  text = text
    .replace(/\s+/g, ' ')
    .replace(/(?:\s*\.\s*){2,}/g, '. ')
    .replace(/\s+([.,!?;:])/g, '$1')
    .replace(/^\s*(?:\.\s*)+/, '')
    .replace(/\s+/g, ' ')
    .trim();

  return text;
}
