import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  BarChart3,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Instagram,
  Loader2,
  Lock,
  LogOut,
  Moon,
  Newspaper,
  Play,
  Plus,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  SkipForward,
  Sparkles,
  Terminal,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  AutopostLanguage,
  PublishIntervalHours,
} from '../../lib/app-settings-store';
import type {
  SystemLogCategory,
  SystemLogEntry,
  SystemLogLevel,
} from '../../lib/match-store';
import type {
  SocialPostQueueRecord,
  SocialPostStatus,
} from '../../lib/social-queue-store';
import { CLUBS } from '../data/mockData';
import type { Language } from '../types/portal';
import {
  checkAdminAuthStatus,
  fetchAdminOverview,
  loginAdmin,
  logoutAdmin,
  publishAdminQueueItem,
  saveAdminSettings,
  triggerAdminAction,
  updateAdminQueueItem,
  type AdminKpis,
} from '../utils/adminSession';
import { BrandLogo } from './BrandLogo';

interface AdminPanelProps {
  lang: Language;
  onChangeLang: (lang: Language) => void;
  onBackToPortal: () => void;
  onNotify: (message: string, tone?: 'lime' | 'cyan') => void;
  onDataRefreshed?: () => void;
}

type TriggerKey = 'fetch-news' | 'analyze-matches' | 'publish-next-ig';

interface TriggerFeedback {
  ok: boolean;
  message: string;
  at: string;
}

const ADMIN_COPY = {
  pl: {
    badge: 'PANEL KONTROLNY / ADMIN',
    backToPortal: 'Powrót do portalu',
    refresh: 'Odśwież',
    logout: 'Wyloguj',
    loginTitle: 'Autoryzacja Panelu Admina',
    loginSubtitle:
      'Dostęp chroniony podpisaną sesją HttpOnly (Web Crypto HMAC-SHA256).',
    passwordLabel: 'Hasło administratora',
    passwordPlaceholder: 'Wpisz ADMIN_PASSWORD…',
    loginBtn: 'Zaloguj do /admin',
    loggingIn: 'Weryfikacja…',
    notConfiguredTitle: 'Brak zmiennej ADMIN_PASSWORD na serwerze',
    notConfiguredBody:
      'Ustaw zmienną środowiskową ADMIN_PASSWORD w pliku .env i uruchom ponownie serwer API, aby odblokować logowanie.',
    invalidPassword: 'Nieprawidłowe hasło administratora.',
    loginSuccess: 'Zalogowano do Panelu Admina!',
    loggedOut: 'Wylogowano z sesji administratora.',

    // Section 1
    sec1Title: '1. Stan Systemu i Autopilot Instagram',
    sec1Subtitle:
      'Metryki na żywo z bazy oraz harmonogram automatycznych publikacji w strefie Europe/Warsaw',
    kpiArticles: 'Łącznie artykułów',
    kpiTransfers: 'Aktywne plotki transferowe',
    kpiMatches: 'Nadchodzące mecze AI',
    kpiIgPublished: 'Opublikowane posty IG',
    kpiPendingSuffix: 'w kolejce PENDING',
    kpiAllMatchesSuffix: 'łącznie w bazie',
    lastRss: 'Ost. RSS:',
    lastMatches: 'Ost. analiza:',
    lastIg: 'Ost. IG:',
    neverRun: 'Jeszcze nie uruchamiano',
    masterToggleTitle: 'Autoposting na Instagrama',
    masterOn: 'ON',
    masterOff: 'OFF',
    masterDesc:
      'Automatycznie publikuje kolejny oczekujący plakat z kolejki zgodnie z wybranym interwałem i oknem ciszy nocnej.',
    quietHoursActiveBadge: 'CISZA NOCNA AKTYWNA',
    quietHoursStandbyBadge: 'OKNO PUBLIKACJI AKTYWNE',
    intervalLabel: 'Interwał publikacji',
    autopostLangLabel: 'Język autopostów',
    quietHoursLabel: 'Cisza nocna (Europe/Warsaw)',
    quietFrom: 'Od',
    quietTo: 'Do',
    priorityClubsLabel: 'Kluby priorytetowe (pierwszeństwo w kolejce)',
    clubInputPlaceholder: 'Dodaj klub (np. Juventus, Lech Poznań)…',
    addClubBtn: 'Dodaj',
    saveSettingsBtn: 'Zapisz ustawienia',
    savingSettings: 'Zapisywanie…',
    settingsSaved: 'Zapisano ustawienia AppSettings!',
    autopostToggledOn: 'Autoposting na Instagrama: WŁĄCZONY (ON)',
    autopostToggledOff: 'Autoposting na Instagrama: WYŁĄCZONY (OFF)',

    // Section 2
    sec2Title: '2. Ręczne Wyzwalacze Pipeline’ów',
    sec2Subtitle:
      'Jednoklikowe uruchomienie pobierania RSS + Gemini, analizy meczów i testu publikacji Meta Graph API',
    trigNewsBtn: 'Pobierz newsy teraz',
    trigNewsDesc: 'Uruchamia kanały RSS i ekstrakcję transferów Gemini AI.',
    trigMatchesBtn: 'Analizuj mecze teraz',
    trigMatchesDesc:
      'Pobiera terminarze Football-Data, kursy The Odds API i wylicza Typy AI.',
    trigIgBtn: 'Opublikuj kolejny post na IG',
    trigIgDesc:
      'Natychmiast wysyła pierwszy post PENDING z kolejki do Meta Instagram Graph API.',
    running: 'Wykonywanie…',

    // Section 3
    sec3Title: '3. Kolejka Publikacji Instagram (SocialPostQueue)',
    sec3Subtitle:
      'Oczekujące posty PENDING z podglądem wygenerowanej grafiki PNG (@vercel/og) i edycją opisu',
    queueEmpty:
      'Brak oczekujących postów PENDING. Dodaj post z dowolnej karty w Studio IG/TT!',
    openFullPng: 'Otwórz pełny PNG',
    captionLabel: 'Opis posta Instagram',
    charsLabel: 'znaków',
    publishNowBtn: 'Opublikuj teraz',
    publishingBtn: 'Publikowanie…',
    saveEditBtn: 'Zapisz zmiany',
    savingEditBtn: 'Zapisywanie…',
    skipBtn: 'Pomiń',
    captionSavedToast: 'Zapisano zaktualizowany opis w kolejce!',
    postSkippedToast: 'Pominięto post w kolejce.',
    postPublishedToast: 'Opublikowano post na Instagramie!',
    typeNews: 'NEWS',
    typeTransfer: 'TRANSFER',
    typePick: 'TYP AI',

    // Section 4
    sec4Title: '4. Historia Publikacji i Logi Systemowe',
    sec4Subtitle:
      'Pełny audyt wysłanych / odrzuconych postów (wraz z dokładnymi błędami Meta Graph API) oraz wpisy SystemLog',
    historyTabTitle: 'Historia publikacji IG',
    logsTabTitle: 'Logi systemowe (SystemLog)',
    filterAll: 'Wszystkie',
    colPost: 'Post i grafika',
    colStatus: 'Status',
    colTime: 'Czas',
    colMetaResult: 'Szczegóły / Komunikat Meta API',
    noHistory: 'Brak wpisów w historii dla wybranego filtra.',
    noLogs: 'Brak logów systemowych dla wybranego filtra.',
    viewOnIg: 'Zobacz na IG',
    skippedNote: 'Pominięto ręcznie przez administratora.',
    categoryAll: 'Wszystkie kategorie',
  },
  en: {
    badge: 'ADMIN CONTROL PANEL',
    backToPortal: 'Back to Portal',
    refresh: 'Refresh',
    logout: 'Log Out',
    loginTitle: 'Admin Control Panel Sign-In',
    loginSubtitle:
      'Protected by a signed HttpOnly session cookie (Web Crypto HMAC-SHA256).',
    passwordLabel: 'Administrator Password',
    passwordPlaceholder: 'Enter ADMIN_PASSWORD…',
    loginBtn: 'Sign in to /admin',
    loggingIn: 'Verifying…',
    notConfiguredTitle: 'ADMIN_PASSWORD is not configured on the server',
    notConfiguredBody:
      'Set the ADMIN_PASSWORD environment variable in .env and restart the API server to enable sign-in.',
    invalidPassword: 'Invalid administrator password.',
    loginSuccess: 'Signed in to Admin Control Panel!',
    loggedOut: 'Signed out of admin session.',

    // Section 1
    sec1Title: '1. System Health & Autopilot Controls',
    sec1Subtitle:
      'Live database KPIs and automated Instagram publishing schedule (Europe/Warsaw)',
    kpiArticles: 'Total Articles',
    kpiTransfers: 'Active Transfer Rumors',
    kpiMatches: 'Upcoming Analyzed Matches',
    kpiIgPublished: 'Posts Published to IG',
    kpiPendingSuffix: 'PENDING in queue',
    kpiAllMatchesSuffix: 'total stored',
    lastRss: 'Last RSS:',
    lastMatches: 'Last Matches:',
    lastIg: 'Last IG:',
    neverRun: 'Never executed',
    masterToggleTitle: 'Autoposting na Instagrama',
    masterOn: 'ON',
    masterOff: 'OFF',
    masterDesc:
      'Automatically publishes the next PENDING poster from the queue according to your interval and quiet hours window.',
    quietHoursActiveBadge: 'QUIET HOURS ACTIVE',
    quietHoursStandbyBadge: 'PUBLISHING WINDOW ACTIVE',
    intervalLabel: 'Publishing interval',
    autopostLangLabel: 'Autopost language',
    quietHoursLabel: 'Quiet Hours (Europe/Warsaw)',
    quietFrom: 'From',
    quietTo: 'To',
    priorityClubsLabel: 'Priority clubs (queue boost)',
    clubInputPlaceholder: 'Add club (e.g. Juventus, Chelsea)…',
    addClubBtn: 'Add',
    saveSettingsBtn: 'Save Settings',
    savingSettings: 'Saving…',
    settingsSaved: 'AppSettings saved!',
    autopostToggledOn: 'Instagram Autoposting: ENABLED (ON)',
    autopostToggledOff: 'Instagram Autoposting: DISABLED (OFF)',

    // Section 2
    sec2Title: '2. Manual Trigger Controls',
    sec2Subtitle:
      'One-click execution for RSS + Gemini ingestion, match analytics, and live Meta Graph API publish test',
    trigNewsBtn: 'Fetch News Now',
    trigNewsDesc: 'Runs RSS feeds and Gemini AI structured transfer extraction.',
    trigMatchesBtn: 'Analyze Matches Now',
    trigMatchesDesc:
      'Fetches Football-Data fixtures, The Odds API markets, and computes AI Picks.',
    trigIgBtn: 'Publish Next IG Post Now',
    trigIgDesc:
      'Immediately dispatches the oldest PENDING post to Meta Instagram Graph API.',
    running: 'Running…',

    // Section 3
    sec3Title: '3. Instagram Publishing Queue (SocialPostQueue)',
    sec3Subtitle:
      'PENDING posts with live @vercel/og PNG previews and inline caption editing',
    queueEmpty:
      'No PENDING posts in the queue. Queue a poster from any card via IG/TT Studio!',
    openFullPng: 'Open full PNG',
    captionLabel: 'Instagram Post Caption',
    charsLabel: 'characters',
    publishNowBtn: 'Publish Now',
    publishingBtn: 'Publishing…',
    saveEditBtn: 'Save Edit',
    savingEditBtn: 'Saving…',
    skipBtn: 'Skip',
    captionSavedToast: 'Updated queue caption saved!',
    postSkippedToast: 'Queue item skipped.',
    postPublishedToast: 'Post published to Instagram!',
    typeNews: 'NEWS',
    typeTransfer: 'TRANSFER',
    typePick: 'AI PICK',

    // Section 4
    sec4Title: '4. Publishing History & System Logs',
    sec4Subtitle:
      'Filterable audit trail of PUBLISHED / FAILED Instagram posts (with exact Meta API errors) and SystemLog entries',
    historyTabTitle: 'Instagram Publishing History',
    logsTabTitle: 'System Logs (SystemLog)',
    filterAll: 'All',
    colPost: 'Post & Graphic',
    colStatus: 'Status',
    colTime: 'Timestamp',
    colMetaResult: 'Details / Meta API Response',
    noHistory: 'No publishing history entries match the selected filter.',
    noLogs: 'No system logs match the selected filter.',
    viewOnIg: 'View on IG',
    skippedNote: 'Manually skipped by admin.',
    categoryAll: 'All categories',
  },
} as const;

