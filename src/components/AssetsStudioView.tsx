import React, { useMemo, useState } from 'react';
import { Copy, ExternalLink, Image as ImageIcon, Trash2, Upload, AlertTriangle } from 'lucide-react';
import type { TranslationBundle } from '../i18n/translations';
import type { BulkUploadResultItem, RepoConfig, RepoTreeItem } from '../types';
import { GitHubApiService, uint8ArrayToBase64 } from '../services/githubApi';
import { resolveRepoUrl, normalizeRepoPath } from '../services/urlManager';
import { openExternalUrl } from '../utils/externalLinks';

interface AssetsStudioViewProps {
  t: TranslationBundle;
  github: GitHubApiService | null;
  activeRepo: RepoConfig;
  treeItems: RepoTreeItem[];
  isOffline: boolean;
  onRefreshTree: () => Promise<void>;
  onRequestDelete: (path: string, sha: string) => void;
  onCopyText: (text: string, label?: string) => void;
  onLogActivity: (
    action: 'upload' | 'bulk_upload' | 'rename',
    target: string,
    status: 'success' | 'partial' | 'error',
    message: string
  ) => void;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', title: string, message: string) => void;
}

const IMAGE_EXT_RE = /\.(png|jpe?g|webp|gif|svg|ico|avif)$/i;

