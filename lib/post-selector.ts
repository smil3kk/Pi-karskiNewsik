import { DISCLAIMER_EN, DISCLAIMER_PL } from './ai-match-analyzer';
import {
  defaultAppSettingsStore,
  evaluateAutopostGuard,
  type AppSettings,
  type AppSettingsStore,
  type AutopostLanguage,
  type LocalClockInfo,
} from './app-settings-store';
import { resolveClubId } from './club-matcher';
import {
  publishQueueItemToInstagram,
  type InstagramClientOptions,
  type InstagramPublishResult,
} from './instagram';
import {
  defaultMatchStore,
  type MatchAnalysisRecord,
  type MatchAnalysisStore,
} from './match-store';
import {
  defaultSocialQueueStore,
  type EnqueueInput,
  type SocialPostQueueRecord,
  type SocialPostQueueStore,
  type SocialPostType,
} from './social-queue-store';
import {
  defaultTransferStore,
  type TransferRumorRecord,
  type TransferRumorStore,
} from './transfer-store';
import { CLUBS_BY_ID, LEAGUES_BY_ID, NEWS_ARTICLES } from '../src/data/mockData';
import type { NewsArticle } from '../src/types/portal';

export const MIN_TRANSFER_RELIABILITY = 7;
export const PICK_LOOKAHEAD_HOURS = 24;

export interface RotationCandidate {
  contentType: SocialPostType;
  referenceId: string;
  title: string;
  graphicUrl: string;
  caption: string;
  tiktokScript?: string;
  lang: AutopostLanguage;
  matchesTrackedClub: boolean;
  matchedClubs: string[];
  impactScore: number;
  reason: string;
}

export type SelectedPostResult =
  | {
      source: 'manual_queue';
      queueItem: SocialPostQueueRecord;
      recentPublishedTypes: SocialPostType[];
    }
  | {
      source: 'auto_selected';
      candidate: RotationCandidate;
      enqueueInput: EnqueueInput;
      recentPublishedTypes: SocialPostType[];
    }
  | {
      source: 'none';
      recentPublishedTypes: SocialPostType[];
    };

export interface SelectNextPostOptions {
  queueStore?: SocialPostQueueStore;
  transferStore?: TransferRumorStore;
  matchStore?: MatchAnalysisStore;
  settingsStore?: AppSettingsStore;
  articles?: NewsArticle[];
  now?: Date;
}

export interface RunInstagramAutoPublishOptions
  extends SelectNextPostOptions,
    InstagramClientOptions {
  force?: boolean;
}

export type AutoPublishSkipReason =
  | 'autopost_disabled'
  | 'quiet_hours'
  | 'interval_not_elapsed'
  | 'no_eligible_content';

export interface RunInstagramAutoPublishSummary {
  ok: boolean;
  skipped: false | AutoPublishSkipReason;
  skipReason?: AutoPublishSkipReason;
  localTime?: LocalClockInfo;
  nextEligibleAt?: string | null;
  source?: 'manual_queue' | 'auto_selected';
  selectionReason?: string;
  recentPublishedTypes: SocialPostType[];
  item?: SocialPostQueueRecord;
  igMediaId?: string;
  error?: string;
  ranAt: string;
}

interface NormalizedTrackedClubs {
  rawLower: Set<string>;
  clubIds: Set<string>;
}

