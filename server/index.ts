import 'dotenv/config';
import express, { type Express, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  buildAdminSessionCookie,
  buildClearAdminSessionCookie,
  isRequestAdminAuthenticated,
  requireAdmin,
  resolveConfiguredAdminPassword,
  signAdminSessionToken,
  verifyAdminPassword,
  type AdminAuthOptions,
} from '../lib/admin-auth';
import {
  AppSettingsStore,
  defaultAppSettingsStore,
  isWithinQuietHours,
  type AppSettingsPatch,
  type AutopostLanguage,
  type PublishIntervalHours,
} from '../lib/app-settings-store';
import { requireCronAuth } from '../lib/cron-auth';
import {
  runDatabaseCleanup,
  type DatabaseCleanupOptions,
} from '../lib/db-cleanup';
import {
  publishQueueItemToInstagram,
  type InstagramClientOptions,
} from '../lib/instagram';
import {
  defaultMatchStore,
  type MatchAnalysisStore,
  type SupportedCompetitionCode,
} from '../lib/match-store';
import {
  runInstagramAutoPublish,
  type RunInstagramAutoPublishSummary,
} from '../lib/post-selector';
import {
  defaultSocialQueueStore,
  SocialPostQueueStore,
  type EnqueueInput,
} from '../lib/social-queue-store';
import {
  runRssCronPipeline,
  startRssCronScheduler,
  type RssCronPipelineOptions,
  type RssCronRunSummary,
} from '../lib/rss-cron';
import {
  SUPPORTED_COMPETITIONS,
  fetchAndAnalyzeUpcomingMatches,
  type FetchMatchesOptions,
  type FetchMatchesSummary,
} from '../lib/sports-data';
import {
  defaultTransferStore,
  type TransferRumorStore,
  type UpsertTransferInput,
} from '../lib/transfer-store';
import {
  OG_CACHE_CONTROL_HEADER,
  generateNewsPosterPng,
  generatePickPosterPng,
  generateTransferPosterPng,
  parseOgFormat,
  parseOgLang,
} from '../lib/og-generator';
import {
  CLUBS_BY_ID,
  LEAGUES_BY_ID,
  MATCH_PICKS,
  NEWS_ARTICLES,
  TRANSFER_RUMORS,
} from '../src/data/mockData';
import { mapApiMatchToPortal } from '../src/utils/matchMapper';
import {
  DISCLAIMER_EN,
  DISCLAIMER_PL,
  computeQuantitativeValueScore,
} from '../lib/ai-match-analyzer';

const LEAGUE_TO_COMP_CODE: Record<string, SupportedCompetitionCode> = {
  'premier-league': 'PL',
  'la-liga': 'PD',
  bundesliga: 'BL1',
  'serie-a': 'SA',
  'ligue-1': 'FL1',
  ucl: 'CL',
  ekstraklasa: 'PL',
};

function seedMatchStoreIfEmpty(matchStore: MatchAnalysisStore): void {
  if (matchStore.count() > 0) return;
  const now = new Date();
  MATCH_PICKS.forEach((pick, idx) => {
    const homeTeam = CLUBS_BY_ID[pick.homeClubId]?.name ?? pick.homeClubId;
    const awayTeam = CLUBS_BY_ID[pick.awayClubId]?.name ?? pick.awayClubId;
    const kickoffAt = new Date(
      now.getTime() + (6 + idx * 5) * 60 * 60 * 1000
    ).toISOString();
    const odds = {
      home: Number(pick.odds.home) || null,
      draw: Number(pick.odds.draw) || null,
      away: Number(pick.odds.away) || null,
      over25: Number(pick.odds.over25) || null,
      under25: null,
      bookmakerCount: 5,
      source: 'PitchPulse Seed',
      matchedConfidence: 1,
      fetchedAt: now.toISOString(),
    };
    const valueScore = computeQuantitativeValueScore({
      probHome: pick.probabilities.home,
      probDraw: pick.probabilities.draw,
      probAway: pick.probabilities.away,
      expectedTotalGoals: 2.85,
      confidenceStars: pick.confidence,
      odds,
    });
    const keyStatBadgePl = pick.keyStats.pl[0] ?? '';
    const keyStatBadgeEn = pick.keyStats.en[0] ?? '';

    matchStore.upsertMatchAnalysis(
      {
        matchExternalId: `seed-${pick.id}`,
        competitionCode: LEAGUE_TO_COMP_CODE[pick.leagueId] ?? 'PL',
        leagueId: pick.leagueId,
        homeTeam,
        awayTeam,
        homeClubId: pick.homeClubId,
        awayClubId: pick.awayClubId,
        kickoffAt,
        homeForm: pick.homeForm,
        awayForm: pick.awayForm,
        homeStats: {
          teamName: homeTeam,
          played: 5,
          wins: pick.homeForm.filter((r) => r === 'W').length,
          draws: pick.homeForm.filter((r) => r === 'D').length,
          losses: pick.homeForm.filter((r) => r === 'L').length,
          goalsFor: 10,
          goalsAgainst: 4,
          avgGoalsScored: 2.0,
          avgGoalsConceded: 0.8,
          pointsPerGame: 2.2,
          last5: pick.homeForm,
        },
        awayStats: {
          teamName: awayTeam,
          played: 5,
          wins: pick.awayForm.filter((r) => r === 'W').length,
          draws: pick.awayForm.filter((r) => r === 'D').length,
          losses: pick.awayForm.filter((r) => r === 'L').length,
          goalsFor: 8,
          goalsAgainst: 6,
          avgGoalsScored: 1.6,
          avgGoalsConceded: 1.2,
          pointsPerGame: 1.8,
          last5: pick.awayForm,
        },
        odds,
        oddsAvailable: true,
        probabilities: pick.probabilities,
        keyStatBadgePl,
        keyStatBadgeEn,
        keyStatsPl: pick.keyStats.pl,
        keyStatsEn: pick.keyStats.en,
        recommendedPickPl: pick.recommendedPick.pl,
        recommendedPickEn: pick.recommendedPick.en,
        confidence: pick.confidence,
        rationalePl: pick.rationale.pl,
        rationaleEn: pick.rationale.en,
        statsSummaryPl: pick.rationale.pl,
        statsSummaryEn: pick.rationale.en,
        valueScore,
        igCaptionPl: `📊 ANALIZA STATYSTYCZNA: ${homeTeam} vs ${awayTeam}\n🔎 ${keyStatBadgePl}\n📈 Model: ${pick.probabilities.home}% / ${pick.probabilities.draw}% / ${pick.probabilities.away}%\n🎯 ${pick.recommendedPick.pl}\n\n${pick.rationale.pl}\n\n${DISCLAIMER_PL}`,
        igCaptionEn: `📊 PRE-MATCH STATISTICAL ANALYSIS: ${homeTeam} vs ${awayTeam}\n🔎 ${keyStatBadgeEn}\n📈 Model: ${pick.probabilities.home}% / ${pick.probabilities.draw}% / ${pick.probabilities.away}%\n🎯 ${pick.recommendedPick.en}\n\n${pick.rationale.en}\n\n${DISCLAIMER_EN}`,
        tiktokScriptPl: `[HOOK 0–3s]\n${homeTeam} kontra ${awayTeam} — ${keyStatBadgePl}!\n\n[CORE STORY 3–12s]\nModel szacuje ${pick.probabilities.home}% / ${pick.probabilities.draw}% / ${pick.probabilities.away}%. ${pick.rationale.pl}\n\n[ENGAGEMENT CTA 12–15s]\nJaki wynik obstawiacie? ${DISCLAIMER_PL}`,
        tiktokScriptEn: `[HOOK 0–3s]\n${homeTeam} versus ${awayTeam} — ${keyStatBadgeEn}!\n\n[CORE STORY 3–12s]\nOur model projects ${pick.probabilities.home}% / ${pick.probabilities.draw}% / ${pick.probabilities.away}%. ${pick.rationale.en}\n\n[ENGAGEMENT CTA 12–15s]\nDrop your score prediction below! ${DISCLAIMER_EN}`,
        isTopPick: pick.isTopPick,
        isPickOfDay: pick.isPickOfDay,
        analysisMode: 'hybrid_odds_statistical',
        analyzedAt: now.toISOString(),
      },
      now
    );
  });
  matchStore.refreshTopPickFlags(now);
}

