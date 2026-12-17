import fs from 'node:fs';
import path from 'node:path';

export type PublishIntervalHours = 2 | 3 | 4 | 6;
export type AutopostLanguage = 'pl' | 'en';

export interface AppSettings {
  igAutopostEnabled: boolean;
  autopostEnabled: boolean;
  publishIntervalHours: PublishIntervalHours;
  postIntervalHours: PublishIntervalHours;
  autopostLang: AutopostLanguage;
  autopostLanguage: AutopostLanguage;
  quietHoursStart: string; // HH:MM (24h, default 23:00)
  quietHoursEnd: string;   // HH:MM (24h, default 07:00)
  quietHoursStartHour: number; // integer 0-23 (default 23)
  quietHoursEndHour: number;   // integer 0-23 (default 7)
  quietHoursTimezone: string;  // default Europe/Warsaw
  priorityClubs: string[];
  trackedClubs: string[];
  lastRssRunAt: string | null;
  lastMatchesRunAt: string | null;
  lastIgPublishRunAt: string | null;
  lastAutoPostAt: string | null;
  lastCleanupRunAt: string | null;
  updatedAt: string;
}

export interface AppSettingsPatch {
  igAutopostEnabled?: boolean;
  autopostEnabled?: boolean;
  publishIntervalHours?: PublishIntervalHours;
  postIntervalHours?: PublishIntervalHours;
  autopostLang?: AutopostLanguage;
  autopostLanguage?: AutopostLanguage;
  quietHoursStart?: string | number;
  quietHoursEnd?: string | number;
  quietHoursTimezone?: string;
  priorityClubs?: string[];
  trackedClubs?: string[];
}

export interface AppSettingsStoreOptions {
  filePath?: string | null;
  initialSettings?: Partial<AppSettings>;
}

const VALID_INTERVALS: readonly PublishIntervalHours[] = [2, 3, 4, 6];
const TIME_RE = /^([01]?\d|2[0-3]):([0-5]\d)$/;

const DEFAULT_CLUBS = [
  'Real Madrid',
  'FC Barcelona',
  'Arsenal',
  'Liverpool',
  'FC Bayern München',
  'Manchester City',
];

export const DEFAULT_APP_SETTINGS: AppSettings = {
  igAutopostEnabled: false,
  autopostEnabled: false,
  publishIntervalHours: 3,
  postIntervalHours: 3,
  autopostLang: 'pl',
  autopostLanguage: 'pl',
  quietHoursStart: '23:00',
  quietHoursEnd: '07:00',
  quietHoursStartHour: 23,
  quietHoursEndHour: 7,
  quietHoursTimezone: 'Europe/Warsaw',
  priorityClubs: [...DEFAULT_CLUBS],
  trackedClubs: [...DEFAULT_CLUBS],
  lastRssRunAt: null,
  lastMatchesRunAt: null,
  lastIgPublishRunAt: null,
  lastAutoPostAt: null,
  lastCleanupRunAt: null,
  updatedAt: new Date(0).toISOString(),
};

function sanitizeClubs(raw: unknown, fallback: string[]): string[] {
  if (!Array.isArray(raw)) return fallback;
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'string') continue;
    const trimmed = entry.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      cleaned.push(trimmed);
    }
  }
  return cleaned;
}

/**
 * Normalizes either an integer hour (`23`, `7`) or `"HH:MM"` string (`"23:00"`, `"7:30"`)
 * into canonical `"HH:MM"` format.
 */
export function normalizeQuietTime(
  value: string | number | undefined,
  fallback: string
): string {
  if (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 23) {
    return `${String(value).padStart(2, '0')}:00`;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (/^\d{1,2}$/.test(trimmed)) {
      const hour = Number(trimmed);
      if (hour >= 0 && hour <= 23) {
        return `${String(hour).padStart(2, '0')}:00`;
      }
    }
    const match = TIME_RE.exec(trimmed);
    if (match) {
      return `${String(Number(match[1])).padStart(2, '0')}:${match[2]}`;
    }
  }
  return fallback;
}

