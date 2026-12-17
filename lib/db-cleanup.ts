import fs from 'node:fs';
import path from 'node:path';
import {
  defaultAppSettingsStore,
  type AppSettingsStore,
} from './app-settings-store';
import {
  defaultMatchStore,
  type MatchAnalysisStore,
} from './match-store';
import {
  defaultTransferStore,
  type TransferRumorStore,
} from './transfer-store';

export const ARTICLE_RETENTION_DAYS = 30;
export const TRANSFER_RETENTION_DAYS = 30;
export const FINISHED_MATCH_RETENTION_DAYS = 14;
export const SYSTEM_LOG_RETENTION_DAYS = 14;

export interface StoredArticleRecord {
  id: string;
  publishedAt?: string;
  createdAt?: string;
  updatedAt?: string;
  [key: string]: unknown;
}

export interface DatabaseCleanupOptions {
  transferStore?: TransferRumorStore;
  matchStore?: MatchAnalysisStore;
  settingsStore?: AppSettingsStore;
  /** Optional JSON file storing ingested Article records (defaults to `data/articles.json`). */
  articlesFilePath?: string | null;
  /** Optional custom callback (e.g. Prisma/PostgreSQL deleteMany) for Article cleanup. */
  pruneArticles?: (cutoffDate: Date) => Promise<number> | number;
  now?: Date;
}

export interface DatabaseCleanupSummary {
  ok: true;
  ranAt: string;
  retentionDays: {
    articles: number;
    transferRumors: number;
    finishedMatches: number;
    systemLogs: number;
  };
  deleted: {
    articles: number;
    transferRumors: number;
    finishedMatches: number;
    systemLogs: number;
    total: number;
  };
}

function pruneJsonArticlesFile(filePath: string, cutoffMs: number): number {
  if (!fs.existsSync(filePath)) return 0;
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    if (!Array.isArray(parsed)) return 0;

    const kept = (parsed as StoredArticleRecord[]).filter((article) => {
      const rawDate = article.publishedAt || article.updatedAt || article.createdAt;
      if (typeof rawDate !== 'string') return true;
      const ts = Date.parse(rawDate);
      return !Number.isFinite(ts) || ts >= cutoffMs;
    });

    const deleted = parsed.length - kept.length;
    if (deleted > 0) {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      const tmpPath = `${filePath}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(kept, null, 2));
      fs.renameSync(tmpPath, filePath);
    }
    return deleted;
  } catch {
    return 0;
  }
}

/**
 * Weekly database maintenance job (`/api/cron/cleanup`):
 * - Deletes `Article` records older than 30 days.
 * - Deletes `TransferRumor` records older than 30 days.
 * - Deletes finished `MatchAnalysis` records older than 14 days.
 * - Deletes `SystemLog` entries older than 14 days.
 */
export async function runDatabaseCleanup(
  options?: DatabaseCleanupOptions
): Promise<DatabaseCleanupSummary> {
  const transferStore = options?.transferStore ?? defaultTransferStore;
  const matchStore = options?.matchStore ?? defaultMatchStore;
  const settingsStore = options?.settingsStore ?? defaultAppSettingsStore;
  const now = options?.now ?? new Date();
  const ranAt = now.toISOString();

  const articleCutoffMs = now.getTime() - ARTICLE_RETENTION_DAYS * 24 * 60 * 60 * 1000;
  const articleCutoffDate = new Date(articleCutoffMs);

  let articlesDeleted = 0;
  if (options?.pruneArticles) {
    articlesDeleted = await options.pruneArticles(articleCutoffDate);
  } else {
    const articlesPath =
      options?.articlesFilePath === undefined
        ? path.resolve(process.cwd(), 'data', 'articles.json')
        : options.articlesFilePath;
    if (articlesPath) {
      articlesDeleted = pruneJsonArticlesFile(articlesPath, articleCutoffMs);
    }
  }

  const transferRumorsDeleted = transferStore.pruneOlderThan(
    TRANSFER_RETENTION_DAYS,
    now
  );
  const finishedMatchesDeleted = matchStore.pruneFinishedOlderThan(
    FINISHED_MATCH_RETENTION_DAYS,
    now
  );
  const systemLogsDeleted = matchStore.pruneSystemLogsOlderThan(
    SYSTEM_LOG_RETENTION_DAYS,
    now
  );

  const totalDeleted =
    articlesDeleted +
    transferRumorsDeleted +
    finishedMatchesDeleted +
    systemLogsDeleted;

  settingsStore.recordRunTimestamp('cleanup', ranAt);
  matchStore.appendSystemLog(
    {
      level: 'INFO',
      category: 'CRON',
      message: `Database cleanup finished: deleted ${totalDeleted} records (articles=${articlesDeleted}, transfers=${transferRumorsDeleted}, finishedMatches=${finishedMatchesDeleted}, systemLogs=${systemLogsDeleted}).`,
      meta: {
        articlesDeleted,
        transferRumorsDeleted,
        finishedMatchesDeleted,
        systemLogsDeleted,
      },
    },
    now
  );

  return {
    ok: true,
    ranAt,
    retentionDays: {
      articles: ARTICLE_RETENTION_DAYS,
      transferRumors: TRANSFER_RETENTION_DAYS,
      finishedMatches: FINISHED_MATCH_RETENTION_DAYS,
      systemLogs: SYSTEM_LOG_RETENTION_DAYS,
    },
    deleted: {
      articles: articlesDeleted,
      transferRumors: transferRumorsDeleted,
      finishedMatches: finishedMatchesDeleted,
      systemLogs: systemLogsDeleted,
      total: totalDeleted,
    },
  };
}