export const AssetsStudioView: React.FC<AssetsStudioViewProps> = ({
  t,
  github,
  activeRepo,
  treeItems,
  isOffline,
  onRefreshTree,
  onRequestDelete,
  onCopyText,
  onLogActivity,
  onNotify,
}) => {
  const [targetFolder, setTargetFolder] = useState('picture');
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [customSingleName, setCustomSingleName] = useState('');
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [allowOverwrite, setAllowOverwrite] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadResults, setUploadResults] = useState<BulkUploadResultItem[]>([]);
  const [selectedAssetPath, setSelectedAssetPath] = useState<string | null>(null);
  const [renameTarget, setRenameTarget] = useState<RepoTreeItem | null>(null);
  const [renameNewName, setRenameNewName] = useState('');

  const folders = useMemo(() => {
    const set = new Set<string>(['picture', 'assets', 'images']);
    treeItems.forEach((i) => {
      if (i.path.includes('/')) {
        set.add(i.path.split('/')[0]);
      }
    });
    return Array.from(set).sort();
  }, [treeItems]);

  const assetItems = useMemo(
    () =>
      treeItems
        .filter((i) => i.type === 'blob' && IMAGE_EXT_RE.test(i.path))
        .reverse(),
    [treeItems]
  );

  const duplicateNames = useMemo(() => {
    const existingSet = new Set(treeItems.map((i) => i.path.toLowerCase()));
    return selectedFiles
      .map((f, idx) => {
        const name = selectedFiles.length === 1 && customSingleName.trim() ? customSingleName.trim() : f.name;
        const full = normalizeRepoPath(targetFolder ? `${targetFolder}/${name}` : name);
        return existingSet.has(full.toLowerCase()) ? full : null;
      })
      .filter((x): x is string => Boolean(x));
  }, [selectedFiles, customSingleName, targetFolder, treeItems]);

  const handleFilesPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    setSelectedFiles(files);
    setUploadResults([]);
    if (files.length === 1) {
      setCustomSingleName(files[0].name);
      const reader = new FileReader();
      reader.onload = (evt) => {
        setPreviewDataUrl(typeof evt.target?.result === 'string' ? evt.target.result : null);
      };
      reader.readAsDataURL(files[0]);
    } else {
      setCustomSingleName('');
      setPreviewDataUrl(null);
    }
  };

  async function handleUploadAssets() {
    if (!github || isOffline || selectedFiles.length === 0) return;
    setUploading(true);
    setUploadResults([]);

    try {
      const entries = await Promise.all(
        selectedFiles.map(async (file) => {
          const buf = await file.arrayBuffer();
          const b64 = uint8ArrayToBase64(new Uint8Array(buf));
          const fileName =
            selectedFiles.length === 1 && customSingleName.trim()
              ? customSingleName.trim()
              : file.name;
          const path = normalizeRepoPath(targetFolder ? `${targetFolder}/${fileName}` : fileName);
          return { path, contentBase64: b64 };
        })
      );

      const results = await github.bulkUploadFiles({
        owner: activeRepo.owner,
        repo: activeRepo.name,
        branch: activeRepo.branch,
        files: entries,
        allowOverwrite,
        resolveLiveUrl: (p) => resolveRepoUrl(activeRepo, p).preferredWebsiteUrl,
      });

      setUploadResults(results);
      const okCount = results.filter((r) => r.status === 'uploaded' || r.status === 'updated').length;
      const failCount = results.filter((r) => r.status === 'failed').length;
      onLogActivity(
        selectedFiles.length > 1 ? 'bulk_upload' : 'upload',
        targetFolder || '/',
        failCount > 0 ? 'partial' : 'success',
        `Hosted ${okCount} asset(s), ${failCount} failed`
      );
      onNotify(
        failCount > 0 ? 'warning' : 'success',
        'Assets Uploaded',
        `${okCount} succeeded, ${failCount} failed.`
      );
      if (okCount > 0 && results[0]?.path) {
        setSelectedAssetPath(results[0].path);
      }
      await onRefreshTree();
    } catch (err) {
      onNotify('error', 'Asset Upload Error', err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  }

  async function handleRenameAsset(e: React.FormEvent) {
    e.preventDefault();
    if (!github || !renameTarget || isOffline) return;
    const dir = renameTarget.path.includes('/')
      ? renameTarget.path.split('/').slice(0, -1).join('/')
      : '';
    const nextPath = normalizeRepoPath(dir ? `${dir}/${renameNewName.trim()}` : renameNewName.trim());
    try {
      const res = await github.renameOrMoveFile({
        owner: activeRepo.owner,
        repo: activeRepo.name,
        fromPath: renameTarget.path,
        toPath: nextPath,
        branch: activeRepo.branch,
        allowOverwrite: false,
      });
      onLogActivity('rename', `${renameTarget.path} -> ${nextPath}`, res.ok ? 'success' : 'partial', 'Renamed asset');
      onNotify(res.ok ? 'success' : 'warning', 'Asset Renamed', res.partialWarning || nextPath);
      setRenameTarget(null);
      await onRefreshTree();
    } catch (err) {
      onNotify('error', 'Rename Failed', err instanceof Error ? err.message : 'Rename failed.');
    }
  }

  const selectedUrls = selectedAssetPath ? resolveRepoUrl(activeRepo, selectedAssetPath) : null;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
          {t.assets.title}
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          PNG, JPEG, WebP, GIF, SVG, ICO · URLs generated via Universal URL Manager based on your real hosting setup.
        </p>
      </div>

      {/* Upload Panel */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">{t.assets.uploadTitle}</h3>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Folder
            </label>
            <select
              value={targetFolder}
              onChange={(e) => setTargetFolder(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-mono"
            >
              <option value="">/ (root)</option>
              {folders.map((f) => (
                <option key={f} value={f}>
                  /{f}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Filename (single upload)
            </label>
            <input
              type="text"
              disabled={selectedFiles.length > 1}
              value={customSingleName}
              onChange={(e) => setCustomSingleName(e.target.value)}
              placeholder="banner.webp"
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-mono disabled:opacity-50"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Duplicate Handling
            </label>
            <select
              value={allowOverwrite ? 'overwrite' : 'skip'}
              onChange={(e) => setAllowOverwrite(e.target.value === 'overwrite')}
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs"
            >
              <option value="skip">{t.files.skipExisting}</option>
              <option value="overwrite">{t.files.overwriteExisting}</option>
            </select>
          </div>
        </div>

        <label className="block rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 p-6 text-center cursor-pointer hover:border-emerald-500/60 transition">
          <input
            type="file"
            multiple
            accept="image/*,.ico,.svg"
            onChange={handleFilesPick}
            className="hidden"
          />
          {previewDataUrl ? (
            <img
              src={previewDataUrl}
              alt="Selected asset preview"
              referrerPolicy="no-referrer"
              className="max-h-40 mx-auto rounded-xl object-contain border border-slate-200 dark:border-slate-800"
            />
          ) : (
            <div className="space-y-2">
              <ImageIcon className="w-8 h-8 text-emerald-500 mx-auto" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                {selectedFiles.length > 0
                  ? `${selectedFiles.length} image(s) ready`
                  : t.assets.selectImages}
              </p>
            </div>
          )}
        </label>

        {duplicateNames.length > 0 && !allowOverwrite && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              Duplicate filename(s) detected: {duplicateNames.join(', ')}. They will be skipped unless overwrite is enabled.
            </span>
          </div>
        )}

        <button
          type="button"
          disabled={uploading || isOffline || selectedFiles.length === 0}
          onClick={() => void handleUploadAssets()}
          className="w-full min-h-[48px] rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 transition"
        >
          <Upload className="w-4 h-4" />
          <span>{uploading ? t.common.loading : t.assets.uploadBtn}</span>
        </button>

        {uploadResults.length > 0 && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
            {uploadResults.map((res) => (
              <div key={res.path} className="p-3 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <p className="font-mono font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {res.path}
                  </p>
                  <p className="text-slate-500 dark:text-slate-400">{res.message}</p>
                </div>
                {res.url && (
                  <button
                    type="button"
                    onClick={() => onCopyText(res.url!, 'Asset URL')}
                    className="px-3 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-semibold shrink-0"
                  >
                    {t.common.copy}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Selected Asset URL Inspector */}
      {selectedUrls && (
        <div className="rounded-2xl border border-emerald-500/30 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {t.assets.urlTypesTitle}
            </h3>
            <button
              type="button"
              onClick={() => setSelectedAssetPath(null)}
              className="text-xs text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
            >
              {t.common.close}
            </button>
          </div>
          <div className="space-y-2 text-xs">
            {[
              { label: t.assets.repoPath, value: selectedUrls.repoRelative },
              { label: t.assets.pagesUrl, value: selectedUrls.pagesUrl },
              ...(selectedUrls.customDomainUrl
                ? [{ label: t.assets.customDomainUrl, value: selectedUrls.customDomainUrl }]
                : []),
              { label: t.assets.rawUrl, value: selectedUrls.rawGitHubUrl },
              ...(selectedUrls.cdnUrl
                ? [{ label: t.assets.cdnUrl, value: selectedUrls.cdnUrl }]
                : []),
            ].map((row) => (
              <div
                key={row.label}
                className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <span className="text-slate-500 dark:text-slate-400 block">{row.label}</span>
                  <span className="font-mono text-slate-900 dark:text-slate-100 break-all">
                    {row.value}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onCopyText(row.value, row.label)}
                  className="px-3 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-semibold shrink-0"
                >
                  {t.common.copy}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Repository Asset Gallery */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
          Repository Assets ({assetItems.length})
        </h3>

        {assetItems.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">
            {t.assets.galleryEmpty}
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {assetItems.map((item) => {
              const name = item.path.split('/').pop() || item.path;
              const urls = resolveRepoUrl(activeRepo, item.path);
              const isSvg = name.toLowerCase().endsWith('.svg');

              return (
                <div
                  key={item.path}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 overflow-hidden flex flex-col"
                >
                  <div className="h-36 bg-slate-900 flex items-center justify-center p-2 overflow-hidden">
                    {activeRepo.isPrivate ? (
                      <div className="text-center text-xs text-slate-400 px-3">
                        Private repository asset preview omitted for unauthenticated raw URL.
                      </div>
                    ) : (
                      <img
                        src={urls.rawGitHubUrl}
                        alt={name}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        className="max-h-full max-w-full object-contain"
                      />
                    )}
                  </div>
                  <div className="p-3 space-y-2 flex-1 flex flex-col justify-between">
                    <div>
                      <p className="text-xs font-mono font-bold text-slate-900 dark:text-white truncate">
                        {name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
                        {item.path} · {((item.size || 0) / 1024).toFixed(1)} KB
                        {isSvg ? ' · SVG' : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => setSelectedAssetPath(item.path)}
                        className="min-h-[34px] px-2.5 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-xs font-semibold flex items-center gap-1"
                      >
                        <Copy className="w-3 h-3" />
                        URLs
                      </button>
                      <button
                        type="button"
                        onClick={() => void openExternalUrl(urls.preferredWebsiteUrl)}
                        className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1"
                      >
                        <ExternalLink className="w-3 h-3" />
                        Open
                      </button>
                      <button
                        type="button"
                        disabled={isOffline}
                        onClick={() => {
                          setRenameTarget(item);
                          setRenameNewName(name);
                        }}
                        className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300"
                      >
                        Rename
                      </button>
                      <button
                        type="button"
                        disabled={isOffline}
                        onClick={() => onRequestDelete(item.path, item.sha)}
                        className="min-h-[34px] px-2 rounded-lg bg-red-500/15 text-red-600 dark:text-red-400 text-xs font-semibold ml-auto"
                        aria-label={`Delete ${name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {renameTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleRenameAsset}
            className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
          >
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Rename Asset</h3>
            <input
              type="text"
              value={renameNewName}
              onChange={(e) => setRenameNewName(e.target.value)}
              required
              className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-mono"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                className="min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-slate-800 text-xs"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                className="min-h-[40px] px-4 rounded-xl bg-emerald-500 text-slate-950 text-xs font-semibold"
              >
                {t.common.confirm}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
