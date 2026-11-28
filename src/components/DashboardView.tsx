import React from 'react';
import {
  Activity,
  AlertCircle,
  Copy,
  ExternalLink,
  FileCode2,
  FolderOpen,
  FolderPlus,
  GitBranch,
  Globe,
  Image as ImageIcon,
  RefreshCw,
  Rocket,
  Settings,
  Upload,
} from 'lucide-react';
import type { TranslationBundle } from '../i18n/translations';
import type {
  ActivityLogEntry,
  AppTab,
  CommitInfo,
  GitHubPagesInfo,
  GitHubRepoMeta,
  RateLimitInfo,
  RepoConfig,
  WorkflowRun,
} from '../types';
import { resolveRepoUrl } from '../services/urlManager';
import { openExternalUrl } from '../utils/externalLinks';

interface DashboardViewProps {
  t: TranslationBundle;
  hasCredentials: boolean;
  isOffline: boolean;
  loading: boolean;
  apiError: string | null;
  activeRepo: RepoConfig;
  repoMeta: GitHubRepoMeta | null;
  pagesInfo: GitHubPagesInfo | null;
  latestCommit: CommitInfo | null;
  latestWorkflowRun: WorkflowRun | null;
  rateLimit: RateLimitInfo | null;
  activityLog: ActivityLogEntry[];
  fileCount: number;
  folderCount: number;
  onRefresh: () => void;
  onNavigateTab: (tab: AppTab) => void;
  onOpenQuickEditor: () => void;
  onOpenQuickFolder: () => void;
  onOpenQuickBulkUpload: () => void;
  onCopyUrl: (url: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  t,
  hasCredentials,
  isOffline,
  loading,
  apiError,
  activeRepo,
  repoMeta,
  pagesInfo,
  latestCommit,
  latestWorkflowRun,
  rateLimit,
  activityLog,
  fileCount,
  folderCount,
  onRefresh,
  onNavigateTab,
  onOpenQuickEditor,
  onOpenQuickFolder,
  onOpenQuickBulkUpload,
  onCopyUrl,
}) => {
  const rootUrls = resolveRepoUrl(activeRepo, '');
  const repoHtmlUrl =
    repoMeta?.html_url || `https://github.com/${activeRepo.owner}/${activeRepo.name}`;

  if (!hasCredentials) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
            <Settings className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              {t.common.noCredentialsTitle}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl leading-relaxed">
              {t.common.noCredentialsDesc}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigateTab('settings')}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm transition"
        >
          {t.common.goToSettings}
        </button>
      </div>
    );
  }

  const quickActions = [
    {
      label: t.dashboard.actions.createFile,
      icon: FileCode2,
      onClick: onOpenQuickEditor,
      disabled: isOffline,
    },
    {
      label: t.dashboard.actions.createFolder,
      icon: FolderPlus,
      onClick: onOpenQuickFolder,
      disabled: isOffline,
    },
    {
      label: t.dashboard.actions.uploadFiles,
      icon: Upload,
      onClick: onOpenQuickBulkUpload,
      disabled: isOffline,
    },
    {
      label: t.dashboard.actions.openExplorer,
      icon: FolderOpen,
      onClick: () => onNavigateTab('files'),
      disabled: false,
    },
    {
      label: t.dashboard.actions.uploadImage,
      icon: ImageIcon,
      onClick: () => onNavigateTab('assets'),
      disabled: isOffline,
    },
    {
      label: t.dashboard.actions.copyWebsiteUrl,
      icon: Copy,
      onClick: () => onCopyUrl(rootUrls.preferredWebsiteUrl),
      disabled: false,
    },
    {
      label: t.dashboard.actions.manageDomain,
      icon: Globe,
      onClick: () => onNavigateTab('domains'),
      disabled: false,
    },
    {
      label: t.dashboard.actions.inspectDeployments,
      icon: Rocket,
      onClick: () => onNavigateTab('deployments'),
      disabled: false,
    },
    {
      label: t.dashboard.actions.openGitHub,
      icon: ExternalLink,
      onClick: () => void openExternalUrl(repoHtmlUrl),
      disabled: false,
    },
  ];

  const domainStatusLabel = activeRepo.domain?.hostname
    ? `${activeRepo.domain.hostname} (${activeRepo.domain.status})`
    : pagesInfo?.cname
      ? `${pagesInfo.cname} (Pages CNAME)`
      : 'GitHub Pages Default';

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t.dashboard.title}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
            {activeRepo.owner}/{activeRepo.name} · {activeRepo.branch}
            {repoMeta ? ` · ${repoMeta.private ? 'Private' : 'Public'}` : ''}
          </p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading || isOffline}
          className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium text-slate-700 dark:text-slate-200 flex items-center gap-2 disabled:opacity-50 transition"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>{t.common.refresh}</span>
        </button>
      </div>

      {apiError && (
        <div
          role="alert"
          className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 flex items-start gap-3 text-sm text-red-700 dark:text-red-300"
        >
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold">GitHub API Error</p>
            <p className="text-xs leading-relaxed">{apiError}</p>
          </div>
        </div>
      )}

      {/* Primary KPI Grid (real data only) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t.dashboard.activeRepository}
          </p>
          <p className="text-base font-bold font-mono text-slate-900 dark:text-white truncate">
            {activeRepo.owner}/{activeRepo.name}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            <GitBranch className="w-3.5 h-3.5 inline mr-1" />
            {activeRepo.branch}
            {repoMeta?.default_branch && repoMeta.default_branch !== activeRepo.branch
              ? ` (default: ${repoMeta.default_branch})`
              : ''}
            {' · '}
            {fileCount} files / {folderCount} folders
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t.dashboard.pagesStatus}
          </p>
          <p className="text-base font-bold text-slate-900 dark:text-white truncate">
            {pagesInfo ? pagesInfo.status || 'Configured' : 'Not detected via API'}
          </p>
          <p className="text-xs font-mono text-emerald-600 dark:text-emerald-400 truncate">
            {rootUrls.preferredWebsiteUrl}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t.dashboard.customDomain}
          </p>
          <p className="text-base font-bold text-slate-900 dark:text-white truncate">
            {activeRepo.domain?.hostname || pagesInfo?.cname || 'None'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
            {domainStatusLabel}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t.dashboard.rateLimit}
          </p>
          <p className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {rateLimit ? `${rateLimit.remaining} / ${rateLimit.limit}` : '—'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {rateLimit
              ? `Reset ${new Date(rateLimit.resetAt).toLocaleTimeString()}`
              : 'Fetched on next GitHub call'}
          </p>
        </div>
      </div>

      {/* Latest Commit & Latest Workflow Run */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {t.dashboard.latestCommit}
            </h3>
            <button
              type="button"
              onClick={() => onNavigateTab('history')}
              className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
            >
              {t.nav.history}
            </button>
          </div>
          {loading && !latestCommit ? (
            <div className="h-12 rounded-xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
          ) : latestCommit ? (
            <div className="space-y-1">
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100 line-clamp-2">
                {latestCommit.commit.message}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {latestCommit.sha.slice(0, 7)} · {latestCommit.commit.author.name} ·{' '}
                {new Date(latestCommit.commit.author.date).toLocaleString()}
              </p>
            </div>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">{t.common.empty}</p>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {t.deployments.workflowsTitle}
            </h3>
            <button
              type="button"
              onClick={() => onNavigateTab('deployments')}
              className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
            >
              {t.nav.deployments}
            </button>
          </div>
          {loading && !latestWorkflowRun ? (
            <div className="h-12 rounded-xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
          ) : latestWorkflowRun ? (
            <div className="space-y-1">
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                #{latestWorkflowRun.run_number} ·{' '}
                {latestWorkflowRun.display_title || latestWorkflowRun.name}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {latestWorkflowRun.conclusion || latestWorkflowRun.status} ·{' '}
                {latestWorkflowRun.head_branch} ·{' '}
                {new Date(latestWorkflowRun.updated_at).toLocaleString()}
              </p>
            </div>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t.deployments.noWorkflows}
            </p>
          )}
        </div>
      </div>

      {/* Quick Actions */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
          {t.dashboard.quickActions}
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          {quickActions.map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.label}
                type="button"
                onClick={action.onClick}
                disabled={action.disabled}
                className="min-h-[48px] px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:border-emerald-500/50 text-left flex items-center gap-2.5 text-xs font-semibold text-slate-800 dark:text-slate-200 disabled:opacity-50 transition"
              >
                <Icon className="w-4 h-4 text-emerald-500 shrink-0" />
                <span className="truncate">{action.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Recent Studio Operations */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Activity className="w-4 h-4 text-emerald-500" />
            <span>{t.dashboard.recentActivity}</span>
          </h3>
          <button
            type="button"
            onClick={() => onNavigateTab('history')}
            className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
          >
            {t.nav.history}
          </button>
        </div>

        {activityLog.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-2">{t.common.empty}</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {activityLog.slice(0, 6).map((entry) => (
              <div key={entry.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                    {entry.message}
                  </p>
                  <p className="text-slate-500 dark:text-slate-400 font-mono truncate">
                    {entry.action} · {entry.target}
                  </p>
                </div>
                <span className="text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                  {new Date(entry.timestamp).toLocaleTimeString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
