import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { FormResult, LeagueId } from '../src/types/portal';

export const MATCH_ANALYSIS_CACHE_TTL_MS = 10 * 60 * 60 * 1000; // 10 hours

export type SupportedCompetitionCode = 'PL' | 'PD' | 'BL1' | 'SA' | 'FL1' | 'CL';

export interface TeamFormStats {
  teamId?: number;
  teamName: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  avgGoalsScored: number;
  avgGoalsConceded: number;
  pointsPerGame: number;
  last5: FormResult[];
}

export interface MatchOddsSnapshot {
  home: number | null;
  draw: number | null;
  away: number | null;
  over25: number | null;
  under25: number | null;
  bookmakerCount: number;
  source: string;
  matchedConfidence: number;
  fetchedAt: string;
}

export type MatchAnalysisMode =
  | 'hybrid_odds_ai'
  | 'stats_only_ai'
  | 'hybrid_odds_statistical'
  | 'stats_only_statistical';

export interface MatchAnalysisRecord {
  id: string;
  matchExternalId: string;
  competitionCode: SupportedCompetitionCode;
  leagueId: Exclude<LeagueId, 'all'>;
  homeTeam: string;
  awayTeam: string;
  homeClubId?: string;
  awayClubId?: string;
  kickoffAt: string;
  homeForm: FormResult[];
  awayForm: FormResult[];
  homeStats: TeamFormStats;
  awayStats: TeamFormStats;
  odds: MatchOddsSnapshot | null;
  oddsAvailable: boolean;
  probabilities: {
    home: number;
    draw: number;
    away: number;
  };
  keyStatBadgePl: string;
  keyStatBadgeEn: string;
  keyStatsPl: string[];
  keyStatsEn: string[];
  recommendedPickPl: string;
  recommendedPickEn: string;
  confidence: 1 | 2 | 3 | 4 | 5;
  rationalePl: string;
  rationaleEn: string;
  statsSummaryPl: string;
  statsSummaryEn: string;
  valueScore: number;
  igCaptionPl: string;
  igCaptionEn: string;
  tiktokScriptPl: string;
  tiktokScriptEn: string;
  isTopPick: boolean;
  isPickOfDay?: boolean;
  analysisMode: MatchAnalysisMode;
  analyzedAt: string;
  createdAt: string;
  updatedAt: string;
}

export type SystemLogLevel = 'INFO' | 'WARN' | 'ERROR';

export type SystemLogCategory =
  | 'SPORTS_DATA'
  | 'FOOTBALL_DATA'
  | 'ODDS_API'
  | 'AI_ANALYSIS'
  | 'CRON'
  | 'RSS'
  | 'INSTAGRAM'
  | 'ADMIN';

export interface SystemLogEntry {
  id: string;
  level: SystemLogLevel;
  category: SystemLogCategory;
  message: string;
  meta?: Record<string, unknown>;
  createdAt: string;
}

export interface MatchStoreOptions {
  analysesFilePath?: string;
  logsFilePath?: string;
  inMemory?: boolean;
  initialAnalyses?: MatchAnalysisRecord[];
  initialLogs?: SystemLogEntry[];
  maxLogs?: number;
}

function createSlugId(prefix: string, seed: string): string {
  const clean = seed
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
  const hash = crypto.randomBytes(3).toString('hex');
  return `${prefix}-${clean || 'item'}-${hash}`;
}

export class MatchAnalysisStore {
  private readonly analysesFilePath: string | null;
  private readonly logsFilePath: string | null;
  private readonly maxLogs: number;
  private analyses: MatchAnalysisRecord[] = [];
  private logs: SystemLogEntry[] = [];

  constructor(options?: MatchStoreOptions) {
    this.analysesFilePath = options?.inMemory
      ? null
      : (options?.analysesFilePath ??
        path.resolve(process.cwd(), 'data/match-analyses.json'));
    this.logsFilePath = options?.inMemory
      ? null
      : (options?.logsFilePath ?? path.resolve(process.cwd(), 'data/system-logs.json'));
    this.maxLogs = options?.maxLogs ?? 500;

    if (options?.initialAnalyses) {
      this.analyses = options.initialAnalyses.map((a) => ({ ...a }));
    } else if (this.analysesFilePath) {
      this.loadAnalyses();
    }

    if (options?.initialLogs) {
      this.logs = options.initialLogs.map((l) => ({ ...l }));
    } else if (this.logsFilePath) {
      this.loadLogs();
    }
  }

