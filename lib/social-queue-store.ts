import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';

export type SocialPostType = 'news' | 'transfer' | 'pick';
export type SocialPostFormat = 'ig' | 'tiktok';
export type SocialPostLang = 'pl' | 'en';
export type SocialPostStatus = 'PENDING' | 'PUBLISHED' | 'FAILED' | 'SKIPPED';

export interface SocialPostQueueRecord {
  id: string;
  type: SocialPostType;
  contentType: SocialPostType;
  itemId: string;
  referenceId: string;
  title?: string;
  graphicUrl: string;
  format: SocialPostFormat;
  lang: SocialPostLang;
  caption: string;
  tiktokScript?: string;
  status: SocialPostStatus;
  igCreationId?: string | null;
  igMediaId?: string | null;
  igPermalink?: string | null;
  errorMessage?: string | null;
  publishedAt?: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface EnqueueInput {
  type: SocialPostType;
  contentType?: SocialPostType;
  itemId: string;
  referenceId?: string;
  title?: string;
  graphicUrl: string;
  format: SocialPostFormat;
  lang: SocialPostLang;
  caption: string;
  tiktokScript?: string;
  createdBy: string;
}

export interface SocialQueueStoreOptions {
  filePath?: string | null;
  initialRecords?: SocialPostQueueRecord[];
}

function normalizeStatus(raw: unknown): SocialPostStatus {
  if (raw === 'PUBLISHED' || raw === 'FAILED' || raw === 'SKIPPED') return raw;
  // Normalize both 'PENDING' and legacy 'QUEUED' into 'PENDING'
  return 'PENDING';
}

function normalizeType(raw: unknown): SocialPostType {
  if (raw === 'transfer' || raw === 'pick' || raw === 'news') return raw;
  return 'news';
}

export class SocialPostQueueStore {
  private records: SocialPostQueueRecord[] = [];
  private readonly filePath: string | null;

  constructor(options: SocialQueueStoreOptions = {}) {
    this.filePath =
      options.filePath === undefined
        ? path.resolve(process.cwd(), 'data', 'social-post-queue.json')
        : options.filePath;
    if (options.initialRecords) {
      this.records = options.initialRecords.map((r) => ({
        ...r,
        contentType: r.contentType ?? r.type,
        referenceId: r.referenceId ?? r.itemId,
      }));
    } else {
      this.load();
    }
  }

  private load(): void {
    if (!this.filePath || !fs.existsSync(this.filePath)) return;
    try {
      const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
      if (Array.isArray(parsed)) {
        this.records = parsed.map((raw) => {
          const rec = raw as Partial<SocialPostQueueRecord> & { status?: unknown };
          const createdAt =
            typeof rec.createdAt === 'string' ? rec.createdAt : new Date().toISOString();
          const resolvedType = normalizeType(rec.contentType ?? rec.type);
          const resolvedRef =
            typeof rec.referenceId === 'string' && rec.referenceId.trim()
              ? rec.referenceId.trim()
              : typeof rec.itemId === 'string' && rec.itemId.trim()
                ? rec.itemId.trim()
                : 'unknown';

          return {
            id: typeof rec.id === 'string' ? rec.id : `sq-${randomBytes(4).toString('hex')}`,
            type: resolvedType,
            contentType: resolvedType,
            itemId: resolvedRef,
            referenceId: resolvedRef,
            title: typeof rec.title === 'string' ? rec.title : undefined,
            graphicUrl: typeof rec.graphicUrl === 'string' ? rec.graphicUrl : '',
            format: rec.format === 'tiktok' ? 'tiktok' : 'ig',
            lang: rec.lang === 'en' ? 'en' : 'pl',
            caption: typeof rec.caption === 'string' ? rec.caption : '',
            tiktokScript:
              typeof rec.tiktokScript === 'string' ? rec.tiktokScript : undefined,
            status: normalizeStatus(rec.status),
            igCreationId: rec.igCreationId ?? null,
            igMediaId: rec.igMediaId ?? null,
            igPermalink: rec.igPermalink ?? null,
            errorMessage: rec.errorMessage ?? null,
            publishedAt: rec.publishedAt ?? null,
            createdBy: typeof rec.createdBy === 'string' ? rec.createdBy : 'admin',
            createdAt,
            updatedAt: typeof rec.updatedAt === 'string' ? rec.updatedAt : createdAt,
          };
        });
      }
    } catch {
      this.records = [];
    }
  }

