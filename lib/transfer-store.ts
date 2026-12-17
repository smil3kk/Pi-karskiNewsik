import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildTransferDedupeKey,
  type ExtractedTransferDetails,
  type TransferStatusApi,
} from './ai-processor';
import { canonicalizeClubName, resolveClubId } from './club-matcher';

export const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export interface TransferRumorRecord extends ExtractedTransferDetails {
  id: string;
  dedupeKey: string;
  fromClubId?: string;
  toClubId?: string;
  age?: number;
  sourceName: string;
  sourceUrl: string;
  feedName?: string;
  keywords: string[];
  isSpotlight?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UpsertTransferInput extends ExtractedTransferDetails {
  age?: number;
  sourceName: string;
  sourceUrl: string;
  feedName?: string;
  keywords?: string[];
  isSpotlight?: boolean;
}

export type UpsertTransferAction = 'inserted' | 'updated' | 'skipped_weaker';

export interface UpsertTransferResult {
  action: UpsertTransferAction;
  record: TransferRumorRecord;
}

export interface TransferStoreOptions {
  filePath?: string;
  inMemory?: boolean;
  initialRecords?: TransferRumorRecord[];
}

export interface ListTransfersFilter {
  status?: 'all' | 'confirmed' | 'rumor' | TransferStatusApi;
  minReliability?: number;
  favoriteClubIds?: string[];
  favoriteClubNames?: string[];
}

function mergeKeywords(existing: string[], incoming: string[]): string[] {
  const seen = new Set<string>();
  const merged: string[] = [];
  for (const kw of [...existing, ...incoming]) {
    const cleaned = kw.trim();
    if (!cleaned) continue;
    const lower = cleaned.toLowerCase();
    if (!seen.has(lower)) {
      seen.add(lower);
      merged.push(cleaned);
    }
  }
  return merged;
}

function buildDefaultKeywords(input: UpsertTransferInput): string[] {
  return mergeKeywords(input.keywords ?? [], [
    input.playerName,
    input.fromClub,
    input.toClub,
    input.position,
  ]);
}

function createRecordId(playerName: string, toClub: string): string {
  const slug = `${playerName}-${toClub}`
    .replace(/[łŁ]/g, 'l')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 42);
  const suffix = crypto.randomBytes(3).toString('hex');
  return `tr-${slug || 'deal'}-${suffix}`;
}

export function isStrongerTransferUpdate(
  existing: Pick<TransferRumorRecord, 'reliabilityScore' | 'status'>,
  incoming: Pick<UpsertTransferInput, 'reliabilityScore' | 'status'>
): boolean {
  if (incoming.reliabilityScore > existing.reliabilityScore) {
    return true;
  }
  if (
    incoming.reliabilityScore === existing.reliabilityScore &&
    incoming.status === 'CONFIRMED' &&
    existing.status !== 'CONFIRMED'
  ) {
    return true;
  }
  return false;
}

export class TransferRumorStore {
  private readonly filePath: string | null;
  private records: TransferRumorRecord[] = [];

  constructor(options?: TransferStoreOptions) {
    this.filePath = options?.inMemory
      ? null
      : (options?.filePath ?? path.resolve(process.cwd(), 'data/transfer-rumors.json'));

    if (options?.initialRecords) {
      this.records = options.initialRecords.map((r) => ({ ...r }));
    } else if (this.filePath) {
      this.loadFromDisk();
    }
  }

  private loadFromDisk(): void {
    if (!this.filePath || !fs.existsSync(this.filePath)) {
      this.records = [];
      return;
    }
    try {
      const raw = fs.readFileSync(this.filePath, 'utf-8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        this.records = parsed;
      }
    } catch {
      this.records = [];
    }
  }