function normalizeText(value: string): string {
  return value
    .replace(/[łŁ]/g, 'l')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function buildTrackedClubMatcher(trackedClubs: string[]): NormalizedTrackedClubs {
  const rawLower = new Set<string>();
  const clubIds = new Set<string>();

  for (const raw of trackedClubs) {
    const cleaned = normalizeText(raw);
    if (!cleaned) continue;
    rawLower.add(cleaned);
    const resolved = resolveClubId(raw);
    if (resolved) clubIds.add(resolved);
    if (CLUBS_BY_ID[cleaned]) clubIds.add(cleaned);
  }
  return { rawLower, clubIds };
}

function matchTrackedClubs(
  matcher: NormalizedTrackedClubs,
  clubIds: Array<string | undefined>,
  clubNames: Array<string | undefined>
): string[] {
  if (matcher.rawLower.size === 0 && matcher.clubIds.size === 0) return [];
  const hits: string[] = [];
  const seen = new Set<string>();

  const recordHit = (label: string) => {
    const key = label.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      hits.push(label);
    }
  };

  for (const id of clubIds) {
    if (!id) continue;
    const norm = normalizeText(id);
    if (matcher.clubIds.has(norm) || matcher.rawLower.has(norm)) {
      recordHit(CLUBS_BY_ID[id]?.name ?? id);
    }
  }

  for (const name of clubNames) {
    if (!name) continue;
    const norm = normalizeText(name);
    const resolved = resolveClubId(name);
    if (resolved && matcher.clubIds.has(resolved)) {
      recordHit(name);
      continue;
    }
    for (const tracked of matcher.rawLower) {
      if (norm === tracked || norm.includes(tracked) || tracked.includes(norm)) {
        recordHit(name);
        break;
      }
    }
  }

  return hits;
}

function buildNewsCaption(article: NewsArticle, lang: AutopostLanguage): string {
  const league = LEAGUES_BY_ID[article.leagueId]?.name[lang] ?? '';
  if (lang === 'pl') {
    const tagLine = league ? `⚽ ${league.toUpperCase()} | ` : '⚽ ';
    return [
      `${tagLine}${article.title.pl}`,
      '',
      article.teaser.pl,
      '',
      'Co sądzicie o tej sytuacji? Zostawcie opinię w komentarzu! 👇',
      '',
      `Źródło: ${article.sourceName}`,
      '#PiłkaNożna #PitchPulse #Futbol #BreakingNews',
    ].join('\n');
  }

  const tagLine = league ? `⚽ ${league.toUpperCase()} | ` : '⚽ ';
  return [
    `${tagLine}${article.title.en}`,
    '',
    article.teaser.en,
    '',
    'What is your take on this story? Drop your thoughts below! 👇',
    '',
    `Source: ${article.sourceName}`,
    '#Football #PitchPulse #SoccerNews #BreakingNews',
  ].join('\n');
}

function buildTransferCaption(
  transfer: TransferRumorRecord,
  lang: AutopostLanguage
): string {
  const aiCaption = (
    lang === 'pl' ? transfer.igCaptionPl : transfer.igCaptionEn
  )?.trim();
  if (aiCaption) return aiCaption;

  if (lang === 'pl') {
    const header =
      transfer.status === 'CONFIRMED' ? '✅ HERE WE GO!' : '🚨 RAPORT TRANSFEROWY';
    return [
      `${header} ${transfer.playerName} (${transfer.position})`,
      `${transfer.fromClub} ➔ ${transfer.toClub} | ${transfer.feeOrStatusPl}`,
      `Wiarygodność źródła: ${transfer.reliabilityScore}/10 (${transfer.sourceName})`,
      '',
      transfer.aiJustificationPl,
      '',
      'Hit czy kit? Dajcie znać w komentarzu! 👇',
      '#Transfery #PiłkaNożna #PitchPulse #Mercato',
    ].join('\n');
  }

  const header =
    transfer.status === 'CONFIRMED' ? '✅ HERE WE GO!' : '🚨 TRANSFER WATCH';
  return [
    `${header} ${transfer.playerName} (${transfer.position})`,
    `${transfer.fromClub} ➔ ${transfer.toClub} | ${transfer.feeOrStatusEn}`,
    `Source reliability: ${transfer.reliabilityScore}/10 (${transfer.sourceName})`,
    '',
    transfer.aiJustificationEn,
    '',
    'Smart move or overpriced? Drop your verdict below! 👇',
    '#Transfers #Football #PitchPulse #TransferNews',
  ].join('\n');
}

function ensurePickDisclaimer(caption: string, lang: AutopostLanguage): string {
  const disclaimer = lang === 'pl' ? DISCLAIMER_PL : DISCLAIMER_EN;
  if (caption.includes('18+')) return caption;
  return `${caption.trim()}\n\n${disclaimer}`;
}

