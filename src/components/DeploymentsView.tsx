import React, { useState } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  Link2,
  Play,
  RefreshCw,
  Rocket,
  ShieldCheck,
} from 'lucide-react';
import type { TranslationBundle } from '../i18n/translations';
import type {
  BrokenLinkFinding,
  GitHubPagesInfo,
  RepoConfig,
  RepoTreeItem,
  WorkflowRun,
} from '../types';
import { GitHubApiService } from '../services/githubApi';
import { scanBrokenLinks } from '../services/linkChecker';
import { resolveRepoUrl } from '../services/urlManager';
import { openExternalUrl } from '../utils/externalLinks';

interface DeploymentsViewProps {
  t: TranslationBundle;
  github: GitHubApiService | null;
  activeRepo: RepoConfig;
  pagesInfo: GitHubPagesInfo | null;
  workflowRuns: WorkflowRun[];
  workflows: Array<{ id: number; name: string; path: string; state: string }>;
  treeItems: RepoTreeItem[];
  isOffline: boolean;
  loading: boolean;
  onRefresh: () => Promise<void>;
  onLogActivity: (
    action: 'workflow_dispatch',
    target: string,
    status: 'success' | 'error',
    message: string
  ) => void;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', title: string, message: string) => void;
}

export const DeploymentsView: React.FC<DeploymentsViewProps> = ({
  t,
  github,
  activeRepo,
  pagesInfo,
  workflowRuns,
  workflows,
  treeItems,
  isOffline,
  loading,
  onRefresh,
  onLogActivity,
  onNotify,
}) => {
  const [dispatchingId, setDispatchingId] = useState<number | null>(null);
  const [scanningLinks, setScanningLinks] = useState(false);
  const [linkFindings, setLinkFindings] = useState<BrokenLinkFinding[] | null>(null);

  const rootUrls = resolveRepoUrl(activeRepo, '');

  async function handleDispatch(wfId: number, wfName: string) {
    if (!github || isOffline) return;
    setDispatchingId(wfId);
    try {
      await github.dispatchWorkflow(activeRepo.owner, activeRepo.name, wfId, activeRepo.branch);
      onLogActivity(
        'workflow_dispatch',
        wfName,
        'success',
        `Dispatched workflow "${wfName}" on ${activeRepo.branch}`
      );
      onNotify(
        'success',
        'Workflow Dispatched',
        `Triggered "${wfName}" on branch ${activeRepo.branch}. Refreshing runs shortly.`
      );
      setTimeout(() => void onRefresh(), 2000);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Workflow dispatch failed.';
      onLogActivity('workflow_dispatch', wfName, 'error', msg);
      onNotify(
        'error',
        'Dispatch Failed',
        `${msg} Ensure the workflow includes a "workflow_dispatch:" trigger and your token has workflow scope.`
      );
    } finally {
      setDispatchingId(null);
    }
  }

  async function handleRunLinkScan() {
    if (!github || isOffline) return;
    const eligible = treeItems
      .filter(
        (i) =>
          i.type === 'blob' &&
          /\.(html?|css|js|mjs|md|markdown)$/i.test(i.path) &&
          (i.size || 0) < 350_000
      )
      .slice(0, 35);

    if (eligible.length === 0) {
      setLinkFindings([]);
      return;
    }

    setScanningLinks(true);
    try {
      const files = [];
      for (const item of eligible) {
        const res = await github.getFileContent(
          activeRepo.owner,
          activeRepo.name,
          item.path,
          activeRepo.branch
        );
        files.push({ path: res.path, content: res.contentText });
      }
      const findings = scanBrokenLinks(activeRepo, files, treeItems);
      setLinkFindings(findings);
    } catch (err) {
      onNotify('error', 'Link Scan Failed', err instanceof Error ? err.message : 'Scan error.');
    } finally {
      setScanningLinks(false);
    }
  }

  const internalErrors = (linkFindings || []).filter((f) => f.category !== 'external_unverified');
  const externalRefs = (linkFindings || []).filter((f) => f.category === 'external_unverified');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t.deployments.title}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
            {activeRepo.owner}/{activeRepo.name} · {activeRepo.branch}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void onRefresh()}
          disabled={loading || isOffline}
          className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold flex items-center gap-2 disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>{t.common.refresh}</span>
        </button>
      </div>

      {/* GitHub Pages Real State */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Rocket className="w-4 h-4 text-emerald-500" />
          <span>GitHub Pages Configuration</span>
        </h3>
        {pagesInfo ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <span className="text-slate-500 dark:text-slate-400 block">Build Status</span>
              <span className="font-mono font-bold text-slate-900 dark:text-white">
                {pagesInfo.status || 'Unknown'}
              </span>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400 block">Source</span>
              <span className="font-mono text-slate-900 dark:text-white">
                {pagesInfo.source ? `${pagesInfo.source.branch} (${pagesInfo.source.path})` : 'GitHub Actions'}
              </span>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400 block">Live URL</span>
              <button
                type="button"
                onClick={() => void openExternalUrl(pagesInfo.html_url || rootUrls.preferredWebsiteUrl)}
                className="font-mono text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1"
              >
                <span className="truncate">{pagesInfo.html_url || rootUrls.preferredWebsiteUrl}</span>
                <ExternalLink className="w-3 h-3 shrink-0" />
              </button>
            </div>
          </div>
        ) : (
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            GitHub Pages metadata is unavailable or Pages is not enabled yet for{' '}
            <span className="font-mono">{activeRepo.owner}/{activeRepo.name}</span>. Uploading files does not automatically enable GitHub Pages—enable Pages under Repository Settings → Pages (GitHub Actions source) and configure <span className="font-mono">.github/workflows/website.yml</span>.
          </p>
        )}
      </div>

      {/* Dispatchable Workflows */}
      {workflows.length > 0 && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Configured Workflows ({workflows.length})
          </h3>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {workflows.map((wf) => (
              <div key={wf.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">{wf.name}</p>
                  <p className="font-mono text-slate-500 dark:text-slate-400">
                    {wf.path} · {wf.state}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isOffline || dispatchingId === wf.id}
                  onClick={() => void handleDispatch(wf.id, wf.name)}
                  className="min-h-[38px] px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-semibold flex items-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{t.deployments.triggerDispatch}</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Workflow Runs */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
          {t.deployments.workflowsTitle}
        </h3>

        {workflowRuns.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-4">{t.deployments.noWorkflows}</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {workflowRuns.map((run) => {
              const stateText = run.conclusion || run.status;
              const isSuccess = stateText === 'success';
              const isFail = stateText === 'failure' || stateText === 'timed_out';
              return (
                <div
                  key={run.id}
                  className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                      #{run.run_number} · {run.display_title || run.name}
                    </p>
                    <p className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                      <span
                        className={
                          isSuccess
                            ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                            : isFail
                              ? 'text-red-500 font-semibold'
                              : 'text-amber-500 font-semibold'
                        }
                      >
                        {stateText}
                      </span>
                      {' · '}
                      {run.head_branch} · {run.head_sha.slice(0, 7)} ·{' '}
                      {new Date(run.updated_at).toLocaleString()}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => void openExternalUrl(run.html_url)}
                    className="min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5"
                  >
                    <span>{t.deployments.openRunLogs}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Broken Link Checker */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Link2 className="w-4 h-4 text-emerald-500" />
              <span>{t.deployments.linkCheckerTitle}</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Checks HTML, CSS url(), JS relative assets, and Markdown links against branch files.
            </p>
          </div>
          <button
            type="button"
            disabled={!github || scanningLinks || isOffline}
            onClick={() => void handleRunLinkScan()}
            className="min-h-[40px] px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-bold"
          >
            {scanningLinks ? t.common.loading : t.deployments.scanLinksBtn}
          </button>
        </div>

        {linkFindings && (
          <div className="space-y-3">
            <div className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-2">
              {internalErrors.length === 0 ? (
                <>
                  <ShieldCheck className="w-4 h-4 text-emerald-500" />
                  <span>
                    No unresolved internal references found ({externalRefs.length} external links preserved separately).
                  </span>
                </>
              ) : (
                <>
                  <AlertTriangle className="w-4 h-4 text-amber-500" />
                  <span>
                    Found {internalErrors.length} internal/malformed issue(s) and {externalRefs.length} external link(s).
                  </span>
                </>
              )}
            </div>

            {internalErrors.length > 0 && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 max-h-64 overflow-y-auto">
                {internalErrors.map((item, idx) => (
                  <div key={idx} className="p-3 text-xs space-y-0.5">
                    <p className="font-mono font-semibold text-red-500">
                      {item.filePath}:{item.line} · {item.category}
                    </p>
                    <p className="font-mono text-slate-800 dark:text-slate-200 break-all">
                      {item.reference}
                    </p>
                    <p className="text-slate-500 dark:text-slate-400">{item.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
