import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Copy,
  FileCode2,
  FolderPlus,
  Globe,
  Image as ImageIcon,
  Rocket,
  Search,
  Upload,
  X,
} from 'lucide-react';
import type { TranslationBundle } from '../i18n/translations';
import type { AppTab, RepoConfig, RepoTreeItem, WorkflowRun } from '../types';

interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
  t: TranslationBundle;
  repos: RepoConfig[];
  activeRepo: RepoConfig;
  treeItems: RepoTreeItem[];
  workflowRuns: WorkflowRun[];
  onSwitchRepo: (repoId: string) => void;
  onNavigateTab: (tab: AppTab) => void;
  onOpenFileInEditor: (path: string) => void;
  onCopyLiveUrl: () => void;
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  open,
  onClose,
  t,
  repos,
  treeItems,
  workflowRuns,
  onSwitchRepo,
  onNavigateTab,
  onOpenFileInEditor,
  onCopyLiveUrl,
}) => {
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'html' | 'image' | 'code'>('all');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open]);

  const filteredFiles = useMemo(() => {
    const q = query.trim().toLowerCase();
    return treeItems
      .filter((item) => item.type === 'blob' && !item.path.endsWith('.gitkeep'))
      .filter((item) => {
        if (typeFilter === 'html' && !/\.(html?|md)$/i.test(item.path)) return false;
        if (typeFilter === 'image' && !/\.(png|jpe?g|webp|gif|svg|ico)$/i.test(item.path)) {
          return false;
        }
        if (typeFilter === 'code' && !/\.(css|js|ts|json|ya?ml|xml)$/i.test(item.path)) {
          return false;
        }
        return !q || item.path.toLowerCase().includes(q);
      })
      .slice(0, 20);
  }, [treeItems, query, typeFilter]);

  const matchingRepos = useMemo(() => {
    const q = query.trim().toLowerCase();
    return repos.filter(
      (r) =>
        !q ||
        r.name.toLowerCase().includes(q) ||
        r.owner.toLowerCase().includes(q) ||
        (r.domain?.hostname || '').toLowerCase().includes(q)
    );
  }, [repos, query]);

  const matchingRuns = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return workflowRuns
      .filter(
        (run) =>
          run.name.toLowerCase().includes(q) ||
          (run.display_title || '').toLowerCase().includes(q) ||
          run.head_branch.toLowerCase().includes(q)
      )
      .slice(0, 5);
  }, [workflowRuns, query]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.common.search}
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-start justify-center p-4 pt-12 sm:pt-20"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.common.search}
            className="w-full bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center gap-1.5 overflow-x-auto">
          {(['all', 'html', 'image', 'code'] as const).map((filterKey) => (
            <button
              key={filterKey}
              type="button"
              onClick={() => setTypeFilter(filterKey)}
              className={`px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition ${
                typeFilter === filterKey
                  ? 'bg-emerald-500 text-slate-950 font-semibold'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {filterKey.toUpperCase()}
            </button>
          ))}
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-3 space-y-4 custom-scrollbar">
          {/* Quick Actions */}
          <div className="space-y-1.5">
            <p className="px-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
              {t.dashboard.quickActions}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onNavigateTab('files');
                  onClose();
                }}
                className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-left bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200"
              >
                <FileCode2 className="w-3.5 h-3.5 text-emerald-500" />
                <span className="truncate">{t.dashboard.actions.createFile}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onNavigateTab('files');
                  onClose();
                }}
                className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-left bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200"
              >
                <FolderPlus className="w-3.5 h-3.5 text-cyan-500" />
                <span className="truncate">{t.dashboard.actions.createFolder}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onNavigateTab('assets');
                  onClose();
                }}
                className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-left bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200"
              >
                <ImageIcon className="w-3.5 h-3.5 text-teal-500" />
                <span className="truncate">{t.dashboard.actions.uploadImage}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onCopyLiveUrl();
                  onClose();
                }}
                className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-left bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200"
              >
                <Copy className="w-3.5 h-3.5 text-emerald-500" />
                <span className="truncate">{t.dashboard.actions.copyWebsiteUrl}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onNavigateTab('domains');
                  onClose();
                }}
                className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-left bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200"
              >
                <Globe className="w-3.5 h-3.5 text-indigo-400" />
                <span className="truncate">{t.dashboard.actions.manageDomain}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onNavigateTab('deployments');
                  onClose();
                }}
                className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-left bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200"
              >
                <Rocket className="w-3.5 h-3.5 text-amber-400" />
                <span className="truncate">{t.dashboard.actions.inspectDeployments}</span>
              </button>
            </div>
          </div>

          {/* Matching Repositories & Domains */}
          {matchingRepos.length > 0 && (
            <div className="space-y-1">
              <p className="px-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                {t.nav.repositories}
              </p>
              {matchingRepos.map((repo) => (
                <button
                  key={repo.id}
                  type="button"
                  onClick={() => {
                    onSwitchRepo(repo.id);
                    onClose();
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs hover:bg-slate-100 dark:hover:bg-slate-800 text-left"
                >
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                    {repo.owner}/{repo.name}
                  </span>
                  <span className="text-slate-500 dark:text-slate-400 font-mono">
                    {repo.domain?.hostname || repo.branch}
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Matching Files */}
          <div className="space-y-1">
            <p className="px-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
              {t.nav.files} ({filteredFiles.length})
            </p>
            {filteredFiles.length === 0 ? (
              <p className="px-3 py-2 text-xs text-slate-500">{t.common.empty}</p>
            ) : (
              filteredFiles.map((file) => (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => {
                    onOpenFileInEditor(file.path);
                    onClose();
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs hover:bg-slate-100 dark:hover:bg-slate-800 text-left"
                >
                  <span className="font-mono text-slate-800 dark:text-slate-200 truncate">
                    {file.path}
                  </span>
                  <span className="text-slate-500 tabular-nums shrink-0 ml-2">
                    {typeof file.size === 'number' ? `${(file.size / 1024).toFixed(1)} KB` : ''}
                  </span>
                </button>
              ))
            )}
          </div>

          {/* Matching Workflow Runs */}
          {matchingRuns.length > 0 && (
            <div className="space-y-1">
              <p className="px-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                {t.nav.deployments}
              </p>
              {matchingRuns.map((run) => (
                <button
                  key={run.id}
                  type="button"
                  onClick={() => {
                    onNavigateTab('deployments');
                    onClose();
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs hover:bg-slate-100 dark:hover:bg-slate-800 text-left"
                >
                  <span className="text-slate-800 dark:text-slate-200 truncate">
                    #{run.run_number} {run.display_title || run.name}
                  </span>
                  <span className="text-slate-500 font-mono shrink-0 ml-2">
                    {run.conclusion || run.status}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