function buildPickCaption(
  match: MatchAnalysisRecord,
  lang: AutopostLanguage
): string {
  const aiCaption = (
    lang === 'pl' ? match.igCaptionPl : match.igCaptionEn
  )?.trim();
  if (aiCaption) return ensurePickDisclaimer(aiCaption, lang);

  if (lang === 'pl') {
    return [
      `📊 ANALIZA STATYSTYCZNA AI: ${match.homeTeam} vs ${match.awayTeam}`,
      `Szanse modelu: 1: ${match.probabilities.home}% | X: ${match.probabilities.draw}% | 2: ${match.probabilities.away}%`,
      `Kluczowa statystyka: ${match.keyStatBadgePl}`,
      `Typ statystyczny: ${match.recommendedPickPl} (${'★'.repeat(match.confidence)})`,
      '',
      match.statsSummaryPl || match.rationalePl,
      '',
      DISCLAIMER_PL,
      '#AnalitykaPiłkarska #StatystykiAI #PitchPulse #PiłkaNożna',
    ].join('\n');
  }

  return [
    `📊 AI MATCH ANALYTICS: ${match.homeTeam} vs ${match.awayTeam}`,
    `Model probabilities: 1: ${match.probabilities.home}% | X: ${match.probabilities.draw}% | 2: ${match.probabilities.away}%`,
    `Key stat: ${match.keyStatBadgeEn}`,
    `Statistical lean: ${match.recommendedPickEn} (${'★'.repeat(match.confidence)})`,
    '',
    match.statsSummaryEn || match.rationaleEn,
    '',
    DISCLAIMER_EN,
    '#FootballAnalytics #AIStats #PitchPulse #MatchPreview',
  ].join('\n');
}

function collectNewsCandidates(
  articles: NewsArticle[],
  queueStore: SocialPostQueueStore,
  lang: AutopostLanguage,
  tracker: NormalizedTrackedClubs
): RotationCandidate[] {
  const candidates: RotationCandidate[] = [];

  for (let i = 0; i < articles.length; i += 1) {
    const article = articles[i];
    if (queueStore.hasUsedReference(article.id, { includePending: true })) {
      continue;
    }

    const clubNames = article.clubIds.map((cid) => CLUBS_BY_ID[cid]?.name ?? cid);
    const matchedClubs = matchTrackedClubs(tracker, article.clubIds, [
      ...clubNames,
      ...article.keywords,
    ]);

    // Prioritize breaking and hero stories, plus tracked clubs and fresher feed order
    let impactScore = 50 - Math.min(i, 20);
    if (article.isBreaking) impactScore += 30;
    if (article.isHero) impactScore += 22;
    if (matchedClubs.length > 0) impactScore += 25;

    candidates.push({
      contentType: 'news',
      referenceId: article.id,
      title: article.title[lang],
      graphicUrl: `/api/og/news/${encodeURIComponent(article.id)}?format=ig&lang=${lang}`,
      caption: buildNewsCaption(article, lang),
      lang,
      matchesTrackedClub: matchedClubs.length > 0,
      matchedClubs,
      impactScore,
      reason: article.isBreaking
        ? 'Breaking news story'
        : article.isHero
          ? 'Top headline news story'
          : 'Editorial news story',
    });
  }

  return candidates.sort((a, b) => b.impactScore - a.impactScore);
}

