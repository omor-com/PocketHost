import React, { useState } from 'react';
import { Activity, ExternalLink, GitCommitHorizontal, RotateCcw } from 'lucide-react';
import type { TranslationBundle } from '../i18n/translations';
import type { ActivityLogEntry, CommitDetail, CommitInfo, RepoConfig } from '../types';
import { GitHubApiService } from '../services/githubApi';
import { openExternalUrl } from '../utils/externalLinks';

interface HistoryViewProps {
  t: TranslationBundle;
  github: GitHubApiService | null;
  activeRepo: RepoConfig;
  commits: CommitInfo[];
  activityLog: ActivityLogEntry[];
  isOffline: boolean;
  onRefreshCommits: (filePathFilter?: string) => Promise<void>;
  onLogActivity: (
    action: 'rollback',
    target: string,
    status: 'success' | 'partial' | 'error',
    message: string
  ) => void;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', title: string, message: string) => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  t,
  github,
  activeRepo,
  commits,
  activityLog,
  isOffline,
  onRefreshCommits,
  onLogActivity,
  onNotify,
}) => {
  const [filePathFilter, setFilePathFilter] = useState('');
  const [inspectingCommit, setInspectingCommit] = useState<CommitDetail | null>(null);
  const [selectedRestoreFiles, setSelectedRestoreFiles] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  async function handleInspectCommit(sha: string) {
    if (!github || isOffline) return;
    setBusy(true);
    try {
      const detail = await github.getCommitDetail(activeRepo.owner, activeRepo.name, sha);
      setInspectingCommit(detail);
      const restorable = (detail.files || [])
        .filter((f) => f.status !== 'removed')
        .map((f) => f.filename);
      setSelectedRestoreFiles(new Set(restorable));
    } catch (err) {
      onNotify(
        'error',
        'Commit Detail Failed',
        err instanceof Error ? err.message : 'Could not load commit details.'
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmRestore() {
    if (!github || !inspectingCommit || selectedRestoreFiles.size === 0 || isOffline) return;
    setBusy(true);
    try {
      const results = await github.restoreFilesFromCommit({
        owner: activeRepo.owner,
        repo: activeRepo.name,
        branch: activeRepo.branch,
        targetCommitSha: inspectingCommit.sha,
        filePaths: Array.from(selectedRestoreFiles),
      });
      const ok = results.filter((r) => r.ok).length;
      const fail = results.filter((r) => !r.ok).length;
      onLogActivity(
        'rollback',
        inspectingCommit.sha.slice(0, 7),
        fail > 0 ? (ok > 0 ? 'partial' : 'error') : 'success',
        `Restored ${ok} file(s) from commit ${inspectingCommit.sha.slice(0, 7)} (${fail} failed)`
      );
      onNotify(
        fail > 0 ? 'warning' : 'success',
        'Safe Restore Complete',
        `${ok} file(s) restored via new commit, ${fail} failed.`
      );
      setInspectingCommit(null);
      await onRefreshCommits(filePathFilter.trim() || undefined);
    } catch (err) {
      onNotify('error', 'Restore Failed', err instanceof Error ? err.message : 'Restore failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
          {t.history.title}
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
          {activeRepo.owner}/{activeRepo.name} · {activeRepo.branch}
        </p>
      </div>

      {/* Commit History + File History Filter */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <GitCommitHorizontal className="w-4 h-4 text-emerald-500" />
            <span>{t.history.commitsTitle}</span>
          </h3>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void onRefreshCommits(filePathFilter.trim() || undefined);
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={filePathFilter}
              onChange={(e) => setFilePathFilter(e.target.value)}
              placeholder="Filter by file path (optional)"
              className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-mono"
            />
            <button
              type="submit"
              disabled={isOffline}
              className="min-h-[38px] px-3.5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-semibold disabled:opacity-50"
            >
              Filter
            </button>
          </form>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400">{t.history.restoreSafetyNote}</p>

        {commits.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-4">{t.common.empty}</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {commits.map((commit) => (
              <div
                key={commit.sha}
                className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {commit.commit.message.split('\n')[0]}
                  </p>
                  <p className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                    {commit.sha.slice(0, 7)} · {commit.commit.author.name} ·{' '}
                    {new Date(commit.commit.author.date).toLocaleString()}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy || isOffline || !github}
                    onClick={() => void handleInspectCommit(commit.sha)}
                    className="min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{t.history.restoreCommitBtn}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void openExternalUrl(commit.html_url)}
                    className="min-h-[36px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-emerald-500"
                    aria-label="Open commit on GitHub"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Studio Activity Log */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Activity className="w-4 h-4 text-emerald-500" />
          <span>{t.history.appActivityTitle}</span>
        </h3>

        {activityLog.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-4">{t.common.empty}</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {activityLog.map((entry) => (
              <div key={entry.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                    {entry.message}
                  </p>
                  <p className="font-mono text-slate-500 dark:text-slate-400 truncate">
                    {entry.status} · {entry.action} · {entry.target}
                  </p>
                </div>
                <span className="text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                  {new Date(entry.timestamp).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Safe Forward Restore Modal */}
      {inspectingCommit && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {t.history.restoreConfirmTitle}
            </h3>
            <p className="text-xs font-mono text-slate-500">
              Target Commit: {inspectingCommit.sha.slice(0, 7)} · {inspectingCommit.commit.message}
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {t.history.restoreSafetyNote}
            </p>

            <div className="max-h-60 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
              {(inspectingCommit.files || []).map((file) => {
                const disabled = file.status === 'removed';
                return (
                  <label
                    key={file.filename}
                    className="p-3 flex items-center justify-between gap-2 text-xs cursor-pointer"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        disabled={disabled}
                        checked={selectedRestoreFiles.has(file.filename)}
                        onChange={(e) => {
                          const next = new Set(selectedRestoreFiles);
                          if (e.target.checked) next.add(file.filename);
                          else next.delete(file.filename);
                          setSelectedRestoreFiles(next);
                        }}
                        className="accent-emerald-500"
                      />
                      <span className="font-mono truncate text-slate-900 dark:text-slate-100">
                        {file.filename}
                      </span>
                    </div>
                    <span className="font-mono text-slate-500 shrink-0">
                      {file.status} (+{file.additions}/-{file.deletions})
                    </span>
                  </label>
                );
              })}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setInspectingCommit(null)}
                className="min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-medium"
              >
                {t.common.cancel}
              </button>
              <button
                type="button"
                disabled={busy || selectedRestoreFiles.size === 0}
                onClick={() => void handleConfirmRestore()}
                className="min-h-[40px] px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-bold"
              >
                {busy ? t.common.loading : `Restore ${selectedRestoreFiles.size} file(s)`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