  private loadAnalyses(): void {
    if (!this.analysesFilePath || !fs.existsSync(this.analysesFilePath)) {
      this.analyses = [];
      return;
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(this.analysesFilePath, 'utf-8'));
      if (Array.isArray(parsed)) {
        this.analyses = parsed;
      }
    } catch {
      this.analyses = [];
    }
  }

  private loadLogs(): void {
    if (!this.logsFilePath || !fs.existsSync(this.logsFilePath)) {
      this.logs = [];
      return;
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(this.logsFilePath, 'utf-8'));
      if (Array.isArray(parsed)) {
        this.logs = parsed;
      }
    } catch {
      this.logs = [];
    }
  }

  private writeAtomic(filePath: string | null, data: unknown): void {
    if (!filePath) return;
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf-8');
    fs.renameSync(tmp, filePath);
  }

  public findByExternalId(matchExternalId: string): MatchAnalysisRecord | undefined {
    const record = this.analyses.find((a) => a.matchExternalId === matchExternalId);
    return record ? { ...record } : undefined;
  }

  /**
   * Returns true if this matchExternalId was already analyzed within the last `ttlMs`
   * (default: 10 hours). Used before calling Odds API or AI analysis to protect quota.
   */
  public isRecentlyAnalyzed(
    matchExternalId: string,
    now: Date = new Date(),
    ttlMs: number = MATCH_ANALYSIS_CACHE_TTL_MS
  ): boolean {
    const existing = this.analyses.find((a) => a.matchExternalId === matchExternalId);
    if (!existing) return false;
    const analyzedMs = Date.parse(existing.analyzedAt);
    if (!Number.isFinite(analyzedMs)) return false;
    const ageMs = now.getTime() - analyzedMs;
    return ageMs >= 0 && ageMs < ttlMs;
  }

  public upsertMatchAnalysis(
    input: Omit<MatchAnalysisRecord, 'id' | 'createdAt' | 'updatedAt'>,
    now: Date = new Date()
  ): { action: 'inserted' | 'updated'; record: MatchAnalysisRecord } {
    const nowIso = now.toISOString();
    const existingIdx = this.analyses.findIndex(
      (a) => a.matchExternalId === input.matchExternalId
    );

    if (existingIdx !== -1) {
      const existing = this.analyses[existingIdx];
      const updated: MatchAnalysisRecord = {
        ...input,
        id: existing.id,
        createdAt: existing.createdAt,
        updatedAt: nowIso,
      };
      this.analyses[existingIdx] = updated;
      this.writeAtomic(this.analysesFilePath, this.analyses);
      return { action: 'updated', record: { ...updated } };
    }

    const inserted: MatchAnalysisRecord = {
      ...input,
      id: createSlugId('ma', `${input.homeTeam}-${input.awayTeam}`),
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    this.analyses.push(inserted);
    this.writeAtomic(this.analysesFilePath, this.analyses);
    return { action: 'inserted', record: { ...inserted } };
  }

  /**
   * Recomputes top-3 spotlight picks across upcoming matches:
   * - Resets `isTopPick = false` and `isPickOfDay = false` on all expired past matches.
   * - Ranks upcoming fixtures by combined `valueScore` (1-100) and `confidence` (1-5),
   *   marking the top 3 as `isTopPick = true` and #1 as `isPickOfDay = true`.
   */
  public refreshTopPickFlags(now: Date = new Date()): void {
    const nowMs = now.getTime();
    const compositeScore = (a: MatchAnalysisRecord): number => {
      const val = Number.isFinite(a.valueScore) ? a.valueScore : 50;
      const conf = Number.isFinite(a.confidence) ? a.confidence : 3;
      return val * 0.7 + conf * 20 * 0.3;
    };

    const upcoming = this.analyses
      .filter((a) => Date.parse(a.kickoffAt) >= nowMs)
      .sort((a, b) => {
        const diffComposite = compositeScore(b) - compositeScore(a);
        if (Math.abs(diffComposite) > 0.001) return diffComposite;
        if (b.valueScore !== a.valueScore) return b.valueScore - a.valueScore;
        if (b.confidence !== a.confidence) return b.confidence - a.confidence;
        return Date.parse(a.kickoffAt) - Date.parse(b.kickoffAt);
      });

    const topIds = new Set(upcoming.slice(0, 3).map((a) => a.matchExternalId));
    const pickOfDayId = upcoming[0]?.matchExternalId;

    this.analyses = this.analyses.map((a) => ({
      ...a,
      isTopPick: topIds.has(a.matchExternalId),
      isPickOfDay: a.matchExternalId === pickOfDayId,
    }));
    this.writeAtomic(this.analysesFilePath, this.analyses);
  }

  public listMatchAnalyses(options?: {
    competitionCode?: SupportedCompetitionCode;
    upcomingOnly?: boolean;
    now?: Date;
  }): MatchAnalysisRecord[] {
    const nowMs = (options?.now ?? new Date()).getTime();
    let list = [...this.analyses];

    if (options?.competitionCode) {
      list = list.filter((a) => a.competitionCode === options.competitionCode);
    }

    if (options?.upcomingOnly) {
      list = list.filter((a) => Date.parse(a.kickoffAt) >= nowMs - 2 * 60 * 60 * 1000);
    }

    return list
      .sort((a, b) => Date.parse(a.kickoffAt) - Date.parse(b.kickoffAt))
      .map((a) => ({ ...a }));
  }

  public count(): number {
    return this.analyses.length;
  }

  public appendSystemLog(
    entry: Omit<SystemLogEntry, 'id' | 'createdAt'>,
    now: Date = new Date()
  ): SystemLogEntry {
    const created: SystemLogEntry = {
      id: createSlugId('log', entry.category),
      level: entry.level,
      category: entry.category,
      message: entry.message,
      meta: entry.meta,
      createdAt: now.toISOString(),
    };
    this.logs.unshift(created);
    if (this.logs.length > this.maxLogs) {
      this.logs = this.logs.slice(0, this.maxLogs);
    }
    this.writeAtomic(this.logsFilePath, this.logs);
    return { ...created };
  }

  public listSystemLogs(limit = 50): SystemLogEntry[] {
    return this.logs.slice(0, Math.max(1, limit)).map((l) => ({ ...l }));
  }

  /**
   * Deletes finished `MatchAnalysis` records whose kickoff is older than `maxAgeDays` (default 14 days).
   */
  public pruneFinishedOlderThan(maxAgeDays = 14, now: Date = new Date()): number {
    const cutoffMs = now.getTime() - maxAgeDays * 24 * 60 * 60 * 1000;
    const before = this.analyses.length;
    this.analyses = this.analyses.filter((a) => {
      const kickoffMs = Date.parse(a.kickoffAt);
      return !Number.isFinite(kickoffMs) || kickoffMs >= cutoffMs;
    });
    const deleted = before - this.analyses.length;
    if (deleted > 0) {
      this.writeAtomic(this.analysesFilePath, this.analyses);
    }
    return deleted;
  }

  /**
   * Deletes `SystemLog` entries older than `maxAgeDays` (default 14 days).
   */
  public pruneSystemLogsOlderThan(maxAgeDays = 14, now: Date = new Date()): number {
    const cutoffMs = now.getTime() - maxAgeDays * 24 * 60 * 60 * 1000;
    const before = this.logs.length;
    this.logs = this.logs.filter((l) => {
      const ts = Date.parse(l.createdAt);
      return !Number.isFinite(ts) || ts >= cutoffMs;
    });
    const deleted = before - this.logs.length;
    if (deleted > 0) {
      this.writeAtomic(this.logsFilePath, this.logs);
    }
    return deleted;
  }
}

export const defaultMatchStore = new MatchAnalysisStore();