function buildInitialTransferSeeds(): UpsertTransferInput[] {
  return TRANSFER_RUMORS.map((tr) => {
    const fromClub = tr.fromClub ?? CLUBS_BY_ID[tr.fromClubId]?.name ?? tr.fromClubId;
    const toClub = tr.toClub ?? CLUBS_BY_ID[tr.toClubId]?.name ?? tr.toClubId;
    const status = tr.status === 'confirmed' ? 'CONFIRMED' : 'RUMOR';

    return {
      playerName: tr.playerName,
      position: tr.position,
      age: tr.age,
      fromClub,
      toClub,
      feeOrStatusPl: tr.fee.pl,
      feeOrStatusEn: tr.fee.en,
      status,
      reliabilityScore: tr.reliability,
      aiJustificationPl: tr.sourceNote.pl,
      aiJustificationEn: tr.sourceNote.en,
      igCaptionPl: `⚡ ${status === 'CONFIRMED' ? 'OFICJALNIE' : 'PLOTKA TRANSFEROWA'}: ${tr.playerName}\n${fromClub} ➡️ ${toClub}\n💰 ${tr.fee.pl} | 📊 Wiarygodność: ${tr.reliability}/10\n📝 ${tr.sourceNote.pl}\n\n👇 Hit czy kit? Zostaw ocenę 1–10 w komentarzu!\n#PitchPulse #Transfery #PiłkaNożna`,
      igCaptionEn: `⚡ ${status === 'CONFIRMED' ? 'HERE WE GO' : 'HOT TRANSFER RUMOR'}: ${tr.playerName}\n${fromClub} ➡️ ${toClub}\n💰 ${tr.fee.en} | 📊 Reliability: ${tr.reliability}/10\n📝 ${tr.sourceNote.en}\n\n👇 Smart move or overpriced? Rate this deal 1–10 below!\n#PitchPulse #Transfers #Football`,
      tiktokScriptPl: `[HOOK 0–3s]\n${tr.playerName} w drodze z ${fromClub} do ${toClub} — ten ruch rozpala okno transferowe!\n\n[CORE STORY 3–12s]\nWarunki to ${tr.fee.pl}, a wiarygodność źródła (${tr.sourceName}) oceniamy na ${tr.reliability}/10. ${tr.sourceNote.pl}\n\n[ENGAGEMENT CTA 12–15s]\nHit czy kit? Napisz swoją ocenę w komentarzu i zaobserwuj PitchPulse!`,
      tiktokScriptEn: `[HOOK 0–3s]\n${tr.playerName} from ${fromClub} to ${toClub} — this move is setting the transfer window alight!\n\n[CORE STORY 3–12s]\nThe deal is framed at ${tr.fee.en} with a ${tr.reliability}/10 reliability score via ${tr.sourceName}. ${tr.sourceNote.en}\n\n[ENGAGEMENT CTA 12–15s]\nSmart move or overpriced? Drop your verdict in the comments and follow PitchPulse!`,
      sourceName: tr.sourceName,
      sourceUrl: tr.sourceUrl ?? 'https://www.skysports.com/transfer-centre',
      keywords: tr.keywords,
      isSpotlight: tr.isSpotlight,
    };
  });
}

