import React, { useState } from 'react';
import { Check, Database, GitBranch, Plus, Trash2 } from 'lucide-react';
import type { TranslationBundle } from '../i18n/translations';
import type { GitHubBranch, RepoConfig } from '../types';

interface RepositoriesViewProps {
  t: TranslationBundle;
  defaultOwner: string;
  repos: RepoConfig[];
  activeRepo: RepoConfig;
  branches: GitHubBranch[];
  isOffline: boolean;
  onAddRepo: (owner: string, name: string, branch: string) => void;
  onSwitchRepo: (repoId: string) => void;
  onRemoveRepo: (repoId: string) => void;
  onUpdateRepoConfig: (repoId: string, patch: Partial<RepoConfig>) => void;
}

export const RepositoriesView: React.FC<RepositoriesViewProps> = ({
  t,
  defaultOwner,
  repos,
  activeRepo,
  branches,
  isOffline,
  onAddRepo,
  onSwitchRepo,
  onRemoveRepo,
  onUpdateRepoConfig,
}) => {
  const [ownerInput, setOwnerInput] = useState(defaultOwner || 'halalcodes');
  const [repoNameInput, setRepoNameInput] = useState('');
  const [branchInput, setBranchInput] = useState('main');
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [basePathDraft, setBasePathDraft] = useState(activeRepo.publishingBasePath || '');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanOwner = ownerInput.trim() || defaultOwner || 'halalcodes';
    const cleanName = repoNameInput.trim().replace(/[^a-zA-Z0-9._-]/g, '');
    if (!cleanName) return;
    onAddRepo(cleanOwner, cleanName, branchInput.trim() || 'main');
    setRepoNameInput('');
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
          {t.nav.repositories}
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Multi-Repository Manager — switch repositories without losing settings or remote GitHub data.
        </p>
      </div>

      {/* Add Repository Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
      >
        <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Plus className="w-4 h-4 text-emerald-500" />
          <span>{t.common.addRepo}</span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Owner / Org
            </label>
            <input
              type="text"
              value={ownerInput}
              onChange={(e) => setOwnerInput(e.target.value)}
              placeholder="halalcodes"
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Repository Name
            </label>
            <input
              type="text"
              value={repoNameInput}
              onChange={(e) => setRepoNameInput(e.target.value)}
              placeholder="pockethost2"
              required
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Branch
            </label>
            <input
              type="text"
              value={branchInput}
              onChange={(e) => setBranchInput(e.target.value)}
              placeholder="main"
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
            />
          </div>
        </div>

        <button
          type="submit"
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm transition"
        >
          {t.common.addRepo}
        </button>
      </form>

      {/* Active Repo Branch & Publishing Config */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <GitBranch className="w-4 h-4 text-emerald-500" />
          <span>
            Active Repository Settings ({activeRepo.owner}/{activeRepo.name})
          </span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Working Branch
            </label>
            <div className="flex gap-2">
              {branches.length > 0 ? (
                <select
                  value={activeRepo.branch}
                  disabled={isOffline}
                  onChange={(e) => onUpdateRepoConfig(activeRepo.id, { branch: e.target.value })}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-500"
                >
                  {branches.map((b) => (
                    <option key={b.name} value={b.name}>
                      {b.name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={activeRepo.branch}
                  onChange={(e) =>
                    onUpdateRepoConfig(activeRepo.id, { branch: e.target.value.trim() || 'main' })
                  }
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100"
                />
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Custom Publishing Base Path (Optional)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={basePathDraft}
                onChange={(e) => setBasePathDraft(e.target.value)}
                placeholder={`Default: /${activeRepo.name}/ or / for *.github.io`}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={() =>
                  onUpdateRepoConfig(activeRepo.id, {
                    publishingBasePath: basePathDraft.trim() || undefined,
                  })
                }
                className="min-h-[44px] px-4 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-semibold"
              >
                {t.common.save}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Saved Repositories List */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
          Saved Repositories ({repos.length})
        </h3>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {repos.map((repo) => {
            const isActive = repo.id === activeRepo.id;
            const confirming = confirmRemoveId === repo.id;
            return (
              <div
                key={repo.id}
                className="py-3 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      isActive
                        ? 'bg-emerald-500/15 text-emerald-500'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                    }`}
                  >
                    <Database className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold font-mono text-slate-900 dark:text-white truncate">
                      {repo.owner}/{repo.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono truncate">
                      Branch: {repo.branch}
                      {repo.domain?.hostname ? ` · ${repo.domain.hostname}` : ''}
                      {isActive ? ` · ${t.common.active}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {!isActive && (
                    <button
                      type="button"
                      onClick={() => onSwitchRepo(repo.id)}
                      className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs transition"
                    >
                      {t.common.switchRepo}
                    </button>
                  )}
                  {isActive && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400 px-2">
                      <Check className="w-3.5 h-3.5" />
                      {t.common.active}
                    </span>
                  )}

                  {repos.length > 1 && (
                    <>
                      {confirming ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onRemoveRepo(repo.id);
                              setConfirmRemoveId(null);
                            }}
                            className="min-h-[40px] px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-semibold"
                          >
                            {t.common.confirm}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmRemoveId(null)}
                            className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300"
                          >
                            {t.common.cancel}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveId(repo.id)}
                          aria-label={`Remove ${repo.name}`}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-red-500 transition"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
          Removing a saved repository only removes it from PocketHost Studio&apos;s local list; it never deletes your GitHub repository.
        </p>
      </div>
    </div>
  );
};