function parseMinutesOfDay(hhmm: string | number): number | null {
  if (typeof hhmm === 'number' && Number.isInteger(hhmm) && hhmm >= 0 && hhmm <= 23) {
    return hhmm * 60;
  }
  if (typeof hhmm !== 'string') return null;
  const normalized = normalizeQuietTime(hhmm, '');
  const match = TIME_RE.exec(normalized);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export interface LocalClockInfo {
  hour: number;
  minute: number;
  formatted: string;
  timeZone: string;
}

/**
 * Converts `now` into the configured IANA timezone (default `Europe/Warsaw`).
 */
export function getLocalClockInTimezone(
  now: Date = new Date(),
  timeZone: string = 'Europe/Warsaw'
): LocalClockInfo {
  const tz = timeZone || 'Europe/Warsaw';
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(now);
    const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '0') % 24;
    const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
    return {
      hour,
      minute,
      formatted: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
      timeZone: tz,
    };
  } catch {
    const hour = now.getUTCHours();
    const minute = now.getUTCMinutes();
    return {
      hour,
      minute,
      formatted: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
      timeZone: 'UTC',
    };
  }
}

export function isWithinQuietHours(settings: AppSettings, now: Date = new Date()): boolean {
  const startMin = parseMinutesOfDay(settings.quietHoursStart);
  const endMin = parseMinutesOfDay(settings.quietHoursEnd);
  if (startMin === null || endMin === null || startMin === endMin) return false;

  const local = getLocalClockInTimezone(now, settings.quietHoursTimezone || 'Europe/Warsaw');
  const currentMin = local.hour * 60 + local.minute;

  if (startMin < endMin) {
    return currentMin >= startMin && currentMin < endMin;
  }
  // Overnight window (e.g. 23:00 -> 07:00)
  return currentMin >= startMin || currentMin < endMin;
}

export type AutopostGuardSkipCode =
  | 'autopost_disabled'
  | 'quiet_hours'
  | 'interval_not_elapsed';

export interface AutopostGuardResult {
  allowed: boolean;
  skipped?: AutopostGuardSkipCode;
  localTime: LocalClockInfo;
  nextEligibleAt?: string | null;
}

/**
 * Evaluates timezone-aware autopilot publishing guardrails:
 * 1. `AppSettings.autopostEnabled` must be true.
 * 2. Local `Europe/Warsaw` clock must be outside `[quietHoursStart, quietHoursEnd)`.
 * 3. At least `postIntervalHours` must have elapsed since `lastAutoPostAt`.
 * When `force` is true (verified Admin override), all guardrails are bypassed.
 */
export function evaluateAutopostGuard(
  settings: AppSettings,
  now: Date = new Date(),
  force: boolean = false
): AutopostGuardResult {
  const localTime = getLocalClockInTimezone(
    now,
    settings.quietHoursTimezone || 'Europe/Warsaw'
  );

  if (force) {
    return { allowed: true, localTime };
  }

  const enabled = settings.autopostEnabled ?? settings.igAutopostEnabled;
  if (!enabled) {
    return { allowed: false, skipped: 'autopost_disabled', localTime };
  }

  if (isWithinQuietHours(settings, now)) {
    return { allowed: false, skipped: 'quiet_hours', localTime };
  }

  const intervalHours = settings.postIntervalHours ?? settings.publishIntervalHours ?? 3;
  const lastPostIso = settings.lastAutoPostAt ?? settings.lastIgPublishRunAt;
  if (lastPostIso) {
    const lastPostMs = Date.parse(lastPostIso);
    const intervalMs = intervalHours * 60 * 60 * 1000;
    if (Number.isFinite(lastPostMs) && now.getTime() - lastPostMs < intervalMs) {
      return {
        allowed: false,
        skipped: 'interval_not_elapsed',
        localTime,
        nextEligibleAt: new Date(lastPostMs + intervalMs).toISOString(),
      };
    }
  }

  return { allowed: true, localTime };
}

export class AppSettingsStore {
  private settings: AppSettings;
  private readonly filePath: string | null;

  constructor(options: AppSettingsStoreOptions = {}) {
    this.filePath =
      options.filePath === undefined
        ? path.resolve(process.cwd(), 'data', 'app-settings.json')
        : options.filePath;
    this.settings = this.mergeSettings(DEFAULT_APP_SETTINGS, {
      ...options.initialSettings,
      updatedAt: new Date().toISOString(),
    });
    this.load();
  }

  private load(): void {
    if (!this.filePath || !fs.existsSync(this.filePath)) return;
    try {
      const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf8')) as Partial<AppSettings>;
      if (parsed && typeof parsed === 'object') {
        this.settings = this.mergeSettings(this.settings, parsed);
      }
    } catch {
      // Keep default settings if corrupted
    }
  }

