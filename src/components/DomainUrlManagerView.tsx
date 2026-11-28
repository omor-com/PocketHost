import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Globe,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import type { TranslationBundle } from '../i18n/translations';
import type {
  DomainConfig,
  GitHubPagesInfo,
  RepoConfig,
  RepoTreeItem,
  UrlMigrationRollbackSnapshot,
  UrlRewritePlan,
} from '../types';
import { GitHubApiService, utf8ToBase64 } from '../services/githubApi';
import {
  getDnsInstructions,
  mergeDomainState,
  validateCustomDomain,
  verifyDomainDnsViaDoh,
} from '../services/domainManager';
import {
  applyApprovedUrlRewrites,
  buildUrlMigrationDryRun,
  getPagesOriginUrl,
  resolveRepoUrl,
  type FileTextEntry,
} from '../services/urlManager';

interface DomainUrlManagerViewProps {
  t: TranslationBundle;
  github: GitHubApiService | null;
  activeRepo: RepoConfig;
  pagesInfo: GitHubPagesInfo | null;
  treeItems: RepoTreeItem[];
  isOffline: boolean;
  onUpdateRepoConfig: (repoId: string, patch: Partial<RepoConfig>) => void;
  onRefreshRepoData: () => Promise<void>;
  onCopyText: (text: string, label?: string) => void;
  onLogActivity: (
    action: 'domain_update' | 'url_migration',
    target: string,
    status: 'success' | 'partial' | 'error',
    message: string
  ) => void;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', title: string, message: string) => void;
}

