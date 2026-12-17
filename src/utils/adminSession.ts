import type {
  AppSettings,
  AppSettingsPatch,
} from '../../lib/app-settings-store';
import type { SystemLogEntry } from '../../lib/match-store';
import type { SocialPostQueueRecord } from '../../lib/social-queue-store';

export interface AdminAuthStatus {
  authenticated: boolean;
  passwordConfigured: boolean;
}

export interface AdminKpis {
  totalArticles: number;
  activeTransfers: number;
  upcomingMatches: number;
  totalAnalyzedMatches: number;
  postsPublishedIg: number;
  postsPendingIg: number;
  postsFailedIg: number;
  lastRssRunAt: string | null;
  lastMatchesRunAt: string | null;
  lastIgRunAt: string | null;
}

export interface AdminOverviewPayload {
  ok: boolean;
  kpis: AdminKpis;
  settings: AppSettings;
  quietHoursActive: boolean;
  pendingQueue: SocialPostQueueRecord[];
  historyQueue: SocialPostQueueRecord[];
  systemLogs: SystemLogEntry[];
}

export async function checkAdminAuthStatus(): Promise<AdminAuthStatus> {
  try {
    const res = await fetch('/api/admin/auth', {
      credentials: 'include',
    });
    if (!res.ok) return { authenticated: false, passwordConfigured: true };
    const data = (await res.json()) as Partial<AdminAuthStatus>;
    return {
      authenticated: Boolean(data.authenticated),
      passwordConfigured: data.passwordConfigured !== false,
    };
  } catch {
    return { authenticated: false, passwordConfigured: true };
  }
}

export async function loginAdmin(password: string): Promise<{
  ok: boolean;
  code?: string;
  error?: string;
}> {
  try {
    const res = await fetch('/api/admin/auth', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      code?: string;
      error?: string;
    };
    if (!res.ok || !data.ok) {
      return {
        ok: false,
        code: data.code,
        error: data.error || `HTTP ${res.status}`,
      };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function logoutAdmin(): Promise<void> {
  try {
    await fetch('/api/admin/auth', {
      method: 'DELETE',
      credentials: 'include',
    });
  } catch {
    // Ignore network errors on logout
  }
}

export async function queueInstagramPost(payload: {
  type: 'news' | 'transfer' | 'pick';
  itemId: string;
  title?: string;
  format: 'ig' | 'tiktok';
  lang: 'pl' | 'en';
  caption: string;
  tiktokScript?: string;
  graphicUrl?: string;
}): Promise<boolean> {
  try {
    const res = await fetch('/api/admin/queue', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchAdminOverview(): Promise<AdminOverviewPayload | null> {
  const res = await fetch('/api/admin/overview', {
    credentials: 'include',
  });
  if (res.status === 401) {
    throw new Error('ADMIN_UNAUTHORIZED');
  }
  if (!res.ok) return null;
  return (await res.json()) as AdminOverviewPayload;
}

export async function saveAdminSettings(patch: AppSettingsPatch): Promise<{
  ok: boolean;
  settings?: AppSettings;
  quietHoursActive?: boolean;
}> {
  const res = await fetch('/api/admin/settings', {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  if (!res.ok) return { ok: false };
  return (await res.json()) as {
    ok: boolean;
    settings?: AppSettings;
    quietHoursActive?: boolean;
  };
}

export async function updateAdminQueueItem(
  id: string,
  patch: { caption?: string; status?: 'SKIPPED' }
): Promise<{ ok: boolean; item?: SocialPostQueueRecord; error?: string }> {
  const res = await fetch(`/api/admin/queue/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    item?: SocialPostQueueRecord;
    error?: string;
  };
  return { ok: res.ok && Boolean(data.ok), item: data.item, error: data.error };
}

export async function publishAdminQueueItem(
  id: string,
  caption?: string
): Promise<{ ok: boolean; item?: SocialPostQueueRecord; error?: string }> {
  const res = await fetch(`/api/admin/queue/${encodeURIComponent(id)}/publish`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(caption ? { caption } : {}),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    item?: SocialPostQueueRecord;
    error?: string;
  };
  return {
    ok: res.ok && Boolean(data.ok),
    item: data.item,
    error: data.error,
  };
}

export async function triggerAdminAction<T = Record<string, unknown>>(
  endpoint: 'fetch-news' | 'analyze-matches' | 'publish-next-ig'
): Promise<{ ok: boolean; data?: T; error?: string; code?: string }> {
  const res = await fetch(`/api/admin/triggers/${endpoint}`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
  });
  const payload = (await res.json().catch(() => ({}))) as T & {
    ok?: boolean;
    error?: string;
    code?: string;
  };
  return {
    ok: res.ok && Boolean(payload.ok),
    data: payload,
    error: payload.error,
    code: payload.code,
  };
}