function collectTransferCandidates(
  transferStore: TransferRumorStore,
  queueStore: SocialPostQueueStore,
  lang: AutopostLanguage,
  tracker: NormalizedTrackedClubs
): RotationCandidate[] {
  const highReliability = transferStore.listTransferRumors({
    minReliability: MIN_TRANSFER_RELIABILITY,
  });

  const candidates: RotationCandidate[] = [];

  for (const tr of highReliability) {
    if (queueStore.hasUsedReference(tr.id, { includePending: true })) {
      continue;
    }

    const matchedClubs = matchTrackedClubs(
      tracker,
      [tr.fromClubId, tr.toClubId],
      [tr.fromClub, tr.toClub]
    );

    let impactScore = tr.reliabilityScore * 9;
    if (tr.status === 'CONFIRMED') impactScore += 20;
    if (tr.isSpotlight) impactScore += 12;
    if (matchedClubs.length > 0) impactScore += 25;

    candidates.push({
      contentType: 'transfer',
      referenceId: tr.id,
      title: `${tr.playerName} → ${tr.toClub}`,
      graphicUrl: `/api/og/transfer/${encodeURIComponent(tr.id)}?format=ig&lang=${lang}`,
      caption: buildTransferCaption(tr, lang),
      tiktokScript: lang === 'pl' ? tr.tiktokScriptPl : tr.tiktokScriptEn,
      lang,
      matchesTrackedClub: matchedClubs.length > 0,
      matchedClubs,
      impactScore,
      reason:
        tr.status === 'CONFIRMED'
          ? `Confirmed transfer (${tr.reliabilityScore}/10)`
          : `High-reliability transfer rumor (${tr.reliabilityScore}/10)`,
    });
  }

  return candidates.sort((a, b) => b.impactScore - a.impactScore);
}

function collectPickCandidates(
  matchStore: MatchAnalysisStore,
  queueStore: SocialPostQueueStore,
  lang: AutopostLanguage,
  tracker: NormalizedTrackedClubs,
  now: Date
): RotationCandidate[] {
  const nowMs = now.getTime();
  const windowEndMs = nowMs + PICK_LOOKAHEAD_HOURS * 60 * 60 * 1000;
  const upcoming = matchStore.listMatchAnalyses({ upcomingOnly: true, now });

  const candidates: RotationCandidate[] = [];

  for (const match of upcoming) {
    const kickoffMs = Date.parse(match.kickoffAt);
    if (!Number.isFinite(kickoffMs) || kickoffMs < nowMs || kickoffMs > windowEndMs) {
      continue;
    }

    // Check both internal ID and external match ID to strictly prevent duplicates
    if (
      queueStore.hasUsedReference(match.id, { includePending: true }) ||
      queueStore.hasUsedReference(match.matchExternalId, { includePending: true })
    ) {
      continue;
    }

    const matchedClubs = matchTrackedClubs(
      tracker,
      [match.homeClubId, match.awayClubId],
      [match.homeTeam, match.awayTeam]
    );

    let impactScore = match.valueScore * 0.75 + match.confidence * 8;
    if (match.isPickOfDay) impactScore += 24;
    else if (match.isTopPick) impactScore += 15;
    if (matchedClubs.length > 0) impactScore += 25;

    candidates.push({
      contentType: 'pick',
      referenceId: match.id,
      title: `${match.homeTeam} vs ${match.awayTeam}`,
      graphicUrl: `/api/og/pick/${encodeURIComponent(match.id)}?format=ig&lang=${lang}`,
      caption: buildPickCaption(match, lang),
      tiktokScript: lang === 'pl' ? match.tiktokScriptPl : match.tiktokScriptEn,
      lang,
      matchesTrackedClub: matchedClubs.length > 0,
      matchedClubs,
      impactScore,
      reason: match.isPickOfDay
        ? `AI Pick of the Day (value ${match.valueScore}, ${match.confidence}/5★)`
        : match.isTopPick
          ? `Top AI Match Pick within 24h (value ${match.valueScore})`
          : `Upcoming AI Match Pick within 24h (value ${match.valueScore})`,
    });
  }

  return candidates.sort((a, b) => b.impactScore - a.impactScore);
}

/**
 * Smart Content Rotation Engine:
 * 1. Picks oldest manually queued `PENDING` item from `SocialPostQueue` first.
 * 2. Otherwise rotates across News, High-Reliability Transfers (>= 7/10), and Top AI Picks (< 24h),
 *    inspecting the last 2 published entries to avoid repeating `contentType` back-to-back,
 *    boosting `AppSettings.trackedClubs`, and strictly preventing duplicate `referenceId`s.
 */
