import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { Network } from '@capacitor/network';
import {
  CheckCircle2,
  ChevronDown,
  Database,
  Download,
  FileCode2,
  Globe,
  HelpCircle,
  History,
  Image as ImageIcon,
  LayoutDashboard,
  Menu,
  Rocket,
  Search,
  Server,
  Settings,
  WifiOff,
  X,
} from 'lucide-react';
import { TRANSLATIONS } from './i18n/translations';
import type {
  ActivityLogEntry,
  AppSettings,
  AppTab,
  CommitInfo,
  GitHubBranch,
  GitHubPagesInfo,
  GitHubRepoMeta,
  NetworkGateState,
  PersistedStudioState,
  RateLimitInfo,
  RepoConfig,
  RepoTreeItem,
  SettingsBackupPayload,
  ToastNotification,
  WorkflowRun,
} from './types';
import {
  createRepoConfig,
  DEFAULT_HEALTH_ENDPOINT,
  loadAndMigrateState,
  loadNativeToken,
  persistStudioState,
  syncNativeToken,
} from './services/storageMigration';
import { runNetworkGateCheck } from './services/networkGate';
import { GitHubApiService } from './services/githubApi';
import { resolveRepoUrl } from './services/urlManager';
import { copyTextSafe } from './utils/externalLinks';
import { usePWAInstall } from './hooks/usePWAInstall';
import { NetworkGateOverlay } from './components/NetworkGateOverlay';
import { DeleteCountdownModal } from './components/DeleteCountdownModal';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { DashboardView } from './components/DashboardView';
import { RepositoriesView } from './components/RepositoriesView';
import { FilesWorkspaceView, type FilesSubView } from './components/FilesWorkspaceView';
import { AssetsStudioView } from './components/AssetsStudioView';
import { DomainUrlManagerView } from './components/DomainUrlManagerView';
import { DeploymentsView } from './components/DeploymentsView';
import { HistoryView } from './components/HistoryView';
import { SettingsView } from './components/SettingsView';
import { HelpView } from './components/HelpView';