function buildInitialQueueSeeds(): EnqueueInput[] {
  const hero = NEWS_ARTICLES.find((a) => a.isHero) ?? NEWS_ARTICLES[0];
  const topPick = MATCH_PICKS.find((p) => p.isPickOfDay) ?? MATCH_PICKS[0];
  const seeds: EnqueueInput[] = [];
  if (hero) {
    seeds.push({
      type: 'news',
      itemId: hero.id,
      title: hero.title.pl,
      graphicUrl: `/api/og/news/${encodeURIComponent(hero.id)}?format=ig&lang=pl`,
      format: 'ig',
      lang: 'pl',
      caption: `${hero.title.pl}\n\n${hero.teaser.pl}\n\nCo sądzicie o takim scenariuszu? Dajcie znać w komentarzu!\n\n#PiłkaNożna #PitchPulse #LigaMistrzów #Futbol`,
      createdBy: 'autopilot-seed',
    });
  }
  if (topPick) {
    const homeName = CLUBS_BY_ID[topPick.homeClubId]?.name ?? topPick.homeClubId;
    const awayName = CLUBS_BY_ID[topPick.awayClubId]?.name ?? topPick.awayClubId;
    seeds.push({
      type: 'pick',
      itemId: topPick.id,
      title: `${homeName} vs ${awayName}`,
      graphicUrl: `/api/og/pick/${encodeURIComponent(topPick.id)}?format=ig&lang=pl`,
      format: 'ig',
      lang: 'pl',
      caption: `ANALIZA STATYSTYCZNA AI: ${homeName} vs ${awayName}\n\nModel: ${topPick.probabilities.home}% / ${topPick.probabilities.draw}% / ${topPick.probabilities.away}%\nTyp statystyczny: ${topPick.recommendedPick.pl}\n${topPick.rationale.pl}\n\n${DISCLAIMER_PL}`,
      createdBy: 'autopilot-seed',
    });
  }
  return seeds;
}

function resolveQueueItemTitle(
  type: 'news' | 'transfer' | 'pick',
  itemId: string,
  lang: 'pl' | 'en',
  store: TransferRumorStore,
  matchStore: MatchAnalysisStore
): string {
  if (type === 'news') {
    const art = NEWS_ARTICLES.find((a) => a.id === itemId);
    return art ? art.title[lang] : itemId;
  }
  if (type === 'transfer') {
    const rec = store.listTransferRumors().find((r) => r.id === itemId);
    if (rec) return `${rec.playerName} → ${rec.toClub}`;
    const mock = TRANSFER_RUMORS.find((r) => r.id === itemId);
    if (mock) {
      const toName = CLUBS_BY_ID[mock.toClubId]?.name ?? mock.toClubId;
      return `${mock.playerName} → ${toName}`;
    }
    return itemId;
  }
  const match = matchStore
    .listMatchAnalyses()
    .find((m) => m.id === itemId || m.matchExternalId === itemId || m.matchExternalId === `seed-${itemId}`);
  if (match) return `${match.homeTeam} vs ${match.awayTeam}`;
  const mockPick = MATCH_PICKS.find((p) => p.id === itemId);
  if (mockPick) {
    const home = CLUBS_BY_ID[mockPick.homeClubId]?.name ?? mockPick.homeClubId;
    const away = CLUBS_BY_ID[mockPick.awayClubId]?.name ?? mockPick.awayClubId;
    return `${home} vs ${away}`;
  }
  return itemId;
}

export interface ServerAppOptions {
  store?: TransferRumorStore;
  matchStore?: MatchAnalysisStore;
  queueStore?: SocialPostQueueStore;
  settingsStore?: AppSettingsStore;
  cronOptions?: RssCronPipelineOptions;
  matchesCronOptions?: FetchMatchesOptions;
  instagramOptions?: InstagramClientOptions;
  cleanupOptions?: DatabaseCleanupOptions;
  seedIfEmpty?: boolean;
  cronSecret?: string;
  adminPassword?: string;
  adminSecret?: string;
  adminSessionSecret?: string;
}