const INTERVAL_OPTIONS: PublishIntervalHours[] = [2, 3, 4, 6];
const LOG_CATEGORIES: ('ALL' | SystemLogCategory)[] = [
  'ALL',
  'INSTAGRAM',
  'RSS',
  'SPORTS_DATA',
  'FOOTBALL_DATA',
  'ODDS_API',
  'AI_ANALYSIS',
  'ADMIN',
  'CRON',
];

function formatTimestamp(iso: string | null | undefined, lang: Language, fallback: string): string {
  if (!iso) return fallback;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return fallback;
  try {
    return new Intl.DateTimeFormat(lang === 'pl' ? 'pl-PL' : 'en-GB', {
      timeZone: 'Europe/Warsaw',
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleString();
  }
}

function QueueThumbnail({ src, alt }: { src: string; alt: string }) {
  const [loaded, setLoaded] = useState(false);
  const [errored, setErrored] = useState(false);

  useEffect(() => {
    setLoaded(false);
    setErrored(false);
  }, [src]);

  return (
    <div className="relative w-full aspect-[4/5] rounded-xl overflow-hidden bg-[#07090E] border border-white/15">
      {!errored && (
        <img
          src={src}
          alt={alt}
          onLoad={() => setLoaded(true)}
          onError={() => setErrored(true)}
          className={`w-full h-full object-cover transition-opacity duration-300 ${
            loaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
      {!loaded && !errored && (
        <div className="absolute inset-0 bg-[#111520] overflow-hidden flex items-center justify-center">
          <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.4s_infinite] bg-gradient-to-r from-transparent via-white/10 to-transparent" />
          <Loader2 className="w-5 h-5 animate-spin text-[#C6FF00]" aria-hidden="true" />
        </div>
      )}
      {errored && (
        <div className="absolute inset-0 flex items-center justify-center p-2 text-center text-[11px] text-slate-400">
          PNG unavailable
        </div>
      )}
    </div>
  );
}

export function AdminPanel({
  lang,
  onChangeLang,
  onBackToPortal,
  onNotify,
  onDataRefreshed,
}: AdminPanelProps) {
  const c = ADMIN_COPY[lang];

  const [authChecking, setAuthChecking] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [passwordConfigured, setPasswordConfigured] = useState(true);
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const [loadingOverview, setLoadingOverview] = useState(false);
  const [kpis, setKpis] = useState<AdminKpis | null>(null);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [quietHoursActive, setQuietHoursActive] = useState(false);
  const [pendingQueue, setPendingQueue] = useState<SocialPostQueueRecord[]>([]);
  const [historyQueue, setHistoryQueue] = useState<SocialPostQueueRecord[]>([]);
  const [systemLogs, setSystemLogs] = useState<SystemLogEntry[]>([]);

  // Settings form state
  const [draftInterval, setDraftInterval] = useState<PublishIntervalHours>(3);
  const [draftAutopostLang, setDraftAutopostLang] = useState<AutopostLanguage>('pl');
  const [draftQuietStart, setDraftQuietStart] = useState('23:00');
  const [draftQuietEnd, setDraftQuietEnd] = useState('07:00');
  const [draftPriorityClubs, setDraftPriorityClubs] = useState<string[]>([]);
  const [newClubInput, setNewClubInput] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);
  const [togglingMaster, setTogglingMaster] = useState(false);

  // Manual triggers state
  const [runningTrigger, setRunningTrigger] = useState<TriggerKey | null>(null);
  const [triggerResults, setTriggerResults] = useState<
    Partial<Record<TriggerKey, TriggerFeedback>>
  >({});

  // Queue editing & per-item action state
  const [captionDrafts, setCaptionDrafts] = useState<Record<string, string>>({});
  const [queueBusyId, setQueueBusyId] = useState<string | null>(null);
  const [queueBusyAction, setQueueBusyAction] = useState<
    'publish' | 'save' | 'skip' | null
  >(null);

  // Section 4 filters
  const [historyFilter, setHistoryFilter] = useState<'ALL' | SocialPostStatus>('ALL');
  const [logLevelFilter, setLogLevelFilter] = useState<'ALL' | SystemLogLevel>('ALL');
  const [logCategoryFilter, setLogCategoryFilter] = useState<'ALL' | SystemLogCategory>('ALL');

  const syncSettingsToDraft = useCallback((s: AppSettings) => {
    setDraftInterval(s.publishIntervalHours);
    setDraftAutopostLang(s.autopostLang);
    setDraftQuietStart(s.quietHoursStart);
    setDraftQuietEnd(s.quietHoursEnd);
    setDraftPriorityClubs(s.priorityClubs);
  }, []);

  const loadDashboard = useCallback(
    async (syncDraft = false) => {
      setLoadingOverview(true);
      try {
        const data = await fetchAdminOverview();
        if (!data) return;
        setKpis(data.kpis);
        setSettings(data.settings);
        setQuietHoursActive(data.quietHoursActive);
        setPendingQueue(data.pendingQueue);
        setHistoryQueue(data.historyQueue);
        setSystemLogs(data.systemLogs);
        if (syncDraft) {
          syncSettingsToDraft(data.settings);
        }
        setCaptionDrafts((prev) => {
          const next: Record<string, string> = {};
          for (const item of data.pendingQueue) {
            next[item.id] = prev[item.id] ?? item.caption;
          }
          return next;
        });
      } catch (err) {
        if (err instanceof Error && err.message === 'ADMIN_UNAUTHORIZED') {
          setAuthenticated(false);
        }
      } finally {
        setLoadingOverview(false);
      }
    },
    [syncSettingsToDraft]
  );

  useEffect(() => {
    let cancelled = false;
    checkAdminAuthStatus().then((status) => {
      if (cancelled) return;
      setAuthenticated(status.authenticated);
      setPasswordConfigured(status.passwordConfigured);
      setAuthChecking(false);
      if (status.authenticated) {
        loadDashboard(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [loadDashboard]);

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!passwordInput.trim() || loginBusy) return;
    setLoginBusy(true);
    setLoginError(null);
    const res = await loginAdmin(passwordInput);
    setLoginBusy(false);

    if (!res.ok) {
      if (res.code === 'ADMIN_PASSWORD_NOT_CONFIGURED') {
        setPasswordConfigured(false);
        setLoginError(c.notConfiguredTitle);
      } else {
        setLoginError(c.invalidPassword);
      }
      return;
    }

    setPasswordInput('');
    setAuthenticated(true);
    onNotify(c.loginSuccess, 'lime');
    loadDashboard(true);
  };

  const handleLogout = async () => {
    await logoutAdmin();
    setAuthenticated(false);
    onNotify(c.loggedOut, 'cyan');
  };

  const handleToggleMasterAutopost = async () => {
    if (!settings || togglingMaster) return;
    const nextEnabled = !settings.igAutopostEnabled;
    setTogglingMaster(true);
    const res = await saveAdminSettings({ igAutopostEnabled: nextEnabled });
    setTogglingMaster(false);
    if (res.ok && res.settings) {
      setSettings(res.settings);
      if (typeof res.quietHoursActive === 'boolean') {
        setQuietHoursActive(res.quietHoursActive);
      }
      onNotify(nextEnabled ? c.autopostToggledOn : c.autopostToggledOff, nextEnabled ? 'lime' : 'cyan');
      loadDashboard(false);
    }
  };

  const handleAddPriorityClub = (clubName?: string) => {
    const candidate = (clubName ?? newClubInput).trim();
    if (!candidate) return;
    if (
      !draftPriorityClubs.some(
        (existing) => existing.toLowerCase() === candidate.toLowerCase()
      )
    ) {
      setDraftPriorityClubs((prev) => [...prev, candidate]);
    }
    if (!clubName) setNewClubInput('');
  };

  const handleRemovePriorityClub = (clubName: string) => {
    setDraftPriorityClubs((prev) => prev.filter((item) => item !== clubName));
  };

  const handleSaveSettingsForm = async (e: FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    const res = await saveAdminSettings({
      publishIntervalHours: draftInterval,
      autopostLang: draftAutopostLang,
      quietHoursStart: draftQuietStart,
      quietHoursEnd: draftQuietEnd,
      priorityClubs: draftPriorityClubs,
    });
    setSavingSettings(false);
    if (res.ok && res.settings) {
      setSettings(res.settings);
      if (typeof res.quietHoursActive === 'boolean') {
        setQuietHoursActive(res.quietHoursActive);
      }
      syncSettingsToDraft(res.settings);
      onNotify(c.settingsSaved, 'lime');
      loadDashboard(false);
    }
  };

  const handleManualTrigger = async (key: TriggerKey) => {
    if (runningTrigger) return;
    setRunningTrigger(key);

    const res = await triggerAdminAction<Record<string, unknown>>(key);
    const nowLabel = formatTimestamp(new Date().toISOString(), lang, '');

    let message = '';
    if (key === 'fetch-news') {
      const summary = res.data?.summary as
        | {
            fetchedFeeds?: number;
            fetchedItems?: number;
            inserted?: number;
            updated?: number;
          }
        | undefined;
      message = res.ok && summary
        ? lang === 'pl'
          ? `Pobrano ${summary.fetchedItems ?? 0} newsów z ${summary.fetchedFeeds ?? 0} źródeł · nowe transfery: +${summary.inserted ?? 0}, zaktualizowane: ${summary.updated ?? 0}.`
          : `Fetched ${summary.fetchedItems ?? 0} items across ${summary.fetchedFeeds ?? 0} feeds · +${summary.inserted ?? 0} new transfers, ${summary.updated ?? 0} updated.`
        : res.error || 'RSS error';
    } else if (key === 'analyze-matches') {
      const summary = res.data?.summary as
        | {
            upcomingFound?: number;
            analyzedCount?: number;
            skippedCached?: number;
            oddsMatchedCount?: number;
          }
        | undefined;
      message = summary
        ? lang === 'pl'
          ? `Mecze 48h: ${summary.upcomingFound ?? 0} · przeanalizowano AI: ${summary.analyzedCount ?? 0} · cache 10h: ${summary.skippedCached ?? 0} · kursy: ${summary.oddsMatchedCount ?? 0}.`
          : `48h fixtures: ${summary.upcomingFound ?? 0} · newly analyzed: ${summary.analyzedCount ?? 0} · 10h cache: ${summary.skippedCached ?? 0} · odds matched: ${summary.oddsMatchedCount ?? 0}.`
        : res.error || 'Matches error';
    } else {
      const pubItem = res.data?.item as SocialPostQueueRecord | undefined;
      if (res.ok && pubItem) {
        message =
          lang === 'pl'
            ? `Opublikowano post ${pubItem.id} (IG Media ID: ${pubItem.igMediaId ?? 'OK'}).`
            : `Published post ${pubItem.id} (IG Media ID: ${pubItem.igMediaId ?? 'OK'}).`;
      } else {
        message = res.error || (lang === 'pl' ? 'Błąd publikacji IG.' : 'IG publish failed.');
      }
    }

    setTriggerResults((prev) => ({
      ...prev,
      [key]: {
        ok: res.ok,
        message,
        at: nowLabel,
      },
    }));
    setRunningTrigger(null);
    onNotify(message, res.ok ? 'lime' : 'cyan');
    await loadDashboard(false);
    onDataRefreshed?.();
  };

  const handleSaveQueueCaption = async (item: SocialPostQueueRecord) => {
    const caption = (captionDrafts[item.id] ?? item.caption).trim();
    if (!caption) return;
    setQueueBusyId(item.id);
    setQueueBusyAction('save');
    const res = await updateAdminQueueItem(item.id, { caption });
    setQueueBusyId(null);
    setQueueBusyAction(null);
    if (res.ok) {
      onNotify(c.captionSavedToast, 'lime');
      loadDashboard(false);
    }
  };

  const handleSkipQueueItem = async (item: SocialPostQueueRecord) => {
    setQueueBusyId(item.id);
    setQueueBusyAction('skip');
    const res = await updateAdminQueueItem(item.id, { status: 'SKIPPED' });
    setQueueBusyId(null);
    setQueueBusyAction(null);
    if (res.ok) {
      onNotify(c.postSkippedToast, 'cyan');
      loadDashboard(false);
    }
  };

  const handlePublishQueueItem = async (item: SocialPostQueueRecord) => {
    const caption = (captionDrafts[item.id] ?? item.caption).trim();
    setQueueBusyId(item.id);
    setQueueBusyAction('publish');
    const res = await publishAdminQueueItem(item.id, caption);
    setQueueBusyId(null);
    setQueueBusyAction(null);
    if (res.ok) {
      onNotify(c.postPublishedToast, 'lime');
    } else {
      onNotify(res.error || 'Instagram API error', 'cyan');
    }
    loadDashboard(false);
  };

  const filteredHistory = useMemo(() => {
    if (historyFilter === 'ALL') return historyQueue;
    return historyQueue.filter((item) => item.status === historyFilter);
  }, [historyQueue, historyFilter]);

  const filteredLogs = useMemo(() => {
    return systemLogs.filter((entry) => {
      if (logLevelFilter !== 'ALL' && entry.level !== logLevelFilter) return false;
      if (logCategoryFilter !== 'ALL' && entry.category !== logCategoryFilter) return false;
      return true;
    });
  }, [systemLogs, logLevelFilter, logCategoryFilter]);

  const suggestedClubs = useMemo(() => {
    const chosen = new Set(draftPriorityClubs.map((n) => n.toLowerCase()));
    return CLUBS.filter((club) => !chosen.has(club.name.toLowerCase())).slice(0, 8);
  }, [draftPriorityClubs]);

  const renderTypeBadge = (type: SocialPostQueueRecord['type']) => {
    if (type === 'transfer') {
      return (
        <span className="px-2 py-0.5 rounded bg-amber-400/15 border border-amber-400/40 text-amber-300 font-mono-num text-[10px] font-bold uppercase">
          {c.typeTransfer}
        </span>
      );
    }
    if (type === 'pick') {
      return (
        <span className="px-2 py-0.5 rounded bg-[#00E5FF]/15 border border-[#00E5FF]/40 text-[#00E5FF] font-mono-num text-[10px] font-bold uppercase">
          {c.typePick}
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded bg-[#C6FF00]/15 border border-[#C6FF00]/40 text-[#C6FF00] font-mono-num text-[10px] font-bold uppercase">
        {c.typeNews}
      </span>
    );
  };

  return (
    <div className="min-h-screen bg-[#07090E] text-slate-100 flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-40 w-full bg-[#07090E]/90 backdrop-blur-xl border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBackToPortal}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-xs font-semibold text-slate-200 transition-colors cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#C6FF00]" aria-hidden="true" />
              <span className="hidden sm:inline">{c.backToPortal}</span>
            </button>
            <div className="hidden sm:block h-5 w-px bg-white/10" aria-hidden="true" />
            <BrandLogo compact />
            <span className="px-2.5 py-0.5 rounded-md bg-[#C6FF00]/15 border border-[#C6FF00]/40 font-mono-num text-[11px] font-bold text-[#C6FF00] tracking-wider truncate">
              {c.badge}
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* PL | EN Language Switcher */}
            <div
              role="group"
              aria-label="Language"
              className="inline-flex items-center p-0.5 rounded-lg bg-[#111520] border border-white/10"
            >
              <button
                type="button"
                onClick={() => onChangeLang('pl')}
                aria-pressed={lang === 'pl'}
                className={`px-2.5 py-1 rounded-md font-mono-num text-xs font-bold cursor-pointer ${
                  lang === 'pl'
                    ? 'bg-[#C6FF00] text-[#07090E]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                PL
              </button>
              <button
                type="button"
                onClick={() => onChangeLang('en')}
                aria-pressed={lang === 'en'}
                className={`px-2.5 py-1 rounded-md font-mono-num text-xs font-bold cursor-pointer ${
                  lang === 'en'
                    ? 'bg-[#C6FF00] text-[#07090E]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                EN
              </button>
            </div>

            {authenticated && (
              <>
                <button
                  type="button"
                  onClick={() => loadDashboard(false)}
                  disabled={loadingOverview}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-xs font-semibold text-slate-200 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 text-[#00E5FF] ${
                      loadingOverview ? 'animate-spin' : ''
                    }`}
                    aria-hidden="true"
                  />
                  <span className="hidden sm:inline">{c.refresh}</span>
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FF3B30]/15 hover:bg-[#FF3B30]/25 border border-[#FF3B30]/40 text-xs font-semibold text-red-200 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">{c.logout}</span>
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Initial Session Check Spinner */}
      {authChecking ? (
        <div className="flex-1 flex items-center justify-center p-8">
          <Loader2 className="w-8 h-8 animate-spin text-[#C6FF00]" />
        </div>
      ) : !authenticated ? (
        /* Password-Protected Login View */
        <main className="flex-1 flex items-center justify-center px-4 py-12">
          <div className="w-full max-w-md rounded-2xl bg-[#111520] border border-white/15 p-6 sm:p-8 shadow-2xl space-y-6">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-[#C6FF00]/15 border border-[#C6FF00]/40 flex items-center justify-center text-[#C6FF00] shrink-0">
                <Lock className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h1 className="font-display font-extrabold uppercase text-2xl text-white leading-none">
                  {c.loginTitle}
                </h1>
                <p className="text-xs text-slate-400 mt-1">{c.loginSubtitle}</p>
              </div>
            </div>

            {!passwordConfigured && (
              <div
                role="alert"
                className="rounded-xl bg-amber-500/10 border border-amber-400/40 p-3.5 text-xs text-amber-200 space-y-1"
              >
                <div className="font-bold flex items-center gap-1.5 text-amber-300">
                  <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{c.notConfiguredTitle}</span>
                </div>
                <p className="text-amber-200/80 leading-relaxed">
                  {c.notConfiguredBody}
                </p>
              </div>
            )}

            {loginError && (
              <div
                role="alert"
                className="rounded-xl bg-[#FF3B30]/15 border border-[#FF3B30]/40 px-3.5 py-2.5 text-xs font-semibold text-red-200"
              >
                {loginError}
              </div>
            )}

            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="admin-password-input"
                  className="block text-xs font-semibold text-slate-300 uppercase tracking-wider"
                >
                  {c.passwordLabel}
                </label>
                <div className="relative">
                  <input
                    id="admin-password-input"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder={c.passwordPlaceholder}
                    className="w-full rounded-xl bg-[#07090E] border border-white/15 px-3.5 py-3 pr-10 text-sm text-white placeholder:text-slate-500 focus:border-[#C6FF00] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-white cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loginBusy || !passwordInput.trim()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#C6FF00] hover:bg-[#d6ff3d] disabled:opacity-50 text-xs font-extrabold uppercase tracking-wider text-[#07090E] transition-colors cursor-pointer shadow-[0_0_24px_-8px_rgba(198,255,0,0.75)]"
              >
                {loginBusy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{c.loggingIn}</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    <span>{c.loginBtn}</span>
                  </>
                )}
              </button>
            </form>
          </div>
        </main>
      ) : (
        /* Authenticated 4-Section Admin Control Panel */
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-7 space-y-8">
          {/* ==============================================================
              SECTION 1: SYSTEM HEALTH & AUTOPILOT CONTROLS
             ============================================================== */}
          <section
            aria-labelledby="admin-sec-1"
            className="rounded-2xl bg-[#111520] border border-white/10 p-5 sm:p-7 space-y-6"
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2
                  id="admin-sec-1"
                  className="font-display font-extrabold uppercase text-2xl sm:text-3xl text-white tracking-tight flex items-center gap-2.5"
                >
                  <Activity className="w-6 h-6 text-[#C6FF00]" aria-hidden="true" />
                  <span>{c.sec1Title}</span>
                </h2>
                <p className="text-xs sm:text-sm text-slate-400 mt-1">
                  {c.sec1Subtitle}
                </p>
              </div>

              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-mono-num text-[11px] font-bold border ${
                  quietHoursActive
                    ? 'bg-amber-400/10 border-amber-400/40 text-amber-300'
                    : 'bg-[#C6FF00]/10 border-[#C6FF00]/40 text-[#C6FF00]'
                }`}
              >
                <Moon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {quietHoursActive
                    ? c.quietHoursActiveBadge
                    : c.quietHoursStandbyBadge}
                </span>
              </span>
            </div>

            {/* 4 KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* KPI 1: Articles */}
              <div className="rounded-xl bg-[#07090E] border border-white/10 p-4 space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>{c.kpiArticles}</span>
                  <Newspaper className="w-4 h-4 text-[#C6FF00]" aria-hidden="true" />
                </div>
                <div className="font-mono-num text-3xl font-extrabold text-white">
                  {kpis?.totalArticles ?? 0}
                </div>
                <div className="text-[11px] font-mono-num text-slate-400 truncate">
                  {c.lastRss}{' '}
                  <span className="text-slate-200">
                    {formatTimestamp(kpis?.lastRssRunAt, lang, c.neverRun)}
                  </span>
                </div>
              </div>

              {/* KPI 2: Transfers */}
              <div className="rounded-xl bg-[#07090E] border border-white/10 p-4 space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>{c.kpiTransfers}</span>
                  <ArrowLeftRight
                    className="w-4 h-4 text-[#00E5FF]"
                    aria-hidden="true"
                  />
                </div>
                <div className="font-mono-num text-3xl font-extrabold text-white">
                  {kpis?.activeTransfers ?? 0}
                </div>
                <div className="text-[11px] font-mono-num text-slate-400 truncate">
                  {c.lastRss}{' '}
                  <span className="text-slate-200">
                    {formatTimestamp(kpis?.lastRssRunAt, lang, c.neverRun)}
                  </span>
                </div>
              </div>

              {/* KPI 3: Upcoming Analyzed Matches */}
              <div className="rounded-xl bg-[#07090E] border border-white/10 p-4 space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>{c.kpiMatches}</span>
                  <BarChart3 className="w-4 h-4 text-[#C6FF00]" aria-hidden="true" />
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="font-mono-num text-3xl font-extrabold text-white">
                    {kpis?.upcomingMatches ?? 0}
                  </span>
                  <span className="text-[11px] font-mono-num text-slate-500">
                    ({kpis?.totalAnalyzedMatches ?? 0} {c.kpiAllMatchesSuffix})
                  </span>
                </div>
                <div className="text-[11px] font-mono-num text-slate-400 truncate">
                  {c.lastMatches}{' '}
                  <span className="text-slate-200">
                    {formatTimestamp(kpis?.lastMatchesRunAt, lang, c.neverRun)}
                  </span>
                </div>
              </div>

              {/* KPI 4: Posts Published to IG */}
              <div className="rounded-xl bg-[#07090E] border border-white/10 p-4 space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>{c.kpiIgPublished}</span>
                  <Instagram className="w-4 h-4 text-[#00E5FF]" aria-hidden="true" />
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="font-mono-num text-3xl font-extrabold text-[#C6FF00]">
                    {kpis?.postsPublishedIg ?? 0}
                  </span>
                  <span className="text-[11px] font-mono-num text-[#00E5FF]">
                    · {kpis?.postsPendingIg ?? 0} {c.kpiPendingSuffix}
                  </span>
                </div>
                <div className="text-[11px] font-mono-num text-slate-400 truncate">
                  {c.lastIg}{' '}
                  <span className="text-slate-200">
                    {formatTimestamp(kpis?.lastIgRunAt, lang, c.neverRun)}
                  </span>
                </div>
              </div>
            </div>

            {/* Master Toggle Switch */}
            <div className="rounded-2xl bg-[#07090E] border border-white/15 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2.5">
                  <span className="font-display font-extrabold uppercase text-xl text-white">
                    {c.masterToggleTitle} (
                    <span
                      className={
                        settings?.igAutopostEnabled
                          ? 'text-[#C6FF00]'
                          : 'text-slate-400'
                      }
                    >
                      {settings?.igAutopostEnabled ? c.masterOn : c.masterOff}
                    </span>
                    )
                  </span>
                </div>
                <p className="text-xs text-slate-400 max-w-2xl">{c.masterDesc}</p>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={Boolean(settings?.igAutopostEnabled)}
                disabled={togglingMaster || !settings}
                onClick={handleToggleMasterAutopost}
                className={`relative inline-flex h-10 w-20 shrink-0 items-center rounded-full border transition-colors cursor-pointer disabled:opacity-50 ${
                  settings?.igAutopostEnabled
                    ? 'bg-[#C6FF00] border-[#C6FF00] shadow-[0_0_24px_-6px_rgba(198,255,0,0.8)]'
                    : 'bg-[#111520] border-white/20'
                }`}
              >
                <span
                  className={`inline-block h-7 w-7 transform rounded-full transition-transform ${
                    settings?.igAutopostEnabled
                      ? 'translate-x-11 bg-[#07090E]'
                      : 'translate-x-1.5 bg-slate-400'
                  }`}
                />
              </button>
            </div>

            {/* AppSettings Form */}
            <form
              onSubmit={handleSaveSettingsForm}
              className="rounded-2xl bg-[#07090E]/70 border border-white/10 p-4 sm:p-5 space-y-5"
            >
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {/* Publishing Interval */}
                <div className="space-y-2">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-300">
                    {c.intervalLabel}
                  </label>
                  <div className="grid grid-cols-4 gap-2">
                    {INTERVAL_OPTIONS.map((hrs) => (
                      <button
                        key={hrs}
                        type="button"
                        onClick={() => setDraftInterval(hrs)}
                        aria-pressed={draftInterval === hrs}
                        className={`py-2.5 rounded-xl font-mono-num text-xs font-bold border transition-colors cursor-pointer ${
                          draftInterval === hrs
                            ? 'bg-[#C6FF00] text-[#07090E] border-[#C6FF00]'
                            : 'bg-[#111520] text-slate-300 border-white/10 hover:border-white/25'
                        }`}
                      >
                        {hrs}h
                      </button>
                    ))}
                  </div>
                </div>

                {/* Autopost Language */}
                <div className="space-y-2">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-300">
                    {c.autopostLangLabel}
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {(['pl', 'en'] as const).map((code) => (
                      <button
                        key={code}
                        type="button"
                        onClick={() => setDraftAutopostLang(code)}
                        aria-pressed={draftAutopostLang === code}
                        className={`py-2.5 rounded-xl font-mono-num text-xs font-bold uppercase border transition-colors cursor-pointer ${
                          draftAutopostLang === code
                            ? 'bg-[#00E5FF] text-[#07090E] border-[#00E5FF]'
                            : 'bg-[#111520] text-slate-300 border-white/10 hover:border-white/25'
                        }`}
                      >
                        {code === 'pl' ? 'PL (Polski)' : 'EN (English)'}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Quiet Hours Window */}
                <div className="space-y-2">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-300">
                    {c.quietHoursLabel}
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="flex items-center gap-2 rounded-xl bg-[#111520] border border-white/10 px-3 py-2">
                      <span className="text-[11px] text-slate-400">{c.quietFrom}</span>
                      <input
                        type="time"
                        value={draftQuietStart}
                        onChange={(e) => setDraftQuietStart(e.target.value)}
                        aria-label={c.quietFrom}
                        className="bg-transparent font-mono-num text-xs font-bold text-white focus:outline-none w-full"
                      />
                    </div>
                    <div className="flex items-center gap-2 rounded-xl bg-[#111520] border border-white/10 px-3 py-2">
                      <span className="text-[11px] text-slate-400">{c.quietTo}</span>
                      <input
                        type="time"
                        value={draftQuietEnd}
                        onChange={(e) => setDraftQuietEnd(e.target.value)}
                        aria-label={c.quietTo}
                        className="bg-transparent font-mono-num text-xs font-bold text-white focus:outline-none w-full"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Priority Clubs List */}
              <div className="space-y-2.5">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-300">
                  {c.priorityClubsLabel}
                </label>

                <div className="flex flex-wrap gap-2">
                  {draftPriorityClubs.map((club) => (
                    <span
                      key={club}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#C6FF00]/15 border border-[#C6FF00]/40 text-xs font-semibold text-[#C6FF00]"
                    >
                      <span>{club}</span>
                      <button
                        type="button"
                        onClick={() => handleRemovePriorityClub(club)}
                        aria-label={`Remove ${club}`}
                        className="hover:text-white cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  ))}
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={newClubInput}
                    onChange={(e) => setNewClubInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddPriorityClub();
                      }
                    }}
                    placeholder={c.clubInputPlaceholder}
                    className="flex-1 rounded-xl bg-[#111520] border border-white/10 px-3.5 py-2 text-xs text-white placeholder:text-slate-500 focus:border-[#C6FF00] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddPriorityClub()}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 text-xs font-bold text-white cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#C6FF00]" />
                    <span>{c.addClubBtn}</span>
                  </button>
                </div>

                {suggestedClubs.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {suggestedClubs.map((club) => (
                      <button
                        key={club.id}
                        type="button"
                        onClick={() => handleAddPriorityClub(club.name)}
                        className="px-2.5 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-[11px] text-slate-300 cursor-pointer"
                      >
                        + {club.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#C6FF00] hover:bg-[#d6ff3d] disabled:opacity-50 text-xs font-extrabold uppercase tracking-wider text-[#07090E] cursor-pointer shadow-[0_0_24px_-8px_rgba(198,255,0,0.75)]"
                >
                  {savingSettings ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4" />
                  )}
                  <span>
                    {savingSettings ? c.savingSettings : c.saveSettingsBtn}
                  </span>
                </button>
              </div>
            </form>
          </section>

          {/* ==============================================================
              SECTION 2: MANUAL TRIGGER CONTROLS
             ============================================================== */}
          <section
            aria-labelledby="admin-sec-2"
            className="rounded-2xl bg-[#111520] border border-white/10 p-5 sm:p-7 space-y-5"
          >
            <div>
              <h2
                id="admin-sec-2"
                className="font-display font-extrabold uppercase text-2xl sm:text-3xl text-white tracking-tight flex items-center gap-2.5"
              >
                <Play className="w-6 h-6 text-[#00E5FF]" aria-hidden="true" />
                <span>{c.sec2Title}</span>
              </h2>
              <p className="text-xs sm:text-sm text-slate-400 mt-1">
                {c.sec2Subtitle}
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Trigger 1: Fetch News Now */}
              <div className="rounded-xl bg-[#07090E] border border-white/10 p-4 flex flex-col justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-sm font-bold text-white">
                    <Newspaper className="w-4 h-4 text-[#C6FF00]" aria-hidden="true" />
                    <span>{c.trigNewsBtn}</span>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    {c.trigNewsDesc}
                  </p>
                </div>

                <div className="space-y-2.5">
                  <button
                    type="button"
                    disabled={runningTrigger !== null}
                    onClick={() => handleManualTrigger('fetch-news')}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#C6FF00] hover:bg-[#d6ff3d] disabled:opacity-50 text-xs font-extrabold text-[#07090E] cursor-pointer"
                  >
                    {runningTrigger === 'fetch-news' ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>{c.running}</span>
                      </>
                    ) : (
                      <>
                        <RefreshCw className="w-4 h-4" />
                        <span>{c.trigNewsBtn}</span>
                      </>
                    )}
                  </button>

                  {triggerResults['fetch-news'] && (
                    <div
                      className={`rounded-lg p-2.5 text-[11px] leading-snug border ${
                        triggerResults['fetch-news']?.ok
                          ? 'bg-[#C6FF00]/10 border-[#C6FF00]/30 text-lime-200'
                          : 'bg-[#FF3B30]/10 border-[#FF3B30]/30 text-red-200'
                      }`}
                    >
                      <div className="font-mono-num text-[10px] opacity-75 mb-0.5">
                        {triggerResults['fetch-news']?.at}
                      </div>
                      {triggerResults['fetch-news']?.message}
                    </div>
                  )}
                </div>
              </div>

              {/* Trigger 2: Analyze Matches Now */}
              <div className="rounded-xl bg-[#07090E] border border-white/10 p-4 flex flex-col justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-sm font-bold text-white">
                    <BarChart3 className="w-4 h-4 text-[#00E5FF]" aria-hidden="true" />
                    <span>{c.trigMatchesBtn}</span>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    {c.trigMatchesDesc}
                  </p>
                </div>

                <div className="space-y-2.5">
                  <button
                    type="button"
                    disabled={runningTrigger !== null}
                    onClick={() => handleManualTrigger('analyze-matches')}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#00E5FF] hover:bg-[#4df0ff] disabled:opacity-50 text-xs font-extrabold text-[#07090E] cursor-pointer"
                  >
                    {runningTrigger === 'analyze-matches' ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>{c.running}</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4" />
                        <span>{c.trigMatchesBtn}</span>
                      </>
                    )}
                  </button>

                  {triggerResults['analyze-matches'] && (
                    <div
                      className={`rounded-lg p-2.5 text-[11px] leading-snug border ${
                        triggerResults['analyze-matches']?.ok
                          ? 'bg-[#00E5FF]/10 border-[#00E5FF]/30 text-cyan-200'
                          : 'bg-[#FF3B30]/10 border-[#FF3B30]/30 text-red-200'
                      }`}
                    >
                      <div className="font-mono-num text-[10px] opacity-75 mb-0.5">
                        {triggerResults['analyze-matches']?.at}
                      </div>
                      {triggerResults['analyze-matches']?.message}
                    </div>
                  )}
                </div>
              </div>

              {/* Trigger 3: Publish Next IG Post Now */}
              <div className="rounded-xl bg-[#07090E] border border-white/10 p-4 flex flex-col justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-sm font-bold text-white">
                    <Instagram className="w-4 h-4 text-[#C6FF00]" aria-hidden="true" />
                    <span>{c.trigIgBtn}</span>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    {c.trigIgDesc}
                  </p>
                </div>

                <div className="space-y-2.5">
                  <button
                    type="button"
                    disabled={runningTrigger !== null}
                    onClick={() => handleManualTrigger('publish-next-ig')}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-white/[0.09] hover:bg-white/[0.16] border border-[#C6FF00]/50 disabled:opacity-50 text-xs font-extrabold text-white cursor-pointer"
                  >
                    {runningTrigger === 'publish-next-ig' ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-[#C6FF00]" />
                        <span>{c.running}</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4 text-[#C6FF00]" />
                        <span>{c.trigIgBtn}</span>
                      </>
                    )}
                  </button>

                  {triggerResults['publish-next-ig'] && (
                    <div
                      className={`rounded-lg p-2.5 text-[11px] leading-snug border break-words ${
                        triggerResults['publish-next-ig']?.ok
                          ? 'bg-[#C6FF00]/10 border-[#C6FF00]/30 text-lime-200'
                          : 'bg-[#FF3B30]/10 border-[#FF3B30]/40 text-red-200'
                      }`}
                    >
                      <div className="font-mono-num text-[10px] opacity-75 mb-0.5">
                        {triggerResults['publish-next-ig']?.at}
                      </div>
                      {triggerResults['publish-next-ig']?.message}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* ==============================================================
              SECTION 3: INSTAGRAM PUBLISHING QUEUE (SocialPostQueue)
             ============================================================== */}
          <section
            aria-labelledby="admin-sec-3"
            className="rounded-2xl bg-[#111520] border border-white/10 p-5 sm:p-7 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2
                  id="admin-sec-3"
                  className="font-display font-extrabold uppercase text-2xl sm:text-3xl text-white tracking-tight flex items-center gap-2.5"
                >
                  <Instagram className="w-6 h-6 text-[#C6FF00]" aria-hidden="true" />
                  <span>{c.sec3Title}</span>
                </h2>
                <p className="text-xs sm:text-sm text-slate-400 mt-1">
                  {c.sec3Subtitle}
                </p>
              </div>
              <span className="px-3 py-1 rounded-full bg-[#C6FF00]/15 border border-[#C6FF00]/40 font-mono-num text-xs font-bold text-[#C6FF00]">
                PENDING: {pendingQueue.length}
              </span>
            </div>

            {pendingQueue.length === 0 ? (
              <div className="rounded-xl bg-[#07090E] border border-white/10 p-8 text-center text-sm text-slate-400">
                {c.queueEmpty}
              </div>
            ) : (
              <div className="space-y-4">
                {pendingQueue.map((post) => {
                  const draft = captionDrafts[post.id] ?? post.caption;
                  const isBusy = queueBusyId === post.id;
                  const isDirty = draft.trim() !== post.caption.trim();

                  return (
                    <article
                      key={post.id}
                      className="rounded-2xl bg-[#07090E] border border-white/15 p-4 sm:p-5 grid grid-cols-1 md:grid-cols-12 gap-5 items-start"
                    >
                      {/* Actual PNG Thumbnail Preview */}
                      <div className="md:col-span-3 max-w-[220px] w-full mx-auto md:mx-0 space-y-2">
                        <QueueThumbnail
                          src={post.graphicUrl}
                          alt={post.title || post.itemId}
                        />
                        <a
                          href={post.graphicUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-mono-num text-[#00E5FF] hover:underline"
                        >
                          <ExternalLink className="w-3 h-3" aria-hidden="true" />
                          <span>{c.openFullPng}</span>
                        </a>
                      </div>

                      {/* Metadata + Editable Caption + Action Buttons */}
                      <div className="md:col-span-9 space-y-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            {renderTypeBadge(post.type)}
                            <span className="px-2 py-0.5 rounded bg-white/[0.06] border border-white/10 font-mono-num text-[10px] font-bold text-slate-300 uppercase">
                              {post.format.toUpperCase()} · {post.lang.toUpperCase()}
                            </span>
                            <h3 className="font-bold text-sm sm:text-base text-white">
                              {post.title || post.itemId}
                            </h3>
                          </div>

                          <span className="inline-flex items-center gap-1 font-mono-num text-[11px] text-slate-400">
                            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>
                              {formatTimestamp(post.createdAt, lang, '')}
                            </span>
                          </span>
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <label
                              htmlFor={`queue-caption-${post.id}`}
                              className="font-semibold text-slate-300"
                            >
                              {c.captionLabel}
                            </label>
                            <span
                              className={`font-mono-num text-[11px] ${
                                draft.length > 2200
                                  ? 'text-[#FF3B30]'
                                  : 'text-slate-400'
                              }`}
                            >
                              {draft.length} / 2200 {c.charsLabel}
                            </span>
                          </div>
                          <textarea
                            id={`queue-caption-${post.id}`}
                            rows={5}
                            value={draft}
                            onChange={(e) =>
                              setCaptionDrafts((prev) => ({
                                ...prev,
                                [post.id]: e.target.value,
                              }))
                            }
                            className="w-full rounded-xl bg-[#111520] border border-white/15 p-3 text-xs sm:text-sm text-slate-100 leading-relaxed focus:border-[#C6FF00] focus:outline-none resize-y"
                          />
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5 pt-1">
                          <button
                            type="button"
                            disabled={isBusy || !draft.trim()}
                            onClick={() => handlePublishQueueItem(post)}
                            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#C6FF00] hover:bg-[#d6ff3d] disabled:opacity-50 text-xs font-extrabold text-[#07090E] cursor-pointer"
                          >
                            {isBusy && queueBusyAction === 'publish' ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Send className="w-3.5 h-3.5" />
                            )}
                            <span>
                              {isBusy && queueBusyAction === 'publish'
                                ? c.publishingBtn
                                : c.publishNowBtn}
                            </span>
                          </button>

                          <button
                            type="button"
                            disabled={isBusy || !draft.trim()}
                            onClick={() => handleSaveQueueCaption(post)}
                            className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border text-xs font-bold cursor-pointer disabled:opacity-50 ${
                              isDirty
                                ? 'bg-[#00E5FF]/15 border-[#00E5FF]/50 text-[#00E5FF] hover:bg-[#00E5FF]/25'
                                : 'bg-white/[0.06] border-white/15 text-white hover:bg-white/[0.12]'
                            }`}
                          >
                            {isBusy && queueBusyAction === 'save' ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Save className="w-3.5 h-3.5" />
                            )}
                            <span>
                              {isBusy && queueBusyAction === 'save'
                                ? c.savingEditBtn
                                : c.saveEditBtn}
                            </span>
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleSkipQueueItem(post)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 text-xs font-semibold text-slate-300 cursor-pointer disabled:opacity-50"
                          >
                            <SkipForward className="w-3.5 h-3.5" />
                            <span>{c.skipBtn}</span>
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* ==============================================================
              SECTION 4: PUBLISHING HISTORY & SYSTEM LOGS
             ============================================================== */}
          <section
            aria-labelledby="admin-sec-4"
            className="rounded-2xl bg-[#111520] border border-white/10 p-5 sm:p-7 space-y-7"
          >
            <div>
              <h2
                id="admin-sec-4"
                className="font-display font-extrabold uppercase text-2xl sm:text-3xl text-white tracking-tight flex items-center gap-2.5"
              >
                <Terminal className="w-6 h-6 text-[#00E5FF]" aria-hidden="true" />
                <span>{c.sec4Title}</span>
              </h2>
              <p className="text-xs sm:text-sm text-slate-400 mt-1">
                {c.sec4Subtitle}
              </p>
            </div>

            {/* 4A: Filterable Publishing History Table */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-display font-bold uppercase text-lg text-white flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[#C6FF00]" aria-hidden="true" />
                  <span>{c.historyTabTitle}</span>
                </h3>

                <div className="inline-flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-[#07090E] border border-white/10">
                  {(['ALL', 'PUBLISHED', 'FAILED', 'SKIPPED'] as const).map(
                    (status) => (
                      <button
                        key={status}
                        type="button"
                        onClick={() => setHistoryFilter(status)}
                        className={`px-2.5 py-1 rounded-lg font-mono-num text-[11px] font-bold cursor-pointer ${
                          historyFilter === status
                            ? 'bg-[#C6FF00] text-[#07090E]'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {status === 'ALL' ? c.filterAll : status}
                      </button>
                    )
                  )}
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#07090E]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-[11px] font-mono-num uppercase text-slate-400 bg-white/[0.02]">
                      <th className="py-3 px-4">{c.colPost}</th>
                      <th className="py-3 px-4">{c.colStatus}</th>
                      <th className="py-3 px-4 whitespace-nowrap">{c.colTime}</th>
                      <th className="py-3 px-4">{c.colMetaResult}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {filteredHistory.length === 0 ? (
                      <tr>
                        <td
                          colSpan={4}
                          className="py-6 px-4 text-center text-slate-400"
                        >
                          {c.noHistory}
                        </td>
                      </tr>
                    ) : (
                      filteredHistory.map((item) => (
                        <tr key={item.id} className="hover:bg-white/[0.02]">
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-3 min-w-[210px]">
                              <img
                                src={item.graphicUrl}
                                alt={item.title || item.itemId}
                                className="w-10 h-12 rounded-md object-cover bg-[#111520] border border-white/10 shrink-0"
                              />
                              <div className="min-w-0 space-y-1">
                                <div className="flex items-center gap-1.5">
                                  {renderTypeBadge(item.type)}
                                  <span className="font-mono-num text-[10px] text-slate-400 uppercase">
                                    {item.lang}
                                  </span>
                                </div>
                                <div className="font-semibold text-white truncate max-w-[240px]">
                                  {item.title || item.itemId}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            {item.status === 'PUBLISHED' && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#C6FF00]/15 border border-[#C6FF00]/40 font-mono-num text-[11px] font-bold text-[#C6FF00]">
                                <CheckCircle2 className="w-3 h-3" />
                                PUBLISHED
                              </span>
                            )}
                            {item.status === 'FAILED' && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FF3B30]/15 border border-[#FF3B30]/40 font-mono-num text-[11px] font-bold text-red-300">
                                <AlertTriangle className="w-3 h-3" />
                                FAILED
                              </span>
                            )}
                            {item.status === 'SKIPPED' && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/[0.07] border border-white/15 font-mono-num text-[11px] font-bold text-slate-300">
                                SKIPPED
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 font-mono-num text-[11px] text-slate-400 whitespace-nowrap">
                            {formatTimestamp(
                              item.publishedAt || item.updatedAt,
                              lang,
                              '—'
                            )}
                          </td>
                          <td className="py-3 px-4 max-w-md">
                            {item.status === 'FAILED' && item.errorMessage ? (
                              <div className="rounded-lg bg-[#FF3B30]/10 border border-[#FF3B30]/35 px-2.5 py-1.5 font-mono-num text-[11px] text-red-200 break-words">
                                {item.errorMessage}
                              </div>
                            ) : item.status === 'PUBLISHED' ? (
                              <div className="flex flex-wrap items-center gap-2 font-mono-num text-[11px] text-slate-300">
                                <span>Media ID: {item.igMediaId ?? '—'}</span>
                                {item.igPermalink && (
                                  <a
                                    href={item.igPermalink}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 text-[#00E5FF] hover:underline"
                                  >
                                    <ExternalLink className="w-3 h-3" />
                                    <span>{c.viewOnIg}</span>
                                  </a>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-500">{c.skippedNote}</span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* 4B: Filterable SystemLog Table */}
            <div className="space-y-3 pt-2">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-display font-bold uppercase text-lg text-white flex items-center gap-2">
                  <Terminal className="w-4 h-4 text-[#00E5FF]" aria-hidden="true" />
                  <span>{c.logsTabTitle}</span>
                </h3>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#07090E] border border-white/10">
                    {(['ALL', 'INFO', 'WARN', 'ERROR'] as const).map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setLogLevelFilter(lvl)}
                        className={`px-2.5 py-1 rounded-lg font-mono-num text-[11px] font-bold cursor-pointer ${
                          logLevelFilter === lvl
                            ? 'bg-[#00E5FF] text-[#07090E]'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {lvl === 'ALL' ? c.filterAll : lvl}
                      </button>
                    ))}
                  </div>

                  <select
                    value={logCategoryFilter}
                    onChange={(e) =>
                      setLogCategoryFilter(
                        e.target.value as 'ALL' | SystemLogCategory
                      )
                    }
                    aria-label="Filter log category"
                    className="rounded-xl bg-[#07090E] border border-white/15 px-3 py-1.5 font-mono-num text-[11px] font-bold text-slate-200 focus:border-[#00E5FF] focus:outline-none"
                  >
                    {LOG_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat === 'ALL' ? c.categoryAll : cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="max-h-[420px] overflow-y-auto rounded-xl border border-white/10 bg-[#07090E] divide-y divide-white/10">
                {filteredLogs.length === 0 ? (
                  <div className="py-6 px-4 text-center text-xs text-slate-400">
                    {c.noLogs}
                  </div>
                ) : (
                  filteredLogs.map((entry) => (
                    <div
                      key={entry.id}
                      className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 text-xs hover:bg-white/[0.02]"
                    >
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono-num text-[11px] text-slate-500">
                          {formatTimestamp(entry.createdAt, lang, '')}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded font-mono-num text-[10px] font-bold ${
                            entry.level === 'ERROR'
                              ? 'bg-[#FF3B30]/20 text-red-300 border border-[#FF3B30]/40'
                              : entry.level === 'WARN'
                              ? 'bg-amber-400/15 text-amber-300 border border-amber-400/40'
                              : 'bg-[#00E5FF]/15 text-[#00E5FF] border border-[#00E5FF]/30'
                          }`}
                        >
                          {entry.level}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-white/[0.05] font-mono-num text-[10px] text-slate-300">
                          {entry.category}
                        </span>
                      </div>
                      <p className="text-slate-200 font-mono-num text-[11px] break-words leading-relaxed">
                        {entry.message}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>
        </main>
      )}
    </div>
  );
}
