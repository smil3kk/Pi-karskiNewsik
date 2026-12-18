import type {
  Club,
  Language,
  LeagueMeta,
  MatchMathAnalytics,
  MatchPick,
  NewsArticle,
} from '../types/portal';
import { sortMatchPicksByMode } from '../../services/mathAnalytics';
import { getBrandName } from '../../config/brand';
import { resolveClubDisplay } from './clubResolver';
import { toPolandDateKey } from './matchSchedule';

export const MATCH_REMINDERS_STORAGE_KEY = 'pilkarski_match_reminders_v1';
export const REMINDER_LEAD_MINUTES = 15;
export const REMINDER_CHECK_INTERVAL_MS = 60_000;

export interface MatchReminder {
  matchId: string;
  matchLabel: string;
  leagueName: string;
  kickoffIso: string;
  createdAt: string;
  notifiedAt?: string;
}

export type BrowserNotificationPermissionState = 'granted' | 'denied' | 'unsupported';

function getSafeStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
      return (globalThis as unknown as { localStorage: Storage }).localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Returns true only for upcoming matches (not live, not finished, kickoff strictly in the future).
 */
export function isUpcomingMatchForReminder(
  pick: Pick<MatchPick, 'matchState' | 'kickoffIso'>,
  nowMs: number = Date.now()
): boolean {
  if (pick.matchState === 'in' || pick.matchState === 'post') return false;
  if (!pick.kickoffIso) return false;
  const kickoffMs = Date.parse(pick.kickoffIso);
  if (!Number.isFinite(kickoffMs)) return false;
  return kickoffMs > nowMs;
}

/**
 * Reads saved match reminders from localStorage, pruning stale entries (> 24h after kickoff).
 */
export function readMatchReminders(nowMs: number = Date.now()): MatchReminder[] {
  const storage = getSafeStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(MATCH_REMINDERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const cutoff = nowMs - 24 * 60 * 60 * 1000;
    return parsed.filter((item): item is MatchReminder => {
      if (!item || typeof item !== 'object') return false;
      if (typeof item.matchId !== 'string' || typeof item.kickoffIso !== 'string') {
        return false;
      }
      const kickoffMs = Date.parse(item.kickoffIso);
      return Number.isFinite(kickoffMs) && kickoffMs >= cutoff;
    });
  } catch {
    return [];
  }
}