export function createServerApp(options?: ServerAppOptions): {
  app: Express;
  getLastCronSummary: () => RssCronRunSummary | null;
  setLastCronSummary: (summary: RssCronRunSummary | null) => void;
  getLastMatchesSummary: () => FetchMatchesSummary | null;
  getLastIgAutoPublishSummary: () => RunInstagramAutoPublishSummary | null;
} {
  const app = express();
  app.use(express.json());

  const store = options?.store ?? defaultTransferStore;
  const matchStore = options?.matchStore ?? defaultMatchStore;
  const queueStore = options?.queueStore ?? defaultSocialQueueStore;
  const settingsStore = options?.settingsStore ?? defaultAppSettingsStore;

  if (options?.seedIfEmpty !== false) {
    store.seedIfEmpty(buildInitialTransferSeeds());
    seedMatchStoreIfEmpty(matchStore);
    queueStore.seedIfEmpty(buildInitialQueueSeeds());
  }

  let lastCronSummary: RssCronRunSummary | null = null;
  let lastMatchesSummary: FetchMatchesSummary | null = null;
  let lastIgAutoPublishSummary: RunInstagramAutoPublishSummary | null = null;

  const adminAuthOptions: AdminAuthOptions = {
    adminPassword: options?.adminPassword ?? options?.adminSecret,
    sessionSecret: options?.adminSessionSecret,
  };

  const cronAuthMiddleware = requireCronAuth({
    cronSecret: options?.cronSecret,
    adminAuth: adminAuthOptions,
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    const settings = settingsStore.getSettings();
    res.json({
      status: 'ok',
      transferCount: store.count(),
      matchCount: matchStore.count(),
      lastCronRunAt: settings.lastRssRunAt ?? lastCronSummary?.ranAt ?? null,
      lastMatchesCronRunAt: settings.lastMatchesRunAt ?? lastMatchesSummary?.ranAt ?? null,
      lastIgPublishRunAt: settings.lastIgPublishRunAt ?? null,
      lastCleanupRunAt: settings.lastCleanupRunAt ?? null,
    });
  });

  app.get('/api/transfers', (req: Request, res: Response) => {
    const rawStatus =
      typeof req.query.status === 'string' ? req.query.status.toLowerCase() : 'all';
    const status =
      rawStatus === 'confirmed' || rawStatus === 'rumor' ? rawStatus : 'all';

    const rawMinReliability =
      typeof req.query.minReliability === 'string'
        ? Number(req.query.minReliability)
        : undefined;
    const minReliability =
      typeof rawMinReliability === 'number' && Number.isFinite(rawMinReliability)
        ? rawMinReliability
        : undefined;

    const rawClubs =
      typeof req.query.clubs === 'string'
        ? req.query.clubs
            .split(',')
            .map((c) => c.trim())
            .filter(Boolean)
        : [];

    const transfers = store.listTransferRumors({
      status,
      minReliability,
      favoriteClubIds: rawClubs,
      favoriteClubNames: rawClubs,
    });

    res.json({
      transfers,
      total: store.count(),
      lastCronRunAt:
        settingsStore.getSettings().lastRssRunAt ?? lastCronSummary?.ranAt ?? null,
    });
  });

  app.get('/api/matches', (req: Request, res: Response) => {
    const rawComp =
      typeof req.query.competition === 'string'
        ? (req.query.competition.toUpperCase() as SupportedCompetitionCode)
        : undefined;
    const competitionCode =
      rawComp && SUPPORTED_COMPETITIONS[rawComp] ? rawComp : undefined;
    const upcomingOnly = req.query.upcomingOnly === 'true';

    const matches = matchStore.listMatchAnalyses({
      competitionCode,
      upcomingOnly,
    });

    res.json({
      matches,
      total: matchStore.count(),
      lastMatchesCronRunAt:
        settingsStore.getSettings().lastMatchesRunAt ??
        lastMatchesSummary?.ranAt ??
        null,
    });
  });

  app.get('/api/system-logs', (req: Request, res: Response) => {
    const rawLimit =
      typeof req.query.limit === 'string' ? Number(req.query.limit) : 50;
    const limit =
      Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(200, Math.round(rawLimit)) : 50;
    res.json({
      logs: matchStore.listSystemLogs(limit),
    });
  });

  // --- Admin Authentication & Protected Control Panel API (`/api/admin/*`) ---

  const adminRouter = express.Router();

  adminRouter.get('/auth', async (req: Request, res: Response) => {
    const configuredPassword = resolveConfiguredAdminPassword(adminAuthOptions);
    const authenticated = await isRequestAdminAuthenticated(req, adminAuthOptions);
    res.json({
      ok: true,
      authenticated,
      passwordConfigured: Boolean(configuredPassword),
    });
  });

  adminRouter.post('/auth', async (req: Request, res: Response) => {
    const expectedPassword = resolveConfiguredAdminPassword(adminAuthOptions);
    if (!expectedPassword) {
      res.status(503).json({
        ok: false,
        code: 'ADMIN_PASSWORD_NOT_CONFIGURED',
        error: 'ADMIN_PASSWORD is not configured on the server.',
      });
      return;
    }

    const body = (req.body ?? {}) as { password?: unknown };
    const password = typeof body.password === 'string' ? body.password : '';
    const valid = await verifyAdminPassword(password, expectedPassword);
    if (!valid) {
      matchStore.appendSystemLog({
        level: 'WARN',
        category: 'ADMIN',
        message: 'Failed admin login attempt (invalid password).',
      });
      res.status(401).json({
        ok: false,
        code: 'INVALID_PASSWORD',
        error: 'Invalid admin password.',
      });
      return;
    }

    const sessionToken = await signAdminSessionToken(adminAuthOptions);
    res.setHeader('Set-Cookie', buildAdminSessionCookie(sessionToken));
    matchStore.appendSystemLog({
      level: 'INFO',
      category: 'ADMIN',
      message: 'Admin session authenticated.',
    });
    res.json({ ok: true, authenticated: true });
  });

  const handleAdminLogout = (_req: Request, res: Response) => {
    res.setHeader('Set-Cookie', buildClearAdminSessionCookie());
    res.json({ ok: true, authenticated: false });
  };

  adminRouter.delete('/auth', handleAdminLogout);
  adminRouter.post('/auth/logout', handleAdminLogout);

  // Protect ALL subsequent `/api/admin/*` routes with `requireAdmin()`
  adminRouter.use(requireAdmin(adminAuthOptions));

  adminRouter.get('/session', (_req: Request, res: Response) => {
    res.json({ ok: true, admin: true });
  });

  adminRouter.get('/overview', (_req: Request, res: Response) => {
    const settings = settingsStore.getSettings();
    const queueCounts = queueStore.countByStatus();
    const upcomingMatches = matchStore.listMatchAnalyses({ upcomingOnly: true });

    res.json({
      ok: true,
      kpis: {
        totalArticles: NEWS_ARTICLES.length,
        activeTransfers: store.count(),
        upcomingMatches: upcomingMatches.length,
        totalAnalyzedMatches: matchStore.count(),
        postsPublishedIg: queueCounts.PUBLISHED,
        postsPendingIg: queueCounts.PENDING,
        postsFailedIg: queueCounts.FAILED,
        lastRssRunAt: settings.lastRssRunAt ?? lastCronSummary?.ranAt ?? null,
        lastMatchesRunAt:
          settings.lastMatchesRunAt ?? lastMatchesSummary?.ranAt ?? null,
        lastIgRunAt: settings.lastIgPublishRunAt ?? null,
      },
      settings,
      quietHoursActive: isWithinQuietHours(settings),
      pendingQueue: queueStore.list({ status: 'PENDING' }),
      historyQueue: queueStore.list({ status: ['PUBLISHED', 'FAILED', 'SKIPPED'] }).slice(0, 100),
      systemLogs: matchStore.listSystemLogs(100),
    });
  });

  adminRouter.get('/settings', (_req: Request, res: Response) => {
    const settings = settingsStore.getSettings();
    res.json({
      ok: true,
      settings,
      quietHoursActive: isWithinQuietHours(settings),
    });
  });

  adminRouter.put('/settings', (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const patch: AppSettingsPatch = {};

    const rawEnabled =
      typeof body.autopostEnabled === 'boolean'
        ? body.autopostEnabled
        : typeof body.igAutopostEnabled === 'boolean'
          ? body.igAutopostEnabled
          : undefined;
    if (typeof rawEnabled === 'boolean') {
      patch.igAutopostEnabled = rawEnabled;
      patch.autopostEnabled = rawEnabled;
    }
    const rawInterval = body.postIntervalHours ?? body.publishIntervalHours;
    if (
      typeof rawInterval === 'number' &&
      [2, 3, 4, 6].includes(rawInterval)
    ) {
      patch.publishIntervalHours = rawInterval as PublishIntervalHours;
      patch.postIntervalHours = rawInterval as PublishIntervalHours;
    }
    const rawLang = body.autopostLanguage ?? body.autopostLang;
    if (rawLang === 'pl' || rawLang === 'en') {
      patch.autopostLang = rawLang as AutopostLanguage;
      patch.autopostLanguage = rawLang as AutopostLanguage;
    }
    if (typeof body.quietHoursStart === 'string' || typeof body.quietHoursStart === 'number') {
      patch.quietHoursStart = body.quietHoursStart;
    }
    if (typeof body.quietHoursEnd === 'string' || typeof body.quietHoursEnd === 'number') {
      patch.quietHoursEnd = body.quietHoursEnd;
    }
    if (typeof body.quietHoursTimezone === 'string') {
      patch.quietHoursTimezone = body.quietHoursTimezone;
    }
    const rawClubs = body.trackedClubs ?? body.priorityClubs;
    if (Array.isArray(rawClubs)) {
      const cleaned = rawClubs.filter((c): c is string => typeof c === 'string');
      patch.priorityClubs = cleaned;
      patch.trackedClubs = cleaned;
    }

    const updated = settingsStore.updateSettings(patch);
    matchStore.appendSystemLog({
      level: 'INFO',
      category: 'ADMIN',
      message: `Updated AppSettings (autopost=${updated.igAutopostEnabled ? 'ON' : 'OFF'}, interval=${updated.publishIntervalHours}h, lang=${updated.autopostLang.toUpperCase()}, quiet=${updated.quietHoursStart}-${updated.quietHoursEnd}).`,
    });

    res.json({
      ok: true,
      settings: updated,
      quietHoursActive: isWithinQuietHours(updated),
    });
  });

  adminRouter.get('/queue', (req: Request, res: Response) => {
    const rawStatus = typeof req.query.status === 'string' ? req.query.status.toUpperCase() : '';
    if (
      rawStatus === 'PENDING' ||
      rawStatus === 'PUBLISHED' ||
      rawStatus === 'FAILED' ||
      rawStatus === 'SKIPPED'
    ) {
      res.json({ ok: true, items: queueStore.list({ status: rawStatus }) });
      return;
    }
    res.json({ ok: true, items: queueStore.list() });
  });

  adminRouter.post('/queue', (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const type = body.type;
    const itemId = typeof body.itemId === 'string' ? body.itemId.trim() : '';
    const format = body.format === 'tiktok' ? 'tiktok' : body.format === 'ig' ? 'ig' : null;
    const lang = body.lang === 'en' ? 'en' : body.lang === 'pl' ? 'pl' : null;
    const caption = typeof body.caption === 'string' ? body.caption.trim() : '';
    if (type !== 'news' && type !== 'transfer' && type !== 'pick') {
      res.status(400).json({ ok: false, error: 'Invalid type.' });
      return;
    }
    if (!itemId || !format || !lang || !caption) {
      res.status(400).json({
        ok: false,
        error: 'itemId, format (ig|tiktok), lang (pl|en) and non-empty caption are required.',
      });
      return;
    }
    const resolvedTitle =
      typeof body.title === 'string' && body.title.trim()
        ? body.title.trim()
        : resolveQueueItemTitle(type, itemId, lang, store, matchStore);
    const record = queueStore.enqueue({
      type,
      itemId,
      title: resolvedTitle,
      format,
      lang,
      caption,
      tiktokScript:
        typeof body.tiktokScript === 'string' ? body.tiktokScript : undefined,
      graphicUrl:
        typeof body.graphicUrl === 'string' && body.graphicUrl.trim()
          ? body.graphicUrl.trim()
          : `/api/og/${type}/${encodeURIComponent(itemId)}?format=${format}&lang=${lang}`,
      createdBy: 'admin',
    });
    matchStore.appendSystemLog({
      level: 'INFO',
      category: 'INSTAGRAM',
      message: `Queued post ${record.id} (${type}/${itemId}, ${lang.toUpperCase()}) for Instagram.`,
    });
    res.status(201).json({ ok: true, item: record });
  });

  adminRouter.patch('/queue/:id', (req: Request, res: Response) => {
    const id = req.params.id;
    const existing = queueStore.getById(id);
    if (!existing) {
      res.status(404).json({ ok: false, error: `Queue item "${id}" not found.` });
      return;
    }
    const body = (req.body ?? {}) as { caption?: unknown; status?: unknown };
    let updated = existing;

    if (typeof body.caption === 'string') {
      const trimmed = body.caption.trim();
      if (!trimmed) {
        res.status(400).json({ ok: false, error: 'Caption cannot be empty.' });
        return;
      }
      updated = queueStore.updateCaption(id, trimmed) ?? updated;
    }

    if (body.status === 'SKIPPED') {
      updated = queueStore.markSkipped(id) ?? updated;
      matchStore.appendSystemLog({
        level: 'INFO',
        category: 'INSTAGRAM',
        message: `Skipped queued IG post ${id} (${existing.type}/${existing.itemId}).`,
      });
    }

    res.json({ ok: true, item: updated });
  });

  adminRouter.post('/queue/:id/publish', async (req: Request, res: Response) => {
    const id = req.params.id;
    const existing = queueStore.getById(id);
    if (!existing) {
      res.status(404).json({ ok: false, error: `Queue item "${id}" not found.` });
      return;
    }

    const body = (req.body ?? {}) as { caption?: unknown };
    if (typeof body.caption === 'string' && body.caption.trim()) {
      queueStore.updateCaption(id, body.caption.trim());
    }

    const result = await publishQueueItemToInstagram(id, {
      ...options?.instagramOptions,
      queueStore,
      logStore: matchStore,
      autopostLanguage: settingsStore.getSettings().autopostLanguage,
    });
    if (result.ok) {
      settingsStore.recordAutoPostAt(result.item.publishedAt ?? undefined);
    }

    res.status(result.ok ? 200 : 502).json({
      ok: result.ok,
      item: result.item,
      igMediaId: result.igMediaId,
      error: result.error,
    });
  });

  adminRouter.post('/triggers/fetch-news', async (_req: Request, res: Response) => {
    try {
      const summary = await runRssCronPipeline({
        ...options?.cronOptions,
        store,
      });
      lastCronSummary = summary;
      settingsStore.recordRunTimestamp('rss', summary.ranAt);
      matchStore.appendSystemLog({
        level: summary.errors.length > 0 ? 'WARN' : 'INFO',
        category: 'RSS',
        message: `Manual RSS fetch completed: feeds=${summary.fetchedFeeds}, items=${summary.fetchedItems}, transfers=${summary.processedTransfers} (+${summary.inserted} new, ${summary.updated} updated).`,
      });
      res.json({ ok: true, summary });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      matchStore.appendSystemLog({
        level: 'ERROR',
        category: 'RSS',
        message: `Manual RSS trigger failed: ${message}`,
      });
      res.status(500).json({ ok: false, error: message });
    }
  });

  adminRouter.post('/triggers/analyze-matches', async (_req: Request, res: Response) => {
    try {
      const summary = await fetchAndAnalyzeUpcomingMatches({
        ...options?.matchesCronOptions,
        store: matchStore,
      });
      lastMatchesSummary = summary;
      settingsStore.recordRunTimestamp('matches', summary.ranAt);
      matchStore.appendSystemLog({
        level: summary.errors.length > 0 ? 'WARN' : 'INFO',
        category: 'SPORTS_DATA',
        message: `Manual match analysis completed: upcoming=${summary.upcomingFound}, analyzed=${summary.analyzedCount}, cached=${summary.skippedCached}, oddsMatched=${summary.oddsMatchedCount}.`,
      });
      res.json({ ok: summary.errors.length === 0, summary });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      matchStore.appendSystemLog({
        level: 'ERROR',
        category: 'SPORTS_DATA',
        message: `Manual match analysis trigger failed: ${message}`,
      });
      res.status(500).json({ ok: false, error: message });
    }
  });

  adminRouter.post('/triggers/publish-next-ig', async (_req: Request, res: Response) => {
    try {
      const summary = await runInstagramAutoPublish({
        ...options?.instagramOptions,
        queueStore,
        transferStore: store,
        matchStore,
        settingsStore,
        force: true,
      });
      lastIgAutoPublishSummary = summary;

      if (summary.skipped) {
        res.status(404).json({
          ok: false,
          code: summary.skipReason ?? 'NO_ELIGIBLE_CONTENT',
          error:
            'No PENDING posts or eligible unpublished content available to publish.',
          summary,
        });
        return;
      }

      res.status(summary.ok ? 200 : 502).json({
        ok: summary.ok,
        item: summary.item,
        igMediaId: summary.igMediaId,
        source: summary.source,
        selectionReason: summary.selectionReason,
        error: summary.error,
        summary,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      matchStore.appendSystemLog({
        level: 'ERROR',
        category: 'INSTAGRAM',
        message: `Manual publish-next-ig trigger crashed: ${message}`,
      });
      res.status(500).json({ ok: false, error: message });
    }
  });

  adminRouter.get('/logs', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      history: queueStore.list({ status: ['PUBLISHED', 'FAILED', 'SKIPPED'] }).slice(0, 100),
      logs: matchStore.listSystemLogs(100),
    });
  });

  app.use('/api/admin', adminRouter);

  // --- Protected Cloud Cron Endpoints (`/api/cron/*`) ---
  // Accessible ONLY with `Authorization: Bearer ${CRON_SECRET}` OR a verified Admin session cookie.

  const cronRouter = express.Router();
  cronRouter.use(cronAuthMiddleware);

  const handleFetchNewsCron = async (_req: Request, res: Response) => {
    try {
      const summary = await runRssCronPipeline({
        ...options?.cronOptions,
        store,
      });
      lastCronSummary = summary;
      settingsStore.recordRunTimestamp('rss', summary.ranAt);
      res.json({
        ok: true,
        summary: {
          ranAt: summary.ranAt,
          fetchedFeeds: summary.fetchedFeeds,
          fetchedItems: summary.fetchedItems,
          processedTransfers: summary.processedTransfers,
          inserted: summary.inserted,
          updated: summary.updated,
          skippedWeaker: summary.skippedWeaker,
          nonTransfer: summary.nonTransfer,
          errors: summary.errors,
        },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      matchStore.appendSystemLog({
        level: 'ERROR',
        category: 'CRON',
        message: `/api/cron/fetch-news crashed: ${message}`,
      });
      res.status(500).json({ ok: false, error: message });
    }
  };

  cronRouter.get('/fetch-news', handleFetchNewsCron);
  cronRouter.post('/fetch-news', handleFetchNewsCron);
  // Backwards-compatible alias for earlier RSS cron calls
  cronRouter.get('/rss', handleFetchNewsCron);
  cronRouter.post('/rss', handleFetchNewsCron);

  const handleFetchMatchesCron = async (_req: Request, res: Response) => {
    try {
      const summary = await fetchAndAnalyzeUpcomingMatches({
        ...options?.matchesCronOptions,
        store: matchStore,
      });
      lastMatchesSummary = summary;
      settingsStore.recordRunTimestamp('matches', summary.ranAt);
      res.json({
        ok: summary.errors.length === 0,
        summary: {
          ranAt: summary.ranAt,
          upcomingFound: summary.upcomingFound,
          skippedCached: summary.skippedCached,
          analyzedCount: summary.analyzedCount,
          oddsMatchedCount: summary.oddsMatchedCount,
          statsOnlyCount: summary.statsOnlyCount,
          footballDataCalls: summary.footballDataCalls,
          oddsApiCalls: summary.oddsApiCalls,
          oddsQuotaRemaining: summary.oddsQuotaRemaining,
          degradedWithoutOdds: summary.degradedWithoutOdds,
          warnings: summary.warnings,
          errors: summary.errors,
        },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      matchStore.appendSystemLog({
        level: 'ERROR',
        category: 'CRON',
        message: `/api/cron/fetch-matches crashed: ${message}`,
      });
      res.status(500).json({ ok: false, error: message });
    }
  };

  cronRouter.get('/fetch-matches', handleFetchMatchesCron);
  cronRouter.post('/fetch-matches', handleFetchMatchesCron);

  const handlePublishIgCron = async (req: Request, res: Response) => {
    const forceQuery = req.query.force === 'true' || req.query.force === '1';
    const forceBody =
      req.body &&
      typeof req.body === 'object' &&
      (req.body as { force?: unknown }).force === true;
    // Only allow `force=true` override when invoked by a verified Admin session
    const forceFromAdmin =
      res.locals.cronAuthMethod === 'admin_cookie' && (forceQuery || forceBody);

    try {
      const summary = await runInstagramAutoPublish({
        ...options?.instagramOptions,
        queueStore,
        transferStore: store,
        matchStore,
        settingsStore,
        force: forceFromAdmin,
      });
      lastIgAutoPublishSummary = summary;

      const statusCode = summary.ok ? 200 : 502;
      res.status(statusCode).json({
        ok: summary.ok,
        skipped: summary.skipped,
        skipReason: summary.skipReason,
        localTime: summary.localTime,
        nextEligibleAt: summary.nextEligibleAt,
        source: summary.source,
        selectionReason: summary.selectionReason,
        recentPublishedTypes: summary.recentPublishedTypes,
        igMediaId: summary.igMediaId,
        item: summary.item,
        error: summary.error,
        ranAt: summary.ranAt,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      matchStore.appendSystemLog({
        level: 'ERROR',
        category: 'INSTAGRAM',
        message: `/api/cron/publish-ig crashed: ${message}`,
      });
      res.status(500).json({ ok: false, error: message });
    }
  };

  cronRouter.get('/publish-ig', handlePublishIgCron);
  cronRouter.post('/publish-ig', handlePublishIgCron);

  const handleCleanupCron = async (_req: Request, res: Response) => {
    try {
      const summary = await runDatabaseCleanup({
        ...options?.cleanupOptions,
        transferStore: store,
        matchStore,
        settingsStore,
      });
      res.json(summary);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      matchStore.appendSystemLog({
        level: 'ERROR',
        category: 'CRON',
        message: `/api/cron/cleanup crashed: ${message}`,
      });
      res.status(500).json({ ok: false, error: message });
    }
  };

  cronRouter.get('/cleanup', handleCleanupCron);
  cronRouter.post('/cleanup', handleCleanupCron);

  app.use('/api/cron', cronRouter);

  // --- Dynamic High-Resolution PNG Graphic Endpoints (@vercel/og + Satori) ---

  app.get('/api/og/news/:id', async (req: Request, res: Response) => {
    const id = req.params.id;
    const format = parseOgFormat(req.query.format);
    const lang = parseOgLang(req.query.lang);

    const article = NEWS_ARTICLES.find((a) => a.id === id);
    if (!article) {
      res.status(404).json({ error: `News article "${id}" not found.` });
      return;
    }

    const league = LEAGUES_BY_ID[article.leagueId];
    const primaryClub = CLUBS_BY_ID[article.clubIds[0]];
    const extendedArticle = article as typeof article & {
      graphicHeadlinePl?: string;
      graphicHeadlineEn?: string;
    };
    const headline =
      (lang === 'pl'
        ? extendedArticle.graphicHeadlinePl
        : extendedArticle.graphicHeadlineEn) || article.title[lang];

    try {
      const pngBuffer = await generateNewsPosterPng(
        {
          id: article.id,
          leagueLabel: league?.name[lang] ?? article.leagueId,
          clubLabel: primaryClub?.name,
          headline,
          highlightWord: article.highlightWord[lang],
          teaser: article.teaser[lang],
          sourceName: article.sourceName,
          publishedAgo: article.publishedAgo[lang],
          imageUrl: article.useTacticalVisual ? null : article.imageUrl,
        },
        { format, lang }
      );

      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Cache-Control', OG_CACHE_CONTROL_HEADER);
      res.setHeader(
        'Content-Disposition',
        `inline; filename="pitchpulse-news-${article.id}-${format}-${lang}.png"`
      );
      res.status(200).send(pngBuffer);
    } catch (err) {
      res.status(500).json({
        error: `Failed to render news poster: ${
          err instanceof Error ? err.message : String(err)
        }`,
      });
    }
  });

  app.get('/api/og/transfer/:id', async (req: Request, res: Response) => {
    const id = req.params.id;
    const format = parseOgFormat(req.query.format);
    const lang = parseOgLang(req.query.lang);

    const storedRecord = store.listTransferRumors().find((r) => r.id === id);
    const mockRecord = !storedRecord
      ? TRANSFER_RUMORS.find((tr) => tr.id === id)
      : undefined;

    if (!storedRecord && !mockRecord) {
      res.status(404).json({ error: `Transfer "${id}" not found.` });
      return;
    }

    const fromClubId = storedRecord?.fromClubId ?? mockRecord?.fromClubId ?? '';
    const toClubId = storedRecord?.toClubId ?? mockRecord?.toClubId ?? '';
    const fromClubMeta = CLUBS_BY_ID[fromClubId];
    const toClubMeta = CLUBS_BY_ID[toClubId];

    try {
      const pngBuffer = await generateTransferPosterPng(
        {
          id,
          playerName: storedRecord?.playerName ?? mockRecord!.playerName,
          position: storedRecord?.position ?? mockRecord!.position,
          status: storedRecord
            ? storedRecord.status === 'CONFIRMED'
              ? 'confirmed'
              : 'rumor'
            : mockRecord!.status,
          fromClubName:
            storedRecord?.fromClub ?? fromClubMeta?.name ?? mockRecord!.fromClubId,
          fromClubShort: fromClubMeta?.shortName,
          fromClubPrimary: fromClubMeta?.primaryColor,
          fromClubSecondary: fromClubMeta?.secondaryColor,
          toClubName: storedRecord?.toClub ?? toClubMeta?.name ?? mockRecord!.toClubId,
          toClubShort: toClubMeta?.shortName,
          toClubPrimary: toClubMeta?.primaryColor,
          toClubSecondary: toClubMeta?.secondaryColor,
          feeLabel: storedRecord
            ? lang === 'pl'
              ? storedRecord.feeOrStatusPl
              : storedRecord.feeOrStatusEn
            : mockRecord!.fee[lang],
          reliabilityScore:
            storedRecord?.reliabilityScore ?? mockRecord!.reliability,
          justification: storedRecord
            ? lang === 'pl'
              ? storedRecord.aiJustificationPl
              : storedRecord.aiJustificationEn
            : mockRecord!.sourceNote[lang],
          sourceName: storedRecord?.sourceName ?? mockRecord!.sourceName,
        },
        { format, lang }
      );

      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Cache-Control', OG_CACHE_CONTROL_HEADER);
      res.setHeader(
        'Content-Disposition',
        `inline; filename="pitchpulse-transfer-${id}-${format}-${lang}.png"`
      );
      res.status(200).send(pngBuffer);
    } catch (err) {
      res.status(500).json({
        error: `Failed to render transfer poster: ${
          err instanceof Error ? err.message : String(err)
        }`,
      });
    }
  });

  app.get('/api/og/pick/:id', async (req: Request, res: Response) => {
    const id = req.params.id;
    const format = parseOgFormat(req.query.format);
    const lang = parseOgLang(req.query.lang);

    const storedMatch = matchStore
      .listMatchAnalyses()
      .find((m) => m.id === id || m.matchExternalId === id || m.matchExternalId === `seed-${id}`);
    const portalPick = storedMatch
      ? mapApiMatchToPortal(storedMatch)
      : MATCH_PICKS.find((p) => p.id === id);

    if (!portalPick) {
      res.status(404).json({ error: `Match pick "${id}" not found.` });
      return;
    }

    const homeClubMeta = CLUBS_BY_ID[portalPick.homeClubId];
    const awayClubMeta = CLUBS_BY_ID[portalPick.awayClubId];
    const leagueMeta = LEAGUES_BY_ID[portalPick.leagueId];

    try {
      const pngBuffer = await generatePickPosterPng(
        {
          id: portalPick.id,
          leagueLabel: leagueMeta?.name[lang] ?? portalPick.leagueId,
          kickoffLabel: portalPick.kickoff[lang],
          homeTeamName:
            portalPick.homeTeamName ?? homeClubMeta?.name ?? portalPick.homeClubId,
          homeTeamShort: homeClubMeta?.shortName,
          homeTeamPrimary: homeClubMeta?.primaryColor,
          homeTeamSecondary: homeClubMeta?.secondaryColor,
          awayTeamName:
            portalPick.awayTeamName ?? awayClubMeta?.name ?? portalPick.awayClubId,
          awayTeamShort: awayClubMeta?.shortName,
          awayTeamPrimary: awayClubMeta?.primaryColor,
          awayTeamSecondary: awayClubMeta?.secondaryColor,
          homeForm: portalPick.homeForm,
          awayForm: portalPick.awayForm,
          probabilities: portalPick.probabilities,
          keyStatBadge:
            portalPick.keyStatBadge?.[lang] || portalPick.keyStats[lang][0] || '',
          recommendedPick: portalPick.recommendedPick[lang],
          confidence: portalPick.confidence,
          odds: portalPick.odds,
        },
        { format, lang }
      );

      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Cache-Control', OG_CACHE_CONTROL_HEADER);
      res.setHeader(
        'Content-Disposition',
        `inline; filename="pitchpulse-pick-${portalPick.id}-${format}-${lang}.png"`
      );
      res.status(200).send(pngBuffer);
    } catch (err) {
      res.status(500).json({
        error: `Failed to render match pick poster: ${
          err instanceof Error ? err.message : String(err)
        }`,
      });
    }
  });

  const distDir = path.resolve(process.cwd(), 'dist');
  if (
    process.env.NODE_ENV === 'production' &&
    fs.existsSync(path.join(distDir, 'index.html'))
  ) {
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return {
    app,
    getLastCronSummary: () => lastCronSummary,
    setLastCronSummary: (summary) => {
      lastCronSummary = summary;
    },
    getLastMatchesSummary: () => lastMatchesSummary,
    getLastIgAutoPublishSummary: () => lastIgAutoPublishSummary,
  };
}

const isDirectExecution =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectExecution) {
  const port = Number(process.env.API_PORT || process.env.PORT || 3001);
  const { app, setLastCronSummary } = createServerApp();

  if (process.env.ENABLE_RSS_CRON !== 'false' && process.env.GEMINI_API_KEY) {
    startRssCronScheduler({
      store: defaultTransferStore,
      runImmediately: process.env.RSS_CRON_RUN_ON_BOOT === 'true',
      onRunComplete: (summary) => {
        setLastCronSummary(summary);
        console.log(
          `[RSS Cron] ${summary.ranAt} | feeds=${summary.fetchedFeeds} items=${summary.fetchedItems} inserted=${summary.inserted} updated=${summary.updated} skipped=${summary.skippedWeaker}`
        );
      },
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`[PitchPulse API] Listening on http://0.0.0.0:${port}`);
  });
}
