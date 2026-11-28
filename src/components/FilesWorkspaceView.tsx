import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Code2,
  Copy,
  Eye,
  FileCode2,
  FileText,
  Folder,
  FolderPlus,
  Image as ImageIcon,
  Monitor,
  RefreshCw,
  Search,
  Smartphone,
  Trash2,
  Upload,
  AlertTriangle,
} from 'lucide-react';
import type { TranslationBundle } from '../i18n/translations';
import type { BulkUploadResultItem, RepoConfig, RepoTreeItem } from '../types';
import { GitHubApiService, uint8ArrayToBase64, utf8ToBase64 } from '../services/githubApi';
import { resolveRepoUrl, normalizeRepoPath } from '../services/urlManager';
import { buildSafeSandboxedPreview } from '../services/previewSanitizer';
import { openExternalUrl } from '../utils/externalLinks';

export type FilesSubView = 'explorer' | 'editor' | 'bulk' | 'folders';

interface FilesWorkspaceViewProps {
  t: TranslationBundle;
  github: GitHubApiService | null;
  activeRepo: RepoConfig;
  treeItems: RepoTreeItem[];
  treeTruncated: boolean;
  isOffline: boolean;
  initialSubView?: FilesSubView;
  initialEditorPath?: string | null;
  onRefreshTree: () => Promise<void>;
  onRequestDelete: (path: string, sha: string) => void;
  onCopyText: (text: string, label?: string) => void;
  onLogActivity: (
    action: 'deploy' | 'upload' | 'bulk_upload' | 'update' | 'delete' | 'rename' | 'move' | 'folder_create',
    target: string,
    status: 'success' | 'partial' | 'error',
    message: string
  ) => void;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', title: string, message: string) => void;
}