export function writeMatchReminders(reminders: MatchReminder[]): void {
  const storage = getSafeStorage();
  if (!storage) return;
  try {
    storage.setItem(MATCH_REMINDERS_STORAGE_KEY, JSON.stringify(reminders));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function isMatchReminderActive(
  reminders: MatchReminder[],
  matchId: string
): boolean {
  return reminders.some((r) => r.matchId === matchId);
}

export function toggleMatchReminder(
  reminders: MatchReminder[],
  reminder: Omit<MatchReminder, 'createdAt'>,
  nowIso: string = new Date().toISOString()
): { next: MatchReminder[]; added: boolean } {
  const exists = reminders.some((r) => r.matchId === reminder.matchId);
  if (exists) {
    return {
      next: reminders.filter((r) => r.matchId !== reminder.matchId),
      added: false,
    };
  }
  return {
    next: [
      {
        ...reminder,
        createdAt: nowIso,
      },
      ...reminders,
    ],
    added: true,
  };
}

/**
 * Finds reminders whose kickoff is within `leadMinutes` (default 15 min) and haven't fired yet.
 * Ignores matches that already kicked off more than 5 minutes ago.
 */
export function findDueMatchReminders(
  reminders: MatchReminder[],
  nowMs: number = Date.now(),
  leadMinutes: number = REMINDER_LEAD_MINUTES
): MatchReminder[] {
  const leadMs = leadMinutes * 60_000;
  const graceAfterKickoffMs = -5 * 60_000;
  return reminders.filter((reminder) => {
    if (reminder.notifiedAt) return false;
    const kickoffMs = Date.parse(reminder.kickoffIso);
    if (!Number.isFinite(kickoffMs)) return false;
    const deltaMs = kickoffMs - nowMs;
    return deltaMs <= leadMs && deltaMs > graceAfterKickoffMs;
  });
}

export function markRemindersNotified(
  reminders: MatchReminder[],
  notifiedIds: string[],
  nowIso: string = new Date().toISOString()
): MatchReminder[] {
  if (notifiedIds.length === 0) return reminders;
  const idSet = new Set(notifiedIds);
  return reminders.map((r) =>
    idSet.has(r.matchId) ? { ...r, notifiedAt: r.notifiedAt ?? nowIso } : r
  );
}

export function formatReminderAlertText(
  reminder: Pick<MatchReminder, 'matchLabel'>,
  lang: Language
): string {
  return lang === 'pl'
    ? `Za 15 minut startuje: ${reminder.matchLabel}!`
    : `Starting in 15 minutes: ${reminder.matchLabel}!`;
}

export async function requestBrowserNotificationPermission(): Promise<BrowserNotificationPermissionState> {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  try {
    const result = await Notification.requestPermission();
    return result === 'granted' ? 'granted' : 'denied';
  } catch {
    return 'denied';
  }
}

export function dispatchMatchReminderNotification(
  reminder: MatchReminder,
  lang: Language,
  onToastFallback: (message: string) => void
): boolean {
  const message = formatReminderAlertText(reminder, lang);
  let sentBrowser = false;

  if (
    typeof window !== 'undefined' &&
    typeof Notification !== 'undefined' &&
    Notification.permission === 'granted'
  ) {
    try {
      const title =
        lang === 'pl'
          ? `🔔 ${getBrandName('pl')} · Mecz za 15 min!`
          : `🔔 ${getBrandName('en')} · Kickoff in 15 min!`;
      new Notification(title, {
        body: message,
        tag: `match-reminder-${reminder.matchId}`,
      });
      sentBrowser = true;
    } catch {
      sentBrowser = false;
    }
  }

  // Always show a crisp in-app Apple toast as well (essential fallback if blocked or inside iframe)
  onToastFallback(message);
  return sentBrowser;
}

/* ============================================================================
 * ONE-CLICK COPY & SHARE UTILITIES (News Card / Reader + Daily Top 5 Matches)
 * ============================================================================ */

function cleanWhitespace(text: string): string {
  return text
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extracts one clean, punchy short sentence for Discord / WhatsApp / Messenger sharing.
 */
export function extractShortShareSentence(
  article: NewsArticle,
  lang: Language,
  maxChars = 150
): string {
  const candidates = [
    article.takeaways?.[lang]?.[0],
    article.teaser?.[lang],
    article.summary?.[lang],
  ]
    .map((c) => (c ? cleanWhitespace(c) : ''))
    .filter((c) => c.length >= 16);

  const source = candidates[0] ?? '';
  if (!source) {
    return lang === 'pl'
      ? 'Sprawdź szczegóły i analizę na żywo.'
      : 'Check out the full report and live breakdown.';
  }

  // Grab the first complete sentence if available
  const firstSentenceMatch = source.match(/^(.+?[.!?])(?:\s+|$)/);
  let sentence = (firstSentenceMatch ? firstSentenceMatch[1] : source).trim();

  if (sentence.length > maxChars) {
    const sliced = sentence.slice(0, maxChars - 1).trim();
    const lastSpace = sliced.lastIndexOf(' ');
    sentence = `${(lastSpace > 40 ? sliced.slice(0, lastSpace) : sliced).replace(/[,;:\-]+$/, '')}…`;
  }

  return sentence;
}

/**
 * Formats a news story into the exact Discord / WhatsApp / Messenger share message:
 * `🔥 [Tytuł] — [krótkie zdanie] 👉 [Link do źródła]`
 */
export function formatArticleShareMessage(
  article: NewsArticle,
  lang: Language,
  fallbackUrl?: string
): string {
  const title = cleanWhitespace(article.title?.[lang] || article.title?.pl || '');
  const shortSentence = extractShortShareSentence(article, lang);
  const hasValidSource = Boolean(
    article.sourceUrl && /^https?:\/\//i.test(article.sourceUrl.trim())
  );
  const link = hasValidSource
    ? article.sourceUrl.trim()
    : fallbackUrl && /^https?:\/\//i.test(fallbackUrl)
    ? fallbackUrl
    : typeof window !== 'undefined' && window.location?.href
    ? window.location.href
    : '';

  return link
    ? `🔥 ${title} — ${shortSentence} 👉 ${link}`
    : `🔥 ${title} — ${shortSentence}`;
}

const NUMBER_EMOJIS = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣'] as const;

function formatPolandTimeOnly(iso: string | undefined, fallbackLabel: string): string {
  if (iso) {
    const d = new Date(iso);
    if (Number.isFinite(d.getTime())) {
      try {
        return new Intl.DateTimeFormat('pl-PL', {
          timeZone: 'Europe/Warsaw',
          hour: '2-digit',
          minute: '2-digit',
        }).format(d);
      } catch {
        // fall through
      }
    }
  }
  return fallbackLabel;
}

function formatPolandShortDate(nowMs: number, lang: Language): string {
  try {
    return new Intl.DateTimeFormat(lang === 'pl' ? 'pl-PL' : 'en-GB', {
      timeZone: 'Europe/Warsaw',
      day: '2-digit',
      month: '2-digit',
    }).format(new Date(nowMs));
  } catch {
    return '';
  }
}

/**
 * Builds a neat, emoji-formatted summary of today's top 5 matches, kickoff times,
 * and top mathematical Value picks ready to paste on Discord / WhatsApp / Messenger.
 */
export function formatDailyTopMatchesDigest(
  picks: MatchPick[],
  analyticsByMatchId: Record<string, MatchMathAnalytics>,
  clubsById: Record<string, Club>,
  leaguesById: Record<string, LeagueMeta>,
  lang: Language,
  nowMs: number = Date.now()
): string {
  const todayKey = toPolandDateKey(new Date(nowMs));
  const brand = getBrandName(lang);
  const dateLabel = formatPolandShortDate(nowMs, lang);

  // Rank all non-finished picks first by Top Value, preferring today's matches
  const activePicks = picks.filter((p) => p.matchState !== 'post');
  const pool = activePicks.length > 0 ? activePicks : picks;

  const todayPicks = sortMatchPicksByMode(
    pool.filter((p) => (p.kickoffIso ? toPolandDateKey(new Date(p.kickoffIso)) === todayKey : false)),
    analyticsByMatchId,
    'top-value'
  );

  const selected: MatchPick[] = [...todayPicks];
  if (selected.length < 5) {
    const seen = new Set(selected.map((p) => p.id));
    const upcomingExtras = sortMatchPicksByMode(
      pool.filter((p) => !seen.has(p.id)),
      analyticsByMatchId,
      'top-value'
    );
    for (const extra of upcomingExtras) {
      if (selected.length >= 5) break;
      selected.push(extra);
    }
  }

  const topFive = selected.slice(0, 5);

  const header =
    lang === 'pl'
      ? `⚽ HITY DNIA · ${brand}${dateLabel ? ` (${dateLabel})` : ''}`
      : `⚽ TOP MATCHES TODAY · ${brand}${dateLabel ? ` (${dateLabel})` : ''}`;

  if (topFive.length === 0) {
    return lang === 'pl'
      ? `${header}\nBrak zaplanowanych meczów w tym oknie.`
      : `${header}\nNo scheduled matches in this window.`;
  }

  const lines: string[] = [header, ''];

  topFive.forEach((pick, idx) => {
    const home = resolveClubDisplay(pick.homeClubId, pick.homeTeamName, clubsById, lang);
    const away = resolveClubDisplay(pick.awayClubId, pick.awayTeamName, clubsById, lang);
    const leagueName = leaguesById[pick.leagueId]?.name[lang] ?? pick.leagueId;
    const isToday = pick.kickoffIso
      ? toPolandDateKey(new Date(pick.kickoffIso)) === todayKey
      : true;
    const timeDisplay =
      pick.matchState === 'in'
        ? `🔴 LIVE ${pick.liveClock ?? ''}`.trim()
        : isToday
        ? formatPolandTimeOnly(pick.kickoffIso, pick.kickoff[lang])
        : pick.kickoff[lang];

    const math = analyticsByMatchId[pick.id];
    const best = math?.bestValue;
    const fireTag = math?.isHotMatch ? ' 🔥' : '';
    const numEmoji = NUMBER_EMOJIS[idx] ?? `${idx + 1}.`;

    lines.push(`${numEmoji} ${timeDisplay} · ${home.name} vs ${away.name} (${leagueName})${fireTag}`);

    if (best) {
      const edgeStr =
        best.edgePct >= 0 ? `+${Math.round(best.edgePct)}%` : `${Math.round(best.edgePct)}%`;
      if (lang === 'pl') {
        lines.push(
          `   🎯 Top Value: ${best.label.pl} (Szansa ${best.hitRatePct}% · Kurs ${best.odds.toFixed(2)} · Value ${edgeStr})`
        );
      } else {
        lines.push(
          `   🎯 Top Value: ${best.label.en} (Chance ${best.hitRatePct}% · Odds ${best.odds.toFixed(2)} · Value ${edgeStr})`
        );
      }
    } else {
      lines.push(`   🎯 ${pick.recommendedPick[lang]}`);
    }
  });

  lines.push('');
  lines.push(
    lang === 'pl'
      ? `📊 18+ | Analizy statystyczne · ${brand}`
      : `📊 18+ | Statistical analytics · ${brand}`
  );

  return lines.join('\n');
}

/**
 * Copies text to clipboard using Clipboard API with a reliable textarea fallback for iframes.
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false;

  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to execCommand fallback
  }

  try {
    if (typeof document === 'undefined') return false;
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    textarea.style.top = '0';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