export function selectNextInstagramPost(
  options?: SelectNextPostOptions
): SelectedPostResult {
  const queueStore = options?.queueStore ?? defaultSocialQueueStore;
  const transferStore = options?.transferStore ?? defaultTransferStore;
  const matchStore = options?.matchStore ?? defaultMatchStore;
  const settingsStore = options?.settingsStore ?? defaultAppSettingsStore;
  const articles = options?.articles ?? NEWS_ARTICLES;
  const now = options?.now ?? new Date();

  const recentPublished = queueStore.getRecentPublished(2);
  const recentPublishedTypes = recentPublished.map(
    (rec) => rec.contentType ?? rec.type
  );

  // 1. Always respect manually queued PENDING items (oldest first)
  const nextPending = queueStore.getNextPending();
  if (nextPending) {
    return {
      source: 'manual_queue',
      queueItem: nextPending,
      recentPublishedTypes,
    };
  }

  // 2. Build fresh candidate pools across all 3 content pillars
  const settings: AppSettings = settingsStore.getSettings();
  const lang: AutopostLanguage =
    settings.autopostLanguage ?? settings.autopostLang ?? 'pl';
  const trackedClubs = settings.trackedClubs ?? settings.priorityClubs ?? [];
  const tracker = buildTrackedClubMatcher(trackedClubs);

  const allCandidates: RotationCandidate[] = [
    ...collectNewsCandidates(articles, queueStore, lang, tracker),
    ...collectTransferCandidates(transferStore, queueStore, lang, tracker),
    ...collectPickCandidates(matchStore, queueStore, lang, tracker, now),
  ].filter(
    // Final strict duplicate guard against PUBLISHED or SKIPPED records
    (c) => !queueStore.hasUsedReference(c.referenceId, { includePending: true })
  );

  if (allCandidates.length === 0) {
    return { source: 'none', recentPublishedTypes };
  }

  const lastType = recentPublishedTypes[0];
  const prevType = recentPublishedTypes[1];

  // Tier 1: Content type not used in EITHER of the last 2 published posts (full 3-pillar rotation)
  const tier1 = allCandidates.filter(
    (c) => c.contentType !== lastType && c.contentType !== prevType
  );
  // Tier 2: Content type different from the immediately preceding post (never repeat twice in a row)
  const tier2 = allCandidates.filter((c) => c.contentType !== lastType);

  const activePool =
    tier1.length > 0 ? tier1 : tier2.length > 0 ? tier2 : allCandidates;

  // Within the variety-eligible pool, prioritize tracked clubs first, then highest editorial impact
  const trackedPool = activePool.filter((c) => c.matchesTrackedClub);
  const finalPool = trackedPool.length > 0 ? trackedPool : activePool;
  finalPool.sort((a, b) => b.impactScore - a.impactScore);

  const chosen = finalPool[0];
  const enqueueInput: EnqueueInput = {
    type: chosen.contentType,
    contentType: chosen.contentType,
    itemId: chosen.referenceId,
    referenceId: chosen.referenceId,
    title: chosen.title,
    graphicUrl: chosen.graphicUrl,
    format: 'ig',
    lang: chosen.lang,
    caption: chosen.caption,
    tiktokScript: chosen.tiktokScript,
    createdBy: 'autopilot',
  };

  return {
    source: 'auto_selected',
    candidate: chosen,
    enqueueInput,
    recentPublishedTypes,
  };
}

/**
 * Full automated Instagram publishing cycle for `/api/cron/publish-ig` (and manual admin trigger).
 * Enforces `AppSettings` guardrails (enabled toggle, quiet hours, interval) unless `force: true`,
 * runs the Smart Content Rotation Engine, publishes via Meta Graph API v21.0, and updates
 * `AppSettings.lastAutoPostAt`.
 */