export default function App() {
  const [studioState, setStudioState] = useState<PersistedStudioState>(() =>
    loadAndMigrateState()
  );
  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');
  const [filesSubView, setFilesSubView] = useState<FilesSubView>('explorer');
  const [pendingEditorPath, setPendingEditorPath] = useState<string | null>(null);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const [quickRepoOpen, setQuickRepoOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [showIOSInstallModal, setShowIOSInstallModal] = useState(false);

  // Network Gate state (mandatory startup check + live connectivity monitoring)
  const [gateState, setGateState] = useState<NetworkGateState>({
    phase: 'checking',
    isNative: Capacitor.isNativePlatform(),
    connectionType: 'unknown',
    endpoint: studioState.settings.healthCheckEndpoint || DEFAULT_HEALTH_ENDPOINT,
    lastCheckedAt: null,
    latencyMs: null,
    errorDetail: null,
    retryAttempt: 0,
  });
  const [midSessionOffline, setMidSessionOffline] = useState(false);

  // Live GitHub repository state
  const [loadingRepo, setLoadingRepo] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [repoMeta, setRepoMeta] = useState<GitHubRepoMeta | null>(null);
  const [branches, setBranches] = useState<GitHubBranch[]>([]);
  const [treeItems, setTreeItems] = useState<RepoTreeItem[]>([]);
  const [treeTruncated, setTreeTruncated] = useState(false);
  const [pagesInfo, setPagesInfo] = useState<GitHubPagesInfo | null>(null);
  const [commits, setCommits] = useState<CommitInfo[]>([]);
  const [workflowRuns, setWorkflowRuns] = useState<WorkflowRun[]>([]);
  const [workflows, setWorkflows] = useState<
    Array<{ id: number; name: string; path: string; state: string }>
  >([]);
  const [rateLimit, setRateLimit] = useState<RateLimitInfo | null>(null);

  // 5-Second Delete Countdown Modal state
  const [deleteTarget, setDeleteTarget] = useState<{ path: string; sha: string } | null>(null);

  // Notifications
  const [toasts, setToasts] = useState<ToastNotification[]>([]);
  const pwaInstall = usePWAInstall();

  const t = TRANSLATIONS[studioState.settings.language];
  const activeRepo = useMemo(
    () =>
      studioState.repos.find((r) => r.id === studioState.activeRepoId) || studioState.repos[0],
    [studioState.repos, studioState.activeRepoId]
  );

  // Theme application
  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      const mode = studioState.settings.theme;
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      const shouldBeDark = mode === 'dark' || (mode === 'system' && prefersDark);
      root.classList.toggle('dark', shouldBeDark);
      root.lang = studioState.settings.language;
    };
    apply();
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [studioState.settings.theme, studioState.settings.language]);

  // Persist state whenever it updates
  useEffect(() => {
    persistStudioState(studioState);
  }, [studioState]);

  // Sync native Capacitor Preferences token on startup if localStorage was cleared
  useEffect(() => {
    void (async () => {
      if (!studioState.token) {
        const nativeTok = await loadNativeToken();
        if (nativeTok) {
          setStudioState((prev) => ({ ...prev, token: nativeTok }));
        }
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const notify = useCallback(
    (type: ToastNotification['type'], title: string, message: string) => {
      if (!studioState.settings.notifications.inAppToasts) return;
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [
        { id, type, title, message, timestamp: new Date().toISOString() },
        ...prev.slice(0, 3),
      ]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 4500);
    },
    [studioState.settings.notifications.inAppToasts]
  );

  const logActivity = useCallback(
    (
      action: ActivityLogEntry['action'],
      target: string,
      status: ActivityLogEntry['status'],
      message: string
    ) => {
      const entry: ActivityLogEntry = {
        id: `act_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
        repoId: activeRepo.id,
        action,
        target,
        status,
        message,
      };
      setStudioState((prev) => ({
        ...prev,
        activityLog: [entry, ...prev.activityLog].slice(0, 100),
      }));
    },
    [activeRepo.id]
  );

  // Network Gate verification runner
  const verifyConnectivity = useCallback(
    async (isInitialOrGateRetry = true) => {
      if (isInitialOrGateRetry) {
        setGateState((prev) => ({ ...prev, phase: 'checking', errorDetail: null }));
      }
      const res = await runNetworkGateCheck({
        endpoint: studioState.settings.healthCheckEndpoint,
      });
      setGateState(res);
      if (res.phase === 'ready') {
        setMidSessionOffline(false);
      } else if (!isInitialOrGateRetry) {
        setMidSessionOffline(true);
      }
    },
    [studioState.settings.healthCheckEndpoint]
  );

  // Startup Network Gate check + ongoing network listeners + resume recheck
  useEffect(() => {
    void verifyConnectivity(true);

    const onBrowserOffline = () => {
      setMidSessionOffline(true);
      if (studioState.settings.notifications.connectivityAlerts) {
        notify('warning', t.common.offline, t.networkGate.onlineBannerLost);
      }
    };
    const onBrowserOnline = () => {
      void verifyConnectivity(false);
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void verifyConnectivity(false);
      }
    };

    window.addEventListener('offline', onBrowserOffline);
    window.addEventListener('online', onBrowserOnline);
    document.addEventListener('visibilitychange', onVisibilityChange);

    let capNetHandle: { remove: () => Promise<void> } | null = null;
    let capAppHandle: { remove: () => Promise<void> } | null = null;
    let capBackHandle: { remove: () => Promise<void> } | null = null;

    if (Capacitor.isNativePlatform()) {
      void Network.addListener('networkStatusChange', (status) => {
        if (!status.connected) {
          setMidSessionOffline(true);
          setGateState((prev) => ({ ...prev, phase: 'no_network', connectionType: status.connectionType }));
        } else {
          void verifyConnectivity(false);
        }
      }).then((h) => {
        capNetHandle = h;
      });

      void CapApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) {
          void verifyConnectivity(false);
        }
      }).then((h) => {
        capAppHandle = h;
      });

      void CapApp.addListener('backButton', ({ canGoBack }) => {
        if (searchOpen) {
          setSearchOpen(false);
        } else if (mobileMoreOpen) {
          setMobileMoreOpen(false);
        } else if (deleteTarget) {
          setDeleteTarget(null);
        } else if (activeTab !== 'dashboard') {
          setActiveTab('dashboard');
        } else if (canGoBack) {
          window.history.back();
        } else {
          void CapApp.exitApp();
        }
      }).then((h) => {
        capBackHandle = h;
      });
    }

    return () => {
      window.removeEventListener('offline', onBrowserOffline);
      window.removeEventListener('online', onBrowserOnline);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      void capNetHandle?.remove();
      void capAppHandle?.remove();
      void capBackHandle?.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [verifyConnectivity]);

  // Keyboard shortcut Cmd/Ctrl + K for Global Search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const githubService = useMemo(() => {
    if (!studioState.token.trim()) return null;
    return new GitHubApiService({
      token: studioState.token,
      onRateLimitUpdate: (info) => setRateLimit(info),
    });
  }, [studioState.token]);

  const activeRepoRef = useRef(activeRepo);
  activeRepoRef.current = activeRepo;

  const refreshRepositoryData = useCallback(
    async (commitPathFilter?: string) => {
      if (!githubService || gateState.phase !== 'ready' || midSessionOffline) return;
      const targetRepo = activeRepoRef.current;

      setLoadingRepo(true);
      setApiError(null);

      try {
        const [metaResult, branchesResult, treeResult, pagesResult, commitsResult, runsResult, wfResult] =
          await Promise.allSettled([
            githubService.getRepoMeta(targetRepo.owner, targetRepo.name),
            githubService.listBranches(targetRepo.owner, targetRepo.name),
            githubService.getRepoTree(targetRepo.owner, targetRepo.name, targetRepo.branch),
            githubService.getPagesInfo(targetRepo.owner, targetRepo.name),
            githubService.getCommits(
              targetRepo.owner,
              targetRepo.name,
              targetRepo.branch,
              commitPathFilter,
              20
            ),
            githubService.getWorkflowRuns(targetRepo.owner, targetRepo.name, 15),
            githubService.listWorkflows(targetRepo.owner, targetRepo.name),
          ]);

        if (metaResult.status === 'fulfilled') {
          setRepoMeta(metaResult.value);
          setStudioState((prev) => ({
            ...prev,
            repos: prev.repos.map((r) =>
              r.id === targetRepo.id
                ? {
                    ...r,
                    defaultBranch: metaResult.value.default_branch,
                    isPrivate: metaResult.value.private,
                  }
                : r
            ),
          }));
        } else {
          setRepoMeta(null);
          setApiError(
            metaResult.reason instanceof Error
              ? metaResult.reason.message
              : 'Failed to load repository metadata.'
          );
        }

        if (branchesResult.status === 'fulfilled') {
          setBranches(branchesResult.value);
        } else {
          setBranches([]);
        }

        if (treeResult.status === 'fulfilled') {
          setTreeItems(treeResult.value.tree);
          setTreeTruncated(treeResult.value.truncated);
          if (treeResult.value.branch !== targetRepo.branch) {
            setStudioState((prev) => ({
              ...prev,
              repos: prev.repos.map((r) =>
                r.id === targetRepo.id ? { ...r, branch: treeResult.value.branch } : r
              ),
            }));
          }
        } else {
          setTreeItems([]);
          setTreeTruncated(false);
        }

        if (pagesResult.status === 'fulfilled') {
          setPagesInfo(pagesResult.value);
        } else {
          setPagesInfo(null);
        }

        if (commitsResult.status === 'fulfilled') {
          setCommits(commitsResult.value);
        } else {
          setCommits([]);
        }

        if (runsResult.status === 'fulfilled') {
          setWorkflowRuns(runsResult.value);
        } else {
          setWorkflowRuns([]);
        }

        if (wfResult.status === 'fulfilled') {
          setWorkflows(wfResult.value);
        } else {
          setWorkflows([]);
        }
      } finally {
        setLoadingRepo(false);
      }
    },
    [githubService, gateState.phase, midSessionOffline]
  );

  // Refresh repository data when activeRepo, credentials, or gate readiness changes
  useEffect(() => {
    if (gateState.phase === 'ready' && !midSessionOffline && githubService) {
      void refreshRepositoryData();
    }
  }, [activeRepo.id, activeRepo.branch, gateState.phase, midSessionOffline, githubService, refreshRepositoryData]);

  const handleCopyText = useCallback(
    async (text: string, label = 'Text') => {
      const ok = await copyTextSafe(text);
      if (ok) {
        notify('success', `${label} ${t.common.copied}`, text);
      } else {
        notify('error', 'Copy Failed', 'Clipboard permission unavailable.');
      }
    },
    [notify, t.common.copied]
  );

  const handleConfirmFiveSecDelete = useCallback(async () => {
    const target = deleteTarget;
    setDeleteTarget(null);
    if (!target || !githubService || midSessionOffline) return;

    try {
      await githubService.deleteFile({
        owner: activeRepo.owner,
        repo: activeRepo.name,
        path: target.path,
        sha: target.sha,
        message: `Delete ${target.path}`,
        branch: activeRepo.branch,
      });
      logActivity('delete', target.path, 'success', `Deleted ${target.path}`);
      notify('success', 'File Deleted', `${target.path} removed from ${activeRepo.branch}.`);
      await refreshRepositoryData();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Delete failed.';
      logActivity('delete', target.path, 'error', msg);
      notify('error', 'Delete Failed', msg);
    }
  }, [deleteTarget, githubService, midSessionOffline, activeRepo, logActivity, notify, refreshRepositoryData]);

  const handleAddRepo = (owner: string, name: string, branch: string) => {
    const created = createRepoConfig(owner, name, branch);
    setStudioState((prev) => {
      const exists = prev.repos.some((r) => r.id === created.id);
      const nextRepos = exists ? prev.repos : [...prev.repos, created];
      return {
        ...prev,
        repos: nextRepos,
        activeRepoId: created.id,
      };
    });
    setQuickRepoOpen(false);
    notify('success', 'Repository Active', `Switched to ${created.owner}/${created.name}`);
  };

  const handleSwitchRepo = (repoId: string) => {
    setStudioState((prev) => ({ ...prev, activeRepoId: repoId }));
    setQuickRepoOpen(false);
  };

  const handleRemoveRepo = (repoId: string) => {
    setStudioState((prev) => {
      if (prev.repos.length <= 1) return prev;
      const nextRepos = prev.repos.filter((r) => r.id !== repoId);
      const nextActive = prev.activeRepoId === repoId ? nextRepos[0].id : prev.activeRepoId;
      return { ...prev, repos: nextRepos, activeRepoId: nextActive };
    });
    notify('info', 'Removed From List', 'Repository removed from saved list (GitHub repo untouched).');
  };

  const handleUpdateRepoConfig = (repoId: string, patch: Partial<RepoConfig>) => {
    setStudioState((prev) => ({
      ...prev,
      repos: prev.repos.map((r) => (r.id === repoId ? { ...r, ...patch } : r)),
    }));
  };

  const handleSaveCredentials = (username: string, token: string) => {
    void syncNativeToken(token);
    setStudioState((prev) => ({
      ...prev,
      username,
      token,
    }));
    logActivity('settings', username, 'success', 'Updated GitHub API credentials');
    notify('success', 'Credentials Saved', `Connected as ${username}.`);
  };

  const handleClearToken = () => {
    void syncNativeToken('');
    setStudioState((prev) => ({ ...prev, token: '' }));
    setTreeItems([]);
    setRepoMeta(null);
    setCommits([]);
    setWorkflowRuns([]);
    notify('info', 'Signed Out', 'GitHub token cleared from local storage.');
  };

  const handleUpdateSettings = (patch: Partial<AppSettings>) => {
    setStudioState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        ...patch,
        notifications: {
          ...prev.settings.notifications,
          ...(patch.notifications || {}),
        },
      },
    }));
  };

  const handleImportBackup = (payload: SettingsBackupPayload) => {
    setStudioState((prev) => ({
      ...prev,
      username: payload.username || prev.username,
      repos: payload.repos,
      activeRepoId: payload.activeRepoId,
      settings: payload.settings,
    }));
    logActivity('settings', 'Backup Import', 'success', `Imported ${payload.repos.length} repositories & settings`);
    notify('success', 'Backup Restored', 'Non-secret settings and repositories imported.');
  };

  const fileCount = useMemo(
    () => treeItems.filter((i) => i.type === 'blob' && !i.path.endsWith('.gitkeep')).length,
    [treeItems]
  );
  const folderCount = useMemo(() => {
    const s = new Set<string>();
    treeItems.forEach((i) => {
      if (i.path.includes('/')) s.add(i.path.split('/')[0]);
    });
    return s.size;
  }, [treeItems]);

  const isOffline = gateState.phase !== 'ready' || midSessionOffline;

  const navItems: Array<{ id: AppTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
    { id: 'repositories', label: t.nav.repositories, icon: Database },
    { id: 'files', label: t.nav.files, icon: FileCode2 },
    { id: 'assets', label: t.nav.assets, icon: ImageIcon },
    { id: 'domains', label: t.nav.domains, icon: Globe },
    { id: 'deployments', label: t.nav.deployments, icon: Rocket },
    { id: 'history', label: t.nav.history, icon: History },
    { id: 'settings', label: t.nav.settings, icon: Settings },
    { id: 'help', label: t.nav.help, icon: HelpCircle },
  ];

  // Mandatory Network Gate blocks the main interface until initial connectivity + HTTPS check passes
  if (gateState.phase !== 'ready' && !midSessionOffline) {
    return (
      <NetworkGateOverlay
        gateState={gateState}
        t={t}
        onRetry={() => void verifyConnectivity(true)}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 z-30">
        <div className="h-16 px-5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-emerald-500 text-slate-950 flex items-center justify-center shrink-0">
            <Server className="w-5 h-5" />
          </div>
          <span className="text-base font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
            PocketHost Studio
          </span>
        </div>

        <nav aria-label="Primary" className="flex-1 overflow-y-auto p-3 space-y-1 custom-scrollbar">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full min-h-[42px] px-3.5 py-2 rounded-xl text-sm font-medium flex items-center gap-3 transition whitespace-nowrap ${
                  active
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
          {!pwaInstall.isInstalled && pwaInstall.isInstallable && (
            <button
              type="button"
              onClick={() => void pwaInstall.install()}
              className="w-full min-h-[40px] px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4" />
              <span>Install App</span>
            </button>
          )}
          {!pwaInstall.isInstalled && pwaInstall.isIOS && !pwaInstall.isInstallable && (
            <button
              type="button"
              onClick={() => setShowIOSInstallModal(true)}
              className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4" />
              <span>Install on iOS</span>
            </button>
          )}
          <div className="text-xs text-slate-500 dark:text-slate-400 font-mono truncate">
            {studioState.username || 'Not signed in'}
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen w-full">
        {/* Global Top Header (single row, compact mobile height <= 56px) */}
        <header className="sticky top-0 z-30 h-14 px-4 sm:px-6 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-950/90 backdrop-blur-md flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 lg:hidden min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-500 text-slate-950 flex items-center justify-center shrink-0">
              <Server className="w-4 h-4" />
            </div>
            <span className="text-sm font-bold tracking-tight text-slate-900 dark:text-white truncate">
              PocketHost Studio
            </span>
          </div>

          <div className="hidden lg:flex items-center gap-2 text-xs font-mono text-slate-500 dark:text-slate-400">
            <span>{activeRepo.owner}</span>
            <span>/</span>
            <span className="text-slate-900 dark:text-slate-100 font-semibold">{activeRepo.name}</span>
            <span>·</span>
            <span>{activeRepo.branch}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Global Search Trigger */}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label={t.common.search}
              className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-medium text-slate-600 dark:text-slate-300 flex items-center gap-2"
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t.common.search}</span>
            </button>

            {/* Quick Repo Switcher (Preserved from original header) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setQuickRepoOpen((v) => !v)}
                className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-xs font-mono font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5"
              >
                <Database className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span className="max-w-[96px] sm:max-w-[140px] truncate">{activeRepo.name}</span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </button>

              {quickRepoOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl p-2 z-50">
                  <div className="px-2 py-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {t.common.switchRepo}
                  </div>
                  <div className="max-h-48 overflow-y-auto space-y-1 my-1 custom-scrollbar">
                    {studioState.repos.map((r) => {
                      const isCur = r.id === activeRepo.id;
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => handleSwitchRepo(r.id)}
                          className={`w-full text-left px-2.5 py-2 rounded-xl text-xs font-mono flex items-center justify-between ${
                            isCur
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold'
                              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          <span className="truncate">{r.owner}/{r.name}</span>
                          {isCur && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setQuickRepoOpen(false);
                      setActiveTab('repositories');
                    }}
                    className="w-full text-left px-2.5 py-2 rounded-xl text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:bg-slate-100 dark:hover:bg-slate-800 border-t border-slate-100 dark:border-slate-800 mt-1"
                  >
                    + {t.common.addRepo}
                  </button>
                </div>
              )}
            </div>

            {!pwaInstall.isInstalled && pwaInstall.isInstallable && (
              <button
                type="button"
                onClick={() => void pwaInstall.install()}
                className="lg:hidden min-h-[38px] px-2.5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-bold flex items-center gap-1"
                aria-label="Install App"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </header>

        {/* Global Loading Bar */}
        {loadingRepo && (
          <div className="h-0.5 w-full bg-emerald-500/20 overflow-hidden">
            <div className="h-full w-1/3 bg-emerald-500 animate-pulse" />
          </div>
        )}

        {/* Connectivity Lost Banner (stops network actions safely) */}
        {midSessionOffline && (
          <div
            role="status"
            className="px-4 py-2.5 bg-amber-500/15 border-b border-amber-500/30 text-amber-800 dark:text-amber-200 text-xs flex flex-wrap items-center justify-between gap-2"
          >
            <span className="flex items-center gap-2 font-medium">
              <WifiOff className="w-4 h-4 shrink-0" />
              <span>{t.networkGate.onlineBannerLost}</span>
            </span>
            <button
              type="button"
              onClick={() => void verifyConnectivity(false)}
              className="px-3 py-1 rounded-lg bg-amber-500 text-slate-950 font-semibold"
            >
              {t.common.retry}
            </button>
          </div>
        )}

        {/* Main Content Viewport */}
        <main className="flex-1 w-full max-w-6xl mx-auto p-4 sm:p-6 pb-24 lg:pb-10">
          {activeTab === 'dashboard' && (
            <DashboardView
              t={t}
              hasCredentials={Boolean(studioState.token.trim())}
              isOffline={isOffline}
              loading={loadingRepo}
              apiError={apiError}
              activeRepo={activeRepo}
              repoMeta={repoMeta}
              pagesInfo={pagesInfo}
              latestCommit={commits[0] || null}
              latestWorkflowRun={workflowRuns[0] || null}
              rateLimit={rateLimit}
              activityLog={studioState.activityLog}
              fileCount={fileCount}
              folderCount={folderCount}
              onRefresh={() => void refreshRepositoryData()}
              onNavigateTab={setActiveTab}
              onOpenQuickEditor={() => {
                setFilesSubView('editor');
                setActiveTab('files');
              }}
              onOpenQuickFolder={() => {
                setFilesSubView('folders');
                setActiveTab('files');
              }}
              onOpenQuickBulkUpload={() => {
                setFilesSubView('bulk');
                setActiveTab('files');
              }}
              onCopyUrl={(url) => void handleCopyText(url, 'Website URL')}
            />
          )}

          {activeTab === 'repositories' && (
            <RepositoriesView
              t={t}
              defaultOwner={studioState.username || 'halalcodes'}
              repos={studioState.repos}
              activeRepo={activeRepo}
              branches={branches}
              isOffline={isOffline}
              onAddRepo={handleAddRepo}
              onSwitchRepo={handleSwitchRepo}
              onRemoveRepo={handleRemoveRepo}
              onUpdateRepoConfig={handleUpdateRepoConfig}
            />
          )}

          {activeTab === 'files' && (
            <FilesWorkspaceView
              t={t}
              github={githubService}
              activeRepo={activeRepo}
              treeItems={treeItems}
              treeTruncated={treeTruncated}
              isOffline={isOffline}
              initialSubView={filesSubView}
              initialEditorPath={pendingEditorPath}
              onRefreshTree={() => refreshRepositoryData()}
              onRequestDelete={(path, sha) => setDeleteTarget({ path, sha })}
              onCopyText={(text, label) => void handleCopyText(text, label)}
              onLogActivity={logActivity}
              onNotify={notify}
            />
          )}

          {activeTab === 'assets' && (
            <AssetsStudioView
              t={t}
              github={githubService}
              activeRepo={activeRepo}
              treeItems={treeItems}
              isOffline={isOffline}
              onRefreshTree={() => refreshRepositoryData()}
              onRequestDelete={(path, sha) => setDeleteTarget({ path, sha })}
              onCopyText={(text, label) => void handleCopyText(text, label)}
              onLogActivity={logActivity}
              onNotify={notify}
            />
          )}

          {activeTab === 'domains' && (
            <DomainUrlManagerView
              t={t}
              github={githubService}
              activeRepo={activeRepo}
              pagesInfo={pagesInfo}
              treeItems={treeItems}
              isOffline={isOffline}
              onUpdateRepoConfig={handleUpdateRepoConfig}
              onRefreshRepoData={() => refreshRepositoryData()}
              onCopyText={(text, label) => void handleCopyText(text, label)}
              onLogActivity={logActivity}
              onNotify={notify}
            />
          )}

          {activeTab === 'deployments' && (
            <DeploymentsView
              t={t}
              github={githubService}
              activeRepo={activeRepo}
              pagesInfo={pagesInfo}
              workflowRuns={workflowRuns}
              workflows={workflows}
              treeItems={treeItems}
              isOffline={isOffline}
              loading={loadingRepo}
              onRefresh={() => refreshRepositoryData()}
              onLogActivity={logActivity}
              onNotify={notify}
            />
          )}

          {activeTab === 'history' && (
            <HistoryView
              t={t}
              github={githubService}
              activeRepo={activeRepo}
              commits={commits}
              activityLog={studioState.activityLog}
              isOffline={isOffline}
              onRefreshCommits={(pathFilter) => refreshRepositoryData(pathFilter)}
              onLogActivity={logActivity}
              onNotify={notify}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              t={t}
              state={studioState}
              activeRepo={activeRepo}
              onSaveCredentials={handleSaveCredentials}
              onClearToken={handleClearToken}
              onUpdateSettings={handleUpdateSettings}
              onUpdateRepoConfig={handleUpdateRepoConfig}
              onImportBackup={handleImportBackup}
              onRecheckNetworkGate={() => void verifyConnectivity(true)}
              onNotify={notify}
            />
          )}

          {activeTab === 'help' && (
            <HelpView t={t} language={studioState.settings.language} />
          )}
        </main>
      </div>

      {/* Mobile Compact Bottom Navigation Bar (5 thumb targets <= 60px) */}
      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 h-15 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md grid grid-cols-5 items-center px-1"
      >
        {(
          [
            { id: 'dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
            { id: 'files', label: t.nav.files, icon: FileCode2 },
            { id: 'assets', label: t.nav.assets, icon: ImageIcon },
            { id: 'domains', label: t.nav.domains, icon: Globe },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const isCur = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setMobileMoreOpen(false);
                setActiveTab(tab.id);
              }}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition ${
                isCur
                  ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="truncate max-w-[64px]">{tab.label}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setMobileMoreOpen((v) => !v)}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition ${
            ['repositories', 'deployments', 'history', 'settings', 'help'].includes(activeTab)
              ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Menu className="w-4 h-4" />
          <span>{t.nav.more}</span>
        </button>
      </nav>

      {/* Mobile More Sheet */}
      {mobileMoreOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="lg:hidden fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-end"
          onClick={() => setMobileMoreOpen(false)}
        >
          <div
            className="w-full rounded-t-3xl border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mb-2" />
            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  { id: 'repositories', label: t.nav.repositories, icon: Database },
                  { id: 'deployments', label: t.nav.deployments, icon: Rocket },
                  { id: 'history', label: t.nav.history, icon: History },
                  { id: 'settings', label: t.nav.settings, icon: Settings },
                  { id: 'help', label: t.nav.help, icon: HelpCircle },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMoreOpen(false);
                    }}
                    className={`min-h-[48px] px-4 rounded-xl border text-sm font-semibold flex items-center gap-2.5 ${
                      activeTab === item.id
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                        : 'border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Preserved 5-Second Countdown Delete Modal */}
      <DeleteCountdownModal
        open={Boolean(deleteTarget)}
        repoLabel={`${activeRepo.owner}/${activeRepo.name}`}
        branch={activeRepo.branch}
        targetPath={deleteTarget?.path || ''}
        t={t}
        onConfirmDelete={() => void handleConfirmFiveSecDelete()}
        onCancel={() => setDeleteTarget(null)}
      />

      {/* Global Search Modal */}
      <GlobalSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        t={t}
        repos={studioState.repos}
        activeRepo={activeRepo}
        treeItems={treeItems}
        workflowRuns={workflowRuns}
        onSwitchRepo={handleSwitchRepo}
        onNavigateTab={setActiveTab}
        onOpenFileInEditor={(path) => {
          setPendingEditorPath(path);
          setFilesSubView('editor');
          setActiveTab('files');
        }}
        onCopyLiveUrl={() =>
          void handleCopyText(resolveRepoUrl(activeRepo, '').preferredWebsiteUrl, 'Website URL')
        }
      />

      {/* iOS Safari Install Guide Modal */}
      {showIOSInstallModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Install PocketHost Studio on iPhone / iPad
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              1. Tap the Share button in Safari&apos;s toolbar.
              <br />
              2. Scroll down and tap Add to Home Screen.
            </p>
            <button
              type="button"
              onClick={() => setShowIOSInstallModal(false)}
              className="w-full min-h-[44px] rounded-xl bg-emerald-500 text-slate-950 font-semibold text-xs"
            >
              {t.common.close}
            </button>
          </div>
        </div>
      )}

      {/* Toast Notifications Stack */}
      <div
        aria-live="polite"
        className="fixed top-16 right-4 z-50 space-y-2 max-w-xs w-full pointer-events-none"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto rounded-xl border p-3 shadow-xl text-xs flex items-start justify-between gap-2 bg-white dark:bg-slate-900 ${
              toast.type === 'error'
                ? 'border-red-500/40 text-red-700 dark:text-red-300'
                : toast.type === 'warning'
                  ? 'border-amber-500/40 text-amber-700 dark:text-amber-300'
                  : 'border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
            }`}
          >
            <div className="min-w-0">
              <p className="font-bold">{toast.title}</p>
              <p className="text-slate-600 dark:text-slate-300 break-words mt-0.5">
                {toast.message}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((item) => item.id !== toast.id))}
              className="text-slate-400 hover:text-slate-600 shrink-0"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