export const DomainUrlManagerView: React.FC<DomainUrlManagerViewProps> = ({
  t,
  github,
  activeRepo,
  pagesInfo,
  treeItems,
  isOffline,
  onUpdateRepoConfig,
  onRefreshRepoData,
  onCopyText,
  onLogActivity,
  onNotify,
}) => {
  const [domainInput, setDomainInput] = useState(activeRepo.domain?.hostname || '');
  const [busy, setBusy] = useState(false);

  // URL Migration Dry-Run state
  const defaultFromOrigin = getPagesOriginUrl(activeRepo);
  const [fromOrigin, setFromOrigin] = useState(defaultFromOrigin);
  const [toOrigin, setToOrigin] = useState(
    activeRepo.domain?.hostname ? `https://${activeRepo.domain.hostname}` : ''
  );
  const [loadedSourceFiles, setLoadedSourceFiles] = useState<FileTextEntry[]>([]);
  const [rewritePlan, setRewritePlan] = useState<UrlRewritePlan | null>(null);
  const [rollbackSnapshot, setRollbackSnapshot] = useState<UrlMigrationRollbackSnapshot | null>(
    null
  );

  const validation = useMemo(() => validateCustomDomain(domainInput), [domainInput]);
  const dnsInstructions = useMemo(
    () => (validation.valid ? getDnsInstructions(validation.normalized, activeRepo.owner) : []),
    [validation, activeRepo.owner]
  );

  const resolvedHomeUrls = useMemo(() => resolveRepoUrl(activeRepo, 'index.html'), [activeRepo]);

  function handleSaveDomainLocal(e: React.FormEvent) {
    e.preventDefault();
    if (!validation.valid) {
      onNotify('warning', 'Invalid Domain', validation.error || 'Enter a valid domain.');
      return;
    }
    const nextDomain: DomainConfig = mergeDomainState(
      activeRepo.domain,
      validation.normalized,
      null,
      pagesInfo
    );
    onUpdateRepoConfig(activeRepo.id, { domain: nextDomain });
    setToOrigin(`https://${validation.normalized}`);
    onLogActivity('domain_update', validation.normalized, 'success', 'Saved custom domain config locally (Pending verification)');
    onNotify(
      'info',
      'Domain Saved (Pending Verification)',
      'Configure DNS records and click Verify DNS + Apply to GitHub Pages before treating it as active.'
    );
  }

  function handleRemoveDomain() {
    onUpdateRepoConfig(activeRepo.id, { domain: undefined });
    setDomainInput('');
    onLogActivity('domain_update', activeRepo.name, 'success', 'Cleared local custom domain config');
  }

  async function handleVerifyDnsAndPages() {
    if (!validation.valid || isOffline) return;
    setBusy(true);
    try {
      const dnsResult = await verifyDomainDnsViaDoh(validation.normalized, activeRepo.owner);
      let latestPages = pagesInfo;
      if (github) {
        try {
          latestPages = await github.getPagesInfo(activeRepo.owner, activeRepo.name);
        } catch {
          // Pages may not be enabled or token lacks pages read scope
        }
      }

      const nextDomain = mergeDomainState(
        activeRepo.domain,
        validation.normalized,
        dnsResult,
        latestPages
      );
      onUpdateRepoConfig(activeRepo.id, {
        domain: nextDomain,
        lastPagesInfo: latestPages,
      });

      if (dnsResult.matchesGitHubPages) {
        onNotify(
          'success',
          'DNS Records Verified',
          `Live DNS points to GitHub Pages. Status: ${nextDomain.status}`
        );
      } else {
        onNotify(
          'warning',
          'DNS Not Ready',
          dnsResult.error || 'DNS records do not yet match GitHub Pages values.'
        );
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleApplyToPagesApi() {
    if (!github || !validation.valid || isOffline) return;
    setBusy(true);
    try {
      await github.setPagesCustomDomain(
        activeRepo.owner,
        activeRepo.name,
        validation.normalized
      );
      await onRefreshRepoData();
      onLogActivity(
        'domain_update',
        validation.normalized,
        'success',
        `Updated GitHub Pages custom domain to ${validation.normalized}`
      );
      onNotify(
        'success',
        'GitHub Pages Updated',
        `Requested GitHub Pages custom domain: ${validation.normalized}. HTTPS provisioning may take several minutes.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not update GitHub Pages settings.';
      onLogActivity('domain_update', validation.normalized, 'error', msg);
      onNotify('error', 'Pages API Error', msg);
    } finally {
      setBusy(false);
    }
  }

  async function handleCommitCnameFile() {
    if (!github || !validation.valid || isOffline) return;
    setBusy(true);
    try {
      await github.putFileContent({
        owner: activeRepo.owner,
        repo: activeRepo.name,
        path: 'CNAME',
        contentBase64: utf8ToBase64(`${validation.normalized}\n`),
        message: `Configure CNAME for ${validation.normalized}`,
        branch: activeRepo.branch,
        allowOverwrite: true,
      });
      onLogActivity('domain_update', 'CNAME', 'success', `Committed CNAME (${validation.normalized})`);
      onNotify('success', 'CNAME Committed', `Committed CNAME file to ${activeRepo.branch}.`);
      await onRefreshRepoData();
    } catch (err) {
      onNotify('error', 'CNAME Commit Failed', err instanceof Error ? err.message : 'Failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRunUrlDryRun() {
    if (!github || isOffline) return;
    const eligible = treeItems
      .filter(
        (item) =>
          item.type === 'blob' &&
          /\.(html?|css|js|mjs|md|markdown)$/i.test(item.path) &&
          (item.size || 0) < 350_000
      )
      .slice(0, 35);

    if (eligible.length === 0) {
      onNotify('info', 'No Eligible Files', 'No HTML/CSS/JS/Markdown files found in this branch.');
      return;
    }

    setBusy(true);
    try {
      const loaded: FileTextEntry[] = [];
      for (const item of eligible) {
        const res = await github.getFileContent(
          activeRepo.owner,
          activeRepo.name,
          item.path,
          activeRepo.branch
        );
        loaded.push({ path: res.path, content: res.contentText });
      }
      setLoadedSourceFiles(loaded);
      const plan = buildUrlMigrationDryRun(activeRepo, loaded, fromOrigin, toOrigin);
      setRewritePlan(plan);
    } catch (err) {
      onNotify('error', 'Dry-Run Failed', err instanceof Error ? err.message : 'Scan failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleApplyUrlMigration() {
    if (!github || !rewritePlan || isOffline) return;
    const edits = applyApprovedUrlRewrites(loadedSourceFiles, rewritePlan);
    if (edits.length === 0) {
      onNotify('info', 'Nothing Selected', 'No approved URL changes to apply.');
      return;
    }

    setBusy(true);
    const snapshot: UrlMigrationRollbackSnapshot = {
      id: `rollback_${Date.now()}`,
      createdAt: new Date().toISOString(),
      repoId: activeRepo.id,
      files: edits.map((e) => ({ path: e.path, previousContent: e.previousContent })),
    };

    let ok = 0;
    let fail = 0;
    for (const edit of edits) {
      try {
        await github.putFileContent({
          owner: activeRepo.owner,
          repo: activeRepo.name,
          path: edit.path,
          contentBase64: utf8ToBase64(edit.nextContent),
          message: `Migrate internal URLs (${fromOrigin} -> ${toOrigin}) in ${edit.path}`,
          branch: activeRepo.branch,
          allowOverwrite: true,
        });
        ok++;
      } catch {
        fail++;
      }
    }

    setRollbackSnapshot(snapshot);
    setRewritePlan(null);
    setBusy(false);
    onLogActivity(
      'url_migration',
      `${ok} file(s)`,
      fail > 0 ? 'partial' : 'success',
      `URL migration committed: ${ok} succeeded, ${fail} failed`
    );
    onNotify(
      fail > 0 ? 'warning' : 'success',
      'URL Migration Applied',
      `${ok} file(s) updated, ${fail} failed. Rollback snapshot saved for this session.`
    );
    await onRefreshRepoData();
  }

  async function handleRollbackMigration() {
    if (!github || !rollbackSnapshot || isOffline) return;
    setBusy(true);
    let ok = 0;
    let fail = 0;
    for (const file of rollbackSnapshot.files) {
      try {
        await github.putFileContent({
          owner: activeRepo.owner,
          repo: activeRepo.name,
          path: file.path,
          contentBase64: utf8ToBase64(file.previousContent),
          message: `Rollback URL migration in ${file.path}`,
          branch: activeRepo.branch,
          allowOverwrite: true,
        });
        ok++;
      } catch {
        fail++;
      }
    }
    setRollbackSnapshot(null);
    setBusy(false);
    onLogActivity(
      'url_migration',
      'Rollback',
      fail > 0 ? 'partial' : 'success',
      `Rolled back ${ok} file(s), ${fail} failed`
    );
    onNotify(fail > 0 ? 'warning' : 'success', 'Rollback Complete', `${ok} restored, ${fail} failed.`);
  }

  const currentStatus = activeRepo.domain?.status || 'unconfigured';

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
          {t.domains.title}
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">{t.domains.subtitle}</p>
      </div>

      {/* Status & Fallback Banner */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
        <div>
          <span className="text-slate-500 dark:text-slate-400 block">Domain State</span>
          <span className="text-sm font-bold font-mono text-slate-900 dark:text-white">
            {currentStatus}
          </span>
          {activeRepo.domain?.dnsCheckedAt && (
            <span className="block text-slate-500 mt-0.5 tabular-nums">
              Checked {new Date(activeRepo.domain.dnsCheckedAt).toLocaleTimeString()}
            </span>
          )}
        </div>
        <div>
          <span className="text-slate-500 dark:text-slate-400 block">HTTPS Certificate</span>
          <span className="text-sm font-bold font-mono text-slate-900 dark:text-white">
            {pagesInfo?.https_enforced
              ? `Enforced (${pagesInfo.https_certificate?.state || 'active'})`
              : pagesInfo?.https_certificate?.state || 'Not verified'}
          </span>
        </div>
        <div>
          <span className="text-slate-500 dark:text-slate-400 block">
            {t.deployments.pagesFallbackLabel}
          </span>
          <div className="flex items-center gap-2 mt-0.5">
            <span className="font-mono text-emerald-600 dark:text-emerald-400 truncate">
              {resolvedHomeUrls.pagesUrl}
            </span>
            <button
              type="button"
              onClick={() => onCopyText(resolvedHomeUrls.pagesUrl, 'GitHub Pages Fallback URL')}
              className="text-slate-500 hover:text-emerald-500 shrink-0"
              aria-label="Copy fallback URL"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Domain Configuration Form */}
      <form
        onSubmit={handleSaveDomainLocal}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
      >
        <div className="space-y-1">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            {t.domains.domainInputLabel}
          </label>
          <input
            type="text"
            value={domainInput}
            onChange={(e) => setDomainInput(e.target.value)}
            placeholder={t.domains.domainPlaceholder}
            className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100"
          />
          {domainInput.trim() && !validation.valid && (
            <p className="text-xs text-red-500">{validation.error}</p>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            disabled={!validation.valid}
            className="min-h-[44px] px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-bold"
          >
            {t.domains.saveDomainBtn}
          </button>
          <button
            type="button"
            disabled={!validation.valid || busy || isOffline}
            onClick={() => void handleVerifyDnsAndPages()}
            className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
            <span>{t.domains.verifyDnsBtn}</span>
          </button>
          <button
            type="button"
            disabled={!validation.valid || !github || busy || isOffline}
            onClick={() => void handleApplyToPagesApi()}
            className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
          >
            <Globe className="w-3.5 h-3.5" />
            <span>{t.domains.syncPagesBtn}</span>
          </button>
          <button
            type="button"
            disabled={!validation.valid || !github || busy || isOffline}
            onClick={() => void handleCommitCnameFile()}
            className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-semibold disabled:opacity-50"
          >
            {t.domains.createCnameBtn}
          </button>
          {activeRepo.domain && (
            <button
              type="button"
              onClick={handleRemoveDomain}
              className="min-h-[44px] px-4 rounded-xl bg-red-500/15 text-red-600 dark:text-red-400 text-xs font-semibold ml-auto"
            >
              {t.domains.removeDomainBtn}
            </button>
          )}
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400">
          GitHub Pages supports one custom domain per repository site. Saving a domain locally never marks it Active until live DNS and GitHub Pages verification succeed. DNS changes may take up to 24–48 hours to propagate.
        </p>
      </form>

      {/* DNS Instructions Table */}
      {dnsInstructions.length > 0 && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-500" />
            <span>
              {t.domains.dnsInstructionsTitle} ({validation.isApex ? 'Apex Domain' : 'Subdomain'})
            </span>
          </h3>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-4 font-semibold">Type</th>
                  <th className="py-2 pr-4 font-semibold">Host / Name</th>
                  <th className="py-2 pr-4 font-semibold">Target Value(s)</th>
                  <th className="py-2 font-semibold">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {dnsInstructions.map((rec) => (
                  <tr key={rec.type}>
                    <td className="py-2.5 pr-4 font-mono font-bold text-emerald-600 dark:text-emerald-400">
                      {rec.type}
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-slate-900 dark:text-slate-100">
                      {rec.host}
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-slate-800 dark:text-slate-200">
                      {rec.values.join(', ')}
                    </td>
                    <td className="py-2.5 text-slate-500 dark:text-slate-400">{rec.purpose}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {activeRepo.domain?.dnsRecordsFound && (
            <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 text-xs font-mono">
              Observed DNS records:{' '}
              {activeRepo.domain.dnsRecordsFound.length > 0
                ? activeRepo.domain.dnsRecordsFound.join(', ')
                : 'None returned yet'}
            </div>
          )}
        </div>
      )}

      {/* Universal URL Migration Dry-Run Tool */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            {t.domains.urlMigrationTitle}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Selectively rewrites internal references matching your old Pages/domain origin. External links, raw.githubusercontent.com, and api.github.com URLs are strictly preserved untouched.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Source Origin (From)
            </label>
            <input
              type="text"
              value={fromOrigin}
              onChange={(e) => setFromOrigin(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-mono"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Target Origin (To)
            </label>
            <input
              type="text"
              value={toOrigin}
              onChange={(e) => setToOrigin(e.target.value)}
              placeholder="https://www.example.com"
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-mono"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={!github || busy || isOffline || !toOrigin.trim()}
            onClick={() => void handleRunUrlDryRun()}
            className="min-h-[44px] px-4 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-semibold disabled:opacity-50"
          >
            {t.domains.runDryRunBtn}
          </button>

          {rollbackSnapshot && (
            <button
              type="button"
              disabled={busy || isOffline}
              onClick={() => void handleRollbackMigration()}
              className="min-h-[44px] px-4 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-300 text-xs font-semibold flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t.domains.rollbackBtn}</span>
            </button>
          )}
        </div>

        {rewritePlan && (
          <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                Scanned {rewritePlan.scannedFiles} files · {rewritePlan.candidates.length} eligible changes ·{' '}
                {rewritePlan.skippedExternalCount} external/infrastructure links untouched
              </span>
            </div>

            {rewritePlan.warnings.map((w, i) => (
              <div
                key={i}
                className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300 flex items-center gap-2"
              >
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{w}</span>
              </div>
            ))}

            {rewritePlan.candidates.length > 0 && (
              <>
                <div className="max-h-72 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
                  {rewritePlan.candidates.map((cand) => (
                    <label
                      key={cand.id}
                      className="p-3 flex items-start gap-3 text-xs cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-950"
                    >
                      <input
                        type="checkbox"
                        checked={cand.approved}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setRewritePlan((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  candidates: prev.candidates.map((c) =>
                                    c.id === cand.id ? { ...c, approved: checked } : c
                                  ),
                                }
                              : null
                          );
                        }}
                        className="mt-0.5 accent-emerald-500"
                      />
                      <div className="min-w-0 space-y-1">
                        <p className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                          {cand.filePath}:{cand.line} ({cand.kind})
                        </p>
                        <p className="font-mono text-red-500 break-all">- {cand.before}</p>
                        <p className="font-mono text-emerald-500 break-all">+ {cand.after}</p>
                      </div>
                    </label>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={busy || isOffline}
                  onClick={() => void handleApplyUrlMigration()}
                  className="min-h-[44px] px-5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold flex items-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{t.domains.applyMigrationBtn}</span>
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