  private saveToDisk(): void {
    if (!this.filePath) return;
    const dir = path.dirname(this.filePath);
    fs.mkdirSync(dir, { recursive: true });
    const tempPath = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tempPath, JSON.stringify(this.records, null, 2), 'utf-8');
    fs.renameSync(tempPath, this.filePath);
  }

  /**
   * Finds the most recent TransferRumor matching exact normalized playerName + toClub
   * saved within the last 7 days relative to `now`.
   */
  public findRecentByPlayerAndClub(
    playerName: string,
    toClub: string,
    now: Date = new Date()
  ): TransferRumorRecord | undefined {
    const dedupeKey = buildTransferDedupeKey(playerName, toClub);
    const cutoffMs = now.getTime() - SEVEN_DAYS_MS;

    const candidates = this.records
      .filter((record) => {
        if (record.dedupeKey !== dedupeKey) return false;
        const ts = Date.parse(record.updatedAt || record.createdAt);
        return Number.isFinite(ts) && ts >= cutoffMs && ts <= now.getTime() + 60_000;
      })
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));

    return candidates[0];
  }

  /**
   * Upserts a TransferRumor record:
   * - If the exact same `playerName` + `toClub` was already saved within the last 7 days,
   *   updates its reliability score, justification, and deal details ONLY if the newer source
   *   is stronger (instead of creating duplicate clutter).
   * - Otherwise inserts a new record.
   */
  public upsertTransferRumor(
    input: UpsertTransferInput,
    now: Date = new Date()
  ): UpsertTransferResult {
    const canonicalFrom = canonicalizeClubName(input.fromClub);
    const canonicalTo = canonicalizeClubName(input.toClub);
    const dedupeKey = buildTransferDedupeKey(input.playerName, canonicalTo);
    const nowIso = now.toISOString();

    const existing = this.findRecentByPlayerAndClub(input.playerName, canonicalTo, now);

    if (existing) {
      if (!isStrongerTransferUpdate(existing, input)) {
        return {
          action: 'skipped_weaker',
          record: { ...existing },
        };
      }

      const updated: TransferRumorRecord = {
        ...existing,
        playerName: input.playerName.trim(),
        position: input.position.trim(),
        fromClub: canonicalFrom,
        toClub: canonicalTo,
        fromClubId: resolveClubId(canonicalFrom) ?? existing.fromClubId,
        toClubId: resolveClubId(canonicalTo) ?? existing.toClubId,
        feeOrStatusPl: input.feeOrStatusPl,
        feeOrStatusEn: input.feeOrStatusEn,
        status: existing.status === 'CONFIRMED' ? 'CONFIRMED' : input.status,
        reliabilityScore: input.reliabilityScore,
        aiJustificationPl: input.aiJustificationPl,
        aiJustificationEn: input.aiJustificationEn,
        igCaptionPl: input.igCaptionPl,
        igCaptionEn: input.igCaptionEn,
        tiktokScriptPl: input.tiktokScriptPl,
        tiktokScriptEn: input.tiktokScriptEn,
        sourceName: input.sourceName,
        sourceUrl: input.sourceUrl,
        feedName: input.feedName ?? existing.feedName,
        age: input.age ?? existing.age,
        keywords: mergeKeywords(existing.keywords, buildDefaultKeywords(input)),
        updatedAt: nowIso,
      };

      const idx = this.records.findIndex((r) => r.id === existing.id);
      if (idx !== -1) {
        this.records[idx] = updated;
      }
      this.saveToDisk();

      return {
        action: 'updated',
        record: { ...updated },
      };
    }

    const inserted: TransferRumorRecord = {
      id: createRecordId(input.playerName, canonicalTo),
      dedupeKey,
      playerName: input.playerName.trim(),
      position: input.position.trim(),
      age: input.age,
      fromClub: canonicalFrom,
      toClub: canonicalTo,
      fromClubId: resolveClubId(canonicalFrom),
      toClubId: resolveClubId(canonicalTo),
      feeOrStatusPl: input.feeOrStatusPl,
      feeOrStatusEn: input.feeOrStatusEn,
      status: input.status,
      reliabilityScore: input.reliabilityScore,
      aiJustificationPl: input.aiJustificationPl,
      aiJustificationEn: input.aiJustificationEn,
      igCaptionPl: input.igCaptionPl,
      igCaptionEn: input.igCaptionEn,
      tiktokScriptPl: input.tiktokScriptPl,
      tiktokScriptEn: input.tiktokScriptEn,
      sourceName: input.sourceName,
      sourceUrl: input.sourceUrl,
      feedName: input.feedName,
      keywords: buildDefaultKeywords(input),
      isSpotlight: input.isSpotlight,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    this.records.unshift(inserted);
    this.saveToDisk();

    return {
      action: 'inserted',
      record: { ...inserted },
    };
  }

  public listTransferRumors(filter?: ListTransfersFilter): TransferRumorRecord[] {
    let items = [...this.records];

    if (filter?.status && filter.status !== 'all') {
      const target = filter.status.toUpperCase();
      items = items.filter((r) => r.status === target);
    }

    if (typeof filter?.minReliability === 'number' && Number.isFinite(filter.minReliability)) {
      items = items.filter((r) => r.reliabilityScore >= filter.minReliability!);
    }

    const favIds = new Set((filter?.favoriteClubIds ?? []).map((id) => id.toLowerCase()));
    const favNames = new Set(
      (filter?.favoriteClubNames ?? []).map((name) => canonicalizeClubName(name).toLowerCase())
    );
    if (favIds.size > 0 || favNames.size > 0) {
      items = items.filter((r) => {
        const idMatch =
          (r.fromClubId && favIds.has(r.fromClubId.toLowerCase())) ||
          (r.toClubId && favIds.has(r.toClubId.toLowerCase()));
        const nameMatch =
          favNames.has(canonicalizeClubName(r.fromClub).toLowerCase()) ||
          favNames.has(canonicalizeClubName(r.toClub).toLowerCase());
        return Boolean(idMatch || nameMatch);
      });
    }

    return items
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
      .map((r) => ({ ...r }));
  }

  public count(): number {
    return this.records.length;
  }

  public seedIfEmpty(records: UpsertTransferInput[], now: Date = new Date()): number {
    if (this.records.length > 0) return 0;
    let added = 0;
    for (const item of records) {
      const result = this.upsertTransferRumor(item, now);
      if (result.action === 'inserted') added += 1;
    }
    return added;
  }

  /**
   * Deletes `TransferRumor` records older than `maxAgeDays` (default 30 days).
   */
  public pruneOlderThan(maxAgeDays = 30, now: Date = new Date()): number {
    const cutoffMs = now.getTime() - maxAgeDays * 24 * 60 * 60 * 1000;
    const before = this.records.length;
    this.records = this.records.filter((r) => {
      const ts = Date.parse(r.updatedAt || r.createdAt);
      return !Number.isFinite(ts) || ts >= cutoffMs;
    });
    const deleted = before - this.records.length;
    if (deleted > 0) {
      this.saveToDisk();
    }
    return deleted;
  }
}

export const defaultTransferStore = new TransferRumorStore();