export const FilesWorkspaceView: React.FC<FilesWorkspaceViewProps> = ({
  t,
  github,
  activeRepo,
  treeItems,
  treeTruncated,
  isOffline,
  initialSubView = 'explorer',
  initialEditorPath = null,
  onRefreshTree,
  onRequestDelete,
  onCopyText,
  onLogActivity,
  onNotify,
}) => {
  const [subView, setSubView] = useState<FilesSubView>(initialSubView);
  const [currentDir, setCurrentDir] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'name' | 'size'>('newest');
  const [typeFilter, setTypeFilter] = useState<'all' | 'html' | 'code' | 'assets'>('all');

  // Bulk select for delete
  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(new Set());
  const [bulkDeleteConfirm, setBulkDeleteConfirm] = useState(false);
  const [busyAction, setBusyAction] = useState(false);

  // Rename / Move modal state
  const [renameTarget, setRenameTarget] = useState<RepoTreeItem | null>(null);
  const [renameNewPath, setRenameNewPath] = useState('');

  // Code Editor state
  const [editorFolder, setEditorFolder] = useState('myportfolio');
  const [editorFileName, setEditorFileName] = useState('');
  const [editorCode, setEditorCode] = useState(
    '<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8" />\n  <title>Hello PocketHost</title>\n</head>\n<body>\n  <h1>Hello World</h1>\n</body>\n</html>'
  );
  const [originalLoadedCode, setOriginalLoadedCode] = useState('');
  const [editorSha, setEditorSha] = useState<string | undefined>(undefined);
  const [commitMessage, setCommitMessage] = useState('');
  const [showFindReplace, setShowFindReplace] = useState(false);
  const [findText, setFindText] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [lastDeployedUrl, setLastDeployedUrl] = useState<{ url: string; time: string } | null>(null);

  // Preview state
  const [showPreview, setShowPreview] = useState(false);
  const [previewViewport, setPreviewViewport] = useState<'mobile' | 'desktop'>('mobile');
  const [allowPreviewScripts, setAllowPreviewScripts] = useState(false);

  // Folder create state
  const [newFolderName, setNewFolderName] = useState('');

  // Bulk upload state
  const [bulkFolder, setBulkFolder] = useState('myportfolio');
  const [bulkFiles, setBulkFiles] = useState<File[]>([]);
  const [bulkAllowOverwrite, setBulkAllowOverwrite] = useState(false);
  const [bulkProgress, setBulkProgress] = useState<{ done: number; total: number; current: string } | null>(null);
  const [bulkResults, setBulkResults] = useState<BulkUploadResultItem[]>([]);

  useEffect(() => {
    setSubView(initialSubView);
  }, [initialSubView]);

  // Unique top-level & nested folders extracted from tree + preserved defaults
  const availableFolders = useMemo(() => {
    const set = new Set<string>(['picture', 'myportfolio']);
    treeItems.forEach((item) => {
      if (item.type === 'tree') {
        set.add(item.path);
      } else if (item.path.includes('/')) {
        const parts = item.path.split('/');
        for (let i = 1; i < parts.length; i++) {
          set.add(parts.slice(0, i).join('/'));
        }
      }
    });
    return Array.from(set).sort();
  }, [treeItems]);

  // Load file into Editor if requested externally (e.g. from Search)
  useEffect(() => {
    if (initialEditorPath && github && !isOffline) {
      void loadFileIntoEditor(initialEditorPath);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialEditorPath]);

  const hasUnsavedChanges =
    editorFileName.trim().length > 0 && editorCode !== originalLoadedCode;

  const jsonValidationError = useMemo(() => {
    if (!editorFileName.toLowerCase().endsWith('.json')) return null;
    try {
      JSON.parse(editorCode);
      return null;
    } catch (err) {
      return err instanceof Error ? err.message : 'Invalid JSON syntax';
    }
  }, [editorCode, editorFileName]);

  // Compute items inside currentDir for Explorer
  const { subFolders, filesInDir } = useMemo(() => {
    const prefix = currentDir ? `${currentDir}/` : '';
    const folderCounts = new Map<string, number>();
    const directFiles: RepoTreeItem[] = [];

    const ordered = sortBy === 'newest' ? [...treeItems].reverse() : [...treeItems];

    for (const item of ordered) {
      if (item.type !== 'blob') continue;
      if (item.path.endsWith('.gitkeep')) continue;
      if (prefix && !item.path.startsWith(prefix)) continue;

      const remainder = prefix ? item.path.slice(prefix.length) : item.path;
      if (remainder.includes('/')) {
        const subName = remainder.split('/')[0];
        const fullSubPath = prefix ? `${prefix}${subName}` : subName;
        folderCounts.set(fullSubPath, (folderCounts.get(fullSubPath) || 0) + 1);
      } else {
        directFiles.push(item);
      }
    }

    // Also include empty folders that only have .gitkeep
    for (const item of treeItems) {
      if (item.type !== 'blob' || !item.path.endsWith('.gitkeep')) continue;
      if (prefix && !item.path.startsWith(prefix)) continue;
      const remainder = prefix ? item.path.slice(prefix.length) : item.path;
      if (remainder.includes('/')) {
        const subName = remainder.split('/')[0];
        const fullSubPath = prefix ? `${prefix}${subName}` : subName;
        if (!folderCounts.has(fullSubPath)) folderCounts.set(fullSubPath, 0);
      }
    }

    const q = searchQuery.trim().toLowerCase();
    let filtered = directFiles.filter((f) => {
      const name = f.path.split('/').pop() || f.path;
      if (q && !f.path.toLowerCase().includes(q)) return false;
      if (typeFilter === 'html' && !/\.(html?|md)$/i.test(name)) return false;
      if (typeFilter === 'code' && !/\.(css|js|ts|json|ya?ml|xml|txt)$/i.test(name)) return false;
      if (typeFilter === 'assets' && !/\.(png|jpe?g|webp|gif|svg|ico)$/i.test(name)) return false;
      return true;
    });

    if (sortBy === 'name') {
      filtered = [...filtered].sort((a, b) => a.path.localeCompare(b.path));
    } else if (sortBy === 'size') {
      filtered = [...filtered].sort((a, b) => (b.size || 0) - (a.size || 0));
    }

    const subFoldersArr = Array.from(folderCounts.entries())
      .filter(([path]) => !q || path.toLowerCase().includes(q))
      .sort(([a], [b]) => a.localeCompare(b));

    return { subFolders: subFoldersArr, filesInDir: filtered };
  }, [treeItems, currentDir, searchQuery, sortBy, typeFilter]);

  async function loadFileIntoEditor(fullPath: string) {
    if (!github) return;
    if (hasUnsavedChanges && !window.confirm(t.files.unsavedWarning)) return;

    setBusyAction(true);
    try {
      const res = await github.getFileContent(
        activeRepo.owner,
        activeRepo.name,
        fullPath,
        activeRepo.branch
      );
      const parts = res.path.split('/');
      const name = parts.pop() || '';
      const folder = parts.join('/');

      setEditorFolder(folder);
      setEditorFileName(name);
      setEditorCode(res.contentText);
      setOriginalLoadedCode(res.contentText);
      setEditorSha(res.sha);
      setCommitMessage(`Update ${res.path}`);
      setSubView('editor');
    } catch (err) {
      onNotify(
        'error',
        'Load Failed',
        err instanceof Error ? err.message : 'Could not read file from GitHub.'
      );
    } finally {
      setBusyAction(false);
    }
  }

  async function handleSaveEditor() {
    if (!github || isOffline) return;
    const cleanName = editorFileName.trim().replace(/^\/+/, '');
    if (!cleanName) {
      onNotify('warning', 'Filename Required', 'Enter a filename with extension (e.g. index.html).');
      return;
    }
    if (jsonValidationError) {
      onNotify('warning', 'Invalid JSON', jsonValidationError);
      return;
    }

    const targetPath = editorFolder ? normalizeRepoPath(`${editorFolder}/${cleanName}`) : normalizeRepoPath(cleanName);
    setBusyAction(true);

    try {
      if (editorFolder) {
        await github.deleteGitkeepIfExists(
          activeRepo.owner,
          activeRepo.name,
          editorFolder,
          activeRepo.branch
        );
      }

      const result = await github.putFileContent({
        owner: activeRepo.owner,
        repo: activeRepo.name,
        path: targetPath,
        contentBase64: utf8ToBase64(editorCode),
        message: commitMessage.trim() || `${editorSha ? 'Update' : 'Deploy'} ${targetPath}`,
        branch: activeRepo.branch,
        sha: editorSha,
        allowOverwrite: true,
      });

      setEditorSha(result.sha);
      setOriginalLoadedCode(editorCode);
      const resolved = resolveRepoUrl(activeRepo, targetPath);
      setLastDeployedUrl({
        url: resolved.preferredWebsiteUrl,
        time: new Date().toLocaleTimeString(),
      });
      onLogActivity(editorSha ? 'update' : 'deploy', targetPath, 'success', `Committed ${targetPath}`);
      onNotify('success', 'Saved to GitHub', `${targetPath} committed on branch ${activeRepo.branch}.`);
      await onRefreshTree();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save file.';
      onLogActivity('deploy', targetPath, 'error', msg);
      onNotify('error', 'Save Failed', msg);
    } finally {
      setBusyAction(false);
    }
  }

  async function handleCreateFolder(e: React.FormEvent) {
    e.preventDefault();
    if (!github || isOffline) return;
    const clean = newFolderName
      .trim()
      .toLowerCase()
      .replace(/^\/+|\/+$/g, '')
      .replace(/[^a-z0-9_/-]/g, '');
    if (!clean) {
      onNotify('warning', 'Folder Name Required', 'Enter a valid folder name (letters, numbers, -, _).');
      return;
    }

    setBusyAction(true);
    const gitkeepPath = `${clean}/.gitkeep`;
    try {
      await github.putFileContent({
        owner: activeRepo.owner,
        repo: activeRepo.name,
        path: gitkeepPath,
        contentBase64: utf8ToBase64('PocketHost Studio folder placeholder'),
        message: `Create folder ${clean}`,
        branch: activeRepo.branch,
        allowOverwrite: false,
      });
      setNewFolderName('');
      setEditorFolder(clean);
      setBulkFolder(clean);
      onLogActivity('folder_create', clean, 'success', `Created folder ${clean} (.gitkeep)`);
      onNotify('success', 'Folder Created', `"${clean}" created via .gitkeep placeholder.`);
      await onRefreshTree();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to create folder.';
      onLogActivity('folder_create', clean, 'error', msg);
      onNotify('error', 'Folder Error', msg);
    } finally {
      setBusyAction(false);
    }
  }

  async function handleBulkUpload() {
    if (!github || isOffline || bulkFiles.length === 0) return;
    setBusyAction(true);
    setBulkResults([]);

    try {
      const entries = await Promise.all(
        bulkFiles.map(async (file) => {
          const buffer = await file.arrayBuffer();
          const b64 = uint8ArrayToBase64(new Uint8Array(buffer));
          const path = bulkFolder ? `${bulkFolder}/${file.name}` : file.name;
          return { path: normalizeRepoPath(path), contentBase64: b64 };
        })
      );

      const results = await github.bulkUploadFiles({
        owner: activeRepo.owner,
        repo: activeRepo.name,
        branch: activeRepo.branch,
        files: entries,
        allowOverwrite: bulkAllowOverwrite,
        onProgress: (done, total, current) => setBulkProgress({ done, total, current }),
        resolveLiveUrl: (p) => resolveRepoUrl(activeRepo, p).preferredWebsiteUrl,
      });

      setBulkResults(results);
      const okCount = results.filter((r) => r.status === 'uploaded' || r.status === 'updated').length;
      const failCount = results.filter((r) => r.status === 'failed').length;
      onLogActivity(
        'bulk_upload',
        bulkFolder || '/',
        failCount > 0 ? (okCount > 0 ? 'partial' : 'error') : 'success',
        `Bulk upload: ${okCount} succeeded, ${failCount} failed, ${results.length - okCount - failCount} skipped`
      );
      onNotify(
        failCount > 0 ? 'warning' : 'success',
        'Bulk Upload Complete',
        `${okCount} uploaded/updated, ${failCount} failed.`
      );
      await onRefreshTree();
    } catch (err) {
      onNotify('error', 'Bulk Upload Failed', err instanceof Error ? err.message : 'Upload error.');
    } finally {
      setBusyAction(false);
      setBulkProgress(null);
    }
  }

  async function handleRenameOrMove(e: React.FormEvent) {
    e.preventDefault();
    if (!github || !renameTarget || isOffline) return;
    setBusyAction(true);
    try {
      const res = await github.renameOrMoveFile({
        owner: activeRepo.owner,
        repo: activeRepo.name,
        fromPath: renameTarget.path,
        toPath: renameNewPath,
        branch: activeRepo.branch,
        allowOverwrite: false,
      });
      if (res.ok) {
        onLogActivity('move', `${renameTarget.path} -> ${renameNewPath}`, 'success', 'Moved file');
        onNotify('success', 'Moved', `${renameTarget.path} moved to ${renameNewPath}.`);
      } else {
        onLogActivity('move', renameTarget.path, 'partial', res.partialWarning || 'Partial move');
        onNotify('warning', 'Partial Move', res.partialWarning || 'Check repository files.');
      }
      setRenameTarget(null);
      await onRefreshTree();
    } catch (err) {
      onNotify('error', 'Rename/Move Failed', err instanceof Error ? err.message : 'Move error.');
    } finally {
      setBusyAction(false);
    }
  }

  async function handleBulkDeleteSelected() {
    if (!github || isOffline || selectedPaths.size === 0) return;
    setBusyAction(true);
    let ok = 0;
    let fail = 0;
    for (const path of selectedPaths) {
      const item = treeItems.find((i) => i.path === path);
      if (!item) continue;
      try {
        await github.deleteFile({
          owner: activeRepo.owner,
          repo: activeRepo.name,
          path: item.path,
          sha: item.sha,
          message: `Bulk delete ${item.path}`,
          branch: activeRepo.branch,
        });
        ok++;
      } catch {
        fail++;
      }
    }
    setSelectedPaths(new Set());
    setBulkDeleteConfirm(false);
    setBusyAction(false);
    onLogActivity(
      'delete',
      `${ok + fail} files`,
      fail > 0 ? 'partial' : 'success',
      `Bulk deleted ${ok} files (${fail} failed)`
    );
    onNotify(fail > 0 ? 'warning' : 'success', 'Bulk Delete', `${ok} deleted, ${fail} failed.`);
    await onRefreshTree();
  }

  const handleReplaceAllInEditor = () => {
    if (!findText) return;
    setEditorCode((prev) => prev.split(findText).join(replaceText));
  };

  const handleLocalFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setEditorFileName(file.name);
    const reader = new FileReader();
    reader.onload = (evt) => {
      const text = typeof evt.target?.result === 'string' ? evt.target.result : '';
      setEditorCode(text);
      setEditorSha(undefined);
    };
    reader.readAsText(file);
  };

  const previewData = useMemo(() => {
    if (!showPreview) return null;
    return buildSafeSandboxedPreview({
      content: editorCode,
      fileName: editorFileName || 'draft.html',
      allowScripts: allowPreviewScripts,
    });
  }, [showPreview, editorCode, editorFileName, allowPreviewScripts]);

  const isTextEditable = (name: string) =>
    /\.(html?|css|js|mjs|ts|tsx|jsx|json|md|markdown|ya?ml|xml|txt|svg|csv|gitignore|env)$/i.test(
      name
    );

  const lineCount = editorCode.split('\n').length;

  return (
    <div className="space-y-5">
      {/* Section Header + Sub-View Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            {t.files.title}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
            {activeRepo.owner}/{activeRepo.name} · {activeRepo.branch}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
          {(
            [
              { id: 'explorer', label: t.files.foldersView },
              { id: 'editor', label: t.files.editorTitle },
              { id: 'bulk', label: t.files.uploadFilesBtn },
              { id: 'folders', label: t.files.createFolderBtn },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubView(tab.id)}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
                subView === tab.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {treeTruncated && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            Repository tree exceeded GitHub&apos;s recursive tree limit and was truncated. Some deeply nested files may not appear.
          </span>
        </div>
      )}

      {/* SUBVIEW 1: FILE EXPLORER */}
      {subView === 'explorer' && (
        <div className="space-y-4">
          {/* Toolbar */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                {currentDir && (
                  <button
                    type="button"
                    onClick={() => {
                      const parts = currentDir.split('/');
                      parts.pop();
                      setCurrentDir(parts.join('/'));
                      setSelectedPaths(new Set());
                    }}
                    className="min-h-[40px] px-3 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-xs font-semibold flex items-center gap-1.5"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>{t.common.back}</span>
                  </button>
                )}
                <span className="text-xs font-mono font-semibold text-slate-700 dark:text-slate-200">
                  /{currentDir || '(root)'}
                </span>
              </div>

              <div className="flex items-center gap-2">
                {selectedPaths.size > 0 && (
                  <button
                    type="button"
                    onClick={() => setBulkDeleteConfirm(true)}
                    disabled={isOffline}
                    className="min-h-[40px] px-3 rounded-xl bg-red-500/15 text-red-600 dark:text-red-400 text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete ({selectedPaths.size})</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void onRefreshTree()}
                  disabled={isOffline}
                  className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{t.common.refresh}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t.common.search}
                  className="w-full min-h-[40px] pl-9 pr-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>

              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}
                className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="all">All File Types</option>
                <option value="html">HTML & Markdown</option>
                <option value="code">CSS / JS / JSON / Config</option>
                <option value="assets">Images & Icons</option>
              </select>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="newest">Newest / Tree Order</option>
                <option value="name">Name (A-Z)</option>
                <option value="size">Size (Largest)</option>
              </select>
            </div>
          </div>

          {/* Bulk Delete Final Confirmation */}
          {bulkDeleteConfirm && (
            <div className="rounded-2xl border border-red-500/40 bg-red-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs font-semibold text-red-700 dark:text-red-300">
                Permanently delete {selectedPaths.size} selected file(s) from {activeRepo.owner}/{activeRepo.name} ({activeRepo.branch})?
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleBulkDeleteSelected()}
                  disabled={busyAction}
                  className="min-h-[40px] px-4 rounded-xl bg-red-600 text-white text-xs font-semibold"
                >
                  {t.common.confirm}
                </button>
                <button
                  type="button"
                  onClick={() => setBulkDeleteConfirm(false)}
                  className="min-h-[40px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200"
                >
                  {t.common.cancel}
                </button>
              </div>
            </div>
          )}

          {/* Subfolders List */}
          {subFolders.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {subFolders.map(([folderPath, count]) => {
                const display = folderPath.split('/').pop() || folderPath;
                return (
                  <button
                    key={folderPath}
                    type="button"
                    onClick={() => {
                      setCurrentDir(folderPath);
                      setSelectedPaths(new Set());
                    }}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-emerald-500/50 p-4 text-left flex items-center justify-between gap-3 transition"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
                        <Folder className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold font-mono text-slate-900 dark:text-white truncate">
                          {display}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {count} files
                        </p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Files List */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
            {filesInDir.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                {t.common.empty}
              </div>
            ) : (
              filesInDir.map((file) => {
                const fileName = file.path.split('/').pop() || file.path;
                const urls = resolveRepoUrl(activeRepo, file.path);
                const checked = selectedPaths.has(file.path);
                const isImg = /\.(png|jpe?g|webp|gif|svg|ico)$/i.test(fileName);

                return (
                  <div
                    key={file.path}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        aria-label={`Select ${fileName}`}
                        onChange={(e) => {
                          const next = new Set(selectedPaths);
                          if (e.target.checked) next.add(file.path);
                          else next.delete(file.path);
                          setSelectedPaths(next);
                        }}
                        className="w-4 h-4 accent-emerald-500 rounded shrink-0"
                      />
                      {isImg ? (
                        <ImageIcon className="w-4 h-4 text-teal-500 shrink-0" />
                      ) : (
                        <FileText className="w-4 h-4 text-emerald-500 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-mono font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {fileName}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
                          {file.path} · {((file.size || 0) / 1024).toFixed(1)} KB
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {isTextEditable(fileName) && (
                        <button
                          type="button"
                          disabled={isOffline || busyAction}
                          onClick={() => void loadFileIntoEditor(file.path)}
                          className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-emerald-500/50 flex items-center gap-1"
                        >
                          <Code2 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void openExternalUrl(urls.preferredWebsiteUrl)}
                        className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onCopyText(urls.preferredWebsiteUrl, 'Website URL')}
                        className="min-h-[36px] px-2.5 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-xs font-semibold flex items-center gap-1"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>URL</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onCopyText(urls.rawGitHubUrl, 'Raw URL')}
                        className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-600 dark:text-slate-300"
                      >
                        Raw
                      </button>
                      <button
                        type="button"
                        disabled={isOffline}
                        onClick={() => {
                          setRenameTarget(file);
                          setRenameNewPath(file.path);
                        }}
                        className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-600 dark:text-slate-300"
                      >
                        Move
                      </button>
                      <button
                        type="button"
                        disabled={isOffline}
                        onClick={() => onRequestDelete(file.path, file.sha)}
                        className="min-h-[36px] px-2.5 rounded-lg bg-red-500/15 text-red-600 dark:text-red-400 text-xs font-semibold flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{t.common.delete}</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* SUBVIEW 2: CODE EDITOR & DEPLOY */}
      {subView === 'editor' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileCode2 className="w-4 h-4 text-emerald-500" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {t.files.editorTitle}
                </h3>
                {hasUnsavedChanges && (
                  <span className="text-xs font-medium text-amber-500">· Unsaved</span>
                )}
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <label className="min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold text-emerald-600 dark:text-emerald-400 cursor-pointer flex items-center gap-1.5">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Load File</span>
                  <input
                    type="file"
                    accept=".html,.htm,.css,.js,.ts,.json,.md,.yml,.yaml,.xml,.txt,.svg"
                    onChange={handleLocalFileImport}
                    className="hidden"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => setShowFindReplace((v) => !v)}
                  className="min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200"
                >
                  {t.files.findReplaceBtn}
                </button>
                <button
                  type="button"
                  onClick={() => onCopyText(editorCode, 'Code')}
                  className="min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200"
                >
                  {t.files.copyAllBtn}
                </button>
                <button
                  type="button"
                  onClick={() => setShowPreview((v) => !v)}
                  className="min-h-[36px] px-3 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>{t.files.previewDraftBtn}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {t.files.folderLabel}
                </label>
                <select
                  value={editorFolder}
                  onChange={(e) => setEditorFolder(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-slate-100"
                >
                  <option value="">/ (root)</option>
                  {availableFolders.map((f) => (
                    <option key={f} value={f}>
                      /{f}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {t.files.fileNameLabel}
                </label>
                <input
                  type="text"
                  value={editorFileName}
                  onChange={(e) => {
                    setEditorFileName(e.target.value);
                    setEditorSha(undefined);
                  }}
                  placeholder="myportfolio.html"
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {t.files.commitMessageLabel}
                </label>
                <input
                  type="text"
                  value={commitMessage}
                  onChange={(e) => setCommitMessage(e.target.value)}
                  placeholder="Deploy updated page"
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            {showFindReplace && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={findText}
                  onChange={(e) => setFindText(e.target.value)}
                  placeholder="Find..."
                  className="flex-1 min-w-[140px] min-h-[38px] px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-mono"
                />
                <input
                  type="text"
                  value={replaceText}
                  onChange={(e) => setReplaceText(e.target.value)}
                  placeholder="Replace with..."
                  className="flex-1 min-w-[140px] min-h-[38px] px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-mono"
                />
                <button
                  type="button"
                  onClick={handleReplaceAllInEditor}
                  className="min-h-[38px] px-3 rounded-lg bg-emerald-500 text-slate-950 text-xs font-semibold"
                >
                  Replace All
                </button>
              </div>
            )}

            {jsonValidationError && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-2.5 text-xs font-mono text-red-600 dark:text-red-400">
                JSON Error: {jsonValidationError}
              </div>
            )}

            {/* Line-numbered Code Editor */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 overflow-hidden flex">
              <div
                aria-hidden="true"
                className="py-3 px-2.5 bg-slate-900 text-slate-500 font-mono text-xs leading-6 select-none text-right tabular-nums border-r border-slate-800"
              >
                {Array.from({ length: Math.max(lineCount, 12) }, (_, idx) => (
                  <div key={idx}>{idx + 1}</div>
                ))}
              </div>
              <textarea
                value={editorCode}
                onChange={(e) => setEditorCode(e.target.value)}
                rows={14}
                spellCheck={false}
                aria-label="Code editor"
                className="w-full bg-slate-950 text-emerald-300 font-mono text-xs leading-6 p-3 focus:outline-none resize-y custom-scrollbar"
              />
            </div>

            <button
              type="button"
              onClick={() => void handleSaveEditor()}
              disabled={busyAction || isOffline || Boolean(jsonValidationError)}
              className="w-full min-h-[48px] rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-bold text-sm transition"
            >
              {busyAction ? t.common.loading : t.files.saveChangesBtn}
            </button>
          </div>

          {lastDeployedUrl && (
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  Committed to GitHub ({lastDeployedUrl.time})
                </span>
                <span>Pages rebuilds asynchronously</span>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-2.5">
                <span className="text-xs font-mono text-slate-700 dark:text-slate-200 truncate">
                  {lastDeployedUrl.url}
                </span>
                <button
                  type="button"
                  onClick={() => onCopyText(lastDeployedUrl.url, 'Website URL')}
                  className="px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 text-xs font-bold shrink-0"
                >
                  {t.common.copy}
                </button>
              </div>
            </div>
          )}

          {/* Sandboxed Draft Preview */}
          {showPreview && previewData && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    Local Draft Preview (Isolated Sandbox)
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Local draft preview only — does not confirm GitHub Pages deployment.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewViewport('mobile')}
                    className={`min-h-[36px] px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1 ${
                      previewViewport === 'mobile'
                        ? 'bg-emerald-500 text-slate-950'
                        : 'border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    Mobile
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewViewport('desktop')}
                    className={`min-h-[36px] px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1 ${
                      previewViewport === 'desktop'
                        ? 'bg-emerald-500 text-slate-950'
                        : 'border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Monitor className="w-3.5 h-3.5" />
                    Desktop
                  </button>
                  <label className="text-xs flex items-center gap-1.5 text-slate-600 dark:text-slate-300 pl-2">
                    <input
                      type="checkbox"
                      checked={allowPreviewScripts}
                      onChange={(e) => setAllowPreviewScripts(e.target.checked)}
                      className="accent-emerald-500"
                    />
                    <span>Allow scripts</span>
                  </label>
                </div>
              </div>

              {previewData.hasActiveContentWarning && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-700 dark:text-amber-300">
                  Active script or event handler markup detected. Preview runs inside an isolated iframe without same-origin access.
                </div>
              )}

              <div className="flex justify-center bg-slate-100 dark:bg-slate-950 rounded-xl p-3 border border-slate-200 dark:border-slate-800">
                <iframe
                  title="Draft Sandbox Preview"
                  sandbox={previewData.sandboxAttribute}
                  srcDoc={previewData.srcDoc}
                  className={`bg-white rounded-lg border border-slate-300 dark:border-slate-700 h-[360px] transition-all ${
                    previewViewport === 'mobile' ? 'w-[360px] max-w-full' : 'w-full'
                  }`}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* SUBVIEW 3: BULK UPLOAD */}
      {subView === 'bulk' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {t.files.bulkUploadTitle}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {t.files.partialFailureWarning}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {t.files.folderLabel}
              </label>
              <select
                value={bulkFolder}
                onChange={(e) => setBulkFolder(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-mono"
              >
                <option value="">/ (root)</option>
                {availableFolders.map((f) => (
                  <option key={f} value={f}>
                    /{f}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {t.files.collisionPolicy}
              </label>
              <select
                value={bulkAllowOverwrite ? 'overwrite' : 'skip'}
                onChange={(e) => setBulkAllowOverwrite(e.target.value === 'overwrite')}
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
              onChange={(e) => setBulkFiles(Array.from(e.target.files || []))}
              className="hidden"
            />
            <Upload className="w-6 h-6 text-emerald-500 mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              {bulkFiles.length > 0
                ? `${bulkFiles.length} file(s) selected`
                : 'Select multiple files from device'}
            </p>
            {bulkFiles.length > 0 && (
              <p className="text-xs font-mono text-slate-500 mt-1 truncate">
                {bulkFiles.map((f) => f.name).join(', ')}
              </p>
            )}
          </label>

          {bulkProgress && (
            <div className="text-xs font-mono text-emerald-600 dark:text-emerald-400">
              Uploading {bulkProgress.done}/{bulkProgress.total}: {bulkProgress.current}
            </div>
          )}

          <button
            type="button"
            disabled={busyAction || isOffline || bulkFiles.length === 0}
            onClick={() => void handleBulkUpload()}
            className="w-full min-h-[48px] rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-bold text-sm transition"
          >
            {busyAction ? t.common.loading : t.files.uploadFilesBtn}
          </button>

          {bulkResults.length > 0 && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
              {bulkResults.map((r) => (
                <div key={r.path} className="p-3 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-mono font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {r.path}
                    </p>
                    <p className="text-slate-500 dark:text-slate-400">{r.message}</p>
                  </div>
                  <span
                    className={`font-mono font-semibold shrink-0 ${
                      r.status === 'failed'
                        ? 'text-red-500'
                        : r.status === 'skipped_collision'
                          ? 'text-amber-500'
                          : 'text-emerald-500'
                    }`}
                  >
                    {r.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUBVIEW 4: CREATE FOLDER */}
      {subView === 'folders' && (
        <div className="space-y-4">
          <form
            onSubmit={handleCreateFolder}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
          >
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <FolderPlus className="w-4 h-4 text-emerald-500" />
                <span>{t.files.createFolderTitle}</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {t.files.gitkeepNote}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder={t.files.folderPlaceholder}
                className="flex-1 min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100"
              />
              <button
                type="submit"
                disabled={busyAction || isOffline}
                className="min-h-[44px] px-5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-semibold text-sm transition"
              >
                {t.files.createFolderBtn}
              </button>
            </div>
          </form>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
              Available Directories ({availableFolders.length})
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {availableFolders.map((f) => (
                <div
                  key={f}
                  className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-mono text-slate-800 dark:text-slate-200 flex items-center gap-2"
                >
                  <Folder className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span className="truncate">{f}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Rename / Move Modal */}
      {renameTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleRenameOrMove}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 shadow-2xl"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {t.files.renameMoveTitle}
            </h3>
            <p className="text-xs font-mono text-slate-500 break-all">
              Source: {renameTarget.path}
            </p>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                New Repository Path
              </label>
              <input
                type="text"
                value={renameNewPath}
                onChange={(e) => setRenameNewPath(e.target.value)}
                required
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-slate-100"
              />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              GitHub Contents API performs copy-then-delete. Destination collisions are blocked automatically.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                className="min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-medium"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                disabled={busyAction}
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