  private persist(): void {
    if (!this.filePath) return;
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    const tmpPath = `${this.filePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(this.settings, null, 2));
    fs.renameSync(tmpPath, this.filePath);
  }

  private mergeSettings(
    base: AppSettings,
    patch: Partial<AppSettings> & {
      quietHoursStart?: string | number;
      quietHoursEnd?: string | number;
    }
  ): AppSettings {
    const rawEnabled =
      typeof patch.autopostEnabled === 'boolean'
        ? patch.autopostEnabled
        : typeof patch.igAutopostEnabled === 'boolean'
          ? patch.igAutopostEnabled
          : base.autopostEnabled;

    const rawInterval = patch.postIntervalHours ?? patch.publishIntervalHours;
    const nextInterval =
      typeof rawInterval === 'number' &&
      (VALID_INTERVALS as readonly number[]).includes(rawInterval)
        ? (rawInterval as PublishIntervalHours)
        : base.publishIntervalHours;

    const rawLang = patch.autopostLanguage ?? patch.autopostLang;
    const nextLang: AutopostLanguage =
      rawLang === 'en' || rawLang === 'pl' ? rawLang : base.autopostLang;

    const nextStart = normalizeQuietTime(patch.quietHoursStart, base.quietHoursStart);
    const nextEnd = normalizeQuietTime(patch.quietHoursEnd, base.quietHoursEnd);
    const startHour = Number(nextStart.split(':')[0]);
    const endHour = Number(nextEnd.split(':')[0]);

    const nextTz =
      typeof patch.quietHoursTimezone === 'string' && patch.quietHoursTimezone.trim()
        ? patch.quietHoursTimezone.trim()
        : base.quietHoursTimezone;

    const rawClubs = patch.trackedClubs ?? patch.priorityClubs;
    const nextClubs =
      rawClubs !== undefined
        ? sanitizeClubs(rawClubs, base.priorityClubs)
        : [...base.priorityClubs];

    const nextLastAutoPost =
      patch.lastAutoPostAt !== undefined
        ? patch.lastAutoPostAt
        : patch.lastIgPublishRunAt !== undefined
          ? patch.lastIgPublishRunAt
          : base.lastAutoPostAt ?? base.lastIgPublishRunAt;

    return {
      igAutopostEnabled: rawEnabled,
      autopostEnabled: rawEnabled,
      publishIntervalHours: nextInterval,
      postIntervalHours: nextInterval,
      autopostLang: nextLang,
      autopostLanguage: nextLang,
      quietHoursStart: nextStart,
      quietHoursEnd: nextEnd,
      quietHoursStartHour: startHour,
      quietHoursEndHour: endHour,
      quietHoursTimezone: nextTz,
      priorityClubs: nextClubs,
      trackedClubs: [...nextClubs],
      lastRssRunAt:
        patch.lastRssRunAt !== undefined ? patch.lastRssRunAt : base.lastRssRunAt,
      lastMatchesRunAt:
        patch.lastMatchesRunAt !== undefined
          ? patch.lastMatchesRunAt
          : base.lastMatchesRunAt,
      lastIgPublishRunAt: nextLastAutoPost,
      lastAutoPostAt: nextLastAutoPost,
      lastCleanupRunAt:
        patch.lastCleanupRunAt !== undefined
          ? patch.lastCleanupRunAt
          : base.lastCleanupRunAt,
      updatedAt:
        typeof patch.updatedAt === 'string' ? patch.updatedAt : new Date().toISOString(),
    };
  }

  public getSettings(): AppSettings {
    return {
      ...this.settings,
      priorityClubs: [...this.settings.priorityClubs],
      trackedClubs: [...this.settings.trackedClubs],
    };
  }

  public updateSettings(patch: AppSettingsPatch): AppSettings {
    this.settings = this.mergeSettings(this.settings, {
      ...patch,
      updatedAt: new Date().toISOString(),
    });
    this.persist();
    return this.getSettings();
  }

  public recordRunTimestamp(
    kind: 'rss' | 'matches' | 'ig' | 'cleanup',
    isoTimestamp: string = new Date().toISOString()
  ): AppSettings {
    if (kind === 'rss') this.settings.lastRssRunAt = isoTimestamp;
    else if (kind === 'matches') this.settings.lastMatchesRunAt = isoTimestamp;
    else if (kind === 'cleanup') this.settings.lastCleanupRunAt = isoTimestamp;
    else {
      this.settings.lastIgPublishRunAt = isoTimestamp;
      this.settings.lastAutoPostAt = isoTimestamp;
    }
    this.settings.updatedAt = new Date().toISOString();
    this.persist();
    return this.getSettings();
  }

  public recordAutoPostAt(isoTimestamp: string = new Date().toISOString()): AppSettings {
    return this.recordRunTimestamp('ig', isoTimestamp);
  }
}

export const defaultAppSettingsStore = new AppSettingsStore();