  private persist(): void {
    if (!this.filePath) return;
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    const tmpPath = `${this.filePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(this.records, null, 2));
    fs.renameSync(tmpPath, this.filePath);
  }

  public seedIfEmpty(seeds: EnqueueInput[]): void {
    if (this.records.length > 0) return;
    for (const seed of seeds) {
      this.enqueue(seed);
    }
  }

  public enqueue(input: EnqueueInput): SocialPostQueueRecord {
    const now = new Date().toISOString();
    const resolvedType = normalizeType(input.contentType ?? input.type);
    const resolvedRef = (input.referenceId ?? input.itemId).trim();

    const record: SocialPostQueueRecord = {
      ...input,
      type: resolvedType,
      contentType: resolvedType,
      itemId: resolvedRef,
      referenceId: resolvedRef,
      id: `sq-${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`,
      status: 'PENDING',
      igCreationId: null,
      igMediaId: null,
      igPermalink: null,
      errorMessage: null,
      publishedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    this.records.unshift(record);
    this.persist();
    return { ...record };
  }

  public list(filter?: {
    status?: SocialPostStatus | SocialPostStatus[];
  }): SocialPostQueueRecord[] {
    let items = this.records;
    if (filter?.status) {
      const allowed = new Set(
        Array.isArray(filter.status) ? filter.status : [filter.status]
      );
      items = items.filter((item) => allowed.has(item.status));
    }
    return items.map((item) => ({ ...item }));
  }

  public getById(id: string): SocialPostQueueRecord | null {
    const found = this.records.find((r) => r.id === id);
    return found ? { ...found } : null;
  }

  /**
   * Returns the next `PENDING` item in FIFO order (oldest pending post first).
   */
  public getNextPending(): SocialPostQueueRecord | null {
    const pending = this.records
      .filter((r) => r.status === 'PENDING')
      .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
    return pending[0] ? { ...pending[0] } : null;
  }

  /**
   * Returns the most recently published `SocialPostQueue` entries (newest first).
   */
  public getRecentPublished(limit = 2): SocialPostQueueRecord[] {
    return this.records
      .filter((r) => r.status === 'PUBLISHED')
      .sort(
        (a, b) =>
          Date.parse(b.publishedAt || b.updatedAt || b.createdAt) -
          Date.parse(a.publishedAt || a.updatedAt || a.createdAt)
      )
      .slice(0, Math.max(0, limit))
      .map((r) => ({ ...r }));
  }

  /**
   * Strictly checks whether a `referenceId` already exists with status `PUBLISHED` or `SKIPPED`
   * (or optionally `PENDING`) to guarantee zero duplicate auto-publications.
   */
  public hasUsedReference(
    referenceId: string,
    options?: { includePending?: boolean }
  ): boolean {
    const target = referenceId.trim();
    if (!target) return false;
    return this.records.some((r) => {
      const ref = r.referenceId || r.itemId;
      if (ref !== target) return false;
      if (r.status === 'PUBLISHED' || r.status === 'SKIPPED') return true;
      if (options?.includePending && r.status === 'PENDING') return true;
      return false;
    });
  }

  public updateCaption(id: string, caption: string): SocialPostQueueRecord | null {
    const idx = this.records.findIndex((r) => r.id === id);
    if (idx === -1) return null;
    this.records[idx] = {
      ...this.records[idx],
      caption,
      updatedAt: new Date().toISOString(),
    };
    this.persist();
    return { ...this.records[idx] };
  }

  public markSkipped(id: string): SocialPostQueueRecord | null {
    const idx = this.records.findIndex((r) => r.id === id);
    if (idx === -1) return null;
    this.records[idx] = {
      ...this.records[idx],
      status: 'SKIPPED',
      updatedAt: new Date().toISOString(),
    };
    this.persist();
    return { ...this.records[idx] };
  }

  public markPublished(
    id: string,
    details: {
      igCreationId?: string | null;
      igMediaId: string;
      igPermalink?: string | null;
      publishedAt?: string;
    }
  ): SocialPostQueueRecord | null {
    const idx = this.records.findIndex((r) => r.id === id);
    if (idx === -1) return null;
    const now = details.publishedAt ?? new Date().toISOString();
    this.records[idx] = {
      ...this.records[idx],
      status: 'PUBLISHED',
      igCreationId: details.igCreationId ?? null,
      igMediaId: details.igMediaId,
      igPermalink: details.igPermalink ?? null,
      errorMessage: null,
      publishedAt: now,
      updatedAt: now,
    };
    this.persist();
    return { ...this.records[idx] };
  }

  public markFailed(id: string, errorMessage: string): SocialPostQueueRecord | null {
    const idx = this.records.findIndex((r) => r.id === id);
    if (idx === -1) return null;
    this.records[idx] = {
      ...this.records[idx],
      status: 'FAILED',
      errorMessage,
      updatedAt: new Date().toISOString(),
    };
    this.persist();
    return { ...this.records[idx] };
  }

  public countByStatus(): Record<SocialPostStatus, number> {
    const counts: Record<SocialPostStatus, number> = {
      PENDING: 0,
      PUBLISHED: 0,
      FAILED: 0,
      SKIPPED: 0,
    };
    for (const rec of this.records) {
      counts[rec.status] += 1;
    }
    return counts;
  }
}

export const defaultSocialQueueStore = new SocialPostQueueStore();