export async function runInstagramAutoPublish(
  options?: RunInstagramAutoPublishOptions
): Promise<RunInstagramAutoPublishSummary> {
  const queueStore = options?.queueStore ?? defaultSocialQueueStore;
  const transferStore = options?.transferStore ?? defaultTransferStore;
  const matchStore = options?.matchStore ?? defaultMatchStore;
  const settingsStore = options?.settingsStore ?? defaultAppSettingsStore;
  const now = options?.now ?? new Date();
  const ranAt = now.toISOString();
  const settings = settingsStore.getSettings();
  const recentPublishedTypes = queueStore
    .getRecentPublished(2)
    .map((r) => r.contentType ?? r.type);

  const guard = evaluateAutopostGuard(settings, now, Boolean(options?.force));
  if (!guard.allowed && guard.skipped) {
    if (guard.skipped === 'autopost_disabled') {
      matchStore.appendSystemLog({
        level: 'INFO',
        category: 'INSTAGRAM',
        message: 'Skipped /api/cron/publish-ig: AppSettings.autopostEnabled is false.',
      });
    } else if (guard.skipped === 'quiet_hours') {
      matchStore.appendSystemLog({
        level: 'INFO',
        category: 'INSTAGRAM',
        message: `Skipped /api/cron/publish-ig: quiet hours active (${guard.localTime.formatted} ${guard.localTime.timeZone} inside ${settings.quietHoursStart}–${settings.quietHoursEnd}).`,
      });
    }
    return {
      ok: true,
      skipped: guard.skipped,
      skipReason: guard.skipped,
      localTime: guard.localTime,
      nextEligibleAt: guard.nextEligibleAt ?? null,
      recentPublishedTypes,
      ranAt,
    };
  }

  const selection = selectNextInstagramPost({
    queueStore,
    transferStore,
    matchStore,
    settingsStore,
    articles: options?.articles,
    now,
  });

  if (selection.source === 'none') {
    matchStore.appendSystemLog({
      level: 'INFO',
      category: 'INSTAGRAM',
      message:
        'Skipped /api/cron/publish-ig: no unpublished News, High-Reliability Transfers (>=7/10), or 24h AI Picks available.',
    });
    return {
      ok: true,
      skipped: 'no_eligible_content',
      skipReason: 'no_eligible_content',
      localTime: guard.localTime,
      recentPublishedTypes: selection.recentPublishedTypes,
      ranAt,
    };
  }

  let targetQueueItem: SocialPostQueueRecord;
  let selectionReason: string;

  if (selection.source === 'manual_queue') {
    targetQueueItem = selection.queueItem;
    selectionReason = `Manual PENDING queue item (${targetQueueItem.id})`;
  } else {
    targetQueueItem = queueStore.enqueue(selection.enqueueInput);
    const clubNote =
      selection.candidate.matchedClubs.length > 0
        ? ` [tracked club: ${selection.candidate.matchedClubs.join(', ')}]`
        : '';
    selectionReason = `${selection.candidate.reason}${clubNote}`;
    matchStore.appendSystemLog({
      level: 'INFO',
      category: 'INSTAGRAM',
      message: `Smart Content Rotation selected ${selection.candidate.contentType}/${selection.candidate.referenceId} (${selectionReason}); created queue record ${targetQueueItem.id}.`,
      meta: {
        queueId: targetQueueItem.id,
        contentType: selection.candidate.contentType,
        referenceId: selection.candidate.referenceId,
        recentPublishedTypes: selection.recentPublishedTypes,
        matchedClubs: selection.candidate.matchedClubs,
      },
    });
  }

  const publishResult: InstagramPublishResult = await publishQueueItemToInstagram(
    targetQueueItem.id,
    {
      ...options,
      queueStore,
      logStore: matchStore,
      autopostLanguage: settings.autopostLanguage ?? settings.autopostLang,
      now: () => now,
    }
  );

  if (publishResult.ok) {
    settingsStore.recordAutoPostAt(publishResult.item.publishedAt ?? ranAt);
  }

  return {
    ok: publishResult.ok,
    skipped: false,
    source: selection.source,
    selectionReason,
    recentPublishedTypes: selection.recentPublishedTypes,
    item: publishResult.item,
    igMediaId: publishResult.igMediaId,
    error: publishResult.error,
    ranAt,
  };
}
